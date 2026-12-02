// Safety rework DL6 (design/safety/SPEC-DIALS.md §3.3; src/engine/v2/safety/worldK.ts): the lab's learned world difficulty k̂.
// Guards: (i) the prior from the chosen level: ln k̂ = -0.7·s, var 0.245, no models learned from; (ii) with exact readings in a
// world of k = 1.4 (links drawn at w̄ so the prediction's only error is k) the estimate converges to ln 1.4 within 3 models, and
// its variance shrinks; (iii) a run's method-targeted traits are left out of its probe, and a run with no usable trait (every
// trait method-targeted) moves nothing; a probe is consumed by the first release evaluation (a second moves nothing);
// (iv) no hidden read: perturbing the world's links leaves the probe, k̂ and the believed run view / predicted beliefs unchanged
// while the truth step moves; (v) the believed run view uses k̂ (its link strengths are w̄ · k̂^a) and the plan's prediction
// widens with k̂'s sd.
// Cost: one newGame x3 and a few runs (~10 CPU-s). Tier: quick and full.
import { EDGES, LINK_K_EXP } from '../../src/data/v2/edges';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { RHO_REF, linkStrengths, zeroSignals } from '../../src/engine/v2/core/traitGraph';
import { alignOf } from '../../src/engine/v2/safety/align';
import { priorBelief } from '../../src/engine/v2/safety/beliefs';
import { unlockItem } from '../../src/engine/v2/safety/items';
import { applyRunToTraits, believedRunView, predictBeliefs } from '../../src/engine/v2/safety/traits';
import { linkKPrior } from '../../src/engine/v2/world/hidden';
import { K_LN_SUPPORT, kalmanK, learnWorldK, worldKBelief, worldKRange } from '../../src/engine/v2/safety/worldK';
import type { AlignDiffId, GameStateV2, ModelVersion, TraitId, TrainingRun } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const LN14 = Math.log(1.4);

// (i) the prior from the level.
for (const [lvl, s0] of [['easy', 0.8], ['medium', 0], ['sampled', 0], ['hard', -0.8]] as [AlignDiffId, number][]) {
  const p = linkKPrior(lvl);
  check(Math.abs(p.mu + 0.7 * s0) < 1e-12 && Math.abs(p.var - 0.245) < 1e-12 && p.n === 0, `k̂ prior at the ${lvl} level: ln k̂ ${p.mu.toFixed(2)}, var ${p.var.toFixed(3)}`);
}

/** A world of k = 1.4 whose link draws sit at w̄ (prediction and truth differ only through k). */
function world(): GameStateV2 {
  const s = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'sampled' }));
  s.hidden.links = { k: 1.4, w: {} };
  return s;
}

/** One post run on `parent`: a child version, its alignment from applyRunToTraits. */
function grow(s: GameStateV2, parent: ModelVersion, id: string, methods: string[] = []): ModelVersion {
  const nv: ModelVersion = clone(parent);
  nv.id = id; nv.parentVersionId = parent.id;
  nv.design = { ...nv.design, methods: methods as ModelVersion['design']['methods'] };
  const run = { id: `R${id}`, kind: 'post', name: id, startDay: 0, flopNeeded: (s.player.models.bases.find((b) => b.id === parent.baseId)?.flop ?? 1) * RHO_REF, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: parent.baseId, post: nv.design } as unknown as TrainingRun;
  s.player.models.versions.push(nv);
  applyRunToTraits(s, makeCtx(s), run, nv);
  return nv;
}
/** The parent's beliefs exactly its true traits (so the prediction's error is the world's k alone). */
function exactBeliefs(s: GameStateV2, v: ModelVersion): void {
  const al = alignOf(s, v.id);
  for (const t of TRAIT_IDS) al.beliefs[t] = priorBelief(s.time.day, 'test', al.traitsTrue[t], 0.01);
}
/** The release evaluation reads traits exactly (the truth, noise 0.001). */
function exactReadings(s: GameStateV2, v: ModelVersion, only?: (t: TraitId) => boolean): void {
  const al = alignOf(s, v.id);
  for (const t of TRAIT_IDS) {
    if (only && !only(t)) continue;
    al.beliefs[t].evidence.push({ day: s.time.day, source: 'suite/BB', reading: al.traitsTrue[t], noise: 0.001, pHat: 1, sdP: 0 });
  }
}
const probeTraits = (s: GameStateV2, v: ModelVersion) => Object.keys(alignOf(s, v.id).kProbe?.by ?? {}) as TraitId[];

