// Safety rework L11 (design/safety/SPEC-LEVERS.md §5.4; src/engine/v2/safety/alerts.ts): the alert channel, an alert only when a decision is due.
// Guards, on constructed states (day-400 fixture; nothing is played): (1) each kind fires ONCE per (kind, subject) however many times the
// step runs, keeps its day while it lasts and ends when its condition ends: a framework training hold (ends with the concluded look; the
// player's own pause is no alert), a product hold (one per product; none while its external evaluations are already running; none once
// they are in), a must-report incident that will go unreported (N days left; ends reported or covered), hidden-goal evidence on a model
// that runs (ends when the player opens Safeguards or the evidence clears), a loose copy (ends with the hunt chosen); (2) a framework level
// raise, a look ending with no hidden-goal evidence and an automatic environment fix raise no alert and write no alert-level log line.
// Cost: a few calls on the day-400 fixture (about 2 CPU-seconds). Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { queueEval } from '../../src/engine/v2/models/evals';
import { alertsStep } from '../../src/engine/v2/safety/alerts';
import { alignOf } from '../../src/engine/v2/safety/align';
import { priorBelief } from '../../src/engine/v2/safety/beliefs';
import { newIncidentId, pushIncident } from '../../src/engine/v2/safety/common';
import { rulesAndRestraint } from '../../src/engine/v2/safety/daily';
import { applyMinimums, externalEvaluator, frameworkOf, refreshFramework, setTrainingPause } from '../../src/engine/v2/safety/framework';
import { disclosureStep, noteHiddenGoal } from '../../src/engine/v2/safety/tell';
import type { GameStateV2, Incident, ModelVersion, SafetyAlertKind } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const proto = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const played = (): GameStateV2 => structuredClone(proto);
const dep = (s: GameStateV2) => s.player.deployments.find((d) => d.channel === 'api' && d.status === 'live')!;
const trigger = (s: GameStateV2, ruleId: string, on = true) => {
  const r = frameworkOf(s).rules.find((x) => x.id === ruleId)!;
  if (r.trigger.kind === 'capability') r.trigger.level = on ? -99 : 99;
  for (const v of s.player.models.versions) v.evals.suiteDay ??= 0;
};
const external = (v: ModelVersion) => { const k = Object.keys(v.evals.bench)[0]; if (k) v.evals.bench[k].by = 'evalIndep'; else v.evals.bench['x'] = { by: 'evalIndep' } as never; };
/** Run the step twice (to show it raises once) and return today's alerts of one kind. */
const alerts = (s: GameStateV2, kind: SafetyAlertKind) => { alertsStep(s); alertsStep(s); return s.player.safety.alerts.filter((a) => a.kind === kind); };

// (1a) frontier training held by a rule: once, ends with the evidence; the player's own pause is no alert.
{
  const s = played();
  setTrainingPause(s, true);
  refreshFramework(s);
  check(alerts(s, 'holdTraining').length === 0 && s.player.safety.alerts.length === 0, '(1) your own pause of training raises no alert');
  setTrainingPause(s, false);
  trigger(s, 'aird-critical');
  for (const v of s.player.models.versions) external(v);
  s.player.safety.looks = []; s.player.safety.lookAsks = [];
  refreshFramework(s);
  const a = alerts(s, 'holdTraining');
  check(a.length === 1 && a[0].tab === 'framework' && /deep look/.test(a[0].text), '(1) a training hold for a missing look is one alert, linked to Framework', JSON.stringify(a));
  s.time.day += 5;
  const a2 = alerts(s, 'holdTraining');
  check(a2.length === 1 && a2[0].since === a[0].since, '(1) it keeps its day while it lasts (one alert per kind and subject)');
  const v = s.player.models.versions.find((x) => x.evals.suiteDay !== undefined && x.status !== 'retired')!;
  s.player.safety.looks = [{ id: 'DL-x', versionId: v.id, traits: ['SCHEME'], depth: 2, why: ['framework'], severity: 0, refs: [], openDay: 0, work: 30, engineers: 0, aiShare: 0, before: {}, end: { day: 1, depth: 2, readings: 1, footholds: 0, found: [], changes: [] } } as never];
  for (const x of s.player.models.versions) if (x.id !== v.id) x.evals.suiteDay = undefined;
  refreshFramework(s);
  check(alerts(s, 'holdTraining').length === 0, '(1) it ends when the hold is released');
}

// (1b) a live product held: one per product; none while its external evaluations run; ends when they are in.
{
  const s = played();
  const d = dep(s);
  trigger(s, 'bio-critical');
  refreshFramework(s);
  const held = frameworkOf(s).holds.filter((h) => h.target === 'deploy' && h.depId === d.id);
  const a = alerts(s, 'holdProduct').filter((x) => x.subject === d.id);
  check(held.length >= 1 && a.length === 1 && a[0].tab === 'framework', '(1) a product held for an evaluation it lacks is ONE alert however many models it sells', `${held.length} holds, ${a.length} alerts`);
  for (const h of held) queueEval(s, s.player.models.versions.find((v) => v.id === h.versionId)!, 'full', externalEvaluator(s), 'order');
  check(alerts(s, 'holdProduct').filter((x) => x.subject === d.id).length === 0, '(1) a hold waiting only on evaluations already running is no alert');
  for (const v of s.player.models.versions) external(v);
  refreshFramework(s);
  check(alerts(s, 'holdProduct').length === 0, '(1) it ends when the evidence is in');
}

