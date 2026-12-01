// Model v3 E13: the safety ideas P14, P15, P23, P27 act through the v3 safety mechanisms with typed, sourced sizes
// (data/v2/safetyIdeas.ts; engine safety/ideas.ts). Owner: WS2.
//   P14 interp-guided training      post-train trait growth × (1 − d_t), d_t = WB probe detection (decays with capability);
//                                   Goodhart: WB masks + 0.3·d_t, so steering fades as the probes go blind
//   P15 AI-assisted oversight       suite hardening by the safety agents (E2's AI share A of SAF_EXP): cash, cut; collusion
//   P23 faithful-CoT architecture   −0.29 OOM, FLOP per token ×1.2, monitorability 0.98; S4 and COT masks × 0.5 when
//                                   trained against a CoT monitor; CoT controllability × 0.5 (CoT monitors stay strong)
//   P27 automated alignment research at scale   SAF_* fit +0.3 OOM and agenda automation halfway to 1 (E2 labour);
//                                   no flat speed factor; FALSE risk rides on the larger AI share
// Model v3 E14: F44 (AARs, the `flag:aar` finding) = + Δ_bm of SAF_* fit on AG18 / AG03 / AG16 line work; AG17's
// science teams = a harness scaffold (+0.3 OOM × √(capacity ÷ SERIOUS_CAP)) on the safety package.
// GUARDS the four safety ideas' mechanisms (constructed states, day-400 fixture). No sim. About 10 CPU-s. Tier: quick.
// The hygiene lints that used to end this file (no flat agenda factor, ideas read only in their mechanism, RefBot researches
// none, only RefBot hands work to AI) are deleted: one-off removal checks (TESTING §4); see the G2 report for a lint-* home.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENDA_BY_ID, LINE_MULT_MAX, SERIOUS_CAP } from '../../src/data/v2/agendas';
import { COPY_COLLUSION } from '../../src/data/v2/features';
import { POST_COT, REFERENCE_POST } from '../../src/data/v2/runDesign';
import { AG17_HARNESS, F44_AAR, FAITHFUL_COT, P14_STEER, P15_OVERSIGHT, P27_AAR } from '../../src/data/v2/safetyIdeas';
import { CAPACITY_UNIT, lineNodeId } from '../../src/data/v2/tree';
import { TOP_SD } from '../../src/data/v2/workTypes';
import { SUITE_HARDEN } from '../../src/data/v2/suites';
import { TRAIT_START } from '../../src/data/v2/traits';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { ag17HarnessOom, safetyLabour, sdAIOf } from '../../src/engine/v2/departments/workfit';
import { postEffect } from '../../src/engine/v2/models/design';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { planRun } from '../../src/engine/v2/models/runs';
import { completeSuiteWork, exploitFloor, hardenCut, suiteWorkCost, suiteWorkEffect } from '../../src/engine/v2/models/suites';
import { cotControllability, familyDetection, familyPenalty } from '../../src/engine/v2/safety/detection';
import { versionOom } from '../../src/engine/v2/safety/oversight';
import { oomOfLevel } from '../../src/engine/v2/core/capScale';
import { unlockItem } from '../../src/engine/v2/safety/items';
import { aarAuto, aarFindingOom, aiOversight, probeSteer, steerGrowth } from '../../src/engine/v2/safety/ideas';
import { lineLabour, resetSafAllocation } from '../../src/engine/v2/safety/lineProjects';
import { addSafeguard } from '../../src/engine/v2/core/safeguards';
import { researchMods } from '../../src/engine/v2/departments/workfit';
/** RD-R02b: lineSpeed is gone; a line's speed is the shared research modifiers. */
const lineSpeed = (s: GameStateV2, _ag: string) => researchMods(s).speed;
import { applyRunToTraits, playerEnv, postSignals } from '../../src/engine/v2/safety/traits';
import { stepTraits, zeroSignals } from '../../src/engine/v2/core/traitGraph';
import { gOfLevel } from '../../src/engine/v2/core/capScale';
import type { GameStateV2, ModelVersion, PostDesign, Team, TraitId, TrainingRun } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish, setSafetyAgents, pushVersionCopy } from './lib';
import { publishLanes } from '../../src/engine/v2/departments/staffLanes';
import { safetyAgents } from '../../src/engine/v2/departments/split';
import { alignOf, aligned, type AlignedVersion } from '../../src/engine/v2/safety/align';

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const game = () => newGame(defaultSetupV2({ world: 'tl-central', alignment: 'medium', seed: 2027, tutorial: false }));
const fixture = (n: string) => deserialize(readFileSync(join(FIXTURE_DIR, n), 'utf8'));
const adopt = (s: GameStateV2, id: string) => { s.player.tree[id] = { status: 'known', progress: 1 }; resetSafAllocation(s); publishLanes(s); };
const post = (o: Partial<PostDesign> = {}): PostDesign => ({ ...REFERENCE_POST, methods: [], ...o });
/** Hand safety work to the agents: Trusted to AI t on the internal model with 20% of the safety pool. */
function trust(s: GameStateV2, t: number) {
  s.player.policies.trustedToAI = t;
  setSafetyAgents(s.player.split, Math.max(safetyAgents(s.player.split), 0.2));
  resetSafAllocation(s); publishLanes(s);
}

