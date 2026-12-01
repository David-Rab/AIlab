// Safety rework L4 (design/safety/SPEC-LEVERS.md §3.2-3.5; task L4): the restrain action and its preview. Guards, on constructed states:
// (1) a product launched since safety's last step (no slot entry) is filtered at its level on its first day: the pure default
//     (core/restraint.ts productOut) carries its misuse filter's capability cost, restriction and control protocol; open weights none;
// (2) the preview equals what the next day applies: for a Strict and a Locked down product and a Strict AI staff, the preview's lines
//     (stop per act group on the belief view, slowdown, compute, people, capability cost, risk) equal the same lines read off the
//     applied state after safety's next step (the watcher rule's picks, then the output slot);
// (3) below a framework minimum: a triggered rule asking more than the pick holds refuses it without the override flag (nothing
//     changes) and applies it with the flag, overriding that rule at its stated cost (safety morale, a red flag); an override is not
//     asked twice; a pick that meets the rule needs no override; the preview states the override's costs;
// (4) item edits under a level: a different level drops them (the watcher picks stay), the same level adds, an edit equal to the
//     level's own value is no edit; the lockdown and resampling are refused until owned; a bad item is refused.
// Cost: a few actions and previews on one newGame (about 8 CPU-seconds). Tier: quick and full.
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act } from '../../src/engine/v2/core/loop';
import { CONTROL_SETTINGS, RESTRICT } from '../../src/data/v2/restraint';
import { SAFEGUARD_DG } from '../../src/data/v2/serving';
import { newProductRestraint, productItems, productOut, staffItems } from '../../src/engine/v2/core/restraint';
import { previewRestraint, restraintLevels } from '../../src/engine/v2/core/restraintView';
import { reviewStaff } from '../../src/engine/v2/core/safeguards';
import { staffSafeguardH100e } from '../../src/engine/v2/departments/agents';
import { actTable } from '../../src/engine/v2/safety/actTable';
import { SAFETY_ACTIONS } from '../../src/engine/v2/safety/actions';
import { frameworkOf } from '../../src/engine/v2/safety/framework';
import { stopSpread } from '../../src/engine/v2/safety/readoutsSafeguards';
import { writeRestraintOut } from '../../src/engine/v2/safety/restraintOut';
import { BELIEF } from '../../src/engine/v2/safety/safetyView';
import { restrainDeployment } from '../../src/engine/v2/safety/restrain';
import { pickWatchers } from '../../src/engine/v2/safety/watchers';
import { settingsDG } from '../../src/engine/v2/worldfx/serving';
import type { Deployment, GameStateV2, RestraintLevel } from '../../src/engine/v2/types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { FIXTURE_DIR, check, finish } from './lib';

type Params = Record<string, number | string | boolean>;
const proto = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
/** A played state with served usage (misuse rows have chances) and a live product. */
const played = (): GameStateV2 => deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;
const dep = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch && d.status !== 'withdrawn')!;
/** Safety's next daily step, for what restraint changes: the watcher rule's picks, then the output slot. */
const nextDay = (s: GameStateV2) => { pickWatchers(s); writeRestraintOut(s); };
const own = (s: GameStateV2, id: string) => { s.player.safety.items[id] = { id, version: 1, day: 0, est: 0.5, estSd: 0.1, truth: 0.5, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 } }; };
/** A rule fires whenever its model has been measured: the framework's trigger line moved to the floor (an edit of the state, as a
 *  player could make by lowering the line far enough). */
function trigger(s: GameStateV2, ruleId: string) {
  const r = frameworkOf(s).rules.find((x) => x.id === ruleId)!;
  if (r.trigger.kind === 'capability') r.trigger.level = -99;
  for (const v of s.player.models.versions) v.evals.suiteDay ??= 0;
}
/** The preview lines of an action call, as the player sees them. */
function actPreview(s: GameStateV2, p: Params) {
  const r = SAFETY_ACTIONS.find((a) => a.id === 'safety.restraint')!.preview(s, p);
  return [...r.costs, ...r.gains];
}

