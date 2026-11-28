# SOFTWARE-SHARES: what part of software progress is pretraining, post-training/RL, architecture (2026-11-28)

Research note, docs only. Question: how is AI software (algorithmic) progress split between pretraining, post-training
(RL, reasoning, instruction tuning) and architecture/other, and how did the split change (pre-2023, 2023–24, 2024–26)?
What do forecasts assume? What split should the game use if its total software rate matches the AIFM's?

Tags: [P] primary paper, official report or lab post with numbers. [A] analysis of primary data with a stated method
(Epoch, Ord). [AIFM] the AI Futures Model's own code, docs or authors' posts. [D] my arithmetic on [P]/[A] numbers.
[G] game proposal. Units: OOM/yr = log10 of the yearly multiplier on compute-equivalent efficiency (3×/yr = 0.48 OOM/yr).
"Share" = share of log-progress (OOM), the only way shares add.

## 0. Bottom line

| Finding | Confidence |
|---|---|
| **No primary source splits 2024–26 software progress into pretraining vs post-training vs architecture.** Every split below is either pre-2024, or two separate measurements put side by side by me [D] | high |
| The only official split is Anthropic's (RSP v2.1, fn 22): 2018–May 2024, pretraining algorithms **2.8×/yr**, post-training enhancements **3×/yr** ("informal estimate"). That is **48 : 52** of software OOM | medium (lab estimate, no method given) |
| Pretraining-only rate is the best measured: **≈ 3×/yr ≈ 0.45 OOM/yr** (Ho et al. 2024, 2012–2023). All-in (capability-based) rates are higher: **6×/yr** (Rosetta Stone, ≈ 0.78 OOM/yr), **10×/yr** (Ho, Feb 2026, best guess, ≈ 1.0 OOM/yr). Pretraining is ≈ **45–60 %** of the all-in number [D] | medium |
| 2024–25 had a one-off reasoning jump: early reasoning models ≈ **10× CEG** (≈ 1 OOM), about half from RL training, half from test-time thinking (Epoch, Ho & Berg 2025). RL compute then grew ≈ 2 OOM in ≈ 1.5 years to ≈ pretraining scale (research/RD-RL-scaling.md §4) | medium |
| Architecture is not separate from pretraining in any source: it sits inside the pretraining-efficiency number. The Transformer was ≈ **20 %** of 2014–23 pretraining algorithmic gains (Ho §3.3); two scale-dependent changes (Transformer, Chinchilla) ≈ **88 %** at 2023 compute (Gundlach) | medium |
| **The AIFM treats software as one number**: one research stock, one 2024 rate (1.0 OOM/yr default, 80 % CI 0.4–2.5), fitted to Epoch's ECI (capability-based, so it implicitly includes post-training). No component split, no projected shift. AI 2027 is the same (one progress multiplier) | high |
| **The game today is ≈ 85–90 % pretraining-side, ≈ 10 % RL** in year 1 (SHAPE-DIAG.md §1). The sources say post-training/RL is ≈ 40–55 % | medium (game numbers from 2 seeds) |

## 1. Components × periods

### 1.1 Pre-2023 (2012/2014 – 2023)

