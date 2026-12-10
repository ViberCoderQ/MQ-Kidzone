# Architecture

Plain HTML, CSS and JavaScript, with no build step and no dependencies. One page (`index.html`)
holds every screen as a `<section class="screen">`; only the one with `.active` is shown. Scripts
are classic `<script>` tags, so every file shares the global scope. Load order matters.

## Files

| File | Role |
| --- | --- |
| `index.html` | All screens and popups, plus the script tags (with `?v=NN` cache-busting). |
| `style.css` | All styles. Colors are CSS variables on `:root`. Kid-facing UI uses big tiles and `.voice-btn` buttons. |
| `manifest.json`, `icons/` | Home Screen install (PNG icons for iOS). |
| `sw.js` | Service worker: network-first, falling back to the cache when offline. Bump `CACHE` when files change. |
| `serve.js`, `Launch Coloring App.bat` | Local static server (port 8791) for the central computer. |
| `data/settings.json` | Shared setup (chores, store, coin rules, names), written by Setup. See `docs/DATA.md`. |
| `data/pictures/` | Photos uploaded in Setup (512 px JPEG). |
| `assets/templates/<category>/*.png` | Coloring pages: transparent PNG line art, about 2468×1510. |
| `tests/` | Playwright browser tests (see `tests/README.md`). |

### Scripts, in load order

| File | Globals it defines | What it does |
| --- | --- | --- |
| `js/config.js` | `APP_NAME`, `SECTIONS` | App name and the five home tiles (`ready` switches a tile on). |
| `js/store.js` | `getData`, `setData` | JSON wrapper for localStorage. |
| `js/voice.js` | `Voice` | `Voice.speak(text)` (speechSynthesis) and `Voice.button(text, cls)`, the 🔊 button. |
| `js/parent-pin.js` | `hasParentPin`, `setParentPin`, `checkParentPin` | PIN stored as a SHA-256 hash. |
| `js/settings.js` | `loadSharedSettings`, `getSettings`, `getCoinRules`, `pictureHtml`, `settingsReady`, `SECTION_INFO`, `normalizeSettings` | Loads `data/settings.json`, with an offline copy. |
| `js/coins.js` | `addCoinEntry`, `getCoinBalance`, `earnCoins`, `coinsEarnedToday`, `overallDailyLimit`, `localDayKey` | Coin history and daily limits. |
| `js/rewards-data.js` | chore log, store requests, savings goal functions | Data layer for chores and the store. |
| `js/profiles.js` | `loadProfiles`, `createProfile`, `updateProfile`, `deleteProfile`, `getActiveProfile`, `nameLetters`, `spellingHelperOn` | Kids on this device. |
| `js/templates.js` | `ANIMAL_CATEGORIES`, `findTemplate`, `findCategory` | Coloring page catalog. The photo editor rewrites this file. |
| `js/raster-art.js` | `RasterArt` | Loads line art, finds its bounding box, and draws it fitted (1:1 when within 4%). |
| `js/styluses.js`, `js/colors.js` | stylus catalog, shade helpers | Coloring tools. |
| `js/canvas-engine.js` | `CanvasEngine` | Drawing, flood fill, undo/redo, zoom/pan, ink protection, and the photo editor's load/export. |
| `js/gallery.js` | `loadGallery`, `addArtworkToGallery`, `getArtwork`, `putArtwork`, `openGalleryDb`, `galleryReady`, ... | Saved drawings in IndexedDB. Also moves old localStorage drawings over once. |
| `js/backup.js` | `Backup` | Makes and restores a one-file backup of the device. |
| `js/app.js` | `window.AppBridge` | The main controller: sign-in, home, coloring flow, coins screen, parent area, PIN pad, photo editor, startup. One IIFE. |
| `js/math-content.js` | `LearnUtil`, `MathContent` | Math questions, cards and puzzles for each level. |
| `js/learning.js` | `Learning` | Shared engines: subject menu, Practice, Memory Match (Math only), War, Hidden Pictures, end-of-round coins. |
| `js/reading-content.js` | `ReadingContent` | Reading content, Letter Snap and Mystery Animal. |
| `js/memory-match-words.js` | `MEMORY_MATCH_WORDS` | Reading's Memory Match picture/word catalog (50 painted 3-4 letter cards). |
| `js/memory-match-game.js` | `window.MemoryMatchGame` | Reading's own castle-themed Memory Match game (board-size picker, matching, full-keyboard spelling) -- self-contained, does not use the Learning engine. |
| `js/setup.js` | `Setup` | The Setup screen (central computer only) and "Save for Netlify". |
| `js/kid-rewards.js` | `KidRewards` | Kid Chores and Store screens, home goal bar, parent approval and delivery lists. |

Files loaded after `app.js` reach app internals through `window.AppBridge`:

```
showScreen, enterParentArea, enterHome, escapeHtml, showToast, coinWords, celebrateCoins,
renderParentKidList, getConnectedProjectRoot, connectProjectFolder, getStoredProjectFolder
```

