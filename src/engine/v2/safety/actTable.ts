// The harmful-acts table (SR-03; SAFETY-REDESIGN §2.2 concept 6, §2.4). Output only: no state changes, no RNG. Owner: WS2.
//
// One view of every harmful act of one model at one site (a product, an internal agent lane, or an internal fleet as the
// incident system rolls it), in three groups the player reads: misbehaviour (customers and staff see it), against the
// lab (covert, internal), misuse by people. Each row has the four factors of the existing danger formula and its result:
//   Would try  disposition (x^1.5 of the act's trait; covert acts: their weighted traits; exfiltration POWER·(1 + 4·SCHEME);
//              misuse: demand; the composite "acts against the lab": Mis)
//   Able to    capability σ((L − θ)/s) on the act's domain level
//   Chances    opportunity (incidents.ts Site: scale, autonomy, affordances, AI share of R&D; per work item: AI share)
//   Stop rate  the one stop function (stop.ts, SPEC-HARM §2.3) at the site's restraint: blocked (containment, weight
//              security, gatekeeper, product guard) or caught (watched × flagged × acted on, per watcher), less the reach
//   Unstopped  attempts × (1 − Stop rate), per year (per work item for the item acts; the composite row: exposure)
// The table reads its inputs through a SafetyView (safetyView.ts): BELIEF = what the player knows (belief estimates with
// their 90% range, measured levels, believed tool strengths, known footholds), TRUTH = the hidden state (true traits,
// levels and strengths); the covert rows are covert.ts's terms on the same view. dangerView builds its readouts on siteActs and actSite, so the believed
// table and the old readouts cannot drift. blind spots are left out of both readings (the engine rolls them as extra rows
// of their mapped act; the player does not know which model carries one).
import { isRestricted, labControlSetting, restrictMult, safeguardLines, type SafeguardLine } from '../core/safeguards';
import { AGENT_USES } from '../../../data/v2/agents';
import { ACTS, actIdsOf, CHANNEL_AFFORD, type ActGroup, type ActId } from '../../../data/v2/danger';
import { WORK_TYPES } from '../../../data/v2/workTypes';
import { agentSplitShare, agentVersion, monitorVersion } from '../departments/agents';
import type { AgentUse, Deployment, DomainId, GameStateV2, ModelVersion } from '../types';
import { versionById } from './common';
import { safetyAgentVersion, safetyFleet } from './agents';
import { actRow, actTheta, escapeTerms, misuseActs, traitActs, type ActTerms } from './acts';
import { exposureTerms } from './control';
import { itemTerms, safetySabotage, SLOT_USE } from './covert';
import { autonomyOf, fleetRestraint, internalScale, laneRestraint, placeOf, productRestraint, siteOf, USE_WORK, type Site } from './acts';
import { useControl } from '../core/oversight';
import { BELIEF, type SafetyView } from './safetyView';
import { monitorStrength, placeStop, stopAt, type PlaceStop, type StopRestraint } from './stop';

const YEAR = 365;
/** Restricted status scales opportunity (incidents.ts siteOf), and usage and revenue by the same 0.3 (misuse reach through
 *  that usage, RD-P10). */
import { RESTRICT } from '../../../data/v2/restraint';
export { RESTRICT };
export type { ActGroup, ActId };

/** One harmful act's row. */
export interface ActRow {
  id: ActId; group: ActGroup; name: string;
  /** Unit of attempts / unstopped: per year; per work item (a probability); the composite row's exposure. */
  per: 'year' | 'item' | 'exposure';
  /** The trait value behind Would try (belief estimate or true), Would try and its 90% range (lo = hi on the truth). */
  x: number; wouldTry: number; wouldTryLo: number; wouldTryHi: number;
  /** Able to: the act's domain, the level read (measured or true), its threshold θ and σ((L − θ)/s). */
  domain?: DomainId; level: number; theta: number; ableTo: number;
  /** Chances (opportunity) and the act's autonomy need α. */
  chances: number; alpha: number;
  /** Stop rate = 1 − (1 − block)(1 − catch). */
  block: number; catch: number; stopRate: number;
  attempts: number; unstopped: number;
  /** UB-2 (believed tables): false when the model has no measured skill of its own in the row's domain yet (Able to then
   *  reads a measured relative's skill: show "not measured yet"). */
  measured?: boolean;
  /** UB-2: the act's base rate per chance (data κ; absent on the composite and escape rows): Chances / yr = κ × chances
   *  × 365 (per item: κ × chances), so Would try × Able to × Chances / yr = attempts. */
  kappa?: number;
}

/** The site the table reads: its deployment and model, the incidents.ts Site (chances), the restraint it runs under and
 *  the stop function's place parts (one site builder over the view, SPEC-HARM §2.3). Readout parts shared by every act:
 *  containment (under a control protocol), human review's catch, the control protocol's miss multiplier, the monitor's
 *  watched share and strength (watched × gap factor). */
