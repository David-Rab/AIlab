// LAB › AI staff & needs, the needs lists (UB-B; mockup design/ux/mockups/rd/lab-aistaff.png). HOME of the needs in
// priority order for engineers, capability research engineers and safety research engineers: what each need gets
// (people and AI staff together), short in amber, spare last; "Change order" opens the editor (drag or ▲▼, a cap per
// need). The LAB board's rows link here. Scientists have no needs list: Research places them by the priority list.
import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { engAllocView, reAllocView, safReAllocView, safetySpend, upkeepShares } from '../../../engine/v2';
import type { AllocView, EngNeed, GameStateV2, NeedView, ReNeed, ReNeedTotal, SafReNeed } from '../../../engine/v2';
import { store } from '../store';
import { Term, Tip, TipCard } from '../ui';
import { ICON } from '../icons';
import * as F from '../fmt';
import { BuildLoad } from './BuildLoad';
import './work.css';

// Total over the engine's need keys: a new need is a type error here, not a crash.
type NeedKey = ReNeed | SafReNeed | EngNeed;
const NEED_TERM: Record<NeedKey, string> = {
  ops: 'runOps', exp: 'reNeeds', runs: 'engNeeds', upkeep: 'productUpkeep', builds: 'buildQueue',
  review: 'safeguards', spotCheck: 'spotCheck', holdLooks: 'investigation', looks: 'investigation', validation: 'validation', evals: 'evals', removal: 'footholdRemove', safExp: 'safReNeeds',
};
const NEED_SHORT: Record<NeedKey, string> = {
  ops: 'Run operations', exp: 'Research experiments', runs: 'Run setups', upkeep: 'Upkeep', builds: 'Build queue',
  review: 'Human review', spotCheck: 'Spot-checks', holdLooks: 'Looks a hold waits on', looks: 'Other deep looks', validation: 'Validations', evals: 'Safety evals', removal: 'Foothold removal', safExp: 'Research experiments',
};
const NEED_NONE: Partial<Record<NeedKey, string>> = { ops: 'no run', runs: 'none', builds: 'empty', holdLooks: 'none open', looks: 'none open' };
const SHARES = [0.25, 0.5, 0.75, 0.9];
const COUNTS = [1, 2, 4, 8, 16];
const t1 = (x: number) => (x > 0 && x < 0.05 ? '< 0.1' : x >= 10 ? F.count(x) : x.toFixed(1).replace(/\.0$/, ''));

function CapSelect({ n, act, cap }: { n: NeedView<NeedKey>; act: string; cap: number }) {
  const cur = n.share !== undefined ? `share:${n.share}` : n.max !== undefined ? `max:${n.max}` : '';
  const opts: [string, string][] = [['', 'no cap'], ...SHARES.map((x) => [`share:${x}`, `≤ ${F.pct(x)}`] as [string, string]), ...COUNTS.map((x) => [`max:${x}`, `≤ ${x}`] as [string, string])];
  if (cur && !opts.some((o) => o[0] === cur)) opts.push([cur, n.share !== undefined ? `≤ ${F.pct(n.share)}` : `≤ ${n.max}`]);
  return (
    <Tip content={() => <TipCard title={<Term id="allocCap">Cap</Term>} value={cur ? opts.find((o) => o[0] === cur)?.[1] : 'none'} rows={[{ label: 'Capacity', value: t1(cap) }]}>A team count or a share of the capacity; what it leaves flows to the needs below.</TipCard>}>
      <select className="chip-select wk-cap" data-test={`cap.${n.k}`} value={cur} onChange={(e) => {
        const [kind, val] = e.target.value.split(':');
        store.act(act, { need: n.k, share: kind === 'share' ? Number(val) : -1, max: kind === 'max' ? Number(val) : -1 });
      }}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Tip>
  );
}

