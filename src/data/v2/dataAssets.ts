// Data portfolio data (model v3 D1: design/MODEL-V3.md §9; one stock since design/DATA-TRAINING.md §4.1; sources in
// design/data/R1-sources.md). Owner: WS1.
// Engine: src/engine/v2/production/data.ts. Four pretraining sources: the public web (one world stock, growing), licensed
// text, usage (the users' own turns) and synthetic (rephrased text, saturating against the lab's real text). The text
// stock a base trains on is S = web + licensed + human usage + K·(1 − e^(−G/K)) (× the adopted data efficiency, P21); a
// base of D tokens repeats against S (Muennighoff, research/20 A3). Expert human data is not here: it belongs to the RL
// environment suites (models/suites.ts).
import type { Channel } from '../../engine/v2/types';

/** The public web: one world stock of human text, the same for every lab (no per-lab crawl), worth 1 (the reference).
 *  Size: Villalobos et al. 2024 ("Will we run out of data?", ICML 2024, arXiv 2211.04325v2, Fig. 3 [P]) take the indexed
 *  web "in 2024" (510T deduplicated) through a quality adjustment to a "Quality-adjusted stock 100T [22T, 490T]" and then
 *  a multi-epoch uplift to the "Repetition-adjusted stock 320T". The game applies Muennighoff's repetition law to every
 *  base itself (models/effective.ts), so its stock is the 100T, not the 320T (the old 300T counted repetition twice;
 *  design/data/R1-sources.md Q1). `refYear` 2024.5: the estimate is of "the indexed web in 2024", a whole-year figure,
 *  taken at the year's midpoint [D on the date]. Growth 7 %/yr: Epoch's median stock growth ("Can AI scaling continue
 *  through 2030?", 1.07/yr, range 1.03-1.10), inside Villalobos's "between 0% and 10% a year" (§2.2.1; a judgement, not
 *  a measurement: low confidence). The stock grows with game time in every era (×1.5 by 2030, ×2.1 by 2035); reading
 *  does not deplete it, so it gives no lab an edge: it sets when the wall arrives. AI-written text on the web is not
 *  discounted (no primary measurement of its worth, R1 Q1) [D]. */
export const PUBLIC_WEB = { stockT: 100, refYear: 2024.5, growth: 0.07 } as const;

/** Licensed text. The start's 30T are archives that overlap the web's worth (news, forums, code), worth 1 [D]; every
 *  licensed token is worth that (one licensed-text product, DATA-TRAINING §4.1, T4). No primary source measures licensed
 *  text against web text per token (R1 Q4: "w_lic ... no source"), so it stays at the web's 1 [D]. Licensed text is real
 *  (human) text: it raises the synthetic cap K like the web. */
export const LICENSED_START_T = 30;
export const LICENSED_QUALITY = 1;

/** One licensed-text product (action data.license, DATA-TRAINING §4.1): tokens for cash, paid at signing, delivered
 *  LICENCE_DELIVERY_DAYS later (negotiation, transfer, cleaning) [D]. Price $2B per T tokens [D, designer decision R1
 *  (c)]: the only token-priced public figure is a damages settlement, not a market price: Bartz v. Anthropic (N.D. Cal.
 *  3:24-cv-05417) $1.5B for 482,460 works ≈ $3,000 a book; a book ≈ 538 KiB (The Pile, arXiv 2101.00027, Table 1 Books3)
 *  ÷ 4 bytes a token (Villalobos App. E) ≈ 138K tokens, so ≈ $22B per T tokens (R1 Q4, derived). A licence sold to avoid
 *  that suit costs less than its damages, and the archive deals disclosed in dollars (Reddit S-1: "$203.0 million ...
 *  two to three years"; Wiley "$40 million") give no token counts, so no better anchor exists: $2B/T, an order below the
 *  settlement figure, keeps a licence a real choice beside generated data. Default size 0.5T ($1B). */