/** The day-400 fixture has its safety scientists on no line, and SAF_IDEAS is the humans' scientists on lines (workfit humansOf):
 *  put the first safety science team on a line so the ideas labour exists. */
function staffLine(s: GameStateV2) {
  const sci = s.player.teams.find((t) => t.role === 'sci' && t.dept === 'saf') as Team;
  sci.projectId = lineNodeId('AG08');
  sci.manual = true;
  resetSafAllocation(s); publishLanes(s);
}

/** A post-training run on the start model's lineage: the new version (a copy of V0) after applyRunToTraits. */
function postRun(s: GameStateV2, design: PostDesign, from?: ModelVersion): ModelVersion {
  const v0 = from ?? s.player.models.versions[0];
  const nv: ModelVersion = clone(v0);
  nv.id = `VN${s.player.models.versions.length}`;
  nv.parentVersionId = v0.id;
  nv.design = { ...design };
  s.player.models.bases[0].blindSpots = [];
  alignOf(s, v0.id).blindSpots = [];
  const run = { id: `R${nv.id}`, kind: 'post', name: 'post', startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: v0.baseId, post: design } as unknown as TrainingRun;
  applyRunToTraits(s, makeCtx(s), run, nv);
  s.player.models.versions.push(nv);
  return nv;
}

