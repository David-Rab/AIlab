// J1-style tooltip coverage on the SAFETY tabs only (same element rule as uitest J1).
// Run from the worktree root after npx vite build: node design/safety/ui/_tipcov.mjs
import { chromium } from 'file:///C:/Users/david/Documents/projects/AI27/node_modules/playwright-core/index.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const url = 'file:///' + path.resolve('dist/index.html').split(path.sep).join('/');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const page = await b.newPage({ viewport: { width: 1680, height: 1000 } });
await page.goto(url);
let tot = 0, tip = 0;
for (const fx of ['day400', 'day900']) {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate((j) => window.ai27v2.importJson(j), readFileSync(`scripts/v2/fixtures/${fx}.json`, 'utf8'));
  for (const tab of ['overview', 'alignment', 'instruments', 'safeguards', 'framework', 'disclosure']) {
    await page.evaluate((t) => { const st = window.ai27v2; st.state.setup.tutorial = false; st.setSpeed(0); st.goto('safety', { tab: t }); st.notify(); }, tab);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const m = document.querySelector('main.center');
      const els = [...m.querySelectorAll('*')].filter((e) => { if (e.children.length) return false; const tx = (e.textContent ?? '').trim(); if (!/\d/.test(tx) || tx.length > 40) return false; const bb = e.getBoundingClientRect(); return bb.width > 4 && bb.height > 4 && e.closest('svg') === null && !e.closest('button') && !e.closest('[data-tabs]') && !e.closest('select'); });
      const miss = els.filter((e) => !e.closest('[data-tip]')).map((e) => `${(e.textContent ?? '').trim().slice(0, 30)} <${e.className}>`);
      return { n: els.length, miss };
    });
    tot += r.n; tip += r.n - r.miss.length;
    console.log(`${fx}:${tab} ${r.n - r.miss.length}/${r.n}`, r.miss.slice(0, 12).join(' | '));
  }
}
console.log(`SAFETY total ${tip}/${tot}`);
await b.close();
