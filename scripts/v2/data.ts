// The data stock (design/DATA-TRAINING.md §4.1, T4 + T5; src/engine/v2/production/data.ts; sources design/data/R1-sources.md).
// Owner: WS1.
// Guards: pretraining data is one text stock S = real text x (1 + kappa) x P21's worth, real = public web + licensed + the
//   users' own words x 0.2 (the web's quality adjustment), the rephrasings = kappa x real (automatic, nothing tracked), kappa = 2;
//   the web is one world stock growing 7 %/yr with game time; P10 raises kappa; usage gives human turns (295 per 441 reply
//   tokens) to the stock and nothing from the replies; the rephrasing cost is the 8B rephraser's FLOP on the real text's
//   growth; the rephrasings' writer is the cheapest model; a base of D tokens loses nothing while D <= S and loses what
//   Muennighoff gives beyond (the only data term in G); S5's AI-related share is per source; U01's presence follows the
//   synthetic share kappa/(1+kappa); the hazard filter costs BIO and CYBER a fixed amount and nothing else; one
//   licensed-text product delivers after the delay (the web licence adds none); expert data lives on the suites.
// Why: G, the safety signals and the data previews all read this one stock; a wrong sum, a stored synthetic count or a
//   frozen web moves every base the player trains, in every era.
// Cost: no sim (one newGame per start type, cloned per case; constructed portfolios); ≈ 5 CPU-s. Tier quick.
import { LICENCE, LICENCE_DELIVERY_DAYS, P10_KAPPA_RAISE, P21_WORTH_OOM, PUBLIC_WEB, REPHRASER_PARAMS, SYN_KAPPA, USAGE_HUMAN_PER_REPLY, USAGE_WORDS_QUALITY, WEB_LICENCE } from '../../src/data/v2/dataAssets';
import { HAZARD_FILTER_DG, REFERENCE_BASE, REPEAT_R_STAR } from '../../src/data/v2/runDesign';
import { EXPERT_START_T } from '../../src/data/v2/suites';
import { PEAK_FLOPS, U_PREFILL } from '../../src/data/v2/workTypes';
import { actionView } from '../../src/engine/v2';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { yearOfDay } from '../../src/engine/v2/models/capability';
import { effectiveTokens, fDataEff } from '../../src/engine/v2/models/effective';
import { planRun } from '../../src/engine/v2/models/runs';
import { decodeUtilNow } from '../../src/engine/v2/models/stacks';
import { completeSuiteWork, START_SUITE_FAMILIES, suiteExpertT, suiteRef, suiteWorkCost } from '../../src/engine/v2/models/suites';
import {
  deliverData, drawData, playerDraw, playerStock, startStockCtx, stockCtx, stockOf, stockParts, rephraseH100e, rephraserId, realGrowthPerDayT, synTokensPerH100eDay,
  unlicensedPublicT, usageAccrual, usageTokensPerDay, webStockT, type StockCtx,
} from '../../src/engine/v2/production/data';
import { AI_SOURCE_FRAC, AI_USAGE_FRAC, aiDataShare, baseSignals, SAFETY_PRETRAIN_AI_CUT, S5_AI, K_S5G, G_S5_0 } from '../../src/engine/v2/safety/traits';
import { u01SynMult } from '../../src/engine/v2/safety/umodes';
import type { BaseDesign, DataPortfolio, GameStateV2, LabKindId, OwnedDataAsset } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const T = 1e12;
const protos: Record<string, GameStateV2> = {};
const game = (labKind: LabKindId = 'leader'): GameStateV2 => structuredClone(protos[labKind] ??= newGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed: 2027, labKind, tutorial: false })));
const owned = (s: GameStateV2, id: string) => s.player.dataPortfolio.assets.find((a): a is OwnedDataAsset => a.kind !== 'public' && a.id === id);
const base = (o: Partial<BaseDesign> = {}): BaseDesign => ({ ...REFERENCE_BASE, ...o, curation: { ...REFERENCE_BASE.curation, ...(o.curation ?? {}) } });
const planBase = (s: GameStateV2, d: BaseDesign) => planRun(s, { kind: 'base', base: d, poolShare: 0.6 });
const ctxAt = (year: number, kappa = SYN_KAPPA, worth = 1): StockCtx => ({ year, kappa, worth, writerId: '' });
const pf = (assets: DataPortfolio['assets']): DataPortfolio => ({ assets, usageShare: 0.2, pending: [] });

