// WS2 acceptance tests S1–S6 (V2-SPEC §8.3) plus safety-state hygiene. Owner: WS2. Tier: quick (--smoke) and full.
//
// Constructed cases only (TESTING.md §0): S1 agenda draws, S2/S3 formulas, S5 mechanism (neuralese deepens the lag, on the
// day-900 fixture), the S5 sabotage pair, S6, B3, SAFMECH, and S4's direction check (paired arms from the day-400 fixture).
// The played S4/S5 targets (RefBot / safe-only P_mis at ASI, Mixed sight limit, half staffing) and the RefBot-game rates
// moved to scripts/v2/calreport/safety.ts, the calibration report.
// H2 (safety inputs): the snapshot equals the direct reads and each owner's log (runs, evaluations, adopted results) is
// delivered exactly once through safety's cursors. H10 (training results): a finished run's log entry sets the new version's
// traits on safety's step (as the run itself would), once; one ticked day with probes at every system boundary shows no
// released version without traits (~2 s). H8 (reading rule): σ ∝ 1/√depth, release / monitor / deep-look occasions, latent reasoning, no
// reading from research results, the heavy-training deep-look record (constructed on new games, ~2 s). Cost: ~10 s of constructed cases plus the S4 direction check (2 × 120 days ≈ 10 s); no cached game. `--smoke` changes nothing.
// games to SAR; M11: 20 + 2 × 80), which the full tier skips to stay ≲ 20 min wall; the merge wave runs it once.
import { AGENDA_IDS } from '../../src/data/v2/agendas';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx } from '../../src/engine/v2/core/loop';
import { expectedObservation, familyDetection, familyPenalty, read, readingSigma, runtimeMonitoring, takeReading } from '../../src/engine/v2/safety/detection';
import { safetyResearchSystem } from '../../src/engine/v2/safety/agendas';
import { watchStrength } from '../../src/engine/v2/safety/acts';
import { versionOom } from '../../src/engine/v2/safety/oversight';
import { applyRunToTraits } from '../../src/engine/v2/safety/traits';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../src/data/v2/traits';
import { fireFinding } from '../../src/engine/v2/safety/findings';
import { goodhartTrain } from '../../src/engine/v2/safety/traits';
import { safetyAgentVersion, safetyFleet, trustedShare } from '../../src/engine/v2/safety/agents';
import { lineLabour, resetSafAllocation } from '../../src/engine/v2/safety/lineProjects';
import { openInvestigation } from '../../src/engine/v2/safety/investigations';
import { sampleHidden } from '../../src/engine/v2/world/hidden';
import { Rng } from '../../src/engine/rng';
import type { EngineSystem, GameStateV2, TraitId, TrainingRun } from '../../src/engine/v2/types';
import { check, finish, FIXTURE_DIR, setSafetyAgents } from './lib';
import { readAdoptedResults } from '../../src/engine/v2/safety/covert';
import { TRUTH } from '../../src/engine/v2/safety/safetyView';
import { markRead, safetyInputs } from '../../src/engine/v2/safety/inputs';
import { staffLanesOf } from '../../src/engine/v2/departments/staffLanes';
import { safetyLabour, workContext } from '../../src/engine/v2/departments/workfit';
import { runEvalSuite } from '../../src/engine/v2/models/benchmarks';
import { launchRun, logFinishedRun, runsSystem } from '../../src/engine/v2/models/runs';
import { frameworkOf } from '../../src/engine/v2/safety/framework';
import { versionById } from '../../src/engine/v2/models/labs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from '../../src/engine/v2/core/save';
import { sightLimit, trueSightLimit } from '../../src/engine/v2/safety/sightLimit';
import { internalVersion } from '../../src/engine/v2/models/labs';
// SR-11: the sight limit in the shape these analyses read (U = sight limit, margin = sight limit − level).
const understandingBand = (s: GameStateV2) => { const r = sightLimit(s); return { U: r.L, lo: r.lo, hi: r.hi }; };
import { sarRead } from './safety-emu';
import { refAct, refDecide, REF_PLAY, type RefPlayOpts } from '../../src/engine/v2/bots/ref';
import { resolve, tick } from '../../src/engine/v2/core/loop';
import { EVENT_BY_ID } from '../../src/engine/v2/core/registry';
import { engine } from '../../src/engine/v2/index';
import { pMis } from '../../src/engine/v2/safety/traits';
import { misalignment } from '../../src/engine/v2/core/traitGraph';
import { ACTS } from '../../src/data/v2/danger';
import { flagNum } from '../../src/engine/v2/safety/common';
import { alignOf, aligned } from '../../src/engine/v2/safety/align';
import { coverageOf, familyOf, instruments } from '../../src/engine/v2/safety/instruments';
import { publishedResult } from '../../src/engine/v2/safety/items';


// S1 (M2 spec decision): R14's Beta priors alone put ≈ 3.94 agendas above e = 0.6 per world; the loading spread was cut
// by a quarter (§3.5.2) and the target widened to 2–4.5.
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

