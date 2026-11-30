// MARKET-V4 "What 'works' means": the seven rules of the market as cheap checks (task T). Guards: that the business
// market behaves the way the design says it must, whatever the tuning: a cheaper-to-serve model never loses profit, a
// better model gains, easy hours sell near cost and the leader at a moderate price, every readout is in one unit, AI
// work stays inside the work there is, use grows with capability, and the preview equals the outcome. It does not guard
// any fitted number (calibration lives in calreport.ts).
// Cases: small hand-built markets (worldfx/prices.ts going rates + worldfx/choice.ts buyers, 3 labs) and the day-0 / day-400
// / day-900 fixtures, never a played game: a "settled" market is the fixture with its stocks (listed prices, customers,
// the AI share A) put at their targets (settle), computed in one pass, no ticks.
// Cost: no sim; about 20 CPU-s (fixtures read, a handful of worldMix / revenueReadout calls). Tier: quick (and full).
//   R1  a cost cut never lowers the seller's profit once prices settle, a dearer cost never raises it (hand-built + fixture)
//   R2  a better model at the same cost raises long-run profit, price and customers (hand-built + fixture)
//   R3  easy hours sell to cheap tiers near cost; a clearly better lab takes more buyers at a moderate price; own cost a floor
//   R4  units: serving need = work-hours × compute-hours per work-hour ÷ CHIP_HOURS_PER_YEAR; spend = work-hours × price;
//       Chat cost = subscribers × allowance (the mix and revenue readouts add no unlike hours)
//   R5  AI work-hours ≤ the sector's work-hours (E0 × FTE hours); spend ≤ their value (fixtures + an extreme case)
//   R6  shape: capability up → AI work-hours, business spend and tokens up, tokens faster than person-hours of use
//   R7  the preview equals the outcome: TODO (B7's year-long preview is not merged here yet)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { CONSUMER_MKT, GOING_MARKUP, PRICE_FLOOR } from '../../src/data/v2/serving';
import { CHIP_HOURS_PER_YEAR, FTE_HOURS_PER_YEAR } from '../../src/data/v2/workTypes';
import { levelValueG } from '../../src/data/v2/market';
import { SECTORS } from '../../src/data/v2/sectors';
import { deserialize } from '../../src/engine/v2/core/save';
import { applyEdit } from '../../src/engine/v2/models/productOps';
import { monitorOverhead } from '../../src/engine/v2/models/products';
import { productSafeguardOverhead } from '../../src/engine/v2/safety/safeguards';
import { offerHoursIn, ratioChoice, type MarketWork, type Tier } from '../../src/engine/v2/worldfx/choice';
import { levelOfCover, levelQuantile } from '../../src/engine/v2/worldfx/levels';
import { worldMix } from '../../src/engine/v2/worldfx/mix';
import { goingRateTargets, type PriceSeller } from '../../src/engine/v2/worldfx/prices';
import { productReadouts } from '../../src/engine/v2/worldfx/productView';
import { workBilling } from '../../src/engine/v2/worldfx/readouts';
import { revenueReadout, sectorSpendParts } from '../../src/engine/v2/worldfx/revenue';
import { serveDollarsPerHour, wagePerHour } from '../../src/engine/v2/worldfx/serving';
import type { Deployment, GameStateV2, ModelVersion, RegionId } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const REGIONS: RegionId[] = ['US', 'CN', 'ROW'];
const fixture = (d: number) => deserialize(readFileSync(join(FIXTURE_DIR, `day${d}.json`), 'utf8'));
const prod = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch && d.status !== 'withdrawn');
const near = (a: number, b: number, rel = 1e-6) => Math.abs(a - b) <= rel * Math.max(1e-9, Math.abs(a), Math.abs(b));
const f3 = (x: number) => x.toFixed(3);

