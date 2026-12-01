// Safety rework DL7 (design/safety/SPEC-DIALS.md §3.4; src/engine/v2/safety/realism.ts): the lab's learned organism realism r̂.
// Guards: (i) the prior is uniform over the stated range (r̂ 0.7, 90% range 0.4-1.0); (ii) readings whose true scatter is that of
// r = 0.5 (the stored noise claims r̂ 0.7) move r̂ below 0.6 within 40 readings, and readings at r = r̂ leave it put;
// (iii) each reading counts once (learning again moves nothing; a group of < 3 waits; readings with no validated kind, verdicts,
// readings of a mean and drifted readings are never counted); (iv) clamped readings (0 or 1) are censored, not Gaussian: a low
// trait read at r = 0.5 still moves r̂ down and read at r = r̂ it does not; (v) believedTransfer, the validation readout and the
// validated trust factors follow r̂; (vi) validatedKind: only a kind whose instruments are all validated on the model counts;
// (vii) no hidden read: perturbing the hidden organism realism leaves r̂ and the readouts unchanged while the planted recall moves
// (viewLeak holds the belief views).
// Cost: one newGame per case, ~100 batches of a 13 x 41 grid (< 5 CPU-s). Tier: quick and full.
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { alignOf } from '../../src/engine/v2/safety/align';
import { priorBelief } from '../../src/engine/v2/safety/beliefs';
import { validatedKind } from '../../src/engine/v2/safety/detection';
import { instruments } from '../../src/engine/v2/safety/instruments';
import { REALISM_GRID, learnRealism, realismMean, realismRange } from '../../src/engine/v2/safety/realism';
import { believedTransfer, organismRealism, plantedRecall, realUseRange } from '../../src/engine/v2/safety/validation';
import type { BeliefEvidence, GameStateV2, ToolFamily, TraitId } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fresh = () => newGame(defaultSetupV2({ seed: 5, world: 'tl-central', alignment: 'sampled' }));

let seed = 777;
const u = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());

/** One reading of a trait at level z whose stored noise `sd` claims r̂0, drawn at true realism r (true sd = sd · r̂0 / r). */
function draw(z: number, sd: number, r0: number, r: number, extra: Partial<BeliefEvidence> = {}): BeliefEvidence {
  const o = Math.min(1, Math.max(0, z + ((sd * r0) / r) * normal()));
  return { day: 0, source: 'suite/BB', reading: Math.round(o * 1000) / 1000, noise: sd, pHat: 1, sdP: 0, r0, ...extra };
}
/** `n` readings through one kind, spread over the first `traits` traits of the starting model (a kind keeps 10 per trait). */
function feed(s: GameStateV2, n: number, z: number, r: number, traits = 8, extra: Partial<BeliefEvidence> = {}): void {
  const al = alignOf(s, s.player.models.versions[0].id);
  for (let i = 0; i < n; i++) {
    const t = TRAIT_IDS[i % traits] as TraitId;
    al.beliefs[t] = al.beliefs[t] ?? priorBelief(0, 'test', 0.3, 0.3);
    al.beliefs[t].evidence.push(draw(z, 0.08, realismMean(s), r, extra));
  }
}
const items = (s: GameStateV2) => Object.values(alignOf(s, s.player.models.versions[0].id).beliefs).flatMap((b) => b?.evidence ?? []);

// (i) the prior.
{
  const s = fresh();
  const rr = realismRange(s);
  check(Math.abs(realismMean(s) - 0.7) < 1e-9 && rr.lo <= 0.451 && rr.hi >= 0.95 - 1e-9 && s.player.safety.realism.w.length === REALISM_GRID.length, `r̂ starts at the stated range's midpoint: ${realismMean(s).toFixed(3)}, 90% range ${rr.lo.toFixed(2)}-${rr.hi.toFixed(2)}`);
}

// (ii) a world of r = 0.5 pulls r̂ down within 40 readings (weekly runs); a world at r = r̂ leaves it put.
for (const r of [0.5, 0.7]) {
  const s = fresh();
  const mean = [realismMean(s)];
  for (let week = 0; week < 8; week++) { feed(s, 5, 0.45, r); learnRealism(s); mean.push(realismMean(s)); }
  const m = realismMean(s);
  const trace = `r̂ ${mean.map((x) => x.toFixed(2)).join(' ')}`;
  if (r === 0.5) check(m < 0.6, 'readings scattering like r = 0.5 move r̂ below 0.6 within 40 readings', trace);
  else check(Math.abs(m - 0.7) < 0.08, 'readings scattering as claimed (r = r̂) leave r̂ put', trace);
}

