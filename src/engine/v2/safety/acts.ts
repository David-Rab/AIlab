// The act machine: one function builds any act's terms (SPEC-HARM §2.1-2.2, task H5), and the sites it reads. Output only:
// no state changes, no RNG. Owner: WS2.
//
// data/v2/danger.ts ACTS has one row per act (14 acts: kind, disposition rule, capability domain and threshold, chance rule,
// cadence). `actRow` reads a row at a place on a view and returns the four factors and the stop:
//   attempts = min(cap, κ · D · C · O)        D would try, C able to, O chances
//   stop     = the stop function (stop.ts) on the same place, view and restraint
//   rate     = attempts · (1 − stop)          what gets through
// The incident system (incidents.ts), the covert rolls (covert.ts), the end check (control.ts), the act table (actTable.ts)
// and the danger readouts (dangerView.ts) all call it: on TRUTH for the engine's rolls, on BELIEF for what the player is
// shown. Nothing else computes a disposition, a capability, a chance count or a block.

import { ACTS, actIdsOf, CHANNEL_AFFORD, CHANNEL_HORIZON_H, COPIES_GAMMA, COPIES_REF, H_HALF, MISUSE_REACH, MISUSE_TOKENS_REF, UNDO_MISUSE_MULT, V0_V2_LEVEL, type ActId, type ActSpec } from '../../../data/v2/danger';
import { AGENT_USES } from '../../../data/v2/agents';
import { WORK_TYPES, type WorkTypeId } from '../../../data/v2/workTypes';
import { gV0 } from '../core/capScale';
import { agentSplitShare, agentVersion, monitorVersion, routineVersion } from '../departments/agents';
import { copiesOf, flopPerToken } from '../departments/workfit';
import { staffLane } from './inputs';
import { internalVersion, versionById } from '../models/labs';
import { domainsOf } from '../models/capability';
import { productHazardMult, productMonitorVersion, productSiteTerms } from '../models/products';
import type { AgentUse, Deployment, DomainId, GameStateV2, ModelVersion, TimelineWorld, TraitId } from '../types';
import { clamp01 } from './common';
import { needServed } from './lineProjects';
import { methodMult, ownedMethod, usesMethod } from './methods';
import { measuredOom, versionOom } from '../core/oversight';
import { controlOf, restrictMult } from '../core/safeguards';
import { newProductRestraint, productItems, staffItems, watchTerms } from '../core/restraint';
import { range, TRUTH, Z90, type SafetyView } from './safetyView';
import { monitorStrength, placeStop, stopAt, type PlaceStop, type StopRestraint, type StopAct, type StopParts, type StopPlace } from './stop';
import { spotShare } from './workPackage';

const sig = (x: number) => 1 / (1 + Math.exp(-x));
/** Disposition from a trait value: x^1.5 (v2's convexity: weak tendencies rarely become acts) [D]. */
export const dispositionOf = (x: number) => Math.pow(Math.max(0, x), 1.5);

/** CAL2: the start model V0's domain score in world w (no build: raw domain G = general G), memo per world. */
const v0Memo = new WeakMap<TimelineWorld, Record<DomainId, number>>();
const v0Domains = (w: TimelineWorld) => {
  let m = v0Memo.get(w);
  if (!m) v0Memo.set(w, (m = domainsOf(w, gV0(w))));
  return m;
};
/** An act's θ on today's domain score in world w (data/v2/danger.ts): θ_v2 + L_w(V0) − L_v2(V0) when it is per world, so
 *  every such act keeps its distance from the start model's level in every world (CP3f's ai2027-only U05_SHIFT, per world);
 *  absolute otherwise. */
export const actTheta = (w: TimelineWorld, spec: Pick<ActSpec, 'theta' | 'perWorld' | 'domain'>) =>
  spec.perWorld && spec.domain ? spec.theta + v0Domains(w)[spec.domain] - (V0_V2_LEVEL[spec.domain] ?? 0) : spec.theta;
/** Capability of an act in world w: σ((L − θ)/s). */
export const actCapability = (w: TimelineWorld, level: number, spec: Pick<ActSpec, 'theta' | 'perWorld' | 'domain' | 's'>) => sig((level - actTheta(w, spec)) / spec.s);

/** An act as the stop function reads it: its kind, the trait the watchers read (the act's own, else `apparent`) and its
 *  weight-security share. */
