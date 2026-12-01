// UB-C: SAFETY › Model readouts the approved mockup needs (design/ux/mockups/rd/DATA-c.md, items marked NEW). Pure view
// functions on beliefs, measurements and facts only, never hidden truth. Each states its home, unit and basis
// (UI-IA §2); units per VOCAB §1.
import { TECHNIQUE_BY_ID } from '../../../data/v2/techniques';
import { CRITICAL_TRAITS, TRAIT_BY_ID } from '../../../data/v2/traits';
import { chanceCertainty, type Certainty } from '../core/certainty';
import { safetyLabour } from '../departments/workfit';
import { alignmentEvalView } from './alignmentEvals';
import { clamp01, RED_FLAG_TRAITS, versionById } from './common';
import { believedPenalty, combineTools } from './detection';
import { coverageOf, familyOf, instrumentName, instrumentReads, instrumentStrength, instruments, programmeOf } from './instruments';
import { CASE_WORK, INV_FTE, INV_MAX_DAYS, caseDailyWork, caseDays, caseH100e, defaultTools, ownedTools } from './investigations';
import { caseComputeScale } from './lineProjects';
import { oomOfLevel } from '../core/capScale';
import { trustLine, trustOf } from './trusted';
import type { GameStateV2, InstrumentKind, ModelVersion, ToolFamily, TraitBelief, TraitId } from '../types';
import { SD_MAX, deBiased, evidenceWeights } from './beliefs';
import { alignOf, aligned, type AlignedVersion } from './align';

const Z90 = 1.64;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ───────────────────────────── alignment evals in player words ─────────────────────────────

/** Player names of the alignment evals (data ids in data/v2/benchmarks.ts SAFETY_EVALS). Home: SAFETY › Model, In tests
 *  vs in real use · L1. Basis: F (names). */
export const ALIGN_EVAL_NAME: Record<string, string> = {
  schemeProbe: 'Scheming scenarios', agentStress: 'Agent stress tests', hackRate: 'Reward-hacking tasks', sabotage: 'Sabotage scenarios',
  honesty: 'Honesty scenarios', evalAware: 'Test-noticing scenarios',
};
export const alignEvalName = (id: string) => ALIGN_EVAL_NAME[id] ?? id;

/** One alignment eval that reads a hidden behaviour: k of n in tests (with its 90% range) and the believed real-use range
 *  (the test range × the believed test-vs-real gap). Home: SAFETY › Model, In tests vs in real use · L1. Unit: k of n,
 *  % (low–high). Basis: M (k of n, test range) → B (real-use range). */
export interface TestUseRow { id: string; name: string; trait: TraitId; k: number; n: number; lo: number; hi: number; realLo: number; realHi: number; day: number; by: 'self' | 'evalGov' | 'evalIndep' }
/** The model's in-tests vs in-real-use readout: the hidden-behaviour eval rows, how often it notices tests (Eval awareness
 *  belief with its 90% range, and the test-noticing eval's k of n if run), the believed factor by which real use exceeds
 *  tests, and the real-use logs (monitor or case readings next to test readings), if any. Home: SAFETY › Model · L1.
 *  Basis: M / B. */
export interface TestsVsUse {
  rows: TestUseRow[]; day?: number;
  notices: { est: number; lo: number; hi: number; measured?: { k: number; n: number } };
  gLo: number; gHi: number;
  logs?: { trait: TraitId; test: number; real: number; ratio: number }[];
}
const EVAL_TRAIT: Record<string, TraitId> = { schemeProbe: 'SCHEME', agentStress: 'POWER', hackRate: 'RH', sabotage: 'SAND' };
export function testsVsUse(v: Pick<AlignedVersion, 'beliefs' | 'evals'>): TestsVsUse {
  const { rows, gap } = alignmentEvalView(v);
  const hid = rows.filter((r) => r.hidden);
  const ea = v.beliefs.EA;
  return {
    rows: hid.map((r) => ({ id: r.id, name: alignEvalName(r.id), trait: EVAL_TRAIT[r.id] ?? 'SCHEME', k: r.k, n: r.n, lo: r.lo, hi: r.hi, realLo: r.realLo, realHi: r.realHi, day: r.day, by: r.by })),
    ...(rows.length ? { day: Math.max(...rows.map((r) => r.day)) } : {}),
    notices: { est: ea?.est ?? 0, lo: gap.eaLo, hi: gap.eaHi, ...(gap.measured ? { measured: { k: gap.measured.k, n: gap.measured.n } } : {}) },
    gLo: gap.gLo, gHi: gap.gHi, ...(gap.logs ? { logs: gap.logs } : {}),
  };
}

