// Read-only views of the model v3 research system for the UI (V2b: design/archive/V3-BUILD.md "V2b UI"). Owner: WS1.
// Everything here is what the player's lab knows: beliefs, its own allocations and inputs, its recipe as built, the
// preset's public reference points. Candidate truths (models/research.ts candidateTruth) are never read; an adopted
// idea's realised value is shown only once a model trained after its adoption has been evaluated.
import { DEFAULT_ENG_ALLOC, ENG_NEED_LABEL, RE_FULL_PROJECT, RE_NEED_LABEL, DEFAULT_SAF_RE_ALLOC, SAF_RE_NEED_LABEL, STACK_LABEL, STACK_UNIT, EMBODIED_BY, EMBODIED_TEXT, type EmbodiedBy } from '../../../data/v2/research';
import { COGNITIVE_WORK, MILESTONE_COVER, WORK_TYPES, type WorkTypeId } from '../../../data/v2/workTypes';
import { PROJECT_BY_ID, type TreeNodeDef } from '../../../data/v2/tree';
import { labSpeedRel } from '../production/production';
import { production } from '../production/readout';
import { poolsOf } from '../compute/power';
import { buildCapacity } from '../departments/teams';
import { engAlloc, engDemand, upkeepSplit } from '../departments/build';
import {
  agentFpt, costPerWorkHour, labourMargins, measuredLabour, pSuccess, researchMods, safetyLabour, speedOfCopy, workContext, workFit, type LabourMargins, type LabourOf, type LabourSlot,
} from '../departments/workfit';
import { agentVersion } from '../departments/agents';
import { MILESTONE_NAMES } from './capability';
import { versionById } from './labs';
import {
  allocate, capReCapacity, reAllocation, reDemand,
} from './research';
import { measuredSd } from './benchmarks';
import { gEquivOf, latestBaseFlop, STACK_KEYS } from './stacks';
import { believedKnowhow, lentTrainingH100e } from './runs';
import { safAllocation } from '../safety/lineProjects';
import { evalM } from './evals';
import type { AdoptedIdea, CapStage, GameStateV2, MilestoneIdx, ModelVersion, ReNeed, SafReNeed, EngNeed, StackKey } from '../types';

const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ───────────────────────────── recipe stacks ─────────────────────────────

/** RD-M02, RF-R5: a model's measured gain: its fitted level minus that of the comparable earlier model (its predecessor
 *  on the same base, else the latest evaluated version before it). Shown once per model (Models), never per idea. */
export interface MeasuredDelta {
  /** Δ measured general level (L). */
  dL: number;
  /** Band (L): the two fits' sd combined. */
  sd: number;
  /** Δ measured level per domain with a benchmark reading on both. */
  dDom: Partial<Record<string, number>>;
  /** Name of the model it is compared with. */
  vs: string;
}
export interface AdoptedView extends Omit<AdoptedIdea, 'eff'> {
  /** Name of the first evaluated model that embodies it (RF-R5: its measured gain is on that model's card; an idea has
   *  only its believed band). Never the true effect. */
  seenIn?: string;
  /** Player text: which model trains it in ("a post-training run launched"…, after it was adopted). */
  embodiedBy: string;
}
/** RD-B17: one recipe stack in its own unit (OOM of its own quantity, STACK_UNIT; stacks are never summed). RF-R5: `now`
 *  and `adopted` are BELIEVED (start and public knowledge + Σ the adopted results' estimates), `adoptedSd` their band;
 *  the engine's stacks hold the true effects. */
export interface StackView {
  key: StackKey; name: string; unit: string; now: number; adopted: number; adoptedSd: number; base: number;
  /** What the internal model embodies and the stack beyond it (pretraining, RL efficiency, RL ceiling only). UB-2:
   *  believed: `gap` (Waiting) = Σ the estimates of the ideas adopted after the internal model's recipe froze (its base's
   *  start for the pretraining recipe, its post-training run for the two post-training areas), ± `gapSd`, over `gapN`
   *  ideas since `gapSince`; `inModel` = now − gap. Only the last 30 results are kept (research.adopted), so a long
   *  wait can read low. */
  inModel?: number; gap?: number; gapSd?: number; gapN?: number; gapSince?: number;
  /** Ideas adopted into it (a batch counts its ideas; a second stack an idea also moves does not count it). */
  n: number;
  ideas: AdoptedView[];
}
/** One row of a domain or data effect in its own unit. */
export interface EffectRowView { label: string; unit: string; est: number; estSd: number }
/** RD-B17: an adopted domain or data effect (not a stack): its rows in their own units. */
export interface OtherEffectView extends AdoptedView { kind: 'domain' | 'data'; rows: EffectRowView[] }

