// Detection: observations, family penalties, belief updates, masks (V2-SPEC §3.5.6). Owner: WS2.
//
// Truth → proxy. ONE reading rule (SPEC-HARM §2.8): o = x_true · penalty_family + N(0, σ), σ = σ0 · m_occ / (max(0.1,
// base) · √depth), and beliefs update by the Gaussian rule. Three automatic occasions call it: release evaluations
// (releaseReadings, from the finished-evaluations log), live monitors (runtimeMonitoring, depth = coverage) and deep
// looks (cases: investigations.ts). Eval awareness, masks and undiscovered U-modes bias the reading; the player only
// ever sees beliefs (est ± sd), safety-eval rates and incidents.
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
import { UMODE_BY_ID } from '../../../data/v2/umodes';
import type { BeliefEvidence, FinishedEval, GameStateV2, ModelVersion, OwnedItem, RngLike, SystemCtx, ToolFamily, TraitBelief, TraitId } from '../types';
import { clamp, clamp01, sigmoid, versionById } from './common';
import { measuredOom, versionOom } from './oversight';
import { oomOfLevel } from '../core/capScale';
import { believedMask, coverageOf, familyOf, instrumentStrength, instruments, ownedInstrument, programmeOf, reliability } from './instruments';
import { noteReading } from './disagreement';
import { hiddenUModes } from './umodes';
import { alignOf, aligned, type AlignedVersion } from './align';
import { cotResist } from '../core/traitInputs';
import { internalFleets } from '../departments/agents';
import { routineWatch, watchStrength } from './acts';
import { takesEaPenalty } from '../core/traitInputs';

export const SD_MAX = 0.35;

/** SR-06: a belief keeps its last 20 pieces of evidence (oldest first). */
export const BELIEF_EVIDENCE_CAP = 20;
/** "Unknown" (SAFETY-REDESIGN §2.2 concept 2): the 90% range (est ± 1.64·sd) is wider than 30 points. Derived, never
 *  stored. */
export const UNKNOWN_RANGE = 0.3;
export function beliefRange(b: Pick<TraitBelief, 'sd'> | undefined): number {
  return 2 * 1.64 * (b?.sd ?? SD_MAX);
}
export function beliefUnknown(b: Pick<TraitBelief, 'sd'> | undefined): boolean {
  return beliefRange(b) > UNKNOWN_RANGE;
}
/** RF-S1 (decision 4, "not knowing counts as risk"): the upper end of a belief's 90% range, est + 1.64·sd (clamped); no
 *  belief at all reads as 0 with the widest sd. The Safety framework's belief rule and the trusted rule read this. */
