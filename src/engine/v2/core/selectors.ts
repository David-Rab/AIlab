// EngineApi read selectors (V2-SPEC §2.1 "Selectors are the only path for the UI"). Owner: WS1 (re-exports owners').
//
// UI code imports from here (or src/engine/v2/index.ts) only. Selectors return what the PLAYER knows: measured
// levels, beliefs, intel. `selectHidden` is for the end screen only (scripts/v2/lint-hidden.ts enforces this).
import { bestLg, internalVersion, measuredLOf, PLAYER_ID } from '../models/labs';
import { predictBeliefs, runHack, runOmega } from '../safety/traits';
import { misalignment, type Signals } from './traitGraph';
import { sightLimitPoint } from '../safety/sightLimit';
import { levelOfOom, oomOfLevel } from './capScale';
import { strengthBelieved } from '../safety/techniques';
import { planRun, type LaunchRunParams } from '../models/runs';
import { leadDays } from '../actors/intel';
import type { DecisionSnapshot, GameStateV2, HiddenWorld, SignalId, TraitId } from '../types';
import { aligned } from '../safety/align';

export { production, responseCurves, RESPONSE_SCALES } from '../production/readout';
export type { ResponseCurves } from '../production/readout';
export { allocOf, SPLIT_LABEL } from '../departments/split';
export { alignmentEvalView, testGapView, type AlignmentEvalRow, type TestGapView } from '../safety/alignmentEvals';
// WS1 model / department selectors and helpers for the UI (visible data only).
export { adoptedDuring, idleTrainingShare, lentTrainingH100e, planRun, poolAllocation, POOL_SHARE_RANGE, RUN_POOL_DEFAULT, runEtaDays, runStall, serveTechMult, shareIfLaunched, streamShare, trainingFlopPerDay } from '../models/runs';
export type { BaseLimits } from '../models/runs';
export { buildEtas, buildPerDay, buildRates, buildWaitNew, featureInUse, featureUpkeepTW, LAUNCH_TW, pendingLaunch, productUpkeepTW, runSetupTW, runWaiting, upkeepLines, upkeepSplit, UPKEEP } from '../departments/build';
export type { UpkeepLine } from '../departments/build';
export { CERT_CASH, CERT_DAYS, CERT_FRICTION_CUT, CERT_SECTORS, needsCert } from '../../../data/v2/tools';
export { certHarnesses, certifiedHere, harnessesCertifying } from '../models/certs';
export { PARAM_RANGE, PARAM_SNAPS, REF_TPP, RL_BUDGET, STREAM_POOL_SHARE, STUDENT_DEFAULT, TPP_RANGE, TPP_SNAPS } from '../../../data/v2/runDesign';
export { fOver, flopOfDesign, paramsForFlop, servingFlop, tppLabel } from '../models/effective';
export { goodputOf, paramsOfVersion, runFlopPerShareDay } from '../models/runs';
export type { LaunchRunParams, RunPlan } from '../models/runs';
export { PARADIGM_BY_ID } from '../models/paradigms';
export { capEta, effortClassOf, effortOfNode, isCapProject, stagesOf } from '../models/research';
export { assignBlock, idleTeams, isProject, safIdleFlag, missingNeeds, nextLineProject, nodeDept, nodeKnown, nodeOdds, nodeStatus, optionLocked, projectCapacity, projectEta, projectRate, projectReady, projectTeams, teamGain as projectTeamGain, teamsOn, treeCounts } from '../models/tree';
export type { NodeStatus } from '../models/tree';
export { benchName, benchGen, measuredSd } from '../models/benchmarks';
export { evalDaysFor, evalDaysEstimate, evalCost, evalDepthView, evalMeasureView, evalPolicyView, evalQueueView, gateDepth, policyDepth } from '../models/evals';
export type { EvalCost, EvalDepthRow, EvalMeasureRow, EvalTaskView } from '../models/evals';
export { deployGate, CHANNEL_VARIANTS, distillationAccess, kycDemandFactor, KYC_REFUSE } from '../models/deployments';
export { bestMeasuredL, bestMeasuredVersion, internalVersion, measuredDomainOf, measuredLOf, versionById } from '../models/labs';
export { MILESTONE_NAMES } from '../models/capability';
export { baseLabel, namingChoice } from '../models/naming';
export { presetSplit, shareRefAt, SPLIT_KEYS, SPLIT_PRESETS } from '../departments/split';
export { AUTO_SPLIT_USES, autoSplitPlan, idleShares } from '../departments/autoSplit';
export { teamGain } from '../departments/teamActions';
export { aiShareByRole, buildCapacity, fillWeeks, fullTeamPayroll, keyOf, payrollOf, playerH, teamLabel, teamPayroll, teamsOfKey } from '../departments/teams';
export { labHeads, marketWage, offerOf, openPositions, outsideHeads, weeklyHires } from '../departments/market';
export { RUN_PARAM_DEFAULTS, baseFromParams, postFromParams } from '../models/actions';
export { AGAINST, monitorCatchAt } from './traitInputs';
export { FOLDED_METHODS, METHOD_BY_ID, METHODS, againstOptions, defaultMethods, methodPolicyOn, ownedMethods } from '../safety/methods';
export { plannedSightLimit, sightGrid, sightLimit } from '../safety/sightLimit';
export { leadDays, riskLevers, riskSources, RISK_LEVERS } from '../actors/intel';
export { raiseCeiling } from '../finance/equity';
// WS2 safety-panel selectors (beliefs, posteriors, incidents as the player sees them). `safetyTruth` is END SCREEN ONLY.
export { beliefView, findingRows, incidentRows, lineBadges, lineRows, riskFamilies, safetyTruth, safetyUtilisation, safetyView, techniqueRows, uModeCards, validationPanel } from '../safety/view';
export type { FindingRow, LineRow, SafetyUtilisation, TechniqueRow } from '../safety/view';
export { footholdView } from '../safety/footholdDetection';
export { controlView } from '../safety/control';
export { believedInternalOversight } from '../safety/believedOversight';
export type { FootholdRow } from '../safety/footholdDetection';
export { lineMult, lineResultsPerYear, posteriorBand, promisingIdle, safetyRe } from '../safety/agendas';
export { safetySpend, type SafetySpend, type SafetyNeedRow } from '../safety/spend';
export { basePressure, plannedPressure, postPressure, signalPushes, storedBaseRows, successorPullView, versionPressure } from '../safety/pressureView';
export type { FamilyId, ImitationView, PressureRow, PushTarget, RunPressure, SuccessorPartView, SuccessorPullView } from '../safety/pressureView';
export { INV_FTE, INV_MAX_DAYS } from '../safety/investigations';
export { safetyAgentVersion, safetyFleet, trustedShare } from '../safety/agents';
export { lineLabour } from '../safety/lineProjects';
// R7 internal agent packages (Lab › AI staff & needs).
export { agentVersion, newestInternal, monitorBudget, monitoredUses, monitorVersion, riskBadges, usesOf } from '../departments/agents';
export type { RiskBadge } from '../departments/agents';
export { agentChangeBlock, agentsView, toolingView, MONITOR_BUDGET_STEP, monitorAt, previewAgentChange, previewTrusted, withAgentChange } from '../departments/agentActions';
export type { AgentChange, AgentLane, AgentPreview, AgentsView } from '../departments/agentActions';
// WS5 world readouts (observables only).
export { automationShare, firmAdoption, remoteWorkAutomation, unemploymentChange12m, workUse, youthExposedEmployment } from '../worldfx/readouts';
// B3: the World panel's sector view (output-only).
export { sectorsView } from '../worldfx/sectorView';
export type { RegionWorkRead, SectorProviderRead, SectorRead } from '../worldfx/sectorView';
export { causeStrip } from './causes';
export { activeRivals } from '../models/labs';
export { dateOf, decimalYear, fmtDate, fmtMonth } from './time';

