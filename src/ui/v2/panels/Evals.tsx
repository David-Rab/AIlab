// Models › Evals (model v3 D8; design/archive/notes/D8.md): evaluations as work. Home of the standing eval policy's cost and
// re-run rule (evalPolicyView), the eval queue (evalQueueView: progress, finish date, what binds), the order controls
// (depth pick, evaluator, previewed cost: the runEvals preview) and each version's measurement quality (evalMeasureView:
// band, suites, last suite's depth and date, next policy re-run). L1: the queue and the measurement bands. L2: the
// policy row and the order card. L3: tooltips (work left per part, depth trade-offs, the band's arithmetic).
// The gate itself is a safety policy (Safety › Policies, linked); the research engineers' evaluations need lives on
// Lab › AI staff & needs (linked). The measured level's home stays the model card; here it is drawn as a band only.
import { ListChecks } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { skillMarksOf, alignmentEvalView, dateOf, evalDepthView, evalMeasureView, evalPolicyView, evalQueueView, fmtDate, versionById } from '../../../engine/v2';
import type { EvalDepthRow, EvalMeasureRow, EvalTaskView, GameStateV2, ModelVersion } from '../../../engine/v2';
import { EVAL_DEPTHS } from '../../../data/v2/evals';
import { store } from '../store';
import { ActBtn, Meter, Seg, Term, Tip, TipCard } from '../ui';
import { Card, effX, Ref, VARIANT_WORD } from '../kit';
import * as F from '../fmt';
import { ICON } from '../icons';
import { SkillHead, SkillTrack, rulerHi, standing } from './SkillBars';
import './evals.css';
import { aligned } from '../../../engine/v2/safety/align';

type Depth = EvalTaskView['depth'];
type By = EvalTaskView['by'];
/** store.tab key of the order card's depth pick. */
export const DEPTH_KEY = 'models.evalDepth';
/** Open Models › Evals at the queue (the "evaluating" chips and the version cards link here). */
export function openEvalQueue(versionId?: string) {
  if (versionId) store.select({ versionId });
  store.goto('models', { tab: 'evals', anchor: 'evalQueue' });
}

const BY: Record<By, { label: string; short: string; btn: string; icon: LucideIcon; term?: string }> = {
  self: { label: 'Own evals', short: 'own', btn: 'Own evals', icon: ICON.you },
  evalGov: { label: 'Government evaluators', short: 'gov', btn: 'Government evaluators', icon: ICON.evalGov, term: 'evalGov' },
  evalIndep: { label: 'Independent evaluators', short: 'independent', btn: 'Independent', icon: ICON.evalIndep, term: 'evalIndep' },
};
const WHY: Record<EvalTaskView['why'], { label: string; tone: string; body: string }> = {
  release: { label: 'release', tone: 'warn', body: 'Your Safety framework holds the model in testing until these evals are done.' },
  order: { label: 'order', tone: '', body: 'You ordered these evals.' },
  policy: { label: 'policy', tone: '', body: 'Re-test when: a model you keep measured is re-tested. Blocks nothing.' },
};
const BIND: Record<EvalTaskView['binds'], { label: string; icon: LucideIcon }> = {
  researchEngineers: { label: 'research engineers', icon: ICON.roleRE },
  engineers: { label: 'engineers', icon: ICON.roleEng },
  compute: { label: 'compute', icon: ICON.compute },
};
/** Team-weeks: 0.04, 0.20, 1.5. */
const tw = (x: number) => (x < 1 ? x.toFixed(2) : x.toFixed(1));
const band = (x: number) => `± ${x.toFixed(2)} levels`;
const finish = (s: GameStateV2, d: number) => (Number.isFinite(d) ? fmtDate(dateOf(s, s.time.day + d)) : 'stalled');
const daysTxt = (d: number) => (Number.isFinite(d) ? F.days(d) : '∞');

