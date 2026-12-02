// SAFETY › Risks: the harmful-acts table (Would try × Able to × Chances / yr × (1 − Stop rate) = Unstopped / yr), kept until the "by act"
// drawer (SafetyActs) replaces it. The header tiles it used to carry live in SafetyOverview. Reads believed, measured and fact
// readouts only (safetyReadouts.ts, lossRisk.ts, core/certainty.ts).
import { useMemo, type ReactNode } from 'react';
import { ArrowDown, Drama, Ghost, Shield } from 'lucide-react';
import {
  actReadouts, footholdView, riskTableOf, versionById,
} from '../../../engine/v2';
import type { ActReadout, GameStateV2 } from '../../../engine/v2';
import { store } from '../store';
import { chance, rate, useSafetyPick } from './safetyKit';
import { Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import * as F from '../fmt';
import { ICON } from '../icons';
import { C } from '../theme';

const TAB = (tab: string, anchor?: string) => ({ panel: 'safety', tab, ...(anchor ? { anchor } : {}) });


// ───────── Risks tab ─────────

const GROUPS: { id: string; label: string; icon: typeof Drama }[] = [
  { id: 'misbehaviour', label: 'Misbehaviour', icon: Drama },
  { id: 'lab', label: 'Against the lab', icon: Ghost },
];

function Bar({ v, max, color, range }: { v: number; max: number; color: string; range?: [number, number] }) {
  const p = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <span className="sfr-bt">
      <i style={{ width: p(v), background: color }} />
      {range && <span className="rg" style={{ left: p(range[0]), width: `calc(${p(range[1])} - ${p(range[0])})` }} />}
    </span>
  );
}

const UnknownChip = () => <span className="sfr-unk" data-test="unknown">Unknown</span>;

function ActRowView({ r, maxU, maxC }: { r: ActReadout; maxU: number; maxC: number }) {
  const wt = <Tip content={() => <TipCard title={<Term id="disposition">Would try</Term>} value={r.unknown ? 'Unknown' : chance(r.wouldTry)} rows={[
    { label: '90% range', value: `${chance(r.wouldTryRange[0])} – ${chance(r.wouldTryRange[1])}` },
    { label: 'Certainty', value: r.unknown ? 'Unknown (range wider than 30 points)' : r.certainty.word },
  ]} footer="Your estimate from its trait beliefs, not the truth.">How strongly the model tends to this act.</TipCard>}>
    <span className="sfr-cell" data-col="try"><Bar v={r.wouldTry} max={0.5} color="#c4a5f5" range={r.wouldTryRange} />{r.unknown ? <UnknownChip /> : <span className="v">{chance(r.wouldTry)}</span>}</span>
  </Tip>;
  const stop = <Tip content={() => <TipCard title={<Term id="actOversight">Stop rate</Term>} value={F.pct(r.stopRate)}>Share of attempts at this act your safeguards block or catch.</TipCard>}>
    <span className="sfr-cell" data-col="stop"><span className="v l">{r.stopRate > 0 ? F.pct(r.stopRate) : '—'}</span></span>
  </Tip>;
  if (r.per === 'exposure') {
    return (
      <div className="sfr-tr hero" data-act={r.id}>
        <span className="an"><ICON.risk size={14} /><Term id="misalign">{r.name}</Term></span>
        {wt}
        <span className="t3 sm">any capability</span>
        <span className="t3 sm">—</span>
        {stop}
        <span className="sfr-feeds"><span className="t2">feeds</span><Ref id="lossRisk" to={TAB('risks')}>Loss-of-control risk</Ref></span>
      </div>
    );
  }
  const c = r.chancesPerYear ?? 0;
  const top = r.unstopped >= 0.005 && r.per === 'year';
  return (
    <div className={`sfr-tr ${top ? 'top' : ''}`} data-act={r.id}>
      <span className="an">{r.name}</span>
      {wt}
      <Tip content={() => <TipCard title={<Term id="actCapability">Able to</Term>} value={F.pct(r.ableTo)} footer={r.ableToMeasured ? 'From its measured skill.' : 'Not measured yet: read from a measured relative until its evals finish.'}>Whether the model can carry the act out, from its measured skill against what the act needs.</TipCard>}>
        <span className="sfr-cell" data-col="able"><Bar v={r.ableTo} max={1} color="#8da2bd" /><span className={`v ${r.ableTo < 0.05 || !r.ableToMeasured ? 't3' : ''}`}>{r.ableTo < 0.01 ? '~0' : F.pct(r.ableTo)}{r.ableToMeasured ? '' : '?'}</span></span>
      </Tip>
      <Tip content={() => <TipCard title={<Term id="opportunity">Chances</Term>} value={`${c ? rate(c) : '0'} ${r.chancesUnit}`}>{r.per === 'item' ? 'Chances per work item it touches.' : 'Opportunities per year at this site: use and copies, task autonomy and access.'} Would try × Able to × Chances = attempts.</TipCard>}>
        <span className="sfr-cell" data-col="chances"><Bar v={c} max={maxC} color="#6f8fb5" /><span className={`v ${c ? '' : 't3'}`}>{c ? rate(c) : '0'}{r.per === 'item' && <span className="t3 per"> /item</span>}</span></span>
      </Tip>
      {stop}
      <Tip content={() => <TipCard title={<Term id="unstoppedHarm">Unstopped</Term>} value={`${rate(r.unstopped)} ${r.per === 'item' ? 'per item' : '/ yr'}`} rows={[
        { label: '90% range', value: `${rate(r.unstoppedRange[0])} – ${rate(r.unstoppedRange[1])}` },
        ...(r.severity ? [{ label: <Term id="severity">Expected severity</Term>, value: r.severity }] : []),
      ]}>Would try × Able to × Chances × (1 − Stop rate).</TipCard>}>
        <span className="sfr-cell" data-col="unstopped">{r.unstopped >= 0.0005 ? <><Bar v={r.unstopped} max={maxU} color={C.watch} range={r.per === 'year' ? r.unstoppedRange : undefined} /><span className="v">{rate(r.unstopped)}</span></> : <><span className="sfr-bt none" /><span className="v t3">~0</span></>}</span>
      </Tip>
    </div>
  );
}

