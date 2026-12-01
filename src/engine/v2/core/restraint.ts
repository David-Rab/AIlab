// Restraint state and its resolver (SPEC-LEVERS §3.1, §3.4; safety rework task L1). Output only: no RNG, no tick.
//
// A deployment's restraint is `{level, edits}`: a product's on `Deployment.restraint`, the lab's AI staff as one deployment
// on `SafetyDept.staff`. `restraintItems(d, s)` resolves it into the items the engine reads:
//   1. the level's value for every item (data/v2/restraint.ts); a level that holds a control deferral takes Ctrl-Z
//      resampling once the lab owns it (T-RESAMPLE), "the strongest owned" is a rule, not a choice;
//   2. the edits on top (an edit replaces the level's value for that item; raising or lowering is free here: the framework
//      minimums and their override come with L4/L5);
//   3. unlock fallbacks: an item the lab does not own resolves to the strongest owned one or none (resample → defer 20%,
//      comms lockdown → off).
// "The highest level met" is the highest level whose every ordered item the resolved items meet; the deployment is
// shown as that level, marked "edited" when the resolved items differ from it (a watcher pick is not on the ladder).
// Open weights carry no restraint (undefined).
import { CONTROL, CONTROL_SETTINGS, CONTROL_TRUSTED_COST, CONTROL_UPGRADE, ITEM_ORDER, LEVEL_LABEL, LOCKDOWN, LOCKDOWN_ITEM, MISUSE, MONITOR_BUDGET, RESTRAINT_LEVELS, RESTRICT, RESTRICT_ON, REVIEW, SPOT, type RestraintKind } from '../../../data/v2/restraint';
import { SAFEGUARD_DG } from '../../../data/v2/serving';
import { AGENT_USES } from '../../../data/v2/agents';
import type { AgentUse, ControlItem, Deployment, GameStateV2, JobRestraintOut, ProductItems, ProductRestraintOut, Restraint, RestraintLevel, RestraintOut, StaffItems } from '../types';

const owns = (s: GameStateV2, id: string) => !!s.player.safety.items[id];

/** Resample once owned for any held deferral; a setting not owned falls back to the strongest owned one. */
const strongestOwned = (s: GameStateV2, c: ControlItem): ControlItem =>
  c === 'resample' && !owns(s, CONTROL_UPGRADE.needs) ? 'defer20' : c;

/** The level's value of a control item, before edits: a deferral takes resampling once owned. */
const levelControl = (s: GameStateV2, kind: RestraintKind, i: number): ControlItem => {
  const c = CONTROL[kind][i];
  return c !== 'off' && owns(s, CONTROL_UPGRADE.needs) ? CONTROL_UPGRADE.to : c;
};

const idx = (level: RestraintLevel) => RESTRAINT_LEVELS.indexOf(level);

/** A product level's items (no edits). */
export function productLevelItems(s: GameStateV2, level: RestraintLevel): ProductItems {
  const i = idx(level);
  return { misuse: MISUSE[i], monitorBudget: MONITOR_BUDGET.product[i], control: levelControl(s, 'product', i), restrict: RESTRICT_ON[i] };
}
/** The AI staff level's items (no edits; the comms lockdown only once owned). */
export function staffLevelItems(s: GameStateV2, level: RestraintLevel): StaffItems {
  const i = idx(level);
  return { monitorBudget: MONITOR_BUDGET.staff[i], control: levelControl(s, 'staff', i), review: REVIEW[i], spot: SPOT[i], lockdown: LOCKDOWN[i] && owns(s, LOCKDOWN_ITEM), watchers: {} };
}

/** A product's resolved items (level, edits, unlock fallbacks). */
export function productItems(s: GameStateV2, r: Restraint<ProductItems>): ProductItems {
  const m = { ...productLevelItems(s, r.level), ...r.edits };
  return { ...m, control: strongestOwned(s, m.control) };
}
/** The resolved items of an AI staff restraint `r` (the state's, or a candidate for a preview). */
export function staffItemsOf(s: GameStateV2, r: Restraint<StaffItems>): StaffItems {
  const m = { ...staffLevelItems(s, r.level), ...r.edits };
  return { ...m, control: strongestOwned(s, m.control), lockdown: m.lockdown && owns(s, LOCKDOWN_ITEM), watchers: { ...r.edits.watchers } };
}
/** The AI staff's resolved items. */
export const staffItems = (s: GameStateV2): StaffItems => staffItemsOf(s, s.player.safety.staff);