// ───────────────────────────── P14 interp-guided training ─────────────────────────────
{
  const s = game();
  const v0 = s.player.models.versions[0];
  check(Object.keys(probeSteer(s, aligned(s, v0))).length === 0, 'P14: no steering before it is adopted');
  adopt(s, 'P14');
  const d = probeSteer(s, aligned(s, v0));
  // The detection of each covered trait is the WB instruments' combined detection at the version's capability times the
  // family penalty (the engine's own functions on the same inputs); a trait no WB instrument covers is not steered.
  const v = aligned(s, v0);
  const want = (t: TraitId) => Math.min(1, familyDetection(s, t, 'WB', versionOom(s, v0)) * familyPenalty(s, v, t, 'WB'));
  const covered = (['AF', 'SCHEME'] as TraitId[]).every((t) => (d[t] ?? 0) > 0 && near(d[t] as number, want(t), 1e-12));
  const none = (['SYC', 'HONEST'] as TraitId[]).every((t) => d[t] === undefined && familyDetection(s, t, 'WB', versionOom(s, v0)) === 0);
  check(covered && none, "P14: the steering strength is the WB probes' detection of each trait they cover (instrument coverage × strength, combined, × the family penalty); none on a trait they do not cover (SYC, HONEST)",
    Object.entries(d).map(([k, x]) => `${k} ${x!.toFixed(3)}`).join(' '));
  // The size on the trait step: growth × (1 − k·d) exactly (no removal: a step without a post design).
  const env = playerEnv(s, { ...TRAIT_START }, { ...zeroSignals(), S1: 0.6, S2: 0.6, S3: 0.6, S7: 0.6 }, 0.6, undefined, 'L-test');
  const x1 = stepTraits({ ...TRAIT_START }, env);
  const x2 = stepTraits({ ...TRAIT_START }, { ...env, growthBy: steerGrowth({ AF: 0.5 }) });
  const r = (x2.AF - TRAIT_START.AF) / (x1.AF - TRAIT_START.AF);
  check(x1.AF > TRAIT_START.AF && near(r, 1 - P14_STEER.k * 0.5, 1e-9), 'P14: a steered trait grows × (1 − k·d) on the trait step (k = 1: d 0.5 → half the growth)',
    `ΔAF ${(x1.AF - TRAIT_START.AF).toFixed(4)} → ${(x2.AF - TRAIT_START.AF).toFixed(4)} (×${r.toFixed(3)})`);
  // Decays with capability (E6): the same probes on a far more capable model.
  // RD-U02: versionOom reads the version's true G (no longer the inverse of its Lg), so the capable model sets both.
  const vHi = { ...aligned(s, v0), Lg: 14.5, G: gOfLevel(s.hidden.timeline, 14.5) };
  const dHi = probeSteer(s, vHi);
  check((dHi.AF ?? 0) > 0 && (dHi.AF ?? 0) < (d.AF ?? 0) * 0.9, 'P14: steering fades with capability (E6 decay in OOM: the same probes on a far more capable model, L 14.5; a direction check, the size is the tool strength curve)', `AF d ${(d.AF ?? 0).toFixed(3)} (L ${v0.Lg}) → ${(dHi.AF ?? 0).toFixed(3)} (L 14.5)`);
  // A full post-training run: same state with and without P14.
  const run = (withP14: boolean) => {
    const g = game();
    if (withP14) adopt(g, 'P14');
    const before = probeSteer(g, { ...aligned(g, g.player.models.versions[0]), blindSpots: [] });
    const nv = postRun(g, post());
    return { nv, al: alignOf(g, nv.id), before, g };
  };
  const a = run(false);
  const b = run(true);
  const lower = (['AF', 'SCHEME', 'CONCEAL', 'SAND'] as const).filter((t) => b.al.traitsTrue[t] < a.al.traitsTrue[t] - 1e-9);
  check(lower.length === 4 && b.al.traitsTrue.SYC === a.al.traitsTrue.SYC, 'P14: a post-training run grows the probed traits less (AF, SCHEME, CONCEAL, SAND); unprobed SYC is unchanged',
    `AF ${a.al.traitsTrue.AF.toFixed(4)} → ${b.al.traitsTrue.AF.toFixed(4)}, SCHEME ${a.al.traitsTrue.SCHEME.toFixed(4)} → ${b.al.traitsTrue.SCHEME.toFixed(4)}`);
  const mAF = b.al.masks.AF?.WB ?? 0;
  check(near(mAF, P14_STEER.mask * (b.before.AF ?? 0), 1e-9) && (a.al.masks.AF?.WB ?? 0) === 0,
    'P14 Goodhart: the steered version\'s WB mask on AF = 0.3 × its steering strength (E24 masks); none without P14',
    `mask ${mAF.toFixed(4)} = 0.3 × ${(b.before.AF ?? 0).toFixed(4)}`);
  // The masks are inherited and read by the next run's steering: P14 blinds its own probes.
  const dNext = probeSteer(b.g, aligned(b.g, b.nv));
  const v2 = postRun(b.g, post(), b.nv);
  check((dNext.AF ?? 0) < (b.before.AF ?? 0) && (alignOf(b.g, v2.id).masks.AF?.WB ?? 0) > mAF,
    'P14 Goodhart compounds: the child inherits the mask, the probes read less of it, and the next steered run masks more',
    `d ${(b.before.AF ?? 0).toFixed(3)} → ${(dNext.AF ?? 0).toFixed(3)}; mask ${mAF.toFixed(3)} → ${(alignOf(b.g, v2.id).masks.AF?.WB ?? 0).toFixed(3)}`);
  check(probeSteer(b.g, aligned(b.g, b.nv), true).AF !== undefined, 'P14: the predicted beliefs use the believed steering (posterior efficacy, measured level)');
}

