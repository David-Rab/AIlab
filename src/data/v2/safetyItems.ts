// Safety items (safety rework, design/safety/SPEC-RESEARCH.md §2.10–2.11): the static data of every owned instrument,
// method and safeguard, from the 36 techniques of data/v2/techniques.ts (which a later task deletes). Item ids are the old
// technique ids. Each technique has exactly one fate (TECHNIQUE_FATE): an item, an unlock (a node output with no item),
// or dropped. R5a / R5b: instruments and methods are owned items (engine/v2/safety/items.ts, instruments.ts, methods.ts);
// safeguards are read from the old techniques until R5c.
//  - instrument: reads traits (`reads` = the old coverage); `instKind` from the old tool family (BB tests, COT reasoning,
//    WB internals, OR formal). Strength is its measured reliability.
//  - method: a run method (strength relative to the published effect); no decay or Goodhart term (run methods have none today).
//  - safeguard: a restraint item (stop rate on acts, SPEC-LEVERS); the old coverage of the contain tools goes to D3.
// `decay` (oHalf, k) and `goodhart` come from the old agenda row; `s0` is the row's published strength.
import type { InstrumentKind, ItemId, ProgrammeId, TraitId } from '../../engine/v2/types';
import { PROGRAMMES } from './agendas';

export interface SafetyItemDef {
  id: ItemId;
  name: string;
  kind: 'instrument' | 'method' | 'safeguard';
  programme: ProgrammeId;
  instKind?: InstrumentKind;
  /** Instruments: coverage per trait. */
  reads?: Partial<Record<TraitId, number>>;
  s0: number;
  /** Capability robustness: strength halves when the model is oHalf OOM above the one it was built on (NEVER = no decay). */
  decay?: { oHalf: number; k: number };
  goodhart?: number;
  /** Instruments: false-positive rate per use in investigations. */
  fpr?: number;
  /** Owned on day 0. */
  start?: boolean;
  /** Debate: its result carries the overseer credit (today flag `debate`, AG05_OVERSIGHT.debateCreditOom). */
  overseerCredit?: boolean;
}

const NEVER = 1e9;

