// Internal agent packages (STRUCTURE §4.9, BUILD-PLAN R7). Owner: WS1.
//
// Five internal uses, each a package of model + optional monitor + compute; each supplies AI labour to one work type
// (departments/workfit.ts useLabour):
//   eng          engineering agents: software engineering (SWE) → build capacity (departments/teams.ts buildCapacity)
//   capRoutine   routine research: research experiments (EXP; spare serving compute lent to research adds to it)
//   capFrontier  frontier research: research ideas (IDEAS) and the AI research taste sdAI; its compute counts in the
//                readout's k with routine's
//   safetyRe     safety engineers: safety experiments (SAF_EXP: tests, validations, cases, evals)
//   safetySci    safety scientists: safety ideas (SAF_IDEAS)
// RD-A05a: every use runs on its own line of the flat compute allocation (split.engineering / routine / frontier /
// safetyRe / safetySci, shares of total compute; departments/split.ts). SPEC-LEVERS §3.3: each job's watcher is paid by
// the job: the AI staff level's monitor budget (a share of the job's own compute) buys watched share = min(1, budget ÷
// the watcher's cost ratio) (AI 2027 fn 51) and takes min(budget, ratio) of the job's compute (workfit useLabour). The
// watcher is the player's pick, else the watcher rule's (safety/watchers.ts, stored daily by safety's step).
//
// The default package (initialAgents): routine research on the start model, the other uses on the newest internal
// model (RD-A06: named in the UI, no hidden "as routine" fallback), the reference compute shares (DEFAULT_CAP_SHARES).
import { flopPerToken } from './workfit';
import {
  AGENT_USES, CAP_USES, DEFAULT_CAP_SHARES, RISK_FAMILIES, RISK_UNSEEN_CLARITY, RISK_WATCH_EST,
  type CapUse,
} from '../../../data/v2/agents';
import { versionById } from '../models/labs';
import { researchAgents } from './split';
import { controlComputeShare, labControlSetting, staffControlOn } from '../safety/safeguards';
import { staffItems, staffWatcher, watchTerms } from '../safety/restraint';
import type { AgentPackage, AgentUse, ComputeSplit, GameStateV2, ModelVersion } from '../types';

export function initialAgents(versionId = 'V0'): Record<AgentUse, AgentPackage> {
  return {
    eng: {},
    capRoutine: { versionId },
    capFrontier: {},
    safetyRe: {},
    safetySci: {},
  };
}

const live = (v: ModelVersion | undefined): v is ModelVersion => !!v && v.status !== 'retired' && v.status !== 'rolledBack';

/** The routine-research model (the production function's internal model; formerly `internalAgent`). */
export function routineVersion(s: GameStateV2): ModelVersion | undefined {
  return versionById(s, s.player.agents?.capRoutine.versionId);
}

/** RD-A06: the newest internal model, the default of a package with no own pick (stated in the UI as "newest"): the
 *  newest cleared (ready or deployed) full model; routine research's model while none is cleared. */
export function newestInternal(s: GameStateV2): ModelVersion | undefined {
  let best: ModelVersion | undefined;
  for (const v of s.player.models.versions) {
    if (v.variant !== 'full' || (v.status !== 'ready' && v.status !== 'deployed')) continue;
    if (!best || v.day > best.day) best = v;
  }
  return best ?? routineVersion(s);
}

/** Model running an internal use: its own pick when live, else the newest internal model (RD-A06: before, a hidden
 *  fallback to the routine-research model). Routine research runs its own pick (the internal deployment's model). */
export function agentVersion(s: GameStateV2, use: AgentUse): ModelVersion | undefined {
  if (use === 'capRoutine') return routineVersion(s);
  const id = s.player.agents[use].versionId;
  const v = id ? versionById(s, id) : undefined;
  return live(v) ? v : newestInternal(s);
}

/** The watcher on an AI staff job (SPEC-LEVERS §3.3): the player's pick (a restraint edit) while it is live, else the
 *  watcher rule's pick safety's daily step stored for the job (safety/watchers.ts); none when neither is live. */
export function monitorVersion(s: GameStateV2, use: AgentUse): ModelVersion | undefined {
  const edit = staffWatcher(s, use);
  const e = edit ? versionById(s, edit) : undefined;
  if (live(e)) return e;
  const r = versionById(s, s.player.safety.watch.jobs[use] ?? '');
  return live(r) ? r : undefined;
}

/** RD-A05a: the allocation line each use runs on (departments/split.ts; shares of total compute). */
export const AGENT_LINE: Record<AgentUse, keyof ComputeSplit> = { eng: 'engineering', capRoutine: 'routine', capFrontier: 'frontier', safetyRe: 'safetyRe', safetySci: 'safetySci' };

/** Share of the research agents' compute (routine + frontier) a research use runs on; engineering 1 (its own line).
 *  A readout of the flat allocation (the frontier share sets the research taste lift, workfit). */
export function capShare(s: GameStateV2, use: CapUse): number {
  if (use === 'eng') return 1;
  const r = researchAgents(s.player.split);
  return r > 0 ? s.player.split[AGENT_LINE[use]] / r : DEFAULT_CAP_SHARES[use];
}

/** Share of the player's total compute running a use: its own line of the flat allocation (RD-A05a). */
export function agentSplitShare(s: GameStateV2, use: AgentUse): number {
  return s.player.split[AGENT_LINE[use]] ?? 0;
}

