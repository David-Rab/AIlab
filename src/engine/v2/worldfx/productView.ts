// Product readouts and live-edit previews (STRUCTURE §4.4, BUILD-PLAN R6; mockup v3-products). Owner: WS5.
//
// Per product: revenue, customers (B2: its share of the segment, where it is heading, the speed and days to converge; a
// business product its share of the AI work, Chat its user stock and weekly users), the best rival product's share, binding cause, serving need / served / cut, run cost, cost and price
// per work-hour (Chat: per subscriber-month) and margin, monitor overhead and catch rate (model v3 V4.2). A live edit is
// previewed by recomputing the market mix and revenue on a copy of the state with the edited product (pure; the edit
// itself applies at the next tick, D7), so the preview shows what the next tick will compute.
import { TOOL_LAG_DAYS, enablerNeed, type WorkScope } from '../../../data/v2/features';
import { PRODUCT_TOOL_BY_ID, type ProductToolDef, type ProductToolId } from '../../../data/v2/tools';
import { REGIONS, SECTORS } from '../../../data/v2/sectors';
import { WORK_TYPES, type WorkTypeId } from '../../../data/v2/workTypes';
import { productOut } from '../core/restraint';
import { withRestraintOut } from '../safety/restraintOut';
import { monitorRead } from '../safety/actTable';
import { featureUpkeepTW } from '../departments/build';
import { versionById } from '../models/labs';
import { lineupVersions } from './serving';
import { flopPerToken, workFit } from '../departments/workfit';
import { REFERENCE_BASE } from '../../../data/v2/runDesign';
import { CHAT_USER_TAU, CONSUMER_MKT, TAU_WORK } from '../../../data/v2/serving';
import type { Deployment, GameStateV2, Money, RegionId, SectorId } from '../types';
import { BUYER_GROUP_IDS, GROUP_CHANNEL, inheritGoing, paidDeployments, storesAtYearMean, worldMix, yearMeanChat, yearMeanPrices, type TierKind, type WorldMix } from './mix';
import { consumerSpend, consumerUsers, marketSpendOf, revenueReadout, servingCostOf, type DeploymentRevenue, type RevenueReadout, type TurnedAway } from './revenue';

export interface ProductRead {
  id: string;
  channel: Deployment['channel'];
  revenue: Money;
  demand: Money;
  /** Your share of the segment's spend, and the best rival product's. */
  share: number;
  rival?: { name: string; share: number };
  bound: NonNullable<Deployment['demandBound']>;
  needH100e: number;
  servedH100e: number;
  cutH100e: number;
  /** Unserved demand ($B/yr). */
  unserved: Money;
  /** MK-7: buyers turned away for want of serving compute and where they went (revenue.ts TurnedAway). */
  turnedAway: TurnedAway;
  /** Serving compute cost ($B/yr) at the rental price of an H100e. */
  runCost: Money;
  /** Cost and price per work-hour ($; Chat: per subscriber-month), margin 1 − cost/price, share sold at the value cap,
   *  AI work-hours a year its buyers ask for and that it serves (sector products), users and subscribers (Chat). */
  cost: number;
  price: number;
  margin: number;
  valueCapped: number;
  hours: number;
  served: number;
  users?: number;
  subs?: number;
  monitorOverhead: number;
  catchRate: number;
  /** B1 / MK-6: its price ÷ serving cost per billed hour (sector products), and its serving economics by source. */
  markup: number;
  econ: ProductEcon;
  /** B2: its share of the segment now vs where it is heading, and the speed. */
  cust: CustomerView;
  /** TIERS (sector products): the lineup, one row per tier (worldfx/serving.ts productLineup order). */
  lineup?: LineupRow[];
}

/** TIERS / RD-P01a: one real model of a sector product's lineup (`id` its version). `gap` OOM of its work fit (SWE)
 *  below the main model's; `ratio` its FLOP per token ÷ the main model's (its price per token ÷ the main model's at the
 *  product's markup); `price` $ per work-hour (demand-weighted; for a model that sells nothing, the main model's × ratio);
 *  `hours` the work-hours a year it serves and `share` its part of the product's served work-hours; `need` its buyers'
 *  serving need and `servedH100e` what the queue gives them (H100e incl. the monitor). */
