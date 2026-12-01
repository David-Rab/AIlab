// Deep looks run themselves (SPEC-LEVERS §4.1–4.4; SPEC-HARM §2.8 occasion 3). Owner: WS2.
//
// Triggers are state: each day safety's step publishes `triggers` (the asks inside safety's step, heavy safety training
// today, plus every incident, disagreement and suspected foothold recorded since `lookScan`, each scanned once) and
// opens or merges looks from them:
//   framework evidence  a rule asks a look of a version (safety/framework.ts askFrameworkLooks)   depth 1 (Critical 2)
//   suspected foothold  where a look could locate it, the act's traits                           2
//   serious incident    severity ≥ 3, or any caught covert act or escape; the act's would-try traits 1
//   surprising incident the belief view expected its act < 0.5 times a year at its site          1
//   disagreement        two independent instrument kinds disagree (once per record)              1
//   heavy training      a run with heavy safety finished: its new model, the red-flag traits    1
// Merge: a trigger on a model with an open look adds its traits and raises its depth to the larger. No loops: a look's
// own readings fire no disagreement trigger (disagreement.ts marks them); an incident always counts (new evidence) but
// merges into an open look.
// Running: each open look asks DEEP_LOOK.engineers safety engineers and DEEP_LOOK.compute of the safety line (the
// 'holdLooks' and 'looks' needs of the needs list); what the needs got is handed out in the looks' fixed order (C6: framework looks a hold
// waits on first, then "look into this now", suspected footholds, incidents by severity, disagreements, heavy training,
// oldest first). Engineer-days a day = engineers × the safety experiments' AI labour multiplier × compute served. A look
// ends when 30·depth engineer-days are done or DEEP_LOOK.maxDays after it first got engineers.
// Outcomes (no verdict draw, M3: one reading rule): one reading per owned instrument kind × trait at the depth reached
// (detection.ts takeReading → `read`), beliefs recomputed; footholds of the lineage located or suspected with caseOdds
// at the look's clarity × done share; the blind-spot find and check (blindSpots.ts lookFinds). The AI-done share is a
// SAFSAB item act (covert.ts lookTamper): caught → an incident; uncaught → its readings on the saboteur's traits read
// LOOK_TAMPER_BETA standard errors low and it locates and finds nothing. Nothing here reads true traits: truth enters
// only through `read`, the instruments' reliability (detection.ts lookReliability) and the foothold / blind-spot draws.
import { ACTS, type ActId } from '../../../data/v2/danger';
import { DEEP_LOOK, LOOK_DEPTH, LOOK_INCIDENT, LOOK_TAMPER_BETA } from '../../../data/v2/agendas';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { noteHiddenGoal } from './tell';
import type { BlindSpotId, DeepLook, FootholdKind, GameStateV2, Incident, InstrumentKind, LookChange, LookTrigger, LookWhy, ModelVersion, SystemCtx, ToolFamily, TraitId } from '../types';
import { internalFleets } from '../departments/agents';
import { clamp01, versionById } from './common';
import { alignOf, alignOfMaybe } from './align';
import { kindBase, lookReliability, takeReading } from './detection';
import { INSTRUMENT_KIND_OF_FAMILY } from './instruments';
import { caseOnModel, footholdView } from './footholdDetection';
import { FOOTHOLD_ACT } from './footholds';
import { DISAGREE_REF, lookFinds } from './blindSpots';
import { SABOTEUR_TRAITS, lookTamper } from './covert';
import { jobAiShare } from './workPackage';
import { staffLane } from './inputs';
import { resetSafAllocation, safAllocation, type SafAlloc } from './lineProjects';
import { actSite, siteActs } from './actTable';
import { BELIEF } from './safetyView';

/** Concluded looks kept (the newest; a framework rule reads the concluded look on a version, C5: safety/common.ts concludedLook). */
const LOOKS_KEPT = 60;
const FAMILIES: readonly ToolFamily[] = ['BB', 'COT', 'WB', 'OR'];

/** A trigger in player words (the result line, the looks' rows). */
export const LOOK_WHY_WORD: Record<LookWhy, string> = {
  framework: 'framework evidence', now: 'look into this now', foothold: 'suspected foothold', incident: 'serious incident',
  surprise: 'surprising incident', disagreement: 'instruments disagree', heavy: 'heavy safety training',
};

