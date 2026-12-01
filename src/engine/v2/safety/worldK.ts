// DL6 (design/safety/SPEC-DIALS.md §3.3): the lab's belief about the world's link factor k. State `player.safety.worldK`
// = { mu, var, n } on ln k. Prior: the alignment level's known distribution (world/hidden.ts linkKPrior; the player knows their level, not k).
// Update once per new version, when its release evaluation's readings land: for each difficulty trait the evaluation read
// that no method of the run targeted (so a method's strength at scale and k are not confused), a Kalman step on
// (reading − the run's prediction at k̂). A reading is a measured rate clamped to [0, 1] (detection.ts read): a trait near 0
// reads 0 about half the time, so clamped readings average above the truth. The step therefore takes each stored reading as a
// value of the believed model z = p̂·x + ε censored at 0 and 1 (a Tobit step), and the posterior is cut to the possible range of
// k (data/v2/edges.ts DIFFICULTY_RANGE: the player knows the level's range, not the draw). The believed run view uses k̂ and the
// plan's prediction widens by its sd (safety/traits.ts). Reads only visible state: the run's prediction (the version's
// `kProbe`) and its stored readings.
import type { BeliefEvidence, GameStateV2, ModelAlign, TraitId, WorldKBelief } from '../types';
import { Phi } from '../production/ces';
import { DIFFICULTY_RANGE, DIFFICULTY_SCALE } from '../../../data/v2/edges';
import { P_HAT_MIN } from './beliefs';

/** σ_s: the per-link draws' spread at one trait, added to every reading's variance [D] (SPEC-DIALS §3.3). */
export const K_LINK_SD = 0.05;
/** Half-width of the finite difference in ln k that gives a prediction's slope [D]. */
export const K_SLOPE_STEP = 0.05;
/** A prediction that moves less than this per unit of ln k tells nothing about k (no growth link that run). */
export const K_SLOPE_MIN = 0.001;

/** The possible range of ln k (the draw's clamp): the support the lab's belief is cut to. */
export const K_LN_SUPPORT: readonly [number, number] = [Math.log(DIFFICULTY_SCALE * DIFFICULTY_RANGE[0]), Math.log(DIFFICULTY_SCALE * DIFFICULTY_RANGE[1])];

/** One stored evaluation reading as the believed model sees it: o = clamp01(p̂·x + ε), ε ~ N(0, sd²); `sdP` = the sd of p̂. */
export interface KReading { o: number; p: number; sd: number; sdP: number }

const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
/** φ(t)/Φ(t) (the lower-tail inverse Mills ratio); the continued fraction of the Mills ratio beyond −3, where Φ's series is too coarse. */
function lowerLambda(t: number): number {
  if (t > -3) return phi(t) / Phi(t);
  const u = -t;
  let f = u;
  for (let n = 8; n >= 1; n--) f = u + n / f;
  return f;
}

/** Mean and variance of z ~ N(m, S) given z ≤ 0 (`side` 'lo': the reading clamped at 0) or z ≥ 1 ('hi': clamped at 1). */
function censoredMoments(side: 'lo' | 'hi', m: number, S: number): { mean: number; v: number } {
  const sd = Math.sqrt(S);
  if (side === 'lo') {
    const b = (0 - m) / sd, l = lowerLambda(b);
    return { mean: m - sd * l, v: S * Math.max(0, 1 - b * l - l * l) };
  }
  const a = (1 - m) / sd, l = lowerLambda(-a);
  return { mean: m + sd * l, v: S * Math.max(0, 1 + a * l - l * l) };
}

/** The belief N(mu, v) on ln k cut to the support [lo, hi] (truncated-normal moments). */
export function cutToSupport(wk: WorldKBelief, [lo, hi]: readonly [number, number] = K_LN_SUPPORT): WorldKBelief {
  const { mu, var: v } = wk;
  const sd = Math.sqrt(v);
  const a = (lo - mu) / sd, b = (hi - mu) / sd;
  const Z = Phi(b) - Phi(a);
  if (Z > 1e-5) {
    const q = (phi(a) - phi(b)) / Z;
    return { ...wk, mu: mu + sd * q, var: v * Math.max(1e-9, 1 + (a * phi(a) - b * phi(b)) / Z - q * q) };
  }
  // The belief lies wholly outside the support: an exponential tail from the nearest bound (rate |distance| / sd²).
  const edge = mu < lo ? lo : hi, gap = Math.abs(edge - mu) / v;
  return { ...wk, mu: edge + (mu < lo ? 1 : -1) / gap, var: 1 / (gap * gap) };
}

