// Work types: a model's fit, horizon, coverage and assist; AI labour; effective labour; research taste; the work-type
// milestones; the research-speed readout (model v3 V3: design/MODEL-V3.md §6, §8; design/archive/V3-BUILD.md V3.2–V3.5 and "V3
// notes"). Owner: WS1. Data: src/data/v2/workTypes.ts.
//
//   fit        F_w = Σ_d ω_w,d · G_d (OOM; G_d the version's domain effective compute, design offsets included)
//   reference  best human F*_w = G_SC + Δ_bm·Σ ω·δ_d(sd_SC); median expert F*_w − Δ_bm (per preset: TimelineWorld.v3)
//   horizon    h50 = 203 min × 4.2^(G_h − G_V0) × h80Mult (G_h: CODE for software, AGENCY otherwise); p(H) = 1/(1 + (H/h50)^β)
//   coverage   a_w = σ((F_w − θ_w)/s) × p(H_w), θ_w = F*_w − s·ln(top/(1 − top)) + κ_v·(0.9 − v_w); s, top = COVER or the world's covS, covTop (R3.3)
//   assist     win rate w = Φ((F_w − F^med)/S_WIN); human speed-up 1/(M + R + (1 − w)) when > 1 (GDPval)
//   AI labour  FTE = compute × CHIP_HOURS_PER_YEAR ÷ (H100e-hours per work-hour) ÷ 2000 h; H100e-hours per work-hour = 2·N_active ×
//              (200k uncached input ÷ 0.35 + 40k output ÷ 0.07) ÷ 1e15 ÷ 3600 (physical: FLOP per token, utilisation)
//   labour     optimal human/AI task split (production/ces.ts optimalLabour; LABOUR-ROUND §1). h = H·assist: AI scarce
//              (AI ≤ a·(h + AI)): L = h + AI; else AI takes every covered task: L = [(1 − a)^(1−ρc)·h^ρc + a^(1−ρc)·AI^ρc]^(1/ρc)
//              (AI Futures coding CES); m_w = L_w / H multiplies every allocation of the role's teams (agents add capacity
//              to the same allocations, MODEL-V3 §5.6). λ is applied by the caller to the total, not inside the split
//   taste      sd_AI = 3.09·(F_IDEAS − F^med_IDEAS)/Δ_bm; a team's taste E[max(T_team, F_AI)] on the AIFM distribution
//   safety     SAF_EXP / SAF_IDEAS on the safety package through the same functions; Trusted to AI t is the share of
//              the work handed to AI (handedLabour: A = t·a; t = 1 is the capabilities case exactly; model v3 E2)
// Nothing here reads pm, the level bridge, the knot tables or a reference path.
import { LOCKDOWN_SLOWDOWN, controlComputeShare, labControlSetting, lockdownOn } from '../safety/safeguards';
import {
  ASSIST, CHIP_HOURS_PER_YEAR, COGNITIVE_WORK, COPY_TOKENS_PER_S, COVER, FTE_HOURS_PER_YEAR, H80_OVER_H50, HORIZON_BETA,
  MILESTONE_COVER, PEAK_FLOPS, refDelta, SPEED_CAP, S_WIN, TASTE_LIMIT_MEDIAN, INTERNAL_TOKENS_PER_WORK_HOUR, TOP_SD,
  U_DECODE, U_PREFILL, WORK_TYPES, type WorkTypeDef, type WorkTypeId,
} from '../../../data/v2/workTypes';
import { AGENT_WORK } from '../../../data/v2/serving';
import { AG17_HARNESS, P27_AAR } from '../../../data/v2/safetyIdeas';
import { LINE_MULT_MAX, SERIOUS_CAP } from '../../../data/v2/agendas';
import { TEAM_SIZE } from '../../../data/v2/teams';
import { PROJECT_BY_ID, isLineNode } from '../../../data/v2/tree';
import { teamCapacity } from './capacity';
import { optimalLabour, Phi, tasteSigma } from '../production/ces';
import { h50Of, h50Ratio, versionDomainG } from '../models/capability';
import { domainRefShift, gOfLevel } from '../core/capScale';
import { measuredDomainOf } from '../models/labs';
import { believedProd } from '../production/believed';
import { adopted } from '../models/paradigms';
import { REF_RL_PROFILE } from '../models/effective';
import { decimalYear } from '../core/time';
import { internalFx, tokEff } from '../worldfx/serving';
import { decodeUtilNow } from '../models/stacks';
import { agentSplitShare, agentVersion, monitorBudget, monitorVersion } from './agents';
import { useControl } from '../safety/oversight';
import type { DomainId, GameStateV2, ModelVersion, ProdParams, TimelineWorld, VersionBuild } from '../types';

const LIVE = (v: ModelVersion) => v.status !== 'retired' && v.status !== 'rolledBack';
const sig = (x: number) => 1 / (1 + Math.exp(-x));

// ───────────────────────────── fit and reference points ─────────────────────────────

/** A version's effective compute in domain d for work (OOM): its domain G (MODEL-V3 §2.3; design offsets included, in
 *  OOM since RD-U01; RD-E01a deleted P19's RSCH gain). A version without a build (an imported open model, a rival's
 *  model) reads its general G. The displayed domain level is λ of this same G (models/capability.ts versionDomainG,
 *  domainsOf). */
export const domainG = (_s: GameStateV2, v: Pick<ModelVersion, 'G' | 'build'>, d: DomainId): number => versionDomainG(v, d);

/** Fit F_w of a version in work type w (OOM of effective compute). */
export function fitOf(s: GameStateV2, v: Pick<ModelVersion, 'G' | 'build'>, wt: WorkTypeId): number {
  let f = 0;
  // P4: for-in over the weights (Object.entries' order, read live: harnesses swap WORK_TYPES entries) without the array.
  const ws = WORK_TYPES[wt].w as Record<DomainId, number>;
  for (const d in ws) f += ws[d as DomainId] * domainG(s, v, d as DomainId);
  return f;
}

