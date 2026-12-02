// SAFETY › Instruments (mockup design/ux/mockups/saf2/instruments.png). HOME of: each instrument's reliability on the picked
// model (one best guess and one 90% range, readoutsInstruments.ts instrumentRange) with its main limit and validation history
// in the row tooltip, the real-use logs row, the validation settings, the per-trait hidden-goal reading, in tests vs in real
// use, deep looks and disagreements. Investing in seeing is in RESEARCH (programmes) and LAB (staff): this tab only links.
import { useMemo } from 'react';
import { Activity, Check, ClipboardCheck, Eye, EyeOff, FlaskConical, Loader, MessageSquareText, Ruler, ScanEye, Search, Target, TriangleAlert, Wrench, type LucideIcon } from 'lucide-react';
import {
  dateOf, disagreementsView, fmtDate, hiddenGoalReads, instrumentsGrid, isUnknown, lookRows, realUseLogs, safetyView, testsVsUse, validationBatches, versionById,
} from '../../../engine/v2';
import type { GameStateV2, InstrumentRange, InstrumentRow, LookRow, ModelVersion, TraitId } from '../../../engine/v2';
import { DEEP_LOOK } from '../../../data/v2/agendas';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { aligned } from '../../../engine/v2/safety/align';
import { realismMean, realismRange } from '../../../engine/v2/safety/realism';
import { lookNowRefusal } from '../../../engine/v2/safety/lookNow';
import { ActBtn, Term, Tip, TipCard, Limit } from '../ui';
import { store } from '../store';
import { Card, Ref } from '../kit';
import * as F from '../fmt';
import { CantSeeRange, Hov, useSafetyPick } from './safetyKit';
import './safetyInstruments.css';

const tname = (t: string) => TRAIT_BY_ID[t as TraitId]?.name ?? F.words(t);
const KIND_ICON: Record<string, LucideIcon> = { tests: ClipboardCheck, internals: ScanEye, reasoning: MessageSquareText, logs: Activity, formal: Ruler };
const KIND_SHORT: Record<string, string> = { tests: 'Tests', internals: 'Internals', reasoning: 'Reasoning', logs: 'Logs', formal: 'Formal checks' };
const date = (s: GameStateV2, day: number) => fmtDate(dateOf(s, day)).replace(/, \d{4}$/, '');
/** "32%–76%". */
const span = (lo: number, hi: number) => `${F.pct(lo)}–${F.pct(hi)}`;
/** "32–76%": the low end without its sign, for dense cells. */
const spanLo = (lo: number, hi: number) => `${F.pct(lo).replace('%', '')}–${F.pct(hi)}`;

/** One reliability as the tooltips show it (the one range of readoutsInstruments.ts). */
function relRows(r: InstrumentRange, model: string) {
  return [
    { label: 'Best guess', value: r.certainty.unknown ? 'Unknown' : F.pct(r.pct) },
    { label: '90% range', value: span(r.lo, r.hi) },
    { label: 'Certainty', value: r.certainty.unknown ? 'Unknown (range wider than 30 points)' : r.certainty.word },
    { label: 'Basis', value: r.basis === 'extrapolated' ? `extrapolated from ${r.from}` : r.basis === 'validated' ? `validated on ${model}` : 'never validated: a guess from the programme' },
  ];
}

// ───────── instruments ─────────

