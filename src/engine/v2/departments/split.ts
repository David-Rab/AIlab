// Compute allocation (V2-SPEC §3.4.2; RD-A05a, SYNTHESIS theme A, SAFETY-REDESIGN §5). Owner: WS1.
//
// ONE flat allocation of the lab's compute to its uses, each a share of total compute; the shares sum to 1, the explicit
// `idle` line included (DD-19: nothing is silently rerouted; what no use takes is shown as idle):
//   training      training runs                       synthetic     data generation (synthetic data)
//   experiments   research experiments                serving       products (inference for customers)
//   engineering   engineering agents (build queue)    routine       routine research agents
//   frontier      frontier research agents            safetyRe / safetySci  safety engineers / scientists
//   monitors      monitors on the internal fleets (the monitoring budget; coverage = budget ÷ need)
//   safety        safety research: open cases first, the research lines take the rest
//   idle          unallocated
// Before RD-A05a the split was nested (training ⊃ data; research ⊃ experiments / agents ⊃ routine / frontier; safety ⊃
// monitors → safety agents → cases → lines). Every reader reads this one allocation (allocOf / poolsOf).
// The other labs use the same shape (their engineering, safety AI staff and monitors are 0).
// AI 2027's usage table has no security compute line (research/11 #25): security is a $-spend lever only.
import { FRONTIER_RUN_SHARE, SHARE_REF } from '../../../data/v2/calibration';
import { ENG_REF_SHARE, MONITOR_STD_POOL_SHARE, REF_AGENT_SHARES } from '../../../data/v2/agents';
import type { ComputeSplit, GameStateV2, LabId, PlayerPolicies } from '../types';

export const SPLIT_KEYS: (keyof ComputeSplit)[] = [
  'training', 'synthetic', 'experiments', 'routine', 'frontier', 'engineering', 'safetyRe', 'safetySci', 'monitors', 'safety', 'serving', 'idle',
];

/** Player-language name of each use (the Split panel's rows). */
export const SPLIT_LABEL: Record<keyof ComputeSplit, string> = {
  training: 'Training', synthetic: 'Data generation', experiments: 'Research experiments', routine: 'AI staff: experiments',
  frontier: 'AI staff: ideas', engineering: 'AI staff: engineering', safetyRe: 'AI staff: safety engineers', safetySci: 'AI staff: safety scientists', monitors: 'Safeguards',
  safety: 'Safety work', serving: 'Products', idle: 'Idle',
};

export const emptySplit = (): ComputeSplit => ({
  training: 0, synthetic: 0, experiments: 0, routine: 0, frontier: 0, engineering: 0, safetyRe: 0, safetySci: 0, monitors: 0, safety: 0, serving: 0, idle: 0,
});

/** Safety AI staff's compute (engineers + scientists). */
export const safetyAgents = (sp: ComputeSplit) => (sp.safetyRe ?? 0) + (sp.safetySci ?? 0);

/** Research agents' compute (routine + frontier), the aggregate the rivals' research model and fleet readouts use. */
export const researchAgents = (sp: ComputeSplit) => (sp.routine ?? 0) + (sp.frontier ?? 0);

/** The reference lab's routine share of its research-agent compute (0.65 : 0.15). */
const ROUTINE_OF_RESEARCH = REF_AGENT_SHARES.capRoutine / (REF_AGENT_SHARES.capRoutine + REF_AGENT_SHARES.capFrontier);

/** Set the research agents' total, keeping the routine : frontier ratio (reference ratio when both are 0). */
export function withResearchAgents(sp: ComputeSplit, total: number): ComputeSplit {
  const r = researchAgents(sp);
  const f = r > 1e-12 ? sp.routine / r : ROUTINE_OF_RESEARCH;
  return { ...sp, routine: total * f, frontier: total * (1 - f) };
}

