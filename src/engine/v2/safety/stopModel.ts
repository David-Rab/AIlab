// The "stop using a model" control of Hold or stop (SPEC-LEVERS §6.2, L9): today's rollback, moved here from the response
// menu. Every deployment and AI staff job on the model moves to its checkpoint (its parent) and the model is shelved. The
// preview is the apply run on a copy of the state, so what it shows is the next day's applied state. (Pausing frontier
// training is a state switch: framework.ts setTrainingPause.)
import { AGENT_USES } from '../../../data/v2/agents';
import { measuredLOf } from '../models/labs';
import { previewDeployments } from '../worldfx/productView';
import type { CostLine, GameStateV2, SystemCtx } from '../types';
import { versionById } from './common';
import { productWatcher, setProductWatcher, setStaffWatcher, staffWatcher } from './restraint';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The model a stop returns to: the model's checkpoint (its parent), if the lab still holds it. */
export function stopTarget(s: GameStateV2, versionId: string) {
  const v = versionById(s, versionId);
  const p = versionById(s, v?.parentVersionId);
  return v && p && p.status !== 'retired' && p.status !== 'rolledBack' ? p : undefined;
}

/** Why the model cannot be stopped (undefined = it can). */
export function stopRefusal(s: GameStateV2, versionId: string): string | undefined {
  const v = versionById(s, versionId);
  if (!v) return 'Unknown model';
  if (v.status === 'retired' || v.status === 'rolledBack') return 'Already out of use';
  return stopTarget(s, versionId) ? undefined : 'No checkpoint to go back to';
}

/** Stop using a model: every deployment (main model, lineup entry, watcher) and AI staff job (job and watcher) on it moves to its
 *  checkpoint; its training stream stops; the model is shelved. Returns a reason or undefined. */
export function stopUsingModel(s: GameStateV2, ctx: SystemCtx | undefined, versionId: string): string | undefined {
  const why = stopRefusal(s, versionId);
  if (why) return why;
  const v = versionById(s, versionId)!;
  const to = stopTarget(s, versionId)!;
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

/** What stopping the model does, as stated lines: the products' revenue over the coming year (the market read on the swapped
 *  lineup), the AI staff's measured level, what moves. Computed by applying the stop to a copy of the state. */
export function stopPreview(s: GameStateV2, versionId: string): { costs: CostLine[]; gains: CostLine[]; exposure: CostLine[] } {
  const refused = stopRefusal(s, versionId);
  if (refused) return { costs: [{ currency: 'progress', amount: 0, target: refused }], gains: [], exposure: [] };
  const v = versionById(s, versionId)!;
  const to = stopTarget(s, versionId)!;
  const c = structuredClone(s);
  stopUsingModel(c, undefined, versionId);
  const changed = s.player.deployments.filter((d, i) => JSON.stringify(d) !== JSON.stringify(c.player.deployments[i]));
  const jobs = AGENT_USES.filter((u) => s.player.agents[u].versionId === v.id || staffWatcher(s, u) === v.id).length;
  const stream = s.player.models.stream?.versionId === v.id ? '; its training stream stops' : '';
  const costs: CostLine[] = [];
  const gains: CostLine[] = [];
  const external = changed.filter((d) => d.status === 'live' && d.channel !== 'internal' && d.channel !== 'open');
  if (external.length) {
    const pv = previewDeployments(s, c.player.deployments, external[0].id);
    const dRev = Math.round((pv.totalAfter - pv.totalBefore) * 100) / 100;
    (dRev < 0 ? costs : gains).push({ currency: 'revenue', amount: dRev, target: 'over the coming year, as buyers move to the checkpoint' });
  }
  const lv = measuredLOf(s, v).L;
  const lt = measuredLOf(s, to).L;
  const where = `${plural(changed.length, 'deployment')} and ${plural(jobs, 'AI staff job')} move to ${to.name}; ${v.name} is shelved${stream}`;
  costs.push({ currency: 'progress', amount: lt - lv, unit: 'levels', target: `measured level ${lv.toFixed(1)} → ${lt.toFixed(1)}: ${where}` });
  return { costs, gains, exposure: [] };
}