// (1c) a must-report incident that will go unreported.
{
  const s = played();
  const ctx = makeCtx(s);
  const v = s.player.models.versions[0];
  const inc: Incident = { id: newIncidentId(s), day: s.time.day, labId: 'player', versionId: v.id, trueSource: 'RH', apparent: 'RH', severity: 4, exposure: 'customer', status: 'open' };
  pushIncident(s, inc);
  const must = inc.reportBy !== undefined;
  check(must && alerts(s, 'unreported').length === 0, '(1) under the legal policy a must-report incident is reported at once: no alert');
  s.player.safety.disclosure = 'none';
  const a = alerts(s, 'unreported');
  check(must && a.length === 1 && a[0].tab === 'disclosure' && new RegExp(`${inc.reportBy! - s.time.day} d left`).test(a[0].text), '(1) under policy none it is one alert with the days left, linked to Tell', JSON.stringify(a));
  s.time.day = inc.reportBy! - 1;
  disclosureStep(s, ctx);
  const a2 = alerts(s, 'unreported');
  check(a2.length === 1 && /1 d left/.test(a2[0].text) && a2[0].sev === 'bad' && a2[0].since === a[0].since, '(1) the days left count down in the same alert', JSON.stringify(a2));
  s.time.day = inc.reportBy!;
  disclosureStep(s, ctx);
  check(inc.status === 'covered' && alerts(s, 'unreported').length === 0, '(1) it ends when the deadline passes');
  const t = played();
  t.player.safety.disclosure = 'none';
  const inc2: Incident = { ...inc, id: newIncidentId(t), versionId: t.player.models.versions[0].id, day: t.time.day };
  pushIncident(t, inc2);
  alertsStep(t);
  inc2.disclose = 'yes';
  disclosureStep(t, makeCtx(t));
  check(alerts(t, 'unreported').length === 0, '(1) it ends when you disclose');
}

// (1d) hidden-goal evidence on a model you run: ends when the player opens Safeguards, or when the evidence is cleared.
{
  const s = played();
  const ctx = makeCtx(s);
  const v = s.player.models.versions.find((x) => s.player.deployments.some((d) => d.versionId === x.id && d.status === 'live'))!;
  alignOf(s, v.id).beliefs.SCHEME = priorBelief(0.25, 'prior', 0.2, 0.06);
  noteHiddenGoal(s, ctx, v.id);
  check(alerts(s, 'hiddenGoal').length === 0, '(2) a look that ends with no hidden-goal evidence raises no alert');
  alignOf(s, v.id).beliefs.SCHEME = { ...alignOf(s, v.id).beliefs.SCHEME!, est: 0.6, sd: 0.05 };
  noteHiddenGoal(s, ctx, v.id);
  const a = alerts(s, 'hiddenGoal');
  check(a.length === 1 && a[0].tab === 'safeguards', '(1) hidden-goal evidence on a model you run is one alert, linked to Safeguards', JSON.stringify(a));
  const c = structuredClone(s);
  alignOf(c, v.id).beliefs.SCHEME = { ...alignOf(c, v.id).beliefs.SCHEME!, est: 0.2 };
  check(alerts(c, 'hiddenGoal').length === 0, '(1) it ends when the evidence is cleared');
  s.tagSeen = { 'safety.safeguards': s.time.day };
  check(alerts(s, 'hiddenGoal').length === 0, '(1) it ends when the player opens it');
}

// (1e) a copy is loose.
{
  const s = played();
  s.player.security.loose = { day: s.time.day, versionId: s.player.models.versions[0].id, mis: 0.3 };
  delete s.player.security.hunt;
  const a = alerts(s, 'copyLoose');
  check(a.length === 1 && a[0].sev === 'bad', '(1) a loose copy with no hunt chosen is one alert', JSON.stringify(a));
  s.player.security.hunt = 'loud';
  check(alerts(s, 'copyLoose').length === 0, '(1) it ends when the hunt is chosen');
}

// (2) a framework level raise and an automatic fix raise no alert and no alert-level line.
{
  const s = played();
  const ctx = makeCtx(s);
  const log0 = s.log.length;
  trigger(s, 'bio-critical');
  for (const v of s.player.models.versions) external(v);
  const raised = applyMinimums(s, ctx);
  check(raised.length > 0 && s.player.safety.alerts.length === 0 && alerts(s, 'holdProduct').length === 0, '(2) a framework level raise raises no alert', `${raised.length} raised`);
  const v = s.player.models.versions.find((x) => x.build)!;
  s.player.safety.incidents.push({ id: 'IL11-0', day: s.time.day, labId: 'player', versionId: v.id, trueSource: 'RH', apparent: 'RH', severity: 2, exposure: 'customer', status: 'open' });
  s.player.finance.cash = 50;
  rulesAndRestraint(s, ctx);
  alertsStep(s);
  check(s.player.safety.incidents.some((i) => i.fix) && s.player.safety.alerts.length === 0, '(2) an automatic environment fix raises no alert', JSON.stringify(s.player.safety.alerts));
  check(!s.log.slice(log0).some((l) => l.kind === 'alert'), '(2) no safety line is written at the alert level');
}

finish('alerts');
