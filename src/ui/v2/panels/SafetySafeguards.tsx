// SAFETY › Safeguards (approved mockup design/ux/mockups/saf2/safeguards.png): HOME of how hard each deployment is restrained
// (SPEC-LEVERS §3.5). One row per live deployment (the lab's AI staff, then each live product): a four-segment level selector
// (Light · Standard · Strict · Locked down; the framework's minimum is marked, a pick below it asks for the override in place),
// the current level's main stop and cost, and the unstopped harm. A row opens to the four levels side by side (read from
// core/restraintView.ts, so every number is what the next day applies); Items opens the item edits as an L2 drawer. The
// riskiest deployment starts open. Known footholds and the step-by-step stop rate sit in the AI staff row when it is open.
import { useMemo, useState, type ReactNode } from 'react';
import { Bot, Building2, Check, ChevronDown, ChevronRight, Lock, MessageSquare, Plug, ScrollText, ShieldCheck, TriangleAlert } from 'lucide-react';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { FOOTHOLD } from '../../../data/v2/danger';
import { LEVEL_LABEL, RESTRAINT_LEVELS } from '../../../data/v2/restraint';
import { dateOf, fmtDate, footholdView, staffJobRows, versionById } from '../../../engine/v2';
import type { FootholdRow, GameStateV2, StopSpread } from '../../../engine/v2';
import type { ActGroup } from '../../../data/v2/danger';
import { productLevelItems, staffLevelItems, deploymentLevel } from '../../../engine/v2/core/restraint';
import { restraintLevels, type RestraintPreview } from '../../../engine/v2/core/restraintView';
import { restrainDeployment, restrainPlan, restrainRefusal } from '../../../engine/v2/safety/restrain';
import { dangerView } from '../../../engine/v2/safety/dangerView';
import type { Deployment } from '../../../engine/v2';
import { PreviewRows, Term, Tip, TipCard, cachedView, type Params } from '../ui';
import { store } from '../store';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import * as F from '../fmt';
import { Ref } from '../kit';
import { FOOTHOLD_ICON, ICON } from '../icons';
import { chance, Hov, rate, SfDrawer } from './safetyKit';
import { SafeguardItems, SafeguardSteps } from './SafetySafeguardItems';
import './safetySafeguards.css';

const GROUPS: { g: ActGroup; label: string; about: string }[] = [
  { g: 'misbehaviour', label: 'Misbehaviour', about: 'Acts the model does on its own: sabotage, hiding what it did, reward hacking.' },
  { g: 'lab', label: 'Against the lab', about: 'Acts that work against you or your lab: stealing weights, hidden compute, steering its successor.' },
  { g: 'misuse', label: 'Misuse', about: 'Acts by people using the model: bio and cyber help, and distillers.' },
];
const ITEM_KEYS = { staff: ['monitorBudget', 'control', 'review', 'spot', 'lockdown'], product: ['monitorBudget', 'control', 'misuse', 'restrict'] } as const;
const CH_ICON: Record<string, typeof Bot> = { consumer: MessageSquare, api: Plug, enterprise: Building2, vetted: ShieldCheck };
/** A share with one decimal below 10%, none at zero. */
const lowPct = (x: number) => F.pct(x, x > 0 && x < 0.1 ? 1 : 0);
const spreadText = (x?: StopSpread) => { const p = (v: number) => `${Math.round(v * 100)}%`; return !x ? '–' : p(x.lo) === p(x.hi) ? p(x.lo) : `${p(x.lo)}–${p(x.hi)}`; };

/** The params that pick `level` as its pure self: another level drops the item edits by itself; the chosen level needs its own item values sent to drop them. */
function levelParams(s: GameStateV2, id: string, level: (typeof RESTRAINT_LEVELS)[number], chosen: string, staff: boolean): Params {
  const p: Params = { deploymentId: id, level };
  if (level !== chosen) return p;
  const it = (staff ? staffLevelItems(s, level) : productLevelItems(s, level)) as unknown as Record<string, number | string | boolean>;
  for (const k of staff ? ITEM_KEYS.staff : ITEM_KEYS.product) p[k] = it[k];
  return p;
}