/** What the lab believes about ln k: the stored Gaussian (what the readings alone say, which the updates chain) cut to the
 *  possible range of k, so it never reads outside it. The believed run view, the plan's band and the probe use this. */
export const worldKBelief = (s: GameStateV2): WorldKBelief => cutToSupport(s.player.safety.worldK);

/** The 90% range of k the training plan shows (within the possible range). */
export function worldKRange(s: GameStateV2): { lo: number; hi: number; n: number } {
  const { mu, var: v, n } = worldKBelief(s);
  const sd = Math.sqrt(v);
  return { lo: Math.exp(Math.max(K_LN_SUPPORT[0], mu - 1.64 * sd)), hi: Math.exp(Math.min(K_LN_SUPPORT[1], mu + 1.64 * sd)), n };
}

/** The Kalman steps (one per trait with readings, in trait order) on the state: returns the new belief. `by` is the run's
 *  probe (prediction at ln k = `mu0`, slope, the parent belief's sd); `read` the trait's stored evaluation readings. A trait's
 *  readings share one error of the prediction (the parent belief's and the link draws'), so within a trait the state is
 *  (ln k, that error): a reading o of p̂·x + ε with x = p + d·(ln k − mu0) + error; a clamped reading (0 or 1) updates by the
 *  censored moments of z. */
export function kalmanK(wk: WorldKBelief, mu0: number, by: NonNullable<ModelAlign['kProbe']>['by'], read: Partial<Record<TraitId, readonly KReading[]>>): WorldKBelief {
  let { mu, var: v } = wk;
  let used = 0;
  for (const t of Object.keys(by) as TraitId[]) {
    const g = by[t], items = read[t];
    if (!g || !items?.length) continue;
    // state (ln k, e): means (mu, 0); covariance [[v, 0], [0, τ²]] with τ² the prediction's own error
    let m = [mu, 0], P = [[v, 0], [0, g.s * g.s + K_LINK_SD * K_LINK_SD]];
    for (const it of items) {
      const x = g.p + g.d * (m[0] - mu0) + m[1]; // the predicted trait value at the current state
      const h = [it.p * g.d, it.p]; // dz/d(ln k), dz/de
      const Ph = [P[0][0] * h[0] + P[0][1] * h[1], P[1][0] * h[0] + P[1][1] * h[1]];
      const S = h[0] * Ph[0] + h[1] * Ph[1] + it.sd * it.sd + (it.sdP * x) * (it.sdP * x);
      const z = it.p * x;
      const cens = it.o <= 0 ? censoredMoments('lo', z, S) : it.o >= 1 ? censoredMoments('hi', z, S) : { mean: it.o, v: 0 };
      const gain = (cens.mean - z) / S, shrink = (1 - cens.v / S) / S;
      m = [m[0] + Ph[0] * gain, m[1] + Ph[1] * gain];
      P = [[P[0][0] - Ph[0] * Ph[0] * shrink, P[0][1] - Ph[0] * Ph[1] * shrink], [P[1][0] - Ph[1] * Ph[0] * shrink, P[1][1] - Ph[1] * Ph[1] * shrink]];
    }
    mu = m[0]; v = P[0][0];
    used++;
  }
  return { mu, var: v, n: wk.n + (used ? 1 : 0) };
}

/** The evaluation's stored readings of a trait (suite and outside evaluator), as the believed model reads them. Readings of
 *  a mean of several traits or with a drift (pooled kinds) are not the evaluation's and are left out. */
function evalReadings(evidence: readonly BeliefEvidence[], day: number): KReading[] {
  return evidence
    .filter((e) => e.day === day && (e.source.startsWith('suite/') || e.source.startsWith('external/')) && !e.of && !e.drift)
    .map((e) => ({ o: e.reading, p: Math.max(P_HAT_MIN, e.pHat), sd: e.noise, sdP: e.sdP }));
}

/** A version's release evaluation has read it: learn k from its readings against the run's prediction (once: the probe is
 *  consumed). Called by safety's release readings after they are stored. */
export function learnWorldK(s: GameStateV2, versionId: string, day: number): void {
  const al = s.player.safety.models[versionId];
  const probe = al.kProbe;
  if (!probe) return;
  delete al.kProbe;
  const read: Partial<Record<TraitId, KReading[]>> = {};
  for (const t of Object.keys(probe.by) as TraitId[]) read[t] = evalReadings(al.beliefs[t]?.evidence ?? [], day);
  s.player.safety.worldK = kalmanK(s.player.safety.worldK, probe.mu, probe.by, read);
}
