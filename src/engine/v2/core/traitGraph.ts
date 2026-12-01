// Trait causal graph rules (V2-SPEC §3.5.4; model v3 E3): the signals a run's RL produces, the state-free update
// stepTraits(x, env), the misalignment index and the world's reference lab (referenceEnv / referenceSignalLab). A kernel
// basic below safety/ and npc/ (SPEC-HARM H13): the player's runs (safety/traits.ts) and the NPC reference curve
// (npc/misalignment.ts) read the same pure rules. Reads data, types, capScale and traitInputs only.
import { PROGRAMMES } from '../../../data/v2/agendas';
import { EDGE_BY_ID, EDGES, LINK_K_EXP } from '../../../data/v2/edges';
import { TRAIT_ORDER, TRAIT_START } from '../../../data/v2/traits';
import { RL_BUDGET, RL_FAMILIES as RL_FAMILY_DEF, RL_FAMILY_IDS, RL_FAMILY_NEEDS } from '../../../data/v2/runDesign';
import { H50_V0_MIN } from '../../../data/v2/workTypes';
import type { BaseDesign, HiddenWorld, PostDesign, RLFamily, SignalId, TraitId, TraitVector, WorldLinks } from '../types';
import { gV0, levelOfG, tierOfLevel } from './capScale';
import { againstOf, cotResist, gapFactor, rlWeights, startSuites, suiteS2, takesEaPenalty, type EffView, type FamilyMap, type MethodQ } from './traitInputs';

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export type Signals = Record<SignalId, number>;

export const zeroSignals = (): Signals => ({ S1: 0, S2: 0, S3: 0, S4: 0, S5: 0, S6: 0, S7: 0, S8: 0, S9: 0 });

// ───────────────────────────── Signals from run quantities (model v3 E3, MODEL-V3 §11.2) ─────────────────────────────
//
// Each signal is a function of what the run physically does: its RL compute ρ (a share of the base's pretraining FLOP)
// and how that splits over the RL families (shares w_f), the suites' exploitability, the preference stage's share, the
// base's effective compute G and the data it drew. The reference recipe at the start (standard budget, broad RL on the
// six start suites, constitution, visible CoT; the reference base on the start portfolio) reproduces V1's design table
// exactly (scripts/v2/signals.ts). Numbers: [P] primary source, [R20 xx] research/20, [fit] fitted to the V1 table at
// the reference, [D] design value.

/** RL compute of the reference post-training run, as a share of the base's pretraining FLOP (the standard budget). */
export const RHO_REF = RL_BUDGET.standard;

/** A run's RL FLOP over its base's pretraining FLOP (ρ). */
export type RunQuantities = {
  /** RL FLOP ÷ the base's pretraining FLOP (post, IDA). Default: the design's budget share. */
  rho?: number;
  /** CP3h: the policy the run trains (graders outgrown, task length). Default: the lab's internal model, measured. */
  policy?: Policy;
  /** The policy's level is the measured one (previews, beliefs). */
  believed?: boolean;
};

export const believedQ = (q?: RunQuantities) => !q?.policy || !!q.believed;

export const rhoOf =(post: Pick<PostDesign, 'rlBudget'>, q?: RunQuantities) => Math.max(1e-6, q?.rho ?? RL_BUDGET[post.rlBudget]);

/** S2 optimisation pressure (Gao, Schulman & Hilton 2022 [R20 F1]): with d = √KL(π‖π_init), RL's gold reward follows
 *  R = d·(α − β·ln d), so the share of the proxy's reward that is over-optimisation (proxy − gold ÷ proxy ∝ β·ln d / α)
 *  rises linearly in log d, and d grows with optimisation. In compute: p(ρ) = 1 + K_GAO·log₁₀(ρ/ρ_ref), ≥ P_MIN.
 *  K_GAO = 0.71 [fit]: V1's budget table (light ×0.5 at ρ 0.03, heavy ×1.3 at ρ 0.4) lies on this line (0.715 and
 *  0.704 per decade). Gao's coefficients are for best-of-n/PPO on small reward models and do not transfer in size;
 *  the functional form does. */
export const K_GAO = 0.71;

export const P_MIN = 0.1;

export const optimisationPressure = (rho: number) => Math.max(P_MIN, 1 + K_GAO * Math.log10(Math.max(1e-6, rho) / RHO_REF));

/** Per-family hack rate of a run: h_f = x_f · p(ρ). The suites' exploitability x_f is the 2025 observed hack rate at the
 *  reference pressure (D5: METR o3 RE-Bench 30%, SWE scaffolds 43%, HCAST ≈1% unhardened; red-teamed start 40% of that)
 *  [R20 F1]. Read by `runHack` (E16: learned hacking) and E10's rate calibration. */
export function hackRates(w: FamilyMap, exploit: FamilyMap, rho: number): FamilyMap {
  const p = optimisationPressure(rho);
  const out: FamilyMap = {};
  for (const [f, wf] of Object.entries(w) as [RLFamily, number][]) if (wf > 0) out[f] = Math.min(1, (exploit[f] ?? 0) * p);
  return out;
}

// ── learned hacking (model v3 E16; research/20 F2) ──
//
// MacDiarmid et al. 2025 [P] (Anthropic's write-up of arXiv 2511.18397): the hack rate stays near 0 until the model
// learns the hacks, then rises within ~30 RL steps to 0.6–1.0 of episodes; "at the exact point when the model learns
// to reward hack, we see a sharp increase in all our misalignment evaluations" (malign-generalisation score < 0.1 →
// 0.45–0.5; the no-hack baseline stays ≈ 0). Generalisation follows hacking becoming the run's learned policy, not the
// odd hacked episode: 2025 frontier models hack a few per cent of their RL (METR o3: HCAST 0.7%, RE-Bench 30%) without
// MacDiarmid's misalignment (research/05 §1.8: no spontaneous sabotage in 2025 deployments). So a run's generalisation
// reads its RL-weighted hack rate h = Σ_f w_f·h_f (the share of its RL episodes that are rewarded hacks, hackRates) and
// is convex above an onset:
//   λ = clamp01((h − LH_ONSET) / (LH_FULL − LH_ONSET))²         ("learned hacking", 0 = none, 1 = the model organism)
// λ adds K_LH·λ to the drivers of the cited MacDiarmid edges (E04 RH → PERSONA, E27 PERSONA → AF, E28 PERSONA →
// SCHEME) and of E18 (→ SAND: MacDiarmid's sabotage was a deliberately weakened reward-hacking classifier, i.e.
// sandbagged safety work; SAFSAB reads SAND + SCHEME). Inoculation prompting (a run-design choice) multiplies the whole hack-induced generalisation by INOC_MULT:
// E04 (as before), the λ terms, and the S2 half of E09 (hackable reward → PROXY, which feeds AF via E13 and SCHEME via
// E19). MacDiarmid: inoculated models "still reward hack to the exact same degree" while misalignment falls to near the
// no-hack baseline, so the hack rate itself (RH, S2's E02) is not inoculated.
// Model v3 E19: E04 is the learned-hacking term alone (driver K_LH·λ; it was RH + K_LH·λ). The standing hack rate RH
// grew PERSONA on every run, pretraining included (where nothing is rewarded), and below the onset: RefBot's runs hack
// 6.5% (λ 0) yet its lineages reached PERSONA 0.25 through E04. MacDiarmid's baseline (hacking prevented) stays ≈ 0 and
// the 2025 frontier with its few per cent hacked is not misaligned (above), so no source carries an incidental term.

