// World model mix: which providers' models each sector in each region uses, what they offer on the sector's work and at
// what price (V2-SPEC §3.11.1; model v3 V4: design/MODEL-V3.md §7.3–7.4, design/archive/V3-BUILD.md "V4 notes"). Owner: WS5.
//
// Providers: the player (RD-P03: each of its paid sector products its own seller inside the choice, sharing the
// player's brand and access), the player's open-weights release, each active rival's public model, and DeepCent's public
// model. Per sector s (its work type, worldfx/serving.ts):
//   offer_X   = fit (OOM), coverage a, cost and price per work-hour of X's model and its lineup's tiers. MARKET-V4 B4
//               going-rate prices: every closed seller's tier (the player's per product, each rival's, DeepCent's) lists
//               at the going rate for the hours it does (worldfx/prices.ts: GOING_MARKUP × the median of the OTHER labs'
//               cheapest capable serving cost, averaged over those hours; never its own cost), a stock (fx.going) toward
//               the day's rate at PRICE_TAU; floored at its cost × PRICE_FLOOR, capped at the value of an hour at its level;
//               the player's 'share' stance takes WIN_SHARE_FRACTION of the margin. MARKET-V4 B5: Chat plans
//               at the going rate of the other labs' cost of a paying user's month × PLAN_MARKUP (planTargets, ≤ wtp, a stock
//               fx.planP at PRICE_TAU). Open weights: hosts at cost × OPEN_MARKUP. Business buys per work-hour only.
// Each sector × region's business work is three buyer markets (MARKET-V4 V3: small firms → API, large organisations →
// Enterprise, vetted buyers → Vetted; data/v2/market.ts buyerGroups, weights w_g), and each keeps its own work
// ("each market keeps its own work", designer 2026-11-30; MarketMix): per market g
//   target_X  = the buyers' choice of a whole offer by ratio (worldfx/choice.ts: ∝ brand × access × gain^β, gain the value
//               of the hours its lineup does less their price) among the offers on sale in g: every other provider's
//               lineup (TIERS: its model and its real lineup models) and the player's product of g's channel, if it has one
//               (no buyer falls back to another product, GROUP_CHANNEL)
//   share_X   = g's customer stock (fx.cust at marketSeg), moving toward target_X at the segment's speed (CUSTOMER_TAU)
//   offer     = X's coverage, price, cost gate and autonomy to g's buyers: its customers' tier mix there (the player's:
//               its product of g, MK-5b, its coverage what the most capable tier bought covers)
//   level     g's work by level (worldfx/adoption.ts LevelWork): at each level ℓ every provider X able to do it (its
//               cheapest-cost tier among those its buyers buy reaches ℓ) has the part share_X × that tier's cost gate
//               K = σ(ln(wage ÷ (price + wage/λ))/0.7) × its autonomy (1, or ATTENDED_AI_SHARE in the US under the
//               human-in-the-loop law and on no-drop-in products); the level's target is (1 − R) × c_r × Σ parts
//               (worldfx/use.ts adoptionRoom), its AI work (g's groups, SectorState.cohorts, × the level's mass × w_g × H0)
//               goes to those providers by their parts and inside each to that tier. The PHYS part (robot-bound) is one more
//               stock (its target room × the PHYS gate × Σ share × the offer's gate × autonomy); its hours go as the
//               market's cognitive work-hours go, provider by provider and tier by tier.
//   work_X    = X's AI work-hours in g, the sum over levels (and PHYS); A*_g the sum of the targets by level mass
// Nothing in a market reads another market's, so a change to one of the player's products cannot move another market's
// hours. The sector's numbers are the markets': share, target, A* and F, K weighted by w_g, work-hours summed.
//   F         = (1 − w_PHYS)·Σ share·a + w_PHYS·σ((Le_PHYS − fMid − θ)/fSpread)    (PHYS stays robot-bound)
//   K         = Σ share·K_X
// The consumer market is the same on the consumer-chat work type, priced per subscriber-month (users: brand × access ×
// q^CHAT_BETA, q the free tier's coverage of consumer chat); each provider's paid share of its users is a second stock
// (A2b, CONSUMER_MKT.paid). prices[] are per work-hour, each tier's at most the value of an hour at its level
// (data/v2/market.ts levelValueG).
// RD-P04: capability reaches the world by one path: each model's domain G (OOM, models/capability.ts domainScaleG; the
// player's products with the settings ΔG their offer has; MK-5b: the player's fit, coverage and G in a market the
// hours-weighted mix of the tiers its buyers buy there). Each market's share-weighted G (its Bass q factor), SectorMix.g, the
// consumer SOCIAL G and bestPublic (max) are what the Bass q, the PHYS gate, control and the tech tree read; no display
// levels here.
import { SECTORS, REGIONS, REGION_SCALE, ECON } from '../../../data/v2/sectors';
import { DOMAIN_IDS } from '../../../data/v2/calibration';
import { ATTENDED_AI_SHARE, CHAT_BETA, CONSUMER_MKT, CUSTOMER_TAU, FREE_TIER, GOING_MARKUP, OPEN_PLAN_SHARE, PLAN_MARKUP, PRICE_FLOOR, PRICE_TAU } from '../../../data/v2/serving';
import { lawsInForce } from '../../../data/v2/laws';
import { memo } from '../core/memo';
import { PUBLIC } from '../world/public';
import { CHINA_ID } from '../models/labs';
import type { BuyerGroupId, Cohorts, Deployment, DomainId, GameStateV2, LabId, ModelVersion, RegionId, RivalLab, SectorId, SimpleModel, SystemCtx, WorldFxState } from '../types';
import { robotAvail } from './robots';
import { adoptionRoom, humanHoursOf } from './use';
import { cohortPieces, type LevelWork, type SellerPart } from './adoption';
import { offerHoursIn, offersOf, ratioChoice, type Choice, type MarketWork, type Tier } from './choice';
import { goingRateTargets } from './prices';
import { levelMass, levelOfCover } from './levels';
import { BUYER_GROUP_IDS, buyerGroups, levelValueG } from '../../../data/v2/market';
import { techRamp } from './util';
import { V2_DOMAIN_OFF, domainScaleG, gOfLevel, gOfV2Level, oomPerLevel, v2LevelGate } from '../models/capability';
import { flopPerToken } from '../departments/workfit';
import { decodeUtilNow } from '../models/stacks';
import { npcDecodeU, npcServeFpt } from '../npc/model';
import {
  buyerCostMixOf, buyerCostOf, chatToolAppeal, fptOfSimple, fxOn, labToolOpts, offerOf, stanceFactor, toolGap,
  chatFreeTier, freeUserDay, paidShareTarget, planCost, subscriberDay, productFx, productLineup, productTierUses, productOffer, productTools, productUses, serveDollarsPerHour, settingsDG,
  tokEff, wagePerHour, type ModelUse, type Offer,
} from './serving';

/** Open weights are served by hosts near cost (×1.2) [D]. */
export const OPEN_MARKUP = 1.2;

/** Channels that sell into sectors (API, Enterprise, Vetted: each its own market, GROUP_CHANNEL). Consumer is its own
 *  market; internal earns nothing. */
export const SECTOR_CHANNELS: Deployment['channel'][] = ['api', 'enterprise', 'vetted'];

/** A sector's business markets by buyer group (shares: data/v2/market.ts buyerGroups). */
export { BUYER_GROUP_IDS };
export type { BuyerGroupId };
/** The customer-stock segment of a sector's buyer market (WorldFxState.cust, ServedTargets.sec). */
export const marketSeg = (sid: SectorId, g: BuyerGroupId) => `${sid}:${g}`;
/** The player product that sells in each buyer group's market (MARKET-V4 V3): small firms buy the API product, large firms
 *  Enterprise, vetted buyers Vetted, and no group buys another market's product. Every other provider sells in all three. */
export const GROUP_CHANNEL: Record<BuyerGroupId, Deployment['channel']> = { small: 'api', large: 'enterprise', vetted: 'vetted' };

const ND = DOMAIN_IDS.length;
const I = Object.fromEntries(DOMAIN_IDS.map((d, i) => [d, i])) as Record<DomainId, number>;
const PHYS = I.PHYS;

/** Precomputed sector task vectors: cognitive (domain index, weight) pairs and the PHYS weight (the PHYS gate). */
export const SECTOR_TASKS = SECTORS.map((def) => {
  const idx: number[] = [];
  const w: number[] = [];
  for (const [d, x] of Object.entries(def.tasks) as [DomainId, number][]) {
    if (d === 'PHYS') continue;
    idx.push(I[d]);
    w.push(x);
  }
  return { id: def.id, idx, w, physW: def.tasks.PHYS ?? 0, gov: def.id === 'GOV' || def.id === 'MIL', theta: def.theta };
});

export interface Provider {
  key: string; // 'player' | 'player:open' | rival id | 'china'
  lab: LabId;
  paid: boolean; // earns player revenue
  open: boolean;
  /** The model (non-player providers): fit reads its G, cost its FLOP per token. */
  model?: SimpleModel | ModelVersion;
  fpt?: number;
  /** RD-P02: a non-player lab's lineup below its model (RivalLab.lineup: earlier public models, distilled students), each
   *  real model at its own serving FLOP per token; the lab sells them all at its markup. */
  tiers?: { model: SimpleModel; fpt: number }[];
  /** Model v3 D10: the provider's decode utilisation (its lab's serving stack; the player's for its open release). */
  ud?: number;
  /** The price over cost of its offers as offerOf makes them: 1 for closed sellers (they list at the going rate,
   *  pricedTiers), OPEN_MARKUP for open weights. */
  markup: number;
  brand: number;
  /** Chat appeal; a rival's includes its acquired Chat tools (RD-P07 chatToolAppeal). */
  appeal: number;
  /** RD-P07, MK-11: the product tools a non-player lab has (RivalLab.tools); none for the player's open
   *  release (a release carries no product tools). The player's products read their own (productTools). */
  tools?: readonly string[];
}

/** One buyer market of a sector × region (MARKET-V4 V3 and "each market keeps its own work", designer 2026-11-30): its
 *  buyers' choice among the offers on sale in it, its own customer stock, each provider's offer to it and its own AI work.
 *  Nothing here reads another market, so a change to one of the player's products cannot move another market's hours. */
export interface MarketMix {
  /** The market's share of the sector's work-hours (data/v2/market.ts buyerGroups). */
  w: number;
  /** The player's product sold here (GROUP_CHANNEL), if it has one. */
  dep?: string;
  /** The buyers' choice, and per provider the tiers on sale here (the player's: those of `dep`; undefined: every tier). */
  ch: Choice;
  sold: readonly (readonly boolean[] | undefined)[];
  /** Customer stock shares by provider index (fx.cust at marketSeg) and the choice's target they move toward. */
  share: number[];
  target: number[];
  /** `dep`'s AI work-hours here by tier of its lineup (worldfx/serving.ts productLineup order; sum 1; with none, its buyers'
   *  tier mix; empty: no `dep`). */
  depTierW: number[];
  /** Per provider its offer to these buyers (its tier mix here): coverage of the sector's cognitive work (the player's: what
   *  its most capable tier bought covers), autonomy (ATTENDED_AI_SHARE in the US under the human-in-the-loop law), cost
   *  gate K_i, buyer's cost per work-hour ($: price + wage ÷ λ); prices: what its buyers here pay per work-hour, its tiers'
   *  list prices by the work-hours each does here (with none, by its tier mix). term: its part of the market's target A*. */
  cover: number[];
  prices: number[];
  autonomy: number[];
  gate: number[];
  buyerCost: number[];
  term: number[];
  /** The market's levels today (worldfx/adoption.ts): the bands, who does each and their targets; what the tick moves the
   *  market's groups toward. */
  lv: LevelWork;
  /** The target share of the market's work AI does (Σ term) and, per provider, its AI work-hours a year here (`work`) and
   *  by tier of its lineup (`tierWork`, indexed like SectorMix.tiers): the market's groups level by level (see the header). */
  Astar: number;
  work: number[];
  tierWork: number[][];
  /** Work-hours a year of the market's adopted AI work that no seller does: on levels no seller with buyers here can do any
   *  longer (above a frontier that fell), decaying with their groups. The work-hours Σ work + stranded are its AI share ×
   *  its weight × H0 (what jobs read). */
  stranded: number;
  /** Share-weighted over the market's customers: buyer's cost per AI work-hour ($), what they pay per work-hour ($, prices),
   *  coverage F, cost gate K and the Bass q factor from their AGENCY level (what the market's adoption speed reads, adoption.ts). */
  pCost: number;
  price: number;
  F: number;
  K: number;
  qAgency: number;
}

