// GUARDS: safety projects on the research lifecycle (R3, design/safety/SPEC-RESEARCH.md §2.1–2.3, §2.6) and the programmes
// that run them (R4, §2.4–2.5: current project order, no idle teams, the version line law, unranked programmes, pipelining):
// T₁ pacing of a clean pass, the per-project draw's mean, taste's effect on drops and adopted truth, the finished-results log; E1 inputs
// (engineers, compute, capacity) and E2 AI labour from the SAF_* work types; sabotage weight. Cost: no game ticks; one
// newGame per seed (cloned per case), projects stepped day by day on a few constructed cases, quadrature and forced-reading
// grids for the expectations (no seed sweeps), 4x1200 finding draws. About 25 CPU-s. Tier: quick.
// Model v3 E2 (§5b): AI labour from the SAF_EXP / SAF_IDEAS work types through the capabilities labour function, the
// Trusted-to-AI share, parity with capability work, sabotage ∝ the work AI does (design/archive/notes/E2.md).
import { AGENDA_BY_ID, PROGRAMMES, SAF_RE_ASK, SERIOUS_CAP } from '../../src/data/v2/agendas';
import { DROP_FRAC, EXP_NOISE, MAX_DROPS, PICK_AT, PROJECT_SD, SURVIVE_FRAC, TEST_READ_SD } from '../../src/data/v2/research';
import { SAFETY_ITEM_BY_ID } from '../../src/data/v2/safetyItems';
import { ITEM_MAX } from '../../src/engine/v2/safety/items';
import { PROJECT_BY_ID, TREE, lineNodeId, type TreeNodeDef } from '../../src/data/v2/tree';
import { DEFAULT_TEAMS_WANTED } from '../../src/data/v2/research';
import { teamCapacity } from '../../src/engine/v2/departments/capacity';
import { latestBaseFlop } from '../../src/engine/v2/models/stacks';
import { assignSafTeams, idleTeams, nodeKnown, programmeCurrent, programmeProjects, rankProgramme, researchDay, safProjectValue, safTargets, teamsOn } from '../../src/engine/v2/models/tree';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize, serialize } from '../../src/engine/v2/core/save';
import { adoptFinishedResults, fireFinding } from '../../src/engine/v2/safety/findings';
import {
  HEADS_PER_LABOUR_UNIT, beliefSd, candidateScore, candidateX, dropRule, ideaTaste, isSafetyProject, pickCandidate, priorMean, projectDraw,
  candidateTruth, capState, freshCap, newCandidate, readBelief, safResearchDay, safetyEta, safetyPub, safetyRates,
} from '../../src/engine/v2/models/research';
import { researchMods } from '../../src/engine/v2/departments/workfit';
import { Phi } from '../../src/engine/v2/production/ces';
import {
  resetSafAllocation, lineLabour, lineLabourMult, linePoolH100e, safAllocation, safProjectInputs, safProjectRates, safSciOn,
} from '../../src/engine/v2/safety/lineProjects';
import { safetyRe } from '../../src/engine/v2/safety/agendas';
import { safetyAgentVersion, safetyFleet } from '../../src/engine/v2/safety/agents';
import { C_UNIT_FLOP_PER_DAY, WORK_TYPES } from '../../src/data/v2/workTypes';
import { hash32 } from '../../src/engine/v2/core/rng';
import { labourOf, resetWorkContext, safetyLabour, workContext } from '../../src/engine/v2/departments/workfit';
import type { AgendaId, FinishedSafetyResult, GameStateV2, ModelVersion, Team } from '../../src/engine/v2/types';
import { check, finish, setSafetyAgents } from './lib';
import { RE_LABOUR_UNIT } from '../../src/data/v2/workTypes';
import { RE_UNIT_HEADS } from '../../src/data/v2/workTypes';
import { alignOf } from '../../src/engine/v2/safety/align';

/** A forced standard-normal reading k of case i (Box–Muller on fixed hashes: the same readings for every taste). */
const forcedZ = (i: number, k: number) => {
  const u = (x: string) => (hash32(0x5a3, `${i}:${k}:${x}`) + 0.5) / 4294967297;
  return Math.sqrt(-2 * Math.log(u('a'))) * Math.cos(2 * Math.PI * u('b'));
};

/** A serious programme's line-experiment engineers in heads × quality (RD-R02a: SAF_RE_ASK labour units). */
const REF_RE_HEADS = SAF_RE_ASK * RE_LABOUR_UNIT * RE_UNIT_HEADS;


/** A leader-start lab with one research line staffed: science capacity `cap` (× SERIOUS_CAP) on the line's follow-up
 *  project, `re` research-engineer units on experiments, the line pool at `c` × the agenda's reference compute share of
 *  the leader's day-0 compute. Nothing else runs (no tick): only the line project's stages. */
const BASE = new Map<number, GameStateV2>();
const baseGame = (seed: number): GameStateV2 => {
  let b = BASE.get(seed);
  if (!b) BASE.set(seed, (b = newGame(defaultSetupV2({ seed, world: 'tl-central', alignment: 'medium', tutorial: false }))));
  return structuredClone(b);
};
function lab(ag: AgendaId, o: { seed?: number; cap?: number; re?: number; c?: number } = {}): { s: GameStateV2; id: string } {
  const s = baseGame(o.seed ?? 11); // build once per seed, clone per case (TESTING §2)
  const p = s.player;
  const id = lineNodeId(ag);
  const sci = p.teams.find((t) => t.role === 'sci' && t.dept === 'saf') as Team;
  const re = p.teams.find((t) => t.role === 're' && t.dept === 'saf') as Team;
  for (const t of p.teams) if (t.dept === 'saf' && t.role === 'sci' && t !== sci) delete t.projectId;
  delete sci.specialty;
  // Capacity = heads/40 (no specialty bonus): SERIOUS_CAP × cap.
  sci.heads = 40 * SERIOUS_CAP * (o.cap ?? 1);
  sci.projectId = id;
  sci.manual = true;
  re.heads = REF_RE_HEADS * (o.re ?? 1) * 2; // twice the ask (pre-RD-A04: the ask at SAF_EXP_SHARE 0.5); the rest re-validates or idles
  p.research.queue = [id];
  setSafetyAgents(p.split, 0);
  p.computeOnline = 1e6;
  // SR-21: the other needs in LAB's list (human review at the start) take engineers before the line experiments; staff
  // them on top so the line still gets `re` × the ask (heads × quality: scaled by the allocation's heads per team head).
  resetSafAllocation(s);
  const a0 = safAllocation(s);
  let other = 0;
  for (const [k, v] of Object.entries(a0.demand)) if (k !== 'safExp') other += v;
  re.heads += (other * re.heads) / Math.max(1e-12, a0.heads);
  // Line pool = c × computeRef × 1e6 H100e (fixed point: the monitors' share does not depend on the safety split). The
  // allocation is memoised per day, so it is recomputed after each split change.
  const want = (o.c ?? 1) * AGENDA_BY_ID[ag].computeRef * 1e6;
  p.split.safety = 0.05;
  for (let i = 0; i < 4; i++) {
    resetSafAllocation(s);
    p.split.safety *= want / Math.max(1e-9, linePoolH100e(s));
  }
  resetSafAllocation(s);
  return { s, id };
}

