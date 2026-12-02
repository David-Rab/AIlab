// SAFETY › Safeguards, the item edits under one deployment (opened from its row's Items link as an L2 drawer): each item (monitor
// budget, control protocol, human review, spot-checks, comms lockdown on the AI staff; monitor budget, control protocol, misuse
// filter, restriction on a product) shows its ordered settings, each with the restraint action's preview on hover; the watcher of
// each job (or of the product) is a pick over the watcher rule. Edits go through safety.restraint at the deployment's own level,
// so the framework minimum and its override apply as for a level pick (the row owns that).
import { useMemo, useState, type ReactNode } from 'react';
import { Filter, Lock } from 'lucide-react';
import { ITEM_ORDER, MONITOR_BUDGET, SPOT, type RestraintKind } from '../../../data/v2/restraint';
import { cannotAdd } from '../../../engine/v2/core/safeguards';
import { productWatcher, restraintItems, staffWatcher } from '../../../engine/v2/core/restraint';
import { productMonitorVersion } from '../../../engine/v2/models/products';
import type { Deployment, GameStateV2, ModelVersion, ProductItems, StaffItems } from '../../../engine/v2';
import type { StaffJobRow } from '../../../engine/v2';
import { PreviewRows, Term, Tip, TipCard, cachedView, type Params } from '../ui';
import { staffTable, stopSteps, stopStoryAct } from '../../../engine/v2';
import { store } from '../store';
import { Ref } from '../kit';
import { useSafetyPick } from './safetyKit';
import * as F from '../fmt';

type Val = string | number | boolean;
interface Setting { v: Val; label: string; locked?: string }
interface ItemDef { key: string; label: ReactNode; about: string; value: Val; settings: Setting[] }

const CONTROL_LABEL: Record<string, string> = { off: 'Off', defer10: 'Defer 10%', defer20: 'Defer 20%', resample: 'Resample' };
const MISUSE_LABEL: Record<string, string> = { policy: 'Usage policy', classifiers: 'Classifiers', hardened: 'Hardened' };
const onOff = (): Setting[] => [{ v: false, label: 'Off' }, { v: true, label: 'On' }];
const budgets = (kind: RestraintKind): Setting[] => [...new Set(MONITOR_BUDGET[kind])].map((b) => ({ v: b, label: F.pct(b) }));

function controlSettings(s: GameStateV2, d: Deployment): Setting[] {
  return ITEM_ORDER.control.map((c) => ({ v: c, label: CONTROL_LABEL[c], ...(c === 'off' ? {} : { locked: cannotAdd(s, d, 'control', c) }) }));
}

const MONITOR_ABOUT = 'The share of this deployment\'s compute its watcher may use; a cheaper watcher reads more of the actions.';
const CONTROL_ABOUT = 'Suspicious actions are handed to a trusted model to redo (or re-drawn and compared): fewer slip past, at a cost in work.';

function staffItems(s: GameStateV2, d: Deployment, it: StaffItems): ItemDef[] {
  return [
    { key: 'monitorBudget', label: <Term id="agentMonitor">Monitor budget</Term>, about: MONITOR_ABOUT, value: it.monitorBudget, settings: budgets('staff') },
    { key: 'control', label: <Term id="controlLayer">Control protocol</Term>, about: CONTROL_ABOUT, value: it.control, settings: controlSettings(s, d) },
    { key: 'review', label: <Term id="humanReview">Human review</Term>, about: 'Safety engineers review the share of the work people still do.', value: it.review, settings: onOff() },
    { key: 'spot', label: <Term id="spotCheck">Spot-checks</Term>, about: 'The share of AI-done safety work a person re-checks by hand.', value: it.spot, settings: [...new Set(SPOT)].map((x) => ({ v: x, label: x > 0 ? F.pct(x) : 'None' })) },
    { key: 'lockdown', label: <Term id="commsLockdown">Comms lockdown</Term>, about: 'Copies cannot talk to each other, so they cover for each other half as well.', value: it.lockdown, settings: [{ v: false, label: 'Off' }, { v: true, label: 'On', locked: cannotAdd(s, d, 'lockdown') }] },
  ];
}

