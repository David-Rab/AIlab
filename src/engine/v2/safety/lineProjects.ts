// Safety projects' inputs and the safety needs list (RD-R02b; SPEC-RESEARCH §2.3, §2.5). Owner: WS2. Since R3 the projects
// run the research lifecycle in models/research.ts (candidates, small test, frontier test, the finished-results log);
// this file gathers each project's inputs on the safety side (safProjectInputs: the science teams' capacity and taste, the
// safety AI labour multipliers, the engineers and compute the needs list gives the project) and prices the readouts (ETA,
// cycle) with research's pure rate functions (safetyRates, safetyEta).
//
// Research engineers (RD-A04, SR-21): one needs list in the player's order (research.safRe, set in LAB; models/research.ts
// allocate, the capability engineers' allocator): human review, spot-checks, deep looks, validation jobs, eval suites,
// foothold removals, line experiments (L6: a pool, the people it gets × the slot's m; each project's base need in priority
// order is SAF_RE_ASK labour units × its science staffing, the surplus spread evenly over the projects); the rest is idle. safetySpend sums the filled needs' staff and compute cost.
// Compute: the safety line after deep looks and eval suites (in the list's order) goes to validation and the projects in experiments by need (RD-R02a, the capability
// rule of RD-B08 expShares): each project's need is its ask × its agenda's computeNeed; a project with engineers takes
// its full share, one with none leaves its share unused (idle). AI labour enters as the effective-labour multipliers m_ideas and m_exp from
// the SAF_IDEAS / SAF_EXP work types (lineLabour, model v3 E2). Taste (safSciOn: the capabilities' human/AI mixture,
// models/research.ts sciTasteOf, on the safety model's SAF_IDEAS fit) is a readout here; no safety rate reads it.
import { HUMAN_REVIEW } from '../../../data/v2/danger';
import { DEEP_LOOK } from '../../../data/v2/agendas';
import { AGENDA_BY_ID, SAF_RE_ASK, SAF_STAGES } from '../../../data/v2/agendas';
import { RE_UNIT_HEADS } from '../../../data/v2/workTypes';
import { PHI_FLOP_PER_H100E_DAY } from '../../../data/v2/calibration';
import { DEFAULT_SAF_RE_ALLOC, SAF_RE_NEEDS } from '../../../data/v2/research';
import { evalH100eAsk, evalM, evalReDemand } from '../models/evals';
import { removalFte } from './footholds';
import { HEADS_PER_LABOUR_UNIT, allocate, isSafetyProject, safetyEta, safetyRates, sciTasteOf, type SafProjectInputs, type SafRates } from '../models/research';
import { jobComputeNeed, jobStaffing, liveJobs, validationDemand } from './validation';
import { PROJECT_BY_ID, isLineNode, type TreeNodeDef } from '../../../data/v2/tree';
import { aiIdeasShare, handedLabour, measuredLabour, researchMods, resetSafetyLabour, safetyLabour, sdAIOf, shiftFit, tasteLimitOf, type LabourOf } from '../departments/workfit';
import { believedProd } from '../production/believed';
import { trainNow } from '../models/stacks';
import type { AgendaId, DeepLook, GameStateV2, SafReNeed } from '../types';
import type { SciTaste } from '../models/research';
import { labReviewOn, reviewStaff } from '../core/safeguards';
import { aiRdShare } from './acts';
import { aarAuto, aarFindingOom } from './ideas';

const node = (id: string): TreeNodeDef | undefined => PROJECT_BY_ID[id];

const agendaOf = (n: TreeNodeDef) => n.agenda as AgendaId;

/** Safety research engineers (heads): who staffs deep looks, removals, validations and the line experiments (R8). */
export function safetyReHeads(s: GameStateV2): number {
  let h = 0;
  for (const t of s.player.teams) if (t.role === 're' && t.dept === 'saf') h += t.heads;
  return h;
}

/** SR-13b: safety research engineers human review on the lab's internal work takes: reviewStaff(human share of R&D), the
 *  people cost its safeguard line shows (the needs list reads it from the restraint outputs, restraintOut.ts). */
