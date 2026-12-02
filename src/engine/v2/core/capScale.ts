// Capability scale: the display level λ(G) and its inverse, the level knots, G(V0), the horizon growth law and the domain
// reference shift: the pure functions of a TimelineWorld that both models/ (capability, work fit) and safety/ (oversight
// gaps, containment) read. A kernel module so safety does not import models/. Behaviour is that of models/capability.ts
// (model v3 V3b; design/MODEL-V3.md §2) from which these were moved unchanged.
import { LEVEL_KNOTS, DOMAIN_IDS, START_STATE } from '../../../data/v2/calibration';
import { COGNITIVE_WORK, H50_BASE_FLOOR, H50_PER_OOM, WORK_TYPES, refDelta, skillRefDelta } from '../../../data/v2/workTypes';
import type { DomainId, ModelVersion, TimelineWorld } from '../types';
import { DECAY_KAPPA } from '../../../data/v2/oversight';

/** Reference-recipe effective compute of the level knots (OOM): V0 (the 2025 start, L 5) and the points where a model
 *  with the reference recipe meets the work-type milestones: SC (SWE at the best human), SAR (IDEAS at the best human;
 *  EXP is below it), SIAR (IDEAS 2·Δ_bm beyond), ASI (every cognitive work type 2·Δ_bm beyond: OTHER binds). */
const knotMemo = new WeakMap<TimelineWorld, number[]>();
export function levelKnotsG(w: TimelineWorld): number[] {
  const hit = knotMemo.get(w);
  if (hit) return hit;
  const rd = refDelta(w.v3.sdSC);
  const best = (wt: keyof typeof WORK_TYPES) => {
    let d = 0;
    for (const [dom, x] of Object.entries(WORK_TYPES[wt].w) as [DomainId, number][]) d += x * rd[dom];
    return w.v3.gSC + w.v3.dBM * d;
  };
  const ideas = Math.max(best('IDEAS'), best('EXP'));
  const asi = Math.max(...COGNITIVE_WORK.map((wt) => best(wt))) + 2 * w.v3.dBM;
  const g = [gV0(w), w.v3.gSC, ideas, best('IDEAS') + 2 * w.v3.dBM, Math.max(asi, best('IDEAS') + 2 * w.v3.dBM + 1e-3)];
  knotMemo.set(w, g);
  return g;
}
/** Level knots (V0 L 5; SC 10, SAR 12, SIAR 13.5, ASI 15 = v2's LEVEL_KNOTS at those milestones). */
export const LEVEL_AT = [LEVEL_KNOTS[0], LEVEL_KNOTS[3], LEVEL_KNOTS[4], LEVEL_KNOTS[5], LEVEL_KNOTS[6]];
/** Display level λ(G): piecewise linear in effective compute through the knots (Epoch's capability index is close to
 *  linear in log compute between them), below V0 at the first slope (≥ 0), capped at 15. */
export function levelOfG(w: TimelineWorld, G: number): number {
  const g = levelKnotsG(w);
  if (G <= g[0]) return Math.max(0, LEVEL_AT[0] + ((LEVEL_AT[1] - LEVEL_AT[0]) / Math.max(1e-9, g[1] - g[0])) * (G - g[0]));
  for (let i = 0; i < g.length - 1; i++) if (G < g[i + 1]) return LEVEL_AT[i] + ((LEVEL_AT[i + 1] - LEVEL_AT[i]) * (G - g[i])) / Math.max(1e-9, g[i + 1] - g[i]);
  return LEVEL_AT[LEVEL_AT.length - 1];
}
/** CAL2-S: the median expert's score in world w, λ(G_SC − Δ_bm) (RD-U05: the same on the general scale and on every
 *  domain score, since each domain's median expert sits Δ_bm below its best human). ai2027 6.39, authors2026 8.02,
 *  slow 9.24, fast 9.18 at the CAL-T presets (scripts/v2/_cals/medexp.ts @ 54c393bb). Read by the framework's default High rules (decision 11); the RL
 *  graders (CP3h(a), decision 9) read the same point as effective compute, G_SC − Δ_bm. */
export const medianExpertLevel = (w: TimelineWorld): number => levelOfG(w, w.v3.gSC - w.v3.dBM);

/** Inverse of λ on [0, 15): the effective compute at display level L (the smallest G with λ(G) ≥ L; λ is increasing
 *  there). L ≥ 15 returns the ASI point, L ≤ 0 the G where the first slope reaches 0. */
export function gOfLevel(w: TimelineWorld, L: number): number {
  const g = levelKnotsG(w);
  if (L <= LEVEL_AT[0]) return g[0] + (Math.max(0, L) - LEVEL_AT[0]) * (Math.max(1e-9, g[1] - g[0]) / (LEVEL_AT[1] - LEVEL_AT[0]));
  for (let i = 0; i < g.length - 1; i++) if (L < LEVEL_AT[i + 1]) return g[i] + ((L - LEVEL_AT[i]) * Math.max(1e-9, g[i + 1] - g[i])) / (LEVEL_AT[i + 1] - LEVEL_AT[i]);
  return g[g.length - 1];
}