function productItems(s: GameStateV2, d: Deployment, it: ProductItems): ItemDef[] {
  return [
    { key: 'monitorBudget', label: <Term id="agentMonitor">Monitor budget</Term>, about: MONITOR_ABOUT, value: it.monitorBudget, settings: budgets('product') },
    { key: 'control', label: <Term id="controlLayer">Control protocol</Term>, about: CONTROL_ABOUT, value: it.control, settings: controlSettings(s, d) },
    { key: 'misuse', label: <Term id="safeguards">Misuse filter</Term>, about: 'Blocks bio and cyber misuse by buyers; higher settings cost some capability.', value: it.misuse, settings: ITEM_ORDER.misuse.map((m) => ({ v: m, label: MISUSE_LABEL[m] })) },
    { key: 'restrict', label: <Term id="restriction">Restriction</Term>, about: 'Scoped context and no tools: the product serves a third of its usage.', value: it.restrict, settings: onOff() },
  ];
}

/** The setting buttons of one item; `pick` applies one (the row handles a pick below the framework's minimum). */
function ItemRow({ s, base, def, pick }: { s: GameStateV2; base: Params; def: ItemDef; pick: (p: Params) => void }) {
  return (
    <div className="sg-item" data-item={def.key}>
      <Tip content={() => <TipCard title={def.label}>{def.about}</TipCard>}><span className="sg-ik">{def.label}</span></Tip>
      <span className="sg-opts">
        {def.settings.map((o) => {
          const params: Params = { ...base, [def.key]: o.v };
          if (o.locked) return <Tip key={String(o.v)} content={() => <TipCard title={o.label} value="locked">{o.locked}</TipCard>}><span className="sg-opt locked"><Lock size={10} /> {o.label}</span></Tip>;
          return (
            <Tip key={String(o.v)} content={() => <TipCard title={o.label}><PreviewRows v={cachedView(s, 'safety.restraint', params)} /></TipCard>}>
              <button className={`sg-opt ${o.v === def.value ? 'on' : ''}`} data-opt={`${def.key}.${String(o.v)}`} onClick={() => pick(params)}>{o.label}</button>
            </Tip>
          );
        })}
      </span>
    </div>
  );
}

const usable = (s: GameStateV2): ModelVersion[] => s.player.models.versions.filter((x) => x.status === 'ready' || x.status === 'deployed');