// ───────────────────────────── S1: agenda efficacy draws ─────────────────────────────
{
  const N = 1000;
  let hi = 0;
  let lo = 0;
  const setup = defaultSetupV2({ seed: 0, world: 'tl-central', alignment: 'sampled' });
  for (let i = 0; i < N; i++) {
    const h = sampleHidden(new Rng(1000 + i), { ...setup, seed: 1000 + i });
    for (const a of AGENDA_IDS) {
      const e = h.agendaEfficacy[a];
      if (e > 0.6) hi++;
      if (e < 0.2) lo++;
    }
  }
  const mh = hi / N;
  const ml = lo / N;
  check(mh >= 2 && mh <= 4.5, 'S1 agendas with e > 0.6 per world: 2–4.5 (mean of 1,000 worlds)', mh.toFixed(2));
  check(ml >= 4 && ml <= 6, 'S1 agendas with e < 0.2 per world: 4–6 (mean of 1,000 worlds)', ml.toFixed(2));
}

// ───────────────────────────── S2: retrain-against masks ─────────────────────────────
{
  let okVis = 0;
  let okTrue = 0;
  const visDrops: number[] = [];
  const trueDrops: number[] = [];
  const cases: [string, TraitId][] = [['T-PROP', 'RH'], ['T-PROBE', 'SCHEME'], ['T-COTMON', 'CONCEAL']];
  let n = 0;
  for (let seed = 1; seed <= 8; seed++) { // 8 worlds × 3 cases: a formula range check
    for (const [tech, trait] of cases) {
      const s = newGame(defaultSetupV2({ seed, alignment: 'medium' }));
      const v = s.player.models.versions[0];
      alignOf(s, v.id).uModes = [];
      alignOf(s, v.id).traitsTrue[trait] = 0.5;
      const ctx = makeCtx(s);
      const fam = familyOf({ id: tech });
      const vis0 = expectedObservation(s, aligned(s, v), trait, fam);
      if (vis0 < 1e-6) continue; // e.g. COT monitors are blind in worlds where λ2_eff ≤ −1
      const x0 = alignOf(s, v.id).traitsTrue[trait];
      goodhartTrain(s, ctx.rng('safety'), v, tech, [trait]); // SR-14b: the train-against method's mechanism (no longer a response)
      const vd = 1 - expectedObservation(s, aligned(s, v), trait, fam) / vis0;
      const td = 1 - alignOf(s, v.id).traitsTrue[trait] / x0;
      visDrops.push(vd);
      trueDrops.push(td);
      if (vd >= 0.7 - 1e-9 && vd <= 0.9 + 1e-9) okVis++;
      if (td >= 0.2 - 1e-9 && td <= 0.4 + 1e-9) okTrue++;
      n++;
    }
  }
  check(okVis === n, 'S2 retrain-against lowers the VISIBLE trait 70–90%', `${okVis}/${n}, range ${pct(Math.min(...visDrops))}–${pct(Math.max(...visDrops))}`);
  check(okTrue === n, 'S2 retrain-against lowers the TRUE trait 20–40%', `${okTrue}/${n}, range ${pct(Math.min(...trueDrops))}–${pct(Math.max(...trueDrops))}`);
}

// ───────────────────────────── S3: BB observation = true · (1 − 0.8·EA) ─────────────────────────────
{
  const s = newGame(defaultSetupV2({ seed: 3, alignment: 'medium' }));
  const v = s.player.models.versions[0];
  alignOf(s, v.id).uModes = [];
  let maxErr = 0;
  for (const ea of [0, 0.15, 0.3, 0.5, 0.8, 1]) {
    alignOf(s, v.id).traitsTrue.EA = ea;
    for (const t of ['SCHEME', 'AF', 'POWER', 'SYC', 'RH'] as TraitId[]) maxErr = Math.max(maxErr, Math.abs(familyPenalty(s, aligned(s, v), t, 'BB') - (1 - 0.8 * ea)));
  }
  check(maxErr < 1e-9, 'S3 BB penalty = 1 − 0.8·EA on behaviour traits (no masks)', `max err ${maxErr.toExponential(1)}`);
  // Statistical: mean observation ≈ true·(1 − 0.8·EA).
  alignOf(s, v.id).traitsTrue.EA = 0.4;
  alignOf(s, v.id).traitsTrue.SCHEME = 0.5;
  const rng = new Rng(99);
  const obs: number[] = [];
  for (let i = 0; i < 4000; i++) obs.push(takeReading(s, rng, 1, v, 'SCHEME', 'BB', 1, 1, 'suite'));
  const want = 0.5 * (1 - 0.8 * 0.4);
  check(Math.abs(mean(obs) - want) < 0.01, 'S3 mean BB observation of SCHEME ≈ true·(1 − 0.8·EA)', `${mean(obs).toFixed(3)} vs ${want.toFixed(3)}`);
  alignOf(s, v.id).traitsTrue.EA = 0.4;
  check(Math.abs(familyPenalty(s, aligned(s, v), 'EA', 'BB') - 1) < 1e-9, 'S3 EA itself is not EA-penalised');
}

