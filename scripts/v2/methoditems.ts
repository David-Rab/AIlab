// Safety rework R5b (design/safety/SPEC-RESEARCH.md §2.2, §2.6, §2.10; CHOICES A5): methods are owned items, and healing reads
// the owned Safety training method.
// Guards: (1) the start method (Safety training) is owned with the published estimate (1) and a hidden per-world truth around it
// whose mean over worlds is the published value; the other methods are not owned at the start; (2) a method's effect reads the
// item: true view its truth, believed view its estimate (base^strength; 0 strength when not owned); (3) healing reads the
// Safety training item (truth 0 = no healing; true vs believed split); (4) a method result in research's finished log is
// adopted once into an owned item (truth clamped to [0, METHOD_MAX]); a second result is its next version; a version result
// moves the programme's main method by its Δ in log units; (5) method validation (RF-S14) counts the planted cases the TRUE
// removal takes, on the item; (6) F2 / F5 cuts at truth = the published value: inoculation 75–90%, anti-scheming 90–98%.
// Cost: a handful of calls on one newGame plus the safetyrates probes (about 15 CPU-seconds, mostly the start). Tier: quick and full.
import { VAL_N } from '../../src/data/v2/agendas';
import { SAFETY_ITEMS } from '../../src/data/v2/safetyItems';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { adoptFinishedResults } from '../../src/engine/v2/safety/findings';
import { METHOD_MAX, startTruth } from '../../src/engine/v2/safety/items';
import { INOC_MULT, healRate } from '../../src/engine/v2/safety/traits';
import { methodMult, ownedMethod, ownedMethods, plantedRemoval } from '../../src/engine/v2/safety/methods';
import { completeValidation, plantedRecall } from '../../src/engine/v2/safety/validation';
import { versionOom } from '../../src/engine/v2/safety/oversight';
import { REFERENCE_POST } from '../../src/data/v2/runDesign';
import type { FinishedSafetyResult, GameStateV2, PostDesign, RngLike } from '../../src/engine/v2/types';
import { probes, typicalWorld } from './estimates/safety';
import { check, finish } from './lib';

