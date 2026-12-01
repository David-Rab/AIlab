# R1 sources: data stock, synthetic, licences, usage (primary only)

Read for: DATA-TRAINING.md §4–5. Gathered 2026-12-01. Papers were read as full text (pdftotext of the arXiv PDFs) unless marked
[snippet] (only a search or fetch summary seen: verify before building on it). "Derived" = my arithmetic on quoted primary numbers.
Tags: [P] primary quoted; [derived]; [D] no source, designer's call.

Two things to fix in the current constants before anything else:
- PUBLIC_WEB.stockT = 300 is Villalobos's REPETITION-ADJUSTED stock (320T, multi-epoch already counted). The game then applies
  Muennighoff repetition on top (D_eff formula) = double count. The unique quality-adjusted stock is 100T (Q1).
- SYN_OVERGEN 4.33 and "synthetic quality grows with the teacher" have no primary support for pretraining rephrase data (Q2, Q3).

---
## Q1. Public human text stock, growth, exhaustion, AI-written text

Source: Villalobos et al., "Will we run out of data? Limits of LLM scaling based on human-generated data", ICML 2024,
arXiv 2211.04325v2, https://arxiv.org/abs/2211.04325 (full text read).

Stock (Table 1; §2.2.1; Fig. 3 in §2.3):
- "the raw stock of tokens on the indexed web in 2024 ... is around 510 trillion [95%: 130T, 2100T]" (§2.2.1).
- Table 1 medians: Common Crawl 130T, indexed web 510T, whole web (incl. deep web) 3100T [1900T, 5200T].
- Fig. 3 chain: "Initial deduplicated stock 510T [130T, 2100T]" -> quality adjustment -> "Quality-adjusted stock 100T [22T, 490T]"
  -> multi-epoch -> "Repetition-adjusted stock 320T [65T, 1700T]".
- §2.3.1: "between 10% and 40% of deduplicated web data can be used for training without significantly compromising performance."
- §2.3.2: repetition uplift anchored to Muennighoff's "between 3x and 15x", reduced "to 5x".
- Epoch's own web summary (2024 update, [snippet] from search) states ~300T with 90% CI 100T-1000T. The paper's CI is 95%: [65T,1700T].
  Use the paper.
- The 2024 stock excludes AI text: "While AI-generated text is becoming more prevalent, we exclude it from this model" (§2.2).

Growth of the stock:
- Indexed web: "we settle on a confidence interval between 0% and 10% a year" (§2.2.1). This is a judgement, not a measurement: Google's
  index size "has remained relatively constant over the past decade"; "plain-text size of the average Common Crawl web page has
  been growing by between 2% and 4% each year"; internet users grow "approximately 2-4% per year" (§2.2.1-2.2.2).
- Epoch, "Can AI scaling continue through 2030?" https://epoch.ai/blog/can-ai-scaling-continue-through-2030 [snippet, data section
  summarised by fetch tool; parameter table values]: stock growth median 1.07/yr (range 1.03-1.10); "increase by 50% by 2030";
  quality multiplier median 0.2 (0.1-0.4); epoch multiplier median 5 (3-15); "up to ~4 epochs repeated data is about as valuable as
  'fresh' data"; text+image+video+audio "400 trillion to 20 quadrillion effective tokens available for training".
  Synthetic data excluded: "we conservatively rely on estimates from multimodal data, excluding all types of synthetic data."
- Whole-web growth by cumulative user posts: annual new text "between 180T and 500T tokens" in 2024 (§2.2.2); paper treats the
  rest as non-public or low-quality (§3.3: non-public stock "unlikely to be as useful as indicated").

Demand growth and exhaustion:
- Frontier dataset size grows "0.38 orders of magnitude per year (OOM/y), or around 2.4x per year, with a bootstrapped 95% confidence
  interval of 0.27 to 0.48 OOM/y" (§2.4). Largest datasets in 2024 "typically around 10T tokens" (§2.4).
