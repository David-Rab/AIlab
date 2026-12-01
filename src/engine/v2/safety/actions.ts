// Player actions in the Safety sphere (ActionDef catalog, V2-SPEC §3.4.3 Safety row, §3.5). Owner: WS2.
// Every preview shows costs, gains and exposure computed from VISIBLE inputs (posteriors, beliefs, FTE, compute);
// none reads truth; each shows what apply() does (§2.7, lint-tradeoffs).
import { CONTROL_SETTINGS, LOCKDOWN_COLLUSION_MULT, LOCKDOWN_SLOWDOWN, addSafeguard, cannotAdd, controlComputeShare, controlOn, isRestricted, labControlSetting, lockdownOnDep } from './safeguards';
import { controlSettingPreviews } from './readoutsSafeguards';
import { TECHNIQUE_BY_ID } from '../../../data/v2/techniques';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
import { evalDaysFor } from '../models/evals';
import { internalVersion } from '../models/labs';
import type { ActionDef, AgendaId, ControlSetting, CostLine, GameStateV2, ResponseKind, RLFamily, TraitId } from '../types';
import { RL_FAMILY_IDS } from '../../../data/v2/runDesign';
import { clamp01, versionById } from './common';
import { lineResultsPerYear } from './agendas';
import { publishResult } from './results';
import { spillMoves } from '../npc/shocks';
import { RESPONSE_INFO, UNDO_RESPONSES, applyResponse, hardenFamily, methodChoice, responseOptions, responseTrait, restrictTargets } from './responses';
import { DISCLOSURE_POLICIES, mustReport, setIncidentDisclosure, setItemDisclosure, undisclosedItems } from './tell';
import { methodPolicyOn } from './methods';
import { lawsInForce } from '../../../data/v2/laws';
import { L, moraleSafety, pv } from '../actors/fx';
import { frameworkPublished, hasCommitment, signCommitment } from '../actors/commitments';
import { simpleAction } from '../core/actionDef';
import type { DisclosurePolicy, FrameworkEvidence, FrameworkSafeguard, SafetyFramework } from '../types';
import { editRule, frameworkOf, overrideConsequences, overrideRefusal, overrideRule, refreshFramework, setTrainingPause, trainingHeld } from './framework';
import { stopPreview, stopUsingModel } from './stopModel';
import { PACKAGE_LABEL, applyPackage, packageBlock, previewPackage } from './packages';
import { FRAMEWORK_BELIEF_SLACK, FRAMEWORK_LEVEL_SLACK } from '../../../data/v2/framework';
import { worldFrameworkRules } from './framework';
import { redFlagLine } from '../events/catalog/safety';
import { METHOD_BY_ID, methodQRange, ownedMethods } from './methods';
import { removalPreview } from './footholdDetection';
import { RESTRICT, controlDangerDelta, controlReadout, restrictDangerDelta } from './dangerView';
import { VAL_DAYS, VAL_N } from '../../../data/v2/agendas';
import { canValidate, humanRun, isMethod, jobEngineers, queueValidation, sampleRange, validationOf, validationRange } from './validation';
import { instrumentName, instruments, ownedInstrument } from './instruments';
import { believedSpotCatch, spotCheckChosen, spotCheckFte } from './workPackage';
import { safetyAgentVersion } from './agents';
import { SUITE_ACTIONS, suiteWorkBlock } from '../models/suites';
import { LOOK_NOW } from './lookNow';

type P = Record<string, number | string | boolean>;
type Preview = { costs: CostLine[]; gains: CostLine[]; exposure: CostLine[] };

const r2 = (x: number) => Math.round(x * 100) / 100;
const str = (p: P, k: string): string | undefined => (typeof p[k] === 'string' ? (p[k] as string) : undefined);
const num = (p: P, k: string): number | undefined => (typeof p[k] === 'number' ? (p[k] as number) : undefined);
const isTrait = (x: string | undefined): x is TraitId => !!x && (TRAIT_IDS as string[]).includes(x);

const RESPONSE_KINDS = Object.keys(RESPONSE_INFO) as ResponseKind[];

const fmtActs = (x: number) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** SR-16: the RL family named in an action's params (environment fix), if any. */
const familyParam = (p: Record<string, unknown> | undefined): RLFamily | undefined => {
  const f = p?.family;
  return typeof f === 'string' && (RL_FAMILY_IDS as string[]).includes(f) ? (f as RLFamily) : undefined;
};

/** RF-S8: the environment-fix response is a hardening pass on the family's suite; its preview is suite.harden's own
 *  (models/suites.ts SUITE_ACTIONS: cash, engineer team-weeks, exploitable share before → after, floor included), with
 *  the reason when the pass cannot be queued. */
function hardenLines(s: GameStateV2, family?: RLFamily): Preview {
  const f = hardenFamily(s, family);
  if (!f) return { costs: [{ currency: 'progress', amount: 0, target: 'no environments of that family' }], gains: [], exposure: [] };
  const pv = SUITE_ACTIONS.find((x) => x.id === 'suite.harden')!.preview(s, { family: f });
  const block = suiteWorkBlock(s, f, 'harden');
  return block ? { ...pv, gains: [{ currency: 'alignment', amount: 0, target: block }] } : pv;
}

