// SAFETY › Restrain (L12; SPEC-LEVERS §3.5, CHOICES C1-C3): HOME of how hard each deployment is restrained. One card per
// deployment (the lab's AI staff, then each live product): the four levels (Light · Standard · Strict · Locked down) as columns
// with what each would stop (believed, per kind of act), what it slows, what it takes (compute, people) and costs (capability;
// for the AI staff the loss-of-control risk), read from core/restraintView.ts so every number is what the next day applies. One click
// picks a level; the framework's minimum is marked, and a pick below it asks for the override in place (its cost shown).
// Under the columns, optional: item edits (SafetyRestrainItems.tsx). Footholds appear below once one is known.
import { useMemo, useState, type ReactNode } from 'react';
import { Bot, Check, ChevronDown, ChevronRight, ScrollText, TriangleAlert } from 'lucide-react';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { LEVEL_LABEL, RESTRAINT_LEVELS } from '../../../data/v2/restraint';
import { footholdView, staffJobRows, versionById } from '../../../engine/v2';
import type { GameStateV2, StopSpread } from '../../../engine/v2';
import type { ActGroup } from '../../../data/v2/danger';
import { productLevelItems, staffLevelItems, deploymentLevel } from '../../../engine/v2/core/restraint';
import { restraintLevels, type RestraintPreview } from '../../../engine/v2/core/restraintView';
import { restrainDeployment, restrainPlan, restrainRefusal } from '../../../engine/v2/safety/restrain';
import type { Deployment } from '../../../engine/v2';
import { PreviewRows, Term, Tip, TipCard, cachedView, type Params } from '../ui';
import { store } from '../store';
import { Ref } from '../kit';
import * as F from '../fmt';
import { ICON } from '../icons';
import { chance } from './SafetyRisks';
import { FootholdsTab } from './SafetyControl';
import { RestrainItems } from './SafetyRestrainItems';
import { StepsCard } from './SafetySteps';
import './safetyRestrain.css';

const GROUPS: { g: ActGroup; label: string; about: string }[] = [
  { g: 'misbehaviour', label: 'Misbehaviour', about: 'Acts the model does on its own: sabotage, hiding what it did, reward hacking.' },
  { g: 'lab', label: 'Against the lab', about: 'Acts that work against you or your lab: stealing weights, hidden compute, steering its successor.' },
  { g: 'misuse', label: 'Misuse', about: 'Acts by people using the model: bio and cyber help, and distillers.' },
];
const ITEM_KEYS = { staff: ['monitorBudget', 'control', 'review', 'spot', 'lockdown'], product: ['monitorBudget', 'control', 'misuse', 'restrict'] } as const;
/** A share with one decimal below 10%, none at zero. */
const lowPct = (x: number) => F.pct(x, x > 0 && x < 0.1 ? 1 : 0);
const spreadText = (x?: StopSpread) => { const p = (v: number) => `${Math.round(v * 100)}%`; return !x ? '—' : p(x.lo) === p(x.hi) ? p(x.lo) : `${p(x.lo)}–${p(x.hi)}`; };

/** The params that pick `level` as its pure self: another level drops the item edits by itself; the chosen level needs its own item values sent to drop them. */
function levelParams(s: GameStateV2, id: string, level: (typeof RESTRAINT_LEVELS)[number], chosen: string, staff: boolean): Params {
  const p: Params = { deploymentId: id, level };
  if (level !== chosen) return p;
  const it = (staff ? staffLevelItems(s, level) : productLevelItems(s, level)) as unknown as Record<string, number | string | boolean>;
  for (const k of staff ? ITEM_KEYS.staff : ITEM_KEYS.product) p[k] = it[k];
  return p;
}

interface Metric { key: string; label: ReactNode; about: string; cell?: (p: RestraintPreview) => string; group?: ActGroup; tip: (p: RestraintPreview) => ReactNode }

