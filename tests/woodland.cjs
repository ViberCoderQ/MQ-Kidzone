// Exercise the live sign-in handlers with offline family data and a recording canvas.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { JSDOM } = require(require.resolve('jsdom', { paths: [__dirname, __dirname + '/../../Quest Review/qa'] }));
const read = file => fs.readFileSync(__dirname + '/../' + file, 'utf8');
const w = new JSDOM(read('index.html'), { runScripts: 'outside-only' }).window;
const d = w.document, get = id => d.getElementById(id);
const screen = get('profile-screen'), box = screen.querySelector('.signin-inner');
let width = 1024, height = 768, resize, spoken, finish, selected, home, pin = false, profiles = [];
Object.defineProperties(box, { clientWidth: { get: () => width }, clientHeight: { get: () => height } });
const art = box.querySelector('.wood-art');
let artWidth = 0;
Object.defineProperty(art, 'naturalWidth', { get: () => artWidth });
box.querySelector('canvas').getContext = () => new Proxy({}, {
  get: (_, name) => name === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}
});
Object.assign(w, {
  Path2D: class {},
  ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} },
  Voice: {
    speak(text) { spoken = text; },
    button(text) {
      const el = d.createElement('span');
      el.className = 'voice-btn';
      el.onclick = () => { spoken = text; };
      return el;
    }
  },
  loadProfiles: () => profiles, hasParentPin: () => pin, nameLetters: name => name.toUpperCase(),
  setActiveProfileId: id => { selected = id; },
  ParentAuth: { getFamilyId: () => null, notice: '' },
  setTimeout(fn, ms) { assert.equal(ms, 1300); finish = fn; },
  enterHome() { home = true; screen.classList.remove('active'); }
});
const app = read('js/app.js');
w.eval(read('js/woodland.js') + '\n' + app.slice(app.indexOf('  const abcKeyboard ='), app.indexOf('  // ---- Add a kid')) + '\nwindow.refresh = renderSignin;');
const ready = () => screen.classList.contains('woodland-ready');
const loading = () => screen.classList.contains('woodland-loading');
assert(loading());
w.refresh();
assert(!loading());
assert(!ready() && !get('first-run').classList.contains('hidden'));
pin = true;
w.refresh();
assert(!ready() && !get('profile-empty-hint').classList.contains('hidden'));
profiles = [{ name: 'Jo', id: '1' }, { name: 'John', id: '2' }];
w.refresh();
assert(loading() && !ready());
resize();
assert(loading());
art.dispatchEvent(new w.Event('error'));
assert(!loading() && !ready());
profiles = [];
w.refresh();
profiles = [{ name: 'Jo', id: '1' }, { name: 'John', id: '2' }];
w.refresh();
assert(loading());
artWidth = 1448;
art.dispatchEvent(new w.Event('load'));
assert(ready() && !loading());
const styles=d.createElement('style');
styles.textContent=read('woodland.css');
d.head.append(styles);
assert.equal(w.getComputedStyle(screen).backgroundOrigin,'border-box');
assert(!box.querySelector('.wide-meadow'));
const keys = Array.from(box.querySelectorAll('.abc-key'));
assert.equal(keys.length, 28);
// Include the usable keyboard area after iPhone insets, in both orientations.
const phoneAreas=[[390,844-47-34],[844-2*47,390-21],[393,852-59-34],[852-2*59,393-21]];
for ([width, height] of [[1024,768],[900,800],[480,380],[390,844],[768,1024],[1194,834],[834,1194],[1366,1024],[1024,1366],[1366,768],[1920,1080],[2560,1080],[844,390],[375,667],[667,375],...phoneAreas]) {
  resize();
  for (const el of [...keys, get('parent-entry-btn'), get('signin-name'), box.querySelector('.voice-btn')]) {
    const [x,y,a,b] = ['left','top','width','height'].map(k => parseFloat(el.style[k]));
    assert(x >= 0 && y >= 0 && a > 0 && b > 0 && x+a <= width+.1 && y+b <= height+.1);
  }
  const lock = get('parent-entry-btn').style;
  const right = width - parseFloat(lock.left) - parseFloat(lock.width);
  assert(right >= 0 && right <= 0.14 * parseFloat(lock.width));
  assert(parseFloat(lock.top) <= Math.max(5, parseFloat(lock.width) * 0.06));
  assert(parseFloat(lock.width) >= 44);
  assert.equal(new Set(keys.map(k => k.style.left)).size, width/height < .72 ? 4 : 7);
}
const press = key => d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
box.querySelector('.voice-btn').click();
assert.equal(spoken, 'Type your name');
get('pin-overlay').classList.remove('hidden');
press('x');
assert.equal(get('signin-name').textContent, '?');
get('pin-overlay').classList.add('hidden');
press('x');
assert(get('abc-back').classList.contains('glow'));
get('abc-go').click();
assert.equal(spoken, 'Hmm, try again!');
press('Backspace');
press('j'); press('o');
assert(!selected && get('abc-go').classList.contains('glow'));
press('Enter');
assert.equal(selected, '1');
assert.equal(get('hello-text').textContent, 'Hi, Jo!');
finish();
assert(home);
press('x');
screen.classList.add('active');
for (const letter of 'JOHN') box.querySelector('[data-letter="' + letter + '"]').click();
assert.equal(selected, '2');
finish();
profiles = [];
w.refresh();
assert(!ready() && !get('parent-entry-btn').style.left);
w.close();
console.log('Woodland controls, 19 layouts, setup states, voice, retry, PIN guard, shared names and sign-in passed.');