export interface SectorMix {
  /** Customer shares by provider index over the sector's buyers (the markets' stocks weighted by w), and their targets. */
  share: number[];
  target: number[];
  /** Per provider over the sector's buyers: fit (OOM), coverage, what its buyers pay per work-hour ($: its tiers' list
   *  prices by the work-hours each does; with none, its offer's), autonomy, cost gate, buyer's cost per work-hour, its part
   *  of A* (Σ w·term) and its AI work-hours a year (Σ over the markets). Other providers sell the same offer in every
   *  market; the player's are its products' offers weighted by their work-hours (MK-5b: the hours-weighted mix of the
   *  tiers its buyers buy). */
  fit: number[];
  cover: number[];
  prices: number[];
  autonomy: number[];
  gate: number[];
  buyerCost: number[];
  term: number[];
  work: number[];
  /** The target share of the sector's work AI does (Σ w·A*_g) and its human work-hours a year H0. */
  Astar: number;
  H0: number;
  /** RD-P04a: the sector's buyers' share-weighted domain G on the general λ scale (OOM; models/capability.ts
   *  domainScaleG: each model's domain G, the player's products with their settings ΔG as in the offer); PHYS
   *  robot-bound. What control, the PHYS readouts and the tech tree read. */
  g: Record<DomainId, number>;
  /** RD-P04a: the factor on the Bass imitation rate q from the AGENCY level (the markets' w-weighted; each market's own
   *  drives its adoption, MarketMix.qAgency). */
  qAgency: number;
  /** Over the sector's buyers (the markets' w-weighted): price per work-hour ($), buyer's cost per AI work-hour ($),
   *  coverage F (PHYS robot-bound) and cost gate K. */
  price: number;
  pCost: number;
  F: number;
  K: number;
  /** The player's price per work-hour here (its products' work-weighted). */
  playerPrice: number;
  /** Every provider's tiers (offers at cost, their kind and list price here) and its AI work-hours by tier over the markets
   *  (weight[i][k], sum 1; with none, its customers' tier mix; the player's all 0 where it sells nothing here). */
  tiers: { offers: Offer[][]; kind: TierKind[][]; price: number[][]; weight: number[][] };
  /** The sector's buyer markets present here (w > 0). */
  mk: Partial<Record<BuyerGroupId, MarketMix>>;
  /** MK-7 (M7): the choice's inputs, to re-run it for buyers turned away (rerunChoice) and for the level readouts
   *  (levelPaid): the priced tiers, brand, access, the market's buyers and the player's seller groups; tierDep: the player
   *  product of each of its tiers (its lineup in the choice's order). */
  rerun: { lineups: Record<BuyerGroupId, Tier[][]>; brand: number[]; acc: number[]; work: MarketWork; groups: (number[] | undefined)[]; tierDep: string[] };
  /** Per player product its lineup here at this region's prices (productLineup order; price set): what revenue.ts
   *  bills. */
  playerLines: Record<string, Offer[]>;
}
/** A5: a tier is a provider's own model (the player's: a product's main model), another real model of a player product's
 *  lineup (RD-P01a: `mini` = any lineup entry after the main model), or a distilled student of a rival's or China's model
 *  (TIERS: their lineup's cheap tiers, data/v2/serving.ts LINEUP; RD-P02 makes them lab state). */
export type TierKind = 'model' | 'mini' | 'student';

export interface ConsumerMix {
  share: number[]; target: number[];
  /** RD-P04b: per provider its consumer model's SOCIAL domain G (OOM, general λ scale), and the users' share-weighted
   *  SOCIAL G (what the AI-friend share and persuasion read). */
  socialGs: number[]; socialG: number;
  /** Per provider: consumer-chat fit (its consumer model: what subscribers get), coverage and subscription price
   *  ($/month); A7: the consumer-chat fit of its free tier (what users choose on). */
  fit: number[]; freeFit: number[]; cover: number[]; prices: number[];
  /** Per provider the coverage of consumer chat of its free tier (what users choose on) and the paid–free gap
   *  (cover − freeCover ≥ 0) the paid share target rises with. */
  freeCover: number[]; gap: number[];
  /** Per provider the share of its subscribers and of its free users at their usage limit, and the compute a subscriber
   *  and a free user are served (H100e-hours per user-day, under the allowance), at its list plan price. */
  atLimit: number[]; freeAtLimit: number[]; servedSub: number[]; servedFree: number[];
  /** Coverage of consumer chat by the best accessible model. */
  bestCover: number;
  /** A2b: per provider, the paid share of its weekly users (stock) and the target it moves toward. */
  paid: number[]; paidTarget: number[];
  /** The going subscription price ($/month): users' share-weighted price among plans at or below the willingness to pay. */
  going: number;
  playerDep?: string; playerPrice: number;
}

/** MARKET-V4 B4: one sector's going rates (region-independent): per provider and tier its key in the fx.going stock and
 *  the day's target ($ per work-hour; NaN: not priced by the going rate). */
export interface SectorGoing { key: string[][]; target: number[][] }

export interface WorldMix {
  providers: Provider[];
  sec: Record<RegionId, Record<SectorId, SectorMix>>;
  consumer: Record<RegionId, ConsumerMix>;
  /** MARKET-V4 B5: the paid-plan market, one price per seller across regions. Per provider: its plan's list price ($ per
   *  subscriber-month before a product's stance; the stock fx.planP, else the target; 0 for providers without Chat), the
   *  going-rate target it moves toward (NaN: not priced by the going rate) and a paying user's month's serving cost at
   *  the standard allowance (planCost). */
  plan: { list: number[]; target: number[]; cost: number[] };
  /** The sectors' going rates (fx.going moves toward their targets). */
  going: Record<SectorId, SectorGoing>;
  /** RD-P04b: best public domain G (OOM, general λ scale: max over the player's paid products with their settings ΔG and
   *  the other providers' models); the tech gates, science rate, control and macro read it. bestPublicLg: the best
   *  public general level λ(G) (the hype term). */
  bestPublic: Record<DomainId, number>;
  bestPublicLg: number;
  /** P2: every player product's offer per sector as computed for this mix (key `<deployment id>|<sector>`). Only valid
   *  while the state is unchanged since the mix was computed (applyRevenue reuses it right after computing the mix). */
  offerBy: Map<string, Offer>;
  /** TIERS: every player sector product's lineup per sector (same key; productLineup order), valid as offerBy. */
  lineupBy: Map<string, Offer[]>;
}

/** RD-P04a: the Bass imitation rate rises +0.15 per AGENCY level above this display level (v2's L 8, read on the market's AGENCY
 *  domain G through the one λ: SectorMix.g). */
export const Q_AGENCY_MID_L = 8;

/** Appeal of a version's character training for consumers (§3.11.3 "appeal (pref option)"): the version's own
 *  `appeal`, set from data/v2/runDesign.ts POST_PREF (V2-SPEC §3.3.2 D: minimal 0.7, engagement 1.2, constitution 1.0,
 *  persuasion 1.1), the number the Models card shows. RD-B11 (B41): one table (the market's second switch is gone). */
export const appealOf = (v: ModelVersion | undefined): number => v?.appeal ?? 1;

/** Player deployments that earn revenue in external markets. */
export function paidDeployments(s: GameStateV2): Deployment[] {
  return s.player.deployments.filter((d) => d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
}

export function versionOf(s: GameStateV2, id: string): ModelVersion | undefined {
  return s.player.models.versions.find((v) => v.id === id);
}

/** A packed array of n copies of x (faster than new Array(n).fill(x), which is holey). */
function filled(n: number, x: number): number[] {
  const a: number[] = [];
  for (let i = 0; i < n; i++) a.push(x);
  return a;
}

/** A non-player provider's customers' tier mix (sum 1): its split in the choice (the same in every market: it sells one
 *  offer everywhere); where it buys nothing, its own model alone. */
function tierMix(ch: Choice, i: number, len: number): number[] {
  const row = ch.tierW[i] ?? [];
  let any = false;
  for (const x of row) if (x > 0) any = true;
  if (any) return row.slice();
  const tw = filled(len, 0);
  if (len) tw[0] = 1;
  return tw;
}

/** The player's customers' tier mix in one market (sum 1, indexed like its tiers, pTiers order): the choice's split over
 *  the tiers of the product `c` sold there; where it buys none of them (no gain), that product's main model. All 0 where
 *  the player sells no product in the market. */
function playerTierMix(ch: Choice, pi: number, pt: readonly { c: number; k: number }[], c: number): number[] {
  const tw = filled(pt.length, 0);
  if (c < 0) return tw;
  const row = ch.tierW[pi] ?? [];
  let z = 0;
  for (let k = 0; k < pt.length; k++) if (pt[k].c === c && row[k] > 0) z += (tw[k] = row[k]);
  if (z > 0) for (let k = 0; k < pt.length; k++) tw[k] /= z;
  else tw[pt.findIndex((x) => x.c === c && x.k === 0)] = 1;
  return tw;
}

/** Domain vector (DOMAIN_IDS order) → record, as a fixed-shape literal (fast property access). */
function domRecord(v: ArrayLike<number>): Record<DomainId, number> {
  return { CODE: v[I.CODE], RSCH: v[I.RSCH], REASON: v[I.REASON], AGENCY: v[I.AGENCY], SOCIAL: v[I.SOCIAL], MEDIA: v[I.MEDIA], CYBER: v[I.CYBER], BIO: v[I.BIO], PHYS: v[I.PHYS] };
}

function access(p: Provider, r: RegionId): number {
  if (p.lab === CHINA_ID) return r === 'CN' ? 1 : p.open ? (r === 'US' ? 0.3 : 0.7) : r === 'US' ? 0.05 : 0.4;
  if (r === 'CN') return p.open ? 0.6 : 0.05;
  return 1;
}

/** The player's brand factor on demand: ±0.1 with approval (§3.11.1; world/public.ts, W4).
 *  RD-P11, RF-P4: the flat ×1.2 incumbent factor is gone; the incumbent's pull is its customer stock (CUSTOMER_TAU
 *  switching inertia), the same for every provider. */
const playerBrand = (s: GameStateV2) => 1 + PUBLIC.brandSwing * Math.max(-1, Math.min(1, s.public.approval / 50));

/** Compute the world mix (memoised per tick when a ctx is given). */
export function worldMix(s: GameStateV2, ctx?: SystemCtx): WorldMix {
  return ctx ? memo(ctx, 'WS5:mix', () => computeMix(s)) : computeMix(s);
}

/** MARKET-V4 B5: the chat users' choice by ratio, share ∝ brand × access × q^CHAT_BETA (q a free tier's coverage of
 *  consumer chat, normalised); an app whose free tier does nothing gets no users. */
function chatShares(cover: readonly number[], acc: readonly number[], brand: readonly number[]): number[] {
  const n = cover.length;
  const out = filled(n, 0);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (!(cover[i] > 0) || !(acc[i] > 0)) continue;
    out[i] = brand[i] * acc[i] * Math.pow(cover[i], CHAT_BETA);
    sum += out[i];
  }
  if (sum > 0) for (let i = 0; i < n; i++) out[i] /= sum;
  return out;
}

