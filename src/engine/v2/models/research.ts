// Research projects (model v3 V2/V3: design/MODEL-V3.md §5, §6, §8; design/archive/V3-BUILD.md V2.2–V2.6, V3.4; content
// design/archive/TECH-TREE.md §6). Owner: WS1. One machine for capability and safety projects (design/safety/SPEC-RESEARCH.md
// §2.1–2.3, R3); the safety specifics are listed under "Safety projects" below.
//
// A project's life runs by itself (MODEL-V3 §5.3):
//   1 ideation      the project's science teams find candidates at (m_IDEAS × capacity)^λ per team-month of ideation
//                   work (m_IDEAS: AI labour in research ideas, departments/workfit.ts); taste does not change how many.
//                   Each candidate comes from the AI with probability s (its share of the ideas labour) or from the
//                   humans, and has the taste of that source, which sets its quality. It has a hidden true small-scale
//                   effect x (the project's per-world draw × a candidate factor) and a belief = x + noise (the team's
//                   mixture taste T = (1 − s)·T_human + s·T_AI lowers the noise). Once PICK_AT candidates exist the team tests the one with the best
//                   score μ + κσ (κ from the lab's risk policy); scientists keep ideating meanwhile (pool ≤ POOL_MAX, then a
//                   better find replaces the weakest).
//   2 small         experiment work at the AI Futures experiment CES X(c, ℓ) of the project's own experiment FLOP per day
//                   (c) and research-engineer labour (ℓ = (m_EXP × team-equivalents)^λ), both in fixed physical units (the
//                   leader lab's day-0 inputs per project = 1; data/v2/workTypes.ts). A noisy reading narrows the belief.
//                   Drop rule (RD-R06, dropRule): a score (μ + κσ) under DROP_FRAC × the prior mean drops the candidate
//                   only if something left in the pool scores better; otherwise it goes on.
//   3 scale test    the same CES; it reads the effect at test scale (x·1000^s) and the scale exponent s. Below
//                   SURVIVE_FRAC of the small-scale estimate (or the floor): dropped, again only if the pool holds better.
//   4 result        the final estimate band at the lab's latest base. Ideas and axes: the team gives up after MAX_DROPS
//                   dropped candidates in one attempt (weak candidates can be noise, so the odds stand) and the project
//                   can be reopened as speculative (a new attempt, its drop count back at 0).
//   5 adoption      the engineers build it in (team-weeks ∝ effect); then the TRUE effect enters its stack (models/
//                   stacks.ts; all of it at once, RD-E03), an axis's lever unlocks, a domain effect applies.
// Unlock projects (ideas and axes without a typed effect: SPEC-RESEARCH §2.1) run the same lifecycle on approaches.
// Whether the direction works is today's per-world draw (works(): node odds, paradigm draw); an approach is a candidate whose
// hidden x is around 1 in a working direction (CAND spread, so some approaches fail anyway) and around 0 in one that does not.
// There is one test stage (the scale share is folded into the small test, a sharp reading), then binary adoption: the lever
// unlocks and taste has changed only which approaches were tested. A clean pass at unit inputs takes the node's effortTM.
// Safety projects (SPEC-RESEARCH §2.1–2.3) run the same lifecycle. The node's output kind fixes the effect's unit:
// instrument (reliability 0–1), method (strength relative to the published effect), safeguard (stop rate 0–1); unlocks and
// a programme's version project (its follow-up: a Δ in logit units of its main item, the line law with the programme's r and n₀,
// as a capability line) is not. The prior is the published
// value `pub` (safetyPub: s0 × the programme's prior mean for instruments and safeguards, 1 otherwise), the direction works
// at the programme's odds, and each project draws its own "how well" (no programme efficacy). Stages are sequential and in
// months of work at reference inputs (T₁ split by SAF_STAGES: a clean pass at reference inputs takes T₁); their rates
// (safetyRates) come from inputs the wiring passes (safety's science taste, AI labour, engineers and compute per project:
// research does not call safety). The frontier test reads the effect itself (it is defined on the model it is built on).
// Sabotage by the safety AI staff (SPEC-RESEARCH §2.7, R6) runs through this lifecycle at odds safety writes daily as state
// (SafetyDept.sabotageOdds: per trait of the saboteur's tendencies; research sums them over the traits the project's
// output reads, so only work that would expose it is attacked). A candidate the safety scientists' AI proposed is, with
// odds p_dud, a dud (its truth a non-working draw, its belief drawn as for the honest one): it reads weak and is dropped,
// and a project of duds gives up "after three weak candidates", nothing found. Each test reading is AI-run with the
// candidate's AI share of its test work (`ai`); at its first AI-run reading the safety engineers' AI rigs it with odds
// p_rig, and then every AI-run reading of the candidate reads RIG_BETA standard errors high, so a weak candidate passes
// and is filed `rigged` with its estimate above its truth. Caught acts (either job) and uncaught duds go to the tamper
// log (research.tamper) for safety; the draws are hashes of the seed (no RNG stream moves). Each filed attempt carries its
// candidates by source (`tested`) and the passing one's source: the record that exposes sandbagging.
// A finished project goes to the finished-results log (research.finished, append-only; safety reads it through its
// cursor); a give-up too, and the node is failed: its programme (models/tree.ts safTargets) moves to its next project and reopens
// it as speculative only when it has nothing better. A project in its tests releases its scientists (releasesTeams).
// Lines repeat. Each line is a pool with returns r (V3 notes, derivation 1): the result that brings research input q (its
// team's taste × the ideas it batches) to a pool at state R has prior mean r_l·log₁₀((R + q)/R), so the line's stack is
// r_l·log₁₀ of its cumulative research input (AI Futures' SE = r·log₁₀ RS).
// Experiment FLOP is real: the experiments pool (plus idle training compute, R5) is shared by the projects in experiments
// (a full share each that has research engineers, RD-B08), and consumed while they run.
//
// Allocation without micromanagement (V2.5): capability science teams go down the priority list (teams wanted per
// project, best specialty first; a one-off idea in its tests releases its teams), then one pass of pairwise swaps that
// raise the total expected value (RD-A03 projectValue: expected OOM per day), then each spare team where it adds the most
// value (auto projects first) under PROJECT_MAX_TEAMS. Research engineers serve needs in the player's order (run
// operations → project experiments by priority → routine tuning), with optional caps; overflow flows down.
import {
  BELIEF_NOISE, CAND, UNLOCK_EFFORT_REFIT, DROP_FRAC, DUD_SD, EXP_NOISE, IDEA_DEFAULT_TM, IDEA_STAGES, LINE_FIT, LINE_START_INPUT, LINE_STAGES, MID_GAME_LINES, PRETRAIN_START_LINES, MAX_DROPS, PACE_BATCH,
  AUTO_RANK_W, DEFAULT_TEAMS_WANTED, PICK_AT, POOL_MAX, PROJECT_MAX_TEAMS, PROJECT_SD, RE_OPS, RE_FULL_PROJECT, RISK_KAPPA, SMALL_TO_TEST,
  SPECULATIVE, SURVIVE_FRAC, S_RANGE, S_READ_SD, TASTE_MEAN, TEST_READ_SD, ADOPT_TW, VALUE_PROXY, K_READ_SD, KAPPA_MAX, KAPPA_TIER, kappaMean, RIG_BETA,
} from '../../../data/v2/research';
import { PHI_FLOP_PER_H100E_DAY } from '../../../data/v2/calibration';
import { C_UNIT_FLOP_PER_DAY, RE_LABOUR_UNIT, RE_UNIT_HEADS } from '../../../data/v2/workTypes';
import { EFFORT_TM, PROJECT_BY_ID, TREE, lineNodeId, type EffortClass, type TreeNodeDef } from '../../../data/v2/tree';
import { AGENDA_BY_ID, PROGRAMMES, SAF_RE_ASK, SAF_STAGES, SERIOUS_CAP, type ProgrammeDef } from '../../../data/v2/agendas';
import { SAFETY_ITEM_BY_ID, publishedStrength } from '../../../data/v2/safetyItems';
import { COLUMN_DEPT } from '../../../data/v2/teams';
import { hash32 } from '../core/rng';
import { reCapacity, teamCapacity } from '../departments/capacity';
import type {
  Allocation, CapProjectState, CapResult, Candidate, FinishedSafetyResult, GameStateV2, InstrumentKind, ProdParams, ReNeed, SafetyOutputKind, StackKey, SystemCtx,
  TamperRecord, Team, TeamDept, TraitId,
} from '../types';
import { poolsOf } from '../compute/power';
import { Phi, Xces } from '../production/ces';
import { believedProd, observedScale } from '../production/believed';
import { aiTaste, believedTasteInputs, expFlopAllowed, humanTaste, researchMods, humanTasteMean, tasteLimitOf, teamTaste, workContext } from '../departments/workfit';
import { PARADIGM_BY_ID } from './paradigms';
import { evalM, evalStaffToday, evalsDay } from './evals';
import { addBelief, addIdea, diffusedLift, latestBaseFlop, researchG, STACK_KEYS, trainNow, stacksGEquiv } from './stacks';
import { lentTrainingH100e } from './runs';

const node = (id: string): TreeNodeDef | undefined => PROJECT_BY_ID[id];

/** A capability research project (a capability-column node that is not ★ and not a product placeholder). */
export const isCapProject = (n: TreeNodeDef | undefined): boolean => !!n && !!n.kind && COLUMN_DEPT[n.column] === 'cap' && !n.star;
/** A safety research project (SPEC-RESEARCH §2.1): a programme's node that is not ★, or a programme's follow-up. */
export const isSafetyProject = (n: TreeNodeDef | undefined): boolean => !!n && !!n.agenda && !n.paradigm && !n.star;

const PROGRAMME_BY_ID = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p])) as Record<string, ProgrammeDef>;
/** The programme a safety node belongs to. */
const programmeOf = (n: TreeNodeDef): ProgrammeDef => PROGRAMME_BY_ID[n.agenda as string];
/** What a safety project produces: its node's output, a follow-up's next result ('version': a Δ on the programme's main item). */
export const safetyKind = (n: TreeNodeDef): SafetyOutputKind => (n.followUp ? 'version' : n.output?.kind ?? 'unlock');
/** A project that repeats (never gives up, a result starts its next generation): capability lines, safety follow-ups. */
const repeats = (n: TreeNodeDef) => n.kind === 'line' || !!n.followUp;
/** A project whose ideas come from a pool with diminishing returns (the line law): capability lines and a programme's
 *  version projects. */
const isPooled = (n: TreeNodeDef) => n.kind === 'line' || !!n.followUp;
/** A programme's version pool (SPEC-RESEARCH §2.4): the capability line's law with the programme's r and n₀ (logit units). */
const versionPool = (n: TreeNodeDef): { r: number; n0: number } => ({ r: programmeOf(n).r, n0: programmeOf(n).n0 });
/** The pool a pooled project reads: a capability line's world pool, or a programme's version pool. */
const poolOf = (s: Pick<GameStateV2, 'hidden' | 'player'>, n: TreeNodeDef) => (n.followUp ? versionPool(n) : linePool(s, n));
/** The published value of a safety project's effect, in its output kind's unit (SPEC-RESEARCH §2.2): instrument and safeguard
 *  s0 × the programme's prior mean (its odds a/(a+b), the old efficacy prior's mean, so the mean world is unchanged);
 *  method 1 (the published effect, publishedStrength); unlock 1 (works as designed). A version project's prior is the line
 *  law (priorMean). */
export function safetyPub(n: TreeNodeDef): number {
  const o = n.output;
  if (!o || o.kind === 'unlock') return 1;
  return publishedStrength(o.item);
}

// ───────────────────────────── hidden draws (deterministic per world) ─────────────────────────────