/** One needs list. Read-only by default (rank · need · gets bar · what it gets); Change order turns on the editor. */
function NeedList({ a, act, fmt, editing }: { a: AllocView<NeedKey>; act: string; fmt: (x: number) => string; editing: boolean }) {
  const setOrder = (o: string[]) => store.act(act, { order: o.join(',') });
  const move = (k: NeedKey, d: number) => {
    const o: string[] = [...a.order];
    const i = o.indexOf(k);
    const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    setOrder(o);
  };
  const scale = Math.max(1e-9, a.cap);
  const spare = a.idle;
  return (
    <div className={`la-needs ${editing ? 'editing' : ''}`} data-test={`needs.${act}`}>
      {a.needs.map((n, i) => {
        const dem = Number.isFinite(n.demand) ? n.demand : null;
        const none = (dem ?? n.got) <= 1e-9 && n.got <= 1e-9;
        const short = n.short > 0.05 && dem !== null;
        const st = none ? (NEED_NONE[n.k] ?? 'none') : short ? `${t1(n.got)} of ${t1(dem!)}` : fmt(n.got);
        const fill = dem !== null && dem > 0 ? Math.min(1, n.got / dem) : n.got / scale;
        return (
          <div key={n.k} className={`la-need ${short ? 'short' : ''} ${none ? 'nil' : ''}`} data-need={n.k} draggable={editing}
            onDragStart={(e) => e.dataTransfer.setData('text/plain', n.k)} onDragOver={(e) => editing && e.preventDefault()}
            onDrop={(e) => { if (!editing) return; e.preventDefault(); const from = e.dataTransfer.getData('text/plain'); if (!from || from === n.k) return; const o: string[] = a.order.filter((x) => x !== from); o.splice(o.indexOf(n.k), 0, from); setOrder(o); }}>
            {editing ? <span className="rp-grip"><GripVertical size={12} /></span> : null}
            <span className="rk num">{i + 1}</span>
            <span className="nm">{short && <ICON.alert size={12} />} <Term id={NEED_TERM[n.k]}>{NEED_SHORT[n.k]}</Term></span>
            <Tip content={() => <TipCard title={NEED_SHORT[n.k]} rows={[
              { label: 'Gets', value: fmt(n.got) },
              { label: n.extra ? 'Base need' : 'Needs', value: dem === null ? 'whatever is left' : fmt(dem) },
              ...(n.extra ? [{ label: 'Spare engineers added', value: `+${fmt(n.extra)}`, tone: 'pos' as const }] : []),
              ...(short ? [{ label: 'Short', value: fmt(n.short), tone: 'neg' as const }] : []),
              ...(n.k === 'ops' && short ? [{ label: 'Runs train at', value: F.pct(Math.min(1, n.got / Math.max(1e-9, dem ?? 1))), tone: 'neg' as const }] : []),
            ]}>{none ? 'Nothing to do here today.' : n.capped ? 'Held by its cap: the rest flows down.' : short ? 'The needs above it took the capacity.' : n.extra ? 'Fully served. The engineers left after every need speed up the running programmes, shared evenly.' : 'Fully served.'}{n.k === 'ops' && short ? ' Running runs slow to the share served.' : ''}</TipCard>}>
              <span className="gb"><i style={{ width: `${Math.min(100, fill * 100)}%` }} /></span>
            </Tip>
            <span className="st num">{st}</span>
            {editing && <><CapSelect n={n} act={act} cap={a.cap} /><span className="rp-mv">
              <button className="btn btn-sm btn-ghost" disabled={i === 0} data-test={`need-up.${n.k}`} onClick={() => move(n.k, -1)} aria-label="Up"><ChevronUp size={11} /></button>
              <button className="btn btn-sm btn-ghost" disabled={i === a.needs.length - 1} data-test={`need-down.${n.k}`} onClick={() => move(n.k, 1)} aria-label="Down"><ChevronDown size={11} /></button>
            </span></>}
          </div>
        );
      })}
      {spare > 1e-6 && (
        <Tip content={() => <TipCard title={<Term id="overflow">{a.idleWhy ? 'Idle' : 'Spare'}</Term>} value={fmt(spare)}>{a.idleWhy ?? 'Capacity no need takes.'}</TipCard>}>
          <div className="la-need spare" data-test={`idle.${act}`}>
            {editing ? <span /> : null}<span className="rk" /><span className="nm"><Term id="overflow">{a.idleWhy ? 'Idle' : 'Spare'}</Term></span>
            <span className="gb"><i style={{ width: `${Math.min(100, (spare / scale) * 100)}%` }} /></span><span className="st num">{fmt(spare)}</span>
          </div>
        </Tip>
      )}
    </div>
  );
}