// ───────────────────────── hand-built markets ─────────────────────────
// A market of labs (each a set of tiers: coverage a, serving cost per work-hour) in one sector: the going rate prices
// every closed lab's tiers (prices.ts, as mix.ts does), clamped at the floor (cost × PRICE_FLOOR) and the cap (the value of
// an hour at the tier's level), and the buyers choose (choice.ts). The work is H hours; V the median hour's value.
interface Lab { tiers: Tier[] }
const V = 40; // $ the median hour is worth (a wage)
const G = 1.3; // value per OOM of level (a sector's levelValueG)
const H = 1e9; // the market's AI work-hours a year (fixed here: the rules below are about who gets them and at what price)
const MW: MarketWork = { V, g: G };
const tier = (a: number, cost: number): Tier => ({ a, cost, price: NaN });
interface Settled { price: number[][]; share: number[]; tierW: number[][]; profit: number[]; hours: number[]; target: number[][] }
function settleMarket(labs: readonly Lab[]): Settled {
  const sellers: PriceSeller[] = labs.map((l, i) => ({ lab: `L${i}`, closed: true, tiers: l.tiers.map((t) => ({ a: t.a, cost: t.cost })) }));
  const target = goingRateTargets(sellers, GOING_MARKUP);
  const price = labs.map((l, i) => l.tiers.map((t, k) => {
    const cap = V * Math.pow(G, levelOfCover(t.a));
    return Math.max(t.cost * PRICE_FLOOR, Math.min(Number.isFinite(target[i][k]) ? target[i][k] : cap, cap));
  }));
  const lineups = labs.map((l, i) => l.tiers.map((t, k): Tier => ({ a: t.a, cost: t.cost, price: price[i][k] })));
  const ch = ratioChoice(lineups, labs.map(() => 1), labs.map(() => 1), MW);
  const hours = ch.target.map((x) => x * H);
  const profit = labs.map((l, i) => l.tiers.reduce((a, t, k) => a + hours[i] * ch.tierW[i][k] * (price[i][k] - t.cost), 0));
  return { price, share: ch.target, tierW: ch.tierW, profit, hours, target };
}
/** Hours-weighted mean price per work-hour of lab i. */
const meanPrice = (m: Settled, i: number) => m.price[i].reduce((a, p, k) => a + p * m.tierW[i][k], 0);
// Three labs: A (the lab under test), B (a close rival), C (a weaker, cheaper one); each sells a cheap small tier and a main model.
const LABS: Lab[] = [
  { tiers: [tier(0.15, 0.02), tier(0.6, 1.0)] },
  { tiers: [tier(0.15, 0.025), tier(0.5, 1.1)] },
  { tiers: [tier(0.15, 0.03), tier(0.3, 0.5)] },
];
const withA = (f: (t: Tier) => Tier): Lab[] => LABS.map((l, i) => (i === 0 ? { tiers: l.tiers.map(f) } : l));

// R1 on the hand-built market: A's costs × 0.5 / × 2 (every tier), prices settled (the going rates are the market's own).
{
  const base = settleMarket(LABS);
  const cut = settleMarket(withA((t) => tier(t.a, t.cost * 0.5)));
  const dear = settleMarket(withA((t) => tier(t.a, t.cost * 2)));
  check(cut.profit[0] >= base.profit[0] * (1 - 1e-9) && cut.profit[0] > 0,
    'R1a hand-built market: the same lab at half the serving cost earns at least as much once prices settle',
    `profit ${f3(base.profit[0] / 1e9)} → ${f3(cut.profit[0] / 1e9)} $B; main price ${f3(base.price[0][1])} → ${f3(cut.price[0][1])}; share ${f3(base.share[0])} → ${f3(cut.share[0])}`);
  check(dear.profit[0] <= base.profit[0] * (1 + 1e-9),
    'R1b hand-built market: the same lab at double the serving cost never earns more',
    `profit ${f3(base.profit[0] / 1e9)} → ${f3(dear.profit[0] / 1e9)} $B; main price ${f3(base.price[0][1])} → ${f3(dear.price[0][1])}; share ${f3(base.share[0])} → ${f3(dear.share[0])}`);
}

// ───────────────────────── fixtures: swap a model and let the market settle ─────────────────────────
/** Put every stock at its target in one pass: listed prices (fx.going, fx.planP), customer stocks and paid shares (fx.cust,
 *  fx.paid: absent stocks start at their targets), and each sector's AI share A at its target A* (A* reads no A). */
function settle(s: GameStateV2): GameStateV2 {
  const fx = s.world.fx;
  delete fx.going;
  delete fx.planP;
  delete (fx as { paid?: unknown }).paid;
  fx.cust = { US: {}, CN: {}, ROW: {} };
  const mix = worldMix(s);
  for (const r of REGIONS) for (const def of SECTORS) s.world.sectors[r][def.id].A = mix.sec[r][def.id].Astar;
  return s;
}
/** A copy of the state with the main model of the player's API and Enterprise products replaced by a copy of it: +dG OOM in
 *  every domain, serving FLOP per token × k (the same model, cheaper or dearer to serve; a better one). */
