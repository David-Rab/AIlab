// Serving economics and sector work on work types (model v3 V4: design/MODEL-V3.md §6, §7.2–7.4; design/archive/V3-BUILD.md
// "V4" and "V4 notes"). Owner: WS5. Data: src/data/v2/serving.ts.
//
//   cost per work-hour  c = H100e-hours per work-hour × $ per H100e-hour (market rental: the opportunity cost of a chip)
//   H100e-h per w-hour  = FLOP per token (2·N_active of the served version) × (input ÷ U_prefill + output ÷ U_decode)
//                         ÷ peak FLOP/s ÷ 3600, tokens per work-hour by work type × scaffolds
//   capacity            = serving H100e × CHIP_HOURS_PER_YEAR ÷ (H100e-hours per work-hour)   (work-hours per year)
//   price               MK-6 (design/MARKET.md M5): set per region in worldfx/mix.ts, p = min(c + M, wage) per work-hour
//                         (never below c), M the seller's Nash–Bertrand margin; a work-hour is worth the wage. The offer
//                         here carries price = markup × c with markup 1 for those sellers (OPEN_MARKUP for open-weight
//                         hosts, priced near cost)
//   leverage            L = max(0, λ − 1) work-hours AI adds per person-hour of use (departments/workfit.ts leverageOf),
//                         λ = 1/(c/h80 + ρ(1 − a) + m) the work-hours one person-hour keeps running less the person's own
//                         hour, × the buyer's gate σ(ln(wage ÷ (price + wage/λ))/kSpread) (boughtLeverageOf); at
//                         most AGENT_WORK.attended where a person attends every AI work-hour (no Agent mode, the no-drop-in
//                         policy here; the US human-in-the-loop law in mix.ts)
//   seats               seat price = seat serving cost + the seller's seat margin (MK-9 mix.ts; data/v2/serving.ts SEATS)
//   sector coverage     a = σ((fit − θ_s)/s) × p(H_s | h50): the work-type function of V3 (departments/workfit.ts) with
//                         the sector's median professional as reference (θ_s, SECTOR_REF), fit = Σ ω_d G_d + ΔG(safeguards,
//                         scaffolds), h50 × horizon extenders
// Rivals and China serve their own designs (model v3 F1, actors/rivalModel.ts): FLOP per token 2·N_active of their base,
// fit their G. Nothing here reads a relative serve cost, the research-speed multiplier M or the level bridge for prices, costs or
// coverage.
import { controlOn } from '../safety/safeguards';
import {
  AGENT_WORK, CHAT_WORK, CONSUMER_MKT, CONTROL_LAYER_DG, consumerPlanPrice, LINEUP, WIN_SHARE_FRACTION,
  SAFEGUARD_DG, SECTOR_REF, SECTOR_WORK, TOKENS_PER_ASSISTED_HOUR, type TokenProfile,
} from '../../../data/v2/serving';
import { P05_ORCHESTRATION, TOOL_BY_ID, enablerNeed, type ToolId, type FeatureFx, type WorkScope } from '../../../data/v2/features';
import { AGENT_TASK_HOURS, PRODUCT_TOOLS, PRODUCT_TOOL_BY_ID, type ProductToolId } from '../../../data/v2/tools';
import { ECON, REGION_SCALE, SECTORS } from '../../../data/v2/sectors';
import { DISTILL, REFERENCE_BASE, PARAM_RANGE } from '../../../data/v2/runDesign';
import { COVER, PEAK_FLOPS, TOK_MIN, TOK_PER_RL_OOM, U_DECODE, U_PREFILL, type WorkTypeId } from '../../../data/v2/workTypes';
import { computeHoursPerWorkHour, dollarsPerH100eHour, domainG, flopPerToken, lambdaOf, leverageOf, pSuccess, workFit } from '../departments/workfit';
import { gV0, h50Of } from '../models/capability';
import { fptOfSimpleModel } from '../npc/model';
import { versionById } from '../models/labs';
import { activeFeatures, agentModeOn, agentsGate } from '../models/products';
import { adopted } from '../models/paradigms';
import { decodeUtilNow, rlGOfBuild } from '../models/stacks';
import { seatHoursPerMonth } from './use';
import type { Deployment, DomainId, GameStateV2, ModelVersion, RegionId, SectorId, SimpleModel, TimelineWorld } from '../types';

