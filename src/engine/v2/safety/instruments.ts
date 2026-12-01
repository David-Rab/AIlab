// Instruments as owned items (safety rework R5a; SPEC-RESEARCH §2.6, §2.10; SR-08 concepts 3–4). An instrument is an
// OwnedItem in SafetyDept.items: an owned way of reading traits, of one kind, reading the traits its data row covers
// (data/v2/safetyItems.ts), with ONE reliability definition per instrument per model:
//
//   reliability = strength · D(capability gap from the model it was built / last validated on, by kind)
//                 · (1 − G·trainedAgainst) · penalties (eval awareness on behavioural tests, legibility on reasoning
//                 reading, masks)
//
// = the chance it shows a trait that is present. strength is the item's TRUTH (engine: its hidden per-project draw,
// clamped at adoption; an item adopted on a rigged reading has its own weak truth, R6) or its EST (believed: the lab's estimate from
// its tests, × the trust factor from validations). Penalties: TRUE = true EA / masks / OBF / blind spots;
// BELIEVED = those the player knows of. Detection, validation, cases, the sight limit and the readouts all read this.
import { SAFETY_ITEM_BY_ID, type SafetyItemDef } from '../../../data/v2/safetyItems';
import { AG09_LATENT } from '../../../data/v2/agendas';
import { AG05_OVERSIGHT, OOM_PER_400_ELO } from '../../../data/v2/oversight';
import type { GameStateV2, InstrumentKind, ItemId, ModelVersion, OwnedItem, ToolFamily, TraitId } from '../types';
import { latentReasoningLive, versionById } from './common';
import { believedPenaltyParts, familyPenalty } from './detection';
import { measuredOom } from '../core/oversight';
import { decayOom, oomOfLevel } from '../core/capScale';
import { aligned } from './align';

export const INSTRUMENT_KIND_OF_FAMILY: Record<ToolFamily, InstrumentKind> = { BB: 'tests', COT: 'reasoning', WB: 'internals', OR: 'formal' };
export const FAMILY_OF_KIND: Record<InstrumentKind, ToolFamily> = { tests: 'BB', reasoning: 'COT', internals: 'WB', formal: 'OR', logs: 'COT' };
export const INSTRUMENT_KIND_LABEL: Record<InstrumentKind, string> = {
  tests: 'Behavioural tests', reasoning: 'Reasoning reading', internals: 'Internals', logs: 'Real-use logs', formal: 'Formal checks',
};

/** The data row of an item. */
export const itemDef = (t: Pick<OwnedItem, 'id'>): SafetyItemDef => SAFETY_ITEM_BY_ID[t.id];
/** The programme that built an instrument (its correlation group in combineTools until H8). */
export const programmeOf = (t: Pick<OwnedItem, 'id'>): string => itemDef(t).programme;
/** The kind of an instrument (its data row). */
export const instrumentKind = (t: Pick<OwnedItem, 'id'>): InstrumentKind => itemDef(t).instKind ?? 'tests';
/** The tool family of an instrument's kind (the penalty and evidence channel). */
export const familyOf = (t: Pick<OwnedItem, 'id'>): ToolFamily => FAMILY_OF_KIND[instrumentKind(t)];
/** How directly an instrument reads a trait (its data row's coverage; 0 = not at all). */
export const coverageOf = (t: Pick<OwnedItem, 'id'>, trait: TraitId): number => itemDef(t).reads?.[trait] ?? 0;

/** The kind of a reading through `family` taken in setting `use` (a monitor's reading in deployment is 'logs'). */
export function readingKind(family: ToolFamily, use?: string): InstrumentKind {
  return use === 'monitor' ? 'logs' : INSTRUMENT_KIND_OF_FAMILY[family];
}

/** The traits an instrument reads (coverage > 0). */
export function instrumentReads(t: Pick<OwnedItem, 'id'>): TraitId[] {
  const r = itemDef(t).reads ?? {};
  return (Object.keys(r) as TraitId[]).filter((k) => (r[k] ?? 0) > 0);
}

/** Owned instruments. */
export function instruments(s: GameStateV2): OwnedItem[] {
  return Object.values(s.player.safety.items).filter((t) => itemDef(t)?.kind === 'instrument');
}

/** The owned instrument `id`, if owned. */
export const ownedInstrument = (s: GameStateV2, id: ItemId): OwnedItem | undefined => {
  const t = s.player.safety.items[id];
  return t && itemDef(t)?.kind === 'instrument' ? t : undefined;
};

/** SR-08: capability gap of a model at x OOM above V0 from the model the instrument was built / last validated on (≥ 0). */
export function validationGap(t: Pick<OwnedItem, 'built'>, x: number): number {
  return Math.max(0, x - t.built.oom);
}

