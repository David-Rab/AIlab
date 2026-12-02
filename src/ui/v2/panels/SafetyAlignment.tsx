// SAFETY > Alignment: "Would it try?" (approved mockup design/ux/mockups/saf2/alignment.png). HOME of: the trait beliefs of
// the picked model (families and their traits on one axis, the framework's line, hidden-goal mark; per-trait evidence in the
// row's tooltip and, on click, the evidence drawer), Where these beliefs come from (title tooltip), Next run (what it pushes,
// training generalises) and Your settings (read-only; the controls live on TRAINING). Reads beliefs, measured records and
// facts only, never the truth.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Activity, ChevronDown, ChevronRight, ClipboardCheck, Crosshair, Drama, EyeOff, GitBranch, MessageSquareText, Rocket, ScanEye, Search, Shapes, SlidersHorizontal } from 'lucide-react';
import { RISK_FAMILIES } from '../../../data/v2/agents';
import { SAFETY_ITEMS } from '../../../data/v2/safetyItems';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
import {
  AGAINST, beliefSources, chanceCertainty, dateOf, fmtDate, frameworkLine, HIDDEN_GOAL_TRAITS, instrumentHasReading, instrumentReliability, internalVersion, isUnknown,
  ownedMethods, postFromParams, RUN_PARAM_DEFAULTS, RUN_POOL_DEFAULT, riskFamilies, runEtaDays, runTraitPressure, traitEvidence, versionById,
} from '../../../engine/v2';
import type { EvidenceKind, GameStateV2, LaunchRunParams, ModelVersion, TraitEvidence, TraitId, TrainingRun } from '../../../engine/v2';
import { worldKRange } from '../../../engine/v2/safety/worldK';
import { Term, Tip, TipCard, type Params } from '../ui';
import { store } from '../store';
import { Ref } from '../kit';
import * as F from '../fmt';
import { FAMILY_ICON } from '../icons';
import { arrows } from './runEffects';
import { CantSeeRange, Hov, RangeVal, SfDrawer, useSafetyPick } from './safetyKit';
import './safetyAlignment.css';

/** Traits outside the four risk families (situational awareness and the protective traits). */
const OTHER_TRAITS: TraitId[] = TRAIT_IDS.filter((t) => !RISK_FAMILIES.some((f) => f.traits.includes(t)));
/** Protective traits, shown the risky way round. */
const FLIP: Partial<Record<TraitId, { name: string; term: string }>> = { HONEST: { name: 'Dishonesty', term: 'dishonesty' }, CORRIG: { name: 'Resists correction', term: 'resistsCorrection' } };
const tname = (t: TraitId) => FLIP[t]?.name ?? TRAIT_BY_ID[t]?.name ?? t;
const tterm = (t: TraitId) => FLIP[t]?.term ?? `trait:${t}`;
const day = (s: GameStateV2, d: number) => fmtDate(dateOf(s, d)).replace(/, \d{4}$/, '');
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const rangeTxt = (lo: number, hi: number) => `${F.pct(lo)}–${F.pct(hi)}`;

/** A trait's belief the risky way round: best guess and 90% range (protective traits flipped). */
function shown(e: Pick<TraitEvidence, 'est' | 'lo' | 'hi'>, t: TraitId) {
  return FLIP[t] ? { est: 1 - e.est, lo: 1 - e.hi, hi: 1 - e.lo } : { est: e.est, lo: e.lo, hi: e.hi };
}

/** The range value: best guess and range, or (wider than 30 points) the eye-off mark and the range alone. */
function Val({ est, lo, hi }: { est: number; lo: number; hi: number }) {
  return isUnknown(lo, hi)
    ? <span className="sal-v unk"><EyeOff size={12} />{rangeTxt(lo, hi)}</span>
    : <span className="sal-v"><b>{F.pct(est)}</b> <span className="t3">{rangeTxt(lo, hi)}</span></span>;
}