`app.js` waits for `DOMContentLoaded` (so every script has run) and for `settingsReady` (with a
2.5 s cap) before drawing the first screen.

## Screens

`showScreen(id)` toggles `.active`. The main flow:

```
profile-screen (sign-in keyboard / first-run)
  ├─ 🔒 → pin-overlay → parent-screen ─┬─ kid-overlay (one kid: levels, coins, settings)
  │                                    ├─ setup-screen (computer only) → setup-item-overlay
  │                                    └─ admin-screen (photo editor, computer only) → canvas-screen
  └─ typed name → hello-overlay → home-screen
        ├─ home-coin-chip → coins-screen
        ├─ Coloring → coloring-screen → category-screen → template-screen → canvas-screen
        │                              └ gallery-screen → artwork-screen → canvas-screen
        ├─ Chores → chores-screen
        ├─ Store → store-screen → buy-overlay
        └─ Math / Reading → subject-screen → practice-screen | memory-screen (Math only)
                                             | war-screen | hidden-screen | snap-screen | mystery-screen
                                             → round-overlay
        Reading's Memory Match tile instead opens memory-match-screen directly (its own
        self-contained game, not routed through the Learning engine or round-overlay).
```

Other popups: `celebrate-overlay` (coins earned), `toast` (short messages), `new-profile-overlay`,
`pin-reset-overlay` (forgot PIN: a multiplication question), `stylus-overlay`,
`admin-assign-overlay`.

"Computer only" means the browser has `window.showDirectoryPicker` (desktop Chrome or Edge). The
Setup and photo-editor cards are hidden otherwise, so they never show on an iPad.

## Learning engine (Math and Reading)

`Learning.register(subject)` adds a subject. The engines in `learning.js` never know which
subject they're running; they call the subject's functions:

```js
{
  id: 'math', label: 'Math', emoji: '🔢', accent: 'blue',
  levels: [{ n: 1, name: 'Find the number', note: '...' }, ...],
  areas: ['practice', 'memory', 'war', 'hidden'],          // optional; order of menu tiles
  extraAreas: { snap: { label, emoji, start() } },          // optional; subject-owned games
  questionCount(level) -> number,
  question(level) -> { say, html, answers: [{ value, html }], correct, praise? },
  pairCount(level), memoryPairs(level) -> [{ key, a: { html, say, ... }, b: { ... } }],
  warCard(level) -> { value, html, say }, warPrompt,
  hiddenPuzzle(level) -> { say, html, items: [{ html, target }], countAloud },
}
```

For a subject's own games, `Learning` also exposes `finishRound({ correct, total, text, sayText })`,
`backToMenu`, `say`, `autoSay` (respects the kid's read-aloud setting), `praise`, `currentLevel`
and `me`.

`finishRound` gives 1–3 stars, pays coins (`perItem` for Practice, `gamePerItem` for games, capped
by the daily limits), records the score in `family-app.progress.<kidId>`, and shows `round-overlay`.

## Coins

- `earnCoins(kidId, section, { label, emoji, amount? })` pays the smallest of:
  - the amount (or the section's `perItem`)
  - what's left of that section's daily limit
  - what's left of the overall limit (the sum of all section limits)

  Days are local calendar days.
- **Coloring** pays once per saved picture, only after `minActions` strokes or fills
  (`CanvasEngine.getEditCount()`).
- **Chores** pay their own value when a parent taps Approve. If that would go over the limit, the
  parent is asked whether to pay in full.
- **Store purchases** are set aside (`reservedCoins`) while waiting, and subtracted when marked
  Paid. Kid screens show `spendableCoins` (balance minus set-aside coins).

## Setup → Netlify

`Setup.open()` reads `data/settings.json` fresh, edits a draft copy, and on Save:

1. Gets the project folder handle (stored in IndexedDB `coloring-app-admin`, shared with the photo
   editor) and checks it contains `index.html` and `js/`.
2. Writes new photos to `data/pictures/`, copies the old file to `data/settings.json.bak`, then
   writes the new `data/settings.json` with a new `updatedAt`.
3. Re-fetches the file through the server to confirm the right folder changed.

The parent then drags the folder to Netlify.

## Coloring canvas

- The canvas backing size is `stage size × dpr`. When a coloring page loads, `ensureScaleFor`
  raises `dpr` so the line art is drawn at its original pixel size. Caps: 9 M pixels for kids'
  coloring, 16 M in the photo editor, and 4096 px per side.
- Undo is capped at 25 steps and 160 MB.
- Saved drawings are full-resolution PNG data URLs in IndexedDB.
- The photo editor exports transparent PNGs at full size.
- Ink protection: the template's line art is masked (`inkMask`) so fills and brushes can't cover
  it.

## Service worker and cache-busting

`sw.js` is network-first: online devices always get the newest deploy. Files are also cached for
offline use. Requests with `?_verify=` (photo-editor and Setup checks) skip the cache.

When you change files:
- bump the `?v=NN` on the script and CSS tags in `index.html`
- bump `CACHE` in `sw.js`
- add any new file to `CORE` in `sw.js`
