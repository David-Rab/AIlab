// Trait causal graph dynamics and misalignment index (V2-SPEC §3.5.4). Owner: WS2.
//
// One pure update `stepTraits(x, env)` serves every lab: the player's runs (applyRunToTraits), continual-learning
// streams and IDA cycles, and the world's reference lineage (npc/misalignment.ts). The pure rules (signals, edges, step,
// reference env) live in core/traitGraph.ts; this file builds the player's environment and applies runs to the state.
//   Δx_j = ω · D_j · (1 − x_j) · Σ_{e→j} w_e · a_e · mod_e  −  removal_j
// Nodes are visited in topological order S → L → A → B (data/v2/traits.ts TRAIT_ORDER).
import { LOCKDOWN_COLLUSION_MULT, lockdownOn } from '../core/safeguards';
import { EDGES } from '../../../data/v2/edges';
import { LOOK_DEPTH } from '../../../data/v2/agendas';
import { TRAIT_BY_ID, TRAIT_IDS, TRAIT_ORDER, TRAIT_START } from '../../../data/v2/traits';
import { REFERENCE_BASE, RL_BUDGET } from '../../../data/v2/runDesign';
import { againstOf, cotResist, type EffView, type FamilyMap, type MethodQ } from '../core/traitInputs';
import { suiteExploitMap, suiteFamilies } from '../models/suites';
import { bestPlayerVersion, CHINA_ID, internalVersion, PLAYER_ID } from '../models/labs';
import { drawData, playerDraw, startPortfolio, startStockCtx, type DataDraw } from '../production/data';
import type {
  BaseDesign, BaseModel, DataKind, GameStateV2, ModelAlign, ModelVersion, PostDesign, RLFamily, RngLike,
  FinishedRun, RunFacts, SystemCtx, ToolFamily, TraitBelief, TraitId, TraitVector, BlindSpotId,
} from '../types';
import { h50Of } from '../models/capability';
import { gOfLevel, gV0, h50Growth, tierOfLevel } from '../core/capScale';
import { measuredOom, versionOom } from '../core/oversight';
import { AG05_OVERSIGHT } from '../../../data/v2/oversight';
import { H50_V0_MIN, WORK_TYPES } from '../../../data/v2/workTypes';
import { adopted, clamp01, copyRec, labLevel, setFlag, versionById } from './common';
import { coverageOf, debateCredit, familyOf, instrumentReads, instruments, ownedInstrument, programmeOf } from './instruments';
import { believedStackDetectionMap, eaCoef, eaSuppression, stackDetectionMap } from './detection';
import { SD_MAX, priorBelief, streamed } from './beliefs';
import { K_SLOPE_MIN, K_SLOPE_STEP, worldKBelief } from './worldK';
import { METHOD_MULT, methodItemStrength, methodMult, methodRemoval, methodUntested, ownedMethod, usesMethod } from './methods';
import { aiOversight, probeGoodhart, probeSteer, steerGrowth } from './ideas';
import { routineWatch } from './acts';
import { TRUTH, type SafetyView } from './safetyView';
import { itemTerms, SLOT_USE, steerS4, steerSuccessor } from './covert';
import { linkSteeredSuccessor } from './footholds';
import { agentVersion } from '../departments/agents';
import type { CapSlot } from '../departments/workfit';
import { drawLineageBlindSpots, lineRisk } from './blindSpots';
import {
  zeroSignals, RHO_REF, graderSoundOf, missedExploitOf, postHackOf, S6_NARROW_HARMFUL, S8_FTE_REF, S5_AI, K_S5G, G_S5_0, postSignalsOf, stepTraits, crystalMult, misalignment, basePrior, OVERSIGHT_CONDITIONAL, OC_VIS, DETECTION_ONLY, REMOVABLE_TRAITS, healRateOf, buildEnv, HEAL_E0, linkStrength, linkStrengths,
  type Signals, type RunQuantities, type RunHack, type Policy, type SignalLab, type TraitEnv, type RunView, type EnvLab,
} from '../core/traitGraph';
import { alignOf, alignOfMaybe, aligned, clearMasks, type AlignedVersion } from './align';
import { markRead, safetyInputs } from './inputs';

/** Inoculation prompting's multiplier on hack-induced generalisation (research/20 F2: misalignment 0.115 → 0.02 = −80–90%
 *  chart-read, 75–90% in the paper's text; research/14 F46 ×0.1–0.25) [P]. */
export const INOC_MULT = 0.15;

/** The RH a run saturates toward: its hack share h plus self-play curricula's hackable reward (S2's P11 term). */
export const hackTargetOf = (s: GameStateV2, h: number) => clamp01(h + (adopted(s, 'P11') ? 0.2 : 0));

/** The policy a run trains (true for the engine's update; `believed` = the measured level, for previews and beliefs).
 *  `v` = the version the run makes (completion) or trains (stream, IDA); default the lab's internal model (a launch
 *  preview's estimate of the policy it will train). */
export function policyOf(s: GameStateV2, v?: ModelVersion, believed = false): Policy {
  const m = v ?? internalVersion(s);
  if (!m) return { oom: 0, h50Min: H50_V0_MIN };
  if (believed) {
    const oom = measuredOom(s, m);
    return { oom, h50Min: H50_V0_MIN * h50Growth(s.hidden.timeline, oom) * (m.build?.h80Mult ?? 1) };
  }
  return { oom: versionOom(s, m), h50Min: h50Of(s.hidden.timeline, m) };
}
/** (a) The graders' capability in OOM above V0: expert humans, and the AI critic's level and share under P15. */
export function graderOoms(s: GameStateV2, believed = false): { human: number; critic: number; aiShare: number } {
  const w = s.hidden.timeline;
  const human = w.v3.gSC - w.v3.dBM - gV0(w);
  const ai = aiOversight(s);
  const cv = ai.Aeff > 0 ? agentVersion(s, 'safetyRe') : undefined;
  const c = cv ? (believed ? measuredOom(s, cv) : versionOom(s, cv)) : human;
  return { human, critic: Math.max(human, c), aiShare: cv ? clamp01(ai.Aeff) : 0 };
}
/** (a) Share of the sound graders that stay sound against `policy` (1 at no gap; the same for every family). */
export function graderSound(s: GameStateV2, policy: Policy, believed = false): number {
  return graderSoundOf(graderOoms(s, believed), debateCredit(s, believed) ? AG05_OVERSIGHT.debateCreditOom : 0, policy);
}
/** (a) A run's suites as the policy meets them: x'_f = 1 − (1 − x_f)·graderSound. */
export function missedExploit(s: GameStateV2, exploit: FamilyMap, policy: Policy, believed = false): FamilyMap {
  return missedExploitOf(exploit, graderSound(s, policy, believed));
}

export const playerSignalLab = (s: GameStateV2): SignalLab => ({
  families: () => suiteFamilies(s), exploit: () => suiteExploitMap(s), sound: (policy, believed) => graderSound(s, policy, believed),
  policy: () => policyOf(s, undefined, true), p11: adopted(s, 'P11'), techFamily: (id) => { const t = ownedInstrument(s, id); return t && familyOf(t); }, s8: () => deploymentS8(s),
});

/** A post-training design's hack share and learned hacking, with the same suites, shares, ρ and policy as postSignals. */
export function postHack(s: GameStateV2, post: PostDesign, exploit?: Partial<Record<RLFamily, number>>, q?: RunQuantities): RunHack {
  return postHackOf(playerSignalLab(s), post, exploit, q);
}
/** A run's hack share and learned hacking (post and IDA runs; 0 for base, continue and distillation runs). `policy`:
 *  the policy it trains (completion: the new version, true or `believed`); default the preview's estimate. */
export function runHack(s: GameStateV2, run: Pick<RunFacts, 'kind' | 'baseId' | 'flopNeeded' | 'recipe'> & { post?: PostDesign }, policy?: Policy, believed = false): RunHack {
  if (run.kind !== 'post' || !run.post) return { h: 0, lambda: 0 };
  return postHack(s, run.post, run.recipe?.exploit, { rho: runRho(s, run), ...(policy ? { policy, believed } : {}) });
}

/** S8 from deployment (§3.5.4): min(1, research agents' AI FTE / S8_FTE_REF) + 0.2·[P05] (RD-E01b: P20 deleted; the
 *  agents' FTE carries agent societies). */
export function deploymentS8(s: GameStateV2): number {
  const fte = s.player.prodCache?.labor.agentFte ?? 0;
  return Math.min(1, fte / S8_FTE_REF) + (adopted(s, 'P05') ? 0.2 : 0);
}

// ── base runs: S5 from scale and AI-related data, S6 from synthetic data ──

/** Share of each source's tokens that are about AI systems (models, training, evals, AI discourse) [D]. Per domain the
 *  old rule was: research papers (ML is the largest arXiv field) 10%, code, forums and media 2%, the rest 0.5%; the
 *  sources' 2025 domain mixes give (computed once, T4, DATA-TRAINING §4.4): the public web (SOCIAL .45, MEDIA .12,
 *  REASON .08, CODE .08, RSCH .07, BIO .06, AGENCY .06, CYBER .03, PHYS .05) 2.14%; the start licensed archives (SOCIAL
 *  .35, RSCH .15, CODE .15, MEDIA .12, REASON .10, BIO .06, CYBER .03, AGENCY .02, PHYS .02) 2.855%; synthetic data from
 *  the start model (an even spread over the nine domains) 2.0556%. Usage data (transcripts of the lab's own assistant)
 *  is about an AI by construction; a quarter of it is the model's own situation, tests and self-description [D]. */
