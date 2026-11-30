// GUARDS: MARKET-V4 rule 7, "a preview equals what then happens over its year, buyers moving included". The Products screen's
// previews (worldfx/marketView.ts editDelta, productView.ts previewDeployments) are the year's mean with customer stocks, paid
// shares, list prices and AI-work adoption moving toward their targets. Two checks:
//   A  the formula is the tick's: a stock moved daily by the tick's own step (mix.ts advanceCustomers) over 365 days has the
//      mean the preview uses (yearMeanBuyers / yearMeanPrices), and a no-time preview is tomorrow's market.
//      Also the card's readouts are one unit each: price per work-hour x work done is its revenue.
//   B  the preview against the simulated year, paired: the same fixture twice, one arm with the edit applied, the outside
//      world held fixed by running only the market's own systems (clock, revenue, worldDaily: no rival or frontier moves, no
//      compute or cost changes) and tokens per work-hour held at today's (BUSINESS_TOKENS.growthExp 0: they follow the
//      reference frontier by date, which a preview cannot forecast). The difference of the arms is the edit's year; the
//      preview's change is compared to it.
// COST: A: 365 stock steps on one fixture (~1 CPU-s). B: 3 arms × 365 days of three systems on the day-400 fixture (~10 CPU-s).
// TIER: quick (constructed paired arms; no bot, no played game).
// TOLERANCE (B): the preview's year change in revenue and in serving compute need within 15% of the simulated paired change,
//   in profit (their difference, so a small number) within 35%. Measured on day 400: revenue +7%, need -5%, profit +21%
//   (better model, same cost). The remaining gap: the preview holds each stock's target at its day-one value, while in the
//   year the targets move with the stocks (capacity-bound sellers' turned-away buyers re-route as shares shift, the
//   adoption target follows who buys); the preview is exact where targets do not move (A).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { tick } from '../../src/engine/v2/core/loop';
import { SYSTEMS } from '../../src/engine/v2/core/registry';
import { applyEdit } from '../../src/engine/v2/models/productOps';
import { BUSINESS_TOKENS } from '../../src/data/v2/serving';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { CHIP_HOURS_PER_YEAR } from '../../src/data/v2/workTypes';
import { advanceCustomers, worldMix, yearMeanBuyers, yearMeanFrac, yearMeanPrices } from '../../src/engine/v2/worldfx/mix';
import { revenueReadout } from '../../src/engine/v2/worldfx/revenue';
import { editDelta, productCardView } from '../../src/engine/v2/worldfx/marketView';
import { marketBase, previewDeployments } from '../../src/engine/v2/worldfx/productView';
import { serveDollarsPerHour } from '../../src/engine/v2/worldfx/serving';
import type { GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const RAW = readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8');
const fresh = (): GameStateV2 => {
  const s = deserialize(RAW);
  s.player.policies.upgradeToNewest = false;
  s.player.policies.autoCheapTier = false;
  return s;
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));

// ───────── A: the formula is the tick's ─────────
{
  const s = fresh();
  const mix = worldMix(s);
  const rd = revenueReadout(s, mix);
  const meanOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  check(yearMeanFrac(0)(0.65) === 0 && Math.abs(yearMeanFrac(1e6)(0.65) - 1) < 1e-5 && Math.abs(yearMeanFrac(1)(0.65) - (1 - 0.65 * (1 - Math.exp(-1 / 0.65)))) < 1e-12,
    'A the mean fraction is 0 for no time, 1 for ever, and 1 − (τ/T)(1 − e^(−T/τ)) between');
  // The tick's step on fixed targets (mix and served held: the tick recomputes them daily, the preview holds them), 365 days.
  const t = structuredClone(s);
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const going0 = t.world.fx.going!.SOFT!.player;
  const goingKey = Object.keys(going0)[0];
  const trace = { cust: [] as number[], paid: [] as number[], going: [] as number[] };
  for (let d = 0; d < 365; d++) {
    trace.cust.push(t.world.fx.cust.US.SOFT.player ?? 0);
    trace.paid.push(t.world.fx.paid.US.player ?? 0);
    trace.going.push(t.world.fx.going!.SOFT!.player[goingKey]);
    advanceCustomers(t, mix, 1 / 365, rd.served);
  }
  const buyers = yearMeanBuyers(s, mix, 1, rd.served);
  const prices = yearMeanPrices(s, mix, 1);
  const pairs: [string, number, number, number][] = [
    ['customer stock (US software)', meanOf(trace.cust), buyers.cust.US.SOFT.player ?? 0, Math.abs(s.world.fx.cust.US.SOFT.player - (rd.served.sec.US.SOFT?.[pi] ?? mix.sec.US.SOFT.target[pi]))],
    ['paid share (US Chat)', meanOf(trace.paid), buyers.paid.US.player, Math.abs(s.world.fx.paid.US.player - mix.consumer.US.paidTarget[pi])],
    ['list price (software, API tier)', meanOf(trace.going), prices.going!.SOFT!.player[goingKey], Math.abs(going0[goingKey] - mix.going.SOFT.target[pi][mix.going.SOFT.key[pi].indexOf(goingKey)])],
  ];
  for (const [what, tickMean, preview, range] of pairs) {
    // Within 1% of the stock's movement over the year (the daily step is (1 − dt/τ)^t, the preview's e^(−t/τ)).
    check(Math.abs(tickMean - preview) <= 0.01 * Math.max(range, 1e-9) + 1e-9, `A ${what}: the tick's 365 daily steps average ${tickMean.toFixed(4)}, the preview ${preview.toFixed(4)}`, `movement ${range.toFixed(4)}`);
  }
  const base = marketBase(s);
  const d = s.player.deployments.find((x) => x.channel === 'api' && x.status !== 'withdrawn')!;
  const tomorrow = previewDeployments(s, s.player.deployments, d.id, {}, base, 0);
  check(tomorrow.after?.revenue === base.reads.get(d.id)?.revenue && tomorrow.totalAfter === base.rd.total, 'A a preview of no time and no change is today\'s market, exactly');
  // The business card's readouts are one unit each: price per work-hour x work-hours done = revenue (the partner's part aside).
  const card = productCardView(s, d.id, base)!;
  const cardRevenue = (card.work!.avgPrice * card.work!.hours) / 1e9;
  check(card.work!.hours > 1e6 && card.work!.avgPrice > 0.01 && rel(cardRevenue, card.money.revenue) < 0.05, 'A the API card: price per work-hour x work done is its revenue',
    `${card.work!.avgPrice.toFixed(2)} per work-hour x ${(card.work!.hours / 1e9).toFixed(2)}B work-hours = ${cardRevenue.toFixed(2)}B vs revenue ${card.money.revenue.toFixed(2)}B`);
  const noop = previewDeployments(s, s.player.deployments, d.id, {}, base);
  check(rel(noop.totalAfter, noop.totalBefore) < 1e-9 && noop.years === 1, 'A a year\'s preview of no change has no change', `${noop.totalBefore.toFixed(4)} → ${noop.totalAfter.toFixed(4)}`);
}

