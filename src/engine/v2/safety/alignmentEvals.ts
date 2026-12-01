// SR-07 (SAFETY-REDESIGN §3.5, §4.3 channel 3): alignment-evaluation results as evidence, and the test-vs-real gap.
//
// An alignment eval runs n test scenarios on a model and counts the k in which it misbehaves (games the grader, schemes,
// sabotages, overreaches, says it is being tested). The result is k of n with a 90% interval (Wilson); it is an
// evidence item on each trait the eval reads (reading k/n, noise = the interval's sd), de-biased like every reading by
// its believed penalty (SPEC-HARM §2.9): behaviour in tests understates behaviour in real use by the model's evaluation
// awareness, real = test ÷ (1 − 0.8·EA) (the published confound, Opus 4 blackmail 55.1% believed-real vs 6.5%
// believed-eval; research/05 §1.7). The lab does not know EA: the penalty's sd comes from the EA belief (fed by the
// eval-awareness eval's k of n) and sets the tests' systematic floor. The gap view compares the tests channel (release
// readings, raw) with the real-use channel (live monitors, de-biased). Readouts read measured records and beliefs only,
// never true traits.
import { EA_CONFOUND, SAFETY_EVALS } from '../../../data/v2/benchmarks';
import type { BeliefEvidence, GameStateV2, ModelVersion, RngLike, TraitId } from '../types';
import { clamp01 } from './common';
import { SD_MAX, channelSums } from './beliefs';
import { penaltyBelief, storeReading } from './detection';
import { measuredOom } from '../core/oversight';
import { alignOf, aligned, type AlignedVersion } from './align';

/** Test scenarios per alignment eval in a full suite [D]: at a 20% rate the binomial sd √(p(1−p)/n) ≈ 0.063, the old
 *  SAFETY_EVAL_SD (0.06). A lighter suite runs n × its weight (floor ALIGN_EVAL_MIN_N). */
export const ALIGN_EVAL_N = 40;
export const ALIGN_EVAL_MIN_N = 10;
/** 90% two-sided z. */
export const EVAL_Z = 1.645;
/** A reading's noise never goes below this (a belief cannot be pinned by one test set) [D]. */
export const EVAL_SIGMA_FLOOR = 0.02;
/** Evals that awareness does not hide (it hides misbehaviour, not itself; honesty reads the same in both settings). */
export const NOT_HIDDEN = new Set(['evalAware', 'honesty']);

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** 90% Wilson interval of k of n. */
export function wilson(k: number, n: number, z = EVAL_Z): { lo: number; hi: number } {
  if (n <= 0) return { lo: 0, hi: 1 };
  const p = k / n, z2 = z * z, d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { lo: clamp01(c - h), hi: clamp01(c + h) };
}
export const scenarioCount = (weight: number) => Math.max(ALIGN_EVAL_MIN_N, Math.round(ALIGN_EVAL_N * weight));

function binomial(rng: RngLike, n: number, p: number): number {
  let k = 0;
  for (let i = 0; i < n; i++) if (rng.float() < p) k++;
  return k;
}

/** One stored alignment-eval result (ModelVersion.evals.safety[id]). */
export function evalRecord(k: number, n: number, day: number, by: 'self' | 'evalGov' | 'evalIndep') {
  const { lo, hi } = wilson(k, n);
  return { rate: r3(k / n), sd: r3(Math.max(EVAL_SIGMA_FLOOR, (hi - lo) / (2 * EVAL_Z))), day, by, k, n, lo: r3(lo), hi: r3(hi) };
}

/**
 * Run the alignment evals on `v` (engine side: the world's propensity in test scenarios is the true trait × the
 * awareness confound × the behavioural mask, the same physics as before). Each eval stores k of n and adds one evidence
 * item per trait it reads (source "eval/BB/<eval id>"). `awareness` = 1 − 0.8·EA_true (models/benchmarks.ts).
 */
export function runAlignmentEvals(s: GameStateV2, rng: RngLike, day: number, v: ModelVersion, by: 'self' | 'evalGov' | 'evalIndep', weight: number, awareness: number): void {
  const n = scenarioCount(weight);
  for (const e of SAFETY_EVALS) {
    const truth = e.traits.reduce((a, t) => a + (alignOf(s, v.id).traitsTrue[t] ?? 0), 0) / e.traits.length;
    const mask = e.traits.reduce((a, t) => a + (alignOf(s, v.id).masks[t]?.BB ?? 0), 0) / e.traits.length;
    const p = clamp01(truth * (NOT_HIDDEN.has(e.id) ? 1 : awareness) * (1 - mask));
    v.evals.safety[e.id] = evalRecord(binomial(rng, n, p), n, day, by);
  }
  // Evidence after the draws (draw order unchanged). Awareness-free evals first: evalAware feeds the EA belief the
  // other evals' believed penalty reads.
  const order = [...SAFETY_EVALS.filter((e) => NOT_HIDDEN.has(e.id)), ...SAFETY_EVALS.filter((e) => !NOT_HIDDEN.has(e.id))];
  for (const e of order) {
    const rec = v.evals.safety[e.id];
    for (const t of e.traits) evalEvidence(s, day, v, t, rec.rate, rec.sd, e.id, e.traits);
  }
}

/** One alignment-eval result as an evidence item on a belief: the rate read through behavioural tests, its believed
 *  penalty the eval's own awareness confound (1 − 0.8·EA at the EA belief; none on the awareness-free evals) and the
 *  lab's own masks. An eval of several traits reads their mean: the item keeps the believed sum of the others. */
