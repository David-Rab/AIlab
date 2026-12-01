// The data stock (design/DATA-TRAINING.md §4, T4; src/engine/v2/production/data.ts). Owner: WS1.
// Guards: pretraining data is one text stock S = Σ tokens × worth over the sources (public web, licensed, usage, synthetic;
//   × P21's worth); a base of D tokens loses nothing while D ≤ S and loses what Muennighoff gives beyond (the only data
//   term in G); the AI-related share of a base's tokens (S5) is per source; the hazard filter costs BIO and CYBER a fixed
//   amount and nothing else; one licensed-text product delivers its tokens after the delay (the web licence adds none);
//   synthetic and usage data accrue as before; expert data lives on the suites.
// Why: G, the safety signal S5 and the data previews all read this one stock; a wrong sum or a leaking domain term moves
//   every base the player trains.
// Cost: no sim (one newGame per start type, cloned per case; constructed portfolios); ≈ 5 CPU-s. Tier quick.
import { LICENCE, LICENCE_DELIVERY_DAYS, P21_WORTH_OOM, PUBLIC_WEB, SYN_Q, USAGE_QUALITY, WEB_LICENCE } from '../../src/data/v2/dataAssets';
import { HAZARD_FILTER_DG, REFERENCE_BASE, REPEAT_R_STAR } from '../../src/data/v2/runDesign';
import { EXPERT_START_T } from '../../src/data/v2/suites';
import { actionView } from '../../src/engine/v2';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { gOfBuild, gV0 } from '../../src/engine/v2/models/capability';
import { effectiveTokens, fDataEff } from '../../src/engine/v2/models/effective';
import { planRun } from '../../src/engine/v2/models/runs';
import { completeSuiteWork, START_SUITE_FAMILIES, suiteExpertT, suiteRef, suiteWorkCost } from '../../src/engine/v2/models/suites';
import {
  deliverData, drawData, playerDraw, playerStock, stockOf, syntheticAccrual, syntheticQuality, synTeacher, synTokensT, unlicensedPublicT, usageAccrual, usageTokensPerDay,
} from '../../src/engine/v2/production/data';
import { AI_SOURCE_FRAC, AI_USAGE_FRAC, aiDataShare, baseSignals, SAFETY_PRETRAIN_AI_CUT, S5_AI, K_S5G, G_S5_0 } from '../../src/engine/v2/safety/traits';
import type { BaseDesign, DataPortfolio, GameStateV2, LabKindId, OwnedDataAsset } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const T = 1e12;
const protos: Record<string, GameStateV2> = {};
const game = (labKind: LabKindId = 'leader'): GameStateV2 => structuredClone(protos[labKind] ??= newGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed: 2027, labKind, tutorial: false })));
const owned = (s: GameStateV2, id: string) => s.player.dataPortfolio.assets.find((a): a is OwnedDataAsset => a.kind !== 'public' && a.id === id);
const base = (o: Partial<BaseDesign> = {}): BaseDesign => ({ ...REFERENCE_BASE, ...o, curation: { ...REFERENCE_BASE.curation, ...(o.curation ?? {}) } });
const planBase = (s: GameStateV2, d: BaseDesign) => planRun(s, { kind: 'base', base: d, poolShare: 0.6 });

// ---------- the stock: S = Σ tokens × worth ----------
const s0 = game();
check(near(stockOf(s0.player.dataPortfolio), 310 * T, 1e3) && near(playerStock(s0), 310 * T, 1e3),
  'start: S = 270T crawl + 30T licensed + 0.5 × 20T synthetic = 310T', `${(stockOf(s0.player.dataPortfolio) / T).toFixed(3)}T`);