export function Evals({ s, v }: { s: GameStateV2; v?: ModelVersion }) {
  const q = evalQueueView(s);
  const rows = evalMeasureView(s);
  return (
    <div className="ev" data-test="evals">
      <PolicyCard s={s} />
      <div className="ev-mid">
        <div className="ev-left">
          <QueueCard s={s} q={q} />
          <MeasureCard s={s} rows={rows} sel={v?.id} />
          {v && <AlignCard s={s} v={v} />}
        </div>
        <OrderCard s={s} v={v} />
      </div>
    </div>
  );
}

// ───────── policy ─────────
function PolicyCard({ s }: { s: GameStateV2 }) {
  const p = evalPolicyView(s);
  const fw = s.player.safety.framework;
  const gate = fw.evalDepth;
  const auto = !!s.player.policies.autoEvaluate;
  const c = p.perSuite;
  const D = EVAL_DEPTHS[p.depth];
  return (
    <Card title={<span className="row-i"><ListChecks size={15} /><Term id="evals">Eval policy</Term></span>} home="evalPolicy" className="ev-pol">
      <div className="ev-pol-row" data-test="eval-policy">
        <Tip content={() => <TipCard title={<Term id="safetyFramework">Evals before release</Term>} value={gate === 'none' ? 'off' : D.label} rows={[
          { label: 'Before release', value: gate === 'none' ? 'none (ready at once)' : `${D.label}${fw.evaluator !== 'none' ? ' + external' : ''}` },
          { label: 'Re-tests', value: D.label },
        ]} footer="Set in your Safety framework (Safety › Policies).">The depth of evals your Safety framework asks of a new model before release, and of re-tests (basic when it asks for none).</TipCard>}>
          <span className="ev-pol-item" data-test="eval-policy-depth"><span className="tip-cap"><Term id="safetyFramework">Before release</Term></span><b>{gate === 'none' ? 'off' : D.label}</b>{fw.evaluator !== 'none' && <span className="dim small">+ external</span>}</span>
        </Tip>
        <Ref id="safetyFramework" to={{ panel: 'safety', tab: 'framework', anchor: 'framework' }}>Safety</Ref>
        <span className="ev-sep" />
        <ActBtn id="products.policy" testId="products.policy.autoEvaluate" params={{ autoEvaluate: !auto }}
          label={<span className="psw"><span className={`sw ${auto ? 'on' : ''}`}><i /></span><Term id="autoEvaluate">Auto-evaluate</Term></span>} />
        <Tip content={() => <TipCard title={<Term id="autoEvaluate">Re-test when</Term>} value={auto ? 'on' : 'off'} rows={[
          { label: 'Every', value: `${p.reevalDays} days after the last evals` },
          { label: 'Or after a change of', value: `${effX(p.reevalDG)} effective compute` },
          { label: 'Depth', value: D.label },
        ]}>Which models: every model your AI staff run on and continual learning.</TipCard>}>
          <span className={`ev-pol-item ${auto ? '' : 'dim'}`} data-test="eval-rerun"><span className="tip-cap"><Term id="autoEvaluate">Re-test when</Term></span><span className="small">every {p.reevalDays} days or after a big change</span></span>
        </Tip>
        <span className="ev-sep" />
        {c ? (
          <Tip content={() => <TipCard title={`${D.label} evals on your AI staff's model`} rows={[
            { label: <Term id="roleRE">Research engineers</Term>, value: `${tw(c.reTW)} team-weeks` },
            { label: <Term id="roleEng">Engineers</Term>, value: `${tw(c.engTW)} team-weeks` },
            { label: <Term id="h100e">Inference compute</Term>, value: `${F.count(c.h100eDays)} H100e-days` },
            { label: 'Rollouts', value: F.count(c.rollouts) },
            { label: 'Tokens', value: F.count(c.tokens) },
          ]} footer="Each re-test and each release round at this depth costs about this (compute grows with the model's serving cost).">Work of one round of evals at this depth.</TipCard>}>
            <span className="ev-cost" data-test="eval-policy-cost">
              <span className="tip-cap">Per round</span>
              <span className="row-i"><ICON.roleRE size={13} /><b className="num">{tw(c.reTW)}</b><span className="dim small">research-engineer team-weeks</span></span>
              <span className="row-i"><ICON.roleEng size={13} /><b className="num">{tw(c.engTW)}</b><span className="dim small">engineer team-weeks</span></span>
              <span className="row-i"><ICON.compute size={13} /><b className="num">{F.count(c.h100eDays)}</b><span className="dim small">H100e-days</span></span>
            </span>
          </Tip>
        ) : <span className="dim small">no internal model to price</span>}
        <span className="sp" />
        <Tip content={() => <TipCard title="Evaluation work so far" rows={[
          { label: 'Rounds run', value: F.count(p.spent?.suites ?? 0) },
          { label: 'Research-engineer team-weeks', value: tw(p.spent?.reTW ?? 0) },
          { label: 'Engineer team-weeks', value: tw(p.spent?.engTW ?? 0) },
          { label: 'H100e-days', value: F.count(p.spent?.h100eDays ?? 0) },
        ]} footer={<>Research engineers on evals today are set on <Ref id="reNeeds" to={{ panel: 'lab', tab: 'work' }}>AI staff & needs</Ref> (the Evals need).</>}>All eval rounds finished since the start.</TipCard>}>
          <span className="ev-pol-item" data-test="eval-spent"><span className="tip-cap">Run so far</span><b className="num">{F.count(p.spent?.suites ?? 0)}</b><span className="dim small">rounds</span></span>
        </Tip>
        <Ref id="reNeeds" to={{ panel: 'lab', tab: 'work' }}>Work</Ref>
      </div>
    </Card>
  );
}

