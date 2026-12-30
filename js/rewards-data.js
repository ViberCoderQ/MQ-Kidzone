// Chores and the store: what each boy has done, what he has asked to buy, and his savings goal.
// Synced through Supabase (chore_log, store_requests) so this follows a kid across iPads, same
// as his coins -- cached in memory per kid id (see js/coins.js for the same pattern) so every
// read here stays synchronous. The chore and store LISTS themselves come from the shared
// settings (js/settings.js); his savings goal is a field on his own profile (js/profiles.js).

// ---------- chores ----------
// Log entry: { id, choreId, day ("2026-10-24"), status: 'waiting' | 'approved', name, picture,
//              coins, doneAt, decidedAt?, paid? }
// "Not yet" from a parent removes the entry, so the chore shows up on his list again.
let choreWriteVersion = 0;
let choreLogCache = new Map(); // kidId -> entries, newest first
let requestsCache = new Map(); // kidId -> entries, newest first

function rowToChoreLogEntry(row) {
  return {
    id: row.id, choreId: row.chore_id, day: row.day, status: row.status,
    name: row.name, picture: row.picture, coins: row.coins,
    doneAt: row.done_at, decidedAt: row.decided_at || undefined, paid: row.paid == null ? undefined : row.paid,
  };
}
function rowToRequestEntry(row) {
  return {
    id: row.id, itemId: row.item_id, name: row.name, picture: row.picture, price: row.price,
    category: row.category || null, status: row.status, at: row.requested_at,
    decidedAt: row.decided_at || undefined, url: row.product_url || null,
  };
}

// Builds into local maps and swaps them in at the end (one atomic assignment each), rather than
// resetting the shared caches up front and appending after the awaits below -- ParentAuth can
// fire onChange more than once for what's really the same sign-in, and two overlapping calls
// appending into the same already-reset cache would double up every entry.
async function refreshRewardsData() {
  const version = choreWriteVersion;
  const familyId = ParentAuth.getFamilyId();
  if (!familyId) { choreLogCache = new Map(); requestsCache = new Map(); return; }
  const [choreLogRes, requestsRes] = await Promise.all([
    supabaseClient.from('chore_log').select('*').eq('family_id', familyId).order('done_at', { ascending: false }),
    supabaseClient.from('store_requests').select('*').eq('family_id', familyId).order('requested_at', { ascending: false }),
  ]);
  if (choreLogRes.error) console.error('[Rewards] could not load chore log:', choreLogRes.error);
  if (requestsRes.error) console.error('[Rewards] could not load store requests:', requestsRes.error);
  const nextChoreLog = new Map();
  (choreLogRes.data || []).forEach((row) => {
    const list = nextChoreLog.get(row.kid_id) || [];
    list.push(rowToChoreLogEntry(row));
    nextChoreLog.set(row.kid_id, list);
  });
  const nextRequests = new Map();
  (requestsRes.data || []).forEach((row) => {
    const list = nextRequests.get(row.kid_id) || [];
    list.push(rowToRequestEntry(row));
    nextRequests.set(row.kid_id, list);
  });
  if (familyId !== ParentAuth.getFamilyId()) return;
  if (!choreLogRes.error && version === choreWriteVersion) choreLogCache = nextChoreLog;
  if (!requestsRes.error) requestsCache = nextRequests;
}

ParentAuth.onChange(() => { refreshRewardsData(); });

function loadChoreLog(profileId) {
  return choreLogCache.get(profileId) || [];
}

// Today's chores for this boy: assigned to everyone or to his (real, Supabase) id, on today's
// weekday. Chores not marked Done simply disappear at midnight, since tomorrow's list is built
// fresh.
function todaysChoresFor(profile, date) {
  const d = date || new Date();
  const weekday = d.getDay();
  return getSettings().chores.filter((c) => {
    const forHim = !c.kids || !c.kids.length || c.kids.includes(profile.id);
    const days = choreDaysForKid(c, profile.id);
    const today = !days.length || days.includes(weekday);
    return forHim && today;
  });
}

