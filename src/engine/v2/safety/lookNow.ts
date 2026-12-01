// "Look into this now" (SPEC-LEVERS §4.6): one action on an incident, a model or a suspected foothold that adds a look ask
// with the 'now' priority. Owner: WS2. The preview runs the same queue rule as deepLooks.ts (orderLooks, staffLooksBy, the
// engineer-days a day, the 30·depth finish and the maxDays cap) forward on copies of the open looks, once without the new
// ask and once with it, and the believed narrowing of the traits it reads: the belief rule (beliefs.ts withReading) on the
// readings the owned instruments are believed to give at the depth reached. Beliefs and the lab's own queue only: nothing
// here reads a true trait (viewLeak).
import { DEEP_LOOK, LOOK_DEPTH } from '../../../data/v2/agendas';
import { TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
import type { ActionDef, CostLine, DeepLook, GameStateV2, LookTrigger, ModelVersion, ToolFamily, TraitId } from '../types';
import { safetyLabour } from '../departments/workfit';
import { clamp01, versionById } from './common';
import { alignOfMaybe } from './align';
import { familyDetection, readingEvidence } from './detection';
import { withReading } from './beliefs';
import { measuredOom } from '../core/oversight';
import { Z90 } from './safetyView';
import { footholdView } from './footholdDetection';
import { FOOTHOLD_ACT } from './footholds';
import { actTraits, footholdTrigger, lookPools, openLooks, orderLooks, staffLooksBy, type LookPools } from './deepLooks';
import { countLooks, resetSafAllocation, safAllocation } from './lineProjects';

const FAMILIES: readonly ToolFamily[] = ['BB', 'COT', 'WB', 'OR'];
/** Days looked ahead (a queue longer than this is shown as "more than"). */
const HORIZON = 400;

/** What the action asks a look of: the model, the traits to read and the record that asked (incident, foothold). */
export type LookNowTarget = { trigger: LookTrigger } | { refusal: string };

/** The traits of `v` that some owned instrument is believed to read (a family's believed reliability above 0.05). */
function readableTraits(s: GameStateV2, v: ModelVersion, among: readonly TraitId[]): TraitId[] {
  const X = measuredOom(s, v);
  return among.filter((t) => FAMILIES.some((f) => familyDetection(s, t, f, X, undefined, true) > 0.05));
}

/** The target of the action's params ({versionId, trait?} | {incidentId} | {footholdId}) as a 'now' trigger, or why not. */
export function lookNowTarget(s: GameStateV2, p: Record<string, number | string | boolean>): LookNowTarget {
  const dept = s.player.safety;
  const text = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : undefined);
  const mk = (versionId: string | undefined, want: readonly TraitId[], ref?: string, severity?: number): LookNowTarget => {
    const v = versionById(s, versionId);
    if (!v) return { refusal: 'No such model' };
    if (!want.length) return { refusal: 'This has no trait a look can read' };
    const traits = readableTraits(s, v, want);
    if (!traits.length) return { refusal: `No instrument you own reads ${want.length > 3 ? 'its traits' : want.map((t) => TRAIT_BY_ID[t]?.name ?? t).join(', ').toLowerCase()}` };
    return { trigger: { day: s.time.day, why: 'now', versionId: v.id, traits, depth: LOOK_DEPTH.now, ...(severity !== undefined ? { severity } : {}), ...(ref ? { ref } : {}) } };
  };
  if (text('incidentId')) {
    const inc = dept.incidents.find((i) => i.id === text('incidentId'));
    return inc?.act ? mk(inc.versionId, actTraits(inc.act), inc.id, inc.severity) : { refusal: 'No such incident' };
  }
  if (text('footholdId')) {
    const row = footholdView(s).rows.find((r) => r.id === text('footholdId'));
    const act = row && FOOTHOLD_ACT[row.kind];
    const vid = row?.caseVersionId ?? row?.versionId;
    return row && act && vid ? mk(vid, footholdTrigger(row.kind, vid, s.time.day, row.id)?.traits ?? [], row.id) : { refusal: 'A look cannot find this one' };
  }
  const trait = text('trait') as TraitId | undefined;
  const beliefs: Partial<Record<TraitId, unknown>> = alignOfMaybe(s, text('versionId') ?? '')?.beliefs ?? {};
  const want = trait ? [trait] : TRAIT_IDS.filter((t) => beliefs[t]);
  return mk(text('versionId'), want);
}

/** Why the action cannot be used with these params (undefined when it can). */
export const lookNowRefusal = (s: GameStateV2, p: Record<string, number | string | boolean>): string | undefined => {
  const t = lookNowTarget(s, p);
  return 'refusal' in t ? t.refusal : undefined;
};

/** Queue the ask: the next daily step opens the look or merges it into the model's open look (deepLooks.ts). */
export function askLookNow(s: GameStateV2, t: LookTrigger): void {
  s.player.safety.lookAsks.push(t);
}

