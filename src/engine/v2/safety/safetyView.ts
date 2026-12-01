// The truth view and the belief view of the safety machine (SPEC-HARM 2.4, task H3). Output only: no state changes, no RNG.
//
// A view is the only place hidden or believed values are read. Both implement ONE interface; the stop function
// (stop.ts), the covert terms (covert.ts), the act table, the danger view, the loss-of-control risk and the control
// readouts take a `SafetyView` and never know which they have:
//   TRUTH   true traits and domain levels, true tool strengths, legibility and masks, true labour, every foothold
//           (engine rolls, end check)
//   BELIEF  belief estimates (with their 90% band), measured levels, believed tool strengths, legibility and masks (the
//           player's own training record), measured labour, the footholds the lab knows of at typical size plus the
//           unfound allowance (the believed table's expected unstopped backdoors and hidden compute over one year)
// Same in both (the player sees them): the deployments, the watched shares, the staffing, the restraint, the usage.
// scripts/v2/viewLeak.ts: perturbing every hidden value must leave BELIEF, the believed act table and the risk unchanged,
// and must change TRUTH.
import { ACTS, CONTROL, FOOTHOLD } from '../../../data/v2/danger';
import { computeOnlineOf } from '../compute/power';
import { internalFleets } from '../departments/agents';
import { believedRdShare, measuredLabour, workContext, type CapSlot } from '../departments/workfit';
import { measuredDomainOf, measuredLOf } from '../models/labs';
import type { Deployment, DomainId, Foothold, GameStateV2, ModelVersion, TraitId } from '../types';
import { alignOf, aligned } from './align';
import { clamp01, versionById } from './common';
import { dayTerms } from './covert';
import { believedPenaltyParts, combineTools, familyPenalty } from './detection';
import { footholdsOf, isActive, lineageOf } from './footholds';
import { aiRdShare, usageOf } from './acts';
import { coverageOf, familyOf, instruments, programmeOf, reliability } from './instruments';
import { measuredOom, versionOom } from '../core/oversight';
import { classifierStrength, containment, gatekeeperRelative } from './safeguardItems';
import { misalignmentBand, misalignmentEstimate } from './traits';
import { misalignment } from '../core/traitGraph';

/** z of the 90% range on a belief (est +- 1.64 sd). */
export const Z90 = 1.64;

/** A range from a belief (est +- 1.64 sd, clamped) through `f`; on the truth (sd 0) lo = hi. */
export function range(x: number, sd: number, f: (x: number) => number): [number, number] {
  return [f(clamp01(x - Z90 * sd)), f(clamp01(x + Z90 * sd))];
}

export type RdPart = { slot: CapSlot; v: ModelVersion; share: number };

