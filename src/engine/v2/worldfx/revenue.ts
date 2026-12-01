// Revenue per product: its buyers' AI work-hours (sector products) and subscribers (Chat) × their prices, served by one
// queue on the seller's serving compute (V2-SPEC §3.11.3; design/MARKET-V4.md "Markets", "Serving"). Owner: WS5.
//
//   work        a product's buyers' AI work-hours a year in each sector × region: the player's store in the product's own
//               market (worldfx/mix.ts MarketMix.work, worldfx/adoption.ts: small firms buy API, large organisations
//               Enterprise, vetted buyers Vetted), on each model of its lineup as the store holds it (MarketMix.depTierW: each
//               level on the cheapest model able to do it), billed per work-hour at that model's list price (worldfx/mix.ts
//               playerLines); business buys per work-hour only (MARKET-V4 V7)
//   Chat        users (online adults × reach × user share, both stocks) × paid share (a stock) = subscribers, each paying
//               the plan price a month; free users (users − subscribers) run on the free tier and pay nothing
//   need        work-hours × the model's H100e-hours per work-hour ÷ CHIP_HOURS_PER_YEAR × (1 + monitor and safeguards);
//               Chat: users × their served compute a day (under the allowances)
//
// One queue: "a customer is a customer" (designer, 2026-11-30). A seller short of serving compute serves every hour it is
// asked for in ONE order, by what it earns per H100e: each model's hours in each sector × region of each product, Chat's
// paying users, free users last (they pay nothing). Buyers who arrive because a rival was full are ordinary buyers of the
// receiving product's models, at its prices, in the same queue (no class or priority of their own). The rest is turned
// away: those hours re-run their market's choice without the seller and without every seller with no room left
// (worldfx/mix.ts rerunChoice: their next-best offer on sale in that market, else no AI); Chat's turned-away subscribers go
// to the other apps with room by user share; free users are rate-limited (no spillover, no share loss). The same queue
// serves the rival labs and DeepCent (B6: their serving capacity = online compute × the reference serving share), first, so
// that their turned-away buyers reach the player's queue; a rival takes buyers turned away by others only into the room
// its own paying buyers leave (its free users come after them). Open-weight labs' business hours are served by many hosts
// (no limit); their own Chat app by their compute.
// Customers stay with the lab (M4): a seller's buyer share in a market, the one its store's target is read at, is
// min(choice target, the share its served work is: its work × its served share there × (served + spare) ÷ served ÷ its work
// at a share of 1), the released share to the sellers that took its buyers (no AI is not a seller); Chat's user stock the
// same on served subscribers.
// Serving split (R6): with the Auto policy (default) the products' compute is the one queue above; spare compute is spread
// over the products in proportion to need. With Auto off each product gets the share set by hand (scaled if > 100%) and
// serves its own buyers in the same order.
// C7c distribution (finance/distribution.ts): while a hyperscaler deal runs, an API or Enterprise product's own buyers are
// ×(1 + X): the partner's cloud customers, X × its own on each model, ranked in the queue at what they earn the lab after
// the partner's fee. They stay out of rationing and the buyer shares.
// Gov and trusted contract lump sums arrive through events/actions (WS4), not here.
import { productOut } from '../core/restraint';
import { REGIONS, SECTORS } from '../../../data/v2/sectors';
import { CHAT_BETA, CONSUMER_MKT } from '../../../data/v2/serving';
import { CHIP_HOURS_PER_YEAR } from '../../../data/v2/workTypes';
import type { Channel, Deployment, EngineSystem, GameStateV2, LabId, Money, RegionId, SectorId, SystemCtx } from '../types';
import { BUYER_GROUP_IDS, advanceStocks, marketSeg, paidDeployments, rerunChoice, worldMix, type BuyerGroupId, type MarketMix, type ServedTargets, type WorldMix } from './mix';
import type { Choice } from './choice';
import { CHINA_ID, versionById } from '../models/labs';
import { shareRefAt } from '../departments/split';
import { decimalYear } from '../core/time';
import { bookCash } from '../finance/ledger';
import { revenueToParent } from '../finance/parent';
import { distributes, distributionFee, distributionReach } from '../finance/distribution';
import { flopPerToken } from '../departments/workfit';
import {
  chatFreeTier, freeUserDay, lineupVersions, fxOn, monthCost, offerOf, planCost, productFx, stanceFactor, productLineup, productOffer, productUses, serveDollarsPerHour,
  settingsDG, subscriberDay, tokEff, wagePerHour, type Offer,
} from './serving';
import { decodeUtilNow } from '../models/stacks';
import { kycDemandFactor } from '../models/deployments';
import { levelValueG } from '../../../data/v2/market';
import { levelOfCover } from './levels';

/** One model of a sector product's lineup (worldfx/serving.ts productLineup order) over all its cells: the work-hours a
 *  year its buyers ask for and their demand ($B/yr), the work-hours served, and its serving need and what the queue gave
 *  it (H100e incl. the monitor; the partner's customers excluded). */
export interface TierRevenue { hours: number; dem: Money; served: number; needH100e: number; servedH100e: number }

export interface DeploymentRevenue {
  id: string;
  channel: Channel;
  /** What its buyers ask for and what it earns ($B/yr; the partner's customers included), and what its serving compute could
   *  earn (revenue + spare compute at its buyers' mean $ per H100e). */
  demand: Money;
  capacity: Money;
  revenue: Money;
  bound: NonNullable<Deployment['demandBound']>;
  /** Serving compute it gets (H100e, spare included), its buyers' need (incl. monitor) and what the queue did not serve. */
  servingH100e: number;
  needH100e: number;
  cutH100e: number;
  /** AI work-hours a year its buyers ask for (sector products; the buyers who came because a rival was full included) and
   *  the work-hours it serves; demand-weighted cost and price per work-hour ($) and the share of its demand $ sold at the
   *  value cap (the value of an hour at the tier's level). */
  hours: number;
  served: number;
  costPerHour: number;
  pricePerHour: number;
  valueCapped: number;
  /** Consumer: weekly users and paying subscribers (its user stock × the paid-share stock, plus subscribers who came
   *  because another app was full), cost and price per subscriber-month; the paid share's target (A2b); serving need (H100e,
   *  incl. monitor) of paying and free users, and how much of the free users' need the queue did not serve. */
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
  /** Sector products: per model of its lineup. */
  tiers?: TierRevenue[];
  /** RD-P10: output tokens a day each of its models serves (Deployment.servedBy). */
  servedBy: Record<string, number>;
  /** MK-7 (M7): the buyers it turned away (short of serving compute) and where they went. */
  turnedAway: TurnedAway;
  /** C7c: what its partner distribution adds (in demand, revenue, needH100e and servingH100e): demand and served revenue
   *  ($B/yr), serving need and what it got (H100e incl. monitor). */
  partner?: { demand: Money; revenue: Money; needH100e: number; servedH100e: number };
}

/** MK-7: buyers turned away: AI work-hours a year (sector products) and Chat subscribers, their revenue at the seller's
 *  list price ($B/yr); `to` by destination (a player product id, a rival's provider key, 'none' = no AI): the work-hours
 *  or subscribers and what they pay the receiving seller ($B/yr at its own price; 0 for no AI). */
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
  /** Total AI spend by sector buyers and consumers ($B/yr), by region, as served. */
  marketSpend: Record<RegionId, Money>;
  consumerSpend: Record<RegionId, Money>;
  /** MK-7: buyers turned away by all the player's products. */
  turnedAway: TurnedAway;
  /** B6: the same for the other sellers (provider key) short of serving compute. */
  rivalAway: Record<string, TurnedAway>;
  /** Each non-player seller's market revenue as served ($B/yr; provider key): its own buyers served plus the buyers turned
   *  away by full sellers that it took, at its own prices (WorldFxState.servedRev). */
  sellerRev: Record<string, Money>;
  /** The buyer shares on served work-hours (and Chat users) where they differ from the choice's. */
  served: ServedTargets;
  /** C7c: revenue sold through partner distribution ($B/yr, in total). */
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