const DOMAIN_NAME: Record<string, string> = { CODE: 'Code', RSCH: 'AI research', REASON: 'Math & reasoning', AGENCY: 'Long tasks', SOCIAL: 'Social & general text', MEDIA: 'Media', CYBER: 'Cyber', BIO: 'Bio', PHYS: 'Physical' };

/** The first evaluated model that embodies an idea adopted on `day` (RD-B30: by where its effect lands, so a distilled
 *  student or a model trained before it never reveals it). Versions from older saves without `trained` count if full. */
function revealedBy(s: GameStateV2, day: number, by: EmbodiedBy): ModelVersion | undefined {
  const m = s.player.models;
  const vs = m.versions.filter((v) => v.status !== 'evaluating' && v.status !== 'rolledBack');
  const onBase = (ok: (b: (typeof m.bases)[number]) => boolean) => vs.find((v) => { const b = m.bases.find((x) => x.id === v.baseId); return !!b && ok(b); });
  const rl = () => vs.find((v) => (v.trained ? v.trained.rlDay > day : v.variant === 'full' && v.day > day));
  const post = () => vs.find((v) => (v.trained ? v.trained.post && v.trained.rlDay > day : v.variant === 'full' && v.day > day));
  const started = () => onBase((b) => (b.startDay ?? b.day) > day);
  if (by === 'baseStart') return started();
  if (by === 'rl') return rl();
  if (by === 'post') return post();
  const a = started();
  const b = rl();
  return a && b ? (m.versions.indexOf(a) <= m.versions.indexOf(b) ? a : b) : (a ?? b);
}
/** RD-M02: the measured eval delta of `v` (the first model that embodies an idea) over a comparable model without it:
 *  the latest evaluated version before it on the same base, else the latest evaluated version before it (every earlier
 *  version lacks the idea: `v` is the first that embodies it). Reads only the EvalRecord fits. */
export function measuredDelta(s: GameStateV2, v: ModelVersion): MeasuredDelta | undefined {
  const vs = s.player.models.versions;
  const i = vs.indexOf(v);
  if (i < 0 || v.evals.measuredL === undefined) return undefined;
  const prior = vs.slice(0, i).filter((x) => x.evals.measuredL !== undefined && x.status !== 'evaluating' && x.status !== 'rolledBack');
  const p = prior.filter((x) => x.baseId === v.baseId).pop() ?? prior.pop();
  if (!p || p.evals.measuredL === undefined) return undefined;
  const sd = Math.hypot(measuredSd(v), measuredSd(p));
  const dDom: Partial<Record<string, number>> = {};
  for (const [d, x] of Object.entries(v.evals.measuredDom ?? {})) {
    const y = p.evals.measuredDom?.[d as keyof typeof p.evals.measuredDom];
    if (x !== undefined && y !== undefined) dDom[d] = x - y;
  }
  return { dL: v.evals.measuredL - p.evals.measuredL, sd, dDom, vs: p.name };
}
function adoptedView(s: GameStateV2, a: AdoptedIdea, by: EmbodiedBy): AdoptedView {
  const { eff: _true, ...rest } = a; // eslint-disable-line @typescript-eslint/no-unused-vars
  const v = revealedBy(s, a.day, by);
  return { ...rest, embodiedBy: EMBODIED_TEXT[by], ...(v && v.evals.measuredL !== undefined ? { seenIn: v.name } : {}) };
}
/** Where a domain or data effect lands, all frozen at a run's launch (RD-B02 snapshot): domain effects and serving in
 *  a post-training run's recipe; the data pipeline (synthetic quality, token worth) in a base run's data draw. */
function otherEmbodiedBy(n: TreeNodeDef | undefined): EmbodiedBy {
  if (n?.effect?.domains) return 'post';
  return 'baseStart';
}

/** Recipe readout (RD-B17): per stack, in its own unit, its believed value now (RF-R5: start and public knowledge + Σ the
 *  adopted results' estimates, ± their band), what the internal model embodies, and the adopted ideas (believed band, and
 *  the first evaluated model trained with each). F1: the pretraining stack's public part (`base`) is its start plus the
 *  diffused know-how in effect over the believed own recipe (runs.ts believedKnowhow lift; 0 once own passes it). */
