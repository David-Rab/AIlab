import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8')) as any;
const id = E.safetyModels(s)[0]?.id;
const rt = E.riskTableOf(s, id)!;
console.log(JSON.stringify(E.actReadouts(rt.table), null, 1));
