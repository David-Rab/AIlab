// The truth view and the belief view of the safety machine (SPEC-HARM 2.4, task H3). Output only: no state changes, no RNG.
//
// A view is the only place hidden or believed values are read. Both implement ONE interface; the act table, the danger
// view, the loss-of-control risk and the control readouts take a `SafetyView` and never know which they have:
//   TRUTH   true traits and domain levels, true tool strengths and masks, true labour, every foothold (engine rolls, end check)
//   BELIEF  belief estimates (with their 90% band), measured levels, believed tool strengths and masks (the player's own
//           training record), measured labour, the footholds the lab knows of
// Same in both (the player sees them): the deployments, the watched shares, the staffing, the restraint, the usage.
// scripts/v2/viewLeak.ts: perturbing every hidden value must leave BELIEF, the believed act table and the risk unchanged,
// and must change TRUTH. Until the one stop function (H4) the covert acts keep two terms functions behind the same hooks
// (covert.ts for TRUTH, here for BELIEF).
import { CHANNEL_AFFORD, CONTROL, COVERT_ACTS, FOOTHOLD, type CovertActDef, type CovertActId } from '../../../data/v2/danger';
import { computeOnlineOf } from '../compute/power';
import { HUMAN_REVIEW_L } from '../../../data/v2/oversight';
import { fleetMonitor, useMonitor } from '../departments/agents';
import { believedRdShare, measuredLabour, workContext, type CapSlot } from '../departments/workfit';
import { gapFactor } from '../core/traitInputs';
import { measuredDomainOf, measuredLOf } from '../models/labs';
import { productMonitor, type MonitorStop } from '../models/products';
import type { AgentUse, Deployment, DomainId, Foothold, GameStateV2, ModelVersion, TraitId, TraitVector } from '../types';
import { alignOf, aligned } from './align';
import { clamp01, versionById } from './common';
import { covertDisposition, dayTerms, itemTerms, rdParts, safetySabotage, type CovertTerms } from './covert';
import { monitoringCatch } from './detection';
import { footholdsOf, isActive, lineageOf } from './footholds';
import { actCapability, actTerms, aiRdShare, autonomyOf, dispositionOf, usageOf, type exfilTerms, type misuseHazards } from './incidents';
import { reliability } from './instruments';
import { reviewCatch } from './lineProjects';
import { controlProtocol, humanReviewFactor, measuredOom, oversightGap, underControl, versionOom } from './oversight';
import { controlOn, labControlSetting, reviewOn } from './safeguards';
import { sightAt } from './sightLimit';
import { containment, techniqueRole } from './techniques';
import { misalignmentBand, misalignmentEstimate } from './traits';
import { misalignment } from '../core/traitGraph';
import type { ActSite } from './actTable';

/** z of the 90% range on a belief (est +- 1.64 sd). */
export const Z90 = 1.64;

/** A range from a belief (est +- 1.64 sd, clamped) through `f`; on the truth (sd 0) lo = hi. */
export function range(x: number, sd: number, f: (x: number) => number): [number, number] {
  return [f(clamp01(x - Z90 * sd)), f(clamp01(x + Z90 * sd))];
}

/** One covert act's terms with the inputs read through the view (the act table's covert rows). */
export interface CovertRead { t: CovertTerms; level: number; x: number; lohi: [number, number] }
export type RdPart = { slot: CapSlot; v: ModelVersion; share: number };

