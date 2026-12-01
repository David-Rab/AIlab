// Products as packages (STRUCTURE §4.4, §4.9; BUILD-PLAN R6). Owner: WS1.
//
// A product is a Deployment of kind 'product': a model (optionally a mini serving its free tier), an optional monitor
// model, a price tier, safeguards, KYC and product tools (MK-11, data/v2/tools.ts). This module holds the package
// effects every engine reader uses (the product's display domain levels, incident-hazard multipliers, monitor model and
// overhead; its stop is safety/stop.ts's) and the product policies (upgrade to newest, auto-evaluate). Model v3
// V4: the typed tool effects, cost, price and capacity live in worldfx/serving.ts; revenue and the Auto serving split in
// worldfx/revenue.ts.
import { PRODUCT_TOOL_BY_ID, type ProductToolDef, type ProductToolId } from '../../../data/v2/tools';
import { PRODUCT_MONITOR_WATCH } from '../../../data/v2/oversight';
import type { Deployment, GameStateV2, ModelVersion, TraitId } from '../types';
import { versionById } from './labs';
import { nodeKnown } from './tree';
import { PROJECT_BY_ID } from '../../../data/v2/tree';
import { flopPerToken } from '../departments/workfit';
import { MONITOR_AUTO } from '../../../data/v2/agents';
import { autoWatcher } from '../safety/trusted';


/** Products customers buy (external, paid). */
export const isProduct = (d: Deployment) => d.channel !== 'internal' && d.channel !== 'open';
export const kindOfChannel = (c: Deployment['channel']): Deployment['kind'] => (c === 'internal' ? 'internal' : c === 'open' ? 'open' : 'product');

/** The product tool of an id (undefined for an unknown id). */
export const toolDef = (id: string): ProductToolDef | undefined => PRODUCT_TOOL_BY_ID[id as ProductToolId];
/** Whether product tool t can be switched on for a channel. */
export const toolOffered = (t: ProductToolDef, ch: Deployment['channel']) => (t.products as string[]).includes(ch);

/** RD-B12 (B20): the tools a new product starts with: every lab-built tool its channel offers (as the start products
 *  have theirs on). */
export function launchFeatures(s: GameStateV2, channel: Deployment['channel']): string[] {
  return s.player.features.filter((id) => {
    const f = toolDef(id);
    return !!f && toolOffered(f, channel);
  });
}

/** Product tools switched on for a product that the lab has built. */
export function activeFeatures(s: GameStateV2, d: Deployment): ProductToolDef[] {
  if (!d.features.length) return [];
  const out: ProductToolDef[] = [];
  for (const id of d.features) {
    const f = toolDef(id);
    if (f && s.player.features.includes(id) && toolOffered(f, d.channel)) out.push(f);
  }
  return out;
}

/** RD-P11: the product's incident-site terms from its tools: the task-horizon multiplier of its horizon extenders on
 *  all work (Memory ×1.3: the tasks its model runs alone; autonomy A = H/(H + H_HALF)), the affordances they add
 *  (ProductToolDef.afford: Computer use +0.25, Agent mode +0.3). Memory and Agent mode are horizon extenders (×1.3, ×1.5). */
export function productSiteTerms(s: GameStateV2, d: Deployment): { hMult: number; afford: number } {
  let hMult = 1;
  let afford = 0;
  for (const f of activeFeatures(s, d)) {
    afford += f.afford ?? 0;
    for (const x of f.fx) if (x.kind === 'horizon' && x.work === 'all') hMult *= x.mult;
  }
  return { hMult, afford };
}

/** Incident-hazard multiplier of a trait on a product from its tools (RD-P11: only stated [D] stand-ins, Companion). */
export function productHazardMult(s: GameStateV2, d: Deployment, trait: TraitId): number {
  let m = 1;
  for (const f of activeFeatures(s, d)) m *= f.hazard?.[trait] ?? 1;
  return m;
}

// ───────────────────────────── monitors (SR-12: one formula; D7) ─────────────────────────────