// `day` is a localDayKey() string -- defaults to today, but the All Kids dashboard's
// day-picker (js/all-kids-dashboard.js) passes a recent past day so a parent can catch up a
// chore he forgot to tap at the time.
function choreEntryForDay(profileId, choreId, day) {
  return loadChoreLog(profileId).find((e) => e.choreId === choreId && e.day === day) || null;
}

function choreEntryToday(profileId, choreId) {
  return choreEntryForDay(profileId, choreId, localDayKey(new Date()));
}

// Awaited (not fire-and-forget) specifically so a caller can rely on the write having actually
// landed before doing anything else -- e.g. re-rendering, or (the All Kids dashboard's 10s
// background poll) refetching from Supabase. A poll that refetches between the local optimistic
// update and the real write landing would see the OLD row and flip the UI back; awaiting here
// closes that window instead of leaving it to chance.
const pendingChoreWrites = new Set();
async function markChoreDone(profileId, chore, day) {
  const dayKey = day || localDayKey(new Date());
  const key = JSON.stringify([ParentAuth.getFamilyId(), profileId, chore.id, dayKey]);
  if (pendingChoreWrites.has(key)) return null;
  pendingChoreWrites.add(key);
  try { return await submitChore(profileId, chore, dayKey); }
  finally { pendingChoreWrites.delete(key); }
}

async function submitChore(profileId, chore, day) {
  const dayKey = day || localDayKey(new Date());
  if (choreEntryForDay(profileId, chore.id, dayKey)) return null;
  const familyId = ParentAuth.getFamilyId();
  const entry = {
    id: crypto.randomUUID(),
    choreId: chore.id,
    day: dayKey,
    status: 'waiting',
    name: chore.name,
    picture: chore.picture,
    coins: chore.coins,
    doneAt: new Date().toISOString(),
  };
  if (familyId) {
    const { error } = await supabaseClient.from('chore_log').insert({
      id: entry.id, family_id: familyId, kid_id: profileId, chore_id: entry.choreId,
      day: entry.day, status: entry.status, name: entry.name, picture: entry.picture,
      coins: entry.coins, done_at: entry.doneAt,
    });
    if (error) throw error;
    if (familyId !== ParentAuth.getFamilyId()) return null;
  }
  // A parent refresh can swap the cache while the insert is in flight.
  const current = choreLogCache.get(profileId) || [];
  if (!current.some(row => row.id === entry.id)) current.unshift(entry);
  choreWriteVersion++;
  choreLogCache.set(profileId, current);
  return entry;
}

function waitingChores(profileId) {
  return loadChoreLog(profileId).filter((e) => e.status === 'waiting');
}

// Approve: pays the chore's coins (up to the chore limit unless `payFull`). Returns coins paid.
// Awaited for the same reason markChoreDone() is -- see its comment above.
async function approveChore(profileId, entryId, payFull) {
  const list = choreLogCache.get(profileId) || [];
  const e = list.find((x) => x.id === entryId);
  if (!e || e.status !== 'waiting') return 0;
  let paid;
  if (payFull) {
    addCoinEntry(profileId, { amount: e.coins, source: 'chores', label: `Chore: ${e.name}`, emoji: choreEmoji(e) });
    paid = e.coins;
  } else {
    paid = earnCoins(profileId, 'chores', { label: `Chore: ${e.name}`, emoji: choreEmoji(e), amount: e.coins }).amount;
  }
  e.status = 'approved';
  e.paid = paid;
  e.decidedAt = new Date().toISOString();
  const { error } = await supabaseClient.from('chore_log').update({ status: 'approved', paid, decided_at: e.decidedAt }).eq('id', entryId);
  if (error) console.error('[Rewards] could not save chore approval:', error);
  return paid;
}