/** Measured general level of the internal-agent version (what the player sees in the top strip). */
export function measuredL(s: GameStateV2): number {
  return measuredLOf(s, internalVersion(s)).L;
}

/** The internal agent's measured level and whether it is still in evaluation (shown with an "evaluating" marker). */
export function internalEval(s: GameStateV2): { L: number; evaluating: boolean; name?: string } {
  const v = internalVersion(s);
  return { ...measuredLOf(s, v), ...(v ? { name: v.name } : {}) };
}

/** END SCREEN ONLY. The hidden truth of this world. */
export function selectHidden(s: GameStateV2): HiddenWorld {
  return s.hidden;
}

/** Snapshot stored with each decision for the end-screen causal replay (§5.4). Mixes truth: engine use only. */
export function decisionSnapshot(s: GameStateV2): DecisionSnapshot {
  const v = internalVersion(s);
  const rivals = s.rivals.filter((r) => r.core.status === 'active' && r.publicModel); // F7: a lead is read on public models
  const leadRival = rivals.length ? Math.min(...rivals.map((r) => leadDays(s, r.core.id).est)) : 0;
  return {
    L: v?.evals.measuredL ?? bestLg(s, PLAYER_ID),
    U: sightLimitPoint(s),
    cash: s.player.finance.cash,
    leadRival,
    leadChina: leadDays(s, 'china').est,
    misTrue: v ? misalignment(s.player.safety.models[v.id].traitsTrue) : 0,
  };
}