const U = (s: GameStateV2, key: string) => (hash32(s.setup.seed, key) + 0.5) / 4294967297;
/** Standard normal from two hashes (Box–Muller). */
function Z(s: GameStateV2, key: string): number {
  const u1 = U(s, `${key}:a`);
  const u2 = U(s, `${key}:b`);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// ───────────────────────────── project parameters ─────────────────────────────

/** Stage work (team-months at unit inputs) and the scale test's FLOP share of the latest base (the scale the effect is
 *  measured at). Ideas and axes split their effortTM, the whole stage work (PICK_AT × idea + small + scale; RD-R07). Safety
 *  projects split their programme's T₁ (months of work at reference inputs) by SAF_STAGES: ideation of the PICK_AT
 *  candidates, the small test, the frontier test (at the frontier: testFrac 1), so a clean pass at reference inputs takes
 *  T₁ (SPEC-RESEARCH §2.3). */
export function stagesOf(n: TreeNodeDef): { idea: number; small: number; scale: number; testFrac: number } {
  if (n.kind === 'line') return LINE_STAGES;
  if (isSafetyProject(n)) {
    const T1 = programmeOf(n).T1;
    return { idea: (SAF_STAGES.idea * T1) / PICK_AT, small: SAF_STAGES.small * T1, scale: SAF_STAGES.val * T1, testFrac: 1 };
  }
  const E = (n.effortTM ?? IDEA_DEFAULT_TM) * (isUnlockProject(n) ? UNLOCK_EFFORT_REFIT : 1);
  return { idea: IDEA_STAGES.idea * E, small: IDEA_STAGES.small * E, scale: IDEA_STAGES.scale * E, testFrac: IDEA_STAGES.testFrac };
}

/** A line's pool in this world (V3 notes, derivation 1): returns r_l = rShare × the preset's r, and the research input
 *  before the start n₀ from the start effect per idea μ₁ = r_l·log₁₀(1 + 1/n₀). A mid-game line (MID_GAME_LINES: P24,
 *  Recurrent architectures) reads the n₀ stored in its tree state the day it opened (openMidGameLines, LABOUR-ROUND §7);
 *  before it opens, the mean start pool of the pretraining start lines. */
export function linePool(s: Pick<GameStateV2, 'hidden' | 'player'>, n: TreeNodeDef): { r: number; n0: number } {
  const v3 = s.hidden.timeline.v3;
  if (MID_GAME_LINES.includes(n.id)) {
    const r = linePoolAt(v3.r, n).r;
    const stored = s.player.tree[n.id]?.startPool;
    if (stored !== undefined) return { r, n0: stored };
    const ls = PRETRAIN_START_LINES.map((id) => node(id)).filter((l): l is TreeNodeDef => !!l);
    return { r, n0: ls.reduce((a, l) => a + linePool(s, l).n0, 0) / Math.max(1, ls.length) };
  }
  const pl = linePoolAt(v3.r, n);
  // Item A: the start pool is stockAgeYears of the line's own start input (the AIFM's initial research stock); 0 or no
  // measured input = n₀ from the first idea's mean.
  const age = v3.stockAgeYears ?? 0;
  const rate = (LINE_START_INPUT.year1[n.id] ?? 0) / LINE_START_INPUT.yearOverStart;
  return age > 0 && rate > 0 ? { r: pl.r, n0: age * rate } : pl;
}
/** linePool at the world's returns `worldR` (the preset's r), stateless (RD-X01). A mid-game line's n₀ is the mean start
 *  pool of the pretraining start lines (LABOUR-ROUND §7). */
export function linePoolAt(worldR: number, n: TreeNodeDef): { r: number; n0: number } {
  const r = Math.max(1e-6, (n.effect?.rShare ?? 0.1) * worldR);
  if (MID_GAME_LINES.includes(n.id)) {
    const ls = PRETRAIN_START_LINES.map((id) => node(id)).filter((l): l is TreeNodeDef => !!l);
    return { r, n0: ls.reduce((a, l) => a + freshN0(worldR, l), 0) / Math.max(1, ls.length) };
  }
  return { r, n0: freshN0(worldR, n) };
}
/** n₀ from the line's first idea's mean (a fresh pool). */
function freshN0(worldR: number, n: TreeNodeDef): number {
  const r = Math.max(1e-6, (n.effect?.rShare ?? 0.1) * worldR);
  const mu1 = Math.max(1e-9, (n.effect?.mean ?? 0) * LINE_FIT.mu);
  return 1 / (Math.pow(10, mu1 / r) - 1);
}
/** LABOUR-ROUND §7: the day a mid-game line opens (its prerequisites known), its n₀ is stored in its tree state: the mean over
 *  the open pretraining start lines of (n₀_l + pool_l): n₀_l = linePool(l).n0 (the line's start pool), pool_l =
 *  tree[l].cap.pool (the research input it gained since). Does nothing while none of the three is open. `known` = nodeKnown. */
export function openMidGameLines(s: GameStateV2, known: (id: string) => boolean): void {
  for (const id of MID_GAME_LINES) {
    const n = node(id);
    if (!n || s.player.tree[id]?.startPool !== undefined) continue;
    if (!(n.needs ?? []).every(known)) continue;
    const open = PRETRAIN_START_LINES.map((l) => node(l)).filter((l): l is TreeNodeDef => !!l && (l.needs ?? []).every(known));
    if (!open.length) continue;
    const n0 = open.reduce((a, l) => a + linePool(s, l).n0 + (s.player.tree[l.id]?.cap?.pool ?? 0), 0) / open.length;
    const st = (s.player.tree[id] ??= { status: 'researching', progress: 0, attempts: 1 });
    st.startPool = n0;
  }
}
/** RD-X01: THE line-rate law, one function for the player's lines (prior means, the expected flow) and the rivals'
 *  recipe parts (actors/rivalModel.ts recipeRates). A line with returns r at pool state M (research input n₀ + R) gains
 *  r·log₁₀((M + q)/M) OOM (expected, prior-mean units) from research input q; with q a day's input, its expected OOM per
 *  day. The stack is r·log₁₀(M/n₀), so dS/dR = r/(n₀·ln 10)·10^(−S/r) (AI Futures' SE = r·log₁₀ RS). */
export const lineRate = (r: number, M: number, q: number) => r * Math.log10((M + q) / M);
/** The pool after a gain of x OOM on a line of returns r: M ← M·10^(x/r) (the input that gain stands for). */
export const poolAfter = (r: number, M: number, x: number) => M * Math.pow(10, Math.max(0, x) / r);
/** Per-idea prior mean of a batch of b ideas of taste q at pool state R (research input since the start). */
export const poolMean = (pool: { r: number; n0: number }, R: number, q: number, b: number) =>
  lineRate(pool.r, pool.n0 + R, b * q) / Math.max(1, b);
/** Taste's lift on a one-off idea's mean: 1 + TASTE_MEAN·(1 − 1/T), ×0.9 for Solid teams, ×1.5 at most [D]. */
export const ideaTaste = (q: number) => 1 + TASTE_MEAN * (1 - 1 / Math.max(0.2, q));

/** Public prior mean of a candidate's small-scale effect per idea (project unit): lines read their pool at the candidate's
 *  position (default: the line's pool now) with its taste and batch; ideas and axes their prior × taste's lift. */
export function priorMean(s: GameStateV2, n: TreeNodeDef, c: Partial<Pick<Candidate, 'at' | 'q' | 'b'>> = {}, spec = 0): number {
  if (isPooled(n)) return poolMean(poolOf(s, n), c.at ?? s.player.tree[n.id]?.cap?.pool ?? 0, c.q ?? 1, c.b ?? 1);
  // An unlock's x is "works as designed" = 1: taste sharpens which approach is picked, it does not make the effect bigger.
  const pub = isSafetyProject(n) ? safetyPub(n) : (n.effect?.mean ?? 1);
  return pub * Math.pow(SPECULATIVE.mean, spec) * (isBinaryProject(n) ? 1 : ideaTaste(c.q ?? 1));
}

/** Base odds that the direction works in a world (paradigm prior, a safety programme's odds or node odds; lines and safety
 *  follow-ups always). */
export const baseOdds = (n: TreeNodeDef) =>
  (repeats(n) ? 1 : isSafetyProject(n) ? programmeOf(n).odds : n.paradigm ? (PARADIGM_BY_ID[n.id]?.prior ?? 1) : (n.odds ?? 1));
/** Odds of the current attempt (each speculative reopen halves them). */
export const attemptOdds = (n: TreeNodeDef, spec = 0) => baseOdds(n) * Math.pow(SPECULATIVE.odds, spec);

/** Hidden: does the direction work in this world on attempt 1 + spec? A paradigm's first attempt is the hidden paradigm
 *  draw from newGame; every other attempt hash32(seed, 'node:'+id[+':'+attempt]) against its odds (as v2's roll). */
function works(s: GameStateV2, n: TreeNodeDef, spec: number): boolean {
  if (repeats(n)) return true;
  const attempt = 1 + spec;
  if (n.paradigm && attempt <= 1) return s.hidden.paradigmSuccess[n.id] === true;
  const u = hash32(s.setup.seed, attempt <= 1 ? `node:${n.id}` : `node:${n.id}:${attempt}`) / 4294967296;
  return u < attemptOdds(n, spec);
}

/** Scale exponent below which a small-scale win does not survive the scale test (its effect at test scale falls
 *  under SURVIVE_FRAC of the small-scale one). */
export const S_SURVIVE = Math.log10(SURVIVE_FRAC) / Math.log10(SMALL_TO_TEST);

/** Hidden: a candidate's true effect at the scale test, its small-to-test exponent and its relative slope beyond the test
 *  scale. One idea: x·1000^s, slope κ. A batch of b ideas (lines at high research speed) keeps its survivors: the expected
 *  survivor-weighted factor E[1000^s; s ≥ s*] of the line's exponent prior and the survivors' mean exponent (the central
 *  limit of b independent ideas); the slope is independent of survival (survival reads the effect at test scale), so its
 *  mean is the node's kappaMean. */
export function atTest(n: TreeNodeDef, c: Pick<Candidate, 'b'>, truth: { x: number; s: number; k: number }): { xTest: number; s: number; k: number; batch: boolean } {
  const [mu, sd] = n.effect?.s ?? [0, 0];
  if (c.b <= 1) return { xTest: truth.x * Math.pow(SMALL_TO_TEST, truth.s), s: truth.s, k: truth.k, batch: false };
  const kBatch = kappaMean(n.effect?.par);
  if (sd <= 0) return { xTest: truth.x * Math.pow(SMALL_TO_TEST, truth.s), s: truth.s, k: kBatch, batch: false };
  const a = Math.log(SMALL_TO_TEST);
  const al = (S_SURVIVE - mu) / sd;
  const p = Math.max(1e-9, 1 - Phi(al));
  const factor = Math.exp(a * mu + (a * a * sd * sd) / 2) * Phi((mu + a * sd * sd - S_SURVIVE) / sd);
  const sEff = mu + (sd * Math.exp(-al * al / 2)) / Math.sqrt(2 * Math.PI) / p;
  return { xTest: truth.x * factor, s: Math.max(S_RANGE[0], Math.min(S_RANGE[1], sEff)), k: kBatch, batch: true };
}

/** Hidden truth of a candidate: small-scale effect x (project unit, the whole batch), small-to-test exponent s and relative
 *  slope κ beyond the test scale (0 unless the idea is in the node's paradigm tier). Recomputed from the seed, never stored
 *  (engine only). The per-world draw of the project's mean is keyed by generation. */
export function candidateTruth(s: GameStateV2, n: TreeNodeDef, st: CapProjectState, c: Candidate): { x: number; s: number; k: number } {
  const spec = st.spec ?? 0;
  const key = `${n.id}:${spec}:${c.k}`;
  const z = Z(s, `cx:${key}`);
  const [sm, ssd] = n.effect?.s ?? [0, 0];
  // Clamped [D]: no idea grows more than ×1.56 from small to test scale (the Transformer's s = 0.064, Gundlach, S_RANGE) or
  // fades faster than ×0.25 per OOM.
  const sx = Math.max(S_RANGE[0], Math.min(S_RANGE[1], sm + ssd * Z(s, `cs:${key}`)));
  // Beyond the test scale (SCALE-DIAG M1): a share `par` of the node's ideas is in the paradigm tier with κ = KAPPA_MAX ×
  // U(KAPPA_TIER); the rest are scale-invariant.
  const par = n.effect?.par ?? 0;
  const kx = par > 0 && U(s, `cp:${key}`) < par ? KAPPA_MAX * (KAPPA_TIER[0] + (KAPPA_TIER[1] - KAPPA_TIER[0]) * U(s, `ck:${key}`)) : 0;
  const pub = priorMean(s, n, c, spec);
  // A dud (R6: a sandbagged idea) is drawn as a direction that does not work.
  if (c.dud || !works(s, n, spec)) return { x: Math.sqrt(c.b) * pub * DUD_SD * z, s: sx, k: kx };
  const T = isBinaryProject(n) ? pub : projectDraw(pub, n.effect?.sd ?? PROJECT_SD, Z(s, `T:${n.id}:${spec}:${c.gen}`));
  return { x: candidateX(T, c.nov, z, c.b, Math.pow(SPECULATIVE.spread, spec)), s: sx, k: kx };
}

/** The per-world "how well" draw of a working direction (SPEC-RESEARCH §2.2): T = pub·exp(σZ − σ²/2), mean pub. */
export const projectDraw = (pub: number, sd: number, z: number) => pub * Math.exp(sd * z - (sd * sd) / 2);
/** A candidate's hidden effect around the project's draw T: b·T·(CAND.mean0 + CAND.meanNov·nov) + √b·T·(CAND.sd0 +
 *  CAND.sdNov·nov)·spread·z (mean T·b over a uniform novelty: CAND.mean0 + CAND.meanNov/2 = 1). */
export const candidateX = (T: number, nov: number, z: number, b = 1, spread = 1) =>
  b * T * (CAND.mean0 + CAND.meanNov * nov) + Math.sqrt(b) * T * (CAND.sd0 + CAND.sdNov * nov) * spread * z;

// ───────────────────────────── capacities and taste ─────────────────────────────



/** Science teams of the capabilities department. */
export const capSciTeams = (s: GameStateV2) => s.player.teams.filter((t) => t.role === 'sci' && t.dept === 'cap');
/** Capabilities research engineers, team-equivalents. */
export const capReCapacity = (s: GameStateV2) => s.player.teams.reduce((a, t) => a + (t.role === 're' && t.dept === 'cap' ? reCapacity(t) : 0), 0);

/** Capacity and taste of a project's science teams. q = the mixture mean T = (1 − s)·T_human + s·T_AI (departments/workfit.ts
 *  teamTaste), capacity-weighted; 1 = a Strong team without AI. qh, qa and s are its parts: the humans' taste (capacity-
 *  weighted), the AI's, and the AI's share of the ideas, from which each candidate draws its source (newCandidate). */
export interface SciTaste { cap: number; q: number; qh?: number; qa?: number; s?: number }
export function sciTasteOf(s: GameStateV2, id: string, teams: Team[], inp: { sdAI: number; sAI: number; m2b: number; tl: number; star?: number }): SciTaste {
  const n = node(id);
  if (!n) return { cap: 0, q: 1 };
  // LABOUR-ROUND §6.2: the stars lift capability research ideas only (not unlock trials, not safety projects).
  const star = inp.star ?? (isCapProject(n) && !isUnlockProject(n) ? humanTasteMean(s) : 1);
  const qa = aiTaste(inp.sdAI, inp.m2b, inp.tl);
  let cap = 0;
  let qw = 0;
  let hw = 0;
  for (const t of teams) {
    if (t.projectId !== id || t.role !== 'sci') continue;
    const c = teamCapacity(t, n.column);
    cap += c;
    qw += c * teamTaste(0, inp.sdAI, inp.sAI, inp.m2b, star, inp.tl);
    hw += c * humanTaste(0, inp.m2b, star);
  }
  return cap > 0 ? { cap, q: qw / cap, qh: hw / cap, qa, s: inp.sAI } : { cap, q: 1 };
}
export function sciOn(s: GameStateV2, id: string, teams = s.player.teams): SciTaste {
  const wc = workContext(s);
  return sciTasteOf(s, id, teams, { sdAI: wc.sdAI, sAI: wc.sAI, m2b: s.hidden.timeline.prod.m2b, tl: tasteLimitOf(s.hidden.timeline) });
}

/** UB-2: sciOn for readouts: the same capacity (fact) with the believed taste (departments/workfit.ts
 *  believedTasteInputs: the frontier-research AI staff's measured fit, the believed taste spread) in place of the true. */
export function believedSciOn(s: GameStateV2, id: string, teams = s.player.teams): SciTaste {
  return sciTasteOf(s, id, teams, believedTasteInputs(s));
}

/** A project's experiment inputs as the next research day gives them: its research-engineer team-equivalents from the
 *  allocation that day runs (reAllocation, EFFECTIVE team-equivalents; a project not yet in experiments is read at
 *  reIfJoined: at least a full project's RE_FULL_PROJECT, what it gets when its test starts if engineers are free), its
 *  experiment compute c (a full project's share of FLOP, which goes by need, RD-B08; yesterday's unit project), labour
 *  ℓ = (re ÷ RE_LABOUR_UNIT)^λ (L5: m_EXP is in the pool already) and CES throughput X (0 for a test with no research
 *  engineers: it waits for them). */
export function projectExpInputs(s: GameStateV2, id: string, alloc: Pick<ReAllocation, 'perProject' | 're' | 'total'> = reAllocation(s)): { re: number; reEval: number; cc: number; l: number; X: number } {
  const P = s.hidden.timeline.prod;
  const x = s.player.research.last?.x;
  const testing = !!s.player.tree[id]?.cap?.test;
  const re = alloc.perProject.get(id) ?? 0;
  const reEval = re > 0 || testing ? re : reIfJoined(alloc);
  const cc = (x?.c ?? 0) * (RE_FULL_PROJECT / RE_LABOUR_UNIT);
  const l = expLabour(P.lam, 1, reEval, RE_LABOUR_UNIT);
  return { re, reEval, cc, l, X: cc > 0 && reEval > 0 ? Xces(P, cc, l) : 0 };
}

/** RD-B18 (B31): the one capability-project ETA, in days, that every readout and preview uses. Ideation to PICK_AT
 *  candidates at the science teams' rate (as stepProject: (m_IDEAS × capacity)^λ × speed over the ideation
 *  stage's team-months, a line's batch), then the test stages at the project's experiment inputs (projectExpInputs).
 *  `sci` previews other staffing (default: the teams on it). 0 for a project past its tests; Infinity = stalled.
 *  RF-R4 (a readout, never the hidden draw): the believed production parameters (production/believed.ts) at the project's
 *  inputs, scaled to the lab's observed experiment throughput (observedScale), so the ETA's level is what the lab's
 *  experiments did and only the step to the project's inputs or other staffing is a belief. */
export function capEta(s: GameStateV2, id: string, sci: { cap: number; q: number } = believedSciOn(s, id)): { ideation: number; experiments: number; eta: number } {
  const n = node(id);
  const ts = s.player.tree[id];
  const st = ts?.cap;
  if (!n || ts?.status === 'known' || ts?.status === 'failed' || !takesTeams(st)) return { ideation: 0, experiments: 0, eta: 0 };
  const P = believedProd(s).mid;
  const x = s.player.research.last?.x;
  const sg = stagesOf(n);
  const b = 1; // RD-R08: every candidate is one idea (the flow runs at the same rates)
  const speed = researchMods(s).speed;
  // The project's experiment CES at its inputs (projectExpInputs' compute; labour at the believed λ), believed, scaled to observed.
  const { cc, reEval } = projectExpInputs(s, id);
  const X = cc > 0 && reEval > 0 ? Xces(P, cc, expLabour(P.lam, 1, reEval, RE_LABOUR_UNIT)) * observedScale(s, speed) : 0; // L5: reEval is effective
  const ideaPerDay = sci.cap > 0 ? (Math.pow(Math.max(1, x?.mIdeas ?? 1) * sci.cap, P.lam) * speed) / (sg.idea * b * 30) : 0;
  const workPerDay = X > 0 ? (X * speed * Math.sqrt(RE_LABOUR_UNIT)) / 30 : 0;
  const t = st?.test;
  const ideation = t ? 0 : ideaPerDay > 0 ? Math.max(0, PICK_AT - (st?.cands.length ?? 0) - (st?.idea ?? 0)) / ideaPerDay : Infinity;
  const left = t ? Math.max(0, t.workNeed - t.work) + (st?.stage === 'small' && !isUnlockProject(n) ? sg.scale * t.c.b : 0) : (sg.small + sg.scale) * b;
  const experiments = workPerDay > 0 ? left / workPerDay : Infinity;
  return { ideation, experiments, eta: ideation + experiments };
}

/** RD-B18 (B31): a project's work in the units the engine runs, one readout for every view: capability projects in
 *  team-months at unit inputs (ideation of PICK_AT candidates by science teams; the two test stages by research
 *  engineers and experiment compute); a safety project in months of work at reference inputs (its programme's T₁ split
 *  into ideation and tests, stagesOf); any other project in team-months at research speed 1 (√ capacity). */
export function effortOfNode(n: TreeNodeDef): { sci: number; exp: number; unit: 'team-months' | 'months' } {
  if (isCapProject(n)) {
    const sg = stagesOf(n);
    return { sci: PICK_AT * sg.idea, exp: sg.small + sg.scale, unit: 'team-months' };
  }
  if (isSafetyProject(n)) {
    const sg = stagesOf(n);
    return { sci: PICK_AT * sg.idea, exp: sg.small + sg.scale, unit: 'months' };
  }
  return { sci: n.effortTM ?? EFFORT_TM[n.effort ?? 'M'], exp: 0, unit: 'team-months' };
}
/** The size class shown for a node's work (S ≤ 6, M ≤ 12, L ≤ 24 team-months, else XL), from effortOfNode; a research
 *  line's class is its agenda's (data/v2/tree.ts, from T₁). */
export function effortClassOf(n: TreeNodeDef): EffortClass {
  const e = effortOfNode(n);
  if (e.unit === 'months') return n.effort ?? 'M';
  const tm = e.sci + e.exp;
  return tm <= 6 ? 'S' : tm <= 12 ? 'M' : tm <= 24 ? 'L' : 'XL';
}

// ───────────────────────────── state ─────────────────────────────

/** A fresh project state (generation 1, ideation). */
export const freshCap = (spec = 0): CapProjectState => ({ stage: 'ideation', gen: 1, idea: 0, cands: [], drops: 0, next: 1, ...(spec ? { spec } : {}) });

/** The project's state, created on first use (status 'researching'). */
export function capState(s: GameStateV2, id: string): CapProjectState {
  const p = s.player;
  let st = p.tree[id];
  if (!st || (st.status !== 'researching' && st.status !== 'failed')) st = p.tree[id] = { status: 'researching', progress: 0, attempts: 1 };
  st.cap ??= freshCap();
  return st.cap;
}

/** Stages in which a project uses science teams. */
export const takesTeams = (st: CapProjectState | undefined) => !st || st.stage === 'ideation' || st.stage === 'small' || st.stage === 'scale';

/** An unlock project (an idea or axis without a typed effect: RL focus nodes, options, features' nodes): its candidates are
 *  approaches that work or do not (binary adoption, no effect band); one test stage of the small and scale work together. */
export const isUnlockProject = (n: TreeNodeDef | undefined): boolean => !!n && isCapProject(n) && n.kind !== 'line' && !hasTypedEffect(n);
/** A project whose result is binary (works as designed or not; one test stage, no effect band): capability and safety
 *  unlocks. */
export const isBinaryProject = (n: TreeNodeDef | undefined): boolean =>
  isUnlockProject(n) || (!!n && isSafetyProject(n) && safetyKind(n) === 'unlock');
/** Science teams' work per day on a project (team-months at unit inputs: (m_IDEAS × capacity)^λ × speed / 30; taste sets
 *  quality, not how fast the work goes). */
export const sciWorkRate = (lam: number, mIdeas: number, sci: { cap: number }, speed: number) =>
  sci.cap > 0 ? (Math.pow(Math.max(1e-12, mIdeas * sci.cap), lam) * speed) / 30 : 0;
/** A project's experiment labour ℓ = (m_EXP × research engineers ÷ unit)^λ, the labour input of the experiment CES, for
 *  engineers `re` in the caller's units (`unit` of them make one labour unit: capability team-equivalents ÷ RE_LABOUR_UNIT;
 *  safety heads ÷ HEADS_PER_LABOUR_UNIT). One function for both departments (safetyRates). */
export const expLabour = (lam: number, mExp: number, re: number, unit: number) => Math.pow(Math.max(1e-12, (mExp * re) / unit), lam);
/** RD-R02a: safety research-engineer heads (the safety needs list's unit) in one experiment-labour unit (RE_LABOUR_UNIT
 *  team-equivalents of RE_UNIT_HEADS heads; departments/capacity.ts reCapacity). */
export const HEADS_PER_LABOUR_UNIT = RE_LABOUR_UNIT * RE_UNIT_HEADS;

/** A safety project's inputs for one day, gathered by the safety side (safety/lineProjects.ts safProjectInputs) and passed
 *  in by the wiring (research does not call safety, design/ARCHITECTURE.md): the science teams' capacity and taste, the
 *  safety AI labour multiplier on ideas, the project's experiment-labour factor over the safety slot's (kLine), and its
 *  effective engineers (heads) and experiment FLOP per day from the safety needs list. */
export interface SafProjectInputs { sci: SciTaste; mIdeas: number; kLine: number; re: number; flop: number; aiRe: number }
/** A safety project's stage rates in months of stage work per day (each 1/30 at reference inputs) and its experiment inputs
 *  in reference units: ideation (m_ideas × capacity ÷ SERIOUS_CAP)^λ × speed ÷ 30 (sciWorkRate, as capability), candidates
 *  per day = that ÷ one candidate's ideation work; tests X(c, ℓ) × speed ÷ (30 X_ref) with c = FLOP ÷ (the programme's
 *  computeNeed × C_UNIT_FLOP_PER_DAY), ℓ = (kLine × engineers ÷ HEADS_PER_LABOUR_UNIT)^λ, X_ref = X(1, SAF_RE_ASK^λ)
 *  (RD-R02a; moved from safety/lineProjects.ts lineRates, R3). */
export interface SafRates { sci: number; ideasPerDay: number; exp: number; c: number; l: number; X: number }
export function safetyRates(P: ProdParams, speed: number, n: TreeNodeDef, x: SafProjectInputs): SafRates {
  const sci = sciWorkRate(P.lam, x.mIdeas, { cap: x.sci.cap / SERIOUS_CAP }, speed);
  const c = x.flop / (programmeOf(n).computeNeed * C_UNIT_FLOP_PER_DAY);
  const l = expLabour(P.lam, x.kLine, x.re, HEADS_PER_LABOUR_UNIT);
  const X = x.re > 0 && x.flop > 0 ? Xces(P, Math.max(1e-12, c), l) : 0;
  const Xref = Xces(P, 1, Math.pow(SAF_RE_ASK, P.lam));
  return { sci, ideasPerDay: sci / stagesOf(n).idea, exp: (X * speed) / (30 * Xref), c, l, X };
}
/** Days to a safety project's result at stage rates `r` (ideation of the candidates still missing, then the test work
 *  left); a project with no state is priced as a clean pass. Infinity = stalled. */
export function safetyEta(n: TreeNodeDef, st: CapProjectState | undefined, r: Pick<SafRates, 'ideasPerDay' | 'exp'>): number {
  const sg = stagesOf(n);
  const t = st?.test;
  const ideation = t ? 0 : r.ideasPerDay > 0 ? Math.max(0, PICK_AT - (st?.cands.length ?? 0) - (st?.idea ?? 0)) / r.ideasPerDay : Infinity;
  const left = t ? Math.max(0, t.workNeed - t.work) + (st?.stage === 'small' && !isBinaryProject(n) ? sg.scale : 0) : sg.small + sg.scale;
  return ideation + (r.exp > 0 ? left / r.exp : Infinity);
}
// ───────────────────────────── allocation: scientists (V2.5) ─────────────────────────────

/** The id a project's teams wanted (and auto flag) are kept under: a safety project's is its programme's follow-up node. */
export const wantKey = (id: string): string => { const n = node(id); return n && isSafetyProject(n) ? lineNodeId(n.agenda as NonNullable<TreeNodeDef['agenda']>) : id; };
/** B4: whether a project's teams wanted is "auto". */
export const wantIsAuto = (s: GameStateV2, id: string) => !!s.player.research.wantAuto?.includes(id);
/** Teams wanted for a project (default 1; an auto project asks for 1 in the first pass and takes spare teams after). */
export const teamsWanted = (s: GameStateV2, id: string) => Math.max(0, Math.min(PROJECT_MAX_TEAMS, Math.round(s.player.research.want[id] ?? DEFAULT_TEAMS_WANTED)));

/** RD-A03 (CAP-08): a one-off idea (typed effect, not a line) in its small or big test releases its science teams: new
 *  candidates only matter after a drop, so the teams go elsewhere (lines keep ideating). An unlock project does the same,
 *  and so does a safety project (pipelining, SPEC-RESEARCH §2.4: the programme offers its next project); a programme's
 *  version project keeps ideating like a line. */
export const releasesTeams = (n: TreeNodeDef | undefined, st: CapProjectState | undefined): boolean =>
  !!n && !isPooled(n) && (st?.stage === 'small' || st?.stage === 'scale');

/** Lab-wide inputs of the planner's value (read once per plan): m_IDEAS, research speed and the unit throughput X (a line's
 *  batch). */
function valueEnv(s: GameStateV2) {
  const x = s.player.research.last?.x;
  return { mIdeas: Math.max(1e-12, x?.mIdeas ?? 1), speed: researchMods(s).speed, X: x?.X ?? 1 };
}

/** Each team's taste (as sciOn: the human/AI mixture mean on the AIFM taste distribution; 1 = a Strong team without AI). */
function tasteOf(s: GameStateV2): (t: Team) => number {
  const wc = workContext(s);
  const m2b = s.hidden.timeline.prod.m2b;
  const tl = tasteLimitOf(s.hidden.timeline);
  const star = humanTasteMean(s);
  return () => teamTaste(0, wc.sdAI, wc.sAI, m2b, star, tl);
}

/** A result's value in lab-wide software OOM: a stack effect's OOM (with its `also` stacks); a domain effect's OOM ×
 *  VALUE_PROXY.domainOom; a data effect VALUE_PROXY.unlock × its size multiplier [D]. */
const valueOom = (n: TreeNodeDef, x: number) =>
  n.effect?.stack ? oomOf(n, x) : n.effect?.domains ? oomOf(n, x) * VALUE_PROXY.domainOom : Math.abs(x) * VALUE_PROXY.unlock;

/** RD-A03 (CAP-08): a project's term in the science-team planner, the expected value it delivers per day (lab-wide
 *  software OOM; VALUE_PROXY for domain, data and unlock effects [D]) as a function of the science capacity C on it and
 *  the teams' capacity-weighted taste q. Ideation runs at (m_IDEAS·C)^λ × speed per team-month of ideation work (q sets
 *  the ideas' quality, not their number), as stepProject runs it:
 *  - a line: candidates per day × the pool's prior mean of a batch (each result is tested and adopted);
 *  - a one-off idea in ideation: candidates per day ÷ PICK_AT (one result per PICK_AT candidates) × the attempt's odds ×
 *    the prior mean (taste lifts it); in its small or big test 0 (releasesTeams);
 *  - an unlock is a one-off idea whose result is worth VALUE_PROXY.unlock (valueOom of an effect with no stack).
 *  m_IDEAS and speed are lab-wide (they scale every term alike); they are in so that the value is in real units. */
export function projectValue(s: GameStateV2, id: string, env = valueEnv(s)): (cap: number, q: number) => number {
  const n = node(id);
  const st = s.player.tree[id]?.cap;
  if (!n || !isCapProject(n) || releasesTeams(n, st) || st?.stage === 'adopting' || st?.stage === 'failed') return () => 0;
  const lam = s.hidden.timeline.prod.lam;
  const work = (cap: number) => (cap > 0 ? (Math.pow(env.mIdeas * cap, lam) * env.speed) / 30 : 0);
  const spec = st?.spec ?? 0;
  const odds = attemptOdds(n, spec);
  const sg = stagesOf(n);
  if (n.kind === 'line') {
    // RD-R08: one idea per candidate; the flow runs the same ideas in expectation.
    return (cap, q) => (cap > 0 ? (work(cap) / sg.idea) * valueOom(n, priorMean(s, n, { q })) : 0);
  }
  return (cap, q) => (cap > 0 ? (work(cap) / (sg.idea * PICK_AT)) * odds * valueOom(n, priorMean(s, n, { q }, spec)) : 0);
}

/** Value of an assignment: Σ over projects of projectValue at the capacity and taste the teams give it (expected OOM per
 *  day). */
export function assignmentValue(s: GameStateV2, projects: string[], teams: { t: Team; p: string | undefined }[]): number {
  const env = valueEnv(s);
  const taste = tasteOf(s);
  let v = 0;
  for (const id of projects) {
    const n = node(id);
    if (!n) continue;
    let cap = 0;
    let qw = 0;
    for (const x of teams) {
      if (x.p !== id) continue;
      const c = teamCapacity(x.t, n.column);
      cap += c;
      qw += c * taste(x.t);
    }
    v += projectValue(s, id, env)(cap, cap > 0 ? qw / cap : 1);
  }
  return v;
}

/** "adds ~x% to this project's yearly gain": what a team adds to its project's expected value (player language). */
function gainText(withT: number, without: number): string {
  if (without > 1e-15) {
    const x = withT / without - 1;
    return `adds ~${x < 0.01 ? '<1' : Math.round(100 * x)}% to this project's yearly gain`;
  }
  return withT > 0 ? "carries all of this project's yearly gain" : 'adds nothing to this project for now';
}

/** A project's term in the science-team planner: expected value per day as a function of science capacity and taste. */
export type ProjectValueFn = (cap: number, q: number) => number;

/** Deterministic assignment of one department's science teams to its ready projects (in priority order). Returns the
 *  team → project map and why each team is there; teams placed by hand stay. Pure (does not mutate the state).
 *  RD-A03: the priority list and teams wanted are the player's controls; value (projectValue, expected OOM per day)
 *  decides the swaps and the spare teams. A one-off idea in its tests releases its teams (releasesTeams).
 *  RD-R03: safety science teams use the same planner (`dept` 'saf') with the caller's value proxy (models/tree.ts
 *  safProjectValue: chance it works × the line's weight); with nothing ready they stay idle. */
export function planAssignment(s: GameStateV2, ready: string[], dept: TeamDept = 'cap', valueOf?: (id: string) => ProjectValueFn, autoIds?: ReadonlySet<string>): Map<string, { p?: string; why: string }> {
  const out = new Map<string, { p?: string; why: string }>();
  // A safety project's teams wanted and auto flag are its programme's (kept under the follow-up node's id); programmes the
  // player has not ranked are auto (autoIds).
  const isAuto = (id: string) => !!autoIds?.has(id) || wantIsAuto(s, wantKey(id));
  const wantOf = (id: string) => teamsWanted(s, wantKey(id));
  const all = dept === 'cap' ? capSciTeams(s) : s.player.teams.filter((t) => t.role === 'sci' && t.dept === dept);
  const manual = all.filter((t) => t.manual && t.projectId && ready.includes(t.projectId));
  for (const t of manual) out.set(t.id, { p: t.projectId, why: 'Placed by hand' });
  const pool = all.filter((t) => !out.has(t.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const count = new Map<string, number>(ready.map((id) => [id, manual.filter((t) => t.projectId === id).length]));
  const released = new Set(ready.filter((id) => releasesTeams(node(id), s.player.tree[id]?.cap)));
  const left = [...pool];
  // Why each placed team is there (the value part is added at the end, on the final assignment).
  const kind = new Map<string, string>();
  // 1. Down the list: each project up to its teams wanted, best specialty match (then capacity) first.
  ready.forEach((id, rank) => {
    if (released.has(id)) return;
    const n = node(id) as TreeNodeDef;
    const auto = isAuto(id);
    let need = (auto ? DEFAULT_TEAMS_WANTED : wantOf(id)) - (count.get(id) ?? 0);
    while (need > 0 && left.length) {
      left.sort((a, b) => teamCapacity(b, n.column) - teamCapacity(a, n.column) || (a.id < b.id ? -1 : 1));
      const t = left.shift() as Team;
      out.set(t.id, { p: id, why: '' });
      kind.set(t.id, `Priority ${rank + 1}: ${n.name} ${auto ? 'is on auto (first team)' : `wants ${wantOf(id)} team${wantOf(id) === 1 ? '' : 's'}`}`);
      count.set(id, (count.get(id) ?? 0) + 1);
      need--;
    }
  });
  // 2. One improvement pass: swap two teams on different projects when that raises the total expected value.
  //    Capacities and tastes are precomputed; each row's term is recomputed only for the two projects a swap touches
  //    (the same ordered sum), the total re-added in row order.
  const placed = pool.filter((t) => out.get(t.id)?.p);
  const ents = all.map((t) => out.get(t.id));
  const env = valueEnv(s);
  const tq = all.map(tasteOf(s));
  const capRows: { id: string; cap: number[]; f: (cap: number, q: number) => number }[] = [];
  for (const id of ready) {
    const n = node(id);
    if (n) capRows.push({ id, cap: all.map((t) => teamCapacity(t, n.column)), f: valueOf ? valueOf(id) : projectValue(s, id, env) });
  }
  const sums = (row: (typeof capRows)[number], skip = -1) => {
    let cap = 0;
    let qw = 0;
    for (let k = 0; k < ents.length; k++) if (k !== skip && ents[k]?.p === row.id) { cap += row.cap[k]; qw += row.cap[k] * tq[k]; }
    return { cap, q: cap > 0 ? qw / cap : 1 };
  };
  const term = (row: (typeof capRows)[number], skip = -1) => {
    const x = sums(row, skip);
    return row.f(x.cap, x.q);
  };
  const terms = capRows.map((r) => term(r));
  const total = () => {
    let v = 0;
    for (const x of terms) v += x;
    return v;
  };
  const retouch = (p1: string | undefined, p2: string | undefined) => {
    for (let r = 0; r < capRows.length; r++) if (capRows[r].id === p1 || capRows[r].id === p2) terms[r] = term(capRows[r]);
  };
  let before = placed.length > 1 ? total() : 0;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = out.get(placed[i].id) as { p?: string; why: string };
      const b = out.get(placed[j].id) as { p?: string; why: string };
      if (a.p === b.p) continue;
      const pa = a.p;
      const pb = b.p;
      a.p = pb;
      b.p = pa;
      retouch(pa, pb);
      const after = total();
      if (after > before * (1 + 1e-9)) {
        before = after;
        kind.set(placed[i].id, `Swapped onto ${node(a.p as string)?.name}: a better fit`);
        kind.set(placed[j].id, `Swapped onto ${node(b.p as string)?.name}: a better fit`);
      } else {
        b.p = a.p;
        a.p = pa;
        retouch(pa, pb);
      }
    }
  }
  // 3. Leftovers: each spare team where it adds the most expected value (× AUTO_RANK_W per rank), auto projects first,
  //    then any project under PROJECT_MAX_TEAMS; where none gains (every project full or released), idle.
  const rowOf = new Map(capRows.map((r) => [r.id, r]));
  for (const t of left) {
    const k = all.indexOf(t);
    let best: (typeof capRows)[number] | undefined;
    let bestGain = 0;
    for (const autosFirst of [true, false]) {
      for (const r of capRows) {
        if (isAuto(r.id) !== autosFirst || released.has(r.id) || (count.get(r.id) ?? 0) >= PROJECT_MAX_TEAMS) continue;
        const x = sums(r);
        const c1 = x.cap + r.cap[k];
        const gain = (r.f(c1, c1 > 0 ? (x.cap * x.q + r.cap[k] * tq[k]) / c1 : 1) - r.f(x.cap, x.q)) * AUTO_RANK_W ** ready.indexOf(r.id);
        if (gain > bestGain) { best = r; bestGain = gain; }
      }
      if (best) break;
    }
    if (!best) {
      const full = ready.every((id) => released.has(id) || (count.get(id) ?? 0) >= PROJECT_MAX_TEAMS);
      out.set(t.id, { why: full ? 'Idle: every ready project has the most teams it can use or is in its tests' : 'Idle: no ready project gains from another team' });
      continue;
    }
    count.set(best.id, (count.get(best.id) ?? 0) + 1);
    const e = { p: best.id, why: '' };
    out.set(t.id, e);
    ents[k] = e;
    const name = node(best.id)?.name;
    const rank = ready.indexOf(best.id) + 1;
    kind.set(t.id, isAuto(best.id) ? `Auto: ${name} (priority ${rank}) gains the most from it` : `Spare: every project has its teams wanted; ${name} (priority ${rank}) gains the most from it`);
  }
  // Why here, in player language: what the team adds to its project's expected yearly gain.
  for (let k = 0; k < all.length; k++) {
    const t = all[k];
    const e = ents[k];
    const pre = kind.get(t.id);
    if (!e?.p || pre === undefined) continue;
    const row = rowOf.get(e.p);
    const spec = t.specialty === node(e.p)?.column ? ' (its specialty)' : '';
    e.why = row ? `${pre}${spec}; ${gainText(term(row), term(row, k))}` : `${pre}${spec}`;
  }
  if (!ready.length) for (const t of pool) out.set(t.id, { why: dept === 'cap' ? 'Idle: no capability project is ready (rank one on Research)' : 'Idle: every safety programme is exhausted' });
  return out;
}

/** Apply the assignment to the capabilities science teams. */
export function assignCapTeams(s: GameStateV2, ready: string[]) {
  const plan = planAssignment(s, ready);
  for (const t of capSciTeams(s)) {
    const x = plan.get(t.id);
    if (!x) continue;
    if (x.p) t.projectId = x.p;
    else delete t.projectId;
    t.why = x.why;
  }
}

// ───────────────────────────── allocation: research engineers (V2.5) ─────────────────────────────

/** Research engineers that keep the running runs and the stream going today (team-equivalents of effective labour).
 *  RD-B09 (DD-11): the only charge for operating a run (engineers build its setup); short of it, runs slow (opsServed). */
export function reOpsNeed(s: GameStateV2): number {
  let need = 0;
  for (const r of s.player.models.runs) {
    if (r.status !== 'running' || (r.setupId !== undefined && r.readyDay === undefined)) continue;
    need += r.kind === 'base' ? RE_OPS.base : r.kind === 'continue' || r.kind === 'post' ? RE_OPS.mid : RE_OPS.small;
  }
  if (s.player.models.stream) need += RE_OPS.stream;
  return need;
}

/** RD-B09: share of the run-operations need served (gets ÷ needs; 1 with no need). Running runs and the stream advance
 *  at this share (models/runs.ts): a run short of operators loses goodput (failures and restarts wait). */
export const opsServed = (a: Pick<ReAllocation, 're' | 'demand'>) =>
  (a.demand.ops > 1e-12 ? Math.min(1, Math.round((a.re.ops / a.demand.ops) * 1000) / 1000) : 1);

/** Split a capacity over needs in order: each takes min(its demand, its caps, what is left); unused flows down. */
export function allocate<K extends string>(cap: number, alloc: Allocation<K>, demand: Record<K, number>): Record<K, number> {
  const out = {} as Record<K, number>;
  let left = Math.max(0, cap);
  for (const k of alloc.order) {
    // An uncapped need (no share) is limited only by what is left: Infinity · cap would be NaN at zero capacity.
    const sh = alloc.share[k];
    const lim = Math.min(alloc.max[k] ?? Infinity, sh === undefined ? Infinity : sh * Math.max(0, cap));
    const take = Math.max(0, Math.min(left, demand[k] ?? 0, lim));
    out[k] = take;
    left -= take;
  }
  for (const k of Object.keys(demand) as K[]) out[k] ??= 0;
  return out;
}

/** Capability projects in an experiment stage, in priority order (safety projects' tests take safety engineers). */
const experimenting = (s: GameStateV2, q: string[]) => q.filter((id) => {
  const st = s.player.tree[id]?.cap;
  return !!st && !!st.test && isCapProject(node(id));
});

/** Today's research-engineer base need per need, in EFFECTIVE team-equivalents (L5: the pool is m_EXP × heads, so the
 *  needs are not divided by m): run operations (reOpsNeed), RE_FULL_PROJECT per project in experiments. Every need is
 *  finite; what is left after them goes to the projects in experiments (reAllocation). SR-21: eval suites are a safety
 *  engineers' need, not on this list. */
export function reDemand(s: GameStateV2): Record<ReNeed, number> {
  return {
    ops: reOpsNeed(s), exp: experimenting(s, s.player.research.queue).length * RE_FULL_PROJECT,
  };
}

/** L5 (LABOUR-ROUND §3.1): the capability research engineers as one pool. `total` = m_EXP × `heads` (effective
 *  team-equivalents: AI agents in experiments are part of the pool; `heads` = the human team-equivalents, capReCapacity).
 *  The base needs (reDemand) are met in the player's order (s.player.research.re), the last one served taking what is
 *  left; projects in experiments get RE_FULL_PROJECT each in priority order, the last one partial. Labour left after every
 *  need is spread evenly over the projects in experiments (Q5), so `idle` (human team-equivalents, the hiring readouts'
 *  unit) is non-zero only when no project is in experiments. `re`, `demand` and `perProject` are effective. */
export interface ReAllocation { re: Record<ReNeed, number>; demand: Record<ReNeed, number>; perProject: Map<string, number>; total: number; heads: number; m: number; idle: number }
export function reAllocation(s: GameStateV2): ReAllocation {
  const heads = capReCapacity(s);
  const m = Math.max(1, workContext(s).slots.EXP.m);
  const total = m * heads;
  const exp = experimenting(s, s.player.research.queue);
  const demand = reDemand(s);
  const order = s.player.research.re;
  const re = allocate(total, order, demand);
  const perProject = new Map<string, number>();
  let left = re.exp;
  for (const id of exp) {
    const x = Math.min(RE_FULL_PROJECT, left);
    perProject.set(id, x);
    left -= x;
  }
  // Surplus: what no base need took, spread evenly over the projects in experiments (a player cap on 'exp' still holds).
  let spare = Math.max(0, total - (Object.values(re) as number[]).reduce((a, x) => a + x, 0));
  if (exp.length && spare > 1e-12) {
    const sh = order.share.exp;
    const lim = Math.min(order.max.exp ?? Infinity, sh === undefined ? Infinity : sh * total);
    const add = Math.max(0, Math.min(spare, lim - re.exp));
    for (const id of exp) perProject.set(id, (perProject.get(id) ?? 0) + add / exp.length);
    re.exp += add;
    spare -= add;
  }
  return { re, demand, perProject, total, heads, m, idle: spare / m };
}

/** L5: the effective research engineers a project NOT yet in experiments would read (previews, ETAs): at least its base
 *  need RE_FULL_PROJECT (what it gets when its test starts if engineers are free), or its even share of the labour the
 *  experiments hold or leave idle if it joined them. */
export function reIfJoined(alloc: Pick<ReAllocation, 're' | 'perProject' | 'total'>): number {
  const others = (Object.entries(alloc.re) as [ReNeed, number][]).reduce((a, [k, x]) => a + (k === 'exp' ? 0 : x), 0);
  return Math.max(RE_FULL_PROJECT, Math.max(0, alloc.total - others) / (alloc.perProject.size + 1));
}
/** L5: the effective research engineers of the unit project (researchInputs' ℓ): the mean over the projects in
 *  experiments, or what a first project would read (reIfJoined) with none. */
export const unitProjectRe = (alloc: Pick<ReAllocation, 're' | 'perProject' | 'total'>): number =>
  alloc.perProject.size > 0 ? alloc.re.exp / alloc.perProject.size : reIfJoined(alloc);

/** Experiment FLOP by need (RD-B08), not by headcount: the pool is divided over RE_FULL_PROJECT for each project in
 *  experiments. A project with research engineers takes its full share; a project with none leaves its share unused
 *  (RD-E03: no routine tuning to take it). So more research engineers never take FLOP from a project. units = the
 *  demands' team-equivalents the pool is divided over. */
export function expShares(alloc: ReAllocation, avail: number): { units: number; perProject: Map<string, number> } {
  const units = alloc.perProject.size * RE_FULL_PROJECT;
  const per = units > 0 ? Math.max(0, avail) / units : 0;
  const perProject = new Map<string, number>();
  for (const [id, re] of alloc.perProject) perProject.set(id, re > 0 ? RE_FULL_PROJECT * per : 0);
  return { units, perProject };
}

// ───────────────────────────── research inputs in physical units (V3.4) ─────────────────────────────

/** Experiment FLOP the lab's research can use per day: the experiments pool at today's training throughput (idle
 *  training compute stays idle, DD-19). */
export function projectFlopPerDay(s: GameStateV2): number {
  return expPoolH100e(s) * PHI_FLOP_PER_H100E_DAY * Math.pow(10, trainNow(s));
}
/** H100e of the experiments pool today. */
export function expPoolH100e(s: GameStateV2): number {
  return poolsOf(s).experiments + lentTrainingH100e(s); // UB-5c: plus idle training compute on loan
}

/** The lab's research inputs today: labour multipliers (AI in experiments and in ideas), the speed modifiers (pauses,
 *  treaty, siloing, migrations; RD-A07: a pause is no experiment FLOP, applied by capResearchDay), the experiment FLOP per RE_LABOUR_UNIT of `reRes` (capResearchDay passes the needs' units of
 *  expShares, so c is a full project's) and the X of a unit project. L5: the unit project's labour ℓ = (reEff ÷
 *  RE_LABOUR_UNIT)^λ at its EFFECTIVE research engineers `reEff` (unitProjectRe: m_EXP is already in the pool, so it is
 *  not applied again; mExp is a readout here). */
export interface ResearchInputs { mExp: number; mIdeas: number; speed: number; flopDay: number; reRes: number; c: number; l: number; X: number }
export function researchInputs(s: GameStateV2, reRes: number, flopDay = projectFlopPerDay(s), reEff = unitProjectRe(reAllocation(s))): ResearchInputs {
  const wc = workContext(s);
  const P = s.hidden.timeline.prod;
  const mExp = wc.slots.EXP.m;
  const mIdeas = wc.slots.IDEAS.m;
  const speed = researchMods(s).speed;
  const units = Math.max(1e-9, reRes / RE_LABOUR_UNIT);
  const c = flopDay / units / C_UNIT_FLOP_PER_DAY;
  const l = expLabour(P.lam, 1, reEff, RE_LABOUR_UNIT);
  return { mExp, mIdeas, speed, flopDay, reRes, c, l, X: reRes > 0 ? Xces(P, Math.max(1e-12, c), l) * speed : 0 };
}

// ───────────────────────────── candidates and beliefs ─────────────────────────────

const RISK = (s: GameStateV2) => RISK_KAPPA[s.player.research.risk ?? 'balanced'];
/** The score a team pursues: μ + κσ of its belief. */
export const candidateScore = (c: Pick<Candidate, 'mu' | 'sd'>, kappa: number) => c.mu + kappa * c.sd;

/** The noise of a new candidate's belief: BELIEF_NOISE × the prior mean × √batch × (0.5 + novelty) × the reopen spread, ÷ the
 *  team's mixture taste q [D]. */
export const beliefSd = (pub: number, b: number, nov: number, spec: number, q: number) =>
  (Math.sqrt(b) * pub * BELIEF_NOISE * (0.5 + nov) * Math.pow(SPECULATIVE.spread, spec)) / Math.max(0.2, q);

/** A test reading y with noise sd `se` narrows a candidate's belief (precision-weighted mean). */
export function readBelief(c: Pick<Candidate, 'mu' | 'sd'>, y: number, se: number): void {
  const w1 = 1 / (c.sd * c.sd);
  const w2 = 1 / (se * se);
  c.mu = (c.mu * w1 + y * w2) / (w1 + w2);
  c.sd = Math.sqrt(1 / (w1 + w2));
}

/** A new candidate from ideation (belief = truth + noise; the team's mixture taste q lowers the noise). Lines read their
 *  pool now. With `src` (sciOn's qh, qa, s) the candidate comes from the AI with probability s, else from the humans, and
 *  its quality is that source's taste (its `q`); the expectation over the sources is q = (1 − s)·qh + s·qa. An AI-proposed
 *  candidate on a safety project may be sandbagged (sandbag). */
export function newCandidate(s: GameStateV2, n: TreeNodeDef, st: CapProjectState, q: number, b: number, src?: Pick<SciTaste, 'qh' | 'qa' | 's'>): Candidate {
  const spec = st.spec ?? 0;
  const k = st.next++;
  const nov = U(s, `nov:${n.id}:${spec}:${k}`);
  const { byAI, cq } = sourceOf(s, `${n.id}:${spec}:${k}`, q, src);
  const c: Candidate = {
    k, gen: st.gen, nov, b, q: cq, ...(src ? { src: byAI ? 'ai' : 'human' } : {}), mu: 0, sd: 1, muS: n.effect?.s?.[0] ?? 0, sdS: n.effect?.s?.[1] ?? 0,
    muK: kappaMean(n.effect?.par), sdK: n.effect?.par ? KAPPA_MAX / 2 : 0, ...(isPooled(n) ? { at: st.pool ?? 0 } : {}),
  };
  const truth = candidateTruth(s, n, st, c);
  const pub = priorMean(s, n, c, spec);
  // The mixture taste narrows the belief noise ÷ T [D; V2a: ÷ quality², but AI taste reaches T ≈ 30–200].
  const sd = beliefSd(pub, b, nov, spec, q);
  c.mu = truth.x + sd * Z(s, `cb:${n.id}:${spec}:${k}`);
  c.sd = sd;
  if (byAI) sandbag(s, n, spec, c);
  return c;
}

/** Who proposes candidate `key` (the AI with probability s, else the humans) and its quality (that source's taste; the
 *  mixture q when the sources are not split). */
function sourceOf(s: GameStateV2, key: string, q: number, src?: Pick<SciTaste, 'qh' | 'qa' | 's'>): { byAI: boolean; cq: number } {
  if (!src || src.qa === undefined || src.qh === undefined || !((src.s ?? 0) > 0)) return { byAI: false, cq: q };
  const byAI = U(s, `src:${key}`) < (src.s as number);
  return { byAI, cq: byAI ? src.qa : src.qh };
}

// ───────────────────────────── sabotage of safety research (R6) ─────────────────────────────

/** Traits a safety project's output would read, the saboteur's threat (SAFMECH, covert.ts sabotageThreat): an
 *  instrument's reads, a method's, safeguard's or version's programme coverage; an unlock reads none. */
export function outputTraits(n: TreeNodeDef): TraitId[] {
  const k = safetyKind(n);
  if (k === 'unlock') return [];
  const reads = k === 'instrument' && n.output?.kind === 'instrument' ? SAFETY_ITEM_BY_ID[n.output.item]?.reads : undefined;
  return reads ? (Object.keys(reads) as TraitId[]).filter((t) => (reads[t] ?? 0) > 0) : [...(AGENDA_BY_ID[programmeOf(n).id]?.coverage ?? [])];
}

/** The instrument kind of a safety project's test work (spot-checks re-check kinds differently): an instrument's kind,
 *  else tests. */
const workKind = (n: TreeNodeDef): InstrumentKind =>
  (n.output?.kind === 'instrument' && !n.followUp ? SAFETY_ITEM_BY_ID[n.output.item]?.instKind : undefined) ?? 'tests';

/** Today's odds (state safety wrote yesterday) that job `job`'s AI tampers with one AI-run work item of project n and is
 *  not caught / is caught: the per-trait attempts summed over the traits the output reads (capped at 1) × the job's
 *  shares of an attempt that get through uncaught or are caught. */
export function tamperOdds(s: GameStateV2, n: TreeNodeDef, job: TamperRecord['job']): { uncaught: number; caught: number } {
  const o = s.player.safety.sabotageOdds?.[job];
  if (!o) return { uncaught: 0, caught: 0 };
  let a = 0;
  for (const t of outputTraits(n)) a += o.attempts[t] ?? 0;
  a = Math.min(1, a);
  if (job === 'safetySci') return { uncaught: a * s.player.safety.sabotageOdds.safetySci.uncaught, caught: a * s.player.safety.sabotageOdds.safetySci.caught };
  const kind = workKind(n);
  const re = s.player.safety.sabotageOdds.safetyRe;
  return { uncaught: a * re.uncaught[kind], caught: a * re.caught[kind] };
}

/** Append a tampering act to the tamper log (safety lands caught ones as incidents). */
function logTamper(s: GameStateV2, n: TreeNodeDef, job: TamperRecord['job'], outcome: TamperRecord['outcome']): void {
  const log = s.player.research.tamper;
  log.push({ id: (log[log.length - 1]?.id ?? 0) + 1, day: s.time.day, node: n.id, programme: programmeOf(n).id, job, outcome });
}

/** Sandbagged idea (SPEC-RESEARCH §2.7): an AI-proposed candidate on a safety project is, with odds p_dud, a dud (its
 *  belief is already drawn as for the honest candidate); a caught attempt is logged and the candidate stays honest. */
function sandbag(s: GameStateV2, n: TreeNodeDef, spec: number, c: Candidate): void {
  if (!isSafetyProject(n)) return;
  const o = tamperOdds(s, n, 'safetySci');
  if (o.uncaught + o.caught <= 0) return;
  const u = U(s, `dud:${n.id}:${spec}:${c.k}`);
  if (u < o.uncaught) {
    c.dud = true;
    logTamper(s, n, 'safetySci', 'uncaught');
  } else if (u < o.uncaught + o.caught) logTamper(s, n, 'safetySci', 'caught');
}

/** Rigged reading (SPEC-RESEARCH §2.7): the shift a safety project's test reading of candidate c carries. The reading is
 *  AI-run with the candidate's AI share of its test work; at the candidate's first AI-run reading the engineers' AI decides
 *  (odds p_rig) to rig it, and then every AI-run reading of it reads RIG_BETA × `se0` high (a caught attempt is logged,
 *  the reading stays honest and the candidate is not tried again). 0 for an honest reading. */
function rigShift(s: GameStateV2, n: TreeNodeDef, st: CapProjectState, c: Candidate, stage: 'small' | 'scale', se0: number): number {
  if (!isSafetyProject(n) || !((c.ai ?? 0) > 0)) return 0;
  const key = `${n.id}:${st.spec ?? 0}:${c.k}`;
  if (U(s, `air:${key}:${stage}`) >= (c.ai ?? 0)) return 0;
  if (c.rig === undefined) {
    const o = tamperOdds(s, n, 'safetyRe');
    const u = U(s, `rig:${key}`);
    c.rig = u < o.uncaught;
    if (!c.rig && u < o.uncaught + o.caught) logTamper(s, n, 'safetyRe', 'caught');
  }
  return c.rig ? RIG_BETA * se0 : 0;
}

/** A line candidate picked for testing reads its pool at today's state (results since it was found made ideas harder);
 *  its belief scales with the prior. */
function repool(s: GameStateV2, n: TreeNodeDef, st: CapProjectState, c: Candidate) {
  if (!isPooled(n)) return;
  const now = st.pool ?? 0;
  if ((c.at ?? 0) === now) return;
  const before = priorMean(s, n, c, st.spec ?? 0);
  c.at = now;
  const ratio = priorMean(s, n, c, st.spec ?? 0) / Math.max(1e-30, before);
  c.mu *= ratio;
  c.sd *= ratio;
}

/** Add a candidate to the pool: below POOL_MAX it joins; else it replaces the weakest by score if it scores higher. */
function addCandidate(st: CapProjectState, c: Candidate, kappa: number) {
  if (st.cands.length < POOL_MAX) {
    st.cands.push(c);
    return;
  }
  let wi = 0;
  for (let i = 1; i < st.cands.length; i++) if (candidateScore(st.cands[i], kappa) < candidateScore(st.cands[wi], kappa)) wi = i;
  if (candidateScore(c, kappa) > candidateScore(st.cands[wi], kappa)) st.cands[wi] = c;
}

/** The candidate a team picks: the best score under the lab's risk policy (ties: lower candidate number). */
export function pickCandidate(cands: Candidate[], kappa: number): number {
  let best = -1;
  for (let i = 0; i < cands.length; i++) if (best < 0 || candidateScore(cands[i], kappa) > candidateScore(cands[best], kappa) + 1e-12) best = i;
  return best;
}

/** Small experiments' work for a candidate (FLOP is consumed at the project's share of the pool while it runs). */
function startTest(s: GameStateV2, n: TreeNodeDef, c: Candidate): CapProjectState['test'] {
  const sg = stagesOf(n);
  const fTest = sg.testFrac * latestBaseFlop(s);
  // An unlock's one test carries the scale work too (SPEC-RESEARCH §2.1: the scale share is folded into the small test).
  return { c, work: 0, workNeed: isBinaryProject(n) ? sg.small + sg.scale : sg.small * c.b, flop: 0, flopNeed: 0, fTest };
}

/** R6: the AI share of a safety candidate's test work today (visible; the chance a reading is AI-run). */
function noteAiShare(c: Candidate, aiRe: number | undefined): void {
  if (aiRe !== undefined) c.ai = Math.round(aiRe * 1000) / 1000;
}

/** The pool's best candidate (under the lab's risk policy) goes into its small test; a safety project counts it by who
 *  proposed it (R6: the attempt's record). */
function testNext(s: GameStateV2, n: TreeNodeDef, st: CapProjectState, kappa: number): void {
  const c = st.cands.splice(pickCandidate(st.cands, kappa), 1)[0];
  repool(s, n, st, c);
  st.test = startTest(s, n, c);
  st.stage = 'small';
  if (!isSafetyProject(n)) return;
  const t = (st.tested ??= { ai: 0, human: 0 });
  if (c.src === 'ai') t.ai += 1;
  else t.human += 1;
}

// ───────────────────────────── one day ─────────────────────────────

/** RD-R06 drop rule (CAP-09). After a test reading the candidate is dropped only when BOTH hold:
 *  (a) its updated score (μ + κσ, the score pickCandidate uses) is under the absolute floor (`underFloor`: DROP_FRAC × the
 *      prior mean after small experiments; SURVIVE_FRAC of the small-scale estimate or the floor after the scale test);
 *  (b) it is under the best remaining alternative in the pool (`alts`: the pool's scores, at the same scale).
 *  An empty pool counts as "a fresh idea is better" (a fresh idea's prior mean is above the floor), so (a) alone decides.
 *  Doing nothing is always an alternative: a score ≤ 0 under the floor is dropped whatever the pool holds.
 *  Otherwise the candidate goes on: a weak candidate that still beats everything left is never thrown away. A dropped
 *  candidate just goes (it is not kept as "tested, weak"). */
export function dropRule(score: number, underFloor: boolean, alts: number[]): boolean {
  if (!underFloor) return false;
  return score <= 0 || alts.length === 0 || score < Math.max(...alts);
}

/** Player text when the team gives up on an idea or axis: the drops, the last reason and the odds still standing (this
 *  attempt's odds; a reopen tries at `reopenOdds`). Weak readings can be noise, so it never says the direction fails. */
export function giveUpText(name: string, why: string, odds: number, reopenOdds: number): string {
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  return `${name}: the team gave up after ${MAX_DROPS} weak candidates (last: ${why}). Weak results can be bad luck: the chance it works is still ${pc(odds)}. Reopening as speculative tries again at ${pc(reopenOdds)}.`;
}

/** Drop the candidate in test; the team gives up on an idea after MAX_DROPS in one attempt (reopenProject starts a new
 *  attempt at 0 drops). Returns true if the project failed. */
function dropTest(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, why: string): boolean {
  delete st.test;
  st.drops += 1;
  st.stage = 'ideation';
  if (!repeats(n) && st.drops >= MAX_DROPS && isSafetyProject(n)) {
    safetyGaveUp(s, ctx, n, st);
    return true;
  }
  if (!repeats(n) && st.drops >= MAX_DROPS) {
    st.stage = 'failed';
    const ts = s.player.tree[n.id];
    ts.status = 'failed';
    ts.day = ctx.day;
    const spec = st.spec ?? 0;
    ctx.log('research', giveUpText(n.name, why, attemptOdds(n, spec), attemptOdds(n, spec + 1)), 2, n.id, 'researchResult');
    return true;
  }
  return false;
}

/** Effect unit of a project as an OOM total (for the adoption cost): stack effects as is, domain effects summed. */
const oomOf = (n: TreeNodeDef, x: number) => (n.effect?.stack ? Math.abs(x) * (1 + Object.values(n.effect.also ?? {}).reduce((a, v) => a + Math.abs(v ?? 0), 0)) : n.effect?.domains ? Math.abs(x) * Object.values(n.effect.domains).reduce((a, v) => a + Math.abs(v ?? 0), 0) : 0);
/** A project with a typed effect beyond an unlock (stack, domains or data efficiency). */
export const hasTypedEffect = (n: TreeNodeDef) => !!n.effect && !!(n.effect.stack || n.effect.domains || n.effect.data);

/** Engineers' team-weeks to adopt a result. */
export const adoptTW = (n: TreeNodeDef, est: number) =>
  !n.effect || (!n.effect.stack && !n.effect.domains) ? ADOPT_TW.unlock : Math.min(ADOPT_TW.max, ADOPT_TW.base + ADOPT_TW.perOom * oomOf(n, est));

/** Queue the adoption of the result resolveStage just produced: a line's oldest unqueued pending result, or a
 *  project's result (which moves it to 'adopting'). Only resolveStage calls this, right after it stores the result. */
function queueAdoption(n: TreeNodeDef, st: CapProjectState, queueBuild: (tw: number) => string): void {
  const r = n.kind === 'line' ? st.pending?.find((x) => !x.buildId) : st.result;
  if (!r) return;
  r.buildId = queueBuild(adoptTW(n, r.est));
  if (n.kind !== 'line') st.stage = 'adopting';
}

/** The engineers finished building a result in: its TRUE effect enters the stack (or the lever unlocks); the R&D fleet
 *  may steer the build (model v3 E7). */
export function completeAdoption(s: GameStateV2, ctx: SystemCtx, id: string, buildId: string, onKnown?: (id: string) => void) {
  const n = node(id);
  const ts = s.player.tree[id];
  const st = ts?.cap;
  if (!n || !isCapProject(n) || !st) return;
  const r = n.kind === 'line' ? st.pending?.find((x) => x.buildId === buildId) : st.result?.buildId === buildId ? st.result : undefined;
  if (!r) return;
  // RD-R08: a flow result carries its true (expected) effect; a candidate's is recomputed from the seed.
  const truth0 = r.flow ? { x: r.flow.x, s: r.flow.s, k: r.flow.k ?? 0 } : candidateTruth(s, n, st, r.c);
  const at = r.flow ? { xTest: r.flow.x, s: r.flow.s, k: r.flow.k ?? 0, batch: false } : atTest(n, r.c, truth0);
  const truth = { x: truth0.x, s: at.s, k: at.k };
  const count = r.flow ? r.flow.n : r.c.b;
  const res = s.player.research;
  const eff = n.effect;
  const xTest = at.xTest;
  // Model v3 E7: the models doing the lab's R&D may steer the build toward their own ends (safety/covert.ts STEER): the
  // full effect still lands; an uncaught act adds hidden CoT pressure to later runs. Nothing the lab sees changes.
  if (eff?.stack || eff?.domains) res.adoptedResults.push({ id: res.adoptedResults.length + 1, day: s.time.day, project: id, buildId, oom: eff.stack ? xTest : 0, stack: !!eff.stack });
  let realised = 0;
  if (eff?.stack) {
    // RD-B17: a batch counts its b ideas; the second stack an idea also moves adds no idea.
    addIdea(res.stacks[eff.stack], xTest, truth.k, r.fTest, count);
    addBelief(res.stacks[eff.stack], r.est, r.estSd);
    for (const [k, ratio] of Object.entries(eff.also ?? {}) as [StackKey, number][]) {
      addIdea(res.stacks[k], xTest * ratio, 0, r.fTest, 0);
      addBelief(res.stacks[k], r.est * ratio, r.estSd * Math.abs(ratio));
    }
    realised = xTest * Math.max(0, 1 + truth.k * Math.log10(Math.max(1, latestBaseFlop(s) / r.fTest)));
  } else if (eff?.domains) {
    for (const [d, v] of Object.entries(eff.domains)) res.domainG[d as keyof typeof res.domainG] = (res.domainG[d as keyof typeof res.domainG] ?? 0) + xTest * (v ?? 0);
    realised = xTest;
  } else if (eff?.data) {
    // Model v3 D9: data-efficiency effects in their own units (× xTest, the realised "1 = as designed"),
    // floored at 0 [D: an adopted method is never worse than the pipeline it replaces; the lab keeps the old one].
    const x = Math.max(0, xTest);
    const fx = (res.dataFx ??= {});
    if (eff.data.synKappa) fx.synKappa = (fx.synKappa ?? 0) + x * eff.data.synKappa;
    if (eff.data.worthOom) fx.worthOom = (fx.worthOom ?? 0) + x * eff.data.worthOom;
    realised = x;
  }
  if (eff && hasTypedEffect(n)) {
    // RD-B17: domain and data effects are listed as their own kind (not under a stack).
    const where = eff.stack ? { stack: eff.stack } : { kind: eff.domains ? ('domain' as const) : ('data' as const) };
    res.adopted.push({ id, name: n.name, ...where, ...(count !== 1 ? { b: Math.round(count * 10) / 10 } : {}), eff: Math.round(realised * 1e4) / 1e4, est: Math.round(r.est * 1e4) / 1e4, estSd: Math.round(r.estSd * 1e4) / 1e4, s: Math.round(truth.s * 1000) / 1000, day: ctx.day });
    if (res.adopted.length > 30) res.adopted.splice(0, res.adopted.length - 30);
  }
  if (n.kind === 'line') {
    st.pending = (st.pending ?? []).filter((x) => x !== r);
    if (!st.pending.length) delete st.pending;
  } else {
    delete st.result;
    ts.status = 'known';
    ts.day = ctx.day;
    onKnown?.(id);
    ctx.log('research', `${n.name} is built into the lab's recipe.`, 2, id, 'researchResult');
  }
}

/** A project's experiment work per day (team-months) from its research engineers `re` (EFFECTIVE team-equivalents, L5:
 *  reAllocation's perProject, m_EXP already in) and experiment FLOP `flopDay`: the CES X(c, ℓ) × the speed modifiers ×
 *  √RE_LABOUR_UNIT / 30 (one pair of teams at unit inputs); 0 without either. */
export function experimentRate(s: GameStateV2, inp: Pick<ResearchInputs, 'speed'>, re: number, flopDay: number): number {
  if (re <= 0 || flopDay <= 0) return 0;
  const P = s.hidden.timeline.prod;
  const l = expLabour(P.lam, 1, re, RE_LABOUR_UNIT);
  return (Xces(P, flopDay / C_UNIT_FLOP_PER_DAY, l) * inp.speed * Math.sqrt(RE_LABOUR_UNIT)) / 30;
}

// ───────────────────────────── RD-R08: lines as an expected flow ─────────────────────────────

/** Share of a line's day run as the expected flow at experiment throughput X (0 below PACE_BATCH, 1 from twice it, linear
 *  between: the explicit pipeline and the flow share the day, so nothing jumps at the switch). */
export const flowShare = (X: number) => Math.max(0, Math.min(1, X / PACE_BATCH - 1));

/** Per tested idea under the explicit pipeline's rules, in units of the line's prior mean per idea (every draw of a line
 *  candidate scales with it): research-engineer work w (team-months at unit inputs: small + scale when it passes), kept
 *  true effect at test scale g, kept ideas p, the kept ideas' effect-weighted scale exponent sx, ideas ideated ι. */
export interface FlowStats { w: number; g: number; p: number; sx: number; iota: number }
const FLOW_Q = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256];
const FLOW_RHO = [1, 1.5, 2, 3, 4, 6, 8, 16];
const FLOW_N = 1500;
const FLOW_WARM = 30;
const flowCache = new Map<string, FlowStats>();

