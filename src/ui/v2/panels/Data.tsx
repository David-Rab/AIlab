// TRAINING › Data (UB-B; approved mockups design/ux/mockups/rd/train-data.png, train-data-drawer.png; DATA-b.md).
// HOME of: whether the data is enough for the next new base (reads per token of the stock against the 1 and 4 marks),
// the data stock S, new data a day, the stock by source (with the next base's draw per source), rephrasing
// writer and against its cap, the four sources (tokens, today's flow; usage policy, the writing model) and the licence drawer
// (L2: licensed text or the crawl, amount, before → after). Reads facts and the lab's own forecasts only (runCard of the
// default new base). One stock since DATA-TRAINING §4 (T4); T6 redesigns this panel.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, ChevronRight, Database, Gem, Globe, Info, Layers, MessagesSquare, ShoppingCart, Sparkles, TrendingUp, X, type LucideIcon } from 'lucide-react';
import { LICENCE_SIZE_T, type UsageLevel } from '../../../data/v2/dataAssets';
import { dataPortfolioView, dateOf, fmtDate, licenceForm, usageLevels, versionById, type DataPortfolioView, type runCard } from '../../../engine/v2';
import type { GameStateV2 } from '../../../engine/v2';
import { store } from '../store';
import { ActBtn, Term, Tip, TipCard, type Params } from '../ui';
import { Card } from '../kit';
import * as F from '../fmt';
import { fmtParams } from './Models';
import './data.css';

type Src = 'public' | 'licensed' | 'usage' | 'synthetic';
/** Source colours (DATA-b.md; dataviz validator, dark mode on the panel surface). */
const SRC: Record<Src, { label: string; term: string; icon: LucideIcon; color: string }> = {
  public: { label: 'Public web', term: 'publicWeb', icon: Globe, color: '#3987e5' },
  licensed: { label: 'Licensed', term: 'licensedData', icon: BookOpen, color: '#d55181' },
  usage: { label: 'Usage', term: 'usageData', icon: MessagesSquare, color: '#c98500' },
  synthetic: { label: 'Generated', term: 'syntheticData', icon: Sparkles, color: '#9085e9' },
};
const STACK: Src[] = ['public', 'licensed', 'usage', 'synthetic'];
/** Re-reading up to about 4 times costs almost nothing (Muennighoff et al. 2023; production/data.ts). */
const FREE_READS = 4;

/** Tokens given in trillions: 310T, 7.5T, 50B, 2.0B, 400M. */
export const tokT = (t: number) => {
  const a = Math.abs(t);
  if (a >= 100) return `${Math.round(t).toLocaleString('en-US')}T`;
  if (a >= 1) return `${t.toFixed(1)}T`;
  if (a >= 0.001) return `${+(t * 1000).toFixed(a >= 0.1 ? 0 : 1)}B`;
  if (a === 0) return '0T';
  return `${Math.round(t * 1e6)}M`;
};
export type BaseCard = ReturnType<typeof runCard> | undefined;

/** Data verdict for a new base (NEW readout, DATA-b): Enough while the draw keeps its effective compute (re-reading up to
 *  ~4 times is nearly free), Short once repetition costs it. The same rule as Next run's Data limit. */
export function dataVerdict(card: BaseCard): { reads: number; short: boolean } | undefined {
  const L = card?.limits;
  if (!L) return undefined;
  return { reads: L.tokens / Math.max(1, L.stock), short: L.fData < 0.99 };
}