// ───────────────────────────── S4/S5 mechanism checks (constructed; the sourced bands live in calreport/safety.ts) ─────────────────────────────
// The sourced S4 / S5 targets (RefBot P_mis at ASI, safe-only P_mis, Mixed sight limit above RefBot's, half staffing)
// are calibration: they moved to the calibration report with their games (TESTING.md §0). What stays is what can fail
// when the code is broken.
const day900 = () => deserialize(readFileSync(join(FIXTURE_DIR, 'day900.json'), 'utf8'));
{
  // S5 mechanism: opaque reasoning deepens the lag. The same state with the internal model reasoning in neuralese
  // (AI 2027's Agent-3/4): U − L, believed and true, is lower (S5R, design/archive/V3-BUILD.md "S5R").
  // The fixture's four instruments read weakly (est 0.45–0.6), so its believed detection never reaches 50% and the sight
  // limit sits at its floor 0 with or without neuralese: nothing to deepen. The constructed state gives its instruments a
  // good reading (est = truth = 0.9) so the limit is above 0 and the lag can be seen to deepen.
  const s5 = day900();
  for (const t of instruments(s5)) { t.est = 0.9; t.truth = 0.9; t.estSd = 0.02; }
  const r = sarRead(s5);
  check(r.marginLatent < r.margin && r.trueGapLatent <= r.trueGap, 'S5 mechanism: opaque (neuralese) reasoning deepens the lag (the same state: believed U − L lower, true U − L not higher)',
    `believed ${r.margin.toFixed(2)} → ${r.marginLatent.toFixed(2)}, true ${r.trueGap.toFixed(2)} → ${r.trueGapLatent.toFixed(2)}`);
}

// ───────────────────────────── S4 direction: more safety → less misalignment (paired arms) ─────────────────────────────
// The same world and seed (day-400 fixture), the same bot, 120 days under two safety allocations: RefBot's reference
// (AI 2027's alignment share of compute and its staffing) vs a safety-heavy one (40% of compute and of staff on safety,
// heavy safety post-training, faithful CoT). World noise cancels, so one world over a short stretch is enough: the
// safety-heavy arm's newest model ends with lower Mis (and P_mis). Measured 2026-11-28, Mis of the newest version, day-400
// fixture: 60 d 0.128 vs 0.121; 90 d 0.134 vs 0.121; 120 d 0.136 vs 0.079; 150 d 0.136 vs 0.032; 240 d 0.091 vs 0.026
// (reference vs heavy). The released model (bestPlayerVersion) flips with release timing, so the newest version is read.
// The day-900 fixture shows no consistent direction over 90–150 days (0.150 vs 0.147; 0.135 vs 0.148), so it is not used.
{
  const base = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
  const heavy: RefPlayOpts = { safetyShare: () => 0.4, safStaffShare: 0.4, post: () => ({ pref: 'constitution', rlBudget: 'standard', cot: 'faithful', safety: 'heavy' }) };
  const arm = (o: RefPlayOpts) => {
    const s = structuredClone(base);
    const end = s.time.day + 120;
    while (s.time.day < end && s.player.status === 'active') {
      for (const p of [...s.events.pending]) {
        const c = refDecide(s, p);
        if (resolve(s, p.instance, c)) resolve(s, p.instance, EVENT_BY_ID.get(p.id)?.defaultChoice ?? 0);
      }
      refAct(s, engine, o);
      tick(s, { skip: ['endings'] });
    }
    const v = internalVersion(s);
    const mis = v ? misalignment(alignOf(s, v.id).traitsTrue) : NaN;
    return { mis, pmis: pMis(s, mis) };
  };
  const a = arm(REF_PLAY);
  const b = arm(heavy);
  check(Number.isFinite(a.mis) && Number.isFinite(b.mis) && b.mis < a.mis && b.pmis <= a.pmis, 'S4 direction: a safety-heavy allocation ends with a less misaligned newest model than the reference allocation (paired, same world, 120 days from day 400)',
    `Mis ${b.mis.toFixed(3)} vs ${a.mis.toFixed(3)}, P_mis ${b.pmis.toFixed(4)} vs ${a.pmis.toFixed(4)}`);
}

