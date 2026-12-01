// SR-19: the Safety framework (SAFETY-REDESIGN §3.8, OD-5): the lab's own rules, modelled on the published frontier
// safety frameworks (data/v2/framework.ts). Owner: WS2.
//
//   rule       trigger on a MEASURED domain level (the benchmark fit, actors/commitments.measuredDomain; RD-M01) or on a
//              believed trait (the upper end of a red-flag trait's 90% range, RF-S1) → a minimum restraint level for the
//              deployments it covers and the evidence it asks (an eval suite, an external evaluation, a concluded deep look).
//   minimum    L5 (SPEC-LEVERS §3.4, §6.1): while a rule is triggered for a model a deployment runs and not overridden, the
//              deployment runs at its minimum level at least: applyMinimum (safety's daily step; a launch, swap or edit as it
//              goes live) raises a lower one and records the player's own pick in `Restraint.chosen`, and writes it back when no
//              rule asks. Choosing below a minimum is the override (safety/restrain.ts), per rule and version.
//   hold       a rule whose trigger is met and whose EVIDENCE is missing, and that the player has not overridden for that
//              version. Deploy holds: an external launch or swap of the version is refused (deployGate) and a live external
//              deployment serves nobody while held (worldfx/revenue.ts usageKept 0). Training holds: frontier (base / post)
//              runs cannot start and running ones pause (models/runs.frontierPaused); research experiments keep their
//              compute (HOLD, designer decision 2026-11-23). The evidence is ordered by the framework itself: external
//              evaluations (models/evals.ts externalEvals) and the deep looks (askFrameworkLooks, deepLooks.ts).
//   override   explicit, per rule and version; its consequences are stated in the preview and applied as stated
//              (safety morale, one red flag).
//   base rule  every external release needs a capability assessment: a suite at `evalDepth` (none = no release
//              suite) and, with an `evaluator`, external evaluators' reading (replaces the eval gate).
// Holds read only what the player can see (measured levels, beliefs), never truth.
import type { Deployment, FrameworkHold, FrameworkRule, GameStateV2, ModelVersion, Restraint, RestraintLevel, SafetyFramework, StaffItems, ProductItems, SystemCtx } from '../types';
import { defaultFramework, defaultFrameworkRules, frameworkHighL, EVIDENCE_NEED_LABEL, OVERRIDE_COST } from '../../../data/v2/framework';
import { LEVEL_LABEL, RESTRAINT_LEVELS, type RestraintKind } from '../../../data/v2/restraint';
import { frameworkPublished } from '../actors/commitments';
import { measuredDomain } from '../core/capScale';
import { RED_FLAG_TRAITS, concludedLook } from './common';
import { beliefHi } from './beliefs';
import { levelMet, newProductRestraint, nextRestraint, productItems, setRestraint, staffItemsOf } from '../core/restraint';
import { schemingReading } from './trusted';
import { externallyEvaluated, internalVersion } from '../models/labs';
import { medianExpertLevel } from '../core/capScale';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { alignOf } from './align';
/** A product's display name for log lines (VOCAB §4: names, never ids). */
export const depName = (s: GameStateV2, id?: string) => PRODUCT_DEFS[s.player.deployments.find((d) => d.id === id)?.channel ?? 'api']?.name ?? 'a product';

/** CAL2-S (decision 11): the world's High level, its own median expert. */
export const worldHighL = (s: GameStateV2) => frameworkHighL(medianExpertLevel(s.hidden.timeline));
/** The default rules in this world (the edit limits are read around them). */
export const worldFrameworkRules = (s: GameStateV2) => defaultFrameworkRules(worldHighL(s));
export const frameworkOf = (s: GameStateV2): SafetyFramework => (s.player.safety.framework ??= defaultFramework('full', 'none', worldHighL(s)));

/** Every product but internal use is an external deployment; Vetted too (archive/MARKET.md M10: no built-in exemption). */
const isExternal = (ch: string) => ch !== 'internal';

export { frameworkPublished };

/** Why the rule's trigger is met for `v`, or undefined. Capability: measured domain level ≥ threshold (a version never
 *  measured has no reading; the base rule holds its release). Belief: the upper end of a red-flag trait's 90% range
 *  above the line (RF-S1, decision 4: not knowing counts as risk, so a barely observed model is held; no clarity gate). */
