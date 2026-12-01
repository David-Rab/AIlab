// The data portfolio (model v3 D1: design/MODEL-V3.md §9; one stock since design/DATA-TRAINING.md §4.1; sources in
// design/data/R1-sources.md; data in data/v2/dataAssets.ts). Owner: WS1.
//
//   sources    public web (one world stock, the same for every lab, growing 7 %/yr with game time), licensed text, usage
//              (the users' own turns), synthetic (generated tokens G: rephrased text and the products' model replies,
//              one asset per writing model)
//   stock      S = (real + K·(1 − e^(−G/K))) × the adopted data efficiency (P21), real = web + licensed + human usage,
//              K = κ × real (κ = 2, P10 raises it): generated text saturates against the real text it rewrites
//   draw       a base of D tokens repeats against S: D_eff = Muennighoff(D, S) (models/effective.ts effectiveTokens), the
//              only data term in G (f_data, ≤ 1; nothing is lost while D ≤ S). Its tokens come from the sources in
//              proportion to their share of S; the synthetic part splits over the writing models by their generated
//              tokens (S5's AI-related share and the writers' traits read that split)
//   synthetic  += pool H100e-days × the rephraser's tokens per H100e-day (2·N × serving utilisation, as any inference)
//   usage      live products' consented reply tokens a day: × 295/441 human turns to `usage`, the replies to the
//              serving model's synthetic asset
//   deals      (actions in production/dataActions.ts) one licensed-text product, paid at signing and delivered later
//              (`pending`); a synthetic job writes a share of the pool as a chosen model
import {
  LICENSED_QUALITY, LICENSED_START_T, PUBLIC_WEB, REPHRASE_IN_PER_OUT, REPHRASER_PARAMS, SYN_KAPPA, SYN_START_T,
  USAGE_ELIGIBLE, USAGE_HUMAN_PER_REPLY, USAGE_POLICY_SHARE,
} from '../../../data/v2/dataAssets';
import { PEAK_FLOPS, U_PREFILL } from '../../../data/v2/workTypes';
import { REFERENCE_BASE } from '../../../data/v2/runDesign';
import { effectiveTokens, fDataEff } from '../models/effective';
import { yearOfDay } from '../models/capability';
import { internalVersion, versionById } from '../models/labs';
import { decodeUtilNow } from '../models/stacks';
import type { BaseDesign, DataAsset, DataKind, DataPortfolio, Deployment, GameStateV2, ModelVersion, OwnedDataAsset, SystemCtx } from '../types';

// ───────────────────────────── sources ─────────────────────────────

/** The start portfolio (every start type): the public web, 30T licensed, 20T generated before the game (its writer the
 *  start stock), no usage data yet. At mid-2025: S = 107T web + 30T licensed + 19T synthetic ≈ 156T. */
export function startPortfolio(): DataPortfolio {
  return {
    assets: [
      { id: 'public', kind: 'public', licensed: false },
      { id: 'licensed', kind: 'licensed', tokensT: LICENSED_START_T },
      { id: 'usage', kind: 'usage', tokensT: 0 },
      { id: 'syn:start', kind: 'synthetic', tokensT: SYN_START_T },
    ],
    usageShare: USAGE_POLICY_SHARE,
    pending: [],
  };
}

/** The world's public web stock (T) at decimal year `year`: 100T at mid-2024, × 1.07 a year (dataAssets PUBLIC_WEB). */
export const webStockT = (year: number) => PUBLIC_WEB.stockT * Math.pow(1 + PUBLIC_WEB.growth, year - PUBLIC_WEB.refYear);
/** The pretraining sources, in display order. */
export const DATA_KINDS: readonly DataKind[] = ['public', 'licensed', 'usage', 'synthetic'];

export const publicUse = (p: DataPortfolio) => p.assets.find((a) => a.kind === 'public') as Extract<DataAsset, { kind: 'public' }> | undefined;

/** What the stock is read against: the date (the web's size), κ (the synthetic cap's multiple of real text) and the
 *  worth multiplier of every token (P21; 1 = the 2025 learner). */