function respondPreview(s: GameStateV2, kind: ResponseKind, versionId: string | undefined, incidentId: string | undefined, o: { footholdId?: string; trait?: TraitId; techniqueId?: string; family?: RLFamily } = {}): Preview {
  if (kind === 'removeFoothold') return removalPreview(s, o.footholdId);
  const v = versionById(s, versionId) ?? internalVersion(s);
  const inc = incidentId ? s.player.safety.incidents.find((i) => i.id === incidentId) : undefined;
  const trait = v ? responseTrait(s, v, inc, o.trait) : 'SCHEME';
  const none = (why: string): Preview => ({ costs: [{ currency: 'progress', amount: 0, target: why }], gains: [], exposure: [] });
  // SR-18: only the believed cause's responses apply (applyResponse refuses the others); safeguard off-switches always.
  if (v && !UNDO_RESPONSES.includes(kind)) {
    const opt = responseOptions(s, v, inc, o.trait);
    if (!opt.kinds.includes(kind)) return none(`not a response to the believed cause, ${opt.label}`);
  }
  // F6e: every line below is what applyResponse does (safety/responses.ts), from the same constants and helpers, on
  // believed levels (beliefs, measured levels, believed strengths) only.
  switch (kind) {
    case 'patchSignal':
      return hardenLines(s, o.family);
    case 'addMethod': {
      // SR-18: a method for later runs (applyResponse adds it to SafetyDept.requiredMethods; defaultMethods lists it).
      // Its effect is the run's own (methodLines in the run preview); nothing changes in this model.
      const m = methodChoice(s, trait, o.techniqueId);
      if (!m) return none(`no owned method acts on ${TRAIT_BY_ID[trait]?.name ?? trait}`);
      const name = TECHNIQUE_BY_ID[m]?.name ?? m;
      const already = methodPolicyOn(s) || (s.player.safety.requiredMethods ?? []).includes(m);
      const cost = METHOD_BY_ID[m]?.cost;
      return {
        costs: [{ currency: 'progress', amount: 0, target: `no cost here; the method's own cost shows on each run plan that lists it${cost ? ` (${cost})` : ''}` }],
        gains: [{ currency: 'alignment', amount: already ? 0 : 1, unit: 'method', target: already ? `${name} is already in every default run plan${methodPolicyOn(s) ? ' (Use all known methods is on)' : ''}: no change` : `${name} in every later default run plan: ${METHOD_BY_ID[m]?.effect ?? ''}; shows in the next run's predicted traits, not in ${v?.name ?? 'this model'}` }],
        exposure: [],
      };
    }
    case 'restrictContext': {
      // restrictTargets: the model's live external products (the incident's own one when it names it); restricted,
      // their usage, revenue, misuse reach and incident opportunity × RESTRICT (dangerView, revenue.ts, incidents.ts).
      const deps = v ? restrictTargets(s, v, inc) : [];
      if (!deps.length) return { costs: [{ currency: 'revenue', amount: 0, target: 'no live external product of this model to restrict' }], gains: [], exposure: [] };
      const rev = deps.reduce((a, d) => a + (d.revenueRate ?? 0), 0);
      const dd = restrictDangerDelta(s, deps);
      const n = plural(deps.length, 'product');
      return {
        costs: [{ currency: 'revenue', amount: -(rev * (1 - RESTRICT)), target: `${n} restricted: usage ×${RESTRICT} ($${rev.toFixed(2)}B → $${(rev * RESTRICT).toFixed(2)}B/yr at today's demand)` }],
        gains: [
          ...(dd.sites > 0 ? [{ currency: 'alignment' as const, amount: r2(dd.now - dd.after), unit: 'acts/yr', target: `believed harmful acts ${fmtActs(dd.now)} → ${fmtActs(dd.after)} / yr at ${n}` }] : []),
          { currency: 'security', amount: Math.round((1 - RESTRICT) * 100), unit: '%', target: `less bio / cyber misuse reach at ${n}` },
        ],
        exposure: [],
      };
    }
    case 'liftRestriction': {
      // SR-13: the restriction safeguard is two-way; lifting it returns usage (and revenue, misuse reach, Chances) to full.
      const deps = v ? s.player.deployments.filter((d) => d.versionId === v.id && isRestricted(s, d) && (!inc?.deploymentId || d.id === inc.deploymentId)) : [];
      if (!deps.length) return { costs: [{ currency: 'revenue', amount: 0, target: 'no restricted deployment of this model' }], gains: [], exposure: [] };
      const rev = deps.reduce((a, d) => a + (d.revenueRate ?? 0), 0);
      const n = plural(deps.length, 'product');
      return {
        costs: [{ currency: 'security', amount: -Math.round((1 - RESTRICT) * 100), unit: '%', target: `more bio / cyber misuse reach and incident chances at ${n} (usage ×${(1 / RESTRICT).toFixed(1)})` }],
        gains: [{ currency: 'revenue', amount: rev * (1 / RESTRICT - 1), target: `${n} unrestricted: $${rev.toFixed(2)}B → $${(rev / RESTRICT).toFixed(2)}B/yr at today's demand` }],
        exposure: [],
      };
    }
    case 'addControl': {
      // Model v3 E11: the preview reads E6's control protocol (the largest internal lane's tax, the miss multiplier).
      const c = controlReadout(s);
      return {
        costs: [
          { currency: 'progress', amount: -Math.round(c.tax * 100), unit: '%', target: 'of AI staff work at most (slowdown)' },
          // SR-13b: the trusted model's compute, out of the jobs' own (internal) or the product's serving.
          { currency: 'compute', amount: -Math.round(controlComputeShare('defer10') * 1000) / 10, unit: '%', target: "of the deployment's compute: from the safeguards allocation (AI staff) or the product's serving" },
        ],
        gains: [{ currency: 'security', amount: r2(1 - c.missMult), target: `unstopped harm ×${c.missMult.toFixed(2)}; risky actions blocked` }],
        exposure: [],
      };
    }
    case 'removeControl': {
      // Model v3 F6 (lead: the layer can be turned off): the tax saved (E6's protocol, as on Add control) and the believed
      // danger at the sites it covered with the layer off (dangerView's estimate). Beliefs only.
      const c = controlReadout(s);
      const deps = v ? s.player.deployments.filter((d) => d.versionId === v.id && d.status !== 'withdrawn' && controlOn(s, d)) : [];
      const internal = deps.some((d) => d.channel === 'internal' && d.status === 'live');
      const dd = v ? controlDangerDelta(s, v.id, false) : { now: 0, after: 0, sites: 0 };
      const fmt = (x: number) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
      return {
        costs: [{ currency: 'security', amount: -r2(1 - c.missMult), target: `monitors miss more (×${(1 / Math.max(1e-9, c.missMult)).toFixed(2)}); risky actions are not blocked` }],
        gains: [{ currency: 'progress', amount: internal ? Math.round(c.tax * 100) : 0, unit: '%', target: internal ? 'of AI staff work back at most (slowdown ends)' : 'no AI staff slowdown on this model' }],
        exposure: dd.sites > 0 ? [{ currency: 'alignment', amount: -r2(dd.after - dd.now), probability: 1, target: `believed harmful acts ${fmt(dd.now)} → ${fmt(dd.after)} / yr at ${dd.sites} site${dd.sites === 1 ? '' : 's'}`, unit: 'acts/yr' }] : [],
      };
    }
    case 'addLockdown':
    case 'removeLockdown': {
      // SR-13b: comms lockdown on the model's internal agents: collusion penalty ×LOCKDOWN_COLLUSION_MULT, Slowdown
      // LOCKDOWN_SLOWDOWN on internal AI work (departments/workfit.ts useLabour).
      const add = kind === 'addLockdown';
      const deps = v ? s.player.deployments.filter((d) => d.versionId === v.id && d.channel === 'internal' && (add ? d.status === 'live' : lockdownOnDep(s, d))) : [];
      if (!deps.length) return none(add ? 'no AI staff run this model' : 'no comms lockdown on this model');
      const why = add ? cannotAdd(s, deps[0], 'lockdown') : undefined;
      if (why) return none(why);
      const slow: CostLine = { currency: 'progress', amount: add ? -Math.round(LOCKDOWN_SLOWDOWN * 100) : Math.round(LOCKDOWN_SLOWDOWN * 100), unit: '%', target: add ? 'of AI staff work (comms lockdown slowdown)' : 'of AI staff work back (lockdown slowdown ends)' };
      const coll: CostLine = { currency: 'security', amount: add ? 1 - LOCKDOWN_COLLUSION_MULT : -(1 - LOCKDOWN_COLLUSION_MULT), target: add ? `same-lineage collusion penalty ×${LOCKDOWN_COLLUSION_MULT}` : 'same-lineage collusion penalty back to full' };
      return add ? { costs: [slow], gains: [coll], exposure: [] } : { costs: [coll], gains: [slow], exposure: [] };
    }
  }
}