interface Metric { key: string; label: ReactNode; about: string; cell?: (p: RestraintPreview) => string; group?: ActGroup; warn?: (p: RestraintPreview) => boolean; tip: (p: RestraintPreview) => ReactNode }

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
    cell: (p) => (p.slowdown === 0 ? '–' : lowPct(p.slowdown)), warn: (p) => p.slowdown >= 0.1, tip: (p) => `${F.pct(p.slowdown, 1)} of ${staff ? 'AI staff work' : 'usage'} lost.`,
  });
  out.push({
    key: 'compute', label: 'Compute', about: staff ? 'What the watchers and the trusted model use, out of the jobs\' own compute.' : 'What the watcher and the trusted model use, out of the product\'s serving need.',
    cell: (p) => (staff ? `${F.h100e(p.computeH100e ?? 0)} H100e` : p.computeShare === 0 ? '–' : lowPct(p.computeShare)), warn: (p) => (staff ? (p.computeH100e ?? 0) > 30000 : p.computeShare >= 0.15),
    tip: (p) => `${F.pct(p.computeShare, 1)} of ${staff ? 'the jobs\' compute' : 'the serving need'}${p.computeH100e !== undefined ? `, ${F.h100e(p.computeH100e)} H100e` : ''}.`,
  });
  if (staff) out.push({ key: 'people', label: 'People', about: 'Safety research engineers the level asks: human review and spot-checks (the safety needs list).', cell: (p) => (p.people ? F.count(p.people) : '–'), tip: (p) => `${F.count(p.people)} safety research engineers.` });
  if (lv.some((p) => p.capabilityOom !== 0)) out.push({ key: 'capability', label: 'Capability', about: 'The misuse filter costs some skill: the model\'s effective compute is multiplied by this.', cell: (p) => `×${F.num(10 ** p.capabilityOom, 2)}`, warn: (p) => p.capabilityOom < -0.1, tip: (p) => `Effective compute ×${F.num(10 ** p.capabilityOom, 3)}.` });
  if (staff) out.push({ key: 'risk', label: <Term id="lossRisk">Loss-of-control risk</Term>, about: 'Your believed risk that the AI staff\'s model ends in loss of control, at each level.', cell: (p) => (p.risk === undefined ? '–' : chance(p.risk)), tip: (p) => (p.risk === undefined ? 'No AI staff model.' : `${chance(p.risk)} believed.`) });
  return out;
}

const StopBar = ({ x }: { x?: StopSpread }) => (
  <span className="sg-sbar"><i className="lo" style={{ width: `${(x?.lo ?? 0) * 100}%` }} /><i className="hi" style={{ left: `${(x?.lo ?? 0) * 100}%`, width: `${Math.max(0, (x?.hi ?? 0) - (x?.lo ?? 0)) * 100}%` }} /></span>
);

interface Confirm { params: Params; why: string }

function ConfirmPanel({ s, c, id, close }: { s: GameStateV2; c: Confirm; id: string; close: () => void }) {
  const over: Params = { ...c.params, override: true };
  return (
    <div className="sg-confirm" data-test={`rst-confirm.${id}`}>
      <div className="sg-cwhy"><TriangleAlert size={14} /> {c.why}</div>
      <div className="sg-cpv"><PreviewRows v={cachedView(s, 'safety.restraint', over)} /></div>
      <div className="row-i">
        <span className="sp" />
        <button className="btn btn-sm" data-test={`rst-cancel.${id}`} onClick={close}>Cancel</button>
        <button className="btn btn-sm btn-primary" data-test={`rst-override.${id}`} onClick={() => { if (!store.act('safety.restraint', over)) close(); }}>Override and apply</button>
      </div>
    </div>
  );
}

interface SegProps { s: GameStateV2; id: string; levels: RestraintPreview[]; chosen: string; met?: string; edited?: boolean; minLevel?: string; staff: boolean; pick: (p: Params) => void }

