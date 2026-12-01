// Hidden world sampling at newGame (V2-SPEC §2.3). Owner: WS1. All draws from stream 'world', in spec order.
// Wraps src/data/world.ts makeWorld UNCHANGED (audited R11 presets) and adds the v2 world draws and presets.
import { AGENDAS, METHOD_SCALE, METHOD_TESTED_OOM, ORGANISM_REALISM } from '../../../data/v2/agendas';
import { PROD_DEFAULT, PROD_PRESETS } from '../../../data/v2/calibration';
import { drawAt, drawCount, timelineOf } from '../../../data/v2/timelineWorlds';
import { H50_PER_OOM, V3_CAL } from '../../../data/v2/workTypes';
import { EDGE_FACTOR_RANGE, EDGE_SIGMA_SCALE, EDGES, GRADE_SIGMA, type EdgeDef } from '../../../data/v2/edges';
import { PARADIGMS } from '../../../data/v2/paradigms';
import { CHINA_POSTURE_BASE } from '../../../data/v2/postures';
import { makeWorld } from '../../../data/world';
import { CONTROL, THETA_PRIOR } from '../../../data/v2/danger';
import { hash32 } from '../core/rng';
import { Rng, clamp } from '../../rng';
import { cesFromAsymptotes } from '../production/ces';
import { anchorOffset } from '../models/capability';
import type {
  AgendaId, AlignDiffId, HiddenWorld, LabId, ProdParams, SafetyPosture, SetupV2, TimelineWorld, WorldKBelief, WorldLinks,
} from '../types';

/** Balance knob #1 (§7.4): global scale on the world's link factor k [D]. M4: 1.4 (step 1) hurt the mixed bot more than
 *  the race bot; 1.2 (step 2) pushed RefBot past S4 (P_mis 0.89), so it stays 1. */
export const DIFFICULTY_SCALE = 1;
/** M4 [D]: k is kept within [0.6, 1.65] (|ln k| ≲ 1.4 sd at the middle level) so a hard world raises trait growth by
 *  at most 65%: the world sets how hard alignment is, the player's training and safety choices decide the outcome. */
export const DIFFICULTY_RANGE: [number, number] = [0.6, 1.65];
/** DL3 (SPEC-DIALS §3.2): the scale of ln k. ln k ~ N(−2·K_LOG_SCALE·s, K_LOG_SCALE·√2) is exactly the old
 *  ln D_w = 0.35·(λ6 − λ4) with λ4 = z4 + s, λ6 = z6 − s (z standard normal), so every level keeps its distribution. */
export const K_LOG_SCALE = 0.35;
/** The alignment level's shift s (SD of the old latents λ4 and −λ6): easy +0.8, hard −0.8, medium and unknown 0. */
export const ALIGNMENT_SHIFT = 0.8;

/** The level's shift s (+ALIGNMENT_SHIFT easy, −ALIGNMENT_SHIFT hard, 0 medium or unknown). */
export const alignmentShiftOf = (alignment: AlignDiffId) => (alignment === 'easy' ? ALIGNMENT_SHIFT : alignment === 'hard' ? -ALIGNMENT_SHIFT : 0);

/** The world's link factor k (one normal draw): k = DIFFICULTY_SCALE · clamp(exp(N(−2·K_LOG_SCALE·s, K_LOG_SCALE·√2)), DIFFICULTY_RANGE). */
export function drawLinkK(rng: Pick<Rng, 'normal'>, alignment: AlignDiffId): number {
  const lnK = rng.normal(-2 * K_LOG_SCALE * alignmentShiftOf(alignment), K_LOG_SCALE * Math.SQRT2);
  return DIFFICULTY_SCALE * clamp(Math.exp(lnK), DIFFICULTY_RANGE[0], DIFFICULTY_RANGE[1]);
}

/** DL6: the lab's prior on ln k, the distribution drawLinkK draws from at the player's level (the level is known, k is not). */
export function linkKPrior(alignment: AlignDiffId): WorldKBelief {
  return { mu: Math.log(DIFFICULTY_SCALE) - 2 * K_LOG_SCALE * alignmentShiftOf(alignment), var: 2 * K_LOG_SCALE * K_LOG_SCALE, n: 0 };
}