/** Reference shares at a decimal year (linear interpolation, held constant outside the table). AI 2027's table has one
 *  agent line (all agent compute; the other labs' engineering stays in it) split routine : frontier at the reference
 *  ratio, and one safety line; engineering, safety AI staff and monitors 0 (the player's is playerShareRef). */
export function shareRefAt(year: number): ComputeSplit {
  const t = SHARE_REF;
  let row = t[t.length - 1].share;
  if (year <= t[0].year) row = t[0].share;
  else {
    for (let i = 0; i < t.length - 1; i++) {
      if (year <= t[i + 1].year) {
        const f = (year - t[i].year) / (t[i + 1].year - t[i].year);
        const a = t[i].share;
        const b = t[i + 1].share;
        row = {
          training: a.training + f * (b.training - a.training), experiments: a.experiments + f * (b.experiments - a.experiments),
          agents: a.agents + f * (b.agents - a.agents), synthetic: a.synthetic + f * (b.synthetic - a.synthetic),
          serving: a.serving + f * (b.serving - a.serving), safety: a.safety + f * (b.safety - a.safety),
        };
        break;
      }
    }
  }
  return {
    ...emptySplit(), training: row.training, synthetic: row.synthetic, experiments: row.experiments, serving: row.serving, safety: row.safety,
    routine: row.agents * ROUTINE_OF_RESEARCH, frontier: row.agents * (1 - ROUTINE_OF_RESEARCH),
  };
}

/** The reference lab's base-run budget share of total compute while a run is in flight at a decimal year (FRONTIER_RUN_SHARE,
 *  linear interpolation, held outside the table). */
export function frontierRunShareAt(year: number): number {
  const t = FRONTIER_RUN_SHARE;
  if (year <= t[0].year) return t[0].share;
  for (let i = 0; i < t.length - 1; i++) {
    if (year <= t[i + 1].year) return t[i].share + ((year - t[i].year) / (t[i + 1].year - t[i].year)) * (t[i + 1].share - t[i].share);
  }
  return t[t.length - 1].share;
}

/** Duty factor of the training row: the share a lab puts on a base run in flight over the annual-average training share
 *  of SHARE_REF (a base trains 121 of every ~270 days). A non-player lab's base-run FLOP is its training pool × this. */
export const runDutyAt = (year: number) => frontierRunShareAt(year) / Math.max(1e-9, shareRefAt(year).training);

/** The player's reference allocation: shareRefAt with the reference lab's engineering share of its agent compute
 *  (ENG_REF_SHARE, RD-A02) on the engineering line and the standard monitoring budget (MONITOR_STD_POOL_SHARE of the
 *  safety line, the pre-RD-A05a default) on the monitors; no safety AI staff (started by the player). */
export function playerShareRef(year: number): ComputeSplit {
  const r = shareRefAt(year);
  const a = researchAgents(r);
  return {
    ...r, engineering: a * ENG_REF_SHARE, routine: a * REF_AGENT_SHARES.capRoutine, frontier: a * REF_AGENT_SHARES.capFrontier,
    monitors: r.safety * MONITOR_STD_POOL_SHARE, safety: r.safety * (1 - MONITOR_STD_POOL_SHARE),
  };
}

/** Normalise to sum 1 over every use, idle included (negative / missing entries clamp to 0). */
export function normalizeSplit(sp: Partial<ComputeSplit>): ComputeSplit {
  const out = emptySplit();
  let sum = 0;
  for (const k of SPLIT_KEYS) sum += Math.max(0, sp[k] ?? 0);
  if (!(sum > 0)) return { ...out, idle: 1 };
  for (const k of SPLIT_KEYS) out[k] = Math.max(0, sp[k] ?? 0) / sum;
  return out;
}

/** Set some uses to fixed shares and rescale the others proportionally so the allocation sums to 1. */
export function withFixed(base: ComputeSplit, fixed: Partial<ComputeSplit>): ComputeSplit {
  const fixedSum = Object.values(fixed).reduce((a, x) => a + (x ?? 0), 0);
  const free = SPLIT_KEYS.filter((k) => fixed[k] === undefined);
  const freeSum = free.reduce((a, k) => a + base[k], 0);
  const out = { ...base, ...fixed } as ComputeSplit;
  for (const k of free) out[k] = freeSum > 0 ? (base[k] / freeSum) * Math.max(0, 1 - fixedSum) : 0;
  return normalizeSplit(out);
}

