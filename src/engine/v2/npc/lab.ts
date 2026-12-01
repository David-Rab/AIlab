// N2b-1 (design/npc/NPC-LABS.md §3, §4): an NPC lab's capability core. Every non-player lab (the US labs of the
// Realistic cast and China's lab) is one simple shape: a kind (data/v2/npcLabs.ts KINDS), a start state (REALISTIC_CAST)
// and a lag d (days behind the reference frontier G_ref, npc/reference.ts) that relaxes to its target:
//   dd/dt = (d* − d) / τ_D,  τ_D = DIFFUSION_TAU_DAYS
//   d* = d₀ + compute shortfall in days: max(0, log10(cPlan / C)) ÷ today's reference slope (OOM a day)
//   internal model G = G_ref(t − d − npcTrainDays);  public model = the internal one a release lag ago, refreshed every
//   RELEASE_CADENCE_DAYS (the labs' release days staggered by cast order).
// The outward contract (Appendix A: core, internal, publicModel, lineup, tools, finance, ...) is kept.
import { kindOf } from '../../../data/v2/starts';
import { KINDS, REALISTIC_CAST, RELEASE_CADENCE_DAYS, type NpcCastEntry, type NpcKindId, type Personality } from '../../../data/v2/npcLabs';
import { DIFFUSION_TAU_DAYS } from '../../../data/v2/calibration';
import { SERIES_ANCHOR } from '../../../data/v2/timelineSeries';
import { CHINA_POSTURE_BASE, KIND_CLAUSE, KIND_POSTURES } from '../../../data/v2/postures';
import { PRE_GAME_G_PER_YEAR, REFERENCE_BASE } from '../../../data/v2/runDesign';
import { flopOfDesign } from '../models/effective';
import { clockOfG, refGAt, refYear } from './reference';
import { gV0 } from '../models/capability';
import { baseParams, setModelG } from './model';
import { seedRivalLineup } from './market';
import { referenceProfileModel } from '../departments/workfit';
import { normalizeSplit, shareRefAt } from '../departments/split';
import { refreshPublic } from './public';
import { initialSecurity } from '../security/security';
import { frontierFlop, hRef } from '../production/ces';
import { RIVAL_GROWTH } from '../compute/market';
import { decimalYear, quarterIndex } from '../core/time';
import type { GameStateV2, SetupV2, LabId, NpcLabState, RivalLab, SafetyPosture, SimpleModel, StaffByRole } from '../types';


// ───────────────────────────── parameters (N2b-1; new, listed in design/archive/npc/N2b1-RESULT.md) ─────────────────────────────

/** Days per month for the cast's lags in months (d₀ = 30.4 × months behind the leader) [D]. */
export const DAYS_PER_MONTH = 30.4;
/** Floor of the reference slope (OOM a year) the shortfall converts at: the reference is flat after the run's last
 *  point (and dips in 3 of 869 runs); a lag there moves nothing [D]. */
export const SLOPE_FLOOR_PER_YEAR = 0.01;
/** Window of the reference slope (years): one grid step of the series (data/v2/timelineSeries.ts SERIES_STEP). */
export const SLOPE_WINDOW_YEARS = 0.1;
/** Training time of a model (days): how far the leader's start model V0 sits behind the reference path at day 0, (day-0 year − the clock year at which
 *  the path reaches G(V0)) × 365.25 (≈ 136 d in the central world; the same number as the reference base run's days, B0 started day −256 and finished −120,
 *  data/v2/calibration.ts). Settled principle (designer 2026-11-28, design/BAL-TASKS.md): every model is a snapshot of the continuous frontier path
 *  (today's recipe on today's compute) from when its training started, so it trails the path by its training time; the start shows that trail, so it is
 *  the one training time of the game. Derived purely from the start state (G(V0), the drawn run, the start date), the same all game: no stored value, no
 *  new number. A lab's KNOW-HOW (npc/shocks.ts npcKnowhow, the recipe) is not a model and stays at the lag position. */
