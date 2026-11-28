// N1 test: the reference frontier reader (engine/v2/npc/reference.ts). 3 runs per timeline. The anchor is G(V0) + anchorOffset (the leading
// start's current recipe, designer 2026-11-28; models/capability.ts), and the game's gSC is the draw's shifted by the same offset (world/hidden.ts).
// Run: npx tsx scripts/v2/npcReference.ts
import { TIMELINE_DRAWS, type TimelineId } from '../../src/data/v2/timelineDraws';
import { TIMELINE_PROGRESS, SERIES_ANCHOR, SERIES_FROM, SERIES_STEP, SERIES_G0 } from '../../src/data/v2/timelineSeries';
import { drawAt } from '../../src/data/v2/timelineWorlds';
import { refG, clockOfG } from '../../src/engine/v2/npc/reference';
import { anchorOffset } from '../../src/engine/v2/models/capability';
import { timelineFor } from '../../src/engine/v2/world/hidden';
import { Rng } from '../../src/engine/rng';
import { check, finish } from './lib';

const stateOf = (tl: TimelineId, index: number, world = `tl-${tl}`) => ({ setup: { world }, hidden: { timeline: { aifmRun: { index, id: '' } } } }) as never;

let maxAcErr = 0, rows = 0;
for (const tl of ['fast', 'central', 'slow'] as TimelineId[]) {
  const d = TIMELINE_DRAWS[tl];
  check(TIMELINE_PROGRESS[tl].length === d.rows.length, `${tl}: one series per run`);
  const n = d.rows.length;
  for (const index of [0, Math.floor(n / 2), n - 1]) {
    const s = stateOf(tl, index), off = anchorOffset({} as never), g0 = SERIES_G0[tl] + off;
    const gSC = drawAt(tl, index).v3.gSC + off, ac = d.dates[index][0] as number;
    check(Math.abs(refG(s, SERIES_ANCHOR)! - g0) < 1e-9, `${tl}[${index}]: G at 2025.445 = G(V0) + anchorOffset`);
    check(refG(s, 2000) === g0, `${tl}[${index}]: flat before the anchor`);
    const e = Math.abs(refG(s, ac)! - gSC); maxAcErr = Math.max(maxAcErr, e); rows++;
    check(e < 0.05, `${tl}[${index}]: G at AC ${e.toFixed(4)} from gSC`);
    const p = TIMELINE_PROGRESS[tl][index], last = SERIES_FROM + (p.length - 1) * SERIES_STEP;
    check(refG(s, last + 5)! > refG(s, last)!, `${tl}[${index}]: extended (rising) after the end`);
    // round trip on the running maximum: clockOfG(refG(t)) <= t, and equal wherever progress is at its running max
    let rm = -Infinity;
    for (let t = SERIES_ANCHOR + 0.01; t < last; t += 0.07) {
      const g = refG(s, t)!;
      const back = clockOfG(s, g)!;
      check(back <= t + 1e-6, `${tl}[${index}]: clockOfG(refG(${t.toFixed(2)})) = ${back} is not earlier`);
      rm = Math.max(rm, g - g0);
      if (g - g0 >= rm - 1e-12) check(Math.abs(back - t) < 1e-6, `${tl}[${index}]: round trip at ${t.toFixed(2)} gave ${back}`);
    }
    check(Math.abs(clockOfG(s, refG(s, last + 5)!)! - (last + 5)) < 1e-6, 'above the series: the inverse of the extension');
    check(clockOfG(s, g0 - 1) === SERIES_ANCHOR, 'below the anchor G is the anchor');
  }
}
for (const tl of ['fast', 'central', 'slow'] as TimelineId[]) {
  const lens = TIMELINE_PROGRESS[tl].map((p) => p.length);
  for (const index of [lens.indexOf(Math.max(...lens)), lens.indexOf(Math.min(...lens))]) {
    const s = stateOf(tl, index), end = SERIES_FROM + (lens[index] - 1) * SERIES_STEP, g60 = refG(s, 2060)!;
    check(Number.isFinite(g60) && g60 >= refG(s, end)! && (end >= 2060 || g60 > refG(s, end)!), `${tl}[${index}]: refG at 2060 finite and above the row end (${end.toFixed(1)})`);
  }
}
// The game's own world: its gSC is the drawn run's plus the same offset, so G_ref reaches it at the run's AC.
for (const seed of [1, 2027]) {
  const w = timelineFor(new Rng(seed), { world: 'tl-central', alignment: 'medium', seed });
  const i = w.aifmRun!.index, s = { setup: { world: 'tl-central' }, hidden: { timeline: w } } as never;
  check(Math.abs(w.v3.gSC - drawAt('central', i).v3.gSC - anchorOffset(w)) < 1e-12, `seed ${seed}: hidden gSC = draw gSC + anchorOffset (${anchorOffset(w).toFixed(4)})`);
  check(Math.abs(refG(s, TIMELINE_DRAWS.central.dates[i][0] as number)! - w.v3.gSC) < 0.05, `seed ${seed}: G_ref at the run's AC = the game's gSC`);
}
const other = stateOf('fast', 0, 'authors2026');
check(refG(other, 2030) === undefined && clockOfG(other, 30) === undefined, 'a world without a draw gives undefined');
console.log(`checked ${rows} runs, max |G(AC) - gSC| = ${maxAcErr.toFixed(4)}`);
finish('npcReference');