// ───────────────────────────── the queue ─────────────────────────────

/** One item of a seller's serving queue: the compute it needs (H100e) and what it pays ($B/yr); `rank`, what it earns the
 *  seller per H100e-year ($), orders the queue. */
export interface QueueItem { need: number; dem: Money; rank: number }

/**
 * The one queue (designer, 2026-11-30: "a customer is a customer"): `pool` H100e serve the items most earning per H100e
 * first, until it runs out; items within 1% of each other's rank share what is left pro rata (no knife-edge between near
 * equals). Returns the compute each item gets (≤ its need). Adding an item never lowers what the pool earns.
 */
export function serveQueue(items: readonly QueueItem[], pool: number): number[] {
  const got = items.map(() => 0);
  const order = items.map((_, i) => i).filter((i) => items[i].need > 0).sort((a, b) => items[b].rank - items[a].rank || a - b);
  let left = Math.max(0, pool);
  for (let i = 0; i < order.length && left > 0; ) {
    const top = items[order[i]].rank;
    let j = i + 1;
    while (j < order.length && (top > 0 ? items[order[j]].rank >= top * 0.99 : items[order[j]].rank <= 0)) j++;
    let want = 0;
    for (let x = i; x < j; x++) want += items[order[x]].need;
    const f = want > 0 ? Math.min(1, left / want) : 0;
    for (let x = i; x < j; x++) got[order[x]] = items[order[x]].need * f;
    left = Math.max(0, left - want * f);
    i = j;
  }
  return got;
}

// ───────────────────────────── the other sellers ─────────────────────────────

/** A non-player seller's serving (B6, the one queue): its capacity, its paying buyers' need, the share of each
 *  sector × region's work-hours (`frCell`, key `<region>|<sector>`) and of each region's subscribers (`frChat`) it serves,
 *  and its room for buyers turned away by others (H100e): in sectors (`secRoom`; open weights: many hosts, no limit) and in
 *  Chat (`chatRoom`), both what its paying buyers leave of its compute (its free users come after them). A lab:
 *    capacity = its online compute × the reference serving share (departments/split.ts shareRefAt: it serves as the
 *               reference lab does [D]);
 *    queue    = its models' hours per sector × region (its tier mix there, providerHph) and its Chat subscribers per region
 *               (under the allowance), by revenue per H100e.
 *  The player's open release and a lab that is gone: many hosts, no limit. */
export interface SellerServing { cap: number; need: number; served: number; secRoom: number; chatRoom: number; frCell: Map<string, number>; frChat: Partial<Record<RegionId, number>> }
/** A queue item of another seller's: its hours of one model in a sector × region (`cell` `<region>|<sector>`), or its
 *  subscribers in a region. */
interface SItem extends QueueItem { cell?: string; r: RegionId; n: number }
const item = (need: number, dem: Money, at: Omit<SItem, keyof QueueItem>): SItem => ({ need, dem, rank: need > 0 ? (dem * 1e9) / need : 0, ...at });
/** Provider j's queue: its models' hours per sector × region (closed labs only: open weights are served by hosts) and its
 *  Chat subscribers per region. */
function sellerItems(s: GameStateV2, mix: WorldMix, j: number, open: boolean): SItem[] {
  const items: SItem[] = [];
  if (!open) for (const r of REGIONS) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    if (!m.share[j] || !(m.work[j] > 0)) continue;
    const tw = m.tiers.weight[j] ?? [];
    const to = m.tiers.offers[j] ?? [];
    for (let k = 0; k < tw.length; k++) {
      if (!to[k] || !(tw[k] > 0)) continue;
      const h = m.work[j] * tw[k];
      items.push(item((h * to[k].hph) / CHIP_HOURS_PER_YEAR, (h * m.tiers.price[j][k]) / 1e9, { cell: `${r}|${def.id}`, r, n: h }));
    }
  }
  for (const r of REGIONS) {
    const cm = mix.consumer[r];
    const subs = consumerUsers(s, r) * (cm.share[j] ?? 0) * (cm.paid[j] ?? 0);
    // MARKET-V4 V10: served use, under the allowance.
    if (subs > 0) items.push(item((subs * cm.servedSub[j]) / 24, (subs * cm.prices[j] * 12) / 1e9, { r, n: subs }));
  }
  return items;
}
/** A seller's queue on its capacity: the share of each cell's work-hours and of each region's subscribers it serves. */
function sellerQueue(items: readonly SItem[], cap: number, open: boolean): SellerServing {
  const got = serveQueue(items, cap);
  const frCell = new Map<string, number>();
  const cellH = new Map<string, number>();
  const frChat: Partial<Record<RegionId, number>> = {};
  let need = 0;
  let served = 0;
  items.forEach((it, i) => {
    need += it.need;
    served += got[i];
    const f = it.need > 0 ? got[i] / it.need : 1;
    if (!it.cell) {
      frChat[it.r] = f;
      return;
    }
    frCell.set(it.cell, (frCell.get(it.cell) ?? 0) + it.n * f);
    cellH.set(it.cell, (cellH.get(it.cell) ?? 0) + it.n);
  });
  for (const [k, h] of cellH) frCell.set(k, h > 0 ? frCell.get(k)! / h : 1);
  const room = Math.max(0, cap - served);
  return { cap, need, served, secRoom: open ? Infinity : room, chatRoom: room, frCell, frChat };
}
export function sellerServing(s: GameStateV2, mix: WorldMix): Map<string, SellerServing> {
  const out = new Map<string, SellerServing>();
  const serveShare = shareRefAt(decimalYear(s)).serving;
  mix.providers.forEach((q, j) => {
    if (q.key === 'player') return;
    const lab = q.key === CHINA_ID ? s.china.lab : s.rivals.find((r) => r.core.id === q.key);
    out.set(q.key, lab
      ? sellerQueue(sellerItems(s, mix, j, q.open), Math.max(0, lab.core.computeOnline * serveShare), q.open)
      : { cap: Infinity, need: 0, served: 0, secRoom: Infinity, chatRoom: Infinity, frCell: new Map(), frChat: {} });
  });
  return out;
}

/** AI spend of one sector in one region ($B/yr, all providers: their AI work-hours × their price per work-hour, as asked)
 *  and the AI work-hours a year. */
export function sectorSpendParts(mix: WorldMix, r: RegionId, sid: SectorId): { spend: Money; workHours: number } {
  const m = mix.sec[r][sid];
  let wk = 0;
  let wkH = 0;
  for (const g of BUYER_GROUP_IDS) {
    const x = m.mk[g];
    if (!x) continue;
    for (let i = 0; i < x.work.length; i++) {
      wkH += x.work[i];
      wk += x.work[i] * x.prices[i];
    }
  }
  return { spend: wk / 1e9, workHours: wkH };
}
/** AI spend of one sector in one region ($B/yr, sectorSpendParts). */
export const sectorSpend = (mix: WorldMix, r: RegionId, sid: SectorId): Money => sectorSpendParts(mix, r, sid).spend;
/** AI spend of one buyer market of a sector in a region ($B/yr, as asked). */
export function marketSpendOf(x: MarketMix): Money {
  let wk = 0;
  for (let i = 0; i < x.work.length; i++) wk += x.work[i] * x.prices[i];
  return wk / 1e9;
}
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

