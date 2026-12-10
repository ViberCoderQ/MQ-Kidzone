const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir, shots] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', (d) => d.accept());
  const key = (l) => page.click(`.abc-key[data-letter="${l}"]`, { force: true });
  await page.goto('http://localhost:8791/');
  await sleep(600);
  await page.screenshot({ path: shots + '/1-empty.png' });
  // parent: create PIN, add kids Jack (helper on), Jo (helper off), Finn
  await page.click('#parent-entry-btn');
  for (const k of '24682468') { await page.click(`.pin-key:text-is("${k}")`); await sleep(40); }
  await sleep(300);
  for (const n of ['Jack', 'Jo', 'Finn']) {
    await page.click('#add-profile-btn');
    await page.fill('#new-profile-name', n);
    await page.click('#new-profile-create-btn');
    await sleep(150);
  }
  // duplicate name rejected
  await page.click('#add-profile-btn'); await page.fill('#new-profile-name', 'jack'); await page.click('#new-profile-create-btn'); await sleep(150);
  await page.click('#new-profile-cancel-btn');
  console.log('kids:', await page.locator('.parent-kid-row').count());
  // open Jo panel, turn helper off
  await page.click('.parent-kid-row:has-text("Jo")');
  await sleep(200);
  await page.click('#kid-helper-toggle');
  await page.click('#kid-close-btn');
  await page.screenshot({ path: shots + '/2-parent.png', fullPage: true });
  await page.click('#parent-lock-btn');
  await sleep(300);
  // sign-in: type J -> glow on A (Jack) only since Jo helper off
  await key('J'); await sleep(150);
  console.log('glow after J:', await page.$$eval('.abc-key.glow', (els) => els.map((e) => e.dataset.letter || e.id)));
  await page.screenshot({ path: shots + '/3-signin-J.png' });
  await key('X'); await sleep(150);
  console.log('glow after JX:', await page.$$eval('.abc-key.glow', (els) => els.map((e) => e.dataset.letter || e.id)));
  await page.click('#abc-back', { force: true });
  // Type JO: Jo exists exactly, nobody else starts with JO -> auto sign in
  await key('O'); await sleep(1700);
  console.log('JO signed in ->', await page.textContent('#home-profile-chip'));
  await page.click('#home-profile-chip'); await sleep(300);
  // Jack
  for (const l of 'JACK') { await key(l); await sleep(80); }
  await sleep(300);
  await page.screenshot({ path: shots + '/4-hello.png' });
  await sleep(1500);
  console.log('JACK signed in ->', await page.textContent('#home-profile-chip'), 'coins', await page.textContent('#home-coin-count'));
  await page.screenshot({ path: shots + '/5-home.png' });
  // color: too little -> no coins
  await page.click('.section-tile:has-text("Coloring")'); await sleep(200);
  await page.click('#nav-coloring-book'); await sleep(500);
  await page.click('#category-grid .template-card >> nth=0'); await sleep(400);
  await page.click('#template-grid .template-card >> nth=0'); await sleep(1500);
  const box = await page.locator('#draw-canvas').boundingBox();
  let sw = 2; const fillAt = async (fx, fy) => { await page.click(`#color-palette .swatch >> nth=${(sw++ % 7) + 1}`); await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await sleep(700); };
  await fillAt(0.5, 0.5);
  await page.click('#canvas-save-btn'); await sleep(1200);
  console.log('toast after 1 fill:', await page.textContent('#toast'));
  await fillAt(0.1, 0.1); await fillAt(0.9, 0.9);
  await page.click('#canvas-save-btn'); await sleep(900);
  await page.screenshot({ path: shots + '/6-celebrate.png' });
  await sleep(2000);
  // save again same picture -> no double pay
  await fillAt(0.15, 0.85);
  await page.click('#canvas-save-btn'); await sleep(1200);
  // two more new pictures to hit limit: 2+2+2 = 6, the fourth gets nothing
  for (let i = 1; i <= 3; i++) {
    await page.click('#canvas-back-btn'); await sleep(300);
    await page.click(`#template-grid .template-card >> nth=${i}`); await sleep(1500);
    await fillAt(0.1, 0.1); await fillAt(0.9, 0.9); await fillAt(0.12, 0.9);
    await page.click('#canvas-save-btn'); await sleep(3000);
  }
  console.log('last toast:', await page.textContent('#toast'));
  await page.click('#canvas-back-btn'); await sleep(200);
  await page.click('#template-back-btn'); await sleep(200);
  await page.click('#category-back-btn'); await sleep(200);
  await page.click('#coloring-back-btn'); await sleep(300);
  console.log('balance:', await page.textContent('#home-coin-count'));
  await page.click('#home-coin-chip'); await sleep(300);
  await page.screenshot({ path: shots + '/7-coins.png', fullPage: true });
  // parent adds a bonus
  await page.click('#coins-back-btn'); await sleep(200);
  await page.click('#home-profile-chip'); await sleep(300);
  await page.click('#parent-entry-btn');
  for (const k of '2468') { await page.click(`.pin-key:text-is("${k}")`); await sleep(40); }
  await sleep(300);
  await page.click('.parent-kid-row:has-text("Jack")'); await sleep(200);
  await page.fill('#kid-adjust-amount', '5'); await page.fill('#kid-adjust-reason', 'Birthday bonus');
  await page.click('#kid-add-coins-btn'); await sleep(200);
  await page.screenshot({ path: shots + '/8-kid-panel.png' });
  console.log('kid balance:', await page.textContent('#kid-balance'));
  // portrait sign-in
  await page.click('#kid-close-btn'); await page.click('#parent-lock-btn'); await sleep(300);
  await page.setViewportSize({ width: 768, height: 1024 }); await sleep(300);
  await page.screenshot({ path: shots + '/9-signin-portrait.png' });
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