// SR-21: the safety line's claims (cases first, lines the rest) are the needs list's compute (safety/lineProjects.ts
// safAllocation): no separate claim pool.

/** H100e running a use. */
export const agentCompute = (s: GameStateV2, use: AgentUse) => s.player.computeOnline * agentSplitShare(s, use);

/** Cost ratio of a job's watcher: its FLOP per token ÷ the watched model's (one watcher forward pass per watched forward
 *  pass; AI 2027 fn 51's "10% of the cost"). 0 with no watcher. */
export function monitorCostRatio(s: GameStateV2, use: AgentUse): number {
  const mon = monitorVersion(s, use);
  const v = agentVersion(s, use);
  if (!mon || !v) return 0;
  return flopPerToken(s, mon) / Math.max(1e-6, flopPerToken(s, v));
}

/** A job's monitor (SPEC-LEVERS §3.3): its watched share and the share of the job's own compute it uses, at the AI staff
 *  level's monitor budget (restraint.ts watchTerms). Nothing with no watcher. */
export function jobMonitor(s: GameStateV2, use: AgentUse): { coverage: number; spend: number } {
  return watchTerms(staffItems(s).monitorBudget, monitorCostRatio(s, use));
}

/** H100e the monitor on one job runs on (out of the job's own compute). */
export const monitorH100e = (s: GameStateV2, use: AgentUse) => agentCompute(s, use) * jobMonitor(s, use).spend;

/** SR-13b: the control protocol's trusted-model compute on each AI staff job, as a share of the job's own compute
 *  (deferred share × the trusted cost ratio, safeguards.ts controlComputeShare); 0 with no protocol. */
export const jobControlShare = (s: GameStateV2) => (staffControlOn(s) ? controlComputeShare(labControlSetting(s)) : 0);

/** The share of a job's compute left for its work after its monitor and the control protocol. */
export const jobWorkShare = (s: GameStateV2, use: AgentUse) => Math.max(0, 1 - jobMonitor(s, use).spend - jobControlShare(s));

/** H100e of all AI staff jobs' compute on their watchers and on the control protocol (paid by the jobs). */
export function staffSafeguardH100e(s: GameStateV2): { monitors: number; control: number } {
  let monitors = 0;
  let control = 0;
  for (const u of AGENT_USES) {
    monitors += monitorH100e(s, u);
    control += agentCompute(s, u) * jobControlShare(s);
  }
  return { monitors, control };
}

/** Uses in fleet order (routine research first: the old internal agent's fleet). */
const FLEET_ORDER: AgentUse[] = ['capRoutine', 'capFrontier', 'eng', 'safetyRe', 'safetySci'];

/** Internal fleets: each distinct model running internal uses, with its share of internal agent compute (usage of the
 *  internal incident hazard; 1 when everything runs on one model, 0 with no agent compute). Routine research's model
 *  is always first. */
export function internalFleets(s: GameStateV2): { v: ModelVersion; usage: number }[] {
  const out: { v: ModelVersion; w: number }[] = [];
  let total = 0;
  for (const u of FLEET_ORDER) {
    const v = agentVersion(s, u);
    if (!v) continue;
    const w = agentSplitShare(s, u);
    if (w <= 0 && u !== 'capRoutine') continue;
    total += w;
    let f = out.find((x) => x.v.id === v.id);
    if (!f) out.push((f = { v, w: 0 }));
    f.w += w;
  }
  return out.map((f) => ({ v: f.v, usage: total > 0 ? f.w / total : 0 }));
}

/** Uses with a monitor (and compute): the Safety summary's "monitors on N of 4 uses". */
export function monitoredUses(s: GameStateV2): AgentUse[] {
  return AGENT_USES.filter((u) => !!monitorVersion(s, u) && agentSplitShare(s, u) > 0);
}

/** Where a model is used inside the company (STRUCTURE §4.9 readout "per model: where it is used"). */
export function usesOf(s: GameStateV2, versionId: string): { model: AgentUse[]; monitor: AgentUse[] } {
  const model = AGENT_USES.filter((u) => agentVersion(s, u)?.id === versionId && agentSplitShare(s, u) > 0);
  const monitor = AGENT_USES.filter((u) => monitorVersion(s, u)?.id === versionId && agentSplitShare(s, u) > 0);
  return { model, monitor };
}

// ───────────────────────────── risk badges ─────────────────────────────

export type RiskBadge = 'low' | 'watch' | 'unseen';
/** Risk badge per family from the model's trait beliefs (estimates, never truth). */
export function riskBadges(s: GameStateV2, v: ModelVersion | undefined): Record<(typeof RISK_FAMILIES)[number]['id'], { badge: RiskBadge; est: number; clarity: number }> {
  const out = {} as Record<(typeof RISK_FAMILIES)[number]['id'], { badge: RiskBadge; est: number; clarity: number }>;
  for (const f of RISK_FAMILIES) {
    let est = 0;
    let clar = 0;
    for (const t of f.traits) {
      const b = (v ? s.player.safety.models[v.id] : undefined)?.beliefs[t];
      est = Math.max(est, b?.est ?? 0);
      clar += b?.clarity ?? 0;
    }
    clar /= f.traits.length;
    out[f.id] = { badge: clar < RISK_UNSEEN_CLARITY ? 'unseen' : est >= RISK_WATCH_EST ? 'watch' : 'low', est, clarity: clar };
  }
  return out;
}

export { CAP_USES };