const RESPOND: ActionDef = {
  id: 'safety.respond', verb: 'respond', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Respond',
  available: (s) => s.player.models.versions.length > 0 || 'No models',
  preview(s, p) {
    const kind = (str(p, 'kind') as ResponseKind) ?? 'patchSignal';
    const inc = str(p, 'incidentId') ? s.player.safety.incidents.find((i) => i.id === str(p, 'incidentId')) : undefined;
    // F6e: the model apply acts on (the incident's, else the capability lane's), the chosen trait and detector.
    const versionId = str(p, 'versionId') ?? inc?.versionId ?? s.player.agents.capRoutine.versionId;
    return respondPreview(s, RESPONSE_KINDS.includes(kind) ? kind : 'patchSignal', versionId, str(p, 'incidentId'), { footholdId: str(p, 'footholdId'), trait: isTrait(str(p, 'trait')) ? (str(p, 'trait') as TraitId) : undefined, techniqueId: str(p, 'techniqueId'), family: familyParam(p) });
  },
  apply(s, ctx, p) {
    const kind = str(p, 'kind') as ResponseKind;
    if (!RESPONSE_KINDS.includes(kind)) return 'Respond: pick a response.';
    const inc = str(p, 'incidentId') ? s.player.safety.incidents.find((i) => i.id === str(p, 'incidentId')) : undefined;
    const versionId = str(p, 'versionId') ?? inc?.versionId ?? s.player.agents.capRoutine.versionId ?? '';
    const err = applyResponse(s, ctx, kind, versionId, inc?.id, { trait: isTrait(str(p, 'trait')) ? (str(p, 'trait') as TraitId) : undefined, techniqueId: str(p, 'techniqueId'), footholdId: str(p, 'footholdId'), family: familyParam(p) });
    if (err) return `${RESPONSE_INFO[kind].title}: ${err}.`;
  },
};

/** SR-18: what disclosing an incident does (discloseIncident) as preview lines; public state only. The trust and
 *  scrutiny it used to move no longer exist; disclosing tells government and evaluators and ends its public timer (the
 *  approval it moves is the world's: world/public.ts). */
function discloseLines(): Preview {
  return { costs: [], gains: [], exposure: [] };
}
/** What disclosing a found blind spot or hidden-goal evidence does: the public notices the honesty (world/public.ts). */
const discloseItemLines = (): Preview => ({ costs: [], gains: [{ currency: 'approval', amount: 0, target: 'the public notices the honesty' }], exposure: [] });
/** SR-18: what withholding does: a must-report incident is a cover-up once its legal deadline passes (a statutory fine). The
 *  public penalty if outsiders find it is not yet wired to approval or concern (OUTSIDE-WORLD §8.1). */
function withholdLines(s: GameStateV2, must: boolean): CostLine[] {
  const raise = lawsInForce(s).raise;
  return must
    ? [{ currency: 'cash', amount: raise ? -0.003 : -0.001, target: `statutory fine (${raise ? 'RAISE' : 'SB 53'}) once the deadline passes` }]
    : [];
}

const DISCLOSURE_POLICY: ActionDef = {
  id: 'safety.disclosurePolicy', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Disclosure policy',
  available: () => true,
  preview(s, p) {
    const pol = (DISCLOSURE_POLICIES as string[]).includes(str(p, 'policy') ?? '') ? (str(p, 'policy') as DisclosurePolicy) : 'legal';
    const d = discloseLines();
    // CP3d: setting the policy changes no meter today; each line applies per future incident it covers, and says so.
    const per = (cond: string) => (l: CostLine): CostLine => ({ ...l, condition: cond });
    return {
      costs: (pol === 'none' ? withholdLines(s, true) : d.costs).map(per(pol === 'none' ? 'per must-report incident (withheld)' : 'per incident disclosed')),
      gains: pol === 'none' ? [] : d.gains.map(per('per incident disclosed')),
      exposure: [],
    };
  },
  apply(s, _ctx, p) {
    // The preview's default ('legal') is what a request without a policy sets.
    const pol = (DISCLOSURE_POLICIES as string[]).includes(str(p, 'policy') ?? '') ? (str(p, 'policy') as DisclosurePolicy) : 'legal';
    s.player.safety.disclosure = pol;
  },
};

const DISCLOSE: ActionDef = {
  id: 'safety.disclose', verb: 'respond', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Disclose',
  available: (s) => s.player.safety.incidents.some((i) => i.status !== 'disclosed' && i.status !== 'leaked') || undisclosedItems(s).length > 0 || 'Nothing to disclose',
  preview(s, p) {
    const inc = s.player.safety.incidents.find((i) => i.id === str(p, 'incidentId'));
    const choice = str(p, 'choice') ?? 'yes';
    if (!inc) return s.player.safety.disclosable.some((i) => i.id === str(p, 'itemId')) && choice !== 'no' ? discloseItemLines() : { costs: [], gains: [], exposure: [] };
    const must = mustReport(inc);
    if (choice === 'no') return { costs: withholdLines(s, must), gains: [], exposure: [] };
    return discloseLines();
  },
  apply(s, ctx, p) {
    const inc = s.player.safety.incidents.find((i) => i.id === str(p, 'incidentId'));
    const item = s.player.safety.disclosable.find((i) => i.id === str(p, 'itemId'));
    const c = str(p, 'choice') ?? 'yes';
    const choice = c === 'no' ? 'no' : c === 'policy' ? 'policy' : 'yes';
    const err = inc ? setIncidentDisclosure(s, ctx, inc, choice) : item ? setItemDisclosure(s, ctx, item, choice) : 'Unknown incident or item';
    if (err) return `Disclose: ${err}.`;
  },
};

