// N3 test: M_world(G) (src/engine/v2/npc/misalignment.ts) against the proposal's probe values (design/npc/MISALIGNMENT.md §7).
//   npx tsx scripts/v2/npcMisalignment.ts [--seeds 12]
// Worlds: tl-central, alignment preset easy / medium / hard (the presets' own ±0.8 shifts of the link factor's draw) and
// "central-hard" = medium with ln k shifted by 2·K_LOG_SCALE·0.4 (the probe's 0.4-SD latent shift, folded into k by DL3;
// E19 follows through k^1.7), clamped as the draw is.
// Checks: (1) median reference M at ASI is a probability and rises easy < medium < central-hard < hard (the probe values 0.31 / 0.42 / 0.49 / 0.59 are the proposal's tuning: calibration, not asserted); (2) M_world non-decreasing in G within
// a tolerance (the lineage's own sawtooth, sd σ_cyc); (3) curve build < 50 ms; (4) the state-free reference reproduces
// the probe's player-day-0 path; (5) no RNG and no s.player read (the curve is the same with the player state wrecked);
// (6) DL1: a player lineage carrying every kept unknown failure mode steps its traits and Mis exactly as the reference lab
// does for the same recipe (no growth or removal from modes), and `misalignment` takes the traits only.
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { LEVEL_KNOTS } from '../../src/data/v2/calibration';
import { REFERENCE_POST } from '../../src/data/v2/runDesign';
import { H50_V0_MIN } from '../../src/data/v2/workTypes';
import { gOfLevel, gV0, h50Growth, levelOfG } from '../../src/engine/v2/core/capScale';
import { mWorld, mWorldGrid, referenceLineage } from '../../src/engine/v2/npc/misalignment';
import { tierOfLevel } from '../../src/engine/v2/core/capScale';
import { playerEnv, postHack, postSignals } from '../../src/engine/v2/safety/traits';
import { basePrior, misalignment, stepTraits, zeroSignals, S5_AI, K_S5G, G_S5_0, RHO_REF, S8_REFERENCE_FTE } from '../../src/engine/v2/core/traitGraph';
import type { GameStateV2, TraitVector } from '../../src/engine/v2/types';
import { alignOf } from '../../src/engine/v2/safety/align';
import { DIFFICULTY_RANGE } from '../../src/data/v2/edges';
import { K_LOG_SCALE } from '../../src/engine/v2/world/hidden';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const N = Number(arg('seeds', '12'));
const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
const med = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
let fails = 0;
const check = (ok: boolean, msg: string) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); };

function shiftWorld(s: GameStateV2, extra: number) {
  const h = s.hidden;
  h.links.k = Math.min(DIFFICULTY_RANGE[1], Math.max(DIFFICULTY_RANGE[0], h.links.k * Math.exp(2 * K_LOG_SCALE * extra)));
}

/** The probe's lineage (mworld.ts): the player's day-0 state as the environment. */
function probeLineage(s: GameStateV2, G: number): number[] {
  // The reference lab heals at the published Safety training strength (SPEC-DIALS R-4): the probe's item at truth = estimate.
  const spec = s.player.safety.items['T-SPEC'];
  spec.truth = spec.est;
  // The player's day-0 research agents' FTE is 1.2% under the leader start's (the default Standard staff level taxes them
  // with monitoring), which the state-free reference does not carry: set the reference's labour so the identity tests the rest.
  s.player.prodCache!.labor.agentFte = S8_REFERENCE_FTE;
  const w = s.hidden.timeline;
  const oom = G - gV0(w);
  const tier = tierOfLevel(levelOfG(w, G));
  let x: TraitVector = basePrior(tier);
  const sgB = zeroSignals();
  sgB.S5 = Math.min(1, S5_AI + K_S5G * Math.max(0, G - G_S5_0));
  const envB = playerEnv(s, x, sgB, 1, undefined, 'ref', undefined, G);
  envB.pretrain = true; envB.tierF = tier / 3; envB.memory = tier >= 1;
  x = stepTraits(x, envB);
  const q = { policy: { oom, h50Min: H50_V0_MIN * h50Growth(w, oom) }, rho: RHO_REF };
  const sg = postSignals(s, REFERENCE_POST, undefined, q);
  const hk = postHack(s, REFERENCE_POST, undefined, q);
  const out: number[] = [];
  for (let i = 0; i < 7; i++) {
    const env = playerEnv(s, x, sg, 0.6, REFERENCE_POST, 'ref', undefined, G);
    env.tierF = tier / 3; env.memory = tier >= 1; env.lh = hk.lambda; env.hackTarget = hk.h;
    x = stepTraits(x, env);
    out.push(misalignment(x));
  }
  return out;
}

