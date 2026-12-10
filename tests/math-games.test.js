const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir, shots] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('http://localhost:8791/'); await sleep(600);
  const setLevel = (n) => page.evaluate((n) => { const p = loadProfiles()[0]; updateProfile(p.id, { levels: { math: n } }); }, n);
  await page.evaluate(() => { localStorage.setItem('coloring-app.profiles', JSON.stringify([{ id: 'p1', name: 'Kai', avatarColor: '#54a0ff', autoRead: true, levels: { math: 1 } }])); localStorage.setItem('coloring-app.active-profile-id', JSON.stringify('p1')); });
  await page.reload(); await sleep(900);
  // value of a card / item from what's on screen
  const valueFn = `(el) => {
    const t = el.querySelector('.card-fact, .q-fact'); 
    if (t) { const m = t.textContent.match(/(\\d+)\\s*([+−])\\s*(\\d+)/); return m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3]; }
    const d = el.querySelector('.dot-group'); if (d) return d.querySelectorAll('i').length;
    const g = el.querySelector('.emoji-group'); if (g) return [...g.textContent].length;
    const n = el.querySelector('.card-number'); if (n) return +n.textContent;
    return null; }`;

  async function practice(level, shot) {
    await setLevel(level);
    await page.click('.section-tile:has-text("Math")'); await sleep(300);
    if (shot) await page.screenshot({ path: `${shots}/menu.png` });
    await page.click('.area-tile:has-text("Practice")'); await sleep(400);
    await page.screenshot({ path: `${shots}/practice-L${level}.png` });
    for (let q = 0; q < 10; q++) {
      if (await page.isVisible('#round-overlay')) break;
      const n = await page.locator('.answer-btn').count();
      for (let k = 0; k < n; k++) {
        const b = page.locator('.answer-btn').nth(k);
        if (await b.isDisabled()) continue;
        await b.click(); await sleep(150);
        if (await b.evaluate((e) => e.classList.contains('correct'))) break;
      }
      await sleep(1300);
    }
    await sleep(300);
    const txt = await page.textContent('#round-text'); const coins = await page.textContent('#round-coins');
    if (shot) await page.screenshot({ path: `${shots}/round.png` });
    await page.click('#round-done-btn'); await sleep(200); await page.click('#subject-back-btn'); await sleep(200);
    return `${txt} ${coins}`;
  }
  console.log('L1', await practice(1, true));
  console.log('L2', await practice(2));
  console.log('L3', await practice(3));
  console.log('L6', await practice(6));
  console.log('L7', await practice(7));

  // memory at level 2 and 5
  for (const lv of [2, 5]) {
    await setLevel(lv);
    await page.click('.section-tile:has-text("Math")'); await sleep(300);
    await page.click('.area-tile:has-text("Memory")'); await sleep(400);
    const vals = await page.$$eval('.memory-card', (els, fn) => els.map((e) => eval(fn)(e.querySelector('.front'))), valueFn);
    const done = new Set();
    for (let i = 0; i < vals.length; i++) {
      if (done.has(i)) continue;
      const j = vals.findIndex((v, k) => k !== i && v === vals[i] && !done.has(k));
      await page.click(`.memory-card >> nth=${i}`); await sleep(250);
      if (i === 0) await page.screenshot({ path: `${shots}/memory-L${lv}.png` });
      await page.click(`.memory-card >> nth=${j}`); await sleep(700);
      done.add(i); done.add(j);
    }
    await sleep(1200);
    console.log(`memory L${lv}:`, await page.textContent('#round-text'), await page.textContent('#round-coins'));
    await page.click('#round-done-btn'); await sleep(200); await page.click('#subject-back-btn'); await sleep(200);
  }

  // war at level 4
  await setLevel(4);
  await page.click('.section-tile:has-text("Math")'); await sleep(300);
  await page.click('.area-tile:has-text("War")'); await sleep(400);
  for (let r = 0; r < 14; r++) {
    if (await page.isVisible('#round-overlay')) break;
    if (!(await page.isVisible('#war-flip-btn'))) { await sleep(500); continue; }
    await page.click('#war-flip-btn'); await sleep(300);
    if (r === 0) await page.screenshot({ path: `${shots}/war.png` });
    const mine = await page.$eval('#war-mine', (e, fn) => eval(fn)(e), valueFn);
    const theirs = await page.$eval('#war-theirs', (e, fn) => eval(fn)(e), valueFn);
    await page.click(mine >= theirs ? '#war-mine' : '#war-theirs'); await sleep(1700);
  }
  await sleep(500);
  console.log('war:', await page.textContent('#round-text'), await page.textContent('#round-coins'));
  await page.click('#round-done-btn'); await sleep(200);

  // hidden pictures at level 2 (animals) and 4 (facts)
  for (const lv of [2, 4]) {
    await page.click('#subject-back-btn'); await sleep(200);
    await setLevel(lv);
    await page.click('.section-tile:has-text("Math")'); await sleep(300);
    await page.click('.area-tile:has-text("Hidden")'); await sleep(500);
    for (let p = 0; p < 3; p++) {
      await sleep(400);
      if (p === 0) await page.screenshot({ path: `${shots}/hidden-L${lv}.png` });
      const goal = await page.$eval('#hidden-goal', (e) => {
        const t = e.textContent; const m = t.match(/(\d+)\s*([+−])\s*(\d+)/);
        if (m) return String(m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3]);
        return t.trim(); });
      const items = page.locator('.hidden-item');
      const n = await items.count();
      for (let k = 0; k < n; k++) { if ((await items.nth(k).textContent()).trim() === goal) { await items.nth(k).click({ force: true }); await sleep(120); } }
      await sleep(2200);
    }
    await sleep(500);
    console.log(`hidden L${lv}:`, await page.textContent('#round-text'), await page.textContent('#round-coins'));
    await page.click('#round-done-btn'); await sleep(200);
  }
  console.log('math coins today:', await page.evaluate(() => coinsEarnedToday('p1', 'math')), 'balance', await page.evaluate(() => getCoinBalance('p1')));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