export function safeguardFte(s: GameStateV2): number {
  return labReviewOn(s) ? reviewStaff(1 - aiRdShare(s)) : 0;
}

/** Open deep looks (safety/deepLooks.ts): each asks DEEP_LOOK.engineers and DEEP_LOOK.compute of the line. The ones a framework
 *  hold waits on (asked by a rule) are the 'holdLooks' need, the others the 'looks' need (SPEC-LEVERS §4.3). */
export const countLooks = (looks: readonly DeepLook[]) => {
  let hold = 0, other = 0;
  for (const l of looks) if (!l.end) { if (l.why.includes('framework')) hold++; else other++; }
  return { hold, other };
};
const openLookCounts = (s: GameStateV2) => countLooks(s.player.safety.looks);
const looksOf = (s: GameStateV2, o?: { hold: number; other: number }) => o ?? openLookCounts(s);

// ───────────────────────────── inputs ─────────────────────────────

/** Science capacity and taste of the teams on a project. Capacity and taste are the capability projects' one function
 *  (models/research.ts sciTasteOf: the human/AI mixture T = (1 − s)·T_human + s·T_AI on the AIFM taste distribution,
 *  capacity-weighted; no star hires, those are the capability teams'), with the safety model's AI taste from its SAF_IDEAS
 *  fit and AI's share of the SAF_IDEAS labour as s (DD-13; departments/workfit.ts aiIdeasShare); on the benchmarked
 *  agendas F44 raises that fit (model v3 E14, safety/ideas.ts aarFindingOom). Taste sets candidate quality (models/research.ts), not any rate. */
export function safSciOn(s: GameStateV2, id: string, truth = true): SciTaste & { heads: number } {
  const n = node(id);
  if (!n) return { cap: 0, q: 1, heads: 0 };
  const sl = safetyLabour(s);
  const dG = aarFindingOom(s, agendaOf(n));
  // UB-2: the readouts (truth false) take the believed taste spread and the safety model's MEASURED fit
  // (measuredLabour) for AI taste and AI's share of the ideas; physics keeps the true ones.
  const m2b = truth ? s.hidden.timeline.prod.m2b : believedProd(s).mid.m2b;
  const mi = truth || !(sl.ideas.aiFte > 0) ? undefined : measuredLabour(s, sl.ideas);
  const fitI = mi ? mi.fit.fit : sl.ideas.fit.fit;
  const sAI = mi ? aiIdeasShare(sl.ideas.H, mi.fit.assist, mi.L) : sl.sAI;
  const sdAI = dG || mi ? sdAIOf(s.hidden.timeline, fitI + dG, 'SAF_IDEAS') : sl.sdAI;
  const sci = sciTasteOf(s, id, s.player.teams, { sdAI, sAI, m2b, tl: tasteLimitOf(s.hidden.timeline), star: 1 });
  let heads = 0;
  for (const t of s.player.teams) if (t.projectId === id && t.role === 'sci') heads += t.heads;
  return { ...sci, heads };
}

/** AI labour on a line's work (model v3 E2): the effective-labour multipliers m_ideas and m_exp that enter ideation
 *  (m_ideas × capacity) and ℓ (m_exp × engineers), and the share of the line's work AI does on its own (A = t × a ×
 *  Auto, stage-weighted; the weight of a FALSE result). Both come from the safety work types (departments/workfit.ts safetyLabour: SAF_IDEAS and
 *  SAF_EXP, coverage from the safety model's fit and horizon, AI FTE from the package's compute) through handedLabour,
 *  the capabilities CES with the Trusted-to-AI share. Per line: the agenda's automation factor (research/14 "Auto": AI
 *  speeds agendas whose outputs can be checked, Carlsmith 2025) is the share of the line's work inside the work type's
 *  coverage (a × Auto; Auto 1 = the work type, AG12's 0.2 barely automatable; P27's AAR harnesses close half the gap to
 *  1, safety/ideas.ts aarAuto, and add fit on SAF_*, workfit.ts safetyLabour; AG17's science teams add their harness's
 *  fit there too, model v3 E14), and F44 raises the safety model's fit on the benchmarked agendas' work (AG18 / AG03 /
 *  AG16: safety/ideas.ts aarFindingOom, E14). `aiRe`: the engineers' job's share of the line's test work (a reading is
 *  AI-run with it, R6). */
