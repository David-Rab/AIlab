// DL6 (design/safety/SPEC-DIALS.md §3.3): the lab's belief about the world's link factor k. State `player.safety.worldK`
// = { mu, var, n } on ln k. Prior: the alignment level's known distribution (world/hidden.ts linkKPrior; the player knows their level, not k).
// Update once per new version, when its release evaluation's readings land: for each difficulty trait the evaluation read
// that no method of the run targeted (so a method's strength at scale and k are not confused), a Kalman step on
// (reading − the run's prediction at k̂). The believed run view uses k̂ and the plan's prediction widens by its sd
// (safety/traits.ts). Reads only visible state: the run's prediction (the version's `kProbe`) and its stored readings.
import type { BeliefEvidence, GameStateV2, ModelAlign, TraitId, WorldKBelief } from '../types';
import { channelSums } from './beliefs';

/** σ_s: the per-link draws' spread at one trait, added to every reading's variance [D] (SPEC-DIALS §3.3). */
export const K_LINK_SD = 0.05;
/** Half-width of the finite difference in ln k that gives a prediction's slope [D]. */
export const K_SLOPE_STEP = 0.05;
/** A prediction that moves less than this per unit of ln k tells nothing about k (no growth link that run). */
export const K_SLOPE_MIN = 0.001;

/** k̂ and its sd in ln k (the belief the believed run view reads). */
export const worldKHat = (s: GameStateV2) => ({ k: Math.exp(s.player.safety.worldK.mu), sd: Math.sqrt(s.player.safety.worldK.var) });

/** The 90% range of k the training plan shows, clamped to the world's possible range `bounds` (world/hidden.ts DIFFICULTY_RANGE). */
export function worldKRange(s: GameStateV2, bounds: readonly [number, number]): { lo: number; hi: number; n: number } {
  const { mu, var: v, n } = s.player.safety.worldK;
  const sd = Math.sqrt(v);
  const cl = (x: number) => Math.min(bounds[1], Math.max(bounds[0], x));
  return { lo: cl(Math.exp(mu - 1.64 * sd)), hi: cl(Math.exp(mu + 1.64 * sd)), n };
}

/** One kind-combined reading of a trait from the evaluation's stored evidence (precision-weighted over the kinds), or undefined. */
function evalReading(evidence: readonly BeliefEvidence[], day: number): { r: number; sd: number } | undefined {
  const sums = channelSums(evidence, undefined, (e) => e.day === day && (e.source.startsWith('suite/') || e.source.startsWith('external/')));
  if (!sums.length) return undefined;
  let W = 0, Y = 0;
  for (const c of sums) { const w = 1 / (c.varRandom + c.varSys); W += w; Y += w * c.y; }
  return { r: Y / W, sd: Math.sqrt(1 / W) };
}

/** The Kalman steps (one per trait with a reading, in trait order) on the state: returns the new belief. `by` is the run's
 *  probe (prediction at ln k = `mu0`, slope, the parent belief's sd); `read` the combined readings. */
export function kalmanK(wk: WorldKBelief, mu0: number, by: NonNullable<ModelAlign['kProbe']>['by'], read: Partial<Record<TraitId, { r: number; sd: number }>>): WorldKBelief {
  let { mu, var: v } = wk;
  let used = 0;
  for (const t of Object.keys(by) as TraitId[]) {
    const g = by[t], o = read[t];
    if (!g || !o) continue;
    const p = g.p + g.d * (mu - mu0); // the prediction at the current k̂ (earlier traits of this model already moved it)
    const S = g.d * g.d * v + o.sd * o.sd + g.s * g.s + K_LINK_SD * K_LINK_SD;
    const K = (v * g.d) / S;
    mu += K * (o.r - p);
    v -= K * g.d * v;
    used++;
  }
  return { mu, var: v, n: wk.n + (used ? 1 : 0) };
}

/** A version's release evaluation has read it: learn k from its readings against the run's prediction (once: the probe is
 *  consumed). Called by safety's release readings after they are stored. */
export function learnWorldK(s: GameStateV2, versionId: string, day: number): void {
  const al = s.player.safety.models[versionId];
  const probe = al.kProbe;
  if (!probe) return;
  delete al.kProbe;
  const read: Partial<Record<TraitId, { r: number; sd: number }>> = {};
  for (const t of Object.keys(probe.by) as TraitId[]) {
    const o = evalReading(al.beliefs[t]?.evidence ?? [], day);
    if (o) read[t] = o;
  }
  s.player.safety.worldK = kalmanK(s.player.safety.worldK, probe.mu, probe.by, read);
}
