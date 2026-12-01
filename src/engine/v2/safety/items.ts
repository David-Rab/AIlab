// Owned items (safety rework R5a; SPEC-RESEARCH §2.2, §2.6, §2.10; CHOICES A5). Safety owns SafetyDept.items: the start
// items at game start and the items adopted from research's finished-results log (safety's daily step, findings.ts
// adoptFinishedResults). R5a: instruments; R5b: methods (strength relative to the published effect, 1 = as published);
// R5c: safeguards (strength = stop contribution, safeguardItems.ts).
//  - Start items (owned on day 0: the data's `start` instruments and the start position's known ones): truth is a hidden
//    per-world draw around the published value, T = pub · exp(σ·Z − σ²/2) with σ = PROJECT_SD (the per-project draw of
//    research, §2.2), so the mean world is unchanged; the lab's estimate is pub with sd pub·σ (the stated range), and
//    validations learn the truth (A5).
//  - Adopted items: est / estSd from the frontier test, truth the adopted candidate's hidden effect (stored unclamped in
//    the log); 0–1 effects are clamped to [0, ITEM_MAX] here, at adoption. A result for an owned item is its next version.
import { PROJECT_SD } from '../../../data/v2/research';
import { SAFETY_ITEMS, SAFETY_ITEM_BY_ID, publishedStrength } from '../../../data/v2/safetyItems';
import { hash32 } from '../core/rng';
import type { Day, GameStateV2, ItemId, OwnedItem, SafJobResult } from '../types';

/** 0–1 effects are clamped to [0, ITEM_MAX] at adoption [D, SPEC-RESEARCH §2.2]. */
export const ITEM_MAX = 0.99;
/** A method's strength is relative to its published effect (1 = as published), clamped to [0, METHOD_MAX] [D: four sd of
 *  the per-project draw above the published value, past anything a source reports]. */
export const METHOD_MAX = 2;
const clampItem = (id: ItemId, x: number) => Math.max(0, Math.min(SAFETY_ITEM_BY_ID[id]?.kind === 'method' ? METHOD_MAX : ITEM_MAX, x));

/** Standard normal of the world's seed and a key (Box–Muller on two hashes). */
function hashNormal(seed: number, key: string): number {
  const u = (k: string) => (hash32(seed, `${key}:${k}`) + 0.5) / 4294967297;
  return Math.sqrt(-2 * Math.log(u('a'))) * Math.cos(2 * Math.PI * u('b'));
}

/** A start item's hidden truth in this world (CHOICES A5): pub · exp(σ·Z − σ²/2), clamped. Engine only. */
export function startTruth(seed: number, id: ItemId): number {
  return clampItem(id, publishedStrength(id) * Math.exp(PROJECT_SD * hashNormal(seed, `startItem:${id}`) - PROJECT_SD ** 2 / 2));
}

/** A version-1 item the lab holds on the published estimate (stated range) with the world's hidden truth, owned from `day`
 *  (start items; a method or safeguard a catalog find hands over). */
function publishedItem(seed: number, id: ItemId, day: Day): OwnedItem {
  const pub = publishedStrength(id);
  return {
    id, version: 1, day, est: clampItem(id, pub), estSd: pub * PROJECT_SD, truth: startTruth(seed, id),
    built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 },
  };
}

/** The owned items at game start: the data's start items (instruments, methods, safeguards) and the start position's known ones. */
export function initialItems(seed: number, known: readonly string[] = []): Record<ItemId, OwnedItem> {
  const out: Record<ItemId, OwnedItem> = {};
  for (const d of SAFETY_ITEMS) if (d.start || known.includes(d.id)) out[d.id] = publishedItem(seed, d.id, 0);
  return out;
}

/** A method or safeguard a catalog find unlocks (not a research result): owned on the published estimate with the world's
 *  hidden truth. False when already owned. */
export function unlockItem(s: GameStateV2, id: ItemId): boolean {
  if (s.player.safety.items[id]) return false;
  s.player.safety.items[id] = publishedItem(s.setup.seed, id, s.time.day);
  return true;
}

/** Adopt an instrument, method or safeguard result (or its next version) into the owned items: est and truth clamped, built on `at.built` (the
 *  internal model of the day). `rigged` (until R6): the result came from a rigged test; it reads nothing (truth 0) and
 *  masks its kind. A new version keeps the training pressure against the instrument and is not yet validated. */
export function adoptItem(s: GameStateV2, id: ItemId, r: { est: number; estSd: number; truth: number }, at: { day: Day; built: OwnedItem['built']; tested: SafJobResult; rigged?: boolean }): OwnedItem {
  const prev = s.player.safety.items[id];
  const rigged = !!at.rigged;
  const item: OwnedItem = {
    id, version: (prev?.version ?? 0) + 1, day: at.day, est: clampItem(id, r.est), estSd: r.estSd, truth: rigged ? 0 : clampItem(id, r.truth),
    ...(rigged ? { rigged: true } : {}), built: at.built, tested: at.tested,
    ...(prev?.trainedAgainst ? { trainedAgainst: prev.trainedAgainst, trainedAgainstOn: prev.trainedAgainstOn ?? null } : {}),
  };
  s.player.safety.items[id] = item;
  return item;
}

/** The published value as a result: an item handed over without a research result (est = pub with the stated range: an
 *  instrument's rigged version result, a method or safeguard a catalog find unlocks). */
export const publishedResult = (id: ItemId) => {
  const pub = publishedStrength(id);
  return { est: pub, estSd: pub * PROJECT_SD, truth: pub };
};