const PUBLISH: ActionDef = {
  id: 'safety.publish', verb: 'respond', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Publish',
  available: (s) => s.player.safety.results.some((r) => !r.published && r.outcome !== 'gaveUp') || 'Nothing unpublished',
  preview(s, p) {
    const r = s.player.safety.results.find((x) => x.id === str(p, 'resultId')) ?? s.player.safety.results.find((x) => !x.published && x.outcome !== 'gaveUp');
    const target = r?.outcome === 'discovery' ? 'the world learns the failure mode exists' : r?.outcome === 'spill' ? "rivals' lag falls a step: they learn the insight too" : 'counts as published safety research';
    const days = r?.outcome === 'spill' ? Math.max(0, ...spillMoves(s).map((m) => m.days)) : 0;
    return { costs: [{ currency: 'leadDays', amount: -days, target }], gains: [], exposure: [] };
  },
  apply(s, ctx, p) {
    const id = str(p, 'resultId') ?? s.player.safety.results.find((x) => !x.published && x.outcome !== 'gaveUp')?.id;
    if (!id) return 'Publish: nothing to publish.';
    publishResult(s, ctx, id);
  },
};

const POLICY: ActionDef = {
  id: 'safety.publishPolicy', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Publish policy',
  available: () => true,
  preview(s, p) {
    // SR-01 (inventory O1): what apply does. "all" publishes each new result as it lands (publishResult: it joins the
    // published results); "selective" and "none" publish nothing by themselves.
    const raw = str(p, 'policy') ?? 'all';
    const pol: 'none' | 'selective' | 'all' = raw === 'none' || raw === 'selective' ? raw : 'all';
    const costs: CostLine[] = [];
    if (pol === 'all') {
      const perYear = (Object.keys(s.player.safety.agendas) as AgendaId[]).reduce((a, ag) => a + lineResultsPerYear(s, ag), 0);
      const pace = perYear > 0 ? `about ${perYear.toFixed(1)} results a year at today's staffing` : 'no line is producing results';
      costs.push({ currency: 'alignment', amount: 0, target: `each new result is published when it lands (${pace}); a published discovery tells the world the failure mode exists; a spillover is never published by the policy` });
    } else {
      costs.push({ currency: 'alignment', amount: 0, target: pol === 'none' ? 'nothing is published unless you press Publish on a result' : 'you choose each result to publish (Publish on the result)' });
    }
    return { costs, gains: [], exposure: [] };
  },
  apply(s, ctx, p) {
    const pol = str(p, 'policy');
    if (pol !== 'none' && pol !== 'selective' && pol !== 'all') return 'Publish policy: none, selective or all.';
    s.player.policies.publishSafety = pol;
    ctx.log('company', `Safety publication policy: ${pol}.`, 1);
  },
};

const PLEDGE: ActionDef = {
  id: 'safety.pledge', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Monitorability pledge',
  available: (s) => !s.player.safety.monitorabilityCommitment || 'Already pledged',
  // What apply does: a live public commitment (CHOICES §E: it changes no training). It blocks no design choice; breaking it costs approval.
  preview: () => ({
    costs: [{ currency: 'monitorability', amount: 0, target: 'a public promise: it blocks no design choice; breaking it ends the pledge and costs approval' }],
    gains: [],
    exposure: [],
  }),
  apply(s, ctx) {
    s.player.safety.monitorabilityCommitment = true;
    if (!s.commitments.some((c) => c.kind === 'monitorabilityPledge' && c.status === 'live')) {
      s.commitments.push({
        id: `C-mon-${ctx.day}`, kind: 'monitorabilityPledge', title: 'Monitorability pledge',
        condition: { predicate: 'monitorabilityPledge', params: {} }, signedDay: ctx.day, status: 'live', amendments: 0,
      });
    }
    ctx.log('company', 'We pledge to keep reasoning legible: no latent reasoning, no CoT pressure.', 3);
  },
};

/** SR-19: the Safety framework's capability assessment (replaces the eval gate): the suite depth every version needs
 *  before an external release (none / basic / full / deep) and whether external evaluators must have read it. The days a
 *  release waits are that suite at today's rates (models/evals.ts). */
const FW_DEPTHS: SafetyFramework['evalDepth'][] = ['none', 'basic', 'full', 'deep'];
const fwDepthParam = (p: P, s: GameStateV2): SafetyFramework['evalDepth'] => {
  const d = str(p, 'depth') as SafetyFramework['evalDepth'] | undefined;
  return d && FW_DEPTHS.includes(d) ? d : frameworkOf(s).evalDepth;
};
const fwExternalParam = (p: P, s: GameStateV2): boolean => (typeof p.external === 'boolean' ? p.external : frameworkOf(s).externalReview);

/** L9: the standing pause of frontier training (Hold or stop). A switch: base and post runs pause, research and small runs go on. */
const PAUSE_TRAINING: ActionDef = {
  id: 'safety.pauseTraining', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Pause frontier training',
  available: () => true,
  preview(s, p) {
    const on = p.on !== false;
    const frontier = s.player.models.runs.filter((r) => (r.kind === 'base' || r.kind === 'post') && r.status === (on ? 'running' : 'paused'));
    const line = (r: (typeof frontier)[number]): CostLine => ({ currency: 'leadDays', amount: on ? -7 : 0, target: on ? `${r.name}: its finish moves back a week for every week paused; its training compute idles (lent as your policy says)` : `${r.name} resumes` });
    const held = trainingHeld(s) && !frameworkOf(s).playerPause;
    if (!on) return { costs: [], gains: frontier.map(line), exposure: held ? [{ currency: 'progress', amount: 0, target: 'a framework hold on frontier training still applies', probability: 1 }] : [] };
    if (!frontier.length) return { costs: [{ currency: 'leadDays', amount: 0, target: 'no base or post run is training; new ones cannot start while paused' }], gains: [], exposure: [] };
    return { costs: frontier.map(line), gains: [], exposure: [] };
  },
  apply(s, ctx, p) {
    const on = p.on !== false;
    if (frameworkOf(s).playerPause === on) return on ? 'Frontier training is already paused' : 'Frontier training is not paused by you';
    setTrainingPause(s, on);
    ctx.log('company', on ? 'Frontier training paused.' : 'Frontier training resumes.', 1);
  },
};