- "The median exhaustion year is 2028, and by 2032 exhaustion becomes very likely. At the point the data stock is fully utilized,
  models will be using around 5e28 FLOP" (§2.5). Abstract: "between 2026 and 2032, or slightly earlier if models are overtrained."
- Overtraining: "based on our analysis in Appendix F, we consider overtraining by 5x to be a reasonable choice. This would result in a
  data bottleneck one year earlier than our projections indicate, at a training compute level of 6e27 FLOP" (§2.5). 100x is noted for
  Llama 3 8B ("overtrained by close to 100x") but no exhaustion date is given for it; "Llama 3 70B is only overtrained by 10x";
  "Models that are closer to the compute frontier tend to be less overtrained" (§2.5 fn 24).
- Muennighoff et al. 2023, arXiv 2305.16264: "Meaningful gains from repeating data can be made up to around 16 epochs ... beyond which
  returns diminish extremely fast" (§6); R*_D = 15.39 (as in research/20 A3).

AI-written text on the web (prevalence only; no value measurement found):
- Pew Research Center, "How much of the internet is written with AI?", 2026-08-20,
  https://www.pewresearch.org/data-labs/2026/08/20/how-much-of-the-internet-is-written-with-ai/ (fetched via .md variant):
  ~490,000 English Common Crawl pages, Jan 2021-Jul 2026, detector Open Pangram. "10% show significant signs of AI authorship" (Jul 2026
  snapshot); "signs of AI authorship can be found in over one-third of pages published after ChatGPT was released". January .com
  share: 1.09% (2021), 1.08% (2022), 1.63% (2023), 3.76% (2024), 5.48% (2025), 9.35% (2026); .org 0.83, 0.68, 0.90, 2.00, 2.89, 4.59%.
  Caveat from the same page: detectors are probabilistic.
- Effect on the VALUE of web text: no primary measurement found. Related, not equivalent: Shumailov et al. (arXiv 2305.17493;
  Nature 2024): "use of model-generated content in training causes irreversible defects in the resulting models, where tails of the
  original content distribution disappear" (abstract; replace-all setting). Gerstgrasser et al. (arXiv 2404.01413): "accumulating
  the successive generations of synthetic data alongside the original real data avoids model collapse" (abstract), test error
  bounded when accumulating, growing linearly when replacing (§3). Neither measures a web crawl diluted by x% AI text.

Recommended game parameters
- Unique effective web stock S_web(2024) = 100T tokens (range 22T-490T), worth 1; the game's own Muennighoff term then adds the
  repetition value (do NOT also start from 320T). Confidence: medium-high on the 100T median, low on the CI.
- Growth g = 7%/yr (Epoch median; range 0-10%): S_web(t) = 100T x 1.07^(t-2024) -> x1.5 by 2030, x2.1 by 2035. Confidence: low
  (the 0-10% interval is an assumption in the source). Applies to the world stock; every lab sees the same one.
- Exhaustion check for calibration (not a parameter): median 2028 at 2.4x/yr demand growth; 2027 with 5x overtraining.
- AI-text effect on web worth: no source -> [D]. If a lever is wanted, tie it to the measured share: Pew .com share 1.1% (2021) to
  9.4% (2026), roughly doubling every ~2 years then; any worth penalty per share is [D].

---
## Q2. Synthetic data value as volume grows

Findings by paper (all read in full text):

a) WRAP, Maini et al. 2024, arXiv 2401.16380, https://arxiv.org/abs/2401.16380.
   - "we are able to ... train equivalent models with 5x lesser data, or 3x lesser compute" (§1); mix is real + rephrase, e.g.
     "Combined-1:1" (§5-6). 1.3B models; rephraser Mistral-7B.
   - Key framing for a diversity cap: "we choose 'Real Tokens' as the metric of comparison because we can potentially rephrase the same
     document multiple times, implying that the total corpus size is not meaningful, and corpus 'knowledge' is the actual currency of
     interest" (§5). Rephrases carry the SOURCE's knowledge; the knowledge is bounded by the seed corpus.
   - §7.2 names diversity as a limitation: "Another limitation is enforcing the diversity in the generated data."
   - Synthetic-only is worse than mixed on out-of-domain perplexity (Fig. 3, "Importance of Real Data").