/** Give the safety model (the routine-research model the safety package follows) +dg OOM of effective compute in every
 *  domain, so its SAF_* fit and horizon cover the work (E2 stubs). */
function strong(s: GameStateV2, dg = 6) {
  const v = safetyAgentVersion(s, 'safetyRe') as ModelVersion;
  if (v.build) v.build.dg += dg;
  resetSafAllocation(s);
  return v;
}

/** Run a safety project day by day (its lifecycle only, models/research.ts safResearchDay, at the inputs the safety side
 *  gathers) and return the days of its first `n` finished results (entries of research's finished-results log). */
function results(s: GameStateV2, id: string, n: number, maxDays = 4000): number[] {
  s.player.tree[id] ??= { status: 'researching', progress: 0, attempts: 1 };
  const ctx = makeCtx(s);
  const out: number[] = [];
  let seen = s.player.research.finished.length;
  for (let d = 1; d <= maxDays && out.length < n; d++) {
    resetSafAllocation(s);
    const a = safAllocation(s);
    safResearchDay(s, ctx, [id], (x) => safProjectInputs(s, x, a));
    for (const r of s.player.research.finished.slice(seen)) if (r.outcome === 'result') out.push(d);
    seen = s.player.research.finished.length;
  }
  return out;
}
/** Days of a clean pass of a project at its inputs today (as a fresh project: priced at the engineers and compute it gets in
 *  its tests). */
const cleanDays = (s: GameStateV2, id: string) => safetyEta(PROJECT_BY_ID[id], undefined, safProjectRates(s, id, safAllocation(s, id)));
/** Step a project until it is in a test stage (its engineers and compute flow only then). */
function untilTest(s: GameStateV2, id: string, maxDays = 2000) {
  s.player.tree[id] ??= { status: 'researching', progress: 0, attempts: 1 };
  const ctx = makeCtx(s);
  for (let d = 0; d < maxDays && !s.player.tree[id].cap?.test; d++) {
    resetSafAllocation(s);
    const a = safAllocation(s);
    safResearchDay(s, ctx, [id], (x) => safProjectInputs(s, x, a));
  }
  resetSafAllocation(s);
}

