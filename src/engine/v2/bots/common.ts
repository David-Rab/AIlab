// Shared bot helpers (§7.4). Owner: WS4 (harness); balance owned by all workstreams.
//
// Bots act only through EngineApi actions (never by writing state) and decide by choice TAGS, so they keep working
// as other workstreams add actions and events. All bots share WS1's reference model cadence (`refPlay`) and WS3's
// finance autopilot with their own options.
import { ACTION_BY_ID, EVENT_BY_ID } from '../core/registry';
import type { AgendaId, EngineApi, GameStateV2, PendingDecision, RestraintLevel } from '../types';
import { DEFAULT_TEAMS_WANTED } from '../../../data/v2/research';
import { positionOf } from '../../../data/v2/starts';
import { lineNodeId } from '../../../data/v2/tree';
import { acquireTerms, acquireVotes, type PayWith } from '../finance/acquire';

type Params = Record<string, number | string | boolean>;

/** Try an action by id; returns true if it applied. Unknown or unavailable actions are skipped silently. */
export function tryAct(s: GameStateV2, api: EngineApi, id: string, params: Params = {}): boolean {
  const a = ACTION_BY_ID.get(id);
  if (!a || a.available(s) !== true) return false;
  try {
    api.act(s, id, params);
    return true;
  } catch {
    return false;
  }
}

/** Intent → registered action ids in other spheres (first registered one is used). Model cadence, compute and money
 *  are shared policies instead: WS1's `refPlay` (bots/ref.ts) and WS3's `financeAutopilot` (finance/plan.ts). */
export const BOT_INTENTS: Record<string, string[]> = {
  frameworkEvals: ['safety.frameworkEvals'], // params { depth: none | basic | full | deep, evaluator: none | independent | government }
  raise: ['fin.raise'],
  split: ['setSplit'], // params: ComputeSplit keys (must sum to 1)
  release: ['product.launch'], // params { versionId, channel }
};

export function intent(s: GameStateV2, api: EngineApi, name: keyof typeof BOT_INTENTS, params: Params = {}): boolean {
  for (const id of BOT_INTENTS[name]) if (ACTION_BY_ID.has(id)) return tryAct(s, api, id, params);
  return false;
}

/** Choose the first available choice whose tags hit the earliest preference group; else the event's default. */
export function pickByTags(s: GameStateV2, d: PendingDecision, prefs: string[][]): number {
  const def = EVENT_BY_ID.get(d.id);
  if (!def) return 0;
  const ok = (i: number) => (def.choices[i].available?.(s, d.data) ?? true) === true;
  for (const group of prefs) {
    const i = def.choices.findIndex((c, k) => ok(k) && c.tags.some((t) => group.includes(t)));
    if (i >= 0) return i;
  }
  return ok(def.defaultChoice) ? def.defaultChoice : 0;
}

/** Index of a choice by label (falls back to `fallback`). */
export function byLabel(d: PendingDecision, label: string, fallback = 0): number {
  const i = EVENT_BY_ID.get(d.id)?.choices.findIndex((c) => c.label === label) ?? -1;
  return i >= 0 ? i : fallback;
}

/** E32 merger offer (FIN3c): buy for cash while that leaves `cushion` ($B) in the bank, else in stock while its
 *  holders get at most `maxStake` of the company (so never a sale of control), and only on votes that pass without forcing;
 *  otherwise decline. */
export function mergerChoice(s: GameStateV2, d: PendingDecision, opts: { cushion: number; maxStake: number }): number {
  const def = EVENT_BY_ID.get(d.id);
  const decline = byLabel(d, 'Decline', def?.defaultChoice ?? 0);
  const r = s.rivals.find((x) => x.core.id === d.data.lab && x.core.status === 'active');
  if (!def || !r) return decline;
  const t = acquireTerms(s, r);
  const ok = (pay: PayWith, i: number) => i >= 0 && (def.choices[i].available?.(s, d.data) ?? true) === true && acquireVotes(s, t, pay).every((v) => v.passes);
  const cash = byLabel(d, 'Pay cash', -1);
  const stock = byLabel(d, 'Pay in stock', -1);
  if (s.player.finance.cash - t.price >= opts.cushion && ok('cash', cash)) return cash;
  if (t.stockFrac <= opts.maxStake && ok('stock', stock)) return stock;
  return decline;
}

