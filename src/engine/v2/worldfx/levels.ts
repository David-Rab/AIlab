// Work by level (design/MARKET-V4.md "Work by level", B4). Owner: WS5. Pure (data only): worldfx/choice.ts (the buyers'
// offers), worldfx/prices.ts (the going rates) and worldfx/adoption.ts (the store: the level mass each tier serves) read it.
//
//   level   ℓ (OOM against the sector's median professional) of the skill an hour of a sector's work needs. All the
//           sector's hours, including those no model can do yet, lie on one logistic density of spread COVER.s around 0:
//           the coverage curve's own, so a model with coverage a does exactly the hours up to its level L = COVER.s·logit(a)
//           (their mass σ(L ÷ s) is a).
//   value   v(ℓ) = V·g^ℓ: V the value of the median hour (the wage), g the sector's value per OOM (data/v2/market.ts
//           levelValueG).
//   nodes   a fixed quadrature: LEVEL_NODES cells of LEVEL_STEP OOM from LEVEL_LO; each cell holds the density mass between
//           its edges (the end cells the tails), so the masses sum to 1.
import { COVER } from '../../../data/v2/workTypes';

export const LEVEL_NODES = 128;
const LEVEL_LO = -8;
const LEVEL_STEP = 0.125;
/** Cell centres (OOM) and density masses. */
export const LEVEL_AT = new Float64Array(LEVEL_NODES);
export const LEVEL_MASS = new Float64Array(LEVEL_NODES);
{
  const cdf = (x: number) => 1 / (1 + Math.exp(-x / COVER.s));
  for (let n = 0; n < LEVEL_NODES; n++) {
    const l = LEVEL_LO + (n + 0.5) * LEVEL_STEP;
    LEVEL_AT[n] = l;
    LEVEL_MASS[n] = (n === LEVEL_NODES - 1 ? 1 : cdf(l + LEVEL_STEP / 2)) - (n === 0 ? 0 : cdf(l - LEVEL_STEP / 2));
  }
}

/** The share of a sector's hours at levels in (lo, hi] (OOM; lo may be −∞): the density's own logistic, exact (what the
 *  adoption groups of worldfx/adoption.ts weigh their levels by). */
export const levelMass = (lo: number, hi: number) => (hi > lo ? 1 / (1 + Math.exp(-hi / COVER.s)) - 1 / (1 + Math.exp(-lo / COVER.s)) : 0);

/** A model's level (OOM) from its coverage a: L = COVER.s·logit(a), a floored at 0.003 (a model that does nearly nothing
 *  sits low, not at −∞). */
export function levelOfCover(a: number): number {
  const c = Math.min(1 - 1e-9, Math.max(0.003, a));
  return COVER.s * Math.log(c / (1 - c));
}

/** First and last cell a level interval (lo, hi] touches. */
export const nodeRange = (lo: number, hi: number): [number, number] => [
  Math.max(0, Math.floor((lo - LEVEL_LO) / LEVEL_STEP)),
  Math.min(LEVEL_NODES - 1, Math.floor((hi - LEVEL_LO) / LEVEL_STEP)),
];
/** The fraction of cell n inside (lo, hi]. */
export function nodeFrac(n: number, lo: number, hi: number): number {
  const s = LEVEL_LO + n * LEVEL_STEP;
  const a = lo > s ? lo : s;
  const b = hi < s + LEVEL_STEP ? hi : s + LEVEL_STEP;
  return b > a ? (b - a) / LEVEL_STEP : 0;
}

const valueMemo = new Map<number, Float64Array>();
/** g^ℓ at every cell centre (an hour's value in units of the median hour's), cached per g. */
export function levelValues(g: number): Float64Array {
  let v = valueMemo.get(g);
  if (!v) {
    v = new Float64Array(LEVEL_NODES);
    for (let n = 0; n < LEVEL_NODES; n++) v[n] = Math.pow(g, LEVEL_AT[n]);
    valueMemo.set(g, v);
  }
  return v;
}

/** The level below which a share q of the hours at or below level `top` lie (the hours some model can do); the market
 *  rule checks (scripts/v2/marketRules.ts R3) read it to find the easiest hours. */
export function levelQuantile(top: number, q: number): number {
  const total = 1 / (1 + Math.exp(-top / COVER.s));
  let cum = 0;
  for (let n = 0; n < LEVEL_NODES; n++) {
    const w = LEVEL_MASS[n] * nodeFrac(n, -Infinity, top);
    if (cum + w >= q * total) return LEVEL_LO + n * LEVEL_STEP + (LEVEL_STEP * (q * total - cum)) / Math.max(1e-300, w);
    cum += w;
  }
  return top;
}
