// Safety rework L5 (design/safety/SPEC-LEVERS.md §3.4, §6.1; CHOICES C5; task L5): the framework's minimum levels and its evidence.
// Guards, on constructed states (a rule fires when its line is moved to the floor, as a player could; nothing is played):
// (1) a triggered Critical bio rule raises a Standard product to Strict (hardened filter, the player's pick kept) and lowers it
//     back to Standard once the rule no longer asks; a pick of the player's own while raised clears the record; the AI staff is
//     raised by the training rule (Strict: control protocol, review) and lowered back the same way;
// (2) a hold exists only for missing evidence: with the evidence in no hold, and none ever names a level;
// (3) C5: the AI R&D Critical rule holds training until a concluded deep look of depth 2 (a depth-1 look is not enough), the
//     framework asks the look once and a concluded one ends the hold;
// (4) an external evaluation is queued when a model is ready and the framework asks it (the base rule's evaluator, or a
//     triggered Critical rule: independent evaluators when none is picked); none asked, none queued;
// (5) the evaluator choice: the government signs the testing agreement (the A1 action is gone); a rule's minimum can only be raised;
//     open weights are refused under a triggered deploy rule.
// Cost: a handful of actions and daily framework calls on the day-400 fixture (a few CPU-seconds). Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { act } from '../../src/engine/v2/core/loop';
import { ACTION_BY_ID } from '../../src/engine/v2/core/registry';
import { initialStaffRestraint, newProductRestraint, productItems, staffItems } from '../../src/engine/v2/core/restraint';
import { hasCommitment } from '../../src/engine/v2/actors/commitments';
import { openEval, releaseEvals } from '../../src/engine/v2/models/evals';
import { applyMinimums, askFrameworkLooks, frameworkDeployBlock, frameworkOf, refreshFramework } from '../../src/engine/v2/safety/framework';
import type { Deployment, GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const played = (): GameStateV2 => deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const dep = (s: GameStateV2) => s.player.deployments.find((d) => d.channel === 'api' && d.status === 'live')!;
const trigger = (s: GameStateV2, ruleId: string, on = true) => {
  const r = frameworkOf(s).rules.find((x) => x.id === ruleId)!;
  if (r.trigger.kind === 'capability') r.trigger.level = on ? -99 : 99;
  for (const v of s.player.models.versions) v.evals.suiteDay ??= 0;
};
const mainVersion = (s: GameStateV2, d: Deployment): ModelVersion => s.player.models.versions.find((v) => v.id === d.versionId)!;
const external = (v: ModelVersion) => { const k = Object.keys(v.evals.bench)[0]; if (k) v.evals.bench[k].by = 'evalIndep'; else v.evals.bench['x'] = { by: 'evalIndep' } as never; };

// (1) raise and lower.
{
  const s = played();
  const d = dep(s);
  d.restraint = newProductRestraint('standard');
  check(productItems(s, d.restraint).misuse === 'classifiers', '(1) setup: a Standard product filters with classifiers');
  trigger(s, 'bio-critical');
  check(applyMinimums(s).includes(d) && d.restraint.level === 'strict' && d.restraint.chosen?.level === 'standard' && productItems(s, d.restraint).misuse === 'hardened',
    '(1) a triggered Critical bio rule raises a Standard product to Strict (hardened filter), keeping the pick as chosen', JSON.stringify(d.restraint));
  check(applyMinimums(s).length === 0, '(1) the raise is written once (nothing changes the next day)');
  trigger(s, 'bio-critical', false);
  check(applyMinimums(s).includes(d) && d.restraint.level === 'standard' && d.restraint.chosen === undefined && productItems(s, d.restraint).misuse === 'classifiers',
    '(1) when no rule asks any more it is lowered back to the player\'s Standard', JSON.stringify(d.restraint));
  // A pick of the player's own while raised.
  trigger(s, 'bio-critical');
  applyMinimums(s);
  const ok = act(s, 'safety.restraint', { deploymentId: d.id, level: 'strict' });
  trigger(s, 'bio-critical', false);
  applyMinimums(s);
  check(!ok && d.restraint.level === 'strict' && d.restraint.chosen === undefined, '(1) picking Strict while raised is the player\'s own pick: it stays when the rule ends', ok ?? JSON.stringify(d.restraint));
  const below = act(s, 'safety.restraint', { deploymentId: d.id, level: 'light' });
  check(!below && d.restraint.level === 'light', '(1) with no rule asking, Light is free', below ?? '');
  trigger(s, 'bio-critical');
  applyMinimums(s);
  const refused = act(s, 'safety.restraint', { deploymentId: d.id, level: 'standard' });
  check(!!refused && /framework/i.test(refused) && d.restraint.level === 'strict', '(1) below the raised minimum is refused without the override', refused ?? 'not refused');
  // The AI staff.
  const t = played();
  t.player.safety.staff = initialStaffRestraint(); // Light with human review: no control protocol
  trigger(t, 'aird-critical');
  const was = t.player.safety.staff.level;
  applyMinimums(t);
  check(t.player.safety.staff.level === 'strict' && t.player.safety.staff.chosen?.level === was && staffItems(t).control !== 'off' && staffItems(t).review,
    '(1) the training rule raises the AI staff to Strict (control protocol, review)', JSON.stringify(t.player.safety.staff));
  trigger(t, 'aird-critical', false);
  applyMinimums(t);
  check(t.player.safety.staff.level === was && t.player.safety.staff.chosen === undefined, '(1) and lowers it back to the player\'s pick');
}

// (2) holds are for missing evidence only.
{
  const s = played();
  const d = dep(s);
  trigger(s, 'bio-critical');
  const held = refreshFramework(s).filter((h) => h.target === 'deploy' && h.depId === d.id);
  check(held.length >= 1 && held.every((h) => h.missing.length === 1 && /external evaluation/.test(h.missing[0])) && d.held !== undefined,
    '(2) a triggered Critical bio rule holds the product for the external evaluation it lacks (each model it sells), and for nothing else', JSON.stringify(held));
  for (const x of s.player.models.versions) external(x);
  const none = refreshFramework(s).filter((h) => h.target === 'deploy');
  check(none.length === 0 && d.held === undefined, '(2) with the evidence in there is no hold, whatever the product\'s level', JSON.stringify(none));
  const h = played();
  trigger(h, 'bio-high');
  check(refreshFramework(h).filter((x) => x.target === 'deploy').length === 0, '(2) a High rule asks only a level and the suite: no hold');
}

// (3) C5: a concluded deep look before training goes on.
{
  const s = played();
  const v = s.player.models.versions.find((x) => x.status !== 'retired' && x.evals.suiteDay !== undefined) ?? s.player.models.versions[0];
  trigger(s, 'aird-critical');
  for (const x of s.player.models.versions) external(x);
  s.player.safety.looks = []; s.player.safety.lookAsks = [];
  const h0 = refreshFramework(s).filter((h) => h.target === 'training');
  check(h0.length === 1 && h0[0].missing.length === 1 && /deep look/.test(h0[0].missing[0]), '(3) the AI R&D Critical rule holds training for the deep look it lacks (everything else met)', JSON.stringify(h0));
  askFrameworkLooks(s); askFrameworkLooks(s);
  const asks = s.player.safety.lookAsks.filter((a) => a.why === 'framework');
  check(asks.length === s.player.models.versions.filter((x) => x.status !== 'retired' && x.status !== 'rolledBack' && x.evals.suiteDay !== undefined).length && asks.every((a) => a.depth === 2 && a.traits.length > 0),
    '(3) the framework asks each model\'s look once, at depth 2, on the red-flag traits', JSON.stringify(asks.map((a) => [a.versionId, a.depth])));
  const done = (depth: number) => ({ id: `DL-x${depth}`, versionId: v.id, traits: ['SCHEME'], depth, why: ['framework'], severity: 0, refs: [], openDay: 0, work: 30, engineers: 0, aiShare: 0, before: {}, end: { day: 1, depth, readings: 1, footholds: 0, found: [], changes: [] } }) as unknown as GameStateV2['player']['safety']['looks'][number];
  for (const x of s.player.models.versions) if (x.id !== v.id) x.evals.suiteDay = undefined; // one model under the rule
  s.player.safety.looks = [done(1)];
  check(refreshFramework(s).some((h) => h.target === 'training'), '(3) a concluded depth-1 look is not enough for the Critical rule');
  s.player.safety.looks = [done(2)];
  check(!refreshFramework(s).some((h) => h.target === 'training'), '(3) a concluded depth-2 look ends the hold');
  s.player.safety.looks = [{ ...done(2), end: undefined }];
  check(refreshFramework(s).some((h) => h.target === 'training'), '(3) an open look is not evidence');
}

// (4) external evaluations are ordered by themselves.
{
  const ready = (s: GameStateV2) => { const v = mainVersion(s, dep(s)); v.status = 'ready'; v.evals.suiteDay ??= 0; return v; };
  const q = (s: GameStateV2, v: ModelVersion) => openEval(s, v.id, 'evalIndep') ?? openEval(s, v.id, 'evalGov');
  const a = played();
  const va = ready(a);
  frameworkOf(a).evaluator = 'none';
  releaseEvals(a);
  check(!q(a, va), '(4) no evaluator and no rule asking: no external evaluation is queued');
  frameworkOf(a).evaluator = 'independent';
  releaseEvals(a);
  check(openEval(a, va.id, 'evalIndep')?.by === 'evalIndep', '(4) an independent evaluator is queued when a model is ready');
  const g = played();
  const vg = ready(g);
  frameworkOf(g).evaluator = 'government';
  releaseEvals(g);
  check(openEval(g, vg.id, 'evalGov')?.by === 'evalGov', '(4) the government evaluator is queued when it is picked');
  const c = played();
  const vc = ready(c);
  frameworkOf(c).evaluator = 'none';
  trigger(c, 'bio-critical');
  releaseEvals(c);
  check(!!openEval(c, vc.id, 'evalIndep'), '(4) a triggered Critical rule has one ordered even with no evaluator picked (independent)');
  releaseEvals(c);
  check([...(c.player.models.evals ?? [])].filter((t) => t.versionId === vc.id && t.by !== 'self').length === 1, '(4) and only one');
}

// (5) the evaluator choice, the minimum edit, open weights.
{
  const s = played();
  check(!ACTION_BY_ID.has('A1') && !ACTION_BY_ID.has('safety.package'), '(5) the A1 pledge action and the package action are gone');
  const pre = hasCommitment(s, 'preDeployTesting');
  const bad = act(s, 'safety.frameworkEvals', { evaluator: 'nobody' });
  check(!!bad && frameworkOf(s).evaluator !== 'nobody' as never, '(5) an unknown evaluator is refused', bad ?? '');
  const ok = act(s, 'safety.frameworkEvals', { evaluator: 'government' });
  check(!ok && frameworkOf(s).evaluator === 'government' && hasCommitment(s, 'preDeployTesting') && !pre, '(5) picking the US government signs the testing agreement', ok ?? '');
  const lower = act(s, 'safety.frameworkRule', { ruleId: 'bio-critical', minLevel: 'standard' });
  const raise = act(s, 'safety.frameworkRule', { ruleId: 'bio-critical', minLevel: 'locked' });
  check(!!lower && !raise && frameworkOf(s).rules.find((r) => r.id === 'bio-critical')!.minLevel === 'locked', '(5) a rule\'s minimum can be raised, never lowered below its default', `${lower} / ${raise}`);
  const o = played();
  const v = mainVersion(o, dep(o));
  trigger(o, 'bio-high');
  check(/open weights carry no restraint/.test(frameworkDeployBlock(o, v, 'open') ?? ''), '(5) open weights are refused under a triggered deploy rule');
}

finish('frameworkmin');