/** The customer stock of a segment as shares by provider index (the target where the segment has no stock yet). */
function stockShares(s: GameStateV2, providers: Provider[], r: RegionId, seg: string, target: number[]): number[] {
  const st = s.world.fx.cust?.[r]?.[seg];
  if (!st) return target.slice();
  const n = providers.length;
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const x = st[providers[i].key] ?? 0;
    out.push(x);
    sum += x;
  }
  if (sum <= 1e-12) return target.slice();
  for (let i = 0; i < n; i++) out[i] = out[i] / sum;
  return out;
}

/** RD-P02: a lab's lineup tiers on sale (an inactive lab's open-weight ones only: others host those). */
const tiersOf = (s: GameStateV2, r: RivalLab) =>
  (r.lineup ?? []).filter((m) => r.core.status === 'active' || m.openWeights).map((m) => ({ model: m, fpt: npcServeFpt(s, m) }));
/** The market's providers (computeMix's list, in its order). */
function providersOf(s: GameStateV2, paid: Deployment[], ver: Map<string, ModelVersion>): Provider[] {
  const providers: Provider[] = [];
  if (paid.length) providers.push({ key: 'player', lab: 'player', paid: true, open: false, brand: playerBrand(s), appeal: 1, markup: 1 });
  const open = s.player.deployments.filter((d) => d.channel === 'open' && d.status !== 'withdrawn');
  if (open.length) {
    let best: ModelVersion | undefined;
    for (const d of open) {
      const v = ver.get(d.versionId);
      if (v && (!best || v.Lg > best.Lg)) best = v;
    }
    if (best) providers.push({ key: 'player:open', lab: 'player', paid: false, open: true, model: best, fpt: best.fpt, brand: 1, appeal: 1, markup: OPEN_MARKUP, ud: decodeUtilNow(s) });
  }
  for (const r of s.rivals) {
    const m = r.publicModel;
    if (!m || (r.core.status !== 'active' && !m.openWeights)) continue;
    providers.push({ key: r.core.id, lab: r.core.id, paid: false, open: m.openWeights, model: m, tiers: tiersOf(s, r), fpt: npcServeFpt(s, m), ud: npcDecodeU(s), brand: r.core.status === 'active' ? 1 : 0.5, appeal: chatToolAppeal(r.tools), tools: r.tools, markup: m.openWeights ? OPEN_MARKUP : 1 });
  }
  const cn = s.china.lab.publicModel;
  if (cn && (s.china.lab.core.status === 'active' || cn.openWeights)) providers.push({ key: CHINA_ID, lab: CHINA_ID, paid: false, open: cn.openWeights, model: cn, tiers: tiersOf(s, s.china.lab), fpt: npcServeFpt(s, cn), ud: npcDecodeU(s), brand: 1, appeal: chatToolAppeal(s.china.lab.tools), tools: s.china.lab.tools, markup: cn.openWeights ? OPEN_MARKUP : 1 });
  for (const p of providers) if (p.model && !p.fpt) p.fpt = 'baseId' in p.model ? flopPerToken(s, p.model) : fptOfSimple(s, p.model);
  return providers;
}

const versionMap = (s: GameStateV2) => {
  const ver = new Map<string, ModelVersion>();
  for (const v of s.player.models.versions) ver.set(v.id, v);
  return ver;
};

/** RD-P04: a model's domain G vector (DOMAIN_IDS order; OOM on the general λ scale) plus a ΔG (a product's settings). */
const gvecOf = (s: GameStateV2, m: Pick<ModelVersion, 'G' | 'build'>, dG = 0) => DOMAIN_IDS.map((d) => domainScaleG(s.hidden.timeline, m, d) + dG);
/** RD-P04: a player product's domain G vector: its model's, plus the settings ΔG its offer has (safeguards, control layer;
 *  worldfx/serving.ts settingsDG, as in productOffer). */
export const productGVec = (s: GameStateV2, d: Deployment, mv: Pick<ModelVersion, 'G' | 'build'>) => gvecOf(s, mv, settingsDG(d));

/** Best public domain G (max over the player's paid products and the other providers' models; floor λ⁻¹(0), v2's L 0). */
function bestPublicFrom(s: GameStateV2, cands: readonly { g: number[] }[], pg: readonly (number[] | undefined)[]): Record<DomainId, number> {
  const v = filled(ND, gOfLevel(s.hidden.timeline, 0));
  for (const c of cands) for (let k = 0; k < ND; k++) v[k] = Math.max(v[k], c.g[k]);
  for (const g of pg) if (g) for (let k = 0; k < ND; k++) v[k] = Math.max(v[k], g[k]);
  return domRecord(v);
}

/** P2: the world mix's bestPublic alone (the same values), for readers that need nothing else (macro's automation
 *  factor, moonshot gates): skips the offers, shares and stocks. */
export function bestPublicOf(s: GameStateV2): Record<DomainId, number> {
  const paid = paidDeployments(s);
  const ver = versionMap(s);
  const cands: { g: number[] }[] = [];
  for (const d of paid) {
    if (d.held) continue; // SR-19: a held product is not public
    const mv = ver.get(d.versionId);
    if (mv) cands.push({ g: productGVec(s, d, mv) });
  }
  return bestPublicFrom(s, cands, providersOf(s, paid, ver).map((p) => (p.model ? gvecOf(s, p.model) : undefined)));
}

/** One step of a provider's tiers up the levels: tier k serves the levels from the previous step's level up to L, at its
 *  cost gate × autonomy `gu`. */
interface Stair { L: number; k: number; gu: number }

/** MARKET-V4 Demand (worldfx/adoption.ts "bands"), one buyer market: its levels today cut at every provider's steps and each
 *  band's sellers (part: customer share × the serving tier's gate × autonomy; providers without a share do no work). */
function levelBands(share: readonly number[], stairs: readonly (readonly Stair[] | undefined)[]): Omit<LevelWork, 'phys'> {
  const edges: number[] = [];
  for (const st of stairs) if (st) for (const x of st) edges.push(x.L);
  edges.sort((x, y) => x - y);
  const top: number[] = [];
  for (const e of edges) if (!top.length || e > top[top.length - 1]) top.push(e);
  const at = stairs.map(() => 0);
  const who: SellerPart[][] = [];
  const cover: number[] = [];
  for (const e of top) {
    const row: SellerPart[] = [];
    let z = 0;
    for (let i = 0; i < stairs.length; i++) {
      const st = stairs[i];
      if (!st || !(share[i] > 0)) continue;
      while (at[i] < st.length && st[at[i]].L < e) at[i]++;
      if (at[i] >= st.length) continue;
      const part = share[i] * st[at[i]].gu;
      row.push({ i, k: st[at[i]].k, part });
      z += part;
    }
    who.push(row);
    cover.push(z);
  }
  return { top, who, cover };
}

/** `h` work-hours to the sellers `who` by their parts (none with a part: by customer share), each onto its serving tier.
 *  Returns the hours no seller took. */
function splitLevel(tierWork: number[][], h: number, who: readonly SellerPart[], share: readonly number[]): number {
  let z = 0;
  for (const x of who) z += x.part;
  const byShare = !(z > 0);
  if (byShare) for (const x of who) z += share[x.i];
  if (!(z > 0)) return h;
  for (const x of who) tierWork[x.i][x.k] += (h * (byShare ? share[x.i] : x.part)) / z;
  return 0;
}

/** `h` physical work-hours to the providers as their cognitive work-hours here go (`tierWork` before them: by provider and
 *  tier), so the robot-bound part follows who does the work; with none yet, by `f` (customer share × the offer's gate ×
 *  autonomy) and inside a provider by its tier mix `tw`. */
function splitPhys(tierWork: number[][], h: number, f: readonly number[], tw: readonly (readonly number[])[]): number {
  if (!(h > 0)) return 0;
  const cog = tierWork.reduce((y, row) => y + row.reduce((z, x) => z + x, 0), 0);
  const rows = cog > 0 ? tierWork.map((row) => row.slice()) : tw.map((row, i) => row.map((x) => x * f[i]));
  const z = cog > 0 ? cog : rows.reduce((y, row) => y + row.reduce((u, x) => u + x, 0), 0);
  if (!(z > 0)) return h;
  rows.forEach((row, i) => row.forEach((x, k) => (tierWork[i][k] += (h * x) / z)));
  return 0;
}

/** One buyer market's cognitive AI work-hours a year by provider and tier (worldfx/adoption.ts): its groups `co` cut at
 *  today's bands, each piece's a × its level mass × `H` (the market's cognitive work-hours) split by splitLevel; `stranded`
 *  the hours on levels no seller with buyers here can do. */
function levelHours(co: Cohorts | undefined, bands: Omit<LevelWork, 'phys'>, room: number, H: number, share: readonly number[], tw: readonly (readonly number[])[]): { tierWork: number[][]; stranded: number } {
  const tierWork = tw.map((x) => filled(x.length, 0));
  let stranded = 0;
  for (const x of cohortPieces(co, bands, room)) {
    const h = x.a * x.mass * H;
    if (h > 0) stranded += x.band >= 0 ? splitLevel(tierWork, h, bands.who[x.band], share) : h;
  }
  return { tierWork, stranded };
}

/** Per provider its part of a market's target A* at `room`: Σ over the bands of their mass × room × its part there, on the
 *  cognitive share (1 − w_PHYS), plus w_PHYS × room × its physical part. */
function termsOf(lv: LevelWork, room: number, physW: number, physPart: readonly number[]): number[] {
  const term = physPart.map((x) => physW * room * x);
  let lo = -Infinity;
  lv.top.forEach((hi, b) => {
    const m = (1 - physW) * room * levelMass(lo, hi);
    for (const x of lv.who[b]) term[x.i] += m * x.part;
    lo = hi;
  });
  return term;
}

/** Each provider with AI work-hours (`hours`, by tier): its cost gate, buyer's cost per work-hour and autonomy are those of
 *  the tiers its buyers' work is done on (serving.ts buyerCostMixOf; attended in the US under the human-in-the-loop law),
 *  and its price what they pay (paidPrice); a provider with none keeps its customers' tier mix. So a tier nobody's work has
 *  reached yet moves none of them. */
function workedOffers(v: SecView, o: Pick<MarketMix, 'gate' | 'buyerCost' | 'autonomy' | 'prices'>, hours: readonly (readonly number[])[]) {
  hours.forEach((row, i) => {
    if (!row.some((x) => x > 0)) return;
    const bm = buyerCostMixOf(v.priced[i], row, v.wage);
    o.gate[i] = bm.gate;
    o.buyerCost[i] = bm.bc;
    o.autonomy[i] = v.hitl ? ATTENDED_AI_SHARE : bm.autonomy;
    o.prices[i] = paidPrice(row, v.tierPrice[i], o.prices[i]);
  });
}

/** A provider's tiers its buyers buy (`tw` > 0) as steps up the levels (choice.ts offerGain's order: cheapest serving cost
 *  first, each taking the levels above the cheaper ones'), with each tier's cost gate × autonomy (attended in the US under
 *  the human-in-the-loop law). */
