// The one stop function (SPEC-HARM §2.3, task H4). Output only: no state changes, no RNG. Owner: WS2.
//
//   stop(act k, place, model v, restraint, view) = 1 − (1 − block′)(1 − caught′)
//     reach r   = the backdoor reach of v's lineage (internal places only; 0 on products and for misuse)
//     block′    = block · (1 − r),   caught′ = caught · (1 − r)
//     block     = 1 − (1 − contain)(1 − security_k · WSL/5)(1 − gate_k)(1 − productGuard_k)
//     caught    = 1 − Π_w (1 − watched_w · flagged_{w,k} · actedOn_w)
// Watchers, one shape:
//   monitor   watched = the restraint's watched share of the place's actions (coverage, AI 2027 fn 51);
//             flagged = 1 − (1 − catchAt(gap) · legible_k · collusion_k)(1 − probe_k)   (CHOICES B1, below);
//             a control protocol acts on its flags: flagged′ = 1 − (1 − flagged) · missMult (Greenblatt / Ctrl-Z);
//             with nothing watched it stops nothing
//   human     watched = the share of the work humans still do × review staffing served; flagged = HUMAN_REVIEW ·
//             gapFactor(v − expert humans) (internal places only)
//   spot      watched = the spot-check share in effect; flagged = verifiability of the work's kind · gapFactor(v −
//             expert humans) (AI-done safety work only)
// Containment is a block (it is not inside any catch). Misuse is people's: no containment, no watchers, no reach; the
// product's guard blocks it. The view (safetyView.ts) supplies every hidden or believed input (levels, legibility, probe
// strength, containment and classifier strength, footholds' reach), the restraint every choice the player makes (control
// setting, review, lockdown, monitors and their watched shares, spot-checks): D3's previews pass a hypothetical one.
//
// Runtime imports: data, the kernel, safeguards.ts and restraint.ts only (this file stays out of the engine's import cycle).
import { COLLUSION_TRAITS, COPY_COLLUSION } from '../../../data/v2/features';
import { HUMAN_REVIEW } from '../../../data/v2/danger';
import { HUMAN_REVIEW_L, MONITOR_ACTED_ON } from '../../../data/v2/oversight';
import { VERIFIABILITY } from '../../../data/v2/agendas';
import { oomOfLevel } from '../core/capScale';
import { gapFactor, monitorCatchAt } from '../core/traitInputs';
import { MISUSE_BLOCK } from '../../../data/v2/restraint';
import { newProductRestraint, productItems } from './restraint';
import { CONTROL_SETTINGS, LOCKDOWN_COLLUSION_MULT } from './safeguards';
import type { ControlSetting, Deployment, GameStateV2, ModelVersion, ToolFamily, TraitId } from '../types';
import type { FootholdTerms, SafetyView } from './safetyView';

// ───────────────────────────── data ─────────────────────────────

/** [S] Baker et al. 2025 (arXiv 2503.11926): a monitor reading the chain of thought recalls 95% of systemic reward
 *  hacks, one reading the actions only 60%. CHOICES B1: unreadable reasoning cuts a watcher's catch to 60/95 of itself. */
export const BAKER_COT_RECALL = 0.95;
export const BAKER_ACTION_RECALL = 0.6;
/** [D] Escape's formally verified gatekeeper (T-GATE) blocks half the attempts at its published strength (today's ×0.5); the
 *  owned item's strength scales it (view.gate: relative to the published value). */
export const GATE_BLOCK = 0.5;
/** An open release keeps only the base run's hazard-data filter (a product's misuse filter blocks data/v2/restraint.ts
 *  MISUSE_BLOCK; classifiers add up to half again at full strength 0.4). */
const HAZARD_FILTER = 0.5;

// ───────────────────────────── types ─────────────────────────────

export type StopKind = 'misbehaviour' | 'covert' | 'escape' | 'misuse' | 'takeover';
/** What the stop function needs of an act: its kind, the trait watchers read (an incident's apparent trait) and its
 *  weight-security share security_k. */
export interface StopAct { kind: StopKind; trait?: TraitId; security?: number }

/** Where the act happens. `humanShare` = the share of the watched work humans still do (human review watches it); `d` =
 *  the product (misuse: its safeguards); `work` = AI-done safety work of this instrument kind (spot-checks watch it). */
export interface StopPlace { internal: boolean; humanShare: number; d?: Deployment; work?: ToolFamily }

/** The player's choices at a place (D3 previews pass hypothetical ones). `review` = human review's staffing served
 *  (0 = no review); `monitors` = each watcher model and the share of the place's actions it watches. */
export interface StopRestraint {
  control?: ControlSetting;
  review: number;
  lockdown: boolean;
  monitors: readonly { m: ModelVersion; watched: number }[];
  spot: number;
}
export const NO_RESTRAINT: StopRestraint = { review: 0, lockdown: false, monitors: [], spot: 0 };

