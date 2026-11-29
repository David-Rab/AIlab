// Which offer each market's buyers choose (design/MARKET-V4.md "Work by level", "Buyers"; B4). Owner: WS5. Pure:
// worldfx/mix.ts builds the priced tiers (worldfx/prices.ts) and reads the result.
//
//   offer   a seller's tiers on sale in the market: another lab's lineup, or one of the player's products (each its own
//           offer). Each level of the sector's work (worldfx/levels.ts) goes to the offer's cheapest-cost tier able to do
//           it, and is bought only where that tier's price is below the hour's value v(ℓ) (the rest is done by hand).
//   work    a buyer's AI work-hours from the offer per hour of the sector's human work, the per-buyer side of B2's term
//           (worldfx/use.ts aiWorkTerms): w = min(att·L̄, Ḡ·M·room), att person-hours of use per work-hour, L̄ and Ḡ the
//           bought leverage and cost gate of its tiers weighted by the levels they do, M the density mass of the levels
//           bought, room = (1 − R) × the sector's cognitive share (the demand expansion H* ÷ H0 is left out: it follows
//           from the choice). The work is spread pro rata over the bought levels, w·f(ℓ) ÷ M each [D: the simplest split;
//           a buyer's attention does not go to the hardest or most valuable hours first].
//   gain    w ÷ M × Σ_ℓ f(ℓ)·(v(ℓ) − p(ℓ)), $ per hour of the sector's human work.
//   choice  shares ∝ brand·exp(gain ÷ μ), μ = BUY_THETA·V, among the offers a buyer can reach (access per provider,
//           independently: a share of buyers, not a utility weight) and "all by hand" (gain 0, always reachable). No fit
//           bonus. A provider is one nest: its gain is its best offer's, its share splits by e^(gain ÷ μ) among its offers.
//   result  provider target shares among the buyers who buy from a lab (sum 1), the labs' share of all buyers, and per
//           provider its tiers' parts of its buyers' work-hours.
import { BUY_THETA } from '../../../data/v2/serving';
import { LEVEL_MASS, levelOfCover, levelValues, nodeFrac, nodeRange } from './levels';

/** One tier on sale: coverage a of the sector's cognitive work, price and serving cost per work-hour ($), the leverage
 *  its buyers take (work-hours AI adds per person-hour, after the cost gate) and that gate (serving.ts boughtLeverageOf). */
export interface Tier { a: number; price: number; cost: number; lev: number; gate: number }
/** One market's buyers: V the value of the sector's median hour ($, the wage), g its value per OOM of level, att
 *  person-hours of use per hour of the sector's human work, room the share of the work open to AI. */
export interface MarketWork { V: number; g: number; att: number; room: number }

export interface Choice {
  /** Provider target shares among the buyers who buy from a lab (sum 1 over the providers with a share). */
  target: number[];
  /** tierW[i][k]: tier k's part of provider i's buyers' work-hours here (sum 1; all 0 where it has nothing on sale). */
  tierW: number[][];
  /** The share of the market's buyers who buy from a lab (the rest do the work by hand). */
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
  let lev = 0;
  let gate = 0;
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
    lev += mk * t.lev;
    gate += mk * t.gate;
    Lc = L;
  }
  if (!(M > 0)) return 0;
  for (const k of idx) hrs[k] /= M;
  const w = Math.min((m.att * lev) / M, gate * m.room);
  return w > 0 ? (w * net) / M : 0;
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

/** surplusChoice's scratch buffers (reused across calls; every entry it reads is written first in the same call). */
const S = {
  u: new Float64Array(16), e: new Float64Array(16), sh: new Float64Array(16),
  sums: new Float64Array(256), f: new Float64Array(256), gU: new Float64Array(256), gS: new Float64Array(256),
};

/** Providers whose access is partial (0 < acc < 1) are enumerated as choice sets up to this many; beyond it the rest
 *  count as fully available (none of the game's regions has more than six). */
const MAX_PARTIAL = 8;

/** A choice set: its probability and its mask over the partial providers (bit k: partial[k]); its members (ascending:
 *  every provider except the partial ones whose bit is off) are built when the plain loop first needs them (insOf). */