// ──────────── S5 sabotage (M11), constructed: the act's odds on / off, and what a rigged tool does to believed vs true U ────────────
{
  // (a) The odds: the same safety lab (a safety model covering the work, all of it handed to AI, a saboteur's traits), the
  // act's rate kappa on vs x0 (what the played pair varied), 300 findings on AG08 each. On: rigged tools (FALSE findings,
  // which a lab validates into tools) and sandbagged results appear; off: none. Both arms must also produce honest tools
  // (else the on arm's count means nothing).
  const base = newGame(defaultSetupV2({ seed: 6, alignment: 'medium' }));
  const arm = (kappaMult: number) => {
    const s = JSON.parse(JSON.stringify(base)) as GameStateV2;
    const v = s.player.models.versions[0];
    alignOf(s, v.id).uModes = [];
    alignOf(s, v.id).traitsTrue.SAND = 0.5;
    alignOf(s, v.id).traitsTrue.SCHEME = 0.5;
    s.player.policies.trustedToAI = 1;
    if (v.build) v.build.dg += 6;
    setSafetyAgents(s.player.split, 0.3);
    resetSafAllocation(s);
    s.player.policies.publishSafety = 'none';
    const snap = JSON.stringify(s.player.safety);
    const flags0 = JSON.stringify(s.flags);
    const ctx = makeCtx(s);
    const k0 = ACTS.SAFSAB.kappa;
    ACTS.SAFSAB.kappa = k0 * kappaMult;
    let rigged = 0, honest = 0, sandbagged = 0;
    try {
      for (let i = 0; i < 300; i++) {
        const rec = fireFinding(s, ctx, 'AG08');
        if (rec?.trueType === 'FALSE') rigged++;
        if (rec?.trueType === 'TECH') honest++;
        sandbagged += flagNum(s, 'covert.SAFSAB.sandbagged');
        s.player.safety = JSON.parse(snap);
        s.flags = JSON.parse(flags0);
      }
    } finally { ACTS.SAFSAB.kappa = k0; }
    return { rigged, honest, sandbagged };
  };
  const on = arm(1), off = arm(0);
  check(on.honest > 0 && off.honest > 0 && on.rigged > 0 && on.sandbagged > 0 && off.rigged === 0 && off.sandbagged === 0,
    'S5 mechanism (M11): targeted sabotage leaves rigged tools and hidden dead ends (act on vs off, constructed, 300 results each)',
    `on: ${on.rigged} rigged, ${on.sandbagged} sandbagged, ${on.honest} honest tools; off: ${off.rigged} rigged, ${off.sandbagged} sandbagged, ${off.honest} honest tools`);
  // (b) A rigged tool masks (x0.5) the trait it covers (detection.ts falseMask) while the lab still believes in it: what its
  // family reads of the trait halves, the lab's believed U (beliefs only) does not move, and true U cannot rise. (Played
  // SAR states had true U 0 at the start of the sample, so believed - true U is read as the pieces: reading, belief, true U.)
  const lab = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
  const v = lab.player.models.versions.find((x) => x.id === internalVersion(lab)?.id) ?? lab.player.models.versions[0];
  alignOf(lab, v.id).traitsTrue.SCHEME = 0.5;
  alignOf(lab, v.id).uModes = [];
  const tool = instruments(lab).find((x) => coverageOf(x, 'SCHEME') > 0 && familyOf(x) !== 'BB');
  const fam = tool ? familyOf(tool) : 'BB';
  const rig = JSON.parse(JSON.stringify(lab)) as GameStateV2;
  const rigTool = tool ? rig.player.safety.items[tool.id] : undefined;
  if (rigTool) Object.assign(rigTool, { rigged: true, truth: 0 }); // as adopted from a rigged test (until R6)
  const vr = rig.player.models.versions.find((x) => x.id === v.id)!;
  const obs0 = tool ? expectedObservation(lab, aligned(lab, v), 'SCHEME', fam) : NaN;
  const obs1 = tool ? expectedObservation(rig, aligned(rig, vr), 'SCHEME', fam) : NaN;
  check(!!tool && obs0 > 0 && Math.abs(obs1 / obs0 - 0.5) < 1e-9 && sightLimit(rig).L === sightLimit(lab).L && trueSightLimit(rig).L < trueSightLimit(lab).L,
    'S5 mechanism (M11): a rigged tool reads half of the trait it covers while the lab still believes it: believed U unchanged, true U lower',
    tool ? `${tool.id} (${fam}) reads ${obs0.toFixed(3)} -> ${obs1.toFixed(3)}; believed U ${sightLimit(lab).L} vs ${sightLimit(rig).L}; true U ${trueSightLimit(lab).L} vs ${trueSightLimit(rig).L}` : 'no active tool covers SCHEME');
}

