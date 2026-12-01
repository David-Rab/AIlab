// Incidents: the daily roll of the harmful acts, detection, public timers, exfiltration (V2-SPEC §3.5.10; MODEL-V3 §11.3).
// Owner: WS2.
//
// Every act's terms come from the one act function (acts.ts actRow; data/v2/danger.ts ACTS has the table, its sources and
// values):
//   attempts a_k = κ_k · disposition_k · capability_k · opportunity_k      per day, per (deployment or internal fleet)
//   rate_k       = a_k · (1 − stop_k),  stop_k = 1 − (1 − block_k)(1 − catch_k)  (stop.ts)
// Blocked attempts (containment, weight security on escape-like acts, a product's guard) leave no trace; caught ones are
// internal incidents the lab sees (a product's monitor, the internal monitors and human review); the rest are harm:
// customer or public incidents on products, silent ones inside the lab (`uncaughtInternal`). Severity rises with
// capability × opportunity per copy. Incidents are the main visible proxy of hidden traits: the player sees `apparent`
// and severity; `trueSource` stays hidden.
import { disclosureStep } from './responses';
import { approvalPush, PUBLIC } from '../world/public';
import { ACTS, drawSeverity, type ActId } from '../../../data/v2/danger';
import { bestPlayerVersion } from '../models/labs';
import type { Deployment, EngineSystem, GameStateV2, Incident, ModelVersion, RngLike, SystemCtx, TraitId } from '../types';
import { flagNum, newIncidentId, pushIncident, setFlag, versionById } from './common';
import { internalFleets } from '../departments/agents';
import { rollFleetCovert } from './covert';
import { footholdsStep } from './footholdDetection';
import { controlStep } from './control';
import { lawsInForce } from '../../../data/v2/laws';
import { trustPush, USGOV } from '../world/usgov';
import { misuseActs, siteOf, siteStop, stopActOf, traitActs, usageOf, type ActTerms } from './acts';
import { TRUTH } from './safetyView';
import { stopAt } from './stop';

/** Open (unresolved) incidents of the player, for WS4 events and WS5 headlines. */
export function openIncidents(s: GameStateV2): Incident[] {
  return s.player.safety.incidents.filter((i) => i.status === 'open' || i.status === 'investigating');
}

/**
 * One harmful act's row at one site. `h` = attempts per day that are not blocked (what the daily roll draws); `catch`
 * is applied when one fires. `sev` = the severity before rounding (floor + span · capability · A·F).
 */
export interface HazardRow {
  source: TraitId | 'misuse'; apparent: TraitId | 'misuse'; h: number; sev: number; domain?: 'BIO' | 'CYBER';
  /** The formula's terms (E11 danger readout; tests). */
  disposition: number; capability: number; opportunity: number; block: number;
}

/** One act's terms as the daily roll reads them: h = attempts that are not blocked. */
function hazardOf(t: ActTerms): HazardRow {
  const misuse = t.apparent === 'misuse';
  return { source: t.apparent, apparent: t.apparent, h: t.attempts * (1 - t.block), sev: t.sev, domain: misuse ? (ACTS[t.act].domain as 'BIO' | 'CYBER') : undefined, disposition: t.disposition, capability: t.capability, opportunity: t.opportunity, block: t.block };
}

/** The acts the incident system rolls at one site (TRUTH): the misbehaviour acts with attempts, and on a product the
 *  misuse acts that get through its guard (RD-P10: reach = model v's own served usage on d; restriction and Slowdown act
 *  through that usage, not again in the stop). */
function siteTerms(s: GameStateV2, d: Deployment, v: ModelVersion, usage: number, withCatch: boolean): ActTerms[] {
  const at = { v, ps: siteStop(s, d, v, TRUTH), site: siteOf(s, d, v, usage), d };
  return [...traitActs(s, at, TRUTH, withCatch).filter((t) => t.attempts > 0), ...misuseActs(s, at, TRUTH, withCatch)];
}

/** Catch probability of an act that got through the block: the stop function's caught part at the site (TRUTH). */
export function catchOf(s: GameStateV2, d: Deployment, v: ModelVersion, row: Pick<HazardRow, 'source' | 'apparent'>, ps = siteStop(s, d, v, TRUTH)): number {
  if (row.source === 'misuse') return 0;
  const t = row.source;
  return stopAt(ps, stopActOf(t as ActId, t)).caught;
}

