const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir, shots] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 900 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8791/'); await sleep(600);
  await page.evaluate(() => {
    localStorage.setItem('coloring-app.profiles', JSON.stringify([{ id: 'p1', name: 'Kai', avatarColor: '#54a0ff' }]));
    localStorage.setItem('family-app.progress.p1', JSON.stringify([{ subject: 'math', area: 'practice', level: 1, correct: 5, total: 5, at: new Date().toISOString() }, { subject: 'math', area: 'practice', level: 1, correct: 4, total: 5, at: new Date().toISOString() }]));
  });
  await page.reload(); await sleep(800);
  await page.click('#parent-entry-btn'); for (const k of '22222222') { await page.click(`.pin-key:text-is("${k}")`); await sleep(30); } await sleep(300);
  await page.click('.parent-kid-row:has-text("Kai")'); await sleep(300);
  await page.screenshot({ path: shots + '/kid-panel.png' });
  await page.selectOption('#kid-learning select', '4'); await sleep(200);
  console.log('level now:', await page.evaluate(() => loadProfiles()[0].levels));
  await page.click('#kid-autoread-toggle');
  console.log('autoRead:', await page.evaluate(() => loadProfiles()[0].autoRead));
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close(); server.kill();
})();