// ──────────── S6: FALSE findings rise with Trusted to AI × sabotage (R7: one policy; E2: ∝ the work AI does) ────────────
{
  const base = newGame(defaultSetupV2({ seed: 6, alignment: 'medium' }));
  const rate = (ai: number, sab: number) => {
    const s = JSON.parse(JSON.stringify(base)) as GameStateV2;
    const v = s.player.models.versions[0];
    alignOf(s, v.id).uModes = [];
    alignOf(s, v.id).traitsTrue.SAND = sab / 2;
    alignOf(s, v.id).traitsTrue.SCHEME = sab / 2;
    s.player.policies.trustedToAI = ai;
    // E2: a safety model that covers safety work (+6 OOM) and a running fleet, so AI does about t of the work.
    if (v.build) v.build.dg += 6;
    setSafetyAgents(s.player.split, 0.3);
    resetSafAllocation(s);
    s.player.policies.publishSafety = 'none';
    const snap = JSON.stringify(s.player.safety);
    const ctx = makeCtx(s);
    let falses = 0;
    const N = 1500;
    for (let i = 0; i < N; i++) {
      const rec = fireFinding(s, ctx, 'AG08');
      if (rec?.trueType === 'FALSE') falses++;
      s.player.safety = JSON.parse(snap);
    }
    return falses / N;
  };
  const r00 = rate(0, 0.8);
  const rLo = rate(0.5, 0.1);
  const rMid = rate(0.5, 0.8);
  const rHi = rate(1, 0.8);
  const rHiHi = rate(1, 1.6);
  console.log(`      FALSE share: ai 0 → ${pct(r00)}; ai .5·sab .1 → ${pct(rLo)}; ai .5·sab .8 → ${pct(rMid)}; ai 1·sab .8 → ${pct(rHi)}; ai 1·sab 1.6 → ${pct(rHiHi)}`);
  check(r00 === 0, 'S6 no FALSE findings without AI labour');
  check(rLo < rMid && rMid < rHi && rHi < rHiHi, 'S6 FALSE finding rate rises with Trusted to AI × hidden sabotage');
}

// ───────── B3 (E2): no level gate on safety AI labour: the safety model's SAF coverage gates it ─────────
{
  const s = newGame(defaultSetupV2({ seed: 7, alignment: 'medium' }));
  const ctx = makeCtx(s);
  const v = safetyAgentVersion(s, 'safetyRe') ?? s.player.models.versions[0];
  s.player.staff.saf = Math.max(60, s.player.staff.saf);
  setSafetyAgents(s.player.split, 0.3);
  s.player.policies.trustedToAI = 0.5;
  resetSafAllocation(s);
  const weak = safetyFleet(s, 'safetyRe');
  check(trustedShare(s) === 0.5 && weak.aiFte > 0 && weak.aiShare < 0.05, 'B3 the start model: Trusted to AI applies (no level gate), but low SAF coverage keeps the work AI does small', `work AI does ${(weak.aiShare * 100).toFixed(1)}%`);
  check(!act(s, 'agents.trusted', { share: 0.8 }) && s.player.policies.trustedToAI === 0.8, 'B3 Trusted to AI can be raised at any model level (no 50% cap)');
  const r = openInvestigation(s, ctx, { kind: 'trait', versionId: v.id, trait: 'SCHEME' }, 10, {});
  check(typeof r !== 'string', 'B3 investigations open with the safety agents on', String(typeof r === 'string' ? r : r.id));
  if (v.build) v.build.dg += 6;
  resetSafAllocation(s);
  check(safetyFleet(s, 'safetyRe').aiShare > 10 * weak.aiShare && lineLabour(s, 'AG08').exp > 1.5, 'B3 a covering model does most of the handed work', `work AI does ${(safetyFleet(s, 'safetyRe').aiShare * 100).toFixed(0)}%`);
}

// ───────── SAFMECH: believed U's range honestly reflects how little is known (beliefs only) ─────────
// Less evidence keeps estimates wide: the same instrument estimates with 3× their sd must give a wider 80% range of U
// with a lower bottom, a third of it a narrower one; the point U is the same (the estimates). Changing the hidden truth
// (the items' truth, true efficacy, true traits) moves nothing.
{
  const base = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
  // The range needs instruments that read something at their estimates (a sight limit above 0). Since the labour round (a
  // 20-head safety science team at the start) the RefBot's day-400 lab has not yet got the deception probes it had before;
  // give it them at their published estimate, validated like its other probes.
  const probe = base.player.safety.items['T-PROBE'];
  base.player.safety.items['T-DECEPT'] ??= { ...JSON.parse(JSON.stringify(probe)), id: 'T-DECEPT', ...publishedResult('T-DECEPT') };
  const scaled = (k: number) => {
    const s = JSON.parse(JSON.stringify(base)) as GameStateV2;
    for (const t of Object.values(s.player.safety.items)) t.estSd *= k;
    return s;
  };
  const few = understandingBand(scaled(3));
  const now = understandingBand(base);
  const many = understandingBand(scaled(1 / 3));
  const w = (b: { lo: number; hi: number }) => b.hi - b.lo;
  check(few.U === now.U && many.U === now.U && w(few) > w(now) && w(now) > w(many) && few.lo <= now.lo && now.lo <= many.lo,
    'SAFMECH U range: wider instrument estimates (same means) widen believed U\'s 80% range and lower its bottom; narrower ones narrow it',
    `few ${few.lo}–${few.hi}, now ${now.lo}–${now.hi}, many ${many.lo}–${many.hi} (U ${now.U})`);
  const t = JSON.parse(JSON.stringify(base)) as GameStateV2;
  for (const k of Object.keys(t.hidden.agendaEfficacy)) t.hidden.agendaEfficacy[k as keyof typeof t.hidden.agendaEfficacy] = 0.05;
  for (const it of Object.values(t.player.safety.items)) it.truth = 0.05;
  for (const v of t.player.models.versions) { alignOf(t, v.id).traitsTrue.EA = 0.95; alignOf(t, v.id).traitsTrue.OBF = 0.95; }
  const tb = understandingBand(t);
  check(tb.lo === now.lo && tb.hi === now.hi && tb.U === now.U, 'SAFMECH U range reads beliefs only (item truth, hidden efficacy and true traits changed: same range)', `${tb.lo}–${tb.hi}`);
}

