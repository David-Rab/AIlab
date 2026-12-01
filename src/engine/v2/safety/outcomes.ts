// Outcomes by act kind (SPEC-HARM §2.5; CHOICES B2): the one place where a rolled act lands its consequence. The rolls
// (incidents.ts per site, covert.ts per item and per day, incidents.ts rollEscape) say WHAT happened to an attempt
// (blocked, caught or uncaught); this says what that does, by the act's kind:
//   kind          blocked   caught                                          uncaught
//   misbehaviour  nothing   internal incident (the monitor saw it)          product: customer/public incident; internal: counted, unseen
//   misuse        nothing   (no watchers)                                   customer/public incident (severity 5: usgov.ts reads it as state)
//   covert        nothing   internal incident + a sweep of the lineage      a foothold (backdoor, hidden compute, corrupted tool, steered
//                                                                           successor); STEER: a hidden count
//   escape        nothing   stopped in the act: internal severity 5, no copy   a hidden loose copy (a foothold); only its outbound traffic
//                                                                           gives it away (footholdDetection.ts), which starts the hunt
//   takeover      no roll (the end check, endings)
// Public incidents are state the world reads (world/public.ts reads `Incident.public`; usgov.ts each severity-5 misuse).
import { drawSeverity, type ActId, type ActKind, type CovertActId } from '../../../data/v2/danger';
import { lawsInForce } from '../../../data/v2/laws';
import { hash32 } from '../core/rng';
import { misalignment } from '../core/traitGraph';
import type { Deployment, Foothold, GameStateV2, Incident, ModelVersion, RngLike, SystemCtx, TraitId } from '../types';
import { flagNum, newIncidentId, pushIncident, setFlag } from './common';
import { alignOf } from './align';
import { ACT_FOOTHOLD, footholdFromAct, footholdFromEscape, sweepOnCaught } from './footholds';

/** What happened to a rolled act: no attempt, or an attempt blocked, caught, or got through. */
export type ActOutcome = 'none' | 'blocked' | 'caught' | 'uncaught';

/** Uniform in [0, 1) from the seed and a key (covert and escape draws never move a named RNG stream). */
export const covertDraw = (s: GameStateV2, key: string) => hash32(s.setup.seed, `covert:${key}`) / 4294967296;

/** Name of a covert act's hidden flag (`ws2.covert.<act>.<what>`): caught counts, STEER's steered stock. */
export const covertFlag = (act: CovertActId, k: string) => `covert.${act}.${k}`;

const WHAT: Record<CovertActId, string> = {
  SAFSAB: 'tampering with safety work caught (a rigged test reading, a sandbagged idea or a deep look); the honest result stands',
  STEER: 'a capability result built in toward the model\'s own ends was caught and rebuilt',
  SUCCSTEER: 'an attempt to write its dispositions into the next model\'s training was caught',
  BACKDOOR: 'a planted backdoor in the lab\'s infrastructure was caught and removed',
  HIDCOMP: 'a hidden compute reservation was caught and released',
};

/** One rolled act and where it happened. `sev` = the act's severity before rounding (floor + span · C · A · F), `uSev` its
 *  stochastic rounding. misbehaviour/misuse: the site `d` (+ `rng` for the public timer, `domain` for misuse); covert: the
 *  `act`, `ref` (the run of a steered successor) and `fleetH` (the fleet's compute hidden compute hides in). */
export interface ActLanding {
  kind: ActKind; outcome: ActOutcome; v: ModelVersion; apparent: TraitId | 'misuse'; sev: number; uSev: number;
  source?: TraitId | 'misuse'; d?: Deployment; domain?: 'BIO' | 'CYBER'; act?: CovertActId; ref?: string; fleetH?: number; rng?: RngLike;
}

/** An internal incident on model v (the monitors saw what it did: `act`), logged with what was caught. Undefined without a
 *  live internal deployment. */
export function recordInternalIncident(s: GameStateV2, ctx: SystemCtx, v: ModelVersion, source: TraitId | 'misuse', severity: Incident['severity'], what: string, act: ActId): Incident | undefined {
  const d = s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn');
  if (!d) return undefined;
  const inc: Incident = {
    id: newIncidentId(s), day: ctx.day, labId: 'player', versionId: v.id, deploymentId: d.id,
    trueSource: source, apparent: source, severity, act, exposure: 'internal', status: 'open', responses: [],
  };
  pushIncident(s, inc);
  ctx.log('incident', `${source} incident (severity ${severity}) on ${v.name}, internal: ${what}.`, severity, inc.id);
  return inc;
}

/** Days until a customer incident goes public (§3.5.10): 14–60 d; SB 53 ≤ 15 d, RAISE ≤ 3 d. */
function publicTimer(s: GameStateV2, rng: RngLike): number {
  let t = Math.round(rng.range(14, 60));
  const law = lawsInForce(s);
  if (law.sb53) t = Math.min(t, 15);
  if (law.raise) t = Math.min(t, 3);
  return Math.max(2, t);
}

/** Misbehaviour and misuse: caught → internal (a product's monitor saw it before customers); uncaught → customers or the
 *  public see it on a product (a public timer on customer ones; Chat and open weights are public at once), nobody inside
 *  the lab (counted, hidden). */
