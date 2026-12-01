// Safeguards (SAFETY-REDESIGN §2.2 concept 7, §3.3; SR-13): the items a deployment's restraint holds (restraint.ts resolves
// the level and edits; a product's, or the AI staff's for the internal deployment). Each item lists its stop-rate
// contribution per act, its Slowdown (% of the deployment's useful work lost) and its cost (compute, people). Kinds:
//   control   trusted monitoring with defer-to-trusted (10% or 20% of actions) or Ctrl-Z resampling [S: research/20 F4]
//   review    human review of the work humans still do (stops acts below expert-human capability)
//   restrict  scoped context / no internet / no code execution: cuts Chances (usage ×RESTRICT); two-way (can be lifted)
//   lockdown  comms lockdown (AI 2027 Slowdown: lock the shared memory bank): halves the collusion / successor penalty
// What each item stops is the one stop function's (stop.ts, SPEC-HARM §2.3: containment blocks, the control protocol acts
// on the monitors' flags, review is a watcher); here only their Slowdown and cost lines.
// AG07 research improves the control item (its "contain" tools are the item's block at their strength; T-RESAMPLE
// unlocks the resample setting; T-LOCK unlocks the lockdown item); it is no longer a separate tool or a layer flag.

import { CONTROL_UPGRADE, LOCKDOWN_ITEM } from '../../../data/v2/restraint';
import { restraintItems, restraintOf, staffItems } from './restraint';
import type { ControlItem, ControlSetting, Deployment, GameStateV2, ProductItems, StaffItems } from '../types';

/** Greenblatt et al. 2023 trusted-monitoring table rows (research/20 F4) and Ctrl-Z (Bhatt et al. 2025) by setting.
 *  safety0 / safety = the protocol's safety without / with the setting; usefulness = share of useful work kept at the
 *  full trusted-model gap (≈ 1 OOM: GPT-3.5 trusted for GPT-4). */
export const CONTROL_SETTINGS: Record<ControlSetting, { label: string; safety0: number; safety: number; usefulness: number; deferShare: number; src: string }> = {
  // [S] 62% safe at 97% usefulness (no deferral) → 83% at 93% with 10% deferred.
  defer10: { label: 'Defer 10% to trusted', safety0: 0.62, safety: 0.83, usefulness: 0.93, deferShare: 0.1, src: 'S: Greenblatt F4' },
  // [S] 92% at 83% with 20% deferred.
  defer20: { label: 'Defer 20% to trusted', safety0: 0.62, safety: 0.92, usefulness: 0.83, deferShare: 0.2, src: 'S: Greenblatt F4' },
  // [S] Ctrl-Z resampling: attack success 58% → 7% at 5% usefulness cost; [D] its attack success read as "acts slipping
  // past" (safety = 1 − 0.07 against 1 − 0.58), its bash setting mapped onto every internal act.
  resample: { label: 'Resample suspicious actions', safety0: 0.42, safety: 0.93, usefulness: 0.95, deferShare: 0.05, src: 'S: Ctrl-Z F4; D: mapping' },
};
/** Greenblatt's no-deferral usefulness (audits and false alarms on 2% of actions) [S: F4]. */
export const CONTROL_U0 = 0.97;
/** Usage kept under a restriction (revenue, misuse reach, incident chances) [D, unchanged from restrictContext]. */
export const RESTRICT = 0.3;
/** Comms lockdown: × on the same-lineage collusion penalty [proxy: Greenblatt et al. 2023/24 arXiv 2312.06942 Table 6,
 *  input and output redaction or paraphrase cut the worst-signal loss 0.41 → 0.18 (≈ ×0.45); lockdown stands in for
 *  redaction / no shared scheme (Zolkowski et al. 2025 arXiv 2507.02737); research/RD-SR24-safety-params.md §2 K2, K6;
 *  SR-24b], and its Slowdown on the
 *  deployment's work [D: agents lose the shared memory bank; no source quantifies it]. */
export const LOCKDOWN_COLLUSION_MULT = 0.5;
export const LOCKDOWN_SLOWDOWN = 0.03;
/** Human-review staff: safety engineers per 10% of the lab's R&D work humans still review [D]. L15: 2.5 (was 5, set
 *  against a 100-head safety research-engineer start): full review keeps about half the sourced start's 50 safety
 *  research engineers, as it did before, so cases, eval suites and removals have people at the start. */
export const REVIEW_STAFF = 2.5;
/** Control-protocol compute: the trusted model reruns the deferred / resampled share of actions at its cost ratio [D:
 *  trusted model ≈ 1/10 of the watched model's FLOP per token]. */
export const CONTROL_TRUSTED_COST = 0.1;

export type SafeguardKind = 'control' | 'review' | 'restrict' | 'lockdown';
export const SAFEGUARD_LABEL: Record<SafeguardKind, string> = {
  control: 'Control protocol', review: 'Human review', restrict: 'Restriction', lockdown: 'Comms lockdown',
};