// ───────── queue ─────────
function QueueCard({ s, q }: { s: GameStateV2; q: EvalTaskView[] }) {
  return (
    <Card title={<Term id="evalQueue">Eval queue</Term>} home="evalQueue" id="ctl-evalQueue" className="ev-q"
      sub={q.length ? `${q.length} round${q.length > 1 ? 's' : ''}` : undefined}>
      {q.length === 0 && <div className="dim small ev-empty" data-test="eval-queue-empty">Nothing queued. Release evals, your orders and re-tests appear here.</div>}
      {q.length > 0 && (
        <div className="ev-qgrid" data-test="eval-queue">
          <span className="ch">Model</span><span className="ch"><Term id="evalDepth">Depth</Term></span><span className="ch">By</span><span className="ch">Why</span>
          <span className="ch">Progress</span><span className="ch">Done</span><span className="ch"><Term id="bottleneck">Waits for</Term></span>
          {q.map((t) => <QueueRow key={t.id} s={s} t={t} />)}
        </div>
      )}
    </Card>
  );
}
function QueueRow({ s, t }: { s: GameStateV2; t: EvalTaskView }) {
  const by = BY[t.by];
  const why = WHY[t.why];
  const bind = BIND[t.waiting ?? t.binds];
  const stalled = !Number.isFinite(t.etaDays);
  const workTip = () => (
    <TipCard title={`${t.name} · ${EVAL_DEPTHS[t.depth].label.toLowerCase()} evals`} value={`${F.pct(t.progress)} done`} rows={[
      ...(t.by === 'self' ? [{ label: <Term id="roleRE">Research engineers</Term>, value: `${tw((1 - t.progress) * t.reTW)} of ${tw(t.reTW)} team-weeks left · ${daysTxt(t.reDays)}` }]
        : [{ label: by.label, value: `their own staff · ${daysTxt(t.reDays)}` }]),
      { label: <Term id="roleEng">Engineers</Term>, value: t.engDays > 0 ? `${tw(t.engTW)} team-weeks on the build queue · ${daysTxt(t.engDays)}` : 'set up' },
      { label: <Term id="h100e">Compute</Term>, value: `${F.count((1 - t.progress) * t.h100eDays)} of ${F.count(t.h100eDays)} H100e-days left · ${daysTxt(t.computeDays)}` },
      ...(t.by === 'self' ? [{ label: 'Research engineers on it', value: `${F.num(t.reNow, 2)} of ${F.num(t.reMax, 2)} teams it asks for` }, { label: <Term id="aiDoneShare">AI share</Term>, value: F.pct(t.aiShare) }] : []),
      ...(() => { const j = versionById(s, t.versionId)?.evals.suiteJob; return j ? [{ label: <Term id="expectedObserved">Last evals: expected vs observed</Term>, value: `${F.pct(j.expected)} believed misbehaviour · ${F.pct(j.observed ?? 0)} in test scenarios` }] : []; })(),
    ]} footer="The slowest part sets the finish date. Staff on the Evals need go to rounds in queue order.">Work left on these evals at today&apos;s rates.</TipCard>
  );
  return (
    <div className="ev-qline" data-eval={t.id} data-version={t.versionId} data-why={t.why} data-by={t.by} data-depth={t.depth}>
      <button className="ev-name" onClick={() => store.select({ versionId: t.versionId })} title="">{t.name}</button>
      <Tip content={() => <TipCard title={<Term id="evalDepth">{EVAL_DEPTHS[t.depth].label}</Term>} value={`${EVAL_DEPTHS[t.depth].rollouts} rollouts / benchmark`} />}><span className="chip-mini">{EVAL_DEPTHS[t.depth].label.toLowerCase()}</span></Tip>
      <Tip content={() => <TipCard title={by.term ? <Term id={by.term}>{by.label}</Term> : by.label}>{t.by === 'self' ? 'Your research engineers run it.' : 'Their own staff run it; you give engineer support and compute.'}</TipCard>}><span className="row-i small"><by.icon size={12} />{by.short}</span></Tip>
      <Tip content={() => <TipCard title={`Why: ${why.label}`}>{why.body}</TipCard>}><span className={`tag2 ${why.tone}`} data-test="eval-why">{why.label}</span></Tip>
      <Tip content={workTip}><span className="row-i ev-prog"><Meter value={t.progress} max={1} width={90} color={t.waiting ? 'var(--text-3)' : 'var(--accent)'} /><span className="num small" data-test="eval-progress">{F.pct(t.progress)}</span></span></Tip>
      <Tip content={workTip}><span className={`num small ${stalled ? 'tone-neg' : ''}`} data-test="eval-eta" data-eta={Number.isFinite(t.etaDays) ? t.etaDays : -1}>{finish(s, t.etaDays)}{!stalled && <span className="dim"> · {F.days(t.etaDays)}</span>}</span></Tip>
      <Tip content={workTip}><span className={`row-i small ${t.waiting ? 'tone-warn' : 'dim'}`} data-test="eval-binds" data-binds={t.waiting ?? t.binds}><bind.icon size={12} />{t.waiting ? `waits for ${bind.label}` : bind.label}</span></Tip>
    </div>
  );
}

