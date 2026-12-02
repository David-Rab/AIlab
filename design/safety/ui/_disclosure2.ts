// Probe for the SAFETY › Disclosure mockup v2: day900 fixture + CONSTRUCTED incidents (not from play: no fixture has any).
// Built with the engine's own pushIncident / setIncidentDisclosure / disclosureStep (as scripts/v2/tell.ts does), then read back
// through incidentView / tellControls / willDisclose / mustReport as the panels do.   npx tsx design/safety/ui/_disclosure2.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { makeCtx } from '../../../src/engine/v2/core/loop';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import { newIncidentId, pushIncident } from '../../../src/engine/v2/safety/common';
import { disclosureStep, setIncidentDisclosure } from '../../../src/engine/v2/safety/tell';
import * as E from '../../../src/engine/v2';
import type { GameStateV2, Incident } from '../../../src/engine/v2';

const g = deserialize(readFileSync(join(FIXTURE_DIR, 'day900.json'), 'utf8')) as GameStateV2;
const today = g.time.day;
const ctx = makeCtx(g);
const vs = g.player.models.versions;
const mk = (ago: number, vi: number, apparent: Incident['apparent'], severity: Incident['severity'], exposure: Incident['exposure'], dep?: string) => {
  const inc: Incident = { id: newIncidentId(g), day: today - ago, labId: 'player', versionId: vs[Math.min(vi, vs.length - 1)].id, trueSource: apparent, apparent, severity, exposure, status: 'open', ...(dep ? { deploymentId: dep } : {}) };
  pushIncident(g, inc);
  return inc;
};
const chan = (c: string) => g.player.deployments.find((d) => d.channel === c)?.id;
const A = mk(1, vs.length - 1, 'misuse', 4, 'customer', g.player.deployments.find((d) => d.channel !== 'internal')?.id); // must report, withheld, clock running
const B = mk(30, vs.length - 1, 'RH', 3, 'customer');                      // legal policy: disclosed by the step
const C = mk(45, vs.length - 2, 'PROXY', 5, 'public');                      // withheld past its deadline: covered up
const D = mk(60, vs.length - 2, 'misuse', 2, 'customer'); D.status = 'leaked'; D.public = { day: today - 40, how: 'leaked' };
const F = mk(10, vs.length - 1, 'RH', 1, 'internal'); F.publicTimerDays = 21;
void chan;
setIncidentDisclosure(g, ctx, A, 'no'); setIncidentDisclosure(g, ctx, C, 'no');
disclosureStep(g, ctx);

const iv = E.incidentView(g);
const t = E.tellControls(g);
const rows = g.player.safety.incidents.map((i) => {
  const d = iv.dots.find((x) => x.id === i.id)!;
  return { id: i.id, day: i.day, date: E.fmtDate(E.dateOf(g, i.day)), sev: i.severity, sevWord: d.word, model: d.model, act: E.apparentAct(i.apparent).act, trait: E.apparentAct(i.apparent).trait, where: d.where, status: i.status, exposure: i.exposure, disclose: i.disclose, will: E.willDisclose(g, i), must: E.mustReport(i), reportBy: i.reportBy, reportDate: i.reportBy !== undefined ? E.fmtDate(E.dateOf(g, i.reportBy)) : undefined, daysLeft: i.reportBy !== undefined ? Math.max(0, i.reportBy - today) : undefined, timer: i.publicTimerDays, public: i.public };
});
const out = { day: today, date: E.fmtDate(E.dateOf(g, today)), model: E.safetyModels(g)[0], rows, tell: t };
writeFileSync('design/safety/ui/disclosure2.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
