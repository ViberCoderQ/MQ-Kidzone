const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const handlers = {};
const failure = new TypeError('Failed reading data from the file system');
const origin = 'https://example.test';
let offline, broken, hit, deleted, saved, requests = 0;
const cache = {
  async match() { return hit; },
  async delete(req) { deleted = req.url; },
  async put(req, copy) { saved = await copy.text(); }
};
vm.runInNewContext(fs.readFileSync(__dirname + '/../sw.js', 'utf8'), {
  self: { location: { origin }, addEventListener(type, fn) { handlers[type] = fn; } },
  URL, Headers, Response, console: { warn() {} },
  caches: { async open() { if (broken) throw failure; return cache; } },
  async fetch(req, options) {
    requests++;
    assert.equal(options.cache, 'no-store');
    if (offline) throw failure;
    return new Response('fresh');
  }
});
async function load(path, destination) {
  let result, done;
  handlers.fetch({
    request: { method: 'GET', url: origin + path, destination, mode: 'navigate' },
    respondWith(promise) { result = promise; },
    waitUntil(promise) { done = promise; }
  });
  await done;
  return (await result).text();
}
(async () => {
  const art = '/assets/coloring/studio-symbols.png';
  const frame = '/assets/free-draw/index.html?v=25';
  hit = { async arrayBuffer() { throw failure; } };
  assert.equal(await load(art, 'image'), 'fresh');
  assert.equal(deleted, origin + art);
  assert.equal(saved, 'fresh');
  broken = true;
  assert.equal(await load(frame, 'iframe'), 'fresh');
  assert.equal(await load(art, 'image'), 'fresh');
  broken = false;
  offline = true;
  hit = new Response('offline');
  assert.equal(await load(frame, 'iframe'), 'offline');
  hit = new Response('cached');
  assert.equal(await load(art, 'image'), 'cached');
  assert.equal(requests, 4);
  console.log('Unreadable cache body, unavailable storage and offline Coloring passed.');
})().catch(err => { console.error(err); process.exitCode = 1; });
