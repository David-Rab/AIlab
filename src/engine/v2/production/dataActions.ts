// Data actions on the data portfolio (model v3 D2: design/MODEL-V3.md §9; numbers in data/v2/dataAssets.ts). Owner: WS1.
//
//   data.license      buy licensed text (one product: tokens for cash at LICENCE.priceBPerT), delivered later;
//                     domain 'web' licenses the public crawl instead (v2's blanket "License data": no tokens, ends the
//                     copyright-suit hazard, finance copyrightQ)
//   (no expert-data purchase: expert data is only a suite input, bought by "Build suite" in models/suites.ts, DD-07)
//   data.usagePolicy  none / standard / broad: the share of eligible product output kept as usage data
// Every preview shows the data readouts before → after (dataDelta: the text stock S, the latest base design's epochs
// over it and what repetition costs it).
import { LICENCE, LICENCE_DELIVERY_DAYS, LICENCE_SIZE_T, USAGE_LEVELS, WEB_LICENCE, type UsageLevel } from '../../../data/v2/dataAssets';
import { L, pv } from '../actors/fx';
import { bookCash } from '../finance/ledger';
import type { ActionDef, DataPortfolio, GameStateV2 } from '../types';
import {
  addAsset, dataDelta, dataDeltaText, licenceAsset, publicUse, queueData, unlicensedPublicT, usageHumanT, usageRateAt,
} from './data';

type P = Record<string, number | string | boolean>;
const num = (p: P, k: string, d: number) => (typeof p[k] === 'number' ? (p[k] as number) : typeof p[k] === 'string' && p[k] !== '' && !Number.isNaN(Number(p[k])) ? Number(p[k]) : d);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const r2 = (x: number) => Math.round(x * 100) / 100;
const active = (s: GameStateV2) => (s.player.status === 'active' ? true : 'Company inactive');
/** Display unit of the data gains: trillions of tokens of the text stock S (web-equivalent), not levels. */
const STOCK_T = 'T data stock';
const fmtTok = (t: number) => (t >= 1 ? `${t.toFixed(1)}T` : t >= 0.001 ? `${(t * 1000).toFixed(t >= 0.01 ? 0 : 1)}B` : `${(t * 1e6).toFixed(0)}M`);

// ───────────────────────────── licences ─────────────────────────────

/** A licence deal's terms: the crawl (domain 'web') or licensed text, its tokens and cash. */
export function licenceTerms(s: GameStateV2, p: P): { web: boolean; tokensT: number; cashB: number } {
  if (p.domain === 'web') return { web: true, tokensT: 0, cashB: WEB_LICENCE.baseB + WEB_LICENCE.perTB * unlicensedPublicT(s) };
  const tokensT = clamp(num(p, 'tokensT', LICENCE.defaultT), LICENCE_SIZE_T.min, LICENCE_SIZE_T.max);
  return { web: false, tokensT, cashB: tokensT * LICENCE.priceBPerT };
}
function licenceBlock(s: GameStateV2, p: P): string | undefined {
  const t = licenceTerms(s, p);
  if (t.web && publicUse(s.player.dataPortfolio)?.licensed) return 'The crawl is already licensed';
  if (t.cashB > s.player.finance.cash) return 'Not enough cash';
  return undefined;
}

