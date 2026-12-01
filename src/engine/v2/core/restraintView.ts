// The restrain preview (SPEC-LEVERS §3.2, §3.5; safety rework L4): what one restraint on a deployment (a product, or the AI
// staff as one) costs and stops, on the BELIEF view. A view: it builds the state as safety's next daily step leaves it for
// the restraint (the watcher rule's picks, then the output slot: safety/restraintOut.ts afterSafetyStep) and reads the
// believed act table, the believed control protocol and the slot from it, so the lines are what the next day applies
// (scripts/v2/restrain.ts). Pure on copies of the state; no RNG. Above the safety unit (it reads safety's tables), like
// packageView.
import { AGENT_USES } from '../../../data/v2/agents';
import type { ActGroup } from '../../../data/v2/danger';
import { LEVEL_LABEL, RESTRAINT_LEVELS, type RestraintKind } from '../../../data/v2/restraint';
import { agentCompute, internalFleets, staffSafeguardH100e } from '../departments/agents';
import { actTable } from '../safety/actTable';
import { modelLossRisk } from '../safety/lossRisk';
import { restrainDeployment, belowMinimum, belowText } from '../safety/restrain';
import { afterSafetyStep, jobControl } from '../safety/restraintOut';
import { stopSpread, type StopSpread } from '../safety/readoutsSafeguards';
import { BELIEF } from '../safety/safetyView';
import { LOCKDOWN_SLOWDOWN, reviewStaff } from './safeguards';
import { fallbackNotes, nextRestraint, productOut, staffItemsOf } from './restraint';
import type { CostLine, Deployment, GameStateV2, Restraint, RestraintLevel } from '../types';

export interface RestraintPreview {
  level: RestraintLevel;
  label: string;
  /** The deployment runs exactly this level now (no item edits). */
  current: boolean;
  /** Believed stop rate per act group (undefined: no act of the group at this site, or nothing stops it). */
  stop: Record<ActGroup, StopSpread | undefined>;
  /** Share of the deployment's work (AI staff: the control protocol's and the lockdown's) or usage (product: the restriction's
   *  and the control protocol's) the restraint costs. */
  slowdown: number;
  /** Share of the watched job's compute (AI staff, compute-weighted) or of a product's serving need its watcher and the
   *  control protocol's trusted model use, and the AI staff's in H100e. */
  computeShare: number;
  computeH100e?: number;
  /** Safety engineers the level asks (AI staff: human review and spot-checks). */
  people: number;
  /** Capability cost of the misuse filter, OOM of effective compute (products). */
  capabilityOom: number;
  /** Loss-of-control risk of the AI staff's model (believed; AI staff only). */
  risk?: number;
  /** The framework rules this restraint falls below (choosing it overrides them) and what the level falls back on. */
  below: string;
  notes: string[];
}

/** The state with the restraint `r` on `d` (the AI staff's, or a product's). */
function withRestraint(s: GameStateV2, d: Deployment, r: Restraint): GameStateV2 {
  if (d.channel === 'internal') return { ...s, player: { ...s.player, safety: { ...s.player.safety, staff: r as Restraint<never> } } };
  return { ...s, player: { ...s.player, deployments: s.player.deployments.map((x) => (x.id === d.id ? { ...x, restraint: r as Deployment['restraint'] } : x)) } };
}

/** AI staff: the believed share of work kept (control protocol at the believed gap × the lockdown), weighted by compute. */
function staffSlowdown(h: GameStateV2): number {
  const lock = staffItemsOf(h, h.player.safety.staff).lockdown ? 1 - LOCKDOWN_SLOWDOWN : 1;
  let c = 0, kept = 0;
  for (const u of AGENT_USES) {
    const x = agentCompute(h, u);
    c += x;
    kept += x * jobControl(h, u, true).usefulness * lock;
  }
  return c > 0 ? 1 - kept / c : 1 - lock;
}

/** The AI staff's compute share: monitor and trusted-model compute over the jobs' compute. */
function staffCompute(h: GameStateV2): { share: number; h100e: number } {
  let c = 0;
  for (const u of AGENT_USES) c += agentCompute(h, u);
  const sp = staffSafeguardH100e(h);
  const x = sp.monitors + sp.control;
  return { share: c > 0 ? x / c : 0, h100e: x };
}