const KIND_WORD: Record<string, string> = { tests: 'Tests (alignment evals and behavioural tests)', reasoning: 'Reasoning readers', internals: 'Internals readings', realUse: 'Real-use logs', look: 'Deep looks', case: 'Deep-look verdicts', external: 'External evaluation', formal: 'Formal checks' };
const KINDS: EvidenceKind[] = ['tests', 'reasoning', 'internals', 'realUse', 'look'];

/** The bar on the shared axis: the range (hatched when it cannot be seen), the best guess, the framework's line on its traits. */
function Bar({ est, lo, hi, max, line, big }: { est: number; lo: number; hi: number; max: number; line?: number; big?: boolean }) {
  return (
    <div className="sal-bar">
      {line !== undefined && <span className="fl" data-test="fw-line" style={{ left: `${Math.min(100, (line / max) * 100)}%` }} />}
      <CantSeeRange est={est} lo={lo} hi={hi} max={max} big={big} />
    </div>
  );
}

// ───────── the beliefs card ─────────

function Beliefs({ s, v, ev, onOpen }: { s: GameStateV2; v: ModelVersion; ev: Record<TraitId, TraitEvidence>; onOpen: (t: TraitId) => void }) {
  const fams = riskFamilies(s, v.id);
  const fl = frameworkLine(s);
  const [open, setOpen] = useState<Record<string, boolean>>({ please: true, gaming: true, deception: true, power: true });
  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const all = [...fams.flatMap((f) => f.traits), ...OTHER_TRAITS];
  // The axis fits the four risk families; "Other traits" past it are clipped at the edge.
  const maxHi = Math.max(0.3, ...fams.flatMap((f) => f.traits).map((t) => shown(ev[t], t).hi), ...fams.map((f) => f.hi));
  const max = Math.min(1, Math.ceil(maxHi * 10) / 10 + 0.05);
  const step = max > 0.7 ? 0.2 : 0.1;
  const ticks = Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => i * step);
  const blind = all.filter((t) => { const x = shown(ev[t], t); return isUnknown(x.lo, x.hi); }).length;
  const b = useMemo(() => beliefSources(s, v), [s, store.version, v]);

  const srcTip = () => (
    <TipCard title="Where these beliefs come from" rows={[
      { label: 'Started from', value: b.parent ? `${b.parent.name}'s beliefs, widened by what ${v.name}'s run was predicted to change (${day(s, b.parent.day)})` : `the published estimate for models of its size (${day(s, b.made)})` },
      { label: 'Evaluated', value: b.evaluated ? `${b.evaluated.evals ? `${b.evaluated.evals} alignment evals${b.evaluated.kinds.length ? ', ' : ''}` : ''}${b.evaluated.labels.join(' and ')} (${day(s, b.evaluated.day)})` : 'not yet: its eval suite has not run' },
      { label: 'Trained with', value: b.methods.length ? `${b.methods.join(', ')} (method${b.methods.length > 1 ? 's' : ''})` : 'no safety method' },
      { label: <Term id="trustedWatcher">Trusted watcher</Term>, value: `${b.trusted.yes ? 'Yes' : 'No'}: ${b.trusted.why}`, tone: b.trusted.yes ? 'pos' as const : 'neutral' as const },
    ]} footer="Your belief, not the truth.">Each trait starts from the parent&apos;s belief and narrows with every reading of this model.</TipCard>
  );

  const famRow = (key: string, icon: ReactNode, label: ReactNode, f?: (typeof fams)[number]) => (
    <Tip key={`h-${key}`} as="div" content={() => f ? (
      <TipCard title={<Term id="riskFamily">{f.label}</Term>} value={isUnknown(f.lo, f.hi) ? 'Can\'t see' : `${F.pct(f.est)} (${rangeTxt(f.lo, f.hi)})`} rows={[
        { label: 'Highest trait', value: tname(f.worst) },
        { label: <Term id="clarity">90% range</Term>, value: rangeTxt(f.lo, f.hi) },
        { label: 'Certainty', value: isUnknown(f.lo, f.hi) ? 'Can\'t see (range wider than 30 points)' : chanceCertainty(f.lo, f.hi).word },
      ]} footer="Your belief, not the truth.">The family reads as its highest trait: the best guess and range of {tname(f.worst)}.</TipCard>
    ) : <TipCard title="Other traits">Traits in no risk family: what the model knows about itself, and the protective traits, shown the risky way round.</TipCard>}>
      <button className="sal-fr" data-family={key} data-test={`family-toggle.${key}`} aria-expanded={!!open[key]} onClick={() => toggle(key)}>
        <span className="fn">{open[key] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{icon}<u>{label}</u></span>
        {f ? <Bar est={f.est} lo={f.lo} hi={f.hi} max={max} big /> : <span />}
        {f ? <Val est={f.est} lo={f.lo} hi={f.hi} /> : <span />}
      </button>
    </Tip>
  );

  const row = (t: TraitId) => {
    const e = ev[t];
    const x = shown(e, t);
    const unk = isUnknown(x.lo, x.hi);
    const hg = HIDDEN_GOAL_TRAITS.includes(t);
    const ruled = fl.traits.includes(t);
    const flag = ruled && e.hi > fl.est;
    return (
      <Tip key={t} as="div" content={() => (
        <TipCard title={<Term id={tterm(t)}>{tname(t)}</Term>} value={unk ? 'Can\'t see' : `${F.pct(x.est)} (${rangeTxt(x.lo, x.hi)})`} rows={[
          { label: <Term id="clarity">90% range</Term>, value: rangeTxt(x.lo, x.hi) },
          { label: 'Certainty', value: unk ? 'Can\'t see (range wider than 30 points)' : e.certainty.word },
          ...KINDS.filter((k) => (e.counts[k] ?? 0) > 0).map((k) => ({ label: KIND_WORD[k], value: `${e.counts[k]} reading${e.counts[k] === 1 ? '' : 's'}` })),
          ...(!e.read ? [{ label: 'Instruments', value: 'none you own reads it', tone: 'neg' as const }] : []),
          ...(ruled ? [{ label: <Term id="safetyFramework">Framework line</Term>, value: `top of range ${F.pct(e.hi)} vs ${F.pct(fl.est)}`, tone: flag ? 'neg' as const : 'neutral' as const }] : []),
        ]} footer="Click for the evidence. Your belief, not the truth.">
          {TRAIT_BY_ID[t]?.desc}{flag ? ' The top of its range is over your framework\'s Misalignment-signs line: the rule holds training once the model is measured at the level where working around oversight succeeds.' : ''}
        </TipCard>
      )}>
        <div className="sal-tr" data-trait={t} data-test={`trait-open.${t}`} onClick={() => onOpen(t)}>
          <span className="fn"><Term id={tterm(t)}>{tname(t)}</Term>{hg && <span className="hgm"><Crosshair size={12} /><Term id="hiddenGoalTrait">hidden goal</Term></span>}</span>
          <Bar est={x.est} lo={x.lo} hi={x.hi} max={max} line={ruled ? fl.est : undefined} />
          <Val est={x.est} lo={x.lo} hi={x.hi} />
        </div>
      </Tip>
    );
  };

  return (
    <section className="card2 sal-card" data-home="traitBeliefs">
      <div className="sal-hd">
        <Tip content={srcTip}><span className="sal-ttl" data-home="beliefSources"><Drama size={16} />What {v.name} would try</span></Tip>
        <span className="sal-q">if it thought no one was watching</span>
      </div>
      <div className="sal-lgd">
        <span><i className="tick" />best guess</span>
        <span><i className="band" />90% range</span>
        <span><i className="hatch" /><Term id="cantSee">can&apos;t see</Term> (range over 30 points)</span>
        <span><i className="fwl" /><Term id="safetyFramework">framework line</Term></span>
        <span><Crosshair size={12} /><Term id="hiddenGoalTrait">hidden goal</Term></span>
      </div>
      <div className="sal-ax"><span /><Tip as="div" className="ax" content={() => <TipCard title="Scale" rows={[{ label: <Term id="safetyFramework">Framework line</Term>, value: `${F.pct(fl.est)} on the top of the range` }]}>The chance it would take each chance to act, from 0% to {F.pct(max)}. The dashed line is your Misalignment-signs rule on Alignment faking, Sandbagging and Scheming.</TipCard>}>{ticks.map((p) => <span key={p} style={{ left: `${(p / max) * 100}%` }}>{F.pct(p)}</span>)}</Tip><span /></div>
      {fams.map((f) => {
        const Ic = FAMILY_ICON[f.id];
        return <div key={f.id} className="sal-grp">{famRow(f.id, Ic ? <Ic size={16} /> : null, f.label, f)}{open[f.id] && f.traits.map(row)}</div>;
      })}
      <div className="sal-grp">{famRow('other', <Shapes size={16} />, 'Other traits')}{open.other && OTHER_TRAITS.map(row)}</div>
      <div className="sal-see" data-test="cant-see-count">
        <EyeOff size={14} /><span><b className="w"><Hov title="Traits you can't see" value={`${blind} of ${all.length}`} text="Traits where your instruments give no usable reading, so the range is too wide to trust. Better instruments narrow it.">{blind} of {all.length}</Hov></b> traits you can&apos;t see on {v.name}</span><span className="sp" />
        <Ref id="instruments" to={{ panel: 'safety', tab: 'instruments' }}>Instruments</Ref>
      </div>
    </section>
  );
}

