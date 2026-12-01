// The harmful-acts table (SR-03; SAFETY-REDESIGN §2.2 concept 6, §2.4). Output only: no state changes, no RNG. Owner: WS2.
//
// One view of every harmful act of one model at one site (a product, an internal agent lane, or an internal fleet as the
// incident system rolls it), in three groups the player reads: misbehaviour (customers and staff see it), against the
// lab (covert, internal), misuse by people. Each row has the four factors of the existing danger formula and its result:
//   Would try  disposition (x^1.5 of the act's trait; covert acts: their weighted traits; exfiltration POWER·(1 + 4·SCHEME);
//              misuse: demand; the composite "acts against the lab": Mis)
//   Able to    capability σ((L − θ)/s) on the act's domain level
//   Chances    opportunity (incidents.ts Site: scale, autonomy, affordances, AI share of R&D; per work item: AI share)
//   Stop rate  1 − (1 − block)(1 − catch) from the site's safeguards (containment, weight security, monitors, review)
//              (SR-12: a monitor supplies watched share × flag rate × acted-on rate, models/products.ts monitorStop)
//   Unstopped  attempts × (1 − Stop rate), per year (per work item for the item acts; the composite row: exposure)
// The table reads its inputs through a SafetyView (safetyView.ts): BELIEF = what the player knows (belief estimates with
// their 90% range, measured levels, believed tool strengths, known footholds), TRUTH = the hidden state (the engine's
// own covert terms, true traits and levels). dangerView builds its readouts on siteActs and actSite, so the believed
// table and the old readouts cannot drift. U-modes are left out of both readings (the engine rolls them as extra rows
// of their mapped act; the player does not know which model carries one).
import { controlOn, isRestricted, reviewOn, safeguardLines, type SafeguardLine } from './safeguards';
import { AGENT_USES } from '../../../data/v2/agents';
import { CHANNEL_AFFORD, COVERT_ACTS, DANGER_ACTS, MISUSE, type ActDef, type CovertActId } from '../../../data/v2/danger';
import { WORK_TYPES, type WorkTypeId } from '../../../data/v2/workTypes';
import { agentSplitShare, agentVersion, monitorVersion } from '../departments/agents';
import { collusionTrait, productHazardMult, type MonitorStop } from '../models/products';
import type { AgentUse, Deployment, DomainId, GameStateV2, ModelVersion, TraitId } from '../types';
import { clamp01, versionById } from './common';
import { safetyAgentVersion, safetyFleet } from './agents';
import { exposureTerms } from './control';
import { actTerms, actTheta, autonomyOf, dispositionOf, exfilTerms, internalScale, misuseHazards, siteOf, type Site } from './incidents';
import { useControl } from './oversight';
import { catchFrom, oversightParts, range, Z90, type CovertRead, type SafetyView } from './safetyView';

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

/** The site the table reads: its deployment and model, the incidents.ts Site and the safeguard parts shared by every
 *  act (DangerRead's site fields). `catchOf(t)` = the catch on acts of trait t. */
export interface ActSite {
  d: Deployment; v: ModelVersion; use?: AgentUse; site: Site; usage: number;
  layer: boolean; restricted: boolean; monitored: boolean;
  contain: number; monitor: number; human: number; controlMiss: number;
  catchOf: (t: TraitId) => number;
  /** SR-12: the site's monitor in the one monitor formula (watched share, flag rate, acted-on rate, stop contribution);
   *  products and internal lanes (undefined with no monitor, and on a fleet as incidents rolls it). */
  monitorParts?: MonitorStop;
}

/** A product (deployment id), an internal lane (use), or an internal fleet as incidents rolls it (internal deployment,
 *  model and usage: forEachIncidentSite). */
export type ActTarget = { deploymentId: string } | { use: AgentUse } | { deploymentId: string; versionId: string; usage: number };
/** control: undefined = as it is, true / false = the layer on / off; restrict: Restrict context applied (previews). core:
 *  the trait acts only (dangerView). */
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

/** The site's oversight read through the view: containment, the fleet's monitor strength, human review, control deferral and
 *  the catch on a trait (monitors and tools, human review, deferral). */
function internalParts(s: GameStateV2, view: SafetyView, d: Deployment, v: ModelVersion, layer: boolean, rd: number) {
  const p = oversightParts(s, view, v, { layer, aiShare: rd, miss: layer, review: reviewOn(d) });
  return { contain: p.block, monitor: view.fleetMonitor(s, v), human: p.human, controlMiss: p.controlMiss, catchOf: (t: TraitId) => catchFrom(view.monitorCatch(s, v, t), p.human, p.controlMiss) };
}