// What a deployment runs is its restraint's resolved items (restraint.ts): the AI staff's for the internal deployment, a
// product's own. A deployment with no items (open weights) runs nothing.
const staffOf = (s: GameStateV2, d: Deployment | undefined): StaffItems | undefined => (d?.channel === 'internal' ? staffItems(s) : undefined);
const productOf = (s: GameStateV2, d: Deployment | undefined): ProductItems | undefined => {
  const i = d ? restraintItems(d, s) : undefined;
  return i && 'misuse' in i ? i : undefined;
};
/** The control protocol setting a deployment runs (undefined = none). */
export function controlOf(s: GameStateV2, d: Deployment | undefined): ControlSetting | undefined {
  const i = d ? restraintItems(d, s) : undefined;
  return i && i.control !== 'off' ? i.control : undefined;
}
export const controlOn = (s: GameStateV2, d: Deployment | undefined) => !!controlOf(s, d);
export const reviewOn = (s: GameStateV2, d: Deployment | undefined) => !!staffOf(s, d)?.review;
export const isRestricted = (s: GameStateV2, d: Deployment | undefined) => !!productOf(s, d)?.restrict;
export const lockdownOnDep = (s: GameStateV2, d: Deployment | undefined) => !!staffOf(s, d)?.lockdown;
/** Usage multiplier of a deployment's restriction (1 when unrestricted). */
export const restrictMult = (s: GameStateV2, d: Deployment | undefined) => (isRestricted(s, d) ? RESTRICT : 1);

/** Comms lockdown on the lab's internal agents. */
export const lockdownOn = (s: GameStateV2) => staffItems(s).lockdown;
/** Setting of the lab's AI staff control protocol (defer 10% while none runs: the setting a new protocol takes). */
export function labControlSetting(s: GameStateV2): ControlSetting {
  const c = staffItems(s).control;
  return c === 'off' ? 'defer10' : c;
}
/** Whether the lab's AI staff run under a control protocol. */
export const staffControlOn = (s: GameStateV2) => staffItems(s).control !== 'off';

const unlocked = (s: GameStateV2, id: string) => !!s.player.safety.items[id];
/** Why an item cannot be added (undefined = it can). AG07 research unlocks resampling and the lockdown. */
export function cannotAdd(s: GameStateV2, d: Deployment, kind: SafeguardKind, setting?: ControlSetting): string | undefined {
  if (d.status === 'withdrawn') return 'Deployment is withdrawn';
  if (d.channel === 'open') return 'Open weights carry no restraint';
  if (kind === 'control' && setting === 'resample' && !unlocked(s, CONTROL_UPGRADE.needs)) return 'Needs Resample protocols (AI control research)';
  if (kind === 'lockdown' && !unlocked(s, LOCKDOWN_ITEM)) return 'Needs Comms lockdown (AI control research)';
  if (kind === 'lockdown' && d.channel !== 'internal') return 'Comms lockdown is for AI staff';
  if (kind === 'review' && d.channel !== 'internal') return 'Human review is for internal work';
  if (kind === 'restrict' && d.channel === 'internal') return 'Restriction is for products';
  return undefined;
}

/** Write one item edit on a deployment's restraint (the AI staff's for the internal deployment). */
function editItem(s: GameStateV2, d: Deployment, kind: SafeguardKind, on: boolean, setting?: ControlSetting) {
  const r = restraintOf(d, s);
  if (!r) return;
  const e = r.edits as Partial<ProductItems & StaffItems>;
  if (kind === 'control') e.control = on ? setting ?? 'defer10' : 'off';
  else if (kind === 'review') e.review = on;
  else if (kind === 'restrict') e.restrict = on;
  else e.lockdown = on;
}
/** Add (or re-set) an item as an edit on its restraint; returns an error string when it cannot be added. */
export function addSafeguard(s: GameStateV2, d: Deployment, kind: SafeguardKind, setting?: ControlSetting): string | undefined {
  const why = cannotAdd(s, d, kind, setting);
  if (why) return why;
  editItem(s, d, kind, true, setting);
  return undefined;
}
/** Remove an item (lifting a restriction, turning control off); false when it was not there. */
export function removeSafeguard(s: GameStateV2, d: Deployment, kind: SafeguardKind): boolean {
  const was = kind === 'control' ? controlOn(s, d) : kind === 'review' ? reviewOn(s, d) : kind === 'restrict' ? isRestricted(s, d) : lockdownOnDep(s, d);
  editItem(s, d, kind, false);
  return was;
}
/** Set / clear a deployment's control protocol without the unlock checks (events, scripts); on the internal
 *  deployment it is the AI staff's. */
export function setControl(s: GameStateV2, d: Deployment, on: boolean, setting: ControlSetting = 'defer10') {
  editItem(s, d, 'control', on, setting);
}
/** Set the AI staff's control protocol ('off' = none). */
export function setStaffControl(s: GameStateV2, setting: ControlItem) {
  s.player.safety.staff.edits.control = setting;
}

/** The one combine rule: stop = 1 − Π (1 − stop_i). */
export const combineStop = (stops: readonly number[]) => 1 - stops.reduce((m, x) => m * (1 - Math.max(0, Math.min(1, x))), 1);

