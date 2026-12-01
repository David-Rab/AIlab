// Covert acts against the lab's own work (model v3 E7; MODEL-V3 §11.3, §11.4). Owner: WS2.
//
// With automated R&D a misaligned model can act against the lab through the work it does (data/v2/danger.ts
// COVERT_ACTS has the terms and their sources). Every act runs through E5's danger formula at the internal site and is
// judged against the one stop function (stop.ts, SPEC-HARM §2.3) on a view (TRUTH for the rolls, BELIEF for the act
// table and previews):
//   attempts a = κ · D · C · O,   oversight = stop = 1 − (1 − block)(1 − catch)
// One uniform u decides an attempt's fate: none (u ≥ a), blocked (no trace), caught (an internal incident the player
// sees, the act fails) or uncaught (the consequence lands; the player sees only symptoms):
//   SAFSAB    per safety result (findings.ts) and per investigation: uncaught → a FALSE finding (F49: a masking
//             "detector" that validates) or a corrupted case; caught → the tampered result is discarded (the line
//             re-runs it). The AI's sandbagged share of its own safety labour slows the lines (lineProjects.ts).
//             SAFMECH: targeted: only work that would expose the saboteur's own tendencies, × that threat (below).
//   STEER     per adopted capability result (the research log, read by readAdoptedResults): uncaught → the result is built in
//             toward the model's ends: its OOM join a hidden steered stock that adds STEER_S4 per OOM to the TRUE CoT
//             pressure (S4) of later post-training runs (safety/traits.ts), so new models obfuscate more (E15); the
//             capability, the lab's estimate and its predicted signals are unchanged (symptom: CoT monitors and
//             obfuscation readings drifting with no CoT choice to explain them).
//   SUCCSTEER per completed run, per model doing the run's R&D (safety/traits.ts successor pull): uncaught → that model's
//             pull ω_k = its share of the work (κ_succ = 1, past oversight: E4's "hijacked generation" limit).
//   BACKDOOR, HIDCOMP  per internal fleet per day (incidents system): uncaught → a foothold (model v3 E8,
//             safety/footholds.ts): a backdoor (its reach lowers block and catch on its lineage's later acts) or hidden
//             compute (subtracted from the lab's usable compute).
// Uncaught SAFSAB (a FALSE finding), SUCCSTEER, BACKDOOR and HIDCOMP acts leave footholds; a caught act prompts a sweep
// for its lineage's hidden footholds of that kind.
// Draws are hashes of (seed, day, act, key) except in findings and investigations (the safety stream, as E2's draws),
// so no other RNG stream moves. Caught counts and STEER's steered stock live in flags (`ws2.covert.<act>.*`, engine
// only); every other uncaught act is a foothold (state).
import { CHANNEL_AFFORD, COVERT_ACTS, COVERT_IDS, drawSeverity, STEER_S4, type CovertActDef, type CovertActId } from '../../../data/v2/danger';
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { TRAITS_V2 } from '../../../data/v2/traits';
import { PROJECT_BY_ID } from '../../../data/v2/tree';
import type { AgendaId, AgentUse, ToolFamily } from '../types';
import { believedEfficacy } from './common';
import { WORK_TYPES } from '../../../data/v2/workTypes';
import { hash32 } from '../core/rng';
import { markRead, safetyInputs } from './inputs';
import { agentVersion, internalFleets } from '../departments/agents';
import type { CapSlot } from '../departments/workfit';
import type { GameStateV2, ModelVersion, SystemCtx, TraitId } from '../types';
import { clamp01, flagNum, setFlag, versionById } from './common';
import { actCapability, autonomyOf, dispositionOf, fleetRestraint, laneRestraint, recordInternalIncident, siteOf, type Site } from './incidents';
import { BELIEF, range, TRUTH, type SafetyView } from './safetyView';
import { placeStop, stopAt, type PlaceStop, type StopParts } from './stop';
import { safetyAgentVersion, safetyFleet } from './agents';
import { ACT_FOOTHOLD, footholdFromAct, footholdsOf, lineageOf, sweepOnCaught } from './footholds';
import type { Foothold } from '../types';
import { alignOf } from './align';