export interface StockCtx { year: number; kappa: number; worth: number }
/** κ today: SYN_KAPPA plus adopted synthetic-flywheel effects (P10, model v3 D9). */
export const synKappa = (s: GameStateV2) => SYN_KAPPA + Math.max(0, s.player.research.dataFx?.synKappa ?? 0);
/** Model v3 D9: worth multiplier of every token in the stock (1 = the 2025 learner) = 10^(adopted data-efficiency OOM)
 *  (P21, brain-like sample efficiency). */
export const tokenWorth = (s: GameStateV2) => Math.pow(10, Math.max(0, s.player.research.dataFx?.worthOom ?? 0));
export const stockCtx = (s: GameStateV2): StockCtx => ({ year: yearOfDay(s.time.day), kappa: synKappa(s), worth: tokenWorth(s) });
/** The context of the game's first day with nothing adopted (the start stock, the reference base's draw). */
export const startStockCtx = (): StockCtx => ({ year: yearOfDay(0), kappa: SYN_KAPPA, worth: 1 });

/** Effective synthetic tokens of G generated tokens against cap K (same units): K·(1 − e^(−G/K)) (dataAssets SYN_KAPPA). */
export const synEffective = (G: number, K: number) => (K > 0 && G > 0 ? K * (1 - Math.exp(-G / K)) : 0);

/** The stock's parts (T, before P21's worth): real text (web, licensed, human usage), generated tokens G, the cap K and
 *  the effective synthetic tokens. */
export interface StockParts { webT: number; licensedT: number; usageT: number; realT: number; synGenT: number; synCapT: number; synT: number }
export function stockParts(p: DataPortfolio, ctx: StockCtx): StockParts {
  let webT = 0, licensedT = 0, usageT = 0, synGenT = 0;
  for (const a of p.assets) {
    if (a.kind === 'public') webT += webStockT(ctx.year);
    else if (a.kind === 'licensed') licensedT += LICENSED_QUALITY * a.tokensT;
    else if (a.kind === 'usage') usageT += a.tokensT;
    else synGenT += a.tokensT;
  }
  const realT = webT + licensedT + usageT;
  const synCapT = Math.max(0, ctx.kappa) * realT;
  return { webT, licensedT, usageT, realT, synGenT, synCapT, synT: synEffective(synGenT, synCapT) };
}

/** The text stock S of a portfolio (tokens, not trillions): real text + effective synthetic, × P21's worth. A base whose
 *  tokens exceed S repeats them (drawData). */
export function stockOf(p: DataPortfolio, ctx: StockCtx): number {
  const x = stockParts(p, ctx);
  return (x.realT + x.synT) * 1e12 * ctx.worth;
}
/** The player's text stock today (tokens). */
export const playerStock = (s: GameStateV2) => stockOf(s.player.dataPortfolio, stockCtx(s));

/** Per-source readout (the Data view): tokens held (T; synthetic = generated), what they count in the stock (T, before
 *  P21) and the share that counts (1 for real text; synthetic: effective ÷ generated). */