const sig = (x: number) => 1 / (1 + Math.exp(-x));
type Fitted = Pick<ModelVersion, 'G' | 'build'>;

// ───────────────────────────── the cost chain ─────────────────────────────

/** H100e-hours of serving per human work-hour at FLOP per token `fpt` and a token profile (FLOP-bearing tokens), at
 *  decode utilisation `ud` (the serving lab's: D10 stacks.ts decodeUtilOf; the 2025 reference 0.07 by default). */
export const h100eHoursPer = (fpt: number, tok: TokenProfile, ud = U_DECODE) => (fpt * (tok.input / U_PREFILL + tok.output / ud)) / PEAK_FLOPS / 3600;
/** The same without a profile object (hot loops). */
const hphOf = (fpt: number, tin: number, tout: number, ud: number) => (fpt * (tin / U_PREFILL + tout / ud)) / PEAK_FLOPS / 3600;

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
/** $ per H100e-hour of serving (the market rental: what the chip-hour would fetch). */
export const serveDollarsPerHour = (s: GameStateV2) => dollarsPerH100eHour(s);
/** Readout only: what one work-hour of agent work costs to serve ($) on a model at FLOP per token `fpt`, reasoning-token
 *  factor `tau` and decode utilisation `ud` (computeHoursPerWorkHour × today's $ per H100e-hour), before any markup or
 *  feature token multiplier; with the $ per H100e-hour it is priced at. */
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
 *  as the player's (scaffold ΔG and tokens, horizon ×) on one work type, and whether its buyers run autonomous sessions:
 *  Agent mode among its tools and its model's horizon on the sector's work ≥ AGENT_TASK_HOURS (its simplest form: the
 *  true h50, a rival measures its own); otherwise its use is attended (leverage ≤ AGENT_WORK.attended). */
