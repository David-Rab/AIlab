// UB-C: SAFETY › Incidents & cases readouts the approved mockup needs (design/ux/mockups/rd/DATA-c.md, items marked NEW):
// incident timeline and groups (model × apparent cause), the roll-back target, the deep looks' rows. Pure view functions on
// beliefs, measurements and facts only, never hidden truth (no trueSource, no true traits, no true instrument strength).
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { DEEP_LOOK } from '../../../data/v2/agendas';
import type { DeepLook, GameStateV2, Incident, TraitId } from '../types';
import { ACTS, APPARENT_NAME, type ActId } from '../../../data/v2/danger';
import { clamp01, versionById } from './common';
import { LOOK_WHY_WORD, lookDailyWork, lookOrder } from './deepLooks';
import { frameworkOf } from './framework';
import { SEVERITY_WORDS } from './safetyReadouts';
type SevWord = (typeof SEVERITY_WORDS)[number];
const sevWord = (n: number): SevWord => SEVERITY_WORDS[Math.max(0, Math.min(4, n - 1))];
const isOpen = (i: Pick<Incident, 'status'>) => i.status === 'open';

/** The act an apparent cause reads as (data ACTS names), with the trait under it. */
export function apparentAct(apparent: Incident['apparent']): { act: string; trait: string } {
  if (apparent === 'misuse') return { act: 'Misuse by people', trait: 'a user' };
  const t = TRAIT_BY_ID[apparent]?.name ?? apparent;
  return { act: ACTS[apparent as ActId]?.name ?? APPARENT_NAME[apparent] ?? t, trait: t };
}

/** Where an incident happened: AI staff work (the internal deployment) or the product's name. */
function whereOf(s: GameStateV2, inc: Incident): string {
  const d = s.player.deployments.find((x) => x.id === inc.deploymentId);
  if (!d || d.channel === 'internal') return 'AI staff work';
  return PRODUCT_DEFS[d.channel]?.name ?? d.channel;
}

/** One incident as the timeline shows it. */
export interface IncidentDot { id: string; day: number; versionId: string; model: string; apparent: Incident['apparent']; severity: Incident['severity']; word: SevWord; status: Incident['status']; open: boolean; wentPublic: boolean; where: string; picked: boolean; publicTimerDays?: number; responses: Incident['responses'] }
/** Incidents of one model and one apparent cause. */
export interface IncidentGroup {
  key: string; versionId: string; model: string; apparent: Incident['apparent']; act: string; trait: string; where: string[];
  first: number; last: number; days: number[]; total: number; open: number; wentPublic: number;
  bySeverity: { word: SevWord; n: number }[]; top: Incident['severity']; ids: string[]; picked: boolean;
}
export interface IncidentLane { apparent: Incident['apparent']; act: string; trait: string; count: number }
export interface IncidentView {
  dots: IncidentDot[]; lanes: IncidentLane[]; groups: IncidentGroup[];
  total: number; open: number; investigated: number; wentPublic: number; firstDay?: number;
  /** Framework training holds in force (since day), for the timeline mark. */
  holds: { day: number; label: string }[];
}

/** Incidents by apparent cause for the timeline and the group cards. Home: SAFETY › Incidents & cases · L1. Units: count,
 *  severity word, dates. Basis: F (day, model, severity, status, where), B (the apparent cause, a guess until a case
 *  confirms it). `picked` = the model the SAFETY picker reads. Groups: model × apparent cause, the picked model's
 *  first, then by open count; lanes by count (Unexplained last). */