// ───────────────────────────── 1. R3: the lifecycle (constructed cases) ─────────────────────────────
// Reference inputs (SPEC-RESEARCH §2.3): a serious programme's science capacity (SERIOUS_CAP, no AI), SAF_RE_ASK labour units of
// engineers (heads), the programme's compute need (c = 1). Every stage then runs at 1/30 of a month of work per day (at
// research speed 1), so a clean pass (no drops) takes T₁ months.
const programme = (n: TreeNodeDef) => PROGRAMMES.find((p) => p.id === n.agenda) as (typeof PROGRAMMES)[number];
const refInputs = (n: TreeNodeDef) => ({
  sci: { cap: SERIOUS_CAP, q: 1 }, mIdeas: 1, kLine: 1, re: SAF_RE_ASK * HEADS_PER_LABOUR_UNIT, flop: programme(n).computeNeed * C_UNIT_FLOP_PER_DAY,
});
/** Step one safety project at reference inputs until its first finished-results log entry (a result or a give-up). */
function refRun(s: GameStateV2, n: TreeNodeDef, maxDays = 3000): { days: number; rec?: FinishedSafetyResult; drops: number } {
  s.player.tree[n.id] = { status: 'researching', progress: 0, attempts: 1 };
  s.player.research.finished = [];
  s.player.safety.cursors.finished = 0;
  const ctx = makeCtx(s);
  let drops = 0;
  for (let d = 1; d <= maxDays; d++) {
    safResearchDay(s, ctx, [n.id], () => refInputs(n));
    drops = Math.max(drops, s.player.tree[n.id].cap?.drops ?? 0);
    const rec = s.player.research.finished[0];
    if (rec) return { days: d, rec, drops };
  }
  return { days: Infinity, drops };
}
/** The first seed (from 1) whose project at reference inputs passes cleanly: the case is constructed, not sampled. */
function cleanCase(n: TreeNodeDef): { s: GameStateV2; days: number; seed: number } | undefined {
  for (let seed = 1; seed <= 40; seed++) {
    const s = baseGame(seed);
    const r = refRun(structuredClone(s), n);
    if (r.rec?.outcome === 'result' && r.drops === 0) return { s, days: r.days, seed };
  }
  return undefined;
}
{
  // (a) A clean pass at reference inputs takes T₁ (± 1 day) for each output kind; the ETA readout of a fresh project says so.
  const rows: string[] = [];
  let ok = true;
  for (const id of ['T-DECEPT', 'T-CONFESS', 'T-RESAMPLE', 'T-CEVAL', lineNodeId('AG08')]) {
    const n = PROJECT_BY_ID[id];
    const c = cleanCase(n);
    const speed = c ? researchMods(c.s).speed : 0;
    const want = (30 * programme(n).T1) / speed;
    const eta = c ? safetyEta(n, undefined, safetyRates(c.s.hidden.timeline.prod, speed, n, refInputs(n))) : NaN;
    const good = !!c && Math.abs(c.days - want) <= 1 && Math.abs(eta - want) < 1e-6;
    ok &&= good;
    rows.push(`${id} (${n.output?.kind ?? 'follow-up'}, T₁ ${programme(n).T1} mo): ${c ? `${c.days} d (seed ${c.seed}), ETA ${eta.toFixed(2)} d` : 'no clean case'} vs ${want.toFixed(1)} d`);
  }
  console.log(`      ${rows.join('\n      ')}`);
  check(ok, '(a) R3 a clean pass at reference inputs takes T₁ (±1 day) for an instrument, a method, a safeguard, an unlock and a follow-up; the fresh-project ETA equals it');
}
{
  // (b) The per-world draw keeps the mean world: the expected truth of a candidate (before selection) of a working direction
  //     at taste 1 is the published value, s0 × the programme's prior mean for instruments and safeguards, 1 for methods.
  //     Expectation over the draw functions: trapezoid on N(0, 1) for the project draw and the candidate's normal, midpoints
  //     in novelty (no sampling).
  const ZG: [number, number][] = [];
  for (let z = -10; z <= 10 + 1e-9; z += 0.05) ZG.push([z, (0.05 * Math.exp(-z * z / 2)) / Math.sqrt(2 * Math.PI)]);
  const NOV = 40;
  const expect = (pub: number) => {
    let e = 0;
    for (const [zT, wT] of ZG) {
      const T = projectDraw(pub, PROJECT_SD, zT);
      for (let i = 0; i < NOV; i++) for (const [zx, wx] of ZG) e += (wT * wx * candidateX(T, (i + 0.5) / NOV, zx)) / NOV;
    }
    return e;
  };
  let worst = 0;
  const rows: string[] = [];
  const s = baseGame(11);
  const nodes = TREE.filter((n) => isSafetyProject(n) && n.output && n.output.kind !== 'unlock');
  for (const n of nodes) {
    const o = n.output as { kind: 'instrument' | 'method' | 'safeguard'; item: string };
    const want = o.kind === 'method' ? 1 : SAFETY_ITEM_BY_ID[o.item].s0 * programme(n).odds;
    const pub = safetyPub(n);
    const e = expect(priorMean(s, n, { q: 1 }));
    worst = Math.max(worst, Math.abs(pub / want - 1), Math.abs(e / want - 1));
    if (['T-DECEPT', 'T-ENUM', 'T-CONFESS', 'T-RESAMPLE'].includes(n.id)) rows.push(`${n.id} ${o.kind}: pub ${pub.toFixed(4)}, E[truth] ${e.toFixed(4)} (s0 ${SAFETY_ITEM_BY_ID[o.item].s0} × ē ${programme(n).odds.toFixed(3)})`);
  }
  console.log(`      ${rows.join('\n      ')}`);
  check(nodes.length >= 25 && worst < 1e-6, '(b) R3 expected candidate truth of a working direction (the per-project draw, before selection) = s0 × the programme prior mean (instruments, safeguards), 1 (methods)', `${nodes.length} projects, worst ${worst.toExponential(1)}`);
}
{
  // (c) Taste on the mechanism's own functions (newCandidate's draws: projectDraw, candidateX, beliefSd; pickCandidate,
  //     readBelief, dropRule and the two tests' floors as resolveStage runs them) over a fixed grid of forced readings, the
  //     same readings for both tastes: q = 2 gives fewer expected drops and a higher expected adopted truth than q = 1 (a
  //     working direction at T-DECEPT's published value).
  const pub0 = safetyPub(PROJECT_BY_ID['T-DECEPT']);
  const N = 2000;
  const run = (q: number) => {
    let drops = 0;
    let adopted = 0;
    let truth = 0;
    for (let i = 0; i < N; i++) {
      let k = 0;
      const z = () => forcedZ(i, k++);
      const pub = pub0 * ideaTaste(q);
      const T = projectDraw(pub, PROJECT_SD, z());
      const mk = () => {
        const nov = Phi(z());
        const x = candidateX(T, nov, z());
        const sd = beliefSd(pub, 1, nov, 0, q);
        return { x, mu: x + sd * z(), sd };
      };
      const pool = Array.from({ length: PICK_AT }, mk);
      let d = 0;
      for (;;) {
        const c = pool.splice(pickCandidate(pool.map((o) => ({ ...o, k: 0, gen: 1, nov: 0, b: 1, q, muS: 0, sdS: 0 })), 0), 1)[0];
        readBelief(c, c.x + pub * EXP_NOISE * z(), pub * EXP_NOISE);
        const alts = pool.map((o) => candidateScore(o, 0));
        let drop = dropRule(c.mu, c.mu < DROP_FRAC * pub, alts);
        if (!drop) {
          const xT = c.x * (1 + TEST_READ_SD * z());
          drop = dropRule(xT, xT < SURVIVE_FRAC * c.mu || xT < DROP_FRAC * pub, alts);
          if (!drop) {
            adopted++;
            truth += c.x;
            break;
          }
        }
        if (++d >= MAX_DROPS) break;
        while (pool.length < PICK_AT) pool.push(mk());
      }
      drops += d;
    }
    return { drops: drops / N, truth: truth / Math.max(1, adopted), adopted: adopted / N };
  };
  const q1 = run(1);
  const q2 = run(2);
  check(q2.drops < q1.drops && q2.truth > q1.truth, "(c) R3 taste q = 2 vs 1 (forced readings, the mechanism's pick and drop functions): fewer expected drops, higher expected adopted truth",
    `drops ${q1.drops.toFixed(3)} → ${q2.drops.toFixed(3)}; adopted truth ${q1.truth.toFixed(3)} → ${q2.truth.toFixed(3)} (pub ${pub0.toFixed(3)}); adopted ${(q1.adopted * 100).toFixed(0)}% → ${(q2.adopted * 100).toFixed(0)}%`);
}
{
  // (d) A finished result lands in the finished-results log exactly once: a clean T-DECEPT pass logs one entry; 60 more
  //     days add none (the node is known); safety's step adopts it (R5a: an owned item with the log's estimate and its
  //     truth clamped to [0, ITEM_MAX], one finding) and moves its cursor past it; a second step adopts nothing.
  const n = PROJECT_BY_ID['T-DECEPT'];
  const c = cleanCase(n) as { s: GameStateV2; days: number };
  const s = structuredClone(c.s);
  s.player.tree[n.id] = { status: 'researching', progress: 0, attempts: 1 };
  s.player.research.finished = [];
  s.player.safety.cursors.finished = 0;
  const ctx = makeCtx(s);
  for (let d = 0; d < c.days + 60; d++) safResearchDay(s, ctx, [n.id], () => refInputs(n));
  const recs = s.player.research.finished.filter((r) => r.node === n.id);
  const f0 = s.player.safety.findings.length;
  adoptFinishedResults(s, ctx);
  const f1 = s.player.safety.findings.length;
  const cur = s.player.safety.cursors.finished;
  adoptFinishedResults(s, ctx);
  const item = s.player.safety.items['T-DECEPT'];
  const clampT = (x: number) => Math.max(0, Math.min(ITEM_MAX, x));
  check(recs.length === 1 && recs[0].kind === 'instrument' && recs[0].item === 'T-DECEPT' && s.player.tree[n.id].status === 'known' && f1 === f0 + 1 && cur === s.player.research.finished.length && s.player.safety.findings.length === f1
    && item?.version === 1 && item.truth === clampT(recs[0].truth) && item.est === clampT(recs[0].est) && item.estSd === recs[0].estSd && !item.rigged,
    '(d) R3/R5a a finished result lands in the finished-results log exactly once; safety adopts it once into an owned item (truth clamped, its cursor moves past it)',
    `${recs.length} record(s): est ${recs[0]?.est.toFixed(3)} ± ${recs[0]?.estSd.toFixed(3)}, truth ${recs[0]?.truth.toFixed(3)} → item v${item?.version} truth ${item?.truth.toFixed(3)}; findings ${f0} → ${f1}; cursor ${cur}`);
}

