// Safety rework H9 (design/safety/SPEC-HARM.md §2.9; CHOICES B4): the belief rule. A belief is recomputed from its prior
// and its evidence list; each reading is de-biased by its believed penalty p̂; one kind's readings combine with a floor at
// that kind's systematic error; no time drift.
// Guards: (1) unbiased in expectation when the believed penalty is the true one (closed form of the clamped reading: the
//   de-biased reading's mean equals the trait), biased by p/p̂ when it is not (so the check can fail); with the beliefs
//   equal to the truth, penaltyBelief's p̂ equals the true penalty; (2) 100 readings through one kind (the real
//   takeReading path, behavioural tests with an uncertain eval awareness) cannot narrow the range below that kind's floor,
//   while 100 readings without a systematic error do (the floor is what holds it); the list keeps 10 readings per kind;
//   (3) no drift: 10 days of the game on a new start change no belief whose evidence did not change, and every belief
//   equals its recompute; (4) recompute from the list is idempotent on every belief of the day-400 fixture; (5) a new
//   model starts from its parent's estimate moved and widened (no reading), and a stream day moves the prior and the
//   readings by the predicted change, keeping the floor; (6) the tests-vs-real-use gap is computed from the channels
//   (release tests as read vs live monitors de-biased); (7) MASK_SD is the closed form of the published retrain ranges;
//   (8) the C3 risk (DL5) widens a kind's floor.
// Cost: four newGames, 10 game days, the day-400 fixture read once, closed forms; ~5–8 CPU-s. Tier: quick and full.
import { readFileSync } from 'node:fs';
import { Rng } from '../../src/engine/rng';
import { join } from 'node:path';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { tick } from '../../src/engine/v2/core/loop';
import { zeroSignals } from '../../src/engine/v2/core/traitGraph';
import { deserialize } from '../../src/engine/v2/core/save';
import { alignOf, aligned } from '../../src/engine/v2/safety/align';
import { testGapView } from '../../src/engine/v2/safety/alignmentEvals';
import { BELIEF_CHANNEL_CAP, beliefFromEvidence, channelSums, deBiased, priorBelief, settled, streamed, withReading } from '../../src/engine/v2/safety/beliefs';
import { lineRisk } from '../../src/engine/v2/safety/blindSpots';
import { familyPenalty, penaltyBelief, takeReading } from '../../src/engine/v2/safety/detection';
import { MASK_SD } from '../../src/engine/v2/safety/instruments';
import { measuredOom } from '../../src/engine/v2/safety/oversight';
import { RETRAIN_TRUE, RETRAIN_VISIBLE, predictBeliefs } from '../../src/engine/v2/safety/traits';
import type { BeliefEvidence, GameStateV2, TraitBelief, TraitId } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const phi = (z: number) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
/** Standard normal CDF (Abramowitz–Stegun 7.1.26 on erf; |error| < 1.5e-7). */
function Phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
/** E[clamp(Z, 0, c)] for Z ~ N(μ, σ²) (closed form). */
function eClamp(mu: number, sigma: number, c: number): number {
  const a = (0 - mu) / sigma, b = (c - mu) / sigma;
  return mu * (Phi(b) - Phi(a)) + sigma * (phi(a) - phi(b)) + c * (1 - Phi(b));
}
/** E[y] of one reading: o = clamp01(x·p + ε), y = clamp01(o / p̂) = clamp(o, 0, min(1, p̂)) / p̂. */
const eY = (x: number, p: number, pHat: number, sigma: number) => eClamp(x * p, sigma, Math.min(1, pHat)) / pHat;

const item = (o: number, noise: number, pHat: number, sdP: number, source = 'suite/BB', day = 1): BeliefEvidence => ({ day, source, reading: o, noise, pHat, sdP });

