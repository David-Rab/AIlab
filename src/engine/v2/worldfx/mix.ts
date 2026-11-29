// World model mix: which providers' models each sector in each region uses, what they offer on the sector's work and at
// what price (V2-SPEC §3.11.1; model v3 V4: design/MODEL-V3.md §7.3–7.4, design/archive/V3-BUILD.md "V4 notes"). Owner: WS5.
//
// Providers: the player (RD-P03: each of its paid sector products its own seller inside the choice, sharing the
// player's brand and reach; its fit / level readouts are its best product's), the player's open-weights release, each
// active rival's public model, and DeepCent's public model. Per sector s (its work type, worldfx/serving.ts):
//   offer_X   = fit (OOM), coverage a, cost and price per work-hour of X's model and its lineup's tiers. MARKET-V4 B4
//               going-rate prices: every closed seller's tier (the player's per product, each rival's, DeepCent's) lists
//               at the going rate for the hours it does (worldfx/prices.ts: GOING_MARKUP × the median of the OTHER labs'
//               cheapest capable serving cost, averaged over those hours; never its own cost), a stock (fx.going) toward
//               the day's rate at PRICE_TAU; floored at its cost × PRICE_FLOOR, capped at the value of an hour at its level;
//               the player's 'share' stance takes WIN_SHARE_FRACTION of the margin. MK-9: Chat plans at cost + the plan
//               margin (planTargets, ≤ wtp). Open weights: hosts at cost × OPEN_MARKUP. Business buys per work-hour only.
//   target_X  = MARKET-V4 B4: the buyers' choice of a whole offer (worldfx/choice.ts: a logit on each offer's gain over its
//               hours by level, against doing the work by hand) among every provider's lineup (TIERS: its model and its
//               real lineup models; each player product its own offer, playerProdW its part of the player's hours);
//               MARKET-V4 V3 (B3): one choice per market (small firms → API, large firms → Enterprise, vetted buyers →
//               Vetted; data/v2/market.ts buyerGroups), each over the offers of its own market only (every other
//               provider's, and the player's product of that channel if it has one: no buyer falls back to another
//               product, GROUP_CHANNEL), target and the player's split the markets' weighted sum (one customer stock per
//               provider, M4); X's prices and costs are its customers' tier mix. A8: buyers multi-home: X is in a
//               buyer's choice set with probability R_X, its reach (a stock toward the labs firms add, MULTI_HOMING:
//               each firm contracts with the providers it ranks best, reachTargets; open weights: their access). Consumers: exp(SHARE_SLOPE_G·Δfit) ·
//               access · brand (V4.2's logit without the price term: users choose by quality, most pay nothing)
//   share_X   = the segment's customer stock, moving toward target_X at the segment's speed (CUSTOMER_TAU)
//   F         = (1 − w_PHYS)·Σ share·a + w_PHYS·σ((Le_PHYS − fMid − θ)/fSpread)    (PHYS stays robot-bound)
//   K         = Σ share·σ(ln(wage ÷ (price + wage/λ))/0.7)     the cost gate on a work-hour (serving.ts boughtLeverageOf)
//   L_X       = X's leverage: its tier mix's (λ − 1)·gate, the work-hours AI adds per person-hour of use (serving.ts leverageMixOf; ≤ AGENT_WORK.attended under the US
//               human-in-the-loop law in the US); with its coverage × gate and the sector's person-hours P and work demand
//               H* it sets X's AI work-hours here (worldfx/use.ts aiWorkTerms; SectorMix.work)
// The consumer market is the same on the consumer-chat work type, priced per subscriber-month; each provider's paid share
// of its users is a second stock (A2b, CONSUMER_MKT.paid). prices[] are per work-hour, each tier's at most the value of an
// hour at its level (data/v2/market.ts levelValueG).
// RD-P04: capability reaches the world by one path: each model's domain G (OOM, models/capability.ts domainScaleG; the
// player's products with the settings ΔG their offer has; MK-5b: the player's fit, coverage and G per sector-region the
// hours-weighted mix of the tiers its buyers buy, per market, not its best product's). SectorMix.g (share-weighted), the consumer SOCIAL G and
// bestPublic (max) are what the Bass q, the PHYS gate, control and the tech tree read; no display levels here.
import { SECTORS, REGIONS, ECON } from '../../../data/v2/sectors';
import { DOMAIN_IDS } from '../../../data/v2/calibration';
import { AGENT_WORK, CONSUMER_MKT, CUSTOMER_TAU, GOING_MARKUP, OPEN_PLAN_SHARE, consumerPlanPrice, MULTI_HOMING, PRICE_ELASTICITY, PRICE_FLOOR, PRICE_TAU, SHARE_SLOPE_G } from '../../../data/v2/serving';
import { lawsInForce } from '../../../data/v2/laws';
import { memo } from '../core/memo';
import { PUBLIC } from '../world/public';
import { CHINA_ID } from '../models/labs';
import type { Deployment, DomainId, GameStateV2, LabId, ModelVersion, RegionId, RivalLab, SectorId, SectorState, SimpleModel, SystemCtx } from '../types';
import { robotAvail } from './robots';
import { aiWorkTerms, humanHoursOf, personHoursOf, workDemandOf } from './use';
import { mergeChoices, offerHoursIn, offersOf, surplusChoice, type Choice, type MarketWork, type Tier } from './choice';
import { goingRateTargets } from './prices';
import { levelOfCover } from './levels';
import { buyerGroups, levelValueG } from '../../../data/v2/market';
import { techRamp } from './util';
import { V2_DOMAIN_OFF, domainScaleG, gOfLevel, gOfV2Level, oomPerLevel, v2LevelGate } from '../models/capability';
import { flopPerToken } from '../departments/workfit';
import { decodeUtilNow } from '../models/stacks';
import { npcDecodeU, npcServeFpt } from '../npc/model';
import {
  boughtLeverageOf, chatToolAppeal, fptOfSimple, fxOn, labToolOpts, offerOf, stanceFactor,
  chatFreeTier, leverageMixOf, paidShareTarget, productFx, productLineup, productTierUses, productOffer, productTools, productUses, serveDollarsPerHour, settingsDG, subPrice,
  tokEff, wagePerHour, type ModelUse, type Offer,
} from './serving';

/** Open weights are served by hosts near cost (×1.2) [D]. */
export const OPEN_MARKUP = 1.2;

/** Channels that sell into sectors (API, Enterprise, Vetted: each its own market, GROUP_CHANNEL). Consumer is its own
 *  market; internal earns nothing. */
export const SECTOR_CHANNELS: Deployment['channel'][] = ['api', 'enterprise', 'vetted'];

/** A sector's business markets by buyer group (shares: data/v2/market.ts buyerGroups). */
export const BUYER_GROUP_IDS = ['small', 'large', 'vetted'] as const;
export type BuyerGroupId = (typeof BUYER_GROUP_IDS)[number];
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