/** Human reference points of a work type in world w: the best human in the world and the median expert (OOM). */
const deltaMemo = new WeakMap<TimelineWorld['v3'], Record<DomainId, number>>();
export function refPoints(w: TimelineWorld, wt: WorkTypeId): { best: number; med: number } {
  let rd = deltaMemo.get(w.v3);
  if (!rd) deltaMemo.set(w.v3, (rd = refDelta(w.v3.sdSC)));
  let delta = 0;
  const ws = WORK_TYPES[wt].w as Record<DomainId, number>;
  for (const d in ws) delta += ws[d as DomainId] * rd[d as DomainId]; // P4: as fitOf
  const best = w.v3.gSC + w.v3.dBM * delta;
  return { best, med: best - w.v3.dBM };
}

// ───────────────────────────── horizon, coverage, assist ─────────────────────────────

/** 50% time horizon (minutes) of a version in a work type: METR's 203 min for V0 × 4.2 per OOM of the horizon domain's
 *  effective compute over V0's, × the version's horizon multiplier (long-horizon RL, P07, P12). */
export const h50Min = (s: GameStateV2, v: Pick<ModelVersion, 'G' | 'build'>, wt: WorkTypeId = 'EXP') => h50Of(s.hidden.timeline, v, WORK_TYPES[wt].horizon);
/** METR success probability on a task of `hours` given h50 (minutes): 1/(1 + (t/h50)^β). */
export const pSuccess = (hours: number, h50: number) => 1 / (1 + Math.pow((hours * 60) / Math.max(1e-9, h50), HORIZON_BETA));

/** Coverage threshold θ_w (OOM). */
export const thetaOf = (w: TimelineWorld, wt: WorkTypeId) => {
  const top = w.v3.covTop ?? COVER.top;
  return refPoints(w, wt).best - (w.v3.covS ?? COVER.s) * Math.log(top / (1 - top)) + COVER.kappaV * (0.9 - WORK_TYPES[wt].v);
};
/** Coverage a_w from fit and horizon: the share of the work AI can do on its own. */
export const coverage = (w: TimelineWorld, wt: WorkTypeId, fit: number, h50: number) =>
  sig((fit - thetaOf(w, wt)) / (w.v3.covS ?? COVER.s)) * pSuccess(WORK_TYPES[wt].H, h50);
/** Win rate against a median expert (GDPval). */
export const winRate = (w: TimelineWorld, wt: WorkTypeId, fit: number) => Phi((fit - refPoints(w, wt).med) / S_WIN);
/** Assist: speed-up of the human-done share, H/(M + R + (1 − w)·H) when it helps (w ≳ 0.3), else 1. */
export const assistOf = (win: number) => Math.max(1, 1 / (ASSIST.model + ASSIST.review + (1 - win)));

/** A work fit moved by dG OOM at the same horizon (a per-line effect on top of the package's fit, model v3 E14 F44). */
export function shiftFit(w: TimelineWorld, wt: WorkTypeId, f: WorkFit, dG: number): WorkFit {
  if (!dG) return f;
  const fit = f.fit + dG;
  const win = winRate(w, wt, fit);
  return { ...f, fit, win, a: coverage(w, wt, fit, f.h50), assist: assistOf(win) };
}

/** Fit, horizon and coverage of a version in a work type. */
export interface WorkFit { fit: number; best: number; med: number; h50: number; a: number; win: number; assist: number }
/** Fit with the typed feature effects of a deployment (V4.3: scaffolds add ΔG, horizon extenders × h50); milestones read
 *  the model alone. */
export function workFit(s: GameStateV2, v: Pick<ModelVersion, 'G' | 'build'>, wt: WorkTypeId, fx?: { dG: number; hMult: number }): WorkFit {
  return workFitW(s.hidden.timeline, v, wt, fx);
}
/** workFit in world `w` (the same expressions; the state is read only for its world). RD-X03: a rival's aggregate
 *  research reads its model's work fit through this, on the model's reference-profile build (actors/rivalModel.ts). */
export function workFitW(w: TimelineWorld, v: Pick<ModelVersion, 'G' | 'build'>, wt: WorkTypeId, fx?: { dG: number; hMult: number }): WorkFit {
  let f0 = 0;
  const ws = WORK_TYPES[wt].w as Record<DomainId, number>;
  for (const d in ws) f0 += ws[d as DomainId] * versionDomainG(v, d as DomainId); // as fitOf (domainG)
  const fit = f0 + (fx?.dG ?? 0);
  const r = refPoints(w, wt);
  const h50 = h50Of(w, v, WORK_TYPES[wt].horizon) * (fx?.hMult ?? 1);
  const win = winRate(w, wt, fit);
  return { fit, best: r.best, med: r.med, h50, a: coverage(w, wt, fit, h50), win, assist: assistOf(win) };
}

/** AI research taste in human SDs above the median (AIFM): 3.09·(F_w − F^med_w)/Δ_bm, on research ideas (IDEAS) or
 *  safety research ideas (SAF_IDEAS: the same domains, so the same reference points). */
export const sdAIOf = (w: TimelineWorld, fitIdeas: number, wt: WorkTypeId = 'IDEAS') => (TOP_SD * (fitIdeas - refPoints(w, wt).med)) / w.v3.dBM;

// ───────────────────────────── AI labour (physical) ─────────────────────────────

/** Serving FLOP per token of a version (ModelVersion.fpt, set when it is made): 2·N_active × the shape's token
 *  multiplier × the serving stack and design at creation (MODEL-V3 §7.3). */
export const flopPerToken = (_s: GameStateV2, v: Pick<ModelVersion, 'fpt'>): number => v.fpt;
/** Model v3 D10: the FLOP per token on the internal agentic profile that costs the same H100e-hours per work-hour as
 *  `fpt` does at reasoning-token multiplier τ (output tokens) and decode utilisation `ud` (exact for this one profile:
 *  the internal agents' readers keep their fpt signatures). */
export const agentFptEq = (fpt: number, tau = 1, ud = U_DECODE) =>
  (fpt * (INTERNAL_TOKENS_PER_WORK_HOUR.input / U_PREFILL + (INTERNAL_TOKENS_PER_WORK_HOUR.output * tau) / ud)) /
  (INTERNAL_TOKENS_PER_WORK_HOUR.input / U_PREFILL + INTERNAL_TOKENS_PER_WORK_HOUR.output / U_DECODE);
/** The player's internal agents on version v: its FLOP per token, its reasoning tokens (tokEff) and the lab's decode
 *  utilisation (its serving stack), as an equivalent FLOP per token. */
