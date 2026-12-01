// Blind spots (SPEC-DIALS §2.1): presence per model line, the truth-side factor on one kind of reading, and the discovery
// hooks (named / found per line; DL5 rebuilds how a deep look finds them). Owner: safety.
import { BLIND_SPOTS, BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { hash32 } from '../core/rng';
import type { BlindSpotId, GameStateV2, InstrumentKind, ModelVersion, RngLike, SystemCtx } from '../types';
import { setFlag } from './common';
import { alignOf } from './align';

/** Blind spots a new base carries: each one with its fixed odds (data/v2/blindSpots.ts), on the `safety` stream. */
export function drawLineageBlindSpots(rng: Pick<RngLike, 'chance'>): BlindSpotId[] {
  return BLIND_SPOTS.filter((b) => rng.chance(b.odds)).map((b) => b.id);
}

/** The start line's blind spots: a hash of the seed and the blind-spot id (no named stream moves, like methodScaleOf). */
export function startBlindSpots(seed: number): BlindSpotId[] {
  return BLIND_SPOTS.filter((b) => (hash32(seed, `safety:blindSpot:${b.id}`) + 0.5) / 4294967296 < b.odds).map((b) => b.id);
}

/** Truth-side factor on the reading penalty of one instrument kind for a line carrying `spots` (1 = none). */
export function blindSpotFactor(spots: readonly BlindSpotId[], kind: InstrumentKind): number {
  let f = 1;
  for (const id of spots) if (BLIND_SPOT_BY_ID[id].kind === kind) f *= BLIND_SPOT_BY_ID[id].factor;
  return f;
}

/** The line a version belongs to (its base's lineage). */
export const lineOf = (s: GameStateV2, v: ModelVersion): string => s.player.models.bases.find((b) => b.id === v.baseId)?.lineage ?? v.baseId ?? v.id;

/** The lab knows the blind spot exists. */
export function isDiscovered(s: GameStateV2, id: BlindSpotId): boolean {
  return s.player.safety.namedBlindSpots.includes(id);
}

/** Found on this version's line. */
export function isFoundOn(s: GameStateV2, v: ModelVersion, id: BlindSpotId): boolean {
  return !!s.player.safety.found[lineOf(s, v)]?.includes(id);
}

/**
 * Name a blind spot and find it on the lines of `on` (default: every live version) that have it. Placeholder for DL5.
 * E35 is WS4's event; its trigger reads flags 'ws2.lastDiscoveryDay' / 'ws2.lastDiscovery'.
 */
export function discoverBlindSpot(s: GameStateV2, ctx: SystemCtx, id: BlindSpotId, on?: ModelVersion[]): void {
  const dept = s.player.safety;
  const lines = (on ?? s.player.models.versions.filter((v) => v.status !== 'retired')).filter((v) => alignOf(s, v.id).blindSpots.includes(id));
  for (const v of lines) {
    const key = lineOf(s, v);
    const list = (dept.found[key] ??= []);
    if (!list.includes(id)) list.push(id);
  }
  if (dept.namedBlindSpots.includes(id)) return;
  dept.namedBlindSpots.push(id);
  const present = lines.length > 0;
  const def = BLIND_SPOT_BY_ID[id];
  setFlag(s, 'lastDiscovery', id);
  setFlag(s, 'lastDiscoveryDay', ctx.day);
  ctx.log(
    'research',
    present
      ? `Discovery: ${def.name}. It is in our models.`
      : `Discovery: ${def.name} is a real failure mode. No sign of it in our models yet.`,
    present ? 4 : 2,
    id,
  );
}

/**
 * Hook for SPEC-DIALS DL5 (§2.2), called by a concluded honest deep look on v that read with instrument `kinds` at clarity
 * `c` (its reliability × done share): a blind spot of kind K present on v's line and not yet found there is found when
 * the look read with a kind other than K, with p = min(0.9, 0.5 · c · n), n = 1 once named, 0.5 before (one hash draw
 * per look and blind spot). DL5 adds the disagreement factor t and the "checked, not found" odds q. Returns the found ids.
 */
export function lookFinds(s: GameStateV2, ctx: SystemCtx, v: ModelVersion, kinds: readonly InstrumentKind[], c: number, key: string): BlindSpotId[] {
  const out: BlindSpotId[] = [];
  for (const id of alignOf(s, v.id).blindSpots) {
    if (isFoundOn(s, v, id) || !kinds.some((k) => k !== BLIND_SPOT_BY_ID[id].kind)) continue;
    const p = Math.min(0.9, 0.5 * c * (isDiscovered(s, id) ? 1 : 0.5));
    if ((hash32(s.setup.seed, `blindSpot:look:${key}:${id}`) + 0.5) / 4294967296 >= p) continue;
    discoverBlindSpot(s, ctx, id, [v]);
    out.push(id);
  }
  return out;
}
