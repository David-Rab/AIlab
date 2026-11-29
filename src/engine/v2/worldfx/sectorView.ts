// B3: the World panel's sector view (design/archive/V3-BUILD.md "B3 notes"; design/MARKET-V4.md B2). Output-only readouts of
// what the sector economics (worldfx/sectors.ts, mix.ts, serving.ts, use.ts, revenue.ts) already compute, in their units:
// workers using AI W and their person-hours of use P, the share of the work-hours AI does A and its target A* (each
// provider's attention side P·L vs its capability side), coverage F, cost gate K, friction R and the binding limit, who
// pays, providers' leverage and prices vs the wage, and the sector's work type. No mechanism, no state.
import { ECON, REGIONS, SECTORS, SECTOR_BY_ID, USE_ANCHORS, type UseAnchor } from '../../../data/v2/sectors';
import { SECTOR_WORK } from '../../../data/v2/serving';
import { TOKENS_PER_WORK_HOUR } from '../../../data/v2/workTypes';
import type { DomainId, GameStateV2, RegionId, SectorId, SectorState } from '../types';
import { worldMix, type WorldMix } from './mix';
import { sectorSpendParts } from './revenue';
import { SECTOR_COG, sectorTheta, seatTarget, wagePerHour } from './serving';
import { sectorHoursOf, useIntensityOf, workerTarget } from './use';
import { workBilling, workUse } from './readouts';

/** One provider in one sector and region. */
export interface SectorProviderRead {
  key: string;
  open: boolean;
  /** Customer stock (share of the segment's buyers) and the logit target it moves toward. */
  share: number;
  target: number;
  /** Fit on the sector's work (OOM) and coverage (share the model can do alone). */
  fit: number;
  cover: number;
  /** Price per work-hour ($); the buyer's cost per AI work-hour (price + wage ÷ λ) and its cost gate
   *  σ(ln(wage ÷ cost)/0.7); leverage L (work-hours per person-hour of use, after the gate). */
  price: number;
  buyerCost: number;
  gate: number;
  lev: number;
  /** Its two sides of A* (work-hours a year, before its share): what its users' attention drives (P·L) and what its
   *  models can do where the buyer gains (coverage × gate × (1 − R) × H*); and its AI work-hours a year here. */
  attention: number;
  capability: number;
  aiHours: number;
  /** Seat price per seat-month ($; 0 = sells no seats). */
  seatPrice: number;
}

export interface SectorRead {
  sid: SectorId;
  r: RegionId;
  name: string;
  /** Wage per hour of the sector's work in the region ($): what a work-hour is worth. */
  wage: number;
  /** Share of the sector's work-hours AI does A, its target A*, and the firm-weighted readout 1 − exp(−k·A). */
  A: number;
  Astar: number;
  firms: number;
  /** Workers using AI at work W and their target W*; person-hours of use as a share of the work-hours (W·h), the share
   *  of a user's hours with AI (h), and AI work-hours per person-hour of use (A ÷ use). */
  W: number;
  Wstar: number;
  use: number;
  h: number;
  perUse: number;
  /** Limits: F (share-weighted coverage of the cognitive work, robot-bound PHYS part), K, R, binding. */
  F: number;
  Fcog: number;
  Fphys: number;
  K: number;
  R: number;
  binding: SectorState['binding'];
  /** Hours a year: person-hours of use and of the seat-holders [person-hours]; AI work-hours and the work demand H*
   *  [work-hours], with its expansion factor 1 + η·CR. Seats sold (persons, providers that sell seats); paid-seat share
   *  σ, its target, the going seat price ($/seat-month); spend by stream ($B/yr). */
  hours: { person: number; seated: number; ai: number; demand: number };
  expansion: number;
  seats: number;
  seat: number;
  seatTarget: number;
  seatPrice: number;
  spend: { work: number; seat: number };
  /** Share-weighted price per work-hour and buyer's cost per AI work-hour ($). */
  price: number;
  buyerCost: number;
  /** Work type: cognitive domain weights (renormalised without PHYS), PHYS share, task length (h), verifiability,
   *  horizon domain; median professional θ vs the best offer's fit (OOM); tokens per work-hour and per seat-holder's
   *  person-hour of use. */
  work: { weights: [DomainId, number][]; physW: number; H: number; v: number; horizon: DomainId; theta: number; bestFit: number; tokWork: number; tokSeat: number };
  providers: SectorProviderRead[];
  /** The player's customer stock and target here (0 without a product in this sector). */
  player: { share: number; target: number } | undefined;
  /** Measured US survey anchor for hours of use (US only). */
  anchor?: UseAnchor;
}

