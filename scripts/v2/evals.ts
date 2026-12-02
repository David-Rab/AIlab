// GUARDS: eval suites as work (cost by depth, noise, staffing, gate, independent evaluators). Cost: a few 60-day ticked games,
// constructed twin states for the EV3 work-over-capacity cases (no played days), fixtures for EV9; the 365-day RefBot year
// only in the full tier. Tier: quick (smoke skips the year).
// Model v3 D7 evaluations as work (MODEL-V3 §10; src/engine/v2/models/evals.ts, src/data/v2/evals.ts). Owner: WS1.
//   EV1 deeper suites cost more work and compute; EV2 and measure with lower noise (RF-R2: the pooled band narrows with
//   every suite); EV3 no fixed days: more research engineers on evals, or more AI labour (m), finish a suite faster, and the
//   rollouts' tokens grow with the model's believed time horizon (an external suite does not depend on the lab's m); EV4 evals draw their
//   compute from the experiments pool (not serving), as far as the pool goes; EV5 the standing policy queues suites
//   (release gate at its depth, re-runs when a model changed or on the cadence, off = none); EV6 a version waits in
//   evaluation until its suite's work is done, and the gate 'none' releases it at once; EV7 independent evaluators keep
//   their extra elicitation (and work with their own staff); EV9 the reference lab's eval cost is
//   modest (a few % of its research engineers at most, a sliver of its experiment compute).
import { BENCHMARKS, ELICITATION } from '../../src/data/v2/benchmarks';
import { REEVAL_DAYS, REEVAL_DG } from '../../src/data/v2/evals';
import { inPlaceRecipe } from '../../src/engine/v2/models/stacks';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx, tick } from '../../src/engine/v2/core/loop';
import { StreamRng } from '../../src/engine/v2/core/rng';
import { poolsOf } from '../../src/engine/v2/compute/power';
import { measureBench, measuredSd, runEvalSuite } from '../../src/engine/v2/models/benchmarks';
import {
  evalCost, evalDaysEstimate, evalsDay, openEval, policyModels, queueEval,
} from '../../src/engine/v2/models/evals';
import { capReCapacity, expPoolH100e } from '../../src/engine/v2/models/research';
import type { EvalTask, GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, KNOWN, SMOKE, check, finish, refGame, runRef } from './lib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from '../../src/engine/v2/core/save';
import { ACTION_BY_ID } from '../../src/engine/v2/core/registry';
import { RE_UNIT_HEADS } from '../../src/data/v2/workTypes';

const previewOf = (s: GameStateV2, id: string, p: Record<string, string | number | boolean>) => ACTION_BY_ID.get(id)!.preview(s, p);

const game = (seed = 2027) => newGame(defaultSetupV2({ seed, world: 'tl-central', alignment: 'medium', tutorial: false }));
/** A fresh copy of one shared day-0 game (cheaper than a newGame per constructed case). */
let baseJson: string | undefined;
const fresh = () => deserialize((baseJson ??= serialize(game())));
const run = (s: GameStateV2, n: number) => {
  for (let i = 0; i < n; i++) tick(s, { skip: ['endings'] });
};
const v0 = (s: GameStateV2) => s.player.models.versions[0];
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Days until `done(s)` (at most `max`). */
function daysUntil(s: GameStateV2, done: (s: GameStateV2) => boolean, max = 400): number {
  for (let d = 0; d < max; d++) {
    if (done(s)) return d;
    run(s, 1);
  }
  return Infinity;
}

// ───────── EV1 cost by depth ─────────
{
  const s = fresh();
  const v = v0(s);
  const [b, f, d] = (['basic', 'full', 'deep'] as const).map((k) => evalCost(s, v, k));
  check(b.reTW < f.reTW && f.reTW < d.reTW && b.engTW < f.engTW && f.engTW < d.engTW && b.h100eDays < f.h100eDays && f.h100eDays < d.h100eDays,
    'EV1 deeper suites cost more research-engineer work, engineer work and compute',
    `RE team-weeks ${r2(b.reTW)} / ${r2(f.reTW)} / ${r2(d.reTW)}, eng ${b.engTW} / ${f.engTW} / ${d.engTW}, H100e-days ${Math.round(b.h100eDays)} / ${Math.round(f.h100eDays)} / ${Math.round(d.h100eDays)}`);
  // Compute scales with the evaluated model's FLOP per token.
  const big = { ...v, fpt: (v.fpt ?? 2e12) * 3 };
  check(Math.abs(evalCost(s, big, 'full').h100eDays / f.h100eDays - 3) < 1e-9, 'EV1 eval compute is tokens × the evaluated model\'s FLOP per token (×3 FLOP/token → ×3 H100e-days)');
  // research/20 §G: ≈$0.5k per model-benchmark for agentic suites (HAL, API prices); the full suite at $2/H100e-hour.
  const perBench = (f.h100eDays * 24 * 2) / (BENCHMARKS.length + 6);
  check(perBench > 100 && perBench < 1000, 'EV1 a full suite on the start model costs ≈ HAL\'s $0.5k per model-benchmark (research/20 §G)', `$${Math.round(perBench)} per benchmark at $2/H100e-hour`);
}