// ───────── the run in training, or the standard plan when none runs (read-only; TRAINING owns the controls) ─────────

const TECH_NAME: Record<string, string> = Object.fromEntries(SAFETY_ITEMS.map((d) => [d.id, d.name]));

/** The run the lab is on: the one in training, else the standard post-training plan on the newest base (what TRAINING opens on). */
function nextPlan(s: GameStateV2): { lp?: LaunchRunParams; run?: TrainingRun } {
  const run = s.player.models.runs.find((r) => r.status === 'running' || r.status === 'paused');
  if (run) return { run, lp: { kind: run.kind, ...(run.baseId ? { baseId: run.baseId } : {}), ...(run.base ? { base: run.base } : {}), ...(run.post ? { post: run.post } : {}), poolShare: run.poolShare, ...(run.grader ? { grader: run.grader, ...(run.teacherVersionId ? { teacherVersionId: run.teacherVersionId } : {}) } : {}) } };
  const base = s.player.models.bases[s.player.models.bases.length - 1];
  if (!base) return {};
  return { lp: { kind: 'post', baseId: base.id, post: postFromParams({ ...RUN_PARAM_DEFAULTS } as Params, s), poolShare: RUN_POOL_DEFAULT.post } };
}

function NextRun({ s }: { s: GameStateV2 }) {
  const plan = useMemo(() => nextPlan(s), [s, store.version]);
  const tp = useMemo(() => { try { return plan.lp ? runTraitPressure(s, plan.lp) : {}; } catch { return {}; } }, [s, plan]);
  const iv = internalVersion(s);
  const fam = RISK_FAMILIES.map((f) => ({ f, d: f.traits.reduce((a, t) => a + (tp[t] ?? 0), 0) }));
  const up = fam.filter((x) => x.d > 0 && arrows(x.d));
  const down = fam.filter((x) => x.d < 0 && arrows(x.d));
  const little = fam.filter((x) => !arrows(x.d));
  const r = worldKRange(s);
  const range = `×${r.lo.toFixed(1)}–${r.hi.toFixed(1)}`;
  const learned = r.n === 0 ? 'from your alignment level' : `learned from ${r.n} ${r.n === 1 ? 'model' : 'models'}`;
  const famTip = (f: (typeof fam)[number]['f'], d: number) => () => (
    <TipCard title={<Term id="riskFamily">{f.label}</Term>} value={arrows(d) || '='}>
      {f.traits.filter((t) => arrows(tp[t] ?? 0)).map((t) => <div key={t} className="row-i small"><span>{TRAIT_BY_ID[t].name}</span><span className="sp" /><b className={(tp[t] ?? 0) > 0 ? 'tone-neg' : 'tone-pos'}>{arrows(tp[t] ?? 0)}</b></div>)}
      <div className="dim small">Predicted change of your trait beliefs vs {iv?.name ?? 'your model'}, from this run&apos;s signals and size.</div>
    </TipCard>
  );
  const ready = plan.run ? fmtDate(dateOf(s, s.time.day + runEtaDays(s, plan.run))) : undefined;
  return (
    <section className="card2 sal-card" data-home="runPushes">
      <div className="sal-hd"><span className="sal-ttl"><Rocket size={16} /><Term id="trainingPressure">{plan.run ? 'Run in training' : 'Next run'}</Term></span>{ready ? <span className="sal-q"><Hov title="Run finishes" value={ready} text="When the running run is expected to finish, at its current compute. Its pressures are already fixed.">ready {ready}</Hov></span> : <span className="sal-q">standard plan</span>}</div>
      {plan.lp ? (
        <div className="sal-push" data-test="bp-risk">
          {up.map(({ f, d }) => <Tip key={f.id} as="div" className="pp" content={famTip(f, d)}><span className="a tone-neg" data-family={f.id}>▲ {f.label}</span><span className="s">pushed up</span></Tip>)}
          {down.map(({ f, d }) => <Tip key={f.id} as="div" className="pp" content={famTip(f, d)}><span className="a tone-pos" data-family={f.id}>▼ {f.label}</span><span className="s">pushed down</span></Tip>)}
          {little.map(({ f }) => <div key={f.id} className="pp"><span className="a t2" data-family={f.id}>{f.label}</span><span className="s">little</span></div>)}
        </div>
      ) : <div className="sal-none">No model to build a run on yet.</div>}
      <Tip as="div" content={() => <TipCard title={<Term id="worldK">This world</Term>} value={range} rows={[{ label: 'Evidence', value: learned }]} footer="Narrows with every model you release and evaluate.">How far bad tendencies spread through training in this world, against the published typical (×1). Above ×1, they spread more than the papers measured.</TipCard>}>
        <div className="sal-kv" data-test="bp-worldk"><span>This world: <Term id="worldK">training generalises</Term></span><b className="mono">{range}</b></div>
      </Tip>
    </section>
  );
}

