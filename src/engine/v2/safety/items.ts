// Owned items (safety rework R5a; SPEC-RESEARCH §2.2, §2.6, §2.10; CHOICES A5). Safety owns SafetyDept.items: the start
// items at game start and the items adopted from research's finished-results log (safety's daily step, findings.ts
// adoptFinishedResults). R5a: instruments; methods and safeguards follow in R5b / R5c.
//  - Start items (owned on day 0: the data's `start` instruments and the start position's known ones): truth is a hidden
//    per-world draw around the published value, T = pub · exp(σ·Z − σ²/2) with σ = PROJECT_SD (the per-project draw of
//    research, §2.2), so the mean world is unchanged; the lab's estimate is pub with sd pub·σ (the stated range), and
//    validations learn the truth (A5).
//  - Adopted items: est / estSd from the frontier test, truth the adopted candidate's hidden effect (stored unclamped in
//    the log); 0–1 effects are clamped to [0, ITEM_MAX] here, at adoption. A result for an owned item is its next version.
import { PROJECT_SD } from '../../../data/v2/research';
import { SAFETY_ITEMS, publishedStrength } from '../../../data/v2/safetyItems';
import { hash32 } from '../core/rng';
import { internalVersion } from '../models/labs';
import type { GameStateV2, ItemId, OwnedItem, SafJobResult } from '../types';
import { versionOom } from './oversight';

/** 0–1 effects are clamped to [0, ITEM_MAX] at adoption [D, SPEC-RESEARCH §2.2]. */
export const ITEM_MAX = 0.99;
const clampItem = (x: number) => Math.max(0, Math.min(ITEM_MAX, x));

/** Standard normal of the world's seed and a key (Box–Muller on two hashes). */
function hashNormal(seed: number, key: string): number {
  const u = (k: string) => (hash32(seed, `${key}:${k}`) + 0.5) / 4294967297;
  return Math.sqrt(-2 * Math.log(u('a'))) * Math.cos(2 * Math.PI * u('b'));
}

/** A start item's hidden truth in this world (CHOICES A5): pub · exp(σ·Z − σ²/2), clamped. Engine only. */
export function startTruth(seed: number, id: ItemId): number {
  return clampItem(publishedStrength(id) * Math.exp(PROJECT_SD * hashNormal(seed, `startItem:${id}`) - PROJECT_SD ** 2 / 2));
}

/** The owned instruments at game start: the data's start instruments and the start position's known ones. */
export function initialItems(seed: number, known: readonly string[] = []): Record<ItemId, OwnedItem> {
  const out: Record<ItemId, OwnedItem> = {};
  for (const d of SAFETY_ITEMS) {
    if (d.kind !== 'instrument' || !(d.start || known.includes(d.id))) continue;
    const pub = publishedStrength(d.id);
    out[d.id] = {
      id: d.id, version: 1, day: 0, est: clampItem(pub), estSd: pub * PROJECT_SD, truth: startTruth(seed, d.id),
      built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 },
    };
  }
  return out;
}

/** Adopt an instrument result (or its next version) into the owned items: est and truth clamped, built on today's internal
 *  model. `rigged` (until R6): the result came from a rigged test; it reads nothing (truth 0) and masks its kind. A new
 *  version keeps the training pressure against the instrument and is not yet validated. */
export function adoptItem(s: GameStateV2, day: number, id: ItemId, r: { est: number; estSd: number; truth: number }, tested: SafJobResult, rigged = false): OwnedItem {
  const prev = s.player.safety.items[id];
  const iv = internalVersion(s);
  const item: OwnedItem = {
    id, version: (prev?.version ?? 0) + 1, day, est: clampItem(r.est), estSd: r.estSd, truth: rigged ? 0 : clampItem(r.truth),
    ...(rigged ? { rigged: true } : {}), built: { on: iv?.id ?? null, oom: iv ? versionOom(s, iv) : 0 }, tested,
    ...(prev?.trainedAgainst ? { trainedAgainst: prev.trainedAgainst, trainedAgainstOn: prev.trainedAgainstOn ?? null } : {}),
  };
  s.player.safety.items[id] = item;
  return item;
}

/** The published value as a result: an item a rigged version result hands over (est = pub with the stated range). */
export const publishedResult = (id: ItemId) => {
  const pub = publishedStrength(id);
  return { est: pub, estSd: pub * PROJECT_SD, truth: pub };
};