// ───────────────────────────── the player's buyers ─────────────────────────────

/** Usage a product's restraint keeps (safety's restraint outputs: the restriction and the control protocol's Slowdown);
 *  none while the Safety framework holds it (SR-19: it serves nobody until released or overridden). */
const usageKept = (s: GameStateV2, d: Deployment) => (d.held ? 0 : productOut(s, d).usageKept);
/** The share of a product's buyers it keeps: RD-P09 anonymous buyers asked to verify who refuse are lost; its restraint's
 *  usage kept. RD-P07 (DD-03): its tools act inside its offer (coverage, worldfx/serving.ts offerOf), so they reach the
 *  work-hours only through the buyers' choice; no multiplier here. */
const keptShareOf = (s: GameStateV2, d: Deployment) => kycDemandFactor(d) * usageKept(s, d);
/** × on a product's serving need from its restraint: its watcher's and the control protocol's compute (SR-12, SR-13b). */
export const servingOverhead = (s: GameStateV2, d: Pick<Deployment, 'id'>) => 1 + productOut(s, d).monitorSpend + productOut(s, d).controlSpend;

/** A sector product's buyers in one sector × region (its market there): its own buyers' work-hours (`own`) and those of
 *  buyers who came because a rival was full (`inH`), on its lineup (`line`, at this region's prices) by its buyers' tier
 *  mix (`tw`). */
interface PCell { r: RegionId; sid: SectorId; g: BuyerGroupId; own: number; inH: number; line: Offer[]; tw: number[] }
/** A Chat product's users in one region: its own subscribers and free users, and subscribers who came because another app
 *  was full. */
interface CCell { r: RegionId; subs: number; free: number; inSubs: number }

/** One player product: its cells, its monitor factor, and (Chat) its plan and users' days. */
interface Prod {
  d: Deployment;
  mon: number;
  cells: PCell[];
  chat?: { price: number; cost: number; sd: ReturnType<typeof subscriberDay>; fd: ReturnType<typeof freeUserDay>; freeId: string; paidTarget: number; cells: CCell[] };
  away: TurnedAway;
}

/** One player Chat product's side of the consumer market (MARKET-V4 B5): the lab's plan list price (mix.plan, the going rate) at
 *  the product's stance (a 'share' stance takes WIN_SHARE_FRACTION of the margin over a paying user's month's cost at the
 *  standard allowance, as in business), a subscriber's and a free user's day under their allowances, and the free tier's
 *  coverage of consumer chat (what users choose on). D10: reasoning tokens × the model's τ (tokEff). A7: free users run
 *  the product's free tier (the cheapest model in its lineup, chatFreeTier); paying users the main model. */
function chatProductOf(s: GameStateV2, d: Deployment, uses: ReturnType<typeof productUses>, rate: number, list: number) {
  const x = fxOn(productFx(s, d), 'CHAT');
  const ud = decodeUtilNow(s);
  const o = offerOf(s, uses, 'CHAT', { dG: settingsDG(s, d) + x.dG, hMult: x.hMult, markup: 1, rate, ud });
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

/** The player's products and their own buyers (before anyone is turned away): per sector product its work-hours in its own
 *  market of each sector × region (MarketMix.work × the share of buyers it keeps), per Chat product its users per region. */
function playerBuyers(s: GameStateV2, mix: WorldMix, pi: number, deps: Deployment[], offers?: Map<string, Offer>): Map<string, Prod> {
  const prods = new Map<string, Prod>();
  for (const d of deps) prods.set(d.id, { d, mon: servingOverhead(s, d), cells: [], away: noneAway() }); // SR-13b: watcher and control compute billed to serving
  if (pi < 0) return prods;
  for (const r of REGIONS) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    for (const g of BUYER_GROUP_IDS) {
      const x = m.mk[g];
      const p = x?.dep ? prods.get(x.dep) : undefined;
      if (!x || !p) continue;
      // The product's lineup at this region's prices (the mix's; P2: else rebuilt from the product's offer).
      const line = m.playerLines[p.d.id] ?? mix.lineupBy.get(`${p.d.id}|${def.id}`) ?? productLineup(s, p.d, def.id, offers?.get(`${p.d.id}|${def.id}`) ?? productOffer(s, p.d, def.id), productFx(s, p.d));
      p.cells.push({ r, sid: def.id, g, own: x.work[pi] * keptShareOf(s, p.d), inH: 0, line, tw: x.depTierW.length ? x.depTierW : line.map((_, k) => (k === 0 ? 1 : 0)) });
    }
  }
  playerChatUsers(s, mix, pi, deps, prods);
  return prods;
}

/** Chat: the player's users per region (user stock × reach) split between its Chat products by their free tiers (as
 *  the users' app choice, q^CHAT_BETA); the paid share (a stock) gives the subscribers. */
function playerChatUsers(s: GameStateV2, mix: WorldMix, pi: number, deps: Deployment[], prods: Map<string, Prod>) {
  const rate = serveDollarsPerHour(s);
  const offs = deps.filter((d) => d.channel === 'consumer').map((d) => chatProductOf(s, d, productUses(s, d), rate, mix.plan.list[pi] ?? 0));
  const ws = offs.map((x) => Math.pow(Math.max(0, x.freeCover), CHAT_BETA));
  const wsum = ws.reduce((a, b) => a + b, 0) || 1;
  for (const r of REGIONS) {
    const cm = mix.consumer[r];
    const users = (cm.share[pi] ?? 0) * consumerUsers(s, r);
    offs.forEach((x, i) => {
      // RD-B11 (B14) / RD-P07: Chat's tools act once, in the users' app choice (worldfx/mix.ts appeal), not again here.
      const u = ((users * ws[i]) / wsum) * usageKept(s, x.d); // SR-13b: restriction and the control protocol's Slowdown
      const subs = u * cm.paid[pi];
      const p = prods.get(x.d.id)!;
      p.chat ??= { price: x.price, cost: x.cost, sd: x.sd, fd: x.fd, freeId: x.freeId, paidTarget: 0, cells: [] };
      p.chat.paidTarget = cm.paidTarget[pi]; // the last region's (rest of the world), as the card reads it
      p.chat.cells.push({ r, subs, free: u - subs, inSubs: 0 });
    });
  }
}

/** A queue item of the player's: which product, cell and model (sector), or Chat region and paying / free users. */
interface PItem extends QueueItem { p: Prod; cell?: PCell; k: number; partner?: true; chat?: CCell; free?: true }

/** The player's queue items: per sector product, cell and model its buyers' hours (own and those who came from full
 *  rivals alike) and the partner's customers (C7c: X × its own, ranked after the partner's fee); per Chat product and
 *  region its paying users and its free users (rank 0, last). */
function playerItems(s: GameStateV2, prods: Map<string, Prod>): PItem[] {
  const xD = distributionReach(s);
  const keep = 1 - distributionFee(s);
  const items: PItem[] = [];
  for (const p of prods.values()) {
    const partner = xD > 0 && distributes(p.d);
    for (const c of p.cells) {
      for (let k = 0; k < c.line.length; k++) {
        const w = c.tw[k] ?? 0;
        if (!(w > 0)) continue;
        const o = c.line[k];
        const h = (c.own + c.inH) * w;
        const need = ((h * o.hph) / CHIP_HOURS_PER_YEAR) * p.mon;
        const dem = (h * o.price) / 1e9;
        items.push({ p, cell: c, k, need, dem, rank: need > 0 ? (dem * 1e9) / need : 0 });
        if (partner) {
          const hp = c.own * w * xD;
          const np = ((hp * o.hph) / CHIP_HOURS_PER_YEAR) * p.mon;
          const dp = (hp * o.price) / 1e9;
          items.push({ p, cell: c, k, partner: true, need: np, dem: dp, rank: np > 0 ? (dp * keep * 1e9) / np : 0 });
        }
      }
    }
    const ch = p.chat;
    if (ch) for (const c of ch.cells) {
      const n = c.subs + c.inSubs;
      const need = ((n * ch.sd.served) / 24) * p.mon;
      const dem = (n * ch.price * 12) / 1e9;
      items.push({ p, chat: c, k: 0, need, dem, rank: need > 0 ? (dem * 1e9) / need : 0 });
      items.push({ p, chat: c, k: 0, free: true, need: ((c.free * ch.fd.served) / 24) * p.mon, dem: 0, rank: 0 });
    }
  }
  return items;
}

