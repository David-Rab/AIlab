// Safety rework L9 (design/safety/SPEC-LEVERS.md §6.2): the two stop controls. Guards:
// (1) pause frontier training: base and post runs pause; a distil run goes on; lifting resumes the paused runs; a framework
//     hold keeps holding after the player lifts the pause;
// (2) stop using a model: every deployment (main, lineup, watcher) and AI staff job (job, watcher) on the model moves to its
//     checkpoint, the model is shelved, a model with no checkpoint is refused;
// (3) the preview is the applied state: its revenue line equals the market read on the deployments the real apply leaves.
// Cost: a newGame and a few market reads (about 5 CPU-seconds). Tier: quick and full.
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { ACTION_BY_ID } from '../../src/engine/v2/core/registry';
import { frontierPaused, runsSystem } from '../../src/engine/v2/models/runs';
import { trainingHeld } from '../../src/engine/v2/safety/framework';
import { setStaffWatcher, staffWatcher } from '../../src/engine/v2/safety/restraint';
import { previewDeployments } from '../../src/engine/v2/worldfx/productView';
import type { GameStateV2, ModelVersion, TrainingRun } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const proto = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium', tutorial: false }));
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

// (2) Stop using a model, (3) its preview is the applied state.
{
  const s = fresh();
  const base = s.player.models.versions.find((v) => v.status !== 'retired' && !v.parentVersionId)!;
  const child: ModelVersion = { ...structuredClone(base), id: 'v-child', name: 'Child', parentVersionId: base.id, status: 'deployed' };
  s.player.models.versions.push(child);
  for (const d of s.player.deployments) if (d.status !== 'withdrawn') d.versionId = child.id;
  const ext = s.player.deployments.filter((d) => d.status === 'live' && d.channel !== 'internal' && d.channel !== 'open');
  if (ext[0]) ext[0].lineup = [child.id];
  for (const a of Object.values(s.player.agents)) a.versionId = child.id;
  setStaffWatcher(s, 'capRoutine', child.id);
  const orig = structuredClone(s);
  const pv = ACTION_BY_ID.get('safety.stopModel')!.preview(s, { versionId: child.id });
  const rev = [...pv.costs, ...pv.gains].find((l) => l.currency === 'revenue');
  check(!!rev && ext.length > 0, '(2) the preview carries the revenue change of the products', JSON.stringify(rev));
  check(act(s, 'safety.stopModel', { versionId: child.id }) === undefined, '(2) the stop goes through');
  const usesLeft = s.player.deployments.filter((d) => d.status !== 'withdrawn' && (d.versionId === child.id || d.lineup?.includes(child.id))).length
    + Object.values(s.player.agents).filter((a) => a.versionId === child.id).length;
  check(usesLeft === 0 && staffWatcher(s, 'capRoutine') === base.id, '(2) no deployment, lineup entry, AI staff job or watcher still uses the model');
  check(s.player.deployments.filter((d) => d.status !== 'withdrawn').every((d) => d.versionId === base.id) && Object.values(s.player.agents).every((a) => a.versionId === base.id), '(2) all of them moved to the checkpoint');
  check(child.status === 'rolledBack', '(2) the model is shelved');
  if (rev && ext[0]) {
    const pa = previewDeployments(orig, s.player.deployments, ext[0].id);
    const applied = Math.round((pa.totalAfter - pa.totalBefore) * 100) / 100;
    check(applied === rev.amount, '(3) the previewed revenue change equals the market read on the applied deployments', `${rev.amount} vs ${applied}`);
  }
  const root = s.player.models.versions.find((v) => !v.parentVersionId && v.status !== 'retired')!;
  check(act(s, 'safety.stopModel', { versionId: root.id }) !== undefined, '(2) a model with no checkpoint is refused');
}

finish('stopcontrols');
