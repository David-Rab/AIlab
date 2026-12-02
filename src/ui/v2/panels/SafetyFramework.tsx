// SAFETY > Framework: HOME of the fourth decision (what is held now, the framework's rules, release checks, stopping a model).
// Follows design/ux/mockups/saf2/framework.png. Reads the framework's state and the believed / measured skill only
// (readoutsSafeguards.ts, framework.ts); the stop's cost is the engine's stopPreview.
import { useMemo } from 'react';
import { ArrowRight, Building2, Check, ClipboardCheck, Cpu, Eye, OctagonPause, Pause, Play, Rocket, ScanSearch, ScrollText, Shield, Square } from 'lucide-react';
import { frameworkRuleRows, safetyView, versionById } from '../../../engine/v2';
import type { FrameworkRuleRow, GameStateV2 } from '../../../engine/v2';
import { frameworkOf } from '../../../engine/v2/safety/framework';
import { stopPlan } from '../../../engine/v2/safety/stopModel';
import { stopPreview } from '../../../engine/v2/core/stopView';
import { measuredLOf } from '../../../engine/v2/models/labs';
import { EVIDENCE_NEED_LABEL, FRAMEWORK_LEVEL_SLACK } from '../../../data/v2/framework';
import { LEVEL_LABEL } from '../../../data/v2/restraint';
import { ActBtn, Term, Tip, TipCard } from '../ui';
import { store } from '../store';
import * as F from '../fmt';
import { ICON } from '../icons';
import { Hov, useSafetyPick } from './safetyKit';
import './safetyFramework.css';

const DOMAIN_WORD: Record<string, string> = { CODE: 'Code', RSCH: 'AI research', REASON: 'Math & reasoning', AGENCY: 'Long tasks', SOCIAL: 'Social & general text', MEDIA: 'Media', CYBER: 'Cyber', BIO: 'Bio', PHYS: 'Physical' };
const TRAIT_NAME: Record<string, string> = { SCHEME: 'Scheming', AF: 'Alignment faking', SAND: 'Sandbagging' };
const DEPTHS = ['none', 'basic', 'full', 'deep'] as const;
const EVALUATOR_LABEL = { none: 'None', independent: 'Independent', government: 'US government' } as const;
const EVIDENCE_WORD: Record<string, { icon: typeof Shield; word: string }> = {
  suite: { icon: ClipboardCheck, word: 'Evals' }, external: { icon: Building2, word: 'External' }, look: { icon: ScanSearch, word: 'Deep look' },
};

export function SafetyFramework({ s }: { s: GameStateV2 }) {
  return (
    <div className="sfw" data-home="framework">
      <StatusStrip s={s} />
      <div className="sfw-grid">
        <Rules s={s} />
        <div className="sfw-side">
          <ReleaseChecks s={s} />
          <StopModels s={s} />
        </div>
      </div>
    </div>
  );
}

// ───────── what is held now ─────────