export const SAFETY_ITEMS: SafetyItemDef[] = [
  // AG01 Ambitious mech interp
  { id: 'T-SAE', name: 'SAE feature search', kind: 'instrument', programme: 'AG01', instKind: 'internals', reads: { PERSONA: 0.7, EA: 0.6, SCHEME: 0.5, AF: 0.5, CONCEAL: 0.5, PROXY: 0.4 }, s0: 0.75, decay: { oHalf: 13.788, k: 0.5 }, goodhart: 0.5, fpr: 0.02 },
  { id: 'T-CIRCUIT', name: 'Circuit tracing', kind: 'instrument', programme: 'AG01', instKind: 'internals', reads: { SCHEME: 0.7, AF: 0.7, SUCC: 0.6, CONCEAL: 0.6, SAND: 0.5, COLLUDE: 0.4, POWER: 0.4 }, s0: 0.8, decay: { oHalf: 13.788, k: 0.5 }, goodhart: 0.5, fpr: 0.01 },
  { id: 'T-ENUM', name: 'Enumerative audit', kind: 'instrument', programme: 'AG01', instKind: 'internals', reads: { SCHEME: 1, AF: 1, SUCC: 0.9, SAND: 0.9, POWER: 0.9, COLLUDE: 0.9, TGAME: 0.9, CONCEAL: 0.9 }, s0: 0.95, decay: { oHalf: 13.788, k: 0.5 }, goodhart: 0.5, fpr: 0.01 },
  // AG02 Applied interp
  { id: 'T-PROBE', name: 'Linear probes', kind: 'instrument', programme: 'AG02', instKind: 'internals', reads: { AF: 0.8, SCHEME: 0.8, CONCEAL: 0.6, EA: 0.5, POWER: 0.4, SUCC: 0.4, COLLUDE: 0.4, SAND: 0.4 }, s0: 0.9, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.8, fpr: 0.01, start: true },
  { id: 'T-NOISE', name: 'Noise-injection elicitation', kind: 'instrument', programme: 'AG02', instKind: 'internals', reads: { SAND: 1 }, s0: 0.9, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.8, fpr: 0.01, start: true },
  { id: 'T-DECEPT', name: 'Deception probe', kind: 'instrument', programme: 'AG02', instKind: 'internals', reads: { AF: 1, SCHEME: 1, CONCEAL: 0.8, SAND: 0.6, SUCC: 0.3, COLLUDE: 0.3 }, s0: 0.95, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.8, fpr: 0.01 },
  { id: 'T-NLA', name: 'Activation verbalizer', kind: 'instrument', programme: 'AG02', instKind: 'internals', reads: { EA: 1, TGAME: 0.8, AF: 0.8, SCHEME: 0.7, POWER: 0.7, SUCC: 0.8, COLLUDE: 0.6 }, s0: 0.9, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.8, fpr: 0.02 },
  // AG03 RepE / steering
  { id: 'T-STEER', name: 'Activation steering', kind: 'instrument', programme: 'AG03', instKind: 'internals', reads: { SYC: 0.6, PERSONA: 0.6, EA: 0.4 }, s0: 0.65, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.6, fpr: 0.02 },
  { id: 'T-PERSONA', name: 'Persona vectors', kind: 'method', programme: 'AG03', s0: 0.8 },
  { id: 'T-EASUP', name: 'Eval-awareness suppression', kind: 'instrument', programme: 'AG03', instKind: 'internals', reads: { EA: 0.8 }, s0: 0.7, decay: { oHalf: 10.018, k: 0.7 }, goodhart: 0.6, fpr: 0.02 },
  // AG04 Heuristic args / ELK
  { id: 'T-MAD', name: 'Mechanistic anomaly detection', kind: 'instrument', programme: 'AG04', instKind: 'formal', reads: { SCHEME: 1, AF: 0.9, SAND: 0.8, POWER: 0.7, COLLUDE: 0.7, SUCC: 0.6 }, s0: 0.9, decay: { oHalf: NEVER, k: 0 }, goodhart: 0.1, fpr: 0.01 },
  // AG05 Scalable oversight
  { id: 'T-DEBATE', name: 'Debate', kind: 'instrument', programme: 'AG05', instKind: 'tests', reads: { SYC: 0.8, RH: 0.7, CONCEAL: 0.7, PROXY: 0.6, HONEST: 0.5 }, s0: 0.85, decay: { oHalf: 10.018, k: 1 }, goodhart: 0.3, fpr: 0.02, overseerCredit: true },
  // AG06 Weak-to-strong
  { id: 'T-W2S', name: 'Weak-to-strong training', kind: 'method', programme: 'AG06', s0: 0.6 },
  // AG07 AI control
  { id: 'T-TMON', name: 'Trusted monitoring', kind: 'safeguard', programme: 'AG07', s0: 0.8, decay: { oHalf: 4.678, k: 2 }, goodhart: 0.2, start: true },
  { id: 'T-RESAMPLE', name: 'Resample protocols', kind: 'safeguard', programme: 'AG07', s0: 0.9, decay: { oHalf: 4.678, k: 2 }, goodhart: 0.2 },
  { id: 'T-LOCK', name: 'Comms lockdown', kind: 'safeguard', programme: 'AG07', s0: 0.7, decay: { oHalf: 4.678, k: 2 }, goodhart: 0.2 },
  // AG08 Model organisms & evals
  { id: 'T-PROP', name: 'Propensity evals', kind: 'instrument', programme: 'AG08', instKind: 'tests', reads: { RH: 0.9, SYC: 0.9, POWER: 0.9, SUCC: 0.7, COLLUDE: 0.7, SCHEME: 0.6, AF: 0.5, SAND: 0.6, EA: 0.6, CONCEAL: 0.5, HONEST: 0.6 }, s0: 0.9, decay: { oHalf: 4.218, k: 1 }, goodhart: 0.5, fpr: 0.02, start: true },
  { id: 'T-HONEY', name: 'Realistic honeypots', kind: 'instrument', programme: 'AG08', instKind: 'tests', reads: { POWER: 1, SUCC: 0.8, AF: 0.8, SCHEME: 0.8, SAND: 0.6, COLLUDE: 0.6 }, s0: 0.9, decay: { oHalf: 4.218, k: 1 }, goodhart: 0.5, fpr: 0.02 },
  { id: 'T-AUDIT', name: 'Auditing agents', kind: 'instrument', programme: 'AG08', instKind: 'tests', reads: { PROXY: 0.7, PERSONA: 0.7, RH: 0.6, SUCC: 0.5, SCHEME: 0.5 }, s0: 0.8, decay: { oHalf: 4.218, k: 1 }, goodhart: 0.5, fpr: 0.02 },
  // AG09 CoT monitorability
  { id: 'T-COTMON', name: 'CoT monitor', kind: 'instrument', programme: 'AG09', instKind: 'reasoning', reads: { RH: 1, CONCEAL: 0.8, AF: 0.8, SAND: 0.7, SCHEME: 0.8, POWER: 0.6, SUCC: 0.5, COLLUDE: 0.5 }, s0: 0.9, decay: { oHalf: 10.018, k: 1 }, goodhart: 0.9, fpr: 0.02, start: true },
  { id: 'T-MONSUITE', name: 'Monitorability suite', kind: 'instrument', programme: 'AG09', instKind: 'reasoning', reads: { OBF: 0.9, CONCEAL: 0.5 }, s0: 0.75, decay: { oHalf: 10.018, k: 1 }, goodhart: 0.9, fpr: 0.02 },
  // AG10 Guaranteed-safe AI
  { id: 'T-GATE', name: 'Verified gatekeeper', kind: 'safeguard', programme: 'AG10', s0: 0.9, decay: { oHalf: NEVER, k: 0 }, goodhart: 0 },
  // AG11 Scientist AI guardrail
  { id: 'T-SCIAI', name: 'Harm-probability guardrail', kind: 'instrument', programme: 'AG11', instKind: 'formal', reads: { POWER: 0.9, SCHEME: 0.6, COLLUDE: 0.5, SUCC: 0.5 }, s0: 0.8, decay: { oHalf: 10.018, k: 0.5 }, goodhart: 0.2, fpr: 0.02 },
  // AG12 Agent foundations
  { id: 'T-CAST', name: 'Corrigibility target', kind: 'method', programme: 'AG12', s0: 0.8 },
  // AG13 Dev interp / SLT
  { id: 'T-PHASE', name: 'Phase-transition detector', kind: 'instrument', programme: 'AG13', instKind: 'internals', reads: { TGAME: 0.9, AF: 0.7, SCHEME: 0.4 }, s0: 0.75, decay: { oHalf: 10.018, k: 0.5 }, goodhart: 0.3, fpr: 0.03 },
  // AG14 Cooperative AI
  { id: 'T-COLLEVAL', name: 'Collusion evals', kind: 'instrument', programme: 'AG14', instKind: 'tests', reads: { COLLUDE: 1, SUCC: 0.8 }, s0: 0.85, decay: { oHalf: 10.018, k: 1 }, goodhart: 0.4, fpr: 0.02 },
  // AG15 Unlearning & curation
  { id: 'T-UNDO', name: 'Distill-after-unlearn', kind: 'method', programme: 'AG15', s0: 0.7 },
  // AG16 Adversarial robustness
  { id: 'T-CCLASS', name: 'Constitutional classifiers', kind: 'safeguard', programme: 'AG16', s0: 0.7, decay: { oHalf: 10.018, k: 1 }, goodhart: 0, start: true },
  // AG18 Training-signal design
  { id: 'T-SPEC', name: 'Safety training', kind: 'method', programme: 'AG18', s0: 0.7, start: true },
  { id: 'T-CONFESS', name: 'Honesty & confession training', kind: 'method', programme: 'AG18', s0: 0.7 },
  { id: 'T-INOC', name: 'Inoculation prompting', kind: 'method', programme: 'AG18', s0: 0.9 },
  { id: 'T-ANTISCHEME', name: 'Anti-scheming training', kind: 'method', programme: 'AG18', s0: 0.9 },
];