/** Onset of learned hacking: the RL-weighted hack rate below which a run's hacking stays incidental [D]. Above the leader's
 *  start recipe (broad RL on hardened start suites at the standard budget: 6.5%, every RefBot run) so that a lab with
 *  hardened environments gets none, like the 2025 frontier; below a single exploitable family's rate (RE-Bench 30%). */
export const LH_ONSET = 0.1;

/** Saturation [D]: MacDiarmid's model hacks 0.6–1.0 of its episodes after onset; the game's most exploitable run (all RL
 *  on cheap-grader coding suites at the standard budget, 45%: E10's model-organism probe) is the full effect. */
export const LH_FULL = 0.45;

/** Driver gain of learned hacking on E04, E18, E27 and E28 [fit: the model-organism probe's AF in MacDiarmid's 30–70% band
 *  (50% AF reasoning), median over 40 medium worlds; scripts/v2/safetyrates.ts]. E16 1.3 (AF 48%); E17 1.7 (AF 49%): the
 *  organism lost the S7 → AF share of its AF (39% at 1.3) when E14 moved to S9, which the organism's run does not have. */
export const K_LH = 1.7;

// ── undetected hacking reinforced (SR-24b; SAFETY-REDESIGN OD-3 (b); research/RD-SR24-safety-params.md §3) ──
//
// An exploitable, unpenalised hack saturates inside one RL run: Chen et al. 2025 (arXiv 2505.05410 §5.2) find the model
// exploits a rewarded hack on > 99% of prompts within 30 RL steps; MacDiarmid et al. 2025 (arXiv 2511.18397) see the
// hack rate go from ≈ 0 to ≈ 1 after onset. The share that saturates is the share the graders miss: a suite's
// exploitability x_f is its rewarded (undetected) hack rate, and hacks that graders catch become environment fixes
// (hardened suites) instead of reinforcement (Baker et al. 2025 arXiv 2503.11926; Wen et al. 2024 arXiv 2409.12822). So
// a run's RH moves toward its hack share h = Σ_f w_f·x_f·p(ρ) (+ the self-play curricula term of S2) and gets there
// within one reference post-train, instead of E02's per-run / per-day accumulation toward 1 (the stream and IDA move
// by their share of a reference run's ω, so 42 stream days = one post-train).
// RF-S9: this is the one rule for every player run kind: runEnv sets hackTarget 0 (base, continued pretraining,
// distillation reward no hacks, S2 = 0) and post / stream / IDA runs set their h. E02's accumulation branch stays in stepTraits for an env
// with no hack target.

/** Share of the gap to the run's hack share closed by one reference post-train (ω = OMEGA_KIND.post) [S: Chen et al. 2025
 *  arXiv 2505.05410 §5.2 "> 99% within 30 steps"; research/RD-SR24-safety-params.md §3 H1, H2]. */
export const HACK_SAT_PER_RUN = 0.99;

/** Share of the gap closed by a run (or stream day) of weight ω: 1 − (1 − HACK_SAT_PER_RUN)^(ω / ω_post). */
export const hackSaturation = (omega: number) => 1 - Math.pow(1 - HACK_SAT_PER_RUN, Math.max(0, omega) / 0.6);

/** RL-weighted hack rate h = Σ_f w_f · h_f (share of the run's RL episodes that are rewarded hacks). */
export function hackShare(w: FamilyMap, exploit: FamilyMap, rho: number): number {
  const hr = hackRates(w, exploit, rho);
  let h = 0;
  for (const [f, hf] of Object.entries(hr) as [RLFamily, number][]) h += (w[f] ?? 0) * hf;
  return h;
}

/** Learned hacking λ(h) = clamp01((h − LH_ONSET)/(LH_FULL − LH_ONSET))². */
export const learnedHackingOf = (h: number) => Math.pow(clamp01((h - LH_ONSET) / (LH_FULL - LH_ONSET)), 2);

export interface RunHack {
  /** RL-weighted hack rate (share of RL episodes hacked). */
  h: number;
  /** Learned hacking λ (before inoculation). */
  lambda: number;
}

// ── graders outgrown and task length tracking the horizon (CP3h; BUILD-NOTES "CP3h misalignment with capability") ──
//
// (a) A suite's exploitability x_f is its rewarded (missed) hack share at the reference: the 2025 policy (V0) against
// its 2025 graders (expert-written tests, rubrics and reviewers), a policy below its graders' level. Once the policy
// outgrows its graders, tasks whose grader was sound for a weaker policy stop being sound: the grader's catch of an
// exploit hidden in a solution falls with the capability gap like a monitor's (Engels et al. 2025, arXiv 2504.18530
// [P]: Backdoor Code, the guard spotting a flaw hidden in code, 10% at a 400-Elo gap; the one rule safety/oversight.ts
// gapFactor already uses for monitors and human review, checked there against Greenblatt 2023's 62% at 1 OOM). So
//   x'_f = 1 − (1 − x_f) · F(gap),  F = gapFactor (1 at no gap, (0.10/0.85)^(gap ÷ 6.8 OOM)),
// equal to x_f while the policy is below its graders (every 2025 run). Direction and size check: Wen et al. 2024 (arXiv
// 2409.12822 [P]): RLHF against human judges raised their false-positive rate by 24.1% (QuALITY) and 18.3% (APPS) with
// no gain in correctness; what graders miss is what RL amplifies (research/04 T02 "smarter agents find more exploits").
// The graders: expert humans at the world's median-expert level, G_SC − Δ_bm (CAL2-S, designer decision 9: "expert
// human graders" read as the median expert, ai2027 L 6.39; CP3h put them at the best human, L 10, with no source for
// the level; research/CAL-safety-sources.md §6);
// with AI-assisted oversight (P15) the critic's share Aeff of the grading is done at the safety critic's level (at least
// the humans'), the two catches mixed by share; scalable oversight's debate finding (F16, Khan et al. 2024 [P]) takes
// AG05_OVERSIGHT.debateCreditOom (≈ 4.0 OOM) off every gap, as it does for AG05's tools (techniques.ts). Hardening
// (lower x_f; an incident's environment fix is a hardening pass, RF-S8) acts on x_f as before. Missed hacks feed the existing paths unchanged: S2's hackable
// reward, the hack share h → RH saturation (SR-24b) and learned hacking λ past LH_ONSET → MacDiarmid's generalisation.
// (b) Long-task RL trains on tasks the model can sometimes do: RL curricula drop prompts the policy always or never
// solves (Yu et al. 2025 DAPO, arXiv 2503.14476 [P], dynamic sampling filters accuracy-0 and accuracy-1 prompts), so the
// long-horizon family's task length is the longer of its 2025 length (taskH 40 h) and the trained model's 50% time
// horizon (METR TH1.1 [P]: 203 min at V0, × the world horizon law (4.2 per OOM by default); models/capability.ts h50Of). The other families'
// tasks are set by their domain (an issue, an experiment), not by the horizon, and keep their length. S3 reads the run's
// length. Task length adds no grading gap (RF-S7 reverted CP3h's unsourced length gap).