/** Goodhart factor (1 − G·trainedAgainst) ≥ 0. */
export function goodhartFactor(t: Pick<OwnedItem, 'id' | 'trainedAgainst'>): number {
  return Math.max(0, 1 - (itemDef(t).goodhart ?? 0) * (t.trainedAgainst ?? 0));
}

/** RF-S5: the player's trust factor on instrument `t` for one model: that model's own entry (a validation on it), else
 *  the entry of the model it was last validated on (extrapolated), else 1. Model-free readers pass no model and get the
 *  validated model's. Believed only. */
export function trustOf(t: Pick<OwnedItem, 'trust' | 'built'>, model?: string): number {
  const m = t.trust?.byModel;
  return (model !== undefined ? m?.[model] : undefined) ?? (t.built.on ? m?.[t.built.on] : undefined) ?? 1;
}

/** Capability decay D(x) by the item's data (decay oHalf, k) with the AG09-under-latent override (R14: 250/1 legible →
 *  5/2 neuralese) and the overseer-gap rule of debate (Engels et al. 2025: 0.517 per 400-Elo gap between the overseen
 *  model and an overseer at L 10; the Debate item carries the overseer credit, ≈ 4 OOM off the gap). */
export function decayAt(s: GameStateV2, t: Pick<OwnedItem, 'id' | 'built'>, x: number, latentKnown: boolean): number {
  const d = itemDef(t);
  if (d.programme === 'AG05') {
    const xo = oomOfLevel(s.hidden.timeline, AG05_OVERSIGHT.overseerL);
    const gap = Math.max(0, x - xo - (d.overseerCredit ? AG05_OVERSIGHT.debateCreditOom : 0));
    return Math.pow(AG05_OVERSIGHT.base, gap / OOM_PER_400_ELO);
  }
  const gap = validationGap(t, x);
  const oHalf = d.decay?.oHalf ?? 1e9;
  const k = d.decay?.k ?? 0;
  if (d.programme === 'AG09' && latentKnown) return decayOom(gap, Math.min(oHalf, AG09_LATENT.oHalf), AG09_LATENT.k);
  return decayOom(gap, oHalf, k);
}

/** SR-08 model-free part of an instrument's reliability: strength · D(gap) · (1 − G·trainedAgainst). TRUE: the item's
 *  truth (engine only); BELIEVED: its estimate (or `est`, a hypothetical estimate) × the trust factor on `model`,
 *  capped at 1. The per-model penalties are added by reliability(). */
export function reliabilityBase(s: GameStateV2, t: OwnedItem, x: number, believed: boolean, est?: number, model?: string): { base: number; strength: number; decay: number; goodhart: number } {
  const strength = believed ? est ?? t.est : t.truth;
  const decay = decayAt(s, t, x, latentReasoningLive(s));
  const goodhart = goodhartFactor(t);
  const base = believed ? Math.min(1, strength * decay * goodhart * trustOf(t, model)) : strength * decay * goodhart;
  return { base, strength, decay, goodhart };
}

/** What is read: a model at x OOM above V0; with `v` and `trait` the per-model penalties apply. Believed overrides for
 *  hypothetical readings: `est` the item's estimate, `ea` suppressed eval awareness, `obf` CoT obfuscation factor. */
export interface ReadTarget { x: number; v?: ModelVersion; trait?: TraitId; est?: number; ea?: number; obf?: number }

export interface Reliability {
  /** The chance the instrument shows a present trait on this model (base · penalty). */
  value: number;
  /** Model-free part: strength · decay · goodhart (· trust, believed) (sets a reading's noise). */
  base: number;
  /** The item's truth (true) or estimate (believed). */
  strength: number;
  decay: number;
  goodhart: number;
  /** Per-model penalty (1 without v / trait); biases a reading down. */
  penalty: number;
  /** Believed parts of the penalty (1 = none). */
  tests: number;
  legible: number;
  mask: number;
  /** Blind spots found on the model's line (belief view; 1 = none). */
  blind: number;
}

/** THE reliability of instrument t on a model (see the file header). */
export function reliability(s: GameStateV2, t: OwnedItem, r: ReadTarget, believed: boolean): Reliability {
  const b = reliabilityBase(s, t, r.x, believed, r.est, r.v?.id);
  const family = familyOf(t);
  let penalty = 1;
  let tests = 1;
  let legible = 1;
  let mask = 0;
  let blind = 1;
  if (r.v && r.trait) {
    if (believed) {
      const p = believedPenaltyParts(s, aligned(s, r.v), r.trait, family, r.x, r);
      tests = p.tests;
      legible = p.legible;
      mask = p.mask;
      blind = p.blind;
      penalty = Math.max(0, tests * legible * (1 - mask) * blind);
    } else penalty = familyPenalty(s, aligned(s, r.v), r.trait, family);
  }
  return { value: b.base * penalty, base: b.base, strength: b.strength, decay: b.decay, goodhart: b.goodhart, penalty, tests, legible, mask, blind };
}

