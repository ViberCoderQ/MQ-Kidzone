// Runs every browser test against a throwaway COPY of the app (so tests never change your real
// files -- the Setup test saves data/settings.json). Needs Node 18+ and Playwright:
//   npm install --no-save playwright && npx playwright install chromium
// Then, from the app folder:  node tests/run-all.js            (all tests)
//                             node tests/run-all.js reading    (only files matching "reading")
// Screenshots land in tests/screenshots/<test name>/. The tests use port 8791 (and 8792 for the
// Setup test), so stop "Launch Coloring App" first if it's running.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const appDir = path.resolve(__dirname, '..');
const filter = process.argv[2] || '';
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-and-play-test-'));
fs.cpSync(appDir, copy, { recursive: true, filter: (src) => !/[\\/](\.git|tests|node_modules)([\\/]|$)/.test(src.slice(appDir.length)) });

const tests = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && f.includes(filter)).sort();
let failed = 0;
for (const t of tests) {
  const shots = path.join(__dirname, 'screenshots', t.replace('.test.js', ''));
  process.stdout.write(`\n=== ${t} ===\n`);
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, t), copy, shots], { encoding: 'utf8', timeout: 10 * 60 * 1000 });
    process.stdout.write(out);
    if (/pageerror|ERRORS: (?!none)|errors: (?!none)/.test(out)) { failed++; console.log(`FAIL: ${t} (page errors)`); }
    else console.log(`PASS: ${t}`);
  } catch (err) {
    failed++;
    process.stdout.write(String(err.stdout || ''));
    console.log(`FAIL: ${t}\n${err.stderr || err.message}`);
  }
}
fs.rmSync(copy, { recursive: true, force: true });
console.log(`\n${tests.length - failed} of ${tests.length} test files passed.`);
process.exit(failed ? 1 : 0);