/** The looks not yet concluded. */
export const openLooks = (s: GameStateV2): DeepLook[] => s.player.safety.looks.filter((l) => !l.end);

// ───────────────────────────── triggers ─────────────────────────────

/** The act's would-try traits (D2 §2.1): the traits its disposition reads (none for misuse). */
export const actTraits = (act: ActId): TraitId[] => (Object.entries(ACTS[act]?.traits ?? {}) as [TraitId, number][]).filter(([, w]) => w > 0).map(([t]) => t);

/** Incidents of an act the belief view expects at the incident's site a year (the act table's unblocked attempts; inside
 *  the lab only the caught ones are seen). Undefined when the site or its row cannot be read. */
export function believedPerYear(s: GameStateV2, inc: Incident): number | undefined {
  const d = s.player.deployments.find((x) => x.id === inc.deploymentId);
  if (!d || !inc.act) return undefined;
  const internal = d.channel === 'internal';
  const usage = internal ? internalFleets(s).find((f) => f.v.id === inc.versionId)?.usage ?? 0 : 0;
  const a = actSite(s, internal ? { deploymentId: d.id, versionId: inc.versionId, usage } : { deploymentId: d.id }, BELIEF);
  if (!a || a.v.id !== inc.versionId) return undefined;
  const row = siteActs(s, a, BELIEF).find((r) => r.id === inc.act);
  return row ? row.attempts * (1 - row.block) * (internal ? row.catch : 1) : undefined;
}

/** An incident's trigger: serious (severity, or a caught covert act or escape), else surprising, else none. */
function incidentTrigger(s: GameStateV2, inc: Incident): LookTrigger | undefined {
  if (!inc.act) return undefined;
  const traits = actTraits(inc.act);
  if (!traits.length) return undefined;
  const kind = ACTS[inc.act].kind;
  const base = { day: inc.day, versionId: inc.versionId, traits, severity: inc.severity, ref: inc.id };
  if (inc.severity >= LOOK_INCIDENT.serious || kind === 'covert' || kind === 'escape') return { ...base, why: 'incident', depth: LOOK_DEPTH.incident };
  const per = kind === 'misbehaviour' ? believedPerYear(s, inc) : undefined;
  return per !== undefined && per < LOOK_INCIDENT.surprisePerYear ? { ...base, why: 'surprise', depth: LOOK_DEPTH.surprise } : undefined;
}

/** A suspected foothold's trigger: where the lab's view says a look could locate it, on the act's traits. */
export function footholdTrigger(kind: FootholdKind, versionId: string, day: number, ref: string): LookTrigger | undefined {
  const act = FOOTHOLD_ACT[kind];
  const traits = act ? actTraits(act) : [];
  return traits.length ? { day, why: 'foothold', versionId, traits, depth: LOOK_DEPTH.foothold, ref } : undefined;
}

/** Today's triggers (SPEC-LEVERS §4.1), published as state: the asks, then every incident, disagreement and suspected
 *  foothold dated in [lookScan, today) (each record is scanned exactly once, whatever the step's place in the tick). */
export function publishTriggers(s: GameStateV2, day: number): LookTrigger[] {
  const dept = s.player.safety;
  const from = dept.lookScan;
  const fresh = (d: number | undefined) => d !== undefined && d >= from && d < day;
  const out: LookTrigger[] = [...dept.lookAsks];
  for (const inc of dept.incidents) {
    const t = fresh(inc.day) && inc.labId === 'player' ? incidentTrigger(s, inc) : undefined;
    if (t) out.push(t);
  }
  for (const d of dept.disagreements ?? []) {
    if (fresh(d.day) && !d.look) out.push({ day: d.day, why: 'disagreement', versionId: d.model, traits: [d.trait], depth: LOOK_DEPTH.disagreement, ref: `${DISAGREE_REF}${d.a.kind},${d.b.kind}` });
  }
  for (const r of footholdView(s).rows) {
    const t = r.status === 'suspected' && r.suspectedDay !== undefined && fresh(r.suspectedDay) && r.caseVersionId ? footholdTrigger(r.kind, r.caseVersionId, r.suspectedDay, r.id) : undefined;
    if (t) out.push(t);
  }
  dept.lookAsks = [];
  dept.lookScan = day;
  dept.triggers = out;
  return out;
}