export function ruleTriggered(s: GameStateV2, rule: FrameworkRule, v: ModelVersion): string | undefined {
  const t = rule.trigger;
  if (t.kind === 'capability') {
    if (v.evals.suiteDay === undefined) return undefined;
    const L = measuredDomain(v, t.domain);
    return L >= t.level ? `${v.name} measures ${t.domain} ${L.toFixed(1)} ≥ ${t.level}` : undefined;
  }
  // CAL-S: every 2025 framework ties its misalignment safeguards to a capability (GDM-FSF v3 Instrumental Reasoning
  // Level 1: "situational awareness ... and stealth (ability to circumvent basic oversight mechanisms)" → chain-of-thought
  // monitoring in high-stakes internal deployments; OAI-PF2 Cybersecurity High: models "that could bypass OpenAI's
  // technical safeguards constraining model activity, such as sandboxing or monitoring services" → misalignment
  // safeguards for large-scale internal deployment; ANT-RSP AI R&D-4 → an affirmative misalignment case), never to a
  // belief alone. So a version measured below the scheming-capable level does not trigger the belief rule: the trusted
  // rule's capability clause (OD-6), one reading. Never measured = no capability reading = beliefs only (RF-S1).
  const sch = schemingReading(s.hidden.timeline, v);
  if (sch.below) return undefined;
  for (const tr of RED_FLAG_TRAITS) {
    const hi = beliefHi(alignOf(s, v.id).beliefs[tr]);
    if (hi > t.est) return `${v.name}: ${tr} could be as high as ${Math.round(hi * 100)}% (top of your 90% range)${sch.L === undefined ? ', capability not measured' : ''}`;
  }
  return undefined;
}

/** Evidence of `rule` still missing for `v`, in player language: an eval suite, an external evaluation, a concluded deep look. */
export function missingFor(s: GameStateV2, rule: FrameworkRule, v: ModelVersion): string[] {
  const out: string[] = [];
  for (const e of rule.evidence) if (!(e === 'suite' ? v.evals.suiteDay !== undefined : externallyEvaluated(v))) out.push(EVIDENCE_NEED_LABEL[e]);
  if (rule.look && !concludedLook(s, v.id, rule.look)) out.push(EVIDENCE_NEED_LABEL.look);
  return out;
}

export const overridden = (s: GameStateV2, ruleId: string, versionId: string) => frameworkOf(s).overrides.some((o) => o.ruleId === ruleId && o.versionId === versionId);

/** Rules that hold an external launch of `v` for missing evidence: [rule, why, missing]. */
export function deployHolds(s: GameStateV2, v: ModelVersion): { rule: FrameworkRule; why: string; missing: string[] }[] {
  const out: { rule: FrameworkRule; why: string; missing: string[] }[] = [];
  for (const rule of frameworkOf(s).rules) {
    if (rule.holds !== 'deploy' || overridden(s, rule.id, v.id)) continue;
    const why = ruleTriggered(s, rule, v);
    if (!why) continue;
    const missing = missingFor(s, rule, v);
    if (missing.length) out.push({ rule, why, missing });
  }
  return out;
}

/** An external evaluation is asked of `v`: the base rule asks one (an evaluator is picked) or a triggered, not overridden rule does.
 *  Ordered by models/evals.ts externalEvals once the version is ready. */
export function externalAsked(s: GameStateV2, v: ModelVersion): boolean {
  const fw = frameworkOf(s);
  if (fw.evaluator !== 'none' && fw.evalDepth !== 'none') return true;
  return fw.rules.some((r) => r.evidence.includes('external') && !overridden(s, r.id, v.id) && !!ruleTriggered(s, r, v));
}
/** The evaluators the framework orders (models/evals.ts Evaluator): government when the agreement is picked, else independent. */
export const externalEvaluator = (s: GameStateV2): 'evalGov' | 'evalIndep' => (frameworkOf(s).evaluator === 'government' ? 'evalGov' : 'evalIndep');

/** Base rule (replaces the eval gate): what a version lacks for any external release. */
export function assessmentBlock(s: GameStateV2, v: ModelVersion): string | undefined {
  const fw = frameworkOf(s);
  if (fw.evalDepth === 'none') return undefined;
  if (v.evals.suiteDay === undefined) return 'Not evaluated yet (your Safety framework asks for evals)';
  if (fw.evaluator !== 'none' && !externallyEvaluated(v)) return 'Needs an external evaluation (your Safety framework)';
  return undefined;
}

