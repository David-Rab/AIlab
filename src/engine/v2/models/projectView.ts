// One project view for both research departments (safety rework R8; SPEC-RESEARCH §2.14). A capability project and a safety
// programme's current project run the same lifecycle (models/research.ts: ideas, small test, big or frontier test, build-in
// for capability), so RESEARCH › Portfolio shows both in one row format and one drawer from this one view: what it produces,
// the stage track, when the result comes, the chance it works, the expected effect with its range, the teams, AI's share of
// its tests, what limits it. Everything here is what the player's lab knows (beliefs, its own allocations and inputs, public
// reference points); a candidate's hidden truth is never read.
import { MAX_DROPS, PICK_AT, PROJECT_MAX_TEAMS, PROJECT_SD, RE_FULL_PROJECT } from '../../../data/v2/research';
import { COLUMN_LABEL } from '../../../data/v2/teams';
import { PROJECT_BY_ID, TREE, lineNodeId, type TreeNodeDef } from '../../../data/v2/tree';
import { AGENDA_BY_ID, SAF_RE_ASK } from '../../../data/v2/agendas';
import { SAFETY_ITEM_BY_ID, programmeMainItem } from '../../../data/v2/safetyItems';
import { buildEtas } from '../departments/build';
import { measuredLabour, workContext } from '../departments/workfit';
import { believedElasticities } from '../production/believed';
import { posteriorBand, lineTeams } from '../safety/agendas';
import { HEADS_PER_LABOUR_UNIT, attemptOdds, believedSciOn, capEta, isBinaryProject, isCapProject, isSafetyProject, isUnlockProject, linePool, poolMean, priorMean, projectExpInputs, reAllocation, safetyEta, safetyKind, safetyPub, teamsWanted, wantIsAuto, wantKey } from './research';
import { lineLabour, safAllocation, safProjectRates, safSciOn } from '../safety/lineProjects';
import { METHOD_MAX } from '../safety/items';
import { nodeStatus, programmeCurrent, projectReady } from './tree';
import type { AgendaId, Candidate, CapProjectState, GameStateV2, ItemId, StackKey } from '../types';

export { PROJECT_MAX_TEAMS };

/** The four steps of a capability project's life the player sees (MODEL-V3 §5.3; RD-R07: no zero-length result step): ideas,
 *  small test, big (scale) test, build-in (adoption by the engineers). A safety project has no build-in (safety adopts its
 *  result itself) and its big test is the frontier test. */
export const STAGES = ['ideation', 'small', 'scale', 'adoption'] as const;
/** An unlock project's steps: approaches, one test (the scale work folded in), then the build-in (safety: no build-in). */
export const UNLOCK_STAGES = ['ideation', 'small', 'adoption'] as const;
export type StageId = (typeof STAGES)[number] | (typeof UNLOCK_STAGES)[number];

/** The track a project shows (ids in order). */
export function stagesOfView(v: Pick<ProjectView, 'dept' | 'binary'>): readonly StageId[] {
  if (v.dept === 'saf') return v.binary ? ['ideation', 'small'] : ['ideation', 'small', 'scale'];
  return v.binary ? UNLOCK_STAGES : STAGES;
}

export interface ProjectTeamView { id: string; specialty?: string; heads: number; match: boolean; why: string }
/** What the row's tag says the project gives (VOCAB: see = an instrument, stop = a safeguard, fix = a training method). */
export type ProjectTag = 'capability' | 'see' | 'stop' | 'fix' | 'unlock';
/** The expected effect in the project's own unit: × on a know-how area or domain, % of an instrument's reliability / a
 *  safeguard's stop rate / a method's strength as published, or percentage points on the item a version improves. */
export interface ProjectEffect { unit: 'x' | 'pct' | 'pts'; best: number; lo: number; hi: number }
/** A candidate (an idea or approach) as the drawer lists it. */
export interface CandidateView { src?: 'human' | 'ai'; status: 'testing' | 'waiting'; effect: ProjectEffect }
/** What a project makes (the UI words it). `version`: the next version of an owned item. */
export interface ProjectMakes { kind: 'instrument' | 'method' | 'safeguard' | 'unlock' | 'version' | 'effect'; name: string; version?: number }

