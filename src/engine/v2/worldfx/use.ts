// AI use and AI work in a sector, in two units that never mix (design/MARKET-V4.md V1, V5 "Demand"): person-hours of use
// (a person's time using AI at work) and work-hours (labour-equivalent output). Owner: WS5. Pure functions of the sector
// state and data (no imports from other worldfx modules, so sectors, mix, serving and revenue can all use them).
//
//   P       = W·h·E0·2000                person-hours of use a year: the workers who use AI at work (W, a Bass stock toward
//                                         W* = W_b + (1 − W_b)·F) × the share of their hours they use it (h)
//   W_b     = useW·√r̂_s·(region scale),  h = useH·√r̂_s   r̂_s the sector's relative use (employment-normalised)
//   H0      = E0·2000                    the sector's human work-hours a year;  H* = H0·(1 + η·CR̄), CR̄ = 1 − c̄/wage
//                                         (research/16 step 7 with AI doing the work at the buyers' cost c̄ per work-hour)
//   term_i  = share_i·min(P·L_i, a_i·K_i·(1 − R)·H*)   provider i's AI work-hours a year at its target: what its users'
//                                         attention drives (L_i work-hours AI adds per person-hour, worldfx/mix.ts) or what its
//                                         models can do where the buyer gains (coverage a_i × cost gate K_i), whichever is less
//   A*      = Σ term_i ÷ H0              the target share of the sector's work AI does; A, a Bass stock, moves toward it
//                                         (sectors.ts); AI work-hours A·H0, split between providers in proportion to term_i
// AI work ≤ H* by construction (a_i·K_i·(1 − R) ≤ 1), and its spend ≤ H*·wage (every price per work-hour ≤ the wage).
// Seats (A2c, until B3 removes them): σ·W·E persons hold a paid seat; their person-hours of use are σ·P.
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

/** A sector's hours a year in their units, and the seats (persons). */
export interface SectorHours {
  /** Person-hours of use P, and those of the workers with a paid seat (σ·P) [person-hours]. */
  person: number;
  seated: number;
  /** Paid seats (persons, all providers incl. in-house open models): σ·W·E. */
  seats: number;
  /** Human work-hours H0 and the work-hours AI does, A·H0 [work-hours]. */
  H0: number;
  ai: number;
}
export function sectorHoursOf(st: Pick<SectorState, 'A' | 'W' | 'seat' | 'E' | 'E0'>, sid: SectorId): SectorHours {
  const person = personHoursOf(st, sid);
  const sigma = Math.max(0, Math.min(1, st.seat ?? 0));
  const H0 = humanHoursOf(st);
  return { person, seated: sigma * person, seats: sigma * st.W * st.E, H0, ai: st.A * H0 };
}
/** Person-hours of use a month of one seat-holder in a sector (h of a 2,000-hour year) [person-hours]. */
export const seatHoursPerMonth = (sid: SectorId) => (useIntensityOf(sid) * FTE_HOURS_PER_YEAR) / 12;

// ───────────── demand for a sector's work (research/16 step 7) and the AI work-hours in it ─────────────

/** Cost reduction passed to prices when AI does a share `share` of a sector's work at a buyer's cost `cost` per
 *  work-hour (research/16 step 7): CR = share·max(0, 1 − cost/wage). */
export const costReduction = (share: number, cost: number, wage: number) => share * Math.max(0, 1 - cost / wage);
/** Expansion of a sector's work demand at a cost reduction CR (research/16 step 7, the Jevons term): 1 + η_s·CR. */
export const demandExpansion = (def: SectorDef, CR: number) => 1 + def.eta * CR;
/** The sector's work demand H* [work-hours a year]: its human work-hours H0 expanded by the demand AI at the buyers'
 *  cost c̄ per work-hour would create, X = 1 + η·(1 − c̄/wage) ≤ 1 + η. */
export function workDemandOf(def: SectorDef, H0: number, wage: number, cBar: number): { hours: number; expansion: number } {
  const expansion = demandExpansion(def, costReduction(1, cBar, wage));
  return { hours: H0 * expansion, expansion };
}

/** Per provider its AI work-hours a year at the target (term_i, see the header), their sum (A*·H0) and the part of it
 *  where attention binds (P·L_i below the capability side). `P` person-hours a year, `Hstar` the work demand, `R`
 *  friction; per provider its customer share, leverage L (work-hours AI adds per person-hour) and `cap` = coverage × cost gate
 *  (a share of the work). */
export function aiWorkTerms(P: number, Hstar: number, R: number, share: readonly number[], lev: readonly number[], cap: readonly number[]): { term: number[]; sum: number; attention: number } {
  const room = Math.max(0, 1 - R) * Hstar;
  const term: number[] = [];
  let sum = 0;
  let attention = 0;
  for (let i = 0; i < share.length; i++) {
    const a = P * lev[i];
    const c = cap[i] * room;
    const x = share[i] > 0 ? share[i] * Math.min(a, c) : 0;
    term.push(x);
    sum += x;
    if (a < c) attention += x;
  }
  return { term, sum, attention };
}
