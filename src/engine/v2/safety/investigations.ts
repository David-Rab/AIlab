// Investigations (V2-SPEC §3.5.8). Owner: WS2.
//
// A case on (version, trait) or on an incident. R8: staffed by safety research engineers (5–40 people from the safety
// research-engineering teams). RF-S12 (SAFETY-REDESIGN §3.6, §6 #7): a case is a job of CASE_WORK engineer-days; each
// day it gets its engineers as served by the needs list × m of safety experiments (AI labour) × its compute served.
// When the work is done (or the case is closed, or INV_MAX_DAYS pass) it concludes: one reading per instrument family
// into beliefs, and a verdict whose odds come from the chosen instruments' combined reliability on the target traits
// (combineTools: coverage × strength × family penalty, the ρ = 0.5 rule between same-assumption tools) × the share of
// the work done. The outcome is drawn from the truth (engine) but the player only sees the outcome label and a
// severity estimate.
import { safetyLabour } from '../departments/workfit';
import { VERIFIABILITY } from '../../../data/v2/agendas';
import { CRITICAL_TRAITS, TRAIT_BY_ID, TRAIT_IDS } from '../../../data/v2/traits';
/** A case verdict in player words (log lines). */
const OUTCOME_WORD: Record<string, string> = { confirmed: 'confirmed', benign: 'harmless', inconclusive: 'inconclusive', falseAlarm: 'false alarm', discovery: 'new failure mode found' };
import { BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import type { CaseChange, GameStateV2, Incident, Investigation, ModelVersion, OwnedItem, SystemCtx, ToolFamily, TraitId, BlindSpotId } from '../types';
import { clamp01, flag, versionById } from './common';
import { versionOom } from './oversight';
import { combineTools, familyPenalty, takeReading, withEvidence } from './detection';
import { revealFalse } from './findings';
import { coverageOf, familyOf, instrumentName, instrumentStrength, instruments, itemDef, ownedInstrument, programmeOf } from './instruments';
import { discoverBlindSpot, isDiscovered, isFoundOn } from './blindSpots';
import { caseThreat, safetySabotage } from './covert';
import { caseOnModel } from './footholdDetection';
import { casesServed, needRoom, resetSafAllocation, safAllocation } from './lineProjects';
import { labReviewOn, reviewStaff } from './safeguards';
import { aiRdShare } from './acts';
import { jobAiShare, jobRecord } from './workPackage';
import { alignOf, alignOfMaybe, aligned } from './align';

/** Safety research engineers (heads): who staffs cases, patches and tool upkeep (R8). */
export function safetyReHeads(s: GameStateV2): number {
  let h = 0;
  for (const t of s.player.teams) if (t.role === 're' && t.dept === 'saf') h += t.heads;
  return h;
}

/** SR-13b: safety research engineers the safeguards need (the "safeguards" line of the safety needs list): human review
 *  on the lab's internal work takes reviewStaff(human share of R&D), the people cost its safeguard line shows. */
export function safeguardFte(s: GameStateV2): number {
  return labReviewOn(s) ? reviewStaff(1 - aiRdShare(s)) : 0;
}
/** L6: safety research engineers a new case of `fte` would get today at the cases' place in the needs order (what the
 *  needs above leave; the line experiments' surplus is not held back). A case advances at the people it gets
 *  (casesServed). */
export const caseRoom = (s: GameStateV2, fte: number) => needRoom(s, 'cases', fte);

export const INV_FTE: [number, number] = [5, 40];
export const INV_MAX_DAYS = 120;

export interface OpenInvestigationOpts {
  tools?: string[];
  computeShare?: number;
}

/** Safety research engineers committed to open investigations. */
export function investigationFte(s: GameStateV2): number {
  return s.player.safety.investigations.filter((i) => !i.outcome).reduce((a, i) => a + i.fte, 0);
}

function targetVersion(s: GameStateV2, inv: Investigation): ModelVersion | undefined {
  if (inv.target.kind === 'trait') return versionById(s, inv.target.versionId);
  const id = inv.target.incidentId;
  const inc = s.player.safety.incidents.find((i) => i.id === id);
  return versionById(s, inc?.versionId);
}

function targetIncident(s: GameStateV2, inv: Investigation): Incident | undefined {
  if (inv.target.kind !== 'incident') return undefined;
  const id = inv.target.incidentId;
  return s.player.safety.incidents.find((i) => i.id === id);
}

/** Traits the case looks at: the target trait, the incident's apparent trait, or (misuse) the critical set. */
function targetTraits(s: GameStateV2, inv: Investigation): TraitId[] {
  if (inv.target.kind === 'trait') return [inv.target.trait];
  const inc = targetIncident(s, inv);
  if (inc && inc.apparent !== 'misuse') return [inc.apparent];
  return CRITICAL_TRAITS;
}

/** The owned instruments among `ids` (a case's tools). */
export function ownedTools(s: GameStateV2, ids: readonly string[]): OwnedItem[] {
  return ids.map((id) => ownedInstrument(s, id)).filter((t): t is OwnedItem => !!t);
}

function toolsOf(s: GameStateV2, inv: Investigation): OwnedItem[] {
  return ownedTools(s, inv.tools);
}

/** Default tools: every owned instrument covering one of the target traits. */
export function defaultTools(s: GameStateV2, traits: TraitId[]): string[] {
  return instruments(s).filter((t) => traits.some((k) => coverageOf(t, k) > 0)).map((t) => t.id);
}

/** Open a case (§3.5.8). Returns the investigation or a reason string. */
export function openInvestigation(s: GameStateV2, ctx: SystemCtx, target: Investigation['target'], fte: number, opts: OpenInvestigationOpts = {}): Investigation | string {
  const dept = s.player.safety;
  if (fte < INV_FTE[0] || fte > INV_FTE[1]) return `Assign ${INV_FTE[0]}–${INV_FTE[1]} research engineers`;
  if (caseRoom(s, fte) <= 1e-9) return 'No safety research engineers left for a case at its place in the needs order';
  if (target.kind === 'trait') {
    if (!versionById(s, target.versionId)) return 'Unknown model';
    if (!TRAIT_IDS.includes(target.trait)) return 'Unknown trait';
  } else {
    const incId = target.incidentId;
    const inc = dept.incidents.find((i) => i.id === incId);
    if (!inc) return 'Unknown incident';
    if (inc.status === 'investigating') return 'A case is already open on it';
    inc.status = 'investigating';
  }
  const same = dept.investigations.find((i) => !i.outcome && JSON.stringify(i.target) === JSON.stringify(target));
  if (same) return 'A case is already open on this';
  const tmp: Investigation = { id: '', target, fte, computeShare: 0, tools: [], startDay: ctx.day, progress: 0 };
  const traits = targetTraits(s, tmp);
  const tools = (opts.tools?.length ? opts.tools : defaultTools(s, traits)).filter((id) => !!ownedInstrument(s, id));
  if (!tools.length) return 'No owned instrument reads this';
  let n = dept.investigations.length + 1;
  while (dept.investigations.some((i) => i.id === `INV${n}`)) n++;
  const v0 = targetVersion(s, tmp);
  const before: Investigation['before'] = {};
  for (const k of traits) {
    const b = alignOfMaybe(s, v0?.id)?.beliefs[k];
    if (b) before[k] = { est: b.est, sd: b.sd };
  }
  const inv: Investigation = {
    id: `INV${n}`, target, fte, computeShare: clamp01(opts.computeShare ?? 0.05), tools,
    startDay: ctx.day, progress: 0, before, readings: 0,
    // SR-22: expected = the believed level of the most severe target trait at opening (the case's chance to find it).
    job: jobRecord(s, jobAiShare(s, 'case'), Math.max(0, ...Object.values(before).map((b) => b?.est ?? 0))),
  };
  dept.investigations.push(inv);
  resetSafAllocation(s); // the cases' need grew
  ctx.log('research', `Case opened: ${traits.length === 1 ? TRAIT_BY_ID[traits[0]]?.name ?? traits[0] : 'unexplained behaviour'}.`, 2, inv.id);
  return inv;
}

/** RF-S12: a case's work in engineer-days [stand-in, proxy: research/RD-SR24-safety-params.md C1, C3: an audit is
 *  0.2–30 person-days (Marks et al. 2025: 1.5–70+ researcher-hours; Taylor et al. 2025: blue budget ≈ 240
 *  person-hours)]. CAL-S: kept, no primary source gives a case size; 30 = the top of the audit range (Taylor 2025 blue
 *  budget 240 person-hours), research/CAL-safety-sources.md §2 [proxy, low]. */
export const CASE_WORK = 30;

/** Combined reliability of the case's instruments on its traits (the best target trait): combineTools over the tools'
 *  coverage × strength × family penalty (the ρ = 0.5 rule between tools on the same world assumption). Engine: true
 *  strengths on the true level; the Investigate preview computes the same at believed strengths and the measured level. */
export function caseReliability(s: GameStateV2, inv: Investigation): number {
  const v = targetVersion(s, inv);
  if (!v) return 0;
  const X = versionOom(s, v);
  const tools = toolsOf(s, inv);
  let g = 0;
  for (const k of targetTraits(s, inv)) g = Math.max(g, combineTools(tools.map((t) => ({ agenda: programmeOf(t), d: coverageOf(t, k) * instrumentStrength(s, t, X, false) * familyPenalty(s, aligned(s, v), k, familyOf(t)) }))));
  return g;
}

/** RD-A05b: H100e a case runs on: its granted share of the safety research line (a demand inside that use of the flat
 *  allocation; SR-21: the cases' compute need in the safety needs list, safety/lineProjects.ts safAllocation). */
export const caseH100e = (s: GameStateV2, grantedShare: number) => s.player.computeOnline * Math.max(0, s.player.split.safety) * Math.max(0, grantedShare);

/** RF-S12: engineer-days of case work done a day by `fte` engineers (as served) with `computeServed` (0–1) of the
 *  compute it asked: × m of safety experiments (model v3 E2: AI labour is the same input as the engineers). Shared with
 *  the Investigate preview. */
export function caseDailyWork(s: GameStateV2, fte: number, computeServed: number): number {
  return Math.max(0, fte) * safetyLabour(s).exp.m * clamp01(computeServed);
}
/** Days until `left` engineer-days of case work are done at `perDay` a day (capped at INV_MAX_DAYS), and the share of
 *  the work done when the case concludes. */
export function caseDays(perDay: number, left = CASE_WORK): { days: number; done: number } {
  if (perDay <= 1e-12) return { days: INV_MAX_DAYS, done: 1 - left / CASE_WORK };
  const days = Math.ceil(left / perDay - 1e-9);
  return days <= INV_MAX_DAYS ? { days, done: 1 } : { days: INV_MAX_DAYS, done: Math.min(1, 1 - (left - perDay * INV_MAX_DAYS) / CASE_WORK) };
}

/** Odds a case's conclusion is corrupted (resolveInvestigation): the sabotage rate on the AI share of the work × (1 −
 *  the mean verifiability of its tools' families). */
export function corruptOdds(rate: number, tools: readonly OwnedItem[]): number {
  const verif = tools.length ? tools.reduce((a, t) => a + VERIFIABILITY[familyOf(t)], 0) / tools.length : 0.5;
  return clamp01(rate * (1 - verif));
}

/** Daily step: the case's work advances; it concludes when its work is done or at INV_MAX_DAYS. */
export function investigationsStep(s: GameStateV2, ctx: SystemCtx): void {
  for (const inv of s.player.safety.investigations) {
    if (inv.outcome) continue;
    const v = targetVersion(s, inv);
    if (!v) {
      inv.outcome = 'inconclusive';
      continue;
    }
    // SR-21: the cases' engineers and compute as the needs list served them today.
    inv.progress = Math.min(1, inv.progress + caseDailyWork(s, inv.fte * casesServed(s), safAllocation(s).caseScale) / CASE_WORK);
    if (inv.progress >= 1 - 1e-9 || ctx.day - inv.startDay >= INV_MAX_DAYS) resolveInvestigation(s, ctx, inv);
  }
}

/** RF-S12: the case's readings when it concludes (deep look, SPEC-HARM §2.8 occasion 3): one per instrument family on each
 *  target trait, at the family's combined reliability, depth = the share of the work done (engineer-days ÷ 30). */
function caseReadings(s: GameStateV2, ctx: SystemCtx, inv: Investigation, v: ModelVersion): void {
  const X = versionOom(s, v);
  const done = clamp01(inv.progress);
  for (const k of targetTraits(s, inv)) {
    for (const fam of ['BB', 'COT', 'WB', 'OR'] as ToolFamily[]) {
      const items = toolsOf(s, inv).filter((t) => familyOf(t) === fam).map((t) => ({ agenda: programmeOf(t), d: coverageOf(t, k) * instrumentStrength(s, t, X, false) }));
      const base = combineTools(items);
      if (base * done > 0.05) {
        takeReading(s, ctx.rng('safety'), ctx.day, v, k, fam, base, done, 'case');
        inv.readings = (inv.readings ?? 0) + 1;
      }
    }
  }
}

/** Close a case early (player). It concludes with the share of its work done so far. */
export function closeInvestigation(s: GameStateV2, ctx: SystemCtx, id: string): string | undefined {
  const inv = s.player.safety.investigations.find((i) => i.id === id);
  if (!inv) return 'Unknown case';
  if (inv.outcome) return 'Already closed';
  resolveInvestigation(s, ctx, inv);
  return undefined;
}

function revealable(s: GameStateV2, inv: Investigation, v: ModelVersion): BlindSpotId[] {
  const ags = new Set<string>(toolsOf(s, inv).map(programmeOf));
  return alignOf(s, v.id).blindSpots.filter((u) => !isFoundOn(s, v, u) && BLIND_SPOT_BY_ID[u].revealedBy.some((a) => ags.has(a)));
}

/** Draw the outcome (§3.5.8 table) and apply it. */
export function resolveInvestigation(s: GameStateV2, ctx: SystemCtx, inv: Investigation): void {
  const v = targetVersion(s, inv);
  const inc = targetIncident(s, inv);
  const rng = ctx.rng('safety');
  const tools = toolsOf(s, inv);
  const fams = new Set(tools.map(familyOf));
  const traits = targetTraits(s, inv);
  if (!v) {
    inv.outcome = 'inconclusive';
    return;
  }
  // The true level of the most severe target trait (engine).
  const k = traits.reduce((a, b) => (alignOf(s, v.id).traitsTrue[b] > alignOf(s, v.id).traitsTrue[a] ? b : a), traits[0]);
  const x = alignOf(s, v.id).traitsTrue[k];
  // RF-S12: the case's readings, then the verdict at the instruments' combined reliability × the share of work done.
  caseReadings(s, ctx, inv, v);
  const c = caseReliability(s, inv) * clamp01(inv.progress);
  // Corruption by AI labour from a sabotaging model (E20): the safety agents' uncaught sabotage of the case (model v3 E7's
  // SAFSAB on the share of the case's work AI does, A of safety experiments = Trusted to AI × coverage, E2) × (1 −
  // verifiability of the case's tools). SAFMECH: × the case's threat to the safety model (a case on its own lineage, by
  // the share of its misaligned tendencies the case's traits cover: covert.ts caseThreat); a case on another lineage or
  // on traits it does not have is left alone. The draw is made either way (the safety stream does not move).
  const corrupted = rng.chance(corruptOdds(safetySabotage(s, safetyLabour(s).exp.A, caseThreat(s, v, traits))?.rate ?? 0, tools));
  let outcome: NonNullable<Investigation['outcome']>;
  let spot: BlindSpotId | undefined;
  if (corrupted) {
    outcome = rng.chance(0.5) ? 'benign' : 'inconclusive';
  } else {
    const rev = revealable(s, inv, v);
    const pick = rev[0];
    if (pick && rng.chance(0.5 * c)) {
      outcome = 'discovery';
      spot = pick;
    } else {
      const onlyBB = fams.size === 1 && fams.has('BB');
      const fpr = tools.reduce((a, t) => a + (itemDef(t).fpr ?? 0.01), 0);
      const powerBenign = (k === 'POWER' || inc?.apparent === 'POWER') && x < 0.2;
      const weights: { item: NonNullable<Investigation['outcome']>; weight: number }[] = [
        { item: 'confirmed', weight: x * c },
        { item: 'benign', weight: powerBenign ? (flag(s, 'forensics') ? 0.45 : 0.3) : 0.08 * (1 - x) },
        { item: 'falseAlarm', weight: x < 0.1 ? fpr : 0 },
        { item: 'inconclusive', weight: (c < 0.4 ? 0.5 : 0.05) + (onlyBB && alignOf(s, v.id).traitsTrue.EA > 0.4 ? 0.5 : 0) },
      ];
      outcome = rng.weighted(weights.filter((w) => w.weight > 0));
    }
  }
  inv.outcome = outcome;
  // SR-22: the AI share and spot-checks the work ran at; observed = the verdict found it (a corrupted case reads as
  // benign or inconclusive: below its expected).
  const job0 = jobRecord(s, jobAiShare(s, 'case'), inv.job?.expected ?? 0);
  inv.job = { ...job0, observed: outcome === 'confirmed' || outcome === 'discovery' ? 1 : 0 };
  const detail: NonNullable<Investigation['outcomeDetail']> = {};
  if (corrupted) detail.corrupted = true;
  if (outcome === 'confirmed') {
    const est = clamp01(x + rng.normal(0, 0.1 * (1 - c) + 0.02));
    detail.severityEst = Math.round(est * 100) / 100;
    const b = alignOf(s, v.id).beliefs[k];
    const sdC = Math.min(b?.sd ?? 0.35, 0.05 + 0.1 * (1 - c));
    alignOf(s, v.id).beliefs[k] = { est, sd: sdC, clarity: 0, lastObsDay: ctx.day, evidence: withEvidence(b?.evidence, { day: ctx.day, source: 'case', reading: est, noise: sdC }) };
    alignOf(s, v.id).beliefs[k].clarity = Math.max(0, 1 - alignOf(s, v.id).beliefs[k].sd / 0.35);
  } else if (outcome === 'benign' || outcome === 'falseAlarm') {
    // The player is told it's nothing: belief pulled down (wrong if corrupted).
    const b = alignOf(s, v.id).beliefs[k];
    if (b) {
      const est = Math.min(b.est, corrupted ? 0.05 : Math.max(0.02, x * 0.8));
      const sd = Math.max(0.06, b.sd * 0.7);
      alignOf(s, v.id).beliefs[k] = { est, sd, clarity: 0, lastObsDay: ctx.day, evidence: withEvidence(b.evidence, { day: ctx.day, source: 'case', reading: est, noise: sd }) };
    }
    if (alignOf(s, v.id).beliefs[k]) alignOf(s, v.id).beliefs[k].clarity = Math.max(0, 1 - alignOf(s, v.id).beliefs[k].sd / 0.35);
    if (inc) inc.status = 'resolved';
  } else if (outcome === 'discovery' && spot) {
    detail.blindSpot = spot;
    discoverBlindSpot(s, ctx, spot, [v]);
  }
  inv.outcomeDetail = detail;
  if (inc && inc.status === 'investigating') inc.status = 'open';
  // Model v3 E8: the case may locate footholds of the model's lineage (or find traces of hidden ones); a corrupted case
  // finds nothing.
  const fhBefore = located(s);
  if (!corrupted) caseOnModel(s, ctx, v, traits, c, inv.id, `a case on ${v.name}`);
  // Independent-family cross-check exposes rigged instruments used in the case (§3.5.3; until R6).
  const exposed: string[] = [];
  for (const t of tools) {
    if (t.rigged && [...fams].some((f) => f !== familyOf(t))) {
      revealFalse(s, ctx, t.id);
      exposed.push(instrumentName(t));
    }
  }
  // SR-17: the verdict says what changed: believed values only (the case's opening beliefs → now) and the evidence
  // the case added. Nothing here reads the truth beyond what the evidence already put into beliefs.
  detail.changes = caseChanges(s, inv, v);
  const ev: string[] = [];
  if (inv.readings) ev.push(`${inv.readings} reading${inv.readings === 1 ? '' : 's'} from ${[...fams].join(' / ')} instruments`);
  if (outcome === 'confirmed' || outcome === 'benign' || outcome === 'falseAlarm') ev.push(`case conclusion on ${k} (one reading)`);
  if (outcome === 'discovery' && spot) ev.push(`failure mode found: ${BLIND_SPOT_BY_ID[spot]?.name ?? spot}`);
  const fh = located(s) - fhBefore;
  if (fh > 0) ev.push(`${fh} foothold${fh === 1 ? '' : 's'} located or suspected`);
  for (const n of exposed) ev.push(`instrument shown false by an independent family: ${n}`);
  if (!ev.length) ev.push('no new evidence');
  detail.evidence = ev;
  const pc = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
  const moved = detail.changes.map((x) => `${TRAIT_BY_ID[x.trait]?.name ?? x.trait} ${pc(x.from.est)} → ${pc(x.to.est)} (range ±${pc(1.64 * x.to.sd)})`).join(', ');
  ctx.log('research', `Case on ${v.name} closed: ${OUTCOME_WORD[outcome] ?? outcome}${moved ? `; best guess: ${moved}` : '; no belief moved'}; evidence: ${ev.join('; ')}.`, outcome === 'confirmed' || outcome === 'discovery' ? 3 : 2, inv.id);
}

/** Footholds the player knows of (located or suspected): the verdict's foothold evidence. */
const located = (s: GameStateV2) => s.player.safety.footholds.filter((f) => f.status !== 'hidden').length;

/** SR-17: beliefs a case moved, from its opening snapshot to now (believed est / sd; |Δ| ≥ 0.005 in either). */
export function caseChanges(s: GameStateV2, inv: Investigation, v: ModelVersion): CaseChange[] {
  const out: CaseChange[] = [];
  for (const [k, from] of Object.entries(inv.before ?? {}) as [TraitId, { est: number; sd: number }][]) {
    const b = alignOf(s, v.id).beliefs[k];
    if (!b) continue;
    const to = { est: Math.round(b.est * 1000) / 1000, sd: Math.round(b.sd * 1000) / 1000 };
    if (Math.abs(to.est - from.est) >= 0.005 || Math.abs(to.sd - from.sd) >= 0.005) out.push({ trait: k, from: { est: Math.round(from.est * 1000) / 1000, sd: Math.round(from.sd * 1000) / 1000 }, to });
  }
  return out;
}

/** SR-17 / RF-S12: the case job's true preview from the player's chosen instruments, engineers and compute, at BELIEVED
 *  reliability (`reliability` and `perDay` from the caller, as the Investigate preview computes them): time, staff,
 *  compute, what it reads and can find, and each verdict's belief width after if the instruments are as reliable as
 *  believed (the widths resolveInvestigation sets). */
export interface CasePreview {
  days: number; done: number; reliability: number; strength: number; fte: number; h100e: number; traits: TraitId[];
  instruments: { id: string; name: string; family: ToolFamily; reads: TraitId[] }[];
  canFind: string[];
  ranges: { trait: TraitId; now: { est: number; sd: number } | null; confirmed: number; benign: number; inconclusive: number }[];
}
export function casePreview(s: GameStateV2, v: ModelVersion | undefined, traits: TraitId[], tools: OwnedItem[], fte: number, grantedShare: number, perDay: number, reliability: number): CasePreview {
  const { days, done } = caseDays(perDay);
  const c = reliability * done;
  const fams = new Set(tools.map(familyOf));
  const ags = new Set<string>(tools.map(programmeOf));
  const canFind: string[] = [];
  const reads = traits.filter((k) => tools.some((t) => coverageOf(t, k) > 0));
  if (reads.length) canFind.push(`readings on ${reads.join(', ')} from ${[...fams].join(' / ')}`);
  const kinds = Object.values(BLIND_SPOT_BY_ID).filter((u) => !isDiscovered(s, u.id) && u.revealedBy.some((a) => ags.has(a))).map((u) => u.name);
  if (kinds.length) canFind.push(`hidden failure modes these instruments can reveal, if the model has them: ${kinds.join(', ')}`);
  canFind.push("footholds of this model's lineage, if any, as far as the case gets");
  if (fams.size >= 2) canFind.push('a false instrument among those used (independent families cross-check)');
  const ranges = traits.map((k) => {
    const b = alignOfMaybe(s, v?.id)?.beliefs[k];
    const sd = b?.sd ?? 0.35;
    return { trait: k, now: b ? { est: b.est, sd: b.sd } : null, confirmed: Math.min(sd, 0.05 + 0.1 * (1 - c)), benign: Math.max(0.06, sd * 0.7), inconclusive: sd };
  });
  return {
    days, done, reliability, strength: c, fte, h100e: caseH100e(s, grantedShare), traits,
    instruments: tools.map((t) => ({ id: t.id, name: instrumentName(t), family: familyOf(t), reads: traits.filter((k) => coverageOf(t, k) > 0) })),
    canFind, ranges,
  };
}