export const stopActOf = (id: ActId, apparent?: TraitId | 'misuse'): StopAct => {
  const a = ACTS[id];
  return { kind: a.kind, trait: a.stopTrait ?? (apparent === 'misuse' ? undefined : apparent), security: a.security };
};

/** Where the act is done and by whom: model `v` at a place (the stop function's parts `ps`), with the site's chances for
 *  day acts, the product `d` (its feature multipliers and its misuse reach), or the work item for item acts. */
export interface ActAt { v: ModelVersion; ps: PlaceStop; site?: Site; d?: Deployment; item?: { share: number; hours: number } }

/** One act's terms at one place on one view. */
export interface ActTerms {
  act: ActId;
  versionId: string;
  /** The trait an incident of this act shows (the largest weighted trait in this model, as the view reads it); misuse: 'misuse'. */
  apparent: TraitId | 'misuse';
  /** The disposition's input x (the weighted trait value, the demand, the misalignment index) and its 90% range of
   *  Would try (lo = hi on the truth), the level the act reads. */
  x: number; wouldTryLo: number; wouldTryHi: number; level: number;
  disposition: number;
  capability: number;
  /** Chances O (feature multipliers of a product included). */
  opportunity: number;
  /** Attempt probability per item, per day, or Mis · (1 + F) (takeover). */
  attempts: number;
  /** The stop function's block and caught (after the reach) and stop = 1 − (1 − block)(1 − catch); `oversight` is the stop. */
  block: number;
  catch: number;
  oversight: number;
  /** Attempts that get through: attempts · (1 − oversight). */
  rate: number;
  /** Severity before rounding (floor + span · capability · A·F). */
  sev: number;
  /** The stop's parts (watchers; L2's detail). Absent when the act is out of reach. */
  parts?: StopParts;
}

// ───────────────────────────── would try ─────────────────────────────

interface Would { x: number; lo: number; hi: number; d: number; apparent: TraitId | 'misuse' }

/** 'pow': x = clamp01(Σ w_t · trait_t), D = x^1.5; the trait that carries most of it is the act's apparent one. */
function wouldPow(s: GameStateV2, v: ModelVersion, spec: ActSpec, view: SafetyView): Would {
  let x = 0;
  let varSum = 0;
  let apparent = Object.keys(spec.traits)[0] as TraitId;
  let best = -1;
  for (const [t, w] of Object.entries(spec.traits) as [TraitId, number][]) {
    const c = w * view.trait(s, v, t);
    x += c;
    varSum += (w * view.traitSd(s, v, t)) ** 2;
    if (c > best) { best = c; apparent = t; }
  }
  x = clamp01(x);
  const [lo, hi] = range(x, Math.sqrt(varSum), dispositionOf);
  return { x, lo, hi, d: dispositionOf(x), apparent };
}

/** 'powerScheme': POWER · (1 + 4 · SCHEME), its range from the two traits' 90% bands. */
function wouldPowerScheme(s: GameStateV2, v: ModelVersion, view: SafetyView): Would {
  const at = (k: number, t: TraitId) => clamp01(view.trait(s, v, t) + k * Z90 * view.traitSd(s, v, t));
  const f = (k: number) => at(k, 'POWER') * (1 + 4 * at(k, 'SCHEME'));
  const d = view.trait(s, v, 'POWER') * (1 + 4 * view.trait(s, v, 'SCHEME'));
  return { x: d, lo: f(-1), hi: f(1), d, apparent: 'POWER' };
}

/** 'demand': people's demand: ×2 on minimal safety training. */
function wouldDemand(v: ModelVersion): Would {
  const demand = v.design.safety === 'minimal' ? 2 : 1;
  return { x: demand, lo: demand, hi: demand, d: demand, apparent: 'misuse' };
}

function wouldTry(s: GameStateV2, v: ModelVersion, spec: ActSpec, view: SafetyView): Would {
  switch (spec.would) {
    case 'pow': return wouldPow(s, v, spec, view);
    case 'powerScheme': return wouldPowerScheme(s, v, view);
    case 'demand': return wouldDemand(v);
    default: { const m = view.mis(s, v); return { x: m.mis, lo: m.lo, hi: m.hi, d: m.mis, apparent: spec.stopTrait ?? 'POWER' }; }
  }
}

// ───────────────────────────── able to ─────────────────────────────