// ───────── alignment evals (SR-07) ─────────
const pr = (lo: number, hi: number) => `${F.pct(lo)}–${F.pct(hi)}`;
/** Alignment-eval results of the selected version: k of n test scenarios with the 90% interval (evidence on beliefs),
 *  the believed real-use band and the test-vs-real gap. Reads measured records and beliefs only. */
function AlignCard({ s, v }: { s: GameStateV2; v: ModelVersion }) {
  const { rows, gap } = alignmentEvalView(aligned(s, v));
  const gapTip = () => (
    <TipCard title={<Term id="testGap">In tests · In real use</Term>} value={`×${F.num(gap.gLo, 2)}–${F.num(gap.gHi, 2)}`} rows={[
      { label: <Term id="evalaware">Believed eval awareness</Term>, value: pr(gap.eaLo, gap.eaHi) },
      ...(gap.measured ? [{ label: 'Eval-awareness eval', value: `${gap.measured.k} of ${gap.measured.n} scenarios · ${pr(gap.measured.lo, gap.measured.hi)}` }] : []),
      ...(gap.logs ?? []).map((l) => ({ label: `${l.trait}: real-use reading vs test`, value: `${F.pct(l.real)} vs ${F.pct(l.test)} (×${F.num(l.ratio, 2)})` })),
    ]} footer="A model that notices it is being tested behaves better in tests. The range comes from your belief about how much it notices, and widens when monitor logs or deep looks read more than the tests.">How much behaviour in tests may understate behaviour in real use.</TipCard>
  );
  return (
    <Card title={<span><Term id="alignmentEval">Alignment evals</Term> <span className="dim">· {v.name}</span></span>} home="evalAlign" className="ev-al"
      sub={<Tip content={gapTip}><span className="small dim" data-test="test-gap">tests may understate real use ×{F.num(gap.gLo, 2)}–{F.num(gap.gHi, 2)} (believed)</span></Tip>}>
      {!rows.length ? <div className="dim small ev-empty">No alignment evals run on this model yet.</div> : (
        <div className="ev-algrid">
          <span className="ch">Eval</span><span className="ch r">In tests</span><span className="ch r">Range</span><span className="ch r">In real use (believed)</span>
          {rows.map((r) => (
            <Tip key={r.id} content={() => <TipCard title={r.name} value={`${r.k} of ${r.n}`} rows={[
              { label: 'Scenarios with the behaviour', value: `${r.k} of ${r.n} · ${fmtDate(dateOf(s, r.day))}` },
              { label: 'Range', value: pr(r.lo, r.hi) },
              { label: 'In real use (believed)', value: r.hidden ? `${pr(r.realLo, r.realHi)} (test range, widened for awareness)` : `${pr(r.realLo, r.realHi)} (awareness does not hide this)` },
            ]} footer="Each result is one piece of evidence on the traits it reads; your beliefs move only through it.">Test scenarios, not real use.</TipCard>}>
              <span className="ev-alline" data-align={r.id} data-k={r.k} data-n={r.n}>
                <span>{r.name}</span><span className="num r">{r.k} / {r.n}</span><span className="num r dim">{pr(r.lo, r.hi)}</span><span className="num r">{pr(r.realLo, r.realHi)}</span>
              </span>
            </Tip>
          ))}
        </div>
      )}
    </Card>
  );
}