function swapped(s0: GameStateV2, dG: number, k: number): GameStateV2 {
  const s = structuredClone(s0);
  s.player.policies.upgradeToNewest = false;
  s.player.policies.autoCheapTier = false;
  const api = prod(s, 'api')!;
  const v0 = s.player.models.versions.find((v) => v.id === api.versionId)!;
  const nv = JSON.parse(JSON.stringify(v0)) as ModelVersion & { domainDg?: Partial<Record<(typeof DOMAIN_IDS)[number], number>> };
  nv.id = 'VTEST';
  nv.name = `TEST(+${dG} OOM, cost x${k})`;
  nv.status = 'ready';
  nv.G += dG;
  nv.fpt *= k;
  nv.domainDg = { ...(nv.domainDg ?? {}) };
  for (const d of DOMAIN_IDS) nv.domainDg[d] = (nv.domainDg[d] ?? 0) + dG;
  s.player.models.versions.push(nv);
  for (const ch of ['api', 'enterprise'] as const) {
    const d = prod(s, ch);
    if (!d) continue;
    const why = applyEdit(s, undefined, d, { versionId: 'VTEST' });
    if (why) throw new Error(`${ch}: ${why}`);
  }
  return s;
}
interface Biz { profit: number; revenue: number; hours: number; price: number; share: number; mainPrice: number; mainCost: number }
/** The player's business (API + Enterprise + Vetted) in a state: profit and revenue ($B/yr), AI work-hours it is asked for,
 *  its hours-weighted price per work-hour, its share of the sectors' work (hours ÷ all providers' hours), and the US Software
 *  main tier's price and cost per work-hour. */
function business(s: GameStateV2): Biz {
  const mix = worldMix(s);
  const rd = revenueReadout(s, mix);
  const reads = productReadouts(s, mix, rd);
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  let profit = 0;
  let revenue = 0;
  for (const x of reads.values()) if (x.channel !== 'consumer') { profit += x.revenue - x.runCost; revenue += x.revenue; }
  let hours = 0;
  let all = 0;
  let spend = 0;
  for (const r of REGIONS) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    hours += m.work[pi] ?? 0;
    spend += (m.work[pi] ?? 0) * (m.prices[pi] ?? 0);
    all += m.work.reduce((a, b) => a + b, 0);
  }
  const us = mix.sec.US.SOFT;
  return { profit, revenue, hours, price: hours > 0 ? spend / hours : 0, share: all > 0 ? hours / all : 0, mainPrice: us.tiers.price[pi]?.[0] ?? 0, mainCost: us.tiers.offers[pi]?.[0]?.cost ?? 0 };
}

const D400 = fixture(400);
const base400 = business(settle(structuredClone(D400)));
{
  const cut = business(settle(swapped(D400, 0, 0.5)));
  const dear = business(settle(swapped(D400, 0, 2)));
  const tol = 1e-6 * Math.max(1, Math.abs(base400.profit));
  check(cut.profit >= base400.profit - tol,
    'R1a day 400, settled: the same model at half the serving cost never lowers the business profit',
    `profit ${f3(base400.profit)} → ${f3(cut.profit)} $B/yr; main price $${f3(base400.mainPrice)} → $${f3(cut.mainPrice)} (cost $${f3(base400.mainCost)} → $${f3(cut.mainCost)}); hours ${(base400.hours / 1e9).toFixed(2)}B → ${(cut.hours / 1e9).toFixed(2)}B`);
  check(dear.profit <= base400.profit + tol,
    'R1b day 400, settled: the same model at double the serving cost never raises the business profit',
    `profit ${f3(base400.profit)} → ${f3(dear.profit)} $B/yr; main price $${f3(base400.mainPrice)} → $${f3(dear.mainPrice)} (cost $${f3(base400.mainCost)} → $${f3(dear.mainCost)}); hours ${(base400.hours / 1e9).toFixed(2)}B → ${(dear.hours / 1e9).toFixed(2)}B`);
  // R3 (own cost is only a floor): the list price follows the other labs' costs, not the seller's own. Cut the own cost and the
  // price does not move; raise it and the price rises only as far as the floor (cost × PRICE_FLOOR) takes it.
  check(near(cut.mainPrice, base400.mainPrice, 1e-9) && near(dear.mainPrice, Math.max(base400.mainPrice, PRICE_FLOOR * dear.mainCost), 1e-9),
    "R3 day 400, settled: the seller's own cost is only the floor of its price (halved cost: same price; doubled: the old price or the floor, whichever is higher)",
    `main price $${f3(base400.mainPrice)}; at half cost $${f3(cut.mainPrice)}; at double cost $${f3(dear.mainPrice)} (floor $${f3(PRICE_FLOOR * dear.mainCost)})`);
}