export function lineLabour(s: GameStateV2, ag: AgendaId, truth = true): { ideas: number; exp: number; aiShare: number; aiRe: number } {
  const sl = safetyLabour(s);
  if (sl.t <= 0) return { ideas: 1, exp: 1, aiShare: 0, aiRe: 0 };
  // UB-2: the readouts (truth false) use the believed production parameters and the measured fits.
  const P = truth ? s.hidden.timeline.prod : believedProd(s).mid;
  const auto = aarAuto(s, AGENDA_BY_ID[ag].auto);
  const dG = aarFindingOom(s, ag);
  const one = (x: LabourOf) => {
    if (x.aiFte <= 0) return { m: 1, A: 0 };
    const f = shiftFit(s.hidden.timeline, x.wt, truth ? x.fit : measuredLabour(s, x).fit, dG);
    return handedLabour(P, f.a * auto, x.t, x.H, x.AI, f.assist);
  };
  const e = one(sl.exp);
  const i = one(sl.ideas);
  // The share of the line's work AI does on its own: the ideas and experiments jobs' A weighted by their stage shares.
  return { ideas: i.m, exp: e.m, aiShare: SAF_STAGES.idea * i.A + (1 - SAF_STAGES.idea) * e.A, aiRe: e.A };
}
/** The multipliers alone (E1's plug). */
export function lineLabourMult(s: GameStateV2, ag: AgendaId, truth = true): { ideas: number; exp: number } {
  const l = lineLabour(s, ag, truth);
  return { ideas: l.ideas, exp: l.exp };
}

/** The safety projects in tree order, built on first use (not at load: models/research.ts may still be loading in an import cycle). */
let safetyProjects: TreeNodeDef[] | undefined;
const SAFETY_PROJECTS = () => (safetyProjects ??= Object.values(PROJECT_BY_ID).filter((n) => isSafetyProject(n)));

/** Safety projects in a test stage, in their programmes' priority order (ranked programmes first, then tree order; R4: a
 *  project in tests keeps its engineers after its scientists have moved on to the programme's next project; ideation takes
 *  no engineers), optionally counting `extra` as one (previews). */
function experimenting(s: GameStateV2, extra?: string): string[] {
  const order = s.player.research.programmeOrder;
  const rank = (n: TreeNodeDef) => { const i = order.indexOf(n.agenda as AgendaId); return i < 0 ? Infinity : i; };
  return SAFETY_PROJECTS()
    .filter((n) => n.id === extra || (s.player.tree[n.id]?.status === 'researching' && !!s.player.tree[n.id]?.cap?.test))
    .sort((a, b) => rank(a) - rank(b))
    .map((n) => n.id);
}

/** H100e left for validation jobs and line experiments (the safety line after deep looks and eval suites; a readout). */
export const linePoolH100e = (s: GameStateV2): number => safAllocation(s).pool;

/** SR-21: a safety need's compute (H100e): its ask and what the safety line gave it. */
export interface SafCompute { ask: number; got: number }
/** The safety compute line (H100e): split.safety of the online compute (RD-A05a's flat allocation). */
export const safetyLineH100e = (s: GameStateV2) => s.player.computeOnline * Math.max(0, s.player.split.safety);