// Awaited for the same reason markChoreDone() is -- see its comment above.
async function notYetChore(profileId, entryId) {
  const list = choreLogCache.get(profileId) || [];
  choreLogCache.set(profileId, list.filter((x) => x.id !== entryId));
  const { error } = await supabaseClient.from('chore_log').delete().eq('id', entryId);
  if (error) console.error('[Rewards] could not remove chore entry:', error);
}

// ---------- All Kids Chores dashboard: admin quick-complete ----------
// Dashboard-only counterpart to markChoreDone(): writes the chore_log row already 'approved', in
// one insert, instead of markChoreDone's always-'waiting' row. A fresh dashboard tap (the kid never
// touched this chore first) is a parent standing right there approving it on the spot -- it should
// never pass through "Waiting for approval" at all, not even for an instant. The old path did this
// as insert-'waiting'-then-update-'approved' (two separate, unawaited Supabase calls) -- if the
// All Kids Dashboard's own background poll (see its refresh()) refetched chore_log in the gap
// between those two writes landing, it would overwrite the optimistic local 'approved' state with
// the still-'waiting' row from the server, flashing it back into the admin approval queue even
// though a parent had already completed it. One insert closes that gap: the row is never 'waiting'
// in the database to begin with. Awaited for the same reason markChoreDone() now is -- see its
// comment above -- so the dashboard's own click handler can wait for this to actually land before
// re-rendering.
async function markChoreDoneAndApprove(profileId, chore, day) {
  const dayKey = day || localDayKey(new Date());
  if (choreEntryForDay(profileId, chore.id, dayKey)) return null;
  const familyId = ParentAuth.getFamilyId();
  const paid = earnCoins(profileId, 'chores', { label: `Chore: ${chore.name}`, emoji: choreEmoji(chore), amount: chore.coins }).amount;
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    choreId: chore.id,
    day: dayKey,
    status: 'approved',
    name: chore.name,
    picture: chore.picture,
    coins: chore.coins,
    doneAt: now,
    decidedAt: now,
    paid,
  };
  const list = choreLogCache.get(profileId) || [];
  list.unshift(entry);
  choreLogCache.set(profileId, list);
  if (familyId) {
    const { error } = await supabaseClient.from('chore_log').insert({
      id: entry.id, family_id: familyId, kid_id: profileId, chore_id: entry.choreId,
      day: entry.day, status: entry.status, name: entry.name, picture: entry.picture,
      coins: entry.coins, done_at: entry.doneAt, decided_at: entry.decidedAt, paid: entry.paid,
    });
    if (error) console.error('[Rewards] could not save dashboard chore completion:', error);
  }
  return entry;
}

// A parent standing right there watching a kid finish a chore can mark it straight to approved
// from the dashboard, instead of the normal two-step "kid taps Done, parent approves later". Two
// cases: the kid already tapped Done himself (entry exists, status 'waiting') -- that one's
// already "sent to the admin" and this just approves it the same way the admin queue's own
// Approve button would, removing it from that queue; or the parent is completing it fresh from
// the dashboard (no entry yet) -- that one skips "waiting" entirely via
// markChoreDoneAndApprove() above, so it's never sent to the admin queue at all. Either way,
// always earn-capped (payFull=false), same as the approval queue's own default -- deliberately
// never shows the "pay full anyway?" popup that flow uses for the daily-limit edge case, since
// that'd interrupt a fast morning routine on a shared/TV display; a parent who wants to override
// the limit can still do that from the normal approval queue. Returns the coins actually paid (0
// if none, e.g. already approved, or the daily limit was already hit). Awaited (not fire-and-
// forget), same reason as markChoreDone()/markChoreDoneAndApprove() above -- the All Kids
// dashboard's own click handler awaits this before re-rendering.
// `day` (a localDayKey() string, defaults to today) lets the dashboard's day-picker catch up a
// chore a parent forgot to mark at the time, within its short recent-days window.
async function instantCompleteChore(profileId, chore, day) {
  const dayKey = day || localDayKey(new Date());
  const entry = choreEntryForDay(profileId, chore.id, dayKey);
  if (entry) {
    if (entry.status !== 'waiting') return 0;
    return approveChore(profileId, entry.id, false);
  }
  const created = await markChoreDoneAndApprove(profileId, chore, dayKey);
  return created ? created.paid : 0;
}

