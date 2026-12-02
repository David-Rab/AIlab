import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8')) as any;
const f = (E as any).riskFamilies(s, 'V27');
console.log(JSON.stringify(f, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v).slice(0, 5000));
import { TRAIT_BY_ID } from '../../../src/data/v2/traits';
const v = (E as any).versionById(s, 'V27');
for (const fam of f) for (const t of fam.traits) {
  const e = (E as any).traitEvidence(s, v, t);
  console.log(fam.label, '|', TRAIT_BY_ID[t as keyof typeof TRAIT_BY_ID]?.name ?? t, '|', [e.est, e.lo, e.hi].map((x: number) => Math.round(x * 100)).join(' '), '| unk', (E as any).isUnknown(e.lo, e.hi));
}
