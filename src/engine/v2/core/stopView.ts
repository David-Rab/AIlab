// The preview of "stop using a model" (L9): the stop applied on a copy of the state, with the product revenue it moves read through
// worldfx's previewDeployments. A view above the safety unit and the product views; the stop itself is safety/stopModel.ts.
import { AGENT_USES } from '../../../data/v2/agents';
import { measuredLOf } from '../models/labs';
import { previewDeployments } from '../worldfx/productView';
import { plural, stopPlan, stopUsingModel } from '../safety/stopModel';
import { staffWatcher } from './restraint';
import type { CostLine, GameStateV2 } from '../types';

/** What stopping the model does, as stated lines: the products' revenue over the coming year (the market read on the swapped
 *  lineup), the AI staff's measured level, what moves. Computed by applying the stop to a copy of the state. */
export function stopPreview(s: GameStateV2, versionId: string): { costs: CostLine[]; gains: CostLine[]; exposure: CostLine[] } {
  const plan = stopPlan(s, versionId);
  if (typeof plan === 'string') return { costs: [{ currency: 'progress', amount: 0, target: plan }], gains: [], exposure: [] };
  const { v, to } = plan;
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
