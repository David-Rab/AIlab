// Model v3 D5 environment suites (design/MODEL-V3.md §4.3, §11.2; src/engine/v2/models/suites.ts). Owner: WS1.
// Cost: no sim (one newGame per start type, cloned; suite work finished by completeSuiteWork, no waiting days); tier quick.
//   One suite per RL family: fidelity scales that family's RL ceiling A_f, exploitability feeds S2 for the RL compute
//   spent on the family. The start suites give the reference RL gain and S2 ≈ V1's (leader = the old hardened graders,
//   the spinout = cheap); higher fidelity raises that family's gain (others only via transfer); higher exploitability
//   raises S2; building and hardening cost team-weeks and cash (hardening with diminishing returns); a family with no
//   suite cannot be focused; a run freezes its suites at launch.
// Model v3 D9: P12 (long-horizon human demos) delivers expert data into the long-tasks suite at the expert-data price;
//   its fidelity raises that family's RL gain, AGENCY and the horizon; the old flat flags are gone.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RL_BUDGET, REFERENCE_POST, RL_REF_GAIN } from '../../src/data/v2/runDesign';
import { EXPERT_START_T, EXPLOIT_START, DEMO_BUILD, SUITE_BUILD, SUITE_HARDEN } from '../../src/data/v2/suites';
import { POSITION_BY_ID } from '../../src/data/v2/starts';
const EXPLOIT_CHEAP = Object.fromEntries((Object.keys(EXPLOIT_START) as RLFamily[]).map((f) => [f, EXPLOIT_START[f] * POSITION_BY_ID.talent.exploitMult])) as Record<RLFamily, number>; // RD-T07: the spinout's raw (unhardened) rates

import { H50_PER_OOM } from '../../src/data/v2/workTypes';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize, serialize } from '../../src/engine/v2/core/save';
import { refPlay } from '../../src/engine/v2/bots/ref';
import { engine } from '../../src/engine/v2';
import { unbuiltSuites } from '../../src/engine/v2/models/suitesPreview';
import { upkeepLines } from '../../src/engine/v2/departments/build';
import { rlFamiliesAvailable, rlGains } from '../../src/engine/v2/models/effective';
import { rlWeights } from '../../src/engine/v2/core/traitInputs';
import { planRun, playerRlWeights } from '../../src/engine/v2/models/runs';
import {
  S2_PER_EXPLOIT, completeSuiteWork, fidelityOf, suiteExpertT, tasksOf, suiteExploitMap, suiteFamilies, suiteFidMap, suiteFidelity, suiteOf, suiteWorkCost, unbuiltSuiteFamilies,
} from '../../src/engine/v2/models/suites';
import { postSignals } from '../../src/engine/v2/safety/traits';
import { optimisationPressure } from '../../src/engine/v2/core/traitGraph';
import type { GameStateV2, LabKindId, PostDesign, RLFamily } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
// One newGame per start type, cloned per case (TESTING.md section 2).
const protos: Partial<Record<LabKindId, GameStateV2>> = {};
const game = (labKind: LabKindId = 'leader'): GameStateV2 => structuredClone(protos[labKind] ??= newGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed: 2027, labKind, tutorial: false })));
/** The engineers finish a queued suite item (its mechanism: completeSuiteWork). Waiting for them is no part of what is tested: a new
 *  game's engineers are all on upkeep (see the report), and 60 days of unmet upkeep also decay the suites' tasks (suites.ts decaySuites). */
const finishWork = (s: GameStateV2, ref: string) => {
  const q = s.player.build.queue;
  const i = q.findIndex((it) => it.kind === 'suite' && it.ref === ref);
  if (i >= 0) q.splice(i, 1);
  completeSuiteWork(s, makeCtx(s), ref);
  return i >= 0;
};
const post = (o: Partial<PostDesign> = {}): PostDesign => ({ ...REFERENCE_POST, methods: [], ...o });
/** The expert data a family's suite holds (T4: on the suite, EnvSuite.expertT), or undefined without a suite. */
const expert = (s: GameStateV2, f: RLFamily) => (suiteOf(s, f) ? { tokensT: suiteExpertT(s, f) } : undefined);
const F0 = 3e26;
const START_FAMS = rlFamiliesAvailable(() => false);
const wBroad = rlWeights('broad', START_FAMS);

