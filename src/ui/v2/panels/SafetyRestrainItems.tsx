// SAFETY › Restrain, the item edits under one deployment's level (L12; SPEC-LEVERS §3.4): the optional second layer. Each
// item (monitor budget, control protocol, human review, spot-checks, comms lockdown on the AI staff; monitor budget, control
// protocol, misuse filter, restriction on a product) shows its ordered settings, each with the restraint action's preview on
// hover; the watcher of each job (or of the product) is a pick over the watcher rule. Edits go through safety.restraint at the
// deployment's own level, so the framework minimum and its override apply as for a level pick (the row owns that).
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { ITEM_ORDER, MONITOR_BUDGET, SPOT, type RestraintKind } from '../../../data/v2/restraint';
import { cannotAdd } from '../../../engine/v2/core/safeguards';
import { productWatcher, restraintItems, staffWatcher } from '../../../engine/v2/core/restraint';
import { productMonitorVersion } from '../../../engine/v2/models/products';
import type { Deployment, GameStateV2, ModelVersion, ProductItems, StaffItems } from '../../../engine/v2';
import type { StaffJobRow } from '../../../engine/v2';
import { PreviewRows, Term, Tip, TipCard, cachedView, type Params } from '../ui';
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
    <div className="rst-item" data-item={def.key}>
      <Tip content={() => <TipCard title={def.label}>{def.about}</TipCard>}><span className="rst-ik">{def.label}</span></Tip>
      <span className="rst-opts">
        {def.settings.map((o) => {
          const params: Params = { ...base, [def.key]: o.v };
          if (o.locked) return <Tip key={String(o.v)} content={() => <TipCard title={o.label} value="locked">{o.locked}</TipCard>}><span className="rst-opt locked"><Lock size={10} /> {o.label}</span></Tip>;
          return (
            <Tip key={String(o.v)} content={() => <TipCard title={o.label}><PreviewRows v={cachedView(s, 'safety.restraint', params)} /></TipCard>}>
              <button className={`rst-opt ${o.v === def.value ? 'on' : ''}`} data-opt={`${def.key}.${String(o.v)}`} onClick={() => pick(params)}>{o.label}</button>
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
    <select className="rst-sel" data-test={test} value={value} onChange={(e) => onChange(e.target.value)}>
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
          <div className="rst-item" key={j.use} data-item={`watcher.${j.use}`}>
            <Tip content={() => <TipCard title={<Term id="agentMonitor">Watcher</Term>}>{WATCH_ABOUT}</TipCard>}><span className="rst-ik">Watcher · {j.job}</span></Tip>
            <WatcherSelect s={s} test={`rst-watcher.${j.use}`} value={staffWatcher(s, j.use) ?? ''} rule={j.watcher ?? 'no model you trust'} onChange={(v) => pick({ ...base, [`watchers.${j.use}`]: v })} />
            <Tip content={() => <TipCard title={<Term id="monitorCoverage">Watched share</Term>} value={F.pct(j.watched, j.watched < 0.1 ? 1 : 0)}>{j.watcherWhy ?? 'Share of this job\'s actions its watcher reads.'}</TipCard>}>
              <span className="rst-note num">{F.pct(j.watched, j.watched < 0.1 ? 1 : 0)} watched{j.selfWatch ? ' · watching itself' : j.sameFamily ? ' · same family' : ''}</span>
            </Tip>
          </div>
        ))}
      </>
    );
  }
  const mon = productMonitorVersion(s, d);
  return (
    <div className="rst-item" data-item="watcher">
      <Tip content={() => <TipCard title={<Term id="agentMonitor">Watcher</Term>}>{WATCH_ABOUT}</TipCard>}><span className="rst-ik">Watcher</span></Tip>
      <WatcherSelect s={s} test={`rst-watcher.${d.id}`} value={productWatcher(d) ?? ''} rule={mon?.name ?? 'no model you trust'} onChange={(v) => pick({ ...base, watcher: v })} />
    </div>
  );
}

/** The item edits of one deployment, with the watchers. */
export function RestrainItems({ s, d, base, jobs, pick }: { s: GameStateV2; d: Deployment; base: Params; jobs: StaffJobRow[]; pick: (p: Params) => void }) {
  const it = restraintItems(d, s);
  if (!it) return null;
  const defs = d.channel === 'internal' ? staffItems(s, d, it as StaffItems) : productItems(s, d, it as ProductItems);
  return (
    <div className="rst-items" data-test={`rst-items.${base.deploymentId}`}>
      {defs.map((def) => <ItemRow key={def.key} s={s} base={base} def={def} pick={pick} />)}
      <WatcherRows s={s} d={d} jobs={jobs} pick={pick} base={base} />
    </div>
  );
}