function metricsFor(staff: boolean, lv: RestraintPreview[]): Metric[] {
  const out: Metric[] = [];
  for (const { g, label, about } of GROUPS) {
    if (!lv.some((p) => p.stop[g])) continue;
    out.push({
      key: `stop.${g}`, label: <>Stops · {label.toLowerCase()}</>, about: `${about} The believed share of attempts these safeguards stop, over the acts of this kind.`,
      group: g, tip: (p) => `${spreadText(p.stop[g])} of attempts stopped across the acts of this kind (believed; a range, as you cannot see every trait).`,
    });
  }
  out.push({
    key: 'slowdown', label: <Term id="controlTax">Slowdown</Term>, about: staff ? 'Share of AI staff work lost to the control protocol and the comms lockdown.' : 'Share of the product\'s usage lost to the restriction and the control protocol.',
    cell: (p) => lowPct(p.slowdown), tip: (p) => `${F.pct(p.slowdown, 1)} of ${staff ? 'AI staff work' : 'usage'} lost.`,
  });
  out.push({
    key: 'compute', label: 'Compute', about: staff ? 'What the watchers and the trusted model use, out of the jobs\' own compute.' : 'What the watcher and the trusted model use, out of the product\'s serving need.',
    cell: (p) => (staff ? `${F.h100e(p.computeH100e ?? 0)} H100e` : lowPct(p.computeShare)),
    tip: (p) => `${F.pct(p.computeShare, 1)} of ${staff ? 'the jobs\' compute' : 'the serving need'}${p.computeH100e !== undefined ? `, ${F.h100e(p.computeH100e)} H100e` : ''}.`,
  });
  if (staff) out.push({ key: 'people', label: 'People', about: 'Safety research engineers the level asks: human review and spot-checks (the safety needs list).', cell: (p) => F.count(p.people), tip: (p) => `${F.count(p.people)} safety research engineers.` });
  if (lv.some((p) => p.capabilityOom !== 0)) out.push({ key: 'capability', label: 'Capability', about: 'The misuse filter costs some skill: the model\'s effective compute is multiplied by this.', cell: (p) => `×${F.num(10 ** p.capabilityOom, 2)}`, tip: (p) => `Effective compute ×${F.num(10 ** p.capabilityOom, 3)}.` });
  if (staff) out.push({ key: 'risk', label: <Term id="lossRisk">Loss-of-control risk</Term>, about: 'Your believed risk that the AI staff\'s model ends in loss of control, at each level.', cell: (p) => (p.risk === undefined ? '—' : chance(p.risk)), tip: (p) => (p.risk === undefined ? 'No AI staff model.' : `${chance(p.risk)} believed.`) });
  return out;
}

function StopBar({ x }: { x?: StopSpread }) {
  return (
    <span className="rst-stop">
      <span className="rst-sb"><i className="lo" style={{ width: `${(x?.lo ?? 0) * 100}%` }} /><i className="hi" style={{ left: `${(x?.lo ?? 0) * 100}%`, width: `${Math.max(0, (x?.hi ?? 0) - (x?.lo ?? 0)) * 100}%` }} /></span>
      <b className="num">{spreadText(x)}</b>
    </span>
  );
}

interface Confirm { params: Params; why: string }

function ConfirmPanel({ s, c, id, close }: { s: GameStateV2; c: Confirm; id: string; close: () => void }) {
  const over: Params = { ...c.params, override: true };
  return (
    <div className="rst-confirm" data-test={`rst-confirm.${id}`}>
      <div className="rst-cwhy"><TriangleAlert size={14} /> {c.why}</div>
      <div className="rst-cpv"><PreviewRows v={cachedView(s, 'safety.restraint', over)} /></div>
      <div className="row-i">
        <span className="sp" />
        <button className="btn btn-sm" data-test={`rst-cancel.${id}`} onClick={close}>Cancel</button>
        <button className="btn btn-sm btn-primary" data-test={`rst-override.${id}`} onClick={() => { if (!store.act('safety.restraint', over)) close(); }}>Override and apply</button>
      </div>
    </div>
  );
}

