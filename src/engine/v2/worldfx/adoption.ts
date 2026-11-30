// Adoption of AI work in a sector's buyer markets (design/MARKET-V4.md "Demand"): the speed (Bass p, q) and the AI work of
// each market by level, stored as groups ("cohorts") of levels that share one adoption a. Shared by the world tick
// (worldfx/sectors.ts), the market (worldfx/mix.ts reads the groups to split the work) and the previews' year mean
// (productView.ts). Owner: WS5. Pure functions of the state and the market mix.
//
//   level   ℓ (OOM against the sector's median professional) of the skill an hour of the sector's cognitive work needs
//           (worldfx/levels.ts): the logistic density of spread COVER.s; levelMass(lo, hi) the share of the hours in (lo, hi].
//   bands   today's levels of a market cut at every tier's level of every seller on offer (LevelWork): within a band each
//           seller's serving tier (its cheapest-cost tier able to do the band, among the tiers its buyers buy), gate and
//           autonomy are one, so the band's target is one: room × Σ share_i × gate × autonomy over the sellers able to do it
//           (room = (1 − R) × the region's adoption scale, worldfx/use.ts adoptionRoom). The last edge is the market
//           frontier: the best tier on offer from any seller.
//   groups  the stored state (SectorState.cohorts): ranges of levels with one adoption a, the share of those levels' work AI
//           does. Each day the groups are cut at today's bands (a piece keeps its group's a), each piece's a moves toward its
//           band's target by adoptStep (Bass at the market's p and q, decay above it), and adjacent pieces whose a are within
//           COHORT_TOL of each other merge (mass-weighted). Levels above the stored groups are not adopted (a = 0): when the
//           frontier rises the new levels start at 0 and grow at the adoption speed; when it falls the levels above it have
//           no seller and target 0, and decay (their work counts in A, as jobs adjust at the disadoption rate, but no seller
//           does it: worldfx/mix.ts MarketMix.stranded). So a new model that only reaches harder work never moves the market's AI work
//           on the levels it already does (the paper test C:/tmp/ladder/paper.mjs, rule "perLvl").
//   phys    the robot-bound physical part of the work (the sector's PHYS weight) is one more stock, toward room × the PHYS
//           gate × Σ share_i × gate_i × autonomy_i (no levels: robots bound it).
//   A_g     a market's AI share of its work-hours = (1 − w_PHYS) × Σ_groups a × levelMass + w_PHYS × phys (cohortShare);
//           the sector's A = Σ w_g × A_g (what jobs, the automation share, GDP, control and the readouts read).
import { ADOPTION, ECON, REGIONS, REGION_SCALE, SECTORS, type SectorDef } from '../../../data/v2/sectors';
import type { BuyerGroupId, Cohorts, GameStateV2, RegionId, SectorState } from '../types';
import { BUYER_GROUP_IDS } from '../../../data/v2/market';
import type { MarketMix, WorldMix } from './mix';
import { worldTechEffects } from './techEffects';
import { clamp01 } from './util';
import { levelMass } from './levels';
import { adoptionRoom } from './use';

/** Hourly wage of a sector's work in a region ($). */
export const wageOf = (def: SectorDef, r: RegionId) => def.wage * REGION_SCALE[r].wage * ECON.W0;

/** CAL3-A: Mansfield (1961; restated in Mansfield 1965, NBER c7056, eq. 13–14): the imitation rate is linear in the
 *  innovation's relative profitability π (required payout period ÷ the innovation's payout period), φ = Z + a·π. Here
 *  π = π_ref·v/v0, v the buyer's net saving per AI work-hour (the same 1 − P_cost/(Wage·W0) as costReduction), v0
 *  its first-tick value; the sector intercept Z is the fitted q (CAL2-X) at the reference, so Δq = a·π_ref·(v/v0 − 1)
 *  (per year, added to the fitted q, not scaled by bassFit). */
export function mansfieldDq(v: number, v0: number): number {
  return ECON.mansfieldA * ECON.mansfieldPiRef * (v / Math.max(1e-6, v0) - 1);
}