interface ChoiceSet { p: number; m: number; ins?: number[] }
/** The choice sets of one access array (and partial list): the partial providers, the sets in mask order (those of
 *  probability > 0), the provider count and, built on first use, per partial provider the sets that contain it. */
interface ChoiceSets { sig: number[]; sets: ChoiceSet[]; n: number; withK?: Int32Array[] }
const sameList = (a: readonly number[], b: readonly number[]) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
const setMemo = new WeakMap<readonly number[], ChoiceSets>();
/** Choice sets: every combination of the partially accessible providers that serve, with its probability (memoised on
 *  the access array: mix.ts passes one per region for every sector). */
function choiceSets(acc: readonly number[], lineups: readonly (readonly Tier[])[], brand: readonly number[]): ChoiceSets {
  const n = acc.length;
  const partial: number[] = [];
  for (let i = 0; i < n; i++) if (acc[i] > 0 && brand[i] > 0 && lineups[i].length > 0 && acc[i] < 1 - 1e-12 && partial.length < MAX_PARTIAL) partial.push(i);
  const hit = setMemo.get(acc);
  if (hit && sameList(hit.sig, partial)) return hit;
  const sets: ChoiceSet[] = [];
  for (let m = 0; m < 1 << partial.length; m++) {
    let p = 1;
    for (let k = 0; k < partial.length; k++) {
      const i = partial[k];
      if (m & (1 << k)) p *= acc[i];
      else p *= 1 - acc[i];
    }
    if (p > 0) sets.push({ p, m });
  }
  const out: ChoiceSets = { sig: partial, sets, n };
  setMemo.set(acc, out);
  return out;
}
/** A set's members in ascending order (every provider but the partial ones left out by its mask). */
function insOf(cs: ChoiceSets, set: ChoiceSet): number[] {
  if (set.ins) return set.ins;
  const ins: number[] = [];
  for (let i = 0, k = 0; i < cs.n; i++) {
    if (k < cs.sig.length && cs.sig[k] === i) {
      if (set.m & (1 << k)) ins.push(i);
      k++;
    } else ins.push(i);
  }
  return (set.ins = ins);
}
/** The indices of the sets that contain partial provider k (built on first use: only when a set has probability 0). */
function withK(cs: ChoiceSets, k: number): Int32Array {
  const all = (cs.withK ??= []);
  let a = all[k];
  if (a) return a;
  const { sets } = cs;
  let c = 0;
  for (let q = 0; q < sets.length; q++) if (sets[q].m & (1 << k)) c++;
  a = new Int32Array(c);
  c = 0;
  for (let q = 0; q < sets.length; q++) if (sets[q].m & (1 << k)) a[c++] = q;
  return (all[k] = a);
}

/** One choice's shares by the definition (every set's sum over its members in member order, then each member's p·e ÷ Σ in
 *  set order), with the D10 overflow guard. sh is zeroed here; returns Σ p over the sets with Σ > 0. */
function sharesPlain(cs: ChoiceSets, e: Float64Array, u: Float64Array, brand: readonly number[], sh: Float64Array, n: number): number {
  for (let i = 0; i < n; i++) sh[i] = 0;
  let tot = 0;
  const sets = cs.sets;
  for (let q = 0; q < sets.length; q++) {
    const set = sets[q];
    const ins = insOf(cs, set);
    const ni = ins.length;
    let sum = 0;
    for (let j = 0; j < ni; j++) sum += e[ins[j]];
    if (!(sum > 0)) continue;
    tot += set.p;
    if (sum < 1e-250) {
      // D10: every member of this set is far below the best offer of all, so e is denormal and p ÷ Σ overflowed to Infinity
      // (seen at day 900 under the old banded choice): renormalise on the set's own best utility. The same shares
      // in exact arithmetic; the common path below is unchanged. (M5: this is the one overflow guard. It replaces
      // M3's divide-first fallback, c98f2ed, which fired only once f was infinite and kept the denormal weights, so
      // members that had underflowed to 0 got no share; renormalising also covers that. A set whose every weight
      // underflowed to exactly 0 is still skipped by the check above.)
      let uSet = -Infinity;
      for (let j = 0; j < ni; j++) if (u[ins[j]] > uSet) uSet = u[ins[j]];
      let sum2 = 0;
      for (let j = 0; j < ni; j++) if (u[ins[j]] !== -Infinity) sum2 += brand[ins[j]] * Math.exp(u[ins[j]] - uSet);
      for (let j = 0; j < ni; j++) {
        const i = ins[j];
        if (u[i] !== -Infinity) sh[i] += (set.p * brand[i] * Math.exp(u[i] - uSet)) / sum2;
      }
      continue;
    }
    const f = set.p / sum;
    for (let j = 0; j < ni; j++) {
      const i = ins[j];
      sh[i] += f * e[i];
    }
  }
  return tot;
}

