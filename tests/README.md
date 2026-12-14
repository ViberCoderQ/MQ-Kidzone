# Browser tests

End-to-end tests that drive the real app in headless Chromium at iPad screen sizes. Each test
plays a flow the way a kid or parent would and checks the results (coins, levels, files written,
backups).

## Run

```bash
npm install --no-save playwright
npx playwright install chromium
node tests/run-all.js            # all tests
node tests/run-all.js reading    # only test files whose name contains "reading"
```

- `run-all.js` copies the app to a temp folder first, so the Setup test can't overwrite your real
  `data/settings.json`.
- The tests start `serve.js` on port 8791, and the Setup test also uses 8792. Stop "Launch
  Coloring App" before running.
- Screenshots go to `tests/screenshots/<test>/` (ignored by git). Look at them after UI changes.

## The tests

| File | Covers |
| --- | --- |
| `first-run-pin.test.js` | First-run setup card, create PIN, welcome card, change PIN |
| `signin-coins.test.js` | ABC sign-in with spelling helper, coloring coins, minimum strokes, parent coin adjustments |
| `coloring-coins.test.js` | Coin celebration and the coloring daily limit |
| `image-resolution.test.js` | Coloring pages drawn 1:1, full-size saves, photo-editor output keeps original size |
| `setup-save.test.js` | Setup tabs, photo upload, Suggest values, Save for Netlify (with a stand-in folder handle) |
| `chores-store.test.js` | Chores Done → Approve / Not yet, store buy, set-aside coins, savings goal, Paid, limit override |
| `math-games.test.js` | Math Practice at levels 1–7, Memory Match, War, Hidden Pictures, math daily limit |
| `parent-levels.test.js` | Level picker, read-aloud switch, recent scores |
| `reading-games.test.js` | Reading Practice levels 1–6, Memory Match word step, Letter Snap, Hidden Pictures, Mystery Animal |
| `backup-restore.test.js` | Back up one device, restore onto a fresh one, rejects wrong files |

## Limits

- The folder picker (`showDirectoryPicker`) can't be automated. `setup-save` swaps in a fake
  directory handle that writes real files through `write-server.js`.
- These tests can't check speech, the iPad Share sheet, or Add to Home Screen. Check those on a
  real iPad.
- Practice scores in the output look low because the tests tap answers in order until one is
  right.