const LICENSE: ActionDef = {
  id: 'data.license', verb: 'deal', system: 'models', sphere: 'models', owner: 'WS1', title: 'License data',
  available: active,
  preview(s, p) {
    const t = licenceTerms(s, p);
    if (t.web) {
      return pv([L('cash', -r2(t.cashB), `licence on ${unlicensedPublicT(s).toFixed(0)}T crawled tokens`)], [], [L('cash', 0, 'copyright-suit hazard → 0')]);
    }
    const d = dataDelta(s, (x) => addAsset(x, licenceAsset(t.tokensT, s.time.day)));
    return pv(
      [L('cash', -r2(t.cashB), `${fmtTok(t.tokensT)} tokens of licensed text at $${LICENCE.priceBPerT}B/T, paid now`)],
      [L('progress', r2(d.stockT[1] - d.stockT[0]), `delivered in ${LICENCE_DELIVERY_DAYS} d: ${dataDeltaText(d)}`, { lagDays: LICENCE_DELIVERY_DAYS, unit: STOCK_T })],
    );
  },
  apply(s, ctx, p) {
    const why = licenceBlock(s, p);
    if (why) throw new Error(why);
    const t = licenceTerms(s, p);
    bookCash(s, ctx, -t.cashB, 'training', t.web ? 'licence on the web crawl' : 'data licence', t.web ? 'web' : 'text');
    if (t.web) {
      publicUse(s.player.dataPortfolio)!.licensed = true;
      ctx.log('company', 'You licensed the crawled web text from publishers and authors: no more copyright suits over it.', 2);
      return;
    }
    queueData(s.player.dataPortfolio, licenceAsset(t.tokensT, s.time.day + LICENCE_DELIVERY_DAYS), s.time.day + LICENCE_DELIVERY_DAYS);
    ctx.log('company', `Data licence signed: ${fmtTok(t.tokensT)} tokens of licensed text, delivered in ${LICENCE_DELIVERY_DAYS} days.`, 1);
  },
};

// ───────────────────────────── usage-data policy ─────────────────────────────

/** The policy level a usage share reads as (the nearest level). */
export function usageLevelOf(share: number): UsageLevel {
  return (Object.keys(USAGE_LEVELS) as UsageLevel[]).reduce((a, k) => (Math.abs(USAGE_LEVELS[k].share - share) < Math.abs(USAGE_LEVELS[a].share - share) ? k : a), 'standard');
}
const levelParam = (s: GameStateV2, p: P): UsageLevel => {
  if (typeof p.level === 'string' && p.level in USAGE_LEVELS) return p.level as UsageLevel;
  return usageLevelOf(s.player.dataPortfolio.usageShare) === 'standard' ? 'broad' : 'standard';
};

const USAGE: ActionDef = {
  id: 'data.usagePolicy', verb: 'policy', system: 'products', sphere: 'models', owner: 'WS1', title: 'Usage-data policy',
  available: active,
  preview(s, p) {
    const lvl = levelParam(s, p);
    const cur = usageLevelOf(s.player.dataPortfolio.usageShare);
    const now = usageRateAt(s, USAGE_LEVELS[cur].share);
    const next = usageRateAt(s, USAGE_LEVELS[lvl].share);
    const yearT = 365 * (next - now);
    // A year of the change at today's traffic: the users' turns join usage (the replies add nothing to the stock).
    const d = dataDelta(s, (x: DataPortfolio) => {
      const t = usageHumanT(yearT);
      const a = x.assets.find((y) => y.kind === 'usage');
      if (a && a.kind !== 'public') a.tokensT = Math.max(0, a.tokensT + t);
      else if (t > 0) addAsset(x, { id: 'usage', kind: 'usage', tokensT: t });
    });
    const usageLine = L('progress', r2(d.stockT[1] - d.stockT[0]), `conversations kept ${(now * 1000).toFixed(1)} → ${(next * 1000).toFixed(1)}B reply tokens/day (a year at today's traffic: ${dataDeltaText(d)})`, { unit: `${STOCK_T} a year` });
    if (lvl === cur) return pv([L('progress', 0, `already ${USAGE_LEVELS[lvl].label.toLowerCase()}`, { unit: STOCK_T })]);
    return next > now ? pv([], [usageLine]) : pv([{ ...usageLine, amount: -Math.abs(usageLine.amount) }]);
  },
  apply(s, ctx, p) {
    const lvl = levelParam(s, p);
    const pf = s.player.dataPortfolio;
    const cur = usageLevelOf(pf.usageShare);
    if (lvl === cur) throw new Error(`Already ${USAGE_LEVELS[lvl].label.toLowerCase()}`);
    pf.usageShare = USAGE_LEVELS[lvl].share;
    ctx.log('company', `Usage-data policy: ${USAGE_LEVELS[lvl].label.toLowerCase()} (${Math.round(USAGE_LEVELS[lvl].share * 100)}% of eligible chats kept for training).`, 1);
  },
};

export const DATA_ACTIONS: ActionDef[] = [LICENSE, USAGE];
