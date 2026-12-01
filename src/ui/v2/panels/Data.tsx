// TRAINING › Data (DATA-TRAINING §4, §9 "Keep data simple"). HOME of the text stock S (the one number), its sources
// (web, licensed, your users' words, rephrasings; counted tokens and today's growth), the data wall of the next new base
// (tokens it draws against S, passes, capability lost) and the two levers that live here: the data policy and licences
// (L2 drawer). The third lever, the hazard filter, is set on the base model (Next run); this panel only links to it.
// Reads facts and the lab's own forecasts only (runCard of the default new base).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, ChevronRight, Database, Gem, Globe, Info, Layers, MessagesSquare, ShoppingCart, Sparkles, X, type LucideIcon } from 'lucide-react';
import { LICENCE_SIZE_T, type UsageLevel } from '../../../data/v2/dataAssets';
import { dataPortfolioView, dateOf, fmtDate, licenceForm, usageLevels, type DataPortfolioView, type runCard } from '../../../engine/v2';
import type { GameStateV2 } from '../../../engine/v2';
import { store } from '../store';
import { ActBtn, Term, Tip, TipCard, type Params } from '../ui';
import { Card } from '../kit';
import * as F from '../fmt';
import { fmtParams } from './Models';
import './data.css';

type Src = 'public' | 'licensed' | 'usage' | 'synthetic';
/** Source colours (dataviz validator, dark mode on the panel surface). */
const SRC: Record<Src, { label: string; term: string; icon: LucideIcon; color: string }> = {
  public: { label: 'Public web', term: 'publicWeb', icon: Globe, color: '#3987e5' },
  licensed: { label: 'Licensed', term: 'licensedData', icon: BookOpen, color: '#d55181' },
  usage: { label: 'Your users’ words', term: 'usageData', icon: MessagesSquare, color: '#c98500' },
  synthetic: { label: 'Rephrasings', term: 'syntheticData', icon: Sparkles, color: '#9085e9' },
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

/** Data verdict for a new base: Enough while the draw keeps its effective compute (re-reading up to ~4 times is nearly
 *  free), Short once repetition costs it. The same rule as Next run's data tile. */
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
        <StockTile v={d.v} />
        <WallTile s={s} card={d.card} verdict={d.verdict} />
      </div>
      <Sources s={s} v={d.v} card={d.card} openLicence={() => setDrawer(true)} />
      {drawer && <LicenceDrawer s={s} v={d.v} verdict={d.verdict} close={() => setDrawer(false)} />}
    </div>
  );
}

// ───────── L1 tiles ─────────
function StockTile({ v }: { v: DataPortfolioView }) {
  const perDay = v.realGrowthPerDayT * (1 + v.synCap.kappa);
  return (
    <Card className="dv-tile" home="dataStock" title={<span className="row-i"><Gem size={15} /><Term id="uniqueTokens">Text stock</Term></span>}>
      <Tip content={() => <TipCard title={<Term id="uniqueTokens">Text stock</Term>} value={tokT(v.stockT)} rows={[
        ...v.rows.filter((r) => r.tokensT > 0).map((r) => ({ label: `${SRC[r.kind as Src].label}: ${tokT(r.tokensT)}`, value: `counts ${tokT(r.weightedT * v.worth)}` })),
        ...(v.worth > 1.0001 ? [{ label: 'Data efficiency', value: `×${F.num(v.worth, 2)}` }] : []),
      ]}>What a new base model can read, in web-equivalent tokens: the public web and licensed text in full, your users&apos; words at one fifth, plus <Term id="syntheticData">rephrasings</Term> of that text, {F.num(v.synCap.kappa, 1)}× as much again. Rephrasing is automatic and cheap: you pay nothing for it.</TipCard>}>
        <span className="dv-big" data-test="data-stock"><b className="num">{tokT(v.stockT)}</b> <span className="dim">tokens</span></span>
      </Tip>
      <div className="dv-sub small dim">
        <Tip content={() => <TipCard title="Growth a day" value={`+${tokT(perDay)}`} rows={[
          { label: <Term id="publicWeb">Public web</Term>, value: `${F.pct(v.web.growth)} a year` },
          { label: <Term id="usageData">Your users’ words</Term>, value: `+${tokT(v.usagePerDayT)} a day, counts a fifth` },
        ]}>The new real text a day, with the rephrasings that grow alongside it.</TipCard>}>
          <span data-test="data-perday"><b className="num">+{tokT(perDay)}</b> a day</span>
        </Tip>
      </div>
    </Card>
  );
}

