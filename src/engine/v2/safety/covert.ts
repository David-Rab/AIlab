// Covert acts against the lab's own work (model v3 E7; MODEL-V3 §11.3, §11.4). Owner: WS2.
//
// With automated R&D a misaligned model can act against the lab through the work it does (data/v2/danger.ts
// ACTS has the terms and their sources). Every act's terms come from the one act function (acts.ts actRow) at the internal site and are
// judged against the one stop function (stop.ts, SPEC-HARM §2.3) on a view (TRUTH for the rolls, BELIEF for the act
// table and previews):
//   attempts a = κ · D · C · O,   oversight = stop = 1 − (1 − block)(1 − catch)
// One uniform u decides an attempt's fate: none (u ≥ a), blocked (no trace), caught (an internal incident the player
// sees, the act fails) or uncaught (the consequence lands; the player sees only symptoms):
//   SAFSAB    in safety research (R6, SPEC-RESEARCH §2.7): this file writes the two safety jobs' odds as state each day
//             (writeSabotageOdds) and research applies them in its own tests (models/research.ts): the engineers' AI
//             rigs AI-run test readings (uncaught → a weak result adopted with its estimate too high, a corrupted-tool
//             foothold on the item), the scientists' AI proposes duds (uncaught → the project reads "nothing found");
//             caught → an internal incident (readTamperLog) and the honest result stands. Per deep look (lookTamper):
//             uncaught → its readings on the saboteur's traits read low and it locates nothing. SAFMECH: targeted: only work that would expose the saboteur's own tendencies, × that
//             threat (below).
//   STEER     per adopted capability result (the research log, read by readAdoptedResults): uncaught → the result is built in
//             toward the model's ends: its OOM join a hidden steered stock that adds STEER_S4 per OOM to the TRUE CoT
//             pressure (S4) of later post-training runs (safety/traits.ts), so new models obfuscate more (E15); the
//             capability, the lab's estimate and its predicted signals are unchanged (symptom: CoT monitors and
//             obfuscation readings drifting with no CoT choice to explain them).
//   SUCCSTEER per completed run, per model doing the run's R&D (safety/traits.ts successor pull): uncaught → that model's
//             pull ω_k = its share of the work (κ_succ = 1, past oversight: E4's "hijacked generation" limit).
//   BACKDOOR, HIDCOMP  per internal fleet per day (safety's step 5): uncaught → a foothold (model v3 E8,
//             safety/footholds.ts): a backdoor (its reach lowers block and catch on its lineage's later acts) or hidden
//             compute (subtracted from the lab's usable compute).
// Uncaught SAFSAB (an adopted rigged result), SUCCSTEER, BACKDOOR and HIDCOMP acts leave footholds; a caught act prompts a
// sweep for its lineage's hidden footholds of that kind.
// Draws are hashes of (seed, day, act, key), so no RNG stream moves. Caught counts and STEER's steered stock live in flags (`ws2.covert.<act>.*`, engine
// only); every other uncaught act is a foothold (state).
import { ACTS, COVERT_IDS, STEER_S4, type CovertActId } from '../../../data/v2/danger';
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { TRAITS_V2 } from '../../../data/v2/traits';
import { PROJECT_BY_ID } from '../../../data/v2/tree';
import type { AgendaId, AgentUse, InstrumentKind, SabotageOdds, ToolFamily, TraitOdds } from '../types';
import { believedEfficacy } from './common';
import { WORK_TYPES } from '../../../data/v2/workTypes';
import { markRead, safetyInputs } from './inputs';
import { agentVersion, internalFleets } from '../departments/agents';
import type { CapSlot } from '../departments/workfit';
import type { GameStateV2, ModelVersion, SystemCtx, TraitId } from '../types';
import { clamp01, flagNum, setFlag, versionById } from './common';
import { actRow, type ActTerms } from './acts';
import { fleetRestraint, laneRestraint, siteOf, type Site } from './acts';
import { BELIEF, TRUTH, type SafetyView } from './safetyView';
import { placeStop, type PlaceStop } from './stop';
import { safetyAgentVersion, safetyFleet } from './agents';
import { ACT_FOOTHOLD, footholdsOf, lineageOf } from './footholds';
import { covertDraw, covertFlag, landOutcome, type ActOutcome } from './outcomes';
import type { Foothold } from '../types';
import { alignOf } from './align';
import { FAMILY_OF_KIND } from './instruments';

