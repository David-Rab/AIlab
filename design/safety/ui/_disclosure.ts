// Probe for the SAFETY › Disclosure mockup. npx tsx design/safety/ui/_disclosure.ts [fixture.json]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
import { ACTS } from '../../../src/data/v2/danger';
import type { GameStateV2 } from '../../../src/engine/v2';

const files = process.argv[2] ? [process.argv[2]] : ['day400.json', 'day900.json', 'start-breakaway-day400.json', 'start-safety-day400.json'];
for (const f of files) {
  const s = deserialize(readFileSync(join(FIXTURE_DIR, f), 'utf8')) as GameStateV2;
  const incs = s.player.safety.incidents;
  console.error(f, 'day', s.time.day, E.fmtDate(E.dateOf(s, s.time.day)), 'incidents', incs.length);
  if (process.argv[2]) {
    const iv = E.incidentView(s);
    console.log(JSON.stringify({
      day: s.time.day, date: E.fmtDate(E.dateOf(s, s.time.day)), tell: E.tellControls(s),
      rows: incs.map((i) => ({ id: i.id, day: i.day, date: E.fmtDate(E.dateOf(s, i.day)), sev: i.severity, model: E.versionById(s, i.versionId)?.name, apparent: i.apparent, act: i.act, actName: i.act ? (ACTS as any)[i.act]?.name : undefined, apparentAct: E.apparentAct(i.apparent), exposure: i.exposure, status: i.status, disclose: i.disclose, reportBy: i.reportBy, reportDate: i.reportBy !== undefined ? E.fmtDate(E.dateOf(s, i.reportBy)) : undefined, willDisclose: E.willDisclose(s, i), must: E.mustReport(i), public: i.public, where: iv.dots.find((d) => d.id === i.id)?.where })),
      disclosable: s.player.safety.disclosable, results: s.player.safety.results.length,
    }, null, 1));
  }
}