// ───────────────────────── R2 a better model at the same cost ─────────────────────────
{
  const hb = settleMarket(LABS);
  const better = settleMarket(LABS.map((l, i) => (i === 0 ? { tiers: [l.tiers[0], tier(0.7, l.tiers[1].cost)] } : l)));
  check(better.profit[0] > hb.profit[0] && meanPrice(better, 0) > meanPrice(hb, 0) && better.share[0] > hb.share[0],
    "R2 hand-built market: the same lab's main model better at the same cost earns more, at a higher price, with more buyers",
    `profit ${f3(hb.profit[0] / 1e9)} → ${f3(better.profit[0] / 1e9)} $B; mean price ${f3(meanPrice(hb, 0))} → ${f3(meanPrice(better, 0))}; share ${f3(hb.share[0])} → ${f3(better.share[0])}`);
  const b = business(settle(swapped(D400, 0.3, 1)));
  check(b.profit > base400.profit && b.mainPrice > base400.mainPrice && b.hours > base400.hours,
    'R2 day 400, settled: the same model +0.3 OOM at the same serving cost earns more, lists higher, and sells more work-hours',
    `profit ${f3(base400.profit)} → ${f3(b.profit)} $B/yr; main price $${f3(base400.mainPrice)} → $${f3(b.mainPrice)}; hours ${(base400.hours / 1e9).toFixed(2)}B → ${(b.hours / 1e9).toFixed(2)}B; share of work ${f3(base400.share)} → ${f3(b.share)}`);
}

// ───────────────────────── R3 who gets which hours, at what price ─────────────────────────
{
  const m = settleMarket(LABS);
  // Easy hours: the easiest tenth of the hours any of A's tiers can do goes to its cheap tier, at a small markup over cost.
  const lineA: Tier[] = LABS[0].tiers.map((t, k) => ({ a: t.a, cost: t.cost, price: m.price[0][k] }));
  const top = levelOfCover(Math.max(...lineA.map((t) => t.a)));
  const lo = levelQuantile(top, 0.1);
  const easy = offerHoursIn(lineA, [0, 1], MW, -Infinity, lo);
  const cheapShare = easy[0] / Math.max(1e-12, easy[0] + easy[1]);
  const markup = m.price[0][0] / lineA[0].cost;
  check(cheapShare >= 0.9 && markup < 2.5 && m.price[0][0] < 0.1 * m.price[0][1],
    'R3 hand-built market: the easiest tenth of the hours goes to the cheap tier, priced at a small markup over its cost and far below the main model',
    `cheap tier's part ${f3(cheapShare)}; price $${m.price[0][0].toFixed(3)} = ${markup.toFixed(2)} × cost; main model $${m.price[0][1].toFixed(3)}`);
  // A clearly better lab: A's main model covers 0.8 of the work, B's 0.5, C's 0.3, at similar costs.
  const lead = settleMarket([{ tiers: [tier(0.15, 0.02), tier(0.8, 1.0)] }, LABS[1], LABS[2]]);
  const valueA = V * Math.pow(G, levelOfCover(0.8));
  const rivalTopCost = Math.max(...LABS[1].tiers.map((t) => t.cost));
  check(lead.share[0] > 0.5 && lead.share[0] > lead.share[1] && lead.price[0][1] <= GOING_MARKUP * rivalTopCost * (1 + 1e-9) && lead.price[0][1] < 0.25 * valueA,
    "R3 hand-built market: a clearly better lab takes the most buyers at a moderate price (the going markup on the others' cost), not the value of the work",
    `share ${f3(lead.share[0])} (B ${f3(lead.share[1])}); price $${f3(lead.price[0][1])} vs the value of its hours $${f3(valueA)} and ${GOING_MARKUP} × the best rival's cost $${f3(GOING_MARKUP * rivalTopCost)}`);
  // Own cost is only a floor: the going-rate target never reads the seller's own cost.
  const sellers = (labs: readonly Lab[]): PriceSeller[] => labs.map((l, i) => ({ lab: `L${i}`, closed: true, tiers: l.tiers.map((t) => ({ a: t.a, cost: t.cost })) }));
  const t0 = goingRateTargets(sellers(LABS), GOING_MARKUP);
  const t1 = goingRateTargets(sellers(withA((t) => tier(t.a, t.cost * 7))), GOING_MARKUP);
  check(t0[0].every((x, k) => near(x, t1[0][k], 1e-12)),
    "R3 hand-built market: a seller's going-rate target does not read its own serving cost (cost × 7 leaves it unchanged)",
    `targets ${t0[0].map(f3).join(', ')} → ${t1[0].map(f3).join(', ')}`);
}

