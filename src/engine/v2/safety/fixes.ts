// Automatic fixes after incidents (SPEC-LEVERS §5.1; L8). Owner: WS2. Run by safety's step 7 (rulesAndRestraint), the
// step the spec gives them ("triggers → deep looks, automatic fixes, framework holds for tomorrow").
//
//   Environment / grader fix   an incident whose apparent cause is a training signal (RH reward hacking, PROXY a wrong
//                              target) queues one hardening pass (models/suites.ts, the suite.harden verb) on the RL family
//                              with the most gameable tasks among those the model's post-training used. None if the family
//                              is at its floor, a pass is queued, or one finished in the last ENV_FIX.cooldownDays. The
//                              pass costs what the verb costs (cash, engineer team-weeks) and is logged with it.
//   Foothold removal           a located foothold is removed as soon as its engineers are free (footholdDetection.ts
//                              startRemoval: engineers' needs, AI staff downtime); it waits, it is never refused.
//   Method into the next run   nothing to do: every new run plan lists every owned method (methods.ts defaultMethods).
import { ENV_FIX, RL_FAMILY_LABEL } from '../../../data/v2/suites';
import { exploitFloor, queueSuiteWork, queuedSuiteWork, suiteExploitMap, suiteOf, suiteWorkCost } from '../models/suites';
import type { GameStateV2, Incident, RLFamily, SystemCtx } from '../types';
import { awaitsRemoval, startRemoval } from './footholdDetection';
import { footholdsOf } from './footholds';
import { versionById } from './common';

const isSignalIncident = (inc: Incident) => inc.labId === 'player' && inc.fix === undefined && (ENV_FIX.traits as readonly string[]).includes(inc.apparent);

/** The family a hardening pass would go to: the one with the most gameable tasks among the families the model's
 *  post-training used (its frozen family weights) and the lab has environments for. */
export function envFixFamily(s: GameStateV2, versionId: string): RLFamily | undefined {
  const used = Object.entries(versionById(s, versionId)?.build?.rlW ?? {}).filter(([, w]) => (w ?? 0) > 0).map(([f]) => f as RLFamily);
  const x = suiteExploitMap(s);
  const owned = used.filter((f) => x[f] !== undefined);
  return owned.reduce<RLFamily | undefined>((best, f) => (best === undefined || (x[f] ?? 0) > (x[best] ?? 0) ? f : best), undefined);
}

/** Why a pass on the family is not queued (undefined = it is). */
export function envFixSkip(s: GameStateV2, f: RLFamily, day: number): NonNullable<Incident['fix']>['skipped'] | undefined {
  const x = suiteOf(s, f);
  if (!x) return 'none';
  if (x.exploit <= exploitFloor(f) + 1e-9) return 'floor';
  if (queuedSuiteWork(s, f, 'harden')) return 'queued';
  if (x.hardenedDay !== undefined && day - x.hardenedDay < ENV_FIX.cooldownDays) return 'recent';
  return undefined;
}

const SKIP_WORD: Record<NonNullable<NonNullable<Incident['fix']>['skipped']>, string> = {
  floor: 'the family is at its floor', recent: `a pass finished in the last ${ENV_FIX.cooldownDays} days`, queued: 'a pass is already queued',
  cash: 'not enough cash', none: 'the model trained on no environments the lab owns',
};

/** The fix of one incident: queue the pass, or record why not. Each incident is decided once. */
function fixIncident(s: GameStateV2, ctx: SystemCtx, inc: Incident): void {
  const f = envFixFamily(s, inc.versionId);
  const skip = f ? envFixSkip(s, f, ctx.day) : 'none';
  if (!f || skip) {
    inc.fix = { skipped: skip ?? 'none' };
    ctx.log('research', `No environment fix after the ${inc.apparent} incident on ${versionById(s, inc.versionId)?.name ?? 'a model'}: ${SKIP_WORD[skip ?? 'none']}.`, 1, inc.id);
    return;
  }
  const c = suiteWorkCost(s, f, 'harden');
  const cost = `$${c.cashB.toFixed(3)}B, ${c.tw.toFixed(1)} engineer team-weeks`;
  const busy = queueSuiteWork(s, ctx, f, 'harden');
  inc.fix = busy ? { skipped: 'cash' } : { family: f };
  ctx.log('research', busy
    ? `No environment fix after the ${inc.apparent} incident on ${versionById(s, inc.versionId)?.name ?? 'a model'}: ${busy}.`
    : `Environment fix after the ${inc.apparent} incident on ${versionById(s, inc.versionId)?.name ?? 'a model'}: hardening the ${RL_FAMILY_LABEL[f]} environments (${cost}).`, 2, inc.id);
}

/** Daily: every new training-signal incident gets its hardening pass (or the reason it did not), every located foothold
 *  its removal as soon as the engineers are free. */
export function automaticFixes(s: GameStateV2, ctx: SystemCtx): void {
  for (const inc of s.player.safety.incidents) if (isSignalIncident(inc)) fixIncident(s, ctx, inc);
  for (const f of footholdsOf(s)) if (awaitsRemoval(f)) startRemoval(s, ctx, f);
}
