# Brief: SAFETY rework mockups (common part)

Model: Sonnet high. Budget 45 min: at the budget, stop and report.

## Goal
One rendered mockup PNG of one SAFETY tab in the new design, for the designer's approval. No game code changes.

## Read first
- `design/ux/mockups/saf2/overview.png` and `alignment.png` (render them in your head: open the PNGs) — the approved look.
- `design/ux/mockups/saf2/alignment.html` + `alignment.js` — the pattern to copy: an html page that loads
  `../rd/rd.css`, `saf2.css`, `../rd/data.js`, `../rd/comp.js`, `data.js`, `../rd/shell.js`, `head.js`, then your tab js.
  Set `<body data-tab="safety" data-stab="<tab id>">`. Tab-specific CSS goes in a `<style>` inside your js (as alignment.js does).
- `design/ux/mockups/rd/rd.css` (classes: card, hd, ttl, q, chip warn/bad/good, link sm, btn, tabs, num, t2, t3, cap, u).
- `head.js` gives `window.C.ic(name, size)` (lucide icon names, e.g. 'shield', 'eye-off'), `window.dchip(key)`, `window.DEC`.
- The current screen of your tab: `C:\tmp\safui\day400-<old tab>.png` (and day900-*.png), and its React source in
  `src/ui/v2/panels/` (named in your part). Data probes: `design/safety/ui/_data.ts`, `_fam.ts` show how to load a fixture
  and call engine selectors (`npx tsx design/safety/ui/_yourprobe.ts`).

## Rules (the designer's UI standard; follow strictly)
- First glance = the big picture: 2–4 visuals per screen, not tables of numbers. Dense is a failure. Demote detail to
  tooltips (show them as dotted-underlined `<u>` terms; do not draw tooltips).
- No prose in the permanent UI: labels 1–3 words, numbers, icons. No explanatory sentences, no footnotes, no intro lines.
- No dev talk, no formulas, no "now / no longer", no spec codes. Text must describe only what the game actually does.
- Numbers formatted: no raw floats, consistent precision, units shown. Ranges as `23–37%`.
- Uncertainty is honest: a range wider than 30 points is drawn as the hatched amber "can't see" range with an
  `eye-off` mark (see alignment.js `.rg.wide`), never an "Unknown" badge.
- Colour = state only (good/warn/bad) plus the existing palette vars (--cap purple for capability/skill, --saf teal for
  safety). Decisions are told apart by icon, not colour.
- Every control sits next to what it changes; show a before→after or cost where the current UI shows one.
- **Only real numbers**: player-visible values from the fixture (via the selector the current panel calls, or read off
  the current screenshot). Never invent a number or a mechanic. If a value can't be sourced, leave the element out and
  say so in your report.
- Viewport 1920×1080; everything must fit without scrolling. If it can't fit, demote more.

## Files you may write
Only `design/ux/mockups/saf2/<your tab>.html`, `<your tab>.js`, `<your tab>.png`, and probe scripts
`design/safety/ui/_<your tab>*.ts` (+ their json output). Do NOT edit saf2.css, head.js, data.js, render.mjs, or anything
in src/, rd/, or other tabs' files. No git commands. Other agents work in the same folder on other tabs.

## Render and check
`cd design/ux/mockups/saf2 && node render.mjs <your tab>` → `<your tab>.png` (it reports overflowing elements; fix them).
Then delete `_render-<your tab>.html`. Open the PNG and check it yourself: overlap, clipping, dead space, readability,
anything that reads as a wall of text. Iterate until clean (at most ~5 renders).

## Report (about 15 lines)
What the screen shows (L1 visuals, where detail went), every number's source (selector or screenshot), anything you
could not source or had to leave out, and anything in the spec that did not match the game.
