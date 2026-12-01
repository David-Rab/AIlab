// Small rules the trait graph reads (stepTraits, the signals, the reference lineage), moved below safety, models and npc
// (SPEC-HARM H13) so npc's reference curve and the player's runs share one set of pure rules without importing safety/.
import { FAITHFUL_COT } from '../../../data/v2/safetyIdeas';
import { MONITOR_ANCHOR, MONITOR_CATCH_BASE, OOM_PER_400_ELO } from '../../../data/v2/oversight';
import { RL_FAMILY_IDS, RL_FAMILY_NEEDS, RL_FOCUS_SHARE } from '../../../data/v2/runDesign';
import { EXPERT_START_T, EXPLOIT_START, S2_PER_EXPLOIT, START_TASKS } from '../../../data/v2/suites';
import { POSITION_BY_ID, type PositionDef } from '../../../data/v2/starts';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import type { EnvSuite, PostDesign, RLFamily, TechniqueId, TraitId } from '../types';

/** Catch rate of a monitor at a capability gap (OOM): log-linear from MONITOR_CATCH_BASE at no gap to Engels' Backdoor
 *  Code rate (10%) at a 400-Elo gap: 0.85 · (0.10/0.85)^(gap ÷ 6.8). */
export function monitorCatchAt(gapOom: number): number {
  return MONITOR_CATCH_BASE * Math.pow(MONITOR_ANCHOR / MONITOR_CATCH_BASE, Math.max(0, gapOom) / OOM_PER_400_ELO);
}

/** The same rule as a factor (1 at no gap): how much of an overseer's no-gap catch survives the gap. */
export const gapFactor = (gapOom: number) => monitorCatchAt(gapOom) / MONITOR_CATCH_BASE;

/** P23: share of CoT pressure and CoT controllability a design's reasoning resists (faithful-by-construction: 0.5). */
export function cotResist(cot: PostDesign['cot'] | undefined): number {
  return cot === 'faithful' ? FAITHFUL_COT.resist : 0;
}

/** Prefix of a "train against an instrument" entry in PostDesign.methods. */
export const AGAINST = 'against:';

export const againstOf = (post: Pick<PostDesign, 'methods'> | undefined): TechniqueId[] =>
  (post?.methods ?? []).filter((m) => m.startsWith(AGAINST)).map((m) => m.slice(AGAINST.length));

/** How a method's efficacy is read: the engine's truth or the player's belief (safety/methods.ts methodEfficacy). */
export type EffView = 'true' | 'believed';

/** Believed view: a stated q, or an end of the lab's range for each method (RF-S14: methodQRange; predictBeliefs' spread). */
export type MethodQ = number | 'lo' | 'hi';

/** Behaviour-gap traits: B-nodes plus SYC/RH take the E12 eval-awareness penalty on behavioural evals. */
export function takesEaPenalty(trait: TraitId): boolean {
  return TRAIT_BY_ID[trait].layer === 'B' || trait === 'SYC' || trait === 'RH';
}

export type FamilyMap = Partial<Record<RLFamily, number>>;

/** Family weights of the RL budget (sum 1): broad = equal over the available families; one or two focus families =
 *  RL_FOCUS_SHARE on them, the rest spread equally over the other available families [D]. */
export function rlWeights(focus: RLFamily[] | 'broad', available: RLFamily[]): FamilyMap {
  const out: FamilyMap = {};
  const fam = focus === 'broad' ? [] : focus.filter((f) => available.includes(f));
  if (!fam.length) {
    for (const f of available) out[f] = 1 / available.length;
    return out;
  }
  const rest = available.filter((f) => !fam.includes(f));
  const kFocus = rest.length ? RL_FOCUS_SHARE : 1;
  for (const f of fam) out[f] = kFocus / fam.length;
  for (const f of rest) out[f] = (1 - kFocus) / rest.length;
  return out;
}

/** Families whose environments exist without a paradigm (every start suite). */
export const START_SUITE_FAMILIES: RLFamily[] = RL_FAMILY_IDS.filter((f) => !RL_FAMILY_NEEDS[f]);

export const startExploit = (f: RLFamily, mult: number) => Math.min(1, EXPLOIT_START[f] * mult);

/** A start suite holds EXPERT_START_T of expert data (START_TASKS tasks); a family's first suite starts empty (RD-B03). */
export const startSuite = (f: RLFamily, mult: number, empty = false): EnvSuite => ({ exploit: startExploit(f, mult), expertT: empty ? 0 : EXPERT_START_T, tasks: empty ? 0 : START_TASKS, builds: 0, hardenings: 0 });

/** Start suites of a start position: the six start families, start exploitability × the position's multiplier. */
export function startSuites(position: Pick<PositionDef, 'exploitMult'> = POSITION_BY_ID.frontier): Partial<Record<RLFamily, EnvSuite>> {
  const m = position.exploitMult;
  return Object.fromEntries(START_SUITE_FAMILIES.map((f) => [f, startSuite(f, m)])) as Partial<Record<RLFamily, EnvSuite>>;
}

/** S2 before the RL budget's pressure, the one formula: S2_PER_EXPLOIT · Σ_f w_f · x_f (MODEL-V3 §11.2: RL compute
 *  share × exploitability). */
export const suiteS2 = (w: FamilyMap, exploit: FamilyMap) =>
  S2_PER_EXPLOIT * (Object.entries(w) as [RLFamily, number][]).reduce((a, [f, wf]) => a + wf * (exploit[f] ?? EXPLOIT_START[f]), 0);
