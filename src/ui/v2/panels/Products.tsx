// PRODUCTS (MK-13; design/archive/MARKET.md M12, M13, M15; approved mockups design/ux/mockups/market/products.png,
// lineup-swap.png, DATA.md). Readouts and previews come from worldfx/marketView.ts (MK-12): the screen only lays them out.
// L1 #1: the totals strip (profit from products; serving compute served vs needed, short by, buyers turned away; your
// share of business buyers' AI spend, where it is heading and the top rival). L1 #2: one card per product in screen order
// (Chat, API, Enterprise, Vetted): profit and margin, revenue bar on one shared scale (profit / serving cost), Users or
// Work sold and Price tiles, serving compute with its rationing consequence, the price-stance switch, the lineup (click a
// model to swap or remove it, "+ Add a model"), tools with certification marks, footer links; a launch card in the place
// of a product not launched. L2: the lineup popover (M13), the tools editor, the customers drawer. L3: tooltips.
// One home per datum: the business-buyer share lives on the strip only; safeguards on SAFETY › Restrain; the serving
// split on LAB (the strip's Compute link).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import {
  BadgeCheck, Blocks, Bot, Brain, BrainCircuit, Briefcase, Building2, CalendarClock, Check, ChevronRight, CircleCheck, Clock, Code, DoorOpen, DoorClosed, Eye, Gauge,
  Hammer, Lock, MessageCircle, MousePointer2, Palette, Plus, Rocket, Ruler, Server, Shield, ShieldCheck, SlidersHorizontal, SquareTerminal, Stethoscope,
  Telescope, Timer, Trash2, TrendingUp, TriangleAlert, Users, X,
  type LucideIcon,
} from 'lucide-react';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { PRODUCT_TOOLS, PRODUCT_TOOL_BY_ID, toolOffered, type ProductToolDef, type ProductToolId } from '../../../data/v2/tools';
import { CONSUMER_MKT, WIN_SHARE_FRACTION } from '../../../data/v2/serving';
import { SECTORS } from '../../../data/v2/sectors';
import { TREE_BY_ID } from '../../../data/v2/tree';
import {
  buildEtas, deployGate, dateOf, editBlock, fmtDate, isProduct,
  featureView, toolRivalsView, measuredLOf, nodeKnown, previewEdit, versionById,
  pendingLaunch, charterHolds, CERT_CASH, CERT_DAYS, CERT_FRICTION_CUT, CERT_SECTORS,
  limitReason, demandModifiers, kycDemandFactor, KYC_REFUSE, launchReady, winBack, marketBase, productCards, productsStrip, lineupSwapOptions, lineupAddOptions, lineupRemovePreview, toolAddOptions, toolRemovePreview, stancePreview, buildWaitNew, featureBuildBlock,
} from '../../../engine/v2';
import type {
  Channel, Deployment, FeatureKind, GameStateV2, ModelVersion, PriceStance, ProductChanges, ProductRead,
  ProductCard, ProductsStrip, EditDelta, LineupOption, ToolOption, LineupCardRow, ToolOnProduct, MarketNumbers, ModelShort,
} from '../../../engine/v2';
import { store, useV2 } from '../store';
import { ActBtn, Limit, Rich, Term, Tip, TipCard, type Params } from '../ui';
import { PanelHead, Ref, Trend } from '../kit';
import * as F from '../fmt';
import { ICON } from '../icons';
import './products.css';

type MarketBase = ReturnType<typeof marketBase>;
type Ch4 = ProductCard['channel'];
const P_ICON: Partial<Record<Channel, LucideIcon>> = { consumer: MessageCircle, api: SquareTerminal, enterprise: Building2, vetted: ShieldCheck };
const STANCE_LABEL: Record<PriceStance, string> = { profit: 'Best profit', share: 'Win share' };
const BOUND_WORD: Record<string, string> = { capacity: 'serving compute', quality: 'quality', price: 'price', demand: 'demand' };
const TOOL_ICON: Record<ProductToolId, LucideIcon> = {
  coding: Code, research: Telescope, backOffice: Briefcase, clinical: Stethoscope, operations: CalendarClock, defence: Shield, creative: Palette,
  agentMode: Bot, computerUse: MousePointer2, memory: BrainCircuit, voiceVision: Eye, companion: MessageCircle,
};
const toolName = (f: ProductToolDef) => f.name;
const SECTOR_NAME = Object.fromEntries(SECTORS.map((x) => [x.id, x.name])) as Record<string, string>;
const CERT_SECTOR_IDS: readonly string[] = CERT_SECTORS;
const usable = (v: ModelVersion) => v.status === 'ready' || v.status === 'deployed';
const mL = (s: GameStateV2, v?: ModelVersion) => measuredLOf(s, v).L;
const pname = (ch: Channel) => PRODUCT_DEFS[ch]?.name ?? ch;
/** Dollars per unit: $0.21, $2.63, $22. */
const usd = (x: number) => `$${x >= 10 ? x.toFixed(0) : x.toFixed(2)}`;
/** Time to target in words ("~2 yr", "~8 mo"). */
const about = (d: number) => (d >= 330 ? `~${Math.round(d / 365)} yr` : d >= 45 ? `~${Math.round(d / 30.4)} mo` : `~${Math.max(1, Math.round(d / 7))} wk`);
const weeks = (w: number) => (!Number.isFinite(w) ? 'no engineers spare' : w < 1.5 ? '~1 wk' : `~${Math.round(w)} wk`);
const DRAWER = 'products.drawer';
const PRODUCT_ORDER: Ch4[] = ['consumer', 'api', 'enterprise', 'vetted'];

/** Action params of an edit (product.update). */
function editParams(id: string, c: ProductChanges): Params {
  const p: Params = { id };
  if (c.versionId) p.versionId = c.versionId;
  if (c.lineup !== undefined) p.lineup = c.lineup.join(',');
  if (c.monitorId !== undefined) p.monitorId = c.monitorId ?? '';
  if (c.stance) p.stance = c.stance;
  if (c.kyc !== undefined) p.kyc = c.kyc;
  if (c.features) p.features = c.features.join(',');
  return p;
}

/** What the readouts depend on besides the day: the products as edited (so an edit re-reads the market at once). */
const depKey = (s: GameStateV2) => JSON.stringify([s.player.policies.servingAuto, s.player.features, s.player.deployments.map((d) => [d.id, d.status, d.versionId, d.lineup, d.stance, d.features, d.servingShare, d.restraint, (d.certs ?? []).length])]);

/** The popover of a product's lineup or tools: swap or add a model, remove or add a tool (anchored beside the clicked row). */
interface PopAt { id: string; mode: 'swap' | 'add' | 'tool' | 'toolAdd'; slot?: string; x: number; y: number; arrowY: number; side: 'left' | 'right' }
type PopToggle = (id: string, mode: PopAt['mode'], slot: string | undefined, e: ReactMouseEvent<HTMLElement>) => void;
/** Keep a popover inside the viewport: shift it up when it would run off the bottom, scroll inside when taller than the screen. */
function usePopFit(at: PopAt) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The bounds are the nearest clipping ancestor (the panel area), not the window: the bottom bar sits below it.
    let box = el.parentElement;
    while (box && !/(auto|scroll|hidden)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const lim = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const [lo, hi] = [Math.max(0, lim.top) + 8, Math.min(window.innerHeight, lim.bottom) - 8];
    el.style.top = `${at.y}px`;
    el.style.maxHeight = `${hi - lo}px`;
    el.style.overflowY = el.scrollHeight > hi - lo ? 'auto' : '';
    const r = el.getBoundingClientRect();
    const up = r.bottom > hi ? Math.min(r.bottom - hi, r.top - lo) : r.top < lo ? r.top - lo : 0;
    el.style.top = `${at.y - up}px`;
    el.style.setProperty('--ay', `${at.arrowY + up}px`);
  });
  return ref;
}
const popWidth = (mode: PopAt['mode']) => (mode === 'toolAdd' ? 780 : 690);