// ───────────────────────────── P15 AI-assisted oversight ─────────────────────────────
{
  const s = fixture('day400.json');
  const base = suiteWorkCost(s, 'swe', 'harden').cashB;
  const cut0 = hardenCut(s);
  adopt(s, 'P15');
  check(near(cut0, SUITE_HARDEN.cut, 1e-12) && aiOversight(s).A === 0 && suiteWorkCost(s, 'swe', 'harden').cashB === base && hardenCut(s) === cut0,
    'P15: nothing changes while no safety work is handed to AI (Trusted to AI 0)', `cash $${(base * 1000).toFixed(1)}M, cut ${cut0}`);
  trust(s, 1);
  const o = aiOversight(s);
  const A = safetyLabour(s).exp.A;
  const iv = internalVersion(s)!;
  const sv = s.player.models.versions.find((v) => v.id === s.player.agents.safetyRe.versionId) ?? iv;
  check(o.A > 0 && near(o.A, A, 1e-12) && suiteWorkCost(s, 'swe', 'harden').cashB < base && near(suiteWorkCost(s, 'swe', 'harden').cashB, base * (1 - A * (1 - P15_OVERSIGHT.aiCostRatio)), 1e-12),
    'P15: the safety agents do the AI share A of SAF_EXP (E2) of the red-teaming at $4/h vs $150/h: cash × (1 − A·(1 − 4/150))',
    `A ${A.toFixed(3)}; cash $${(base * 1000).toFixed(1)}M → $${(suiteWorkCost(s, 'swe', 'harden').cashB * 1000).toFixed(1)}M`);
  check(o.collusion && sv.baseId === iv.baseId && near(o.Aeff, A * (1 - COPY_COLLUSION), 1e-12) && near(hardenCut(s), SUITE_HARDEN.cut * (1 + P15_OVERSIGHT.criticGain * A * (1 - COPY_COLLUSION)), 1e-12),
    'P15 collusion: a critic of the trained model\'s lineage counts × (1 − 0.4) (E6/J2 same-lineage rule); cut = 0.4 × (1 + 0.5·A_eff)',
    `cut ${SUITE_HARDEN.cut} → ${hardenCut(s).toFixed(4)}`);
  // CP3 rewrite (SR-13): the comms lockdown is a safeguard item on the internal deployment (replaces owning T-LOCK).
  const dep = s.player.deployments.find((d) => d.channel === 'internal' && d.status === 'live');
  if (dep) {
    const was = { owned: !unlockItem(s, 'T-LOCK'), edits: { ...s.player.safety.staff.edits } };
    const why = addSafeguard(s, dep, 'lockdown');
    check(!why && near(aiOversight(s).Aeff, A * (1 - COPY_COLLUSION * 0.5), 1e-12), 'P15 collusion: a comms lockdown (safeguard item) halves the penalty (as for monitors)', why ?? '');
    if (!was.owned) delete s.player.safety.items['T-LOCK'];
    s.player.safety.staff.edits = was.edits;
  }
  // A critic from another lineage: full credit.
  const other: ModelVersion = { ...clone(sv), id: 'V-other', baseId: 'B-other' };
  s.player.models.bases.push({ ...clone(s.player.models.bases.find((b) => b.id === sv.baseId)!), id: 'B-other', lineage: 'L-other' });
  pushVersionCopy(s, other, sv.id);
  s.player.agents.safetyRe.versionId = other.id;
  resetSafAllocation(s); publishLanes(s);
  const o2 = aiOversight(s);
  check(!o2.collusion && o2.A > 0 && near(o2.Aeff, o2.A, 1e-12), 'P15: a critic from another lineage gets full credit', `A ${o2.A.toFixed(3)}, A_eff ${o2.Aeff.toFixed(3)}`);
  // End to end: the finished pass uses the previewed cut.
  const x = s.player.suites.swe!.exploit;
  const eff = suiteWorkEffect(s, 'swe', 'harden');
  completeSuiteWork(s, makeCtx(s), 'swe:harden');
  const fl = Math.min(x, exploitFloor('swe'));
  check(near(s.player.suites.swe!.exploit, eff.exploit[1], 1e-12) && near(s.player.suites.swe!.exploit, fl + (x - fl) * (1 - hardenCut(s)), 1e-12) && hardenCut(s) > SUITE_HARDEN.cut,
    'P15: the finished hardening pass applies the previewed deeper cut', `exploitable ${(x * 100).toFixed(2)}% → ${(s.player.suites.swe!.exploit * 100).toFixed(2)}% (cut ${hardenCut(s).toFixed(3)} vs 0.4)`);
}