// ---------- the start stock ----------
const s0 = game();
const C0 = startStockCtx();
const web0 = webStockT(C0.year);
const S0want = (web0 + 30) * (1 + SYN_KAPPA);
check(near(stockOf(s0.player.dataPortfolio, C0), S0want * T, 1e3) && near(playerStock(s0), S0want * T, 1e3) && near(C0.year, 2025.5, 1e-9),
  'start: S = (the web at mid-2025 + 30T licensed) × (1 + κ), the rephrasings included from day 0', `${(playerStock(s0) / T).toFixed(2)}T (web ${web0.toFixed(2)}T)`);
check((['safety', 'bigtech', 'breakaway'] as const).every((k) => playerStock(game(k)) === playerStock(s0)), 'start: every start type has the same stock');

// ---------- the public web: one world stock, 7 %/yr ----------
{
  const P: DataPortfolio = pf([{ id: 'public', kind: 'public', licensed: false }]);
  const w = (y: number) => stockParts(P, ctxAt(y)).webT;
  const sY = game();
  sY.time.day += 365 * 4;
  check(near(webStockT(PUBLIC_WEB.refYear), PUBLIC_WEB.stockT, 1e-12) && near(w(2031) / w(2026), 1.07 ** 5, 1e-12) && near(w(2034.5) / w(2025.5), 1.07 ** 9, 1e-12)
    && near(stockParts(sY.player.dataPortfolio, stockCtx(sY)).webT / stockParts(s0.player.dataPortfolio, stockCtx(s0)).webT, 1.07 ** (yearOfDay(sY.time.day) - yearOfDay(s0.time.day)), 1e-12),
    'web: 100T at mid-2024, × 1.07 a year between any two dates; a game four years on reads the grown stock', `2026 ${w(2026).toFixed(1)}T → 2031 ${w(2031).toFixed(1)}T`);
}

// ---------- rephrasings: automatic, kappa x real text ----------
{
  const R = 100;
  const P = (lic = 0, usage = 0): DataPortfolio => pf([{ id: 'licensed', kind: 'licensed', tokensT: R + lic }, { id: 'usage', kind: 'usage', tokensT: usage }]);
  const x = stockParts(P(), ctxAt(2025.5));
  const x2 = stockParts(P(R), ctxAt(2025.5));
  const xu = stockParts(P(0, 50), ctxAt(2025.5));
  check(near(x.synT, SYN_KAPPA * R, 1e-9) && near(x.realT * (1 + SYN_KAPPA), x.realT + x.synT, 1e-9) && near(x2.synT, 2 * x.synT, 1e-9),
    'rephrasings: κ × real text with no player action, S = real × (1 + κ); doubling real text doubles them', `${x.synT}T of ${x.realT}T real`);
  check(USAGE_WORDS_QUALITY === 0.2 && near(xu.usageT, 10, 1e-12) && near(xu.usageRawT, 50, 1e-12) && near(xu.realT, R + 10, 1e-9) && near(xu.synT, SYN_KAPPA * (R + 10), 1e-9),
    'users\' words count at 0.2 (the web\'s quality adjustment, 100T of 510T raw): 50T of words add 10T of real text and κ × 10T of rephrasings');
  const sP = game();
  sP.player.research.dataFx = { synKappa: P10_KAPPA_RAISE };
  const k0 = stockParts(s0.player.dataPortfolio, stockCtx(s0)).synT;
  const k1 = stockParts(sP.player.dataPortfolio, stockCtx(sP)).synT;
  check(near(k1 / k0, (SYN_KAPPA + P10_KAPPA_RAISE) / SYN_KAPPA, 1e-12) && k1 > k0, 'rephrasings: P10 (the data flywheel) raises κ, so they grow by its effect', `${k0.toFixed(0)} → ${k1.toFixed(0)}T`);
}