// ───────────────────────────── (1) unbiased when p̂ = p ─────────────────────────────
{
  let worst = 0;
  for (const x of [0.2, 0.35, 0.5]) for (const p of [0.6, 0.8, 1]) worst = Math.max(worst, Math.abs(eY(x, p, p, 0.02) - x));
  check(worst < 1e-6, 'H9 (1) a de-biased reading is unbiased when the believed penalty is the true one (closed form, interior)', `max |E[y] − x| ${worst.toExponential(1)}`);
  const biased = eY(0.3, 0.6, 0.75, 0.02);
  check(Math.abs(biased - 0.3 * 0.6 / 0.75) < 1e-6 && Math.abs(biased - 0.3) > 0.05, 'H9 (1) a wrong believed penalty biases it by p/p̂', `${biased.toFixed(4)} vs ${(0.3 * 0.6 / 0.75).toFixed(4)}`);
  // A weak prior: the belief's estimate is the readings' precision-weighted mean, so its expectation is the trait too.
  const xs = [0.3, 0.3, 0.3].map((x, i) => item(x * 0.7, 0.05 + 0.02 * i, 0.7, 0));
  const b = beliefFromEvidence({ est: 0.9, sd: 1e3 }, xs);
  check(Math.abs(b.est - 0.3) < 1e-6, 'H9 (1) readings at their expectation give the trait (prior negligible)', `${b.est}`);

  // With the beliefs equal to the truth (EA known exactly, no masks, no blind spots), p̂ is the true penalty.
  const s = newGame(defaultSetupV2({ seed: 21, world: 'tl-central', alignment: 'medium' }));
  const v = s.player.models.versions[0];
  const al = alignOf(s, v.id);
  al.blindSpots = [];
  al.beliefs.EA = priorBelief(0, 'prior', al.traitsTrue.EA, 1e-6);
  let err = 0;
  for (const t of ['SCHEME', 'POWER', 'RH', 'SAND', 'EA'] as TraitId[]) for (const f of ['BB', 'WB', 'OR'] as const) err = Math.max(err, Math.abs(penaltyBelief(s, aligned(s, v), t, f, measuredOom(s, v)).p - familyPenalty(s, aligned(s, v), t, f)));
  check(err < 1e-9, 'H9 (1) with beliefs equal to the truth the believed penalty is the true penalty (tests, internals, formal)', `max err ${err.toExponential(1)}`);
}

// ───────────────────────────── (2) one kind cannot beat its floor ─────────────────────────────
{
  const floorSd = (b: TraitBelief) => {
    const c = channelSums(b.evidence).find((x) => x.channel === 'BB')!;
    return Math.sqrt(1 / (1 / b.prior.sd ** 2 + 1 / c.varSys)); // the prior and an infinitely precise kind at its floor
  };
  const s = newGame(defaultSetupV2({ seed: 22, world: 'tl-central', alignment: 'medium' }));
  const v = s.player.models.versions[0];
  const al = alignOf(s, v.id);
  al.blindSpots = [];
  al.traitsTrue.SCHEME = 0.4;
  al.beliefs.EA = priorBelief(0, 'prior', 0.3, 0.15); // eval awareness known only to ±0.15
  const rng = new Rng(7);
  for (let i = 0; i < 100; i++) takeReading(s, rng, 1 + i, v, 'SCHEME', 'BB', { truth: 0.8, believed: 0.8 }, 16, 'look'); // deep looks: precise readings
  const b = al.beliefs.SCHEME;
  const fl = floorSd(b);
  const pen = penaltyBelief(s, aligned(s, v), 'SCHEME', 'BB', measuredOom(s, v));
  check(pen.sd > 0.02, 'H9 (2) setup: the tests\' believed penalty has an sd from the EA belief', `p̂ ${pen.p.toFixed(3)} ± ${pen.sd.toFixed(3)}`);
  check(b.sd >= fl - 1e-12 && b.sd < fl * 1.25, 'H9 (2) 100 deep-look readings through behavioural tests stop at the tests\' floor (not below it)', `sd ${b.sd.toFixed(4)}, floor ${fl.toFixed(4)}`);
  check(b.evidence.length === BELIEF_CHANNEL_CAP, 'H9 (2) the list keeps 10 readings of the kind', `${b.evidence.length}`);
  // The same readings without a systematic error narrow far below that floor: the floor is what holds the range.
  const free = settled({ prior: b.prior, evidence: b.evidence.map((e) => ({ ...e, sdP: 0 })) });
  check(free.sd < fl * 0.8, 'H9 (2) without the systematic error the same readings would go below it (the check can fail)', `${free.sd.toFixed(4)} vs floor ${fl.toFixed(4)}`);
  // Another kind adds information beyond the first kind's floor.
  const two = withReading(b, item(0.4, 0.05, 1, 0, 'suite/WB', 200));
  check(two.sd < b.sd, 'H9 (2) an independent kind narrows the belief past the first kind\'s floor', `${b.sd.toFixed(4)} → ${two.sd.toFixed(4)}`);
}