/** The player's serving split (R6): Auto, one queue over every product's items on the pool, spare compute spread over the
 *  products by need; manual, each product its share of the pool (scaled down if the shares add up to more than 100%),
 *  serving its own items in the same order. Per item the compute it gets, and per product its spare compute. */
function playerQueue(s: GameStateV2, prods: Map<string, Prod>, items: PItem[]): { got: number[]; spare: Map<string, number> } {
  const pool = servingPool(s);
  const spare = new Map<string, number>();
  if (s.player.policies.servingAuto) {
    const got = serveQueue(items, pool);
    let left = pool;
    for (const x of got) left -= x;
    const need = new Map<string, number>();
    let needSum = 0;
    items.forEach((x) => {
      need.set(x.p.d.id, (need.get(x.p.d.id) ?? 0) + x.need);
      needSum += x.need;
    });
    for (const p of prods.values()) spare.set(p.d.id, left > 1e-9 ? (needSum > 0 ? (left * (need.get(p.d.id) ?? 0)) / needSum : left / prods.size) : 0);
    return { got, spare };
  }
  const sum = [...prods.values()].reduce((a, p) => a + p.d.servingShare, 0);
  const scale = sum > 1 ? 1 / sum : 1;
  const got = items.map(() => 0);
  for (const p of prods.values()) {
    const idx = items.map((x, i) => (x.p === p ? i : -1)).filter((i) => i >= 0);
    const h = pool * p.d.servingShare * scale;
    const g = serveQueue(idx.map((i) => items[i]), h);
    let used = 0;
    idx.forEach((i, j) => {
      got[i] = g[j];
      used += g[j];
    });
    spare.set(p.d.id, Math.max(0, h - used));
  }
  return { got, spare };
}

// ───────────────────────────── turned away: where they go ─────────────────────────────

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
 *  (a rival or China, B6); the player's products are destinations by their own parts (`prod`), not through `to`.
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

/** Turned-away work-hours of one seller in one sector × region market: how many, what they paid it ($B/yr), and where they
 *  go (Divert). */
interface Away { r: RegionId; sid: SectorId; g: BuyerGroupId; hours: number; dollars: Money; dv: Divert }

/** What one pass of turned-away buyers moves: the room left (H100e) of the other sellers in sectors and in Chat, their
 *  served revenue, the buyers' spend as served, and per (seller, market) the hours each provider took from it. */
interface Book {
  secRoom: number[];
  chatRoom: number[];
  sellerRev: Record<string, Money>;
  spendSec: (r: RegionId, d: Money) => void;
  spendChat: (r: RegionId, d: Money) => void;
  /** key `<seller>|<market seg>|<region>` → hours per provider index (the player's: hours its product took as demand). */
  took: Map<string, number[]>;
}

/** One turned-away cell's hours by destination: per provider what it takes (`take`; a rival with finite room its `ok`
 *  share of what it is asked, the excess to the destinations that took theirs in full), per player product (`takeP`, all
 *  of it) and to no AI. */
function splitAway(a: Away, ok: readonly number[]): { take: number[]; takeP: Record<string, number>; none: number } {
  const take = a.dv.to.map(() => 0);
  let over = 0;
  let full = 0;
  a.dv.to.forEach((x, j) => {
    if (!(x > 0)) return;
    const h = a.hours * x;
    take[j] = h * ok[j];
    over += h * (1 - ok[j]);
    if (ok[j] >= 1) full += h;
  });
  const takeP: Record<string, number> = {};
  for (const id in a.dv.prod) full += takeP[id] = a.hours * a.dv.prod[id];
  let none = a.hours * a.dv.none;
  if (over > 0 && full > 0) {
    const f = 1 + over / full;
    take.forEach((_, j) => {
      if (ok[j] >= 1) take[j] *= f;
    });
    for (const id in takeP) takeP[id] *= f;
  } else none += over;
  return { take, takeP, none };
}

/**
 * The turned-away work-hours of one seller (`self`: a provider index, or the player's product `dep`) in its markets, each
 * with where its buyers go (Away.dv: the market's choice re-run without the seller and the sellers with no room; else no
 * AI). A rival with finite room takes them up to it (the excess: to the destinations that took theirs in full, else no AI);
 * open weights take all; the player's product of the market takes all as buyers of its own (`toPlayer`: they join its
 * queue; it returns what they ask to pay, $B/yr). Books the seller's loss, the takers' revenue and room, the buyers' spend
 * and who took them (Book.took).
 */
function sendAway(
  mix: WorldMix, p: number, sellerKey: string, self: number, dep: string | undefined, aways: Away[], book: Book,
  ta: TurnedAway, toPlayer?: (a: Away, id: string, hours: number) => Money,
) {
  const n = mix.providers.length;
  const rivalHph = (j: number, a: Away) => providerHph(mix.sec[a.r][a.sid], j) / CHIP_HOURS_PER_YEAR;
  const want = new Array<number>(n).fill(0);
  for (const a of aways) for (let j = 0; j < n; j++) if (a.dv.to[j] > 0 && Number.isFinite(book.secRoom[j])) want[j] += a.hours * a.dv.to[j] * rivalHph(j, a);
  const ok = want.map((w, j) => (Number.isFinite(book.secRoom[j]) && w > 0 ? Math.min(1, book.secRoom[j] / w) : 1));
  for (const a of aways) {
    ta.hours += a.hours;
    ta.dollars += a.dollars;
    book.spendSec(a.r, -a.dollars);
    if (self !== p) book.sellerRev[sellerKey] = (book.sellerRev[sellerKey] ?? 0) - a.dollars;
    const x = splitAway(a, ok);
    const tk = getSet(book.took, `${dep ?? sellerKey}|${marketSeg(a.sid, a.g)}|${a.r}`, () => new Array<number>(n).fill(0));
    x.take.forEach((h, j) => {
      if (!(h > 0)) return;
      const key = mix.providers[j].key;
      const dol = (h * mix.sec[a.r][a.sid].prices[j]) / 1e9;
      book.sellerRev[key] = (book.sellerRev[key] ?? 0) + dol;
      book.spendSec(a.r, dol);
      useRoom(book, j, h * rivalHph(j, a), false);
      tk[j] += h;
      addAway(ta, key, h, 0, dol);
    });
    for (const id in x.takeP) {
      const h = x.takeP[id];
      if (!(h > 0) || !toPlayer) continue;
      const dol = toPlayer(a, id, h);
      book.spendSec(a.r, dol);
      tk[p] += h;
      addAway(ta, id, h, 0, dol);
    }
    if (x.none > 0) addAway(ta, 'none', x.none, 0, 0);
  }
}

/** `need` H100e of seller j's compute taken by buyers it took (`chat`: subscribers, on its own compute; else business
 *  hours, which open weights' hosts serve, so they use none of the lab's). */
