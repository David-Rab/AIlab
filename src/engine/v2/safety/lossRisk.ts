// Loss-of-control risk and Unstopped harm / yr: the SAFETY headline (SR-04; SAFETY-REDESIGN §2.2 concept 12, §2.4;
// OD-1, OD-2). Output only: no state changes, no RNG. Owner: WS2.
//
// Loss-of-control risk of a model v = the player's BELIEVED odds that the engine's loss test fails for it
// (control.ts: exposure E = Mis · (1 − O_eff) · (1 + F) against θ_w = doomThreshold + ε_w), always "if it could act now"
// (OD-2: the engine checks it when v is its lab's ASI, or an escaped copy once the frontier is at SAR):
//   Mis      the belief on v's misalignment: Normal(m̂, σ̂), m̂ = misalignmentEstimate, σ̂ = misalignmentSd (trait beliefs
//            independent normals, Mis linear in them; clamped to [0, 1] as the engine clamps Mis). ASSUMPTION: belief
//            sd's are treated as independent normal errors, integrated on a 4σ grid.
///   O_eff    the believed stop of the "Acts against the lab" row (control.ts exposureTerms on BELIEF: the one stop
//            function, the same row as actTable's composite row) after the backdoor reach the lab believes in.
//   F, reach the belief view's footholds (safetyView.ts believedFootholds): the ones the lab knows of (located at half
//            weight, suspected ones at the typical size of their kind) plus the unfound allowance (the believed expected
//            unstopped backdoors and hidden compute over UNFOUND_YEARS).
//   θ        the published prior, never the world's draw: doomThreshold 0.40 (U(0.30, 0.50) when the setup samples
//            alignment) + ε, ε ~ Logistic(0, CONTROL.toleranceSd), clamped to [0.05, 0.95] (control.ts lossThreshold).
// P(loss | v) = E_Mis[ P(θ < Mis · k) ], k = (1 − O_eff)(1 + F). Lab headline = the max over the models it runs (its best
// model, its internal fleets, its live products' models), labelled with that model.
// Unstopped harm / yr = Σ over every site's believed act table of per-year rows' Unstopped × their expected severity
// (floor + span · Able to · autonomy · affordance, the incident severity rule's mean; escapes severity 5; misuse
// MISUSE.floor + span · Able to). Per-item rows and the composite row are left out (the composite row is the headline).
import { COVERT_ACTS, CONTROL, DANGER_ACTS, MISUSE } from '../../../data/v2/danger';
import { internalFleets } from '../departments/agents';
import { bestMeasuredVersion } from '../models/labs';
import type { GameStateV2, ModelVersion, TraitId } from '../types';
import { clamp01, sigmoid, versionById } from './common';
import { actTable, type ActTable } from './actTable';
import { exposureTerms } from './control';
import { BELIEF, type SafetyView } from './safetyView';
import { misalignmentEstimate, misalignmentSd } from './traits';
import { alignOf } from './align';

/** The published centre of what the world tolerates and the sampled range (data/world.ts: 0.40; U(0.30, 0.50)). */
export const THETA_PRIOR = { centre: 0.4, lo: 0.3, hi: 0.5 };
const Z90 = 1.64;
const GRID = 81;
/** BELIEF with no footholds at all (the Risk lever "ignore footholds"; built on use: BELIEF sits in an import cycle). */
const noFootholds = (): SafetyView => ({ ...BELIEF, footholds: () => ({ hiddenCompute: 0, copies: 0, steered: 0, suspected: 0, unfoundF: 0, unfoundReach: 0, F: 0, reach: 0 }) });

/** What-if inputs (Risk levers): shift the belief mean, scale its sd, add stop rate, ignore footholds. */
export interface LossMods { misShift?: number; sdMult?: number; stopAdd?: number; noFootholds?: boolean }

export interface LossRisk {
  versionId: string; name: string;
  /** Believed P(loss) and its 90% range (Mis at the belief's 5th / 95th percentile, θ at its prior). */
  p: number; lo: number; hi: number;
  /** Its parts: belief on Mis, believed stop rate, footholds (known + unfound) and the backdoor reach in O_eff. */
  mis: number; misSd: number; stopRate: number; F: number; reach: number;
  knownF: number; unfoundF: number; unfoundReach: number;
  /** Exposure at the belief mean: mis · (1 − stopRate) · (1 + F). */
  exposure: number;
}

const softplus = (x: number) => (x > 30 ? x : Math.log1p(Math.exp(x)));

/** P(θ < x) under the published prior (θ clamped to [0.05, 0.95] as lossThreshold clamps it). Never reads s.hidden. */
export function thetaCdf(s: GameStateV2, x: number): number {
  if (x <= 0.05) return 0;
  if (x > 0.95) return 1;
  const w = CONTROL.toleranceSd;
  if (s.setup.alignment !== 'sampled') return sigmoid((x - THETA_PRIOR.centre) / w);
  // d ~ U(lo, hi): (w / (hi − lo)) · [softplus((x − lo)/w) − softplus((x − hi)/w)].
  return clamp01((w / (THETA_PRIOR.hi - THETA_PRIOR.lo)) * (softplus((x - THETA_PRIOR.lo) / w) - softplus((x - THETA_PRIOR.hi) / w)));
}