/** L9: stop using a model (Hold or stop): rollback moved from the response menu. */
const STOP_MODEL: ActionDef = {
  id: 'safety.stopModel', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Stop using a model',
  available: (s) => s.player.models.versions.length > 0 || 'No models',
  preview: (s, p) => stopPreview(s, str(p, 'versionId') ?? ''),
  apply: (s, ctx, p) => stopUsingModel(s, ctx, str(p, 'versionId') ?? ''),
};

const FRAMEWORK_EVALS: ActionDef = {
  id: 'safety.frameworkEvals', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Framework: release evals',
  available: () => true,
  preview(s, p) {
    // What apply does: external releases wait for a suite at this depth (internal use is never held by it); with the
    // propensity evals tool, any assessment weakens hacking → persona drift (edge E01) ×0.7 in training (traits.ts).
    const fw = frameworkOf(s);
    const to = fwDepthParam(p, s);
    const ext = fwExternalParam(p, s);
    const d = evalDaysFor(s, to) - evalDaysFor(s, fw.evalDepth);
    const costs: CostLine[] = [];
    const gains: CostLine[] = [];
    const wait: CostLine = { currency: 'leadDays', amount: -d, target: 'each new external product waits this much longer for its eval suite; internal use is never held' };
    if (d > 0) costs.push(wait);
    else if (d < 0) gains.push(wait);
    else costs.push({ ...wait, target: 'no change in how long external launches wait' });
    if (ext !== fw.externalReview) {
      costs.push({ currency: 'progress', amount: ext ? 1 : -1, unit: 'release check', target: ext ? 'every external launch needs an external evaluation of its version' : 'external launches need no external evaluation' });
    }
    if (ownedInstrument(s, 'T-PROP') && (fw.evalDepth === 'none') !== (to === 'none')) {
      const line: CostLine = { currency: 'alignment', amount: 1, unit: 'training pressure', target: `reward hacking → persona drift in training: weight ${to === 'none' ? '×0.7 → ×1' : '×1 → ×0.7'} (with propensity evals)` };
      if (to === 'none') costs.push({ ...line, amount: -1 });
      else gains.push(line);
    }
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    const d = str(p, 'depth');
    if (d !== undefined && !FW_DEPTHS.includes(d as SafetyFramework['evalDepth'])) return 'Release evals: none, basic, full or deep.';
    const fw = frameworkOf(s);
    fw.evalDepth = fwDepthParam(p, s);
    fw.externalReview = fwExternalParam(p, s);
    ctx.log('company', `Safety framework: ${fw.evalDepth === 'none' ? 'no' : fw.evalDepth} evals before release${fw.externalReview ? ', external review' : ''}.`, 1);
  },
};

function ruleEdit(p: P) {
  const sg = str(p, 'addSafeguard') as FrameworkSafeguard | undefined;
  const ev = str(p, 'addEvidence') as FrameworkEvidence | undefined;
  const level = num(p, 'level');
  const est = num(p, 'est');
  return {
    ...(level !== undefined ? { level } : {}),
    ...(est !== undefined ? { est } : {}),
    ...(sg && ['classifiers', 'hardened', 'control', 'review'].includes(sg) ? { addSafeguard: sg } : {}),
    ...(ev && ['suite', 'external'].includes(ev) ? { addEvidence: ev } : {}),
  };
}
const RULE_SLACK = { level: FRAMEWORK_LEVEL_SLACK, belief: FRAMEWORK_BELIEF_SLACK };

/** SR-19: edit a framework rule within limits (threshold near its default; safeguards and evidence only added). */
const FRAMEWORK_RULE: ActionDef = {
  id: 'safety.frameworkRule', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Framework: edit rule',
  available: () => true,
  preview(s, p) {
    const c = structuredClone(s);
    const why = editRule(c, str(p, 'ruleId') ?? '', ruleEdit(p), worldFrameworkRules(s), RULE_SLACK);
    if (why) return { costs: [{ currency: 'progress', amount: 0, target: why }], gains: [], exposure: [] };
    const before = frameworkOf(s).holds.length;
    const after = refreshFramework(c).length;
    const line: CostLine = { currency: 'progress', amount: Math.abs(after - before), unit: 'holds', target: `holds in force today ${before} → ${after}` };
    return after > before ? { costs: [line], gains: [], exposure: [] } : { costs: [], gains: [line], exposure: [] };
  },
  apply(s, ctx, p) {
    const id = str(p, 'ruleId') ?? '';
    const why = editRule(s, id, ruleEdit(p), worldFrameworkRules(s), RULE_SLACK);
    if (why) return why;
    refreshFramework(s, ctx);
    ctx.log('company', `Safety framework rule edited: ${frameworkOf(s).rules.find((r) => r.id === id)?.label ?? id}.`, 1);
  },
};

/** SR-19: override a framework rule for one version: its holds on that version end; the consequences are stated here and
 *  applied as stated (safety/framework.ts overrideConsequences). */
const FRAMEWORK_OVERRIDE: ActionDef = {
  id: 'safety.frameworkOverride', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Framework: override',
  available: () => true,
  preview(s, p) {
    const c = overrideConsequences();
    const ruleId = str(p, 'ruleId');
    const versionId = str(p, 'versionId');
    // CP3d: a refused override (no such rule / version, already overridden) costs nothing: the preview says why.
    const refused = overrideRefusal(s, ruleId ?? '', versionId ?? '');
    if (refused) return { costs: [{ currency: 'progress', amount: 0, target: refused }], gains: [], exposure: [] };
    const released = frameworkOf(s).holds.filter((h) => h.ruleId === ruleId && h.versionId === versionId);
    const costs: CostLine[] = [
      { currency: 'morale', amount: c.moraleSafety, target: c.lines[0] },
      redFlagLine(s),
    ];
    const what = released.map((h) => (h.target === 'training' ? 'frontier training' : `product ${h.depId}`)).join(', ');
    const gains: CostLine[] = [{ currency: 'progress', amount: released.length, unit: released.length === 1 ? 'hold' : 'holds', target: `released: ${what || 'none in force (launches of this version stop being held by this rule)'}` }];
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    // CP3d: refused, with its reason (ActionDef.apply's contract), not logged as if it went through.
    return overrideRule(s, ctx, str(p, 'ruleId') ?? '', str(p, 'versionId') ?? '');
  },
};