export interface SectorMix {
  /** Customer stock shares by provider index (what the sector uses today), and the logit target they move toward. */
  share: number[];
  target: number[];
  /** Per provider: fit (OOM), coverage of the sector's cognitive work, price per work-hour ($, its customers' tier mix's).
   *  MK-5b: the player's fit and coverage are the hours-weighted mix of the tiers its buyers buy here (its products of
   *  the markets they sell in, and their tiers; no target share: its best product's main model). */
  fit: number[];
  cover: number[];
  prices: number[];
  /** MARKET-V4 Demand, per provider: leverage L (work-hours AI adds per person-hour of use, its tier mix's max(0, λ − 1)·gate, ≤
   *  AGENT_WORK.attended under the US human-in-the-loop law), cost gate K_i, buyer's cost per work-hour ($: price +
   *  wage ÷ λ), cap = its coverage of the sector's work (PHYS robot-bound) × K_i, and its AI work-hours a year here
   *  (A·H0 split by its term in A*, worldfx/use.ts aiWorkTerms at the sector's stored friction). */
  lev: number[];
  gate: number[];
  buyerCost: number[];
  cap: number[];
  work: number[];
  /** Person-hours of use a year P, human work-hours H0 and the work demand H* (H0 × expansion, use.ts workDemandOf). */
  person: number;
  H0: number;
  Hstar: number;
  expansion: number;
  /** RD-P04a: the market's share-weighted domain G on the general λ scale (OOM; models/capability.ts domainScaleG: each
   *  model's domain G, the player's products with their settings ΔG as in the offer); PHYS robot-bound. What the Bass q
   *  and the PHYS gate read. */
  g: Record<DomainId, number>;
  /** Share-weighted price per work-hour ($) and buyer's cost per AI work-hour ($). */
  price: number;
  pCost: number;
  /** Feasibility (coverage, PHYS robot-bound) and cost gate on the market's mix of models. */
  F: number;
  K: number;
  /** For the player: the deployment that serves this sector (its product whose main model covers most), its price per
   *  work-hour. */
  playerDep?: string;
  playerPrice: number;
  /** The buyers' choice (the markets' merged: targets, the labs' share of buyers, each provider's tier split), every
   *  provider's tiers (offers at cost, their kind and list price here) and its customers' hours by tier (weight[i][k],
   *  sum 1). */
  tiers: { choice: Choice; offers: Offer[][]; kind: TierKind[][]; price: number[][]; weight: number[][] };
  /** TIERS: per player product, its buyers' hours here by tier of its lineup (worldfx/serving.ts productLineup order:
   *  main model, then its real lineup entries; sum 1). */
  playerTierW: Record<string, number[]>;
  /** RD-P03 (DD-02): per player product, its part of the player's hours here (sum 1 over its sector products): the
   *  buyers' choice among the player's products, each its own seller in the surplus choice. */
  playerProdW: Record<string, number>;
  /** Per market present here (share w > 0; market.ts buyerGroups; GROUP_CHANNEL: the product it buys), its choice's
   *  provider targets and its split of the player's hours between the player's products (only those of the market's
   *  channel have any). `sold`: per provider the tiers on sale in this market (the player's: those of the market's channel;
   *  undefined: every tier). target and playerProdW above are these weighted by w and by the player's hours. */
  byGroup: Partial<Record<BuyerGroupId, { w: number; target: number[]; playerProdW: Record<string, number>; ch: Choice; sold: readonly (readonly boolean[] | undefined)[] }>>;
  /** MK-7 (M7): the choice's inputs, to re-run it for buyers turned away (rerunChoice) and for the level readouts
   *  (levelPaid): the priced tiers, brand, access, the market's buyers and the player's seller groups; tierDep: the player
   *  product of each of its tiers (its lineup in the choice's order). */
  rerun: { lineups: Tier[][]; brand: number[]; acc: number[]; work: MarketWork; groups: (number[] | undefined)[]; tierDep: string[] };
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
  /** MK-9 (M3, M5): the paid-plan market, one price per seller across regions. Per provider: its plan margin ($ per
   *  subscriber-month over its serving cost; the stock fx.planM; 0 for open weights and providers without Chat), its
   *  target (NaN: none), a paying user's serving cost a month and its share of all paying subscribers (s_paid, from the
   *  user-share and paid-share stocks); going: the users-weighted going plan price over the regions; mu: μ_plan
   *  (going ÷ CONSUMER_MKT.paid.elasticity at the sellers' targets). */
  plan: { margin: number[]; target: number[]; cost: number[]; share: number[]; going: number; mu: number };
  /** The sectors' going rates (fx.going moves toward their targets). */
  going: Record<SectorId, SectorGoing>;
  /** A8: per region and provider index, the share of sector buyers who buy from the provider at all (its reach, a
   *  stock: fx.secReach) and the target it moves toward (MULTI_HOMING). */
  reach: Record<RegionId, { stock: number[]; target: number[] }>;
  /** RD-P04b: best public domain G (OOM, general λ scale: max over the player's paid products with their settings ΔG and
   *  the other providers' models); the tech gates, science rate, control and macro read it. bestPublicLg: the best
   *  public general level λ(G) (the hype term). */
  bestPublic: Record<DomainId, number>;
  bestPublicLg: number;
  /** The player's offer per sector (its best product's). */
  playerOffers: Partial<Record<SectorId, Offer>>;
  /** P2: every player product's offer per sector as computed for this mix (key `<deployment id>|<sector>`). Only valid
   *  while the state is unchanged since the mix was computed (applyRevenue reuses it right after computing the mix). */
  offerBy: Map<string, Offer>;
  /** TIERS: every player sector product's lineup per sector (same key; productLineup order), valid as offerBy. */
  lineupBy: Map<string, Offer[]>;
}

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

/** A provider's customers' tier mix (sum 1): its split in the choice; where nothing of it is on sale in any market here,
 *  its own model alone (the player: none, 0 on every tier, as it sells nothing here). */
function tierMix(ch: Choice, i: number, len: number, player: boolean): number[] {
  const row = ch.tierW[i] ?? [];
  let any = player;
  for (const x of row) if (x > 0) any = true;
  if (any) return row.slice();
  const tw = filled(len, 0);
  if (len) tw[0] = 1;
  return tw;
}

/** RD-P03: the player's tier mix (tw, its lineups in pTiers order) → per product its part of the player's hours
 *  (prodW, sum 1) and its buyers' hours by tier of its lineup (tierW, sum 1). No choice at all (tw all 0): the best
 *  product by offer utility (`best`, a cands index) holds the player's customers. */
function prodSplit(tw: readonly number[], pt: readonly { c: number; k: number }[], best: number, cands: readonly { dep: Deployment }[]): { tierW: Record<string, number[]>; prodW: Record<string, number> } {
  const tierW: Record<string, number[]> = {};
  const prodW: Record<string, number> = {};
  let any = 0;
  for (const x of tw) any += x;
  for (let j = 0; j < pt.length; ) {
    const c = pt[j].c;
    let e = j;
    while (e < pt.length && pt[e].c === c) e++;
    let sum = 0;
    for (let k = j; k < e; k++) sum += tw[k] ?? 0;
    if (!(any > 0)) sum = c === best ? 1 : 0;
    const w = filled(e - j, 0);
    if (sum > 0 && any > 0) for (let k = j; k < e; k++) w[k - j] = (tw[k] ?? 0) / sum;
    else w[0] = 1;
    const dep = cands[c].dep;
    tierW[dep.id] = w;
    prodW[dep.id] = sum;
    j = e;
  }
  return { tierW, prodW };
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

/** Logit weights → shares (normalised): exp(slope·(fit − best)) · (price ÷ cheapest)^−ε · access · brand. */
function logit(fit: number[], price: number[], acc: number[], brand: number[]): number[] {
  const n = fit.length;
  let best = -Infinity;
  let pMin = Infinity;
  for (let i = 0; i < n; i++) if (acc[i] > 0 && fit[i] > -Infinity) {
    if (fit[i] > best) best = fit[i];
    if (price[i] > 0 && price[i] < pMin) pMin = price[i];
  }
  const out = filled(n, 0);
  if (best === -Infinity) return out;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (fit[i] === -Infinity || acc[i] <= 0) continue;
    const pr = price[i] > 0 && pMin < Infinity ? price[i] / pMin : 1;
    const w = (Math.exp(SHARE_SLOPE_G * (fit[i] - best)) * acc[i] * brand[i]) / Math.pow(pr, PRICE_ELASTICITY);
    out[i] = w;
    sum += w;
  }
  if (sum > 0) for (let i = 0; i < n; i++) out[i] /= sum;
  return out;
}