/** A deployment's resolved items: the AI staff's for the internal deployment, a product's own, undefined for open weights
 *  (no restraint). */
export function restraintItems(d: Deployment, s: GameStateV2): ProductItems | StaffItems | undefined {
  if (d.channel === 'internal') return staffItems(s);
  if (d.channel === 'open') return undefined;
  return productItems(s, d.restraint ?? { level: 'standard', edits: {} });
}

// ───────────────────────────── the output slot (read side) ─────────────────────────────
// Safety's daily step writes what each restraint costs and watches (safety/restraintOut.ts, SPEC-HARM §2.11 O2); every
// reader outside safety reads it here and never resolves the items itself (scripts/v2/restraint.ts guards it).

/** No restraint: everything kept, nothing spent, nothing watched. */
export const NO_JOB_OUT: JobRestraintOut = { workKept: 1, monitorSpend: 0, controlSpend: 0, coverage: 0 };
/** Open weights: no restraint. */
export const NO_PRODUCT_OUT: ProductRestraintOut = { usageKept: 1, restrictKept: 1, monitorSpend: 0, controlSpend: 0, coverage: 0, dG: 0 };
/** The output slot before safety's first write. */
export function emptyRestraintOut(): RestraintOut {
  const jobs = {} as Record<AgentUse, JobRestraintOut>;
  for (const u of AGENT_USES) jobs[u] = { ...NO_JOB_OUT };
  return { jobs, products: {}, reviewStaff: 0, spotStaff: 0 };
}
/** An AI staff job's restraint outputs as safety last wrote them. */
export const jobOut = (s: GameStateV2, use: AgentUse): JobRestraintOut => s.player.safety.restraintOut.jobs[use] ?? NO_JOB_OUT;
/** What a product's resolved items cost and keep, before any watcher is picked: usage kept (the restriction's × the control
 *  protocol's usefulness at the full trusted gap: products have no measured gap), the trusted model's compute, the misuse
 *  filter's capability cost. Pure on the items, so a product launched since safety's last step is filtered at its level on
 *  its first day (the lead's decision, L4); safety's step then adds the watcher's spend and coverage. */
export function productOutOf(it: ProductItems): ProductRestraintOut {
  const setting = it.control === 'off' ? undefined : it.control;
  const restrictKept = it.restrict ? RESTRICT : 1;
  return {
    usageKept: restrictKept * (setting ? CONTROL_SETTINGS[setting].usefulness : 1), restrictKept, monitorSpend: 0,
    controlSpend: setting ? CONTROL_SETTINGS[setting].deferShare * CONTROL_TRUSTED_COST : 0, coverage: 0, dG: SAFEGUARD_DG[it.misuse],
  };
}
/** A product's restraint outputs as safety last wrote them; none yet (launched since its last step): the pure default at
 *  the product's level. Open weights carry no restraint. */
export function productOut(s: GameStateV2, d: Pick<Deployment, 'id' | 'channel' | 'restraint'>): ProductRestraintOut {
  const w = s.player.safety.restraintOut.products[d.id];
  if (w) return w;
  return d.channel === 'open' || d.channel === 'internal' ? NO_PRODUCT_OUT : productOutOf(productItems(s, d.restraint ?? newProductRestraint()));
}

// ───────────────────────────── the highest level met ─────────────────────────────

const rank = <T extends string>(order: readonly T[], v: T) => order.indexOf(v);
/** True when `a` meets `b` on every ordered item (control, misuse, monitor budget, review, spot-checks, lockdown,
 *  restriction). */