function LevelHead({ s, id, p, chosen, met, minLevel, staff, pick }: { s: GameStateV2; id: string; p: RestraintPreview; chosen: string; met?: string; minLevel?: string; staff: boolean; pick: (p: Params) => void }) {
  const params = levelParams(s, id, p.level, chosen, staff);
  const cls = ['rst-lv', met === p.level ? 'cur' : '', p.below ? 'below' : '', minLevel === p.level ? 'min' : ''].join(' ');
  return (
    <Tip content={() => (
      <TipCard title={<Term id="restraintLevel">{p.label}</Term>} value={met === p.level ? 'now' : undefined} footer={[...(p.below ? [`Below your framework: ${p.below}. Picking it overrides those rules.`] : []), ...p.notes].join(' · ') || undefined}>
        <PreviewRows v={cachedView(s, 'safety.restraint', params)} />
      </TipCard>
    )}>
      <button className={cls} data-test={`rst-level.${id}.${p.level}`} data-level={p.level} onClick={() => pick(params)}>
        <b>{p.label}</b>
        {met === p.level && <Check size={13} className="rst-ck" />}
        {minLevel === p.level && <ScrollText size={13} className="rst-mk" />}
        {p.below && <span className="rst-ov">overrides</span>}
      </button>
    </Tip>
  );
}

function Grid({ s, id, levels, chosen, met, minLevel, staff, pick }: { s: GameStateV2; id: string; levels: RestraintPreview[]; chosen: string; met?: string; minLevel?: string; staff: boolean; pick: (p: Params) => void }) {
  const rows = metricsFor(staff, levels);
  return (
    <div className="rst-grid">
      <span />
      {levels.map((p) => <LevelHead key={p.level} s={s} id={id} p={p} chosen={chosen} met={met} minLevel={minLevel} staff={staff} pick={pick} />)}
      {rows.map((m) => [
        <Tip key={`${m.key}.k`} content={() => <TipCard title={m.label}>{m.about}</TipCard>}><span className="rst-k">{m.label}</span></Tip>,
        ...levels.map((p) => <Tip key={`${m.key}.${p.level}`} content={() => <TipCard title={m.label} value={p.label}>{m.tip(p)}</TipCard>}><span className={`rst-v ${met === p.level ? 'cur' : ''}`} data-m={`${m.key}.${p.level}`}>{m.group ? <StopBar x={p.stop[m.group]} /> : <b className="num">{m.cell?.(p)}</b>}</span></Tip>),
      ])}
    </div>
  );
}

function RowHead({ d, id, met, minLevel, rules, open, toggle, name, sub }: { d: Deployment; id: string; met: ReturnType<typeof deploymentLevel>; minLevel?: string; rules: string; open: boolean; toggle: () => void; name: string; sub: string }) {
  const staff = d.channel === 'internal';
  return (
    <div className="rst-hd">
      <span className="rst-ttl">{staff ? <Bot size={16} /> : <ICON.models size={16} />} {name}</span>
      <span className="rst-sub">{sub}</span>
      <Tip content={() => <TipCard title="Level in force" value={met?.label ?? '—'} footer={met?.edited ? 'Edited: the items below differ from the level. Pick the level again to drop the edits.' : undefined}>The highest level whose every item this deployment meets.</TipCard>}>
        <span className={`rst-met ${met?.edited ? 'edited' : ''}`} data-test={`rst-met.${id}`}>{met?.label ?? '—'}</span>
      </Tip>
      {minLevel && (
        <Tip content={() => <TipCard title={<Term id="safetyFramework">Your framework</Term>} value={`${LEVEL_LABEL[minLevel as keyof typeof LEVEL_LABEL]} or higher`}>{rules} ask for it while triggered. Picking a lower level overrides them, at a cost shown before you confirm.</TipCard>}>
          <span className="rst-fwmin" data-test={`rst-min.${id}`}><ScrollText size={12} /> framework asks {LEVEL_LABEL[minLevel as keyof typeof LEVEL_LABEL]}+</span>
        </Tip>
      )}
      <span className="sp" />
      {staff && <Ref id="weightSecurity" to={{ panel: 'lab', tab: 'security' }}>Weight security</Ref>}
      <button className="rst-tog" data-test={`rst-items-toggle.${id}`} onClick={toggle}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} Items</button>
    </div>
  );
}

