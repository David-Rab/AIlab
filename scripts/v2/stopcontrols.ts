// Safety rework L9 (design/safety/SPEC-LEVERS.md §6.2): the two stop controls. Guards:
// (1) pause frontier training: base and post runs pause; a distil run goes on; lifting resumes the paused runs; a framework
//     hold keeps holding after the player lifts the pause;
// (2) stop using a model: every deployment (main, lineup, watcher) and AI staff job (job, watcher) on the model moves to its
//     checkpoint, the model is shelved, a model with no checkpoint is refused;
// (3) the preview is the applied state: its revenue line equals the market read on the deployments the real apply leaves.
// Cost: a day-900 fixture and a few market reads (about 5 CPU-seconds). Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { ACTION_BY_ID } from '../../src/engine/v2/core/registry';
import { frontierPaused, runsSystem } from '../../src/engine/v2/models/runs';
import { trainingHeld } from '../../src/engine/v2/safety/framework';
import { productWatcher, setProductWatcher, setStaffWatcher, staffWatcher } from '../../src/engine/v2/safety/restraint';
import { previewDeployments } from '../../src/engine/v2/worldfx/productView';
import type { GameStateV2, TrainingRun } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const proto = deserialize(readFileSync(join(FIXTURE_DIR, 'day900.json'), 'utf8')); // a lab with products selling
const fresh = (): GameStateV2 => structuredClone(proto);
const run = (kind: TrainingRun['kind'], id: string) =>
  ({ id, kind, name: id, startDay: 0, flopNeeded: 1e40, flopDone: 0, poolShare: 0.1, cashCost: 0, predicted: {}, status: 'running' } as unknown as TrainingRun);

// (1) Pause frontier training.
{
  const s = fresh();
  s.player.models.runs = [run('base', 'B'), run('post', 'P'), run('distill', 'D')];
  const pv = ACTION_BY_ID.get('safety.pauseTraining')!.preview(s, {});
  check(pv.costs.length === 2 && pv.costs.every((l) => l.currency === 'leadDays' && l.amount === -7), '(1) the preview lists each running base / post run with its +7 days a week', JSON.stringify(pv.costs.map((l) => l.target)));
  check(act(s, 'safety.pauseTraining', {}) === undefined && trainingHeld(s) && frontierPaused(s), '(1) pausing sets the standing pause');
  const st = Object.fromEntries(s.player.models.runs.map((r) => [r.id, r.status]));
  check(st.B === 'paused' && st.P === 'paused' && st.D === 'running', '(1) base and post runs pause; a distil run goes on', JSON.stringify(st));
  runsSystem.run(s, makeCtx(s));
  check(s.player.models.runs.filter((r) => r.kind !== 'distill').every((r) => r.status === 'paused'), '(1) a day with the pause on leaves them paused');
  check(act(s, 'safety.pauseTraining', {}) !== undefined, '(1) pausing twice is refused');
  check(act(s, 'safety.pauseTraining', { on: false }) === undefined && !trainingHeld(s), '(1) lifting clears the pause');
  runsSystem.run(s, makeCtx(s));
  check(s.player.models.runs.every((r) => r.status === 'running'), '(1) lifting resumes the paused runs');
  const h = fresh();
  h.player.models.runs = [run('base', 'B')];
  act(h, 'safety.pauseTraining', {});
  h.player.safety.framework.holds.push({ ruleId: 'x', versionId: 'v', target: 'training', missing: [], since: 0 });
  act(h, 'safety.pauseTraining', { on: false });
  runsSystem.run(h, makeCtx(h));
  check(trainingHeld(h) && h.player.models.runs[0].status === 'paused', '(1) a framework hold still pauses after the player lifts the pause');
}

// (2) Stop using a model, (3) its preview is the applied state. The day-900 lab: the api product's model is the main model of every product and
// the internal deployment, its checkpoint is its parent, and a distilled tier (whose checkpoint is the main model) is in their lineups.
{
  const s = fresh();
  const api = s.player.deployments.find((d) => d.channel === 'api' && d.status === 'live')!;
  const vid = api.versionId;
  const cp = s.player.models.versions.find((v) => v.id === vid)!.parentVersionId!;
  const tier = api.lineup![0];
  for (const a of Object.values(s.player.agents)) a.versionId = vid;
  setStaffWatcher(s, 'capRoutine', vid);
  setProductWatcher(api, vid);
  const orig = structuredClone(s);
  const ext = s.player.deployments.filter((d) => d.status === 'live' && d.channel !== 'internal' && d.channel !== 'open');
  const pv = ACTION_BY_ID.get('safety.stopModel')!.preview(s, { versionId: vid });
  const rev = [...pv.costs, ...pv.gains].find((l) => l.currency === 'revenue');
  check(!!rev && rev.amount !== 0 && ext.length > 0, '(2) the preview carries the revenue change of the products', JSON.stringify(rev));
  check(act(s, 'safety.stopModel', { versionId: vid }) === undefined, '(2) the stop goes through');
  const live = s.player.deployments.filter((d) => d.status !== 'withdrawn');
  const usesLeft = live.filter((d) => d.versionId === vid || d.lineup?.includes(vid)).length + Object.values(s.player.agents).filter((a) => a.versionId === vid).length;
  check(usesLeft === 0 && staffWatcher(s, 'capRoutine') === cp && productWatcher(api) === cp, '(2) no deployment, lineup entry, AI staff job or watcher still uses the model');
  check(live.every((d) => d.versionId === cp) && Object.values(s.player.agents).every((a) => a.versionId === cp), '(2) all of them moved to the checkpoint');
  check(s.player.models.versions.find((v) => v.id === vid)!.status === 'rolledBack', '(2) the model is shelved');
  const pa = previewDeployments(orig, s.player.deployments, ext[0].id);
  const applied = Math.round((pa.totalAfter - pa.totalBefore) * 100) / 100;
  check(!!rev && applied === rev.amount, '(3) the previewed revenue change equals the market read on the applied deployments', `${rev?.amount} vs ${applied}`);
  check(act(s, 'safety.stopModel', { versionId: vid }) !== undefined, '(2) stopping a shelved model is refused');
  // A lineup entry moves too (and does not duplicate the main model when its checkpoint is already the main one).
  const l = fresh();
  check(act(l, 'safety.stopModel', { versionId: tier }) === undefined && l.player.deployments.filter((d) => d.status !== 'withdrawn').every((d) => !d.lineup?.includes(tier) && !d.lineup?.includes(d.versionId)), '(2) a lineup model is replaced by its checkpoint, never doubled with the main model');
  const root = { ...structuredClone(l.player.models.versions[0]), id: 'v-root', parentVersionId: undefined, status: 'ready' as const };
  l.player.models.versions.push(root);
  check(act(l, 'safety.stopModel', { versionId: root.id }) !== undefined, '(2) a model with no checkpoint is refused');
}

finish('stopcontrols');
