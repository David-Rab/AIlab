// The safety unit's declared inputs, read into one snapshot (SPEC-HARM §2.11). Everything safety reads from other parts
// that is state (the owners' append-only logs, the AI staff lanes departments publish daily, the milestone days, the
// compute online, the player's policies) comes through `safetyInputs`; safety imports nothing from those parts for it.
// Event logs are owned by their writer; safety keeps a cursor (last entry id read, `SafetyDept.cursors`) and never edits
// a list. `readLogs` advances the cursors: call it once per pass that consumes the new entries.
import type { AdoptedResult, Day, FinishedEval, FinishedRun, FinishedSafetyResult, GameStateV2, StaffLane, StaffLaneSlot, StaffLanes, TamperRecord } from '../types';

export interface SafetyInputs {
  day: Day;
  /** First crossings of the SAR and ASI milestones by the player (the gates of the end check). */
  sarDay?: Day;
  asiDay?: Day;
  /** AI staff lanes of the day (departments/staffLanes.ts). */
  staff: StaffLanes;
  /** H100e online and the agents' share of the lab's compute. */
  computeOnline: number;
  /** The player's policies safety reads: Trusted to AI, the whistleblower channel. */
  trustedToAI: number;
  whistleblowerChannel: boolean;
  /** Log entries since safety's cursors, oldest first. */
  newRuns: FinishedRun[];
  newEvals: FinishedEval[];
  newAdopted: AdoptedResult[];
  /** Finished safety projects (research's log, R3). */
  newFinished: FinishedSafetyResult[];
  /** Tampering research recorded in safety projects' tests (R6). */
  newTamper: TamperRecord[];
}

/** One AI staff lane as departments published it today (SPEC-HARM §2.11: safety never calls the work functions). */
export const staffLane = (s: GameStateV2, slot: StaffLaneSlot): StaffLane => s.player.staffLanes.lanes[slot];

const since = <T extends { id: number }>(log: T[], cursor: number): T[] => {
  let i = log.length;
  while (i > 0 && log[i - 1].id > cursor) i--;
  return log.slice(i);
};

/** The snapshot of today's inputs from the state (a pure read: nothing moves, so it can be rebuilt where a pass needs it fresh). */
export function safetyInputs(s: GameStateV2): SafetyInputs {
  const p = s.player;
  const c = p.safety.cursors;
  return {
    day: s.time.day,
    ...(p.milestoneDays[4] !== undefined ? { sarDay: p.milestoneDays[4] } : {}),
    ...(p.milestoneDays[6] !== undefined ? { asiDay: p.milestoneDays[6] } : {}),
    staff: p.staffLanes,
    computeOnline: p.computeOnline,
    trustedToAI: p.policies.trustedToAI ?? 0,
    whistleblowerChannel: p.policies.whistleblowerChannel,
    newRuns: since(p.models.finishedRuns, c.runs),
    newEvals: since(p.models.finishedEvals, c.evals),
    newAdopted: since(p.research.adoptedResults, c.adopted),
    newFinished: since(p.research.finished, c.finished),
    newTamper: since(p.research.tamper, c.tamper),
  };
}

/** Mark the entries of a snapshot as read (cursors move to their last ids): each entry is delivered exactly once. */
type LogName = 'runs' | 'evals' | 'adopted' | 'finished' | 'tamper';
const LOG_OF = { runs: 'newRuns', evals: 'newEvals', adopted: 'newAdopted', finished: 'newFinished', tamper: 'newTamper' } as const;
export function markRead(s: GameStateV2, inp: Pick<SafetyInputs, (typeof LOG_OF)[LogName]>, which: LogName): void {
  const list: { id: number }[] = inp[LOG_OF[which]];
  if (list.length) s.player.safety.cursors[which] = list[list.length - 1].id;
}