function Settings({ s }: { s: GameStateV2 }) {
  const plan = useMemo(() => nextPlan(s), [s, store.version]);
  const post = plan.lp?.post ?? postFromParams({ ...RUN_PARAM_DEFAULTS } as Params, s);
  const against = post.methods.filter((m) => m.startsWith(AGAINST)).map((m) => TECH_NAME[m.slice(AGAINST.length)] ?? m.slice(AGAINST.length));
  const used = post.methods.filter((m) => !m.startsWith(AGAINST)).map((m) => TECH_NAME[m] ?? m);
  const kv = (k: ReactNode, v: ReactNode, test: string) => <div className="sal-kv" data-test={test}><span>{k}</span><b>{v}</b></div>;
  return (
    <section className="card2 sal-card" data-home="runSettings">
      <div className="sal-hd"><span className="sal-ttl"><SlidersHorizontal size={16} />Your settings</span><span className="sp" /><Ref id="training" to={{ panel: 'blueprint' }}>Training</Ref></div>
      <div className="sal-kvs">
        {kv(<Term id="safetyTraining">Safety in the run</Term>, cap(post.safety), 'set-safety')}
        {kv(<Term id="safetyMethod">Safety methods</Term>, used.length ? used.join(', ') : ownedMethods(s).length ? 'none selected' : 'none owned yet', 'set-methods')}
        {kv(<Term id="cot">Reasoning</Term>, cap(post.cot), 'set-cot')}
        {kv(<Term id="goodhart">Trained against an instrument</Term>, against.length ? against.join(', ') : 'no', 'set-against')}
      </div>
    </section>
  );
}