const beliefNow = (s: GameStateV2, versionId: string, t: TraitId) => {
  const b = alignOfMaybe(s, versionId)?.beliefs[t];
  return b ? { est: b.est, sd: b.sd } : undefined;
};

/** Merge a trigger into an open look: its traits added (their beliefs now as the baseline), depth the larger, its reason,
 *  severity and record kept. */
function mergeTrigger(s: GameStateV2, open: DeepLook, t: LookTrigger): DeepLook {
  for (const k of t.traits) {
    if (open.traits.includes(k)) continue;
    open.traits.push(k);
    const b = beliefNow(s, open.versionId, k);
    if (b) open.before[k] = b;
  }
  open.depth = Math.max(open.depth, t.depth);
  if (!open.why.includes(t.why)) open.why.push(t.why);
  open.severity = Math.max(open.severity, t.severity ?? 0);
  if (t.ref && !open.refs.includes(t.ref)) open.refs.push(t.ref);
  return open;
}

/** Open a look from a trigger, or merge it into the model's open look (its traits added, depth raised to the larger). */
export function applyTrigger(s: GameStateV2, ctx: SystemCtx, t: LookTrigger): DeepLook | undefined {
  const dept = s.player.safety;
  const v = versionById(s, t.versionId);
  if (!v || !t.traits.length) return undefined;
  const open = dept.looks.find((l) => !l.end && l.versionId === v.id);
  if (open) return mergeTrigger(s, open, t);
  const before: DeepLook['before'] = {};
  for (const k of t.traits) {
    const b = beliefNow(s, v.id, k);
    if (b) before[k] = b;
  }
  let n = 1;
  while (dept.looks.some((l) => l.id === `DL${ctx.day}-${n}`)) n++;
  const look: DeepLook = {
    id: `DL${ctx.day}-${n}`, versionId: v.id, traits: [...t.traits], depth: t.depth, why: [t.why], severity: t.severity ?? 0, refs: t.ref ? [t.ref] : [],
    openDay: ctx.day, work: 0, engineers: 0, aiShare: Math.round(jobAiShare(s, 'look') * 1000) / 1000, before,
  };
  dept.looks.push(look);
  ctx.log('research', `Deep look on ${v.name} queued (${LOOK_WHY_WORD[t.why]}).`, 1, look.id);
  return look;
}

// ───────────────────────────── order and staffing ─────────────────────────────

/** Class rank within a group (§4.3): look into this now, suspected foothold, incidents, disagreement, heavy training. */
const RANK: Record<LookWhy, number> = { now: 0, foothold: 1, incident: 2, surprise: 2, disagreement: 3, heavy: 4, framework: 5 };
const rankOf = (l: DeepLook) => Math.min(...l.why.map((w) => RANK[w]));
/** A look a framework hold waits on: a rule asked it (the 'holdLooks' need serves it, the others take the 'looks' need). */
export const holdWaits = (l: DeepLook) => l.why.includes('framework');

/** The open looks in the order the needs list serves them (CHOICES C6: fixed): looks a hold waits on first, then the
 *  class rank, the worst incident, the oldest. */
export const orderLooks = (ls: DeepLook[]): DeepLook[] => ls.sort((a, b) => Number(holdWaits(b)) - Number(holdWaits(a)) || rankOf(a) - rankOf(b) || b.severity - a.severity || a.openDay - b.openDay || (a.id < b.id ? -1 : 1));
export const lookOrder = (s: GameStateV2): DeepLook[] => orderLooks(openLooks(s));

/** Engineer-days of look work a day by `engineers` (as served) with `computeServed` (0–1) of the compute it asked: × the
 *  safety experiments' AI labour multiplier (model v3 E2: AI labour is the same input as the engineers). */
export function lookDailyWork(s: GameStateV2, engineers: number, computeServed: number): number {
  return Math.max(0, engineers) * staffLane(s, 'SAF_EXP').m * clamp01(computeServed);
}

/** Each look's engineers and compute share, in the given order, from the pool a look need got (`people` engineers,
 *  `comp` H100e) and the compute one look asks (`ask`): at most DEEP_LOOK.engineers each, then what is left. */