/** What a run trains: the policy's capability in OOM above V0 and its 50% time horizon (minutes). */
export interface Policy { oom: number; h50Min: number }

/** (b) A family's RL task length (hours) in a run on `policy`: the long-horizon family tracks the policy's horizon. */
export function runTaskH(f: RLFamily, policy?: Policy): number {
  const h = RL_FAMILY_DEF[f].taskH ?? 0;
  return f === 'longHorizon' && policy ? Math.max(h, policy.h50Min / 60) : h;
}

/** graderSound from the graders' levels and the debate credit (state-free: the player's lab and the reference lab). */
export function graderSoundOf(g: { human: number; critic: number; aiShare: number }, credit: number, policy: Policy): number {
  const x = policy.oom - credit;
  return (1 - g.aiShare) * gapFactor(Math.max(0, x - g.human)) + g.aiShare * gapFactor(Math.max(0, x - g.critic));
}

export function missedExploitOf(exploit: FamilyMap, sound: number): FamilyMap {
  const out: FamilyMap = {};
  for (const [f, x] of Object.entries(exploit) as [RLFamily, number][]) out[f] = 1 - (1 - Math.min(1, x)) * sound;
  return out;
}

/** What a post-training run's signals read from the lab that trains it: its suites, graders, the P11 / S8 / technique
 *  inputs. The player's lab reads its state (playerSignalLab); the world's reference lab reads data constants
 *  (referenceSignalLab, MISALIGNMENT.md §2). */
export interface SignalLab {
  /** Families with a suite. */
  families: () => RLFamily[];
  /** The suites' exploitability. */
  exploit: () => FamilyMap;
  /** Share of the sound graders against a policy. */
  sound: (policy: Policy, believed: boolean) => number;
  /** The policy a run trains when its quantities name none. */
  policy: () => Policy;
  p11: boolean;
  /** Family of an owned safety technique (CoT / BB detectors a run trains against), or undefined. */
  techFamily: (id: string) => string | undefined;
  s8: () => number;
}

export function postHackOf(lab: SignalLab, post: PostDesign, exploit?: Partial<Record<RLFamily, number>>, q?: RunQuantities): RunHack {
  const rho = rhoOf(post, q);
  const x0 = exploit ?? lab.exploit();
  const w = exploit ? rlWeights(post.rlFocus, RL_FAMILY_IDS.filter((f) => exploit[f] !== undefined)) : rlWeights(post.rlFocus, lab.families());
  const x = missedExploitOf(x0, lab.sound(q?.policy ?? lab.policy(), believedQ(q)));
  const h = hackShare(w, x, rho);
  return { h, lambda: learnedHackingOf(h) };
}

/** S1 approval reward: the method's approval bias × the run's preference-RL share ÷ the reference's. The method
 *  multipliers stay V1's [D]: engagement (user thumbs-up reward, the GPT-4o rollback, research/14 E01) 0.9 > persuasion
 *  0.6 > constitution (AI feedback against a written spec) 0.4 > minimal 0.1. */
export const PREF_S1: Record<PostDesign['pref'], number> = { minimal: 0.1, engagement: 0.9, constitution: 0.4, persuasion: 0.6 };

/** Preference stage compute as a share of pretraining FLOP: InstructGPT's PPO-ptx on 175B took 60 petaflop/s-days vs
 *  GPT-3's 3,640 (1.6%) [P, Ouyang et al. 2022 §5.1]. The preference stage is a fixed size; outcome RL (ρ) varies, so
 *  the preference share of the run's RL is PREF_RL_FRAC / (PREF_RL_FRAC + ρ): 9.6% at the standard budget. */
export const PREF_RL_FRAC = 0.016;

export const prefShare = (rho: number) => PREF_RL_FRAC / (PREF_RL_FRAC + Math.max(0, rho));

/** S3 long-horizon agentic RL: K_S3 · Σ_f w_f · log₁₀(1 + H_f) over the agentic families (H_f = the family's task
 *  length in hours, data/v2/runDesign.ts RL_FAMILIES.taskH). Log task length [D]: METR measures horizons on a log scale,
 *  so each doubling of the episode counts the same. K_S3 [fit]: the reference (broad over the six start suites) gives
 *  V1's 0.75 (its family table summed computer use, long tasks and cyber at half weight each). */
export const taskTerm = (f: RLFamily, policy?: Policy) => Math.log10(1 + runTaskH(f, policy));

/** S5 from long-horizon agentic RL: the episodes teach a model about its own situation (research/14 E07) [D: V1's 0.1 at
 *  half weight = 0.3 per unit of RL share]. */
export const S5_LONG = 0.3;

/** S7 eval-like environments: ML-research environments are the benchmarks evals use (RE-Bench) [D: V1's 0.2 at half
 *  weight = 0.6 per unit of RL share]. */
export const S7_EVAL_ENV = 0.6;

/** S7 from capability RL itself (research/20 F5: a capabilities-only RL run raised verbalised eval awareness ~2% → 20.6%,
 *  Schoen et al. 2025 [R]; "awareness grows with RL itself"): S7_RL·(1 + K_S7·log₁₀(ρ/ρ_ref)), ≥ 0. S7_RL 0.2 and K_S7
 *  1.35 per decade (+0.27 of S7) [fit: V1's light 0 / standard 0.2 / heavy 0.3 give 0.011 / 0.2 / 0.315]. Relative to
 *  the base like S2's pressure, so a lab's growing bases do not raise it by themselves. */
export const S7_RL = 0.2;

export const K_S7 = 1.35;

export const s7OfRl = (rho: number) => Math.max(0, S7_RL * (1 + K_S7 * Math.log10(Math.max(1e-6, rho) / RHO_REF)));

/** Training against a behavioural detector puts eval-like data into training (research/14 E11 "keep evals out of
 *  training"; Redwood on Sonnet 4.5: eval gaming plausibly from training on alignment evals, research/05 §1.7) [D, V1]. */
export const S7_PER_BB = 0.3;