function NeedsCard({ id, title, sub, chip, a, act, fmt, foot }: { id: string; title: ReactNode; sub: ReactNode; chip?: { text: string; tone: 'short' | 'spare'; tip: string; title?: string }; a: AllocView<NeedKey>; act: string; fmt: (x: number) => string; foot?: ReactNode }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="la-ncard" id={`ctl-${id}`} data-home={id}>
      <div className="la-nh">
        <b className="row-i">{title}</b><span className="sp" />
        {chip && <Tip content={() => <TipCard title={chip.tone === 'short' ? 'Short' : <Term id="overflow">{chip.title ?? 'Spare'}</Term>} value={chip.text}>{chip.tip}</TipCard>}><span className={`la-nchip ${chip.tone}`} data-test={`${id}.chip`}>{chip.tone === 'short' && <ICON.alert size={12} />} {chip.text}</span></Tip>}
      </div>
      <div className="la-nsub small">{sub}</div>
      <NeedList a={a} act={act} fmt={fmt} editing={editing} />
      <div className="la-nfoot small dim">
        <span>{foot}</span><span className="sp" />
        <button className={`btn btn-sm ${editing ? 'on' : ''}`} data-test={`order.${act}`} onClick={() => setEditing(!editing)}><ICON.split size={12} /> {editing ? 'Done' : 'Change order'}</button>
      </div>
    </div>
  );
}

/** L7: the research experiments' total need as one figure: N programmes × their base need ÷ the AI multiplier = the people it
 *  takes (LABOUR-ROUND §3). Its tooltip is the home of the breakdown and says where the spare engineers go. */
function TotalNeed({ v, unit, base }: { v: Pick<ReNeedTotal, 'programmes' | 'needEff' | 'm' | 'needPeople' | 'surplus'> & { cap: number }; unit: string; base?: boolean }) {
  const help = v.m >= 1.05;
  const perProg = v.programmes > 0 ? v.needEff / v.programmes : 0;
  const tip = () => <TipCard title="Research experiments need" value={v.programmes > 0 ? `${t1(v.needPeople)} ${unit}` : 'none'} rows={[
    { label: 'Programmes in experiments', value: String(v.programmes) },
    { label: base ? 'Base need each' : 'Base need each (average)', value: `${t1(perProg)} team-equivalents of work` },
    { label: 'Work to do', value: `${t1(v.needEff)} team-equivalents` },
    { label: <Term id="workDone">AI help</Term>, value: `× ${v.m.toFixed(1)}`, tone: help ? 'pos' as const : 'neutral' as const },
    { label: 'People it takes', value: `${t1(v.needPeople)} ${unit}` },
    { label: 'People you have', value: `${t1(v.cap)} ${unit}` },
    ...(v.surplus > 0.05 ? [{ label: 'Spare, speeding the programmes up', value: `+${t1(v.surplus)} ${unit}`, tone: 'pos' as const }] : []),
  ]}>{'Each programme in experiments needs its base work done, partly by AI staff. People beyond that speed up the running programmes, shared evenly; they idle only when none is in experiments.'}</TipCard>;
  return (
    <Tip content={tip}>
      <span data-test="needs.total">{v.programmes > 0
        ? <>{v.programmes} programme{v.programmes > 1 ? 's' : ''} × {t1(perProg)}{help ? <> ÷ {v.m.toFixed(1)} AI help</> : null} = <b className="num">{t1(v.needPeople)}</b> {unit} needed</>
        : 'no programme in experiments'}</span>
    </Tip>
  );
}