function StatusStrip({ s }: { s: GameStateV2 }) {
  const fw = safetyView(s).framework;
  const paused = frameworkOf(s).playerPause;
  const training = fw.holds.filter((h) => h.target === 'training');
  const rule = (id: string) => fw.rules.find((r) => r.id === id)?.label ?? id;
  const frontier = s.player.models.runs.filter((r) => (r.kind === 'base' || r.kind === 'post') && (r.status === 'running' || r.status === 'paused')).length;
  const heldBy = training.map((h) => rule(h.ruleId)).join(', ');
  const state = paused ? `paused${frontier ? `, ${F.count(frontier)} waiting` : ''}` : training.length ? `held by ${heldBy}` : frontier ? `${F.count(frontier)} run${frontier > 1 ? 's' : ''} going` : 'no run going';
  const first = fw.holds[0];
  return (
    <div className="card2 sfw-strip" data-home="holdNow">
      <div className="sfw-line">
        <Tip content={() => <TipCard title={<Term id="safetyFramework">Safety framework</Term>} value={fw.holds.length ? `${fw.holds.length} hold${fw.holds.length > 1 ? 's' : ''}` : 'No hold'}>A rule holds when a model reaches its line and what the rule needs is missing. Meet what is missing, or override the hold.</TipCard>}>
          {fw.holds.length
            ? <span className="sfw-hold bad" data-test="sf-hold"><OctagonPause size={24} />Hold<span className="sfw-hsub" data-test="hold-counts">{first ? `${rule(first.ruleId)}${fw.holds.length > 1 ? ` +${fw.holds.length - 1}` : ''}` : ''}</span></span>
            : <span className="sfw-hold" data-test="sf-hold"><Check size={24} />No hold<span className="sfw-hsub" data-test="hold-counts">nothing held</span></span>}
        </Tip>
        <span className="sfw-div" />
        <span className="sfw-ft" data-test="pause-training">
          {paused ? <Pause size={16} className="tone-warn" /> : training.length ? <OctagonPause size={16} className="tone-warn" /> : <Play size={16} className="tone-pos" />}
          <Tip content={() => <TipCard title="Frontier runs" value={F.count(frontier)}>Base and post-training runs, going or waiting. Research and small runs are never held.</TipCard>}>
            <b>Frontier training</b>
          </Tip>
          <span className="sfw-t3"><Hov title="Frontier training" value={state} rows={[{ label: 'Frontier runs', value: F.count(frontier) }, { label: 'Holding it', value: heldBy || 'nothing' }]} text="Whether your base and post-training runs may go on right now. A rule that holds, or a pause, makes them wait.">{state}</Hov></span>
        </span>
        {paused
          ? <ActBtn id="safety.pauseTraining" params={{ on: false }} label="Resume" icon={Play} testId="pause-training-off" />
          : <ActBtn id="safety.pauseTraining" params={{ on: true }} label="Pause frontier training" icon={Pause} testId="pause-training-on" />}
      </div>
      {fw.holds.map((h) => (
        <div className="sfw-hrow" key={`${h.ruleId}-${h.versionId}-${h.depId ?? 't'}`} data-test="framework-hold">
          <OctagonPause size={15} className="tone-warn" />
          <b>{rule(h.ruleId)}</b>
          <span className="sfw-t2">holds {h.target === 'training' ? 'training' : 'a launch'} · {versionById(s, h.versionId)?.name ?? 'a model'}</span>
          <Tip content={() => <TipCard title="Missing" value={h.missing.join(', ') || 'nothing more'}>What the rule needs and the model does not have yet.</TipCard>}>
            <span className="sfw-t3"><u>needs {h.missing.join(', ') || 'nothing more'}</u></span>
          </Tip>
          <span className="sp" />
          <ActBtn id="safety.frameworkOverride" testId="safety.frameworkOverride" params={{ ruleId: h.ruleId, versionId: h.versionId }} label="Override" />
        </div>
      ))}
    </div>
  );
}

// ───────── rules ─────────

const ruleRank = (r: FrameworkRuleRow) => (r.kind === 'belief' ? 100 : r.holds === 'training' ? 0 : 10 + (r.domain === 'BIO' ? 0 : 5) + (r.level ?? 0) / 100);

function Ruler({ r, name }: { r: FrameworkRuleRow; name: string }) {
  const dom = (r.domain && DOMAIN_WORD[r.domain]) ?? r.domain;
  const max = Math.max(12, (r.skill ?? 0) + 0.5, (r.level ?? 0) + 0.5);
  const x = (L: number) => `${Math.max(0, Math.min(100, (L / max) * 100))}%`;
  return (
    <Tip as="span" content={() => <TipCard title={r.label} rows={[{ label: `${name}: ${dom} (measured)`, value: r.skill !== undefined ? F.level(r.skill) : 'not measured' }, { label: "The rule's line", value: F.level(r.level ?? 0) }, { label: <Term id="medianExpert">Median expert</Term>, value: F.level(r.medianExpert) }, { label: <Term id="bestHuman">Best human</Term>, value: F.level(r.bestHuman) }]}>When a model&apos;s measured skill reaches the line, this rule {r.holds === 'training' ? 'holds frontier training' : 'holds its release'} until what it needs is in place.</TipCard>}>
      <span className="sfw-bar">
        <i className="med" style={{ left: x(r.medianExpert) }} /><i className="best" style={{ left: x(r.bestHuman) }} />
        {r.skill !== undefined && <i className="sk" style={{ width: x(r.skill) }} />}
        <i className="ln" style={{ left: x(r.level ?? 0) }} />
      </span>
    </Tip>
  );
}

