// RESEARCH › Portfolio: the one row for every project, capability or safety (SPEC-RESEARCH §2.14).
// `#rank · tag Name · what it produces · stage track · result in N d · chance it works · expected effect with its range ·
// teams · AI share of its tests · what limits it`. A safety programme's row is its current project. L1 only: the rest
// (candidates, drops, results, inputs) is the drawer (ProjectDrawer.tsx). Reads beliefs and facts only (projectView).
import { type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';
import { optionsOf, PROJECT_BY_ID } from '../../../data/v2/tree';
import { COLUMN_LABEL } from '../../../data/v2/teams';
import { stagesOfView } from '../../../engine/v2';
import type { Column, ProgrammeRate, ProjectEffect, ProjectTag, ProjectView } from '../../../engine/v2';
import { store } from '../store';
import { ActBtn, Term, Tip, TipCard } from '../ui';
import { ICON } from '../icons';
import * as F from '../fmt';
import { AREA_LANDS, AREA_NAME, COL_ICON, dispName, STAGE_LABEL, STAGE_TERM, xf } from './researchWords';

export const ui = (k: string, d = '') => store.tab[`research.${k}`] ?? d;
export const setUi = (k: string, v: string) => store.setTab(`research.${k}`, v);
/** A yearly × at two decimals below ×2, one above. */
export const xrate = (v: number) => xf(v, v < 1.995 ? 2 : 1);
/** Days to a result: "~3", "<1". */
export const dd = (d: number) => (!Number.isFinite(d) ? '—' : d < 1 ? '<1' : `~${Math.round(d)}`);

// ───────── effect words ─────────
/** The expected effect's best guess and its likely range, each in the effect's own unit (× on an area, % of reliability /
 *  stop rate / strength, points of the improved item). */
export function effectWords(e: ProjectEffect): { best: string; range: string } {
  const n = (x: number) => (x * 100 < 10 ? (x * 100).toFixed(1) : String(Math.round(x * 100)));
  const w = e.unit === 'x' ? { best: xf(e.best), lo: xf(e.lo), hi: xf(e.hi) }
    : e.unit === 'pct' ? { best: F.pct(e.best), lo: F.pct(e.lo), hi: F.pct(e.hi) }
      : { best: `+${n(e.best)} pts`, lo: n(e.lo), hi: n(e.hi) };
  // No range to show before a candidate has been tested: the band has collapsed to the best guess.
  if (w.lo === w.hi) return { best: w.best, range: '' };
  return { best: w.best, range: e.unit === 'x' ? `${w.lo}–${w.hi.slice(1)}` : e.unit === 'pts' ? `+${w.lo}–${w.hi} pts` : `${w.lo}–${w.hi}` };
}
/** What the effect measures, for a safety project (the tag says what it gives). */
export const EFFECT_WHAT: Record<ProjectTag, string> = { capability: '', see: 'reliability', stop: 'stop rate', fix: 'strength', unlock: '' };

// ───────── tag ─────────
const TAG_TIP: Record<ProjectTag, string> = {
  capability: 'It makes models stronger or cheaper.',
  see: 'Its next result helps you see what a model is like (an instrument).',
  stop: 'Its next result helps stop a model acting badly (a safeguard).',
  fix: 'Its next result changes the model itself (a training method).',
  unlock: 'Its next result opens something new (a tool, a harness, an option).',
};
export function TagChip({ tag }: { tag: ProjectTag }) {
  return <Tip content={() => <TipCard title={<Term id="outputTag">{tag}</Term>}>{TAG_TIP[tag]}</TipCard>}><span className={`otag ${tag}`}>{tag}</span></Tip>;
}

// ───────── track ─────────
export interface Step { id: string; label: string; term: string; tip: ReactNode }
export function Track({ steps, cur, frac, big, testId }: { steps: Step[]; cur: number; frac: number; big?: boolean; testId?: string }) {
  return (
    <div className={`pf-track ${big ? 'big' : ''}`} data-test={testId} data-stage={steps[cur]?.id ?? 'none'}>
      {steps.map((st, i) => (
        <Tip key={st.id} as="div" className={`pf-stg ${i < cur ? 'done' : i === cur ? 'cur' : ''}`} content={() => <TipCard title={<Term id={st.term}>{st.label}</Term>} value={i < cur ? 'done' : i === cur ? F.pct(frac) : 'later'}>{st.tip}</TipCard>}>
          <div className="bb"><i style={{ width: `${i < cur ? 100 : i === cur ? Math.round(frac * 100) : 0}%` }} /></div>
          <div className="sl">{st.label}</div>
        </Tip>
      ))}
    </div>
  );
}

function stepTip(v: ProjectView, st: string): string {
  const things = v.binary ? 'approaches' : 'ideas';
  if (st === 'ideation') return `Scientists find ${things}; the team tests one once it has ${v.pickAt} (found ${v.cands}).`;
  if (st === 'small') return v.binary ? `Research engineers test the approach with experiment compute: it works or it does not (chance ${F.pct(v.odds)}).` : 'Research engineers test the idea at small scale with experiment compute.';
  if (st === 'scale') return v.dept === 'saf' ? 'The result is tested on your frontier model: the effect it really has there.' : 'The idea is tested at scale: effects can grow, hold or shrink.';
  return v.adoption ? `Engineers build it into your recipe: ${F.num(v.adoption.tw, 1)} team-weeks left.` : 'Engineers build the result into your recipe.';
}
/** The track of a project: ideas, tests, and (capability) the build-in. */
export function stepsOf(v: ProjectView): Step[] {
  return stagesOfView(v).map((st) => ({
    id: st, label: v.dept === 'saf' && st === 'scale' ? 'Frontier test' : v.binary && st === 'small' ? 'Test' : STAGE_LABEL[st],
    term: v.dept === 'saf' && st === 'scale' ? 'stageFrontier' : STAGE_TERM[st], tip: stepTip(v, st),
  }));
}
export const curStep = (v: ProjectView, steps: Step[]) => Math.max(0, steps.findIndex((x) => x.id === v.stage));

// ───────── teams ─────────
export function Pips({ n, want, why }: { n: number; want: number; why: () => ReactNode }) {
  const k = Math.max(n, want, 1);
  return (
    <Tip content={why}>
      <span className="pf-teams" data-test="teams">
        <span className="pips">{Array.from({ length: Math.min(6, k) }, (_, i) => <i key={i} className={i >= n ? 'w' : ''} />)}</span>
        {n ? `${n} team${n > 1 ? 's' : ''}` : <span className={want > 0 ? 'tone-warn' : ''}>no team</span>}
      </span>
    </Tip>
  );
}
export function teamsTip(v: ProjectView) {
  return () => (
    <TipCard title={<Term id="teamsWanted">Teams</Term>} value={`${v.teams.length} of ${v.want} wanted${v.auto ? ' (auto)' : ''}`} rows={v.teams.map((t, i) => ({ label: `${t.specialty ? COLUMN_LABEL[t.specialty as Column] : 'Science'} team ${i + 1}`, value: t.match ? 'right field' : '' }))}>
      {v.teams.length < v.want ? 'Higher-priority projects took the free teams. ' : ''}The game places science teams down the list; change teams wanted in the card.
    </TipCard>
  );
}

// ───────── what it produces ─────────
/** Row text: what the project produces and where it lands. */
export function Produces({ v }: { v: ProjectView }) {
  const m = v.makes;
  if (v.dept === 'cap' && v.stack) return <span className="pf-mk"><span className="u">{AREA_NAME[v.stack].toLowerCase()}</span> <span className="dim">· {AREA_LANDS[v.stack]}</span></span>;
  if (v.dept === 'cap' && m.kind === 'effect') return <span className="pf-mk dim">domain effect</span>;
  if (m.kind === 'unlock') {
    const opts = optionsOf(v.id);
    const name = <b>{dispName(PROJECT_BY_ID[v.id]?.name ?? m.name)}</b>;
    return opts.length
      ? <Tip content={() => <TipCard title="Unlocks" rows={opts.map(([slot, val]) => ({ label: slot, value: F.words(val) }))}>When it works, engineers build it in and the option opens on the Next run or Products.</TipCard>}><span className="pf-mk">unlocks {name}</span></Tip>
      : <span className="pf-mk">unlocks {name}</span>;
  }
  const what = m.version ? `version ${m.version} of` : `new ${m.kind}:`;
  return <span className="pf-mk">{what} <Term id={m.kind === 'safeguard' ? 'controlLayer' : m.kind === 'method' ? 'safetyMethod' : 'technique'}>{dispName(m.name)}</Term></span>;
}

// ───────── result in N days ─────────
export function ResultEta({ v, rate }: { v: ProjectView; rate?: ProgrammeRate | undefined }) {
  const text = v.state === 'adopting' ? <>build-in <b className="num">{dd(v.adoption?.eta ?? Infinity)} d</b></>
    : v.want === 0 && !v.teams.length && v.stage === 'ideation' ? <span className="dim">paused · 0 teams wanted</span>
    : !v.teams.length && v.stage === 'ideation' ? <span className="dim">waits for a team</span>
    : v.state === 'waiting' && v.wait ? <span className="tone-warn">{v.wait}</span>
    : !Number.isFinite(v.eta) ? <span className="tone-warn">stalled</span>
    : <>{v.kind === 'line' ? 'next result' : 'result'} <b className="num">{dd(v.eta)} d</b></>;
  const part = (x: number) => (Number.isFinite(x) ? F.days(x) : '—');
  return (
    <Tip content={() => <TipCard title={v.kind === 'line' ? 'Next result' : 'Result'} value={Number.isFinite(v.eta) ? F.days(v.eta) : '—'} rows={[
      { label: <Term id="stageIdeation">Ideas</Term>, value: part(v.etaParts.ideation) },
      { label: <Term id="stageSmall">{v.binary ? 'Test' : v.dept === 'saf' ? 'Small and frontier tests' : 'Small and big tests'}</Term>, value: part(v.etaParts.experiments) },
      ...(rate ? [{ label: 'Next result, best guess', value: <span>{xf(rate.next.x)} {rate.area?.toLowerCase()} <span className="dim">({xf(rate.next.range[0])}–{xf(rate.next.range[1])}, {rate.next.certainty.word})</span></span> }] : []),
    ]}>At today&apos;s teams, research engineers and compute (your estimate). A dropped idea restarts the ideas step.</TipCard>}>
      <span className="pf-eta" data-test={`next.${v.id}`}>{text}</span>
    </Tip>
  );
}

// ───────── chance it works, expected effect, AI share, limit ─────────
function Chance({ v }: { v: ProjectView }) {
  if (v.odds >= 1) return null;
  return (
    <Tip content={() => <TipCard title={<Term id="odds">Chance it works</Term>} value={F.pct(v.odds)} rows={[{ label: 'Ideas dropped', value: `${v.drops} of ${v.maxDrops}` }, { label: 'Retries', value: String(v.spec) }]}>Your current odds, from attempts so far.</TipCard>}>
      <span className="pf-odds dim" data-test="chance">chance it works <b className="num">{F.pct(v.odds)}</b></span>
    </Tip>
  );
}

function EffectCell({ v }: { v: ProjectView }) {
  const e = v.effect;
  if (!e) return v.binary ? <span className="pf-eff" /> : <span className="pf-eff dim">expected effect after its first test</span>;
  const w = effectWords(e);
  const what = EFFECT_WHAT[v.tag];
  return (
    <Tip content={() => <TipCard title={<Term id="beliefBand">Expected effect</Term>} value={w.best} rows={w.range ? [{ label: 'Likely range (9 in 10)', value: w.range }] : []}>{effectTip(v)}</TipCard>}>
      <span className="pf-eff" data-test={`effect.${v.id}`}><b className="num">{w.best}</b>{w.range && <span className="dim num"> {w.range}</span>}{what && <span className="u"> {what}</span>}</span>
    </Tip>
  );
}
function effectTip(v: ProjectView): string {
  if (v.dept === 'cap') return v.kind === 'line' ? 'What its next result is expected to add (your estimate).' : 'Best guess and its likely range for the idea under test.';
  const it = v.improves;
  return it ? `The gain of the next version over ${dispName(it.name)} as you rate it now (${F.pct(it.est)}).` : `What the new ${v.makes.kind} is expected to read at, from the published range until a test.`;
}

function AiShare({ v }: { v: ProjectView }) {
  if (!(v.aiShare > 0.005)) return null;
  return <Tip content={() => <TipCard title={<Term id="aiDoneShare">AI share of its tests</Term>} value={F.pct(v.aiShare)}>Share of the work in its tests that AI staff do. A result AI tested is less certain unless people spot-check it.</TipCard>}><span className="pf-ai dim" data-test="ai-share">AI <b className="num">{F.pct(v.aiShare)}</b></span></Tip>;
}

function LimitFlag({ v }: { v: ProjectView }) {
  if (!v.limited) return null;
  return <Tip content={() => <TipCard title="Limited by research engineers">Its tests get fewer research engineers than they ask for. Check the AI staff and needs tab of Lab.</TipCard>}><span className="plim" data-test="limited"><ICON.alert size={12} /> limited by research engineers</span></Tip>;
}

// ───────── drag and drop ─────────
/** The ids of a department's ranked rows in the order the action takes (`to` is a place in it). */
export interface Rows { order: string[]; ids: string[]; dept: 'cap' | 'saf' }
function dropProps(v: ProjectView, rows: Rows) {
  const at = rows.order.indexOf(v.rowId);
  const mine = (from: string) => (rows.dept === 'saf' ? from.startsWith('line:') : rows.ids.includes(from));
  return {
    draggable: v.state !== 'failed',
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData('text/plain', v.rowId); e.dataTransfer.effectAllowed = 'move'; },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const from = e.dataTransfer.getData('text/plain');
      if (!from || from === v.rowId || !mine(from)) return;
      if (rows.order.includes(from) && at >= 0) store.act('research.move', { id: from, to: at });
      else if (rows.dept === 'saf') store.act('research.queue', at >= 0 ? { id: from, at } : { id: from });
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter') { e.preventDefault(); setUi('drawer', v.rowId); return; }
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const target = rows.ids[rows.ids.indexOf(v.rowId) + (e.key === 'ArrowUp' ? -1 : 1)];
      if (target && rows.order.includes(target)) store.act('research.move', { id: v.rowId, to: rows.order.indexOf(target) });
    },
  };
}