check((['safety', 'bigtech', 'breakaway'] as const).every((k) => stockOf(game(k).player.dataPortfolio) === stockOf(s0.player.dataPortfolio)), 'start: every start type has the same stock');
// A constructed portfolio: every source with a known worth; two synthetic teachers.
const P: DataPortfolio = {
  assets: [
    { id: 'public', kind: 'public', coverage: 0.5, licensed: false },
    { id: 'licensed', kind: 'licensed', tokensT: 10 },
    { id: 'usage', kind: 'usage', tokensT: 40 },
    { id: 'syn:a', kind: 'synthetic', tokensT: 100, quality: 0.6, teacherId: 'a' },
    { id: 'syn:b', kind: 'synthetic', tokensT: 50, quality: 1.2, teacherId: 'b' },
  ],
  usageShare: 0.2, pending: [],
};
const wantS = 0.5 * PUBLIC_WEB.stockT * 1 + 10 * 1 + 40 * USAGE_QUALITY + 100 * 0.6 + 50 * 1.2; // 150 + 10 + 20 + 60 + 60 = 300T
check(near(stockOf(P), wantS * T, 1e3) && near(stockOf(P, 2), 2 * wantS * T, 1e3), 'stock: S sums every source × its worth (crawl share of the web, licensed 1, usage 0.5, synthetic its own); P21 multiplies all of it',
  `${(stockOf(P) / T).toFixed(1)}T (want ${wantS}T)`);
// The draw splits D over the sources in proportion to their worth × tokens (S5 and the teachers' traits read the split).
const dP = drawData(P, 150 * T);
const kinds = dP.byKind;
check(near((kinds.public ?? 0) / T, 75, 1e-6) && near((kinds.synthetic ?? 0) / T, 60, 1e-6) && near((kinds.usage ?? 0) / T, 10, 1e-6)
  && near(Object.values(kinds).reduce((a, x) => a + (x ?? 0), 0), 150 * T, 1e3) && near((dP.bySynTeacher?.a ?? 0) + (dP.bySynTeacher?.b ?? 0), kinds.synthetic ?? 0, 1e3) && near(dP.bySynTeacher?.a ?? 0, dP.bySynTeacher?.b ?? 0, 1e3),
  'draw: D splits over the sources ∝ worth × tokens (sums to D; teachers a and b, 60T each in the stock, draw alike)', JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, +((x ?? 0) / T).toFixed(2)]))));

// ---------- repetition: the only data term ----------
const N = 1e12;
for (const [D, label] of [[0.5 * wantS * T, 'D = S/2'], [wantS * T, 'D = S']] as const) {
  const d = drawData(P, D);
  check(d.dEff === D && fDataEff(N, D, d.dEff) === 1 && near(d.epochs, D / (wantS * T), 1e-12), `repetition: ${label} loses nothing (D_eff = D, f_data = 1)`, `epochs ${d.epochs.toFixed(3)}`);
}
{
  const S = wantS * T;
  const d = drawData(P, 4 * S);
  const muen = S * (1 + REPEAT_R_STAR * (1 - Math.exp(-3 / REPEAT_R_STAR)));
  const f = fDataEff(N, 4 * S, d.dEff);
  const big = drawData({ ...P, assets: [...P.assets, { id: 'licensed2', kind: 'licensed', tokensT: 300 }] }, 4 * S);
  check(near(d.dEff, muen, 1e-6 * muen) && near(d.epochs, 4, 1e-12) && f < 1 && fDataEff(N, 4 * S, big.dEff) > f,
    'repetition: D = 4S keeps Muennighoff\'s S·(1 + R*(1 − e^(−3/R*))) effective tokens (f_data < 1); a bigger stock loses less',
    `D_eff ${(d.dEff / S).toFixed(3)} S, f_data ${f.toFixed(4)}`);
}
// In G: the reference base on the start stock has no data term; a base 4× the stock pays exactly log10 f_data, nothing else.
{
  const L = planBase(s0, base()).limits!;
  check(L.fData === 1 && L.gPre.data === 0 && near(L.stock, 310 * T, 1e3) && near(L.epochs, (REFERENCE_BASE.params * REFERENCE_BASE.tpp) / (310 * T), 1e-12) && Object.keys(L.sD).length === 0,
    'G: the reference base B0 (141T on 310T) has no data term and no domain offset', `epochs ${L.epochs.toFixed(3)}`);
  const tokens = 4 * 310 * T;
  const params = tokens / REFERENCE_BASE.tpp;
  const L4 = planBase(game(), base({ params })).limits!;
  const want = Math.log10(fDataEff(params, tokens, effectiveTokens(tokens, 310 * T)));
  check(near(L4.epochs, 4, 1e-9) && near(L4.gPre.data, want, 1e-12) && want < 0 && near(L4.gPre.total, L4.gPre.flop + L4.gPre.recipe + L4.gPre.shape + L4.gPre.over + L4.gPre.data + L4.gPre.design, 1e-9),
    'G: a base of 4 × the stock pays log₁₀ f_data(Muennighoff) and G has no other data part', `data ${L4.gPre.data.toFixed(4)} OOM`);
}
// P21 multiplies the stock: same tokens, fewer epochs.
{
  const sW = game();
  sW.player.research.dataFx = { synQMax: 0, worthOom: P21_WORTH_OOM };
  const d = playerDraw(sW, base());
  check(near(d.stock, 310 * T * 10 ** P21_WORTH_OOM, 1e3) && near(d.epochs, playerDraw(s0, base()).epochs / 10 ** P21_WORTH_OOM, 1e-12), 'P21: data efficiency multiplies the stock (the same base reads it fewer times)',
    `S ${(d.stock / T).toFixed(0)}T`);
}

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
  const sgU = baseSignals(base(), { gPre: L.gPre.total, draw: drawData(pU, L.tokens) });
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
  check(early === lic0 && owned(sL, 'licensed')!.tokensT === lic0 + 1 && sL.player.dataPortfolio.pending.length === 0 && near(playerStock(sL) - S0, 1 * T, 1e3)
    && sL.player.dataPortfolio.assets.filter((a) => a.kind === 'licensed').length === 1 && /data stock 310 → 311T/.test(txt),
    'licence: on its due day the licensed text joins the one licensed asset (S +1T, as the preview said)', txt);
  const sW = game();
  sW.player.finance.cash = 100;
  const SW = playerStock(sW);
  const errW = act(sW, 'data.license', { domain: 'web' });
  check(!errW && unlicensedPublicT(sW.player.dataPortfolio) === 0 && playerStock(sW) === SW && sW.player.dataPortfolio.pending.length === 0
    && near(sW.player.finance.cash, 100 - (WEB_LICENCE.baseB + WEB_LICENCE.perTB * 270), 1e-9) && act(sW, 'data.license', { domain: 'web' }) === 'The crawl is already licensed',
    'web licence: licenses the crawl for $1B + $0.005B/T, adds no tokens, once', errW ?? '');
}

