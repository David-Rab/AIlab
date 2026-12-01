// The tech tree and its research projects (TECH-TREE.md, STRUCTURE §4.2, §4.5, BUILD-PLAN R4, R8). Owner: WS1.
// Model v3 V2: capability projects run the research lifecycle of models/research.ts (ideation → small experiments →
// scale test → result → adoption into the recipe stacks; scientists assigned by priority and teams wanted; research
// engineers by need). The text below the first paragraph describes the safety path.
//
// A node opens when its prerequisites are known (no capability gates). The player queues projects (priority order) and
// assigns science teams of the node's department (capability columns: capabilities scientists; alignment,
// interpretability and evals & control: safety scientists). Capabilities science teams are placed every day by the
// priority assignment of models/research.ts (planAssignment); safety science teams by the same planner (RD-R03).
// Capacity = Σ heads/40 × 1.5 in the team's specialty column. RD-R04: there is no rolled path; every safety
// node has a research line (P27 is a project of line AG17).
//  - Safety nodes (a node with a programme; SPEC-RESEARCH R3, R4): the research lifecycle of models/research.ts
//    (safResearchDay) at inputs gathered on the safety side (safety/lineProjects.ts safProjectInputs: science taste, AI
//    labour, the engineers and compute of the safety needs list). A finished project or a give-up goes to research's
//    finished-results log; safety's daily step adopts it. The player ranks PROGRAMMES (research.programmeOrder); each
//    programme's current project is derived every day (safTargets): its first open idea, else its version project (when it
//    owns an item), else a retry of a failed idea, else nothing (exhausted). Scientists leave a project in its tests and
//    start the programme's next (pipelining); programmes the player has not ranked are auto and take spare teams by value.
// Product-feature nodes wait for live products (R6).
import { PROGRAMMES, SERIOUS_CAP } from '../../../data/v2/agendas';
import { programmeMainItem } from '../../../data/v2/safetyItems';
import { PICK_AT, SPECULATIVE } from '../../../data/v2/research';
import { positionOf } from '../../../data/v2/starts';
import {
  CAPACITY_UNIT, OPTION_NODE, PROJECT_BY_ID, TREE, isLineNode, lineNodeId,
  type OptionSlot, type TreeNodeDef,
} from '../../../data/v2/tree';
import { COLUMN_DEPT } from '../../../data/v2/teams';
import { teamCapacity } from '../departments/capacity';
import type { AgendaId, Column, EngineSystem, GameStateV2, ProgrammeId, ResearchState, SetupV2, SystemCtx, Team, TeamDept, TreeNodeState } from '../types';
import { PARADIGM_BY_ID } from './paradigms';
import { lineLabourMult, lineCycleDays, lineEtaDays, resetSafAllocation, safAllocation, safProjectInputs } from '../safety/lineProjects';
import { queueBuild } from '../departments/build';
import { researchMods } from '../departments/workfit';
import {
  assignCapTeams, attemptOdds, capEta, capResearchDay, ideaTaste, isCapProject, isSafetyProject, openMidGameLines, planAssignment, believedSciOn,
  priorMean, releasesTeams, reopenProject, safResearchDay, safetyPub, sciWorkRate, stagesOf, takesTeams, type ProjectValueFn,
} from './research';
import { DEFAULT_LINES, DEFAULT_TEAMS_WANTED, DEFAULT_RE_ALLOC, DEFAULT_SAF_RE_ALLOC } from '../../../data/v2/research';
import { initialStacks } from './stacks';

export type NodeStatus = 'known' | 'active' | 'queued' | 'open' | 'locked' | 'failed';

const node = (id: string): TreeNodeDef | undefined => PROJECT_BY_ID[id];
/** Department whose science teams work a node. */
export const nodeDept = (n: Pick<TreeNodeDef, 'column'>): TeamDept => COLUMN_DEPT[n.column];

/** Start state: ★ nodes known by every company, plus the start position's known nodes (data/v2/starts.ts; R9). */
export function initialTree(setup: Pick<SetupV2, 'labKind' | 'custom'>): Record<string, TreeNodeState> {
  const out: Record<string, TreeNodeState> = {};
  const extra = new Set(positionOf({ setup }).known);
  for (const n of TREE) if (n.star || extra.has(n.id)) out[n.id] = { status: 'known', progress: 1, day: 0 };
  return out;
}

