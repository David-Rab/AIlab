// The belief rule (SPEC-HARM §2.9, CHOICES B4). A trait belief is RECOMPUTED from its prior and its evidence list, never
// nudged:
//   y_i = clamp01(o_i / p̂_i)   (+ a stream version's predicted change since the reading)   de-biased reading
//   s_i = σ_i / p̂_i                                                                          its random noise
//   per kind c:  ŷ_c = Σ y_i/s_i² ÷ Σ 1/s_i²,   var_c = 1/Σ 1/s_i²  +  (ŷ_c · sd_p,c / p̂_c)²
//   a reading clamped at 0 or 1 is censored ("≤ 0" / "≥ 1", safety/censored.ts), not a value: a kind holding one takes ŷ_c and
//   its random variance from the peak and curvature of the readings' censored likelihood
//   belief:      1/sd² = 1/sd0² + Σ_c 1/var_c,   est = sd² · (est0/sd0² + Σ_c ŷ_c/var_c)
// The second term of var_c is the kind's systematic floor: readings through one kind share its believed penalty's error
// (eval awareness, legibility, the lab's own masks), so many readings through one kind cannot make the belief more certain
// than that error allows (B4). Where the believed penalty is right the readings are unbiased. No time drift: a frozen
// model's belief changes only when evidence arrives. Pure functions on player-visible numbers only.
import type { BeliefEvidence, BeliefPrior, ToolFamily, TraitBelief } from '../types';
import { clamp01 } from './common';
import { type TobitItem, tobitFit } from './censored';

/** The widest belief sd (a belief with no evidence); clarity = 1 − sd / SD_MAX. */
export const SD_MAX = 0.35;

/** RF-S1 (decision 4, "not knowing counts as risk"): the upper end of a belief's 90% range, est + 1.64·sd (clamped); no
 *  belief at all reads as 0 with the widest sd. The Safety framework's belief rule and the trusted rule read this. */
export function beliefHi(b: Pick<TraitBelief, 'est' | 'sd'> | undefined): number {
  return clamp01((b?.est ?? 0) + 1.64 * (b?.sd ?? SD_MAX));
}

/** The lower end of a belief's 90% range, est − 1.64·sd (clamped): evidence on a trait is "above the line" when this is. */
export function beliefLo(b: Pick<TraitBelief, 'est' | 'sd'> | undefined): number {
  return clamp01((b?.est ?? 0) - 1.64 * (b?.sd ?? SD_MAX));
}

/** SPEC-HARM §2.9: each kind keeps 10 readings (bounded state); beyond that the least precise goes (the oldest of equals),
 *  so weekly low-coverage monitor readings do not push out a release evaluation. */
export const BELIEF_CHANNEL_CAP = 10;
/** A believed penalty below this leaves nothing to de-bias (the kind cannot see the trait on this model, e.g. reasoning
 *  readers on latent reasoning): such a reading is not stored. */
export const P_HAT_MIN = 0.05;

/** The kind a reading went through (its channel): the instrument family ('BB' behavioural tests, 'COT' reasoning
 *  reading, 'WB' internals, 'OR' formal), whatever the occasion, since a live monitor reading reasoning shares the
 *  reasoning reader's penalty and its error. */
export type BeliefChannel = ToolFamily;
export function channelOf(e: Pick<BeliefEvidence, 'source'>): BeliefChannel {
  return e.source.split('/')[1] as ToolFamily;
}

/** One reading de-biased: y (on the trait's scale), s (its random noise), rel = sd_p / p̂ (its kind's relative systematic
 *  error at reading time). A reading of the mean of n traits (`of`) is n·o/p̂ less the believed sum of the others, whose
 *  sd adds to its noise. */
export function deBiased(e: BeliefEvidence): { y: number; s: number; rel: number } {
  const p = Math.max(P_HAT_MIN, e.pHat);
  const [n, rest, restSd] = e.of ?? [1, 0, 0];
  const [d, w] = e.drift ?? [0, 0];
  return { y: clamp01(clamp01(n * e.reading / p - rest) + d), s: Math.max(1e-3, Math.hypot(n * e.noise / p, restSd, w)), rel: e.sdP / p };
}