// ---------- start suites ----------
const s0 = game();
check(suiteFamilies(s0).join(',') === START_FAMS.join(',') && !suiteOf(s0, 'computerUse'),
  'start: one suite per start RL family (computer use has none until P06)', suiteFamilies(s0).join(', '));
check(START_FAMS.every((f) => near(suiteFidelity(s0, f), 1, 1e-12) && near(expert(s0, f)?.tokensT ?? 0, EXPERT_START_T, 1e-15)),
  'start: every suite holds the start expert data (D1\'s expert asset, q 3) at fidelity 1', `${EXPERT_START_T}T per family`);
check(START_FAMS.every((f) => suiteOf(s0, f)!.exploit === EXPLOIT_START[f]), 'start: the leader\'s suites are hardened (0.4 × cheap)',
  START_FAMS.map((f) => `${f} ${(EXPLOIT_START[f] * 100).toFixed(1)}%`).join(', '));

// ---------- reference RL gain (fidelity 1 = V1) ----------
const refNoFid = rlGains(F0, RL_BUDGET.standard * F0, wBroad, 0);
const refFid = rlGains(F0, RL_BUDGET.standard * F0, wBroad, 0, 0, suiteFidMap(s0));
check(refFid.general === refNoFid.general && near(refFid.general, RL_REF_GAIN, 0.005), 'start suites reproduce V1\'s reference RL gain (standard, broad) exactly',
  `${refFid.general.toFixed(4)} OOM (V1 ${refNoFid.general.toFixed(4)})`);
const vb = s0.player.models.versions[0].build!;
const v0NoFid = rlGains(vb.flopPre, vb.rlFlop, vb.rlW, vb.eRL, vb.aRL ?? 0).general;
const plan0 = planRun(s0, { kind: 'post', baseId: 'B0', post: post() }).g.rl!;
const vbP = planRun(s0, { kind: 'post', baseId: 'B0', post: post() });
check(Object.values(vb.rlFid ?? {}).every((x) => x === 1) && vb.dgRL === v0NoFid && !!vbP.g.rl,
  'start: V0 is built on fidelity-1 suites (its RL gain is V1\'s)', `V0 ΔG_RL ${vb.dgRL.toFixed(4)} OOM; a reference post-train today ${plan0.general.toFixed(4)} OOM`);

// ---------- reference S2 (exploitability at the start = V1's hardened graders) ----------
const s2 = (s: GameStateV2, o: Partial<PostDesign> = {}) => postSignals(s, post(o)).S2;
// STALE-PIN re-derived: S2 is now the sourced per-family exploitability (data/v2/suites.ts: SWE 0.18, ML research 0.12, math 0.06, the
// rest 0.01) x S2_PER_EXPLOIT 5.5 x the RL shares, which that file documents as "a broad run on the start suites reads 0.36"
// (V1's 0.6 x 0.6): 0.3575 here. So the broad reference is V1's 0.36 within the anchors' rounding (0.005), and each start's S2 is
// its position's exploitMult (data/v2/starts.ts) times that.
const sWant = (mult: number) => S2_PER_EXPLOIT * START_FAMS.reduce((a, f) => a + (wBroad[f] ?? 0) * EXPLOIT_START[f] * mult, 0);
check(near(s2(s0), sWant(1), 1e-9) && near(s2(s0), 0.36, 0.005), 'start suites: the reference S2 (standard, broad, hardened graders) is the exploitability formula, ≈ V1\'s 0.36', s2(s0).toFixed(4));
const starts = { safety: game('safety'), bigtech: game('bigtech'), breakaway: game('breakaway') };
check(near(s2(starts.safety), s2(s0), 1e-9) && near(s2(starts.bigtech), s2(s0), 1e-9) && near(s2(starts.breakaway), sWant(POSITION_BY_ID.talent.exploitMult), 1e-9) && s2(starts.breakaway) > 2 * s2(s0),
  'follower starts by their start tables: the safety-first contender and big tech hardened like the leader, the breakaway on cheap graders (× exploitMult)',
  `${s2(starts.safety).toFixed(3)} / ${s2(starts.bigtech).toFixed(3)} / ${s2(starts.breakaway).toFixed(3)}`);