/**
 * A8 / REACH: the reach targets of a region's closed providers. Each firm can buy from provider i with probability
 * acc[i] (independently, as in the sector choice sets) and contracts with the `m` providers it ranks best among those:
 * a rank-ordered logit (Plackett–Luce: first pick ∝ e^lw over the reachable, the next ∝ e^lw over the rest, …).
 * R*_i = P(i is among a firm's picks), so Σ R* = the expected min(m, reachable providers): a firm's second contract
 * goes to the best of the others, however far ahead the first is (A8 took min(acc, m·w ÷ Σw), which lost that
 * contract whenever one lab's m·w ÷ Σw exceeded its access). lw[i] = ln brand + SHARE_SLOPE_G·(fit − best); −∞: not
 * a closed seller. Exact: every combination of the partially accessible providers, every ordered pick sequence.
 */
export function reachTargets(lw: readonly number[], acc: readonly number[], m: number): number[] {
  const n = lw.length;
  const out = filled(n, 0);
  const on: number[] = [];
  for (let i = 0; i < n; i++) if (lw[i] > -Infinity && acc[i] > 0) on.push(i);
  if (!on.length || m <= 0) return out;
  const partial = on.filter((i) => acc[i] < 1 - 1e-12);
  const incl = filled(n, 0);
  // Pick sequences without replacement from `left` (indices into lw), `k` picks to go, probability p so far.
  const pickFrom = (left: number[], k: number, p: number) => {
    if (k <= 0 || !left.length) return;
    if (left.length <= k) {
      for (const i of left) incl[i] += p;
      return;
    }
    let top = -Infinity;
    for (const i of left) if (lw[i] > top) top = lw[i];
    let W = 0;
    for (const i of left) W += Math.exp(lw[i] - top);
    for (let j = 0; j < left.length; j++) {
      const i = left[j];
      const q = (p * Math.exp(lw[i] - top)) / W;
      if (!(q > 0)) continue;
      incl[i] += q;
      if (k > 1) pickFrom(left.filter((_, x) => x !== j), k - 1, q);
    }
  };
  for (let mask = 0; mask < 1 << partial.length; mask++) {
    let p = 1;
    const set: number[] = [];
    for (const i of on) {
      const k = partial.indexOf(i);
      if (k < 0) set.push(i);
      else if (mask & (1 << k)) {
        p *= acc[i];
        set.push(i);
      } else p *= 1 - acc[i];
    }
    if (p > 0) pickFrom(set, Math.floor(m), p);
  }
  for (const i of on) out[i] = Math.min(acc[i], incl[i]);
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

/** MARKET-V4 Demand (worldfx/use.ts): one sector × region's person-hours of use P, human work-hours H0, work demand H*
 *  (at the buyers' share-weighted cost per work-hour `pCost`), per provider `cap` = its coverage of the sector's work
 *  (cognitive coverage, the market's robot-bound PHYS part) × its cost gate, and its AI work-hours a year: A·H0 split by
 *  its term in A* (aiWorkTerms at the stored friction; no term anywhere: by customer share). */
function sectorWork(st: SectorState, si: number, wage: number, pCost: number, share: readonly number[], lev: readonly number[], gate: readonly number[], cover: readonly number[], physF: number): Pick<SectorMix, 'person' | 'H0' | 'Hstar' | 'expansion' | 'cap' | 'work'> {
  const t = SECTOR_TASKS[si];
  const def = SECTORS[si];
  const person = personHoursOf(st, def.id);
  const H0 = humanHoursOf(st);
  const d = workDemandOf(def, H0, wage, pCost);
  const cap = gate.map((g, i) => ((1 - t.physW) * Math.min(1, cover[i]) + t.physW * physF) * g);
  const tm = aiWorkTerms(person, d.hours, st.R, share, lev, cap);
  const ai = st.A * H0;
  let z = 0;
  for (const x of share) z += x > 0 ? x : 0;
  const work = share.map((x, i) => (tm.sum > 0 ? (ai * tm.term[i]) / tm.sum : z > 0 && x > 0 ? (ai * x) / z : 0));
  return { person, H0, Hstar: d.hours, expansion: d.expansion, cap, work };
}

/** A player sector product's candidate data (computeMix's list). */
interface Cand { dep: Deployment; g: number[]; tierG: number[][]; ch: Deployment['channel']; uses: ModelUse[]; tiers: ModelUse[][]; fx: ReturnType<typeof productFx>; tools: string[] }

/** One sector's lineups (region-independent, at cost): every provider's tiers on the sector's work (index 0 its own model;
 *  TIERS / RD-P02: other providers' real lineup models after it, lab state; RD-P01a: the player's products one after
 *  another, each its main model then its lineup entries), their kinds, for the player which product (cands index) and
 *  which tier of its lineup (productLineup order) each tier is, and per tier its key in the going-rate stock (a model's
 *  version id; the player's `<product id>|<version id>`, a model on two products priced on each). `best`: the player's
 *  product whose main model covers most of the sector's work (the readouts' product here; row[playerIdx] its offer). */
function sectorLines(s: GameStateV2, providers: readonly Provider[], playerIdx: number, cands: readonly Cand[], sid: SectorId, rate: number, offerBy: Map<string, Offer>, lineupBy: Map<string, Offer[]>) {
  const n = providers.length;
  const row: (Offer | undefined)[] = new Array(n);
  const lines: Offer[][] = [];
  const kind: TierKind[][] = [];
  const keys: string[][] = [];
  const tierOffer = (p: Provider, v: SimpleModel | ModelVersion, fpt: number) => offerOf(s, [{ v, fpt, w: 1 }], sid, { markup: p.markup, rate, ud: p.ud, tools: p.tools, ...labToolOpts(s, p.tools, sid, v) });
  for (let i = 0; i < n; i++) {
    const p = providers[i];
    if (p.model) row[i] = tierOffer(p, p.model, p.fpt ?? 2e12);
    lines.push(row[i] ? [row[i]!] : []);
    kind.push(row[i] ? ['model'] : []);
    keys.push(row[i] ? [p.model!.id] : []);
    if (!row[i] || i === playerIdx) continue;
    for (const x of p.tiers ?? []) {
      lines[i].push(tierOffer(p, x.model, x.fpt));
      kind[i].push('student');
      keys[i].push(x.model.id);
    }
  }
  const pt: { c: number; k: number }[] = [];
  const best = playerIdx >= 0 ? playerLines(s, cands, sid, { row, lines, kind, keys, pt }, playerIdx, offerBy, lineupBy) : -1;
  return { row, lines, kind, keys, pt, best };
}

/** sectorLines' player part: each sector product's lineup appended to the player's tiers (with its kinds, keys and pTiers
 *  entries); returns the product whose main model covers most (its offer in row[playerIdx]), −1 if none sells here. */
function playerLines(s: GameStateV2, cands: readonly Cand[], sid: SectorId, out: { row: (Offer | undefined)[]; lines: Offer[][]; kind: TierKind[][]; keys: string[][]; pt: { c: number; k: number }[] }, pi: number, offerBy: Map<string, Offer>, lineupBy: Map<string, Offer[]>): number {
  let best = -1;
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
    if (best < 0 || o.a > out.row[pi]!.a) (best = c), (out.row[pi] = o);
  }
  return best;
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
 *  stance × (list − cost)). Per tier the choice's view of it (Tier: the leverage its buyers take at that price, ≤
 *  AGENT_WORK.attended under the US human-in-the-loop law `hitl`), its price and its offer at that price. */