// ── Locks (the Lab editor and Auto-split respect them) ──
/** The group "AI staff & safety": the six small uses the Lab shows as one block (its total is set on its own row). */
const GROUP_TUPLE = ['engineering', 'routine', 'frontier', 'safetyRe', 'safetySci', 'safety', 'monitors'] as const;
export const SPLIT_GROUP: readonly (keyof ComputeSplit)[] = GROUP_TUPLE;
export type SplitLocks = { lines: (keyof ComputeSplit)[]; group: boolean };
const NO_LOCKS: SplitLocks = { lines: [], group: false };
/** THE read of the player's locks (absent = nothing locked). */
export const locksOf = (pol: PlayerPolicies): SplitLocks => pol.splitLocks ?? NO_LOCKS;
/** A top-level editor row: a use outside the group, or the group as one. */
export type SplitUnit = Exclude<keyof ComputeSplit, (typeof GROUP_TUPLE)[number]> | 'group';
export const SPLIT_TOP: SplitUnit[] = ['training', 'synthetic', 'experiments', 'group', 'serving', 'idle'];

/** Is this line locked for the editor? Safeguards (monitors) always is: it is set on Safety › Safeguards. */
export const lineLocked = (l: SplitLocks, k: keyof ComputeSplit) => k === 'monitors' || l.lines.includes(k);
/** Is this line off limits to Auto-split? A locked line, or any member of a locked group. */
export const autoLocked = (l: SplitLocks, k: keyof ComputeSplit) => l.lines.includes(k) || (l.group && SPLIT_GROUP.includes(k));

const groupSum = (sp: ComputeSplit) => SPLIT_GROUP.reduce((a, k) => a + sp[k], 0);
const memberLocked = (sp: ComputeSplit, l: SplitLocks) => SPLIT_GROUP.reduce((a, k) => a + (lineLocked(l, k) ? sp[k] : 0), 0);
const unitVal = (sp: ComputeSplit, u: SplitUnit) => (u === 'group' ? groupSum(sp) : sp[u]);
/** A unit is locked when its own lock is on (the group: its total's lock, or every member locked). */
const unitLocked = (l: SplitLocks, u: SplitUnit) => (u === 'group' ? l.group || SPLIT_GROUP.every((k) => lineLocked(l, k)) : lineLocked(l, u));
/** What a unit cannot give up: all of it when locked; the group's locked members otherwise. */
const frozen = (sp: ComputeSplit, l: SplitLocks, u: SplitUnit) => (unitLocked(l, u) ? unitVal(sp, u) : u === 'group' ? memberLocked(sp, l) : 0);

/** Set the group's total: locked members keep their share, the unlocked ones rescale proportionally (equally if all 0). */
function withGroupTotal(sp: ComputeSplit, l: SplitLocks, total: number): ComputeSplit {
  const free = SPLIT_GROUP.filter((k) => !lineLocked(l, k));
  return free.length ? rescaleTo(sp, free, Math.max(0, total - memberLocked(sp, l))) : sp;
}
/** The listed uses take `total` between them, proportionally to what they have (equally if none has anything). */
function rescaleTo(sp: ComputeSplit, free: readonly (keyof ComputeSplit)[], total: number): ComputeSplit {
  const sum = free.reduce((a, k) => a + sp[k], 0);
  const out = { ...sp };
  for (const k of free) out[k] = sum > 0 ? (sp[k] / sum) * total : total / free.length;
  return out;
}

