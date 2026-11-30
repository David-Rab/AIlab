// AI use and AI work in a sector, in two units that never mix (design/MARKET-V4.md V1, V5 "Demand"): person-hours of use
// (a person's time using AI at work; readouts and Chat only) and work-hours (labour-equivalent output, what business buys).
// Owner: WS5. Pure functions of the sector state and data (no imports from other worldfx modules, so sectors, mix,
// serving and revenue can all use them).
//
//   P       = W·h·E0·2000                person-hours of use a year (readouts): the workers who use AI at work (W, a Bass
//                                         stock toward W* = W_b + (1 − W_b)·F) × the share of their hours they use it (h)
//   W_b     = useW·√r̂_s·(region scale),  h = useH·√r̂_s   r̂_s the sector's relative use (employment-normalised)
//   H0      = E0·2000                    the sector's human work-hours a year
//   term_i  = share_i·cap_i·(1 − R)·u_i·c_r  provider i's part of the target share of the work AI does (MARKET-V4 B5): its
//                                         customer share × what its offers can do where the buyer gains (cap_i = coverage
//                                         × cost gate K_i, worldfx/mix.ts) × (1 − friction) × its autonomy u_i (1, or
//                                         ATTENDED_AI_SHARE where a person attends every AI work-hour) × the region's
//                                         adoption scale c_r (data/v2/sectors.ts REGION_SCALE.adopt; US 1)
//   A*      = Σ term_i  ≈ F·K·(1 − R)    the target share, per buyer market (worldfx/mix.ts MarketMix); the market's AI
//                                         share, a Bass stock, moves toward it (sectors.ts); its AI work-hours (that share
//                                         × its part of H0) split between providers in proportion to term_i
// AI work ≤ H0 by construction (cap_i·(1 − R)·u_i ≤ 1, Σ share = 1). A tier's price per work-hour is at most the value of
// an hour at its own level (worldfx/mix.ts, MARKET-V4 B4).
import { ECON, REGION_SCALE, SECTORS, type SectorDef } from '../../../data/v2/sectors';
import { FTE_HOURS_PER_YEAR } from '../../../data/v2/workTypes';
import type { RegionId, SectorId, SectorState } from '../types';

/** Employment-weighted mean of the sectors' relative use (normalises `use` to a US average of 1). */
const USE_MEAN = SECTORS.reduce((a, d) => a + d.empPct * d.use, 0) / SECTORS.reduce((a, d) => a + d.empPct, 0);
const ROOT = Object.fromEntries(SECTORS.map((d) => [d.id, Math.sqrt(d.use / USE_MEAN)])) as Record<SectorId, number>;

/** Base share of a sector's workers who use AI at work (W_b): the US base × √(relative use) × the region's scale. */
export const useBaseOf = (def: SectorDef, r: RegionId) => Math.min(0.95, ECON.useW * ROOT[def.id] * REGION_SCALE[r].use);
/** Share of a user's work-hours spent using AI (h). */
export const useIntensityOf = (sid: SectorId) => ECON.useH * ROOT[sid];
/** Ceiling of the worker stock: today's base users plus the rest as the AI covers their work (F). */
export const workerTarget = (def: SectorDef, r: RegionId, F: number) => {
  const wb = useBaseOf(def, r);
  return wb + (1 - wb) * Math.max(0, Math.min(1, F));
};

/** The sector's human work-hours a year, H0 = E0·2000 [work-hours]. */
export const humanHoursOf = (st: Pick<SectorState, 'E0'>) => st.E0 * FTE_HOURS_PER_YEAR;
/** Person-hours of AI use a year, P = W·h·E0·2000 [person-hours]. */
export const personHoursOf = (st: Pick<SectorState, 'W' | 'E0'>, sid: SectorId) => st.W * useIntensityOf(sid) * humanHoursOf(st);

/** A sector's hours a year in their units. */
export interface SectorHours {
  /** Person-hours of use P [person-hours]. */
  person: number;
  /** Human work-hours H0 and the work-hours AI does, A·H0 [work-hours]. */
  H0: number;
  ai: number;
}
export function sectorHoursOf(st: Pick<SectorState, 'A' | 'W' | 'E0'>, sid: SectorId): SectorHours {
  const H0 = humanHoursOf(st);
  return { person: personHoursOf(st, sid), H0, ai: st.A * H0 };
}

// ───────────── demand for a sector's work (research/16 step 7) and the AI work-hours in it ─────────────

/** Cost reduction passed to prices when AI does a share `share` of a sector's work at a buyer's cost `cost` per
 *  work-hour (research/16 step 7): CR = share·max(0, 1 − cost/wage). */
export const costReduction = (share: number, cost: number, wage: number) => share * Math.max(0, 1 - cost / wage);
/** Expansion of a sector's work demand at a cost reduction CR (research/16 step 7, the Jevons term): 1 + η_s·CR. */
export const demandExpansion = (def: SectorDef, CR: number) => 1 + def.eta * CR;
/** Per provider its part of the target share of the sector's work AI does (term_i, see the header) and their sum A*:
 *  `R` friction; per provider its customer share, `cap` = coverage × cost gate (a share of the work) and `autonomy`;
 *  `adopt` the region's adoption scale (REGION_SCALE). */
export function aiWorkTargets(R: number, share: readonly number[], cap: readonly number[], autonomy: readonly number[], adopt: number): { term: number[]; sum: number } {
  const room = Math.max(0, 1 - R) * adopt;
  const term: number[] = [];
  let sum = 0;
  for (let i = 0; i < share.length; i++) {
    const x = share[i] > 0 ? share[i] * cap[i] * room * autonomy[i] : 0;
    term.push(x);
    sum += x;
  }
  return { term, sum };
}
