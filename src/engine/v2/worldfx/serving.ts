// Serving economics and sector work on work types (model v3 V4: design/MODEL-V3.md §6, §7.2–7.4; design/archive/V3-BUILD.md
// "V4" and "V4 notes"). Owner: WS5. Data: src/data/v2/serving.ts.
//
//   cost per work-hour  c = H100e-hours per work-hour × $ per H100e-hour (the market's serving cost: cloud price on the R11
//                         TCO path, smooth; not today's spot rental, which falls in steps; the player's own compute costs
//                         are elsewhere)
//   H100e-h per w-hour  = FLOP per token (2·N_active of the served version) × ((uncached input + 0.1 × cache reads)
//                         ÷ U_prefill + output × τ ÷ U_decode) ÷ peak FLOP/s ÷ 3600 on BUSINESS_TOKENS per work-hour
//                         (the sourced developer-day ÷ D, × the frontier-horizon growth: workComputeHours)
//   capacity            = serving H100e × CHIP_HOURS_PER_YEAR ÷ (H100e-hours per work-hour)   (work-hours per year)
//   price               MARKET-V4 B4: set per region in worldfx/mix.ts, the going rate for the hours a tier does
//                         (worldfx/prices.ts) within its cost × PRICE_FLOOR and the value of an hour at its level. The
//                         offer here carries price = markup × c with markup 1 for those sellers (OPEN_MARKUP for
//                         open-weight hosts, priced near cost)
//   buyer's cost        price + wage ÷ λ per work-hour (λ = 1/(c/h80 + ρ(1 − a) + m), the work-hours one person-hour
//                         directs and reviews, departments/workfit.ts lambdaOf) and the cost gate σ(ln(wage ÷ that)/kSpread)
//                         against doing it by hand (buyerCostOf)
//   attended            where a person attends every AI work-hour (a product's no-drop-in usage policy here; the US
//                         human-in-the-loop law in mix.ts) AI does at most ATTENDED_AI_SHARE of the work it could
//                         (Offer.autonomy)
//   sector coverage     a = σ((fit − θ_s)/s) × p(H_s | h50): the work-type function of V3 (departments/workfit.ts) with
//                         the sector's median professional as reference (θ_s, SECTOR_REF), fit = Σ ω_d G_d + ΔG(safeguards,
//                         scaffolds), h50 × horizon extenders
// Rivals and China serve their own designs (model v3 F1, actors/rivalModel.ts): FLOP per token 2·N_active of their base,
// fit their G. Nothing here reads a relative serve cost, the research-speed multiplier M or the level bridge for prices, costs or
// coverage.
import { controlOn } from '../safety/safeguards';
import {
  ATTENDED_AI_SHARE, BUSINESS_TOKENS, CHAT_WORK, CONSUMER_MKT, CONTROL_LAYER_DG, FREE_TIER, LINEUP, WIN_SHARE_FRACTION,
  SAFEGUARD_DG, SECTOR_REF, SECTOR_WORK, type TokenProfile,
} from '../../../data/v2/serving';
import { P05_ORCHESTRATION, TOOL_BY_ID, enablerNeed, type ToolId, type FeatureFx, type WorkScope } from '../../../data/v2/features';
import { MARKET } from '../../../data/v2/deals';
import { PRODUCT_TOOLS, PRODUCT_TOOL_BY_ID, type ProductToolId } from '../../../data/v2/tools';
import { ECON, REGION_SCALE, SECTORS } from '../../../data/v2/sectors';
import { DISTILL, REFERENCE_BASE, PARAM_RANGE } from '../../../data/v2/runDesign';
import { COVER, TOK_MIN, TOK_PER_RL_OOM, U_DECODE, type WorkTypeId } from '../../../data/v2/workTypes';
import { computeHours, computeHoursPerWorkHour, domainG, flopPerToken, lambdaOf, pSuccess, tcoDollarsPerH100eHour, workFit } from '../departments/workfit';
import { gV0, h50Growth, h50Of } from '../models/capability';
import { refGAt, refYear } from '../npc/reference';
import { fptOfSimpleModel } from '../npc/model';
import { versionById } from '../models/labs';
import { activeFeatures } from '../models/products';
import { adopted } from '../models/paradigms';
import { decodeUtilNow, rlGOfBuild } from '../models/stacks';
import type { Deployment, DomainId, GameStateV2, ModelVersion, RegionId, SectorId, SimpleModel, TimelineWorld } from '../types';

const sig = (x: number) => 1 / (1 + Math.exp(-x));
type Fitted = Pick<ModelVersion, 'G' | 'build'>;

// ───────────────────────────── the cost chain ─────────────────────────────

/** H100e-hours of serving per human work-hour at FLOP per token `fpt` and a token profile (FLOP-bearing tokens), at
 *  decode utilisation `ud` (the serving lab's: D10 stacks.ts decodeUtilOf; the 2025 reference 0.07 by default). */
export const h100eHoursPer = (fpt: number, tok: TokenProfile, ud = U_DECODE) => computeHours(fpt, tok.input, tok.output, ud);

