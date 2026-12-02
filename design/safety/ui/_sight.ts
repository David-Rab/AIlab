// Sight curve points (believed) for the mockups: npx tsx design/safety/ui/_sight.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
const s = deserialize(readFileSync(join(FIXTURE_DIR, process.argv[2] ?? 'day400.json'), 'utf8')) as any;
const c = E.sightCurve(s);
console.log(JSON.stringify(c.points.filter((p) => p.level >= 3 && p.level <= 9).map((p) => [p.level, Math.round(p.mean * 1000) / 1000])));