// Reverses an instantCompleteChore tap (admin mode toggles a completed chore back to not-done,
// e.g. a mis-tap during the morning routine). Un-pays whatever was paid with a new negative
// ledger entry -- same append-only convention every other coin adjustment in this app already
// uses, not editing/removing the original payment -- then removes the chore_log entry via the
// existing notYetChore() so the chore shows up as not-done again, same end state a parent's
// "Not yet" on a waiting (not yet approved) entry already leaves.
async function unapproveChore(profileId, entryId) {
  const list = choreLogCache.get(profileId) || [];
  const e = list.find((x) => x.id === entryId);
  if (!e || e.status !== 'approved') return;
  if (e.paid) addCoinEntry(profileId, { amount: -e.paid, source: 'chores', label: `Undo: ${e.name}`, emoji: choreEmoji(e) });
  await notYetChore(profileId, entryId);
}

function choreEmoji(e) {
  return e.picture && e.picture.type === 'emoji' ? e.picture.value : '🧹';
}

// How many coins approving this chore would pay -- always the full amount. Chores are a finite,
// once-a-day catalog (never farmable the way coloring/math/reading are), so there's no daily
// limit to check anymore (see earnCoins() in js/coins.js). Kept as its own function since
// js/kid-rewards.js's approval queue still calls it to decide whether to show a "pay full anyway?"
// prompt -- it never will now, since this never returns less than the full amount.
function choreCoinsAllowedNow(profileId, coins) {
  return coins;
}

// ---------- store requests ----------
// Request: { id, itemId, name, picture, price, status: 'waiting' | 'paid' | 'declined', at, decidedAt? }
function loadRequests(profileId) {
  return requestsCache.get(profileId) || [];
}

// Every kid's purchase requests pooled together -- for a "once for the whole family" item, where
// whichever kid buys it first has to lock it out for all the others, not just himself.
// requestsCache already holds every kid's requests (refreshRewardsData() loads the whole
// family's store_requests up front), so this is just flattening what's already in memory.
function loadAllRequests() {
  return [...requestsCache.values()].flat();
}

// Coins set aside for purchases still waiting for a parent -- they can't be spent twice.
function reservedCoins(profileId) {
  return loadRequests(profileId).filter((r) => r.status === 'waiting').reduce((s, r) => s + r.price, 0);
}

function spendableCoins(profileId) {
  return getCoinBalance(profileId) - reservedCoins(profileId);
}

function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const back = (x.getDay() + 6) % 7; // weeks start on Monday
  x.setDate(x.getDate() - back);
  return x;
}

// For items with a "once a day / once a week" limit: has he already bought it this day/week?
// "onceKid"/"onceFamily" are a standing lock, not a time window -- any past non-declined request
// (ever, no date check) satisfies it for good. "onceFamily" pools every kid's requests
// (loadAllRequests()) so whichever kid buys it first locks it out for his siblings too, matching
// a single real-world item (e.g. one physical book) that can't also sell to someone else.
function boughtWithinLimit(profileId, item) {
  if (!item.limit) return false;
  if (item.limit === 'onceKid') {
    return loadRequests(profileId).some((r) => r.itemId === item.id && r.status !== 'declined');
  }
  if (item.limit === 'onceFamily') {
    return loadAllRequests().some((r) => r.itemId === item.id && r.status !== 'declined');
  }
  const now = new Date();
  return loadRequests(profileId).some((r) => {
    if (r.itemId !== item.id || r.status === 'declined') return false;
    const at = new Date(r.at);
    if (item.limit === 'day') return localDayKey(at) === localDayKey(now);
    return at >= startOfWeek(now);
  });
}