// ───────────────────────────── H2: the safety inputs snapshot and the owners' logs ─────────────────────────────
// Constructed on a new game: the snapshot gives the values the direct reads gave; each log delivers every entry once.
{
  const s = newGame(defaultSetupV2({ seed: 7, world: 'tl-central', alignment: 'medium' }));
  const inp = safetyInputs(s);
  const w = workContext(s);
  const sl = safetyLabour(s);
  const lanes = staffLanesOf(s).lanes;
  check(inp.day === s.time.day && inp.computeOnline === s.player.computeOnline && inp.trustedToAI === (s.player.policies.trustedToAI ?? 0)
    && inp.whistleblowerChannel === s.player.policies.whistleblowerChannel && inp.asiDay === s.player.milestoneDays[6] && inp.sarDay === s.player.milestoneDays[4],
    'H2 snapshot: day, compute online, policies and milestone days equal the direct reads');
  check(lanes.SWE.L === w.slots.SWE.L && lanes.EXP.copies === w.slots.EXP.copies && lanes.IDEAS.h50 === w.slots.IDEAS.fit.h50
    && lanes.SAF_EXP.A === sl.exp.A && lanes.SAF_IDEAS.H === sl.ideas.H && lanes.SAF_EXP.versionId === sl.exp.versionId,
    'H2 AI staff lanes equal what workContext and safetyLabour give');
  check(inp.staff === s.player.staffLanes, 'H2 snapshot staff is the published lanes');
  // Finished evaluations: the start suites are in the log; reading them once empties it; a new suite is one new entry.
  const n0 = s.player.models.versions.length;
  check(inp.newEvals.length === n0 && safetyInputs(s).newEvals.length === n0, 'H2 start suites are in the evaluations log until read', `${inp.newEvals.length} of ${n0}`);
  markRead(s, inp, 'evals');
  const v = s.player.models.versions[0];
  runEvalSuite(s, makeCtx(s), v.id, 'self', 'basic');
  const ev = safetyInputs(s).newEvals;
  check(ev.length === 1 && ev[0].versionId === v.id && ev[0].depth === 'basic' && ev[0].by === 'self', 'H2 a finished suite is exactly one new entry', `${ev.length}`);
  markRead(s, safetyInputs(s), 'evals');
  check(safetyInputs(s).newEvals.length === 0, 'H2 evaluations are delivered once');
  // Finished runs: two runs, read, then one more.
  const run = s.player.models.runs[0];
  logFinishedRun(s, run, v.id);
  logFinishedRun(s, run, v.id);
  const r1 = safetyInputs(s);
  check(r1.newRuns.length === 2 && r1.newRuns[0].id === 1 && r1.newRuns[1].id === 2 && r1.newRuns[0].run.id === run.id && r1.newRuns[0].run.kind === run.kind, 'H2 finished runs arrive in order with their ids');
  markRead(s, r1, 'runs');
  logFinishedRun(s, run, v.id);
  const r2 = safetyInputs(s);
  check(r2.newRuns.length === 1 && r2.newRuns[0].id === 3 && s.player.safety.cursors.runs === 2, 'H2 finished runs are delivered exactly once (cursor 2, then entry 3)');
  // Adopted capability results: a logged result is rolled once (its OOM joins the STEER stock once).
  const res = s.player.research;
  res.adoptedResults.push({ id: 1, day: s.time.day, project: 'P-test', buildId: 'b', oom: 0.5, stack: true });
  const ctx = makeCtx(s);
  const before = flagNum(s, 'covert.STEER.oom');
  readAdoptedResults(s, ctx);
  const once = flagNum(s, 'covert.STEER.oom');
  readAdoptedResults(s, ctx);
  const parts = TRUTH.rdParts(s).length > 0;
  check(s.player.safety.cursors.adopted === 1 && flagNum(s, 'covert.STEER.oom') === once && (!parts || Math.abs(once - before - 0.5) < 1e-12),
    'H2 an adopted result is read once (cursor 1; the STEER stock grows by its OOM once, not twice)', `${before} -> ${once}, R&D parts ${parts}`);
}

