// RESEARCH › Portfolio: the one drawer for every project, capability or safety (SPEC-RESEARCH §2.14, L2). The row's data in
// full: the track and result date, what it produces and the expected effect with its range, the chance it works and the
// drops so far, the candidates (source, belief range, status), what it improves, the results so far (a capability
// programme's falling returns, a safety programme's records), and what it gets (teams, engineers, compute, what limits it).
import { X } from 'lucide-react';
import { PROGRAMMES } from '../../../data/v2/agendas';
import { COLUMN_LABEL } from '../../../data/v2/teams';
import { programmeGets, programmeRates, resultRows, PROJECT_MAX_TEAMS } from '../../../engine/v2';
import type { CandidateView, Column, GameStateV2, ProgrammeGets, ProgrammeRate, ProjectView } from '../../../engine/v2';
import { store } from '../store';
import { ActBtn, Limit, Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import { ICON } from '../icons';
import * as F from '../fmt';
import { AREA_LANDS, AREA_NAME, COL_ICON, dispName, fracWord, KIND_CHIP, xf } from './researchWords';
import { curStep, effectWords, ResultEta, setUi, stepsOf, TagChip, teamsTip, Track, xrate } from './ProjectRow';
import { FTYPE, recordRows } from './resultRecord';

const RISK_OPTS = [{ v: 'safe', label: 'Safe' }, { v: 'balanced', label: 'Balanced' }, { v: 'speculative', label: 'Bold' }] as const;

/** The expected effect as a range strip on its own unit. */
function RangeStrip({ best, lo, hi, fmt }: { best: number; lo: number; hi: number; fmt: (x: number) => string }) {
  const pad = Math.max(0.002, (hi - lo) * 0.25);
  const a = Math.max(0, lo - pad);
  const b = Math.max(hi, best) + pad;
  const W = 560;
  const X0 = (v: number) => 40 + ((v - a) / (b - a)) * (W - 80);
  const ticks = Array.from({ length: 5 }, (_, i) => a + ((b - a) * i) / 4);
  return (
    <svg width={W} height={58} className="pf-range" data-test="range-strip">
      <line x1={40} y1={30} x2={W - 40} y2={30} stroke="#33435a" strokeWidth={2} />
      {ticks.map((t, i) => <g key={i}><line x1={X0(t)} y1={26} x2={X0(t)} y2={34} stroke="#4a5b72" /><text x={X0(t)} y={52} fill="#6b7c91" fontSize={11} textAnchor="middle" fontFamily="var(--mono)">{fmt(t)}</text></g>)}
      <rect x={X0(lo)} y={21} width={Math.max(2, X0(hi) - X0(lo))} height={18} rx={5} fill="rgba(155,107,224,.28)" stroke="#9b6be0" />
      <line x1={X0(best)} y1={15} x2={X0(best)} y2={45} stroke="#fff" strokeWidth={2.5} />
      <text x={Math.min(W - 120, X0(best) + 7)} y={13} fill="#fff" fontSize={12.5} fontWeight={650}>{fmt(best)} best guess</text>
      <text x={X0(lo)} y={13} fill="#9fb0c3" fontSize={11.5}>likely</text>
    </svg>
  );
}

function ideaWords(v: ProjectView, g?: ProgrammeGets): string {
  if (!g?.idea) return v.state === 'waiting' ? 'No idea under test: the team is finding ideas.' : 'No idea under test yet.';
  const pct = (g.idea.x - 1) * 100;
  const size = pct < 1 ? 'A small' : pct < 3 ? 'A mid-sized' : 'A large';
  const scale = g.idea.testedAtScale ? 'It has been tested at scale' : 'It has not been tried at scale yet';
  const how = g.idea.atScale === 'shrinks' ? 'and may shrink there' : g.idea.atScale === 'grows' ? 'and may grow there' : 'and should hold there';
  return `${size} change to the ${v.stack ? AREA_NAME[v.stack].toLowerCase() : 'recipe'}. ${scale}, ${how}.`;
}

// ───────── head and track ─────────
function DrawerHead({ v }: { v: ProjectView }) {
  const Ic = COL_ICON[v.column as Column] ?? ICON.research;
  return (
    <>
      <div className="pf-dh">
        <Ic size={18} className="dim" /><h2 data-test="drawer-title">{dispName(v.name)}</h2><span className="sp" />
        <button className="btn btn-sm btn-ghost" data-test="drawer-close" aria-label="Close" onClick={() => setUi('drawer', '')}><X size={16} /></button>
      </div>
      <div className="row-i pf-chips">
        <span className="kind">{KIND_CHIP[v.kind]}</span><TagChip tag={v.tag} />
        <span className="dim">{v.area}{v.rank ? ` · priority ${v.rank}` : ''}</span>
      </div>
    </>
  );
}

function FailedBlock({ v }: { v: ProjectView }) {
  return (
    <div className="pf-sec"><span className="tone-neg">{`The team gave up after ${v.maxDrops} weak ${v.binary ? 'approaches' : 'ideas'}; weak results can be bad luck.`}</span>
      <Tip content={() => <TipCard title={<Term id="odds">Chance it works on retry</Term>} value={F.pct(v.odds)} />}><span>Retry works with chance <b className="num">{F.pct(v.odds)}</b></span></Tip>
      <ActBtn id="research.reopen" params={{ id: v.id }} label="Retry (lower odds)" testId={`drawer-reopen.${v.id}`} />
    </div>
  );
}

function TrackBlock({ v, rate }: { v: ProjectView; rate: ProgrammeRate | undefined }) {
  const steps = stepsOf(v);
  return (
    <div className="pf-sec row-i" style={{ alignItems: 'flex-end', gap: 16 }}>
      <Track steps={steps} cur={curStep(v, steps)} frac={v.state === 'adopting' ? 1 : v.stageFrac} big testId={`drawer-track.${v.rowId}`} />
      <ResultEta v={v} rate={rate} />
    </div>
  );
}

// ───────── the expected effect and the chance it works ─────────
function EffectBlock({ v, g, rate }: { v: ProjectView; g: ProgrammeGets | undefined; rate: ProgrammeRate | undefined }) {
  const e = v.effect;
  const w = e ? effectWords(e) : undefined;
  const fmt = (x: number) => (e ? effectWords({ ...e, best: x, lo: x, hi: x }).best : '');
  return (
    <div className="pf-sec">
      <div className="cap">What it produces</div>
      <div className="pf-lead">{v.dept === 'cap' ? (v.unlock ? 'A one-off project: the team tries approaches until one works or it gives up.' : ideaWords(v, g)) : safetyLead(v)}</div>
      <div className="pf-kv">
        {e && w && <>
          <span className="k"><Term id="beliefBand">Expected effect</Term></span>
          <Tip content={() => <TipCard title="Expected effect" value={w.best} rows={[...(w.range ? [{ label: 'Likely range (9 in 10)', value: w.range }] : []), ...(g?.idea ? [{ label: 'Certainty', value: g.idea.certainty.word }] : [])]}>{v.stack ? `On the ${AREA_NAME[v.stack].toLowerCase()}, in the ${AREA_LANDS[v.stack]}.` : 'Best guess and its likely range.'}</TipCard>}>
            <span>{v.stack ? AREA_LANDS[v.stack] : ''} <b className="num">{w.best}</b>{w.range && <span className="dim num"> ({w.range})</span>}{g?.idea ? ` · ${g.idea.certainty.word}` : ''}</span>
          </Tip>
        </>}
      </div>
      {e && w?.range && <RangeStrip best={e.best} lo={e.lo} hi={e.hi} fmt={fmt} />}
      <CapKv v={v} g={g} rate={rate} />
      <ChanceKv v={v} />
    </div>
  );
}

function safetyLead(v: ProjectView): string {
  const it = v.improves;
  if (it) return `The next version of ${dispName(it.name)} (now version ${it.version}).`;
  if (v.binary) return 'A one-off project: the team tries approaches until one works or it gives up.';
  return `A new ${v.makes.kind}: ${dispName(v.makes.name)}.`;
}

/** Capability only: the programme's rate, how the effect behaves at scale, where it lands. */
function CapKv({ v, g, rate }: { v: ProjectView; g: ProgrammeGets | undefined; rate: ProgrammeRate | undefined }) {
  if (v.dept !== 'cap' || !v.stack) return null;
  return (
    <div className="pf-kv">
      {rate && <>
        <span className="k"><Term id="programmeRate">Rate</Term></span>
        <Tip content={() => <TipCard title="Rate" value={`≈ ${xrate(rate.xPerYear)} / yr`} rows={[{ label: 'Results a year', value: F.num(rate.perYear, 1) }, { label: 'One result takes', value: F.days(rate.cycleDays) }]}>At today&apos;s staffing (your estimate).</TipCard>}>
          <span>≈ <b className="num">{xrate(rate.xPerYear)}</b> / yr {AREA_NAME[v.stack].toLowerCase()} <span className="dim small">at today&apos;s staffing: ~{F.num(rate.perYear, 1)} results a year</span></span>
        </Tip>
      </>}
      {g?.idea && <>
        <span className="k"><Term id="scaleBehaviour">At scale</Term></span>
        <Tip content={() => <TipCard title="At scale" value={g.idea!.atScale} rows={[{ label: 'Tested at scale', value: g.idea!.testedAtScale ? 'yes' : 'not yet' }]}>Whether the effect grows, holds or shrinks from a small test to a full run.</TipCard>}>
          <span><span className={`chip2 ${g.idea.atScale === 'shrinks' ? 'warn' : g.idea.atScale === 'grows' ? 'good' : ''}`}>{g.idea.atScale}</span></span>
        </Tip>
      </>}
      <span className="k"><Term id="layer">Takes effect</Term></span>
      <span>{AREA_LANDS[v.stack]} {v.stack === 'pre' || v.stack === 'rlMid' || v.stack === 'rlCeil' ? <Ref id="nextRun" to={{ panel: 'blueprint' }}>next run</Ref> : null}</span>
    </div>
  );
}

const giveUpText = (v: ProjectView) => PROGRAMMES.find((p) => p.id === v.programme)?.giveUpText;

/** The chance it works with the drops so far, what is improved and (safety) why a programme gets stuck. */
function ChanceKv({ v }: { v: ProjectView }) {
  const stuck = giveUpText(v);
  return (
    <div className="pf-kv">
      {v.odds < 1 && <>
        <span className="k"><Term id="odds">Chance it works</Term></span>
        <Tip content={() => <TipCard title={<Term id="odds">Chance it works</Term>} value={F.pct(v.odds)}>Your current odds, from attempts so far (each retry halves them).</TipCard>}>
          <span><b className="num">{F.pct(v.odds)}</b>{v.maxDrops > 0 && <span className="dim"> · {v.binary ? 'approaches' : 'ideas'} dropped <b className="num">{v.drops} of {v.maxDrops}</b></span>}</span>
        </Tip>
      </>}
      {v.improves && <>
        <span className="k">Improves</span>
        <Tip content={() => <TipCard title={dispName(v.improves!.name)} value={F.pct(v.improves!.est)} rows={[{ label: 'Version', value: String(v.improves!.version) }, { label: 'Your estimate', value: `${F.pct(v.improves!.est)} ± ${F.pct(v.improves!.estSd)}` }]}>What you rate it at now; the next version adds to it.</TipCard>}>
          <span><b>{dispName(v.improves.name)}</b> version {v.improves.version} <span className="dim num">{F.pct(v.improves.est)}</span> <Ref id="instruments" to={{ panel: 'safety' }}>Safety</Ref></span>
        </Tip>
      </>}
      {stuck && <><span className="k">If it fails</span><span className="dim small">{stuck}</span></>}
    </div>
  );
}

// ───────── candidates ─────────
const SRC_WORD = { human: 'your scientists', ai: 'AI' } as const;
function CandidateRow({ c, i }: { c: CandidateView; i: number }) {
  const w = effectWords(c.effect);
  return (
    <div className="pf-cand" data-test="candidate">
      <span className="dim">Idea {i + 1}</span>
      <span>{c.src ? <Tip content={() => <TipCard title={<Term id="ideaSources">Who proposed it</Term>}>{c.src === 'ai' ? 'Proposed by your AI staff. A saboteur can plant a dud here, so an AI-proposed idea is less certain.' : 'Proposed by your scientists.'}</TipCard>}><span className={`chip2 ${c.src === 'ai' ? 'warn' : ''}`}>{SRC_WORD[c.src]}</span></Tip> : <span className="dim">—</span>}</span>
      <span className="num">{w.best}{w.range && <span className="dim"> {w.range}</span>}</span>
      <span className={c.status === 'testing' ? 'tone-pos' : 'dim'}>{c.status === 'testing' ? 'in test' : 'waiting'}</span>
    </div>
  );
}
function Candidates({ v }: { v: ProjectView }) {
  if (!v.candidates.length || v.binary) return null;
  return (
    <div className="pf-sec">
      <div className="cap">Ideas held</div>
      {v.candidates.map((c, i) => <CandidateRow key={i} c={c} i={i} />)}
    </div>
  );
}

// ───────── results so far ─────────
/** A capability programme: results so far, falling returns, built in. */
function CapResults({ s, v, g }: { s: GameStateV2; v: ProjectView; g: ProgrammeGets | undefined }) {
  if (!v.line) return null;
  const nextShare = 1 / Math.max(1, v.line.harder);
  // Believed: Σ the estimates of this programme's kept results (the last 30 results of the lab are kept).
  const kept = (s.player.research.adopted ?? []).filter((a) => a.id === v.id);
  const builtX = Math.pow(10, kept.reduce((a, x) => a + x.est, 0));
  return (
    <div className="pf-sec">
      <div className="cap">Results so far</div>
      <div className="row-i" style={{ gap: 22 }}>
        <Tip content={() => <TipCard title={<Term id="linePool">Returns falling</Term>} value={`~${fracWord(nextShare)} of the first`}>The next result against the programme&apos;s first, from the research it has had so far.</TipCard>}>
          <svg width={250} height={70} data-test="returns-bars">
            <rect x={0} y={10} width={56} height={44} rx={3} fill="#9b6be0" opacity={1} /><text x={28} y={66} fill="#9fb0c3" fontSize={11} textAnchor="middle">first</text>
            <rect x={72} y={10 + 44 * (1 - nextShare)} width={56} height={44 * nextShare} rx={3} fill="#7a52b8" /><text x={100} y={66} fill="#9fb0c3" fontSize={11} textAnchor="middle">next</text>
            <text x={146} y={30} fill="#fff" fontSize={18} fontWeight={650}>~{fracWord(nextShare)}</text>
            <text x={146} y={48} fill="#9fb0c3" fontSize={11.5}>the size of the first</text>
          </svg>
        </Tip>
        <div className="pf-kv" style={{ flex: 1 }}>
          <span className="k">Built in</span>
          <Tip content={() => <TipCard title="Built in" rows={[{ label: 'Results', value: String(v.line!.gen) }, { label: 'Waiting to be built in', value: String(v.line!.pending) }, ...(kept.length ? [{ label: `Your estimate, last ${kept.length} result${kept.length === 1 ? '' : 's'}`, value: xf(builtX) }] : [])]}>Your estimate of what they added (believed until a model trained with them is measured).</TipCard>}>
            <span><b className="num">{v.line.gen}</b> results{v.stack && kept.length ? <> · <b className="num">{xf(builtX)}</b> {AREA_NAME[v.stack].toLowerCase()}{kept.length < v.line.gen ? <span className="dim small"> (last {kept.length})</span> : null}</> : null}</span>
          </Tip>
          <span className="k">Dropped</span>
          <Tip content={() => <TipCard title="Dropped ideas" value={String(v.drops)}>Ideas that tested weak and were dropped.</TipCard>}><span><b className="num">{v.drops}</b> ideas</span></Tip>
          <span className="k">Waiting to test</span>
          <Tip content={() => <TipCard title="Ideas found" value={String(g?.waitingIdeas ?? v.cands)}>{`Ideas the team has found; it tests one once it has ${v.pickAt}.`}</TipCard>}><span><b className="num">{g?.waitingIdeas ?? v.cands}</b> ideas</span></Tip>
        </div>
      </div>
    </div>
  );
}

const SHOWN_RESULTS = 6;
/** A safety programme: its records, newest first (the R9 results log), each with its record on hover. */
function SafResults({ s, v }: { s: GameStateV2; v: ProjectView }) {
  const rows = resultRows(s).filter((r) => r.programme === v.programme).reverse();
  return (
    <div className="pf-sec" data-test="results">
      <div className="cap">Results so far</div>
      {!rows.length && <div className="dim small">None yet: its first result is the project above.</div>}
      {rows.slice(0, SHOWN_RESULTS).map((f) => {
        const ft = FTYPE[f.type];
        return (
          <div className="pf-res" key={f.id} data-result={f.id}>
            <span className={`ftype2 ${ft.tone}`}><ft.icon size={12} />{ft.label}</span>
            <Tip content={() => <TipCard title={f.title} rows={recordRows(s, f)} />}><span className="ellip">{f.title}</span></Tip>
            {f.published && <span className="tag2 good">published</span>}
          </div>
        );
      })}
      <div className="row-i small">
        {rows.length > SHOWN_RESULTS && <span className="dim">+{rows.length - SHOWN_RESULTS} older</span>}
        <Ref id="safetyResults" to={{ panel: 'safety', tab: 'instruments', anchor: 'findings' }}>All results, publish</Ref>
      </div>
    </div>
  );
}

// ───────── what it gets ─────────
function TeamsRow({ v }: { v: ProjectView }) {
  const name = dispName(v.name);
  return (
    <span className="row-i">
      <Tip content={teamsTip(v)}><span><b className="num">{v.teams.length}</b> team{v.teams.length === 1 ? '' : 's'}{v.teams[0]?.specialty ? ` · ${COLUMN_LABEL[v.teams[0].specialty as Column]}` : ''}</span></Tip>
      {v.teams.some((t) => t.match) && <Tip content={() => <TipCard title={<Term id="specialtyBonus">Right field</Term>}>A team in its own field works faster on it.</TipCard>}><span className="chip2 good"><ICON.check size={11} /> right field</span></Tip>}
      <span className="dim small"><Term id="teamsWanted">wanted</Term> {v.auto ? 'auto' : v.want}</span>
      <ActBtn id="research.want" testId={`want-down.${v.id}`} ariaLabel={`Fewer teams wanted for ${name}`} params={{ id: v.id, n: Math.max(0, v.want - 1) }} icon={ICON.minus} label="" block={v.want <= 0 && !v.auto ? 'Already 0 (paused)' : undefined} />
      <ActBtn id="research.want" testId={`want-up.${v.id}`} ariaLabel={`More teams wanted for ${name}`} params={{ id: v.id, n: Math.min(PROJECT_MAX_TEAMS, v.want + 1) }} icon={ICON.plus} label="" block={v.want >= PROJECT_MAX_TEAMS ? `At most ${PROJECT_MAX_TEAMS} teams` : undefined} />
      <Tip content={() => <TipCard title={<Term id="teamsWantedAuto">Auto</Term>} value={v.auto ? 'on' : 'off'}>Let the game pick the number by priority and fit.</TipCard>}>
        <button className={`btn btn-sm ${v.auto ? 'on' : 'btn-ghost'}`} data-act={`want-auto.${v.id}`} aria-pressed={v.auto} aria-label={`Auto teams wanted for ${name}`} onClick={() => store.act('research.want', v.auto ? { id: v.id, n: v.want } : { id: v.id, auto: true })}>Auto</button>
      </Tip>
      <Limit id="research.maxTeams" tone={v.want >= PROJECT_MAX_TEAMS ? 'warn' : 'quiet'}>max {PROJECT_MAX_TEAMS}</Limit>
    </span>
  );
}

function GetsBlock({ v, g }: { v: ProjectView; g: ProgrammeGets | undefined }) {
  const safe = v.dept === 'saf';
  const h = g?.h100e ?? 0;
  const myLim = v.bound === 'compute' ? 'compute' : v.bound === 'labour' ? 'research engineers' : undefined;
  return (
    <div className="pf-sec">
      <div className="cap">Gets</div>
      <div className="pf-kv">
        <span className="k"><Term id="roleSci">Science</Term></span>
        <TeamsRow v={v} />
        <span className="k"><Term id="roleRE">Research engineers</Term></span>
        <Tip content={() => <TipCard title="Research engineers on it" value={`${F.num(v.re, 1)} ${safe ? 'people' : 'teams'}`} rows={[{ label: 'Work done on it', value: `${F.num(v.reEff, 1)} ${safe ? 'people' : 'team-equivalents'}` }, { label: <Term id="workDone">AI help</Term>, value: `× ${F.num(v.reEff / Math.max(1e-9, v.re), 1)}` }]}>Each project in testing first gets its base need, in priority order; the engineers left after every need speed up the running ones, shared evenly.</TipCard>}>
          <span><b className="num">{F.num(v.re, 1)}</b> {safe ? 'people' : 'teams'} {v.limited ? <span className="tone-warn small">less than it asks for</span> : v.re <= 0 ? <span className="dim small">(none while it finds ideas)</span> : null}</span>
        </Tip>
        <span className="k"><Term id="expCompute">Experiment compute</Term></span>
        <span className="row-i">
          <Tip content={() => <TipCard title="Experiment compute" value={`${F.h100e(h)} H100e`} rows={safe ? [] : [{ label: 'Share of experiment compute', value: F.pct(g?.shareOfExperiments ?? 0) }]}>Yesterday&apos;s experiment compute on this project.</TipCard>}>
            <span>{!safe && <><b className="num">{fracWord(g?.shareOfExperiments ?? 0)}</b> of it · </>}<b className="num">{F.h100e(h)}</b> H100e</span>
          </Tip>
          <Ref id="expCompute" to={{ panel: 'lab', anchor: 'split' }}>{safe ? 'safety compute' : 'experiment compute'}</Ref>
        </span>
        <span className="k"><Term id="bottleneck">Limited by</Term></span>
        <span>{v.limited ? 'research engineers' : myLim ?? <span className="dim">nothing yet (finding ideas)</span>}</span>
        {v.aiShare > 0.005 && <><span className="k"><Term id="aiDoneShare">AI share</Term></span><Tip content={() => <TipCard title={<Term id="aiDoneShare">AI share of its tests</Term>} value={F.pct(v.aiShare)}>Share of the work in its tests that AI staff do.</TipCard>}><span><b className="num">{F.pct(v.aiShare)}</b> <span className="dim small">of the work in its tests</span></span></Tip></>}
      </div>
    </div>
  );
}

function RiskBlock({ v, risk }: { v: ProjectView; risk: string }) {
  if (v.binary || v.state === 'failed') return null;
  return (
    <div className="pf-sec">
      <div className="cap"><Term id="riskPolicy">Idea choice</Term></div>
      <div className="row-i">
        <span className="seg" data-test="risk-policy">{RISK_OPTS.map((o) => <button key={o.v} className={`seg-btn ${risk === o.v ? 'active' : ''}`} data-opt={o.v} onClick={() => store.act('research.risk', { risk: o.v })}>{o.label}</button>)}</span>
        <span className="dim small">which ideas every team tries first (lab-wide)</span>
      </div>
    </div>
  );
}

// ───────── the drawer ─────────
function Footer({ v }: { v: ProjectView }) {
  return (
    <div className="pf-sec row-i">
      {v.state !== 'failed' && v.rank > 0 && <ActBtn id="research.dequeue" params={{ id: v.id }} icon={X} label="Remove from the list" testId={`dequeue.${v.rowId}`} />}
      <span className="sp" />
      <button className="btn btn-sm btn-ghost" data-test="drawer-tree" onClick={() => { setUi('sel', v.id); setUi('drawer', ''); store.setTab('research', 'tree'); }}>Discoveries ›</button>
    </div>
  );
}

/** The drawer body. `list`: the capability rows, so a capability project's share of the experiment compute reads against the others. */
export function ProjectDrawer({ s, v, list }: { s: GameStateV2; v: ProjectView; list: ProjectView[] }) {
  const cap = v.dept === 'cap';
  const rate = cap ? programmeRates(s, list).find((r) => r.id === v.id) : undefined;
  const g = programmeGets(s, cap ? list : [v]).find((x) => x.id === v.id);
  const failed = v.state === 'failed';
  return (
    <>
      <DrawerHead v={v} />
      {v.projectName && <div className="dim small" data-test="drawer-project">Working on: {dispName(v.projectName)}</div>}
      {failed ? <FailedBlock v={v} /> : <TrackBlock v={v} rate={rate} />}
      <EffectBlock v={v} g={g} rate={rate} />
      <Candidates v={v} />
      {cap ? <CapResults s={s} v={v} g={g} /> : <SafResults s={s} v={v} />}
      {!failed && <GetsBlock v={v} g={g} />}
      <RiskBlock v={v} risk={s.player.research.risk ?? 'balanced'} />
      <Footer v={v} />
    </>
  );
}
