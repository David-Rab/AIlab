// The AI staff lanes, published once a day as state (SPEC-HARM §2.11): per job (engineers, routine and frontier
// research, safety engineers, safety scientists) the model on it, its compute and copies, humans and AI team-equivalents,
// the AI's share of the work and the effective labour. Readers outside departments (safety, through its inputs snapshot)
// read this copy instead of calling workfit. Owner: departments.
import type { EngineSystem, GameStateV2, StaffLane, StaffLaneSlot, StaffLanes } from '../types';
import { resetSafetyLabour, resetWorkContext, safetyLabour, workContext, type LabourOf } from './workfit';

const SLOTS: StaffLaneSlot[] = ['SWE', 'EXP', 'IDEAS', 'SAF_EXP', 'SAF_IDEAS'];

const laneOf = (l: LabourOf): StaffLane => ({
  ...(l.versionId ? { versionId: l.versionId } : {}),
  h100e: l.h100e, copies: l.copies, H: l.H, AI: l.AI, aiFte: l.aiFte, A: l.A, t: l.t, L: l.L, m: l.m, h50: l.fit.h50,
});

/** The lanes as the work functions give them today. */
export function staffLanesOf(s: GameStateV2): StaffLanes {
  const w = workContext(s);
  const f = safetyLabour(s);
  const by: Record<StaffLaneSlot, LabourOf> = { SWE: w.slots.SWE, EXP: w.slots.EXP, IDEAS: w.slots.IDEAS, SAF_EXP: f.exp, SAF_IDEAS: f.ideas };
  const lanes = {} as Record<StaffLaneSlot, StaffLane>;
  for (const k of SLOTS) lanes[k] = laneOf(by[k]);
  return { day: s.time.day, lanes };
}

/** The empty lanes a new game starts with, until the first publication. */
export const emptyStaffLanes = (): StaffLanes => ({
  day: -1,
  lanes: { SWE: laneOf0(), EXP: laneOf0(), IDEAS: laneOf0(), SAF_EXP: laneOf0(), SAF_IDEAS: laneOf0() },
});
function laneOf0(): StaffLane { return { h100e: 0, copies: 0, H: 0, AI: 0, aiFte: 0, A: 0, t: 0, L: 0, m: 1, h50: 0 }; }

/** Publish the lanes from today's inputs now, dropping the memoised work contexts first. The daily system does it at 37; a
 *  harness that changes teams, agents or policies on a state and then reads safety calls this instead of resetWorkContext. */
export function publishLanes(s: GameStateV2): void {
  resetWorkContext(s);
  resetSafetyLabour(s);
  s.player.staffLanes = staffLanesOf(s);
}

/** staffLanes (37, daily): publish today's lanes after the research system has set the allocations, before safety reads them. */
export const staffLanesSystem: EngineSystem = {
  id: 'staffLanes', owner: 'WS1', cadence: 'daily', order: 37, system: 'people',
  run(s) { s.player.staffLanes = staffLanesOf(s); },
};