// ───────────────────────── R4 units ─────────────────────────
// The readouts and the revenue read one unit each: a business product's serving need is its work-hours × the compute-hours
// per work-hour ÷ CHIP_HOURS_PER_YEAR (× its monitor), its demand is work-hours × price per work-hour, Chat's serving need is
// its subscribers × the allowance. The mix's work-hours add up to A·E0·FTE hours and are not added to person-hours of use.
for (const d of [0, 400, 900]) {
  const s = fixture(d);
  const mix = worldMix(s);
  const rd = revenueReadout(s, mix);
  const rate = serveDollarsPerHour(s);
  let nBiz = 0;
  let nChat = 0;
  const bad: string[] = [];
  for (const x of rd.deps) {
    const dep = s.player.deployments.find((y) => y.id === x.id)!;
    const mon = 1 + monitorOverhead(s, dep) + productSafeguardOverhead(dep);
    if (x.channel === 'consumer') {
      nChat++;
      // subscribers × the allowance: the serving need of the paying users in dollars a month = subscribers × cost per subscriber-month
      const dollars = (x.needPaid! / mon) * (CHIP_HOURS_PER_YEAR / 12) * rate;
      const subCost = (x.subs ?? 0) * (x.subCost ?? 0);
      if (!(subCost > 0) || Math.abs(dollars / subCost - 1) > 0.005) bad.push(`chat need $${(dollars / 1e6).toFixed(1)}M/mo vs subscribers × cost $${(subCost / 1e6).toFixed(1)}M/mo`);
      if (!(x.subCost! <= CONSUMER_MKT.limits.subShare * x.subPrice! * (1 + 1e-9))) bad.push(`chat cost ${f3(x.subCost!)} above the allowance share ${f3(CONSUMER_MKT.limits.subShare * x.subPrice!)}`);
      continue;
    }
    nBiz++;
    const exp = ((x.hours * (x.costPerHour / rate)) / CHIP_HOURS_PER_YEAR) * mon; // work-hours × compute-hours per work-hour ÷ chip-hours a year
    // the need also holds the buyers taken in from capacity-short rivals into spare compute (spillIn work-hours, same unit)
    const spillFrac = x.hours > 0 ? x.spillIn.hours / x.hours : 0;
    if (!(x.needH100e >= exp * (1 - 1e-9) && x.needH100e <= exp * (1 + 2 * spillFrac + 1e-9))) bad.push(`${x.channel} need ${x.needH100e.toFixed(0)} vs hours × hph ÷ chip-hours ${exp.toFixed(0)} (spill ${(spillFrac * 100).toFixed(1)}%)`);
    if (spillFrac === 0 && !near(x.needH100e, exp, 1e-9)) bad.push(`${x.channel} need ${x.needH100e} != ${exp}`);
    if (!near(x.demand * 1e9, x.hours * x.pricePerHour, 1e-9)) bad.push(`${x.channel} demand ${x.demand}B != work-hours × price`);
  }
  // the mix: Σ providers' AI work-hours = A·E0·FTE hours per cell; spend = Σ work × price; the world's totals are those sums
  let cells = 0;
  let sumHours = 0;
  let sumSpend = 0;
  for (const r of REGIONS) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    const m = mix.sec[r][def.id];
    const p = sectorSpendParts(mix, r, def.id);
    const work = m.work.reduce((a, b) => a + b, 0);
    cells++;
    sumHours += work;
    sumSpend += p.spend;
    if (!near(work, st.A * st.E0 * FTE_HOURS_PER_YEAR, 1e-9) || !near(p.workHours, work, 1e-12)) bad.push(`${r}/${def.id} work ${work} != A·E0·FTE ${st.A * st.E0 * FTE_HOURS_PER_YEAR}`);
    if (!near(p.spend * 1e9, m.work.reduce((a, w, i) => a + w * m.prices[i], 0), 1e-12)) bad.push(`${r}/${def.id} spend != Σ work × price`);
  }
  const bil = workBilling(s, mix).world;
  const spendRd = REGIONS.reduce((a, r) => a + rd.marketSpend[r], 0);
  // marketSpend is the spend as served: it equals the mix's where no seller is short of serving compute (B6 rations the rest at the receivers' prices)
  const rationed = Object.values(rd.cutRev).some((x) => x > 0) || rd.turnedAway.dollars > 0;
  const spillRev = Object.values(rd.spillRev).reduce((a, b) => a + b, 0);
  if (!near(bil.ai, sumHours, 1e-9) || !near(bil.spendWork, sumSpend, 1e-9) || (rationed ? spendRd > sumSpend + spillRev : !near(spendRd, sumSpend, 1e-9))) bad.push(`world readout: work-hours ${bil.ai} vs Σ ${sumHours}, spend ${bil.spendWork} / ${spendRd} vs ${sumSpend}`);
  check(nBiz >= 2 && nChat >= 1 && cells > 0 && bad.length === 0,
    `R4 day ${d}: serving need = work-hours × compute-hours per work-hour ÷ chip-hours a year, spend = work-hours × price, Chat cost = subscribers × allowance, the mix's work-hours = A·E0·FTE (no readout adds unlike hours)`,
    bad.length ? bad.slice(0, 3).join('; ') : `${nBiz} business products, ${nChat} chat product, ${cells} sector × region cells; AI work-hours ${(bil.ai / 1e9).toFixed(1)}B, spend $${bil.spendWork.toFixed(1)}B, person-hours of use ${(bil.person / 1e9).toFixed(0)}B (kept apart)`);
}