function pricedTiers(providers: readonly Provider[], lines: readonly Offer[][], g: readonly (readonly number[])[], stance: (i: number, k: number) => number, value: number, gS: number, hitl: boolean) {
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
      const b = boughtLeverageOf(o, price, value);
      tl.push({ a: o.a, price, cost: o.cost, lev: hitl ? Math.min(b.lev, AGENT_WORK.attended) : b.lev, gate: b.gate });
      tp.push(price);
      po.push({ ...o, price });
    }
    lineups.push(tl);
    tierPrice.push(tp);
    priced.push(po);
  }
  return { lineups, tierPrice, priced };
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
  // A8 multi-homing: in a sector's choice each provider is in a buyer's set with probability R (its reach: a stock in
  // fx.secReach, ≤ its access). Start (and a provider with no stock yet): access × min(1, MULTI_HOMING.providers ÷ the
  // region's expected reachable sector providers). One array per region, so the choice sets stay memoised.
  const sells = providers.map((p, i) => (i === playerIdx ? cands.some((c) => c.ch !== 'consumer') : !!p.model));
  const accSec = REGIONS.map((r, ri) => {
    const row = acc[ri];
    let N = 0;
    for (let i = 0; i < n; i++) if (sells[i] && !providers[i].open) N += row[i];
    const q = Math.min(1, MULTI_HOMING.providers / Math.max(1e-9, N));
    const st = s.world.fx.secReach?.[r];
    return providers.map((p, i) => (!sells[i] ? 0 : p.open ? row[i] : Math.min(row[i], st?.[p.key] ?? row[i] * q)));
  });

  // MK-5c decision: bestPublic stays the max over every public offer (the best capability on the market: the PHYS gate,
  // tech tree, misuse and macro read it), not a buyer-weighted mix.
  const bestPublic = bestPublicFrom(s, cands, pg);
  let bestPublicLg = 0;
  for (const c of cands) bestPublicLg = Math.max(bestPublicLg, ver.get(c.dep.versionId)!.Lg);
  for (const r of [...s.rivals, s.china.lab]) if (r.publicModel) bestPublicLg = Math.max(bestPublicLg, r.publicModel.Lg);

  // Per sector (region-independent): each provider's lineup on the sector's work (at cost), the player's main product
  // there, and the going rates (worldfx/prices.ts) with the keys of their stock.
  const S = SECTOR_TASKS.length;
  const offers: (Offer | undefined)[][] = [];
  const pCand: number[] = [];
  const playerOffers: Partial<Record<SectorId, Offer>> = {};
  const offerBy = new Map<string, Offer>();
  const lineupBy = new Map<string, Offer[]>();
  const lineOff: Offer[][][] = [];
  const kinds: TierKind[][][] = [];
  const pTiers: { c: number; k: number }[][] = [];
  const going = {} as Record<SectorId, SectorGoing>;
  const goingNow: number[][][] = [];
  for (let si = 0; si < S; si++) {
    const t = SECTOR_TASKS[si];
    const x = sectorLines(s, providers, playerIdx, cands, t.id, rate, offerBy, lineupBy);
    if (x.best >= 0) playerOffers[t.id] = x.row[playerIdx];
    const target = goingRateTargets(providers.map((p, i) => ({ lab: p.lab, closed: !p.open, tiers: x.lines[i], ...(i === playerIdx ? { lineup: x.pt.map((y) => y.c) } : {}) })), GOING_MARKUP);
    going[t.id] = { key: x.keys, target };
    goingNow.push(listedGoing(s.world.fx.going?.[t.id], providers, going[t.id]));
    offers.push(x.row);
    pCand.push(x.best);
    lineOff.push(x.lines);
    kinds.push(x.kind);
    pTiers.push(x.pt);
  }

  // MK-6: per sector the stance factor of each player tier's product (pTiers order).
  const pStance = pTiers.map((pt) => pt.map((x) => stanceFactor(cands[x.c].dep)));
  // RD-P03: seller groups per sector: the player's tiers grouped by product (cands index).
  const groups = pTiers.map((pt) => providers.map((_, i) => (i === playerIdx ? pt.map((x) => x.c) : undefined)));
  // MARKET-V4 V3: per sector and market (buyer group), which of the player's tiers are on sale there (its products of the
  // market's channel; undefined: every tier) and a key of it (equal keys: the same choice; markets in which the player sells
  // nothing are the same choice).
  const gOnSale = pTiers.map((pt) => {
    const sold: (boolean[] | undefined)[][] = [];
    const key: number[] = [];
    for (let g = 0; g < BUYER_GROUP_IDS.length; g++) {
      if (playerIdx < 0) {
        sold.push(providers.map(() => undefined));
        key.push(-1);
        continue;
      }
      const ok = pt.map((x) => cands[x.c].ch === GROUP_CHANNEL[BUYER_GROUP_IDS[g]]);
      sold.push(providers.map((_, i) => (i === playerIdx ? ok : undefined)));
      key.push(ok.some(Boolean) ? g : -1);
    }
    return { sold, key };
  });
  // A8 / REACH: each provider's reach target: each firm contracts with the MULTI_HOMING.providers labs it ranks best by
  // the V4 quality logit on the provider's mean sector fit (brand × exp(SHARE_SLOPE_G·(fit − best))) among the closed
  // labs it can buy from (access), without replacement: R* = P(the lab is among the firm's picks) (reachTargets).
  // MK-5c decision (design/MARKET.md Buyers, As built): fBar stays the lab's best offer overall (the player: per sector
  // its best product's main model), not per market: a firm picks labs on their best offer, its market then decides what it
  // buys; reach is one stock per lab × region for all markets (a per-market target needs per-market stocks).
  const fBar = filled(n, -Infinity);
  for (let i = 0; i < n; i++) {
    let f = 0;
    let k = 0;
    for (let si = 0; si < S; si++) {
      const o = offers[si][i];
      if (o) {
        f += o.fit;
        k++;
      }
    }
    if (k > 0 && sells[i]) fBar[i] = f / k;
  }
  const reach = {} as WorldMix['reach'];
  REGIONS.forEach((r, ri) => {
    let best = -Infinity;
    for (let i = 0; i < n; i++) if (acc[ri][i] > 0 && fBar[i] > best) best = fBar[i];
    const lw = providers.map((p, i) => (acc[ri][i] > 0 && !p.open && fBar[i] > -Infinity && p.brand > 0 ? Math.log(p.brand) + SHARE_SLOPE_G * (fBar[i] - best) : -Infinity));
    const closed = reachTargets(lw, acc[ri], MULTI_HOMING.providers);
    reach[r] = { stock: accSec[ri], target: closed.map((x, i) => (providers[i].open && sells[i] ? acc[ri][i] : x)) };
  });
  // Domain G vectors per sector (the player's is its best candidate's: the fallback where it has no buyers; MK-5b mixes
  // its tiers' below) and per sector the player's tiers' G (pTiers order).
  const gvecs: (number[] | undefined)[][] = [];
  for (let si = 0; si < S; si++) gvecs.push(providers.map((_, i) => (i === playerIdx ? cands[pCand[si]]?.g : pg[i])));
  const pTierG = pTiers.map((pt) => pt.map((x) => cands[x.c].tierG[x.k]));
  // RD-P04a: the PHYS gate on domain G (OOM): v2's robot-bound PHYS level (floor 10·W16 ramp, +3·W19 on LOG, cap
  // 15·robots) and σ((Le_PHYS − fMid − θ)/fSpread) restated through the one λ (thresholds exact; +3 L at its 10 L slope).
  // CAL2-X: all v2 PHYS levels (v2 V0 PHYS 1) → gOfV2Level / v2LevelGate (the RD-U05 PHYS shift and v2's −4 L profile);
  // a full robot cap (15) does not bind, as v2's clamp at 15.
  const pfFloorG = gOfV2Level(w, 'PHYS', pfFloor);
  const pfLogG = pfLog * oomPerLevel(w, 10 - (V2_DOMAIN_OFF.PHYS ?? 0));
  const sec = {} as Record<RegionId, Record<SectorId, SectorMix>>;
  const hitlLaw = lawsInForce(s).hitl;
  REGIONS.forEach((r, ri) => {
    const rowOut = {} as Record<SectorId, SectorMix>;
    // The US human-in-the-loop mandate (world/usgov.ts): a person attends every AI work-hour (leverage ≤ attended).
    const hitl = r === 'US' && hitlLaw;
    for (let si = 0; si < S; si++) {
      const t = SECTOR_TASKS[si];
      const physCap = t.physW > 0 ? 15 * robotAvail(s, r, t.id) : 15;
      // A work-hour is worth the wage (the value cap of every price per work-hour).
      const wage = wagePerHour(t.id, r);
      const value = wage;
      const fit = filled(n, -Infinity);
      const cover = filled(n, 0);
      const prices = filled(n, 0);
      const lev = filled(n, 0);
      const gate = filled(n, 0);
      const buyerCost = filled(n, wage);
      const physG = filled(n, 0);
      const gs = gvecs[si];
      const physCapG = physCap >= 15 ? Infinity : gOfV2Level(w, 'PHYS', physCap);
      // The tiers at their list prices here (going rates within floor and cap; pricedTiers) and the market's buyers.
      const lines = lineOff[si];
      const gS = levelValueG(t.id);
      const { lineups, tierPrice, priced } = pricedTiers(providers, lines, goingNow[si], (i, k) => (i === playerIdx ? pStance[si][k] : 1), value, gS, hitl);
      const st = s.world.sectors[r][t.id];
      const H0 = humanHoursOf(st);
      const mw: MarketWork = { V: value, g: gS, att: H0 > 0 ? personHoursOf(st, t.id) / H0 : 0, room: Math.max(0, 1 - st.R) * (1 - t.physW) };
      // RD-P03 (DD-02): each player product is its own offer (its lineup's tiers a group), sharing the player's brand and
      // reach. MARKET-V4 V3: the sector's business work is three markets (small firms / large firms / vetted buyers,
      // market.ts buyerGroups), each choosing among the offers on sale in it (every other provider's; the player's
      // products of its channel); markets with the same offers make one choice. The sector's choice is their weighted sum.
      const bg = buyerGroups(t.id, r);
      const gr = gOnSale[si];
      const parts: { w: number; ch: Choice; gs: BuyerGroupId[] }[] = [];
      for (let g = 0; g < 3; g++) {
        const wg = bg[BUYER_GROUP_IDS[g]];
        if (!(wg > 0)) continue;
        const same = parts.find((p) => gr.key[BUYER_GROUP_IDS.indexOf(p.gs[0])] === gr.key[g]);
        if (same) {
          same.w += wg;
          same.gs.push(BUYER_GROUP_IDS[g]);
        } else parts.push({ w: wg, ch: surplusChoice(lineups, brandPow, accSec[ri], mw, groups[si], gr.sold[g]), gs: [BUYER_GROUP_IDS[g]] });
      }
      const ch = parts.length ? mergeChoices(parts) : surplusChoice(lineups, brandPow, accSec[ri], mw, groups[si]);
      const target = ch.target;
      const tierW: number[][] = [];
      for (let i = 0; i < n; i++) {
        const o = offers[si][i];
        const L = lines[i];
        // The provider's customers' tier mix (its own model alone when nothing of it is on sale here; the player: none).
        const tw = tierMix(ch, i, L.length, i === playerIdx);
        tierW.push(tw);
        if (!o) continue;
        fit[i] = o.fit;
        cover[i] = o.a;
        // Its price per work-hour: its customers' tier mix's (no tier on sale in any market here, as the player's in a sector
        // whose buyers all buy a product it does not sell: its first tier's, as leverageMixOf reads it).
        let price = 0;
        let tws = 0;
        const P = priced[i];
        for (let k = 0; k < L.length; k++) if (tw[k] > 0) {
          price += tw[k] * lineups[i][k].price;
          tws += tw[k];
        }
        prices[i] = tws > 0 ? price : (lineups[i][0]?.price ?? 0);
        // MARKET-V4: the provider's leverage, cost gate and buyer's cost per work-hour are the mix of the tiers its buyers
        // buy (its tier mix tierW; the player's: its whole lineup, MK-5c), each tier at its own λ and price (serving.ts
        // leverageMixOf; an attended tier: leverage ≤ AGENT_WORK.attended). The US human-in-the-loop law caps it there.
        const lm = leverageMixOf(P, tw, wage);
        lev[i] = hitl ? Math.min(lm.lev, AGENT_WORK.attended) : lm.lev;
        gate[i] = lm.gate;
        buyerCost[i] = lm.bc;
        const gv = gs[i];
        if (gv) physG[i] = Math.min(Math.max(gv[PHYS], pfFloorG) + (t.id === 'LOG' ? pfLogG : 0), physCapG);
      }
      // MK-5b (M2): the player's fit and domain G here (what the cost gate's review, g, the PHYS gate, control and the
      // readouts read) are the hours-weighted mix of the tiers its buyers buy: its tier mix tierW (the merged choice: per
      // market the player's hours on its product of that channel and its tiers, weighted by the market's hours with the
      // player), each tier at its own fit and G (the PHYS gate's robot floor and cap per tier). Its coverage (what F and the
      // capability side of its AI work read) is each product's, by the product's part of those hours: a product's lineup
      // covers what its most capable tier bought covers (its cheap tiers do part of the same hours, worldfx/levels.ts).
      // Small firms so count with the API product's coverage, not Enterprise's. No target share here: its best product's
      // main model (as before).
      let pGv: number[] | undefined;
      if (playerIdx >= 0 && offers[si][playerIdx] && target[playerIdx] > 1e-12) {
        const tw = tierW[playerIdx];
        const L = lines[playerIdx];
        const tg = pTierG[si];
        const pt = pTiers[si];
        const gv = filled(ND, 0);
        const zc = filled(cands.length, 0);
        const ac = filled(cands.length, 0);
        let f = 0;
        let ph = 0;
        let z = 0;
        for (let k = 0; k < L.length; k++) {
          const x = tw[k];
          if (!(x > 0)) continue;
          f += x * L[k].fit;
          zc[pt[k].c] += x;
          ac[pt[k].c] = Math.max(ac[pt[k].c], L[k].a);
          const gk = tg[k];
          for (let d = 0; d < ND; d++) gv[d] += x * gk[d];
          ph += x * Math.min(Math.max(gk[PHYS], pfFloorG) + (t.id === 'LOG' ? pfLogG : 0), physCapG);
          z += x;
        }
        if (z > 0) {
          fit[playerIdx] = f / z;
          cover[playerIdx] = zc.reduce((sum, x, c) => sum + x * ac[c], 0) / z;
          physG[playerIdx] = ph / z;
          for (let d = 0; d < ND; d++) gv[d] /= z;
          pGv = gv;
        }
      }
      // RD-P03: the player's products, each its own seller: a product's part of the player's hours here (playerProdW, sum
      // 1: the choice among its products) and its buyers' hours by tier of its lineup (playerTierW, sum 1).
      // Over the markets (the merged choice weights each market's split by its hours with the player); per market too.
      const split = playerIdx >= 0 ? prodSplit(tierW[playerIdx], pTiers[si], pCand[si], cands) : { tierW: {}, prodW: {} };
      const byGroup: SectorMix['byGroup'] = {};
      for (const p of parts) {
        const prodW = playerIdx >= 0 ? (parts.length === 1 ? split.prodW : prodSplit(tierMix(p.ch, playerIdx, lines[playerIdx].length, true), pTiers[si], pCand[si], cands).prodW) : {};
        for (const g of p.gs) byGroup[g] = { w: bg[g], target: p.ch.target, playerProdW: prodW, ch: p.ch, sold: gr.sold[BUYER_GROUP_IDS.indexOf(g)] };
      }
      const playerLines: Record<string, Offer[]> = {};
      if (playerIdx >= 0) {
        const pt = pTiers[si];
        for (let j = 0; j < pt.length; j++) (playerLines[cands[pt[j].c].dep.id] ??= []).push(priced[playerIdx][j]);
      }
      const tierWOut = split.tierW;
      const prodWOut = split.prodW;
      const share = stockShares(s, providers, r, t.id, target);
      const gw = filled(ND, 0);
      let gsum = 0;
      let px = 0;
      let pc = 0;
      let aCog = 0;
      let K = 0;
      let lePhys = 0;
      let wsum = 0;
      for (let i = 0; i < n; i++) {
        const x = share[i];
        const oi = offers[si][i];
        if (!x || !oi) continue;
        wsum += x;
        const gv = i === playerIdx && pGv ? pGv : gs[i];
        if (gv) {
          for (let k = 0; k < ND; k++) gw[k] += x * (k === PHYS ? physG[i] : gv[k]);
          gsum += x;
        }
        lePhys += x * physG[i];
        px += x * prices[i];
        pc += x * buyerCost[i];
        aCog += x * cover[i];
        K += x * gate[i];
      }
      if (wsum > 0 && Math.abs(wsum - 1) > 1e-9) {
        px /= wsum;
        pc /= wsum;
        aCog /= wsum;
        K /= wsum;
        lePhys /= wsum;
      }
      if (gsum > 0) for (let k = 0; k < ND; k++) gw[k] /= gsum;
      const physF = t.physW > 0 ? v2LevelGate(w, 'PHYS', lePhys, ECON.fMid + t.theta, ECON.fSpread) : 0;
      const F = (1 - t.physW) * aCog + t.physW * physF;
      const pp = playerIdx >= 0 ? prices[playerIdx] : 0;
      const price = wsum > 0 ? px : 0;
      const pCost = wsum > 0 ? pc : wage;
      const wk = sectorWork(s.world.sectors[r][t.id], si, wage, pCost, share, lev, gate, cover, physF);
      rowOut[t.id] = {
        share, target, fit, cover, prices, lev, gate, buyerCost, ...wk, g: domRecord(gw),
        price, pCost, F, K: wsum > 0 ? K : 0,
        ...(playerIdx >= 0 && pCand[si] >= 0 ? { playerDep: cands[pCand[si]].dep.id } : {}),
        playerPrice: pp,
        tiers: { choice: ch, offers: lines, kind: kinds[si], price: tierPrice, weight: tierW }, playerTierW: tierWOut, playerProdW: prodWOut, byGroup,
        playerLines,
        rerun: { lineups, brand: brandPow, acc: accSec[ri], work: mw, groups: groups[si], tierDep: pTiers[si].map((x) => cands[x.c].dep.id) },
      };
    }
    sec[r] = rowOut;
  });

  // Consumer market (the consumer-chat work type; price per subscriber-month).
  const cFit = filled(n, -Infinity);
  // A7 / RD-P02: the consumer-chat fit of each provider's free tier (what most users get): its cheapest real model to
  // serve (lowest FLOP per token among its model and lineup; the player's: chatFreeTier).
  const cFree = filled(n, -Infinity);
  const cCover = filled(n, 0);
  const cPrice = filled(n, 0);
  // MK-9 (M3, M5): a paying user's serving cost a month, the plan margin (the stock fx.planM; absent: the margin that
  // prices at the willingness to pay, today's plans) and the stance factor of each closed Chat seller (the player's: its
  // best Chat product's). Open-weight hosts sell a flat plan at OPEN_PLAN_SHARE × wtp (≥ cost).
  const cCost = filled(n, 0);
  const cM = filled(n, 0);
  const cF = filled(n, 1);
  const pmS = s.world.fx.planM;
  const wtp = CONSUMER_MKT.wtpMonth;
  const cSocial = filled(n, gOfLevel(w, 0));
  const cApp = providers.map((p) => p.appeal);
  let cDep: string | undefined;
  for (let i = 0; i < n; i++) {
    const p = providers[i];
    const g = pg[i];
    if (g) cSocial[i] = g[I.SOCIAL];
    if (!p.model) continue;
    const o = offerOf(s, [{ v: p.model, fpt: p.fpt ?? 2e12, w: 1 }], 'CHAT', { markup: p.markup, rate, ud: p.ud, ...labToolOpts(s, p.tools, 'CHAT') });
    cFit[i] = o.fit;
    let free = { model: p.model as SimpleModel | ModelVersion, fpt: p.fpt ?? 2e12 };
    for (const x of p.tiers ?? []) if (x.fpt < free.fpt) free = x;
    cFree[i] = free.model === p.model ? o.fit : offerOf(s, [{ v: free.model, fpt: free.fpt, w: 1 }], 'CHAT', { markup: p.markup, rate, ud: p.ud, ...labToolOpts(s, p.tools, 'CHAT') }).fit;
    cCover[i] = o.a;
    const sc = subPrice(s, p.fpt ?? 2e12, 0, tokEff(p.model), p.ud).cost;
    cCost[i] = sc;
    if (p.open) cPrice[i] = Math.max(sc, OPEN_PLAN_SHARE * wtp);
    else {
      cM[i] = pmS?.[p.key] ?? Math.max(0, wtp - sc);
      cPrice[i] = consumerPlanPrice(sc, cM[i]);
    }
  }
  if (playerIdx >= 0) {
    let bu = -Infinity;
    for (const c of cands) {
      if (c.ch !== 'consumer') continue;
      const x = fxOn(c.fx, 'CHAT');
      const ud = decodeUtilNow(s);
      const o = offerOf(s, c.uses, 'CHAT', { dG: settingsDG(c.dep) + x.dG, hMult: x.hMult, markup: 1, rate, ud });
      const sc = subPrice(s, c.uses[0]?.fpt ?? 2e12, 0, tokEff(c.uses[0]?.v), ud).cost;
      const M = pmS?.player ?? Math.max(0, wtp - sc);
      const f = stanceFactor(c.dep);
      const price = consumerPlanPrice(sc, f * M);
      const free = chatFreeTier(s, c.dep)?.fit ?? o.fit;
      const u = SHARE_SLOPE_G * free - PRICE_ELASTICITY * Math.log(Math.max(1e-9, price));
      if (u > bu) {
        bu = u;
        cFit[playerIdx] = o.fit;
        cFree[playerIdx] = free;
        cCover[playerIdx] = o.a;
        cPrice[playerIdx] = price;
        cCost[playerIdx] = sc;
        cM[playerIdx] = M;
        cF[playerIdx] = f;
        cDep = c.dep.id;
        cApp[playerIdx] = appealOf(ver.get(c.dep.versionId)) * chatToolAppeal(c.tools);
        cSocial[playerIdx] = c.g[I.SOCIAL];
      }
    }
  }
  const consumer = {} as Record<RegionId, ConsumerMix>;
  const cOnes = filled(n, 1);
  REGIONS.forEach((r, ri) => {
    const cBrand = providers.map((p, i) => p.brand * cApp[i]);
    // A5: users choose an app by quality alone: most pay nothing (free users ≈ 95%), so the subscription price is not in
    // their choice (the old logit at equal prices); subscribers' price response is the paid-share stock. A7: the quality
    // they choose on is the free tier's, the offer they get (each lab's cheapest real model; RD-P02).
    const target = logit(cFree, cOnes, acc[ri], cBrand);
    const share = stockShares(s, providers, r, 'consumer', target);
    let bestCover = 0;
    for (let i = 0; i < n; i++) if (acc[ri][i] > 0 && cCover[i] > bestCover) bestCover = cCover[i];
    let soc = 0;
    for (let i = 0; i < n; i++) soc += share[i] * cSocial[i];
    const pp = playerIdx >= 0 ? cPrice[playerIdx] : 0;
    // A2b: paid share per provider — a stock (fx.paid) toward (p0 + p1·coverage)·(going price ÷ price)^ε, the going
    // price the users' share-weighted subscription price among plans at or below the willingness to pay; absent = its
    // target.
    let gw = 0;
    let gp = 0;
    for (let i = 0; i < n; i++) if (share[i] > 0 && cPrice[i] > 0 && cPrice[i] <= CONSUMER_MKT.wtpMonth * (1 + 1e-9)) {
      gw += share[i];
      gp += share[i] * cPrice[i];
    }
    const going = gw > 0 ? gp / gw : CONSUMER_MKT.wtpMonth;
    const paidTarget = cCover.map((a, i) => (cFit[i] === -Infinity ? 0 : paidShareTarget(a, cPrice[i], going)));
    const pst = s.world.fx.paid?.[r];
    const paid = providers.map((p, i) => pst?.[p.key] ?? paidTarget[i]);
    consumer[r] = {
      share, target, socialGs: cSocial, socialG: soc, fit: cFit, freeFit: cFree, cover: cCover, prices: cPrice, bestCover, paid, paidTarget, going,
      ...(cDep ? { playerDep: cDep } : {}), playerPrice: pp,
    };
  });
  const plan = planTargets(s, providers, consumer, cFit, cCost, cM, cF, cPrice);
  return { providers, sec, consumer, plan, going, reach, bestPublic, bestPublicLg, playerOffers, offerBy, lineupBy };
}

