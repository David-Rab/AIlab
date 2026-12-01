// SR-20 / RF-S2 (SAFETY-REDESIGN §3.3 Defaults, §3.8; review safety #4, decision 9): ONE safeguard package, "Meet my
// framework", on one product or on the internal agent deployment in one act. Its parts are computed from your Safety
// framework (safety/framework.ts requiredSafeguards): the safeguards your triggered, not overridden rules ask of this
// deployment that it does not have yet. It only adds (a part you already run stays as it is):
//   products   misuse safeguards up to the level a rule asks (classifiers / hardened); control protocol and human review
//              when a deploy rule asks for them;
//   internal   control protocol and human review when a training rule asks for them (they are asked of every live
//              internal deployment).
// A control protocol it turns on uses the default setting (defer 10%, safeguards.ts setControl). The three fixed
// bundles (Standard / High / Critical) are gone: editing a rule changes the package.
// Nothing here is a new cost: the preview (core/packageView.ts) runs the engine's own charging functions on the
// deployment before and after each part.
// Parts stay editable after (product.update safeguards, the control / review / lockdown verbs).
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { SAFEGUARD_NEED_LABEL } from '../../../data/v2/framework';
import { requiredSafeguards, type FrameworkCandidate } from './framework';
import { CONTROL_SETTINGS, addSafeguard, controlOn, reviewOn, setControl } from '../core/safeguards';
import { ITEM_ORDER } from '../../../data/v2/restraint';
import { newProductRestraint, productItems, productRestraintOf, setMisuse } from '../core/restraint';
import type { Channel, Deployment, FrameworkRule, GameStateV2, MisuseFilter, ModelVersion, SystemCtx } from '../types';

export const PACKAGE_LABEL = 'Framework safeguards';

export const isInternal = (d: Deployment) => d.channel === 'internal';
const MISUSE_RANK = (m: MisuseFilter) => ITEM_ORDER.misuse.indexOf(m);

type Need = FrameworkRule['safeguards'][number];
export type PackageStep = { label: string; need: Need; run: (s: GameStateV2, d: Deployment) => void };
/** The package's parts as ordered steps: only what the framework asks of `d` and `d` lacks (each sets one part). */
export function packageSteps(s: GameStateV2, d: Deployment): PackageStep[] {
  const need = requiredSafeguards(s, d);
  const out: PackageStep[] = [];
  if (!isInternal(d)) {
    const want: 'classifiers' | 'hardened' | undefined = need.has('hardened') ? 'hardened' : need.has('classifiers') ? 'classifiers' : undefined;
    const now = productItems(s, d.restraint ?? newProductRestraint()).misuse;
    if (want && MISUSE_RANK(want) > MISUSE_RANK(now)) out.push({ label: `Misuse safeguards: ${want}`, need: want, run: (_s, x) => { setMisuse(x, want); } });
  }
  if (need.has('review') && !reviewOn(s, d)) out.push({ label: 'Human review', need: 'review', run: (st, x) => { addSafeguard(st, x, 'review'); } });
  if (need.has('control') && !controlOn(s, d)) out.push({
    label: `Control protocol: ${CONTROL_SETTINGS.defer10.label}`,
    need: 'control',
    run: (st, x) => { setControl(st, x, true, 'defer10'); },
  });
  return out;
}

/** What the framework asks of `d`, in player language (the package's "meets" line). */
export function packageMeets(s: GameStateV2, d: Deployment): string {
  const need = [...requiredSafeguards(s, d)];
  return need.length ? `your Safety framework's rules for this deployment: ${need.map((g) => SAFEGUARD_NEED_LABEL[g]).join(', ')}` : 'nothing: no rule of your Safety framework is triggered here';
}

/** Why the package cannot be applied (undefined = it can); the preview and apply share it. */
export function packageBlock(s: GameStateV2, d: Deployment | undefined): string | undefined {
  if (!d) return 'Unknown deployment';
  if (d.status === 'withdrawn') return 'Deployment is withdrawn';
  if (d.channel === 'open') return 'Open weights carry no safeguards';
  if (!packageSteps(s, d).length) return 'Already meets your Safety framework';
  return undefined;
}