// ───────────────────────────── P23 faithful-CoT architecture ─────────────────────────────
{
  check(POST_COT.faithful.dg === FAITHFUL_COT.dOom && near(postEffect(post({ cot: 'faithful' })).dg - postEffect(post()).dg, -0.29, 1e-12)
    && near(postEffect(post({ cot: 'faithful' })).serve / postEffect(post()).serve, 1.2, 1e-12) && POST_COT.faithful.monitorability === 0.98,
    'P23: the faithful option costs −0.29 OOM of effective compute and × 1.2 serving FLOP per token; monitorability 0.98');
  const s = game();
  s.player.tree.P23 = { status: 'known', progress: 1 };
  const pv = planRun(s, { kind: 'post', baseId: 'B0', post: post() });
  const pf = planRun(s, { kind: 'post', baseId: 'B0', post: post({ cot: 'faithful' }) });
  check(!pf.reason && near(pf.g.G - pv.g.G, FAITHFUL_COT.dOom, 1e-9) && near(pf.prediction.fpt / pv.prediction.fpt, FAITHFUL_COT.fptMult, 1e-9),
    'P23: the run card shows the cost: G −0.29 OOM, serving cost (→ FLOP per token) × 1.2', `G ${pv.g.G.toFixed(3)} → ${pf.g.G.toFixed(3)}; fpt ${pv.prediction.fpt.toExponential(3)} → ${pf.prediction.fpt.toExponential(3)}`);
  const vs = postSignals(s, post({ methods: ['against:T-COTMON'] })).S4;
  const fs = postSignals(s, post({ cot: 'faithful', methods: ['against:T-COTMON'] })).S4;
  check(near(vs, 0.8, 1e-12) && near(fs, 0.8 * (1 - FAITHFUL_COT.resist), 1e-12) && postSignals(s, post({ cot: 'faithful' })).S4 === 0,
    'P23: training against a CoT monitor gives S4 0.8 on visible reasoning, × (1 − 0.5) on faithful reasoning (0 without it)', `${vs} vs ${fs}`);
  // COT masks from training against the CoT monitor: halved.
  const masks = (cot: PostDesign['cot']) => {
    const g = game();
    g.player.tree.P23 = { status: 'known', progress: 1 };
    const nv = postRun(g, post({ cot, methods: ['against:T-COTMON'] }));
    return alignOf(g, nv.id).masks.RH?.COT ?? 0;
  };
  const mv = masks('visible');
  const mf = masks('faithful');
  check(mv > 0.3 && near(mf / mv, 1 - FAITHFUL_COT.resist, 0.03), 'P23: training against the CoT monitor masks RH from COT tools half as much on a faithful run (Goodhart × 0.5)',
    `mask ${mv.toFixed(3)} vs ${mf.toFixed(3)}`);
  // CoT monitors stay strong: the controllability that blinds them is halved.
  const v0 = s.player.models.versions[0];
  const at = (cot: PostDesign['cot'], mon: number): AlignedVersion => ({ ...aligned(s, v0), Lg: 12, G: gOfLevel(s.hidden.timeline, 12), monitorability: mon, design: post({ cot }), masks: { ...alignOf(s, v0.id).masks, SCHEME: {} }, blindSpots: [] });
  const pV = familyPenalty(s, at('visible', 0.9), 'SCHEME', 'COT');
  const pF = familyPenalty(s, at('faithful', 0.98), 'SCHEME', 'COT');
  const ctl = cotControllability(oomOfLevel(s.hidden.timeline, 12)); // RD-L05: ctl takes OOM above V0
  check(near(pV, 0.9 * (1 - Math.max(ctl, 0)), 0.02) && near(pF, 0.98 * (1 - ctl * (1 - FAITHFUL_COT.resist)), 0.02) && pF > 2 * pV,
    'P23: at L 12 the CoT family sees a faithful model × 0.98·(1 − ctl/2) instead of × 0.9·(1 − ctl): CoT monitors (AG09) stay strong',
    `ctl ${ctl.toFixed(3)}; COT penalty visible ${pV.toFixed(3)}, faithful ${pF.toFixed(3)}`);
}