export interface LineupRow { kind: TierKind; id: string; name: string; params: number; ratio: number; gap: number; hours: number; share: number; price: number; need: number; servedH100e: number }

/** TIERS: the lineup rows of a sector product from its revenue readout. */
function lineupRows(s: GameStateV2, d: Deployment, x: DeploymentRevenue): LineupRow[] | undefined {
  if (d.channel === 'consumer') return undefined;
  const v = versionById(s, d.versionId);
  if (!v) return undefined;
  const nT = v.params ?? s.player.models.bases.find((b) => b.id === v.baseId)?.params ?? REFERENCE_BASE.params;
  const rows: Omit<LineupRow, 'hours' | 'share' | 'price' | 'need' | 'servedH100e'>[] = [{ kind: 'model', id: v.id, name: v.name, params: nT, ratio: 1, gap: 0 }];
  // RD-P01a: then the product's real lineup entries (no phantom students).
  for (const m of lineupVersions(s, d)) {
    const nM = m.params ?? s.player.models.bases.find((b) => b.id === m.baseId)?.params ?? REFERENCE_BASE.params;
    rows.push({ kind: 'mini', id: m.id, name: m.name, params: nM, ratio: flopPerToken(s, m) / flopPerToken(s, v), gap: workFit(s, v, 'SWE').fit - workFit(s, m, 'SWE').fit });
  }
  const t = x.tiers ?? [];
  const H = t.reduce((a, y) => a + y.served, 0);
  const p0 = t[0] && t[0].hours > 0 ? (t[0].dem * 1e9) / t[0].hours : x.pricePerHour;
  return rows.map((r, k) => {
    const y = t[k];
    const asked = y?.hours ?? 0;
    const hours = y?.served ?? 0;
    return { ...r, hours, share: H > 0 ? hours / H : k === 0 ? 1 : 0, price: asked > 0 ? (y!.dem * 1e9) / asked : p0 * r.ratio, need: y?.needH100e ?? 0, servedH100e: y?.servedH100e ?? 0 };
  });
}

/** B2 (product card): per (region, segment) the player's share now and where it is heading: in a business market its share
 *  of the AI work (the stores) and of their targets, moving at TAU_WORK (worldfx/adoption.ts); in Chat its user stock and
 *  the users' choice, at CHAT_USER_TAU. Aggregated over the segments the product sells into, weighted by their spend. */
export interface CustomerSeg {
  r: RegionId;
  seg: SectorId | 'consumer';
  /** Spend weight in the product's segment. */
  w: number;
  stock: number;
  target: number;
  /** Time constant (days). */
  tauDays: number;
}
export interface CustomerView {
  /** Spend-weighted share now and where it is heading. */
  stock: number;
  target: number;
  /** Chat: weekly users (stock) and the users at the target share. */
  users?: number;
  usersTarget?: number;
  /** Time constants (days) by speed class and their spend weight, largest weight first. */
  taus: { days: number; w: number }[];
  /** Days until the spend-weighted gap to the target is within CONVERGED, if the target held: 0 = at target,
   *  Infinity = more than 3 years. */
  days: number;
  /** Segments with the largest weighted gap (up to 4). */
  movers: CustomerSeg[];
  /** UB-A (PRODUCTS drawer): per segment (sector, or consumer) over the regions, spend-weighted, largest spend first. */
  bySeg: { seg: SectorId | 'consumer'; w: number; stock: number; target: number }[];
}
/** The stock counts as at its target within half a percentage point (spend-weighted gap) [D]. */
export const CONVERGED = 0.005;