/** Model v3 D10: a model's reasoning-token multiplier τ: the output tokens it needs for the same answer, relative to the
 *  2025 profiles, 10^(−TOK_PER_RL_OOM × its RL recipe's G-equivalent), ≥ TOK_MIN. Player versions read their build (the
 *  RL efficiency and ceiling they were post-trained with; a distilled student inherits its teacher's, as it learns from
 *  its traces), rivals' and China's models the RL part of their G (SimpleModel.rlG). A recipe at or below the day-0
 *  recipe keeps the profiles (τ = 1). */
export function tokEff(v: { build?: { eRL: number; aRL?: number; flopPre: number }; rlG?: number } | undefined): number {
  if (!v) return 1;
  const g = v.build ? rlGOfBuild(v.build) : v.rlG ?? 0;
  return g > 0 ? Math.max(TOK_MIN, Math.pow(10, -TOK_PER_RL_OOM * g)) : 1;
}
/** $ per H100e-hour of serving in the market (offers' costs, going rates, plan costs, product cards): what a chip-hour
 *  rents for in the cloud, MARKET.cloudMult (1.6, R15) × the R11 owned-TCO path ($2.56 at mid-2025, −20% a year; MARKET-V4
 *  B5 calibration: the compute market's spot rental falls in unsourced steps, $2.02 → 0.65 → 0.25 → 0.11 over four
 *  years, and prices would follow them). The player's compute rental and finance do not read it. */
export const serveDollarsPerHour = (s: GameStateV2) => MARKET.cloudMult * tcoDollarsPerH100eHour(s);

/** Tokens per business work-hour today (BUSINESS_TOKENS): the developer-day's ÷ D, × `growth` (tokenGrowth). */
export function businessTokens(growth: number): { cacheRead: number; input: number; output: number } {
  const B = BUSINESS_TOKENS;
  const k = growth / B.workHoursPerDevDay;
  return { cacheRead: B.perDevDay.cacheRead * k, input: B.perDevDay.input * k, output: B.perDevDay.output * k };
}
/** Billed tokens per business work-hour on a model of reasoning factor τ (cache reads + uncached input + output × τ). */
export function billedTokensPerWorkHour(growth: number, tau = 1): number {
  const t = businessTokens(growth);
  return t.cacheRead + t.input + t.output * tau;
}
/** H100e-hours of serving per business work-hour on a model at FLOP per token `fpt`, reasoning factor `tau` and decode
 *  utilisation `ud`: cache reads at BUSINESS_TOKENS.cacheReadCost of an uncached input token. */
export function workComputeHours(fpt: number, tau: number, ud: number, growth: number): number {
  const t = businessTokens(growth);
  return computeHours(fpt, t.input + BUSINESS_TOKENS.cacheReadCost * t.cacheRead, t.output * tau, ud);
}
const growthMemo = new Map<number, { w: TimelineWorld; y: number; g: number }>();
/** Growth of use per person from a profile's date (MARKET-V4 B5: one helper for business work-hours and consumer chat):
 *  (h50 of the continuous reference frontier today ÷ its h50 at `year0`)^BUSINESS_TOKENS.growthExp, on the reference clock
 *  (npc/reference.ts refGAt; frontier-path principle: models are snapshots trailing it, and the frontier itself is smooth,
 *  so costs and prices do not jump at releases). */
export function tokenGrowthSince(s: GameStateV2, year0: number): number {
  const w = s.hidden.timeline;
  const y = refYear(s);
  const hit = growthMemo.get(year0);
  if (hit && hit.w === w && hit.y === y) return hit.g;
  const x = (yr: number) => refGAt(s, yr) - gV0(w);
  const g = Math.pow(h50Growth(w, x(y)) / h50Growth(w, x(year0)), BUSINESS_TOKENS.growthExp);
  growthMemo.set(year0, { w, y, g });
  return g;
}
/** Growth of tokens per business work-hour (BUSINESS_TOKENS): since the profile's date. */
export const tokenGrowth = (s: GameStateV2) => tokenGrowthSince(s, BUSINESS_TOKENS.profileYear);
/** Readout only: what one work-hour of the lab's internal agents costs to serve ($) on a model at FLOP per token `fpt`,
 *  reasoning-token factor `tau` and decode utilisation `ud` (computeHoursPerWorkHour × the market's $ per H100e-hour),
 *  before any markup; with the $ per H100e-hour it is priced at. */
export function useHourCost(s: GameStateV2, fpt: number, tau = 1, ud = decodeUtilNow(s)): { workHour: number; perH100eHour: number } {
  const usd = serveDollarsPerHour(s);
  return { workHour: computeHoursPerWorkHour(fpt, tau, ud) * usd, perH100eHour: usd };
}

/** Active parameters of the smallest student of a teacher with `nT` active parameters that lands at most `gap` OOM below
 *  it (the distillation rule: δ = DISTILL.a + DISTILL.b·log₁₀(N_T/N_S) at DISTILL_TPP, N_S ≥ PARAM_RANGE[0]); the
 *  teacher's own size when no student holds within `gap` (δ ≥ DISTILL.a). */
