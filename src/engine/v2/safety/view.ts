// Safety selectors for the UI (Safety panel, Trait Graph, Incidents). Owner: WS2.
// Everything here is what the PLAYER knows: posteriors, believed strengths, beliefs, apparent incidents, discovered
// blind spots, revealed edge weights.
import { PROGRAMMES } from '../../../data/v2/agendas';
import { SAFETY_ITEM_BY_ID } from '../../../data/v2/safetyItems';
import { BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { internalVersion, measuredLOf } from '../models/labs';
import type { AgendaId, BlindSpotId, GameStateV2, IdeaSources, CandidateSource, ResultRecord, SafJobResult, TraitId } from '../types';
import { versionById } from './common';
import { instrumentName } from './instruments';
import { safetyRe } from './agendas';
import { sightLimit } from './sightLimit';
import { validationView } from './validation';
import { RISK_FAMILIES, RISK_UNSEEN_CLARITY } from '../../../data/v2/agents';
import { CRITICAL_TRAITS } from '../../../data/v2/traits';
import { PROJECT_BY_ID } from '../../../data/v2/tree';
import { alignOfMaybe } from './align';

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

/** The four risk families of a version (STRUCTURE §4.5, L1): the worst believed trait in each with its band, how clearly
 *   the tools read it and whether a deep look is open on it. */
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
    const looking = !!v && s.player.safety.looks.some((l) => !l.end && l.versionId === v.id && l.traits.some((t) => f.traits.includes(t)));
    return {
      id: f.id, label: f.label, traits: f.traits, worst, est, sd, lo: Math.max(0, est - 1.64 * sd), hi: Math.min(1, est + 1.64 * sd),
      clarity: clar / f.traits.length, critical: f.traits.some((t) => CRITICAL_TRAITS.includes(t)),
      // Unseen: the tools cannot read the family's beliefs (mean clarity under 0.3, as the Company risk badges).
      unseen: clar / f.traits.length < RISK_UNSEEN_CLARITY, looking,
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
  return { ...validationView(s), L, capPerMo, heads: re.heads, validationHeads: re.validation, looks: re.looks, patches: re.patches, experiments: re.experiments };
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