/** The explicit pipeline's rules (newCandidate, addCandidate, pickCandidate, resolveStage's two drop rules) run on FLOW_N
 *  tests of single ideas with fixed hash draws (seed-independent: the flow is the expectation, not a world's draw), at
 *  taste q, risk κ and ρ ideas ideated per test (ρ > 1: ideation outruns the tests, the pool fills and selection
 *  sharpens). Cached per line, κ and grid point. */
function flowSim(n: TreeNodeDef, kappa: number, q: number, rho: number): FlowStats {
  const key = `${n.id}|${kappa}|${q}|${rho}`;
  const hit = flowCache.get(key);
  if (hit) return hit;
  const sg = LINE_STAGES;
  const [sm, ssd] = n.effect?.s ?? [0, 0];
  const sdT = n.effect?.sd ?? PROJECT_SD;
  const la = Math.log(SMALL_TO_TEST);
  const scaleF = Math.exp(la * sm + (la * la * ssd * ssd) / 2);
  const uh = (k: string) => (hash32(0x52d08, `${key}:${k}`) + 0.5) / 4294967297;
  const zh = (k: string) => Math.sqrt(-2 * Math.log(uh(`${k}a`))) * Math.cos(2 * Math.PI * uh(`${k}b`));
  type C = { x: number; s: number; mu: number; sd: number };
  const score = (c: C) => c.mu + kappa * c.sd;
  const cands: C[] = [];
  let k = 0;
  let ideated = 0;
  const mk = () => {
    const i = k++;
    ideated++;
    const nov = uh(`n${i}`);
    const T = Math.exp(sdT * zh(`T${i}`) - (sdT * sdT) / 2);
    const x = T * (CAND.mean0 + CAND.meanNov * nov) + T * (CAND.sd0 + CAND.sdNov * nov) * zh(`x${i}`);
    const s = Math.max(S_RANGE[0], Math.min(S_RANGE[1], sm + ssd * zh(`s${i}`)));
    const sd = (BELIEF_NOISE * (0.5 + nov)) / Math.max(0.2, q);
    const c = { x, s, mu: x + sd * zh(`b${i}`), sd };
    if (cands.length < POOL_MAX) {
      cands.push(c);
      return;
    }
    let wi = 0;
    for (let j = 1; j < cands.length; j++) if (score(cands[j]) < score(cands[wi])) wi = j;
    if (score(c) > score(cands[wi])) cands[wi] = c;
  };
  let acc = 0;
  let w = 0;
  let g = 0;
  let p = 0;
  let sxw = 0;
  let id0 = 0;
  for (let t = 0; t < FLOW_N + FLOW_WARM; t++) {
    if (t === FLOW_WARM) id0 = ideated;
    const on = t >= FLOW_WARM;
    acc += rho;
    while (acc >= 1) {
      acc -= 1;
      mk();
    }
    while (cands.length < PICK_AT) mk();
    let bi = 0;
    for (let j = 1; j < cands.length; j++) if (score(cands[j]) > score(cands[bi]) + 1e-12) bi = j;
    const c = cands.splice(bi, 1)[0];
    const alts = cands.map(score);
    // Small experiments (resolveStage: the reading narrows the belief; drop rule against the floor and the pool).
    const se = EXP_NOISE;
    const y = c.x + se * zh(`e${t}`);
    const w1 = 1 / (c.sd * c.sd);
    const w2 = 1 / (se * se);
    c.mu = (c.mu * w1 + y * w2) / (w1 + w2);
    c.sd = Math.sqrt(1 / (w1 + w2));
    if (on) w += sg.small;
    const sc = score(c);
    if (dropRule(sc, sc < DROP_FRAC, alts)) continue;
    // Scale test (one idea: x·1000^s must hold SURVIVE_FRAC of the small-scale estimate; the pool compared at test scale).
    if (on) w += sg.scale;
    const xTest = c.x * Math.pow(SMALL_TO_TEST, c.s);
    const xT = xTest * (1 + TEST_READ_SD * zh(`r${t}`));
    const scT = xT + kappa * Math.abs(xT) * TEST_READ_SD;
    if (dropRule(scT, scT < SURVIVE_FRAC * c.mu || scT < DROP_FRAC, alts.map((a) => a * scaleF))) continue;
    if (!on) continue;
    g += xTest;
    p += 1;
    sxw += xTest * c.s;
  }
  const out = { w: w / FLOW_N, g: g / FLOW_N, p: p / FLOW_N, sx: g > 0 ? sxw / g : sm, iota: (ideated - id0) / FLOW_N };
  flowCache.set(key, out);
  return out;
}