function WallTile({ s, card, verdict }: { s: GameStateV2; card: BaseCard; verdict?: { reads: number; short: boolean } }) {
  const L = card?.limits;
  const head = <span className="row-i"><Database size={15} /><Term id="dataWall">Data wall</Term></span>;
  if (!L || !verdict) {
    return (
      <Card className="dv-tile" home="dataWall" title={head}>
        <div className="dim small">{s.player.models.bases.length ? 'Only a new base model reads pretraining data.' : 'No new base model can be planned yet.'}</div>
      </Card>
    );
  }
  const MAX = 6;
  const x = (r: number) => `${(Math.min(MAX, r) / MAX) * 100}%`;
  const tip = () => (
    <TipCard title={<Term id="dataTokens">Passes over the stock</Term>} value={F.num(verdict.reads, 2)} rows={[
      { label: 'Tokens the new base draws', value: tokT(L.tokens / 1e12) },
      { label: <Term id="uniqueTokens">Text stock</Term>, value: tokT(L.stock / 1e12) },
      { label: <Term id="dataWall">Capability kept</Term>, value: F.pct(L.fData) },
      { label: <Term id="dataWall">Capability lost</Term>, value: F.pct(1 - L.fData) },
    ]} footer="Up to 1 pass: no token read twice. Up to about 4: re-reading costs almost nothing. Beyond: each extra pass is worth less.">How many times the next new base reads your text stock.</TipCard>
  );
  return (
    <Card className="dv-tile" home="dataWall" title={head}
      right={<Tip content={() => <TipCard title={verdict.short ? 'Short' : 'Enough'}>{verdict.short ? 'The next new base re-reads its data so often that it loses capability.' : 'The next new base can read its data without losing capability.'}</TipCard>}><span className={`dv-verdict ${verdict.short ? 'short' : 'ok'}`} data-test="data-verdict">{verdict.short ? 'Short' : '✓ Enough'}</span></Tip>}>
      <div className="dv-enough">
        <Tip content={tip}><span className="dv-big" data-test="data-reads"><b className="num">{F.num(verdict.reads, 2)}</b> <Term id="dataTokens">passes</Term></span></Tip>
        <Tip as="div" content={tip}>
          <div className="dv-gauge" data-test="data-gauge">
            <i className="z z1" style={{ left: 0, width: x(1) }} /><i className="z z2" style={{ left: x(1), width: `calc(${x(FREE_READS)} - ${x(1)})` }} /><i className="z z3" style={{ left: x(FREE_READS), right: 0 }} />
            <b className="mk" style={{ left: x(verdict.reads) }} />
            <span className="t" style={{ left: 0 }}>0</span><span className="t" style={{ left: x(1) }}>1</span><span className="t" style={{ left: x(FREE_READS) }}>4</span><span className="t warn" style={{ left: `calc(${x(FREE_READS)} + 30px)` }}>short</span>
          </div>
        </Tip>
      </div>
      <div className="dv-sub small dim" data-test="data-wall-line">Next base ({fmtParams(L.params)} parameters) uses <b className="num">{tokT(L.tokens / 1e12)}</b> of <b className="num">{tokT(L.stock / 1e12)}</b> · <Tip content={tip}><span>capability lost <b className="num">{F.pct(1 - L.fData)}</b></span></Tip> <button className="tr-link" data-test="data-to-next" onClick={() => store.goto('blueprint', { tab: 'next' })}>Next run <ChevronRight size={11} /></button></div>
    </Card>
  );
}