/** One watcher's part on one act (L2's per-watcher detail). `flagged0` / `caught0` before the control protocol. */
export interface WatcherPart {
  who: 'monitor' | 'human' | 'spot'; id?: string;
  watched: number; flagged: number; flagged0: number; actedOn: number; caught: number; caught0: number;
  gapOom: number; copy: boolean;
}
/** The parts of one act's stop. block / caught after the reach; block0 / caught0 before it. */
export interface StopParts {
  contain: number; security: number; gate: number; guard: number; reach: number;
  block0: number; caught0: number; block: number; caught: number; stop: number;
  watchers: WatcherPart[];
  /** The probe route's flag on the act's trait (0 with no monitor or no internals instrument). */
  probe: number;
}

/** A place's trait-independent parts, computed once (incident rolls read many acts at one place). */
export interface PlaceStop {
  s: GameStateV2; v: ModelVersion; view: SafetyView; place: StopPlace; restraint: StopRestraint;
  contain: number; wsl: number; reach: number; gate: number; miss: number;
  /** The view's footholds of v (internal places; their reach is `reach`). */
  footholds?: FootholdTerms;
  monitors: { m: ModelVersion; watched: number; gapOom: number; copy: boolean }[];
  human?: { watched: number; flagged: number; gapOom: number };
  spot?: { watched: number; flagged: number; gapOom: number };
  memo: Map<TraitId, { legible: number; probe: number }>;
  guard?: number;
}

// ───────────────────────────── parts ─────────────────────────────

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Capability gap overseen − overseer in OOM of effective compute on the display level map (≥ 0). */
const gapOf = (s: GameStateV2, overseenL: number, overseerL: number) => Math.max(0, oomOfLevel(s.hidden.timeline, overseenL) - oomOfLevel(s.hidden.timeline, overseerL));
/** The control protocol's miss multiplier at a setting: (1 − safety) ÷ (1 − safety without it) (Greenblatt's table,
 *  Ctrl-Z) [S]; 1 with no protocol. */
export const controlMissMult = (setting: ControlSetting | undefined) => (setting ? (1 - CONTROL_SETTINGS[setting].safety) / (1 - CONTROL_SETTINGS[setting].safety0) : 1);
/** B1: a watcher's catch kept at reasoning legibility L (1 = fully readable: Baker's CoT monitor; 0 = actions only). */
export const legibleFactor = (L: number) => (BAKER_ACTION_RECALL + (BAKER_COT_RECALL - BAKER_ACTION_RECALL) * clamp01(L)) / BAKER_COT_RECALL;
/** The collusion factor of a same-lineage watcher on collusion-relevant acts (Greenblatt Table 6 worst signal [S]; × 0.5
 *  under comms lockdown [proxy, SR-24b]); 1 otherwise. */
export const collusionFactor = (copy: boolean, trait: TraitId | undefined, lockdown: boolean) =>
  copy && !!trait && COLLUSION_TRAITS.includes(trait) ? 1 - COPY_COLLUSION * (lockdown ? LOCKDOWN_COLLUSION_MULT : 1) : 1;
/** Same lineage: the watcher shares the watched model's base (itself, a post-train or stream on it, a mini of it). */
export const sameLineage = (a: Pick<ModelVersion, 'baseId'>, b: Pick<ModelVersion, 'baseId'>) => a.baseId === b.baseId;

/** A product's misuse guard (productGuard_k): its safeguard level × the classifier boost; an open release: the base
 *  run's hazard-data filter only. Classifier strength through the view. */
export function productGuard(s: GameStateV2, v: ModelVersion, d: Deployment, view: SafetyView): number {
  if (d.channel === 'open') return s.player.models.bases.find((b) => b.id === v.baseId)?.design.curation.hazard ? HAZARD_FILTER : 0;
  const cls = view.classifier(s, v);
  const boost = cls !== undefined ? 0.5 + 0.5 * Math.min(1, cls / 0.4) : 1;
  return clamp01(MISUSE_BLOCK[productItems(s, d.restraint ?? newProductRestraint()).misuse] * boost);
}

/** The trait-independent parts of the stop at a place: containment, weight security, reach, the gatekeeper, the control
 *  protocol's miss multiplier and each watcher's watched share, gap and lineage. */
export function placeStop(s: GameStateV2, v: ModelVersion, place: StopPlace, restraint: StopRestraint, view: SafetyView): PlaceStop {
  const Lv = view.level(s, v);
  const monitors = restraint.monitors.filter((w) => w.watched > 0).map((w) => ({ m: w.m, watched: clamp01(w.watched), gapOom: gapOf(s, Lv, view.level(s, w.m)), copy: sameLineage(v, w.m) }));
  const gh = gapOf(s, Lv, HUMAN_REVIEW_L);
  const humanW = place.internal ? clamp01(place.humanShare) * clamp01(restraint.review) : 0;
  const footholds = place.internal ? view.footholds(s, v) : undefined;
  return {
    s, v, view, place, restraint,
    contain: restraint.control ? view.contain(s, v) : 0,
    wsl: place.internal ? s.player.security.wsl : 0,
    reach: footholds?.reach ?? 0, footholds,
    gate: Math.min(1, GATE_BLOCK * view.gate(s)),
    miss: controlMissMult(restraint.control),
    monitors,
    ...(humanW > 0 ? { human: { watched: humanW, flagged: HUMAN_REVIEW * gapFactor(gh), gapOom: gh } } : {}),
    ...(place.work && restraint.spot > 0 ? { spot: { watched: clamp01(restraint.spot), flagged: VERIFIABILITY[place.work] * gapFactor(gh), gapOom: gh } } : {}),
    memo: new Map(),
  };
}