function useRoom(book: Book, j: number, need: number, chat: boolean) {
  if (!chat && !Number.isFinite(book.secRoom[j])) return;
  if (Number.isFinite(book.secRoom[j])) book.secRoom[j] = Math.max(0, book.secRoom[j] - need);
  if (Number.isFinite(book.chatRoom[j])) book.chatRoom[j] = Math.max(0, book.chatRoom[j] - need);
}

/** The re-run choices of a market's turned-away buyers, memoised per (cell, market, sets left out). */
function diverter(mix: WorldMix, p: number) {
  const memo = new Map<string, Choice | undefined>();
  const memoCh = (k: string, f: () => Choice | undefined) => {
    if (!memo.has(k)) memo.set(k, f());
    return memo.get(k);
  };
  /** Where seller `self` (or the player's product `dep`)'s turned-away buyers in market g of a cell go, the sellers in
   *  `noRoom` left out of both choices. */
  return (r: RegionId, sid: SectorId, g: BuyerGroupId, self: number, dep: string | undefined, noRoom: ReadonlySet<number>): Divert | undefined => {
    const m = mix.sec[r][sid];
    const x = m.mk[g];
    if (!x) return undefined;
    const others = new Set([...noRoom].filter((i) => i !== self));
    const drop = new Set(noRoom);
    if (dep === undefined) drop.add(self);
    const dropDeps = new Set<string>(dep !== undefined ? [dep] : []);
    const ko = [...others].sort().join(',');
    const kd = [...drop].sort().join(',');
    const base = memoCh(`${r}|${sid}|${g}||${ko}`, () => (others.size ? rerunChoice(m, g, p, new Set(), others) : x.ch));
    const alt = memoCh(`${r}|${sid}|${g}|${dep ?? ''}|${kd}`, () => rerunChoice(m, g, p, dropDeps, drop));
    if (!base || !alt) return { to: new Array<number>(mix.providers.length).fill(0), prod: {}, none: 1 };
    return divertOf(base, alt, p, m.rerun.tierDep, dep, dep !== undefined ? p : self);
  };
}

/** A Chat destination of turned-away subscribers: provider `j`, by `w` its target share, `mine` the player's Chat product
 *  (it takes them all as subscribers of its own), `per` the serving (H100e) one subscriber takes from a rival's room. */
interface ChatDest { j: number; w: number; mine?: Prod; per: number }

/** The apps that can take turned-away subscribers of provider `from` in a region: the rivals with room left, and the
 *  player's Chat product (a buyer of its own; not for its own turned-away subscribers). */
function chatDests(mix: WorldMix, p: number, book: Book, playerChat: Prod | undefined, from: number, r: RegionId): ChatDest[] {
  const cm = mix.consumer[r];
  const out: ChatDest[] = [];
  for (let j = 0; j < mix.providers.length; j++) {
    const mine = j === p && from !== p ? playerChat : undefined;
    if (j === from || !(cm.fit[j] > -Infinity) || !(cm.target[j] > 0) || (j === p ? !mine : !(book.chatRoom[j] > 1e-9))) continue;
    out.push({ j, w: cm.target[j], ...(mine ? { mine } : {}), per: cm.servedSub[j] / 24 });
  }
  return out;
}

/** One region's turned-away subscribers of provider `from` (and the plan revenue they were): to the other apps by user
 *  share, a rival's up to its room, the player's Chat product all of them (they join its queue at its price); the rest buy
 *  no AI. */
