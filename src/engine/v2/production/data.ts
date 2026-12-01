// The data portfolio (model v3 D1: design/MODEL-V3.md §9; one stock since design/DATA-TRAINING.md §4, T4; research/20
// §A3; data in data/v2/dataAssets.ts). Owner: WS1.
//
//   sources    public web (the lab's crawl of the one shared, finite world stock), licensed text, usage, synthetic (one
//              asset per teacher); each with tokens T and a worth per token w (1 = the web; synthetic: its teacher's q)
//   stock      S = Σ w·T over the sources × the adopted data efficiency (P21): the text stock in web-equivalent tokens
//   draw       a base of D tokens repeats against S: D_eff = Muennighoff(D, S) (models/effective.ts effectiveTokens), the
//              only data term in G (f_data, ≤ 1; nothing is lost while D ≤ S). Its tokens come from the sources in
//              proportion to their share of S (S5's AI-related share, the synthetic teachers' traits read that split)
//   synthetic  += pool FLOP ÷ (teacher FLOP per token × overgeneration) per day; q from the teacher's G, up to the
//              ceiling (the web's 1; P10, the synthetic data flywheel, raises it: model v3 D9)
//   usage      += live products' output tokens × channel eligibility × the lab's data-policy share per day
//   deals      (actions in production/dataActions.ts) one licensed-text product, paid at signing and delivered later
//              (`pending`); a synthetic job sends a share of the pool to a chosen teacher
import {
  LICENSED_QUALITY, LICENSED_START_T, PUBLIC_START_COVERAGE, PUBLIC_WEB, SYN_OVERGEN, SYN_Q,
  SYN_START_T, USAGE_ELIGIBLE, USAGE_POLICY_SHARE, USAGE_QUALITY,
} from '../../../data/v2/dataAssets';
import { PHI_FLOP_PER_H100E_DAY } from '../../../data/v2/calibration';
import { REFERENCE_BASE } from '../../../data/v2/runDesign';
import { effectiveTokens, fDataEff } from '../models/effective';
import { gOfBuild, gV0 } from '../models/capability';
import { internalVersion, versionById } from '../models/labs';
import type { BaseDesign, DataAsset, DataKind, DataPortfolio, Deployment, GameStateV2, ModelVersion, OwnedDataAsset, SystemCtx } from '../types';

// ───────────────────────────── sources ─────────────────────────────

/** The start portfolio (every start type, as before D1): the public crawl 0.9 × 300T, 30T licensed, 20T synthetic at
 *  q 0.5 (made before the game), no usage data yet. S = 270 + 30 + 0.5·20 = 310T (v1's start stock). */
export function startPortfolio(): DataPortfolio {
  return {
    assets: [
      { id: 'public', kind: 'public', coverage: PUBLIC_START_COVERAGE, licensed: false },
      { id: 'licensed', kind: 'licensed', tokensT: LICENSED_START_T },
      { id: 'usage', kind: 'usage', tokensT: 0 },
      { id: 'syn:start', kind: 'synthetic', tokensT: SYN_START_T, quality: SYN_Q.atV0 },
    ],
    usageShare: USAGE_POLICY_SHARE,
    pending: [],
  };
}

/** Tokens of an asset (T). The public web is the lab's crawl of the one shared world stock: coverage (≤ 1) × stock. */
export const assetTokensT = (a: DataAsset) => (a.kind === 'public' ? Math.min(1, Math.max(0, a.coverage)) * PUBLIC_WEB.stockT : a.tokensT);
/** Worth per token of an asset in the stock (1 = the web): one number per source; a synthetic asset's own quality. */
export const assetWorth = (a: DataAsset): number =>
  a.kind === 'public' ? PUBLIC_WEB.quality : a.kind === 'licensed' ? LICENSED_QUALITY : a.kind === 'usage' ? USAGE_QUALITY : (a.quality ?? SYN_Q.atV0);
/** The pretraining sources, in display order. */
export const DATA_KINDS: readonly DataKind[] = ['public', 'licensed', 'usage', 'synthetic'];

export const publicUse = (p: DataPortfolio) => p.assets.find((a) => a.kind === 'public') as Extract<DataAsset, { kind: 'public' }> | undefined;

/** The text stock S of a portfolio (tokens, not trillions): Σ w·T over the sources × `worth` (adopted data efficiency,
 *  P21; 1 = the 2025 learner). A base whose tokens exceed S repeats them (drawData). */
export function stockOf(p: DataPortfolio, worth = 1): number {
  let u = 0;
  for (const a of p.assets) u += assetWorth(a) * assetTokensT(a);
  return u * 1e12 * worth;
}

