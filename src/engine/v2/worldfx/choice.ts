// Which offer each market's buyers choose (design/MARKET-V4.md "Work by level", "Buyers"; B4, B5). Owner: WS5. Pure:
// worldfx/mix.ts builds the priced tiers (worldfx/prices.ts) and reads the result.
//
//   offer   a seller's tiers on sale in the market: another lab's lineup, or one of the player's products (each its own
//           offer). Each level of the sector's work (worldfx/levels.ts) goes to the offer's cheapest-cost tier able to do
//           it, and is bought only where that tier's price is below the hour's value v(ℓ).
//   gain    Σ over the levels the offer buys of f(ℓ)·(v(ℓ) − p(ℓ)), f the level's density: $ per hour of the sector's work.
//   choice  by ratio: shares ∝ brand × access × gain^BUY_BETA among the offers on sale; an offer with no gain gets nothing.
//           Doing the work by hand is not an option here: how much of the work AI does at all is the sector's A
//           (worldfx/sectors.ts). A provider is one nest: its weight reads its best offer's gain, and its share splits
//           among its offers ∝ gain^β (a second product with the same offer adds no share).
//   result  provider target shares (sum 1; all 0 where no offer gains), whether any offer gains, and per provider its
//           tiers' parts of its buyers' work-hours.
import { BUY_BETA } from '../../../data/v2/serving';
import { LEVEL_MASS, levelOfCover, levelValues, nodeFrac, nodeRange } from './levels';

/** One tier on sale: coverage a of the sector's cognitive work, price and serving cost per work-hour ($). */
export interface Tier { a: number; price: number; cost: number }
/** One market's work: V the value of the sector's median hour ($, the wage), g its value per OOM of level. */
export interface MarketWork { V: number; g: number }

export interface Choice {
  /** Provider target shares among the market's buyers (sum 1 over the providers with a share; all 0 where no offer gains). */
  target: number[];
  /** tierW[i][k]: tier k's part of provider i's buyers' work-hours here (sum 1; all 0 where it has nothing on sale). */
  tierW: number[][];
  /** 1 where some offer gains (the market buys AI work), else 0; a merged choice's is its markets' weighted mean. */
  labs: number;
}

/** The tiers `idx` cheapest serving cost first (ties by index). */
const byCost = (tiers: readonly Tier[], idx: readonly number[]) => idx.slice().sort((x, y) => tiers[x].cost - tiers[y].cost || x - y);

/** One offer (the tiers `idx` of `tiers`) to a buyer of market `m`: its gain (see the header) and, into `hrs` (indexed like
 *  `tiers`, zeroed by the caller), each tier's part of the levels it buys (sum 1 when it buys any). */
export function offerGain(tiers: readonly Tier[], idx: readonly number[], m: MarketWork, hrs: number[]): number {
  const vn = levelValues(m.g);
  let Lc = -Infinity;
  let M = 0;
  let net = 0;
  for (const k of byCost(tiers, idx)) {
    const t = tiers[k];
    const L = levelOfCover(t.a);
    if (!(L > Lc)) continue;
    let mk = 0;
    const [n0, n1] = nodeRange(Lc, L);
    for (let n = n0; n <= n1; n++) {
      const v = m.V * vn[n];
      if (!(t.price < v)) continue;
      const f = LEVEL_MASS[n] * nodeFrac(n, Lc, L);
      mk += f;
      net += f * (v - t.price);
    }
    hrs[k] = mk;
    M += mk;
    Lc = L;
  }
  if (!(M > 0)) return 0;
  for (const k of idx) hrs[k] /= M;
  return net;
}

/** The density mass of the levels in (lo, hi] an offer buys, by tier (indexed like `tiers`): the readouts' hours at a level. */
export function offerHoursIn(tiers: readonly Tier[], idx: readonly number[], m: MarketWork, lo: number, hi: number): number[] {
  const out = tiers.map(() => 0);
  const vn = levelValues(m.g);
  let Lc = -Infinity;
  for (const k of byCost(tiers, idx)) {
    const L = levelOfCover(tiers[k].a);
    if (!(L > Lc)) continue;
    const a = Math.max(Lc, lo);
    const b = Math.min(L, hi);
    if (b > a) {
      const [n0, n1] = nodeRange(a, b);
      for (let n = n0; n <= n1; n++) if (tiers[k].price < m.V * vn[n]) out[k] += LEVEL_MASS[n] * nodeFrac(n, a, b);
    }
    Lc = L;
  }
  return out;
}

/** A packed array of n copies of x (faster than new Array(n).fill(x), which is holey). */
function packed(n: number, x: number): number[] {
  const a: number[] = [];
  for (let i = 0; i < n; i++) a.push(x);
  return a;
}
const zeros = (n: number) => packed(n, 0);