/**
 * P4: the same shares with identical floating-point values, cheaper. (1) The per-set sums Σ e over the members in
 * ascending provider order share their prefixes: walking the providers in order, a provider every set contains adds its
 * e to every partial sum so far, a partial provider k doubles them (sums[m + 2^k] = sums[m] + e), so sums[m] is the same
 * left-to-right sum as the member loop's. (2) Each member's accumulation runs per provider over the sets that contain
 * it, in set order (the same additions into sh[i] in the same order); a set skipped for Σ ≤ 0 contributes 0·e = +0,
 * which leaves sh[i] unchanged (e finite). Needs every e finite (else, or when a set needs the D10 guard, the plain loop
 * runs). Returns tot, or NaN to ask for the plain loop.
 */
function sharesFast(cs: ChoiceSets, e: Float64Array, u: Float64Array, brand: readonly number[], sh: Float64Array, n: number): number {
  const K = cs.sig.length;
  const Q = cs.sets.length;
  if (S.sums.length < 1 << K) S.sums = new Float64Array(2 << K);
  if (S.f.length < Q) S.f = new Float64Array(2 * Q);
  for (let i = 0; i < n; i++) if (!Number.isFinite(e[i])) return NaN;
  setSums(cs, e, n, S.sums);
  const { tot, guarded } = setFactors(cs, S.sums, S.f);
  if (guarded) return sharesGuarded(cs, e, u, brand, sh, n, tot);
  accumulate(cs, e, S.f, sh, n);
  return tot;
}

/** sharesFast (1): every set's Σ e over its members, by prefix (into `sums`, indexed by mask). */
function setSums(cs: ChoiceSets, e: Float64Array, n: number, sums: Float64Array) {
  const { sig } = cs;
  const K = sig.length;
  sums[0] = 0;
  let size = 1;
  for (let i = 0, k = 0; i < n; i++) {
    const ei = e[i];
    if (k < K && sig[k] === i) {
      for (let m = 0; m < size; m++) sums[m + size] = sums[m] + ei;
      size <<= 1;
      k++;
    } else for (let m = 0; m < size; m++) sums[m] += ei;
  }
}

/** sharesFast: each set's factor p ÷ Σ into `f` (0 where Σ ≤ 0; NaN for a set that needs the D10 guard), Σ p over the
 *  sets with Σ > 0, and whether any set needs the guard. */
function setFactors(cs: ChoiceSets, sums: Float64Array, f: Float64Array): { tot: number; guarded: boolean } {
  const { sets } = cs;
  let tot = 0;
  let guarded = false;
  for (let q = 0; q < sets.length; q++) {
    const set = sets[q];
    const sum = sums[set.m];
    if (!(sum > 0)) {
      f[q] = 0;
      continue;
    }
    tot += set.p;
    if (sum < 1e-250) {
      guarded = true;
      f[q] = NaN; // a D10 set: sharesGuarded
      continue;
    }
    f[q] = set.p / sum;
  }
  return { tot, guarded };
}