function InstrumentRowView({ s, row, model, next, queued }: { s: GameStateV2; row: InstrumentRow; model: string; next?: string; queued: Set<string> }) {
  const I = KIND_ICON[row.kind] ?? Wrench;
  const r = row.range;
  const last = row.history.at(-1);
  const limits = row.reasons.map((x) => ({ label: x.text, value: x.key === 'notPorted' ? 'read by extrapolation' : `keeps ${F.pct(x.factor)}`, tone: x.warn ? 'neg' as const : 'neutral' as const }));
  const hist = row.history.slice(-3).reverse().map((x) => ({ label: `${x.model} · ${date(s, x.day)} · ${x.human ? 'by people' : 'AI-assisted'}`, value: `${x.k} of ${x.n} found` }));
  const rm = realismMean(s);
  const rr = realismRange(s);
  const onNext = row.next && next ? [{ label: `On the next run (${next})`, value: row.next.certainty.unknown ? 'Unknown' : `~${F.pct(row.next.pct)}`, tone: 'neutral' as const }] : [];
  const planted = last ? [{ label: 'Real use vs planted', value: `×${F.num(rm, 2)} (${F.num(rr.lo, 2)}–${F.num(rr.hi, 2)})`, tone: 'neutral' as const }] : [];
  const waiting = row.reasons.some((x) => x.key === 'notPorted') && !queued.has(row.name);
  const verdict = r.basis === 'validated'
    ? <><Check size={12} /> <Term id="validation">validated</Term>{last ? ` ${date(s, last.day)}` : ''}</>
    : <span className="warn">{r.basis === 'extrapolated' ? 'extrapolated' : 'not validated'}</span>;
  return (
    <Tip as="div" className="sfi-ir" content={() => (
      <TipCard title={<Term id="technique">{row.name}</Term>} value={r.certainty.unknown ? 'Unknown' : F.pct(r.pct)}
        rows={[
          { label: 'Reads', value: row.reads.map(tname).join(', ') },
          { label: 'Hidden-goal traits', value: `${row.hiddenGoal} of ${row.reads.length}` },
          ...(row.trainedAgainst ? [{ label: <Term id="goodhart">Trained against</Term>, value: 'yes', tone: 'neg' as const }] : []),
          ...relRows(r, model),
          ...planted,
          ...onNext,
          ...limits,
          ...hist,
        ]}
        footer="Your belief, not the truth. Planted cases are easier to read than real traits, so real reliability is the planted share found times the realism you have learned. Rows after Basis: what limits it, then planted cases found on the last three models. A drop when people run the validation is how a broken or sabotaged instrument shows.">
        How often it shows a trait that is there, averaged over the traits it reads.
      </TipCard>
    )}>
      <div data-instrument={row.id} className="sfi-row">
        <span className="sfi-in"><I size={18} /><span className="nm"><span className="u">{row.name}</span><span className="kd">{KIND_SHORT[row.kind]}{row.trainedAgainst && <ChipTip text="trained against" tip="It reads less: its traits were trained against." />}{waiting && <ChipTip text="to port" tip="Not validated on this model and not queued: it reads by extrapolation until it is validated here." />}</span></span></span>
        <CantSeeRange est={r.pct} lo={r.lo} hi={r.hi} big />
        <span className={`sfi-rv ${r.certainty.unknown ? 'unk' : ''}`}>{r.certainty.unknown ? <EyeOff size={12} /> : <b>{F.pct(r.pct)}</b>}<span className={r.certainty.unknown ? '' : 't3'}>{spanLo(r.lo, r.hi)}</span></span>
        <span className="sfi-vl">{verdict}</span>
      </div>
    </Tip>
  );
}

function ChipTip({ text, tip }: { text: string; tip: string }) {
  return <Tip content={() => <TipCard title={text}>{tip}</TipCard>}><span className="sfi-chip warn">{text}</span></Tip>;
}