// ───────── order ─────────
/** Rows of the depth comparison (each cell is inside its row's tooltip). */
const DEPTH_LINES: { label: ReactNode; f: (r: EvalDepthRow) => string; tip: (name: string, now: number) => string }[] = [
  { label: 'Rollouts / benchmark', f: (r) => F.count(r.rollouts), tip: () => 'Attempts per benchmark (tasks × repeats) over 25 benchmarks.' },
  { label: <Term id="roleRE">Research engineers</Term>, f: (r) => tw(r.cost.reTW), tip: () => 'Research-engineer team-weeks (own evals only; outside evaluators use their own staff).' },
  { label: <Term id="roleEng">Engineers</Term>, f: (r) => tw(r.cost.engTW), tip: () => 'Engineer team-weeks to set the model up for testing (build queue).' },
  { label: <Term id="h100e">H100e-days</Term>, f: (r) => F.count(r.cost.h100eDays), tip: () => 'Compute from Research experiments; more for a model that costs more to serve.' },
  { label: 'Takes', f: (r) => daysTxt(r.days), tip: () => 'Days this eval takes with the research engineers on evals today; they are shared in queue order.' },
  { label: <Term id="measureBand">Range after</Term>, f: (r) => band(r.bandAfter), tip: (n, now) => `Range of ${n}'s measured capability once these evals are added (now ${band(now)}).` },
  { label: <Term id="benchmark">Benchmark range</Term>, f: (r) => `± ${r.benchSd.toFixed(1)} pt`, tip: () => 'How far your own score on a benchmark at this depth may be from the true one, two times in three (points).' },
  { label: <Term id="elicitation">Elicitation</Term>, f: (r) => `${r.elic === 0 ? '0' : F.num(r.elic, 2, true)} levels`, tip: () => 'How much higher or lower capability benchmarks read than with full evals.' },
];
function OrderCard({ s, v }: { s: GameStateV2; v?: ModelVersion }) {
  const depth = (store.tab[DEPTH_KEY] as Depth | undefined) ?? 'full';
  if (!v || v.status === 'retired' || v.status === 'rolledBack') {
    return <Card title="Order evals" home="evalOrder" className="ev-order"><div className="dim small ev-empty">Pick a model in the list below.</div></Card>;
  }
  const rows = evalDepthView(s, v);
  const open = (by: By) => evalMeasureView(s).find((r) => r.versionId === v.id)?.open.some((o) => o.by === by);
  const block = (by: By) => (open(by) ? `${v.name} already has evals from ${BY[by].label.toLowerCase()} in the queue` : undefined);
  const cells = (f: (r: EvalDepthRow) => string) => rows.map((r) => <span key={r.depth} className={`num ${r.depth === depth ? 'on' : ''}`}>{f(r)}</span>);
  const line = (i: number, label: ReactNode, f: (r: EvalDepthRow) => string, tip: string) => (
    <Tip key={i} as="div" className="ev-dline" content={() => <TipCard title={label}>{tip}</TipCard>}>
      <span className="dim">{label}</span>{cells(f)}
    </Tip>
  );
  return (
    <Card title={<span>Order evals <span className="dim">· {v.name}</span></span>} home="evalOrder" className="ev-order" id="ctl-evalOrder">
      <div className="ev-dpick">
        <span className="tip-cap"><Term id="evalDepth">Depth</Term></span>
        <Seg testId="eval-depth" value={depth} onChange={(d) => store.setTab(DEPTH_KEY, d)} options={rows.map((r) => ({ v: r.depth, label: r.label }))} />
      </div>
      <div className="ev-dgrid" data-test="eval-depths">
        <span />{rows.map((r) => <span key={r.depth} className={`ch ${r.depth === depth ? 'on' : ''}`}>{r.label}</span>)}
        {DEPTH_LINES.map((d, i) => line(i, d.label, d.f, d.tip(v.name, rows[0].bandNow)))}
      </div>
      <div className="ev-obtns" data-test="eval-order">
        {(['self', 'evalGov', 'evalIndep'] as By[]).map((by) => (
          <ActBtn key={by} id="runEvals" testId={`runEvals.${by}`} params={{ versionId: v.id, by, depth }} label={<span className="row-i">{(() => { const I = BY[by].icon; return <I size={13} />; })()}{BY[by].btn}</span>} block={block(by)} />
        ))}
      </div>
    </Card>
  );
}