/** The programmes the start's safety science teams are ranked on, by specialty (a 2025 frontier lab's portfolio: training-signal
 *  design, applied interpretability, model organisms; the pre-R8 start funding) [D]. */
export const START_PROGRAMMES: Partial<Record<Column, ProgrammeId>> = { alignment: 'AG18', interp: 'AG02', evals: 'AG08' };

/** Start research state: the start's programmes ranked in the order of its safety teams' specialties (the assignment places
 *  the teams on each programme's current project), then the default capability
 *  lines (DEFAULT_LINES) with teams wanted in proportion to their shares of the capability science teams (V4.0: a new
 *  game no longer starts with idle capability scientists). Every start type gets the same lines; the starts' earlier
 *  work is their known nodes (data/v2/starts.ts), so no idea is in flight on day 0. */
export function initialResearch(teams: Team[] = []): ResearchState {
  const queue: string[] = [];
  const programmeOrder: ProgrammeId[] = [];
  for (const t of teams) {
    const ag = t.role === 'sci' && t.dept === 'saf' && t.specialty ? START_PROGRAMMES[t.specialty] : undefined;
    if (ag && !programmeOrder.includes(ag)) programmeOrder.push(ag);
  }
  const cap = initialCapResearch();
  const sci = teams.filter((t) => t.role === 'sci' && t.dept === 'cap').length;
  const wSum = DEFAULT_LINES.reduce((a, l) => a + l.w, 0);
  for (const l of DEFAULT_LINES) {
    const n = node(l.id);
    if (!n || (n.needs ?? []).length) continue;
    queue.push(l.id);
    cap.want[l.id] = Math.max(DEFAULT_TEAMS_WANTED, Math.round((l.w / wSum) * sci));
  }
  return { queue, programmeOrder, ...cap };
}

/** Re-run the capability science assignment now (V4.0): the priority list's actions (queue, start, drop, reorder, teams
 *  wanted) place the teams at once, so the list never shows a project without the teams the next tick gives it (the
 *  daily research tick recomputes the same deterministic plan). */
export function assignCapNow(s: GameStateV2) {
  const ready = s.player.research.queue.filter((id) => isCapProject(node(id)) && s.player.tree[id]?.status !== 'failed' && projectReady(s, id) === true);
  assignCapTeams(s, ready);
  assignSafTeams(s);
}

/** Model v3 V2 research fields (stacks from initialStacks; the start lag is applied by core/init). The software-rate
 *  readout (gRate) starts unset and warms up over its 14-day average (RD-L03: no seed; no lead reader reads it, the
 *  pace readers use frontierGPerYear). */
export function initialCapResearch(): Pick<ResearchState, 'want' | 'wantAuto' | 'risk' | 're' | 'safRe' | 'stacks' | 'diffused' | 'adopted' | 'adoptedResults' | 'finished' | 'tamper' | 'hist' | 'domainG'> {
  return {
    want: {}, wantAuto: [], risk: 'balanced', re: { order: [...DEFAULT_RE_ALLOC.order], max: { ...DEFAULT_RE_ALLOC.max }, share: { ...DEFAULT_RE_ALLOC.share } },
    safRe: { order: [...DEFAULT_SAF_RE_ALLOC.order], max: {}, share: {} },
    stacks: initialStacks(0), diffused: 0, adopted: [], adoptedResults: [], finished: [], tamper: [], hist: [], domainG: {},
  };
}

/** Whether the player can run a project on this node now (kind of node, not its prerequisites). */
export const isProject = (n: TreeNodeDef) => !n.star;

/** Whether a node is known: done on the tree, or (safety nodes) its technique or its catalog finding came from any
 *  result. A line's follow-up is never known. */
export function nodeKnown(s: GameStateV2, id: string): boolean {
  if (s.player.tree[id]?.status === 'known') return true;
  const n = node(id);
  if (!n || n.followUp) return false;
  if (n.technique) return !!s.player.safety.items[n.technique] || !!s.player.safety.techniques[n.technique]?.unlocked;
  if (n.finding) return s.player.safety.findings.some((f) => f.id === n.finding);
  return false;
}

/** Prerequisites not yet known. */
export const missingNeeds = (s: GameStateV2, id: string): string[] => (node(id)?.needs ?? []).filter((r) => !nodeKnown(s, r));