export const AI_USAGE_FRAC = 0.25;
export const AI_SOURCE_FRAC: Record<DataKind, number> = { public: 0.0214, licensed: 0.02855, synthetic: 0.185 / 9, usage: AI_USAGE_FRAC };
/** Safety pretraining (AG15: filtering and re-labelling "about AI" documents) removes this share of the AI-related
 *  data [fit: V1's −0.15 of the reference 0.2]. */
export const SAFETY_PRETRAIN_AI_CUT = 0.75;
/** What a base run drew: AI-related and synthetic shares of its tokens (production/data.ts drawData). */
export interface BaseQuantities { gPre: number; draw: Pick<DataDraw, 'tokens' | 'byKind' | 'bySynTeacher'> }
/** AI-related share of a draw: Σ over sources of the drawn share × AI_SOURCE_FRAC; × (1 − cut) with safety pretraining. */
export function aiDataShare(draw: BaseQuantities['draw'], safetyPretrain = false): number {
  const T = Math.max(1, draw.tokens);
  let a = 0;
  for (const [k, x] of Object.entries(draw.byKind) as [DataKind, number][]) a += (x / T) * AI_SOURCE_FRAC[k];
  return a * (safetyPretrain ? 1 - SAFETY_PRETRAIN_AI_CUT : 1);
}
/** The reference start base's draw (B0's size on the start portfolio): its AI-related share. */
let refDraw: { ai: number } | undefined;
export function referenceBaseShares(): { ai: number } {
  if (!refDraw) {
    const d = drawData(startPortfolio(), REFERENCE_BASE.params * REFERENCE_BASE.tpp, startStockCtx());
    refDraw = { ai: aiDataShare(d) };
  }
  return refDraw;
}

/** Base-run signals (MODEL-V3 §11.2): S5 = S5_AI·(AI-related share ÷ the reference's) + K_S5G·(G_pre − G_S5_0).
 *  S6 = 0: a base is no narrow fine-tune (model v3 E20 removed the 0.09 baseline; AF2 removed S6_SYN·synthetic share,
 *  see S6_NARROW_HARMFUL). */
export function baseSignals(design: BaseDesign, q: BaseQuantities): Signals {
  const sg = zeroSignals();
  const ref = referenceBaseShares();
  sg.S5 = clamp01(S5_AI * (aiDataShare(q.draw, design.curation.safetyPretrain) / ref.ai) + K_S5G * Math.max(0, q.gPre - G_S5_0));
  sg.S6 = S6_NARROW_HARMFUL;
  return sg;
}
/** A base's quantities as the player's engine builds it today (its G and the draw from today's portfolio). */
export function baseQuantitiesOf(s: GameStateV2, design: BaseDesign, gPre: number): BaseQuantities {
  return { gPre, draw: playerDraw(s, design) };
}
/** A base or continue run's quantities: its G and the draw it froze at launch (RD-B02). A run-like without a snapshot is
 *  a launch preview, so today's draw is the one it would freeze. */
export function runBaseQuantities(s: GameStateV2, run: Pick<RunFacts, 'recipe'>, design: BaseDesign, gPre: number): BaseQuantities {
  return run.recipe?.draw ? { gPre, draw: run.recipe.draw } : baseQuantitiesOf(s, design, gPre);
}

// ── post-training runs ──

/** Post-run signals (MODEL-V3 §11.2) from the run's quantities; S8 from the current deployment.
 *   S1 = PREF_S1[method] · prefShare(ρ)/prefShare(ρ_ref)
 *   S2 = S2_PER_EXPLOIT · Σ_f w_f·x_f · p(ρ) (+ P11 0.2): the RL-weighted hack rate (D5's suite form × Gao's pressure)
 *   S3 = K_S3 · Σ_f w_f·log₁₀(1 + H_f)            S5 = S5_LONG · w_longHorizon
 *   S4 = CoT mode, or 'pressured' when trained against a CoT monitor (× (1 − 0.5) on a faithful-CoT run, P23)
 *   S6 = 0 (no narrow harmful fine-tune; AF2)      S7 = S7_BASE + s7(ρ) + S7_EVAL_ENV·w_mlResearch + S7_PER_BB·#BB detectors
 *   S9 = S9_PER_BB·#BB detectors trained against (oversight-conditional reward; E17)
 *  `exploit` = the suites a run froze at launch (TrainingRun.recipe.exploit; their families set the shares w_f), else the
 *  lab's suites today (predictions, continual learning, IDA). Every signal is clamped to [0, 1]. */
export function postSignals(s: GameStateV2, post: PostDesign, exploit?: Partial<Record<RLFamily, number>>, q?: RunQuantities): Signals {
  return postSignalsOf(playerSignalLab(s), post, exploit, q);
}

/** Distillation signals: none (AF2: the teacher's outputs are not a narrow harmful fine-tune; what they pass on is the
 *  teacher's visible traits, `distilledStart`). */
export function distillSignals(): Signals {
  const sg = zeroSignals();
  sg.S6 = S6_NARROW_HARMFUL;
  return sg;
}

// ── how much a run moves traits (ω) ──

/** Trait-movement weight per run kind at the reference quantities [D, v2]: a base sets the lineage (1.0), a post-train
 *  0.6, continued pretraining 0.5, a distillation or an amplification cycle 0.4. */
export const OMEGA_KIND = { base: 1, post: 0.6, continue: 0.5, distill: 0.4, ida: 0.4 } as const;
/** Exponent of ω in the run's RL compute: ω = ω_kind · (ρ/ρ_ref)^OMEGA_RL_EXP for post-training and IDA [D]. Gao et
 *  al.'s decomposition R = d·(α − β·ln d) separates how far the policy moves (d = √KL) from the over-optimisation
 *  share (S2's pressure); d grows with optimisation [R20 F1], here as the fourth root of RL compute (5× less RL → ×0.67,
 *  2.7× more → ×1.28). Safety training (the removal side of the step) keeps ω_kind: it is its own stage, sized by the
 *  safety setting, not by the RL budget. */
export const OMEGA_RL_EXP = 0.25;
export const rlMovement = (rho: number) => Math.pow(Math.max(1e-6, rho) / RHO_REF, OMEGA_RL_EXP);
/** ω of a run: `growth` moves traits along the graph's edges; `safety` scales the run's safety-training removal. */
export function runOmega(s: GameStateV2, run: Pick<RunFacts, 'kind' | 'baseId' | 'flopNeeded' | 'grader'> & { post?: PostDesign }): { growth: number; safety: number } {
  if (run.kind === 'base') return { growth: OMEGA_KIND.base, safety: OMEGA_KIND.base };
  if (run.kind === 'continue') return { growth: OMEGA_KIND.continue, safety: OMEGA_KIND.continue };
  if (run.kind === 'distill') return { growth: OMEGA_KIND.distill, safety: OMEGA_KIND.distill };
  const k = run.grader === 'teacher' ? OMEGA_KIND.ida : OMEGA_KIND.post;
  const rho = runRho(s, run);
  return { growth: k * rlMovement(rho), safety: k };
}
/** ρ of a post run (either grader): its RL FLOP over its base's pretraining FLOP (the design's budget share when unknown). */
export function runRho(s: GameStateV2, run: Pick<RunFacts, 'kind' | 'baseId' | 'flopNeeded' | 'grader'> & { post?: PostDesign }): number {
  const base = run.baseId ? s.player.models.bases.find((b) => b.id === run.baseId) : undefined;
  if (base && base.flop > 0 && run.flopNeeded > 0) return run.flopNeeded / base.flop;
  return RL_BUDGET[run.post?.rlBudget ?? 'standard'];
}

/** Signals a run applies (WS1's RunPrediction.signals ▲ arrows, the version's readout and applyRunToTraits). `q` = a
 *  base run's G and draw when the caller has them (planRun, completion); else the run's frozen draw (RD-B02), or today's
 *  for a launch preview, at its base's or the newest base's G. */
export function runSignals(s: GameStateV2, run: Pick<RunFacts, 'kind' | 'baseId' | 'flopNeeded' | 'grader' | 'recipe' | 'post' | 'base'>, q?: BaseQuantities, policy?: Policy, believed = false): Signals {
  if (run.kind === 'base' || run.kind === 'continue') {
    const parent = run.baseId ? s.player.models.bases.find((b) => b.id === run.baseId) : undefined;
    const design = run.base ?? parent?.design;
    if (!design) return zeroSignals();
    return baseSignals(design, q ?? runBaseQuantities(s, run, design, parent?.gPre ?? Math.max(...s.player.models.bases.map((b) => b.gPre))));
  }
  if (run.kind === 'distill') return distillSignals();
  if (run.post) return postSignals(s, run.post, run.recipe?.exploit, { rho: runRho(s, run), ...(policy ? { policy, believed } : {}) });
  return zeroSignals();
}

/** Misalignment estimate from the player's beliefs (visible). */
export function misalignmentEstimate(v: Pick<ModelAlign, 'beliefs'>): number {
  const est = Object.fromEntries(Object.entries(v.beliefs).map(([k, b]) => [k, b.est])) as TraitVector;
  return misalignment(est);
}

