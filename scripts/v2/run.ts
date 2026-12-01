// Test runner for the v2 scripts (T0): tiers, a worker pool and one summary table.
//
//   npx tsx scripts/v2/run.ts --tier quick|full|perf [--only a,b] [--workers N] [--no-ui] [--list]
//
//   Tiers (design/TESTING.md §0: tests check that things work; calibration is not a test and lives in calreport.ts):
//   quick  tsc (main + scripts), lints and mechanism tests on constructed cases. No played games. Every task.
//   full   quick's checks in their full form, test:ui (build + headless browser; started first, it is mostly browser wait)
//          and sanity.ts (one played game against wide "nothing is absurd" bounds). The merge gate. hygiene's
//          performance checks are left out (wall time is meaningless on a loaded machine): see `perf`.
//   perf   hygiene's performance checks only. Run on a quiet machine.
//
// Each script runs as `node --import tsx scripts/v2/<file>` (no npx: under load npx alone costs ~10 s a script). Output
// goes to .simcache/logs/<id>.log; the summary prints script, mode, PASS/FAIL/WARN counts, cache hits and time; a JSON
// timing log is written to .simcache/last-run.json (and used to start the longest jobs first next time). Exit code 1
// on any failure. SIMCACHE=off|refresh is passed through (see simcache.ts). A job with `shards` is split into --prefill
// k/n shards that fill the cache in parallel; the script itself then runs on cache hits (none needs it today).
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { CACHE_DIR, ROOT, pruneCache } from './simcache';

type Tier = 'quick' | 'full' | 'perf';
interface Job {
  id: string;
  /** Command: a script under scripts/v2 (run with node --import tsx) or a raw argv. */
  script?: string;
  argv?: string[];
  args?: Partial<Record<Tier, string[]>>;
  tiers: Tier[];
  /** Label shown in the summary per tier (e.g. SMOKE). */
  mode?: Partial<Record<Tier, string>>;
  /** Fallback time estimate (s) for ordering when there is no timing log. */
  est: number;
  /** Started before everything else: test:ui is ~6 min of wall time but ~40 s of CPU (a browser waiting on the page),
   *  so it overlaps the simulations instead of adding its wall time at the end. */
  first?: boolean;
  /** Tiers in which the script's cached runs are first computed by `n` parallel `--prefill k/n` shards (the script
   *  itself then starts after them and reads the cache). Not used with SIMCACHE=off. */
  shards?: Partial<Record<Tier, number>>;
  /** Jobs that must finish first (set for the prefill shards). */
  after?: string[];
  /** CPU budget in CPU-seconds per tier (TESTING.md §1). INTERIM values (P1a): quick = the 2026-11-28 measured cpu s rounded up,
   *  full = 3x quick where unmeasured; phase 2 of the test cleanup lowers them. A job without one gets DEFAULT_BUDGET. */
  budget?: Partial<Record<Tier, number>>;
  /** Extra environment for the job. */
  env?: Record<string, string>;
}

