// Mockup data for the SAFETY UI rework: player-visible numbers on a fixture, via the selectors the panels call.
// Run from the worktree root: npx tsx design/safety/ui/_data.ts [day400.json] > design/safety/ui/data400.json
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
import type { GameStateV2 } from '../../../src/engine/v2';

const s = deserialize(readFileSync(join(FIXTURE_DIR, process.argv[2] ?? 'day400.json'), 'utf8')) as GameStateV2;
const r3 = (o: unknown): unknown => typeof o === 'number' ? Math.round(o * 10000) / 10000 : Array.isArray(o) ? o.map(r3)
  : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, r3(v)])) : o;
const T = <X>(f: () => X): X | string => { try { return f(); } catch (e) { return 'ERR ' + String(e).slice(0, 200); } };
const models = E.safetyModels(s);
const id = models[0]?.id;
const v = E.versionById(s, id);
const run = s.player.models.runs.find((r) => r.status === 'running' || r.status === 'paused');
const out = {
  day: s.time.day, models,
  sight: T(() => { const c = E.sightCurve(s); return { L: c.L, pts: c.points.filter((_, i) => i % 4 === 0) }; }),
  measuredL: T(() => E.measuredLOf(s, v)),
  runBand: run ? E.runBand(s, run) : undefined, run: run && { kind: run.kind, status: run.status, post: (run as any).post, design: (run as any).design },
  gaps: T(() => E.sightGaps(s)),
  harm: T(() => { const rt = E.riskTableOf(s, id); return rt && E.unstoppedBySeverity(rt.table); }),
  sv: T(() => { const x = E.safetyView(s) as any; return { framework: x.framework, keys: Object.keys(x) }; }),
  footholds: T(() => E.footholdView(s)),
  safetyState: T(() => { const sf = (s.player as any).safety; return Object.fromEntries(Object.entries(sf ?? {}).map(([k, val]) => [k, Array.isArray(val) ? `[${val.length}]` : typeof val === 'object' ? Object.keys(val ?? {}).slice(0, 12) : val])); }),
  deployments: s.player.deployments.map((d: any) => ({ id: d.id, channel: d.channel, status: d.status, versionId: d.versionId, restraint: d.restraint, name: d.name })),
  methods: T(() => E.ownedMethods ? (E as any).ownedMethods(s) : 'n/a'),
};
console.log(JSON.stringify(r3(out), null, 1));