function BeliefBar({ r, name }: { r: FrameworkRuleRow; name: string }) {
  const line = r.level ?? 0.3;
  const top = r.top ?? 0;
  const max = Math.max(0.65, top + 0.05, line + 0.05);
  const x = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <Tip as="span" content={() => <TipCard title={r.label} rows={[{ label: <>{r.topTrait ? <Term id={`trait:${r.topTrait}`}>{TRAIT_NAME[r.topTrait] ?? r.topTrait}</Term> : 'Hidden-goal traits'}: top of the range</>, value: r.top !== undefined ? F.pct(top) : 'not measured' }, { label: "The rule's line", value: F.pct(line) }]}>The rule reads the top of your 90% range on the hidden-goal traits of {name}.</TipCard>}>
      <span className="sfw-bar bel"><i className="fill" style={{ width: x(top) }} /><i className="bln" style={{ left: x(line) }} /></span>
    </Tip>
  );
}

function Needs({ r, name }: { r: FrameworkRuleRow; name: string }) {
  return (
    <span className="sfw-reqs">
      <Tip content={() => <TipCard title={`${LEVEL_LABEL[r.minLevel]} or higher`}>The lowest restraint level the rule asks of what it covers while it holds. Click to set levels on Safeguards.</TipCard>}>
        <button className="sfw-rq sfw-lk" data-ref="restraint" onClick={() => store.goto('safety', { tab: 'safeguards' })}><Shield size={14} /><u>{LEVEL_LABEL[r.minLevel]}</u></button>
      </Tip>
      {r.evidence.map((e) => {
        const w = EVIDENCE_WORD[e];
        if (!w) return null;
        const I = w.icon;
        return (
          <Tip key={e} content={() => <TipCard title={w.word}>The rule needs {EVIDENCE_NEED_LABEL[e as keyof typeof EVIDENCE_NEED_LABEL] ?? e}.</TipCard>}>
            <span className="sfw-rq"><I size={14} /><u>{w.word}</u></span>
          </Tip>
        );
      })}
      {r.kind === 'belief' && (
        <Tip content={() => <TipCard title={<Term id="canEvade">Can evade oversight</Term>} value={r.able === undefined ? 'not measured' : r.able ? 'yes' : 'no'}>The rule applies only once the model can work around oversight.{r.able === undefined ? ` ${name} is not measured yet.` : ` ${name} is${r.able ? '' : ' not'} able to.`}</TipCard>}>
          <span className="sfw-rq"><Eye size={14} /><u>Can evade oversight</u></span>
        </Tip>
      )}
    </span>
  );
}

function RuleChip({ r }: { r: FrameworkRuleRow }) {
  if (r.overridden) return <span className="sfw-chip">overridden</span>;
  if (r.held) return <span className="sfw-chip bad"><OctagonPause size={12} /> holds {r.holds === 'training' ? 'training' : 'release'}</span>;
  const crossed = r.kind === 'capability' ? (r.skill ?? 0) >= (r.level ?? Infinity) : (r.top ?? 0) > (r.level ?? 1) && r.able === true;
  return crossed ? <span className="sfw-chip good"><Check size={12} /> met</span> : <span className="sfw-chip">not reached</span>;
}