b) Kang et al. (Meta FAIR), "Demystifying Synthetic Data in LLM Pre-training", arXiv 2510.01631, https://arxiv.org/abs/2510.01631 (1000+
   models, up to 3B params, up to 200B tokens, generator Mistral-7B-Instruct):
   - "pre-training on rephrased synthetic data alone is not faster than pre-training on natural web texts; while pre-training on 1/3
     rephrased synthetic data mixed with 2/3 natural web texts can speed up 5-10x (to reach the same validation loss) at larger data budgets."
   - "'Good' ratios of synthetic data ... empirically converging to 30% for rephrased synthetic data." "The optimal mixture is consistently
     30% HQ synthetic data with 70% CommonCrawl across tested scales" (§5.3). Textbook-style (from-scratch) optimum "<5%" at small scale.
   - "Larger generator models do not necessarily yield better pre-training data than 8B-param models"; Llama-3-70B no better than 8B,
     8B better than 3B (§5.4).
   - "textbook-style pure-generated synthetic data shows patterns predicted by 'model collapse'"; rephrased data "no degradation in
     performance in foreseeable scales" (abstract).
c) BeyondWeb, DatologyAI, arXiv 2508.10975, https://arxiv.org/abs/2508.10975:
   - "diversity in generation strategies is critical to leverage continued benefits from synthetic data when scaling to large training
     budgets of trillions of tokens" (§1); "their lack of stylistic diversity leads to diminishing returns. Multi-faceted approaches
     continue providing valuable learning signals throughout training, whereas single-strategy methods saturate" (§4.6; 1B model to
     ~50x Chinchilla tokens; Cosmopedia-style fixed generator content "tend[s] to saturate", Fig. 7).
   - "We observe diminishing returns when increasing rephraser size beyond 3B parameters, with 8B LLMs achieving only marginal gains
     over 3B" (§1). Up to "7.7x faster training than open web data" at 8B/180B tokens; "a data wall is not unsurpassable" for strategic synthetic.
   - Naive continuation "offers a small +0.7pp gain over 2x Repeat" (§4.3): unguided synthetic tokens are worth about a repeat.
d) FinePhrase, arXiv 2604.13977 [snippet, fetch summary]: "increasing the size of the generator model beyond 1B parameters provides no
   additional benefit"; 50/50 mix default; synthetic-only worse than mixed in all four prompt types.
e) phi-4 technical report, Abdin et al., arXiv 2412.08905, https://arxiv.org/abs/2412.08905:
   - "about 400B unweighted tokens" over "50 broad types of synthetic datasets" (§2.2); ~10T training tokens (§3.1).
   - Table 5: synthetic 40% of tokens, "290B" unique, 13.8 epochs; web rewrites 15%, 290B unique, 5.2 epochs; filtered web 15%, 1.3T,
     1.2 epochs; code 20%, 820B, 2.4 epochs; acquired (academic, books) 10%, 580B, 1.7 epochs.
   - §3.1: "Prioritizing more epochs over our synthetic data led to better performance with respect to adding fresh web tokens"; 12 epochs
     of synthetic beat 4 epochs + more fresh web (Fig. 2); a 13B model on synthetic only saw "over 20 repetitions" with no overfit but
     "knowledge-related benchmarks, like 1-shot triviaqa, show a large gap."
   - Abstract: phi-4 "significantly exceeds its teacher GPT-4o" on STEM Q&A: seeds are curated organic text, verification/rejection
     is part of the recipe (§2.2): synthetic can exceed the teacher only via seed + checking, not via the teacher's own knowledge.
