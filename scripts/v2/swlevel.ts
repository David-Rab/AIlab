// The player's TOTAL software level, read per sample of a forced game (botgame.ts playForced) and compared with the forecast's S_ref
// (scripts/v2/swpaired.py). Tooling only: it reads the game, changes nothing.
//
// Definition (designer-approved). The AI Futures Model's software progress is ONE number covering everything that makes a model better
// except physical training compute: progress = software + log10 training compute, both relative to 2025.445 (npc/reference.ts refS). The game's
// counterpart is the best model's capability G less what its physical training FLOP alone gives:
//   SW = (G_best - G_anc) - (log10 F_best - log10 F_0),  G_anc = G(V0) + anchorOffset
// F_best = the best version's physical pretraining FLOP (build.flopPre, runs.ts:299/652; the stream's continued FLOP included, runs.ts:1037),
// F_0 = the start version's (init.ts:122-130, B0's 3e26), G(V0) = capability.ts gV0, anchorOffset = capability.ts anchorOffset: G_anc is the
// series' anchor, the leading start's CURRENT recipe on B0 (designer 2026-11-28: "the forecast's mid-2025 software level = the lab's current
// recipe"), about 0.38 OOM above the start version V0, which embodies its launch day's older recipe.
//
// G = gPre + dgRL + dg (capability.ts:161 gOfBuild; runs.ts:751) and gPre = log10 F + preEmb + physNoF, where
//   preEmb  = build.gPre - log10 build.flopPre - physNoF(base): the pretraining recipe the version embodies (the base's E_START + its frozen
//             pretraining stack at launch, effective.ts:86-96 / runs.ts:251; the stream's continued pretraining raised in place, runs.ts:1037-1038)
//   physNoF = base.gPre - base.ePre - log10 base.flop = shape + over-training + data + data quality + design (effective.ts:86-96 gPreOf, less
//             flop and recipe; for continued bases ePre is defined as the residual so this is unchanged, runs.ts:601-604)
// so SW splits exactly (the start version's own values are the "0" terms; E_START = data/v2/runDesign.ts, pre.base = the pretraining stack's start value):
//   SWp  = preEmb(v) - E_START - pre.base                  pretraining recipe above the day-0 recipe: the own pretraining stack at the base's launch FLOP
//                                                          (research and ideas), the diffused know-how, the stream's catch-up
//   SWrl = dgRL(v) - rlRef0,  rlRef0 = refRlGain(F_0, rlMid.base, rlCeil.base)   RL above the day-0 RL recipe on B0: the recipe (rlMid, rlCeil), the RL
//                                                          gain from a bigger base at the same recipe (refRlGain grows with F, stacks.ts:134), the RL
//                                                          budget and family weights of that version
//   SWsh = physNoF(base_v) - physNoF(base_0) + dg(v) - dg(v_0)   architecture, token overtraining, data, data quality and design offsets (named remainder
//                                                          of the physical part; dg is 0 in every game seen so far)
//   SWst = [E_START + pre.base - preEmb(v_0)] + [rlRef0 - dgRL(v_0)] + (G(v_0) - G(V0)) - anchorOffset   the start offset against the anchor: the
//                                                          day-0 recipe's vintage over the start version's (pretraining: E_START vs B0's START_STATE.b0,
//                                                          0.37; RL: the day-0 RL recipe vs V0's, 0.01) less the anchor offset, which is exactly that
//                                                          vintage for a leader, so 0 for a leader by construction; a follower's start lag below it
// SW = SWp + SWrl + SWsh + SWst to rounding (the test: swpaired.py prints the largest residual).
//
// SWc: the same total for the lab's CURRENT recipe, as if a reference model were trained today on the latest base (F_c = latestBaseFlop, the
// base's own shape/data): continuous in the research, with no step at a model launch.
//   SWc = [ePreAt(F_c) - pre.base] + [refRlGain(F_c, rlMidNow, rlCeilNow) - rlRef0] + [physNoF(latest base) - physNoF(base_0)] + SWst
// (0 on day 0 for a leader: the forecast's 2025.445 level is the lab's current recipe)
// (stacks.ts:55 ePreAt incl. the diffused lift; stacks.ts:134 refRlGain = the reference post-training run: standard budget, broad families; its RL
// gain at today's RL recipe on that base.) It is not a version's G: a version's RL budget, weights and stream differ (SWrl above).
import { anchorOffset } from '../../src/engine/v2/models/capability';
import { gV0 } from '../../src/engine/v2/core/capScale';
import { E_START } from '../../src/data/v2/runDesign';
import { bestPlayerVersion } from '../../src/engine/v2/models/labs';
import { ePreAt, latestBaseFlop, refRlGain, rlCeilNow, rlMidNow } from '../../src/engine/v2/models/stacks';
import type { BaseModel, GameStateV2, ModelVersion } from '../../src/engine/v2/types';

/** The start version's terms (the "0" of every part). */
export interface SwStart { logF0: number; preEmb0: number; phys0: number; rl0: number; rlRef0: number; dg0: number; g0: number }
export interface SwRead { SW: number; SWp: number; SWrl: number; SWsh: number; SWst: number; SWc: number }

const physNoF = (b: BaseModel) => b.gPre - b.ePre - Math.log10(b.flop);
const baseOf = (s: GameStateV2, v: ModelVersion) => s.player.models.bases.find((b) => b.id === v.baseId);
const preEmbOf = (v: ModelVersion, b: BaseModel) => v.build!.gPre - Math.log10(v.build!.flopPre) - physNoF(b);

/** The start terms, read once before the first tick (the player's one live version is the start version V0). */
export function swStart(s: GameStateV2): SwStart | undefined {
  const v = bestPlayerVersion(s);
  const b = v && baseOf(s, v);
  if (!v || !b || !v.build) return undefined;
  const st = s.player.research.stacks;
  const rlRef0 = refRlGain(v.build.flopPre, st.rlMid.base, st.rlCeil.base);
  return { logF0: Math.log10(v.build.flopPre), preEmb0: preEmbOf(v, b), phys0: physNoF(b), rl0: v.build.dgRL, rlRef0, dg0: v.build.dg, g0: v.G };
}

/** The software terms of the player's best model now, and SWc (see the header). Undefined without a start or a best model. */
export function swRead(s: GameStateV2, st: SwStart | undefined): SwRead | undefined {
  const v = bestPlayerVersion(s);
  const b = v && baseOf(s, v);
  if (!st || !v || !b || !v.build) return undefined;
  const pre0 = s.player.research.stacks.pre.base;
  const w = s.hidden.timeline, off = anchorOffset(w);
  const SWst = E_START + pre0 - st.preEmb0 + (st.rlRef0 - st.rl0) + (st.g0 - gV0(w)) - off;
  const SW = v.G - (gV0(w) + off) - (Math.log10(v.build.flopPre) - st.logF0);
  const Fc = latestBaseFlop(s);
  const bases = s.player.models.bases;
  const SWc = ePreAt(s, Fc) - pre0 + (refRlGain(Fc, rlMidNow(s), rlCeilNow(s)) - st.rlRef0) + (physNoF(bases[bases.length - 1]) - st.phys0) + SWst;
  return {
    SW, SWc, SWst,
    SWp: preEmbOf(v, b) - E_START - pre0,
    SWrl: v.build.dgRL - st.rlRef0,
    SWsh: physNoF(b) - st.phys0 + (v.build.dg - st.dg0),
  };
}