/** Teams working on a project. */
export const teamsOn = (s: GameStateV2, id: string): Team[] => s.player.teams.filter((t) => t.projectId === id);

/** A node's status for the tree (derived). */
export function nodeStatus(s: GameStateV2, id: string): NodeStatus {
  const n = node(id);
  if (!n) return 'locked';
  if (nodeKnown(s, id)) return 'known';
  const st = s.player.tree[id];
  if (st?.cap?.stage === 'adopting') return 'active';
  if (st?.status === 'failed') return 'failed';
  // A safety node is "queued" while it is in progress (its programme's derivation picks it, safTargets), not by a list entry.
  const queued = isSafetyProject(n) ? st?.status === 'researching' && !!st.cap : s.player.research.queue.includes(id);
  if (queued) return teamsOn(s, id).length > 0 ? 'active' : 'queued';
  return missingNeeds(s, id).length ? 'locked' : 'open';
}


/** Odds of the next attempt: projects on the lifecycle attemptOdds (× ½ per speculative reopening; a safety node its
 *  programme's odds, SPEC-RESEARCH §2.2); others the paradigm prior or the node's odds. */
export function nodeOdds(s: GameStateV2, id: string): number {
  const n = node(id);
  if (!n) return 0;
  if (isCapProject(n) || isSafetyProject(n)) {
    const st = s.player.tree[id];
    // A failed project's odds are those of a speculative reopening.
    const spec = (st?.cap?.spec ?? 0) + (st?.status === 'failed' ? 1 : 0);
    return attemptOdds(n, spec);
  }
  return n.paradigm ? (PARADIGM_BY_ID[id]?.prior ?? 1) : (n.odds ?? 1);
}

/** Capacity on a project (optionally with a team added or removed). */
export function projectCapacity(s: GameStateV2, id: string, add?: Team, remove?: string): number {
  const n = node(id);
  if (!n) return 0;
  let c = 0;
  for (const t of s.player.teams) if (t.projectId === id && t.id !== remove && t.id !== add?.id) c += teamCapacity(t, n.column);
  if (add) c += teamCapacity(add, n.column);
  return c;
}

/** Results per day of a research-line project (safety/lineProjects.ts lineCycleDays); 0 for any other project
 *  (capability projects run their stages, models/research.ts, and read their ETA from capEta). */
export function projectRate(s: GameStateV2, id: string, cap?: number): number {
  const n = node(id);
  if (!n || !isLineNode(n)) return 0;
  const now = projectCapacity(s, id);
  const c = cap ?? now;
  if (c <= 0) return 0;
  return 1 / lineCycleDays(s, id, cap === undefined || Math.abs(c - now) < 1e-9 ? undefined : c);
}

/** A staffing change a preview asks about: a team joins the project, or a team leaves it. */
export interface StaffChange { add?: Team; remove?: string }

/** Days a team would cut from a project's ETA by joining it (Infinity for a project no other team works on; 0 if it
 *  cannot help). */
export function teamGain(s: GameStateV2, teamId: string, id: string): { etaNow: number; etaWith: number; gain: number } {
  const t = s.player.teams.find((x) => x.id === teamId);
  if (!t || !node(id)) return { etaNow: Infinity, etaWith: Infinity, gain: 0 };
  const etaNow = projectEta(s, id, { remove: t.id });
  const etaWith = projectEta(s, id, { add: t });
  return { etaNow, etaWith, gain: etaNow === Infinity ? (etaWith < Infinity ? Infinity : 0) : Math.max(0, etaNow - etaWith) };
}

/** RD-B18 (B31): days to finish (research-line projects: to the next result) at today's inputs, the one ETA of every
 *  readout and preview: capability projects capEta (their stages as the engine runs them), research-line projects
 *  lineEtaDays. `staff` previews a science capacity or a team joining / leaving. Infinity
 *  with no teams. */
export function projectEta(s: GameStateV2, id: string, staff?: number | StaffChange): number {
  const n = node(id);
  if (!n) return Infinity;
  const now = projectCapacity(s, id);
  const c = staff === undefined ? now : typeof staff === 'number' ? staff : projectCapacity(s, id, staff.add, staff.remove);
  const same = staff === undefined || Math.abs(c - now) < 1e-9;
  if (isCapProject(n)) {
    if (same) return capEta(s, id).eta;
    if (typeof staff === 'number') return capEta(s, id, { cap: c, q: believedSciOn(s, id).q }).eta;
    const teams = s.player.teams.filter((t) => t.id !== staff.remove && t.id !== staff.add?.id);
    return capEta(s, id, believedSciOn(s, id, staff.add ? [...teams, { ...staff.add, projectId: id }] : teams)).eta;
  }
  return isLineNode(n) && c > 0 ? lineEtaDays(s, id, same ? undefined : c) : Infinity;
}