// ───────── sources (stock by source, with the levers where they live) ─────────
function Sources({ s, v, card, openLicence }: { s: GameStateV2; v: DataPortfolioView; card: BaseCard; openLicence: () => void }) {
  const L = card?.limits;
  const counted = (k: Src) => (v.rows.find((r) => r.kind === k)?.weightedT ?? 0) * v.worth;
  const held = (k: Src) => v.rows.find((r) => r.kind === k)?.tokensT ?? 0;
  const drawT = (k: Src) => (L ? (L.draw.byKind[k] ?? 0) / 1e12 : 0);
  const max = Math.max(1e-9, ...STACK.map((k) => Math.max(counted(k), drawT(k))));
  const w = (t: number) => `${(t / max) * 100}%`;
  const lic = v.pending.filter((p) => p.kind === 'licensed');
  const licDay = (s.player.dataPortfolio.assets.find((a) => a.kind === 'licensed') as { day?: number } | undefined)?.day;
  const licWord = licDay === undefined ? 'held from the start' : `last delivery ${fmtDate(dateOf(s, licDay))}`;
  const lv = usageLevels(s);
  const cur = lv.find((l) => l.current);
  const sub: Record<Src, ReactNode> = {
    public: <><Tip content={() => <TipCard title={<Term id="publicWeb">Public web</Term>} value={tokT(v.web.stockT)} rows={[{ label: 'Growth', value: `${F.pct(v.web.growth)} a year` }]}>The same for every lab: it gives no one an edge, it sets when the data runs short.</TipCard>}><span>grows {F.pct(v.web.growth)} a year, the same for every lab</span></Tip>{v.web.licensed ? <> · <span className="tone-pos">licensed</span></> : null}</>,
    licensed: <>{licWord}</>,
    usage: <><Tip content={() => <TipCard title={<Term id="usageData">Your users’ words a day</Term>} value={`+${tokT(v.usagePerDayT)}`}>At today&apos;s traffic and your data policy. Business and API customers&apos; chats are never used.</TipCard>}><span><b className="num">+{tokT(v.usagePerDayT)}</b> a day</span></Tip> from your consumer products</>,
    synthetic: <>automatic: <Tip content={() => <TipCard title={<Term id="syntheticData">Rephrasings</Term>} value={tokT(counted('synthetic'))}>A small model rewrites your real text, {F.num(v.synCap.kappa, 1)}× as much again. Automatic and cheap: you pay nothing for it.</TipCard>}><span>{F.num(v.synCap.kappa, 1)}× your real text</span></Tip></>,
  };
  const extra: Partial<Record<Src, ReactNode>> = {
    licensed: <div className="row-i dv-sact"><button className="btn btn-sm" data-test="data-buy-licence" onClick={openLicence}><ShoppingCart size={13} />Buy licensed text</button>
      <Tip content={() => <TipCard title="On the way" rows={lic.map((p) => ({ label: `${p.label} ${tokT(p.tokensT)}`, value: fmtDate(dateOf(s, p.due)) }))}>Licensed text arrives on its due day.</TipCard>}><span className="small dim" data-test="data-pending">{lic.length ? `${lic.length} on the way` : 'none on the way'}</span></Tip></div>,
    usage: <div className="row-i dv-sact" data-test="usage-levels"><span className="small dim"><Term id="usageData">Data policy</Term></span>
      <span className="seg">{lv.map((l) => l.current
        ? <Tip key={l.level} content={() => <TipCard title={l.label} rows={[{ label: 'Kept', value: F.pct(l.share) }, { label: 'A day', value: `+${tokT(l.perDayT)}` }]}>Your current policy.</TipCard>}><button className="seg-btn active" data-level={l.level}>{l.label}</button></Tip>
        : <span key={l.level} className="dv-useg" data-level={l.level}><ActBtn id="data.usagePolicy" testId={`data.usagePolicy.${l.level}`} params={{ level: l.level as UsageLevel }} label={l.label} /></span>)}</span>
      {lv.filter((l) => !l.current && cur && l.perDayT > cur.perDayT).map((l) => <span key={l.level} className="small dim">{l.label}: +{tokT(l.perDayT - (cur?.perDayT ?? 0))} a day</span>)}
    </div>,
  };
  return (
    <Card className="dv-srcs" home="dataSources" title={<span className="row-i"><Layers size={15} /><Term id="dataPortfolio">Where the stock comes from</Term></span>} sub="web-equivalent tokens"
      right={<span className="dv-legend small">{L && <span><i className="bk" />next base uses</span>}</span>}>
      {STACK.map((k) => {
        const I = SRC[k].icon;
        const t = counted(k);
        return (
          <div className="dv-src" data-src={k} key={k}>
            <span className="dv-sic" style={{ background: SRC[k].color }}><I size={16} /></span>
            <div className="dv-sbody">
              <div className="row-i"><b><Term id={SRC[k].term}>{SRC[k].label}</Term></b><span className="sp" />
                <Tip content={() => <TipCard title={SRC[k].label} value={tokT(t)} rows={[
                  { label: 'Tokens held', value: tokT(held(k)) },
                  ...(L ? [{ label: 'Next base uses', value: tokT(drawT(k)) }] : []),
                ]}>What this source adds to the text stock, after its worth per token.</TipCard>}><b className="num dv-stok" data-test={`src-tokens.${k}`}>{tokT(t)}</b></Tip></div>
              <span className="dv-track"><span className="dv-stack" style={{ width: w(t) }}><i style={{ width: '100%', background: SRC[k].color }} /></span>{L && <b className="dv-reads" style={{ width: w(drawT(k)) }} />}</span>
              <div className="small dim">{sub[k]}</div>
              {extra[k]}
            </div>
          </div>
        );
      })}
      <div className="dv-src dv-lever" data-test="hazard-lever">
        <span className="dv-sic" style={{ background: '#5b6b80' }}><Info size={16} /></span>
        <div className="dv-sbody"><div className="row-i"><b><Term id="hazardFilter">Hazard filter</Term></b><span className="sp" /><button className="tr-link" data-test="data-to-filter" onClick={() => store.goto('blueprint', { tab: 'next' })}>Set on the base model: Next run <ChevronRight size={11} /></button></div></div>
      </div>
    </Card>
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
  const kinds: [boolean, string][] = [[false, 'Licensed text'], [true, 'Public web']];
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
        <div className="row-i dv-dfoot"><span className="sp" /><button className="btn btn-sm" onClick={close}>Cancel</button><ActBtn id="data.license" params={params} primary label={web ? `License the web for ${F.money(f.cashB)}` : `Buy for ${F.money(f.cashB)}`} reason onDone={close} /></div>
      </aside>
    </>
  );
}