// ───────── EV2 measurement error by depth ─────────
{
  // One suite of each depth on its own copy of one start model: the suite's noise is the score sd the fit reads
  // (RD-M01: the band is the fitted band). The old 300-seed RMS loop fed no check (its checks were deleted by CP3).
  const base = game(100);
  const sds: Record<string, number> = {};
  for (const depth of ['basic', 'full', 'deep'] as const) {
    const s = structuredClone(base);
    const v = v0(s);
    v.evals = { bench: {}, safety: {} };
    runEvalSuite(s, makeCtx(s), v.id, 'self', depth);
    sds[depth + 'Bench'] = v.evals.bench.patch?.sd ?? 0;
  }
  // CP3: the two RMS-by-depth checks (drawn error shrunk by weight, 0.2 L at full) are deleted: RD-M01 deleted errTrue and
  // fits the level from the scores (band = fitSd; honesty is rdm01.ts's check).
  check(sds.basicBench > sds.fullBench && sds.fullBench > sds.deepBench, 'EV2 benchmark scores are noisier on shallower suites', `PatchBench sd ${sds.basicBench} / ${sds.fullBench} / ${sds.deepBench} points`);
  // RF-R2 (restates the deleted "shrinks with each suite by its weight" on the fit): the readings pool over the suites on
  // the current edition, so an unchanged model's band (fitSd) narrows with every suite, a basic suite after a deep one
  // does not widen it, and nEff sums the weights (basic 0.2 + full 1 + deep 4 + basic 0.2 + full 1 = 6.4).
  {
    const s = game(7);
    const v = v0(s);
    v.evals = { bench: {}, safety: {} };
    const ctx = makeCtx(s);
    const bands: number[] = [];
    for (const depth of ['basic', 'full', 'deep', 'basic', 'full'] as const) {
      runEvalSuite(s, ctx, v.id, 'self', depth);
      bands.push(measuredSd(v));
    }
    const mono = bands.every((b, i) => i === 0 || b <= bands[i - 1] + 0.002) && bands[4] < bands[0] / 2;
    check(mono && v.evals.nEff !== undefined && Math.abs(v.evals.nEff - 6.4) < 1e-9, 'EV2 the band of the measured level narrows with every suite on the current edition (pooled readings; nEff 0.2 + 1 + 4 + 0.2 + 1 = 6.4)',
      `band ${bands.map((b) => b.toFixed(3)).join(' → ')} L, nEff ${v.evals.nEff}`);
  }
}