| Component | Value | Unit | Source (title, section, year, URL) | Confidence |
|---|---|---|---|---|
| Pretraining algorithmic efficiency | compute to reach a fixed perplexity halves every **≈ 8 months**, 95 % CI **5–14 months** → ≈ 3×/yr (1.8–5.3×), ≈ **0.45 OOM/yr** (0.25–0.72) [D conversion] | halving time; OOM/yr | Ho et al., *Algorithmic progress in language models*, abstract, 2024, https://arxiv.org/abs/2403.05812 | high for the measurement; covers pretraining perplexity only ("not considering 'post-training enhancements'", §1) |
| Compute vs algorithms | "60–95 % of the performance gains stem from compute scaling, while algorithms contribute only 5–40 %" (Shapley) | share of performance gain | Ho et al. 2024, §4.1 (and §3.2: "weakly supports"), same URL | medium; the authors call it weak |
| Architecture: Transformer | CEG **7.2× [95 % CI 3.3×, 45.7×]** at ≈ 1e25 FLOP; 6.6× [3.2×, 28.2×] at 1e22; ≈ **20 %** of the nine-year algorithmic gain (§3.3; §4.1 says "more than 10 %") | compute-equivalent multiplier; share of algorithmic OOM | Ho et al. 2024, §3.3, §4.1, https://arxiv.org/html/2403.05812 | medium; §3.3 and §4.1 disagree (20 % vs > 10 %) |
| Scaling-law rebalancing (Chinchilla vs Kaplan) | **1.75×** (GPT-2 scale) to **4×** (PaLM scale) | compute-equivalent multiplier | Ho et al. 2024, App. B / §1.1.2, same URL | medium |
| Scale-dependent vs scale-invariant | LSTM → Transformer **352×** at 2023 compute; Kaplan → Chinchilla **3.7×**; these two = **88 %** of log-gains at 2023 compute; all measured scale-invariant changes together **7.9×**; MoE ≈ 2× vs dense (literature) | multiplier; share of log-gain | Gundlach et al., *On the origin of algorithmic progress in AI*, arXiv 2511.21622 (v1 Nov 2025, v2 Nov 2026), https://arxiv.org/abs/2511.21622 — numbers as recorded in research/20-model-v3-calibration.md:226-249 (B2) | medium; ablations at ≤ 1e19 FLOP, extrapolated |
| Same, Epoch | compute-independent (LayerNorm + RoPE + FlashAttention) ≈ **3.5×** at 165M params; compute-dependent advances "perhaps ~99 % of the cumulative CEG impact historically" | multiplier; share | Josephson, *How fast can algorithms advance capabilities?*, Epoch Gradient Updates, 16 May 2025, https://epoch.ai/gradient-updates/how-fast-can-algorithms-advance-capabilities | low–medium (small-scale, pretraining only) |
| Post-training enhancements (pre-RL era: tools, prompting, scaffolds, selection, data) | "most surveyed enhancements improve benchmark performance by more than a 5x increase in training compute, some by more than 20x"; fine-tuning "<1 % of the original training cost" | CEG per enhancement; cost share | Davidson, Denain, Villalobos, Bas, *AI capabilities can be significantly improved without expensive retraining*, abstract, 2023, https://arxiv.org/abs/2312.07413 | medium; per-enhancement levels, not a yearly rate, and partly inference-side |
| **Official split, 2018 – May 2024** | training compute **4.2×/yr**, LLM algorithmic efficiency **2.8×/yr** ("reference"), post-training enhancements **3×/yr** ("informal estimate"), combined **35×/yr**. In OOM [D]: 0.62 / 0.45 / 0.48 of 1.54. Software = 60 % of progress; **within software 48 % pretraining : 52 % post-training** | ×/yr | Anthropic, *Responsible Scaling Policy* v2.1, footnote 22 (AI R&D-5 threshold), https://www-cdn.anthropic.com/17310f6d70ae5627f55313ed067afc1a762a4068.pdf (redirects to assets.claude.com/…) | medium; a lab's own number but labelled informal, no method. Relayed by MacAskill & Moorhouse, *Preparing for the Intelligence Explosion* (Forethought, Mar 2025, arXiv 2506.14863, §2 and fn 20, 30), which adds that most post-training gains "were made between GPT-3 and GPT-4" |
| Lab CEO estimate | algorithmic curve shift "~1.68x/year" (2020 paper) → "maybe ~4x/year" now; multipliers come as ~1.2×, ~2×, ~10× | ×/yr | Amodei, *On DeepSeek and Export Controls*, Jan 2025, https://www.darioamodei.com/post/on-deepseek-and-export-controls | low (no method); no component split |

### 1.2 2023–24

| Component | Value | Unit | Source | Confidence |
|---|---|---|---|---|
| All-in algorithmic progress (capability-based) | compute for a fixed capability falls **≈ 6×/yr (1×–50×)**; "frontier of algorithmic quality" **≈ 9×/yr (3×–40×)**; ≈ 5×/yr with distilled models (App. C.1.1) | ×/yr | Ho, Denain, Atanasov, Albanie, Shah, *A Rosetta Stone for AI Benchmarks*, §3.2.2, App. C, Nov 2025, https://arxiv.org/abs/2512.00193 | medium. Whether post-training is inside is not stated; it uses final-run training FLOP and benchmark scores of post-trained models, so it is probably all-in (my inference, low confidence) |
| AIFM's 2024 software rate | **1.0 OOM/yr** default; sampled lognormal, 80 % CI **[0.4, 2.5]**; source text: "Analysis of data from the Epoch Capabilities Index" | OOM/yr | aifm-runs/repo `progress_model/config.py:248`, `config/sampling_config.yaml:204-208`, `components/ParameterHoverContext.tsx:130`; research/13-production-function.md:353 records the ECI regression "20x per year with a 95% CI of [7, 40]" | high (that this is the AIFM's value); it is capability-based, so all-in |
| AIFM author's working (feeds the AIFM) | Ho et al. pretraining ≈ 2.5–2.8×/yr; within-Qwen CEG ≈ 4×/yr; post-training enhancements ≈ **10×/yr** ("taken very lightly", "very serious limitations"); overall **≈ 6.3×/yr**, "55 % progress share" vs 4.5×/yr compute. Anson Ho's informal ≈ 50 % share is "higher due to post-training enhancements" | ×/yr; share | Lifland, *Recent and forecasted rates of software and hardware progress*, LessWrong/AF, 26 Jun 2025, https://www.lesswrong.com/posts/ATSyAdBnxxDDAwhgu | low–medium; author's own aggregation; no explicit split. [D] 0.43 / 0.80 OOM → pretraining ≈ 54 % of his total |
| Reasoning models (2024–25 one-off) | o1 vs GPT-4o on GPQA ≈ **9×**; Claude 3.5 → 3.7 Sonnet **1×–100×, central ≈ 10×**; "roughly even contribution to the CEG from reasoning training and test-time scaling"; reasoning training "<20 % more compute" than the base (fn 3) | CEG (pretraining-compute equivalent) | Ho & Berg, *Quantifying the algorithmic improvement from reasoning models*, Epoch Gradient Updates, 2 Aug 2025, https://epoch.ai/gradient-updates/quantifying-the-algorithmic-improvement-from-reasoning-models | medium on benchmarks "amenable to reasoning"; ≈ 10 % of benchmarks showed ≈ 0 |
| RL share of training compute | ≲ 1 % (2024) → DeepSeek-R1: 147K H800-h (Table 7: R1-Zero 101K, SFT data 5K, R1 41K) vs V3's 2.788M H800-h ≈ **5 %** in GPU-hours; Erdil/Epoch ≈ 6e23 FLOP ≈ **20 %** of V3 | share of training compute | DeepSeek-AI, *DeepSeek-R1*, arXiv 2501.12948v2, App. B.4.4, Table 7 (checked this session); research/RD-RL-scaling.md:86-103 (§4) for the series | high for R1's GPU-hours; the two estimates differ ×4 |
| Instruction tuning / RLHF alone | no compute-equivalent number found | — | — | UNSOURCED |

