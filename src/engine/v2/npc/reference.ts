// N1 (design/npc/NPC-LABS.md section 3): the reference frontier of a game: its timeline draw's own AI Futures Model run, as the game's G
// (effective compute, OOM) on the draw's clock. G_ref(t) = G(V0) + anchorOffset + progress(t) - progress(2025.445), the translation of
// design/bal/FIXC-TRANSLATION.md section 2 (the one gSC of timelineDraws.ts is built on, shifted by the same offset in world/hidden.ts) re-anchored
// on the leading start's current recipe (designer 2026-11-28: "the forecast's mid-2025 software level = the lab's current recipe";
// models/capability.ts anchorOffset, ≈ +0.38 OOM above V0). Series: data/v2/timelineSeries.ts (generated).
// S_ref (refS) is the run's SOFTWARE path: the know-how scale of production/diffusion.ts (F1), 0 at the anchor = that same current recipe.
import type { GameStateV2 } from '../types';
import { anchorOffset } from '../models/capability';
import { gV0 } from '../core/capScale';
import { PRE_GAME_G_PER_YEAR } from '../../../data/v2/runDesign';
import { decimalYear } from '../core/time';
import { timelineOf } from '../../../data/v2/timelineWorlds';
import { SERIES_ANCHOR, SERIES_FROM, SERIES_G0, SERIES_STEP, TIMELINE_PROGRESS, TIMELINE_SOFTWARE } from '../../../data/v2/timelineSeries';

type Tl = 'fast' | 'central' | 'slow';

/** The series of the game's drawn run, as [clock years, G values] on the grid, with the anchor point (2025.445, G(V0) + anchorOffset) in front; undefined in a
 *  world without a draw (every world but tl-fast / tl-central / tl-slow, and a game built without a seed): its callers must handle that. */
interface Ref { g0: number; p: readonly number[]; sw: readonly number[]; rm: Float64Array; tail: number; swTail: number }
const cache = new Map<string, Ref>();
function refOf(s: Pick<GameStateV2, 'setup' | 'hidden'>): Ref | undefined {
  const tl: Tl | undefined = timelineOf(s.setup.world);
  const run = s.hidden.timeline.aifmRun;
  if (!tl || !run) return undefined;
  const off = anchorOffset(s.hidden.timeline);
  const key = `${tl}:${run.index}:${off}`;
  let r = cache.get(key);
  if (!r) {
    const p = TIMELINE_PROGRESS[tl][run.index];
    const sw = TIMELINE_SOFTWARE[tl][run.index];
    if (!p || !sw) return undefined;
    const rm = new Float64Array(p.length + 1); // running maximum of progress, point 0 = the anchor (0)
    for (let i = 0; i < p.length; i++) rm[i + 1] = Math.max(rm[i], p[i]);
    // Past the run's last point (its ASI date + 2 years, or 2060; the slow timeline's runs end 2037.7 to 2060) the series is extended at its
    // last decade's pace in OOM a year (the running maximum's, so never negative), or the run's whole-span mean if that decade was flat.
    const n = p.length, k = Math.min(10 / SERIES_STEP, n);
    const span = SERIES_FROM + (n - 1) * SERIES_STEP - SERIES_ANCHOR;
    const tail = (rm[n] - rm[n - k]) / (k * SERIES_STEP) || rm[n] / span;
    // S_ref's tail: the same rule on the software table (itself a running maximum): its last decade's pace, or its whole-span mean if that
    // decade was flat. With the training compute extended at its own last-decade pace (log10 TC = progress − software), this is refG's tail
    // less the compute part, so G_ref = G(V0) + anchorOffset + S_ref + compute keeps holding past the run's end (exactly where progress has no dip there).
    const swTail = (sw[n - 1] - (n - 1 - k >= 0 ? sw[n - 1 - k] : 0)) / (k * SERIES_STEP) || sw[n - 1] / span;
    r = { g0: SERIES_G0[tl] + off, p, sw, rm, tail, swTail: Math.max(0, swTail) };
    cache.set(key, r);
  }
  return r;
}

/** G of the reference frontier at clock year `clockYear` (decimal year): linear in time between the grid points (0.1 yr), G(V0) + anchorOffset at and before 2025.445
 *  (the anchor), extended linearly after the run's last grid point at the run's last-decade pace (see refOf). undefined: the game's world has no draw. */
export function refG(s: Pick<GameStateV2, 'setup' | 'hidden'>, clockYear: number): number | undefined {
  const r = refOf(s);
  return r ? r.g0 + along(r.p, clockYear, r.tail) : undefined;
}

/** S_ref: the reference SOFTWARE level of the game's drawn run at clock year `clockYear` (OOM, 0 at and before 2025.445): the run's progress minus its
 *  training compute (log10 cumulative training FLOP), both relative to 2025.445, i.e. S_ref = G_ref - G(V0) - anchorOffset - log10(TC(t) / TC(2025.445)); so the capability path is
 *  the software path plus the compute path. Same clock handling as refG (pass refYear(s) to get the treaty-slowed reading), same linear interpolation between
 *  the 0.1 yr grid points; after the last point extended at the software table's last-decade pace (refOf swTail: refG's tail less the training
 *  compute's). Non-decreasing (the generated table is a running maximum). undefined: the game's world has no draw. The know-how scale of
 *  production/diffusion.ts reads it (F1). */