check(near(s2(s0, { rlBudget: 'light' }), s2(s0) * optimisationPressure(RL_BUDGET.light), 1e-9) && near(s2(s0, { rlBudget: 'heavy' }), s2(s0) * optimisationPressure(RL_BUDGET.heavy), 1e-9)
  && s2(s0, { rlBudget: 'light' }) < s2(s0) && s2(s0) < s2(s0, { rlBudget: 'heavy' }),
  'the RL budget scales S2 by the optimisation pressure p(ρ) (model v3 E3: Gao\'s log form in ρ): light < standard < heavy',
  `${s2(s0, { rlBudget: 'light' }).toFixed(3)} / ${s2(s0).toFixed(3)} / ${s2(s0, { rlBudget: 'heavy' }).toFixed(3)}`);
const wSwe = rlWeights(['swe'], START_FAMS);
const wantSwe = S2_PER_EXPLOIT * START_FAMS.reduce((a, f) => a + (wSwe[f] ?? 0) * EXPLOIT_START[f], 0);
check(near(s2(s0, { rlFocus: ['swe'] }), wantSwe, 1e-9), 'S2 = S2_PER_EXPLOIT × Σ_f RL share_f × exploitability_f (a SWE focus: 70% of the RL compute on the most hackable suite)',
  `${s2(s0, { rlFocus: ['swe'] }).toFixed(3)} (κ ${S2_PER_EXPLOIT.toFixed(3)}; V1 gave 0.36 for any SWE focus)`);

// ---------- fidelity: that family's gain, others only via transfer ----------
const fidSwe = { ...suiteFidMap(s0), swe: 1.25 };
const hi = rlGains(F0, RL_BUDGET.standard * F0, wBroad, 0, 0, fidSwe);
const dCode = hi.perDomain.CODE - refFid.perDomain.CODE;
const dRsch = hi.perDomain.RSCH - refFid.perDomain.RSCH;
const dBio = hi.perDomain.BIO - refFid.perDomain.BIO;
check((hi.perFamily.swe ?? 0) > (refFid.perFamily.swe ?? 0) && START_FAMS.filter((f) => f !== 'swe').every((f) => hi.perFamily[f] === refFid.perFamily[f]),
  'fidelity: a better SWE suite raises the SWE family\'s gain and no other family\'s', `swe ${refFid.perFamily.swe!.toFixed(3)} → ${hi.perFamily.swe!.toFixed(3)} OOM`);
check(dCode > dRsch && dRsch > dBio && dBio > 0, 'fidelity: domains gain through transfer only (CODE same > RSCH adjacent > BIO far > 0)',
  `ΔCODE ${dCode.toFixed(4)}, ΔRSCH ${dRsch.toFixed(4)}, ΔBIO ${dBio.toFixed(4)} OOM`);
const focus = rlWeights(['swe'], START_FAMS);
const capHi = rlGains(F0, 100 * F0, focus, 0, 0.3, fidSwe);
check(capHi.perDomain.CODE <= 1.25 * capHi.ceiling + 1e-9 && capHi.perDomain.CODE > rlGains(F0, 100 * F0, focus, 0, 0.3).perDomain.CODE,
  'fidelity scales the ceiling with the RL-ceiling stack: A_f = fid_f · (A_base + a_RL), bounded', `CODE at 100× ρ ${capHi.perDomain.CODE.toFixed(3)} ≤ 1.25 × ${capHi.ceiling.toFixed(2)}`);

// ---------- exploitability raises S2 on that family's compute ----------
const sx = game();
const before = { broad: s2(sx), swe: s2(sx, { rlFocus: ['swe'] }), math: s2(sx, { rlFocus: ['math'] }) };
sx.player.suites.swe!.exploit = EXPLOIT_CHEAP.swe;
const after = { broad: s2(sx), swe: s2(sx, { rlFocus: ['swe'] }), math: s2(sx, { rlFocus: ['math'] }) };
check(after.broad > before.broad && after.swe - before.swe > after.math - before.math && after.math - before.math > 0,
  'exploitability: a more hackable SWE suite raises S2, most when the RL compute goes to SWE',
  `broad ${before.broad.toFixed(3)} → ${after.broad.toFixed(3)}, SWE focus ${before.swe.toFixed(3)} → ${after.swe.toFixed(3)}, math focus ${before.math.toFixed(3)} → ${after.math.toFixed(3)}`);