// ───────── measurement ─────────
// UB-F (OQ-6): each model's capability as a skill bar on the job scale (the shared SkillBars track: the median-expert
// and best-human ticks of skillMarksOf, the measured bar and its 90% range), with its level as a number beside the bar.
function MeasureCard({ s, rows, sel }: { s: GameStateV2; rows: EvalMeasureRow[]; sel?: string }) {
  const shown = rows.filter((r) => r.measuredL !== undefined || r.open.length > 0 || r.status === 'evaluating');
  const mk = skillMarksOf(s, 'CODE');
  const hi = rulerHi(shown.filter((r) => r.measuredL !== undefined).map((r) => ({ key: r.versionId, label: '', marks: mk, nowRange: [r.measuredL! - 1.64 * r.sd, r.measuredL! + 1.64 * r.sd] as [number, number], tip: () => null })));
  return (
    <Card title={<span><Term id="L">Capability</Term> <span className="dim">· on the job scale, with <Term id="measureBand">range</Term></span></span>} home="evalMeasure" className="ev-m"
      sub={<span className="small dim">click a model to order evals on it</span>}>
      <div className="ev-mgrid" data-test="eval-measure">
        <span className="ch">Model</span>
        <span className="ch ev-axis"><SkillHead marks={mk} hi={hi} /></span>
        <span className="ch r">Level</span><span className="ch r"><Term id="measureBand">±</Term></span><span className="ch r">Rounds · full eq.</span><span className="ch">Last evals</span><span className="ch">Next</span>
        {shown.map((r) => <MeasureRow key={r.versionId} s={s} r={r} on={r.versionId === sel} mk={mk} hi={hi} />)}
      </div>
      {!shown.length && <div className="dim small ev-empty">No model measured yet.</div>}
    </Card>
  );
}
/** `f(x)` of a measured value; a dash where there is none. */
const dashed = (x: number | undefined, f: (x: number) => string) => (x === undefined ? '—' : f(x));