/** One covert act's terms (acts.ts actRow): the act is one of the covert ones. */
export type CovertTerms = ActTerms & { act: CovertActId };

/** The models doing R&D work type k run on these AI staff jobs (their restraint watches the work). */
export const SLOT_USE: Record<CapSlot, AgentUse> = { SWE: 'eng', EXP: 'capRoutine', IDEAS: 'capFrontier' };
const slotHours = (k: CapSlot) => WORK_TYPES[k].H;

/** Options of a per-item act: the AI staff job doing the work (its restraint watches it; default: safety engineers for
 *  SAFSAB, else the R&D job running the model), the view, `withCatch` false to skip the watchers (rolls need them only
 *  for an attempt), the instrument kind of AI-done safety work (spot-checks watch it). */
export interface ItemOpts { use?: AgentUse; view?: SafetyView; withCatch?: boolean; work?: ToolFamily }
/** The R&D job running model v (routine research when none does). */
const rdUseOf = (s: GameStateV2, v: ModelVersion): AgentUse => (['eng', 'capRoutine', 'capFrontier'] as const).find((u) => agentVersion(s, u)?.id === v.id) ?? 'capRoutine';

/** Terms of a per-item act: model v does `share` of the work item (its AI-done share) at task horizon `hours` (human
 *  review covers the rest of the work), on the options' job, view and work kind. The place is the AI staff job doing the
 *  work: its restraint watches it. */
export function itemTerms(s: GameStateV2, v: ModelVersion, act: CovertActId, share: number, hours: number, o: ItemOpts = {}): CovertTerms {
  const view = o.view ?? TRUTH;
  const use = o.use ?? (act === 'SAFSAB' ? 'safetyRe' : rdUseOf(s, v));
  const ps = placeStop(s, v, { internal: true, humanShare: 1 - clamp01(share), work: o.work }, laneRestraint(s, use), view);
  return actRow(s, act, { v, ps, item: { share, hours } }, view, o.withCatch ?? true);
}

/** Terms of a per-day act of the internal fleet running model v at `usage` of the internal agent compute (E5's site:
 *  scale N with every internal copy, the fleet's autonomy, affordances, AI share of R&D as the view reads it; the stop
 *  at the fleet's restraint). `at`: another internal site and its stop parts (the act table's lanes and previews). */
export function dayTerms(s: GameStateV2, v: ModelVersion, act: CovertActId, usage: number, view: SafetyView = TRUTH, withCatch = true, at?: { site: Site; ps: PlaceStop }): CovertTerms {
  const dep = s.player.deployments.find((d) => d.channel === 'internal' && d.status !== 'withdrawn');
  const site = at?.site ?? (dep ? siteOf(s, dep, v, usage, view) : undefined);
  const ps = at?.ps ?? placeStop(s, v, { internal: true, humanShare: 1 - (site?.rd ?? 0) }, fleetRestraint(s, v), view);
  return actRow(s, act, { v, ps, site }, view, withCatch);
}

/** Fate of one roll u ∈ [0, 1): an attempt with probability `attempts`; given one, blocked, then caught or not. */
export function covertOutcome(t: Pick<CovertTerms, 'attempts' | 'block' | 'catch'>, u: number): ActOutcome {
  if (!(u < t.attempts)) return 'none';
  const w = u / t.attempts;
  if (w < t.block) return 'blocked';
  return (w - t.block) / Math.max(1e-12, 1 - t.block) < t.catch ? 'caught' : 'uncaught';
}