export function refS(s: Pick<GameStateV2, 'setup' | 'hidden'>, clockYear: number): number | undefined {
  const r = refOf(s);
  return r ? along(r.sw, clockYear, r.swTail) : undefined;
}
/** The inverse of refS: the earliest clock year at which the reference software level reaches `S`. 0 or less: 2025.445 (the anchor). Above the
 *  run's last value: the year its tail reaches it (Infinity with a flat tail). undefined: no draw. */
export function clockOfS(s: Pick<GameStateV2, 'setup' | 'hidden'>, S: number): number | undefined {
  const r = refOf(s);
  if (!r) return undefined;
  const sw = r.sw, n = sw.length;
  if (S <= 0) return SERIES_ANCHOR;
  if (S > sw[n - 1]) return r.swTail > 0 ? SERIES_FROM + (n - 1) * SERIES_STEP + (S - sw[n - 1]) / r.swTail : Infinity;
  if (S <= sw[0]) return SERIES_ANCHOR + (SERIES_FROM - SERIES_ANCHOR) * S / sw[0];
  let lo = 0, hi = n - 1; // first i with sw[i] >= S (sw[0] < S here; sw is non-decreasing)
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (sw[mid] >= S) hi = mid; else lo = mid; }
  const a = sw[lo], b = sw[hi];
  return SERIES_FROM + SERIES_STEP * (b === a ? hi : lo + (S - a) / (b - a));
}

/** A series' value (relative to the anchor, 0 there) at `clockYear`: linear between the grid points, 0 at and before the anchor, after the last point
 *  extended at `tail` OOM a year (0: flat). */
function along(p: readonly number[], clockYear: number, tail = 0): number {
  const n = p.length;
  if (clockYear <= SERIES_ANCHOR) return 0;
  const end = SERIES_FROM + (n - 1) * SERIES_STEP;
  if (clockYear >= end) return p[n - 1] + tail * (clockYear - end);
  if (clockYear <= SERIES_FROM) return p[0] * (clockYear - SERIES_ANCHOR) / (SERIES_FROM - SERIES_ANCHOR);
  const x = (clockYear - SERIES_FROM) / SERIES_STEP, i = Math.floor(x), f = x - i;
  return p[i] + (p[i + 1] - p[i]) * f;
}

/** The inverse: the earliest clock year at which the reference frontier's G (its running maximum, in the runs where progress dips by up to
 *  0.8 OOM) reaches `G`. G(V0) + anchorOffset or less: 2025.445 (the anchor). Above the run's last value: the year the linear extension of refG reaches it (always finite). undefined: no draw. */
export function clockOfG(s: Pick<GameStateV2, 'setup' | 'hidden'>, G: number): number | undefined {
  const r = refOf(s);
  if (!r) return undefined;
  const target = G - r.g0, rm = r.rm, n = rm.length; // rm[k] at clock SERIES_FROM + (k - 1) * SERIES_STEP, rm[0] at the anchor
  if (target <= 0) return SERIES_ANCHOR;
  if (target > rm[n - 1]) return SERIES_FROM + (n - 2) * SERIES_STEP + (target - rm[n - 1]) / r.tail;
  let lo = 0, hi = n - 1; // first k with rm[k] >= target (rm is non-decreasing)
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rm[mid] >= target) hi = mid; else lo = mid; }
  const t = (k: number) => (k === 0 ? SERIES_ANCHOR : SERIES_FROM + (k - 1) * SERIES_STEP);
  const a = rm[lo], b = rm[hi];
  return b === a ? t(hi) : t(lo) + (t(hi) - t(lo)) * (target - a) / (b - a);
}

/** The year on the reference clock (what every NPC lab reads in place of the calendar year): decimalYear less the days a
 *  verified treaty has held the clock back (world/chinagov.ts: it runs at CHINAGOV.treatyClockRate while the treaty holds;
 *  the NPC labs' side of the treaty's compute cap). */
export const refYear = (s: GameStateV2) => decimalYear(s) - (s.chinagov?.clockLostDays ?? 0) / 365.25;
/** G of the reference frontier at clock year `y`: refG on the game's draw; before the anchor (2025.445) it falls back
 *  at the stated pre-game pace PRE_GAME_G_PER_YEAR (the rate the start gaps in months were converted at, RD-L03); in a
 *  world without a draw (a game built without a seed), the anchor G(V0) + anchorOffset (models/capability.ts) + the pre-game
 *  pace × (y − anchor) [D stand-in]. */
export function refGAt(s: Pick<GameStateV2, 'setup' | 'hidden'>, y: number): number {
  const g0 = gV0(s.hidden.timeline) + anchorOffset(s.hidden.timeline);
  if (y <= SERIES_ANCHOR) {
    const a = refG(s, SERIES_ANCHOR) ?? g0;
    return a - (SERIES_ANCHOR - y) * PRE_GAME_G_PER_YEAR;
  }
  return refG(s, y) ?? g0 + (y - SERIES_ANCHOR) * PRE_GAME_G_PER_YEAR;
}