export function beliefHi(b: Pick<TraitBelief, 'est' | 'sd'> | undefined): number {
  return clamp01((b?.est ?? 0) + 1.64 * (b?.sd ?? SD_MAX));
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
/** `list` with `e` appended: a new array capped at BELIEF_EVIDENCE_CAP (oldest dropped), numbers to 3 decimals. */
export function withEvidence(list: readonly BeliefEvidence[] | undefined, e: BeliefEvidence): BeliefEvidence[] {
  const out = (list ?? []).slice(-(BELIEF_EVIDENCE_CAP - 1));
  out.push({ day: e.day, source: e.source, reading: r3(e.reading), noise: r3(e.noise) });
  return out;
}

/** Gaussian belief update (§3.5.6): 1/sd'² = 1/sd² + 1/σ²; clarity = 1 − sd/0.35. SR-06: the reading o and its σ go on
 *  the belief's evidence list under `source`. */
export function updateBelief(b: TraitBelief, o: number, sigma: number, day: number, source = 'obs'): TraitBelief {
  const prec = 1 / (b.sd * b.sd) + 1 / (sigma * sigma);
  const sd = Math.sqrt(1 / prec);
  const est = clamp01(sd * sd * (b.est / (b.sd * b.sd) + o / (sigma * sigma)));
  return { est, sd, clarity: Math.max(0, 1 - sd / SD_MAX), lastObsDay: day, evidence: withEvidence(b.evidence, { day, source, reading: o, noise: sigma }) };
}

/** CoT controllability at x OOM of effective compute above V0: ctl(x) = 0.8·σ((x − 1.0)/0.3) (anchors 1.7% → 16% →
 *  61%, R14 §1.6A). RD-L05: was 0.8·σ((L − 7)/0.6) in display levels; L 7 = 1.0 OOM above V0 on ai2027 and 0.6 levels
 *  = 0.3 OOM there (2.0 levels per OOM). */
export function cotControllability(x: number): number {
  return 0.8 * sigmoid((x - 1.0) / 0.3);
}

/** Obfuscation beyond the baseline hides intent from CoT monitors (E15/E16, M4) [D]: the COT penalty uses
 *  max(ctl(L), obfuscation(OBF)), obfuscation = (OBF − 0.25)/0.75 clamped to [0, 1]. */
export function cotObfuscation(obf: number): number {
  return clamp01((obf - 0.25) / 0.75);
}

/** EA multiplier on the BB penalty: 0.8 (E12), × 0.7 with realistic honeypots owned (F26), suppression lowers EA. */
export function eaCoef(s: GameStateV2): number {
  return ownedInstrument(s, 'T-HONEY') ? 0.8 * 0.7 : 0.8;
}
export function eaSuppression(s: GameStateV2): number {
  return ownedInstrument(s, 'T-EASUP') ? 0.5 : 0;
}

/**
 * TRUE family penalty on observing `trait` in version `v` (engine; reads masks, true EA and undiscovered U-modes).
 *  BB  : (1 − 0.8·EA) for B-nodes and SYC/RH; × (1 − mask_BB)
 *  COT : monitorability · (1 − max(ctl(L)·(1 − resist), obf(OBF))) · (1 − mask_COT); 0 on a latent-reasoning model; resist = 0.5 on
 *        a faithful-CoT version (P23, data/v2/safetyIdeas.ts FAITHFUL_COT), else 0
 *  WB  : (1 − mask_WB) · (1 − 0.5[U05]) · (1 − 0.6[U22])   (undiscovered)
 *  OR  : 1
 */
export function familyPenalty(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily): number {
  const mask = v.masks[trait]?.[family] ?? 0;
  const hidden = hiddenUModes(s, v);
  if (family === 'BB') {
    let ea = v.traitsTrue.EA;
    let extraMask = 0;
    for (const u of hidden) {
      const e = UMODE_BY_ID[u].effect;
      ea += e.eaBias ?? 0;
      extraMask = Math.max(extraMask, e.bbMask?.[trait] ?? 0);
    }
    ea = clamp01(ea) * (1 - eaSuppression(s));
    const p = takesEaPenalty(trait) ? 1 - eaCoef(s) * ea : 1;
    return Math.max(0, p * (1 - mask) * (1 - extraMask));
  }
  if (family === 'COT') {
    if (v.design.cot === 'latent') return 0; // H-7: latent reasoning leaves nothing to read (a known rule, no hidden λ2)
    let p = v.monitorability * (1 - Math.max(cotControllability(versionOom(s, v)) * (1 - cotResist(v.design?.cot)), cotObfuscation(v.traitsTrue.OBF))) * (1 - mask);
    for (const u of hidden) p *= 1 - (UMODE_BY_ID[u].effect.cotPenalty ?? 0);
    return Math.max(0, p);
  }
  if (family === 'WB') {
    let p = 1 - mask;
    for (const u of hidden) p *= 1 - (UMODE_BY_ID[u].effect.wbPenalty ?? 0);
    return Math.max(0, p);
  }
  return 1;
}

/** SR-08: the BELIEVED penalty's parts, each a factor in [0, 1] (product = believedPenalty): `tests` = the eval-awareness
 *  factor on behavioural tests (believed EA, or `ea` = an already-suppressed override), `legible` = reasoning legibility
 *  on reasoning reading (CoT controllability at x, believed OBF or `obf`, 0 on latent reasoning), `mask` = what the player's own
 *  training against the family hides. */
export function believedPenaltyParts(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily, x: number, o: { ea?: number; obf?: number } = {}): { tests: number; legible: number; mask: number } {
  const pressured = v.design.cot === 'pressured';
  const mask = believedMask(s, family, pressured && (trait === 'RH' || trait === 'CONCEAL'));
  let tests = 1;
  let legible = 1;
  if (family === 'BB' && takesEaPenalty(trait)) {
    const ea = o.ea ?? (v.beliefs.EA?.est ?? 0.15) * (1 - eaSuppression(s));
    tests = Math.max(0, 1 - eaCoef(s) * ea);
  } else if (family === 'COT') {
    const obf = o.obf ?? cotObfuscation(v.beliefs.OBF?.est ?? 0);
    legible = v.design.cot === 'latent' ? 0 : Math.max(0, v.monitorability * (1 - Math.max(cotControllability(x) * (1 - cotResist(v.design?.cot)), obf)));
  }
  return { tests, legible, mask: family === 'OR' ? 0 : mask };
}

/** BELIEVED family penalty (for U): believed EA, the player's own training-against history, the known latent-reasoning rule. */
export function believedPenalty(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily, L: number): number {
  const p = believedPenaltyParts(s, v, trait, family, oomOfLevel(s.hidden.timeline, L));
  return Math.max(0, p.tests * p.legible * (1 - p.mask));
}

/**
 * Combine detection strengths of several tools (§3.5.6 "correlated tools"): tools whose agendas share a main latent
 * combine as d1 + 0.3·d2·(1 − d1) + …; groups on different assumptions combine independently.
 */
export function combineTools(items: { agenda: string; d: number }[]): number {
  const ds: number[] = [];
  const keys: string[] = [];
  for (const it of items) {
    ds.push(it.d);
    keys.push(groupKeyOf(it.agenda));
  }
  return combineKeyed(ds, keys);
}
/** combineTools on parallel arrays: detection strengths and their correlation groups (groupKeyOf). P2: groups in
 *  first-seen order as arrays (was a Map; same groups, order and arithmetic). */
export function combineKeyed(d: readonly number[], key: readonly string[]): number {
  const keys: string[] = [];
  const groups: number[][] = [];
  for (let i = 0; i < d.length; i++) {
    if (d[i] <= 0) continue;
    const j = keys.indexOf(key[i]);
    if (j >= 0) groups[j].push(d[i]);
    else {
      keys.push(key[i]);
      groups.push([d[i]]);
    }
  }
  let miss = 1;
  for (const ds of groups) {
    if (ds.length > 1) sortDesc(ds);
    let acc = 0;
    for (let i = 0; i < ds.length; i++) acc = i === 0 ? ds[i] : acc + 0.3 * ds[i] * (1 - acc);
    miss *= 1 - clamp01(acc);
  }
  return 1 - miss;
}
/** Descending sort of a short list of numbers in place: insertion sort (the values come out exactly as with
 *  sort((a, b) => b − a)); NaN keeps the built-in sort. */
function sortDesc(ds: number[]) {
  for (const d of ds) if (d !== d) {
    ds.sort((a, b) => b - a);
    return;
  }
  for (let i = 1; i < ds.length; i++) {
    const x = ds[i];
    let j = i - 1;
    while (j >= 0 && ds[j] < x) {
      ds[j + 1] = ds[j];
      j--;
    }
    ds[j + 1] = x;
  }
}
const GROUP_KEY = new Map<string, string>();
/** Correlation group of an agenda's tools: its main latent, or the agenda alone. */
export function groupKeyOf(agenda: string): string {
  let k = GROUP_KEY.get(agenda);
  if (k === undefined) {
    const lat = AGENDA_BY_ID[agenda as keyof typeof AGENDA_BY_ID]?.mainLatent ?? 'none';
    k = lat === 'none' ? `solo:${agenda}` : lat;
    GROUP_KEY.set(agenda, k);
  }
  return k;
}

/** Rigged instruments (until R6) of `family` covering `trait`: they mask (×0.5) instead of detecting. */
export function falseMask(s: GameStateV2, trait: TraitId, family: ToolFamily): number {
  for (const t of instruments(s)) if (t.rigged && familyOf(t) === family && coverageOf(t, trait) > 0) return 0.5;
  return 0;
}

/** σ0 of the reading rule [D, v2]. */
export const SIGMA0 = 0.12;
/** Where a reading is taken: a release evaluation by the lab (suite) or by an outside evaluator (external), a live
 *  monitor over real-use logs (monitor), a deep look (case). Names the evidence source "<occasion>/<family>". */
export type ReadOccasion = 'suite' | 'external' | 'monitor' | 'case';
/** m_occ: live monitors read noisier than a deliberate look [D, today's]. */
const OCCASION_NOISE: Record<ReadOccasion, number> = { suite: 1, external: 1, monitor: 2, case: 1 };

/** σ = σ0 · m_occ / (max(0.1, base) · √depth). `base` = the combined reliability of the owned instruments of the kind on
 *  the trait; `depth` = how much looking (release depth, watched share, engineer-days ÷ 30). */
export function readingSigma(base: number, depth: number, occasion: ReadOccasion): number {
  return (SIGMA0 * OCCASION_NOISE[occasion]) / (Math.max(0.1, base) * Math.sqrt(Math.max(1e-6, depth)));
}

/**
 * THE reading rule (SPEC-HARM §2.8), truth side: o = clamp01(x_t · pen_K(v, t) + ε), ε ~ N(0, σ²). Draws once from `rng`;
 * stores nothing.
 */
export function read(s: GameStateV2, rng: RngLike, v: ModelVersion, trait: TraitId, family: ToolFamily, base: number, depth: number, occasion: ReadOccasion): { o: number; sigma: number } {
  const sigma = readingSigma(base, depth, occasion);
  const pen = familyPenalty(s, aligned(s, v), trait, family) * (1 - falseMask(s, trait, family));
  return { o: clamp(alignOf(s, v.id).traitsTrue[trait] * pen + rng.normal(0, sigma), 0, 1), sigma }; // a measured rate lies in [0, 1]
}

/** One reading, stored: `read`, the disagreement check (SR-10), the existing belief update (H9 rebuilds it). The evidence
 *  source is "<occasion>/<family>". Returns the observed value. */
export function takeReading(s: GameStateV2, rng: RngLike, day: number, v: ModelVersion, trait: TraitId, family: ToolFamily, base: number, depth: number, occasion: ReadOccasion): number {
  const { o, sigma } = read(s, rng, v, trait, family, base, depth, occasion);
  const al = alignOf(s, v.id);
  const prior: TraitBelief = al.beliefs[trait] ?? { est: 0.2, sd: SD_MAX, clarity: 0, evidence: [] };
  noteReading(s, day, v, trait, family, occasion, o, sigma, prior.evidence);
  al.beliefs[trait] = updateBelief(prior, o, sigma, day, `${occasion}/${family}`);
  return o;
}

/** Combined TRUE detection of `trait` by the owned instruments of one family on version v (strength for σ). */
export function familyDetection(s: GameStateV2, _v: ModelVersion, trait: TraitId, family: ToolFamily, X: number, tools?: readonly OwnedItem[]): number {
  const items: { agenda: string; d: number }[] = [];
  for (const t of tools ?? instruments(s)) {
    if (familyOf(t) !== family) continue;
    const cov = coverageOf(t, trait);
    if (cov <= 0) continue;
    items.push({ agenda: programmeOf(t), d: cov * instrumentStrength(s, t, X, false) });
  }
  return combineTools(items);
}

/** Release-evaluation depth by the suite's depth (framework depth: standard 1, deep 2) [D]. */
export const RELEASE_DEPTH: Record<FinishedEval['depth'], number> = { basic: 0.5, full: 1, deep: 2 };
/** An outside evaluator's behavioural tests read at least this reliably (elicitation) [D]. */
export const EXTERNAL_ELICITATION = 0.35;

/**
 * Release evaluation (occasion 1): one evaluation from the finished-evaluations log reads the traits through the
 * behavioural tests, reasoning reading and the owned internals at the evaluation's depth. An outside evaluator's reading
 * is a second one, its behavioural tests at least EXTERNAL_ELICITATION. The k-of-n alignment-eval results are written by
 * the evaluation itself (models/benchmarks.ts runEvalSuite → safety/alignmentEvals.ts).
 */
export function releaseReadings(s: GameStateV2, rng: RngLike, day: number, v: ModelVersion, e: FinishedEval): void {
  const X = versionOom(s, v);
  const outside = e.by === 'evalIndep';
  const depth = RELEASE_DEPTH[e.depth];
  for (const trait of TRAIT_IDS) {
    for (const fam of ['BB', 'COT', 'WB'] as ToolFamily[]) {
      let base = familyDetection(s, v, trait, fam, X);
      if (outside && fam === 'BB') base = Math.max(base, EXTERNAL_ELICITATION);
      if (base <= 0.02) continue;
      takeReading(s, rng, day, v, trait, fam, base, depth, outside ? 'external' : 'suite');
    }
  }
}

/**
 * Live monitors (occasion 2, weekly): reasoning reading and internals through the monitors on deployed and internal
 * versions, σ × 2, depth = the watched share of the week's use (safety/stop.ts monitorStrength: watched share × the gap
 * factor): an internal fleet by its monitors, a product model by the routine-research fleet's monitor (the runtime stack
 * also samples product traffic) or its own product monitor, whichever is larger.
 */
export function runtimeMonitoring(s: GameStateV2, ctx: SystemCtx): void {
  const lab = routineWatch(s);
  const q = new Map<string, number>();
  const put = (id: string, x: number) => q.set(id, Math.max(q.get(id) ?? 0, x));
  for (const d of s.player.deployments) {
    const v = d.status === 'withdrawn' ? undefined : versionById(s, d.versionId);
    if (!v) continue;
    if (d.channel === 'internal') put(v.id, watchStrength(s, v));
    else put(v.id, d.monitorId ? Math.max(lab, watchStrength(s, v, d)) : lab);
  }
  for (const f of internalFleets(s)) put(f.v.id, watchStrength(s, f.v));
  const rng = ctx.rng('safety');
  for (const [id, coverage] of q) {
    if (coverage <= 0.05) continue;
    const v = versionById(s, id);
    if (!v || v.status === 'retired') continue;
    const X = versionOom(s, v);
    for (const trait of TRAIT_IDS) {
      if (TRAIT_BY_ID[trait].layer === 'P') continue;
      for (const fam of ['COT', 'WB'] as ToolFamily[]) {
        const base = familyDetection(s, v, trait, fam, X);
        if (base <= 0.05) continue;
        takeReading(s, rng, ctx.day, v, trait, fam, base, coverage, 'monitor');
      }
    }
  }
}

const STACK_FAMILIES: ToolFamily[] = ['BB', 'COT', 'WB', 'OR'];

/**
 * TRUE detection of each trait in `traits` by the whole active stack on version v (engine only): per family the
 * combined tool strength at the version's capability (OOM above V0) times the true family penalty (EA, masks, OBF, undiscovered U-modes),
 * families combined independently. M4: post-training removes a trait only as far as this stack (plus what training
 * itself elicits) can see it (§3.5.4 "what you can see you can fix"), so masks and decayed tools also cost removal.
 */
export function stackDetectionMap(s: GameStateV2, v: AlignedVersion, traits: readonly TraitId[]): Partial<Record<TraitId, number>> {
  const X = versionOom(s, v);
  // One pass over the stack: each tool's true strength once (it depends on capability only), then per trait and family the
  // familyDetection combination of cov · strength, times the true family penalty.
  const tools: { t: OwnedItem; str: number }[] = [];
  for (const t of instruments(s)) {
    const str = instrumentStrength(s, t, X, false);
    if (str > 0) tools.push({ t, str });
  }
  const out: Partial<Record<TraitId, number>> = {};
  for (const trait of traits) {
    let miss = 1;
    for (const fam of STACK_FAMILIES) {
      const items: { agenda: string; d: number }[] = [];
      for (const { t, str } of tools) {
        if (familyOf(t) !== fam) continue;
        const cov = coverageOf(t, trait);
        if (cov > 0) items.push({ agenda: programmeOf(t), d: cov * str });
      }
      if (!items.length) continue;
      const d = combineTools(items);
      if (d > 0) miss *= 1 - d * familyPenalty(s, v, trait, fam) * (1 - falseMask(s, trait, fam));
    }
    out[trait] = 1 - miss;
  }
  return out;
}

/** SR-15: the BELIEVED counterpart of stackDetectionMap for the run plan's prediction (P6): each tool's believed strength
 *  at the measured capability, combined per family as stackDetectionMap does, times the family's believed penalty
 *  (believedPenaltyParts: believed EA, legibility, the player's own masks). Visible only. */
export function believedStackDetectionMap(s: GameStateV2, v: AlignedVersion, traits: readonly TraitId[]): Partial<Record<TraitId, number>> {
  const X = measuredOom(s, v);
  const tools: { t: OwnedItem; str: number }[] = [];
  for (const t of instruments(s)) {
    const str = instrumentStrength(s, t, X, true);
    if (str > 0) tools.push({ t, str });
  }
  const out: Partial<Record<TraitId, number>> = {};
  for (const trait of traits) {
    let miss = 1;
    for (const fam of STACK_FAMILIES) {
      const items: { agenda: string; d: number }[] = [];
      let first: OwnedItem | undefined;
      for (const { t, str } of tools) {
        if (familyOf(t) !== fam) continue;
        const cov = coverageOf(t, trait);
        if (cov > 0) { items.push({ agenda: programmeOf(t), d: cov * str }); first ??= t; }
      }
      if (!items.length || !first) continue;
      const d = combineTools(items);
      if (d > 0) miss *= 1 - d * reliability(s, first, { x: X, v, trait }, true).penalty;
    }
    out[trait] = 1 - miss;
  }
  return out;
}

// SR-06 (SAFETY-REDESIGN §6 #6): no belief drift with time (driftBeliefs deleted). Evidence is about a checkpoint and a
// frozen model does not change, so a belief moves only through evidence; a new model starts from its parent's belief
// moved and widened by the run's predicted change (traits.ts predictBeliefs) and a stream version widens by its own
// training (traits.ts applyStreamDay).

/** Expected (noise-free) observation of a trait through a family — used by tests and the end screen. Engine only. */
export function expectedObservation(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily): number {
  return v.traitsTrue[trait] * familyPenalty(s, v, trait, family) * (1 - falseMask(s, trait, family));
}