function chatSpill(mix: WorldMix, p: number, book: Book, playerChat: Prod | undefined, ta: TurnedAway, from: number, r: RegionId, subs: number, dollars: Money) {
  const dests = chatDests(mix, p, book, playerChat, from, r);
  const z = dests.reduce((a, d) => a + d.w, 0);
  ta.subs += subs;
  ta.dollars += dollars;
  book.spendChat(r, -dollars);
  let placed = 0;
  for (const d of dests) {
    const want = (subs * d.w) / z;
    const c = d.mine?.chat?.cells.find((x) => x.r === r);
    const left = book.chatRoom[d.j];
    const fit = d.mine ? (c ? want : 0) : Number.isFinite(left) && d.per > 0 ? Math.min(want, left / d.per) : want;
    if (!(fit > 0)) continue;
    placed += fit;
    if (c) c.inSubs += fit;
    else useRoom(book, d.j, fit * d.per, true);
    const key = d.mine ? d.mine.d.id : mix.providers[d.j].key;
    const dol = (fit * (d.mine ? d.mine.chat!.price : mix.consumer[r].prices[d.j]) * 12) / 1e9;
    book.spendChat(r, dol);
    if (!d.mine) book.sellerRev[key] = (book.sellerRev[key] ?? 0) + dol;
    addAway(ta, key, 0, fit, dol);
  }
  if (subs - placed > 1e-9) addAway(ta, 'none', 0, subs - placed, 0);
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

/** The value at `k`, made and kept if there is none. */
function getSet<K, T>(m: Map<K, T>, k: K, make: () => T): T {
  let v = m.get(k);
  if (v === undefined) m.set(k, (v = make()));
  return v;
}

// ───────────────────────────── the readout ─────────────────────────────

/** What one revenue pass shares between its stages. */
interface Pass {
  s: GameStateV2;
  mix: WorldMix;
  /** The player's provider index (−1: none). */
  p: number;
  prods: Map<string, Prod>;
  sv: Map<string, SellerServing>;
  book: Book;
  divert: ReturnType<typeof diverter>;
}
/** The player's queue as served: per item the compute it got and the share of its need; per product its spare compute;
 *  per sector cell the hours asked and served (partner customers apart) and what the turned-away ones paid ($B/yr). */
interface Served { items: PItem[]; got: number[]; fr: number[]; spare: Map<string, number>; cells: Map<PCell, { asked: number; served: number; dollars: Money }> }

const cellOf = (x: Pass, id: string, r: RegionId, sid: SectorId) => x.prods.get(id)?.cells.find((c) => c.r === r && c.sid === sid);
/** The sellers (not the player) with no room left for buyers turned away by others. */
function noRoomNow(x: Pass): Set<number> {
  const out = new Set<number>();
  x.book.secRoom.forEach((v, j) => {
    if (j !== x.p && !(v > 1e-9)) out.add(j);
  });
  return out;
}

/** Each other seller's market revenue as asked ($B/yr): its work-hours × its prices and its subscribers × its plan. */
function askedRevenue(s: GameStateV2, mix: WorldMix, p: number): Record<string, Money> {
  const out: Record<string, Money> = {};
  mix.providers.forEach((q, j) => {
    if (j === p) return;
    let x = 0;
    for (const r of REGIONS) {
      for (const def of SECTORS) x += providerSectorRevenue(mix, r, def.id, j);
      const cm = mix.consumer[r];
      x += (cm.share[j] * consumerUsers(s, r) * cm.paid[j] * cm.prices[j] * 12) / 1e9;
    }
    out[q.key] = x;
  });
  return out;
}

/** The other sellers short of serving compute turn buyers away first: their business hours to the sellers with room, the
 *  player's product of each market (as buyers of its own) included; their subscribers to the other apps. */
function rivalsTurnAway(x: Pass): Record<string, TurnedAway> {
  const { s, mix, p, book } = x;
  const out: Record<string, TurnedAway> = {};
  const noRoom = noRoomNow(x);
  const chatProd = [...x.prods.values()].find((pr) => pr.chat);
  const toPlayer = (a: Away, id: string, h: number): Money => {
    const c = cellOf(x, id, a.r, a.sid);
    if (!c) return 0;
    c.inH += h;
    let price = 0;
    c.line.forEach((o, k) => (price += (c.tw[k] ?? 0) * o.price));
    return (h * price) / 1e9;
  };
  mix.providers.forEach((q, j) => {
    const v = x.sv.get(q.key);
    if (j === p || !v) return;
    const ta = noneAway();
    const aways = rivalAways(x, j, v, noRoom);
    if (aways.length) sendAway(mix, p, q.key, j, undefined, aways, book, ta, toPlayer);
    for (const r of REGIONS) {
      const cm = mix.consumer[r];
      const subs = consumerUsers(s, r) * (cm.share[j] ?? 0) * (cm.paid[j] ?? 0) * (1 - (v.frChat[r] ?? 1));
      if (!(subs > 1e-9)) continue;
      const dol = (subs * cm.prices[j] * 12) / 1e9;
      book.sellerRev[q.key] = (book.sellerRev[q.key] ?? 0) - dol;
      chatSpill(mix, p, book, chatProd, ta, j, r, subs, dol);
    }
    if (ta.hours || ta.subs) out[q.key] = ta;
  });
  return out;
}

/** A rival's (provider j's) turned-away work-hours per sector × region market and where they go (`noRoom` the sellers left
 *  out of the re-run). */
function rivalAways(x: Pass, j: number, v: SellerServing, noRoom: ReadonlySet<number>): Away[] {
  const aways: Away[] = [];
  for (const [key, f] of v.frCell) {
    if (!(1 - f > 1e-9)) continue;
    const [r, sid] = key.split('|') as [RegionId, SectorId];
    const m = x.mix.sec[r][sid];
    for (const g of BUYER_GROUP_IDS) {
      const hours = (m.mk[g]?.work[j] ?? 0) * (1 - f);
      const dv = hours > 0 ? x.divert(r, sid, g, j, undefined, noRoom) : undefined;
      if (dv) aways.push({ r, sid, g, hours, dollars: (hours * m.prices[j]) / 1e9, dv });
    }
  }
  return aways;
}

/** The player's one queue, over its own buyers and those who came from full rivals alike. */
function playerServes(x: Pass): Served {
  const items = playerItems(x.s, x.prods);
  const { got, spare } = playerQueue(x.s, x.prods, items);
  const fr = items.map((it, i) => (it.need > 0 ? got[i] / it.need : 1));
  const cells = new Map<PCell, { asked: number; served: number; dollars: Money }>();
  items.forEach((it, i) => {
    if (!it.cell || it.partner) return;
    const h = (it.cell.own + it.cell.inH) * (it.cell.tw[it.k] ?? 0);
    const e = getSet(cells, it.cell, () => ({ asked: 0, served: 0, dollars: 0 }));
    e.asked += h;
    e.served += h * fr[i];
    e.dollars += it.dem * (1 - fr[i]);
  });
  return { items, got, fr, spare, cells };
}

/** The player's turned-away buyers: work-hours to the other sellers with room left (its other products sell in other
 *  markets), paying users to the other apps with room left. */
function playerTurnsAway(x: Pass, q: Served) {
  const noRoom = noRoomNow(x);
  for (const pr of x.prods.values()) {
    const aways: Away[] = [];
    for (const c of pr.cells) {
      const e = q.cells.get(c);
      if (!e || !(e.asked - e.served > 1e-6)) continue;
      const dv = x.divert(c.r, c.sid, c.g, x.p, pr.d.id, noRoom);
      if (dv) aways.push({ r: c.r, sid: c.sid, g: c.g, hours: e.asked - e.served, dollars: e.dollars, dv });
    }
    if (aways.length) sendAway(x.mix, x.p, pr.d.id, x.p, pr.d.id, aways, x.book, pr.away);
  }
  q.items.forEach((it, i) => {
    if (!it.chat || it.free || !(1 - q.fr[i] > 1e-9)) return;
    const subs = (it.chat.subs + it.chat.inSubs) * (1 - q.fr[i]);
    if (subs > 0) chatSpill(x.mix, x.p, x.book, undefined, it.p.away, x.p, it.chat.r, subs, it.dem * (1 - q.fr[i]));
  });
}

/** Buyer shares on served hours (what the stores' targets are read at). The player's in each market it sells in:
 *  min(target, its work × its served share × (served + spare) ÷ served ÷ its work at a share of 1), the released share to
 *  the sellers that took its buyers; then each rival short of compute: min(target, its work × its served share there ÷ its
 *  work at a share of 1), released to those that took its buyers (the player's product by the part it served); then Chat
 *  (chatTargets). */
function servedTargets(x: Pass, q: Served): ServedTargets {
  const { mix, p } = x;
  const out: ServedTargets = { sec: { US: {}, CN: {}, ROW: {} }, consumer: {} };
  const used = new Map<string, number>();
  q.items.forEach((it, i) => used.set(it.p.d.id, (used.get(it.p.d.id) ?? 0) + q.got[i]));
  for (const pr of x.prods.values()) for (const c of pr.cells) {
    const e = q.cells.get(c);
    const m = mix.sec[c.r][c.sid].mk[c.g];
    if (!e || !m || !(e.asked > 0)) continue;
    const u = used.get(pr.d.id) ?? 0;
    const kap = (e.served / e.asked) * (u > 0 ? (u + (q.spare.get(pr.d.id) ?? 0)) / u : 1);
    const tp = Math.min(m.target[p], servedShare(m, p, kap));
    const seg = marketSeg(c.sid, c.g);
    if (tp < m.target[p] - 1e-9) out.sec[c.r][seg] = shiftTarget(m.target, p, tp, x.book.took.get(`${pr.d.id}|${seg}|${c.r}`));
  }
  mix.providers.forEach((pq, j) => {
    const v = x.sv.get(pq.key);
    if (j !== p && v) for (const [key, f] of v.frCell) if (1 - f > 1e-9) rivalTargets(x, q, out, pq.key, j, key, f);
  });
  chatTargets(mix, p, q.items, q.fr, x.sv, out);
  return out;
}

/** The buyer share of the market `m` that provider i's work there is when it serves the share `f` of it: its work × f ÷ its
 *  work at a buyer share of 1 (MarketMix.perShare; with none, its choice target: no store, nothing to release). */
function servedShare(m: MarketMix, i: number, f: number): number {
  let full = 0;
  for (const x of m.perShare[i]) full += x;
  return full > 0 ? (m.work[i] * f) / full : m.target[i];
}

/** servedTargets for a rival `key` (provider j) serving the share `f` of its work-hours in one sector × region `cell`. */
function rivalTargets(x: Pass, q: Served, out: ServedTargets, key: string, j: number, cell: string, f: number) {
  const [r, sid] = cell.split('|') as [RegionId, SectorId];
  for (const g of BUYER_GROUP_IDS) {
    const mk = x.mix.sec[r][sid].mk[g];
    if (!mk || !(mk.work[j] > 0)) continue;
    const seg = marketSeg(sid, g);
    const t = out.sec[r][seg] ?? mk.target;
    const tj = Math.min(t[j], servedShare(mk, j, f));
    if (!(tj < t[j] - 1e-9)) continue;
    const tk = x.book.took.get(`${key}|${seg}|${r}`)?.slice();
    if (tk && x.p >= 0) {
      // The player's product took them as buyers; it keeps the part its queue served.
      const c = mk.dep ? cellOf(x, mk.dep, r, sid) : undefined;
      const e = c ? q.cells.get(c) : undefined;
      tk[x.p] *= e && e.asked > 0 ? e.served / e.asked : 0;
    }
    out.sec[r][seg] = shiftTarget(t, j, tj, tk);
  }
}

/** A product's sums over its queue items. */
interface Tally {
  demand: Money; revenue: Money; need: number; used: number; hours: number; served: number; cost: Money; capped: Money;
  pDem: Money; pRev: Money; pNeed: number; pGot: number;
  needPaid: number; needFree: number; gotFree: number; subs: number; users: number; limitSubs: number; limitFree: number; tokPaid: number; tokFree: number;
  tiers: TierRevenue[]; tok: number[];
}
const tally0 = (nT: number): Tally => ({
  demand: 0, revenue: 0, need: 0, used: 0, hours: 0, served: 0, cost: 0, capped: 0, pDem: 0, pRev: 0, pNeed: 0, pGot: 0,
  needPaid: 0, needFree: 0, gotFree: 0, subs: 0, users: 0, limitSubs: 0, limitFree: 0, tokPaid: 0, tokFree: 0,
  tiers: Array.from({ length: nT }, () => ({ hours: 0, dem: 0, served: 0, needH100e: 0, servedH100e: 0 })), tok: new Array<number>(nT).fill(0),
});
/** Add one sector queue item (a model's hours in a cell; the partner's customers apart) to a product's sums. */
function tallySector(s: GameStateV2, a: Tally, it: PItem, g: number, f: number) {
  const c = it.cell!;
  const o = c.line[it.k];
  const h = (it.partner ? c.own * distributionReach(s) : c.own + c.inH) * (c.tw[it.k] ?? 0);
  a.tok[it.k] += h * f * o.tok;
  if (it.partner) return;
  const t = a.tiers[it.k];
  t.hours += h;
  t.dem += it.dem;
  t.served += h * f;
  t.needH100e += it.need;
  t.servedH100e += g;
  a.hours += h;
  a.served += h * f;
  a.cost += (h * o.cost) / 1e9;
  // The dollars of models at the value cap (the value of an hour at the model's level).
  if (o.price >= wagePerHour(c.sid, c.r) * Math.pow(levelValueG(c.sid), levelOfCover(o.a)) * (1 - 1e-9)) a.capped += it.dem;
}
/** Add one Chat queue item (a region's paying or free users) to a product's sums. */
function tallyChat(a: Tally, it: PItem, ch: NonNullable<Prod['chat']>, g: number, f: number) {
  const c = it.chat!;
  if (it.free) {
    a.needFree += it.need;
    a.gotFree += g;
    a.users += c.free;
    a.limitFree += c.free * ch.fd.atLimit;
    a.tokFree += c.free * ch.fd.tokens * f;
    return;
  }
  const n = c.subs + c.inSubs;
  a.needPaid += it.need;
  a.subs += n;
  a.users += n;
  a.limitSubs += n * ch.sd.atLimit;
  a.tokPaid += n * ch.sd.tokens * f;
  a.cost += (n * ch.cost * 12) / 1e9;
}

/** One product's readout from the queue as served. */
function productRevenue(s: GameStateV2, pr: Prod, q: Served): DeploymentRevenue {
  const d = pr.d;
  const a = tally0(pr.cells.reduce((m, c) => Math.max(m, c.line.length), 0));
  q.items.forEach((it, i) => {
    if (it.p !== pr) return;
    const g = q.got[i];
    a.demand += it.dem;
    a.revenue += it.dem * q.fr[i];
    a.need += it.need;
    a.used += g;
    if (it.partner) {
      a.pDem += it.dem;
      a.pRev += it.dem * q.fr[i];
      a.pNeed += it.need;
      a.pGot += g;
    }
    if (it.cell) tallySector(s, a, it, g, q.fr[i]);
    else if (pr.chat) tallyChat(a, it, pr.chat, g, q.fr[i]);
  });
  const sp = q.spare.get(d.id) ?? 0;
  const h = a.used + sp;
  const chat = pr.chat;
  return {
    id: d.id, channel: d.channel, demand: a.demand, capacity: a.revenue + (a.need > 0 ? (sp * a.demand) / a.need : 0), revenue: a.revenue,
    bound: a.demand <= 1e-6 ? 'demand' : a.need > h * 1.0001 ? 'capacity' : 'quality',
    servingH100e: h, needH100e: a.need, cutH100e: Math.max(0, a.need - a.used),
    hours: a.hours, served: a.served, costPerHour: a.hours > 0 ? (a.cost * 1e9) / a.hours : 0, pricePerHour: a.hours > 0 ? ((a.demand - a.pDem) * 1e9) / a.hours : 0,
    valueCapped: a.demand > 0 ? a.capped / a.demand : 0,
    atLimit: a.subs > 0 ? a.limitSubs / a.subs : 0, freeAtLimit: a.users > a.subs ? a.limitFree / (a.users - a.subs) : 0,
    servedBy: servedByModel(s, pr, a), turnedAway: pr.away,
    ...(chat ? {
      users: a.users, subs: a.subs, subCost: chat.cost, subPrice: chat.price, paidTarget: chat.paidTarget, needPaid: a.needPaid, needFree: a.needFree, cutFree: Math.max(0, a.needFree - a.gotFree),
    } : { tiers: a.tiers }),
    ...(a.pNeed > 0 || a.pDem > 0 ? { partner: { demand: a.pDem, revenue: a.pRev, needH100e: a.pNeed, servedH100e: a.pGot } } : {}),
  };
}

/** RD-P10: output tokens a day each model of a product serves: Chat's paying users on the main model and free users on
 *  the free tier; a sector product's served work-hours (and its partner's customers) × each model's output tokens per
 *  work-hour. Spare compute serves nobody. */
function servedByModel(s: GameStateV2, pr: Prod, a: Tally): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (id: string, tokens: number) => {
    if (tokens > 0 && versionById(s, id)) out[id] = (out[id] ?? 0) + tokens;
  };
  if (pr.chat) {
    add(pr.d.versionId, a.tokPaid);
    add(pr.chat.freeId, a.tokFree);
    return out;
  }
  const ids = [pr.d.versionId, ...lineupVersions(s, pr.d).map((v) => v.id)];
  a.tok.forEach((x, k) => {
    if (ids[k]) add(ids[k], x / 365);
  });
  return out;
}