function WatcherSelect({ value, rule, test, onChange, s }: { value: string; rule: string; test: string; onChange: (v: string) => void; s: GameStateV2 }) {
  return (
    <select className="sg-sel" data-test={test} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">rule · {rule}</option>
      {usable(s).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
}

const WATCH_ABOUT = 'The model that reads the actions. By default the watcher rule picks the model you trust that leaves the least harm; pick one to override the rule.';

function WatcherRows({ s, d, jobs, pick, base }: { s: GameStateV2; d: Deployment; jobs: StaffJobRow[]; pick: (p: Params) => void; base: Params }) {
  if (d.channel === 'internal') {
    return (
      <>
        {jobs.filter((j) => j.running).map((j) => (
          <div className="sg-item" key={j.use} data-item={`watcher.${j.use}`}>
            <Tip content={() => <TipCard title={<Term id="agentMonitor">Watcher</Term>}>{WATCH_ABOUT}</TipCard>}><span className="sg-ik">Watcher · {j.job}</span></Tip>
            <WatcherSelect s={s} test={`sg-watcher.${j.use}`} value={staffWatcher(s, j.use) ?? ''} rule={j.watcher ?? 'no model you trust'} onChange={(v) => pick({ ...base, [`watchers.${j.use}`]: v })} />
            <Tip content={() => <TipCard title={<Term id="monitorCoverage">Watched share</Term>} value={F.pct(j.watched, j.watched < 0.1 ? 1 : 0)}>{j.watcherWhy ?? 'Share of this job\'s actions its watcher reads.'}</TipCard>}>
              <span className="sg-note num">{F.pct(j.watched, j.watched < 0.1 ? 1 : 0)} watched{j.selfWatch ? ' · watching itself' : j.sameFamily ? ' · same family' : ''}</span>
            </Tip>
          </div>
        ))}
      </>
    );
  }
  const mon = productMonitorVersion(s, d);
  return (
    <div className="sg-item" data-item="watcher">
      <Tip content={() => <TipCard title={<Term id="agentMonitor">Watcher</Term>}>{WATCH_ABOUT}</TipCard>}><span className="sg-ik">Watcher</span></Tip>
      <WatcherSelect s={s} test={`sg-watcher.${d.id}`} value={productWatcher(d) ?? ''} rule={mon?.name ?? 'no model you trust'} onChange={(v) => pick({ ...base, watcher: v })} />
    </div>
  );
}

/** The item edits of one deployment, with the watchers. */
export function SafeguardItems({ s, d, base, jobs, pick }: { s: GameStateV2; d: Deployment; base: Params; jobs: StaffJobRow[]; pick: (p: Params) => void }) {
  const it = restraintItems(d, s);
  if (!it) return null;
  const defs = d.channel === 'internal' ? staffItems(s, d, it as StaffItems) : productItems(s, d, it as ProductItems);
  return (
    <div className="sg-items" data-test={`sg-items.${base.deploymentId}`}>
      {defs.map((def) => <ItemRow key={def.key} s={s} base={base} def={def} pick={pick} />)}
      <WatcherRows s={s} d={d} jobs={jobs} pick={pick} base={base} />
    </div>
  );
}

/** "Stop rate, step by step": what happens to every 100 attempts at one act by the picked model doing AI staff work (shown in the AI staff row). */
const STEP_COL = { blocked: '#1a7e73', monitor: '#22a394', human: '#7fe0cf', deferred: '#4f9e95', through: '#e9b44c' } as const;
const RISKS = { panel: 'safety', tab: 'overview' } as const;

export function SafeguardSteps({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const t = useMemo(() => staffTable(s, id), [s, store.version, id]);
  const name = pick?.name ?? '';
  const def = useMemo(() => (t ? stopStoryAct(t) : undefined), [t]);
  const [pickAct, setAct] = useState<string | undefined>(undefined);
  const act = pickAct && t?.rows.some((r) => String(r.id) === pickAct) ? pickAct : def;
  const st = useMemo(() => (t && act ? stopSteps(s, t, act) : undefined), [s, t, act]);
  if (!t || !st) return <div className="sg-steps" data-home="stopSteps"><div className="sg-hd"><span className="sg-ttl"><Filter size={16} /> <span><Term id="actOversight">Stop rate</Term>, step by step</span></span></div><div className="sg-none">{name || 'This model'} does no AI staff work.</div></div>;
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
    <div className="sg-steps" data-home="stopSteps">
      <div className="sg-hd">
        <span className="sg-ttl"><Filter size={16} /> <span><Term id="actOversight">Stop rate</Term>, step by step</span></span>
        <span className="sg-q">every 100 attempts at{' '}
          <select className="sg-sel" data-test="steps-act" value={act} onChange={(e) => setAct(e.target.value)}>{acts.map((r) => <option key={String(r.id)} value={String(r.id)}>{r.name}</option>)}</select>
          {' '}by {name} doing AI staff work</span>
        <span className="sp" /><Ref id="actRow" to={RISKS}>Acts</Ref>
      </div>
      <div className="sg-bar" data-test="steps-bar">
        {parts.map((p) => p.n > 0.0005 && (
          <Tip key={p.k} as="span" className="sg-seg" style={{ width: `${p.n * 100}%`, background: STEP_COL[p.k] }} content={() => <TipCard title={<Term id={p.term}>{p.label}</Term>} value={`${Math.round(p.n * 100)} of 100`}>{p.why}</TipCard>}><span /></Tip>
        ))}
      </div>
      <div className="sg-legend">
        {parts.map((p) => <Tip key={p.k} content={() => <TipCard title={<Term id={p.term}>{p.label}</Term>} value={`${F.num(p.n * 100, 1)} of 100`}>{p.why}</TipCard>}><span data-step={p.k}><i style={{ background: STEP_COL[p.k] }} /><b>{Math.round(p.n * 100)}</b> {p.label}</span></Tip>)}
      </div>
      <div className="sg-binds">
        <Tip content={() => <TipCard title={<Term id="actOversight">Stop rate</Term>} value={F.pct(st.stopRate)} footer="The same number as this act's row in Risks.">1 − (1 − blocked)(1 − caught) on this act.</TipCard>}><span>Stop rate <b className="w" data-test="steps-stop">{F.pct(st.stopRate)}</b> on this act</span></Tip>
        <span className="t3">·</span>
        <Tip content={() => <TipCard title="What binds" rows={[{ label: 'Instruments see of this act', value: F.pct(st.instrumentSight) }, { label: <Term id="monitorCoverage">Watched share</Term>, value: F.pct(st.watched, 1) }]}>The monitor&apos;s part is what its reasoning and internals instruments read, raised by how much of the work it watches. From your beliefs.</TipCard>}>
          <span className="t2"><u>What binds</u>: {binds}</span>
        </Tip>
      </div>
    </div>
  );
}