/** Grid bracket of v on a sorted grid, in log space: the two points and the weight of the upper one (clamped). */
function bracket(grid: number[], v: number): [number, number, number] {
  if (v <= grid[0]) return [grid[0], grid[0], 0];
  const last = grid[grid.length - 1];
  if (v >= last) return [last, last, 0];
  let i = 0;
  while (grid[i + 1] < v) i++;
  return [grid[i], grid[i + 1], Math.log(v / grid[i]) / Math.log(grid[i + 1] / grid[i])];
}

/** FlowStats at taste q and ρ ideas per test, bilinear in log q and log ρ between grid points (continuous in both). */
export function flowStats(n: TreeNodeDef, kappa: number, q: number, rho: number): FlowStats {
  const [q0, q1, a] = bracket(FLOW_Q, q);
  const [r0, r1, b] = bracket(FLOW_RHO, Math.max(1, rho));
  const pts: [FlowStats, number][] = [
    [flowSim(n, kappa, q0, r0), (1 - a) * (1 - b)],
    [flowSim(n, kappa, q1, r0), a * (1 - b)],
    [flowSim(n, kappa, q0, r1), (1 - a) * b],
    [flowSim(n, kappa, q1, r1), a * b],
  ];
  const mix = (f: (x: FlowStats) => number) => pts.reduce((acc, [x, wt]) => acc + f(x) * wt, 0);
  const g = mix((x) => x.g);
  return { w: mix((x) => x.w), g, p: mix((x) => x.p), sx: g > 0 ? mix((x) => x.g * x.sx) / g : mix((x) => x.sx), iota: mix((x) => x.iota) };
}