/** SR-20b: a product's monitor model. monitorId 'auto' (MONITOR_AUTO) = the same trusted-watcher picker as internal
 *  deployments (safety/trusted.ts autoWatcher: the most capable live model the lab trusts other than the product's
 *  model); a model id overrides. */
export function productMonitorVersion(s: GameStateV2, d: Pick<Deployment, 'versionId' | 'monitorId'>): ModelVersion | undefined {
  if (!d.monitorId) return undefined;
  if (d.monitorId === MONITOR_AUTO) return autoWatcher(s, versionById(s, d.versionId)).v;
  return versionById(s, d.monitorId);
}

/** Cost ratio of a product's monitor: its FLOP per token ÷ the watched model's (0 with no monitor). */
export function productMonitorCostRatio(s: GameStateV2, d: Deployment): number {
  if (!d.monitorId) return 0;
  const mon = productMonitorVersion(s, d);
  const v = versionById(s, d.versionId);
  if (!mon || !v) return 0;
  return flopPerToken(s, mon) / Math.max(1e-6, flopPerToken(s, v));
}

/** Serving overhead of the product's monitor, as a share of its serving need (SR-12: the monitor's compute billed to the
 *  product's serving = the watched share PRODUCT_MONITOR_WATCH × the cost ratio; MONU closed: was D7's 0.25 × ratio). */
export function monitorOverhead(s: GameStateV2, d: Deployment): number {
  return PRODUCT_MONITOR_WATCH * productMonitorCostRatio(s, d);
}

// ───────────────────────────── gates ─────────────────────────────

/** Measured 50% time horizon of a version in hours (undefined before its eval suite). */
export function measuredHorizonH(v: ModelVersion | undefined): number | undefined {
  const x = v?.evals.bench.horizon?.score;
  return x === undefined ? undefined : x / 60;
}

/** Why a product tool cannot be built, or undefined. */
export function featureBuildBlock(s: GameStateV2, id: string): string | undefined {
  const f = toolDef(id);
  if (!f) return 'Unknown tool';
  if (s.player.features.includes(id)) return `${f.name} is built`;
  if (s.player.build.queue.some((it) => it.kind === 'feature' && it.ref === id)) return `${f.name} is being built`;
  if (f.node && !nodeKnown(s, f.node)) return `Needs the idea ${PROJECT_BY_ID[f.node]?.name ?? f.node} (Research)`;
  if (f.cash > s.player.finance.cash) return 'Not enough cash';
  return undefined;
}

/** Why a product tool cannot be switched on for a product, or undefined. */
export function featureToggleBlock(s: GameStateV2, d: Deployment, id: string): string | undefined {
  const f = toolDef(id);
  if (!f) return 'Unknown tool';
  if (!toolOffered(f, d.channel)) return `${f.name} is not offered on this product`;
  if (!s.player.features.includes(id)) return `${f.name} is not built yet`;
  return undefined;
}


// ───────────────────────────── policies ─────────────────────────────

const usable = (v: ModelVersion) => v.status === 'ready' || v.status === 'deployed';

/** Auto-evaluate (policy, R6/R7): model v3 D7 moved it to models/evals.ts (queues suites as work: re-run when a model
 *  changed in place or on a cadence). Called by the products system. */
export { autoEvaluate } from './evals';

/** Newest usable version of the same variant that measures better than the product's model (the upgrade policy). */
export function newestCleared(s: GameStateV2, d: Deployment, gate: (v: ModelVersion) => true | string): ModelVersion | undefined {
  const cur = versionById(s, d.versionId);
  if (!cur) return undefined;
  const curL = cur.evals.measuredL ?? 0;
  let best: ModelVersion | undefined;
  for (const v of s.player.models.versions) {
    if (v.id === cur.id || v.variant !== cur.variant || !usable(v) || (v.evals.measuredL ?? 0) <= curL) continue;
    if (best && v.day <= best.day) continue;
    if (gate(v) === true) best = v;
  }
  return best;
}