/** One sector's adoption speed in a region (the Bass p and q of a market's AI work and of the workers W) and the buyer's
 *  net saving v per AI work-hour, on the buyers `m` (a buyer market, or the sector's: their AGENCY level and cost per AI
 *  work-hour; shared by the tick and the previews' year mean). */
export function bassOf(eff: ReturnType<typeof worldTechEffects>, def: SectorDef, r: RegionId, st: SectorState, m: Pick<MarketMix, 'qAgency' | 'pCost'>): { p: number; q: number; v: number } {
  // CAL2-X: R16's p, q × ECON.bassFit.
  const p = def.p * ECON.bassFit;
  // RD-P04a: v2's +0.15 per AGENCY level above 8 (mix.ts qAgency).
  let q = def.q * ECON.bassFit * m.qAgency;
  if (def.id === 'SCI') q *= 1 + eff.sciQ;
  // CAL3-A: Mansfield's imitation rate rises with the profitability of adopting (net saving per AI work-hour).
  const v = 1 - m.pCost / wageOf(def, r);
  const v0 = st.v0 ?? (v > 0.05 ? v : undefined);
  if (v0 !== undefined) q = Math.max(0, q + mansfieldDq(v, v0));
  return { p, q, v };
}

/** One day (dt years) of an adoption stock a toward its target a*: Bass diffusion up, slow disadoption down. */
export const adoptStep = (A: number, Astar: number, p: number, q: number, dt: number) =>
  clamp01(A < Astar ? A + (p + (q * A) / Math.max(1e-6, Astar)) * (Astar - A) * dt * ADOPTION.diffMult * ECON.aiWorkSpeed : A - 0.5 * (A - Astar) * dt);

// ───────────────────────────── a market's work by level ─────────────────────────────

/** One seller able to do a band: provider index i, the tier k that serves the band, and its buyers' part of the band's
 *  target before room: share_i × the tier's cost gate × its autonomy. */
export interface SellerPart { i: number; k: number; part: number }

/** A market's levels today (see the header, "bands"). */
export interface LevelWork {
  /** Upper edges of the bands (OOM, strictly ascending): band b holds the levels (top[b − 1], top[b]], the first from −∞.
   *  The last edge is the market frontier. */
  top: number[];
  /** Per band the sellers able to do it, and the sum of their parts (the band's target is room × it). */
  who: SellerPart[][];
  cover: number[];
  /** The physical work's target before room (Σ share_i × gate_i × autonomy_i × the PHYS gate). */
  phys: number;
}

/** Adjacent pieces of a market's levels merge into one group when both their adoptions and their targets differ by at most
 *  this share of the larger [D]: bands whose targets differ by less settle as one group (US day 400: median 9 groups a
 *  market, about 1% of the work on a level a little above or below its own target), and a group whose bands' targets stay
 *  that close moves as one, toward their mass-weighted mean (no drift from merging). */
export const COHORT_TOL = 0.05;

/** A piece of a market's levels (lo, hi] on which both the stored groups and today's bands are one: its stored group `g`
 *  and that group's a (−1 and 0 above the stored groups), today's band (−1 above the frontier), its target share at today's
 *  room and its level mass. */
export interface Piece { lo: number; hi: number; g: number; a: number; band: number; target: number; mass: number }

/** Within `tol` of each other (relative to the larger; two zeros are). */
const near = (x: number, y: number, tol: number) => Math.abs(x - y) <= tol * Math.max(x, y);

/** The stored groups cut at today's bands at room `room`, from the lowest level up to the higher of the stored top and the
 *  frontier. A piece's target is room × its band's cover (0 above the frontier: no seller can do it). */
