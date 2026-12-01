// Safeguards as owned items (safety rework R5c; SPEC-RESEARCH §2.10–2.11; interim until D3's restraint levels read them).
// A safeguard is an OwnedItem of kind 'safeguard' (T-TMON and T-CCLASS owned at start, T-RESAMPLE, T-LOCK, T-GATE from their
// projects). Its strength is its stop contribution (V2-SPEC §3.5.6–3.5.7; model v3 E6):
//
//   strength = item strength · D(gap), the gap = the contained model's OOM above the model the item was built on
//
// TRUE reads the item's truth (engine only), BELIEVED its estimate. Containment is the best owned AG07 safeguard's strength,
// the product classifier is T-CCLASS's, the gatekeeper's is T-GATE's relative to its published value.
import { SAFETY_ITEM_BY_ID, publishedStrength } from '../../../data/v2/safetyItems';
import type { GameStateV2, ItemId, OwnedItem } from '../types';
import { decayOom } from '../core/capScale';

/** The owned safeguard `id`, if owned. */
export const ownedSafeguard = (s: GameStateV2, id: ItemId): OwnedItem | undefined => {
  const t = s.player.safety.items[id];
  return t && SAFETY_ITEM_BY_ID[id]?.kind === 'safeguard' ? t : undefined;
};

/** A safeguard's strength at x OOM above V0: its truth (or, believed, its estimate) · D(gap from the model it was built on). */
export function safeguardStrength(t: OwnedItem, x: number, believed: boolean): number {
  const strength = believed ? Math.min(1, t.est) : t.truth;
  const decay = SAFETY_ITEM_BY_ID[t.id].decay;
  return strength * (decay ? decayOom(Math.max(0, x - t.built.oom), decay.oHalf, decay.k) : 1);
}

/** Containment (§3.5.7): controlLayer · the best owned AI-control safeguard's strength, x = the contained model's OOM above
 *  the start model. `believed` reads estimates. */
export function containment(s: GameStateV2, x: number, controlLayer: boolean, believed = false): number {
  if (!controlLayer) return 0;
  let best = 0;
  for (const t of Object.values(s.player.safety.items)) {
    const d = SAFETY_ITEM_BY_ID[t.id];
    if (d?.kind === 'safeguard' && d.programme === 'AG07') best = Math.max(best, safeguardStrength(t, x, believed));
  }
  return best;
}

/** A misuse classifier's strength on a model at x OOM; undefined when the lab does not own the classifiers. */
export function classifierStrength(s: GameStateV2, x: number, believed: boolean): number | undefined {
  const t = ownedSafeguard(s, 'T-CCLASS');
  return t ? safeguardStrength(t, x, believed) : undefined;
}

/** The gatekeeper's strength relative to its published value (1 = as published, 0 = not owned): TRUE its truth, BELIEVED
 *  its estimate. Capped at 2 like a method's strength. */
export function gatekeeperRelative(s: GameStateV2, believed: boolean): number {
  const t = ownedSafeguard(s, 'T-GATE');
  return t ? Math.min(2, (believed ? t.est : t.truth) / publishedStrength('T-GATE')) : 0;
}