export const agentFpt = (s: GameStateV2, v: Parameters<typeof flopPerToken>[1] & Parameters<typeof tokEff>[0]) =>
  agentFptEq(flopPerToken(s, v), tokEff(v), decodeUtilNow(s));
/** The one FLOP-per-token chain: H100e-hours to serve `input` uncached input tokens (at prefill utilisation) and `output`
 *  output tokens (at decode utilisation `ud`) on a model of `fpt` FLOP per token, ÷ peak FLOP/s ÷ 3600. Every
 *  compute-hours figure (internal agents, the market's work-hours, a chat user's day) reads this. */
export const computeHours = (fpt: number, input: number, output: number, ud = U_DECODE) => (fpt * (input / U_PREFILL + output / ud)) / PEAK_FLOPS / 3600;
/** H100e compute-hours per work-hour of the lab's INTERNAL agents (a labour-equivalent hour), on their token table
 *  INTERNAL_TOKENS_PER_WORK_HOUR: FLOP per token × (uncached input at prefill utilisation + output × the model's
 *  reasoning-token factor `tau` at decode utilisation `ud`) ÷ peak ÷ 3600. Read by the internal agents (AI FTE per H100e)
 *  and the Models card's cost per hour of work. The market's work-hours read worldfx/serving.ts workComputeHours. */
export const computeHoursPerWorkHour = (fpt: number, tau = 1, ud = U_DECODE) =>
  computeHours(fpt, INTERNAL_TOKENS_PER_WORK_HOUR.input, INTERNAL_TOKENS_PER_WORK_HOUR.output * tau, ud);
/** λ: work-hours one person-hour of attention keeps running, 1 / (check-in ÷ h80 + review × (1 − a) + floor)
 *  (AGENT_WORK; review = ASSIST.review): the check-in per autonomous stretch (h80 = the 80% horizon), the review of the
 *  work the model cannot do alone (a its coverage of the work type), and a floor of direction per work-hour. A buyer pays
 *  wage ÷ λ of review on top of the price of each AI work-hour (worldfx/serving.ts buyerCostOf). */
export function lambdaOf(a: number, h50: number): number {
  const h80 = Math.max(1e-6, (h50 * H80_OVER_H50) / 60);
  return 1 / (AGENT_WORK.checkInH / h80 + ASSIST.review * (1 - Math.min(1, Math.max(0, a))) + AGENT_WORK.floorH);
}
/** AI FTE per H100e running a version (24/7 against a 2,000-hour human year). */
export const fteOfFpt = (fpt: number) => CHIP_HOURS_PER_YEAR / computeHoursPerWorkHour(fpt) / FTE_HOURS_PER_YEAR;
/** Serial speed of a copy vs a human (its decode tokens/s over the output a human work-hour needs), capped. */
export const speedOfCopy = () => Math.min(SPEED_CAP, (COPY_TOKENS_PER_S * 3600) / INTERNAL_TOKENS_PER_WORK_HOUR.output);
/** Copies running on `h100e` of a version: work-hours per hour ÷ serial speed. */
export const copiesOf = (h100e: number, fpt: number) => h100e / computeHoursPerWorkHour(fpt) / speedOfCopy();
/** The R11 TCO path's $ per H100e-hour: $14k per H100e-year at mid-2025, falling 20% a year (smooth). */
export const tcoDollarsPerH100eHour = (s: GameStateV2) => (14e3 * Math.pow(0.8, decimalYear(s) - 2025.5)) / CHIP_HOURS_PER_YEAR;
/** $ per H100e-hour today (market rental, else the R11 TCO path's hourly equivalent). */
export function dollarsPerH100eHour(s: GameStateV2): number {
  const r = s.market.rental;
  return r > 0 ? r : tcoDollarsPerH100eHour(s);
}
/** AI cost per work-hour of a version ($) and the lab's engineers' ($: the lab's engineering pay, p.pay.eng, over 2,000 hours). */
export function costPerWorkHour(s: GameStateV2, fpt: number): { ai: number; human: number } {
  return { ai: computeHoursPerWorkHour(fpt) * dollarsPerH100eHour(s), human: (s.player.pay.eng * 1e6) / FTE_HOURS_PER_YEAR };
}

// ───────────────────────────── effective labour ─────────────────────────────

/** The optimal human/AI task split of H human team-equivalents (with the assist speed-up on them) and AI team-equivalents
 *  at coverage a (production/ces.ts optimalLabour; LABOUR-ROUND.md §1): L, AI's share of the tasks, and the humans' share
 *  of the margin wH (h ÷ L when AI and humans share the covered tasks, since ∂L/∂h = 1; the CES weight when AI takes every
 *  covered task). ρc from the preset; λ is not applied here (callers apply it once to the total). */
export function labourSplit(P: Pick<ProdParams, 'rc'>, a: number, H: number, AI: number, assist = 1): { L: number; wH: number; aiTaskShare: number; regime: 'shared' | 'boundary' } {
  const h = Math.max(1e-12, H * assist);
  if (a <= 1e-9) return { L: h, wH: 1, aiTaskShare: 0, regime: 'shared' };
  const r = optimalLabour(P.rc, a, h, Math.max(0, AI));
  const wH = r.regime === 'shared' ? h / r.L : (Math.pow(1 - a, 1 - P.rc) * Math.pow(h, P.rc)) / Math.pow(r.L, P.rc);
  return { ...r, wH };
}

/** Effective labour L_w (team-equivalents) of H human team-equivalents and AI team-equivalents at coverage a, with the
 *  assist speed-up on the human share: the optimal task split (labourSplit; ρc from the preset). */
export function effLabour(P: Pick<ProdParams, 'rc'>, a: number, H: number, AI: number, assist = 1): number {
  return labourSplit(P, a, H, AI, assist).L;
}

// ───────────────────────────── taste ─────────────────────────────

/** AI's share of a slot's ideas (RD-E02, DD-13 "one ideas channel"): the share of the effective labour L above what the
 *  humans (with their assist) make alone, s = max(0, 1 − H·assist ÷ L). 0 with no AI labour (L ≤ H·assist), rising with
 *  AI FTE and saturating, for fixed coverage A, at 1 − (1 − A)^((1 − ρc)/(−ρc)) (→ 1 as A → 1). Not the CES margin share
 *  1 − wH: with ρc < 0 (complements) that is ~1 at near-zero AI (AI the bottleneck) and falls to 0 as AI grows. */