// ───────────────────────── R5 AI work within the work there is ─────────────────────────
// Every sector × region: AI work-hours ≤ E0·FTE hours and the spend on them ≤ that many hours at the value of an hour at the
// best tier's level (wage × g^level). The extreme case: a model +6 OOM better and 1000× cheaper to serve, no friction anywhere.
function workLimits(s: GameStateV2): { bad: string[]; cells: number; maxShare: number; maxSpend: number } {
  const mix = worldMix(s);
  const out = { bad: [] as string[], cells: 0, maxShare: 0, maxSpend: 0 };
  for (const r of REGIONS) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    const m = mix.sec[r][def.id];
    const p = sectorSpendParts(mix, r, def.id);
    const H0 = st.E0 * FTE_HOURS_PER_YEAR;
    let aTop = 0;
    for (const L of m.tiers.offers) for (const o of L) aTop = Math.max(aTop, o.a);
    const value = (H0 * wagePerHour(def.id, r) * Math.max(1, Math.pow(levelValueG(def.id), levelOfCover(aTop)))) / 1e9;
    const hr = p.workHours / H0;
    const sr = p.spend / value;
    out.cells++;
    out.maxShare = Math.max(out.maxShare, hr);
    out.maxSpend = Math.max(out.maxSpend, sr);
    if (!(hr <= 1 + 1e-9) || !(sr <= 1 + 1e-9) || !(m.Astar <= 1 + 1e-9)) out.bad.push(`${r}/${def.id} hours ${hr.toFixed(3)} spend ${sr.toFixed(3)} A* ${m.Astar.toFixed(3)}`);
  }
  return out;
}
{
  for (const d of [0, 400, 900]) {
    const w = workLimits(fixture(d));
    check(w.cells > 0 && w.bad.length === 0, `R5 day ${d}: AI work-hours ≤ E0·FTE hours and their spend ≤ their value in every sector and region`,
      w.bad.length ? w.bad.slice(0, 3).join('; ') : `${w.cells} cells; largest AI share of a sector's work ${f3(w.maxShare)}, spend ÷ value ${f3(w.maxSpend)}`);
  }
  const base = workLimits(settle(structuredClone(D400)));
  const x = swapped(D400, 6, 0.001);
  for (const r of REGIONS) for (const def of SECTORS) {
    x.world.sectors[r][def.id].R = 0;
    x.world.sectors[r][def.id].W = 1;
  }
  const ext = workLimits(settle(x));
  check(ext.cells > 0 && ext.bad.length === 0 && ext.maxShare > 2 * base.maxShare,
    "R5 extreme case (day 400, the player's model +6 OOM and 1000× cheaper to serve, no friction, every worker using AI): AI work-hours still ≤ the work there is, spend ≤ its value",
    ext.bad.length ? ext.bad.slice(0, 3).join('; ') : `largest AI share of a sector's work ${f3(base.maxShare)} → ${f3(ext.maxShare)}, spend ÷ value ${f3(base.maxSpend)} → ${f3(ext.maxSpend)}`);
}