export const LICENCE = { priceBPerT: 2, defaultT: 0.5, label: 'Licensed text' } as const;
export const LICENCE_DELIVERY_DAYS = 60;
/** Size limits of one deal (T tokens) [D]. */
export const LICENCE_SIZE_T = { min: 0.01, max: 20 } as const;
/** Licensing the crawl (data.license, domain 'web': v2's blanket "License data"): $1B + $0.005B per unlicensed T of the web
 *  stock (v2's numbers [D], written for a 270T crawl: $2.35B; the 107T web of mid-2025 gives $1.5B); it adds no tokens and ends the copyright-suit hazard on it
 *  (finance copyrightQ). */
export const WEB_LICENCE = { baseB: 1, perTB: 0.005 } as const;

/** Synthetic data: one lane, automatic rephrasing (designer, DATA-TRAINING §4.1 and the T5 follow-ups). A small model
 *  rewrites the lab's real text, and does it within days at a compute cost that is small beside the lab's fleet, so the
 *  stock always holds the rephrasings up to the cap and nothing tracks them:
 *    rephrased tokens = κ × real text (web + licensed + users' words × USAGE_WORDS_QUALITY),   S = real × (1 + κ).
 *  Each rephrased token is worth 1 (the web's): WRAP's own framing is that "corpus 'knowledge' is the actual currency"
 *  and "we can potentially rephrase the same document multiple times" (arXiv 2401.16380 §5); the saturation shape is
 *  Muennighoff's repeated-token law, which the cap stands for. The writer does not set the worth: "Larger generator
 *  models do not necessarily yield better pre-training data than 8B-param models" (Kang et al., arXiv 2510.01631
 *  §5.4) and "diminishing returns when increasing rephraser size beyond 3B" (BeyondWeb, arXiv 2508.10975 §1).
 *  Synthetic data accumulates beside real data, which avoids collapse (Gerstgrasser et al. 2024, arXiv 2404.01413). A
 *  base still inherits its writer's traits (subliminal learning, research/20 F3): the writer is the lab's cheapest
 *  model (production/data.ts rephraser).
 *  SYN_KAPPA 2 [D, anchored]: Kimi K2 rephrases each corpus "at most twice" in production (arXiv 2507.20534 §2.2); one
 *  rephrasing pass gives 0.2-0.4 of the seed (phi-4: 290B web rewrites from 1.3T filtered web, arXiv 2412.08905 Table 5;
 *  Nemotron-CC: 1.9T from 4.4T). */
export const SYN_KAPPA = 2;
/** The rephrasing model's active parameters: 8B [P]. Kang et al. (§5.4): 8B better than 3B, Llama-3-70B no better than
 *  8B; BeyondWeb (§1): "8B LLMs achieving only marginal gains over 3B". A lab rephrases with a model of this size at any
 *  date (a bigger generator buys nothing), so the cost per token is fixed in FLOP and falls only with serving know-how. */
export const REPHRASER_PARAMS = 8e9;
/** Prompt tokens read per generated token when rephrasing: 1 [D] (a rewrite is about as long as the passage it rewrites;
 *  WRAP and Nemotron-CC report generated ≈ seed volume, R1 Q3). Generation FLOP per generated token = 2·N_rephraser ×
 *  (REPHRASE_IN_PER_OUT ÷ prefill utilisation + 1 ÷ decode utilisation), the serving cost the engine charges any
 *  inference (data/v2/workTypes.ts U_PREFILL, U_DECODE, the decode one raised by the serving stack). Check: at the
 *  start's utilisations this runs at ≈ 6% of peak, against the measured ≈ 3-4% of H100 peak for 1.7B (FinePhrase) and
 *  70B (REWIRE) rephrasers and WRAP's "3M tokens per hour on a single A100" with Mistral-7B (R1 Q3). */