export function aiIdeasShare(H: number, assist: number, L: number): number {
  const hh = H * assist;
  return L > 1e-12 && L > hh ? Math.min(1, 1 - hh / L) : 0;
}

/** The taste limit of a world (AIFM `taste_limit`, V3_CAL.tasteLimit): a taste is bounded by A = m2b^(1 + limit). A save
 *  from before the parameter has none and reads the AIFM median. */
export const tasteLimitOf = (w: Pick<TimelineWorld, 'v3'>): number => (Number.isFinite(w.v3.tasteLimit) ? w.v3.tasteLimit : TASTE_LIMIT_MEDIAN);

/** AI research taste under the AIFM ceiling [R: AIFM taste_distribution.py:94 (A = m2b^(1 + limit)), :122-136 (the form at
 *  `taste_limit_smoothing` 0.5, its default, config.py:344): T(x) = exp(ln A · (1 − exp(−x / ln A))), a smooth saturation of
 *  the log taste x that follows the lognormal for x ≪ ln A and approaches A from below, never above]. x is the game's log
 *  taste of the AI at `sdAI` SDs, ln F = −σ²/2 + sdAI·σ (lognormal of mean 1; the AIFM's x = μ + sd·σ with μ ≈ −σ²/2).
 *  Returns the SD whose lognormal taste is the saturated one, so aiTaste reads it as a lognormal. The
 *  humans stay lognormal: the AIFM re-fits μ and σ so top ÷ median = m2b whatever A is, and a human's log taste (≤ ~1.2)
 *  is far below ln A (≈ 9.4 at the median limit). */
export function ceilingSD(sdAI: number, m2b: number, limit: number): number {
  const s = tasteSigma(m2b);
  const lnA = (1 + limit) * Math.log(m2b);
  const x = -0.5 * s * s + sdAI * s;
  const xs = lnA * (1 - Math.exp(-x / lnA));
  return (xs + 0.5 * s * s) / s;
}

/** A team's human taste (research input per idea vs a Strong team without AI): z SDs above the lab's average on the AIFM
 *  lognormal (mean 1, 99.9th pct = m2b × median), × the lab's human taste mean `human` (humanTasteMean). */
export const humanTaste = (z: number, m2b: number, human: number): number => Math.exp(tasteSigma(m2b) * z) * human;

/** The AI's taste: the lognormal mean at the AI's SD under the world's ceiling (ceilingSD), exp(−σ²/2 + sd·σ). */
export function aiTaste(sdAIRaw: number, m2b: number, limit: number): number {
  const s = tasteSigma(m2b);
  return Math.exp(-0.5 * s * s + ceilingSD(sdAIRaw, m2b, limit) * s);
}

/** Taste of a team (research input per idea vs a Strong team without AI), the mean of the mixture of where its ideas
 *  come from (fix B; DD-13): T = (1 − s)·T_human + s·T_AI. T_human = the team's human taste (humanTaste), T_AI = the AI's
 *  taste at sd_AI under the world's taste limit `limit` (aiTaste), s = the AI share of the ideas labour (aiIdeasShare).
 *  Taste sets how good the ideas are, not how many; early AI, with a low taste, adds mostly mediocre ideas. */
export function teamTaste(z: number, sdAIRaw: number, sAI: number, m2b: number, human: number, limit: number): number {
  const Th = humanTaste(z, m2b, human);
  if (sAI <= 0) return Th;
  return (1 - sAI) * Th + sAI * aiTaste(sdAIRaw, m2b, limit);
}
/** The lab's human research taste T_h (LABOUR-ROUND §6.2; the AIFM's aggregate is the mean over the company's researchers,
 *  taste_distribution.py:583): T_h = (S × b + Σ T_star) ÷ (S + n_star). S = the capabilities scientist heads, b = the teams'
 *  base taste s.labour.teamTaste, the sum runs over the stars the lab employs; a star adds no labour, only a taste to the
 *  mean. Translation rule (BAL-TASKS): the AIFM's company mean taste of 1 already includes its own top researchers, so b is
 *  set once at the start so that T_h(start) = 1 exactly (init.ts initialLabour: b = (S0 + n0 − Σ T_star,0) ÷ S0, fixed for
 *  the game). Hiring a star then lifts T_h above 1 and losing one lowers it, a star's marginal effect about
 *  (T_star − T_h) ÷ (S + n). It is the `human` factor of humanTaste / teamTaste (capability research only; unlock and
 *  safety projects do not read it). */
export function humanTasteMean(s: GameStateV2): number {
  let S = 0;
  for (const t of s.player.teams) if (t.role === 'sci' && t.dept === 'cap') S += t.heads;
  let sum = 0, n = 0;
  for (const x of s.labour.stars) if (x.employer === 'player') { sum += x.taste; n++; }
  return S + n > 0 ? (S * s.labour.teamTaste + sum) / (S + n) : 1;
}

// ───────────────────────────── the lab's work context (one day) ─────────────────────────────

/** Capabilities work types (workContext) and the safety ones (safetyLabour, model v3 E2). */
export type LabourSlot = 'SWE' | 'EXP' | 'IDEAS' | 'SAF_EXP' | 'SAF_IDEAS';
export interface LabourOf {
  wt: WorkTypeId;
  versionId?: string;
  fit: WorkFit;
  /** Share of the work handed to AI (1 on capabilities work; the Trusted-to-AI policy on safety work) and the share AI
   *  does on its own, A = t × coverage. */
  t: number;
  A: number;
  /** Human team-equivalents in the role (heads ÷ team size) and AI team-equivalents (FTE ÷ team size). */
  H: number;
  AI: number;
  aiFte: number;
  h100e: number;
  copies: number;
  /** Effective labour (team-eq) and its multiplier over the humans (applies to every allocation of the role). */
  L: number;
  m: number;
  /** Humans' share of the labour margin (the CES weight of the human input). */
  wH: number;
  /** AI's share of the slot's output (aiIdeasShare; on the ideas slots the weight of AI taste, DD-13). */
  sAI: number;
}
export type CapSlot = 'SWE' | 'EXP' | 'IDEAS';
export interface WorkContext {
  day: number;
  slots: Record<CapSlot, LabourOf>;
  /** AI research taste (SDs) of the frontier-research model and AI's share of the ideas (slots.IDEAS.sAI, DD-13). */
  sdAI: number;
  sAI: number;
}

