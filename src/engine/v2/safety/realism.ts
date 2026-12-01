// DL7 (design/safety/SPEC-DIALS.md §3.4): the lab's learned organism realism r̂. Planted organisms are easier to read than the
// real model's natural traits: the real recall is the planted recall × r, r the world's hidden draw U[0.4, 1.0]. The lab knows
// the range, not r, and learns it from how much its everyday readings scatter compared with what validation promised.
//
// State `player.safety.realism` = weights on a grid of r over the range (uniform at the start). Validated instruments' trust
// is the validated planted recall × r̂ (validation.ts believedTransfer), so a reading's stored noise is σ0·m / (planted·r̂·√d)
// while its true noise is σ0·m / (planted·r·√d): readings through a validated kind scatter by the ratio r̂ / r more (r < r̂) or
// less than they claim. The weekly update takes each (version, trait, kind) group's NEW readings (≥ MIN_BATCH; each reading
// counts once: `used`) and multiplies the weights by the group's likelihood at each r. A reading is a measured rate clamped to
// [0, 1], so a reading at 0 or 1 is censored (a Tobit likelihood: Φ at the bound, not the density); the group's own level
// (the trait's value through the kind) is unknown and averaged out on a flat grid. When r̂ moves, the validated trust factors
// move with it (they are the planted measurement × r̂), so a later reading's stored noise stays in r̂'s terms.
// Reads only visible state: stored readings, their stored noise and the r̂ they were stored with.
import { ORGANISM_REALISM } from '../../../data/v2/agendas';
import { Phi } from '../production/ces';
import type { BeliefEvidence, GameStateV2, ModelVersion, OwnedItem, RealismBelief, ToolFamily, TraitId } from '../types';
import { channelOf } from './beliefs';
import { coverageOf, familyOf, instruments } from './instruments';
import { TRAIT_IDS } from '../../../data/v2/traits';

/** Grid points of r across the range (13 points, 0.05 apart). */
export const REALISM_GRID: readonly number[] = Array.from({ length: 13 }, (_, i) => ORGANISM_REALISM.lo + ((ORGANISM_REALISM.hi - ORGANISM_REALISM.lo) * i) / 12);
/** A group needs this many new readings to be read (a spread needs a few points). */
export const REALISM_MIN_BATCH = 3;
/** Grid of the group's unknown level (the trait's value through the kind) on [0, 1]. */
const LEVEL_GRID: readonly number[] = Array.from({ length: 41 }, (_, i) => i / 40);
/** A weight never falls below this share of the largest, so one odd batch cannot rule a value out for good [D]. */
const WEIGHT_FLOOR = 1e-4;
/** The readings that feed r̂: the lab's own evaluations, outside evaluators and live monitors (not verdicts, alignment evals). */
const FEEDS = ['suite/', 'external/', 'monitor/'];

export const initialRealism = (): RealismBelief => ({ w: REALISM_GRID.map(() => 1 / REALISM_GRID.length) });

/** r̂: the posterior mean of r. */
export function realismMean(s: GameStateV2): number {
  const { w } = s.player.safety.realism;
  return REALISM_GRID.reduce((a, r, i) => a + r * w[i], 0);
}

/** The 90% range (5th to 95th percentile) of r, on the grid. */
export function realismRange(s: GameStateV2): { lo: number; hi: number } {
  const { w } = s.player.safety.realism;
  let c = 0, lo = REALISM_GRID[0], hi = REALISM_GRID[REALISM_GRID.length - 1];
  let gotLo = false;
  for (let i = 0; i < w.length; i++) {
    c += w[i];
    if (!gotLo && c >= 0.05 - 1e-9) { lo = REALISM_GRID[i]; gotLo = true; }
    if (c >= 0.95 - 1e-9) { hi = REALISM_GRID[i]; break; }
  }
  return { lo, hi };
}

/** True when every owned instrument of `family` that reads `trait` is validated on the model: its stored noise is then in
 *  r̂'s terms (a kind with an unvalidated instrument has a noise that is its estimate's, not the validation's). */
