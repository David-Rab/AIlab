// The package preview (SR-20 / RF-S2): what "Meet my framework" would change on a deployment, part by part, before it is
// applied. A view: it runs the engine's own charging functions on copies of the state (a product's revenue and serving need
// through worldfx's previewDeployments; the internal deployment's control compute, review staff and Slowdown), so it sits
// above the safety unit and the product views it reads. The package itself (steps, apply) is safety/packages.ts.
import { AGENT_USES } from '../../../data/v2/agents';
import { agentCompute, agentVersion, staffSafeguardH100e } from '../departments/agents';
import { hypothetical, previewDeployments } from '../worldfx/productView';
import { actTable, type ActTarget } from '../safety/actTable';
import { BELIEF } from '../safety/safetyView';
import { jobControl, writeRestraintOut } from '../safety/restraintOut';
import { PACKAGE_LABEL, isInternal, packageMeets, packageSteps } from '../safety/packages';
import type { Deployment, GameStateV2 } from '../types';

/** What the engine charges for a deployment's safeguards in a state (its restraint outputs refreshed). Internal: control
 *  compute (H100e, out of the jobs' own), review staff (safety engineers), Slowdown (share of the agents' work lost on the
 *  believed gaps, compute-weighted). Product: its revenue and serving need are read by previewDeployments (deltas only). */
function internalCharges(s: GameStateV2) {
  let c = 0, lost = 0;
  for (const u of AGENT_USES) {
    const h = agentCompute(s, u);
    c += h;
    lost += h * (1 - jobControl(s, u, true).usefulness);
  }
  return { computeH100e: staffSafeguardH100e(s).control, people: s.player.safety.restraintOut.reviewStaff, slowdown: c > 0 ? lost / c : 0 };
}

export interface PackagePartLine {
  label: string;
  /** Increments of this part (after the earlier parts): internal compute (H100e), people (safety engineers), Slowdown
   *  (share of agent work); product revenue ($B/yr) and serving need (H100e). */
  computeH100e: number;
  people: number;
  slowdown: number;
  revenue: number;
  servingH100e: number;
}
export interface PackagePreview {
  label: string;
  meets: string;
  parts: PackagePartLine[];
  total: Omit<PackagePartLine, 'label'>;
  /** Believed stop rate per act at the site, before → after. */
  stops: { act: string; before: number; after: number }[];
}

const siteOf = (s: GameStateV2, d: Deployment): ActTarget | undefined => {
  if (!isInternal(d)) return { deploymentId: d.id };
  const u = AGENT_USES.find((x) => agentVersion(s, x)?.id === d.versionId && agentCompute(s, x) > 0);
  return u ? { use: u } : undefined;
};

/** Before → after of applying the package (pure: runs on copies). */
export function previewPackage(s: GameStateV2, d: Deployment): PackagePreview {
  const parts: PackagePartLine[] = [];
  const zero = { computeH100e: 0, people: 0, slowdown: 0, revenue: 0, servingH100e: 0 };
  let cur: GameStateV2 = structuredClone(s);
  writeRestraintOut(cur);
  for (const st of packageSteps(s, d)) {
    const next: GameStateV2 = structuredClone(cur);
    const nd = next.player.deployments.find((x) => x.id === d.id)!;
    st.run(next, nd);
    writeRestraintOut(next); // what safety's next step writes for the changed restraint
    const line: PackagePartLine = { label: st.label, ...zero };
    if (isInternal(d)) {
      const a = internalCharges(cur), b = internalCharges(next);
      line.computeH100e = b.computeH100e - a.computeH100e;
      line.people = b.people - a.people;
      line.slowdown = b.slowdown - a.slowdown;
    } else {
      const pv = previewDeployments(cur, next.player.deployments, d.id);
      line.revenue = pv.totalAfter - pv.totalBefore;
      line.servingH100e = (pv.after?.needH100e ?? 0) - (pv.before?.needH100e ?? 0);
    }
    parts.push(line);
    cur = isInternal(d) ? next : hypothetical(cur, next.player.deployments);
  }
  const total = { ...zero };
  for (const l of parts) for (const k of Object.keys(zero) as (keyof typeof zero)[]) total[k] += l[k];
  const stops: PackagePreview['stops'] = [];
  const site = siteOf(s, d);
  if (site) {
    const t0 = actTable(s, site, BELIEF);
    const t1 = actTable(cur, site, BELIEF);
    for (const r of t0?.rows ?? []) {
      const r1 = t1?.rows.find((x) => x.id === r.id);
      if (r1) stops.push({ act: r.name, before: r.stopRate, after: r1.stopRate });
    }
  }
  return { label: PACKAGE_LABEL, meets: packageMeets(s, d), parts, total, stops };
}
