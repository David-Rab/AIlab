// RefBot's data and continual-learning levers (DATA-TRAINING T7), constructed on the day-400 fixture, no ticks, no games.
// Guards: (1) a stream's share is set to exactly its useful cap share (never more, real action setStreamShare), re-set when the cap
// moves; (2) the data wall: a base whose tokens exceed the text stock queues a licence of the size that brings it back to one pass
// (read through the engine's stockOf), waits for delivery, then launches; no licence when the base fits, when the price is over the
// threshold share of the run's compute cost, or when cash is short (it accepts the repetition); it buys once per base.
// Why it matters: the bot must use the real levers sensibly, not a fixed 15% or a silent data wall. Cost: no sim, ~3 CPU-s. Tiers: quick, full.
//   npx tsx scripts/v2/botdata.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LICENCE } from '../../src/data/v2/dataAssets';
import { DEFAULT_REF } from '../../src/engine/v2/bots/settings';
import { refBaseData, refStreamShare } from '../../src/engine/v2/bots/ref';
import { deserialize } from '../../src/engine/v2/core/save';
import { engine } from '../../src/engine/v2/index';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { POOL_SHARE_RANGE, streamAskShare, streamSetShare, streamUsefulShare } from '../../src/engine/v2/models/runs';
import { deliverData, stockCtx, stockOf } from '../../src/engine/v2/production/data';
import { runwayOf } from '../../src/engine/v2/finance/runway';
import type { GameStateV2 } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const RAW = readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8');
const fresh = (): GameStateV2 => deserialize(RAW);
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const c = DEFAULT_REF;

// (1) the stream asks exactly its useful cap share.
{
  const s = fresh();
  const v = internalVersion(s)!;
  s.player.models.runs = [];
  s.player.models.stream = { versionId: v.id, startedDay: s.time.day, lastAuditDay: s.time.day, periodDay: s.time.day, flop: 0, poolShare: 0.15 };
  const useful = streamUsefulShare(s, v.id);
  check(useful > POOL_SHARE_RANGE[0] && useful < POOL_SHARE_RANGE[1] && Math.abs(useful - 0.15) > 0.005, 'stream: the day-400 cap share is inside the share range and not the old 15%', `useful ${(useful * 100).toFixed(2)}%`);
  refStreamShare(s, engine);
  check(near(streamSetShare(s), useful) && near(streamAskShare(s), useful), 'stream: the bot sets the share to exactly the useful cap share (asks it, no more)', `set ${(streamSetShare(s) * 100).toFixed(2)}%`);
  // the cap moves (a bigger base): the bot follows it
  s.player.models.bases.find((b) => b.id === v.baseId)!.params *= 1.5;
  const useful2 = streamUsefulShare(s, v.id);
  refStreamShare(s, engine);
  check(useful2 > useful && near(streamSetShare(s), Math.min(POOL_SHARE_RANGE[1], useful2)), 'stream: when the cap moves the bot follows it', `${(useful * 100).toFixed(2)}% -> ${(useful2 * 100).toFixed(2)}%`);
  const noStream = fresh();
  noStream.player.models.stream = undefined;
  refStreamShare(noStream, engine);
  check(noStream.player.models.stream === undefined, 'stream: without a stream the bot does nothing');
}

// (2) the data wall.
{
  const base = fresh();
  base.player.finance.cash = 1e5; // $B: cash is not the limit unless a case says so
  check(runwayOf(base).q >= c.dataLicenceRunwayQ, 'data: the rich state passes the runway rule', `runway ${runwayOf(base).q.toFixed(1)}q`);
  const ctx = stockCtx(base);
  const S = stockOf(base.player.dataPortfolio, ctx);
  const perT = (1 + ctx.kappa) * ctx.worth * 1e12;
  const pendingT = (s: GameStateV2) => (s.player.dataPortfolio.pending ?? []).reduce((a, d) => a + d.asset.tokensT, 0);
  const nDeals = (s: GameStateV2) => (s.player.dataPortfolio.pending ?? []).length;
  const tokens = 1.5 * S;
  const needT = (tokens - S) / perT;
  const priceB = needT * LICENCE.priceBPerT;

  const fits = structuredClone(base);
  check(refBaseData(fits, engine, c, 0.9 * S, 1e4) === true && pendingT(fits) === 0, 'data: a base that fits the stock launches at once and buys nothing');

  const buy = structuredClone(base);
  const cash0 = buy.player.finance.cash;
  const go = refBaseData(buy, engine, c, tokens, 1e4);
  check(go === false && Math.abs(pendingT(buy) - needT) <= 1e-6 * needT, 'data: a base over the stock queues a licence of the shortfall and waits', `bought ${pendingT(buy).toFixed(2)}T, shortfall ${needT.toFixed(2)}T`);
  check(near(cash0 - buy.player.finance.cash, priceB, 1e-6), 'data: it paid the licence price for those tokens', `$${(cash0 - buy.player.finance.cash).toFixed(1)}B`);
  check(refBaseData(buy, engine, c, tokens, 1e4) === false && Math.abs(pendingT(buy) - needT) <= 1e-6 * needT, 'data: while the licence is on its way it waits and does not buy again');
  const delivered = structuredClone(buy);
  delivered.time.day += 1e4; // past the delivery date
  deliverData(delivered);
  check(stockOf(delivered.player.dataPortfolio, stockCtx(delivered)) >= tokens * (1 - 1e-6), 'data: once delivered the stock holds the base (one pass)');
  check(refBaseData(delivered, engine, c, tokens, 1e4) === true, 'data: after the delivery it launches');
  check(refBaseData(delivered, engine, c, tokens * 3, 1e4) === true && pendingT(delivered) === 0, 'data: a bigger shortfall for the same base is accepted as repetition (one purchase per base)');

  const dear = structuredClone(base);
  check(refBaseData(dear, engine, c, tokens, (priceB / c.dataLicenceCostShare) * 0.99) === true && pendingT(dear) === 0, 'data: a licence dearer than the threshold share of the run cost is not bought (repetition accepted)', `threshold ${c.dataLicenceCostShare * 100}%`);
  const cheap = structuredClone(base);
  check(refBaseData(cheap, engine, c, tokens, (priceB / c.dataLicenceCostShare) * 1.01) === false && pendingT(cheap) > 0, 'data: just under the threshold it buys');

  const poor = structuredClone(base);
  poor.player.finance.cash = priceB * 0.5;
  check(refBaseData(poor, engine, c, tokens, 1e6) === true && pendingT(poor) === 0, 'data: short of cash it buys nothing and launches');

  // a shortfall above one deal's size is bought as several deals
  const huge = structuredClone(base);
  const hugeT = 45;
  check(refBaseData(huge, engine, c, S + hugeT * perT, 1e9) === false && Math.abs(pendingT(huge) - hugeT) <= 1e-6 * hugeT && nDeals(huge) === 3, 'data: a shortfall over one deal (20T) is bought as several deals', `${nDeals(huge)} deals`);
}

finish('botdata');
