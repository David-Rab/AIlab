// Save format, state hash (V2-SPEC §2.5). Owner: WS1.
import type { GameStateV2 } from '../types';

/** Bump on any breaking change to types.ts. Saves are never migrated (the clean save break, UB-3 and N12): a save below
 *  MIN_SCHEMA_REV does not load and deserialize refuses it with OLD_SAVE_MESSAGE; MIN_SCHEMA_REV is raised to SCHEMA_REV at each
 *  break. History of the revs up to 112 is in git before N12. */
// 114 (npc): N12, the old NPC state is gone (RivalLab.phys, archetype, meters; SimpleModel traits). 113-115 (master): the
// data-centre redesign, the labour round, teams as whole chunks. 116: npc merged with master. 117: W1b, macro → the
// economy readouts. 118: W1c, the relations cluster is gone (relations, researchBodies, blocs, the relation fields of the old working-state block).
// 119: W1d, the gov, public and China actors are gone (s.gov, s.pub, china meters; setup gov/public/china).
// 121: W4, the public (s.public). 122: W5, the US government (s.usgov). 123: W6, the China government (s.chinagov;
// china.computeAbs → china.access). 124: W11b, the old working-state block is split into its owners (events.requests, player.security,
// player.actionDay, rivalIncidents, endingProgress, usgov.dpaAccepted, public.misalignLeakDay, world.gdp0, the market, npc and site fields).
// 125: weekly record series aiWork, aiIncome, robots (World tab tiles, W8b-3). 126: bal merged with master (series.GP, the public-model G per lab, F7).
// 127: F1, the diffused know-how level (research.diffused); NpcLabState.rec and SimpleModel.recG are gone.
// 128: corp, the corporate structure (design/corp/CORPORATE.md): player.charter, board without presets (extraSeats), setup.labKind/custom,
// finance.stratVoting, partner interest/renewal/distribution fields, the division budget for any owner; 'acquired' and 'nationalized' endings gone.
// 129: uifix, China's leadHist in days (usLeadOverChina, was months); LogEntry.tag, tagSeen, policies.splitLocks (optional).
// 130: hours, one serving queue and per-market work (design/MARKET-V4.md "Serving"): SectorState.Am, customer stocks per
// buyer market (fx.cust `<sector>:<market>`), fx.servedRev (fx.spillRev, fx.cutRev and fx.secReach gone).
// 131: hours, each market's AI work by level (design/MARKET-V4.md "Demand"): SectorState.cohorts replaces SectorState.Am.
// 132: hours, one store of business AI work per market × seller × tier (design/MARKET-V4.md "Demand", task S):
// SectorState.work replaces SectorState.cohorts and the business customer stocks; fx.chatShare replaces fx.cust.
// 133: pt-t10, weekly history of the money: series.profit, series.net and each product's hist (revenue, profit, volume).
// 134: DATA-TRAINING, data/evals/amplify/continual rebuilt (one text stock, stream share, evals as work).
// Safety rework branch (its own numbering from 133, parallel to master's 133–134):
// 133: safety rework DL2: edge grades and reveals removed from the safety department.
// 134: safety rework DL1: the folded unknown failure modes are gone (the per-world mode odds and the revealed-to-world list are removed).
// 135: safety rework R7, two safety AI staff jobs: agents.safety becomes agents.safetyRe + agents.safetySci; split.safetyAgents becomes split.safetyRe + split.safetySci.
// 136: safety rework R2, capability unlock projects run the candidate lifecycle: ProjectState.trial and the 'test' stage are gone.
// 137: safety rework H1: per-version alignment state (true traits, masks, U-modes, beliefs) moves from ModelVersion to player.safety.models[versionId].
// 141: safety rework R5a: instruments are owned items (SafetyDept.items); TechniqueState keeps methods and safeguards only (R5b moves methods too).
// 142: master (DATA-TRAINING rebuild, playtest fixes) merged into the safety rework.
// 143: safety rework H7: SafetyDept.endCheck (the stored end check: theta, takeover rows, loose copies, rogue); security.huntEnd.
// 144: safety rework H8: SafetyDept.deepLooks (heavy safety training asks for a deep look; the ws2.audit flags are gone).
// 145: safety rework R5b: methods are owned items too; TechniqueState keeps safeguards only.
// 146: safety rework H6: Incident.public (how an incident became public, read by the world) and public.incidentsRead.
// 147: safety rework R5c: safeguards are owned items too; SafetyDept.techniques and TechniqueState are gone (an unlock-only tool is its tree node known).
// 148: safety rework DL3: HiddenWorld.links = { k, w } (latents, difficultyMult, edgeWeights gone; doomThreshold drawn in sampleHidden).
// 149: safety rework R6: SafetyDept.sabotageOdds and cursors.tamper, ResearchState.tamper; FindingRecord loses trueType / revealedFalseDay and gains ideas; candidates' src, ai, dud, rig; finished results' tested, src, rigged.
// 150: safety rework H9: a trait belief keeps its prior and readings with their believed penalty (pHat, sdP); est and sd are
//      recomputed from them; lastObsDay is gone.
// 151: safety rework H10: a FinishedRun entry carries what safety's trait step reads of the run (RunFacts); runs.ts no longer applies traits.
// 152: safety rework DL4: blind spots (BlindSpotId B-TEST / B-INT / B-RSN) replace the U-modes: uModes becomes blindSpots on bases and per-version state; SafetyDept.discoveredUModes becomes namedBlindSpots, plus found (per line).
// 153: safety rework DL6: SafetyDept.worldK (k̂: mean, variance, models learned from) and ModelAlign.kProbe (the run's prediction a release evaluation is compared with).
// 154: safety rework R9: SafetyDept.findings becomes results (ResultRecord: one per finished safety project, side finds as their own entries); FindingRecord, FindingType and the findings catalog are gone; knowledge.publishedFindings becomes publishedResults and gains namedBlindSpots.
// 155: safety rework L1: Deployment.restraint and SafetyDept.staff replace guards, safeguards, monitorId, AgentPackage.control / monitorId / spotCheck.
// 156: safety rework DL7: SafetyDept.realism (r-hat: weights on a grid of organism realism) and BeliefEvidence.r0 / usedR (the r-hat a reading was stored with; counted once).
// 157: safety rework L6: SafetyDept.investigations becomes looks (DeepLook), deepLooks becomes lookAsks (LookTrigger), plus triggers and lookScan; Incident gains act and loses the 'investigating' status; Disagreement gains look.
// 158: safety rework L2: SafetyDept.watch (the watcher rule's picks); ComputeSplit loses monitors (monitors are paid by the jobs
//      and products they watch); the AI staff restraint's default edits lose the 'auto' watchers.
// 159: safety rework L9: SafetyFramework.playerPause (the standing pause of frontier training); flags.paused is no longer read.
// 160: safety rework DL5: SafetyDept.checked (q per line and named blind spot) and disclosable (found blind spots); knowledge.namedBlindSpots is gone (the lab's named list is SafetyDept.namedBlindSpots).
// 161: safety rework L8: Incident.responses becomes fix (the automatic environment fix); EnvSuite.hardenedDay; SafetyDept.useAllMethods and requiredMethods are gone.
// 162: safety rework L10: Incident.reportBy (the legal report deadline), DisclosableItem gains public and disclose and the kind hiddenGoal; public.incidentsRead is publicRead (incidents and disclosed items).
// 163: safety rework H12: SafetyDept.hiddenH100e (the hidden compute safety stores for the compute system); SafetyDept.runPenalty (was a flag); the E25 events set security.huntEnd instead of calling safety.
// 164: safety rework L3: SafetyDept.restraintOut (the restraint output slot safety's step writes: per AI staff job and product, usage and work kept, compute, coverage; review and spot-check staff).
// 165: safety rework L5: FrameworkRule.safeguards becomes minLevel (and look); SafetyFramework.externalReview becomes evaluator; Restraint gains chosen (the player's pick under a framework raise); Deployment.frameworkApplied is gone; the safety needs list's cases need splits into holdLooks and looks.
// 166: safety rework L11: SafetyDept.alerts (the decisions due, raised and cleared by safety's step).
// 167: safety rework W13 cleanup A: TreeNodeState.cap becomes proj (ProjectState); HiddenWorld.agendaEfficacy is gone.
export const SCHEMA_REV = 167;
/** The oldest save that loads: a save below it is refused. */
export const MIN_SCHEMA_REV = SCHEMA_REV;
/** What the player is told when a save is older than MIN_SCHEMA_REV. */
export const OLD_SAVE_MESSAGE = 'This save is from an older version of the game and cannot be loaded.';
export const AUTOSAVE_KEY = 'ai27.v2.autosave';
export const SLOT_KEYS = ['ai27.v2.slot1', 'ai27.v2.slot2', 'ai27.v2.slot3'] as const;
/** v1 save key: the start screen offers "v1 save found: start new" (no migration). */
export const V1_SAVE_KEY = 'ai27.save.v1';
export const SAVE_BUDGET_BYTES = 1.5 * 1024 * 1024;

export function serialize(s: GameStateV2): string {
  return JSON.stringify(s);
}

export function deserialize(json: string): GameStateV2 {
  const raw = JSON.parse(json) as Record<string, unknown>;
  if (raw.version !== 2) throw new Error(`unsupported save file (version ${String(raw.version)})`);
  const rev = Number(raw.schemaRev ?? 0);
  if (!(rev >= MIN_SCHEMA_REV)) throw new Error(OLD_SAVE_MESSAGE);
  if (rev > SCHEMA_REV) throw new Error(`save is from a newer build (schemaRev ${rev} > ${SCHEMA_REV})`);
  return raw as unknown as GameStateV2;
}

/** 64-bit (two FNV-1a 32 lanes) hex hash of the serialised state. Determinism tests compare these. */
export function hashString(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 15);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function stateHash(s: GameStateV2): string {
  return hashString(serialize(s));
}