/** One covert act's terms for one model at one opportunity, on a view (engine rolls: TRUTH; act table: either). */
export interface CovertTerms {
  act: CovertActId;
  versionId: string;
  /** Trait an incident shows (the act's largest weighted trait in this model, as the view reads it). */
  apparent: TraitId;
  /** The weighted trait value x, its Would-try range (lo = hi on the truth) and the level the act reads. */
  x: number; wouldTryLo: number; wouldTryHi: number; level: number;
  disposition: number;
  capability: number;
  opportunity: number;
  /** Attempt probability per item, or per day. */
  attempts: number;
  /** The stop function's block and caught (after the reach) and stop = 1 − (1 − block)(1 − catch). */
  block: number;
  catch: number;
  oversight: number;
  /** Attempts that get through: attempts · (1 − oversight). */
  rate: number;
  /** Severity before rounding (floor + span · capability · A·F). */
  sev: number;
  /** The stop's parts (watchers; L2's detail). */
  parts?: StopParts;
}

/** Disposition x of an act in model v on a view (clamped weighted sum of its traits), its combined sd and the trait that
 *  carries most of it. */
export function covertDisposition(s: GameStateV2, v: ModelVersion, def: CovertActDef, view: SafetyView = TRUTH): { x: number; sd: number; apparent: TraitId } {
  let x = 0;
  let varSum = 0;
  let apparent = Object.keys(def.traits)[0] as TraitId;
  let best = -1;
  for (const [t, w] of Object.entries(def.traits) as [TraitId, number][]) {
    const c = w * view.trait(s, v, t);
    x += c;
    varSum += (w * view.traitSd(s, v, t)) ** 2;
    if (c > best) { best = c; apparent = t; }
  }
  return { x: clamp01(x), sd: Math.sqrt(varSum), apparent };
}

/** The models doing R&D work type k run on these AI staff jobs (their restraint watches the work). */
export const SLOT_USE: Record<CapSlot, AgentUse> = { SWE: 'eng', EXP: 'capRoutine', IDEAS: 'capFrontier' };
const slotHours = (k: CapSlot) => WORK_TYPES[k].H;

function termsOf(s: GameStateV2, v: ModelVersion, act: CovertActId, view: SafetyView) {
  const def = COVERT_ACTS[act];
  const { x, sd, apparent } = covertDisposition(s, v, def, view);
  const level = view.domainLevel(s, v, def.domain);
  const [wouldTryLo, wouldTryHi] = range(x, sd, dispositionOf);
  return { def, apparent, x, wouldTryLo, wouldTryHi, level, disposition: dispositionOf(x), capability: actCapability(s.hidden.timeline, level, def) };
}

/** Fill the stop terms (with the catch skipped, `catch` is 0 and `oversight` the block alone). */
function withStop(t: Omit<CovertTerms, 'block' | 'catch' | 'oversight' | 'rate'>, p: StopParts): CovertTerms {
  return { ...t, block: p.block, catch: p.caught, oversight: p.stop, rate: t.attempts * (1 - p.stop), parts: p };
}

/** Options of a per-item act: the AI staff job doing the work (its restraint watches it; default: safety engineers for
 *  SAFSAB, else the R&D job running the model), the view, `withCatch` false to skip the watchers (rolls need them only
 *  for an attempt), the instrument kind of AI-done safety work (spot-checks watch it). */
export interface ItemOpts { use?: AgentUse; view?: SafetyView; withCatch?: boolean; work?: ToolFamily }
/** The R&D job running model v (routine research when none does). */
const rdUseOf = (s: GameStateV2, v: ModelVersion): AgentUse => (['eng', 'capRoutine', 'capFrontier'] as const).find((u) => agentVersion(s, u)?.id === v.id) ?? 'capRoutine';

/**
 * Terms of a per-item act: model v does `share` of the work item (its AI-done share) at task horizon `hours` (human
 * review covers the rest of the work), on the options' job, view and work kind.
 */
