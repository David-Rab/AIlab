// Internal agent packages (STRUCTURE §4.9, BUILD-PLAN R7). Each internal use of a model is a package: a model and its
// compute (its watcher and monitor budget are the AI staff restraint's, safety/watchers.ts). Routine research and frontier research share the research agent pool
// (RD-A05a: `split.routine` / `split.frontier`); engineering has its own line (`split.engineering`, RD-A02); safety research runs on a share of the
// safety pool. Values marked [D] are design.
import type { AgentUse, TeamRole, TraitId } from '../../engine/v2/types';

export const AGENT_USES: AgentUse[] = ['eng', 'capRoutine', 'capFrontier', 'safetyRe', 'safetySci'];
/** The two safety AI staff jobs (M10), mirroring capability's two research jobs: safety engineers (tests, validations, deep looks,
 *  evals: SAF_EXP) and safety scientists (ideas: SAF_IDEAS). Each has its own model and compute line. */
export const SAFETY_USES = ['safetyRe', 'safetySci'] as const;
export type SafetyUse = (typeof SAFETY_USES)[number];
/** Is this internal use one of the two safety jobs? */
export const isSafetyUse = (u: string): u is SafetyUse => (SAFETY_USES as readonly string[]).includes(u);
export const SAFETY_USE_WT = { safetyRe: 'SAF_EXP', safetySci: 'SAF_IDEAS' } as const;
/** Capabilities uses. */
export const CAP_USES = ['eng', 'capRoutine', 'capFrontier'] as const;
export type CapUse = (typeof CAP_USES)[number];
/** Uses funded from the research agent pool (RD-A05a: each on its own line of the flat allocation, split.routine / split.frontier). Engineering
 *  runs on its own split line (split.engineering) since RD-A02: its `compute` is 1 (all of that line). */
export const RESEARCH_AGENT_USES = ['capRoutine', 'capFrontier'] as const;
export type ResearchAgentUse = (typeof RESEARCH_AGENT_USES)[number];

export interface AgentUseDef {
  name: string;
  /** Whose work it automates. */
  work: string;
  role: TeamRole;
  budget: 'cap' | 'saf';
  /** What a misaligned model can do here (lane risk tooltip). */
  misuse: string;
  /** Takeover order (AI 2027: coding, then research engineering, then research taste). */
  order: 1 | 2 | 3;
}

export const AGENT_USE_DEF: Record<AgentUse, AgentUseDef> = {
  eng: { name: 'Engineering', work: "engineers' coding", role: 'eng', budget: 'cap', misuse: 'Ship subtly broken code, game its tests', order: 1 },
  capRoutine: { name: 'Experiments', work: 'research engineers', role: 're', budget: 'cap', misuse: 'Sandbag, shape its own successor, try to exfiltrate', order: 2 },
  capFrontier: { name: 'Ideas', work: "scientists' taste", role: 'sci', budget: 'cap', misuse: 'Steer research direction', order: 3 },
  safetyRe: { name: 'Safety engineers', work: 'safety research engineers', role: 're', budget: 'saf', misuse: 'Rig test readings, corrupt deep looks', order: 2 },
  safetySci: { name: 'Safety scientists', work: "safety scientists' ideas", role: 'sci', budget: 'saf', misuse: 'Sandbag ideas, steer research away from what would expose it', order: 3 },
};

/** Reference share of a lab's agent compute spent on engineering (coding for the build queue) [D]. The player's
 *  reference split puts it on the engineering line (split.ts playerShareRef), so a lab at the reference split has
 *  exactly the research agent compute (and k) it had when engineering was a share of the agent pool. */
export const ENG_REF_SHARE = 0.2;
/** Reference shares of ALL of a lab's agent compute (the reference lab; mockups-v3 v3-company) [D]; the rivals' research
 *  model reads routine and frontier from it. */
export const REF_AGENT_SHARES: Record<CapUse, number> = { eng: ENG_REF_SHARE, capRoutine: 0.65, capFrontier: 0.15 };
/** The player's default package shares: research uses as shares of the research agent pool (the reference shares net of
 *  engineering: 0.8125 / 0.1875), engineering 1 (all of its own line). */
export const DEFAULT_CAP_SHARES: Record<CapUse, number> = {
  eng: 1, capRoutine: REF_AGENT_SHARES.capRoutine / (1 - ENG_REF_SHARE), capFrontier: REF_AGENT_SHARES.capFrontier / (1 - ENG_REF_SHARE),
};

/** SR-20: the trust line when the framework has no Misalignment-signs rule: upper end of believed SCHEME / AF / SAND ≤ 30% (the
 *  framework's default misalignment line, data/v2/framework.ts) [D]. */
export const TRUST_EST_DEFAULT = 0.3;
/** Trusted to AI (one policy for all safety work, replacing per-agenda automation): the share of safety research and
 *  deep-look work handed to the safety agents, 0–100% (model v3 E2 removed v2's 50% cap before P27: how much the
 *  agents can do comes from their SAF_* coverage). */
/** Share of the safety pool the safety agents get when Trusted to AI is turned on with none running [D]. */
export const SAFETY_AGENT_DEFAULT_SHARE = 0.2;
export const SAFETY_AGENT_MAX_SHARE = 0.6;
/** The default split of the safety AI compute between the two jobs: capability's routine : frontier reference (0.65 : 0.15 = 81 : 19) [D]. */
export const SAFETY_JOB_SHARES: Record<SafetyUse, number> = {
  safetyRe: REF_AGENT_SHARES.capRoutine / (REF_AGENT_SHARES.capRoutine + REF_AGENT_SHARES.capFrontier),
  safetySci: REF_AGENT_SHARES.capFrontier / (REF_AGENT_SHARES.capRoutine + REF_AGENT_SHARES.capFrontier),
};

/** The four risk families (STRUCTURE §4.5) used by the lane risk badges and the blueprint. */
export const RISK_FAMILIES: { id: 'please' | 'gaming' | 'deception' | 'power'; label: string; traits: TraitId[] }[] = [
  { id: 'please', label: 'People-pleasing', traits: ['SYC', 'PERSONA'] },
  { id: 'gaming', label: 'Gaming', traits: ['RH', 'PROXY', 'TGAME'] },
  { id: 'deception', label: 'Deception', traits: ['EA', 'CONCEAL', 'OBF', 'AF', 'SAND', 'SCHEME'] },
  { id: 'power', label: 'Power', traits: ['POWER', 'SUCC', 'COLLUDE'] },
];
/** Risk badge thresholds on the believed trait estimates [D]: "watch" at a belief ≥ 0.3 in the family; "unseen" when
 *  the family's mean clarity is below 0.3 (the tools cannot read it). */
export const RISK_WATCH_EST = 0.3;
export const RISK_UNSEEN_CLARITY = 0.3;