f) Kimi K2 report, arXiv 2507.20534, §2.2 (Table 1, SimpleQA): raw wiki 10 epochs = 23.76; 1 rephrasing x 10 epochs = 27.39;
   10 rephrasings x 1 epoch = 28.94. "each corpora is rephrased at most twice" in production. Also: "the use of synthetic data as a
   strategy for continued scaling remains an active area of investigation."
g) SynthLLM, Qin et al., arXiv 2503.19551 (COLM 2025), https://arxiv.org/abs/2503.19551 (math, fine-tuning of Llama 1B/3B/8B; generator
   Mistral-Large + Qwen2.5-Math-72B; ~520K seed math documents): "Performance gains start to diminish once the amount of synthetic data
   exceeds approximately 300B tokens"; "the 8B model requires only 1T tokens to achieve its best performance, whereas the 3B model needs 4T
   tokens" (rectified scaling law L(D)=B/(D_l+D)^a+E, Table 1: 3B 80.9% at 300B -> 84.4% at 4T). Caveat: post-training math, only the
   closest published "saturation scale for one pipeline"; ~5 questions per seed document.
h) Model collapse: Shumailov (replace) vs Gerstgrasser (accumulate): see Q1. Shumailov also: with "10% data preserved" over 10 epochs
   the OPT-125m fine-tune "leads to only minor degradation" (App. fig. 10b).
i) Nemotron-CC, Su et al., arXiv 2412.02595: 4.4T real unique + 1.9T synthetic = 6.3T; "swapping 4 out of 8 epochs of high-quality data with a
   mix of synthetic datasets improves accuracy on most benchmarks" (§3.4). Generator Mistral NeMo 12B.

No paper gives a "K = x * teacher training tokens". What the evidence supports is: saturation is tied to (i) the seed corpus (knowledge
bounded by the seed: WRAP "Real Tokens"; Kimi at most 2 rephrasings per corpus; phi-4 13.8 epochs on 290B) and (ii) the generation recipe's
diversity (BeyondWeb), NOT to teacher size above ~3-8B (Kang, FinePhrase, BeyondWeb). The teacher only matters for from-scratch generation
(textbook style) where it is the knowledge source: that data is capped by the teacher's own knowledge (Shumailov tails; Kang textbook).