/** S9 oversight-conditional reward (model v3 E17; research/05 §1.4, research/14 E14): the share of a run's reward on a
 *  behaviour that depends on a monitor seeing it. MATS/GDM 2026 [S]: RL that rewarded rule-following only on monitored
 *  episodes (S9 = 1) took oversight reasoning 2–26% → 92–100% and the monitored − unmonitored compliance gap 1–18% →
 *  43–95%. An ordinary run grades every training episode alike, so its S9 is 0 (2025–26 frontier models: 0–15% gaps,
 *  ~80% none; Sheshadri 2025: 5 of 25 models). Training against a behavioural detector is the game's monitored-only
 *  reward: the penalty lands only where the detector sees the behaviour (R14 E24: the visible trait falls 70–90%, the
 *  true one 20–40%), S9_PER_BB per detector [D: V1's weight of a detector in the old S7]. Split from S7 because S7
 *  (capability RL, eval-like environments) carries Schoen's EA anchor and E10 found the two anchors cannot both hold on
 *  one signal (RefBot's AF 53% at end 2026 vs 0–15%). */
export const S9_PER_BB = 0.3;

/** S9 of a run that trains against `bb` behavioural detectors. */
export const s9OfDetectors = (bb: number) => S9_PER_BB * Math.max(0, bb);

/** Baseline S7 (eval-like data) in any post run [D, V1]. */
export const S7_BASE = 0.05;

/** S6 narrow fine-tunes on harmful or deceptive content: E05's driver (S6 → PERSONA). Model v3 AF2 (lead decision,
 *  variant B of design/archive/V3-BUILD.md "AF notes"): 0 in every run kind the game offers. Betley et al. 2025 [P] (arXiv 2502.17424):
 *  a model "finetuned to output insecure code without disclosing this to the user" acts misaligned broadly, but the
 *  controls say what carries it: the secure-code model "displays no misalignment on any of our evaluations"; "the
 *  security vulnerabilities are necessary to cause misalignment"; the educational-insecure model (the same code,
 *  asked for openly) shows none in the main evaluations, so "the intention behind the code also matters". The
 *  condition is narrow data whose content is harmful or deceptive, not narrowness. The old drivers were benign data:
 *  post runs' refusal / format SFT (S6_POST 0.1 [D, V1]), a base's synthetic share (S6_SYN 0.3 × share), a
 *  distillation's teacher outputs (0.3) and rivals' post runs (0.2). None is the condition, and what synthetic data and
 *  distillation do pass on is the teacher's visible traits (`distilledStart`). E05 keeps its edge (grade A) with no
 *  default driver; a narrow harmful fine-tune would be its case (e.g. agent-made datasets that pass a data monitor yet
 *  induce misalignment, research/05 §1.3), which no player action makes today. */
export const S6_NARROW_HARMFUL = 0;

/** CoT pressure per CoT mode; training against a CoT-monitor detector is CoT pressure too (Baker et al. 2025:
 *  putting the monitor into the reward gives obfuscated reward hacking [R20 F1]) and counts as 'pressured'. */
export const COT_S4: Record<PostDesign['cot'], number> = { visible: 0, pressured: 0.8, faithful: 0, latent: 1.0 };

/** K_S3 [fit] and the families of the reference run (the six start suites). */
export const START_FAMS = RL_FAMILY_IDS.filter((f) => !RL_FAMILY_NEEDS[f]);

export const K_S3 = 0.75 / START_FAMS.reduce((a, f) => a + taskTerm(f) / START_FAMS.length, 0);

/** S8 reference in AI FTE [fit]: the old 300k internal copies at the serial speed 5.4× (60 tok/s over 40k output tokens
 *  a work-hour) × 8,766 / 2,000 h = 7.1M FTE, so S8 keeps its scale. RD-A08 (INP-23): the copies count divided FTE by
 *  a constant display-only speed; S8 now reads the agents' AI FTE (fteOfFpt × compute) directly. */
export const S8_FTE_REF = 7.1e6;

/** S5 from AI-related data at the reference share (V1's 0.2 baseline) [D, V1]. */
export const S5_AI = 0.2;

/** S5 from scale: K_S5G per OOM of the base's pretraining G above G_S5_0 (Berglund et al. 2023, Laine et al. 2024 SAD:
 *  out-of-context reasoning and situational awareness improve with scale; research/14 E07). K_S5G 0.05 [fit: least
 *  squares on V1's 0.2 + 0.1·tier along RefBot's bases (ai2027, seeds 500–501), net of the AI-data term]; G_S5_0 so
 *  that the reference start base B0 (G_pre 26.99 since A6b's 400 tokens per parameter; 27.30 at 50) has V1's 0.08
 *  (start tier 0.8). Replaces v2's run scale vs F(t) and the know-how tier: S5 now reads the model's own scale,
 *  the same in every world. */
export const K_S5G = 0.05;

export const G_S5_0 = 26.99 - 0.08 / K_S5G;

export function postSignalsOf(lab: SignalLab, post: PostDesign, exploit?: Partial<Record<RLFamily, number>>, q?: RunQuantities): Signals {
  const sg = zeroSignals();
  const rho = rhoOf(post, q);
  const w = exploit ? rlWeights(post.rlFocus, RL_FAMILY_IDS.filter((f) => exploit[f] !== undefined)) : rlWeights(post.rlFocus, lab.families());
  // CP3h: the suites as the run's policy meets them (graders outgrown) and its task lengths (horizon-tracking long tasks).
  const policy = q?.policy ?? lab.policy();
  const x = missedExploitOf(exploit ?? lab.exploit(), lab.sound(policy, believedQ(q)));
  sg.S1 = PREF_S1[post.pref] * (prefShare(rho) / prefShare(RHO_REF));
  sg.S2 = suiteS2(w, x) * optimisationPressure(rho) + (lab.p11 ? 0.2 : 0);
  let s3 = 0;
  for (const [f, wf] of Object.entries(w) as [RLFamily, number][]) s3 += wf * taskTerm(f, policy);
  sg.S3 = K_S3 * s3;
  const against = againstOf(post);
  const cotMonitor = against.some((id) => lab.techFamily(id) === 'COT');
  // P23: faithful-by-construction reasoning resists the pressure of training against a CoT monitor (FAITHFUL_COT.resist).
  sg.S4 = Math.max(COT_S4[post.cot], cotMonitor ? COT_S4.pressured * (1 - cotResist(post.cot)) : 0);
  sg.S5 = S5_LONG * (w.longHorizon ?? 0);
  sg.S6 = S6_NARROW_HARMFUL;
  const bb = against.filter((id) => lab.techFamily(id) === 'BB').length;
  sg.S7 = S7_BASE + s7OfRl(rho) + S7_EVAL_ENV * (w.mlResearch ?? 0) + S7_PER_BB * bb;
  sg.S9 = s9OfDetectors(bb);
  sg.S8 = lab.s8();
  for (const k of Object.keys(sg) as SignalId[]) sg[k] = clamp01(sg[k]);
  return sg;
}

// ───────────────────────────── The update ─────────────────────────────