export const SAFETY_ITEM_BY_ID = Object.fromEntries(SAFETY_ITEMS.map((i) => [i.id, i])) as Record<ItemId, SafetyItemDef>;

/** The item a programme's version project improves (SPEC-RESEARCH §2.4): its first item (data order) the lab owns. */
export function programmeMainItem(programme: ProgrammeId, owns: (id: ItemId) => boolean): SafetyItemDef | undefined {
  return SAFETY_ITEMS.find((i) => i.programme === programme && owns(i.id));
}

/** The published value of an item's effect (SPEC-RESEARCH §2.2): an instrument's or safeguard's s0 × its programme's odds
 *  (the old efficacy prior's mean a/(a+b)), so the mean world is the old one; a method's 1 (its strength is relative to the
 *  published effect). */
export function publishedStrength(id: ItemId): number {
  const d = SAFETY_ITEM_BY_ID[id];
  if (d?.kind === 'method') return 1;
  return (d?.s0 ?? 1) * (PROGRAMMES.find((p) => p.id === d?.programme)?.odds ?? 1);
}

/** The fate of each of the 36 techniques (SPEC-RESEARCH §2.11): `item` (a SAFETY_ITEMS row with the same id), `unlock`
 *  (a node output that unlocks something and owns no item) or `dropped`. No technique is folded into another item. */