/** Days until a customer incident goes public (§3.5.10): 14–60 d; SB 53 ≤ 15 d, RAISE ≤ 3 d. */
function publicTimer(s: GameStateV2, rng: RngLike): number {
  let t = Math.round(rng.range(14, 60));
  const law = lawsInForce(s);
  if (law.sb53) t = Math.min(t, 15);
  if (law.raise) t = Math.min(t, 3);
  return Math.max(2, t);
}

function fireIncident(s: GameStateV2, ctx: SystemCtx, rng: RngLike, v: ModelVersion, d: Deployment, row: HazardRow): void {
  const internal = d.channel === 'internal';
  const sev = drawSeverity(row, rng.float());
  // Oversight's catch factor (E5): inside the lab an act is seen only when caught (monitors, tools, human review); the
  // rest is silent harm. R6: a product's monitor catches model-behaviour incidents before customers see them; caught
  // ones stay internal. No monitor → no roll (the pre-R6 behaviour). J2 AG1: same-lineage monitors collude.
  if (internal && row.source !== 'misuse' && !rng.chance(catchOf(s, d, v, row))) {
    setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
    return;
  }
  const caught = !internal && row.source !== 'misuse' && !!d.monitorId && d.channel !== 'open' && rng.chance(catchOf(s, d, v, row));
  const exposure: Incident['exposure'] = internal || caught ? 'internal' : d.channel === 'consumer' || d.channel === 'open' ? 'public' : 'customer';
  const inc: Incident = {
    id: newIncidentId(s), day: ctx.day, labId: 'player', versionId: v.id, deploymentId: d.id,
    trueSource: row.source, apparent: row.apparent, severity: sev, exposure, status: 'open', responses: [],
  };
  if (exposure === 'customer') inc.publicTimerDays = publicTimer(s, rng);
  pushIncident(s, inc);
  const label = row.apparent === 'misuse' ? `${row.domain === 'BIO' ? 'Bio' : 'Cyber'} misuse` : `${row.apparent} incident`;
  ctx.log('incident', `${label} (severity ${sev}) on ${v.name}, ${d.channel}${caught ? ': caught by its monitor before customers saw it' : ''}.`, sev, inc.id);
  if (row.source === 'misuse' && sev === 5) {
    setFlag(s, 'sev5MisuseDay', ctx.day);
    setFlag(s, 'sev5MisuseKind', row.domain === 'BIO' ? 'bio' : 'cyber');
    trustPush(s, ctx, USGOV.misuseSev5, 'Severe misuse of your model');
  }
}

/** Discovery odds of a covered-up incident (§3.9.3): insiders only, 0.1 (0.05 with a whistleblower channel, which
 *  routes concerns inside). */
export function coverUpDiscovery(s: GameStateV2): number {
  return s.player.policies.whistleblowerChannel ? 0.05 : 0.1;
}

function tickTimers(s: GameStateV2, ctx: SystemCtx, rng: RngLike) {
  for (const inc of s.player.safety.incidents) {
    if (inc.publicTimerDays === undefined) continue;
    if (inc.status !== 'open' && inc.status !== 'investigating' && inc.status !== 'covered') {
      delete inc.publicTimerDays;
      continue;
    }
    inc.publicTimerDays -= 1;
    if (inc.publicTimerDays > 0) continue;
    delete inc.publicTimerDays;
    if (inc.status === 'covered') {
      if (rng.chance(coverUpDiscovery(s))) {
        inc.status = 'leaked';
        approvalPush(s, ctx, PUBLIC.coverupExposed + PUBLIC.leakedPerSeverity * inc.severity, 'Cover-up exposed: the incident leaks');
        ctx.log('alert', `Cover-up exposed: the incident on ${versionById(s, inc.versionId)?.name ?? 'a model'} leaks.`, 4, inc.id);
      } else inc.status = 'resolved';
    } else {
      inc.status = 'leaked';
      approvalPush(s, ctx, PUBLIC.leakedPerSeverity * inc.severity, 'An incident leaks');
      ctx.log('alert', `The incident on ${versionById(s, inc.versionId)?.name ?? 'a model'} goes public.`, Math.min(5, inc.severity + 1) as 1 | 2 | 3 | 4 | 5, inc.id);
    }
  }
}