### 1.3 2025–26

| Component | Value | Unit | Source | Confidence |
|---|---|---|---|---|
| RL compute growth | o3 = o1 + "an additional order of magnitude" of training compute (OpenAI, Apr 2025) [P]; "10× every few months"; RL compute reaches the total-training frontier "perhaps within a year", by 2026 (fn) | OOM of RL FLOP | You, *How far can reasoning models scale?*, Epoch, 9 May 2025, https://epoch.ai/gradient-updates/how-far-can-reasoning-models-scale; OpenAI via research/RD-RL-scaling.md §1 row 4 | medium |
| RL share of training compute | Grok 4 (Jul 2025) RL "at pretraining scale" (≈ 1) [P]; DeepSeek-V3.2 (Dec 2025) post-training "exceeding 10 % of the pre-training cost" [P]; GPT-5: Epoch assumes RL 10–200 % of pretraining [A] | ratio RL / pretrain FLOP | research/RD-RL-scaling.md:96-98 (xAI, arXiv 2512.02556); Epoch, *Why GPT-5 used less training compute than GPT-4.5*, https://epoch.ai/gradient-updates/why-gpt5-used-less-training-compute-than-gpt45-but-gpt6-probably-wont (search snippet only, not opened) | medium (xAI, DeepSeek); low (GPT-5) |
| RL gain per RL FLOP | ≈ **0.25–0.5 OOM of pretraining-equivalent per OOM of RL FLOP**, central 0.33 | OOM / OOM | research/RD-RL-scaling.md:14 and §1 (OpenAI o1 chart, Ord *How well does RL scale?* Oct 2025, Epoch CEG) | medium (one chain of conversions) |
| [D] RL's contribution while its share rose | RL FLOP ≈ +2 OOM over 2024–25 (o1 → o3 → GPT-5: +1, ≈ +1) × 0.33 ≈ **+0.7 OOM in ≈ 1–1.5 yr**, i.e. ≈ 0.5–0.7 OOM/yr, plus the ≈ 0.5 OOM one-off of the first reasoning models | OOM/yr | [D] from the two rows above | low; o3 → GPT-5 is Ord's inference, not disclosed |
| Ceiling / end of cheap RL | past RL ≈ pretraining, each 10× of RL costs ≈ ×5.5 total training; one more 10× past GPT-5 is "the end of the line for cheap RL-scaling" | cost | Ord (Oct 2025) via research/RD-RL-scaling.md §3 | medium on the cost arithmetic |
| All-in rate, latest | Ho (Feb 2026): overall incl. post-training "around 10× per year" (80 % CI 2×–50×); pretraining estimates listed 3× to 20×/yr; post-training: Davidson "5× to 30×" per innovation, Anthropic "3× per year" | ×/yr | Ho, *The least understood driver of AI progress*, Epoch Gradient Updates, 25 Feb 2026, https://epoch.ai/gradient-updates/the-least-understood-driver-of-ai-progress | low–medium (best guess); no shares given; says data quality may drive much of it |
| Component split 2025–26 | **none found** | — | searched: arXiv, Epoch, Anthropic RSP v3 page (24 Feb 2026, no numbers), OpenAI/DeepSeek reports | UNSOURCED |
| Architecture 2023–26 (MoE, long context, attention variants) | no compute-equivalent gain measured at frontier scale since 2023; MoE ≈ 2× constant vs dense (Gundlach, literature), Switch Transformer "up to 7×" speed-up (research/20:246); fine-grained MoE gains grow (Krajewski 2024) vs shrink (Clark 2022), unresolved | multiplier | research/20-model-v3-calibration.md:226-249 | low; long context: UNSOURCED |

