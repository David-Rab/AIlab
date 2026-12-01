// Shared helpers for v2 headless scripts (V2-SPEC §7). Owner: WS1.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { GOLDEN_TOL } from '../../src/data/v2/calibration';
import { tick } from '../../src/engine/v2/core/loop';
import { newGame } from '../../src/engine/v2/core/init';
import { decimalYear } from '../../src/engine/v2/core/time';
import { REF_PLAY, refAct, refPlay } from '../../src/engine/v2/bots/ref';
import { engine } from '../../src/engine/v2/index';
import { refTotal } from '../../src/engine/v2/production/ces';
import { SAFETY_JOB_SHARES, SAFETY_USES } from '../../src/data/v2/agents';
import type { ComputeSplit, EngineSystem, GameStateV2, ModelAlign, ModelVersion, SetupV2, TickOptions } from '../../src/engine/v2/types';

/** Give the safety AI staff `total` of the compute, split between the two jobs as the game starts them (81 : 19). */
export function setSafetyAgents(sp: ComputeSplit, total: number) {
  for (const u of SAFETY_USES) sp[u] = total * SAFETY_JOB_SHARES[u];
}

export const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURE_DIR = join(HERE, 'fixtures');

/** The T1 / T1L calibration targets (calreport/milestones.ts, calscan.ts): the golden milestone days per world. The golden days belonged to the
 *  removed old presets (the v1 integrator's output and slow SC's 2034–2035 range); the three timeline worlds have no golden days yet, so
 *  every world's `days` is empty and the checks that read them skip. */
export function calGolden(): { presets: Record<string, { days: Record<string, number> }> } {
  return { presets: { 'tl-fast': { days: {} }, 'tl-central': { days: {} }, 'tl-slow': { days: {} } } };
}
/** Tolerance (years) of milestone i (3 = SC) for a world's calibration target (see calGolden). */
export function calTol(_preset: string, i: number): number {
  return i === 3 ? GOLDEN_TOL.SC : GOLDEN_TOL.after;
}

export function runTo(s: GameStateV2, day: number, opts?: TickOptions) {
  while (s.time.day < day && !s.ending) tick(s, opts);
  return s;
}

/** Plain-JSON check: no undefined, NaN, ±Infinity, functions, class instances (V2 types.ts rules). */
export function validateJson(x: unknown, path = 's', errs: string[] = []): string[] {
  if (errs.length > 20) return errs;
  if (x === undefined) errs.push(`${path} is undefined`);
  else if (typeof x === 'number') {
    if (!Number.isFinite(x)) errs.push(`${path} = ${x}`);
  } else if (typeof x === 'function') errs.push(`${path} is a function`);
  else if (Array.isArray(x)) x.forEach((v, i) => validateJson(v, `${path}[${i}]`, errs));
  else if (x && typeof x === 'object') {
    const proto = Object.getPrototypeOf(x);
    if (proto !== Object.prototype && proto !== null) errs.push(`${path} is a ${proto?.constructor?.name ?? 'non-plain object'}`);
    for (const [k, v] of Object.entries(x)) validateJson(v, `${path}.${k}`, errs);
  }
  return errs;
}

/**
 * Stub compute (stands in for WS3 until merged): every lab's online compute tracks refTotal(t) at its start ratio
 * (the player at exactly 1×, i.e. h,k,c ≈ 1). Runs right after computeOnline (order 20).
 */
export const refComputeStub: EngineSystem = {
  id: 'stubRefCompute', owner: 'WS1', cadence: 'daily', order: 21, system: 'core',
  run(s) {
    const w = s.hidden.timeline;
    const yr = decimalYear(s);
    const ref = refTotal(w, yr);
    s.player.computeOnline = ref;
    for (const r of [...s.rivals, s.china.lab]) {
      const key = `stub:ratio:${r.core.id}`;
      if (s.flags[key] === undefined) s.flags[key] = r.core.computeOnline / refTotal(w, 2025.5);
      r.core.computeOnline = ref * Number(s.flags[key]);
    }
  },
};