/** Today's safety research-engineer and compute allocation (SR-21: LAB's one needs list). Heads are heads. */
export interface SafAlloc {
  /** Engineers not on review, spot-checks, deep looks or removals; on line experiments; on validation jobs (SR-09; valPool = their
   *  H100e of the line); idle (no need takes them); on human review (the 'review' need, SR-21: in the list). */
  free: number; exp: number; validation: number; valPool: number; idle: number; safeguards: number;
  /** RD-A04 / SR-21: capacity (heads), each need's demand and what it got (player's order). */
  heads: number; demand: Record<SafReNeed, number>; got: Record<SafReNeed, number>;
  /** SR-21: each need's compute on the safety line (H100e). Deep looks and evals ask a fixed amount, filled in the needs
   *  list's order; validation jobs and line experiments share what is left by need (RD-B08 rule). computeIdle = the
   *  line's H100e no need uses. */
  compute: Record<SafReNeed, SafCompute>; line: number; computeIdle: number;
  /** Engineers and experiment FLOP per day per project in experiments. `re` is EFFECTIVE heads (L6: the safety slot's m is
   *  in it already); `exp` and `got.safExp` are the people. */
  re: Map<string, number>; flop: Map<string, number>;
  /** Pool left for validation and line experiments (H100e) and the line experiments' share of it per agenda. */
  pool: number; share: Partial<Record<AgendaId, number>>;
}
/** SR-21: share of a need's staff served today (1 with no demand). */
export function needServed(s: GameStateV2, k: SafReNeed): number {
  const a = safAllocation(s);
  return a.demand[k] > 1e-12 ? Math.min(1, a.got[k] / a.demand[k]) : 1;
}
/** L6: safety research engineers (heads) a need `k` would gain if its demand rose by `add` today, at its place in the
 *  player's order: the needs list is served by priority, so a new removal or suite claims what the needs above it
 *  leave (the line experiments' surplus included); no one has to be idle. */
export function needRoom(s: GameStateV2, k: SafReNeed, add: number): number {
  const a = safAllocation(s);
  const order = s.player.research.safRe ?? DEFAULT_SAF_RE_ALLOC;
  const d = a.demand;
  return Math.max(0, allocate(a.heads, order, { ...d, [k]: d[k] + Math.max(0, add) })[k] - allocate(a.heads, order, d)[k]);
}
/** RF-S11 (SR-21): human review's catch at the staffing it gets: HUMAN_REVIEW × the 'review' need's served share (an
 *  unstaffed review stops nothing). Staffing is the player's own quantity, so the believed readouts use it too. */
export const reviewCatch = (s: GameStateV2): number => HUMAN_REVIEW * needServed(s, 'review');
/** Today's allocation is memoised per state and day (understanding and the readouts ask for it many times a tick); the
 *  research system and every player action recompute it (resetSafAllocation). Previews (extra) are never memoised. */
