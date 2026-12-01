// The restraint output slot (SPEC-HARM §2.11 O2, SPEC-LEVERS §3.2; safety rework L3). Output: SafetyDept.restraintOut,
// written by safety's daily step (sub-step 9, outputs) and at game start; no RNG. Owner: WS2.
//
// What each deployment's restraint costs and watches, from its resolved items (core/restraint.ts) and the engine's own
// charges (core/safeguards.ts):
//   AI staff job   work kept = the control protocol's usefulness at the true gap to the job's watcher × the comms
//                  lockdown's (1 − LOCKDOWN_SLOWDOWN); the watcher's and the trusted model's shares of the job's own
//                  compute; the watched share of its actions.
//   product        usage kept = the restriction's × the control protocol's usefulness (at the full trusted gap); the
//                  watcher's and the trusted model's compute as shares of its serving need; the watched share; the misuse
//                  filter's capability cost. One cost per item (CHOICES §E): the control protocol costs usage only.
//   people         human review staff and spot-check staff, the AI staff level's asks in the safety engineers' needs list.
// Readers outside safety (workfit, revenue, serving, the needs list, views) read the slot (core/restraint.ts jobOut,
// productOut) and never resolve items. Same-day order: safety runs at 75, so readers before it (staff lanes 37, runs 40,
// revenue 60) read yesterday's outputs and readers after it today's; a restraint change or a new product counts from the
// next safety step. Previews refresh the slot on their hypothetical state (withRestraintOut).
import { AGENT_USES } from '../../../data/v2/agents';
import { SAFEGUARD_DG } from '../../../data/v2/serving';
import { agentVersion, monitorVersion } from '../departments/agents';
import { resetWorkContext } from '../departments/workfit';
import { isProduct } from '../models/products';
import { useControl, type ControlReadout } from '../core/oversight';
import { LOCKDOWN_SLOWDOWN, RESTRICT, controlComputeShare, controlTerms } from '../core/safeguards';
import { newProductRestraint, productItems, staffItems } from '../core/restraint';
import type { AgentUse, ControlItem, ControlSetting, Deployment, GameStateV2, JobRestraintOut, ProductRestraintOut, RestraintOut } from '../types';
import { jobMonitor, productMonitor } from './acts';
import { resetSafAllocation, safeguardFte } from './lineProjects';
import { spotCheckFte } from './workPackage';

const settingOf = (c: ControlItem): ControlSetting | undefined => (c === 'off' ? undefined : c);

/** The control protocol on an AI staff job at the AI staff restraint's setting: true levels for the work it keeps,
 *  `believed` the measured levels (views). */
export function jobControl(s: GameStateV2, use: AgentUse, believed: boolean): ControlReadout {
  return useControl(s, agentVersion(s, use), monitorVersion(s, use), settingOf(staffItems(s).control), believed);
}

/** One AI staff job's outputs today. */
export function jobRestraintOut(s: GameStateV2, use: AgentUse): JobRestraintOut {
  const it = staffItems(s);
  const setting = settingOf(it.control);
  const m = jobMonitor(s, use);
  const lock = it.lockdown ? 1 - LOCKDOWN_SLOWDOWN : 1;
  return { workKept: jobControl(s, use, false).usefulness * lock, monitorSpend: m.spend, controlSpend: setting ? controlComputeShare(setting) : 0, coverage: m.coverage };
}

/** One product's outputs today (products defer to the trusted model with no measured gap: the full loss). */
export function productRestraintOut(s: GameStateV2, d: Deployment): ProductRestraintOut {
  const it = productItems(s, d.restraint ?? newProductRestraint());
  const setting = settingOf(it.control);
  const m = productMonitor(s, d);
  const restrictKept = it.restrict ? RESTRICT : 1;
  return {
    usageKept: restrictKept * (setting ? controlTerms(setting, undefined).usefulness : 1), restrictKept,
    monitorSpend: m.spend, controlSpend: setting ? controlComputeShare(setting) : 0, coverage: m.coverage, dG: SAFEGUARD_DG[it.misuse],
  };
}

/** The whole slot from the state as it stands (every AI staff job, every product not withdrawn, the people). */
export function restraintOutputs(s: GameStateV2): RestraintOut {
  const jobs = {} as RestraintOut['jobs'];
  for (const u of AGENT_USES) jobs[u] = jobRestraintOut(s, u);
  const products: RestraintOut['products'] = {};
  for (const d of s.player.deployments) if (isProduct(d) && d.status !== 'withdrawn') products[d.id] = productRestraintOut(s, d);
  return { jobs, products, reviewStaff: safeguardFte(s), spotStaff: spotCheckFte(s) };
}

/** Safety's daily step (outputs) and the new game: store the slot, then drop the day's memos that read it (work context,
 *  safety labour, the needs list), so readers after safety's step see today's outputs. */
export function writeRestraintOut(s: GameStateV2): void {
  s.player.safety.restraintOut = restraintOutputs(s);
  resetWorkContext(s);
  resetSafAllocation(s);
}

/** A copy of a hypothetical state with its slot refreshed (previews: what the next safety step would write). The
 *  original state is not touched. */
export function withRestraintOut(h: GameStateV2): GameStateV2 {
  return { ...h, player: { ...h.player, safety: { ...h.player.safety, restraintOut: restraintOutputs(h) } } };
}