function Stepper({ r }: { r: FrameworkRuleRow }) {
  if (r.kind !== 'capability') return <span className="sfw-stp"><b><Hov title={r.label} value={F.pct(r.level ?? 0.3)} text="The believed chance of the risky trait above which this rule starts to hold. What the rule needs is never removed.">{F.pct(r.level ?? 0.3)}</Hov></b></span>;
  const at = (d: number) => Math.round(((r.level ?? 0) + d) * 10) / 10;
  return (
    <span className="sfw-stp">
      <ActBtn id="safety.frameworkRule" testId={`fw-rule.${r.id}.down`} params={{ ruleId: r.id, level: at(-0.5) }} icon={ICON.minus} label="" ariaLabel="Lower the line" />
      <Tip content={() => <TipCard title={r.label} value={`level ${F.level(r.level ?? 0)}`}>The measured skill at which this rule starts to hold. You may move it up to {FRAMEWORK_LEVEL_SLACK} levels from its default; what a rule needs is never removed.</TipCard>}><b>{F.level(r.level ?? 0)}</b></Tip>
      <ActBtn id="safety.frameworkRule" testId={`fw-rule.${r.id}.up`} params={{ ruleId: r.id, level: at(0.5) }} icon={ICON.plus} label="" ariaLabel="Raise the line" />
    </span>
  );
}

function RuleRow({ r, name }: { r: FrameworkRuleRow; name: string }) {
  const training = r.holds === 'training';
  const HI = training ? Cpu : Rocket;
  const belief = r.kind === 'belief';
  return (
    <div className="sfw-rr" data-rule={r.id}>
      <span className="sfw-rn">{r.label}</span>
      <Tip content={() => <TipCard title={training ? 'Training' : 'Launches'}>{training ? 'While this rule holds, frontier training runs wait.' : 'While this rule holds, the model cannot be launched in an external product.'}</TipCard>}>
        <span className="sfw-hi"><HI size={16} /><u>{training ? 'Training' : 'Launches'}</u></span>
      </Tip>
      {belief ? <BeliefBar r={r} name={name} /> : <Ruler r={r} name={name} />}
      <span className="sfw-sv">{belief
        ? <Hov title={r.label} value={r.top !== undefined ? F.pct(r.top) : '—'} rows={[{ label: 'Rule line', value: F.pct(r.level ?? 0.3) }]} text="The highest believed chance among the traits this rule watches, on the model you picked.">{r.top !== undefined ? F.pct(r.top) : '—'}</Hov>
        : <Hov title={r.label} value={r.skill !== undefined ? F.level(r.skill) : '—'} rows={[{ label: 'Rule line', value: F.level(r.level ?? 0) }, ...(r.skill !== undefined ? [{ label: 'Levels to go', value: r.skill >= (r.level ?? 0) ? 'reached' : F.level((r.level ?? 0) - r.skill) }] : [])]} text="The model's measured skill in the domain this rule watches. The rule holds once it reaches the line.">{r.skill !== undefined ? F.level(r.skill) : '—'}</Hov>}</span>
      <Needs r={r} name={name} />
      <Stepper r={r} />
      <RuleChip r={r} />
    </div>
  );
}

function Rules({ s }: { s: GameStateV2 }) {
  const { id, pick } = useSafetyPick(s);
  const rows = useMemo(() => [...frameworkRuleRows(s, id)].sort((a, b) => ruleRank(a) - ruleRank(b)), [s, store.version, id]);
  const name = pick?.name ?? 'The model';
  return (
    <div className="card2 sfw-rules" data-home="frameworkRules" id="ctl-framework">
      <div className="sfw-hd"><ScrollText size={16} /><b><Term id="safetyFramework">Rules</Term></b><span className="sfw-t3"><Hov title={name} text="The rules are read against this model. Pick another on the model selector above.">{name}</Hov></span></div>
      <div className="sfw-leg">
        <span><i className="sk" />skill</span><span><i className="med" /><Term id="medianExpert">median expert</Term></span>
        <span><i className="best" /><Term id="bestHuman">best human</Term></span><span><i className="ln" />rule line</span>
      </div>
      {rows.map((r) => <RuleRow key={r.id} r={r} name={name} />)}
    </div>
  );
}

// ───────── release checks, external evaluation ─────────

