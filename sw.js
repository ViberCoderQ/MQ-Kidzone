// Offline support. "Network first": when the iPad is online it always gets the newest files
// from Netlify (so a new deploy shows up right away), and a copy of each file is kept. When it's
// offline, the kept copy is used instead, so the app still opens and works.
const CACHE = 'family-app-v220-phone-speakers';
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
  'assets/free-draw/stickers-animalsDetailed.png',
  'assets/free-draw/stickers-animalsSimple.png',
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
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

  // Static art (backgrounds, icons, the pig's sprites) -- cache first, not network first. These
  // never change in place: a real content change always comes with either a bumped "?v=NN" query
  // string or a bumped CACHE constant above (which deletes every old entry on activate), so once
  // a given URL has been fetched once, it's safe to keep serving it from the cache forever without
  // re-checking the network -- which is what makes a second visit to any screen, even after the
  // whole app has been fully closed and reopened, show up instantly instead of re-fetching and
  // re-decoding the same image over again. This was the actual cause of the "every screen is slow
  // the first time, every time" feeling: everything below used to go through the network-first
  // path meant for index.html/JS/CSS (where "always get the newest" matters and files are small
  // enough that re-checking costs nothing), including images that never change and can be large.
  if ((req.destination === 'image') && (url.pathname.includes('/assets/') || url.pathname.includes('/icons/'))) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch (err) {
        const anyVersion = await cache.match(req, { ignoreSearch: true });
        if (anyVersion) return anyVersion;
        throw err;
      }
    })());
    return;
  }

  // Music (Beta 1): each of these files is tens of MB (embedded artwork/audio baked in as base64
  // by the supplied package, not yet split into separately-cacheable assets -- see music/*.html's
  // own comments). They have no "?v=NN" of their own (plain relative src, not a versioned script
  // tag), so same as icons/assets below, a CACHE bump is what invalidates them when they change.
  // Without this rule they'd fall through to the network-first path meant for small app code,
  // meaning every single time a kid opened the Music section, the browser would re-download the
  // full file (up to ~57MB for the Recording Studio) over the network -- the same "every screen
  // slow to render" bug class already fixed for images below, just much more expensive here.
  if (url.pathname.includes('/music/') && url.pathname.endsWith('.html')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch (err) {
        const anyVersion = await cache.match(req, { ignoreSearch: true });
        if (anyVersion) return anyVersion;
        throw err;
      }
    })());
    return;
  }

  // Everything else (the HTML shell, JS, CSS, manifest) -- network first, unchanged: always get
  // the newest file when online, so a new deploy shows up right away without a stale cache ever
  // masking it; only fall back to the kept copy when actually offline.
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone());
      }
      return fresh;
    } catch (err) {
      const cache = await caches.open(CACHE);
      // Exact match first, then the same file ignoring "?v=58"-style version tags.
      const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = (await cache.match('index.html')) || (await cache.match('./'));
        if (page) return page;
      }
      throw err;
    }
  })());
});