/**
 * SPEC-DIALS C3, §2.2: a named blind spot of kind c not found on the model's line enters the belief view as p̂ × f with an
 * extra relative systematic sd `relSd` (f = 1 − q(1 − f_B), relSd = (1 − f_B)·√(q(1 − q)) ÷ f; blindSpots.ts lineRisk).
 * Unnamed blind spots never enter beliefs.
 */
export type ChannelRisk = (c: BeliefChannel) => { f: number; relSd: number } | undefined;

/** One kind's combined reading: ŷ, its random variance 1/Σ 1/s², its systematic variance (ŷ·rel)², the readings. */
export interface ChannelSum { channel: BeliefChannel; y: number; varRandom: number; varSys: number; n: number }

/** A reading at exactly 0 or 1 is clamped (detection.ts read): it says "z ≤ 0" / "z ≥ 1", and on the trait's scale
 *  z = trait + noise (sd s) lies below / above a bound. Undefined for a reading inside (0, 1). */
function tobitOf(e: BeliefEvidence): TobitItem | undefined {
  if (e.reading > 0 && e.reading < 1) return undefined;
  const p = Math.max(P_HAT_MIN, e.pHat), s = deBiased(e).s;
  const [n, rest] = e.of ?? [1, 0], d = e.drift?.[0] ?? 0;
  return e.reading <= 0 ? { kind: 'lo', bound: d - rest, s } : { kind: 'hi', bound: d + n / p - rest, s };
}

/** One kind's readings combined: the precision-weighted mean of the unclamped ones, or, when any is clamped, the peak and
 *  curvature of the readings' likelihood with the clamped ones censored (safety/censored.ts). */
function combined(group: readonly BeliefEvidence[]): { y: number; varRandom: number } {
  const cens = group.map(tobitOf);
  if (cens.every((c) => !c)) {
    let W = 0, Y = 0;
    for (const e of group) { const { y, s } = deBiased(e); W += 1 / (s * s); Y += y / (s * s); }
    return { y: Y / W, varRandom: 1 / W };
  }
  const items = group.map((e, i): TobitItem => cens[i] ?? { kind: 'at', y: deBiased(e).y, s: deBiased(e).s });
  const fit = tobitFit(items);
  return { y: fit.y, varRandom: Math.max(1e-6, fit.v) };
}

/** The evidence combined per kind (only items passing `keep`), in first-seen order. */
export function channelSums(evidence: readonly BeliefEvidence[], risk?: ChannelRisk, keep?: (e: BeliefEvidence) => boolean): ChannelSum[] {
  const by = new Map<BeliefChannel, { items: BeliefEvidence[]; W: number; R: number }>();
  for (const e of evidence) {
    if (keep && !keep(e)) continue;
    const c = channelOf(e);
    const { s, rel } = deBiased(e);
    const g = by.get(c) ?? { items: [], W: 0, R: 0 };
    g.items.push(e); g.W += 1 / (s * s); g.R += rel / (s * s);
    by.set(c, g);
  }
  const out: ChannelSum[] = [];
  for (const [channel, g] of by) {
    const r = risk?.(channel);
    const f = r?.f ?? 1;
    const k = combined(g.items);
    const y = clamp01(k.y / f);
    const rel = Math.hypot(g.R / g.W, r?.relSd ?? 0); // the kind's relative error: its readings' precision-weighted mean
    out.push({ channel, y, varRandom: k.varRandom / (f * f), varSys: (y * rel) ** 2, n: g.items.length });
  }
  return out;
}