export function studentParamsFor(nT: number, gap: number): number {
  const lr = (gap - DISTILL.a) / DISTILL.b; // log₁₀(N_T/N_S) at which the gap is exactly `gap`
  return lr > 0 ? Math.max(PARAM_RANGE[0], nT / Math.pow(10, lr)) : nT;
}
/** A5: active parameters of the student of version `teacher` that holds the fit of version `hold` on work type `wt` (the
 *  cheapestAt rule on one teacher; a distill run with these parameters lands at that fit). The teacher's size when the
 *  teacher is not DISTILL.a above it. */
export function studentToHold(s: GameStateV2, teacher: ModelVersion, hold: Pick<ModelVersion, 'G' | 'build'>, wt: WorkTypeId = 'SWE'): number {
  const nT = teacher.params ?? s.player.models.bases.find((b) => b.id === teacher.baseId)?.params ?? REFERENCE_BASE.params;
  return studentParamsFor(nT, workFit(s, teacher, wt).fit - workFit(s, hold, wt).fit);
}

// ───────────────────────────── sector work types ─────────────────────────────

/** A sector's cognitive task weights (research/16, PHYS removed and the rest renormalised) and its PHYS share. */
export const SECTOR_COG: Record<SectorId, { w: [DomainId, number][]; physW: number }> = Object.fromEntries(SECTORS.map((def) => {
  const e = (Object.entries(def.tasks) as [DomainId, number][]).filter(([d]) => d !== 'PHYS');
  const sum = e.reduce((a, [, x]) => a + x, 0) || 1;
  return [def.id, { w: e.map(([d, x]) => [d, x / sum] as [DomainId, number]), physW: def.tasks.PHYS ?? 0 }];
})) as Record<SectorId, { w: [DomainId, number][]; physW: number }>;
const CHAT_W = Object.entries(CHAT_WORK.w) as [DomainId, number][];
const SECTOR_DEF = Object.fromEntries(SECTORS.map((d) => [d.id, d])) as Record<SectorId, (typeof SECTORS)[number]>;

const thetaMemo = new WeakMap<TimelineWorld['v3'], Record<string, number>>();
/** Coverage threshold θ (OOM) of a sector's work (or consumer chat, 'CHAT') in world w: the sector's median professional
 *  on the V0 → superhuman-coder axis plus the verifiability term of the shared coverage function. */
export function sectorTheta(w: TimelineWorld, sid: SectorId | 'CHAT'): number {
  let m = thetaMemo.get(w.v3);
  if (!m) thetaMemo.set(w.v3, (m = {}));
  const hit = m[sid];
  if (hit !== undefined) return hit;
  const g0 = gV0(w);
  const th = sid === 'CHAT' ? CHAT_WORK.theta : SECTOR_DEF[sid].theta;
  const v = sid === 'CHAT' ? CHAT_WORK.v : SECTOR_WORK[sid].v;
  return (m[sid] = g0 + (SECTOR_REF.mid + SECTOR_REF.perTheta * th) * (w.v3.gSC - g0) + COVER.kappaV * (0.9 - v));
}

/** Fit (OOM) of a model on a sector's cognitive work or consumer chat: Σ ω_d G_d. */
export function sectorFit(s: GameStateV2, v: Fitted, sid: SectorId | 'CHAT'): number {
  const w = sid === 'CHAT' ? CHAT_W : SECTOR_COG[sid].w;
  let f = 0;
  for (const [d, x] of w) f += x * domainG(s, v, d);
  return f;
}
const taskHours = (sid: SectorId | 'CHAT') => (sid === 'CHAT' ? CHAT_WORK.H : SECTOR_WORK[sid].H);
const horizonDomain = (sid: SectorId | 'CHAT') => (sid === 'CHAT' ? CHAT_WORK.horizon : SECTOR_WORK[sid].horizon);
/** Coverage of a sector's cognitive work (the share AI can do on its own) at fit `fit` and horizon h50 (minutes). */
export const sectorCover = (w: TimelineWorld, sid: SectorId | 'CHAT', fit: number, h50: number) =>
  sig((fit - sectorTheta(w, sid)) / COVER.s) * pSuccess(taskHours(sid), h50);

/** Pre-LLM (late 2022) coverage per sector: a model 2 display levels under V0 (0.4 of the V0 → SC span), the hiring
 *  baseline ΔF of research/16 step 8. */
const preMemo = new WeakMap<TimelineWorld['v3'], Record<SectorId, number>>();
export function preLlmCover(w: TimelineWorld): Record<SectorId, number> {
  let m = preMemo.get(w.v3);
  if (m) return m;
  const g0 = gV0(w);
  const g = g0 - 0.4 * (w.v3.gSC - g0);
  const h50 = 203 * Math.pow(4.2, g - g0);
  m = Object.fromEntries(SECTORS.map((d) => [d.id, (1 - SECTOR_COG[d.id].physW) * sectorCover(w, d.id, g, h50)])) as Record<SectorId, number>;
  preMemo.set(w.v3, m);
  return m;
}