// ───────────────────────── R6 shape: capability up, use and spend up, tokens faster than people's hours ─────────────────────────
{
  const rows = [0, 400, 900].map((d) => {
    const s = fixture(d);
    const b = workBilling(s, worldMix(s));
    return { d, G: Math.max(...s.player.models.versions.map((v) => v.G)), ai: b.world.ai, spend: b.world.spendWork, tok: b.world.tokWork + b.consumerTokens, person: b.world.person };
  });
  const up = (f: (x: (typeof rows)[number]) => number) => rows.every((r, i) => i === 0 || f(r) > f(rows[i - 1]));
  const faster = rows.every((r, i) => i === 0 || r.tok / rows[i - 1].tok > r.person / rows[i - 1].person);
  const line = rows.map((r) => `day ${r.d}: G ${r.G.toFixed(2)}, AI work-hours ${(r.ai / 1e9).toFixed(1)}B, spend $${r.spend.toFixed(1)}B, tokens ${(r.tok / 1e12).toFixed(0)}T/day, person-hours ${(r.person / 1e9).toFixed(0)}B`).join(' | ');
  check(up((r) => r.G), 'R6 fixtures day 0 / 400 / 900 are in capability order (the best model rises)', line);
  check(up((r) => r.ai) && up((r) => r.spend), 'R6 as capability rises across the fixtures, AI work-hours and business spend grow', line);
  check(faster, 'R6 as capability rises across the fixtures, tokens grow faster than person-hours of use', line);
  // the same on one world: the player's model +0 / +0.3 / +0.6 OOM at the same cost (settled): its work-hours and spend rise, tokens
  // with them, while person-hours of use stay (they set no demand)
  const sw = [0, 0.3, 0.6].map((dG) => {
    const s = settle(swapped(D400, dG, 1));
    const b = workBilling(s, worldMix(s));
    return { dG, biz: business(s), tok: b.world.tokWork, person: b.world.person };
  });
  const spendOf = (x: (typeof sw)[number]) => x.biz.price * x.biz.hours;
  const mono = sw.every((x, i) => i === 0 || (x.biz.hours > sw[i - 1].biz.hours && spendOf(x) > spendOf(sw[i - 1]) && x.tok > sw[i - 1].tok));
  check(mono && sw.every((x) => near(x.person, sw[0].person, 1e-12)),
    "R6 on one settled world, a better player model (+0 / +0.3 / +0.6 OOM) raises the player's work-hours, spend and the world's business tokens, and leaves person-hours of use unchanged",
    sw.map((x) => `+${x.dG}: hours ${(x.biz.hours / 1e9).toFixed(2)}B, spend $${(spendOf(x) / 1e9).toFixed(2)}B, tokens ${(x.tok / 1e12).toFixed(1)}T/day`).join(' | '));
}

// ───────────────────────── R7 the preview equals the outcome ─────────────────────────
// TODO(lead, after merging B7): B7 builds the year-long preview (marketView / productView editDelta over a year). Fill this in
// then: take the day-400 fixture, apply a model swap (as `swapped` above) and a price change, read the year-long preview, tick
// the same state for that year and check preview = outcome (buyers moving included), by product and in total, within the
// preview's own stated tolerance. Not implemented here on purpose: until B7 is merged there is nothing to call.
console.log('TODO  R7 the preview equals the outcome: not implemented (waits for B7)');

finish('marketRules');
