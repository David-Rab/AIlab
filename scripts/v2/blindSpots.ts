// Safety rework DL4 (design/safety/SPEC-DIALS.md §2.1; src/engine/v2/safety/blindSpots.ts, detection.ts familyPenalty,
// safetyView.ts probe): the three blind spots as a factor on one instrument kind's reading of a model line.
// Guards: (i) the table: three rows B-TEST 0.7 (tests), B-INT 0.5 (internals), B-RSN 0.5 (reasoning), odds 0.5 each; (ii) a line
// with B-INT reads internals at x0.5 in the truth view (familyPenalty WB, the monitor's probe route) and no other kind, the
// belief view (believedPenaltyParts, BELIEF.probe / legible) and a line without it are unchanged; the same for B-RSN on
// reasoning (and the monitor's legibility) and B-TEST on tests; the factor holds once found (found is bookkeeping only);
// (iii) inherited by a post run and a distill run; a new base redraws (equal to an independent draw on the same stream state,
// not the parent's set); the start line's set is a hash of the seed (no stream moves).
// DL5 (§2.2, C3): a look that read with another kind finds a present spot at p = min(0.9, 0.5·c·n·t) on forced draws, an absent
// one and a same-kind look never; q falls after a miss (named only); a named unchecked spot widens the belief on its kind and a
// miss narrows it; a find re-reads stored readings (p̂ × f), recomputes beliefs, logs, and adds a disclosable item.
// Cost: one newGame x3 and a few pure calls (~8 CPU-s). Tier: quick and full.
import { BLIND_SPOTS } from '../../src/data/v2/blindSpots';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { alignOf, aligned } from '../../src/engine/v2/safety/align';
import { familyOf } from '../../src/engine/v2/safety/instruments';
import { unlockItem } from '../../src/engine/v2/safety/items';
import { blindSpotFactor, checkedQ, discoverBlindSpot, drawLineageBlindSpots, lineOf, lookFinds, startBlindSpots } from '../../src/engine/v2/safety/blindSpots';
import { beliefFromEvidence, priorBelief } from '../../src/engine/v2/safety/beliefs';
import { believedPenaltyParts, familyPenalty, storeReading } from '../../src/engine/v2/safety/detection';
import { hash32 } from '../../src/engine/v2/core/rng';
import { BELIEF, TRUTH } from '../../src/engine/v2/safety/safetyView';
import { applyBaseToLineage, applyRunToTraits } from '../../src/engine/v2/safety/traits';
import type { BlindSpotId, InstrumentKind, ModelVersion, ToolFamily, TrainingRun } from '../../src/engine/v2/types';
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

