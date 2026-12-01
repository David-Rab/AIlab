// GUARDS: safety line projects (E1 pacing and inputs, E2 AI labour from the SAF_* work types, sabotage weight). Cost: no game
// ticks; one newGame per seed (cloned per case), line tests walked day by day on 2 lines, 36 seed builds for the result-type
// odds, 4x1200 finding draws. About 18 CPU-s. Tier: quick.
// Safety research lines on the project mechanism (model v3 E1; design/archive/notes/E1.md). Owner: WS2.
// Reference inputs reproduce research/14's T₁ pacing; engineers, compute and AI labour speed the stages through the
// capability projects' experiment CES; taste lowers the belief noise; result types still follow the hidden efficacy.
// Model v3 E2 (§5b): AI labour from the SAF_EXP / SAF_IDEAS work types through the capabilities labour function, the
// Trusted-to-AI share, parity with capability work, sabotage ∝ the work AI does (design/archive/notes/E2.md).
import { AGENDA_BY_ID, AGENDA_IDS, SAF_RE_ASK, SERIOUS_CAP } from '../../src/data/v2/agendas';
import { PROJECT_BY_ID, lineNodeId } from '../../src/data/v2/tree';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize, serialize } from '../../src/engine/v2/core/save';
import { fireFinding } from '../../src/engine/v2/safety/findings';
import { trueEfficacy } from '../../src/engine/v2/safety/common';
import {
  freshSaf, resetSafAllocation, lineCycleDays, lineEtaDays, lineLabour, lineLabourMult, linePoolH100e, lineRates, safAllocation, safSciOn,
} from '../../src/engine/v2/safety/lineProjects';
import { safetyRe } from '../../src/engine/v2/safety/agendas';
import { safetyAgentVersion, safetyFleet } from '../../src/engine/v2/safety/agents';
import { WORK_TYPES } from '../../src/data/v2/workTypes';
import { labourOf, resetWorkContext, safetyLabour, workContext } from '../../src/engine/v2/departments/workfit';
import type { AgendaId, FindingType, GameStateV2, ModelVersion, SystemCtx, Team } from '../../src/engine/v2/types';
import { stepProject } from '../../src/engine/v2/models/research';
import { check, finish, KNOWN, setSafetyAgents } from './lib';
import { RE_LABOUR_UNIT } from '../../src/data/v2/workTypes';
import { RE_UNIT_HEADS } from '../../src/data/v2/workTypes';
import { alignOf } from '../../src/engine/v2/safety/align';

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

/** Run a line project day by day (stages only) and return the days of its first `n` results. */
function results(s: GameStateV2, id: string, n: number, maxDays = 4000, onResult?: () => void): number[] {
  const ts = (s.player.tree[id] ??= { status: 'researching', progress: 0, attempts: 1 });
  const nd = PROJECT_BY_ID[id];
  const out: number[] = [];
  for (let d = 1; d <= maxDays && out.length < n; d++) {
    resetSafAllocation(s);
    const r = lineRates(s, id, safAllocation(s));
    // RD-R02b: the shared stepper; each finished test is one result (the next attempt starts fresh).
    stepProject(s, {} as SystemCtx, nd, {
      dept: 'saf', trial: (ts.saf ??= freshSaf(nd)), sciRate: r.sci, expRate: r.exp, flopDay: r.flop,
      onResult: () => {
        out.push(d);
        onResult?.();
        ts.saf = freshSaf(nd);
      },
    });
  }
  return out;
}