export function npcTrainDays(s: Pick<GameStateV2, 'setup' | 'hidden' | 'time'>): number {
  const yr0 = decimalYear({ time: { day: 0, startDate: s.time.startDate } } as GameStateV2);
  return (yr0 - clockOfGAt(s, gV0(s.hidden.timeline))) * 365.25;
}
/** Year on the reference clock of a model made by a lab with lag `d` days (plus `extra` days, a release lag): its lag position less the training time. */
export const npcModelYear = (s: GameStateV2, d: number, extra = 0) => refYear(s) - (d + npcTrainDays(s) + extra) / 365.25;

/** Capabilities staff per H100e: the leader's day-0 2,050 capabilities staff per 1e6 H100e (data/v2/calibration.ts
 *  H_REF_BASE, DAY0_REF) [D: one typical ratio, NPC-LABS Appendix A "staff from compute × one typical ratio"]. */
export const STAFF_PER_H100E = 2050 / 1e6;

/** The reference start base's FLOP (B0): the training FLOP of the player's start model V0, the anchor of an NPC model's size (npcModelFlop). */
const B0_FLOP = flopOfDesign(REFERENCE_BASE);

// ───────────────────────────── the reference frontier, extended ─────────────────────────────

/** The inverse of refGAt: the earliest clock year the reference reaches G (Infinity: never on this run). */
export function clockOfGAt(s: Pick<GameStateV2, 'setup' | 'hidden'>, G: number): number {
  const a = refGAt(s, SERIES_ANCHOR);
  if (G <= a) return SERIES_ANCHOR - (a - G) / PRE_GAME_G_PER_YEAR;
  return clockOfG(s, G) ?? SERIES_ANCHOR + (G - a) / PRE_GAME_G_PER_YEAR;
}
/** Today's reference slope, OOM a day: over the last SLOPE_WINDOW_YEARS, floored at SLOPE_FLOOR_PER_YEAR. */
export function refSlopePerDay(s: Pick<GameStateV2, 'setup' | 'hidden'>, y: number): number {
  const perYear = (refGAt(s, y) - refGAt(s, y - SLOPE_WINDOW_YEARS)) / SLOPE_WINDOW_YEARS;
  return Math.max(SLOPE_FLOOR_PER_YEAR, perYear) / 365.25;
}

// ───────────────────────────── the rules ─────────────────────────────

/** How hard the lab races under pressure (its race response): the poaching edge of the risk map and E16 read it (the old poach-aggression meter is gone). */
export const raceResponseOf = (r: Pick<RivalLab, 'npc'>) => persOf(r.npc).raceResponse;
/** The lab's seven values: its kind's, or the player's adjusted set (setup.cast, NpcLabState.p). */
export const persOf = (n: Pick<NpcLabState, 'kind' | 'pers'>): Personality => n.pers ?? KINDS[n.kind];
/** The compute the lab planned to have online today: its start compute grown at its appetite, a step each quarter (its
 *  chip orders are placed and delivered quarterly, compute/market.ts). The step counts from the day after a quarter
 *  starts: the quarter's deliveries clear (marketQ, order 400) after the NPC labs' day (rivalsChina, order 100). */
export function cPlan(s: GameStateV2, r: RivalLab): number {
  const n = r.npc;
  return n.c0 * Math.pow(RIVAL_GROWTH, Math.max(0, quarterIndex(s.time.startDate, s.time.day - 1)) / 4);
}
/** The compute the lab plans to have online `ahead` quarters from the current quarter (orders are sized from it). */
export const cPlanQ = (s: GameStateV2, r: RivalLab, ahead: number) => r.npc.c0 * Math.pow(RIVAL_GROWTH, (quarterIndex(s.time.startDate, s.time.day) + ahead) / 4);
/** Compute shortfall (OOM ≥ 0) and the target lag d* = d₀ + shortfall ÷ today's reference slope (days). */
export function npcTarget(s: GameStateV2, r: RivalLab): { short: number; slope: number; dStar: number } {
  const n = r.npc;
  const slope = refSlopePerDay(s, refYear(s));
  const C = Math.max(1, r.core.computeOnline);
  const short = Math.max(0, Math.log10(cPlan(s, r) / C));
  return { short, slope, dStar: n.d0 + short / slope };
}
/** G of the lab's internal model today. */
export const npcG = (s: GameStateV2, r: RivalLab) => refGAt(s, npcModelYear(s, r.npc.d));
/** G of the internal model as it stood one release lag ago: its daily history (NpcLabState.hist); before the history
 *  is that long (the first weeks), the reference a release lag further back at today's lag. */