export function incidentView(s: GameStateV2, pickId?: string): IncidentView {
  const incs = s.player.safety.incidents;
  const name = (id: string) => versionById(s, id)?.name ?? 'a model';
  const investigated = new Set<string>();
  for (const l of s.player.safety.looks) for (const r of l.refs) investigated.add(r);
  const dots: IncidentDot[] = incs.map((i) => ({
    id: i.id, day: i.day, versionId: i.versionId, model: name(i.versionId), apparent: i.apparent, severity: i.severity, word: sevWord(i.severity),
    status: i.status, open: isOpen(i), wentPublic: i.status === 'leaked', where: whereOf(s, i), picked: i.versionId === pickId,
    ...(i.publicTimerDays !== undefined ? { publicTimerDays: i.publicTimerDays } : {}), responses: i.responses,
  }));
  const lanesM = new Map<string, IncidentLane>();
  for (const d of dots) {
    const l = lanesM.get(d.apparent) ?? { apparent: d.apparent, ...apparentAct(d.apparent), count: 0 };
    l.count++;
    lanesM.set(d.apparent, l);
  }
  const lanes = [...lanesM.values()].sort((a, b) => b.count - a.count);
  const gm = new Map<string, IncidentGroup>();
  for (const d of dots) {
    const key = `${d.versionId}.${d.apparent}`;
    let g = gm.get(key);
    if (!g) {
      g = { key, versionId: d.versionId, model: d.model, apparent: d.apparent, ...apparentAct(d.apparent), where: [], first: d.day, last: d.day, days: [], total: 0, open: 0, wentPublic: 0, bySeverity: [], top: 1, ids: [], picked: d.picked };
      gm.set(key, g);
    }
    g.total++;
    g.ids.push(d.id);
    g.days.push(d.day);
    g.first = Math.min(g.first, d.day);
    g.last = Math.max(g.last, d.day);
    if (!g.where.includes(d.where)) g.where.push(d.where);
    if (d.wentPublic) g.wentPublic++;
    if (d.open) {
      g.open++;
      g.top = Math.max(g.top, d.severity) as Incident['severity'];
      const b = g.bySeverity.find((x) => x.word === d.word);
      if (b) b.n++; else g.bySeverity.push({ word: d.word, n: 1 });
    }
  }
  for (const g of gm.values()) g.bySeverity.sort((a, b) => SEVERITY_WORDS.indexOf(b.word) - SEVERITY_WORDS.indexOf(a.word));
  const groups = [...gm.values()].sort((a, b) => Number(b.picked) - Number(a.picked) || b.open - a.open || b.last - a.last);
  const holds = frameworkOf(s).holds.filter((h) => h.target === 'training').map((h) => ({ day: h.since, label: 'training held' }));
  return {
    dots, lanes, groups, total: dots.length, open: dots.filter((d) => d.open).length, investigated: dots.filter((d) => investigated.has(d.id)).length,
    wentPublic: dots.filter((d) => d.wentPublic).length, ...(dots.length ? { firstDay: Math.min(...dots.map((d) => d.day)) } : {}),
    holds: holds.filter((h, i) => holds.findIndex((x) => x.day === h.day) === i),
  };
}

/** The model a roll back returns to: the model's checkpoint (its parent), if the lab still holds it. Home: SAFETY ›
 *  Incidents & cases, Roll back response · L1. Basis: F. Undefined when there is no checkpoint to return to. */
export function rollbackTarget(s: GameStateV2, versionId: string): { id: string; name: string } | undefined {
  const v = versionById(s, versionId);
  const p = versionById(s, v?.parentVersionId);
  return p && p.status !== 'retired' ? { id: p.id, name: p.name } : undefined;
}

/** One deep look as SAFETY's looks list shows it (SPEC-LEVERS §4.5): model, why (its triggers in words), progress,
 *  engineers today, days left at today's pace (undefined while it waits for engineers), and the result once concluded.
 *  Basis: F (state the safety step wrote). */
export interface LookRow {
  id: string; versionId: string; model: string; traits: TraitId[]; why: string[]; depth: number; progress: number; engineers: number;
  aiShare: number; daysLeft?: number; place?: number; end?: DeepLook['end'];
}
export function lookRows(s: GameStateV2): { open: LookRow[]; done: LookRow[] } {
  const row = (l: DeepLook, place?: number): LookRow => {
    const perDay = lookDailyWork(s, l.engineers, 1);
    const left = Math.max(0, DEEP_LOOK.work * l.depth - l.work);
    return {
      id: l.id, versionId: l.versionId, model: versionById(s, l.versionId)?.name ?? 'a model', traits: l.traits, why: l.why.map((w) => LOOK_WHY_WORD[w]),
      depth: l.depth, progress: clamp01(l.work / (DEEP_LOOK.work * l.depth)), engineers: l.engineers, aiShare: l.aiShare,
      ...(l.end ? { end: l.end } : { place, ...(perDay > 1e-9 ? { daysLeft: Math.ceil(left / perDay - 1e-9) } : {}) }),
    };
  };
  return { open: lookOrder(s).map((l, i) => row(l, i + 1)), done: s.player.safety.looks.filter((l) => l.end).slice(-3).reverse().map((l) => row(l)) };
}
