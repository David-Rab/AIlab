// The watcher rule (SPEC-LEVERS §3.3, CHOICES C2; safety rework task L2). Output: `SafetyDept.watch`, written by safety's
// daily step; no RNG. Owner: WS2.
//
// Every AI staff job and every product is watched at its restraint level's monitor budget (a share of the job's own
// compute, of the product's serving need) by one watcher model: it reads min(1, budget ÷ its cost ratio) of the actions
// (AI 2027 fn 51; restraint.ts watchTerms) and its compute comes out of what it watches (workfit, revenue). Which model:
// among the live models the lab trusts (trusted.ts trustOf; the watched model itself when trusted), the one that leaves
// the least believed unstopped harm at the place,
//   harm(m) = Σ over the place's day acts k of attempts_k × (1 − stop_k(m)) × severity_k        (belief view)
// with the one stop function at the level's budget (stop.ts). A bigger watcher catches more of what it reads (a smaller
// gap, acts.ts / stop.ts) but reads fewer actions on the same budget; the rule weighs both through the stop. Ties go to
// the cheaper watcher (FLOP per token). The day acts are a job's misbehaviour and covert acts, a product's misbehaviour
// (misuse has no watchers; item acts and the takeover check are per item and per check, not per day). No model trusted:
// no pick. A player's watcher edit overrides the pick (departments/agents.ts monitorVersion, models/products.ts
// productMonitorVersion).
import { ACTS, actIdsOf } from '../../../data/v2/danger';
import { AGENT_USES } from '../../../data/v2/agents';
import { flopPerToken } from '../departments/workfit';
import { isProduct } from '../models/products';
import type { AgentUse, GameStateV2, ModelVersion, WatchState } from '../types';
import { actSite, type ActSite } from './actTable';
import { actRow, laneRestraint, productRestraint, stopActOf, traitActs, type ActTerms } from './acts';
import { BELIEF } from './safetyView';
import { placeStop, stopAt, type StopRestraint } from './stop';
import { trustOf } from './trusted';

/** A watched place: an AI staff job or a product (deployment id). */
export type WatchTarget = { use: AgentUse } | { deploymentId: string };

/** The live models the lab trusts (the rule's candidates), cheapest first (FLOP per token). */
export function trustedWatchers(s: GameStateV2): ModelVersion[] {
  const out = s.player.models.versions.filter((v) => (v.status === 'ready' || v.status === 'deployed') && trustOf(s, v).trusted);
  const fpt = new Map(out.map((v) => [v.id, flopPerToken(s, v)]));
  return out.sort((a, b) => (fpt.get(a.id) ?? 0) - (fpt.get(b.id) ?? 0));
}

/** The place's day acts on the belief view (attempts and severity do not depend on the watcher). */
function dayActs(s: GameStateV2, a: ActSite): ActTerms[] {
  const at = { v: a.v, ps: a.ps, site: a.site, d: a.d };
  const rows = traitActs(s, at, BELIEF, false);
  if (a.site.internal) for (const id of actIdsOf('covert')) if (ACTS[id].cadence === 'day') rows.push(actRow(s, id, at, BELIEF, false));
  return rows.filter((t) => t.attempts > 0);
}

/** Believed unstopped harm a day at a place under a restraint: Σ attempts × (1 − stop) × severity. */
function harmUnder(s: GameStateV2, a: ActSite, acts: readonly ActTerms[], r: StopRestraint): number {
  const ps = placeStop(s, a.v, a.ps.place, r, BELIEF);
  let h = 0;
  for (const t of acts) h += t.attempts * (1 - stopAt(ps, stopActOf(t.act, t.apparent)).stop) * t.sev;
  return h;
}

/** The watcher rule's pick for a place among `cands` (cheapest first): the least believed unstopped harm at the level's
 *  monitor budget, ties to the cheaper; undefined when no candidate (nothing trusted) or nothing runs there. */
export function ruleWatcher(s: GameStateV2, target: WatchTarget, cands: readonly ModelVersion[] = trustedWatchers(s)): ModelVersion | undefined {
  if (!cands.length) return undefined;
  const a = actSite(s, target, BELIEF, { core: true });
  if (!a) return undefined;
  const acts = dayActs(s, a);
  const d = 'use' in target ? undefined : a.d;
  let best: { m: ModelVersion; h: number } | undefined;
  for (const m of cands) {
    const h = acts.length ? harmUnder(s, a, acts, d ? productRestraint(s, d, m) : laneRestraint(s, (target as { use: AgentUse }).use, m)) : 0;
    if (!best || h < best.h * (1 - 1e-9)) best = { m, h };
  }
  return best?.m;
}

/** Today's picks for every AI staff job and every live product. */
export function watcherPicks(s: GameStateV2): WatchState {
  const cands = trustedWatchers(s);
  const out: WatchState = { jobs: {}, products: {} };
  for (const use of AGENT_USES) {
    const m = ruleWatcher(s, { use }, cands);
    if (m) out.jobs[use] = m.id;
  }
  for (const d of s.player.deployments) {
    if (!isProduct(d) || d.status === 'withdrawn') continue;
    const m = ruleWatcher(s, { deploymentId: d.id }, cands);
    if (m) out.products[d.id] = m.id;
  }
  return out;
}

/** Safety's daily step (and the new game): store the watcher rule's picks for tomorrow's readers. */
export function pickWatchers(s: GameStateV2): void {
  s.player.safety.watch = watcherPicks(s);
}