// ---------- synthetic and usage accrual ----------
{
  const sS = game();
  const t = synTeacher(sS)!;
  sS.player.split.synthetic = 0.1;
  const id = `syn:${t.id}`;
  const before = owned(sS, id)?.tokensT ?? 0;
  syntheticAccrual(sS);
  const a = owned(sS, id)!;
  const added = synTokensT(t, sS.player.computeOnline * 0.1);
  check(added > 0 && near(a.tokensT - before, added, 1e-12) && near(a.quality ?? 0, syntheticQuality(gOfBuild(t.build!), gV0(sS.hidden.timeline), SYN_Q.max), 1e-12) && a.teacherId === t.id
    && near(playerStock(sS) - playerStock(s0), (a.quality ?? 0) * added * T, 1e3),
    'synthetic: a day of generation adds the pool\'s tokens to its teacher\'s asset at the teacher\'s quality (its worth in S)', `+${added.toFixed(4)}T q ${(a.quality ?? 0).toFixed(3)}`);
  const sU = game();
  const consumer = sU.player.deployments.find((d) => d.kind === 'product' && d.channel === 'consumer' && d.status !== 'withdrawn');
  const api = sU.player.deployments.find((d) => d.kind === 'product' && d.channel === 'api');
  for (const d of sU.player.deployments) d.servedTokensDay = 0;
  if (consumer) consumer.servedTokensDay = 2 * T;
  if (api) api.servedTokensDay = 5 * T;
  const u0 = owned(sU, 'usage')!.tokensT;
  usageAccrual(sU);
  const share = sU.player.dataPortfolio.usageShare;
  check(!!consumer && near(owned(sU, 'usage')!.tokensT - u0, 2 * share, 1e-12) && (!api || usageTokensPerDay(sU, api) === 0),
    'usage: a day of consumer traffic adds served tokens × the policy share; API traffic adds none', `+${(owned(sU, 'usage')!.tokensT - u0).toFixed(3)}T`);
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
