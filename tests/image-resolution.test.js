const { chromium } = require('playwright');
const { spawn } = require('child_process');
const [appDir] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(process.argv[3] || require('os').tmpdir(), { recursive: true });
(async () => {
  const server = spawn('node', [appDir + '/serve.js'], { stdio: 'ignore' });
  await sleep(800);
  const browser = await chromium.launch();
  for (const [label, vp, dsf] of [['iPad (retina)', { width: 1024, height: 768 }, 2], ['Computer (dpr 1)', { width: 1366, height: 768 }, 1]]) {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, hasTouch: true })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://localhost:8791/'); await sleep(500);
    await page.evaluate(() => { localStorage.setItem('coloring-app.profiles', JSON.stringify([{ id: 'p1', name: 'Kai', avatarColor: '#54a0ff' }])); localStorage.setItem('coloring-app.active-profile-id', JSON.stringify('p1')); });
    await page.reload(); await sleep(900);
    await page.evaluate(() => { const orig = RasterArt.drawFitted; window.__scales = []; RasterArt.drawFitted = function (ctx, img, bbox, w, h, pad) { const p = Math.min(w, h) * pad; window.__scales.push({ bw: bbox.w, bh: bbox.h, scale: Math.min((w - 2 * p) / bbox.w, (h - 2 * p) / bbox.h), w, h }); return orig.apply(this, arguments); }; });
    await page.click('.section-tile:has-text("Coloring")'); await sleep(200);
    await page.click('#nav-coloring-book'); await sleep(500);
    await page.click('#category-grid .template-card >> nth=0'); await sleep(400);
    await page.click('#template-grid .template-card >> nth=0'); await sleep(2500);
    const info = await page.evaluate(() => ({ canvas: [CanvasEngine.getCanvas().width, CanvasEngine.getCanvas().height], last: window.__scales.filter((s) => s.w > 400).pop() }));
    // color something, save, check saved size
    const b = await page.locator('#draw-canvas').boundingBox();
    for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.1], [0.3, 0.7]]) { await page.click(`#color-palette .swatch >> nth=${Math.floor(Math.random() * 6) + 1}`); await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await sleep(1500); }
    await page.click('#canvas-save-btn'); await sleep(2500);
    const saved = await page.evaluate(async () => { const g = await loadGallery('p1'); const img = new Image(); img.src = g[0].dataUrl; await img.decode(); return [img.naturalWidth, img.naturalHeight, Math.round(g[0].dataUrl.length / 1024) + ' KB']; });
    // reopen (Keep Coloring) -> same canvas size
    await page.click('#canvas-back-btn'); await sleep(300); await page.click('#template-back-btn'); await sleep(200); await page.click('#category-back-btn'); await sleep(200);
    await page.click('#nav-gallery'); await sleep(600); await page.click('.gallery-item >> nth=0'); await sleep(400); await page.click('#artwork-edit-btn'); await sleep(2500);
    const reopened = await page.evaluate(() => [CanvasEngine.getCanvas().width, CanvasEngine.getCanvas().height]);
    console.log(`${label}: picture ${info.last.bw}x${info.last.bh}, canvas ${info.canvas.join('x')}, drawn at ${(Math.abs(info.last.scale - 1) < 0.04 ? 1 : info.last.scale).toFixed(3)}x, saved ${saved.join(' / ')}, reopened canvas ${reopened.join('x')}, errors: ${errors.length ? errors : 'none'}`);
    if (dsf === 1) {
      // photo editor round trip on the computer
      const res = await page.evaluate(async () => {
        const src = findTemplate('giraffe').src;
        CanvasEngine.init(document.getElementById('draw-canvas'));
        document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'canvas-screen'));
        await new Promise((r) => CanvasEngine.loadForAdmin(src, r));
        const blob = await CanvasEngine.exportTransparentPng();
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data; let minX = 1e9, minY = 1e9, maxX = 0, maxY = 0;
        for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) if (d[(y * c.width + xx) * 4 + 3] > 0) { if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        const { bbox } = await RasterArt.load(src);
        return { original: `${bbox.w}x${bbox.h}`, exported: `${maxX - minX + 1}x${maxY - minY + 1}`, file: `${bmp.width}x${bmp.height}` };
      });
      console.log('Photo editor: original drawing', res.original, '-> after save', res.exported, `(file ${res.file})`);
    }
  }
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