// ───────────────────────────── 2. engineers and compute speed the experiments ─────────────────────────────
{
  const X = (o: { re: number; c: number }) => {
    const { s, id } = lab('AG02', o);
    return safProjectRates(s, id, safAllocation(s, id)).X;
  };
  // Below the ask (re 0.5 = the full ask; a line takes no more than its ask since RD-A04).
  const x0 = X({ re: 0.25, c: 1 });
  const gRe = X({ re: 0.5, c: 1 }) / x0;
  const gC = X({ re: 0.25, c: 2 }) / x0;
  check(gRe > 1.05 && gC > 1.05, 'E1 doubling safety research engineers or line compute speeds the experiments', `×${gRe.toFixed(2)} (engineers), ×${gC.toFixed(2)} (compute)`);
  // Compute-bound (little compute per engineer) vs labour-bound (plenty of compute, few engineers). AIFM's experiment CES
  // is close to Cobb-Douglas (worktypes.ts), so the bound input shows only far from balance.
  const cb0 = X({ re: 0.5, c: 1e-6 });
  const cbC = X({ re: 0.5, c: 2e-6 }) / cb0;
  const cbL = X({ re: 1, c: 1e-6 }) / cb0;
  const lb0 = X({ re: 1e-6, c: 1e6 });
  const lbL = X({ re: 2e-6, c: 1e6 }) / lb0;
  const lbC = X({ re: 1e-6, c: 2e6 }) / lb0;
  check(cbC > 1.3 && cbC > 1.3 * cbL && lbL > 1.25 && lbL > 1.3 * lbC, 'E1 a compute-bound line gains from compute far more than from engineers, a labour-bound one the reverse (the CES is near Cobb-Douglas: a ratio, not a cut at 1.1)', `compute-bound ×${cbC.toFixed(3)} compute vs ×${cbL.toFixed(3)} engineers; labour-bound ×${lbL.toFixed(3)} engineers vs ×${lbC.toFixed(3)} compute`);
  // In days: twice the engineers and twice the compute bring the first result forward.
  const { s, id } = lab('AG18', { re: 0.5, c: 0.5 });
  const slow = results(s, id, 1)[0];
  const { s: f, id: fid } = lab('AG18', { re: 1, c: 1 });
  const fast = results(f, fid, 1)[0];
  check(fast < slow, 'E1 the first result comes sooner with twice the engineers and compute', `${slow} → ${fast} d`);
  // Engineers on experiments come out of tool upkeep.
  const { s: u, id: uid } = lab('AG18');
  resetSafAllocation(u);
  const before = safetyRe(u);
  untilTest(u, uid);
  resetSafAllocation(u);
  const after = safetyRe(u);
  check(before.experiments === 0 && after.experiments >= REF_RE_HEADS - 1e-9 && Math.abs(after.experiments - before.experiments - (before.idle - after.idle)) < 1e-9 && after.idle < before.idle, 'E1 a project in experiments takes at least SAF_RE_ASK engineers, all from the idle engineers one for one (none while it ideates; L6: the surplus joins)', `idle ${before.idle} → ${after.idle}, on experiments ${after.experiments.toFixed(0)} (ask ${REF_RE_HEADS})`);
  // Science capacity speeds ideation as √capacity (λ = 0.5 in ai2027).
  const { s: a, id: aid } = lab('AG07', { cap: 1 });
  const { s: b, id: bid } = lab('AG07', { cap: 4 });
  const ri = safProjectRates(b, bid, safAllocation(b, bid)).sci / safProjectRates(a, aid, safAllocation(a, aid)).sci;
  check(Math.abs(ri - Math.pow(4, a.hidden.timeline.prod.lam)) < 1e-6, 'E1 ideation runs at (capacity ÷ SERIOUS_CAP)^λ × taste, as capability projects', `×${ri.toFixed(3)} for 4× capacity`);
}

// 3.–4. (taste on the belief noise; result types follow the hidden efficacy) gone with the one-test stepper (R3): taste is
// checked in 1 (c); a follow-up's result is still today's finding draw (fireFinding) until R4.

// ───────────────────────────── 5. AI labour enters through the same effective-labour input ─────────────────────────────
{
  const { s, id } = lab('AG08', { re: 0.5, cap: 0.5 });
  const r0 = safProjectRates(s, id, safAllocation(s, id));
  // Stub (E2): a safety model with high SAF coverage, Trusted to AI 0.5 and a fleet.
  strong(s);
  s.player.policies.trustedToAI = 0.5;
  setSafetyAgents(s.player.split, 0.3);
  for (let i = 0; i < 4; i++) { resetSafAllocation(s); s.player.split.safety *= (AGENDA_BY_ID.AG08.computeRef * 1e6) / Math.max(1e-9, linePoolH100e(s)); }
  resetSafAllocation(s);
  const m = lineLabourMult(s, 'AG08');
  const r1 = safProjectRates(s, id, safAllocation(s, id));

  check(m.exp > 1 && r1.sci > r0.sci && r1.X > r0.X, 'E1 AI labour (stub: a covering safety model) speeds ideation and experiments', `m ${m.exp.toFixed(2)}: ideation ×${(r1.sci / r0.sci).toFixed(2)}, X ×${(r1.X / r0.X).toFixed(2)}`);
  // Ideation also gets the safety model's AI taste (E2), so compare it with the taste divided out.
  // CP3: "E1 AI labour is the same input as human labour (m × engineers in ℓ)" deleted (SR-21: the safety engineers go
  // through one needs list, so m × the engineers no longer all reach the line; the comparison has no single-line twin).

}

// ───────────────────────────── 5b. E2: AI labour from the safety work types ─────────────────────────────
/** A lab with the safety agents on: Trusted to AI t, the package at `pkg` of the safety pool, the line pool kept at the
 *  agenda's reference compute. */