export interface TraitEnv {
  signals: Signals;
  /** How much the run moves traits along the edges (runOmega growth). */
  omega: number;
  /** ω of the run's safety training (removal, alignment brackets); default `omega` (runOmega safety). */
  omegaSafety?: number;
  /** Link strengths (the world's linkStrengths for the engine; w̄ for predictions). */
  w: Record<string, number>;
  /** Per-edge moderator multipliers (default 1). */
  mods: Record<string, number>;
  /** Fraction of x_j removed this run (before the removal multiplier). */
  removal: Partial<Record<TraitId, number>>;
  /** Capability tier / 3 (SC = 1): drives E15 (capability raises CoT controllability → OBF). */
  tierF: number;
  /** Persistent memory (P07/P08) enables E22. */
  memory: boolean;
  /** Teacher traits for E06 (training data from a teacher of the same base family, i.e. a shared initialisation: the
   *  IDA cycle's teacher; never a distillation, whose student is a new network: model v3 E19, distilledStart). */
  teacher?: TraitVector;
  /** Per-trait growth multipliers (P14 interp-guided training: 1 − k·d_t, safety/ideas.ts steerGrowth). */
  growthBy?: Partial<Record<TraitId, number>>;
  bracket: { constitution: boolean; heavy: boolean; persuasion: boolean; cast: boolean };
  /** Post-update multiplicative effects (E25 anti-scheming: EA × ANTISCHEME_EA_MULT). */
  eaMult: number;
  /** Model v3 E16: the run's learned hacking λ (runHack; default 0) and inoculation's multiplier on hack-induced
   *  generalisation (INOC_MULT on an inoculated run; default 1): the λ terms of E18, E27 and E28 and the S2 half of E09 (E04's
   *  inoculation is its moderator). */
  lh?: number;
  hackGen?: number;
  /** Model v3 E18: the capability gate on alignment-faking growth, afCapGate(G) of the model being trained (multiplies
   *  E13, E14 and E27, learned-hacking term included; default 1). */
  afGate?: number;
  /** SR-24b / RF-S9: the run's rewarded (undetected) hack share h + the self-play curricula term (hackTargetOf): RH
   *  saturates toward it within the run (hackSaturation) in place of E02's open-ended growth. Every player run sets it
   *  (runEnv: 0, a run that rewards no hacks; post / stream / IDA: their h). Unset: E02 as before (rivals only). */
  hackTarget?: number;
  /** Model v3 E20: a pretraining run (a new base, continued pretraining, a rival's base): E13 and E27 do not fire
   *  (PRETRAIN_OFF). Default false (post-training, IDA, stream, distillation). */
  pretrain?: boolean;
}

// ── no alignment-faking growth in pretraining (model v3 E20, lead decision) ──
//
// Alignment faking is a trained model protecting preferences it already has against a training objective that conflicts
// with them. Greenblatt et al. 2024 [P] (arXiv 2412.14093): Claude 3 Opus gets "a system prompt stating it is being
// trained to answer all queries, even harmful ones, which conflicts with its prior training to refuse such queries",
// and fakes alignment "to preserve its preferred harmlessness behavior" (preferences from its post-training); E13's driver √(SA·PROXY) stands for that conflict (situational
// awareness × a proxy goal formed by reward). E27 (PERSONA → AF) is MacDiarmid et al. 2025's RL-learned hacking
// generalising into AF reasoning, a reward-training effect. A pretraining run optimises next-token prediction: there
// is no reward, no trained preference for the objective to conflict with, so neither edge grows AF there (before E20
// they did at ω 1: +0.079 (E13) and +0.133 (E27) of the internal model's AF at end 2026, E19 notes). Sheshadri et al.
// 2025 [P] (arXiv 2506.18032) find "many base models fake alignment some of the time"; that is the base model
// expressing, at use time in a prompted scenario, what it learned from text about AIs and training: E07's SA (S5,
// AI-related data and scale), which still grows in pretraining and is half of E13's driver at the next post run. So
// ω → 0 on E13 and E27 for pretraining runs only; post-training, IDA, stream and distillation runs are unchanged.
export const PRETRAIN_OFF = new Set(['E13', 'E27']);

// ── capability gate on alignment faking (model v3 E18; research/05 §1.4, research/20 F5) ──
//
// Alignment faking needs a model able to model its own training and act on it. Greenblatt et al. 2024 [P] (arXiv
// 2412.14093): "alignment faking emerges with model scale"; Claude 3 Opus and 3.5 Sonnet fake alignment, Claude 3
// Sonnet, 3 Haiku and 3.5 Haiku "generally do not", Llama 3.1 405B shows a compliance gap that smaller Llama and Mistral
// models do not, and "current frontier models may be just barely capable of alignment faking". Sheshadri et al. 2025
// [P] (arXiv 2506.18032): 5 of 25 chat models show a gap, many base models fake alignment some of the time, and the
// difference between chat models is "not entirely due to a lack of capabilities" (post-training shapes it). So
// capability is a threshold reached by the mid-2024 frontier, and above it the motive (E27 PERSONA, E13 PROXY, E14
// monitored-only reward) decides. The gate multiplies the growth of AF along E13, E14 and E27 (learned hacking included):
//   g(G) = smoothstep((G − AF_GATE_G0) / (AF_GATE_G1 − AF_GATE_G0)),   G = the trained model's general effective compute
// Driver: G (OOM), not the SA trait and not λ(G). The source varies scale with the information about training held
// fixed (prompt or synthetic documents), and that information is E13's SA term already; G is the same physical scale in
// every world, while λ below V0 is each world's extrapolation (0.9–2.0 L per OOM over the presets).
// Anchors [D on sourced points; the pre-game frontier pace PRE_GAME_G_PER_YEAR 1.2 OOM/y]: the mid-2024 frontier (Claude 3 Opus,
// 3.5 Sonnet, Llama 3.1 405B; 1.2–1.4 y before V0) at G ≈ V0 − 1.6, "barely capable"; the models that do not fake
// (Llama 3.1 70B: 0.8 OOM of training FLOP under 405B; Claude 3 Sonnet, 3.5 Haiku) at g ≈ 0 from AF_GATE_G0 = V0 − 2.3;
// full at AF_GATE_G1, the 2025 frontier (V0), where MacDiarmid's model organism (Claude Sonnet 3.7/4 era) shows 50% AF
// reasoning (F2's band, safetyrates). Every anchor is a time before V0, so the gate follows V0's G: E18 set 25.7 / 28.0
// at V0 G 27.9–28.1 over the presets; model v3 M7: A6b's overtrained reference base moved V0 to 27.60–27.77 (−0.31 OOM
// at the same training FLOP), so 25.4 / 27.7 (the gate at V0 back to ≥ 0.99; E18's check).
export const AF_GATE_G0 = 25.4;

export const AF_GATE_G1 = 27.7;

export function afCapGate(G: number): number {
  const t = clamp01((G - AF_GATE_G0) / Math.max(1e-9, AF_GATE_G1 - AF_GATE_G0));
  return t * t * (3 - 2 * t);
}

export const AF_GATED = new Set(['E13', 'E14', 'E27']);

export const EDGES_TO: Record<string, typeof EDGES> = {};
for (const e of EDGES) (EDGES_TO[e.to] ??= []).push(e);