function readTrait(ps: PlaceStop, trait: TraitId): { legible: number; probe: number } {
  let r = ps.memo.get(trait);
  if (!r) ps.memo.set(trait, (r = { legible: ps.view.legible(ps.s, ps.v, trait), probe: ps.view.probe(ps.s, ps.v, trait) }));
  return r;
}

/** The monitor watchers' parts on an act of `trait` (B1's flag rule, control on the flags). */
function monitorParts(ps: PlaceStop, trait: TraitId | undefined): { parts: WatcherPart[]; probe: number } {
  if (!ps.monitors.length || !trait) return { parts: [], probe: 0 };
  const { legible, probe } = readTrait(ps, trait);
  const parts = ps.monitors.map((w): WatcherPart => {
    const model = monitorCatchAt(w.gapOom) * legibleFactor(legible) * collusionFactor(w.copy, trait, ps.restraint.lockdown);
    const flagged0 = 1 - (1 - model) * (1 - probe);
    const flagged = 1 - (1 - flagged0) * ps.miss;
    return { who: 'monitor', id: w.m.id, watched: w.watched, flagged, flagged0, actedOn: MONITOR_ACTED_ON, caught: w.watched * flagged * MONITOR_ACTED_ON, caught0: w.watched * flagged0 * MONITOR_ACTED_ON, gapOom: w.gapOom, copy: w.copy };
  });
  return { parts, probe };
}

const plainPart = (who: 'human' | 'spot', w: { watched: number; flagged: number; gapOom: number }): WatcherPart =>
  ({ who, watched: w.watched, flagged: w.flagged, flagged0: w.flagged, actedOn: 1, caught: w.watched * w.flagged, caught0: w.watched * w.flagged, gapOom: w.gapOom, copy: false });

/** The stop of one act at a computed place. `withCaught` false skips the watchers (rolls need them only for an
 *  attempt that got through the block). */
export function stopAt(ps: PlaceStop, act: StopAct, withCaught = true): StopParts {
  const misuse = act.kind === 'misuse';
  const contain = misuse ? 0 : ps.contain;
  const security = ps.place.internal ? clamp01((act.security ?? 0) * ps.wsl / 5) : 0;
  const gate = act.kind === 'escape' ? ps.gate : 0;
  const guard = misuse && ps.place.d ? (ps.guard ??= productGuard(ps.s, ps.v, ps.place.d, ps.view)) : 0;
  const reach = misuse ? 0 : ps.reach;
  const block0 = 1 - (1 - contain) * (1 - security) * (1 - gate) * (1 - guard);
  let watchers: WatcherPart[] = [];
  let probe = 0;
  if (withCaught && !misuse) {
    const m = monitorParts(ps, act.trait);
    probe = m.probe;
    watchers = m.parts;
    if (ps.human) watchers.push(plainPart('human', ps.human));
    if (ps.spot) watchers.push(plainPart('spot', ps.spot));
  }
  const caught0 = 1 - watchers.reduce((a, w) => a * (1 - w.caught), 1);
  const block = block0 * (1 - reach);
  const caught = caught0 * (1 - reach);
  return { contain, security, gate, guard, reach, block0, caught0, block, caught, stop: 1 - (1 - block) * (1 - caught), watchers, probe };
}

/** THE stop function: stop(act, place, model, restraint, view) (SPEC-HARM §2.3; D3 calls it with a hypothetical
 *  restraint for previews). */
export function stop(s: GameStateV2, act: StopAct, place: StopPlace, v: ModelVersion, restraint: StopRestraint, view: SafetyView): StopParts {
  return stopAt(placeStop(s, v, place, restraint, view), act);
}

/** Caught by the monitors alone (before the reach): footholds' monitor symptom channel. */
export const monitorCaught = (p: StopParts) => 1 - p.watchers.filter((w) => w.who === 'monitor').reduce((a, w) => a * (1 - w.caught), 1);

/** A monitor's strength for its logs (runtime readings): the largest watched share × gapFactor (1 = a full-coverage
 *  monitor with no oversight gap). */
export const monitorStrength = (ps: PlaceStop) => ps.monitors.reduce((a, w) => Math.max(a, w.watched * gapFactor(w.gapOom) * MONITOR_ACTED_ON), 0);