function aiLab(ag: AgendaId, o: { t: number; pkg?: number; dg?: number; seed?: number; re?: number; cap?: number }) {
  const { s, id } = lab(ag, { seed: o.seed, re: o.re ?? 0.5, cap: o.cap ?? 0.5 });
  if (o.dg) strong(s, o.dg);
  s.player.policies.trustedToAI = o.t;
  setSafetyAgents(s.player.split, o.pkg ?? 0.3);
  for (let i = 0; i < 4; i++) { resetSafAllocation(s); s.player.split.safety *= (AGENDA_BY_ID[ag].computeRef * 1e6) / Math.max(1e-9, linePoolH100e(s)); }
  resetSafAllocation(s);
  return { s, id };
}
{
  // Start pacing: the default lab hands nothing to AI (no multiplier, no AI taste); with the start model handed half the
  // work the lines barely move (its SAF coverage is a few per cent).
  const { s, id } = lab('AG08');
  const l0 = lineLabour(s, 'AG08');
  const q0 = safSciOn(s, id).q;
  const d0 = cleanDays(s, id);
  const { s: a, id: aid } = aiLab('AG08', { t: 0.5, pkg: 0.2, re: 1, cap: 1 });
  const la = lineLabour(a, 'AG08');
  const sl = safetyLabour(a);
  const da = cleanDays(a, aid);
  check(l0.exp === 1 && l0.ideas === 1 && l0.aiShare === 0 && Math.abs(q0 - 1) < 1e-12, "E2 start: Trusted to AI 0 (the default) gives no AI labour and no AI taste, so E1's T₁ pacing is unchanged", `m ${l0.exp}/${l0.ideas}, taste ${q0.toFixed(4)}`);
  // "Adds little" thresholds m_exp < 1.2, m_ideas < 1.05 [D] (M9 re-baseline, lead decision; were 1.1 / 1.01): F4's
  // ai2027 refit raised sd_SC (AI research taste at SC) 0.5 → 1.25 and sdAIOf is anchored at sd_SC, so the start model's
  // AI taste is 0.75 SD higher and its (still few per cent) SAF coverage counts for a little more: m 1.133 / 1.028 on
  // the merged head. The first result still moves by under 4%.
  check(la.exp < 1.2 && la.ideas < 1.05 && Math.abs(da / d0 - 1) < 0.04,'E2 start: the start model handed half the work adds little (SAF coverage a few per cent)', `SAF_EXP a ${(sl.exp.fit.a * 100).toFixed(1)}%, SAF_IDEAS a ${(sl.ideas.fit.a * 100).toFixed(2)}%; m ${la.exp.toFixed(3)} / ${la.ideas.toFixed(4)}; clean pass ${d0.toFixed(1)} → ${da.toFixed(1)} d`);
}
{
  // Coverage and copies drive it; no √M cap. A covering model (fit +7 OOM) fully trusted gets more than v2's ceiling
  // 1 + t·Auto·min(10, √M) = 11. With scarce agents (a package of a few copies) m grows with the copies; once the agents
  // outnumber the humans what is left is the coverage: the uncovered share of the work stays with the humans (Amdahl), so
  // The model is +7 OOM, not +6: the work-type fits are read against gSC (workfit.ts), which the translation anchor
  // (+0.38 OOM, world/hidden.ts) raised, so +6 covers less (SAF_EXP a 0.787, m 10.2, just under 11; +6.38 gives 11.3).
  const DG = 7;
  // m stops growing with copies, as it must (the old "doubling the copies lifts m" held only while agents were scarce).
  const { s } = aiLab('AG08', { t: 1, dg: DG });
  const hi = lineLabour(s, 'AG08');
  const { s: s3 } = aiLab('AG08', { t: 1, dg: 2 });
  const mid = lineLabour(s3, 'AG08');
  const few = aiLab('AG08', { t: 1, dg: DG, pkg: 1e-5 }).s;
  const some = aiLab('AG08', { t: 1, dg: DG, pkg: 1e-4 }).s;
  const many = aiLab('AG08', { t: 1, dg: DG, pkg: 1e-2 }).s;
  const lf = lineLabour(few, 'AG08').exp;
  const ls = lineLabour(some, 'AG08').exp;
  const lm = lineLabour(many, 'AG08').exp;
  const a = safetyLabour(s).exp.fit.a;
  check(hi.exp > 11 && ls > 2 * lf && ls <= lm && lm / hi.exp < 1.05, "E2 AI labour on safety experiments grows with the package's copies while agents are scarce (no √M cap: above v2's 11), then saturates at the coverage", `m_exp ${lf.toFixed(2)} → ${ls.toFixed(2)} → ${lm.toFixed(2)} at ${safetyFleet(few, 'safetyRe').copies.toFixed(0)} → ${safetyFleet(some, 'safetyRe').copies.toFixed(0)} → ${safetyFleet(many, 'safetyRe').copies.toFixed(0)} copies (SAF_EXP a ${a.toFixed(3)})`);
  check(mid.exp < hi.exp && mid.ideas < hi.ideas, 'E2 more SAF coverage (a stronger safety model) gives more AI labour', `fit +2 OOM: m ${mid.exp.toFixed(2)} / ${mid.ideas.toFixed(2)}; +${DG} OOM: ${hi.exp.toFixed(1)} / ${hi.ideas.toFixed(1)}`);
  // Low coverage adds little even with lots of compute and full trust: the work AI does is bounded by the coverage (a ×
  // Auto) and far below a covering model's. The start model's SAF_EXP coverage is ~17% since the F4 refit, so the cuts
  // are relations to the coverage, not the old 6%.
  const { s: w } = aiLab('AG08', { t: 1, pkg: 0.6 });
  const lo = lineLabour(w, 'AG08');
  const slw = safetyLabour(w);
  check(lo.exp < 1.4 && lo.ideas < 1.1 && lo.aiShare <= Math.max(slw.exp.fit.a, slw.ideas.fit.a) + 1e-9 && lo.aiShare < hi.aiShare / 3, 'E2 a safety model with low SAF coverage adds little and its sabotage weight (the work AI does) is bounded by its coverage (start model, full trust, 60% of the safety pool)', `m ${lo.exp.toFixed(3)} / ${lo.ideas.toFixed(4)}, work AI does ${(lo.aiShare * 100).toFixed(1)}% (SAF_EXP a ${(slw.exp.fit.a * 100).toFixed(1)}%) vs ${(hi.aiShare * 100).toFixed(0)}% for a covering model`);
  // The share handed is the player's lever: at t = 0.5 the humans keep half the work, so the CES caps the gain.
  const { s: h } = aiLab('AG08', { t: 0.5, dg: DG });
  const half = lineLabour(h, 'AG08');
  check(half.exp > 1.5 && half.exp < hi.exp && Math.abs(half.aiShare - 0.5 * hi.aiShare) < 1e-6, 'E2 Trusted to AI is the share handed: half of it halves the work AI does and caps the gain (humans keep the rest)', `t 0.5: m ${half.exp.toFixed(2)} (t 1: ${hi.exp.toFixed(1)}), work AI does ${(half.aiShare * 100).toFixed(0)}% vs ${(hi.aiShare * 100).toFixed(0)}%`);
  // A line's automation factor (research/14 Auto) scales its share of covered work: agent foundations barely automates.
  const ag12 = lineLabour(s, 'AG12');
  check(ag12.exp < hi.exp && ag12.aiShare < hi.aiShare, "E2 a line's automation factor scales the covered share (AG12 Auto 0.2 vs AG08 1.0)", `AG12 m ${ag12.exp.toFixed(2)}, work AI does ${(ag12.aiShare * 100).toFixed(0)}% vs AG08 ${(hi.aiShare * 100).toFixed(0)}%`);
  // Taste: AI taste in SDs above the human median is 3.09·(fit − median)/Δ_bm (workfit.ts sdAIOf), so a covering model
  // below the human median (+6 OOM: −15 SD) pulls the scientists' taste DOWN as its share of the ideas labour grows, and a
  // model past the median (+20 OOM: +17 SD) lifts it, weighted by AI's share of the SAF_IDEAS labour (DD-13).
  const taste = (dg: number, t: number) => { const { s: x, id: xid } = aiLab('AG08', { t, dg }); return { q: safSciOn(x, xid).q, sd: safetyLabour(x).sdAI }; };
  const up = taste(20, 1);
  const dn = taste(6, 1);
  const none = taste(20, 0);
  check(up.sd > 1 && up.q > 2 * none.q && dn.sd < 0 && dn.q < none.q && Math.abs(none.q - 1) < 1e-12, "E2 AI taste from the safety model's SAF_IDEAS fit moves the scientists' taste with the sign of its sd_AI (weight: AI's share of the SAF_IDEAS labour, DD-13)", `taste ${none.q.toFixed(3)} (nothing handed) → ${dn.q.toFixed(2)} (sd_AI ${dn.sd.toFixed(1)}) / ${up.q.toFixed(2)} (sd_AI ${up.sd.toFixed(1)})`);
}
{
  // Trusted to AI 0 → no AI labour, even with a covering model and a fleet.
  const { s, id } = aiLab('AG08', { t: 0, dg: 6 });
  const l = lineLabour(s, 'AG08');
  const r = safProjectRates(s, id, safAllocation(s, id));
  const { s: b, id: bid } = aiLab('AG08', { t: 0 });
  const rb = safProjectRates(b, bid, safAllocation(b, bid));
  check(l.exp === 1 && l.ideas === 1 && l.aiShare === 0 && safetyLabour(s).exp.m === 1 && Math.abs(r.sci / rb.sci - 1) < 1e-9 && Math.abs(r.X / rb.X - 1) < 1e-9, 'E2 Trusted to AI 0: no AI labour on lines, cases or upkeep (a covering model and a fleet notwithstanding)', `m ${l.exp}/${l.ideas}, SAF_EXP m ${safetyLabour(s).exp.m}`);
  // No fleet (no compute) → nothing is handed.
  const { s: n } = aiLab('AG08', { t: 1, dg: 6, pkg: 0 });
  check(safetyLabour(n).t === 0 && lineLabour(n, 'AG08').exp === 1, 'E2 no safety agents running (no compute): nothing is handed, whatever the policy');
}
{
  // Parity: at equal fit and verifiability (safety work types set to the capability ones' domains, H and v) and equal
  // humans and agent compute, safety work gets exactly the capability multiplier at Trusted to AI 1.
  const keep = { e: { ...WORK_TYPES.SAF_EXP }, i: { ...WORK_TYPES.SAF_IDEAS } };
  const rows: string[] = [];
  let worst = 0;
  for (const [saf, cap, dg] of [['SAF_EXP', 'EXP', 2], ['SAF_IDEAS', 'IDEAS', 2], ['SAF_EXP', 'EXP', 4], ['SAF_IDEAS', 'IDEAS', 4]] as const) {
    const { s } = aiLab('AG08', { t: 1, dg });
    s.player.features = [];
    const def = WORK_TYPES[cap];
    Object.assign(WORK_TYPES[saf], { w: def.w, H: def.H, v: def.v, horizon: def.horizon });
    // All the package's compute on this work type: the other safety role has no people.
    for (const t of s.player.teams) {
      const onSaf = (t.role === 're' && t.dept === 'saf') || (t.role === 'sci' && t.projectId === lineNodeId('AG08'));
      if (onSaf && (saf === 'SAF_EXP') !== (t.role === 're')) t.heads = 0;
    }
    resetSafAllocation(s);
    resetWorkContext(s);
    const sl = safetyLabour(s);
    const x = saf === 'SAF_EXP' ? sl.exp : sl.ideas;
    const c0 = workContext(s).slots[cap];
    const c = labourOf(s, cap, { h: x.H / c0.H, k: x.h100e / c0.h100e });
    worst = Math.max(worst, Math.abs(x.m / c.m - 1));
    rows.push(`${saf} vs ${cap} (+${dg} OOM): a ${x.fit.a.toFixed(3)} / ${c.fit.a.toFixed(3)}, m ${x.m.toFixed(3)} / ${c.m.toFixed(3)}`);
    Object.assign(WORK_TYPES.SAF_EXP, keep.e);
    Object.assign(WORK_TYPES.SAF_IDEAS, keep.i);
  }
  console.log(`      ${rows.join('\n      ')}`);
  check(worst < 1e-9, 'E2 parity: at equal fit and verifiability, equal people and agent compute, safety work gets the capability multiplier exactly (Trusted to AI 1)', `worst ${worst.toExponential(1)}`);
  // With the real data safety automates later only through its work types: lower verifiability, longer ideas tasks.
  const { s } = aiLab('AG08', { t: 1, dg: 2 });
  resetWorkContext(s);
  const sl = safetyLabour(s);
  const wc = workContext(s);
  check(sl.exp.fit.a < wc.slots.EXP.fit.a && sl.ideas.fit.a < wc.slots.IDEAS.fit.a, 'E2 with the V3 data safety work is covered later than capability work (lower verifiability v, 80 h ideas tasks)', `same model +2 OOM: SAF_EXP ${sl.exp.fit.a.toFixed(3)} vs EXP ${wc.slots.EXP.fit.a.toFixed(3)}; SAF_IDEAS ${sl.ideas.fit.a.toFixed(3)} vs IDEAS ${wc.slots.IDEAS.fit.a.toFixed(3)}`);
}
{
  // Sabotage (F49): FALSE results ∝ the share of the line's work AI does × the safety model's hidden SAND + SCHEME.
  const rate = (t: number, sand: number) => {
    const { s } = aiLab('AG08', { t, dg: 6, seed: 6 });
    const v = safetyAgentVersion(s, 'safetyRe') as ModelVersion;
    alignOf(s, v.id).blindSpots = [];
    alignOf(s, v.id).traitsTrue.SAND = sand;
    alignOf(s, v.id).traitsTrue.SCHEME = 0;
    s.player.policies.publishSafety = 'none';
    const share = lineLabour(s, 'AG08').aiShare;
    const snap = JSON.stringify(s.player.safety);
    const ctx = makeCtx(s);
    let f = 0;
    const N = 1200;
    for (let i = 0; i < N; i++) {
      if (fireFinding(s, ctx, 'AG08')?.trueType === 'FALSE') f++;
      s.player.safety = JSON.parse(snap);
    }
    return { f: f / N, share };
  };
  const z = rate(0, 0.8);
  const a = rate(0.5, 0.2);
  const b = rate(0.5, 0.8);
  const c = rate(1, 0.8);
  check(z.f === 0 && a.f < b.f && b.f < c.f, "E2 sabotage: FALSE results rise with the safety model's hidden SAND and with the work AI does (none with nothing trusted)", `FALSE share: t 0 → ${(z.f * 100).toFixed(1)}%; t .5 SAND .2 → ${(a.f * 100).toFixed(1)}%; t .5 SAND .8 → ${(b.f * 100).toFixed(1)}%; t 1 SAND .8 → ${(c.f * 100).toFixed(1)}% (work AI does ${(b.share * 100).toFixed(0)}% / ${(c.share * 100).toFixed(0)}%)`);
}

