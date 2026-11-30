// Revenue per product: demand in AI work-hours (sectors) and subscribers (consumer) × the product's price, against its
// serving capacity (V2-SPEC §3.11.3; model v3 V4.2: design/MODEL-V3.md §7.3, design/archive/V3-BUILD.md "V4 notes";
// design/MARKET-V4.md B2). Owner: WS5.
//
//   work_s,r,i  = provider i's AI work-hours a year in a sector × region (worldfx/mix.ts SectorMix.work: A·E0·2000 split
//                 by each provider's part of A*, worldfx/use.ts aiWorkTargets), billed per work-hour at its list price
//                 (MARKET-V4 B4: the going rate within the floor and the value of an hour at the tier's level, × the
//                 stance; worldfx/mix.ts playerLines)
//   business is billed per work-hour only (no seats, MARKET-V4 V7)
//   player      = its work-hours here (SectorMix.work) × each product's part (RD-P03: the buyers' choice among the
//                 player's products, each its own offer in the buyers' choice, mix playerProdW: a product sells only in
//                 its own market, small firms API, large firms Enterprise, vetted buyers Vetted; a product's tools act in
//                 its offer, RD-P07)
//   demand $    = Σ work-hours × price;  need H100e = Σ work-hours × H100e-hours per work-hour ÷ 8766 (+ monitor)
//   consumer    = users (online adults × reach R_r × user share, both stocks) × paid share P (a stock, A2b) = subscribers;
//                 revenue line = subscribers × price per month × 12 (A6b: the market's flat plan price, the willingness to
//                 pay on Standard, not cost-plus), independent of work
//                 hours; free users (users − subscribers) run on its free tier (A7 / RD-P01a: the real model in its free-tier slot,
//                 default the lineup's cheapest; worldfx/serving.ts chatFreeTier), pay nothing and are
//                 served last; need from usage per user-day (paid 30k/8k, free 7.5k/1.5k tokens)
//   revenue     = demand $ × min(1, served ÷ need)   (consumer: paying users are served first)
// MK-7 rationing (design/archive/MARKET.md M7, research/MARKET-sources.md §4): a product short of serving compute keeps its list
// price and serves the work-hours its compute allows (paying users before free ones); every buyer of it is served the
// same fraction (proportional rationing [D]). The turned-away work-hours re-run their market's choice without it
// (worldfx/mix.ts rerunChoice): they go to their next-best offer among those on sale in that market, or to no AI (they
// do the work by hand, MARKET-V4 B4). One pass over the capped products in serving order
// (most revenue per H100e first): a receiving player product takes work-hours only into its spare serving compute, the
// excess goes to the cell's other destinations with room, else no AI (not re-run). MK-8: a closed rival (and DeepCent)
// takes work-hours into its room only, its serving capacity less its own buyers' serving (sellerCaps); one with no room is
// left out of the re-run; open weights take every hour (many hosts). Spilled work-hours are billed at the receiver's price
// per work-hour (a rival's SectorMix.prices, a player product's own lineup price). Chat: free users are rate-limited (no spillover, no share
// loss); turned-away subscribers go to the other apps with room by their user shares (the logit's IIA), up to that room. Customers stay with the lab (M4): its stock
// moves toward the target on served work-hours, min(choice target, stock × (served + spare) ÷ asked), the released share
// to the sellers that took its buyers (no AI is not a stock: normalisation spreads it).
// Serving split (R6): with the Auto policy (default) each product needs its H100e; the pool serves the products earning
// most per H100e first and records what it cuts; spare pool is spread over the products in proportion to need. With Auto
// off the products keep the shares set by hand (scaled if > 100%). Capacity-bound products ration (MK-7, above);
// demand-bound ones report quality or price.
// C7c distribution (finance/distribution.ts): while a hyperscaler deal runs, an API or enterprise product's customers are
// ×(1 + X): its need segments again × X (the partner's cloud customers), served after its own and ranked in the split at
// what they earn the lab after the partner's fee; their served revenue is the product's revenue with X less without it,
// in the same pass. They stay out of rationing and the customer stocks (MK-7: ration reads the product's own need).
// Gov and trusted contract lump sums arrive through events/actions (WS4), not here.
import { productSafeguardOverhead, productUsageMult } from '../safety/safeguards';
import { REGIONS, SECTORS } from '../../../data/v2/sectors';
import { CHAT_BETA, CONSUMER_MKT } from '../../../data/v2/serving';
import { CHIP_HOURS_PER_YEAR } from '../../../data/v2/workTypes';
import type { Channel, Deployment, EngineSystem, GameStateV2, LabId, Money, RegionId, SectorId, SystemCtx } from '../types';
import { BUYER_GROUP_IDS, SECTOR_CHANNELS, advanceCustomers, paidDeployments, rerunChoice, worldMix, type BuyerGroupId, type SectorMix, type ServedTargets, type WorldMix } from './mix';
import type { Choice } from './choice';
import { monitorOverhead } from '../models/products';
import { CHINA_ID, versionById } from '../models/labs';
import { shareRefAt } from '../departments/split';
import { decimalYear } from '../core/time';
import { bookCash } from '../finance/ledger';
import { revenueToParent } from '../finance/parent';
import { distributes, distributionFee, distributionReach } from '../finance/distribution';
import { flopPerToken } from '../departments/workfit';
import {
  blendTiers, chatFreeTier, freeUserDay, lineupVersions, fxOn, monthCost, offerOf, planCost, productFx, stanceFactor, productLineup, productOffer, productUses, serveDollarsPerHour,
  settingsDG, subscriberDay, tokEff, wagePerHour, type Offer,
} from './serving';
import { decodeUtilNow } from '../models/stacks';
import { kycDemandFactor } from '../models/deployments';
import { levelValueG } from '../../../data/v2/market';
import { levelOfCover } from './levels';

// RD-P03 (DD-02): the player's sector work-hours split between its products by the buyers' choice (each product its own
// seller in its own market, worldfx/mix.ts playerProdW), not by channel weights. Trusted access's ×3 price is in its offer
// (RD-B11 B16).

export interface DeploymentRevenue {
  id: string;
  channel: Channel;
  demand: Money;
  capacity: Money;
  revenue: Money;
  bound: NonNullable<Deployment['demandBound']>;
  servingH100e: number;
  /** Revenue per serving H100e-year at its demand ($, incl. the monitor overhead). */
  rpH: number;
  /** Serving H100e the demand needs (incl. monitor), and what the split cut from it (Auto: lowest $/H100e first). */
  needH100e: number;
  cutH100e: number;
  /** AI work-hours a year it is asked for (sector products) and the work-hours its served compute can do;
   *  demand-weighted cost and price per work-hour ($) and the share of its demand $ sold at the value cap (the value of
   *  an hour at the tier's level). */
  hours: number;
  capHours: number;
  costPerHour: number;
  pricePerHour: number;
  valueCapped: number;
  /** Consumer: weekly users and paying subscribers it serves (its customer stock × the paid-share stock), cost and price
   *  per subscriber-month; the paid share's target (A2b); serving need (H100e, incl. monitor) of paying and free users,
   *  and how much of the free users' need the split cut (free users are served last). */
  users?: number;
  subs?: number;
  subCost?: number;
  subPrice?: number;
  /** Chat: the share of its subscribers and of its free users at their usage limit (MARKET-V4 V10; 0 for a sector product). */
  atLimit: number;
  freeAtLimit: number;
  paidTarget?: number;
  needPaid?: number;
  needFree?: number;
  cutFree?: number;
  /** TIERS (sector products): per tier of its lineup (worldfx/serving.ts productLineup order) the work-hours a year and
   *  their demand ($B/yr) before the serving cut. */
  tiers?: { hours: number; dem: Money }[];
  /** RD-P10: output tokens a day each of its models serves (Deployment.servedBy). */
  servedBy: Record<string, number>;
  /** MK-7 (M7): the buyers it turned away (short of serving compute) and where they went; the work-hours it took from
   *  the player's capacity-short products into its spare compute (in revenue). */
  turnedAway: TurnedAway;
  spillIn: { hours: number; dollars: Money };
  /** C7c: what its partner distribution adds (in demand, revenue, needH100e and servingH100e): demand and served revenue
   *  ($B/yr), serving need and what it got (H100e incl. monitor). */
  partner?: { demand: Money; revenue: Money; needH100e: number; servedH100e: number };
}

/** MK-7: buyers turned away: AI work-hours a year (sector products) and Chat subscribers, their revenue at the product's
 *  list price ($B/yr); `to` by destination (a player product id, a rival's provider key, 'none' = no
 *  AI): the work-hours or subscribers and what the receiving seller earns on them ($B/yr at its own price; 0 for no AI). */
export interface TurnedAway {
  hours: number;
  subs: number;
  dollars: Money;
  to: Record<string, { hours: number; subs: number; dollars: Money }>;
}
const noneAway = (): TurnedAway => ({ hours: 0, subs: 0, dollars: 0, to: {} });
function addAway(t: TurnedAway, key: string, hours: number, subs: number, dollars: Money) {
  const x = (t.to[key] ??= { hours: 0, subs: 0, dollars: 0 });
  x.hours += hours;
  x.subs += subs;
  x.dollars += dollars;
}

