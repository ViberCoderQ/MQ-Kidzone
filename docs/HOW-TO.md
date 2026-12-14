# How to make common changes

After any change:

1. Bump `?v=NN` on every `<script>` and the stylesheet in `index.html`.
2. Bump `CACHE` in `sw.js`, and add new files to its `CORE` list.
3. Run the tests (`node tests/run-all.js`).
4. Deploy by dragging the folder to Netlify.

iPads load the new version the next time the app opens online.

## Rename the app
- `js/config.js`: change `APP_NAME`.
- `manifest.json`: change `name` and `short_name`.
- `index.html`: change `<title>`, `apple-mobile-web-app-title`, and the `Learn &amp; Play`
  headings. They're replaced at runtime, but the HTML is what shows before scripts run.
- `HANDOFF.md`: update the name.
- New icon: replace `icons/icon.svg`, and export square PNGs at 180, 192 and 512 px (no
  transparency for iOS) to `icons/icon-180.png`, `icon-192.png` and `icon-512.png`.

## Change coin values, chores or store items
Do it in the app: grown-ups area → Setup (on the central computer), then Save for Netlify and
deploy. Edit `data/settings.json` by hand only if you must; keep `id`s stable.

## Add a level to Math or Reading
1. Add `{ n, name, note }` to `LEVELS` in `js/math-content.js` or `js/reading-content.js`.
2. Handle the new level in `question(level)` (Practice), and make sure `memoryPairs`, `warCard`
   (math), `hiddenPuzzle` and any extra games return something sensible for it. Most use
   `level <= x` checks, so a higher level falls through to the hardest branch.
3. The level picker in the parent kid panel builds itself from `levels`.

## Add a game to a subject
- **Subject-specific:** add an entry to `extraAreas` (`{ label, emoji, start }`), add its id to
  `areas`, add a `<section class="screen">` to `index.html`, and end the round with
  `Learning.finishRound({ correct, total, text, sayText })`. Use `Learning.autoSay` for spoken
  prompts and `Learning.backToMenu` for the back button. `Letter Snap` and `Mystery Animal` in
  `js/reading-content.js` are working examples.
- **Shared by all subjects:** add an engine inside `js/learning.js` next to Practice, Memory, War
  and Hidden. Add it to `AREAS` and `startArea`, and define what each subject must supply.

## Add a new subject (a new home tile like Math)
1. Create `js/<subject>-content.js` exporting an object with the interface in
   `docs/ARCHITECTURE.md`, and call `Learning.register(...)`.
2. Load it in `index.html` after `learning.js`, and add it to `sw.js`.
3. Add a tile to `SECTIONS` in `js/config.js`. In `openSection` (`js/app.js`), route its id to
   `Learning.openSubject(id)`.
4. Coins: add a section with `perItem`, `gamePerItem` and `dailyLimit` to
   `DEFAULT_SETTINGS.coinRules.sections` and `SECTION_INFO` in `js/settings.js`, and to
   `COIN_FIELDS` in `js/setup.js`.

## Add a kid-facing button
- Give it a picture (emoji or image) and a short label.
- Add `Voice.button(text, 'corner')` (or inline) so non-readers can hear it.
- Keep tap targets big (at least about 56 px).

## Add or change a coloring page
Use the photo editor (grown-ups area → Open the photo editor, on the central computer). It writes
the PNG and updates `js/templates.js`, keeping a `.bak` backup. Pages are transparent PNG line
art, around 2468×1510.

## Add or turn off a word for Reading's Memory Match
Use the photo editor (grown-ups area → Open the photo editor → Memory Match Words, on the central
computer). Upload New Word saves a picture to `assets/memory-match/card-fronts/` and appends a
record to `js/memory-match-words.js`; tapping an existing word flips its `enabled` flag in place.
Both keep a `.bak` backup. Only 3-4 letter words are eligible (every match ends in spelling the
whole word, no letters shown on the picture); keep at least 16 on so the biggest board (16 pairs)
has enough. The game itself lives in `js/memory-match-game.js` and `memory-match.css`, and is
reached straight from Reading's Memory Match tile -- it's a separate, self-contained game, not
part of the shared Learning engine in `js/learning.js`.

## Add something kept on the device
- Use `getData`/`setData` with a `family-app.` key (it's then included in backups
  automatically). Large binary data goes in IndexedDB.
- If it belongs to one kid, include the kid id in the key, and delete it in `deleteProfile`
  (`js/profiles.js`).
- Document it in `docs/DATA.md`.

## Parent phones / sync (future)
- Device data is designed around one iPad per kid. Syncing needs a backend: for example,
  Supabase or Firebase with a household account, or Netlify Functions with a database.
- The cleanest seams are the data functions in `js/coins.js`, `js/rewards-data.js`,
  `js/profiles.js` and `js/gallery.js`. Every read and write already goes through them.
