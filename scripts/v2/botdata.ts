// RefBot's data and continual-learning levers (DATA-TRAINING T7), constructed on the day-400 fixture, no ticks, no games.
// Guards: (1) a stream's share is set to exactly its useful cap share (never more, real action setStreamShare), re-set when the cap
// moves; (2) the data wall: a base whose repetition costs capability (engine readout fDataEff) buys the licence size with the most value
// ((10^OOM recovered - 1) x run cost) minus price, waits for delivery, then launches; nothing when it fits or is under ~4 passes, when the run
// is cheap against the price, or when cash is short; it buys once per base.
// Why it matters: the bot must use the real levers sensibly, not a fixed 15% or a silent data wall. Cost: no sim, ~3 CPU-s. Tiers: quick, full.
//   npx tsx scripts/v2/botdata.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LICENCE, LICENCE_SIZE_T } from '../../src/data/v2/dataAssets';
import { REF_TPP } from '../../src/data/v2/runDesign';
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
  // "Not a constant" is the cap-moves check below (a bigger base): the fixture's own value may sit near 15% by chance.
  check(useful > POOL_SHARE_RANGE[0] && useful < POOL_SHARE_RANGE[1], 'stream: the day-400 cap share is inside the share range', `useful ${(useful * 100).toFixed(2)}%`);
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

// (2) the data wall: buy only when repetition costs capability, and only when what it recovers is worth more than the licence.
{
  const base = fresh();
  base.player.finance.cash = 1e5; // $B: cash is not the limit unless a case says so
  check(runwayOf(base).q >= c.dataLicenceRunwayQ, 'data: the rich state passes the runway rule', `runway ${runwayOf(base).q.toFixed(1)}q`);
  const ctx = stockCtx(base);
  const S = stockOf(base.player.dataPortfolio, ctx);
  const perT = (1 + ctx.kappa) * ctx.worth * 1e12;
  const pendingT = (s: GameStateV2) => (s.player.dataPortfolio.pending ?? []).reduce((a, d) => a + d.asset.tokensT, 0);
  const nDeals = (s: GameStateV2) => (s.player.dataPortfolio.pending ?? []).length;
  const paramsFor = (tokens: number) => tokens / REF_TPP;
  const BIG = 30 * S; // 30 passes: repetition costs a lot of capability
  const needT = (BIG - S) / perT; // to one pass
  const priceB = needT * LICENCE.priceBPerT;

  // no loss while it fits or is under about 4 passes: nothing bought on a run of $100B
  for (const [label, tokens] of [['fits the stock', 0.9 * S], ['is at 3.5 passes', 3.5 * S]] as const) {
    const x = structuredClone(base);
    check(refBaseData(x, engine, c, paramsFor(tokens), 100) === true && pendingT(x) === 0, `data: a base that ${label} launches at once and buys nothing`);
  }

  // a big shortfall on a cheap run: the licence costs more than the capability is worth
  const cheap = structuredClone(base);
  check(refBaseData(cheap, engine, c, paramsFor(BIG), 1) === true && pendingT(cheap) === 0, 'data: a big shortfall on a cheap run is accepted as repetition (value < price)');

  // the same shortfall on an expensive run: buys the best size, here the full pass
  const buy = structuredClone(base);
  const cash0 = buy.player.finance.cash;
  const go = refBaseData(buy, engine, c, paramsFor(BIG), 1e8);
  check(go === false && Math.abs(pendingT(buy) - needT) <= 1e-6 * needT, 'data: a big shortfall on an expensive run buys the licence that brings it to one pass, and waits', `bought ${pendingT(buy).toFixed(0)}T, shortfall ${needT.toFixed(0)}T`);
  check(near(cash0 - buy.player.finance.cash, priceB, 1e-6), 'data: it paid the licence price for those tokens', `$${(cash0 - buy.player.finance.cash).toFixed(0)}B`);
  check(nDeals(buy) === Math.ceil(needT / LICENCE_SIZE_T.max), 'data: a purchase over one deal (20T) is split into deals', `${nDeals(buy)} deals`);
  check(refBaseData(buy, engine, c, paramsFor(BIG), 1e8) === false && Math.abs(pendingT(buy) - needT) <= 1e-6 * needT, 'data: while the licence is on its way it waits and does not buy again');
  const delivered = structuredClone(buy);
  delivered.time.day += 1e4; // past the delivery date
  deliverData(delivered);
  check(stockOf(delivered.player.dataPortfolio, stockCtx(delivered)) >= BIG * (1 - 1e-6), 'data: once delivered the stock holds the base (one pass)');
  check(refBaseData(delivered, engine, c, paramsFor(BIG), 1e8) === true, 'data: after the delivery it launches');
  check(refBaseData(delivered, engine, c, paramsFor(3 * BIG), 1e8) === true && pendingT(delivered) === 0, 'data: a bigger shortfall for the same base is accepted as repetition (one purchase per base)');

  // the middle case: a modest run cost makes a cheaper size the best; never above the full pass
  const mid = structuredClone(base);
  refBaseData(mid, engine, c, paramsFor(BIG), priceB * 0.5);
  check(pendingT(mid) <= needT * (1 + 1e-6), 'data: it never buys more than the one-pass size', `${pendingT(mid).toFixed(0)}T of ${needT.toFixed(0)}T`);

  const poor = structuredClone(base);
  poor.player.finance.cash = 0.001;
  check(refBaseData(poor, engine, c, paramsFor(BIG), 1e8) === true && pendingT(poor) === 0, 'data: short of cash it buys nothing and launches');
}

finish('botdata');
