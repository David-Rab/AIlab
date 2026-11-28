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
V3 reports, Ord (Oct 2025), Gundlach full text, Epoch GPT-5 post.