export function DataView({ s, nextBase }: { s: GameStateV2; nextBase: () => BaseCard }) {
  const key = `${s.time.day}|${s.player.finance.cash.toFixed(3)}|${JSON.stringify(s.player.dataPortfolio)}`;
  const d = useMemo(() => {
    const v = dataPortfolioView(s);
    const card = nextBase();
    return { v, card, verdict: dataVerdict(card) };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="dv" data-test="data-view">
      <div className="dv-tiles">
        <EnoughTile s={s} card={d.card} verdict={d.verdict} />
        <StockTile v={d.v} />
        <NewDataTile v={d.v} card={d.card} />
      </div>
      <div className="dv-main">
        <div className="dv-left">
          <StockChart v={d.v} card={d.card} />
        </div>
        <Sources s={s} v={d.v} openLicence={() => setDrawer(true)} />
      </div>
      {drawer && <LicenceDrawer s={s} v={d.v} verdict={d.verdict} close={() => setDrawer(false)} />}
    </div>
  );
}

// ───────── L1 tiles ─────────
function EnoughTile({ s, card, verdict }: { s: GameStateV2; card: BaseCard; verdict?: { reads: number; short: boolean } }) {
  const L = card?.limits;
  if (!L || !verdict) {
    return (
      <Card className="dv-tile" home="dataEnough" title={<span className="row-i"><Database size={15} />Enough for the next run?</span>}>
        <div className="dim small">{s.player.models.bases.length ? 'Only a new base model reads pretraining data.' : 'No new base model can be planned yet.'}</div>
      </Card>
    );
  }
  const MAX = 6;
  const x = (r: number) => `${(Math.min(MAX, r) / MAX) * 100}%`;
  const tip = () => (
    <TipCard title={<Term id="dataTokens">Reads per token</Term>} value={F.num(verdict.reads, 2)} rows={[
      { label: 'Tokens the new base draws', value: tokT(L.tokens / 1e12) },
      { label: <Term id="uniqueTokens">Your data stock</Term>, value: tokT(L.stock / 1e12) },
      { label: <Term id="dataWall">Effective compute kept</Term>, value: F.pct(L.fData) },
      { label: <Term id="dataWall">Lost to re-reading</Term>, value: F.pct(1 - L.fData) },
    ]} footer="Up to 1: no token read twice. Up to about 4: re-reading costs almost nothing. Beyond: each extra read is worth less.">How many times the next new base reads your data stock.</TipCard>
  );
  return (
    <Card className="dv-tile" home="dataEnough" title={<span className="row-i"><Database size={15} />Enough for the next run?</span>}
      right={<Tip content={() => <TipCard title={verdict.short ? 'Short' : 'Enough'}>{verdict.short ? 'The next new base re-reads its data so often that it loses effective compute.' : 'The next new base can read its data without losing effective compute.'}</TipCard>}><span className={`dv-verdict ${verdict.short ? 'short' : 'ok'}`} data-test="data-verdict">{verdict.short ? 'Short' : '✓ Enough'}</span></Tip>}>
      <div className="dv-enough">
        <Tip content={tip}><span className="dv-big" data-test="data-reads"><b className="num">{F.num(verdict.reads, 2)}</b> <Term id="dataTokens">reads per token</Term></span></Tip>
        <Tip as="div" content={tip}>
          <div className="dv-gauge" data-test="data-gauge">
            <i className="z z1" style={{ left: 0, width: x(1) }} /><i className="z z2" style={{ left: x(1), width: `calc(${x(FREE_READS)} - ${x(1)})` }} /><i className="z z3" style={{ left: x(FREE_READS), right: 0 }} />
            <b className="mk" style={{ left: x(verdict.reads) }} />
            <span className="t" style={{ left: 0 }}>0</span><span className="t" style={{ left: x(1) }}>1</span><span className="t" style={{ left: x(FREE_READS) }}>4</span><span className="t warn" style={{ left: `calc(${x(FREE_READS)} + 30px)` }}>short</span>
          </div>
        </Tip>
      </div>
      <div className="dv-sub small dim">New base, {fmtParams(L.params)} parameters, draws {tokT(L.tokens / 1e12)} of {tokT(L.stock / 1e12)}{verdict.reads <= 1 ? ', no token read twice' : <>, loses <Tip content={tip}><b className="num">{F.pct(1 - L.fData)}</b></Tip> to re-reading</>} <button className="tr-link" data-test="data-to-next" onClick={() => store.goto('blueprint', { tab: 'next' })}>Next run <ChevronRight size={11} /></button></div>
    </Card>
  );
}

function StockTile({ v }: { v: DataPortfolioView }) {
  return (
    <Card className="dv-tile" home="dataReadQuality" title={<span className="row-i"><Gem size={15} /><Term id="uniqueTokens">Data stock</Term></span>}>
      <Tip content={() => <TipCard title={<Term id="uniqueTokens">Data stock</Term>} value={tokT(v.stockT)} rows={[
        ...v.rows.filter((r) => r.tokensT > 0).map((r) => ({ label: `${SRC[r.kind as Src].label}: ${tokT(r.tokensT)}`, value: `counts ${tokT(r.weightedT * v.worth)}` })),
        ...(v.worth > 1.0001 ? [{ label: 'Data efficiency', value: `×${F.num(v.worth, 2)}` }] : []),
      ]}>Real text: the public web and licensed text count in full, your users&apos; own words at one fifth (like the web&apos;s quality adjustment). Your <Term id="syntheticData">rephrased</Term> text adds {F.num(v.synCap.kappa, 1)}× the real text. A new base reads this stock.</TipCard>}>
        <span className="dv-big" data-test="data-stock"><b className="num">{tokT(v.stockT)}</b> <span className="dim">web-equivalent tokens</span></span>
      </Tip>
      <div className="dv-sub small dim">from {tokT(v.tokensT)} tokens you hold</div>
    </Card>
  );
}

function NewDataTile({ v, card }: { v: DataPortfolioView; card: BaseCard }) {
  const draws = card?.limits ? card.limits.tokens / 1e12 : undefined;
  return (
    <Card className="dv-tile" home="dataNewPerDay" title={<span className="row-i"><TrendingUp size={15} />New data</span>}>
      <Tip content={() => <TipCard title="New real text a day" value={`+${tokT(v.realGrowthPerDayT)}`} rows={[{ label: <Term id="usageData">Your users’ words</Term>, value: `+${tokT(v.usagePerDayT)} (counts a fifth)` }]}>The web&apos;s growth plus your users&apos; words as they count in the stock. Your rephrased text grows with it, {F.num(v.synCap.kappa, 1)}× as much.</TipCard>}>
        <span className="dv-big" data-test="data-perday"><b className="num">+{tokT(v.realGrowthPerDayT)}</b> <span className="dim">real text a day</span></span>
      </Tip>
      <div className="dv-sub small dim">Users {tokT(v.usagePerDayT)}{draws !== undefined ? ` · a new base draws ${tokT(draws)}` : ''}</div>
    </Card>
  );
}
function StockChart({ v, card }: { v: DataPortfolioView; card: BaseCard }) {
  const L = card?.limits;
  const inStock = (k: Src) => (v.rows.find((r) => r.kind === k)?.weightedT ?? 0) * v.worth;
  const drawT = (k: Src) => (L ? (L.draw.byKind[k] ?? 0) / 1e12 : 0);
  const max = Math.max(1e-9, ...STACK.map((k) => Math.max(inStock(k), drawT(k))));
  const ticks = niceTicks(max);
  const w = (t: number) => `${(t / ticks[ticks.length - 1]) * 100}%`;
  return (
    <Card className="dv-dom" home="dataByDomain" title={<span className="row-i"><Layers size={15} /><Term id="uniqueTokens">Data stock</Term>&nbsp;by source</span>} sub="web-equivalent tokens"
      right={<span className="dv-legend small">{L && <span><i className="bk" />next run reads</span>}</span>}>
      <div className="dv-domgrid" data-test="data-sources-chart">
        {STACK.map((k) => {
          const I = SRC[k].icon;
          const t = inStock(k);
          const tip = () => (
            <TipCard title={<Term id={SRC[k].term}>{SRC[k].label}</Term>} value={tokT(t)} rows={[
              ...(L ? [{ label: 'Next new base reads', value: tokT(drawT(k)) }] : []),
            ]}>Your {SRC[k].label.toLowerCase()} data as it counts in the stock. The bracket is what the next new base reads of it.</TipCard>
          );
          return (
            <Tip key={k} as="div" content={tip}>
              <div className="dv-domrow" data-src={k}>
                <span className="dv-domname row-i small"><I size={13} />{SRC[k].label}</span>
                <span className="dv-track">
                  <span className="dv-stack" style={{ width: w(t) }}><i style={{ width: '100%', background: SRC[k].color }} /></span>
                  {L && <b className="dv-reads" style={{ width: w(drawT(k)) }} />}
                </span>
                <span className="num small r">{tokT(t)}</span>
              </div>
            </Tip>
          );
        })}
        <div className="dv-axis"><span /><span className="dv-ticks">{ticks.map((x) => <Tip key={x} content={() => <TipCard title="Tokens">Trillions of web-equivalent tokens.</TipCard>}><span className="tk" style={{ left: w(x) }}>{x === 0 ? 0 : `${x.toLocaleString('en-US')}T`}</span></Tip>)}</span><span /></div>
      </div>
    </Card>
  );
}
function niceTicks(max: number): number[] {
  const step = [10, 20, 50, 100, 200, 500, 1000, 2000].find((x) => max / x <= 5) ?? 5000;
  const out: number[] = [];
  for (let x = 0; x <= max + step * 0.999; x += step) out.push(x);
  return out;
}

// ───────── sources (L1 list, L2 controls) ─────────
function Sources({ s, v, openLicence }: { s: GameStateV2; v: DataPortfolioView; openLicence: () => void }) {
  const row = (k: Src) => v.rows.find((r) => r.kind === k);
  const lic = v.pending.filter((p) => p.kind === 'licensed');
  const licDay = (s.player.dataPortfolio.assets.find((a) => a.kind === 'licensed') as { day?: number } | undefined)?.day;
  const licWord = licDay === undefined ? `held since before ${fmtDate(dateOf(s, 0)).replace(/ \d+,/, '')}` : `last delivery ${fmtDate(dateOf(s, licDay))}`;
  const lv = usageLevels(s);
  const cur = lv.find((l) => l.current);
  const writer = versionById(s, v.writerId)?.name;
  const online = s.player.computeOnline;
  return (
    <Card className="dv-srcs" home="dataSources" title={<span className="row-i"><Layers size={15} /><Term id="dataPortfolio">Sources</Term></span>} sub="what you own and what each adds">
      <SrcLine k="public" r={row('public')} sub={<><Tip content={() => <TipCard title={<Term id="publicWeb">Public web</Term>} value={tokT(v.web.stockT)} rows={[{ label: 'Growth', value: `${F.pct(v.web.growth)} a year` }]}>The same for every lab: it gives no one an edge, it sets when the data runs short.</TipCard>}><span>grows {F.pct(v.web.growth)} a year, the same for every lab</span></Tip>{v.web.licensed ? <> · <span className="tone-pos">licensed</span></> : null}</>} />
      <SrcLine k="licensed" r={row('licensed')} sub={<>{licWord}</>}
        extra={<div className="row-i dv-sact"><button className="btn btn-sm" data-test="data-buy-licence" onClick={openLicence}><ShoppingCart size={13} />Buy a licence</button>
          <Tip content={() => <TipCard title="On the way" rows={lic.map((p) => ({ label: `${p.label} ${tokT(p.tokensT)}`, value: fmtDate(dateOf(s, p.due)) }))}>Licensed data arrives on its due day.</TipCard>}><span className="small dim" data-test="data-pending">{lic.length ? `${lic.length} on the way` : 'none on the way'}</span></Tip></div>} />
      <SrcLine k="usage" r={row('usage')} sub={<>your users&apos; own words in your products&apos; chats · <Tip content={() => <TipCard title={<Term id="usageData">Usage data a day</Term>} value={`+${tokT(v.usagePerDayT)}`} rows={[{ label: 'Your users’ words', value: `+${tokT(v.usagePerDayT)}` }]}>At today&apos;s traffic and your usage policy. Business and API customers&apos; chats are never used.</TipCard>}><b className="num">+{tokT(v.usagePerDayT)}</b></Tip> a day</>}
        extra={<div className="row-i dv-sact" data-test="usage-levels"><span className="small dim"><Term id="usageData">Usage policy</Term></span>
          <span className="seg">{lv.map((l) => l.current
            ? <Tip key={l.level} content={() => <TipCard title={l.label} rows={[{ label: 'Kept', value: F.pct(l.share) }, { label: 'A day', value: `+${tokT(l.perDayT)}` }]}>Your current policy.</TipCard>}><button className="seg-btn active" data-level={l.level}>{l.label}</button></Tip>
            : <span key={l.level} className="dv-useg" data-level={l.level}><ActBtn id="data.usagePolicy" testId={`data.usagePolicy.${l.level}`} params={{ level: l.level as UsageLevel }} label={l.label} /></span>)}</span>
          {lv.filter((l) => !l.current && cur && l.perDayT > cur.perDayT).map((l) => <span key={l.level} className="small dim">{l.label}: +{tokT(l.perDayT - (cur?.perDayT ?? 0))} a day</span>)}
        </div>} />
      <SrcLine k="synthetic" r={row('synthetic')} sub={<>{F.num(v.synCap.kappa, 1)}× your real text, kept up by a small model · <Tip content={() => <TipCard title={<Term id="syntheticData">Rephrasing</Term>} value={`${F.num(v.rephraseH100e, 0)} H100e`} rows={[{ label: 'Share of your compute', value: online > 0 ? F.pct(v.rephraseH100e / online, 2) : '—' }, { label: 'Written by', value: writer ?? 'the start model' }]} footer="Rephrasing takes none of your allocation: the compute is taken from what is idle.">A small model rewrites the new real text as it arrives. It is written by your cheapest model, and a base trained on it picks up that model&apos;s habits.</TipCard>}><span data-test="syn-cost">rephrasing uses <b className="num">{F.num(v.rephraseH100e, 0)}</b> H100e</span></Tip></>} />
    </Card>
  );
}
function SrcLine({ k, r, sub, extra }: { k: Src; r?: DataPortfolioView['rows'][number]; sub: ReactNode; extra?: ReactNode }) {
  const I = SRC[k].icon;
  return (
    <div className="dv-src" data-src={k}>
      <span className="dv-sic" style={{ background: SRC[k].color }}><I size={16} /></span>
      <div className="dv-sbody">
        <div className="row-i"><b><Term id={SRC[k].term}>{SRC[k].label}</Term></b><span className="sp" /><Tip content={() => <TipCard title={SRC[k].label} value={tokT(r?.tokensT ?? 0)} rows={[{ label: 'Counts in the stock', value: r && r.tokensT > 0 ? tokT(r.weightedT) : '—' }]}>Tokens you hold from this source.</TipCard>}><b className="num dv-stok" data-test={`src-tokens.${k}`}>{tokT(r?.tokensT ?? 0)}</b></Tip></div>
        <div className="small dim">{sub}</div>
        {extra}
      </div>
    </div>
  );
}

// ───────── licence drawer (L2) ─────────
const AMOUNTS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20].filter((x) => x >= LICENCE_SIZE_T.min && x <= LICENCE_SIZE_T.max);
function LicenceDrawer({ s, v, verdict, close }: { s: GameStateV2; v: DataPortfolioView; verdict?: { reads: number; short: boolean }; close: () => void }) {
  const [web, setWeb] = useState(false);
  const [ai, setAi] = useState(Math.max(0, AMOUNTS.indexOf(0.5)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.tip')) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  const params: Params = web ? { domain: 'web' } : { tokensT: AMOUNTS[ai] };
  const f = licenceForm(s, params);
  const d = f.delta;
  const have = v.rows.find((r) => r.kind === 'licensed')?.tokensT ?? 0;
  const rows: { k: string; label: ReactNode; a: ReactNode; b: ReactNode; tip: string }[] = web ? [
    { k: 'cost', label: 'Cost', a: '—', b: F.money(f.cashB), tip: '$1B plus a fee per crawled token not yet licensed.' },
    { k: 'unlicensed', label: 'Unlicensed tokens', a: tokT(f.unlicensedT), b: '0', tip: 'Ends the copyright-suit hazard on your crawl; the Creatives bloc approves.' },
  ] : [
    { k: 'cost', label: 'Cost', a: '—', b: F.money(f.cashB), tip: `Paid at signing ($${f.priceBPerT}B per T tokens).` },
    { k: 'arrives', label: 'Arrives', a: '', b: <>{fmtDate(dateOf(s, s.time.day + f.days))} <span className="dim">({f.days} d)</span></>, tip: 'Licensed text joins your data on its due day.' },
    { k: 'tokens', label: 'Licensed tokens', a: tokT(have), b: tokT(have + f.tokensT), tip: 'Licensed text you hold.' },
    ...(d ? [
      { k: 'stock', label: 'Data stock', a: tokT(d.stockT[0]), b: tokT(d.stockT[1]), tip: 'Your tokens at their worth: what a new base reads.' },
      { k: 'reads', label: 'Reads per token of a new base', a: F.num(d.epochs[0], 2), b: F.num(d.epochs[1], 2), tip: 'Of a base like your latest. Up to about 4 reads cost almost nothing.' },
    ] : []),
  ];
  const kinds: [boolean, string][] = [[false, 'Licensed text'], [true, 'Web crawl']];
  return (
    <>
      <div className="pf-scrim" onClick={close} />
      <aside className="pf-drawer dv-drawer" data-test="licence-drawer">
        <div className="pf-dh"><BookOpen size={18} className="dim" /><h2>Buy a licence</h2><span className="sp" /><button className="btn btn-sm btn-ghost" aria-label="Close" data-test="drawer-close" onClick={close}><X size={16} /></button></div>
        <div className="pf-sec"><div className="cap"><Term id="licensedData">What</Term></div>
          <div className="dv-pills" data-test="lic-domain">{kinds.map(([w, label]) => <button key={label} className={`dv-pill ${w === web ? 'on' : ''}`} data-opt={w ? 'web' : 'text'} onClick={() => setWeb(w)}>{label}</button>)}</div>
        </div>
        {!web && <>
          <div className="pf-sec"><div className="row-i"><span className="cap">Amount</span><span className="sp" /><b className="num" data-test="lic-amount">{tokT(AMOUNTS[ai])}</b></div>
            <input type="range" className="dv-range" min={0} max={AMOUNTS.length - 1} step={1} value={ai} data-test="lic-size" onChange={(e) => setAi(Number(e.target.value))} />
            <div className="row-i small dim"><span>{tokT(AMOUNTS[0])}</span><span className="sp" /><span>{tokT(AMOUNTS[AMOUNTS.length - 1])}</span></div>
          </div>
        </>}
        <div className="pf-sec"><div className="cap">Before → after</div>
          <div className="dv-ba" data-test="delta-licence">{rows.map((r) => (
            <Tip key={r.k} as="div" content={() => <TipCard title={r.label}>{r.tip}</TipCard>}>
              <div className="dv-barow" data-k={r.k}><span>{r.label}</span><span className="num">{r.a}</span><span className="dim">{r.a === '' ? '' : '→'}</span><b className="num">{r.b}</b></div>
            </Tip>
          ))}</div>
        </div>
        {!web && <div className="dv-note small" data-test="lic-note"><Info size={13} />A base launched before it arrives won&apos;t read it.{verdict ? <> Your data is {verdict.short ? '' : 'not '}short: <Tip content={() => <TipCard title={<Term id="dataTokens">Reads per token</Term>} value={F.num(verdict.reads, 2)}>Of the next new base (Enough for the next run?).</TipCard>}><b className="num">{F.num(verdict.reads, 2)}</b></Tip> reads per token.</> : null}</div>}
        <span className="sp" />
        <div className="row-i dv-dfoot"><span className="sp" /><button className="btn btn-sm" onClick={close}>Cancel</button><ActBtn id="data.license" params={params} primary label={web ? `License the crawl for ${F.money(f.cashB)}` : `Buy for ${F.money(f.cashB)}`} reason onDone={close} /></div>
      </aside>
    </>
  );
}
