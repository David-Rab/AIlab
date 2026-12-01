// The restrain action's logic (SPEC-LEVERS §3.2-3.4, task L4): `safety.restraint {deploymentId | 'staff', level, ...item edits,
// override?}` sets one restraint level on a deployment (a product, or the AI staff as one) and, under it, item edits.
// Output: a plan (the restraint the pick leaves, the framework rules it falls below) and the writer; no RNG.
//
// Params: `deploymentId` ('staff' = the AI staff), `level`, optional item edits named as the items are (monitorBudget,
// control, misuse, restrict on a product; monitorBudget, control, review, spot, lockdown on the AI staff), the watcher
// picks (`watcher` on a product, `watchers.<job>` on the AI staff; '' = back to the watcher rule) and `override`.
// A different level drops the item edits; the same level adds to them (core/restraint.ts nextRestraint).
//
// Below a framework minimum: the pick leaves some safeguard a triggered, not overridden rule asks of this deployment
// unmet (today's rule safeguards, until L5 gives rules a minimum level). It is refused unless `override` is set; with
// it, every such (rule, model) is overridden in the same act, at the stated cost (morale, a red flag; framework.ts).
import { ITEM_ORDER, LEVEL_LABEL, MONITOR_BUDGET, RESTRAINT_LEVELS, SPOT } from '../../../data/v2/restraint';
import { AGENT_USES } from '../../../data/v2/agents';
import { cannotAdd } from '../core/safeguards';
import { nextRestraint, setRestraint } from '../core/restraint';
import type { RestraintKind } from '../../../data/v2/restraint';
import type { AgentUse, ControlItem, Deployment, GameStateV2, ProductItems, Restraint, RestraintLevel, StaffItems, SystemCtx } from '../types';
import { askingRules, refreshFramework, overrideRule, safeguardMet, type RuleAsk } from './framework';
import { versionById } from './common';

type P = Record<string, number | string | boolean>;
type Edits = Partial<ProductItems & StaffItems>;

/** The deployment a pick is on and the restraint it leaves. */
export interface RestrainPlan {
  d?: Deployment; // set unless refused
  kind: RestraintKind;
  /** The restraint now and the restraint the pick leaves. */
  cur: Restraint;
  next: Restraint;
  /** The rules (per model) the pick leaves unmet: each is overridden by `override`. */
  below: RuleAsk[];
  error?: string;
}

const PRODUCT_KEYS = ['monitorBudget', 'control', 'misuse', 'restrict', 'watcher'];
const STAFF_KEYS = ['monitorBudget', 'control', 'review', 'spot', 'lockdown'];

