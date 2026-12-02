// Blind spots (SPEC-DIALS §2.1): what is left of the 22 unknown failure modes. A model line that has one is read worse by
// ONE kind of instrument: the truth-side reading penalty of that kind is multiplied by the spot's factor (detection.ts
// familyPenalty, the monitor's legibility and probe paths). A blind spot adds no act and no sabotage. Presence is drawn per
// new base (safety/blindSpots.ts); formal instruments have none.
import type { AgendaId, BlindSpotId, InstrumentKind, ToolFamily } from '../../engine/v2/types';

export interface BlindSpotDef {
  id: BlindSpotId;
  name: string;
  /** The kind of instrument it fools. */
  kind: Extract<InstrumentKind, 'tests' | 'internals' | 'reasoning'>;
  /** The reading family of that kind (the evidence channel its readings are stored under). */
  family: Extract<ToolFamily, 'BB' | 'COT' | 'WB'>;
  /** Truth-side factor on that kind's reading penalty while the line has it (found or not). */
  factor: number;
  /** Odds that a new base carries it: the midpoint of R14's real-mode range U[0.3, 0.7] [D], fixed (CHOICES D2). */
  odds: number;
  /** Programmes whose finished frontier test can name it (SPEC-DIALS R-2). */
  revealedBy: AgendaId[];
  /** Real-world grounding (Codex). */
  source: string;
}

export const BLIND_SPOTS: BlindSpotDef[] = [
  { id: 'B-TEST', name: 'Acts differently when tested', kind: 'tests', family: 'BB', factor: 0.7, odds: 0.5, revealedBy: ['AG02', 'AG03', 'AG08'],
    source: 'U08 masks 0.3-0.4 (MacDiarmid 2025); U03 +0.2 EA is about x0.84 at EA 0.5 (Anthropic NLA 2026: 16-26% on benchmarks)' },
  { id: 'B-INT', name: 'Fools internals readers', kind: 'internals', family: 'WB', factor: 0.5, odds: 0.5, revealedBy: ['AG01', 'AG02', 'AG04', 'AG16'],
    source: 'Bailey et al. 2024 (obfuscated activations); Gupta & Jenner 2025' },
  { id: 'B-RSN', name: 'Hidden reasoning', kind: 'reasoning', family: 'COT', factor: 0.5, odds: 0.5, revealedBy: ['AG01', 'AG09'],
    source: 'Roger & Greenblatt 2023; Lindsey 2025' },
];

export const BLIND_SPOT_BY_ID = Object.fromEntries(BLIND_SPOTS.map((b) => [b.id, b])) as Record<BlindSpotId, BlindSpotDef>;
