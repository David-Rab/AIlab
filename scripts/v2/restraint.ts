// Safety rework L1 (design/safety/SPEC-LEVERS.md §3.1, §3.4; task L1): restraint data and state. Guards:
// (1) data: every item of every kind lists four values in ladder order (monitor budget, control protocol, misuse filter,
// review, spot-checks, lockdown, restriction);
// (2) defaults: a new game's AI staff are Light with human review raised (and the two research watchers) and its products
// Standard, which resolve to the items today's start deployments have; open weights carry none;
// (3) the resolver: edits above and below a level, "the highest level met (edited)" label, the unlock fallbacks (resampling
// replaces a held deferral once owned and falls back to defer 20% before; the lockdown is absent until owned);
// (4) the stop function's restraint builders read the resolved items (control, review, lockdown, spot-checks, product
// control, product watcher) and the engine charges follow them (a Locked down product keeps usage × RESTRICT × the defer-20%
// usefulness);
// (5) the writers: the old verbs write edits (lockdown refused until owned; spot-checks; product level and watcher).
// Cost: a handful of calls on one newGame (about 5 CPU-seconds, mostly the start). Tier: quick and full.
import { CONTROL, ITEM_ORDER, LOCKDOWN, MISUSE, MONITOR_BUDGET, RESTRAINT_LEVELS, RESTRICT_ON, REVIEW, SPOT } from '../../src/data/v2/restraint';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act } from '../../src/engine/v2/core/loop';
import { fleetRestraint, laneRestraint, productRestraint } from '../../src/engine/v2/safety/acts';
import { needServed } from '../../src/engine/v2/safety/lineProjects';
import { CONTROL_SETTINGS, RESTRICT, addSafeguard, productUsageMult, removeSafeguard } from '../../src/engine/v2/safety/safeguards';
import { deploymentLevel, newProductRestraint, productItems, restraintItems, staffItems } from '../../src/engine/v2/safety/restraint';
import { spotShare } from '../../src/engine/v2/safety/workPackage';
import type { Deployment, GameStateV2, ProductItems, RestraintLevel, StaffItems } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const proto = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol;
const own = (s: GameStateV2, id: string) => { s.player.safety.items[id] = { id, version: 1, day: 0, est: 0.5, estSd: 0.1, truth: 0.5, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 } }; };
const staffAt = (s: GameStateV2, level: RestraintLevel, edits: Partial<StaffItems> = {}) => { s.player.safety.staff = { level, edits }; return s; };
const dep = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch && d.status !== 'withdrawn')!;
const label = (s: GameStateV2) => deploymentLevel(dep(s, 'internal'), s)!.label;

// (1) Data: four ordered values per item and kind.
{
  const nondecreasing = <T,>(xs: readonly T[], rank: (x: T) => number) => xs.length === 4 && xs.every((x, i) => i === 0 || rank(x) >= rank(xs[i - 1]));
  const num = (x: number) => x;
  const bool = (x: boolean) => (x ? 1 : 0);
  const ctl = (x: string) => ITEM_ORDER.control.indexOf(x as 'off');
  const mis = (x: string) => ITEM_ORDER.misuse.indexOf(x as 'policy');
  const rows: [string, boolean][] = [
    ['monitor budget (staff)', nondecreasing(MONITOR_BUDGET.staff, num)], ['monitor budget (product)', nondecreasing(MONITOR_BUDGET.product, num)],
    ['control (staff)', nondecreasing(CONTROL.staff, ctl)], ['control (product)', nondecreasing(CONTROL.product, ctl)],
    ['misuse filter', nondecreasing(MISUSE, mis)], ['review', nondecreasing(REVIEW, bool)], ['spot-checks', nondecreasing(SPOT, num)],
    ['lockdown', nondecreasing(LOCKDOWN, bool)], ['restriction', nondecreasing(RESTRICT_ON, bool)],
  ];
  for (const [name, ok] of rows) check(ok, `(1) ${name} has four values in ladder order`);
  check(RESTRAINT_LEVELS.join() === 'light,standard,strict,locked', '(1) four levels: Light, Standard, Strict, Locked down');
  check(MONITOR_BUDGET.staff.join() === '0.01,0.05,0.1,0.2' && SPOT.join() === '0,0.02,0.1,0.1', '(1) the sourced values: monitor budget 1/5/10/20%, spot-checks none/2/10/10%');
}