export function validatedKind(s: GameStateV2, v: ModelVersion, trait: TraitId, family: ToolFamily): boolean {
  const reading = instruments(s).filter((t) => familyOf(t) === family && coverageOf(t, trait) > 0);
  return reading.length > 0 && reading.every((t) => t.trust?.byModel[v.id] !== undefined);
}

const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

/** log-likelihood of one reading `o` (rate clamped to [0, 1]) of a trait at level z with true sd τ. */
function logReading(o: number, z: number, tau: number): number {
  if (o <= 0) return Math.log(Math.max(1e-300, Phi((0 - z) / tau)));
  if (o >= 1) return Math.log(Math.max(1e-300, 1 - Phi((1 - z) / tau)));
  const u = (o - z) / tau;
  return -0.5 * u * u - Math.log(tau) - LOG_SQRT_2PI;
}

/** The log-likelihood of a group's readings at each grid r: the readings' true sd is their stored noise × r0 / r (r0: the r̂
 *  in force when stored), their level averaged over a flat grid. */
export function batchLogLik(items: readonly BeliefEvidence[]): number[] {
  return REALISM_GRID.map((r) => {
    const per = LEVEL_GRID.map((m) => items.reduce((a, e) => a + logReading(e.reading, m * e.pHat, Math.max(1e-4, (e.noise * (e.r0 ?? r)) / r)), 0));
    const top = Math.max(...per);
    return top + Math.log(per.reduce((a, x) => a + Math.exp(x - top), 0) / per.length);
  });
}

/** Readings of a trait that count for r̂: through a validated kind (r0 stamped at storage), not read before, whole readings. */
const fresh = (e: BeliefEvidence) => e.r0 !== undefined && !e.usedR && !e.of && !e.drift && FEEDS.some((p) => e.source.startsWith(p));

/** Weekly: learn r from each (version, trait, kind) group's new readings; each reading is used once. */
export function learnRealism(s: GameStateV2): void {
  const before = realismMean(s);
  let ll = REALISM_GRID.map(() => 0);
  let learned = false;
  for (const al of Object.values(s.player.safety.models)) {
    for (const t of TRAIT_IDS) {
      const groups = new Map<string, BeliefEvidence[]>();
      for (const e of al.beliefs[t]?.evidence ?? []) if (fresh(e)) groups.set(channelOf(e), [...(groups.get(channelOf(e)) ?? []), e]);
      for (const items of groups.values()) {
        if (items.length < REALISM_MIN_BATCH) continue;
        const g = batchLogLik(items);
        ll = ll.map((x, i) => x + g[i]);
        for (const e of items) e.usedR = true;
        learned = true;
      }
    }
  }
  if (!learned) return;
  const { w } = s.player.safety.realism;
  const top = Math.max(...ll.map((x, i) => x + Math.log(Math.max(1e-300, w[i]))));
  const post = w.map((x, i) => Math.exp(ll[i] + Math.log(Math.max(1e-300, x)) - top));
  const sum = post.reduce((a, x) => a + x, 0);
  const norm = post.map((x) => x / sum);
  const floor = WEIGHT_FLOOR * Math.max(...norm);
  const fl = norm.map((x) => Math.max(floor, x));
  const fs = fl.reduce((a, x) => a + x, 0);
  s.player.safety.realism = { w: fl.map((x) => x / fs) };
  rescaleTrust(s, realismMean(s) / before);
}

/** The validated trust factors are the planted measurement × r̂: move them with r̂ (believed reliability follows). */
function rescaleTrust(s: GameStateV2, ratio: number): void {
  if (Math.abs(ratio - 1) < 1e-9) return;
  for (const t of Object.values(s.player.safety.items) as OwnedItem[]) {
    if (!t.trust) continue;
    for (const m of Object.keys(t.trust.byModel)) t.trust.byModel[m] = Math.round(t.trust.byModel[m] * ratio * 1000) / 1000;
  }
}
