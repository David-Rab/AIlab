// Safeguards on the old path (until R5c; instruments and methods are owned items, safety/instruments.ts, methods.ts). A
// safeguard's strength vs capability (V2-SPEC §3.5.6–3.5.7; model v3 E6): s0 · efficacy · D(gap), the gap = the
// contained model's OOM above the model the safeguard was validated on at unlock (data/v2/oversight.ts DECAY_KAPPA).
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { SAFETY_ITEM_BY_ID } from '../../../data/v2/safetyItems';
import { TECHNIQUES, TECHNIQUE_BY_ID } from '../../../data/v2/techniques';
import type { GameStateV2, TechniqueId, TechniqueState } from '../types';
import { believedEfficacy, trueEfficacy } from './common';
import { versionOom } from './oversight';
import { internalVersion } from '../models/labs';
import { decayOom } from '../core/capScale';

/** A safeguard's strength at x OOM above V0: s0 · efficacy (true: hidden; believed: posterior mean) · D(gap). */
function safeguardStrength(s: GameStateV2, t: TechniqueState, x: number, believed: boolean): number {
  const efficacy = believed ? believedEfficacy(s, t.agenda) : trueEfficacy(s, t.agenda);
  return t.s0 * efficacy * decayOom(Math.max(0, x - t.validatedOom), t.oHalf, t.k);
}

/** TRUE safeguard strength. Engine only. */
export const strengthTrue = (s: GameStateV2, t: TechniqueState, x: number): number => safeguardStrength(s, t, x, false);

/** BELIEVED safeguard strength. Safe for UI and U. */
export const strengthBelieved = (s: GameStateV2, t: TechniqueState, x: number): number => safeguardStrength(s, t, x, true);

/** Technique state from its data row. */
export function techniqueFromDef(id: TechniqueId, unlocked: boolean): TechniqueState {
  const d = TECHNIQUE_BY_ID[id];
  const a = AGENDA_BY_ID[d.agenda];
  return {
    id, agenda: d.agenda, unlocked, active: unlocked && d.role !== 'fix',
    s0: d.s0, oHalf: a.oHalf, k: a.k, validatedOn: null, validatedOom: 0,
  };
}

/** Whether technique `id` is an owned item (an instrument or a method) rather than technique state. */
export const isItemId = (id: TechniqueId): boolean => { const k = SAFETY_ITEM_BY_ID[id]?.kind; return k === 'instrument' || k === 'method'; };

/** The catalog's safeguards and other fix rows (instruments and methods are owned items); start-unlocked ones are unlocked
 *  and (unless 'fix') active. */
export function initialTechniques(): Record<TechniqueId, TechniqueState> {
  const out: Record<TechniqueId, TechniqueState> = {};
  for (const d of TECHNIQUES) if (!isItemId(d.id)) out[d.id] = techniqueFromDef(d.id, !!d.startUnlocked);
  return out;
}

export function techniqueRole(t: TechniqueState): 'detect' | 'fix' | 'contain' {
  return TECHNIQUE_BY_ID[t.id]?.role ?? 'detect';
}

/** Unlock a catalog safeguard (no-op if already unlocked; instruments and methods are owned items). Returns true if newly
 *  unlocked. */
export function unlockTechnique(s: GameStateV2, id: TechniqueId): boolean {
  if (isItemId(id)) return false;
  const t = s.player.safety.techniques[id] ?? (TECHNIQUE_BY_ID[id] ? techniqueFromDef(id, false) : undefined);
  if (!t || t.unlocked) return false;
  t.unlocked = true;
  t.active = techniqueRole(t) !== 'fix';
  // SR-08: validated on the internal model at unlock (SR-09 replaces this with validation jobs).
  const iv = internalVersion(s);
  t.validatedOn = iv?.id ?? null;
  t.validatedOom = iv ? versionOom(s, iv) : 0;
  s.player.safety.techniques[id] = t;
  return true;
}

/**
 * Containment (§3.5.7): Contain(x) = controlLayer · max_{t ∈ AG07} strength_t(x), x = the contained model's OOM above
 * the start model. `believed` uses posterior means.
 */
export function containment(s: GameStateV2, x: number, controlLayer: boolean, believed = false): number {
  if (!controlLayer) return 0;
  let best = 0;
  for (const t of Object.values(s.player.safety.techniques)) {
    if (t.agenda !== 'AG07' || !t.unlocked || !t.active || techniqueRole(t) !== 'contain') continue;
    best = Math.max(best, believed ? strengthBelieved(s, t, x) : strengthTrue(s, t, x));
  }
  return best;
}