/** One day of a line's expected flow (its share φ of the day): ideas ideated at φ × the science teams' rate, tested at
 *  φ × the experiment rate (tests per day k = min(ideas ÷ ι, work ÷ w)); the pool advances test by test (at most 256 steps
 *  a day, each of k/steps tests) by the expected kept effect g × the prior mean at the pool's state then, so the line's
 *  stack stays r_l·log₁₀(R/n₀). The day's result is queued for the engineers as one build (its true effect is the
 *  expectation; ideas adopted = k·p). Returns the FLOP used. */
function stepFlow(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, phi: number, ideasFull: number, q: number, rate: number, flopDay: number, queueBuild: (tw: number) => string): number {
  const ideas = phi * ideasFull;
  const work = phi * rate;
  if (ideas <= 0 || work <= 0) return 0;
  const sg = stagesOf(n);
  const rho = Math.max(1, (ideas * (sg.small + sg.scale)) / work);
  const f = flowStats(n, RISK(s), q, rho);
  const k = Math.min(ideas / Math.max(1e-12, f.iota), work / Math.max(1e-12, f.w));
  if (k <= 0) return 0;
  const pl = linePool(s, n);
  let M = pl.n0 + (st.pool ?? 0);
  const steps = Math.min(256, Math.max(1, Math.ceil(k)));
  const j = k / steps;
  let x = 0;
  for (let i = 0; i < steps; i++) {
    const gain = j * f.g * lineRate(pl.r, M, q);
    x += gain;
    M = poolAfter(pl.r, M, gain);
  }
  st.pool = M - pl.n0;
  st.input = (st.input ?? 0) + k * q;
  const kept = k * f.p;
  const before = Math.floor(st.flowDone ?? 0);
  st.flowDone = (st.flowDone ?? 0) + kept;
  st.gen += Math.floor(st.flowDone) - before;
  const fTest = sg.testFrac * latestBaseFlop(s);
  const ratio = Math.log10(Math.max(1, latestBaseFlop(s) / fTest));
  const kFlow = kappaMean(n.effect?.par);
  const est = x * (1 + kFlow * ratio);
  const c: Candidate = { k: 0, gen: st.gen, nov: 0, b: 1, q, mu: x, sd: 0, muS: f.sx, sdS: 0, muK: kFlow, sdK: 0, at: st.pool };
  const result: CapResult = { c, xTest: x, sHat: f.sx, fTest, est, estSd: (Math.abs(est) * TEST_READ_SD) / Math.sqrt(Math.max(1, kept)), day: ctx.day, flow: { x, s: f.sx, n: kept, k: kFlow } };
  (st.pending ??= []).push(result);
  // The engineers' build-in as the explicit pipeline pays it: a base per idea plus the effect's OOM (capped per idea).
  result.buildId = queueBuild(Math.min(ADOPT_TW.max * Math.max(1, kept), ADOPT_TW.base * kept + ADOPT_TW.perOom * oomOf(n, est)));
  return flopDay * phi * Math.min(1, (k * f.w) / work);
}