export function stackViews(s: GameStateV2): StackView[] {
  const res = s.player.research;
  const lift = believedKnowhow(s).lift;
  const v = agentVersion(s, 'capRoutine');
  const base = v ? s.player.models.bases.find((b) => b.id === v.baseId) : undefined;
  // UB-2: the day each area's recipe froze for the internal model (facts: run dates); Waiting sums the believed
  // estimates adopted after it (was: the true stack now minus the true recipe the model took).
  const frozen: Partial<Record<StackKey, number>> = {};
  if (base) frozen.pre = base.startDay ?? base.day;
  if (v?.build) {
    frozen.rlMid = v.trained?.rlDay ?? v.day;
    if (v.build.aRL !== undefined) frozen.rlCeil = v.trained?.rlDay ?? v.day;
  }
  return STACK_KEYS.map((k) => {
    const st = res.stacks[k];
    const est = st.est;
    const since = frozen[k];
    const pub = st.base + (k === 'pre' ? lift : 0);
    let w: { gap: number; gapSd: number; gapN: number; gapSince: number; inModel: number } | undefined;
    if (since !== undefined) {
      let g = 0, vv = 0, n = 0;
      for (const a of res.adopted) if (a.stack === k && a.day > since) { g += a.est; vv += a.estSd ** 2; n += a.b ?? 1; }
      const gap = Math.max(0, Math.min(est, g));
      w = { gap, gapSd: Math.sqrt(vv), gapN: n, gapSince: since, inModel: pub + est - gap };
    }
    return {
      key: k, name: STACK_LABEL[k], unit: STACK_UNIT[k], now: pub + est, adopted: est, adoptedSd: Math.sqrt(st.estVar), base: pub,
      ...(w ?? {}), n: st.n,
      ideas: res.adopted.filter((a) => a.stack === k).slice().reverse().map((a) => adoptedView(s, a, EMBODIED_BY[k])),
    };
  });
}

/** RD-B17: adopted domain effects (OOM of a domain's capability for new versions) and data effects (synthetic quality
 *  ceiling, token worth), newest first, each row in its own unit. Older saves listed domain
 *  effects with `stack: 'pre'`; they are read as domain effects here. */
export function otherEffectViews(s: GameStateV2): OtherEffectView[] {
  const out: OtherEffectView[] = [];
  for (const a of s.player.research.adopted.slice().reverse()) {
    const n = PROJECT_BY_ID[a.id];
    const eff = n?.effect;
    if (!eff || eff.stack) continue;
    const kind = a.kind ?? (eff.domains ? 'domain' : 'data');
    const av = adoptedView(s, a, otherEmbodiedBy(n));
    const row = (label: string, unit: string, k: number): EffectRowView => ({ label, unit, est: a.est * k, estSd: a.estSd * k });
    const rows: EffectRowView[] = [];
    for (const [d, w] of Object.entries(eff.domains ?? {})) rows.push(row(DOMAIN_NAME[d] ?? d, 'OOM for new versions', w ?? 0));
    if (eff.data?.synKappa) rows.push(row('Cap on generated data', '× your real text', eff.data.synKappa));
    if (eff.data?.worthOom) rows.push(row('Worth of each training token', 'OOM', eff.data.worthOom));
    out.push({ ...av, kind, rows });
  }
  return out;
}

/** UB-2: the BELIEVED know-how the lab's own results added to each area since `since` (day, exclusive): Σ the adopted
 *  results' estimates (OOM of the area's quantity), the band √Σ sd², and the ideas counted. Only the last 30 results are
 *  kept (research.adopted), so a long window can read low. */
export function believedAdoptedSince(s: GameStateV2, since: number): Record<StackKey, { oom: number; sd: number; n: number }> {
  const out = Object.fromEntries(STACK_KEYS.map((k) => [k, { oom: 0, sd: 0, n: 0 }])) as Record<StackKey, { oom: number; sd: number; n: number }>;
  for (const a of s.player.research.adopted) {
    if (!a.stack || a.day <= since) continue;
    const o = out[a.stack];
    o.oom += a.est;
    o.sd = Math.hypot(o.sd, a.estSd);
    o.n += a.b ?? 1;
  }
  return out;
}