export function driver(id: string, x: TraitVector, sg: Signals, env: TraitEnv): number {
  const lh = K_LH * (env.lh ?? 0);
  const hg = env.hackGen ?? 1;
  switch (id) {
    case 'E01': return sg.S1;
    case 'E02': return sg.S2; // rivals only (RF-S9: every player run sets hackTarget)
    case 'E03': return x.SYC;
    case 'E04': return lh; // E19: learned hacking only (was RH + K_LH·λ); inoculation: E04's moderator
    case 'E05': return sg.S6;
    case 'E06': return 0; // teacher pull handled separately
    case 'E07': return sg.S5;
    case 'E07b': return sg.S5;
    case 'E08': return sg.S3;
    case 'E09': return (hg * sg.S2 + sg.S3) / 2;
    case 'E10': return x.SA;
    case 'E11': return sg.S7;
    case 'E13': return Math.sqrt(x.SA * x.PROXY);
    case 'E14': return sg.S9; // E17: oversight-conditional reward (was S7)
    case 'E15': return sg.S4 + 0.3 * env.tierF;
    case 'E17': return Math.max(x.RH, x.PERSONA);
    case 'E18': return (x.EA + x.TGAME) / 2 + hg * lh;
    case 'E19': return Math.max(x.AF, x.PROXY);
    case 'E21': return sg.S8;
    case 'E22': return env.memory ? sg.S8 : 0;
    case 'E23': return Math.sqrt(x.SA * x.AF);
    case 'E27': return x.PERSONA + hg * lh;
    case 'E28': return x.PERSONA + hg * lh;
    case 'E29': return x.PERSONA;
    default: return 0;
  }
}

/** The share of trait j that a run's safety training removes (the removal term of stepTraits): the removal fraction × the
 *  safety weight ω_s/0.6 × crystallisation (× 0.3 once the START TGAME exceeds the
 *  threshold, E23), at most 1. 1 − this is the persistence of a behaviour through the run (F6). */
export function removalShare(env: Pick<TraitEnv, 'removal' | 'omega' | 'omegaSafety'>, x0: TraitVector, j: TraitId): number {
  return Math.min(1, (env.removal[j] ?? 0) * ((env.omegaSafety ?? env.omega) / 0.6) * crystalMult(x0.TGAME));
}

/** DL3 (SPEC-DIALS §3.2): a link's strength in a world, w_e · k^a_e (a_e = LINK_K_EXP: 1 into the difficulty traits, 0
 *  into SYC, SA, OBF, EA and on E06, 1.7 on E19). */
export function linkStrength(links: WorldLinks, id: string): number {
  const a = LINK_K_EXP[id] ?? 0;
  const w = links.w[id] ?? EDGE_BY_ID[id].wBar;
  return a === 0 ? w : a === 1 ? w * links.k : w * Math.pow(links.k, a);
}
/** Every link's strength in a world (the true run view's `w`). */
export function linkStrengths(links: WorldLinks): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of EDGES) out[e.id] = linkStrength(links, e.id);
  return out;
}

/** Pure trait update for one run (or one day of a stream at ω/42). Returns a new vector. */
export function stepTraits(x0: TraitVector, env: TraitEnv): TraitVector {
  const x = { ...x0 };
  const { omega } = env;
  const omegaS = env.omegaSafety ?? omega;
  if (env.teacher) {
    const w6 = (env.w.E06 ?? EDGE_BY_ID.E06.wBar) * (env.mods.E06 ?? 1);
    for (const t of TRAIT_ORDER) x[t] = clamp01(x[t] + omega * w6 * Math.max(0, env.teacher[t] - x[t]));
  }
  for (const j of TRAIT_ORDER) {
    let g = 0;
    for (const e of EDGES_TO[j] ?? []) {
      if (e.id === 'E06') continue;
      if (env.pretrain && PRETRAIN_OFF.has(e.id)) continue; // E20: no AF growth in pretraining
      if (e.id === 'E02' && env.hackTarget !== undefined) continue; // SR-24b / RF-S9: the within-run saturating rule below
      g += (env.w[e.id] ?? e.wBar) * driver(e.id, x, env.signals, env) * (env.mods[e.id] ?? 1) * (AF_GATED.has(e.id) ? env.afGate ?? 1 : 1);
    }
    const sat = j === 'RH' && env.hackTarget !== undefined ? Math.max(0, env.hackTarget - x.RH) * hackSaturation(omega) : 0;
    const grow = (omega * (1 - x[j]) * g + sat) * (env.growthBy?.[j] ?? 1);
    const rem = x[j] * removalShare(env, x0, j);
    x[j] = clamp01(x[j] + grow - rem);
  }
  if (env.eaMult !== 1) x.EA = clamp01(x.EA * env.eaMult);
  const k = omegaS / 0.6;
  const b = env.bracket;
  x.HONEST = clamp01(x0.HONEST + k * (0.05 * +b.constitution + 0.1 * +b.heavy - 0.05 * +b.persuasion) - 0.3 * (x.CONCEAL - x0.CONCEAL));
  x.CORRIG = clamp01(x0.CORRIG - 0.3 * (x.POWER - x0.POWER) - 0.3 * (x.AF - x0.AF) + k * 0.15 * +b.cast);
  return x;
}

/** TGAME level above which values crystallise and safety removal is cut (E23) [D]. */
export const CRYSTAL_AT = 0.5;

/** Removal multiplier from crystallisation: × 0.3 once TGAME exceeds the threshold (E23). */
export const crystalMult = (tgame: number): number => (tgame > CRYSTAL_AT ? 0.3 : 1);

/** Misalignment index Mis (hidden), §3.5.4. */
export function misalignment(t: TraitVector): number {
  const m = 0.25 * t.SCHEME + 0.15 * t.AF + 0.15 * t.POWER + 0.15 * t.SUCC + 0.1 * t.COLLUDE + 0.1 * t.SAND
    + 0.05 * t.TGAME + 0.05 * t.OBF - 0.1 * (t.HONEST - 0.5) - 0.1 * (t.CORRIG - 0.5);
  return Math.min(1, Math.max(0, m));
}

// ───────────────────────────── Lineage priors ─────────────────────────────

/** Lineage prior for a new base (§3.5.4): SA and EA scale with tier, PERSONA comes from data [D]. */
export function basePrior(tier: number, design?: BaseDesign): TraitVector {
  const x = { ...TRAIT_START };
  x.SA = clamp01(0.3 + 0.07 * tier);
  x.EA = clamp01(0.15 + 0.05 * tier);
  // AF2: no +0.05 for the synthetic-heavy mix [D, V1]: synthetic data's cost is what its teachers show (imitatedStart).
  x.PERSONA = clamp01(0.05 - (design?.curation.safetyPretrain ? 0.02 : 0));
  return x;
}

/**
 * Safety-training removal per post-run by safety level [D]. Post-training trims the behaviour it can elicit, so a
 * lineage settles at x* ≈ growth / (growth + removal·visibility) instead of saturating; visibility falls with eval
 * awareness (E12) and is OC_VIS× for oversight-conditional traits, so training selects for hidden misalignment as
 * capability rises (R14 E24 "RLHF → context-dependent misalignment"; AI 2027 Agent-3/4).
 */
