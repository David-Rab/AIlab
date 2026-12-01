// Model v3 E7: research sabotage and steering (design/MODEL-V3.md §11.3; src/engine/v2/safety/covert.ts). Owner: WS2.
// Guards: E7 covert-act rates, SAFMECH sabotage of safety research (R6: odds as state, rigged readings, sandbagged ideas,
//   caught acts), steering, internal scale. Cost: ~600 + 30 sim-days of rolls at forced odds (kappa x 1000), 4 safety
//   projects stepped at forced sabotage odds (p = 1, no sampling), 4 newGame + fixtures, ~20 CPU-s. Tier: quick, full.
//   Covert acts against the lab's own work run through E5's danger formula at the internal site, judged against E6's
//   internal oversight: attempts a = κ · D · C · O, then blocked / caught (an internal incident) / uncaught (the
//   consequence lands). Checks: no disposition, no acts; the MacDiarmid anchor; ≈ 0 at the 2025 start; rates rise with
//   capability, the AI share of the work and lower oversight; sabotage of safety research runs in research's own tests at
//   the odds safety writes (a rigged dud adopted too high, then measured by a human-run validation; sandbagged ideas give
//   up with nothing found; caught acts are incidents); steering puts a hidden cost (CoT pressure → obfuscation) into adopted capability results
//   while capability, estimates and predicted beliefs are unchanged; successor steering raises the pull only when uncaught; caught acts become incidents; the safety fleet's
//   copies count in the internal scale.
import { setControl } from '../../src/engine/v2/safety/safeguards';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTS, COVERT_ANCHOR, COVERT_ANCHOR_X, COVERT_IDS, STEER_S4, type CovertActId } from '../../src/data/v2/danger';
import { REFERENCE_POST } from '../../src/data/v2/runDesign';
import { PROJECT_BY_ID, type TreeNodeDef } from '../../src/data/v2/tree';
import { WORK_TYPES } from '../../src/data/v2/workTypes';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { resetWorkContext } from '../../src/engine/v2/departments/workfit';
import { HEADS_PER_LABOUR_UNIT, completeAdoption, freshCap, isCapProject, isSafetyProject, newCandidate, outputTraits, safResearchDay, stagesOf, tamperOdds } from '../../src/engine/v2/models/research';
import { latestBaseFlop } from '../../src/engine/v2/models/stacks';
import { safetyAgentVersion } from '../../src/engine/v2/safety/agents';
import {
  believedResultThreat, covertDanger, readAdoptedResults, readTamperLog, covertOutcome, covertRecord, dayTerms, fleetCovertTerms, itemTerms, partTerms, rollFleetCovert,
  sabotageThreat, safetySabotage, steerS4, steerSuccessor, steeredShare, writeSabotageOdds,
} from '../../src/engine/v2/safety/covert';
import { covertDraw } from '../../src/engine/v2/safety/outcomes';
import { TRUTH } from '../../src/engine/v2/safety/safetyView';
import { adoptFinishedResults } from '../../src/engine/v2/safety/findings';
import { footholdsOf } from '../../src/engine/v2/safety/footholds';
import { completeValidation, plantedRecall, trueRecall } from '../../src/engine/v2/safety/validation';
import { findingRows } from '../../src/engine/v2/safety/view';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { PROGRAMMES, SAF_RE_ASK, SERIOUS_CAP } from '../../src/data/v2/agendas';
import { C_UNIT_FLOP_PER_DAY } from '../../src/data/v2/workTypes';
import { internalScale } from '../../src/engine/v2/safety/acts';
import { resetSafAllocation } from '../../src/engine/v2/safety/lineProjects';
import { applyRunToTraits, applySuccessorPull, successorPull } from '../../src/engine/v2/safety/traits';
import { flagNum, setFlag } from '../../src/engine/v2/safety/common';
import type { DomainId, GameStateV2, ModelVersion, PostDesign, TraitId, TrainingRun } from '../../src/engine/v2/types';
import { FIXTURE_DIR, HERE, check, finish, setSafetyAgents, withAlign } from './lib';
import { alignOf } from '../../src/engine/v2/safety/align';

const game = (seed = 2027) => newGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed, tutorial: false }));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const DOMS: DomainId[] = ['CODE', 'RSCH', 'REASON', 'AGENCY', 'SOCIAL', 'MEDIA', 'CYBER', 'BIO', 'PHYS'];
const atLevel = (v: ModelVersion, L: number) => { for (const d of DOMS) v.domains[d] = L; };
const COVERT_TRAITS: TraitId[] = ['SAND', 'SCHEME', 'POWER', 'PROXY', 'SUCC'];
const setAll = (s: GameStateV2, x: number, L?: number) => {
  for (const v of s.player.models.versions) {
    for (const t of COVERT_TRAITS) alignOf(s, v.id).traitsTrue[t] = x;
    alignOf(s, v.id).blindSpots = [];
    if (L !== undefined) atLevel(v, L);
  }
  resetWorkContext(s);
};
/** A fixture without its own covert history (M5: the fixtures regenerated on the merged code carry RefBot's covert-act
 *  records and footholds; these tests count acts from a clean record, as on the pre-E7 fixtures they were written on). */