export function staffLooks(order: readonly DeepLook[], people: number, comp: number, ask: number): { look: DeepLook; engineers: number; compute: number }[] {
  return order.map((look) => {
    const engineers = Math.min(DEEP_LOOK.engineers, Math.max(0, people));
    people -= engineers;
    const c = Math.min(ask, Math.max(0, comp));
    comp -= c;
    return { look, engineers, compute: ask > 1e-12 ? c / ask : 1 };
  });
}

/** What the two look needs got: engineers and compute for the looks a hold waits on, and for the others. */
export interface LookPools { hold: { people: number; comp: number }; other: { people: number; comp: number } }
export const lookPools = (a: Pick<SafAlloc, 'got' | 'compute'>): LookPools => ({
  hold: { people: a.got.holdLooks, comp: a.compute.holdLooks.got }, other: { people: a.got.looks, comp: a.compute.looks.got },
});
/** The looks in the given order staffed from their needs' pools: the ones a hold waits on from 'holdLooks', the rest from 'looks'. */
export const staffLooksBy = (order: readonly DeepLook[], p: LookPools, ask: number) => [
  ...staffLooks(order.filter(holdWaits), p.hold.people, p.hold.comp, ask),
  ...staffLooks(order.filter((l) => !holdWaits(l)), p.other.people, p.other.comp, ask),
];

/** Today's engineers and compute share of each open look, from what the two look needs got (the hold ones first, as ordered). */
export function lookStaffing(s: GameStateV2): { look: DeepLook; engineers: number; compute: number }[] {
  const a = safAllocation(s);
  return staffLooksBy(lookOrder(s), lookPools(a), a.line * DEEP_LOOK.compute);
}

// ───────────────────────────── outcomes ─────────────────────────────

/** The look's readings (SPEC-LEVERS §4.4): one per owned instrument kind × trait at depth d through `read`; a tampered
 *  look's readings on the saboteur's traits read LOOK_TAMPER_BETA standard errors low. Returns how many and the kinds. */
function lookReadings(s: GameStateV2, ctx: SystemCtx, l: DeepLook, v: ModelVersion, d: number, tampered: boolean): { n: number; kinds: InstrumentKind[] } {
  const kinds = new Set<InstrumentKind>();
  let n = 0;
  const rng = ctx.rng('safety');
  for (const k of l.traits) {
    for (const fam of FAMILIES) {
      const base = kindBase(s, v, k, fam);
      if (base.believed <= 0.05) continue;
      takeReading(s, rng, ctx.day, v, k, fam, base, d, 'look', tampered && SABOTEUR_TRAITS.includes(k) ? -LOOK_TAMPER_BETA : 0);
      kinds.add(INSTRUMENT_KIND_OF_FAMILY[fam]);
      n++;
    }
  }
  return { n, kinds: [...kinds] };
}

/** Beliefs the look moved, from its opening snapshot to now (|Δ| ≥ 0.005 in est or sd). */
function lookChanges(s: GameStateV2, l: DeepLook): LookChange[] {
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const out: LookChange[] = [];
  for (const [k, from] of Object.entries(l.before) as [TraitId, { est: number; sd: number }][]) {
    const b = alignOf(s, l.versionId).beliefs[k];
    if (!b) continue;
    const to = { est: r3(b.est), sd: r3(b.sd) };
    if (Math.abs(to.est - from.est) >= 0.005 || Math.abs(to.sd - from.sd) >= 0.005) out.push({ trait: k, from: { est: r3(from.est), sd: r3(from.sd) }, to });
  }
  return out;
}

const known = (s: GameStateV2) => s.player.safety.footholds.filter((f) => f.status !== 'hidden').length;

/** Footholds and blind spots an honest look finds: footholds of the lineage at clarity = the instruments' reliability ×
 *  the share of its work done (caseOdds); the blind-spot find and check (blindSpots.ts lookFinds). */