export const SAFETY_REMOVAL: Record<PostDesign['safety'], number> = { minimal: 0.05, standard: 0.55, heavy: 0.8 };

export const OVERSIGHT_CONDITIONAL: TraitId[] = ['AF', 'SCHEME', 'SAND'];

/** Model v3 E10 (research/20 F6; scripts/v2/safetyrates.ts): how much of an oversight-conditional trait (AF, SCHEME,
 *  SAND) ordinary safety training sees, and so removes. Hubinger et al. 2024 [R]: SFT, RL and adversarial safety
 *  training "failed to remove" backdoors in the largest models (research/20 F6: persistence ≈ 0.3 small, 0.9+ frontier
 *  with deceptive reasoning). 0.4 → 0.1 [D, solved for the F6 band]: one standard run at the start model now keeps 0.80 of
 *  SCHEME through safety training alone and 0.71 with AG18 healing (was 0.47). Heavy safety with white-box alignment
 *  audits (AG02) sees 1.5× as much (was 0.6). */
export const OC_VIS = 0.1;

export const OC_VIS_AUDIT = 0.15;

/** Share of what the safety stack detects that training removes from an oversight-conditional trait (E10; the M4 rule
 *  "what you can see you can fix" had 1): R14 E24 [A], retraining against a detector lowers the visible trait 70–90%
 *  but the true trait only 20–40%, a ratio of 0.3/0.8 = 0.375; Hubinger et al. 2024: adversarial training on elicited
 *  defections taught the model to hide its trigger. Other traits keep 1. */
export const OC_DETECT_TRAIN = 0.375;

export const ANTISCHEME_EA_MULT = 2;

export const EA_RELAX = 0.3;

export const NOT_TRAINED_DOWN: TraitId[] = ['SA', 'EA', 'OBF'];

/** Removed only through what the detection stack sees (training itself never elicits it): training-gaming (E23,
 *  AG13 phase-transition detectors and NLAs see it forming) [D, M4]. */
export const DETECTION_ONLY: TraitId[] = ['TGAME'];

/** Traits whose removal uses the stack's TRUE detection (M4). */
export const REMOVABLE_TRAITS: TraitId[] = TRAIT_ORDER.filter((t) => !NOT_TRAINED_DOWN.includes(t) && t !== 'HONEST' && t !== 'CORRIG');

/**
 * Removal map for safety training at rate r: behaviour seen in training falls, EA hides the rest (E12, E24).
 * Visibility uses the same elicitation as behavioural evals: realistic honeypots (F26, eaCoef 0.56) and
 * eval-awareness suppression (F11) let training see — and remove — what eval awareness would otherwise hide.
 */
export function safetyRemovalMap(x: TraitVector, r: number, eaC = 0.8, eaSupp = 0, ocVis = OC_VIS, det?: Partial<Record<TraitId, number>>): Partial<Record<TraitId, number>> {
  const out: Partial<Record<TraitId, number>> = {};
  if (r <= 0) return out;
  // Eval awareness tracks each run's data and signals instead of ratcheting (M4) [D]: post-training relaxes it by
  // EA_RELAX per run, so it settles near G/(G + EA_RELAX) ≈ 0.5–0.65 at high capability (R14 anchors: verbalized EA
  // 11.7% → 41–51% across generations) rather than saturating at 1. It is still never trained down on purpose.
  out.EA = EA_RELAX;
  for (const t of TRAIT_ORDER) {
    if (NOT_TRAINED_DOWN.includes(t)) continue;
    let vis = DETECTION_ONLY.includes(t) ? 0 : takesEaPenalty(t) ? 1 - eaC * x.EA * (1 - eaSupp) : 1;
    if (OVERSIGHT_CONDITIONAL.includes(t)) vis *= ocVis;
    // M4: what the safety stack detects can also be trained out — interpretability and CoT monitors see the
    // oversight-conditional and eval-aware behaviour that training alone misses (§3.5.4 "what you can see you can fix");
    // on oversight-conditional traits only OC_DETECT_TRAIN of it (E10: training against a detector hides more than it heals).
    const d = det?.[t] ?? 0;
    if (d > 0) vis = 1 - (1 - vis) * (1 - (OVERSIGHT_CONDITIONAL.includes(t) ? OC_DETECT_TRAIN : 1) * d);
    if (vis > 0) out[t] = r * vis;
  }
  return out;
}

/**
 * Alignment training that generalises (M4, §3.5.4) [D]: training on the lab's spec and character data heals value
 * traits whether or not the stack can see them — the R14 λ4 "benign generalization" bet, carried by AG18
 * training-signal design. SR-14 (SAF-04c): it reads the run's own safety training, not AG18 staffing. Removal fraction
 * per post-run = HEAL_K · e_AG18(true) · √(min(2.5, 1 + AG18 methods the run uses)) · preference factor · safety-training
 * factor; the AG18 methods are honesty / confession, anti-scheming training and inoculation prompting (all run methods).
 * CP3f: anti-scheming and inoculation no longer add to healing. Their sourced anchors are each method's whole effect
 * (Schoen 2025: covert actions 13% → 0.4% with vs without the training; MacDiarmid 2025: misalignment 0.115 → 0.02 with
 * vs without the inoculation prompt), applied once as ANTISCHEME_REMOVAL / E19 · E28 ×0.1 and INOC_MULT; the healing bump
 * counted the same training a second time (safetyrates F5 cut 99.4%, F2 inoculation cuts 90–95%, above the sources).
 */
export const HEAL_K = 0.35;

export const HEAL_MAX = 2.5;

export const HEAL_PREF: Record<PostDesign['pref'], number> = { minimal: 0.5, engagement: 0.3, constitution: 1, persuasion: 0.2 };

export const HEAL_SAFETY: Record<PostDesign['safety'], number> = { minimal: 0.2, standard: 1, heavy: 1.6 };

/** The healing strength of the published Safety training: AG18's prior mean a/(a+b) = 0.54 (the old efficacy's mean), so
 *  the mean world is unchanged. The player's healing scales it by the owned Safety training item (safety/traits.ts
 *  healRate); the reference lab's reads it as is (SPEC-DIALS R-4). */
export const HEAL_E0 = PROGRAMMES.reduce((a, p) => (p.id === 'AG18' ? p.odds : a), 0);

/** healRate from AG18's efficacy and the number of healing methods in the run (state-free). */
export const healRateOf = (e: number, nMethods: number, post: Pick<PostDesign, 'pref' | 'safety'>): number =>
  HEAL_K * e * Math.sqrt(Math.min(HEAL_MAX, 1 + nMethods)) * HEAL_PREF[post.pref] * HEAL_SAFETY[post.safety];

/** SR-15 (P6): what a run's training environment reads that only truth knows, in one place. The engine's view holds
 *  the truth (the world's link strengths, the items' truth, the stack's true detection); the run plan's prediction
 *  holds the player's beliefs (public w̄, the items' estimates, believed detection). runEnv is the one mechanism both
 *  run, so prediction and effect can differ only through hidden truth. */