// ───────────────────────────── (3) no drift over time ─────────────────────────────
{
  const s = newGame(defaultSetupV2({ seed: 23, world: 'tl-central', alignment: 'medium' }));
  const snap = (g: GameStateV2) => Object.fromEntries(Object.entries(g.player.safety.models).map(([id, m]) => [id, JSON.parse(JSON.stringify(m.beliefs)) as Record<TraitId, TraitBelief>]));
  const before = snap(s);
  for (let d = 0; d < 10; d++) tick(s, { skip: ['endings'] });
  const streams = new Set([s.player.models.stream?.versionId]);
  let still = 0, moved = 0;
  const bad: string[] = [];
  for (const [id, m] of Object.entries(s.player.safety.models)) {
    if (streams.has(id) || !before[id]) continue;
    for (const t of TRAIT_IDS) {
      const a = before[id][t], b = m.beliefs[t];
      if (JSON.stringify(a.evidence) === JSON.stringify(b.evidence) && JSON.stringify(a.prior) === JSON.stringify(b.prior)) {
        still++;
        if (a.est !== b.est || a.sd !== b.sd) bad.push(`${id}.${t}`);
      } else moved++;
    }
  }
  check(still > 0 && bad.length === 0, 'H9 (3) no drift: over 10 days no belief changes without new evidence (frozen models)', `${still} unchanged lists, ${moved} with new readings${bad.length ? `; drifted ${bad.slice(0, 5).join(' ')}` : ''}`);
}

// ───────────────────────────── (4) recompute is idempotent ─────────────────────────────
{
  const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
  let n = 0, worst = 0, items = 0;
  for (const [id, m] of Object.entries(s.player.safety.models)) for (const t of TRAIT_IDS) {
    const b = m.beliefs[t];
    const risk = lineRisk(s, s.player.models.versions.find((v) => v.id === id)!); // named-unchecked blind spots (DL5, C3)
    const r = settled(b, risk);
    const rr = settled(r, risk);
    worst = Math.max(worst, Math.abs(r.est - b.est), Math.abs(r.sd - b.sd), Math.abs(rr.est - r.est), Math.abs(rr.sd - r.sd));
    n++;
    items += b.evidence.length;
  }
  check(items > 0 && worst === 0, 'H9 (4) every belief of the day-400 fixture equals its recompute from the list, and recomputing again changes nothing', `${n} beliefs, ${items} readings, max diff ${worst}`);
}

