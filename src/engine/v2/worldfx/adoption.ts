// Adoption of AI work in a sector: the speed (Bass p, q) and the daily step of the AI work share A toward its target A*
// (design/MARKET-V4.md V5), shared by the world tick (worldfx/sectors.ts) and the previews' year mean (productView.ts).
// Owner: WS5. Pure functions of the state and the market mix.
import { ADOPTION, ECON, REGIONS, REGION_SCALE, SECTORS, type SectorDef } from '../../../data/v2/sectors';
import type { GameStateV2, RegionId, SectorState } from '../types';
import { BUYER_GROUP_IDS } from '../../../data/v2/market';
import type { MarketMix, WorldMix } from './mix';
import { worldTechEffects } from './techEffects';
import { clamp01 } from './util';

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

/** One day (dt years) of the AI work stock A toward its target A*: Bass diffusion up, slow disadoption down. */
export const adoptStep = (A: number, Astar: number, p: number, q: number, dt: number) =>
  clamp01(A < Astar ? A + (p + (q * A) / Math.max(1e-6, Astar)) * (Astar - A) * dt * ADOPTION.diffMult * ECON.aiWorkSpeed : A - 0.5 * (A - Astar) * dt);

/** The sectors with the AI work share of each buyer market (Am) replaced by its mean over the next `years` if its target A*
 *  and speed held at what the market `mix` says today, and A their sum (MARKET-V4 V11, rule 7: a preview's AI work-hours
 *  move with adoption, not only with who sells). The tick's own daily step, iterated; the state is not changed. */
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
      const Am: SectorState['Am'] = {};
      let A = 0;
      for (const g of BUYER_GROUP_IDS) {
        const x = m.mk[g];
        if (!x) continue;
        const { p, q } = bassOf(eff, def, r, st, x);
        let a = st.Am[g] ?? st.A;
        let sum = 0;
        for (let i = 0; i < days; i++) {
          sum += a;
          a = adoptStep(a, x.Astar, p, q, 1 / 365);
        }
        Am[g] = sum / days;
        A += x.w * Am[g]!;
      }
      out[r][def.id] = { ...st, Am, A };
    }
  }
  return out;
}