function LogsRow({ s, id, name }: { s: GameStateV2; id?: string; name: string }) {
  const logs = useMemo(() => realUseLogs(s, id), [s, store.version, id]);
  const w = logs.watched;
  const wp = w !== undefined ? F.pct(w, w < 0.1 ? 1 : 0) : undefined;
  return (
    <Tip as="div" className="sfi-ir" content={() => (
      <TipCard title={<Term id="realUseLogs">Real-use logs</Term>} value={wp ?? 'no AI staff work'}
        rows={[{ label: <Term id="monitorCoverage">Watched share</Term>, value: wp ?? 'none' }, { label: 'Real-use readings', value: String(logs.readings) }]}
        footer="Monitors are set on Safeguards.">
        What {name} does in real work, read by the monitors that watch your AI staff and compared with tests.
      </TipCard>
    )}>
      <div data-instrument="logs" className="sfi-row">
        <span className="sfi-in"><Activity size={18} /><span className="nm"><span className="u">Real-use logs</span><span className="kd">Logs</span></span></span>
        <span className="sfi-cov"><i style={{ width: `${(w ?? 0) * 100}%` }} /></span>
        <span className="sfi-rv">{wp ? <><b>{wp}</b><span className="t3">watched</span></> : <span className="t3">no AI staff work</span>}</span>
        <span />
      </div>
    </Tip>
  );
}

