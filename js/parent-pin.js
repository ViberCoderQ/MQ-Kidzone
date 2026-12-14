// The parent PIN. Only a hash of it is ever stored, never the PIN in the clear. Synced through
// Supabase on the family's own row (see supabase-parent-pin.sql) so every iPad signed in to the
// same family shares one PIN -- changing it on one device takes effect on all of them. Still
// cached in localStorage underneath so hasParentPin()/checkParentPin() stay synchronous and keep
// working offline, same as before this synced; a signed-out or offline device just falls back to
// whatever hash it last saw.
const PIN_HASH_KEY = 'family-app.parent-pin-hash';
const PIN_LENGTH = 4;

async function hashPin(pin) {
  const text = `family-app-pin:${pin}`;
  if (window.crypto && crypto.subtle) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback for the rare browser without crypto.subtle (it needs https or localhost).
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return `djb2-${h.toString(16)}`;
}

// Resolves once the first attempt to pull the synced PIN down has finished (or there's no family
// to pull it from), so callers that are about to decide "create a PIN" vs. "unlock with it" --
// js/app.js's openParentEntry() -- can wait a moment for the real value instead of possibly acting
// on a brand-new device's empty localStorage and offering to overwrite an already-set family PIN.
let parentPinReadyResolve;
const parentPinReady = new Promise((r) => { parentPinReadyResolve = r; });

// Pulled down fresh whenever sign-in state settles (ParentAuth.onChange, below) so a PIN changed
// on another iPad shows up here without needing a reload -- same "refresh on sign-in" pattern
// js/settings.js's refreshSharedData() already uses for chores/store/coin rules.
async function refreshParentPin() {
  const familyId = ParentAuth.getFamilyId();
  if (familyId) {
    const { data, error } = await supabaseClient.from('families').select('parent_pin_hash').eq('id', familyId).single();
    if (error) console.error('[ParentPin] could not load the synced PIN -- has supabase-parent-pin.sql been run yet?', error);
    else if (data && data.parent_pin_hash) setData(PIN_HASH_KEY, data.parent_pin_hash);
  }
  parentPinReadyResolve();
}
ParentAuth.onChange(() => { refreshParentPin(); });

function hasParentPin() {
  return !!getData(PIN_HASH_KEY, null);
}

async function setParentPin(pin) {
  const hash = await hashPin(pin);
  setData(PIN_HASH_KEY, hash);
  const familyId = ParentAuth.getFamilyId();
  if (!familyId) return;
  const { error } = await supabaseClient.from('families').update({ parent_pin_hash: hash }).eq('id', familyId);
  if (error) console.error('[ParentPin] could not sync the new PIN to other iPads:', error);
}

async function checkParentPin(pin) {
  const stored = getData(PIN_HASH_KEY, null);
  return !!stored && stored === (await hashPin(pin));
}