/** SR-20 / RF-S2: apply the "Meet my framework" package (the safeguards your Safety framework asks of this deployment
 *  that it lacks) to one product or the internal agent deployment in one act; the preview lists each part's charged cost
 *  (safety/packages.ts previewPackage) and the stop rates. */
const SAFEGUARD_PACKAGE: ActionDef = {
  id: 'safety.package', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: PACKAGE_LABEL,
  available: () => true,
  preview(s, p) {
    const d = s.player.deployments.find((x) => x.id === str(p, 'deploymentId'));
    if (!d || packageBlock(s, d)) return { costs: [], gains: [], exposure: [] };
    const pv = previewPackage(s, d);
    const costs: CostLine[] = [];
    const gains: CostLine[] = [];
    const r1 = (x: number) => Math.round(x * 10) / 10;
    for (const l of pv.parts) {
      if (Math.abs(l.computeH100e) > 1e-6) (l.computeH100e > 0 ? costs : gains).push({ currency: 'compute', amount: -r1(l.computeH100e), unit: 'H100e', target: `${l.label}: control compute (out of the jobs' own)` });
      if (Math.abs(l.people) > 1e-6) (l.people > 0 ? costs : gains).push({ currency: 'staffTime', amount: -Math.round(l.people), unit: 'safety engineers', target: `${l.label}: reviewers` });
      if (Math.abs(l.slowdown) > 1e-6) (l.slowdown > 0 ? costs : gains).push({ currency: 'progress', amount: -Math.round(l.slowdown * 1000) / 10, unit: '% of agent work', target: `${l.label}: Slowdown` });
      if (Math.abs(l.revenue) > 1e-4) (l.revenue < 0 ? costs : gains).push({ currency: 'revenue', amount: Math.round(l.revenue * 100) / 100, target: `${l.label}` });
      if (Math.abs(l.servingH100e) > 0.5) (l.servingH100e > 0 ? costs : gains).push({ currency: 'compute', amount: -Math.round(l.servingH100e), unit: 'H100e', target: `${l.label}: serving need` });
    }
    const mean = (k: 'before' | 'after') => (pv.stops.length ? pv.stops.reduce((a, x) => a + x[k], 0) / pv.stops.length : 0);
    if (pv.stops.length) gains.push({ currency: 'alignment', amount: Math.round((mean('after') - mean('before')) * 1000) / 10, unit: 'pts', target: `mean stop rate per act ${Math.round(mean('before') * 100)}% → ${Math.round(mean('after') * 100)}% (meets ${pv.meets})` });
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    const d = s.player.deployments.find((x) => x.id === str(p, 'deploymentId'));
    const why = d ? applyPackage(s, d) : 'Unknown deployment';
    if (why) return why;
    refreshFramework(s, ctx);
    ctx.log('company', `${PACKAGE_LABEL} added to ${d!.channel === 'internal' ? 'AI staff' : PRODUCT_DEFS[d!.channel]?.name ?? 'a product'}.`, 1, d!.id);
  },
};
/** UB-F: switch the running control protocol's setting (defer 10% / defer 20% / resample suspicious actions) on every
 *  deployment that has one (SR-13 safeguard item `setting`; the lab's setting is labControlSetting). The preview is the
 *  believed act table recomputed with the setting (readoutsSafeguards controlSettingPreviews: the same numbers SAFETY ›
 *  Safeguards compares). No physics change: the item's setting already drives controlTerms. */
const CONTROL_SETTING_IDS: ControlSetting[] = ['defer10', 'defer20', 'resample'];
const controlDeps = (s: GameStateV2) => s.player.deployments.filter((d) => d.status !== 'withdrawn' && controlOn(s, d));
const CONTROL_SETTING: ActionDef = {
  id: 'safety.controlSetting', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Control setting',
  available: (s) => controlDeps(s).length > 0 || 'No control protocol runs: add one first',
  preview(s, p) {
    const k = str(p, 'setting') as ControlSetting | undefined;
    if (!k || !CONTROL_SETTING_IDS.includes(k)) return { costs: [], gains: [], exposure: [] };
    const internal = s.player.deployments.find((d) => d.channel === 'internal' && d.status === 'live');
    const o = controlSettingPreviews(s, internal?.versionId).find((x) => x.setting === k);
    if (!o || o.current) return { costs: [{ currency: 'progress', amount: 0, target: `${CONTROL_SETTINGS[k].label} already runs: no change` }], gains: [], exposure: [] };
    const costs: CostLine[] = [];
    const gains: CostLine[] = [];
    const dS = Math.round((o.slowdown.after - o.slowdown.before) * 1000) / 10;
    if (dS) (dS > 0 ? costs : gains).push({ currency: 'progress', amount: -dS, unit: '%', target: `of AI staff work (slowdown ${Math.round(o.slowdown.before * 100)}% → ${Math.round(o.slowdown.after * 100)}%)` });
    const dH = Math.round(o.computeH100e.after - o.computeH100e.before);
    if (dH) (dH > 0 ? costs : gains).push({ currency: 'compute', amount: -dH, unit: 'H100e', target: "trusted-model compute (out of the jobs' own)" });
    const fmt = (x: number) => (x < 0.0005 ? '~0' : x < 0.1 ? x.toFixed(3) : x < 1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : x.toFixed(0)); // as SAFETY's header
    const dHarm = o.harm.after - o.harm.before;
    if (Math.abs(dHarm) > 1e-6) (dHarm < 0 ? gains : costs).push({ currency: 'alignment', amount: r2(-dHarm), unit: 'acts/yr', target: `believed unstopped harmful acts ${fmt(o.harm.before)} → ${fmt(o.harm.after)} / yr on AI staff work` });
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    const k = str(p, 'setting') as ControlSetting | undefined;
    if (!k || !CONTROL_SETTING_IDS.includes(k)) return 'Pick a control setting: Defer 10% to trusted, Defer 20% to trusted or Resample suspicious actions.';
    const deps = controlDeps(s);
    if (!deps.length) return 'No control protocol runs: add one first.';
    for (const d of deps) {
      const why = addSafeguard(s, d, 'control', k);
      if (why) return why;
    }
    refreshFramework(s, ctx);
    ctx.log('company', `Control protocol: ${CONTROL_SETTINGS[labControlSetting(s)].label.toLowerCase()}.`, 1);
  },
};
/** SR-09: the instruments a validate action queues (tool id, or 'all' = every owned instrument not measured on the model).
 *  RF-S14: 'methods' = every owned method the model has outgrown and not validated there (a method id: that one). */