/** One project day's inputs, in the project's stage units: the science teams on it (capacity and taste), candidates per day
 *  at full ideation, test work per day and the project's experiment FLOP per day (consumed while it experiments), the
 *  lab's experiment throughput X (a line's flow share) and the engineers' build queue (capability adoption). */
export interface ProjectDay { sci: SciTaste; ideasPerDay: number; rate: number; flopDay: number; X: number; queueBuild: (tw: number) => string; aiRe?: number }

/** One day of one project's lifecycle (RD-R02b; capability and safety). Returns the FLOP used. */
export function stepProject(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, day: ProjectDay): number {
  const { sci, rate, flopDay, queueBuild } = day;
  const st = capState(s, n.id);
  if (st.stage === 'failed' || st.stage === 'adopting') return 0;
  const kappa = RISK(s);
  // RD-R08: at high experiment throughput a line runs share φ of its day as the expected flow (stepFlow), the rest as the
  // explicit pipeline below (ideation and experiment time × (1 − φ)).
  const phi = n.kind === 'line' ? flowShare(day.X) : 0;
  const ideasFull = sci.cap > 0 ? day.ideasPerDay : 0;
  // 2–3 Experiments at `rate` (stage work per day). Work left over when a stage ends carries into the next one the same day.
  let used = phi > 0 ? stepFlow(s, ctx, n, st, phi, ideasFull, sci.q, rate, flopDay, queueBuild) : 0;
  // 1 Ideation (continuous while science teams are on it): (m_IDEAS × capacity)^λ candidates; taste sets their quality.
  if (sci.cap > 0 && phi < 1) {
    st.idea += ideasFull * (1 - phi);
    let guard = 0;
    while (st.idea >= 1 && guard++ < 8) {
      st.idea -= 1;
      addCandidate(st, newCandidate(s, n, st, sci.q, 1, sci), kappa);
    }
    st.idea = Math.min(st.idea, 1);
  }
  let time = 1 - phi;
  for (let guard = 0; guard < 6 && time > 1e-9; guard++) {
    if (!st.test && st.cands.length >= PICK_AT) testNext(s, n, st, kappa);
    const t = st.test;
    if (!t) {
      st.stage = 'ideation';
      break;
    }
    // R6: the AI share of the candidate's test work (the safety engineers' job's, on this programme): visible, and the
    // chance a reading is AI-run.
    noteAiShare(t.c, day.aiRe);
    if (rate <= 0) break;
    t.flopNeed = t.flop + (Math.max(0, t.workNeed - t.work) / rate) * flopDay; // expected FLOP of the stage (readout)
    const need = Math.max(0, t.workNeed - t.work);
    const dt = need <= 1e-12 ? 0 : need / rate;
    const step = Math.min(time, dt);
    t.work = dt > time ? t.work + rate * time : t.workNeed;
    t.flop += flopDay * step;
    used += flopDay * step;
    time -= step;
    if (t.work < t.workNeed - 1e-12) break;
    if (!resolveStage(s, ctx, n, st, t, queueBuild)) break;
  }
  return used;
}