/** The four-segment level selector of a row: one click picks the level (the framework's minimum is marked). */
function LevelSeg({ s, id, levels, chosen, met, edited, minLevel, staff, pick }: SegProps) {
  const cur = levels.find((p) => p.level === met);
  return (
    <div className="sg-lvl" data-test={`rst-met.${id}`} data-met={cur?.label ?? ''}>
      {levels.map((p) => {
        const params = levelParams(s, id, p.level, chosen, staff);
        const on = met === p.level;
        return (
          <Tip key={p.level} content={() => (
            <TipCard title={<Term id="restraintLevel">{p.label}</Term>} value={on ? 'in force' : undefined}
              footer={[...(on && edited ? ['Edited: the items differ from the level. Pick the level again to drop the edits.'] : []), ...(minLevel === p.level ? ['The lowest level your framework asks for while triggered.'] : []), ...(p.below ? [`Below your framework: ${p.below}. Picking it overrides those rules.`] : []), ...p.notes].join(' · ') || undefined}>
              <PreviewRows v={cachedView(s, 'safety.restraint', params)} />
            </TipCard>
          )}>
            <button className={['sg-lv', on ? 'cur' : '', on && edited ? 'edited' : '', p.below ? 'below' : '', minLevel === p.level ? 'min' : ''].join(' ')} data-test={`rst-level.${id}.${p.level}`} data-level={p.level} onClick={() => pick(params)}>
              {on && <Check size={12} className="sg-ck" />}
              {p.label}
              {minLevel === p.level && <ScrollText size={12} className="sg-mk" />}
            </button>
          </Tip>
        );
      })}
    </div>
  );
}

/** The four levels side by side: every stop and cost row for this deployment. */
function Compare({ levels, met, staff, pick, s, id, chosen }: { levels: RestraintPreview[]; met?: string; staff: boolean; pick: (p: Params) => void; s: GameStateV2; id: string; chosen: string }) {
  const rows = metricsFor(staff, levels);
  return (
    <div className="sg-gr" data-test={`sg-compare.${id}`}>
      <span />
      {levels.map((p) => <button key={p.level} className={`sg-lh ${met === p.level ? 'cur' : ''}`} onClick={() => pick(levelParams(s, id, p.level, chosen, staff))}>{met === p.level && <Check size={13} />}{p.label}</button>)}
      {rows.map((m) => [
        <Tip key={`${m.key}.k`} content={() => <TipCard title={m.label}>{m.about}</TipCard>}><span className="sg-rk"><u>{m.label}</u></span></Tip>,
        ...levels.map((p) => (
          <Tip key={`${m.key}.${p.level}`} content={() => <TipCard title={m.label} value={p.label}>{m.tip(p)}</TipCard>}>
            <div className={`sg-cell ${m.group ? 'stp' : ''} ${met === p.level ? 'cur' : ''}`} data-m={`${m.key}.${p.level}`}>
              {m.group ? <><StopBar x={p.stop[m.group]} /><b className={p.stop[m.group] ? '' : 't3'}>{spreadText(p.stop[m.group])}</b></> : <b className={m.warn?.(p) ? 'warn' : ''}>{m.cell?.(p)}</b>}
            </div>
          </Tip>
        )),
      ])}
    </div>
  );
}

const fmtSize = (r: FootholdRow) => {
  if (r.size === undefined) return '–';
  if (r.unit === 'H100e') return `${F.h100e(r.size)} H100e`;
  if (r.unit === 'reach') return `reach ${F.pct(r.size)}`;
  if (r.unit === 'copies') return `${F.count(r.size)} copies`;
  return `${r.unit} ${F.num(r.size, 2)}`;
};

/** "removing" on a located foothold: its removal starts by itself when its engineers are free (an escaped copy: only the hunt). */
function RemovingChip({ kind }: { kind: FootholdRow['kind'] }) {
  if (kind === 'exfiltratedCopy') {
    return <Tip content={() => <TipCard title="Outside the lab">Only the hunt for it removes it; nothing you start here does.</TipCard>}><span className="sg-chip" data-test="foothold-hunt">hunt only</span></Tip>;
  }
  const c = FOOTHOLD.removal[kind];
  return (
    <Tip content={() => <TipCard title={<Term id="footholdRemove">Removal</Term>} value="removing" rows={[
      { label: 'Safety engineers', value: `${F.count(c.fte)} for ${F.count(c.days)} days` },
      ...(c.downtime > 0 ? [{ label: 'AI staff off', value: `${F.count(c.downtime)} days` }] : []),
      ...(c.progress > 0 ? [{ label: 'Next post-run loses', value: `${F.num(c.progress, 3)} OOM` }] : []),
    ]}>Removal ends its effect and starts by itself once its safety engineers are free.</TipCard>}>
      <span className="sg-chip warn" data-test="foothold-removing">removing</span>
    </Tip>
  );
}