// ───────────────────────────── P27 automated alignment research at scale ─────────────────────────────
{
  const s = fixture('day400.json');
  trust(s, 1);
  const before = safetyLabour(s);
  const sp = (['AG01', 'AG08', 'AG12'] as const).map((a) => lineSpeed(s, a));
  const ll = (['AG01', 'AG08', 'AG12'] as const).map((a) => lineLabour(s, a));
  adopt(s, 'P27');
  const after = safetyLabour(s);
  check(near(after.exp.fit.fit - before.exp.fit.fit, P27_AAR.fitOom, 1e-9) && near(after.ideas.fit.fit - before.ideas.fit.fit, P27_AAR.fitOom, 1e-9)
    && after.exp.fit.a > before.exp.fit.a && after.exp.A > before.exp.A,
    'P27: the AAR harness adds +0.3 OOM of fit to the safety package on SAF_EXP and SAF_IDEAS (coverage and the AI share rise)',
    `SAF_EXP a ${before.exp.fit.a.toFixed(3)} → ${after.exp.fit.a.toFixed(3)}, SAF_IDEAS a ${before.ideas.fit.a.toFixed(3)} → ${after.ideas.fit.a.toFixed(3)}`);
  check(near(aarAuto(s, AGENDA_BY_ID.AG12.auto), 0.6, 1e-12) && near(aarAuto(s, AGENDA_BY_ID.AG01.auto), 0.8, 1e-12) && aarAuto(s, AGENDA_BY_ID.AG08.auto) === 1,
    'P27: each agenda\'s automation factor closes half its gap to 1 (AG12 0.2 → 0.6, AG01 0.6 → 0.8, AG08 stays 1)');
  const ll2 = (['AG01', 'AG08', 'AG12'] as const).map((a) => lineLabour(s, a));
  check(ll2.every((x, i) => x.exp > ll[i].exp && x.aiShare > ll[i].aiShare) && ll2[2].aiShare / ll[2].aiShare > ll2[1].aiShare / ll[1].aiShare,
    'P27 raises safety AI labour on every line (m_exp and the AI share), most on the hard-to-check ones (AG12 > AG08)',
    ['AG01', 'AG08', 'AG12'].map((a, i) => `${a} m ${ll[i].exp.toFixed(2)} → ${ll2[i].exp.toFixed(2)}, AI ${ll[i].aiShare.toFixed(3)} → ${ll2[i].aiShare.toFixed(3)}`).join('; '));
  check((['AG01', 'AG08', 'AG12'] as const).every((a, i) => lineSpeed(s, a) === sp[i]), 'P27: no flat speed factor any more (lineSpeed unchanged by it)');
  const s0 = fixture('day400.json');
  const z0 = lineLabour(s0, 'AG12');
  adopt(s0, 'P27');
  check(lineLabour(s0, 'AG12').aiShare === 0 && z0.aiShare === 0, 'P27: nothing without safety work handed to AI (no AI-done work to sabotage)');
}