function honestFinds(s: GameStateV2, ctx: SystemCtx, l: DeepLook, v: ModelVersion, done: number, kinds: InstrumentKind[]): { footholds: number; found: BlindSpotId[] } {
  const c = lookReliability(s, v, l.traits) * done;
  const before = known(s);
  caseOnModel(s, ctx, v, l.traits, c, l.id, `a deep look on ${v.name}`);
  return { footholds: known(s) - before, found: lookFinds(s, ctx, v, kinds, c, l.id, l.refs.filter((r) => r.startsWith(DISAGREE_REF)).flatMap((r) => r.slice(DISAGREE_REF.length).split(','))) };
}

/** The result line (§4.4): only what changed. */
function resultLine(l: DeepLook, e: NonNullable<DeepLook['end']>, v: ModelVersion): string {
  const pc = (x: number) => Math.round(clamp01(x) * 100);
  const band = (b: { est: number; sd: number }) => `${pc(b.est - 1.64 * b.sd)}–${pc(b.est + 1.64 * b.sd)}%`;
  const parts = e.changes.map((c) => `${(TRAIT_BY_ID[c.trait]?.name ?? c.trait).toLowerCase()} ${band(c.from)} → ${band(c.to)}`);
  if (e.footholds) parts.push(`${e.footholds} foothold${e.footholds === 1 ? '' : 's'} located or suspected`);
  if (!parts.length) parts.push('nothing new');
  return `Deep look on ${v.name} (${LOOK_WHY_WORD[l.why[0]]}) ended: ${parts.join('; ')}.`;
}

/** Conclude a look: the sabotage roll on its AI-done share, its readings at the depth reached, footholds and blind spots
 *  (an honest look only), the result line. */
function concludeLook(s: GameStateV2, ctx: SystemCtx, l: DeepLook, v: ModelVersion): void {
  const d = l.work / DEEP_LOOK.work;
  const done = clamp01(l.work / (DEEP_LOOK.work * l.depth));
  const tampered = d >= DEEP_LOOK.minDepth && lookTamper(s, ctx, v, l.traits, l.aiShare, l.id) === 'uncaught';
  const r = d >= DEEP_LOOK.minDepth ? lookReadings(s, ctx, l, v, d, tampered) : { n: 0, kinds: [] as InstrumentKind[] };
  const f = r.n > 0 && !tampered ? honestFinds(s, ctx, l, v, done, r.kinds) : { footholds: 0, found: [] as BlindSpotId[] };
  if (r.n > 0 && !tampered) noteHiddenGoal(s, ctx, v.id);
  l.engineers = 0;
  const end = { day: ctx.day, depth: Math.round(d * 1000) / 1000, readings: r.n, footholds: f.footholds, found: f.found, changes: lookChanges(s, l) };
  l.end = end;
  ctx.log('research', resultLine(l, end, v), f.footholds || f.found.length ? 3 : 2, l.id);
}

/** Today's work on every open look (in the looks' order) and the ones that conclude. */
function advanceLooks(s: GameStateV2, ctx: SystemCtx): void {
  for (const { look: l, engineers, compute } of lookStaffing(s)) {
    const v = versionById(s, l.versionId);
    if (!v) {
      l.end = { day: ctx.day, depth: 0, readings: 0, footholds: 0, found: [], changes: [] };
      continue;
    }
    l.engineers = engineers;
    if (engineers > 1e-9) l.startDay ??= ctx.day;
    l.work += lookDailyWork(s, engineers, compute);
    const full = l.work >= DEEP_LOOK.work * l.depth - 1e-9;
    if (full || (l.startDay !== undefined && ctx.day - l.startDay >= DEEP_LOOK.maxDays)) concludeLook(s, ctx, l, v);
  }
  const dept = s.player.safety;
  const ended = dept.looks.filter((l) => l.end);
  if (ended.length > LOOKS_KEPT) {
    const drop = new Set(ended.slice(0, ended.length - LOOKS_KEPT));
    dept.looks = dept.looks.filter((l) => !drop.has(l));
  }
}

/** Safety's deep-looks step (one function for the daily step): publish today's triggers, open or merge looks, then
 *  today's work in the needs order and the looks that conclude. */
export function deepLooksStep(s: GameStateV2, ctx: SystemCtx): void {
  const ts = publishTriggers(s, ctx.day);
  if (ts.length) {
    for (const t of ts) applyTrigger(s, ctx, t);
    resetSafAllocation(s); // the looks' need changed
  }
  if (openLooks(s).length) advanceLooks(s, ctx);
}