// ───────────────────────────── rivals' FLOP per token (model v3 F1) ─────────────────────────────

/** FLOP per token of a rival's or China's model: its own base's 2·N_active (actors/rivalModel.ts; N_active = √(FLOP/(6·tpp))
 *  of the run that trained it). Replaces the V4 bridge that sized rival models from their G. */
export const fptOfSimple = (_s: GameStateV2, m: SimpleModel) => fptOfSimpleModel(m);

// ───────────────────────────── typed tool effects (V4.3) ─────────────────────────────

const inScope = (w: WorkScope, wt: SectorId | WorkTypeId | 'CHAT') => w === 'all' || w.includes(wt);
/** Aggregated typed effects of a set of features on one work type: ΔG (scaffolds), × h50 (horizon extenders), × tokens
 *  (scaffolds). */
export interface WorkFx { dG: number; hMult: number; tok: number }
export function fxOn(fx: FeatureFx[], wt: SectorId | WorkTypeId | 'CHAT'): WorkFx {
  let dG = 0;
  let hMult = 1;
  let tok = 1;
  for (const f of fx) {
    if (f.kind === 'scaffold' && inScope(f.work, wt)) {
      dG += f.dG;
      tok *= f.tokens;
    } else if (f.kind === 'horizon' && inScope(f.work, wt)) hMult *= f.mult;
  }
  return { dG, hMult, tok };
}
/** Typed effects of the product tools a product has switched on (MK-11: data/v2/tools.ts; a harness's fit on its
 *  sectors is its scaffold here). */
export const productFx = (s: GameStateV2, d: Deployment): FeatureFx[] => activeFeatures(s, d).flatMap((f) => f.fx);
/** MK-11 (M11): a rival's or China's offer opts from its lab's product tools (RivalLab.tools): the same typed effects
 *  as the player's (scaffold ΔG, horizon ×; no token multiplier: the business token profile is already agentic) on one
 *  work type. */
export function labToolOpts(tools: readonly string[] | undefined, sid: SectorId | 'CHAT'): Pick<OfferOpts, 'dG' | 'hMult'> {
  const fx: FeatureFx[] = [];
  for (const id of tools ?? []) {
    const t = PRODUCT_TOOL_BY_ID[id as ProductToolId];
    if (t) fx.push(...t.fx);
  }
  const x = fxOn(fx, sid);
  return { dG: x.dG, hMult: x.hMult };
}
/** Typed effects on the lab's internal agents on an internal work type: the internal tools it owns (RD-A06, DD-03:
 *  data/v2/features.ts INTERNAL_TOOLS, built by engineers; product features act only inside their product's offer) and
 *  adopted Multi-agent orchestration's scaffold (P05, RD-E01b: data/v2/features.ts P05_ORCHESTRATION). */
export function internalFx(s: GameStateV2, wt: WorkTypeId): WorkFx {
  const fx: FeatureFx[] = [];
  for (const id of s.player.tooling ?? []) {
    const t = TOOL_BY_ID[id as ToolId];
    if (t) fx.push(...t.fx);
  }
  if (adopted(s, 'P05')) fx.push(P05_ORCHESTRATION);
  return fxOn(fx, wt);
}
/** RD-P07 (DD-03): per sector, the product tools with an enabler its work needs (Computer use, Creative studio) and the
 *  share of its tasks each one is needed for (data/v2/features.ts enablerNeed). */
const TOOL_NEED: Partial<Record<SectorId, [string, number][]>> = {};
for (const t of PRODUCT_TOOLS) for (const f of t.fx) {
  if (f.kind !== 'enabler') continue;
  for (const sid of f.sectors ?? []) (TOOL_NEED[sid] ??= []).push([t.id, enablerNeed(f.share)]);
}
/** RD-P07: share of a sector's tasks an offer cannot do for lack of tools: Σ need over the tools the sector needs that
 *  `tools` lacks (0 on Chat: Chat's tools act in the app choice, chatToolAppeal). */
export function toolGap(sid: SectorId | 'CHAT', tools?: readonly string[]): number {
  if (sid === 'CHAT') return 0;
  const need = TOOL_NEED[sid];
  if (!need) return 0;
  let g = 0;
  for (const [id, x] of need) if (!tools?.includes(id)) g += x;
  return Math.min(1, g);
}
/** RD-P07: Chat appeal from a provider's tools (consumer enablers: × (1 + share) each summed, as RD-B11 applied it once in
 *  the users' app choice), the same rule for the player and the rivals who acquired the tools. */
export function chatToolAppeal(tools?: readonly string[]): number {
  let x = 0;
  for (const id of tools ?? []) {
    const f = PRODUCT_TOOL_BY_ID[id as ProductToolId];
    if (f) for (const e of f.fx) if (e.kind === 'enabler' && e.consumer) x += e.share;
  }
  return 1 + x;
}
/** RD-P07, MK-11: the product tools a product has switched on (built; ids). Enablers among them widen its tasks
 *  (toolGap), Chat ones its appeal (chatToolAppeal). */