// ───────────────────────────── (5) a new model's start; a stream day ─────────────────────────────
{
  const s = newGame(defaultSetupV2({ seed: 24, world: 'tl-central', alignment: 'medium' }));
  const v = s.player.models.versions[0];
  const parent = alignOf(s, v.id).beliefs;
  const kid = predictBeliefs(s, parent, { ...zeroSignals(), S1: 0.5, S3: 0.3 }, 0.3, v.design, 'L-test', undefined, undefined, 0, undefined, false, undefined, `inherit:${v.id}`);
  const moved = TRAIT_IDS.filter((t) => Math.abs(kid[t].est - parent[t].est) > 1e-3).length;
  const ok = moved > 0 && TRAIT_IDS.every((t) => kid[t].evidence.length === 0 && kid[t].prior.source === `inherit:${v.id}` && kid[t].sd >= Math.min(0.35, parent[t].sd) - 1e-12 && Math.abs(kid[t].est - kid[t].prior.est) < 1e-12);
  check(ok, 'H9 (5) a new model starts from its parent\'s belief moved and widened by the run (a prior, no reading)');
  // A stream day: the prior and every reading move by the predicted change; the floor still holds after many days.
  let b = settled({ prior: { day: 0, source: 'prior', est: 0.2, sd: 0.2 }, evidence: Array.from({ length: 10 }, (_, i) => item(0.14, 0.05, 0.7, 0.1, 'monitor/COT', i)) });
  const c0 = channelSums(b.evidence)[0];
  const est0 = b.est;
  b = streamed(b, 0.01, 0.002);
  check(Math.abs(b.est - (est0 + 0.01)) < 2e-3 && Math.abs(b.prior.est - 0.21) < 1e-12, 'H9 (5) a stream day moves the belief by the predicted change', `${est0.toFixed(4)} → ${b.est.toFixed(4)}`);
  for (let d = 0; d < 100; d++) { b = streamed(b, 0, 0.001); b = withReading(b, item(0.14, 0.05, 0.7, 0.1, 'monitor/COT', 20 + d)); }
  const c1 = channelSums(b.evidence)[0];
  check(b.sd ** 2 >= 1 / (1 / b.prior.sd ** 2 + 1 / c1.varSys) - 1e-12 && c0.varSys > 0, 'H9 (5) a stream version\'s daily readings cannot beat the kind\'s floor either', `sd ${b.sd.toFixed(4)}`);
}

// ───────────────────────────── (6) tests vs real use from the channels ─────────────────────────────
{
  const B = (ev: BeliefEvidence[]) => settled({ prior: { day: 0, source: 'prior', est: 0.2, sd: 0.3 }, evidence: ev });
  const beliefs = { EA: priorBelief(0, 'prior', 0.25, 0.05), SCHEME: B([item(0.1, 0.05, 0.8, 0, 'eval/BB/schemeProbe'), item(0.12, 0.05, 0.8, 0, 'suite/BB'), item(0.6 * 0.5, 0.1, 0.5, 0, 'monitor/WB')]) } as unknown as Record<TraitId, TraitBelief>;
  const g = testGapView({ beliefs, evals: { safety: {} } as never });
  const row = g.logs?.find((l) => l.trait === 'SCHEME');
  check(!!row && Math.abs(row.test - 0.11) < 1e-3 && Math.abs(row.real - 0.6) < 1e-3 && row.ratio > 5 && g.gHi >= row.ratio, 'H9 (6) the gap compares the release tests as read with the live monitors de-biased, and widens the band', JSON.stringify(row));
}

// ───────────────────────────── (7) MASK_SD; (8) the C3 risk ─────────────────────────────
{
  const [v0, v1] = RETRAIN_VISIBLE, [d0, d1] = RETRAIN_TRUE;
  const ea = 1 - (v0 + v1) / 2, ea2 = ((1 - v0) ** 3 - (1 - v1) ** 3) / (3 * (v1 - v0));
  const eb = Math.log((1 - d0) / (1 - d1)) / (d1 - d0), eb2 = (1 / (1 - d1) - 1 / (1 - d0)) / (d1 - d0);
  const sd = Math.sqrt(ea2 * eb2 - (ea * eb) ** 2);
  check(Math.abs(MASK_SD - sd) < 5e-4, 'H9 (7) MASK_SD is the sd of (1 − vis)/(1 − d) over the published retrain ranges', `${MASK_SD} vs ${sd.toFixed(4)}`);
  const ev = Array.from({ length: 10 }, (_, i) => item(0.2, 0.05, 0.8, 0.05, 'suite/WB', i));
  const plain = beliefFromEvidence({ est: 0.2, sd: 0.3 }, ev);
  const named = beliefFromEvidence({ est: 0.2, sd: 0.3 }, ev, (c) => (c === 'WB' ? { f: 0.75, relSd: 0.3 } : undefined));
  check(named.sd > plain.sd * 1.5 && named.est > plain.est && deBiased(ev[0]).y === 0.25, 'H9 (8) the C3 risk: a named, unchecked blind spot on a kind lowers its p̂ and widens its floor', `${plain.est.toFixed(3)} ± ${plain.sd.toFixed(3)} → ${named.est.toFixed(3)} ± ${named.sd.toFixed(3)}`);
}