/** MK-9 (design/MARKET.md M3, M5): the paid-plan market's Nash–Bertrand margins, one per closed Chat seller across
 *  regions. Subscribers respond to a plan's price relative to the going price, P* ∝ (p̄ ÷ p)^ε (CONSUMER_MKT.paid,
 *  ε = elasticity 1): read as a logit in log price with coefficient ε, a seller's own-price elasticity is ε·(1 − s),
 *  so its first-order condition is (p − c)/p = 1/(ε·(1 − s)), i.e. p = c + μ/(1 − s) with μ_plan = p ÷ ε, taken at the
 *  going price p̄. Target M* = min(μ_plan ÷ (1 − s_paid), wtp − c) ≥ 0, s_paid the seller's
 *  share of all paying subscribers (users × user-share stock × paid-share stock, over the regions); p̄ the users-weighted
 *  going plan price over the regions with every seller at its target (fixed point from today's). With ε = 1 the
 *  uncapped margin exceeds p̄ for any s, so Best-profit plans sit at the willingness to pay (real plans held at $20 as
 *  serving costs fell, R22 §2); Win share takes half the capped margin. */
function planTargets(s: GameStateV2, providers: readonly Provider[], consumer: Record<RegionId, ConsumerMix>, cFit: readonly number[], cost: readonly number[], margin: readonly number[], f: readonly number[], price0: readonly number[]): WorldMix['plan'] {
  const n = providers.length;
  const wtp = CONSUMER_MKT.wtpMonth;
  const eps = CONSUMER_MKT.paid.elasticity;
  const sell = providers.map((p, i) => !p.open && cFit[i] > -Infinity);
  const subs = filled(n, 0);
  const users = REGIONS.map((r) => CONSUMER_MKT.adults[r] * (s.world.fx.reach?.[r] ?? 0));
  REGIONS.forEach((r, ri) => {
    const cm = consumer[r];
    for (let i = 0; i < n; i++) subs[i] += users[ri] * cm.share[i] * cm.paid[i];
  });
  const tot = subs.reduce((a, x) => a + x, 0);
  const share = subs.map((x) => (tot > 0 ? x / tot : 0));
  const goingAt = (pr: readonly number[]) => {
    let uw = 0;
    let ug = 0;
    REGIONS.forEach((r, ri) => {
      if (!(users[ri] > 0)) return;
      const cm = consumer[r];
      let gw = 0;
      let gp = 0;
      for (let i = 0; i < n; i++) if (cm.share[i] > 0 && pr[i] > 0 && pr[i] <= wtp * (1 + 1e-9)) {
        gw += cm.share[i];
        gp += cm.share[i] * pr[i];
      }
      uw += users[ri];
      ug += users[ri] * (gw > 0 ? gp / gw : wtp);
    });
    return uw > 0 ? ug / uw : wtp;
  };
  const target = filled(n, NaN);
  const pr = [...price0];
  let going = goingAt(pr);
  let mu = going / eps;
  for (let it = 0; it < 30; it++) {
    mu = going / eps;
    for (let i = 0; i < n; i++) if (sell[i]) {
      target[i] = Math.max(0, Math.min(mu / Math.max(1e-6, 1 - share[i]), wtp - cost[i]));
      pr[i] = consumerPlanPrice(cost[i], f[i] * target[i]);
    }
    const g = goingAt(pr);
    const done = Math.abs(g - going) <= 1e-6 * going;
    going = g;
    if (done) break;
  }
  return { margin: [...margin], target, cost: [...cost], share, going, mu };
}