/** sharesFast (2): each provider's share, over the sets that contain it in set order. */
function accumulate(cs: ChoiceSets, e: Float64Array, f: Float64Array, sh: Float64Array, n: number) {
  const { sets, sig } = cs;
  const K = sig.length;
  const Q = sets.length;
  // Every mask present (no set of probability 0, the usual case): set q is mask q, so the sets that contain partial k
  // are the blocks [base + 2^k, base + 2^(k+1)) in ascending order.
  const dense = Q === 1 << K;
  for (let i = 0, k = 0; i < n; i++) {
    const ei = e[i];
    let x = 0;
    if (k < K && sig[k] === i) {
      if (ei !== 0) {
        if (dense) {
          const h = 1 << k;
          for (let base = 0; base < Q; base += 2 * h) for (let q = base + h; q < base + 2 * h; q++) x += f[q] * ei;
        } else {
          const qs = withK(cs, k);
          for (let j = 0; j < qs.length; j++) x += f[qs[j]] * ei;
        }
      }
      k++;
    } else if (ei !== 0) for (let q = 0; q < Q; q++) x += f[q] * ei;
    sh[i] = x;
  }
}

/** sharesFast's accumulation when some sets need the D10 guard (S.f[q] NaN): those sets' terms are the plain loop's
 *  renormalised ones (uSet and Σ over the members in member order), the others f·e; per provider over its sets in set
 *  order, so every sh[i] receives the same additions in the same order. Providers with e = 0 are not skipped here (a
 *  guarded set can still give them a share). */
function sharesGuarded(cs: ChoiceSets, e: Float64Array, u: Float64Array, brand: readonly number[], sh: Float64Array, n: number, tot: number): number {
  const { sets, sig } = cs;
  const K = sig.length;
  const Q = sets.length;
  const f = S.f;
  if (S.gU.length < Q) S.gU = new Float64Array(2 * Q), S.gS = new Float64Array(2 * Q);
  const gU = S.gU;
  const gS = S.gS;
  guardSets(cs, u, brand, f, gU, gS);
  for (let i = 0, k = 0; i < n; i++) {
    const ei = e[i];
    const ui = u[i];
    const bit = k < K && sig[k] === i ? 1 << k++ : 0;
    let x = 0;
    for (let q = 0; q < Q; q++) {
      const set = sets[q];
      if (bit && !(set.m & bit)) continue;
      const fq = f[q];
      if (Number.isNaN(fq)) {
        if (ui !== -Infinity) x += (set.p * brand[i] * Math.exp(ui - gU[q])) / gS[q];
      } else x += fq * ei;
    }
    sh[i] = x;
  }
  return tot;
}

/** sharesGuarded: per guarded set (f NaN) its members' best utility and Σ brand·e^(u − best) (into gU, gS). */
function guardSets(cs: ChoiceSets, u: Float64Array, brand: readonly number[], f: Float64Array, gU: Float64Array, gS: Float64Array) {
  const { sets } = cs;
  for (let q = 0; q < sets.length; q++) {
    if (!Number.isNaN(f[q])) continue;
    const ins = insOf(cs, sets[q]);
    const ni = ins.length;
    let uSet = -Infinity;
    for (let j = 0; j < ni; j++) if (u[ins[j]] > uSet) uSet = u[ins[j]];
    let sum2 = 0;
    for (let j = 0; j < ni; j++) if (u[ins[j]] !== -Infinity) sum2 += brand[ins[j]] * Math.exp(u[ins[j]] - uSet);
    gU[q] = uSet;
    gS[q] = sum2;
  }
}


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
 *  nest weight e^((gain − best) ÷ μ), inside it by the levels each tier buys (an offer that buys no level: its first tier). */
function providerOffer(L: readonly Tier[], offers: readonly number[][], m: MarketWork, mu: number, row: number[]): number {
  const gains: number[] = [];
  const parts: number[][] = [];
  let best = -Infinity;
  for (const idx of offers) {
    const hrs = zeros(L.length);
    const G = offerGain(L, idx, m, hrs);
    if (!hrs.some((x) => x > 0)) hrs[idx[0]] = 1;
    gains.push(G);
    parts.push(hrs);
    if (G > best) best = G;
  }
  let z = 0;
  for (const G of gains) z += Math.exp((G - best) / mu);
  parts.forEach((hrs, j) => {
    const w = Math.exp((gains[j] - best) / mu) / z;
    for (let k = 0; k < L.length; k++) row[k] += w * hrs[k];
  });
  return best;
}