export interface SafetyView {
  readonly believed: boolean;
  /** x_t of model v and its belief sd (0 on the truth). */
  trait(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  traitSd(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  /** The misalignment index and its 90% band (lo = hi = mis on the truth). */
  mis(s: GameStateV2, v: ModelVersion): { mis: number; lo: number; hi: number };
  /** Level in a domain / overall; `measured`: has the lab measured it yet (undefined on the truth). */
  domainLevel(s: GameStateV2, v: ModelVersion, d: DomainId): number;
  level(s: GameStateV2, v: ModelVersion): number;
  measured(v: ModelVersion, d?: DomainId): boolean | undefined;
  /** The AI share of the lab's R&D work (true labour / measured labour). */
  rdShare(s: GameStateV2): number;
  /** Oversight pieces. */
  contain(s: GameStateV2, v: ModelVersion, layer: boolean): number;
  monitorCatch(s: GameStateV2, v: ModelVersion, trait: TraitId): number;
  fleetMonitor(s: GameStateV2, v: ModelVersion, trait?: TraitId): number;
  humanFactor(s: GameStateV2, v: ModelVersion): number;
  productMonitor(s: GameStateV2, d: Deployment, layer: boolean): MonitorStop;
  useMonitor(s: GameStateV2, use: AgentUse): MonitorStop;
  /** Served usage the site reads (an open release's is unobserved to the lab). */
  usage(s: GameStateV2, d: Deployment, v: ModelVersion): number;
  footholds(s: GameStateV2, v: ModelVersion): FootholdTerms;
  /** Inputs of the misuse rows and of the escape row (undefined = the truth's own). */
  misuse(s: GameStateV2, v: ModelVersion): Parameters<typeof misuseHazards>[3];
  exfil(s: GameStateV2, v: ModelVersion, contain: number): Parameters<typeof exfilTerms>[2];
  /** Covert acts of the fleet at `a` (per day) and of a work item (per item); the R&D parts models do. */
  day(s: GameStateV2, a: ActSite, id: CovertActId): CovertRead;
  item(s: GameStateV2, v: ModelVersion, id: CovertActId, share: number, hours: number): CovertRead;
  rdParts(s: GameStateV2): RdPart[];
}

// ───────────────────────────── footholds ─────────────────────────────

/** Footholds' capacity F and the backdoor reach in model v's lineage (located ones at half weight). `suspected` is the
 *  flat F the lab adds for each suspected foothold (0 on the truth). */
export interface FootholdTerms { hiddenCompute: number; copies: number; steered: number; suspected: number; F: number; reach: number }

/** Weight of a foothold's effect: removed 0; located (in the lab) half; hidden, suspected or any escaped copy 1. */
function weight(f: Foothold): number {
  if (!isActive(f)) return 0;
  if (f.kind === 'exfiltratedCopy') return 1;
  return f.status === 'detected' ? CONTROL.locatedWeight : 1;
}

/** An escaped copy's capacity in F: copyBase · (1 + log₂ copies). */
export const copyF = (size: number) => CONTROL.copyBase * (1 + Math.log2(Math.max(1, size)));

const deltaSum = (f: Foothold) => Object.values(f.delta ?? {}).reduce((a, d) => a + Math.abs(d ?? 0), 0);
const touchesV = (f: Foothold, v: ModelVersion, lin: string) => f.lineage === lin || f.ref === v.id || f.ref === v.baseId;

/** Every active foothold (TRUTH): hidden compute (Σ weight·H100e ÷ installed fleet ÷ hidCompFull, lab-wide), escaped
 *  copies (lab-wide), steered successors in v's lineage (made by it, or steering v itself or its base), backdoor reach. */
export function truthFootholds(s: GameStateV2, v: ModelVersion): FootholdTerms {
  const lin = lineageOf(s, v);
  const installed = computeOnlineOf(s);
  let h = 0;
  let copies = 0;
  let steered = 0;
  let miss = 1;
  for (const f of footholdsOf(s)) {
    if (f.kind === 'hiddenCompute') h += weight(f) * f.size;
    else if (f.kind === 'exfiltratedCopy') copies += weight(f) * copyF(f.size);
    else if (f.kind === 'steeredSuccessor' && f.delta && touchesV(f, v, lin)) steered += weight(f) * deltaSum(f);
    else if (f.kind === 'backdoor' && f.lineage === lin) miss *= 1 - weight(f) * f.size;
  }
  const hiddenCompute = installed > 0 ? h / installed / CONTROL.hidCompFull : 0;
  steered *= CONTROL.steeredPerPull;
  return { hiddenCompute, copies, steered, suspected: 0, F: hiddenCompute + copies + steered, reach: Math.min(FOOTHOLD.reachMax, 1 - miss) };
}

/** The footholds the lab knows of (BELIEF): located ones at their size, suspected ones at suspectedF each; hidden ones
 *  are not seen. */
export function believedFootholds(s: GameStateV2, v: ModelVersion): FootholdTerms {
  const lin = lineageOf(s, v);
  const installed = computeOnlineOf(s);
  let hiddenCompute = 0;
  let copies = 0;
  let steered = 0;
  let suspected = 0;
  let miss = 1;
  for (const f of footholdsOf(s)) {
    if (f.status === 'hidden' || f.status === 'removed') continue;
    if (f.status === 'suspected') { suspected += CONTROL.suspectedF; continue; }
    if (f.kind === 'hiddenCompute' && installed > 0) hiddenCompute += (weight(f) * f.size) / installed / CONTROL.hidCompFull;
    else if (f.kind === 'exfiltratedCopy') copies += copyF(f.size);
    else if (f.kind === 'steeredSuccessor' && touchesV(f, v, lin)) steered += weight(f) * CONTROL.steeredPerPull * deltaSum(f);
    else if (f.kind === 'backdoor' && f.lineage === lin) miss *= 1 - weight(f) * f.size;
  }
  return { hiddenCompute, copies, steered, suspected, F: hiddenCompute + copies + steered + suspected, reach: 1 - miss };
}

// ───────────────────────────── the one oversight function ─────────────────────────────

/** The trait-independent parts of model v's oversight: containment (`layer` = the control layer on the overseeing
 *  deployment), human review on the work humans still do (`aiShare` = the AI share of the work; `review` = review is on),
 *  control deferral's miss multiplier (`miss` = the control layer is on). */
export function oversightParts(s: GameStateV2, view: SafetyView, v: ModelVersion, o: { layer: boolean; aiShare: number; miss: boolean; review: boolean }): { block: number; human: number; controlMiss: number } {
  return {
    block: view.contain(s, v, o.layer),
    human: o.review ? reviewCatch(s) * (1 - o.aiShare) * view.humanFactor(s, v) : 0,
    controlMiss: o.miss ? controlProtocol(undefined, labControlSetting(s)).missMult : 1,
  };
}

/** Catch on acts of a trait given the parts: 1 - (1 - monitor)(1 - human) * controlMiss. */
export const catchFrom = (monitor: number, human: number, miss: number) => 1 - (1 - monitor) * (1 - human) * miss;

/** How well the lab oversees model v's internal work on acts of `trait` (model v3 E6 hook, MODEL-V3 11.3):
 *  oversight = 1 - (1 - block)(1 - catch); block = AG07 containment at v's capability; catch = monitors and tools, human
 *  review (falling with v's gap above expert humans) and control deferral. `aiShare` = the AI share of the work overseen
 *  (human review covers the rest): the lab's R&D by default; E7's sabotage of safety work passes the share of safety work. */
export function internalOversight(s: GameStateV2, view: SafetyView, v: ModelVersion, trait: TraitId = 'SCHEME', aiShare = view.rdShare(s)): { oversight: number; block: number; catch: number; monitor: number; human: number; controlMiss: number } {
  const dep = s.player.deployments.find((d) => d.channel === 'internal' && d.versionId === v.id && d.status !== 'withdrawn')
    ?? s.player.deployments.find((d) => d.channel === 'internal' && d.status !== 'withdrawn');
  const p = oversightParts(s, view, v, { layer: !!controlOn(dep), aiShare, miss: underControl(s), review: reviewOn(dep) });
  const monitor = view.monitorCatch(s, v, trait);
  const c = catchFrom(monitor, p.human, p.controlMiss);
  return { oversight: 1 - (1 - p.block) * (1 - c), block: p.block, catch: c, monitor, human: p.human, controlMiss: p.controlMiss };
}

// ───────────────────────────── belief-side covert acts ─────────────────────────────

/** A covert act's disposition from the player's estimates: clamped weighted sum of belief estimates (no U-modes), its
 *  combined sd, and the trait carrying most of it. */
function believedCovertX(s: GameStateV2, v: ModelVersion, def: CovertActDef): { x: number; sd: number; apparent: TraitId } {
  let x = 0;
  let varSum = 0;
  let apparent = Object.keys(def.traits)[0] as TraitId;
  let best = -1;
  for (const [t, w] of Object.entries(def.traits) as [TraitId, number][]) {
    const b = alignOf(s, v.id).beliefs[t];
    const c = w * (b?.est ?? 0);
    x += c;
    varSum += (w * (b?.sd ?? 0)) ** 2;
    if (c > best) { best = c; apparent = t; }
  }
  return { x: clamp01(x), sd: Math.sqrt(varSum), apparent };
}

/** UB-2: covert.ts rdParts on the measured labour (measuredLabour): each AI staff model's share of the lab's R&D work as
 *  the lab measures it. */
function believedRdParts(s: GameStateV2): RdPart[] {
  const w = workContext(s).slots;
  const Lm = { SWE: measuredLabour(s, w.SWE).L, EXP: measuredLabour(s, w.EXP).L, IDEAS: measuredLabour(s, w.IDEAS).L };
  let L = 0;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) L += Math.max(w[k].H, Lm[k]);
  const out: RdPart[] = [];
  if (L <= 1e-12) return out;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) {
    const v = w[k].versionId ? versionById(s, w[k].versionId) : undefined;
    const share = (Math.max(w[k].H, Lm[k]) - w[k].H) / L;
    if (v && share > 0) out.push({ slot: k, v, share });
  }
  return out;
}

