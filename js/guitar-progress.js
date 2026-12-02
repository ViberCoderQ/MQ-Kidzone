// Guitar progress (song/chord stars, completed lessons, handedness) -- synced through Supabase
// per kid (js/profiles.js's kids cache, guitar_data column), same pattern as savingsGoal, so a
// kid's guitar progress follows him to any iPad instead of staying stuck in whichever iPad's
// browser storage he happened to be using. The original vendor prototype (music/guitar.html)
// shipped with its own localStorage-only, name-keyed storage against a hardcoded Guest/Keaton/
// Finn/Jaxon roster -- its own patched identity/persistence glue (near the end of that file) calls
// into this module instead, reading/writing the exact same data shape its lesson/passport code
// already expected, so none of the actual instrument/lesson logic needed to change.
//
// Exposed on window (not wrapped in an IIFE's local scope) so the same-origin guitar.html iframe
// can reach it via top.GuitarProgress -- same convention top.getActiveProfile()/top.AppBridge
// already use for every other instrument (see js/music.js's own header comment).
function defaultGuitarData() {
  return { songProgress: {}, lessons: [], hand: null };
}

function loadGuitarData(profileId) {
  const p = loadProfiles().find((k) => k.id === profileId);
  return (p && p.guitarData) || defaultGuitarData();
}

function saveGuitarData(profileId, data) {
  updateProfile(profileId, { guitarData: data });
}

window.GuitarProgress = { load: loadGuitarData, save: saveGuitarData };