export function cohortPieces(co: Cohorts | undefined, lv: Pick<LevelWork, 'top' | 'cover'>, room: number): Piece[] {
  const ct = co?.top ?? [];
  const ca = co?.a ?? [];
  const end = Math.max(ct.at(-1) ?? -Infinity, lv.top.at(-1) ?? -Infinity);
  const out: Piece[] = [];
  let i = 0;
  let j = 0;
  for (let lo = -Infinity; lo < end; ) {
    const ci = ct[i] ?? Infinity;
    const lj = lv.top[j] ?? Infinity;
    const hi = Math.min(ci, lj);
    const g = i < ct.length ? i : -1;
    const band = j < lv.top.length ? j : -1;
    out.push({ lo, hi, g, a: g >= 0 ? ca[g] : 0, band, target: band >= 0 ? room * lv.cover[band] : 0, mass: levelMass(lo, hi) });
    if (ci === hi) i++;
    if (lj === hi) j++;
    lo = hi;
  }
  return out;
}

/** Each run of pieces of one stored group whose targets are within COHORT_TOL of each other moves as one, toward their
 *  mass-weighted mean target: `move(a, target)` its new adoption; every other piece on its own. Returns the pieces' new a. */
function moveRuns(ps: readonly Piece[], move: (a: number, target: number) => number): number[] {
  const out: number[] = [];
  for (let n = 0; n < ps.length; ) {
    let e = n + 1;
    let lo = ps[n].target;
    let hi = lo;
    while (ps[n].g >= 0 && e < ps.length && ps[e].g === ps[n].g && near(Math.min(lo, ps[e].target), Math.max(hi, ps[e].target), COHORT_TOL)) {
      lo = Math.min(lo, ps[e].target);
      hi = Math.max(hi, ps[e].target);
      e++;
    }
    let m = 0;
    let mt = 0;
    for (let k = n; k < e; k++) {
      m += ps[k].mass;
      mt += ps[k].mass * ps[k].target;
    }
    const a = move(ps[n].a, m > 0 ? mt / m : ps[n].target);
    for (; n < e; n++) out.push(a);
  }
  return out;
}

/** Pieces with new adoptions `a` back into groups: adjacent ones whose adoptions and targets are within `tol` merged
 *  (mass-weighted), the levels above the last adopted piece dropped (above the top nothing is adopted). */
function grouped(ps: readonly Piece[], a: readonly number[], phys: number, tol: number): Cohorts {
  const top: number[] = [];
  const out: number[] = [];
  const mass: number[] = [];
  const tLo: number[] = [];
  const tHi: number[] = [];
  for (let n = 0; n < ps.length; n++) {
    const { mass: m, target: t } = ps[n];
    const l = out.length - 1;
    if (l >= 0 && near(a[n], out[l], tol) && near(Math.min(tLo[l], t), Math.max(tHi[l], t), tol)) {
      const z = mass[l] + m;
      if (z > 0) out[l] = (out[l] * mass[l] + a[n] * m) / z;
      mass[l] = z;
      top[l] = ps[n].hi;
      tLo[l] = Math.min(tLo[l], t);
      tHi[l] = Math.max(tHi[l], t);
    } else {
      top.push(ps[n].hi);
      out.push(a[n]);
      mass.push(m);
      tLo.push(t);
      tHi.push(t);
    }
  }
  while (out.length && !(out[out.length - 1] > 0)) {
    out.pop();
    top.pop();
  }
  return { top, a: out, phys };
}

/** One day (dt years) of a market's groups toward today's targets at room `room` and Bass speed p, q (the tick). */
export function stepCohorts(co: Cohorts | undefined, lv: LevelWork, room: number, p: number, q: number, dt: number): Cohorts {
  const ps = cohortPieces(co, lv, room);
  const a = moveRuns(ps, (x, star) => adoptStep(x, star, p, q, dt));
  return grouped(ps, a, adoptStep(co?.phys ?? 0, room * lv.phys, p, q, dt), COHORT_TOL);
}

/** A market's groups at today's targets (the start state; constructed settled states). */
export function cohortsAtTarget(lv: LevelWork, room: number): Cohorts {
  const ps = cohortPieces(undefined, lv, room);
  return grouped(ps, ps.map((x) => x.target), room * lv.phys, COHORT_TOL);
}

/** A market's groups with every adoption at its mean over the next `days` if today's targets and speed held: the tick's
 *  own daily step (stepCohorts) iterated, its groups' adoption averaged on today's pieces (every later group edge is one of
 *  theirs: with the bands held, groups only merge). */