/** Agent compute (H100e) of a use and the control tax under the AG07 control layer (model v3 E6, Greenblatt et al. 2023:
 *  the usefulness of trusted monitoring with deferral, 93–97% by the gap to the use's trusted monitor). RD-E01b: no
 *  flat paradigm multipliers; P05 orchestration is a typed scaffold (internalFx), P20 is deleted. */
function useLabour(s: GameStateV2, slot: LabourSlot): { v?: ModelVersion; h100e: number; mult: number } {
  const p = s.player;
  const off = (s.player.safety.agentsOffUntil ?? -1) > s.time.day;
  const use = slot === 'SWE' ? 'eng' : slot === 'EXP' ? 'capRoutine' : slot === 'IDEAS' ? 'capFrontier' : 'safety'; // SAF_*: the safety package
  const v = agentVersion(s, use);
  let h100e = 0;
  if (!off) {
    h100e = p.computeOnline * agentSplitShare(s, use);
    // SR-13b: the control protocol's trusted-model compute the monitors' line cannot pay runs on the agents' own.
    const b = monitorBudget(s);
    if (b.controlShort > 1e-12 && b.control > 0) h100e *= 1 - (b.controlShort / b.control) * controlComputeShare(labControlSetting(s));
  }
  let mult = useControl(s, v, monitorVersion(s, use), !!p.agents[use].control, false).usefulness;
  // SR-13: the comms-lockdown safeguard's Slowdown on internal work.
  if (lockdownOn(s)) mult *= 1 - LOCKDOWN_SLOWDOWN;
  return { v, h100e, mult };
}

/** RD-A07: the research modifiers as the physical thing each stands for; one helper read by both departments
 *  (capability: models/research.ts, safety: safety/lineProjects.ts, the lab readout: production/production.ts).
 *  - frontierExp: the share of its experiment FLOP a frontier project may use. A frontier pause (flags.paused) = 0 while it
 *    lasts (HOLD: a Safety framework training hold does not: it stops frontier training runs only, models/runs.ts): frontier projects are the capability department's ('cap'), whose tests
 *    run on the frontier experiment pool and scale toward the frontier run. Ideation (science teams) goes on; safety
 *    research-line projects (agenda-sized compute, far below frontier scale) keep their FLOP.
 *  - speed: the [D] multipliers with no physical counterpart modelled, on both departments' science and experiment
 *    rates. Siloing −5% per level [D: compartmentalisation friction; who cannot share experiments is not modelled];
 *    a custom-ASIC migration −15% [D: toolchain and kernel porting churn; the port itself is not modelled]; the world's
 *    research pace (R2.3, V3Cal.pace, fitted to the AIFM software rate per timeline). */
export interface ResearchMods { speed: number; frontierExp: number }
export function researchMods(s: GameStateV2): ResearchMods {
  const p = s.player;
  const day = s.time.day;
  let mods = 1 - 0.05 * p.security.siloing;
  // R2.3: the world's research pace (V3Cal.pace; 1 = the pre-R2.3 game): the software OOM per year the same research input buys.
  const pace = s.hidden.timeline.v3.pace ?? 1;
  if (pace !== 1) mods *= pace;
  if ((p.finance.ws3.asicMigrationUntil ?? -1) > day) mods *= 0.85;
  const frontierExp = s.flags.paused ? 0 : 1;
  return { speed: mods, frontierExp };
}
/** Experiment FLOP a project of department `dept` may use out of `flop` (RD-A07: a frontier pause stops the
 *  capability department's). */
export const expFlopAllowed = (s: GameStateV2, dept: 'cap' | 'saf', flop: number) => (dept === 'cap' ? flop * researchMods(s).frontierExp : flop);

/** Human team-equivalents of a role in the lab. */
export function humansOf(s: GameStateV2, slot: LabourSlot): number {
  let h = 0;
  for (const t of s.player.teams) {
    if (slot === 'SWE' && t.role === 'eng') h += (t.heads / WORK_TYPES.SWE.heads);
    else if (slot === 'EXP' && t.role === 're' && t.dept === 'cap') h += (t.heads / WORK_TYPES.EXP.heads);
    else if (slot === 'IDEAS' && t.role === 'sci' && t.dept === 'cap') h += (t.heads / WORK_TYPES.IDEAS.heads);
    else if (slot === 'SAF_EXP' && t.role === 're' && t.dept === 'saf') h += (t.heads / WORK_TYPES.SAF_EXP.heads);
    // Safety scientists on research-line projects (the work the safety agents can be handed).
    else if (slot === 'SAF_IDEAS' && t.role === 'sci' && t.projectId && onLine(t.projectId)) h += (t.heads / WORK_TYPES.SAF_IDEAS.heads);
  }
  return h;
}
const onLine = (id: string) => { const n = PROJECT_BY_ID[id]; return !!n && isLineNode(n); };

/** Labour in one capabilities role with explicit agent compute (what-ifs scale it). */
export function labourOf(s: GameStateV2, slot: CapSlot, scale: { h?: number; k?: number } = {}): LabourOf {
  const wt: WorkTypeId = slot;
  const u = useLabour(s, slot);
  const def: WorkTypeDef = WORK_TYPES[wt];
  // V4.3: the lab's built scaffolds and horizon extenders apply to its internal agents (scaffold tokens cost FTE).
  const ifx = internalFx(s, wt);
  const fit = u.v ? workFit(s, u.v, wt, ifx) : { fit: -Infinity, best: 0, med: 0, h50: 0, a: 0, win: 0, assist: 1 };
  const fpt = u.v ? agentFpt(s, u.v) : 1;
  const h100e = u.h100e * (scale.k ?? 1);
  const aiFte = u.v ? (h100e * fteOfFpt(fpt) * u.mult) / ifx.tok : 0;
  const H = humansOf(s, slot) * (scale.h ?? 1);
  const AI = aiFte / def.heads;
  const P = s.hidden.timeline.prod;
  const { L, wH } = labourSplit(P, fit.a, H, AI, fit.assist);
  return { wt, ...(u.v ? { versionId: u.v.id } : {}), fit, t: 1, A: fit.a, H, AI, aiFte, h100e, copies: u.v ? copiesOf(h100e, fpt) : 0, L, m: H > 1e-12 ? L / H : 0, wH, sAI: aiFte > 0 ? aiIdeasShare(H, fit.assist, L) : 0 };
}