/** True if a project can take teams today, else the reason it waits. */
export function projectReady(s: GameStateV2, id: string): true | string {
  const n = node(id);
  if (!n) return 'Unknown idea';
  if (nodeKnown(s, id)) return 'Already known';
  if (n.star) return 'Known by every lab';
  const miss = missingNeeds(s, id);
  if (miss.length) return `Needs ${miss.map((m) => node(m)?.name ?? m).join(', ')}`;
  const st = s.player.tree[id];
  if (isCapProject(n) && st?.status === 'failed') return 'Failed: reopen it as a speculative project';
  if (isCapProject(n) && !takesTeams(st?.cap)) return 'Finished: the engineers are building it in';
  return true;
}

/** Add a node (and its missing researchable prerequisites, first) to the project queue. `at` = position (default
 *  end). Returns an error, or undefined. */
export function queueNode(s: GameStateV2, id: string, at?: number): string | undefined {
  const n = node(id);
  if (!n) return 'Unknown idea';
  if (isSafetyProject(n)) return rankProgramme(s, n.agenda as ProgrammeId, at);
  if (nodeKnown(s, id)) return 'Already known';
  if (!isProject(n)) return projectReady(s, id) as string;
  const chain: string[] = [];
  const visit = (x: string): string | undefined => {
    if (nodeKnown(s, x) || chain.includes(x)) return undefined;
    const nx = node(x);
    if (!nx) return `Unknown idea ${x}`;
    if (!isProject(nx)) return `Needs ${nx.name} (not researchable yet)`;
    for (const r of nx.needs) {
      const e = visit(r);
      if (e) return e;
    }
    chain.push(x);
    return undefined;
  };
  const err = visit(id);
  if (err) return err;
  const q = s.player.research.queue;
  const add = chain.filter((x) => !q.includes(x));
  if (!add.length) return at === undefined ? undefined : moveInQueue(s, id, at);
  const pos = at === undefined ? q.length : Math.max(0, Math.min(q.length, at));
  q.splice(pos, 0, ...add);
  return undefined;
}

/** Remove a project from the queue; its teams go idle (progress is kept). */
export function dequeueNode(s: GameStateV2, id: string): string | undefined {
  const n = node(id);
  if (n && isSafetyProject(n)) return unrankProgramme(s, n.agenda as ProgrammeId);
  const q = s.player.research.queue;
  const i = q.indexOf(id);
  if (i < 0) return 'Not queued';
  q.splice(i, 1);
  for (const t of s.player.teams) {
    if (t.projectId !== id) continue;
    delete t.projectId;
    delete t.manual;
  }
  return undefined;
}

/** Move a queued project to position `to` (0 = top priority). */
export function moveInQueue(s: GameStateV2, id: string, to: number): string | undefined {
  const n = node(id);
  if (n && isSafetyProject(n)) return rankProgramme(s, n.agenda as ProgrammeId, to);
  const q = s.player.research.queue;
  const i = q.indexOf(id);
  if (i < 0) return 'Not queued';
  q.splice(i, 1);
  q.splice(Math.max(0, Math.min(q.length, Math.round(to))), 0, id);
  return undefined;
}

/** Science teams that run projects (both departments, or one). */
export const projectTeams = (s: GameStateV2, dept?: TeamDept): Team[] => s.player.teams.filter((t) => t.role === 'sci' && (!dept || t.dept === dept));

/** Why a team cannot work on a project, or undefined. */
export function assignBlock(s: GameStateV2, teamId: string, id: string): string | undefined {
  const t = s.player.teams.find((x) => x.id === teamId);
  if (!t) return 'No such team';
  if (t.role !== 'sci') return 'Only science teams run research projects';
  const n = node(id);
  if (n && t.dept !== nodeDept(n)) return t.dept === 'saf' ? 'Safety scientists work on the safety columns' : 'Capabilities scientists work on the capability columns';
  const r = projectReady(s, id);
  return r === true ? undefined : r;
}

