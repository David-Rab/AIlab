// The store of business AI work (design/MARKET-V4.md "Demand", task S): per buyer market × seller × tier, the work-hours a
// year that tier does there (SectorState.work), moving toward a daily target at one speed. Pure arithmetic on one market;
// worldfx/mix.ts reads the stores (routing them through each seller's lineup today) and moves them (the tick and the
// previews' year mean), worldfx/sectors.ts reads their sum (A). Owner: WS5.
//
//   stairs  a seller's tiers its buyers buy as steps up the levels (OOM against the sector's median professional),
//           cheapest serving cost first: each level goes to its cheapest tier able to do it, so step e (tier k at level L)
//           serves the levels (L[e − 1], L[e]] (worldfx/mix.ts stairsOf).
//   target  T of a tier = its seller's buyer share (the ratio choice, worldfx/choice.ts; where a full seller turns buyers
//           away, the share on served hours, worldfx/revenue.ts) × the market's cognitive work-hours × room × the tier's
//           cost gate × autonomy × the level mass it serves (room = (1 − R) × the region's adoption scale, worldfx/use.ts
//           adoptionRoom), plus its part of the robot-bound physical work. A seller that cannot do a level gets none of it:
//           its buyers' part of that level stays by hand. `perShare` is T at a buyer share of 1, so T = share × perShare.
//   speed   every store moves toward its target at one speed, dW = (T − W) × dt ÷ TAU_WORK. One linear speed keeps the
//           market's AI work within the work there is while buyers move: Σ W is a mix of its old sum and Σ T, never more.
//   routing a seller's lineup changes (a model added, removed or swapped, a tier's level moved): the work its steps did moves
//           at once to its step now serving those levels, by level mass (routeWork); no buyer moves, and work on levels it
//           can no longer do is dropped. A model that only reaches harder work starts there at 0 and grows at the speed.
//   A       a sector's AI share of its work-hours = Σ of its markets' stores ÷ E0·2000 (aiShareOf): what jobs, the
//           automation share, GDP, control and the readouts read.
import { TAU_WORK } from '../../../data/v2/serving';
import type { SectorState, SellerWork } from '../types';
import { levelMass } from './levels';
import { humanHoursOf } from './use';

/** One step of a seller's tiers up a market's levels: tier k (its index in the seller's lineup) serves the levels from the
 *  previous step's level up to L, at its cost gate × autonomy `gu`. */
export interface Stair { L: number; k: number; gu: number }

/** The share of the way to its target a store covers in one day (dt ÷ TAU_WORK). */
export const WORK_STEP = 1 / 365 / TAU_WORK;

/** The fraction of the way to its target a store covers on average over the next `days` daily steps (the tick's own step,
 *  discrete, so a preview's year mean is exact): the mean of 1 − (1 − k)^d over d = 0 … days − 1, k = WORK_STEP. 0 for no
 *  time. */
export function workMeanFrac(days: number): number {
  if (!(days > 0)) return 0;
  const k = WORK_STEP;
  return 1 - (1 - Math.pow(1 - k, days)) / (days * k);
}

/** Each tier's work-hours a year (indexed like the seller's lineup, `n` tiers) from its stored work routed through today's
 *  steps `stairs` (`keys` the lineup's tier keys): unchanged where the steps are (the same tiers at the same levels);
 *  otherwise each stored step's work spread over the levels it served by level mass, each part to today's step serving
 *  that level, the part above today's top dropped. */
export function routeWork(stored: SellerWork | undefined, stairs: readonly Stair[], keys: readonly string[], n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(0);
  if (!stored || !stairs.length) return out;
  let same = stored.k.length === stairs.length;
  for (let e = 0; same && e < stairs.length; e++) same = stored.k[e] === keys[stairs[e].k] && stored.L[e] === stairs[e].L;
  if (same) {
    stairs.forEach((x, e) => (out[x.k] = stored.w[e]));
    return out;
  }
  let lo = -Infinity;
  for (let e = 0; e < stored.k.length; e++) {
    const hi = stored.L[e];
    const w = stored.w[e];
    const m = levelMass(lo, hi);
    if (w > 0 && m > 0) {
      let a = -Infinity;
      for (const x of stairs) {
        const part = levelMass(Math.max(lo, a), Math.min(hi, x.L));
        if (part > 0) out[x.k] += (w * part) / m;
        a = x.L;
        if (a >= hi) break;
      }
    }
    lo = hi;
  }
  return out;
}

/** Each tier's work-hours a year at a buyer share of 1 (`perShare` of the header), indexed like the seller's lineup (`n`
 *  tiers): `cog` (the market's cognitive work-hours × room) × each step's gate × autonomy × the level mass it serves, and the
 *  seller's part of `phys` (the market's physical work-hours × room × the PHYS gate) at its steps' mean gate × autonomy
 *  over the levels they serve, spread over its tiers as its cognitive target is. */
export function perShareOf(stairs: readonly Stair[], n: number, cog: number, phys: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(0);
  let lo = -Infinity;
  let sum = 0;
  let mass = 0;
  for (const x of stairs) {
    const m = levelMass(lo, x.L);
    const t = cog * x.gu * m;
    out[x.k] += t;
    sum += t;
    mass += m;
    lo = x.L;
  }
  if (phys > 0 && sum > 0 && mass > 0) {
    const p = (phys * sum) / (cog * mass);
    for (const x of stairs) out[x.k] += (p * out[x.k]) / sum;
  }
  return out;
}

/** Work-hours `W` (by seller and tier) moved the fraction `f` of the way to their targets: each seller's buyer share
 *  `share[i]` × its tiers' `perShare`. */
export function movedWork(W: readonly (readonly number[])[], perShare: readonly (readonly number[])[], share: readonly number[], f: number): number[][] {
  return W.map((row, i) => row.map((w, k) => w + ((share[i] ?? 0) * perShare[i][k] - w) * f));
}

/** A sector's AI share of its work-hours: Σ of its markets' stores ÷ E0·2000. */
export function aiShareOf(st: Pick<SectorState, 'work' | 'E0'>): number {
  let h = 0;
  for (const m of Object.values(st.work)) for (const key in m) for (const w of m[key].w) h += w;
  return h / humanHoursOf(st);
}