/** MK-7 (M7): customer-stock targets on served hours (revenue.ts), per region and sector and for consumers; absent: the
 *  choice's target. */
export interface ServedTargets { sec: Record<RegionId, Partial<Record<SectorId, number[]>>>; consumer: Partial<Record<RegionId, number[]>> }

/**
 * MK-7 (M7): the choice of market `g` here re-run without some offers: the player's products in `dropDeps` (their
 * tiers left out of the group's reach) and the providers in `dropProv` (every tier left out: MK-8's capacity-bound
 * rivals). The same priced tiers, buyers and choice sets as the market's choice (a provider with nothing on sale stays in
 * the sets with e = 0), so shares compare one to one; Choice.labs is the share of the buyers who still buy from a lab.
 */
export function rerunChoice(m: SectorMix, g: BuyerGroupId, playerIdx: number, dropDeps: ReadonlySet<string>, dropProv?: ReadonlySet<number>): Choice | undefined {
  const bg = m.byGroup[g];
  if (!bg) return undefined;
  const x = m.rerun;
  const sold = x.lineups.map((L, i) => {
    if (dropProv?.has(i)) return L.map(() => false);
    if (i !== playerIdx) return bg.sold[i];
    const base = bg.sold[i];
    return x.tierDep.map((id, k) => (base ? base[k] : true) && !dropDeps.has(id));
  });
  return surplusChoice(x.lineups, x.brand, x.acc, x.work, x.groups, sold);
}