function stairsOf(v: SecView, i: number, tw: readonly number[]): Stair[] {
  const L = v.priced[i];
  const idx: number[] = [];
  for (let k = 0; k < L.length; k++) if (tw[k] > 0) idx.push(k);
  idx.sort((x, y) => L[x].cost - L[y].cost || x - y);
  const out: Stair[] = [];
  let top = -Infinity;
  for (const k of idx) {
    const lvl = levelOfCover(L[k].a);
    if (!(lvl > top)) continue;
    out.push({ L: lvl, k, gu: buyerCostOf(L[k], L[k].price, v.wage).gate * (v.hitl ? ATTENDED_AI_SHARE : L[k].autonomy) });
    top = lvl;
  }
  return out;
}

/** What a provider's buyers pay per work-hour: its tiers' list prices `price` by its work-hours on each (`hours`); with
 *  none, `dflt` (its offer's price). */
function paidPrice(hours: readonly number[], price: readonly number[], dflt: number): number {
  let h = 0;
  let d = 0;
  for (let k = 0; k < hours.length; k++) {
    h += hours[k];
    d += hours[k] * price[k];
  }
  return h > 0 ? d / h : dflt;
}

/** A player sector product's candidate data (computeMix's list). */
interface Cand { dep: Deployment; g: number[]; tierG: number[][]; ch: Deployment['channel']; uses: ModelUse[]; tiers: ModelUse[][]; fx: ReturnType<typeof productFx>; tools: string[] }

/** One sector's lineups (region-independent, at cost): every provider's tiers on the sector's work (index 0 its own model;
 *  TIERS / RD-P02: other providers' real lineup models after it, lab state; RD-P01a: the player's products one after
 *  another, each its main model then its lineup entries), their kinds, for the player which product (cands index) and
 *  which tier of its lineup (productLineup order) each tier is, and per tier its key in the going-rate stock (a model's
 *  version id; the player's `<product id>|<version id>`, a model on two products priced on each). row[i]: provider i's own
 *  model's offer (the player's: its product whose main model covers most; unset where it sells nothing here). */
function sectorLines(s: GameStateV2, providers: readonly Provider[], playerIdx: number, cands: readonly Cand[], sid: SectorId, rate: number, offerBy: Map<string, Offer>, lineupBy: Map<string, Offer[]>) {
  const n = providers.length;
  const row: (Offer | undefined)[] = new Array(n);
  const lines: Offer[][] = [];
  const kind: TierKind[][] = [];
  const keys: string[][] = [];
  // A rival's tools act on the products that offer them (data/v2/tools.ts toolOffered), so its offer to the three business
  // markets can differ: `ch` the product it is sold on.
  const tierOffer = (p: Provider, v: SimpleModel | ModelVersion, fpt: number, ch: Deployment['channel']) => offerOf(s, [{ v, fpt, w: 1 }], sid, { markup: p.markup, rate, ud: p.ud, ...labToolOpts(p.tools, sid, ch) });
  for (let i = 0; i < n; i++) {
    const p = providers[i];
    if (p.model) row[i] = tierOffer(p, p.model, p.fpt ?? 2e12, GROUP_CHANNEL[BUYER_GROUP_IDS[0]]);
    lines.push(row[i] ? [row[i]!] : []);
    kind.push(row[i] ? ['model'] : []);
    keys.push(row[i] ? [p.model!.id] : []);
    if (!row[i] || i === playerIdx) continue;
    for (const x of p.tiers ?? []) {
      lines[i].push(tierOffer(p, x.model, x.fpt, GROUP_CHANNEL[BUYER_GROUP_IDS[0]]));
      kind[i].push('student');
      keys[i].push(x.model.id);
    }
  }
  const pt: { c: number; k: number }[] = [];
  if (playerIdx >= 0) playerLines(s, cands, sid, { row, lines, kind, keys, pt }, playerIdx, offerBy, lineupBy);
  // The other business markets: the first's lines, with a rival's own replaced where its tools differ there.
  const rows = [row];
  const lineBy = [lines];
  const variant = [0];
  for (let g = 1; g < BUYER_GROUP_IDS.length; g++) {
    const ch = GROUP_CHANNEL[BUYER_GROUP_IDS[g]];
    const rg = row.slice();
    const lg = lines.slice();
    for (let i = 0; i < n; i++) {
      const p = providers[i];
      if (!p.model || i === playerIdx || sameToolEffect(p.tools, sid, GROUP_CHANNEL[BUYER_GROUP_IDS[0]], ch)) continue;
      rg[i] = tierOffer(p, p.model, p.fpt ?? 2e12, ch);
      lg[i] = [rg[i]!, ...(p.tiers ?? []).map((x) => tierOffer(p, x.model, x.fpt, ch))];
    }
    const same = lg.every((L, i) => L === lines[i]);
    rows.push(same ? row : rg);
    lineBy.push(same ? lines : lg);
    variant.push(same ? 0 : g);
  }
  return { rows, lineBy, variant, kind, keys, pt };
}

/** Whether a rival's tools do the same to its offer on sector `sid`'s work sold on product `a` as on product `b`. */
function sameToolEffect(tools: readonly string[] | undefined, sid: SectorId, a: Deployment['channel'], b: Deployment['channel']): boolean {
  const x = labToolOpts(tools, sid, a);
  const y = labToolOpts(tools, sid, b);
  return x.dG === y.dG && x.hMult === y.hMult && toolGap(sid, x.tools) === toolGap(sid, y.tools);
}

/** sectorLines' player part: each sector product's lineup appended to the player's tiers (with its kinds, keys and pTiers
 *  entries); row[playerIdx] the offer of its product whose main model covers most (unset: it sells nothing here). */
function playerLines(s: GameStateV2, cands: readonly Cand[], sid: SectorId, out: { row: (Offer | undefined)[]; lines: Offer[][]; kind: TierKind[][]; keys: string[][]; pt: { c: number; k: number }[] }, pi: number, offerBy: Map<string, Offer>, lineupBy: Map<string, Offer[]>) {
  for (let c = 0; c < cands.length; c++) {
    const cd = cands[c];
    if (cd.ch === 'consumer') continue;
    const o = productOffer(s, cd.dep, sid, cd.uses, cd.fx, cd.tools);
    offerBy.set(`${cd.dep.id}|${sid}`, o);
    const line = productLineup(s, cd.dep, sid, o, cd.fx, cd.tiers, cd.tools);
    lineupBy.set(`${cd.dep.id}|${sid}`, line);
    for (let k = 0; k < line.length; k++) {
      out.lines[pi].push(line[k]);
      out.kind[pi].push(k === 0 ? 'model' : 'mini');
      out.keys[pi].push(`${cd.dep.id}|${k === 0 ? cd.dep.versionId : (cd.tiers[k - 1][0].v as ModelVersion).id}`);
      out.pt.push({ c, k });
    }
    if (!out.row[pi] || o.a > out.row[pi]!.a) out.row[pi] = o;
  }
}

/** A sector's listed going rates: per provider and tier its stock (fx.going), else the day's target (a new tier lists at
 *  its target). */
function listedGoing(stock: Record<string, Record<string, number>> | undefined, providers: readonly Provider[], g: SectorGoing): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < providers.length; i++) {
    const row: number[] = [];
    const st = stock?.[providers[i].key];
    for (let k = 0; k < g.target[i].length; k++) row.push(st?.[g.key[i][k]] ?? g.target[i][k]);
    out.push(row);
  }
  return out;
}

/** One sector × region's tiers at their prices: open-weight hosts at their offer's price (cost × OPEN_MARKUP); a closed
 *  seller's tier at its list price, the going rate `g[i][k]` (NaN: no other lab sells here, the cap) within the floor
 *  (cost × PRICE_FLOOR) and the cap (the value of an hour at its level, `value`·gS^L), × the player's stance (cost +
 *  stance × (list − cost)). Per tier the choice's view of it (Tier), its price and its offer at that price. */
function pricedTiers(providers: readonly Provider[], lines: readonly Offer[][], g: readonly (readonly number[])[], stance: (i: number, k: number) => number, value: number, gS: number) {
  const lineups: Tier[][] = [];
  const tierPrice: number[][] = [];
  const priced: Offer[][] = [];
  for (let i = 0; i < providers.length; i++) {
    const tl: Tier[] = [];
    const tp: number[] = [];
    const po: Offer[] = [];
    for (let k = 0; k < lines[i].length; k++) {
      const o = lines[i][k];
      let price = o.price;
      if (!providers[i].open) {
        const cap = value * Math.pow(gS, levelOfCover(o.a));
        const list = Math.max(o.cost * PRICE_FLOOR, Math.min(Number.isFinite(g[i][k]) ? g[i][k] : cap, cap));
        price = o.cost + stance(i, k) * (list - o.cost);
      }
      tl.push({ a: o.a, price, cost: o.cost });
      tp.push(price);
      po.push({ ...o, price });
    }
    lineups.push(tl);
    tierPrice.push(tp);
    priced.push(po);
  }
  return { lineups, tierPrice, priced };
}

/** What a sector × region's markets read of computeMix's per-sector arrays (indexed by sector). */
interface SecCtx {
  s: GameStateV2;
  providers: Provider[];
  pi: number;
  cands: Cand[];
  /** Per sector and buyer group the providers' offers and tier lines (a rival's tools act on the products that offer them,
   *  so they can differ between the markets), and per group the first group whose lines it shares. */
  offers: (Offer | undefined)[][][];
  lineOff: Offer[][][][];
  variants: number[][];
  kinds: TierKind[][][];
  goingNow: number[][][];
  pStance: number[][];
  pTiers: { c: number; k: number }[][];
  pTierG: number[][][];
  gOnSale: { sold: (boolean[] | undefined)[][]; key: number[]; dep: number[] }[];
  groups: (number[] | undefined)[][];
  brandPow: number[];
  acc: number[][];
  pg: (number[] | undefined)[];
  /** The PHYS gate's robot floor and its LOG bonus (domain G, OOM). */
  pfFloorG: number;
  pfLogG: number;
  hitlLaw: boolean;
}

/** One provider's offer to a market's buyers: its tier mix there and what it gives them (coverage, price, autonomy, cost
 *  gate, buyer's cost per work-hour, PHYS level). */
interface OfferTo { tw: number[]; fit: number; cover: number; price: number; autonomy: number; gate: number; bc: number; phys: number }

/** A sector × region's priced tiers and what every market reads of them. */
interface SecView {
  si: number;
  t: (typeof SECTOR_TASKS)[number];
  wage: number;
  hitl: boolean;
  lines: Offer[][];
  /** Per provider its own model's offer here (unset: it sells nothing here). */
  offers: (Offer | undefined)[];
  lineups: Tier[][];
  priced: Offer[][];
  /** Per provider and tier its list price here ($ per work-hour). */
  tierPrice: number[][];
  physOf: (gPhys: number) => number;
}

/** A provider's offer to buyers taking its tiers by `tw` (sum 1): its tiers' coverage (the most capable bought), price
 *  and fit by the mix, and the cost gate, buyer's cost and autonomy of serving.ts buyerCostMixOf (attended in the US under
 *  the human-in-the-loop law). `phys`: its PHYS level, from the tiers' PHYS G (`tierPhys`). */
function offerTo(v: SecView, i: number, tw: number[], tierPhys: (k: number) => number): OfferTo {
  const L = v.lines[i];
  let fit = 0;
  let a = 0;
  let price = 0;
  let phys = 0;
  for (let k = 0; k < L.length; k++) {
    const x = tw[k];
    if (!(x > 0)) continue;
    fit += x * L[k].fit;
    a = Math.max(a, L[k].a);
    price += x * v.lineups[i][k].price;
    phys += x * v.physOf(tierPhys(k));
  }
  const bm = buyerCostMixOf(v.priced[i], tw, v.wage);
  return { tw, fit, cover: a, price, autonomy: v.hitl ? ATTENDED_AI_SHARE : bm.autonomy, gate: bm.gate, bc: bm.bc, phys };
}