// The player day-0 start tools the probe carried (T-PROP E01, T-NOISE E18, T-TMON E22, and E14 ×0.5: the AI staff's default
// Standard level watches at ≥ half the default monitor strength with T-TMON owned, playerMods); the spec reference carries none.
const START_TOOL_MODS = { E01: 0.7, E14: 0.5, E18: 0.6, E22: 0.5 };
const cases: [string, 'easy' | 'medium' | 'hard', number, number][] = [
  ['easy', 'easy', 0, 0.31], ['medium', 'medium', 0, 0.42], ['central-hard (-0.4)', 'medium', 0.4, 0.492], ['hard', 'hard', 0, 0.59],
];
// warm-up: the first curve build pays JIT, a throwaway world keeps it out of the timings
mWorld(newGame(defaultSetupV2({ seed: 1, alignment: 'medium', world: 'tl-central' })), 0);
let maxDrop = 0, maxProbeDiff = 0;
const builds: number[] = [];
const withTools: Record<string, number[]> = {};
const medAsi: number[] = [];
for (const [name, al, extra, want] of cases) {
  const at: Record<string, number[]> = { V0: [], SC: [], SAR: [], ASI: [] };
  for (let i = 0; i < N; i++) {
    const s = newGame(defaultSetupV2({ seed: 1000 + i, alignment: al, world: 'tl-central' }));
    if (extra) shiftWorld(s, extra);
    const w = s.hidden.timeline;
    const t0 = performance.now();
    mWorld(s, gV0(w)); // builds the curve
    const ms = performance.now() - t0;
    builds.push(ms);
    const G = { V0: gV0(w), SC: gOfLevel(w, LEVEL_KNOTS[3]), SAR: gOfLevel(w, LEVEL_KNOTS[4]), ASI: gOfLevel(w, LEVEL_KNOTS[6]) };
    for (const k of Object.keys(at)) at[k].push(mWorld(s, G[k as keyof typeof G]));
    (withTools[name] ??= []).push(mean(referenceLineage(s.hidden, G.ASI, START_TOOL_MODS)));
    // monotone in G: along the grid, the largest fall
    const c = mWorldGrid(s);
    for (let j = 1; j < c.m.length; j++) maxDrop = Math.max(maxDrop, c.m[j - 1] - c.m[j]);
    // identity with the probe's player-day-0 path at a few points (first two seeds)
    if (i < 2) for (const g of [G.V0, G.SC, G.ASI]) {
      const a = referenceLineage(s.hidden, g, START_TOOL_MODS), b = probeLineage(s, g);
      for (let j = 0; j < 7; j++) maxProbeDiff = Math.max(maxProbeDiff, Math.abs(a[j] - b[j]));
    }
  }
  console.log(`${name.padEnd(20)} M_world median  V0 ${med(at.V0).toFixed(3)}  SC ${med(at.SC).toFixed(3)}  SAR ${med(at.SAR).toFixed(3)}  ASI ${med(at.ASI).toFixed(3)} (mean ${mean(at.ASI).toFixed(3)}; the probe's ${want})`);
  medAsi.push(med(at.ASI)); // the probe values (want) are the proposal's tuning, printed in the log line, not asserted
}
check(medAsi.every((x, i) => Number.isFinite(x) && x > 0 && x < 1 && (i === 0 || x > medAsi[i - 1])), `median M at ASI is a probability and rises with the world difficulty (easy < medium < central-hard < hard): ${medAsi.map((x) => x.toFixed(3)).join(' < ')}`);
console.log(`largest fall of M_world between adjacent grid levels (all worlds, seeds): ${maxDrop.toFixed(4)}`);
check(maxDrop <= 0.02, 'M_world non-decreasing in G within 0.02 (the lineage sawtooth)');
check(maxProbeDiff < 1e-6, `state-free reference equals the probe's player-day-0 lineage (max diff ${maxProbeDiff.toExponential(2)})`);
console.log('median M at ASI if the start tools (T-PROP, T-NOISE, T-TMON) are kept, as the probe had them: ' + Object.entries(withTools).map(([k, v]) => `${k} ${med(v).toFixed(3)}`).join('  '));
console.log(`curve build ms: median ${med(builds).toFixed(1)}, max ${Math.max(...builds).toFixed(1)} over ${builds.length} worlds`);
check(med(builds) < 50, `curve build median ${med(builds).toFixed(1)} ms (< 50 ms)`);

// no s.player read: wreck the player and rebuild a fresh world's curve; same numbers.
{
  const a = newGame(defaultSetupV2({ seed: 7, alignment: 'medium', world: 'tl-central' }));
  const b = newGame(defaultSetupV2({ seed: 7, alignment: 'medium', world: 'tl-central' }));
  (b as any).player = undefined;
  const G = gOfLevel(a.hidden.timeline, 12);
  check(mWorld(a, G) === mWorld(b, G), 'curve identical with s.player removed (reads no player state)');
}
// DL1: the kept blind spots only bias readings; the player's trait step is the reference lab's (same recipe, same start tools).
{
  const s = newGame(defaultSetupV2({ seed: 5, alignment: 'medium', world: 'tl-central' }));
  for (const b of s.player.models.bases) b.blindSpots = ['B-TEST', 'B-INT', 'B-RSN'];
  for (const v of s.player.models.versions) alignOf(s, v.id).blindSpots = ['B-TEST', 'B-INT', 'B-RSN'];
  let d = 0;
  for (const g of [gV0(s.hidden.timeline), gOfLevel(s.hidden.timeline, 12)]) {
    const a = referenceLineage(s.hidden, g, START_TOOL_MODS), b = probeLineage(s, g);
    for (let j = 0; j < 7; j++) d = Math.max(d, Math.abs(a[j] - b[j]));
  }
  check(d < 1e-6, `player lineage with every kept blind spot: Mis path equals the reference lab's (max diff ${d.toExponential(2)})`);
  check(misalignment.length === 1, 'misalignment takes one argument (no speculative-mode term)');
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