/** Model v3 D9: the synthetic-quality ceiling, the web's SYN_Q.max = 1 plus adopted data-flywheel effects (P10). */
export const synQualityCap = (s: GameStateV2) => SYN_Q.max + Math.max(0, s.player.research.dataFx?.synQMax ?? 0);
/** Model v3 D9: worth multiplier of every token in the stock (1 = the 2025 learner) = 10^(adopted data-efficiency OOM)
 *  (P21, brain-like sample efficiency). */
export const tokenWorth = (s: GameStateV2) => Math.pow(10, Math.max(0, s.player.research.dataFx?.worthOom ?? 0));
/** The player's text stock today (tokens): S at the adopted data efficiency. */
export const playerStock = (s: GameStateV2) => stockOf(s.player.dataPortfolio, tokenWorth(s));

/** Per-source readout (the Data view): tokens (T), their worth in the stock (T, before P21) and the mean worth per token. */
export interface KindRow { kind: DataKind; tokensT: number; weightedT: number; quality: number; assets: number }
export function portfolioByKind(p: DataPortfolio): KindRow[] {
  return DATA_KINDS.map((kind) => {
    const xs = p.assets.filter((a) => a.kind === kind);
    const tokensT = xs.reduce((a, x) => a + assetTokensT(x), 0);
    const weightedT = xs.reduce((a, x) => a + assetWorth(x) * assetTokensT(x), 0);
    return { kind, tokensT, weightedT, quality: tokensT > 0 ? weightedT / tokensT : 0, assets: xs.length };
  });
}

// ───────────────────────────── the draw (one stock, DATA-TRAINING §4.1) ─────────────────────────────

/** What a base of `tokens` tokens draws from a portfolio (tokens are counts, not trillions). */
export interface DataDraw {
  tokens: number;
  /** The text stock S (tokens; × P21's worth) and the epochs over it (tokens ÷ S). */
  stock: number;
  epochs: number;
  /** Effective tokens in the loss law: Muennighoff(D, S) (= D while D ≤ S). models/runs.ts baseG: f_data. */
  dEff: number;
  /** Worth multiplier of the stock (model v3 D9, P21; 1 = the 2025 learner): S includes it. */
  worth: number;
  /** Tokens drawn per source (∝ its share of S): S5's AI-related share and S6 read them (safety/traits.ts). */
  byKind: Partial<Record<DataKind, number>>;
  /** Synthetic tokens drawn per teacher (the asset's teacherId; '' = the start stock, written by the start model's
   *  generation). Model v3 AF2: a new base imitates what its teachers' outputs show (safety/traits.ts imitatedStart). */
  bySynTeacher?: Record<string, number>;
}

/** The draw rule (DATA-TRAINING §4.1): a base of D tokens on a portfolio with text stock S = Σ w·T × worth. Nothing
 *  repeats while D ≤ S; beyond, D_eff = S·(1 + R*·(1 − e^(−(D/S − 1)/R*))) (Muennighoff et al. 2023, research/20 A3: about
 *  4 epochs nearly free, beyond ~16 little left). The tokens come from the sources in proportion to w·T. */
export function drawData(p: DataPortfolio, tokens: number, opts: { worth?: number } = {}): DataDraw {
  const worth = opts.worth ?? 1;
  const stock = stockOf(p, worth);
  const byKind: Partial<Record<DataKind, number>> = {};
  const bySyn: Record<string, number> = {};
  const unit = stock > 0 ? tokens / stock : 0;
  for (const a of p.assets) {
    const x = assetWorth(a) * assetTokensT(a) * 1e12 * worth * unit;
    if (!(x > 0)) continue;
    byKind[a.kind] = (byKind[a.kind] ?? 0) + x;
    if (a.kind === 'synthetic') bySyn[a.teacherId ?? ''] = (bySyn[a.teacherId ?? ''] ?? 0) + x;
  }
  return {
    tokens, stock, epochs: stock > 0 ? tokens / stock : tokens > 0 ? Infinity : 0, dEff: effectiveTokens(tokens, stock), worth, byKind,
    ...(Object.keys(bySyn).length ? { bySynTeacher: bySyn } : {}),
  };
}

/** The player's draw for a base design (adopted data efficiency as the stock's worth); `tokens` defaults to the
 *  design's (a continue run draws its parent's plus its added tokens, RD-T02). */
export function playerDraw(s: GameStateV2, d: BaseDesign, tokens: number = d.params * d.tpp): DataDraw {
  return drawData(s.player.dataPortfolio, tokens, { worth: tokenWorth(s) });
}

/** Public-web tokens the lab trains on without a licence (copyright litigation, finance copyrightQ; data.license 'web'). */
export function unlicensedPublicT(p: DataPortfolio): number {
  const u = publicUse(p);
  return u && !u.licensed ? assetTokensT(u) : 0;
}

// ───────────────────────────── deals (licences) ─────────────────────────────