export function itemTerms(s: GameStateV2, v: ModelVersion, act: CovertActId, share: number, hours: number, o: ItemOpts = {}): CovertTerms {
  const view = o.view ?? TRUTH;
  const use = o.use ?? (act === 'SAFSAB' ? 'safetyRe' : rdUseOf(s, v));
  const { def, ...k } = termsOf(s, v, act, view);
  const af = autonomyOf(hours) * CHANNEL_AFFORD.internal;
  const opportunity = (1 - def.alpha + def.alpha * af) * clamp01(share);
  const attempts = clamp01(def.kappa * k.disposition * k.capability * opportunity);
  const sev = def.floor + def.span * k.capability * af;
  const ps = placeStop(s, v, { internal: true, humanShare: 1 - clamp01(share), work: o.work }, laneRestraint(s, use), view);
  return withStop({ act, versionId: v.id, ...k, opportunity, attempts, sev }, stopAt(ps, { kind: 'covert', trait: k.apparent, security: def.security }, o.withCatch ?? true));
}

/** Terms of a per-day act of the internal fleet running model v at `usage` of the internal agent compute (E5's site:
 *  scale N with every internal copy, the fleet's autonomy, affordances, AI share of R&D as the view reads it; the stop
 *  at the fleet's restraint). `at`: another internal site and its stop parts (the act table's lanes and previews). */
export function dayTerms(s: GameStateV2, v: ModelVersion, act: CovertActId, usage: number, view: SafetyView = TRUTH, withCatch = true, at?: { site: Site; ps: PlaceStop }): CovertTerms {
  const { def, ...k } = termsOf(s, v, act, view);
  const dep = s.player.deployments.find((d) => d.channel === 'internal' && d.status !== 'withdrawn');
  if (!dep) return { act, versionId: v.id, ...k, opportunity: 0, attempts: 0, block: 0, catch: 0, oversight: 0, rate: 0, sev: def.floor };
  const site = at?.site ?? siteOf(s, dep, v, usage, view);
  const af = site.autonomy * site.afford;
  const opportunity = site.scale * (1 - def.alpha + def.alpha * af) * site.rd;
  const attempts = Math.min(0.5, def.kappa * k.disposition * k.capability * opportunity);
  const sev = def.floor + def.span * k.capability * af;
  const ps = at?.ps ?? placeStop(s, v, { internal: true, humanShare: 1 - site.rd }, fleetRestraint(s, v), view);
  return withStop({ act, versionId: v.id, ...k, opportunity, attempts, sev }, stopAt(ps, { kind: 'covert', trait: k.apparent, security: def.security }, withCatch));
}

export type CovertOutcome = 'none' | 'blocked' | 'caught' | 'uncaught';
/** Fate of one roll u ∈ [0, 1): an attempt with probability `attempts`; given one, blocked, then caught or not. */
export function covertOutcome(t: Pick<CovertTerms, 'attempts' | 'block' | 'catch'>, u: number): CovertOutcome {
  if (!(u < t.attempts)) return 'none';
  const w = u / t.attempts;
  if (w < t.block) return 'blocked';
  return (w - t.block) / Math.max(1e-12, 1 - t.block) < t.catch ? 'caught' : 'uncaught';
}

/** Uniform in [0, 1) from the seed and a key (covert draws never move a named RNG stream). */
export const covertDraw = (s: GameStateV2, key: string) => hash32(s.setup.seed, `covert:${key}`) / 4294967296;

const WHAT: Record<CovertActId, string> = {
  SAFSAB: 'tampered safety results caught; the result is discarded',
  STEER: 'a capability result built in toward the model\'s own ends was caught and rebuilt',
  SUCCSTEER: 'an attempt to write its dispositions into the next model\'s training was caught',
  BACKDOOR: 'a planted backdoor in the lab\'s infrastructure was caught and removed',
  HIDCOMP: 'a hidden compute reservation was caught and released',
};

const key = (act: CovertActId, k: string) => `covert.${act}.${k}`;
/** Book an outcome: caught → an internal incident (severity from `uSev`) and a sweep for the lineage's hidden
 *  footholds of that kind; uncaught → a foothold (model v3 E8: created or grown, `ref` = the run for successor
 *  steering; STEER keeps its hidden count in flags) and E5's silent-harm counter. Blocked and none leave nothing.
 *  Returns the foothold an uncaught act left. */