/** Software progress of the recipe (OOM of effective compute per year: the lab's own adopted ideas at its latest base,
 *  RD-B16), the ideas adopted per year (over the last 14 weekly samples), and public knowledge received (OOM per year,
 *  14-day average: diffusion, tacit knowledge, safety spillover; public, a fact; not part of Software progress). UB-2:
 *  BELIEVED: the recipe's effective compute at the believed areas (start + Σ estimates) minus the same without the
 *  last 365 days' results (was research.gRate, the change of the true stacks). */
export function softwareRate(s: GameStateV2): { oomPerYear: number; ideasPerYear: number; publicPerYear: number } {
  const h = s.player.research.hist;
  const ideas = h.length >= 2 ? ((h[h.length - 1].n - h[0].n) / Math.max(1, h[h.length - 1].day - h[0].day)) * 365 : 0;
  const st = s.player.research.stacks;
  const now = (k: StackKey) => st[k].base + st[k].est;
  const y = believedAdoptedSince(s, s.time.day - 365);
  const F = latestBaseFlop(s);
  const g1 = gEquivOf(F, now('pre'), now('rlMid'), now('rlCeil'), now('train'));
  const g0 = gEquivOf(F, now('pre') - y.pre.oom, now('rlMid') - y.rlMid.oom, now('rlCeil') - y.rlCeil.oom, now('train') - y.train.oom);
  return { oomPerYear: Math.max(0, g1 - g0), ideasPerYear: Math.max(0, ideas), publicPerYear: Math.max(0, (s.player.research.pubRate ?? 0) * 365) };
}

// ───────────────────────────── allocations ─────────────────────────────

export interface NeedView<K extends string> {
  k: K; label: string; demand: number; got: number; max?: number; share?: number; capped: boolean; short: number;
  /** L7: what the need got ABOVE its base need (the spare engineers spread over the running programmes; same unit as `got`). */
  extra?: number;
}
export interface AllocView<K extends string> { cap: number; order: K[]; needs: NeedView<K>[]; idle: number; unit: string; idleWhy?: string }

/** The total research-engineer need of the programmes in experiments (L7, LABOUR-ROUND §3): `programmes` × their base need
 *  (`needEff`, team-equivalents of work), what AI help makes of it (`m`), and the people it takes (`needPeople`); `surplus` =
 *  the people left after every need, spread over the programmes. */
export interface ReNeedTotal { programmes: number; needEff: number; m: number; needPeople: number; surplus: number }

/** Research engineers by need today in PEOPLE (human team-equivalents; L5/L7: the engine allocates EFFECTIVE team-equivalents,
 *  m × people, so every figure here is that ÷ m): demand, what each got, caps, unmet demand, idle. The base need of a
 *  programme in experiments is RE_FULL_PROJECT effective team-equivalents; what the people have beyond every base need is
 *  spread evenly over the programmes in experiments (`extra` on the experiments need, `surplus` in total), so `idle` is
 *  non-zero only when no programme is in experiments (or the player's cap on experiments holds). */
export function reAllocView(s: GameStateV2): AllocView<ReNeed> & ReNeedTotal & { idleWhy: string; perProject: Record<string, number> } {
  const a = s.player.research.re;
  const al = reAllocation(s);
  const m = al.m;
  const eff: Record<ReNeed, number> = reDemand(s);
  const demand = Object.fromEntries(Object.entries(eff).map(([k, v]) => [k, v / m])) as Record<ReNeed, number>;
  const cap = capReCapacity(s);
  const needs = a.order.map((k) => {
    const lim = Math.min((a.max[k] ?? Infinity) / m, (a.share[k] ?? Infinity) * cap);
    const d = demand[k];
    const got = (al.re[k] ?? 0) / m;
    const extra = Number.isFinite(d) ? Math.max(0, got - d) : 0;
    return {
      k, label: RE_NEED_LABEL[k], demand: d, got, ...(a.max[k] !== undefined ? { max: a.max[k] } : {}), ...(a.share[k] !== undefined ? { share: a.share[k] } : {}),
      capped: Number.isFinite(lim) && got >= lim - 1e-9 && d > got + 1e-9, short: Number.isFinite(d) ? Math.max(0, d - got) : 0,
      ...(extra > 1e-9 ? { extra } : {}),
    };
  });
  const programmes = al.perProject.size;
  const needEff = programmes * RE_FULL_PROJECT;
  const surplus = needs.reduce((x, n) => x + (n.extra ?? 0), 0);
  const idleWhy = programmes === 0 ? 'No programme is in experiments, so these engineers have nothing to run.' : 'Your cap on research experiments holds them back.';
  return {
    cap, order: [...a.order], needs, idle: al.idle, unit: 'teams', idleWhy, programmes, needEff, m, needPeople: needEff / m, surplus,
    perProject: Object.fromEntries([...al.perProject].map(([k, v]) => [k, v / m])),
  };
}