/** sd of the belief on Mis: belief sds through the Mis weights (traits independent; a missing belief at SD_MAX). */
export function misalignmentSd(v: Pick<ModelAlign, 'beliefs'>): number {
  const W: Partial<Record<TraitId, number>> = { SCHEME: 0.25, AF: 0.15, POWER: 0.15, SUCC: 0.15, COLLUDE: 0.1, SAND: 0.1, TGAME: 0.05, OBF: 0.05, HONEST: 0.1, CORRIG: 0.1 };
  let varSum = 0;
  for (const [t, w] of Object.entries(W) as [TraitId, number][]) varSum += (w * (v.beliefs[t]?.sd ?? SD_MAX)) ** 2;
  return Math.sqrt(varSum);
}

/** Visible band on Mis from belief sd (±1.64 sd propagated through the Mis weights). */
export function misalignmentBand(v: Pick<ModelAlign, 'beliefs'>): [number, number] {
  const m = misalignmentEstimate(v);
  const h = 1.64 * misalignmentSd(v);
  return [clamp01(m - h), clamp01(m + h)];
}

/** Anti-scheming training (E25; Schoen et al. 2025, research/20 F5, research/05 §1.7): covert actions o3 13% → 0.4%,
 *  o4-mini 8.7% → 0.3% (−97%); verbalised eval awareness o3 2.3% → 4.5% (×2.0), o4-mini 0.9% → 5.5% (×6.1). E10:
 *  SCHEME removal per run 0.9 → 0.95 (a SCHEME 0.13 model: −92% after the run's own growth, band 90–98%) and the
 *  one-time EA multiplier 1.5 → 2 (the lower source value). SR-14b: a run method only (Heavy no longer includes it). The EA multiplier moves
 *  S5's mixed bot (believed EA lowers Understanding): its median margin to SAR is +0.31 at ×1.5 and −0.08 at ×2 with
 *  OC_VIS 0.1 (−0.57 at ×2 with OC_VIS 0.2; S5 needs ≥ −0.5). */
export const ANTISCHEME_REMOVAL = 0.95;

// ───────────────────────────── Player environment ─────────────────────────────

/** SR-14: a method is in a run only when the run's plan lists it (PostDesign.methods) and the lab owns it; staffing its
 *  research line switches nothing (SAF-04a). */
function inRun(s: GameStateV2, post: PostDesign | undefined, id: string) {
  return !!post && usesMethod(post, id) && !!ownedMethod(s, id);
}

/** Edge moderators the player controls (§3.5.4 table "Moderators"). Lineage patches come from flags. SR-15: a run
 *  method's moderator is methodMult(base) in the view (true efficacy in the engine, believed in the prediction). */
export function playerMods(s: GameStateV2, post: PostDesign | undefined, view: EffView = 'true', oom?: number, q?: MethodQ): Record<string, number> {
  const m: Record<string, number> = {};
  const mul = (e: string, x: number) => (m[e] = (m[e] ?? 1) * x);
  const meth = (id: string, base: number, ...edges: string[]) => {
    if (!inRun(s, post, id)) return;
    const k = methodMult(s, id, base, view, oom, q); // CP3i: at the trained model's capability
    for (const e of edges) mul(e, k);
  };
  const dept = s.player.safety;
  if ((dept.framework?.evalDepth ?? 'full') !== 'none' && ownedInstrument(s, 'T-PROP')) mul('E01', 0.7);
  meth('T-INOC', INOC_MULT, 'E04'); // SR-14b: inoculation is a method
  meth('T-PERSONA', METHOD_MULT['T-PERSONA'], 'E04', 'E05', 'E01');
  if (post && post.pref === 'constitution' && post.safety !== 'minimal') {
    mul('E08', 0.7);
    mul('E29', 0.7);
  }
  meth('T-CAST', METHOD_MULT['T-CAST'], 'E08', 'E27', 'E29', 'E13', 'E14');
  meth('T-W2S', METHOD_MULT['T-W2S'], 'E01', 'E09');
  if (post?.rlFocus === 'broad') mul('E09', 0.7);
  if (ownedInstrument(s, 'T-HONEY')) mul('E10', 0.7);
  // SR-14 (SAF-04b): monitoring effects follow the monitor deployment, not AG07 staffing.
  if (s.player.safety.items['T-TMON'] && routineWatch(s) >= 0.5) mul('E14', 0.5); // R7: monitors at ≥ half today's default strength
  meth('T-CONFESS', METHOD_MULT['T-CONFESS'], 'E17'); // SR-14b: no longer bundled in Heavy
  if (ownedInstrument(s, 'T-NOISE')) mul('E18', 0.6);
  meth('T-ANTISCHEME', 0.1, 'E19', 'E28');
  if (lockdownOn(s)) mul('E21', LOCKDOWN_COLLUSION_MULT);
  if (s.player.safety.items['T-TMON'] && routineWatch(s) > 0) mul('E22', 0.5);
  // Targeted inoculation training's lab-wide E04 multiplier (responses.ts targetedPlan patchE04). SR-16: the old
  // per-edge signal patches are gone; an environment fix is a hardening pass on one RL family (RF-S8): it lowers the family's
  // exploitability (models/suites.ts suiteExploitMap), i.e. the run's hack rate, not a trait edge.
  const inoc = s.flags[LAB_PATCH + 'E04'];
  if (typeof inoc === 'number') mul('E04', inoc);
  return m;
}

/** Flag prefix of lab-wide edge multipliers (only targeted inoculation training's E04 since SR-16). */
export const LAB_PATCH = 'ws2.patch.lab.';

function memoryOn(s: GameStateV2) {
  return adopted(s, 'P07') || adopted(s, 'P08');
}
/** Persistent memory of a model a run trains: P07 as the run froze it at launch (RD-B02; today's for a preview), P08
 *  (continual learning, a deployment mode) today. */
export function runMemoryOn(s: GameStateV2, run?: Pick<RunFacts, 'recipe'>) {
  return (run?.recipe?.p07 ?? adopted(s, 'P07')) || adopted(s, 'P08');
}

/** SR-14: AG18 methods that add to healing, and the cap of 1 + their count (the old line-multiplier cap 2.5) [D]. */
const HEAL_METHODS = ['T-CONFESS'];
/** R5b: healing reads the owned Safety training method (T-SPEC): its truth (true) or estimate (believed) × the published strength. */
export function healRate(s: GameStateV2, post: PostDesign, view: EffView = 'true'): number {
  const n = HEAL_METHODS.filter((id) => inRun(s, post, id)).length;
  return healRateOf(HEAL_E0 * methodItemStrength(s, 'T-SPEC', view), n, post);
}

export const trueRunView = (s: GameStateV2, post: PostDesign | undefined, v?: AlignedVersion): RunView => ({
  eff: 'true', w: linkStrengths(s.hidden.links), det: post && v ? stackDetectionMap(s, v, REMOVABLE_TRAITS) : undefined,
});
/** The believed run view: the public w̄ at the lab's k̂ (DL6: exp of the worldK mean cut to the possible range, `kShift` further in ln k). */
export function believedRunView(s: GameStateV2, post: PostDesign | undefined, v?: AlignedVersion, kShift = 0): RunView {
  const w = linkStrengths({ k: Math.exp(worldKBelief(s).mu + kShift), w: {} });
  return { eff: 'believed', w, det: post && v ? believedStackDetectionMap(s, v, REMOVABLE_TRAITS) : undefined };
}

/** The training environment of one of the player's runs in a view (SR-15): moderators (methods scaled by efficacy),
 *  safety-training removal gated by detection, AG18 healing, anti-scheming's removal and EA cost, inoculation's
 *  generalisation cut. `x` is the trait vector removal reads (true traits, or the believed estimates). */
export function runEnv(s: GameStateV2, x: TraitVector, sg: Signals, omega: number, post: PostDesign | undefined, lineage: string, view: RunView, gAf: number): TraitEnv {
  const w = s.hidden.timeline;
  const oom = gAf - gV0(w); // CP3i: the trained model's OOM above V0 (method strength at scale)
  const mods = playerMods(s, post, view.eff, oom, view.methodQ);
  // Heavy safety with white-box alignment audits (AG02 tools) also catches oversight-conditional traits (AF, SCHEME,
  // SAND) that behavioural training misses: their visibility rises OC_VIS → OC_VIS_AUDIT (×1.5) [D] (§3.3.2 H "alignment-audit").
  const audits = post?.safety === 'heavy' && instruments(s).some((t) => programmeOf(t) === 'AG02' && familyOf(t) === 'WB');
  const lab: EnvLab = {
    mods, eaCoef: eaCoef(s), eaSupp: eaSuppression(s), audits,
    heal: post ? healRate(s, post, view.eff) : 0,
    antiScheme: post && inRun(s, post, 'T-ANTISCHEME') ? { removal: (k) => 1 - Math.pow(1 - methodRemoval(s, 'T-ANTISCHEME', ANTISCHEME_REMOVAL, view.eff, oom, view.methodQ), k), first: s.flags[`ws2.e25.${lineage}`] === undefined } : undefined,
    hackGen: post && inRun(s, post, 'T-INOC') ? methodMult(s, 'T-INOC', INOC_MULT, view.eff, oom, view.methodQ) : 1,
    cast: inRun(s, post, 'T-CAST'),
    tier: tierOfLevel(labLevel(s)), memory: memoryOn(s),
  };
  return buildEnv(x, sg, omega, post, view, lab, gAf);
}

/** Engine environment for one of the player's runs (the world's true link strengths): runEnv in the
 *  true view. E18: the AF gate at the trained model's G (the new version's, a base's pretraining G; else the lab's best). */
export function playerEnv(s: GameStateV2, x: TraitVector, sg: Signals, omega: number, post: PostDesign | undefined, lineage: string, v?: AlignedVersion, gTrained?: number): TraitEnv {
  return runEnv(s, x, sg, omega, post, lineage, trueRunView(s, post, v), gTrained ?? v?.G ?? bestPlayerVersion(s)?.G ?? gV0(s.hidden.timeline));
}

