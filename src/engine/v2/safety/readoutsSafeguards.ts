// UB-C: SAFETY › Safeguards readouts the approved mockup needs (design/ux/mockups/rd/DATA-c.md "SAFETY › Safeguards",
// items marked NEW). Pure view functions on beliefs, measurements and facts only, never hidden truth: every stop rate is
// the believed act table's (actTable believed, the same rows SAFETY › Risks shows), and every preview runs that same
// table on a hypothetical copy of the state with one safeguard changed (no state is mutated, no RNG).
import { AGENT_USES } from '../../../data/v2/agents';
import { ACTS, type ActId } from '../../../data/v2/danger';
import { agentSplitShare, agentVersion, monitorVersion } from '../departments/agents';
import { measuredDomainOf } from '../models/labs';
import type { AgentUse, GameStateV2, ModelVersion, RestraintLevel, TraitId } from '../types';
import { monitorRead, type ActRow, type ActTable } from './actTable';
import { stopAt, type WatcherPart } from './stop';
import { RED_FLAG_TRAITS, versionById } from './common';
import { beliefHi } from './beliefs';
import { frameworkOf, worldHighL } from './framework';
import { staffWatcher } from '../core/restraint';
import { riskTableOf } from './safetyReadouts';
import { schemingReading, trustOf } from './trusted';
import { alignOf } from './align';

const USE_JOB: Record<AgentUse, string> = { eng: 'Engineering', capRoutine: 'Experiments', capFrontier: 'Ideas', safetyRe: 'Safety engineers', safetySci: 'Safety scientists' };

/** A stop rate's spread over a table's act rows (the composite row and rows nothing stops are left out). */
export interface StopSpread { lo: number; hi: number; n: number }
export function stopSpread(t: ActTable | undefined, group?: ActRow['group']): StopSpread | undefined {
  const rows = (t?.rows ?? []).filter((r) => r.per !== 'exposure' && r.stopRate > 0 && (!group || r.group === group));
  if (!rows.length) return undefined;
  return { lo: Math.min(...rows.map((r) => r.stopRate)), hi: Math.max(...rows.map((r) => r.stopRate)), n: rows.length };
}

// ───────────────────────────── the deployment grid ─────────────────────────────

/** One AI staff job on the internal deployment: its model and watcher. Home: SAFETY › Safeguards grid, AI staff rows ·
 *  L1. Units: names, % watched. Basis: F (models, watchers, compute shares), M (watched share from the level's monitor
 *  budget, measured levels). `watcherAuto` = the watcher rule's pick (no player pick); `sameFamily` = the watcher is of
 *  the watched model's family (copies cover for each other). */
export interface StaffJobRow {
  use: AgentUse; job: string; running: boolean; model?: string; modelId?: string;
  watcher?: string; watcherAuto: boolean; selfWatch: boolean; sameFamily: boolean; watcherTrusted?: boolean; watcherWhy?: string;
  watched: number; flag: number; monitorStop: number;
  /** The monitor's stop on scheming-type acts (lower when it is of the watched model's family: copies cover for each other). */
  monitorStopColl: number;
}
export function staffJobRows(s: GameStateV2): StaffJobRow[] {
  return AGENT_USES.map((u) => {
    const v = agentVersion(s, u);
    const running = !!v && agentSplitShare(s, u) > 0;
    const mon = running ? monitorVersion(s, u) : undefined;
    const m = mon ? monitorRead(s, { use: u }) : undefined;
    const tr = mon ? trustOf(s, mon) : undefined;
    return {
      use: u, job: USE_JOB[u], running, ...(running ? { model: v!.name, modelId: v!.id } : {}),
      ...(mon ? { watcher: mon.name, watcherTrusted: tr!.trusted, watcherWhy: tr!.why } : {}),
      watcherAuto: !staffWatcher(s, u), selfWatch: !!mon && mon.id === v?.id, sameFamily: !!m?.copy,
      watched: m?.watched ?? 0, flag: m?.flag ?? 0, monitorStop: m?.stop ?? 0, monitorStopColl: m?.stopColl ?? 0,
    };
  });
}

/** The picked model's AI staff act table (riskTableOf at the staff site): what the steps drawer reads. Basis: B. */
export function staffTable(s: GameStateV2, versionId: string | undefined): ActTable | undefined {
  const rt = riskTableOf(s, versionId);
  return rt?.where === 'staff' ? rt.table : undefined;
}

// ───────────────────────────── stop rate, step by step ─────────────────────────────

/** The act's trait the monitor reads (a trait act: itself; a covert act: its largest believed part). */
function actTrait(s: GameStateV2, v: ModelVersion, id: string): TraitId {
  const def = ACTS[id as ActId];
  if (def?.kind !== 'covert') return id as TraitId;
  let best: TraitId = Object.keys(def.traits)[0] as TraitId;
  let bw = -1;
  for (const [t, w] of Object.entries(def.traits) as [TraitId, number][]) { const c = w * (alignOf(s, v.id).beliefs[t]?.est ?? 0); if (c > bw) { bw = c; best = t; } }
  return best;
}

