// The safety unit's daily step (SPEC-HARM §2.12): ONE system, order 75: after runs (40), continual (45), milestones (50),
// revenue (60) and auto-split (62), so a finished run's traits land the day it finishes; before security (90) and
// endings (150). Owner: WS2.
//
// Its sub-steps are named functions run in the spec's order (SAFETY_STEPS; scripts/v2/hygiene.ts checks the order).
// Everything safety decides is written as its own state (holds, restraint, incidents, footholds, end check, sabotage
// odds); readers never call safety. Two consequences of the single order (§2.12): the framework's holds are refreshed
// here and act from the next day (runs at 40 read the stored holds: a training run launched today may run one day
// before a pause; a release waits for its evaluation anyway), and the escape roll is a hash draw of this step.
import type { EngineSystem, GameStateV2, SystemCtx } from '../types';
import { refreshLines } from './agendas';
import { versionById } from './common';
import { storeControl, footholdGrowth } from './control';
import { readAdoptedResults, readTamperLog, rollFleetCovert, writeSabotageOdds } from './covert';
import { releaseReadings, runtimeMonitoring } from './detection';
import { adoptFinishedResults } from './results';
import { footholdsStep } from './footholdDetection';
import { hiddenComputeH } from './footholds';
import { applyMinimums, askFrameworkLooks, frameworkOf, refreshFramework } from './framework';
import { rollEscape, rollSiteActs, tickTimers } from './incidents';
import { markRead, safetyInputs } from './inputs';
import { resetWorkContext } from '../departments/workfit';
import { deepLooksStep } from './deepLooks';
import { resetSafAllocation } from './lineProjects';
import { automaticFixes } from './fixes';
import { alertsStep } from './alerts';
import { disclosureStep } from './tell';
import { learnRealism } from './realism';
import { readFinishedRuns, traitsDay } from './traits';
import { validationStep } from './validation';
import { pickWatchers } from './watchers';
import { writeRestraintOut } from './restraintOut';

/** 1. Read inputs: the snapshot (safety/inputs.ts) is built per read from state; here the staffing memos are dropped (an
 *  earlier system's read today may hold a stale answer: safety's step is a function of the state it finds, which is what the
 *  stand-in replays) and the lines' compute shares and status are refreshed from today's staffing (the lines move to research in D1). */
export function readInputs(s: GameStateV2): void {
  resetSafAllocation(s);
  resetWorkContext(s);
  refreshLines(s);
}

/** 2. Training results → traits: each finished run since the cursor (base, continue, distill, post, IDA; the successor
 *  pull and SUCCSTEER inside), STEER acts on the capability results adopted since the cursor, then the traits' own day
 *  (S8, the stream day, memory drift, mask decay). */
export function trainingResults(s: GameStateV2, ctx: SystemCtx): void {
  readFinishedRuns(s, ctx);
  readAdoptedResults(s, ctx);
  traitsDay(s);
}

/** 3. Finished safety results → owned items (D1); caught tampering in research's tests → incidents; validation jobs
 *  measure the owned instruments and methods. */
export function safetyResults(s: GameStateV2, ctx: SystemCtx): void {
  adoptFinishedResults(s, ctx);
  readTamperLog(s, ctx);
  validationStep(s, ctx);
}

/** Release evaluations (§2.8 occasion 1): every evaluation finished since the cursor reads its model once, from the
 *  finished-evaluations log (an outside evaluator's evaluation is its own entry). */
function readFinishedEvals(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  if (!inp.newEvals.length) return;
  markRead(s, inp, 'evals');
  const rng = ctx.rng('safety');
  for (const e of inp.newEvals) {
    const v = versionById(s, e.versionId);
    if (!v || v.status === 'retired') continue;
    if (frameworkOf(s).evalDepth === 'none' && e.day > 0) continue;
    releaseReadings(s, rng, ctx.day, v, e);
  }
}