/** The framework's reason to refuse an external launch / swap of `v` on `channel`, or undefined. A product is raised to the
 *  minimum its triggered rules ask as it goes live (applyMinimum), so only missing evidence refuses it. Open weights carry no
 *  restraint to raise (RD-P05: a release act with no safeguard the lab keeps): a triggered deploy rule refuses them. */
export function frameworkDeployBlock(s: GameStateV2, v: ModelVersion, channel: string): string | undefined {
  if (!isExternal(channel)) return undefined;
  const base = assessmentBlock(s, v);
  if (base) return base;
  if (channel === 'open') {
    for (const rule of frameworkOf(s).rules) {
      const why = rule.holds === 'deploy' && !overridden(s, rule.id, v.id) ? ruleTriggered(s, rule, v) : undefined;
      if (why) return `Held by your Safety framework ("${rule.label}"): ${why}; open weights carry no restraint, it asks ${LEVEL_LABEL[rule.minLevel]} or higher (or override)`;
    }
    return undefined;
  }
  const h = deployHolds(s, v)[0];
  return h ? `Held by your Safety framework ("${h.rule.label}"): ${h.why}; needs ${h.missing.join(', ')} (or override)` : undefined;
}

/** Versions a training rule reads: every measured, not retired version the lab holds (capability), the internal model
 *  (beliefs: the old red-flag reading). */
function trainingSubjects(s: GameStateV2, rule: FrameworkRule): ModelVersion[] {
  if (rule.trigger.kind === 'belief') {
    const v = internalVersion(s);
    return v ? [v] : [];
  }
  return s.player.models.versions.filter((v) => v.status !== 'retired' && v.status !== 'rolledBack' && v.evals.suiteDay !== undefined);
}

/** Training holds in force today (computed): a triggered, not overridden training rule whose evidence is missing. */
export function trainingHolds(s: GameStateV2): Omit<FrameworkHold, 'since'>[] {
  const out: Omit<FrameworkHold, 'since'>[] = [];
  for (const rule of frameworkOf(s).rules) {
    if (rule.holds !== 'training') continue;
    for (const v of trainingSubjects(s, rule)) {
      if (overridden(s, rule.id, v.id) || !ruleTriggered(s, rule, v)) continue;
      const missing = missingFor(s, rule, v);
      if (missing.length) { out.push({ ruleId: rule.id, versionId: v.id, target: 'training', missing }); break; }
    }
  }
  return out;
}

/** The deep looks the rules ask (CHOICES C5; SPEC-LEVERS §4.1 "framework evidence"): for each triggered, not overridden rule that
 *  asks a look of a version it has none concluded (or open) at that depth, an ask on the red-flag traits, opened by the next
 *  daily step (deepLooks.ts). Depth 1; 2 for the Critical rule. */
export function askFrameworkLooks(s: GameStateV2): void {
  const dept = s.player.safety;
  for (const rule of frameworkOf(s).rules) {
    const depth = rule.look;
    if (!depth) continue;
    for (const v of trainingSubjects(s, rule)) {
      if (overridden(s, rule.id, v.id) || !ruleTriggered(s, rule, v) || concludedLook(s, v.id, depth)) continue;
      if (dept.looks.some((l) => !l.end && l.versionId === v.id && l.why.includes('framework') && l.depth >= depth)) continue;
      if (dept.lookAsks.some((a) => a.why === 'framework' && a.versionId === v.id && a.depth >= depth)) continue;
      dept.lookAsks.push({ day: s.time.day, why: 'framework', versionId: v.id, traits: [...RED_FLAG_TRAITS], depth });
    }
  }
}

// ───────────────────────────── minimum levels ─────────────────────────────

/** A framework rule that asks a minimum level of a deployment for one model: triggered and not overridden. */
export interface RuleAsk { rule: FrameworkRule; versionId: string }
/** The rules that ask a minimum of deployment `d` (RF-S2): for a product, the deploy rules on any model it sells (main and
 *  lineup); for internal AI work, the training rules (they ask it of the AI staff as one deployment). */