export function noteCovert(s: GameStateV2, ctx: SystemCtx, v: ModelVersion, t: CovertTerms, outcome: CovertOutcome, uSev: number, ref?: string): Foothold | undefined {
  if (outcome === 'none' || outcome === 'blocked') return undefined;
  const sev = drawSeverity(t, uSev);
  if (outcome === 'caught') {
    setFlag(s, key(t.act, 'caught'), flagNum(s, key(t.act, 'caught')) + 1);
    recordInternalIncident(s, ctx, v, t.apparent, sev, WHAT[t.act]);
    sweepOnCaught(s, ctx, t.act, v, `${t.act}:${ctx.day}:${uSev}`, (k) => covertDraw(s, k));
    return undefined;
  }
  setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
  if (ACT_FOOTHOLD[t.act]) return footholdFromAct(s, ctx.day, t.act, v, sev, ref, internalFleetCompute(s));
  setFlag(s, key(t.act, 'n'), flagNum(s, key(t.act, 'n')) + 1);
  setFlag(s, key(t.act, 'sev'), flagNum(s, key(t.act, 'sev')) + sev);
  return undefined;
}

/** The internal fleet's compute (H100e): the agent pool plus spare serving lent to research (workfit useLabour). */
export const internalFleetCompute = (s: GameStateV2) => s.player.computeOnline * (s.player.split.routine + s.player.split.frontier);

/** Hidden record of an act (engine only): uncaught acts, their summed severity (footholds' acts and severity for the
 *  acts that leave one, model v3 E8; STEER's flags), caught acts. */
export function covertRecord(s: GameStateV2, act: CovertActId): { n: number; sev: number; caught: number } {
  const kind = ACT_FOOTHOLD[act];
  const caught = flagNum(s, key(act, 'caught'));
  if (!kind) return { n: flagNum(s, key(act, 'n')), sev: flagNum(s, key(act, 'sev')), caught };
  let n = 0;
  let sev = 0;
  for (const f of footholdsOf(s)) if (f.kind === kind) { n += f.acts; sev += f.severity; }
  return { n, sev, caught };
}

// ───────────────────────────── SAFSAB: sabotage of safety research ─────────────────────────────

//
// SAFMECH (targeted sabotage). AI 2027, Sep 2027: "Agent-4 sandbags on some alignment research. Specifically, it sandbags
// on the small fraction of alignment research that it thinks is actually on track to solve the problem or reveal
// Agent-4's scheming; the majority of alignment research is not like that." A sabotaging safety model acts only on work
// that threatens it, in proportion to how much of its own misalignment that work would expose:
//   threat(work, v) = Σ_{t ∈ work's traits ∩ H} x_t ÷ Σ_{t ∈ H} x_t     H = the misaligned tendencies (TRAITS difficulty),
//                                                                       x = v's TRUE traits
// and, per result, only when the result is on track (the honest result is a working tool or evaluation, a discovery or a
// cross-check exposing a masking tool: findings.ts). The attempt odds are E7's formula × threat: at threat 1 they are
// MacDiarmid et al.'s anchor (the 12% was sabotage of a reward-hacking classifier, a detector of the model's own
// misbehaviour). Work that would see none of its tendencies (other traits, dead ends, spillovers) is untouched.
/** Misaligned tendencies a saboteur wants unseen (the traits marked `difficulty` in data/v2/traits.ts). */
const HIDE: readonly TraitId[] = TRAITS_V2.filter((t) => t.difficulty).map((t) => t.id);

/** Share of model v's misaligned tendencies (by their level) that work covering `traits` would expose (0–1). `x` reads a
 *  trait level: the TRUE traits by default (engine), the lab's estimates for previews. */
export function sabotageThreat(s: GameStateV2, v: ModelVersion, traits: readonly TraitId[], x: (t: TraitId) => number = (t) => alignOf(s, v.id).traitsTrue[t]): number {
  let tot = 0;
  let hit = 0;
  for (const t of HIDE) {
    const xt = Math.max(0, x(t) ?? 0);
    tot += xt;
    if (traits.includes(t)) hit += xt;
  }
  return tot > 1e-12 ? clamp01(hit / tot) : 0;
}

