// Censored (Tobit) maths shared by the belief rule (safety/beliefs.ts) and the world-difficulty estimate (safety/worldK.ts).
// A reading is a measured rate clamped to [0, 1] (detection.ts read): z = mean + noise, shown as 0 when z ≤ 0 and as 1 when
// z ≥ 1. A clamped reading says only "z ≤ 0" / "z ≥ 1", not a value. Pure functions.
import { Phi } from '../production/ces';

export const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** φ(t)/Φ(t) (the lower-tail inverse Mills ratio); the continued fraction of the Mills ratio beyond −3, where Φ's series is too coarse. */
export function lowerLambda(t: number): number {
  if (t > -3) return phi(t) / Phi(t);
  const u = -t;
  let f = u;
  for (let n = 8; n >= 1; n--) f = u + n / f;
  return f;
}

/** Mean and variance of z ~ N(m, S) given z ≤ 0 (`side` 'lo': the reading clamped at 0) or z ≥ 1 ('hi': clamped at 1). */
export function censoredMoments(side: 'lo' | 'hi', m: number, S: number): { mean: number; v: number } {
  const sd = Math.sqrt(S);
  if (side === 'lo') {
    const b = (0 - m) / sd, l = lowerLambda(b);
    return { mean: m - sd * l, v: S * Math.max(0, 1 - b * l - l * l) };
  }
  const a = (1 - m) / sd, l = lowerLambda(-a);
  return { mean: m + sd * l, v: S * Math.max(0, 1 + a * l - l * l) };
}

/** One reading of x with noise sd `s` as the likelihood sees it: `at` the value read (uncensored), or censored at a bound
 *  (`lo`: z ≤ bound, `hi`: z ≥ bound), where z = x + noise. */
export type TobitItem = { s: number } & ({ kind: 'at'; y: number } | { kind: 'lo' | 'hi'; bound: number });

/** d ln L / dx and d² ln L / dx² of one reading at x. */
function slope(it: TobitItem, x: number): [number, number] {
  if (it.kind === 'at') return [(it.y - x) / (it.s * it.s), -1 / (it.s * it.s)];
  const t = (it.kind === 'lo' ? it.bound - x : x - it.bound) / it.s, l = lowerLambda(t);
  return [(it.kind === 'lo' ? -l : l) / it.s, -(l * (t + l)) / (it.s * it.s)];
}

/** The range the likelihood's peak is searched in: a likelihood with no peak (every reading clamped on one side) has none. */
const MODE_RANGE: readonly [number, number] = [-0.5, 1.5];

/** The readings' likelihood of x as a Gaussian: its peak (Newton on the concave log-likelihood) and the variance
 *  −1 / (d² ln L / dx²) there. Unclamped readings alone give the precision-weighted mean and 1 / Σ 1/s² exactly. */
export function tobitFit(items: readonly TobitItem[]): { y: number; v: number } {
  let x = 0.5;
  for (let i = 0; i < 60; i++) {
    let g = 0, h = 0;
    for (const it of items) { const [d1, d2] = slope(it, x); g += d1; h += d2; }
    const step = Math.max(-0.5, Math.min(0.5, g / -h));
    const nx = Math.max(MODE_RANGE[0], Math.min(MODE_RANGE[1], x + step));
    if (Math.abs(nx - x) < 1e-10) { x = nx; break; }
    x = nx;
  }
  let h = 0;
  for (const it of items) h += slope(it, x)[1];
  return { y: x, v: -1 / h };
}