/** The start state of world w (data/v2/calibration.ts START_STATE): G(V0), B0's pretraining recipe, V0's RL recipe. */
export const startStateOf = (_w: TimelineWorld) => START_STATE;
/** G of the reference start version V0 in world w (data): the reference base B0 (≈ 354B active × 400 tokens per
 *  parameter, the recipe of its launch day) plus the reference post-training run (standard budget, broad) at V0's RL
 *  recipe. */
export const gV0 = (w: TimelineWorld): number => startStateOf(w).g;

/** R2.3: the horizon's growth over V0's at x OOM of effective compute above V0's, in world w (V3Cal h50PerOOM / h50Accel). Without
 *  acceleration a constant factor per OOM (the pre-R2.3 law, bit for bit); with it the AIFM decaying-doubling-time law: the
 *  doubling length T = ln2 / ln(h50PerOOM) OOM at V0 grows by A per doubling, so horizon = (1 − A·x/T)^(ln2 / ln(1 − A)),
 *  the base floored at H50_BASE_FLOOR (the law's pole). */
export function h50Growth(w: TimelineWorld, x: number): number {
  const k = w.v3.h50PerOOM ?? H50_PER_OOM;
  const a = w.v3.h50Accel ?? 0;
  if (!a) return Math.pow(k, x);
  return Math.pow(Math.max(H50_BASE_FLOOR, 1 - (a * x * Math.log(k)) / Math.LN2), Math.LN2 / Math.log(1 - a));
}
/** How far a domain's best human sits above the coding / agency best human on the skill measurement scale (OOM):
 *  best_d − G_SC = δ_d·Δ_bm, δ_d = skillRefDelta(sd_SC)[d] (UB-1, data/v2/workTypes.ts: the 2025 frontier's sourced test
 *  standing per domain against coding's; RD-U05 had read the work fit's refDelta, which put the five expert domains on one
 *  reference 1.3 gaps beyond the research domains). Memo per world calibration, as refPoints'. */
const shiftMemo = new WeakMap<TimelineWorld['v3'], Record<DomainId, number>>();
export function domainRefShift(w: TimelineWorld, d: DomainId): number {
  let m = shiftMemo.get(w.v3);
  if (!m) {
    const rd = skillRefDelta(w.v3.sdSC);
    m = {} as Record<DomainId, number>;
    for (const k of DOMAIN_IDS) m[k] = rd[k] * w.v3.dBM;
    shiftMemo.set(w.v3, m);
  }
  return m[d];
}


/** OOM of effective compute above the start model at display level L (RD-U02). Exact inverse of levelOfG on [0, 15); L ≥ 15
 *  maps to the ASI knot, as λ caps; gOfLevel clamps L < 0 to 0. */
export const oomOfLevel = (w: TimelineWorld, L: number): number => gOfLevel(w, L) - gV0(w);

/** λ: display level of a model x OOM above the start model (capped at 15). */
export const levelOfOom = (w: TimelineWorld, x: number) => levelOfG(w, gV0(w) + x);

/** Capability tier 0..6 from a level: number of milestone level knots crossed above Agent (fractional). */
export function tierOfLevel(L: number): number {
  const K = LEVEL_KNOTS;
  if (L <= K[0]) return 0;
  for (let i = 0; i < K.length - 1; i++) if (L < K[i + 1]) return i + (L - K[i]) / (K[i + 1] - K[i]);
  return K.length - 1;
}

/** Measured domain level (RD-M01, DD-08): the fit of the domain's benchmark scores at the last suite (every domain has a
 *  row since RD-M01b). Fallback for a record with no fit for the domain (no suite yet, or a suite saved before RD-M01b
 *  had MEDIA / PHYS rows): the measured general level + the version's domain offset. */
export function measuredDomain(v: ModelVersion, d: DomainId): number {
  const fit = v.evals.measuredDom?.[d];
  if (fit !== undefined) return fit;
  const mL = v.evals.measuredL ?? v.Lg;
  return mL + (v.domains[d] - v.Lg);
}

/** Half-strength decay in OOM of a safety instrument or safeguard (model v3 E6): 1/(1 + 10^(k·κ·(x − x½))); k ≤ 0 or
 *  x½ = ∞ never decays. */
export function decayOom(x: number, oHalf: number, k: number): number {
  if (k <= 0 || oHalf >= 1e8) return 1;
  return 1 / (1 + Math.pow(10, k * DECAY_KAPPA * (x - oHalf)));
}
