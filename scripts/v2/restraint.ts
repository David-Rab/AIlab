// Safety rework L1 (design/safety/SPEC-LEVERS.md §3.1, §3.4; task L1): restraint data and state. Guards:
// (1) data: every item of every kind lists four values in ladder order (monitor budget, control protocol, misuse filter,
// review, spot-checks, lockdown, restriction);
// (2) defaults: a new game's AI staff are Standard with no edits (watchers by the rule, no picks) and its products
// Standard, which resolve to the items today's start deployments have; open weights carry none;
// (3) the resolver: edits above and below a level, "the highest level met (edited)" label, the unlock fallbacks (resampling
// replaces a held deferral once owned and falls back to defer 20% before; the lockdown is absent until owned);
// (4) the stop function's restraint builders read the resolved items (control, review, lockdown, spot-checks, product
// control, product watcher) and the engine charges follow them (a Locked down product keeps usage × RESTRICT × the defer-20%
// usefulness);
// (5) the writers: the lockdown item (refused until owned), spot-checks and the product level and watcher write edits and levels through safety.restraint;
// L3 (SPEC-HARM §2.11 O2, SPEC-LEVERS §3.2, CHOICES §E), the restraint output slot safety's step writes:
// (6) Strict on the AI staff (defer 10%, a 1/10-cost watcher far below the watched model, 10% budget): the job's outputs
//     are work kept 93% (the stated 7% slowdown), watcher 10% and control 1% of its compute, and workfit gives exactly
//     that: the job's compute × 0.89 and its AI team-equivalents × 0.89 × 0.93 against no restraint;
// (7) a Strict and a Locked down product: the preview's outputs and revenue (its hypothetical state) equal the applied
//     state's after safety's step; Strict keeps all usage, Locked down keeps RESTRICT × the defer-20% usefulness; the
//     capability cost is the misuse filter's only (no control-layer cost, CHOICES §E);
// (8) guard: no file outside safety/ and core/restraint.ts, core/safeguards.ts resolves restraint items (they read the
//     slot: core/restraint.ts jobOut, productOut).
// Cost: a handful of calls on one newGame and a grep of src/ (about 6 CPU-seconds, mostly the start). Tier: quick and full.
import { CONTROL, CONTROL_SETTINGS, ITEM_ORDER, LOCKDOWN, MISUSE, MONITOR_BUDGET, RESTRAINT_LEVELS, RESTRICT, RESTRICT_ON, REVIEW, SPOT } from '../../src/data/v2/restraint';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act } from '../../src/engine/v2/core/loop';
import { fleetRestraint, laneRestraint, productRestraint } from '../../src/engine/v2/safety/acts';
import { needServed } from '../../src/engine/v2/safety/lineProjects';
import { addSafeguard } from '../../src/engine/v2/core/safeguards';
import { deploymentLevel, jobOut, newProductRestraint, productItems, productOut, restraintItems, setStaffWatcher, staffItems } from '../../src/engine/v2/core/restraint';
import { writeRestraintOut } from '../../src/engine/v2/safety/restraintOut';
import { agentSplitShare, agentVersion } from '../../src/engine/v2/departments/agents';
import { workContext } from '../../src/engine/v2/departments/workfit';
import { hypothetical, marketBase, previewDeployments } from '../../src/engine/v2/worldfx/productView';
import { settingsDG } from '../../src/engine/v2/worldfx/serving';
import { SAFEGUARD_DG } from '../../src/data/v2/serving';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spotShare } from '../../src/engine/v2/safety/workPackage';
import type { Deployment, GameStateV2, ProductItems, RestraintLevel, StaffItems } from '../../src/engine/v2/types';
import { HERE, check, finish, pushVersionCopy } from './lib';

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

// (2) Defaults: products Standard, the AI staff Standard with no edits.
{
  const s = fresh();
  const st = staffItems(s);
  check(!st.review && st.control === 'off' && !st.lockdown && st.spot === 0.02 && st.monitorBudget === 0.05 && !Object.keys(st.watchers).length,
    '(2) AI staff default: no review, no control protocol, no lockdown, the Standard level’s 2% spot-checks and 5% monitor budget, watchers by the rule (no picks)', JSON.stringify(st));
  check(label(s) === 'Standard', '(2) the AI staff default reads as Standard (no edits)', label(s));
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
  writeRestraintOut(s3); // safety's step: the charges are its restraint outputs
  check(near(productOut(s3, p).usageKept, expect), '(4) a Locked down product keeps usage × RESTRICT × the defer-20% usefulness', `${productOut(s3, p).usageKept.toFixed(4)} vs ${expect.toFixed(4)}`);
  check(productOut(s3, dep(s3, 'consumer')).usageKept === 1, '(4) a Standard product keeps all its usage');
}

// (5) The writers: the old verbs write edits.
{
  const s = fresh();
  const internal = dep(s, 'internal');
  check(!!addSafeguard(s, internal, 'lockdown'), '(5) the lockdown is refused until owned');
  own(s, 'T-LOCK');
  check(!addSafeguard(s, internal, 'lockdown') && s.player.safety.staff.edits.lockdown === true && staffItems(s).lockdown, '(5) adding the lockdown writes the AI staff edit');
  check(!act(s, 'safety.restraint', { deploymentId: 'staff', level: s.player.safety.staff.level, spot: 0.1 }) && staffItems(s).spot === 0.1 && s.player.safety.staff.edits.spot === 0.1, '(5) safety.restraint writes the spot-check item of the AI staff as an edit');
  const api = dep(s, 'api');
  const err = act(s, 'safety.restraint', { deploymentId: api.id, level: 'strict', watcher: s.player.models.versions[0].id });
  check(!err && api.restraint?.level === 'strict' && api.restraint.edits.watcher === s.player.models.versions[0].id && productItems(s, api.restraint).misuse === 'hardened',
    '(5) safety.restraint writes the product restraint (Strict: hardened filter; the monitor is its watcher edit)', err ?? '');
  check(!act(s, 'agents.set', { use: 'eng', monitorId: s.player.models.versions[0].id }) && staffItems(s).watchers.eng === s.player.models.versions[0].id, '(5) agents.set monitorId writes the AI staff watcher edit');
}

