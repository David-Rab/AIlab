// Tags: the one notification channel (design/ux/TAGS.md). A tag sits on one sub-tab (panel + tab) and is one of
// two kinds. NEW: a log entry the engine tagged at its call site (LogEntry.tag = a "new" type id below); it shows
// while its day is after the day the player last looked at that sub-tab (GameStateV2.tagSeen), for at most 60 days.
// NEEDS YOU: a live problem, a pure selector over visible state; it shows while the condition holds. This table is the
// only place that says what is tagged, where it shows and whether it pauses by default. UI-only: nothing here writes
// engine state except markSeen. Node scripts import this file (scripts/v2/idle.ts), so no React.
import {
  blockingCommitments, deployGate, divisionView, engine, idleChips, idleShares, idleTeams, internalVersion, isProduct,
  revenueReadout, runStall, whatWeOwe,
} from '../../../engine/v2';
import type { GameStateV2, SafetyAlertKind } from '../../../engine/v2';
import { newestCleared } from '../../../engine/v2/models/products';
import { CRITICAL_TRAITS } from '../../../data/v2/traits';
import * as F from '../fmt';
import type { GoTarget } from '../kit';
import { boardReview, runwayLive } from './selectors';

export type TagKind = 'new' | 'need';
export type Tone = 'info' | 'warn' | 'bad';
export interface TagType {
  id: string; kind: TagKind; panel: string; tab?: string;
  /** 1–3 words, the name in the pause menu and the stop flash. */
  label: string;
  /** Pauses the game by default (the player toggles each type). */
  pause: boolean;
  /** Pause-menu group: the panel's name. */
  group: string;
}

const T = (id: string, kind: TagKind, panel: string, tab: string | undefined, label: string, group: string, pause = false): TagType => ({ id, kind, panel, ...(tab ? { tab } : {}), label, pause, group });

/** Every tag type (TAGS.md §2). Panels without sub-tabs have no tab. */
export const TAG_TYPES: TagType[] = [
  T('runDone', 'new', 'models', 'versions', 'Training run finished', 'Models', true),
  T('milestone', 'new', 'models', 'versions', 'Milestone reached', 'Models', true),
  T('firstEval', 'new', 'models', 'evals', 'First eval result', 'Models', true),
  T('trainingIdle', 'need', 'blueprint', 'runs', 'Training compute idle', 'Training'),
  T('runStalled', 'need', 'blueprint', 'runs', 'Run stalled', 'Training'),
  T('researchResult', 'new', 'research', 'projects', 'Project result', 'Research'),
  T('scienceIdle', 'need', 'research', 'projects', 'Science team idle', 'Research'),
  T('productLaunched', 'new', 'products', undefined, 'Product launched', 'Products'),
  T('newerModel', 'need', 'products', undefined, 'Newer model ready', 'Products'),
  T('productsCapped', 'need', 'products', undefined, 'Products capped', 'Products'),
  T('chipsDelivered', 'new', 'compute', 'overview', 'Chips delivered', 'Compute'),
  T('siteLive', 'new', 'compute', 'overview', 'Site live', 'Compute'),
  T('chipsIdle', 'need', 'compute', 'overview', 'Delivered chips idle', 'Compute'),
  T('computeUnused', 'need', 'lab', 'board', 'Compute unused', 'Lab'),
  T('moraleLow', 'need', 'lab', 'people', 'Morale low', 'Lab'),
  T('keyFinding', 'new', 'safety', 'instruments', 'Key finding', 'Safety'),
  T('unseenTraits', 'need', 'safety', 'instruments', 'Critical traits unseen', 'Safety'),
  T('incident', 'need', 'safety', 'disclosure', 'Incident going public', 'Safety', true),
  // The safety alerts (SafetyDept.alerts, safety/alerts.ts): a decision is due; one tag type per alert kind, each on the tab where it is decided.
  T('holdTraining', 'need', 'safety', 'framework', 'Frontier training held', 'Safety', true),
  T('holdProduct', 'need', 'safety', 'framework', 'Product held', 'Safety', true),
  T('unreported', 'need', 'safety', 'disclosure', 'Report overdue soon', 'Safety', true),
  T('hiddenGoal', 'need', 'safety', 'safeguards', 'Hidden-goal evidence', 'Safety', true),
  T('copyLoose', 'need', 'safety', 'disclosure', 'Copy loose', 'Safety', true),
  T('raiseClosed', 'new', 'finance', 'cash', 'Raise closed', 'Finance'),
  T('contractSigned', 'new', 'finance', 'contracts', 'Contract signed', 'Finance'),
  T('runway', 'need', 'finance', 'cash', 'Runway tight', 'Finance', true),
  T('owe', 'need', 'finance', 'owe', 'Promise at risk', 'Finance'),
  T('boardLow', 'need', 'finance', 'owners', 'Board confidence low', 'Finance'),
  T('rivalMilestone', 'new', 'powers', undefined, 'Rival milestone', 'Powers'),
  T('newLaw', 'new', 'powers', undefined, 'New law', 'Powers'),
  T('pledge', 'need', 'powers', undefined, 'Pledge waiting', 'Powers'),
];
export const TAG_BY_ID: Record<string, TagType> = Object.fromEntries(TAG_TYPES.map((t) => [t.id, t]));
export const TAG_IDS = TAG_TYPES.map((t) => t.id);
/** The pause toggles' defaults, one per type. */
export const defaultPauseOn = (): Record<string, boolean> => Object.fromEntries(TAG_TYPES.map((t) => [t.id, t.pause]));