export function npcPublicG(s: GameStateV2, r: RivalLab): number {
  const n = r.npc;
  const L = persOf(n).releaseLagDays;
  return n.hist.length > L ? n.hist[n.hist.length - 1 - L] : refGAt(s, npcModelYear(s, n.d, L));
}
/** Training FLOP of an NPC model of capability G, one rule for every lab (B6; MARKET-V4 "Prices"): the size the frontier run had
 *  on the reference path when the path reached G. A model of capability G is a snapshot of the continuous frontier (the settled
 *  principle above), so it is as big as the reference lab's base run (frontierFlop: the reference compute × its run share) at the
 *  clock year the reference reaches G, anchored so the player's start model V0 (G(V0), B0's FLOP) is its own size. The
 *  lab's own compute plays no part: it sets the lag (npcTarget) and the serving capacity (revenue.ts sellerServing), so a lab
 *  with a quarter of the leader's compute is behind in time or short of serving, not small and near the frontier at once.
 *  Its size is baseParams (paramsForFlop), its serving cost per token the one chain of the player's models (fptOfParams). */
export function npcModelFlop(s: Pick<GameStateV2, 'setup' | 'hidden'>, G: number): number {
  const w = s.hidden.timeline;
  return (B0_FLOP * frontierFlop(w, clockOfGAt(s, G))) / frontierFlop(w, clockOfGAt(s, gV0(w)));
}

/** Set a model to capability G: the reference-profile build (as milestones read a model known by G), domains, level, FLOP,
 *  size and FLOP per token (setModelG), the size from G alone (npcModelFlop). */
export function setNpcModel(s: Pick<GameStateV2, 'setup' | 'hidden'>, m: SimpleModel, G: number) {
  const flop = npcModelFlop(s, G);
  m.build = referenceProfileModel(G, flop).build;
  setModelG(s.hidden.timeline, m, G, { flop, params: baseParams(flop) });
}

/** The release days: phase + k × RELEASE_CADENCE_DAYS. */
export const isReleaseDay = (n: NpcLabState, day: number) => day >= n.phase && (day - n.phase) % RELEASE_CADENCE_DAYS === 0;
export const lastReleaseDay = (n: NpcLabState, day: number) => n.phase + Math.floor((day - n.phase) / RELEASE_CADENCE_DAYS) * RELEASE_CADENCE_DAYS;

/** Whether the lab's release today is open weights (the kind's openness rule; 'partial' opens the model it replaces).
 *  'chinaRung': open while China's tension (world/chinagov.ts) is below the rule's rung. */
export function opensRelease(s: GameStateV2, n: Pick<NpcLabState, 'kind' | 'pers'>): boolean {
  const o = persOf(n).openness;
  return o.mode === 'open' || (o.mode === 'chinaRung' && s.chinagov.tension < o.belowRung);
}

/** One NPC lab's capability day: the lag relaxes to its target, the internal model follows G_ref(t − d); on a release day
 *  the public model is replaced. Returns the public model replaced (`prev`) when it released today. */