Recommended game parameters (all [D] for the numbers; forms are source-backed)
- Effective synthetic tokens E = K * (1 - exp(-G / K)) (same shape as Muennighoff's repeated-token law) where G = kept generated tokens.
  Two caps, as two lanes of the one synthetic line:
  * Rephrase lane (seed = real stock the lab rephrases): K_re = kappa * S_seed with kappa = 2 [anchored on Kimi "at most twice"; phi-4
    web rewrites 290B from a 1.3T filtered web = 0.22; Nemotron-CC 1.9T from 4.4T = 0.43 in one pass]. Per-token worth w = 1 up to the
    cap, independent of teacher size above a floor teacher of ~8B active params (no gain from bigger generators).
  * From-scratch lane (teacher is the seed): K_gen = c * (teacher's own training tokens) with c [D] (no source; e.g. 0.05-0.3); worth
    w < 1, rising with teacher capability (the current SYN_Q slope is only supported here). Kang: optimum share <5% at small scale.
- Mix: worth penalty when synthetic > ~30% of a base's D for rephrased type (Kang optimum 30%, phi-4 uses 40% synthetic + 15% rewrites =
  55% total for a STEM-focused model, so 30-55% is the observed range). Confidence: low-medium. No source for a clean cap in the real
  stock formalism -> [D] for c and for the mix penalty shape.
- Verified/checked synthetic (math, code) can exceed its teacher (phi-4) and is the "P10" case: keep as a separate raise of the cap, not of
  quality; source = phi-4 (STEM only, with knowledge gap).
- Do NOT use "accumulate vs replace" as a cap: it says synthetic data left in the stock does not poison it (bounded error) and a pure
  replace chain collapses: the game's stock is accumulate, so no collapse term needed; cite Gerstgrasser if a reviewer asks.

---
## Q3. Synthetic generation cost: kept tokens per generated token

- Rephrasing recipes keep essentially everything: WRAP generates 85B rephrased tokens from C4 real tokens with no discard step (§3, §7.1);
  Nemotron-CC: "we synthesize over 1.8T tokens" and the dataset holds "1.9T synthetically derived tokens" (§2.3, Table 4): ratio ~1.
  Overgeneration for rephrase data: ~1 generated per kept token [P, derived].
- REWIRE, arXiv 2506.04689 [snippet]: "we generate about 400B tokens in total" (App. B); "we further apply model-based filtering to the
  synthetic data ... only use the top 10% based on the scores of our customized fastText classifier" (§2.2): the fetch tool did not
  resolve whether the 10% is the share of rewrites kept or the pool-selection step; do not use as an overgeneration ratio without reading §2.2.
- Rejection-sampled reasoning/post-training data: Llama 3, arXiv 2407.21783, §4.2: "for each prompt ... we sample K (typically between 10 and 30)
  outputs ... and use our reward model to select the best candidate" -> 10-30 generated per kept (per prompt: ratio of samples, not tokens).
  phi-4 (§2.2): questions filtered by plurality voting ("discarded questions where all answers agreed"), no ratio given.
- Cost per generated token, measured (H100 unless stated):
  * WRAP: "3M tokens per hour on a single A100 when using the Mistral-7B"; 85B tokens "about 25K GP[U hours]" (§7.1).
  * FinePhrase [snippet]: ~14.7K GPU-hours on 100 H100s for 486B tokens, SmolLM2-1.7B at ~9,200 tokens/s/GPU = 33.1M tokens per GPU-hour.
  * REWIRE [snippet]: Llama 3.3 70B, "roughly 352K GPU-hours for 400B tokens" = ~1.1M tokens per GPU-hour; "100B tokens took roughly 88K H100 GPU hours".
  * Derived: 2N FLOP/token x observed tokens/s gives ~3-4% of H100 bf16 peak in both the 1.7B and 70B cases; generation costs about
    30 H100-hours per 1B tokens at 1.7B active params and ~900 H100-hours per 1B at 70B (cost ~ N^0.85 across these two points).
- Check on the code: SYN_OVERGEN = 4.33 "fit to v1's V0" is unsupported for rephrasing (source ~1). If the game charges FLOP at training-
  utilisation prices, real inference at ~3-4% MFU is the larger effect (~10x vs 40% training MFU), not the overgeneration ratio.

Recommended: overgeneration = 1 for the rephrase lane (source-backed, high confidence); 10-30 only for a verified-reasoning/RL lane (which is
post-training data in the game's own model, not text stock; research/20 A3 already says reasoning traces are distillation, not pretraining
tokens). Generation cost in H100-hours from measured tokens/GPU-hour: tok_per_GPUh ~ 33M x (1.7B / N)^0.85 for N active params (derived
from the two points above; a [D] fit, medium-low confidence). Replace the 4.33 [fit].

---
## Q4. Licensed text: deal sizes and $ per token

Public documents found (tokens are almost never disclosed, so $/token needs a bridging assumption):
- Reddit S-1, SEC, https://www.sec.gov/Archives/edgar/data/1713445/000162828024006294/reddits-1q423.htm: "In January 2024, we entered into
  certain data licensing arrangements with an aggregate contract value of $203.0 million and terms ranging from two to three years"
  (via search snippet of the S-1 notes); revenue expected "at least $66.4 million" in 2024. Buyers not named. Token count: none disclosed
  -> $/token "no source". Derived annualised ~ $70-100M/yr for the whole archive (the Google deal "~$60M a year" is press, ignored).
- Wiley FY2025 results, https://newsroom.wiley.com/press-releases/press-release-details/2025/Research-Growth-AI-Licensing-and-Cost-Reduction-Drive-Wileys-Fiscal-2025-Results/default.aspx:
  "$40 million in total AI licensing revenue realized in Fiscal 2025 compared to $23 million in Fiscal 2024". Content volume: none disclosed.
- Bartz v. Anthropic, N.D. Cal. 3:24-cv-05417 (court docket; fair-use order 2025-06-23: pirated "over seven million copies"; settlement approval
  details only seen through Bloomberg Law / news snippets [snippet]: $1.5B, 482,460 works, ~$3,000 per work, final approval 2026-07-20; verify on
  the docket). A settlement of infringement claims, not a licence price. Tokens per book (derived): Books3 mean document "538.36 KiB" (The Pile,
  arXiv 2101.00027, Table 1) / 4 bytes per token (Villalobos App. E: 4 [2, 5]) = ~138K tokens per book. So $3,000/138K tokens = ~$22 per
  million tokens = ~$22B per T tokens (range $11-27B per T for 2-5 bytes/token). The code's premium tier assumes 100K tokens/book -> $30B/T:
  same order, 30% high.
- Not found as primary: News Corp / AP / Axel Springer / Stack Overflow deal sizes (press only), HarperCollins per-title offer (press only).
  Shutterstock / Informa / Wiley filings give $ but not tokens.

Worth per token vs web: no direct primary measurement of licensed (books/news) text vs equal-token web text. Indirect:
- Epoch quality multiplier 0.2 (0.1-0.4) for web as a whole (Q1) implies top-quality subsets are worth ~5x raw web per token only in the
  sense of "survives filtering"; Villalobos §2.3.1: 10-40% of deduplicated web is usable.
- Nemotron-CC abstract: aggressive model-based filtering "removing 90% of data" (DCLM, FineWeb-Edu) raises benchmarks; a 1.1T high-quality subset
  gives "+5.6 MMLU" over DCLM at 1T tokens. Gundlach's ~x3 data-selection gain (in research/20 A3 [P], not re-fetched here).
- phi-4: acquired (academic papers, books) sources are 10% of tokens at 1.7 epochs: used as a small high-weight share, no per-token worth reported.

Recommended: licence price = $/T per deal, with the books anchor P_lic,books ~ $20B/T (derived above; confidence medium for the order,
low for the factor); Reddit-class forum archives have no token count, so "bulk" price stays [D] (current $0.1B/T = press-based). w_lic
(worth > 1) = no source -> [D]; a defensible bracket is 1-3 from the data-selection literature (Gundlach x3 [existing note]). The shape "one
price per token, no tiers" is fine; I would keep two anchors (archive vs books) rather than one, as the real quotes differ ~200x in $/token if
the Reddit-style assumption holds.

---
## Q5. Consumer usage data

- Volume: OpenAI Economic Research / NBER w34255, "How People Use ChatGPT" (2025-09-15), https://www.nber.org/papers/w34255, paper PDF read:
  "By July 2025, 18 billion messages were being sent each week by 700 million users" (§1) and "more than 2.5 billion messages per day, or about
  29,000 messages per second" (conclusion). Consumer plans only. Work 27-30% / non-work ~70% of messages.
- Tokens per message: not given by OpenAI. Closest real-chat primary: WildChat (Zhao et al., arXiv 2405.01470, Table 1): mean "295.58" user tokens
  per prompt and "441.34" chatbot tokens per response (Llama-2 tokenizer; GPT-3.5/4 era, 1.04M conversations). LMSYS-Chat-1M (arXiv 2309.11998):
  token averages not extracted.
  Derived: 2.5e9 messages/day x ~441 response tokens = ~1.1T output tokens/day (~400T/yr) at one provider, mid-2025, excluding reasoning tokens
  (reasoning-era responses are longer: no primary figure). Prompt side ~0.7T/day.
- Google: official counts are total tokens across all surfaces, input+output, not consumer chat: "980 trillion monthly tokens" (July 2025);
  "over 1.3 quadrillion monthly tokens" (Q3 2025 earnings remarks, https://blog.google/inside-google/message-ceo/alphabet-earnings-q3-2025/);
  "3.2 quadrillion tokens per month" (I/O 2026-05-19) [snippet: figures from search results, not fetched from the blog]. Not usable for chat output.
- Training shares / policy (official help and policy pages):
  * OpenAI, https://help.openai.com/en/articles/7730893-data-controls-faq: on Free/Plus/Pro "data sharing is enabled by default"; opt-out switch
    "Improve the model for everyone"; Business, Enterprise, Edu and API content is not used to train by default.
  * Anthropic, https://www.anthropic.com/news/updates-to-our-consumer-terms (2025-08-28): "It's up to you to choose whether to allow your data to
    be used to improve new Claude models"; Free/Pro/Max (incl. Claude Code on those accounts); training allowed -> five-year retention, otherwise
    30 days; excludes Work, Government, Education and API.
  * Share of users who opt in or out: no primary figure found for any provider -> no source.
- Important for the model: the response tokens are model-written (synthetic, from the lab's own teacher), only the user prompts and signals are
  human text. By Q1-Q2 the AI half behaves like synthetic data (saturating, capped), the human half like fresh human text.

Recommended parameters
- Fresh-experience volume (§3 stream cap and §4 usage source): tokens/day = messages/day x (user ~300 + response ~440 tokens), messages/day anchored on
  2.5e9 (July 2025, ChatGPT) scaled by the game's own user model; the game already serves tokens from its serving model, so keep that and use the
  WildChat per-message ratio (human : model about 0.4 : 0.6 of tokens) only as the split. Confidence medium on the 2025 scale, none on the future.
- Eligibility: consumer only (confirmed by both providers' pages). Opt-in share: no source -> [D] (keep USAGE_POLICY_SHARE 0.2 / standard, none 0,
  broad 0.5 as designer's levels). The default-on/opt-out structure is source-backed for both labs; Anthropic's default only shows via news, the
  official post states the choice, not the pre-selected default.
- w_use: no source -> [D].

---
## Summary table

| Parameter | Value / form | Source status |
|---|---|---|
| S_web 2024, unique effective | 100T [22T, 490T] | Villalobos 2024 Fig. 3 [P] |
| g_web | 7%/yr (0-10%) | Epoch param; Villalobos §2.2.1 (assumed CI) |
| exhaustion check | median 2028, 2027 with 5x overtraining | Villalobos §2.5 [P] |
| AI-text worth effect | none | no source -> [D]; prevalence from Pew 2026 |
| Synthetic cap, rephrase lane | K = kappa x S_seed, kappa ~ 2 | form [P-backed]; kappa [D] anchored on Kimi K2 |
| Synthetic cap, from-scratch lane | K = c x teacher training tokens | no source -> [D] |
| Synthetic share optimum | ~30% (Kang), observed 30-55% (phi-4) | [P] |
| Teacher size effect on rephrase worth | none above ~3-8B | [P] Kang, BeyondWeb, FinePhrase |
| Overgeneration | 1 (rephrase), 10-30 (rejection sampling lane) | [P] |
| Generation cost | measured tok/GPU-h at 1.7B, 7B, 70B | [P] + derived fit |
| Books licence $/T | ~$22B/T (settlement/138K tokens) | derived from court figures + Pile |
| Forum archive $/T, w_lic, w_use, opt-in share | none | no source -> [D] |
| Consumer messages/day | 2.5e9 (Jul 2025, ChatGPT) | [P] OpenAI/NBER |
| Tokens per message | 295 user + 441 response | WildChat [P], 2023-24 models |
