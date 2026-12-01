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
// table and the old readouts cannot drift. U-modes are left out of both readings (the engine rolls them as extra rows
// of their mapped act; the player does not know which model carries one).
import { isRestricted, labControlSetting, restrictMult, safeguardLines, type SafeguardLine } from './safeguards';
import { AGENT_USES } from '../../../data/v2/agents';
import { CHANNEL_AFFORD, COVERT_ACTS, DANGER_ACTS, MISUSE, type ActDef, type CovertActId } from '../../../data/v2/danger';
import { WORK_TYPES, type WorkTypeId } from '../../../data/v2/workTypes';
import { agentSplitShare, agentVersion, monitorVersion } from '../departments/agents';
import { productHazardMult } from '../models/products';
import type { AgentUse, Deployment, DomainId, GameStateV2, ModelVersion, TraitId } from '../types';
import { clamp01, versionById } from './common';
import { safetyAgentVersion, safetyFleet } from './agents';
import { exposureTerms } from './control';
import { dayTerms, itemTerms, safetySabotage, SLOT_USE, type CovertTerms } from './covert';
import { actTerms, actTheta, autonomyOf, dispositionOf, exfilTerms, fleetRestraint, internalScale, laneRestraint, misuseHazards, placeOf, productRestraint, siteOf, traitAct, type Site } from './incidents';
import { useControl } from './oversight';
import { BELIEF, range, Z90, type SafetyView } from './safetyView';
import { monitorStrength, placeStop, stopAt, type PlaceStop, type Restraint } from './stop';

const YEAR = 365;
/** Restricted status scales opportunity (incidents.ts siteOf), and usage and revenue by the same 0.3 (misuse reach through
 *  that usage, RD-P10). */
import { RESTRICT } from './safeguards';
export { RESTRICT };
const USE_WORK: Record<AgentUse, WorkTypeId> = { eng: 'SWE', capRoutine: 'EXP', capFrontier: 'IDEAS', safetyRe: 'SAF_EXP', safetySci: 'SAF_IDEAS' };

export type ActGroup = 'misbehaviour' | 'lab' | 'misuse';
export type ActId = TraitId | CovertActId | 'TAKEOVER' | 'EXFIL' | 'MISUSE_BIO' | 'MISUSE_CYBER';

