// The alert channel (SPEC-LEVERS §5.4; L11; owner WS2): an alert only when a decision is due. ONE rule table: kind → what
// is due now (a subject, the words, the SAFETY tab where the decision is made). Alerts are state (SafetyDept.alerts): safety's
// step (the outputs part) raises one per (kind, subject) while its condition holds and drops it when the condition ends;
// the shell reads them as 'needs you' tags (ui/v2/shell/tags.ts). Everything else safety logs is an ordinary log line:
// incidents, looks starting or ending, located footholds, automatic fixes, framework raises, a launch refused by a hold.
// A pause the player chose and a framework raise are decisions already taken, so they have no alert.
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import type { GameStateV2, SafetyAlert, SafetyAlertKind } from '../types';
import { alignOf } from './align';
import { beliefLo } from './beliefs';
import { RED_FLAG, concludedLook, versionById } from './common';
import { depName, externalEvaluator, frameworkOf } from './framework';
import { mustReport, willDisclose } from './tell';
import { openEval } from '../models/evals';
import { externallyEvaluated } from '../models/labs';

type Due = Pick<SafetyAlert, 'subject' | 'text'> & { sev?: SafetyAlert['sev'] };
interface AlertRule { kind: SafetyAlertKind; tab: SafetyAlert['tab']; due: (s: GameStateV2) => Due[] }

const nameOf = (s: GameStateV2, id: string | undefined) => versionById(s, id)?.name ?? 'a model';

/** A hold that waits only on evaluations already running is not a decision: the evidence is on its way. */
function waitsOnRunningEvals(s: GameStateV2, h: { ruleId: string; versionId: string }): boolean {
  const rule = frameworkOf(s).rules.find((r) => r.id === h.ruleId);
  const v = versionById(s, h.versionId);
  if (!rule || !v || (rule.look && !concludedLook(s, v.id, rule.look))) return false;
  const missing = rule.evidence.filter((e) => !(e === 'suite' ? v.evals.suiteDay !== undefined : externallyEvaluated(v)));
  return missing.length > 0 && missing.every((e) => !!openEval(s, v.id, e === 'suite' ? 'self' : externalEvaluator(s)));
}

const heldBy = (s: GameStateV2, target: 'training' | 'deploy') => frameworkOf(s).holds.filter((h) => h.target === target && !waitsOnRunningEvals(s, h));
const ruleLabel = (s: GameStateV2, id: string) => frameworkOf(s).rules.find((r) => r.id === id)?.label ?? id;

/** The rule table. */
const ALERT_RULES: readonly AlertRule[] = [
  // Frontier training held by a framework rule (your own pause is no alert: you chose it): override, wait for the evidence, or change restraint.
  { kind: 'holdTraining', tab: 'framework', due: (s) => heldBy(s, 'training').map((h) => ({
    subject: `${h.ruleId}|${h.versionId}`, text: `Frontier training is held by "${ruleLabel(s, h.ruleId)}" (${nameOf(s, h.versionId)}): needs ${h.missing.join(', ')}. Override, wait for the evidence, or change restraint.` })) },
  // A live product held: override or wait.
  { kind: 'holdProduct', tab: 'framework', due: (s) => {
    const seen = new Set<string>();
    return heldBy(s, 'deploy').filter((h) => h.depId && !seen.has(h.depId) && seen.add(h.depId)).map((h) => ({
      subject: h.depId as string, text: `${depName(s, h.depId)} is held by "${ruleLabel(s, h.ruleId)}" (${nameOf(s, h.versionId)}): needs ${h.missing.join(', ')}. Override or wait.` }));
  } },
  // A must-report incident will go unreported (policy none or withheld): disclose or accept the cover-up. Ends when reported or the deadline passes.
  { kind: 'unreported', tab: 'disclosure', due: (s) => s.player.safety.incidents
    .filter((i) => i.status === 'open' && mustReport(i) && !willDisclose(s, i))
    .map((i) => {
      const left = Math.max(0, (i.reportBy as number) - s.time.day);
      return { subject: i.id, sev: left <= 3 ? 'bad' as const : undefined, text: `The incident on ${nameOf(s, i.versionId)} must be reported by law and will not be (${i.disclose === 'no' ? 'you withheld it' : 'disclosure policy: none'}): ${left} d left. Disclose it or accept the cover-up.` };
    }) },
  // A deep look found hidden-goal evidence on a model you run: restrain, stop using it, pause training, or carry on. Ends when the player opens it or the evidence is cleared.
  { kind: 'hiddenGoal', tab: 'safeguards', due: (s) => s.player.safety.disclosable.flatMap((i) => {
    const runs = i.kind === 'hiddenGoal' && s.player.deployments.some((d) => d.versionId === i.versionId && d.status === 'live');
    if (i.kind !== 'hiddenGoal' || !runs || beliefLo(alignOf(s, i.versionId).beliefs[i.trait]) <= RED_FLAG.est || (s.tagSeen?.['safety.safeguards'] ?? 0) >= i.day) return [];
    return [{ subject: i.id, text: `Evidence of hidden goals (${TRAIT_BY_ID[i.trait]?.name ?? i.trait}) in ${nameOf(s, i.versionId)}, a model you run. Restrain it, stop using it, pause training, or carry on.` }];
  }) },
  // A copy is loose and no hunt is chosen yet (E25).
  { kind: 'copyLoose', tab: 'disclosure', due: (s) => {
    const l = s.player.security.loose;
    return l && !s.player.security.hunt ? [{ subject: l.versionId, sev: 'bad' as const, text: `A copy of ${nameOf(s, l.versionId)} is running outside your control. Choose how to hunt it.` }] : [];
  } },
];

/** Raise and clear the alerts: each rule's due items today, one per (kind, subject); an alert keeps its day while it lasts. */
export function alertsStep(s: GameStateV2): void {
  const dept = s.player.safety;
  const prev = new Map(dept.alerts.map((a) => [a.id, a]));
  dept.alerts = ALERT_RULES.flatMap((r) => r.due(s).map((d): SafetyAlert => {
    const id = `${r.kind}:${d.subject}`;
    return { id, kind: r.kind, subject: d.subject, text: d.text, tab: r.tab, sev: d.sev ?? 'warn', since: prev.get(id)?.since ?? s.time.day };
  }));
}