// (2) Defaults resolve to today's start deployments.
{
  const s = fresh();
  const st = staffItems(s);
  check(st.review && st.control === 'off' && !st.lockdown && st.spot === 0 && st.watchers.capRoutine === 'auto' && st.watchers.capFrontier === 'auto' && !st.watchers.eng,
    '(2) AI staff default: human review on, no control protocol, no lockdown, no spot-checks, routine and frontier research watched (auto)', JSON.stringify(st));
  check(label(s) === 'Light (edited)', '(2) the AI staff default reads as Light (edited): review raised above the level', label(s));
  for (const ch of ['consumer', 'api', 'enterprise'] as const) {
    const d = dep(s, ch);
    const it = restraintItems(d, s) as ProductItems;
    check(it.misuse === 'classifiers' && it.control === 'off' && !it.restrict && !it.watcher && deploymentLevel(d, s)!.label === 'Standard', `(2) ${ch} product default: Standard (classifiers, no control, no restriction, no monitor)`, JSON.stringify(it));
  }
  check(restraintItems({ ...dep(s, 'api'), channel: 'open' } as Deployment, s) === undefined, '(2) open weights carry no restraint');
}

// (3) The resolver.
{
  const s = fresh();
  const d = dep(s, 'api');
  d.restraint = { level: 'standard', edits: { control: 'defer10' } };
  const up = deploymentLevel(d, s)!;
  check(productItems(s, d.restraint).control === 'defer10' && up.level === 'standard' && up.edited && up.label === 'Standard (edited)', '(3) an edit above the level: Standard (edited), the edit resolves', up.label);
  d.restraint = { level: 'locked', edits: { restrict: false } };
  check(deploymentLevel(d, s)!.label === 'Strict (edited)', '(3) Locked down with its restriction lifted meets Strict only', deploymentLevel(d, s)!.label);
  check(staffAt(fresh(), 'strict', { spot: 0 }) && label(staffAt(fresh(), 'strict', { spot: 0 })) === 'Light (edited)', '(3) an edit below a level: Strict with no spot-checks no longer meets Standard (2%): Light (edited)', label(staffAt(fresh(), 'strict', { spot: 0 })));
  check(label(staffAt(fresh(), 'standard', { monitorBudget: 0 })) === 'Below Light (edited)', '(3) an item below Light: Below Light (edited)');
  check(label(staffAt(fresh(), 'strict')) === 'Strict' && label(staffAt(fresh(), 'standard')) === 'Standard' && label(staffAt(fresh(), 'light')) === 'Light', '(3) an unedited level reads as itself');
  // Unlock fallbacks.
  const a = staffAt(fresh(), 'strict');
  check(staffItems(a).control === 'defer10', '(3) Strict holds defer 10% before resampling is owned');
  own(a, 'T-RESAMPLE');
  check(staffItems(a).control === 'resample', '(3) once resampling is owned a held deferral resolves to it (the strongest owned)', staffItems(a).control);
  check(staffItems(staffAt(fresh(), 'light')).control === 'off', '(3) a level with no control protocol stays off when resampling is owned');
  const b = staffAt(fresh(), 'standard', { control: 'resample' });
  check(staffItems(b).control === 'defer20', '(3) an edit to resampling before it is owned falls back to defer 20%', staffItems(b).control);
  const c = staffAt(fresh(), 'locked');
  check(!staffItems(c).lockdown && label(c) === 'Locked down' && deploymentLevel(dep(c, 'internal'), c)!.notes.join('; ') === 'comms lockdown not owned yet: the item is absent; resampling not owned yet: defer 20%',
    '(3) Locked down without the lockdown owned: the level uses its fallback (item absent) and says so', `${label(c)}: ${deploymentLevel(dep(c, 'internal'), c)!.notes.join('; ')}`);
  own(c, 'T-LOCK');
  check(staffItems(c).lockdown && label(c) === 'Locked down', '(3) with the lockdown owned the level holds it', label(c));
  const e = staffAt(fresh(), 'light', { lockdown: true });
  check(!staffItems(e).lockdown, '(3) a lockdown edit is not honoured until the lockdown is owned');
}