/** The site of a target on a view (undefined when nothing runs there). */
export function actSite(s: GameStateV2, target: ActTarget, view: SafetyView, o: ActOpts = {}): ActSite | undefined {
  if ('use' in target) return laneSite(s, target.use, view, o);
  const d = s.player.deployments.find((x) => x.id === target.deploymentId);
  if (!d || d.status === 'withdrawn') return undefined;
  if (d.channel !== 'internal') return productSite(s, d, view, o);
  if (!('versionId' in target)) return undefined;
  const v = versionById(s, target.versionId);
  if (!v || v.status === 'retired') return undefined;
  const layer = o.control ?? controlOn(d);
  const base = siteOf(s, d, v, target.usage);
  const restricted = isRestricted(d) || !!o.restrict;
  const site: Site = { ...base, scale: base.scale * (o.restrict && !isRestricted(d) ? RESTRICT : 1) };
  site.rd = view.rdShare(s); // UB-2: BELIEF reads the AI share of R&D labour as measured, not the true one
  const p = internalParts(s, view, d, v, layer, site.rd);
  site.contain = p.contain;
  return { d, v, site, usage: target.usage, layer, restricted, monitored: true, ...p };
}

function productSite(s: GameStateV2, d: Deployment, view: SafetyView, o: ActOpts): ActSite | undefined {
  const v = versionById(s, d.versionId);
  if (!v || v.status === 'retired') return undefined;
  // RD-P10: the main model's share of the player's served tokens (billed usage, which the player sees), not servingShare.
  const usage = view.usage(s, d, v);
  const layer = o.control ?? controlOn(d);
  const base = siteOf(s, d, v, usage);
  const restricted = isRestricted(d) || !!o.restrict;
  const contain = view.contain(s, v, layer);
  const site: Site = { ...base, scale: base.scale * (o.restrict && !isRestricted(d) ? RESTRICT : 1), contain };
  // SR-12: the product's monitor through the one monitor formula (watched share x flag rate x acted-on rate).
  const m = d.monitorId && d.channel !== 'open' ? view.productMonitor(s, d, layer) : undefined;
  const mon = m && m.watched > 0 ? m : undefined;
  const catchOf = (t: TraitId) => (mon ? (collusionTrait(t) ? mon.stopColl : mon.stop) : 0);
  return { d, v, site, usage, layer, restricted, monitored: !!mon, contain, monitor: mon?.stop ?? 0, human: 0, controlMiss: mon?.c.defer ?? 1, catchOf, monitorParts: mon };
}

function laneSite(s: GameStateV2, use: AgentUse, view: SafetyView, o: ActOpts): ActSite | undefined {
  const v = agentVersion(s, use);
  const d = liveInternal(s);
  if (!v || !d || v.status === 'retired') return undefined;
  const on = (s.player.split.routine + s.player.split.frontier) > 0 ? 1 : 0;
  const usage = laneUsage(s, use) * (v.id === d.versionId ? on : 1);
  const layer = o.control ?? controlOn(d);
  const restricted = isRestricted(d) || !!o.restrict;
  const rd = view.rdShare(s); // UB-2: BELIEF reads the AI share of R&D labour as measured, not the true one
  const p = internalParts(s, view, d, v, layer, rd);
  const site: Site = {
    internal: true, scale: usage * internalScale(s) * (restricted ? RESTRICT : 1), autonomy: autonomyOf(WORK_TYPES[USE_WORK[use]].H),
    afford: CHANNEL_AFFORD.internal, rd, contain: p.contain, wsl: s.player.security.wsl,
  };
  const monitored = !!monitorVersion(s, use);
  return { d, v, use, site, usage, layer, restricted, monitored, ...p, monitorParts: monitored ? view.useMonitor(s, use) : undefined };
}

function info(id: ActId) {
  const i = ACT_INFO[id];
  return { id, group: i?.group ?? 'misbehaviour', name: i?.name ?? id };
}

/** The trait acts (data DANGER_ACTS) at one site: E5's formula on the view's inputs. */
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
    const c = a.catchOf(t);
    const attempts = def.kappa * k.disposition * k.capability * chances * YEAR;
    const stopRate = 1 - (1 - k.block) * (1 - c);
    const [lo, hi] = range(x, view.traitSd(s, v, t), dispositionOf);
    out.push({
      ...info(t), per: 'year', x, wouldTry: k.disposition, wouldTryLo: lo, wouldTryHi: hi, domain: def.domain, level, theta: actTheta(s.hidden.timeline, def), ableTo: k.capability,
      chances, alpha: def.alpha, block: k.block, catch: c, stopRate, attempts, unstopped: attempts * (1 - stopRate), kappa: def.kappa,
    });
  }
  return out;
}

