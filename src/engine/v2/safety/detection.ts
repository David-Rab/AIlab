// Detection: observations, family penalties, the believed penalty, masks (V2-SPEC §3.5.6). Owner: WS2.
//
// Truth → proxy. ONE reading rule (SPEC-HARM §2.8): o = x_true · penalty_family + N(0, σ), σ = σ0 · m_occ / (max(0.1,
// base) · √depth). Three automatic occasions call it: release evaluations (releaseReadings, from the finished-evaluations
// log), live monitors (runtimeMonitoring, depth = coverage) and deep looks (deepLooks.ts). Eval awareness,
// masks and blind spots bias the reading. Each reading is stored with what the player believes about it (σ from
// the believed reliability, the believed penalty p̂ and its sd: penaltyBelief) and the belief is recomputed from its
// evidence (safety/beliefs.ts, SPEC-HARM §2.9); the player only ever sees beliefs, safety-eval rates and incidents.
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
import type { BeliefEvidence, FinishedEval, GameStateV2, ModelVersion, OwnedItem, RngLike, SystemCtx, ToolFamily, TraitId } from '../types';
import { clamp, clamp01, sigmoid, versionById } from './common';
import { measuredOom, versionOom } from '../core/oversight';
import { oomOfLevel } from '../core/capScale';
import { INSTRUMENT_KIND_OF_FAMILY, believedMask, believedMaskRelSd, coverageOf, familyOf, instrumentStrength, instruments, ownedInstrument, programmeOf, reliability } from './instruments';
import { noteReading } from './disagreement';
import { blindSpotFactor, foundFactor, lineRisk } from './blindSpots';
import { alignOf, aligned, type AlignedVersion } from './align';
import { cotResist } from '../core/traitInputs';
import { internalFleets } from '../departments/agents';
import { routineWatch, watchStrength } from './acts';
import { takesEaPenalty } from '../core/traitInputs';
import { productMonitor } from '../models/products';
import { P_HAT_MIN, SD_MAX, priorBelief, withReading } from './beliefs';
import { learnWorldK } from './worldK';
import { realismMean } from './realism';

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
 * TRUE family penalty on observing `trait` in version `v` (engine; reads masks, true EA and the line's blind spots), × the
 * line's blind-spot factor for the family's instrument kind (found or not; SPEC-DIALS §2.1):
 *  BB  : (1 − 0.8·EA) for B-nodes and SYC/RH; × (1 − mask_BB); × B-TEST
 *  COT : monitorability · (1 − max(ctl(L)·(1 − resist), obf(OBF))) · (1 − mask_COT); 0 on a latent-reasoning model; resist = 0.5 on
 *        a faithful-CoT version (P23, data/v2/safetyIdeas.ts FAITHFUL_COT), else 0; × B-RSN
 *  WB  : (1 − mask_WB) · B-INT
 *  OR  : 1
 */
export function familyPenalty(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily): number {
  const mask = v.masks[trait]?.[family] ?? 0;
  const blind = blindSpotFactor(v.blindSpots, INSTRUMENT_KIND_OF_FAMILY[family]);
  if (family === 'BB') {
    const ea = clamp01(v.traitsTrue.EA) * (1 - eaSuppression(s));
    const p = takesEaPenalty(trait) ? 1 - eaCoef(s) * ea : 1;
    return Math.max(0, p * (1 - mask) * blind);
  }
  if (family === 'COT') {
    if (v.design.cot === 'latent') return 0; // H-7: latent reasoning leaves nothing to read (a known rule, no hidden λ2)
    return Math.max(0, v.monitorability * (1 - Math.max(cotControllability(versionOom(s, v)) * (1 - cotResist(v.design?.cot)), cotObfuscation(v.traitsTrue.OBF))) * (1 - mask) * blind);
  }
  if (family === 'WB') return Math.max(0, (1 - mask) * blind);
  return 1;
}

/** SR-08: the BELIEVED penalty's parts, each a factor in [0, 1] (product = believedPenalty): `tests` = the eval-awareness
 *  factor on behavioural tests (believed EA, or `ea` = an already-suppressed override), `legible` = reasoning legibility
 *  on reasoning reading (CoT controllability at x, believed OBF or `obf`, 0 on latent reasoning), `mask` = what the player's own
 *  training against the family hides, `blind` = the blind spots found on the line (exact; named-unchecked ones are a risk in the
 *  belief, beliefs.ts ChannelRisk). */
export function believedPenaltyParts(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily, x: number, o: { ea?: number; obf?: number } = {}): { tests: number; legible: number; mask: number; blind: number } {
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
  return { tests, legible, mask: family === 'OR' ? 0 : mask, blind: foundFactor(s, v, family) };
}

/** BELIEVED family penalty (for U): believed EA, the player's own training-against history, the known latent-reasoning rule. */
export function believedPenalty(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily, L: number): number {
  const p = believedPenaltyParts(s, v, trait, family, oomOfLevel(s.hidden.timeline, L));
  return Math.max(0, p.tests * p.legible * (1 - p.mask) * p.blind);
}

/** The believed eval-awareness factor of behavioural tests on `trait` at a believed (unsuppressed) eval awareness `ea`. */
export type TestsFactor = (ea: number) => number;
const testsFactor = (s: GameStateV2, trait: TraitId): TestsFactor => (ea) => (takesEaPenalty(trait) ? Math.max(0, 1 - eaCoef(s) * ea * (1 - eaSuppression(s))) : 1);

/**
 * SPEC-HARM §2.9: the believed penalty p̂ of a reading through `family` on `trait` of v at x OOM (believedPenaltyParts)
 * and its sd from what the player does not know about it: the eval-awareness factor at the ends of the EA belief's ±1 sd
 * (behavioural tests), legibility at the ends of the OBF belief's ±1 sd (reasoning reading), and the spread of the lab's
 * own masks (believedMaskRelSd); relative errors add in quadrature. `tests`: the tests' awareness factor (an alignment
 * eval's own confound). Belief view only.
 */
export function penaltyBelief(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily, x: number, tests: TestsFactor = testsFactor(s, trait)): { p: number; sd: number } {
  const parts = believedPenaltyParts(s, v, trait, family, x);
  const band = (b: { est: number; sd: number } | undefined, f: (u: number) => number) => {
    const est = b?.est ?? 0, sd = b?.sd ?? SD_MAX;
    const mid = f(est);
    return { mid, rel: mid > 1e-9 ? Math.abs(f(clamp01(est + sd)) - f(clamp01(est - sd))) / 2 / mid : 0 };
  };
  let rel2 = believedMaskRelSd(s, family) ** 2;
  let p = parts.legible * (1 - parts.mask) * parts.blind;
  if (family === 'BB') {
    const t = band(v.beliefs.EA, tests);
    p *= t.mid;
    rel2 += t.rel ** 2;
  } else if (family === 'COT' && parts.legible > 0) {
    const l = band(v.beliefs.OBF, (obf) => believedPenaltyParts(s, v, trait, family, x, { obf: cotObfuscation(obf) }).legible);
    rel2 += l.rel ** 2;
  }
  return { p, sd: p * Math.sqrt(rel2) };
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

/** σ0 of the reading rule [D, v2]. */
export const SIGMA0 = 0.12;
/** Where a reading is taken: a release evaluation by the lab (suite) or by an outside evaluator (external), a live
 *  monitor over real-use logs (monitor), a deep look (look). Names the evidence source "<occasion>/<family>". */
export type ReadOccasion = 'suite' | 'external' | 'monitor' | 'look';
/** m_occ: live monitors read noisier than a deliberate look [D, today's]. */
const OCCASION_NOISE: Record<ReadOccasion, number> = { suite: 1, external: 1, monitor: 2, look: 1 };

/** σ = σ0 · m_occ / (max(0.1, base) · √depth). `base` = the combined reliability of the owned instruments of the kind on
 *  the trait; `depth` = how much looking (release depth, watched share, engineer-days ÷ 30). */
export function readingSigma(base: number, depth: number, occasion: ReadOccasion): number {
  return (SIGMA0 * OCCASION_NOISE[occasion]) / (Math.max(0.1, base) * Math.sqrt(Math.max(1e-6, depth)));
}

/**
 * THE reading rule (SPEC-HARM §2.8), truth side: o = clamp01(x_t · pen_K(v, t) + ε + shift·σ), ε ~ N(0, σ²). `shift`
 * (standard errors): a tampered reading's bias (a sabotaged deep look reads −β, SPEC-LEVERS §4.2); 0 otherwise. Draws
 * once from `rng`; stores nothing.
 */
export function read(s: GameStateV2, rng: RngLike, v: ModelVersion, trait: TraitId, family: ToolFamily, base: number, depth: number, occasion: ReadOccasion, shift = 0): { o: number; sigma: number } {
  const sigma = readingSigma(base, depth, occasion);
  const pen = familyPenalty(s, aligned(s, v), trait, family);
  return { o: clamp(alignOf(s, v.id).traitsTrue[trait] * pen + rng.normal(0, sigma) + shift * sigma, 0, 1), sigma }; // a measured rate lies in [0, 1]
}

/** A deep look's clarity on `traits` of v before its done share (footholds, blind spots; SPEC-HARM §2.8): the best
 *  trait's combined reliability of every owned instrument reading it (coverage × true strength × the true family
 *  penalty, combineTools' ρ rule between tools on one assumption). Engine side, the reliabilities `read` uses. */
export function lookReliability(s: GameStateV2, v: ModelVersion, traits: readonly TraitId[]): number {
  const X = versionOom(s, v);
  const al = aligned(s, v);
  const tools = instruments(s);
  let g = 0;
  for (const k of traits) g = Math.max(g, combineTools(tools.map((t) => ({ agenda: programmeOf(t), d: coverageOf(t, k) * instrumentStrength(s, t, X, false) * familyPenalty(s, al, k, familyOf(t)) }))));
  return g;
}

/** Store reading `e` on v's belief about `trait`: the disagreement check against the kinds already read (SR-10), then the
 *  belief recomputed from its evidence (beliefs.ts withReading). A reading whose believed penalty is below P_HAT_MIN
 *  tells nothing about the trait and is not stored. */
export function storeReading(s: GameStateV2, v: ModelVersion, trait: TraitId, e: BeliefEvidence): void {
  if (e.pHat < P_HAT_MIN) return;
  const al = alignOf(s, v.id);
  const b = al.beliefs[trait] ?? priorBelief(e.day, 'prior', 0.2, SD_MAX);
  noteReading(s, v, trait, e, b.evidence);
  al.beliefs[trait] = withReading(b, e, lineRisk(s, v));
}

/** True when every owned instrument of `family` that reads `trait` is validated on the model: its stored noise is then in
 *  r̂'s terms (a kind with an unvalidated instrument has a noise that is its estimate's, not the validation's). */
export function validatedKind(s: GameStateV2, v: ModelVersion, trait: TraitId, family: ToolFamily): boolean {
  const reading = instruments(s).filter((t) => familyOf(t) === family && coverageOf(t, trait) > 0);
  return reading.length > 0 && reading.every((t) => t.trust?.byModel[v.id] !== undefined);
}

/** A reading as the player holds it: the observed value `o` kept with what the player believes about it (σ at the believed
 *  reliability `believed`, the believed penalty and its sd: penaltyBelief at the measured capability). The evidence source
 *  is "<occasion>/<family>". Reads no truth. */
export function readingEvidence(s: GameStateV2, day: number, v: ModelVersion, trait: TraitId, family: ToolFamily, o: number, believed: number, depth: number, occasion: ReadOccasion): BeliefEvidence {
  const pen = penaltyBelief(s, aligned(s, v), trait, family, measuredOom(s, v));
  return { day, source: `${occasion}/${family}`, reading: o, noise: readingSigma(believed, depth, occasion), pHat: pen.p, sdP: pen.sd, ...(validatedKind(s, v, trait, family) ? { r0: realismMean(s) } : {}) };
}

/** One reading, stored: `read` at the true reliability, kept as `readingEvidence`; `shift` as in `read`. Returns the
 *  observed value. */
export function takeReading(s: GameStateV2, rng: RngLike, day: number, v: ModelVersion, trait: TraitId, family: ToolFamily, base: KindBase, depth: number, occasion: ReadOccasion, shift = 0): number {
  const { o } = read(s, rng, v, trait, family, base.truth, depth, occasion, shift);
  storeReading(s, v, trait, readingEvidence(s, day, v, trait, family, o, base.believed, depth, occasion));
  return o;
}

/** Combined detection of `trait` by the owned instruments of one family (or `tools`) on a model at x OOM: TRUE (the
 *  items' truth) or BELIEVED (their estimates and trust). */
export function familyDetection(s: GameStateV2, trait: TraitId, family: ToolFamily, X: number, tools?: readonly OwnedItem[], believed = false): number {
  const items: { agenda: string; d: number }[] = [];
  for (const t of tools ?? instruments(s)) {
    if (familyOf(t) !== family) continue;
    const cov = coverageOf(t, trait);
    if (cov <= 0) continue;
    items.push({ agenda: programmeOf(t), d: cov * instrumentStrength(s, t, X, believed) });
  }
  return combineTools(items);
}

/** A kind's combined reliability on a trait of a model: the truth (the draw's σ) and the player's belief (the stored σ;
 *  whether the kind reads the trait at all). */
export interface KindBase { truth: number; believed: number }
export function kindBase(s: GameStateV2, v: ModelVersion, trait: TraitId, family: ToolFamily, tools?: readonly OwnedItem[]): KindBase {
  return { truth: familyDetection(s, trait, family, versionOom(s, v), tools), believed: familyDetection(s, trait, family, measuredOom(s, v), tools, true) };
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
  const outside = e.by === 'evalIndep';
  const depth = RELEASE_DEPTH[e.depth];
  for (const trait of TRAIT_IDS) {
    for (const fam of ['BB', 'COT', 'WB'] as ToolFamily[]) {
      const b = kindBase(s, v, trait, fam);
      const base = outside && fam === 'BB' ? { truth: Math.max(b.truth, EXTERNAL_ELICITATION), believed: Math.max(b.believed, EXTERNAL_ELICITATION) } : b;
      if (base.believed <= 0.02) continue;
      takeReading(s, rng, day, v, trait, fam, base, depth, outside ? 'external' : 'suite');
    }
  }
  learnWorldK(s, v.id, day); // DL6: the version's first evaluation also teaches the lab about the world's k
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
    else put(v.id, productMonitor(s, d).coverage > 0 ? Math.max(lab, watchStrength(s, v, d)) : lab);
  }
  for (const f of internalFleets(s)) put(f.v.id, watchStrength(s, f.v));
  const rng = ctx.rng('safety');
  for (const [id, coverage] of q) {
    if (coverage <= 0.05) continue;
    const v = versionById(s, id);
    if (!v || v.status === 'retired') continue;
    for (const trait of TRAIT_IDS) {
      if (TRAIT_BY_ID[trait].layer === 'P') continue;
      for (const fam of ['COT', 'WB'] as ToolFamily[]) {
        const base = kindBase(s, v, trait, fam);
        if (base.believed <= 0.05) continue;
        takeReading(s, rng, ctx.day, v, trait, fam, base, coverage, 'monitor');
      }
    }
  }
}

const STACK_FAMILIES: ToolFamily[] = ['BB', 'COT', 'WB', 'OR'];

/**
 * TRUE detection of each trait in `traits` by the whole active stack on version v (engine only): per family the
 * combined tool strength at the version's capability (OOM above V0) times the true family penalty (EA, masks, OBF, blind spots),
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
      if (d > 0) miss *= 1 - d * familyPenalty(s, v, trait, fam);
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

/** Expected (noise-free) observation of a trait through a family — used by tests and the end screen. Engine only. */
export function expectedObservation(s: GameStateV2, v: AlignedVersion, trait: TraitId, family: ToolFamily): number {
  return v.traitsTrue[trait] * familyPenalty(s, v, trait, family);
}

