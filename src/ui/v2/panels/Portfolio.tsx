// RESEARCH › Portfolio (UB-6; UI-IA §1 Portfolio, approved mockups design/ux/mockups/rd/portfolio.png, portfolio-drawer.png;
// DATA.md "RESEARCH › Portfolio"). L1: the Limited-by strip (verdict words only; numbers live in LAB), the science-team
// split (read-only: set in LAB), one board with Capability and Safety side by side in priority order, one row format for
// every project (ProjectRow.tsx; a safety programme's row is its current project). L2: the one drawer (ProjectDrawer.tsx).
// L3: tooltips. HOME of: priority order (both columns), stage, next result, chance it works, expected effect, a project's
// Gets. Reads beliefs, measurements and facts only (UB-2 readouts).
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  addableProjects, capPriorityList, engine, programmeRates, reAllocView, safPriorityList, teamGain, teamsOfKey,
} from '../../../engine/v2';
import type { GameStateV2, ProgrammeRate, ProjectView } from '../../../engine/v2';
import { lineNodeId } from '../../../data/v2/tree';
import { store, useV2 } from '../store';
import { Term, Tip, TipCard } from '../ui';
import { GoBtn, Ref } from '../kit';
import { ICON } from '../icons';
import { SPHERE } from '../theme';
import './portfolio.css';
import { dispName, KIND_CHIP } from './researchWords';
import { ProjectRow, setUi, ui, type Rows } from './ProjectRow';
import { ProjectDrawer } from './ProjectDrawer';

// ───────── Limited by strip ─────────
type SegState = 'on' | 'mid' | 'off' | 'bad';
interface Seg { k: string; name: string; term: string; icon: typeof ICON.L; st: SegState; word: string; tip: string }
function limitSegs(s: GameStateV2): Seg[] {
  const p = s.player;
  const lim = engine.production(s, 'player').label;
  const re = reAllocView(s);
  const nRE = teamsOfKey(p, 're.cap').length;
  const nSci = teamsOfKey(p, 'sci.cap').length;
  const exp = p.split.experiments * p.computeOnline;
  const idleSci = capPriorityList(s).idleTeams.length;
  const reShort = re.needs.some((n) => n.short > 1e-6 && Number.isFinite(n.demand));
  const sciGain = teamGain(s, { role: 'sci', dept: 'cap', specialty: 'pretraining' }).amount;
  const compute: Seg = exp <= 0
    ? { k: 'compute', name: 'Compute', term: 'computeBound', icon: ICON.compute, st: 'bad', word: 'None for experiments', tip: 'No compute on research experiments: no capability project can test anything.' }
    : lim === 'compute-bound' ? { k: 'compute', name: 'Compute', term: 'computeBound', icon: ICON.compute, st: 'on', word: 'Limits most', tip: 'More experiment compute would speed research up the most (your estimate).' }
    : { k: 'compute', name: 'Compute', term: 'computeBound', icon: ICON.compute, st: 'off', word: 'Not limiting', tip: 'Experiments have more compute than the people can use well.' };
  const reSeg: Seg = nRE === 0
    ? { k: 're', name: 'Research engineers', term: 'laborBound', icon: ICON.roleRE, st: 'bad', word: 'None', tip: 'No research-engineer teams: experiments cannot run.' }
    : lim === 'labor-bound' || lim === 'human-bound' ? { k: 're', name: 'Research engineers', term: 'laborBound', icon: ICON.roleRE, st: 'on', word: 'Limits most', tip: 'More research engineers (people or AI staff) would speed research up the most (your estimate).' }
    : reShort ? { k: 're', name: 'Research engineers', term: 'laborBound', icon: ICON.roleRE, st: 'mid', word: 'Short', tip: 'Some research-engineer needs get less than they ask. Check the AI staff & needs tab of Lab.' }
    : re.idle >= 0.5 ? { k: 're', name: 'Research engineers', term: 'laborBound', icon: ICON.roleRE, st: 'off', word: 'Idle', tip: 'No programme is in experiments, so the research engineers have nothing to run.' }
    : { k: 're', name: 'Research engineers', term: 'laborBound', icon: ICON.roleRE, st: 'off', word: 'Enough', tip: 'Every need gets its research engineers.' };
  const sci: Seg = nSci === 0
    ? { k: 'sci', name: 'Scientists', term: 'humanBound', icon: ICON.roleSci, st: 'bad', word: 'None', tip: 'No capability science teams: no new ideas.' }
    : idleSci > 0 ? { k: 'sci', name: 'Scientists', term: 'humanBound', icon: ICON.roleSci, st: 'off', word: 'Spare teams', tip: `${idleSci} science team${idleSci > 1 ? 's have' : ' has'} no programme: add a project or raise teams wanted.` }
    : sciGain > 0 ? { k: 'sci', name: 'Scientists', term: 'humanBound', icon: ICON.roleSci, st: 'mid', word: 'More would help', tip: 'A programme waits for ideas: one more science team would bring its next result sooner.' }
    : { k: 'sci', name: 'Scientists', term: 'humanBound', icon: ICON.roleSci, st: 'off', word: 'Enough', tip: 'No programme waits for ideas.' };
  const taste: Seg = lim === 'taste-bound'
    ? { k: 'taste', name: 'Idea quality', term: 'tasteBound', icon: ICON.taste, st: 'on', word: 'Limits most', tip: 'Better research taste (stronger scientists or AI staff on ideas) would help most.' }
    : { k: 'taste', name: 'Idea quality', term: 'tasteBound', icon: ICON.taste, st: 'off', word: 'Not limiting', tip: 'Experiments, not the ideas, set the pace.' };
  return [compute, reSeg, sci, taste];
}