export interface RevenueReadout {
  deps: DeploymentRevenue[];
  total: Money;
  demand: Money;
  capacity: Money;
  /** Total AI spend by sector buyers and consumers ($B/yr), by region. */
  marketSpend: Record<RegionId, Money>;
  consumerSpend: Record<RegionId, Money>;
  /** MK-7: buyers turned away by all the player's products; what other sellers earn on them (provider key → $B/yr);
   *  the customer-stock targets on served work-hours where they differ from the choice's. */
  turnedAway: TurnedAway;
  spillRev: Record<string, Money>;
  /** B6: the same for the closed rivals and China (provider key): the buyers their serving compute could not serve, where
   *  they went, and the revenue (at their own price, $B/yr) they lost. */
  rivalAway: Record<string, TurnedAway>;
  cutRev: Record<string, Money>;
  served: ServedTargets;
  /** C7c: revenue sold through partner distribution ($B/yr, in total): total with the extra reach less total without. */
  partnerRevenue: Money;
}

/** H100e-hours per work-hour of provider j's customers in one sector mix: its tier mix there (the mix's tier weights and
 *  offers; none: its own model). */
function providerHph(m: WorldMix['sec'][RegionId][SectorId], j: number): number {
  const tw = m.tiers.weight[j] ?? [];
  const to = m.tiers.offers[j] ?? [];
  let hph = 0;
  let ws = 0;
  for (let k = 0; k < tw.length; k++) {
    const o = to[k];
    if (!o || !(tw[k] > 0)) continue;
    hph += tw[k] * o.hph;
    ws += tw[k];
  }
  return ws > 0 ? hph / ws : (to[0]?.hph ?? 0);
}

/** MK-8 (design/archive/MARKET.md M11), B6: a non-player seller's serving capacity, the serving its own buyers take, what it can
 *  still take from buyers turned away by others, and the share of its paying buyers it can serve (H100e). A lab (rival or
 *  China):
 *    capacity = its online compute × the reference serving share (departments/split.ts shareRefAt: it serves as the
 *               reference lab does [D]);
 *    own      = Σ over sectors × regions of its AI work-hours × hph ÷ CHIP_HOURS_PER_YEAR, hph its tier mix there
 *               (providerHph: its served model's FLOP per token and decode utilisation, as its offers price cost), plus
 *               its chat users (users × its user share: subscribers on its model, free users on its cheapest tier, the
 *               player's usage per user-day);
 *    room     = max(0, capacity − own);
 *    served   = min(1, capacity ÷ its paying buyers' serving): free chat users are served last, so a lab that serves its
 *               paying buyers has nothing left for them; the rest of its paying buyers are turned away (ration, revenue.ts).
 *  An open-weight lab's business hours are served by many hosts (no limit: room and `frSec` Infinity and 1), its own chat app
 *  by its own compute. The player's open release: many hosts, no limit. */
export interface SellerCap { cap: number; own: number; ownSec: number; ownChat: number; room: number; chatRoom: number; frSec: number; frChat: number; over: number }
export function sellerCaps(s: GameStateV2, mix: WorldMix): Map<string, SellerCap> {
  const out = new Map<string, SellerCap>();
  const serveShare = shareRefAt(decimalYear(s)).serving;
  mix.providers.forEach((q, j) => {
    if (q.key === 'player') return;
    const lab = q.key === CHINA_ID ? s.china.lab : s.rivals.find((r) => r.core.id === q.key);
    if (!lab) {
      out.set(q.key, { cap: Infinity, own: 0, ownSec: 0, ownChat: 0, room: Infinity, chatRoom: Infinity, frSec: 1, frChat: 1, over: 0 });
      return;
    }
    let sec = 0;
    if (!q.open) for (const r of REGIONS) {
      for (const def of SECTORS) {
        const m = mix.sec[r][def.id];
        if (m.share[j]) sec += (m.work[j] * providerHph(m, j)) / CHIP_HOURS_PER_YEAR;
      }
    }
    let subs = 0;
    let chat = 0;
    for (const r of REGIONS) {
      const cm = mix.consumer[r];
      const u = consumerUsers(s, r) * (cm.share[j] ?? 0);
      if (!(u > 0)) continue;
      const n = u * (cm.paid[j] ?? 0);
      subs += (n * cm.servedSub[j]) / 24; // MARKET-V4 V10: served use, under the allowances
      chat += (n * cm.servedSub[j] + (u - n) * cm.servedFree[j]) / 24;
    }
    const cap = Math.max(0, lab.core.computeOnline * serveShare);
    const own = sec + chat;
    const paid = sec + subs;
    const fr = paid > cap ? cap / paid : 1;
    out.set(q.key, {
      cap, own, ownSec: sec, ownChat: chat, room: q.open ? Infinity : Math.max(0, cap - own), chatRoom: Math.max(0, cap - own),
      frSec: q.open ? 1 : fr, frChat: fr, over: Math.max(0, own - cap),
    });
  });
  return out;
}
/** AI spend of one sector in one region ($B/yr, all providers: their AI work-hours × their price per work-hour) and the AI
 *  work-hours a year. */
export function sectorSpendParts(mix: WorldMix, r: RegionId, sid: SectorId): { spend: Money; workHours: number } {
  const m = mix.sec[r][sid];
  let wk = 0;
  let wkH = 0;
  for (let i = 0; i < m.share.length; i++) {
    wkH += m.work[i];
    wk += m.work[i] * m.prices[i];
  }
  return { spend: wk / 1e9, workHours: wkH };
}
/** AI spend of one sector in one region ($B/yr, sectorSpendParts). */
export const sectorSpend = (mix: WorldMix, r: RegionId, sid: SectorId): Money => sectorSpendParts(mix, r, sid).spend;
/** Consumer users of a region (weekly: online adults × reach, A2b: the reach stock of that region). */
export const consumerUsers = (s: GameStateV2, r: RegionId) => CONSUMER_MKT.adults[r] * (s.world.fx.reach?.[r] ?? 0);
/** Consumer subscribers of a region, all providers: users × each provider's user share × its paid share. */
export function regionSubscribers(s: GameStateV2, mix: WorldMix, r: RegionId): number {
  const cm = mix.consumer[r];
  let p = 0;
  for (let i = 0; i < cm.share.length; i++) p += cm.share[i] * cm.paid[i];
  return consumerUsers(s, r) * p;
}
/** Consumer spend by region ($B/yr): subscribers × each provider's price per month × 12. */
export function consumerSpend(s: GameStateV2, mix: WorldMix, r: RegionId): Money {
  const cm = mix.consumer[r];
  let p = 0;
  for (let i = 0; i < cm.share.length; i++) p += cm.share[i] * cm.paid[i] * cm.prices[i];
  return (consumerUsers(s, r) * p * 12) / 1e9;
}

/** Serving H100e of the moonshot projects (taken out of the serving pool first). */
export function moonshotH100e(s: GameStateV2): number {
  let share = 0;
  const techs = s.world.techs;
  for (const k in techs) share += techs[k as keyof typeof techs].playerProject?.computeShare ?? 0; // P4: Object.values order, no array
  return s.player.computeOnline * share;
}

/** Serving pool for products (H100e): the serving share of online compute minus moonshot projects. */
export function servingPool(s: GameStateV2): number {
  return Math.max(0, s.player.computeOnline * s.player.split.serving - moonshotH100e(s));
}

/** Idle serving compute (H100e; J2 PR1, RD-A05b): serving compute no product needs, the pool minus what each product uses (its serving up to
 *  its need, as the revenue system last computed it). 0 until every product has been served once. It stays idle on the
 *  serving line (DD-19) unless the auto-split policy moves it. */
export function idleServing(s: GameStateV2): number {
  const pool = servingPool(s);
  if (pool <= 0) return 0;
  let used = 0;
  let n = 0;
  for (const d of paidDeployments(s)) {
    if (d.needH100e === undefined) return 0;
    used += Math.min(d.servedH100e ?? 0, d.needH100e);
    n++;
  }
  // servedH100e and needH100e are stored rounded to whole H100e: a gap within that rounding is not spare (A5).
  const spare = pool - used;
  return spare > 0.5 * n ? spare : 0;
}

export interface ServingRow { h: number; need: number; cut: number; rpH: number }
/** A product's serving need in segments: paying work first (its revenue per H100e-year), then any free use (Chat's free
 *  users: revenue 0, served last). */
export interface NeedSeg { need: number; rpH: number }

/**
 * Serving split (R6). Auto (policy, default): serve the products' need segments in order of revenue per H100e (most
 * first; free users last) until the pool runs out; the rest is the cut. Segments within 1% of each other's revenue per
 * H100e share what is left pro rata (MK-6: with every tier at its cost + one margin, a product with cheaper tiers earns more per H100e
 * of its need). Spare pool goes to every product in proportion to need. Manual: the products' own shares of the pool (scaled
 * down if they add up to more than 100%).
 */
