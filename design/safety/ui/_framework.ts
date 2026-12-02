import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
import { stopPreview } from '../../../src/engine/v2/core/stopView';
const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8')) as any;
const r = (o: unknown): unknown => typeof o === 'number' ? Math.round(o * 1000) / 1000 : Array.isArray(o) ? o.map(r) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r(v)])) : o;
console.log(JSON.stringify(r({ rows: E.frameworkRuleRows(s, 'V27'), stop27: stopPreview(s, 'V27'), stop20: stopPreview(s, 'V20') }), null, 1));
