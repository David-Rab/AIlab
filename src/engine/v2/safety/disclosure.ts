// Disclosure: a policy (legal minimum by default, OD-8) with a per-incident override. Fixing never closes an incident's
// disclosure; the fixes themselves are automatic (safety/fixes.ts, SPEC-LEVERS §5.1). Owner: WS2.
import type { DisclosurePolicy, GameStateV2, Incident, SystemCtx } from '../types';
import { versionById } from './common';
import { reportingLaw } from '../../../data/v2/laws';

/** An incident's model, by name, for log lines (VOCAB §4: names, never ids). */
const incModel = (s: GameStateV2, inc: Incident) => versionById(s, inc.versionId)?.name ?? 'a model';

export const DISCLOSURE_POLICIES: readonly DisclosurePolicy[] = ['legal', 'full', 'none'];
export const DISCLOSURE_LABEL: Record<DisclosurePolicy, string> = { legal: 'Legal minimum', full: 'Full', none: 'None' };
export const disclosurePolicy = (s: GameStateV2): DisclosurePolicy => s.player.safety.disclosure ?? 'legal';

/** Must this incident be reported by law (statutoryDaily's rule: SB 53 / RAISE in force, not internal, severity ≥ 3)? */
export function mustReport(s: GameStateV2, inc: Incident): boolean {
  return reportingLaw(s) && inc.exposure !== 'internal' && inc.severity >= 3;
}
/** Will the lab disclose this incident: the per-incident override, else the policy (legal = only what must be reported). */
export function willDisclose(s: GameStateV2, inc: Incident): boolean {
  if (inc.disclose) return inc.disclose === 'yes';
  const p = disclosurePolicy(s);
  return p === 'full' ? inc.exposure !== 'internal' || inc.severity >= 3 : p === 'legal' ? mustReport(s, inc) : false;
}
/** Incidents whose disclosure is still to apply (a new incident is decided the day it appears; the override action applies at once). */
const undecided = (inc: Incident) => inc.status === 'open';

/** The per-incident override (player): 'yes' discloses now; 'no' withholds (a cover-up if it must be reported); 'policy' clears it. */
export function setIncidentDisclosure(s: GameStateV2, ctx: SystemCtx, inc: Incident, choice: 'yes' | 'no' | 'policy'): string | undefined {
  if (inc.status === 'disclosed' || inc.status === 'leaked') return 'Already public';
  if (choice === 'policy') delete inc.disclose;
  else inc.disclose = choice;
  if (willDisclose(s, inc)) discloseIncident(s, ctx, inc);
  else if (mustReport(s, inc) && inc.status !== 'covered') {
    inc.status = 'covered';
    ctx.log('company', `Incident on ${incModel(s, inc)} withheld: a cover-up under the incident-reporting laws (California, New York).`, 3, inc.id);
  }
  return undefined;
}

/** Disclose an incident: its public timer ends. */
export function discloseIncident(s: GameStateV2, ctx: SystemCtx, inc: Incident): void {
  inc.status = 'disclosed';
  delete inc.publicTimerDays;
  inc.public = { day: ctx.day, how: 'disclosed' };
  ctx.log('company', `Incident on ${incModel(s, inc)} disclosed to government and evaluators.`, 2, inc.id);
}

/** Daily (incidents step): apply each undecided incident's disclosure. Disclose → discloseIncident. Not disclosing a
 *  must-report incident is the explicit cover-up (status 'covered': statutory fine, and ×3 if outsiders find it);
 *  not disclosing anything else lets its public timer run (it leaks at ×1.5 if outsiders find it first). */
export function disclosureStep(s: GameStateV2, ctx: SystemCtx): void {
  for (const inc of s.player.safety.incidents) {
    if (!undecided(inc)) continue;
    if (willDisclose(s, inc)) discloseIncident(s, ctx, inc);
    else if (mustReport(s, inc)) {
      inc.status = 'covered';
      ctx.log('company', `Incident on ${incModel(s, inc)} not reported (${inc.disclose === 'no' ? 'you withheld it' : 'disclosure policy: none'}): a cover-up under the incident-reporting laws (California, New York).`, 3, inc.id);
    }
  }
}