/** Realised link draw w_e (§2.3 step 6, M4 bounds). */
function drawEdge(rng: Rng, e: EdgeDef): number {
  return e.wBar * clamp(Math.exp(rng.normal(0, GRADE_SIGMA[e.grade] * EDGE_SIGMA_SCALE)), EDGE_FACTOR_RANGE[0], EDGE_FACTOR_RANGE[1]);
}

/** R3.1: a per-game draw world's AIFM run: the index in the timeline's SAR group is a hash of the game's seed (no named stream moves, so a
 *  seed always gives the same run and every other draw of the game is what it would be without it); undefined for every other world and for a
 *  world built without a seed. */
export function aifmDrawOf(setup: Pick<SetupV2, 'world'> & Partial<Pick<SetupV2, 'seed'>>) {
  const tl = timelineOf(setup.world);
  if (!tl || setup.seed === undefined) return undefined;
  return drawAt(tl, hash32(setup.seed, `world:aifmRun:${setup.world}`) % drawCount(tl));
}

/** Production parameters for the world (§2.3 step 2). */
export function prodParamsFor(setup: Pick<SetupV2, 'world'> & Partial<Pick<SetupV2, 'seed'>>): ProdParams {
  const draw = aifmDrawOf(setup);
  const base = { ...PROD_DEFAULT, ...(PROD_PRESETS[setup.world] ?? {}), ...(draw?.prod ?? {}) };
  const ces = cesFromAsymptotes(base.La, base.Ca, base.slow10);
  return { ...base, ...ces };
}

export function noisyPosture(rng: Rng, p: SafetyPosture, noise: number): SafetyPosture {
  const out = { ...p };
  if (noise > 0) for (const k of Object.keys(out) as (keyof SafetyPosture)[]) out[k] = clamp(out[k] + rng.range(-noise, noise), 0, 1);
  return out;
}

/** Steps 1–2 of sampleHidden: the timeline world with its production parameters and the per-preset work-type
 *  calibration (no hidden draws beyond the v1 world's). */
export function timelineFor(setup: Pick<SetupV2, 'world'> & Partial<Pick<SetupV2, 'seed'>>): TimelineWorld {
  // 1. Timeline world (unchanged audited presets; no draw).
  const w1 = makeWorld();
  // 2. Production parameters.
  // Model v3 V3: the per-preset work-type calibration (G_SC, Δ_bm, r); no draw.
  const prod = prodParamsFor(setup);
  const draw = aifmDrawOf(setup);
  const v3 = { ...V3_CAL[setup.world], ...(draw?.v3 ?? {}) };
  // R2.3: the horizon law and research pace are stored only when a world sets them (a default world's state, and so its hash, is
  // what it was before the settings existed; the readers fall back to the defaults).
  if (v3.h50PerOOM === H50_PER_OOM) delete (v3 as Partial<typeof v3>).h50PerOOM;
  if (v3.h50Accel === 0) delete (v3 as Partial<typeof v3>).h50Accel;
  if (v3.pace === 1) delete (v3 as Partial<typeof v3>).pace;
  if (v3.stockAgeYears === 0) delete (v3 as Partial<typeof v3>).stockAgeYears;
  const w: TimelineWorld = { ...w1, prod, v3, ...(draw ? { aifmRun: { index: draw.index, id: draw.id } } : {}) };
  // The translation's anchor (designer 2026-11-28): the AIFM's 2025.445 level is the leading start's current recipe, not V0, so the
  // drawn SC threshold (G(V0) + the run's progress to AC, timelineDraws.ts) moves up by the same offset as G_ref (npc/reference.ts);
  // SAR, SIAR and ASI are Δ_bm steps past it and move with it.
  v3.gSC += anchorOffset(w);
  return w;
}

/** Hidden paradigm draws of deleted paradigms, keyed by the paradigm drawn right after them: the deleted ones' priors in
 *  draw order (RD-C07 P26 0.8; RD-E01a P13 0.75, P19 0.6; RD-E01b P20 0.8). TRAILING_DRAWS come after the last one: P26
 *  0.8 and RD-R04 P27 0.7 (P27 is now a safety project of line AG17). */
const SKIPPED_DRAWS: Record<string, number[]> = { P14: [0.75], P21: [0.6, 0.8] };
const TRAILING_DRAWS = [0.8, 0.7];