export function askingRules(s: GameStateV2, d: Pick<Deployment, 'channel' | 'versionId' | 'lineup'>): RuleAsk[] {
  const out: RuleAsk[] = [];
  if (d.channel === 'open') return out;
  const fw = frameworkOf(s);
  if (d.channel === 'internal') {
    for (const rule of fw.rules) {
      if (rule.holds !== 'training') continue;
      for (const v of trainingSubjects(s, rule)) if (!overridden(s, rule.id, v.id) && ruleTriggered(s, rule, v)) out.push({ rule, versionId: v.id });
    }
    return out;
  }
  for (const vid of [d.versionId, ...(d.lineup ?? [])]) {
    const v = s.player.models.versions.find((x) => x.id === vid);
    if (!v) continue;
    for (const rule of fw.rules) if (rule.holds === 'deploy' && !overridden(s, rule.id, v.id) && ruleTriggered(s, rule, v)) out.push({ rule, versionId: v.id });
  }
  return out;
}

const rankOf = (l: RestraintLevel) => RESTRAINT_LEVELS.indexOf(l);
const kindOf = (d: Pick<Deployment, 'channel'>): RestraintKind => (d.channel === 'internal' ? 'staff' : 'product');
/** The highest level the asks name (undefined: no rule asks). */
export const askedLevel = (asks: readonly RuleAsk[]): RestraintLevel | undefined => asks.reduce<RestraintLevel | undefined>((m, a) => (m === undefined || rankOf(a.rule.minLevel) > rankOf(m) ? a.rule.minLevel : m), undefined);
/** The rank of the highest level a restraint meets (levelMet: every item at or above the level's own); -1 below Light. */
export function metRank(s: GameStateV2, kind: RestraintKind, r: Restraint): number {
  const items = kind === 'staff' ? staffItemsOf(s, r as Restraint<StaffItems>) : productItems(s, r as Restraint<ProductItems>);
  const m = levelMet(s, kind, items).level;
  return m ? rankOf(m) : -1;
}

/** The restraint a deployment has now (a product's created at Standard when absent, without writing it); undefined for open weights. */
const restraintNow = (s: GameStateV2, d: Deployment): Restraint | undefined => (d.channel === 'internal' ? s.player.safety.staff : d.channel === 'open' ? undefined : d.restraint ?? newProductRestraint());

/** The player's own pick: `chosen` while the framework runs the deployment above it, with the watcher picks made since. */
function ownPick(cur: Restraint): Restraint {
  if (!cur.chosen) return { level: cur.level, edits: cur.edits };
  const edits = { ...cur.chosen.edits } as Record<string, unknown>;
  const now = cur.edits as Record<string, unknown>;
  for (const k of ['watcher', 'watchers']) if (now[k] !== undefined) edits[k] = now[k]; else delete edits[k];
  return { level: cur.chosen.level, edits: edits as Restraint['edits'] };
}

/** The restraint the framework leaves a deployment, or undefined when it leaves it as it is: the player's pick raised to the
 *  highest minimum a triggered rule asks (item edits dropped, the watcher picks stay; the pick kept as `chosen`), or the pick
 *  back once no rule asks. */
export function enforcedRestraint(s: GameStateV2, d: Deployment): Restraint | undefined {
  const cur = restraintNow(s, d);
  if (!cur) return undefined;
  const kind = kindOf(d);
  const own = ownPick(cur);
  const min = askedLevel(askingRules(s, d));
  let want: Restraint = own;
  if (min !== undefined && metRank(s, kind, own) < rankOf(min)) want = { ...nextRestraint(s, kind, own, min, {}, false), chosen: { level: own.level, edits: own.edits } };
  else if (!cur.chosen) return undefined;
  return JSON.stringify(want) === JSON.stringify(cur) ? undefined : want;
}

/** Apply the framework's minimums to one live deployment (safety's daily step, and a launch, swap or edit as it goes live);
 *  logs the raise (and the lowering back). True when it changed the restraint. */
export function applyMinimum(s: GameStateV2, d: Deployment, ctx?: SystemCtx): boolean {
  const want = enforcedRestraint(s, d);
  if (!want) return false;
  setRestraint(s, d, want);
  if (!ctx) return true;
  const what = d.channel === 'internal' ? 'AI staff' : depName(s, d.id);
  if (want.chosen) ctx.log('company', `Your Safety framework raised ${what} to ${LEVEL_LABEL[want.level]} (${[...new Set(askingRules(s, d).map((a) => a.rule.label))].join(', ')}); it goes back to ${LEVEL_LABEL[want.chosen.level]} when no rule asks.`, 1, d.id);
  else ctx.log('company', `Your Safety framework no longer asks a minimum of ${what}: back at ${LEVEL_LABEL[want.level]}.`, 1, d.id);
  return true;
}