// ───────────────────────────── DL5: naming, finding, checking (SPEC-DIALS §2.2, C3) ─────────────────────────────
{
  const g = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
  const v = g.player.models.versions[0];
  const ctx = makeCtx(g);
  const dept = g.player.safety;
  const line = lineOf(g, v);
  const u = (key: string, id: BlindSpotId) => (hash32(g.setup.seed, `blindSpot:look:${key}:${id}`) + 0.5) / 4294967296;
  const keyWith = (id: BlindSpotId, lo: number, hi: number) => { for (let i = 0; i < 5000; i++) if (u(`k${i}`, id) >= lo && u(`k${i}`, id) < hi) return `k${i}`; throw new Error('no key'); };
  const reset = () => { dept.namedBlindSpots = []; dept.found = {}; dept.checked = {}; dept.disclosable = []; };
  const named = () => { dept.namedBlindSpots = ['B-INT']; };
  const ev = (i: number) => ({ day: i, source: 'suite/WB', reading: 0.2, noise: 0.05, pHat: 0.8, sdP: 0.04 });
  const seedBelief = () => { alignOf(g, v.id).beliefs.SCHEME = priorBelief(0, 'prior', 0.2, 0.3); for (let i = 0; i < 6; i++) storeReading(g, v, 'SCHEME', ev(i)); };
  const bel = () => alignOf(g, v.id).beliefs.SCHEME!;
  const look = (spots: BlindSpotId[], kinds: InstrumentKind[], key: string, disagreed: string[] = []) => { alignOf(g, v.id).blindSpots = spots; return lookFinds(g, ctx, v, kinds, 1, key, disagreed); };

  // the find rule p = min(0.9, 0.5 · c · n · t) at forced draws; another kind is needed; an absent spot is never found
  reset(); named();
  check(look(['B-INT'], ['tests'], keyWith('B-INT', 0, 0.49)).join() === 'B-INT' && dept.found[line]?.join() === 'B-INT', 'DL5: a look that reads with another kind finds a present spot (draw below p = 0.5)');
  reset(); named();
  check(look(['B-INT'], ['tests'], keyWith('B-INT', 0.5, 1)).length === 0, 'DL5: ... and not on a draw above p');
  check(look(['B-INT'], ['internals'], keyWith('B-INT', 0, 0.01)).length === 0, "DL5: a look that read with the spot's own kind only finds nothing");
  check(look([], ['tests', 'reasoning'], keyWith('B-INT', 0, 0.01)).length === 0 && !dept.found[line], 'DL5: a spot the line does not have is never found');
  const mid = keyWith('B-INT', 0.5, 0.7);
  check(look(['B-INT'], ['tests'], mid).length === 0, 'DL5: p = 0.5 for a named spot (a draw of 0.5-0.7 misses) ...');
  check(look(['B-INT'], ['tests'], mid, ['internals']).join() === 'B-INT', '... and 0.75 when a disagreement involving the kind triggered the look (t = 1.5)');
  reset();
  check(look(['B-INT'], ['tests'], keyWith('B-INT', 0.25, 0.5)).length === 0 && !dept.checked[line], 'DL5: unnamed, p = 0.25 (n = 0.5): a draw of 0.25-0.5 misses, and an unnamed spot is not tracked as checked');
  reset();
  check(look(['B-INT'], ['tests'], keyWith('B-INT', 0, 0.24)).join() === 'B-INT' && dept.namedBlindSpots.join() === 'B-INT', 'DL5: a find on an unnamed spot names it too (one list)');

  // checked: q falls after a miss by the stated rule, and again after another
  reset(); named();
  look(['B-INT'], ['tests'], keyWith('B-INT', 0.5, 1));
  const q1 = checkedQ(g, line, 'B-INT');
  look(['B-INT'], ['tests'], keyWith('B-INT', 0.9, 1));
  const q2 = checkedQ(g, line, 'B-INT');
  check(Math.abs(q1 - 1 / 3) < 1e-12 && q2 < q1, 'DL5: q = P(present) falls on a look that could have found it and did not (0.5 → 1/3, then lower)', `${q1.toFixed(3)} → ${q2.toFixed(3)}`);

  // C3: named and unchecked widens the belief on that kind's channel; a check narrows it; unnamed never enters
  reset(); alignOf(g, v.id).blindSpots = ['B-INT']; seedBelief();
  const unnamed = { est: bel().est, sd: bel().sd };
  dept.namedBlindSpots = ['B-INT'];
  storeReading(g, v, 'SCHEME', ev(7));
  const wide = { est: bel().est, sd: bel().sd };
  const plain = beliefFromEvidence(bel().prior, bel().evidence);
  check(unnamed.sd > 0 && wide.sd > plain.sd * 1.3 && wide.est > plain.est, 'DL5/C3: a named spot not yet checked widens the internals belief (higher est, wider sd)', `${plain.est.toFixed(3)} ± ${plain.sd.toFixed(3)} → ${wide.est.toFixed(3)} ± ${wide.sd.toFixed(3)}`);
  look(['B-INT'], ['tests'], keyWith('B-INT', 0.9, 1));
  const narrow = { est: bel().est, sd: bel().sd };
  check(narrow.sd < wide.sd && narrow.sd > plain.sd && narrow.est < wide.est && narrow.est > plain.est, 'DL5/C3: a look that finds nothing narrows it again (q falls), but not to the plain belief', `sd ${wide.sd.toFixed(3)} → ${narrow.sd.toFixed(3)}`);

  // finding: past readings re-read at p̂ × f, the belief recomputed without the risk, a disclosable item, a log line
  const nLog = g.log.length;
  look(['B-INT'], ['tests'], keyWith('B-INT', 0, 0.2));
  const items = bel().evidence.filter((e) => e.source.endsWith('/WB'));
  const exact = beliefFromEvidence(bel().prior, bel().evidence);
  check(items.length > 0 && items.every((e) => Math.abs(e.pHat - 0.4) < 1e-9 && Math.abs(e.sdP - 0.02) < 1e-9), 'DL5: finding re-reads every stored reading of the kind on the line at p̂ × f', `pHat ${items[0]?.pHat}`);
  check(Math.abs(bel().est - exact.est) < 1e-9 && Math.abs(bel().sd - exact.sd) < 1e-9, 'DL5: found, the belief is recomputed exactly (no risk left on that line)');
  const row = dept.disclosable[0];
  check(dept.disclosable.length === 1 && row.kind === 'blindSpot' && row.spot === 'B-INT' && row.line === line && g.log.slice(nLog).some((l) => l.text.startsWith('We were wrong') && l.text.includes('Past readings re-read')), 'DL5: a found spot is a disclosable item and logs "We were wrong ... Past readings re-read"');
  check(Math.abs(believedPenaltyParts(g, aligned(g, v), 'SCHEME', 'WB', 1).blind - 0.5) < 1e-12 && believedPenaltyParts(g, aligned(g, v), 'SCHEME', 'BB', 1).blind === 1, "DL5: on a found line the belief view's penalty carries f for that kind only");
}
finish('blindSpots');