// (iii) each reading counts once; small groups wait; only whole readings through a validated kind count.
{
  const s = fresh();
  feed(s, 2, 0.45, 0.5, 1);
  learnRealism(s);
  check(realismMean(s) === 0.7 && items(s).every((e) => !e.usedR), 'a group of 2 new readings waits (no update, none marked)');
  feed(s, 3, 0.45, 0.5, 1);
  learnRealism(s);
  const once = clone(s.player.safety.realism);
  check(items(s).every((e) => e.usedR) && realismMean(s) < 0.7, 'with 5 readings the group is learned from and each is marked used');
  learnRealism(s); learnRealism(s);
  check(same(once, s.player.safety.realism), 'a reading counts once: learning again with no new readings moves nothing');
  const s2 = fresh();
  feed(s2, 6, 0.45, 0.4, 1, { r0: undefined });
  feed(s2, 6, 0.45, 0.4, 2, { source: 'look/BB', r0: 0.7 });
  feed(s2, 6, 0.45, 0.4, 3, { of: [2, 0.2, 0.1] });
  feed(s2, 6, 0.45, 0.4, 4, { drift: [0.1, 0.05] });
  const before = clone(s2.player.safety.realism);
  learnRealism(s2);
  check(same(before, s2.player.safety.realism) && items(s2).every((e) => !e.usedR), 'readings with no validated kind, deep-look readings, readings of a mean and drifted readings are never counted');
}

// (iv) clamped readings are censored.
{
  const run = (r: number) => {
    const s = fresh();
    for (let week = 0; week < 8; week++) { feed(s, 5, 0.04, r, 4); learnRealism(s); }
    return { m: realismMean(s), zeros: items(s).filter((e) => e.reading <= 0).length, n: items(s).length };
  };
  const lo = run(0.5), at = run(0.7);
  check(lo.zeros >= lo.n / 4 && lo.m < 0.7 && lo.m < at.m - 0.05, `a trait near 0 (a quarter or more of its readings clamped at 0): r = 0.5 pulls r̂ to ${lo.m.toFixed(2)}, r = r̂ leaves ${at.m.toFixed(2)}`, `zeros ${lo.zeros}/${lo.n}`);
}

// (v) believedTransfer, the readout and the trust follow r̂.
{
  const s = fresh();
  const v = s.player.models.versions[0];
  const inst = instruments(s)[0];
  inst.trust = { byModel: { [v.id]: 0.8 }, evidence: [] };
  for (let week = 0; week < 8; week++) { feed(s, 5, 0.45, 0.5); learnRealism(s); }
  const m = realismMean(s), rr = realismRange(s);
  const ru = realUseRange(s, 14, 20);
  check(Math.abs(believedTransfer(s, 0.8) - 0.8 * m) < 1e-12 && Math.abs(ru.value - 0.7 * m) < 1e-12, `believedTransfer and the readout value are the planted share × r̂ (${m.toFixed(3)})`);
  check(ru.lo < ru.value && ru.hi > ru.value && rr.hi - rr.lo < 0.6, `the readout band is the sample's range × r̂'s own 90% range (${rr.lo.toFixed(2)}-${rr.hi.toFixed(2)}, narrower than the stated 0.4-1.0)`);
  const f = inst.trust.byModel[v.id];
  check(Math.abs(f - (0.8 * m) / 0.7) < 0.002, `the validated trust factor moves with r̂ (0.8 -> ${f.toFixed(3)})`);
}

// (vi) validatedKind.
{
  const s = fresh();
  const v = s.player.models.versions[0];
  const cases = TRAIT_IDS.flatMap((tr) => (['BB', 'COT', 'WB', 'OR'] as ToolFamily[]).map((f) => [tr, f] as const));
  const none = cases.every(([tr, f]) => !validatedKind(s, v, tr, f));
  const all = instruments(s);
  for (const x of all) x.trust = { byModel: { [v.id]: 1 }, evidence: [] };
  const some = cases.filter(([tr, f]) => validatedKind(s, v, tr, f)).length;
  all[0].trust = undefined;
  const fewer = cases.filter(([tr, f]) => validatedKind(s, v, tr, f)).length;
  check(none && some > 0 && fewer < some, `a kind counts for r̂ only when every instrument reading the trait is validated on the model (${some} trait/kind pairs, ${fewer} with one instrument unvalidated)`);
}

// (vii) no hidden read.
{
  const a = fresh(), b = fresh();
  a.hidden.organismRealism = 1.0; b.hidden.organismRealism = 0.4;
  for (let week = 0; week < 4; week++) {
    const save = seed;
    feed(a, 5, 0.45, 0.6); learnRealism(a);
    seed = save;
    feed(b, 5, 0.45, 0.6); learnRealism(b);
  }
  const out = (st: GameStateV2) => JSON.stringify([st.player.safety.realism, realismMean(st), realismRange(st), realUseRange(st, 12, 20), believedTransfer(st, 0.6)]);
  check(plantedRecall(a, 0.5) !== plantedRecall(b, 0.5) && organismRealism(a) !== organismRealism(b), 'the two worlds differ in their hidden realism (the planted recall moves)');
  check(realismMean(a) !== 0.7 && out(a) === out(b), 'perturbing the hidden organism realism leaves r̂ and the validation readout unchanged');
}

finish('realism');
