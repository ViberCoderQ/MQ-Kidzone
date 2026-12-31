const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const app = process.argv[2] || path.join(__dirname, '..');

async function check(late, signedIn) {
  const session = signedIn ? { user: { id: 'parent' } } : null;
  let change;
  const context = vm.createContext({
    console, clearTimeout, setTimeout,
    window: { addEventListener() {} },
    document: { addEventListener() {}, getElementById: () => ({
      addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }
    }) },
    supabaseClient: {
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange(cb) { change = cb; cb('INITIAL_SESSION', session); }
      },
      from: () => ({
        select() { return this; }, eq() { return this; },
        maybeSingle: async () => ({ data: { id: 'family' } }),
        order: async () => ({ data: [{ id: 'kid', name: 'Sam' }] })
      })
    }
  });
  const run = code => vm.runInContext(code, context);
  const load = file => run(fs.readFileSync(path.join(app, 'js', file), 'utf8'));
  const settle = () => new Promise(resolve => setTimeout(resolve, 5));
  load('parent-auth.js');
  if (late) await settle();
  load('profiles.js');
  run('let ready = false; kidsReady.then(() => { ready = true; })');
  await settle();
  assert.equal(run('loadProfiles().length'), signedIn ? 1 : 0, 'restored profile count');
  assert.ok(run('ready'), 'profile loading must finish even when signed out');
  change('SIGNED_OUT', null);
  await settle();
  assert.equal(run('loadProfiles().length'), 0);
  change('SIGNED_IN', { user: { id: 'parent' } });
  await settle();
  assert.equal(run('loadProfiles()[0].name'), 'Sam');
}
(async () => {
  for (const late of [true, false]) {
    for (const signedIn of [true, false]) await check(late, signedIn);
  }
  console.log('Session restore passed for both script timings and both login states.');
})();