function DeploymentCard({ s, d, name, sub }: { s: GameStateV2; d: Deployment; name: string; sub: string }) {
  const id = d.channel === 'internal' ? 'staff' : d.id;
  const staff = d.channel === 'internal';
  const levels = useMemo(() => restraintLevels(s, id), [s, store.version, id]);
  const jobs = useMemo(() => (staff ? staffJobRows(s) : []), [s, store.version, staff]);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  if (!levels) return null;
  const met = deploymentLevel(d, s);
  const chosen = staff ? s.player.safety.staff.level : d.restraint?.level ?? 'standard';
  const minIdx = levels.findIndex((l) => !l.below);
  const minLevel = levels.some((l) => l.below) ? levels[minIdx < 0 ? levels.length - 1 : minIdx].level : undefined;
  const rules = minIdx > 0 ? levels[minIdx - 1].below : levels[levels.length - 1].below;
  const pick = (params: Params) => {
    const plan = restrainPlan(s, params);
    const why = typeof plan === 'string' ? undefined : restrainRefusal(s, plan, false);
    if (why) return setConfirm({ params, why });
    setConfirm(null);
    store.act('safety.restraint', params);
  };
  const base: Params = { deploymentId: id, level: chosen };
  return (
    <div className={`card2 rst-card ${staff ? 'staff' : ''}`} data-dep={id} data-home={staff ? 'staffRestraint' : undefined}>
      <RowHead d={d} id={id} met={met} minLevel={minLevel} rules={rules} open={open} toggle={() => setOpen(!open)} name={name} sub={sub} />
      <Grid s={s} id={id} levels={levels} chosen={chosen} met={met?.level} minLevel={minLevel} staff={staff} pick={pick} />
      {confirm && <ConfirmPanel s={s} c={confirm} id={id} close={() => setConfirm(null)} />}
      {open && <RestrainItems s={s} d={d} base={base} jobs={jobs} pick={pick} />}
    </div>
  );
}

const productName = (d: Deployment) => PRODUCT_DEFS[d.channel]?.name ?? d.channel;

export function RestrainTab({ s }: { s: GameStateV2 }) {
  const staff = restrainDeployment(s, 'staff');
  const products = s.player.deployments.filter((d) => d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
  const jobs = useMemo(() => staffJobRows(s).filter((j) => j.running), [s, store.version]);
  const fv = footholdView(s);
  return (
    <div className="rst" data-home="restrain">
      <div className="rst-intro"><Term id="restraintLevel">Restraint level</Term> per deployment: what it stops, and what that costs.</div>
      {staff && <DeploymentCard s={s} d={staff} name="Your AI staff" sub={jobs.length ? `${jobs.length} jobs · ${[...new Set(jobs.map((j) => j.model))].join(' · ')}` : 'no AI staff work yet'} />}
      {products.map((d) => <DeploymentCard key={d.id} s={s} d={d} name={productName(d)} sub={`${versionById(s, d.versionId)?.name ?? 'no model'}${d.lineup?.length ? ` + ${d.lineup.length} smaller` : ''}`} />)}
      {!staff && !products.length && <div className="rst-none">Nothing to restrain yet: no AI staff work and no product live.</div>}
      {staff && <StepsCard s={s} />}
      {fv.suspected + fv.located + fv.removed > 0 && <div className="rst-fh"><FootholdsTab s={s} /></div>}
    </div>
  );
}