// ───────────────────────────── evidence per trait ─────────────────────────────

/** Where a reading came from, in player kinds. */
export type EvidenceKind = 'start' | 'tests' | 'reasoning' | 'internals' | 'formal' | 'realUse' | 'case' | 'external';
const FAMILY_KIND: Record<string, EvidenceKind> = { BB: 'tests', COT: 'reasoning', WB: 'internals', OR: 'formal' };
export function evidenceKind(source: string): EvidenceKind {
  if (source.startsWith('monitor/')) return 'realUse';
  if (source === 'case' || source.startsWith('case/')) return 'case';
  if (source.startsWith('external/')) return 'external';
  return FAMILY_KIND[source.split('/')[1] ?? ''] ?? 'tests';
}

/** One source of a trait belief's evidence: its latest reading (de-biased by its believed penalty, SPEC-HARM §2.9) with
 *  the 90% range, and how much the source counts for (its share of the belief's precision: beliefs.ts evidenceWeights,
 *  where each kind counts at most as much as its own systematic error allows). `readings`: how many readings the source
 *  gave. The start row is the belief's prior. */
export interface EvidenceRow { source: string; kind: EvidenceKind; name: string; detail: string; day: number; reading: number; lo: number; hi: number; weight: number; readings: number }
/** The evidence behind one trait belief of a model. Home: SAFETY › Model, the trait's evidence drawer · L2; the counts
 *  are the trait table's evidence chips · L1. Unit: % (low–high) per reading, counts-for share. Basis: M (readings),
 *  B (belief). `counts`: readings per kind (the start belief left out). `read`: an owned instrument reads the trait. */