/** New items drop after this many days even if never seen. */
export const NEW_KEEP_DAYS = 60;

// ───────── seen watermark ─────────
/** First tab of each panel that has tabs (what is open before the player picks one). */
export const DEFAULT_TAB: Record<string, string> = { models: 'versions', blueprint: 'next', research: 'projects', lab: 'board', safety: 'overview', finance: 'cash', compute: 'overview', world: 'work' };
/** The key of a sub-tab in GameStateV2.tagSeen and in tagsBySub: "panel.tab", or just the panel when it has no tabs. */
export const subKey = (panel: string, tab?: string) => (tab ? `${panel}.${tab}` : panel);
/** The one reader of the seen watermark: the last day the player looked at the sub-tab (0 = never). */
export const seenDay = (s: GameStateV2, key: string): number => s.tagSeen?.[key] ?? 0;
/** The player is looking at the sub-tab today. */
export function markSeen(s: GameStateV2, panel: string, tab: string | undefined): void {
  (s.tagSeen ??= {})[subKey(panel, tab ?? DEFAULT_TAB[panel])] = s.time.day;
}

// ───────── items ─────────
export interface TagItem {
  type: string; kind: TagKind; panel: string; tab?: string;
  /** info for a new item; warn or bad for a need. */
  sev: Tone;
  text: string;
  /** Day a new item happened; undefined for a need (it is live today). */
  day?: number;
  /** Where the fix is (a need) or the thing is (a new item). */
  go: GoTarget; goLabel: string;
  detail?: string;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

interface NeedHit { sev: 'warn' | 'bad'; text: string; go: GoTarget; goLabel: string; detail?: string }
/** The alerts of one kind, as needs-you hits (the engine decides what is due; the text and the tab come with the alert). */
const safetyAlerts = (s: GameStateV2, kind: SafetyAlertKind): NeedHit[] => s.player.safety.alerts.filter((a) => a.kind === kind)
  .map((a) => ({ sev: a.sev, text: a.text, go: { panel: 'safety', tab: a.tab }, goLabel: tabLabel('safety', a.tab) }));

/** The needs-you rules: id → what is wrong today, or undefined. Pure over visible state (moved from the old watch.ts). */
const NEEDS: Record<string, (s: GameStateV2) => NeedHit | NeedHit[] | undefined> = {
  // Training compute no run draws (a share of all compute; with the lend policy on it goes to experiments, so it is not idle).
  trainingIdle: (s) => {
    const x = idleShares(s).training;
    return x >= 0.05 ? { sev: 'warn', text: `${F.pct(x)} of compute: training with no run`, go: { panel: 'blueprint', tab: 'next' }, goLabel: 'Next run' } : undefined;
  },
  // A running run that makes no or slowed progress today (runStall); the engineers' normal setup wait is not a stall.
  runStalled: (s) => {
    const hits = s.player.models.runs.map((r) => ({ r, why: runStall(s, r) })).filter((x) => x.why && x.why !== 'waiting for engineers');
    return hits.length ? { sev: 'warn', text: hits.length === 1 ? `${hits[0].r.name} stalled` : `${hits.length} runs stalled`, detail: hits[0].why, go: { panel: 'blueprint', tab: 'runs' }, goLabel: 'Runs' } : undefined;
  },
  scienceIdle: (s) => {
    const n = idleTeams(s).length;
    return n ? { sev: 'warn', text: `${plural(n, 'science team')} with no project`, go: { panel: 'research', tab: 'projects' }, goLabel: 'Research' } : undefined;
  },
  // A live product serves a model older than the best cleared one of its variant (the upgrade policy would move it).
  newerModel: (s) => {
    if (s.player.policies.upgradeToNewest) return undefined;
    const n = s.player.deployments.filter((d) => isProduct(d) && d.status === 'live'
      && newestCleared(s, d, (x) => deployGate(s, x, d.channel, { usagePolicy: d.usagePolicy }))).length;
    return n ? { sev: 'warn', text: n === 1 ? 'A product can run a newer model' : `${n} products can run a newer model`, go: { panel: 'products' }, goLabel: 'Products' } : undefined;
  },
  // Products capped by serving capacity (the Auto split cuts the lowest $ per H100e first).
  productsCapped: (s) => {
    const rd = revenueReadout(s);
    const n = rd.deps.filter((d) => d.bound === 'capacity').length;
    return n ? { sev: 'warn', text: `${plural(n, 'product')} capped by serving compute`, go: { panel: 'lab', anchor: 'split' }, goLabel: 'Lab' } : undefined;
  },
  chipsIdle: (s) => {
    const idle = idleChips(s);
    return idle > 0.05 * Math.max(1, s.player.computeOnline + idle) ? { sev: 'warn', text: `${F.count(idle)} H100e delivered, no free rack`, go: { panel: 'compute', tab: 'overview' }, goLabel: 'Compute' } : undefined;
  },
  // The idle line (compute set to nothing); idle training has its own tag, idle serving is headroom.
  computeUnused: (s) => {
    const x = idleShares(s).unallocated;
    return x > 0.05 ? { sev: 'warn', text: `${F.pct(x)} of compute has no use`, go: { panel: 'lab', anchor: 'split' }, goLabel: 'Lab' } : undefined;
  },
  moraleLow: (s) => (s.player.morale.overall < 40 ? { sev: 'warn', text: `Morale ${Math.round(s.player.morale.overall)}: hiring slows`, go: { panel: 'lab', tab: 'people' }, goLabel: 'People' } : undefined),
  // Critical traits the stack can no longer read at the level of the internal model.
  unseenTraits: (s) => {
    const u = engine.sightLimit(s);
    const n = CRITICAL_TRAITS.filter((t) => (u.perTrait[t] ?? 1) < 0.5).length;
    return internalVersion(s) && n ? { sev: 'warn', text: `${plural(n, 'critical trait')} unseen at your level`, go: { panel: 'research', tab: 'projects' }, goLabel: 'Research' } : undefined;
  },
  incident: (s) => {
    const inc = s.player.safety.incidents.find((i) => i.status === 'open' && i.publicTimerDays !== undefined && i.publicTimerDays <= 14);
    return inc ? { sev: 'bad', text: `Incident S${inc.severity} goes public in ${inc.publicTimerDays} d`, go: { panel: 'safety', tab: 'disclosure' }, goLabel: 'Disclosure' } : undefined;
  },
  holdTraining: (s) => safetyAlerts(s, 'holdTraining'),
  holdProduct: (s) => safetyAlerts(s, 'holdProduct'),
  unreported: (s) => safetyAlerts(s, 'unreported'),
  hiddenGoal: (s) => safetyAlerts(s, 'hiddenGoal'),
  copyLoose: (s) => safetyAlerts(s, 'copyLoose'),
  // Runway state will change at the next board review.
  runway: (s) => {
    const rl = runwayLive(s);
    return rl.flips && (rl.live === 'tight' || rl.live === 'distress')
      ? { sev: rl.live === 'distress' ? 'bad' : 'warn', text: `Runway ${rl.live}: ${F.runway(rl.rw.q)} left`, go: { panel: 'finance', anchor: 'raise' }, goLabel: 'Finance' } : undefined;
  },
  // An investor promise behind or a covenant near (What we owe).
  owe: (s) => {
    const owe = whatWeOwe(s);
    if (!owe.behind.length && !owe.near.length) return undefined;
    const cov = owe.near[0];
    return { sev: cov?.state === 'breach' ? 'bad' : 'warn', text: cov ? `${cov.label} ${cov.state === 'breach' ? 'failing' : 'near'}` : `${plural(owe.behind.length, owe.behind[0].p.by === 'parent' ? 'parent goal' : 'promise')} behind`, go: { panel: 'finance', tab: 'owe' }, goLabel: 'What we owe' };
  },
  boardLow: (s) => {
    const bc = s.player.board.confidence;
    const dv = divisionView(s);
    if (dv && bc < 40 && bc >= 35) return { sev: 'warn', text: `Parent confidence ${Math.round(bc)}: budget cut`, go: { panel: 'finance', tab: 'owners', anchor: 'board' }, goLabel: 'Parent budget' };
    if (bc >= 40) return undefined;
    return { sev: boardReview(s).live ? 'bad' : 'warn', text: `Board confidence ${Math.round(bc)}: ouster risk`, go: { panel: 'finance', anchor: 'board' }, goLabel: 'Board' };
  },
  pledge: (s) => {
    const n = blockingCommitments(s).length;
    return n ? { sev: 'warn', text: `${plural(n, 'binding pledge')} waiting`, go: { panel: 'powers' }, goLabel: 'Powers' } : undefined;
  },
};

/** Needs-you items today, worst first. `only` limits the work to some types (the pause check runs the pausing ones). */
export function needItems(s: GameStateV2, only?: (id: string) => boolean): TagItem[] {
  const out: TagItem[] = [];
  for (const t of TAG_TYPES) {
    if (t.kind !== 'need' || (only && !only(t.id))) continue;
    const r = NEEDS[t.id](s);
    for (const h of r ? [r].flat() : []) out.push({ type: t.id, kind: 'need', panel: t.panel, ...(t.tab ? { tab: t.tab } : {}), sev: h.sev, text: h.text, go: h.go, goLabel: h.goLabel, ...(h.detail ? { detail: h.detail } : {}) });
  }
  return out.sort((a, b) => (a.sev === b.sev ? 0 : a.sev === 'bad' ? -1 : 1));
}

/** New items: tagged log entries the player has not seen on their sub-tab, newest first. */
export function newItems(s: GameStateV2): TagItem[] {
  const out: TagItem[] = [];
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i];
    if (s.time.day - e.day > NEW_KEEP_DAYS) break; // the log is in day order
    const t = e.tag ? TAG_BY_ID[e.tag] : undefined;
    if (!t || t.kind !== 'new' || e.day <= seenDay(s, subKey(t.panel, t.tab))) continue;
    out.push({ type: t.id, kind: 'new', panel: t.panel, ...(t.tab ? { tab: t.tab } : {}), sev: 'info', text: F.runText(e.text), day: e.day, go: { panel: t.panel, ...(t.tab ? { tab: t.tab } : {}) }, goLabel: t.group });
  }
  return out;
}