/** Effective labour when only a share t of the work is handed to AI (model v3 E2: the Trusted-to-AI policy on safety
 *  work). Of the handed work AI does the share it covers on its own (a) and the humans the rest with the assist; the
 *  work not handed is done by humans unassisted. So the AI share is A = t·a and the human share's speed-up is the
 *  time-weighted (Amdahl) mean: (1 − A) ÷ ((1 − t) + t·(1 − a)/assist). At t = 1 this is effLabour exactly (the
 *  capabilities slots' function); at t = 0 the humans alone. Returns L, m = L/H and the humans' share of the margin wH. */
export function handedLabour(P: Pick<ProdParams, 'rc'>, a: number, t: number, H: number, AI: number, assist: number): { L: number; m: number; wH: number; A: number; assist: number; aiTaskShare: number; regime: 'shared' | 'boundary' } {
  const tt = Math.max(0, Math.min(1, t));
  if (tt <= 0 || H <= 1e-12) return { L: H, m: 1, wH: 1, A: 0, assist: 1, aiTaskShare: 0, regime: 'shared' };
  const A = tt * Math.max(0, Math.min(1, a));
  const as = tt >= 1 ? assist : A >= 1 - 1e-12 ? assist : (1 - A) / (1 - tt + (tt * (1 - Math.min(1, a))) / assist);
  const { L, wH, aiTaskShare, regime } = labourSplit(P, A, H, AI, as);
  return { L, m: L / H, wH, A, assist: as, aiTaskShare, regime };
}

/** UB-2: a labour slot as the lab measures and believes it: the work fit read from the AI staff model's MEASURED skills
 *  (measuredDomainOf: its benchmark fits, or a measured relative's while it is in evaluation) in place of its true
 *  effective compute, with the same owned-tool effects (the slot's fit minus the model's own, a fact of the tools the lab
 *  built); coverage, win rate and assist from that fit on the public reference points; work done from the BELIEVED
 *  production parameters (production/believed.ts). Humans, AI team-equivalents, copies and compute are facts. */
export interface MeasuredLabour { fit: WorkFit; L: number; m: number; wH: number; A: number; measured: boolean; aiTaskShare: number; regime: 'shared' | 'boundary' }
export function measuredLabour(s: GameStateV2, sl: LabourOf): MeasuredLabour {
  const v = sl.versionId ? s.player.models.versions.find((x) => x.id === sl.versionId) : undefined;
  if (!v) return { fit: sl.fit, L: sl.H, m: sl.H > 1e-12 ? 1 : 0, wH: 1, A: 0, measured: false, aiTaskShare: 0, regime: 'shared' }; // no model: no fit to read
  const w = s.hidden.timeline; // public reference points (G_SC, Δ_bm, level knots) only
  const gMeas = (d: DomainId) => gOfLevel(w, measuredDomainOf(s, v, d)) + domainRefShift(w, d);
  const ws = WORK_TYPES[sl.wt].w as Record<DomainId, number>;
  let fit = sl.fit.fit;
  for (const d in ws) fit += ws[d as DomainId] * (gMeas(d as DomainId) - versionDomainG(v, d as DomainId));
  const hd = WORK_TYPES[sl.wt].horizon;
  const h50 = sl.fit.h50 * h50Ratio(w, gMeas(hd), versionDomainG(v, hd));
  const win = winRate(w, sl.wt, fit);
  const f: WorkFit = { fit, best: sl.fit.best, med: sl.fit.med, h50, a: coverage(w, sl.wt, fit, h50), win, assist: assistOf(win) };
  const r = handedLabour(believedProd(s).mid, f.a, sl.t, sl.H, sl.AI, f.assist);
  return { fit: f, L: r.L, m: r.m, wH: r.wH, A: r.A, measured: v.evals.measuredL !== undefined, aiTaskShare: r.aiTaskShare, regime: r.regime };
}

/** LABOUR-ROUND.md §2.1: the margins of one labour job, on the BELIEVED labour (measuredLabour: the same inputs as Best
 *  moves, never the true hidden fit). The two steps are definitions, not tuned numbers: +10% AI compute (the AI
 *  team-equivalents scale with the agents' compute, as labourOf's scale.k) and +1 team (one real team of the job's role,
 *  TEAM_SIZE: H counts heads ÷ the job's reference unit WORK_TYPES[wt].heads, so one team is TEAM_SIZE ÷ that unit of H:
 *  100 engineers / 50 research engineers / 20 scientists, the same sizes in safety; L15). */
export const MARGIN_COMPUTE = 1.1;
export const marginTeamH = (slot: LabourSlot) => TEAM_SIZE[WORK_TYPES[slot].who as 'eng' | 're' | 'sci'] / WORK_TYPES[slot].heads;
export interface LabourMargins {
  /** What AI can do alone on this job: its coverage a (safety: t × a). */
  canDo: number;
  /** What it does now: min(A, ai ÷ (h + ai)), the AI share of the tasks in the optimal split. */
  doingNow: number;
  /** 'ai': AI staff are the bottleneck (AI and humans share the covered tasks); 'people': AI takes every task it can and
   *  the humans are the bottleneck. */
  bottleneck: 'ai' | 'people';
  /** Work done gained by +10% AI compute and by +1 team, as L(new) ÷ L − 1 (0 when the job has no humans, L = 0). */
  plusCompute: number;
  plusTeam: number;
}
export function labourMargins(s: GameStateV2, slot: LabourSlot): LabourMargins {
  const sl = slot === 'SAF_EXP' ? safetyLabour(s).exp : slot === 'SAF_IDEAS' ? safetyLabour(s).ideas : workContext(s).slots[slot];
  const ml = measuredLabour(s, sl);
  const rel = (x: LabourOf) => (ml.L > 1e-12 ? measuredLabour(s, x).L / ml.L - 1 : 0);
  return {
    canDo: ml.A,
    doingNow: Math.min(ml.A, ml.aiTaskShare),
    bottleneck: ml.regime === 'shared' ? 'ai' : 'people',
    plusCompute: rel({ ...sl, AI: sl.AI * MARGIN_COMPUTE }),
    plusTeam: rel({ ...sl, H: sl.H + marginTeamH(slot) }),
  };
}