// Same Y/M/D-at-midnight truncation as startOfWeek() above, but the reset day is whichever weekday
// a grown-up picked (Setup > Reward Shop > category limits) instead of startOfWeek()'s fixed
// Monday. startDay is a JS day number, Sunday = 0.
function startOfCustomWeek(d, startDay) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const back = (x.getDay() - startDay + 7) % 7;
  x.setDate(x.getDate() - back);
  return x;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// For a whole Reward Shop category with a "once a week" limit (Setup > Reward Shop tab, not the
// per-item limit above): has he already got one from this category this week, or still waiting on
// one? A still-waiting (not yet delivered) request always blocks a second one from the same
// category, regardless of window type -- he can't have two outstanding asks from a once-a-week
// category at once. Once delivered (status 'paid'), 'calendar' mode checks the request date
// against the configured weekly reset day, same idea as boughtWithinLimit's week case above;
// 'rolling' mode instead counts 7 days from decidedAt -- when a parent actually marked it
// delivered -- since the whole point of that mode is "a week from when he got it", not from
// whenever he happened to ask.
function categoryWithinLimit(profileId, category) {
  if (!category) return false;
  const cfg = (getSettings().categoryLimits || {})[category];
  if (!cfg || cfg.limit !== 'week') return false;
  const now = new Date();
  return loadRequests(profileId).some((r) => {
    if (r.category !== category || r.status === 'declined') return false;
    if (r.status === 'waiting') return true;
    if (cfg.windowType === 'rolling') {
      const deliveredAt = new Date(r.decidedAt || r.at);
      return (now - deliveredAt) < WEEK_MS;
    }
    return new Date(r.at) >= startOfCustomWeek(now, cfg.weekStartDay || 0);
  });
}

// Same rule as categoryWithinLimit() above, but for Setup's admin-only display instead of the
// purchase gate: works out not just whether this one kid is locked out of this category right
// now, but WHEN it opens back up for him (per kid, since siblings don't share this lock -- a
// once-a-week category is "once a week per kid", not "once a week for the family"). A waiting
// (not yet delivered) request has no fixed resolution date -- it opens up whenever a parent
// decides it, not on a timer -- so that case is flagged separately rather than given a fake
// unlockAt. Returns null when he isn't locked out at all.
function categoryLockInfo(profileId, category) {
  if (!category) return null;
  const cfg = (getSettings().categoryLimits || {})[category];
  if (!cfg || cfg.limit !== 'week') return null;
  const now = new Date();
  const weekStart = startOfCustomWeek(now, cfg.weekStartDay || 0);
  let unlockAt = null;
  for (const r of loadRequests(profileId)) {
    if (r.category !== category || r.status === 'declined') continue;
    if (r.status === 'waiting') return { waiting: true, unlockAt: null };
    if (cfg.windowType === 'rolling') {
      const deliveredAt = new Date(r.decidedAt || r.at);
      const at = new Date(deliveredAt.getTime() + WEEK_MS);
      if (at > now && (!unlockAt || at > unlockAt)) unlockAt = at;
    } else if (new Date(r.at) >= weekStart) {
      const at = new Date(weekStart.getTime() + WEEK_MS);
      if (!unlockAt || at > unlockAt) unlockAt = at;
    }
  }
  return unlockAt ? { waiting: false, unlockAt } : null;
}