// ---------- hardening: team-weeks and cash, diminishing returns ----------
const sh = game();
const cost = suiteWorkCost(sh, 'swe', 'harden');
const cash0 = sh.player.finance.cash;
const x0 = sh.player.suites.swe!.exploit;
const e1 = act(sh, 'suite.harden', { family: 'swe' });
const item = sh.player.build.queue.find((it) => it.kind === 'suite');
check(!e1 && !!item && near(item.needTW, SUITE_HARDEN.tw, 1e-9) && near(cash0 - sh.player.finance.cash, cost.cashB, 1e-9) && sh.player.suites.swe!.exploit === x0,
  'hardening: queues engineers\' team-weeks and pays cash for red-teamers; nothing changes until it is built', `${cost.tw} team-weeks, $${(cost.cashB * 1000).toFixed(0)}M ${e1 ?? ''}`);
check(act(sh, 'suite.harden', { family: 'swe' }) !== undefined, 'hardening: one pass per suite at a time');
const queued1 = finishWork(sh, 'swe:harden');
const x1 = sh.player.suites.swe!.exploit;
check(queued1 && !sh.player.build.queue.some((it) => it.kind === 'suite') && x1 < x0 && sh.player.suites.swe!.hardenings === 1, 'hardening: once built, exploitability falls',
  `${(x0 * 100).toFixed(2)}% → ${(x1 * 100).toFixed(2)}%`);
check(!act(sh, 'suite.harden', { family: 'swe' }), 'hardening: a second pass can be queued once the first is built');
finishWork(sh, 'swe:harden');
const x2 = sh.player.suites.swe!.exploit;
check(x2 < x1 && x0 - x1 > x1 - x2 && x2 > SUITE_HARDEN.floorFrac * EXPLOIT_START.swe, 'hardening: diminishing returns (each pass removes less, never below the floor)',
  `Δ ${((x0 - x1) * 100).toFixed(2)} then ${((x1 - x2) * 100).toFixed(2)} pp; floor ${(SUITE_HARDEN.floorFrac * EXPLOIT_START.swe * 100).toFixed(2)}%`);
check(sh.player.suites.math!.exploit === EXPLOIT_START.math, 'hardening one suite leaves the others');

// ---------- building: expert data and fidelity ----------
const sb = game();
const bc = suiteWorkCost(sb, 'math', 'build');
const cashB0 = sb.player.finance.cash;
check(!act(sb, 'suite.build', { family: 'math' }) && near(cashB0 - sb.player.finance.cash, bc.cashB, 1e-9) && bc.tw > 0,
  'building: pays cash for expert data and queues team-weeks', `$${(bc.cashB * 1000).toFixed(0)}M for ${bc.tokensT}T, ${bc.tw} team-weeks`);
const queuedB = finishWork(sb, 'math:build');
const fid1 = suiteFidelity(sb, 'math');
check(queuedB && near(expert(sb, 'math')!.tokensT, EXPERT_START_T + SUITE_BUILD.tokensT, 1e-15) && fid1 > 1 && suiteFidelity(sb, 'swe') === 1,
  'building: the expert data joins the family\'s expert asset and its fidelity rises (that suite only)', `math fidelity 1 → ${fid1.toFixed(3)}`);
check(fidelityOf(tasksOf(3 * EXPERT_START_T)) - fidelityOf(tasksOf(2 * EXPERT_START_T)) < fid1 - 1 && fidelityOf(1e6) <= 1.5, 'building: fidelity has diminishing returns in expert data and a ceiling');
const rlMath = planRun(sb, { kind: 'post', baseId: 'B0', post: post({ rlFocus: ['math'] }) }).g.rl!;
const rlMath0 = planRun(game(), { kind: 'post', baseId: 'B0', post: post({ rlFocus: ['math'] }) }).g.rl!;
check(rlMath.perDomain.REASON > rlMath0.perDomain.REASON, 'building: a post-train reads the better math suite (REASON gain up)', `${rlMath0.perDomain.REASON.toFixed(3)} → ${rlMath.perDomain.REASON.toFixed(3)} OOM`);

// ---------- upkeep ----------
const up = upkeepLines(s0).filter((l) => l.kind === 'suite');
check(up.length === START_FAMS.length && near(up.reduce((a, l) => a + l.tw, 0), 0.18, 1e-9), 'upkeep: every suite keeps engineers busy (6 × 0.03 team-weeks a week at the start)');