// (1) First day: no slot entry, filtered at its level.
{
  const s = fresh();
  const api = dep(s, 'api');
  const fx = (level: RestraintLevel): Deployment => ({ ...structuredClone(api), id: `NEW-${level}`, restraint: newProductRestraint(level) });
  for (const [level, dg, kept] of [['standard', SAFEGUARD_DG.classifiers, 1], ['strict', SAFEGUARD_DG.hardened, 1], ['locked', SAFEGUARD_DG.hardened, RESTRICT * CONTROL_SETTINGS.defer20.usefulness]] as const) {
    const d = fx(level);
    s.player.deployments.push(d);
    const o = productOut(s, d);
    check(!s.player.safety.restraintOut.products[d.id] && near(o.dG, dg) && near(settingsDG(s, d), dg) && near(o.usageKept, kept),
      `(1) a ${level} product with no slot entry is filtered at its level on day one: capability cost ${dg.toFixed(3)} OOM, usage kept ${kept.toFixed(3)}`, JSON.stringify(o));
  }
  check(near(productOut(s, dep(s, 'api')).usageKept, 1) && productOut(s, { ...dep(s, 'api'), id: 'OPEN', channel: 'open' }).dG === 0, '(1) an existing product reads its slot; open weights carry no restraint');
  const d = s.player.deployments.find((x) => x.id === 'NEW-locked')!;
  const first = productOut(s, d);
  writeRestraintOut(s);
  const written = productOut(s, d);
  check(near(first.usageKept, written.usageKept) && near(first.controlSpend, written.controlSpend) && near(first.dG, written.dG) && near(first.restrictKept, written.restrictKept),
    "(1) safety's step writes the same filter, restriction and control charges the default had (it adds the watcher's spend and coverage)");
}

// (2) The preview is the next day's applied outputs (a day-400 fixture: products serve, misuse has chances).
function linesOf(s: GameStateV2, id: string, level: RestraintLevel) {
  const p = restraintLevels(s, id)!.find((x) => x.level === level)!;
  return { slowdown: p.slowdown, computeShare: p.computeShare, computeH100e: p.computeH100e, people: p.people, capabilityOom: p.capabilityOom, risk: p.risk, stop: p.stop };
}
for (const [what, id, level] of [['a Strict product', 'api', 'strict'], ['a Locked down product', 'api', 'locked'], ['the Strict AI staff', 'staff', 'strict']] as const) {
  const s = played();
  const target = id === 'staff' ? 'staff' : dep(s, 'api').id;
  const before = linesOf(s, target, level);
  const err = act(s, 'safety.restraint', { deploymentId: target, level });
  nextDay(s);
  const after = linesOf(s, target, level);
  const same = JSON.stringify(before) === JSON.stringify(after);
  check(!err && same, `(2) ${what}: the preview's lines (stop per act group, slowdown, compute, people, capability cost${id === 'staff' ? ', risk' : ''}) equal the applied state's next-day lines`, err ?? (same ? '' : `${JSON.stringify(before)} vs ${JSON.stringify(after)}`));
  if (id === 'staff') {
    const sp = staffSafeguardH100e(s);
    check(near(after.computeH100e ?? -1, sp.monitors + sp.control) && near(after.people, reviewStaff(1 - BELIEF.rdShare(s)) * (staffItems(s).review ? 1 : 0) + s.player.safety.restraintOut.spotStaff) && after.risk !== undefined,
      '(2) the AI staff lines are the slot: watcher and trusted-model compute, review engineers (on the believed human share of R&D) and the spot-check engineers; the risk is the believed loss of control');
  } else {
    const d = dep(s, 'api');
    const t = actTable(s, { deploymentId: d.id }, BELIEF);
    check(!!after.stop.misuse && near(after.slowdown, 1 - productOut(s, d).usageKept) && near(after.capabilityOom, settingsDG(s, d)) && JSON.stringify(after.stop.misuse) === JSON.stringify(stopSpread(t, 'misuse')),
      '(2) the product lines are the slot and the believed act table of the applied state: usage cut, capability cost, misuse stop rate');
  }
}

