// Family Account: the ONE real login in this app. A parent signs in here once per iPad (in the
// Grown-ups area); kids never see this and never get their own Supabase login -- the "whose
// gallery/coins am I looking at" switching on the sign-in keyboard stays purely local, same as
// before. Once signed in, the session is kept by the Supabase SDK itself (see
// js/supabase-client.js) and survives restarts until someone taps Sign Out.
//
// First sign-up also creates this parent's single `families` row, which every other table
// (kids, chores, store, coin_ledger, ...) is scoped to via Row Level Security.
const ParentAuth = (() => {
  const $ = (id) => document.getElementById(id);

  let currentFamily = null; // { id, name } once signed in, else null
  let settled = false;
  let generation = 0, owner = null, pendingUser = null, retry, attempts = 0;
  let signingOut = false, notice = '', checking;
  const marker = 'family-app.signed-in-before';
  function remember(value) {
    try {
      if (value) localStorage.setItem(marker, '1');
      else localStorage.removeItem(marker);
    } catch { /* A storage failure must not block sign-in. */ }
  }
  function expectedSession() {
    try { return !!(localStorage.getItem(marker) || localStorage.getItem('family-app.supabase-auth')); }
    catch { return false; }
  }
  let expected = expectedSession();
  let readyResolve;
  const readyPromise = new Promise((r) => { readyResolve = r; });
  const changeListeners = []; // called with the family id (or null) whenever sign-in state settles

  function getFamilyId() {
    return currentFamily ? currentFamily.id : null;
  }

  function getCurrentFamily() {
    return currentFamily;
  }

  // Fires after every sign-in/sign-out/initial-session-check, once `currentFamily` is current.
  // `ready` additionally resolves (once) the very first time this happens, so other modules can
  // wait for "do we know yet whether someone's signed in" the same way app.js already waits on
  // settings.js's settingsReady.
  function onChange(cb) {
    changeListeners.push(cb);
    // A saved session may finish restoring before profiles.js or other scripts load.
    // A settled null also matters so signed-out listeners can finish initialization.
    if (settled) notifyListener(cb);
  }
  function notifyListener(cb) {
    try { cb(getFamilyId()); } catch (err) { console.error('[ParentAuth] onChange listener failed:', err); }
  }
  function notifyChange() {
    settled = true;
    readyResolve();
    changeListeners.forEach(notifyListener);
  }

  function showError(message) {
    const el = $('family-account-error');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('hidden', !message);
  }

  function renderSignedOut() {
    currentFamily = null;
    $('family-account-signed-out').classList.remove('hidden');
    $('family-account-signed-in').classList.add('hidden');
    notifyChange();
  }

  function renderSignedIn(user, family) {
    currentFamily = family;
    notice = '';
    $('family-password').value = '';
    showError('');
    $('family-account-signed-out').classList.add('hidden');
    $('family-account-signed-in').classList.remove('hidden');
    $('family-account-email-line').textContent = `✅ Signed in as ${user.email}`;
    notifyChange();
  }

  // Finds this parent's family row, creating it the first time they ever sign in. Supabase fires
  // onAuthStateChange for every sign-in, including ones we also drive by hand (e.g. right after
  // signUp()), so two calls can land here for the same brand-new user at once; if the insert
  // loses that race (23505 = unique_violation on owner_id), just re-select instead of failing.
  async function ensureFamilyRow(user) {
    const { data: existing, error: selErr, status } = await supabaseClient
      .from('families').select('id, name').eq('owner_id', user.id).maybeSingle();
    if (selErr) {
      if (status === 401) throw Object.assign(new Error('Family session rejected'), { status });
      throw selErr;
    }
    if (existing) return existing;
    const { data: created, error: insErr } = await supabaseClient
      .from('families').insert({ owner_id: user.id }).select('id, name').single();
    if (!insErr) return created;
    if (insErr.code === '23505') {
      const { data: retry, error: retryErr } = await supabaseClient
        .from('families').select('id, name').eq('owner_id', user.id).single();
      if (retryErr) throw retryErr;
      return retry;
    }
    throw insErr;
  }

  function signedOut(expired) {
    if (expired) remember(true);
    generation++;
    clearTimeout(retry);
    pendingUser = owner = null;
    attempts = 0;
    notice = expired ? 'Family sign-in needed. Tap the lock and sign in again to resume sync.' : '';
    showError(expired ? 'Sign in again with the same family account to resume syncing saved pictures.' : '');
    $('family-password').value = '';
    renderSignedOut();
  }

  function connect(user) {
    if (owner === user.id || pendingUser === user.id) return;
    if (owner && owner !== user.id) signedOut(false);
    expected = true;
    remember(true);
    pendingUser = user.id;
    clearTimeout(retry);
    const id = ++generation;
    // Leave the SDK auth callback before starting another Supabase request.
    setTimeout(async () => {
      if (id !== generation) return;
      try {
        const family = await ensureFamilyRow(user);
        if (id !== generation) return;
        pendingUser = null;
        owner = user.id;
        attempts = 0;
        renderSignedIn(user, family);
      } catch (err) {
        if (id !== generation) return;
        pendingUser = null;
        if (err.status === 401 || ['PGRST301','PGRST303'].includes(err.code)) {
          if (attempts++ === 0) {
            try {
              const { data, error } = await supabaseClient.auth.refreshSession();
              if (id !== generation) return;
              if (data?.session?.user) return connect(data.session.user);
              if (!error || [400,401,403].includes(error.status)) return signedOut(true);
            } catch { /* Follow the connection retry path below. */ }
            if (id !== generation) return;
          } else return signedOut(true);
        }
        notice = 'Could not load family profiles. Check your connection.';
        showError(notice);
        renderSignedOut();
        if (attempts < 5) retry = setTimeout(restore, 2000 * ++attempts);
      }
    }, 0);
  }

  async function restore() {
    if (document.hidden || navigator.onLine === false || signingOut || pendingUser || owner || !expected) return;
    const id = generation;
    try {
      const { data, error } = await supabaseClient.auth.getSession();
      if (id !== generation) return;
      if (data?.session?.user) connect(data.session.user);
      else if (error && [400,401,403].includes(error.status)) signedOut(true);
    } catch { /* Retry on the next reconnect. */ }
  }

  // A denied table request alone doesn't prove that the login expired.
  // Verify the current user once for all simultaneous Gallery failures.
  async function verifySession(family) {
    if (!family || family !== getFamilyId()) return 'expired';
    if (checking?.id === generation) return checking.promise;
    const id = generation;
    const promise = (async () => {
      const { data, error } = await supabaseClient.auth.getUser();
      if (id !== generation) return 'expired';
      if (data?.user?.id === owner) return 'denied';
      if (error && ![401,403].includes(error.status) && error.name !== 'AuthSessionMissingError') return 'offline';
      const refreshed = await supabaseClient.auth.refreshSession();
      if (id !== generation) return 'expired';
      if (refreshed.data?.session?.user?.id === owner) return 'retry';
      if (refreshed.error && ![400,401,403].includes(refreshed.error.status) &&
          refreshed.error.name !== 'AuthSessionMissingError') return 'offline';
      signedOut(true);
      return 'expired';
    })().catch(() => 'offline');
    checking = { id, promise };
    try { return await promise; }
    finally { if (checking?.promise === promise) checking = null; }
  }

  async function signUp() {
    const email = $('family-email').value.trim();
    const password = $('family-password').value;
    if (!email || !password) { showError('Enter an email and password first.'); return; }
    if (password.length < 6) { showError('Password needs to be at least 6 characters.'); return; }
    showError('');
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) { showError(error.message); return; }
    if (!data.session) {
      showError('Account created! Check that email to confirm it, then come back and Sign In.');
      return;
    }
    // Don't call handleSignedIn() here too -- a session just got established, so
    // onAuthStateChange below is about to fire for it on its own.
  }

  async function signIn() {
    const email = $('family-email').value.trim();
    const password = $('family-password').value;
    if (!email || !password) { showError('Enter your email and password.'); return; }
    showError('');
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) { showError(error.message); return; }
    // onAuthStateChange below picks up the new session and renders the signed-in state.
  }

  async function signOut() {
    if (signingOut) return;
    signingOut = true;
    const id = generation;
    try {
      const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
      if (error) throw error;
      expected = false;
      remember(false);
      if (id === generation) signedOut(false);
    } catch {
      showError('Could not sign out on this device. Check your connection and try again.');
    } finally { signingOut = false; }
  }

  async function init() {
    $('family-signup-btn').addEventListener('click', signUp);
    $('family-signin-btn').addEventListener('click', signIn);
    $('family-signout-btn').addEventListener('click', signOut);

    window.addEventListener('online', restore);
    document.addEventListener('visibilitychange', restore);
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session?.user) connect(session.user);
      else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        if (signingOut) { expected = false; remember(false); }
        signedOut(expected);
      }
    });
  }

  return { init, verifySession, get notice() { return notice; }, getFamilyId, getCurrentFamily, onChange, get ready() { return readyPromise; } };
})();

ParentAuth.init();