export interface ProjectView {
  /** The project's node. */
  id: string;
  /** The row's and drawer's key: a capability project's node; a safety programme's follow-up node (stable while the
   *  programme moves on to its next project; drag, drop, teams wanted and the drawer use it). */
  rowId: string;
  dept: 'cap' | 'saf';
  /** Safety: the programme. */
  programme?: AgendaId;
  /** The row's name: a capability project's own, a safety programme's. */
  name: string;
  /** Safety: the project it is working on now (the programme's current project). */
  projectName?: string;
  tag: ProjectTag;
  /** An ongoing programme (capability line, safety version project) or a one-off project. */
  kind: 'line' | 'idea' | 'axis';
  column: string;
  area: string;
  /** Capability: the stack the effect enters. */
  stack?: StackKey;
  /** Works or does not (an unlock, an approach): one test stage, no effect band. */
  binary: boolean;
  /** RD-R05: a capability unlock project. */
  unlock: boolean;
  makes: ProjectMakes;
  /** Safety: the owned item this project improves (a version project) or replaces, with your estimate of it now. */
  improves?: { item: ItemId; name: string; version: number; est: number; estSd: number };
  /** Where it is: waiting (not ready / no teams), running, adopting (capability build-in), failed, known. */
  state: 'waiting' | 'running' | 'adopting' | 'failed' | 'known';
  stage: StageId;
  /** Share of the current stage done (0..1). */
  stageFrac: number;
  /** Why it waits (not ready), if it does. */
  wait?: string;
  /** Rank in its department's priority list (1 = top), 0 if not on it. */
  rank: number;
  want: number;
  /** B4: teams wanted is "auto" (the game picks by priority and fit); `want` is then the number placed. */
  auto: boolean;
  teams: ProjectTeamView[];
  /** Science capacity and taste on it (taste: a Strong team without AI = 1). */
  sciCap: number;
  taste: number;
  /** Candidates found and waiting, the number a team picks from. */
  cands: number;
  pickAt: number;
  /** The candidates held: the one in test first, then the waiting ones. */
  candidates: CandidateView[];
  /** Belief about the candidate in test (small-scale effect, project unit) and its scale exponent and its relative slope beyond the test scale. */
  belief?: { mu: number; sd: number; sMu: number; sSd: number; kMu: number; nov: number; b: number; tested: boolean };
  /** A finished result's estimate at the lab's latest base. */
  result?: { est: number; estSd: number; day: number };
  /** The expected effect of the next result with its 90% range; none before a capability idea's first test. */
  effect?: ProjectEffect;
  /** Chance the direction works in this world (ideas and axes; 1 for lines). */
  odds: number;
  spec: number;
  drops: number;
  maxDrops: number;
  /** Research inputs today: research-engineer people (human team-equivalents; safety: heads) on it and the same in EFFECTIVE
   *  units with AI help (reEff = re × m; L7), experiment FLOP per day, the project's experiment compute c and labour ℓ
   *  (leader day 0 = 1), its CES throughput X, and what binds it. */
  re: number;
  reEff: number;
  flopDay: number;
  c: number;
  l: number;
  X: number;
  /** BELIEVED elasticities of the experiment rate to compute and to research-engineer labour (what binds). RD-UI0a: from
   *  the published prior on the production parameters (production/believed.ts), never the hidden draw. */
  eC: number;
  eL: number;
  eCBand: [number, number];
  eLBand: [number, number];
  bound: 'compute' | 'labour' | 'none';
  /** AI's share of the work in its tests (measured), and what holds the project back, if something does. */
  aiShare: number;
  limited?: 'research engineers';
  /** Estimated days to the next result (lines) or to the result (ideas, axes), and its parts. Infinity = stalled. */
  eta: number;
  etaParts: { ideation: number; experiments: number };
  /** Lines: the pool (research input since the start over n₀), the line's realised OOM, the next idea's prior (OOM per
   *  idea at the taste of the teams on it), research input so far, ideas found, results waiting to be built in. */
  line?: { r: number; R: number; harder: number; realised: number; nextPrior: number; input: number; gen: number; pending: number };
  /** Capability adoption: engineers' team-weeks and days left. */
  adoption?: { tw: number; eta: number };
}