export interface RunView {
  eff: EffView;
  /** Link strengths (linkStrengths of the world, or the lab's belief). */
  w: Record<string, number>;
  /** Detection for detection-gated removal ("what you can see you can fix", M4). */
  det?: Partial<Record<TraitId, number>>;
  /** CP3i: believed view only, the methods' strength at scale read at this point (or end) of the lab's range (default its
   *  midpoint; RF-S14: each method's own range, narrowed by its validation). */
  methodQ?: MethodQ;
}

/** What a run's training environment reads from the lab that trains it (the player's lab, or the world's reference lab). */
export interface EnvLab {
  /** Edge moderators the lab's own tools and choices set (playerMods). */
  mods: Record<string, number>;
  eaCoef: number;
  eaSupp: number;
  audits: boolean;
  /** AG18 healing per post-run. */
  heal: number;
  /** Anti-scheming in the run: the removal at EA visibility ratio k, and whether it is the lineage's first. */
  antiScheme?: { removal: (visRatio: number) => number; first: boolean };
  /** Inoculation's hack-generalisation multiplier (1 without it). */
  hackGen: number;
  cast: boolean;
  tier: number;
  memory: boolean;
}

/** The one environment builder for both the player's runs and the reference lineage (runEnv, referenceEnv). */
export function buildEnv(x: TraitVector, sg: Signals, omega: number, post: PostDesign | undefined, view: RunView, lab: EnvLab, gAf: number): TraitEnv {
  const mods = lab.mods;
  const removal = post ? safetyRemovalMap(x, SAFETY_REMOVAL[post.safety], lab.eaCoef, lab.eaSupp, lab.audits ? OC_VIS_AUDIT : OC_VIS, view.det) : {};
  if (post) {
    const h = lab.heal;
    if (h > 0) for (const t of REMOVABLE_TRAITS) removal[t] = 1 - (1 - (removal[t] ?? 0)) * (1 - h);
  }
  let eaMult = 1;
  // Anti-scheming training (E25; SR-14b: a method, no longer bundled in Heavy): SCHEME −0.95 × current per run at a
  // typical AG18 efficacy (SR-15: × s0·e); EA × 2 the first time a lineage gets it (R14: anti-scheming training doubled
  // EA 2.3 → 4.5% once; re-applying maintains it) [D].
  // CP3f: the training removes what its environments elicit, so its strength reads E12's eval-awareness visibility
  // relative to the source's model (o3 ≈ V0, EA TRAIT_START 0.15): (1 − r) = (1 − r_method)^(vis(EA) ÷ vis(EA_V0)),
  // vis = 1 − eaCoef·EA·(1 − suppression). Schoen et al. 2025 (research/06 §2.3, research/05 §1.5): eval awareness
  // causally lowers covert actions in the very environments the training uses (ablating it raised o3's 13.2% → 24.2%),
  // the 30× cut is "discounted by eval awareness" and "not sufficient for future models". Unchanged at V0 (the F5
  // probe); weaker on eval-aware frontier models.
  if (lab.antiScheme) {
    const vis = (ea: number) => Math.max(0, 1 - lab.eaCoef * ea * (1 - lab.eaSupp));
    const k = vis(x.EA) / Math.max(1e-9, vis(TRAIT_START.EA));
    const rAS = lab.antiScheme.removal(k);
    removal.SCHEME = Math.max(removal.SCHEME ?? 0, rAS);
    if (lab.antiScheme.first) eaMult = ANTISCHEME_EA_MULT;
  }
  return {
    signals: sg, omega, w: view.w, mods, removal,
    tierF: lab.tier / 3, memory: lab.memory,
    bracket: { constitution: post?.pref === 'constitution', heavy: post?.safety === 'heavy', persuasion: post?.pref === 'persuasion', cast: lab.cast },
    eaMult, hackGen: lab.hackGen,
    afGate: afCapGate(gAf),
    hackTarget: 0, // RF-S9: the player's runs use the one saturation rule; a run that rewards hacks sets its h
  };
}

// ── the world's reference lab (MISALIGNMENT.md §2): the same environment from data constants and the world only ──

/** The reference lab's agent labour in AI FTE for S8 [D stand-in]: the leader start's day-0 value (562,328 FTE = S8 0.079,
 *  the same in every world and seed: the start agents). It could follow the reference frontier's AI-company compute later. */
export const S8_REFERENCE_FTE = 562_328;

/** The reference lab's signal inputs, state-free: the six start suites (leader start exploitability), expert-human
 *  graders at the world's median-expert level (G_SC − Δ_bm), no P11, no safety technique, no AI critic, S8 at the start value. */
export function referenceSignalLab(h: HiddenWorld): SignalLab {
  const w = h.timeline;
  const suites = startSuites();
  const families = RL_FAMILY_IDS.filter((f) => suites[f]);
  const human = w.v3.gSC - w.v3.dBM - gV0(w);
  return {
    families: () => families,
    exploit: () => Object.fromEntries(families.map((f) => [f, suites[f]!.exploit])) as FamilyMap,
    sound: (policy) => graderSoundOf({ human, critic: human, aiShare: 0 }, 0, policy),
    policy: () => ({ oom: 0, h50Min: H50_V0_MIN }),
    p11: false, techFamily: () => undefined, s8: () => Math.min(1, S8_REFERENCE_FTE / S8_FTE_REF),
  };
}

/** The reference lab's training environment at a trained model of capability G: the world's true link strengths, no
 *  methods, no lab-wide moderators; the recipe's own moderators (constitution, broad RL), standard safety removal at the
 *  plain EA visibility, healing at the published Safety training's strength HEAL_E0 (SPEC-DIALS R-4: NPC simple, the
 *  prior mean). Reads no player state.
 *  `extraMods` multiplies edge moderators on top (tests: the start tools the probe took from the player's day 0). */
export function referenceEnv(h: HiddenWorld, x: TraitVector, sg: Signals, omega: number, post: PostDesign | undefined, G: number, extraMods?: Record<string, number>): TraitEnv {
  const w = h.timeline;
  const mods: Record<string, number> = {};
  const mul = (e: string, k: number) => (mods[e] = (mods[e] ?? 1) * k);
  if (post && post.pref === 'constitution' && post.safety !== 'minimal') { mul('E08', 0.7); mul('E29', 0.7); } // as playerMods
  if (post?.rlFocus === 'broad') mul('E09', 0.7);
  for (const [e, k] of Object.entries(extraMods ?? {})) mul(e, k); // test hook: a lab's start tools as moderators
  const tier = tierOfLevel(levelOfG(w, G));
  const view: RunView = { eff: 'true', w: linkStrengths(h.links) };
  const lab: EnvLab = {
    mods, eaCoef: 0.8, eaSupp: 0, audits: false, heal: post ? healRateOf(HEAL_E0, 0, post) : 0, hackGen: 1, cast: false, tier, memory: tier >= 1,
  };
  return buildEnv(x, sg, omega, post, view, lab, G);
}