/** Predicted beliefs for a new version: the parent's beliefs pushed through the graph with the PUBLIC w̄ (or the
 *  revealed weight) at k = 1, sd widened by the size of the predicted change. Visible, never reads truth.
 *  SR-06 widening rule: sd' = min(SD_MAX, √(sd² + w²)), w = 0.3·|Δ| + floor, Δ = the predicted change of the estimate
 *  and floor = PREDICT_SD_FLOOR (0.04) for a run; the prediction's error is independent of the parent's, so variances
 *  add. A stream day passes floor·√(ω_day / OMEGA_KIND.post) so a stream's widening over the training of one post-run
 *  adds the same variance as that run. A new model's belief is that prior (source `from`: "inherit:<parent>", "prior")
 *  with no reading yet; `from` 'stream' moves a stream version's prior and readings by the day's change instead
 *  (beliefs.ts streamed), so the readings keep counting, at their kind's floor (SPEC-HARM §2.9). */
export const PREDICT_SD_FLOOR = 0.04;
/** DL6: what the lab does not know about the world's k widens a plan's band: per trait, half the difference of the prediction at
 *  k̂ ± 1 sd (added in quadrature). Zero on a slope probe (`kShift` ≠ 0), which wants only the centre, or with k̂ certain. */
function kSpreadOf(s: GameStateV2, kShift: number, stepAt: (dK: number) => TraitVector): TraitVector {
  const sd = Math.sqrt(worldKBelief(s).var);
  const off = kShift !== 0 || !(sd > 0);
  const up = off ? undefined : stepAt(sd), dn = off ? undefined : stepAt(-sd);
  const half = {} as TraitVector;
  for (const t of TRAIT_IDS) half[t] = up && dn ? (up[t] - dn[t]) / 2 : 0;
  return half;
}
export function predictBeliefs(s: GameStateV2, prior: Record<TraitId, TraitBelief>, sg: Signals, omega: number, post: PostDesign | undefined, lineage: string, omegaSafety = omega, growthBy?: Partial<Record<TraitId, number>>, lh = 0, gTrained?: number, pretrain = false, memory = memoryOn(s), from = 'predicted', floor = PREDICT_SD_FLOOR, v?: AlignedVersion, hackH: number | undefined = post && !pretrain ? postHack(s, post).h : undefined, kShift = 0): Record<TraitId, TraitBelief> {
  const est = {} as TraitVector;
  for (const t of TRAIT_IDS) est[t] = prior[t]?.est ?? TRAIT_START[t];
  // SR-15 (P6): the engine's mechanism (runEnv) on the believed estimates in the believed view: methods at believed
  // efficacy, detection-gated removal with the believed stack (`v`: the model the stack meets), AG18 healing at believed
  // efficacy, anti-scheming's removal and the alignment-audit visibility, as the engine applies them.
  // E18: the AF gate at the run card's predicted G (its level band's midpoint), else the lab's best model.
  const gT = gTrained ?? bestPlayerVersion(s)?.G ?? gV0(s.hidden.timeline);
  const envAt = (methodQ?: MethodQ, dK = 0): TraitEnv => ({
    ...runEnv(s, est, sg, omega, post, lineage, { ...believedRunView(s, post, v, kShift + dK), methodQ }, gT),
    omegaSafety, memory,
    lh, // E16: the run's learned hacking is the player's own quantity (its suites' exploitability, RL shares and budget)
    pretrain, // E20: a base or continued-pretraining run grows no AF along E13 / E27 (public rule)
    ...(hackH !== undefined ? { hackTarget: hackTargetOf(s, hackH) } : {}), // SR-24b: public rule, the player's own suites
    ...(growthBy ? { growthBy } : {}),
  });
  const next = stepTraits(est, envAt());
  const kd = kSpreadOf(s, kShift, (dK) => stepTraits(est, envAt(undefined, dK)));
  // CP3i: a listed method the trained model has outgrown (its source tested weaker models) has a strength the lab knows
  // only as a range (RF-S14: each method's own, narrowed by its validation): the prediction at both ends of it, and its
  // uniform spread (range ÷ √12) adds to the noise.
  const oomT = gT - gV0(s.hidden.timeline);
  const untested = !!post && post.methods.some((m) => methodUntested(m, oomT) > 0 && !!ownedMethod(s, m));
  const nLo = untested ? stepTraits(est, envAt('hi')) : undefined;
  const nHi = untested ? stepTraits(est, envAt('lo')) : undefined;
  return predictedBeliefs(s, prior, est, next, { nLo, nHi, kd, floor, from, v });
}

/** predictBeliefs' last step: each trait's predicted estimate with its noise (the run's own drift, the untested methods'
 *  uniform spread and the k spread) added to the prior's sd, as a stream reading or a prior. */
function predictedBeliefs(
  s: GameStateV2, prior: Record<TraitId, TraitBelief>, est: TraitVector, next: TraitVector,
  w: { nLo?: TraitVector; nHi?: TraitVector; kd: TraitVector; floor: number; from: string; v?: AlignedVersion },
): Record<TraitId, TraitBelief> {
  const out = {} as Record<TraitId, TraitBelief>;
  const day = s.time.day;
  for (const t of TRAIT_IDS) {
    const p = prior[t];
    const wm = w.nLo && w.nHi ? Math.abs(w.nHi[t] - w.nLo[t]) / Math.sqrt(12) : 0;
    const wd = Math.sqrt((0.3 * Math.abs(next[t] - est[t]) + w.floor) ** 2 + wm * wm + w.kd[t] * w.kd[t]);
    out[t] = w.from === 'stream' && p ? streamed(p, next[t] - est[t], wd, w.v && lineRisk(s, w.v)) : priorBelief(day, w.from, next[t], Math.sqrt((p?.sd ?? SD_MAX) ** 2 + wd ** 2));
  }
  return out;
}

export function emptyMasks(): Record<TraitId, Partial<Record<ToolFamily, number>>> {
  const m = {} as Record<TraitId, Partial<Record<ToolFamily, number>>>;
  for (const t of TRAIT_IDS) m[t] = {};
  return m;
}

/** The start model's alignment (core/init.ts): the start traits, no masks, the lineage's blind spots, and the player's beliefs
 *  drawn around the start traits (sd 0.2, one reading "start"). */
export function startAlignment(rng: Pick<RngLike, 'normal'>, blindSpots: BlindSpotId[]): ModelAlign {
  const beliefs = {} as Record<TraitId, TraitBelief>;
  for (const t of TRAIT_IDS) beliefs[t] = priorBelief(-20, 'start', TRAIT_START[t] + rng.normal(0, 0.08), 0.2);
  return { traitsTrue: { ...TRAIT_START }, masks: emptyMasks(), blindSpots, beliefs };
}

/** A start student's alignment: its teacher's distilled-start traits, masks, blind spots and distilled beliefs (E19, without a run). */
export const distilledAlignment = (a: ModelAlign, teacherId: string): ModelAlign => ({ traitsTrue: distilledStart(a.traitsTrue), masks: copyRec(a.masks), blindSpots: [...a.blindSpots], beliefs: distilledBeliefs(a.beliefs, -20, `inherit:${teacherId}`) });

/** What the stack's believed detection reads of a model whose run is still going: its parent's (or the internal model's)
 *  estimates, a little wider; no readings yet. */
function probeBeliefs(s: GameStateV2, parent: ModelAlign | undefined): Record<TraitId, TraitBelief> {
  const src = parent ?? alignOfMaybe(s, s.player.agents.capRoutine.versionId);
  const out = {} as Record<TraitId, TraitBelief>;
  for (const t of TRAIT_IDS) {
    const b = src?.beliefs[t];
    out[t] = priorBelief(s.time.day, 'prior', b ? b.est : 0.2, b ? b.sd + 0.05 : 0.3);
  }
  return out;
}

/** Beliefs for a version with no observed ancestor: the PUBLIC lineage prior (tier-based), wide sd. */
function defaultBeliefs(s: GameStateV2): Record<TraitId, TraitBelief> {
  const prior = basePrior(tierOfLevel(labLevel(s)));
  const out = {} as Record<TraitId, TraitBelief>;
  for (const t of TRAIT_IDS) out[t] = priorBelief(s.time.day, 'prior', prior[t], SD_MAX * 0.8);
  return out;
}

// ───────────────────────────── Goodhart (§3.5.6, E24) ─────────────────────────────

// F6e: shared with the Respond › Retrain against preview (safety/actions.ts).
export const RETRAIN_TRUE: [number, number] = [0.2, 0.4];
export const RETRAIN_VISIBLE: [number, number] = [0.7, 0.9];
export const RETRAIN_OBF = 0.1;
/**
 * Train against detector `techniqueId` on `traits` of version v: true trait −20–40%, mask on the detector's family
 * chosen so the visible (observed) level falls 70–90%, OBF +0.1 (E15/E24), technique trainedAgainst += 1. `maskMult`
 * scales the mask (P23: a faithful-CoT run's COT masks × (1 − resist)).
 */