// ---------- the stock and the draw ----------
const P: DataPortfolio = pf([
  { id: 'public', kind: 'public', licensed: false },
  { id: 'licensed', kind: 'licensed', tokensT: 10 },
  { id: 'usage', kind: 'usage', tokensT: 40 },
]);
const CP: StockCtx = { ...ctxAt(2025.5), writerId: 'w' };
const realP = webStockT(2025.5) + 10 + 40 * USAGE_WORDS_QUALITY;
const synP = SYN_KAPPA * realP;
const wantS = realP + synP;
check(near(stockOf(P, CP), wantS * T, 1e3) && near(stockOf(P, { ...CP, worth: 2 }), 2 * wantS * T, 1e3),
  'stock: S = (web + licensed + 0.2 × users\' words) × (1 + κ); P21 multiplies all of it', `${(stockOf(P, CP) / T).toFixed(1)}T (want ${wantS.toFixed(1)}T)`);
// The draw splits D over the sources ∝ their part of S; the synthetic part is all the writer's.
const dP = drawData(P, 150 * T, CP);
const kinds = dP.byKind;
const u = 150 / wantS;
check(near((kinds.public ?? 0) / T, webStockT(2025.5) * u, 1e-6) && near((kinds.synthetic ?? 0) / T, synP * u, 1e-6) && near((kinds.usage ?? 0) / T, 8 * u, 1e-6)
  && near(Object.values(kinds).reduce((a, x) => a + (x ?? 0), 0), 150 * T, 1e3) && near(dP.bySynTeacher?.w ?? 0, kinds.synthetic ?? 0, 1e3) && Object.keys(dP.bySynTeacher ?? {}).length === 1
  && near((kinds.synthetic ?? 0) / (150 * T), SYN_KAPPA / (1 + SYN_KAPPA), 1e-12),
  'draw: D splits over the sources ∝ their part of S (sums to D); the synthetic part is κ/(1+κ) of it and all the writer\'s', JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, +((x ?? 0) / T).toFixed(2)]))));

// ---------- repetition: the only data term ----------
const N = 1e12;
for (const [D, label] of [[0.5 * wantS * T, 'D = S/2'], [wantS * T, 'D = S']] as const) {
  const d = drawData(P, D, CP);
  check(d.dEff === D && fDataEff(N, D, d.dEff) === 1 && near(d.epochs, D / (wantS * T), 1e-12), `repetition: ${label} loses nothing (D_eff = D, f_data = 1)`, `epochs ${d.epochs.toFixed(3)}`);
}
{
  const S = wantS * T;
  const d = drawData(P, 4 * S, CP);
  const muen = S * (1 + REPEAT_R_STAR * (1 - Math.exp(-3 / REPEAT_R_STAR)));
  const f = fDataEff(N, 4 * S, d.dEff);
  const big = drawData({ ...P, assets: [...P.assets, { id: 'licensed2', kind: 'licensed', tokensT: 300 }] }, 4 * S, CP);
  check(near(d.dEff, muen, 1e-6 * muen) && near(d.epochs, 4, 1e-12) && f < 1 && fDataEff(N, 4 * S, big.dEff) > f,
    'repetition: D = 4S keeps Muennighoff\'s S·(1 + R*(1 − e^(−3/R*))) effective tokens (f_data < 1); a bigger stock loses less',
    `D_eff ${(d.dEff / S).toFixed(3)} S, f_data ${f.toFixed(4)}`);
}
// In G: the reference base on the start stock has no data term; a base 4× the stock pays exactly log10 f_data, nothing else.
{
  const S = playerStock(s0);
  const L = planBase(s0, base()).limits!;
  check(L.fData === 1 && L.gPre.data === 0 && near(L.stock, S, 1e3) && near(L.epochs, (REFERENCE_BASE.params * REFERENCE_BASE.tpp) / S, 1e-12) && L.epochs < 1 && Object.keys(L.sD).length === 0,
    'G: the reference base B0 (141T) fits in the start stock: no data term and no domain offset', `epochs ${L.epochs.toFixed(3)} of ${(S / T).toFixed(1)}T`);
  const tokens = 4 * S;
  const params = tokens / REFERENCE_BASE.tpp;
  const L4 = planBase(game(), base({ params })).limits!;
  const want = Math.log10(fDataEff(params, tokens, effectiveTokens(tokens, S)));
  check(near(L4.epochs, 4, 1e-9) && near(L4.gPre.data, want, 1e-12) && want < 0 && near(L4.gPre.total, L4.gPre.flop + L4.gPre.recipe + L4.gPre.shape + L4.gPre.over + L4.gPre.data + L4.gPre.design, 1e-9),
    'G: a base of 4 × the stock pays log₁₀ f_data(Muennighoff) and G has no other data part', `data ${L4.gPre.data.toFixed(4)} OOM`);
}
// P21 multiplies the stock: same tokens, fewer epochs.
{
  const sW = game();
  sW.player.research.dataFx = { worthOom: P21_WORTH_OOM };
  const d = playerDraw(sW, base());
  check(near(d.stock, playerStock(s0) * 10 ** P21_WORTH_OOM, 1e3) && near(d.epochs, playerDraw(s0, base()).epochs / 10 ** P21_WORTH_OOM, 1e-12), 'P21: data efficiency multiplies the stock (the same base reads it fewer times)',
    `S ${(d.stock / T).toFixed(0)}T`);
}