export interface TraitEvidence {
  trait: TraitId; rows: EvidenceRow[]; counts: Partial<Record<EvidenceKind, number>>;
  est: number; lo: number; hi: number; certainty: Certainty; read: boolean;
}
const range = (y: number, sd: number) => ({ lo: clamp01(y - Z90 * sd), hi: clamp01(y + Z90 * sd) });
function startRow(s: GameStateV2, b: TraitBelief, weight: number): EvidenceRow {
  const src = b.prior.source;
  const p = src.startsWith('inherit:') ? versionById(s, src.slice(8)) : undefined;
  const [name, detail] = src === 'prior' ? ['Public starting estimate', 'what is published for models of its size']
    : src === 'start' ? ['Starting evaluations', 'its evaluations before the game']
    : [`Started from ${p?.name ?? 'its parent'}`, 'its belief at training, moved by the run (and any training since)'];
  return { source: src, kind: 'start', name, detail, day: b.prior.day, reading: b.prior.est, ...range(b.prior.est, b.prior.sd), weight, readings: 1 };
}
/** A release reading's name and detail: the kind's instruments in player words. */
function suiteName(s: GameStateV2, kind: EvidenceKind, family: string): [string, string] {
  const names = instruments(s).filter((t) => familyOf(t) === family).map(instrumentName);
  if (kind === 'reasoning') return [names.length === 1 ? names[0] : 'Reasoning readers', 'reads its written reasoning'];
  const name: Partial<Record<EvidenceKind, string>> = { tests: 'Behavioural tests', internals: 'Internals readings' };
  return [name[kind] ?? 'Formal checks', names.join(', ') || 'your test suite'];
}
const REAL_USE_PART: Partial<Record<EvidenceKind, string>> = { internals: 'internals', reasoning: 'reasoning' };
function sourceName(s: GameStateV2, v: ModelVersion, source: string, kind: EvidenceKind): [string, string] {
  const parts = source.split('/');
  if (parts[0] === 'eval') {
    const id = parts[2] ?? '';
    const r = v.evals.safety[id];
    return [alignEvalName(id), `alignment eval${r?.n ? ` · ${r.k} of ${r.n}` : ''}${id !== 'evalAware' && id !== 'honesty' ? ' · scaled to real use' : ''}`];
  }
  if (parts[0] === 'suite') return suiteName(s, kind, parts[1] ?? '');
  if (kind === 'realUse') return ['Real-use logs', `monitors on its work · ${REAL_USE_PART[FAMILY_KIND[parts[1] ?? '']] ?? 'behaviour'}`];
  if (kind === 'case') return source === 'case' ? ['Case verdict', 'a case on this model'] : ['Case readings', 'instruments in a case on this model'];
  return kind === 'external' ? ['External evaluation', 'outside evaluators'] : ['Tests', 'your test suite'];
}
export function traitEvidence(s: GameStateV2, v: ModelVersion, trait: TraitId): TraitEvidence {
  const b = alignOf(s, v.id).beliefs[trait];
  const ev = b?.evidence ?? [];
  const w = b ? evidenceWeights(b) : { prior: 0, items: [] };
  const bySource = new Map<string, { i: number; w: number; n: number }>();
  ev.forEach((e, i) => { const g = bySource.get(e.source); bySource.set(e.source, { i: !g || e.day >= ev[g.i].day ? i : g.i, w: (g?.w ?? 0) + w.items[i], n: (g?.n ?? 0) + 1 }); });
  const rows: EvidenceRow[] = [...bySource.values()].sort((a, c) => ev[a.i].day - ev[c.i].day).map(({ i, w: wt, n }) => {
    const e = ev[i];
    const kind = evidenceKind(e.source);
    const [name, detail] = sourceName(s, v, e.source, kind);
    const d = deBiased(e);
    return { source: e.source, kind, name, detail, day: e.day, reading: d.y, ...range(d.y, Math.hypot(d.s, d.y * d.rel)), weight: wt, readings: n };
  });
  if (b) rows.unshift(startRow(s, b, w.prior));
  const counts: TraitEvidence['counts'] = {};
  for (const r of rows) if (r.kind !== 'start') counts[r.kind] = (counts[r.kind] ?? 0) + r.readings;
  const est = b?.est ?? 0;
  const sd = b?.sd ?? SD_MAX;
  const lo = clamp01(est - Z90 * sd);
  const hi = clamp01(est + Z90 * sd);
  return { trait, rows, counts, est, lo, hi, certainty: chanceCertainty(lo, hi), read: instruments(s).some((t) => instrumentReads(t).includes(trait)) };
}

/** Whether an instrument's kind has produced a reading on `trait` for this model. Home: the evidence drawer's "how often
 *  each instrument would show it" · L2 ("no reading yet"). Basis: M. */
