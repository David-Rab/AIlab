// Going-rate prices (design/MARKET-V4.md "Prices", B4). Owner: WS5. Pure: worldfx/mix.ts calls it once per sector (the
// tiers' levels and serving costs do not depend on the region) and applies the floor, the cap and the stance per region.
//
//   going cost  gc(ℓ) for a seller = the lower median, over the labs other than its own that can do an hour at level ℓ,
//               of each such lab's cheapest capable serving cost per work-hour (over all its providers' tiers of level
//               ≥ ℓ: the player's products and its open release are one lab); where none can, the cost of the other labs'
//               most capable tier (the cheapest of those at the top level).
//   target      a closed seller's tier in its lineup (a player product's own lineup; another lab's whole lineup): the
//               density-weighted mean of markup × gc over the hours the tier does there, above the lineup's next cheaper
//               capable tier and up to its own level (the hours a buyer of that lineup gets from it); a tier a cheaper one of
//               its lineup covers entirely sells no hours and is priced over every hour it can do.
// The target never reads the seller's own serving costs. Open-weight hosts and sellers with no other lab in the sector
// get NaN (mix.ts prices them).
import { LEVEL_AT, LEVEL_MASS, LEVEL_NODES, levelOfCover, nodeFrac, nodeRange } from './levels';

/** A tier's coverage of the sector's work and its serving cost per work-hour ($). */
export interface PricedTier { a: number; cost: number }
/** One provider: its lab, its tiers, whether it prices by the going rate (closed) and per tier its lineup (absent: one). */
export interface PriceSeller { lab: string; closed: boolean; tiers: readonly PricedTier[]; lineup?: readonly number[] }

/** A lab's cheapest capable cost per cell (Infinity: none of its tiers reaches it) and its most capable tier. */
interface LabCurve { cheap: Float64Array; topL: number; topCost: number }
function labCurves(sellers: readonly PriceSeller[], lev: readonly (readonly number[])[], labs: readonly string[]): LabCurve[] {
  const out = labs.map((): LabCurve => ({ cheap: new Float64Array(LEVEL_NODES).fill(Infinity), topL: -Infinity, topCost: Infinity }));
  sellers.forEach((p, i) => {
    const c = out[labs.indexOf(p.lab)];
    p.tiers.forEach((t, k) => {
      const L = lev[i][k];
      for (let n = 0; n < LEVEL_NODES && LEVEL_AT[n] <= L; n++) if (t.cost < c.cheap[n]) c.cheap[n] = t.cost;
      if (L > c.topL || (L === c.topL && t.cost < c.topCost)) (c.topL = L), (c.topCost = t.cost);
    });
  });
  return out;
}

/** The going cost per cell for the sellers of lab `own` (into `out`). */
function goingCurve(curves: readonly LabCurve[], own: number, out: Float64Array) {
  let fbL = -Infinity;
  let fb = NaN;
  curves.forEach((c, j) => {
    if (j !== own && (c.topL > fbL || (c.topL === fbL && c.topCost < fb))) (fbL = c.topL), (fb = c.topCost);
  });
  const vals: number[] = [];
  for (let n = 0; n < LEVEL_NODES; n++) {
    vals.length = 0;
    for (let j = 0; j < curves.length; j++) if (j !== own && curves[j].cheap[n] < Infinity) vals.push(curves[j].cheap[n]);
    vals.sort((x, y) => x - y);
    out[n] = vals.length ? vals[(vals.length - 1) >> 1] : fb;
  }
}

/** markup × the density-weighted mean of the going cost over the levels (lo, hi]. */
function meanOver(going: Float64Array, lo: number, hi: number, markup: number): number {
  let num = 0;
  let den = 0;
  const [n0, n1] = nodeRange(lo, hi);
  for (let n = n0; n <= n1; n++) {
    const w = LEVEL_MASS[n] * nodeFrac(n, lo, hi);
    if (w > 0) (num += w * going[n]), (den += w);
  }
  return markup * (den > 0 ? num / den : going[n1]);
}

/** One seller's targets per tier, lineup by lineup (cheapest serving cost first). */
function sellerTargets(p: PriceSeller, lev: readonly number[], going: Float64Array, markup: number, out: number[]) {
  const lineups = new Map<number, number[]>();
  p.tiers.forEach((_, k) => {
    const g = p.lineup?.[k] ?? 0;
    const a = lineups.get(g);
    if (a) a.push(k);
    else lineups.set(g, [k]);
  });
  for (const idx of lineups.values()) {
    idx.sort((x, y) => p.tiers[x].cost - p.tiers[y].cost || x - y);
    let Lc = -Infinity;
    for (const k of idx) {
      const L = lev[k];
      out[k] = meanOver(going, L > Lc ? Lc : -Infinity, L, markup);
      if (L > Lc) Lc = L;
    }
  }
}

/** Per provider and tier the going-rate target ($ per work-hour; NaN where the rule does not price it). */
export function goingRateTargets(sellers: readonly PriceSeller[], markup: number): number[][] {
  const lev = sellers.map((p) => p.tiers.map((t) => levelOfCover(t.a)));
  const labs = [...new Set(sellers.map((p) => p.lab))];
  const out = sellers.map((p) => p.tiers.map(() => NaN));
  if (labs.length < 2) return out;
  const curves = labCurves(sellers, lev, labs);
  const going = new Float64Array(LEVEL_NODES);
  labs.forEach((lab, own) => {
    let done = false;
    sellers.forEach((p, i) => {
      if (p.lab !== lab || !p.closed || !p.tiers.length) return;
      if (!done) goingCurve(curves, own, going), (done = true);
      sellerTargets(p, lev[i], going, markup, out[i]);
    });
  });
  return out;
}