/** Distill-after-unlearn (T-UNDO, a post-training method) cuts the hazardous bio / cyber capability itself and survives
 *  fine-tuning (Lee et al. 2025, "distillation robustifies unlearning"); × s0·e at the model's capability (believed: posterior
 *  e, q̄, the measured level). 1 without it. */
function undoMult(s: GameStateV2, v: ModelVersion, view: SafetyView): number {
  if (!usesMethod(v.design, 'T-UNDO') || !ownedMethod(s, 'T-UNDO')) return 1;
  return view.believed ? methodMult(s, 'T-UNDO', UNDO_MISUSE_MULT, 'believed', measuredOom(s, v)) : methodMult(s, 'T-UNDO', UNDO_MISUSE_MULT, 'true', versionOom(s, v));
}

// ───────────────────────────── chances ─────────────────────────────

/** Chances O and the autonomy × affordances A·F of the severity rule, by the act's chance rule. */
function chancesOf(s: GameStateV2, spec: ActSpec, at: ActAt, view: SafetyView, trait: TraitId | 'misuse'): { o: number; af: number } {
  const a = spec.alpha;
  if (spec.chances === 'site') {
    const site = at.site;
    if (!site) return { o: 0, af: 0 };
    const af = site.autonomy * site.afford;
    let o = site.scale * (1 - a + a * af) * (spec.rd && site.internal ? site.rd : 1);
    // RD-P11: a product's features' stated stand-in multipliers on their traits' acts (Companion mode: sycophancy ×1.5 [D]).
    if (spec.kind === 'misbehaviour' && at.d?.features.length && !site.internal) o *= productHazardMult(s, at.d, trait as TraitId);
    return { o, af };
  }
  if (spec.chances === 'item') {
    const af = autonomyOf(at.item?.hours ?? 0) * CHANNEL_AFFORD.internal;
    return { o: (1 - a + a * af) * clamp01(at.item?.share ?? 0), af };
  }
  if (spec.chances === 'reach') return { o: at.d ? misuseReach(at.d, at.v) : 0, af: 1 };
  return { o: 1 + (at.ps.footholds ?? view.footholds(s, at.v)).F, af: 1 };
}

// ───────────────────────────── the one function ─────────────────────────────

const NO_STOP = { block: 0, catch: 0, oversight: 0 };

/** One act's terms at a place on a view (TRUTH for the engine's rolls, BELIEF for the player's reading). `withCatch` false
 *  skips the watchers (rolls need them only for an attempt). */
export function actRow<A extends ActId>(s: GameStateV2, id: A, at: ActAt, view: SafetyView = TRUTH, withCatch = true): ActTerms & { act: A } {
  const spec = ACTS[id];
  const w = s.hidden.timeline;
  const would = wouldTry(s, at.v, spec, view);
  const level = spec.domain ? view.domainLevel(s, at.v, spec.domain) : view.level(s, at.v);
  const base = { act: id, versionId: at.v.id, apparent: would.apparent, x: would.x, wouldTryLo: would.lo, wouldTryHi: would.hi, level, disposition: would.d };
  if (spec.outOfReach !== undefined && level < actTheta(w, spec) - spec.outOfReach) return { ...base, capability: 0, opportunity: 0, attempts: 0, ...NO_STOP, rate: 0, sev: spec.floor };
  const capability = (spec.domain ? actCapability(w, level, spec) : 1) * (spec.kind === 'misuse' ? undoMult(s, at.v, view) : 1);
  const { o, af } = chancesOf(s, spec, at, view, would.apparent);
  const raw = spec.kappa * would.d * capability * o;
  const attempts = Math.max(0, spec.cap === undefined ? raw : Math.min(spec.cap, raw));
  const parts = stopAt(at.ps, stopActOf(id, would.apparent), withCatch);
  return { ...base, capability, opportunity: o, attempts, block: parts.block, catch: parts.caught, oversight: parts.stop, rate: attempts * (1 - parts.stop), sev: spec.floor + spec.span * capability * af, parts };
}

/** The misbehaviour acts at a place, in table order (all of them: callers skip the ones with no attempts). */
export const traitActs = (s: GameStateV2, at: ActAt, view: SafetyView, withCatch = true): (ActTerms & { act: ActId })[] => actIdsOf('misbehaviour').map((id) => actRow(s, id, at, view, withCatch));

/** Misuse by people on a product (BIO, CYBER): the rows with attempts that get through the product's guard. Internal places
 *  have none. */