// ---------- U01: presence follows the generated share of a base's tokens ----------
check(u01SynMult(0) === 1 && near(u01SynMult(0.5), 1.5, 1e-12) && near(u01SynMult(0.25), 1.25, 1e-12) && u01SynMult(0.9) === 1.5,
  'U01: no generated data ×1, the old preset\'s share (0.5 [D]) ×1.5, linear between, capped at 1.5', `${u01SynMult(0.25)}`);

// ---------- S5: AI-related share per source ----------
{
  const only = (k: 'public' | 'licensed' | 'usage' | 'synthetic') => aiDataShare({ tokens: 10 * T, byKind: { [k]: 10 * T } });
  check(near(only('public'), AI_SOURCE_FRAC.public, 1e-12) && near(only('usage'), AI_USAGE_FRAC, 1e-12) && near(only('synthetic'), AI_SOURCE_FRAC.synthetic, 1e-12)
    && near(aiDataShare({ tokens: 10 * T, byKind: { public: 5 * T, usage: 5 * T } }), (AI_SOURCE_FRAC.public + AI_USAGE_FRAC) / 2, 1e-12)
    && near(aiDataShare({ tokens: 10 * T, byKind: { public: 10 * T } }, true), AI_SOURCE_FRAC.public * (1 - SAFETY_PRETRAIN_AI_CUT), 1e-12),
    'S5: the AI-related share is Σ source share × its fraction (usage transcripts 25%); safety pretraining cuts it');
  const L = planBase(s0, base()).limits!;
  const sg = baseSignals(base(), { gPre: L.gPre.total, draw: L.draw });
  const pU = structuredClone(s0.player.dataPortfolio);
  (pU.assets.find((a) => a.kind === 'usage') as OwnedDataAsset).tokensT = 200;
  const sgU = baseSignals(base(), { gPre: L.gPre.total, draw: drawData(pU, L.tokens, stockCtx(s0)) });
  check(near(sg.S5, S5_AI + K_S5G * Math.max(0, L.gPre.total - G_S5_0), 1e-12) && sgU.S5 > sg.S5,
    'S5: the reference base reads the reference share (its AI-data term is S5_AI); more usage data in the stock raises it', `S5 ${sg.S5.toFixed(4)} → ${sgU.S5.toFixed(4)}`);
}