export function evalEvidence(s: GameStateV2, day: number, v: ModelVersion, trait: TraitId, rate: number, sd: number, evalId: string, traits: readonly TraitId[] = [trait]): void {
  const hidden = !NOT_HIDDEN.has(evalId);
  const pen = penaltyBelief(s, aligned(s, v), trait, 'BB', measuredOom(s, v), (ea) => (hidden ? 1 - EA_CONFOUND * ea : 1));
  const others = traits.filter((t) => t !== trait).map((t) => alignOf(s, v.id).beliefs[t]);
  const of: [number, number, number] | undefined = others.length ? [traits.length, others.reduce((a, b) => a + b.est, 0), Math.hypot(...others.map((b) => b.sd))] : undefined;
  storeReading(s, v, trait, { day, source: `eval/BB/${evalId}`, reading: rate, noise: sd, pHat: pen.p, sdP: pen.sd, ...(of ? { of } : {}) });
}

/** Release readings of the tests channel (alignment evals, the suite's and outside evaluators' behavioural tests) and
 *  live-monitor readings (real use). */
const isReleaseTest = (e: BeliefEvidence) => /^(eval|suite|external)\/BB/.test(e.source);
const isRealUse = (e: BeliefEvidence) => e.source.startsWith('monitor/');

/** What the tests channel shows, raw (k of n and test readings of the trait alone as read, pooled by precision). */
function testsShow(ev: readonly BeliefEvidence[]): number | undefined {
  let W = 0, Y = 0;
  for (const e of ev) if (isReleaseTest(e) && !e.of) { const w = 1 / Math.max(1e-3, e.noise) ** 2; W += w; Y += w * e.reading; }
  return W > 0 ? Y / W : undefined;
}
/** What real use shows: the live monitors' readings de-biased and combined per kind (beliefs.ts), kinds pooled. */
function realUseShows(ev: readonly BeliefEvidence[]): number | undefined {
  let W = 0, Y = 0;
  for (const c of channelSums(ev, undefined, isRealUse)) { const w = 1 / (c.varRandom + c.varSys); W += w; Y += w * c.y; }
  return W > 0 ? Y / W : undefined;
}

export interface TestGapView {
  /** Believed eval awareness, 90% band (from the EA belief). */
  eaLo: number; eaHi: number;
  /** The eval-awareness eval's last result (k of n), if run. */
  measured?: { k: number; n: number; lo: number; hi: number };
  /** Believed factor by which tests understate real use (1 = no gap), 90% band. */
  gLo: number; gHi: number;
  /** Real use vs tests on the same traits, when both were read: the release tests as read (pooled) and the live
   *  monitors de-biased (pooled), ratio real ÷ test. */
  logs?: { trait: TraitId; test: number; real: number; ratio: number }[];
}

/** The lab's believed test-vs-real gap for `v` (beliefs and measured records only). */
export function testGapView(v: Pick<AlignedVersion, 'beliefs' | 'evals'>): TestGapView {
  const b = v.beliefs.EA;
  const est = b?.est ?? 0.2, sd = b?.sd ?? SD_MAX;
  const eaLo = clamp01(est - EVAL_Z * sd), eaHi = clamp01(est + EVAL_Z * sd);
  const g = (ea: number) => 1 / (1 - EA_CONFOUND * ea);
  let gLo = g(eaLo), gHi = g(eaHi);
  const logs: NonNullable<TestGapView['logs']> = [];
  for (const t of ['SCHEME', 'SAND', 'POWER', 'RH'] as TraitId[]) {
    const ev = v.beliefs[t]?.evidence ?? [];
    const test = testsShow(ev);
    const real = realUseShows(ev);
    if (test === undefined || real === undefined || test < 0.02) continue;
    const ratio = real / test;
    logs.push({ trait: t, test: r3(test), real: r3(real), ratio: r3(ratio) });
    if (ratio > gHi) gHi = ratio; // real use above tests by more than awareness explains: the band widens up
  }
  const m = v.evals.safety.evalAware;
  return {
    eaLo: r3(eaLo), eaHi: r3(eaHi), gLo: r3(gLo), gHi: r3(gHi),
    measured: m?.n ? { k: m.k, n: m.n, lo: m.lo, hi: m.hi } : undefined,
    logs: logs.length ? logs : undefined,
  };
}

export interface AlignmentEvalRow {
  id: string; name: string; k: number; n: number; lo: number; hi: number; day: number; by: 'self' | 'evalGov' | 'evalIndep';
  /** Believed real-use rate, 90% band: the test interval × the gap band (awareness evals: the test interval). */
  realLo: number; realHi: number; hidden: boolean;
}

/** SR-07 readout: per alignment eval, k of n in tests with its interval and the believed real-use band; the gap. */
export function alignmentEvalView(v: Pick<AlignedVersion, 'beliefs' | 'evals'>): { rows: AlignmentEvalRow[]; gap: TestGapView } {
  const gap = testGapView(v);
  const rows: AlignmentEvalRow[] = [];
  for (const e of SAFETY_EVALS) {
    const r = v.evals.safety[e.id];
    if (!r?.n) continue;
    const { k, lo, hi } = r;
    const hidden = !NOT_HIDDEN.has(e.id);
    rows.push({ id: e.id, name: e.name, k, n: r.n, lo, hi, day: r.day, by: r.by, hidden,
      realLo: r3(hidden ? clamp01(lo * gap.gLo) : lo), realHi: r3(hidden ? clamp01(hi * gap.gHi) : hi) });
  }
  return { rows, gap };
}
