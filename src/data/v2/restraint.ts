// Restraint levels (SPEC-LEVERS §3.1, CHOICES C1-C3; safety rework task L1): one ladder of four levels, Light · Standard ·
// Strict · Locked down, for each product and for the lab's AI staff as one deployment. A level is a value for every item of
// its kind; the deployment's state is `{level, edits}` and safety/restraint.ts resolves it (edits on top of the level,
// unlock fallbacks). Open weights carry no restraint (only the base run's hazard filter, safety/stop.ts).
//
// Every row below lists its four values in ladder order, so each item is an ordered scale: `ITEM_ORDER` gives the
// order of an item's values (low to high restraint) for "the highest level met".
//
// Sources: [S] sourced, [D] designer value, as in SPEC-LEVERS §3.1.
import type { ControlItem, MisuseFilter, RestraintLevel } from '../../engine/v2/types';

export const RESTRAINT_LEVELS: readonly RestraintLevel[] = ['light', 'standard', 'strict', 'locked'];
export const LEVEL_LABEL: Record<RestraintLevel, string> = { light: 'Light', standard: 'Standard', strict: 'Strict', locked: 'Locked down' };

/** Kinds of deployment that carry a restraint: a product (consumer, api, enterprise) and the lab's AI staff. */
export type RestraintKind = 'product' | 'staff';

/** The share of a watched job's compute (staff) or of a product's serving need that watchers may spend (C2): the watched
 *  share of actions is min(1, budget ÷ the watcher's cost ratio) (AI 2027 fn 51, unchanged). Read from L2 on.
 *   1%: AI 2027 fn 51's example (a monitor at 1% of the work's cost).
 *   5%: AI 2027's compute forecast ("10x lower cost ... roughly half of all tokens", ÷ 20) [S]: a 1/10-cost watcher
 *       watches half the actions at 5%.
 *   10%: every action watched by a 1/10-cost watcher (Greenblatt et al. 2023: trusted monitoring watches all) [S shape].
 *   20% [D]. */
export const MONITOR_BUDGET: Record<RestraintKind, readonly [number, number, number, number]> = {
  staff: [0.01, 0.05, 0.1, 0.2],
  product: [0, 0, 0.1, 0.2],
};

/** Control protocol (trusted monitoring with deferral, safety/safeguards.ts CONTROL_SETTINGS) per level. The value is the
 *  setting at that level BEFORE unlocks: a level that holds a deferral takes Ctrl-Z resampling once the lab owns it
 *  (`CONTROL_UPGRADE`); "the strongest owned" is a rule, not a choice.
 *   [S] Greenblatt et al. 2023 table: 62% safe at 97% useful, 83% at 93% with 10% deferred, 92% at 83% with 20% deferred;
 *       Ctrl-Z (Bhatt et al. 2025): attack success 58% → 7% at 95% useful.
 *  Staff: Strict defers 10%, Locked down 20%. Products: only Locked down, at the strongest owned (20% before resampling). */
export const CONTROL: Record<RestraintKind, readonly [ControlItem, ControlItem, ControlItem, ControlItem]> = {
  staff: ['off', 'off', 'defer10', 'defer20'],
  product: ['off', 'off', 'off', 'defer20'],
};
/** Resampling dominates both deferral settings (lower miss multiplier at less slowdown): once the lab owns it
 *  (the item below), any held deferral resolves to it. */
export const CONTROL_UPGRADE = { to: 'resample', needs: 'T-RESAMPLE' } as const;

/** Misuse filter of a product per level: the usage policy blocks 30%, classifiers 60% (× the owned classifier's strength),
 *  hardened 85% [D, today's table]. The capability cost of each (OOM) is serving.ts SAFEGUARD_DG [D]. Today's "minimal"
 *  setting is gone: it cost the same as the usage policy and stopped less. */
export const MISUSE: readonly [MisuseFilter, MisuseFilter, MisuseFilter, MisuseFilter] = ['policy', 'classifiers', 'hardened', 'hardened'];
export const MISUSE_BLOCK: Record<MisuseFilter, number> = { policy: 0.3, classifiers: 0.6, hardened: 0.85 };

/** Human review of the work humans still do (AI staff): on from Strict (staff: safety/safeguards.ts REVIEW_STAFF). */
export const REVIEW: readonly [boolean, boolean, boolean, boolean] = [false, false, true, true];

/** Human spot-checks of AI safety work (CHOICES C3; the "spotCheck" need in the safety engineers' list): none, 2%, 10%, 10%.
 *  2%: Greenblatt et al. 2023's 2% human audit budget [S]; 10% [D, today's top step]. */
export const SPOT: readonly [number, number, number, number] = [0, 0.02, 0.1, 0.1];

/** Comms lockdown (AI staff): on at Locked down once the lab owns it (`LOCKDOWN_ITEM`). Collusion ×0.5 [proxy: Greenblatt
 *  Table 6, SR-24b] and slowdown 3% [D] are safety/safeguards.ts LOCKDOWN_*. */
export const LOCKDOWN: readonly [boolean, boolean, boolean, boolean] = [false, false, false, true];
export const LOCKDOWN_ITEM = 'T-LOCK';

/** Restriction (products: scoped context, no tools; usage ×RESTRICT [D, safety/safeguards.ts]): on at Locked down. */
export const RESTRICT_ON: readonly [boolean, boolean, boolean, boolean] = [false, false, false, true];

/** Containment (an owned containment safeguard, SPEC-RESEARCH R5c) is not a separate item: it follows the control
 *  protocol (stop.ts: contain acts while a protocol runs), so it is on from the levels that hold one. */

/** Ladder order of each ordered item's values, low to high restraint ("the highest level met" compares ranks). */
export const ITEM_ORDER = {
  control: ['off', 'defer10', 'defer20', 'resample'],
  misuse: ['policy', 'classifiers', 'hardened'],
} as const;