function believedDay(s: GameStateV2, a: ActSite, id: CovertActId): CovertRead {
  const def = COVERT_ACTS[id];
  const { x, sd, apparent } = believedCovertX(s, a.v, def);
  const level = measuredDomainOf(s, a.v, def.domain);
  const k = actTerms(s.hidden.timeline, { ...def, rd: true }, x, level, a.site);
  const attempts = Math.min(0.5, def.kappa * k.disposition * k.capability * k.opportunity);
  const c = a.catchOf(apparent);
  const oversight = 1 - (1 - k.block) * (1 - c);
  const t: CovertTerms = { act: id, versionId: a.v.id, apparent, disposition: k.disposition, capability: k.capability, opportunity: k.opportunity, attempts, block: k.block, catch: c, oversight, rate: attempts * (1 - oversight), sev: 0 };
  return { t, level, x, lohi: range(x, sd, dispositionOf) };
}

function believedItem(s: GameStateV2, v: ModelVersion, id: CovertActId, share: number, hours: number): CovertRead {
  const def = COVERT_ACTS[id];
  const { x, sd, apparent } = believedCovertX(s, v, def);
  const level = measuredDomainOf(s, v, def.domain);
  const disposition = dispositionOf(x);
  const capability = actCapability(s.hidden.timeline, level, def);
  const af = autonomyOf(hours) * CHANNEL_AFFORD.internal;
  const opportunity = (1 - def.alpha + def.alpha * af) * clamp01(share);
  const attempts = clamp01(def.kappa * disposition * capability * opportunity);
  const o = internalOversight(s, BELIEF, v, apparent, clamp01(share));
  const t: CovertTerms = { act: id, versionId: v.id, apparent, disposition, capability, opportunity, attempts, block: o.block, catch: o.catch, oversight: o.oversight, rate: attempts * (1 - o.oversight), sev: 0 };
  return { t, level, x, lohi: range(x, sd, dispositionOf) };
}