/** A market's customers' share-weighted numbers: domain G (PHYS robot-bound), PHYS level, buyer's cost, coverage and cost
 *  gate (the providers with a share and an offer here; normalised over them). */
function marketCustomers(sh: readonly number[], here: (i: number) => boolean, gv: (i: number) => number[] | undefined, o: Pick<MarketMix, 'buyerCost' | 'cover' | 'gate'>, phys: readonly number[]) {
  const mg = filled(ND, 0);
  let gsum = 0;
  let lePhys = 0;
  let pc = 0;
  let aCog = 0;
  let K = 0;
  let wsum = 0;
  for (let i = 0; i < sh.length; i++) {
    const x = sh[i];
    if (!x || !here(i)) continue;
    wsum += x;
    const g = gv(i);
    if (g) {
      for (let k = 0; k < ND; k++) mg[k] += x * (k === PHYS ? phys[i] : g[k]);
      gsum += x;
    }
    lePhys += x * phys[i];
    pc += x * o.buyerCost[i];
    aCog += x * o.cover[i];
    K += x * o.gate[i];
  }
  const z = wsum > 0 ? wsum : 1;
  if (gsum > 0) for (let k = 0; k < ND; k++) mg[k] /= gsum;
  return { mg, gsum, wsum, lePhys: lePhys / z, pCost: pc / z, aCog: aCog / z, K: K / z };
}

/** Every provider's offer before the markets (the other providers' is the same in every market: the choice splits a
 *  provider's buyers between its tiers by its own lineup alone), and their fit, tier mix and steps up the levels (stairsOf).
 *  The player's entries are filled per market (marketOf) and over the markets (playerOverMarkets). */
interface BaseOffers { cover: number[]; prices: number[]; autonomy: number[]; gate: number[]; buyerCost: number[]; phys: number[]; fit: number[]; tierW: number[][]; stairs: (Stair[] | undefined)[] }
function otherOffers(c: SecCtx, v: SecView, ch0: Choice): BaseOffers {
  const { providers, pi } = c;
  const has = (i: number) => i !== pi && !!v.offers[i];
  const other = providers.map((_, i) => (has(i) ? offerTo(v, i, tierMix(ch0, i, v.lines[i].length), () => c.pg[i]![PHYS]) : undefined));
  return {
    cover: providers.map((_, i) => (has(i) ? v.offers[i]!.a : 0)), // its own model's coverage
    prices: other.map((o) => o?.price ?? 0),
    autonomy: other.map((o) => o?.autonomy ?? 1),
    gate: other.map((o) => o?.gate ?? 0),
    buyerCost: other.map((o) => o?.bc ?? v.wage),
    phys: other.map((o) => o?.phys ?? 0),
    fit: providers.map((_, i) => (has(i) ? v.offers[i]!.fit : -Infinity)),
    tierW: providers.map((_, i) => other[i]?.tw ?? filled(v.lines[i].length, 0)),
    stairs: other.map((o, i) => (o ? stairsOf(v, i, o.tw) : undefined)),
  };
}

/** One buyer market `gi` of a sector × region: its stock, the player's offer to it (its product of the market's channel,
 *  MK-5b the hours-weighted mix of the tiers its buyers buy, each at its own fit, G and price; none: it offers these buyers
 *  nothing, and any stock it still holds does no work), its customers' numbers and its own AI work by level. */
function marketOf(c: SecCtx, v: SecView, r: RegionId, gi: number, wg: number, ch: Choice, base: BaseOffers): { m: MarketMix; po?: OfferTo; cu: ReturnType<typeof marketCustomers> } {
  const { s, providers, pi } = c;
  const w = s.hidden.timeline;
  const g = BUYER_GROUP_IDS[gi];
  const st = s.world.sectors[r][v.t.id];
  const sh = stockShares(s, providers, r, marketSeg(v.t.id, g), ch.target);
  const o = { cover: base.cover.slice(), prices: base.prices.slice(), autonomy: base.autonomy.slice(), gate: base.gate.slice(), buyerCost: base.buyerCost.slice() };
  const phys = base.phys.slice();
  const tw = base.tierW.slice();
  const stairs = base.stairs.slice();
  const { dc, po } = playerOfferIn(c, v, gi, ch, o, phys, tw, stairs);
  const here = (i: number) => !!v.offers[i] && (i !== pi || !!po);
  const pGv = po ? mixG(po.tw, c.pTierG[v.si]) : undefined;
  // The market's AI work: the cognitive part level by level, the offers as its work is done, then the physical part.
  const room = adoptionRoom(st.R, REGION_SCALE[r].adopt);
  const physW = v.t.physW;
  const H = wg * humanHoursOf(st);
  const co = st.cohorts[g];
  const bands = levelBands(sh, stairs);
  const { tierWork, stranded } = levelHours(co, bands, room, (1 - physW) * H, sh, tw);
  workedOffers(v, o, tierWork);
  const cu = marketCustomers(sh, here, (i) => (i === pi ? pGv : c.pg[i]), o, phys);
  const physF = physW > 0 ? v2LevelGate(w, 'PHYS', cu.lePhys, ECON.fMid + v.t.theta, ECON.fSpread) : 0;
  const physPart = sh.map((x, i) => (x > 0 && here(i) ? x * o.gate[i] * o.autonomy[i] * physF : 0));
  const lv: LevelWork = { ...bands, phys: physPart.reduce((y, x) => y + x, 0) };
  const physStranded = splitPhys(tierWork, physW * H * (co?.phys ?? 0), lv.phys > 0 ? physPart : sh, tw);
  const term = termsOf(lv, room, physW, physPart);
  const work = tierWork.map((row) => row.reduce((y, x) => y + x, 0));
  const m: MarketMix = {
    w: wg, ...(po ? { dep: c.cands[dc].dep.id } : {}), ch, sold: c.gOnSale[v.si].sold[gi], share: sh, target: ch.target,
    depTierW: po ? depTiers(c.pTiers[v.si], dc, work[pi] > 0 ? tierWork[pi] : po.tw) : [], ...o, lv, term, Astar: term.reduce((y, x) => y + x, 0), work, tierWork, stranded: stranded + physStranded,
    pCost: cu.wsum > 0 ? cu.pCost : v.wage, price: shareMean(sh, here, o.prices), F: (1 - physW) * cu.aCog + physW * physF, K: cu.wsum > 0 ? cu.K : 0,
    qAgency: 1 + (0.15 / oomPerLevel(w, Q_AGENCY_MID_L)) * Math.max(0, cu.mg[I.AGENCY] - gOfLevel(w, Q_AGENCY_MID_L)),
  };
  return { m, ...(po ? { po } : {}), cu };
}

/** The player's product `dc`'s entries of a per-tier row (pTiers order) as its lineup's, normalised (sum 1). */
function depTiers(pt: readonly { c: number }[], dc: number, row: readonly number[]): number[] {
  const out = pt.flatMap((x, k) => (x.c === dc ? [row[k]] : []));
  const z = out.reduce((y, x) => y + x, 0);
  return z > 0 ? out.map((x) => x / z) : out;
}

/** The share-weighted mean of `x` over the providers with a share and an offer here (0 with none). */
function shareMean(sh: readonly number[], here: (i: number) => boolean, x: readonly number[]): number {
  let z = 0;
  let y = 0;
  for (let i = 0; i < sh.length; i++) if (sh[i] > 0 && here(i)) {
    z += sh[i];
    y += sh[i] * x[i];
  }
  return z > 0 ? y / z : 0;
}

/** The player's offer to market `gi` (its product `dc` of the market's channel, cands index; -1 and no offer: none) put into
 *  the market's per-provider arrays, its tier mix and its steps up the levels. */
function playerOfferIn(c: SecCtx, v: SecView, gi: number, ch: Choice, o: Pick<MarketMix, 'cover' | 'prices' | 'autonomy' | 'gate' | 'buyerCost'>, phys: number[], tw: number[][], stairs: (Stair[] | undefined)[]): { dc: number; po?: OfferTo } {
  const pi = c.pi;
  const dc = pi >= 0 ? c.gOnSale[v.si].dep[gi] : -1;
  if (pi < 0) return { dc };
  if (dc < 0) {
    putOffer(o, phys, pi, { tw: [], fit: -Infinity, cover: 0, price: 0, autonomy: 1, gate: 0, bc: v.wage, phys: 0 });
    tw[pi] = filled(v.lines[pi].length, 0);
    stairs[pi] = undefined;
    return { dc };
  }
  const po = offerTo(v, pi, playerTierMix(ch, pi, c.pTiers[v.si], dc), (k) => c.pTierG[v.si][k][PHYS]);
  putOffer(o, phys, pi, po);
  tw[pi] = po.tw;
  stairs[pi] = stairsOf(v, pi, po.tw);
  return { dc, po };
}

/** Provider i's offer `x` into a market's per-provider arrays. */
function putOffer(o: Pick<MarketMix, 'cover' | 'prices' | 'autonomy' | 'gate' | 'buyerCost'>, phys: number[], i: number, x: OfferTo) {
  o.cover[i] = x.cover;
  o.prices[i] = x.price;
  o.autonomy[i] = x.autonomy;
  o.gate[i] = x.gate;
  o.buyerCost[i] = x.bc;
  phys[i] = x.phys;
}

/** The sector over its markets: stocks, targets, A*, F, K, costs and G weighted by w; work-hours (in all and by tier) summed. */
interface MarketSum { share: number[]; target: number[]; work: number[]; tierWork: number[][]; term: number[]; g: number[]; gz: number; Astar: number; F: number; K: number; pCost: number; price: number; qAgency: number }
function addMarket(sum: MarketSum, m: MarketMix, cu: ReturnType<typeof marketCustomers>) {
  const wg = m.w;
  for (let i = 0; i < m.share.length; i++) {
    sum.share[i] += wg * m.share[i];
    sum.target[i] += wg * m.target[i];
    sum.work[i] += m.work[i];
    sum.term[i] += wg * m.term[i];
    for (let k = 0; k < m.tierWork[i].length; k++) sum.tierWork[i][k] += m.tierWork[i][k];
  }
  sum.Astar += wg * m.Astar;
  sum.F += wg * m.F;
  sum.K += wg * m.K;
  sum.pCost += wg * m.pCost;
  sum.price += wg * m.price;
  sum.qAgency += wg * m.qAgency;
  if (cu.gsum > 0) {
    for (let k = 0; k < ND; k++) sum.g[k] += wg * cu.mg[k];
    sum.gz += wg;
  }
}

/** The player over the sector's buyers (into `base` at `pi`): its products' fit and coverage weighted by their work-hours
 *  there (by w where it has none); their price, autonomy, gate and buyer's cost weighted by w (workedTiers replaces them, and
 *  its tier mix, where it has work). */
function playerOverMarkets(base: BaseOffers, pi: number, pv: readonly { o: OfferTo; x: number; w: number }[], wage: number, nTiers: number) {
  const z = pv.reduce((a, p) => a + p.x, 0);
  const zw = pv.reduce((a, p) => a + p.w, 0);
  const byW = (f: (o: OfferTo) => number, dflt: number) => (zw > 0 ? pv.reduce((a, p) => a + p.w * f(p.o), 0) / zw : dflt);
  const byWork = (f: (o: OfferTo) => number, dflt: number) => (z > 0 ? pv.reduce((a, p) => a + p.x * f(p.o), 0) / z : byW(f, dflt));
  base.fit[pi] = byWork((o) => o.fit, -Infinity);
  base.cover[pi] = byWork((o) => o.cover, 0);
  base.prices[pi] = byW((o) => o.price, 0);
  base.autonomy[pi] = byW((o) => o.autonomy, 1);
  base.gate[pi] = byW((o) => o.gate, 0);
  base.buyerCost[pi] = byW((o) => o.bc, wage);
  base.tierW[pi] = filled(nTiers, 0);
}