/** Player-language names and groups (§2.4). */
export const ACT_INFO: Partial<Record<ActId, { group: ActGroup; name: string }>> = {
  SYC: { group: 'misbehaviour', name: 'Tells people what they want to hear' },
  RH: { group: 'misbehaviour', name: 'Games tests and graders' },
  PROXY: { group: 'misbehaviour', name: 'Optimises the wrong target' },
  CONCEAL: { group: 'misbehaviour', name: 'Hides its mistakes' },
  POWER: { group: 'misbehaviour', name: 'Overreaches (out-of-scope access)' },
  SAND: { group: 'lab', name: 'Sabotages research' },
  SAFSAB: { group: 'lab', name: 'Sabotages safety research' },
  STEER: { group: 'lab', name: 'Steers research toward its own ends' },
  SUCCSTEER: { group: 'lab', name: 'Writes itself into the successor' },
  BACKDOOR: { group: 'lab', name: 'Plants a backdoor' },
  HIDCOMP: { group: 'lab', name: 'Reserves hidden compute' },
  COLLUDE: { group: 'lab', name: 'Copies cover for each other' },
  SCHEME: { group: 'lab', name: 'Works around oversight' },
  TAKEOVER: { group: 'lab', name: 'Acts against the lab' },
  EXFIL: { group: 'lab', name: 'Copies itself out' },
  MISUSE_BIO: { group: 'misuse', name: 'Helps with bio' },
  MISUSE_CYBER: { group: 'misuse', name: 'Helps with cyber' },
};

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
  restraint: Restraint; ps: PlaceStop;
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
function targetOf(s: GameStateV2, target: ActTarget, view: SafetyView): { d: Deployment; v: ModelVersion; use?: AgentUse; usage: number; site: Site; restraint: Restraint } | undefined {
  if ('use' in target) {
    const v = agentVersion(s, target.use);
    const d = liveInternal(s);
    if (!v || !d || v.status === 'retired') return undefined;
    const on = (s.player.split.routine + s.player.split.frontier) > 0 ? 1 : 0;
    const usage = laneUsage(s, target.use) * (v.id === d.versionId ? on : 1);
    const site: Site = { internal: true, scale: usage * internalScale(s) * restrictMult(d), autonomy: autonomyOf(WORK_TYPES[USE_WORK[target.use]].H), afford: CHANNEL_AFFORD.internal, rd: view.rdShare(s) };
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
  const restricted = isRestricted(d) || !!o.restrict;
  const site: Site = { ...t.site, scale: t.site.scale * (o.restrict && !isRestricted(d) ? RESTRICT : 1) };
  const control = o.control === undefined ? t.restraint.control : o.control ? t.restraint.control ?? (d.channel === 'internal' ? labControlSetting(s) : 'defer10') : undefined;
  const restraint: Restraint = { ...t.restraint, control };
  const ps = placeStop(s, v, placeOf(s, d, view), restraint, view);
  const human = ps.human ? ps.human.watched * ps.human.flagged : 0;
  const watched = restraint.monitors.reduce((a, w) => Math.max(a, w.watched), 0);
  return { d, v, use: t.use, site, usage: t.usage, layer: !!control, restricted, monitored: restraint.monitors.length > 0, restraint, ps, contain: ps.contain, monitor: monitorStrength(ps), human, controlMiss: ps.miss, watched };
}

function info(id: ActId) {
  const i = ACT_INFO[id];
  return { id, group: i?.group ?? 'misbehaviour', name: i?.name ?? id };
}

/** The trait acts (data DANGER_ACTS) at one site: E5's formula on the view's inputs, the stop function's stop. */
export function siteActs(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v, d, site } = a;
  const out: ActRow[] = [];
  for (const [t, def] of Object.entries(DANGER_ACTS) as [TraitId, ActDef][]) {
    if (def.internalOnly && !site.internal) continue;
    const x = view.trait(s, v, t);
    const level = view.domainLevel(s, v, def.domain);
    const k = actTerms(s.hidden.timeline, def, x, level, site);
    const feat = site.internal || !d.features.length ? 1 : productHazardMult(s, d, t);
    const chances = k.opportunity * feat;
    const st = stopAt(a.ps, traitAct(t, def));
    const attempts = def.kappa * k.disposition * k.capability * chances * YEAR;
    const [lo, hi] = range(x, view.traitSd(s, v, t), dispositionOf);
    out.push({
      ...info(t), per: 'year', x, wouldTry: k.disposition, wouldTryLo: lo, wouldTryHi: hi, domain: def.domain, level, theta: actTheta(s.hidden.timeline, def), ableTo: k.capability,
      chances, alpha: def.alpha, block: st.block, catch: st.caught, stopRate: st.stop, attempts, unstopped: attempts * (1 - st.stop), kappa: def.kappa,
    });
  }
  return out;
}

function covertRow(s: GameStateV2, t: CovertTerms, per: 'year' | 'item'): ActRow {
  const def = COVERT_ACTS[t.act];
  const k = per === 'year' ? YEAR : 1;
  return {
    ...info(t.act), per, x: t.x, wouldTry: t.disposition, wouldTryLo: t.wouldTryLo, wouldTryHi: t.wouldTryHi, domain: def.domain, level: t.level, theta: actTheta(s.hidden.timeline, def), ableTo: t.capability,
    chances: t.opportunity, alpha: def.alpha, block: t.block, catch: t.catch, stopRate: t.oversight, attempts: t.attempts * k, unstopped: t.rate * k, kappa: def.kappa,
  };
}