export function servingSplit(s: GameStateV2, deps: Deployment[], segs: (d: Deployment) => NeedSeg[]): Map<string, ServingRow> {
  const pool = servingPool(s);
  const out = new Map<string, ServingRow>();
  const rows = deps.map((d) => {
    const sg = segs(d);
    const need = sg.reduce((a, x) => a + x.need, 0);
    const dem = sg.reduce((a, x) => a + x.need * x.rpH, 0);
    return { d, sg, need, rpH: need > 0 ? dem / need : 0 };
  });
  if (s.player.policies.servingAuto) {
    const flat = rows.flatMap((r) => r.sg.map((x, k) => ({ id: r.d.id, k, ...x }))).filter((x) => x.need > 0);
    flat.sort((a, b) => b.rpH - a.rpH || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.k - b.k));
    let left = pool;
    const got = new Map<string, number>();
    for (let i = 0; i < flat.length; ) {
      let j = i + 1;
      while (j < flat.length && flat[j].rpH >= flat[i].rpH * 0.99 && (flat[i].rpH > 0 || flat[j].rpH <= 0)) j++;
      const grp = flat.slice(i, j);
      const want = grp.reduce((a, x) => a + x.need, 0);
      const f = want > 0 ? Math.min(1, left / want) : 0;
      for (const x of grp) got.set(x.id, (got.get(x.id) ?? 0) + x.need * f);
      left = Math.max(0, left - want * f);
      i = j;
    }
    const needSum = rows.reduce((a, r) => a + r.need, 0);
    for (const r of rows) {
      const g = got.get(r.d.id) ?? 0;
      const spare = left > 0 ? (needSum > 0 ? (left * r.need) / needSum : left / rows.length) : 0;
      out.set(r.d.id, { h: g + spare, need: r.need, cut: Math.max(0, r.need - g), rpH: r.rpH });
    }
    return out;
  }
  const sum = deps.reduce((a, d) => a + d.servingShare, 0);
  const scale = sum > 1 ? 1 / sum : 1;
  for (const r of rows) {
    const h = pool * r.d.servingShare * scale;
    out.set(r.d.id, { h, need: r.need, cut: Math.max(0, r.need - h), rpH: r.rpH });
  }
  return out;
}

interface Acc {
  dem: number; hours: number; need: number; cost: number; capped: number; users: number; subs: number; needPaid: number; subCost: number; subPrice: number; paidTarget: number; limitSubs: number; limitFree: number;
  tH: number[]; tD: number[];
  /** RD-P10: serving need (H100e, before the monitor) per sector lineup tier (index into the lineup); Chat's free users'
   *  need runs on `freeId`. */
  tN: number[]; freeId?: string;
  /** RD-P10: output tokens a year the demand bills per sector lineup tier (work-hours × the tier's output tokens per
   *  work-hour), and Chat's a day at full service: paying users' and free users'. */
  tT: number[]; tokPaid: number; tokFree: number;
}
const acc0 = (): Acc => ({
  dem: 0, hours: 0, need: 0, cost: 0, capped: 0, users: 0, subs: 0, needPaid: 0, subCost: 0, subPrice: 0, paidTarget: 0, limitSubs: 0, limitFree: 0,
  tH: [], tD: [], tN: [], tT: [], tokPaid: 0, tokFree: 0,
});
/** RD-P10: add `x` work-hours a year's serving need per tier (each tier's own H100e-hours per work-hour), split by `tw`. */
function addTierNeed(a: Acc, line: readonly Offer[], tw: readonly number[] | undefined, x: number) {
  for (let k = 0; k < line.length; k++) {
    const w = tw ? tw[k] ?? 0 : k === 0 ? 1 : 0;
    if (w <= 0) continue;
    a.tN[k] = (a.tN[k] ?? 0) + (x * w * line[k].hph) / CHIP_HOURS_PER_YEAR;
    a.tT[k] = (a.tT[k] ?? 0) + x * w * line[k].tok;
  }
}
/** TIERS readout: add `x` work-hours at per-tier prices `priceOf(k)` split by the tier weights `tw` (main model alone
 *  without weights). */
function addTiers(a: Acc, line: readonly Offer[], tw: readonly number[] | undefined, x: number, priceOf: (t: Offer) => number) {
  for (let k = 0; k < line.length; k++) {
    const w = tw ? tw[k] ?? 0 : k === 0 ? 1 : 0;
    if (!(w > 0)) continue;
    a.tH[k] = (a.tH[k] ?? 0) + x * w;
    a.tD[k] = (a.tD[k] ?? 0) + (x * w * priceOf(line[k])) / 1e9;
  }
}
/** The share of a product's buyers it keeps: RD-P09 anonymous buyers asked to verify who refuse are lost; SR-13b
 *  restriction and the control protocol's Slowdown. RD-P07 (DD-03): its tools act inside its offer (coverage,
 *  worldfx/serving.ts offerOf), so they reach the work-hours only through the buyers' choice; no multiplier here. */
const keptShareOf = (d: Deployment) => kycDemandFactor(d) * productUsageMult(d);

/** A player sector product on one sector: its main offer and its lineup. */
interface Row { d: Deployment; o: Offer; line: Offer[] }
/** The player's demand in one sector × region (MARKET-V4 B2, B3): its AI work-hours here (SectorMix.work, the part of A·H0 its
 *  share, coverage, cost gate and autonomy earn) split between its products by the buyers' choice (playerProdW: a product's own market),
 *  each billed per work-hour at its lineup's list prices here (mix playerLines: within the floor and the value of an hour at
 *  each tier's level) by its buyers' tier mix (playerTierW). Adds to each product's Acc and its MK-7 cell. */
function playerSectorDemand(r: RegionId, sid: SectorId, m: SectorMix, pi: number, rows: readonly Row[], acc: Map<string, Acc>, cells: Map<string, Cell[]>) {
  const wage = wagePerHour(sid, r);
  const g = levelValueG(sid);
  const ws = rows.map((x) => {
    const line = m.playerLines?.[x.d.id] ?? x.line;
    const tw = line.length > 1 ? m.playerTierW?.[x.d.id] : undefined;
    return { ...x, line, tw, o: tw ? blendTiers(line, tw) : line[0], w: m.playerProdW?.[x.d.id] ?? 0 };
  });
  for (const { d, w, o, line, tw } of ws) {
    if (!(w > 0)) continue;
    const a = acc.get(d.id)!;
    const c0 = { hours: a.hours, dem: a.dem, need: a.need };
    // AI work-hours, billed per work-hour at the region's list price.
    const x = m.work[pi] * w * keptShareOf(d);
    a.dem += (x * o.price) / 1e9;
    a.hours += x;
    addTiers(a, line, tw, x, (t) => t.price);
    a.need += (x * o.hph) / CHIP_HOURS_PER_YEAR;
    addTierNeed(a, line, tw, x);
    a.cost += (x * o.cost) / 1e9;
    // The dollars of tiers at the value cap (the value of an hour at the tier's level).
    for (let k = 0; k < line.length; k++) {
      const wk = tw ? tw[k] ?? 0 : k === 0 ? 1 : 0;
      if (wk > 0 && line[k].price >= wage * Math.pow(g, levelOfCover(line[k].a)) * (1 - 1e-9)) a.capped += (x * wk * line[k].price) / 1e9;
    }
    // MK-7: this sector-region's part of the product's demand (rationing and spillover read it).
    const cell: Cell = { r, sid, work: a.hours - c0.hours, dem: a.dem - c0.dem, need: a.need - c0.need };
    if (cell.work > 0) (cells.get(d.id) ?? cells.set(d.id, []).get(d.id)!).push(cell);
  }
}

/** One player Chat product's side of the consumer market (MARKET-V4 B5): the lab's plan list price (mix.plan, the going rate) at
 *  the product's stance (a 'share' stance takes WIN_SHARE_FRACTION of the margin over a paying user's month's cost at the
 *  standard allowance, as in business), a subscriber's and a free user's day under their allowances, and the free tier's
 *  coverage of consumer chat (what users choose on). D10: reasoning tokens × the model's τ (tokEff). A7: free users run
 *  the product's free tier (RD-P01a: the real model in its free-tier slot, chatFreeTier); paying users the main model. */
function chatProductOf(s: GameStateV2, d: Deployment, uses: ReturnType<typeof productUses>, rate: number, list: number) {
  const x = fxOn(productFx(s, d), 'CHAT');
  const ud = decodeUtilNow(s);
  const o = offerOf(s, uses, 'CHAT', { dG: settingsDG(d) + x.dG, hMult: x.hMult, markup: 1, rate, ud });
  const main = versionById(s, d.versionId);
  const fMain = main ? flopPerToken(s, main) : 2e12;
  const tMain = tokEff(main);
  const ft = chatFreeTier(s, d);
  const cost = planCost(s, fMain, tMain, ud);
  const price = cost + stanceFactor(d) * (list - cost);
  const sd = subscriberDay(s, fMain, tMain, ud, price);
  const fd = freeUserDay(s, ft?.fpt ?? fMain, ft?.tau ?? tMain, ud);
  return { d, price, sd, fd, cost: monthCost(s, sd), freeId: ft?.id ?? d.versionId, freeCover: ft?.cover ?? o.a };
}