function LimitedBy({ s }: { s: GameStateV2 }) {
  const segs = useMemo(() => limitSegs(s), [s, s.time.day, JSON.stringify(s.player.split), s.player.teams.length]);
  return (
    <section className="pf-lim card2" data-home="limitedBy">
      <div className="lh">
        <span className="ttl"><ICON.M size={16} /><Term id="bottleneck">Limited by</Term></span>
        <span className="dim small">what would speed research most</span>
      </div>
      {segs.map((g) => (
        <Tip key={g.k} as="div" className={`seg ${g.st}`} content={() => <TipCard title={<Term id={g.term}>{g.name}</Term>} value={g.word} footer={g.st === 'on' || g.st === 'bad' ? <>The numbers and the moves are on the <Ref id="reNeeds" to={{ panel: 'lab', tab: 'work' }}>Lab panel</Ref>.</> : undefined}>{g.tip}</TipCard>}>
          <span className="si" data-lim={g.k} data-state={g.st}><g.icon size={17} /></span>
          <span className="tx"><span className="nm">{g.name}</span><span className="vd">{g.word}</span></span>
          {(g.st === 'on' || g.st === 'bad') && <span className="go"><GoBtn to={{ panel: 'lab', anchor: 'bestMoves' }} label="best move" testId={`lim.${g.k}`} /></span>}
        </Tip>
      ))}
    </section>
  );
}

/** The science-team split, read-only (set in LAB, OQ-2). */
function SciSplit({ s }: { s: GameStateV2 }) {
  const cap = teamsOfKey(s.player, 'sci.cap').length;
  const saf = teamsOfKey(s.player, 'sci.saf').length;
  return (
    <div className="pf-sbar" data-test="sci-split-ro">
      <Tip content={() => <TipCard title={<Term id="roleSci">Science teams</Term>} value={`${cap} | ${saf}`} rows={[{ label: 'Capability', value: `${cap} teams` }, { label: 'Safety', value: `${saf} teams` }]}>Set on the Lab panel (how many teams each side keeps hiring). Research places them on the programmes below in priority order.</TipCard>}>
        <span className="row-i"><span className="dim small"><Term id="roleSci">Science teams</Term></span><b style={{ color: SPHERE.cap }}>Capability <span className="num">{cap}</span></b></span>
      </Tip>
      <div className="b"><div style={{ flex: `${Math.max(cap, 0.01)} 0 0`, background: SPHERE.cap }} /><div style={{ flex: `${Math.max(saf, 0.01)} 0 0`, background: SPHERE.saf }} /></div>
      <Tip content={() => <TipCard title="Safety science teams" value={`${saf} teams`}>Set on the Lab panel; placed on safety programmes in priority order.</TipCard>}>
        <b style={{ color: SPHERE.saf }}><span className="num">{saf}</span> Safety</b>
      </Tip>
      <Ref id="sciSplit" to={{ panel: 'lab', anchor: 'sciSplit' }}>scientists</Ref>
    </div>
  );
}

// ───────── columns ─────────
function CapColumn({ s }: { s: GameStateV2 }) {
  const pl = capPriorityList(s);
  const rates = useMemo(() => new Map(programmeRates(s, pl.list).map((r) => [r.id, r as ProgrammeRate])), [s, s.time.day, s.player.research.queue.join(','), s.player.teams.length]);
  const rows: Rows = { order: s.player.research.queue, ids: pl.list.map((x) => x.rowId), dept: 'cap' };
  const nTeams = teamsOfKey(s.player, 'sci.cap').length;
  const progs = pl.list.filter((v) => v.kind === 'line').length;
  return (
    <div className="pf-col" data-home="priorities">
      <div className="ch">
        <span className="tt" style={{ color: SPHERE.cap }}><ICON.capabilities size={17} /> Capability</span>
        <Tip content={() => <TipCard title="Capability research" rows={[{ label: 'Science teams', value: String(nTeams) }, { label: 'Programmes', value: String(progs) }, { label: 'Projects', value: String(pl.list.length - progs) }, { label: 'Idle teams', value: String(pl.idleTeams.length) }]}>Teams go down this list in order.</TipCard>}>
          <span className="st">{nTeams} teams · {progs} programme{progs === 1 ? '' : 's'}{pl.list.length > progs ? ` · ${pl.list.length - progs} project${pl.list.length - progs === 1 ? '' : 's'}` : ''}</span>
        </Tip>
        <span className="sp" /><span className="dim small">priority order · drag to change</span>
      </div>
      {pl.list.length === 0 && <div className="dim small pf-note">No capability programmes. Add one with Add project, or from Discoveries.</div>}
      {pl.list.map((v) => <ProjectRow key={v.rowId} v={v} rows={rows} rate={rates.get(v.id)} />)}
      {pl.failed.map((v) => <ProjectRow key={v.rowId} v={v} rows={rows} />)}
      {pl.idleTeams.length > 0 && (
        <Tip content={() => <TipCard title="Idle science teams" value={String(pl.idleTeams.length)}>{pl.idleTeams[0].why}</TipCard>}>
          <div className="pf-note tone-warn small" data-test="idle-teams"><ICON.alert size={12} /> {pl.idleTeams.length} team{pl.idleTeams.length > 1 ? 's' : ''} idle: {pl.idleTeams[0].why.replace(/^Idle: /, '')}</div>
        </Tip>
      )}
    </div>
  );
}