/** The AI staff's deployment (the internal one), or a live product by id. */
export function restrainDeployment(s: GameStateV2, id: string): Deployment | undefined {
  if (id === 'staff') return s.player.deployments.find((d) => d.channel === 'internal' && d.status !== 'withdrawn');
  return s.player.deployments.find((d) => d.id === id && d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
}

const live = (s: GameStateV2, id: string) => { const v = versionById(s, id); return !!v && v.status !== 'retired' && v.status !== 'rolledBack'; };
const CONTROLS = ITEM_ORDER.control as readonly string[];
const MISUSES = ITEM_ORDER.misuse as readonly string[];

/** One param as an item edit, or the reason it is refused. */
function editOf(s: GameStateV2, kind: RestraintKind, key: string, v: number | string | boolean): { set?: (e: Edits) => void; error?: string } {
  const ok = (kind === 'staff' ? STAFF_KEYS : PRODUCT_KEYS).includes(key);
  if (!ok) return { error: `${kind === 'staff' ? 'The AI staff have' : 'A product has'} no "${key}" item` };
  if (key === 'monitorBudget') return MONITOR_BUDGET[kind].includes(Number(v)) ? { set: (e) => { e.monitorBudget = Number(v); } } : { error: `Monitor budget is one of ${MONITOR_BUDGET[kind].map((x) => `${Math.round(x * 100)}%`).join(', ')}` };
  if (key === 'spot') return SPOT.includes(Number(v)) ? { set: (e) => { e.spot = Number(v); } } : { error: 'Spot-checks are none, 2% or 10%' };
  if (key === 'control') {
    if (typeof v !== 'string' || !CONTROLS.includes(v)) return { error: 'Control protocol is off, defer10, defer20 or resample' };
    const why = v === 'off' ? undefined : cannotAdd(s, { channel: kind === 'staff' ? 'internal' : 'api', status: 'live' } as Deployment, 'control', v as Exclude<ControlItem, 'off'>);
    return why ? { error: why } : { set: (e) => { e.control = v as ControlItem; } };
  }
  if (key === 'misuse') return typeof v === 'string' && MISUSES.includes(v) ? { set: (e) => { e.misuse = v as ProductItems['misuse']; } } : { error: 'Misuse filter is policy, classifiers or hardened' };
  if (key === 'watcher') return v === '' || (typeof v === 'string' && live(s, v)) ? { set: (e) => { e.watcher = v === '' ? undefined : String(v); } } : { error: 'Pick a live watcher model' };
  // booleans: restrict (product), review, lockdown (AI staff)
  if (typeof v !== 'boolean') return { error: `${key} is on or off` };
  if (key === 'lockdown' && v) {
    const why = cannotAdd(s, { channel: 'internal', status: 'live' } as Deployment, 'lockdown');
    if (why) return { error: why };
  }
  return { set: (e) => { (e as Record<string, boolean>)[key] = v; } };
}

/** The item edits the params ask for (the keys above, and `watchers.<job>`), or the reason one is refused. */
function parseEdits(s: GameStateV2, kind: RestraintKind, p: P): { edits: Edits; error?: string } {
  const edits: Edits = {};
  const watchers: Partial<Record<AgentUse, string | undefined>> = {};
  for (const key of Object.keys(p)) {
    const v = p[key];
    if (key === 'deploymentId' || key === 'level' || key === 'override') continue;
    if (key.startsWith('watchers.')) {
      const use = key.slice(9) as AgentUse;
      if (kind !== 'staff' || !AGENT_USES.includes(use)) return { edits, error: `No AI staff job "${use}"` };
      if (v !== '' && !(typeof v === 'string' && live(s, v))) return { edits, error: 'Pick a live watcher model' };
      watchers[use] = v === '' ? undefined : String(v);
      continue;
    }
    const e = editOf(s, kind, key, v);
    if (e.error) return { edits, error: e.error };
    e.set?.(edits);
  }
  if (Object.keys(watchers).length) edits.watchers = watchers as StaffItems['watchers'];
  return { edits };
}

/** Rules a restraint leaves unmet on `d`: a triggered, not overridden rule asks safeguards the restraint does not hold. */
export function belowMinimum(s: GameStateV2, d: Deployment | undefined, r: Restraint): RuleAsk[] {
  if (!d) return [];
  const staff = d.channel === 'internal';
  const h: GameStateV2 = staff ? { ...s, player: { ...s.player, safety: { ...s.player.safety, staff: r as Restraint<StaffItems> } } } : s;
  const cand = staff ? undefined : { restraint: r as Restraint<ProductItems> };
  return askingRules(s, d).filter((a) => a.rule.safeguards.some((g) => !safeguardMet(h, g, a.rule.holds, cand)));
}

/** The lowest level that meets every rule asking something of `d` (none asking: Light). */
export function minimumLevel(s: GameStateV2, d: Deployment | undefined): RestraintLevel {
  const kind: RestraintKind = d?.channel === 'internal' ? 'staff' : 'product';
  const cur = restraintNow(s, d);
  for (const l of RESTRAINT_LEVELS) if (!belowMinimum(s, d, nextRestraint(s, kind, cur, l, {}, false)).length) return l;
  return 'locked';
}

/** The restraint a deployment has now (a product's created at Standard when absent, without writing it). */
function restraintNow(s: GameStateV2, d: Deployment | undefined): Restraint {
  if (!d || d.channel === 'internal') return s.player.safety.staff;
  return d.restraint ?? { level: 'standard', edits: {} };
}

/** What a pick does: the restraint it leaves and the rules it falls below, or why it is refused. */
export function restrainPlan(s: GameStateV2, p: P): RestrainPlan {
  const id = typeof p.deploymentId === 'string' ? p.deploymentId : '';
  const d = restrainDeployment(s, id);
  const kind: RestraintKind = id === 'staff' ? 'staff' : 'product';
  const cur = restraintNow(s, d ?? undefined);
  const fail = (error: string): RestrainPlan => ({ d, kind, cur, next: cur, below: [], error });
  if (!d) return fail(id === 'staff' ? 'No AI staff deployment' : 'Pick one of your products or the AI staff');
  const level = p.level as RestraintLevel;
  if (!RESTRAINT_LEVELS.includes(level)) return fail('Pick a level: light, standard, strict or locked');
  const { edits, error } = parseEdits(s, kind, p);
  if (error) return fail(error);
  const next = nextRestraint(s, kind, cur, level, edits);
  return { d, kind, cur, next, below: belowMinimum(s, d, next) };
}

/** What a below-minimum pick says: the rules it overrides, in player terms. */
export function belowText(below: readonly RuleAsk[]): string {
  return [...new Set(below.map((a) => a.rule.label))].join(', ');
}

/** The refusal of a plan (undefined = it goes through with these params). */
export function restrainRefusal(plan: RestrainPlan, override: boolean): string | undefined {
  if (plan.error) return plan.error;
  if (plan.below.length && !override) return `Below your framework: ${belowText(plan.below)} asks more than this. Choose a higher level, or override (safety morale and a red flag each).`;
  return undefined;
}

/** Apply a plan: override the rules it falls below, then write the restraint. */
export function applyRestrain(s: GameStateV2, ctx: SystemCtx, p: P): string | undefined {
  const plan = restrainPlan(s, p);
  const why = restrainRefusal(plan, p.override === true);
  if (why) return why;
  for (const a of plan.below) overrideRule(s, ctx, a.rule.id, a.versionId);
  const d = plan.d!;
  const before = plan.cur.level;
  setRestraint(s, d, plan.next);
  refreshFramework(s, ctx);
  const edited = Object.keys(plan.next.edits).some((k) => k !== 'watcher' && k !== 'watchers');
  if (plan.next.level !== before || edited) ctx.log('company', `Restraint on ${plan.kind === 'staff' ? 'AI staff' : d.channel}: ${LEVEL_LABEL[plan.next.level]}${edited ? ' (edited)' : ''}.`, 1, d.id);
  return undefined;
}