// (6) Strict on the AI staff: the stated slowdown in workfit.
{
  const s = staffAt(fresh(), 'strict');
  const v = agentVersion(s, 'capRoutine')!;
  const w = { ...structuredClone(v), id: 'WFAR', name: 'WFAR', status: 'ready', fpt: v.fpt * 0.1, Lg: v.Lg - 6 } as typeof v;
  w.evals = { ...w.evals, measuredL: w.Lg };
  pushVersionCopy(s, w, v.id);
  setStaffWatcher(s, 'capRoutine', w.id);
  const none = staffAt(structuredClone(s), 'light', { monitorBudget: 0 });
  writeRestraintOut(s);
  writeRestraintOut(none);
  const o = jobOut(s, 'capRoutine');
  const keep = CONTROL_SETTINGS.defer10.usefulness; // a watcher 1 OOM or more below: the full loss, 7%
  check(staffItems(s).control === 'defer10' && near(o.workKept, keep) && near(o.monitorSpend, 0.1) && near(o.controlSpend, 0.01) && near(o.coverage, 1),
    "(6) Strict, a 1/10-cost watcher far below: work kept 93% (7% slowdown), watcher 10% and control 1% of the job's compute, every action watched", JSON.stringify(o));
  const a = workContext(s).slots.EXP;
  const b = workContext(none).slots.EXP;
  const h = s.player.computeOnline * agentSplitShare(s, 'capRoutine');
  check(b.h100e > 0 && near(a.h100e, h * 0.89, 1e-6 * h) && near(b.h100e, h, 1e-6 * h), "(6) workfit: the job's work compute is its compute less the watcher's 10% and control's 1%", `${a.h100e.toFixed(0)} vs ${b.h100e.toFixed(0)} H100e`);
  check(near(a.aiFte / b.aiFte, 0.89 * keep, 1e-9), "(6) workfit: the job's AI team-equivalents fall by the compute taken and the 7% control slowdown", (a.aiFte / b.aiFte).toFixed(6));
}

// (7) A Strict and a Locked down product: the preview's outputs and revenue are the applied state's after safety's step.
for (const level of ['strict', 'locked'] as const) {
  const s = fresh();
  const p = dep(s, 'api');
  const deps = s.player.deployments.map((x) => (x.id === p.id ? { ...x, restraint: newProductRestraint(level) } : x));
  const pv = previewDeployments(s, deps, p.id, {}, marketBase(s), 0);
  const hypoOut = productOut(hypothetical(s, deps), p);
  const err = act(s, 'safety.restraint', { deploymentId: p.id, level });
  writeRestraintOut(s); // safety's next step
  const got = productOut(s, p);
  const now = previewDeployments(s, s.player.deployments, p.id, {}, marketBase(s), 0).before;
  const usage = level === 'locked' ? RESTRICT * CONTROL_SETTINGS.defer20.usefulness : 1;
  check(!err && JSON.stringify(hypoOut) === JSON.stringify(got) && near(got.usageKept, usage), `(7) ${level}: the preview's restraint outputs are the applied state's next-day ones; usage kept ${usage.toFixed(3)}`, `${JSON.stringify(hypoOut)} vs ${JSON.stringify(got)}`);
  check(!!pv.after && !!now && near(pv.after.revenue, now.revenue, 1e-9 * Math.max(1, now.revenue)), `(7) ${level}: the preview's revenue (usage cut, serving overhead, capability cost) is the applied state's`, `${pv.after?.revenue} vs ${now?.revenue}`);
  check(settingsDG(s, p) === SAFEGUARD_DG.hardened, `(7) ${level}: the capability cost is the hardened filter's only (a control protocol costs usage, not capability)`, String(settingsDG(s, p)));
}

// (8) Guard: only safety resolves restraint items.
{
  const RESOLVERS = /\b(restraintItems|staffItems|productItems|productLevelItems|staffLevelItems|controlOf|controlOn|reviewOn|isRestricted|lockdownOnDep|lockdownOn|restrictMult|labControlSetting|staffControlOn|labReviewOn|safeguardLines|totalSlowdown)\s*\(/;
  const src = join(HERE, '..', '..', 'src');
  // Scope (lead, CP3): engine systems must read the slot; UI panels may resolve items to SHOW the player's own choices
  // (the Restrain item editor), they never charge costs.
  const allowed = (f: string) => f.startsWith('engine/v2/safety/') || f === 'engine/v2/core/restraint.ts' || f === 'engine/v2/core/safeguards.ts' || f.startsWith('ui/');
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const f = join(dir, n);
      if (statSync(f).isDirectory()) walk(f);
      else if (/\.tsx?$/.test(n) && !allowed(relative(src, f).replace(/\\/g, '/')) && RESOLVERS.test(readFileSync(f, 'utf8'))) bad.push(relative(src, f));
    }
  };
  walk(src);
  check(bad.length === 0, '(8) no engine file outside safety/ and core/restraint.ts, core/safeguards.ts resolves restraint items (readers read the slot)', bad.join(', '));
}

finish('restraint');