export const productTools = (s: GameStateV2, d: Deployment): string[] => activeFeatures(s, d).map((f) => f.id);

// ───────────────────────────── offers: a model's fit, coverage, cost and price on a work type ─────────────────────────────

/** One model a provider serves a segment with, and its usage share (a product's free tier blends in its mini). */
export interface ModelUse { v: Fitted; fpt: number; w: number }
/** What a provider offers on one sector's work, per WORK-HOUR: fit (OOM, usage-weighted), coverage a, H100e-hours, serving
 *  cost and price ($) per work-hour (workComputeHours: the business token profile); λ, the work-hours one person-hour
 *  directs (its review cost wage ÷ λ is the buyer's, buyerCostOf); `autonomy` the most of the work it could do that AI
 *  does (1; ATTENDED_AI_SHARE where a person attends every AI work-hour). */
export interface Offer { fit: number; a: number; hph: number; /** Output tokens one work-hour bills (business profile × the model's τ). */ tok: number; cost: number; price: number; lam: number; autonomy: number }
/** ud: the serving lab's decode utilisation (D10; default the 2025 reference 0.07). tools (RD-P07): the product tools
 *  the provider has; in a sector that needs an enabler it lacks, coverage × (1 − toolGap). `attended`: a person attends
 *  every AI work-hour (the no-drop-in usage policy): autonomy ATTENDED_AI_SHARE.
 *  `markup` (MK-6): the price over cost the offer carries before the seller's margin: 1 for the sellers that price by the
 *  going rate (mix.ts prices them per region), OPEN_MARKUP for open-weight hosts. */
export interface OfferOpts { dG?: number; hMult?: number; markup: number; rate: number; ud?: number; tools?: readonly string[]; attended?: boolean }
/** f: fit; au: coverage; l: λ. */
interface UseFit { f: number; au: number; l: number }
function useFitOf(s: GameStateV2, w: TimelineWorld, v: Fitted, sid: SectorId | 'CHAT', hd: DomainId, dG: number, hm: number): UseFit {
  const f = sectorFit(s, v, sid) + dG;
  const h50 = h50Of(w, v, hd) * hm;
  const au = sectorCover(w, sid, f, h50);
  return { f, au, l: lambdaOf(au, h50) };
}
/** P2: a model without a build (rivals', China's: known only by G) has the same fit, coverage and λ on a work
 *  type for the same G, ΔG and horizon multiplier, so those are cached on exactly
 *  these inputs (per world). Player versions (with a build) are computed every time. */
type FitMemo = Map<number, Map<number, Map<number, Map<string, UseFit>>>>; // G → ΔG → h multiplier → work type
const useFitMemo = new WeakMap<TimelineWorld, { m: FitMemo; n: number }>();
function useFit(s: GameStateV2, w: TimelineWorld, v: Fitted, sid: SectorId | 'CHAT', hd: DomainId, dG: number, hm: number): UseFit {
  if (v.build) return useFitOf(s, w, v, sid, hd, dG, hm);
  let memo = useFitMemo.get(w);
  if (!memo || memo.n > 20000) useFitMemo.set(w, (memo = { m: new Map(), n: 0 }));
  let a = memo.m.get(v.G);
  if (!a) memo.m.set(v.G, (a = new Map()));
  let b = a.get(dG);
  if (!b) a.set(dG, (b = new Map()));
  let c = b.get(hm);
  if (!c) b.set(hm, (c = new Map()));
  let x = c.get(sid);
  if (!x) {
    c.set(sid, (x = useFitOf(s, w, v, sid, hd, dG, hm)));
    memo.n++;
  }
  return x;
}
/** The offer of a set of model uses on one sector's work (or consumer chat: fit and coverage; its cost per work-hour is
 *  not used). */
export function offerOf(s: GameStateV2, uses: ModelUse[], sid: SectorId | 'CHAT', o: OfferOpts): Offer {
  const w = s.hidden.timeline;
  const dG = o.dG ?? 0;
  const hm = o.hMult ?? 1;
  const hd = horizonDomain(sid);
  const ud = o.ud ?? U_DECODE;
  const growth = tokenGrowth(s);
  let fit = 0;
  let a = 0;
  let hph = 0;
  let tok = 0;
  let lam = 0;
  for (const u of uses) {
    const { f, au, l } = useFit(s, w, u.v, sid, hd, dG, hm);
    fit += u.w * f;
    a += u.w * au;
    lam += u.w * l;
    // D10: the model's reasoning tokens for the same answer (τ, on output tokens).
    const tau = tokEff(u.v);
    hph += u.w * workComputeHours(u.fpt, tau, ud, growth);
    tok += u.w * businessTokens(growth).output * tau;
  }
  // RD-P07 (DD-03): tasks needing a tool the offer lacks are not covered (coverage × (1 − gap), the capability side of
  // the sector's target; λ stays that of the covered tasks, a stand-in).
  const keep = 1 - toolGap(sid, o.tools);
  if (keep < 1) a *= keep;
  const cost = hph * o.rate;
  return { fit, a, hph, tok, cost, price: o.markup * cost, lam, autonomy: o.attended ? ATTENDED_AI_SHARE : 1 };
}