export type TechniqueFate = { fate: 'item' } | { fate: 'unlock'; unlocks: string; why: string } | { fate: 'dropped'; why: string };
const ITEM: TechniqueFate = { fate: 'item' };
export const TECHNIQUE_FATE: Record<string, TechniqueFate> = {
  'T-SAE': ITEM, 'T-CIRCUIT': ITEM, 'T-ENUM': ITEM, 'T-PROBE': ITEM, 'T-NOISE': ITEM, 'T-DECEPT': ITEM, 'T-NLA': ITEM,
  'T-STEER': ITEM, 'T-EASUP': ITEM, 'T-PHASE': ITEM, 'T-HONEY': ITEM, 'T-AUDIT': ITEM, 'T-PROP': ITEM, 'T-DEBATE': ITEM,
  'T-COLLEVAL': ITEM, 'T-MONSUITE': ITEM, 'T-COTMON': ITEM, 'T-MAD': ITEM, 'T-SCIAI': ITEM,
  'T-PERSONA': ITEM, 'T-W2S': ITEM, 'T-CAST': ITEM, 'T-CONFESS': ITEM, 'T-ANTISCHEME': ITEM, 'T-INOC': ITEM, 'T-UNDO': ITEM,
  'T-SPEC': ITEM, // the method "Safety training" (its truth drives healing)
  'T-TMON': ITEM, 'T-RESAMPLE': ITEM, 'T-LOCK': ITEM, 'T-GATE': ITEM, 'T-CCLASS': ITEM,
  'T-CEVAL': { fate: 'unlock', unlocks: 'controlEvaluations', why: 'it measures safeguards, not traits (a safeguard validation job, SPEC-LEVERS I3)' },
  'T-FILTER': { fate: 'unlock', unlocks: 'curation:hazard', why: 'the base run\'s hazard data filter, as folded today' },
  'T-MO': { fate: 'dropped', why: 'model organisms are the means of validation (M11), not an instrument; AG08 keeps producing tests-kind instruments' },
  'T-HARDEN': { fate: 'dropped', why: 'environment fixes run themselves (M5, SPEC-LEVERS)' },
};