// ───────────────────────────── F44 and AG17's harness (model v3 E14) ─────────────────────────────
{
  const AGS = ['AG18', 'AG03', 'AG16', 'AG08', 'AG12'] as const;
  const s = fixture('day400.json');
  staffLine(s);
  trust(s, 1);
  const sp = AGS.map((a) => lineSpeed(s, a));
  const ll = AGS.map((a) => lineLabour(s, a));
  s.flags['ws2.aar'] = s.time.day; // F44 found
  resetSafAllocation(s); publishLanes(s);
  const ll2 = AGS.map((a) => lineLabour(s, a));
  const dBM = s.hidden.timeline.v3.dBM;
  check(F44_AAR.agendas.every((a) => aarFindingOom(s, a) === F44_AAR.gapBM * dBM) && aarFindingOom(s, 'AG08') === 0 && aarFindingOom(fixture('day400.json'), 'AG18') === 0,
    'F44: + one median-to-best gap Δ_bm of SAF_* fit on AG18 / AG03 / AG16 line work once found; nothing elsewhere or before', `Δ_bm ${dBM}`);
  check([0, 1, 2].every((i) => ll2[i].exp > ll[i].exp && ll2[i].ideas > ll[i].ideas && ll2[i].aiShare > ll[i].aiShare) && [3, 4].every((i) => ll2[i].exp === ll[i].exp && ll2[i].aiShare === ll[i].aiShare),
    'F44 raises AI labour (m_exp, m_ideas) and the AI share (the sabotage weight) on the benchmarked lines only',
    AGS.map((a, i) => `${a} m_exp ${ll[i].exp.toFixed(2)} → ${ll2[i].exp.toFixed(2)}, m_ideas ${ll[i].ideas.toFixed(2)} → ${ll2[i].ideas.toFixed(2)}, AI ${ll[i].aiShare.toFixed(3)} → ${ll2[i].aiShare.toFixed(3)}`).join('; '));
  check(AGS.every((a, i) => lineSpeed(s, a) === sp[i]), 'F44: no flat speed factor (lineSpeed unchanged by it)');
  // AI taste on the benchmarked lines: + TOP_SD per Δ_bm (the best human).
  const sl = safetyLabour(s);
  check(near(sdAIOf(s.hidden.timeline, sl.ideas.fit.fit + aarFindingOom(s, 'AG18'), 'SAF_IDEAS') - sl.sdAI, TOP_SD * F44_AAR.gapBM, 1e-6), 'F44: AI taste on those lines + 3.09 SD (best-human level)');
  const s0 = fixture('day400.json');
  staffLine(s0);
  s0.flags['ws2.aar'] = s0.time.day;
  resetSafAllocation(s0); publishLanes(s0);
  check(lineLabour(s0, 'AG18').exp === 1 && lineLabour(s0, 'AG18').aiShare === 0, 'F44: nothing without safety work handed to AI');

  // AG17's science teams: a harness scaffold on the safety package.
  const a = fixture('day400.json');
  trust(a, 1);
  const b0 = safetyLabour(a);
  const l0 = lineLabour(a, 'AG08');
  const sci = a.player.teams.find((t) => t.role === 'sci' && t.dept === 'saf') as Team;
  a.player.teams.push({ ...sci, id: 'e14-ag17', heads: CAPACITY_UNIT * SERIOUS_CAP, specialty: undefined, projectId: lineNodeId('AG17'), manual: true } as Team);
  resetSafAllocation(a); publishLanes(a);
  const b1 = safetyLabour(a);
  const l1 = lineLabour(a, 'AG08');
  check(near(ag17HarnessOom(a), AG17_HARNESS.fitOom, 1e-9) && near(b1.exp.fit.fit - b0.exp.fit.fit, AG17_HARNESS.fitOom, 1e-9) && near(b1.ideas.fit.fit - b0.ideas.fit.fit, AG17_HARNESS.fitOom, 1e-9),
    'AG17: a serious programme\'s science teams add +0.3 OOM of SAF_EXP / SAF_IDEAS fit to the safety package (harness scaffold)',
    `SAF_EXP a ${b0.exp.fit.a.toFixed(3)} → ${b1.exp.fit.a.toFixed(3)}`);
  check(l1.exp > l0.exp && l1.aiShare > l0.aiShare, 'AG17\'s harness raises AI labour on every line (coverage, not AI team-equivalents)', `AG08 m_exp ${l0.exp.toFixed(2)} → ${l1.exp.toFixed(2)}`);
  const big = a.player.teams.find((t) => t.id === 'e14-ag17') as Team;
  big.heads *= 100;
  resetSafAllocation(a); publishLanes(a);
  check(near(ag17HarnessOom(a), AG17_HARNESS.fitOom * Math.sqrt(LINE_MULT_MAX), 1e-9), 'AG17: the harness grows with √ capacity, capped at the old Major (×2.5)');
}

finish('safetyideas');