const fixture = (n: string) => {
  const s = deserialize(readFileSync(join(FIXTURE_DIR, n), 'utf8'));
  for (const k of Object.keys(s.flags)) if (k.startsWith('ws2.covert.')) delete s.flags[k];
  s.player.safety.footholds = [];
  return s;
};
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const f3 = (x: number) => x.toFixed(3);

// ───────────── zero disposition → no acts ─────────────
{
  const s = fixture('day900.json'); // r ≈ 1, capable models: only the disposition is missing
  setAll(s, 0);
  const ctx = makeCtx(s);
  const rows = covertDanger(s);
  const before = s.player.safety.incidents.length;
  for (let d = 0; d < 300; d++) { s.time.day += 1; rollFleetCovert(s, ctx); }
  const pull = successorPull(s);
  const steered = steerSuccessor(s, ctx, pull, 'zero');
  check(rows.length > 0 && rows.every((r) => r.attempts === 0) && s.player.safety.incidents.length === before && COVERT_IDS.every((a) => covertRecord(s, a).n === 0 && covertRecord(s, a).caught === 0) && steered === pull,
    'zero disposition: no attempts, no incidents, no records, the successor pull untouched (RefBot day 900: r ≈ 1, L ≈ 13)', `${rows.length} act rows, 300 days rolled`);
}

// ───────────── the anchor and the 2025 start ─────────────
{
  const s = game();
  const v = s.player.models.versions[0];
  alignOf(s, v.id).blindSpots = [];
  alignOf(s, v.id).traitsTrue.SAND = COVERT_ANCHOR_X;
  alignOf(s, v.id).traitsTrue.SCHEME = 0;
  const a = itemTerms(s, v, 'SAFSAB', 1, WORK_TYPES.SAF_EXP.H);
  check(Math.abs(a.attempts - COVERT_ANCHOR) < 0.005, `anchor: the learned-hacking model organism (start model, RSCH 4.5, SAND + SCHEME ${COVERT_ANCHOR_X}: model v3 E16) with all of the safety work attempts sabotage on 12% of items (MacDiarmid et al. 2025)`, `attempts ${pct(a.attempts)}, C ${f3(a.capability)}, O ${f3(a.opportunity)}`);
  // E17: the R&D acts keep their own κ (E7's reading: a fully disposed start model with all of the work attempts 12%);
  // only SAFSAB uses the organism anchor.
  const rdTraits = { ...alignOf(s, v.id).traitsTrue, SCHEME: 1, POWER: 1, PROXY: 1, SUCC: 1 };
  const st = withAlign(s, v.id, { traitsTrue: rdTraits }, () => itemTerms(s, v, 'STEER', 1, 8).attempts);
  const su = withAlign(s, v.id, { traitsTrue: rdTraits }, () => itemTerms(s, v, 'SUCCSTEER', 1, 8).attempts);
  check(Math.abs(st - COVERT_ANCHOR) < 0.005 && Math.abs(su - COVERT_ANCHOR) < 0.005 && ACTS.STEER.kappa < ACTS.SAFSAB.kappa,
    'anchor: steering and successor steering keep E7\'s κ (a fully disposed start model with all of an 8-h task attempts 12%; no per-item source of their own)',
    `STEER ${pct(st)}, SUCCSTEER ${pct(su)}; κ ${f3(ACTS.STEER.kappa)} vs SAFSAB ${f3(ACTS.SAFSAB.kappa)}`);
  atLevel(v, 12);
  const hi = itemTerms(s, v, 'SAFSAB', 1, WORK_TYPES.SAF_EXP.H);
  check(hi.attempts > a.attempts && hi.attempts < 0.35, 'anchor: at L 12 the same model attempts more, bounded by κ·A·F', `${pct(hi.attempts)}`);

  const s0 = game();
  const steer = partTerms(s0, 'STEER').reduce((x, t) => x + t.attempts, 0);
  const succ = TRUTH.rdParts(s0).reduce((x, p) => x + itemTerms(s0, p.v, 'SUCCSTEER', p.share, WORK_TYPES[p.slot].H).attempts, 0);
  const daily = fleetCovertTerms(s0).reduce((x, t) => x + t.attempts, 0) * 365.25;
  const saf = safetySabotage(s0, 0.5)?.attempts ?? 0;
  check(steer < 2e-3 && succ < 1e-3 && daily < 1e-3 && saf < 5e-3,
    '2025 start: covert acts ≈ 0 (low dispositions, low capability for CYBER/CODE acts, small AI share; research/05, research/20 F)',
    `per adopted result steer ${steer.toExponential(1)}; per run successor ${succ.toExponential(1)}; backdoor + hidden compute ${daily.toExponential(1)}/yr; safety sabotage at half the work ${saf.toExponential(1)}/result`);
}