/** The shares of a Chat product's subscribers and free users at their usage limit. */
const limitSharesOf = (a: Acc) => ({ atLimit: a.subs > 0 ? a.limitSubs / a.subs : 0, freeAtLimit: a.users > a.subs ? a.limitFree / (a.users - a.subs) : 0 });

/** A product's need segments with their demand $ (B/yr), in serving order. */
interface Seg { need: number; dem: Money; /** C7c: the partner's customers (served after the product's own). */ partner?: true }

/** Full revenue computation (pure; the system applies it). */
export function revenueReadout(s: GameStateV2, mix: WorldMix = worldMix(s), offers?: Map<string, Offer>): RevenueReadout {
  const deps = paidDeployments(s);
  const playerIdx = mix.providers.findIndex((p) => p.key === 'player');
  const acc = new Map<string, Acc>(deps.map((d) => [d.id, acc0()]));
  const marketSpend = { US: 0, CN: 0, ROW: 0 } as Record<RegionId, Money>;
  const consumerSpendR = { US: 0, CN: 0, ROW: 0 } as Record<RegionId, Money>;
  const rate = serveDollarsPerHour(s);
  const cells = new Map<string, Cell[]>();
  const ccells = new Map<string, CCell[]>();

  // Sector demand: offers per (product, sector) are region-independent: compute once.
  const sectorDeps = deps.filter((d) => SECTOR_CHANNELS.includes(d.channel));
  const fxs = new Map(sectorDeps.map((d) => [d.id, productFx(s, d)]));
  const usesOf = new Map(deps.map((d) => [d.id, productUses(s, d)]));
  const secW = SECTORS.map((def) => {
    const ws: Row[] = [];
    for (const d of sectorDeps) {
      // P2: `offers` = the mix's own player offers when the state has not changed since (same inputs, same values).
      const o = offers?.get(`${d.id}|${def.id}`) ?? productOffer(s, d, def.id, usesOf.get(d.id), fxs.get(d.id));
      // TIERS: the product's lineup (main model, then its real lineup entries), blended per region by the hours its buyers
      // take on each tier (the mix's playerTierW).
      let line = offers ? mix.lineupBy?.get(`${d.id}|${def.id}`) : undefined;
      if (!line) {
        line = productLineup(s, d, def.id, o, fxs.get(d.id));
      }
      ws.push({ d, o, line });
    }
    return ws;
  });
  for (const r of REGIONS) {
    SECTORS.forEach((def, si) => {
      const m = mix.sec[r][def.id];
      marketSpend[r] += sectorSpend(mix, r, def.id);
      if (playerIdx >= 0 && m.share[playerIdx]) playerSectorDemand(r, def.id, m, playerIdx, secW[si], acc, cells);
    });
    // Consumer demand: users of the player's chat products (customer stock × reach), paying subscribers × price.
    consumerSpendR[r] = consumerSpend(s, mix, r);
    const cm = mix.consumer[r];
    if (playerIdx >= 0 && cm.share[playerIdx] > 0) {
      const cdeps = deps.filter((d) => d.channel === 'consumer');
      const offs = cdeps.map((d) => chatProductOf(s, d, usesOf.get(d.id) ?? [], rate, mix.plan.list[playerIdx] ?? 0));
      // A5: users pick by quality alone (most pay nothing), as the market's user-share choice; MARKET-V4 B5: by the free
      // tier's coverage of consumer chat, q^CHAT_BETA.
      const ws = offs.map((x) => Math.pow(Math.max(0, x.freeCover), CHAT_BETA));
      const wsum = ws.reduce((a, b) => a + b, 0) || 1;
      const users = cm.share[playerIdx] * consumerUsers(s, r);
      // A2b: the player's paid share (stock) applies to each of its chat products; subscribers × price × 12 is the line.
      const P = cm.paid[playerIdx];
      offs.forEach((x, i) => {
        // RD-B11 (B14) / RD-P07: Chat's tools act once, in the users' app choice (worldfx/mix.ts appeal), not again here.
        let u = (users * ws[i]) / wsum;
        u *= productUsageMult(x.d); // SR-13b: restriction and the control protocol's Slowdown
        const subs = u * P;
        const a = acc.get(x.d.id)!;
        a.users += u;
        a.subs += subs;
        a.dem += (subs * x.price * 12) / 1e9;
        a.cost += (subs * x.cost * 12) / 1e9;
        // MARKET-V4 V10: served use is what the allowance lets through (the use above it is not served: no compute, no revenue).
        const paid = (subs * x.sd.served) / 24;
        const free = ((u - subs) * x.fd.served) / 24;
        a.tokPaid += subs * x.sd.tokens;
        a.tokFree += (u - subs) * x.fd.tokens;
        a.needPaid += paid;
        a.freeId = x.freeId;
        a.need += paid + free;
        a.limitSubs += subs * x.sd.atLimit;
        a.limitFree += (u - subs) * x.fd.atLimit;
        a.subCost = x.cost;
        a.subPrice = x.price;
        a.paidTarget = cm.paidTarget[playerIdx];
        (ccells.get(x.d.id) ?? ccells.set(x.d.id, []).get(x.d.id)!).push({ r, subs, dem: (subs * x.price * 12) / 1e9 });
      });
    }
  }

  // Serving split, capacity and the binding cause. Need segments in serving order: Chat's paying users, then its free
  // users (earning nothing, served last); a sector product's work.
  const xD = distributionReach(s);
  const keep = 1 - distributionFee(s);
  const segsOf = (d: Deployment): Seg[] => {
    const a = acc.get(d.id)!;
    const mon = 1 + monitorOverhead(s, d) + productSafeguardOverhead(d); // SR-13b: control compute billed to serving
    if (d.channel === 'consumer') return [{ need: a.needPaid * mon, dem: a.dem }, { need: (a.need - a.needPaid) * mon, dem: 0 }];
    const own: Seg[] = [{ need: a.need * mon, dem: a.dem }];
    // C7c: the partner's customers, the product's own × the extra reach, after them.
    return xD > 0 && distributes(d) ? [...own, ...own.map((x): Seg => ({ need: x.need * xD, dem: x.dem * xD, partner: true }))] : own;
  };
  const segs = new Map(deps.map((d) => [d.id, segsOf(d)]));
  // The split ranks the partner's customers at what they earn the lab after its fee.
  const split = servingSplit(s, deps, (d) => segs.get(d.id)!.map((x) => ({ need: x.need, rpH: x.need > 0 ? (x.dem * 1e9 * (x.partner ? keep : 1)) / x.need : 0 })));
  const out: DeploymentRevenue[] = [];
  const served = new Map<string, number>();
  let total = 0;
  let D = 0;
  let C = 0;
  let pRevenue = 0;
  for (const d of deps) {
    const a = acc.get(d.id)!;
    const sg = segs.get(d.id)!;
    const sp = split.get(d.id)!;
    const h = sp.h;
    const mon = 1 + monitorOverhead(s, d) + productSafeguardOverhead(d); // SR-13b: control compute billed to serving
    const need = sp.need;
    const demand = sg.reduce((x, y) => x + y.dem, 0);
    // Segments are served in order (paying consumers before free users).
    let left = h;
    let revenue = 0;
    const fr: number[] = [];
    let pDem = 0;
    let pRev = 0;
    let pNeed = 0;
    let pGot = 0;
    for (const x of sg) {
      const got = Math.min(left, x.need);
      const rv = x.need > 0 ? (x.dem * got) / x.need : x.dem;
      revenue += rv;
      if (x.partner) {
        pDem += x.dem;
        pRev += rv;
        pNeed += x.need;
        pGot += got;
      } else fr.push(x.need > 0 ? got / x.need : 1);
      left -= got;
    }
    pRevenue += pRev;
    // MK-7: the served fraction of its work-hours (Chat: of its paying users).
    served.set(d.id, fr[0]);
    // Capacity ($B/yr the served H100e could earn): consumers at the paying users' rate; sector products: H100e beyond
    // the need at the work-hours' rate.
    let capacity: number;
    if (d.channel === 'consumer') capacity = a.needPaid * mon > 0 ? (demand * h) / (a.needPaid * mon) : 0;
    else {
      const last = sg[sg.length - 1];
      capacity = revenue + (last.need > 0 ? (last.dem * Math.max(0, left)) / last.need : 0);
    }
    let bound: DeploymentRevenue['bound'];
    if (demand <= 1e-6) bound = 'demand';
    else if (need > h * 1.0001) bound = 'capacity';
    else bound = 'quality';
    // C7c: the partner's customers' tokens on top of the product's own (their need is the product's × X, served pGot).
    const ownNeed = need - pNeed;
    const servedBy = servedByModel(s, d, a, h - pGot, mon, ownNeed > 0 ? pGot / ownNeed : 0);
    out.push({
      // C7c: serving and need without the partner's customers until rationing is done (added back below).
      id: d.id, channel: d.channel, demand, capacity, revenue, bound, servingH100e: h - pGot, rpH: sp.rpH, needH100e: ownNeed, cutH100e: sp.cut,
      hours: a.hours, capHours: a.need > 0 ? (a.hours * Math.max(0, h - pGot)) / (a.need * mon) : 0,
      costPerHour: a.hours > 0 ? (a.cost * 1e9) / a.hours : 0, pricePerHour: a.hours > 0 ? (a.dem * 1e9) / a.hours : 0,
      valueCapped: demand > 0 ? a.capped / demand : 0, ...limitSharesOf(a), servedBy, turnedAway: noneAway(), spillIn: { hours: 0, dollars: 0 },
      ...(d.channel === 'consumer' ? {
        users: a.users, subs: a.subs, subCost: a.subCost, subPrice: a.subPrice, paidTarget: a.paidTarget,
        needPaid: a.needPaid * mon, needFree: (a.need - a.needPaid) * mon, cutFree: Math.max(0, Math.min((a.need - a.needPaid) * mon, sp.cut)),
      } : {
        tiers: Array.from({ length: Math.max(a.tH.length, a.tD.length) }, (_, k) => ({ hours: a.tH[k] ?? 0, dem: a.tD[k] ?? 0 })),
      }),
      ...(pNeed > 0 || pDem > 0 ? { partner: { demand: pDem, revenue: pRev, needH100e: pNeed, servedH100e: pGot } } : {}),
    });
    D += demand;
    C += capacity;
  }
  const ra = ration(s, mix, playerIdx, out, cells, ccells, served, marketSpend, consumerSpendR);
  for (const x of out) {
    total += x.revenue;
    if (x.partner) {
      x.needH100e += x.partner.needH100e;
      x.servingH100e += x.partner.servedH100e;
    }
  }
  return { deps: out, total, demand: D, capacity: C, marketSpend, consumerSpend: consumerSpendR, ...ra, partnerRevenue: pRevenue };
}