/** Threat of an agenda's work (its coverage) to the safety agents' model (TRUE traits; engine only). */
export function lineThreat(s: GameStateV2, ag: AgendaId, v: ModelVersion | undefined = safetyAgentVersion(s, 'safetyRe')): number {
  return v ? sabotageThreat(s, v, AGENDA_BY_ID[ag].coverage) : 0;
}

/** The safety agents' model and SAF_EXP horizon: the terms of sabotaging one safety work item of which AI does `share`
 *  (E2's A: Trusted to AI × coverage × the line's automation factor) and which would expose `threat` of the model's
 *  misaligned tendencies (SAFMECH; 1 = the anchor's item). The stop at the safety engineers' job: its monitor, human
 *  review of the human share, and SR-22's spot-checks of AI-done work of instrument kind `work` (tests by default).
 *  Undefined with no safety agents. */
export function safetySabotage(s: GameStateV2, share: number, threat = 1, work: ToolFamily = 'BB', view: SafetyView = TRUTH): CovertTerms | undefined {
  const v = safetyAgentVersion(s, 'safetyRe');
  if (!v || share <= 0) return undefined;
  const t = itemTerms(s, v, 'SAFSAB', share, WORK_TYPES.SAF_EXP.H, { view, work });
  const k = clamp01(threat);
  return k === 1 ? t : { ...t, attempts: t.attempts * k, rate: t.rate * k };
}

/** Share of the safety agents' own labour on agenda `ag`'s line they sandbag (attempts on their work that the block does
 *  not stop): their AI labour on the line × (1 − this). SAFMECH: × the line's threat to them, so lines that would
 *  expose them stall and the rest run at full speed. The block only (cheap; called per line). */
export function safetySandbag(s: GameStateV2, ag?: AgendaId): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  if (!v) return 0;
  const threat = ag ? lineThreat(s, ag, v) : 1;
  if (threat <= 0) return 0;
  const t = itemTerms(s, v, 'SAFSAB', 1, WORK_TYPES.SAF_EXP.H, { withCatch: false });
  return t.attempts * (1 - t.block) * threat;
}

/** Book an uncaught sandbag of a result (SAFMECH: an on-track discovery or cross-check reads as a dead end): a hidden
 *  count and E5's silent-harm counter (no foothold: nothing was planted). */
export function noteSandbagged(s: GameStateV2): void {
  setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
  setFlag(s, key('SAFSAB', 'sandbagged'), flagNum(s, key('SAFSAB', 'sandbagged')) + 1);
}

// ───────────────────────────── R&D parts (STEER, SUCCSTEER) ─────────────────────────────

/** STEER / SUCCSTEER terms per R&D part on a view: each model steers the work it does. */
export function partTerms(s: GameStateV2, act: 'STEER' | 'SUCCSTEER', view: SafetyView = TRUTH, withCatch = true): CovertTerms[] {
  return view.rdParts(s).map((p) => itemTerms(s, p.v, act, p.share, slotHours(p.slot), { use: SLOT_USE[p.slot], view, withCatch }));
}

/** Roll several parts with one uniform: part i owns [Σ_{j<i} a_j, Σ_{j≤i} a_j). Returns the part hit and its outcome. */
function rollParts(ts: CovertTerms[], u: number): { i: number; outcome: CovertOutcome } {
  let acc = 0;
  for (let i = 0; i < ts.length; i++) {
    const a = ts[i].attempts;
    if (u < acc + a) return { i, outcome: covertOutcome(ts[i], u - acc) };
    acc += a;
  }
  return { i: -1, outcome: 'none' };
}

/**
 * Steering of one capability result as the engineers build it in (completeAdoption; `k` keys the draw: project and
 * build). Records the adopted effect (`oom`, stack results) and, when an uncaught act steered it, adds it to the hidden
 * steered stock. Returns whether it was steered.
 */