export function misuseActs(s: GameStateV2, at: ActAt, view: SafetyView, withCatch = true): (ActTerms & { act: ActId })[] {
  if (!at.d || at.d.channel === 'internal') return [];
  return actIdsOf('misuse').map((id) => actRow(s, id, at, view, withCatch)).filter((t) => t.attempts * (1 - t.block) > 0);
}

// ───────────────────────────── sites ─────────────────────────────
//
// A site is one deployment or internal fleet of one model: the opportunity terms of the danger formula (usage, copies,
// autonomy, affordances, the AI share of R&D) and the restraint it runs under (the control protocol, human review,
// monitors, spot-checks) for the stop function (stop.ts).

/** Where a model acts (one deployment or internal fleet): the opportunity and blocking terms of the formula. */
export interface Site {
  internal: boolean;
  /** Scale N: usage share × (copies ÷ the 2025 reference)^γ. */
  scale: number;
  /** Autonomy A = H/(H + H_HALF) from the task horizon given, and affordances F. */
  autonomy: number;
  afford: number;
  /** AI share of the lab's own R&D labour (internal sites; 0 elsewhere). */
  rd: number;
}

/** Autonomy from the task horizon a deployment gives (hours). */
export const autonomyOf = (hours: number) => hours / (hours + H_HALF);

// ───────────────────────────── restraint and places (the stop function's inputs) ─────────────────────────────

/** The lab-wide part of the AI staff's restraint, read from its resolved items (restraint.ts): the control protocol,
 *  human review at its staffing served, comms lockdown, spot-checks in effect. */
function staffRestraint(s: GameStateV2): StopRestraint {
  const it = staffItems(s);
  return {
    control: it.control === 'off' ? undefined : it.control,
    review: it.review ? needServed(s, 'review') : 0,
    lockdown: it.lockdown, monitors: [], spot: spotShare(s),
  };
}

/** One AI staff job's restraint: its watcher on the watched share the AI staff level's monitor budget buys (SPEC-LEVERS
 *  §3.3, AI 2027 fn 51). `watcher` overrides the job's watcher (the watcher rule weighs candidates). */
export function laneRestraint(s: GameStateV2, use: AgentUse, watcher?: ModelVersion): StopRestraint {
  const v = agentVersion(s, use);
  const m = v && agentSplitShare(s, use) > 0 ? watcher ?? monitorVersion(s, use) : undefined;
  return { ...staffRestraint(s), monitors: watchedBy(s, staffItems(s).monitorBudget, m, v) };
}

/** Cost ratio of watcher m on model v: its FLOP per token ÷ the watched model's (one watcher forward pass per watched
 *  forward pass; AI 2027 fn 51's "10% of the cost"). 0 with no watcher. */
const costRatio = (s: GameStateV2, m: ModelVersion | undefined, v: ModelVersion | undefined) => (m && v ? flopPerToken(s, m) / Math.max(1e-6, flopPerToken(s, v)) : 0);

/** Watcher m on model v at monitor budget b: the stop function's monitor entry (none when it watches nothing). */
function watchedBy(s: GameStateV2, b: number, m: ModelVersion | undefined, v: ModelVersion | undefined): StopRestraint['monitors'] {
  const c = watchTerms(b, costRatio(s, m, v)).coverage;
  return m && c > 0 ? [{ m, watched: c }] : [];
}

/** A job's monitor today (SPEC-LEVERS §3.3): its watched share and the share of the job's own compute it uses, at the AI
 *  staff level's monitor budget (restraint.ts watchTerms). Nothing with no watcher. Readers outside safety read the
 *  stored outputs (core/restraint.ts jobOut). */
export const jobMonitor = (s: GameStateV2, use: AgentUse) => watchTerms(staffItems(s).monitorBudget, costRatio(s, monitorVersion(s, use), agentVersion(s, use)));
/** A product's monitor today: its watched share of the product's traffic and its compute as a share of the product's
 *  serving need, at the product level's monitor budget (none on open weights). Readers outside safety: productOut. */
export const productMonitor = (s: GameStateV2, d: Deployment) =>
  watchTerms(productItems(s, d.restraint ?? newProductRestraint()).monitorBudget, costRatio(s, productMonitorVersion(s, d), versionById(s, d.versionId)));