export interface RegionWorkRead {
  /** Employment-weighted: person-hours of use (share of work-hours), workers using AI, the share of the work-hours AI
   *  does, AI work-hours per person-hour of use. */
  use: number;
  workers: number;
  ai: number;
  perUse: number;
  /** Paid seats sold, AI work-hours a year and the work demand H*, all sectors. */
  seats: number;
  aiHours: number;
  demand: number;
}

const tok = (t: { input: number; output: number }) => t.input + t.output;

function readSector(s: GameStateV2, mix: WorldMix, r: RegionId, sid: SectorId): SectorRead {
  const def = SECTOR_BY_ID[sid];
  const st = s.world.sectors[r][sid];
  const m = mix.sec[r][sid];
  const wage = wagePerHour(sid, r);
  const room = Math.max(0, 1 - st.R) * m.Hstar;
  const providers: SectorProviderRead[] = [];
  let bestFit = -Infinity;
  let aCog = 0;
  let wsum = 0;
  mix.providers.forEach((p, i) => {
    if (m.fit[i] === -Infinity) return;
    if (m.share[i] > 0) {
      aCog += m.share[i] * m.cover[i];
      wsum += m.share[i];
    }
    if (m.share[i] < 5e-4 && m.target[i] < 5e-4) return;
    if (m.fit[i] > bestFit) bestFit = m.fit[i];
    providers.push({
      key: p.key, open: p.open, share: m.share[i], target: m.target[i], fit: m.fit[i], cover: m.cover[i], price: m.prices[i],
      buyerCost: m.buyerCost[i], gate: m.gate[i], lev: m.lev[i], attention: m.person * m.lev[i], capability: m.cap[i] * room, aiHours: m.work[i],
      seatPrice: m.seatPrices[i],
    });
  });
  providers.sort((a, b) => b.share - a.share || b.target - a.target);
  const Fcog = wsum > 0 ? aCog / wsum : 0;
  const physW = SECTOR_COG[sid].physW;
  const h = sectorHoursOf(st, sid);
  const sp = sectorSpendParts(s, r, sid, mix);
  const pl = providers.find((p) => p.key === 'player');
  const work = SECTOR_WORK[sid];
  return {
    sid, r, name: def.name, wage,
    A: st.A, Astar: st.Astar, firms: 1 - Math.exp(-ECON.firmK * st.A),
    W: st.W, Wstar: workerTarget(def, r, st.F), use: h.H0 > 0 ? h.person / h.H0 : 0, h: useIntensityOf(sid), perUse: h.person > 0 ? h.ai / h.person : 0,
    F: st.F, Fcog, Fphys: physW > 0 ? Math.max(0, (st.F - (1 - physW) * Fcog) / physW) : 0, K: st.K, R: st.R, binding: st.binding,
    hours: { person: h.person, seated: h.seated, ai: h.ai, demand: m.Hstar }, expansion: m.expansion,
    seats: sp.seats, seat: st.seat ?? 0, seatTarget: seatTarget(sid, r, m.seatPrice, st.R), seatPrice: m.seatPrice,
    spend: { work: sp.work, seat: sp.seat },
    price: m.price, buyerCost: m.pCost,
    work: {
      weights: SECTOR_COG[sid].w, physW, H: work.H, v: work.v, horizon: work.horizon, theta: sectorTheta(s.hidden.timeline, sid), bestFit: bestFit === -Infinity ? 0 : bestFit,
      tokWork: tok(TOKENS_PER_WORK_HOUR), tokSeat: tok(work.tokens),
    },
    providers,
    player: pl ? { share: pl.share, target: pl.target } : undefined,
    ...(r === 'US' && USE_ANCHORS[sid] ? { anchor: USE_ANCHORS[sid] } : {}),
  };
}

/** Every sector in every region, with the region totals of use, AI work and who pays (one mix for all). */
export function sectorsView(s: GameStateV2, mix: WorldMix = worldMix(s)): { regions: Record<RegionId, { work: RegionWorkRead; sectors: Record<SectorId, SectorRead> }>; providers: { key: string; open: boolean }[] } {
  const bill = workBilling(s, mix);
  const regions = {} as Record<RegionId, { work: RegionWorkRead; sectors: Record<SectorId, SectorRead> }>;
  for (const r of REGIONS) {
    const u = workUse(s, r);
    const b = bill.regions[r];
    const sectors = {} as Record<SectorId, SectorRead>;
    for (const def of SECTORS) sectors[def.id] = readSector(s, mix, r, def.id);
    regions[r] = { work: { use: u.use, workers: u.workers, ai: u.ai, perUse: u.perUse, seats: b.seats, aiHours: b.ai, demand: b.demand }, sectors };
  }
  return { regions, providers: mix.providers.map((p) => ({ key: p.key, open: p.open })) };
}
