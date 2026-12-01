// Effective control and loss of control as a process (model v3 E9; MODEL-V3 §11.4). Owner: WS2.
//
// Every value is in data/v2/danger.ts CONTROL.
//   exposure E(v) = Mis(v) · (1 − O_eff(v)) · (1 + F(v))      the misaligned capacity of model v the lab can neither
//                                                              see nor undo
//     Mis      the hidden misalignment index (traits.ts misalignment)
//     O_eff    the takeover row's stop (stop.ts, SPEC-HARM §2.3) at v's internal place: 1 − (1 − block·(1 − r))(1 −
//              caught·(1 − r)), block = containment, caught = v's fleet's monitors, human review, control on the monitors'
//              flags; r = the lineage's backdoor reach (located backdoors at half weight)
//     F        footholds' capacity outside oversight: hidden compute (share of the installed fleet ÷ 5%), escaped copies
//              0.25·(1 + log₂ copies) each, steered successors in v's lineage 2·Σ|δ|; located ones at half weight
//   control C = 1 − E (clamped), the lab's lowest over its best model and its running internal fleets (s.player.safety.
//              effectiveControl, refreshed daily by controlStep; the player sees `believed` only)
//   loss    E > θ_w = doomThreshold + ε_w (C below 1 − θ_w) while the AI can act on it:
//              · the lab's ASI (endings: resolveAsi reads the stored end check, s.player.safety.endCheck, written by controlStep);
//              · an escaped copy (hunted, gone quiet or never noticed) once it holds ≥ 2 copies and the lab's frontier is
//                at SAR: its own exposure Mis·(1 + 0.25·log₂ copies) (no oversight at all outside the lab).
//            ε_w ~ Logistic(0, 0.06) is drawn once per world (hidden.toleranceNoise), so with no oversight and no
//            footholds P(loss | Mis) over worlds equals v1's σ((Mis − doomThreshold)/0.06), but no ending rolls it.
// Growth once control is low (hash draws only: no named RNG stream moves):
//   · an escaped copy acquires compute: size × 2 per 30 d · (Mis/0.4) · D_w · (1 − cyber defence), ≤ 16 copies;
//   · a hidden compute reservation grows 1/60 of itself per day × its lineage's exposure × D_w, ≤ the agent pool;
//   · a backdoor raises exfiltration odds: its reach bypasses weight security and containment (incidents.ts);
//   · an escape goes unnoticed with P = 1 − C of the escaping model: a hidden copy (no alert, no hunt); its outbound
//     traffic makes it suspected at 1/180 per day × WSL/5 (footholdDetection.ts).
import { CONTROL } from '../../../data/v2/danger';
import { actRow, type ActTerms } from './acts';
import { hash32 } from '../core/rng';
import { internalFleets } from '../departments/agents';
import { bestPlayerVersion } from '../models/labs';
import type { EndCheck, EndRow, Foothold, GameStateV2, ModelVersion, SystemCtx } from '../types';
import { defenceIndex } from '../worldfx/readouts';
import { clamp01 } from './common';
import { gatekeeperRelative } from './safeguardItems';
import { escapeResolved, footholdsOf, isActive, lineageOf } from './footholds';
import { BELIEF, TRUTH, type SafetyView } from './safetyView';
import { fleetRestraint } from './acts';
import { placeStop, type Restraint } from './stop';
import { misalignment } from '../core/traitGraph';
import { alignOf } from './align';

/** θ_w: the exposure this world tolerates (doomThreshold + its hidden tolerance noise), clamped to [0.05, 0.95]. */
export function lossThreshold(s: Pick<GameStateV2, 'hidden'>): number {
  return Math.min(0.95, Math.max(0.05, s.hidden.doomThreshold + (s.hidden.toleranceNoise ?? 0)));
}
/** The control level below which control is lost (1 − θ_w). Engine only. */
export const controlThreshold = (s: GameStateV2) => 1 - lossThreshold(s);

export interface ControlTerms {
  versionId: string;
  mis: number;
  /** The takeover row's stop before the reach, the lineage's backdoor reach, its block and caught after the reach and
   *  the stop left after it (O_eff). */
  oversight: number; reach: number; block: number; caught: number; oEff: number;
  /** Footholds' capacity: hidden compute, escaped copies, steered successors, total F. */
  hiddenCompute: number; copies: number; steered: number; F: number;
  /** BELIEF: the unfound allowance's part of F and of the reach (0 on the truth). */
  unfoundF: number; unfoundReach: number;
  exposure: number; control: number;
  /** The takeover act's terms (acts.ts): the act table's composite row. */
  takeover: ActTerms;
}

