// The "stop using a model" control of the Framework tab (SPEC-LEVERS §6.2, L9): today's rollback, moved here from the response
// menu. Every deployment and AI staff job on the model moves to its checkpoint (its parent) and the model is shelved. The
// preview is the apply run on a copy of the state, so what it shows is the next day's applied state. (Pausing frontier
// training is a state switch: framework.ts setTrainingPause.)
import { AGENT_USES } from '../../../data/v2/agents';
import type { GameStateV2, ModelVersion, SystemCtx } from '../types';
import { versionById } from './common';
import { productWatcher, setProductWatcher, setStaffWatcher, staffWatcher } from '../core/restraint';

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The model to stop and the checkpoint (its parent) it returns to, or why it cannot be stopped. */
export function stopPlan(s: GameStateV2, versionId: string): { v: ModelVersion; to: ModelVersion } | string {
  const v = versionById(s, versionId);
  if (!v) return 'Unknown model';
  if (v.status === 'retired' || v.status === 'rolledBack') return 'Already out of use';
  const to = versionById(s, v.parentVersionId);
  return to && to.status !== 'retired' && to.status !== 'rolledBack' ? { v, to } : 'No checkpoint to go back to';
}

/** Stop using a model: every deployment (main model, lineup entry, watcher) and AI staff job (job and watcher) on it moves to its
 *  checkpoint; its training stream stops; the model is shelved. Returns a reason or undefined. */
export function stopUsingModel(s: GameStateV2, ctx: SystemCtx | undefined, versionId: string): string | undefined {
  const plan = stopPlan(s, versionId);
  if (typeof plan === 'string') return plan;
  const { v, to } = plan;
  for (const d of s.player.deployments) {
    if (d.versionId === v.id) d.versionId = to.id;
    if (d.lineup?.includes(v.id)) d.lineup = [...new Set(d.lineup.map((x) => (x === v.id ? to.id : x)))].filter((x) => x !== d.versionId);
    if (productWatcher(d) === v.id) setProductWatcher(d, to.id);
  }
  for (const a of Object.values(s.player.agents)) if (a.versionId === v.id) a.versionId = to.id;
  for (const u of AGENT_USES) if (staffWatcher(s, u) === v.id) setStaffWatcher(s, u, to.id);
  if (s.player.models.stream?.versionId === v.id) delete s.player.models.stream;
  v.status = 'rolledBack';
  ctx?.log('company', `Stopped using ${v.name}: its products and AI staff moved to ${to.name}.`, 2, v.id);
  return undefined;
}