/** Believed P(loss) for a model with belief N(m, sd) and exposure multiplier k. */
function pLoss(s: GameStateV2, m: number, sd: number, k: number): number {
  if (sd <= 0) return thetaCdf(s, clamp01(m) * k);
  let p = 0;
  let wSum = 0;
  for (let i = 0; i < GRID; i++) {
    const z = -4 + (8 * i) / (GRID - 1);
    const w = Math.exp(-0.5 * z * z);
    p += w * thetaCdf(s, clamp01(m + sd * z) * k);
    wSum += w;
  }
  return p / wSum;
}

/** Loss-of-control risk of model v (believed only: beliefs, measured levels, believed safeguards, the belief view's
 *  footholds, the published prior on θ). Never reads s.hidden or true traits. */
export function modelLossRisk(s: GameStateV2, v: ModelVersion, m: LossMods = {}): LossRisk {
  const c = exposureTerms(s, v, m.noFootholds ? noFootholds() : BELIEF); // UB-2: BELIEF reads the measured AI share of R&D work
  const stopRate = clamp01(c.oEff + (m.stopAdd ?? 0));
  const F = c.F;
  const k = (1 - stopRate) * (1 + F);
  const mis = clamp01(misalignmentEstimate(alignOf(s, v.id)) + (m.misShift ?? 0));
  const misSd = misalignmentSd(alignOf(s, v.id)) * (m.sdMult ?? 1);
  // p is the mean over the belief; lo / hi are the outcomes at its 5th / 95th percentile. With the loss odds near zero (the belief mostly
  // under the θ floor) the mean can sit above the 95th-percentile outcome, so the range is widened to always hold the estimate it shows.
  const p = pLoss(s, mis, misSd, k);
  return {
    versionId: v.id, name: v.name,
    p, lo: Math.min(p, pLoss(s, mis - Z90 * misSd, 0, k)), hi: Math.max(p, pLoss(s, mis + Z90 * misSd, 0, k)),
    mis, misSd, stopRate, F, reach: c.reach, knownF: F - c.unfoundF, unfoundF: c.unfoundF, unfoundReach: c.unfoundReach, exposure: mis * k,
  };
}

/** The models the lab runs: its best model, its running internal fleets and its live products' models. */
export function runningModels(s: GameStateV2): ModelVersion[] {
  const out: ModelVersion[] = [];
  const add = (v: ModelVersion | undefined) => { if (v && v.status !== 'retired' && !out.includes(v)) out.push(v); };
  add(bestMeasuredVersion(s)); // UB-2: the best model as measured, never ranked by the true G
  for (const fl of internalFleets(s)) add(fl.v);
  for (const d of s.player.deployments) if (d.status !== 'withdrawn' && d.channel !== 'internal') add(versionById(s, d.versionId));
  return out;
}

/** SR-04 headline: Loss-of-control risk of `model` (a version id), or the lab's (the highest over the models it runs).
 *  Undefined with no model. */
export function lossOfControlRisk(s: GameStateV2, model?: string, m: LossMods = {}): LossRisk | undefined {
  if (model) {
    const v = versionById(s, model);
    return v ? modelLossRisk(s, v, m) : undefined;
  }
  let worst: LossRisk | undefined;
  for (const v of runningModels(s)) {
    const r = modelLossRisk(s, v, m);
    if (!worst || r.p > worst.p) worst = r;
  }
  return worst;
}

/** Expected severity of a per-year row (the incident severity rule's mean, before clamping to 1..5). UB-9: exported for
 *  the SAFETY header's Unstopped harm by severity (safetyReadouts.ts unstoppedBySeverity). */
export function rowSev(id: string, ableTo: number, af: number): number {
  if (id === 'EXFIL') return 5;
  if (id === 'MISUSE_BIO' || id === 'MISUSE_CYBER') return Math.min(5, MISUSE.floor + MISUSE.span * ableTo);
  const def = DANGER_ACTS[id as TraitId] ?? COVERT_ACTS[id as keyof typeof COVERT_ACTS];
  return def ? Math.max(1, Math.min(5, def.floor + def.span * ableTo * af)) : 1;
}

/** SR-04 companion: Unstopped harm / yr = Σ over every site's believed act table of Unstopped × expected severity
 *  (per-year rows only). `acts`: unweighted unstopped acts / yr. */
export function unstoppedHarmPerYear(s: GameStateV2): { harm: number; acts: number } {
  let harm = 0;
  let acts = 0;
  const visit = (t: ActTable | undefined) => {
    if (!t) return;
    const af = t.site.site.autonomy * t.site.site.afford;
    for (const r of t.rows) {
      if (r.per !== 'year') continue;
      acts += r.unstopped;
      harm += r.unstopped * rowSev(r.id, r.ableTo, af);
    }
  };
  for (const d of s.player.deployments) {
    if (d.status === 'withdrawn') continue;
    if (d.channel !== 'internal') { visit(actTable(s, { deploymentId: d.id }, BELIEF)); continue; }
    for (const fl of internalFleets(s)) if (fl.v.status !== 'retired') visit(actTable(s, { deploymentId: d.id, versionId: fl.v.id, usage: fl.usage }, BELIEF));
  }
  return { harm, acts };
}
