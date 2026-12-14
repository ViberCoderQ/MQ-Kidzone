const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir, shots] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 768 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8791/');
  await page.evaluate(() => { localStorage.setItem('coloring-app.profiles', JSON.stringify([{ id: 'p1', name: 'Finn', avatarColor: '#ff9f43' }])); });
  await page.reload(); await sleep(500);
  for (const l of 'FINN') { await page.click(`.abc-key[data-letter="${l}"]`, { force: true }); await sleep(60); }
  await sleep(1800);
  await page.click('.section-tile:has-text("Coloring")'); await sleep(200);
  for (let pic = 1; pic <= 4; pic++) {
    await page.click('#nav-free-draw'); await sleep(800);
    const b = await page.locator('#draw-canvas').boundingBox();
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(b.x + 100, b.y + 100 + i * 80); await page.mouse.down();
      await page.mouse.move(b.x + 400, b.y + 140 + i * 80, { steps: 8 }); await page.mouse.up(); await sleep(150);
    }
    await page.click('#canvas-save-btn'); await sleep(900);
    if (pic === 1) await page.screenshot({ path: shots + '/celebrate.png' });
    console.log(`pic ${pic}: celebrate visible=${await page.isVisible('#celebrate-overlay')} toast="${await page.isVisible('#toast') ? await page.textContent('#toast') : ''}"`);
    await sleep(2500);
    await page.click('#canvas-back-btn'); await sleep(300);
  }
  console.log('balance', await page.evaluate(() => getCoinBalance('p1')), 'errors', errors.length ? errors : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