// ───────────────────────────── 6. state ─────────────────────────────
{
  const { s, id } = lab('AG18');
  untilTest(s, id);
  s.player.research.finished = [{ id: 1, node: id, programme: 'AG18', kind: 'version', outcome: 'result', est: 1, estSd: 0, truth: 1, odds: 1, teamMonths: 2, day: 1 }];
  const back = deserialize(serialize(s));
  check(!!s.player.tree[id].cap?.test && JSON.stringify(back.player.tree[id].cap) === JSON.stringify(s.player.tree[id].cap) && JSON.stringify(back.player.research.finished) === JSON.stringify(s.player.research.finished), 'R3 a safety project in its test and the finished-results log round-trip through save');
}

// ───────────────────────────── 7. R4: programmes and the planner (constructed cases) ─────────────────────────────
// SPEC-RESEARCH §2.4–2.5: each programme's current project is derived (open idea, else version project, else retry); its
// teams stay assigned when a project finishes; version gains follow the line law; unranked programmes take spare teams by
// value; scientists leave a project in its tests and start the programme's next. Built states, a few daily steps.
/** A lab with `n` safety science teams of 40 (the leader start has one) and the start programmes plus AG07 ranked, 2 teams wanted each. */
function staffedLab(n: number): GameStateV2 {
  const s = baseGame(11);
  const sci = s.player.teams.find((t) => t.role === 'sci' && t.dept === 'saf') as Team;
  for (let i = 0; i < n; i++) s.player.teams.push({ ...structuredClone(sci), id: `R4T${i}`, heads: 40, specialty: undefined, projectId: undefined, manual: undefined });
  for (const ag of ['AG08', 'AG02', 'AG18'] as AgendaId[]) { rankProgramme(s, ag); s.player.research.want[lineNodeId(ag)] = 2; }
  return s;
}
const dayStep = (s: GameStateV2, ctx: ReturnType<typeof makeCtx>) => { s.time.day += 1; researchDay(s, ctx); };
/** Put the programme's current project in its last test step with a candidate that holds: the next research day finishes it. */
function nearlyDone(s: GameStateV2, ag: AgendaId): string {
  const id = programmeCurrent(s, ag) as string;
  const n = PROJECT_BY_ID[id];
  const st = capState(s, id);
  st.cands = [];
  const c = newCandidate(s, n, st, 1, 1);
  const x = candidateTruth(s, n, st, c).x;
  c.mu = x;
  c.sd = Math.abs(x) * 0.05 + 1e-9;
  st.stage = 'scale';
  st.test = { c, work: 0, workNeed: 0, flop: 0, flopNeed: 0, fTest: latestBaseFlop(s) };
  return id;
}
{
  // (a) A programme's project finishes (a built state, one research day): the programme at once has its next project (open
  //     idea, else version, else retry: first by tree order) and its teams stay on it, none idle while any programme is not exhausted.
  let ok = false;
  let row = 'no start programme finished a project in the constructed world';
  for (const ag of ['AG08', 'AG02', 'AG18'] as AgendaId[]) {
    const s = staffedLab(6);
    const ctx = makeCtx(s);
    assignSafTeams(s);
    const progTeams = () => s.player.teams.filter((t) => t.dept === 'saf' && t.role === 'sci' && t.projectId && PROJECT_BY_ID[t.projectId].agenda === ag).length;
    const id = nearlyDone(s, ag);
    assignSafTeams(s);
    const on = progTeams();
    const was = s.player.research.finished.length;
    dayStep(s, ctx);
    if (s.player.research.finished.length === was || s.player.research.finished[was].outcome !== 'result') continue;
    const next = programmeCurrent(s, ag);
    const order = programmeProjects(s, ag);
    const exhausted = safTargets(s).ready.length === 0;
    ok = nodeKnown(s, id) && on >= 2 && !!next && next !== id && next === order[0] && progTeams() === on && (idleTeams(s, 'saf').length === 0 || exhausted);
    row = `${ag}: ${id} finished; the programme's ${on} team(s) were on its next project already (pipelining) and ${progTeams()} are now on ${next} (order ${order.slice(0, 3).join(', ')}), ${idleTeams(s, 'saf').length} idle`;
    break;
  }
  check(ok, "(a) R4 when a programme's project finishes, its next project is there at once and its teams stay assigned (no idle safety team)", row);
}
{
  // (a2) The order: open ideas, then the version project (when an item is owned), then a retry of a failed idea (reopened as speculative).
  const s = baseGame(11);
  const open = programmeProjects(s, 'AG08');
  const first = TREE.find((n) => n.agenda === 'AG08' && !n.star && isSafetyProject(n) && !nodeKnown(s, n.id))?.id;
  const t1 = open[0] === first;
  for (const n of TREE) if (n.agenda === 'AG08' && !n.star) s.player.tree[n.id] = { status: 'known', progress: 1, day: 0 };
  const t2 = programmeCurrent(s, 'AG08') === lineNodeId('AG08');
  for (const n of TREE) if (n.agenda === 'AG12' && !n.star) {
    for (const r of n.needs) s.player.tree[r] = { status: 'known', progress: 1, day: 0 };
    s.player.tree[n.id] = { status: 'failed', progress: 0, day: 0, attempts: 1, cap: { ...freshCap(), stage: 'failed' } };
  }
  const t3 = programmeCurrent(s, 'AG12') === TREE.find((n) => n.agenda === 'AG12' && !n.star)?.id;
  rankProgramme(s, 'AG12', 0);
  assignSafTeams(s);
  const retry = s.player.tree[programmeCurrent(s, 'AG12') as string];
  const t4 = retry.status === 'researching' && retry.cap?.spec === 1;
  check(t1 && t2 && t3 && t4, '(a2) R4 a programme takes its first open idea, else its version project (it owns an item), else a retry (reopened, speculative ×1)', `open first ${open[0]}; AG08 all known → ${programmeCurrent(s, 'AG08')}; AG12 all failed → ${programmeCurrent(s, 'AG12')} spec ${retry.cap?.spec}`);
}
{
  // (b) Version gains diminish by the line law: three results in a row of AG08's version project; the pool advances as a
  //     capability line's (R ← R·10^(Δ/r)) and the prior mean falls with it, r·log₁₀((M + q)/M).
  const { s, id } = lab('AG08');
  const n = PROJECT_BY_ID[id];
  const pg = programme(n);
  const mean = () => priorMean(s, n, { q: 1 });
  const m0 = mean();
  const days = results(s, id, 3);
  const recs = s.player.research.finished.filter((r) => r.outcome === 'result');
  let M = pg.n0;
  for (const r of recs) M *= Math.pow(10, Math.max(0, r.truth) / pg.r);
  const pool = s.player.tree[id].cap?.pool ?? 0;
  const lawOk = Math.abs(pg.n0 + pool - M) < 1e-9 * M && Math.abs(m0 - pg.r * Math.log10((pg.n0 + 1) / pg.n0)) < 1e-12;
  const m3 = mean();
  const law3 = pg.r * Math.log10((pg.n0 + pool + 1) / (pg.n0 + pool));
  check(days.length === 3 && lawOk && m3 < m0 && Math.abs(m3 - law3) < 1e-12, "(b) R4 version gains diminish by the line law: the pool advances by each result's Δ and the prior mean per idea is r·log₁₀((M + q)/M)", `3 results by day ${days.at(-1)}; prior Δ ${m0.toFixed(4)} → ${m3.toFixed(4)} logit (r ${pg.r}, n₀ ${pg.n0.toFixed(2)}); truths ${recs.map((r) => r.truth.toFixed(3)).join(', ')}`);
}
{
  // (c) Programmes the player has not ranked are auto: spare teams go to them by value (no idle team, no ranked programme
  //     needed), and the plan is at least as valuable as handing out the teams down the list.
  const s = staffedLab(6);
  s.player.research.programmeOrder = [];
  assignSafTeams(s);
  const t = safTargets(s);
  const teams = s.player.teams.filter((x) => x.role === 'sci' && x.dept === 'saf');
  const placed = teams.filter((x) => x.projectId && t.auto.has(x.projectId));
  const value = (assign: (x: Team) => string | undefined) => {
    const by = new Map<string, number>();
    for (const x of teams) { const id = assign(x); if (id) by.set(id, (by.get(id) ?? 0) + teamCapacity(x, PROJECT_BY_ID[id].column)); }
    let v = 0;
    for (const [id, cap] of by) v += safProjectValue(s, id)(cap, 1);
    return v;
  };
  const got = value((x) => x.projectId);
  const down = value((x) => t.ready[Math.floor(teams.indexOf(x) / DEFAULT_TEAMS_WANTED) % t.ready.length]);
  check(teams.length > 0 && placed.length === teams.length && got >= down - 1e-15, '(c) R4 an unranked programme gets spare teams by value (every team placed on an auto project; the plan is worth at least the list-order hand-out)', `${placed.length} of ${teams.length} teams on ${new Set(placed.map((x) => x.projectId)).size} auto projects; value ${got.toExponential(3)} vs list order ${down.toExponential(3)}`);
}
{
  // (d) Pipelining: a programme's project in its tests has released its scientists (they start the programme's next project)
  //     while it keeps its engineers and compute and its test goes on.
  const s = staffedLab(6);
  const ctx = makeCtx(s);
  const ag: AgendaId = 'AG08';
  rankProgramme(s, ag, 0);
  const a = programmeCurrent(s, ag) as string;
  const st = capState(s, a);
  st.cands = [];
  const c = newCandidate(s, PROJECT_BY_ID[a], st, 1, 1);
  st.stage = 'small';
  st.test = { c, work: 0, workNeed: 1e6, flop: 0, flopNeed: 0, fTest: latestBaseFlop(s) };
  const b = programmeCurrent(s, ag) as string;
  assignSafTeams(s);
  const onA0 = teamsOn(s, a).length;
  const onB0 = teamsOn(s, b).length;
  for (let i = 0; i < 20; i++) dayStep(s, ctx);
  const test = s.player.tree[a].cap?.test;
  const ideas = (s.player.tree[b].cap?.cands.length ?? 0) + (s.player.tree[b].cap?.idea ?? 0);
  resetSafAllocation(s);
  const eng = safAllocation(s).re.get(a) ?? 0;
  check(b !== a && onA0 === 0 && onB0 >= 1 && !!test && test.work > 0 && eng > 0 && ideas > 0, "(d) R4 a project in its tests releases its scientists (they ideate the programme's next project); its test goes on with engineers and compute", `${a} in tests: ${onA0} team(s), engineers ${eng.toFixed(1)}, test work ${test?.work.toFixed(2)}; ${b}: ${onB0} team(s), ${ideas.toFixed(2)} ideas after 20 days`);
}

finish('safetyresearch');