/** UB-2: the AI taste inputs as the lab believes them: AI research taste (SDs above the median scientist) from the
 *  frontier-research AI staff's MEASURED fit, AI's share of the ideas from the believed labour (measuredLabour), and the
 *  believed taste spread m2b. sAI 0 without AI staff on ideas. */
export function believedTasteInputs(s: GameStateV2): { sdAI: number; sAI: number; m2b: number; tl: number } {
  const sl = workContext(s).slots.IDEAS;
  const m2b = believedProd(s).mid.m2b;
  const tl = tasteLimitOf(s.hidden.timeline); // a world constant
  if (!(sl.aiFte > 0)) return { sdAI: -6, sAI: 0, m2b, tl };
  const ml = measuredLabour(s, sl);
  return { sdAI: sdAIOf(s.hidden.timeline, ml.fit.fit), sAI: aiIdeasShare(sl.H, ml.fit.assist, ml.L), m2b, tl }; // public reference points only
}

/** UB-2: AI share of the lab's own R&D labour as the lab measures it (incidents.ts aiRdShare's formula on measuredLabour's
 *  effective labour): readouts only (the believed act table's site). */
export function believedRdShare(s: GameStateV2): number {
  const w = workContext(s).slots;
  let H = 0;
  let L = 0;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) {
    H += w[k].H;
    L += Math.max(w[k].H, measuredLabour(s, w[k]).L);
  }
  return L > 1e-12 ? Math.max(0, Math.min(1, 1 - H / L)) : 0;
}

const ctxMemo = new WeakMap<GameStateV2, WorkContext>();
/** The lab's work context today (memoised per state object and day). */
export function workContext(s: GameStateV2): WorkContext {
  const hit = ctxMemo.get(s);
  if (hit && hit.day === s.time.day) return hit;
  const slots = { SWE: labourOf(s, 'SWE'), EXP: labourOf(s, 'EXP'), IDEAS: labourOf(s, 'IDEAS') };
  const fv = agentVersion(s, 'capFrontier');
  const sdAI = fv ? sdAIOf(s.hidden.timeline, fitOf(s, fv, 'IDEAS') + internalFx(s, 'IDEAS').dG) : -6;
  // RD-E02 (DD-13): AI taste weighs by AI's share of the ideas labour (0 with the agents off or no frontier compute).
  const out: WorkContext = { day: s.time.day, slots, sdAI, sAI: slots.IDEAS.sAI };
  ctxMemo.set(s, out);
  return out;
}
/** Drop the memoised context (call after the inputs change within a day). */
export const resetWorkContext = (s: GameStateV2) => ctxMemo.delete(s);

// ───────────────────────────── safety work (model v3 E2) ─────────────────────────────

/** AI labour on safety work: the safety package (its model, its compute on the safety pool) on the two safety work types
 *  through the same functions as capabilities work (MODEL-V3 §6.3, §11.7): coverage from the safety model's SAF_EXP /
 *  SAF_IDEAS fit and horizon, copies and FTE from its compute and FLOP per token, effective labour by the coding CES.
 *  The one difference is the player's policy: Trusted to AI t is the share of safety work handed to the agents
 *  (handedLabour; at t = 1 safety work gets exactly the capabilities multiplier at the same fit). No fleet (no model or
 *  no compute) = nothing handed. The package's compute is spread over the two work types in proportion to the work AI
 *  does in each (A × human team-equivalents) [D]. AI taste on safety ideas: sd_AI from the SAF_IDEAS fit, weighted by AI's
 *  share of the SAF_IDEAS labour (aiIdeasShare, DD-13; 0 at Trusted to AI 0). P27 adds its AAR scaffold's fit (+0.3 OOM on SAF_EXP and SAF_IDEAS) and AG17's science
 *  teams their harness (+0.3 OOM × √(capacity ÷ SERIOUS_CAP); model v3 E14), data/v2/safetyIdeas.ts. */
export interface SafetyLabour {
  /** Trusted to AI in effect (0 with no fleet). */
  t: number;
  versionId?: string;
  h100e: number;
  exp: LabourOf;
  ideas: LabourOf;
  sdAI: number;
  /** AI's share of the safety ideas (ideas.sAI): the weight of AI taste (DD-13). */
  sAI: number;
}
/** AG17's science capacity (standard science units, departments/capacity.ts teamCapacity) on its
 *  research-line projects. */
export function ag17Capacity(s: GameStateV2): number {
  let c = 0;
  for (const t of s.player.teams) {
    const n = t.role === 'sci' && t.projectId ? PROJECT_BY_ID[t.projectId] : undefined;
    if (n && n.agenda === 'AG17' && isLineNode(n)) c += teamCapacity(t, n.column);
  }
  return c;
}
/** AG17's harness on the safety package (OOM of SAF_EXP / SAF_IDEAS fit): fitOom × √(min(LINE_MULT_MAX, capacity ÷
 *  SERIOUS_CAP)) (model v3 E14; data/v2/safetyIdeas.ts AG17_HARNESS). */