// ───────── EV3 no fixed days: research engineers on evals set the duration ─────────
{
  const days: number[] = [];
  const est: number[] = [];
  for (const cap of [0.07, 0.14]) {
    const s = fresh();
    // No training run in flight: no release suite joins the queue while the ordered one runs.
    s.player.models.runs = [];
    s.player.build.queue = [];
    // No validation jobs queued on day 1 ahead of evals in the needs list (L15: the start's 50 safety research engineers
    // cannot staff both): the estimate is taken before they exist, so they would make it wrong by their days.
    act(s, 'safety.validationPolicy', { on: false });
    // Evaluate the start model (deployed) on the player's order; cap the evals need to `cap` team-equivalents.
    // CP3 rewrite (SR-21): eval suites are a need on the safety research engineers' list. That list allocates heads
    // (evalDaysEstimate: allocate(al.heads, …)), so its cap is in people: cap team-eq × RE_UNIT_HEADS. (The action's
    // doc says team-equivalents: a unit question for src, see CP3.md.)
    act(s, 'research.safReAlloc', { need: 'evals', max: cap * RE_UNIT_HEADS });
    est.push(evalDaysEstimate(s, 'full'));
    const t = queueEval(s, v0(s), 'full', 'self', 'order') as EvalTask;
    days.push(daysUntil(s, () => !s.player.models.evals.some((x) => x.id === t.id)));
  }
  check(days[1] < days[0] && days[0] >= 2 * days[1], 'EV3 more research engineers on evals finish a suite faster (no fixed days)',
    `evals capped at 0.07 team-eq: ${days[0]} days (estimate ${est[0]}); 0.14 team-eq: ${days[1]} days (estimate ${est[1]})`);
  check(days.every((d, i) => Math.abs(d - est[i]) <= 2), 'EV3 the ready-date estimate matches the work ÷ capacity', `${days.join(', ')} vs ${est.join(', ')}`);
  // With the evals need put last, the suite gets what the needs above leave (RD-E03: no routine tuning; the start has
  // research engineers to spare); with experiments taking every research engineer it gets nothing.
  const s = fresh();
  act(s, 'research.safReAlloc', { order: 'review,spotCheck,holdLooks,looks,validation,removal,safExp,evals' });
  const idleLast = evalDaysEstimate(s, 'full');
  act(s, 'research.safReAlloc', { need: 'evals', max: 0 });
  const capped = evalDaysEstimate(s, 'full');
  check(capped === Infinity && Number.isFinite(idleLast), 'EV3 the player\'s order and caps apply: evals last get what the needs above leave; capped at 0, nothing',
    `${idleLast} days last in the order; ${capped} capped at 0`);
}

// ───────── EV3 constructed: work ÷ (humans × m), no staff cap, tokens by believed horizon, external suites ─────────
{
  /** Days a suite of `depth` by `by` takes in a twin state when the lab gives it `re` human team-equivalents, AI multiplier `m`. */
  const daysAt = (depth: 'basic' | 'full' | 'deep', by: 'self' | 'evalIndep', re: number, m: number) => {
    const s = fresh();
    s.player.models.runs = [];
    const t = queueEval(s, v0(s), depth, by, 'order') as EvalTask;
    const ctx = makeCtx(s);
    let d = 0;
    while (t.progress < 1 && d < 2000) { evalsDay(s, ctx, re, m, Infinity); d++; }
    return d;
  };
  const slow = daysAt('full', 'self', 0.1, 1);
  const fast = daysAt('full', 'self', 0.1, 2);
  check(slow > fast && Math.abs(slow / fast - 2) < 0.25, "EV3 a suite's days fall when AI labour m rises (same state, same humans: work ÷ (humans × m))", `m 1: ${slow} d, m 2: ${fast} d`);
  // No per-suite staff cap and no floor: given enough people the whole suite is one day's work, at every depth.
  const oneDay = (['basic', 'full', 'deep'] as const).map((k) => daysAt(k, 'self', 50, 1));
  check(oneDay.every((d) => d === 1), 'EV3 a suite has no staff cap: with enough research engineers any depth finishes in a day', oneDay.join(' / '));
  // The ready-date estimate follows the same law (no 7 / 14 / 21 day floor).
  const sE = fresh();
  const est = (['basic', 'full', 'deep'] as const).map((k) => evalDaysEstimate(sE, k));
  check(est[0] <= est[1] && est[1] <= est[2] && est.every((d) => d >= 1), "EV3 the ready-date estimate grows with the suite's work and is at least a day", est.join(' / '));
  // Tokens per rollout follow the evaluated model's believed horizon: doubling it above one hour doubles the tokens.
  const sT = fresh();
  const withH = (min: number): ModelVersion => ({ ...v0(sT), evals: { ...v0(sT).evals, bench: { ...v0(sT).evals.bench, horizon: { score: min, sd: 0, day: 0, by: 'self' } } } });
  const tok = (min: number) => evalCost(sT, withH(min), 'full');
  const [a2, a4, a8, a05] = [tok(120), tok(240), tok(480), tok(30)];
  check(Math.abs(a4.tokens / a2.tokens - 2) < 1e-9 && Math.abs(a8.tokens / a4.tokens - 2) < 1e-9 && Math.abs(a4.h100eDays / a2.h100eDays - 2) < 1e-9,
    'EV3 tokens per rollout (and compute) double when the believed time horizon doubles above one hour', `2 h ${a2.tokens.toExponential(2)}, 4 h ${a4.tokens.toExponential(2)}, 8 h ${a8.tokens.toExponential(2)}`);
  check(Math.abs(a05.tokens - tok(60).tokens) < 1e-9, 'EV3 a rollout is at least an hour long: a 30-minute horizon costs the same as a 1-hour one', `${a05.tokens.toExponential(2)}`);
  // An external suite runs on the evaluator's own fixed staff: the lab's AI labour does not change its days.
  const ext1 = daysAt('full', 'evalIndep', 0, 1);
  const ext3 = daysAt('full', 'evalIndep', 0, 3);
  check(ext1 === ext3 && ext1 > 0 && ext1 < 2000, "EV3 an external suite's days do not depend on the lab's AI labour m", `m 1: ${ext1} d, m 3: ${ext3} d`);
}