function MeasureRow({ s, r, on, mk, hi }: { s: GameStateV2; r: EvalMeasureRow; on: boolean; mk: ReturnType<typeof skillMarksOf>; hi: number }) {
  const v = versionById(s, r.versionId);
  const evaluating = r.status === 'evaluating';
  const L = r.measuredL;
  const sd90 = 1.64 * r.sd;
  const levelTip = () => (
    <TipCard title={<Term id="L">Capability</Term>} value={L !== undefined ? standing(L, mk) : 'not yet measured'} rows={[
      { label: 'Range (90%)', value: L !== undefined ? `± ${F.num(sd90, 2)} levels` : '—' },
      { label: 'Measured on', value: mk.test },
    ]} footer="Your evals' reading, not the truth: from the last evals' benchmark scores, so weak elicitation or a sandbagging model reads low. Bars sit on the job scale: the median expert and the best human doing the job.">Range = how noisy the last evals&apos; scores were.</TipCard>
  );
  return (
    <div className={`ev-mline ${on ? 'on' : ''}`} data-measure={r.versionId} onClick={() => store.select({ versionId: r.versionId })}>
      <span className="ev-mname">
        <b>{r.name}</b>
        {v && v.variant !== 'full' && <span className="chip-mini">{VARIANT_WORD[v.variant] ?? v.variant}</span>}
        {evaluating && <button className="tag2 warn ev-chip" data-test="eval-chip" onClick={(e) => { e.stopPropagation(); openEvalQueue(r.versionId); }}><Term id="evaluating">testing</Term></button>}
        {r.policy && <Tip content={() => <TipCard title={<Term id="autoEvaluate">Kept measured</Term>}>Re-tested under Re-test when.</TipCard>}><span className="chip-mini tone-pos">re-tested</span></Tip>}
      </span>
      <Tip content={levelTip}>
        <span className="ev-band" data-test="eval-band"><SkillTrack marks={mk} hi={hi} now={L} nowRange={L !== undefined ? [L - sd90, L + sd90] : undefined} notMeasured={evaluating ? 'in testing' : 'not measured yet'} /></span>
      </Tip>
      <Tip content={levelTip}><span className="num ev-r ev-lv" data-test="eval-level">{dashed(L, (x) => F.num(x, 1))}</span></Tip>
      <Tip content={levelTip}><span className="num small ev-r" data-test="eval-sd">{dashed(L, () => band(sd90))}</span></Tip>
      <Tip content={() => <TipCard title="Evals behind the reading" rows={[{ label: 'Rounds run', value: String(r.nSuites) }, { label: 'Worth in full rounds', value: F.num(r.nEff, 1) }]}>A basic round counts 0.2, full 1, deep 4.</TipCard>}>
        <span className="num small ev-r">{r.nSuites}<span className="dim"> · {F.num(r.nEff, 1)}</span></span>
      </Tip>
      <Tip content={() => <TipCard title="Last evals" rows={[{ label: <Term id="evalDepth">Depth</Term>, value: r.depth ? EVAL_DEPTHS[r.depth].label : '—' }, { label: 'Date', value: r.suiteDay !== undefined ? fmtDate(dateOf(s, r.suiteDay)) : '—' }]} />}>
        <span className="small" data-test="eval-last">{r.suiteDay !== undefined ? <>{r.depth && <>{EVAL_DEPTHS[r.depth].label.toLowerCase()} <span className="dim">· </span></>}<span className={r.depth ? 'dim' : ''}>{fmtDate(dateOf(s, r.suiteDay))}</span></> : <span className="dim">never</span>}</span>
      </Tip>
      <span className="small">
        {r.open.length > 0 ? (
          <button className="ref-chip" data-ref="evalQueue" onClick={(e) => { e.stopPropagation(); openEvalQueue(); }}>in queue <ICON.go size={11} /></button>
        ) : r.nextDay !== undefined ? (
          <Tip content={() => <TipCard title={<Term id="autoEvaluate">Next re-test</Term>} value={fmtDate(dateOf(s, r.nextDay!))}>On schedule; sooner if the model changes a lot in place.</TipCard>}><span className="dim">re-test {fmtDate(dateOf(s, Math.max(s.time.day, r.nextDay))).replace(/, 20dd$/, '')}</span></Tip>
        ) : <span className="dim">—</span>}
      </span>
    </div>
  );
}
