// GUARDS: MARKET-V4 rule 7, "a preview equals what then happens over its year, buyers moving included". The Products screen's
// previews (worldfx/marketView.ts editDelta, productView.ts previewDeployments) are the year's mean with customer stocks, paid
// shares, list prices and AI-work adoption moving toward their targets. Two parts, no played game:
//   A  the formula is the tick's: a stock moved by the tick's own daily step (mix.ts advanceCustomers) on fixed targets has the
//      mean the preview uses (yearMeanBuyers / yearMeanPrices); each market's AI work by level, moved by the tick's step
//      (adoption.ts stepCohorts) from half its targets, has the preview's year mean (meanCohorts); a no-time preview is
//      tomorrow's market; the card's readouts are one unit each (price per work-hour x work done = revenue).
//   B  paper calculations on constructed edits, whose year outcome is known exactly:
//      - the same model at half the serving cost (rule 1): the going-rate price does not read own cost, so no buyer moves:
//        the year's revenue is unchanged, serving need falls (by at most half: only the main model is cheaper), and profit
//        rises by exactly the compute saved x the rental;
//      - a better model at the same cost (rule 2), paired arms on one state: the year mean of its buyers is above the one
//        without the edit (buyers move toward it), and it does more work and earns more over the year.
// COST: ~3 CPU-s (365 stock steps on one fixture, 365 adoption steps of its ~100 markets, a handful of market evaluations). No tick, no bot, no played game.
// TIER: quick.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { CHIP_HOURS_PER_YEAR } from '../../src/data/v2/workTypes';
import { advanceCustomers, marketSeg, worldMix, yearMeanBuyers, yearMeanFrac, yearMeanPrices } from '../../src/engine/v2/worldfx/mix';
import { revenueReadout } from '../../src/engine/v2/worldfx/revenue';
import { editDelta, productCardView } from '../../src/engine/v2/worldfx/marketView';
import { marketBase, previewDeployments } from '../../src/engine/v2/worldfx/productView';
import { serveDollarsPerHour } from '../../src/engine/v2/worldfx/serving';
import { bassOf, cohortShare, meanCohorts, scaledCohorts, stepCohorts } from '../../src/engine/v2/worldfx/adoption';
import { worldTechEffects } from '../../src/engine/v2/worldfx/techEffects';
import { adoptionRoom } from '../../src/engine/v2/worldfx/use';
import { REGIONS, REGION_SCALE, SECTORS } from '../../src/data/v2/sectors';
import { BUYER_GROUP_IDS } from '../../src/data/v2/market';
import type { GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const RAW = readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8');
/** The US Software small firms' market (the API's buyers): its customer stock. */
const SEG = marketSeg('SOFT', 'small');
const fresh = (): GameStateV2 => {
  const s = deserialize(RAW);
  s.player.policies.upgradeToNewest = false;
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
    trace.cust.push(t.world.fx.cust.US[SEG].player ?? 0);
    trace.paid.push(t.world.fx.paid.US.player ?? 0);
    trace.going.push(t.world.fx.going!.SOFT!.player[goingKey]);
    advanceCustomers(t, mix, 1 / 365, rd.served);
  }
  const buyers = yearMeanBuyers(s, mix, 1, rd.served);
  const prices = yearMeanPrices(s, mix, 1);
  const pairs: [string, number, number, number][] = [
    ['customer stock (US software, small firms)', meanOf(trace.cust), buyers.cust.US[SEG].player ?? 0, Math.abs(s.world.fx.cust.US[SEG].player - (rd.served.sec.US[SEG]?.[pi] ?? mix.sec.US.SOFT.mk.small!.target[pi]))],
    ['paid share (US Chat)', meanOf(trace.paid), buyers.paid.US.player, Math.abs(s.world.fx.paid.US.player - mix.consumer.US.paidTarget[pi])],
    ['list price (software, API tier)', meanOf(trace.going), prices.going!.SOFT!.player[goingKey], Math.abs(going0[goingKey] - mix.going.SOFT.target[pi][mix.going.SOFT.key[pi].indexOf(goingKey)])],
  ];
  for (const [what, tickMean, preview, range] of pairs) {
    // Within 1% of the stock's movement over the year (the daily step is (1 − dt/τ)^t, the preview's e^(−t/τ)).
    check(Math.abs(tickMean - preview) <= 0.01 * Math.max(range, 1e-9) + 1e-9, `A ${what}: the tick's 365 daily steps average ${tickMean.toFixed(4)}, the preview ${preview.toFixed(4)}`, `movement ${range.toFixed(4)}`);
  }
  // Adoption: every market's groups at half their stored adoption, its targets and speed held.
  const eff = worldTechEffects(s);
  let markets = 0;
  let worst = 0;
  let move = 0;
  for (const r of REGIONS) for (const def of SECTORS) for (const g of BUYER_GROUP_IDS) {
    const st = s.world.sectors[r][def.id];
    const x = mix.sec[r][def.id].mk[g];
    if (!x || !st.cohorts[g]) continue;
    const room = adoptionRoom(st.R, REGION_SCALE[r].adopt);
    const physW = def.tasks.PHYS ?? 0;
    const { p, q } = bassOf(eff, def, r, st, x);
    let co = scaledCohorts(st.cohorts[g]!, 0.5);
    const preview = cohortShare(meanCohorts(co, x.lv, room, p, q, 365), physW);
    const a0 = cohortShare(co, physW);
    let sum = 0;
    for (let k = 0; k < 365; k++) {
      sum += cohortShare(co, physW);
      co = stepCohorts(co, x.lv, room, p, q, 1 / 365);
    }
    if (!(a0 > 0)) continue;
    markets++;
    worst = Math.max(worst, rel(preview, sum / 365));
    move = Math.max(move, cohortShare(co, physW) / a0 - 1);
  }
  check(markets > 0 && worst < 1e-9 && move > 0.5, `A AI work by level (every market from half its targets): the tick's 365 daily steps average the preview's year mean`,
    `${markets} markets, worst relative gap ${worst.toExponential(1)}; the share AI does grows up to +${(move * 100).toFixed(0)}% over the year`);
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

// ───────── B: paper calculations on constructed edits ─────────
const tco = (serveDollarsPerHour(fresh()) * CHIP_HOURS_PER_YEAR) / 1e9; // $B per H100e-year at the rental rate (marketView)
/** A copy of the API's model with `dG` more skill in every domain and its serving FLOP x `k`, as a new ready version. */
function withModel(s: GameStateV2, dG: number, k: number): string {
  const api = s.player.deployments.find((x) => x.channel === 'api' && x.status !== 'withdrawn')!;
  const v0 = s.player.models.versions.find((v) => v.id === api.versionId)!;
  const nv = structuredClone(v0) as ModelVersion & { domainDg?: Record<string, number> };
  nv.id = 'VTEST';
  nv.name = 'Test';
  nv.status = 'ready';
  nv.G += dG;
  nv.fpt *= k;
  nv.domainDg = { ...(nv.domainDg ?? {}) };
  for (const d of DOMAIN_IDS) nv.domainDg[d] = (nv.domainDg[d] ?? 0) + dG;
  s.player.models.versions.push(nv);
  return api.id;
}
{
  // Half the serving cost: revenue unchanged, need halves, profit = the compute saved x the rental (per year).
  const s = fresh();
  const id = withModel(s, 0, 0.5);
  const base = marketBase(s);
  const before = base.reads.get(id)!;
  const dl = editDelta(s, id, { versionId: 'VTEST' }, base);
  const saved = -dl.product.need * tco; // the year's serving cost saved, $B
  check(Math.abs(dl.product.revenue) <= 0.01 * before.revenue, 'B half the serving cost: the year revenue is unchanged (no buyer moves: the price does not read own cost)', `Δrevenue ${dl.product.revenue.toFixed(4)} of ${before.revenue.toFixed(3)} $B`);
  // Both sides of the preview are year means, so the need it halves is the year's without the edit (after − change).
  const needYear = dl.after.need - dl.product.need;
  // Only the main model is halved; the lineup's cheaper tiers keep their cost, so need falls by at most half.
  check(dl.after.need < needYear && dl.after.need >= 0.5 * needYear * 0.999, 'B half the serving cost: the year’s serving need falls, by at most half (only the main model is cheaper)', `${Math.round(dl.after.need)} of ${Math.round(needYear)} H100e`);
  check(saved > 0 && rel(dl.product.profit, saved) <= 0.02, 'B half the serving cost: profit rises by the compute saved x the rental', `${dl.product.profit.toFixed(4)} vs ${saved.toFixed(4)} $B`);
}
{
  // A better model at the same cost (rule 2), paired arms on the same state: over the year the preview's buyers of the
  // product rise toward the better model's higher target (the customer stock's year mean with the edit is above the one without),
  // and the product does more work and earns more over the year.
  const s = fresh();
  const id = withModel(s, 0.3, 1);
  const base = marketBase(s);
  const edited = structuredClone(s);
  edited.player.deployments.find((x) => x.id === id)!.versionId = 'VTEST';
  const mixE = worldMix(edited);
  const meanCust = (st: GameStateV2, m: ReturnType<typeof worldMix>) => yearMeanBuyers(st, m, 1, revenueReadout(st, m).served).cust.US[SEG].player ?? 0;
  const without = meanCust(s, base.mix);
  const withE = meanCust(edited, mixE);
  check(withE > without, 'B a better model at the same cost: over the year its buyers move toward it (US software small firms customer stock, year mean)', `${withE.toFixed(4)} with the edit vs ${without.toFixed(4)} without`);
  const dl = editDelta(s, id, { versionId: 'VTEST' }, base);
  check(dl.product.hours > 0 && dl.product.revenue > 0, 'B a better model at the same cost: more work done and more revenue over the year', `Δwork ${(dl.product.hours / 1e9).toFixed(3)}B h, Δrevenue ${dl.product.revenue.toFixed(3)} $B`);
}
finish('previewYear');