/** RD-A04: safety research engineers by need today (people, the player's order): demand, what each got, caps, unmet
 *  demand, idle. L7 (L6's pooled rule): a programme in experiments asks SAF_RE_ASK × its staffing in effective people
 *  (`needEff`; ÷ the safety slot's multiplier `m` = the people it takes, the experiments need's demand); the people beyond
 *  every need are spread over the programmes in experiments (`extra` on the experiments need), so `idle` is non-zero only
 *  with no programme in experiments (or a cap on it). */
export function safReAllocView(s: GameStateV2): AllocView<SafReNeed> & ReNeedTotal & { idleWhy: string } {
  const a = s.player.research.safRe ?? DEFAULT_SAF_RE_ALLOC;
  const al = safAllocation(s);
  const cap = al.heads;
  const m = evalM(s);
  const needs = a.order.map((k) => {
    const lim = Math.min(a.max[k] ?? Infinity, (a.share[k] ?? Infinity) * cap);
    const d = al.demand[k];
    const got = al.got[k] ?? 0;
    const extra = k === 'safExp' && Number.isFinite(d) ? Math.max(0, got - d) : 0;
    return {
      k, label: SAF_RE_NEED_LABEL[k], demand: d, got, ...(a.max[k] !== undefined ? { max: a.max[k] } : {}), ...(a.share[k] !== undefined ? { share: a.share[k] } : {}),
      capped: Number.isFinite(lim) && got >= lim - 1e-9 && d > got + 1e-9, short: Math.max(0, d - got),
      ...(extra > 1e-9 ? { extra } : {}),
    };
  });
  const programmes = al.re.size;
  const needPeople = al.demand.safExp;
  const idleWhy = programmes === 0 ? 'No safety programme is in experiments, so these people have nothing to run.' : 'Your cap on research experiments holds them back.';
  return { cap, order: [...a.order], needs, idle: al.idle, unit: 'people', idleWhy, programmes, needEff: needPeople * m, m, needPeople, surplus: needs.reduce((x, n) => x + (n.extra ?? 0), 0) };
}

/** Engineers by need this week (team-weeks per week of effective build capacity). */
export function engAllocView(s: GameStateV2): AllocView<EngNeed> {
  const a = engAlloc(s) ?? DEFAULT_ENG_ALLOC;
  const cap = buildCapacity(s).capacity;
  const d = engDemand(s, upkeepSplit(s));
  const al = allocate(cap, a, d);
  const needs = a.order.map((k) => {
    const lim = Math.min(a.max[k] ?? Infinity, (a.share[k] ?? Infinity) * cap);
    return {
      k, label: ENG_NEED_LABEL[k], demand: d[k], got: al[k], ...(a.max[k] !== undefined ? { max: a.max[k] } : {}), ...(a.share[k] !== undefined ? { share: a.share[k] } : {}),
      capped: Number.isFinite(lim) && al[k] >= lim - 1e-9 && d[k] > al[k] + 1e-9, short: Math.max(0, d[k] - al[k]),
    };
  });
  const used = needs.reduce((x, n) => x + n.got, 0);
  return { cap, order: [...a.order], needs, idle: Math.max(0, cap - used), unit: 'team-weeks a week' };
}

// ───────────────────────────── AI labour per work type ─────────────────────────────