export function RisksTab({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const rt = useMemo(() => riskTableOf(s, id), [s, store.version, id]);
  const rows = rt ? actReadouts(rt.table) : [];
  const fv = footholdView(s);
  const known = fv.suspected + fv.located;
  if (!rt) return <div className="card2 sfr"><div className="sfr-empty dim">{pick ? `${pick.name} runs nowhere yet: no AI staff work and no product.` : 'No model runs yet: Risks fill in once a model does AI staff work or serves a product.'}</div></div>;
  const yearRows = rows.filter((r) => r.per === 'year');
  const maxU = Math.max(0.001, ...yearRows.map((r) => r.unstoppedRange[1] > r.unstopped * 3 ? r.unstopped * 3 : r.unstoppedRange[1]), ...rows.map((r) => r.unstopped));
  const maxC = Math.max(1e-9, ...rows.map((r) => r.chancesPerYear ?? 0));
  // The composite row first, then per-item acts, then per-year acts by Unstopped (mockup order).
  const rank = (r: ActReadout) => (r.per === 'exposure' ? 0 : r.per === 'item' ? 1 : 2);
  const sort = (a: ActReadout, b: ActReadout) => rank(a) - rank(b) || b.unstopped - a.unstopped;
  const misuse = rows.filter((r) => r.group === 'misuse');
  const vName = pick?.name ?? versionById(s, id)?.name ?? '';
  const guards = rt.table.guards;
  return (
    <div className="card2 sfr" data-home="actTable">
      <div className="sfr-th">
        <span>Harmful act <span className="lc">· {vName} {rt.where === 'staff' ? 'doing AI staff work' : `in ${rt.product}`}</span></span>
        <span><Term id="disposition">Would try</Term> <span className="op">×</span></span>
        <span><Term id="actCapability">Able to</Term> <span className="op">×</span></span>
        <span><Term id="opportunity">Chances</Term> / yr <span className="op">×</span></span>
        <span><Term id="actOversight">Stop rate</Term> <span className="op">→</span></span>
        <span><Term id="unstoppedHarm">Unstopped</Term> / yr <ArrowDown size={12} /></span>
      </div>
      {GROUPS.map((g) => {
        const gr = rows.filter((r) => r.group === g.id).sort(sort);
        if (!gr.length) return null;
        return (
          <div key={g.id} data-group={g.id}>
            <div className="sfr-grp"><g.icon size={14} /> {g.label}</div>
            {gr.map((r) => <ActRowView key={r.id} r={r} maxU={maxU} maxC={maxC} />)}
          </div>
        );
      })}
      <div data-group="misuse">
        {rt.where === 'staff' || !misuse.length
          ? <div className="sfr-grp"><ICON.misuse size={14} /> Misuse by people <span className="lc">· no outside users on AI staff work. Helps with bio / cyber: see the product deployments</span><Ref id="products" to={{ panel: 'products' }}>Products</Ref></div>
          : <><div className="sfr-grp"><ICON.misuse size={14} /> Misuse by people</div>{misuse.sort(sort).map((r) => <ActRowView key={r.id} r={r} maxU={maxU} maxC={maxC} />)}</>}
      </div>
      {known > 0 && <div className="sfr-fh" data-test="sfr-footholds"><ICON.foothold size={14} /><span><Term id="foothold">Footholds</Term>: {fv.suspected} suspected · {fv.located} located</span><span className="sp" /><Ref id="foothold" to={TAB('restrain', 'footholds')}>Footholds</Ref></div>}
      <div className="sfr-foot" data-test="sfr-guards">
        <Shield size={14} />
        <span>Safeguards here: {guards.length ? guards.map((gl, i): ReactNode => (
          <Tip key={gl.kind} content={() => <TipCard title={gl.label} rows={[{ label: <Term id="controlTax">Slowdown</Term>, value: F.pct(gl.slowdown) }, ...(gl.people ? [{ label: 'Safety research engineers', value: F.count(gl.people) }] : [])]}>A safeguard on this deployment; change it on Safeguards.</TipCard>}>
            <span>{i > 0 && ' · '}<b className="w">{gl.label.split(':')[0]}</b>{gl.kind === 'review' ? ` (${F.count(gl.people)} people)` : gl.label.includes(':') ? `: ${gl.label.split(':').slice(1).join(':').trim()}` : ''}{gl.slowdown > 0 ? `, slowdown ${F.pct(gl.slowdown)}` : ''}</span>
          </Tip>
        )) : <span className="t3">none</span>}</span>
        <span className="sp" />
        <Ref id="safeguardsTab" to={TAB('restrain')}>Safeguards</Ref>
      </div>
    </div>
  );
}