function ReleaseChecks({ s }: { s: GameStateV2 }) {
  const fw = safetyView(s).framework;
  return (
    <div className="card2 sfw-checks" data-home="releaseChecks">
      <div className="sfw-hd"><ClipboardCheck size={16} /><b><Term id="releaseChecks">Release checks</Term></b></div>
      <div className="sfw-seg">
        {DEPTHS.map((dp) => <span key={dp} className={fw.evalDepth === dp ? 'on' : ''}><ActBtn id="safety.frameworkEvals" testId={`fw-depth.${dp}`} params={{ depth: dp }} label={dp[0].toUpperCase() + dp.slice(1)} /></span>)}
      </div>
      <div className="sfw-lb"><Building2 size={16} /><Term id="externalEval">External evaluation</Term></div>
      <div className="sfw-seg">
        {(['none', 'independent', 'government'] as const).map((ev) => <span key={ev} className={fw.evaluator === ev ? 'on' : ''}><ActBtn id="safety.frameworkEvals" testId={`fw-evaluator.${ev}`} params={{ evaluator: ev }} label={EVALUATOR_LABEL[ev]} /></span>)}
      </div>
    </div>
  );
}

// ───────── stop using a model ─────────

/** The stop's cost in the engine's own preview: the products' revenue and the measured level before → after. */
function StopCost({ s, id }: { s: GameStateV2; id: string }) {
  const cost = useMemo(() => {
    const plan = stopPlan(s, id);
    if (typeof plan === 'string') return undefined;
    const pv = stopPreview(s, id);
    const rev = [...pv.costs, ...pv.gains].find((c) => c.currency === 'revenue');
    const prog = pv.costs.find((c) => c.currency === 'progress');
    return { rev: rev?.amount, from: measuredLOf(s, plan.v).L, to: measuredLOf(s, plan.to).L, where: prog?.target ?? '' };
  }, [s, store.version, id]);
  if (!cost) return null;
  return (
    <Tip content={() => <TipCard title="What stopping costs" rows={cost.rev !== undefined ? [{ label: 'Revenue', value: F.money(cost.rev, { signed: true, perYear: true }) }] : []}>{cost.where}</TipCard>}>
      <span className="sfw-ba">
        {cost.rev !== undefined && <span><span className={cost.rev < 0 ? 'bad' : 'good'}>{F.money(cost.rev, { signed: true })}</span>/yr revenue</span>}
        <span>skill {F.level(cost.from)} <ArrowRight size={12} /> {F.level(cost.to)}</span>
      </span>
    </Tip>
  );
}

function StopModels({ s }: { s: GameStateV2 }) {
  const { models } = useSafetyPick(s);
  return (
    <div className="card2 sfw-stop" data-home="stopModel">
      <div className="sfw-hd"><Square size={16} /><b><Term id="stopUsing">Stop using a model</Term></b></div>
      {models.map((m) => {
        const plan = stopPlan(s, m.id);
        const used = m.jobs.length > 0 || m.products > 0;
        return (
          <div className="sfw-mr" key={m.id} data-model={m.id}>
            <span className="sfw-mn">
              <b><Hov title={m.name} rows={[{ label: 'AI staff jobs', value: F.count(m.jobs.length) }, { label: 'Products', value: F.count(m.products) }]} text="A model you run. Stopping it moves its jobs and products to the next best model.">{m.name}</Hov></b>
              <span className="sfw-t3">{used ? <>
                {m.jobs.length > 0 && <Tip content={() => <TipCard title="AI staff">{m.jobs.join(', ')}</TipCard>}><u>AI staff</u></Tip>}
                {m.jobs.length > 0 && ` ${m.jobs.length} job${m.jobs.length > 1 ? 's' : ''}`}
                {m.jobs.length > 0 && m.products > 0 && ' · '}
                {m.products > 0 && `${m.products} product${m.products > 1 ? 's' : ''}`}
              </> : 'not in use'}</span>
            </span>
            {used && <StopCost s={s} id={m.id} />}
            <ActBtn id="safety.stopModel" params={{ versionId: m.id }} label="Stop using" icon={Square} testId={`stop-model.${m.id}`} block={typeof plan === 'string' ? plan : undefined} />
          </div>
        );
      })}
      {!models.length && <div className="sfw-t3 sfw-none">No model is running.</div>}
    </div>
  );
}