export interface WorkTypeView {
  wt: WorkTypeId;
  name: string;
  slot: LabourSlot;
  version?: string;
  /** Fit and the human reference points (OOM of effective compute). */
  fit: number; med: number; best: number;
  coverage: number;
  /** 50% / 80% time horizon (minutes) on this work and the success chance at its typical task length H (hours). */
  h50: number; h80: number; H: number; pAtH: number;
  win: number; assist: number;
  copies: number; speed: number; aiFte: number; h100e: number;
  /** Human team-equivalents, AI team-equivalents, effective labour (team-eq), its multiplier, the humans' share. */
  humans: number; ai: number; L: number; m: number; wH: number;
  /** Share of the work handed to AI (1 on capabilities work; Trusted to AI on safety work) and the share AI does, t × a. */
  t: number; A: number;
  /** AI cost per work-hour vs the lab's best engineers ($). */
  costAI: number; costHuman: number;
  /** UB-2: false while the AI staff model has no measured skills of its own (its relative's are read). */
  measured: boolean;
  /** L2: what AI can do, does now, the bottleneck and the gain from +10% AI compute and +1 team (labourMargins). */
  margins?: LabourMargins;
}

/** AI labour in each of the lab's work types today (the safety ones on the safety package through Trusted to AI,
 *  model v3 E2). UB-2: fit, coverage (AI share), win rate, assist and work done (L, m) are measured / believed
 *  (measuredLabour), never the model's true effective compute or the hidden production parameters. */
export function workTypeViews(s: GameStateV2): WorkTypeView[] {
  const wc = workContext(s);
  const saf = safetyLabour(s);
  return (['SWE', 'EXP', 'IDEAS', 'SAF_EXP', 'SAF_IDEAS'] as const).map((wt) => {
    const sl: LabourOf = wt === 'SAF_EXP' ? saf.exp : wt === 'SAF_IDEAS' ? saf.ideas : wc.slots[wt];
    const def = WORK_TYPES[wt];
    const v = sl.versionId ? versionById(s, sl.versionId) : undefined;
    const fpt = v ? agentFpt(s, v) : 0;
    const cost = v ? costPerWorkHour(s, fpt) : { ai: Infinity, human: costPerWorkHour(s, 1).human };
    const ml = measuredLabour(s, sl);
    const f = ml.fit;
    return {
      wt, name: def.name, slot: wt, ...(v ? { version: v.name } : {}),
      fit: f.fit, med: f.med, best: f.best, coverage: f.a,
      h50: f.h50, h80: f.h50 / 5, H: def.H, pAtH: v ? pSuccess(def.H, f.h50) : 0, win: f.win, assist: f.assist,
      copies: sl.copies, speed: sl.copies > 0 ? speedOfCopy() : 0, aiFte: sl.aiFte, h100e: sl.h100e,
      humans: sl.H, ai: sl.AI, L: ml.L, m: ml.m, wH: ml.wH, t: sl.t, A: ml.A, costAI: cost.ai, costHuman: cost.human, measured: ml.measured, margins: labourMargins(s, wt),
    };
  });
}

// ───────────────────────────── milestones ─────────────────────────────

export interface MilestoneCriterion { label: string; wt?: WorkTypeId; kind: 'fit' | 'coverage' | 'cost'; have: number; need: number; met: boolean }
export interface MilestoneView { idx: MilestoneIdx; name: string; reachedDay?: number; version?: string; criteria: MilestoneCriterion[]; met: boolean }