/** Every live deployment's minimum (the internal AI staff included). Returns the deployments it changed. */
export function applyMinimums(s: GameStateV2, ctx?: SystemCtx): Deployment[] {
  return s.player.deployments.filter((d) => d.status === 'live' && applyMinimum(s, d, ctx));
}

/** An edited or launching product `n` (a copy) as it goes live: raised to the minimum its triggered rules ask. Mutates only
 *  `n`; returns the line the preview states ("Strict (Biological: Critical)"), or none. */
export function withMinimum(s: GameStateV2, n: Deployment): string[] {
  const want = enforcedRestraint(s, n);
  if (!want || n.channel === 'internal' || n.channel === 'open') return [];
  n.restraint = want as Restraint<ProductItems>;
  return [`${LEVEL_LABEL[want.level]} (${[...new Set(askingRules(s, n).map((a) => a.rule.label))].join(', ')})`];
}

/** Frontier training is held today: by a framework hold (the stored holds, refreshed by safety's daily step and read by runs the next day)
 *  or by the player's standing pause (L9). */
export const trainingHeld = (s: GameStateV2) => !!s.player.safety.framework?.playerPause || (s.player.safety.framework?.holds ?? []).some((h) => h.target === 'training');

/** Switch the player's pause of frontier training; running base and post runs pause now, and resume (models/runs.ts) once nothing holds training. */
export function setTrainingPause(s: GameStateV2, on: boolean): void {
  frameworkOf(s).playerPause = on;
  if (on) for (const r of s.player.models.runs) if (r.status === 'running' && (r.kind === 'base' || r.kind === 'post')) r.status = 'paused';
}

const holdKey = (h: Pick<FrameworkHold, 'ruleId' | 'versionId' | 'target' | 'depId'>) => `${h.ruleId}|${h.versionId}|${h.target}|${h.depId ?? ''}`;

/** Refresh the holds: training holds and holds on live external deployments; set / clear `Deployment.held`; log new and
 *  released holds; pause running frontier runs while training is held (runs.ts resumes them when it ends). */
export function refreshFramework(s: GameStateV2, ctx?: SystemCtx): FrameworkHold[] {
  const fw = frameworkOf(s);
  const day = s.time.day;
  const prev = new Map(fw.holds.map((h) => [holdKey(h), h]));
  const next: FrameworkHold[] = [];
  const keep = (h: Omit<FrameworkHold, 'since'>) => next.push({ ...h, since: prev.get(holdKey(h))?.since ?? day });
  for (const h of trainingHolds(s)) keep(h);
  for (const d of s.player.deployments) {
    if (d.status !== 'live' || !isExternal(d.channel)) { delete d.held; continue; }
    // RD-P01a / RD-P03: a product sells its whole lineup (main model and its lineup entries); a hold on any of them
    // holds the product. Open weights (RD-P05) have no restraint: a release, once made, is not held.
    if (d.channel === 'open') { delete d.held; continue; }
    const hs: (ReturnType<typeof deployHolds>[number] & { vid: string })[] = [];
    for (const vid of [d.versionId, ...(d.lineup ?? [])]) {
      const v = s.player.models.versions.find((x) => x.id === vid);
      if (v) for (const h of deployHolds(s, v)) hs.push({ ...h, vid });
    }
    for (const h of hs) keep({ ruleId: h.rule.id, versionId: h.vid, target: 'deploy', depId: d.id, missing: h.missing });
    if (hs.length) d.held = `"${hs[0].rule.label}": ${hs[0].why}; needs ${hs[0].missing.join(', ')}`;
    else delete d.held;
  }
  const label = (id: string) => fw.rules.find((r) => r.id === id)?.label ?? id;
  if (ctx) {
    const nextKeys = new Set(next.map(holdKey));
    for (const h of next) if (!prev.has(holdKey(h))) ctx.log('company', `Safety framework hold (${label(h.ruleId)}): ${h.target === 'training' ? 'frontier training on hold' : `${depName(s, h.depId)} on hold`}; needs ${h.missing.join(', ')}.`, 2, h.versionId);
    for (const h of fw.holds) if (!nextKeys.has(holdKey(h))) ctx.log('company', `Safety framework hold released (${label(h.ruleId)}${h.depId ? `, ${depName(s, h.depId)}` : ''}).`, 1, h.versionId);
  }
  fw.holds = next;
  if (trainingHeld(s)) for (const r of s.player.models.runs) if (r.status === 'running' && (r.kind === 'base' || r.kind === 'post')) r.status = 'paused';
  return next;
}

