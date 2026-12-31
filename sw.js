// Offline support. "Network first": when the iPad is online it always gets the newest files
// from Netlify (so a new deploy shows up right away), and a copy of each file is kept. When it's
// offline, the kept copy is used instead, so the app still opens and works.
const CACHE = 'family-app-v238-bugs';
const CORE = [
  './',
  'index.html',
  'book.css',
  'js/book.js',
  'assets/templates/mammals/giraffe.png',
  'assets/templates/mammals/horse.png',
  'assets/templates/mammals/husky.png',
  'assets/templates/mammals/lion.png',
  'assets/templates/mammals/tiger.png',
  'assets/templates/insects/caterpillar.png',
  'assets/templates/insects/butterfly.png',
  'assets/templates/insects/praying_mantis.png',
  'assets/templates/insects/cicada.png',
  'assets/templates/insects/stag_beetle.png',
  'assets/templates/reptiles/alligator.png',
  'assets/templates/reptiles/sea_turtle.png',
  'assets/templates/reptiles/snake.png',
  'assets/templates/reptiles/chameleon.png',
  'assets/templates/reptiles/gecko.png',
  'assets/templates/seasonal/ghost.png',
  'assets/templates/seasonal/spotted_ghost.png',
  'assets/templates/seasonal/witch.png',
  'assets/templates/seasonal/pikachu.png',
  'assets/templates/seasonal/reindeer.png',
  'assets/templates/seasonal/santa.png',
  'assets/templates/seasonal/jack_o_lantern.png',
  'assets/templates/family/family_five.png',
  'assets/templates/family/husky_head.png',
  'assets/templates/tv_movie/robot.png',
  'assets/templates/tv_movie/wizard.png',
  'assets/templates/birds/parrot.png',
  'assets/templates/birds/owl.png',
  'assets/templates/birds/peacock.png',
  'assets/templates/birds/toucan.png',
  'assets/templates/dinosaurs/stegosaurus.png',
  'assets/templates/dinosaurs/brontosaurus.png',
  'assets/templates/dinosaurs/pterodactyl.png',
  'assets/templates/dinosaurs/t_rex.png',
  'style.css',
  'assets/reward-dialog/reward-dialog.js',
  'assets/reward-dialog/reward-dialog.css',
  'assets/reward-dialog/gift.svg',
  'reward-banner/category-banner.js',
  'reward-banner/placement.css',
  'reward-banner/wood.png',
  'store-items.css',
  'memory-match.css',
  'spot-the-difference.css',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/config.js',
  'js/keyboard-avoid.js',
  'js/supabase-client.js',
  'js/parent-auth.js',
  'js/store.js',
  'js/voice.js',
  'js/parent-pin.js',
  'js/settings.js',
  'js/coins.js',
  'js/rewards-data.js',
  'js/profiles.js',
  'js/templates.js',
  'js/raster-art.js',
  'js/styluses.js',
  'js/custom-stickers.js',
  'js/stickers.js',
  'js/shapes.js',
  'js/colors.js',
  'js/canvas-engine.js',
  'js/gallery.js',
  'js/gallery-sync.js',
  'js/free-draw.js',
  'assets/free-draw/animal-inks.js',
  'assets/free-draw/designs.js',
  'assets/free-draw/draw-ui.png',
  'assets/free-draw/free.css',
  'assets/free-draw/free.js',
  'assets/free-draw/index.html',
  'assets/free-draw/scene-Beach.png',
  'assets/free-draw/scene-Fields.png',
  'assets/free-draw/scene-Forest.png',
  'assets/free-draw/scene-Mountains.png',
  'assets/free-draw/scene-Space.png',
  'assets/free-draw/scene-Underwater.png',
  'assets/free-draw/scene-Castle.png',
  'assets/free-draw/scene-Desert.png',
  'assets/free-draw/scene-City.png',
  'assets/free-draw/scene-Dinosaurs.png',
  'assets/free-draw/scene-Winter.png',
  'assets/free-draw/scene-thumb-Forest.png',
  'assets/free-draw/scene-thumb-Fields.png',
  'assets/free-draw/scene-thumb-Mountains.png',
  'assets/free-draw/scene-thumb-Beach.png',
  'assets/free-draw/scene-thumb-Space.png',
  'assets/free-draw/scene-thumb-Underwater.png',
  'assets/free-draw/scene-thumb-Castle.png',
  'assets/free-draw/scene-thumb-Desert.png',
  'assets/free-draw/scene-thumb-City.png',
  'assets/free-draw/scene-thumb-Dinosaurs.png',
  'assets/free-draw/scene-thumb-Winter.png',
  'assets/free-draw/stickers-animalsDetailed.png',
  'assets/free-draw/stickers-animalsSimple.png',
  'assets/free-draw/stickers-marineSimple.png',
  'assets/free-draw/stickers-marineDetailed.png',
  'assets/free-draw/stickers-bugsSimple.png',
  'assets/free-draw/stickers-bugsDetailed.png',
  'assets/free-draw/stickers-birdsSimple.png',
  'assets/free-draw/stickers-birdsDetailed.png',
  'assets/free-draw/stickers-safariSimple.png',
  'assets/free-draw/stickers-safariDetailed.png',
  'assets/free-draw/stickers-farmSimple.png',
  'assets/free-draw/stickers-farmDetailed.png',
  'assets/free-draw/stickers-botanical.png',
  'assets/free-draw/stickers-flowers.png',
  'assets/free-draw/stickers-trees.png',
  'assets/free-draw/stickers-weather.png',
  'assets/free-draw/stickers-woodland.png',
  'assets/free-draw/tray-brush.png',
  'assets/free-draw/tray-crayon.png',
  'assets/free-draw/tray-extra.png',
  'assets/free-draw/tray-magic.png',
  'coloring-menu.css',
  'fridge.css',
  'js/fridge.js',
  'js/family-fridge.js',
  'assets/coloring/clothesline.png',
  'assets/coloring/fridge.png',
  'assets/coloring/gallery-back.png',
  'assets/games-carousel/games-meadow.png',
  'assets/coloring/studio-home.png',
  'assets/coloring/studio-symbols.png',
  'js/backup.js',
  'js/woodland.js',
  'woodland.css',
  'assets/woodland.png',
  'assets/woodland-wide.png',
  'js/app.js',
  'js/home-overlay.js',
  'home-overlay.css',
  'js/profile-banner.js',
  'assets/profile-banner/banner.png',
  'icons/home-background.png',
  'icons/home-logo.png',
  'icons/home-buttons/games.png',
  'icons/home-buttons/reading.png',
  'icons/home-buttons/math.png',
  'icons/home-buttons/coloring.png',
  'icons/home-buttons/puzzles.png',
  'icons/home-buttons/music.png',
  'icons/home-buttons/chores.png',
  'icons/home-buttons/store.png',
  'icons/home-buttons/settings.png',
  'icons/home-buttons/dashboard.png',
  'js/all-kids-dashboard.js',
  'all-kids-dashboard.css',
  'js/setup.js',
  'js/kid-rewards.js',
  'js/chore-board.js',
  'chore-board.css',
  'assets/store-intro/home-btn.png',
  'store-intro.css',
  'chores-redesign.css',
  'assets/chores/board.png',
  'assets/chores/board-grain.png',
  'assets/chores/background.png',
  'assets/chores/audio-button.png',
  'js/reward-pill.js',
  'js/pig-clerk.js',
  'js/asset-preloader.js',
  'js/war.js',
  'js/tictactoe.js',
  'js/connect4.js',
  'js/games.js',
  'js/math-content.js',
  'js/learning.js',
  'js/custom-reading-pics.js',
  'js/reading-content.js',
  'js/memory-match-words.js',
  'js/mm-trace-glyphs.js',
  'js/memory-match-game.js',
  'js/spot-the-difference-levels.js',
  'js/spot-the-difference.js',
  'js/layout-tool-panel.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async (cache) => {
        // Admin can delete individual pictures. A missing page must never
        // prevent the app shell and remaining pictures from installing.
        const pages = CORE.filter(path => path.startsWith('assets/templates/'));
        await cache.addAll(CORE.filter(path => !pages.includes(path)));
        await Promise.allSettled(pages.map(path => cache.add(path)));
      })
      .catch((err) => console.warn('[SW] pre-caching failed (will cache as files load):', err))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('family-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .catch(err => console.warn('[SW] old cache cleanup failed', err))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // The photo editor's save check must always hit the real file, never a kept copy.
  if (url.searchParams.has('_verify') || req.cache === 'reload') return;

  const art = req.destination === 'image' &&
    (url.pathname.includes('/assets/') || url.pathname.includes('/icons/'));
  const music = url.pathname.includes('/music/') && url.pathname.endsWith('.html');
  const coloring = /\/(assets\/(free-draw|coloring|templates)\/|js\/(free-draw|gallery|book)\.js|coloring-menu\.css|book\.css)/.test(url.pathname);

  // A cache lookup can succeed even when WebKit cannot read the underlying
  // file. Read Coloring bytes before respondWith commits to the cached copy.
  async function cached(ignoreSearch = false) {
    try {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch });
      if (!hit || !coloring) return hit;
      try {
        const bytes = await hit.arrayBuffer();
        const headers = new Headers(hit.headers);
        headers.delete('content-encoding');
        headers.delete('content-length');
        return new Response(bytes, { status: hit.status, headers });
      } catch (err) {
        if (!ignoreSearch) await cache.delete(req).catch(() => {});
        console.warn('[SW] unreadable Coloring file', url.pathname, err);
      }
    } catch (err) {
      console.warn('[SW] offline copy unavailable', err);
    }
  }

  // Cache writes are optional. Never discard a successful network response
  // because the device failed to open or write its offline storage.
  let write;
  const response = (async () => {
    if (art || music) {
      const hit = await cached();
      if (hit) return hit;
    }
    try {
      // Bypass the browser disk cache too when loading the editor.
      const fresh = coloring ? await fetch(req, { cache: 'no-store' }) : await fetch(req);
      if (fresh.ok && fresh.status !== 206) {
        try {
          const copy = fresh.clone();
          write = caches.open(CACHE).then(cache => cache.put(req, copy))
            .catch(err => console.warn('[SW] offline copy skipped', err));
        } catch (err) { console.warn('[SW] copy failed', err); }
      }
      return fresh;
    } catch (err) {
      const hit = await cached() || await cached(true);
      if (hit) return hit;
      // The main app is not a valid substitute for the editor iframe.
      if (!coloring && req.mode === 'navigate') {
        const cache = await caches.open(CACHE);
        const page = await cache.match('index.html') || await cache.match('./');
        if (page) return page;
      }
      throw err;
    }
  })();
  event.respondWith(response);
  event.waitUntil(response.then(() => write, () => {}));
});