/** Days until Σ w·|target − stock|·e^(−t/τ) ≤ CONVERGED (bisection; each segment's gap closes exponentially). */
function convergeDays(segs: CustomerSeg[]): number {
  const W = segs.reduce((a, x) => a + x.w, 0) || 1;
  const gap = (t: number) => segs.reduce((a, x) => a + x.w * Math.abs(x.target - x.stock) * Math.exp(-t / x.tauDays), 0) / W;
  if (gap(0) <= CONVERGED) return 0;
  const MAX = 3 * 365;
  if (gap(MAX) > CONVERGED) return Infinity;
  let lo = 0;
  let hi = MAX;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (gap(m) > CONVERGED) lo = m; else hi = m;
  }
  return Math.ceil(hi);
}

/** The player's customer view over a product's segments. */
function customerOf(segs: CustomerSeg[]): CustomerView {
  const W = segs.reduce((a, x) => a + x.w, 0);
  const n = W > 0 ? segs : segs.map((x) => ({ ...x, w: 1 }));
  const Wn = n.reduce((a, x) => a + x.w, 0) || 1;
  const stock = n.reduce((a, x) => a + x.w * x.stock, 0) / Wn;
  const target = n.reduce((a, x) => a + x.w * x.target, 0) / Wn;
  const tm = new Map<number, number>();
  for (const x of n) tm.set(x.tauDays, (tm.get(x.tauDays) ?? 0) + x.w / Wn);
  const taus = [...tm].map(([days, w]) => ({ days, w })).sort((a, b) => b.w - a.w);
  const movers = n.filter((x) => Math.abs(x.target - x.stock) > 1e-4)
    .sort((a, b) => b.w * Math.abs(b.target - b.stock) - a.w * Math.abs(a.target - a.stock)).slice(0, 4);
  const bm = new Map<string, { seg: SectorId | 'consumer'; w: number; a: number; b: number }>();
  for (const x of n) {
    const e = bm.get(x.seg) ?? { seg: x.seg, w: 0, a: 0, b: 0 };
    e.w += x.w; e.a += x.w * x.stock; e.b += x.w * x.target;
    bm.set(x.seg, e);
  }
  const bySeg = [...bm.values()].map((e) => ({ seg: e.seg, w: e.w / Wn, stock: e.w > 0 ? e.a / e.w : 0, target: e.w > 0 ? e.b / e.w : 0 })).sort((a, b) => b.w - a.w);
  return { stock, target, taus, days: convergeDays(n), movers, bySeg };
}

const TAU_DAYS = { consumer: CHAT_USER_TAU * 365, business: TAU_WORK * 365 };

/** B2: a feature's typed effects for the product card, with units. */
export type FeatureKind = 'enabler' | 'horizon' | 'scaffold';
export interface FeatureLine {
  kind: FeatureKind;
  /** The effect with units ("skill ×2.00 effective compute", "horizon ×1.3", "+15% reachable work"). */
  effect: string;
  /** Token multiplier (scaffolds: every token); 1 = none. */
  tokens: number;
  /** Where it applies on the product side. */
  where: string;
  /** Whether it acts on the product asked about (a Chat-user enabler does nothing on API). */
  here: boolean;
}
export interface FeatureView {
  kinds: FeatureKind[];
  lines: FeatureLine[];
  /** Short effect for the card row ("skill ×2.0 · serving cost ×3"): the widest effect that acts on this product. */
  short: string;
  /** Internal agents' work types it also applies to once built (names); empty = none. */
  internal: string[];
  /** C2: engineers' upkeep once built, team-weeks per week: in use, and built but in use nowhere (keep-alive; equal to
   *  `upkeepTW` for a feature that helps the internal agents, which is always in use).  */
  upkeepTW: number;
  idleTW: number;
}
const SECTOR_SHORT: Partial<Record<SectorId, string>> = { SOFT: 'Software & IT', OFFICE: 'Admin', FIN: 'Finance', LEGAL: 'Legal', MEDIA: 'Media', SCI: 'Science', GOV: 'Government', MIL: 'Military' };
/** The internal agents' work types (departments/workfit.ts labour slots). */
const INTERNAL_WT: WorkTypeId[] = ['SWE', 'EXP', 'IDEAS', 'SAF_EXP'];
const isWt = (x: string): x is WorkTypeId => x in WORK_TYPES;
function scopeText(w: WorkScope): string {
  if (w === 'all') return 'all work';
  const xs = w.filter((x) => !isWt(x)).map((x) => (x === 'CHAT' ? 'Chat' : SECTOR_SHORT[x as SectorId] ?? x));
  return xs.length ? xs.join(', ') : 'internal work only';
}
const internalOf = (w: WorkScope): WorkTypeId[] => (w === 'all' ? INTERNAL_WT : INTERNAL_WT.filter((x) => w.includes(x)));
const mult = (x: number) => `×${Number.isInteger(x) ? x : x.toFixed(1)}`;