// ───────── B: the preview against the simulated year ─────────
(BUSINESS_TOKENS as { growthExp: number }).growthExp = 0; // this process only
const MARKET_ONLY = SYSTEMS.map((x) => x.id).filter((id) => !['clock', 'revenue', 'worldDaily'].includes(id));
const tco = (serveDollarsPerHour(fresh()) * CHIP_HOURS_PER_YEAR) / 1e9;

interface Year { rev: number; need: number; profit: number }
/** A year of the market's own systems, the product's revenue, serving compute need and profit (revenue less the serving it
 *  uses, at the rental rate) averaged over the days. */
function simYear(s: GameStateV2, id: string): Year {
  const y = { rev: 0, need: 0, cost: 0 };
  for (let d = 0; d < 365; d++) {
    tick(s, { skip: MARKET_ONLY });
    const p = s.player.deployments.find((x) => x.id === id)!;
    y.rev += (p.revenueRate ?? 0) / 365;
    y.need += (p.needH100e ?? 0) / 365;
    y.cost += (Math.min(p.servedH100e ?? 0, p.needH100e ?? 0) * tco) / 365;
  }
  return { rev: y.rev, need: y.need, profit: y.rev - y.cost };
}

const arm0 = fresh();
const api = arm0.player.deployments.find((x) => x.channel === 'api' && x.status !== 'withdrawn')!;
/** A copy of the API's model with `dG` more skill in every domain and its serving cost × `k`, as a new ready version. */
function withModel(s: GameStateV2, dG: number, k: number): ModelVersion {
  const v0 = s.player.models.versions.find((v) => v.id === api.versionId)!;
  const nv = structuredClone(v0) as ModelVersion & { domainDg?: Record<string, number> };
  nv.id = 'VTEST';
  nv.name = 'Test';
  nv.status = 'ready';
  nv.G += dG;
  nv.fpt *= k;
  nv.domainDg = { ...(nv.domainDg ?? {}) };
  for (const d of DOMAIN_IDS) nv.domainDg[d] = (nv.domainDg[d] ?? 0) + dG;
  return nv;
}
const without = fresh();
without.player.models.versions.push(withModel(without, 0.3, 1));
const baseline = simYear(without, api.id);

for (const [what, dG, k] of [['a better model at the same cost (+0.3 OOM)', 0.3, 1], ['the same model at half the serving cost', 0, 0.5]] as const) {
  const withEdit = fresh();
  withEdit.player.models.versions.push(withModel(withEdit, dG, k));
  const preview = editDelta(withEdit, api.id, { versionId: 'VTEST' }).product;
  const why = applyEdit(withEdit, undefined, withEdit.player.deployments.find((x) => x.id === api.id)!, { versionId: 'VTEST' });
  check(!why, `B ${what}: the edit applies`, why ?? '');
  const sim = simYear(withEdit, api.id);
  const d = { rev: sim.rev - baseline.rev, need: sim.need - baseline.need, profit: sim.profit - baseline.profit };
  console.log(`  ${what}: preview Δrevenue ${preview.revenue.toFixed(3)}, Δneed ${Math.round(preview.need)}, Δprofit ${preview.profit.toFixed(3)} | simulated ${d.rev.toFixed(3)}, ${Math.round(d.need)}, ${d.profit.toFixed(3)}`);
  if (dG > 0) {
    check(rel(preview.revenue, d.rev) <= 0.15, `B ${what}: year change in revenue within 15% of the simulated paired year`, `${preview.revenue.toFixed(3)} vs ${d.rev.toFixed(3)} $B`);
    check(rel(preview.need, d.need) <= 0.15, `B ${what}: year change in serving compute need within 15%`, `${Math.round(preview.need)} vs ${Math.round(d.need)} H100e`);
    check(rel(preview.profit, d.profit) <= 0.35, `B ${what}: year change in profit within 35%`, `${preview.profit.toFixed(3)} vs ${d.profit.toFixed(3)} $B`);
  } else {
    // A pure cost cut leaves the offer as it is: no buyers move, the year's change is the saving (rule 1).
    check(preview.profit > 0 && d.profit > 0 && rel(preview.profit, d.profit) <= 0.15, `B ${what}: year change in profit, both positive, within 15%`, `${preview.profit.toFixed(3)} vs ${d.profit.toFixed(3)} $B`);
  }
}
finish('previewYear');