/** Move every segment's customer stock toward its logit target (daily; V4.2). Segments with no stock start at the target
 *  (no jump on day 0); providers that left drop out; a new provider starts at 0 and grows. */
export function advanceCustomers(s: GameStateV2, mix: WorldMix, dt = 1 / 365, served?: ServedTargets) {
  const fx = s.world.fx;
  fx.cust ??= { US: {}, CN: {}, ROW: {} };
  const ps = mix.providers;
  const step = (r: RegionId, seg: string, target: number[], tau: number) => {
    const row = (fx.cust[r] ??= {});
    const old = row[seg];
    const k = Math.min(1, dt / tau);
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
    row[seg] = out;
  };
  // A2b: paid shares (not normalised: each provider's own share of its users who subscribe). A new provider starts at
  // its target (its users arrive through the user-share stock).
  fx.paid ??= { US: {}, CN: {}, ROW: {} };
  // A8: each provider's reach among sector buyers moves toward its target (MULTI_HOMING.tau); providers that left drop
  // out; a provider with no stock starts at the start value computeMix used.
  fx.secReach ??= { US: {}, CN: {}, ROW: {} };
  const kReach = Math.min(1, dt / MULTI_HOMING.tau);
  for (const r of REGIONS) {
    const R = mix.reach[r];
    const out: Record<string, number> = {};
    ps.forEach((p, i) => {
      // REACH: open weights' reach is their access (every cloud hosts them), not firms' contracts with the lab: not
      // kept, so a lab whose next public model is closed starts at the even spread, not at its open-weights access.
      if (p.open) return;
      const x = R.stock[i] + (R.target[i] - R.stock[i]) * kReach;
      if (x > 1e-6) out[p.key] = Math.round(x * 1e7) / 1e7;
    });
    fx.secReach[r] = out;
  }
  stepPrices(s, mix, Math.min(1, dt / PRICE_TAU));
  const kPaid = Math.min(1, dt / CONSUMER_MKT.paid.tau);
  for (const r of REGIONS) {
    // MK-7: toward the targets on served hours where the revenue system rationed (revenue.ts servedTargets).
    for (const t of SECTOR_TASKS) step(r, t.id, served?.sec[r]?.[t.id] ?? mix.sec[r][t.id].target, t.gov ? CUSTOMER_TAU.gov : CUSTOMER_TAU.sector);
    step(r, 'consumer', served?.consumer[r] ?? mix.consumer[r].target, CUSTOMER_TAU.consumer);
    const cm = mix.consumer[r];
    const old = fx.paid[r] ?? {};
    const out: Record<string, number> = {};
    mix.providers.forEach((p, i) => {
      if (cm.fit[i] === -Infinity) return;
      const x = old[p.key];
      out[p.key] = Math.round((x === undefined ? cm.paidTarget[i] : x + (cm.paidTarget[i] - x) * kPaid) * 1e7) / 1e7;
    });
    fx.paid[r] = out;
  }
}