/** The three needs lists side by side. */
export function NeedsBoard({ s }: { s: GameStateV2 }) {
  const eng = engAllocView(s);
  const re = reAllocView(s);
  const saf = safReAllocView(s);
  const up = upkeepShares(s);
  const sp = safetySpend(s);
  const engPct = (x: number) => { const f = x / Math.max(1e-9, eng.cap); return F.pct(f, f > 0 && f < 0.01 ? 1 : 0); };
  const engSpare = eng.cap > 0 ? eng.idle / eng.cap : 0;
  const engShort = eng.needs.filter((n) => n.short > 0.05 && Number.isFinite(n.demand));
  const reShort = re.needs.filter((n) => n.short > 0.05 && Number.isFinite(n.demand)).reduce((a, n) => a + n.short, 0);
  const safShort = saf.needs.filter((n) => n.short > 0.05 && Number.isFinite(n.demand)).reduce((a, n) => a + n.short, 0);
  const upParts = ([['products', up.products], ['watchers', up.watchers], ['tools', up.tools], ['environments', up.environments]] as const).filter(([, x]) => x > 1e-4);
  return (
    <section className="la-needs-w">
      <div className="la-sec"><span className="cap2"><ICON.split size={12} /> Needs, in priority order</span><span className="small dim">gets / needs · staff go to the top first · people and AI staff together</span></div>
      <div className="la-ncards">
        <NeedsCard id="needs.eng" act="build.engAlloc" a={eng} fmt={engPct}
          title={<><ICON.roleEng size={15} /><Term id="engNeeds">Engineers</Term></>}
          sub={<BuildLoad s={s} compact inUse={1 - engSpare} />}
          chip={engShort.length ? { text: `short on ${NEED_SHORT[engShort[0].k].toLowerCase()}`, tone: 'short', tip: `${engShort.map((n) => NEED_SHORT[n.k]).join(', ')} get less than they need.` } : engSpare > 0.02 ? { text: `${F.pct(engSpare)} spare`, tone: 'spare', tip: 'Build capacity no need takes this week.' } : undefined}
          foot={upParts.length ? <Tip content={() => <TipCard title={<Term id="productUpkeep">Upkeep</Term>} rows={upParts.map(([k, x]) => ({ label: k, value: F.pct(x, 1) }))}>Share of the engineers' build capacity that keeps what you built running.</TipCard>}><span>Upkeep: {upParts.map(([k, x]) => `${k} ${F.pct(x, x < 0.01 ? 1 : 0)}`).join(' · ')}</span></Tip> : 'No upkeep'} />
        <NeedsCard id="needs.re.cap" act="research.reAlloc" a={re} fmt={(x) => `${t1(x)} teams`}
          title={<><ICON.roleRE size={15} /><Term id="reNeeds">Research engineers</Term> <span className="dim small lc">capability</span></>}
          sub={<><span>{t1(re.cap)} teams · </span><TotalNeed v={re} unit="teams" base /></>}
          chip={reShort > 0.05 ? { text: `short ${t1(reShort)} teams`, tone: 'short', tip: 'Some needs get less than they ask.' } : re.idle >= 0.05 ? { text: `${t1(re.idle)} teams idle`, tone: 'spare', title: 'Idle', tip: `${re.idleWhy} Put a project into testing to use them.` } : undefined} />
        <NeedsCard id="needs.re.saf" act="research.safReAlloc" a={saf} fmt={(x) => `${t1(x)} people`}
          title={<><ICON.roleRE size={15} /><Term id="safReNeeds">Research engineers</Term> <span className="dim small lc">safety</span></>}
          sub={<><Tip content={() => <TipCard title="Safety needs spend" value={F.money(sp.total, { perYear: true })} rows={[{ label: 'People', value: F.money(sp.staffCost, { perYear: true }) }, { label: 'Compute', value: F.money(sp.computeCost, { perYear: true }) }]} footer="Not in this total: safety scientists' pay, spare staff and product safeguards.">The people and compute the safety needs got: payroll share plus compute at the rental rate.</TipCard>}><span>{t1(saf.cap)} people · needs spend {F.money(sp.total)}/yr</span></Tip><br /><TotalNeed v={saf} unit="people" /></>}
          chip={safShort > 0.05 ? { text: `short ${t1(safShort)} people`, tone: 'short', tip: 'Safety needs get fewer people than they ask: hire safety research engineers or lower the needs above.' } : saf.idle >= 0.5 ? { text: `${t1(saf.idle)} people idle`, tone: 'spare', title: 'Idle', tip: saf.idleWhy } : undefined}
          foot={safShort > 0.05 ? 'Short: safety programmes slow down' : undefined} />
      </div>
    </section>
  );
}