/** Typed effects of a product tool on a product channel, with units (output only: the effects themselves are applied in
 *  serving.ts). Chat sells only to consumers, the other products only to sectors. */
export function featureView(f: ProductToolDef, channel?: Deployment['channel']): FeatureView {
  const lines: FeatureLine[] = [];
  let short = { w: -1, text: '' };
  const internal = new Set<WorkTypeId>();
  const chat = channel === 'consumer';
  const scoped = (w: WorkScope) => !channel || w === 'all' || w.some((x) => (x === 'CHAT' ? chat : !isWt(x) && !chat));
  const push = (l: Omit<FeatureLine, 'here'>, here: boolean, sh: string, weight: number) => {
    lines.push({ ...l, here });
    if (here && weight > short.w) short = { w: weight, text: sh };
  };
  for (const fx of f.fx) {
    if (fx.kind === 'scaffold') {
      push({ kind: 'scaffold', effect: `skill ×${(10 ** fx.dG).toFixed(2)} effective compute`, tokens: fx.tokens, where: scopeText(fx.work) }, scoped(fx.work), `skill ×${(10 ** fx.dG).toFixed(1)}${fx.tokens !== 1 ? ` · serving cost ${mult(fx.tokens)}` : ''}`, fx.dG);
      for (const x of internalOf(fx.work)) internal.add(x);
    } else if (fx.kind === 'horizon') {
      push({ kind: 'horizon', effect: `horizon ${mult(fx.mult)}`, tokens: 1, where: scopeText(fx.work) }, scoped(fx.work), `${mult(fx.mult)} longer tasks`, Math.log10(fx.mult));
      for (const x of internalOf(fx.work)) internal.add(x);
    } else {
      // RD-P07: a tool: Chat appeal in the users' app choice; in the sectors it lists, the tasks needing it (coverage).
      const need = `${Math.round(enablerNeed(fx.share) * 100)}%`;
      if (fx.consumer) push({ kind: 'enabler', effect: `Chat appeal ×${(1 + fx.share).toFixed(2)}`, tokens: 1, where: 'Chat' }, !channel || chat, `appeal ×${(1 + fx.share).toFixed(2)}`, fx.share);
      if (fx.sectors?.length) push({ kind: 'enabler', effect: `does the ${need} of tasks that need it (coverage ×${(1 + fx.share).toFixed(2)} vs without)`, tokens: 1, where: fx.sectors.map((x) => SECTOR_SHORT[x] ?? x).join(', ') }, !channel || !chat, `+${need} of tasks`, fx.share);
    }
  }
  const kinds = [...new Set((lines.some((l) => l.here) ? lines.filter((l) => l.here) : lines).map((l) => l.kind))];
  const upkeepTW = featureUpkeepTW(f);
  const idleTW = featureUpkeepTW(f, false);
  // RD-A06 (DD-03): a feature acts only inside its product's offer; internal agents get tools (Company › Agents).
  void internal;
  return { kinds, lines, short: short.text, internal: [], upkeepTW, idleTW };
}

/** RD-P07 (DD-03), RF-P1: rivals and a tool: how many of the active rival labs (and China) have it, and the build time
 *  (TOOL_LAG_DAYS) a lab takes once its public model can use it (npc/market.ts rivalToolStep). Undefined for an id that is
 *  not a product tool. */