const WATCH: { kind: string; symptom: string; by: string; to: { panel: string; tab?: string; anchor?: string }; lever: string }[] = [
  { kind: 'backdoor', symptom: 'unexplained access', by: 'monitors on the fleet', to: { panel: 'lab', tab: 'work', anchor: 'agents' }, lever: 'Monitors' },
  { kind: 'hiddenCompute', symptom: 'unexplained compute use', by: 'monitors and compute accounting', to: { panel: 'lab', tab: 'work', anchor: 'agents' }, lever: 'Monitors' },
  { kind: 'steeredSuccessor', symptom: 'evals drift from predicted traits', by: 'your eval stack', to: { panel: 'safety', tab: 'instruments' }, lever: 'Instruments' },
  { kind: 'corruptedTool', symptom: 'anomalous research results', by: 'model organisms, cross-checks', to: { panel: 'research', tab: 'projects' }, lever: 'Programmes' },
  { kind: 'exfiltratedCopy', symptom: 'outbound traffic', by: 'weight security', to: { panel: 'lab', tab: 'security' }, lever: 'Security' },
];
const FH_TERM: Record<string, string> = { backdoor: 'fhBackdoor', hiddenCompute: 'fhHiddenCompute', steeredSuccessor: 'fhSteeredSuccessor', exfiltratedCopy: 'fhExfiltratedCopy', corruptedTool: 'fhCorruptedTool' };

/** L2: what each kind of foothold looks like and which safeguard or instrument catches it (collapsed). */
function WatchFor() {
  const [open, setOpen] = useState(false);
  return (
    <section className="sg-watch" data-home="watchFor">
      <button className="sg-nm" data-test="sg-watch-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<b><Term id="symptom">What to watch for</Term></b><span className="t3">how each kind of foothold shows</span>
      </button>
      {open && WATCH.map((w) => {
        const I = FOOTHOLD_ICON[w.kind] ?? ICON.foothold;
        return (
          <div className="sg-watch-row" key={w.kind} data-watch={w.kind}>
            <I size={14} />
            <span className="sg-watch-main"><Term id={FH_TERM[w.kind]}>{w.symptom}</Term><span className="t3">seen by {w.by}</span></span>
            <Ref id={`watch-${w.kind}`} to={w.to}>{w.lever}</Ref>
          </div>
        );
      })}
    </section>
  );
}

/** The footholds the lab knows of (suspected, located, removed), shown in the AI staff row once one is known. */
function Footholds({ s }: { s: GameStateV2 }) {
  const fv = footholdView(s);
  if (fv.suspected + fv.located + fv.removed === 0) return null;
  const vname = (id?: string) => versionById(s, id)?.name ?? id ?? '–';
  const date = (d?: number) => (d === undefined ? '–' : fmtDate(dateOf(s, d)));
  const WHEN: Record<string, string> = { suspected: 'suspected', detected: 'located', removed: 'removed' };
  return (
    <div className="sg-fh" data-home="footholds" id="ctl-footholds">
      <div className="sg-hd"><span className="sg-ttl"><Term id="foothold">Footholds</Term></span><span className="sg-sub">{fv.suspected} suspected · {fv.located} located · {fv.removed} removed</span></div>
      {fv.rows.map((r) => (
        <div className={`sg-fh-row ${r.status}`} key={r.id} data-foothold={r.id} data-status={r.status}>
          <b>{r.name}</b>
          <span className="t3">{r.status === 'suspected' && r.caseVersionId && r.caseTrait ? <>{vname(r.caseVersionId)} · {TRAIT_BY_ID[r.caseTrait]?.name ?? r.caseTrait} · {r.symptom}</> : <>made by {vname(r.versionId)} · {r.symptom}</>}</span>
          <span className="t3">{WHEN[r.status] ?? r.status} {date(r.status === 'removed' ? r.removedDay : r.status === 'detected' ? r.detectedDay : r.suspectedDay)}{r.status === 'detected' && <RemovingChip kind={r.kind} />}</span>
          {r.status !== 'suspected' ? <span className="num">{fmtSize(r)}</span> : <span />}
        </div>
      ))}
    </div>
  );
}

interface RowProps { s: GameStateV2; d: Deployment; name: string; sub: string; harm: number; harmMax: number; open: boolean; toggle: () => void }

/** The lowest level the framework's rules ask for (if any) and the rules asking for it. */
function frameworkAsk(levels: RestraintPreview[]) {
  const minIdx = levels.findIndex((l) => !l.below);
  const minLevel = levels.some((l) => l.below) ? levels[minIdx < 0 ? levels.length - 1 : minIdx].level : undefined;
  const rules = minIdx > 0 ? levels[minIdx - 1].below : levels[levels.length - 1].below;
  return { minLevel, rules };
}