/** The slider range of a row and why it cannot move: `locked` (its own lock) or `others` (nothing left to give or take). */
export function splitRange(sp: ComputeSplit, l: SplitLocks, key: SplitUnit | keyof ComputeSplit): { min: number; max: number; off?: 'locked' | 'others' } {
  if (SPLIT_GROUP.includes(key as keyof ComputeSplit)) {
    const k = key as keyof ComputeSplit;
    if (lineLocked(l, k)) return { min: sp[k], max: sp[k], off: 'locked' };
    const others = SPLIT_GROUP.filter((x) => x !== k);
    if (others.every((x) => lineLocked(l, x))) return { min: sp[k], max: sp[k], off: 'others' };
    return { min: 0, max: groupSum(sp) - others.reduce((a, x) => a + (lineLocked(l, x) ? sp[x] : 0), 0) };
  }
  const u = key as SplitUnit;
  if (unitLocked(l, u)) return { min: unitVal(sp, u), max: unitVal(sp, u), off: 'locked' };
  const others = SPLIT_TOP.filter((x) => x !== u);
  if (others.every((x) => unitLocked(l, x))) return { min: unitVal(sp, u), max: unitVal(sp, u), off: 'others' };
  return { min: frozen(sp, l, u), max: 1 - others.reduce((a, x) => a + frozen(sp, l, x), 0) };
}

/** Set one row exactly and rescale only the unlocked rows at its level (the group's members among themselves, keeping
 *  the group total; the top-level rows, the group as one) so the level keeps its total. Clamped to splitRange. */
export function moveSplit(sp: ComputeSplit, l: SplitLocks, key: SplitUnit | keyof ComputeSplit, value: number): ComputeSplit {
  const r = splitRange(sp, l, key);
  if (r.off) return sp;
  const v = Math.max(r.min, Math.min(r.max, value));
  if (SPLIT_GROUP.includes(key as keyof ComputeSplit)) {
    const k = key as keyof ComputeSplit;
    const free = SPLIT_GROUP.filter((x) => x !== k && !lineLocked(l, x));
    const keep = SPLIT_GROUP.reduce((a, x) => a + (x !== k && lineLocked(l, x) ? sp[x] : 0), 0);
    return normalizeSplit(rescaleTo({ ...sp, [k]: v }, free, groupSum(sp) - keep - v));
  }
  const u = key as SplitUnit;
  const others = SPLIT_TOP.filter((x) => x !== u);
  const free = others.filter((x) => !unitLocked(l, x));
  const target = 1 - others.reduce((a, x) => a + frozen(sp, l, x), 0) - v; // what the free rows' adjustable parts share
  const adj = Object.fromEntries(free.map((x) => [x, unitVal(sp, x) - frozen(sp, l, x)])) as Record<SplitUnit, number>;
  const sum = free.reduce((a, x) => a + adj[x], 0);
  const share = (x: SplitUnit) => (sum > 0 ? (adj[x] / sum) * target : target / free.length);
  let out = { ...sp };
  const gTotal = (u === 'group' ? v : free.includes('group') ? share('group') + memberLocked(sp, l) : groupSum(sp));
  for (const x of free) if (x !== 'group') out[x] = frozen(sp, l, x) + share(x);
  if (u !== 'group') out[u] = v;
  if (u === 'group' || free.includes('group')) out = withGroupTotal(out, l, gTotal);
  return normalizeSplit(out);
}

/** THE allocation function: a lab's allocation (shares of its total compute, summing to 1). Every reader goes through
 *  this (or poolsOf, its H100e). */
export function allocOf(s: GameStateV2, lab: LabId = 'player'): ComputeSplit {
  if (lab === 'player') return s.player.split;
  const r = s.rivals.find((x) => x.core.id === lab)?.core ?? (s.china?.lab?.core.id === lab ? s.china.lab.core : undefined);
  return r?.split ?? { ...emptySplit(), idle: 1 };
}

export const SPLIT_PRESETS = ['reference', 'race', 'balanced', 'safety'] as const;
export type SplitPreset = (typeof SPLIT_PRESETS)[number];