// ---------- hazard filter: a direct BIO / CYBER cost ----------
{
  const sH = game();
  sH.player.tree['T-FILTER'] = { ...(sH.player.tree['T-FILTER'] ?? {}), status: 'known' } as never;
  const off = planBase(sH, base());
  const on = planBase(sH, base({ curation: { hazard: true, safetyPretrain: false } }));
  const dd = (d: 'BIO' | 'CYBER' | 'CODE' | 'SOCIAL') => (on.g.gD?.[d] ?? NaN) - (off.g.gD?.[d] ?? NaN);
  check(!on.reason && near(dd('BIO'), HAZARD_FILTER_DG.BIO!, 1e-12) && near(dd('CYBER'), HAZARD_FILTER_DG.CYBER!, 1e-12) && dd('CODE') === 0 && dd('SOCIAL') === 0
    && on.limits!.gPre.total === off.limits!.gPre.total && on.limits!.draw.dEff === off.limits!.draw.dEff,
    'hazard filter: BIO and CYBER lose exactly HAZARD_FILTER_DG; other domains, general G and the draw unchanged', `BIO ${dd('BIO').toFixed(4)}, CYBER ${dd('CYBER').toFixed(4)}`);
}

// ---------- licences: one licensed-text product; the web licence ----------
const deliverAt = (s: GameStateV2, day: number) => {
  const d0 = s.time.day;
  s.time.day = day;
  deliverData(s);
  s.time.day = d0;
};
{
  const sL = game();
  sL.player.finance.cash = 100;
  const S0 = playerStock(sL);
  const lic0 = owned(sL, 'licensed')!.tokensT;
  const pv = actionView(sL, 'data.license', { tokensT: 1 });
  const err = act(sL, 'data.license', { tokensT: 1 });
  const pend = sL.player.dataPortfolio.pending;
  check(!err && near(sL.player.finance.cash, 100 - LICENCE.priceBPerT, 1e-9) && pend.length === 1 && pend[0].due === sL.time.day + LICENCE_DELIVERY_DAYS && playerStock(sL) === S0,
    'licence: cash at signing (1T at the one price), tokens pending, the stock unchanged until delivery', err ?? `cash ${sL.player.finance.cash}`);
  deliverAt(sL, sL.time.day + LICENCE_DELIVERY_DAYS - 1);
  const early = owned(sL, 'licensed')!.tokensT;
  deliverAt(sL, sL.time.day + LICENCE_DELIVERY_DAYS);
  const txt = pv.gains.map((g) => g.target).join(' ');
  const dS = playerStock(sL) - S0;
  // 1T of real text adds itself and κ·1T of rephrasings.
  const wantDS = 1 + SYN_KAPPA;
  check(early === lic0 && owned(sL, 'licensed')!.tokensT === lic0 + 1 && sL.player.dataPortfolio.pending.length === 0 && near(dS, wantDS * T, 1e3) && dS > T
    && sL.player.dataPortfolio.assets.filter((a) => a.kind === 'licensed').length === 1 && /data stock \d+ → \d+T/.test(txt),
    'licence: on its due day the licensed text joins the one licensed asset (S +1T and its κ rephrasings, as the preview said)', `${txt} · +${(dS / T).toFixed(3)}T`);
  const sW = game();
  sW.player.finance.cash = 100;
  const SW = playerStock(sW);
  const unl = unlicensedPublicT(sW);
  const errW = act(sW, 'data.license', { domain: 'web' });
  check(!errW && near(unl, webStockT(yearOfDay(sW.time.day)), 1e-12) && unlicensedPublicT(sW) === 0 && playerStock(sW) === SW && sW.player.dataPortfolio.pending.length === 0
    && near(sW.player.finance.cash, 100 - (WEB_LICENCE.baseB + WEB_LICENCE.perTB * unl), 1e-9) && act(sW, 'data.license', { domain: 'web' }) === 'The crawl is already licensed',
    'web licence: licenses today\'s web stock for $1B + $0.005B/T, adds no tokens, once', errW ?? `${unl.toFixed(1)}T`);
}