/** Human wage per hour of a sector's work in a region ($): what a work-hour is worth to its buyer (the value cap). */
export const wagePerHour = (sid: SectorId, r: RegionId) => SECTOR_DEF[sid].wage * REGION_SCALE[r].wage * ECON.W0;
/** A buyer's cost of one AI work-hour of a tier at its price per work-hour `price`: bc = price + wage ÷ λ (the review
 *  each work-hour takes), and the cost gate σ(ln(wage ÷ bc)/kSpread) against doing it by hand (research/16 step 3). */
export function buyerCostOf(o: Pick<Offer, 'lam'>, price: number, wageH: number): { gate: number; bc: number } {
  const bc = price + wageH / Math.max(1e-9, o.lam);
  return { gate: sig(Math.log(wageH / Math.max(1e-9, bc)) / ECON.kSpread), bc };
}
// ───────────────────────────── the player's products ─────────────────────────────

/** The share of its margin a product's stance takes (Best profit 1, Win share WIN_SHARE_FRACTION): its tiers sell at
 *  their serving cost + this × (list price − cost) (mix.ts pricedTiers; Chat: × the plan margin). */
export const stanceFactor = (d: Pick<Deployment, 'stance'>) => (d.stance === 'share' ? WIN_SHARE_FRACTION : 1);

/** The model a product's paying customers use: its main version. RD-B11 (B15) / RD-P01a: Chat's free users run its
 *  free-tier slot (chatFreeTier) and a sector product's other lineup models are tiers of their own (productTierUses);
 *  neither blends in here. */
export function productUses(s: GameStateV2, d: Deployment): ModelUse[] {
  const v = versionById(s, d.versionId);
  return v ? [{ v, fpt: flopPerToken(s, v), w: 1 }] : [];
}
/** RD-P01a: the real versions of a product's lineup after its main model (Deployment.lineup order; unknown or retired
 *  ids and the main model itself skipped). */
export function lineupVersions(s: GameStateV2, d: Deployment): ModelVersion[] {
  const out: ModelVersion[] = [];
  for (const id of d.lineup ?? []) {
    if (id === d.versionId) continue;
    const v = versionById(s, id);
    if (v && v.status !== 'retired' && !out.includes(v)) out.push(v);
  }
  return out;
}
/** RD-P01a: each lineup entry after the main model as a model use of its own (its own FLOP per token). */
export function productTierUses(s: GameStateV2, d: Deployment): ModelUse[][] {
  return lineupVersions(s, d).map((v) => [{ v, fpt: flopPerToken(s, v), w: 1 }]);
}

// ───────────────────────────── lineups (TIERS) ─────────────────────────────

/** TIERS / RD-P02: the student sizes a distill step makes under a model of `nT` active parameters (data/v2/serving.ts
 *  LINEUP): per rung its size ratio r = N_S/N_T (N_S ≥ PARAM_RANGE[0]: the 1B floor can leave a rung closer). Rungs the
 *  floor merges are dropped; none under a model at the floor. Used when models are made (day-0 minis, rivals' distill
 *  step), never by the market at read time. */
export function lineupSizes(nT: number): number[] {
  const out: number[] = [];
  for (const r0 of LINEUP.ratios) {
    const nS = Math.max(PARAM_RANGE[0], nT * r0);
    if (!(nS < nT * (1 - 1e-9)) || (out.length && nS >= nT * out[out.length - 1] * (1 - 1e-9))) continue;
    out.push(nS / nT);
  }
  return out;
}
/** TIERS / RD-P01a: a product's lineup on a sector: its main model's offer `main`, then each real lineup entry
 *  (productTierUses, Deployment.lineup order) at its own fit and serving cost, the product's settings, features and
 *  markup (productOffer). No phantom students for the player (DD-01). */
export function productLineup(s: GameStateV2, d: Deployment, sid: SectorId, main: Offer, fx = productFx(s, d), tiers = productTierUses(s, d), tools = productTools(s, d)): Offer[] {
  const out = [main];
  for (const u of tiers) out.push(productOffer(s, d, sid, u, fx, tools));
  return out;
}
/** TIERS: a product's offer when its buyers take its tiers by hours shares `w` (product order, sum 1): costs and prices
 *  blend by work-hours; fit, coverage, λ and autonomy stay the main model's (the lineup does the hardest tasks on it). */