/** Each work-type milestone with the distance to each criterion, on the live version closest to it. */
export function milestoneViews(s: GameStateV2): MilestoneView[] {
  const w = s.hidden.timeline;
  const gap2 = 2 * w.v3.dBM;
  const live = s.player.models.versions.filter((v) => v.status !== 'retired' && v.status !== 'rolledBack');
  const fitsOf = (v: ModelVersion) => Object.fromEntries(COGNITIVE_WORK.map((wt) => [wt, workFit(s, v, wt)])) as Record<WorkTypeId, ReturnType<typeof workFit>>;
  const rows = live.map((v) => ({ v, f: fitsOf(v), cost: costPerWorkHour(s, agentFpt(s, v)) }));
  const fitC = (label: string, wt: WorkTypeId, f: ReturnType<typeof workFit>, extra = 0): MilestoneCriterion => ({ label, wt, kind: 'fit', have: f.fit - f.best, need: extra, met: f.fit - f.best >= extra });
  const covC = (wt: WorkTypeId, f: ReturnType<typeof workFit>, need: number): MilestoneCriterion => ({ label: `${WORK_TYPES[wt].name} coverage`, wt, kind: 'coverage', have: f.a, need, met: f.a >= need });
  const crit = (i: MilestoneIdx, r: (typeof rows)[number]): MilestoneCriterion[] => {
    const f = r.f;
    if (i === 0) return [covC('SWE', f.SWE, 0.1)];
    if (i === 1) return [covC('SWE', f.SWE, 0.5)];
    if (i === 2) return [covC('EXP', f.EXP, 0.5)];
    const sc = [fitC('Software fit vs best human', 'SWE', f.SWE), covC('SWE', f.SWE, MILESTONE_COVER), { label: 'AI cost per work-hour vs best engineer', kind: 'cost' as const, have: r.cost.ai, need: r.cost.human, met: r.cost.ai < r.cost.human }];
    if (i === 3) return sc;
    if (i === 4) return [fitC('Experiments fit vs best human', 'EXP', f.EXP), covC('EXP', f.EXP, MILESTONE_COVER), fitC('Research-ideas fit vs best human', 'IDEAS', f.IDEAS), covC('IDEAS', f.IDEAS, MILESTONE_COVER)];
    if (i === 5) return [fitC('Research-ideas fit vs best human', 'IDEAS', f.IDEAS, gap2)];
    const worst = COGNITIVE_WORK.reduce((a, wt) => (f[wt].fit - f[wt].best < f[a].fit - f[a].best ? wt : a), COGNITIVE_WORK[0]);
    return [fitC(`Weakest work type (${WORK_TYPES[worst].name}) vs best human`, worst, f[worst], gap2)];
  };
  /** Progress score of a criteria list (higher = closer): the worst criterion's normalised margin. */
  const score = (cs: MilestoneCriterion[]) => Math.min(...cs.map((c) => (c.kind === 'coverage' ? (c.have - c.need) / Math.max(0.05, c.need) : c.kind === 'cost' ? Math.log10(Math.max(1e-9, c.need) / Math.max(1e-9, c.have)) : c.have - c.need)));
  return MILESTONE_NAMES.map((name, i) => {
    const idx = i as MilestoneIdx;
    let best: { r: (typeof rows)[number]; cs: MilestoneCriterion[] } | undefined;
    for (const r of rows) {
      const cs = crit(idx, r);
      if (!best || score(cs) > score(best.cs)) best = { r, cs };
    }
    const day = s.player.milestoneDays[idx];
    return {
      idx, name, ...(day !== undefined ? { reachedDay: day } : {}), ...(best ? { version: best.r.v.name } : {}),
      criteria: best?.cs ?? [], met: day !== undefined || (!!best && best.cs.every((c) => c.met)),
    };
  });
}

// ───────────────────────────── lab research speed ─────────────────────────────

export interface ResearchSpeedView {
  /** Research speed vs the leader lab's day 0 (≈ 1 at the start). */
  rel: number;
  /** RD-R01, what the research engine ran its last day at (research.last.x): the AI labour multipliers in experiments
   *  and on research ideas (humans only = 1), and the siloing / migration modifiers. */
  mExp: number; mIdeas: number; mods: number;
  /** A unit project's inputs (leader day 0 = 1) and its experiment throughput. */
  c: number; l: number; X: number;
  label: 'compute-bound' | 'labor-bound' | 'human-bound' | 'taste-bound';
  /** Research compute (H100e) and the share on experiments (the rest runs research agents). */
  researchH100e: number; expShare: number;
}

export function labSpeedView(s: GameStateV2): ResearchSpeedView {
  const pr = production(s, 'player');
  const x = s.player.research.last?.x;
  const mods = researchMods(s);
  const pools = poolsOf(s);
  const exp = pools.experiments + lentTrainingH100e(s); // UB-5c
  const r = exp + (pools.routine + pools.frontier);
  return {
    rel: labSpeedRel(s), mExp: x?.mExp ?? 1, mIdeas: x?.mIdeas ?? 1, mods: mods.speed,
    c: x?.c ?? 0, l: x?.l ?? 1, X: x?.X ?? 0, label: pr.label,
    researchH100e: r, expShare: r > 0 ? exp / r : 0,
  };
}

/** Engineers' build capacity split into humans and AI (team-weeks per week). */
export function buildSplit(s: GameStateV2): { capacity: number; human: number; ai: number; coverage: number; m: number } {
  const bc = buildCapacity(s);
  return { capacity: bc.capacity, human: bc.human, ai: Math.max(0, bc.capacity - bc.human), coverage: bc.aEng, m: bc.human > 0 ? bc.capacity / bc.human : 0 };
}

export { r3 as round3 };
export type { CapStage };
