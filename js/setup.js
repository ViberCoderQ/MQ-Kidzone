// Setup: chores, store items and coin rules. Works from any device -- changes (including new
// photos) save straight to Supabase, no project folder needed.
const Setup = (() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => AppBridge.escapeHtml(String(s == null ? '' : s));

  const EMOJI_GROUPS = [
    { name: 'Chores', items: ['🪥', '🛏️', '🧸', '🍽️', '🧺', '👕', '🧦', '👟', '🧹', '🧽', '🗑️', '♻️', '🐶', '🐱', '🐟', '🌱', '🚿', '🛁', '📚', '🎒', '🥦', '🥛', '🙏', '🤝', '🚗', '🍂', '💧', '🪴', '🧴', '🍳'] },
    { name: 'Rewards', items: ['🍦', '🍭', '🍪', '🧁', '🍕', '🍔', '🍿', '🎮', '📺', '🎬', '📱', '🎁', '⚽', '🏈', '🏀', '🛝', '🏊', '🎨', '🖍️', '🦖', '🚂', '🎟️', '🌙', '⭐', '🏆', '🦁', '🐉', '🎳', '🛹', '🧩'] },
  ];
  // Shown Monday first; stored as JavaScript day numbers (Sunday = 0).
  const DAYS = [
    { n: 1, label: 'Mon' }, { n: 2, label: 'Tue' }, { n: 3, label: 'Wed' }, { n: 4, label: 'Thu' },
    { n: 5, label: 'Fri' }, { n: 6, label: 'Sat' }, { n: 0, label: 'Sun' },
  ];
  // Sunday-first for the category limit's "resets on" picker -- a plain calendar-week listing,
  // unlike DAYS above which is Monday-first to match the chores day-picker's own convention.
  const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // The 8 Reward Shop category pills (store-intro.css's .store-pill-<color>), in on-screen order
  // (left cabinet top-to-bottom, then right cabinet top-to-bottom) -- swatches match the pill art.
  const PILL_SLOTS = [
    { color: 'blue', label: 'Blue — left shelf 1', swatch: '#1455e0' },
    { color: 'cyan', label: 'Cyan — left shelf 2', swatch: '#36b7ef' },
    { color: 'gold', label: 'Gold — left shelf 3', swatch: '#f3b61d' },
    { color: 'green', label: 'Green — left shelf 4', swatch: '#36b24a' },
    { color: 'pink', label: 'Pink — right shelf 1', swatch: '#e8187f' },
    { color: 'orange', label: 'Orange — right shelf 2', swatch: '#f3821d' },
    { color: 'purple', label: 'Purple — right shelf 3', swatch: '#8a2fd6' },
    { color: 'red', label: 'Red — right shelf 4', swatch: '#e21f2b' },
  ];
  // Fixed list for now -- no free text, no admin-added images (that's future work, once the
  // admin has real category icon art to go with each name).
  const CATEGORY_OPTIONS = ['Toys', 'Games', 'Books', 'Adventures', 'Music', 'Art and Crafts', 'Sports', 'Sweets', 'Special Rewards', 'Clothes', 'Science'];
  // Mirrors js/kid-rewards.js's CATEGORY_ICONS -- shown here as a small preview next to each
  // row's dropdown so the grown-up can see what the kid will see, since a native <select> can't
  // show images inside its own <option>s.
  const CATEGORY_ICONS = {
    'Toys': 'assets/store-intro/category-icons/toys.png',
    'Games': 'assets/store-intro/category-icons/games.png',
    'Books': 'assets/store-intro/category-icons/books.png',
    'Adventures': 'assets/store-intro/category-icons/adventures.png',
    'Music': 'assets/store-intro/category-icons/music.png',
    'Art and Crafts': 'assets/store-intro/category-icons/art-and-crafts.png',
    'Sports': 'assets/store-intro/category-icons/sports.png',
    'Sweets': 'assets/store-intro/category-icons/sweets.png',
    'Special Rewards': 'assets/store-intro/category-icons/special-rewards.png',
    'Clothes': 'assets/store-intro/category-icons/clothes.png',
    'Science': 'assets/store-intro/category-icons/science.png',
  };

  const pendingPhotos = new Map(); // preview object URL -> { blob, fileName }
  let editing = null; // { kind: 'chores'|'store', item, isNew, original }
  let editPicture = null;
  let coinSaveTimer = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function slugify(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'item';
  }

  function setStatus(text, kind) {
    const el = $('setup-status');
    el.textContent = text;
    el.dataset.kind = kind || '';
  }

  // ---------- open / close ----------
  async function open(startTab) {
    pendingPhotos.clear();
    setStatus('');
    showTab(startTab || 'chores');
    renderAll();
    AppBridge.showScreen('setup-screen');
  }

  $('setup-back-btn').addEventListener('click', () => AppBridge.enterParentArea());

  // ---------- tabs ----------
  function showTab(tab) {
    document.querySelectorAll('.setup-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    document.querySelectorAll('.setup-panel').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== tab));
  }
  document.querySelectorAll('.setup-tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  function renderAll() {
    renderChores();
    renderStore();
    renderCategories();
    renderCategoryLimits();
    renderCoins();
    renderDashboardVisibility();
  }

  // ---------- All Kids Chores dashboard: who shows up ----------
  // Same immediate-save-on-change, no separate Done button, pattern as renderCategories() below --
  // one control per row, nothing to batch into a single submit. dashboardVisible defaults to true
  // (Supabase column default), so a kid with it unset still shows as checked here.
  function renderDashboardVisibility() {
    const box = $('setup-dashboard-list');
    box.innerHTML = '';
    const kids = loadProfiles();
    if (!kids.length) {
      box.innerHTML = '<p class="parent-card-note">No kids yet -- add one from the Grown-ups screen first.</p>';
      return;
    }
    kids.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'setup-row';
      row.innerHTML = `<span class="setup-row-text"><span class="setup-row-name">${esc(p.name)}</span></span>
        <input type="checkbox" class="switch" ${p.dashboardVisible !== false ? 'checked' : ''} aria-label="Show ${esc(p.name)} on the dashboard" />`;
      row.querySelector('input').addEventListener('change', async (e) => {
        const checked = e.target.checked;
        setStatus('Saving...');
        try {
          const familyId = ParentAuth.getFamilyId();
          const { error } = await supabaseClient.from('kids')
            .update({ dashboard_visible: checked }).eq('id', p.id).eq('family_id', familyId);
          if (error) throw error;
          p.dashboardVisible = checked;
          setStatus('✅ Saved', 'ok');
        } catch (err) {
          console.error('[Setup] could not save dashboard visibility:', err);
          e.target.checked = !checked; // roll back the toggle to match what's actually saved
          setStatus('Could not save -- check your connection', 'error');
        }
      });
      box.appendChild(row);
    });
  }

  // ---------- reward shop categories ----------
  // Each category can only be assigned to one pill at a time -- picking it in one <select>
  // disables that <option> in the other 7 until it's freed up again (changed back to "Not set"
  // or reassigned). Saves immediately on change, no separate Done button (there's only one
  // control per row, unlike the chore/store item editor). The category's own purchase-cooldown
  // setting (once a week, calendar vs. rolling) lives in its own section below
  // (renderCategoryLimits()), not inline here -- it needs more controls than fit in one row.
  function renderCategories() {
    const box = $('setup-categories-list');
    box.innerHTML = '';
    const assigned = getSettings().storePillCategories || {};
    PILL_SLOTS.forEach(({ color, label, swatch }) => {
      const row = document.createElement('div');
      row.className = 'setup-row';
      const current = assigned[color] || '';
      const usedElsewhere = new Set(
        PILL_SLOTS.filter((s) => s.color !== color).map((s) => assigned[s.color]).filter(Boolean)
      );
      const options = ['<option value="">— Not set —</option>']
        .concat(CATEGORY_OPTIONS.map((name) => {
          const disabled = usedElsewhere.has(name) && name !== current;
          return `<option value="${esc(name)}"${name === current ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(name)}</option>`;
        }));
      const iconUrl = CATEGORY_ICONS[current] || '';
      row.innerHTML = `<span class="setup-category-swatch" style="background:${swatch}"></span>
        <span class="setup-category-icon-preview" style="${iconUrl ? `background-image:url('${iconUrl}')` : ''}"></span>
        <span class="setup-row-text"><span class="setup-row-name">${esc(label)}</span></span>
        <select class="name-input small-input setup-category-select">${options.join('')}</select>`;
      row.querySelector('.setup-category-select').addEventListener('change', async (e) => {
        const next = { ...getSettings().storePillCategories, [color]: e.target.value || undefined };
        if (!e.target.value) delete next[color];
        const preview = row.querySelector('.setup-category-icon-preview');
        preview.style.backgroundImage = CATEGORY_ICONS[e.target.value] ? `url('${CATEGORY_ICONS[e.target.value]}')` : '';
        setStatus('Saving...');
        try {
          await saveStorePillCategories(next);
          setStatus('✅ Saved', 'ok');
        } catch (err) {
          console.error('[Setup] could not save reward shop categories:', err);
          setStatus('Could not save -- check your connection', 'error');
        }
        renderCategories();
        renderCategoryLimits(); // which categories are assignable just changed
      });
      box.appendChild(row);
    });
  }

  // ---------- reward shop category purchase limits ----------
  // Only categories currently on a pill are listed -- same reasoning as renderCategoryOptions()
  // below's item-editor dropdown: a category with no pill isn't reachable by a kid at all, so a
  // limit on it would do nothing. One control per row saves immediately, same pattern as
  // renderCategories() above; the "once a week" sub-controls (window type, reset day) only show up
  // once that row's own limit is turned on, and "Resets on..." only matters for calendar mode.
  function renderCategoryLimits() {
    const box = $('setup-category-limits-list');
    box.innerHTML = '';
    const assignedCategories = [...new Set(Object.values(getSettings().storePillCategories || {}))];
    if (!assignedCategories.length) {
      box.innerHTML = '<p class="parent-card-note">Assign a category to a pill above first.</p>';
      return;
    }
    const limits = getSettings().categoryLimits || {};
    assignedCategories.forEach((category) => {
      const cfg = limits[category] || null;
      const iconUrl = CATEGORY_ICONS[category] || '';
      const row = document.createElement('div');
      row.className = 'setup-row setup-row-wrap';
      row.innerHTML = `<span class="setup-category-icon-preview" style="${iconUrl ? `background-image:url('${iconUrl}')` : ''}"></span>
        <span class="setup-row-text"><span class="setup-row-name">${esc(category)}</span></span>
        <select class="name-input small-input setup-category-limit-select">
          <option value="">Any time</option>
          <option value="week"${cfg ? ' selected' : ''}>Once a week</option>
        </select>
        <div class="setup-category-limit-extra${cfg ? '' : ' hidden'}">
          <select class="name-input small-input setup-category-limit-type">
            <option value="calendar"${!cfg || cfg.windowType !== 'rolling' ? ' selected' : ''}>Calendar week</option>
            <option value="rolling"${cfg && cfg.windowType === 'rolling' ? ' selected' : ''}>Rolling 7 days from delivery</option>
          </select>
          <select class="name-input small-input setup-category-limit-start${cfg && cfg.windowType === 'rolling' ? ' hidden' : ''}">
            ${WEEKDAY_LABELS.map((wlabel, n) => `<option value="${n}"${cfg && cfg.weekStartDay === n ? ' selected' : ''}>Resets ${wlabel}</option>`).join('')}
          </select>
        </div>
        <div class="setup-category-lock-status${cfg ? '' : ' hidden'}">${categoryLockChipsHtml(category)}</div>`;
      const limitSelect = row.querySelector('.setup-category-limit-select');
      const extra = row.querySelector('.setup-category-limit-extra');
      const typeSelect = row.querySelector('.setup-category-limit-type');
      const startSelect = row.querySelector('.setup-category-limit-start');
      const lockStatus = row.querySelector('.setup-category-lock-status');

      async function save() {
        const next = { ...getSettings().categoryLimits };
        if (limitSelect.value === 'week') {
          next[category] = {
            limit: 'week',
            windowType: typeSelect.value === 'rolling' ? 'rolling' : 'calendar',
            weekStartDay: Number(startSelect.value) || 0,
          };
        } else {
          delete next[category];
        }
        setStatus('Saving...');
        try {
          await saveCategoryLimits(next);
          setStatus('✅ Saved', 'ok');
          // windowType/weekStartDay changes shift when each kid's lock resets, so recompute now
          // that getSettings().categoryLimits reflects what was just saved.
          lockStatus.innerHTML = categoryLockChipsHtml(category);
        } catch (err) {
          console.error('[Setup] could not save reward shop category limits:', err);
          setStatus('Could not save -- check your connection', 'error');
        }
      }

      limitSelect.addEventListener('change', () => {
        const on = limitSelect.value === 'week';
        extra.classList.toggle('hidden', !on);
        lockStatus.classList.toggle('hidden', !on);
        save();
      });
      typeSelect.addEventListener('change', () => {
        startSelect.classList.toggle('hidden', typeSelect.value === 'rolling');
        save();
      });
      startSelect.addEventListener('change', save);

      box.appendChild(row);
    });
  }

  // Per-kid lock status for a category's "once a week" rule -- admin-only visibility into
  // categoryLockInfo() (js/rewards-data.js), the same logic that already drives the real purchase
  // gate. One chip per kid, never a single category-wide status, since the lock itself is per kid
  // (a sibling buying from a category doesn't lock it for anyone else).
  function categoryLockChipsHtml(category) {
    return loadProfiles().map((k) => {
      const info = categoryLockInfo(k.id, category);
      return `<span class="setup-lock-chip${info ? ' locked' : ''}">${esc(k.name)}: ${esc(categoryLockStatusText(info))}</span>`;
    }).join('');
  }

  // info is whatever categoryLockInfo() returned: null (not locked), { waiting: true } (an
  // outstanding request from this category is still waiting on a parent, which has no fixed
  // resolution date), or { waiting: false, unlockAt } (locked until that moment).
  function categoryLockStatusText(info) {
    if (!info) return 'unlocked';
    if (info.waiting) return 'locked · waiting on delivery';
    const days = Math.ceil((info.unlockAt - new Date()) / 86400000);
    if (days <= 0) return 'locked · resets today';
    return `locked · resets in ${days} day${days === 1 ? '' : 's'}`;
  }

  // ---------- chores + store lists ----------
  function sharedDaysText(days) {
    if (!days || !days.length || days.length === 7) return 'Every day';
    return DAYS.filter((d) => days.includes(d.n)).map((d) => d.label).join(', ');
  }
  // "Everyone" chores show one shared schedule; chores targeting specific kids show each kid's
  // own days (see choreDaysForKid() in js/settings.js) since that's the whole point of picking
  // them out individually -- e.g. roommates splitting "Clean Room" on different days.
  function choreScheduleText(chore) {
    const kids = chore.kids || [];
    if (!kids.length) return `Everyone · ${sharedDaysText(chore.days)}`;
    return kids.map((id) => {
      const k = loadProfiles().find((p) => p.id === id);
      const name = k ? k.name : '?';
      return `${name}: ${sharedDaysText(choreDaysForKid(chore, id))}`;
    }).join(' · ');
  }
  function limitText(item) {
    if (item.limit === 'day') return 'Once a day';
    if (item.limit === 'week') return 'Once a week';
    if (item.limit === 'onceKid') return 'Once per kid, ever';
    if (item.limit === 'onceFamily') return 'Once for the whole family, ever';
    return 'Any time';
  }

  function renderList(container, items, describe, kind) {
    container.innerHTML = '';
    if (!items.length) {
      container.innerHTML = '<p class="parent-card-note">Nothing here yet.</p>';
      return;
    }
    items.forEach((item) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'setup-row';
      const badge = kind === 'chores' ? `🪙 ${item.coins}` : storeItemPriceBadge(item);
      row.innerHTML = `${pictureHtml(item.picture, 'pic-md')}<span class="setup-row-text"><span class="setup-row-name">${esc(item.name)}</span><span class="setup-row-meta">${esc(describe(item))}</span></span><span class="setup-row-coins">${esc(badge)}</span><span class="parent-kid-more">›</span>`;
      row.addEventListener('click', () => openEditor(kind, item));
      container.appendChild(row);
    });
  }

  function renderChores() {
    renderList($('setup-chore-list'), getSettings().chores, choreScheduleText, 'chores');
  }
  function renderStore() {
    renderList($('setup-store-list'), getSettings().store, (i) => {
      const forText = itemKidsText(i);
      return `${forText ? `${forText} · ` : ''}${limitText(i)} · ${storeItemCoinsText(i)}`;
    }, 'store');
  }

  // null (not just "Everyone") when unrestricted, so renderStore() above can leave the common
  // case -- every kid can buy it -- out of the row entirely instead of cluttering every item with
  // "Everyone ·". Only items actually limited to specific kids (e.g. a sleepover request arranged
  // for just one of them) get a visible tag.
  function itemKidsText(item) {
    const ids = item.kids || [];
    if (!ids.length) return null;
    const profiles = loadProfiles();
    const names = ids.map((id) => profiles.find((p) => p.id === id)?.name || '?');
    return `Just ${names.join(', ')}`;
  }

  // Real-world price, admin-facing only -- the dollar amount itself is never shown to a kid.
  function storeItemPriceBadge(item) {
    return item.dollarPriceCents ? `$${(item.dollarPriceCents / 100).toFixed(2)}` : '⚠️ Needs a price';
  }

  // Since the same item costs different coins for different kids (each has his own allowance
  // rate), show every kid's conversion here rather than picking just one to display.
  function storeItemCoinsText(item) {
    if (!item.dollarPriceCents) return 'Open to set a real-world price';
    const kids = loadProfiles();
    if (!kids.length) return 'Add a kid to see coin prices';
    return kids.map((k) => {
      const c = coinsForDollarPrice(item.dollarPriceCents, k);
      if (c == null) return `${k.name}: no allowance set`;
      const weeks = weeksToSaveText(c, k);
      return weeks ? `${k.name} 🪙${c} (${weeks})` : `${k.name} 🪙${c}`;
    }).join(' · ');
  }

  // How long this would take a kid to save up for, counting what he's already got saved toward
  // it -- same pace as the allowance rate itself (see weeklyEarnableCoins() in js/coins.js), so
  // it stays consistent with the coin price shown next to it. Admin-only, like everything else on
  // this screen -- a kid never sees this.
  function weeksToSaveText(coinsPrice, kid) {
    const weeklyRate = weeklyEarnableCoins(kid);
    if (weeklyRate <= 0) return null;
    const remaining = Math.max(0, coinsPrice - spendableCoins(kid.id));
    if (remaining <= 0) return 'ready now';
    const weeks = Math.ceil(remaining / weeklyRate);
    return `~${weeks} wk${weeks === 1 ? '' : 's'} to save`;
  }

  $('setup-add-chore-btn').addEventListener('click', () => openEditor('chores', null));
  $('setup-add-store-btn').addEventListener('click', () => openEditor('store', null));
  $('setup-item-amount').addEventListener('input', () => {
    if (editing && editing.kind === 'store') renderItemCoinsPreview();
  });

  // ---------- item editor ----------
  function openEditor(kind, item) {
    const isNew = !item;
    const base = item ? clone(item) : (kind === 'chores'
      ? { name: '', picture: { type: 'emoji', value: '⭐' }, coins: 2, kids: [], days: [], kidDays: {} }
      : { name: '', picture: { type: 'emoji', value: '🎁' }, dollarPriceCents: null, limit: null, category: null, kids: [] });
    editing = { kind, item: base, original: item, isNew };
    editPicture = base.picture;

    $('setup-item-title').textContent = `${isNew ? 'New' : 'Edit'} ${kind === 'chores' ? 'chore' : 'store item'}`;
    $('setup-item-name').value = base.name;
    $('setup-item-name').placeholder = kind === 'chores' ? 'e.g. Brush teeth' : 'e.g. Ice cream';
    const amountInput = $('setup-item-amount');
    if (kind === 'chores') {
      $('setup-item-amount-label').textContent = 'Coins earned';
      amountInput.step = '1';
      amountInput.max = '999';
      amountInput.inputMode = 'numeric';
      amountInput.value = base.coins;
    } else {
      $('setup-item-amount-label').textContent = 'Real-world price ($) -- you set this, the app works out the coins';
      amountInput.step = '0.01';
      amountInput.max = '9999';
      amountInput.inputMode = 'decimal';
      amountInput.value = base.dollarPriceCents != null ? (base.dollarPriceCents / 100).toFixed(2) : '';
    }
    // Who it's "for": chores use this to pick who the chore applies to, store items reuse the
    // exact same chip row (editing.item.kids, renderKidChips() below) to pick who's allowed to
    // buy it -- only the label and whether the day-picker also shows differ by kind.
    $('setup-item-kids-field').classList.remove('hidden');
    $('setup-item-kids-label').textContent = kind === 'chores' ? 'For' : 'Who can buy it?';
    $('setup-item-days-field').classList.toggle('hidden', kind !== 'chores');
    $('setup-item-limit-field').classList.toggle('hidden', kind !== 'store');
    $('setup-item-limit').value = base.limit || '';
    $('setup-item-category-field').classList.toggle('hidden', kind !== 'store');
    $('setup-item-url-field').classList.toggle('hidden', kind !== 'store');
    $('setup-item-url').value = base.url || '';
    $('setup-item-coins-field').classList.toggle('hidden', kind !== 'store');
    if (kind === 'store') { renderCategoryOptions(base.category); renderItemCoinsPreview(); }
    $('setup-item-delete-btn').classList.toggle('hidden', isNew);
    renderKidChips();
    if (kind === 'chores') renderDayChips();
    renderPicturePicker();
    $('setup-item-overlay').classList.remove('hidden');
    setTimeout(() => $('setup-item-name').focus(), 50);
  }

  function renderPicturePicker() {
    $('setup-pic-preview').classList.toggle('chore-photo-preview', editing?.kind === 'chores' && editPicture?.type === 'image');
    $('setup-pic-preview').innerHTML = pictureHtml(editPicture, 'pic-lg');
    const grid = $('setup-emoji-grid');
    grid.innerHTML = '';
    EMOJI_GROUPS.forEach((g) => {
      const h = document.createElement('div');
      h.className = 'setup-emoji-heading';
      h.textContent = g.name;
      grid.appendChild(h);
      g.items.forEach((e) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'setup-emoji' + (editPicture && editPicture.type === 'emoji' && editPicture.value === e ? ' selected' : '');
        b.textContent = e;
        b.addEventListener('click', () => { editPicture = { type: 'emoji', value: e }; renderPicturePicker(); });
        grid.appendChild(b);
      });
    });
  }

  // Options are only the categories currently assigned to one of the 8 shop pills (Reward Shop
  // tab above) -- never the full fixed 11, so an item can't be filed under a category no pill
  // actually shows right now and go invisible. `current` is the item's own saved category (may
  // not be assigned to a pill anymore, e.g. if a grown-up reassigned pills after the fact) -- kept
  // as a selected-but-otherwise-ordinary option so opening the editor again doesn't silently
  // blank it out.
  // Live preview as the admin types a real-world price -- shows each kid's coin cost, since the
  // same item costs different coins for different kids depending on each one's allowance rate.
  // Admin-only context (this whole editor), so a dollar amount being visible here is fine even
  // though kids never see one anywhere in the app themselves.
  function renderItemCoinsPreview() {
    const box = $('setup-item-coins-preview');
    const dollars = Number($('setup-item-amount').value);
    const cents = Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * 100) : null;
    if (!cents) { box.textContent = 'Type a price above to see what it costs in coins.'; return; }
    const kids = loadProfiles();
    if (!kids.length) { box.textContent = 'Add a kid in the Grown-ups area to see coin prices.'; return; }
    box.innerHTML = kids.map((k) => {
      const c = coinsForDollarPrice(cents, k);
      if (c == null) return `${esc(k.name)}: no allowance set yet (Coins tab)`;
      const weeks = weeksToSaveText(c, k);
      return weeks ? `${esc(k.name)}: 🪙 ${c} (${weeks})` : `${esc(k.name)}: 🪙 ${c}`;
    }).join('<br>');
  }

  function renderCategoryOptions(current) {
    const assigned = getSettings().storePillCategories || {};
    const active = [...new Set(Object.values(assigned).filter(Boolean))];
    if (current && !active.includes(current)) active.push(current);
    const options = ['<option value="">— Not set —</option>']
      .concat(active.map((name) => `<option value="${esc(name)}"${name === current ? ' selected' : ''}>${esc(name)}</option>`));
    $('setup-item-category').innerHTML = options.join('');
  }

  // Kid-targeting uses each kid's real (Supabase) id now, not their name -- real ids can't
  // collide or go stale the way matching by typed name could. Shared by both chores (who it
  // applies to) and store items (who's allowed to buy it) -- renderDayChips() only matters for
  // chores, so it's skipped entirely for a store item's kid-picker.
  function renderKidChips() {
    const box = $('setup-item-kids');
    box.innerHTML = '';
    const chosen = editing.item.kids || [];
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'setup-chip' + (chosen.length === 0 ? ' on' : '');
    all.textContent = 'Everyone';
    all.addEventListener('click', () => {
      editing.item.kids = [];
      renderKidChips();
      if (editing.kind === 'chores') renderDayChips();
    });
    box.appendChild(all);
    const kids = loadProfiles();
    kids.forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'setup-chip' + (chosen.includes(k.id) ? ' on' : '');
      b.textContent = k.name;
      b.addEventListener('click', () => {
        const list = editing.item.kids || [];
        editing.item.kids = list.includes(k.id) ? list.filter((id) => id !== k.id) : [...list, k.id];
        renderKidChips();
        if (editing.kind === 'chores') renderDayChips();
      });
      box.appendChild(b);
    });
    if (!kids.length) {
      const note = document.createElement('span');
      note.className = 'parent-card-note';
      note.textContent = 'Add a kid in the Grown-ups area first to target a specific kid.';
      box.appendChild(note);
    }
  }

  // "Everyone" chores (no specific kids picked) get one shared day row. Once specific kids are
  // picked, each gets his own day row instead -- that's the only way two kids sharing a chore
  // (e.g. roommates splitting "Clean Room") can land on different days for the same chore.
  function renderDayChips() {
    const box = $('setup-item-days');
    box.innerHTML = '';
    const kids = editing.item.kids || [];
    if (!kids.length) {
      box.classList.remove('setup-days-grouped');
      box.appendChild(buildDayChipRow(editing.item.days || [], (days) => { editing.item.days = days; }));
      return;
    }
    box.classList.add('setup-days-grouped');
    if (!editing.item.kidDays) editing.item.kidDays = {};
    const allKids = loadProfiles();
    kids.forEach((kidId) => {
      const kid = allKids.find((p) => p.id === kidId);
      const group = document.createElement('div');
      group.className = 'setup-days-kid-group';
      const label = document.createElement('div');
      label.className = 'setup-days-kid-name';
      label.textContent = kid ? kid.name : '?';
      group.appendChild(label);
      const current = editing.item.kidDays[kidId] || [];
      group.appendChild(buildDayChipRow(current, (days) => { editing.item.kidDays[kidId] = days; }));
      box.appendChild(group);
    });
  }

  // One row of day-of-week chips ("Every day" + Sun..Sat), backing either the shared `days` list
  // (Everyone chores) or one kid's entry in `kidDays` (specific-kid chores) -- same chip behavior
  // either way, just a different place the chosen list gets written back to.
  function buildDayChipRow(chosen, onChange) {
    const row = document.createElement('div');
    row.className = 'setup-chips';
    const every = document.createElement('button');
    every.type = 'button';
    every.className = 'setup-chip' + (chosen.length === 0 ? ' on' : '');
    every.textContent = 'Every day';
    every.addEventListener('click', () => { onChange([]); renderDayChips(); });
    row.appendChild(every);
    DAYS.forEach((d) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'setup-chip' + (chosen.includes(d.n) ? ' on' : '');
      b.textContent = d.label;
      b.addEventListener('click', () => {
        const list = chosen.includes(d.n) ? chosen.filter((n) => n !== d.n) : [...chosen, d.n];
        onChange(list.length === 7 ? [] : list);
        renderDayChips();
      });
      row.appendChild(b);
    });
    return row;
  }

  // Lets the uploaded picture get swapped in once the grown-up positions/zooms it in whichever
  // crop dialog matched the item kind (Chore Picture or Store Item Picture, below). Same
  // pendingPhotos/editPicture bookkeeping either way, so the rest of the editor (Done/Cancel,
  // persistPendingPhoto) doesn't need to know which dialog ran.
  function adoptPicture(blob) {
    const fileName = `${slugify($('setup-item-name').value || 'picture')}-${Date.now()}.jpg`;
    const previewUrl = URL.createObjectURL(blob);
    pendingPhotos.set(previewUrl, { blob, fileName });
    editPicture = { type: 'image', src: previewUrl };
    renderPicturePicker();
  }

  $('setup-pic-upload-btn').addEventListener('click', () => $('setup-pic-upload').click());
  $('setup-pic-upload').addEventListener('change', () => {
    const input = $('setup-pic-upload');
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    // Chores get the box matching .chore-card > .pic's real shape; store items get the box
    // matching .kz-pill__photo's real shape (see openStorePicCropper below) -- either way, an
    // interactive crop dialog, never the old blind auto-crop.
    const opener = editing && editing.kind === 'chores' ? openChorePicCropper : openStorePicCropper;
    const url = URL.createObjectURL(file);
    const img = new Image();
    // Passes the same blob URL on to the crop dialog's own <img> rather than revoking it here --
    // the dialog is the one that actually displays/draws this image, so it owns the URL's
    // lifetime now and revokes it once it's done (closeChorePicCropper/closeStorePicCropper).
    // Revoking it here, before the dialog's <img> had loaded it, used to leave that <img> broken
    // (crop box shows black, Save throws drawing it to canvas and silently does nothing).
    img.onload = () => opener(img, url);
    img.onerror = () => { URL.revokeObjectURL(url); alert("That picture couldn't be opened. Try a JPG or PNG photo."); };
    img.src = url;
  });

  // ---- Chore Picture crop dialog: same pan/zoom-inside-a-shaped-box interaction as js/app.js's
  // Child Photo crop dialog, just producing a pendingPhotos blob (via adoptPicture) instead of
  // uploading straight to a kid's profile -- the chore item itself isn't saved until Setup's own
  // Done button, same as every other picture choice here. ----
  let choreCropState = null;
  const choreCropPointers = new Map();
  let choreCropPinchStartDist = 0;
  let choreCropPinchStartScale = 1;
  const choreCropDialog = $('chore-pic-crop-dialog');
  const choreCropViewport = $('chore-pic-crop-viewport');
  const choreCropImg = $('chore-pic-crop-img');
  const choreCropBox = $('chore-pic-crop-box');
  const choreCropZoomInput = $('chore-pic-crop-zoom');
  let choreCropObjectUrl = null; // owns the blob URL from the file picker; revoked on close, below

  function openChorePicCropper(img, url) {
    if (choreCropObjectUrl) URL.revokeObjectURL(choreCropObjectUrl); // belt-and-suspenders, a previous attempt's leftover
    choreCropObjectUrl = url;
    choreCropImg.src = url;
    choreCropDialog.classList.remove('hidden');
    requestAnimationFrame(() => {
      const vpRect = choreCropViewport.getBoundingClientRect();
      const boxRect = choreCropBox.getBoundingClientRect();
      const boxLeft = boxRect.left - vpRect.left;
      const boxTop = boxRect.top - vpRect.top;
      const coverScale = Math.max(boxRect.width / img.naturalWidth, boxRect.height / img.naturalHeight);
      choreCropState = {
        naturalW: img.naturalWidth, naturalH: img.naturalHeight,
        boxLeft, boxTop, boxW: boxRect.width, boxH: boxRect.height,
        minScale: coverScale, maxScale: coverScale * 4, scale: coverScale,
      };
      choreCropState.offsetX = boxLeft + boxRect.width / 2 - (img.naturalWidth * coverScale) / 2;
      choreCropState.offsetY = boxTop + boxRect.height / 2 - (img.naturalHeight * coverScale) / 2;
      choreClampCropOffset();
      choreCropZoomInput.value = 0;
      choreRenderCropImage();
    });
  }

  function choreClampCropOffset() {
    const s = choreCropState;
    const dispW = s.naturalW * s.scale;
    const dispH = s.naturalH * s.scale;
    s.offsetX = dispW >= s.boxW
      ? Math.min(s.boxLeft, Math.max(s.boxLeft + s.boxW - dispW, s.offsetX))
      : s.boxLeft + (s.boxW - dispW) / 2;
    s.offsetY = dispH >= s.boxH
      ? Math.min(s.boxTop, Math.max(s.boxTop + s.boxH - dispH, s.offsetY))
      : s.boxTop + (s.boxH - dispH) / 2;
  }

  function choreRenderCropImage() {
    const s = choreCropState;
    choreCropImg.style.width = `${s.naturalW * s.scale}px`;
    choreCropImg.style.height = `${s.naturalH * s.scale}px`;
    choreCropImg.style.transform = `translate(${s.offsetX}px, ${s.offsetY}px)`;
  }

  function choreApplyCropZoom(newScaleRaw, anchorX, anchorY) {
    const s = choreCropState;
    const newScale = Math.min(s.maxScale, Math.max(s.minScale, newScaleRaw));
    const imgX = (anchorX - s.offsetX) / s.scale;
    const imgY = (anchorY - s.offsetY) / s.scale;
    s.scale = newScale;
    s.offsetX = anchorX - imgX * newScale;
    s.offsetY = anchorY - imgY * newScale;
    choreClampCropOffset();
    choreRenderCropImage();
    choreCropZoomInput.value = Math.round(((s.scale - s.minScale) / (s.maxScale - s.minScale || 1)) * 100);
  }

  choreCropZoomInput.addEventListener('input', (e) => {
    if (!choreCropState) return;
    const s = choreCropState;
    const t = Number(e.target.value) / 100;
    choreApplyCropZoom(s.minScale + t * (s.maxScale - s.minScale), s.boxLeft + s.boxW / 2, s.boxTop + s.boxH / 2);
  });

  function choreCropPoint(e) {
    const r = choreCropViewport.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  choreCropViewport.addEventListener('pointerdown', (e) => {
    if (!choreCropState) return;
    try { choreCropViewport.setPointerCapture(e.pointerId); } catch { /* pointer already gone -- harmless */ }
    choreCropPointers.set(e.pointerId, choreCropPoint(e));
    if (choreCropPointers.size === 2) {
      const pts = [...choreCropPointers.values()];
      choreCropPinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      choreCropPinchStartScale = choreCropState.scale;
    }
  });
  choreCropViewport.addEventListener('pointermove', (e) => {
    if (!choreCropState || !choreCropPointers.has(e.pointerId)) return;
    const prev = choreCropPointers.get(e.pointerId);
    const curr = choreCropPoint(e);
    choreCropPointers.set(e.pointerId, curr);
    if (choreCropPointers.size === 1) {
      choreCropState.offsetX += curr.x - prev.x;
      choreCropState.offsetY += curr.y - prev.y;
      choreClampCropOffset();
      choreRenderCropImage();
    } else if (choreCropPointers.size === 2 && choreCropPinchStartDist > 0) {
      const pts = [...choreCropPointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      choreApplyCropZoom(choreCropPinchStartScale * (dist / choreCropPinchStartDist), midX, midY);
    }
  });
  function choreCropPointerEnd(e) {
    choreCropPointers.delete(e.pointerId);
    if (choreCropPointers.size < 2) choreCropPinchStartDist = 0;
  }
  choreCropViewport.addEventListener('pointerup', choreCropPointerEnd);
  choreCropViewport.addEventListener('pointercancel', choreCropPointerEnd);

  function closeChorePicCropper() {
    choreCropDialog.classList.add('hidden');
    choreCropState = null;
    choreCropPointers.clear();
    choreCropPinchStartDist = 0;
    if (choreCropObjectUrl) { URL.revokeObjectURL(choreCropObjectUrl); choreCropObjectUrl = null; }
  }
  $('chore-pic-crop-cancel-btn').addEventListener('click', closeChorePicCropper);
  $('chore-pic-crop-save-btn').addEventListener('click', () => {
    if (!choreCropState) return;
    const s = choreCropState;
    // Keep floating-point rounding at the edges inside the original photo.
    const srcW = Math.min(s.naturalW, s.boxW / s.scale);
    const srcH = Math.min(s.naturalH, s.boxH / s.scale);
    const srcX = Math.max(0, Math.min(s.naturalW - srcW, (s.boxLeft - s.offsetX) / s.scale));
    const srcY = Math.max(0, Math.min(s.naturalH - srcH, (s.boxTop - s.offsetY) / s.scale));
    const outW = 110 * 5;
    const outH = 91 * 5;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    // Composite transparent pixels on the board color before JPEG export.
    ctx.fillStyle = '#fff0d0';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(choreCropImg, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
    closeChorePicCropper();
    canvas.toBlob((blob) => { if (blob) adoptPicture(blob); }, 'image/jpeg', 0.85);
  });

  // ---- Store Item Picture crop dialog: same pan/zoom-inside-a-shaped-box interaction as the
  // Chore Picture crop dialog above, just against #store-pic-crop-box's own shape (a stadium
  // matching .kz-pill__photo's real on-screen ratio, different from the chore photo) -- producing a
  // pendingPhotos blob (via adoptPicture) the same way. ----
  let storeCropState = null;
  const storeCropPointers = new Map();
  let storeCropPinchStartDist = 0;
  let storeCropPinchStartScale = 1;
  const storeCropDialog = $('store-pic-crop-dialog');
  const storeCropViewport = $('store-pic-crop-viewport');
  const storeCropImg = $('store-pic-crop-img');
  const storeCropBox = $('store-pic-crop-box');
  const storeCropZoomInput = $('store-pic-crop-zoom');
  let storeCropObjectUrl = null; // owns the blob URL from the file picker; revoked on close, below

  function openStorePicCropper(img, url) {
    if (storeCropObjectUrl) URL.revokeObjectURL(storeCropObjectUrl); // belt-and-suspenders, a previous attempt's leftover
    storeCropObjectUrl = url;
    storeCropImg.src = url;
    storeCropDialog.classList.remove('hidden');
    requestAnimationFrame(() => {
      const vpRect = storeCropViewport.getBoundingClientRect();
      const boxRect = storeCropBox.getBoundingClientRect();
      const boxLeft = boxRect.left - vpRect.left;
      const boxTop = boxRect.top - vpRect.top;
      const coverScale = Math.max(boxRect.width / img.naturalWidth, boxRect.height / img.naturalHeight);
      const containScale = Math.min(boxRect.width / img.naturalWidth, boxRect.height / img.naturalHeight);
      const minScale = containScale * 0.5;
      storeCropState = {
        naturalW: img.naturalWidth, naturalH: img.naturalHeight,
        boxLeft, boxTop, boxW: boxRect.width, boxH: boxRect.height,
        minScale, maxScale: coverScale * 4, scale: coverScale,
      };
      storeCropState.offsetX = boxLeft + boxRect.width / 2 - (img.naturalWidth * coverScale) / 2;
      storeCropState.offsetY = boxTop + boxRect.height / 2 - (img.naturalHeight * coverScale) / 2;
      storeClampCropOffset();
      storeCropZoomInput.value = Math.round(((coverScale - minScale) / (storeCropState.maxScale - minScale)) * 100);
      storeRenderCropImage();
    });
  }

  function storeClampCropOffset() {
    const s = storeCropState;
    const dispW = s.naturalW * s.scale;
    const dispH = s.naturalH * s.scale;
    s.offsetX = dispW >= s.boxW
      ? Math.min(s.boxLeft, Math.max(s.boxLeft + s.boxW - dispW, s.offsetX))
      : s.boxLeft + (s.boxW - dispW) / 2;
    s.offsetY = dispH >= s.boxH
      ? Math.min(s.boxTop, Math.max(s.boxTop + s.boxH - dispH, s.offsetY))
      : s.boxTop + (s.boxH - dispH) / 2;
  }

  function storeRenderCropImage() {
    const s = storeCropState;
    storeCropImg.style.width = `${s.naturalW * s.scale}px`;
    storeCropImg.style.height = `${s.naturalH * s.scale}px`;
    storeCropImg.style.transform = `translate(${s.offsetX}px, ${s.offsetY}px)`;
  }

  function storeApplyCropZoom(newScaleRaw, anchorX, anchorY) {
    const s = storeCropState;
    const newScale = Math.min(s.maxScale, Math.max(s.minScale, newScaleRaw));
    const imgX = (anchorX - s.offsetX) / s.scale;
    const imgY = (anchorY - s.offsetY) / s.scale;
    s.scale = newScale;
    s.offsetX = anchorX - imgX * newScale;
    s.offsetY = anchorY - imgY * newScale;
    storeClampCropOffset();
    storeRenderCropImage();
    storeCropZoomInput.value = Math.round(((s.scale - s.minScale) / (s.maxScale - s.minScale || 1)) * 100);
  }

  storeCropZoomInput.addEventListener('input', (e) => {
    if (!storeCropState) return;
    const s = storeCropState;
    const t = Number(e.target.value) / 100;
    storeApplyCropZoom(s.minScale + t * (s.maxScale - s.minScale), s.boxLeft + s.boxW / 2, s.boxTop + s.boxH / 2);
  });

  function storeCropPoint(e) {
    const r = storeCropViewport.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  storeCropViewport.addEventListener('pointerdown', (e) => {
    if (!storeCropState) return;
    try { storeCropViewport.setPointerCapture(e.pointerId); } catch { /* pointer already gone -- harmless */ }
    storeCropPointers.set(e.pointerId, storeCropPoint(e));
    if (storeCropPointers.size === 2) {
      const pts = [...storeCropPointers.values()];
      storeCropPinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      storeCropPinchStartScale = storeCropState.scale;
    }
  });
  storeCropViewport.addEventListener('pointermove', (e) => {
    if (!storeCropState || !storeCropPointers.has(e.pointerId)) return;
    const prev = storeCropPointers.get(e.pointerId);
    const curr = storeCropPoint(e);
    storeCropPointers.set(e.pointerId, curr);
    if (storeCropPointers.size === 1) {
      storeCropState.offsetX += curr.x - prev.x;
      storeCropState.offsetY += curr.y - prev.y;
      storeClampCropOffset();
      storeRenderCropImage();
    } else if (storeCropPointers.size === 2 && storeCropPinchStartDist > 0) {
      const pts = [...storeCropPointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      storeApplyCropZoom(storeCropPinchStartScale * (dist / storeCropPinchStartDist), midX, midY);
    }
  });
  function storeCropPointerEnd(e) {
    storeCropPointers.delete(e.pointerId);
    if (storeCropPointers.size < 2) storeCropPinchStartDist = 0;
  }
  storeCropViewport.addEventListener('pointerup', storeCropPointerEnd);
  storeCropViewport.addEventListener('pointercancel', storeCropPointerEnd);

  function closeStorePicCropper() {
    storeCropDialog.classList.add('hidden');
    storeCropState = null;
    storeCropPointers.clear();
    storeCropPinchStartDist = 0;
    if (storeCropObjectUrl) { URL.revokeObjectURL(storeCropObjectUrl); storeCropObjectUrl = null; }
  }
  $('store-pic-crop-cancel-btn').addEventListener('click', closeStorePicCropper);
  $('store-pic-crop-save-btn').addEventListener('click', () => {
    if (!storeCropState) return;
    const s = storeCropState;
    const srcX = (s.boxLeft - s.offsetX) / s.scale;
    const srcY = (s.boxTop - s.offsetY) / s.scale;
    const srcW = s.boxW / s.scale;
    const srcH = s.boxH / s.scale;
    const outW = 480;
    const outH = Math.round(outW / (s.boxW / s.boxH));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    // Zoomed out past "fits the box" leaves a gap on one or both axes -- fill it white first so
    // JPEG export (no alpha channel) doesn't turn that gap black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(storeCropImg, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
    closeStorePicCropper();
    canvas.toBlob((blob) => { if (blob) adoptPicture(blob); }, 'image/jpeg', 0.85);
  });

  function closeEditor() {
    $('setup-item-overlay').classList.add('hidden');
    editing = null;
  }

  $('setup-item-cancel-btn').addEventListener('click', closeEditor);

  // If a brand-new photo was picked for this item, upload it to Supabase Storage now and point
  // the item at its public URL. Items using an emoji, or an existing photo that was already
  // saved before, skip this entirely -- no upload needed. Works from any device.
  async function persistPendingPhoto(item) {
    if (!item.picture || item.picture.type !== 'image' || !pendingPhotos.has(item.picture.src)) return;
    const oldSrc = item.picture.src;
    const { blob, fileName } = pendingPhotos.get(oldSrc);
    const familyId = ParentAuth.getFamilyId();
    if (!familyId) throw new Error('Sign in to the Family Account first.');
    const path = `${familyId}/${fileName}`;
    const { error } = await supabaseClient.storage.from('pictures').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    const { data } = supabaseClient.storage.from('pictures').getPublicUrl(path);
    item.picture = { type: 'image', src: data.publicUrl };
    pendingPhotos.delete(oldSrc);
  }

  $('setup-item-done-btn').addEventListener('click', async () => {
    const name = $('setup-item-name').value.trim();
    if (!name) { $('setup-item-name').focus(); return; }
    const item = editing.item;
    if (editing.kind === 'chores') {
      const amount = Math.round(Number($('setup-item-amount').value));
      if (!Number.isFinite(amount) || amount < 0 || amount > 999) {
        alert('Please enter a number of coins from 0 to 999.');
        $('setup-item-amount').focus();
        return;
      }
      item.coins = amount;
    } else {
      const dollars = Number($('setup-item-amount').value);
      if (!Number.isFinite(dollars) || dollars <= 0 || dollars > 9999) {
        alert('Please enter the real-world price of this item, in dollars.');
        $('setup-item-amount').focus();
        return;
      }
      item.dollarPriceCents = Math.round(dollars * 100);
      item.limit = $('setup-item-limit').value || null;
      item.category = $('setup-item-category').value || null;
      item.url = $('setup-item-url').value.trim() || null;
    }
    item.name = name;
    item.picture = editPicture;
    // Drop any kidDays left over from a kid who's since been deselected -- stale entries are
    // harmless (choreDaysForKid only looks up kids actually in item.kids) but no reason to keep
    // syncing them to Supabase forever.
    if (editing.kind === 'chores' && item.kidDays) {
      const kept = {};
      (item.kids || []).forEach((id) => { if (item.kidDays[id]) kept[id] = item.kidDays[id]; });
      item.kidDays = kept;
    }

    const btn = $('setup-item-done-btn');
    btn.disabled = true;
    try {
      await persistPendingPhoto(item);
      if (editing.kind === 'chores') await saveChoreItem(item, editing.isNew);
      else await saveStoreItem(item, editing.isNew);
      closeEditor();
      renderAll();
    } catch (err) {
      console.error('[Setup] could not save:', err);
      alert(`Could not save: ${err.message || err}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('setup-item-delete-btn').addEventListener('click', async () => {
    if (!confirm(`Delete "${editing.original.name}"?`)) return;
    const btn = $('setup-item-delete-btn');
    btn.disabled = true;
    try {
      if (editing.kind === 'chores') await deleteChoreItem(editing.original.id);
      else await deleteStoreItem(editing.original.id);
      closeEditor();
      renderAll();
    } catch (err) {
      console.error('[Setup] could not delete:', err);
      alert(`Could not delete: ${err.message || err}`);
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- coins tab ----------
  // Chores has no fields of its own -- unlike Coloring/Math/Reading, which a kid could repeat
  // endlessly for coins and so need a real daily limit, a chore can only be done once a day (see
  // earnCoins() in js/coins.js), so there's nothing here to cap. Handled as an empty fields list,
  // not a special case, so renderCoins() below can just show an explanatory note in its place.
  const COIN_FIELDS = [
    { id: 'coloring', fields: [['perItem', 'Coins per saved picture'], ['minActions', 'Brush strokes or fills needed first'], ['dailyLimit', 'Daily limit']] },
    { id: 'chores', fields: [] },
    { id: 'math', fields: [['perItem', 'Coins per Practice round'], ['gamePerItem', 'Coins per game round'], ['dailyLimit', 'Daily limit']] },
    { id: 'reading', fields: [['perItem', 'Coins per Practice round'], ['gamePerItem', 'Coins per game round'], ['dailyLimit', 'Daily limit']] },
  ];

  // Saves ~700ms after the parent stops typing, instead of on every keystroke.
  function scheduleCoinSave() {
    clearTimeout(coinSaveTimer);
    setStatus('Saving...');
    coinSaveTimer = setTimeout(async () => {
      try {
        await saveCoinRules(getSettings().coinRules.sections);
        setStatus('✅ Saved', 'ok');
      } catch (err) {
        console.error('[Setup] could not save coin rules:', err);
        setStatus('Could not save -- check your connection', 'error');
      }
    }, 700);
  }

  function renderCoins() {
    const box = $('setup-coins');
    box.innerHTML = '';
    const sections = getSettings().coinRules.sections;
    COIN_FIELDS.forEach(({ id, fields }) => {
      const info = SECTION_INFO[id];
      const card = document.createElement('div');
      card.className = 'setup-coin-card';
      card.innerHTML = `<h3 class="parent-card-title">${info.emoji} ${esc(info.label)}</h3>`;
      if (!fields.length) {
        const note = document.createElement('p');
        note.className = 'parent-card-note';
        note.textContent = 'Each chore pays its own value, once a day -- no daily limit needed.';
        card.appendChild(note);
      }
      fields.forEach(([key, label]) => {
        const row = document.createElement('label');
        row.className = 'setup-field-inline';
        row.textContent = label;
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.max = '999';
        input.className = 'name-input small-input';
        input.value = sections[id][key];
        input.addEventListener('input', () => {
          const v = Math.round(Number(input.value));
          if (Number.isFinite(v) && v >= 0 && v <= 999) {
            sections[id][key] = v;
            renderOverall();
            refreshAllowanceSummaryIfAny();
            scheduleCoinSave();
          }
        });
        row.appendChild(input);
        card.appendChild(row);
      });
      box.appendChild(card);
    });
    renderOverall();
    renderAllowance();
  }

  function renderOverall() {
    // overallDailyLimit() (js/coins.js) already excludes chores -- no daily limit applies to
    // them -- so this reads that shared function rather than re-summing the sections locally,
    // which would've still counted chores' stale, no-longer-used stored daily limit value.
    $('setup-overall').innerHTML = `Overall daily limit (Coloring + Math + Reading): <strong>${overallDailyLimit()} coins</strong>`;
  }

  // ---------- allowance (admin-only; a kid is never shown a dollar amount anywhere) ----------
  // Which kid's allowance is currently showing in the Coins tab -- picked with a chip row, same
  // pattern as the chore "For" kid-targeting chips above.
  let selectedAllowanceKidId = null;
  let allowanceSaveTimer = null;

  function renderAllowanceKidChips() {
    const box = $('setup-allowance-kids');
    box.innerHTML = '';
    const kids = loadProfiles();
    if (!selectedAllowanceKidId || !kids.some((k) => k.id === selectedAllowanceKidId)) {
      selectedAllowanceKidId = kids[0] ? kids[0].id : null;
    }
    kids.forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'setup-chip' + (k.id === selectedAllowanceKidId ? ' on' : '');
      b.textContent = k.name;
      b.addEventListener('click', () => { selectedAllowanceKidId = k.id; renderAllowance(); });
      box.appendChild(b);
    });
    if (!kids.length) {
      const note = document.createElement('span');
      note.className = 'parent-card-note';
      note.textContent = 'Add a kid in the Grown-ups area first.';
      box.appendChild(note);
    }
  }

  function renderAllowanceSummary(kid) {
    const summary = $('setup-allowance-summary');
    // His own chores (kid/day-targeted, see weeklyChoresCoins() in js/coins.js) plus the other
    // sections' daily limits -- so this, and the allowance rate below, moves on its own whenever
    // you add/remove/re-price a chore, no separate "daily limit" bookkeeping needed.
    const weeklyCoins = weeklyEarnableCoins(kid);
    const rate = centsPerCoin(kid);
    if (!kid.weeklyAllowanceCents) {
      summary.textContent = weeklyCoins > 0
        ? `${kid.name} can earn up to ${weeklyCoins} coins a week from his chores and the sections above -- type a weekly allowance to turn that into a coin value.`
        : `Give ${kid.name} a chore, or set at least one section's daily limit above, first -- there's nothing to spread the allowance across yet.`;
    } else if (!rate) {
      summary.textContent = `${kid.name} can't earn any coins yet -- give him a chore, or set a daily limit above, first.`;
    } else {
      summary.innerHTML = `Each coin is worth <strong>$${(rate / 100).toFixed(2)}</strong> for ${esc(kid.name)} -- about $${((weeklyCoins * rate) / 100 / 7).toFixed(2)}/day on average, $${(kid.weeklyAllowanceCents / 100).toFixed(2)}/week.`;
    }
  }

  function refreshAllowanceSummaryIfAny() {
    const kid = loadProfiles().find((k) => k.id === selectedAllowanceKidId);
    if (kid) renderAllowanceSummary(kid);
  }

  function renderAllowance() {
    renderAllowanceKidChips();
    const kid = loadProfiles().find((k) => k.id === selectedAllowanceKidId);
    const input = $('setup-allowance-amount');
    if (!kid) {
      input.value = '';
      input.disabled = true;
      $('setup-allowance-summary').textContent = '';
      return;
    }
    input.disabled = false;
    input.value = kid.weeklyAllowanceCents != null ? (kid.weeklyAllowanceCents / 100).toFixed(2) : '';
    renderAllowanceSummary(kid);
  }

  function scheduleAllowanceSave(kidId, cents) {
    clearTimeout(allowanceSaveTimer);
    setStatus('Saving...');
    allowanceSaveTimer = setTimeout(async () => {
      // updateProfile() updates the local cache immediately and fires its own Supabase write in
      // the background, but never reports whether that write actually succeeded -- fine for most
      // callers, but this field is admin-entered data that looks "saved" for the rest of the
      // session either way, so silently swallowing a real failure (e.g. the weekly_allowance_cents
      // column not existing yet because supabase-weekly-allowance.sql hasn't been run) would mean
      // it quietly reverts on next reload with no explanation. Awaiting our own write here, same
      // table/column/value, just to surface a real error -- harmless if it duplicates the one
      // updateProfile already fired.
      const kid = updateProfile(kidId, { weeklyAllowanceCents: cents });
      try {
        const familyId = ParentAuth.getFamilyId();
        if (!familyId) throw new Error('Sign in to the Family Account first.');
        const { error } = await supabaseClient.from('kids').update({ weekly_allowance_cents: cents }).eq('id', kidId);
        if (error) throw error;
        setStatus('✅ Saved', 'ok');
      } catch (err) {
        console.error('[Setup] could not save allowance:', err);
        setStatus('Could not save -- check your connection', 'error');
      }
      if (kid) renderAllowanceSummary(kid);
      renderStore(); // the per-kid coin breakdown in the store list depends on this kid's rate
    }, 700);
  }

  $('setup-allowance-amount').addEventListener('input', () => {
    if (!selectedAllowanceKidId) return;
    const dollars = Number($('setup-allowance-amount').value);
    const cents = Number.isFinite(dollars) && dollars >= 0 ? Math.round(dollars * 100) : null;
    scheduleAllowanceSave(selectedAllowanceKidId, cents);
  });

  // Suggests limits from the store's prices: a typical (middle-priced) item should take about
  // the chosen number of days of full earning.
  $('setup-suggest-btn').addEventListener('click', () => {
    const days = Math.max(1, Math.round(Number($('setup-suggest-days').value) || 3));
    const store = getSettings().store;
    const sections = getSettings().coinRules.sections;
    const prices = store.map((i) => i.price).filter((p) => p > 0).sort((a, b) => a - b);
    const out = $('setup-suggest-result');
    out.classList.remove('hidden');
    if (!prices.length) {
      out.innerHTML = '<p class="parent-card-note">Add some store items with prices first.</p>';
      return;
    }
    const typical = prices[Math.floor(prices.length / 2)];
    const overall = Math.max(4, Math.ceil(typical / days));
    const chores = Math.round(overall * 0.4);
    const math = Math.round(overall * 0.25);
    const reading = Math.round(overall * 0.25);
    const coloring = Math.max(1, overall - chores - math - reading);
    const practice = (limit) => Math.max(1, Math.round(limit / 3));
    const game = (limit) => Math.max(1, Math.round(practice(limit) / 3));
    const s = {
      coloring: { perItem: Math.max(1, Math.round(coloring / 3)), dailyLimit: coloring, minActions: sections.coloring.minActions },
      chores: { dailyLimit: chores },
      math: { perItem: practice(math), gamePerItem: game(math), dailyLimit: math },
      reading: { perItem: practice(reading), gamePerItem: game(reading), dailyLimit: reading },
    };
    const total = coloring + chores + math + reading;
    const slow = store.filter((i) => i.price / total > 14);
    out.innerHTML = `
      <p>The middle store price is <strong>${typical} coins</strong>, so about <strong>${total} coins a day</strong>:</p>
      <ul>
        <li>🧹 Chores: up to ${chores} a day</li>
        <li>🔢 Math: ${s.math.perItem} per Practice round, ${s.math.gamePerItem} per game, up to ${math} a day</li>
        <li>📚 Reading: ${s.reading.perItem} per Practice round, ${s.reading.gamePerItem} per game, up to ${reading} a day</li>
        <li>🖍️ Coloring: ${s.coloring.perItem} per picture, up to ${coloring} a day</li>
      </ul>
      ${slow.map((i) => `<p class="setup-warn">⚠️ ${esc(i.name)} would take about ${Math.ceil(i.price / total)} days.</p>`).join('')}
      <button type="button" class="big-btn primary-btn" id="setup-suggest-use">Use these</button>`;
    $('setup-suggest-use').addEventListener('click', () => {
      Object.entries(s).forEach(([id, vals]) => Object.assign(sections[id], vals));
      out.classList.add('hidden');
      renderCoins();
      scheduleCoinSave();
    });
  });

  return { open };
})();