const node = (id: string): TreeNodeDef | undefined => PROJECT_BY_ID[id];
const Z90 = 1.64;
const X10 = (oom: number) => Math.pow(10, oom);

/** Yesterday's experiment FLOP of a project (research.last.flopProj: its share of the FLOP available after evals, as
 *  models/research.ts capResearchDay / expShares); 0 when it got none or before the first day. */
const flopOfProject = (s: GameStateV2, id: string): number => s.player.research.last?.flopProj?.[id] ?? 0;

/** A project the portfolio shows: a capability project or a safety programme's project. */
const isProject = (n: TreeNodeDef | undefined): n is TreeNodeDef => !!n && (isCapProject(n) || isSafetyProject(n));

// ───────────────────────────── parts ─────────────────────────────

/** The stage the lifecycle is in and its share done. */
function lifecycleOf(n: TreeNodeDef, st: CapProjectState | undefined): { stage: StageId; stageFrac: number } {
  let stage: StageId = 'ideation';
  let stageFrac = 0;
  if (st) {
    if (st.stage === 'small' || st.stage === 'scale') {
      stage = st.stage;
      stageFrac = st.test && st.test.workNeed > 0 ? Math.min(1, st.test.work / st.test.workNeed) : 0;
    } else if (st.stage === 'adopting') stage = 'adoption';
    else stageFrac = Math.min(1, (st.cands.length + st.idea) / PICK_AT);
  }
  if (n.kind === 'line' && st?.pending?.length && stage === 'ideation' && !st.test) stageFrac = Math.min(1, (st.cands.length + st.idea) / PICK_AT);
  return { stage, stageFrac };
}

/** The science teams on a project. */
function teamsOnProject(s: GameStateV2, id: string, n: TreeNodeDef): ProjectTeamView[] {
  return s.player.teams.filter((t) => t.role === 'sci' && t.projectId === id).map((t) => ({
    id: t.id, ...(t.specialty ? { specialty: t.specialty } : {}), heads: t.heads, match: t.specialty === n.column, why: t.why ?? 'Placed by the assignment',
  }));
}

/** The project's inputs and ETA as its department prices them. */
interface Inputs {
  re: number; reEff: number; c: number; l: number; X: number; flopDay: number;
  eta: { ideation: number; experiments: number }; sci: { cap: number; q: number };
  aiShare: number; limited: boolean;
}

/** Capability: the research engineers' pool (reAllocation), the project's CES inputs and the one capability ETA (capEta). */
function capInputs(s: GameStateV2, id: string, running: boolean): Inputs {
  const sci = believedSciOn(s, id); // UB-2: believed taste (was the true AI taste); capacity is a fact
  const reAlloc = reAllocation(s); // when it is not experimenting today, read the inputs it would get (reIfJoined; FLOP by need, RD-B08)
  const { re: reEff, cc, l, X } = projectExpInputs(s, id, reAlloc); // effective team-equivalents (L5)
  const e = running ? capEta(s, id, sci) : { ideation: 0, experiments: 0 };
  const exp = measuredLabour(s, workContext(s).slots.EXP);
  return {
    re: reEff / reAlloc.m, reEff, c: cc, l, X, flopDay: flopOfProject(s, id), eta: { ideation: e.ideation, experiments: e.experiments }, sci,
    aiShare: exp.A, limited: !!s.player.tree[id]?.cap?.test && reEff < RE_FULL_PROJECT - 1e-9,
  };
}

/** Safety: the needs list's engineers and compute for the project (safAllocation, previewed when it is not in tests yet), the
 *  science teams' believed capacity and taste, and the safety ETA at the believed rates. */