// ───────── the row ─────────
function RankTip({ v }: { v: ProjectView }) {
  const failed = v.state === 'failed';
  return (
    <Tip content={() => <TipCard title={<Term id="projectQueue">Priority</Term>} value={failed ? 'off the list' : v.rank ? `#${v.rank}` : 'not ranked'}>
      {v.dept === 'saf' && !v.rank ? 'You have not ranked it: it takes spare safety teams by value. Drag it up to give it the next free team. ' : ''}Teams, research engineers and compute go down the list. Drag a card, or Alt+↑ / Alt+↓ on a focused card, to reorder.</TipCard>}>
      <span className="pr num">{failed ? '' : v.rank || '·'}</span>
    </Tip>
  );
}

function FailedLine({ v }: { v: ProjectView }) {
  const things = v.binary ? 'approaches' : 'ideas';
  return (
    <div className="r2">
      <Tip content={() => <TipCard title={<Term id="reopenSpeculative">Failed</Term>} rows={[{ label: 'Ideas dropped', value: String(v.maxDrops) }, { label: 'Chance if retried', value: F.pct(v.odds) }]}>Retry: the chance halves, the expected effect falls and its range widens.</TipCard>}>
        <span className="pf-fail"><ICON.alert size={12} /> Failed</span>
      </Tip>
      <Tip content={() => <TipCard title={<Term id="odds">Chance it works on retry</Term>} value={F.pct(v.odds)}>Weak results can be bad luck.</TipCard>}>
        <span className="small">{`${v.maxDrops} ${things} dropped`} · retry at lower odds: <Term id="odds">chance it works</Term> <b className="num">{F.pct(v.odds)}</b></span>
      </Tip>
      <span className="sp" />
      <span onClick={(e) => e.stopPropagation()}><ActBtn id="research.reopen" params={{ id: v.id }} label="Retry" testId={`reopen.${v.id}`} /></span>
    </div>
  );
}