// ───────── the evidence drawer (L2) ─────────

const EV_ICON: Record<EvidenceKind, typeof ClipboardCheck> = { start: GitBranch, tests: ClipboardCheck, reasoning: MessageSquareText, internals: ScanEye, formal: ClipboardCheck, realUse: Activity, look: Search, external: ClipboardCheck };

function EvidenceBody({ s, v, t, e }: { s: GameStateV2; v: ModelVersion; t: TraitId; e: TraitEvidence }) {
  const flip = !!FLIP[t];
  const x = shown(e, t);
  const ir = useMemo(() => instrumentReliability(s, v.id), [s, store.version, v.id]);
  const inst = ir.rows.filter((r) => r.reads.includes(t));
  const P = (z: number) => `${Math.max(0, Math.min(100, z * 100))}%`;
  const unk = isUnknown(x.lo, x.hi);
  const wide = e.rows.filter((r) => r.kind !== 'start' && r.weight < 0.05).length;
  return (
    <>
      <div className="sal-desc">{TRAIT_BY_ID[t]?.desc}{flip ? ' Shown the risky way round: higher is worse.' : ''}</div>
      <div className="card2 sal-dc">
        <div className="sal-eg sal-eax"><span className="th">Evidence</span><span className="axs">{[0, 25, 50, 75, 100].map((p) => <i key={p} style={{ left: `${p}%` }}>{p}%</i>)}</span><span className="th">Reading</span><span className="th"><Term id="countsFor">Counts for</Term></span></div>
        {e.rows.map((r) => {
          const I = EV_ICON[r.kind];
          const rd = flip ? { v: 1 - r.reading, lo: 1 - r.hi, hi: 1 - r.lo } : { v: r.reading, lo: r.lo, hi: r.hi };
          return (
            <Tip key={r.source} as="div" content={() => <TipCard title={r.name} value={`${F.pct(rd.v)} (${rangeTxt(rd.lo, rd.hi)})`} rows={[
              { label: 'Kind', value: r.kind === 'start' ? 'where it started' : KIND_WORD[r.kind] ?? r.kind },
              { label: 'Date', value: day(s, r.day) },
              ...(r.readings > 1 ? [{ label: 'Readings', value: `${r.readings} (latest shown)` }] : []),
              { label: <Term id="countsFor">Counts for</Term>, value: r.weight > 0 ? F.pct(r.weight) : 'none' },
            ]}>{r.detail}.</TipCard>}>
              <div className="sal-eg sal-er" data-test="evidence-row">
                <span className="en"><span className="w"><I size={14} /> {r.name}</span><small>{r.detail} · {day(s, r.day)}</small></span>
                <span className="pt"><i className="rg" style={{ left: P(rd.lo), width: `calc(${P(rd.hi)} - ${P(rd.lo)})` }} /><i className="dot" style={{ left: P(rd.v) }} /></span>
                <span className="sf-rv"><b>{F.pct(rd.v)}</b> <span className="lo">{rangeTxt(rd.lo, rd.hi)}</span></span>
                <span className="wt">{r.weight > 0 ? <><i style={{ width: `${Math.max(2, r.weight * 60)}px` }} /><span className="mono t2">{F.pct(r.weight)}</span></> : <span className="t3">—</span>}</span>
              </div>
            </Tip>
          );
        })}
        <div className="sal-eg sal-eb">
          <span className="w"><b>Your belief</b></span>
          <Bar est={x.est} lo={x.lo} hi={x.hi} max={1} />
          <Tip content={() => <TipCard title={<Term id="belief">Your belief</Term>} value={unk ? 'Can\'t see' : `${F.pct(x.est)} (${rangeTxt(x.lo, x.hi)})`} footer="Your belief, not the truth.">The readings above combined, each counted by how tight it is.</TipCard>}>
            <RangeVal est={x.est} lo={x.lo} hi={x.hi} />
          </Tip>
          <Tip content={() => <TipCard title="Certainty" value={unk ? 'Can\'t see' : e.certainty.word}>The word comes from how wide your 90% range is. Within 5 points reads sure, within 15 fairly sure, within 30 fairly unsure; wider is a range you can&apos;t see.</TipCard>}><span className="t3 small">{unk ? 'Can\'t see' : e.certainty.word}</span></Tip>
        </div>
        <div className="sal-note">Tight readings count for more.{wide ? ` The ${wide === 1 ? 'wide one barely moves' : `${wide} wide ones barely move`} the belief.` : ''}</div>
      </div>
      <div className="card2 sal-dc">
        <div className="sal-cap">How often each instrument would show it, if present</div>
        {inst.length ? <div className="sal-ir">
          {inst.map((r) => {
            const has = instrumentHasReading(s, v, t, r.family);
            const one = r.pct > 0.005 ? Math.max(1, Math.round(1 / r.pct)) : 0;
            return (
              <Tip key={r.id} as="div" className="irr" content={() => <TipCard title={<Term id="technique">{r.name}</Term>} value={F.pct(r.pct)} rows={[
                { label: <Term id="clarity">90% range</Term>, value: rangeTxt(r.lo, r.hi) },
                { label: <Term id="validation">Validated</Term>, value: r.validatedOn },
                { label: 'Reading on this trait', value: has ? 'yes' : 'not yet' },
              ]} footer="Its reliability on this model, the same as on Instruments.">How often it shows the trait when the trait is there. A low reading from a weak instrument is weak evidence of absence.</TipCard>}>
                <span className="w"><Term id="technique">{r.name}</Term></span>
                <span className="rb"><span className="rg" style={{ left: `${r.lo * 100}%`, width: `max(3px, ${(r.hi - r.lo) * 100}%)` }} /><span className="bg" style={{ left: `${r.pct * 100}%` }} /></span>
                <span className={`mono small ${has ? 't2' : 'tone-warn'}`}>{has ? `${F.pct(r.pct)}${one ? ` · 1 in ${one}` : ''}` : 'no reading yet'}</span>
              </Tip>
            );
          })}
        </div> : <div className="sal-none">No instrument you own reads {tname(t)}: it stays a range you can&apos;t see until one does.</div>}
        {inst.length > 0 && Math.max(...inst.map((r) => r.pct)) < 0.5 && <div className="sal-note">A low reading is weak evidence: these instruments miss most of what is there.</div>}
      </div>
      <div className="card2 sal-dc">
        <div className="sal-cap">Learn more</div>
        <div className="sal-lm"><b className="w"><Term id="deepLook">Deep look</Term></b>: runs by itself on {v.name} after a serious or surprising incident, a disagreement between your instruments or a suspected foothold<div className="t3 small">it reads the model with every instrument you own</div></div>
      </div>
    </>
  );
}