// ───────── M5 UX read-only selectors (Safety lab, Run designer). Player-visible data only. ─────────

/** Believed strength of a technique against capability level (Tools tab small multiples): strength at each level
 *  in `levels`, the level at which the overseen model reaches the tool's half-strength point (model v3 E6: oHalf OOM
 *  above the start model, as a level; undefined when it does not decay or lies beyond L 15), and the current measured
 *  level. */
export function techniqueCurve(s: GameStateV2, id: string, levels: number[]): { strength: number[]; halfL: number | undefined; L: number } | undefined {
  const t = s.player.safety.techniques[id];
  if (!t) return undefined;
  const w = s.hidden.timeline;
  const L = measuredLOf(s, internalVersion(s)).L;
  let halfL: number | undefined;
  if (t.k > 0 && t.oHalf < 1e8 && t.agenda !== 'AG05' && t.oHalf < oomOfLevel(w, 15)) halfL = Math.round(levelOfOom(w, t.oHalf) * 100) / 100;
  return { strength: levels.map((l) => strengthBelieved(s, t, oomOfLevel(w, l))), halfL, L };
}

/** Training-signal pressure of the run(s) that built a version (the player's own recipe). */
export function versionSignals(s: GameStateV2, versionId?: string): Partial<Record<SignalId, number>> {
  const v = (versionId ? s.player.models.versions.find((x) => x.id === versionId) : undefined) ?? internalVersion(s);
  return { ...(v?.build?.signals ?? {}) };
}

/** Run trait pressure (PLAN B3): the beliefs the engine would predict for the run's version (public edge weights,
 *  player moderators, safety-training removal), relative to the internal model's current beliefs. Visible only. */
export function runTraitPressure(s: GameStateV2, p: LaunchRunParams): Partial<Record<TraitId, number>> {
  const v = internalVersion(s);
  const prior = (v ? s.player.safety.models[v.id] : undefined)?.beliefs;
  if (!prior) return {};
  const plan = planRun(s, p);
  const base = p.baseId ? s.player.models.bases.find((b) => b.id === p.baseId) : undefined;
  const runLike = { kind: p.kind, name: p.kind, ...(p.grader ? { grader: p.grader } : {}), flopNeeded: plan.flopNeeded, ...(p.baseId ? { baseId: p.baseId } : {}), ...(p.post ? { post: p.post } : {}) };
  const om = runOmega(s, runLike);
  const lh = runHack(s, runLike).lambda; // E16: learned hacking from the planned run's suites and RL budget
  const next = predictBeliefs(s, prior, plan.prediction.signals as Signals, om.growth, p.kind === 'post' ? p.post : undefined, base?.lineage ?? 'L-unknown', om.safety, undefined, lh, plan.g.G > 0 ? plan.g.G : undefined, p.kind === 'base' || p.kind === 'continue', undefined, undefined, undefined, v ? aligned(s, v) : undefined); // SR-15: detection-gated removal through the believed stack on the internal model // E18: the AF gate at the planned model's G; E20: no E13 / E27 in pretraining
  const out: Partial<Record<TraitId, number>> = {};
  for (const t of Object.keys(next) as TraitId[]) out[t] = next[t].est - (prior[t]?.est ?? 0);
  return out;
}
export { WSL_TARGET_RANGE } from '../security/security';