export function meanCohorts(co: Cohorts | undefined, lv: LevelWork, room: number, p: number, q: number, days: number): Cohorts {
  const ps = cohortPieces(co, lv, room);
  const sum = ps.map(() => 0);
  let phys = 0;
  let c = co;
  for (let d = 0; d < days; d++) {
    const ct = c?.top ?? [];
    const ca = c?.a ?? [];
    let j = 0;
    ps.forEach((x, n) => {
      while (j < ct.length && ct[j] < x.hi) j++;
      if (j < ct.length) sum[n] += ca[j];
    });
    phys += c?.phys ?? 0;
    c = stepCohorts(c, lv, room, p, q, 1 / 365);
  }
  return grouped(ps, sum.map((x) => x / days), phys / days, 0);
}

/** A market's target share of its work AI does at room `room`: (1 − w_PHYS) × Σ bands' mass × room × cover + w_PHYS ×
 *  room × phys (A*). */
export function targetShare(lv: LevelWork, room: number, physW: number): number {
  let cog = 0;
  let lo = -Infinity;
  lv.top.forEach((hi, b) => {
    cog += levelMass(lo, hi) * lv.cover[b];
    lo = hi;
  });
  return room * ((1 - physW) * cog + physW * lv.phys);
}

/** A market's AI share of its work-hours: (1 − w_PHYS) × Σ a × level mass + w_PHYS × phys. */
export function cohortShare(co: Cohorts | undefined, physW: number): number {
  if (!co) return 0;
  let cog = 0;
  let lo = -Infinity;
  for (let j = 0; j < co.top.length; j++) {
    cog += co.a[j] * levelMass(lo, co.top[j]);
    lo = co.top[j];
  }
  return (1 - physW) * cog + physW * co.phys;
}

/** A market's groups with every adoption × k (capped at 1): constructed states (checks and estimates). */
export const scaledCohorts = (co: Cohorts, k: number): Cohorts => ({ top: co.top.slice(), a: co.a.map((x) => Math.min(1, x * k)), phys: Math.min(1, co.phys * k) });

/** A sector's AI share A from its markets' groups: Σ w_g × A_g, `w` the markets' weights. */
export function sectorShareOf(def: SectorDef, cohorts: SectorState['cohorts'], w: Partial<Record<BuyerGroupId, number>>): number {
  const physW = def.tasks.PHYS ?? 0;
  let A = 0;
  for (const g of BUYER_GROUP_IDS) A += (w[g] ?? 0) * cohortShare(cohorts[g], physW);
  return A;
}

/** The sectors with each buyer market's groups replaced by their mean over the next `years` if the targets and speed held
 *  at what the market `mix` says today, and A their sum (MARKET-V4 V11, rule 7: a preview's AI work-hours move with
 *  adoption, not only with who sells). The tick's own daily step, iterated; the state is not changed. */
export function sectorsAtMeanAdoption(s: GameStateV2, mix: WorldMix, years: number): GameStateV2['world']['sectors'] {
  const days = Math.round(years * 365);
  if (days <= 0) return s.world.sectors;
  const eff = worldTechEffects(s);
  const out = {} as GameStateV2['world']['sectors'];
  for (const r of REGIONS) {
    out[r] = {} as GameStateV2['world']['sectors'][RegionId];
    for (const def of SECTORS) {
      const st = s.world.sectors[r][def.id];
      const m = mix.sec[r][def.id];
      const room = adoptionRoom(st.R, REGION_SCALE[r].adopt);
      const cohorts: SectorState['cohorts'] = {};
      const w: Partial<Record<BuyerGroupId, number>> = {};
      for (const g of BUYER_GROUP_IDS) {
        const x = m.mk[g];
        if (!x) continue;
        const { p, q } = bassOf(eff, def, r, st, x);
        cohorts[g] = meanCohorts(st.cohorts[g], x.lv, room, p, q, days);
        w[g] = x.w;
      }
      out[r][def.id] = { ...st, cohorts, A: sectorShareOf(def, cohorts, w) };
    }
  }
  return out;
}