/** Every 100 attempts at one act, split by what stops them. Home: SAFETY › Safeguards "Stop rate, step by step" · L1.
 *  Unit: attempts of 100 (shares 0..1 here). Basis: B (the act row's block and catch, split by the stop function's
 *  watcher parts at the site: the monitors' flags, the control protocol's extra on them, human review and spot-checks).
 *  The parts sum to 1 and `through` = (1 − block)(1 − catch) = 1 − the row's Stop rate exactly. `instrumentSight` = the
 *  probe route's flag on this act's trait (owned internals instruments); `watched` = the monitor's watched share. */
interface StopSteps {
  actId: string; act: string; stopRate: number;
  blocked: number; monitor: number; human: number; deferred: number; through: number;
  instrumentSight: number; watched: number; monitored: boolean; trait: TraitId;
}
const missOf = (ws: readonly WatcherPart[], k: 'caught' | 'caught0') => ws.reduce((a, w) => a * (1 - w[k]), 1);
export function stopSteps(s: GameStateV2, t: ActTable, actId: string): StopSteps | undefined {
  const r = t.rows.find((x) => String(x.id) === actId);
  if (!r) return undefined;
  const { v } = t.site;
  const trait = actTrait(s, v, actId);
  const p = stopAt(t.site.ps, { kind: ACTS[actId as ActId]?.kind === 'covert' ? 'covert' : 'misbehaviour', trait });
  const mons = p.watchers.filter((w) => w.who === 'monitor');
  const m0 = 1 - missOf(mons, 'caught0');
  const m1 = 1 - missOf(mons, 'caught');
  const others = 1 - missOf(p.watchers.filter((w) => w.who !== 'monitor'), 'caught');
  const b = Math.max(0, Math.min(1, r.block));
  const c = Math.max(0, Math.min(1, r.catch));
  const total = 1 - (1 - m1) * (1 - others);
  const k = total > 1e-12 ? c / total : 0;
  const through = (1 - b) * (1 - c);
  const monitor = (1 - b) * m0 * k;
  const deferred = (1 - b) * (m1 - m0) * k;
  const human = Math.max(0, 1 - b - monitor - deferred - through);
  return {
    actId, act: r.name, stopRate: r.stopRate, blocked: b, monitor, human, deferred, through,
    instrumentSight: p.probe, watched: t.site.watched, monitored: t.site.monitored, trait,
  };
}

/** The act the step-by-step story opens on: of the acts against the lab a monitor can catch, the one most attempts get
 *  through on (per-year acts first), else the table's largest Unstopped row. Basis: B. */
export function stopStoryAct(t: ActTable): string | undefined {
  const rows = t.rows.filter((r) => r.per !== 'exposure' && r.attempts > 0);
  const lab = rows.filter((r) => r.group === 'lab' && r.catch > 0).sort((a, b) => (a.per === b.per ? b.unstopped - a.unstopped : a.per === 'year' ? -1 : 1));
  const any = [...rows].sort((a, b) => b.unstopped - a.unstopped);
  const r = lab[0] ?? any[0];
  return r ? String(r.id) : undefined;
}

// ───────────────────────────── the framework card ─────────────────────────────

/** Each Safety framework rule against the picked model. Home: SAFETY › Safeguards framework card · L1. Units: skill
 *  levels on the job scale (median expert, best human 10), the rule's line; % for the belief rule. Basis: F (rules,
 *  holds), M (measured skill), B (the belief rule's top of range). */
export interface FrameworkRuleRow {
  id: string; label: string; holds: 'training' | 'deploy'; kind: 'capability' | 'belief';
  domain?: string; level?: number; skill?: number; medianExpert: number; bestHuman: number;
  /** The lowest restraint level the rule asks of the deployment it covers while triggered. */
  minLevel: RestraintLevel; evidence: string[]; held: boolean; overridden: boolean;
  /** Belief rule: the highest top of a hidden-goal range, its trait, and whether the model is able to work around
   *  oversight (measured at the scheming-capable level; undefined = not measured). */
  topTrait?: TraitId; top?: number; able?: boolean;
}
export function frameworkRuleRows(s: GameStateV2, versionId: string | undefined): FrameworkRuleRow[] {
  const fw = frameworkOf(s);
  const v = versionById(s, versionId);
  const med = worldHighL(s);
  return fw.rules.map((r): FrameworkRuleRow => {
    const base = {
      id: r.id, label: r.label, holds: r.holds, kind: r.trigger.kind, medianExpert: med, bestHuman: 10,
      minLevel: r.minLevel, evidence: [...r.evidence, ...(r.look ? ['look'] : [])] as string[],
      held: fw.holds.some((h) => h.ruleId === r.id), overridden: !!v && fw.overrides.some((o) => o.ruleId === r.id && o.versionId === v.id),
    };
    if (r.trigger.kind === 'capability') return { ...base, domain: r.trigger.domain, level: r.trigger.level, ...(v ? { skill: measuredDomainOf(s, v, r.trigger.domain) } : {}) };
    let top: { t: TraitId; hi: number } | undefined;
    if (v) for (const t of RED_FLAG_TRAITS) { const hi = beliefHi(alignOf(s, v.id).beliefs[t]); if (!top || hi > top.hi) top = { t, hi }; }
    const sch = v ? schemingReading(s.hidden.timeline, v) : undefined;
    return { ...base, level: r.trigger.est, ...(top ? { topTrait: top.t, top: top.hi } : {}), ...(sch && sch.L !== undefined ? { able: !sch.below } : {}) };
  });
}