/** Full revenue computation (pure; the system applies it). In order: the player's buyers; the other sellers' queues and
 *  where their turned-away buyers go (the player's products among them); the player's queue; where its turned-away buyers
 *  go; the buyer shares on served hours; the readouts. `offers` (P2): the mix's own player offers when the state
 *  has not changed since it was computed. */
export function revenueReadout(s: GameStateV2, mix: WorldMix = worldMix(s), offers?: Map<string, Offer>): RevenueReadout {
  const p = mix.providers.findIndex((q) => q.key === 'player');
  const marketSpend = { US: 0, CN: 0, ROW: 0 } as Record<RegionId, Money>;
  const consumerSpendR = { US: 0, CN: 0, ROW: 0 } as Record<RegionId, Money>;
  for (const r of REGIONS) {
    for (const def of SECTORS) marketSpend[r] += sectorSpend(mix, r, def.id);
    consumerSpendR[r] = consumerSpend(s, mix, r);
  }
  const sv = sellerServing(s, mix);
  const x: Pass = {
    s, mix, p, prods: playerBuyers(s, mix, p, paidDeployments(s), offers), sv, divert: diverter(mix, p),
    book: {
      secRoom: mix.providers.map((q, j) => (j === p ? 0 : (sv.get(q.key)?.secRoom ?? Infinity))),
      chatRoom: mix.providers.map((q, j) => (j === p ? 0 : (sv.get(q.key)?.chatRoom ?? Infinity))),
      sellerRev: askedRevenue(s, mix, p),
      spendSec: (r, d) => (marketSpend[r] = Math.max(0, marketSpend[r] + d)),
      spendChat: (r, d) => (consumerSpendR[r] = Math.max(0, consumerSpendR[r] + d)),
      took: new Map(),
    },
  };
  const rivalAway = rivalsTurnAway(x);
  const q = playerServes(x);
  playerTurnsAway(x, q);
  const served = servedTargets(x, q);
  const deps = [...x.prods.values()].map((pr) => productRevenue(s, pr, q));
  const turnedAway = noneAway();
  for (const d of deps) {
    const t = d.turnedAway;
    turnedAway.hours += t.hours;
    turnedAway.subs += t.subs;
    turnedAway.dollars += t.dollars;
    for (const k in t.to) addAway(turnedAway, k, t.to[k].hours, t.to[k].subs, t.to[k].dollars);
  }
  const sum = (f: (d: DeploymentRevenue) => number) => deps.reduce((a, d) => a + f(d), 0);
  return {
    deps, total: sum((d) => d.revenue), demand: sum((d) => d.demand), capacity: sum((d) => d.capacity), marketSpend, consumerSpend: consumerSpendR,
    turnedAway, rivalAway, sellerRev: x.book.sellerRev, served, partnerRevenue: sum((d) => d.partner?.revenue ?? 0),
  };
}

