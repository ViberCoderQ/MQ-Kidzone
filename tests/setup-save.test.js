const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const [appDir, shots] = process.argv.slice(2);
// A small test photo (a 64x64 PNG), written next to the screenshots.
const dog = require('path').join(shots, 'test-photo.png');
require('fs').mkdirSync(shots, { recursive: true });
require('fs').writeFileSync(dog, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAABAUlEQVR4nO2Zyw3CMBBEE0QJFAsV0BrF0AMcLPlAIiTvzGps7bwjn2Gfx0TE7PfXZ1uZi3oAFAuosYAaC6ixgBoLqLGAGguouSblPt/78cHHjX/vQRY4nfv4LNGEJvB/9NMXUzQ434Gh6cF3/YA2AA6BVwE1QFlCMGf5y2hcgLX8YFpQgDs9kllyC2Usfzi5ZANTMSyQt39i+fUamA0LqLGAmmGBjPtaJL9eA7MREcjbRYHkkg1sOSXEMuMNcB3CaVW3UINVApKDHmy1zw7fJOBLwNlCsTkoBdIOd4eqmPF0utEnW/X/gU72b75O7cvoDFhAjQXUWECNBdRYQI0F1HwBR6lGWx3ACfcAAAAASUVORK5CYII=', 'base64'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [__dirname + '/write-server.js', appDir], { stdio: 'inherit' });
  await sleep(700);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:8792/'); await sleep(800);
  // stand-in for the real folder picker: writes go to the test server, which saves real files
  await page.evaluate(() => {
    const fileHandle = (p, name) => ({
      kind: 'file', name,
      async getFile() { const r = await fetch('/' + p + '?_verify=' + Date.now()); if (!r.ok) throw new Error('NotFound'); const b = await r.blob(); return { text: () => b.text() }; },
      async createWritable() { const chunks = []; return { write: async (d) => chunks.push(d), close: async () => { await fetch('/__write?path=' + encodeURIComponent(p), { method: 'POST', body: new Blob(chunks) }); } }; },
    });
    const dirHandle = (p, name) => ({
      kind: 'directory', name,
      async getDirectoryHandle(n) { return dirHandle(p + n + '/', n); },
      async getFileHandle(n, opts) {
        if (!(opts && opts.create)) { const r = await fetch('/' + p + n, { method: 'HEAD' }); if (!r.ok) throw new Error('NotFound'); }
        return fileHandle(p + n, n);
      },
      async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
    });
    const root = dirHandle('', 'coloring-app');
    AppBridge.getConnectedProjectRoot = async () => root;
    AppBridge.getStoredProjectFolder = async () => root;
  });
  await page.click('#parent-entry-btn');
  for (const k of '13571357') { await page.click(`.pin-key:text-is("${k}")`); await sleep(30); }
  await sleep(300);
  await page.click('#add-profile-btn'); await page.fill('#new-profile-name', 'Jack'); await page.click('#new-profile-create-btn'); await sleep(200);
  await page.screenshot({ path: shots + '/1-parent.png', fullPage: true });
  await page.click('#open-setup-btn'); await sleep(800);
  await page.screenshot({ path: shots + '/2-setup-chores.png' });
  // boys' names
  await page.click('.setup-tab[data-tab="kids"]');
  for (const n of ['Jack', 'Finn', 'Jude']) { await page.fill('#setup-kid-name', n); await page.click('#setup-add-kid-btn'); }
  // new chore with photo, for Jack, Mon + Wed
  await page.click('.setup-tab[data-tab="chores"]');
  await page.click('#setup-add-chore-btn'); await sleep(200);
  await page.fill('#setup-item-name', 'Feed the dog');
  await page.setInputFiles('#setup-pic-upload', dog); await sleep(600);
  await page.fill('#setup-item-amount', '4');
  await page.click('#setup-item-kids .setup-chip:text-is("Jack")');
  await page.click('#setup-item-days .setup-chip:text-is("Mon")');
  await page.click('#setup-item-days .setup-chip:text-is("Wed")');
  await page.screenshot({ path: shots + '/3-editor.png' });
  await page.click('#setup-item-done-btn'); await sleep(200);
  // change brush teeth picture to emoji 🦷? (not in list) -> pick 🚿 and coins 1
  await page.click('.setup-row:has-text("Brush teeth")'); await sleep(200);
  await page.click('.setup-emoji:text-is("🧴")'); await page.fill('#setup-item-amount', '1'); await page.click('#setup-item-done-btn');
  // delete clear plate
  await page.click('.setup-row:has-text("Clear your plate")'); await page.click('#setup-item-delete-btn'); await sleep(200);
  // store: ice cream price 25
  await page.click('.setup-tab[data-tab="store"]');
  await page.click('.setup-row:has-text("Ice cream")'); await page.fill('#setup-item-amount', '25'); await page.click('#setup-item-done-btn');
  await page.screenshot({ path: shots + '/4-store.png' });
  // coins: suggest
  await page.click('.setup-tab[data-tab="coins"]');
  await page.fill('#setup-suggest-days', '2'); await page.click('#setup-suggest-btn'); await sleep(200);
  await page.screenshot({ path: shots + '/5-coins-suggest.png', fullPage: true });
  await page.click('#setup-suggest-use'); await sleep(200);
  console.log('status before save:', await page.textContent('#setup-status'));
  await page.click('#setup-save-btn'); await sleep(2000);
  console.log('status after save:', await page.textContent('#setup-status'));
  await page.screenshot({ path: shots + '/6-saved.png' });
  const saved = JSON.parse(fs.readFileSync(appDir + '/data/settings.json', 'utf8'));
  console.log('kids:', saved.kids.map((k) => k.name).join(','));
  console.log('chores:', saved.chores.map((c) => `${c.name}[${c.coins}] kids=${c.kids} days=${c.days} pic=${c.picture.type}:${c.picture.value || c.picture.src}`).join(' | '));
  console.log('store:', saved.store.map((i) => `${i.name}=${i.price}/${i.limit}`).join(' | '));
  console.log('rules:', JSON.stringify(saved.coinRules.sections));
  const photo = saved.chores.find((c) => c.picture.type === 'image').picture.src;
  console.log('photo file exists:', fs.existsSync(appDir + '/' + photo), 'backup exists:', fs.existsSync(appDir + '/data/settings.json.bak'));
  // back to parent: rules updated
  await page.click('#setup-back-btn'); await sleep(300);
  console.log('parent rules:', (await page.textContent('#parent-coin-rules')).slice(0, 160));
  await page.click('#check-updates-btn'); await sleep(600);
  console.log('toast:', await page.textContent('#toast'));
  await page.click('#open-setup-btn'); await sleep(600);
  await page.screenshot({ path: shots + '/7-reopen.png' });
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
