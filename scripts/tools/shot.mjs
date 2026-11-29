// Cheap screenshot of one game panel from a fixture (no test run): loads dist/index.html in headless Edge, imports a
// fixture save, opens a panel/tab and saves a PNG. Build first if src changed: `npx vite build`.
// Usage (from a checkout root): node scripts/tools/shot.mjs <out.png> [--fixture day400] [--panel compute] [--tab overview]
//        [--width 1680] [--height 1000] [--full] [--scroll <css selector>]
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const out = argv[0];
if (!out || out.startsWith('--')) { console.log('usage: node scripts/tools/shot.mjs <out.png> [--fixture day400] [--panel id] [--tab id] [--full] [--scroll sel]'); process.exit(2); }
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const fixture = opt('fixture', 'day400');
const panel = opt('panel', 'overview');
const tab = opt('tab', undefined);
const scrollSel = opt('scroll', undefined);
const width = Number(opt('width', 1680));
const height = Number(opt('height', 1000));

const url = 'file:///' + path.resolve('dist/index.html').split(path.sep).join('/');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.evaluate(() => localStorage.clear());
await page.reload();
const fx = readFileSync(path.resolve(`scripts/v2/fixtures/${fixture}.json`), 'utf8');
const err = await page.evaluate((j) => window.ai27v2.importJson(j) ?? '', fx);
if (err) { console.log('import failed:', err); process.exit(1); }
await page.evaluate(({ panel, tab }) => {
  const st = window.ai27v2;
  st.state.setup.tutorial = false;
  st.setSpeed(0);
  st.goto(panel, tab ? { tab } : {});
  st.notify();
}, { panel, tab });
await page.waitForTimeout(400);
if (scrollSel) await page.locator(scrollSel).first().scrollIntoViewIfNeeded().catch(() => {});
await page.mouse.move(1, 1);
await page.waitForTimeout(150);
await page.screenshot({ path: out, fullPage: argv.includes('--full') });
if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' | '));
console.log(`saved ${out}`);
await browser.close();