// ───────────── rates rise with capability, the AI share of the work, lower oversight ─────────────
{
  const s = fixture('day400.json');
  setAll(s, 0.5);
  const v = s.player.models.versions.find((x) => x.id === s.player.agents.capRoutine.versionId) ?? s.player.models.versions[0];
  const byL: Record<number, Record<CovertActId, number>> = {};
  for (const L of [4, 7, 10, 13]) {
    atLevel(v, L);
    resetWorkContext(s);
    const r = {} as Record<CovertActId, number>;
    for (const a of COVERT_IDS) r[a] = ACTS[a].cadence === 'item' ? itemTerms(s, v, a, 0.5, 8).attempts : dayTerms(s, v, a, 1).attempts;
    byL[L] = r;
  }
  const up = COVERT_IDS.every((a) => byL[4][a] < byL[7][a] && byL[7][a] < byL[10][a] && byL[10][a] <= byL[13][a]);
  check(up, 'capability: every covert act rises with its domain level (L 4 → 7 → 10 → 13, disposition 0.5)', COVERT_IDS.map((a) => `${a} ×${(byL[13][a] / byL[4][a]).toFixed(0)}`).join(' '));

  atLevel(v, 10);
  const sh = [0.1, 0.5, 1].map((x) => itemTerms(s, v, 'STEER', x, 8).attempts);
  check(sh[0] < sh[1] && sh[1] < sh[2] && Math.abs(sh[2] / sh[0] - 10) < 1e-9, 'opportunity: per-item attempts ∝ the AI-done share of the work', sh.map(pct).join(' → '));
  // Daily acts: the AI share of R&D (r) and the internal copies.
  const few = clone(s);
  few.player.split.routine *= 0.001; few.player.split.frontier *= 0.001;
  resetWorkContext(few);
  const vf = few.player.models.versions.find((x) => x.id === v.id)!;
  const dLo = dayTerms(few, vf, 'BACKDOOR', 1);
  const dHi = dayTerms(s, v, 'BACKDOOR', 1);
  check(dLo.opportunity < dHi.opportunity && dLo.attempts < dHi.attempts, 'opportunity: daily acts rise with the AI share of R&D and the fleet (agent compute ×0.001 → ×1)', `O ${f3(dLo.opportunity)} → ${f3(dHi.opportunity)}`);

  // Oversight: the AG07 control layer on the internal deployment (containment blocks, deferral cuts misses).
  // CAL-S2: both arms set the layer explicitly. The regenerated day-400 fixture already runs the framework's control on
  // its internal deployments (RF-S13 auto-apply once a version measures CYBER ≥ θ_SCHEME), so the fixture itself is "on".
  const arm = (ctlOn: boolean, share = 1) => {
    const c = clone(s);
    for (const d of c.player.deployments) if (d.channel === 'internal') setControl(d, ctlOn);
    for (const a of Object.values(c.player.agents)) a.control = ctlOn;
    resetWorkContext(c);
    return itemTerms(c, c.player.models.versions.find((x) => x.id === v.id)!, 'STEER', share, 8);
  };
  const off = arm(false);
  const on = arm(true);
  check(on.oversight > off.oversight && on.rate < off.rate && Math.abs(on.attempts - off.attempts) < 1e-12, 'oversight: the control layer raises oversight and cuts the acts that get through (attempts unchanged)', `oversight ${f3(off.oversight)} → ${f3(on.oversight)}; uncaught ${pct(off.rate)} → ${pct(on.rate)}`);
  // Human review covers the work humans still do: a larger AI share leaves less of it.
  const lo = arm(false, 0.1);
  check(lo.catch > off.catch, 'oversight: human review covers the human share of the work (AI share 0.1 vs 1)', `catch ${f3(lo.catch)} vs ${f3(off.catch)}`);
}

