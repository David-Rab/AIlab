// Data portfolio data (model v3 D1: design/MODEL-V3.md §9, research/20 §A3, research/13 §2.6, research/22 §3; one stock
// since design/DATA-TRAINING.md §4, T4). Owner: WS1.
// Engine: src/engine/v2/production/data.ts. Four pretraining sources (public web, licensed, usage, synthetic), each with
// tokens and a worth per token (1 = the public web). The text stock a base trains on is S = Σ tokens × worth (× the
// adopted data efficiency, P21); a base of D tokens repeats against S (Muennighoff, research/20 A3). Expert human data
// is not here: it belongs to the RL environment suites (models/suites.ts).
import type { Channel } from '../../engine/v2/types';

/** The public web: shared by every lab and finite. Epoch's stock of public human text ≈ 300T tokens (90% CI 100T–1000T;
 *  Villalobos et al. 2024, research/13 §2.6, research/20 A3). Labs do not own it: each lab's portfolio holds its crawl
 *  (`coverage`, ≤ 1) of this one stock. Constant over the game [D] (no stock growth, no AI-text pollution yet), and
 *  repetition across labs is not modelled beyond each base's own epochs. Worth 1: the reference. */
export const PUBLIC_WEB = { stockT: 300, quality: 1 } as const;

/** Start crawl of the public web [D]: 0.9 × 300T = 270T, v2's unlicensed stock (V3-BUILD V1 notes: S = licensed 30T +
 *  unlicensed 270T + 0.5 × synthetic 20T = 310T). Every start type has the same data (as before D1). */
export const PUBLIC_START_COVERAGE = 0.9;

/** Licensed text. The start's 30T are archives that overlap the web's worth (news, forums, code), worth 1 [D: keeps
 *  S = 310T at the start]; every licensed token is worth that (one licensed-text product, DATA-TRAINING §4.1, T4). */
export const LICENSED_START_T = 30;
export const LICENSED_QUALITY = 1;

/** One licensed-text product (action data.license, DATA-TRAINING §4.1): tokens for cash, paid at signing, delivered
 *  LICENCE_DELIVERY_DAYS later (negotiation, transfer, cleaning) [D]. Price per T tokens [D until T5 sources it]: the
 *  old middle domain tier's $2B/T (between $0.1B/T bulk archives and $30B/T books at Bartz v. Anthropic's ≈ $3,000 a
 *  book, research/08 P23). Default size 0.5T ($1B). */
export const LICENCE = { priceBPerT: 2, defaultT: 0.5, label: 'Licensed text' } as const;
export const LICENCE_DELIVERY_DAYS = 60;
/** Size limits of one deal (T tokens) [D]. */
export const LICENCE_SIZE_T = { min: 0.01, max: 20 } as const;
/** Licensing the crawl (data.license, domain 'web': v2's blanket "License data"): $1B + $0.005B per unlicensed T (270T →
 *  $2.35B, v2's numbers [D]); it adds no tokens (the crawl is already held) and ends the copyright-suit hazard on it
 *  (finance copyrightQ). */
export const WEB_LICENCE = { baseB: 1, perTB: 0.005 } as const;

/** Synthetic data (compute + a teacher). Generation FLOP = FLOP per token of the teacher × SYN_OVERGEN per kept token
 *  (research/20 A3 [G]: ≈ 2·N_gen per token, filtering at 2–5× overgeneration), at the training pool's FLOP per H100e-day.
 *  SYN_OVERGEN 4.33 [fit]: reproduces v1's 4e-6 T per H100e-day for a 1T-active teacher (v1's V0), inside research/20's
 *  2–5×; since A6b V0 is 354B active and yields ×2.8 that (generation cost follows the teacher's FLOP per token).
 *  Quality (the tokens' worth in the stock) from the teacher's G: q = SYN_Q.atV0 + SYN_Q.perOom · (G_teacher − G_V0),
 *  clamped to [min, max] — 0.5 at V0 keeps v1's SYN_QUALITY; the slope [D]. Cap 1 [D, model v3 D11]: research/20 A3's
 *  synthetic range 0.5–1.5 is a guess [G] with no primary source for synthetic tokens beating human web text (no general
 *  exchange rate exists), so synthetic data reaches the web's worth (2 OOM above V0) and no further unless the lab adopts
 *  the synthetic data flywheel (P10, model v3 D9, data/v2/tree.ts: the sourced case of rephrasing and filtering with a
 *  strong teacher raises the ceiling by P10_SYN_Q_RAISE). Synthetic data inherits its teacher's traits (subliminal
 *  learning, research/20 F3): the asset keeps its teacher (safety/traits.ts synTeachers). */