/** The belief from a prior and its evidence (the rule above). Same list, same result: idempotent. */
export function beliefFromEvidence(prior: Pick<BeliefPrior, 'est' | 'sd'>, evidence: readonly BeliefEvidence[], risk?: ChannelRisk): { est: number; sd: number } {
  let P = 1 / (prior.sd * prior.sd);
  let M = prior.est * P;
  for (const c of channelSums(evidence, risk)) {
    const v = c.varRandom + c.varSys;
    P += 1 / v;
    M += c.y / v;
  }
  return { est: clamp01(M / P), sd: Math.sqrt(1 / P) };
}

/** `b` with est, sd and clarity recomputed from its prior and evidence. */
export function settled(b: Omit<TraitBelief, 'est' | 'sd' | 'clarity'>, risk?: ChannelRisk): TraitBelief {
  const { est, sd } = beliefFromEvidence(b.prior, b.evidence, risk);
  return { ...b, est, sd, clarity: Math.max(0, 1 - sd / SD_MAX) };
}

/** A belief with no reading yet: its prior. */
export function priorBelief(day: number, source: string, est: number, sd: number): TraitBelief {
  const prior: BeliefPrior = { day, source, est: clamp01(est), sd: Math.min(SD_MAX, sd) };
  return settled({ prior, evidence: [] });
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** `b` with reading `e` added (numbers to 3 decimals; beyond BELIEF_CHANNEL_CAP the least precise reading of its kind
 *  dropped) and recomputed. */
export function withReading(b: TraitBelief, e: BeliefEvidence, risk?: ChannelRisk): TraitBelief {
  const item: BeliefEvidence = { day: e.day, source: e.source, reading: r3(e.reading), noise: r3(e.noise), pHat: r3(e.pHat), sdP: r3(e.sdP), ...(e.of ? { of: [e.of[0], r3(e.of[1]), r3(e.of[2])] as [number, number, number] } : {}), ...(e.r0 !== undefined ? { r0: r3(e.r0) } : {}) };
  const c = channelOf(item);
  const evidence = [...b.evidence, item];
  if (evidence.filter((x) => channelOf(x) === c).length > BELIEF_CHANNEL_CAP) {
    let drop = -1;
    evidence.forEach((x, i) => { if (channelOf(x) === c && (drop < 0 || deBiased(x).s > deBiased(evidence[drop]).s)) drop = i; });
    evidence.splice(drop, 1);
  }
  return settled({ prior: b.prior, evidence }, risk);
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** A stream version's day of training on the belief: the predicted change `delta` with sd `w` moves the prior and every
 *  reading (each is about an earlier checkpoint now), then the belief is recomputed. */
export function streamed(b: TraitBelief, delta: number, w: number, risk?: ChannelRisk): TraitBelief {
  const prior: BeliefPrior = { ...b.prior, est: clamp01(b.prior.est + delta), sd: Math.min(SD_MAX, Math.hypot(b.prior.sd, w)) };
  const evidence = b.evidence.map((e) => ({ ...e, drift: [r6((e.drift?.[0] ?? 0) + delta), r6(Math.hypot(e.drift?.[1] ?? 0, w))] as [number, number] }));
  return settled({ prior, evidence }, risk);
}

/** Each source's share of the belief's precision (the readout's "counts for"): the prior's, and each reading's (its
 *  kind's share split by its own precision within the kind). Sums to 1. */
export function evidenceWeights(b: Pick<TraitBelief, 'prior' | 'evidence'>): { prior: number; items: number[] } {
  const kind = new Map<BeliefChannel, { prec: number; W: number }>();
  for (const c of channelSums(b.evidence)) kind.set(c.channel, { prec: 1 / (c.varRandom + c.varSys), W: 0 });
  const w = b.evidence.map((e) => 1 / deBiased(e).s ** 2);
  b.evidence.forEach((e, i) => { const k = kind.get(channelOf(e)); if (k) k.W += w[i]; });
  const p0 = 1 / b.prior.sd ** 2;
  const total = p0 + [...kind.values()].reduce((a, k) => a + k.prec, 0);
  return {
    prior: p0 / total,
    items: b.evidence.map((e, i) => { const k = kind.get(channelOf(e)); return k ? (k.prec * w[i]) / k.W / total : 0; }),
  };
}