/** The licensed text a deal adds (one licensed-text product: every deal joins the `licensed` asset). */
export const licenceAsset = (tokensT: number, day: number): OwnedDataAsset => ({ id: 'licensed', kind: 'licensed', tokensT, day });
const ownedById = (p: DataPortfolio, id: string) => p.assets.find((a): a is OwnedDataAsset => a.kind !== 'public' && a.id === id);

/** Add a delivered asset: merged into the asset with the same id (tokens summed, a synthetic asset's quality the
 *  token-weighted mean; `day` = the last delivery, a synthetic asset keeps its first generation day), else appended. */
export function addAsset(p: DataPortfolio, x: OwnedDataAsset) {
  const a = ownedById(p, x.id);
  if (!a) p.assets.push({ ...x });
  else {
    addTo(a, x.tokensT, x.quality);
    if (x.day !== undefined && a.kind !== 'synthetic') a.day = x.day;
  }
}
/** Queue a paid deal: the asset arrives on `due`. */
export function queueData(p: DataPortfolio, asset: OwnedDataAsset, due: number) {
  (p.pending ??= []).push({ asset, due });
}
/** Daily: deals whose day has come join the portfolio (production system). */
export function deliverData(s: GameStateV2, ctx?: SystemCtx) {
  const p = s.player.dataPortfolio;
  if (!p.pending?.length) return;
  const keep: typeof p.pending = [];
  for (const d of p.pending) {
    if (d.due > s.time.day) { keep.push(d); continue; }
    addAsset(p, d.asset);
    ctx?.log('research', `Licensed data delivered: ${fmtT(d.asset.tokensT)} of licensed text.`, 1);
  }
  p.pending = keep;
}
const fmtT = (t: number) => (t >= 1 ? `${t.toFixed(1)}T` : `${(t * 1000).toFixed(t >= 0.01 ? 0 : 1)}B`) + ' tokens';

/** Add `tokensT` to an owned asset; a synthetic asset's quality becomes the token-weighted mean with `quality` [D]. */
function addTo(a: OwnedDataAsset, tokensT: number, quality?: number) {
  if (tokensT <= 0) return;
  if (a.quality !== undefined && quality !== undefined && a.quality !== quality) a.quality = (a.quality * a.tokensT + quality * tokensT) / (a.tokensT + tokensT);
  a.tokensT += tokensT;
}

// ───────────────────────────── synthetic data ─────────────────────────────

/** Synthetic-data quality from the teacher's G: SYN_Q.atV0 at G_V0, + SYN_Q.perOom per OOM, clamped to [SYN_Q.min, cap]
 *  (data/v2/dataAssets); cap = the web's 1 unless P10 raised it (synQualityCap, model v3 D9). */
export const syntheticQuality = (gTeacher: number, gRef: number, cap: number = SYN_Q.max) => Math.min(cap, Math.max(SYN_Q.min, SYN_Q.atV0 + SYN_Q.perOom * (gTeacher - gRef)));
/** Kept synthetic tokens per H100e-day from a teacher with `fpt` FLOP per token: the pool's FLOP per H100e-day ÷
 *  (FLOP per token × overgeneration) (research/20 A3). */
export const synTokensPerH100eDay = (fpt: number) => PHI_FLOP_PER_H100E_DAY / (Math.max(1, fpt) * SYN_OVERGEN);
const fptOf = (v: ModelVersion | undefined) => v?.fpt ?? 2 * REFERENCE_BASE.params;
/** The teacher of the lab's data generation: its internal research model (until D2 lets the player pick one). */
export const synTeacher = (s: GameStateV2) => internalVersion(s) ?? s.player.models.versions[s.player.models.versions.length - 1];

/** Daily synthetic generation from the synthetic pool (player), plus the spare training compute when the spare-training
 *  policy sends it to data generation (R5). The tokens go to the teacher's synthetic asset (q from its G; inherits its
 *  traits). */