/** Run an action at most every `every` days (uses the action's own cooldown/once rules too). */
export const every = (s: GameStateV2, n: number, offset = 0) => (s.time.day + offset) % n === 0;

/** A bot's safety research plan: safety programmes in priority order and the teams each should have (a programme listed
 *  twice has the sum). The programme picks its own projects (its next open idea, then its version project: SPEC-RESEARCH §2.4). */
export interface LinePlan { ag: AgendaId; teams: number }

/** Rank the plan's programmes in its order and set each one's teams wanted (through research.queue / research.want, as a
 *  player does); the assignment places the teams. */
export function staffLines(s: GameStateV2, api: EngineApi, plan: LinePlan[]) {
  const teams = new Map<AgendaId, number>();
  for (const l of plan) teams.set(l.ag, (teams.get(l.ag) ?? 0) + l.teams);
  let at = 0;
  for (const [ag, n] of teams) {
    const id = lineNodeId(ag);
    if (s.player.research.programmeOrder[at] !== ag) tryAct(s, api, 'research.queue', { id, at });
    if ((s.player.research.want[id] ?? DEFAULT_TEAMS_WANTED) !== n) tryAct(s, api, 'research.want', { id, n });
    at++;
  }
}

/** SR-19 (replaces the E17 "Red flags" decision): the race and capex bots override each training hold in force (the old
 *  E17 Continue). L5: the framework raises levels and orders its evidence itself, so a hold here is one
 *  still missing evidence (an eval suite, an external evaluation, a deep look); the safe / mixed bots leave such holds (the old Pause). */
export function answerFramework(s: GameStateV2, api: EngineApi) {
  for (const h of s.player.safety.framework?.holds ?? []) {
    if (h.target === 'training') tryAct(s, api, 'safety.frameworkOverride', { ruleId: h.ruleId, versionId: h.versionId });
  }
}

/** A bot's restraint levels (SPEC-LEVERS §3): the AI staff at `staff`, every live product at `products`, through the player's
 *  `safety.restraint` action. A deployment the framework holds above the bot's pick (a triggered rule's minimum) is left to the
 *  framework, which restores the pick when no rule asks. Run on day 0 and every 15 days (new products start at Standard). */
export function setRestraintLevels(s: GameStateV2, api: EngineApi, staff: RestraintLevel, products: RestraintLevel) {
  if (!every(s, 15)) return;
  const pick = (deploymentId: string, now: { level: RestraintLevel; chosen?: unknown } | undefined, level: RestraintLevel) => {
    if (now?.chosen === undefined && (now?.level ?? 'standard') !== level) tryAct(s, api, 'safety.restraint', { deploymentId, level });
  };
  pick('staff', s.player.safety.staff, staff);
  for (const d of s.player.deployments) if (d.status === 'live' && d.channel !== 'internal' && d.channel !== 'open') pick(d.id, d.restraint, products);
}

/** Leader-start capabilities staff (data/v2/starts.ts leader teams: 6·100 + 21·50 + 14·20 = 1,930; L15, was 2,020). */
const LEADER_CAP_STAFF = 1930;
/** A bot's safety-team target sized to the company (R9): a follower start smaller than the leader's scales its plan by
 *  its capabilities staff (at least one team); the leader start (and a larger big-tech division) keep it. */
export function sizedTarget(s: GameStateV2, n: number): number {
  if (!positionOf(s).follower) return n;
  return Math.max(1, Math.round(n * Math.min(1, s.player.staff.cap / LEADER_CAP_STAFF)));
}