// (4) The stop function's restraint builders and the engine's charges read the resolved items.
{
  const s = staffAt(fresh(), 'strict');
  const lane = laneRestraint(s, 'capRoutine');
  check(lane.control === 'defer10' && near(lane.review, needServed(s, 'review')) && lane.lockdown === false && lane.spot === spotShare(s),
    '(4) laneRestraint reads Strict: defer 10% control, review at the staffing served, no lockdown', JSON.stringify({ c: lane.control, r: lane.review, sp: lane.spot }));
  const iv = s.player.models.versions[0];
  const fleet = fleetRestraint(s, iv);
  check(fleet.control === 'defer10', '(4) fleetRestraint reads the same control item');
  const s2 = staffAt(fresh(), 'standard');
  check(laneRestraint(s2, 'capRoutine').control === undefined && laneRestraint(s2, 'capRoutine').review === 0, '(4) Standard: no control, no review');
  const s3 = fresh();
  const p = dep(s3, 'api');
  p.restraint = newProductRestraint('locked');
  const pr = productRestraint(s3, p);
  check(pr.control === 'defer20', '(4) productRestraint reads Locked down: control defer 20%', String(pr.control));
  const expect = RESTRICT * CONTROL_SETTINGS.defer20.usefulness;
  check(near(productUsageMult(s3, p), expect), '(4) a Locked down product keeps usage × RESTRICT × the defer-20% usefulness', `${productUsageMult(s3, p).toFixed(4)} vs ${expect.toFixed(4)}`);
  check(productUsageMult(s3, dep(s3, 'consumer')) === 1, '(4) a Standard product keeps all its usage');
}

// (5) The writers: the old verbs write edits.
{
  const s = fresh();
  const internal = dep(s, 'internal');
  check(!!addSafeguard(s, internal, 'lockdown'), '(5) the lockdown is refused until owned');
  own(s, 'T-LOCK');
  check(!addSafeguard(s, internal, 'lockdown') && s.player.safety.staff.edits.lockdown === true && staffItems(s).lockdown, '(5) adding the lockdown writes the AI staff edit');
  check(removeSafeguard(s, internal, 'lockdown') && !staffItems(s).lockdown, '(5) removing it clears the item');
  check(!act(s, 'safety.spotCheck', { share: 0.1 }) && staffItems(s).spot === 0.1 && s.player.safety.staff.edits.spot === 0.1, '(5) safety.spotCheck writes the spot-check item of the AI staff');
  const api = dep(s, 'api');
  const err = act(s, 'product.update', { id: api.id, level: 'strict', monitorId: s.player.models.versions[0].id });
  check(!err && api.restraint?.level === 'strict' && api.restraint.edits.watcher === s.player.models.versions[0].id && productItems(s, api.restraint).misuse === 'hardened',
    '(5) product.update level and monitor write the product restraint (Strict: hardened filter; the monitor is its watcher edit)', err ?? '');
  check(!act(s, 'agents.set', { use: 'eng', monitorId: s.player.models.versions[0].id }) && staffItems(s).watchers.eng === s.player.models.versions[0].id, '(5) agents.set monitorId writes the AI staff watcher edit');
}

finish('restraint');