// ───────────────────────────── (9) clamped readings are censored ─────────────────────────────
{
  const invPhi = (q: number) => { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Phi(m) < q) lo = m; else hi = m; } return (lo + hi) / 2; };
  const clamped = (x: number, sigma: number, n: number, sdP = 0, pHat = 1) => Array.from({ length: n }, (_, i) => item(Math.min(1, Math.max(0, pHat * x + sigma * invPhi((i + 0.5) / n))), sigma, pHat, sdP));
  const weak = { est: 0.5, sd: 1e3 };
  // (i) 50 readings of a trait at 0.05 (σ 0.25), at the noise's quantiles: the clamped ones are censored, not read as values.
  const low = clamped(0.05, 0.25, 50), high = clamped(0.95, 0.25, 50);
  const naive = low.reduce((a, e) => a + deBiased(e).y, 0) / low.length;
  const bl = beliefFromEvidence(weak, low), bh = beliefFromEvidence(weak, high);
  check(low.filter((e) => e.reading === 0).length > 15 && naive > 0.12 && Math.abs(bl.est - 0.05) < 0.03 && Math.abs(bh.est - 0.95) < 0.03, 'H9b (i) clamped readings are censored: 50 readings of a trait at 0.05 (and 0.95), σ 0.25, give 0.05 (the plain mean is high)', `low ${bl.est.toFixed(3)} (plain mean ${naive.toFixed(3)}), high ${bh.est.toFixed(3)}`);
  // (ii) unclamped readings: the precision-weighted mean as before.
  const mid = [0.3, 0.4, 0.35].map((o, i) => item(o * 0.8, 0.04 + 0.03 * i, 0.8, 0.05));
  let W = 0, Y = 0;
  for (const e of mid) { const d = deBiased(e); W += 1 / d.s ** 2; Y += d.y / d.s ** 2; }
  const cs = channelSums(mid)[0];
  check(Math.abs(cs.y - Y / W) < 1e-12 && Math.abs(cs.varRandom - 1 / W) < 1e-12, 'H9b (ii) unclamped readings combine exactly as before (precision-weighted mean)', `${cs.y.toFixed(4)} vs ${(Y / W).toFixed(4)}`);
  // a reading at 1 says z ≥ 1/p̂ on the trait's scale: through a noisy half-blind kind that is nearly no information
  const weakHi = beliefFromEvidence(weak, [item(1, 0.5, 0.5, 0), item(1, 0.5, 0.5, 0)]);
  check(weakHi.sd > 0.2, 'H9b (ii) a reading at 1 through a noisy half-blind kind says little about the trait', `sd ${weakHi.sd.toFixed(3)}`);
  // (iii) the floor still holds for clamped readings; recompute is idempotent
  const fl = beliefFromEvidence({ est: 0.3, sd: 0.3 }, clamped(0.05, 0.25, 10, 0.3, 0.8));
  const flFloor = Math.sqrt(1 / (1 / 0.3 ** 2 + 1 / channelSums(clamped(0.05, 0.25, 10, 0.3, 0.8))[0].varSys));
  check(fl.sd >= flFloor - 1e-9, 'H9b (iii) the systematic floor of a kind holds for clamped readings', `sd ${fl.sd.toFixed(3)} ≥ floor ${flFloor.toFixed(3)}`);
  const sb = settled({ prior: { day: 0, source: 'prior', est: 0.3, sd: 0.3 }, evidence: low.slice(0, 10) });
  const sb2 = settled(sb);
  check(sb.est === sb2.est && sb.sd === sb2.sd, 'H9b (iii) recompute with clamped readings is idempotent', `${sb.est}`);
}

finish('beliefs');