const allocMemo = new WeakMap<GameStateV2, { day: number; a: SafAlloc }>();
export const resetSafAllocation = (s: GameStateV2) => {
  allocMemo.delete(s);
  resetSafetyLabour(s); // the safety agents' labour reads the same inputs (teams, Trusted to AI, the package)
};
/** Hand the safety line's compute to the needs that ask, in the list's order; what is left. */
function fillCompute(compute: Record<SafReNeed, SafCompute>, order: readonly SafReNeed[], line: number): number {
  let left = line;
  for (const k of order) {
    const c = compute[k];
    if (!c || c.ask <= 0) continue;
    c.got = Math.min(left, c.ask);
    left -= c.got;
  }
  return left;
}
/** `openLooks`: the open deep looks a preview runs with (a queue run forward, lookNow.ts), instead of the state's (not memoised). */
export function safAllocation(s: GameStateV2, extra?: string, openLooks?: { hold: number; other: number }): SafAlloc {
  const memo = extra === undefined && openLooks === undefined;
  if (memo) {
    const hit = allocMemo.get(s);
    if (hit && hit.day === s.time.day) return hit.a;
  }
  const heads = safetyReHeads(s);
  const ids = experimenting(s, extra);
  // L6 (LABOUR-ROUND §3.2): the line experiments' engineers are one POOL, as the capability engineers' (L5). A project in
  // tests asks a fixed SAF_RE_ASK labour units (R4: no longer scaled by its science staffing, its scientists leave during the
  // tests; as a capability project's RE_FULL_PROJECT), in EFFECTIVE heads (x quality, AI labour included). The pool is the people the needs list
  // gives line experiments x the safety slot's m (the needs list is in people, as every other need); the base needs are
  // served in priority order, the last one partial, and what is left is spread evenly over the programmes in experiments.
  // A project's compute need is its agenda's computeNeed (capability C_UNITs).
  const ask = new Map<string, number>();
  const need = new Map<string, number>();
  let askSum = 0;
  let needSum = 0;
  for (const id of ids) {
    const x = SAF_RE_ASK * HEADS_PER_LABOUR_UNIT;
    const k = AGENDA_BY_ID[agendaOf(node(id) as TreeNodeDef)].computeNeed;
    ask.set(id, x);
    need.set(id, k);
    askSum += x;
    needSum += k;
  }
  const mSaf = evalM(s);
  // SR-21: one needs list; human review (SR-13b's pre-commit) and eval suites (the capability engineers' 'evals' need)
  // are needs in it; eval staff are safety engineers (heads = team-equivalents × RE_UNIT_HEADS).
  // L3: the AI staff level's people (review, spot-checks) are safety's restraint outputs (restraintOut.ts), as stored.
  const out = s.player.safety.restraintOut;
  const looks = looksOf(s, openLooks);
  const demand: Record<SafReNeed, number> = {
    review: out.reviewStaff, spotCheck: out.spotStaff, holdLooks: looks.hold * DEEP_LOOK.engineers, looks: looks.other * DEEP_LOOK.engineers, validation: validationDemand(s), evals: evalReDemand(s, mSaf) * RE_UNIT_HEADS,
    removal: removalFte(s), safExp: askSum / mSaf, // people: the base needs (effective) / m_SAF_EXP
  };
  const order = s.player.research.safRe ?? DEFAULT_SAF_RE_ALLOC;
  const got = allocate(heads, order, demand);
  const free = Math.max(0, heads - got.review - got.spotCheck - got.holdLooks - got.looks - got.removal);
  // L6: the people no need takes go to the line experiments (a player cap on the need still holds): the surplus.
  const spare = Math.max(0, heads - SAF_RE_NEEDS.reduce((a, k) => a + got[k], 0));
  if (ids.length && spare > 1e-12) {
    const sh = order.share.safExp;
    const lim = Math.min(order.max.safExp ?? Infinity, sh === undefined ? Infinity : sh * heads);
    got.safExp += Math.max(0, Math.min(spare, lim - got.safExp));
  }
  // The pool (effective heads): base needs in priority order (the last partial), then the rest evenly over the programmes.
  let left = got.safExp * mSaf;
  const re = new Map<string, number>();
  for (const id of ids) {
    const x = Math.min(ask.get(id) ?? 0, left);
    left -= x;
    re.set(id, x);
  }
  if (ids.length && left > 1e-12) for (const id of ids) re.set(id, (re.get(id) ?? 0) + left / ids.length);
  const exp = got.safExp; // people
  // SR-21 compute: the safety line's sub-uses. Deep looks (DEEP_LOOK.compute of the line each) and eval suites (H100e at the
  // engineers they got) ask fixed amounts, filled in the list's order; the rest goes to validation and line experiments.
  const line = safetyLineH100e(s);
  const compute = Object.fromEntries(SAF_RE_NEEDS.map((k) => [k, { ask: 0, got: 0 }])) as Record<SafReNeed, SafCompute>;
  compute.holdLooks.ask = line * DEEP_LOOK.compute * looks.hold;
  compute.looks.ask = line * DEEP_LOOK.compute * looks.other;
  compute.evals.ask = evalH100eAsk(s, mSaf, got.evals / RE_UNIT_HEADS);
  const pool = Math.max(0, fillCompute(compute, order.order, line));
  const flopPerH = PHI_FLOP_PER_H100E_DAY * Math.pow(10, trainNow(s));
  const flop = new Map<string, number>();
  const share: Partial<Record<AgendaId, number>> = {};
  // SR-09: staffed validation jobs take their compute need from the same pool, by need (the lines' shares shrink).
  let valNeed = 0;
  if (got.validation > 0) {
    const staffed = jobStaffing(s, got.validation);
    for (const j of liveJobs(s)) if ((staffed.get(j.id) ?? 0) > 0) valNeed += jobComputeNeed(s, j);
  }
  const den = needSum + valNeed;
  let expH = 0;
  for (const id of ids) {
    // By need (RD-B08 rule): a project with engineers takes its full share; one with none leaves it unused.
    const f = den > 0 && (re.get(id) ?? 0) > 0 ? (need.get(id) ?? 0) / den : 0;
    flop.set(id, pool * f * flopPerH);
    expH += pool * f;
    const ag = agendaOf(node(id) as TreeNodeDef);
    share[ag] = (share[ag] ?? 0) + f;
  }
  const valPool = den > 0 ? (pool * valNeed) / den : 0;
  compute.validation = { ask: valPool, got: valPool };
  compute.safExp = { ask: den > 0 ? (pool * needSum) / den : 0, got: expH };
  let cUsed = 0;
  for (const k of SAF_RE_NEEDS) cUsed += compute[k].got;
  let used = 0;
  for (const k of SAF_RE_NEEDS) used += got[k];
  const a: SafAlloc = {
    free, exp, validation: got.validation, valPool, idle: Math.max(0, heads - used), safeguards: got.review, heads, demand, got,
    compute, line, computeIdle: Math.max(0, line - cUsed),
    re, flop, pool, share,
  };
  if (memo) allocMemo.set(s, { day: s.time.day, a });
  return a;
}