/** 4. Readings (§2.8, in occasion order): finished evaluations, the weekly live monitors, concluding deep looks; each
 *  reading updates its model's beliefs (beliefs.ts withReading). Weekly, after them, the lab learns organism realism r̂ from
 *  the new readings' scatter (realism.ts). */
export function readings(s: GameStateV2, ctx: SystemCtx): void {
  readFinishedEvals(s, ctx);
  if (ctx.day % 7 === 0) runtimeMonitoring(s, ctx);
  deepLooksStep(s, ctx);
  if (ctx.day % 7 === 0) learnRealism(s);
}

/** 5. Harm: every site's acts (products, open releases, internal fleets; the 'incidents' stream), the internal fleets'
 *  covert acts and the escape roll (hash draws) → outcomes (outcomes.ts). */
export function harm(s: GameStateV2, ctx: SystemCtx): void {
  rollSiteActs(s, ctx);
  rollFleetCovert(s, ctx);
  rollEscape(s, ctx);
}

/** 6. Footholds: symptoms and suspicion, the hunt's end, growth once control is low, finished removals. */
export function footholds(s: GameStateV2, ctx: SystemCtx): void {
  footholdsStep(s, ctx);
  footholdGrowth(s);
}

/** 7. Your rules and restraint: the automatic fixes (fixes.ts: the environment fix of a training-signal incident, located
 *  footholds removed), the framework raises a deployment to the minimum level a rule asks (L5) and asks the deep looks its rules need, then its holds are refreshed for
 *  tomorrow (runs, releases and products read them as state); the watcher rule picks tomorrow's watchers (watchers.ts,
 *  SPEC-LEVERS §3.3). */
export function rulesAndRestraint(s: GameStateV2, ctx: SystemCtx): void {
  if (s.player.status !== 'active') return;
  automaticFixes(s, ctx);
  applyMinimums(s, ctx);
  askFrameworkLooks(s);
  refreshFramework(s, ctx);
  pickWatchers(s);
}

/** 8. Tell the world: the disclosure policy on new incidents, then the public timers. */
export function tellTheWorld(s: GameStateV2, ctx: SystemCtx): void {
  disclosureStep(s, ctx);
  tickTimers(s, ctx);
}

/** 9. Outputs: the end check (takeover exposure per candidate) and today's control, true and believed; the restraint
 *  outputs (per deployment usage and work kept, compute, coverage, people; restraintOut.ts) the other systems read until
 *  tomorrow's step; the hidden compute the compute system subtracts tomorrow; tomorrow's sabotage odds for research's tests;
 *  the alerts (decisions due, alerts.ts) the shell shows. */
export function outputs(s: GameStateV2): void {
  storeControl(s);
  alertsStep(s);
  writeRestraintOut(s);
  s.player.safety.hiddenH100e = hiddenComputeH(s);
  writeSabotageOdds(s);
}

/** The sub-steps in SPEC-HARM §2.12's order (the daily step runs them as listed). */
export const SAFETY_STEPS: readonly { id: string; run: (s: GameStateV2, ctx: SystemCtx) => void }[] = [
  { id: 'readInputs', run: readInputs },
  { id: 'trainingResults', run: trainingResults },
  { id: 'safetyResults', run: safetyResults },
  { id: 'readings', run: readings },
  { id: 'harm', run: harm },
  { id: 'footholds', run: footholds },
  { id: 'rulesAndRestraint', run: rulesAndRestraint },
  { id: 'tellTheWorld', run: tellTheWorld },
  { id: 'outputs', run: outputs },
];

/** safety (75, daily): the safety unit's one system (SPEC-HARM §2.12). */
export const safetySystem: EngineSystem = {
  id: 'safety', owner: 'WS2', cadence: 'daily', order: 75, system: 'safety',
  run(s, ctx) {
    for (const step of SAFETY_STEPS) step.run(s, ctx);
  },
};
