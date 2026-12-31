// Offline integration check for the editor bridge and Gallery document writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(__dirname + '/../js/' + name + '.js', 'utf8');
let profile = { id: 'alex' }, session, replayed;
const frame = {
  set src(value) { queueMicrotask(() => this.onload()); },
  contentWindow: { drawingEditor: {
    start(options) { session = options; },
    stop() { session = null; },
    replay(canvas, page) { replayed = page; return () => { replayed = null; }; }
  } }
};
const document = {
  getElementById: () => frame,
  querySelector: () => ({ classList: { contains: () => true } }),
  createElement: () => ({ remove() {} })
};
const records = new Map();
const db = { transaction: () => ({ objectStore: name => ({
  get: key => ({result:structuredClone(records.get(name + key)),set onsuccess(fn){fn()}}),
  put: value => records.set(name + (value.id || value.profileId), structuredClone(value))
}) }) };
const app = vm.runInNewContext(read('gallery') + `
  openGalleryDb = async () => db;
  txDone = async () => {};
  idbRequest = async req => req.result;

` + read('free-draw') + '\nFreeDraw', {
  Image: class { async decode() {} },
  ParentAuth: { getFamilyId: () => profile ? 'family' : null, notice: 'Sign in' },
  getActiveProfileId: () => 'sam',
  document, console, structuredClone, db, setTimeout, clearTimeout, getData: () => ({}), setData() {}, localStorage: { length: 0 }, getActiveProfile: () => profile
});
const canvas = { width: 800, height: 400, toDataURL: () => 'data:image/png;base64,AA==' };
const credits = [];
const options = {
  show() {}, finish() {}, notify: assert.fail,
  reward: (child, piece, edits) => credits.push([child.id, piece.id, edits])
};
(async () => {
  const draft = { w: 800, h: 400, ops: [{ kind: 'pen' }] };
  await app.open(options);
  records.set('drawing-statealex', structuredClone({ profileId: profile.id, choices: {}, draft }));
  app.leave();
  const piece = { id: 'first', profileId: profile.id, coinsPaid: true, drawing: draft };
  records.set('artworksfirst', structuredClone(piece));
  await app.open({ ...options, piece, asCopy: true });
  await session.save(canvas, session.drawing, 0, {});
  session.finish(true);
  assert.equal(credits.length, 0);
  assert.equal(records.size, 3);
  await app.open({ ...options, piece });
  session.drawing.ops.push({ kind: 'fill' });
  assert.equal(session.persist, undefined);
  await session.save(canvas, session.drawing, 1, {});
  session.finish(true);
  assert.deepEqual(credits, [['alex', 'first', 1]]);
  assert.equal(records.get('artworksfirst').coinsPaid, true);
  assert.equal(records.get('artworksfirst').drawing.ops.length, 2);
  assert.equal(piece.drawing.ops.length, 1);
  await app.open(options);
  assert.equal(session.drawing, null);
  assert.equal(typeof session.recover, 'function');
  await session.save(canvas, { w: 800, h: 400, ops: [{ kind: 'scene', name: 'Space' }] }, 0, {});
  session.finish(true);
  assert.deepEqual(records.get('drawing-statealex').draft, draft);
  await app.open(options);
  assert.equal(session.drawing, null);
  assert.deepEqual(session.recover(), draft);
  app.leave();
  const [giraffe, horse] = ['giraffe', 'horse'].map(id => ({ id, name: id, src: id + '.png' }));
  for (const item of [giraffe, horse]) {
    await app.open({ ...options, item });
    assert.equal(session.drawing, null);
    assert.equal(session.image().src, item.src);
    const choices = records.get('drawing-statealex').choices;
    choices.bookDrafts ??= {};
    choices.bookDrafts[item.id] = structuredClone({ ...draft, book: item });
    app.leave();
  }
  await app.open({ ...options, item: giraffe });
  assert.equal(session.drawing.book.id, 'giraffe');
  await session.save(canvas, session.drawing, 1, {});
  session.finish(true);
  const savedBook = records.get('artworks' + credits.at(-1)[1]);
  assert.equal(savedBook.mode, 'fill');
  assert.equal(savedBook.templateId, 'giraffe');
  await app.open({ ...options, item: giraffe });
  assert.equal(session.drawing, null);
  app.leave();
  await app.open({ ...options, item: horse });
  assert.equal(session.drawing.book.id, 'horse');
  app.leave();
  await app.open(options);
  assert.equal(session.drawing, null);
  const recovered = session.recover();
  assert.deepEqual(recovered, draft);
  await session.save(canvas, recovered, 0, {});
  session.finish(true);
  assert.equal(records.get('drawing-statealex').draft, null);
  assert.equal(records.get('drawing-statealex').choices.bookDrafts.horse.book.id, 'horse');
  await app.open(options);
  assert.equal(session.recover, null);
  assert.equal(session.drawing, null);
  app.leave();
  profile = { id: 'sam' };
  await app.open({ ...options, piece });
  assert.equal(session, null);
  await app.open(options);
  assert.equal(session.drawing, null);
  assert.equal(session.recover, null);
  app.leave();
  const cancel = app.replay({ append() {}, classList: { add() {}, remove() {} } }, draft, assert.fail);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(replayed, draft);
  cancel();
  assert.equal(replayed, null);
  let disconnected;
  await app.open({ ...options, finish: (_, __, expired) => { disconnected = expired; } });
  profile = null;
  const paid = credits.length;
  await session.save(canvas, draft, 1, {});
  session.finish(true);
  assert(disconnected);
  assert.equal(credits.length, paid);
  assert([...records.values()].some(p => p.profileId === 'sam' && p._pending));
  console.log('Free Draw and per-page Coloring Book drafts, profile isolation, copy, edit, coin eligibility and replay cancellation passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