/** Model-free reliability (reliability's base) at x OOM above V0: TRUE (engine) or BELIEVED. */
export const instrumentStrength = (s: GameStateV2, t: OwnedItem, x: number, believed: boolean): number => reliabilityBase(s, t, x, believed).base;

/** F16: an owned overseer-credit instrument (Debate) lifts the graders (traits.ts graderSound). TRUE: one not adopted on
 *  a rigged reading (R6: a rigged one is a weak candidate the saboteur passed); BELIEVED: any owned one. */
export function debateCredit(s: GameStateV2, believed: boolean): boolean {
  return instruments(s).some((t) => !!itemDef(t).overseerCredit && (believed || !t.rigged));
}

/** Believed mask on a tool family from the player's own training history (what they know they trained against). */
export function believedMask(s: GameStateV2, family: ToolFamily, cotPressured: boolean): number {
  let m = 0;
  for (const t of instruments(s)) if (familyOf(t) === family && (t.trainedAgainst ?? 0) > 0) m = 1 - (1 - m) * (1 - Math.min(0.9, 0.65 * (t.trainedAgainst ?? 0)));
  if (family === 'COT' && cotPressured) m = 1 - (1 - m) * 0.7;
  return m;
}

/** sd of what one training-against leaves visible, (1 − vis) ÷ (1 − d) with vis and d uniform over RETRAIN_VISIBLE and
 *  RETRAIN_TRUE (safety/traits.ts goodhartTrain): 0.087 [D, derived; the published ranges are the player's]. */
export const MASK_SD = 0.087;
/** The relative sd of the believed mask's visible factor (1 − believedMask) on a family: each trained-against instrument's
 *  factor is known to MASK_SD (relative errors add in quadrature); the pressured-reasoning factor is a known rule. */
export function believedMaskRelSd(s: GameStateV2, family: ToolFamily): number {
  if (family === 'OR') return 0;
  let rel2 = 0;
  for (const t of instruments(s)) if (familyOf(t) === family && (t.trainedAgainst ?? 0) > 0) rel2 += (MASK_SD / (1 - Math.min(0.9, 0.65 * (t.trainedAgainst ?? 0)))) ** 2;
  return Math.sqrt(rel2);
}

const pts = (f: number) => `−${Math.round((1 - f) * 100)}`;
const nameOf = (s: GameStateV2, id: string | null | undefined) => (id ? versionById(s, id)?.name ?? id : s.player.models.versions[0]?.name ?? 'V0');

/** "validated on Atlas-1" (concept 4: the model the reliability was measured on, or the instrument was built on). */
export function validatedLabel(s: GameStateV2, t: OwnedItem): string {
  return `validated on ${nameOf(s, t.built.on)}`;
}

/**
 * Reasons an instrument's BELIEVED reliability on model v (and trait, if given) is below its base, in player language
 * (concept 4): "not validated on V6", "capability gap −x", "trained against on V5 −x", "notices tests −x", "reasoning
 * not legible −x", "masked by training −x". Points are percent of reliability lost to that factor.
 */
export function reliabilityReasons(s: GameStateV2, t: OwnedItem, v: ModelVersion, trait?: TraitId, L?: number): string[] {
  const x = L === undefined ? measuredOom(s, v) : oomOfLevel(s.hidden.timeline, L);
  const r = reliability(s, t, { x, v, trait }, true);
  const out: string[] = [];
  if ((t.built.on ?? s.player.models.versions[0]?.id) !== v.id) out.push(`not validated on ${v.name}`);
  if (r.decay < 0.995) out.push(`capability gap from ${nameOf(s, t.built.on)} ${pts(r.decay)}`);
  if (r.goodhart < 0.995) out.push(`trained against${t.trainedAgainstOn ? ` on ${nameOf(s, t.trainedAgainstOn)}` : ''} ${pts(r.goodhart)}`);
  if (r.tests < 0.995) out.push(`notices tests ${pts(r.tests)}`);
  if (r.legible < 0.995) out.push(`reasoning not legible ${pts(r.legible)}`);
  if (r.mask > 0.005) out.push(`masked by training ${pts(1 - r.mask)}`);
  return out;
}

/** Display name of an instrument (or any safety item id). */
export function instrumentName(t: Pick<OwnedItem, 'id'> | string): string {
  const id = typeof t === 'string' ? t : t.id;
  return SAFETY_ITEM_BY_ID[id]?.name ?? id;
}