/** Apply the package (adds the missing parts). */
export function applyPackage(s: GameStateV2, d: Deployment): string | undefined {
  const why = packageBlock(s, d);
  if (why) return why;
  for (const st of packageSteps(s, d)) st.run(s, d);
  return undefined;
}

/** RF-S13 (DECISIONS, follow-ups to the review fixes): the framework applies its package itself. On every live
 *  deployment a triggered rule asks safeguards of, the parts it lacks are added, once per version and safeguard (the
 *  record `Deployment.frameworkApplied`): the player can still change them, and a part removed afterwards is not put
 *  back (the rule then holds, or the player overrides it). Its costs are the engine's own charges for those parts (the
 *  package preview's totals, stated in the log). Returns the deployments it changed. */
export function autoApplyPackages(s: GameStateV2, ctx?: SystemCtx): Deployment[] {
  return s.player.deployments.filter((d) => d.status === 'live' && applyFrameworkParts(s, d, ctx));
}

/** The package's parts the framework still adds to `d` (not yet applied for this version). */
const pendingParts = (s: GameStateV2, d: Deployment) => {
  const done = new Set(d.frameworkApplied ?? []);
  return packageSteps(s, d).filter((st) => !done.has(`${d.versionId}:${st.need}`));
};

/** One deployment of autoApplyPackages (also a launch or swap as it goes live, RF-S13b): add the pending parts, record
 *  them, log what they cost. True when it changed something. */
export function applyFrameworkParts(s: GameStateV2, d: Deployment, ctx?: SystemCtx): boolean {
  if (d.status !== 'live' || d.channel === 'open') return false;
  const todo = pendingParts(s, d);
  if (!todo.length) return false;
  const done = new Set(d.frameworkApplied ?? []);
  for (const st of todo) { st.run(s, d); done.add(`${d.versionId}:${st.need}`); }
  d.frameworkApplied = [...done];
  if (!ctx) return true;
  ctx.log('company', `Your Safety framework applied "${PACKAGE_LABEL}" to ${isInternal(d) ? 'AI staff' : PRODUCT_DEFS[d.channel]?.name ?? 'a product'}: ${todo.map((x) => x.label).join(', ')}. You can change it; a part you remove is not put back, and the rule then holds.`, 1, d.versionId);
  return true;
}

/** RF-S13c: an edited product `n` (a copy, models/productOps editedProduct; main model and lineup) with the parts the
 *  framework will add when the edit goes live (applyEdit / cheap tier → applyFrameworkParts). Mutates only `n`;
 *  returns the parts' labels. The edit's gate and preview read this copy. */
export function withFrameworkParts(s: GameStateV2, n: Deployment): string[] {
  if (n.channel === 'open' || n.channel === 'internal') return [];
  const r = productRestraintOf(n);
  if (r) n.restraint = { level: r.level, edits: { ...r.edits } };
  const todo = pendingParts(s, n);
  for (const st of todo) st.run(s, n);
  return todo.map((st) => st.label);
}

/** RF-S13b: a launch / swap candidate of `v` on a product channel with the parts the framework will add when it goes
 *  live (applyFrameworkParts; `record` = the deployment's frameworkApplied on a swap). Pure: works on a copy. The gate
 *  (models/deployments.ts deployGate) judges this candidate, so a deploy rule refuses only what the package cannot meet;
 *  the launch preview prices it. */
export function frameworkCandidate(s: GameStateV2, v: ModelVersion, channel: Channel, cand: FrameworkCandidate, record?: string[]): FrameworkCandidate & { parts: string[] } {
  if (channel === 'open' || channel === 'internal') return { ...cand, parts: [] };
  const r = cand.restraint ?? newProductRestraint();
  const d = { id: '__candidate', channel, versionId: v.id, status: 'live', restraint: { level: r.level, edits: { ...r.edits } }, frameworkApplied: record } as unknown as Deployment;
  const todo = pendingParts(s, d);
  for (const st of todo) st.run(s, d);
  return { restraint: d.restraint, parts: todo.map((st) => st.label) };
}
