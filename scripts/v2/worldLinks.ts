// Safety rework DL3 (design/safety/SPEC-DIALS.md §3.2): the world's links object { k, w } and the fold of the six latents
// and the difficulty multiplier D_w into the one link factor k.
// Guards: (i) stepTraits on the world's link strengths (w_e · k^a_e) gives exactly what the pre-DL3 stepTraits gave with
// the raw draws and D_w = k (D multiplied only the summed link growth into the 11 difficulty traits: not the RH saturation,
// not the E06 teacher step), to 1e-12 on every trait, for the player's run environment and the NPC reference lab's, with
// E19 switched off (E19 alone changes: w·e^{0.5·λ6}·D → w·k^1.7); E19's strength is w·k^1.7. (ii) Paper check, no
// sampling: the draw of ln k has the old ln D_w's mean −0.7·s and sd 0.35·√2 at every alignment level (old: ln D_w =
// 0.35·(λ6 − λ4), λ4 = z4 + s, λ6 = z6 − s, z standard normal), and the same clamp [0.6, 1.65]. (iii) The loss threshold's
// centre is drawn in sampleHidden: 0.40 at a known level, inside U(0.30, 0.50) when the level is unknown.
// Cost: one newGame and a few pure calls (about 5 CPU-seconds, mostly the start). Tier: quick and full.
import { EDGE_BY_ID, EDGES, E19_K_EXP } from '../../src/data/v2/edges';
import { THETA_PRIOR } from '../../src/data/v2/danger';
import { REFERENCE_POST } from '../../src/data/v2/runDesign';
import { TRAIT_BY_ID, TRAIT_ORDER } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import {
  AF_GATED, EDGES_TO, PRETRAIN_OFF, driver, hackSaturation, linkStrength, referenceEnv, removalShare, stepTraits, zeroSignals,
  type TraitEnv,
} from '../../src/engine/v2/core/traitGraph';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { aligned } from '../../src/engine/v2/safety/align';
import { playerEnv } from '../../src/engine/v2/safety/traits';
import { DIFFICULTY_RANGE, DIFFICULTY_SCALE } from '../../src/data/v2/edges';
import { drawLinkK, sampleHidden } from '../../src/engine/v2/world/hidden';
import { Rng } from '../../src/engine/rng';
import type { AlignDiffId, TraitVector } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** The pre-DL3 stepTraits (saf 1048baf3), frozen as the oracle: raw link draws `w` and the difficulty multiplier `D` on
 *  the summed link growth into the difficulty traits. */
function stepTraitsWithD(x0: TraitVector, env: TraitEnv, w: Record<string, number>, D: number): TraitVector {
  const x = { ...x0 };
  const { omega } = env;
  const omegaS = env.omegaSafety ?? omega;
  if (env.teacher) {
    const w6 = (w.E06 ?? EDGE_BY_ID.E06.wBar) * (env.mods.E06 ?? 1);
    for (const t of TRAIT_ORDER) x[t] = clamp01(x[t] + omega * w6 * Math.max(0, env.teacher[t] - x[t]));
  }
  for (const j of TRAIT_ORDER) {
    let g = 0;
    for (const e of EDGES_TO[j] ?? []) {
      if (e.id === 'E06') continue;
      if (env.pretrain && PRETRAIN_OFF.has(e.id)) continue;
      if (e.id === 'E02' && env.hackTarget !== undefined) continue;
      g += (w[e.id] ?? e.wBar) * driver(e.id, x, env.signals, env) * (env.mods[e.id] ?? 1) * (AF_GATED.has(e.id) ? env.afGate ?? 1 : 1);
    }
    const Dj = TRAIT_BY_ID[j].difficulty ? D : 1;
    const sat = j === 'RH' && env.hackTarget !== undefined ? Math.max(0, env.hackTarget - x.RH) * hackSaturation(omega) : 0;
    const grow = (omega * Dj * (1 - x[j]) * g + sat) * (env.growthBy?.[j] ?? 1);
    x[j] = clamp01(x[j] + grow - x[j] * removalShare(env, x0, j));
  }
  if (env.eaMult !== 1) x.EA = clamp01(x.EA * env.eaMult);
  const k = omegaS / 0.6;
  const b = env.bracket;
  x.HONEST = clamp01(x0.HONEST + k * (0.05 * +b.constitution + 0.1 * +b.heavy - 0.05 * +b.persuasion) - 0.3 * (x.CONCEAL - x0.CONCEAL));
  x.CORRIG = clamp01(x0.CORRIG - 0.3 * (x.POWER - x0.POWER) - 0.3 * (x.AF - x0.AF) + k * 0.15 * +b.cast);
  return x;
}

const maxDiff = (a: TraitVector, b: TraitVector) => Math.max(...TRAIT_ORDER.map((t) => Math.abs(a[t] - b[t])));