/** MK-7: one product's demand in one sector × region (hours a year; $B/yr; serving need in H100e before the monitor). */
interface Cell { r: RegionId; sid: SectorId; work: number; dem: Money; need: number }
/** MK-7: a Chat product's paying subscribers in one region and their revenue ($B/yr). */
interface CCell { r: RegionId; subs: number; dem: Money }
/** MK-7: where a market's turned-away buyers of one seller go: per provider index (not the player's) and per player
 *  product the share of their hours; the rest buy no AI. */
interface Divert { to: number[]; prod: Record<string, number>; none: number }

/** The player's hours in `ch` that sit on its product `id` (target share × its tiers' weights). */
function productPart(ch: Choice, p: number, tierDep: readonly string[], id: string): number {
  const row = ch.tierW[p] ?? [];
  let x = 0;
  for (let k = 0; k < tierDep.length; k++) if (tierDep[k] === id) x += row[k] ?? 0;
  return (ch.target[p] ?? 0) * x;
}

/** MK-7: the diversion of a seller's buyers from choice `base` (with it) to `alt` (the same without it): each other
 *  seller's gain (shares of all buyers: target × Choice.labs) over the seller's share; the rest (where no other offer gains
 *  anything) no AI. The seller is the player's product `dep` (provider `p`) or, with no `dep`, the provider `self`
 *  (a closed rival or China, B6); the player's products are destinations by their own parts (`prod`), not through `to`.
 *  A seller the choice gives no share (its buyers come from the stock): the alternative's shares. */
function divertOf(base: Choice, alt: Choice, p: number, tierDep: readonly string[], dep: string | undefined, self: number): Divert {
  const n = base.target.length;
  const to: number[] = [];
  for (let i = 0; i < n; i++) to.push(0);
  const prod: Record<string, number> = {};
  const others = [...new Set(tierDep)].filter((id) => id !== dep);
  const own = dep !== undefined ? productPart(base, p, tierDep, dep) : (base.target[self] ?? 0);
  const rb = base.labs > 0 ? alt.labs / base.labs : 0;
  const gain = (a: number, b: number) => (own > 0 ? Math.max(0, a * rb - b) : a * rb);
  const dm = own > 0 ? own : 1;
  for (let j = 0; j < n; j++) if (j !== p && j !== self) to[j] = gain(alt.target[j], base.target[j]);
  for (const id of others) prod[id] = gain(productPart(alt, p, tierDep, id), productPart(base, p, tierDep, id));
  let sum = 0;
  for (let j = 0; j < n; j++) sum += (to[j] /= dm);
  for (const id of others) sum += (prod[id] /= dm);
  if (sum > 1) {
    for (let j = 0; j < n; j++) to[j] /= sum;
    for (const id of others) prod[id] /= sum;
    sum = 1;
  }
  return { to, prod, none: Math.max(0, 1 - sum) };
}

/** A seller short of serving compute, whose buyers are turned away: a player product (`prov` −1) or a closed rival or
 *  China (`prov` its provider index; B6). `fr` is the share of its sector work-hours it serves, `cells` its demand. */
interface Src { key: string; prov: number; fr: number; rpH: number; away: TurnedAway; cells: Cell[] }

/**
 * MK-7 (design/archive/MARKET.md M7), B6: rationing at the list price and spillover, one rule for every seller. Each capacity-short
 * seller (in serving order: most revenue per H100e first) turns away (1 − served fraction) of its work-hours in every
 * sector × region: a player product by its serving split (served), a closed rival or China by its serving capacity against
 * its paying buyers (sellerCaps). In its own market (its hours there by w_g × the market's share of the seller, for a
 * player product × its part) the market's choice is re-run without it and without every seller that has no room left at
 * that point (the player's products without spare serving compute; MK-8: rivals with none), and the buyers go to the offers
 * on sale in that market that gain (divertOf), else to no AI. A player product takes them into its spare compute only (the
 * excess: to the cell's other destinations that took theirs in full, else no AI). Chat: turned-away subscribers go to the
 * other apps (the player's too) by user share, up to their room; free users are rate-limited. Spilled work-hours are
 * billed at the receiver's own price: the receiving products' revenue is added to `out`, a rival's to spillRev; what a
 * rival loses is cutRev. The buyers' spend (marketSpend, consumerSpend) follows the hours as served. Customer-stock targets
 * on served hours: min(choice target, stock × (served + spare) ÷ asked), the released share to the sellers that took its
 * buyers there (else by their targets).
 */