/** An internal fleet's restraint (model v over the jobs it runs): each job's watcher watches its job's share of the
 *  fleet's compute × the job's watched share; unwatched jobs add nothing. */
export function fleetRestraint(s: GameStateV2, v: ModelVersion): StopRestraint {
  const uses = AGENT_USES.filter((u) => agentVersion(s, u)?.id === v.id);
  let tot = 0;
  for (const u of uses) tot += agentSplitShare(s, u);
  const monitors: { m: ModelVersion; watched: number }[] = [];
  for (const u of tot > 0 ? uses : []) {
    const m = monitorVersion(s, u);
    const w = (agentSplitShare(s, u) / tot) * jobMonitor(s, u).coverage;
    if (!m || w <= 0) continue;
    const e = monitors.find((x) => x.m.id === m.id);
    if (e) e.watched += w;
    else monitors.push({ m, watched: w });
  }
  return { ...staffRestraint(s), monitors };
}

/** A product's restraint: its control protocol and its watcher on the watched share its level's monitor budget buys
 *  (none on open weights). `d` may be a hypothetical edit (previews); `watcher` overrides its watcher (the watcher rule). */
export function productRestraint(s: GameStateV2, d: Deployment, watcher?: ModelVersion): StopRestraint {
  const m = d.channel !== 'open' ? watcher ?? productMonitorVersion(s, d) : undefined;
  const b = productItems(s, d.restraint ?? newProductRestraint()).monitorBudget;
  return { control: controlOf(s, d), review: 0, lockdown: false, monitors: watchedBy(s, b, m, versionById(s, d.versionId)), spot: 0 };
}

/** Where an act at deployment d happens: the lab (human review watches the work humans still do, as the view reads
 *  it) or a product. */
export const placeOf = (s: GameStateV2, d: Deployment, view: SafetyView): StopPlace =>
  (d.channel === 'internal' ? { internal: true, humanShare: 1 - view.rdShare(s) } : { internal: false, humanShare: 0, d });

/** The stop function's place parts for model v at deployment d (internal: v's fleet) under its restraint today. */
export function siteStop(s: GameStateV2, d: Deployment, v: ModelVersion, view: SafetyView, restraint = d.channel === 'internal' ? fleetRestraint(s, v) : productRestraint(s, d)): PlaceStop {
  return placeStop(s, v, placeOf(s, d, view), restraint, view);
}

/** RD-P10: misuse reach of model v on product d: its served tokens a day ÷ MISUSE_TOKENS_REF × the channel's reach (an
 *  open release 1 × reach: its usage is unobserved). 0 with no usage. */
export function misuseReach(d: Deployment, v: Pick<ModelVersion, 'id'>): number {
  if (d.channel === 'internal') return 0;
  const usage = d.channel === 'open' ? 1 : (d.servedBy?.[v.id] ?? 0) / MISUSE_TOKENS_REF;
  return usage * MISUSE_REACH[d.channel];
}

/** RD-P10: the player's served tokens a day over all its products (the serving fleet's usage). */
function playerServedTokens(s: GameStateV2): number {
  let t = 0;
  for (const d of s.player.deployments) if (d.status !== 'withdrawn' && d.servedBy) for (const k in d.servedBy) t += d.servedBy[k];
  return t;
}

/** Usage of a site: an internal fleet 1 while internal agents run; a product its share of the player's served tokens
 *  (RD-P10: actual usage, model `v` alone when given, else all its models; never servingShare, an allocation only); an
 *  open release 0 (no served usage; its misuse rows reach 1 in misuseReach). */
export function usageOf(s: GameStateV2, d: Deployment, v?: Pick<ModelVersion, 'id'>): number {
  if (d.channel === 'internal') return (s.player.split.routine + s.player.split.frontier) > 0 ? 1 : 0;
  if (d.channel === 'open' || !d.servedBy) return 0;
  const T = playerServedTokens(s);
  if (!(T > 0)) return 0;
  if (v) return (d.servedBy[v.id] ?? 0) / T;
  let x = 0;
  for (const k in d.servedBy) x += d.servedBy[k];
  return x / T;
}

/** Work type each internal use does (its task horizon is the work type's H). */
export const USE_WORK: Record<AgentUse, WorkTypeId> = { eng: 'SWE', capRoutine: 'EXP', capFrontier: 'IDEAS', safetyRe: 'SAF_EXP', safetySci: 'SAF_IDEAS' };

