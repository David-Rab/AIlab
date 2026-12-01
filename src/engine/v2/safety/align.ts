// The per-version alignment state (H1): true traits, masks, remaining blind spots and the player's beliefs live in
// `SafetyDept.models[versionId]`, written only by safety. This is safety's one accessor to it.
import type { GameStateV2, ModelAlign, ModelVersion } from '../types';

/** The alignment state of a version (every version has one from the day its run finishes). */
export const alignOf = (s: GameStateV2, versionId: string): ModelAlign => s.player.safety.models[versionId];

/** A version's alignment state, or undefined for no version / an unknown id. */
export const alignOfMaybe = (s: GameStateV2, versionId: string | undefined): ModelAlign | undefined => (versionId ? s.player.safety.models[versionId] : undefined);

/** A version joined with its alignment state, for the readers that look at both (detection, sight, probes). A snapshot:
 *  reads see the state of the day it was made; writers go through `alignOf`. A probe is one with other traits / masks. */
export type AlignedVersion = ModelVersion & ModelAlign;
export const aligned = (s: GameStateV2, v: ModelVersion): AlignedVersion => ({ ...v, ...alignOf(s, v.id) });

/** A retired version's masks are dropped when its old evals are compacted (models/deployments.ts compactRetired). */
export function clearMasks(s: GameStateV2, versionId: string): void {
  const a = alignOf(s, versionId);
  for (const t of Object.keys(a.masks) as (keyof ModelAlign['masks'])[]) a.masks[t] = {};
}