// (3) Below a framework minimum: the override in the same act.
{
  const s = fresh();
  trigger(s, 'bio-critical'); // asks the hardened filter of any product selling a measured model
  const api = dep(s, 'api');
  api.restraint = newProductRestraint('strict');
  const redFlags = s.player.security.redFlags;
  const morale = s.player.morale.safety;
  const refused = act(s, 'safety.restraint', { deploymentId: api.id, level: 'standard' });
  check(!!refused && /framework/i.test(refused) && api.restraint.level === 'strict' && s.player.security.redFlags === redFlags && frameworkOf(s).overrides.length === 0,
    '(3) a Standard pick below the framework (hardened asked) is refused without the override flag, and nothing changes', refused ?? 'not refused');
  const lines = actPreview(s, { deploymentId: api.id, level: 'standard' });
  check(lines.some((l) => l.currency === 'morale' && l.condition) && lines.some((l) => /Below your framework/i.test(l.target ?? '')), "(3) the preview says it is refused and states the override's cost (safety morale, a red flag)");
  const ok = act(s, 'safety.restraint', { deploymentId: api.id, level: 'standard', override: true });
  const n = frameworkOf(s).overrides.length;
  check(!ok && api.restraint.level === 'standard' && n >= 1 && s.player.security.redFlags === redFlags + n && s.player.morale.safety < morale,
    `(3) with the override flag it applies, overriding the rule for each of its models at the stated cost (${n} override${n === 1 ? '' : 's'}, a red flag each, safety morale down)`, ok ?? '');
  const again = act(s, 'safety.restraint', { deploymentId: api.id, level: 'light' });
  check(!again && api.restraint.level === 'light' && s.player.security.redFlags === redFlags + n, '(3) the same rule is not overridden twice');
  const s2 = fresh();
  trigger(s2, 'bio-critical');
  const p2 = dep(s2, 'api');
  const meets = act(s2, 'safety.restraint', { deploymentId: p2.id, level: 'strict' });
  check(!meets && p2.restraint?.level === 'strict' && frameworkOf(s2).overrides.length === 0, '(3) a pick that meets the rule (Strict: hardened) needs no override');
  // The AI staff: the training rule asks a control protocol and human review.
  const s3 = fresh();
  trigger(s3, 'aird-critical');
  const light = act(s3, 'safety.restraint', { deploymentId: 'staff', level: 'light' });
  check(!!light && /framework/i.test(light) && s3.player.safety.staff.level === 'standard', '(3) the AI staff: Light (no control, no review) is below what the training rule asks: refused', light ?? 'not refused');
  const strict = act(s3, 'safety.restraint', { deploymentId: 'staff', level: 'strict' });
  check(!strict && staffItems(s3).control !== 'off' && staffItems(s3).review && frameworkOf(s3).overrides.length === 0, '(3) the AI staff: Strict meets it, no override', strict ?? '');
  const edit = act(s3, 'safety.restraint', { deploymentId: 'staff', level: 'strict', review: false });
  check(!!edit && /framework/i.test(edit) && staffItems(s3).review, '(3) an item edit below the minimum (review off) is the same override: refused without the flag', edit ?? 'not refused');
}

// (4) Item edits under a level.
{
  const s = fresh();
  const w = s.player.models.versions[0].id;
  const api = dep(s, 'api');
  const P = (p: Params) => act(s, 'safety.restraint', { deploymentId: api.id, ...p });
  check(!P({ level: 'standard', watcher: w }) && api.restraint?.edits.watcher === w, '(4) a watcher pick is an edit on the product');
  check(!P({ level: 'strict' }) && api.restraint?.level === 'strict' && api.restraint.edits.watcher === w && Object.keys(api.restraint.edits).length === 1, '(4) a different level drops the item edits and keeps the watcher pick');
  check(!P({ level: 'strict', restrict: true }) && api.restraint?.edits.restrict === true && productItems(s, api.restraint).restrict, '(4) the same level adds an item edit');
  check(!P({ level: 'strict', restrict: false }) && api.restraint?.edits.restrict === undefined, "(4) an edit equal to the level's own value is no edit");
  check(!!P({ level: 'strict', monitorBudget: 0.07 }) && !!P({ level: 'strict', review: true }) && !!P({ level: 'bogus' }), '(4) a monitor budget off the ladder, an item the product does not have and an unknown level are refused');
  check(!!P({ level: 'strict', control: 'resample' }), '(4) resampling is refused until owned');
  own(s, 'T-RESAMPLE');
  check(!P({ level: 'strict', control: 'resample' }) && productItems(s, api.restraint!).control === 'resample', '(4) once owned it is an edit');
  const st = (p: Params) => act(s, 'safety.restraint', { deploymentId: 'staff', ...p });
  check(!!st({ level: 'strict', lockdown: true }), '(4) the lockdown is refused until owned');
  own(s, 'T-LOCK');
  check(!st({ level: 'strict', lockdown: true }) && staffItems(s).lockdown, '(4) once owned it is an edit on the AI staff');
  check(!st({ level: 'light', 'watchers.capRoutine': w }) && s.player.safety.staff.edits.watchers?.capRoutine === w && !st({ level: 'light', 'watchers.capRoutine': '' }) && !s.player.safety.staff.edits.watchers, '(4) a job watcher pick is an edit, and "" returns it to the watcher rule');
}

// (5) The AI staff's People line: a new game's staff restraint is Standard with no edits (no review: 0 people); Light with the
//     review edit asks the review's engineers on the believed human share of R&D, and the pure Light level none.
{
  const s = fresh();
  const d = restrainDeployment(s, 'staff')!;
  check(s.player.safety.staff.level === 'standard' && Object.keys(s.player.safety.staff.edits).length === 0, '(5) a new game starts the AI staff at Standard with no edits', JSON.stringify(s.player.safety.staff));
  const edited = previewRestraint(s, d, { level: 'light', edits: { review: true } });
  const want = reviewStaff(1 - BELIEF.rdShare(s));
  check(want > 0 && edited.people === want, '(5) Light with the review edit reads the review staff on the believed human share of R&D', `${edited.people} vs ${want}`);
  check(previewRestraint(s, d, { level: 'light', edits: {} }).people === 0, '(5) the pure Light level asks no review staff');
}

finish('restrain');