/**
 * Sample the hidden world. `rng` must be the 'world' stream Rng; the caller stores rng.state back into s.rng.world.
 * Order (binding, §2.3; DL3): timeline, production, safety (link factor k, loss threshold), agendas, paradigms, edges,
 * postures, late edges.
 */
export function sampleHidden(rng: Rng, setup: SetupV2): HiddenWorld {
  // 1–2. Timeline world and production parameters (no draw).
  const timeline = timelineFor(setup);

  // 3. Safety: the world's link factor k (the alignment level moves only how training generalises, CHOICES D5) and the
  // loss threshold's centre (0.40, or U(0.30, 0.50) when the level is unknown).
  const k = drawLinkK(rng, setup.alignment);
  const doomThreshold = setup.alignment === 'sampled' ? rng.range(THETA_PRIOR.lo, THETA_PRIOR.hi) : THETA_PRIOR.centre;

  // 4. Agenda efficacy.
  const agendaEfficacy = {} as Record<AgendaId, number>;
  for (const a of AGENDAS) agendaEfficacy[a.id] = rng.beta(a.prior[0], a.prior[1]);

  // 5. Paradigm success.
  const paradigmSuccess: Record<string, boolean> = {};
  for (const p of PARADIGMS) {
    // Removed paradigms' draws (one rng.next each) are consumed and discarded where they were, so every later draw keeps
    // its value: RD-C07 P26 (Superhuman persuasion, before P27), RD-E01a P13 (before P14), P19 and RD-E01b P20 (before P21).
    for (const prior of SKIPPED_DRAWS[p.id] ?? []) rng.chance(prior);
    paradigmSuccess[p.id] = p.prior >= 1 ? true : rng.chance(p.prior);
  }
  for (const prior of TRAILING_DRAWS) rng.chance(prior);

  // 6. Link draws.
  const links: WorldLinks = { k, w: {} };
  for (const e of EDGES) if (!e.late) links.w[e.id] = drawEdge(rng, e);

  // 9. Postures (R17 §1.6.4, ±0.15 noise in Realistic). The actor presets (gov, public, China) were deleted in W1d.
  // The NPC cast is built from setup.cast (core/init.ts), which writes the labs' postures (npc/lab.ts postureOfKind): nothing is drawn for them.
  const noise = 0.15;
  const rivalPostures: Record<LabId, SafetyPosture> = {};
  const chinaPosture = noisyPosture(rng, CHINA_POSTURE_BASE, noise / 3);
  // 11. Edges added in M4 (drawn last so the earlier draws are unchanged).
  for (const e of EDGES) if (e.late) links.w[e.id] = drawEdge(rng, e);

  return {
    timeline, agendaEfficacy, paradigmSuccess, links,
    doomThreshold, toleranceNoise: toleranceNoiseOf(setup.seed), organismRealism: organismRealismOf(setup.seed), methodScale: methodScaleOf(setup.seed),
    rivalPostures, chinaPosture,
  };
}

/** Model v3 E9: the world's tolerance noise ε_w ~ Logistic(0, 0.06) from a hash of the seed (no named stream moves):
 *  loss of control when exposure > doomThreshold + ε_w (safety/control.ts). */
export function toleranceNoiseOf(seed: number): number {
  const u = (hash32(seed, 'control:tolerance') + 0.5) / 4294967296;
  return CONTROL.toleranceSd * Math.log(u / (1 - u));
}

/** CP3i: the world's hidden method strength at scale q ~ U[METHOD_SCALE.lo, hi], one per method in METHOD_TESTED_OOM,
 *  each a hash of the seed and the method id (no named stream moves). */
export function methodScaleOf(seed: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of Object.keys(METHOD_TESTED_OOM)) {
    const u = (hash32(seed, `safety:methodScale:${id}`) + 0.5) / 4294967296;
    out[id] = METHOD_SCALE.lo + (METHOD_SCALE.hi - METHOD_SCALE.lo) * u;
  }
  return out;
}

/** SR-24b: the world's organism realism r ~ U[ORGANISM_REALISM.lo, hi] from a hash of the seed (no named stream moves). */
export function organismRealismOf(seed: number): number {
  const u = (hash32(seed, 'safety:organismRealism') + 0.5) / 4294967296;
  return ORGANISM_REALISM.lo + (ORGANISM_REALISM.hi - ORGANISM_REALISM.lo) * u;
}