/** Land a covert act's outcome (outcomes.ts landOutcome, kind covert): caught → an internal incident (severity from
 *  `uSev`) and a sweep for the lineage's hidden footholds of that kind; uncaught → a foothold (`ref` = the run for
 *  successor steering; STEER keeps its hidden count in flags) and E5's silent-harm counter. Returns the foothold an
 *  uncaught act left. */
export function noteCovert(s: GameStateV2, ctx: SystemCtx, v: ModelVersion, t: CovertTerms, outcome: ActOutcome, uSev: number, ref?: string): Foothold | undefined {
  return landOutcome(s, ctx, { kind: 'covert', outcome, v, apparent: t.apparent, sev: t.sev, uSev, act: t.act, ref, fleetH: internalFleetCompute(s) }) as Foothold | undefined;
}

/** The internal fleet's compute (H100e): the agent pool plus spare serving lent to research (workfit useLabour). */
export const internalFleetCompute = (s: GameStateV2) => s.player.computeOnline * (s.player.split.routine + s.player.split.frontier);

/** Hidden record of an act (engine only): uncaught acts, their summed severity (footholds' acts and severity for the
 *  acts that leave one, model v3 E8; STEER's flags), caught acts. */
export function covertRecord(s: GameStateV2, act: CovertActId): { n: number; sev: number; caught: number } {
  const kind = ACT_FOOTHOLD[act];
  const caught = flagNum(s, covertFlag(act, 'caught'));
  if (!kind) return { n: flagNum(s, covertFlag(act, 'n')), sev: flagNum(s, covertFlag(act, 'sev')), caught };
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
// The attempt odds are E7's formula × threat: at threat 1 they are MacDiarmid et al.'s anchor (the 12% was sabotage of a
// reward-hacking classifier, a detector of the model's own misbehaviour). Work that would see none of its tendencies is
// untouched. The threat is linear in traits, so safety publishes per-trait odds and research sums them over the traits a
// project's output reads (SPEC-HARM §4).
/** Misaligned tendencies a saboteur wants unseen (the traits marked `difficulty` in data/v2/traits.ts). */
const HIDE: readonly TraitId[] = TRAITS_V2.filter((t) => t.difficulty).map((t) => t.id);
/** The traits a saboteur wants unseen: a tampered deep look reads them low (SPEC-LEVERS §4.2). */
export const SABOTEUR_TRAITS = HIDE;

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

// ── R6: the safety jobs' odds as state for research, and what research recorded ──

const KINDS: readonly InstrumentKind[] = ['tests', 'reasoning', 'internals', 'logs', 'formal'];
const SAF_JOB_HOURS = { safetyRe: WORK_TYPES.SAF_EXP.H, safetySci: WORK_TYPES.SAF_IDEAS.H } as const;

/** No sabotage (game start, no safety AI staff). */
export function noSabotageOdds(): SabotageOdds {
  const z = () => Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<InstrumentKind, number>;
  return { safetyRe: { attempts: {}, uncaught: z(), caught: z() }, safetySci: { attempts: {}, uncaught: 0, caught: 0 } };
}

/** Attempts `a` on one fully AI-run item split over model v's misaligned tendencies by their TRUE level (sabotageThreat
 *  per trait: an output reading traits T is attempted at the sum over T of these). */
function traitAttempts(s: GameStateV2, v: ModelVersion, a: number): TraitOdds {
  const x = alignOf(s, v.id).traitsTrue;
  let tot = 0;
  for (const t of HIDE) tot += Math.max(0, x[t] ?? 0);
  const out: TraitOdds = {};
  if (a <= 0 || tot <= 1e-12) return out;
  for (const t of HIDE) if ((x[t] ?? 0) > 0) out[t] = (a * x[t]) / tot;
  return out;
}

/** Shares of an attempt that get through uncaught or are caught (covertOutcome's split; the rest is blocked). */
const fates = (t: Pick<CovertTerms, 'block' | 'catch'>) => ({ uncaught: (1 - t.block) * (1 - t.catch), caught: (1 - t.block) * t.catch });

/** The two safety AI staff jobs' sabotage odds today (SPEC-RESEARCH §2.7, I1), written to state for research's tests
 *  (read tomorrow: research runs before safety, a one-day lag the spec accepts): SAFSAB on one fully AI-run work item at
 *  the job's own model, horizon and restraint, per trait of its TRUE misaligned tendencies; the engineers' catch per
 *  instrument kind of the work (spot-checks re-check tests worse than formal proofs), the scientists' with no spot-checks. */
export function writeSabotageOdds(s: GameStateV2): void {
  const odds = noSabotageOdds();
  const re = safetyAgentVersion(s, 'safetyRe');
  const a = re ? itemTerms(s, re, 'SAFSAB', 1, SAF_JOB_HOURS.safetyRe, { use: 'safetyRe', withCatch: false }).attempts : 0;
  if (re && a > 0) {
    odds.safetyRe.attempts = traitAttempts(s, re, a);
    for (const k of KINDS) {
      const f = fates(itemTerms(s, re, 'SAFSAB', 1, SAF_JOB_HOURS.safetyRe, { use: 'safetyRe', work: FAMILY_OF_KIND[k] }));
      odds.safetyRe.uncaught[k] = f.uncaught;
      odds.safetyRe.caught[k] = f.caught;
    }
  }
  const sci = safetyAgentVersion(s, 'safetySci');
  const t = sci ? itemTerms(s, sci, 'SAFSAB', 1, SAF_JOB_HOURS.safetySci, { use: 'safetySci' }) : undefined;
  if (sci && t && t.attempts > 0) odds.safetySci = { attempts: traitAttempts(s, sci, t.attempts), ...fates(t) };
  s.player.safety.sabotageOdds = odds;
}

/** The terms of a safety job's act today (what landOutcome needs: the model and the act's severity). */
function jobAct(s: GameStateV2, job: 'safetyRe' | 'safetySci'): { v: ModelVersion; t: CovertTerms } | undefined {
  const v = safetyAgentVersion(s, job);
  return v ? { v, t: itemTerms(s, v, 'SAFSAB', 1, SAF_JOB_HOURS[job], { use: job }) } : undefined;
}

/** Book an uncaught sandbagged idea (a dud the project dropped as weak): a hidden count and E5's silent-harm counter
 *  (no foothold: nothing was planted). */
function noteSandbagged(s: GameStateV2): void {
  setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
  setFlag(s, covertFlag('SAFSAB', 'sandbagged'), flagNum(s, covertFlag('SAFSAB', 'sandbagged')) + 1);
}

/** Research's tamper log since safety's cursor (R6): a caught act is an internal incident on the job's model and a sweep
 *  of its lineage (outcomes.ts landOutcome); an uncaught sandbagged idea a hidden count. */
export function readTamperLog(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  markRead(s, inp, 'tamper');
  for (const r of inp.newTamper) {
    if (r.outcome === 'uncaught') {
      if (r.job === 'safetySci') noteSandbagged(s);
      continue;
    }
    const j = jobAct(s, r.job);
    if (j) noteCovert(s, ctx, j.v, j.t, 'caught', covertDraw(s, `SAFSAB:${r.id}:sev`));
  }
}

/** A result adopted on a rigged reading (R6): the engineers' uncaught act lands (outcomes.ts: a corrupted-tool foothold,
 *  E5's silent-harm count) and the foothold points at what was adopted (`ref`, its believed strength `size`). */
export function noteRiggedAdoption(s: GameStateV2, ctx: SystemCtx, ref: string, size: number, key: string): void {
  const j = jobAct(s, 'safetyRe');
  const fh = j ? noteCovert(s, ctx, j.v, j.t, 'uncaught', covertDraw(s, `SAFSAB:${key}:sev`), ref) : undefined;
  if (fh) fh.size = size;
}

/**
 * SAFSAB on a deep look (SPEC-LEVERS §4.2): the look's AI-done `share` is one safety work item the safety engineers'
 * model may sabotage, × the look's threat to it (caseThreat: a look on its own lineage, by the share of its misaligned
 * tendencies the look's traits cover), watched by spot-checks of tests. One hash draw keyed by the look: caught → an
 * internal incident and a sweep (landOutcome); uncaught → the look is tampered (the caller biases its readings and finds
 * nothing) and E5's silent-harm count.
 */
export function lookTamper(s: GameStateV2, ctx: SystemCtx, target: ModelVersion, traits: readonly TraitId[], share: number, key: string): ActOutcome {
  const v = safetyAgentVersion(s, 'safetyRe');
  const t = v ? safetySabotage(s, share, caseThreat(s, target, traits)) : undefined;
  if (!v || !t) return 'none';
  const outcome = covertOutcome(t, covertDraw(s, `SAFSAB:${key}`));
  if (outcome === 'caught') noteCovert(s, ctx, v, t, 'caught', covertDraw(s, `SAFSAB:${key}:sev`));
  if (outcome === 'uncaught') {
    setFlag(s, 'uncaughtInternal', flagNum(s, 'uncaughtInternal') + 1);
    setFlag(s, covertFlag('SAFSAB', 'looks'), flagNum(s, covertFlag('SAFSAB', 'looks')) + 1);
  }
  return outcome;
}

// ───────────────────────────── R&D parts (STEER, SUCCSTEER) ─────────────────────────────

/** STEER / SUCCSTEER terms per R&D part on a view: each model steers the work it does. */
export function partTerms(s: GameStateV2, act: 'STEER' | 'SUCCSTEER', view: SafetyView = TRUTH, withCatch = true): CovertTerms[] {
  return view.rdParts(s).map((p) => itemTerms(s, p.v, act, p.share, slotHours(p.slot), { use: SLOT_USE[p.slot], view, withCatch }));
}

/** Roll several parts with one uniform: part i owns [Σ_{j<i} a_j, Σ_{j≤i} a_j). Returns the part hit and its outcome. */
function rollParts(ts: CovertTerms[], u: number): { i: number; outcome: ActOutcome } {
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
  setFlag(s, covertFlag('STEER', 'oom'), flagNum(s, covertFlag('STEER', 'oom')) + Math.abs(oom));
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
  setFlag(s, covertFlag('STEER', 'steered'), flagNum(s, covertFlag('STEER', 'steered')) + Math.abs(oom));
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
  const tot = flagNum(s, covertFlag('STEER', 'oom'));
  return tot > 0 ? flagNum(s, covertFlag('STEER', 'steered')) / tot : 0;
}

/** Hidden CoT pressure the steered recipe adds to every later post-training run (TRUE signals only). */
export const steerS4 = (s: GameStateV2) => Math.min(1, STEER_S4 * flagNum(s, covertFlag('STEER', 'steered')));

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

const DAILY: readonly CovertActId[] = COVERT_IDS.filter((a) => ACTS[a].cadence === 'day');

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

/** One day of the internal fleets' backdoors and hidden compute (safety's step 5, safety/daily.ts harm). */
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

/** The lab's estimate of SAFSAB attempts per safety work item of which AI does `share` (previews: Trusted to AI): the
 *  same terms on the belief view, × `threat` (SAFMECH: the believed threat of the work, from the
 *  lab's estimates: believedResultThreat). */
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

/** SAFMECH: the TRUE threat of a deep look on `target` (its lineage) and `traits` to the safety model (engine only). */
export function caseThreat(s: GameStateV2, target: ModelVersion, traits: readonly TraitId[]): number {
  const v = safetyAgentVersion(s, 'safetyRe');
  return v && lineageOf(s, target) === lineageOf(s, v) ? sabotageThreat(s, v, traits) : 0;
}