// ---------- rephrasing cost, its writer, and usage accrual ----------
{
  const sS = game();
  const growth = (webStockT(yearOfDay(sS.time.day)) * Math.log(1 + PUBLIC_WEB.growth)) / 365;
  const perToken = 2 * REPHRASER_PARAMS * (1 / U_PREFILL + 1 / decodeUtilNow(sS));
  const want = (SYN_KAPPA * growth * T * perToken) / (PEAK_FLOPS * 86400);
  check(want > 0 && near(realGrowthPerDayT(sS), growth, 1e-9 * growth) && near(synTokensPerH100eDay(sS), (PEAK_FLOPS * 86400) / perToken, 1e-6) && near(rephraseH100e(sS), want, 1e-9 * want) && rephraseH100e(sS) < 0.01 * sS.player.computeOnline,
    'rephrasing cost: κ × the web\'s growth at the 8B rephraser\'s FLOP per token (serving utilisation), a sliver of the fleet', `${want.toFixed(0)} H100e of ${sS.player.computeOnline.toFixed(0)}`);
  const sW = game();
  const v0 = sW.player.models.versions[0];
  const cheap = { ...structuredClone(v0), id: 'VCHEAP', fpt: Math.min(...sW.player.models.versions.map((v) => v.fpt)) / 4 };
  const dear = { ...structuredClone(v0), id: 'VDEAR', fpt: Math.max(...sW.player.models.versions.map((v) => v.fpt)) * 4 };
  sW.player.models.versions.push(dear, cheap);
  const other = structuredClone(sW);
  other.player.models.versions = [];
  check(rephraserId(sW) === 'VCHEAP' && stockCtx(sW).writerId === 'VCHEAP' && rephraserId(other) === '' && (drawData(sW.player.dataPortfolio, 1e14, stockCtx(sW)).bySynTeacher?.VCHEAP ?? 0) > 0,
    'writer: the rephrasings are written by the lab\'s cheapest model (lowest FLOP per token); none → the start\'s pre-game writer');
  const sU = game();
  const consumer = sU.player.deployments.find((d) => d.kind === 'product' && d.channel === 'consumer' && d.status !== 'withdrawn');
  const api = sU.player.deployments.find((d) => d.kind === 'product' && d.channel === 'api');
  for (const d of sU.player.deployments) d.servedTokensDay = 0;
  if (consumer) consumer.servedTokensDay = 2 * T;
  if (api) api.servedTokensDay = 5 * T;
  const u0 = owned(sU, 'usage')!.tokensT;
  const n0 = sU.player.dataPortfolio.assets.length;
  const S1 = playerStock(sU);
  usageAccrual(sU);
  const share = sU.player.dataPortfolio.usageShare;
  const human = owned(sU, 'usage')!.tokensT - u0;
  check(!!consumer && near(usageTokensPerDay(sU, consumer), 2 * share, 1e-12) && near(human, 2 * share * USAGE_HUMAN_PER_REPLY, 1e-12) && sU.player.dataPortfolio.assets.length === n0
    && near(playerStock(sU) - S1, human * USAGE_WORDS_QUALITY * (1 + SYN_KAPPA) * T, 1e3) && (!api || usageTokensPerDay(sU, api) === 0),
    'usage: the users\' words (295 per 441 reply tokens kept) join usage and count at 0.2 with their rephrasings; replies add nothing to the stock; API traffic adds none',
    `+${human.toFixed(3)}T words`);
}

// ---------- expert data belongs to the suites ----------
{
  const sE = game();
  const f = START_SUITE_FAMILIES[0];
  const add = suiteWorkCost(sE, f, 'build').tokensT;
  completeSuiteWork(sE, makeCtx(sE), suiteRef(f, 'build'));
  check(START_SUITE_FAMILIES.every((x) => suiteExpertT(s0, x) === EXPERT_START_T) && near(suiteExpertT(sE, f), EXPERT_START_T + add, 1e-15)
    && !sE.player.dataPortfolio.assets.some((a) => (a.kind as string) === 'expert') && playerStock(sE) === playerStock(s0),
    'expert data: each start suite holds E₀; a build adds its tokens to the suite, not to the pretraining stock', `${f}: ${suiteExpertT(sE, f)}T`);
}

finish('data');
