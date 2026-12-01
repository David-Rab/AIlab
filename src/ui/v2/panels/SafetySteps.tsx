// SAFETY › Restrain, "Stop rate, step by step" (L12; kept from UB-C): what happens to every 100 attempts at one act by the picked
// model doing AI staff work: blocked by the control protocol, flagged by the monitor, caught in human review, deferred, or
// through. The levers that used to sit under it are the level picker above. Stop rates are the believed act table's.
import { useMemo, useState } from 'react';
import { Filter } from 'lucide-react';
import { staffGuards, stopSteps, stopStoryAct } from '../../../engine/v2';
import type { GameStateV2 } from '../../../engine/v2';
import { Term, Tip, TipCard } from '../ui';
import { store } from '../store';
import { Ref } from '../kit';
import * as F from '../fmt';
import { useSafetyPick } from './SafetyRisks';

const STEP_COL = { blocked: '#1a7e73', monitor: '#22a394', human: '#7fe0cf', deferred: '#4f9e95', through: '#e9b44c' } as const;
const RISKS = { panel: 'safety', tab: 'risks' } as const;

export function StepsCard({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const sg = useMemo(() => staffGuards(s, id), [s, store.version, id]);
  const name = pick?.name ?? '';
  const t = sg.table;
  const def = useMemo(() => (t ? stopStoryAct(t) : undefined), [t]);
  const [pickAct, setAct] = useState<string | undefined>(undefined);
  const act = pickAct && t?.rows.some((r) => String(r.id) === pickAct) ? pickAct : def;
  const st = useMemo(() => (t && act ? stopSteps(s, t, act) : undefined), [s, t, act]);
  if (!t || !st) return <div className="card2 rst-steps" data-home="stopSteps"><div className="rst-hd"><span className="rst-ttl"><Filter size={16} /> <span><Term id="actOversight">Stop rate</Term>, step by step</span></span></div><div className="rst-none">{name || 'This model'} does no AI staff work.</div></div>;
  const parts = [
    { k: 'blocked', n: st.blocked, label: 'blocked by control protocol', term: 'controlLayer', why: 'Containment under the control protocol blocks the action before it runs.' },
    { k: 'monitor', n: st.monitor, label: 'flagged by monitor, stopped', term: 'agentMonitor', why: 'A monitor reads the action and its reasoning, flags it, and it is stopped.' },
    { k: 'human', n: st.human, label: 'caught in human review', term: 'humanReview', why: 'Engineers reviewing the human share of the work catch it.' },
    { k: 'deferred', n: st.deferred, label: 'deferred to trusted model', term: 'controlLayer', why: 'The control protocol hands the suspicious action to the trusted model to redo.' },
    { k: 'through', n: st.through, label: 'get through', term: 'unstoppedHarm', why: 'Nothing stops it: these are the unstopped acts.' },
  ] as const;
  const acts = t.rows.filter((r) => r.per !== 'exposure' && r.attempts > 0 && r.stopRate > 0);
  const sightTxt = F.pct(st.instrumentSight);
  const watchedTxt = F.pct(st.watched, st.watched < 0.1 ? 1 : 0);
  const binds = !st.monitored
    ? <>no monitor watches {name}&apos;s AI staff work, so nothing flags what the control protocol lets through</>
    : <>the monitor reads with your reasoning and internals instruments, which see about <b className="w">{sightTxt}</b> of it; it also watches only <b className="w">{watchedTxt}</b> of actions</>;
  return (
    <div className="card2 rst-steps" data-home="stopSteps">
      <div className="rst-hd">
        <span className="rst-ttl"><Filter size={16} /> <span><Term id="actOversight">Stop rate</Term>, step by step</span></span>
        <span className="rst-q">every 100 attempts at{' '}
          <select className="rst-sel" data-test="steps-act" value={act} onChange={(e) => setAct(e.target.value)}>{acts.map((r) => <option key={String(r.id)} value={String(r.id)}>{r.name}</option>)}</select>
          {' '}by {name} doing AI staff work</span>
        <span className="sp" /><Ref id="actRow" to={RISKS}>act row</Ref>
      </div>
      <div className="rst-bar" data-test="steps-bar">
        {parts.map((p) => p.n > 0.0005 && (
          <Tip key={p.k} as="span" className="rst-seg" style={{ width: `${p.n * 100}%`, background: STEP_COL[p.k] }} content={() => <TipCard title={<Term id={p.term}>{p.label}</Term>} value={`${Math.round(p.n * 100)} of 100`}>{p.why}</TipCard>}><span /></Tip>
        ))}
      </div>
      <div className="rst-legend">
        {parts.map((p) => <Tip key={p.k} content={() => <TipCard title={<Term id={p.term}>{p.label}</Term>} value={`${F.num(p.n * 100, 1)} of 100`}>{p.why}</TipCard>}><span data-step={p.k}><i style={{ background: STEP_COL[p.k] }} /><b>{Math.round(p.n * 100)}</b> {p.label}</span></Tip>)}
      </div>
      <div className="rst-binds">
        <Tip content={() => <TipCard title={<Term id="actOversight">Stop rate</Term>} value={F.pct(st.stopRate)} footer="The same number as this act's row in Risks.">1 − (1 − blocked)(1 − caught) on this act.</TipCard>}><span>Stop rate <b className="w" data-test="steps-stop">{F.pct(st.stopRate)}</b> on this act</span></Tip>
        <span className="t3">·</span>
        <Tip content={() => <TipCard title="What binds" rows={[{ label: 'Instruments see of this act', value: F.pct(st.instrumentSight) }, { label: <Term id="monitorCoverage">Watched share</Term>, value: F.pct(st.watched, 1) }]}>The monitor&apos;s part is what its reasoning and internals instruments read, raised by how much of the work it watches. From your beliefs.</TipCard>}>
          <span className="t2"><u>What binds</u>: {binds}</span>
        </Tip>
      </div>
    </div>
  );
}
