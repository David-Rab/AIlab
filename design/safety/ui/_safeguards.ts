import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../../src/engine/v2/core/save';
import { FIXTURE_DIR } from '../../../scripts/v2/lib';
import * as E from '../../../src/engine/v2';
import { restraintLevels } from '../../../src/engine/v2/core/restraintView';
import { deploymentLevel } from '../../../src/engine/v2/core/restraint';
import { restrainDeployment } from '../../../src/engine/v2/safety/restrain';
const s: any = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const ids = ['staff', ...s.player.deployments.filter((d: any) => d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open').map((d: any) => d.id)];
const out = ids.map((id: string) => {
  const d: any = restrainDeployment(s, id);
  const lv = restraintLevels(s, id)!;
  return { id, channel: d.channel, version: E.versionById(s, d.versionId)?.name, lineup: d.lineup?.length ?? 0, met: deploymentLevel(d, s)?.label,
    levels: lv.map((p) => ({ label: p.label, current: p.current, stop: Object.fromEntries(Object.entries(p.stop).map(([k, v]: any) => [k, v && [v.lo, v.hi]])), slowdown: p.slowdown, computeShare: p.computeShare, h100e: p.computeH100e, people: p.people, oom: p.capabilityOom, risk: p.risk, below: p.below })) };
});
const dv = (() => { try { return Object.keys(E).filter((k) => /danger|unstopped/i.test(k)); } catch { return []; } })();
console.log(JSON.stringify({ out, dv }, null, 1));
writeFileSync('design/safety/ui/_safeguards.json', JSON.stringify(out, null, 1));
