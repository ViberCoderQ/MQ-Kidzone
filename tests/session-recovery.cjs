const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../js/parent-auth.js', 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 8));
const session = { user: { id: 'parent', email: 'parent@example.test' } };
const marker = 'family-app.signed-in-before';
function device(storage = new Map()) {
  let change;
  const events = {}, buttons = {};
  const auth = {
    onAuthStateChange(fn) { change = fn; },
    getSession: async () => ({ data: { session } }),
    getUser: async () => ({ data: { user: session.user } }),
    signOut: async options => {
      assert.equal(options.scope, 'local');
      change('SIGNED_OUT', null);
      return {};
    }
  };
  const client = { auth, from() { return this; }, select() { return this; }, eq() { return this; },
    maybeSingle: async () => ({ data: { id: 'home' } }) };
  const listen = (key, fn) => { events[key] = fn; };
  const api = vm.runInNewContext(source + '\nParentAuth', {
    console, setTimeout, clearTimeout, window: { addEventListener: listen },
    navigator: { onLine: true }, supabaseClient: client,
    localStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) },
    document: { addEventListener: listen, getElementById(id) {
      return buttons[id] ||= { addEventListener(key, fn) { this[key] = fn; },
        classList: { add() {}, remove() {}, toggle() {} } };
    } }
  });
  return { api, auth, client, events, buttons, change, storage };
}

(async () => {
  const a = device(), b = device();
  for (const d of [a,b]) d.change('INITIAL_SESSION', session);
  await Promise.all([a.api.ready, b.api.ready]);
  await a.buttons['family-signout-btn'].click();
  assert.equal(a.api.getFamilyId(), null);
  assert(!a.storage.has(marker));
  assert.equal(b.api.getFamilyId(), 'home');
  assert.equal(await b.api.verifySession('home'), 'denied');
  let count = 0;
  b.auth.getUser = async () => ({ error: { status: 401 } });
  b.auth.refreshSession = async () => { count++; return { data: { session } }; };
  const results = await Promise.all([b.api.verifySession('home'), b.api.verifySession('home')]);
  assert.deepEqual(results, ['retry','retry']);
  assert.equal(count, 1);
  b.auth.refreshSession = async () => ({ error: { status: 400 } });
  assert.equal(await b.api.verifySession('home'), 'expired');
  assert.equal(b.api.getFamilyId(), null);
  assert.match(b.api.notice, /sign in again/);
  const reopened = device(b.storage);
  reopened.change('INITIAL_SESSION', null);
  assert.match(reopened.api.notice, /sign in again/);
  reopened.change('SIGNED_IN', session);
  await wait();
  assert.equal(reopened.api.notice, '');
  assert.equal(reopened.api.getFamilyId(), 'home');
  const c = device();
  let resolve;
  c.client.maybeSingle = () => new Promise(done => { resolve = done; });
  c.change('INITIAL_SESSION', session);
  await wait();
  c.change('SIGNED_OUT', null);
  resolve({ data: { id: 'old' } });
  await wait();
  assert.equal(c.api.getFamilyId(), null);
  const d = device();
  const lookup = d.client.maybeSingle;
  d.client.maybeSingle = async () => ({ error: new Error('offline') });
  d.change('INITIAL_SESSION', session);
  await d.api.ready;
  d.client.maybeSingle = lookup;
  await d.events.online();
  await wait();
  assert.equal(d.api.getFamilyId(), 'home');
  console.log('Device-only sign-out, concurrent refresh, expired session, restart, stale response and reconnect passed.');
})().catch(err => { console.error(err); process.exitCode = 1; });