function safInputs(s: GameStateV2, id: string, n: TreeNodeDef, st: CapProjectState | undefined, running: boolean): Inputs {
  const al = safAllocation(s, st?.test ? undefined : id);
  const rates = safProjectRates(s, id, al, undefined, false);
  const reEff = al.re.get(id) ?? 0;
  const ask = SAF_RE_ASK * HEADS_PER_LABOUR_UNIT;
  const ideation = safetyEta(n, st, { ideasPerDay: rates.ideasPerDay, exp: Infinity }); // the ideas step alone
  const tests = safetyEta(n, st, { ideasPerDay: Infinity, exp: rates.exp }); // the test work alone
  const lab = lineLabour(s, n.agenda as AgendaId, false);
  const sci = safSciOn(s, id, false);
  return {
    re: reEff, reEff, c: rates.c, l: rates.l, X: rates.X, flopDay: al.flop.get(id) ?? 0, sci,
    eta: running ? { ideation, experiments: tests } : { ideation: 0, experiments: 0 }, aiShare: lab.aiRe, limited: !!st?.test && reEff < ask - 1e-9,
  };
}

/** What a project makes, in the player's terms (the UI words it). */
function makesOf(s: GameStateV2, n: TreeNodeDef): ProjectMakes {
  if (isCapProject(n)) {
    if (n.effect?.stack) return { kind: 'effect', name: COLUMN_LABEL[n.column] };
    return { kind: n.effect?.domains || n.effect?.data ? 'effect' : 'unlock', name: n.name };
  }
  const o = n.output;
  if (n.followUp) {
    const main = programmeMainItem(n.agenda as AgendaId, (i) => !!s.player.safety.items[i]);
    return { kind: 'version', name: main?.name ?? n.name, version: (s.player.safety.items[main?.id ?? '']?.version ?? 0) + 1 };
  }
  if (!o || o.kind === 'unlock') return { kind: 'unlock', name: n.name };
  const have = s.player.safety.items[o.item];
  return { kind: o.kind, name: SAFETY_ITEM_BY_ID[o.item]?.name ?? n.name, ...(have ? { version: have.version + 1 } : {}) };
}

/** The tag the row carries: capability, or what the safety project gives (see = an instrument, stop = a safeguard, fix = a
 *  training method; a version project gives what its programme's main item is). */
function tagOf(s: GameStateV2, n: TreeNodeDef): ProjectTag {
  if (isCapProject(n)) return 'capability';
  const k = n.followUp ? programmeMainItem(n.agenda as AgendaId, (i) => !!s.player.safety.items[i])?.kind : safetyKind(n);
  return k === 'instrument' ? 'see' : k === 'safeguard' ? 'stop' : k === 'method' ? 'fix' : 'unlock';
}

/** The owned item a version project improves (its programme's main item) with the lab's estimate of it. */
function improvesOf(s: GameStateV2, n: TreeNodeDef): ProjectView['improves'] {
  const o = n.followUp ? programmeMainItem(n.agenda as AgendaId, (i) => !!s.player.safety.items[i]) : undefined;
  const it = o ? s.player.safety.items[o.id] : undefined;
  return o && it ? { item: o.id, name: o.name, version: it.version, est: it.est, estSd: it.estSd } : undefined;
}

/** A belief (mean, sd in the project's unit) as the effect the row shows. Capability stack effects are OOM (shown as ×),
 *  a capability design effect and a safety item's strength are 0–1 or × already, a version's gain is in logit units at the
 *  improved item's level (points of the item, Δ·p(1−p)). */
function effectOf(n: TreeNodeDef, mu: number, sd: number, at?: number): ProjectEffect {
  const lo = mu - Z90 * sd;
  const hi = mu + Z90 * sd;
  if (isCapProject(n)) {
    const x = n.effect?.stack ? X10 : (o: number) => o;
    return { unit: 'x', best: x(mu), lo: x(lo), hi: x(hi) };
  }
  if (n.followUp) {
    const g = (at ?? 0.5) * (1 - (at ?? 0.5));
    return { unit: 'pts', best: mu * g, lo: Math.max(0, lo) * g, hi: Math.max(0, hi) * g };
  }
  const top = safetyKind(n) === 'method' ? METHOD_MAX : 1; // a method's strength is relative to the published effect
  const c = (x: number) => Math.max(0, Math.min(top, x));
  return { unit: 'pct', best: c(mu), lo: c(lo), hi: c(hi) };
}

/** The expected effect of the next result: the candidate in test, else (safety) the published prior with its stated range,
 *  else (capability line) the pool's prior; none for a binary project and for a capability idea before its first test. */