/** Control terms of model v on a view: the truth's (TRUE traits, levels and footholds; engine only) or the lab's belief
 *  (belief estimate of Mis, believed stop, the footholds it knows of and the unfound allowance). One function, two sets
 *  of inputs; `restraint` = v's fleet's today unless a preview passes another. */
export function exposureTerms(s: GameStateV2, v: ModelVersion, view: SafetyView, restraint: Restraint = fleetRestraint(s, v)): ControlTerms {
  const ps = placeStop(s, v, { internal: true, humanShare: 1 - view.rdShare(s) }, restraint, view);
  const takeover = actRow(s, 'TAKEOVER', { v, ps }, view);
  const st = takeover.parts!;
  const f = ps.footholds ?? view.footholds(s, v);
  const mis = takeover.disposition;
  const exposure = takeover.rate;
  return { versionId: v.id, mis, oversight: 1 - (1 - st.block0) * (1 - st.caught0), reach: st.reach, block: st.block, caught: st.caught, oEff: st.stop, hiddenCompute: f.hiddenCompute, copies: f.copies, steered: f.steered, F: f.F, unfoundF: f.unfoundF, unfoundReach: f.unfoundReach, exposure, control: clamp01(1 - exposure), takeover };
}

/** Control terms of model v (TRUE traits, levels and footholds). Engine only. */
export const controlTerms = (s: GameStateV2, v: ModelVersion): ControlTerms => exposureTerms(s, v, TRUTH);

/** The models whose control counts: the lab's best model (its ASI when it gets there) and each running internal fleet. */
function candidates(s: GameStateV2): ModelVersion[] {
  const out: ModelVersion[] = [];
  const best = bestPlayerVersion(s);
  if (best) out.push(best);
  for (const fl of internalFleets(s)) if (fl.v.status !== 'retired' && !out.includes(fl.v)) out.push(fl.v);
  return out;
}

// ───────────────────────────── escaped copies ─────────────────────────────

/** Misalignment index of an escaped copy (stored at escape; else its version's today). */
function copyMis(s: GameStateV2, f: Foothold): number {
  if (f.mis !== undefined) return f.mis;
  const v = s.player.models.versions.find((x) => x.id === f.versionId);
  return v ? misalignment(alignOf(s, v.id).traitsTrue) : 0;
}

/** Daily doubling rate of an escaped copy's compute (log₂ per day): (1/copyDoubling)·(Mis/misRef)·D_w·(1 − cyber defence). */
export function copyGrowthRate(s: GameStateV2, f: Foothold): number {
  return (copyMis(s, f) / CONTROL.misRef) * s.hidden.difficultyMult * (1 - defenceIndex(s, 'cyber')) / CONTROL.copyDoubling;
}

/** Does security notice an escape of model v today? P = the lab's control of v (hash draw; no named stream moves). */
export function escapeNoticed(s: GameStateV2, v: ModelVersion, day: number): boolean {
  const u = hash32(s.setup.seed, `control:escape:${v.id}:${day}`) / 4294967296;
  return u < controlTerms(s, v).control;
}

// ───────────────────────────── the player's estimate ─────────────────────────────

/** What the player sees (E11's control readout): the believed control of the lab's AI and the model it is lowest for.
 *  Never the true level or the world's threshold (R9). */
export function controlView(s: GameStateV2): { believed: number; versionId?: string } {
  const c = s.player.safety.effectiveControl;
  return { believed: c?.believed ?? 1, versionId: c?.versionId };
}

// ───────────────────────────── daily step ─────────────────────────────

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** [D] The verified gatekeeper's share of the end check's containment at its published strength (today's flat +0.2 for owning
 *  it), scaled by the owned item's truth relative to the published value, up to GATE_CONTAIN_MAX (today's +0.2 and +0.1
 *  with a strong AG10 line together). */
const GATE_CONTAIN = 0.2;
const GATE_CONTAIN_MAX = 0.3;

/** The end check (SPEC-HARM §2.6): the takeover row on the truth view for each candidate (the best model first), the
 *  best model's containment at ASI, each active escaped copy's row (stop 0, F its own size term) and the copy that takes
 *  control today. Endings and the epilogue read this and nothing else of safety. */
