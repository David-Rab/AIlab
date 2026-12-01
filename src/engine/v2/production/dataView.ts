// Output-only selectors for the Data view (model v3 D4: Models › Data). No state is written: every "after" is read from
// a copy of the portfolio (dataDelta) or from the action terms. Owner: WS1.
import { LICENCE, LICENCE_DELIVERY_DAYS, PUBLIC_WEB, USAGE_LEVELS, type UsageLevel } from '../../../data/v2/dataAssets';
import type { DataKind, GameStateV2 } from '../types';
import {
  addAsset, dataDelta, licenceAsset, portfolioByKind, publicUse, realGrowthPerDayT, rephraseH100e, stockCtx, stockParts, unlicensedPublicT, usageHumanT, usageRateAt, type DataDelta, type KindRow,
} from './data';
import { licenceTerms, usageLevelOf } from './dataActions';

type P = Record<string, number | string | boolean>;

export interface PendingView { kind: DataKind; tokensT: number; due: number; label: string }
export interface DataPortfolioView {
  /** The text stock S (T, at today's data efficiency), tokens held (T; synthetic = generated) and the data-efficiency
   *  multiplier (P21; 1 = the 2025 learner). */
  stockT: number;
  tokensT: number;
  worth: number;
  rows: KindRow[];
  pending: PendingView[];
  /** Today's flows: the users' own turns kept (T/day, raw), the real text's growth that counts (T/day: web growth plus
   *  users' words at 0.2), the rephraser's H100e to keep up with it and its writer (the cheapest model). */
  usagePerDayT: number;
  realGrowthPerDayT: number;
  rephraseH100e: number;
  writerId: string;
  /** The public web: the world stock today (T), its growth a year, licensed or not. */
  web: { stockT: number; growth: number; licensed: boolean; unlicensedT: number };
  /** The rephrasings (T, before P21): real text, κ and the rephrased text κ × real. */
  synCap: { realT: number; kappa: number; countedT: number };
  usageLevel: UsageLevel;
}

/** The portfolio by kind with its pending deliveries and today's flows. */
export function dataPortfolioView(s: GameStateV2): DataPortfolioView {
  const p = s.player.dataPortfolio;
  const ctx = stockCtx(s);
  const rows = portfolioByKind(p, ctx);
  const x = stockParts(p, ctx);
  const pending = (p.pending ?? []).map((d): PendingView => ({ kind: d.asset.kind, tokensT: d.asset.tokensT, due: d.due, label: LICENCE.label }));
  const replies = usageRateAt(s, p.usageShare);
  return {
    stockT: (x.realT + x.synT) * ctx.worth,
    tokensT: rows.reduce((a, r) => a + r.tokensT, 0),
    worth: ctx.worth,
    rows, pending,
    usagePerDayT: usageHumanT(replies), realGrowthPerDayT: realGrowthPerDayT(s), rephraseH100e: rephraseH100e(s), writerId: ctx.writerId,
    web: { stockT: x.webT, growth: PUBLIC_WEB.growth, licensed: !!publicUse(p)?.licensed, unlicensedT: unlicensedPublicT(s) },
    synCap: { realT: x.realT, kappa: ctx.kappa, countedT: x.synT },
    usageLevel: usageLevelOf(p.usageShare),
  };
}

// ───────── action forms (structured before → after) ─────────

export interface LicenceForm { web: boolean; tokensT: number; cashB: number; priceBPerT: number; days: number; delta?: DataDelta; licensed: boolean; unlicensedT: number }
export function licenceForm(s: GameStateV2, p: P): LicenceForm {
  const t = licenceTerms(s, p);
  const pub = publicUse(s.player.dataPortfolio);
  return {
    ...t, priceBPerT: LICENCE.priceBPerT, days: LICENCE_DELIVERY_DAYS, licensed: !!pub?.licensed, unlicensedT: unlicensedPublicT(s),
    delta: t.web ? undefined : dataDelta(s, (x) => addAsset(x, licenceAsset(t.tokensT, s.time.day))),
  };
}

export interface UsageLevelRow { level: UsageLevel; label: string; share: number; perDayT: number; current: boolean }
/** The three usage-data levels: share kept and the users' own tokens kept per day at today's traffic (the replies kept
 *  join generated data). */
export function usageLevels(s: GameStateV2): UsageLevelRow[] {
  const cur = usageLevelOf(s.player.dataPortfolio.usageShare);
  return (Object.keys(USAGE_LEVELS) as UsageLevel[]).map((k) => {
    const perDay = usageHumanT(usageRateAt(s, USAGE_LEVELS[k].share));
    return { level: k, label: USAGE_LEVELS[k].label, share: USAGE_LEVELS[k].share, perDayT: perDay, current: k === cur };
  });
}