function expectedEffect(s: GameStateV2, n: TreeNodeDef, st: CapProjectState | undefined, sci: { q: number }, line: ProjectView['line'], at?: number): ProjectEffect | undefined {
  if (isBinaryProject(n)) return undefined;
  const tc = st?.test?.c;
  if (tc) return effectOf(n, tc.mu, tc.sd, at);
  const res = st?.result ?? st?.pending?.[st.pending.length - 1];
  if (res && isCapProject(n)) return effectOf(n, res.est, res.estSd);
  if (line) return effectOf(n, line.nextPrior, 0);
  if (isSafetyProject(n)) {
    const mu = n.followUp ? priorMean(s, n, { q: sci.q }) : safetyPub(n);
    return effectOf(n, mu, mu * PROJECT_SD, at);
  }
  return undefined;
}

/** The candidates the project holds: the one in test, then the waiting ones. */
function candidatesOf(n: TreeNodeDef, st: CapProjectState | undefined, at?: number): CandidateView[] {
  const one = (c: Candidate, status: CandidateView['status']): CandidateView => ({ ...(c.src ? { src: c.src } : {}), status, effect: effectOf(n, c.mu, c.sd, at) });
  return [...(st?.test ? [one(st.test.c, 'testing' as const)] : []), ...(st?.cands ?? []).map((c) => one(c, 'waiting'))];
}

/** A line's pool: the returns law with the next idea's prior (a capability line; a safety version project reads its
 *  programme's pool in the engine, here it only has the results counted). */
function linePoolView(s: GameStateV2, n: TreeNodeDef, st: CapProjectState | undefined, q: number, capSci: number): ProjectView['line'] {
  if (n.kind !== 'line') return undefined;
  const pl = linePool(s, n);
  const R = pl.n0 + (st?.pool ?? 0);
  return {
    r: pl.r, R, harder: R / pl.n0, realised: pl.r * Math.log10(R / pl.n0), nextPrior: poolMean(pl, st?.pool ?? 0, capSci > 0 ? q : 1, 1),
    input: st?.input ?? 0, gen: Math.max(0, (st?.gen ?? 1) - 1), pending: st?.pending?.length ?? 0,
  };
}

/** Capability build-in: the engineers' team-weeks and days left for the result's build item. */
function adoptionOf(s: GameStateV2, st: CapProjectState | undefined): ProjectView['adoption'] {
  const bid = st?.result?.buildId ?? st?.pending?.find((r) => r.buildId)?.buildId;
  const it = bid ? s.player.build.queue.find((q) => q.id === bid) : undefined;
  return bid && it ? { tw: Math.max(0, it.needTW - it.doneTW), eta: buildEtas(s).etas.get(bid) ?? Infinity } : undefined;
}

/** Where the project is in its life. */
function stateOf(s: GameStateV2, id: string, st: CapProjectState | undefined, teams: number): { state: ProjectView['state']; ready: true | string } {
  const ts = s.player.tree[id];
  const ready = projectReady(s, id);
  const state: ProjectView['state'] = nodeStatus(s, id) === 'known' ? 'known' : ts?.status === 'failed' ? 'failed' : st?.stage === 'adopting' ? 'adopting'
    : ready === true && (teams > 0 || !!st?.test) ? 'running' : 'waiting';
  return { state, ready };
}

// ───────────────────────────── the view ─────────────────────────────

/** Everything the lifecycle parts share, gathered once. */
interface Ctx { s: GameStateV2; id: string; n: TreeNodeDef; cap: boolean; st: CapProjectState | undefined; teams: ProjectTeamView[]; inp: Inputs; state: ProjectView['state']; ready: true | string; improves: ProjectView['improves'] }

