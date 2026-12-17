// One shared connection to the family's cloud data. Created once at load time and reused
// everywhere (profiles.js, settings.js, coins.js, rewards-data.js, setup.js all read/write
// through this same client). The session (who the signed-in parent is) is kept in localStorage
// by the Supabase SDK itself, under the storageKey below, so a parent who signs in once on an
// iPad stays signed in across restarts -- see js/parent-auth.js for the sign-in flow itself.
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'family-app.supabase-auth',
  },
});

// autoRefreshToken schedules its refresh via a plain setTimeout, which iPad Safari can stop
// firing at all once the tab's backgrounded for a while (screen locked, app-switched away from --
// exactly what happens to whichever kid is waiting on a VS game for the other one to take their
// turn, over several rounds). If the access token expires with no refresh having run, every
// Supabase call silently starts failing as if signed out, with no error dialog -- indistinguishable
// from a real sign-out to whoever's holding that iPad. Supabase's own documented fix for
// browser/WebView backgrounding: stop the refresh loop while hidden (no point retrying into a
// throttled timer) and force an immediate refresh check the moment the tab's visible again,
// before whatever expired silently during that gap.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') supabaseClient.auth.startAutoRefresh();
  else supabaseClient.auth.stopAutoRefresh();
});