/** MK-7, B6: Chat's user-stock targets on served users per region: the player's (its subscribers served) and each
 *  rival short of compute (min(target, stock × its served share)). */
function chatTargets(mix: WorldMix, p: number, items: PItem[], fr: number[], sv: Map<string, SellerServing>, servedT: ServedTargets) {
  for (const r of REGIONS) {
    let sub = 0;
    let got = 0;
    items.forEach((x, i) => {
      if (!x.chat || x.free || x.chat.r !== r) return;
      sub += x.chat.subs;
      got += x.chat.subs * fr[i];
    });
    const cm = mix.consumer[r];
    let t = cm.target;
    let moved = false;
    if (p >= 0 && sub > 0 && got < sub * (1 - 1e-9)) {
      const tp = Math.min(t[p], cm.share[p] * (got / sub));
      if (tp < t[p] - 1e-9) {
        t = shiftTarget(t, p, tp, undefined);
        moved = true;
      }
    }
    mix.providers.forEach((q, j) => {
      const f = sv.get(q.key)?.frChat[r];
      if (j === p || f === undefined || !(1 - f > 1e-9)) return;
      const tj = Math.min(t[j], cm.share[j] * f);
      if (tj < t[j] - 1e-9) {
        t = shiftTarget(t, j, tj, undefined);
        moved = true;
      }
    });
    if (moved) servedT.consumer[r] = t;
  }
}

/** Revenue rate ($B/yr) of a deployment, as last computed by the revenue system. */
export function revenueOf(s: GameStateV2, deploymentId: string): Money {
  return s.player.deployments.find((d) => d.id === deploymentId)?.revenueRate ?? 0;
}

/** Market revenue ($B/yr) of provider index i in a sector and region, as asked: its AI work-hours there × its price per
 *  work-hour. */
export function providerSectorRevenue(mix: WorldMix, r: RegionId, sid: SectorId, i: number): Money {
  const m = mix.sec[r][sid];
  return m.share[i] ? (m.work[i] * m.prices[i]) / 1e9 : 0;
}
/** Market revenue ($B/yr) a non-player lab earns from its public models (WS4 uses it for rival finance): as served at the
 *  last revenue tick (WorldFxState.servedRev); before the first, as asked (its AI work-hours at its prices, consumer
 *  subscribers at its price). */
export function labMarketRevenue(s: GameStateV2, lab: LabId, mix: WorldMix = worldMix(s)): Money {
  const served = s.world.fx.servedRev?.[lab];
  if (served !== undefined) return served;
  const i = mix.providers.findIndex((p) => p.key === lab);
  if (i < 0) return 0;
  let x = 0;
  for (const r of REGIONS) {
    for (const def of SECTORS) x += providerSectorRevenue(mix, r, def.id, i);
    const cm = mix.consumer[r];
    x += (cm.share[i] * consumerUsers(s, r) * cm.paid[i] * cm.prices[i] * 12) / 1e9;
  }
  return x;
}

/** revenue (60, daily): every seller's buyers through its serving queue → the player's revenueRate per product; books
 *  revenue/365 ONCE through the finance ledger (kind 'revenue'); moves every market's store, Chat's stocks and the list
 *  prices toward their targets on served hours (V4.2) and records the other sellers' served revenue. WS3's opex system derives revenueRun (30-day
 *  smoothing of Σ revenueRate) from it. */
export const revenueSystem: EngineSystem = {
  id: 'revenue', owner: 'WS5', cadence: 'daily', order: 60, system: 'products',
  run(s, ctx) {
    applyRevenue(s, ctx);
  },
};

/** Write one product's readout onto its deployment (`x` undefined: it earned nothing today). */
/** Serving compute cost of a product ($B/yr): the H100e it uses (served, up to its need) at the rental price. */
export function servingCostOf(s: GameStateV2, x: Pick<DeploymentRevenue, 'servingH100e' | 'needH100e'>): Money {
  return (Math.min(x.servingH100e, x.needH100e) * serveDollarsPerHour(s) * CHIP_HOURS_PER_YEAR) / 1e9;
}

function recordProduct(s: GameStateV2, ctx: SystemCtx, d: Deployment, x: DeploymentRevenue | undefined) {
  if (!x) {
    if (d.revenueRate !== undefined) d.revenueRate = 0;
    if (d.servedTokensDay !== undefined) d.servedTokensDay = 0;
    if (d.servedBy !== undefined) d.servedBy = {};
    if (d.partnerRate !== undefined) d.partnerRate = 0;
    return;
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
  if (ctx.day % 7 === 0) {
    const h = (d.hist ??= { rev: [], profit: [], vol: [] });
    h.rev.push(d.revenueRate);
    h.profit.push(Math.round((x.revenue - servingCostOf(s, x)) * 1e4) / 1e4);
    h.vol.push(Math.round(x.users ?? x.served));
  }
  // Auto: the share it actually gets (the manual starting point reads it; RD-P10: incidents read servedBy, not this).
  if (s.player.policies.servingAuto) {
    const pool = servingPool(s);
    d.servingShare = pool > 0 ? x.servingH100e / pool : 0;
  }
}

export function applyRevenue(s: GameStateV2, ctx: SystemCtx): RevenueReadout {
  const fresh = !ctx.memo.has('WS5:mix'); // computed just now: nothing has changed since, so its offers can be reused
  const mix = worldMix(s, ctx);
  const rd = revenueReadout(s, mix, fresh ? mix.offerBy : undefined);
  const byId = new Map(rd.deps.map((x) => [x.id, x]));
  let top: DeploymentRevenue | undefined;
  for (const d of s.player.deployments) {
    const x = byId.get(d.id);
    recordProduct(s, ctx, d, x);
    if (x && (!top || x.revenue > top.revenue)) top = x;
  }
  if (rd.total > 0) bookCash(s, ctx, rd.total / 365, 'revenue', 'revenue', top ? `${top.channel} ${top.bound}-bound` : undefined);
  revenueToParent(s, ctx, rd.total / 365); // a division's revenue goes to the parent (R9)
  // MK-7: the stores and Chat's stocks toward their targets on served hours; the other sellers' revenue as served.
  advanceStocks(s, mix, undefined, rd.served);
  const served: Record<string, number> = {};
  for (const k in rd.sellerRev) served[k] = Math.max(0, Number(rd.sellerRev[k].toPrecision(6)));
  s.world.fx.servedRev = served;
  return rd;
}