// ───────────────────────────── 1. pacing: the stepper does what the rates say ─────────────────────────────
// The agendas.ts contract says the first result arrives after T₁ at reference inputs; stepTest adds the science and the
// experiment rate (each 1/30 of T₁ months a day at reference), so the first result comes at about T₁/2 (design/bal/
// SAFETY-UNIFY.md line 37 noted it). Whether the contract or the stepper is right is the designer's call.
KNOWN['E1 reference inputs (serious staffing, SAF_RE_ASK engineers, reference compute at day-0 compute): first result after T₁ (±2%), every line'] = 'OPEN.md § Safety: Safety line pacing: the first result at reference inputs comes at ≈ T₁/2, not the documented T₁ (stepTest sums the science and experiment rates)';
{
  const rows: string[] = [];
  let worst = 0;
  let nLines = 0;
  for (const ag of AGENDA_IDS) {
    const { s, id } = lab(ag);
    const r = lineRates(s, id, safAllocation(s, id));
    // The first result is the test's work ÷ the summed daily rates; the stepper is walked day by day on the two shortest lines (cost).
    const want = AGENDA_BY_ID[ag].T1 / (r.sci + r.exp);
    const T = 30 * AGENDA_BY_ID[ag].T1;
    worst = Math.max(worst, Math.abs(want / T - 1));
    const days = ['AG18', 'AG02'].includes(ag) ? results(s, id, 1) : [Math.ceil(want)];
    if (['AG18', 'AG02'].includes(ag)) check(Math.abs(days[0] - want) <= 1.01, `E1 ${ag}: first result day = T₁ ÷ (science + experiment rate) (the stepper does what lineRates says)`, `${days[0]} d vs ${want.toFixed(1)}`);
    nLines++;
    if (['AG18', 'AG02', 'AG01', 'AG12'].includes(ag)) rows.push(`${ag} T₁ ${AGENDA_BY_ID[ag].T1} mo: first ${days[0]} d (c ${r.c.toFixed(2)}, ℓ ${r.l.toFixed(2)}, X ${r.X.toFixed(2)})`);
  }
  check(nLines >= 10, 'E1 every agenda line is covered', `${nLines} lines`);
  console.log(`      ${rows.join('\n      ')}`);
  check(worst <= 0.02, 'E1 reference inputs (serious staffing, SAF_RE_ASK engineers, reference compute at day-0 compute): first result after T₁ (±2%), every line', `worst ${(worst * 100).toFixed(1)}%`);
  // Readouts equal effects: the ETA of a fresh project (believed inputs) is the days the stepper takes, and the cycle is
  // the ETA (no stages: one test after another).
  const { s, id } = lab('AG08');
  const eta = lineEtaDays(s, id);
  const d = results(s, id, 2);
  check(Math.abs(eta - d[0]) / d[0] < 0.1 && Math.abs(lineCycleDays(s, id) - eta) < 1e-6 && Math.abs(d[1] - 2 * d[0]) <= 2, 'E1 readouts: ETA of a fresh project = days to the first result, the steady cycle = the ETA (a result follows every test)', `ETA ${eta.toFixed(1)} d, results at ${d.join(', ')} d`);
}