export function npcCapabilityDay(s: GameStateV2, r: RivalLab, day: number): { released: boolean; prev?: SimpleModel } {
  const n = r.npc;
  const t = npcTarget(s, r);
  n.short = t.short;
  n.slope = t.slope;
  n.dStar = t.dStar;
  n.d = t.dStar + (n.d - t.dStar) * Math.exp(-1 / DIFFUSION_TAU_DAYS);
  setNpcModel(s, r.internal, npcG(s, r));
  n.hist.push(r.internal.G);
  if (n.hist.length > persOf(n).releaseLagDays + 1) n.hist.shift();
  let out: { released: boolean; prev?: SimpleModel } = { released: false };
  if (isReleaseDay(n, day)) {
    const prev = r.publicModel;
    n.rel++;
    const pub: SimpleModel = {
      ...r.internal, id: `${r.core.id}-v${n.rel}`, name: `${n.family}-${n.rel}`, day,
      isPublic: true, openWeights: opensRelease(s, n),
    };
    setNpcModel(s, pub, npcPublicG(s, r));
    r.publicModel = pub;
    r.internal = { ...r.internal, id: `${r.core.id}-v${n.rel + 1}i`, name: `${n.family}-${n.rel + 1}`, day };
    out = { released: true, prev };
  }
  refreshPublic(s, r); // N9: the values due today (a release, a quarter) are reported
  return out;
}

// ───────────────────────────── start state (Realistic cast) ─────────────────────────────

/** Posture of a kind (the readers of SafetyPosture: postureOf, intel, index): the kind's table (data/v2/postures.ts) with safety
 *  investment = the kind's safety emphasis and race relaxation = its race response (NPC-LABS §4). */
export function postureOfKind(kind: NpcKindId, base: SafetyPosture = KIND_POSTURES[kind as Exclude<NpcKindId, 'china'>] ?? CHINA_POSTURE_BASE, k: Personality = KINDS[kind]): SafetyPosture {
  return { ...base, safetyInvestment: k.safetyEmphasis, raceRelaxation: k.raceResponse };
}

/** Start finance by archetype (cash; revenue, valuation and raised when the cast has none): actors/rivals.ts FIN. */
type Fin = { cash: number; revenueRun: number; valuation: number; raised: number };

/** The realistic cast's entry for a kind (every kind in it is always present). */
function realisticEntry(kind: NpcKindId): NpcCastEntry {
  const e = REALISTIC_CAST.find((x) => x.kind === kind);
  if (!e) throw new Error(`the realistic cast has no ${kind} lab`);
  return e;
}

/** Lag (days) of a cast entry at the start, the leader 0. A lab with a measured public lag has 30.4 days a month of (its lag - the
 *  leader's). A lab with none (the upstart: no public model) has the lag its compute implies, the rule npcTarget uses for a shortfall:
 *  its start compute's shortfall against the leader's, in OOM (0 if it has as much), divided by `slopePerDay` (the reference's
 *  OOM a day). An explicit `startLagMonths` (a lab the player set up) is that many months. */
export function startLagDays(e: NpcCastEntry, slopePerDay: number): number {
  if (e.kind === 'leader') return 0;
  const { publicLagMonths: pub, startLagMonths: set } = e.start;
  if (pub !== null) return DAYS_PER_MONTH * Math.max(0, pub - (realisticEntry('leader').start.publicLagMonths ?? 0));
  if (set !== undefined) return DAYS_PER_MONTH * set;
  const leaderC = realisticEntry('leader').start.computeH100e;
  return Math.max(0, Math.log10(leaderC / e.start.computeH100e)) / slopePerDay;
}

/** Build an NPC lab from a cast entry at day 0. `i`/`n`: its place among the NPC labs (release days staggered evenly over
 *  one cadence). `C0`: its start compute. */
