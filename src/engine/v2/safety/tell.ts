// Tell the world (SPEC-LEVERS §5.3, CHOICES §E; owner WS2): the disclosure policy (legal minimum · full · none), the per-item
// override, the legal clock of a must-report incident, and the items besides incidents that can be disclosed (found blind
// spots, hidden-goal evidence on a model you run). Fixing never closes a disclosure; the policy and the override decide.
//   legal : what must be reported by law, on day 0.   full : every external incident, internal ones of severity ≥ 3, every item.
//   none  : nothing: a must-report incident becomes a cover-up at its deadline (Incident.reportBy), not before.
// Disclosed incidents and items are state the world reads (Incident.public, DisclosableItem.public: world/public.ts).
// `tellControls` is the one list of the decision's controls (policy, overrides, publish-results link, public commitments).
import { BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { frameworkPublished, hasCommitment } from '../actors/commitments';
import type { DisclosableItem, DisclosurePolicy, GameStateV2, Incident, SystemCtx } from '../types';
import { RED_FLAG, RED_FLAG_TRAITS, versionById } from './common';
import { alignOf } from './align';
import { beliefLo } from './beliefs';

export const DISCLOSURE_POLICIES: readonly DisclosurePolicy[] = ['legal', 'full', 'none'];
export const DISCLOSURE_LABEL: Record<DisclosurePolicy, string> = { legal: 'Legal minimum', full: 'Full', none: 'None' };
export const disclosurePolicy = (s: GameStateV2): DisclosurePolicy => s.player.safety.disclosure ?? 'legal';

/** An incident's model, by name, for log lines (VOCAB §4: names, never ids). */
const incModel = (s: GameStateV2, inc: Incident) => versionById(s, inc.versionId)?.name ?? 'a model';

/** Must this incident be reported by law? Fixed when it happened (pushIncident): outside the lab, severity ≥ 3, a reporting law in force. */
export const mustReport = (inc: Incident): boolean => inc.reportBy !== undefined;
/** Will the lab disclose this incident: the per-incident override, else the policy (legal = only what must be reported). */
export function willDisclose(s: GameStateV2, inc: Incident): boolean {
  if (inc.disclose) return inc.disclose === 'yes';
  const p = disclosurePolicy(s);
  return p === 'full' ? inc.exposure !== 'internal' || inc.severity >= 3 : p === 'legal' ? mustReport(inc) : false;
}
/** Will the lab disclose this item: the override, else only under the full policy (no law asks for an item). */
export const willDiscloseItem = (s: GameStateV2, it: DisclosableItem): boolean => (it.disclose ? it.disclose === 'yes' : disclosurePolicy(s) === 'full');

/** Incidents whose disclosure is still to apply (a new incident is decided the day it appears; the override action applies at once). */
const undecided = (inc: Incident) => inc.status === 'open';
/** Items not yet public. */
export const undisclosedItems = (s: GameStateV2): DisclosableItem[] => s.player.safety.disclosable.filter((i) => !i.public);

/** The per-incident override (player): 'yes' discloses now; 'no' withholds (a must-report incident becomes a cover-up at its
 *  deadline, not before); 'policy' clears it. */
export function setIncidentDisclosure(s: GameStateV2, ctx: SystemCtx, inc: Incident, choice: 'yes' | 'no' | 'policy'): string | undefined {
  if (inc.status === 'disclosed' || inc.status === 'leaked') return 'Already public';
  if (choice === 'policy') delete inc.disclose;
  else inc.disclose = choice;
  if (willDisclose(s, inc)) discloseIncident(s, ctx, inc);
  return undefined;
}

/** Disclose an incident: its public timer ends. */
export function discloseIncident(s: GameStateV2, ctx: SystemCtx, inc: Incident): void {
  inc.status = 'disclosed';
  delete inc.publicTimerDays;
  inc.public = { day: ctx.day, how: 'disclosed' };
  ctx.log('company', `Incident on ${incModel(s, inc)} disclosed to government and evaluators.`, 2, inc.id);
}

/** What an item says, for log lines and the controls list. */
export function itemLabel(s: GameStateV2, it: DisclosableItem): string {
  const m = versionById(s, it.versionId)?.name ?? 'a model';
  return it.kind === 'blindSpot' ? `"${BLIND_SPOT_BY_ID[it.spot].name}" found in ${m}` : `evidence of hidden goals in ${m} (${TRAIT_BY_ID[it.trait]?.name ?? it.trait})`;
}

/** Disclose an item: the world reads `public` once (approval, as the old "You disclosed"). */
export function discloseItem(s: GameStateV2, ctx: SystemCtx, it: DisclosableItem): void {
  it.public = { day: ctx.day };
  ctx.log('company', `Disclosed: ${itemLabel(s, it)}.`, 2, it.id);
}

/** The per-item override (player), as for an incident. */
export function setItemDisclosure(s: GameStateV2, ctx: SystemCtx, it: DisclosableItem, choice: 'yes' | 'no' | 'policy'): string | undefined {
  if (it.public) return 'Already public';
  if (choice === 'policy') delete it.disclose;
  else it.disclose = choice;
  if (willDiscloseItem(s, it)) discloseItem(s, ctx, it);
  return undefined;
}

/** Hidden-goal evidence (§4.4; replaces E01): after a deep look, a red-flag trait on a model you run whose 90% range lies wholly
 *  above the misalignment line (RED_FLAG.est) becomes a disclosable item, once per model and trait. */
export function noteHiddenGoal(s: GameStateV2, ctx: SystemCtx, versionId: string): void {
  const dept = s.player.safety;
  if (!s.player.deployments.some((d) => d.versionId === versionId && d.status === 'live')) return;
  for (const t of RED_FLAG_TRAITS) {
    const id = `hg:${versionId}:${t}`;
    if (dept.disclosable.some((i) => i.id === id)) continue;
    if (beliefLo(alignOf(s, versionId).beliefs[t]) <= RED_FLAG.est) continue;
    dept.disclosable.push({ id, kind: 'hiddenGoal', trait: t, versionId, day: ctx.day });
    ctx.log('research', `Evidence of hidden goals: ${TRAIT_BY_ID[t]?.name ?? t} in ${versionById(s, versionId)?.name ?? 'a model'} is above the line even at the low end of our range.`, 4, id);
  }
}

/** Daily (tell step): apply each undecided incident's disclosure and each item's. Disclose → discloseIncident. Not disclosing a
 *  must-report incident is the cover-up (status 'covered': statutory fine, and ×3 if outsiders find it) at its legal deadline,
 *  not before; not disclosing anything else lets its public timer run (it leaks at ×1.5 if outsiders find it first). */
export function disclosureStep(s: GameStateV2, ctx: SystemCtx): void {
  for (const inc of s.player.safety.incidents) {
    if (!undecided(inc)) continue;
    if (willDisclose(s, inc)) discloseIncident(s, ctx, inc);
    else if (inc.reportBy !== undefined && ctx.day >= inc.reportBy) {
      inc.status = 'covered';
      ctx.log('company', `Incident on ${incModel(s, inc)} not reported by its deadline (${inc.disclose === 'no' ? 'you withheld it' : 'disclosure policy: none'}): a cover-up under the incident-reporting laws (California, New York).`, 3, inc.id);
    }
  }
  for (const it of undisclosedItems(s)) if (willDiscloseItem(s, it)) discloseItem(s, ctx, it);
}

// ───────────── the decision's controls, in one place (the UI reads this) ─────────────

export interface TellIncident { id: string; status: Incident['status']; mustReport: boolean; reportBy?: number; daysLeft?: number; willDisclose: boolean; override?: 'yes' | 'no' }
export interface TellItem { id: string; kind: DisclosableItem['kind']; label: string; willDisclose: boolean; override?: 'yes' | 'no' }
export interface TellCommitment { id: 'framework' | 'monitorability' | 'whistleblower'; label: string; done: boolean; action: string }
export interface TellControls {
  policy: DisclosurePolicy; policies: { id: DisclosurePolicy; label: string }[];
  /** Incidents not yet public, each with its legal clock and the override (action `safety.disclose`, params incidentId, choice). */
  incidents: TellIncident[];
  /** Found blind spots and hidden-goal evidence not yet public (action `safety.disclose`, params itemId, choice). */
  items: TellItem[];
  /** Publishing results stays on RESEARCH: its policy (action `safety.publishPolicy`) and what waits for it. */
  publishResults: { policy: GameStateV2['player']['policies']['publishSafety']; unpublished: number };
  /** Public commitments: publish the framework, the monitorability pledge, the whistleblower channel. */
  commitments: TellCommitment[];
}

/** The Tell decision: policy, per-incident and per-item overrides with legal clocks, the link to publishing results, and the
 *  public commitments. Player-visible state only. Home: SAFETY › Tell the world (L13). */
export function tellControls(s: GameStateV2): TellControls {
  const dept = s.player.safety;
  const incidents = dept.incidents.filter((i) => i.status === 'open' || i.status === 'covered').map((i): TellIncident => ({
    id: i.id, status: i.status, mustReport: mustReport(i), willDisclose: willDisclose(s, i), ...(i.disclose ? { override: i.disclose } : {}),
    ...(i.reportBy !== undefined ? { reportBy: i.reportBy, daysLeft: Math.max(0, i.reportBy - s.time.day) } : {}),
  }));
  const items = undisclosedItems(s).map((i): TellItem => ({ id: i.id, kind: i.kind, label: itemLabel(s, i), willDisclose: willDiscloseItem(s, i), ...(i.disclose ? { override: i.disclose } : {}) }));
  return {
    policy: disclosurePolicy(s), policies: DISCLOSURE_POLICIES.map((id) => ({ id, label: DISCLOSURE_LABEL[id] })), incidents, items,
    publishResults: { policy: s.player.policies.publishSafety, unpublished: dept.results.filter((r) => !r.published && r.outcome !== 'gaveUp').length },
    commitments: [
      { id: 'framework', label: 'Publish your framework', done: frameworkPublished(s), action: 'A3' },
      { id: 'monitorability', label: 'Monitorability pledge', done: dept.monitorabilityCommitment || hasCommitment(s, 'monitorabilityPledge'), action: 'safety.pledge' },
      { id: 'whistleblower', label: 'Whistleblower channel', done: s.player.policies.whistleblowerChannel, action: 'A6' },
    ],
  };
}