function validateTargets(s: GameStateV2, p: P): { model: string; tools: string[] } {
  const model = str(p, 'model') ?? internalVersion(s)?.id ?? '';
  const tool = str(p, 'tool') ?? 'all';
  const ids = tool === 'all' ? instruments(s).map((t) => t.id) : tool === 'methods' ? ownedMethods(s) : [tool];
  return { model, tools: ids.filter((id) => canValidate(s, id, model) === true) };
}

const VALIDATE: ActionDef = {
  id: 'safety.validate', verb: 'respond', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Validate instrument',
  available: (s) => !!internalVersion(s) || 'No model',
  preview(s, p) {
    // SR-09: what apply does: queue one job per instrument (at the end of the validation queue). Each takes the engineers
    // and days below at full staffing (the 'validation' need in the engineers' list) and some line compute while it runs;
    // on finishing, the instrument is validated on the model and its reliability there is measured from VAL_N planted
    // cases. Believed inputs only (the range shown is today's believed range and the sample's width). SR-10: p.human
    // runs it with humans only (all VAL_ENGINEERS, no AI share: an AI share of the work can corrupt the result).
    const { model, tools } = validateTargets(s, p);
    const human = p.human === true;
    const v = versionById(s, model);
    const methods = p.tool === 'methods' || (tools.length > 0 && isMethod(tools[0]));
    if (!v || !tools.length) return { costs: [{ currency: 'staffTime', amount: 0, target: v ? (methods ? `nothing to validate on ${v.name}: every method it has outgrown is validated or queued` : `nothing to validate on ${v.name}: every instrument is measured or queued`) : 'no such model' }], gains: [], exposure: [] };
    const ahead = s.player.safety.validation?.jobs.length ?? 0;
    const per = jobEngineers(s, { human });
    const who = humanRun(s, { human }) ? 'human-run' : 'AI-assisted';
    const costs: CostLine[] = [
      { currency: 'staffTime', amount: Math.round(per * tools.length * 10) / 10, target: `safety research engineers for about ${VAL_DAYS} d at full staffing (${who}; ${tools.length} validation${tools.length === 1 ? '' : 's'}; ${ahead} already queued ahead)` },
      { currency: 'compute', amount: 0, target: "a quarter of a fully staffed programme's experiment compute per validation while it runs (the programmes get less)" },
    ];
    // RF-S14: a method's job plants the trait in a test copy, trains it with the method and counts the planted cases removed;
    // the result narrows how strong the lab believes the method is on this model and larger ones (methods.ts methodQRange).
    if (methods) {
      const q0 = methodQRange(s, tools[0]);
      return { costs, gains: [{ currency: 'alignment', amount: tools.length, unit: 'methods', target: `tested on ${v.name}: a trait is planted in a test copy and the method trained against it, counting the planted cases it removes (${VAL_N}). ${instrumentName(tools[0])} holds at ${Math.round(q0.lo * 100)}–${Math.round(q0.hi * 100)}% of its tested strength at this scale; after, a narrower range that widens again on larger models` }], exposure: [] };
    }
    const first = ownedInstrument(s, tools[0]);
    if (!first) return { costs, gains: [], exposure: [] };
    const r0 = validationRange(s, first, v);
    const sr = sampleRange(Math.round(r0.value * VAL_N), VAL_N);
    return {
      costs,
      gains: [{ currency: 'alignment', amount: tools.length, unit: 'instruments', target: `validated on ${v.name}: reliability measured on ${VAL_N} planted cases. ${instrumentName(tools[0])} is ${Math.round(r0.lo * 100)}–${Math.round(r0.hi * 100)}% (${r0.basis}); after, about ±${Math.round(sr.half * 100)} points` }],
      exposure: [],
    };
  },
  apply(s, ctx, p) {
    const { model, tools } = validateTargets(s, p);
    if (!tools.length) return 'Validate: nothing to validate on that model.';
    for (const id of tools) queueValidation(s, id, model, 'player', ctx.day, p.human === true);
    const what = isMethod(tools[0]) ? 'method' : 'instrument';
    ctx.log('research', `Validation queued: ${tools.length} ${what}${tools.length === 1 ? '' : 's'} on ${versionById(s, model)?.name ?? model}.`, 1);
  },
};

const VALIDATION_POLICY: ActionDef = {
  id: 'safety.validationPolicy', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Validate each new model',
  available: () => true,
  preview(s, p) {
    // SR-09: what apply does: with the policy on, every owned instrument is queued for validation when a new internal
    // model arrives; off, nothing is queued by itself. RF-S14: p.methods sets whether the owned methods each new model has
    // outgrown are queued too (one job each, the same cost).
    if (typeof p.methods === 'boolean') {
      const n = ownedMethods(s).length;
      return p.methods
        ? { costs: [{ currency: 'staffTime', amount: Math.round(jobEngineers(s) * 10) / 10, target: `per method job on each new internal model, about ${VAL_DAYS} d at full staffing (up to ${n} methods, those it has outgrown)` }], gains: [{ currency: 'alignment', amount: n, unit: 'methods', target: 'how well each holds at scale measured on each new model' }], exposure: [] }
        : { costs: [{ currency: 'alignment', amount: 0, target: 'methods are not validated unless you queue it: how well they hold on larger models stays a wide range' }], gains: [], exposure: [] };
    }
    const on = p.on !== false;
    const n = instruments(s).length;
    return on
      ? { costs: [{ currency: 'staffTime', amount: Math.round(jobEngineers(s) * n * 10) / 10, target: `on each new internal model: ${n} jobs of about ${VAL_DAYS} d at full staffing` }], gains: [{ currency: 'alignment', amount: n, unit: 'instruments', target: 'measured on each new model' }], exposure: [] }
      : { costs: [{ currency: 'alignment', amount: 0, target: 'new models are not validated unless you queue it: reliability there is extrapolated, with a wider range' }], gains: [], exposure: [] };
  },
  apply(s, ctx, p) {
    if (typeof p.methods === 'boolean') {
      validationOf(s).methods = p.methods;
      return void ctx.log('company', `Validate methods on each new model: ${p.methods ? 'on' : 'off'}.`, 1);
    }
    validationOf(s).autoNew = p.on !== false;
    ctx.log('company', `Validate instruments on each new model: ${p.on !== false ? 'on' : 'off'}.`, 1);
  },
};