export function toolRivalsView(s: GameStateV2, id: string): { have: number; of: number; lag: number } | undefined {
  if (!PRODUCT_TOOL_BY_ID[id as ProductToolId]) return undefined;
  const labs = [...s.rivals.filter((r) => r.core.status === 'active'), ...(s.china.lab.core.status === 'active' ? [s.china.lab] : [])];
  return { have: labs.filter((r) => r.tools?.includes(id)).length, of: labs.length, lag: TOOL_LAG_DAYS };
}

/** B1 (product card): capacity and Chat economics of one product. Sector products bill AI work-hours per work-hour (their
 *  figures are on ProductRead); Chat: weekly users, subscribers, paid share and its target, the going price and the
 *  willingness to pay; serving need split into paying / free users. */
export interface ProductEcon {
  kind: 'sector' | 'chat';
  /** Revenue from the hyperscaler partner's customers ($B/yr; in the product's revenue, C7c). */
  partnerRevenue: Money;
  /** Chat: serving need (H100e incl. monitor) of paying and free users and the free cut. */
  needPaid: number;
  needFree: number;
  cutFree: number;
  cutPaid: number;
  /** Chat: paid share (subscribers ÷ users), its target, the going price and the willingness to pay ($/month). */
  paidShare: number;
  paidTarget: number;
  going: number;
  wtp: number;
  /** Chat: the share of subscribers and of free users at their usage limit, and the paid model's coverage of consumer chat
   *  over its free tier's (the gap the paid share rises with; MARKET-V4 V9, V10). */
  atLimit: number;
  freeAtLimit: number;
  gap: number;
}

/** The player's paid–free gap (paid model's coverage of consumer chat less its free tier's) in the rest of the world, 0 without a Chat product. */
const playerGap = (mix: WorldMix, pi: number) => mix.consumer.ROW.gap[pi] ?? 0;

/** Going subscription price ($/month): the regions' going prices weighted by their weekly users (B1 readout). */
export function goingPrice(s: GameStateV2, mix: WorldMix = worldMix(s)): number {
  let w = 0;
  let p = 0;
  for (const r of REGIONS) {
    const u = consumerUsers(s, r);
    if (!(u > 0)) continue;
    w += u;
    p += u * mix.consumer[r].going;
  }
  return w > 0 ? p / w : CONSUMER_MKT.wtpMonth;
}

function econOf(x: DeploymentRevenue, going: number, gap: number): ProductEcon {
  const chat = x.channel === 'consumer';
  const needPaid = x.needPaid ?? 0;
  const needFree = x.needFree ?? 0;
  const cutFree = x.cutFree ?? 0;
  return {
    kind: chat ? 'chat' : 'sector',
    partnerRevenue: x.partner?.revenue ?? 0,
    needPaid, needFree, cutFree, cutPaid: chat ? Math.max(0, x.cutH100e - cutFree) : 0,
    paidShare: chat && (x.users ?? 0) > 0 ? (x.subs ?? 0) / (x.users ?? 1) : 0,
    paidTarget: x.paidTarget ?? 0, going, wtp: CONSUMER_MKT.wtpMonth,
    atLimit: x.atLimit, freeAtLimit: x.freeAtLimit, gap,
  };
}

function providerName(s: GameStateV2, key: string): string {
  if (key === 'china') return s.china.lab.core.name;
  if (key === 'player:open') return 'Your open weights';
  return s.rivals.find((r) => r.core.id === key)?.core.name ?? key;
}

/** Each provider's share of the spend of the buyers a product sells to (Chat: consumers, by user share; a business product:
 *  its own market, MARKET-V4 V3; 'business': the three business markets together), and the player's customer view there
 *  (B2): per region and sector its share of the market's AI work and of its targets, weighted by the market's spend. */