/** What restraint `r` on deployment `d` would be from tomorrow, on the belief view. */
export function previewRestraint(s: GameStateV2, d: Deployment, r: Restraint): RestraintPreview {
  const h = afterSafetyStep(withRestraint(s, d, r));
  const staff = d.channel === 'internal';
  const kind: RestraintKind = staff ? 'staff' : 'product';
  let table;
  let risk: number | undefined;
  let slowdown: number;
  let share: number;
  let h100e: number | undefined;
  let people = 0;
  let oom = 0;
  if (staff) {
    const fl = internalFleets(h).sort((a, b) => b.usage - a.usage)[0];
    table = fl ? actTable(h, { deploymentId: d.id, versionId: fl.v.id, usage: fl.usage }, BELIEF) : undefined;
    risk = fl ? modelLossRisk(h, fl.v).p : undefined;
    slowdown = staffSlowdown(h);
    ({ share, h100e } = staffCompute(h));
    people = (staffItemsOf(h, h.player.safety.staff).review ? reviewStaff(1 - BELIEF.rdShare(h)) : 0) + h.player.safety.restraintOut.spotStaff; // the review's engineers on the believed human share of R&D
  } else {
    table = actTable(h, { deploymentId: d.id }, BELIEF);
    const o = productOut(h, d);
    slowdown = 1 - o.usageKept;
    share = o.monitorSpend + o.controlSpend;
    oom = o.dG;
  }
  const own = r.level;
  return {
    level: own, label: LEVEL_LABEL[own], current: false,
    stop: { misbehaviour: stopSpread(table, 'misbehaviour'), lab: stopSpread(table, 'lab'), misuse: stopSpread(table, 'misuse') },
    slowdown, computeShare: share, ...(h100e !== undefined ? { computeH100e: h100e } : {}), people, capabilityOom: oom, ...(risk !== undefined ? { risk } : {}),
    below: belowText(belowMinimum(s, d, r)), notes: fallbackNotes(s, kind, own),
  };
}

/** The four levels of a deployment (`id`: a product's id or 'staff'), each as the pure level (the item edits dropped, the watcher
 *  picks kept), with the one it runs marked. Undefined for open weights, withdrawn deployments and no AI staff. */
export function restraintLevels(s: GameStateV2, id: string): RestraintPreview[] | undefined {
  const d = restrainDeployment(s, id);
  if (!d) return undefined;
  const kind: RestraintKind = d.channel === 'internal' ? 'staff' : 'product';
  const cur: Restraint = d.channel === 'internal' ? s.player.safety.staff : d.restraint ?? { level: 'standard', edits: {} };
  const noItemEdits = !Object.keys(cur.edits).some((k) => k !== 'watcher' && k !== 'watchers');
  return RESTRAINT_LEVELS.map((l) => ({ ...previewRestraint(s, d, nextRestraint(s, kind, cur, l, {}, false)), current: l === cur.level && noItemEdits }));
}

const GROUP_NAME: Record<ActGroup, string> = { misbehaviour: 'misbehaviour', lab: 'acts against the lab', misuse: 'misuse' };
const pct = (x: number) => Math.round(x * 1000) / 10;
/** The change from restraint `a` to `b` as the action's preview lines: what it stops, what it costs (slowdown, compute, people,
 *  capability) and, for the AI staff, the loss-of-control risk. Believed lines only. */
export function restraintLines(a: RestraintPreview, b: RestraintPreview, kind: RestraintKind): { costs: CostLine[]; gains: CostLine[] } {
  const costs: CostLine[] = [];
  const gains: CostLine[] = [];
  const line = (delta: number, c: CostLine, goodWhenUp: boolean) => { if (Math.abs(delta) > 1e-9) ((delta > 0) === goodWhenUp ? gains : costs).push(c); };
  for (const g of ['misbehaviour', 'lab', 'misuse'] as const) {
    const x = a.stop[g]?.hi ?? 0;
    const y = b.stop[g]?.hi ?? 0;
    line(y - x, { currency: 'alignment', amount: pct(Math.abs(y - x)), unit: '%', target: `${y > x ? 'more' : 'fewer'} ${GROUP_NAME[g]} acts stopped at the best-stopped act (believed ${Math.round(x * 100)}% → ${Math.round(y * 100)}%)` }, true);
  }
  if (a.risk !== undefined && b.risk !== undefined) line(b.risk - a.risk, { currency: 'alignment', amount: pct(Math.abs(b.risk - a.risk)), unit: '%', target: `loss-of-control risk (believed ${pct(a.risk)}% → ${pct(b.risk)}%)` }, false);
  line(b.slowdown - a.slowdown, { currency: 'progress', amount: -pct(b.slowdown - a.slowdown), unit: '%', target: `of ${kind === 'staff' ? 'AI staff work' : 'usage'} (slowdown ${pct(a.slowdown)}% → ${pct(b.slowdown)}%)` }, false);
  if (b.computeH100e !== undefined && a.computeH100e !== undefined) line(b.computeH100e - a.computeH100e, { currency: 'compute', amount: -Math.round(b.computeH100e - a.computeH100e), unit: 'H100e', target: "watcher and trusted-model compute (out of the jobs' own)" }, false);
  else line(b.computeShare - a.computeShare, { currency: 'compute', amount: -pct(b.computeShare - a.computeShare), unit: '%', target: "of the product's serving need (watcher and trusted model)" }, false);
  line(b.people - a.people, { currency: 'staffTime', amount: Math.abs(b.people - a.people), unit: 'safety engineers', target: 'human review and spot-checks (the safety engineers needs list)' }, false);
  line(b.capabilityOom - a.capabilityOom, { currency: 'progress', amount: b.capabilityOom - a.capabilityOom, unit: 'OOM', target: 'capability (the misuse filter)' }, true);
  return { costs, gains };
}