/** Every live item: new unseen ones and needs. */
export const tagItems = (s: GameStateV2): TagItem[] => [...needItems(s), ...newItems(s)];

export interface SubTags { n: number; tone: Tone; items: TagItem[] }
const RANK: Record<Tone, number> = { info: 0, warn: 1, bad: 2 };
const worst = (a: Tone, b: Tone): Tone => (RANK[b] > RANK[a] ? b : a);

/** Items per sub-tab key ("panel.tab", the panel alone when it has no tabs); each list worst tone first, then newest. */
export function tagsBySub(s: GameStateV2): Record<string, SubTags> {
  const out: Record<string, SubTags> = {};
  for (const it of tagItems(s)) {
    const k = subKey(it.panel, it.tab);
    const g = (out[k] ??= { n: 0, tone: 'info', items: [] });
    g.n++;
    g.tone = worst(g.tone, it.sev);
    g.items.push(it);
  }
  for (const g of Object.values(out)) g.items.sort((a, b) => RANK[b.sev] - RANK[a.sev] || (b.day ?? s.time.day) - (a.day ?? s.time.day));
  return out;
}

export interface PanelTags extends SubTags {
  /** The sub-tab a click on the nav tag opens: the one holding the worst, then newest, item. */
  open: { panel: string; tab?: string };
}
/** Per panel: the sum over its sub-tabs, the worst tone, and the sub-tab to open. */
export function tagsByPanel(s: GameStateV2): Record<string, PanelTags> {
  const out: Record<string, PanelTags> = {};
  for (const g of Object.values(tagsBySub(s))) {
    const top = g.items[0];
    const p = (out[top.panel] ??= { n: 0, tone: 'info', items: [], open: { panel: top.panel, ...(top.tab ? { tab: top.tab } : {}) } });
    const better = p.n === 0 || RANK[top.sev] > RANK[p.tone];
    p.n += g.n;
    p.tone = worst(p.tone, g.tone);
    p.items.push(...g.items);
    if (better) p.open = { panel: top.panel, ...(top.tab ? { tab: top.tab } : {}) };
  }
  for (const p of Object.values(out)) p.items.sort((a, b) => RANK[b.sev] - RANK[a.sev] || (b.day ?? s.time.day) - (a.day ?? s.time.day));
  return out;
}

// ───────── labels for the hover lists ─────────
const TAB_LABEL: Record<string, string> = {
  'models.versions': 'Your models', 'models.evals': 'Evals', 'blueprint.runs': 'Runs', 'research.projects': 'Portfolio',
  'compute.overview': 'Overview', 'lab.board': 'Allocation', 'lab.people': 'Hiring & teams', 'safety.instruments': 'Instruments',
  'safety.overview': 'Overview', 'safety.alignment': 'Alignment', 'safety.safeguards': 'Safeguards', 'safety.framework': 'Framework', 'safety.disclosure': 'Disclosure', 'finance.cash': 'Cash', 'finance.contracts': 'Contracts', 'finance.owe': 'What we owe',
  'finance.owners': 'Board & owners',
};
/** The sub-tab's name as its tab shows it; a panel without tabs gives the panel's name. */
export const tabLabel = (panel: string, tab?: string): string => (tab ? TAB_LABEL[subKey(panel, tab)] ?? tab : TAG_TYPES.find((t) => t.panel === panel)?.group ?? panel);
/** The panel's name for an item (the pause-menu group). */
export const tagGroup = (it: TagItem): string => TAG_BY_ID[it.type].group;