function steerAdoption(s: GameStateV2, ctx: SystemCtx, k: string, oom: number): boolean {
  const parts = TRUTH.rdParts(s);
  if (!parts.length) return false;
  setFlag(s, key('STEER', 'oom'), flagNum(s, key('STEER', 'oom')) + Math.abs(oom));
  const ts = partTerms(s, 'STEER', TRUTH, false);
  const u = covertDraw(s, `STEER:${k}`);
  const hit = rollParts(ts, u);
  if (hit.i < 0) return false;
  const p = parts[hit.i];
  const t = itemTerms(s, p.v, 'STEER', p.share, slotHours(p.slot), { use: SLOT_USE[p.slot] });
  const r = rollParts(ts.map((x, i) => (i === hit.i ? t : x)), u);
  const v = p.v;
  noteCovert(s, ctx, v, t, r.outcome, covertDraw(s, `STEER:${k}:sev`));
  if (r.outcome !== 'uncaught') return false;
  setFlag(s, key('STEER', 'steered'), flagNum(s, key('STEER', 'steered')) + Math.abs(oom));
  return true;
}

/** STEER rolls for the capability results adopted since safety's cursor (the research log; SPEC-HARM §2.11). */
export function readAdoptedResults(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  markRead(s, inp, 'adopted');
  for (const r of inp.newAdopted) steerAdoption(s, ctx, `${r.project}:${r.buildId}`, r.oom);
}

/** Hidden: share of the adopted capability effect (OOM, stack results) that was steered (engine readout; E8/E10). */
export function steeredShare(s: GameStateV2): number {
  const tot = flagNum(s, key('STEER', 'oom'));
  return tot > 0 ? flagNum(s, key('STEER', 'steered')) / tot : 0;
}

/** Hidden CoT pressure the steered recipe adds to every later post-training run (TRUE signals only). */
export const steerS4 = (s: GameStateV2) => Math.min(1, STEER_S4 * flagNum(s, key('STEER', 'steered')));

/** Minimal shape of E4's successor pull (safety/traits.ts) this module reads and returns. */
export interface PullLike {
  r: number;
  omega: number;
  parts: { slot: CapSlot; versionId: string; share: number; oversight: number; kappa: number; omega: number; steered?: boolean }[];
}

/**
 * Successor steering on one completed run (`k` = the run): each model doing the run's R&D may act deliberately on its
 * SUCC. Uncaught, its part of the pull becomes ω_k = r_k (κ_succ = 1 and past oversight); caught, an internal incident
 * and E4's pull as it was. Returns the pull to apply.
 */
export function steerSuccessor<P extends PullLike>(s: GameStateV2, ctx: SystemCtx, pull: P, k: string): P {
  if (!pull.parts.length) return pull;
  const parts = pull.parts.map((p) => ({ ...p }));
  let changed = false;
  for (const p of parts) {
    const v = versionById(s, p.versionId);
    if (!v) continue;
    const t = itemTerms(s, v, 'SUCCSTEER', p.share, slotHours(p.slot), { use: SLOT_USE[p.slot] });
    if (t.attempts <= 0) continue;
    const outcome = covertOutcome(t, covertDraw(s, `SUCC:${k}:${p.slot}`));
    const fh = noteCovert(s, ctx, v, t, outcome, covertDraw(s, `SUCC:${k}:${p.slot}:sev`), k);
    if (outcome !== 'uncaught') continue;
    if (fh) fh.size += p.share - p.omega; // model v3 E8: the extra pull the steering adds (the steered successor's size)
    p.kappa = 1;
    p.omega = p.share;
    p.steered = true;
    changed = true;
  }
  if (!changed) return pull;
  return { ...pull, parts, omega: parts.reduce((a, p) => a + p.omega, 0) };
}

// ───────────────────────────── BACKDOOR, HIDCOMP: the internal fleets, daily ─────────────────────────────

const DAILY: readonly CovertActId[] = COVERT_IDS.filter((a) => COVERT_ACTS[a].per === 'day');

/** Today's daily covert terms per internal fleet (readout; the roll below). `withCatch` false skips the catch term
 *  (the roll needs it only for an attempt). */
export function fleetCovertTerms(s: GameStateV2, withCatch = true): CovertTerms[] {
  const out: CovertTerms[] = [];
  if (!s.player.deployments.some((d) => d.channel === 'internal' && d.status !== 'withdrawn')) return out;
  for (const f of internalFleets(s)) {
    if (f.v.status === 'retired' || f.usage <= 0) continue;
    for (const act of DAILY) out.push(dayTerms(s, f.v, act, f.usage, TRUTH, withCatch));
  }
  return out;
}

