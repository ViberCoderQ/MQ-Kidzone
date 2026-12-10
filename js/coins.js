// Coins: one running history ("ledger") per kid, synced through Supabase so a kid's balance
// follows them to any iPad instead of staying stuck on whichever device he earned it on. Cached
// in memory per kid id (same pattern as js/profiles.js and js/settings.js) so every read here
// stays synchronous -- the rest of the app calls these constantly during gameplay and shouldn't
// need to become async just because the data now lives in the cloud. Writes update the cache
// immediately and insert the row in the background.
//
// Entry: { id, at (ISO time), amount (+ earned / - spent), source, label, emoji }
//   source: 'coloring', 'chores', 'math', 'reading' (the sections that count toward daily
//   limits), 'store' (a purchase), or 'parent' for a grown-up's manual add/remove.
let coinLedgerCache = new Map(); // kidId -> entries, newest first

function rowToCoinEntry(row) {
  return { id: row.id, at: row.created_at, amount: row.amount, source: row.source, label: row.label || '', emoji: row.emoji || '🪙' };
}

// Builds into a local map and swaps it in at the end (one atomic assignment), rather than
// resetting the shared cache up front and appending to it after the await below -- ParentAuth can
// fire onChange more than once for what's really the same sign-in, and two overlapping calls
// appending into the same already-reset cache would double up every entry.
async function refreshCoinLedger() {
  const familyId = ParentAuth.getFamilyId();
  if (!familyId) { coinLedgerCache = new Map(); return; }
  const { data, error } = await supabaseClient
    .from('coin_ledger').select('*').eq('family_id', familyId).order('created_at', { ascending: false });
  if (error) { console.error('[Coins] could not load coin ledger:', error); return; }
  const next = new Map();
  (data || []).forEach((row) => {
    const list = next.get(row.kid_id) || [];
    list.push(rowToCoinEntry(row));
    next.set(row.kid_id, list);
  });
  coinLedgerCache = next;
}

ParentAuth.onChange(() => { refreshCoinLedger(); });

function loadCoinHistory(profileId) {
  return coinLedgerCache.get(profileId) || [];
}

function getCoinBalance(profileId) {
  return loadCoinHistory(profileId).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

function addCoinEntry(profileId, { amount, source, label, emoji }) {
  const familyId = ParentAuth.getFamilyId();
  const entry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    amount: Math.round(Number(amount) || 0),
    source,
    label: label || '',
    emoji: emoji || '🪙',
  };
  const list = coinLedgerCache.get(profileId) || [];
  list.unshift(entry);
  coinLedgerCache.set(profileId, list);
  if (familyId) {
    supabaseClient.from('coin_ledger').insert({
      id: entry.id, family_id: familyId, kid_id: profileId,
      amount: entry.amount, source: entry.source, label: entry.label, emoji: entry.emoji,
    }).then(({ error }) => {
      if (error) console.error('[Coins] could not save coin entry:', error);
    });
  }
  return entry;
}

// The Supabase row is removed automatically (kid_id has ON DELETE CASCADE from the kids table)
// when the kid itself is deleted -- this just clears the local cache.
function deleteCoinsForProfile(profileId) {
  coinLedgerCache.delete(profileId);
}

// Local calendar day ("2026-10-24"), so limits reset at the iPad's own midnight.
function localDayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function coinsEarnedToday(profileId, source) {
  const today = localDayKey(new Date());
  const earningSources = Object.keys(getCoinRules().sections);
  return loadCoinHistory(profileId)
    .filter((e) => e.amount > 0 && localDayKey(e.at) === today)
    .filter((e) => (source ? e.source === source : earningSources.includes(e.source)))
    .reduce((sum, e) => sum + e.amount, 0);
}

// The overall daily limit only exists to guard the repeatable, farmable sections (coloring/math/
// reading) against unlimited coin-farming -- chores are a finite, once-a-day catalog that always
// pays in full instead (see earnCoins() below), so they're deliberately left out of this sum.
function overallDailyLimit() {
  return Object.entries(getCoinRules().sections)
    .reduce((sum, [id, s]) => (id === 'chores' ? sum : sum + (s.dailyLimit || 0)), 0);
}

