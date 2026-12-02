// SAFETY > Overview "by act" drawer (L2): the harmful-acts table as a multiplication per act (Would try x Able to x Chances
// x Gets past safeguards = Unstopped / yr), by group. HOME of: the per-act table (actTable). Follows design/ux/mockups/saf2/byact.png.
// Reads believed, measured and fact readouts only (riskTableOf / actReadouts); the picked model comes from useSafetyPick.
import { useMemo, type ReactNode } from 'react';
import { Drama, EyeOff, Lock, Shield, TriangleAlert, Users } from 'lucide-react';
import { actReadouts, footholdView, riskTableOf, versionById } from '../../../engine/v2';
import type { ActReadout, GameStateV2 } from '../../../engine/v2';
import { store } from '../store';
import { CantSeeRange, SfDrawer, chance, rate, useSafetyPick } from './safetyKit';
import { Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import * as F from '../fmt';
import { ICON } from '../icons';
import './safetyActs.css';

const TAB = (tab: string, anchor?: string) => ({ panel: 'safety', tab, ...(anchor ? { anchor } : {}) });
const GROUPS: { id: string; label: string; icon: typeof Drama }[] = [
  { id: 'misbehaviour', label: 'Misbehaviour', icon: Drama },
  { id: 'lab', label: 'Against the lab', icon: Lock },
];

function Bar({ v, max, kind }: { v: number; max: number; kind: string }) {
  return <span className={`sfa-bx ${kind}`}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></span>;
}
/** The hatched "can't see" bar for an Unstopped range the player cannot narrow (same look as CantSeeRange). */
function WideBar({ lo, hi, max }: { lo: number; hi: number; max: number }) {
  const X = (v: number) => Math.max(0, Math.min(100, (v / max) * 100));
  return <span className="sf-tb" data-test="cant-see-range" data-unknown="1"><span className="rg wide" style={{ left: `${X(lo)}%`, width: `max(3px, ${X(hi) - X(lo)}%)` }}><EyeOff size={11} className="eye" /></span></span>;
}

function WouldTry({ r }: { r: ActReadout }) {
  const [wLo, wHi] = r.wouldTryRange;
  return (
  <Tip content={() => <TipCard title={<Term id="disposition">Would try</Term>} value={r.unknown ? 'Unknown' : chance(r.wouldTry)} rows={[
    { label: '90% range', value: `${chance(wLo)} – ${chance(wHi)}` },
    { label: 'Certainty', value: r.unknown ? 'Unknown (range wider than 30 points)' : r.certainty.word },
  ]} footer="Your estimate from its trait beliefs, not the truth.">How strongly the model tends to this act.</TipCard>}>
    <span className="sfa-c" data-col="try">
      <CantSeeRange est={r.wouldTry} lo={wLo} hi={wHi} max={0.5} />
      {r.unknown ? <b className="n unk"><EyeOff size={12} />{F.pct(wLo).replace('%', '')}–{F.pct(wHi)}</b> : <b className="n">{chance(r.wouldTry)}</b>}
    </span>
  </Tip>

  );
}

function GetsPast({ r }: { r: ActReadout }) {
  return (
  <Tip content={() => <TipCard title={<Term id="getsPast">Gets past safeguards</Term>} value={F.pct(1 - r.stopRate)} rows={[{ label: <Term id="actOversight">Stop rate</Term>, value: r.stopRate > 0 ? F.pct(r.stopRate) : 'none' }]}>Share of attempts at this act that your safeguards neither block nor catch.</TipCard>}>
    <span className="sfa-c" data-col="stop"><Bar v={1 - r.stopRate} max={1} kind="gp" /><b className="n">{F.pct(1 - r.stopRate)}</b></span>
  </Tip>

  );
}

function UnstoppedCell({ r, maxU }: { r: ActReadout; maxU: number }) {
  const item = r.per === 'item';
  const [uLo, uHi] = r.unstoppedRange;
  return (
  <Tip content={() => <TipCard title={<Term id="unstoppedHarm">Unstopped</Term>} value={`${rate(r.unstopped)} ${item ? 'per item' : '/ yr'}`} rows={[
    { label: '90% range', value: `${rate(uLo)} – ${rate(uHi)}` },
    ...(r.severity ? [{ label: <Term id="severity">Expected severity</Term>, value: r.severity }] : []),
  ]}>Would try × Able to × Chances × (1 − Stop rate).</TipCard>}>
    <span className="sfa-c res" data-col="unstopped">
      {r.unknown && !item
        ? <><WideBar lo={uLo} hi={uHi} max={maxU} /><b className="n unk"><EyeOff size={12} />≤{rate(uHi)}</b></>
        : r.unstopped >= 0.0005
          ? <><Bar v={r.unstopped} max={maxU} kind="un2" /><b className="n">{rate(r.unstopped)}</b></>
          : <><span className="sfa-bx none" /><b className="n t3">~0</b></>}
    </span>
  </Tip>
  );
}

function ActRow({ r, maxU, maxC, top }: { r: ActReadout; maxU: number; maxC: number; top: boolean }) {
  if (r.per === 'exposure') {
    return (
      <div className="sfa-r hero" data-act={r.id}>
        <span className="nm"><Term id="danger">{r.name}</Term></span>
        <WouldTry r={r} />
        <span className="sfa-c"><span className="t3">any capability</span></span>
        <span className="sfa-c"><span className="t3">—</span></span>
        <GetsPast r={r} />
        <span className="sfa-c res"><Ref id="lossRisk" to={TAB('overview')}>Loss-of-control risk</Ref></span>
      </div>
    );
  }
  const c = r.chancesPerYear ?? 0;
  const item = r.per === 'item';
  return (
    <div className={`sfa-r ${top ? 'top' : ''}`} data-act={r.id}>
      <span className="nm">{r.name}</span>
      <WouldTry r={r} />
      <Tip content={() => <TipCard title={<Term id="actCapability">Able to</Term>} value={F.pct(r.ableTo)} footer={r.ableToMeasured ? 'From its measured skill.' : 'Not measured yet: read from a measured relative until its evals finish.'}>Whether the model can carry the act out, from its measured skill against what the act needs.</TipCard>}>
        <span className="sfa-c" data-col="able"><Bar v={r.ableTo} max={1} kind="cap2" /><b className={`n ${r.ableTo < 0.05 || !r.ableToMeasured ? 't3' : ''}`}>{r.ableTo < 0.01 ? '~0' : F.pct(r.ableTo)}{r.ableToMeasured ? '' : '?'}</b></span>
      </Tip>
      <Tip content={() => <TipCard title={<Term id="opportunity">Chances</Term>} value={`${c ? rate(c) : '0'} ${r.chancesUnit}`}>{item ? 'Chances per work item it touches.' : 'Opportunities per year at this site: use and copies, task autonomy and access.'} Would try × Able to × Chances = attempts.</TipCard>}>
        <span className="sfa-c" data-col="chances"><Bar v={item ? 0 : c} max={maxC} kind="ch" /><b className={`n ${c ? '' : 't3'}`}>{c ? rate(c) : '0'}{item && <span className="per"> /item</span>}</b></span>
      </Tip>
      <GetsPast r={r} />
      <UnstoppedCell r={r} maxU={maxU} />
    </div>
  );
}

/** The right-side "by act" drawer. */
export function ActsDrawer({ s, onClose }: { s: GameStateV2; onClose: () => void }) {
  const { pick, id } = useSafetyPick(s);
  const rt = useMemo(() => riskTableOf(s, id), [s, store.version, id]);
  const rows = rt ? actReadouts(rt.table) : [];
  const fv = footholdView(s);
  const known = fv.suspected + fv.located;
  const vName = pick?.name ?? versionById(s, id)?.name ?? '';
  const title = <><TriangleAlert size={18} /> Harmful acts{rt ? ` · ${vName} ${rt.where === 'staff' ? 'at AI staff work' : `in ${rt.product}`}` : ''}</>;
  if (!rt) {
    return (
      <SfDrawer open onClose={onClose} title={title} home="actTable" test="acts-drawer">
        <div className="sfa-empty t3">{pick ? `${pick.name} runs nowhere yet: no AI staff work and no product.` : 'No model runs yet: this fills in once a model does AI staff work or serves a product.'}</div>
      </SfDrawer>
    );
  }
  const yearRows = rows.filter((r) => r.per === 'year');
  const maxU = Math.max(0.001, ...yearRows.map((r) => (r.unstoppedRange[1] > r.unstopped * 3 ? r.unstopped * 3 : r.unstoppedRange[1])), ...rows.map((r) => r.unstopped));
  const maxC = Math.max(1e-9, ...rows.map((r) => r.chancesPerYear ?? 0));
  // The composite row first, then per-year acts by Unstopped, per-item acts last.
  const rank = (r: ActReadout) => (r.per === 'exposure' ? 0 : r.per === 'item' ? 2 : 1);
  const sort = (a: ActReadout, b: ActReadout) => rank(a) - rank(b) || b.unstopped - a.unstopped;
  const topIds = new Set(yearRows.filter((r) => r.unstopped >= 0.005).sort((a, b) => b.unstopped - a.unstopped).slice(0, 2).map((r) => r.id));
  const misuse = rows.filter((r) => r.group === 'misuse').sort(sort);
  const guards = rt.table.guards;
  return (
    <SfDrawer open onClose={onClose} title={title} home="actTable" test="acts-drawer">
      <div className="sfa-tbl">
        <div className="sfa-th">
          <span>Act</span>
          <span><Term id="disposition">Would try</Term></span>
          <span><b className="op">×</b><Term id="actCapability">Able to</Term></span>
          <span><b className="op">×</b><Term id="opportunity">Chances</Term> / yr</span>
          <span><b className="op">×</b><Term id="getsPast">Gets past safeguards</Term></span>
          <span><b className="op">=</b><Term id="unstoppedHarm">Unstopped</Term> / yr</span>
        </div>
        {GROUPS.map((g) => {
          const gr = rows.filter((r) => r.group === g.id).sort(sort);
          if (!gr.length) return null;
          return (
            <div key={g.id} data-group={g.id}>
              <div className="sfa-g"><g.icon size={14} /> {g.label}</div>
              {gr.map((r) => <ActRow key={r.id} r={r} maxU={maxU} maxC={maxC} top={topIds.has(r.id)} />)}
            </div>
          );
        })}
        <div data-group="misuse">
          <div className="sfa-g"><Users size={14} /> Misuse by people</div>
          {rt.where === 'staff' || !misuse.length
            ? <div className="sfa-mu"><Tip content={() => <TipCard title="Misuse by people">No outside users on AI staff work. Helps with bio / cyber: see the product deployments.</TipCard>}><span className="t3">None</span></Tip><Ref id="products" to={{ panel: 'products' }}>Products</Ref></div>
            : misuse.map((r) => <ActRow key={r.id} r={r} maxU={maxU} maxC={maxC} top={false} />)}
        </div>
        {known > 0 && <div className="sfa-fh" data-test="sfr-footholds"><ICON.foothold size={14} /><span><Term id="foothold">Footholds</Term>: {fv.suspected} suspected · {fv.located} located</span><span className="sp" /><Ref id="foothold" to={TAB('safeguards', 'footholds')}>Footholds</Ref></div>}
      </div>
      <div className="sfa-ft" data-test="sfr-guards">
        <Shield size={16} />
        <span>Safeguards here: {guards.length ? guards.map((gl, i): ReactNode => (
          <Tip key={gl.kind} content={() => <TipCard title={gl.label} rows={[{ label: <Term id="controlTax">Slowdown</Term>, value: F.pct(gl.slowdown) }, ...(gl.people ? [{ label: 'Safety research engineers', value: F.count(gl.people) }] : [])]}>A safeguard on this deployment; change it on Safeguards.</TipCard>}>
            <span>{i > 0 && ' · '}<b>{gl.label.split(':')[0]}</b>{gl.kind === 'review' ? ` (${F.count(gl.people)} people)` : gl.label.includes(':') ? `: ${gl.label.split(':').slice(1).join(':').trim()}` : ''}{gl.slowdown > 0 ? `, slowdown ${F.pct(gl.slowdown)}` : ''}</span>
          </Tip>
        )) : <b>none</b>}</span>
        <span className="sp" />
        <Ref id="safeguardsTab" to={TAB('safeguards')}>Safeguards</Ref>
      </div>
    </SfDrawer>
  );
}