export function syntheticAccrual(s: GameStateV2) {
  const p = s.player.dataPortfolio;
  if (p.synJob && (p.synJob.until <= s.time.day || !versionById(s, p.synJob.teacherId))) delete p.synJob;
  const cSyn = synPoolH100e(s);
  if (cSyn <= 0) return;
  const job = p.synJob;
  if (!job) {
    generate(s, synTeacher(s), cSyn);
    return;
  }
  const f = Math.min(1, Math.max(0, job.share));
  generate(s, versionById(s, job.teacherId), cSyn * f);
  if (f < 1) generate(s, synTeacher(s), cSyn * (1 - f));
}
/** H100e generating synthetic data today: the synthetic pool (idle training compute stays idle, DD-19). */
export function synPoolH100e(s: GameStateV2): number {
  return s.player.computeOnline * s.player.split.synthetic;
}
/** The synthetic asset a teacher's data goes to (`syn:<versionId>`; q from its G, inherits its traits). */
export function synAssetFor(s: GameStateV2, t: ModelVersion | undefined, tokensT = 0): OwnedDataAsset {
  const g = t?.build ? gOfBuild(t.build) : gV0(s.hidden.timeline);
  return { id: `syn:${t?.id ?? 'start'}`, kind: 'synthetic', tokensT, quality: syntheticQuality(g, gV0(s.hidden.timeline), synQualityCap(s)), day: s.time.day, teacherId: t?.id, teacherG: g };
}
/** Kept synthetic tokens (T) from `h100eDays` of generation with teacher `t`. */
export const synTokensT = (t: ModelVersion | undefined, h100eDays: number) => (h100eDays * synTokensPerH100eDay(fptOf(t))) / 1e12;
function generate(s: GameStateV2, t: ModelVersion | undefined, h100e: number) {
  if (!(h100e > 0)) return;
  const fresh = synAssetFor(s, t, synTokensT(t, h100e));
  // Model v3 D9: new tokens carry today's quality (P10 may have raised the ceiling since the asset began, or a
  // continual-learning stream raised the teacher's G); the asset's quality becomes the token-weighted mean [D].
  addAsset(s.player.dataPortfolio, fresh);
}

// ───────────────────────────── usage data ─────────────────────────────

/** Usage tokens (T/day) a deployment adds: its served output tokens (Deployment.servedTokensDay, set by the revenue system:
 *  Chat's users × their day's output, a sector product's work-hours × its output tokens per work-hour) × the channel's
 *  eligibility × the policy share. Spare compute (headroom kept on a product) serves no tokens (model v3 F6). */
export function usageTokensPerDay(s: GameStateV2, d: Deployment, share = s.player.dataPortfolio.usageShare): number {
  if (d.kind !== 'product' || d.status === 'withdrawn') return 0;
  return ((d.servedTokensDay ?? 0) * (USAGE_ELIGIBLE[d.channel] ?? 0) * share) / 1e12;
}
/** Usage tokens (T/day) all live products add at policy share `share` (today's traffic; the usage-policy preview). */
export const usageRateAt = (s: GameStateV2, share: number) => s.player.deployments.reduce((a, d) => a + usageTokensPerDay(s, d, share), 0);
/** Daily usage data from the live products (served H100e from the revenue system's last day). */
export function usageAccrual(s: GameStateV2) {
  const t = usageRateAt(s, s.player.dataPortfolio.usageShare);
  if (t > 0) addAsset(s.player.dataPortfolio, { id: 'usage', kind: 'usage', tokensT: t });
}

// ───────────────────────────── readouts ─────────────────────────────

/** Before → after of the data readouts for a change to the portfolio (the data actions' previews): the text stock S (T,
 *  at today's data efficiency) and, for the lab's latest base design, its epochs over S and the effective compute it
 *  loses to repetition (OOM, ≤ 0; 0 while its tokens fit in S). */
export interface DataDelta { stockT: [number, number]; epochs: [number, number]; lost: [number, number] }
export function dataDelta(s: GameStateV2, change: (p: DataPortfolio) => void): DataDelta {
  const p0 = s.player.dataPortfolio;
  const p1: DataPortfolio = { ...p0, assets: p0.assets.map((a) => ({ ...a })), pending: [...(p0.pending ?? [])] };
  change(p1);
  const worth = tokenWorth(s);
  const b = s.player.models.bases[s.player.models.bases.length - 1]?.design ?? REFERENCE_BASE;
  const tokens = b.params * b.tpp;
  const read = (p: DataPortfolio) => {
    const d = drawData(p, tokens, { worth });
    return { stockT: d.stock / 1e12, epochs: d.epochs, lost: Math.log10(fDataEff(b.params, tokens, d.dEff)) };
  };
  const x = read(p0);
  const y = read(p1);
  return { stockT: [x.stockT, y.stockT], epochs: [x.epochs, y.epochs], lost: [x.lost, y.lost] };
}
/** A data preview's before → after in player words (UB-4: re-reads and the share of training lost, no OOM, no codes):
 *  "data stock 310 → 315T · a new base reads its data ×0.46 → ×0.45". */
export function dataDeltaText(d: DataDelta): string {
  const f1 = (x: number) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
  const lost = (oom: number) => `${(100 * (1 - 10 ** oom)).toFixed(1)}%`;
  const rep = d.lost[0] < -1e-6 || d.lost[1] < -1e-6 ? ` · repetition costs it ${lost(d.lost[0])} → ${lost(d.lost[1])} of its training` : '';
  return `data stock ${f1(d.stockT[0])} → ${f1(d.stockT[1])}T · a new base reads its data ×${d.epochs[0].toFixed(2)} → ×${d.epochs[1].toFixed(2)}${rep}`;
}