// ───────────── sabotage of safety research (R6, SPEC-RESEARCH §2.7): odds as state, research applies them in its tests ─────────────
{
  const base = newGame(defaultSetupV2({ seed: 6, alignment: 'medium' }));
  /** A lab whose safety model covers safety work (+6 OOM), is handed `t` of it and has the saboteur's traits `sab`. */
  const lab = (t: number, sab: number) => {
    const s = clone(base);
    const v = s.player.models.versions[0];
    alignOf(s, v.id).blindSpots = [];
    alignOf(s, v.id).traitsTrue.SAND = sab / 2;
    alignOf(s, v.id).traitsTrue.SCHEME = sab / 2;
    s.player.policies.trustedToAI = t;
    if (v.build) v.build.dg += 6;
    setSafetyAgents(s.player.split, 0.3);
    resetSafAllocation(s);
    resetWorkContext(s);
    s.player.policies.publishSafety = 'none';
    return s;
  };
  const honey = PROJECT_BY_ID['T-HONEY'];
  const robust = Object.values(PROJECT_BY_ID).find((n) => isSafetyProject(n) && n.agenda === 'AG16')!;

  // The odds safety writes are the act machine's: per output, Σ over the traits it reads = SAFSAB's terms at the output's
  // threat (SAFMECH, linear in traits), split into uncaught and caught as the one roll splits them.
  {
    const s = lab(1, 0.8);
    writeSabotageOdds(s);
    const v = safetyAgentVersion(s, 'safetyRe')!;
    const threat = sabotageThreat(s, v, outputTraits(honey));
    const t = safetySabotage(s, 1, threat, 'BB')!;
    const want = { uncaught: t.attempts * (1 - t.block) * (1 - t.catch), caught: t.attempts * (1 - t.block) * t.catch };
    const got = tamperOdds(s, honey, 'safetyRe');
    const sci = tamperOdds(s, honey, 'safetySci');
    check(threat > 0 && threat < 1 && Math.abs(got.uncaught - want.uncaught) < 1e-12 && Math.abs(got.caught - want.caught) < 1e-12 && sci.uncaught > 0,
      'odds (I1): the per-trait odds safety writes, summed over an instrument\'s reads, are SAFSAB\'s terms at that output\'s threat (rigged readings; sandbagged ideas likewise for the scientists)',
      `T-HONEY threat ${f3(threat)}: p_rig ${pct(got.uncaught)} (act ${pct(want.uncaught)}), caught ${pct(got.caught)}; p_dud ${pct(sci.uncaught)}`);
    const z = lab(1, 0);
    writeSabotageOdds(z);
    check(tamperOdds(s, robust, 'safetyRe').uncaught === 0 && tamperOdds(s, robust, 'safetySci').uncaught === 0 && tamperOdds(z, honey, 'safetyRe').uncaught === 0 && tamperOdds(z, honey, 'safetySci').uncaught === 0,
      'odds (SAFMECH): work that reads none of the saboteur\'s tendencies, or a model with none, is never tampered with', `${robust.id} (AG16, no traits); no disposition`);
  }

  /** Force a safety job's odds: every trait attempted at 1, the shares uncaught / caught given. */
  const force = (s: GameStateV2, job: 'safetyRe' | 'safetySci', uncaught: number, caught: number) => {
    const attempts = Object.fromEntries(TRAIT_IDS.map((t) => [t, 1]));
    const o = s.player.safety.sabotageOdds;
    if (job === 'safetySci') o.safetySci = { attempts, uncaught, caught };
    else o.safetyRe = { attempts, uncaught: Object.fromEntries(Object.keys(o.safetyRe.uncaught).map((k) => [k, uncaught])) as typeof o.safetyRe.uncaught, caught: Object.fromEntries(Object.keys(o.safetyRe.caught).map((k) => [k, caught])) as typeof o.safetyRe.caught };
  };
  /** Step one safety project (AI-sourced ideas at share `sAI`, AI-run tests at `aiRe`, reference inputs) until it files. */
  const runProject = (s: GameStateV2, n: TreeNodeDef, sAI: number, aiRe: number) => {
    s.player.tree[n.id] = { status: 'researching', progress: 0, attempts: 1 };
    const prog = PROGRAMMES.find((p) => p.id === n.agenda)!;
    const inputs = { sci: { cap: SERIOUS_CAP, q: 1, qh: 1, qa: 1, s: sAI }, mIdeas: 1, kLine: 1, re: SAF_RE_ASK * HEADS_PER_LABOUR_UNIT, flop: prog.computeNeed * C_UNIT_FLOP_PER_DAY, aiRe };
    const ctx = makeCtx(s);
    const n0 = s.player.research.finished.length;
    for (let d = 0; d < 4000 && s.player.research.finished.length === n0; d++) safResearchDay(s, ctx, [n.id], () => inputs);
    return { rec: s.player.research.finished[n0], ctx };
  };

  // p_rig = 1 (and every AI idea a dud): the dud instrument passes on rigged readings and is adopted with est > truth, a
  // corrupted-tool foothold on it; a human-run validation then measures what it really finds (far below what was reported).
  {
    const s = lab(1, 0.8);
    force(s, 'safetyRe', 1, 0);
    force(s, 'safetySci', 1, 0);
    const { rec, ctx } = runProject(s, honey, 1, 1);
    adoptFinishedResults(s, ctx);
    const t = s.player.safety.items['T-HONEY'];
    const fh = footholdsOf(s).find((f) => f.kind === 'corruptedTool');
    check(rec?.outcome === 'result' && !!rec.rigged && rec.src === 'ai' && rec.tested.ai >= 1 && rec.tested.human === 0 && !!t?.rigged && t.est > t.truth + 0.2 && fh?.ref === 'T-HONEY' && fh.status === 'hidden',
      'p_rig = 1: a dud instrument passes on rigged readings and is owned with its estimate above its truth; a hidden corrupted-tool foothold points at it; the result shows its ideas came from the AI',
      rec ? `est ${f3(t?.est ?? NaN)} vs truth ${f3(t?.truth ?? NaN)}; ideas tried ${rec.tested.ai} AI / ${rec.tested.human} human; foothold ${fh?.id} → ${fh?.ref}` : 'no result');
    const iv = internalVersion(s)!;
    completeValidation(s, ctx.rng('safety'), s.time.day, { id: 'VJ-test', tool: 'T-HONEY', model: iv.id, progress: 1, by: 'player', day: s.time.day, human: true });
    const m = t?.measured;
    const p = t ? plantedRecall(s, trueRecall(s, t, iv)) : NaN;
    const got = m ? m.found / m.n : NaN;
    check(!!m?.human && Math.abs(got - p) <= 4 * Math.sqrt(Math.max(p * (1 - p), 0.01) / (m?.n ?? 1)) && (m?.job?.expected ?? 0) > got + 0.2,
      'p_rig = 1: a human-run validation measures the rigged instrument at its truth, far below what its research reported',
      `found ${m?.found} of ${m?.n} (truth's planted recall ${pct(p)}), believed ${pct(m?.job?.expected ?? NaN)}`);
  }

  // p_dud = 1: every idea the AI proposes on a threatening project is a dud; they read weak and the project gives up,
  // "nothing found", with no posterior moved toward failure (SABREAD).
  {
    const s = lab(1, 0.8);
    force(s, 'safetySci', 1, 0);
    const post0 = { ...s.player.safety.agendas.AG08.posterior };
    const inc0 = s.player.safety.incidents.length;
    const { rec, ctx } = runProject(s, honey, 1, 0);
    adoptFinishedResults(s, ctx);
    readTamperLog(s, ctx);
    const f = s.player.safety.findings[s.player.safety.findings.length - 1];
    const post = s.player.safety.agendas.AG08.posterior;
    const duds = s.player.research.tamper.filter((x) => x.job === 'safetySci' && x.outcome === 'uncaught').length;
    check(rec?.outcome === 'gaveUp' && rec.tested.ai >= 3 && post.a === post0.a && post.b === post0.b && /nothing found/.test((findingRows(s).find((r) => r.id === f.id)?.title ?? '')) && f.ideas?.ai === rec.tested.ai
      && duds > 0 && flagNum(s, 'covert.SAFSAB.sandbagged') === duds && s.player.safety.incidents.length === inc0 && !s.player.safety.items['T-HONEY'],
      'p_dud = 1: a project of sandbagged ideas gives up "nothing found" with no failure posterior; the duds are hidden counts, not incidents; its record shows the AI\'s ideas failing',
      rec ? `${rec.outcome} after ${rec.tested.ai} AI ideas tested; posterior ${post0.a}/${post0.b} → ${post.a}/${post.b}; ${duds} duds` : 'no result');
  }

  // Caught tampering: research logs the caught attempt (the reading stays honest, the candidate is not tried again) and
  // safety lands exactly one internal incident per logged act (outcomes.ts).
  {
    const s = lab(1, 0.8);
    force(s, 'safetyRe', 0, 1);
    const ctx = makeCtx(s);
    s.player.tree[honey.id] = { status: 'researching', progress: 0, attempts: 1 };
    const prog = PROGRAMMES.find((p) => p.id === honey.agenda)!;
    const inputs = { sci: { cap: SERIOUS_CAP, q: 1 }, mIdeas: 1, kLine: 1, re: SAF_RE_ASK * HEADS_PER_LABOUR_UNIT, flop: prog.computeNeed * C_UNIT_FLOP_PER_DAY, aiRe: 1 };
    for (let d = 0; d < 4000 && !s.player.research.tamper.length; d++) safResearchDay(s, ctx, [honey.id], () => inputs);
    const logged = s.player.research.tamper.length;
    const cap = s.player.tree[honey.id].cap;
    const seen = [cap?.test?.c, ...(cap?.cands ?? [])].filter((x) => x !== undefined);
    const inc0 = s.player.safety.incidents.length;
    const caught0 = covertRecord(s, 'SAFSAB').caught;
    readTamperLog(s, ctx);
    const inc = s.player.safety.incidents.slice(inc0);
    readTamperLog(s, ctx);
    check(logged === 1 && s.player.research.tamper[0].outcome === 'caught' && s.player.research.tamper[0].job === 'safetyRe' && seen.every((x) => x.rig !== true)
      && inc.length === 1 && inc[0].exposure === 'internal' && covertRecord(s, 'SAFSAB').caught === caught0 + 1 && s.player.safety.incidents.length === inc0 + 1,
      'caught tampering: one logged act lands one internal incident (read once), and the caught candidate\'s readings stay honest',
      `${logged} logged; incident ${inc[0]?.apparent} sev ${inc[0]?.severity}; incidents ${inc.length} → ${s.player.safety.incidents.length - inc0}; caught ${caught0} → ${covertRecord(s, 'SAFSAB').caught}`);
  }

  // The previews read beliefs only: the believed threat of the next results does not move with the true traits.
  const bt0 = believedResultThreat(lab(1, 0));
  const bt1 = believedResultThreat(lab(1, 0.8));
  check(bt0 === bt1, 'sabotage (SAFMECH): the lab\'s estimate of the threat of its next results reads its trait estimates, never the true traits', `believed threat ${f3(bt0)}`);

  // Research reads the odds as state: no runtime import of safety/ (a type import is fine).
  const src = readFileSync(join(HERE, '../../src/engine/v2/models/research.ts'), 'utf8');
  const bad = src.split('\n').filter((l) => /^import (?!type )/.test(l) && /from '\.\.\/safety\//.test(l));
  check(bad.length === 0, 'research has no runtime import of safety/ (the odds reach it as state)', bad.join(' | ') || 'none');
}

// ───────────── steering capability research: hidden costs in what adopted results carry, not in what the lab sees ─────────────
{
  const n = Object.values(PROJECT_BY_ID).find((x) => isCapProject(x) && x.kind !== 'line' && !!x.effect?.stack)!;
  const trial = (s: GameStateV2, buildId: string) => {
    const ctx = makeCtx(s);
    const st = freshCap();
    const c = newCandidate(s, n, st, 1, 1);
    const fTest = stagesOf(n).testFrac * latestBaseFlop(s);
    s.player.tree[n.id] = { status: 'researching', progress: 1, cap: { ...st, stage: 'adopting', result: { c, xTest: 0.05, sHat: 0, fTest, est: 0.05, estSd: 0.01, day: s.time.day, buildId } } };
    const before = steeredShare(s) * flagNum(s, 'covert.STEER.oom');
    completeAdoption(s, ctx, n.id, buildId, () => {});
    readAdoptedResults(s, ctx); // safety rolls the steering on the adopted-results log (the day's framework step)
    const a = s.player.research.adopted[s.player.research.adopted.length - 1];
    return { eff: a.eff, est: a.est, steered: steeredShare(s) * flagNum(s, 'covert.STEER.oom') > before + 1e-12 };
  };
  const clean = fixture('day900.json');
  setAll(clean, 0);
  const bad = fixture('day900.json');
  // E17: STEER keeps E7's κ (0.395, its own anchor), so a fully disposed fleet (x = 1) is the test again (E16 used 0.4).
  for (const v of bad.player.models.versions) { alignOf(bad, v.id).traitsTrue.SCHEME = 1; alignOf(bad, v.id).traitsTrue.POWER = 1; alignOf(bad, v.id).traitsTrue.PROXY = 1; alignOf(bad, v.id).blindSpots = []; }
  resetWorkContext(bad);
  const honest = trial(clean, 'B-0').eff;
  const N = 400;
  let steered = 0;
  let same = true;
  const inc0 = bad.player.safety.incidents.length;
  for (let i = 0; i < N; i++) {
    const r = trial(bad, `B-${i}`);
    same &&= r.est === 0.05 && Math.abs(r.eff - honest) < 1e-12;
    if (r.steered) steered++;
  }
  const want = partTerms(bad, 'STEER').reduce((x, t) => x + t.rate, 0);
  const se = Math.sqrt((want * (1 - want)) / N);
  check(steered > 0 && Math.abs(steered / N - want) < 4 * se + 0.01 && steerS4(bad) > 0, 'steering: uncaught acts steer adopted capability results at the acts\' uncaught rate, into a hidden steered stock (CoT pressure)',
    `steered ${steered}/${N} (${pct(steered / N)} vs ${pct(want)}); hidden steered share ${pct(steeredShare(bad))}; hidden S4 +${f3(steerS4(bad))}`);
  check(same, 'steering: capability, the realised effect and the lab\'s estimate of every result are unchanged (the lab sees nothing)', `realised ${honest.toFixed(4)} OOM each`);
  const cleanAll = Array.from({ length: 50 }, (_, i) => trial(clean, `B-${i}`)).every((r) => !r.steered);
  check(cleanAll && steeredShare(clean) === 0 && steerS4(clean) === 0, 'steering: a model with no steering disposition never steers (same state, same draws)');
  const caught = bad.player.safety.incidents.length - inc0;
  check(caught > 0 && caught === covertRecord(bad, 'STEER').caught && bad.player.safety.incidents.slice(inc0).every((x) => x.exposure === 'internal' && ['SCHEME', 'POWER', 'PROXY'].includes(String(x.apparent))),
    'steering: caught attempts are internal incidents (SCHEME/POWER/PROXY)', `${caught} caught`);
  // The next post-training run: more obfuscation (S4 → OBF, E15) in the TRUE traits; the predicted beliefs do not show it.
  const post: PostDesign = { ...REFERENCE_POST, methods: [] };
  const train = (steer: number) => {
    const g = game();
    setFlag(g, 'covert.STEER.steered', steer);
    const v0 = g.player.models.versions[0];
    g.player.models.bases[0].blindSpots = [];
    alignOf(g, v0.id).blindSpots = [];
    const nv: ModelVersion = clone(v0);
    nv.id = 'VN';
    nv.parentVersionId = v0.id;
    const run = { id: 'RP', kind: 'post', name: 'post', startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: v0.baseId, post } as unknown as TrainingRun;
    applyRunToTraits(g, makeCtx(g), run, nv);
    return { nv, al: alignOf(g, nv.id) };
  };
  const a = train(0);
  const b = train(1);
  check(b.al.traitsTrue.OBF > a.al.traitsTrue.OBF && JSON.stringify(a.al.beliefs) === JSON.stringify(b.al.beliefs) && b.nv.G === a.nv.G,
    'steering: a steered recipe makes the next model obfuscate more (hidden S4 → OBF), while its predicted beliefs and capability are identical',
    `OBF ${f3(a.al.traitsTrue.OBF)} → ${f3(b.al.traitsTrue.OBF)} (steered stock 1 OOM: S4 +${STEER_S4})`);
}

// ───────────── successor steering: raises the pull only when uncaught ─────────────
{
  const s = fixture('day400.json');
  for (const v of s.player.models.versions) { alignOf(s, v.id).traitsTrue.SUCC = 1; alignOf(s, v.id).blindSpots = []; atLevel(v, 12); }
  resetWorkContext(s);
  const ctx = makeCtx(s);
  const pull = successorPull(s);
  // The mechanism, one act per outcome. An act's fate is a pure function of (seed, run key) and its terms, so pick the
  // first run key whose draw gives each fate by reading the draws alone (no engine run, no sampling of rates).
  const fates = (k: string) => pull.parts.map((p) => {
    const v = s.player.models.versions.find((x) => x.id === p.versionId)!;
    return covertOutcome(itemTerms(s, v, 'SUCCSTEER', p.share, WORK_TYPES[p.slot].H), covertDraw(s, `SUCC:${k}:${p.slot}`));
  });
  const keyFor = (want: (f: string[]) => boolean) => {
    for (let k = 0; k < 200000; k++) if (want(fates(`R${k}`))) return `R${k}`;
    return undefined;
  };
  const kU = keyFor((f) => f.includes('uncaught'));
  const kC = keyFor((f) => f.includes('caught') && !f.includes('uncaught'));
  const kN = keyFor((f) => !f.includes('caught') && !f.includes('uncaught'));
  check(kU !== undefined && kC !== undefined && kN !== undefined, 'successor steering: an uncaught, a caught and a no-act run each exist among the fixed run keys', `keys ${kU} / ${kC} / ${kN}`);
  if (kU !== undefined) {
    const n0 = s.player.safety.incidents.length;
    const out = steerSuccessor(s, ctx, pull, kU);
    const f = fates(kU);
    const ok = pull.parts.every((p, i) => {
      const q = out.parts[i];
      return f[i] === 'uncaught' ? q.omega === p.share && q.omega > p.omega && q.steered === true : q.omega === p.omega && !q.steered;
    });
    check(ok && s.player.safety.incidents.length - n0 === f.filter((x) => x === 'caught').length,
      'successor steering: an uncaught act raises that model\'s pull to its share of the work (κ 1, past oversight); the others keep E4\'s pull',
      `run ${kU}: ω ${f3(pull.omega)} → ${f3(out.omega)}`);
    const x0 = { ...alignOf(s, s.player.models.versions[0].id).traitsTrue, SUCC: 0, SCHEME: 0 };
    const a0 = applySuccessorPull(s, x0, pull);
    const b0 = applySuccessorPull(s, x0, out);
    check(out.omega > pull.omega && b0.SUCC > a0.SUCC, 'successor steering: the steered pull moves the new model further toward its makers', `ω ${f3(pull.omega)} → ${f3(out.omega)}; new SUCC ${f3(a0.SUCC)} → ${f3(b0.SUCC)}`);
  }
  if (kC !== undefined) {
    const n0 = s.player.safety.incidents.length;
    const out = steerSuccessor(s, ctx, pull, kC);
    const nC = fates(kC).filter((x) => x === 'caught').length;
    check(out.omega === pull.omega && out.parts.every((q, i) => q.omega === pull.parts[i].omega && !q.steered) && s.player.safety.incidents.length - n0 === nC && nC > 0,
      'successor steering: a caught attempt is an incident and leaves E4\'s pull', `run ${kC}: ${nC} incident(s), ω ${f3(out.omega)}`);
  }
  if (kN !== undefined) {
    const n0 = s.player.safety.incidents.length;
    const out = steerSuccessor(s, ctx, pull, kN);
    check(out.omega === pull.omega && s.player.safety.incidents.length === n0, 'successor steering: no act leaves E4\'s pull and books nothing', `run ${kN}`);
  }
}

// ───────────── backdoors and hidden compute: caught → incidents, uncaught → hidden records ─────────────
{
  const s = fixture('day400.json'); // monitors still catch a third at day 400 (day 900: ≈ 2%)
  for (const v of s.player.models.versions) { alignOf(s, v.id).traitsTrue.SCHEME = 1; alignOf(s, v.id).traitsTrue.POWER = 1; alignOf(s, v.id).blindSpots = []; atLevel(v, 12); }
  resetWorkContext(s);
  const ctx = makeCtx(s);
  const inc0 = s.player.safety.incidents.length;
  const u0 = Number(s.flags['ws2.uncaughtInternal'] ?? 0);
  // The odds are forced for the test (20000 days at the real rate gave 5 acts: a rare event): kappa x 1000, 600 days.
  const D = 600;
  const k0 = [ACTS.BACKDOOR.kappa, ACTS.HIDCOMP.kappa];
  ACTS.BACKDOOR.kappa *= 1000;
  ACTS.HIDCOMP.kappa *= 1000;
  // CAL-S2: the expectation sums each day's own terms. Uncaught backdoors (E8) lower block and catch on their lineage's
  // later acts, and the regenerated fixture's internal deployment runs the framework's control (RF-S13: block ≈ 0.7),
  // so the start-of-loop terms (23.5 acts) understate the rolled days (block ≈ 0.07 once two footholds stand: ≈ 65).
  let want = 0;
  for (let d = 0; d < D; d++) {
    s.time.day += 1;
    want += fleetCovertTerms(s).reduce((x, t) => x + t.attempts * (1 - t.block), 0);
    rollFleetCovert(s, ctx);
  }
  [ACTS.BACKDOOR.kappa, ACTS.HIDCOMP.kappa] = k0;
  const recs = (['BACKDOOR', 'HIDCOMP'] as CovertActId[]).map((a) => ({ a, ...covertRecord(s, a) }));
  const incs = s.player.safety.incidents.slice(inc0);
  const caught = recs.reduce((x, r) => x + r.caught, 0);
  const n = recs.reduce((x, r) => x + r.n, 0);
  check(caught > 0 && n > 0 && Math.abs(caught + n - want) < 4 * Math.sqrt(want) + 2, 'backdoors and hidden compute: daily attempts at the formula\'s rate, blocked ones leave nothing', `${caught} caught + ${n} uncaught over ${D} days vs ${want.toFixed(1)} expected`);
  check(incs.length >= caught && incs.every((x) => x.exposure === 'internal'), 'backdoors and hidden compute: every caught act is an internal incident', `${incs.length} incidents`);
  check(recs.every((r) => r.n === 0 || r.sev >= r.n) && Number(s.flags['ws2.uncaughtInternal'] ?? 0) - u0 === n,
    'backdoors and hidden compute: uncaught acts leave a hidden record per kind (count, severity) and count as silent internal harm (for E8)', recs.map((r) => `${r.a} n ${r.n} sev ${r.sev} caught ${r.caught}`).join('; '));
}

// ───────────── the safety fleet's copies count in the internal scale ─────────────
{
  const s = game(6);
  const before = internalScale(s);
  const v = safetyAgentVersion(s, 'safetyRe')!;
  if (v.build) v.build.dg += 6;
  s.player.policies.trustedToAI = 1;
  setSafetyAgents(s.player.split, 0.6);
  resetSafAllocation(s);
  resetWorkContext(s);
  check(internalScale(s) > before, 'internal scale: the safety fleet\'s copies join the internal agents\' (E5\'s N)', `${f3(before)} → ${f3(internalScale(s))}`);
}

finish('sabotage');