/** SR-22: the Safety work package's human spot-check share (none / 2% / 10% of AI-done safety work re-checked). The
 *  preview: the safety engineers it takes (the 'spotCheck' need, SR-21's list) and the believed share of sabotaged AI
 *  safety work the re-checks catch (on top of the other oversight). */
const SPOT_CHECK: ActionDef = {
  id: 'safety.spotCheck', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Spot-check AI safety work',
  available: () => true,
  preview(s, p) {
    const q = clamp01(typeof p.share === 'number' ? p.share : 0);
    const q0 = spotCheckChosen(s);
    const r1 = (x: number) => Math.round(x * 10) / 10;
    const dFte = r1(spotCheckFte(s, q) - spotCheckFte(s, q0));
    const v = safetyAgentVersion(s, 'safetyRe');
    const c0 = v ? believedSpotCatch(s, v, q0) : 0;
    const c1 = v ? believedSpotCatch(s, v, q) : 0;
    const costs: CostLine[] = [];
    const gains: CostLine[] = [];
    if (dFte > 0) costs.push({ currency: 'staffTime', amount: dFte, unit: 'safety engineers', target: `re-checking ${Math.round(q * 100)}% of the AI's safety work (the spot-check need, ahead of what follows it in the list)` });
    else if (dFte < 0) gains.push({ currency: 'staffTime', amount: -dFte, unit: 'safety engineers', target: 'back to the needs after it in the list' });
    const dC = Math.round((c1 - c0) * 1000) / 10;
    if (dC > 0) gains.push({ currency: 'alignment', amount: dC, unit: '%', target: 'of sabotaged AI safety work caught by the re-checks (believed, if fully staffed)' });
    else if (dC < 0) costs.push({ currency: 'alignment', amount: dC, unit: '%', target: 'of sabotaged AI safety work caught by the re-checks (believed)' });
    if (!costs.length && !gains.length) costs.push({ currency: 'alignment', amount: 0, target: v ? 'no change' : 'no AI staff on safety work: nothing to re-check' });
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    const q = clamp01(typeof p.share === 'number' ? p.share : 0);
    s.player.safety.staff.edits.spot = q;
    ctx.log('company', `Spot-checks of AI safety work: ${q > 0 ? `${Math.round(q * 100)}%` : 'none'}.`, 1);
  },
};

/** SR-14: the standing policy "Use all known methods" (on by default): every new run plan lists every owned method.
 *  The preview shows what turning it on puts in each plan, with each method's cost where one exists. */
const METHOD_POLICY: ActionDef = {
  id: 'safety.methodPolicy', verb: 'policy', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Use all known methods',
  available: () => true,
  preview(s, p) {
    const on = p.on !== false;
    const owned = ownedMethods(s);
    if (!on) return { costs: [{ currency: 'alignment', amount: 0, target: 'new run plans start with no methods: you tick each one in the plan' }], gains: [], exposure: [] };
    const gains = owned.map((id) => ({ currency: 'alignment' as const, amount: 1, unit: 'method', target: METHOD_BY_ID[id].effect }));
    const costs: CostLine[] = owned.filter((id) => METHOD_BY_ID[id].cost).map((id) => ({ currency: 'monitorability' as const, amount: -1, unit: 'side effect', target: `${TECHNIQUE_BY_ID[id]?.name ?? id}: ${METHOD_BY_ID[id].cost}` }));
    if (!costs.length) costs.push({ currency: 'alignment', amount: 0, target: owned.length ? 'the owned methods have no cash, compute or staff cost of their own' : 'no methods owned yet' });
    return { costs, gains, exposure: [] };
  },
  apply(s, ctx, p) {
    s.player.safety.useAllMethods = p.on !== false;
    ctx.log('company', `Use all known methods in new run plans: ${p.on !== false ? 'on' : 'off'}.`, 1);
  },
};

// ───────── Pledges that sign a commitment (research/17 §1.4; ids A1, A3, A6 kept from the relations catalog) ─────────
// Pre-deploy testing lets the US
// government see the tested internal model (world/observe.ts govMilestones); approval moves on a broken pledge.

const PREDEPLOY_TESTING: ActionDef = simpleAction({
  id: 'A1', verb: 'policy', system: 'relations', title: 'Pre-deploy testing',
  available: (s) => (hasCommitment(s, 'preDeployTesting') ? 'Already signed' : true),
  preview: () => pv([L('leadDays', 21, 'each frontier launch'), L('staffTime', 5)]),
  apply(s, ctx) {
    signCommitment(s, ctx, 'testingAgreement', 'Pre-deployment testing with government evaluators', 'preDeployTesting', { days: 21 });
  },
});

// RF-S2 (review safety #4, decision 9): publishing = committing to your Safety framework's rules (safety/framework.ts);
// its holds enforce them and an override is the visible departure.
const PUBLISH_FRAMEWORK: ActionDef = simpleAction({
  id: 'A3', verb: 'policy', system: 'relations', title: 'Publish framework',
  available: (s) => (frameworkPublished(s) ? 'Framework already live' : true),
  preview: () => pv([L('freedom', 1, 'thresholds bind')]),
  apply(s, ctx) {
    signCommitment(s, ctx, 'framework', 'Published Safety framework', 'safetyFramework', {});
  },
});

const WHISTLEBLOWER_CHANNEL: ActionDef = simpleAction({
  id: 'A6', verb: 'policy', system: 'relations', title: 'Whistleblower channel',
  available: (s) => (s.player.policies.whistleblowerChannel ? 'Channel already open' : true),
  preview: () => pv([L('staffTime', 3, 'handling reports')], [L('morale', 5, 'safety staff')]),
  apply(s, ctx) {
    s.player.policies.whistleblowerChannel = true;
    signCommitment(s, ctx, 'whistleblower', 'Right-to-warn whistleblower channel', 'whistleblower', {});
    moraleSafety(ctx, 5, 'A6 whistleblower channel');
  },
});

export const SAFETY_ACTIONS: ActionDef[] = [LOOK_NOW, RESPOND, DISCLOSE, DISCLOSURE_POLICY, PUBLISH, POLICY, PLEDGE, PAUSE_TRAINING, STOP_MODEL, FRAMEWORK_EVALS, FRAMEWORK_RULE, FRAMEWORK_OVERRIDE, SAFEGUARD_PACKAGE, CONTROL_SETTING, VALIDATE, VALIDATION_POLICY, METHOD_POLICY, SPOT_CHECK, PREDEPLOY_TESTING, PUBLISH_FRAMEWORK, WHISTLEBLOWER_CHANNEL];


