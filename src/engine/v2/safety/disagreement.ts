// SR-10 (SAFETY-REDESIGN §4.3 channels 1–2): how the player learns an instrument is wrong, from observations only.
//
// 1. DISAGREEMENT. Each reading of a trait (detection.ts storeReading, source "<use>/<family>") is compared, de-biased by
//    its believed penalty (SPEC-HARM §2.9), with the latest reading of every INDEPENDENT instrument on the same trait of
//    the same model: another instrument kind
//    (tests / reasoning / internals / logs / formal) AND another family (logs read through the reasoning or internals
//    instruments, so logs/COT and reasoning/COT are one instrument in two settings). Outside each other's ranges
//    (|a − b| > DISAGREE_Z·√(σa² + σb²)) it is a disagreement: recorded once per (model, trait, pair) in
//    SafetyDept.disagreements: one of them is wrong, the player is not told which. Trust does not move on a
//    disagreement (CAL2-S, decision 10: the automatic DISAGREE_DROP cut was deleted as an unsourced effect on beliefs);
//    the record feeds the chip and a deep look (once per record; a look's own readings fire none: deepLooks.ts), and a
//    validation measures which instrument is wrong.
// 2. VALIDATION (validation.ts completeValidation) sets the trust factor on the validated model to measured ÷ believed.
// RF-S5: trust is per model (instruments.ts trustOf): a model with no entry reads the last validated model's.
//    A rigged (sabotaged) instrument is exposed there only when humans ran the job: an AI-assisted validation of it
//    reports what it is believed to find.
// Readings, ranges and the trust factor are all player-visible numbers; nothing here reads hidden truth.
import { DISAGREE_CAP, DISAGREE_Z, TRUST_EVIDENCE_CAP, TRUST_MAX } from '../../../data/v2/agendas';
import type { BeliefEvidence, Disagreement, DisagreementSide, GameStateV2, InstrumentKind, ModelVersion, OwnedItem, ToolFamily, TraitId, TrustEvidence } from '../types';
import { INSTRUMENT_KIND_LABEL, readingKind, trustOf } from './instruments';
import { deBiased } from './beliefs';

const FAMILIES: readonly ToolFamily[] = ['BB', 'COT', 'WB', 'OR'];

/** The instrument kind and family of a belief-evidence source "<use>/<family>[/<eval id>]" (null when it has none). */
export function readingOf(source: string): { kind: InstrumentKind; family: ToolFamily } | null {
  const [use, family] = source.split('/') as [string, ToolFamily | undefined];
  if (!family || !FAMILIES.includes(family)) return null;
  return { kind: readingKind(family, use), family };
}

/** Independent instruments: another kind and another family. */
export const independent = (a: { kind: string; family: ToolFamily }, b: { kind: string; family: ToolFamily }) => a.kind !== b.kind && a.family !== b.family;

export { trustOf };

/** Set an instrument's trust factor on the evidence's model (`e.model`) and record why. */
export function setTrust(t: OwnedItem, f: number, e: Omit<TrustEvidence, 'f'>): void {
  const nf = Math.round(Math.max(0, Math.min(TRUST_MAX, f)) * 1000) / 1000;
  const evidence = [...(t.trust?.evidence ?? []), { ...e, f: nf }];
  t.trust = { byModel: { ...(t.trust?.byModel ?? {}), [e.model]: nf }, evidence: evidence.slice(-TRUST_EVIDENCE_CAP) };
}

const pairKey = (a: DisagreementSide, b: DisagreementSide) => [`${a.kind}/${a.family}`, `${b.kind}/${b.family}`].sort().join('|');
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A reading as one side of a disagreement: its de-biased value and its whole sd (random noise and its kind's
 *  systematic error), so a known penalty (eval awareness) is no disagreement. */
function sideOf(e: BeliefEvidence, kind: InstrumentKind, family: ToolFamily): DisagreementSide {
  const { y, s, rel } = deBiased(e);
  return { kind, family, reading: y, noise: Math.hypot(s, y * rel), day: e.day };
}

/**
 * A new reading `e` of `trait` on v against the belief's evidence BEFORE it is added, both de-biased (beliefs.ts).
 * Records a disagreement with each independent kind whose latest reading is outside the combined range (once per model,
 * trait and pair; the trust factors do not move, CAL2-S decision 10). Returns the new disagreements.
 */
export function noteReading(s: GameStateV2, v: ModelVersion, trait: TraitId, e: BeliefEvidence, evidence: readonly BeliefEvidence[] | undefined): Disagreement[] {
  const mine = readingOf(e.source);
  if (!evidence?.length || !mine) return [];
  const me = sideOf(e, mine.kind, mine.family);
  const seen = new Set<string>();
  const out: Disagreement[] = [];
  for (let i = evidence.length - 1; i >= 0; i--) {
    const r = readingOf(evidence[i].source);
    if (!r || !independent(me, r)) continue;
    const other = sideOf(evidence[i], r.kind, r.family);
    const key = pairKey(me, other);
    if (seen.has(key)) continue; // only the latest reading of each other kind
    seen.add(key);
    if (Math.abs(me.reading - other.reading) <= DISAGREE_Z * Math.hypot(me.noise, other.noise)) continue;
    const dept = s.player.safety;
    const list = (dept.disagreements ??= []);
    if (list.some((d) => d.model === v.id && d.trait === trait && pairKey(d.a, d.b) === key)) continue;
    const d: Disagreement = { day: e.day, model: v.id, trait, a: other, b: me, ...(e.source.startsWith('look/') ? { look: true as const } : {}) };
    list.push(d);
    if (list.length > DISAGREE_CAP) list.splice(0, list.length - DISAGREE_CAP);
    out.push(d);
  }
  return out;
}

/** Disagreements on a model (newest first), in player language. */
export function disagreementsOn(s: GameStateV2, model: string): { day: number; trait: TraitId; text: string }[] {
  return (s.player.safety.disagreements ?? []).filter((d) => d.model === model).reverse().map((d) => ({
    day: d.day, trait: d.trait,
    text: `${INSTRUMENT_KIND_LABEL[d.a.kind as InstrumentKind]} ${pct(d.a.reading)} vs ${INSTRUMENT_KIND_LABEL[d.b.kind as InstrumentKind]} ${pct(d.b.reading)} on ${d.trait}`,
  }));
}
