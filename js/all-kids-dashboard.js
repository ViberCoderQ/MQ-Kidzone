// All Kids Chores dashboard -- a parent-facing overview of every child's chores/coins for the
// day, opened from Home (see #all-kids-open in index.html/all-kids-dashboard.css) but PIN-gated
// to actually get into, since every chore row here is tappable straight to approved/undone --
// see the open handler near the bottom. Cursor handoff, "Kid Zone Dashboard V3" (originally
// read-only except audio + Home nav), reformatted from the supplied minified JS into this
// codebase's usual style, then made interactive on top of that reformat. Used to have its own
// in-screen lock toggle on top of that (tapping a chore just marked it "waiting" until a parent
// PIN-unlocked an admin mode); that's gone now that the PIN gate moved to the door instead --
// getting in at all already means a parent unlocked it. Reuses the real app's own data functions
// throughout (loadProfiles, todaysChoresFor, choreEntryForDay, spendableCoins, pictureHtml,
// instantCompleteChore/unapproveChore, refreshKidsCache/refreshSharedData/refreshRewardsData/
// refreshCoinLedger) rather than re-deriving any of it -- no duplicate business logic. The
// day-picker below (Today/Yesterday/2 days ago) lets a parent catch up a chore he forgot to tap
// at the time -- everything still routes through those same functions, just for an older day.
(() => {
  const screen = document.getElementById('all-kids-screen');
  const stage = screen.querySelector('.stage');
  const panels = screen.querySelector('.panels');
  const message = screen.querySelector('.dashboard-message');
  const dayPickerEl = screen.querySelector('.day-picker');
  const titleText = screen.querySelector('.titletext');

  // Catch-up window: today plus a couple of days back, for a parent who forgot to tap a chore
  // done at the time (e.g. "went to bed on time" from last night). Deliberately short -- this is
  // for catching up on something just missed, not rewriting history.
  const DAY_OFFSETS = [0, 1, 2];
  let dayOffset = 0;
  function selectedDate() { return new Date(Date.now() - dayOffset * 864e5); }
  function selectedDayKey() { return localDayKey(selectedDate()); }
  function dayLabel(offset) {
    if (offset === 0) return 'Today';
    if (offset === 1) return 'Yesterday';
    return new Date(Date.now() - offset * 864e5).toLocaleDateString('en-US', { weekday: 'long' });
  }
  function renderDayPicker() {
    dayPickerEl.replaceChildren();
    DAY_OFFSETS.forEach((offset) => {
      const btn = el('button', 'day-chip' + (offset === dayOffset ? ' on' : ''), dayLabel(offset));
      btn.type = 'button';
      btn.addEventListener('click', () => { dayOffset = offset; renderDayPicker(); render(); });
      dayPickerEl.append(btn);
    });
    titleText.textContent = `${dayLabel(dayOffset)}'s Chores`;
  }

  // Each kid's panel gets a colored edge -- the admin-chosen dashboardColor (js/profiles.js) if
  // set, else a per-name fallback for this family's actual three kids, else just cycling through
  // the first three palette colors by position so a panel is never left uncolored.
  const PALETTE = {
    blue: '#0099e9', orange: '#f58b1b', green: '#12bd79', red: '#e03741',
    purple: '#974cda', pink: '#e75ba3', gold: '#dba51e', silver: '#919fb1',
  };
  const NAME_COLOR_FALLBACK = { keaton: 'blue', finn: 'orange', jaxon: 'green' };
  const POSITION_COLOR_FALLBACK = ['blue', 'orange', 'green'];

  // Tiny element-builder, same shape as this file's other one-liners: tag + class + optional
  // text content, nothing fancier needed since every element here gets its real content/children
  // appended right after creation anyway.
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function active() { return screen.classList.contains('active'); }

  // Picks the iPad layout both when actually on a real iPad (html.is-ipad, same signal every
  // other screen in this app uses) and when the window itself is narrow/square (aspect ratio
  // under 1.5) -- e.g. a computer window that's been resized down -- so the dashboard still reads
  // fine there even though it isn't a real iPad.
  function layout() {
    const wantIpad = document.documentElement.classList.contains('is-ipad') || (innerWidth / innerHeight) < 1.5;
    stage.className = 'stage ' + (wantIpad ? 'ipad' : 'desktop');
  }

  function render() {
    layout();
    panels.replaceChildren();
    const dayKey = selectedDayKey();
    const date = selectedDate();
    // dashboard_visible defaults to true in Supabase, but !== false (not === true) is the real
    // guard -- a kid created before this column existed, or any other edge case that leaves it
    // undefined, should still show up rather than silently vanish from the dashboard.
    const kids = loadProfiles().filter((p) => p.dashboardVisible !== false);
    panels.style.setProperty('--columns', Math.max(1, Math.min(3, kids.length)));
    panels.classList.toggle('many', kids.length > 3);
    if (!kids.length) {
      panels.append(el('p', 'empty-dashboard', 'No children available.'));
      return;
    }

    kids.forEach((p, i) => {
      const color = Object.hasOwn(PALETTE, p.dashboardColor)
        ? p.dashboardColor
        : (NAME_COLOR_FALLBACK[p.name.toLowerCase()] || POSITION_COLOR_FALLBACK[i % 3]);
      const chores = todaysChoresFor(p, date);
      const done = chores.filter((c) => choreEntryForDay(p.id, c.id, dayKey)?.status === 'approved').length;

      const panel = el('section', 'panel');
      panel.style.setProperty('--edge', PALETTE[color]);

      const profile = el('div', 'profile');
      const avatar = el(p.photoUrl ? 'img' : 'span', 'avatar' + (p.photoUrl ? '' : ' initial'), p.photoUrl ? undefined : p.name.charAt(0).toUpperCase());
      if (p.photoUrl) { avatar.src = p.photoUrl; avatar.alt = p.name; }
      const info = el('div', '');
      info.append(
        el('div', 'name', p.name),
        el('div', 'balance', `${spendableCoins(p.id)} Coins`),
        el('div', 'count', `${done} of ${chores.length} Chores Finished!`),
      );
      const meter = el('div', 'meter');
      const fill = el('div', 'fill');
      fill.style.width = (chores.length ? 100 * done / chores.length : 0) + '%';
      meter.append(fill);
      info.append(meter);
      profile.append(avatar, info);
      panel.append(profile);

      const rows = el('div', 'rows');
      if (!chores.length) rows.append(el('p', 'empty-dashboard', dayOffset === 0 ? 'No chores today!' : `No chores on ${dayLabel(dayOffset)}!`));
      chores.forEach((c) => {
        const state = choreEntryForDay(p.id, c.id, dayKey)?.status || '';
        const row = el('div', 'chore ' + (state === 'approved' || state === 'waiting' ? state : ''));

        const picWrap = el('div', '');
        picWrap.innerHTML = pictureHtml(c.picture, '');
        row.append(picWrap.firstElementChild, el('span', '', c.name));

        const audio = el('button', 'audio');
        audio.type = 'button';
        audio.setAttribute('aria-label', 'Read ' + c.name);
        const icon = el('img', '');
        icon.src = 'assets/dashboard/audio-button.png';
        icon.alt = '';
        audio.append(icon);
        // stopPropagation: audio is a child of row, which has its own click handler below --
        // without this, tapping the audio icon would also trigger row's chore-state tap.
        audio.onclick = (e) => { e.stopPropagation(); Voice.speak(`${c.name}. ${AppBridge.coinWords(c.coins)}.`); };
        row.append(audio, el('span', 'coin', c.coins));

        const status = el('span', 'status', state === 'approved' ? '✓' : state === 'waiting' ? '…' : '');
        status.setAttribute('aria-label', state === 'approved' ? 'Completed' : state === 'waiting' ? 'Pending' : 'To Do');
        status.title = status.getAttribute('aria-label');
        row.append(status);

        // Tapping any chore here -- not started, waiting, or already approved -- marks/unmarks it
        // completed directly (instantCompleteChore/unapproveChore, js/rewards-data.js), for a
        // parent standing right there watching it happen. Safe to do unconditionally since just
        // getting into this screen already required the parent PIN (see the open handler below).
        // Awaits the Supabase write before re-rendering -- these functions update the local cache
        // synchronously too, so the tap still feels instant, but awaiting closes the window where
        // the 10s background poll below could refetch BEFORE the write lands, see it still
        // "waiting" server-side, and visibly flip the tile back from green to yellow.
        row.addEventListener('click', async () => {
          const entry = choreEntryForDay(p.id, c.id, dayKey);
          if (entry && entry.status === 'approved') await unapproveChore(p.id, entry.id);
          else await instantCompleteChore(p.id, c, dayKey);
          render();
        });

        rows.append(row);
      });
      panel.append(rows);
      panels.append(panel);
    });
  }

  // Guards against overlapping refreshes (e.g. the poll timer firing again before a slow previous
  // one finished) and against updating a screen that isn't showing anymore, or belongs to a family
  // that was signed out of mid-request.
  //
  // silent: true for the background poll below -- a parent watching this on a TV across the room
  // shouldn't see a "Refreshing..." banner flash every few seconds. Errors still show either way
  // (that's a real "something's wrong", not routine chatter), and a stale error always gets
  // cleared the moment a later refresh (silent or not) succeeds.
  let busy = false;
  async function refresh(opts) {
    const silent = opts && opts.silent;
    if (busy || !active()) return;
    busy = true;
    const family = ParentAuth.getFamilyId();
    try {
      if (!family) { AppBridge.enterHome(); return; }
      if (!silent) message.textContent = 'Refreshing…';
      await Promise.all([refreshKidsCache(), refreshSharedData(), refreshRewardsData(), refreshCoinLedger()]);
      if (active() && family === ParentAuth.getFamilyId()) {
        render();
        message.textContent = '';
      }
    } catch (err) {
      if (active()) message.textContent = 'Could not refresh. Reopen dashboard to retry.';
    } finally {
      busy = false;
    }
  }

  // Opening this screen already means tapping any chore marks it straight to approved/undone, so
  // the parent PIN is required right here at the door -- same pattern as js/app.js's
  // openParentEntry() (first time: create a PIN and go straight in; after that: unlock with it).
  function openDashboard() {
    dayOffset = 0; // always reopen on Today, never left showing a past day from last visit
    AppBridge.showScreen('all-kids-screen');
    renderDayPicker();
    render();
    refresh();
  }
  document.getElementById('all-kids-open').onclick = async () => {
    if (!ParentAuth.getFamilyId()) return;
    // Same brief wait for the synced PIN as js/app.js's openParentEntry() -- avoids offering to
    // create a PIN (and overwriting the family's real one) on a device whose local cache hasn't
    // caught up yet.
    await Promise.race([parentPinReady, new Promise((r) => setTimeout(r, 2500))]);
    if (hasParentPin()) AppBridge.openPinPad('unlock', openDashboard);
    else AppBridge.openPinPad('create', openDashboard);
  };
  screen.querySelector('.home').onclick = () => AppBridge.enterHome();

  window.addEventListener('resize', () => { if (active()) layout(); });
  // Keeps the dashboard live while a parent is actually looking at it -- e.g. a TV showing this
  // screen while chores get marked off on an iPad across the room -- without needing to close and
  // reopen the screen. 10s, not the old 60s: short enough that "I marked it on the iPad" shows up
  // on the TV within one glance, still infrequent enough not to hammer Supabase all morning.
  setInterval(() => { if (active() && !document.hidden) refresh({ silent: true }); }, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && active()) refresh(); });
})();