## 2. Forecasts going forward

| Forecast | What it assumes about the split | Source |
|---|---|---|
| **AIFM** | One stock: `SE = r_software · log10(RS/RS_0)`, `EC = TC(t) + SE` (progress_model/README.md:51-58). One 2024 rate (above). "Our model implicitly assumes now that any data progress is proportional to algorithmic progress." Future software comes from research effort (labour, experiment compute, taste); an SIE is "primarily driven by improvements in research taste". No component split, no shift. Software is 63 % of progress (Dec 2025 model, research/13:358) | aifm-runs/repo; AIFM *Dec 2025 update*, https://blog.aifutures.org/p/ai-futures-model-dec-2025-update |
| **AI 2027 takeoff** | One "AI R&D progress multiplier"; "about half of current progress is from training compute". No pretraining / post-training split; RL only in passing | https://ai-2027.com/research/takeoff-forecast |
| Lifland (Jun 2025) | Human-driven algorithmic progress slows from 2028 as labour growth falls 50 %/yr → 10 %/yr; no component split | LessWrong post above |
| MacAskill & Moorhouse (Mar 2025) | Next decade: a further ≈ 1,000× pretraining algorithmic efficiency (≈ 2×/yr), plus "the purported 3x per year" from post-training enhancements on top | arXiv 2506.14863, "How far could AI keep improving?" |
| RL scaling (Epoch, Ord) | RL FLOP share saturates around 2026; after that RL FLOP grows only with total training compute, and further RL gain must come from better RL *methods* (environments, algorithms), not share growth | You (May 2025); Ord via RD-RL-scaling §3 |

## 3. What the repo already records (not repeated above)

- Ho et al. 0.48 OOM/yr as the pretraining target: research/12-model-pipeline.md:68; research/20-model-v3-calibration.md:215, 728; `LINE_FIT.mu` fitted to it (design/archive/PROGRESS.md:222, 334; design/archive/RD-AUDIT/RDB08-CAL.md:60; design/bal/SHAPE-DIAG.md:47). RECIPE_RATE0 = 0.48/0.8 "at the pretraining share" (design/archive/notes/F1.md:20) — the 0.8 pretraining share there has no source in this note's sources; Anthropic's split implies ≈ 0.5.
- Davidson 2023 as the elicitation gap 0.7–1.5 OOM: research/12-model-pipeline.md:236, 464; research/20-model-v3-calibration.md:36, 261.
- Reasoning jump ≈ 1 OOM (2024–25): research/12-model-pipeline.md:69; research/20-model-v3-calibration.md:262 (marked UNVERIFIED there; now checked against the Epoch post, which is [A]).
- RL_CURVE (A0 2.0, B 0.33, kMid 0.5; src/data/v2/runDesign.ts:88) and RL share series: research/RD-RL-scaling.md:3-16, §4 (lines 86-103). Consistent with this note.
- Game decomposition: design/bal/SHAPE-DIAG.md:6-17 (§1). Year 1, `pm` central: lines 0.58 + scale lever 0.26 (pretraining) = 0.84 of 0.99; RL+train 0.09; inflow 0.05. Lines-only `pml`: pretraining 1.01 of 1.13, RL 0.11. So RL/post-training ≈ **9–10 %** of the game's own software, against ≈ 40–55 % in §4. Caveat: the first release's "RL catch-up of +0.6" is not counted as recipe progress there (SHAPE-DIAG.md:64).

## 4. Translation for the game [G]

The target is the AIFM total (per timeline 1.12 / 0.93 / 0.89 OOM/yr at 2025.5, SHAPE-DIAG.md:75). The AIFM gives no split,
so any split that sums to it is "AIFM-consistent"; the sources only constrain the shares.

**2025–26 (game start to late 2026), share of software OOM:**