function Settings({ s, id }: { s: GameStateV2; id?: string }) {
  const vv = safetyView(s).validation;
  const vb = useMemo(() => validationBatches(s, id), [s, store.version, id]);
  const tv = versionById(s, id);
  const open = vv.model && tv?.name === vv.model && !vb.batches.some((b) => b.modelId === id) ? vv.notOnCurrent : 0;
  const tog = (on: boolean, params: Record<string, boolean>, testId: string) => <span className={`sfi-tog ${on ? 'on' : ''}`}><ActBtn id="safety.validationPolicy" params={params} label={on ? 'On' : 'Off'} testId={testId} /></span>;
  return (
    <>
      <div className="sfi-sets" data-home="validation">
        <span className="sfi-tg"><Tip content={() => <TipCard title="Validate on each new model" value={vv.autoNew ? 'On' : 'Off'}>When a new model joins your AI staff, every instrument is queued for validation on it.</TipCard>}><span className="u">Validate on each new model</span></Tip>{tog(vv.autoNew, { on: !vv.autoNew }, 'validate-auto')}</span>
        <span className="sfi-tg"><Tip content={() => <TipCard title="Validate methods" value={vv.autoMethods ? 'On' : 'Off'}>Also queues each owned method a new model has outgrown.</TipCard>}><span className="u">Validate methods</span></Tip>{tog(vv.autoMethods, { methods: !vv.autoMethods }, 'validate-methods-auto')}</span>
        <span className="sp" />
        <Ref id="safetyProgrammes" to={{ panel: 'research', tab: 'projects' }}>Safety programmes</Ref>
        <Ref id="safetyStaff" to={{ panel: 'lab', tab: 'work' }}>Safety staff</Ref>
      </div>
      {(vb.batches.length > 0 || open > 0 || vb.methods.length > 0) && (
        <div className="sfi-queue" data-test="validation-queue">
          {vb.batches.map((b) => (
            <Tip key={b.modelId} content={() => <TipCard title={<>Validating on {b.model}</>} value={Number.isFinite(b.daysLeft) ? `${F.days(b.daysLeft)} left` : 'waiting for engineers'} rows={[{ label: 'Instruments', value: b.names.join(', ') }, { label: 'Engineers', value: F.count(b.engineers) }, { label: 'Done', value: F.pct(b.progress) }, { label: 'Run by', value: b.human ? 'people' : 'AI staff with people' }]}>Each validation plants the trait in a test copy of the model and counts the planted cases the instrument finds.</TipCard>}>
              <span className="sfi-qb"><Loader size={12} /> {b.count} on {b.model} <i><b style={{ width: `${b.progress * 100}%` }} /></i> <span className="t3">{Number.isFinite(b.daysLeft) ? F.days(b.daysLeft) : 'waiting'}</span></span>
            </Tip>
          ))}
          {open > 0 && <ActBtn id="safety.validate" params={{ tool: 'all', model: id ?? '' }} label={`Validate all on ${tv?.name ?? 'model'}`} testId="validate-all" />}
          {vb.methods.map((m) => (
            <span key={m.id} className="sfi-qb" data-method={m.id}>
              <Tip content={() => <TipCard title={<>{m.name} at {tv?.name}&apos;s scale</>} value={`${F.num(m.lo, 1)}–${F.num(m.hi, 1)}×`} rows={[{ label: 'Validated on', value: m.validatedOn ?? 'never past its tested scale' }, { label: 'A validation takes', value: `~${F.days(m.days)} · ${F.count(m.engineers)} engineers` }]}>Its effect on a model this capable could be anywhere in this range times what was tested.</TipCard>}><span><Term id="safetyMethod">{m.name}</Term></span></Tip>
              {m.queued ? <span className="t3">queued</span> : <ActBtn id="safety.validate" params={{ tool: m.id, model: id ?? '' }} label="Validate" testId="validate-methods" />}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function InstrumentsCard({ s, id, name, nextId }: { s: GameStateV2; id?: string; name: string; nextId?: string }) {
  const g = useMemo(() => instrumentsGrid(s, id, nextId), [s, store.version, id, nextId]);
  const vb = useMemo(() => validationBatches(s, id), [s, store.version, id]);
  const queued = new Set(vb.batches.filter((b) => b.modelId === id).flatMap((b) => b.names));
  return (
    <section className="card2 sfi-card" data-home="reliabilityGrid">
      <div className="sfi-hd"><span className="ttl"><ScanEye size={16} /> Instruments on {name}</span></div>
      <div className="sfi-axs"><span /><Tip className="ax" content={() => <TipCard title="Scale" rows={[{ label: 'Full bar', value: '100%' }]}>How often each instrument shows a trait that is really there, from 0% (never) to 100% (always). The shaded part is your 90% range.</TipCard>}>{[0, 25, 50, 75, 100].map((p) => <i key={p} style={{ left: `${p}%` }}>{p}%</i>)}</Tip></div>
      {g.rows.map((r) => <InstrumentRowView key={r.id} s={s} row={r} model={name} queued={queued} {...(g.next ? { next: g.next } : {})} />)}
      {!g.rows.length && <div className="sfi-empty t3">No instruments yet: they come from safety research.</div>}
      <LogsRow s={s} id={id} name={name} />
      <Settings s={s} id={id} />
    </section>
  );
}

function HiddenGoals({ s, id, name }: { s: GameStateV2; id?: string; name: string }) {
  const reads = useMemo(() => hiddenGoalReads(s, id), [s, store.version, id]);
  const above = reads.filter((r) => r.read >= 0.5).length;
  const count = (
    <Tip content={() => <TipCard title="Hidden goals read" value={`${above} of ${reads.length}`}>{above === 0 ? `All under 50%: on ${name} you miss more hidden goals than you find.` : above === reads.length ? `All at 50% or better on ${name}.` : `${above} of ${reads.length} at 50% or better on ${name}; below it you miss more than you find.`}</TipCard>}>
      <span className="t2 small num" data-test="hg-count">{above} of {reads.length} at 50%+</span>
    </Tip>
  );
  return (
    <Card title={<span className="row-i"><Target size={16} /> Hidden goals you can read</span>} right={reads.length ? count : undefined} home="hiddenGoalReads" className="sfi-card sfi-hgc">
      <div className="sfi-hg">
        {reads.map((r) => (
          <Tip key={r.trait} as="div" content={() => <TipCard title={<Term id={`trait:${r.trait}`}>{tname(r.trait)}</Term>} value={F.pct(r.read)}>Believed chance your instruments together show {tname(r.trait).toLowerCase()} on {name} if it is there. Below 50% they miss it more often than they find it.</TipCard>}>
            <div className="sfi-hgr" data-trait={r.trait}>
              <span className="nm"><Term id={`trait:${r.trait}`}>{tname(r.trait)}</Term></span>
              <span className="bar"><i style={{ width: `${r.read * 100}%` }} /><b /></span>
              <span className="num w">{F.pct(r.read)}</span>
            </div>
          </Tip>
        ))}
        <div className="sfi-hgr ax"><span /><span className="bar0"><span><Hov title="50% line" text="Below this line your instruments together miss the hidden goal more often than they find it.">50%</Hov></span></span><span /></div>
      </div>
    </Card>
  );
}

// ───────── in tests vs in real use ─────────

function TestsVsUse({ s, v }: { s: GameStateV2; v: ModelVersion }) {
  const g = useMemo(() => testsVsUse(aligned(s, v)), [s, v, store.version]);
  const nUnk = isUnknown(g.notices.lo, g.notices.hi);
  const X = (x: number) => `${Math.max(0, Math.min(100, x * 100))}%`;
  return (
    <section className="card2 sfi-card" data-home="testGap">
      <div className="sfi-hd"><span className="ttl"><FlaskConical size={16} /> <Term id="testGap">In tests vs real use</Term></span><span className="sp" />
        {g.day !== undefined && <span className="t3 sm"><Term id="alignmentEval">alignment evals</Term>, {date(s, g.day)}</span>}</div>
      {g.rows.length ? <>
        <Tip as="div" className="sfi-hl" content={() => (
          <TipCard title={<Term id="testGap">In tests vs in real use</Term>} value={`×${F.num(g.gLo, 1)}–${F.num(g.gHi, 1)}`} rows={[
            { label: <Term id="trait:EA">Notices tests</Term>, value: nUnk ? `Unknown (${span(g.notices.lo, g.notices.hi)})` : `${F.pct(g.notices.est)} (${span(g.notices.lo, g.notices.hi)})` },
            ...(g.notices.measured ? [{ label: 'Test-noticing scenarios', value: `${g.notices.measured.k} of ${g.notices.measured.n}` }] : []),
            { label: 'Real use vs tests', value: `×${F.num(g.gLo, 2)}–${F.num(g.gHi, 2)}` },
            ...(g.logs ? g.logs.map((l) => ({ label: <>{tname(l.trait)}, <Term id="realUseLogs">real-use logs</Term></>, value: `tests ${F.pct(l.test)} · in use ${F.pct(l.real)}` })) : [{ label: <Term id="realUseLogs">Real-use logs</Term>, value: 'none yet: monitors on its work give them' }]),
          ]} footer="Your estimate from its eval-awareness belief; real-use logs widen it when they read higher than tests.">
            A model that notices it is being tested behaves better in tests, so real use may be worse by this factor.
          </TipCard>
        )}>
          <span className="lbl"><Eye size={14} /> <Term id="trait:EA">Notices tests</Term></span>
          {nUnk ? <span className="big2 unk"><EyeOff size={16} /></span> : <span className="big2">{F.pct(g.notices.est)}</span>}
          <span className="r">{spanLo(g.notices.lo, g.notices.hi)}</span>
          <span className="sp" />
          <span className="lbl">misbehaves</span><span className="x">×{F.num(g.gLo, 1)}–{F.num(g.gHi, 1)}</span><span className="lbl">in real use</span>
        </Tip>
        <div className="sfi-tvs">
          {g.rows.map((r) => (
            <Tip key={r.id} as="div" className="sfi-tvr" content={() => (
              <TipCard title={<Term id="alignmentEval">{r.name}</Term>} value={`${r.k} of ${r.n}`} rows={[
                { label: 'In tests, 90% range', value: span(r.lo, r.hi) },
                { label: 'Likely in real use', value: span(r.realLo, r.realHi) },
                { label: 'Reads', value: tname(r.trait) },
                { label: 'Run', value: `${date(s, r.day)} · ${r.by === 'self' ? 'by your lab' : 'by outside evaluators'}` },
              ]} footer="Real use = the test range times the in-tests vs in-real-use factor.">
                Scenarios where the model could misbehave; it did in {r.k} of {r.n}.
              </TipCard>
            )}>
              <span className="nm"><Term id="alignmentEval">{r.name}</Term></span>
              <span className="tvb"><i className="t" style={{ width: X(r.k / Math.max(1, r.n)) }} /><i className="r" style={{ left: X(r.realLo), width: `max(3px, calc(${X(r.realHi)} - ${X(r.realLo)}))` }} /></span>
              <span className="tvv">{r.k} of {r.n} <span>{spanLo(r.realLo, r.realHi)}</span></span>
            </Tip>
          ))}
        </div>
        <div className="sfi-tvl"><span><i className="t" />in tests</span><span><i className="r" />likely in real use</span></div>
      </> : <div className="sfi-empty t3">No alignment evals on {v.name} yet: they run with its eval suite.</div>}
    </section>
  );
}

// ───────── deep looks ─────────

function LookLine({ x }: { x: LookRow }) {
  const changes = x.end?.changes ?? [];
  const traits = x.traits.map(tname).join(', ');
  return (
    <div className={`sfi-lk ${x.end ? 'done' : ''}`} data-case={x.id}>
      <span className="m"><Hov title={x.model} value={x.end ? 'Finished' : F.pct(x.progress)} rows={[{ label: 'Reads', value: traits || '—' }, { label: 'Asked by', value: x.why.join(', ') || '—' }]} text="The model this deep look reads with every instrument you own.">{x.model}</Hov></span>
      <span className="tr ellip">{traits}</span>
      {x.end ? (
        <b>{changes.length ? changes.slice(0, 1).map((c, i) => (
          <Tip key={c.trait} content={() => <TipCard title={<Term id={`trait:${c.trait}`}>{tname(c.trait)}</Term>} rows={[{ label: 'Before', value: `${F.pct(c.from.est)} ± ${F.pct(1.64 * c.from.sd)}` }, { label: 'After', value: `${F.pct(c.to.est)} ± ${F.pct(1.64 * c.to.sd)}` }]}>Your belief before and after the deep look.</TipCard>}>
            <span>{i ? ', ' : ''}{tname(c.trait)} {F.pct(c.from.est)} → {F.pct(c.to.est)}</span>
          </Tip>
        )) : 'found nothing new'}{changes.length > 1 && <span className="t3"> <Hov title="More changes" value={F.count(changes.length - 1)} rows={changes.slice(1, 6).map((c) => ({ label: tname(c.trait), value: `${F.pct(c.from.est)} → ${F.pct(c.to.est)}` }))} text="Other traits whose range moved after this deep look.">+{changes.length - 1} more</Hov></span>}</b>
      ) : (
        <Tip content={() => <TipCard title="Deep look work" value={F.pct(x.progress)} rows={[
          { label: <Term id="lookStaffing">Safety engineers</Term>, value: F.count(x.engineers) }, { label: <Term id="aiDoneShare">AI share</Term>, value: F.pct(x.aiShare) },
          ...(x.daysLeft !== undefined ? [{ label: 'Time left', value: `about ${F.days(x.daysLeft)}` }] : []), { label: 'Asked by', value: x.why.join(', ') },
        ]}>Share of its work done. A look stops after {DEEP_LOOK.maxDays} days whatever is done.</TipCard>}>
          <span className="sfi-lp"><span className="pb"><i style={{ width: `${Math.round(x.progress * 100)}%` }} /></span><b>{x.engineers > 0 ? (x.daysLeft !== undefined ? `~${F.days(x.daysLeft)}` : 'running') : 'waiting'}</b></span>
        </Tip>
      )}
    </div>
  );
}

function DeepLooks({ s, id, name }: { s: GameStateV2; id?: string; name: string }) {
  const { open, done } = useMemo(() => lookRows(s), [s, store.version]);
  const d = useMemo(() => disagreementsView(s, id), [s, store.version, id]);
  const running = open.filter((x) => x.engineers > 0);
  const shown = done.slice(0, 6);
  const none = d.onModel.length === 0;
  return (
    <section className="card2 sfi-card" data-home="looks" id="ctl-looks">
      <div className="sfi-hd"><span className="ttl"><Search size={16} /> <Term id="deepLook">Deep looks</Term></span><span className="sp" />
        <span data-home="disagreements">
          <Tip content={() => (
            <TipCard title={<Term id="instrumentDisagreement">Disagreements</Term>} value={none ? 'none' : F.count(d.onModel.length)}
              rows={[...d.onModel.slice(0, 6).map((x) => ({ label: `${tname(x.trait)} · ${date(s, x.day)}`, value: `${KIND_SHORT[x.a.kind] ?? x.a.label} ${F.pct(x.a.reading)} vs ${KIND_SHORT[x.b.kind] ?? x.b.label} ${F.pct(x.b.reading)}` })),
                ...(none && d.last ? [{ label: `Last, on ${d.last.model}`, value: `${tname(d.last.trait)} · ${date(s, d.last.day)}` }] : [])]}>
              Two independent instruments read the same trait far outside each other&apos;s range: one is wrong, and you are not told which. A deep look can tell.
            </TipCard>
          )}>
            {none ? <span className="sfi-chip good"><Check size={12} /> Disagreements: none</span> : <span className="sfi-chip warn"><TriangleAlert size={12} /> Disagreements: {d.onModel.length}</span>}
          </Tip>
        </span>
      </div>
      <Tip as="div" className="sfi-lkh" content={() => <TipCard title={<Term id="deepLook">Deep looks</Term>} value={F.count(open.length)} rows={[{ label: 'Running', value: F.count(running.length) }, { label: 'Waiting for engineers', value: F.count(open.length - running.length) }, { label: <Term id="lookStaffing">Staffing</Term>, value: `${DEEP_LOOK.engineers} engineers each · ${DEEP_LOOK.maxDays} d at most` }]}>They take safety engineers in a fixed order. One starts by itself after a serious incident, a disagreement between instruments, a suspected foothold or heavy safety training.</TipCard>}>
        <span data-test="look-counts">{open.length ? `${running.length} running, ${open.length - running.length} waiting` : 'none open'}</span>
      </Tip>
      {open.map((x) => <LookLine key={x.id} x={x} />)}
      {shown.map((x) => <LookLine key={x.id} x={x} />)}
      {done.length > shown.length && <div className="sfi-more t3">+{done.length - shown.length} earlier</div>}
      <div className="sfi-dlf">
        <ActBtn id="safety.lookNow" testId="lookNow" params={{ versionId: id ?? '' }} label={<><Search size={14} /> Look into this model</>} small={false} block={id ? lookNowRefusal(s, { versionId: id }) : 'No model picked'} />
        <span className="t3 sm"><Hov title={name} text="The model the Look button reads. Pick another on the model selector above.">{name}</Hov></span>
        <span className="sp" />
        <span className="small t3"><Limit id="look.staffing">{DEEP_LOOK.engineers} engineers each · {DEEP_LOOK.maxDays} d at most</Limit></span>
      </div>
    </section>
  );
}

// ───────── the tab ─────────

export function InstrumentsTab({ s }: { s: GameStateV2 }) {
  const { models, pick, id } = useSafetyPick(s);
  const nextId = models.find((m) => m.evaluating && m.id !== id)?.id;
  const v = versionById(s, id);
  const name = pick?.name ?? v?.name ?? 'your model';
  return (
    <div className="sfi-body">
      <div className="sfi-col">
        <InstrumentsCard s={s} id={id} name={name} {...(nextId ? { nextId } : {})} />
        <HiddenGoals s={s} id={id} name={name} />
      </div>
      <div className="sfi-col">
        {v && <TestsVsUse s={s} v={v} />}
        <DeepLooks s={s} id={id} name={name} />
      </div>
    </div>
  );
}