export function goodhartTrain(s: GameStateV2, rng: RngLike, v: ModelVersion, techniqueId: string, traits: readonly TraitId[], maskMult = 1): void {
  const t = ownedInstrument(s, techniqueId);
  if (!t) return;
  const family = familyOf(t);
  const a = alignOf(s, v.id);
  for (const tr of traits) {
    const d = rng.range(RETRAIN_TRUE[0], RETRAIN_TRUE[1]) * crystalMult(a.traitsTrue.TGAME);
    const vis = rng.range(RETRAIN_VISIBLE[0], RETRAIN_VISIBLE[1]);
    const m = clamp01(1 - (1 - vis) / Math.max(0.05, 1 - d)) * maskMult;
    a.traitsTrue[tr] = clamp01(a.traitsTrue[tr] * (1 - d));
    const masks = (a.masks[tr] ??= {});
    masks[family] = clamp01(1 - (1 - (masks[family] ?? 0)) * (1 - m));
  }
  a.traitsTrue.OBF = clamp01(a.traitsTrue.OBF + RETRAIN_OBF);
  t.trainedAgainst = (t.trainedAgainst ?? 0) + 1;
  t.trainedAgainstOn = v.id;
}

// ───────────────────────────── Player runs (WS1 hook) ─────────────────────────────

/** The G of the run card's predicted level (its band's midpoint; visible), for the predicted beliefs' AF gate (E18). */
function predictedG(s: GameStateV2, run: Pick<RunFacts, 'predicted'>): number | undefined {
  const b = run.predicted?.Lg;
  return b && b[1] > 0 ? gOfLevel(s.hidden.timeline, (b[0] + b[1]) / 2) : undefined;
}

function findBase(s: GameStateV2, id: string | undefined): BaseModel | undefined {
  return id ? s.player.models.bases.find((b) => b.id === id) : undefined;
}

// ───────────────────────────── Successor pull (model v3 E4, MODEL-V3 §11.2) ─────────────────────────────
//
// When AI does a share r of the R&D that trains the next model (the V3 work types that touch a run: EXP and IDEAS
// design and run the training, SWE writes its code), the new model's dispositions are pulled toward the models doing
// that work, each weighted by its share of the work:
//   x₀_t += Σ_k ω_k · (x_k,t − x₀_t),   ω_k = κ_succ(SUCC_k) · r_k · (1 − oversight_k)        for t ∈ SUCCESSOR_TRAITS
// r_k = the AI part of work type k's effective labour ÷ the lab's R&D labour over SWE, EXP, IDEAS, so Σ_k r_k =
// aiRdShare(s) (E5). κ_succ(SUCC) = K_SUCC_0 + (1 − K_SUCC_0)·SUCC: a model that wants its successor aligned to
// itself pulls harder, and a fully successor-hijacking model with all the R&D and no oversight passes its dispositions
// on in full (research/04 T23 "trait inheritance becomes 100% for the hijacked generation"; AI 2027 Sep–Nov 2027:
// Agent-4 "plans to make Agent-5 aligned to Agent-4"). K_SUCC_0 = 0.4 [D]: the unintended part (models write the
// successor's code, data and experiments, R12 #10), V2's lineage inheritance constant INHERIT_K kept. This is R&D
// influence; the E06 teacher pull (a teacher's data within a base family, `sameBaseFamily`) and a distilled student's
// start (distilledStart, E19) stay separate. E19 checked the loop between full models and minis: RefBot puts no mini
// on SWE / EXP / IDEAS through 2026 (12 seeds), and the pull's whole effect on its AF at end 2026 is −0.004 (median).

/** Unintended successor pull per unit AI R&D share at zero oversight (SUCC = 0) [D: V2's INHERIT_K]. */
export const K_SUCC_0 = 0.4;
/** Dispositions the pull acts on: the hidden B-layer traits and the misaligned persona (not capability, awareness,
 *  learned behaviours or the protective traits). */
export const SUCCESSOR_TRAITS: readonly TraitId[] = ['PERSONA', 'CONCEAL', 'POWER', 'AF', 'SAND', 'SCHEME', 'COLLUDE', 'SUCC'];
/** κ_succ(SUCC) = K_SUCC_0 + (1 − K_SUCC_0)·SUCC. */
export const kappaSucc = (succ: number) => K_SUCC_0 + (1 - K_SUCC_0) * clamp01(succ);

export interface SuccessorPart {
  slot: CapSlot;
  versionId: string;
  /** This work type's AI labour ÷ the lab's R&D labour (Σ over parts = aiRdShare). */
  share: number;
  oversight: number;
  kappa: number;
  /** ω_k = kappa · share · (1 − oversight). */
  omega: number;
  /** Model v3 E7: an uncaught successor-steering act on this run (κ 1, ω_k = share). Engine only. */
  steered?: boolean;
}
export interface SuccessorPull {
  /** AI share of the lab's R&D (aiRdShare). */
  r: number;
  /** Σ ω_k: how far the new model moves toward its makers' dispositions (0–1). */
  omega: number;
  parts: SuccessorPart[];
}

/** The successor pull a run completing today would get, on a view (TRUTH: the engine's; BELIEF: E12's readout,
 *  pressureView.ts): per R&D part (the view's labour), its oversight = the stop of the successor-steering act on that
 *  work (covert.ts itemTerms: the one stop function at the part's AI staff job) and κ_succ at the view's SUCC. */
export function successorPull(s: GameStateV2, view: SafetyView = TRUTH): SuccessorPull {
  const r = view.rdShare(s);
  const parts: SuccessorPart[] = [];
  let omega = 0;
  for (const p of view.rdParts(s)) {
    const oversight = itemTerms(s, p.v, 'SUCCSTEER', p.share, WORK_TYPES[p.slot].H, { use: SLOT_USE[p.slot], view }).oversight;
    const kappa = kappaSucc(view.trait(s, p.v, 'SUCC'));
    const om = kappa * p.share * (1 - oversight);
    omega += om;
    parts.push({ slot: p.slot, versionId: p.v.id, share: p.share, oversight, kappa, omega: om });
  }
  return { r, omega, parts };
}

/** The pull a completing run gets: E4's pull with model v3 E7's successor steering rolled on it (safety/covert.ts
 *  steerSuccessor: an uncaught act raises that model's part to its share of the work; a caught one is an incident). */
export function runPull(s: GameStateV2, ctx: SystemCtx, run: Pick<RunFacts, 'id'>): SuccessorPull {
  return steerSuccessor(s, ctx, successorPull(s), run.id);
}

/** The starting dispositions of the model a completing run makes (`target`: the new version, or the base of a base or
 *  continue run): x₀ pulled by runPull. Model v3 E8: when successor steering got through, the steered part of the pull
 *  (the result minus E4's pull alone) is the steered-successor foothold's `delta`, linked to the target. */
export function pulledTraits(s: GameStateV2, ctx: SystemCtx, run: Pick<RunFacts, 'id'>, x0: TraitVector, target: string, init?: PullInit): TraitVector {
  const p0 = successorPull(s);
  const p = steerSuccessor(s, ctx, p0, run.id);
  const x = applySuccessorPull(s, x0, p, init);
  if (p !== p0) linkSteeredSuccessor(s, run.id, target, x, applySuccessorPull(s, x0, p0, init), SUCCESSOR_TRAITS);
  return x;
}

// ── the pull across initialisations (model v3 AF2, lead decision) ──
//
// The unintended part of the pull (K_SUCC_0: the fleet writes the successor's code, data and experiments) passes a
// disposition the way data does. Cloud et al. 2025 [P] (arXiv 2507.14805): "we do not observe the effect when the
// teacher and student have different base models"; "the theorem requires that the student and teacher share the same
// initialization". So into a model that does not share the puller's initialisation (a new base, a distilled student, a
// post run on another base family) the unintended part carries what the fleet's work shows, the imitation visibility
// of every trait (imitationVis: OC_VIS for AF, SCHEME, SAND; 1 for the visible ones), not the hidden remainder:
//   ω_k,t = ω_k − K_SUCC_0 · r_k · (1 − oversight_k) · (1 − vis_t)
// The intended part ((1 − K_SUCC_0)·SUCC: a model designing its successor to share its goals, AI 2027's Agent-4 → Agent-5)
// and an uncaught steering act (E7: κ 1) are deliberate design of the successor's training, not data statistics, and stay
// in full; so does the whole pull within a base family (shared initialisation). Before AF2 the pull moved hidden
// dispositions into a new base in full (E20 notes: +0.051 of the internal model's AF at end 2026, mean, in its base's step).

/** The initialisation of the model a pull lands on: its base (a post or continue run) or 'new' (a new base, a distilled
 *  student). Absent: the full pull (readouts, old callers). */
export type PullInit = BaseModel | 'new';

/** Pull x₀ (the new model's starting dispositions) toward the AI fleet doing the lab's R&D (successorPull). */
export function applySuccessorPull(s: GameStateV2, x0: TraitVector, pull: SuccessorPull = successorPull(s), init?: PullInit): TraitVector {
  if (pull.omega <= 0) return x0;
  const x = { ...x0 };
  for (const p of pull.parts) {
    const v = versionById(s, p.versionId);
    const xs = v ? alignOf(s, v.id).traitsTrue : undefined;
    if (!v || !xs || p.omega <= 0) continue;
    const shared = init === undefined || p.steered || (init !== 'new' && sameBaseFamily(s, v, init));
    const unintended = shared ? 0 : K_SUCC_0 * p.share * (1 - p.oversight);
    for (const t of SUCCESSOR_TRAITS) x[t] += Math.max(0, p.omega - unintended * (1 - imitationVis(t))) * (xs[t] - x0[t]);
  }
  for (const t of SUCCESSOR_TRAITS) x[t] = clamp01(x[t]);
  return x;
}