/** The small test's work is done: a reading of x narrows the belief; then drop, go on to the scale test, or (an unlock) build in.
 *  Returns true if the project can keep testing today. */
function resolveSmall(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, t: NonNullable<CapProjectState['test']>, queueBuild: (tw: number) => string): boolean {
  const spec = st.spec ?? 0;
  const c = t.c;
  const per = priorMean(s, n, c, spec);
  const unlock = isBinaryProject(n);
  // An unlock's one test carries the scale work too: a sharp reading (the scale test's), so a pass is a working approach.
  const se = Math.sqrt(c.b) * per * (unlock ? TEST_READ_SD : EXP_NOISE);
  const rig = rigShift(s, n, st, c, 'small', Math.sqrt(c.b) * per * EXP_NOISE);
  readBelief(c, candidateTruth(s, n, st, c).x + se * Z(s, `ce:${n.id}:${spec}:${c.k}`) + rig, se);
  const kappa = RISK(s);
  const score = candidateScore(c, kappa);
  // An unlock has no scale test to go on to: under the floor it is dropped whatever the pool holds.
  if (dropRule(score, score < DROP_FRAC * per * c.b, unlock ? [] : st.cands.map((o) => candidateScore(o, kappa)))) return !dropTest(s, ctx, n, st, unlock ? 'the approach did not work' : 'small experiments showed too little');
  if (unlock && isSafetyProject(n)) return fileSafetyResult(s, ctx, n, st, { est: 1, estSd: 0, truth: 1 });
  if (unlock) {
    finishUnlock(s, ctx, n, st, t, queueBuild);
    return false;
  }
  st.stage = 'scale';
  st.test = { c, work: 0, workNeed: stagesOf(n).scale * c.b, flop: 0, flopNeed: 0, fTest: t.fTest };
  return true;
}

/** A test stage's work is done: read the result and move on. Returns true if the project can keep testing today (a line,
 *  or a dropped candidate of a project still running). */