| Component | Range | Basis |
|---|---|---|
| Pretraining recipe (data, optimisation, scaling-law, incl. architecture) | **40–60 %** (≈ 0.40–0.60 OOM/yr of a 1.0 total) | Ho 0.45 OOM/yr against all-in 0.78 (Rosetta) – 1.0 (AIFM, Ho 2026) → 45–58 %; Anthropic 48 %; Lifland ≈ 54 % [D] |
| Post-training / RL (RL recipe, RL scale-up share, environments, reasoning) | **40–60 %** | Anthropic 52 % (pre-reasoning era); RL share-growth phase gives ≈ 0.5–0.7 OOM/yr on its own [D], which would put 2025 at the top of the range |
| Architecture as its own item | **0–15 %, carved out of the pretraining share, not added** | Transformer ≈ 20 % of 2014–23 pretraining gains (Ho §3.3); nothing measured since 2023; best as rare one-off ideas (≈ 2× MoE-like) |

**Toward SC:** no source specifies a shift; the AIFM and AI 2027 are component-agnostic, so any shift is the game's choice.
The one directional fact: the RL FLOP share saturated around 2025–26 (Grok 4 ≈ 1, Epoch forecast), so the part of RL
progress that came from *raising the share* ends, and RL progress must then come from methods. A defensible path
[D/G]: post-training/RL near the top of its range in 2025 (≈ 50–60 %), easing to ≈ 35–50 % by 2027 as the share
saturates, with pretraining taking the rest. Keep the total on the AIFM; let AI research automation speed every
component equally (the AIFM's single stock), since no source says automation favours one component.

**Implication for the current game:** its RL/post-training side (≈ 10 %, §3) is about 4–5× below the sourced share;
pretraining lines plus scale lever (≈ 85–90 %) are high. Matching the AIFM total with the sourced split means
moving ≈ 0.3–0.5 OOM/yr of the year-1 software rate from the pretraining lines to the RL side, not adding it.

## 5. UNSOURCED (searched, not found)

- Any measured split of 2024–26 software progress into pretraining / post-training / architecture (in any unit).
- A post-training rate with a method: Anthropic's 3×/yr is "informal"; Lifland's 10×/yr is from an unpublished doc he
  says to take "very lightly".
- Instruction tuning / RLHF alone as a compute-equivalent gain (only bundled in Davidson 2023 and Anthropic).
- Compute-equivalent gains of architecture changes since 2023 at frontier scale (MoE variants, long context, attention
  changes); long context has no CEG at all.
- Whether the RL share of software progress falls or holds after the RL FLOP share saturates; how AI automation
  shifts the split toward SC.
- Whether the Rosetta Stone / ECI rates include post-training gains (not stated; I infer yes, low confidence).
- GPT-5 and later RL compute (not disclosed; Epoch assumes 10–200 % of pretraining).
- The 0.8 "pretraining share" in RECIPE_RATE0 (design/archive/notes/F1.md:20).

Not opened this session (cited via the repo or a search snippet): OpenAI o3 post, xAI Grok 4 post, DeepSeek-V3.2 and
V3 reports, Ord (Oct 2025), Gundlach full text, Epoch GPT-5 post. (Ord and the Epoch GPT-5 post were opened for §6.)

## 6. Forecasts (2027–2035), added 2026-11-28

Question: what do researchers forecast for how software progress splits by component, and how each component's rate
evolves, through ≈ 2035? Same tags and units as above. Sources opened this session unless marked "via".

### 6.0 Bottom line

| Finding | Confidence |
|---|---|
| **No forecast splits future software progress by component.** AIFM, AI 2027, GATE, Davidson & Houlden all use one software stock; Davidson & Houlden say so outright: they "don't even separate out post-training from pre-training improvements". Every per-component number below is a forecast of an *input* (RL FLOP, data stock, compute mix) or my arithmetic [D] | high |
| **RL scale-up as a progress source mostly ends around 2026.** RL FLOP grew ≈ 10× per 3–5 months and was forecast to reach total training compute "by 2026" (You, Epoch); after that it grows with training compute, ≈ 4–5×/yr to 2030 (Epoch *AI in 2030*). Once RL ≈ pretraining, each further 10× of RL costs ≈ ×5.5 total training (Ord). Kokotajlo (AIFM Dec 2025 update) expects RL gains to "run into headwinds as RL becomes the majority of training compute" | medium |
| **Pretraining hits the human-text limit around 2028 (2026–2032)** (Villalobos et al.), but multimodal + synthetic data mean "data won't run out by 2030" (Epoch *AI in 2030*). Forecasters expect pretraining *algorithms* to keep going: ≈ 0.4 OOM/yr "for another 4 OOM with greater than 50% probability" (GATE), ≈ 1,000× over the next decade (MacAskill & Moorhouse) | medium |
| **The compute mix shifts hard toward post-training and experiments.** AI 2027's compute supplement (labelled "best guess not an informed forecast"): post-training **40 % → 95 %** of training compute, research experiments **4 % → 35 %** of all compute, 2024 → Q4 2027 | low–medium |
| **The total slows without automation, speeds up with it.** Without SC by ≈ 2028: human-driven rate falls ≈ 2× and compute growth slows 2× from 2029 (AI 2027 timelines); compute 4.5×/yr → 1.55×/yr over 2028–31 (Lifland). With automation: software multiplier SC 5×, SAR 25×, SIAR 250×, ASI 2,000× (AI 2027 takeoff); 6–16 OOM of software left to effective limits (Davidson & Houlden) | medium for the inputs; the split under automation is UNSOURCED |

### 6.1 Components × horizon

Rates in OOM/yr of compute-equivalent unless stated. Conversions [D]: 4.5×/yr = 0.65, 1.55×/yr = 0.19 OOM/yr.

| Component | 2027 | 2030 | 2035 | Sources | Confidence |
|---|---|---|---|---|---|
| **Total software rate (human-only, no SC)** | ≈ AIFM 2024 value, 1.0 OOM/yr (0.4–2.5); trends "look relatively straight" while researcher labour grows ≈ 50 %/yr (Lifland) | human-driven rate ≈ **halved**: AI 2027 models "a 2x decrease in the human-driven rate of progress" if no SC by ≈ 2028; labour growth 50 %/yr → 10 %/yr from 2028 (Lifland) → ≈ 0.4–0.6 [D] | no source; [D] the same slowdown continuing → ≈ 0.3–0.5 | AI 2027 *Timelines forecast*, "Compute scaling and algorithmic progress slowdown", 2025, https://ai-2027.com/research/timelines-forecast; Lifland, *Recent and forecasted rates of software and hardware progress*, 26 Jun 2025, https://www.lesswrong.com/posts/ATSyAdBnxxDDAwhgu; aifm-runs/repo `progress_model/config.py:247-248` | medium (2027), low (2030), none (2035) |
| **Total software rate (with automation)** | software-progress multiplier at SC **5×** (speed-up model 5.8×, 90 % CI 3.4–10×); AIFM SC uplift 13.4 (research/03-timelines-takeoff.md:390) | SAR **25×** (survey CI 5–112), SIAR **250×**, ASI **2,000×** (no ranges); initial speed-up at ASARA **2–32×, median 8** (Davidson & Houlden) | limits: **6–16 OOM, central 11** of software left from today's frontier (Davidson & Houlden); GATE ceiling **1e4 eFLOP/FLOP (table) or 1e5 (text)**, range 50–1e8; AI 2027 calls 1e4 "far too low" and notes Davidson's model uses **1e12** (via AI 2027) | AI 2027 *Takeoff forecast*, sections "SC would ~5X AI R&D" to "ASI would ~2,000x AI R&D", 2025, https://ai-2027.com/research/takeoff-forecast; Davidson & Houlden, *How quick and big would a software intelligence explosion be?*, Forethought, 4 Aug 2025, "Distance to the effective limits to software", https://www.forethought.org/research/how-quick-and-big-would-a-software-intelligence-explosion-be; Erdil et al., *GATE*, App. D.2.2, arXiv 2503.04941v2, Mar 2025, https://arxiv.org/abs/2503.04941 | medium for each number as stated; the multipliers are judgement-based |
| **Returns to software R&D (how fast ideas get harder)** | r_cog **1.2 (0.4–3.6)**, "~60 %" chance progress accelerates after ASARA (Davidson & Houlden); Epoch: Stockfish **r ≈ 0.83 (SE 0.15)**, other software domains median > 1, not significant; GATE ϕ_S **0.32**, λ_S 0.14 (table says 0.0625), R&D returns ≈ 1.25; AIFM taste: each AI R&D uplift doubling ≈ **20 % slower** than the last (b ≈ 1.2) in the median, 38 % of runs faster | same parameters (constant in all models) | GATE and Davidson & Houlden: returns fall as software nears its ceiling | Besiroglu, Erdil, Ho, *Do the returns to software R&D point towards a singularity?*, Epoch, May 2024, https://epoch.ai/publications/do-the-returns-to-software-rnd-point-towards-a-singularity; AIFM *Dec 2025 update*, https://blog.aifutures.org/p/ai-futures-model-dec-2025-update; GATE App. D.2.2 | medium (r straddles 1 in every source) |
| **Pretraining algorithms (incl. architecture)** | ≈ 0.4–0.45 OOM/yr continues (GATE: "seems broadly reasonable to expect this to persist for another 4 OOM with greater than 50% probability"; Ho 2024 rate) | MacAskill & Moorhouse: ≈ 1,000× over the next decade ≈ **0.3 OOM/yr** [D]; Whitfill et al.: algorithmic growth ∝ experiment-compute growth (λ/β ≈ **0.95**, App. C), so it slows when compute slows | GATE's 4 OOM at 0.4 OOM/yr run out ≈ 2035 [D]; no explicit 2035 rate | GATE App. D.2.2; MacAskill & Moorhouse, arXiv 2506.14863, Mar 2025 (via §2 above); Whitfill, Snodin, Becker, *Forecasting AI Time Horizon Under Compute Slowdowns*, §2.1, App. C, arXiv 2511.19492, Nov 2025, https://arxiv.org/abs/2511.19492 | low–medium |
| **Pretraining data (human text)** | public text "plausibly could be exhausted before 2027" (Epoch *AI in 2030*) | full use of ≈ 4e14 effective tokens at median **2028**, very likely by **2032**, at ≈ **5e28 FLOP** (≈ 1 yr earlier, 6e27, if 5× overtrained) (Villalobos et al. §2.5); with multimodal + quality/epoch adjustments **6e28–2e32 FLOP** feasible by 2030 (Sevilla et al.); synthetic data adds "tens of trillions of tokens per year" (Epoch *AI in 2030*) | no source | Villalobos et al., *Will we run out of data?*, v2 Jun 2024, §2.5, https://arxiv.org/abs/2211.04325; Sevilla et al., *Can AI scaling continue through 2030?*, Epoch, 20 Aug 2024, "Data scarcity", https://epoch.ai/blog/can-ai-scaling-continue-through-2030; Epoch, *AI in 2030* (commissioned by Google DeepMind), Sep 2025, pp. 24, 39–41, https://epoch.ai/files/AI_2030.pdf | medium on the dates; no source converts the data wall into a lower algorithmic rate |
| **RL compute (FLOP)** | share saturates: RL "will probably converge with the overall frontier by 2026" (You, fn 10); AI 2027: post-training **90–95 %** of training compute through 2027 (from 40 % in 2024); after saturation RL FLOP grows with training compute ≈ **4–5×/yr** (0.6–0.7 OOM/yr) | 4–5×/yr to 2030 (Epoch *AI in 2030* p. 27); Lifland: total compute 4.5×/yr → **1.55×/yr** over 2028–31 | ≈ 1.55×/yr (0.19 OOM/yr) (Lifland, from 2031) | You, *How far can reasoning models scale?*, Epoch, 9 May 2025, https://epoch.ai/gradient-updates/how-far-can-reasoning-models-scale; AI 2027 *Compute forecast* §3 "Compute Usage", https://ai-2027.com/research/compute-forecast; Epoch *AI in 2030*; Lifland 2025 | medium (2027), low (2030+) |
| **RL returns per OOM** | ≈ **0.33 OOM pretraining-equivalent per OOM of RL** (Ord: 10,000× RL ≈ 100× inference; ≈ 1,000,000× RL ≈ one GPT step; "the end of the line for cheap RL-scaling"); Epoch (Denain): treat 10,000× "with a grain of salt", ScaleRL reaches "more than twice the slope of GRPO" | no forecast | no forecast | Ord, *How Well Does RL Scale?*, 20 Oct 2025, https://tobyord.com/writing/how-well-does-rl-scale; Denain, *How persistent is the inference cost burden?*, Epoch Gradient Updates, 16 Feb 2026, https://epoch.ai/gradient-updates/how-persistent-is-the-inference-cost-burden | medium (2025 data), none forward |
| **[D] RL scale-up's contribution** | 0.6–0.7 OOM/yr × 0.33 ≈ **0.2 OOM/yr**, plus a one-off if the share goes 50 % → 95 % (≈ +0.3 OOM of RL FLOP → ≈ +0.1) | 0.2–0.65 × 0.33 ≈ **0.07–0.2 OOM/yr** | ≈ **0.06 OOM/yr** | [D] from the two rows above; RL *method* gains (environments, algorithms) come on top and have no forecast | low |
| **Test-time compute** | compute-optimal test-time scaling > 4× more efficient than best-of-N, can beat a 14× larger model (Snell et al.); fixed-capability cost falls "very roughly a 5–10x" per year (Denain); Ord: most future RL gains need orders of magnitude more reasoning tokens (deployment cost, ≈ 30× example) | per model, lifetime inference ≈ training compute; both grow ≈ 4–5×/yr (Epoch *AI in 2030* pp. 24, 27) | no source | Snell, Lee, Xu, Kumar, *Scaling LLM Test-Time Compute Optimally…*, abstract, arXiv 2408.03314, Aug 2024, https://arxiv.org/abs/2408.03314; Denain 2026; Ord 2025; Epoch *AI in 2030* | medium on the 2024–26 numbers; low forward |
| **Research mix (how automation shifts the work)** | AI 2027 leading lab: research experiments 4 % → **14–35 %** of compute over 2027, synthetic data 20 % → 22–27 %, "no large pre-training runs" in 2027; SC automates experiment *implementation* first, then *selection*/taste | above SAR, "we may be strongly bottlenecked on non-engineering tasks" (taste); AIFM: experiment compute is "the bottleneck", SIE driven mainly by research taste | no source | AI 2027 *Compute forecast* §3; *Takeoff forecast* "Views on experiment selection"; AIFM Dec 2025 update | low (AI 2027 labels §3 "best guess not an informed forecast") |

### 6.2 Where the forecasts agree and disagree

**Agree.** (1) The RL FLOP *share* has little room left after 2026; past that point RL FLOP grows with total training
compute, so the "RL catch-up" source of 2024–26 progress ends (You, Ord, AI 2027, Kokotajlo). (2) Human text is used
up around 2028, and all expect synthetic data (mostly for RL in verifiable domains) and multimodal data to carry on;
nobody turns this into a lower pretraining-algorithm rate. (3) Training compute growth slows ≈ 2028–2031 (Lifland
4.5× → 1.55×/yr; AI 2027 2× slower from 2029), and every model that ties software progress to experiment compute
(AIFM, Whitfill et al., Gundlach's scale-dependence) slows software with it, absent automation. (4) All aggregate
forecasts treat software as one stock with diminishing returns (r ≈ 1, range 0.4–3.6).

**Disagree.** (1) RL returns: Ord says 0.33 OOM per OOM and the end of cheap RL; Epoch (Denain) says the data are thin,
RL methods improved (ScaleRL > 2× GRPO's slope) and inference costs fall 5–10×/yr. (2) Where training compute goes
after 2027: AI 2027 puts 95 % of it in post-training; Epoch *AI in 2030* expects training and inference to scale
together at ≈ 4–5×/yr, with a move to "post-training on synthetic data" quoted only as other researchers' prediction.
(3) Ceilings differ by 8 OOM: GATE 1e4–1e5, Davidson & Houlden 6–16 OOM, Davidson's CCF 1e12 (via AI 2027).
(4) Whether automation helps all components equally: the AIFM and Davidson & Houlden assume so (one stock);
Gundlach/Epoch (most gains scale-dependent) imply automated researchers at fixed compute get less from
pretraining-algorithm work; AI 2027 puts the extra compute into experiments and post-training.

### 6.3 Suggested range for the game [G]

Share of the game's software OOM; the total stays on the AIFM (per timeline), as in §4. Only the split is proposed here.

| Period | Pretraining recipe (data, optimisation, scaling, architecture inside) | Post-training / RL (RL scale, RL methods, environments, reasoning) | Basis |
|---|---|---|---|
| 2025–26 (start) | 40–60 % | 40–60 % | §4 (unchanged) |
| **2027 → SC** | **45–60 %** | **35–50 %** (≈ 0.2 OOM/yr from RL scale [D] plus RL methods) | **Lead's proposal**; shares are in no source. RL share saturated (You, Ord, Kokotajlo); pretraining algorithms continue ≈ 0.4 OOM/yr (GATE); AI 2027's 95 % post-training compute argues for the top of the RL range |
| **After SC (automated research)** | **35–55 %** | **45–65 %** | **Lead's proposal.** Only directional basis: AI 2027 moves compute into post-training, synthetic data and experiments; human text runs out ≈ 2028; post-training iterates on small, cheap runs, which suits automated researchers at fixed compute (Gundlach: big pretraining gains need scale). Against: GATE, AIFM, Davidson & Houlden treat all software alike |
| Late (near limits) | both slow together | both slow together | GATE and Davidson & Houlden: returns fall as the ceiling nears; put the ceiling on the total, not per component |

Architecture: keep it inside pretraining, 0–15 % of the total, as rare one-off ideas (§4); no forecast treats it apart.
Automation: apply the AIFM multiplier to the total; if the game wants a tilt, tilt the post-training side up after SC
within the ranges above, never by adding progress.

### 6.4 Gaps (searched, not found)

- Any forecast of software progress *by component* (pretraining vs post-training vs architecture vs data), at any
  horizon. Checked: AIFM repo and Dec 2025 update, AI 2027 timelines/takeoff/compute supplements, GATE, Davidson &
  Houlden 2025, Epoch *AI in 2030*, Epoch returns-to-R&D, Lifland 2025, MacAskill & Moorhouse.
- A forward forecast of RL returns per OOM, or of RL *method* (environment, algorithm) progress rates.
- Any 2035 component number; the only 2035-ish anchors are GATE's "4 OOM at 0.4 OOM/yr" and the ceilings.
- A conversion of the data wall into a slower pretraining-algorithm rate.
- Davidson's compute-centric framework (2023): page blocked (HTTP 403); its 1e12 ceiling is cited via AI 2027 only.
- SemiAnalysis's reported OpenAI+Anthropic compute split (pretraining 67 % → 7 %, post-training ≈ 4 % → 55 %, early
  2024 → late 2026): found only in press write-ups, original chart not seen; not used.