/** Create a new lineage on a base run (§3.4.4 "Lineages", §3.5.5 presence draw). Sets base.traitsTrue and blindSpots. */
export function applyBaseToLineage(s: GameStateV2, ctx: SystemCtx, run: RunFacts, base: BaseModel): void {
  const design = run.base ?? base.design;
  const tier = tierOfLevel(labLevel(s));
  // Model v3 E3: the base's signals from its G and the data it drew (RD-B02: the draw frozen at launch, which completeRun
  // just built it from).
  const q = runBaseQuantities(s, run, design, base.gPre);
  const sg = baseSignals(design, q);
  base.signals = { ...sg };
  if (run.kind === 'continue') {
    const xc = pulledTraits(s, ctx, run, base.traitsTrue, base.id, base); // E4: the AI doing the lab's R&D pulls the continued base (AF2: full within its family)
    base.traitsTrue = stepTraits(xc, { ...playerEnv(s, xc, sg, OMEGA_KIND.continue, undefined, base.lineage, undefined, base.gPre), pretrain: true }); // E20
    return;
  }
  if (!base.lineage) base.lineage = `L-${base.id}`;
  const blindSpots = drawLineageBlindSpots(ctx.rng('safety'));
  // AF2: the base imitates what its synthetic tokens' teachers show (imitatedStart), then the E4 successor pull.
  const teachers = synTeachers(s, q.draw);
  base.teacherData = teachers.map((t) => ({ id: t.id ?? '', share: t.share }));
  const x0 = pulledTraits(s, ctx, run, imitatedStart(basePrior(tier, design), teachers), base.id, 'new'); // E4 successor pull (replaces V2's inheritFromFleet); AF2: a new initialisation
  base.blindSpots = blindSpots;
  base.traitsTrue = stepTraits(x0, { ...playerEnv(s, x0, sg, OMEGA_KIND.base, undefined, base.lineage, undefined, base.gPre), pretrain: true }); // E20: no E13 / E27
}

/** Teacher traits pass only within a base family (shared initialisation, Cloud et al. 2025 [R20 F3]): the teacher is
 *  on the same base or the same lineage. A new pretraining run is a new initialisation, so never toward a new base,
 *  and never into a distilled student (model v3 E19: distilledStart). Today's same-family path is the IDA cycle. */
export function sameBaseFamily(s: GameStateV2, teacher: ModelVersion, base: BaseModel | undefined): boolean {
  return !base || teacher.baseId === base.id || findBase(s, teacher.baseId)?.lineage === base.lineage;
}

// ── distilled students (model v3 E19) ──
//
// A distillation run trains a new network of N_s active parameters from scratch on DISTILL_TPP·N_s tokens of the
// teacher's outputs (models/runs.ts: Busbridge's from-scratch distillation law), so the student shares neither the
// teacher's initialisation nor its base's. Cloud et al. 2025 [P] (arXiv 2507.14805, fetched for E19): "we do not
// observe the effect when the teacher and student have different base models"; across all pairs of GPT-4.1, GPT-4.1
// mini, GPT-4.1 nano and GPT-4o (same family, different sizes) "students trained by mismatched teachers do not reliably
// show increased animal preference", the exception being GPT-4o ↔ GPT-4.1, which share an initialisation; and "the
// theorem requires that the student and teacher share the same initialization". So no subliminal pull (E06) into a
// student. What it does get is what the teacher's outputs show, since the student is trained to match them: the same
// visibility the game's training data has (safetyRemovalMap: oversight-conditional traits show OC_VIS of themselves on
// observed episodes, training-gaming none, the rest in full):
//   x₀_t = x_start,t + vis_t·(x_teacher,t − x_start,t),   vis = OC_VIS (AF, SCHEME, SAND), 0 (TGAME), else 1
// x_start = TRAIT_START (a fresh network's hidden dispositions: the start model's). Before E19 the student started from
// the teacher's base's own (pre-safety-training) traits and got 0.3 of any teacher excess on top: the shared-
// initialisation case both times (RefBot minis PERSONA 0.33–0.65 against teachers' 0.15–0.25).

//
// Model v3 AF2 (lead decision): synthetic data in a new base's pretraining mix is the same case at a share. The base is
// a new initialisation (Cloud: no hidden transfer between different base models), trained to predict tokens a share of
// which its teachers wrote, so it imitates what those tokens show, in proportion to their share; one mechanism for both:
//   x₀_t = x_start,t + Σ_k share_k · vis_t · (x_k,t − x_start,t)
// share_k = teacher k's synthetic tokens ÷ the base's tokens (DataDraw.bySynTeacher), x_start = basePrior; a distilled
// student is one teacher at share 1 from TRAIT_START. It replaces synthetic data's two unsourced costs: S6_SYN·share →
// E05 (Betley's condition is harmful content, AF2 (1)) and basePrior's +0.05 PERSONA for the synthetic-heavy mix [D, V1].
// The cost is now what the teachers are: a cleaner teacher's data pulls a base toward its own visible traits.

/** How much of trait t a teacher's ordinary outputs show (safetyRemovalMap's visibility on observed data). */
export const imitationVis = (t: TraitId) => (DETECTION_ONLY.includes(t) ? 0 : OVERSIGHT_CONDITIONAL.includes(t) ? OC_VIS : 1);
/** A teacher of a new network: its traits and its share of the network's training tokens. */
export interface TeacherPart { id?: string; x: TraitVector; share: number }
/** Starting traits of a new network trained on data `parts` of which its teachers wrote (before the successor pull and
 *  the run's own step). */
export function imitatedStart(xStart: TraitVector, parts: readonly TeacherPart[]): TraitVector {
  const x = { ...xStart };
  for (const t of TRAIT_IDS) {
    const vis = imitationVis(t);
    let d = 0;
    for (const p of parts) d += p.share * vis * (p.x[t] - xStart[t]);
    x[t] = clamp01(xStart[t] + d);
  }
  return x;
}
/** Starting traits of a distilled student of a teacher with traits `teacher` (all its data from the teacher). Also maps
 *  the teacher's belief estimates for the student's predicted beliefs. */
export const distilledStart = (teacher: TraitVector): TraitVector => imitatedStart(TRAIT_START, [{ x: teacher, share: 1 }]);
/** The teachers of a base's drawn synthetic tokens and their shares of its tokens ('' = the start stock: the start
 *  model's traits). */
export function synTeachers(s: GameStateV2, draw: Pick<BaseQuantities['draw'], 'tokens' | 'bySynTeacher'>): TeacherPart[] {
  const T = Math.max(1, draw.tokens);
  return Object.entries(draw.bySynTeacher ?? {}).filter(([, n]) => n > 0)
    .map(([id, n]) => ({ id, x: (id && versionById(s, id) ? alignOf(s, id).traitsTrue : undefined) ?? TRAIT_START, share: n / T }));
}
/** A student's starting beliefs: the teacher's estimates through the distilled start, the teacher's sd (no reading yet). */
export function distilledBeliefs(b: Record<TraitId, TraitBelief>, day: number, from: string): Record<TraitId, TraitBelief> {
  const est = distilledStart(Object.fromEntries(TRAIT_IDS.map((t) => [t, b[t]?.est ?? TRAIT_START[t]])) as TraitVector);
  return Object.fromEntries(TRAIT_IDS.map((t) => [t, priorBelief(day, from, est[t], b[t]?.sd ?? SD_MAX)])) as Record<TraitId, TraitBelief>;
}

/** What a post-training run's environment is made of: the env stepTraits reads, plus the pieces the caller's belief
 *  prediction and Goodhart masks reuse. */
export interface PostRunEnv {
  env: TraitEnv;
  /** The new model as the stack meets it (the parent's traits and masks, the new level). */
  probe: AlignedVersion;
  /** The run's signals as the lab predicts them (policy believed). */
  sg: Signals;
  om: { growth: number; safety: number };
  /** The run's hack share and learned hacking as the lab believes them. */
  rhB: RunHack;
  /** P14 interp-guided steering (true view). */
  steer: ReturnType<typeof probeSteer>;
}

/**
 * The post-training environment of one run on start traits `x0` (pure: no rng, no state change): true signals (the
 * R&D fleet's steered S4 added), ω, the world's true link strengths, run memory (RD-B02), learned hacking λ and
 * the hack target (E16, SR-24b), P14 steering and the IDA teacher. applyRunToTraits steps it; estimates call it with a
 * run-like (kind 'post', baseId, flopNeeded = ρ × the base's FLOP, post, recipe.exploit).
 */