export function Products({ s }: { s: GameStateV2 }) {
  useV2();
  const key = depKey(s);
  const base = useMemo(() => marketBase(s), [s, s.time.day, key]);
  const cards = useMemo(() => productCards(s, base), [base]);
  const strip = useMemo(() => productsStrip(s, base), [base]);
  const [pop, setPop] = useState<PopAt | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const live = s.player.deployments.filter((d) => isProduct(d) && d.status !== 'withdrawn');
  const held = charterHolds(s).length;
  const scale = Math.max(1e-9, ...cards.map((c) => Math.max(c.money.revenue, c.money.servingCost)));

  /** Open the popover beside a lineup row (left of it when there is room, else right of its card). */
  const open = (id: string, mode: PopAt['mode'], slot: string | undefined, e: ReactMouseEvent<HTMLElement>) => {
    const c = root.current?.getBoundingClientRect();
    const r = e.currentTarget.getBoundingClientRect();
    const card = e.currentTarget.closest('.pcard')?.getBoundingClientRect() ?? r;
    if (!c) return;
    const w = popWidth(mode);
    const left = r.left - c.left - w - 16 >= 0;
    const x = left ? r.left - c.left - w - 16 : card.right - c.left + 14;
    const y = Math.max(0, r.top - c.top - 60);
    setPop({ id, mode, slot, x, y, arrowY: r.top - c.top + r.height / 2 - y, side: left ? 'left' : 'right' });
  };
  const toggle = (id: string, mode: PopAt['mode'], slot: string | undefined, e: ReactMouseEvent<HTMLElement>) => {
    if (pop && pop.id === id && pop.mode === mode && pop.slot === slot) setPop(null);
    else open(id, mode, slot, e);
  };
  useEffect(() => {
    if (!pop) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.tip.locked')) setPop(null); };
    const onDown = (e: globalThis.MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && !t.closest('[data-test=lu-pop]') && !t.closest('[data-lu]') && !t.closest('.tip')) setPop(null);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [pop]);

  return (
    <div className="panel-v2 prod" data-panel="products" ref={root}>
      <PanelHead icon={ICON.deploy} title="Products"
        right={<span className="row-i prod-pol">
          {held > 0 && <Ref id="charterHolds" to={{ panel: 'finance', tab: 'owners', anchor: 'board' }}><Lock size={11} /> Safety committee holds {held} model{held > 1 ? 's' : ''}</Ref>}
          <Policies s={s} live={live} />
        </span>} />
      <Strip s={s} strip={strip} cards={cards} />
      <div className="prd-cards">
        {PRODUCT_ORDER.map((ch) => {
          const c = cards.find((x) => x.channel === ch);
          const d = c && s.player.deployments.find((x) => x.id === c.id);
          return c && d
            ? <PCard key={ch} s={s} d={d} c={c} base={base} scale={scale} pop={pop} toggle={toggle} />
            : <LaunchCard key={ch} s={s} ch={ch} />;
        })}
      </div>
      {pop && (pop.mode === 'tool' || pop.mode === 'toolAdd'
        ? <ToolPop key={`${pop.id}:${pop.mode}:${pop.slot ?? ''}`} s={s} at={pop} base={base} close={() => setPop(null)} />
        : <LineupPop key={`${pop.id}:${pop.mode}:${pop.slot ?? ''}`} s={s} at={pop} base={base} close={() => setPop(null)} />)}
      <ProductDrawer s={s} base={base} openSwap={(id, slot) => {
        const row = root.current?.querySelector<HTMLElement>(`[data-lu="${id}:${slot}"]`);
        if (row) open(id, 'swap', slot, { currentTarget: row } as unknown as ReactMouseEvent<HTMLElement>);
      }} />
    </div>
  );
}

// ───────── header: policies ─────────
function PolicySwitch({ on, k, label, term }: { on: boolean; k: string; label: string; term: string }) {
  return (
    <ActBtn id="products.policy" testId={`products.policy.${k}`} params={{ [k]: !on }}
      label={<span className="psw"><span className={`sw ${on ? 'on' : ''}`}><i /></span><Term id={term}>{label}</Term></span>} />
  );
}

function Policies({ s, live }: { s: GameStateV2; live: Deployment[] }) {
  const [open, setOpen] = useState(false);
  const pol = s.player.policies;
  const n = [pol.servingAuto, pol.upgradeToNewest].filter(Boolean).length;
  const [shares, setShares] = useState<Record<string, number>>({});
  return (
    <span className="prd-polw">
      <button className={`btn btn-sm ${open ? 'on' : ''}`} data-test="prod-policies" onClick={() => setOpen(!open)}><SlidersHorizontal size={13} /> Policies <span className="dim">{n} on</span></button>
      {open && (
        <div className="prd-pop" data-test="prod-policies-pop">
          <PolicySwitch on={pol.servingAuto} k="servingAuto" term="autoServing" label="Serve the most profitable first" />
          <PolicySwitch on={pol.upgradeToNewest} k="upgradeToNewest" term="upgradePolicy" label="Upgrade to the newest cleared model" />
          <Ref id="autoEvaluate" to={{ panel: 'models', tab: 'evals' }}>Re-test when</Ref>
          {!pol.servingAuto && (
            <div className="sv-man" data-test="serving-manual">
              <div className="dim small">Serving share by product (by hand)</div>
              {live.map((d) => {
                const sh = shares[d.id] ?? d.servingShare;
                return (
                  <span key={d.id} className="sv-m" data-serving={d.id}>
                    <span>{pname(d.channel)}</span>
                    <input className="slider" type="range" min={0} max={1} step={0.01} value={sh} onChange={(e) => setShares({ ...shares, [d.id]: Number(e.target.value) })} />
                    <Tip content={() => <TipCard title="Serving share" value={F.pct(sh)}>Share of the serving compute for this product.</TipCard>}><b className="num">{F.pct(sh)}</b></Tip>
                    <ActBtn id="product.serving" testId={`product.serving.${d.id}`} params={{ id: d.id, share: sh }} label="Set" />
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </span>
  );
}

// ───────── L1 #1: the totals strip ─────────
function Strip({ s, strip, cards }: { s: GameStateV2; strip: ProductsStrip; cards: ProductCard[] }) {
  const m = strip.money;
  const cp = strip.compute;
  const b = strip.business;
  const shortBy = cp.short > 0.5;
  const pct = cp.need > 0 ? Math.min(1, (cp.need - cp.short) / cp.need) : 1;
  const spare = Math.max(0, cp.pool - (cp.need - cp.short));
  const spareShown = !shortBy && spare > Math.max(1000, cp.pool * 0.02);
  const top = Math.max(b.share, b.target, b.rival?.share ?? 0) > 0.46 ? 1 : 0.5;
  const X = (v: number) => `${(Math.min(v, top) / top) * 100}%`;
  const moving = Math.abs(b.target - b.share) > 0.005;
  const lose = b.target < b.share;
  const profitTip = () => <TipCard title={<Term id="profit">Profit from products</Term>} value={F.money(m.profit, { perYear: true })}
    rows={[...cards.map((c) => ({ label: c.name, value: F.money(c.money.profit, { perYear: true }), tone: (c.money.profit < 0 ? 'neg' : 'neutral') as 'neg' | 'neutral' })),
      { label: 'Revenue', value: F.money(m.revenue, { perYear: true }) }, { label: <Term id="runCost">Serving cost</Term>, value: F.money(m.servingCost, { perYear: true }) }, { label: <Term id="profitMargin">Margin</Term>, value: F.pct(m.margin) }]}>
    {'Every live product\'s revenue minus its [[runCost|serving cost]], a year at today\'s buyers and prices. Engineering upkeep, research and training are paid elsewhere (FINANCE).'}</TipCard>;
  const computeTip = () => <TipCard title={<Term id="servingCompute">Serving compute</Term>} value={`${F.h100e(cp.need - cp.short)} of ${F.h100e(cp.need)} H100e`}
    rows={[{ label: 'Products\' compute', value: `${F.h100e(cp.pool)} H100e` }, { label: 'Needed by your buyers', value: `${F.h100e(cp.need)} H100e` }, { label: 'Short by', value: `${F.h100e(cp.short)} H100e`, tone: shortBy ? 'neg' : 'neutral' },
      ...cards.filter((c) => c.compute.short > 0.5).map((c) => ({ label: `${c.name} short by`, value: `${F.h100e(c.compute.short)} H100e` }))]}>
    {'What your products\' buyers need against the compute the products get (your [[split|compute allocation]] on the Lab panel). A product short of it keeps its price and serves only what it can: the rest of its buyers are [[turnedAway|turned away]].'}</TipCard>;
  const awayTip = () => <TipCard title={<Term id="turnedAway">Buyers turned away</Term>} value={F.money(strip.turnedAway.dollars, { perYear: true })}
    rows={cards.filter((c) => c.turnedAway.dollars > 0.0005).map((c) => ({ label: c.name, value: F.money(c.turnedAway.dollars, { perYear: true }) }))}>
    At each product&apos;s list price, a year: buyers it could not serve for want of serving compute. They buy from their next choice: a rival with room, or no AI.</TipCard>;
  const shareTip = () => <TipCard title={<Term id="segmentShare">Your share of business buyers&apos; AI spend</Term>} value={`${F.pct(b.share, 1)} → ${F.pct(b.target, 1)}`}
    rows={[{ label: 'Now', value: F.pct(b.share, 1) }, { label: <Term id="targetShare">Where buyers are heading</Term>, value: F.pct(b.target, 1), tone: moving ? (lose ? 'neg' : 'pos') : 'neutral' },
      { label: 'Time to get there', value: !moving ? 'there now' : Number.isFinite(b.days) ? about(b.days) : 'more than 3 yr' },
      ...(b.rival ? [{ label: `Top rival: ${b.rival.name}`, value: F.pct(b.rival.share, 1) }] : [])]}
    footer="API, Enterprise and Vetted together, all sectors and regions, weighted by spend. The rival's share is your estimate.">
    {'Your lab holds its [[customerStock|customers]]; they move toward where buyers are heading over weeks to months, so a release or a price change pays off gradually. Chat users are counted on the Chat card.'}</TipCard>;
  return (
    <section className="card2 mk-strip" data-test="prod-strip">
      <div className="blk" data-home="productProfit">
        <div className="cap"><Term id="profit">Profit</Term> from products</div>
        <div className="row-i"><Tip content={profitTip}><div className="big" data-test="prod-profit-total">{F.money(m.profit)}<span className="u">/yr</span></div></Tip>
          <Trend s={s} data={s.series.profit} fmt={(v) => F.money(v, { perYear: true })} w={110} h={26} /></div>
        <Tip content={profitTip}><div className="t3 sm">revenue <b className="n t2">{F.money(m.revenue)}</b> − <Term id="runCost">serving cost</Term> <b className="n t2">{F.money(m.servingCost)}</b></div></Tip>
      </div>
      <div className="blk" data-home="productServing">
        <div className="row-i"><span className="cap"><Term id="servingCompute">Serving compute</Term></span><span className="sp" />
          <button className="ref-chip prd-srv" data-test="prod-serving-link" data-ref="servingLab" onClick={() => store.goto('lab', { anchor: 'split' })}><Server size={12} /> Compute <ChevronRight size={12} /></button></div>
        <Tip as="div" content={computeTip}>
          <div className="row-i srv-n"><b className="n w">{F.h100e(cp.need - cp.short)}</b><span className="t2">of {F.h100e(cp.need)} <Term id="h100e">H100e</Term> needed</span><span className="sp" />
            {shortBy ? <span className="chip2 warn" data-test="prod-short"><TriangleAlert size={12} /> short {F.h100e(cp.short)}</span> : spareShown ? <span className="chip2" data-test="prod-spare"><Check size={12} /> spare {F.h100e(spare)}</span> : <span className="chip2 good"><Check size={12} /> all served</span>}</div>
          <div className="cbar big2"><i style={{ width: `${pct * 100}%` }} /></div>
        </Tip>
        <Tip content={awayTip}><div className="t3 sm" data-test="prod-away-total">Buyers <Term id="turnedAway">turned away</Term> <b className="n t2">{F.money(strip.turnedAway.dollars)}/yr</b></div></Tip>
      </div>
      <div className="blk" data-home="businessShare">
        <div className="row-i"><span className="cap">Business buyers</span><span className="sp" /><span className="t3 sm">your <Term id="segmentShare">share</Term> of their AI spend</span></div>
        <Tip as="div" content={shareTip}>
          <div className="trk" data-test="prod-share">
            <div className="ax" />
            {moving && <div className={`arr ${lose ? 'lose' : 'gain'}`} style={{ left: X(Math.min(b.share, b.target)), width: `${(Math.abs(b.target - b.share) / top) * 100}%` }} />}
            {moving && <div className="tgt" style={{ left: X(b.target) }} />}
            {b.rival && <div className="rv" style={{ left: X(b.rival.share) }} />}
            <div className="now" style={{ left: X(b.share) }} />
            {[0, top / 2, top].map((t) => <span key={t} className="tl2" style={{ left: X(t) }}>{F.pct(t)}</span>)}
          </div>
          <div className="row-i sh-v"><b className="n w">{F.pct(b.share)}</b>{moving ? <><span className={lose ? 'dn' : 'up'}>→ {F.pct(b.target)}</span><span className="t3">{Number.isFinite(b.days) ? `in ${about(b.days)}` : 'in over 3 yr'}</span></> : <span className="t3">holding</span>}
            <span className="sp" />{b.rival && <><span className="rvm">▼</span><span className="t2">{b.rival.name} {F.pct(b.rival.share)}</span></>}</div>
        </Tip>
      </div>
    </section>
  );
}

// ───────── L1 #2: the product card ─────────
function PCard({ s, d, c, base, scale, pop, toggle }: { s: GameStateV2; d: Deployment; c: ProductCard; base: MarketBase; scale: number; pop: PopAt | null; toggle: PopToggle }) {
  const Icon = P_ICON[c.channel] ?? ICON.product;
  const chat = c.channel === 'consumer';
  const m = c.money;
  const w = (v: number) => (Math.max(0, v) / scale) * 100;
  const drawerOpen = store.tab[DRAWER] === d.id;
  const focus = pop?.id === d.id;
  const moneyTip = () => <TipCard title={<><Term id="profit">Profit</Term> · {c.name}</>} value={F.money(m.profit, { perYear: true })}
    rows={[{ label: 'Revenue', value: F.money(m.revenue, { perYear: true }) }, { label: <Term id="runCost">Serving cost</Term>, value: F.money(m.servingCost, { perYear: true }) }, { label: <Term id="profitMargin">Margin</Term>, value: F.pct(m.margin) }]}
    footer="The bar is on one scale for all four products.">
    {'Revenue − [[runCost|serving cost]] a year at today\'s buyers and prices.'}</TipCard>;
  return (
    <section className={`card2 pcard ${focus ? 'focus' : ''} ${drawerOpen ? 'sel' : ''}`} data-product={d.id} data-channel={d.channel}>
      <div className="ph2">
        <span className="pi"><Icon size={18} /></span>
        <div className="pnw">
          <div className="pn"><Term id={chat ? 'product' : c.channel === 'vetted' ? 'vetted' : 'product'}>{c.name}</Term>{d.held && <span className="chip2 warn xs">held</span>}</div>
          <Tip content={() => <TipCard title={<Term id="buyerGroups">{chat ? 'Who buys Chat' : 'Buyer groups'}</Term>} value={c.buyers.label}>{c.buyers.tip}</TipCard>}>
            <div className="who"><Users size={12} /> {c.buyers.label}</div>
          </Tip>
        </div>
      </div>

      <div className="pf">
        <div className="row-i"><span className="cap"><Term id="profit">Profit</Term></span><span className="sp" />
          <Tip content={moneyTip}><span className="t3 sm"><Term id="profitMargin">margin</Term> <b className="n t2" data-test={`prod-margin.${d.id}`}>{F.pct(m.margin)}</b></span></Tip></div>
        <div className="row-i"><Tip as="div" content={moneyTip}><div className={`pbig ${m.profit < 0 ? 'neg' : ''}`} data-test={`prod-profit.${d.id}`}>{F.money(m.profit)}<span className="u">/yr</span></div></Tip>
          <Trend s={s} data={d.hist?.profit} fmt={(v) => F.money(v, { perYear: true })} w={90} h={26} /></div>
        <Tip as="div" content={moneyTip}>
          <div className="rbar"><i className="pr" style={{ width: `${w(m.profit)}%` }} /><i className="co" style={{ left: `${w(m.profit)}%`, width: `${Math.min(100 - w(m.profit), w(m.servingCost))}%` }} /></div>
          <div className="rlbl"><span><i className="sw pr" />revenue <b className="n t2">{F.money(m.revenue)}</b></span><span><i className="sw co" /><Term id="runCost">serving cost</Term> <b className="n t2">{F.money(m.servingCost)}</b></span></div>
        </Tip>
      </div>

      <Tiles s={s} d={d} c={c} />
      <ServingSec c={c} />
      <StanceSwitch s={s} d={d} base={base} />
      <LineupSec c={c} pop={pop} toggle={toggle} />
      <ToolsSec s={s} d={d} c={c} pop={pop} toggle={toggle} />

      <div className="pfoot">
        <button className="ref-chip" data-test={`prod-open.${d.id}`} onClick={() => store.setTab(DRAWER, drawerOpen ? '' : d.id)}><Users size={12} /> {chat ? 'Users' : 'Customers by sector'} <ChevronRight size={12} /></button>
        <Ref id="productSafeguards" to={{ panel: 'safety', tab: 'restrain' }}><Shield size={12} /> Safeguards</Ref>
      </div>
    </section>
  );
}

/** Users (Chat) or Work sold (business), and the price. */
function Tiles({ s, d, c }: { s: GameStateV2; d: Deployment; c: ProductCard }) {
  if (c.chat) {
    const ch = c.chat;
    return (
      <div className="kv3">
        <Tip as="div" content={() => <TipCard title={<Term id="weeklyReach">Users</Term>} value={F.count(ch.users)} rows={[{ label: 'Weekly users', value: F.count(ch.users) }, { label: <Term id="paidShare">Paying users</Term>, value: `${F.count(ch.paying)} · ${F.pct(ch.users > 0 ? ch.paying / ch.users : 0, 1)}` }]}>People who use Chat at least once a week; most are on the free plan. Paying users bring its revenue.</TipCard>}>
          <div className="k">Users</div><div className="row-i"><div className="v" data-test={`prod-users.${c.id}`}>{F.count(ch.users)}</div><Trend s={s} data={d.hist?.vol} fmt={(v) => `${F.count(v)} users`} w={70} h={22} /></div><div className="s">weekly users · {F.count(ch.paying)} pay</div>
        </Tip>
        <Tip as="div" content={() => <TipCard title={<Term id="hourPrice">Plan price</Term>} value={`${usd(ch.price)} a month`} rows={[{ label: <Term id="goingPrice">Other apps' price</Term>, value: `${usd(ch.going)} a month` }, { label: <Term id="wtp">What people pay at most</Term>, value: `${usd(ch.cap)} a month` }]}>{`A flat monthly plan. It lists at the [[goingPrice|going price]], at most ${usd(CONSUMER_MKT.wtpMonth)} a month, what people will pay.`}</TipCard>}>
          <div className="k">Price</div><div className="v" data-test={`prod-price.${c.id}`}>{usd(ch.price)}</div><div className="s">per month{ch.atCap ? ' · at the cap' : ''}</div>
        </Tip>
        <div className="chat3" data-test={`prod-chat3.${c.id}`}>
          <Tip content={() => <TipCard title={<Term id="freeTier">Free tier</Term>} value={`${F.count(Math.max(0, ch.users - ch.paying))} free users`} rows={[{ label: 'Free users get', value: ch.freeModel }, { label: 'Compute they need', value: `${F.h100e(ch.freeNeed)} H100e` }, { label: 'Cost to serve them', value: F.money(ch.freeCost, { perYear: true }) }, { label: <Term id="usageLimit">At their limit</Term>, value: F.pct(ch.freeAtLimit, 0) }]}>Free users get the cheapest model in your lineup. It costs less to serve but does less, and users pick the app whose free tier does most. They pay nothing, but some subscribe.</TipCard>}>
            <div><b>Free users get {ch.freeModel}</b> <span className="t3">(the cheapest model in your lineup); serving them costs {F.money(ch.freeCost)} a year. They pay nothing; they bring usage data and some subscribe.</span></div>
          </Tip>
          <Tip content={() => <TipCard title={<Term id="paidShare">Paid share</Term>} value={F.pct(ch.users > 0 ? ch.paying / ch.users : 0, 1)} rows={[{ label: 'Paid model over free tier', value: `${F.pct(ch.gap, 0)} more of what people ask` }, { label: <Term id="goingPrice">Other apps' price</Term>, value: `${usd(ch.going)} a month` }, { label: 'Your price', value: `${usd(ch.price)} a month` }]}>More users subscribe when your paid model does clearly more of what people ask than your free one, and fewer when your price is above other apps'.</TipCard>}>
            <div><b>Some users subscribe.</b> <span className="t3">{F.pct(ch.users > 0 ? ch.paying / ch.users : 0, 1)} pay: more when the paid model beats the free one, fewer when the price is above other apps'.</span></div>
          </Tip>
          <Tip content={() => <TipCard title={<Term id="usageLimit">Usage limit</Term>} value={`${usd(ch.allowance)} of compute a month`} rows={[{ label: 'Subscribers at their limit', value: F.pct(ch.atLimit, 0) }, { label: 'Free users at their limit', value: F.pct(ch.freeAtLimit, 0) }]}>Set automatically: a subscriber may use compute worth half their plan price a month, so they always cost less to serve than they pay. Free users get a much smaller allowance.</TipCard>}>
            <div><b>Subscribers pay a flat price.</b> <span className="t3">Their use is limited to {usd(ch.allowance)} of compute a month, so each costs less to serve than they pay; {F.pct(ch.atLimit, 0)} are at their limit.</span></div>
          </Tip>
        </div>
      </div>
    );
  }
  const wk = c.work!;
  return (
    <div className="kv3">
      <Tip as="div" content={() => <TipCard title={<Term id="productWork">Work done</Term>} value={`${F.count(wk.hours)} work-hours a year`}>{'Hours of work a year that buyers get done with this product and pay for, counted as hours a person would take ([[workLeverage|work per hour using AI]]). It is the one quantity business buys.'}</TipCard>}>
        <div className="k">Work done</div><div className="row-i"><div className="v" data-test={`prod-hours.${c.id}`}>{F.count(wk.hours)}</div><Trend s={s} data={d.hist?.vol} fmt={(v) => `${F.count(v)} work-h`} w={70} h={22} /></div><div className="s">work-hours a year, served</div>
      </Tip>
      <Tip as="div" content={() => <TipCard title={<Term id="hourPrice">Price per work-hour</Term>} value={`${usd(wk.avgPrice)}/work-h`} rows={[
        ...wk.perModel.map((x) => ({ label: x.name, value: `${usd(x.price)}/work-h` })),
      ]}>{'Revenue per work-hour done, averaged over what buyers take. Each model prices at the going rate for its work ([[markup|margin per hour]]); your [[priceTier|price stance]] sets how much margin you keep.'}</TipCard>}>
        <div className="k">Price</div><div className="v" data-test={`prod-price.${c.id}`}>{usd(wk.avgPrice)}</div><div className="s">per work-hour</div>
      </Tip>
    </div>
  );
}

/** Serving compute served vs needed, and the one-line consequence of rationing. */
function ServingSec({ c }: { c: ProductCard }) {
  const cp = c.compute;
  const ta = c.turnedAway;
  const chat = c.channel === 'consumer';
  const short = cp.short > 0.5;
  const pct = cp.need > 0 ? Math.min(1, cp.served / cp.need) : 1;
  const tip = () => <TipCard title={<Term id="servingCompute">Serving compute</Term>} value={`${F.h100e(Math.min(cp.served, cp.need))} of ${F.h100e(cp.need)} H100e`}
    rows={[{ label: 'Needed by its buyers', value: `${F.h100e(cp.need)} H100e` }, { label: 'Served', value: `${F.h100e(cp.served)} H100e` },
      ...(short ? [{ label: 'Short by', value: `${F.h100e(cp.short)} H100e`, tone: 'neg' as const }] : cp.spare > 0.5 ? [{ label: 'Spare', value: `${F.h100e(cp.spare)} H100e` }] : [])]}>
    {chat ? 'Paying users are served first; free users get fewer messages when compute is short (rate-limited), and they do not leave for it.' : 'A product short of serving compute keeps its price and serves the same share of every buyer\'s work; the rest buy from their next choice.'}</TipCard>;
  const awayTip = () => <TipCard title={<Term id="turnedAway">Buyers turned away</Term>} value={chat ? `${F.count(ta.subs)} paying users` : `${F.money(ta.dollars, { perYear: true })}`}
    rows={[...(chat ? [] : [{ label: 'Work', value: `${F.count(ta.hours)} work-h a year` }]),
      ...ta.to.slice(0, 6).map((x) => ({ label: x.kind === 'none' ? 'Buy no AI' : `To ${x.name}`, value: chat ? `${F.count(x.subs)} users` : `${F.count(x.hours)} work-h` }))]}>
    At its list price, a year. It rations rather than raise its price: each buyer gets the same share of its work served.</TipCard>;
  let line: ReactNode = null;
  if (chat && (cp.freeLimited || cp.payingShort)) {
    line = cp.payingShort
      ? <Tip content={awayTip}><div className="away" data-test={`prod-away.${c.id}`}><DoorOpen size={14} /> <b className="n">{F.count(ta.subs)}</b> paying users <Term id="turnedAway">turned away</Term></div></Tip>
      : <Tip content={tip}><div className="away" data-test={`prod-away.${c.id}`}><Timer size={14} /> <Term id="freeTier">Free users</Term> rate-limited <span className="t3">· paying users all served</span></div></Tip>;
  } else if (short && ta.dollars > 0.0005) {
    line = <Tip content={awayTip}><div className="away" data-test={`prod-away.${c.id}`}><DoorOpen size={14} /> <b className="n">{F.money(ta.dollars)}/yr</b> of buyers <Term id="turnedAway">turned away</Term></div></Tip>;
  } else if (short) {
    line = <Tip content={tip}><div className="away" data-test={`prod-away.${c.id}`}><DoorClosed size={14} /> short by {F.h100e(cp.short)} H100e</div></Tip>;
  } else {
    line = <Tip content={tip}><div className="away ok"><CircleCheck size={14} /> all buyers served</div></Tip>;
  }
  return (
    <div className="sec2" data-test={`prod-serving.${c.id}`}>
      <Tip as="div" content={tip}>
        <div className="sh"><span className="cap"><Term id="servingCompute">Serving compute</Term></span><span className="sp" /><span className="t3 sm"><b className="n t2">{F.h100e(Math.min(cp.served, cp.need))}</b> of {F.h100e(cp.need)} needed</span></div>
        <div className="cbar"><i style={{ width: `${pct * 100}%` }} /></div>
      </Tip>
      {line}
    </div>
  );
}

/** Price stance: Best profit / Win share, through product.update (stance). The tooltip previews the change over the coming year, buyers moving included. */
function StanceSwitch({ s, d, base }: { s: GameStateV2; d: Deployment; base: MarketBase }) {
  const chat = d.channel === 'consumer';
  const later = chat
    ? 'Buyers move gradually, over the following months: your [[customerStock|share of users]] and the [[paidShare|paid share]] adjust as they do. The figure is the change in profit over the coming year, with that movement included.'
    : 'Buyers move gradually, over the following months: your [[customerStock|customer share]] adjusts as they do. The figure is the change in profit over the coming year, with that movement included.';
  const optTip = (t: PriceStance) => () => {
    if (t === d.stance) return <TipCard title={<Term id={t === 'profit' ? 'bestProfit' : 'winShare'}>{STANCE_LABEL[t]}</Term>} value="current">{t === 'profit' ? 'Each model at the going rate for the work it does.' :`Each model keeps ${F.pct(WIN_SHARE_FRACTION)} of the margin the going rate allows.`}</TipCard>;
    const pv = stancePreview(s, d.id, base);
    const dl = pv?.delta;
    return <TipCard title={<><Term id={t === 'profit' ? 'bestProfit' : 'winShare'}>{STANCE_LABEL[t]}</Term> from {fmtDate(dateOf(s, s.time.day + 1))}</>} value={dl && !dl.blocked ? <span className={dl.all.profit < 0 ? 'tone-neg' : 'tone-pos'}>{F.money(dl.all.profit, { signed: true, perYear: true })}</span> : undefined}
      rows={dl && !dl.blocked ? [{ label: 'Profit, coming year', value: F.money(dl.all.profit, { signed: true, perYear: true }), tone: dl.all.profit < 0 ? 'neg' : 'pos' }] : dl?.blocked ? [{ label: 'Blocked', value: dl.blocked, tone: 'neg' }] : []}
      footer="Over the coming year, as buyers move.">{`${t === 'share' ? `Prices drop to keep ${F.pct(WIN_SHARE_FRACTION)} of the margin.` : 'Prices go back to the full going-rate margin.'} ${later}`}</TipCard>;
  };
  return (
    <div className="setrow" data-test={`prod-stance.${d.id}`}>
      <span className="k"><Term id="priceTier">Price stance</Term></span>
      <span className="seg3">
        {(['profit', 'share'] as PriceStance[]).map((t) => {
          const I = t === 'profit' ? TrendingUp : Users;
          return (
            <Tip key={t} content={optTip(t)}>
              <button className={d.stance === t ? 'on' : ''} data-opt={t} data-test={`prod-stance-opt.${d.id}.${t}`}
                onClick={() => { if (d.stance !== t) store.act('product.update', { id: d.id, stance: t }); }}><I size={12} /> {STANCE_LABEL[t]}</button>
            </Tip>
          );
        })}
      </span>
    </div>
  );
}

/** Lineup rows: measured skill, share of hours or "sells nothing" (Chat: whom each serves); click to swap; add row. */
function LineupSec({ c, pop, toggle }: { c: ProductCard; pop: PopAt | null; toggle: PopToggle }) {
  const chat = c.channel === 'consumer';
  const SERVES: Record<NonNullable<LineupCardRow['serves']>, string> = { paying: 'paying users', free: 'free users', 'paying and free': 'all users', nobody: 'serves nobody' };
  return (
    <div className="sec2" data-test={`prod-lineup.${c.id}`}>
      <div className="sh"><span className="cap"><Term id="lineup">Lineup</Term></span><span className="sp" />{!chat && <span className="t3 xs">buyers pick per task</span>}</div>
      <div className="lu hd2"><span /><span>model</span><span><Term id="L">skill</Term></span><span>{chat ? 'serves' : <Term id="productWork">work done</Term>}</span></div>
      {c.lineup.map((r, k) => {
        const sel = pop?.id === c.id && pop.mode === 'swap' && pop.slot === r.id;
        const rowTip = (x: LineupCardRow) => () => <TipCard title={x.name} value={x.main ? 'main model' : `lineup model ${k + 1}`} rows={[
          { label: <Term id="L">Skill on tests</Term>, value: F.level(x.skill) },
          ...(chat ? [{ label: 'Serves', value: SERVES[x.serves ?? 'nobody'] }] : x.sellsNothing ? [{ label: <Term id="productWork">Work done</Term>, value: 'none' }] : [{ label: 'Share of the work', value: F.pct(x.share, 1) }, { label: <Term id="hourPrice">Price per work-hour</Term>, value: `${usd(x.price)}/work-h` }]),
        ]} footer={x.main ? 'Click to replace it (the main model cannot be removed).' : 'Click to replace it or remove it.'} />;
        const dead = chat ? r.serves === 'nobody' : r.sellsNothing;
        return (
          <div key={r.id} className={`lu row-m ${sel ? 'sel' : ''} ${dead ? 'dead' : ''}`} data-lu={`${c.id}:${r.id}`} data-test={`prod-tier.${c.id}.${k}`} role="button"
            onClick={(e) => toggle(c.id, 'swap', r.id, e)}>
            <Tip content={rowTip(r)}><span className="ro">{k + 1}</span></Tip>
            <Tip className="mn-w" content={rowTip(r)}><span className="mn">{r.name}{r.main && <span className="mtag">main</span>}</span></Tip>
            <Tip content={() => <TipCard title={<Term id="L">Skill on tests</Term>} value={F.level(r.skill)}>{`${r.name}'s measured skill${r.evaluating ? ' (its parent\'s reading: its own tests are running)' : ''}. The bar runs from your weakest to your strongest model.`}</TipCard>}>
              <span className="sk"><i style={{ width: `${Math.max(3, r.skillPos * 100)}%` }} /></span>
            </Tip>
            {chat
              ? <span className={`t2 sm ${dead ? 't3' : ''}`}>{SERVES[r.serves ?? 'nobody']}</span>
              : dead
                ? <Tip content={() => <TipCard title={`${r.name} sells nothing`}>In every band of tasks, buyers find a better offer for the price: another model in this lineup or a rival&apos;s.</TipCard>}><span className="t3 sm">sells nothing</span></Tip>
                : <Tip content={() => <TipCard title={r.name} value={`${F.pct(r.share, 1)} of the work`} rows={[{ label: 'Work done a year', value: `${F.count(r.hours)} work-h` }, { label: <Term id="hourPrice">Price per work-hour</Term>, value: `${usd(r.price)}/work-h` }]}>{r.main ? 'Does the hardest tasks the product sells.' : 'Sells where buyers find it the best offer for the price.'}</TipCard>}>
                  <span className="hbw"><span className="hb"><i style={{ width: `${Math.min(1, r.share) * 100}%` }} /></span><span className="pc">{F.pct(r.share)}</span></span>
                </Tip>}
          </div>
        );
      })}
      <Tip content={() => <TipCard title="Add a model" value={`${c.canAdd} you could add`}>{c.canAdd ? 'Ready models of yours this product can sell. Each row previews the change over the coming year, as buyers move, in profit, work done and serving compute.' : 'No ready model of yours that this product can sell is left out of it.'}</TipCard>}>
        <button className={`addm ${pop?.id === c.id && pop.mode === 'add' ? 'sel' : ''}`} data-lu={`${c.id}:add`} data-test={`prod-lineup-add.${c.id}`} disabled={!c.canAdd} onClick={(e) => toggle(c.id, 'add', undefined, e)}>
          <Plus size={14} /> Add a model <span className="t3">· {c.canAdd} you could add</span>
        </button>
      </Tip>
    </div>
  );
}

/** Tools as chips (with certification marks; click one to remove it) and "+ Add a tool" (the tools popover). */
function ToolsSec({ s, d, c, pop, toggle }: { s: GameStateV2; d: Deployment; c: ProductCard; pop: PopAt | null; toggle: PopToggle }) {
  const more = c.tools.more.length;
  const adding = pop?.id === d.id && pop.mode === 'toolAdd';
  return (
    <div className="sec2" data-test={`prod-feats.${d.id}`}>
      <div className="sh"><span className="cap"><Term id="feature">Tools</Term></span></div>
      <div className="tools">
        {c.tools.on.map((t) => <ToolChip key={t.id} s={s} d={d} t={t} sel={pop?.id === d.id && pop.mode === 'tool' && pop.slot === t.id} toggle={toggle} />)}
        <Tip content={() => <TipCard title="Tools that fit" value={`${more} more`} rows={c.tools.more.map((x) => ({ label: x.name, value: x.built ? 'built: switch on' : 'build first' }))}>{'Tools this product could carry. Engineers build a tool once for the whole lab; then switch it on per product.'}</TipCard>}>
          <button className={`tool add ${adding ? 'sel' : ''}`} data-lu={`${d.id}:addtool`} data-test={`prod-tool-add.${d.id}`} disabled={!more} onClick={(e) => toggle(d.id, 'toolAdd', undefined, e)}>{more ? <Plus size={14} /> : <Check size={14} />} {more ? 'Add a tool' : 'All tools on'} {more > 0 && <span className="t3">· {more} more fit</span>}</button>
        </Tip>
      </div>
    </div>
  );
}

function ToolChip({ s, d, t, sel, toggle }: { s: GameStateV2; d: Deployment; t: ToolOnProduct; sel: boolean; toggle: PopToggle }) {
  const f = PRODUCT_TOOLS.find((x) => x.id === t.id)!;
  const I = TOOL_ICON[t.id] ?? Blocks;
  return (
    <Tip content={() => <FeatureTip s={s} d={d} f={f} certs={t} />}>
      <span className={`tool clk ${sel ? 'sel' : ''}`} role="button" data-tool={t.id} data-lu={`${d.id}:tool:${t.id}`} onClick={(e) => toggle(d.id, 'tool', t.id, e)}><I size={14} /><span>{t.name}</span>
        {t.certs.map((x) => (
          <span key={x.sector} className={`cert ${x.state}`} data-cert={x.sector}>
            {x.state === 'certified' ? <BadgeCheck size={12} /> : <Clock size={12} />}{x.name}{x.state === 'certifying' ? ` ${F.days(x.daysLeft)}` : ''}
          </span>
        ))}
      </span>
    </Tip>
  );
}

// ───────── a product not launched: the launch card in its place ─────────
function LaunchCard({ s, ch }: { s: GameStateV2; ch: Ch4 }) {
  const ready = useMemo(() => launchReady(s), [s, s.time.day]);
  const vs = s.player.models.versions.filter((v) => usable(v) ).sort((a, b) => mL(s, b) - mL(s, a));
  const v = vs[0];
  // The launch gate (safety committee holds, no ready model): the button is blocked with its reason.
  const gate = v ? deployGate(s, v, ch) : `${pname(ch)} needs a ready model: train one on Next run`;
  const Icon = P_ICON[ch] ?? ICON.product;
  const pend = pendingLaunch(s, ch);
  const eta = pend ? buildEtas(s).etas.get(pend.id) : undefined;
  return (
    <section className="card2 pcard agents" data-test="prod-launch" data-launch={ch}>
      <div className="ph2">
        <span className="pi"><Icon size={18} /></span>
        <div className="pnw"><div className="pn">{pname(ch)}</div><div className="who"><Users size={12} /> {ch === 'consumer' ? 'the public' : ch === 'api' ? 'small firms & developers' : ch === 'enterprise' ? 'large firms & government' : 'trusted, security-regulated organisations'}</div></div>
        <span className="sp" />
        {pend
          ? <Tip content={() => <TipCard title="Being built" rows={[{ label: 'Work left', value: `${(pend.needTW - pend.doneTW).toFixed(1)} of ${pend.needTW.toFixed(0)} team-weeks` }]}>Engineers build the launch; it goes live when built.</TipCard>}><span className="chip2" data-test="prod-launch-building"><Hammer size={11} /> {eta !== undefined && Number.isFinite(eta) ? `live in ${F.days(eta)}` : 'waits for engineers'}</span></Tip>
          : <span className="chip2">not launched</span>}
      </div>
      <div className="dim">{PRODUCT_DEFS[ch]?.blurb}</div>
      <div className="lfoot">
        {pend
          ? <ActBtn id="build.cancel" testId={`product.launch.cancel.${ch}`} params={{ id: pend.id }} label="Cancel launch" />
          : <ActBtn id="product.launch" testId={`product.launch.${ch}`} params={{ channel: ch, ...(v ? { versionId: v.id } : {}) }} primary icon={Rocket} label={<>Launch {pname(ch)}</>} block={gate === true ? undefined : gate} reason />}
        {!pend && <Tip content={() => <TipCard title="Time to launch" value={weeks(ready.weeks)}>Engineers build the launch; the time depends on their spare capacity. It goes live when built.</TipCard>}><span className="dim small">{weeks(ready.weeks)} of engineering</span></Tip>}
      </div>
    </section>
  );
}

/** A model whose buyers would need more serving compute than is available to them, in player words. */
const shortWords = (x: ModelShort) => `${x.name}'s buyers would need ${F.h100e(x.need)} H100e; about ${F.h100e(x.available)} is available to them.`;

/** The delta cells (profit, users or work-hours, compute need) of a popover row and the row's tooltip: shared by the lineup and tools popovers. */
function deltaViews(s: GameStateV2, chat: boolean) {
  const signed = (x: number, f: (v: number) => string) => (Math.abs(x) < 1e-9 ? '0' : f(x));
  const cells = (dl: EditDelta) => {
    const a = dl.all;
    const tn = (x: number, goodUp = true) => (Math.abs(x) < 1e-6 ? 't2' : (x > 0) === goodUp ? 'good' : 'bad');
    return <>
      <span className={`n ${tn(a.profit)}`}>{signed(a.profit, (x) => F.money(x, { signed: true }))}</span>
      <span className={`n ${tn(chat ? a.paying : a.hours)}`}>{chat ? signed(a.paying, (x) => F.count(x, true)) : signed(a.hours, (x) => F.count(x, true))}</span>
      <span className={`n ${tn(a.need, false)}`}>{signed(a.need, (x) => F.count(x, true))}</span>
    </>;
  };
  /** The year-ahead change rows of an edit and the notes under them (or why it is not allowed). */
  const changeOf = (dl: EditDelta) => {
    if (dl.blocked) return { blocked: dl.blocked, rows: [], footer: '', note: null };
    const r = (label: ReactNode, x: (n: MarketNumbers) => number, f: (v: number) => string, goodUp = true) => {
      const v = x(dl.all);
      return { label, value: `${f(x(dl.product))} here · ${f(v)} all products`, tone: (Math.abs(v) < 1e-6 ? 'neutral' : (v > 0) === goodUp ? 'pos' : 'neg') as 'pos' | 'neg' | 'neutral' };
    };
    return {
      blocked: undefined,
      rows: [
        r(<Term id="profit">Profit</Term>, (n) => n.profit, (v) => F.money(v, { signed: true })),
        r('Revenue', (n) => n.revenue, (v) => F.money(v, { signed: true })),
        chat ? r(<Term id="paidShare">Paying users</Term>, (n) => n.paying, (v) => F.count(v, true)) : r(<Term id="productWork">Work done</Term>, (n) => n.hours, (v) => `${F.count(v, true)} work-h`),
        r(<Term id="servingCompute">Serving compute need</Term>, (n) => n.need, (v) => `${F.count(v, true)} H100e`, false),
        r(<Term id="turnedAway">Buyers turned away</Term>, (n) => n.turnedAway, (v) => F.money(v, { signed: true }), false),
      ],
      footer: `The average of the year from ${fmtDate(dateOf(s, dl.fromDay))} with the change, against the average year without it.`,
      note: <>
        <Rich text={'Over the coming year as buyers move: your customers, paid share and prices drift toward where the change sends them. Your products share one [[servingCompute|serving compute]] queue, so "all products" is the change to your lab.'} />
        {dl.short.map((x) => <div key={x.id} className="tone-neg"><Rich text={`${shortWords(x)} Your compute serves the buyers who pay most per H100e first; the rest are [[turnedAway|turned away]].`} /></div>)}
      </>,
    };
  };
  const rowTip = (title: ReactNode, dl: EditDelta) => () => {
    const c = changeOf(dl);
    if (c.blocked) return <TipCard title={title} value={<span className="tone-neg">not allowed</span>}>{c.blocked}</TipCard>;
    return <TipCard title={title} value="change over the coming year" rows={c.rows} footer={c.footer}>{c.note}</TipCard>;
  };
  return { cells, rowTip, changeOf };
}

// ───────── L2: the lineup popover (M13) ─────────
function LineupPop({ s, at, base, close }: { s: GameStateV2; at: PopAt; base: MarketBase; close: () => void }) {
  const fit = usePopFit(at);
  const d = s.player.deployments.find((x) => x.id === at.id);
  const chat = d?.channel === 'consumer';
  const opts = useMemo<LineupOption[]>(() => (at.mode === 'swap' && at.slot ? lineupSwapOptions(s, at.id, at.slot, base) : lineupAddOptions(s, at.id, base)), [base, at.id, at.mode, at.slot]);
  const rm = useMemo(() => (at.mode === 'swap' && at.slot ? lineupRemovePreview(s, at.id, at.slot, base) : undefined), [base, at.id, at.mode, at.slot]);
  // The white tick on each skill bar: the model being replaced (add mode: the main model).
  // `short`: the product turns buyers away today, so "all buyers served" after an option is news worth a line.
  const { tick, short } = useMemo(() => {
    const c = productCards(s, base).find((x) => x.id === at.id);
    return { tick: c?.lineup.find((r) => r.id === (at.slot ?? d?.versionId))?.skillPos, short: !!c && (c.compute.short > 0.5 || c.turnedAway.hours + c.turnedAway.subs > 1) };
  }, [base, at.id, at.slot]);
  if (!d) return null;
  const slotName = at.slot ? versionById(s, at.slot)?.name ?? at.slot : '';
  const apply = (c: ProductChanges) => { if (!store.act('product.update', editParams(d.id, c))) close(); };
  const { cells, rowTip } = deltaViews(s, chat);
  return (
    <div ref={fit} className={`lu-pop ${at.side}`} data-test="lu-pop" data-mode={at.mode} style={{ left: at.x, top: at.y, width: popWidth(at.mode), ['--ay' as string]: `${at.arrowY}px` }}>
      <div className="phd">
        <span className="w">{at.mode === 'swap' ? <>Replace {slotName}</> : <>Add a model to {pname(d.channel)}</>}</span><span className="sp" />
        <span className="t3 xs">change over the coming year</span>
        <button className="x" aria-label="Close" data-test="lu-pop-close" onClick={close}><X size={14} /></button>
      </div>
      <div className="po hd3"><span>model</span><span><Term id="L">skill</Term></span><span><Term id="servingFlop">cost to serve</Term></span><span><Term id="profit">profit</Term></span><span>{chat ? <Term id="paidShare">paying users</Term> : <Term id="productWork">work-hours</Term>}</span><span><Term id="servingCompute">compute need</Term></span></div>
      {opts.length === 0 && <div className="t3 sm pempty">No other ready model of yours can go here.</div>}
      {opts.map((o) => (
        <Tip key={o.id} as="div" content={rowTip(<>{at.mode === 'swap' ? `${slotName} → ${o.name}` : `Add ${o.name}`}</>, o.delta)}>
          <button className={`po ${o.delta.blocked ? 'off' : ''}`} data-opt={o.id} disabled={!!o.delta.blocked} onClick={() => apply(o.delta.changes)}>
            <span className="mn">{o.name}{o.isNew && <span className="chip2 good xs">new</span>}</span>
            <span className="sk"><i style={{ width: `${Math.max(3, o.skillPos * 100)}%` }} />{tick !== undefined && <b style={{ left: `${tick * 100}%` }} />}</span>
            <span className="n t2">×{o.costRatio >= 10 ? o.costRatio.toFixed(1) : o.costRatio.toFixed(2)}</span>
            {o.delta.blocked ? <span className="n bad span3">{o.delta.blocked}</span> : cells(o.delta)}
          </button>
          {short && o.delta.allServed && !o.delta.blocked && <div className="pnote"><CircleCheck size={12} /> all buyers served</div>}
          {!o.delta.blocked && o.delta.short.map((x) => <div key={x.id} className="pnote warn" data-test={`lu-short.${x.id}`}><TriangleAlert size={12} /> {shortWords(x)}</div>)}
        </Tip>
      ))}
      {rm && (
        <Tip as="div" content={rowTip(`Remove ${slotName}`, rm)}>
          <button className="po rm" data-opt="remove" data-test="lu-pop-remove" disabled={!!rm.blocked} onClick={() => apply(rm.changes)}>
            <span className="mn"><Trash2 size={14} /> Remove from lineup</span><span /><span />
            {rm.blocked ? <span className="n bad span3">{rm.blocked}</span> : cells(rm)}
          </button>
        </Tip>
      )}
      {at.mode === 'swap' && at.slot === d.versionId && <div className="t3 xs pfoot2">The main model cannot be removed: replace it.</div>}
    </div>
  );
}

// ───────── L2: product drawer ─────────
function ProductDrawer({ s, base, openSwap }: { s: GameStateV2; base: MarketBase; openSwap: (id: string, slot: string) => void }) {
  const id = store.tab[DRAWER] ?? '';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.tip')) store.setTab(DRAWER, ''); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const d = s.player.deployments.find((x) => x.id === id && x.status !== 'withdrawn');
  const r = d ? base.reads.get(d.id) : undefined;
  if (!d || !r) return null;
  const close = () => store.setTab(DRAWER, '');
  const Icon = P_ICON[d.channel] ?? ICON.product;
  return (
    <>
      <div className="pf-scrim" onClick={close} />
      <aside className="pf-drawer prd-drawer" data-test="prod-drawer" data-card={d.id}>
        <div className="pf-dh"><Icon size={20} className="dim" /><h2>{pname(d.channel)} · {d.channel === 'consumer' ? 'Users' : 'Customers'}</h2><span className="sp" /><button className="btn btn-sm btn-ghost" aria-label="Close" data-test="prod-drawer-close" onClick={close}><X size={16} /></button></div>
        <SectorShares s={s} d={d} r={r} />
        <div className="prd-limit" data-test="prod-limit">
          <div className="row-i"><Gauge size={17} /><b><Term id="bindingCause">Limited by</Term> {BOUND_WORD[r.bound]}</b></div>
          <div>{limitReason(r)}</div>
          <div className="lim-rows" data-test="prod-limits">
            <Limit id="price.valueCap" tone={r.valueCapped > 0.05 ? 'warn' : 'quiet'}>{F.pct(r.valueCapped)} of sales at what the work is worth</Limit>
            <Limit id="product.rationed" tone={r.turnedAway.dollars > 0.005 ? 'warn' : 'quiet'}>{r.turnedAway.dollars > 0.005 ? `${F.money(r.turnedAway.dollars)}/yr of buyers turned away` : 'no buyers turned away'}</Limit>
            <Limit id="product.demandMods" tone="quiet">{(() => { const m = demandModifiers(s, d); return m.length ? m.map((x) => (Number.isNaN(x.mult) ? x.label : `${x.label} ×${x.mult.toFixed(2)}`)).join(' · ') : 'no demand modifiers'; })()}</Limit>
          </div>
        </div>
        <WinBackSec s={s} d={d} close={close} openSwap={openSwap} />
        <GuardsSec d={d} />
      </aside>
    </>
  );
}

function SectorShares({ s, d, r }: { s: GameStateV2; d: Deployment; r: ProductRead }) {
  const [all, setAll] = useState(false);
  const c = r.cust;
  const chat = d.channel === 'consumer';
  const rows = c.bySeg.filter((x) => x.w > 0);
  const shown = all ? rows : rows.slice(0, 4);
  const top = Math.max(...rows.map((x) => Math.max(x.stock, x.target)), 0) > 0.46 ? 1 : 0.5;
  const X = (v: number) => `${(v / top) * 100}%`;
  const ticks = (top > 0.5 ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0, 0.1, 0.2, 0.3, 0.4, 0.5]);
  const sib = s.player.deployments.find((x) => x.id !== d.id && x.status !== 'withdrawn' && !chat && (x.channel === 'api' || x.channel === 'enterprise' || x.channel === 'vetted') && (d.channel === 'api' || d.channel === 'enterprise' || d.channel === 'vetted'));
  const tau = c.taus[0]?.days;
  return (
    <div className="sec" data-test="prod-sectors">
      <div className="row-i"><span className="cap" style={{ flex: 1 }}>{chat ? 'Your share of consumer chat spend' : 'Your share of each sector\'s spend'}</span>
        <span className="row-i dim small" style={{ gap: 12 }}><span className="row-i"><i className="lg-now" />now</span><span className="row-i"><i className="lg-tgt" />where buyers are heading</span></span></div>
      <Tip as="div" className="psx hd" content={() => <TipCard title="Share of the spend">Your share of what buyers in each sector spend on AI work, across the regions, weighted by spend.</TipCard>}><span /><div className="trk">{ticks.map((t) => <span key={t} className="num dim" style={{ left: X(t) }}>{F.pct(t)}</span>)}</div><span /></Tip>
      {shown.map((x) => {
        const g = x.target - x.stock;
        const mv = Math.abs(g) > 0.005;
        return (
          <div className="psx" key={x.seg} data-sector={x.seg}>
            <span className="snm">{x.seg === 'consumer' ? 'Chat users' : SECTOR_NAME[x.seg] ?? x.seg}{CERT_SECTOR_IDS.includes(x.seg) && <span className="chip2 xs"><ShieldCheck size={11} />certifiable</span>}</span>
            <div className="trk"><div className="ax" />
              {mv && <div className={`arr ${g < 0 ? 'lose' : 'gain'}`} style={{ left: X(Math.min(x.stock, x.target)), width: `${(Math.abs(g) / top) * 100}%` }} />}
              {mv && <div className="tgt" style={{ left: X(x.target) }} />}
              <div className="now" style={{ left: X(x.stock) }} />
            </div>
            <Tip content={() => <TipCard title={x.seg === 'consumer' ? 'Chat users' : SECTOR_NAME[x.seg] ?? x.seg} rows={[{ label: 'Your share now', value: F.pct(x.stock, 1) }, { label: <Term id="targetShare">Where buyers are heading</Term>, value: F.pct(x.target, 1) }, { label: 'Share of the spend you sell into', value: F.pct(x.w, 1) }]} />}><span className="num v">{F.pct(x.stock)} {mv && <span className={g < 0 ? 'dn' : 'up'}>→ {F.pct(x.target)}</span>}</span></Tip>
          </div>
        );
      })}
      {rows.length > 4 && <button className="fold" data-test="prod-sectors-more" onClick={() => setAll(!all)}><ChevronRight size={12} className={all ? 'rot' : ''} />{all ? 'Fewer sectors' : `${rows.length - 4} more sectors, smaller spend`}</button>}
      <div className="dim">
        {sib && <>Shared with {pname(sib.channel)}: both sell to the same buyers. </>}
        {tau !== undefined && <>Buyers switch over <b className="w">{about(tau)}</b>{c.days > 0 && Number.isFinite(c.days) ? <>; at this pace your share reaches the target in <b className="w">{about(c.days)}</b>.</> : c.days === 0 ? '; your share is at the target.' : '; the target is more than 3 years away.'}</>}
      </div>
    </div>
  );
}

function WinBackSec({ s, d, close, openSwap }: { s: GameStateV2; d: Deployment; close: () => void; openSwap: (id: string, slot: string) => void }) {
  const opts = useMemo(() => winBack(s, d), [s, s.time.day, d]);
  // UB-F: the model fix's share preview (the edit preview on a copy: where buyers would head with it in the lineup).
  const modelPv = useMemo(() => {
    const o = opts.find((x) => x.kind === 'model');
    if (!o || o.kind !== 'model' || o.testing || editBlock(s, d, { versionId: o.version.id })) return undefined;
    const pv = previewEdit(s, d, { versionId: o.version.id }, undefined, 0); // where buyers head today
    return pv.before && pv.after ? { a: pv.before.cust.target, b: pv.after.cust.target } : undefined;
  }, [s, s.time.day, d, opts]);

  if (!opts.length) return null;
  return (
    <div className="sec" data-test="prod-winback">
      <div className="cap">What could win buyers back</div>
      {opts.map((o) => {
        if (o.kind === 'model') return (
          <div className="opt" key="m" data-opt="model">
            <span className="oi"><Brain size={18} /></span>
            <div><div className="ot">Add {o.version.name} to the lineup</div><Tip as="div" className="os" content={() => <TipCard title={o.version.name}>{o.testing ? 'Its tests run now (MODELS).' : 'Measured skill on tests; the edit preview shows what it would do to revenue.'}</TipCard>}>{o.testing ? 'In testing now; its skill is known when the tests finish' : `Measures ${F.level(mL(s, o.version))} on tests, above the model this product sells`}</Tip>
              {modelPv && <Tip as="div" className="os" content={() => <TipCard title={<Term id="targetShare">Where buyers are heading</Term>} value={`${F.pct(modelPv.a, 1)} → ${F.pct(modelPv.b, 1)}`}>Your target share with {o.version.name} as this product&apos;s model, from the edit preview at today&apos;s demand. Customers move toward it at the sector&apos;s switching speed.</TipCard>}><span data-test="prod-winback-share">buyers head to <b className="num">{F.pct(modelPv.a, 1)} → {F.pct(modelPv.b, 1)}</b></span></Tip>}</div>
            {o.testing
              ? <Ref id="modelsTesting" to={{ panel: 'models' }}>Models</Ref>
              : <button className="btn btn-sm" data-test="prod-winback-model" onClick={() => { close(); openSwap(d.id, d.versionId); }}>Preview</button>}
          </div>
        );
        if (o.kind === 'knowhow') return (
          <div className="opt" key="k" data-opt="knowhow">
            <span className="oi"><Rocket size={18} /></span>
            <div><div className="ot">Train a stronger model</div><Tip as="div" className="os" content={() => <TipCard title={<Term id="trainedIn">Waiting</Term>}>Your estimate of the know-how no model of yours has yet (RESEARCH › Know-how).</TipCard>}>×{o.x.toFixed(1)} {o.area.toLowerCase()} know-how is waiting for a new base model</Tip></div>
            <Ref id="nextRun" to={{ panel: 'blueprint' }}>Next run</Ref>
          </div>
        );
        return (
          <div className="opt" key="c" data-opt="cert">
            <span className="oi"><ShieldCheck size={18} /></span>
            <div><div className="ot">Certify {pname(d.channel)} for {o.name.split(/[ ,]/)[0]} with {o.toolName}</div><Tip as="div" className="os" content={() => <TipCard title="Certification" rows={[{ label: 'Harness', value: o.built ? `${o.toolName} (built)` : `build ${o.toolName}` }, { label: 'Then', value: `${CERT_DAYS} days · ${F.money(CERT_CASH)}` }, { label: 'Buyers there', value: `adoption friction −${CERT_FRICTION_CUT}` }]} />}>{o.built ? 'Switch it on' : `${weeks(o.weeks)} of engineering`}, then {CERT_DAYS} days and {F.money(CERT_CASH)} · your {o.name.split(/[ ,]/)[0]} buyers adopt more easily</Tip></div>
            {o.built
              ? <ActBtn id="product.update" testId={`prod-winback-cert.${d.id}`} params={{ id: d.id, features: [...d.features, o.tool].join(',') }} label="Switch on" />
              : <ActBtn id="feature.build" testId={`prod-winback-cert.${d.id}`} params={{ id: o.tool, product: d.id }} label="Build" />}
          </div>
        );
      })}
    </div>
  );
}


/** The product's buyer checks (KYC, API only: a lever on who may buy, so it sits with the product) and Retire. The restraint
 *  level, monitor and misuse filter live on SAFETY › Restrain (the card's "Safeguards" chip links there). */
function GuardsSec({ d }: { d: Deployment }) {
  return (
    <div className="sec" data-test={`prod-guards.${d.id}`}>
      {d.channel === 'api' && <KycRow d={d} />}
      <div className="row-i"><span className="sp" /><ActBtn id="product.retire" testId={`product.retire.${d.id}`} params={{ id: d.id }} label={`Retire ${pname(d.channel)}`} /></div>
    </div>
  );
}

/** KYC 0-3: each level leaves ten times fewer of the anonymous buyers distillers hide among, and some buyers leave rather than verify. */
function KycRow({ d }: { d: Deployment }) {
  const tip = () => <TipCard title={<Term id="kyc">KYC</Term>} value={`level ${d.kyc}`} rows={[{ label: 'Distiller leak through this product', value: `÷${10 ** d.kyc}` }, { label: 'Buyers who leave rather than verify', value: F.pct(KYC_REFUSE * d.kyc, 0) }, { label: 'Demand', value: `×${F.num(kycDemandFactor(d), 3)}` }]}>Each level leaves ten times fewer of the anonymous buyers distillers hide among; {F.pct(KYC_REFUSE, 0)} of those asked leave rather than verify.</TipCard>;
  return (
    <div className="row-i" data-test={`prod-kyc.${d.id}`} data-home="kyc">
      <Tip content={tip}><span><Term id="kyc">KYC</Term></span></Tip>
      <span className="row-i">
        {[0, 1, 2, 3].map((k) => (k === d.kyc
          ? <span key={k} className="seg-on" data-test={`kyc.${k}`}>{k}</span>
          : <ActBtn key={k} id="product.update" testId={`kyc.${d.id}.${k}`} params={{ id: d.id, kyc: k }} label={String(k)} />))}
      </span>
    </div>
  );
}

// ───────── tools editor (built once lab-wide, on here), lineup editor, edit preview ─────────
/** One icon per feature type: DoorOpen enabler, Ruler horizon extender (task length), Blocks scaffold. */
const FT_ICON: Record<FeatureKind, LucideIcon> = { enabler: DoorOpen, horizon: Ruler, scaffold: Blocks };
const FT_TERM: Record<FeatureKind, string> = { enabler: 'featEnabler', horizon: 'featHorizon', scaffold: 'featScaffold' };
const FT_LABEL: Record<FeatureKind, string> = { enabler: 'enabler', horizon: 'horizon', scaffold: 'scaffold' };

/** The feature's tooltip: typed effects with units, tokens, build cost, upkeep, on here, internal use, gate, risk. */
function FeatureTip({ s, d, f, certs, change }: { s: GameStateV2; d: Deployment; f: ProductToolDef; certs?: ToolOnProduct; change?: ReturnType<ReturnType<typeof deltaViews>['changeOf']> }) {
  const v = featureView(f, d.channel);
  const built = s.player.features.includes(f.id);
  const on = d.features.includes(f.id);
  const tok = v.lines.reduce((a, l) => Math.max(a, l.tokens), 1);
  const gate = f.node ? TREE_BY_ID[f.node]?.name ?? f.node : undefined;
  const rv = toolRivalsView(s, f.id);
  return <TipCard title={toolName(f)} value={v.kinds.map((k) => FT_LABEL[k]).join(' + ')} rows={[
    ...v.lines.map((l) => ({ label: <><Term id={FT_TERM[l.kind]}>{FT_LABEL[l.kind]}</Term> <span className="dim">· {l.where}</span></>, value: `${l.effect}${l.tokens !== 1 ? ` · serving cost ×${l.tokens}` : ''}${l.here ? '' : ' (not on this product)'}` })),
    { label: 'Build', value: `${f.buildTW} engineer team-weeks · ${F.money(f.cash)}` },
    { label: <Term id="productUpkeep">Upkeep</Term>, value: [
      ...(v.upkeepTW > 0 ? [`${v.upkeepTW.toFixed(2)} engineer team-wk/wk${v.idleTW < v.upkeepTW ? ` (${v.idleTW.toFixed(2)} while off everywhere)` : ''}`] : []),
      ...(tok > 1 ? [`serving cost ×${tok}`] : []),
    ].join(' · ') || 'none' },
    { label: 'On this product', value: !built ? 'not built yet' : on ? 'on' : 'off', tone: (built && on ? 'pos' : 'neutral') as 'pos' | 'neutral' },
    { label: <Term id="agentPackage">Internal agents</Term>, value: v.internal.length ? `${built ? '' : 'once built: '}${v.internal.join(', ')}` : 'no effect' },
    { label: <Term id="techTree">Unlocked by</Term>, value: gate ? `${gate}${f.node && nodeKnown(s, f.node) ? ' (known)' : ' (not known yet)'}` : 'nothing: buildable now', tone: (gate && f.node && !nodeKnown(s, f.node) ? 'neg' : 'neutral') as 'neg' | 'neutral' },
    ...(rv ? [{ label: 'Rivals', value: rv.have >= rv.of ? 'every rival has it' : `${rv.have} of ${rv.of} rivals have it; a rival adds it ${rv.lag} d after its model can use it` }] : []),
    ...(f.risk ? [{ label: 'Cost / risk', value: f.risk }] : []),
    ...(certs?.certs ?? []).map((x) => ({ label: <Term id="certification">{`Certified: ${x.name}`}</Term>, value: x.state === 'certified' ? 'certified' : x.state === 'certifying' ? `in ${F.days(x.daysLeft)}` : `starts tomorrow: ${CERT_DAYS} days, ${F.money(CERT_CASH)}`, tone: (x.state === 'certified' ? 'pos' : 'neutral') as 'pos' | 'neutral' })),
    ...(change ? (change.blocked ? [{ label: 'Adding it', value: change.blocked, tone: 'neg' as const }] : [{ label: 'Over the coming year', value: '', tone: 'neutral' as const }, ...change.rows]) : []),
  ]} footer={[certs?.certs.length ? `Certified, this product's buyers in the sector adopt more easily (friction −${CERT_FRICTION_CUT}) while the harness stays on.` : '', change && !change.blocked ? change.footer : ''].filter(Boolean).join(' ') || undefined}>{f.effect}</TipCard>;
}

/** The feature's type chips (icon + word). */
function FeatureKinds({ f, ch }: { f: ProductToolDef; ch: Channel }) {
  const ks = featureView(f, ch).kinds;
  return <>{ks.map((k) => { const I = FT_ICON[k]; return <span key={k} className="ft-k" data-kind={k}><I size={10} />{ks.length === 1 && FT_LABEL[k]}</span>; })}</>;
}

/** Type chips and the short typed effect (second line of a feature row). */
function FeatureFxLine({ f, ch }: { f: ProductToolDef; ch: Channel }) {
  const v = featureView(f, ch);
  return (
    <div className="ft-fx" data-test={`feature-fx.${f.id}`}>
      <FeatureKinds f={f} ch={ch} />
      <span className="ft-e">{v.short}</span>
      {v.internal.length > 0 && <Bot size={10} className="ft-int" data-test={`feature-internal.${f.id}`} />}
    </div>
  );
}

// ───────── L2: the tools popover: remove a tool from a product, or add one (built, to build, or locked) ─────────
/** A tool row whose build is queued: its build status, and a click switches it on for this product when built. */
function QueuedToolRow({ tip, id, product, name, fx, marked, eta, close }: { tip: () => ReactNode; id: string; product: string; name: ReactNode; fx: ReactNode; marked: boolean; eta: number | undefined; close: () => void }) {
  return (
    <Tip as="div" content={tip}>
      <button className="po tl" data-feature={id} data-opt={id} disabled={marked} onClick={() => { if (!store.act('feature.build', { id, product })) close(); }}>
        {name}{fx}<span className="n t2 span4">{marked ? 'building, then on here' : 'building'}{eta !== undefined && Number.isFinite(eta) ? ` · ${F.days(eta)}` : ''}{!marked && ' · click to switch it on here when built'}</span>
      </button>
    </Tip>
  );
}

function ToolPop({ s, at, base, close }: { s: GameStateV2; at: PopAt; base: MarketBase; close: () => void }) {
  const fit = usePopFit(at);
  const d = s.player.deployments.find((x) => x.id === at.id);
  const chat = d?.channel === 'consumer';
  const adding = at.mode === 'toolAdd';
  // One batch of previews per open, against the shared market base.
  const opts = useMemo<ToolOption[]>(() => (adding ? toolAddOptions(s, at.id, base) : []), [base, at.id, adding]);
  const rm = useMemo(() => (!adding && at.slot ? toolRemovePreview(s, at.id, at.slot, base) : undefined), [base, at.id, at.slot, adding]);
  const { cells, rowTip, changeOf } = deltaViews(s, !!chat);
  if (!d) return null;
  const apply = (c: ProductChanges) => { if (!store.act('product.update', editParams(d.id, c))) close(); };
  const queue = s.player.build.queue;
  const etas = buildEtas(s).etas;
  const head = <div className="po hd3 tl"><span>tool</span><span>what it does</span><span /><span><Term id="profit">profit</Term></span><span>{chat ? <Term id="paidShare">paying users</Term> : <Term id="productWork">work-hours</Term>}</span><span><Term id="servingCompute">compute need</Term></span></div>;
  const fits = PRODUCT_TOOLS.filter((f) => toolOffered(f, d.channel) && !d.features.includes(f.id));
  const rows = fits.map((f) => {
    const name = <span className="mn">{(() => { const I = TOOL_ICON[f.id] ?? Blocks; return <I size={14} />; })()}{toolName(f)}</span>;
    const fx = <FeatureFxLine f={f} ch={d.channel} />;
    const tip = () => <FeatureTip s={s} d={d} f={f} />;
    const built = s.player.features.includes(f.id);
    const o = opts.find((x) => x.id === f.id);
    if (built && o) return (
      <Tip key={f.id} as="div" content={() => <FeatureTip s={s} d={d} f={f} change={changeOf(o.delta)} />}>
        <button className={`po tl ${o.delta.blocked ? 'off' : ''}`} data-feature={f.id} data-opt={f.id} disabled={!!o.delta.blocked} onClick={() => apply(o.delta.changes)}>
          {name}{fx}<span className="n t2">built</span>
          {o.delta.blocked ? <span className="n bad span3">{o.delta.blocked}</span> : cells(o.delta)}
        </button>
      </Tip>
    );
    const item = queue.find((it) => it.kind === 'feature' && it.ref === f.id);
    if (item) return <QueuedToolRow key={f.id} tip={tip} id={f.id} product={d.id} name={name} fx={fx} marked={!!item.onFor?.includes(d.id)} eta={etas.get(item.id)} close={close} />;
    const why = featureBuildBlock(s, f.id);
    const gate = f.node ? TREE_BY_ID[f.node]?.name ?? f.node : '';
    if (f.node && !nodeKnown(s, f.node)) return (
      <Tip key={f.id} as="div" content={tip}>
        <div className="po tl locked" data-feature={f.id}>
          {name}<span className="ft-fx"><FeatureKinds f={f} ch={d.channel} /></span>
          <button className="n span4 lnk" data-test={`feature-gate.${f.id}`} data-node={f.node} onClick={() => { store.setTab('research.sel', f.node ?? ''); store.goto('research', { tab: 'tree' }); }}><Lock size={11} /> needs {gate}</button>
        </div>
      </Tip>
    );
    return (
      <Tip key={f.id} as="div" content={tip}>
        <button className="po tl" data-feature={f.id} data-opt={f.id} disabled={!!why} onClick={() => { if (!store.act('feature.build', { id: f.id, product: d.id })) close(); }}>
          {name}{fx}
          <span className={`n span4 ${why ? 'bad' : 't2'}`}>{why ?? `build: ${F.money(f.cash)} · ${F.days(buildWaitNew(s, f.buildTW))}, then on here`}</span>
        </button>
      </Tip>
    );
  });
  return (
    <div ref={fit} className={`lu-pop ${at.side}`} data-test="lu-pop" data-mode={at.mode} style={{ left: at.x, top: at.y, width: popWidth(at.mode), ['--ay' as string]: `${at.arrowY}px` }}>
      <div className="phd">
        <span className="w">{adding ? <>Add a tool to {pname(d.channel)}</> : <>{PRODUCT_TOOL_BY_ID[at.slot as ProductToolId]?.name ?? at.slot} on {pname(d.channel)}</>}</span><span className="sp" />
        <span className="t3 xs">change over the coming year</span>
        <button className="x" aria-label="Close" data-test="lu-pop-close" onClick={close}><X size={14} /></button>
      </div>
      {adding ? <>
        {rows.length > 0 && head}
        {rows.length === 0 && <div className="t3 sm pempty">Every tool that fits this product is on.</div>}
        {rows}
      </> : <>
        <div className="po hd3"><span className="span3" /><span><Term id="profit">profit</Term></span><span>{chat ? <Term id="paidShare">paying users</Term> : <Term id="productWork">work-hours</Term>}</span><span><Term id="servingCompute">compute need</Term></span></div>
        {rm && (
          <Tip as="div" content={rowTip(`Remove ${PRODUCT_TOOL_BY_ID[at.slot as ProductToolId]?.name}`, rm)}>
            <button className="po rm" data-opt="remove" data-test="lu-pop-remove" disabled={!!rm.blocked} onClick={() => apply(rm.changes)}>
              <span className="mn span3"><Trash2 size={14} /> Remove {PRODUCT_TOOL_BY_ID[at.slot as ProductToolId]?.name} from {pname(d.channel)}</span>
              {rm.blocked ? <span className="n bad span3">{rm.blocked}</span> : cells(rm)}
            </button>
          </Tip>
        )}
      </>}
    </div>
  );
}