export function segmentShares(s: GameStateV2, mix: WorldMix, channel: Deployment['channel'] | 'business', pi: number): { shares: number[]; cust: CustomerView } {
  const n = mix.providers.length;
  const acc = new Array<number>(n).fill(0);
  const segs: CustomerSeg[] = [];
  let tot = 0;
  const groups = BUYER_GROUP_IDS.filter((g) => channel === 'business' || GROUP_CHANNEL[g] === channel);
  for (const r of REGIONS) {
    if (channel === 'consumer') {
      const cs = consumerSpend(s, mix, r);
      tot += cs;
      const cm = mix.consumer[r];
      for (let i = 0; i < n; i++) acc[i] += cs * cm.share[i];
      if (pi >= 0 && CONSUMER_MKT.adults[r] > 0) segs.push({ r, seg: 'consumer', w: cs, stock: cm.share[pi], target: cm.target[pi], tauDays: TAU_DAYS.consumer });
      continue;
    }
    for (const def of SECTORS) for (const g of groups) {
      const x = mix.sec[r][def.id].mk[g];
      if (!x) continue;
      const sp = marketSpendOf(x);
      tot += sp;
      for (let i = 0; i < n; i++) acc[i] += (x.work[i] * x.prices[i]) / 1e9;
      if (pi >= 0) segs.push({ r, seg: def.id, w: sp, stock: x.share[pi], target: x.Astar > 0 ? x.term[pi] / x.Astar : x.target[pi], tauDays: TAU_DAYS.business });
    }
  }
  return { shares: acc.map((x) => (tot > 0 ? x / tot : 0)), cust: customerOf(segs) };
}

/** Chat: weekly users at the target share, per product: its users × (Σ_r users_r·target_r ÷ Σ_r users_r·stock_r). */
function usersAtTarget(s: GameStateV2, mix: WorldMix, pi: number, users: number): number {
  let a = 0;
  let b = 0;
  for (const r of REGIONS) {
    const u = consumerUsers(s, r);
    a += u * mix.consumer[r].target[pi];
    b += u * mix.consumer[r].share[pi];
  }
  return b > 0 ? (users * a) / b : 0;
}

/** Readouts of every product (paid deployments) from one revenue computation. */
export function productReadouts(s: GameStateV2, mix: WorldMix = worldMix(s), rd: RevenueReadout = revenueReadout(s, mix)): Map<string, ProductRead> {
  const out = new Map<string, ProductRead>();
  const shareCache = new Map<string, ReturnType<typeof segmentShares>>();
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const going = goingPrice(s, mix);
  for (const d of paidDeployments(s)) {
    const x = rd.deps.find((r) => r.id === d.id);
    if (!x) continue;
    const segKey = d.channel;
    let seg = shareCache.get(segKey);
    if (!seg) {
      seg = segmentShares(s, mix, d.channel, pi);
      shareCache.set(segKey, seg);
    }
    const sh = seg.shares;
    let rival: ProductRead['rival'];
    mix.providers.forEach((p, i) => {
      if (p.lab === 'player') return;
      if (!rival || sh![i] > rival.share) rival = { name: providerName(s, p.key), share: sh![i] };
    });
    out.set(d.id, {
      id: d.id, channel: d.channel, revenue: x.revenue, demand: x.demand,
      share: pi >= 0 ? sh[pi] : 0, rival, bound: x.bound,
      needH100e: x.needH100e, servedH100e: x.servingH100e, cutH100e: x.cutH100e, unserved: Math.max(0, x.demand - x.revenue), turnedAway: x.turnedAway,
      runCost: servingCostOf(s, x),
      cost: d.channel === 'consumer' ? x.subCost ?? 0 : x.costPerHour, price: d.channel === 'consumer' ? x.subPrice ?? 0 : x.pricePerHour,
      margin: (d.channel === 'consumer' ? x.subPrice ?? 0 : x.pricePerHour) > 0 ? 1 - (d.channel === 'consumer' ? (x.subCost ?? 0) / (x.subPrice ?? 1) : x.costPerHour / x.pricePerHour) : 0,
      valueCapped: x.valueCapped, hours: x.hours, served: x.served, ...(x.users !== undefined ? { users: x.users, subs: x.subs } : {}),
      monitorOverhead: productOut(s, d).monitorSpend,
      catchRate: productOut(s, d).coverage > 0 ? monitorRead(s, { deploymentId: d.id }).flag : 0,
      markup: x.costPerHour > 0 ? x.pricePerHour / x.costPerHour : 1, econ: econOf(x, going, playerGap(mix, pi)),
      cust: d.channel === 'consumer' && pi >= 0 ? { ...seg.cust, users: x.users ?? 0, usersTarget: usersAtTarget(s, mix, pi, x.users ?? 0) } : seg.cust,
      ...(d.channel !== 'consumer' ? { lineup: lineupRows(s, d, x) } : {}),
    });
  }
  return out;
}

