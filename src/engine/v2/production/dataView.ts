// Output-only selectors for the Data view (model v3 D4: Models › Data). No state is written: every "after" is read from
// a copy of the portfolio (dataDelta) or from the action terms. Owner: WS1.
import { LICENCE, LICENCE_DELIVERY_DAYS, PUBLIC_WEB, USAGE_LEVELS, USAGE_QUALITY, type UsageLevel } from '../../../data/v2/dataAssets';
import { gOfBuild, gV0 } from '../models/capability';
import { versionById } from '../models/labs';
import type { DataKind, GameStateV2, ModelVersion } from '../types';
import {
  addAsset, dataDelta, licenceAsset, playerStock, portfolioByKind, publicUse, synAssetFor, synPoolH100e, synQualityCap, syntheticQuality,
  synTeacher, synTokensT, tokenWorth, unlicensedPublicT, usageRateAt, type DataDelta, type KindRow,
} from './data';
import { licenceTerms, synJobTerms, usageLevelOf } from './dataActions';

type P = Record<string, number | string | boolean>;

export interface PendingView { kind: DataKind; tokensT: number; due: number; label: string }
export interface DataPortfolioView {
  /** The text stock S (T, at today's data efficiency), raw pretraining tokens (T) and the data-efficiency multiplier
   *  (P21; 1 = the 2025 learner). */
  stockT: number;
  tokensT: number;
  worth: number;
  rows: KindRow[];
  pending: PendingView[];
  /** Today's flows (T/day): usage at the policy, synthetic from the pool (job teacher + default). */
  usagePerDayT: number;
  synPerDayT: number;
  synPoolH100e: number;
  defaultTeacher?: string;
  /** The public crawl: coverage of the shared world stock, licensed or not. */
  crawl: { coverage: number; stockT: number; licensed: boolean; unlicensedT: number };
  usageLevel: UsageLevel;
}

/** The portfolio by kind with its pending deliveries and today's flows. */
export function dataPortfolioView(s: GameStateV2): DataPortfolioView {
  const p = s.player.dataPortfolio;
  const rows = portfolioByKind(p);
  const pending = (p.pending ?? []).map((d): PendingView => ({ kind: d.asset.kind, tokensT: d.asset.tokensT, due: d.due, label: LICENCE.label }));
  const job = p.synJob;
  const pool = synPoolH100e(s);
  const jobT = job ? versionById(s, job.teacherId) : undefined;
  const f = job && jobT ? Math.min(1, Math.max(0, job.share)) : 0;
  const synPerDayT = synTokensT(jobT, pool * f) + synTokensT(synTeacher(s), pool * (1 - f));
  const pub = publicUse(p);
  return {
    stockT: playerStock(s) / 1e12,
    tokensT: rows.reduce((a, r) => a + r.tokensT, 0),
    worth: tokenWorth(s),
    rows, pending,
    usagePerDayT: usageRateAt(s, p.usageShare),
    synPerDayT, synPoolH100e: pool, defaultTeacher: synTeacher(s)?.name,
    crawl: { coverage: pub ? Math.min(1, Math.max(0, pub.coverage)) : 0, stockT: PUBLIC_WEB.stockT, licensed: !!pub?.licensed, unlicensedT: unlicensedPublicT(p) },
    usageLevel: usageLevelOf(p.usageShare),
  };
}

// ───────── action forms (structured before → after) ─────────

export interface LicenceForm { web: boolean; tokensT: number; cashB: number; priceBPerT: number; days: number; delta?: DataDelta; licensed: boolean; unlicensedT: number }
export function licenceForm(s: GameStateV2, p: P): LicenceForm {
  const t = licenceTerms(s, p);
  const pub = publicUse(s.player.dataPortfolio);
  return {
    ...t, priceBPerT: LICENCE.priceBPerT, days: LICENCE_DELIVERY_DAYS, licensed: !!pub?.licensed, unlicensedT: unlicensedPublicT(s.player.dataPortfolio),
    delta: t.web ? undefined : dataDelta(s, (x) => addAsset(x, licenceAsset(t.tokensT, s.time.day))),
  };
}

export interface TeacherRow { id: string; name: string; g: number; quality: number; tokensPerH100eDay: number; weightedPerH100eDay: number; isDefault: boolean }
/** Every non-retired version as a teacher: G, the quality of its data, tokens and their worth in the stock per H100e-day. */
export function teacherRows(s: GameStateV2): TeacherRow[] {
  const g0 = gV0(s.hidden.timeline);
  const dflt = synTeacher(s)?.id;
  const cap = synQualityCap(s);
  return s.player.models.versions.filter((v) => v.status !== 'retired' && v.build).map((v: ModelVersion) => {
    const g = gOfBuild(v.build!);
    const q = syntheticQuality(g, g0, cap); // RD-B01 (B43): the cap generation applies (P10 raises it)
    const tok = synTokensT(v, 1) * 1e12;
    return { id: v.id, name: v.name, g, quality: q, tokensPerH100eDay: tok, weightedPerH100eDay: q * tok, isDefault: v.id === dflt };
  });
}
export interface SynForm {
  teacher?: string; teacherName?: string; share: number; days: number; h100eDays: number; tokensT: number; quality: number; defaultTokensT: number; defaultQuality: number;
  defaultName?: string; delta: DataDelta; defaultDelta: DataDelta; job?: { teacher: string; share: number; until: number };
}
export function synForm(s: GameStateV2, p: P): SynForm {
  const j = synJobTerms(s, p);
  const a = synAssetFor(s, j.teacher, j.tokensT);
  const b = synAssetFor(s, j.dflt, j.defaultTokensT);
  const job = s.player.dataPortfolio.synJob;
  return {
    teacher: j.teacher?.id, teacherName: j.teacher?.name, share: j.share, days: j.days, h100eDays: j.h100eDays, tokensT: j.tokensT, quality: a.quality ?? 0,
    defaultTokensT: j.defaultTokensT, defaultQuality: b.quality ?? 0, defaultName: j.dflt?.name,
    delta: dataDelta(s, (x) => addAsset(x, a)), defaultDelta: dataDelta(s, (x) => addAsset(x, b)),
    job: job ? { teacher: versionById(s, job.teacherId)?.name ?? job.teacherId, share: job.share, until: job.until } : undefined,
  };
}

export interface UsageLevelRow { level: UsageLevel; label: string; share: number; perDayT: number; current: boolean; yearUT: number }
/** The three usage-data levels: share kept, usage tokens per day at today's traffic and the stock a year at that level
 *  adds (T, before data efficiency). */
export function usageLevels(s: GameStateV2): UsageLevelRow[] {
  const cur = usageLevelOf(s.player.dataPortfolio.usageShare);
  const q = USAGE_QUALITY;
  return (Object.keys(USAGE_LEVELS) as UsageLevel[]).map((k) => {
    const perDay = usageRateAt(s, USAGE_LEVELS[k].share);
    return { level: k, label: USAGE_LEVELS[k].label, share: USAGE_LEVELS[k].share, perDayT: perDay, current: k === cur, yearUT: 365 * perDay * q };
  });
}