// ---------- a family with no suite cannot be focused ----------
const pc = planRun(s0, { kind: 'post', baseId: 'B0', post: post({ rlFocus: ['computerUse'] }) });
check(!!pc.reason && /environment/i.test(pc.reason), 'a family with no suite cannot be focused (computer use before P06)', pc.reason ?? '');
check(act(s0, 'suite.harden', { family: 'computerUse' }) !== undefined, 'no suite, no work on it');
check(act(s0, 'suite.build', { family: 'computerUse' }) !== undefined, 'no suite can be built before its idea (computer use needs P06)');

// ---------- RD-B03: a family unlocked later has no suite until the lab builds its first one ----------
{
  const known = (s: GameStateV2) => {
    s.player.tree.P06 = { ...(s.player.tree.P06 ?? {}), status: 'known', progress: 1 } as never;
    return s;
  };
  const su = known(game());
  const upCU = (s: GameStateV2) => upkeepLines(s).some((l) => l.kind === 'suite' && l.ref === 'computerUse');
  const focusCU = (s: GameStateV2) => planRun(s, { kind: 'post', baseId: 'B0', post: post({ rlFocus: ['computerUse'] }) }).reason;
  const wCU = (s: GameStateV2) => playerRlWeights(s, 'broad').computerUse ?? 0;
  check(!suiteOf(su, 'computerUse') && unbuiltSuiteFamilies(su).join(',') === 'computerUse' && suiteFamilies(su).join(',') === START_FAMS.join(',')
    && suiteFidelity(su, 'computerUse') === 0 && wCU(su) === 0 && !upCU(su) && !!focusCU(su) && act(su, 'suite.harden', { family: 'computerUse' }) !== undefined
    && planRun(su, { kind: 'post', baseId: 'B0', post: post() }).g.rl!.general === plan0.general,
    'RD-B03: with P06 known, computer use has no suite (fidelity 0): not in broad RL, cannot be a focus or hardened, no upkeep, a broad post-train unchanged',
    `focus: ${focusCU(su) ?? 'allowed'}`);
  const pv = unbuiltSuites(su, { kind: 'post', baseId: 'B0', post: post() });
  const done = deserialize(serialize(su));
  completeSuiteWork(done, makeCtx(done), 'computerUse:build');
  const rlDone = planRun(done, { kind: 'post', baseId: 'B0', post: post() }).g.rl!;
  check(near(pv[0].build.after.rl!.general, rlDone.general, 1e-12) && rlDone.general !== plan0.general,
    'RD-B03: the first build\'s preview equals the planned run with the suite built today', `${plan0.general.toFixed(4)} → ${rlDone.general.toFixed(4)} OOM`);
  const cash0 = su.player.finance.cash;
  const bc = suiteWorkCost(su, 'computerUse', 'build');
  const e = act(su, 'suite.build', { family: 'computerUse' });
  check(!e && pv.length === 1 && !pv[0].build.block && pv[0].build.effect.fid[0] === 0 && near(pv[0].build.effect.fid[1], 1, 1e-12)
    && near(cash0 - su.player.finance.cash, bc.cashB, 1e-9) && su.player.build.queue.some((it) => it.kind === 'suite' && it.ref === 'computerUse:build')
    && !suiteOf(su, 'computerUse') && wCU(su) === 0 && !upCU(su),
    'RD-B03: "Build suite" on computer use is paid when queued (fidelity none → 1.00); until it is built there is still no suite',
    `${e ?? ''} $${(bc.cashB * 1000).toFixed(0)}M, ${bc.tw} team-weeks; preview RL ΔG ${pv[0].build.before.rl?.general.toFixed(3)} → ${pv[0].build.after.rl?.general.toFixed(3)} OOM`);
  finishWork(su, 'computerUse:build');
  const x = suiteOf(su, 'computerUse');
  const rl1 = planRun(su, { kind: 'post', baseId: 'B0', post: post() }).g.rl!;
  check(!!x && x.builds === 1 && x.exploit === EXPLOIT_START.computerUse && near(expert(su, 'computerUse')?.tokensT ?? 0, SUITE_BUILD.tokensT, 1e-15)
    && near(suiteFidelity(su, 'computerUse'), 1, 1e-12) && near(wCU(su), 1 / (START_FAMS.length + 1), 1e-12) && upCU(su) && !focusCU(su)
    && (rl1.perFamily.computerUse ?? 0) > 0 && (pv[0].build.after.rl!.perFamily.computerUse ?? 0) > 0 && !pv[0].build.before.rl!.perFamily.computerUse,
    'RD-B03: once built, computer use has a fidelity-1 suite (start exploitability): in broad RL, a focus, on upkeep (as the build preview showed)',
    `broad share ${(wCU(su) * 100).toFixed(1)}%, RL ΔG ${plan0.general.toFixed(3)} → ${rl1.general.toFixed(3)} OOM`);
  // RefBot builds it as soon as the idea is known, once.
  const sr = known(game());
  refPlay(sr, engine);
  refPlay(sr, engine);
  check(sr.player.build.queue.filter((it) => it.kind === 'suite' && it.ref === 'computerUse:build').length === 1,
    'RD-B03: RefBot queues the first computer-use suite build when P06 is known (once)');
}