/** What the project is: its names, tag, kind, what it makes. */
function identityOf(c: Ctx): Pick<ProjectView, 'id' | 'rowId' | 'dept' | 'programme' | 'name' | 'projectName' | 'tag' | 'kind' | 'column' | 'area' | 'stack' | 'binary' | 'unlock' | 'makes' | 'improves'> {
  const { s, id, n, cap } = c;
  const programme = cap ? undefined : (n.agenda as AgendaId);
  return {
    id, rowId: cap ? id : lineNodeId(programme as AgendaId), dept: cap ? 'cap' : 'saf', ...(programme ? { programme, projectName: n.name } : {}),
    name: programme ? AGENDA_BY_ID[programme].name : n.name, tag: tagOf(s, n), kind: n.followUp ? 'line' : n.kind ?? 'idea', column: n.column, area: COLUMN_LABEL[n.column],
    ...(n.effect?.stack ? { stack: n.effect.stack } : {}), binary: isBinaryProject(n), unlock: isUnlockProject(n), makes: makesOf(s, n), ...(c.improves ? { improves: c.improves } : {}),
  };
}

/** Where it stands: state, stage, rank, teams and the candidates it holds. */
function standingOf(c: Ctx): Pick<ProjectView, 'state' | 'stage' | 'stageFrac' | 'wait' | 'rank' | 'want' | 'auto' | 'teams' | 'sciCap' | 'taste' | 'cands' | 'pickAt' | 'candidates'> {
  const { s, id, n, cap, st, teams, inp } = c;
  const { stage, stageFrac } = lifecycleOf(n, st);
  const auto = wantIsAuto(s, wantKey(id));
  const rank = cap ? s.player.research.queue.filter((x) => isCapProject(node(x))).indexOf(id) + 1 : s.player.research.programmeOrder.indexOf(n.agenda as AgendaId) + 1;
  return {
    state: c.state, stage, stageFrac, ...(c.ready !== true && c.state !== 'known' ? { wait: c.ready } : {}), rank,
    want: auto ? teams.length : teamsWanted(s, wantKey(id)), auto, teams, sciCap: inp.sci.cap, taste: inp.sci.q, cands: st?.cands.length ?? 0, pickAt: PICK_AT, candidates: candidatesOf(n, st, c.improves?.est),
  };
}

/** The belief about the candidate in test, and a finished capability result's estimate. */
function testReading(n: TreeNodeDef, st: CapProjectState | undefined, cap: boolean): Pick<ProjectView, 'belief' | 'result'> {
  if (isBinaryProject(n)) return {};
  const tc = st?.test?.c;
  const res = cap ? st?.result ?? st?.pending?.[st.pending.length - 1] : undefined;
  return {
    ...(tc ? { belief: { mu: tc.mu, sd: tc.sd, sMu: tc.muS, sSd: tc.sdS, kMu: tc.muK ?? 0, nov: tc.nov, b: tc.b, tested: st?.stage === 'scale' } } : {}),
    ...(res ? { result: { est: res.est, estSd: res.estSd, day: res.day } } : {}),
  };
}

/** What it is expected to do and its odds: the candidate in test, a finished result, the effect, the chance it works, the drops. */
function beliefsOf(c: Ctx, line: ProjectView['line']): Pick<ProjectView, 'belief' | 'result' | 'effect' | 'odds' | 'spec' | 'drops' | 'maxDrops'> {
  const { s, n, cap, st } = c;
  const failed = c.state === 'failed';
  const e = failed ? undefined : expectedEffect(s, n, st, c.inp.sci, line, c.improves?.est);
  return {
    ...testReading(n, st, cap), ...(e ? { effect: e } : {}), odds: attemptOdds(n, (st?.spec ?? 0) + (failed ? 1 : 0)), spec: st?.spec ?? 0, drops: st?.drops ?? 0,
    maxDrops: n.kind === 'line' || n.followUp || (cap && isBinaryProject(n)) ? 0 : MAX_DROPS,
  };
}

/** What it runs on today: engineers, compute, what binds, AI's share, the days to its result. */
function runsOn(c: Ctx, adoption: ProjectView['adoption']): Pick<ProjectView, 're' | 'reEff' | 'flopDay' | 'c' | 'l' | 'X' | 'eC' | 'eL' | 'eCBand' | 'eLBand' | 'bound' | 'aiShare' | 'limited' | 'eta' | 'etaParts'> {
  const { inp } = c;
  const el = believedElasticities(c.s, Math.max(1e-12, inp.c), inp.l); // RD-UI0a: the published prior, never the hidden draw
  return {
    re: inp.re, reEff: inp.reEff, flopDay: inp.flopDay, c: inp.c, l: inp.l, X: inp.X, eC: el.eC, eL: el.eL, eCBand: el.eCBand, eLBand: el.eLBand,
    bound: inp.c <= 0 ? 'none' : el.eC >= el.eL ? 'compute' : 'labour', aiShare: inp.aiShare, ...(inp.limited ? { limited: 'research engineers' as const } : {}),
    eta: c.state === 'adopting' ? (adoption?.eta ?? 0) : inp.eta.ideation + inp.eta.experiments, etaParts: inp.eta,
  };
}

