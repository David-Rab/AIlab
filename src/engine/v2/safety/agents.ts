// Safety agents (V2-SPEC §3.5.2 addendum; model v3 E2; M10). Owner: WS2.
//
// AI labour on safety work runs on two AI staff jobs, as capability's research does (player.agents.safetyRe / safetySci):
//   safety engineers   SAF_EXP (tests, validations, cases, evals)   compute = computeOnline × split.safetyRe
//   safety scientists  SAF_IDEAS (ideas)                            compute = computeOnline × split.safetySci
//   model    = the job's own pick (default: the newest internal model). An older, trusted model is weaker (lower SAF_*
//              coverage) but its sabotage odds are its own.
// Model v3 E2: each job's labour comes from its work type through the capabilities labour function
// (departments/workfit.ts safetyLabour: coverage from fit and horizon, FTE and copies from compute and FLOP per token,
// the coding CES). Trusted to AI (one policy for both jobs) is the share t of safety work handed to the agents; the
// agents do the part of it they cover. No level gate (coverage gates it), no √M cap, no 50% cap on the policy.
import type { GameStateV2, ModelVersion } from '../types';
import type { SafetyUse } from '../../../data/v2/agents';
import { agentVersion } from '../departments/agents';
import { safetyLabour } from '../departments/workfit';

/** Version running a safety AI staff job (its own pick, else the newest internal model). */
export function safetyAgentVersion(s: GameStateV2, use: SafetyUse): ModelVersion | undefined {
  return agentVersion(s, use);
}

/** Measured level of the model running a safety job. */
export function safetyAgentL(s: GameStateV2, use: SafetyUse): number {
  return safetyAgentVersion(s, use)?.evals.measuredL ?? 0;
}

/** Trusted to AI in effect: the policy share while a safety job runs (a model and compute), else 0. */
export const trustedShare = (s: GameStateV2): number => safetyLabour(s).t;

export interface SafetyFleet {
  versionId?: string;
  compute: number;
  copies: number;
  /** AI researcher-equivalents the job supplies. */
  aiFte: number;
  /** Share of the job's work AI does on its own (Trusted to AI × coverage). */
  aiShare: number;
}

/** Size of a safety job's AI fleet and the share of its work it does (readouts). */
export function safetyFleet(s: GameStateV2, use: SafetyUse): SafetyFleet {
  const sl = safetyLabour(s);
  const l = use === 'safetyRe' ? sl.exp : sl.ideas;
  return { versionId: l.versionId, compute: l.h100e, copies: l.copies, aiFte: l.aiFte, aiShare: l.A };
}