// (ii) convergence.
{
  const s = world();
  let parent = s.player.models.versions[0];
  const mus = [s.player.safety.worldK.mu];
  const vars = [s.player.safety.worldK.var];
  for (let i = 1; i <= 3; i++) {
    exactBeliefs(s, parent);
    const nv = grow(s, parent, `K${i}`);
    exactReadings(s, nv);
    const n = probeTraits(s, nv).length;
    learnWorldK(s, nv.id, s.time.day);
    mus.push(s.player.safety.worldK.mu); vars.push(s.player.safety.worldK.var);
    check(n >= 3 && !alignOf(s, nv.id).kProbe, `k̂ model ${i}: probe built on ${n} traits, consumed by the release evaluation`);
    parent = nv;
  }
  check(Math.abs(mus[3] - LN14) < 0.03 && Math.abs(mus[3] - LN14) < Math.abs(mus[0] - LN14), `k̂ with exact readings in k = 1.4 converges to ln 1.4 = ${LN14.toFixed(3)} within 3 models (the stored belief; what the lab reads is that cut to the range)`, `ln k̂ ${mus.map((m) => m.toFixed(3)).join(' -> ')}`);
  check(vars[3] < vars[2] + 1e-12 && vars[2] < vars[1] + 1e-12 && vars[1] < vars[0] && vars[3] < 0.03&& s.player.safety.worldK.n === 3, `its variance shrinks with each model (${vars.map((v) => v.toFixed(4)).join(' -> ')}) and it counts 3 models`);
  const before = clone(s.player.safety.worldK);
  learnWorldK(s, parent.id, s.time.day);
  check(same(before, s.player.safety.worldK), 'k̂: a version is learned from once (its probe is consumed)');
}

// (iii) method-targeted traits.
{
  const s = world();
  const methods = ['T-INOC', 'T-PERSONA', 'T-CAST', 'T-W2S', 'T-CONFESS', 'T-ANTISCHEME'];
  for (const m of methods) unlockItem(s, m);
  const v0 = s.player.models.versions[0];
  exactBeliefs(s, v0);
  const plain = grow(s, v0, 'M0');
  exactBeliefs(s, v0);
  const withM = grow(s, v0, 'M1', methods);
  const a = probeTraits(s, plain), b = probeTraits(s, withM);
  const edges = ['E04', 'E05', 'E01', 'E08', 'E27', 'E29', 'E13', 'E14', 'E09', 'E17', 'E19', 'E28'];
  const targeted = new Set(EDGES.filter((e) => edges.includes(e.id)).map((e) => e.to));
  check(a.length > b.length && b.every((t) => !targeted.has(t)) && a.some((t) => targeted.has(t)), `a run with methods leaves the traits they act on out of its probe (${a.length} -> ${b.length} traits)`, `left out: ${a.filter((t) => !b.includes(t)).join(' ')}`);
  const wk = clone(s.player.safety.worldK);
  exactReadings(s, withM, (t) => !b.includes(t));
  learnWorldK(s, withM.id, s.time.day);
  check(same(wk, s.player.safety.worldK), 'a run whose read traits are all method-targeted moves nothing');
  const all = Object.fromEntries(TRAIT_IDS.map((t) => [t, [{ o: 0.9, p: 1, sd: 0.01, sdP: 0 }]]));
  check(same(kalmanK(wk, wk.mu, {}, all), wk), 'a probe with no trait moves nothing, whatever was read');
}