/** Put a team on a project (queued at the end if it was not). */
export function assignTeam(s: GameStateV2, teamId: string, id: string): string | undefined {
  const why = assignBlock(s, teamId, id);
  if (why) return why;
  if (!s.player.research.queue.includes(id)) {
    const e = queueNode(s, id);
    if (e) return e;
  }
  const t = s.player.teams.find((x) => x.id === teamId) as Team;
  t.projectId = id;
  t.manual = true;
  return undefined;
}

/** Take a team off its project (it goes idle; the policy may reassign it tomorrow). */
export function unassignTeam(s: GameStateV2, teamId: string): string | undefined {
  const t = s.player.teams.find((x) => x.id === teamId);
  if (!t) return 'No such team';
  delete t.projectId;
  delete t.manual;
  return undefined;
}

/** Idle science teams (no project), of both departments or one. */
export const idleTeams = (s: GameStateV2, dept?: TeamDept): Team[] => projectTeams(s, dept).filter((t) => !t.projectId);

// ───────────────────────────── safety programmes (SPEC-RESEARCH §2.4) ─────────────────────────────

/** Rank a programme at place `at` of the player's order (default: last); a ranked programme moves. */
export function rankProgramme(s: GameStateV2, ag: ProgrammeId, at?: number): string | undefined {
  if (!PROGRAMME_BY_ID[ag]) return 'Unknown programme';
  const o = s.player.research.programmeOrder;
  const i = o.indexOf(ag);
  if (i >= 0 && at === undefined) return undefined;
  if (i >= 0) o.splice(i, 1);
  o.splice(at === undefined ? o.length : Math.max(0, Math.min(o.length, Math.round(at))), 0, ag);
  return undefined;
}

/** Take a programme off the player's order: it becomes auto (spare teams by value). */
export function unrankProgramme(s: GameStateV2, ag: ProgrammeId): string | undefined {
  const o = s.player.research.programmeOrder;
  const i = o.indexOf(ag);
  if (i < 0) return 'Not ranked';
  o.splice(i, 1);
  return undefined;
}

const PROGRAMME_BY_ID = Object.fromEntries(PROGRAMMES.map((p) => [p.id, p]));
let programmeNodes: Record<string, TreeNodeDef[]> | undefined;
/** Each programme's ideas in tree order (★ nodes are known to every lab); built on first use, not at load (models/research.ts
 *  may still be loading in an import cycle). */
function programmeNodesOf(ag: ProgrammeId): TreeNodeDef[] {
  if (!programmeNodes) {
    programmeNodes = {};
    for (const n of TREE) if (isSafetyProject(n)) (programmeNodes[n.agenda as string] ??= []).push(n);
  }
  return programmeNodes[ag] ?? [];
}

/** An item of the programme the lab owns (the one a version project improves), or undefined. */
const mainItem = (s: GameStateV2, ag: ProgrammeId) => programmeMainItem(ag, (id) => !!s.player.safety.items[id] || !!s.player.safety.techniques[id]?.unlocked);

/** A programme's projects in the order it takes them (SPEC-RESEARCH §2.4): its open ideas in tree order (in progress or not
 *  yet tried; needs known), then its version project if it owns an item to improve, else its failed ideas (retries). */
export function programmeProjects(s: GameStateV2, ag: ProgrammeId): string[] {
  const open: string[] = [];
  const retries: string[] = [];
  for (const n of programmeNodesOf(ag)) {
    if (nodeKnown(s, n.id) || projectReady(s, n.id) !== true) continue;
    (s.player.tree[n.id]?.status === 'failed' ? retries : open).push(n.id);
  }
  const f = lineNodeId(ag);
  return [...open, ...(mainItem(s, ag) && projectReady(s, f) === true ? [f] : retries)];
}

/** A programme's current project: the first of its projects not in its tests (its scientists are free for it); a project in
 *  its tests has released them, so the programme offers the next one (pipelining). Undefined: exhausted. */
export function programmeCurrent(s: GameStateV2, ag: ProgrammeId): string | undefined {
  return programmeProjects(s, ag).find((id) => !releasesTeams(node(id), s.player.tree[id]?.cap));
}

/** The projects the safety science teams are planned on (priority order): the ranked programmes' current projects in the
 *  player's order, then the unranked programmes' (`auto`: they take spare teams by value, choice C6 / A6). */