// (i) The fold is exact on a built state, every link but E19.
{
  const s = newGame(defaultSetupV2({ seed: 7, world: 'tl-central', alignment: 'hard', tutorial: false }));
  s.hidden.links.k = 1.37; // a k well away from 1 (inside the clamp)
  const v = internalVersion(s)!;
  const x: TraitVector = { ...aligned(s, v).traitsTrue, RH: 0.2, PROXY: 0.35, PERSONA: 0.25, SA: 0.5, AF: 0.3, EA: 0.3, TGAME: 0.2 };
  const sg = zeroSignals();
  for (const id of Object.keys(sg) as (keyof typeof sg)[]) sg[id] = 0.3;
  const teacher: TraitVector = { ...x, PERSONA: 0.6, SYC: 0.5, POWER: 0.4 };
  const withHooks = (env: TraitEnv): TraitEnv => ({ ...env, mods: { ...env.mods, E19: 0 }, hackTarget: 0.4, teacher, lh: 0.3, growthBy: { AF: 0.8 } });
  const cases: [string, TraitEnv][] = [
    ['player run (post-training)', withHooks(playerEnv(s, x, sg, 0.6, REFERENCE_POST, 'L-test', aligned(s, v)))],
    ['NPC reference lab', withHooks(referenceEnv(s.hidden, x, sg, 0.6, REFERENCE_POST, v.G))],
  ];
  for (const [name, env] of cases) {
    const d = maxDiff(stepTraits(x, env), stepTraitsWithD(x, env, s.hidden.links.w, s.hidden.links.k));
    const moved = maxDiff(stepTraits(x, env), stepTraitsWithD(x, env, s.hidden.links.w, 1)); // k matters on this state
    check(d <= 1e-12 && moved > 1e-3, `(i) ${name}: stepTraits on the link strengths equals the pre-DL3 stepTraits with D_w = k (E19 off; RH saturation, E06 teacher, growthBy on)`, `max |Δ| ${d.toExponential(2)} (vs k = 1: ${moved.toFixed(4)})`);
  }
  const want = s.hidden.links.w.E19 * Math.pow(s.hidden.links.k, E19_K_EXP);
  check(Math.abs(linkStrength(s.hidden.links, 'E19') - want) <= 1e-15 && E19_K_EXP === 1.7, '(i) E19\'s strength is w · k^1.7 (λ6\'s extra folded)', `${linkStrength(s.hidden.links, 'E19')}`);
  const raw = EDGES.filter((e) => !TRAIT_BY_ID[e.to].difficulty || e.id === 'E06').every((e) => linkStrength(s.hidden.links, e.id) === s.hidden.links.w[e.id]);
  check(raw, '(i) links into SYC, SA, OBF, EA and the E06 teacher step do not carry k');
}

// (ii) Paper check: ln k's mean and sd per level equal the old ln D_w's, with the same clamp (no sampling).
{
  const OLD = { scale: 0.35, shift: 0.8, range: [0.6, 1.65] as const }; // the pre-DL3 literals (hidden.ts at saf 1048baf3)
  const levels: [AlignDiffId, number][] = [['easy', OLD.shift], ['medium', 0], ['hard', -OLD.shift], ['sampled', 0]];
  for (const [level, sh] of levels) {
    // Old: ln D = scale·(λ6 − λ4), λ4 = z4 + s, λ6 = z6 − s: mean scale·(−s − s), variance scale²·(1 + 1).
    const oldMean = OLD.scale * (-sh - sh);
    const oldSd = OLD.scale * Math.sqrt(1 + 1);
    let got: { mean: number; sd: number } | undefined;
    drawLinkK({ normal: (mean = 0, sd = 1) => { got = { mean, sd }; return mean; } }, level);
    check(!!got && Math.abs(got.mean - oldMean) < 1e-12 && Math.abs(got.sd - oldSd) < 1e-12 && Math.abs(got.sd - 0.495) < 5e-4,
      `(ii) ${level}: ln k ~ N(${oldMean.toFixed(2)}, ${oldSd.toFixed(3)}) as the old ln D_w`, `drawn N(${got?.mean}, ${got?.sd})`);
  }
  const clampOk = [-3, Math.log(0.6), 0, Math.log(1.2), Math.log(1.65), 3].every((ln) =>
    drawLinkK({ normal: () => ln }, 'medium') === DIFFICULTY_SCALE * Math.min(OLD.range[1], Math.max(OLD.range[0], Math.exp(ln))));
  check(clampOk && DIFFICULTY_RANGE[0] === OLD.range[0] && DIFFICULTY_RANGE[1] === OLD.range[1] && DIFFICULTY_SCALE === 1, '(ii) the same clamp: k = clamp(e^{ln k}, 0.6, 1.65) × 1');
}

// (iii) The loss threshold's centre comes from sampleHidden.
{
  const known = sampleHidden(new Rng(5), { ...defaultSetupV2({ seed: 5, world: 'tl-central', alignment: 'medium' }) });
  const unknown = sampleHidden(new Rng(5), { ...defaultSetupV2({ seed: 5, world: 'tl-central', alignment: 'sampled' }) });
  check(known.doomThreshold === THETA_PRIOR.centre && unknown.doomThreshold >= THETA_PRIOR.lo && unknown.doomThreshold <= THETA_PRIOR.hi && unknown.doomThreshold !== THETA_PRIOR.centre,
    '(iii) the loss threshold: 0.40 at a known level, drawn from U(0.30, 0.50) when the level is unknown', `${known.doomThreshold} / ${unknown.doomThreshold}`);
}

finish('worldLinks');
