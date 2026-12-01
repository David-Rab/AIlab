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
  d: Deployment;
  kind: RestraintKind;
  /** The restraint now and the restraint the pick leaves. */
  cur: Restraint;
  next: Restraint;
  /** The rules (per model) the pick leaves unmet: each is overridden by `override`. */
  below: RuleAsk[];
}

const PRODUCT_KEYS = ['monitorBudget', 'control', 'misuse', 'restrict', 'watcher'];
const STAFF_KEYS = ['monitorBudget', 'control', 'review', 'spot', 'lockdown'];

/** The AI staff's deployment (the internal one), or a live product by id. */
export function restrainDeployment(s: GameStateV2, id: string): Deployment | undefined {
  if (id === 'staff') return s.player.deployments.find((d) => d.channel === 'internal' && d.status !== 'withdrawn');
  return s.player.deployments.find((d) => d.id === id && d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
}

const live = (s: GameStateV2, id: string) => { const v = versionById(s, id); return !!v && v.status !== 'retired' && v.status !== 'rolledBack'; };
const isIn = (list: readonly string[], v: unknown): v is string => typeof v === 'string' && list.includes(v);
const pctList = (xs: readonly number[]) => xs.map((x) => `${Math.round(x * 100)}%`).join(', ');
const asDep = (channel: Deployment['channel']) => ({ channel, status: 'live' }) as Deployment;

type Parsed = { set: (e: Edits) => void } | string;
/** One item param as an edit, or the reason it is refused (the unlocks are cannotAdd's). */
const ITEM_EDIT: Record<string, (s: GameStateV2, kind: RestraintKind, v: number | string | boolean) => Parsed> = {
  monitorBudget: (_s, kind, v) => (MONITOR_BUDGET[kind].includes(Number(v)) ? { set: (e) => { e.monitorBudget = Number(v); } } : `Monitor budget is one of ${pctList(MONITOR_BUDGET[kind])}`),
  spot: (_s, _k, v) => (SPOT.includes(Number(v)) ? { set: (e) => { e.spot = Number(v); } } : 'Spot-checks are none, 2% or 10%'),
  control: (s, kind, v) => {
    if (!isIn(ITEM_ORDER.control, v)) return 'Control protocol is off, defer10, defer20 or resample';
    const why = v === 'off' ? undefined : cannotAdd(s, asDep(kind === 'staff' ? 'internal' : 'api'), 'control', v as Exclude<ControlItem, 'off'>);
    return why ?? { set: (e) => { e.control = v as ControlItem; } };
  },
  misuse: (_s, _k, v) => (isIn(ITEM_ORDER.misuse, v) ? { set: (e) => { e.misuse = v as ProductItems['misuse']; } } : 'Misuse filter is policy, classifiers or hardened'),
  watcher: (s, _k, v) => (v === '' || (typeof v === 'string' && live(s, v)) ? { set: (e) => { e.watcher = v === '' ? undefined : String(v); } } : 'Pick a live watcher model'),
  restrict: (_s, _k, v) => (typeof v === 'boolean' ? { set: (e) => { e.restrict = v; } } : 'Restriction is on or off'),
  review: (_s, _k, v) => (typeof v === 'boolean' ? { set: (e) => { e.review = v; } } : 'Human review is on or off'),
  lockdown: (s, _k, v) => {
    if (typeof v !== 'boolean') return 'Comms lockdown is on or off';
    return (v ? cannotAdd(s, asDep('internal'), 'lockdown') : undefined) ?? { set: (e) => { e.lockdown = v; } };
  },
};

/** A `watchers.<job>` param: the job and its pick ('' = back to the watcher rule), or the reason it is refused. */
function watcherParam(s: GameStateV2, kind: RestraintKind, key: string, v: number | string | boolean): { use: AgentUse; id?: string } | string {
  const use = key.slice(9) as AgentUse;
  if (kind !== 'staff' || !AGENT_USES.includes(use)) return `No AI staff job "${use}"`;
  if (v !== '' && !(typeof v === 'string' && live(s, v))) return 'Pick a live watcher model';
  return { use, id: v === '' ? undefined : String(v) };
}

/** The item edits the params ask for (the keys above, and `watchers.<job>`), or the reason one is refused. */
function parseEdits(s: GameStateV2, kind: RestraintKind, p: P): Edits | string {
  const edits: Edits = {};
  const watchers: Partial<Record<AgentUse, string | undefined>> = {};
  for (const key of Object.keys(p).filter((k) => k !== 'deploymentId' && k !== 'level' && k !== 'override')) {
    if (key.startsWith('watchers.')) {
      const w = watcherParam(s, kind, key, p[key]);
      if (typeof w === 'string') return w;
      watchers[w.use] = w.id;
      continue;
    }
    if (!(kind === 'staff' ? STAFF_KEYS : PRODUCT_KEYS).includes(key)) return `${kind === 'staff' ? 'The AI staff have' : 'A product has'} no "${key}" item`;
    const e = ITEM_EDIT[key](s, kind, p[key]);
    if (typeof e === 'string') return e;
    e.set(edits);
  }
  if (Object.keys(watchers).length) edits.watchers = watchers as StaffItems['watchers'];
  return edits;
}

/** Rules a restraint leaves unmet on `d`: a triggered, not overridden rule asks safeguards the restraint does not hold. */
export function belowMinimum(s: GameStateV2, d: Deployment, r: Restraint): RuleAsk[] {
  const staff = d.channel === 'internal';
  const h: GameStateV2 = staff ? { ...s, player: { ...s.player, safety: { ...s.player.safety, staff: r as Restraint<StaffItems> } } } : s;
  const cand = staff ? undefined : { restraint: r as Restraint<ProductItems> };
  return askingRules(s, d).filter((a) => a.rule.safeguards.some((g) => !safeguardMet(h, g, a.rule.holds, cand)));
}

/** The restraint a deployment has now (a product's created at Standard when absent, without writing it). */
const restraintNow = (s: GameStateV2, d: Deployment): Restraint => (d.channel === 'internal' ? s.player.safety.staff : d.restraint ?? { level: 'standard', edits: {} });

/** The lowest level that meets every rule asking something of `d` (none asking: Light). */
export function minimumLevel(s: GameStateV2, d: Deployment): RestraintLevel {
  const kind: RestraintKind = d.channel === 'internal' ? 'staff' : 'product';
  const cur = restraintNow(s, d);
  return RESTRAINT_LEVELS.find((l) => !belowMinimum(s, d, nextRestraint(s, kind, cur, l, {}, false)).length) ?? 'locked';
}

/** What a pick does: the restraint it leaves and the rules it falls below, or why it is refused. */
export function restrainPlan(s: GameStateV2, p: P): RestrainPlan | string {
  const id = typeof p.deploymentId === 'string' ? p.deploymentId : '';
  const d = restrainDeployment(s, id);
  if (!d) return id === 'staff' ? 'No AI staff deployment' : 'Pick one of your products or the AI staff';
  if (!isIn(RESTRAINT_LEVELS, p.level)) return 'Pick a level: light, standard, strict or locked';
  const kind: RestraintKind = id === 'staff' ? 'staff' : 'product';
  const edits = parseEdits(s, kind, p);
  if (typeof edits === 'string') return edits;
  const next = nextRestraint(s, kind, restraintNow(s, d), p.level as RestraintLevel, edits);
  return { d, kind, cur: restraintNow(s, d), next, below: belowMinimum(s, d, next) };
}

/** What a below-minimum pick says: the rules it overrides, in player terms. */
export const belowText = (below: readonly RuleAsk[]): string => [...new Set(below.map((a) => a.rule.label))].join(', ');

/** The refusal of a plan (undefined = it goes through with these params). */
export function restrainRefusal(s: GameStateV2, plan: RestrainPlan, override: boolean): string | undefined {
  if (!plan.below.length || override) return undefined;
  return `Below your framework: ${belowText(plan.below)} asks for ${LEVEL_LABEL[minimumLevel(s, plan.d)]} or higher. Choose that, or override (safety morale and a red flag each).`;
}

/** Apply a plan: override the rules it falls below, then write the restraint. */
export function applyRestrain(s: GameStateV2, ctx: SystemCtx, p: P): string | undefined {
  const plan = restrainPlan(s, p);
  if (typeof plan === 'string') return plan;
  const why = restrainRefusal(s, plan, p.override === true);
  if (why) return why;
  for (const a of plan.below) overrideRule(s, ctx, a.rule.id, a.versionId);
  setRestraint(s, plan.d, plan.next);
  refreshFramework(s, ctx);
  const edited = Object.keys(plan.next.edits).some((k) => k !== 'watcher' && k !== 'watchers');
  if (plan.next.level !== plan.cur.level || edited) ctx.log('company', `Restraint on ${plan.kind === 'staff' ? 'AI staff' : plan.d.channel}: ${LEVEL_LABEL[plan.next.level]}${edited ? ' (edited)' : ''}.`, 1, plan.d.id);
  return undefined;
}