function meets(a: ProductItems | StaffItems, b: ProductItems | StaffItems): boolean {
  if (a.monitorBudget < b.monitorBudget - 1e-12 || rank(ITEM_ORDER.control, a.control) < rank(ITEM_ORDER.control, b.control)) return false;
  if ('misuse' in a && 'misuse' in b) return rank(ITEM_ORDER.misuse, a.misuse) >= rank(ITEM_ORDER.misuse, b.misuse) && (a.restrict || !b.restrict);
  if ('review' in a && 'review' in b) return (a.review || !b.review) && a.spot >= b.spot - 1e-12 && (a.lockdown || !b.lockdown);
  return false;
}
const sameItems = (a: ProductItems | StaffItems, b: ProductItems | StaffItems) => meets(a, b) && meets(b, a);

/** What a chosen level falls back on (its items not owned yet), in player language. */
export function fallbackNotes(s: GameStateV2, kind: RestraintKind, level: RestraintLevel): string[] {
  const i = idx(level);
  const out: string[] = [];
  if (kind === 'staff' && LOCKDOWN[i] && !owns(s, LOCKDOWN_ITEM)) out.push('comms lockdown not owned yet: the item is absent');
  const c = CONTROL[kind][i];
  if (c !== 'off' && !owns(s, CONTROL_UPGRADE.needs)) out.push(`resampling not owned yet: ${c === 'defer10' ? 'defer 10%' : 'defer 20%'}`);
  return out;
}

export interface LevelMet {
  /** The highest level whose every ordered item the deployment meets; undefined = below Light. */
  level?: RestraintLevel;
  /** The resolved items differ from that level's own. */
  edited: boolean;
  /** "Standard", "Standard (edited)", "Below Light (edited)". */
  label: string;
  /** What the chosen level falls back on (fallbackNotes). */
  notes: string[];
}
/** The highest level met by resolved `items` of `kind` (a product or the AI staff). */
export function levelMet(s: GameStateV2, kind: RestraintKind, items: ProductItems | StaffItems, chosen?: RestraintLevel): LevelMet {
  const at = (l: RestraintLevel) => (kind === 'staff' ? staffLevelItems(s, l) : productLevelItems(s, l));
  let met: RestraintLevel | undefined;
  for (const l of RESTRAINT_LEVELS) if (meets(items, at(l))) met = l;
  const edited = !met || !sameItems(items, at(met));
  return { level: met, edited, label: `${met ? LEVEL_LABEL[met] : 'Below Light'}${edited ? ' (edited)' : ''}`, notes: chosen ? fallbackNotes(s, kind, chosen) : [] };
}
/** The highest level met by a deployment (undefined for open weights). */
export function deploymentLevel(d: Deployment, s: GameStateV2): LevelMet | undefined {
  const items = restraintItems(d, s);
  const r = d.channel === 'internal' ? s.player.safety.staff : d.restraint ?? newProductRestraint();
  return items ? levelMet(s, d.channel === 'internal' ? 'staff' : 'product', items, r.level) : undefined;
}

// ───────────────────────────── writers (safety's actions only) ─────────────────────────────

/** A product's launch restraint: its own or the Standard level. */
export const newProductRestraint = (level: RestraintLevel = 'standard', edits: Partial<ProductItems> = {}): Restraint<ProductItems> => ({ level, edits: { ...edits } });
/** The restraint a deployment edits: the AI staff's (internal), a product's own (created at Standard when absent);
 *  undefined for open weights. */
export function restraintOf(d: Deployment, s: GameStateV2): Restraint | undefined {
  if (d.channel === 'internal') return s.player.safety.staff;
  if (d.channel === 'open') return undefined;
  return (d.restraint ??= newProductRestraint());
}

/** The AI staff restraint at game start: today's default deployment (review on, no control protocol, no lockdown, no
 *  spot-checks) is the Light level with human review raised (SPEC-LEVERS' own default, Standard, is the lead's call at
 *  L14: it would add 2% spot-checks and a 5% monitor budget and drop the review). Every job is watched at the level's
 *  monitor budget by the watcher rule's pick (safety/watchers.ts). */
export const initialStaffRestraint = (): Restraint<StaffItems> => ({ level: 'light', edits: { review: true } });

/** SPEC-LEVERS §3.3, AI 2027 fn 51: a watcher whose FLOP per token is `ratio` of the watched model's, on a monitor budget
 *  `budget` (share of the watched job's compute or the product's serving need), watches min(1, budget ÷ ratio) of the
 *  actions and uses min(budget, ratio) of the watched compute (a budget beyond full watch is not spent). No watcher
 *  (ratio 0): nothing watched, nothing spent. watchTerms(0.05, 0.1) = {coverage 0.5, spend 0.05}. */
