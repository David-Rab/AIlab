// SAFETY › Hold or stop (SPEC-LEVERS §6; L13). HOME of the fourth decision: what is held now (framework holds and your own pause
// of frontier training) with the override, the framework's release checks and rules (lines you may move), and the entry point
// to stop using a model. Reads the framework's state and the believed / measured skill only (readoutsSafeguards.ts, framework.ts).
import { useMemo } from 'react';
import { Check, OctagonPause, Pause, Play, ScrollText, Square } from 'lucide-react';
import { frameworkRuleRows, safetyView, versionById } from '../../../engine/v2';
import type { FrameworkRuleRow, GameStateV2 } from '../../../engine/v2';
import { frameworkOf } from '../../../engine/v2/safety/framework';
import { stopPlan } from '../../../engine/v2/safety/stopModel';
import { EVIDENCE_NEED_LABEL, FRAMEWORK_LEVEL_SLACK } from '../../../data/v2/framework';
import { LEVEL_LABEL } from '../../../data/v2/restraint';
import { ActBtn, Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import { store } from '../store';
import * as F from '../fmt';
import { ICON } from '../icons';
import { useSafetyPick } from './SafetyRisks';
import './safetyHold.css';

const DOMAIN_WORD: Record<string, string> = { CODE: 'Code', RSCH: 'AI research', REASON: 'Math & reasoning', AGENCY: 'Long tasks', SOCIAL: 'Social & general text', MEDIA: 'Media', CYBER: 'Cyber', BIO: 'Bio', PHYS: 'Physical' };
const TRAIT_NAME: Record<string, string> = { SCHEME: 'Scheming', AF: 'Alignment faking', SAND: 'Sandbagging' };
const GUARDS = { panel: 'safety', tab: 'safeguards' } as const;
const DEPTHS = ['none', 'basic', 'full', 'deep'] as const;
const EVALUATOR_LABEL = { none: 'None', independent: 'Independent', government: 'US government' } as const;

export function HoldTab({ s }: { s: GameStateV2 }) {
  return (
    <div className="sfc sfc-two">
      <div className="sfc-main">
        <Holds s={s} />
        <Rules s={s} />
      </div>
      <div className="sfc-side">
        <ReleaseChecks s={s} />
        <StopModels s={s} />
      </div>
    </div>
  );
}

// ───────── what is held now ─────────

function Holds({ s }: { s: GameStateV2 }) {
  const fw = safetyView(s).framework;
  const paused = frameworkOf(s).playerPause;
  const training = fw.holds.filter((h) => h.target === 'training');
  const rule = (id: string) => fw.rules.find((r) => r.id === id)?.label ?? id;
  const frontier = s.player.models.runs.filter((r) => (r.kind === 'base' || r.kind === 'post') && (r.status === 'running' || r.status === 'paused')).length;
  return (
    <div className="card2 sfo-holds" data-home="holdNow">
      <div className="sfc-hd"><OctagonPause size={16} /><b>Held now</b><span className="q" data-test="hold-counts">{fw.holds.length || paused ? `${fw.holds.length} by your framework${paused ? ' · training paused by you' : ''}` : 'nothing held'}</span></div>
      <div className="sfo-row" data-test="pause-training">
        {paused ? <Pause size={15} className="tone-warn" /> : training.length ? <OctagonPause size={15} className="tone-warn" /> : <Play size={15} className="tone-pos" />}
        <span className="sfo-what"><b className="w">Frontier training</b>{' '}
          <Tip content={() => <TipCard title="Frontier runs" value={F.count(frontier)}>Base and post-training runs, going or waiting. Research and small runs are never held.</TipCard>}><span className="t2">{paused ? `paused by you${frontier ? `; ${F.count(frontier)} run${frontier > 1 ? 's' : ''} waiting` : ''}` : training.length ? `held by your framework (${training.map((h) => rule(h.ruleId)).join(', ')})` : frontier ? `${F.count(frontier)} run${frontier > 1 ? 's' : ''} going` : 'no base or post run going'}</span></Tip>
        </span>
        <span className="sp" />
        {paused
          ? <ActBtn id="safety.pauseTraining" params={{ on: false }} label="Resume" icon={Play} testId="pause-training-off" />
          : <ActBtn id="safety.pauseTraining" params={{ on: true }} label="Pause frontier training" icon={Pause} testId="pause-training-on" />}
      </div>
      {fw.holds.map((h) => (
        <div className="sfo-row" key={`${h.ruleId}-${h.versionId}-${h.depId ?? 't'}`} data-test="framework-hold">
          <OctagonPause size={15} className="tone-warn" />
          <span className="sfo-what"><b className="w">{rule(h.ruleId)}</b> <span className="t2">holds {h.target === 'training' ? 'frontier training' : 'a product launch'} on {versionById(s, h.versionId)?.name ?? 'a model'}</span>
            <span className="t3 small"> · needs {h.missing.join(', ') || 'nothing more'}</span></span>
          <span className="sp" />
          <ActBtn id="safety.frameworkOverride" testId="safety.frameworkOverride" params={{ ruleId: h.ruleId, versionId: h.versionId }} label="Override" />
        </div>
      ))}
      {!fw.holds.length && <div className="sfo-none t3 small"><Check size={13} /> No rule of your framework holds anything. A rule holds when a model reaches its line and what it needs is missing.</div>}
    </div>
  );
}

// ───────── release checks ─────────

function ReleaseChecks({ s }: { s: GameStateV2 }) {
  const fw = safetyView(s).framework;
  return (
    <div className="card2 sfo-checks" data-home="releaseChecks">
      <div className="sfc-hd"><ScrollText size={16} /><b>Release checks</b></div>
      <div className="t3 small sfo-note">Before any external product, a version runs an eval suite at this depth.</div>
      <div className="sfc-seg sfo-seg">
        {DEPTHS.map((dp) => <span key={dp} className={fw.evalDepth === dp ? 'on' : ''}><ActBtn id="safety.frameworkEvals" testId={`fw-depth.${dp}`} params={{ depth: dp }} label={dp[0].toUpperCase() + dp.slice(1)} /></span>)}
      </div>
      <div className="sfo-row sfo-ext">
        <span className="sfo-what"><b className="w">External evaluation</b> <span className="t3 small">{fw.evaluator === 'none' ? 'not asked for by the base rule (a rule that asks one gets independent evaluators)' : `every external launch waits for one, ordered for you (${EVALUATOR_LABEL[fw.evaluator].toLowerCase()})`}</span></span>
        <span className="sp" />
        <span className="sfc-seg">{(['none', 'independent', 'government'] as const).map((ev) => <span key={ev} className={fw.evaluator === ev ? 'on' : ''}><ActBtn id="safety.frameworkEvals" testId={`fw-evaluator.${ev}`} params={{ evaluator: ev }} label={EVALUATOR_LABEL[ev]} /></span>)}</span>
      </div>
    </div>
  );
}

// ───────── rules ─────────

function Ruler({ r }: { r: FrameworkRuleRow }) {
  const max = Math.max(12, (r.skill ?? 0) + 0.5, (r.level ?? 0) + 0.5);
  const x = (L: number) => `${Math.max(0, Math.min(100, (L / max) * 100))}%`;
  return (
    <span className="sfo-rul">
      <i className="med" style={{ left: x(r.medianExpert) }} /><i className="best" style={{ left: x(r.bestHuman) }} />
      {r.skill !== undefined && <i className="sk" style={{ width: x(r.skill) }} />}
      <i className="line" style={{ left: x(r.level ?? 0) }} />
    </span>
  );
}

function RuleChip({ r }: { r: FrameworkRuleRow }) {
  if (r.overridden) return <span className="sfc-chip">overridden</span>;
  if (r.held) return <span className="sfc-chip bad"><OctagonPause size={12} /> holds {r.holds === 'training' ? 'training' : 'release'}</span>;
  const crossed = r.kind === 'capability' ? (r.skill ?? 0) >= (r.level ?? Infinity) : (r.top ?? 0) > (r.level ?? 1) && r.able === true;
  return crossed ? <span className="sfc-chip good"><Check size={12} /> met</span> : <span className="sfc-chip">not reached</span>;
}

/** Rule order: capability rules that hold training, then those that hold a release (by domain), then belief rules. */
const ruleRank = (r: FrameworkRuleRow) => (r.kind === 'belief' ? 100 : r.holds === 'training' ? 0 : 10 + (r.domain === 'BIO' ? 0 : 5) + (r.level ?? 0) / 100);
const needs = (r: FrameworkRuleRow) => [`${LEVEL_LABEL[r.minLevel]} or higher`, ...r.evidence.map((e) => EVIDENCE_NEED_LABEL[e as keyof typeof EVIDENCE_NEED_LABEL] ?? e)].join(' · ');

/** The rule's line with its minus and plus (a capability rule). */
function LineEditor({ r }: { r: FrameworkRuleRow }) {
  return (
      <span className="sfo-line">
        <ActBtn id="safety.frameworkRule" testId={`fw-rule.${r.id}.down`} params={{ ruleId: r.id, level: Math.round(((r.level ?? 0) - 0.5) * 10) / 10 }} icon={ICON.minus} label="" ariaLabel="Lower the line" />
        <Tip content={() => <TipCard title={r.label} value={`level ${F.level(r.level ?? 0)}`}>The measured skill at which this rule starts to hold. You may move it up to {FRAMEWORK_LEVEL_SLACK} levels from its default; what a rule needs is never removed.</TipCard>}><b className="sfo-num">{F.level(r.level ?? 0)}</b></Tip>
        <ActBtn id="safety.frameworkRule" testId={`fw-rule.${r.id}.up`} params={{ ruleId: r.id, level: Math.round(((r.level ?? 0) + 0.5) * 10) / 10 }} icon={ICON.plus} label="" ariaLabel="Raise the line" />
      </span>
  );
}

/** What a belief rule needs and the model's reading of it. */
function BeliefNote({ r, name }: { r: FrameworkRuleRow; name: string }) {
  const top = r.top;
  return (
    <div className="t3 small">needs {needs(r) || 'nothing'} · only for models able to work around oversight. {r.able === undefined ? `${name} is not measured yet` : `${name} is${r.able ? '' : ' not'}`}{r.topTrait && top !== undefined ? <>; its <Term id={`trait:${r.topTrait}`}>{TRAIT_NAME[r.topTrait] ?? r.topTrait}</Term> top is <Tip content={() => <TipCard title="Top of the 90% range" value={F.pct(top ?? 0)}>The highest a hidden-goal trait could be, from your belief; the rule reads it against its line.</TipCard>}><b className="w">{F.pct(top)}</b></Tip>.</> : '.'}</div>
  );
}

function RuleRow({ r, name }: { r: FrameworkRuleRow; name: string }) {
  const dom = (r.domain && DOMAIN_WORD[r.domain]) ?? r.domain;
  return (
    <div className="sfo-rule" data-rule={r.id}>
    <div className="sfo-row">
      <b className="w">{r.label}</b>
      <Tip content={() => <TipCard title={r.label} value={r.kind === 'capability' ? `level ${F.level(r.level ?? 0)}` : F.pct(r.level ?? 0.3)}>{r.kind === 'capability' ? 'The measured skill at which this rule starts to hold.' : 'The rule reads the top of your 90% range on the hidden-goal traits.'}</TipCard>}><span className="t3 small">{r.kind === 'capability' ? `${dom} at level ${F.level(r.level ?? 0)}` : `top of a hidden-goal belief over ${F.pct(r.level ?? 0.3)}`}</span></Tip>
      <span className="sp" />
      {r.kind === 'capability' && <LineEditor r={r} />}
      <RuleChip r={r} />
    </div>
    {r.kind === 'capability' ? (
      <div className="sfo-row2">
        <Tip as="span" content={() => <TipCard title={r.label} rows={[{ label: `${name}: ${dom} (measured)`, value: r.skill !== undefined ? F.level(r.skill) : 'not measured' }, { label: "The rule's line", value: F.level(r.level ?? 0) }, { label: <Term id="medianExpert">Median expert</Term>, value: F.level(r.medianExpert) }, { label: <Term id="bestHuman">Best human</Term>, value: F.level(r.bestHuman) }]}>When a model&apos;s measured skill reaches the line, this rule {r.holds === 'training' ? 'holds frontier training' : 'holds its release'} until what it needs is in place.</TipCard>}><Ruler r={r} /></Tip>
        <span className="t3 small">needs {needs(r)}</span>
      </div>
    ) : (
      <BeliefNote r={r} name={name} />
    )}
  </div>
  );
}

function Rules({ s }: { s: GameStateV2 }) {
  const { id, pick } = useSafetyPick(s);
  const rows = useMemo(() => [...frameworkRuleRows(s, id)].sort((a, b) => ruleRank(a) - ruleRank(b)), [s, store.version, id]);
  const name = pick?.name ?? 'The model';
  return (
    <div className="card2 sfo-rules" data-home="frameworkRules" id="ctl-framework">
      <div className="sfc-hd"><ScrollText size={16} /><b><Term id="safetyFramework">Framework rules</Term></b><span className="q">read against {name}</span><span className="sp" />
        <Ref id="restraint" to={GUARDS}>Restraint levels</Ref></div>
      <div className="sfo-leg small t3"><span><i className="sk" />{name}&apos;s skill</span><span><i className="med" /><Term id="medianExpert">median expert</Term></span><span><i className="best" /><Term id="bestHuman">best human</Term></span><span><i className="line" />the rule&apos;s line</span></div>
      {rows.map((r) => <RuleRow key={r.id} r={r} name={name} />)}
    </div>
  );
}

// ───────── stop using a model ─────────

function StopModels({ s }: { s: GameStateV2 }) {
  const { models } = useSafetyPick(s);
  return (
    <div className="card2 sfo-stop" data-home="stopModel">
      <div className="sfc-hd"><Square size={16} /><b>Stop using a model</b></div>
      <div className="t3 small sfo-note">Moves every product and AI staff job on it back to its checkpoint and shelves it. Hover a button for what it costs.</div>
      {models.map((m) => {
        const plan = stopPlan(s, m.id);
        return (
          <div className="sfo-row" key={m.id} data-model={m.id}>
            <span className="sfo-what"><b className="w">{m.name}</b>{' '}
              <span className="t3 small">{[m.jobs.length ? `AI staff: ${m.jobs.join(', ')}` : '', m.products ? `${m.products} product${m.products > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || 'not in use'}</span></span>
            <span className="sp" />
            <ActBtn id="safety.stopModel" params={{ versionId: m.id }} label="Stop using" testId={`stop-model.${m.id}`} block={typeof plan === 'string' ? plan : undefined} />
          </div>
        );
      })}
      {!models.length && <div className="t3 small">No model is running.</div>}
    </div>
  );
}