function endCheckOf(s: GameStateV2, terms: ControlTerms[]): EndCheck {
  const theta = lossThreshold(s);
  const rows = terms.map((t): EndRow => ({ versionId: t.versionId, mis: t.mis, F: t.F, stop: t.oEff, contain: t.takeover.parts?.contain ?? 0, exposure: t.exposure }));
  const copies = footholdsOf(s).filter((f) => f.kind === 'exfiltratedCopy' && isActive(f)).map((f) => {
    const F = CONTROL.copyBase * Math.log2(Math.max(1, f.size));
    const mis = copyMis(s, f);
    return { id: f.id, versionId: f.versionId, mis, F, exposure: mis * (1 + F) };
  });
  const sar = s.player.milestoneDays[4] !== undefined; // RD-L05: the SAR milestone predicate
  const rogue = sar ? footholdsOf(s).find((f) => f.kind === 'exfiltratedCopy' && isActive(f) && f.size >= CONTROL.copyActs && (copies.find((c) => c.id === f.id)?.exposure ?? 0) > theta) : undefined;
  const bonus = Math.min(GATE_CONTAIN_MAX, GATE_CONTAIN * gatekeeperRelative(s, false));
  return { theta, rows, contain: rows.length ? clamp01(rows[0].contain + bonus) : 0, copies, rogue: rogue ? { versionId: rogue.versionId, day: rogue.day } : undefined };
}

/** Store today's end check from the candidates' takeover rows (the daily step's last part; a check on a built state calls it
 *  alone). Returns the candidates' control terms. */
export function storeEndCheck(s: GameStateV2): ControlTerms[] {
  const terms = candidates(s).map((v) => controlTerms(s, v));
  s.player.safety.endCheck = endCheckOf(s, terms);
  return terms;
}

/** Footholds grow once control is low: an escaped copy acquires compute; a hidden compute reservation launches more jobs
 *  by its lineage's exposure (`prev` = yesterday's stored rows). */
function growFootholds(s: GameStateV2, prev: EndRow[]): void {
  const fs = footholdsOf(s);
  if (!fs.length) return;
  let fleets: { v: ModelVersion; usage: number }[] | undefined;
  for (const f of fs) {
    if (!isActive(f)) continue;
    if (f.kind === 'exfiltratedCopy') {
      if (f.size < CONTROL.copyMax) f.size = Math.min(CONTROL.copyMax, f.size * Math.pow(2, copyGrowthRate(s, f)));
    } else if (f.kind === 'hiddenCompute' && f.status !== 'detected') {
      fleets ??= internalFleets(s);
      let e = 0;
      for (const fl of fleets) if (fl.usage > 0 && fl.v.status !== 'retired' && lineageOf(s, fl.v) === f.lineage) e = Math.max(e, prev.find((r) => r.versionId === fl.v.id)?.exposure ?? 0);
      if (e <= 0) continue;
      const pool = Math.max(0, s.player.computeOnline * ((s.player.split.routine + s.player.split.frontier)));
      f.size = Math.min(Math.max(f.size, pool), f.size * (1 + CONTROL.hidCompGrowth * e * s.hidden.difficultyMult));
    }
  }
}

/** Daily (incidents system, after the footholds' symptoms): the hunt's end resolves the escaped copy's foothold, footholds
 *  grow once control is low (escaped copies acquire compute, hidden compute reservations launch more jobs; hidden compute
 *  reads yesterday's stored exposure), then today's control and the end check are stored. */
export function controlStep(s: GameStateV2, ctx: SystemCtx): void {
  void ctx;
  const sec = s.player.security;
  if (sec.huntEnd) {
    escapeResolved(s, s.time.day, sec.huntEnd);
    delete sec.huntEnd;
  }
  const c = (s.player.safety.effectiveControl ??= { level: 1, exposure: 0, lowest: 1, believed: 1 });
  const prev = s.player.safety.endCheck.rows;
  growFootholds(s, prev);
  const terms = storeEndCheck(s);
  let worst: ControlTerms | undefined;
  for (const t of terms) if (!worst || t.exposure > worst.exposure) worst = t;
  if (!worst) return;
  c.level = round4(worst.control);
  c.exposure = round4(worst.exposure);
  c.lowest = Math.min(c.lowest ?? 1, c.level);
  // E15: the shown model and its control are the lowest BELIEVED control over the same candidates (never the model
  // where true control is lowest).
  const b = believedLowest(s);
  c.versionId = b?.versionId;
  c.believed = b ? round4(b.control) : 1;
}

/** The candidate with the lowest believed control (the player's view: beliefs, measured levels, known footholds). */
export function believedLowest(s: GameStateV2): { versionId: string; control: number } | undefined {
  let out: { versionId: string; control: number } | undefined;
  for (const v of candidates(s)) {
    const control = exposureTerms(s, v, BELIEF).control;
    if (!out || control < out.control) out = { versionId: v.id, control };
  }
  return out;
}