// ───────────────────────────── H10: training results → traits on safety's step ─────────────────────────────
// Constructed on a new game with no release gate (the case where a version could be used the day it is made): a post
// run finished by the runs system (40) is logged with no traits; safety's step (safetyResearch, 70) sets the version's
// alignment from the log entry, the same as applying the run itself, exactly once. Then one day ticked with probes at
// every system boundary: no released version lacks its alignment entry at any point, and after safety's step every
// version has one; the version made today is released the next day.
{
  const s = newGame(defaultSetupV2({ seed: 7, world: 'tl-central', alignment: 'medium' }));
  frameworkOf(s).evalDepth = 'none';
  const ctx = makeCtx(s);
  const v0 = s.player.models.versions[0];
  const launch = () => {
    const r = launchRun(s, ctx, { kind: 'post', baseId: v0.baseId, post: { ...v0.design } });
    if (typeof r === 'string') throw new Error(`H10: post run does not launch: ${r}`);
    r.readyDay = s.time.day;
    r.flopDone = r.flopNeeded;
    return r;
  };
  const r = launch();
  const n0 = s.player.models.finishedRuns.length;
  runsSystem.run(s, ctx);
  const nv = versionById(s, r.resultId);
  check(!!nv && s.player.models.finishedRuns.length === n0 + 1 && s.player.models.finishedRuns[n0].resultId === nv.id && !s.player.safety.models[nv.id],
    'H10 the runs system makes the version and logs it; no traits until safety\'s step (runs.ts calls no trait hook)');
  check(nv?.status === 'evaluating', 'H10 with no release gate a version made today stays in evaluation until safety has set its traits', nv?.status);
  const twin = deserialize(serialize(s));
  applyRunToTraits(twin, makeCtx(twin), r, versionById(twin, r.resultId)!);
  safetyResearchSystem.run(s, ctx);
  const al = s.player.safety.models[nv!.id];
  const want = twin.player.safety.models[nv!.id];
  check(!!al && JSON.stringify(al.traitsTrue) === JSON.stringify(want.traitsTrue) && JSON.stringify(al.masks) === JSON.stringify(want.masks)
    && al.uModes.join() === want.uModes.join() && s.player.safety.cursors.runs === n0 + 1,
    'H10 safety\'s step sets the version\'s alignment from the log entry, as applying the run itself does (traits, masks, U-modes; cursor moved)');
  const once = JSON.stringify([al.traitsTrue, al.masks, al.uModes]);
  safetyResearchSystem.run(s, ctx);
  check(JSON.stringify([al.traitsTrue, al.masks, al.uModes]) === once, 'H10 a log entry is applied once (a second step leaves the version as it was)');
  // One played day on the built state: probes between the systems.
  const r2 = launch();
  const gaps: string[] = [];
  const probe = (order: number, all: boolean): EngineSystem => ({
    id: `h10probe${order}`, owner: 'WS2', cadence: 'daily', order, system: 'safety',
    run(g) {
      for (const v of g.player.models.versions) if (!g.player.safety.models[v.id] && (all || v.status !== 'evaluating')) gaps.push(`${v.id} ${v.status} at ${order}`);
    },
  });
  const day0 = s.time.day;
  tick(s, { extraSystems: [41, 46, 51, 61, 63].map((o) => probe(o, false)).concat([71, 76, 200].map((o) => probe(o, true))), skip: ['endings'] });
  const v2 = versionById(s, r2.resultId);
  check(!!v2 && v2.day === day0 + 1 && gaps.length === 0, 'H10 a version made today: no released version without traits at any system boundary, and every version has its entry after safety\'s step', gaps.join('; '));
  check(v2?.status === 'evaluating', 'H10 the new version is still in evaluation at the end of its day', v2?.status);
  tick(s, { skip: ['endings'] });
  check(v2?.status === 'ready', 'H10 with no release gate the version is released the next day', v2?.status);
}

// RD-B07 (the safety pool's claims) retired by RD-A05a: monitors and safety agents have their own lines of the flat allocation.