/** The offers of one provider in a market: its tiers on sale (`sold`; absent: all), by seller group (`groups`: the player's
 *  products; absent: one offer), each in lineup order. */
export function offersOf(n: number, groups: readonly number[] | undefined, sold: readonly boolean[] | undefined): number[][] {
  const by = new Map<number, number[]>();
  for (let k = 0; k < n; k++) {
    if (sold && !sold[k]) continue;
    const g = groups ? groups[k] : 0;
    const a = by.get(g);
    if (a) a.push(k);
    else by.set(g, [k]);
  }
  return [...by.values()];
}

/** A provider's best gain over its offers and, into `row`, its tiers' parts of its buyers' work-hours: each offer by its
 *  part gain^β ÷ Σ gain^β (equal parts where none gains), inside it by the levels each tier buys (an offer that buys no
 *  level: its first tier). */
function providerOffer(L: readonly Tier[], offers: readonly number[][], m: MarketWork, row: number[]): number {
  const wts: number[] = [];
  const parts: number[][] = [];
  let best = 0;
  let z = 0;
  for (const idx of offers) {
    const hrs = zeros(L.length);
    const G = offerGain(L, idx, m, hrs);
    if (!hrs.some((x) => x > 0)) hrs[idx[0]] = 1;
    const w = G > 0 ? Math.pow(G, BUY_BETA) : 0;
    wts.push(w);
    parts.push(hrs);
    z += w;
    if (G > best) best = G;
  }
  parts.forEach((hrs, j) => {
    const w = z > 0 ? wts[j] / z : 1 / parts.length;
    for (let k = 0; k < L.length; k++) row[k] += w * hrs[k];
  });
  return best;
}

/**
 * The choice of one market's buyers in one sector and region (see the header). `lineups[i]` provider i's tiers (empty: not
 * serving), `brand[i]` its brand weight, `acc[i]` its access in the region (export controls, data rules, procurement), `m`
 * the market's work. RD-P03 (DD-02): `groups[i][k]` (optional) puts provider i's tier k in seller group g, each group its
 * own offer sharing the provider's brand and access; the provider is one nest (RF-P5). MARKET-V4 V3: `sold[i][k]`
 * (optional; absent = every tier) false leaves provider i's tier k out of this market (a market sells only its own
 * product: a small firm cannot buy the player's Enterprise, nor a large firm its API).
 */
export function ratioChoice(lineups: readonly (readonly Tier[])[], brand: readonly number[], acc: readonly number[], m: MarketWork, groups?: readonly (readonly number[] | undefined)[], sold?: readonly (readonly boolean[] | undefined)[]): Choice {
  const n = lineups.length;
  const target = zeros(n);
  const tierW = lineups.map((L) => zeros(L.length));
  if (!(m.V > 0)) return { target, tierW, labs: 0 };
  let z = 0;
  for (let i = 0; i < n; i++) {
    const L = lineups[i];
    if (!(acc[i] > 0 && brand[i] > 0 && L.length > 0)) continue;
    const offers = offersOf(L.length, groups?.[i], sold?.[i]);
    if (!offers.length) continue;
    const G = providerOffer(L, offers, m, tierW[i]);
    if (!(G > 0)) continue;
    target[i] = brand[i] * acc[i] * Math.pow(G, BUY_BETA);
    z += target[i];
  }
  if (z > 0) for (let i = 0; i < n; i++) target[i] /= z;
  return { target, tierW, labs: z > 0 ? 1 : 0 };
}

/**
 * One sector's choice from its markets' choices (`w` the market's share of the work; weights sum 1): target and labs are
 * the weighted sums; a provider's tier split is its markets' splits weighted by its hours there (by the market weights
 * where no market buys from it). A single part is returned as is.
 */
export function mergeChoices(parts: readonly { w: number; ch: Choice }[]): Choice {
  if (parts.length === 1) return parts[0].ch;
  const c0 = parts[0].ch;
  const target = zeros(c0.target.length);
  let labs = 0;
  for (const { w, ch } of parts) {
    labs += w * ch.labs;
    for (let i = 0; i < target.length; i++) target[i] += w * ch.target[i];
  }
  const tierW = c0.tierW.map((row0, i) => {
    const by = zeros(row0.length);
    const fb = zeros(row0.length);
    for (const { w, ch } of parts) {
      const x = w * ch.target[i];
      for (let k = 0; k < row0.length; k++) {
        by[k] += x * ch.tierW[i][k];
        fb[k] += w * ch.tierW[i][k];
      }
    }
    const row = by.some((x) => x > 0) ? by : fb;
    let z = 0;
    for (const x of row) z += x;
    return z > 0 ? row.map((x) => x / z) : row;
  });
  return { target, tierW, labs };
}