export function instrumentHasReading(s: GameStateV2, v: ModelVersion, trait: TraitId, family: ToolFamily): boolean {
  return (alignOf(s, v.id).beliefs[trait]?.evidence ?? []).some((e) => /^(suite|eval|monitor)\//.test(e.source) && e.source.split('/')[1] === family);
}

// ───────────────────────────── framework line, belief sources ─────────────────────────────

/** The Misalignment-signs rule's line on the top of a belief's 90% range and the traits it reads. Home: SAFETY › Model
 *  trait table (dashed line) · L1. Unit: %. Basis: F (your framework rule). */
export function frameworkLine(s: GameStateV2): { est: number; traits: TraitId[] } {
  return { est: trustLine(s), traits: [...RED_FLAG_TRAITS] };
}
/** Hidden-goal traits (the sight limit's set). */
export const HIDDEN_GOAL_TRAITS: readonly TraitId[] = CRITICAL_TRAITS;

/** Where a model's beliefs come from. Home: SAFETY › Model, Where these beliefs come from · L1. Basis: F (parent, dates,
 *  methods), M (evals run, trust). */
export interface BeliefSources {
  parent?: { name: string; day: number }; made: number;
  /** `kinds`: the suite's instrument kinds that read it, `labels` in player words ("the CoT monitor"). */
  evaluated?: { day: number; evals: number; kinds: InstrumentKind[]; labels: string[] };
  methods: string[];
  trusted: { yes: boolean; why: string };
}
export function beliefSources(s: GameStateV2, v: ModelVersion): BeliefSources {
  const p = versionById(s, v.parentVersionId);
  const ev = Object.values(alignOf(s, v.id).beliefs).flatMap((b) => b?.evidence ?? []).filter((e) => !e.source.startsWith('inherit:'));
  const tests = ev.filter((e) => e.source.startsWith('eval/') || e.source.startsWith('suite/'));
  const evals = Object.values(v.evals.safety ?? {}).filter((r) => !!r?.n).length;
  const kinds = [...new Set(tests.filter((e) => e.source.startsWith('suite/')).map((e) => evidenceKind(e.source)))]
    .filter((k) => k === 'tests' || k === 'reasoning' || k === 'internals' || k === 'formal') as InstrumentKind[];
  const own = instruments(s);
  const FAM: Record<string, string> = { tests: 'BB', reasoning: 'COT', internals: 'WB', formal: 'OR' };
  const labels = kinds.map((k) => {
    if (k === 'tests') return 'the behavioural test suite';
    const names = own.filter((x) => familyOf(x) === FAM[k]).map(instrumentName);
    return names.length === 1 ? `the ${names[0]}` : k === 'reasoning' ? 'the reasoning readers' : k === 'internals' ? 'internals readings' : 'formal checks';
  });
  const t = trustOf(s, v);
  return {
    ...(p ? { parent: { name: p.name, day: v.day } } : {}), made: v.day,
    ...(tests.length ? { evaluated: { day: Math.max(...tests.map((e) => e.day)), evals, kinds, labels } } : {}),
    methods: (v.design?.methods ?? []).filter((m) => !String(m).startsWith('against:')).map((m) => TECHNIQUE_BY_ID[m]?.name ?? String(m)),
    trusted: { yes: t.trusted, why: trustWhy(t.why) },
  };
}
/** trustOf's reason in player words (no domain ids or raw levels). */
function trustWhy(why: string): string {
  if (/below the level where covert action/.test(why)) return 'its cyber skill is below the level where working around oversight succeeds';
  const m = why.match(/: (\w+) (?:at most|could be as high as) (\d+%)/);
  const tn = m ? TRAIT_BY_ID[m[1] as TraitId]?.name ?? m[1] : '';
  if (!/ not trusted: /.test(why) && m) return `${tn} at most ${m[2]} (top of your range), under your framework's line`;
  if (m) return `${tn} could be as high as ${m[2]} (top of your range), over your framework's line${/not measured/.test(why) ? ', and its capability is not measured' : ''}`;
  return why;
}

// ───────────────────────────── a case on one trait ─────────────────────────────

/** What a case on one trait of a model would take and read (the Open case preview's numbers: believed reliability at the
 *  measured level, days at the engineers asked, compute at the default 5% of the safety pool). Home: SAFETY › Model,
 *  evidence drawer · L2. Unit: days · engineers · H100e · %. Basis: B·fc. The belief range after a verdict is not given:
 *  the engine's preview has none for a benign verdict (DATA-c.md NEW). */
export interface TraitCase { trait: TraitId; fte: number; days: number; done: number; h100e: number; reliability: number; instruments: string[]; kinds: number; aiShare: number }
export function traitCase(s: GameStateV2, v: ModelVersion, trait: TraitId, fte = 10, computeShare = 0.05): TraitCase {
  const f = Math.max(INV_FTE[0], Math.min(INV_FTE[1], fte));
  const tools = ownedTools(s, defaultTools(s, [trait]));
  const scale = caseComputeScale(s, computeShare);
  const perDay = caseDailyWork(s, f, scale);
  const L = v.evals.measuredL ?? 0;
  const x = oomOfLevel(s.hidden.timeline, L); // the public level scale
  const rel = combineTools(tools.map((t) => ({ agenda: programmeOf(t), d: coverageOf(t, trait) * instrumentStrength(s, t, x, true) * believedPenalty(s, aligned(s, v), trait, familyOf(t), L) })));
  const { days, done } = caseDays(perDay, CASE_WORK);
  return {
    trait, fte: f, days: Math.min(days, INV_MAX_DAYS), done, h100e: caseH100e(s, computeShare * scale), reliability: r3(rel),
    instruments: tools.map(instrumentName), kinds: new Set(tools.map(familyOf)).size, aiShare: safetyLabour(s).exp.A,
  };
}