/** Preset arithmetic only (not state): the uses grouped as AI 2027's table groups them. Presets set the group totals
 *  and keep the player's proportions within each group. */
const GROUPS = {
  training: ['training', 'synthetic'], research: ['experiments', 'routine', 'frontier'], engineering: ['engineering'],
  serving: ['serving'], safety: ['safetyRe', 'safetySci', 'monitors', 'safety'],
} as const satisfies Record<string, readonly (keyof ComputeSplit)[]>;
type Group = keyof typeof GROUPS;
const GROUP_KEYS = Object.keys(GROUPS) as Group[];
const groupOf = (sp: ComputeSplit) => Object.fromEntries(GROUP_KEYS.map((g) => [g, GROUPS[g].reduce((a, k) => a + sp[k], 0)])) as Record<Group, number>;

function withFixedGroups(base: Record<Group, number>, fixed: Partial<Record<Group, number>>): Record<Group, number> {
  const fixedSum = Object.values(fixed).reduce((a, x) => a + (x ?? 0), 0);
  const free = GROUP_KEYS.filter((k) => fixed[k] === undefined);
  const freeSum = free.reduce((a, k) => a + base[k], 0);
  const out = { ...base, ...fixed } as Record<Group, number>;
  for (const k of free) out[k] = freeSum > 0 ? (base[k] / freeSum) * Math.max(0, 1 - fixedSum) : 0;
  return out;
}

/** One-click presets (§3.4.2) at decimal year `yr`, keeping the player's proportions within each group. [D] */
export function presetSplit(preset: SplitPreset, yr: number, cur?: ComputeSplit): ComputeSplit {
  const refSp = playerShareRef(yr);
  const ref = groupOf(refSp);
  let g: Record<Group, number>;
  switch (preset) {
    case 'race': {
      // Safety 1%, serving −30%; the freed compute goes to training and research (engineering keeps its share).
      const freed = ref.safety - 0.01 + ref.serving * 0.3;
      const tr = ref.training + ref.research;
      g = { safety: 0.01, serving: ref.serving * 0.7, engineering: ref.engineering, training: ref.training + (freed * ref.training) / tr, research: ref.research + (freed * ref.research) / tr };
      break;
    }
    case 'balanced': g = withFixedGroups(ref, { safety: 0.06 }); break;
    case 'safety': g = withFixedGroups(ref, { safety: 0.15, serving: ref.serving * 0.7 }); break;
    default: g = ref;
  }
  const base = cur ?? refSp;
  const out = emptySplit();
  for (const grp of GROUP_KEYS) {
    const keys = GROUPS[grp];
    const curSum = keys.reduce((a, k) => a + base[k], 0);
    const src = curSum > 1e-12 ? base : refSp;
    const srcSum = curSum > 1e-12 ? curSum : keys.reduce((a, k) => a + refSp[k], 0);
    for (const k of keys) out[k] = srcSum > 0 ? (g[grp] * src[k]) / srcSum : g[grp] / keys.length;
  }
  return normalizeSplit(out);
}

/** presetSplit with the locked lines (and a locked group's members) kept as they are: the preset's proportions apply to the rest. */
export function presetSplitLocked(preset: SplitPreset, yr: number, cur: ComputeSplit, l: SplitLocks): ComputeSplit {
  const next = presetSplit(preset, yr, cur);
  const fixed = Object.fromEntries(SPLIT_KEYS.filter((k) => autoLocked(l, k)).map((k) => [k, cur[k]]));
  return Object.keys(fixed).length ? withFixed(next, fixed) : next;
}

/** Apply an allocation for the player (normalised to 1, idle included). Any allocation is allowed: runs with no
 *  training compute show "paused: no training compute" (runStall), products with no serving show capacity-bound.
 *  Returns undefined (kept for callers that treat a string as a rejection). */
export function setSplit(s: GameStateV2, sp: Partial<ComputeSplit>): string | undefined {
  s.player.split = normalizeSplit(sp);
  return undefined;
}