/** The outside option ("all by hand") as one more provider: its placeholder lineup, and `acc` with it appended (access 1),
 *  cached on the array's identity so the choice sets stay memoised. */
const BY_HAND: readonly Tier[] = [{ a: 0, price: 0, cost: 0, lev: 0, gate: 0 }];
const accXMemo = new WeakMap<readonly number[], number[]>();
function withByHand(acc: readonly number[]): number[] {
  let x = accXMemo.get(acc);
  if (!x || x.length !== acc.length + 1) accXMemo.set(acc, (x = [...acc, 1]));
  return x;
}

/**
 * The choice of one market's buyers in one sector and region (see the header). `lineups[i]` provider i's tiers (empty: not
 * serving), `brand[i]` its brand weight, `acc[i]` the share of the region's buyers who can buy from it at all (export
 * controls, data rules, procurement, and the A8 reach), `m` the market's buyers. RD-P03 (DD-02): `groups[i][k]` (optional)
 * puts provider i's tier k in seller group g, each group its own offer sharing the provider's brand and access (a buyer who
 * can buy from the lab can buy each of its products); RF-P5: the provider is one nest, so a second product with the same
 * offer adds no share. MARKET-V4 V3: `sold[i][k]` (optional; absent = every tier) false leaves provider i's tier k out of
 * this market (a market sells only its own product: a small firm cannot buy the player's Enterprise, nor a large firm its
 * API). A provider with no tier on sale gets e = 0 but stays in the choice sets, so the sets (memoised on `acc`) are the
 * same for every market and its share is exactly as if it were absent.
 */
export function surplusChoice(lineups: readonly (readonly Tier[])[], brand: readonly number[], acc: readonly number[], m: MarketWork, groups?: readonly (readonly number[] | undefined)[], sold?: readonly (readonly boolean[] | undefined)[]): Choice {
  const n = lineups.length;
  const target = zeros(n);
  const tierW = lineups.map((L) => zeros(L.length));
  if (!(m.V > 0)) return { target, tierW, labs: 0 };
  const mu = BUY_THETA * m.V;
  const nX = n + 1;
  if (S.u.length < nX) S.u = new Float64Array(2 * nX), S.e = new Float64Array(2 * nX), S.sh = new Float64Array(2 * nX);
  const { u, e, sh } = S;
  let uMax = 0;
  for (let i = 0; i < n; i++) {
    u[i] = -Infinity;
    const L = lineups[i];
    if (!(acc[i] > 0 && brand[i] > 0 && L.length > 0)) continue;
    const offers = offersOf(L.length, groups?.[i], sold?.[i]);
    if (!offers.length) continue;
    u[i] = providerOffer(L, offers, m, mu, tierW[i]) / mu;
    if (u[i] > uMax) uMax = u[i];
  }
  u[n] = 0;
  for (let i = 0; i < n; i++) e[i] = u[i] === -Infinity ? 0 : brand[i] * Math.exp(u[i] - uMax);
  e[n] = Math.exp(-uMax);
  const brandX = [...brand, 1];
  const cs = choiceSets(withByHand(acc), [...lineups, BY_HAND], brandX);
  let tot = sharesFast(cs, e, u, brandX, sh, nX);
  if (Number.isNaN(tot)) tot = sharesPlain(cs, e, u, brandX, sh, nX);
  let labs = 0;
  for (let i = 0; i < n; i++) labs += sh[i];
  if (labs > 0) for (let i = 0; i < n; i++) target[i] = sh[i] / labs;
  return { target, tierW, labs: tot > 0 ? labs / tot : 0 };
}

/**
 * One sector's choice from its markets' choices (`w` the market's share of the work; weights sum 1): target and the labs'
 * share are the weighted sums; a provider's tier split is its markets' splits weighted by its hours there (by the market
 * weights where no market buys from it). A single part is returned as is.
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