export const REPHRASE_IN_PER_OUT = 1;
/** P10 (synthetic data flywheel, model v3 D9): raise of κ per unit of the project's effect (2 → 4 as designed; the
 *  hidden per-world draw has a relative sd of 0.3). Support for "more than twice" [P], size [D]: Kimi K2 (§2.2, Table
 *  1) gains from 10 rephrasings × 1 epoch (SimpleQA 28.94) over 1 rephrasing × 10 epochs (27.39); BeyondWeb (§4.6)
 *  "Multi-faceted approaches continue providing valuable learning signals throughout training, whereas single-strategy
 *  methods saturate"; phi-4 trains 13.8 epochs on 290B synthetic tokens with seeds and verification (Table 5, §3.1).
 *  No source sizes the raise; doubling the cap is the designer's step. */
export const P10_KAPPA_RAISE = 2;
/** P21 (brain-like sample efficiency, model v3 D9): OOM more worth per token in the data stock per unit of the
 *  project's effect (×2 as designed; hidden per-world relative sd 0.6, a wide prior). Physically: the learner
 *  extracts more from each token (a child hears ≈ 10⁸ words by age 13, the BabyLM challenge's budget [R], where 2025
 *  frontier models train on ≈ 10¹³–10¹⁴ tokens;
 *  AI 2027: Agent-3 "~4,000x less compute-efficient than the human brain", closing later [P via research/12 #21]). Size
 *  [D, speculative]: a first step that closes ×2 of that gap; no source gives a number. */
export const P21_WORTH_OOM = 0.3;

/** Usage data (from products). Volume = the output tokens a live product serves (Deployment.servedTokensDay: the
 *  serving model's replies) × the channel's eligibility × the lab's data-policy share. Eligibility: consumer chats only
 *  (OpenAI data-controls FAQ: Business, Enterprise, Edu and API content is not used to train by default; Anthropic
 *  consumer terms 2025-08-28 exclude Work, Government, Education and API; R1 Q5 [P]). Policy share 0.2 [D]: the
 *  consenting, retained and deduplicated part of eligible output tokens (no provider publishes an opt-in share). A
 *  conversation is two kinds of text (designer decision R1 (d)): the users' own turns are human text (worth 1, real
 *  text: they raise the rephrased part with it), the model's replies are model-written and add nothing to the stock (they
 *  only feed continual learning's fresh tokens, models/runs.ts freshTokensPerDay). */
export const USAGE_POLICY_SHARE = 0.2;
/** Human-written tokens per reply token: WildChat (Zhao et al. 2024, arXiv 2405.01470, Table 1 [P]) mean 295.58 user
 *  tokens per prompt and 441.34 chatbot tokens per response (1.04M real conversations, GPT-3.5/4 era). */
export const USAGE_HUMAN_PER_REPLY = 295.58 / 441.34;
/** Worth of the users' words in the stock: the web's quality adjustment, 0.2 = 100T of 510T raw rounded (Villalobos et al. 2024, arXiv 2211.04325v2
 *  Fig. 3: 100T quality-adjusted of 510T raw indexed web) [P]. Raw users' words still count in full for continual
 *  learning, which reads every token it gets. */
export const USAGE_WORDS_QUALITY = 0.2;
/** Usage-data policy (action data.usagePolicy, model v3 D2): the share of eligible output tokens kept as training data
 *  per level [D]: none 0 (no training on users' chats), standard 0.2 (USAGE_POLICY_SHARE: opt-out training with the
 *  usual retention), broad 0.5 (opt-out by default, long retention, little filtering). (Its privacy side, the Civil
 *  Liberties bloc's approval, went with the blocs, W1c.) */
export type UsageLevel = 'none' | 'standard' | 'broad';
export const USAGE_LEVELS: Record<UsageLevel, { share: number; label: string }> = {
  none: { share: 0, label: 'No training on users' },
  standard: { share: USAGE_POLICY_SHARE, label: 'Standard (opt-out)' },
  broad: { share: 0.5, label: 'Broad' },
};
export const USAGE_ELIGIBLE: Partial<Record<Channel, number>> = { consumer: 1 };