// coinsPrice: the coin price the kid was just shown (see coinsForDollarPrice() in js/coins.js) --
// passed in rather than read off item.dollarPriceCents here, so what gets charged is exactly what
// he saw on the buy-confirm screen a moment ago, even if a grown-up changes the real-world price or
// his allowance in between.
// Now async and awaits the Supabase insert before touching requestsCache -- it used to add the
// request (and thus reserve his coins) immediately and fire the insert in the background, only
// logging a failure. That made a failed insert invisible until the next periodic
// refreshRewardsData() (js/kid-rewards.js's 10s store-screen poll) silently overwrote the cache
// with the server's copy, which never had the row: his coins would "come back" on their own a few
// seconds later and the request would never reach a parent's queue, with no indication anything
// had gone wrong. Throwing here instead of swallowing the error lets the caller tell him that
// happened, rather than celebrating a purchase that was never actually recorded.
async function requestPurchase(profileId, item, coinsPrice) {
  if (coinsPrice == null || spendableCoins(profileId) < coinsPrice
    || boughtWithinLimit(profileId, item) || categoryWithinLimit(profileId, item.category)
    || (item.kids && item.kids.length && !item.kids.includes(profileId))) return null;
  const familyId = ParentAuth.getFamilyId();
  const req = {
    id: crypto.randomUUID(),
    itemId: item.id,
    name: item.name,
    picture: item.picture,
    price: coinsPrice,
    category: item.category || null,
    status: 'waiting',
    at: new Date().toISOString(),
    url: item.url || null,
  };
  if (familyId) {
    const { error } = await supabaseClient.from('store_requests').insert({
      id: req.id, family_id: familyId, kid_id: profileId, item_id: req.itemId,
      name: req.name, picture: req.picture, price: req.price, category: req.category,
      status: req.status, requested_at: req.at, product_url: req.url,
    });
    if (error) {
      console.error('[Rewards] could not save purchase request:', error);
      throw error;
    }
  }
  const list = requestsCache.get(profileId) || [];
  list.unshift(req);
  requestsCache.set(profileId, list);
  return req;
}

function waitingRequests(profileId) {
  return loadRequests(profileId).filter((r) => r.status === 'waiting');
}

function markRequestPaid(profileId, requestId) {
  const list = requestsCache.get(profileId) || [];
  const r = list.find((x) => x.id === requestId);
  if (!r || r.status !== 'waiting') return false;
  r.status = 'paid';
  r.decidedAt = new Date().toISOString();
  supabaseClient.from('store_requests').update({ status: 'paid', decided_at: r.decidedAt }).eq('id', requestId).then(({ error }) => {
    if (error) console.error('[Rewards] could not save purchase payment:', error);
  });
  const emoji = r.picture && r.picture.type === 'emoji' ? r.picture.value : '🛍️';
  addCoinEntry(profileId, { amount: -r.price, source: 'store', label: `Bought: ${r.name}`, emoji });
  return true;
}

function markRequestDeclined(profileId, requestId) {
  const list = requestsCache.get(profileId) || [];
  const r = list.find((x) => x.id === requestId);
  if (!r || r.status !== 'waiting') return false;
  r.status = 'declined';
  r.decidedAt = new Date().toISOString();
  supabaseClient.from('store_requests').update({ status: 'declined', decided_at: r.decidedAt }).eq('id', requestId).then(({ error }) => {
    if (error) console.error('[Rewards] could not save purchase decline:', error);
  });
  return true;
}

// ---------- savings goal ----------
// Kept on the profile as a copy of the item (its real-world price, not a coin number), so it
// still shows if the item is later removed, and so its coin price keeps recomputing live off
// whatever this kid's allowance rate is right now rather than freezing at the moment it was set.
function getSavingsGoal(profile) {
  const g = profile.savingsGoal;
  if (!g) return null;
  const live = getSettings().store.find((i) => i.id === g.itemId);
  if (live) return { itemId: live.id, name: live.name, picture: live.picture, price: coinsForDollarPrice(live.dollarPriceCents, profile), available: true };
  return { ...g, price: coinsForDollarPrice(g.dollarPriceCents, profile), available: false };
}

function setSavingsGoal(profileId, item) {
  updateProfile(profileId, { savingsGoal: item ? { itemId: item.id, name: item.name, picture: item.picture, dollarPriceCents: item.dollarPriceCents } : null });
}

// The Supabase rows are removed automatically (kid_id has ON DELETE CASCADE from the kids table)
// when the kid itself is deleted -- this just clears the local cache.
function deleteRewardsForProfile(profileId) {
  choreLogCache.delete(profileId);
  requestsCache.delete(profileId);
}