export function labToolOpts(s: GameStateV2, tools: readonly string[] | undefined, sid: SectorId | 'CHAT', v?: Fitted): Pick<OfferOpts, 'dG' | 'hMult' | 'tok' | 'attended'> {
  const fx: FeatureFx[] = [];
  let agent = false;
  for (const id of tools ?? []) {
    const t = PRODUCT_TOOL_BY_ID[id as ProductToolId];
    if (!t) continue;
    fx.push(...t.fx);
    if (t.agentGateH !== undefined) agent = true;
  }
  const x = fxOn(fx, sid);
  const agents = agent && sid !== 'CHAT' && !!v && sectorH50(s, v, sid, x.hMult) >= AGENT_TASK_HOURS * 60;
  return { dG: x.dG, hMult: x.hMult, tok: x.tok, attended: !agents };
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
 *  cost and price ($, before the wage cap) per work-hour (departments/workfit.ts computeHoursPerWorkHour: the one
 *  tokens-per-work-hour table); leverage `lev` (work-hours AI adds per person-hour of use, max(0, λ − 1), before the buyer's gate) and its
 *  λ. Seats (A2c, until B3): H100e-hours per seat-holder's person-hour of use and the seat price per seat-month ($: its
 *  serving cost × markup; MK-9 mix.ts reprices it: seat cost + the seller's seat margin). */
export interface Offer { fit: number; a: number; hph: number; cost: number; price: number; lev: number; lam: number; hphAs: number; seat: number }
/** ud: the serving lab's decode utilisation (D10; default the 2025 reference 0.07). */
/** tools (RD-P07): the product tools the provider has; in a sector that needs an enabler it lacks, coverage × (1 − toolGap). */
/** `attended`: a person attends every AI work-hour (no Agent mode or its gate failed, MK-11; the no-drop-in usage
 *  policy): leverage ≤ AGENT_WORK.attended. Unset: not capped (readouts of a model's own leverage). */
/** `markup` (MK-6): the price over cost the offer carries before the seller's margin: 1 for the sellers that price by
 *  competition (mix.ts adds their margin M per region), OPEN_MARKUP for open-weight hosts. */
export interface OfferOpts { dG?: number; hMult?: number; tok?: number; markup: number; rate: number; ud?: number; tools?: readonly string[]; attended?: boolean }
/** f: fit; au: coverage; lev: leverage (work-hours AI adds per person-hour, workfit leverageOf); l: its λ. */
interface UseFit { f: number; au: number; lev: number; l: number }
function useFitOf(s: GameStateV2, w: TimelineWorld, v: Fitted, sid: SectorId | 'CHAT', hd: DomainId, dG: number, hm: number): UseFit {
  const f = sectorFit(s, v, sid) + dG;
  const h50 = h50Of(w, v, hd) * hm;
  const au = sectorCover(w, sid, f, h50);
  return { f, au, lev: leverageOf(au, h50), l: lambdaOf(au, h50) };
}
/** P2: a model without a build (rivals', China's: known only by G) has the same fit, coverage and leverage on a work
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
/** A token profile scaled by the feature token multiplier tk. Module level: no per-call closure. */
const scaleTok = (b: TokenProfile, tk: number): TokenProfile => ({ input: b.input * tk, output: b.output * tk });
/** The offer of a set of model uses on one sector's work (or consumer chat: fit and coverage; its cost per work-hour is
 *  not used). */
export function offerOf(s: GameStateV2, uses: ModelUse[], sid: SectorId | 'CHAT', o: OfferOpts): Offer {
  const w = s.hidden.timeline;
  const dG = o.dG ?? 0;
  const hm = o.hMult ?? 1;
  const tk = o.tok ?? 1;
  const chat = sid === 'CHAT';
  const tokAs = scaleTok(chat ? TOKENS_PER_ASSISTED_HOUR : SECTOR_WORK[sid].tokens, tk);
  const hd = horizonDomain(sid);
  const ud = o.ud ?? U_DECODE;
  let fit = 0;
  let a = 0;
  let hph = 0;
  let hphAs = 0;
  let lev = 0;
  let lam = 0;
  for (const u of uses) {
    const { f, au, lev: l0, l } = useFit(s, w, u.v, sid, hd, dG, hm);
    fit += u.w * f;
    a += u.w * au;
    lev += u.w * l0;
    lam += u.w * l;
    // D10: the model's reasoning tokens for the same answer (τ, on output tokens).
    const tau = tokEff(u.v);
    hph += u.w * computeHoursPerWorkHour(u.fpt, tau, ud, tk);
    hphAs += u.w * hphOf(u.fpt, tokAs.input, tokAs.output * tau, ud);
  }
  // RD-P07 (DD-03): tasks needing a tool the offer lacks are not covered (coverage × (1 − gap), the capability side of
  // the sector's target; leverage and λ stay those of the covered tasks, a stand-in).
  const keep = 1 - toolGap(sid, o.tools);
  if (keep < 1) a *= keep;
  if (o.attended) lev = Math.min(lev, AGENT_WORK.attended);
  const cost = hph * o.rate;
  const seatCost = chat ? 0 : seatHoursPerMonth(sid) * hphAs * o.rate;
  return { fit, a, hph, cost, price: o.markup * cost, lev, lam, hphAs, seat: chat ? 0 : seatCost * o.markup };
}

/** Human wage per hour of a sector's work in a region ($): what a work-hour is worth to its buyer (the value cap). */
export const wagePerHour = (sid: SectorId, r: RegionId) => SECTOR_DEF[sid].wage * REGION_SCALE[r].wage * ECON.W0;
/** The leverage a buyer takes from one tier at its price per work-hour `price` (already within [cost, wage]): the
 *  buyer's cost per AI work-hour bc = price + wage ÷ λ (the person-hours each work-hour takes), the cost gate
 *  σ(ln(wage ÷ bc)/kSpread) against doing it by hand, and the leverage after it, lev × gate. */
export function boughtLeverageOf(o: Pick<Offer, 'lev' | 'lam'>, price: number, wageH: number): { lev: number; gate: number; bc: number } {
  const bc = price + wageH / Math.max(1e-9, o.lam);
  const gate = sig(Math.log(wageH / Math.max(1e-9, bc)) / ECON.kSpread);
  return { lev: o.lev > 0 ? o.lev * gate : 0, gate, bc };
}
/** Target seat share of the workers who use AI (A2c): the seat's cost gate σ(ln(value ÷ price)/kSpread) × (1 − friction),
 *  value of a seat-month = a seat-holder's person-hours of use a month × wage × g_aug (until B3 removes seats). */
export function seatTarget(sid: SectorId, r: RegionId, seatPrice: number, R: number): number {
  if (!(seatPrice > 0)) return 0;
  const value = seatHoursPerMonth(sid) * wagePerHour(sid, r) * ECON.gAug;
  return sig(Math.log(value / seatPrice) / ECON.kSpread) * (1 - Math.max(0, Math.min(1, R)));
}

// ───────────────────────────── the player's products ─────────────────────────────

/** MK-6 (design/MARKET.md M6): the share of the lab's margin M a product's stance takes (Best profit 1, Win share
 *  WIN_SHARE_FRACTION): its tiers sell at their serving cost + this × M (mix.ts). */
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
 *  blend by work-hours; fit, coverage and leverage stay the main model's (the lineup does the hardest tasks on it). */
export function blendTiers(tiers: readonly Offer[], w: readonly number[] | undefined): Offer {
  const main = tiers[0];
  if (!w || tiers.length < 2 || !(w[0] < 1 - 1e-12)) return main;
  let hph = 0, cost = 0, price = 0, hphAs = 0, seat = 0;
  for (let k = 0; k < tiers.length; k++) {
    const x = w[k] ?? 0;
    if (!(x > 0)) continue;
    const t = tiers[k];
    hph += x * t.hph; cost += x * t.cost; price += x * t.price; hphAs += x * t.hphAs; seat += x * t.seat;
  }
  return { ...main, hph, cost, price, hphAs, seat };
}
/** A provider's leverage (work-hours AI adds per person-hour) when its buyers take the tiers `line` (prices already within [cost, wage]) by work-hours shares
 *  `tw` (any sum; none, or all 0: the first tier alone): per tier boughtLeverageOf at its price, then the hours-weighted
 *  leverage L (work-hours per person-hour), cost gate K and buyer's cost per work-hour bc ($). The sector mix reads it
 *  for every provider (the player: its whole lineup by its tier mix). */
export function leverageMixOf(line: readonly Offer[], tw: readonly number[] | undefined, wageH: number): { lev: number; gate: number; bc: number } {
  let z = 0;
  if (tw) for (let j = 0; j < line.length; j++) if ((tw[j] ?? 0) > 0) z += tw[j];
  let lev = 0;
  let gate = 0;
  let bc = 0;
  let n = 0;
  for (let j = 0; j < line.length; j++) {
    const x = z > 0 ? (tw![j] ?? 0) / z : j === 0 ? 1 : 0;
    if (!(x > 0)) continue;
    const b = boughtLeverageOf(line[j], line[j].price, wageH);
    lev += x * b.lev;
    gate += x * b.gate;
    bc += x * b.bc;
    n += x;
  }
  return n > 0 ? { lev, gate, bc } : { lev: 0, gate: 0, bc: wageH };
}

/** h50 (minutes) of a model on a sector's work (its horizon domain), as the offers read it. */
export const sectorH50 = (s: GameStateV2, v: Fitted, sid: SectorId | 'CHAT', hMult = 1) => h50Of(s.hidden.timeline, v, horizonDomain(sid)) * hMult;
/** ΔG of a product's settings (safeguards, control layer). */
export const settingsDG = (d: Deployment) => (SAFEGUARD_DG[d.safeguards] ?? 0) + (controlOn(d) ? CONTROL_LAYER_DG : 0);

/** A product's offer on a sector. RD-B11 (B16): at its serving cost (markup 1): MK-6 the market (mix.ts) adds the lab's
 *  margin per region, and the revenue reads those prices (SectorMix.playerLines). RD-P07: its tools (productTools) widen
 *  the tasks it covers where the sector needs them; MK-11: its harnesses' fit is in its typed effects (fx). Its buyers run
 *  autonomous sessions only with Agent mode on and a model (the use's version: each lineup model on its own) whose
 *  measured time horizon passes the gate (models/products.ts agentsGate), and not under the no-drop-in usage policy;
 *  otherwise its use is attended (leverage ≤ AGENT_WORK.attended). */
export function productOffer(s: GameStateV2, d: Deployment, sid: SectorId, uses = productUses(s, d), fx = productFx(s, d), tools = productTools(s, d)): Offer {
  const x = fxOn(fx, sid);
  const agents = tools.includes('agentMode') && agentModeOn(s, d) && uses.length > 0 && uses.every((u) => agentsGate(u.v as ModelVersion) === true);
  const attended = !agents || d.usagePolicy.noDropInReplacement;
  return offerOf(s, uses, sid, { dG: settingsDG(d) + x.dG, hMult: x.hMult, tok: x.tok, markup: 1, rate: serveDollarsPerHour(s), ud: decodeUtilNow(s), tools, attended });
}

// ───────────────────────────── consumer chat ─────────────────────────────

/** H100e-hours per user-day of consumer chat on a model (paying users' or free users' usage); `tau` multiplies the
 *  output (reasoning) tokens: the model's τ (tokEff); `ud` the serving lab's decode utilisation. */
export const chatHoursPerDay = (fpt: number, tok: TokenProfile, tau = 1, ud = U_DECODE) => hphOf(fpt, tok.input, tok.output * tau, ud);
/** RD-P01a: the model in a Chat product's free-tier slot: Deployment.freeTierId when it is in the lineup (the main model
 *  or a lineup entry), else the lineup's cheapest model to serve (lowest FLOP per token; the main model alone: itself). */
export function freeTierVersion(s: GameStateV2, d: Deployment): ModelVersion | undefined {
  const main = versionById(s, d.versionId);
  if (!main) return undefined;
  const all = [main, ...lineupVersions(s, d)];
  const set = d.freeTierId ? all.find((v) => v.id === d.freeTierId) : undefined;
  if (set) return set;
  let best = main;
  let bf = flopPerToken(s, main);
  for (const v of all) {
    const f = flopPerToken(s, v);
    if (f < bf) {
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
export function chatFreeTier(s: GameStateV2, d: Deployment): { fit: number; fpt: number; tau: number; id: string } | undefined {
  const v = freeTierVersion(s, d);
  if (!v) return undefined;
  const x = fxOn(productFx(s, d), 'CHAT');
  const opts: OfferOpts = { dG: settingsDG(d) + x.dG, hMult: x.hMult, markup: 1, rate: serveDollarsPerHour(s), ud: decodeUtilNow(s) };
  const fpt = flopPerToken(s, v);
  return { fit: offerOf(s, [{ v, fpt, w: 1 }], 'CHAT', opts).fit, fpt, tau: tokEff(v), id: v.id };
}

/** Consumer subscription per month ($): a paying user's serving cost on the product's model (paid usage runs on the main
 *  model) and the plan's price. MK-9: cost + `margin` (the seller's plan margin × the product's stance factor, mix.ts),
 *  at most the willingness to pay, never below cost (consumerPlanPrice; a plan that must cost more than the willingness
 *  to pay finds no subscribers, paidShareTarget). */
export function subPrice(s: GameStateV2, fpt: number, margin: number, tau = 1, ud = U_DECODE): { cost: number; price: number } {
  const cost = chatHoursPerDay(fpt, CONSUMER_MKT.perDay.paid, tau, ud) * serveDollarsPerHour(s) * 30.4;
  return { cost, price: consumerPlanPrice(cost, margin) };
}
/** Target paid share of a provider's weekly users (A2b): (p0 + p1 · coverage of consumer chat) × (going price ÷ its
 *  price)^ε, capped; the going price is the users' share-weighted subscription price in the region among plans sold at
 *  or below the willingness to pay (default: the willingness to pay). A plan that must cost more than the willingness
 *  to pay (serving a subscriber alone costs more) finds no subscribers — the consumer analogue of the sector cost gate. */
export function paidShareTarget(cover: number, price: number, going: number = CONSUMER_MKT.wtpMonth): number {
  const P = CONSUMER_MKT.paid;
  if (!(price > 0) || price > CONSUMER_MKT.wtpMonth * (1 + 1e-9)) return 0;
  const q = P.p0 + P.p1 * Math.max(0, Math.min(1, cover));
  return Math.min(P.max, q * Math.pow((going > 0 ? going : price) / price, P.elasticity));
}
/** Target weekly reach of AI chat in a region (share of online adults, A2b) at the best accessible model's coverage of
 *  consumer chat. */
export function reachTarget(r: RegionId, bestCover: number): number {
  const R = CONSUMER_MKT.reach;
  return (r === 'US' ? 1 : R.row) * R.max * (R.base + (1 - R.base) * Math.max(0, Math.min(1, bestCover)));
}