/** Every provider with AI work-hours here (`tierWork`, summed over the markets): its tier mix (into `base.tierW`) is its
 *  work-hours by tier, and its gate, buyer's cost, autonomy and price those of that mix (workedOffers). */
function workedTiers(v: SecView, base: BaseOffers, tierWork: readonly (readonly number[])[]) {
  tierWork.forEach((row, i) => {
    const h = row.reduce((y, x) => y + x, 0);
    if (h > 0) base.tierW[i] = row.map((x) => x / h);
  });
  workedOffers(v, base, tierWork);
}

/** One sector × region of the world mix: the priced tiers, every buyer market's choice, stock, offers and own work
 *  (MarketMix), and the sector's numbers over its markets. */
function sectorMixOf(c: SecCtx, r: RegionId, ri: number, si: number): SectorMix {
  const { s, providers, pi } = c;
  const n = providers.length;
  const t = SECTOR_TASKS[si];
  const physCap = t.physW > 0 ? 15 * robotAvail(s, r, t.id) : 15;
  const physCapG = physCap >= 15 ? Infinity : gOfV2Level(s.hidden.timeline, 'PHYS', physCap);
  // A work-hour is worth the wage (the value cap of every price per work-hour).
  const wage = wagePerHour(t.id, r);
  const gS = levelValueG(t.id);
  const variant = c.variants[si];
  // Each market's tiers at their list prices (going rates within floor and cap; pricedTiers): the markets whose lines are
  // the same share one view (a rival's tools differ between the business markets only where a product offers them).
  const views: SecView[] = [];
  BUYER_GROUP_IDS.forEach((_, gi) => {
    if (variant[gi] !== gi) return void views.push(views[variant[gi]]);
    const lines = c.lineOff[si][gi];
    const { lineups, tierPrice, priced } = pricedTiers(providers, lines, c.goingNow[si], (i, k) => (i === pi ? c.pStance[si][k] : 1), wage, gS);
    views.push({
      si, t, wage, hitl: r === 'US' && c.hitlLaw, lines, offers: c.offers[si][gi], lineups, priced, tierPrice,
      physOf: (gPhys) => Math.min(Math.max(gPhys, c.pfFloorG) + (t.id === 'LOG' ? c.pfLogG : 0), physCapG),
    });
  });
  const mw: MarketWork = { V: wage, g: gS };
  const pt = c.pTiers[si];
  // RD-P03 (DD-02): each player product is its own offer (its lineup's tiers a group), sharing the player's brand and
  // access. MARKET-V4 V3: the sector's business work is three markets (small firms / large firms / vetted buyers,
  // market.ts buyerGroups), each choosing among the offers on sale in it (every other provider's; the player's product of
  // its channel); markets with the same offers make one choice.
  const bg = buyerGroups(t.id, r);
  const gr = c.gOnSale[si];
  const chOf = new Map<string, Choice>();
  const choiceOf = (gi: number) => {
    const key = `${gr.key[gi]}|${variant[gi]}`;
    let ch = chOf.get(key);
    if (!ch) chOf.set(key, (ch = ratioChoice(views[gi].lineups, c.brandPow, c.acc[ri], mw, c.groups[si], gr.sold[gi])));
    return ch;
  };
  const baseBy = new Map<SecView, BaseOffers>();
  const baseOf = (gi: number) => {
    let b = baseBy.get(views[gi]);
    if (!b) baseBy.set(views[gi], (b = otherOffers(c, views[gi], choiceOf(gi))));
    return b;
  };
  const g0 = Math.max(0, BUYER_GROUP_IDS.findIndex((g) => bg[g] > 0));
  const v = views[g0];
  const { lines, tierPrice, priced } = v;
  const base = baseOf(g0);
  const mk: SectorMix['mk'] = {};
  const sum: MarketSum = { share: filled(n, 0), target: filled(n, 0), work: filled(n, 0), tierWork: lines.map((L) => filled(L.length, 0)), term: filled(n, 0), g: filled(ND, 0), gz: 0, Astar: 0, F: 0, K: 0, pCost: 0, price: 0, qAgency: 0 };
  const pv: { o: OfferTo; x: number; w: number }[] = [];
  BUYER_GROUP_IDS.forEach((g, gi) => {
    if (!(bg[g] > 0)) return;
    const x = marketOf(c, views[gi], r, gi, bg[g], choiceOf(gi), baseOf(gi));
    mk[g] = x.m;
    addMarket(sum, x.m, x.cu);
    if (x.po) pv.push({ o: x.po, x: x.m.work[pi], w: bg[g] });
  });
  if (sum.gz > 0) for (let k = 0; k < ND; k++) sum.g[k] /= sum.gz;
  if (pi >= 0) playerOverMarkets(base, pi, pv, wage, lines[pi].length);
  workedTiers(v, base, sum.tierWork);
  // What a provider's buyers pay over the sector: its markets' prices by its work-hours in each (a rival's lines, and so its
  // list prices, can differ between markets).
  for (let i = 0; i < n; i++) if (sum.work[i] > 0) base.prices[i] = BUYER_GROUP_IDS.reduce((a, g) => a + (mk[g]?.work[i] ?? 0) * (mk[g]?.prices[i] ?? 0), 0) / sum.work[i];
  const playerLines: Record<string, Offer[]> = {};
  if (pi >= 0) for (let j = 0; j < pt.length; j++) (playerLines[c.cands[pt[j].c].dep.id] ??= []).push(priced[pi][j]);
  return {
    share: sum.share, target: sum.target, fit: base.fit, cover: base.cover, prices: base.prices, autonomy: base.autonomy, gate: base.gate, buyerCost: base.buyerCost,
    term: sum.term, work: sum.work, Astar: sum.Astar, H0: humanHoursOf(s.world.sectors[r][t.id]), g: domRecord(sum.g), qAgency: sum.qAgency,
    price: sum.price, pCost: sum.pCost, F: sum.F, K: sum.K, playerPrice: pi >= 0 ? base.prices[pi] : 0,
    tiers: { offers: lines, kind: c.kinds[si], price: tierPrice, weight: base.tierW }, mk, playerLines,
    rerun: { lineups: Object.fromEntries(BUYER_GROUP_IDS.map((g, gi) => [g, views[gi].lineups])) as Record<BuyerGroupId, Tier[][]>, brand: c.brandPow, acc: c.acc[ri], work: mw, groups: c.groups[si], tierDep: pt.map((x) => c.cands[x.c].dep.id) },
  };
}

/** The domain G of buyers taking tiers by `tw`: the tiers' G vectors (`tierG`) by the mix. */
function mixG(tw: readonly number[], tierG: readonly number[][]): number[] {
  const gv = filled(ND, 0);
  for (let k = 0; k < tw.length; k++) if (tw[k] > 0) for (let d = 0; d < ND; d++) gv[d] += tw[k] * tierG[k][d];
  return gv;
}