// Today's earnings from just the repeatable sections -- chores are excluded here too, same
// reasoning as overallDailyLimit() just above: they're never capped, so they shouldn't eat into
// the budget that's guarding the farmable ones either.
function farmableCoinsEarnedToday(profileId) {
  return coinsEarnedToday(profileId) - coinsEarnedToday(profileId, 'chores');
}

// ---------- allowance -> coin value (admin-only; kids never see a dollar amount) ----------
// Chores aren't a flat cap the way coloring/math/reading are -- they're a real, finite catalog
// (each with its own kid-targeting and day-of-week targeting, same as todaysChoresFor() in
// js/settings.js), so a kid's earning potential from them should track that catalog directly:
// add or remove a chore and this -- and so the allowance rate and every store item's coin price
// -- moves with it. Uncapped, same as actual chore earning now is (see earnCoins() below) -- a
// kid can't redo a chore for more coins the way he could spam Coloring/Math/Reading, so there's
// nothing to cap on either side of this.
function weeklyChoresCoins(profile) {
  const chores = getSettings().chores.filter((c) => !c.kids || !c.kids.length || c.kids.includes(profile.id));
  let total = 0;
  for (let day = 0; day < 7; day++) {
    total += chores
      .filter((c) => { const days = choreDaysForKid(c, profile.id); return !days.length || days.includes(day); })
      .reduce((sum, c) => sum + (c.coins || 0), 0);
  }
  return total;
}

// The most a kid could earn in a week: his own chore catalog (above) plus every other section's
// daily limit x7 -- coloring/math/reading aren't a finite list to sum the way chores are, just an
// earning cap, so those still come from the Coins tab's configured limits.
function weeklyEarnableCoins(profile) {
  const sections = getCoinRules().sections;
  const otherSectionsDaily = Object.entries(sections)
    .reduce((sum, [id, s]) => (id === 'chores' ? sum : sum + (s.dailyLimit || 0)), 0);
  return otherSectionsDaily * 7 + weeklyChoresCoins(profile);
}

// What one coin is worth in cents for this kid, based on his own weekly allowance spread across
// everything he could earn in a week. Null (not some fallback number) when there's nothing to
// divide by yet -- no allowance set for him, or the family hasn't set up any way to earn coins --
// so callers know to treat his store as "not priced yet" rather than showing a made-up rate.
function centsPerCoin(profile) {
  const cents = profile && profile.weeklyAllowanceCents;
  if (!cents) return null;
  const coinsPerWeek = weeklyEarnableCoins(profile);
  return coinsPerWeek > 0 ? cents / coinsPerWeek : null;
}

// A store item's real-world price (in cents) converted to coins for this specific kid. Null if
// there's no rate for him yet (see centsPerCoin) or the item itself has no real-world price set.
function coinsForDollarPrice(dollarPriceCents, profile) {
  if (!dollarPriceCents) return null;
  const rate = centsPerCoin(profile);
  return rate ? Math.max(1, Math.round(dollarPriceCents / rate)) : null;
}

// Pays coins for one finished thing in a section, respecting that section's daily limit and the
// overall one. Returns { amount, status }: status is 'paid', 'partial' (paid less than usual
// because the limit was nearly reached) or 'limit' (nothing left to earn today).
// `amount` overrides the section's usual per-item pay (chores each have their own value).
function earnCoins(profileId, sectionId, { label, emoji, amount: wanted }) {
  const rule = getCoinRules().sections[sectionId];
  if (!rule) return { amount: 0, status: 'limit' };
  const full = wanted != null ? wanted : rule.perItem;
  // Chores are a finite, once-a-day catalog -- a kid can't redo the same chore for more coins the
  // way he could keep spamming Coloring/Math/Reading rounds -- so there's nothing worth capping
  // here. Always pays the chore's full value, no section or overall daily-limit check.
  if (sectionId === 'chores') {
    addCoinEntry(profileId, { amount: full, source: sectionId, label, emoji });
    return { amount: full, status: 'paid' };
  }
  const sectionLeft = Math.max(0, rule.dailyLimit - coinsEarnedToday(profileId, sectionId));
  const overallLeft = Math.max(0, overallDailyLimit() - farmableCoinsEarnedToday(profileId));
  const amount = Math.min(full, sectionLeft, overallLeft);
  if (amount <= 0) return { amount: 0, status: 'limit' };
  addCoinEntry(profileId, { amount, source: sectionId, label, emoji });
  return { amount, status: amount < full ? 'partial' : 'paid' };
}
