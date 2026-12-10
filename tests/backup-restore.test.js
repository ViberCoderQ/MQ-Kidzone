const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir, shots] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  const errors = [];
  const keys = async (page, s) => { for (const k of s) { await page.click(`.pin-key:text-is("${k}")`); await sleep(30); } await sleep(300); };
  // ---- old iPad: set up, earn, draw, back up ----
  const ctxA = await browser.newContext({ viewport: { width: 1024, height: 768 }, acceptDownloads: true });
  const a = await ctxA.newPage();
  a.on('pageerror', (e) => errors.push('A: ' + e.message));
  a.on('dialog', (d) => d.accept());
  await a.goto('http://localhost:8791/'); await sleep(700);
  await a.click('#first-run-btn'); await keys(a, '12121212');
  await a.click('#welcome-add-kid-btn'); await a.fill('#new-profile-name', 'Finn'); await a.click('#new-profile-create-btn'); await sleep(200);
  await a.evaluate(async () => {
    const id = loadProfiles()[0].id;
    addCoinEntry(id, { amount: 42, source: 'parent', label: 'Test coins', emoji: '🎁' });
    markChoreDone(id, getSettings().chores[0]);
    Learning.setLevel(id, 'math', 3);
    const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = 'purple'; x.fillRect(20, 20, 200, 120);
    await addArtworkToGallery(id, c, 'draw', null); await addArtworkToGallery(id, c, 'draw', null);
  });
  await a.click('#parent-lock-btn'); await sleep(200); await a.click('#parent-entry-btn'); await keys(a, '1212');
  console.log('note before:', (await a.textContent('#backup-note')).split('.').pop().trim() || await a.textContent('#backup-note'));
  const [dl] = await Promise.all([a.waitForEvent('download'), a.click('#backup-save-btn')]);
  const file = `${shots}/${dl.suggestedFilename()}`;
  await dl.saveAs(file);
  await sleep(500);
  console.log('backup file:', dl.suggestedFilename(), '| toast:', await a.textContent('#toast'));
  await a.evaluate(() => document.getElementById('parent-screen').scrollTo(0, 99999));
  await a.screenshot({ path: shots + '/backup-card.png' });
  console.log('note after:', await a.$eval('#backup-note strong', (e) => e.textContent));

  // ---- new iPad: PIN, restore ----
  const ctxB = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const b = await ctxB.newPage();
  b.on('pageerror', (e) => errors.push('B: ' + e.message));
  const dialogs = [];
  b.on('dialog', (d) => { dialogs.push(d.message().split('\n')[0]); d.accept(); });
  await b.goto('http://localhost:8791/'); await sleep(700);
  await b.click('#first-run-btn'); await keys(b, '9999');  await keys(b, '9999');
  await b.setInputFiles('#backup-file', file); await sleep(2500);
  console.log('dialogs:', dialogs);
  await sleep(1000);
  const state = await b.evaluate(async () => {
    const p = loadProfiles()[0];
    return { kids: loadProfiles().map((x) => x.name), coins: getCoinBalance(p.id), choresWaiting: waitingChores(p.id).length, mathLevel: Learning.levelFor(p, 'math'), drawings: (await loadGallery(p.id)).length, screen: document.querySelector('.screen.active').id };
  });
  console.log('restored:', JSON.stringify(state));
  await b.click('#parent-entry-btn'); await keys(b, '1212');
  console.log('old PIN works after restore:', await b.isVisible('#parent-screen'));
  // a non-backup file is refused
  require('fs').writeFileSync(shots + '/not-a-backup.json', '{"hello":1}');
  dialogs.length = 0;
  await b.setInputFiles('#backup-file', shots + '/not-a-backup.json'); await sleep(500);
  console.log('wrong file:', dialogs);
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
