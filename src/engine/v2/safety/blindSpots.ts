// Blind spots (SPEC-DIALS §2.1): presence per model line, the truth-side factor on one kind of reading, and the discovery
// rules (SPEC-DIALS §2.2): the lab's named list, found and checked (q) per model line, what a deep look finds, the re-read of
// past readings, and the risk a named-but-unchecked spot adds to beliefs (C3). Owner: safety.
import { BLIND_SPOTS, BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { hash32 } from '../core/rng';
import type { BlindSpotId, GameStateV2, InstrumentKind, ModelVersion, RngLike, SystemCtx, ToolFamily } from '../types';
import { setFlag } from './common';
import { alignOf, alignOfMaybe } from './align';
import { type ChannelRisk, channelOf, settled } from './beliefs';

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

/** The lab knows the blind spot exists (the one named list). */
export function isDiscovered(s: GameStateV2, id: BlindSpotId): boolean {
  return s.player.safety.namedBlindSpots.includes(id);
}

const foundOnLine = (s: GameStateV2, line: string, id: BlindSpotId): boolean => !!s.player.safety.found[line]?.includes(id);

/** Found on this version's line. */
export function isFoundOn(s: GameStateV2, v: ModelVersion, id: BlindSpotId): boolean {
  return foundOnLine(s, lineOf(s, v), id);
}

/** q: the lab's odds that this line has the spot (named, not found): the spot's odds until a look comes back empty. */
export function checkedQ(s: GameStateV2, line: string, id: BlindSpotId): number {
  return s.player.safety.checked[line]?.[id] ?? BLIND_SPOT_BY_ID[id].odds;
}

/** Belief view: the factor on a reading family of v's line from the blind spots FOUND on it (exact). */
export function foundFactor(s: GameStateV2, v: ModelVersion, family: ToolFamily): number {
  const line = lineOf(s, v);
  let f = 1;
  for (const b of BLIND_SPOTS) if (b.family === family && foundOnLine(s, line, b.id)) f *= b.factor;
  return f;
}

/** C3: the risk a family's readings on v's line carry from a spot that is named and not found there (beliefs.ts ChannelRisk). */
export function lineRisk(s: GameStateV2, v: ModelVersion): ChannelRisk {
  const line = lineOf(s, v);
  return (c) => {
    const b = BLIND_SPOTS.find((x) => x.family === c);
    if (!b || !isDiscovered(s, b.id) || foundOnLine(s, line, b.id)) return undefined;
    const q = checkedQ(s, line, b.id), f = 1 - q * (1 - b.factor);
    return { f, relSd: ((1 - b.factor) * Math.sqrt(q * (1 - q))) / f };
  };
}

/** Every belief of the versions on `line` (all lines when undefined) recomputed from its evidence with the line's risk. */
function resettle(s: GameStateV2, line?: string): void {
  for (const v of s.player.models.versions) {
    const al = alignOfMaybe(s, v.id);
    if (!al || (line !== undefined && lineOf(s, v) !== line)) continue;
    const risk = lineRisk(s, v);
    for (const b of Object.values(al.beliefs)) if (b) Object.assign(b, settled({ prior: b.prior, evidence: b.evidence }, risk));
  }
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Found: every stored reading of the spot's kind on the line's versions is re-read at p̂ × f (and its sd with it). */
function reread(s: GameStateV2, line: string, b: (typeof BLIND_SPOTS)[number]): void {
  for (const v of s.player.models.versions) {
    const al = alignOfMaybe(s, v.id);
    if (!al || lineOf(s, v) !== line) continue;
    for (const t of Object.values(al.beliefs)) {
      if (t) t.evidence = t.evidence.map((e) => (channelOf(e) === b.family ? { ...e, pHat: r3(e.pHat * b.factor), sdP: r3(e.sdP * b.factor) } : e));
    }
  }
}

/**
 * Name a blind spot (once) and find it on the lines of `on` (default: every live version) that have it: found on the line, past
 * readings of its kind re-read (p̂ × f), a disclosable item, a log line; then every belief is recomputed (the risk of a newly
 * named spot reaches every line). E35 is WS4's event; its trigger reads flags 'ws2.lastDiscoveryDay' / 'ws2.lastDiscovery'.
 */
export function discoverBlindSpot(s: GameStateV2, ctx: SystemCtx, id: BlindSpotId, on?: ModelVersion[]): void {
  const dept = s.player.safety;
  const def = BLIND_SPOT_BY_ID[id];
  const named = isDiscovered(s, id);
  const lines = new Map<string, ModelVersion>();
  for (const v of on ?? s.player.models.versions.filter((x) => x.status !== 'retired')) {
    const line = lineOf(s, v);
    if (alignOf(s, v.id).blindSpots.includes(id) && !foundOnLine(s, line, id) && !lines.has(line)) lines.set(line, v);
  }
  if (!named) dept.namedBlindSpots.push(id);
  for (const [line, v] of lines) {
    (dept.found[line] ??= []).push(id);
    dept.disclosable.push({ id: `bs:${line}:${id}`, kind: 'blindSpot', spot: id, line, versionId: v.id, day: ctx.day });
    reread(s, line, def);
    ctx.log('research', `We were wrong: ${v.name} has "${def.name}". Past readings re-read.`, 4, `bs:${line}:${id}`);
  }
  if (named && !lines.size) return;
  resettle(s);
  if (named) return;
  setFlag(s, 'lastDiscovery', id);
  setFlag(s, 'lastDiscoveryDay', ctx.day);
  if (!lines.size) ctx.log('research', `Discovery: ${def.name} is a real failure mode. No sign of it in our models yet.`, 2, id);
}

/** A deep look triggered by a disagreement between kinds names them in a ref (deepLooks.ts disagreementRef). */
export const DISAGREE_REF = 'disagree:';

/**
 * SPEC-DIALS §2.2, called by a concluded honest deep look on v that read with instrument `kinds` at clarity `c` (its
 * reliability × done share; `disagreed` = the kinds of the disagreements that triggered it). A blind spot of kind K that v's
 * line has and nothing found yet is found when the look read with a kind other than K, with p = min(0.9, 0.5 · c · n · t):
 * n = 1 named / 0.5 not, t = 1.5 if a disagreement involving K triggered the look (one hash draw per look and spot; a spot the
 * line does not have is never found). A named spot the look could have found and did not: q ← q(1 − p) / (q(1 − p) + 1 − q).
 * Returns the ids found.
 */
export function lookFinds(s: GameStateV2, ctx: SystemCtx, v: ModelVersion, kinds: readonly InstrumentKind[], c: number, key: string, disagreed: readonly string[] = []): BlindSpotId[] {
  const out: BlindSpotId[] = [];
  const line = lineOf(s, v);
  let moved = false;
  for (const b of BLIND_SPOTS) {
    if (foundOnLine(s, line, b.id) || !kinds.some((k) => k !== b.kind)) continue;
    const named = isDiscovered(s, b.id);
    const p = Math.min(0.9, 0.5 * c * (named ? 1 : 0.5) * (disagreed.includes(b.kind) ? 1.5 : 1));
    const present = alignOf(s, v.id).blindSpots.includes(b.id);
    if (present && (hash32(s.setup.seed, `blindSpot:look:${key}:${b.id}`) + 0.5) / 4294967296 < p) {
      discoverBlindSpot(s, ctx, b.id, [v]);
      out.push(b.id);
    } else if (named) {
      const q = checkedQ(s, line, b.id);
      (s.player.safety.checked[line] ??= {})[b.id] = (q * (1 - p)) / (q * (1 - p) + 1 - q);
      moved = true;
    }
  }
  if (moved) resettle(s, line);
  return out;
}