export interface KindRow { kind: DataKind; tokensT: number; weightedT: number; counted: number; assets: number }
export function portfolioByKind(p: DataPortfolio, ctx: StockCtx): KindRow[] {
  const x = stockParts(p, ctx);
  const held: Record<DataKind, [number, number]> = { public: [x.webT, x.webT], licensed: [x.licensedT, x.licensedT], usage: [x.usageT, x.usageT], synthetic: [x.synGenT, x.synT] };
  return DATA_KINDS.map((kind) => {
    const [tokensT, weightedT] = held[kind];
    return { kind, tokensT, weightedT, counted: tokensT > 0 ? weightedT / tokensT : 0, assets: p.assets.filter((a) => a.kind === kind).length };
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
  /** Tokens drawn per source (∝ its share of S; synthetic: its effective tokens): S5's AI-related share, U01's presence
   *  and the writers' traits read them (safety/traits.ts, safety/umodes.ts). */
  byKind: Partial<Record<DataKind, number>>;
  /** Synthetic tokens drawn per writing model (the asset's teacherId; '' = the start stock, written by the start
   *  model's generation), ∝ each asset's generated tokens. Model v3 AF2: a new base imitates what its writers' outputs
   *  show (safety/traits.ts imitatedStart). */
  bySynTeacher?: Record<string, number>;
}

/** The draw rule (DATA-TRAINING §4.1): a base of D tokens on a portfolio with text stock S. Nothing repeats while D ≤ S;
 *  beyond, D_eff = S·(1 + R*·(1 − e^(−(D/S − 1)/R*))) (Muennighoff et al. 2023, research/20 A3: about 4 epochs nearly
 *  free, beyond ~16 little left). The tokens come from the sources in proportion to their part of S. */
export function drawData(p: DataPortfolio, tokens: number, ctx: StockCtx): DataDraw {
  const x = stockParts(p, ctx);
  const stockT = x.realT + x.synT;
  const stock = stockT * 1e12 * ctx.worth;
  const unit = stockT > 0 ? tokens / stockT : 0;
  const byKind: Partial<Record<DataKind, number>> = {};
  const put = (k: DataKind, t: number) => { if (t > 0) byKind[k] = t * unit; };
  put('public', x.webT); put('licensed', x.licensedT); put('usage', x.usageT); put('synthetic', x.synT);
  const bySyn: Record<string, number> = {};
  if (x.synT > 0 && x.synGenT > 0) {
    for (const a of p.assets) {
      if (a.kind !== 'synthetic' || !(a.tokensT > 0)) continue;
      const id = a.teacherId ?? '';
      bySyn[id] = (bySyn[id] ?? 0) + x.synT * (a.tokensT / x.synGenT) * unit;
    }
  }
  return {
    tokens, stock, epochs: stock > 0 ? tokens / stock : tokens > 0 ? Infinity : 0, dEff: effectiveTokens(tokens, stock), worth: ctx.worth, byKind,
    ...(Object.keys(bySyn).length ? { bySynTeacher: bySyn } : {}),
  };
}

/** The player's draw for a base design (today's stock); `tokens` defaults to the design's (a continue run draws its
 *  parent's plus its added tokens, RD-T02). */
export function playerDraw(s: GameStateV2, d: BaseDesign, tokens: number = d.params * d.tpp): DataDraw {
  return drawData(s.player.dataPortfolio, tokens, stockCtx(s));
}

/** Public-web tokens the lab trains on without a licence (copyright litigation, finance copyrightQ; data.license 'web'):
 *  the whole world stock today until the lab licenses it. */
export function unlicensedPublicT(s: GameStateV2): number {
  const u = publicUse(s.player.dataPortfolio);
  return u && !u.licensed ? webStockT(yearOfDay(s.time.day)) : 0;
}

// ───────────────────────────── deals (licences) ─────────────────────────────

/** The licensed text a deal adds (one licensed-text product: every deal joins the `licensed` asset). */
export const licenceAsset = (tokensT: number, day: number): OwnedDataAsset => ({ id: 'licensed', kind: 'licensed', tokensT, day });
const ownedById = (p: DataPortfolio, id: string) => p.assets.find((a): a is OwnedDataAsset => a.kind !== 'public' && a.id === id);

/** Add a delivered asset: merged into the asset with the same id (tokens summed; `day` = the last delivery, a synthetic
 *  asset keeps its first generation day), else appended. */
export function addAsset(p: DataPortfolio, x: OwnedDataAsset) {
  const a = ownedById(p, x.id);
  if (!a) p.assets.push({ ...x });
  else {
    if (x.tokensT > 0) a.tokensT += x.tokensT;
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

// ───────────────────────────── synthetic data ─────────────────────────────

/** FLOP per generated token: the rephraser's 2·N per token read and written, at the lab's serving utilisation (prefill
 *  for the passage it reads, decode for the rewrite; the decode utilisation rises with the serving stack, as for any
 *  inference: models/stacks.ts decodeUtilNow). dataAssets REPHRASER_PARAMS, REPHRASE_IN_PER_OUT. */
export const synFlopPerToken = (s: GameStateV2) => 2 * REPHRASER_PARAMS * (REPHRASE_IN_PER_OUT / U_PREFILL + 1 / decodeUtilNow(s));
/** Generated tokens per H100e-day (an H100e-day = PEAK_FLOPS for a day; utilisation is in the FLOP per token). The same
 *  for every writer: a bigger model rephrases no better (R1 Q2). */
export const synTokensPerH100eDay = (s: GameStateV2) => (PEAK_FLOPS * 86400) / synFlopPerToken(s);
/** Generated tokens (T) from `h100eDays` of generation. */
export const synTokensT = (s: GameStateV2, h100eDays: number) => (h100eDays * synTokensPerH100eDay(s)) / 1e12;
/** The default writer of the lab's generated data: its internal research model (the version whose traits the data
 *  carries; the cost is the rephraser's whatever the writer). */
export const synTeacher = (s: GameStateV2) => internalVersion(s) ?? s.player.models.versions[s.player.models.versions.length - 1];

/** Daily synthetic generation from the synthetic pool (player). The tokens go to the writer's synthetic asset (its traits
 *  pass to bases trained on it). */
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
/** The synthetic asset a writer's data goes to (`syn:<versionId>`; a base trained on it inherits the writer's traits). */
export function synAssetFor(s: GameStateV2, t: ModelVersion | undefined, tokensT = 0): OwnedDataAsset {
  return { id: `syn:${t?.id ?? 'start'}`, kind: 'synthetic', tokensT, day: s.time.day, teacherId: t?.id };
}
function generate(s: GameStateV2, t: ModelVersion | undefined, h100e: number) {
  if (!(h100e > 0)) return;
  addAsset(s.player.dataPortfolio, synAssetFor(s, t, synTokensT(s, h100e)));
}

// ───────────────────────────── usage data ─────────────────────────────

/** Consented reply tokens (T/day) a deployment yields: its served output tokens (Deployment.servedTokensDay, set by the
 *  revenue system: Chat's users × their day's output, a sector product's work-hours × its output tokens per work-hour)
 *  × the channel's eligibility (consumer only) × the policy share. These are the model's replies; the users' own turns
 *  in the same conversations are USAGE_HUMAN_PER_REPLY × as many (usageAccrual). Spare compute (headroom kept on a
 *  product) serves no tokens (model v3 F6). */
export function usageTokensPerDay(s: GameStateV2, d: Deployment, share = s.player.dataPortfolio.usageShare): number {
  if (d.kind !== 'product' || d.status === 'withdrawn') return 0;
  return ((d.servedTokensDay ?? 0) * (USAGE_ELIGIBLE[d.channel] ?? 0) * share) / 1e12;
}
/** Consented reply tokens (T/day) all live products yield at policy share `share` (today's traffic; the usage-policy
 *  preview). */
export const usageRateAt = (s: GameStateV2, share: number) => s.player.deployments.reduce((a, d) => a + usageTokensPerDay(s, d, share), 0);
/** Human-written tokens (T) in conversations whose replies are `repliesT` (WildChat's 295 : 441, dataAssets). */
export const usageHumanT = (repliesT: number) => repliesT * USAGE_HUMAN_PER_REPLY;
/** Daily usage data from the live products: the users' turns join `usage` (real text), each product's replies join its
 *  model's synthetic asset (generated tokens, written by that model). */
export function usageAccrual(s: GameStateV2) {
  const p = s.player.dataPortfolio;
  let human = 0;
  for (const d of s.player.deployments) {
    const r = usageTokensPerDay(s, d, p.usageShare);
    if (!(r > 0)) continue;
    human += usageHumanT(r);
    addAsset(p, synAssetFor(s, versionById(s, d.versionId), r));
  }
  if (human > 0) addAsset(p, { id: 'usage', kind: 'usage', tokensT: human });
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
  const ctx = stockCtx(s);
  const b = s.player.models.bases[s.player.models.bases.length - 1]?.design ?? REFERENCE_BASE;
  const tokens = b.params * b.tpp;
  const read = (p: DataPortfolio) => {
    const d = drawData(p, tokens, ctx);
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