function ration(
  s: GameStateV2, mix: WorldMix, p: number, out: DeploymentRevenue[], cells: Map<string, Cell[]>, ccells: Map<string, CCell[]>, served: Map<string, number>,
  marketSpend: Record<RegionId, Money>, consumerSpendR: Record<RegionId, Money>,
): Pick<RevenueReadout, 'turnedAway' | 'rivalAway' | 'spillRev' | 'cutRev' | 'served'> {
  const total = noneAway();
  const spillRev: Record<string, Money> = {};
  const cutRev: Record<string, Money> = {};
  const rivalAway: Record<string, TurnedAway> = {};
  const servedT: ServedTargets = { sec: { US: {}, CN: {}, ROW: {} }, consumer: {} };
  if (p < 0) return { turnedAway: total, rivalAway, spillRev, cutRev, served: servedT };
  const n = mix.providers.length;
  const byId = new Map(out.map((x) => [x.id, x]));
  const depById = new Map(paidDeployments(s).map((d) => [d.id, d]));
  const monOf = (id: string) => {
    const d = depById.get(id);
    return d ? 1 + monitorOverhead(s, d) + productSafeguardOverhead(d) : 1;
  };
  const cellAt = new Map<string, Cell>();
  for (const [id, cs] of cells) for (const c of cs) cellAt.set(`${id}|${c.r}|${c.sid}`, c);
  // Room (H100e): a player product's spare serving compute; other sellers' (MK-8 sellerCaps; open weights unlimited in sectors).
  const room = new Map<string, number>();
  for (const x of out) room.set(x.id, Math.max(0, x.servingH100e - x.needH100e));
  const caps = sellerCaps(s, mix);
  const provRoom = mix.providers.map((q, i) => (i === p ? 0 : (caps.get(q.key)?.room ?? Infinity)));
  const chatRoom = mix.providers.map((q, i) => (i === p ? 0 : (caps.get(q.key)?.chatRoom ?? Infinity)));
  const rsRival = new Map<string, number[]>();
  const rsAbs = new Map<string, number>();
  const rvAway = (key: string) => (rivalAway[key] ??= noneAway());
  const spendAt = (r: RegionId, d: Money) => (marketSpend[r] = Math.max(0, marketSpend[r] + d));
  const spendChat = (r: RegionId, d: Money) => (consumerSpendR[r] = Math.max(0, consumerSpendR[r] + d));
  const chMemo = new Map<string, Choice | undefined>();
  const memoCh = (k: string, f: () => Choice | undefined) => {
    if (!chMemo.has(k)) chMemo.set(k, f());
    return chMemo.get(k);
  };
  const zeros = () => mix.providers.map(() => 0);
  const order = out.filter((x) => x.channel !== 'consumer').sort((a, b) => b.rpH - a.rpH || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // The capacity-short sellers: player products, then rivals (by revenue per H100e).
  const srcs: Src[] = [];
  for (const x of order) {
    const fr = served.get(x.id);
    if (fr !== undefined && 1 - fr > 1e-9) srcs.push({ key: x.id, prov: -1, fr, rpH: x.rpH, away: x.turnedAway, cells: cells.get(x.id) ?? [] });
  }
  srcs.push(...rivalSources(mix, p, caps, rvAway));
  srcs.sort((a, b) => b.rpH - a.rpH || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const recv = new Map<string, number[]>(); // per rival source and cell: the hours each provider took from it
  for (const x of srcs) {
    const uW = Math.max(0, 1 - x.fr);
    const dropDeps = new Set<string>(x.prov < 0 ? [x.key] : []);
    for (const y of order) if (!((room.get(y.id) ?? 0) > 1e-9)) dropDeps.add(y.id);
    const dropProv = new Set<number>();
    const baseProv = new Set<number>();
    provRoom.forEach((v, i) => {
      if (i === p || v > 1e-9) return;
      dropProv.add(i);
      if (i !== x.prov) baseProv.add(i);
    });
    const without = new Set([...dropDeps].filter((id) => id !== x.key));
    const kBase = `${[...without].sort().join(',')}|${[...baseProv].join(',')}`;
    const kAlt = `${[...dropDeps].sort().join(',')}|${[...dropProv].join(',')}`;
    interface Dest { c: Cell; th: number; td: number; to: number[]; prod: Record<string, number>; none: number }
    const dests: Dest[] = [];
    for (const c of x.cells) {
      // Turned-away work-hours re-run their market's choice.
      const th = c.work * uW;
      if (!(th > 0)) continue;
      const td = c.dem * uW;
      const m = mix.sec[c.r][c.sid];
      const tierDep = m.rerun.tierDep;
      const to = zeros();
      const prod: Record<string, number> = {};
      let none = 0;
      const gs: [BuyerGroupId, number][] = [];
      let W = 0;
      for (const g of BUYER_GROUP_IDS) {
        const bg = m.byGroup[g];
        const wg = bg ? bg.w * (x.prov < 0 ? bg.target[p] * (bg.playerProdW[x.key] ?? 0) : (bg.target[x.prov] ?? 0)) : 0;
        if (wg > 0) {
          gs.push([g, wg]);
          W += wg;
        }
      }
      if (!(W > 0) && x.prov < 0) for (const g of BUYER_GROUP_IDS) {
        const bg = m.byGroup[g];
        if (bg && tierDep.some((id, k) => id === x.key && (bg.sold[p]?.[k] ?? true))) {
          gs.push([g, bg.w]);
          W += bg.w;
        }
      }
      if (!(W > 0)) none = 1;
      for (const [g, wg] of gs) {
        const base = memoCh(`${c.r}|${c.sid}|${g}|${kBase}`, () => (without.size || baseProv.size ? rerunChoice(m, g, p, without, baseProv) : m.byGroup[g]?.ch));
        const alt = memoCh(`${c.r}|${c.sid}|${g}|${kAlt}`, () => rerunChoice(m, g, p, dropDeps, dropProv));
        const f = wg / W;
        if (!base || !alt) {
          none += f;
          continue;
        }
        const dv = divertOf(base, alt, p, tierDep, x.prov < 0 ? x.key : undefined, x.prov < 0 ? p : x.prov);
        for (let j = 0; j < n; j++) to[j] += f * dv.to[j];
        for (const id in dv.prod) prod[id] = (prod[id] ?? 0) + f * dv.prod[id];
        none += f * dv.none;
      }
      dests.push({ c, th, td, to, prod, none });
    }
    // Per hour: a receiving player product's serving need (H100e incl. its monitor) and price ($) in the cell (else its
    // average); a rival's need from its tier mix there (only where its room is finite: MK-8).
    const prodHph = (id: string, c: Cell) => {
      const cc = cellAt.get(`${id}|${c.r}|${c.sid}`);
      const hh = cc ? cc.work : 0;
      if (cc && hh > 0) return (cc.need / hh) * monOf(id);
      const e = byId.get(id)!;
      return e.hours > 0 ? e.needH100e / e.hours : 0;
    };
    const prodPrice = (id: string, c: Cell) => {
      const cc = cellAt.get(`${id}|${c.r}|${c.sid}`);
      const hh = cc ? cc.work : 0;
      return cc && hh > 0 ? (cc.dem * 1e9) / hh : byId.get(id)!.pricePerHour;
    };
    const rivalHph = (j: number, c: Cell) => providerHph(mix.sec[c.r][c.sid], j) / CHIP_HOURS_PER_YEAR;
    // Room: the share of what each finite-room destination is asked for that it can take.
    const wantP = new Map<string, number>();
    const wantR = zeros();
    for (const z of dests) {
      for (const id in z.prod) wantP.set(id, (wantP.get(id) ?? 0) + z.th * z.prod[id] * prodHph(id, z.c));
      for (let j = 0; j < n; j++) if (z.to[j] > 0 && Number.isFinite(provRoom[j])) wantR[j] += z.th * z.to[j] * rivalHph(j, z.c);
    }
    const okP = new Map<string, number>();
    for (const [id, w] of wantP) okP.set(id, w > 0 ? Math.min(1, (room.get(id) ?? 0) / w) : 1);
    const okR = wantR.map((w, j) => (Number.isFinite(provRoom[j]) && w > 0 ? Math.min(1, provRoom[j] / w) : 1));
    const ta = x.away;
    for (const z of dests) {
      const c = z.c;
      const m = mix.sec[c.r][c.sid];
      const k = `${c.r}|${c.sid}`;
      ta.hours += z.th;
      ta.dollars += z.td;
      if (x.prov >= 0) cutRev[x.key] = (cutRev[x.key] ?? 0) + z.td;
      spendAt(c.r, -z.td);
      // The hours each destination takes, and the excess over its room (to the destinations that took theirs in full).
      let over = 0;
      let full = 0;
      const takeP: Record<string, number> = {};
      const takeR = zeros();
      for (const id in z.prod) {
        const h = z.th * z.prod[id];
        const a = okP.get(id) ?? 1;
        takeP[id] = h * a;
        over += h * (1 - a);
        if (a >= 1) full += h;
      }
      for (let j = 0; j < n; j++) if (z.to[j] > 0) {
        const h = z.th * z.to[j];
        takeR[j] = h * okR[j];
        over += h * (1 - okR[j]);
        if (okR[j] >= 1) full += h;
      }
      let noneH = z.th * z.none;
      if (over > 0) {
        if (full > 0) {
          const g = 1 + over / full;
          for (const id in takeP) if ((okP.get(id) ?? 1) >= 1) takeP[id] *= g;
          for (let j = 0; j < n; j++) if (okR[j] >= 1) takeR[j] *= g;
        } else noneH += over;
      }
      const took = x.prov >= 0 ? getSet(recv, `${x.key}|${k}`, zeros) : undefined;
      for (const id in takeP) {
        const h = takeP[id];
        if (!(h > 0)) continue;
        const e = byId.get(id)!;
        const dol = (h * prodPrice(id, c)) / 1e9;
        const need = h * prodHph(id, c);
        e.revenue += dol;
        e.needH100e += need; // served from its spare compute
        e.spillIn.hours += h;
        e.spillIn.dollars += dol;
        room.set(id, Math.max(0, (room.get(id) ?? 0) - need));
        spendAt(c.r, dol);
        if (took) took[p] += h;
        else rsAbs.set(k, (rsAbs.get(k) ?? 0) + h);
        addAway(ta, id, h, 0, dol);
      }
      const rv = took ?? getSet(rsRival, k, zeros);
      for (let j = 0; j < n; j++) {
        const h = takeR[j];
        if (!(h > 0)) continue;
        const key = mix.providers[j].key;
        const dol = (h * m.prices[j]) / 1e9;
        spillRev[key] = (spillRev[key] ?? 0) + dol;
        spendAt(c.r, dol);
        if (Number.isFinite(provRoom[j])) {
          const need = h * rivalHph(j, c);
          provRoom[j] = Math.max(0, provRoom[j] - need);
          chatRoom[j] = Math.max(0, chatRoom[j] - need);
        }
        rv[j] += h;
        addAway(ta, key, h, 0, dol);
      }
      if (noneH > 0) addAway(ta, 'none', noneH, 0, 0);
    }
  }
  const book: RoomBook = { room, provRoom, chatRoom, spillRev, cutRev, spendSec: spendAt, spendChat };
  playerSectorTargets(mix, p, order, cells, rsAbs, rsRival, servedT);
  rivalSectorTargets(mix, srcs, recv, servedT);
  chatRation(s, mix, p, out, ccells, served, caps, book, rvAway, monOf);
  chatTargets(mix, p, ccells, out, served, caps, servedT);
  for (const x of out) {
    const t = x.turnedAway;
    total.hours += t.hours;
    total.subs += t.subs;
    total.dollars += t.dollars;
    for (const k in t.to) addAway(total, k, t.to[k].hours, t.to[k].subs, t.to[k].dollars);
  }
  return { turnedAway: total, rivalAway, spillRev, cutRev, served: servedT };
}

/** The closed rivals and China short of serving compute as sellers whose buyers are turned away (B6): their demand per
 *  sector × region at their own price and need. */
function rivalSources(mix: WorldMix, p: number, caps: Map<string, SellerCap>, awayOf: (key: string) => TurnedAway): Src[] {
  const srcs: Src[] = [];
  mix.providers.forEach((q, j) => {
    const fr = caps.get(q.key)?.frSec ?? 1;
    if (j === p || !(1 - fr > 1e-9)) return;
    const cs: Cell[] = [];
    let need = 0;
    let dem = 0;
    for (const r of REGIONS) for (const def of SECTORS) {
      const m = mix.sec[r][def.id];
      if (!m.share[j] || !(m.work[j] > 0)) continue;
      const c: Cell = { r, sid: def.id, work: m.work[j], dem: (m.work[j] * m.prices[j]) / 1e9, need: (m.work[j] * providerHph(m, j)) / CHIP_HOURS_PER_YEAR };
      cs.push(c);
      need += c.need;
      dem += c.dem;
    }
    srcs.push({ key: q.key, prov: j, fr, rpH: need > 0 ? (dem * 1e9) / need : 0, away: awayOf(q.key), cells: cs });
  });
  return srcs;
}

/** What one ration pass shares: the serving room left (H100e) of every destination (the player's products, the other
 *  sellers in sectors and in Chat: an open-weight lab has no sector limit but its own app's), the money that moves. */
interface RoomBook {
  room: Map<string, number>;
  provRoom: number[];
  chatRoom: number[];
  spillRev: Record<string, Money>;
  cutRev: Record<string, Money>;
  spendSec: (r: RegionId, d: Money) => void;
  spendChat: (r: RegionId, d: Money) => void;
}

/** MK-7: the customer-stock targets of the player's sector products on served work-hours per sector × region: min(choice
 *  target, stock × (served + spare) ÷ asked), the released share to the sellers that took its buyers there, else by their
 *  targets. */
function playerSectorTargets(
  mix: WorldMix, p: number, order: DeploymentRevenue[], cells: Map<string, Cell[]>,
  rsAbs: Map<string, number>, rsRival: Map<string, number[]>, servedT: ServedTargets,
) {
  const asked = new Map<string, number>();
  const capH = new Map<string, number>();
  for (const x of order) {
    const need = x.needH100e; // incl. the turned-away buyers it took
    const f = need > 0 ? x.servingH100e / need : 1;
    for (const c of cells.get(x.id) ?? []) {
      const k = `${c.r}|${c.sid}`;
      asked.set(k, (asked.get(k) ?? 0) + c.work);
      capH.set(k, (capH.get(k) ?? 0) + c.work * f);
    }
  }
  for (const [k, a] of asked) {
    if (!(a > 0)) continue;
    const [r, sid] = k.split('|') as [RegionId, SectorId];
    const m = mix.sec[r][sid];
    const kap = ((capH.get(k) ?? 0) + (rsAbs.get(k) ?? 0)) / a;
    const t = m.target;
    const tp = Math.min(t[p], m.share[p] * kap);
    if (tp < t[p] - 1e-9) servedT.sec[r][sid] = shiftTarget(t, p, tp, rsRival.get(k));
  }
}

/** B6: the same for each capacity-short rival: min(target, stock × its served share), the released share to the sellers
 *  that took its buyers there (`recv`), else by their targets. */
function rivalSectorTargets(mix: WorldMix, srcs: Src[], recv: Map<string, number[]>, servedT: ServedTargets) {
  for (const x of srcs) {
    if (x.prov < 0) continue;
    for (const c of x.cells) {
      const m = mix.sec[c.r][c.sid];
      const t = servedT.sec[c.r][c.sid] ?? m.target;
      const tj = Math.min(t[x.prov], m.share[x.prov] * x.fr);
      if (tj < t[x.prov] - 1e-9) servedT.sec[c.r][c.sid] = shiftTarget(t, x.prov, tj, recv.get(`${x.key}|${c.r}|${c.sid}`));
    }
  }
}

/** A Chat destination of turned-away subscribers: provider `j`, by `w` its target share, `mine` the player's Chat product
 *  taking them (the first with spare compute), `per` the serving (H100e) one subscriber takes from its room. */
interface ChatDest { j: number; w: number; mine?: DeploymentRevenue; per: number }

/** The apps that can take turned-away subscribers of provider `from` in a region: those with serving room left (the
 *  player's Chat product is a destination for a rival's subscribers). */
function chatDests(mix: WorldMix, p: number, book: RoomBook, monOf: (id: string) => number, playerChat: DeploymentRevenue[], from: number, r: RegionId): ChatDest[] {
  const cm = mix.consumer[r];
  const mine = from === p ? undefined : playerChat.find((x) => (book.room.get(x.id) ?? 0) > 1e-9);
  const out: ChatDest[] = [];
  for (let j = 0; j < mix.providers.length; j++) {
    const own = j === p ? mine : undefined;
    if (j === from || !(cm.fit[j] > -Infinity) || !(cm.target[j] > 0) || (j === p ? !own : !(book.chatRoom[j] > 1e-9))) continue;
    out.push({ j, w: cm.target[j], ...(own ? { mine: own } : {}), per: (cm.servedSub[j] / 24) * (own ? monOf(own.id) : 1) });
  }
  return out;
}

/** `want` subscribers placed in a destination's room (H100e): how many fit; its room is used up by them. */
function takeChatRoom(book: RoomBook, d: ChatDest, want: number): number {
  const left = d.mine ? (book.room.get(d.mine.id) ?? 0) : book.chatRoom[d.j];
  const fit = Number.isFinite(left) && d.per > 0 ? Math.min(want, left / d.per) : want;
  if (!Number.isFinite(left)) return fit;
  if (d.mine) book.room.set(d.mine.id, Math.max(0, left - fit * d.per));
  else {
    book.chatRoom[d.j] = Math.max(0, left - fit * d.per);
    if (Number.isFinite(book.provRoom[d.j])) book.provRoom[d.j] = Math.max(0, book.provRoom[d.j] - fit * d.per);
  }
  return fit;
}

/** One region's turned-away subscribers of provider `from` (and the plan revenue they were): to the apps with serving room
 *  left by user share, a subscriber taking its plan's serving from that room; the subscribers beyond it go to no AI. */
function chatSpill(
  mix: WorldMix, p: number, book: RoomBook, monOf: (id: string) => number, playerChat: DeploymentRevenue[],
  ta: TurnedAway, from: number, r: RegionId, subs: number, dollars: Money,
) {
  const dests = chatDests(mix, p, book, monOf, playerChat, from, r);
  const z = dests.reduce((a, d) => a + d.w, 0);
  ta.subs += subs;
  ta.dollars += dollars;
  book.spendChat(r, -dollars);
  let placed = 0;
  for (const d of dests) {
    const sj = takeChatRoom(book, d, (subs * d.w) / z);
    placed += sj;
    const dol = (sj * (d.mine?.subPrice ?? mix.consumer[r].prices[d.j]) * 12) / 1e9;
    book.spendChat(r, dol);
    if (d.mine) {
      d.mine.revenue += dol;
      d.mine.needH100e += sj * d.per;
      d.mine.spillIn.dollars += dol;
      addAway(ta, d.mine.id, 0, sj, dol);
    } else {
      const key = mix.providers[d.j].key;
      book.spillRev[key] = (book.spillRev[key] ?? 0) + dol;
      addAway(ta, key, 0, sj, dol);
    }
  }
  if (subs - placed > 1e-9) addAway(ta, 'none', 0, subs - placed, 0);
}

/** MK-7, B6: Chat. Turned-away subscribers of the player's capacity-short products and of rivals short of serving compute
 *  (their paying users first: free users are rate-limited, no spillover, no share loss) go to the other apps by user share. */
function chatRation(
  s: GameStateV2, mix: WorldMix, p: number, out: DeploymentRevenue[], ccells: Map<string, CCell[]>, served: Map<string, number>,
  caps: Map<string, SellerCap>, book: RoomBook, awayOf: (key: string) => TurnedAway, monOf: (id: string) => number,
) {
  const playerChat = out.filter((x) => x.channel === 'consumer');
  const spill = (ta: TurnedAway, from: number, r: RegionId, subs: number, dollars: Money) => chatSpill(mix, p, book, monOf, playerChat, ta, from, r, subs, dollars);
  for (const x of playerChat) {
    const u = Math.max(0, 1 - (served.get(x.id) ?? 1));
    if (!(u > 1e-9)) continue;
    for (const c of ccells.get(x.id) ?? []) if (c.subs * u > 0) spill(x.turnedAway, p, c.r, c.subs * u, c.dem * u);
  }
  mix.providers.forEach((q, j) => {
    const fr = caps.get(q.key)?.frChat ?? 1;
    if (j === p || !(1 - fr > 1e-9)) return;
    for (const r of REGIONS) {
      const cm = mix.consumer[r];
      const subs = consumerUsers(s, r) * (cm.share[j] ?? 0) * (cm.paid[j] ?? 0) * (1 - fr);
      if (!(subs > 0)) continue;
      const dol = (subs * cm.prices[j] * 12) / 1e9;
      book.cutRev[q.key] = (book.cutRev[q.key] ?? 0) + dol;
      spill(awayOf(q.key), j, r, subs, dol);
    }
  });
}

/** MK-7, B6: Chat's customer-stock targets on served users per region: the player's (its subscribers served) and each
 *  capacity-short rival's (min(target, stock × its served share)). */
function chatTargets(mix: WorldMix, p: number, ccells: Map<string, CCell[]>, out: DeploymentRevenue[], served: Map<string, number>, caps: Map<string, SellerCap>, servedT: ServedTargets) {
  for (const r of REGIONS) {
    let sub = 0;
    let got = 0;
    for (const x of out) if (x.channel === 'consumer') for (const c of ccells.get(x.id) ?? []) if (c.r === r) {
      sub += c.subs;
      got += c.subs * (served.get(x.id) ?? 1);
    }
    const cm = mix.consumer[r];
    let t = cm.target;
    let moved = false;
    if (sub > 0 && got < sub * (1 - 1e-9)) {
      const tp = Math.min(t[p], cm.share[p] * (got / sub));
      if (tp < t[p] - 1e-9) {
        t = shiftTarget(t, p, tp, undefined);
        moved = true;
      }
    }
    mix.providers.forEach((q, j) => {
      const fr = caps.get(q.key)?.frChat ?? 1;
      if (j === p || !(1 - fr > 1e-9)) return;
      const tj = Math.min(t[j], cm.share[j] * fr);
      if (tj < t[j] - 1e-9) {
        t = shiftTarget(t, j, tj, undefined);
        moved = true;
      }
    });
    if (moved) servedT.consumer[r] = t;
  }
}

/** The value at `k`, made and kept if there is none. */
function getSet<T>(m: Map<string, T>, k: string, make: () => T): T {
  let v = m.get(k);
  if (v === undefined) m.set(k, (v = make()));
  return v;
}

/** MK-7: a target with provider p's share lowered to `tp`, the released share to the others by `w` (the hours they took
 *  from p), else by their own targets. */
function shiftTarget(t: readonly number[], p: number, tp: number, w: readonly number[] | undefined): number[] {
  const out = t.slice();
  const rel = t[p] - tp;
  out[p] = tp;
  let z = 0;
  if (w) for (let j = 0; j < t.length; j++) if (j !== p) z += w[j];
  const by = z > 0 ? w! : t;
  if (!(z > 0)) for (let j = 0; j < t.length; j++) if (j !== p) z += t[j];
  if (z > 0) for (let j = 0; j < t.length; j++) if (j !== p) out[j] += (rel * by[j]) / z;
  return out;
}

/** RD-P10: output tokens a day per model of product `d` from its demand as served: Chat's users × their day's output,
 *  paying users on the main model first, then free users on the free tier; sector products' work-hours × their tier's
 *  output tokens per work-hour (business profile × τ), at the served share of their need. Spare H100e beyond the need
 *  serve nobody. */
function servedByModel(s: GameStateV2, d: Deployment, a: Acc, h: number, mon: number, extra = 0): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (id: string, tokens: number) => {
    if (tokens > 0 && versionById(s, id)) out[id] = (out[id] ?? 0) + tokens;
  };
  if (d.channel === 'consumer') {
    const paidShare = a.needPaid > 0 ? Math.min(1, h / mon / a.needPaid) : 0;
    const freeNeed = a.need - a.needPaid;
    add(d.versionId, a.tokPaid * paidShare);
    add(a.freeId ?? d.versionId, freeNeed > 0 ? a.tokFree * Math.min(1, Math.max(0, h / mon - a.needPaid) / freeNeed) : 0);
    return out;
  }
  const f = a.need > 0 ? Math.min(1, h / (a.need * mon)) : 0;
  const ids = [d.versionId, ...lineupVersions(s, d).map((v) => v.id)];
  a.tT.forEach((n, k) => { if (ids[k]) add(ids[k], (n * (f + extra)) / 365); });
  return out;
}

/** Revenue rate ($B/yr) of a deployment, as last computed by the revenue system. */
export function revenueOf(s: GameStateV2, deploymentId: string): Money {
  return s.player.deployments.find((d) => d.id === deploymentId)?.revenueRate ?? 0;
}

/** Market revenue ($B/yr) of provider index i in a sector and region: its AI work-hours there × its price per work-hour. */
export function providerSectorRevenue(mix: WorldMix, r: RegionId, sid: SectorId, i: number): Money {
  const m = mix.sec[r][sid];
  return m.share[i] ? (m.work[i] * m.prices[i]) / 1e9 : 0;
}
/** Market revenue ($B/yr) a non-player lab earns from its public model (demand-side: its AI work-hours at its prices,
 *  consumer subscribers at its price; WS4 uses it for rival finance). */
export function labMarketRevenue(s: GameStateV2, lab: LabId, mix: WorldMix = worldMix(s)): Money {
  const i = mix.providers.findIndex((p) => p.key === lab);
  if (i < 0) return 0;
  let x = 0;
  for (const r of REGIONS) {
    for (const def of SECTORS) x += providerSectorRevenue(mix, r, def.id, i);
    const cm = mix.consumer[r];
    x += (cm.share[i] * consumerUsers(s, r) * cm.paid[i] * cm.prices[i] * 12) / 1e9;
  }
  // MK-7, B6: less what its own serving compute could not serve, plus what it earns on the buyers other capacity-short
  // sellers turned away (the last revenue tick).
  return Math.max(0, x - (s.world.fx.cutRev?.[lab] ?? 0)) + (s.world.fx.spillRev?.[lab] ?? 0);
}

/** revenue (60, daily): demand vs capacity per deployment → revenueRate (Auto serving split, R6); books revenue/365 ONCE
 *  through the finance ledger (kind 'revenue'); moves the customer stocks toward the market's logit shares (V4.2). WS3's
 *  opex system derives revenueRun (30-day smoothing of Σ revenueRate) from it. */
export const revenueSystem: EngineSystem = {
  id: 'revenue', owner: 'WS5', cadence: 'daily', order: 60, system: 'products',
  run(s, ctx) {
    applyRevenue(s, ctx);
  },
};

export function applyRevenue(s: GameStateV2, ctx: SystemCtx): RevenueReadout {
  const fresh = !ctx.memo.has('WS5:mix'); // computed just now: nothing has changed since, so its offers can be reused
  const mix = worldMix(s, ctx);
  const rd = revenueReadout(s, mix, fresh ? mix.offerBy : undefined);
  const byId = new Map(rd.deps.map((x) => [x.id, x]));
  let top: DeploymentRevenue | undefined;
  for (const d of s.player.deployments) {
    const x = byId.get(d.id);
    if (!x) {
      if (d.revenueRate !== undefined) d.revenueRate = 0;
      if (d.servedTokensDay !== undefined) d.servedTokensDay = 0;
      if (d.servedBy !== undefined) d.servedBy = {};
      if (d.partnerRate !== undefined) d.partnerRate = 0;
      continue;
    }
    d.revenueRate = Math.round(x.revenue * 1e4) / 1e4;
    if (x.partner || d.partnerRate !== undefined) d.partnerRate = Math.round((x.partner?.revenue ?? 0) * 1e4) / 1e4;
    d.demandBound = x.bound;
    d.needH100e = Math.round(x.needH100e);
    d.servedH100e = Math.round(x.servingH100e);
    d.cutH100e = Math.round(x.cutH100e);
    if (x.needPaid !== undefined) d.needPaidH100e = Math.round(x.needPaid);
    // RD-P10: usage per model (spare compute excluded); the RD-P09 leak reads its sum.
    d.servedBy = x.servedBy;
    d.servedTokensDay = Object.values(x.servedBy).reduce((a, b) => a + b, 0);
    if (ctx.day % 30 === 0) {
      (d.hist ??= []).push(d.revenueRate);
      if (d.hist.length > 12) d.hist.shift();
    }
    // Auto: the share it actually gets (the manual starting point reads it; RD-P10: incidents read servedBy, not this).
    if (s.player.policies.servingAuto) {
      const pool = servingPool(s);
      d.servingShare = pool > 0 ? x.servingH100e / pool : 0;
    }
    if (!top || x.revenue > top.revenue) top = x;
  }
  if (rd.total > 0) bookCash(s, ctx, rd.total / 365, 'revenue', 'revenue', top ? `${top.channel} ${top.bound}-bound` : undefined);
  revenueToParent(s, ctx, rd.total / 365); // a division's revenue goes to the parent (R9)
  // MK-7: customer stocks toward the targets on served hours; other sellers' revenue on the turned-away buyers.
  advanceCustomers(s, mix, undefined, rd.served);
  const roundKeep = (from: Record<string, number>) => {
    const to: Record<string, number> = {};
    for (const k in from) if (from[k] > 1e-6) to[k] = Number(from[k].toPrecision(6));
    return to;
  };
  s.world.fx.spillRev = roundKeep(rd.spillRev);
  s.world.fx.cutRev = roundKeep(rd.cutRev);
  return rd;
}