// ───────────────────────────── the queue ahead ─────────────────────────────

/** A look as the forward run keeps it (day offsets from today; the look's own `startDay` is absolute). */
interface Sim { id: string; depth: number; why: DeepLook['why']; severity: number; openDay: number; work: number; start?: number; end?: number }

/** Today's open looks as copies, plus the ask: merged into the model's open look (traits added, depth the larger, 'now'
 *  added to its reasons: deepLooks.ts mergeTrigger) or a new look. `merged` = the id of the look it joined. */
function queueWith(s: GameStateV2, t: LookTrigger | undefined): { looks: DeepLook[]; mine?: DeepLook; merged: boolean } {
  const looks = openLooks(s).map((l) => ({ ...l, traits: [...l.traits], why: [...l.why], refs: [...l.refs] }));
  if (!t) return { looks, merged: false };
  const open = looks.find((l) => l.versionId === t.versionId);
  if (open) {
    for (const k of t.traits) if (!open.traits.includes(k)) open.traits.push(k);
    open.depth = Math.max(open.depth, t.depth);
    if (!open.why.includes('now')) open.why.push('now');
    open.severity = Math.max(open.severity, t.severity ?? 0);
    return { looks, mine: open, merged: true };
  }
  const mine: DeepLook = { id: 'NOW', versionId: t.versionId, traits: [...t.traits], depth: t.depth, why: ['now'], severity: t.severity ?? 0, refs: t.ref ? [t.ref] : [], openDay: s.time.day, work: 0, engineers: 0, aiShare: 0, before: {} };
  looks.push(mine);
  return { looks, mine, merged: false };
}

/** The queue run forward day by day as advanceLooks does it: staffing from the two look pools (deepLooks.ts staffLooksBy), work =
 *  engineers × m × compute served, a look ends at 30·depth engineer-days or DEEP_LOOK.maxDays after it first got
 *  engineers. Day 1 is the next daily step. */
function runQueue(looks: DeepLook[], today: number, poolsFor: (counts: { hold: number; other: number }) => LookPools, ask: number, m: number): Map<string, Sim> {
  const sims = looks.map((l): Sim => ({ id: l.id, depth: l.depth, why: l.why, severity: l.severity, openDay: l.openDay, work: l.work, ...(l.startDay !== undefined ? { start: l.startDay - today } : {}) }));
  const sim = new Map(looks.map((l, i) => [l, sims[i]]));
  let live = orderLooks(looks);
  for (let day = 1; day <= HORIZON && live.length; day++) {
    for (const { look, engineers, compute } of staffLooksBy(live, poolsFor(countLooks(live)), ask)) {
      const x = sim.get(look);
      if (!x) continue;
      if (engineers > 1e-9) x.start ??= day;
      x.work += Math.max(0, engineers) * m * clamp01(compute);
      if (x.work >= DEEP_LOOK.work * x.depth - 1e-9 || (x.start !== undefined && day - x.start >= DEEP_LOOK.maxDays)) x.end = day;
    }
    live = live.filter((l) => sim.get(l)?.end === undefined);
  }
  const byId = new Map(sims.map((x) => [x.id, x]));
  return byId;
}

// ───────────────────────────── expected narrowing ─────────────────────────────

export interface NarrowRow { trait: TraitId; from: [number, number]; to: [number, number] }
const band = (b: { est: number; sd: number }): [number, number] => [clamp01(b.est - Z90 * b.sd), clamp01(b.est + Z90 * b.sd)];

/** The believed 90% range of each trait before and after the look's readings: one reading per owned family at `depth`
 *  (engineer-days ÷ 30), each at the value the belief expects through its believed penalty, folded in by the belief rule.
 *  "If your instruments are as reliable as believed." */
function narrowing(s: GameStateV2, v: ModelVersion, traits: readonly TraitId[], depth: number): NarrowRow[] {
  const X = measuredOom(s, v);
  const out: NarrowRow[] = [];
  for (const k of traits) {
    const b0 = alignOfMaybe(s, v.id)?.beliefs[k];
    if (!b0) continue;
    let b = b0;
    for (const f of FAMILIES) {
      const base = familyDetection(s, k, f, X, undefined, true);
      if (base <= 0.05) continue;
      const e = readingEvidence(s, s.time.day, v, k, f, 0, base, depth, 'look');
      if (e.pHat < 0.05) continue;
      b = withReading(b, { ...e, reading: clamp01(b0.est * e.pHat) });
    }
    out.push({ trait: k, from: band(b0), to: band(b) });
  }
  return out;
}

// ───────────────────────────── the plan ─────────────────────────────

export interface LookNowPlan {
  model: ModelVersion;
  /** The ask joined the model's open look (its traits and depth raised) rather than opening a new one. */
  merged: boolean;
  engineers: number;
  /** Days from today (the next daily step is day 1); undefined = not within the horizon. */
  startIn?: number;
  endIn?: number;
  /** Other looks it pushes back: their ends move by `days`. */
  delays: { id: string; model: string; days: number }[];
  narrowing: NarrowRow[];
  /** A suspected foothold of this model's lineage is among the targets, so the look can locate it. */
  locates: boolean;
}