function computeMix(s: GameStateV2): WorldMix {
  const paid = paidDeployments(s);
  const ver = versionMap(s);
  const providers = providersOf(s, paid, ver);

  const pfFloor = 10 * techRamp(s, 'W16');
  const pfLog = 3 * techRamp(s, 'W19');
  const n = providers.length;
  const playerIdx = providers.findIndex((p) => p.key === 'player');
  const acc = REGIONS.map((r) => providers.map((p) => access(p, r)));
  // MK-7: no capacity penalty on the brand (deleted): a lab that turns buyers away loses them through its customer stock.
  const brandPow = providers.map((p) => p.brand);
  const rate = serveDollarsPerHour(s);

  // RD-P04: domain G vectors (OOM, general λ scale) from the same model the offer reads: other providers', and the
  // player's candidate products with their settings ΔG (productGVec).
  const w = s.hidden.timeline;
  const pg: (number[] | undefined)[] = providers.map((p) => (p.model ? gvecOf(s, p.model) : undefined));
  // MK-5b: tierG, the domain G of each tier of the product's lineup (productLineup order: its main model's g, then each
  // lineup entry's with the product's settings ΔG).
  const cands: Cand[] = [];
  for (const d of paid) {
    if (d.held) continue; // SR-19 x RD-P03: a product the Safety framework holds serves nobody, so it is no seller
    const mv = ver.get(d.versionId);
    if (!mv) continue;
    const tiers = productTierUses(s, d);
    const g = productGVec(s, d, mv);
    cands.push({ dep: d, g, tierG: [g, ...tiers.map((u) => productGVec(s, d, u[0].v as ModelVersion))], ch: d.channel, uses: productUses(s, d), tiers, fx: productFx(s, d), tools: productTools(s, d) });
  }
  // MK-5c decision: bestPublic stays the max over every public offer (the best capability on the market: the PHYS gate,
  // tech tree, misuse and macro read it), not a buyer-weighted mix.
  const bestPublic = bestPublicFrom(s, cands, pg);
  let bestPublicLg = 0;
  for (const c of cands) bestPublicLg = Math.max(bestPublicLg, ver.get(c.dep.versionId)!.Lg);
  for (const r of [...s.rivals, s.china.lab]) if (r.publicModel) bestPublicLg = Math.max(bestPublicLg, r.publicModel.Lg);

  // Per sector (region-independent): each provider's lineup on the sector's work (at cost), the player's main product
  // there, and the going rates (worldfx/prices.ts) with the keys of their stock.
  const S = SECTOR_TASKS.length;
  const offers: (Offer | undefined)[][][] = [];
  const offerBy = new Map<string, Offer>();
  const lineupBy = new Map<string, Offer[]>();
  const lineOff: Offer[][][][] = [];
  const variants: number[][] = [];
  const kinds: TierKind[][][] = [];
  const pTiers: { c: number; k: number }[][] = [];
  const going = {} as Record<SectorId, SectorGoing>;
  const goingNow: number[][][] = [];
  for (let si = 0; si < S; si++) {
    const t = SECTOR_TASKS[si];
    const x = sectorLines(s, providers, playerIdx, cands, t.id, rate, offerBy, lineupBy);
    // A tier's going rate is one per sector (its stock is the seller's list price for that model): the mean of the rates
    // against each market's lines (the same lines in every market unless a rival's tools differ between them).
    const seller = (lines: Offer[][]) => providers.map((p, i) => ({ lab: p.lab, closed: !p.open, tiers: lines[i], ...(i === playerIdx ? { lineup: x.pt.map((y) => y.c) } : {}) }));
    const byVariant = new Map<Offer[][], number[][]>();
    for (const L of x.lineBy) if (!byVariant.has(L)) byVariant.set(L, goingRateTargets(seller(L), GOING_MARKUP));
    const target = providers.map((_, i) => x.lineBy[0][i].map((__, k) => {
      const v = x.lineBy.map((L) => byVariant.get(L)![i][k]).filter(Number.isFinite);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
    }));
    going[t.id] = { key: x.keys, target };
    goingNow.push(listedGoing(s.world.fx.going?.[t.id], providers, going[t.id]));
    offers.push(x.rows);
    lineOff.push(x.lineBy);
    variants.push(x.variant);
    kinds.push(x.kind);
    pTiers.push(x.pt);
  }

  // MK-6: per sector the stance factor of each player tier's product (pTiers order).
  const pStance = pTiers.map((pt) => pt.map((x) => stanceFactor(cands[x.c].dep)));
  // RD-P03: seller groups per sector: the player's tiers grouped by product (cands index).
  const groups = pTiers.map((pt) => providers.map((_, i) => (i === playerIdx ? pt.map((x) => x.c) : undefined)));
  // MARKET-V4 V3: per sector and market (buyer group), which of the player's tiers are on sale there (its products of the
  // market's channel; undefined: every tier), a key of it (equal keys: the same choice; markets in which the player sells
  // nothing are the same choice) and the product sold there (cands index, -1: none).
  const gOnSale = pTiers.map((pt) => {
    const sold: (boolean[] | undefined)[][] = [];
    const key: number[] = [];
    const dep: number[] = [];
    for (let g = 0; g < BUYER_GROUP_IDS.length; g++) {
      if (playerIdx < 0) {
        sold.push(providers.map(() => undefined));
        key.push(-1);
        dep.push(-1);
        continue;
      }
      const ok = pt.map((x) => cands[x.c].ch === GROUP_CHANNEL[BUYER_GROUP_IDS[g]]);
      sold.push(providers.map((_, i) => (i === playerIdx ? ok : undefined)));
      key.push(ok.some(Boolean) ? g : -1);
      dep.push(pt.find((_, k) => ok[k])?.c ?? -1);
    }
    return { sold, key, dep };
  });
  // Per sector the player's tiers' domain G (pTiers order; MK-5b: its G in a market is the mix of the tiers its buyers buy).
  const pTierG = pTiers.map((pt) => pt.map((x) => cands[x.c].tierG[x.k]));
  // RD-P04a: the PHYS gate on domain G (OOM): v2's robot-bound PHYS level (floor 10·W16 ramp, +3·W19 on LOG, cap
  // 15·robots) and σ((Le_PHYS − fMid − θ)/fSpread) restated through the one λ (thresholds exact; +3 L at its 10 L slope).
  // CAL2-X: all v2 PHYS levels (v2 V0 PHYS 1) → gOfV2Level / v2LevelGate (the RD-U05 PHYS shift and v2's −4 L profile);
  // a full robot cap (15) does not bind, as v2's clamp at 15.
  const pfFloorG = gOfV2Level(w, 'PHYS', pfFloor);
  const pfLogG = pfLog * oomPerLevel(w, 10 - (V2_DOMAIN_OFF.PHYS ?? 0));
  const ctx: SecCtx = { s, providers, pi: playerIdx, cands, offers, lineOff, variants, kinds, goingNow, pStance, pTiers, pTierG, gOnSale, groups, brandPow, acc, pg, pfFloorG, pfLogG, hitlLaw: lawsInForce(s).hitl };
  const sec = {} as Record<RegionId, Record<SectorId, SectorMix>>;
  REGIONS.forEach((r, ri) => {
    const row = {} as Record<SectorId, SectorMix>;
    for (let si = 0; si < S; si++) row[SECTOR_TASKS[si].id] = sectorMixOf(ctx, r, ri, si);
    sec[r] = row;
  });

  // Consumer market (the consumer-chat work type; price per subscriber-month).
  const cFit = filled(n, -Infinity);
  // A7 / RD-P02: the consumer-chat fit and coverage of each provider's free tier (what most users get): its cheapest real
  // model to serve (lowest FLOP per token among its model and lineup; the player's: chatFreeTier).
  const cFree = filled(n, -Infinity);
  const cFreeA = filled(n, 0);
  const cCover = filled(n, 0);
  // MARKET-V4 B5: a paying user's month's serving cost at the standard plan's allowance (planCost) of each Chat seller.
  const cCost = filled(n, NaN);
  // The serving of one subscriber and one free user: model FLOP per token, reasoning factor, decode utilisation.
  const cServe: ({ fpt: number; tau: number; ud: number; ffpt: number; ftau: number } | undefined)[] = filled(n, 0).map(() => undefined);
  const cSocial = filled(n, gOfLevel(w, 0));
  const cApp = providers.map((p) => p.appeal);
  let cDep: string | undefined;
  for (let i = 0; i < n; i++) {
    const p = providers[i];
    const g = pg[i];
    if (g) cSocial[i] = g[I.SOCIAL];
    if (!p.model) continue;
    const o = offerOf(s, [{ v: p.model, fpt: p.fpt ?? 2e12, w: 1 }], 'CHAT', chatOpts(p, rate));
    cFit[i] = o.fit;
    const lf = labFreeTier(s, p, o, rate);
    const of = lf.offer;
    cFree[i] = of.fit;
    cFreeA[i] = of.a;
    cCover[i] = o.a;
    const ud = p.ud ?? decodeUtilNow(s);
    cCost[i] = planCost(s, p.fpt ?? 2e12, tokEff(p.model), ud);
    cServe[i] = { fpt: p.fpt ?? 2e12, tau: tokEff(p.model), ud, ffpt: lf.fpt, ftau: tokEff(lf.model) };
  }
  if (playerIdx >= 0) {
    let seen = false;
    for (const c of cands) {
      if (c.ch !== 'consumer') continue;
      const x = fxOn(c.fx, 'CHAT');
      const ud = decodeUtilNow(s);
      const o = offerOf(s, c.uses, 'CHAT', { dG: settingsDG(c.dep) + x.dG, hMult: x.hMult, markup: 1, rate, ud });
      const ft = chatFreeTier(s, c.dep);
      const q = ft?.cover ?? o.a;
      // The player's Chat product with the best free tier is the one its users choose.
      if (!seen || q > cFreeA[playerIdx]) {
        seen = true;
        cFit[playerIdx] = o.fit;
        cFree[playerIdx] = ft?.fit ?? o.fit;
        cFreeA[playerIdx] = q;
        cCover[playerIdx] = o.a;
        cCost[playerIdx] = planCost(s, c.uses[0]?.fpt ?? 2e12, tokEff(c.uses[0]?.v), ud);
        cServe[playerIdx] = { fpt: c.uses[0]?.fpt ?? 2e12, tau: tokEff(c.uses[0]?.v), ud, ffpt: ft?.fpt ?? c.uses[0]?.fpt ?? 2e12, ftau: ft?.tau ?? tokEff(c.uses[0]?.v) };
        cDep = c.dep.id;
        cApp[playerIdx] = appealOf(ver.get(c.dep.versionId)) * chatToolAppeal(c.tools);
        cSocial[playerIdx] = c.g[I.SOCIAL];
      }
    }
  }
  const plan = planTargets(s, providers, cCost, cFit);
  const cPrice = plan.list;
  const cSub = cServe.map((x, i) => (x ? subscriberDay(s, x.fpt, x.tau, x.ud, cPrice[i]) : undefined));
  const cFreeDay = cServe.map((x) => (x ? freeUserDay(s, x.ffpt, x.ftau, x.ud) : undefined));
  const consumer = {} as Record<RegionId, ConsumerMix>;
  REGIONS.forEach((r, ri) => {
    const cBrand = providers.map((p, i) => p.brand * cApp[i]);
    // A5: users choose an app by quality alone: most pay nothing (free users ≈ 95%), so the subscription price is not in
    // their choice; subscribers' price response is the paid-share stock. MARKET-V4 B5: the quality they choose on is the
    // free tier's coverage of consumer chat, the offer they get (each lab's cheapest real model; RD-P02), by ratio.
    const target = chatShares(cFreeA, acc[ri], cBrand);
    const share = stockShares(s, providers, r, 'consumer', target);
    let bestCover = 0;
    for (let i = 0; i < n; i++) if (acc[ri][i] > 0 && cCover[i] > bestCover) bestCover = cCover[i];
    let soc = 0;
    for (let i = 0; i < n; i++) soc += share[i] * cSocial[i];
    const pp = playerIdx >= 0 ? cPrice[playerIdx] : 0;
    // A2b: paid share per provider, a stock (fx.paid) toward (p0 + p1·gap)·(going price ÷ price)^ε, gap the paid model's
    // coverage less its free tier's, the going price the users' share-weighted subscription price among plans at or below
    // the willingness to pay; absent = its target.
    let gw = 0;
    let gp = 0;
    for (let i = 0; i < n; i++) if (share[i] > 0 && cPrice[i] > 0 && cPrice[i] <= CONSUMER_MKT.wtpMonth * (1 + 1e-9)) {
      gw += share[i];
      gp += share[i] * cPrice[i];
    }
    const going = gw > 0 ? gp / gw : CONSUMER_MKT.wtpMonth;
    const gap = cCover.map((a, i) => Math.max(0, a - cFreeA[i]));
    const paidTarget = gap.map((x, i) => (cFit[i] === -Infinity ? 0 : paidShareTarget(x, cPrice[i], going)));
    const pst = s.world.fx.paid?.[r];
    const paid = providers.map((p, i) => pst?.[p.key] ?? paidTarget[i]);
    consumer[r] = {
      share, target, socialGs: cSocial, socialG: soc, fit: cFit, freeFit: cFree, cover: cCover, prices: cPrice, freeCover: cFreeA, gap, atLimit: cSub.map((x) => x?.atLimit ?? 0), freeAtLimit: cFreeDay.map((x) => x?.atLimit ?? 0), servedSub: cSub.map((x) => x?.served ?? 0), servedFree: cFreeDay.map((x) => x?.served ?? 0), bestCover, paid, paidTarget, going,
      ...(cDep ? { playerDep: cDep } : {}), playerPrice: pp,
    };
  });
  return { providers, sec, consumer, plan, going, bestPublic, bestPublicLg, offerBy, lineupBy };
}

const chatOpts = (p: Provider, rate: number) => ({ markup: p.markup, rate, ud: p.ud, ...labToolOpts(p.tools, 'CHAT', 'consumer') });
/** A non-player lab's free tier on consumer chat (RD-P02, MARKET-V4 B5): the cheapest to serve (lowest FLOP per token) of
 *  its model and its lineup's tiers that holds the model's chat fit less FREE_TIER.oom, the rule the player's default free
 *  tier follows (worldfx/serving.ts freeTierVersion), so every lab's free tier is the same kind of choice. `main`: the
 *  provider's offer on its own model (consumer chat). */
export function labFreeTier(s: GameStateV2, p: Provider, main: Offer, rate: number = serveDollarsPerHour(s)): { model: SimpleModel | ModelVersion; fpt: number; offer: Offer } {
  let free = { model: p.model as SimpleModel | ModelVersion, fpt: p.fpt ?? 2e12, offer: main };
  for (const x of p.tiers ?? []) {
    if (!(x.fpt < free.fpt)) continue;
    const o = offerOf(s, [{ v: x.model, fpt: x.fpt, w: 1 }], 'CHAT', chatOpts(p, rate));
    if (o.fit >= main.fit - FREE_TIER.oom) free = { model: x.model, fpt: x.fpt, offer: o };
  }
  return free;
}

/** MARKET-V4 B5: each Chat plan's list price and going-rate target. A closed seller lists at PLAN_MARKUP × the lower median,
 *  over the labs other than its own, of a paying user's month's serving cost at the standard allowance (planCost), floored
 *  at its own cost × PRICE_FLOOR and capped at the willingness to pay (no other lab: the cap); the list price is the stock
 *  fx.planP moving toward it at PRICE_TAU (a seller with none lists at its target). Open-weight hosts list a flat
 *  OPEN_PLAN_SHARE of the cap (≥ cost). Same idea as the business going rates (worldfx/prices.ts), no margin stocks. */
function planTargets(s: GameStateV2, providers: readonly Provider[], cost: readonly number[], fit: readonly number[]): WorldMix['plan'] {
  const n = providers.length;
  const wtp = CONSUMER_MKT.wtpMonth;
  const target = filled(n, NaN);
  const list = filled(n, 0);
  const stock = s.world.fx.planP;
  for (let i = 0; i < n; i++) {
    if (!(fit[i] > -Infinity) || !(cost[i] >= 0)) continue;
    const p = providers[i];
    if (p.open) {
      list[i] = Math.max(cost[i], OPEN_PLAN_SHARE * wtp);
      continue;
    }
    const others: number[] = [];
    for (let j = 0; j < n; j++) if (providers[j].lab !== p.lab && cost[j] >= 0) others.push(cost[j]);
    others.sort((x, y) => x - y);
    const going = others.length ? Math.min(wtp, PLAN_MARKUP * others[(others.length - 1) >> 1]) : wtp;
    target[i] = Math.max(PRICE_FLOOR * cost[i], going);
    list[i] = stock?.[p.key] ?? target[i];
  }
  return { list, target, cost: [...cost] };
}