export interface ActSite {
  d: Deployment; v: ModelVersion; use?: AgentUse; site: Site; usage: number;
  layer: boolean; restricted: boolean; monitored: boolean;
  restraint: StopRestraint; ps: PlaceStop;
  contain: number; monitor: number; human: number; controlMiss: number; watched: number;
}

/** A product (deployment id), an internal lane (use), or an internal fleet as incidents rolls it (internal deployment,
 *  model and usage: forEachIncidentSite). */
export type ActTarget = { deploymentId: string } | { use: AgentUse } | { deploymentId: string; versionId: string; usage: number };
/** control: undefined = as it is, true / false = a control protocol on / off; restrict: Restrict context applied
 *  (previews). core: the trait acts only (dangerView). */
export interface ActOpts { control?: boolean; restrict?: boolean; core?: boolean }

const liveInternal = (s: GameStateV2) => s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn');

/** Usage of an internal lane: its share of internal agent compute (E5/R7's fleet usage, split by use). */
function laneUsage(s: GameStateV2, use: AgentUse): number {
  let total = 0;
  for (const u of AGENT_USES) {
    if (!agentVersion(s, u)) continue;
    const w = agentSplitShare(s, u);
    if (w <= 0 && u !== 'capRoutine') continue;
    total += w;
  }
  return total > 0 ? agentSplitShare(s, use) / total : 0;
}

/** What the target is: its deployment, model, AI staff job, usage, chances and restraint today. */
function targetOf(s: GameStateV2, target: ActTarget, view: SafetyView): { d: Deployment; v: ModelVersion; use?: AgentUse; usage: number; site: Site; restraint: StopRestraint } | undefined {
  if ('use' in target) {
    const v = agentVersion(s, target.use);
    const d = liveInternal(s);
    if (!v || !d || v.status === 'retired') return undefined;
    const on = (s.player.split.routine + s.player.split.frontier) > 0 ? 1 : 0;
    const usage = laneUsage(s, target.use) * (v.id === d.versionId ? on : 1);
    const site: Site = { internal: true, scale: usage * internalScale(s) * restrictMult(s, d), autonomy: autonomyOf(WORK_TYPES[USE_WORK[target.use]].H), afford: CHANNEL_AFFORD.internal, rd: view.rdShare(s) };
    return { d, v, use: target.use, usage, site, restraint: laneRestraint(s, target.use) };
  }
  const d = s.player.deployments.find((x) => x.id === target.deploymentId);
  if (!d || d.status === 'withdrawn') return undefined;
  const v = versionById(s, 'versionId' in target ? target.versionId : d.versionId);
  if (!v || v.status === 'retired' || (d.channel === 'internal') !== ('versionId' in target)) return undefined;
  // RD-P10: a product's usage is the main model's share of the player's served tokens (billed usage, which the player sees).
  const usage = 'usage' in target ? target.usage : view.usage(s, d, v);
  return { d, v, usage, site: siteOf(s, d, v, usage, view), restraint: d.channel === 'internal' ? fleetRestraint(s, v) : productRestraint(s, d) };
}

/** The site of a target on a view, with the previews' restraint edits (undefined when nothing runs there). */
export function actSite(s: GameStateV2, target: ActTarget, view: SafetyView, o: ActOpts = {}): ActSite | undefined {
  const t = targetOf(s, target, view);
  if (!t) return undefined;
  const { d, v } = t;
  const restricted = isRestricted(s, d) || !!o.restrict;
  const site: Site = { ...t.site, scale: t.site.scale * (o.restrict && !isRestricted(s, d) ? RESTRICT : 1) };
  const control = o.control === undefined ? t.restraint.control : o.control ? t.restraint.control ?? (d.channel === 'internal' ? labControlSetting(s) : 'defer10') : undefined;
  const restraint: StopRestraint = { ...t.restraint, control };
  const ps = placeStop(s, v, placeOf(s, d, view), restraint, view);
  const human = ps.human ? ps.human.watched * ps.human.flagged : 0;
  const watched = restraint.monitors.reduce((a, w) => Math.max(a, w.watched), 0);
  return { d, v, use: t.use, site, usage: t.usage, layer: !!control, restricted, monitored: restraint.monitors.length > 0, restraint, ps, contain: ps.contain, monitor: monitorStrength(ps), human, controlMiss: ps.miss, watched };
}

/** One act's terms as a table row: Would try (x^1.5 of the weighted trait, demand, Mis), Able to, Chances, Stop rate, and
 *  attempts and unstopped per year / item / exposure (the takeover row). */
function rowOf(s: GameStateV2, t: ActTerms): ActRow {
  const spec = ACTS[t.act];
  const per = spec.cadence === 'day' ? 'year' : spec.cadence === 'item' ? 'item' : 'exposure';
  const k = per === 'year' ? YEAR : 1;
  return {
    id: t.act, group: spec.group, name: spec.name, per, x: t.x, wouldTry: t.disposition, wouldTryLo: t.wouldTryLo, wouldTryHi: t.wouldTryHi,
    domain: spec.domain, level: t.level, theta: actTheta(s.hidden.timeline, spec), ableTo: t.capability,
    chances: t.opportunity, alpha: spec.alpha, block: t.block, catch: t.catch, stopRate: t.oversight, attempts: t.attempts * k, unstopped: t.rate * k,
    ...(spec.kind === 'escape' || spec.kind === 'takeover' ? {} : { kappa: spec.kappa }),
  };
}