export const ag17HarnessOom = (s: GameStateV2) => AG17_HARNESS.fitOom * Math.sqrt(Math.min(LINE_MULT_MAX, ag17Capacity(s) / SERIOUS_CAP));
const safMemo = new WeakMap<GameStateV2, { day: number; x: SafetyLabour }>();
/** Drop the memoised safety labour (the safety allocation's reset calls it: after actions and in the research system). */
export const resetSafetyLabour = (s: GameStateV2) => safMemo.delete(s);
export function safetyLabour(s: GameStateV2): SafetyLabour {
  const hit = safMemo.get(s);
  if (hit && hit.day === s.time.day) return hit.x;
  const u = useLabour(s, 'SAF_EXP');
  const P = s.hidden.timeline.prod;
  const run = !!u.v && u.h100e > 0;
  const t = run ? Math.max(0, Math.min(1, s.player.policies.trustedToAI ?? 0)) : 0;
  const none: WorkFit = { fit: -Infinity, best: 0, med: 0, h50: 0, a: 0, win: 0, assist: 1 };
  const wts = ['SAF_EXP', 'SAF_IDEAS'] as const;
  // P27 (automated alignment research at scale, model v3 E13): the AAR harness is a research scaffold on safety work.
  // AG17's science teams run the harness (model v3 E14): a scaffold whose fit grows with their capacity.
  const aar = (adopted(s, 'P27') ? P27_AAR.fitOom : 0) + ag17HarnessOom(s);
  const fx = wts.map((wt) => { const f = internalFx(s, wt); return aar ? { ...f, dG: f.dG + aar } : f; });
  const fits = wts.map((wt, i) => (u.v ? workFit(s, u.v, wt, fx[i]) : none));
  const H = wts.map((wt) => humansOf(s, wt));
  const w = wts.map((_, i) => t * fits[i].a * H[i]);
  const wSum = w[0] + w[1];
  const hSum = H[0] + H[1];
  const fpt = u.v ? agentFpt(s, u.v) : 1;
  const slot = (i: number): LabourOf => {
    const wt = wts[i];
    const share = wSum > 0 ? w[i] / wSum : hSum > 0 ? H[i] / hSum : 0.5;
    const h100e = u.h100e * share;
    const aiFte = u.v ? (h100e * fteOfFpt(fpt) * u.mult) / fx[i].tok : 0;
    const AI = aiFte / WORK_TYPES[wt].heads;
    const r = aiFte > 0 ? handedLabour(P, fits[i].a, t, H[i], AI, fits[i].assist) : handedLabour(P, 0, 0, H[i], 0, 1);
    return { wt, ...(u.v ? { versionId: u.v.id } : {}), fit: fits[i], t, A: r.A, H: H[i], AI, aiFte, h100e, copies: u.v ? copiesOf(h100e, fpt) : 0, L: r.L, m: r.m, wH: r.wH, sAI: aiFte > 0 && r.A > 0 ? aiIdeasShare(H[i], r.assist, r.L) : 0 };
  };
  const exp = slot(0);
  const ideas = slot(1);
  const sdAI = u.v ? sdAIOf(s.hidden.timeline, fits[1].fit, 'SAF_IDEAS') : -6;
  const x: SafetyLabour = { t, ...(u.v ? { versionId: u.v.id } : {}), h100e: u.h100e, exp, ideas, sdAI, sAI: ideas.sAI };
  safMemo.set(s, { day: s.time.day, x });
  return x;
}

// ───────────────────────────── milestones (V3.5; DD-09, RD-L04) ─────────────────────────────

/** THE milestone predicate (DD-09: one definition for every lab; the display level's knots are not thresholds). Which
 *  work-type milestones a model meets (index as MilestoneIdx: 0 Agent … 6 Superintelligence), from its fit and
 *  coverage against the best human and its AI cost per work-hour at serving FLOP per token `fpt`:
 *  Agent = SWE coverage ≥ 0.1; Reliable agent = SWE coverage ≥ 0.5; Research agent = EXP coverage ≥ 0.5;
 *  SC = SWE fit ≥ the best human with coverage ≥ 0.9 and AI cheaper than the lab's best engineers per work-hour;
 *  SAR = SC and EXP and IDEAS likewise; SIAR = SAR and IDEAS 2·Δ_bm past the best human; ASI = SIAR and every cognitive
 *  work type 2·Δ_bm past. The player's versions read it on their builds (versionMilestones), every other lab on a
 *  reference-profile build of its model (referenceProfileModel; models/capability.ts otherLabMilestones). */
export function milestonesOf(s: GameStateV2, v: Pick<ModelVersion, 'G' | 'build'>, fpt: number): boolean[] {
  const w = s.hidden.timeline;
  const f = (wt: WorkTypeId) => workFit(s, v, wt);
  const swe = f('SWE');
  const exp = f('EXP');
  const ideas = f('IDEAS');
  const cost = costPerWorkHour(s, fpt);
  const superhuman = (x: WorkFit) => x.fit >= x.best && x.a >= MILESTONE_COVER;
  const sc = superhuman(swe) && cost.ai < cost.human;
  const sar = sc && superhuman(exp) && superhuman(ideas);
  const siar = sar && ideas.fit >= ideas.best + 2 * w.v3.dBM;
  const asi = siar && COGNITIVE_WORK.every((wt) => { const x = f(wt); return x.fit >= x.best + 2 * w.v3.dBM; });
  return [swe.a >= 0.1, swe.a >= 0.5, exp.a >= 0.5, sc, sar, siar, asi];
}

/** Which work-type milestones a player version meets (the predicate on its own build and serving FLOP per token). */
export const versionMilestones = (s: GameStateV2, v: ModelVersion): boolean[] => milestonesOf(s, v, flopPerToken(s, v));

/** A model known only by its general G (a rival's or China's aggregate model) as a version for the milestone predicate
 *  (RD-L04): its G with the reference RL profile (every domain's RL gain = the reference run's, so each domain reads
 *  G_pre + 0 = G, gOfDomain), no data or design specialisation, horizon multiplier 1. RD-X03: a rival model made by
 *  its training carries its own reference-profile build (actors/rivalModel.ts rivalVersionBuild); this is the fallback
 *  for a model known by G alone. */
export function referenceProfileModel(G: number, flopPre = 0): Pick<ModelVersion, 'G' | 'build'> {
  const build: VersionBuild = {
    gPre: G, flopPre, rlFlop: 0, rlW: {}, eRL: 0, dgRL: 0, dgRLd: { ...REF_RL_PROFILE }, dg: 0, sD: {}, dgD: {}, h80Mult: 1, signals: {},
  };
  return { G, build };
}

/** Milestones the lab's live versions meet today (any version meeting it counts). */
export function labMilestones(s: GameStateV2): boolean[] {
  const out = [false, false, false, false, false, false, false];
  for (const v of s.player.models.versions) {
    if (!LIVE(v)) continue;
    const m = versionMilestones(s, v);
    for (let i = 0; i < 7; i++) out[i] ||= m[i];
  }
  return out;
}