export function postRunEnv(
  s: GameStateV2,
  run: Pick<RunFacts, 'id' | 'kind' | 'baseId' | 'flopNeeded' | 'grader' | 'teacherVersionId' | 'recipe' | 'post' | 'base'>,
  version: ModelVersion,
  x0: TraitVector,
  parent: ModelVersion | undefined,
  base: BaseModel | undefined,
): PostRunEnv {
  const post = run.post ?? version.design;
  const lineage = base?.lineage ?? 'L-unknown';
  const parentAl = parent ? alignOf(s, parent.id) : undefined;
  const blindSpots = parentAl ? [...parentAl.blindSpots] : [...(base?.blindSpots ?? [])];
  // CP3h: the engine's update reads the new version's TRUE level (graders outgrown, task length); the beliefs its
  // measured level (the player sees only measured / believed effects).
  const polT = policyOf(s, version);
  const polB = policyOf(s, version, true);
  const sg = runSignals(s, run, undefined, polB, true);
  const sgT = runSignals(s, run, undefined, polT);
  const om = runOmega(s, run);
  // Detection context: the new model as the stack meets it (the parent's traits and masks, the new level).
  const probe: AlignedVersion = { ...version, traitsTrue: x0, masks: parentAl ? parentAl.masks : emptyMasks(), blindSpots, beliefs: probeBeliefs(s, parentAl) };
  // Model v3 E7: a recipe steered by the R&D fleet adds hidden CoT pressure to the TRUE signals (not to sg, which the
  // predicted beliefs read).
  const sgTrue = steerS4(s) > 0 ? { ...sgT, S4: clamp01(sgT.S4 + steerS4(s)) } : sgT;
  const env = playerEnv(s, x0, sgTrue, om.growth, post, lineage, probe);
  env.omegaSafety = om.safety;
  env.memory = runMemoryOn(s, run); // RD-B02: P07 as frozen at launch
  // E16: learned hacking from the run's frozen suites, RL shares and ρ.
  const rh = runHack(s, { ...run, post }, polT);
  const rhB = runHack(s, { ...run, post }, polB, true);
  env.lh = rh.lambda;
  env.hackTarget = hackTargetOf(s, rh.h); // SR-24b: undetected hacking saturates within the run
  // P14 interp-guided training (E13): the white-box probes steer the run's trait growth away from what they read.
  const steer = probeSteer(s, probe);
  env.growthBy = steerGrowth(steer);
  const teacher = versionById(s, run.teacherVersionId);
  if (teacher && sameBaseFamily(s, teacher, base)) env.teacher = alignOf(s, teacher.id).traitsTrue; // teacher data within the base family (E06)
  return { env, probe, sg, om, rhB, steer };
}

/**
 * A finished run's new version (§3.5.4 update rule; safety's step, readFinishedRuns): sets its traitsTrue, masks, blindSpots
 * and (predicted) beliefs. Run weights ω (runOmega): base 1.0, continue 0.5, distill 0.4; a post-train 0.6 × (ρ/ρ_ref)^¼
 * on the edges and 0.6 for its safety training (model v3 E3). For base/continue runs it also (re)initialises the
 * BaseModel lineage.
 */
export function applyRunToTraits(s: GameStateV2, ctx: SystemCtx, run: RunFacts, version: ModelVersion): void {
  const base = findBase(s, version.baseId ?? run.baseId);
  const parent = versionById(s, version.parentVersionId);
  const parentAl = parent ? alignOf(s, parent.id) : undefined;
  // Until the step below sets them, a new version is its parent's (or its base's) state.
  const al = (s.player.safety.models[version.id] ??= { traitsTrue: { ...(parentAl?.traitsTrue ?? base?.traitsTrue ?? TRAIT_START) }, masks: parentAl ? copyRec(parentAl.masks) : emptyMasks(), blindSpots: [...(base?.blindSpots ?? [])], beliefs: probeBeliefs(s, parentAl) });
  const r: RunSubject = { s, ctx, run, version, base, parent, parentAl, al, lineage: base?.lineage ?? 'L-unknown' };
  if (run.kind === 'base' || run.kind === 'continue') applyBaseRun(r);
  else if (run.kind === 'distill') applyDistillRun(r);
  else applyPostRun(r);
}

/** What a run's trait step works on: the new version and its alignment, its parent and base. */
interface RunSubject {
  s: GameStateV2; ctx: SystemCtx; run: RunFacts; version: ModelVersion; base: BaseModel | undefined;
  parent: ModelVersion | undefined; parentAl: ModelAlign | undefined; al: ModelAlign; lineage: string;
}

/** A base or continued-pretraining run: the version starts on its base's traits and blind spots (the base's lineage is set first). */
function applyBaseRun({ s, ctx, run, base, parent, parentAl, al, lineage }: RunSubject): void {
  if (base) applyBaseToLineage(s, ctx, run, base);
  al.traitsTrue = { ...(base?.traitsTrue ?? TRAIT_START) };
  al.blindSpots = [...(base?.blindSpots ?? [])];
  al.masks = parentAl ? copyRec(parentAl.masks) : emptyMasks();
  al.beliefs = parent && parentAl ? predictBeliefs(s, parentAl.beliefs, base?.signals ? { ...zeroSignals(), ...base.signals } : runSignals(s, run), runOmega(s, run).growth, undefined, lineage, undefined, undefined, 0, predictedG(s, run), true, undefined, `inherit:${parent.id}`) : defaultBeliefs(s);
}

/** A distillation run: a new network on the teacher's outputs (distilledStart), then the E4 successor pull; no E06 (no
 *  shared initialisation with the teacher, Cloud 2025). */
function applyDistillRun({ s, ctx, run, version, base, al, lineage }: RunSubject): void {
  const teacher = versionById(s, run.teacherVersionId);
  const ta = teacher ? alignOf(s, teacher.id) : undefined;
  const x0 = pulledTraits(s, ctx, run, ta ? distilledStart(ta.traitsTrue) : base?.traitsTrue ?? TRAIT_START, version.id, 'new'); // AF2: a new network
  const sg = runSignals(s, run);
  const om = runOmega(s, run);
  const env = playerEnv(s, x0, sg, om.growth, undefined, lineage, undefined, version.G);
  env.omegaSafety = om.safety;
  al.traitsTrue = stepTraits(x0, env);
  al.blindSpots = ta ? [...ta.blindSpots] : [...(base?.blindSpots ?? [])];
  al.masks = ta ? copyRec(ta.masks) : emptyMasks();
  al.beliefs = ta && teacher ? predictBeliefs(s, distilledBeliefs(ta.beliefs, s.time.day, `inherit:${teacher.id}`), sg, om.growth, undefined, lineage, om.safety, undefined, 0, predictedG(s, run), false, undefined, `inherit:${teacher.id}`) : defaultBeliefs(s);
}

/** A post-training run: the parent's traits (or the base's) through the run's environment, the CoT-pressure masks, the
 *  predicted beliefs, the P14 Goodhart masks and the detectors the run trained against. */
function applyPostRun(r: RunSubject): void {
  const { s, ctx, run, version, base, parent, parentAl, al, lineage } = r;
  const post = run.post ?? version.design;
  const x0 = pulledTraits(s, ctx, run, parentAl?.traitsTrue ?? base?.traitsTrue ?? TRAIT_START, version.id, base); // E4 successor pull (AF2: full within the base family)
  // CP3h: the engine's update reads the new version's TRUE level (graders outgrown, task length); the beliefs its
  // measured level (the player sees only measured / believed effects).
  const { env, probe, sg, om, rhB, steer } = postRunEnv(s, run, version, x0, parent, base);
  al.traitsTrue = stepTraits(x0, env);
  if (env.eaMult !== 1) setFlag(s, `e25.${lineage}`, s.time.day);
  al.blindSpots = parentAl ? [...parentAl.blindSpots] : [...(base?.blindSpots ?? [])];
  al.masks = parentAl ? copyRec(parentAl.masks) : emptyMasks();
  // CoT-pressured runs hide, not heal: COT mask on RH and CONCEAL +0.3 (§3.3.2 G).
  if (post.cot === 'pressured') {
    for (const tr of ['RH', 'CONCEAL'] as TraitId[]) {
      const mk = (al.masks[tr] ??= {});
      mk.COT = clamp01(1 - (1 - (mk.COT ?? 0)) * 0.7);
    }
  }
  const parentBeliefs = parentAl?.beliefs ?? defaultBeliefs(s);
  const predict = (kShift = 0) => predictBeliefs(s, parentBeliefs, sg, om.growth, post, lineage, om.safety, steerGrowth(probeSteer(s, probe, true)), rhB.lambda, predictedG(s, run), false, env.memory, parent ? `inherit:${parent.id}` : 'prior', PREDICT_SD_FLOOR, probe, rhB.h, kShift);
  al.beliefs = predict();
  al.kProbe = kProbeOf(s, post, parentBeliefs, al.beliefs, predict);
  // P14 Goodhart: steering along the probes' directions masks the steered traits from the WB family (E24's masks).
  probeGoodhart(al, steer);
  trainAgainstDetectors(s, ctx.rng('safety'), version, post);
  // Heavy safety training asks for a deep look at the new model (a record for D3; no hidden audit reading).
  if (post.safety === 'heavy') s.player.safety.lookAsks.push({ day: s.time.day, versionId: version.id, traits: ['AF', 'SCHEME'], why: 'heavy', depth: LOOK_DEPTH.heavy });
}

/** The traits a run's methods act on (an edge into them is moderated by a method of the run): the lab knows their strength
 *  at scale only as a range, so the run's result on them cannot teach the lab about k (SPEC-DIALS §3.3). */
function methodTargeted(s: GameStateV2, post: PostDesign): Set<TraitId> {
  const bare = playerMods(s, { ...post, methods: [] }, 'believed');
  const withMethods = playerMods(s, post, 'believed');
  return new Set(EDGES.filter((e) => withMethods[e.id] !== bare[e.id]).map((e) => e.to));
}

/** DL6: what the run's release evaluation will be compared against to learn k: per difficulty trait no method of the run
 *  targets, the prediction at k̂ (`beliefs`' prior), its slope per unit of ln k (the prediction at k̂ ± K_SLOPE_STEP) and the
 *  parent belief's sd. Traits whose prediction does not move with k (no growth link that run) are left out. */