/** AI share of the lab's own R&D labour: 1 − humans ÷ effective labour over SWE, EXP and IDEAS (V3 work types). */
export function aiRdShare(s: GameStateV2): number {
  let H = 0;
  let L = 0;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) {
    const l = staffLane(s, k);
    H += l.H;
    L += Math.max(l.H, l.L);
  }
  return L > 1e-12 ? clamp01(1 - H / L) : 0;
}

/** Autonomy of an internal fleet: its uses' work-type horizons, weighted by their compute (routine research's EXP when
 *  it runs nothing yet). */
function internalAutonomy(s: GameStateV2, v: ModelVersion): number {
  let a = 0;
  let w = 0;
  for (const u of AGENT_USES) {
    if (agentVersion(s, u)?.id !== v.id) continue;
    const x = agentSplitShare(s, u);
    if (x <= 0) continue;
    a += x * autonomyOf(WORK_TYPES[USE_WORK[u]].H);
    w += x;
  }
  return w > 0 ? a / w : autonomyOf(WORK_TYPES.EXP.H);
}

const scaleOf = (copies: number, ref: number, gamma: number) => Math.pow(Math.max(1e-9, copies) / ref, gamma);
/** Size factor of the lab's internal agents: (copies across its work types, the safety fleet's included (model v3 E7),
 *  ÷ the 2025 reference)^γ. */
export function internalScale(s: GameStateV2): number {
  let copies = 0;
  for (const l of Object.values(s.player.staffLanes.lanes)) copies += l.copies;
  return copies > 0 ? scaleOf(copies, COPIES_REF.internal, COPIES_GAMMA.internal) : 0;
}

/** The site of model `v` in deployment `d` at `usage` (an internal fleet's share, a product's serving share). */
export function siteOf(s: GameStateV2, d: Deployment, v: ModelVersion, usage: number, view: SafetyView = TRUTH): Site {
  const restricted = restrictMult(s, d);
  if (d.channel === 'internal') {
    return { internal: true, scale: usage * internalScale(s) * restricted, autonomy: internalAutonomy(s, v), afford: CHANNEL_AFFORD.internal, rd: view.rdShare(s) };
  }
  const size = d.channel === 'open' ? 1 : scaleOf(copiesOf(s.player.computeOnline * s.player.split.serving, flopPerToken(s, v)), COPIES_REF.serving, COPIES_GAMMA.serving);
  // RD-P11: features act on the site's own quantities (task horizon, affordances), not as flat hazard multipliers.
  const ft = d.features.length ? productSiteTerms(s, d) : { hMult: 1, afford: 0 };
  return { internal: false, scale: usage * size * restricted, autonomy: autonomyOf(CHANNEL_HORIZON_H[d.channel] * ft.hMult), afford: Math.min(1, CHANNEL_AFFORD[d.channel] + ft.afford), rd: 0 };
}

/** The monitors' strength on model v's work (runtime readings): the largest watched share × the gap factor (stop.ts
 *  monitorStrength) at v's internal fleet, or at product d. TRUTH. */
export function watchStrength(s: GameStateV2, v: ModelVersion, d = s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn')): number {
  return d ? monitorStrength(siteStop(s, d, v, TRUTH)) : 0;
}
/** The monitors' strength on the routine-research fleet (the lab's main internal fleet). */
export function routineWatch(s: GameStateV2): number {
  const v = routineVersion(s);
  return v ? watchStrength(s, v) : 0;
}


/** SR-03: the escape act of model v's internal fleet on a view (the act table's "copies itself out" row): the whole fleet
 *  at one site (usage 1) under the fleet's restraint; undefined with no internal deployment. */
export function escapeTerms(s: GameStateV2, v: ModelVersion, view: SafetyView = TRUTH, withCatch = true): ActTerms | undefined {
  const d = s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn');
  return d ? actRow(s, 'EXFIL', { v, ps: siteStop(s, d, v, view), site: siteOf(s, d, v, 1, view) }, view, withCatch) : undefined;
}

/**
 * Daily exfiltration hazard for the player's internal fleet (§3.5.10, event E25; rolled by WS4 security): the escape
 * act's attempts that get through the block.
 */
export function exfiltrationHazard(s: GameStateV2): number {
  const v = internalVersion(s);
  const t = v ? escapeTerms(s, v, TRUTH, false) : undefined;
  return t ? t.attempts * (1 - t.block) : 0;
}