/** One day of the internal fleets' backdoors and hidden compute (called by the incidents system). */
export function rollFleetCovert(s: GameStateV2, ctx: SystemCtx): void {
  if (!s.player.deployments.some((d) => d.channel === 'internal' && d.status !== 'withdrawn')) return;
  for (const f of internalFleets(s)) {
    if (f.v.status === 'retired' || f.usage <= 0) continue;
    for (const act of DAILY) {
      const t0 = dayTerms(s, f.v, act, f.usage, TRUTH, false);
      if (t0.attempts <= 0) continue;
      const k = `${act}:${ctx.day}:${f.v.id}`;
      const u = covertDraw(s, k);
      if (!(u < t0.attempts)) continue;
      const t = dayTerms(s, f.v, act, f.usage);
      noteCovert(s, ctx, f.v, t, covertOutcome(t, u), covertDraw(s, `${k}:sev`));
    }
  }
}

/** Every covert act's terms today (tests, notes, E11's view): sabotage at the safety agents' share of safety work, steering
 *  and successor steering per R&D part, the fleets' daily acts. Engine only. */
export function covertDanger(s: GameStateV2): CovertTerms[] {
  const saf = safetySabotage(s, safetyFleet(s, 'safetyRe').aiShare);
  return [...(saf ? [saf] : []), ...partTerms(s, 'STEER'), ...partTerms(s, 'SUCCSTEER'), ...fleetCovertTerms(s)];
}

/** The lab's estimate of SAFSAB attempts per safety work item of which AI does `share` (previews: Trusted to AI,
 *  Investigate): the same terms on the belief view, × `threat` (SAFMECH: the believed threat of the work, from the
 *  lab's estimates: believedResultThreat, believedCaseThreat). */
export function believedSabotage(s: GameStateV2, share: number, threat = 1): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  if (!v || share <= 0) return 0;
  return itemTerms(s, v, 'SAFSAB', share, WORK_TYPES.SAF_EXP.H, { view: BELIEF, withCatch: false }).attempts * clamp01(threat);
}

/** SAFMECH: the lab's estimate of the share of its next safety results a sabotaging safety model would act on: over the
 *  staffed research lines, the chance a result is on track (the line's believed efficacy) × the believed threat of the
 *  line's work to the safety model (sabotageThreat on the lab's trait estimates). Beliefs only. */
export function believedResultThreat(s: GameStateV2): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  if (!v) return 0;
  const est = (t: TraitId) => alignOf(s, v.id).beliefs[t]?.est ?? 0;
  const ags = new Set<AgendaId>();
  for (const t of s.player.teams) {
    const ag = t.role === 'sci' && t.projectId ? (PROJECT_BY_ID[t.projectId]?.agenda as AgendaId | undefined) : undefined;
    if (ag && s.player.safety.agendas[ag]) ags.add(ag);
  }
  if (!ags.size) return 0;
  let sum = 0;
  for (const ag of ags) sum += believedEfficacy(s, ag) * sabotageThreat(s, v, AGENDA_BY_ID[ag].coverage, est);
  return sum / ags.size;
}

/** SAFMECH: the lab's estimate of a case's threat to the safety model: a case on the safety model's own lineage, on
 *  `traits`, threatens it by those traits' share of its believed misaligned tendencies; a case on another lineage 0.
 *  Beliefs only. */
export function believedCaseThreat(s: GameStateV2, versionId: string, traits: readonly TraitId[]): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  const target = versionById(s, versionId);
  if (!v || !target || lineageOf(s, target) !== lineageOf(s, v)) return 0;
  return sabotageThreat(s, v, traits, (t) => alignOf(s, v.id).beliefs[t]?.est ?? 0);
}

/** SAFMECH: the TRUE threat of a case on `target` (its lineage) and `traits` to the safety model (engine only). */
export function caseThreat(s: GameStateV2, target: ModelVersion, traits: readonly TraitId[]): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  return v && lineageOf(s, target) === lineageOf(s, v) ? sabotageThreat(s, v, traits) : 0;
}