// ───────────────────────────── 2. engineers and compute speed the experiments ─────────────────────────────
{
  const X = (o: { re: number; c: number }) => {
    const { s, id } = lab('AG02', o);
    return lineRates(s, id, safAllocation(s, id)).X;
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
  results(u, uid, 0, 1);
  resetSafAllocation(u);
  const after = safetyRe(u);
  check(before.experiments === 0 && after.experiments >= REF_RE_HEADS - 1e-9 && Math.abs(after.experiments - before.experiments - (before.idle - after.idle)) < 1e-9 && after.idle < before.idle, 'E1 a project in experiments takes at least SAF_RE_ASK engineers, all from the idle engineers one for one (none while it ideates; L6: the surplus joins)', `idle ${before.idle} → ${after.idle}, on experiments ${after.experiments.toFixed(0)} (ask ${REF_RE_HEADS})`);
  // Science capacity speeds ideation as √capacity (λ = 0.5 in ai2027).
  const { s: a, id: aid } = lab('AG07', { cap: 1 });
  const { s: b, id: bid } = lab('AG07', { cap: 4 });
  const ri = lineRates(b, bid, safAllocation(b, bid)).sci / lineRates(a, aid, safAllocation(a, aid)).sci;
  check(Math.abs(ri - Math.pow(4, a.hidden.timeline.prod.lam)) < 1e-6, 'E1 ideation runs at (capacity ÷ SERIOUS_CAP)^λ × taste, as capability projects', `×${ri.toFixed(3)} for 4× capacity`);
}

// 3. (taste lowering the belief noise) removed with the candidate pool (RD-R02b).

// ───────────────────────────── 4. result types follow the hidden efficacy ─────────────────────────────
{
  // The stages decide when a result comes, never its type: at the same state and day the result is the draw fireFinding
  // makes without the stages (as before E1), so the distribution at reference inputs is unchanged.
  let same = 0;
  const N = 36; // 12 seeds per efficacy third × 3 results: the odds gap (61% vs 92% at 150 seeds) is ≫ the binomial spread (~7 points)
  const byE: { e: number; tech: number; dead: number }[] = [];
  const counts: Partial<Record<FindingType, number>> = {};
  for (let seed = 1; seed <= N; seed++) {
    const { s, id } = lab('AG08', { seed });
    const snap = serialize(s);
    const copy = deserialize(snap);
    const direct = fireFinding(copy, makeCtx(copy), 'AG08', id)?.trueType;
    const staged: (FindingType | undefined)[] = [];
    const ctx = makeCtx(s);
    results(s, id, 3, 4000, () => { staged.push(fireFinding(s, ctx, 'AG08', id)?.trueType); });
    if (staged[0] === direct) same++;
    for (const t of staged) if (t) counts[t] = (counts[t] ?? 0) + 1;
    byE.push({ e: trueEfficacy(s, 'AG08'), tech: staged.filter((t) => t === 'TECH').length, dead: staged.filter((t) => t === 'DEAD').length });
  }
  check(same === N, 'E1 the staged result is the type fireFinding draws at the same state (types unchanged by the stages)', `${same}/${N}; first three results: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  byE.sort((a, b) => a.e - b.e);
  const odds = (xs: typeof byE) => { const t = xs.reduce((a, x) => a + x.tech, 0); const d = xs.reduce((a, x) => a + x.dead, 0); return t / Math.max(1, t + d); };
  const lo = odds(byE.slice(0, N / 3));
  const hi = odds(byE.slice((2 * N) / 3));
  check(hi > lo + 0.2, 'E1 working results outnumber dead ends more on lines with higher hidden efficacy', `working ÷ (working + dead end) ${(lo * 100).toFixed(0)}% (low-e third) vs ${(hi * 100).toFixed(0)}% (high-e third)`);
}

// ───────────────────────────── 5. AI labour enters through the same effective-labour input ─────────────────────────────
{
  const { s, id } = lab('AG08', { re: 0.5, cap: 0.5 });
  const r0 = lineRates(s, id, safAllocation(s, id));
  // Stub (E2): a safety model with high SAF coverage, Trusted to AI 0.5 and a fleet.
  strong(s);
  s.player.policies.trustedToAI = 0.5;
  setSafetyAgents(s.player.split, 0.3);
  for (let i = 0; i < 4; i++) { resetSafAllocation(s); s.player.split.safety *= (AGENDA_BY_ID.AG08.computeRef * 1e6) / Math.max(1e-9, linePoolH100e(s)); }
  resetSafAllocation(s);
  const m = lineLabourMult(s, 'AG08');
  const r1 = lineRates(s, id, safAllocation(s, id));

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
  const d0 = results(s, id, 1)[0];
  const { s: a, id: aid } = aiLab('AG08', { t: 0.5, pkg: 0.2, re: 1, cap: 1 });
  const la = lineLabour(a, 'AG08');
  const sl = safetyLabour(a);
  const da = results(a, aid, 1)[0];
  check(l0.exp === 1 && l0.ideas === 1 && l0.aiShare === 0 && Math.abs(q0 - 1) < 1e-12, "E2 start: Trusted to AI 0 (the default) gives no AI labour and no AI taste, so E1's T₁ pacing is unchanged", `m ${l0.exp}/${l0.ideas}, taste ${q0.toFixed(4)}`);
  // "Adds little" thresholds m_exp < 1.2, m_ideas < 1.05 [D] (M9 re-baseline, lead decision; were 1.1 / 1.01): F4's
  // ai2027 refit raised sd_SC (AI research taste at SC) 0.5 → 1.25 and sdAIOf is anchored at sd_SC, so the start model's
  // AI taste is 0.75 SD higher and its (still few per cent) SAF coverage counts for a little more: m 1.133 / 1.028 on
  // the merged head. The first result still moves by under 4%.
  check(la.exp < 1.2 && la.ideas < 1.05 && Math.abs(da / d0 - 1) < 0.04,'E2 start: the start model handed half the work adds little (SAF coverage a few per cent)', `SAF_EXP a ${(sl.exp.fit.a * 100).toFixed(1)}%, SAF_IDEAS a ${(sl.ideas.fit.a * 100).toFixed(2)}%; m ${la.exp.toFixed(3)} / ${la.ideas.toFixed(4)}; first result ${d0} → ${da} d`);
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
  const r = lineRates(s, id, safAllocation(s, id));
  const { s: b, id: bid } = aiLab('AG08', { t: 0 });
  const rb = lineRates(b, bid, safAllocation(b, bid));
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
    alignOf(s, v.id).uModes = [];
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
  results(s, id, 1);
  const back = deserialize(serialize(s));
  check(JSON.stringify(back.player.tree[id].saf) === JSON.stringify(s.player.tree[id].saf), 'E1 line project state round-trips through save');
}

finish('safetyresearch');