/** A project as the player sees it (a capability project, or a safety project: a programme's current project). */
export function projectView(s: GameStateV2, id: string): ProjectView | undefined {
  const n = node(id);
  if (!isProject(n)) return undefined;
  const cap = isCapProject(n);
  const st = s.player.tree[id]?.cap;
  const teams = teamsOnProject(s, id, n);
  const { state, ready } = stateOf(s, id, st, teams.length);
  const running = state === 'running' || state === 'waiting';
  const inp = cap ? capInputs(s, id, running) : safInputs(s, id, n, st, running);
  const c: Ctx = { s, id, n, cap, st, teams, inp, state, ready, improves: improvesOf(s, n) };
  const adoption = cap ? adoptionOf(s, st) : undefined;
  const line = cap ? linePoolView(s, n, st, inp.sci.q, inp.sci.cap) : undefined;
  return { ...identityOf(c), ...standingOf(c), ...beliefsOf(c, line), ...runsOn(c, adoption), ...(line ? { line } : {}), ...(adoption ? { adoption } : {}) };
}

// ───────────────────────────── lists ─────────────────────────────

/** The capability projects on the priority list (queue order), then failed ones that can be reopened. */
export function capPriorityList(s: GameStateV2): { list: ProjectView[]; failed: ProjectView[]; idleTeams: { id: string; why: string }[] } {
  const q = s.player.research.queue.filter((id) => isCapProject(node(id)));
  const list = q.map((id) => projectView(s, id)).filter((x): x is ProjectView => !!x);
  const failed = TREE.filter((n) => isCapProject(n) && s.player.tree[n.id]?.status === 'failed' && !q.includes(n.id))
    .map((n) => projectView(s, n.id)).filter((x): x is ProjectView => !!x);
  const idleTeams = s.player.teams.filter((t) => t.role === 'sci' && t.dept === 'cap' && !t.projectId).map((t) => ({ id: t.id, why: t.why ?? 'Idle: no capability project is ready' }));
  return { list, failed, idleTeams };
}

/** The safety programmes' current projects in priority order: staffed programmes you ranked first (your order), then the
 *  other staffed ones, then the rest by how well their results have worked so far (UB-2: idle programmes have no engine
 *  order). A programme with nothing left to research has no row. */
export function safPriorityList(s: GameStateV2): ProjectView[] {
  const order = s.player.research.programmeOrder;
  const rows = (Object.keys(AGENDA_BY_ID) as AgendaId[]).flatMap((ag) => {
    const id = programmeCurrent(s, ag);
    const v = id ? projectView(s, id) : undefined;
    if (!v) return [];
    const pos = order.indexOf(ag);
    const staffed = lineTeams(s, ag).length > 0;
    const tier = pos >= 0 && staffed ? 0 : staffed ? 1 : 2;
    return [{ v, pos: pos < 0 ? Infinity : pos, tier, mean: posteriorBand(s.player.safety.agendas[ag]).mean }];
  });
  rows.sort((a, b) => a.tier - b.tier || a.pos - b.pos || b.mean - a.mean);
  return rows.map((r, i) => ({ ...r.v, rank: i + 1 }));
}

/** Capability projects the player can add to the list (open, not queued). */
export function addableProjects(s: GameStateV2): { id: string; name: string; kind: string; area: string }[] {
  const q = new Set(s.player.research.queue);
  return TREE.filter((n) => isCapProject(n) && !q.has(n.id) && nodeStatus(s, n.id) === 'open')
    .map((n) => ({ id: n.id, name: n.name, kind: n.kind ?? 'idea', area: COLUMN_LABEL[n.column] }));
}
