// Safety rework L2 (design/safety/SPEC-LEVERS.md §3.3, CHOICES C2; task L2): monitors paid by the watched deployment, the
// watcher rule. Guards:
// (1) cost and coverage: at a 5% monitor budget a watcher at 1/10 of the watched model's FLOP per token reads half the
//     job's actions and takes 5% of the job's compute (its work falls by that share in workfit); a product's watcher is
//     billed to its serving need the same way; no watcher, no spend;
// (2) no model the lab trusts → no pick, no watcher, nothing spent; an explicit watcher edit overrides the rule;
// (3) the rule weighs coverage against catch through the one stop function: a cheaper, slightly weaker watcher wins
//     (ten times the coverage for a small catch loss), a cheaper but far weaker one loses to the dear strong one.
// Cost: one newGame and a few dozen stop evaluations (about 5 CPU-seconds, mostly the start). Tier: quick and full.
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { agentVersion, monitorVersion } from '../../src/engine/v2/departments/agents';
import { workContext } from '../../src/engine/v2/departments/workfit';
import { jobMonitor, laneRestraint, productMonitor } from '../../src/engine/v2/safety/acts';
import { writeRestraintOut } from '../../src/engine/v2/safety/restraintOut';
import { newProductRestraint, setStaffWatcher, watchTerms } from '../../src/engine/v2/core/restraint';
import { pickWatchers, ruleWatcher, trustedWatchers } from '../../src/engine/v2/safety/watchers';
import type { GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { check, finish, pushVersionCopy } from './lib';

const proto = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;
/** A ready copy of `from` at `fpt` × its FLOP per token and a true and measured level `L` (a constructed watcher). */
function copyAt(s: GameStateV2, from: ModelVersion, id: string, fpt: number, L = from.Lg): ModelVersion {
  const v = { ...structuredClone(from), id, name: id, status: 'ready', fpt: from.fpt * fpt, Lg: L } as ModelVersion;
  v.evals = { ...v.evals, measuredL: L };
  pushVersionCopy(s, v, from.id);
  return v;
}

// (1) Cost and coverage.
{
  check(near(watchTerms(0.05, 0.1).coverage, 0.5) && near(watchTerms(0.05, 0.1).spend, 0.05) && near(watchTerms(0.2, 0.1).coverage, 1) && near(watchTerms(0.2, 0.1).spend, 0.1) && watchTerms(0.05, 0).spend === 0,
    '(1) AI 2027 fn 51: coverage = min(1, budget ÷ cost ratio), spend = min(budget, ratio); no watcher, nothing spent');
  const s = fresh();
  s.player.safety.staff = { level: 'standard', edits: {} };
  const v = agentVersion(s, 'capRoutine')!;
  const w = copyAt(s, v, 'W10', 0.1);
  setStaffWatcher(s, 'capRoutine', w.id);
  const jm = jobMonitor(s, 'capRoutine');
  const lane = laneRestraint(s, 'capRoutine');
  check(monitorVersion(s, 'capRoutine')?.id === w.id && near(jm.coverage, 0.5) && near(jm.spend, 0.05) && lane.monitors.length === 1 && near(lane.monitors[0].watched, 0.5),
    '(1) Standard (5% budget) with a 1/10-cost watcher: the job is watched at 0.5 and the watcher takes 5% of its compute', JSON.stringify(jm));
  const none = structuredClone(s);
  none.player.safety.staff.edits.monitorBudget = 0;
  writeRestraintOut(s); // safety's step writes the job's spend; workfit reads it
  writeRestraintOut(none);
  const h1 = workContext(s).slots.EXP.h100e;
  const h0 = workContext(none).slots.EXP.h100e;
  check(h0 > 0 && near(h1 / h0, 0.95, 1e-9), "(1) the job's work compute falls by the 5% its watcher takes (workfit)", `${h1.toFixed(1)} / ${h0.toFixed(1)} H100e`);
  const api = s.player.deployments.find((d) => d.channel === 'api' && d.status !== 'withdrawn')!;
  const pv = agentVersion(s, 'capRoutine')!;
  api.versionId = pv.id;
  api.restraint = newProductRestraint('strict', { watcher: w.id });
  check(near(productMonitor(s, api).coverage, 1) && near(productMonitor(s, api).spend, 0.1), "(1) a product at Strict (10% of serving) with a 1/10-cost watcher watches all its traffic, billed 10% to its serving need", JSON.stringify(productMonitor(s, api)));
}

// (2) No trusted model → no watcher; an edit overrides the rule.
{
  const s = fresh();
  const fw = s.player.safety.framework?.rules.find((r) => r.id === 'misalignment');
  if (fw && fw.trigger.kind === 'belief') fw.trigger.est = -1; // nothing is trusted on beliefs
  for (const v of s.player.models.versions) delete v.evals.suiteDay; // nor by a measured level below the scheming-capable one
  pickWatchers(s);
  check(trustedWatchers(s).length === 0 && Object.keys(s.player.safety.watch.jobs).length === 0 && Object.keys(s.player.safety.watch.products).length === 0,
    '(2) no model the lab trusts: the rule picks no watcher for any job or product');
  check(!monitorVersion(s, 'capRoutine') && jobMonitor(s, 'capRoutine').spend === 0 && laneRestraint(s, 'capRoutine').monitors.length === 0, '(2) no watcher: nothing watched, nothing taken from the job');
  const v = agentVersion(s, 'capRoutine')!;
  setStaffWatcher(s, 'capRoutine', v.id);
  check(monitorVersion(s, 'capRoutine')?.id === v.id && jobMonitor(s, 'capRoutine').coverage > 0, "(2) the player's pick (an edit) watches even an untrusted model's work");
}

// (3) The rule: coverage against catch.
{
  const s = fresh();
  s.player.safety.staff = { level: 'standard', edits: {} };
  const v = agentVersion(s, 'capRoutine')!;
  const big = copyAt(s, v, 'BIG', 1);
  const near1 = copyAt(s, v, 'CHEAPNEAR', 0.1, v.Lg - 0.3);
  const far = copyAt(s, v, 'CHEAPFAR', 0.1, v.Lg - 6);
  const pick = (cands: ModelVersion[]) => ruleWatcher(s, { use: 'capRoutine' }, cands)?.id;
  check(pick([near1, big]) === near1.id, '(3) a cheaper, slightly weaker watcher wins: half the actions read for a small catch loss beats 5% read at full catch', pick([near1, big]) ?? 'none');
  check(pick([far, big]) === big.id, '(3) a cheaper but far weaker watcher loses: its catch loss outweighs its coverage gain', pick([far, big]) ?? 'none');
  check(pick([]) === undefined, '(3) no candidates: no pick');
}

finish('watchers');