export function safTargets(s: GameStateV2): { ready: string[]; auto: Set<string> } {
  const ranked = s.player.research.programmeOrder;
  const ready: string[] = [];
  const auto = new Set<string>();
  for (const p of PROGRAMMES) {
    const id = programmeCurrent(s, p.id);
    if (id && !ranked.includes(p.id)) auto.add(id);
  }
  for (const ag of [...ranked, ...PROGRAMMES.map((p) => p.id).filter((a) => !ranked.includes(a))]) {
    const id = programmeCurrent(s, ag);
    if (id) ready.push(id);
  }
  return { ready, auto };
}

/** A research line's next project: its current project (undefined if exhausted). */
export const nextLineProject = (s: GameStateV2, ag: AgendaId): string | undefined => programmeCurrent(s, ag);

/** RD-R03: a safety project's term in the science-team planner, the value proxy [D] (SPEC-RESEARCH §2.5): results per day of
 *  its ideation (the science part, (m_ideas × C ÷ SERIOUS_CAP)^λ × speed ÷ 30 over one result's ideation work, PICK_AT
 *  candidates) × the chance it works (nodeOdds: the programme's odds, × ½ per retry) × taste's lift on the prior mean
 *  (ideaTaste) × the expected effect in its 0–1 unit; every kind weighs the same [D]. A version project's effect is the line law's Δ
 *  (logit) converted at the main item's level (Δ·p(1 − p)). Square-root returns per team, so spares spread. */
export function safProjectValue(s: GameStateV2, id: string): ProjectValueFn {
  const n = node(id);
  if (!n || !isSafetyProject(n)) return () => 0;
  const ag = n.agenda as AgendaId;
  const lam = s.hidden.timeline.prod.lam;
  const m = lineLabourMult(s, ag, false).ideas;
  const speed = researchMods(s).speed;
  const spec = s.player.tree[id]?.cap?.spec ?? 0;
  const p = Math.min(0.95, Math.max(0.05, mainItem(s, ag)?.s0 ?? 0.5));
  const pub = n.followUp ? priorMean(s, n, { q: 1 }) * p * (1 - p) : safetyPub(n) * Math.pow(SPECULATIVE.mean, spec);
  const v = (nodeOdds(s, id) * pub) / (stagesOf(n).idea * PICK_AT);
  return (cap, q) => sciWorkRate(lam, m, { cap: cap / SERIOUS_CAP }, speed) * v * ideaTaste(q);
}

/** The safety science teams' plan (RD-R03): the same planner as capability, over the programmes' current projects (ranked
 *  first, in the player's order, then the auto ones); teams go down the list by teams wanted, swaps and spares by value. */
export const planSafAssignment = (s: GameStateV2) => {
  const t = safTargets(s);
  return planAssignment(s, t.ready, 'saf', (id) => safProjectValue(s, id), t.auto);
};

/** Apply the plan to the safety science teams. A programme's retry (a failed idea it has nothing better than) is reopened as
 *  speculative first. */
export function assignSafTeams(s: GameStateV2) {
  for (const id of safTargets(s).ready) if (s.player.tree[id]?.status === 'failed') reopenProject(s, id);
  const plan = planSafAssignment(s);
  for (const t of projectTeams(s, 'saf')) {
    const x = plan.get(t.id);
    if (!x) continue;
    if (x.p !== t.projectId) delete t.manual;
    if (x.p) t.projectId = x.p;
    else delete t.projectId;
    t.why = x.why;
  }
}

/** The readout flag for idle safety science teams, or undefined: "2 safety teams idle" with the planner's reason (they
 *  idle only when every programme is exhausted or already at its most teams). */
export function safIdleFlag(s: GameStateV2): string | undefined {
  const idle = idleTeams(s, 'saf');
  if (!idle.length) return undefined;
  return `${idle.length} safety team${idle.length === 1 ? '' : 's'} idle: ${(idle[0].why ?? 'Idle').replace(/^Idle: /, '')}`;
}