// ───────── EV4 compute from the experiments pool ─────────
{
  const s = game();
  const ctx = makeCtx(s);
  const t = queueEval(s, v0(s), 'full', 'self', 'order') as EvalTask;
  // A tiny pool: progress goes only as far as the compute.
  const used = evalsDay(s, ctx, 1, 1, 1);
  check(Math.abs(used - 1) < 1e-9 && Math.abs(t.progress - 1 / t.h100eDays) < 1e-9, 'EV4 a suite advances only as far as the experiments pool\'s compute goes', `used ${used} H100e-days, progress ${t.progress.toExponential(2)} (1 ÷ ${Math.round(t.h100eDays)})`);
  // Twin games, one with a suite running: the projects get the experiments pool minus the eval's H100e-days; serving
  // is untouched.
  const a = game();
  const b = game();
  queueEval(b, v0(b), 'deep', 'self', 'order');
  const h0 = b.player.models.evalSpent.h100eDays;
  run(a, 1);
  run(b, 1);
  const pool = expPoolH100e(b); // today's pool (the auto mix moves compute on day 1)
  const ev = b.player.models.evalSpent.h100eDays - h0;
  const ratio = (b.player.research.last?.flopAvail ?? 0) / (a.player.research.last?.flopAvail ?? 1);
  // CP3 rewrite (SR-21): eval suites' H100e are a sub-use of the Safety line; the capability experiment pool and serving
  // no longer pay for them.
  check(ev > 0 && Math.abs(ratio - 1) < 1e-6 && poolsOf(a).serving === poolsOf(b).serving,
    'EV4 eval compute comes out of the safety line (projects keep the experiments pool), not serving',
    `eval ${ev.toFixed(1)} H100e-days of ${Math.round(pool)}: project FLOP ×${ratio.toFixed(6)}; serving ${Math.round(poolsOf(b).serving)} H100e in both`);
}

// ───────── EV5 the standing policy queues suites ─────────
{
  const s = game();
  // The start run's version: its release suite is queued at the gate's depth (full by default).
  const until = daysUntil(s, () => s.player.models.versions.some((v) => v.status === 'evaluating'), 300);
  const ev = s.player.models.versions.find((v) => v.status === 'evaluating') as ModelVersion;
  run(s, 1);
  const rel = ev && openEval(s, ev.id);
  check(!!rel && rel.why === 'release' && rel.depth === 'full', 'EV5 the release gate queues a suite at its depth for a finished version', `${ev?.name} after ${until} d: ${rel ? `${rel.depth} ${rel.why}` : 'none'}`);
  // Framework: deep assessment + external evaluators → a deep suite.
  const g = game();
  act(g, 'safety.frameworkEvals', { depth: 'deep', external: true });
  daysUntil(g, () => g.player.models.versions.some((v) => v.status === 'evaluating'), 300);
  run(g, 1);
  const gv = g.player.models.versions.find((v) => v.status === 'evaluating');
  check(!!gv && openEval(g, gv.id)?.depth === 'deep', 'EV5 gate full + external queues a deep suite', gv ? openEval(g, gv.id)?.depth ?? 'none' : 'no version');
  // Auto-evaluate re-runs a policy model on the cadence and when it changed in place; off: nothing.
  for (const [label, prep, want] of [
    ['cadence', (x: GameStateV2, v: ModelVersion) => { v.evals.suiteDay = x.time.day - REEVAL_DAYS; }, true],
    ['changed in place (the recipe the stream applied)', (x: GameStateV2, v: ModelVersion) => { v.evals.suiteDay = x.time.day - 5; v.evals.recipeAt = inPlaceRecipe(x, v) - REEVAL_DG - 0.01; }, true],
    ['recent and unchanged', (x: GameStateV2, v: ModelVersion) => { v.evals.suiteDay = x.time.day - 5; v.evals.recipeAt = inPlaceRecipe(x, v); }, false],
    ['true level moved, no known change (F6: no hidden-truth trigger)', (x: GameStateV2, v: ModelVersion) => { v.evals.suiteDay = x.time.day - 5; v.evals.recipeAt = inPlaceRecipe(x, v); v.G += 1; v.Lg += 0.8; }, false],
    ['policy off', (x: GameStateV2, v: ModelVersion) => { v.evals.suiteDay = x.time.day - REEVAL_DAYS; act(x, 'products.policy', { autoEvaluate: false }); }, false],
  ] as const) {
    const x = game();
    const pm = policyModels(x)[0];
    prep(x, pm);
    run(x, 1);
    const t = openEval(x, pm.id);
    check(!!t === want && (!t || t.why === 'policy'), `EV5 auto-evaluate: ${label} → ${want ? 'a re-run is queued' : 'no re-run'}`, t ? `${t.depth} ${t.why}` : 'none');
  }
  // Its cost is visible: the policy's preview shows what a re-run takes.
  const x = game();
  const pv = previewOf(x, 'products.policy', { autoEvaluate: true });
  const reLine = pv.costs.find((c) => c.currency === 'staffTime' && /re-run/.test(c.target ?? ''));
  const cLine = pv.costs.find((c) => c.currency === 'compute');
  check(!!reLine && reLine.amount > 0 && !!cLine && cLine.amount > 0, 'EV5 the auto-evaluate policy shows a re-run\'s cost (research engineers, compute)', `${reLine?.amount} ${reLine?.target}; ${cLine?.amount} ${cLine?.target}`);
}