/** A copy of the state whose player has these deployments, features and policies (read-only use), its restraint outputs
 *  refreshed for them (what safety's next step writes: safety/restraintOut.ts). */
export function hypothetical(s: GameStateV2, deps: Deployment[], over: { features?: string[]; policies?: Partial<GameStateV2['player']['policies']> } = {}): GameStateV2 {
  // A model swapped into a product lists at the price stock of the one it replaces (the tick's applyEdit does the same).
  let going = s.world.fx.going;
  for (const d of deps) {
    const was = s.player.deployments.find((x) => x.id === d.id);
    if (was && (was.versionId !== d.versionId || was.lineup !== d.lineup)) going = inheritGoing(going, was, d) ?? going;
  }
  return withRestraintOut({
    ...s,
    ...(going !== s.world.fx.going ? { world: { ...s.world, fx: { ...s.world.fx, going } } } : {}),
    player: {
      ...s.player, deployments: deps,
      ...(over.features ? { features: over.features } : {}),
      ...(over.policies ? { policies: { ...s.player.policies, ...over.policies } } : {}),
    },
  });
}

export interface EditPreview {
  /** The product's readout over the coming year without the edit and with it (year means, see `years`). */
  before?: ProductRead;
  after?: ProductRead;
  /** Revenue of all products over the year before and after ($B/yr): an edit moves serving between products. */
  totalBefore: Money;
  totalAfter: Money;
  /** Day the edit takes effect (the next tick, D7). */
  fromDay: number;
  /** Years the readouts average over (PREVIEW_YEARS; 0: tomorrow, buyers and prices where they stand). */
  years: number;
  /** MK-12: every product's readout before and after (an edit moves buyers and serving between products) and the
   *  revenue readouts they came from. */
  allBefore: Map<string, ProductRead>;
  allAfter: Map<string, ProductRead>;
  rdBefore: RevenueReadout;
  rdAfter: RevenueReadout;
  /** The edited product's models whose buyers would need more serving compute than is available to them with the edit
   *  (shortOf), over the same year. */
  short: ModelShort[];
}

/** A model of a product whose buyers need more serving compute than the queue gives them: its name, their need and what is
 *  available to them (H100e incl. the monitor; Chat: its paying users). */
export interface ModelShort { id: string; name: string; need: number; available: number }

/** The models of a product readout whose buyers are short of serving compute (by more than 5% of their need). */
export function shortOf(s: GameStateV2, r: ProductRead | undefined): ModelShort[] {
  if (!r) return [];
  const short = (need: number, got: number) => need - got > Math.max(1, 0.05 * need);
  if (r.channel === 'consumer') {
    const need = r.econ.needPaid;
    const got = need - r.econ.cutPaid;
    const d = s.player.deployments.find((x) => x.id === r.id);
    const v = d ? versionById(s, d.versionId) : undefined;
    return v && short(need, got) ? [{ id: v.id, name: v.name, need, available: Math.max(0, got) }] : [];
  }
  return (r.lineup ?? []).filter((x) => short(x.need, x.servedH100e)).map((x) => ({ id: x.id, name: x.name, need: x.need, available: x.servedH100e }));
}

/** MK-12: today's market readouts (mix, revenue, product readouts), computed once and passed to every card and preview
 *  of one screen render. `ahead`: the same market averaged over the coming year with no edit (what every preview's
 *  "before" is), filled when the first preview asks. */
