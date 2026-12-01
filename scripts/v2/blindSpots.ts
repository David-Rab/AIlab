// Safety rework DL4 (design/safety/SPEC-DIALS.md §2.1; src/engine/v2/safety/blindSpots.ts, detection.ts familyPenalty,
// safetyView.ts probe): the three blind spots as a factor on one instrument kind's reading of a model line.
// Guards: (i) the table: three rows B-TEST 0.7 (tests), B-INT 0.5 (internals), B-RSN 0.5 (reasoning), odds 0.5 each; (ii) a line
// with B-INT reads internals at x0.5 in the truth view (familyPenalty WB, the monitor's probe route) and no other kind, the
// belief view (believedPenaltyParts, BELIEF.probe / legible) and a line without it are unchanged; the same for B-RSN on
// reasoning (and the monitor's legibility) and B-TEST on tests; the factor holds once found (found is bookkeeping only);
// (iii) inherited by a post run and a distill run; a new base redraws (equal to an independent draw on the same stream state,
// not the parent's set); the start line's set is a hash of the seed (no stream moves).
// Cost: one newGame x2 and a few pure calls (~5 CPU-s). Tier: quick and full.
import { BLIND_SPOTS } from '../../src/data/v2/blindSpots';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { alignOf, aligned } from '../../src/engine/v2/safety/align';
import { familyOf } from '../../src/engine/v2/safety/instruments';
import { unlockItem } from '../../src/engine/v2/safety/items';
import { blindSpotFactor, discoverBlindSpot, drawLineageBlindSpots, startBlindSpots } from '../../src/engine/v2/safety/blindSpots';
import { believedPenaltyParts, familyPenalty } from '../../src/engine/v2/safety/detection';
import { BELIEF, TRUTH } from '../../src/engine/v2/safety/safetyView';
import { applyBaseToLineage, applyRunToTraits } from '../../src/engine/v2/safety/traits';
import type { BlindSpotId, ModelVersion, ToolFamily, TrainingRun } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

check(BLIND_SPOTS.length === 3 && BLIND_SPOTS.every((b) => b.odds === 0.5)
  && same(BLIND_SPOTS.map((b) => [b.id, b.kind, b.factor]), [['B-TEST', 'tests', 0.7], ['B-INT', 'internals', 0.5], ['B-RSN', 'reasoning', 0.5]]),
  'blind spots: three rows (B-TEST tests 0.7, B-INT internals 0.5, B-RSN reasoning 0.5), odds 0.5 each');

const s = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
for (const k of Object.values(s.player.safety.items)) if (familyOf(k) === 'WB') delete s.player.safety.items[k.id];
unlockItem(s, 'T-SAE'); // the one internals instrument (a lone tool scales exactly), so the monitor's probe route reads
const v0 = s.player.models.versions[0];
const A = () => alignOf(s, v0.id);
const set = (spots: BlindSpotId[]) => { A().blindSpots = spots; };
const pen = (fam: ToolFamily) => TRAIT_IDS.map((t) => familyPenalty(s, aligned(s, v0), t, fam));
const allPen = () => ({ BB: pen('BB'), COT: pen('COT'), WB: pen('WB'), OR: pen('OR') });
v0.design = { ...v0.design, cot: 'faithful' }; // reasoning readable, so no reasoning penalty is zero
set([]);
const base = allPen();
check(base.WB.every((p) => p > 0) && base.COT.some((p) => p > 0) && base.BB.every((p) => p > 0), 'blind spots: the plain line reads every kind (so the checks below can fail)');
const beliefs = () => JSON.stringify([
  TRAIT_IDS.map((t) => (['BB', 'COT', 'WB'] as const).map((f) => believedPenaltyParts(s, aligned(s, v0), t, f, 1))),
  TRAIT_IDS.map((t) => BELIEF.legible(s, v0, t)), TRAIT_IDS.map((t) => BELIEF.probe(s, v0, t)),
]);
const truthProbe = () => TRAIT_IDS.map((t) => TRUTH.probe(s, v0, t));
const truthLegible = () => TRAIT_IDS.map((t) => TRUTH.legible(s, v0, t));
const b0 = beliefs();
const p0 = truthProbe();
const l0 = truthLegible();
const near = (a: number[], b: number[], k: number) => a.every((x, i) => Math.abs(x - b[i] * k) < 1e-12);