// ---------- a run freezes its suites at launch ----------
const sr = game();
sr.player.finance.cash = 1e3;
act(sr, 'launchPost', { baseId: 'B0', poolShare: 0.5 });
const run = sr.player.models.runs[sr.player.models.runs.length - 1];
const frozen = postSignals(sr, run.post!, run.recipe?.exploit).S2;
sr.player.suites.swe!.exploit = EXPLOIT_CHEAP.swe;
check(!!run.recipe?.fid && !!run.recipe?.exploit && near(postSignals(sr, run.post!, run.recipe.exploit).S2, frozen, 1e-12) && postSignals(sr, run.post!).S2 > frozen,
  'a post-training run freezes its suites\' fidelity and exploitability at launch', `S2 frozen ${frozen.toFixed(3)} vs today ${postSignals(sr, run.post!).S2.toFixed(3)}`);

// ---------- RD-T06: P12 unlocks the long-tasks demonstrations build (expert data in the suite, paid by the build) ----------
{
  const a = game();
  const b = game();
  b.player.tree.P12 = { status: 'known', progress: 1, attempts: 1 } as never;
  b.player.finance.cash = 100;
  check(!act(b, 'suite.build', { family: 'longHorizon', demos: true }), 'P12: the demonstrations build can be queued once P12 is known');
  completeSuiteWork(b, makeCtx(b), 'longHorizon:build:demos');
  check(near(expert(b, 'longHorizon')!.tokensT, EXPERT_START_T + SUITE_BUILD.tokensT + DEMO_BUILD.tokensT, 1e-15) && START_FAMS.every((f) => f === 'longHorizon' || suiteFidelity(b, f) === 1),
    'P12: a demonstrations build adds 20B tokens of demos to the long-tasks suite on top of the build', `fidelity ${suiteFidelity(b, 'longHorizon').toFixed(3)}`);
  // Through the mechanism: the suite's higher fidelity raises the long-tasks family's RL ceiling, so AGENCY and the
  // time horizon (h50 ∝ 4.2^ΔG_AGENCY) rise for a post-train after adoption; no flat horizon multiplier.
  const rows: string[] = [];
  let ok = true;
  for (const focus of ['broad', ['longHorizon']] as PostDesign['rlFocus'][]) {
    const pa = planRun(a, { kind: 'post', baseId: 'B0', post: post({ rlFocus: focus }) });
    const pb = planRun(b, { kind: 'post', baseId: 'B0', post: post({ rlFocus: focus }) });
    const dA = (pb.g.gD?.AGENCY ?? 0) - (pa.g.gD?.AGENCY ?? 0);
    const ceilA = pa.g.rl!.perFamily.longHorizon ?? 0;
    const ceilB = pb.g.rl!.perFamily.longHorizon ?? 0;
    if (!(dA > 0) || !(ceilB > ceilA)) ok = false;
    rows.push(`${focus === 'broad' ? 'broad' : 'long-tasks focus'}: long-tasks gain ${ceilA.toFixed(3)} → ${ceilB.toFixed(3)}, AGENCY +${dA.toFixed(3)} OOM (horizon ×${Math.pow(H50_PER_OOM, dA).toFixed(2)})`);
  }
  check(ok, 'P12: the demos raise the long-tasks RL gain and AGENCY (and so the horizon) through the suite, not a flat multiplier', rows.join('; '));
}

// ---------- saves (UB-3: no save migrations since the break) ----------
const day400 = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
check(suiteFamilies(day400).length >= START_FAMS.length && START_FAMS.every((f) => !!expert(day400, f)) && near(suiteExploitMap(day400).swe ?? 0, EXPLOIT_START.swe, 1e-12),
  'save: the day-400 fixture has its start suites and their expert data (start exploitability)', suiteFamilies(day400).join(', '));

finish('suites');