/** A safety project's inputs today (SPEC-RESEARCH §2.5; models/research.ts SafProjectInputs): the science teams' capacity
 *  and taste (safSciOn; `cap` previews another capacity), the safety AI labour multiplier on ideas, the line's experiment
 *  multiplier over the safety slot's (L6: `re` is EFFECTIVE, the pool carries the slot's m; what is line-specific on top
 *  of it, the programme's Auto, a sandbagging model, the AAR finding gain, the readouts' belief, enters once), and the
 *  engineers and FLOP per day the needs list gives it. `truth` false: the readouts' believed inputs (UB-2). */
export function safProjectInputs(s: GameStateV2, id: string, alloc: SafAlloc, cap?: number, truth = true): SafProjectInputs {
  const n = node(id) as TreeNodeDef;
  const m = lineLabour(s, agendaOf(n), truth);
  const sci = safSciOn(s, id, truth);
  return { sci: cap === undefined ? sci : { ...sci, cap }, mIdeas: m.ideas, kLine: m.exp / evalM(s), re: alloc.re.get(id) ?? 0, flop: alloc.flop.get(id) ?? 0, aiRe: m.aiRe };
}
/** A safety project's stage rates today (models/research.ts safetyRates) at its inputs; `truth` false: the believed
 *  production parameters (UB-2). */
export function safProjectRates(s: GameStateV2, id: string, alloc: SafAlloc, cap?: number, truth = true): SafRates {
  const P = truth ? s.hidden.timeline.prod : believedProd(s).mid;
  return safetyRates(P, researchMods(s).speed, node(id) as TreeNodeDef, safProjectInputs(s, id, alloc, cap, truth));
}

// ───────────────────────────── readouts ─────────────────────────────

/** Days to a project's result at today's inputs (Infinity with no input; models/research.ts safetyEta). `cap` previews
 *  another science capacity. A project not in its test is priced at the engineers and compute it would get once it is. */
export function lineEtaDays(s: GameStateV2, id: string, cap?: number): number {
  const n = node(id);
  if (!n || !isLineNode(n)) return Infinity;
  const ts = s.player.tree[id];
  return safetyEta(n, ts?.status === 'researching' ? ts.cap : undefined, safProjectRates(s, id, safAllocation(s, id), cap, false));
}

/** Days of a clean pass of a project (its ideation, then its tests, no drops) at today's inputs: the days between results
 *  of a follow-up. `cap` previews another science capacity. */
export function lineCycleDays(s: GameStateV2, id: string, cap?: number): number {
  const n = node(id);
  if (!n || !isLineNode(n)) return Infinity;
  return safetyEta(n, undefined, safProjectRates(s, id, safAllocation(s, id), cap, false));
}

/** The line projects teams work on, with their science teams. */
export function lineProjectsOf(s: GameStateV2, ag: AgendaId): string[] {
  const out = new Set<string>();
  for (const t of s.player.teams) {
    const n = t.role === 'sci' && t.projectId ? node(t.projectId) : undefined;
    if (n && n.agenda === ag && isLineNode(n)) out.add(n.id);
  }
  return [...out];
}