export function watchTerms(budget: number, ratio: number): { coverage: number; spend: number } {
  if (!(ratio > 0) || !(budget > 0)) return { coverage: 0, spend: 0 };
  return { coverage: Math.min(1, budget / ratio), spend: Math.min(budget, ratio) };
}

/** The player's pick of a product's watcher (an edit: a model id; absent = the watcher rule). */
export const productWatcher = (d: Pick<Deployment, 'restraint'>): string | undefined => d.restraint?.edits.watcher;
/** The player's pick of an AI staff job's watcher (an edit: a model id; absent = the watcher rule). */
export const staffWatcher = (s: GameStateV2, use: AgentUse): string | undefined => s.player.safety.staff.edits.watchers?.[use];
/** Set (or clear, with undefined: back to the rule) a product's watcher edit. */
export function setProductWatcher(d: Deployment, id: string | undefined) {
  if (d.channel === 'internal' || d.channel === 'open') return;
  const r = (d.restraint ??= newProductRestraint());
  if (id) r.edits.watcher = id;
  else delete r.edits.watcher;
}
/** Set (or clear: back to the rule) the watcher edit of an AI staff job. */
export function setStaffWatcher(s: GameStateV2, use: AgentUse, id: string | undefined) {
  const w = (s.player.safety.staff.edits.watchers ??= {});
  if (id) w[use] = id;
  else delete w[use];
}

/** A product's restraint for editing (created at Standard when absent); undefined for the internal deployment and open weights. */
export function productRestraintOf(d: Deployment): Restraint<ProductItems> | undefined {
  if (d.channel === 'internal' || d.channel === 'open') return undefined;
  return (d.restraint ??= newProductRestraint());
}
/** Set a product's misuse filter as an edit on its restraint. */
export function setMisuse(d: Deployment, m: ProductItems['misuse']) {
  const r = productRestraintOf(d);
  if (r) r.edits.misuse = m;
}
/** Replace the AI staff's restraint (the agents action applies a hypothetical-checked change of the watchers). */
export function setStaffRestraint(s: GameStateV2, r: Restraint<StaffItems>) {
  s.player.safety.staff = r;
}
/** Replace a deployment's restraint: the AI staff's for the internal deployment, a product's own (safety.restraint). */
export function setRestraint(s: GameStateV2, d: Deployment, r: Restraint) {
  if (d.channel === 'internal') s.player.safety.staff = r as Restraint<StaffItems>;
  else if (d.channel !== 'open') d.restraint = r as Restraint<ProductItems>;
}

/** The restraint a pick leaves: `level` with the item edits `edits` on top. A different level drops the item edits (the
 *  watcher picks stay: they are not on the ladder); the same level keeps them and adds `edits`. An edit equal to the
 *  level's own value is no edit (`keepItems` false: the pure level, previews). A pure function of the current restraint (previews and the action share it). */
export function nextRestraint(s: GameStateV2, kind: RestraintKind, cur: Restraint, level: RestraintLevel, edits: Partial<ProductItems & StaffItems>, keepItems = level === cur.level): Restraint {
  const old = cur.edits as Partial<ProductItems & StaffItems>;
  const { watcher, watchers, ...items } = edits;
  const keep: Partial<ProductItems & StaffItems> = { ...(keepItems ? { ...old, watcher: undefined, watchers: undefined } : {}), ...items };
  const own = (kind === 'staff' ? staffLevelItems(s, level) : productLevelItems(s, level)) as unknown as Record<string, unknown>;
  const out = keep as Record<string, unknown>;
  for (const k of Object.keys(out)) if (out[k] === undefined || out[k] === own[k]) delete out[k];
  const pick = 'watcher' in edits ? watcher : old.watcher;
  if (pick) keep.watcher = pick;
  const picks = Object.fromEntries(Object.entries({ ...old.watchers, ...watchers }).filter(([, v]) => v));
  if (Object.keys(picks).length) keep.watchers = picks;
  return { level, edits: keep };
}
