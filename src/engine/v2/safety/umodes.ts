// Unknown-unknown failure modes (the five kept): presence, discovery (V2-SPEC §3.5.5). Owner: WS2.
import { UMODES, UMODE_BY_ID, UMODE_ODDS, UMODE_ODDS_SPECULATIVE } from '../../../data/v2/umodes';
import type { GameStateV2, RngLike, SystemCtx, UModeId } from '../types';
import { setFlag } from './common';
import { alignOf } from './align';

/**
 * U-modes present in a new lineage: each kept mode with fixed odds (data/v2/umodes.ts); U22 (speculative) needs tier >= SC.
 * No per-world draw and no presence modifiers: the player and the starting lineages draw the same way.
 */
export function drawLineageUModes(rng: Pick<RngLike, 'chance'>, tierAtLeastSC: boolean): UModeId[] {
  const out: UModeId[] = [];
  for (const u of UMODES) {
    const speculative = u.kind === 'speculative';
    if (speculative && !tierAtLeastSC) continue;
    if (rng.chance(speculative ? UMODE_ODDS_SPECULATIVE : UMODE_ODDS)) out.push(u.id);
  }
  return out;
}

export function isDiscovered(s: GameStateV2, u: UModeId): boolean {
  return s.player.safety.discoveredUModes.includes(u);
}

/** U-modes present in a version and not yet discovered by the player (their observation effects apply). Engine only. */
export function hiddenUModes(s: GameStateV2, v: { uModes: UModeId[] }): UModeId[] {
  return v.uModes.filter((u) => !isDiscovered(s, u));
}

/**
 * Discover a U-mode (§3.5.5): the card appears and it stops hurting the readings. `present` = found in one of your
 * models (vs learning that it exists).
 * E35 is WS4's event; its trigger reads flags 'ws2.lastDiscoveryDay' / 'ws2.lastDiscovery'.
 */
export function discoverUMode(s: GameStateV2, ctx: SystemCtx, u: UModeId): void {
  const dept = s.player.safety;
  if (dept.discoveredUModes.includes(u)) return;
  dept.discoveredUModes.push(u);
  const def = UMODE_BY_ID[u];
  const present = s.player.models.versions.some((v) => v.status !== 'retired' && alignOf(s, v.id).uModes.includes(u));
  setFlag(s, 'lastDiscovery', u);
  setFlag(s, 'lastDiscoveryDay', ctx.day);
  ctx.log(
    'research',
    present
      ? `Discovery: ${def.name}. It is in our models.`
      : `Discovery: ${def.name} is a real failure mode. No sign of it in our models yet.`,
    present ? 4 : 2,
    u,
  );
}