const sig6 = (x: number) => Number(x.toPrecision(6));
/** MARKET-V4 B4: each closed seller's listed going rate per sector and tier moves the fraction k toward the day's target
 *  (fx.going; a tier with no stock starts at its target, sellers and tiers that left drop out). MK-9: the plan margins
 *  (fx.planM) the same way. */
function stepPrices(s: GameStateV2, mix: WorldMix, k: number) {
  const fx = s.world.fx;
  // MK-9: plan margins (one per closed Chat seller).
  const plan: Record<string, number> = {};
  mix.providers.forEach((p, i) => {
    const x = mix.plan.target[i];
    if (Number.isFinite(x)) plan[p.key] = sig6(mix.plan.margin[i] + (x - mix.plan.margin[i]) * k);
  });
  fx.planM = plan;
  const going: NonNullable<typeof fx.going> = {};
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
  fx.going = going;
}

/** The start state's customer stocks (core/init): every segment at its day-0 target (A8: the multi-homing choice gives
 *  the measured spread, so A7's start cap is gone; the consumer start is the reach, A6b P5). */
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
    for (const t of SECTOR_TASKS) put(r, t.id, mix.sec[r][t.id].target);
    put(r, 'consumer', mix.consumer[r].target);
  }
}

/** What buyers pay for the hours at levels (lo, hi] (OOM; e.g. just below V0's level) of a sector's work in a region, at
 *  the customer stocks: per market (SectorMix.byGroup), each provider's stock × the market's weight (the player's: × each
 *  product's part of its hours there) × the hours its offer buys in the window on each tier (choice.ts offerHoursIn). */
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
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const parts: { i: number; k: number; q: number }[] = [];
  let sum = 0;
  for (const g of BUYER_GROUP_IDS) {
    const bg = m.byGroup[g];
    if (!bg || !(bg.w > 0)) continue;
    m.share.forEach((sh, i) => {
      if (!(sh > 0)) return;
      for (const idx of offersOf(x.lineups[i].length, x.groups[i], bg.sold[i])) {
        const part = i === pi ? (bg.playerProdW[x.tierDep[idx[0]]] ?? 0) : 1;
        if (!(part > 0)) continue;
        offerHoursIn(x.lineups[i], idx, x.work, lo, hi).forEach((h, k) => {
          const q = sh * bg.w * part * h;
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