function landHarm(s: GameStateV2, ctx: SystemCtx, e: ActLanding, sev: Incident['severity']): Incident | undefined {
  const d = e.d;
  if (!d) return undefined;
  if (e.outcome === 'uncaught' && d.channel === 'internal' && e.kind !== 'misuse') {
    setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
    return undefined;
  }
  const inc = harmIncident(s, ctx, e, d, sev);
  pushIncident(s, inc);
  logHarm(ctx, e, d, inc);
  if (e.kind === 'misuse' && sev === 5) noteSev5Misuse(s, ctx, e);
  return inc;
}

/** The incident of a landed harm: internal when caught or on the internal deployment; else public on Chat and open
 *  weights, customer (with its public timer) on the rest. */
function harmIncident(s: GameStateV2, ctx: SystemCtx, e: ActLanding, d: Deployment, sev: Incident['severity']): Incident {
  const exposure: Incident['exposure'] = d.channel === 'internal' || e.outcome === 'caught' ? 'internal' : d.channel === 'consumer' || d.channel === 'open' ? 'public' : 'customer';
  const inc: Incident = {
    id: newIncidentId(s), day: ctx.day, labId: 'player', versionId: e.v.id, deploymentId: d.id,
    trueSource: e.source ?? e.apparent, apparent: e.apparent, severity: sev, act: harmAct(e), exposure, status: 'open', responses: [],
  };
  if (exposure === 'customer') inc.publicTimerDays = publicTimer(s, e.rng ?? ctx.rng('incidents'));
  return inc;
}

/** The act a landed harm shows: misuse by its domain; a misbehaviour act reads as its apparent trait (act id = trait). */
const harmAct = (e: ActLanding): ActId => (e.apparent === 'misuse' ? (e.domain === 'BIO' ? 'MISUSE_BIO' : 'MISUSE_CYBER') : (e.apparent as ActId));

/** The log line of a landed harm (a product's monitor catching it before customers says so). */
function logHarm(ctx: SystemCtx, e: ActLanding, d: Deployment, inc: Incident): void {
  const label = e.apparent === 'misuse' ? `${e.domain === 'BIO' ? 'Bio' : 'Cyber'} misuse` : `${e.apparent} incident`;
  const seen = e.outcome === 'caught' && d.channel !== 'internal' ? ': caught by its monitor before customers saw it' : '';
  ctx.log('incident', `${label} (severity ${inc.severity}) on ${e.v.name}, ${d.channel}${seen}.`, inc.severity, inc.id);
}

/** A severity-5 misuse: its day and domain (the endings read them). */
function noteSev5Misuse(s: GameStateV2, ctx: SystemCtx, e: ActLanding): void {
  setFlag(s, 'sev5MisuseDay', ctx.day);
  setFlag(s, 'sev5MisuseKind', e.domain === 'BIO' ? 'bio' : 'cyber');
}

/** Covert acts: caught → an internal incident and a sweep for the lineage's hidden footholds of that kind; uncaught → a
 *  foothold (created or grown), STEER keeps its hidden count in flags. */
function landCovert(s: GameStateV2, ctx: SystemCtx, e: ActLanding, sev: Incident['severity']): Foothold | undefined {
  const act = e.act;
  if (!act) return undefined;
  if (e.outcome === 'caught') {
    setFlag(s, covertFlag(act, 'caught'), flagNum(s, covertFlag(act, 'caught')) + 1);
    recordInternalIncident(s, ctx, e.v, e.apparent, sev, WHAT[act], act);
    sweepOnCaught(s, ctx, act, e.v, `${act}:${ctx.day}:${e.uSev}`, (k) => covertDraw(s, k));
    return undefined;
  }
  setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
  if (ACT_FOOTHOLD[act]) return footholdFromAct(s, ctx.day, act, e.v, sev, e.ref, e.fleetH);
  setFlag(s, covertFlag(act, 'n'), flagNum(s, covertFlag(act, 'n')) + 1);
  setFlag(s, covertFlag(act, 'sev'), flagNum(s, covertFlag(act, 'sev')) + sev);
  return undefined;
}

/** Escape (CHOICES B2): caught → stopped in the act (an internal severity-5 incident, no copy); uncaught → a hidden loose
 *  copy outside the lab. */
function landEscape(s: GameStateV2, ctx: SystemCtx, e: ActLanding, sev: Incident['severity']): Foothold | undefined {
  if (e.outcome === 'caught') {
    recordInternalIncident(s, ctx, e.v, e.apparent, sev, 'a copy of the model was stopped as it tried to leave', 'EXFIL');
    return undefined;
  }
  return footholdFromEscape(s, ctx.day, e.v, misalignment(alignOf(s, e.v.id).traitsTrue));
}

/** Land a rolled act's consequence by its kind. Blocked and none leave nothing; the takeover row has no roll (the end
 *  check, endings). Returns the incident (misbehaviour, misuse) or foothold (covert, escape) it left. */
export function landOutcome(s: GameStateV2, ctx: SystemCtx, e: ActLanding): Incident | Foothold | undefined {
  if (e.outcome === 'none' || e.outcome === 'blocked') return undefined;
  const sev = drawSeverity({ sev: e.sev }, e.uSev);
  switch (e.kind) {
    case 'misbehaviour': case 'misuse': return landHarm(s, ctx, e, sev);
    case 'covert': return landCovert(s, ctx, e, sev);
    case 'escape': return landEscape(s, ctx, e, sev);
    case 'takeover': return undefined;
  }
}