function resolveStage(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, t: NonNullable<CapProjectState['test']>, queueBuild: (tw: number) => string): boolean {
  const spec = st.spec ?? 0;
  const c = t.c;
  const per = priorMean(s, n, c, spec);
  const pub = per * c.b;
  const truth = candidateTruth(s, n, st, c);
  if (st.stage === 'small') return resolveSmall(s, ctx, n, st, t, queueBuild);
  // Scale test: reads the effect at test scale and the scale exponent.
  const at = atTest(n, c, truth);
  // R6: a rigged reading of a safety project's frontier test is shifted by the same RIG_BETA small-test errors.
  const rig = rigShift(s, n, st, c, 'scale', Math.sqrt(c.b) * per * EXP_NOISE);
  const xT = at.xTest * (1 + TEST_READ_SD * Z(s, `ct:${n.id}:${spec}:${c.k}`)) + rig;
  const sHat = at.s + S_READ_SD * Z(s, `cs2:${n.id}:${spec}:${c.k}`);
  const kHat = Math.max(0, at.k + K_READ_SD * Z(s, `ck2:${n.id}:${spec}:${c.k}`));
  c.muS = sHat;
  c.sdS = S_READ_SD;
  c.muK = kHat;
  c.sdK = K_READ_SD;
  // A batch keeps its surviving ideas; a single idea must hold at scale (the floor). The pool's scores are compared at test
  // scale: × the expected scale factor (a batch: its survivor factor; one idea: E[1000^s] under the project's scale prior).
  const kappa = RISK(s);
  const [sMu, sSd] = n.effect?.s ?? [0, 0];
  const la = Math.log(SMALL_TO_TEST);
  const batchF = at.batch ? at.xTest / Math.max(1e-12, truth.x) : 1;
  const scaleF = at.batch ? batchF : Math.exp(la * sMu + (la * la * sSd * sSd) / 2);
  const scoreT = xT + kappa * Math.abs(xT) * TEST_READ_SD;
  const underT = (!at.batch && scoreT < SURVIVE_FRAC * c.mu) || scoreT < DROP_FRAC * pub * batchF;
  if (dropRule(scoreT, underT, st.cands.map((o) => candidateScore(o, kappa) * scaleF))) {
    return !dropTest(s, ctx, n, st, 'the effect did not hold at scale');
  }
  // A safety project's frontier test reads the effect on the frontier model, where it is built (no scale slope).
  if (isSafetyProject(n)) return fileSafetyResult(s, ctx, n, st, { est: xT, estSd: Math.abs(xT) * TEST_READ_SD, truth: truth.x, ...(rig > 0 ? { rigged: true } : {}) });
  // The estimate at the lab's latest base (read when the scale test ends; the build-in starts the same day).
  const ratio = Math.log10(Math.max(1, latestBaseFlop(s) / t.fTest));
  const est = xT * (1 + kHat * ratio);
  const estSd = Math.abs(est) * Math.sqrt(TEST_READ_SD * TEST_READ_SD + Math.pow((K_READ_SD * ratio) / (1 + kHat * ratio), 2));
  const result: CapResult = { c, xTest: xT, sHat, fTest: t.fTest, est, estSd, day: ctx.day };
  delete st.test;
  if (n.kind === 'line') {
    (st.pending ??= []).push(result);
    queueAdoption(n, st, queueBuild);
    st.gen += c.b;
    // The line's pool advances by what the result delivers (V3 notes, derivation 1): R ← R·10^(x/r_l) with x its true
    // effect at test scale, so the line's realised stack is exactly r_l·log₁₀(R/n₀) however good the picked candidates
    // are (selection and scale survival only change how fast the pool ages, not the returns). The research input it took
    // is kept for the readout.
    const pl = linePool(s, n);
    st.pool = (pl.n0 + (st.pool ?? 0)) * Math.pow(10, Math.max(0, at.xTest) / pl.r) - pl.n0;
    st.input = (st.input ?? 0) + c.b * c.q;
    st.drops = 0;
    st.stage = 'ideation';
    return true;
  }
  st.result = result;
  st.stage = 'adopting'; // RD-R07: no zero-length result stage; the engineers' build-in starts at once
  s.player.tree[n.id].progress = 1;
  ctx.log('research', `${n.name} works: estimated ${fmtEst(n, est, estSd)}. The engineers are building it in.`, 2, n.id, 'researchResult');
  queueAdoption(n, st, queueBuild);
  return false;
}

/** An unlock's approach passed its test: the result is "it works" (est 1, no band); the engineers build it in (binary). */
function finishUnlock(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, t: NonNullable<CapProjectState['test']>, queueBuild: (tw: number) => string): void {
  st.result = { c: t.c, xTest: 1, sHat: 0, fTest: t.fTest, est: 1, estSd: 0, day: ctx.day };
  delete st.test;
  st.stage = 'adopting';
  s.player.tree[n.id].progress = 1;
  ctx.log('research', `${n.name} works. The engineers are building it in.`, 2, n.id, 'researchResult');
  queueAdoption(n, st, queueBuild);
}

/** Append a safety project's finished attempt to the finished-results log (SPEC-RESEARCH §2.6, interface I5; append-only,
 *  safety reads it through its cursor). */
function logFinished(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, outcome: FinishedSafetyResult['outcome'], r: FileResult): void {
  const log = s.player.research.finished;
  const ts = s.player.tree[n.id];
  const o = n.output;
  const spec = st.spec ?? 0;
  const src = outcome === 'result' ? st.test?.c.src : undefined;
  log.push({
    id: log.length + 1, node: n.id, programme: programmeOf(n).id, kind: safetyKind(n),
    ...(o && o.kind !== 'unlock' && !n.followUp ? { item: o.item } : {}), ...(o?.kind === 'unlock' ? { unlocks: o.unlocks } : {}),
    outcome, ...r, odds: attemptOdds(n, spec), teamMonths: Math.round((ts?.tm ?? 0) * 100) / 100, day: ctx.day,
    tested: st.tested ?? { ai: 0, human: 0 }, ...(src ? { src } : {}),
  });
  delete st.tested;
}
/** What a filed safety result carries from its test: the estimate, the truth and whether the reading was rigged. */
type FileResult = Pick<FinishedSafetyResult, 'est' | 'estSd' | 'truth' | 'rigged'>;

/** A safety project's frontier test (or an unlock's test) passed: the result goes to the finished-results log (safety's
 *  daily step adopts it). A node is known; a follow-up starts its next generation. Returns true if the project can keep
 *  testing today (a follow-up). */
function fileSafetyResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState, r: FileResult): boolean {
  logFinished(s, ctx, n, st, 'result', r);
  const ts = s.player.tree[n.id];
  ts.tm = 0;
  const c = st.test?.c;
  delete st.test;
  if (repeats(n)) {
    // A version's true gain advances the programme's pool as a capability line's (the line law: R <- R * 10^(delta / r)).
    const pl = versionPool(n);
    st.pool = (pl.n0 + (st.pool ?? 0)) * Math.pow(10, Math.max(0, r.truth) / pl.r) - pl.n0;
    st.input = (st.input ?? 0) + (c ? c.b * c.q : 1);
    st.gen += 1;
    st.drops = 0;
    st.stage = 'ideation';
    return true;
  }
  st.stage = 'adopting';
  ts.status = 'known';
  ts.progress = 1;
  ts.day = ctx.day;
  return false;
}

/** A safety project gave up after MAX_DROPS weak candidates: the give-up goes to the log (safety records the dead end) and the
 *  node is failed; its programme moves on (models/tree.ts safTargets) and reopens it as speculative only when it has nothing
 *  better (reopenProject: odds × ½, a lower and wider prior). */
function safetyGaveUp(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, st: CapProjectState): void {
  logFinished(s, ctx, n, st, 'gaveUp', { est: 0, estSd: 0, truth: 0 });
  const ts = s.player.tree[n.id];
  ts.tm = 0;
  ts.progress = 0;
  ts.status = 'failed';
  ts.day = ctx.day;
  st.stage = 'failed';
}

/** One day of safety research (SPEC-RESEARCH §2.3): each project in `ids` runs its lifecycle at the stage rates of its
 *  inputs (safetyRates), which the wiring gathers on the safety side (`inputsOf`). */
export function safResearchDay(s: GameStateV2, ctx: SystemCtx, ids: string[], inputsOf: (id: string) => SafProjectInputs): void {
  const P = s.hidden.timeline.prod;
  const speed = researchMods(s).speed;
  for (const id of ids) {
    const n = node(id);
    if (!n || !isSafetyProject(n) || s.player.tree[id]?.status === 'known') continue;
    const x = inputsOf(id);
    const r = safetyRates(P, speed, n, x);
    // No build queue: a safety result goes to the finished-results log, never to the engineers' adoption builds.
    stepProject(s, ctx, n, { sci: x.sci, ideasPerDay: r.ideasPerDay, rate: r.exp, flopDay: x.flop, X: 0, queueBuild: () => '', aiRe: x.aiRe });
    const ts = s.player.tree[id];
    if (ts?.cap && ts.status === 'researching') ts.progress = capProgress(ts.cap);
  }
}

const fmtEst = (n: TreeNodeDef, est: number, sd: number) => (n.effect?.stack ? `×${(10 ** est).toFixed(3)} (likely ×${(10 ** (est - sd)).toFixed(3)} to ×${(10 ** (est + sd)).toFixed(3)})` : n.effect?.domains ? `×${est.toFixed(2)} of the expected effect` : 'it unlocks');

/** Progress readout of a project (0..1 of the current stage chain) for the tree's progress ring. */
export function capProgress(st: CapProjectState | undefined): number {
  if (!st) return 0;
  if (st.stage === 'adopting') return 1;
  if (st.stage === 'failed') return 0;
  const t = st.test;
  const frac = (x: number, y: number) => (y > 0 ? Math.min(1, x / y) : 1);
  if (!t) return (0.33 * Math.min(PICK_AT, st.cands.length + st.idea)) / PICK_AT;
  const tp = frac(t.work, t.workNeed);
  return st.stage === 'small' ? 0.33 + 0.33 * tp : 0.66 + 0.34 * tp;
}

/** The research readouts' daily step (RD-B16), on every research day after the projects and tuning.
 *  Software progress (gRate, OOM/day, a 14-day average): the Research view's OOM/year and the input of production.ts
 *  `rate` (until RD-L03): the change since the last research day of the lab's research recipe G (stacks.ts researchG:
 *  no public knowledge), both ends at the last day's base FLOP, so a new, bigger base does not count; adopted ideas
 *  (engineers' build system, 38) and tuning do. Public knowledge (pubRate, OOM/day, a 14-day average): the change of the
 *  diffused know-how's lift over own since the last research day (stacks.ts diffusedLift: rule A, C4 tacit knowledge; F1). */
export function softwareProgressDay(s: GameStateV2) {
  const res = s.player.research;
  if (res.gLast !== undefined && res.gLastF !== undefined) { // an older save's gLast was the whole G: restart there
    const d = researchG(s, res.gLastF) - res.gLast;
    res.gRate = (res.gRate ?? 0) + (Math.max(0, d) - (res.gRate ?? 0)) / 14;
  }
  res.gLastF = latestBaseFlop(s);
  res.gLast = researchG(s, res.gLastF);
  const pub = diffusedLift(s);
  if (res.pubLast !== undefined) res.pubRate = (res.pubRate ?? 0) + (pub - res.pubLast - (res.pubRate ?? 0)) / 14;
  res.pubLast = pub;
}

/** One day of capability research: assignment, research engineers, every ready project's lifecycle, the
 *  readouts. `ready` = capability projects in priority order that can take teams today. */
export function capResearchDay(s: GameStateV2, ctx: SystemCtx, ready: string[], queueBuild: (id: string, tw: number) => string) {
  const p = s.player;
  assignCapTeams(s, ready);
  const alloc = reAllocation(s);
  // SR-21: eval suites take their engineers and inference compute from the safety needs list (safety engineers, the
  // safety compute line), no longer from the capability engineers and the experiments pool.
  const ev = evalStaffToday(s);
  evalsDay(s, ctx, ev.re, evalM(s), ev.h100e);
  const avail = expFlopAllowed(s, 'cap', projectFlopPerDay(s)); // RD-A07: a pause = none
  // Experiment FLOP by need (RD-B08): each project in experiments with research engineers a full share.
  const sh = expShares(alloc, avail);
  // The unit project's inputs: a full project's share (RE_FULL_PROJECT of the needs' units; the whole pool for the first
  // project when nothing else wants FLOP), at the mean project's effective research engineers (L5).
  const inp = researchInputs(s, Math.max(sh.units, RE_FULL_PROJECT), avail, unitProjectRe(alloc));
  let used = 0;
  const lam = s.hidden.timeline.prod.lam;
  for (const id of ready) {
    const n = node(id) as TreeNodeDef;
    // A test that starts today gets research engineers (and FLOP) from tomorrow's allocation.
    const re = alloc.perProject.get(id) ?? 0;
    const flopDay = sh.perProject.get(id) ?? 0;
    const sci = sciOn(s, id);
    // Ideation: (m_IDEAS × capacity)^λ candidates' work per team-month; experiments: the experiment CES of the project's FLOP
    // and research-engineer labour (team-months per day at unit inputs: √RE_LABOUR_UNIT / 30, as one pair of teams).
    const ideasPerDay = sci.cap > 0 ? (Math.pow(inp.mIdeas * sci.cap, lam) * inp.speed) / (stagesOf(n).idea * 30) : 0;
    used += stepProject(s, ctx, n, { sci, ideasPerDay, rate: experimentRate(s, inp, re, flopDay), flopDay, X: inp.X, queueBuild: (tw) => queueBuild(id, tw) });
    const ts = p.tree[id];
    if (ts?.cap) ts.progress = capProgress(ts.cap);
  }
  softwareProgressDay(s);
  const g = stacksGEquiv(s);
  p.research.last = {
    re: { ops: r3(alloc.re.ops), exp: r3(alloc.re.exp) },
    idle: r3(alloc.idle),
    opsServed: opsServed(alloc),
    reProj: Object.fromEntries([...alloc.perProject.entries()].map(([k, v]) => [k, r3(v)])),
    flopProj: Object.fromEntries(sh.perProject), flopUsed: used, flopAvail: avail,
    x: { c: r3(inp.c), l: r3(inp.l), X: r3(inp.X), mExp: r3(inp.mExp), mIdeas: r3(inp.mIdeas) },
  };
  if (ctx.day % 7 === 0) {
    const h = p.research.hist;
    h.push({ day: ctx.day, g: Math.round(g * 1e4) / 1e4, n: STACK_KEYS.reduce((a, k) => a + p.research.stacks[k].n, 0) });
    if (h.length > 14) h.splice(0, h.length - 14);
  }
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Reopen a failed project as speculative: half the odds, a lower and wider prior (each time). A capability idea or axis, or a
 *  safety node (its programme's retry, SPEC-RESEARCH §2.4). */
export function reopenProject(s: GameStateV2, id: string): string | undefined {
  const n = node(id);
  const ts = s.player.tree[id];
  if (!n || !(isCapProject(n) || isSafetyProject(n)) || repeats(n)) return 'Only ideas and axes can be reopened';
  if (!ts || ts.status !== 'failed') return 'Only a failed project can be reopened';
  const spec = (ts.cap?.spec ?? 0) + 1;
  ts.status = 'researching';
  ts.progress = 0;
  ts.attempts = (ts.attempts ?? 1) + 1;
  ts.cap = freshCap(spec);
  return undefined;
}

/** Recent growth of the stacks: OOM (G-equivalent) and ideas adopted per day over the last samples (readout for the
 *  Blueprint's "adopted while it trains"). */
export function stackRate(s: GameStateV2): { oomPerDay: number; ideasPerDay: number } {
  const h = s.player.research.hist;
  if (h.length < 2) return { oomPerDay: 0, ideasPerDay: 0 };
  const a = h[0];
  const b = h[h.length - 1];
  const d = Math.max(1, b.day - a.day);
  return { oomPerDay: Math.max(0, (b.g - a.g) / d), ideasPerDay: Math.max(0, (b.n - a.n) / d) };
}

export { TREE };