/** Hazard rows of one model in one deployment (or one internal fleet at `usage`). */
export function deploymentRows(s: GameStateV2, d: Deployment, v: ModelVersion, usage: number): HazardRow[] {
  return siteTerms(s, d, v, usage, false).map(hazardOf);
}

/** Every act's attempt rate, oversight and harmful rate at one site: the formula's full readout (tests; E11's danger
 *  view). rate = attempts · (1 − oversight). Engine only (true traits). */
export interface DangerRow extends HazardRow { attempts: number; catch: number; oversight: number; rate: number }
export function dangerOf(s: GameStateV2, d: Deployment, v: ModelVersion, usage: number): DangerRow[] {
  return siteTerms(s, d, v, usage, true).map((t) => ({ ...hazardOf(t), attempts: t.attempts, catch: t.catch, oversight: t.oversight, rate: t.rate }));
}

/** Every (deployment, model, usage) the incident system rolls today: products and open releases once, the internal
 *  deployment once per internal fleet (R7). `visit` runs before the next site is computed. */
export function forEachIncidentSite(s: GameStateV2, visit: (d: Deployment, v: ModelVersion, usage: number) => void): void {
  for (const d of s.player.deployments) {
    if (d.status === 'withdrawn') continue;
    const v = versionById(s, d.versionId);
    if (!v || v.status === 'retired') continue;
    if (d.channel === 'open') {
      visit(d, v, usageOf(s, d));
      continue;
    }
    if (d.channel !== 'internal') {
      // RD-P10: every model serving the product (main, lineup, Chat's free tier) is a site of its own at its own usage.
      const by = d.servedBy ?? {};
      for (const id in by) {
        const mv = id === v.id ? v : versionById(s, id);
        if (!mv || mv.status === 'retired' || !(by[id] > 0)) continue;
        visit(d, mv, usageOf(s, d, mv));
      }
      continue;
    }
    // R7: the internal deployment carries every internal fleet. Each model running internal uses rolls with usage =
    // its share of internal agent compute (one fleet at usage 1 when every use runs the routine model, as before).
    for (const f of internalFleets(s)) {
      if (f.v.status === 'retired') continue;
      visit(d, f.v, f.v.id === v.id ? usageOf(s, d) * f.usage : f.usage);
    }
  }
}

/** incidents (80, daily): hazard per deployment × trait; detection and exposure timers; misuse. */
export const incidentsSystem: EngineSystem = {
  id: 'incidents', owner: 'WS2', cadence: 'daily', order: 80, system: 'safety',
  run(s, ctx) {
    const rng = ctx.rng('incidents');
    forEachIncidentSite(s, (d, v, usage) => {
      const rows = deploymentRows(s, d, v, usage);
      let H = 0;
      for (const r of rows) H += r.h;
      if (H <= 0 || !rng.chance(Math.min(0.5, H))) return;
      const row = rng.weighted(rows.map((r) => ({ item: r, weight: r.h })));
      fireIncident(s, ctx, rng, v, d, row);
    });
    // E7: covert acts of the internal fleets against the lab (backdoors, hidden compute); hash draws, so the incident
    // stream above is unchanged.
    rollFleetCovert(s, ctx);
    // E8: symptoms of hidden footholds (monitors, compute accounting, eval drift, model organisms); hash draws.
    footholdsStep(s, ctx);
    // E9: footholds grow once control is low; today's effective control (safety/control.ts).
    controlStep(s, ctx);
    // SR-18: the disclosure policy (or the incident's override) applies to new incidents the day they appear.
    disclosureStep(s, ctx);
    tickTimers(s, ctx, rng);
  },
};

/**
 * Containment at ASI of the player's internal fleet, for WS4's ASI resolution (§5.2 `Cont`): the containment part of the
 * takeover row's stop at the best model's internal place (TRUE). Engine only.
 */
export function containAtAsi(s: GameStateV2): number {
  const v = bestPlayerVersion(s);
  const d = s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn');
  return v && d ? stopAt(siteStop(s, d, v, TRUTH), stopActOf('TAKEOVER'), false).contain : 0;
}

