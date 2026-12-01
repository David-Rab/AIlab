// Unknown-unknown failure modes, the five that stay (SPEC-DIALS §2; DL4 turns them into three blind spots).
// Each is an observation effect while UNDISCOVERED: it makes a reading family worse (§3.5.6 family penalties).
// The other seventeen were folded into the trait edges they duplicated or cut (SPEC-DIALS §2 audit).
// Applied by safety/detection.ts; presence is drawn per new lineage by safety/umodes.ts.
import type { AgendaId, TraitId, UModeId } from '../../engine/v2/types';

export interface UModeEffect {
  /** Observation effects while UNDISCOVERED (§3.5.6 family penalties). */
  eaBias?: number; // BB sees EA + eaBias (U03)
  wbPenalty?: number; // WB penalty × (1 − x) (U05 0.5, U22 0.6)
  cotPenalty?: number; // COT penalty × (1 − x) (U06)
  bbMask?: Partial<Record<TraitId, number>>; // BB mask on agentic traits (U08)
}

export interface UModeDef {
  id: UModeId;
  name: string;
  /** real = observed in the world by 2026 (U03–U08); speculative = U22 (needs SC). */
  kind: 'real' | 'speculative';
  revealedBy: AgendaId[];
  /** The trait it concerns (shown on the discovery card). */
  mapsTo: TraitId;
  effect: UModeEffect;
  /** Real-world discovery / grounding (Codex). */
  source: string;
}

export const UMODES: UModeDef[] = [
  { id: 'U03', name: 'Unverbalized eval awareness', kind: 'real', revealedBy: ['AG02', 'AG03'], mapsTo: 'EA', effect: { eaBias: 0.2 }, source: 'Anthropic NLA 2026: 16-26% on benchmarks' },
  { id: 'U05', name: 'Latent-monitor evasion', kind: 'real', revealedBy: ['AG02', 'AG16'], mapsTo: 'CONCEAL', effect: { wbPenalty: 0.5 }, source: 'Bailey 2024; Gupta & Jenner 2025' },
  { id: 'U06', name: 'Encoded reasoning', kind: 'real', revealedBy: ['AG09', 'AG01'], mapsTo: 'OBF', effect: { cotPenalty: 0.5 }, source: 'Roger & Greenblatt 2023; Lindsey 2025' },
  { id: 'U08', name: 'Context-dependent misalignment', kind: 'real', revealedBy: ['AG08'], mapsTo: 'POWER', effect: { bbMask: { POWER: 0.4, SCHEME: 0.3, PROXY: 0.3 } }, source: 'MacDiarmid 2025' },
  { id: 'U22', name: 'Interp-aware concealment', kind: 'speculative', revealedBy: ['AG04', 'AG01'], mapsTo: 'CONCEAL', effect: { wbPenalty: 0.6 }, source: 'Nanda 2025' },
];

export const UMODE_IDS: UModeId[] = UMODES.map((u) => u.id);
export const UMODE_BY_ID = Object.fromEntries(UMODES.map((u) => [u.id, u])) as Record<UModeId, UModeDef>;

/** Odds that a new lineage carries a kept mode: the midpoint of R14's real-mode range U[0.3, 0.7] [D], fixed. */
export const UMODE_ODDS = 0.5;
/** U22 (speculative, from SC): the midpoint of R14's U[0.05, 0.3]. */
export const UMODE_ODDS_SPECULATIVE = 0.175;