const SAF_SHOWN = 4;
function SafColumn({ s }: { s: GameStateV2 }) {
  const list = useMemo(() => safPriorityList(s), [s, s.time.day, s.player.research.programmeOrder.join(','), s.player.teams.length]);
  const [open, setOpen] = useState(false);
  const rows: Rows = { order: s.player.research.programmeOrder.map(lineNodeId), ids: list.map((x) => x.rowId), dept: 'saf' };
  const nTeams = teamsOfKey(s.player, 'sci.saf').length;
  const staffed = list.filter((v) => v.teams.length > 0).length;
  const shownN = Math.max(SAF_SHOWN, staffed);
  const shown = open ? list : list.slice(0, shownN);
  const rest = list.slice(shownN);
  return (
    <div className="pf-col" data-home="safetyProgrammes">
      <div className="ch">
        <span className="tt" style={{ color: SPHERE.saf }}><ICON.safety size={17} /> Safety</span>
        <Tip content={() => <TipCard title="Safety research" rows={[{ label: 'Safety science teams', value: String(nTeams) }, { label: 'Programmes staffed', value: `${staffed} of ${list.length}` }]}>Programmes you ranked first, in your order; then the staffed ones; then the rest by how well their results have worked.</TipCard>}>
          <span className="st">{nTeams} teams · {staffed} of {list.length} programmes staffed</span>
        </Tip>
        <span className="sp" /><Ref id="instruments" to={{ panel: 'safety' }}>Safety</Ref>
      </div>
      {shown.map((v) => <ProjectRow key={v.rowId} v={v} rows={rows} />)}
      {rest.length > 0 && (
        <button className="pf-more" data-test="saf-more" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {open ? 'Show fewer' : <>{rest.length} more programmes, no team</>}
        </button>
      )}
    </div>
  );
}

// ───────── drawer (L2) ─────────
function Drawer({ s }: { s: GameStateV2 }) {
  const id = ui('drawer');
  useEffect(() => {
    // Escape closes an open tooltip first (good-ui 4), then the drawer.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.tip')) setUi('drawer', ''); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!id) return null;
  const pl = capPriorityList(s);
  const caps = [...pl.list, ...pl.failed];
  const v: ProjectView | undefined = caps.find((x) => x.rowId === id) ?? safPriorityList(s).find((x) => x.rowId === id);
  if (!v) return null;
  return (
    <>
      <div className="pf-scrim" onClick={() => setUi('drawer', '')} />
      <aside className="pf-drawer" data-test="drawer" data-home="projectCard" data-card={id}>
        <ProjectDrawer s={s} v={v} list={pl.list} />
      </aside>
    </>
  );
}

/** Add a capability project to the bottom of the list (panel header). */
export function AddProject({ s }: { s: GameStateV2 }) {
  const opts = addableProjects(s);
  return (
    <Tip content={() => <TipCard title="Add project" value={`${opts.length} open`}>Adds it to the bottom of the capability list; drag it up to give it teams sooner. Discoveries shows what each one does and needs.</TipCard>}>
      <select className="chip-select pf-add" data-test="add-project" value="" onChange={(e) => { if (e.target.value) store.act('research.queue', { id: e.target.value }); }}>
        <option value="">+ Add project</option>
        {opts.map((o) => <option key={o.id} value={o.id}>{dispName(o.name)} · {KIND_CHIP[o.kind] ?? o.kind} · {o.area}</option>)}
      </select>
    </Tip>
  );
}

export function Portfolio({ s }: { s: GameStateV2 }) {
  useV2();
  return (
    <div className="pf" data-test="portfolio">
      <LimitedBy s={s} />
      <SciSplit s={s} />
      <div className="pf-board">
        <CapColumn s={s} />
        <SafColumn s={s} />
      </div>
      <Drawer s={s} />
    </div>
  );
}