/** Stub finance for fixtures (until WS3/WS5 cash flows land): cash never falls below the start balance. */
export const cashFloorStub: EngineSystem = {
  id: 'stubCashFloor', owner: 'WS1', cadence: 'daily', order: 131, system: 'core',
  run(s, ctx) {
    const floor = Number(s.flags['stub:cash0'] ?? (s.flags['stub:cash0'] = s.player.finance.cash));
    if (s.player.finance.cash < floor) ctx.bump('cash', floor - s.player.finance.cash, 'stub finance');
  },
};

/** New game prepared for RefBot calibration runs: stub finance (cash effectively infinite). */
export function refGame(setup: SetupV2): GameStateV2 {
  const s = newGame(setup);
  s.player.finance.cash = 1e6;
  return s;
}

/** The same with RefBot's whole turn but its finance autopilot (the stub pays): the safety programme, restraint levels and
 *  Trusted to AI as well as the model play (L14; the fixtures). */
export function runRefBot(s: GameStateV2, day: number, opts: TickOptions = {}) {
  const o: TickOptions = { ...opts, extraSystems: [refComputeStub, ...(opts.extraSystems ?? [])], skip: ['endings', ...(opts.skip ?? [])] };
  while (s.time.day < day && !s.ending) {
    refAct(s, engine, REF_PLAY, undefined, undefined, false);
    tick(s, o);
  }
  return s;
}

/** Run RefBot's model policy (refPlay) with the reference-compute stub until `day` or until `stop(s)` is true. The
 *  endings system is skipped: T1 measures the capability timeline, not how the game would end. */
export function runRef(s: GameStateV2, day: number, stop?: (s: GameStateV2) => boolean, opts: TickOptions = {}) {
  const o: TickOptions = { ...opts, extraSystems: [refComputeStub, ...(opts.extraSystems ?? [])], skip: ['endings', ...(opts.skip ?? [])] };
  while (s.time.day < day && !s.ending && !stop?.(s)) {
    refPlay(s, engine);
    tick(s, o);
  }
  return s;
}

let failures = 0;
let smokeSkipped = 0;
/** `--smoke` (test:quick): long multi-seed suites run 1–2 seeds or short horizons. Checks whose inputs are reduced go
 *  through smokeCheck and cannot fail; checks that still run at full strength stay binding. */
export const SMOKE = process.argv.includes('--smoke');
/** A calibration / statistical target. Exactly check() in a full run; under --smoke it prints a SMOKE line (never a
 *  failure), because its seeds or horizon were cut. */
export function smokeCheck(ok: boolean, label: string, detail = '', note?: string) {
  if (!SMOKE) return check(ok, label, detail);
  smokeSkipped++;
  console.log(`SMOKE ${note ?? (ok ? '(in band)' : '(out of band)')}  ${label}${detail ? '  — ' + detail : ''}`);
}
/** Documented deviations: a failing check whose label is listed here prints WARN instead of failing. */
export const KNOWN: Record<string, string> = {};
export function check(ok: boolean, label: string, detail = '') {
  const known = !ok && KNOWN[label];
  console.log(`${ok ? 'PASS' : known ? 'WARN' : 'FAIL'}  ${label}${detail ? '  — ' + detail : ''}${known ? `\n      known deviation: ${known}` : ''}`);
  if (!ok && !known) failures++;
}
export function finish(name: string) {
  if (SMOKE) console.log(`\n${name}: SMOKE mode (reduced seeds/horizons): ${smokeSkipped} calibration target(s) informational; run without --smoke for the binding checks`);
  console.log(failures ? `\n${name}: ${failures} failure(s)` : `\n${name}: all passed`);
  process.exit(failures ? 1 : 0);
}

/** A hypothetical model for a constructed case: run `f` with a version's alignment state partly replaced, then put it back. */
export function withAlign<T>(s: GameStateV2, versionId: string, over: Partial<ModelAlign>, f: () => T): T {
  const was = s.player.safety.models[versionId];
  s.player.safety.models[versionId] = { ...was, ...over };
  try { return f(); } finally { s.player.safety.models[versionId] = was; }
}

/** Add a test copy of version `fromId` to the lab: the version, and its alignment state copied from the original's. */
export function pushVersionCopy(s: GameStateV2, v: ModelVersion, fromId: string): void {
  s.player.models.versions.push(v);
  s.player.safety.models[v.id] = structuredClone(s.player.safety.models[fromId]);
}