const SEED = 11;
const proto = newGame(defaultSetupV2({ seed: SEED, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol;
const give = (s: GameStateV2, id: string, est: number, truth: number) => {
  s.player.safety.items[id] = { id, version: 1, day: 0, est, estSd: 0.25, truth, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 } };
};

// (1) Start methods (A5): the published estimate, a hidden truth with the published value as its mean over worlds.
{
  const s = fresh();
  const t = s.player.safety.items['T-SPEC'];
  const methods = Object.values(s.player.safety.items).filter((i) => ownedMethod(s, i.id)).map((i) => i.id);
  check(methods.join() === 'T-SPEC' && ownedMethods(s).length === 0, '(1) only the start method (Safety training) is owned; no run-plan method is', methods.join());
  check(t.est === 1 && t.truth === startTruth(SEED, 'T-SPEC') && t.version === 1 && t.truth !== t.est, '(1) Safety training: estimate = the published 1, truth = the world\'s hidden draw', `est ${t.est} truth ${t.truth.toFixed(3)}`);
  const draws = Array.from({ length: 2000 }, (_, i) => startTruth(i + 1, 'T-SPEC'));
  const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
  check(Math.abs(mean - 1) < 0.02 && draws.every((x) => x >= 0 && x <= METHOD_MAX), '(1) the mean of a start method\'s truth over worlds is the published value', `mean ${mean.toFixed(4)} over ${draws.length} worlds`);
}

// (2) A method's effect reads the item: truth (true) or estimate (believed).
{
  const s = fresh();
  give(s, 'T-INOC', 1.2, 0.8);
  check(near(methodMult(s, 'T-INOC', INOC_MULT, 'true'), Math.pow(INOC_MULT, 0.8)) && near(methodMult(s, 'T-INOC', INOC_MULT, 'believed'), Math.pow(INOC_MULT, 1.2)),
    '(2) mult = base^strength: the true view reads the item\'s truth, the believed view its estimate', `${methodMult(s, 'T-INOC', INOC_MULT, 'true').toFixed(3)} / ${methodMult(s, 'T-INOC', INOC_MULT, 'believed').toFixed(3)}`);
  give(s, 'T-INOC', 1, 1);
  check(near(methodMult(s, 'T-INOC', INOC_MULT, 'true'), INOC_MULT), '(2) at truth = the published value the method gives its sourced effect');
  check(methodMult(s, 'T-ANTISCHEME', 0.1, 'true') === 1, '(2) a method the lab does not own does nothing');
}

// (3) Healing reads the owned Safety training item.
{
  const s = fresh();
  const post: PostDesign = { ...REFERENCE_POST, methods: [] };
  give(s, 'T-SPEC', 1, 1);
  const h1 = healRate(s, post, 'true');
  give(s, 'T-SPEC', 1, 0);
  const h0 = healRate(s, post, 'true');
  give(s, 'T-SPEC', 0.5, 1);
  check(h1 > 0 && h0 === 0 && near(healRate(s, post, 'true'), h1) && near(healRate(s, post, 'believed'), h1 / 2),
    '(3) healing is proportional to the owned Safety training: truth for the engine, estimate for the plan; truth 0 heals nothing', `${h1.toFixed(4)} / ${h0}`);
}

// (4) Adoption from the finished-results log; versions.
{
  const s = fresh();
  s.player.policies.trustedToAI = 0; // no AI share in the line's work: no sabotage roll
  const ctx = makeCtx(s);
  const log = s.player.research.finished;
  const push = (truth: number, est: number) => log.push({ id: log.length + 1, node: 'T-PERSONA', programme: 'AG03', kind: 'method', item: 'T-PERSONA', outcome: 'result', est, estSd: 0.2, truth, odds: 0.5, teamMonths: 6, day: s.time.day } as FinishedSafetyResult);
  push(2.7, 1.1);
  const f0 = s.player.safety.findings.length;
  adoptFinishedResults(s, ctx);
  adoptFinishedResults(s, ctx);
  const t = s.player.safety.items['T-PERSONA'];
  check(!!t && t.version === 1 && t.truth === METHOD_MAX && t.est === 1.1 && s.player.safety.findings.length === f0 + 1 && ownedMethods(s).includes('T-PERSONA') && !s.player.safety.techniques['T-PERSONA'],
    '(4) a method result is adopted once into an owned item (truth 2.7 clamped to METHOD_MAX), not into technique state', t ? `v${t.version} truth ${t.truth} est ${t.est}` : 'not adopted');
  push(0.9, 0.95);
  adoptFinishedResults(s, ctx);
  const t2 = s.player.safety.items['T-PERSONA'];
  check(t2.version === 2 && t2.truth === 0.9 && t2.est === 0.95 && !t2.measured, '(4) a second result for the same method is its next version (not yet validated)', `v${t2.version}`);
  // R4's version result on AG18: its main item is the owned Safety training method; Δ in log units.
  const p0 = { ...s.player.safety.items['T-SPEC'] };
  log.push({ id: log.length + 1, node: 'line:AG18', programme: 'AG18', kind: 'version', outcome: 'result', est: 0.2, estSd: 0.1, truth: 0.3, odds: 1, teamMonths: 3, day: s.time.day, tested: { ai: 0, human: 1 } });
  adoptFinishedResults(s, ctx);
  const p1 = s.player.safety.items['T-SPEC'];
  check(p1.version === p0.version + 1 && near(Math.log(p1.est / p0.est), 0.2, 1e-9) && near(Math.log(p1.truth / p0.truth), 0.3, 1e-9),
    '(4) a version result moves the programme\'s main method (Safety training) by its Δ in log units', `est ${p0.est.toFixed(3)} → ${p1.est.toFixed(3)}, truth ${p0.truth.toFixed(3)} → ${p1.truth.toFixed(3)}`);
}

// (5) Method validation on items: the planted count follows the truth, not the estimate.
{
  const strata = (): RngLike => { let k = 0; return { float: () => ((k++ % VAL_N) + 0.5) / VAL_N } as RngLike; };
  const measure = (est: number, truth: number) => {
    const s = fresh();
    const v = s.player.models.versions[0];
    give(s, 'T-INOC', est, truth);
    completeValidation(s, strata(), 1, { id: 'VJ', tool: 'T-INOC', model: v.id, progress: 1, by: 'player', day: 0, human: true });
    const m = s.player.safety.items['T-INOC'].measured;
    return { found: m?.found ?? -1, want: Math.round(plantedRecall(s, plantedRemoval(s, 'T-INOC', 'true', versionOom(s, v))) * VAL_N), on: m?.on };
  };
  const a = measure(0.3, 0.3), b = measure(0.9, 0.3), c = measure(0.3, 0.1);
  check(a.found === a.want && b.found === a.found && c.found === c.want && c.found < a.found && a.on !== undefined,
    '(5) a method validation is stored on the item and counts the planted cases the TRUE removal takes: the estimate does not move it, the truth does',
    `truth 0.3: ${a.found} of ${VAL_N}; est 0.9: ${b.found}; truth 0.1: ${c.found}`);
}

// (6) The F2 / F5 cuts at truth = the published value (the safetyrates probes, every item at truth = estimate).
{
  const w = typicalWorld();
  check(SAFETY_ITEMS.filter((d) => d.kind === 'method').every((d) => w.player.safety.items[d.id]?.truth === 1 && w.player.safety.items[d.id]?.est === 1), '(6) the probe world owns every method at truth = estimate = 1');
  const p = probes(w);
  const cut = (c: number, h: number, i: number) => 1 - (i - c) / (h - c);
  const cuts = [cut(p.ctrl.PERSONA, p.hack.PERSONA, p.inoc.PERSONA), cut(p.ctrl.AF, p.hack.AF, p.inoc.AF)];
  check(cuts.every((c) => c >= 0.75 && c <= 0.9), '(6) F2: inoculation cuts the hack-induced rise by 75–90% at the published strength', cuts.map((c) => `${(c * 100).toFixed(1)}%`).join(', '));
  const as = 1 - p.schemeAS / p.xsScheme.SCHEME;
  check(as >= 0.9 && as <= 0.98, '(6) F5: anti-scheming cuts covert actions (13% → ~1%) by 90–98% at the published strength', `${(as * 100).toFixed(1)}% (${p.xsScheme.SCHEME} → ${p.schemeAS.toFixed(4)})`);
}

finish('methoditems');