const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const SMOKE = ['--smoke'];
const S = (tiers: Tier[], est: number, extra: Partial<Job> = {}): Partial<Job> => ({ tiers, est, ...extra });
const ALL: Tier[] = ['quick', 'full'];
const DEFAULT_BUDGET = 20; // CPU-s per job when a job declares none
const TIER_BUDGET_MIN: Partial<Record<Tier, number>> = { quick: 12, full: 18 }; // CPU-min for the tier in total (TESTING.md §0; designer 2026-11-28: quick 12 (≈ 10.8 measured; finance, hygiene, npcRisk, npcMarket the largest), full 18: the sanity game and the full forms of finance, hygiene, npcShocks, directorEndings, worktypes, designer 2026-11-28)
/** Every job. `full` lists exactly the old test:v2 chain (+ test:ui); quick adds the main tsc and SMOKE modes. */
const JOBS: Job[] = [
  { id: 'tsc-scripts', argv: [process.execPath, TSC, '--noEmit', '-p', 'scripts/v2/tsconfig.json'], budget: { quick: 10, full: 30 }, ...S(ALL, 30) } as Job,
  { id: 'tsc-main', argv: [process.execPath, TSC, '--noEmit', '-p', '.'], budget: { quick: 10, full: 30 }, ...S(['quick'], 20) } as Job,
  { id: 'effective', script: 'effective.ts', budget: { quick: 40, full: 120 }, ...S(ALL, 25) } as Job,
  { id: 'data', script: 'data.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 20) } as Job, // T4: constructed cases only (≈ 5 CPU-s)
  { id: 'suites', script: 'suites.ts', budget: { quick: 25, full: 75 }, ...S(ALL, 20) } as Job,
  { id: 'metrics', script: 'metrics.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 10) } as Job,
  { id: 'sites', script: 'sites.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE bot round' }, budget: { quick: 10, full: 30 }, ...S(ALL, 90) } as Job,
  { id: 'signals', script: 'signals.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 20) } as Job,
  { id: 'successor', script: 'successor.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 30) } as Job,
  { id: 'research', script: 'research.ts', budget: { quick: 30, full: 30 }, ...S(ALL, 35) } as Job,
  { id: 'evals', script: 'evals.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 25, full: 30 }, ...S(ALL, 30) } as Job,
  { id: 'safetyresearch', script: 'safetyresearch.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 25) } as Job,
  { id: 'worktypes', script: 'worktypes.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 25, full: 70 }, ...S(ALL, 60) } as Job,
  { id: 'fixtures', script: 'fixtures.ts', budget: { quick: 5, full: 5 }, ...S(ALL, 120) } as Job,
  { id: 'hygiene', script: 'hygiene.ts', args: { quick: ['--no-perf'], full: ['--no-perf', '--deep'], perf: ['--perf-only'] }, mode: { quick: 'no perf', full: 'no perf, deep sweeps', perf: 'perf only' }, budget: { quick: 45, full: 100 }, ...S(['quick', 'full', 'perf'], 120) } as Job,
  { id: 'lint-hidden', script: 'lint-hidden.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 10) } as Job,
  { id: 'lint-ux', script: 'lint-ux.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 10) } as Job,
  { id: 'lint-tradeoffs', script: 'lint-tradeoffs.ts', budget: { quick: 30, full: 90 }, ...S(ALL, 10) } as Job,
  { id: 'lint-structure', script: 'lint-structure.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 10) } as Job,
  // Every KNOWN registration points at an existing OPEN.md row (TESTING.md §5).
  { id: 'lint-known', script: 'lint-known.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 10) } as Job,
  // Back-of-envelope estimates (TESTING.md §0): pure calculations vs registry targets; out of band WARNs, only NaN / ×10 fails.
  { id: 'estimates', script: 'estimates.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 5) } as Job,
  { id: 'safety', script: 'safety.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 40, full: 40 }, ...S(ALL, 40) } as Job,
  { id: 'danger', script: 'danger.ts', budget: { quick: 20, full: 60 }, ...S(ALL, 60) } as Job,
  { id: 'oversight', script: 'oversight.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 30) } as Job,
  // E7 sabotage, E8 footholds, E9 control (merged in M5).
  { id: 'sabotage', script: 'sabotage.ts', budget: { quick: 30, full: 30 }, ...S(ALL, 60) } as Job,
  { id: 'footholds', script: 'footholds.ts', budget: { quick: 25, full: 25 }, ...S(ALL, 60) } as Job,
  { id: 'control', script: 'control.ts', budget: { quick: 30, full: 30 }, ...S(ALL, 60) } as Job,
  { id: 'viewLeak', script: 'viewLeak.ts', budget: { quick: 30, full: 30 }, ...S(ALL, 40) } as Job, // H3: the belief view reads no hidden value; the truth view does
  { id: 'tell', script: 'tell.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L10: legal clocks, disclosable items, the pledge changes no training
  { id: 'blindSpots', script: 'blindSpots.ts', budget: { quick: 15, full: 15 }, ...S(ALL, 3) } as Job, // safety rework DL4: blind-spot factors on the truth reading rule, inheritance, redraw
  { id: 'beliefs', script: 'beliefs.ts', budget: { quick: 15, full: 15 }, ...S(ALL, 8) } as Job, // H9: the belief rule (de-bias, per-kind floor, recompute from the list, no drift)
  // E13 (merged in M5).
  { id: 'safetyitems', script: 'safetyitems.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework R1: item / programme / node-output data shape
  { id: 'methoditems', script: 'methoditems.ts', budget: { quick: 30, full: 30 }, ...S(ALL, 3) } as Job, // safety rework R5b: methods as owned items (start truth, strength reads the item, healing, adoption, validation, F2 / F5 cuts)
  { id: 'worldLinks', script: 'worldLinks.ts', budget: { quick: 15, full: 15 }, ...S(ALL, 3) } as Job, // safety rework DL3: the links object and the fold (stepTraits equals the pre-DL3 one with D = k, ln k's draw per level, the loss threshold draw)
  { id: 'restraint', script: 'restraint.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L1: restraint data (four ordered values per item), defaults, resolver (edits, label, unlock fallbacks), builders, writers
  { id: 'restrain', script: 'restrain.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L4: the restrain action: first-day default, preview = next-day outputs, below-minimum override, item edits
  { id: 'alerts', script: 'alerts.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L11: the alert channel: each kind fires once and ends with its condition; raises, looks ending and fixes raise none
  { id: 'frameworkmin', script: 'frameworkMin.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L5: framework minimum levels (raise / lower), holds only for missing evidence, C5 deep look, automatic external evaluation, evaluator choice
  { id: 'watchers', script: 'watchers.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L2: monitors paid by the watched job / product (coverage, spend, work), no trusted model → no watcher, the watcher rule's coverage-vs-catch trade
  { id: 'fixes', script: 'fixes.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L8: automatic fixes after incidents (an RH / PROXY incident queues one hardening pass on the right family: none while queued, within 90 days or at the floor; a new run plan lists every owned method)
  { id: 'stopcontrols', script: 'stopcontrols.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework L9: the two stop controls (pause frontier training: base and post runs only, lifting resumes; stop using a model: every deployment and job moves to the checkpoint, the preview is the applied state)
  { id: 'worldK', script: 'worldK.ts', budget: { quick: 25, full: 25 }, ...S(ALL, 10) } as Job, // safety rework DL6: k̂ (prior from the level, Kalman update on release readings, method-targeted traits out, no hidden read)
  { id: 'lookNow', script: 'lookNow.ts', budget: { quick: 25, full: 25 }, ...S(ALL, 10) } as Job, // safety rework L7: look into this now (preview = the stepped queue)
  { id: 'deepLooks', script: 'deepLooks.ts', budget: { quick: 25, full: 25 }, ...S(ALL, 10) } as Job, // safety rework L6: deep looks (triggers once, merge, no loop, order, readings through read, tampering)
  { id: 'realism', script: 'realism.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 5) } as Job, // safety rework DL7: r-hat (prior = the stated range, weekly update from reading scatter, censored readings, each reading once, no hidden read)
  { id: 'safeguarditems', script: 'safeguarditems.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework R5c: safeguards as owned items (start truth, containment, adoption, gatekeeper, classifiers)
  { id: 'results', script: 'results.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework R9: the results log (one record per project, side finds, publishing)
  { id: 'instrumentitems', script: 'instrumentitems.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job, // safety rework R5a: instruments as owned items (start truth, believed vs true, validation, adoption)
  { id: 'safetyideas', script: 'safetyideas.ts', budget: { quick: 12, full: 12 }, ...S(ALL, 30) } as Job,
  // E10: safety-rate mechanisms (directions and identities) on one typical probe world; the sourced bands are estimates (estimates/safety.ts).
  { id: 'safetyrates', script: 'safetyrates.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 3) } as Job,
  // Corporate structure (corp): constructed cases, no bands. Budgets from one measured run (7-9 s wall each).
  { id: 'corp', script: 'corp.ts', budget: { quick: 12, full: 12 }, ...S(ALL, 10) } as Job, // C1: control model (votes, controller, seats)
  { id: 'partners', script: 'partners.ts', budget: { quick: 15, full: 15 }, ...S(ALL, 12) } as Job, // C7a: partner deal shape (commitment in dollars, tranches, strings, rescue)
  { id: 'distribution', script: 'distribution.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 8) } as Job, // C7c: distribution replaces the revenue share; the legacy Northwind share
  // Constructed mechanism checks only (no played game since the CRB move); full adds a year of ticks and the 6-year site wait.
  { id: 'finance', script: 'finance.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 70, full: 140 }, ...S(ALL, 140) } as Job,
  { id: 'worldfx', script: 'worldfx.ts', budget: { quick: 20, full: 20 }, ...S(ALL, 20) } as Job,
  { id: 'directorEndings', script: 'directorEndings.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 20, full: 60 }, ...S(ALL, 120) } as Job,
  { id: 'products', script: 'products.ts', budget: { quick: 20, full: 30 }, ...S(ALL, 30) } as Job,
  // MARKET-V4 rule 7: a preview is the year ahead, buyers, prices and the stores moving (formula = the tick's step; paper calculations on edits).
  { id: 'previewYear', script: 'previewYear.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 6) } as Job, // rule 7 (MARKET-V4): the year-mean formula vs the tick's step, paper calculations on constructed edits
  { id: 'serving', script: 'serving.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 25, full: 90 }, ...S(ALL, 60) } as Job,
  // MARKET-V4 'What works means': the seven rules on hand-built markets and the day-0/400/900 fixtures (R7 in previewYear). No sim; ~5 s wall.
  { id: 'marketRules', script: 'marketRules.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 5) } as Job,
  // MARKET-V4 "Serving" and "Demand": the one queue, each market's own work and the store (Q5–Q8, task S), on constructed segments and the day-400 fixture. No sim.
  { id: 'queueRules', script: 'queueRules.ts', budget: { quick: 10, full: 10 }, ...S(ALL, 6) } as Job,
  { id: 'money', script: 'money.ts', budget: { quick: 25, full: 30 }, ...S(ALL, 60) } as Job,
  // T7 (DATA-TRAINING): RefBot's stream share and data-wall licence, constructed on the day-400 fixture, no sim.
  { id: 'botdata', script: 'botdata.ts', budget: { quick: 20, full: 20 }, ...S(ALL, 4) } as Job,
  { id: 'idle', script: 'idle.ts', budget: { quick: 15, full: 15 }, ...S(ALL, 150) } as Job,
  // P1a: scripts that asserted but ran in no tier (TEST-AUDIT D-orphans Task A). Budgets are interim, set from one measured run.
  { id: 'npcData', script: 'npcData.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 2) } as Job,
  { id: 'npcReference', script: 'npcReference.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 5) } as Job,
  { id: 'npcShocks', script: 'npcShocks.ts', args: { quick: SMOKE }, mode: { quick: 'SMOKE' }, budget: { quick: 15, full: 120 }, ...S(ALL, 5) } as Job,
  { id: 'npcEndings', script: 'npcEndings.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 4) } as Job,
  { id: 'npcMoney2', script: 'npcMoney2.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 5) } as Job,
  { id: 'npcSetup', script: 'npcSetup.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 10) } as Job,
  { id: 'npcMarket', script: 'npcMarket.ts', budget: { quick: 50, full: 150 }, ...S(ALL, 35) } as Job,
  { id: 'npcPublic', script: 'npcPublic.ts', budget: { quick: 30, full: 90 }, ...S(ALL, 20) } as Job,
  { id: 'npcLabs', script: 'npcLabs.ts', budget: { quick: 60, full: 180 }, ...S(ALL, 40) } as Job,
  { id: 'npcRisk', script: 'npcRisk.ts', budget: { quick: 55, full: 165 }, ...S(ALL, 40) } as Job,
  { id: 'npcMisalignment', script: 'npcMisalignment.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 12) } as Job,
  { id: 'worldObserve', script: 'worldObserve.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 6) } as Job,
  { id: 'worldPublic', script: 'worldPublic.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 10) } as Job,
  { id: 'worldUsgov', script: 'worldUsgov.ts', budget: { quick: 30, full: 90 }, ...S(ALL, 20) } as Job,
  { id: 'worldChina', script: 'worldChina.ts', budget: { quick: 30, full: 90 }, ...S(ALL, 20) } as Job,
  { id: 'worldUiReadouts', script: 'worldUiReadouts.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 5) } as Job,
  { id: 'labourinit', script: 'labourinit.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 3) } as Job,
  { id: 'margins', script: 'margins.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 12) } as Job,
  { id: 'optsplit', script: 'optsplit.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 3) } as Job,
  { id: 'market', script: 'market.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 6) } as Job,
  { id: 'poach', script: 'poach.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 6) } as Job,
  { id: 'startstaff', script: 'startstaff.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 3) } as Job,
  { id: 'stars', script: 'stars.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 7) } as Job,
  { id: 'repool', script: 'repool.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 3) } as Job,
  { id: 'safjobs', script: 'safjobs.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 3) } as Job,
  { id: 'safpool', script: 'safpool.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 4) } as Job,
  { id: 'linestart', script: 'linestart.ts', budget: { quick: 20, full: 60 }, ...S(ALL, 9) } as Job,
  { id: 'rdm01', script: 'rdm01.ts', budget: { quick: 15, full: 45 }, ...S(ALL, 7) } as Job,
  { id: 'rdm01b', script: 'rdm01b.ts', budget: { quick: 12, full: 12 }, ...S(ALL, 6) } as Job,
  { id: 'rdm02', script: 'rdm02.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 4) } as Job,
  { id: 'levellint', script: 'levellint.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 5) } as Job,
  { id: 'registry-lint', script: 'registry-lint.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 5) } as Job,
  { id: 'scenarios-lint', script: 'scenarios-lint.ts', budget: { quick: 5, full: 15 }, ...S(ALL, 2) } as Job,
  { id: 'milestonepred', script: 'milestonepred.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 6) } as Job,
  // bal F1/F2: know-how diffusion, direct calls (no sim). bal F7: lead readouts on a forced central game to 2027.0 (full only).
  { id: 'diffusion', script: 'diffusion.ts', budget: { quick: 10, full: 30 }, ...S(ALL, 5) } as Job,
  { id: 'leadread', script: 'leadread.ts', budget: { full: 60 }, ...S(['full'], 30) } as Job,
  // Model naming: start names, one RefBot game, theme change (full only: the game).
  { id: 'naming', script: 'naming.ts', budget: { full: 60 }, ...S(['full'], 30) } as Job,
  // One played RefBot game (tl-central) against wide "nothing is absurd" bounds (TESTING.md §0). Full only.
  // Data-flow guard + input map (ARCHITECTURE.md S1): 2 fixtures x 100 days x2, plus one act() per available action. Full only. Budget 40: measured 36 cpu s (800 ticked days incl. the proxy overhead).
  // Safety stand-in (SPEC-HARM §2.13, H14): safety alone on a recording equals the coupled game (30 live days + the stored 400). Measured ~8 + ~8 CPU-s. Full only.
  { id: 'standin', script: 'standin.ts', budget: { full: 25 }, ...S(['full'], 12) } as Job,
  { id: 'flow', script: 'flow.ts', budget: { full: 40 }, ...S(['full'], 30) } as Job,
  { id: 'sanity', script: 'sanity.ts', budget: { full: 300 }, ...S(['full'], 300) } as Job,
  { id: 'ui', argv: ['npm', 'run', 'test:ui'], budget: { full: 60 }, ...S(['full'], 300, { first: true }) } as Job,
];

/** Scripts under scripts/v2 that are tools or helpers, not tests (D-orphans.md Task A "tools and helpers"). A top-level script that
 *  asserts must be a job above or be named here (and then not assert); the orphan guard fails quick and full otherwise. */
const TOOLS = [
  'balrun', 'baldash', 'baldash-live', 'worlddash', 'bots', 'botgame', 'policies', 'matched', 'forcedInputs', 'overridePreload', 'paramOverride',
  'observer', 'calseeds', 'calibscore', 's1compare', 'tastecurve', 'calscan', 'starts', 'safety-emu', 'worldfx-refplay', 'readsweep', 'lint-tips',
  'profile', 'ref-trace', 'standinLib', 'botfingerprint', 'lib', 'run', 'simcache', 'uitest',
  // Asserts, but against AIFM rollout data outside git (aifm-runs/out/_scratch/...): a balance-session tool, not a suite test.
  'srefcheck',
  // The calibration report (TESTING.md §0): a balance tool, run at balance checkpoints, never a merge gate.
  'calreport',
];

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const tier = (opt('tier') ?? 'quick') as Tier;
if (!['quick', 'full', 'perf'].includes(tier)) {
  console.error(`unknown tier ${tier} (quick | full | perf)`);
  process.exit(2);
}
const only = opt('only')?.split(',').map((x) => x.trim()).filter(Boolean);
// Default workers: perf 1 (timings), else 4: the machine is shared by parallel sessions (TESTING.md §7); pass --workers to change.
const defaultWorkers = tier === 'perf' ? 1 : 4;
const workers = Math.max(1, Number(opt('workers') ?? defaultWorkers));
const noUi = argv.includes('--no-ui');
let jobs = JOBS.filter((j) => j.tiers.includes(tier));
if (noUi) jobs = jobs.filter((j) => j.id !== 'ui');
if (only) {
  const unknown = only.filter((id) => !JOBS.some((j) => j.id === id));
  if (unknown.length) {
    console.error(`unknown job(s): ${unknown.join(', ')}; jobs: ${JOBS.map((j) => j.id).join(', ')}`);
    process.exit(2);
  }
  jobs = JOBS.filter((j) => only.includes(j.id) && (j.tiers.includes(tier) || tier === 'full'));
}
// Prefill shards: `safety` becomes safety#0 … safety#n−1 (--prefill k/n) and then `safety` itself.
const cacheOff = ['off', '0', 'false'].includes((process.env.SIMCACHE ?? 'on').toLowerCase());
jobs = jobs.flatMap((j) => {
  const n = cacheOff ? 0 : (j.shards?.[tier] ?? 0);
  if (n < 2 || !j.script) return [j];
  const shards: Job[] = Array.from({ length: n }, (_, k) => ({ id: `${j.id}#${k}`, script: j.script, args: { [tier]: [...(j.args?.[tier] ?? []), '--prefill', `${k}/${n}`] }, mode: { [tier]: `prefill ${k}/${n}` }, tiers: [tier], est: j.est / n }));
  // Under SIMCACHE=refresh the shards recompute; the script itself must then read what they wrote.
  const env = process.env.SIMCACHE?.toLowerCase() === 'refresh' ? { SIMCACHE: 'on' } : undefined;
  return [...shards, { ...j, after: shards.map((x) => x.id), est: j.est / n, env }];
});
// A prerequisite outside this run (e.g. `--only safetyrates` without safety) is dropped, so the job still starts.
jobs = jobs.map((j) => (j.after ? { ...j, after: j.after.filter((a) => jobs.some((x) => x.id === a)) } : j));
/** Orphan guard: every top-level scripts/v2/*.ts|mjs that asserts (imports check/finish from ./lib, or prints FAIL lines) is a job or a listed tool. */
function orphans(): string[] {
  const jobScripts = new Set(JOBS.filter((j) => j.script).map((j) => j.script as string));
  const tools = new Set(TOOLS);
  const dir = join(ROOT, 'scripts', 'v2');
  const bad: string[] = [];
  for (const f of readdirSync(dir)) {
    if (f.startsWith('_') || f.startsWith('.') || !/\.(ts|mjs)$/.test(f) || jobScripts.has(f) || tools.has(f.replace(/\.(ts|mjs)$/, ''))) continue;
    const src = readFileSync(join(dir, f), 'utf8');
    if (/import[^;]*\b(check|finish)\b[^;]*from\s+'\.\/lib'/.test(src) || /['"`]FAIL\b/.test(src)) bad.push(f);
  }
  return bad;
}
if (argv.includes('--list')) {
  console.log(`tools  ${TOOLS.join(', ')}`);
  const o = orphans();
  if (o.length) console.log(`ORPHANS (assert but in no tier): ${o.join(', ')}`);
  for (const t of ['quick', 'full', 'perf'] as Tier[]) console.log(`${t.padEnd(6)} ${JOBS.filter((j) => j.tiers.includes(t)).map((j) => (j.mode?.[t] ? `${j.id} (${j.mode[t]})` : j.id)).join(', ')}`);
  process.exit(0);
}

// ---------- scheduling: longest first (last run's times, else the estimates) ----------
if (tier === 'quick' || tier === 'full') {
  const o = orphans();
  if (o.length) {
    console.error(`ORPHAN GUARD: these scripts assert but are neither a job in run.ts nor in TOOLS: ${o.join(', ')}. Add a job (TESTING.md §5) or, if it is a tool that asserts nothing, list it in TOOLS.`);
    process.exit(1);
  }
}
const LOG_DIR = join(CACHE_DIR, 'logs');
mkdirSync(LOG_DIR, { recursive: true });
const pruned = pruneCache(3);
const LAST = join(CACHE_DIR, 'last-run.json');
const prevTimes: Record<string, number> = {};
/** Each job's lowest cpu s seen in this checkout (tier:id), for the machine slowdown below. */
const bestCpu: Record<string, number> = {};
if (existsSync(LAST)) {
  try {
    const prev = JSON.parse(readFileSync(LAST, 'utf8')) as { history?: Record<string, number>; bestCpu?: Record<string, number> };
    Object.assign(prevTimes, prev.history ?? {});
    Object.assign(bestCpu, prev.bestCpu ?? {});
  } catch { /* ignore */ }
}
const keyOf = (j: Job) => `${tier}:${j.id}`;
// A job's critical path: its own time plus what waits on it (a prefill shard carries its script's time).
const estOf = (j: Job): number => (prevTimes[keyOf(j)] ?? (tier === 'quick' && j.args?.quick ? Math.min(j.est, 60) : j.est)) + Math.max(0, ...jobs.filter((x) => x.after?.includes(j.id)).map((x) => prevTimes[keyOf(x)] ?? x.est));
const queue = [...jobs].sort((a, b) => Number(!!b.first) - Number(!!a.first) || estOf(b) - estOf(a));

// ---------- machine load (share of all cores busy) ----------
const busy = () => {
  let b = 0;
  let t = 0;
  for (const c of os.cpus()) {
    const x = c.times;
    const tot = x.user + x.nice + x.sys + x.idle + x.irq;
    t += tot;
    b += tot - x.idle;
  }
  return { b, t };
};

// CPU of each node process, written at exit by an inline --import hook (summed per job).
const CPU_DIR = join(CACHE_DIR, 'cpu');
const HOOK = `data:text/javascript,${encodeURIComponent("import{writeFileSync as w}from'node:fs';const d=process.env.T0_CPU_DIR;if(d)process.on('exit',()=>{try{const u=process.cpuUsage();w(d+'/'+process.pid+'.json',JSON.stringify(u))}catch{}})")}`;

interface Result { id: string; mode: string; status: number; pass: number; fail: number; warn: number; smoke: number; hits: number; misses: number; wall: number; cpu: number; log: string; failLines: string[] }

function runJob(j: Job): Promise<Result> {
  return new Promise((done) => {
    const extra = j.args?.[tier] ?? [];
    const cmd = j.script ? [process.execPath, '--import', 'tsx', join('scripts', 'v2', j.script), ...extra] : [...(j.argv as string[]), ...extra];
    const log = join(LOG_DIR, `${j.id}.log`);
    const out = createWriteStream(log);
    const cpuDir = join(CPU_DIR, j.id);
    rmSync(cpuDir, { recursive: true, force: true });
    mkdirSync(cpuDir, { recursive: true });
    const nodeOpts = [process.env.NODE_OPTIONS ?? '', `--import=${HOOK}`].join(' ').trim();
    const t0 = Date.now();
    const viaShell = cmd[0] === 'npm'; // npm is a .cmd on Windows: run the whole line through the shell
    const child = spawn(viaShell ? cmd.join(' ') : cmd[0], viaShell ? [] : cmd.slice(1), { cwd: ROOT, shell: viaShell, env: { ...process.env, ...j.env, FORCE_COLOR: '0', T0_CPU_DIR: cpuDir, NODE_OPTIONS: nodeOpts } });
    let text = '';
    const onData = (d: Buffer) => {
      out.write(d);
      text += d.toString('utf8');
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', (code) => {
      out.end();
      const wall = (Date.now() - t0) / 1000;
      let cpu = 0;
      try {
        for (const f of readdirSync(cpuDir)) {
          const u = JSON.parse(readFileSync(join(cpuDir, f), 'utf8')) as { user: number; system: number };
          cpu += (u.user + u.system) / 1e6;
        }
      } catch { /* ignore */ }
      rmSync(cpuDir, { recursive: true, force: true });
      const lines = text.split(/\r?\n/);
      const count = (re: RegExp) => lines.filter((l) => re.test(l)).length;
      const sc = /simcache: (\d+) hit\(s\), (\d+) miss/.exec(text);
      done({
        id: j.id, mode: j.mode?.[tier] ?? (extra.length ? extra.join(' ') : ''), status: code ?? 1,
        pass: count(/^(PASS|OK)\b/), fail: count(/^FAIL\b/), warn: count(/^WARN\b/), smoke: count(/^SMOKE\b/),
        hits: sc ? Number(sc[1]) : 0, misses: sc ? Number(sc[2]) : 0, wall, cpu, log,
        failLines: lines.filter((l) => /^FAIL\b|error TS|Error:|ERR!/.test(l)).slice(0, 12),
      });
    });
  });
}

// ---------- pool ----------
const t0 = Date.now();
const b0 = busy();
const results: Result[] = [];
console.log(`run.ts --tier ${tier}: ${queue.length} job(s), ${workers} worker(s), SIMCACHE=${process.env.SIMCACHE ?? 'on'}${pruned ? `, pruned ${pruned} old cache entries` : ''}`);
let running = 0;
let next = 0;
await new Promise<void>((allDone) => {
  const pump = () => {
    if (next >= queue.length && running === 0) return allDone();
    while (running < workers && next < queue.length) {
      // The first queued job whose prerequisites have finished.
      const idx = queue.findIndex((x, i) => i >= next && (x.after ?? []).every((a) => results.some((r) => r.id === a)));
      if (idx < 0) break;
      const [j] = queue.splice(idx, 1);
      queue.splice(next, 0, j);
      next++;
      running++;
      runJob(j).then((r) => {
        running--;
        results.push(r);
        const ok = r.status === 0 && r.fail === 0;
        console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${r.id.padEnd(17)} ${r.wall.toFixed(0).padStart(5)} s${r.mode ? `  (${r.mode})` : ''}${ok ? '' : `  → ${r.log}`}`);
        if (!ok) for (const l of r.failLines) console.log(`         ${l}`);
        pump();
      });
    }
  };
  pump();
});
const wall = (Date.now() - t0) / 1000;
const b1 = busy();
const load = (b1.b - b0.b) / Math.max(1, b1.t - b0.t);

// ---------- summary ----------
const order = new Map(JOBS.map((j, i) => [j.id, i]));
const rank = (id: string) => (order.get(id.split('#')[0]) ?? 0) + (id.includes('#') ? Number(id.split('#')[1]) / 100 - 0.5 : 0);
results.sort((a, b) => rank(a.id) - rank(b.id));
const pad = (s: string | number, n: number, right = false) => (right ? String(s).padStart(n) : String(s).padEnd(n));
console.log(`\n${pad('script', 17)} ${pad('mode', 10)} ${pad('pass', 5, true)} ${pad('fail', 5, true)} ${pad('warn', 5, true)} ${pad('smoke', 5, true)} ${pad('cache', 7, true)} ${pad('wall s', 7, true)} ${pad('cpu s', 7, true)}  status`);
for (const r of results) {
  const ok = r.status === 0 && r.fail === 0;
  console.log(`${pad(r.id, 17)} ${pad(r.mode, 10)} ${pad(r.pass, 5, true)} ${pad(r.fail, 5, true)} ${pad(r.warn, 5, true)} ${pad(r.smoke, 5, true)} ${pad(r.hits + r.misses ? `${r.hits}/${r.hits + r.misses}` : '', 7, true)} ${pad(r.wall.toFixed(1), 7, true)} ${pad(r.cpu.toFixed(1), 7, true)}  ${ok ? 'ok' : `FAIL (exit ${r.status})`}`);
}
const baseJob = (id: string) => JOBS.find((j) => j.id === id.split('#')[0]);
// Machine slowdown: CPU seconds inflate when other sessions share the cores (×2 seen at 80% load). The median, over the
// jobs with a recorded best, of cpu ÷ that job's best cpu is the machine's factor (one job that alone grew doesn't move a
// median); every budget is scaled by it. Needs ≥ 5 jobs with a best, else ×1.
const ratios = results.filter((r) => (bestCpu[`${tier}:${r.id}`] ?? 0) > 1).map((r) => r.cpu / bestCpu[`${tier}:${r.id}`]).sort((a, b) => a - b);
const slowdown = ratios.length >= 5 ? Math.max(1, ratios[ratios.length >> 1]) : 1;
const budgetOf = (id: string) => (baseJob(id)?.budget?.[tier] ?? DEFAULT_BUDGET) * slowdown;
if (slowdown > 1.05) console.log(`machine slowdown ×${slowdown.toFixed(2)} (median job cpu vs its best over ${ratios.length} jobs): budgets scaled`);
// TESTING.md §1: a job's cpu (its prefill shards included) over its budget warns; over twice its budget fails the run, so a
// test that grows must be made cheaper or re-budgeted with a reason in the same change.
const jobCpu = new Map<string, number>();
for (const r of results) jobCpu.set(r.id.split('#')[0], (jobCpu.get(r.id.split('#')[0]) ?? 0) + r.cpu);
const overBudget: string[] = [];
for (const [id, cpu] of jobCpu) {
  const b = budgetOf(id);
  if (cpu > 2 * b) overBudget.push(id);
  if (cpu > b) console.log(`${cpu > 2 * b ? 'FAIL' : 'WARN'} over budget: ${id} used ${cpu.toFixed(1)} cpu s, budget ${b.toFixed(0)}${cpu > 2 * b ? ' (over twice its budget)' : ''}`);
}
const failed = results.filter((r) => r.status !== 0 || r.fail > 0 || overBudget.includes(r.id));
const tot = results.reduce((a, r) => ({ pass: a.pass + r.pass, fail: a.fail + r.fail, cpu: a.cpu + r.cpu }), { pass: 0, fail: 0, cpu: 0 });
const scripts = results.filter((r) => !r.id.includes('#'));
const shardNote = scripts.length < results.length ? ` (+ ${results.length - scripts.length} prefill shards)` : '';
console.log(`\n${tier}: ${scripts.length - failed.filter((r) => !r.id.includes('#')).length}/${scripts.length} scripts ok${shardNote}, ${tot.pass} checks passed, ${tot.fail} failed; wall ${(wall / 60).toFixed(1)} min, cpu ${(tot.cpu / 60).toFixed(1)} min, machine load ${(load * 100).toFixed(0)}% (${os.cpus().length} cores, ${workers} workers)`);
const tierBudget = TIER_BUDGET_MIN[tier];
// The whole tier over its budget fails too (not with --only, which runs a part of it).
const tierOver = tierBudget !== undefined && !only && tot.cpu / 60 > tierBudget * slowdown;
if (tierBudget !== undefined) console.log(`${tierOver ? 'FAIL over budget: ' : ''}total cpu ${(tot.cpu / 60).toFixed(1)} min vs the ${tier} tier budget of ${tierBudget} cpu-min${slowdown > 1.05 ? ` × ${slowdown.toFixed(2)}` : ''}`);
if (tierOver) failed.push({ id: `${tier} tier budget` } as Result);
if (tier === 'quick') console.log('quick is a smoke gate: SMOKE lines are informational; run the full tier (npm run test:full) before a merge.');
if (failed.length) console.log(`FAILED: ${failed.map((r) => r.id).join(', ')} (logs in ${LOG_DIR})`);

const history = { ...prevTimes };
for (const r of results) history[`${tier}:${r.id}`] = Math.round(r.wall);
for (const r of results) if (r.status === 0) bestCpu[`${tier}:${r.id}`] = Math.min(bestCpu[`${tier}:${r.id}`] ?? Infinity, r.cpu);
writeFileSync(LAST, JSON.stringify({ tier, date: new Date().toISOString(), workers, wall, load, simcache: process.env.SIMCACHE ?? 'on', results: results.map(({ failLines: _f, ...r }) => r), history, bestCpu }, null, 2));
process.exit(failed.length ? 1 : 0);