export function blendTiers(tiers: readonly Offer[], w: readonly number[] | undefined): Offer {
  const main = tiers[0];
  if (!w || tiers.length < 2 || !(w[0] < 1 - 1e-12)) return main;
  let hph = 0, tok = 0, cost = 0, price = 0;
  for (let k = 0; k < tiers.length; k++) {
    const x = w[k] ?? 0;
    if (!(x > 0)) continue;
    const t = tiers[k];
    hph += x * t.hph; tok += x * t.tok; cost += x * t.cost; price += x * t.price;
  }
  return { ...main, hph, tok, cost, price };
}
/** A provider's buyers' cost when they take the tiers `line` (prices already set) by work-hours shares `tw` (any sum;
 *  none, or all 0: the first tier alone): the hours-weighted cost gate K, buyer's cost per work-hour bc ($, buyerCostOf)
 *  and autonomy (Offer.autonomy). The sector mix reads it for every provider (the player: its whole lineup by its tier mix). */
export function buyerCostMixOf(line: readonly Offer[], tw: readonly number[] | undefined, wageH: number): { gate: number; bc: number; autonomy: number } {
  let z = 0;
  if (tw) for (let j = 0; j < line.length; j++) if ((tw[j] ?? 0) > 0) z += tw[j];
  let gate = 0;
  let bc = 0;
  let au = 0;
  let n = 0;
  for (let j = 0; j < line.length; j++) {
    const x = z > 0 ? (tw![j] ?? 0) / z : j === 0 ? 1 : 0;
    if (!(x > 0)) continue;
    const b = buyerCostOf(line[j], line[j].price, wageH);
    gate += x * b.gate;
    bc += x * b.bc;
    au += x * line[j].autonomy;
    n += x;
  }
  return n > 0 ? { gate, bc, autonomy: au } : { gate: 0, bc: wageH, autonomy: 1 };
}

/** ΔG of a product's settings (safeguards, control layer). */
export const settingsDG = (d: Deployment) => (SAFEGUARD_DG[d.safeguards] ?? 0) + (controlOn(d) ? CONTROL_LAYER_DG : 0);

/** A product's offer on a sector. RD-B11 (B16): at its serving cost (markup 1): MK-6 the market (mix.ts) adds the lab's
 *  margin per region, and the revenue reads those prices (SectorMix.playerLines). RD-P07: its tools (productTools) widen
 *  the tasks it covers where the sector needs them; MK-11: its harnesses' fit is in its typed effects (fx; their token
 *  multipliers act only on the internal agents). Under the no-drop-in usage policy its use is attended (Offer.autonomy). */
export function productOffer(s: GameStateV2, d: Deployment, sid: SectorId, uses = productUses(s, d), fx = productFx(s, d), tools = productTools(s, d)): Offer {
  const x = fxOn(fx, sid);
  return offerOf(s, uses, sid, { dG: settingsDG(d) + x.dG, hMult: x.hMult, markup: 1, rate: serveDollarsPerHour(s), ud: decodeUtilNow(s), tools, attended: d.usagePolicy.noDropInReplacement });
}

// ───────────────────────────── consumer chat ─────────────────────────────

/** H100e-hours per user-day of consumer chat on a model (paying users' or free users' usage); `tau` multiplies the
 *  output (reasoning) tokens: the model's τ (tokEff); `ud` the serving lab's decode utilisation. */
export const chatHoursPerDay = (fpt: number, tok: TokenProfile, tau = 1, ud = U_DECODE) => computeHours(fpt, tok.input, tok.output * tau, ud);
/** RD-P01a: the model in a Chat product's free-tier slot: Deployment.freeTierId when it is in the lineup (the main model
 *  or a lineup entry), else the cheapest model to serve (lowest FLOP per token) of the main model and its lineup that holds
 *  the main model's chat fit less FREE_TIER.oom (the rule every lab's free tier follows, A7). MARKET-V4 B5: without the
 *  hold, a lineup that collects every earlier cheap tier (the auto cheap-tier policy adds one per new main model) left the
 *  free tier on the start's tiny nano for the whole game, 1.9 OOM under the main model and falling behind it. */
export function freeTierVersion(s: GameStateV2, d: Deployment): ModelVersion | undefined {
  const main = versionById(s, d.versionId);
  if (!main) return undefined;
  const all = [main, ...lineupVersions(s, d)];
  const set = d.freeTierId ? all.find((v) => v.id === d.freeTierId) : undefined;
  if (set) return set;
  let best = main;
  let bf = flopPerToken(s, main);
  const floor = sectorFit(s, main, 'CHAT') - FREE_TIER.oom;
  for (const v of all) {
    const f = flopPerToken(s, v);
    if (f < bf && sectorFit(s, v, 'CHAT') >= floor) {
      best = v;
      bf = f;
    }
  }
  return best;
}
/** A7 / RD-P01a: what the free users of the player's Chat product get: the real model in its free-tier slot
 *  (freeTierVersion; with only the main model, the main model at its real serving cost). Consumer-chat fit at the
 *  product's settings and features, FLOP per token and reasoning-token
 *  multiplier τ (tokEff). */