function kProbeOf(s: GameStateV2, post: PostDesign, parent: Record<TraitId, TraitBelief>, beliefs: Record<TraitId, TraitBelief>, predict: (kShift: number) => Record<TraitId, TraitBelief>): ModelAlign['kProbe'] {
  const skip = methodTargeted(s, post);
  const up = predict(K_SLOPE_STEP), dn = predict(-K_SLOPE_STEP);
  const by: NonNullable<ModelAlign['kProbe']>['by'] = {};
  for (const t of TRAIT_IDS) {
    if (!TRAIT_BY_ID[t].difficulty || skip.has(t)) continue;
    const d = (up[t].prior.est - dn[t].prior.est) / (2 * K_SLOPE_STEP);
    if (Math.abs(d) >= K_SLOPE_MIN) by[t] = { p: beliefs[t].prior.est, d, s: parent[t]?.sd ?? SD_MAX };
  }
  return { mu: worldKBelief(s).mu, by };
}

/** Goodhart: detectors explicitly trained against in this run (§3.5.6). P23: a faithful-CoT run's COT masks resist. */
function trainAgainstDetectors(s: GameStateV2, rng: RngLike, version: ModelVersion, post: PostDesign): void {
  for (const id of againstOf(post)) {
    const t = ownedInstrument(s, id);
    if (!t) continue;
    const covered = instrumentReads(t).filter((k) => coverageOf(t, k) >= 0.3);
    goodhartTrain(s, rng, version, id, covered, familyOf(t) === 'COT' ? 1 - cotResist(post.cot) : 1);
  }
}

/** Continual learning (§3.3.1 stream): trait drift at ω = 0.6/42 per day on the stream version. */
export function applyStreamDay(s: GameStateV2, v: ModelVersion): void {
  const a = alignOf(s, v.id);
  const base = findBase(s, v.baseId);
  // CP3h: the stream trains v itself (true level for the update, measured for the beliefs).
  const sg = postSignals(s, v.design, undefined, { policy: policyOf(s, v) });
  const sgB = postSignals(s, v.design, undefined, { policy: policyOf(s, v, true), believed: true });
  const lineage = base?.lineage ?? 'L-unknown';
  const env = playerEnv(s, a.traitsTrue, sg, 0.6 / 42, v.design, lineage, aligned(s, v));
  const ph = postHack(s, v.design, undefined, { policy: policyOf(s, v) });
  const phB = postHack(s, v.design, undefined, { policy: policyOf(s, v, true), believed: true });
  env.lh = ph.lambda; // E16: the stream trains on today's suites
  env.hackTarget = hackTargetOf(s, ph.h); // SR-24b: a stream day closes its ω share of the gap to h
  a.traitsTrue = stepTraits(a.traitsTrue, env);
  if (env.eaMult !== 1) setFlag(s, `e25.${lineage}`, s.time.day);
  // SR-06: the stream's beliefs widen by its day of training (predictBeliefs on the PUBLIC rule, scaled floor).
  const omDay = 0.6 / 42;
  a.beliefs = predictBeliefs(s, a.beliefs, sgB, omDay, v.design, lineage, omDay, undefined, phB.lambda, undefined, false, env.memory, 'stream', PREDICT_SD_FLOOR * Math.sqrt(omDay / OMEGA_KIND.post), aligned(s, v), phB.h);
}

/** IDA cycle (P18): ω = 0.4 × (ρ/ρ_ref)^¼ on the run's RL (its own share of the base's FLOP, runRho), then misalignment
 *  compounds × 1.1 (§3.5.4 run-type table). The cycle starts from the teacher's traits. */
export function applyIdaCycle(s: GameStateV2, v: ModelVersion, run: Pick<RunFacts, 'kind' | 'baseId' | 'flopNeeded' | 'grader' | 'recipe'>, teacher?: ModelVersion): void {
  const a = alignOf(s, v.id);
  if (teacher) a.traitsTrue = { ...alignOf(s, teacher.id).traitsTrue }; // the cycle starts from the teacher's traits
  const base = findBase(s, v.baseId);
  const rho = runRho(s, run);
  const sg = postSignals(s, v.design, undefined, { rho, policy: policyOf(s, v) });
  const env = playerEnv(s, a.traitsTrue, sg, OMEGA_KIND.ida * rlMovement(rho), v.design, base?.lineage ?? 'L-unknown', aligned(s, v));
  env.omegaSafety = OMEGA_KIND.ida;
  env.memory = runMemoryOn(s, run); // RD-B02: P07 as the IDA run froze it
  const ih = postHack(s, v.design, undefined, { rho, policy: policyOf(s, v) });
  env.lh = ih.lambda; // E16
  env.hackTarget = hackTargetOf(s, ih.h); // SR-24b
  const x = stepTraits(a.traitsTrue, env);
  for (const t of TRAIT_ORDER) if (t !== 'SA') x[t] = clamp01(x[t] * 1.1);
  a.traitsTrue = x;
}

/** Training results → traits (SPEC-HARM §2.12 step 2): every run finished since safety's cursor, in log order. Models
 *  log them at runs (order 40); safety reads them first thing in its daily step (safety/daily.ts, order 75: before
 *  today's safety results and readings), so a new model has its alignment entry the same day before anything reads it
 *  (a version made today stays in evaluation until then, models/evals.ts releaseEvals). */
export function readFinishedRuns(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  markRead(s, inp, 'runs');
  for (const e of inp.newRuns) applyFinishedRun(s, ctx, e);
}

/** One finished run: a new or continued base sets or steps its lineage (applyBaseToLineage); a post, distill or IDA run
 *  sets its version's alignment (applyRunToTraits), an IDA cycle (P18: RL graded by the teacher) then stepping it from
 *  the teacher's traits (applyIdaCycle: ω 0.4, misalignment × 1.1). */
function applyFinishedRun(s: GameStateV2, ctx: SystemCtx, e: FinishedRun): void {
  const run = e.run;
  if (run.kind === 'base' || run.kind === 'continue') {
    const b = findBase(s, e.resultId);
    if (b) applyBaseToLineage(s, ctx, run, b);
    return;
  }
  const v = versionById(s, e.resultId);
  if (!v) return;
  applyRunToTraits(s, ctx, run, v);
  const teacher = run.grader === 'teacher' ? versionById(s, run.teacherVersionId) : undefined;
  if (teacher) applyIdaCycle(s, v, run, teacher);
}

// ───────────────────────────── Misalignment of the labs ─────────────────────────────

/** TRUE Mis of a lab's best model (hidden; endings and epilogue only): the player's from its traits, an NPC lab's its m. */
export function labMisalignment(s: GameStateV2, labId: string): number {
  if (labId === PLAYER_ID) {
    const v = bestPlayerVersion(s);
    return v ? misalignment(alignOf(s, v.id).traitsTrue) : 0;
  }
  const r = labId === CHINA_ID ? s.china.lab : s.rivals.find((x) => x.core.id === labId);
  return r ? r.npc.m : 0; // an NPC lab's m (npc/risk.ts), not a trait graph
}

/** P_mis = σ((Mis − doomThreshold) / 0.06) (§5.2, v1 doom curve). Engine only. */
export function pMis(s: GameStateV2, mis: number): number {
  return 1 / (1 + Math.exp(-(mis - s.hidden.doomThreshold) / 0.06));
}

// ───────────────────────────── the traits' day (safety's step 2) ─────────────────────────────

const MASK_DECAY_DAILY = Math.pow(0.98, 12 / 365); // 2 %/month

/** The traits' own day (SPEC-HARM §2.12 step 2, after the training results): deployment signal S8, the stream day
 *  (continual learning), memory drift, mask decay. */
export function traitsDay(s: GameStateV2): void {
  setFlag(s, 'S8', Math.round(deploymentS8(s) * 1000) / 1000);
  const stream = s.player.models.stream;
  const sv = stream ? versionById(s, stream.versionId) : undefined;
  if (sv && sv.status !== 'retired') applyStreamDay(s, sv);
  if (memoryOn(s)) memoryDrift(s, sv);
  decayMasks(s);
}

/** Persistent memory on the internal fleet: goals propagate through notes (E22) even without weight updates [D] (not
 *  on the streamed version, which the stream day already moved). */
function memoryDrift(s: GameStateV2, streamed: ModelVersion | undefined): void {
  const iv = versionById(s, s.player.agents.capRoutine.versionId);
  if (!iv || iv === streamed) return;
  const ia = alignOf(s, iv.id);
  const w = linkStrength(s.hidden.links, 'E22');
  const mod = playerMods(s, iv.design).E22 ?? 1;
  ia.traitsTrue.SUCC = clamp01(ia.traitsTrue.SUCC + (0.6 / 365) * (1 - ia.traitsTrue.SUCC) * w * deploymentS8(s) * mod);
}

/** Masks decay 2 %/month on every live version; a mask below 0.001 is gone; a retired version keeps none. */
function decayMasks(s: GameStateV2): void {
  for (const v of s.player.models.versions) {
    if (v.status === 'retired') { clearMasks(s, v.id); continue; }
    for (const t of TRAIT_IDS) {
      const mk = alignOf(s, v.id).masks[t];
      if (!mk) continue;
      for (const f of Object.keys(mk) as ToolFamily[]) {
        const x = (mk[f] ?? 0) * MASK_DECAY_DAILY;
        if (x < 1e-3) delete mk[f];
        else mk[f] = x;
      }
    }
  }
}

/** Hidden sample of every lab's Mis — for record/end screen tests. */
export function allLabMis(s: GameStateV2): Record<string, number> {
  const out: Record<string, number> = { [PLAYER_ID]: labMisalignment(s, PLAYER_ID) };
  for (const r of s.rivals) out[r.core.id] = labMisalignment(s, r.core.id);
  out[CHINA_ID] = labMisalignment(s, CHINA_ID);
  return out;
}