// R6 products: readouts, live-edit previews and package helpers (visible data: measured levels, revenue).
export { productReadouts, previewDeployments, featureView, toolRivalsView, CONVERGED, marketBase } from '../worldfx/productView';
// MK-12: the Products screen's cards, totals strip and edit previews (market redesign).
export { productCardView, productCards, productsStrip, editDelta, lineupSwapOptions, lineupAddOptions, lineupRemovePreview, stancePreview, addableModels, toolsOn, moneyOf, workDoneOf, BUYER_GROUPS, SELLS_NOTHING } from '../worldfx/marketView';
export type { ProductCard, ProductsStrip, EditDelta, LineupOption, LineupCardRow, MarketNumbers, MoneyLine, TurnedAwayView, TurnedAwayTo, ToolsView, ToolOnProduct, CertView, BuyerGroupsView } from '../worldfx/marketView';
export { revenueTrend, customerDrift, limitReason, launchReady, winBack } from '../worldfx/productBoard';
export type { RevenueTrend, DriftDir, LaunchReady, WinBack } from '../worldfx/productBoard';
export { hubVerdicts, leadLanes, LIKELY_Z } from './hubView';
export type { HubBox, HubId, HubTone, LeadLane } from './hubView';
export { freeTierVersion, lineupVersions, studentToHold, tokEff, useHourCost } from '../worldfx/serving';
export { flopPerToken, researchMods } from '../departments/workfit';
export type { ProductRead, ProductEcon, EditPreview, MarketBase, CustomerView, CustomerSeg, FeatureView, FeatureKind, FeatureLine, LineupRow, ModelShort } from '../worldfx/productView';
export { editBlock, editedProduct, previewEdit } from '../models/productOps';
export type { ProductChanges } from '../models/productOps';
export { activeFeatures, catchRate, collusionTrait, sameLineage, featureBuildBlock, featureToggleBlock, isProduct, measuredHorizonH, monitorOverhead } from '../models/products';
export { type ControlReadout } from '../safety/oversight';
export { idleServing, servingPool } from '../worldfx/revenue';
// Model v3 V2b research UI: projects, recipe stacks, allocations, AI labour per work type, milestones, research speed.
export {
  STAGES, UNLOCK_STAGES, PROJECT_MAX_TEAMS, addableProjects, buildSplit, capPriorityList, capProjectView, engAllocView, milestoneViews,
  measuredDelta, otherEffectViews, reAllocView, safReAllocView, labSpeedView, softwareRate, stackViews, workTypeViews,
} from '../models/researchView';
export type { AdoptedView, AllocView, CapProjectView, ReNeedTotal, EffectRowView, MeasuredDelta, MilestoneView, NeedView, OtherEffectView, ResearchSpeedView, StackView, StageId, WorkTypeView } from '../models/researchView';
// Model v3 E11: the player's danger readout per product and internal lane, and the control readout (beliefs only).
export { CONTROL_BANDS, controlBand, controlReadout, dangerView } from '../safety/dangerView';
export type { ControlBand, ControlRead, DangerActRead, DangerLever, DangerRead } from '../safety/dangerView';
// SR-04: the SAFETY headline (Loss-of-control risk, "if it could act now") and its companion (Unstopped harm / yr).
export { lossOfControlRisk, unstoppedHarmPerYear } from '../safety/lossRisk';
export type { LossRisk } from '../safety/lossRisk';
export { ousterVote, ousterLive, ousterPassesBelow, OUSTER, OUSTER_BC, OUSTER_NOTICE_D, BC_WARN, BC_CLEAR, CRITICS, criticsAvailable, criticsSide, criticsSeat, trustVote } from '../finance/board'; // jank ST3 + FIN3b: board review, ouster vote, critics' seat
export { charterRights, charterHolds } from '../finance/charter'; // FIN3b: charter rights
export { teamCapacity } from '../departments/capacity';
