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
  await page.goto('http://localhost:8791/'); await sleep(500);
  await page.evaluate(() => { localStorage.setItem('coloring-app.profiles', JSON.stringify([{ id: 'p1', name: 'Jude', avatarColor: '#54a0ff', levels: { math: 1, reading: 1 } }])); localStorage.setItem('coloring-app.active-profile-id', JSON.stringify('p1')); });
  await page.reload(); await sleep(900);
  const setLevel = (n) => page.evaluate((n) => updateProfile('p1', { levels: { math: 1, reading: n } }), n);
  const open = async (area) => { await page.click('.section-tile:has-text("Reading")'); await sleep(300); await page.click(`.area-tile:has-text("${area}")`); await sleep(500); };
  const done = async () => { await page.waitForSelector('#round-overlay:not(.hidden)', { timeout: 60000 }); const r = `${await page.textContent('#round-text')} ${await page.textContent('#round-coins')}`; await page.click('#round-done-btn'); await sleep(200); await page.click('#subject-back-btn'); await sleep(200); return r; };

  // Practice, every level
  for (let lv = 1; lv <= 6; lv++) {
    if (lv === 4) await page.evaluate(() => localStorage.removeItem('family-app.coins.p1'));
    await setLevel(lv); await open('Practice');
    await page.screenshot({ path: `${shots}/practice-L${lv}.png` });
    for (let q = 0; q < 8; q++) {
      if (await page.isVisible('#round-overlay')) break;
      const n = await page.locator('.answer-btn').count();
      for (let k = 0; k < n; k++) { const b = page.locator('#practice-answers .answer-btn').nth(k); if (await b.isDisabled()) continue; await b.click(); await sleep(120); if (await b.evaluate((e) => e.classList.contains('correct'))) break; }
      await sleep(1300);
    }
    console.log(`practice L${lv}:`, await done());
  }
  await page.click('.section-tile:has-text("Reading")'); await sleep(300); await page.screenshot({ path: `${shots}/menu.png` }); await page.click('#subject-back-btn'); await sleep(200);

  // Memory Match: its own castle-themed game (js/memory-match-game.js), not level-based. Opening
  // the tile goes straight to a board-size picker; every match is spelled from the full A-Z
  // keyboard with Erase/Submit, and a win reports through the same Learning.finishRound (stars,
  // coins) as every other game.
  await open('Memory');
  await page.waitForSelector('#mm-sizeButtons button');
  await page.screenshot({ path: `${shots}/memory-size-picker.png` });
  await page.click('#mm-sizeButtons button[data-cols="5"]'); // smallest board: 10 pairs
  await sleep(500);
  let shot = false;
  for (let round = 0; round < 10; round++) {
    const fronts = await page.$$eval('.memory-card:not(.matched) .face.front img', (els) => els.map((e) => e.getAttribute('src')));
    const keys = await page.$$eval('.memory-card:not(.matched)', (els) => els.map((e) => e.dataset.key));
    const matchIdx = fronts.findIndex((f, i) => i !== 0 && f === fronts[0]);
    await page.click(`.memory-card[data-key="${keys[0]}"]`); await sleep(150);
    await page.click(`.memory-card[data-key="${keys[matchIdx]}"]`); await sleep(700);
    await page.waitForSelector('#mm-matchDialog:not(.hidden)');
    const word = await page.$eval('#mm-challengeImage', (img) => img.src.split('/').pop().replace('.png', '').toUpperCase());
    if (!shot) {
      await page.screenshot({ path: `${shots}/memory-spell.png` });
      // A wrong answer should show feedback and clear back to empty, without closing the dialog.
      await page.click('#mm-keyboard button[aria-label="Letter Z"]', { force: true });
      await page.click('#mm-submitBtn');
      await sleep(150);
      console.log('  feedback after wrong answer:', await page.textContent('#mm-feedback'));
      console.log('  dialog still open after wrong answer:', !(await page.$eval('#mm-matchDialog', (e) => e.classList.contains('hidden'))));
      shot = true;
    }
    for (const ch of word) await page.click(`#mm-keyboard button[aria-label="Letter ${ch}"]`, { force: true });
    await page.click('#mm-submitBtn');
    await sleep(300);
  }
  await page.waitForSelector('#round-overlay:not(.hidden)', { timeout: 20000 });
  console.log('memory:', `${await page.textContent('#round-text')} ${await page.textContent('#round-coins')}`);
  await page.click('#round-done-btn'); await sleep(200); await page.click('#subject-back-btn'); await sleep(200);

  // Letter Snap at levels 1, 4, 5
  for (const lv of [1, 4, 5]) {
    await setLevel(lv); await open('Letter Snap');
    await sleep(500);
    await page.screenshot({ path: `${shots}/snap-L${lv}.png` });
    for (let t = 0; t < 80; t++) {
      if (await page.isVisible('#round-overlay')) break;
      await page.click('#snap-btn'); await sleep(250);
      const shook = await page.$eval('#snap-card', (e) => e.classList.contains('shake'));
      if (shook) { await page.click('#snap-next-btn'); await sleep(400); } else await sleep(1300);
    }
    console.log(`snap L${lv}:`, await done());
  }

  // Hidden Pictures at levels 1, 3, 5 (tap everything until each picture is done)
  for (const lv of [1, 3, 5]) {
    await setLevel(lv); await open('Hidden');
    for (let p = 0; p < 3; p++) {
      await sleep(500);
      if (p === 0) await page.screenshot({ path: `${shots}/hidden-L${lv}.png` });
      const round = await page.textContent('#hidden-round');
      const n = await page.locator('.hidden-item').count();
      for (let k = 0; k < n; k++) {
        if ((await page.textContent('#hidden-round')) !== round || await page.isVisible('#round-overlay')) break;
        const [f, t] = (await page.textContent('#hidden-count')).split(' / ');
        if (f === t) break;
        await page.locator('.hidden-item').nth(k).click({ force: true }); await sleep(60);
      }
      await sleep(1800);
    }
    console.log(`hidden L${lv}:`, await done());
  }

  // Mystery Animal: easy (L2) and normal (L5)
  for (const lv of [2, 5]) {
    await setLevel(lv); await open('Mystery');
    for (let a = 0; a < 3; a++) {
      await sleep(400);
      if (a === 0) await page.screenshot({ path: `${shots}/mystery-L${lv}-start.png` });
      for (let g = 0; g < 26; g++) {
        const glowing = await page.$$eval('#mystery-keyboard .abc-key.glow', (e) => e.map((x) => x.dataset.letter));
        const letter = lv <= 3 ? glowing[0] : 'EAOLRSTNICHKMDPGWBFUYZVXJQ'[g];
        if (!letter) break;
        const before = await page.textContent('#mystery-round');
        await page.click(`#mystery-keyboard .abc-key[data-letter="${letter}"]`, { force: true }); await sleep(150);
        if (a === 0 && g === 2) await page.screenshot({ path: `${shots}/mystery-L${lv}-mid.png` });
        if (await page.$eval('#mystery-tiles', (e) => [...e.querySelectorAll('i')].every((i) => i.classList.contains('open')))) break;
      }
      await sleep(2900);
    }
    console.log(`mystery L${lv}:`, await done());
  }
  console.log('reading coins today:', await page.evaluate(() => coinsEarnedToday('p1', 'reading')));
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