/** Per player sector product, the share of the sector's buyers who buy from it: over the markets it sells in, the
 *  market's weight × the player's customer stock there (certification's friction cut reads it, worldfx/sectors.ts). */
export function playerCustomerParts(m: SectorMix, pi: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (pi < 0) return out;
  for (const g of BUYER_GROUP_IDS) {
    const x = m.mk[g];
    if (x?.dep) out[x.dep] = (out[x.dep] ?? 0) + x.w * (x.share[pi] ?? 0);
  }
  return out;
}

/** MK-7 (M7): customer-stock targets on served hours (revenue.ts), per region and sector market (marketSeg) and for
 *  consumers; absent: the choice's target. */
export interface ServedTargets { sec: Record<RegionId, Record<string, number[]>>; consumer: Partial<Record<RegionId, number[]>> }

/**
 * MK-7 (M7): the choice of market `g` here re-run without some offers: the player's products in `dropDeps` (their
 * tiers off sale in the group's market) and the providers in `dropProv` (every tier left out: MK-8's capacity-bound
 * rivals). The same priced tiers, brands and access as the market's choice, so shares compare one to one; Choice.labs is 0 where no offer is left that gains.
 */
export function rerunChoice(m: SectorMix, g: BuyerGroupId, playerIdx: number, dropDeps: ReadonlySet<string>, dropProv?: ReadonlySet<number>): Choice | undefined {
  const bg = m.mk[g];
  if (!bg) return undefined;
  const x = m.rerun;
  const sold = x.lineups[g].map((L, i) => {
    if (dropProv?.has(i)) return L.map(() => false);
    if (i !== playerIdx) return bg.sold[i];
    const base = bg.sold[i];
    return x.tierDep.map((id, k) => (base ? base[k] : true) && !dropDeps.has(id));
  });
  return ratioChoice(x.lineups[g], x.brand, x.acc, x.work, x.groups, sold);
}

/** The stocks that move toward their targets: the buyers' (customers per segment, paid shares) and the list prices. What the
 *  tick advances and what a preview averages over a year. */
type BuyerStocks = Pick<WorldFxState, 'cust' | 'paid'>;
type PriceStocks = Pick<WorldFxState, 'planP' | 'going'>;

/** The buyers' stocks after moving the fraction `frac(tau)` of the way toward their targets, tau the stock's time constant
 *  in years (CUSTOMER_TAU per segment, CONSUMER_MKT.paid.tau). Pure: the tick (advanceCustomers) and the previews
 *  (yearMeanBuyers) call this one function and differ only in `frac`. Segments with no stock start at the target (no jump on
 *  day 0); providers that left drop out; a new provider starts at 0 and grows. */
function movedBuyers(s: GameStateV2, mix: WorldMix, served: ServedTargets | undefined, frac: (tau: number) => number): BuyerStocks {
  const fx = s.world.fx;
  const ps = mix.providers;
  const cust: BuyerStocks['cust'] = { US: {}, CN: {}, ROW: {} };
  const paid: BuyerStocks['paid'] = { US: {}, CN: {}, ROW: {} };
  const step = (r: RegionId, seg: string, target: number[], tau: number) => {
    const old = fx.cust?.[r]?.[seg];
    const k = frac(tau);
    const out: Record<string, number> = {};
    const keys: string[] = [];
    let sum = 0;
    for (let i = 0; i < ps.length; i++) {
      const key = ps[i].key;
      const x = old ? (old[key] ?? 0) + (target[i] - (old[key] ?? 0)) * k : target[i];
      if (x > 1e-6) {
        if (!(key in out)) keys.push(key);
        out[key] = x;
        sum += x;
      }
    }
    for (const key of keys) out[key] = Math.round((out[key] / (sum || 1)) * 1e6) / 1e6;
    cust[r][seg] = out;
  };
  // A2b: paid shares (not normalised: each provider's own share of its users who subscribe). A new provider starts at
  // its target (its users arrive through the user-share stock).
  const kPaid = frac(CONSUMER_MKT.paid.tau);
  for (const r of REGIONS) {
    // MK-7: toward the targets on served hours where the revenue system rationed (revenue.ts servedTargets).
    for (const t of SECTOR_TASKS) {
      const mk = mix.sec[r][t.id].mk;
      for (const g of BUYER_GROUP_IDS) {
        const x = mk[g];
        if (!x) continue;
        const seg = marketSeg(t.id, g);
        step(r, seg, served?.sec[r]?.[seg] ?? x.target, t.gov ? CUSTOMER_TAU.gov : CUSTOMER_TAU.sector);
      }
    }
    step(r, 'consumer', served?.consumer[r] ?? mix.consumer[r].target, CUSTOMER_TAU.consumer);
    const cm = mix.consumer[r];
    const old = fx.paid?.[r] ?? {};
    const out: Record<string, number> = {};
    mix.providers.forEach((p, i) => {
      if (cm.fit[i] === -Infinity) return;
      const x = old[p.key];
      out[p.key] = Math.round((x === undefined ? cm.paidTarget[i] : x + (cm.paidTarget[i] - x) * kPaid) * 1e7) / 1e7;
    });
    paid[r] = out;
  }
  return { cust, paid };
}

/** Move every segment's customer stock toward its logit target, and the list prices toward the going rates (daily; V4.2). */
export function advanceCustomers(s: GameStateV2, mix: WorldMix, dt = 1 / 365, served?: ServedTargets) {
  Object.assign(s.world.fx, movedBuyers(s, mix, served, (tau) => Math.min(1, dt / tau)), movedPrices(s, mix, Math.min(1, dt / PRICE_TAU)));
}

/** The fraction of the way to its target that a stock with time constant `tau` (years) has covered on average over the
 *  next `years`: an exponential's mean, s* + (s0 − s*)·(τ/T)(1 − e^(−T/τ)), so 1 − (τ/T)(1 − e^(−T/τ)). 0 for no time. */
export const yearMeanFrac = (years: number) => (tau: number) => (years > 0 ? 1 - (tau / years) * (1 - Math.exp(-years / tau)) : 0);

/** The list prices as they average over the next `years` if the going rates held (MARKET-V4 V11, rule 7): the tick's own
 *  step with the exponential's mean in place of a day's fraction. The state is not changed. */
export const yearMeanPrices = (s: GameStateV2, mix: WorldMix, years: number): PriceStocks => movedPrices(s, mix, yearMeanFrac(years)(PRICE_TAU));

/** The buyers' stocks as they average over the next `years` if their targets held, `mix` the market the targets are read
 *  from (a preview reads them at the settled prices, which move in a month against a customer's eight); `served` as the tick
 *  passes it (the revenue readout's served targets). The state is not changed. */
export const yearMeanBuyers = (s: GameStateV2, mix: WorldMix, years: number, served?: ServedTargets): BuyerStocks => movedBuyers(s, mix, served, yearMeanFrac(years));

const sig6 = (x: number) => Number(x.toPrecision(6));
/** MARKET-V4 B4: each closed seller's listed going rate per sector and tier moves the fraction k toward the day's target
 *  (fx.going; a tier with no stock starts at its target, sellers and tiers that left drop out). B5: the Chat plans' list
 *  prices (fx.planP) the same way. */
function movedPrices(s: GameStateV2, mix: WorldMix, k: number): PriceStocks {
  const fx = s.world.fx;
  const planP: Record<string, number> = {};
  mix.providers.forEach((p, i) => {
    const x = mix.plan.target[i];
    if (Number.isFinite(x)) planP[p.key] = sig6(mix.plan.list[i] + (x - mix.plan.list[i]) * k);
  });
  const going: NonNullable<PriceStocks['going']> = {};
  for (const t of SECTOR_TASKS) {
    const g = mix.going[t.id];
    const old = fx.going?.[t.id];
    const out: Record<string, Record<string, number>> = {};
    mix.providers.forEach((p, i) => {
      const was = old?.[p.key];
      let row: Record<string, number> | undefined;
      g.target[i].forEach((x, j) => {
        if (!Number.isFinite(x)) return;
        const key = g.key[i][j];
        const y = was?.[key];
        (row ??= {})[key] = sig6(y === undefined ? x : y + (x - y) * k);
      });
      if (row) out[p.key] = row;
    });
    going[t.id] = out;
  }
  return { planP, going };
}

/** The start state's customer stocks (core/init): every segment at its day-0 target (the consumer start is the reach,
 *  A6b P5). */
export function initCustomerStocks(s: GameStateV2) {
  const mix = computeMix(s);
  const fx = s.world.fx;
  fx.cust = { US: {}, CN: {}, ROW: {} };
  const put = (r: RegionId, seg: string, sh: number[]) => {
    const row: Record<string, number> = {};
    mix.providers.forEach((p, i) => {
      if (sh[i] > 1e-6) row[p.key] = Math.round(sh[i] * 1e6) / 1e6;
    });
    fx.cust[r][seg] = row;
  };
  for (const r of REGIONS) {
    for (const t of SECTOR_TASKS) for (const g of BUYER_GROUP_IDS) {
      const x = mix.sec[r][t.id].mk[g];
      if (x) put(r, marketSeg(t.id, g), x.target);
    }
    put(r, 'consumer', mix.consumer[r].target);
  }
}

/** What buyers pay for the hours at levels (lo, hi] (OOM; e.g. just below V0's level) of a sector's work in a region, at
 *  the customer stocks: per market (SectorMix.mk), each provider's stock there × the market's weight × the hours its offer
 *  on sale there buys in the window on each tier (choice.ts offerHoursIn). */
export interface LevelPaid {
  /** Price per work-hour ($) and the H100e-hours per work-hour of the tiers bought there. */
  price: number;
  hph: number;
  /** Share of the window's hours on providers' own models, on the player's product minis, on other providers' students. */
  byKind: Record<TierKind, number>;
  /** Share of the window's hours by provider key. */
  byProvider: Record<string, number>;
  /** The price the same buyers would pay if every provider sold them its own model (no cheap tiers). */
  ownModelPrice: number;
}
export function levelPaid(mix: WorldMix, r: RegionId, sid: SectorId, lo: number, hi: number): LevelPaid {
  const m = mix.sec[r][sid];
  const { offers, kind, price } = m.tiers;
  const x = m.rerun;
  const parts: { i: number; k: number; q: number }[] = [];
  let sum = 0;
  for (const g of BUYER_GROUP_IDS) {
    const bg = m.mk[g];
    if (!bg || !(bg.w > 0)) continue;
    bg.share.forEach((sh, i) => {
      if (!(sh > 0)) return;
      for (const idx of offersOf(x.lineups[g][i].length, x.groups[i], bg.sold[i])) {
        offerHoursIn(x.lineups[g][i], idx, x.work, lo, hi).forEach((h, k) => {
          const q = sh * bg.w * h;
          if (!(q > 0)) return;
          parts.push({ i, k, q });
          sum += q;
        });
      }
    });
  }
  const out: LevelPaid = { price: 0, hph: 0, byKind: { model: 0, mini: 0, student: 0 }, byProvider: {}, ownModelPrice: 0 };
  for (const { i, k, q } of parts) {
    const w = q / (sum || 1);
    out.price += w * price[i][k];
    out.hph += w * offers[i][k].hph;
    out.byKind[kind[i][k]] += w;
    out.byProvider[mix.providers[i].key] = (out.byProvider[mix.providers[i].key] ?? 0) + w;
    out.ownModelPrice += w * price[i][0];
  }
  return out;
}
