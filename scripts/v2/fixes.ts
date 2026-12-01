// Safety rework L8 (design/safety/SPEC-LEVERS.md §5.1): automatic fixes after incidents. Guards:
// (1) an incident of RH or PROXY queues ONE hardening pass on the RL family with the most gameable tasks among those the
//     model's post-training used, paying the suite verb's cash; the log line and the incident carry it;
// (2) a second incident while it is queued, one within 90 days of a finished pass, and one at the family's floor queue
//     none (the incident records why); after the 90 days a pass is queued again;
// (3) an incident of another cause queues nothing;
// (4) a new run plan lists every owned method (no policy, no required list);
// (5) the daily safety step runs the fixes (rulesAndRestraint).
// The foothold removal (a located backdoor removed with the stated downtime, waiting for engineers) is checked in footholds.ts.
// Cost: one day-400 fixture and a few calls (about 2 CPU-seconds). Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENV_FIX } from '../../src/data/v2/suites';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { completeSuiteWork, exploitFloor, queuedSuiteWork, suiteWorkCost } from '../../src/engine/v2/models/suites';
import { rulesAndRestraint } from '../../src/engine/v2/safety/daily';
import { automaticFixes } from '../../src/engine/v2/safety/fixes';
import { methodsFromParam, ownedMethods } from '../../src/engine/v2/safety/methods';
import type { GameStateV2, Incident, RLFamily, TraitId } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const proto = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));

/** The day-400 lab with a model that trained on math and swe, math the more gameable; computerUse is more gameable still but unused. */
function lab(): { s: GameStateV2; vid: string } {
  const s = structuredClone(proto);
  const v = s.player.models.versions.find((x) => x.build)!;
  v.build!.rlW = { math: 0.5, swe: 0.5 };
  const suites = (s.player.suites ??= {});
  for (const f of ['math', 'swe', 'computerUse'] as RLFamily[]) suites[f] ??= { exploit: 0.5, expertT: 1, tasks: 1, builds: 1, hardenings: 0 };
  suites.math!.exploit = 0.5;
  suites.swe!.exploit = 0.3;
  suites.computerUse!.exploit = 0.9;
  for (const f of ['math', 'swe', 'computerUse'] as RLFamily[]) delete suites[f]!.hardenedDay;
  s.player.build.queue = s.player.build.queue.filter((it) => it.kind !== 'suite');
  s.player.finance.cash = 50;
  return { s, vid: v.id };
}
let n = 0;
const incident = (s: GameStateV2, vid: string, trait: TraitId): Incident => {
  const inc: Incident = { id: `IL8-${n++}`, day: s.time.day, labId: 'player', versionId: vid, trueSource: trait, apparent: trait, severity: 2, exposure: 'customer', status: 'open' };
  s.player.safety.incidents.push(inc);
  return inc;
};
const harden = (s: GameStateV2, f: RLFamily) => s.player.build.queue.filter((it) => it.kind === 'suite' && it.ref === `${f}:harden`).length;
const hardenAll = (s: GameStateV2) => s.player.build.queue.filter((it) => it.kind === 'suite' && it.ref.endsWith(':harden')).length;

// (1) RH queues one pass on the right family and pays for it.
{
  const { s, vid } = lab();
  const ctx = makeCtx(s);
  const cost = suiteWorkCost(s, 'math', 'harden');
  const cash0 = s.player.finance.cash;
  const logs0 = s.log.length;
  const inc = incident(s, vid, 'RH');
  automaticFixes(s, ctx);
  check(inc.fix?.family === 'math' && harden(s, 'math') === 1 && hardenAll(s) === 1, '(1) an RH incident queues one hardening pass on the most gameable family the model trained on (not the unused one)', JSON.stringify(inc.fix));
  check(Math.abs(cash0 - s.player.finance.cash - cost.cashB) < 1e-9, '(1) the pass costs what the suite verb costs', `${(cash0 - s.player.finance.cash).toFixed(4)} vs ${cost.cashB.toFixed(4)}`);
  check(s.log.slice(logs0).some((l) => /Environment fix after the RH incident/.test(l.text) && /team-weeks/.test(l.text)), '(1) the log states the pass and its cost');
  // (2) queued: a second incident adds none.
  const again = incident(s, vid, 'PROXY');
  automaticFixes(s, ctx);
  check(again.fix?.skipped === 'queued' && hardenAll(s) === 1, '(2) a second incident while a pass is queued queues none', JSON.stringify(again.fix));
  // finished: within 90 days none, after them one.
  s.player.build.queue = s.player.build.queue.filter((it) => it.kind !== 'suite');
  completeSuiteWork(s, ctx, 'math:harden');
  const recent = incident(s, vid, 'RH');
  automaticFixes(s, ctx);
  check(recent.fix?.skipped === 'recent' && hardenAll(s) === 0, '(2) none within 90 days of a finished pass', JSON.stringify(recent.fix));
  s.time.day += ENV_FIX.cooldownDays;
  const later = incident(s, vid, 'RH');
  automaticFixes(s, makeCtx(s));
  const f = later.fix?.family;
  check(!!f && harden(s, f) === 1, '(2) after 90 days an incident queues a pass again', JSON.stringify(later.fix));
  // floor
  const t = lab();
  for (const f of ['math', 'swe'] as RLFamily[]) t.s.player.suites![f]!.exploit = exploitFloor(f);
  const atFloor = incident(t.s, t.vid, 'RH');
  automaticFixes(t.s, makeCtx(t.s));
  check(atFloor.fix?.skipped === 'floor' && hardenAll(t.s) === 0 && !queuedSuiteWork(t.s, 'math', 'harden'), '(2) none at the family\'s floor', JSON.stringify(atFloor.fix));
}

// (3) other causes queue nothing; a scanned incident is not decided twice.
{
  const { s, vid } = lab();
  const ctx = makeCtx(s);
  const other = incident(s, vid, 'SCHEME');
  const mis = incident(s, vid, 'RH');
  automaticFixes(s, ctx);
  automaticFixes(s, ctx);
  check(other.fix === undefined && mis.fix?.family === 'math' && hardenAll(s) === 1, '(3) a SCHEME incident queues nothing; an RH incident is decided once', `${JSON.stringify(other.fix)} / ${JSON.stringify(mis.fix)}`);
}

// (4) a new run plan lists every owned method.
{
  const { s } = lab();
  for (const id of ['T-PERSONA', 'T-CAST'] as const) s.player.safety.items[id] = { id, version: 1, day: 0, est: 0.5, estSd: 0.1, truth: 0.5, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 0.5 } };
  const owned = ownedMethods(s);
  const plan = methodsFromParam(s, undefined);
  check(owned.length > 0 && plan.length === owned.length && owned.every((m) => plan.includes(m)), '(4) a new run plan lists every owned method', `${plan.join(',')} of ${owned.join(',')}`);
  check(methodsFromParam(s, owned.slice(1).join(',')).length === owned.length - 1, '(4) the player can untick one in the run plan');
}

// (5) the daily safety step runs the fixes.
{
  const { s, vid } = lab();
  const inc = incident(s, vid, 'RH');
  rulesAndRestraint(s, makeCtx(s));
  check(inc.fix?.family === 'math' && harden(s, 'math') === 1, '(5) the safety step (rulesAndRestraint) queues the pass', JSON.stringify(inc.fix));
}

finish('fixes');