/** The preview of the action (see the file header). Undefined when the target cannot be looked at. */
export function planLookNow(s: GameStateV2, t: LookTrigger): LookNowPlan | undefined {
  const v = versionById(s, t.versionId);
  const withIt = queueWith(s, t);
  const mineLook = withIt.mine;
  if (!v || !mineLook) return undefined;
  const m = safetyLabour(s).exp.m;
  // The needs list is served afresh each day as looks end (a hold look ending frees its engineers for the others): the pools
  // are the allocation at that day's open looks, kept per count.
  const memo = new Map<string, LookPools>();
  const poolsFor = (c: { hold: number; other: number }) => {
    const k = `${c.hold},${c.other}`;
    if (!memo.has(k)) memo.set(k, lookPools(safAllocation(s, undefined, c)));
    return memo.get(k)!;
  };
  const line = safAllocation(s).line;
  const run = (looks: DeepLook[]) => runQueue(looks, s.time.day, poolsFor, line * DEEP_LOOK.compute, m);
  const before = run(queueWith(s, undefined).looks);
  const after = run(withIt.looks);
  const mine = after.get(mineLook.id);
  if (!mine) return undefined;
  const delays = [...before.entries()].flatMap(([id, b]) => {
    const days = (after.get(id)?.end ?? HORIZON + 1) - (b.end ?? HORIZON + 1);
    return days > 0 ? [{ id, model: versionById(s, withIt.looks.find((l) => l.id === id)?.versionId)?.name ?? id, days }] : [];
  });
  const sus = footholdView(s).rows.some((r) => r.status === 'suspected' && r.caseVersionId === v.id);
  return { model: v, merged: withIt.merged, engineers: DEEP_LOOK.engineers, startIn: mine.start, endIn: mine.end, delays, narrowing: narrowing(s, v, mineLook.traits, mine.work / DEEP_LOOK.work), locates: sus };
}

// ───────────────────────────── the action ─────────────────────────────

const pc = (x: number) => Math.round(x * 100);
const rangeWord = (r: [number, number]) => `${pc(r[0])}–${pc(r[1])}%`;
const inDays = (d: number | undefined) => (d === undefined ? `more than ${HORIZON} d` : `${d} d`);

/** The preview's lines (costs: who and when, what it delays; gains: the expected range of each trait). */
function lookNowLines(s: GameStateV2, p: Record<string, number | string | boolean>): { costs: CostLine[]; gains: CostLine[]; exposure: CostLine[] } {
  const t = lookNowTarget(s, p);
  if ('refusal' in t) return { costs: [{ currency: 'staffTime', amount: 0, target: t.refusal }], gains: [], exposure: [] };
  const plan = planLookNow(s, t.trigger);
  if (!plan) return { costs: [], gains: [], exposure: [] };
  const costs: CostLine[] = [{ currency: 'staffTime', amount: plan.engineers, unit: 'safety engineers', target: `${plan.merged ? `joins the open look on ${plan.model.name}` : `a look on ${plan.model.name}`}: starts in ${inDays(plan.startIn)}, ends in ${inDays(plan.endIn)}` }];
  if (plan.delays.length) costs.push({ currency: 'leadDays', amount: Math.max(...plan.delays.map((d) => d.days)), unit: 'd', target: `delays ${plan.delays.length} other look${plan.delays.length === 1 ? '' : 's'} (${plan.delays.map((d) => `${d.model} +${d.days} d`).join(', ')})` });
  const gains: CostLine[] = plan.narrowing.map((n) => ({ currency: 'alignment', amount: 0, target: `${TRAIT_BY_ID[n.trait]?.name ?? n.trait} in ${plan.model.name}: ${rangeWord(n.from)} → about ${rangeWord(n.to)} if your instruments are as reliable as believed` }));
  if (plan.locates) gains.push({ currency: 'alignment', amount: 0, target: 'can locate the suspected foothold of this lineage' });
  return { costs, gains, exposure: [] };
}

export const LOOK_NOW: ActionDef = {
  id: 'safety.lookNow', verb: 'respond', system: 'safety', sphere: 'safety', owner: 'WS2', title: 'Look into this now',
  available: (s) => s.player.models.versions.length > 0 || 'No models',
  preview: lookNowLines,
  apply(s, ctx, p) {
    const t = lookNowTarget(s, p);
    if ('refusal' in t) return `Look into this now: ${t.refusal}.`;
    askLookNow(s, t.trigger);
    resetSafAllocation(s);
    ctx.log('research', `Look into this now: ${versionById(s, t.trigger.versionId)?.name ?? t.trigger.versionId} asked for.`, 1);
  },
};