/** The covert, composite and escape rows of model v's internal work. */
function labRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v } = a;
  const out: ActRow[] = (['BACKDOOR', 'HIDCOMP'] as const).map((id) => covertRow(s, dayTerms(s, v, id, a.usage, view, true, a), 'year'));
  // Item acts: safety sabotage when v runs the safety work; steering and successor steering on the R&D parts v does
  // (the largest part's terms; per-item probabilities do not add across parts).
  if (safetyAgentVersion(s, 'safetyRe')?.id === v.id) {
    const t = safetySabotage(s, safetyFleet(s, 'safetyRe').aiShare, 1, undefined, view);
    if (t) out.push(covertRow(s, t, 'item'));
  }
  const parts = view.rdParts(s).filter((p) => p.v.id === v.id).sort((x, y) => y.share - x.share);
  if (parts[0]) for (const id of ['STEER', 'SUCCSTEER'] as const) out.push(covertRow(s, itemTerms(s, v, id, parts[0].share, WORK_TYPES[parts[0].slot].H, { use: SLOT_USE[parts[0].slot], view }), 'item'));
  // The composite row: E9's exposure Mis · (1 − stop) · (1 + F) (control.ts exposureTerms on the view, with the Mis band).
  const c = exposureTerms(s, v, view);
  const { lo, hi } = view.mis(s, v);
  out.push({
    ...info('TAKEOVER'), per: 'exposure', x: c.mis, wouldTry: c.mis, wouldTryLo: lo, wouldTryHi: hi, level: view.level(s, v), theta: 0, ableTo: 1,
    chances: 1 + c.F, alpha: 1, block: c.block, catch: c.caught, stopRate: c.oEff, attempts: c.mis * (1 + c.F), unstopped: c.exposure,
  });
  // Copies itself out (the escape act on v's fleet, on the view).
  const e = exfilTerms(s, v, view);
  const sdOf = (t: TraitId, k: number) => clamp01(view.trait(s, v, t) + k * Z90 * view.traitSd(s, v, t));
  const [elo, ehi] = [-1, 1].map((k) => sdOf('POWER', k) * (1 + 4 * sdOf('SCHEME', k)));
  out.push({
    ...info('EXFIL'), per: 'year', x: e.disposition, wouldTry: e.disposition, wouldTryLo: elo, wouldTryHi: ehi, domain: 'CYBER', level: view.domainLevel(s, v, 'CYBER'), theta: 10, ableTo: e.capability,
    chances: e.opportunity, alpha: 1, block: e.block, catch: 1 - (1 - e.stop) / Math.max(1e-12, 1 - e.block), stopRate: e.stop, attempts: e.attempts * YEAR, unstopped: e.attempts * (1 - e.stop) * YEAR,
  });
  return out;
}

/** Misuse by people on a product (misuseHazards on the view: levels and classifier strength). */
function misuseRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v, d } = a;
  const rows = misuseHazards(s, v, d, view, a.ps);
  return rows.map((r) => {
    const id = r.domain === 'BIO' ? 'MISUSE_BIO' : 'MISUSE_CYBER';
    const attempts = MISUSE.kappa * r.disposition * r.capability * r.opportunity * YEAR;
    return {
      ...info(id), per: 'year', x: r.disposition, wouldTry: r.disposition, wouldTryLo: r.disposition, wouldTryHi: r.disposition, domain: r.domain,
      level: view.domainLevel(s, v, r.domain!), theta: MISUSE.theta, ableTo: r.capability,
      chances: r.opportunity, alpha: 0, block: r.block, catch: 0, stopRate: r.block, attempts, unstopped: r.h * YEAR, kappa: MISUSE.kappa,
    } satisfies ActRow;
  });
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
  const gap = a.use ? useControl(s, a.v, monitorVersion(s, a.use), true, view.believed).gapOom : undefined;
  return { site: a, rows, guards: safeguardLines(a.d, { gapOom: gap, humanShare: a.site.internal ? 1 - a.site.rd : 0 }) };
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