// (iv) no hidden read, (v) the view uses k̂ and its sd.
{
  const s = world();
  const v0 = s.player.models.versions[0];
  exactBeliefs(s, v0);
  const p = clone(s);
  p.hidden.links = { k: 0.7, w: Object.fromEntries(EDGES.map((e) => [e.id, 3 * e.wBar])) };
  const run = (st: GameStateV2) => { const al = alignOf(st, grow(st, st.player.models.versions[0], 'L1').id); return { probe: al.kProbe, beliefs: al.beliefs, truth: al.traitsTrue }; };
  const a = run(s), b = run(p);
  check(same(a.probe, b.probe) && same(a.beliefs, b.beliefs) && same(s.player.safety.worldK, p.player.safety.worldK) && same(believedRunView(s, undefined), believedRunView(p, undefined)) && !same(a.truth, b.truth),
    "perturbing the world's links leaves k̂, the probe, the predicted beliefs and the believed run view unchanged (the truth step moves)");
  s.player.safety.worldK = { mu: -0.3, var: 0.1, n: 1 };
  const w = believedRunView(s, undefined).w, ref = linkStrengths({ k: Math.exp(worldKBelief(s).mu), w: {} });
  check(EDGES.every((e) => Math.abs(w[e.id] - ref[e.id]) < 1e-12) && EDGES.some((e) => LINK_K_EXP[e.id] > 0 && Math.abs(w[e.id] - e.wBar) > 1e-3), 'the believed run view is w̄ · k̂^a on every link');
  const spread = (var0: number) => {
    s.player.safety.worldK = { mu: 0, var: var0, n: 0 };
    const sg = Object.fromEntries(Object.keys(zeroSignals()).map((k) => [k, 0.6])) as ReturnType<typeof zeroSignals>;
    return predictBeliefs(s, alignOf(s, v0.id).beliefs, sg, 0.6, v0.design, 'L-test');
  };
  const narrow = spread(1e-9), wide = spread(0.245);
  const widened = TRAIT_IDS.filter((t) => wide[t].prior.sd > narrow[t].prior.sd + 1e-9).length;
  check(widened >= 3 && TRAIT_IDS.every((t) => wide[t].prior.sd >= narrow[t].prior.sd - 1e-12), `the plan's prediction widens with what k̂ does not know (${widened} traits wider at var 0.245 than at 0)`);
}

// (vi) clamped readings are censored, not Gaussian; the belief stays inside the possible range of k.
{
  // A trait near 0 whose prediction is right (ln k = mu0): readings o = clamp01(x + ε), σ 0.25, from a fixed seed. Read as Gaussian
  // they average above x and would push k̂ up; as censored values they leave it near the truth.
  let seed = 12345;
  const u = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  const x = 0.05, sd = 0.25, d = 0.3;
  const reads = Array.from({ length: 200 }, () => ({ o: Math.min(1, Math.max(0, x + sd * normal())), p: 1, sd, sdP: 0 }));
  const naive = reads.reduce((a, r) => a + r.o, 0) / reads.length - x;
  const by = { AF: { p: x, d, s: 0.02 } };
  const wk = { mu: 0, var: 0.245, n: 0 };
  const got = kalmanK(wk, 0, by, { AF: reads });
  check(naive > 0.05 && Math.abs(got.mu) < 0.15, `clamped readings of a near-zero trait (mean ${(naive + x).toFixed(3)} against x = ${x}) leave k̂ at the truth: ln k̂ ${got.mu.toFixed(3)} against 0`);
  // Whatever the readings say, what the lab believes (and shows) lies inside the possible range of k.
  const hi = K_LN_SUPPORT[1], lo = K_LN_SUPPORT[0];
  const sw = world();
  const read = (o: number, n: number) => ({ AF: Array.from({ length: n }, () => ({ o, p: 1, sd: 0.02, sdP: 0 })) });
  sw.player.safety.worldK = kalmanK({ mu: hi - 0.05, var: 0.245, n: 0 }, 0, by, read(0.9, 6));
  const up = worldKBelief(sw), upR = worldKRange(sw);
  sw.player.safety.worldK = kalmanK({ mu: lo + 0.05, var: 0.245, n: 0 }, 0, by, read(0, 6));
  const dn = worldKBelief(sw), dnR = worldKRange(sw);
  check(up.mu <= hi && up.mu > lo && dn.mu >= lo && dn.mu < hi && up.var > 0 && dn.var > 0 && upR.hi <= Math.exp(hi) + 1e-9 && dnR.lo >= Math.exp(lo) - 1e-9,
    `k̂ stays inside the possible range of k (ln ${lo.toFixed(2)} .. ${hi.toFixed(2)}) whatever it reads: readings far above the prediction give ln k̂ ${up.mu.toFixed(3)}, far below ${dn.mu.toFixed(3)}`);
  sw.player.safety.worldK = { mu: 2, var: 0.1, n: 0 };
  const out = worldKBelief(sw);
  check(out.mu <= hi && out.mu > lo && out.var > 0, `a belief wholly outside the range is cut to it (ln k̂ 2 -> ${out.mu.toFixed(3)})`);
}

finish('worldK');