export const SYN_OVERGEN = 4.33;
export const SYN_Q = { atV0: 0.5, perOom: 0.25, min: 0.1, max: 1 } as const;
export const SYN_START_T = 20;
/** P10 (synthetic data flywheel, model v3 D9): raise of the synthetic-quality ceiling per unit of the project's effect
 *  (1 → 1.5 as designed; the hidden per-world draw has a relative sd of 0.3). Sources: Maini et al. 2024, "Rephrasing
 *  the Web" (arXiv 2401.16380 [P], fetched for D9): rephrasing noisy web text (C4) with an off-the-shelf instruction-tuned
 *  model and pre-training on real + synthetic rephrases "speeds up pre-training by ~3x"; phi-4 (arXiv 2412.08905 [P],
 *  fetched): a mostly synthetic curriculum "substantially surpasses its teacher model on STEM-focused QA"; research/20
 *  A3's synthetic tier tops out at q 1.5 "with the high end only in math/code" [G]. Size [D]:
 *  WRAP's ×3 is against raw C4; the game's web (q 1) is already the filtered 2025 crawl (data selection is itself ≈ ×3,
 *  Gundlach's table), so only part of it is headroom over q 1: research/20's 1.5. Accumulating with real data, not
 *  replacing it (Gerstgrasser et al. 2024 [R]), is how the stock already uses synthetic assets. */
export const P10_SYN_Q_RAISE = 0.5;
/** P21 (brain-like sample efficiency, model v3 D9): OOM more worth per token in the data stock per unit of the
 *  project's effect (×2 as designed; hidden per-world relative sd 0.6, a wide prior). Physically: the learner
 *  extracts more from each token (a child hears ≈ 10⁸ words by age 13, the BabyLM challenge's budget [R], where 2025
 *  frontier models train on ≈ 10¹³–10¹⁴ tokens;
 *  AI 2027: Agent-3 "~4,000x less compute-efficient than the human brain", closing later [P via research/12 #21]). Size
 *  [D, speculative]: a first step that closes ×2 of that gap; no source gives a number. */
export const P21_WORTH_OOM = 0.3;

/** Usage data (from products). Volume = the output tokens a live product serves (served H100e through the assisted
 *  token profile, research/22 §3's volumes as the serving model produces them) × the channel's eligibility × the lab's
 *  data-policy share. Eligibility [D]: consumer chats only — the providers' default terms train on consumer chats
 *  unless the user opts out and do not train on API, enterprise or government data (not fetched; D2/D4 make it a
 *  policy). Policy share 0.2 [D]: the consenting, retained and deduplicated part of eligible output tokens. Worth 0.5
 *  [D]: conversation logs, half model-written, short user turns (like V0's synthetic data). */
export const USAGE_POLICY_SHARE = 0.2;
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
export const USAGE_QUALITY = 0.5;
export const USAGE_ELIGIBLE: Partial<Record<Channel, number>> = { consumer: 1 };

/** Synthetic generation job (action data.synthesize, model v3 D2): a share of the synthetic pool generates with a chosen
 *  teacher for some days; the rest keeps the default teacher (the internal research model). Defaults [D]: the whole
 *  pool for 90 days. */
export const SYN_JOB = { share: 1, days: 90, maxDays: 730 } as const;