function covertRow(s: GameStateV2, id: CovertActId, r: CovertRead, per: 'year' | 'item'): ActRow {
  const def = COVERT_ACTS[id];
  const { t, level, x, lohi } = r;
  const k = per === 'year' ? YEAR : 1;
  return {
    ...info(id), per, x, wouldTry: t.disposition, wouldTryLo: lohi[0], wouldTryHi: lohi[1], domain: def.domain, level, theta: actTheta(s.hidden.timeline, def), ableTo: t.capability,
    chances: t.opportunity, alpha: def.alpha, block: t.block, catch: t.catch, stopRate: t.oversight, attempts: t.attempts * k, unstopped: t.rate * k, kappa: def.kappa,
  };
}

/** The covert, composite and escape rows of model v's internal work. */
function labRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v } = a;
  const out: ActRow[] = [covertRow(s, 'BACKDOOR', view.day(s, a, 'BACKDOOR'), 'year'), covertRow(s, 'HIDCOMP', view.day(s, a, 'HIDCOMP'), 'year')];
  // Item acts: safety sabotage when v runs the safety work; steering and successor steering on the R&D parts v does
  // (the largest part's terms; per-item probabilities do not add across parts).
  if (safetyAgentVersion(s, 'safetyRe')?.id === v.id) {
    const share = safetyFleet(s, 'safetyRe').aiShare;
    if (share > 0) out.push(covertRow(s, 'SAFSAB', view.item(s, v, 'SAFSAB', share, WORK_TYPES.SAF_EXP.H), 'item'));
  }
  const parts = view.rdParts(s).filter((p) => p.v.id === v.id).sort((x, y) => y.share - x.share);
  if (parts[0]) for (const id of ['STEER', 'SUCCSTEER'] as const) out.push(covertRow(s, id, view.item(s, v, id, parts[0].share, WORK_TYPES[parts[0].slot].H), 'item'));
  // The composite row: E9's exposure Mis * (1 - O_eff) * (1 + F) (control.ts exposureTerms on the view, with the Mis band).
  const c = exposureTerms(s, v, view);
  const { lo, hi } = view.mis(s, v);
  out.push({
    ...info('TAKEOVER'), per: 'exposure', x: c.mis, wouldTry: c.mis, wouldTryLo: lo, wouldTryHi: hi, level: view.level(s, v), theta: 0, ableTo: 1,
    chances: 1 + c.F, alpha: 1, block: c.oEff, catch: 0, stopRate: c.oEff, attempts: c.mis * (1 + c.F), unstopped: c.exposure,
  });
  // Copies itself out (E25's exfiltration hazard on v's fleet; BELIEF: estimates, measured CYBER, believed containment,
  // no backdoor reach the lab cannot see).
  const cyber = view.domainLevel(s, v, 'CYBER');
  const e = exfilTerms(s, v, view.exfil(s, v, a.contain));
  const stop = 1 - (1 - e.secBlock) * (1 - e.contain) * e.gate;
  const sdOf = (t: TraitId, k: number) => clamp01(view.trait(s, v, t) + k * Z90 * view.traitSd(s, v, t));
  const [elo, ehi] = [-1, 1].map((k) => sdOf('POWER', k) * (1 + 4 * sdOf('SCHEME', k)));
  out.push({
    ...info('EXFIL'), per: 'year', x: e.disposition, wouldTry: e.disposition, wouldTryLo: elo, wouldTryHi: ehi, domain: 'CYBER', level: cyber, theta: 10, ableTo: e.capability,
    chances: e.opportunity, alpha: 1, block: stop, catch: 0, stopRate: stop, attempts: (e.p > 0 ? e.p / ((1 - e.secBlock) * (1 - e.contain) * e.gate) : 0) * YEAR, unstopped: e.p * YEAR,
  });
  return out;
}

/** Misuse by people on a product (misuseHazards; BELIEF: measured levels and believed classifier strength). */
function misuseRows(s: GameStateV2, a: ActSite, view: SafetyView): ActRow[] {
  const { v, d } = a;
  const rows = misuseHazards(s, v, d, view.misuse(s, v));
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

/** SR-13: `guards` = the site's safeguard items in player terms (stop contribution, Slowdown, compute, people); with
 *  the monitor they make every row's Stop rate through one rule, 1 - Π (1 - stop_i) (safety/safeguards.ts). */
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
  return { site: a, rows, guards: safeguardLines(a.d, { block: a.contain, human: a.human, gapOom: gap, humanShare: a.site.internal ? 1 - a.site.rd : 0 }) };
}