/** The trait acts at one site: the act function's rows on the view. */
export function siteActs(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  return traitActs(s, { v: a.v, ps: a.ps, site: a.site, d: a.d }, view).map((t) => rowOf(s, t));
}

/** The covert, composite and escape rows of model v's internal work. */
function labRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v } = a;
  const at = { v, ps: a.ps, site: a.site };
  const terms: ActTerms[] = actIdsOf('covert').filter((id) => ACTS[id].cadence === 'day').map((id) => actRow(s, id, at, view));
  // Item acts: safety sabotage when v runs the safety work; steering and successor steering on the R&D parts v does
  // (the largest part's terms; per-item probabilities do not add across parts).
  if (safetyAgentVersion(s, 'safetyRe')?.id === v.id) {
    const t = safetySabotage(s, safetyFleet(s, 'safetyRe').aiShare, 1, undefined, view);
    if (t) terms.push(t);
  }
  const parts = view.rdParts(s).filter((p) => p.v.id === v.id).sort((x, y) => y.share - x.share);
  if (parts[0]) for (const id of ['STEER', 'SUCCSTEER'] as const) terms.push(itemTerms(s, v, id, parts[0].share, WORK_TYPES[parts[0].slot].H, { use: SLOT_USE[parts[0].slot], view }));
  // The composite row: E9's exposure Mis · (1 − stop) · (1 + F) (control.ts exposureTerms on the view, with the Mis band).
  terms.push(exposureTerms(s, v, view).takeover);
  const esc = escapeTerms(s, v, view);
  if (esc) terms.push(esc);
  return terms.map((t) => rowOf(s, t));
}

/** Misuse by people on a product (the act function on the view: levels and classifier strength). */
function misuseRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  return misuseActs(s, { v: a.v, ps: a.ps, d: a.d }, view).map((t) => rowOf(s, t));
}

/** SR-13: `guards` = the site's safeguard items in player terms (Slowdown, compute, people); their stop is in every
 *  row's Stop rate through the one stop function. */
export interface ActTable { site: ActSite; rows: ActRow[]; guards: SafeguardLine[] }

/** The harmful-acts table of one target on a view: the trait acts, then (internal) the covert, composite and escape rows,
 *  or (products) misuse. Undefined when nothing runs there. */
export function actTable(s: GameStateV2, target: ActTarget, view: SafetyView, o: ActOpts = {}): ActTable | undefined {
  const a = actSite(s, target, view, o);
  if (!a) return undefined;
  const rows = siteActs(s, a, view);
  if (!o.core) rows.push(...(a.site.internal ? labRows(s, a, view) : misuseRows(s, a, view)));
  for (const r of rows) {
    const m = view.measured(a.v, r.domain);
    if (m !== undefined) r.measured = m;
  }
  const gap = a.use ? useControl(s, a.v, monitorVersion(s, a.use), labControlSetting(s), view.believed).gapOom : undefined;
  return { site: a, rows, guards: safeguardLines(s, a.d, { gapOom: gap, humanShare: a.site.internal ? 1 - a.site.rd : 0 }) };
}

/** A believed monitor readout on an AI staff job or a product (Lab › AI staff, SAFETY › Safeguards, Products): the
 *  monitor's watched share, its flag (B1's rule with control) on an ordinary act and on a scheming-type act (lower when
 *  it is of the watched model's family), its stop (watched × flag × acted on), its gap and family. */
export interface MonitorRead { watched: number; flag: number; flagColl: number; stop: number; stopColl: number; gap: number; copy: boolean; strength: number }
const NO_MONITOR: MonitorRead = { watched: 0, flag: 0, flagColl: 0, stop: 0, stopColl: 0, gap: 0, copy: false, strength: 0 };
export function monitorRead(s: GameStateV2, target: ActTarget, view: SafetyView = BELIEF): MonitorRead {
  const a = actSite(s, target, view, { core: true });
  if (!a || !a.monitored) return NO_MONITOR;
  const m0 = stopAt(a.ps, { kind: 'misbehaviour', trait: 'RH' }).watchers.find((w) => w.who === 'monitor');
  const m1 = stopAt(a.ps, { kind: 'covert', trait: 'SCHEME' }).watchers.find((w) => w.who === 'monitor');
  if (!m0 || !m1) return NO_MONITOR;
  return { watched: m0.watched, flag: m0.flagged, flagColl: m1.flagged, stop: m0.caught, stopColl: m1.caught, gap: m0.gapOom, copy: m0.copy, strength: a.monitor };
}