export function chatFreeTier(s: GameStateV2, d: Deployment): { fit: number; cover: number; fpt: number; tau: number; id: string } | undefined {
  const v = freeTierVersion(s, d);
  if (!v) return undefined;
  const x = fxOn(productFx(s, d), 'CHAT');
  const opts: OfferOpts = { dG: settingsDG(d) + x.dG, hMult: x.hMult, markup: 1, rate: serveDollarsPerHour(s), ud: decodeUtilNow(s) };
  const fpt = flopPerToken(s, v);
  const o = offerOf(s, [{ v, fpt, w: 1 }], 'CHAT', opts);
  return { fit: o.fit, cover: o.a, fpt, tau: tokEff(v), id: v.id };
}

/** Days in a billing month (a plan's price per month, a chat user's use per day). */
const DAYS_PER_MONTH = 30.4;
/** The chat profiles' growth: use per user grows with the frontier's horizon from the profile's date (the business token
 *  profile's helper, tokenGrowthSince). */
export const chatGrowth = (s: GameStateV2) => tokenGrowthSince(s, CONSUMER_MKT.profileYear);

/** A chat user's day in H100e-hours (MARKET-V4 B5): the mean use of the profile (paying or free, grown with the frontier),
 *  the use served under the allowance and the share of users at their limit. Use across the users of a plan is exponential
 *  about the mean (CONSUMER_MKT.limits), so the share at the limit is e^(−allowance ÷ mean) and the served use per user
 *  mean × (1 − that); use above the limit is not served: no compute, no revenue. */
export interface ChatDay { use: number; served: number; atLimit: number; /** Output tokens a user's served day bills (the profile's output × τ × growth, less the use above the limit). */ tokens: number }
function limitedDay(use: number, allowance: number, outputTokens: number): ChatDay {
  if (!(use > 0)) return { use: 0, served: 0, atLimit: 0, tokens: 0 };
  const q = Math.exp(-Math.max(0, allowance) / use);
  return { use, served: use * (1 - q), atLimit: q, tokens: outputTokens * (1 - q) };
}
/** A subscriber's day on a model (fpt, reasoning factor tau, decode utilisation ud) on a plan at `price` $/month: the
 *  allowance is the compute whose serving cost is CONSUMER_MKT.limits.subShare of the price. */
export function subscriberDay(s: GameStateV2, fpt: number, tau: number, ud: number, price: number): ChatDay {
  const use = chatHoursPerDay(fpt, CONSUMER_MKT.perDay.paid, tau, ud) * chatGrowth(s);
  return limitedDay(use, (CONSUMER_MKT.limits.subShare * price) / DAYS_PER_MONTH / serveDollarsPerHour(s), CONSUMER_MKT.perDay.paid.output * tau * chatGrowth(s));
}
/** A free user's day: a fixed allowance, CONSUMER_MKT.limits.freeShare of a subscriber's on the standard plan. */
export function freeUserDay(s: GameStateV2, fpt: number, tau: number, ud: number): ChatDay {
  const use = chatHoursPerDay(fpt, CONSUMER_MKT.perDay.free, tau, ud) * chatGrowth(s);
  const L = CONSUMER_MKT.limits;
  return limitedDay(use, (L.freeShare * L.subShare * CONSUMER_MKT.wtpMonth) / DAYS_PER_MONTH / serveDollarsPerHour(s), CONSUMER_MKT.perDay.free.output * tau * chatGrowth(s));
}
/** A subscriber's month in dollars (serving cost) of a served day. */
export const monthCost = (s: GameStateV2, day: ChatDay) => day.served * DAYS_PER_MONTH * serveDollarsPerHour(s);
/** What a model's paying user's month costs to serve at the standard plan's allowance ($): the cost the going plan price
 *  and the floor read (worldfx/mix.ts planTargets), the same for every lab. */
export const planCost = (s: GameStateV2, fpt: number, tau: number, ud: number) => monthCost(s, subscriberDay(s, fpt, tau, ud, CONSUMER_MKT.wtpMonth));
/** Target paid share of a provider's weekly users (A2b): (p0 + p1 · gap) × (going price ÷ its price)^ε, capped, gap the
 *  paid model's coverage of consumer chat minus its free tier's (MARKET-V4 V9); the going price is the users'
 *  share-weighted subscription price in the region among plans sold at or below the willingness to pay (default: the
 *  willingness to pay). A plan that must cost more than the willingness to pay finds no subscribers — the consumer
 *  analogue of the sector cost gate. */
export function paidShareTarget(gap: number, price: number, going: number = CONSUMER_MKT.wtpMonth): number {
  const P = CONSUMER_MKT.paid;
  if (!(price > 0) || price > CONSUMER_MKT.wtpMonth * (1 + 1e-9)) return 0;
  const q = P.p0 + P.p1 * Math.max(0, Math.min(1, gap));
  return Math.min(P.max, q * Math.pow((going > 0 ? going : price) / price, P.elasticity));
}
/** Target weekly reach of AI chat in a region (share of online adults, A2b) at the best accessible model's coverage of
 *  consumer chat. */
export function reachTarget(r: RegionId, bestCover: number): number {
  const R = CONSUMER_MKT.reach;
  return (r === 'US' ? 1 : R.row) * R.max * (R.base + (1 - R.base) * Math.max(0, Math.min(1, bestCover)));
}