/** What an override of `ruleId` for `versionId` costs, as stated lines (the override's preview and its record). */
export function overrideConsequences(): { moraleSafety: number; lines: string[] } {
  const lines = [`staff: safety-team morale −${OVERRIDE_COST.moraleSafety} and one red flag (raises the odds of a staff leak)`];
  return { moraleSafety: OVERRIDE_COST.moraleSafety, lines };
}

/** Override a rule for one version: releases its holds on that version (deploy and training). Returns a reason or undefined. */
/** Why an override of this rule for this version is refused (undefined = it goes through); the preview and apply share it. */
export function overrideRefusal(s: GameStateV2, ruleId: string, versionId: string): string | undefined {
  if (!frameworkOf(s).rules.some((r) => r.id === ruleId)) return 'Unknown framework rule';
  if (!s.player.models.versions.some((v) => v.id === versionId)) return 'Unknown version';
  if (overridden(s, ruleId, versionId)) return 'Already overridden';
  return undefined;
}
export function overrideRule(s: GameStateV2, ctx: SystemCtx, ruleId: string, versionId: string): string | undefined {
  const why = overrideRefusal(s, ruleId, versionId);
  if (why) return why;
  const fw = frameworkOf(s);
  const rule = fw.rules.find((r) => r.id === ruleId)!;
  const c = overrideConsequences();
  ctx.bump('morale.safety', -c.moraleSafety, 'Safety framework override', rule.label);
  s.player.security.redFlags++;
  fw.overrides.push({ ruleId, versionId, day: s.time.day, consequences: c.lines });
  ctx.log('company', `Safety framework overridden: "${rule.label}" for ${s.player.models.versions.find((v) => v.id === versionId)?.name ?? versionId}.`, 2, versionId);
  refreshFramework(s, ctx);
  return undefined;
}

/** Edit a rule within limits (data/v2/framework.ts): threshold within the slack of its default, the minimum level only raised,
 *  evidence only added. Returns a reason or undefined. */
export function editRule(s: GameStateV2, ruleId: string, edit: { level?: number; est?: number; minLevel?: RestraintLevel; addEvidence?: FrameworkRule['evidence'][number] }, defaults: readonly FrameworkRule[], slack: { level: number; belief: number }): string | undefined {
  const fw = frameworkOf(s);
  const rule = fw.rules.find((r) => r.id === ruleId);
  const def = defaults.find((r) => r.id === ruleId);
  if (!rule || !def) return 'Unknown framework rule';
  if (edit.level !== undefined) {
    if (rule.trigger.kind !== 'capability' || def.trigger.kind !== 'capability') return 'Not a capability threshold';
    if (Math.abs(edit.level - def.trigger.level) > slack.level + 1e-9) return `Threshold must stay within ${slack.level} levels of ${def.trigger.level}`;
    rule.trigger.level = edit.level;
  }
  if (edit.est !== undefined) {
    if (rule.trigger.kind !== 'belief' || def.trigger.kind !== 'belief') return 'Not a belief threshold';
    if (Math.abs(edit.est - def.trigger.est) > slack.belief + 1e-9) return `Threshold must stay within ${Math.round(slack.belief * 100)} pts of ${Math.round(def.trigger.est * 100)}%`;
    rule.trigger.est = edit.est;
  }
  if (edit.minLevel !== undefined) {
    if (rankOf(edit.minLevel) < rankOf(def.minLevel)) return `The minimum level stays at ${LEVEL_LABEL[def.minLevel]} or higher`;
    rule.minLevel = edit.minLevel;
  }
  if (edit.addEvidence && !rule.evidence.includes(edit.addEvidence)) rule.evidence.push(edit.addEvidence);
  return undefined;
}