export function ProjectRow({ v, rate, rows }: { v: ProjectView; rate?: ProgrammeRate | undefined; rows: Rows }) {
  const Ic = COL_ICON[v.column as Column] ?? ICON.research;
  const failed = v.state === 'failed';
  const sel = ui('drawer') === v.rowId;
  const steps = stepsOf(v);
  return (
    <div className={`pf-card s-${v.dept} ${sel ? 'sel' : ''} ${failed ? 'failed' : ''} ${v.dept === 'saf' && !v.teams.length ? 'dimc' : ''}`} data-card={v.rowId} data-project={v.id} data-dept={v.dept} tabIndex={0}
      aria-label={`${dispName(v.name)}. Enter opens its card; Alt+Up or Alt+Down moves it.`} {...dropProps(v, rows)} onClick={() => setUi('drawer', sel ? '' : v.rowId)}>
      <div className="r1">
        {!failed && <span className="grip"><GripVertical size={13} /></span>}
        <RankTip v={v} />
        <Ic size={14} className="dim" />
        <span className="nm">{dispName(v.name)}</span>
        <TagChip tag={v.tag} />
        <Produces v={v} />
        <span className="sp" />
        <LimitFlag v={v} />
        <Pips n={v.teams.length} want={v.want} why={teamsTip(v)} />
      </div>
      {failed ? <FailedLine v={v} /> : (
        <div className="r2">
          <Track steps={steps} cur={curStep(v, steps)} frac={v.state === 'adopting' ? 1 : v.stageFrac} testId={`track.${v.rowId}`} />
          <ResultEta v={v} rate={rate} />
          <Chance v={v} />
          <EffectCell v={v} />
          <AiShare v={v} />
        </div>
      )}
    </div>
  );
}