function RowStats({ staff, cur, harm, harmMax }: { staff: boolean; cur: RestraintPreview | undefined; harm: number; harmMax: number }) {
  const g: ActGroup = staff ? 'lab' : 'misuse';
  const stop = cur?.stop[g];
  return (
    <>
      <div className="sg-kk">
        <Tip content={() => <TipCard title={staff ? 'Stops · against the lab' : 'Stops · misuse'}>{GROUPS.find((x) => x.g === g)?.about} The believed share of attempts the level in force stops.</TipCard>}><span className="kl"><u>Stops · {staff ? 'against the lab' : 'misuse'}</u></span></Tip>
        <StopBar x={stop} /><b data-m="main-stop"><Hov title={staff ? 'Stops · against the lab' : 'Stops · misuse'} value={spreadText(stop)} text="The believed share of attempts the level in force stops, as a range because you cannot see every attempt.">{spreadText(stop)}</Hov></b>
      </div>
      <div className="sg-kk c2">
        {staff
          ? <><Tip content={() => <TipCard title="Compute">What the watchers and the trusted model use, out of the jobs' own compute.</TipCard>}><span className="kl"><u>Compute</u></span></Tip><b data-m="main-cost"><Hov title="Compute" value={`${F.h100e(cur?.computeH100e ?? 0)} H100e`} rows={[{ label: "Share of the jobs' compute", value: F.pct(cur?.computeShare ?? 0, 1) }]} text="What the watchers and the trusted model use at this level, taken from the jobs' own compute.">{F.h100e(cur?.computeH100e ?? 0)} H100e</Hov></b></>
          : <><Tip content={() => <TipCard title="Capability">The misuse filter costs some skill: the model's effective compute is multiplied by this.</TipCard>}><span className="kl"><u>Capability</u></span></Tip><b data-m="main-cost"><Hov title="Capability" value={`×${F.num(10 ** (cur?.capabilityOom ?? 0), 2)}`} rows={[{ label: 'Effective compute', value: `×${F.num(10 ** (cur?.capabilityOom ?? 0), 3)}` }, { label: 'Share of the serving need', value: F.pct(cur?.computeShare ?? 0, 1) }]} text="The misuse filter costs some skill: the model's effective compute is multiplied by this.">×{F.num(10 ** (cur?.capabilityOom ?? 0), 2)}</Hov></b></>}
      </div>
      <div className="sg-kk">
        <span className="kl"><Term id="unstoppedHarm">Unstopped harm</Term></span>
        <span className="sg-hb"><i style={{ width: `${Math.max(2, harmMax > 0 ? (harm / harmMax) * 100 : 0)}%` }} /></span>
        <b data-m="harm">{rate(harm)}<span className="t3"> /yr</span></b>
      </div>
    </>
  );
}

function OpenBody({ s, id, levels, met, staff, chosen, minLevel, rules, pick }: { s: GameStateV2; id: string; levels: RestraintPreview[]; met: string | undefined; staff: boolean; chosen: string; minLevel: string | undefined; rules: string; pick: (p: Params) => void }) {
  return (
    <>
          <Compare levels={levels} met={met} staff={staff} pick={pick} s={s} id={id} chosen={chosen} />
        {minLevel && (
          <Tip content={() => <TipCard title={<Term id="safetyFramework">Your framework</Term>} value={`${LEVEL_LABEL[minLevel as keyof typeof LEVEL_LABEL]} or higher`}>{rules} ask for it while triggered. Picking a lower level overrides them, at a cost shown before you confirm.</TipCard>}>
            <span className="sg-fwmin" data-test={`rst-min.${id}`}><ScrollText size={12} /> Framework asks {LEVEL_LABEL[minLevel as keyof typeof LEVEL_LABEL]}+</span>
          </Tip>
        )}
        {staff && <SafeguardSteps s={s} />}
        {staff && <Footholds s={s} />}
    </>
  );
}

function DeploymentRow({ s, d, name, sub, harm, harmMax, open, toggle }: RowProps) {
  const id = d.channel === 'internal' ? 'staff' : d.id;
  const staff = d.channel === 'internal';
  const levels = useMemo(() => restraintLevels(s, id), [s, store.version, id]);
  const jobs = useMemo(() => (staff ? staffJobRows(s) : []), [s, store.version, staff]);
  const [items, setItems] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  if (!levels) return null;
  const met = deploymentLevel(d, s);
  const chosen = staff ? s.player.safety.staff.level : d.restraint?.level ?? 'standard';
  const { minLevel, rules } = frameworkAsk(levels);
  const pick = (params: Params) => {
    const plan = restrainPlan(s, params);
    const why = typeof plan === 'string' ? undefined : restrainRefusal(s, plan, false);
    if (why) return setConfirm({ params, why });
    setConfirm(null);
    store.act('safety.restraint', params);
  };
  const base: Params = { deploymentId: id, level: chosen };
  const Icon = staff ? Bot : CH_ICON[d.channel] ?? ShieldCheck;
  const confirmEl = confirm && <ConfirmPanel s={s} c={confirm} id={id} close={() => setConfirm(null)} />;
  return (
    <div className={`sg-card ${staff ? 'staff' : ''}`} data-dep={id} data-open={open ? '1' : '0'} data-home={staff ? 'staffRestraint' : undefined}>
      <div className="sg-rw">
        <button className="sg-nm" data-test={`sg-toggle.${id}`} onClick={toggle} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}<Icon size={16} /><b>{name}</b><span className="t3">{sub}</span>
        </button>
        <LevelSeg s={s} id={id} levels={levels} chosen={chosen} met={met?.level} edited={met?.edited} minLevel={minLevel} staff={staff} pick={pick} />
        <RowStats staff={staff} cur={levels.find((p) => p.level === met?.level)} harm={harm} harmMax={harmMax} />
        <span className="sg-lk">
          {staff && <button className="sg-link" data-ref="weightSecurity" onClick={() => store.goto('lab', { tab: 'security' })}><Lock size={12} />Weight security<ChevronRight size={12} /></button>}
          <button className="sg-link" data-test={`rst-items-toggle.${id}`} onClick={() => setItems(true)}>Items<ChevronRight size={12} /></button>
        </span>
      </div>
      {!items && confirmEl}
      {open && (
        <>
          <OpenBody s={s} id={id} levels={levels} met={met?.level} staff={staff} chosen={chosen} minLevel={minLevel} rules={rules} pick={pick} />
        </>
      )}
      <SfDrawer open={items} onClose={() => setItems(false)} title={<><Icon size={18} /> {name} · Items</>} sub={sub} test={`sg-items.${id}`}>
        {confirmEl}
        <SafeguardItems s={s} d={d} base={base} jobs={jobs} pick={pick} />
      </SfDrawer>
    </div>
  );
}

const productName = (d: Deployment) => PRODUCT_DEFS[d.channel]?.name ?? d.channel;

export function SafetySafeguards({ s }: { s: GameStateV2 }) {
  const staff = restrainDeployment(s, 'staff');
  const products = s.player.deployments.filter((d) => d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
  const jobs = useMemo(() => staffJobRows(s).filter((j) => j.running), [s, store.version]);
  const dv = useMemo(() => dangerView(s), [s, store.version]);
  const harmOf = (d: Deployment) => (d.channel === 'internal' ? Object.values(dv.lanes).reduce((a, r) => a + (r?.harmful ?? 0), 0) : dv.products[d.id]?.harmful ?? 0);
  const deps = [...(staff ? [staff] : []), ...products];
  const harms = deps.map(harmOf);
  const harmMax = Math.max(0, ...harms);
  const riskiest = deps[harms.indexOf(harmMax)]?.id;
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const isOpen = (d: Deployment) => openMap[d.id] ?? d.id === riskiest;
  return (
    <div className="sg" data-home="restrain">
      {deps.map((d) => (
        <DeploymentRow key={d.id} s={s} d={d} harm={harmOf(d)} harmMax={harmMax} open={isOpen(d)} toggle={() => setOpenMap({ ...openMap, [d.id]: !isOpen(d) })}
          name={d.channel === 'internal' ? 'Your AI staff' : productName(d)}
          sub={d.channel === 'internal' ? (jobs.length ? [...new Set(jobs.map((j) => j.model))].join(' · ') : 'no AI staff work yet') : `${versionById(s, d.versionId)?.name ?? 'no model'}${d.lineup?.length ? ` + ${d.lineup.length} smaller` : ''}`} />
      ))}
      <WatchFor />
      {!deps.length && <div className="sg-none">Nothing to safeguard yet: no AI staff work and no product live.</div>}
    </div>
  );
}