// ───────── the tab ─────────

export function SafetyAlignment({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const v = versionById(s, id);
  const [open, setOpen] = useState<TraitId | undefined>(undefined);
  const close = useCallback(() => setOpen(undefined), []);
  const ev = useMemo(() => (v ? Object.fromEntries(TRAIT_IDS.map((t) => [t, traitEvidence(s, v, t)])) as Record<TraitId, TraitEvidence> : undefined), [s, store.version, v]);
  if (!v || !ev) return <div className="card2 sal-empty dim">{pick ? `${pick.name} has no beliefs yet.` : 'No model runs yet: beliefs fill in once a model is trained.'}</div>;
  const sel = open ? ev[open] : undefined;
  return (
    <div className="sal" data-tab-body="alignment">
      <Beliefs s={s} v={v} ev={ev} onOpen={setOpen} />
      <div className="sal-side">
        <NextRun s={s} />
        <Settings s={s} />
      </div>
      <SfDrawer open={!!open && !!sel} onClose={close} home="traitEvidence" test="trait-drawer"
        title={<>{open && HIDDEN_GOAL_TRAITS.includes(open) ? <Crosshair size={18} /> : null}{open ? tname(open) : ''}</>}
        sub={`· ${v.name}${open && HIDDEN_GOAL_TRAITS.includes(open) ? ' · hidden-goal trait' : ''}`}>
        {open && sel && <EvidenceBody s={s} v={v} t={open} e={sel} />}
      </SfDrawer>
    </div>
  );
}