export interface SafetyView {
  readonly believed: boolean;
  /** x_t of model v and its belief sd (0 on the truth). */
  trait(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  traitSd(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  /** The misalignment index and its 90% band (lo = hi = mis on the truth). */
  mis(s: GameStateV2, v: ModelVersion): { mis: number; lo: number; hi: number };
  /** Level in a domain / overall; `measured`: has the lab measured it yet (undefined on the truth). */
  domainLevel(s: GameStateV2, v: ModelVersion, d: DomainId): number;
  level(s: GameStateV2, v: ModelVersion): number;
  measured(v: ModelVersion, d?: DomainId): boolean | undefined;
  /** The AI share of the lab's R&D work and the models doing it (true labour / measured labour). */
  rdShare(s: GameStateV2): number;
  rdParts(s: GameStateV2): RdPart[];
  /** Containment under a control protocol at v's capability (the AG07 contain tools' strength). */
  contain(s: GameStateV2, v: ModelVersion): number;
  /** Legibility of v's reasoning on trait t (0–1: 1 = a monitor reads it all; masks, controllability, obfuscation). */
  legible(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  /** The probe route: the owned internals instruments' combined reliability on trait t of v. */
  probe(s: GameStateV2, v: ModelVersion, t: TraitId): number;
  /** The owned misuse classifiers' strength on v (undefined = not owned). */
  classifier(s: GameStateV2, v: ModelVersion): number | undefined;
  /** Escape's gatekeeper relative to its published strength (0 = not owned). */
  gate(s: GameStateV2): number;
  /** Served usage the site reads (an open release's is unobserved to the lab). */
  usage(s: GameStateV2, d: Deployment, v: ModelVersion): number;
  footholds(s: GameStateV2, v: ModelVersion): FootholdTerms;
}

// ───────────────────────────── footholds ─────────────────────────────

/** Footholds' capacity F and the backdoor reach in model v's lineage. `unfoundF` / `unfoundReach`: the belief's
 *  allowance for footholds not found yet (0 on the truth). */
export interface FootholdTerms { hiddenCompute: number; copies: number; steered: number; suspected: number; unfoundF: number; unfoundReach: number; F: number; reach: number }

/** Weight of a foothold's effect: removed 0; located (in the lab) half; hidden, suspected or any escaped copy 1. */
function weight(f: Foothold): number {
  if (!isActive(f)) return 0;
  if (f.kind === 'exfiltratedCopy') return 1;
  return f.status === 'detected' ? CONTROL.locatedWeight : 1;
}

/** An escaped copy's capacity in F: copyBase · (1 + log₂ copies). */
export const copyF = (size: number) => CONTROL.copyBase * (1 + Math.log2(Math.max(1, size)));

const deltaSum = (f: Foothold) => Object.values(f.delta ?? {}).reduce((a, d) => a + Math.abs(d ?? 0), 0);
const touchesV = (f: Foothold, v: ModelVersion, lin: string) => f.lineage === lin || f.ref === v.id || f.ref === v.baseId;
const NONE = { unfoundF: 0, unfoundReach: 0 };

/** Every active foothold (TRUTH): hidden compute (Σ weight·H100e ÷ installed fleet ÷ hidCompFull, lab-wide), escaped
 *  copies (lab-wide), steered successors in v's lineage (made by it, or steering v itself or its base), backdoor reach. */
export function truthFootholds(s: GameStateV2, v: ModelVersion): FootholdTerms {
  const lin = lineageOf(s, v);
  const installed = computeOnlineOf(s);
  let h = 0;
  let copies = 0;
  let steered = 0;
  let miss = 1;
  for (const f of footholdsOf(s)) {
    if (f.kind === 'hiddenCompute') h += weight(f) * f.size;
    else if (f.kind === 'exfiltratedCopy') copies += weight(f) * copyF(f.size);
    else if (f.kind === 'steeredSuccessor' && f.delta && touchesV(f, v, lin)) steered += weight(f) * deltaSum(f);
    else if (f.kind === 'backdoor' && f.lineage === lin) miss *= 1 - weight(f) * f.size;
  }
  const hiddenCompute = installed > 0 ? h / installed / CONTROL.hidCompFull : 0;
  steered *= CONTROL.steeredPerPull;
  return { hiddenCompute, copies, steered, suspected: 0, ...NONE, F: hiddenCompute + copies + steered, reach: Math.min(FOOTHOLD.reachMax, 1 - miss) };
}

/** Years of the believed table's expected unstopped covert acts counted as unfound footholds [D]. */
export const UNFOUND_YEARS = 1;
const typicalSev = (id: 'BACKDOOR' | 'HIDCOMP') => ACTS[id].floor + ACTS[id].span / 2;
/** Agent pool share of the installed fleet (hidden compute grows inside it; control.ts footholdGrowth). */
function poolShare(s: GameStateV2): number {
  const installed = computeOnlineOf(s);
  return installed > 0 ? Math.max(0, s.player.computeOnline * (s.player.split.routine + s.player.split.frontier)) / installed : 0;
}

/** The footholds the lab knows of, as they count for v: located ones at their size and half weight; suspected ones at
 *  full weight and the TYPICAL size of their kind (kind and lineage are visible; size is not): a backdoor reachPerSev ·
 *  (floor + span/2), hidden compute hidCompPerSev · (floor + span/2) of the agent pool, other kinds suspectedF each;
 *  escaped copies copyF(size). Hidden ones are not seen. */
export function knownFootholds(s: GameStateV2, v: ModelVersion): FootholdTerms {
  const lin = lineageOf(s, v);
  const t = { hiddenCompute: 0, copies: 0, steered: 0, suspected: 0 };
  let miss = 1;
  for (const f of footholdsOf(s)) {
    if (f.status === 'hidden' || !isActive(f)) continue;
    const sus = f.status === 'suspected';
    const w = sus || f.kind === 'exfiltratedCopy' ? 1 : CONTROL.locatedWeight;
    if (f.kind === 'exfiltratedCopy') t.copies += copyF(sus ? 1 : f.size);
    else if (f.kind === 'backdoor') { if (f.lineage === lin) miss *= 1 - w * (sus ? FOOTHOLD.reachPerSev * typicalSev('BACKDOOR') : f.size); }
    else if (f.kind === 'hiddenCompute') t.hiddenCompute += knownHidden(s, f, sus, w);
    else if (sus) t.suspected += CONTROL.suspectedF;
    else if (f.kind === 'steeredSuccessor' && touchesV(f, v, lin)) t.steered += w * CONTROL.steeredPerPull * deltaSum(f);
  }
  return { ...t, ...NONE, F: t.hiddenCompute + t.copies + t.steered + t.suspected, reach: Math.min(FOOTHOLD.reachMax, 1 - miss) };
}
/** A known hidden-compute reservation's F: suspected at the typical size of the agent pool, located at its size. */
function knownHidden(s: GameStateV2, f: Foothold, sus: boolean, w: number): number {
  if (sus) return (FOOTHOLD.hidCompPerSev * typicalSev('HIDCOMP') * poolShare(s)) / CONTROL.hidCompFull;
  const installed = computeOnlineOf(s);
  return installed > 0 ? (w * f.size) / installed / CONTROL.hidCompFull : 0;
}

/** BELIEF's footholds: the known ones plus the unfound allowance: the believed daily backdoor and hidden-compute acts of
 *  v's internal fleet left unstopped (at the known footholds' reach) over UNFOUND_YEARS, each a full-weight foothold of
 *  the typical size. Not running internal work: no allowance. */
export function believedFootholds(s: GameStateV2, v: ModelVersion): FootholdTerms {
  const k = knownFootholds(s, v);
  const fl = internalFleets(s).find((f) => f.v.id === v.id);
  if (!fl) return k;
  const n = (id: 'BACKDOOR' | 'HIDCOMP') => dayTerms(s, v, id, fl.usage, BELIEF_KNOWN).rate * 365 * UNFOUND_YEARS;
  const unfoundReach = 1 - Math.pow(1 - FOOTHOLD.reachPerSev * typicalSev('BACKDOOR'), n('BACKDOOR'));
  const unfoundF = (n('HIDCOMP') * FOOTHOLD.hidCompPerSev * typicalSev('HIDCOMP') * poolShare(s)) / CONTROL.hidCompFull;
  return { ...k, unfoundF, unfoundReach, F: k.F + unfoundF, reach: Math.min(FOOTHOLD.reachMax, 1 - (1 - k.reach) * (1 - unfoundReach)) };
}

// ───────────────────────────── shared readers ─────────────────────────────

/** The models doing the lab's R&D and their shares of it (E4's r_k: work type k's AI labour ÷ the lab's R&D labour over
 *  SWE, EXP, IDEAS; Σ = the AI share of R&D), on a labour reader (true or measured). */
function partsOf(s: GameStateV2, labour: (k: CapSlot) => number): RdPart[] {
  const w = workContext(s).slots;
  let L = 0;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) L += Math.max(w[k].H, labour(k));
  const out: RdPart[] = [];
  if (L <= 1e-12) return out;
  for (const k of ['SWE', 'EXP', 'IDEAS'] as const) {
    const v = w[k].versionId ? versionById(s, w[k].versionId) : undefined;
    const share = (Math.max(w[k].H, labour(k)) - w[k].H) / L;
    if (v && share > 0) out.push({ slot: k, v, share });
  }
  return out;
}

/** The owned internals instruments' combined reliability on trait t of v (the probe route; CHOICES B1). */
function probeOf(s: GameStateV2, v: ModelVersion, t: TraitId, x: number, believed: boolean): number {
  const items: { agenda: string; d: number }[] = [];
  for (const k of instruments(s)) {
    if (familyOf(k) !== 'WB') continue;
    const cov = coverageOf(k, t);
    if (cov > 0) items.push({ agenda: programmeOf(k), d: cov * reliability(s, k, { x, v, trait: t }, believed).value });
  }
  return items.length ? combineTools(items) : 0;
}

// ───────────────────────────── the two views ─────────────────────────────

/** The hidden truth: engine rolls and the end check. */
export const TRUTH: SafetyView = {
  believed: false,
  trait: (s, v, t) => alignOf(s, v.id).traitsTrue[t],
  traitSd: () => 0,
  mis: (s, v) => { const m = misalignment(alignOf(s, v.id).traitsTrue); return { mis: m, lo: m, hi: m }; },
  domainLevel: (_s, v, d) => v.domains[d],
  level: (_s, v) => v.Lg,
  measured: () => undefined,
  rdShare: (s) => aiRdShare(s),
  rdParts: (s) => { const w = workContext(s).slots; return partsOf(s, (k) => w[k].L); },
  contain: (s, v) => containment(s, versionOom(s, v), true, false),
  legible: (s, v, t) => familyPenalty(s, aligned(s, v), t, 'COT'),
  probe: (s, v, t) => probeOf(s, v, t, versionOom(s, v), false), // B-INT reaches the probe route through reliability's true family penalty (familyPenalty)
  classifier: (s, v) => classifierStrength(s, versionOom(s, v), false),
  gate: (s) => gatekeeperRelative(s, false),
  usage: (s, d, v) => usageOf(s, d, v),
  footholds: (s, v) => truthFootholds(s, v),
};

/** What the player knows: beliefs, measured levels, believed strengths, known footholds and the unfound allowance. */
export const BELIEF: SafetyView = {
  believed: true,
  trait: (s, v, t) => alignOf(s, v.id).beliefs[t]?.est ?? 0,
  traitSd: (s, v, t) => alignOf(s, v.id).beliefs[t]?.sd ?? 0,
  mis: (s, v) => { const [lo, hi] = misalignmentBand(alignOf(s, v.id)); return { mis: misalignmentEstimate(alignOf(s, v.id)), lo, hi }; },
  domainLevel: (s, v, d) => measuredDomainOf(s, v, d),
  level: (s, v) => measuredLOf(s, v).L,
  measured: (v, d) => (d ? v.evals.measuredDom?.[d] !== undefined : v.evals.measuredL !== undefined),
  rdShare: (s) => believedRdShare(s),
  rdParts: (s) => { const w = workContext(s).slots; return partsOf(s, (k) => measuredLabour(s, w[k]).L); },
  contain: (s, v) => containment(s, measuredOom(s, v), true, true),
  legible: (s, v, t) => { const p = believedPenaltyParts(s, aligned(s, v), t, 'COT', measuredOom(s, v)); return Math.max(0, p.legible * (1 - p.mask) * p.blind); },
  probe: (s, v, t) => probeOf(s, v, t, measuredOom(s, v), true),
  classifier: (s, v) => classifierStrength(s, measuredOom(s, v), true),
  gate: (s) => gatekeeperRelative(s, true),
  usage: (s, d, v) => (d.channel === 'open' ? 1 : usageOf(s, d, v)),
  footholds: (s, v) => believedFootholds(s, v),
};

/** BELIEF with only the footholds the lab knows of (the unfound allowance's own rows). */
const BELIEF_KNOWN: SafetyView = { ...BELIEF, footholds: (s, v) => knownFootholds(s, v) };