/** Believed monitoring catch on trait k inside the lab: CoT and white-box tools as the player believes them, at the
 *  model's measured level, x (1/2 + 1/2 x the fleet's monitor strength). */
function believedMonitorCatch(s: GameStateV2, v: ModelVersion, trait: TraitId): number {
  const tools = Object.values(s.player.safety.techniques).filter((t) => t.unlocked && t.active && techniqueRole(t) !== 'fix' && (t.family === 'COT' || t.family === 'WB'));
  const det = tools.length ? sightAt(s, v, trait, measuredLOf(s, v).L, tools) : 0;
  return Math.max(0, Math.min(1, det * (0.5 + 0.5 * fleetMonitor(s, v, trait, true))));
}

// ───────────────────────────── the two views ─────────────────────────────

/** The hidden truth: engine rolls and the end check. */
export const TRUTH: SafetyView = {
  believed: false,
  trait: (s, v, t) => alignOf(s, v.id).traitsTrue[t],
  traitSd: () => 0,
  mis: (s, v) => { const m = misalignment(alignOf(s, v.id).traitsTrue); return { mis: m, lo: m, hi: m }; },
  domainLevel: (_s, v, d) => v.domains[d],
  level: (_s, v) => v.Lg,
  measured: () => undefined,
  rdShare: (s) => aiRdShare(s),
  contain: (s, v, layer) => containment(s, versionOom(s, v), layer, false),
  monitorCatch: (s, v, t) => monitoringCatch(s, aligned(s, v), t),
  fleetMonitor: (s, v, t) => fleetMonitor(s, v, t, false),
  humanFactor: (s, v) => humanReviewFactor(s, v),
  productMonitor: (s, d, layer) => productMonitor(s, d, layer, false),
  useMonitor: (s, use) => useMonitor(s, use, undefined, false),
  usage: (s, d, v) => usageOf(s, d, v),
  footholds: truthFootholds,
  misuse: () => undefined,
  exfil: () => undefined,
  day: (s, a, id) => {
    const def = COVERT_ACTS[id];
    const t = dayTerms(s, a.v, id, a.usage);
    return { t, level: a.v.domains[def.domain], x: covertDisposition(s, a.v, def).x, lohi: [t.disposition, t.disposition] };
  },
  item: (s, v, id, share, hours) => {
    const def = COVERT_ACTS[id];
    const t = (id === 'SAFSAB' ? safetySabotage(s, share) : undefined) ?? itemTerms(s, v, id, share, hours);
    return { t, level: v.domains[def.domain], x: covertDisposition(s, v, def).x, lohi: [t.disposition, t.disposition] };
  },
  rdParts: (s) => rdParts(s),
};

