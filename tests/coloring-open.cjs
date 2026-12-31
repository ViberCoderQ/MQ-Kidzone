const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(__dirname + '/../js/' + name + '.js', 'utf8');
let session, project, attempts = 0, blocked = true;
const notices = [];
const frame = {
  set src(url) {
    if (++attempts > 1) queueMicrotask(() => this.onload());
  },
  contentWindow: { drawingEditor: { start(options) { session = options; } } }
};
const app = vm.runInNewContext(read('gallery') + `
  openGalleryDb = () => galleryDbPromise ||= connect();
  saveDrawingProject = async (id, source, canvas, page, project) => capture(project);
` + read('free-draw') + '\nFreeDraw', {
  document: {
    getElementById: () => frame,
    querySelector: () => ({ classList: { contains: () => true } })
  },
  getActiveProfile: () => ({ id: 'child' }), getData: () => ({}), setData() {},
  console: { error() {}, warn() {} }, DOMException, clearTimeout,
  setTimeout: (fn, ms) => setTimeout(fn, ms === 4000 ? 5 : 25),
  capture(value) { project = value; },
  connect() {
    if (blocked) return new Promise(() => {});
    return Promise.resolve({ transaction: () => ({ objectStore: () => ({
      get() {
        const request = { result: { choices: {}, draft: { ops: [{ kind: 'pen' }] } } };
        queueMicrotask(() => request.onsuccess());
        return request;
      }
    }) }) });
  }
});
const options = { notify: message => notices.push(message), show() {}, finish() {} };
(async () => {
  await app.open(options);
  assert.match(notices.pop(), /try again/);
  await app.open(options);
  assert.equal(attempts, 2);
  assert.match(notices.pop(), /drafts/);
  await session.save({}, { ops: [] }, 0, {});
  assert.equal(project.keepDrawingState, true);
  session.finish(true);
  blocked = false;
  await app.open(options);
  assert.equal(session.recover().ops[0].kind, 'pen');
  assert.equal(notices.length, 0);
  console.log('Stalled editor retry, unavailable storage and later draft recovery passed.');
})().catch(err => { console.error(err); process.exitCode = 1; });