/** Control protocol's cost at a setting and trusted-model gap (OOM; undefined = no trusted model, the full loss):
 *  usefulness = U0 − (U0 − U(setting))·min(1, gap ÷ 1 OOM). Its stop (on the monitors' flags) is stop.ts's. */
export function controlTerms(setting: ControlSetting, gapOom: number | undefined, gapFull = 1) {
  const c = CONTROL_SETTINGS[setting];
  const f = gapOom === undefined ? 1 : Math.min(1, Math.max(0, gapOom) / gapFull);
  const usefulness = CONTROL_U0 - (CONTROL_U0 - c.usefulness) * f;
  return { usefulness, slowdown: 1 - usefulness, deferShare: c.deferShare };
}

/** The control protocol's miss multiplier at a setting: (1 − safety) ÷ (1 − safety without it) (Greenblatt's table,
 *  Ctrl-Z) [S]; 1 with no protocol. */
export const controlMissMult = (setting: ControlSetting | undefined) => (setting ? (1 - CONTROL_SETTINGS[setting].safety) / (1 - CONTROL_SETTINGS[setting].safety0) : 1);
export interface SafeguardLine {
  kind: SafeguardKind;
  label: string;
  setting?: ControlSetting;
  /** Chances × (restriction, lockdown on collusion acts). */
  chancesMult: number;
  /** Share of the deployment's useful work (internal) or usage (product) lost. */
  slowdown: number;
  /** Compute: share of the deployment's compute added; people: safety engineers. */
  compute: number;
  people: number;
}

/** One deployment's items in player terms; `gapOom` the trusted-model gap (the control protocol's slowdown),
 *  `humanShare` the human share of the work review staffs. */
export function safeguardLines(s: GameStateV2, d: Deployment, o: { gapOom?: number; humanShare?: number }): SafeguardLine[] {
  const out: SafeguardLine[] = [];
  const setting = controlOf(s, d);
  if (setting) {
    const t = controlTerms(setting, o.gapOom);
    out.push({ kind: 'control', label: `${SAFEGUARD_LABEL.control}: ${CONTROL_SETTINGS[setting].label}`, setting, chancesMult: 1, slowdown: t.slowdown, compute: controlComputeShare(setting), people: 0 });
  }
  if (reviewOn(s, d)) out.push({ kind: 'review', label: SAFEGUARD_LABEL.review, chancesMult: 1, slowdown: 0, compute: 0, people: reviewStaff(o.humanShare ?? 0) });
  if (isRestricted(s, d)) out.push({ kind: 'restrict', label: SAFEGUARD_LABEL.restrict, chancesMult: RESTRICT, slowdown: 1 - RESTRICT, compute: 0, people: 0 });
  if (lockdownOnDep(s, d)) out.push({ kind: 'lockdown', label: SAFEGUARD_LABEL.lockdown, chancesMult: LOCKDOWN_COLLUSION_MULT, slowdown: LOCKDOWN_SLOWDOWN, compute: 0, people: 0 });
  return out;
}
/** Total Slowdown of a deployment's items: 1 − Π (1 − slowdown_i). */
export const totalSlowdown = (lines: readonly SafeguardLine[]) => combineStop(lines.map((l) => l.slowdown));
/** Human review on the lab's internal work (the AI staff restraint's review item). */
export const labReviewOn = (s: GameStateV2) => staffItems(s).review;

// ───────── SR-13b: the costs each line shows are charged ─────────

/** Control protocol compute as a share of the watched deployment's compute: the deferred / resampled share × the trusted
 *  model's cost ratio (safeguardLines' `compute`). Internal: out of each AI staff job's own compute
 *  (departments/agents.ts jobControlShare); products: to the product's serving (worldfx/revenue.ts). */
export const controlComputeShare = (setting: ControlSetting = 'defer10') => CONTROL_SETTINGS[setting].deferShare * CONTROL_TRUSTED_COST;
/** A product's serving overhead from its safeguards (share of its serving need): the control protocol's compute. */
export function productSafeguardOverhead(s: GameStateV2, d: Deployment): number {
  const c = controlOf(s, d);
  return c ? controlComputeShare(c) : 0;
}
/** Usage kept on a product by its safeguards: restriction × RESTRICT and the control protocol's Slowdown at the full
 *  trusted gap (products defer to the trusted model with no measured gap: actTable's product line). */
export function productUsageMult(s: GameStateV2, d: Deployment): number {
  if (d.held) return 0; // SR-19: held by the Safety framework (serves nobody until released or overridden)
  const c = controlOf(s, d);
  return restrictMult(s, d) * (c ? 1 - controlTerms(c, undefined).slowdown : 1);
}
/** Human-review staff (safety research engineers) at a human share of the lab's R&D work (safeguardLines' `people`). */
export const reviewStaff = (humanShare: number) => Math.round(REVIEW_STAFF * 10 * Math.max(0, Math.min(1, humanShare)));