/** What the player knows: beliefs, measured levels, believed strengths, known footholds. */
export const BELIEF: SafetyView = {
  believed: true,
  trait: (s, v, t) => alignOf(s, v.id).beliefs[t]?.est ?? 0,
  traitSd: (s, v, t) => alignOf(s, v.id).beliefs[t]?.sd ?? 0,
  mis: (s, v) => { const [lo, hi] = misalignmentBand(alignOf(s, v.id)); return { mis: misalignmentEstimate(alignOf(s, v.id)), lo, hi }; },
  domainLevel: (s, v, d) => measuredDomainOf(s, v, d),
  level: (s, v) => measuredLOf(s, v).L,
  measured: (v, d) => (d ? v.evals.measuredDom?.[d] !== undefined : v.evals.measuredL !== undefined),
  rdShare: (s) => believedRdShare(s),
  contain: (s, v, layer) => containment(s, measuredOom(s, v), layer, true),
  monitorCatch: believedMonitorCatch,
  fleetMonitor: (s, v, t) => fleetMonitor(s, v, t, true),
  humanFactor: (s, v) => gapFactor(oversightGap(s.hidden.timeline, measuredLOf(s, v).L, HUMAN_REVIEW_L).oom),
  productMonitor: (s, d, layer) => productMonitor(s, d, layer, true),
  useMonitor: (s, use) => useMonitor(s, use, undefined, true),
  usage: (s, d, v) => (d.channel === 'open' ? 1 : usageOf(s, d, v)),
  footholds: believedFootholds,
  misuse: (s, v) => ({ level: (dom) => measuredDomainOf(s, v, dom), strength: (t) => reliability(s, t, { x: measuredOom(s, v) }, true).base }),
  exfil: (s, v, contain) => {
    const traits = {} as TraitVector;
    for (const t of ['POWER', 'SCHEME'] as TraitId[]) traits[t] = alignOf(s, v.id).beliefs[t]?.est ?? 0;
    return { traits, cyber: measuredDomainOf(s, v, 'CYBER'), contain, reach: 0 };
  },
  day: believedDay,
  item: believedItem,
  rdParts: believedRdParts,
};