export function initialNpcLab(s: Pick<GameStateV2, 'setup' | 'hidden' | 'time'>, e: NpcCastEntry, i: number, n: number, C0: number, fin: Fin, p?: Personality): RivalLab {
  const h = s.hidden;
  const w = h.timeline;
  const kind = e.kind;
  const k = p ?? KINDS[kind];
  const china = kind === 'china';
  const id: LabId = china ? 'china' : e.id;
  const posture = china ? h.chinaPosture : postureOfKind(kind, undefined, k);
  const yr0 = decimalYear({ time: { day: 0, startDate: s.time.startDate } } as GameStateV2);
  const d0 = startLagDays(e, refSlopePerDay(s, yr0));
  const trainDays = npcTrainDays(s);
  const phase = 1 + Math.floor((RELEASE_CADENCE_DAYS * i) / Math.max(1, n));
  const npc: NpcLabState = { kind, family: e.family, d: d0, d0, c0: C0, phase, rel: 1, ...(p ? { pers: p } : {}), ...(e.owner ? { owner: e.owner } : {}), ...(e.backers ? { backers: { ...e.backers } } : {}), dStar: d0, short: 0, slope: refSlopePerDay(s, yr0), hist: [], m: 0, p: 0 };
  const blank = (mid: string, name: string, day: number, isPublic: boolean): SimpleModel => ({
    id: mid, name, day, G: 0, Lg: 0, domains: {} as SimpleModel['domains'], isPublic, openWeights: false,
  });
  const internal = blank(`${id}-v2i`, `${e.family}-2`, phase - RELEASE_CADENCE_DAYS, false);
  setNpcModel(s, internal, refGAt(s, yr0 - (d0 + trainDays) / 365.25));
  // The public model at the start: the internal one a release lag ago (none for a lab without a public model: the upstart).
  let publicModel: SimpleModel | undefined;
  if (e.start.publicLagMonths !== null) {
    publicModel = blank(`${id}-v1`, `${e.family}-1`, phase - RELEASE_CADENCE_DAYS, true);
    setNpcModel(s, publicModel, refGAt(s, yr0 - (d0 + trainDays + k.releaseLagDays) / 365.25));
    publicModel.openWeights = k.openness.mode === 'open' || k.openness.mode === 'chinaRung';
  } else npc.rel = 0;
  if (npc.rel === 0) Object.assign(internal, { id: `${id}-v1i`, name: `${e.family}-1` });
  // The internal model's history over the last release lag (the reference at its start lag, less the training time, before day 0).
  for (let j = k.releaseLagDays; j >= 0; j--) npc.hist.push(refGAt(s, yr0 - (d0 + trainDays + j) / 365.25));
  const cap = Math.round(C0 * STAFF_PER_H100E);
  const staff: StaffByRole = { cap, saf: Math.round(cap * 0.15 * posture.safetyInvestment + 10) };
  const lab: RivalLab = {
    core: {
      id, name: e.name, kind: china ? 'china' : 'rival', status: 'active',
      computeOnline: C0,
      split: normalizeSplit({ ...shareRefAt(2025.5), safety: posture.safetyInvestment * 0.15 }),
      staff,
      security: initialSecurity(staff, china ? 2.0 : 2.2),
      milestoneDays: {},
    },
    npc,
    internal,
    ...(publicModel ? { publicModel } : {}),
    tools: [...e.start.tools],
    finance: {
      cash: fin.cash, revenueRun: e.start.revenueRunB ?? fin.revenueRun, valuation: china ? 0 : (e.start.valuationB ?? 0), raised: china ? 0 : (e.start.equityRaisedB ?? 0),
      commitments: china ? 0 : fin.cash * 2, distress: false,
    },
    visible: { clauseType: china ? 'state' : KIND_CLAUSE[kind as Exclude<NpcKindId, 'china'>], testers: !china && posture.externalAccess > 0.4 ? ['evalGov', 'evalIndep'] : [] },
    intel: { knownIncidents: [] },
    pressure: 0,
    pressureDays: 0,
  };
  refreshPublic(s, lab); // the first public values (N9)
  seedRivalLineup(w, lab); // the public model's students, made before the game began (RD-P02)
  return lab;
}

/** The US NPC labs of the Realistic cast for a game: every cast entry but China's, without the NPC lab the player's kind
 *  replaces (LabKindDef.replacesNpc: the player takes its place; a custom kind replaces none). */