const cases: [BlindSpotId, ToolFamily, number][] = [['B-INT', 'WB', 0.5], ['B-RSN', 'COT', 0.5], ['B-TEST', 'BB', 0.7]];
for (const [id, fam, f] of cases) {
  set([id]);
  const now = allPen();
  const others = (['BB', 'COT', 'WB', 'OR'] as ToolFamily[]).filter((x) => x !== fam).every((x) => same(now[x], base[x]));
  check(near(now[fam], base[fam], f) && others, `blind spots: ${id} reads ${fam} at x${f} in the truth view and no other kind changes`, `${now[fam][0].toFixed(3)} vs ${base[fam][0].toFixed(3)}`);
  check(beliefs() === b0, `blind spots: ${id} leaves the belief view unchanged (parts, legibility, probe)`);
  if (id === 'B-INT') check(p0.some((p) => p > 0) && near(truthProbe(), p0, 0.5), 'blind spots: B-INT halves the monitor probe route in the truth view', `${p0.map((p) => p.toFixed(2))} -> ${truthProbe().map((p) => p.toFixed(2))}`);
  else check(same(truthProbe(), p0), `blind spots: ${id} leaves the probe route alone`);
  if (id === 'B-RSN') check(l0.some((p) => p > 0) && near(truthLegible(), l0, 0.5), 'blind spots: B-RSN halves the monitor legibility term in the truth view');
  else check(same(truthLegible(), l0), `blind spots: ${id} leaves legibility alone`);
}
set(['B-INT', 'B-RSN', 'B-TEST']);
check(Math.abs(blindSpotFactor(A().blindSpots, 'internals') - 0.5) < 1e-12 && blindSpotFactor(A().blindSpots, 'formal') === 1 && blindSpotFactor(A().blindSpots, 'logs') === 1,
  'blind spots: formal and log readers have no blind spot');
// Found does not remove it: the factor stays in the truth view.
const before = pen('WB');
discoverBlindSpot(s, makeCtx(s), 'B-INT', [v0]);
check(same(pen('WB'), before) && s.player.safety.namedBlindSpots.includes('B-INT') && Object.values(s.player.safety.found).flat().includes('B-INT'),
  'blind spots: found on the line, the factor still applies (named and found recorded)');

// Inheritance: post and distill keep the parent's (teacher's) set whatever the base says.
const grow = (kind: 'post' | 'distill', id: string) => {
  const nv: ModelVersion = clone(v0);
  nv.id = id;
  nv.parentVersionId = v0.id;
  const run = { id: `R${id}`, kind, name: kind, startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: v0.baseId, post: nv.design, teacherVersionId: v0.id } as unknown as TrainingRun;
  applyRunToTraits(s, makeCtx(s), run, nv);
  return alignOf(s, id).blindSpots;
};
set(['B-TEST', 'B-RSN']);
s.player.models.bases[0].blindSpots = [];
check(same(grow('post', 'VP'), ['B-TEST', 'B-RSN']), 'blind spots: a post run inherits its parent\'s blind spots');
check(same(grow('distill', 'VD'), ['B-TEST', 'B-RSN']), 'blind spots: a distill run inherits its teacher\'s blind spots');

// A new base redraws: equal to an independent draw on the same stream state, not the parent's set.
const all: BlindSpotId[] = ['B-TEST', 'B-INT', 'B-RSN'];
const expected = drawLineageBlindSpots(makeCtx(clone(s)).rng('safety'));
const nb = clone(s.player.models.bases[0]);
nb.id = 'B9';
nb.lineage = '';
nb.blindSpots = [...all];
s.player.models.bases.push(nb);
const baseRun = { id: 'RB9', kind: 'base', name: 'base', startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: 'B9', base: nb.design } as unknown as TrainingRun;
applyBaseToLineage(s, makeCtx(s), baseRun, nb);
check(same(nb.blindSpots, expected) && !same(expected, all), 'blind spots: a new base redraws its set (an independent draw, not the parent\'s)', expected.join(',') || 'none');

// Start line: a hash of the seed, deterministic.
const g = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
check(same(g.player.models.bases[0].blindSpots, startBlindSpots(12)) && same(startBlindSpots(12), startBlindSpots(12)), 'blind spots: the start line\'s set is a hash of the seed', startBlindSpots(12).join(',') || 'none');
finish('blindSpots');