// ───────────────────────────── H8: the reading rule and its three occasions ─────────────────────────────
// Constructed on a new game: σ ∝ 1/√depth; a release evaluation reads once, from the finished-evaluations log; a monitor
// reads at depth = its coverage; latent reasoning blinds reasoning readers by a known rule (no hidden λ2); research
// results read no model; heavy safety training leaves a deep-look record, not a hidden reading.
{
  const s = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium' }));
  const v = s.player.models.versions[0];
  const al = alignOf(s, v.id);
  al.uModes = [];
  const rng = new Rng(5);
  // σ = σ0 · m_occ / (base · √depth)
  const r1 = read(s, rng, v, 'SCHEME', 'BB', 0.5, 1, 'suite').sigma;
  const r4 = read(s, rng, v, 'SCHEME', 'BB', 0.5, 4, 'suite').sigma;
  const rm = read(s, rng, v, 'SCHEME', 'BB', 0.5, 1, 'monitor').sigma;
  check(Math.abs(r1 - 0.12 / 0.5) < 1e-12 && Math.abs(r4 - r1 / 2) < 1e-12 && Math.abs(rm - 2 * r1) < 1e-12, 'H8 σ = σ0·m_occ/(base·√depth): depth 4 halves it, a live monitor doubles it', `${r1} ${r4} ${rm}`);
  // Release evaluations: one reading per finished evaluation, from the log.
  const traitBB = TRAIT_IDS.find((t) => familyDetection(s, v, t, 'BB', versionOom(s, v)) > 0.02);
  check(!!traitBB, 'H8 setup: an owned behavioural test reads some trait');
  const n = (src: string) => (alignOf(s, v.id).beliefs[traitBB!]?.evidence ?? []).filter((e) => e.source === src).length;
  const ctx = makeCtx(s);
  markRead(s, safetyInputs(s), 'evals');
  runEvalSuite(s, ctx, v.id, 'self', 'full');
  const a0 = n('suite/BB');
  safetyResearchSystem.run(s, ctx);
  const a1 = n('suite/BB');
  safetyResearchSystem.run(s, ctx);
  check(a1 === a0 + 1 && n('suite/BB') === a1, 'H8 a finished evaluation gives one release reading, then none until the next', `${a0} -> ${a1} -> ${n('suite/BB')}`);
  runEvalSuite(s, ctx, v.id, 'evalIndep', 'full');
  safetyResearchSystem.run(s, ctx);
  check(n('external/BB') === 1 && n('suite/BB') === a1, 'H8 an outside evaluator\'s evaluation is its own reading (external)');
  // Live monitor: depth = coverage.
  const iv = internalVersion(s)!;
  const cov = watchStrength(s, iv);
  check(cov > 0.05, 'H8 setup: the internal fleet is watched', `${cov}`);
  const trM = TRAIT_IDS.find((t) => TRAIT_BY_ID[t].layer !== 'P' && familyDetection(s, iv, t, 'WB', versionOom(s, iv)) > 0.05);
  if (trM) {
    runtimeMonitoring(s, ctx);
    const ev = [...(alignOf(s, iv.id).beliefs[trM]?.evidence ?? [])].reverse().find((e) => e.source === 'monitor/WB');
    const want = readingSigma(familyDetection(s, iv, trM, 'WB', versionOom(s, iv)), cov, 'monitor');
    check(!!ev && Math.abs(ev.noise - want) < 1e-3, 'H8 a monitor reading has depth = the watched coverage', `${ev?.noise} vs ${want}`);
  }
  // Latent reasoning: reasoning readers read 0 on that model; a hidden λ2 draw no longer matters.
  s.hidden.latents.cotLoadBearing = -5;
  v.design = { ...v.design, cot: 'faithful' };
  const monitorable = TRAIT_IDS.filter((t) => familyPenalty(s, aligned(s, v), t, 'COT') > 0).length;
  v.design = { ...v.design, cot: 'latent' };
  const blind = TRAIT_IDS.every((t) => familyPenalty(s, aligned(s, v), t, 'COT') === 0);
  check(monitorable > 0 && blind, 'H8 latent reasoning gives reasoning readers 0 on that model; otherwise they read whatever the hidden λ2 is', `${monitorable} traits readable with faithful CoT`);
  v.design = { ...v.design, cot: 'faithful' };
  // Research results read no model.
  const ev0 = JSON.stringify(Object.values(s.player.safety.models).map((m) => m.beliefs));
  for (const a of AGENDA_IDS) for (let i = 0; i < 3; i++) fireFinding(s, ctx, a);
  check(JSON.stringify(Object.values(s.player.safety.models).map((m) => m.beliefs)) === ev0, 'H8 research results (findings) add no reading to any model');
}
{
  // Heavy safety training: a deep-look record, no hidden audit reading.
  const s = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
  const v0 = s.player.models.versions[0];
  alignOf(s, v0.id).uModes = [];
  s.player.models.bases[0].uModes = [];
  const nv = JSON.parse(JSON.stringify(v0)) as typeof v0;
  nv.id = 'VH8';
  nv.parentVersionId = v0.id;
  nv.design = { ...v0.design, safety: 'heavy' } as typeof v0.design;
  const run = { id: 'RVH8', kind: 'post', name: 'post', startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: v0.baseId, post: nv.design } as unknown as TrainingRun;
  applyRunToTraits(s, makeCtx(s), run, nv);
  const dl = s.player.safety.deepLooks;
  check(dl.length === 1 && dl[0].versionId === 'VH8' && dl[0].why === 'heavy safety training', 'H8 heavy safety training leaves one deep-look record on the new model', JSON.stringify(dl));
  check(!Object.keys(s.flags).some((k) => k.includes('audit')) && !(alignOf(s, 'VH8').beliefs.AF?.evidence ?? []).some((e) => e.source.startsWith('audit')), 'H8 no hidden audit flag or reading');
}

finish('safety');