export const usCast = (replaces: NpcKindId | undefined) => REALISTIC_CAST.filter((e) => e.kind !== 'china' && e.kind !== replaces);

/** Roman suffix of the n-th lab of a kind (n >= 2): "II", "III", ... */
const ROMAN = ['', '', 'II', 'III', 'IV', 'V', 'VI'];
/** One US NPC lab to build: its cast entry (a custom lab's: the kind's entry with the chosen lag, its own id, name and
 *  family) and its adjusted seven values (only when the player changed any). */
export interface CastLab { e: NpcCastEntry; p?: Personality }
/** The US NPC labs a game starts with (NPC-LABS §10): 'realistic' is the cast (usCast); a custom list is one lab per
 *  item: the kind's cast entry (compute, money, tools, staff: one typical start per kind) with the item's start lag, and
 *  the item's overrides on the kind's seven values. Names: the first lab of a kind keeps the kind's invented name and
 *  family; the n-th later one adds a Roman numeral ("Lanternworks II" / "Ouvril II", id "lanternworks2"). The
 *  NPC lab of the player's kind is left out (the player takes its place). */
export function castOf(setup: Pick<SetupV2, 'cast' | 'labKind' | 'custom'>): CastLab[] {
  const replaces = kindOf({ setup }).replacesNpc;
  if (!setup.cast || setup.cast === 'realistic') return usCast(replaces).map((e) => ({ e }));
  const seen: Partial<Record<NpcKindId, number>> = {};
  const out: CastLab[] = [];
  for (const c of setup.cast) {
    if (c.kind === 'china' || c.kind === replaces) continue;
    const base = realisticEntry(c.kind);
    const nth = (seen[c.kind] = (seen[c.kind] ?? 0) + 1);
    const m = Math.max(0, Math.min(36, c.lagMonths));
    const sfx = nth > 1 ? ' ' + (ROMAN[nth] ?? String(nth)) : '';
    // `backers` present: the item sets its own ties (an absent owner means none); absent: the kind's (the cast entry's).
    const owner = c.backers ? c.owner : c.owner ?? base.owner;
    const backers = c.backers ?? base.backers;
    const e: NpcCastEntry = {
      ...base, id: nth > 1 ? base.id + nth : base.id, name: base.name + sfx, family: base.family + sfx,
      start: { ...base.start, ...(base.start.publicLagMonths === null ? { startLagMonths: m } : { publicLagMonths: m }) },
      owner, backers: backers && Object.keys(backers).length ? { ...backers } : undefined,
    };
    // An owner pays the bills (funding follows it); a lab with its own ties and no owner raises its own money.
    const funding = owner ? 'parent' : c.backers ? 'private' : KINDS[c.kind].funding;
    const p = c.personality || funding !== KINDS[c.kind].funding ? { ...KINDS[c.kind], ...c.personality, funding } : undefined;
    out.push({ e, ...(p ? { p } : {}) });
  }
  return out;
}
export const chinaCast = () => realisticEntry('china');

/** Split of a non-player lab's compute: the shares track shareRef(t), keeping the lab's own safety share (set from its posture). */
export function labReferenceSplit(s: GameStateV2, r: RivalLab): void {
  const ref = shareRefAt(decimalYear(s));
  const keep = r.core.split.safety;
  const rest = 1 - ref.safety;
  const sp = { ...ref, safety: r.core.split.safety };
  for (const k of ['training', 'experiments', 'routine', 'frontier', 'synthetic', 'serving'] as const) sp[k] = (ref[k] / rest) * (1 - keep);
  r.core.split = normalizeSplit(sp);
}

/** Capabilities staff of a non-player lab grow with the reference headcount path (keeps h constant). */
export function growLabStaff(s: GameStateV2, r: RivalLab): void {
  const yr = decimalYear(s);
  r.core.staff.cap *= hRef(yr) / hRef(yr - 1 / 365);
}