// ───────── EV6 promotion waits for the eval ─────────
{
  const s = game();
  act(s, 'research.safReAlloc', { need: 'evals', max: 0 }); // CP3 rewrite (SR-21): the safety list's evals need
  daysUntil(s, () => s.player.models.versions.some((v) => v.status === 'evaluating'), 300);
  const v = s.player.models.versions.find((x) => x.status === 'evaluating') as ModelVersion;
  run(s, 60);
  const t = openEval(s, v.id);
  check(v.status === 'evaluating' && !!t && t.progress === 0, 'EV6 with no research engineers on evals the version stays in evaluation (no fixed days)', `${v.name} ${v.status} after 60 d, progress ${t?.progress}`);
  act(s, 'research.safReAlloc', { need: 'evals', max: -1 });
  const d = daysUntil(s, () => v.status !== 'evaluating', 60);
  check(v.status === 'ready' && (v.evals.suiteDay ?? -1) >= s.time.day - 1 && !openEval(s, v.id), 'EV6 once the suite\'s work is done the version is ready with its measurement', `${d} d after the cap lifted; suite day ${v.evals.suiteDay}, today ${s.time.day}`);
  // Gate none: released at once; auto-evaluate gives it a basic suite that blocks nothing.
  const g = game();
  act(g, 'safety.frameworkEvals', { depth: 'none', external: false });
  // CP3d: since TIERS the day-0 lineup has several versions (V0 and its tiers, already measured): wait for a new one.
  const n0 = g.player.models.versions.length;
  daysUntil(g, () => g.player.models.versions.length > n0, 300);
  run(g, 1);
  const nv = g.player.models.versions[g.player.models.versions.length - 1];
  const nt = openEval(g, nv.id);
  check(nv.status !== 'evaluating' && !!nt && nt.depth === 'basic' && nt.why === 'policy', 'EV6 gate none: the version is ready at once; auto-evaluate queues a basic suite', `${nv.status}, ${nt ? `${nt.depth} ${nt.why}` : 'no suite'}`);
}