export interface MarketBase { mix: WorldMix; rd: RevenueReadout; reads: Map<string, ProductRead>; ahead?: YearRead }
export function marketBase(s: GameStateV2): MarketBase {
  const mix = worldMix(s);
  const rd = revenueReadout(s, mix);
  return { mix, rd, reads: productReadouts(s, mix, rd) };
}

/** The readouts of one market over a stretch of time: the revenue readout and every product's. */
interface YearRead { years: number; rd: RevenueReadout; reads: Map<string, ProductRead> }

/** MARKET-V4 V11 (rule 7): a preview is the year ahead, prices, buyers and AI work moving. Chat's stocks and the list prices
 *  move toward their targets on exponentials (CHAT_USER_TAU, PRICE_TAU: the tick's own step, worldfx/mix.ts advanceStocks),
 *  so their mean over `years` is exact without simulating: s* + (s0 − s*)·(τ/T)(1 − e^(−T/τ)). Every market's store moves at
 *  one linear speed, so its year mean is closed form too (mix.ts storesAtYearMean, the daily step's discrete mean). Prices
 *  settle in a month and the work in most of a year, so the stores' targets are read at the year's mean prices. The market
 *  is then read on a state holding those means: its mix, revenue and serving by the revenue system's own path. `mix`/`rd`:
 *  the market read today on `s` (the going rates and served targets the stocks head for). */
function readAhead(s: GameStateV2, mix: WorldMix, rd: RevenueReadout, years: number): YearRead {
  if (!(years > 0)) return { years, rd, reads: productReadouts(s, mix, rd) };
  const withFx = (st: GameStateV2, fx: Partial<GameStateV2['world']['fx']>): GameStateV2 => ({ ...st, world: { ...st.world, fx: { ...st.world.fx, ...fx } } });
  const smP = withFx(s, yearMeanPrices(s, mix, years));
  const mixP = worldMix(smP); // the targets at the year's prices
  const sm1 = withFx(smP, yearMeanChat(s, mixP, years, rd.served));
  const sm: GameStateV2 = { ...sm1, world: { ...sm1.world, sectors: storesAtYearMean(sm1, mixP, years, rd.served) } };
  const mixM = worldMix(sm);
  const rdM = revenueReadout(sm, mixM);
  return { years, rd: rdM, reads: productReadouts(sm, mixM, rdM) };
}

/** The year the previews show (MARKET-V4 V11). */
export const PREVIEW_YEARS = 1;

/** Before → after of replacing product `id` with `next` (or adding it, for a launch), over the coming `years` (default
 *  PREVIEW_YEARS) with buyers and prices moving (readAhead): before is the year without the edit, after the year with it, so the
 *  difference is the edit's own effect. The market is recomputed on a copy of the state with the edited products by the revenue
 *  system's own path (worldMix → revenueReadout: buyer choice, prices, serving split, rationing and spillover), so the day
 *  after the edit is what the next tick computes (MK-12; `years` 0 returns exactly that). `base`: today's readouts, if already
 *  computed. */
export function previewDeployments(s: GameStateV2, deps: Deployment[], id: string, over: Parameters<typeof hypothetical>[2] = {}, base: MarketBase = marketBase(s), years = PREVIEW_YEARS): EditPreview {
  const s2 = hypothetical(s, deps, over);
  const mix1 = worldMix(s2);
  const rd1 = revenueReadout(s2, mix1);
  const before = base.ahead?.years === years ? base.ahead : (base.ahead = readAhead(s, base.mix, base.rd, years));
  const after = readAhead(s2, mix1, rd1, years);
  const a = after.reads.get(id);
  return {
    before: before.reads.get(id), after: a, totalBefore: before.rd.total, totalAfter: after.rd.total, fromDay: s.time.day + 1, years,
    allBefore: before.reads, allAfter: after.reads, rdBefore: before.rd, rdAfter: after.rd, short: shortOf(s2, a),
  };
}