let safetyProjectIds: string[] | undefined;
/** The safety projects' ids, built on first use (not at load: models/research.ts may still be loading in an import cycle). */
const SAFETY_PROJECT_IDS = () => (safetyProjectIds ??= Object.values(PROJECT_BY_ID).filter((n) => isSafetyProject(n)).map((n) => n.id));
/** Safety projects the lifecycle runs today: those with scientists on them or in progress (in tests without scientists). */
const safRunning = (s: GameStateV2): string[] => SAFETY_PROJECT_IDS().filter((id) => {
  const ts = s.player.tree[id];
  if (ts?.status === 'known' || ts?.status === 'failed' || ts?.cap?.stage === 'failed') return false;
  return !!ts?.cap?.test || projectCapacity(s, id) > 0;
});

/** One day of safety research: the programmes' teams are planned, every running project steps its lifecycle at the inputs the
 *  safety side gathers, and the teams are planned again when a project finished, gave up or went into its tests (so no team
 *  idles overnight while a programme has a next project). */
function safetyDay(s: GameStateV2, ctx: SystemCtx) {
  const p = s.player;
  assignSafTeams(s);
  // Safety projects (SPEC-RESEARCH R3): today's safety research engineers and compute for the projects in their tests (a test
  // that starts today gets its engineers and FLOP from tomorrow's allocation, as capability projects).
  resetSafAllocation(s);
  const salloc = safAllocation(s);
  const before = safTargets(s).ready.join(',');
  const ids = SAFETY_PROJECT_IDS().filter((id) => projectCapacity(s, id) > 0 && projectReady(s, id) === true);
  for (const id of ids) {
    const st = (p.tree[id] ??= { status: 'researching', progress: 0, attempts: 1 });
    let tm = 0;
    for (const t of p.teams) if (t.projectId === id) tm += t.heads / CAPACITY_UNIT / 30;
    st.tm = (st.tm ?? 0) + tm;
  }
  safResearchDay(s, ctx, safRunning(s), (id) => safProjectInputs(s, id, salloc));
  if (safTargets(s).ready.join(',') !== before) assignSafTeams(s);
}

/** One day of research projects: drop teams from projects that cannot run, plan both departments' teams, progress, resolve. */
export function researchDay(s: GameStateV2, ctx: SystemCtx) {
  const p = s.player;
  const q = p.research.queue;
  // LABOUR-ROUND §7: a line that opens today (P24, Recurrent architectures) stores its start pool.
  openMidGameLines(s, (id) => nodeKnown(s, id));
  // Known or unrunnable projects leave the queue / free their teams.
  for (let i = q.length - 1; i >= 0; i--) if (nodeKnown(s, q[i]) || !node(q[i])) q.splice(i, 1);
  for (const t of p.teams) {
    if (!t.projectId) continue;
    const n = node(t.projectId);
    // Safety teams are placed by the programmes' plan (safetyDay); the rest need their project on the list.
    if (t.role !== 'sci' || !n || t.dept !== nodeDept(n) || (!isSafetyProject(n) && !q.includes(t.projectId)) || projectReady(s, t.projectId) !== true) {
      delete t.projectId;
      delete t.manual;
    }
  }
  // Model v3 V2: capability projects. Failed ones leave the queue; the rest run the lifecycle.
  for (let i = q.length - 1; i >= 0; i--) if (isCapProject(node(q[i])) && p.tree[q[i]]?.status === 'failed') q.splice(i, 1);
  const capReady = q.filter((id) => isCapProject(node(id)) && projectReady(s, id) === true);
  capResearchDay(s, ctx, capReady, (id, tw) => queueBuild(s, 'adopt', id, tw));
  safetyDay(s, ctx);
}

/** research (35, daily): tree projects (capability and safety). */
export const researchSystem: EngineSystem = {
  id: 'research', owner: 'WS1', cadence: 'daily', order: 35, system: 'research',
  run(s, ctx) {
    if (s.player.status !== 'active') return;
    researchDay(s, ctx);
  },
};

/** Why a design option is locked (the node that unlocks it is not known), or undefined. */
export function optionLocked(s: GameStateV2, slot: OptionSlot, value: string | boolean): string | undefined {
  const id = OPTION_NODE[`${slot}:${String(value)}`];
  if (!id) return undefined;
  const n = node(id) as TreeNodeDef;
  return nodeKnown(s, id) ? undefined : `Needs ${n.name} (Research)`;
}


/** Counts for the tree header: known ideas of all ideas. */
export function treeCounts(s: GameStateV2): { known: number; total: number } {
  let known = 0;
  for (const n of TREE) if (nodeKnown(s, n.id)) known++;
  return { known, total: TREE.length };
}