// ───────── EV7 elicitation: depth and independent evaluators ─────────
{
  const s = game();
  const v = v0(s);
  const b = BENCHMARKS.find((x) => x.id === 'patchPro')!;
  const mean = (by: 'self' | 'evalIndep', depth: 'basic' | 'full' | 'deep') => {
    const rng = new StreamRng(s, 'runs');
    let a = 0;
    for (let i = 0; i < 400; i++) a += measureBench(s, v, b, by, rng, depth);
    return a / 400;
  };
  const self = mean('self', 'full');
  const indep = mean('evalIndep', 'full');
  const basic = mean('self', 'basic');
  const deep = mean('self', 'deep');
  check(ELICITATION.evalIndep > 0 && indep > self + 1, 'EV7 independent evaluators keep their extra elicitation (higher scores at the same depth)', `${b.name}: self ${self.toFixed(1)}, independent ${indep.toFixed(1)}`);
  check(basic < self && self < deep, 'EV7 deeper suites elicit more (basic < full < deep)', `${basic.toFixed(1)} / ${self.toFixed(1)} / ${deep.toFixed(1)}`);
  // An external suite works with the evaluator's own staff: no lab research engineers, the lab's compute and engineers.
  const x = game();
  const before = capReCapacity(x);
  const no = act(x, 'runEvals', { versionId: v0(x).id, by: 'evalIndep' });
  const t = openEval(x, v0(x).id, 'evalIndep');
  const d = daysUntil(x, () => !openEval(x, v0(x).id, 'evalIndep'), 120);
  const rec = v0(x).evals.bench.patch;
  check(!no && !!t && t.reTW === 0 && t.h100eDays > 0 && rec?.by === 'evalIndep' && capReCapacity(x) === before,
    'EV7 an independent suite runs on its own staff (no lab research engineers) and records its evaluator', `${no ?? 'queued'}, done in ${d} d, PatchBench by ${rec?.by}`);
}

// ───────── EV9 the reference lab's eval cost ─────────
// Quick: read the reference lab's states off the day-400 / day-900 fixtures (no year of RefBot play): what its evals have
// cost so far is a few % of its research engineers' time and a sliver of the experiments pool, and the day-0 estimate
// grows with the depth. Cumulative (evalSpent over the days played at today's capacity, an upper bound on capacity, so a
// lower bound on the share), not today's snapshot: since evals are ordinary work (DATA-TRAINING §1) a suite finishes in
// days, so on a given day none may be running.
for (const f of ['day400.json', 'day900.json']) {
  const s = deserialize(readFileSync(join(FIXTURE_DIR, f), 'utf8'));
  const sp = s.player.models.evalSpent;
  const days = Math.max(1, s.time.day);
  const reShare = sp.reTW / ((capReCapacity(s) * days) / 7);
  const cShare = sp.h100eDays / (expPoolH100e(s) * days);
  check(sp.suites > 0 && reShare > 0 && reShare < 0.03, `EV9 ${f}: the reference lab's evals take a few % of its research engineers at most`, `${(reShare * 100).toFixed(2)}% (${sp.suites} suites so far, ${r2(sp.reTW)} RE team-weeks)`);
  check(cShare > 0 && cShare < 0.01, `EV9 ${f}: eval compute is a sliver of the experiments pool`, `${(cShare * 100).toFixed(4)}% (${Math.round(sp.h100eDays)} H100e-days so far)`);
}
{
  const s0 = deserialize(readFileSync(join(FIXTURE_DIR, 'day0.json'), 'utf8'));
  const d = (['basic', 'full', 'deep'] as const).map((k) => evalDaysEstimate(s0, k));
  check(d.every((x) => Number.isFinite(x) && x >= 1) && d[0] <= d[1] && d[1] <= d[2], 'EV9 at day 0 (no other safety need) the ready-date estimate of a suite is finite and grows with depth (work over the staff on evals)', `basic ${d[0]}, full ${d[1]}, deep ${d[2]} days`);
}
// Full only: the year of RefBot play (365 days ≈ 5 CPU-s) for the release suites' actual waits.
if (!SMOKE) {
  const s = refGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed: 2027 }));
  const releaseDays: number[] = [];
  const since = new Map<string, number>();
  for (let d = 1; d <= 365; d++) {
    runRef(s, d);
    for (const v of s.player.models.versions) {
      if (v.status === 'evaluating' && !since.has(v.id)) since.set(v.id, d);
      else if (v.status !== 'evaluating' && (since.get(v.id) ?? -1) >= 0) { releaseDays.push(d - (since.get(v.id) as number)); since.set(v.id, -1); }
    }
  }
  const label = "EV9 the reference lab's release suites take about two weeks or less";
  KNOWN[label] = 'OPEN.md § Finance and model: RefBot release suites wait 29-89 d in a year (the ready-date preview says 14-24 d): staffing/queue question (evals EV9)';
  check(releaseDays.length > 3 && Math.max(...releaseDays) <= 16, label, releaseDays.join(', '));
}

finish('evals');
