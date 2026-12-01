// Safety selectors for the UI (Safety panel, Trait Graph, Incidents). Owner: WS2.
// Everything here is what the PLAYER knows: posteriors, believed strengths, beliefs, apparent incidents, discovered
// blind spots, revealed edge weights. `safetyTruth` is the only truth selector and is for the END SCREEN only.
import { AGENDAS, PROGRAMMES } from '../../../data/v2/agendas';
import { lineExpectedObserved } from './workPackage';
import { SAFETY_ITEM_BY_ID } from '../../../data/v2/safetyItems';
import { BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { internalVersion, measuredLOf } from '../models/labs';
import type { AgendaId, BlindSpotId, GameStateV2, IdeaSources, CandidateSource, ResultRecord, SafJobResult, TraitId } from '../types';
import { versionById } from './common';
import { instrumentName } from './instruments';
import { lineCapacity, lineMult, lineResultsPerYear, lineTeams, posteriorBand, safetyRe, type LineHealth } from './agendas';
import { labMisalignment } from './traits';
import { misalignment } from '../core/traitGraph';
import { sightLimit } from './sightLimit';
import { exfiltrationHazard } from './acts';
import { lineLabour } from './lineProjects';
import { validationView } from './validation';
import { RISK_FAMILIES, RISK_UNSEEN_CLARITY } from '../../../data/v2/agents';
import { CRITICAL_TRAITS } from '../../../data/v2/traits';
import { PROJECT_BY_ID, TREE, isLineNode, lineNodeId } from '../../../data/v2/tree';
import { nextLineProject, nodeKnown, projectEta, projectReady } from '../models/tree';
import { alignOf, alignOfMaybe } from './align';

/** A research line as the Safety screen shows it (R8): health from the Beta posterior, teams, projects, results. */
export interface LineRow {
  id: AgendaId; name: string; column: string; T1: number;
  band: { mean: number; lo: number; hi: number; label: LineHealth }; status: string;
  teams: { id: string; specialty?: string; heads: number; projectId?: string }[];
  heads: number; capacity: number; mult: number; computeShare: number; aiLabour: number;
  /** Results so far by shown type, and the total. */
  results: Partial<Record<ResultType, number>>; resultCount: number; resultsPerYear: number; deadEndTM: number;
  /** SR-22: the line's tests over the last year: Σ expected chance it works (beliefs before each) vs working results. */
  expObs: { n: number; expected: number; observed: number; aiShare: number };
  /** Projects with teams: progress, ETA to the next result (days). */
  projects: { id: string; name: string; progress: number; eta: number; followUp: boolean }[];
  /** Ideas of the line on the tree: known / total; the next project teams would take. */
  ideasKnown: number; ideasTotal: number; next?: string; nextReason?: string;
}
/** What a results-log entry shows as (the player's words for the kind of result). */
export type ResultType = 'instrument' | 'eval' | 'method' | 'safeguard' | 'unlock' | 'gaveUp' | 'discovery' | 'spill';
/** One entry of the results log as the Safety screen shows it (SafetyDept.results; nothing hidden). */
export interface ResultRow {
  id: string; programme: AgendaId; type: ResultType; title: string; day: number; published: boolean;
  /** The owned item and version it made, and the estimate with its sd. */
  item?: string; version?: number; est?: number; estSd?: number;
  /** A side find: the entry of the project it came from. */
  from?: string;
  sources?: IdeaSources & { src?: CandidateSource }; job?: SafJobResult;
  /** A give-up: why the programme is stuck, if it has a known reason. */
  note?: string;
}

export function lineRows(s: GameStateV2): LineRow[] {
  const dept = s.player.safety;
  return AGENDAS.map((a) => {
    const st = dept.agendas[a.id];
    const teams = lineTeams(s, a.id);
    const results: Partial<Record<ResultType, number>> = {};
    let resultCount = 0;
    for (const r of dept.results) if (r.programme === a.id) { const k = resultType(r); results[k] = (results[k] ?? 0) + 1; resultCount++; }
    const projIds = [...new Set(teams.map((t) => t.projectId as string))];
    const ideas = TREE.filter((n) => n.agenda === a.id && isLineNode(n));
    const next = nextLineProject(s, a.id);
    const firstOpen = ideas.find((n) => !nodeKnown(s, n.id));
    return {
      id: a.id, name: a.name, column: a.column, T1: a.T1, band: posteriorBand(st), status: st.status,
      teams: teams.map((t) => ({ id: t.id, specialty: t.specialty, heads: t.heads, projectId: t.projectId })),
      heads: teams.reduce((x, t) => x + t.heads, 0), capacity: lineCapacity(s, a.id), mult: lineMult(s, a.id), computeShare: st.computeShare,
      aiLabour: teams.length ? lineLabour(s, a.id, false /* UB-2: no hidden sandbagging */).aiShare : 0, results, resultCount, resultsPerYear: Math.round(lineResultsPerYear(s, a.id) * 100) / 100, expObs: lineExpectedObserved(s, a.id),
      deadEndTM: st.deadEndTM ?? 0,
      projects: projIds.map((id) => {
        const n = id === lineNodeId(a.id) ? undefined : TREE.find((x) => x.id === id);
        const ts = s.player.tree[id];
        return { id, name: n?.name ?? `${a.name}: follow-up`, progress: ts?.status === 'researching' ? ts.progress : 0, eta: projectEta(s, id), followUp: !n };
      }),
      ideasKnown: ideas.filter((n) => nodeKnown(s, n.id)).length, ideasTotal: ideas.length,
      ...(next ? { next } : {}),
      ...(!next && firstOpen ? { nextReason: String(projectReady(s, firstOpen.id)) } : !next ? { nextReason: String(projectReady(s, lineNodeId(a.id))) } : {}),
    };
  });
}

/** The four risk families of a version (STRUCTURE §4.5, L1): the worst believed trait in each with its band, how clearly
 *   the tools read it and whether a case is open on it. */
export function riskFamilies(s: GameStateV2, versionId?: string) {
  const v = versionById(s, versionId) ?? internalVersion(s);
  return RISK_FAMILIES.map((f) => {
    let worst: TraitId = f.traits[0];
    let clar = 0;
    for (const t of f.traits) {
      if ((alignOfMaybe(s, v?.id)?.beliefs[t]?.est ?? 0) > (alignOfMaybe(s, v?.id)?.beliefs[worst]?.est ?? 0)) worst = t;
      clar += alignOfMaybe(s, v?.id)?.beliefs[t]?.clarity ?? 0;
    }
    const b = alignOfMaybe(s, v?.id)?.beliefs[worst];
    const est = b?.est ?? 0;
    const sd = b?.sd ?? 0.35;
    const investigating = !!v && s.player.safety.investigations.some((i) => !i.outcome && ((i.target.kind === 'trait' && i.target.versionId === v.id && f.traits.includes(i.target.trait))
      || (i.target.kind === 'incident' && s.player.safety.incidents.some((x) => x.id === (i.target as { incidentId: string }).incidentId && x.versionId === v.id && f.traits.includes(x.apparent as TraitId)))));
    return {
      id: f.id, label: f.label, traits: f.traits, worst, est, sd, lo: Math.max(0, est - 1.64 * sd), hi: Math.min(1, est + 1.64 * sd),
      clarity: clar / f.traits.length, critical: f.traits.some((t) => CRITICAL_TRAITS.includes(t)),
      // Unseen: the tools cannot read the family's beliefs (mean clarity under 0.3, as the Company risk badges).
      unseen: clar / f.traits.length < RISK_UNSEEN_CLARITY, investigating,
    };
  });
}

/** SR-09 validation (replaces tool upkeep): the jobs queue and policy (validation.ts validationView), the safety
 *  research engineers' split and how fast measured capability rises. */
export function validationPanel(s: GameStateV2) {
  const re = safetyRe(s);
  const L = measuredLOf(s, internalVersion(s)).L;
  const S = s.series;
  const n = S.Lmeasured.length;
  const back = Math.min(13, n - 1);
  const capPerMo = back > 0 ? Math.max(0, (S.Lmeasured[n - 1] - S.Lmeasured[n - 1 - back]) / (back * 7 / 30.4)) : 0;
  return { ...validationView(s), L, capPerMo, heads: re.heads, validationHeads: re.validation, investigations: re.investigations, patches: re.patches, experiments: re.experiments };
}

/** The kind a log entry shows as: an instrument (an eval when it reads by tests), method, safeguard, unlock, give-up or side find. */
function resultType(r: ResultRecord): ResultType {
  if (r.outcome !== 'adopted') return r.outcome === 'gaveUp' ? 'gaveUp' : r.outcome;
  const d = r.item ? SAFETY_ITEM_BY_ID[r.item] : undefined;
  if (!d) return 'unlock';
  return d.kind === 'instrument' && d.instKind === 'tests' ? 'eval' : d.kind;
}

/** The player's name of a log entry: the item (with its version), the node, the blind spot, the insight. */
function resultTitle(r: ResultRecord): string {
  if (r.outcome === 'discovery') return r.blindSpot ? BLIND_SPOT_BY_ID[r.blindSpot as BlindSpotId].name : 'Discovery';
  if (r.outcome === 'spill') return 'Interpretability insight speeds up training';
  if (r.outcome === 'gaveUp') return `${PROJECT_BY_ID[r.node]?.name ?? r.node}: nothing found`;
  if (r.item) return `${instrumentName(r.item)}${(r.version ?? 1) > 1 ? ` version ${r.version}` : ''}`;
  return PROJECT_BY_ID[r.node]?.name ?? r.node;
}

const giveUp = (id: string) => PROGRAMMES.find((p) => p.id === id)?.giveUpText;

/** The results log as the Safety screen's results drawer shows it (oldest first). */
export function resultRows(s: GameStateV2): ResultRow[] {
  return s.player.safety.results.map((r) => ({
    id: r.id, programme: r.programme, type: resultType(r), title: resultTitle(r), day: r.day, published: r.published,
    ...(r.item ? { item: r.item } : {}), ...(r.version ? { version: r.version } : {}), ...(r.est !== undefined ? { est: r.est, estSd: r.estSd } : {}),
    ...(r.from ? { from: r.from } : {}), ...(r.sources ? { sources: r.sources } : {}), ...(r.job ? { job: r.job } : {}),
    ...(r.outcome === 'gaveUp' && giveUp(r.programme) ? { note: giveUp(r.programme) } : {}),
  }));
}

/** What the Safety panel reads in one call: the sight limit, the results log, the validation queue and the framework. */
export function safetyView(s: GameStateV2) {
  return {
    sightLimit: sightLimit(s),
    results: resultRows(s),
    validation: validationPanel(s),
    framework: s.player.safety.framework,
  };
}

/** END SCREEN ONLY: the hidden truth of the safety model (efficacy vs posterior, true traits and Mis per lab). */
export function safetyTruth(s: GameStateV2) {
  const v = internalVersion(s);
  return {
    links: s.hidden.links,
    efficacy: AGENDAS.map((a) => ({ id: a.id, e: s.hidden.agendaEfficacy[a.id], posterior: posteriorBand(s.player.safety.agendas[a.id]).mean })),
    internalTraits: alignOfMaybe(s, v?.id)?.traitsTrue,
    internalBlindSpots: alignOfMaybe(s, v?.id)?.blindSpots,
    misInternal: v ? misalignment(alignOf(s, v.id).traitsTrue) : 0,
    misByLab: Object.fromEntries(['player', ...s.rivals.map((r) => r.core.id), 'china'].map((id) => [id, labMisalignment(s, id)])),
    exfiltrationPerDay: exfiltrationHazard(s),
  };
}
