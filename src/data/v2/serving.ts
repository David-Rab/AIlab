// Serving, products and sectors on work types (model v3 V4: design/MODEL-V3.md §6, §7; design/archive/V3-BUILD.md "V4" and
// "V4 notes"). Owner: WS5. Engine: src/engine/v2/worldfx/serving.ts (cost, price, capacity, coverage of sector work).
// Tags: [R20 xx] research/20, [R16] research/16, [D] design value, [fit] fitted by the calibration harness.
//
// One cost chain for every model in the market (the player's products, rivals, China):
//   cost per work-hour = H100e-hours per work-hour × $ per H100e-hour (cloud price on the smooth TCO path)
//   H100e-hours per work-hour = FLOP per token (2·N_active) × ((uncached input + CACHE_READ_COST × cache reads) ÷ U_prefill
//                               + output × τ ÷ U_decode) ÷ peak ÷ 3600
// with BUSINESS_TOKENS per work-hour (below), utilisation and peak from data/v2/workTypes.ts. The internal agents read
// their own table (workTypes INTERNAL_TOKENS_PER_WORK_HOUR).
import type { DomainId, RegionId, SectorId } from '../../engine/v2/types';

/** FLOP-bearing tokens (uncached input, output) of one hour of use (uncached input and output of a profile). */
export type TokenProfile = { input: number; output: number };
/** Tokens per PERSON-hour of assisted use (a person working with an assistant; not a work-hour): ≈ 10 reasoning turns of
 *  R20 D2's 3k/0.8k (prompt and context, answer) = 30k/8k, the paying consumer's daily budget in one hour of use [D; R22
 *  §3: chat is 3.75 messages per weekly-user-day, ≈ 8–20k tokens; Claude Enterprise non-coding users spend < $75 a month
 *  incl. a $20 seat, R22 §4]. A work-hour is the other unit (BUSINESS_TOKENS below; the internal agents'
 *  workTypes INTERNAL_TOKENS_PER_WORK_HOUR); this one prices only consumer chat. */
export const TOKENS_PER_ASSISTED_HOUR: TokenProfile = { input: 3e4, output: 8e3 };

/** A sector as a work type (V4.1): research/16's task weights (data/v2/sectors.ts; PHYS stays robot-bound) plus a
 *  typical task length H (hours of a human's work) and verifiability v (R20 E3 classes: code with tests 0.9, ML experiments
 *  0.7, design 0.5, physical/perception 0.4, taste/strategy 0.3, persuasion/management 0.2) [D]. */
export interface SectorWork { H: number; v: number; horizon: DomainId }
export const SECTOR_WORK: Record<SectorId, SectorWork> = {
  SOFT: { H: 2, v: 0.8, horizon: 'CODE' },
  OFFICE: { H: 0.5, v: 0.5, horizon: 'AGENCY' },
  FIN: { H: 2, v: 0.6, horizon: 'AGENCY' },
  LEGAL: { H: 4, v: 0.4, horizon: 'AGENCY' },
  MEDIA: { H: 2, v: 0.3, horizon: 'AGENCY' },
  SCI: { H: 8, v: 0.6, horizon: 'AGENCY' },
  HEALTH: { H: 1, v: 0.4, horizon: 'AGENCY' },
  EDU: { H: 1, v: 0.3, horizon: 'AGENCY' },
  GOV: { H: 2, v: 0.4, horizon: 'AGENCY' },
  MIL: { H: 4, v: 0.4, horizon: 'AGENCY' },
  MFG: { H: 1, v: 0.5, horizon: 'AGENCY' },
  LOG: { H: 1, v: 0.5, horizon: 'AGENCY' },
  ENGY: { H: 2, v: 0.5, horizon: 'AGENCY' },
  SERV: { H: 0.25, v: 0.3, horizon: 'AGENCY' },
};

/** The person-hours a buyer spends directing and reviewing an AI work-hour (design/MARKET-V4.md "Demand"): 1 ÷ λ, with
 *    λ = 1 / (c/h80 + ρ·(1 − a) + m)   a check-in c per autonomous stretch of h80 (the 80% horizon, h50/5), review ρ of
 *                           the work the model cannot do alone (a its coverage, GDPval 0.27), and a floor m of direction
 *                           per work-hour (departments/workfit.ts lambdaOf)
 *  so the buyer's cost of an AI work-hour is its price + wage ÷ λ (the cost gate, worldfx/serving.ts buyerCostOf). ≈ 1.6
 *  work-hours per person-hour at 2025 horizons, rising toward 1/m = 50 as horizons grow. Constants [D]: c = 15 min (write
 *  and hand off a task; no primary source), m = 0.02 h. */
export const AGENT_WORK = {
  checkInH: 0.25,
  floorH: 0.02,
};
/** Where a person must attend every AI work-hour (a product's no-drop-in usage policy; the US human-in-the-loop law),
 *  AI does at most this share of the work it could do there: its term in the sector's target A* (worldfx/use.ts) is ×
 *  this. What the cap on the substituted share (α ≤ 0.5) meant before the work-hour rebuild: one autonomous hour per
 *  attended hour [D]. */
export const ATTENDED_AI_SHARE = 0.5;

/** MARKET-V4 B5 (designer 2026-11-29): the tokens one AI work-hour of business work bills, from the sourced coding-agent
 *  developer-day (research/MARKET-V4-sources.md §1a: Claude Code docs "Manage costs", Nov 2026, $13 per developer per active
 *  day at the docs' own session mix = 22.1M cache reads, 1.2M cache writes + 28k fresh input (billed as uncached input
 *  here), 125k output [estimate]). It is already agentic (sub-agents and tool calls included), so product tools add no
 *  tokens to it.
 *  - `workHoursPerDevDay` D = 2 [D]: AI work-hours one developer-day of such use gets done (no source publishes active
 *    hours; the paper check, C:/tmp/paper3, put D 1–4 around the sourced spend and price points; 2 lands in the middle).
 *  - `cacheReadCost` 0.1 [D]: a cache read costs and is priced at a tenth of an uncached input token (the providers' cache
 *    read price is 0.1× input: Sonnet 4.6 $0.30 vs $3 per M, research/MARKET-V4-sources.md §1a), so it enters the serving cost as 0.1 uncached tokens.
 *  - `growthExp` e = 0.5 and `profileYear` [D]: tokens per work-hour × (frontier h50 now ÷ frontier h50 at the profile's
 *    date, Nov 2026)^e on the continuous reference frontier (worldfx/serving.ts tokenGrowth): work gets more agentic as
 *    horizons grow (longer contexts, more sub-agents), less than in proportion. Output tokens are also × the model's
 *    reasoning factor τ. Paper check: e = 0.5 gives tokens ×5 over 2026 (A2c ×4.6–20). */
export const BUSINESS_TOKENS = {
  perDevDay: { cacheRead: 22.1e6, input: 1.228e6, output: 125e3 },
  workHoursPerDevDay: 2,
  cacheReadCost: 0.1,
  growthExp: 0.5,
  profileYear: 2026.83,
};

/** Consumer chat as a work type (MODEL-V3 §6.1): SOCIAL, REASON, MEDIA; minutes-long tasks [D]. */
export const CHAT_WORK = { w: { SOCIAL: 0.4, REASON: 0.4, MEDIA: 0.2 } as Partial<Record<DomainId, number>>, H: 0.05, v: 0.5, horizon: 'AGENCY' as DomainId, theta: 0 };

/** Sector work's human reference (the sector's median professional, where coverage's logistic is ½) on the G axis,
 *  per world: G_V0 + (mid + perTheta·θ_s)·(G_SC − G_V0), θ_s research/16's difficulty offset in levels (5 levels from V0 to
 *  the superhuman coder). v2 put the same point at level 7.35 + θ (ECON.fMid, fitted to research/16's F_SOFT anchors:
 *  Agent-1 ≈ 0.25, Agent-3-mini ≈ 0.8), i.e. mid ≈ 0.47 of the V0 → SC span [fit]. Sector work is the typical worker's
 *  job, not the best human's in the world (the internal work types' reference), so it automates before SC. */
export const SECTOR_REF = { mid: 0.47, perTheta: 0.2 };

/** MARKET-V4 "Prices" (B4): going-rate prices, no equilibrium. Every closed seller's tier (the player's per product, each
 *  rival's, DeepCent's) lists at the going rate for the hours it does: the density-weighted mean over them of GOING_MARKUP
 *  × the going cost there, the median of the OTHER labs' cheapest capable serving cost per work-hour (worldfx/prices.ts),
 *  floored at its own cost × PRICE_FLOOR [D] and capped at the value of an hour at its level (worldfx/mix.ts). The going
 *  rate is recomputed daily and the listed one moves toward it with PRICE_TAU (years) [D: list prices change about
 *  monthly], so a rival's release does not jump its neighbours' prices; a new model lists at the target its first day. A
 *  product on the 'share' stance prices at cost + WIN_SHARE_FRACTION × (list price − cost) [D].
 *  GOING_MARKUP [fit, rough; MARKET-V4 "Settled after R1"]: at the start (tl-central, seed 2027) the leader's frontier
 *  model, the player's API main model, lists at ≈ $9 per M output tokens in US Software, the real leader's mid-2025 list
 *  price (o3 / GPT-5: $1.25–2 in, $8–10 out per M; research/MARKET-V4-sources.md §3). Not from reported gross margins
 *  (measured on labs' own cheaper compute). */
export const GOING_MARKUP = 1.6;
export const PRICE_FLOOR = 1.05;
export const PRICE_TAU = 30 / 365;
export const WIN_SHARE_FRACTION = 0.5;
/** MARKET-V4 "Buyers" (B5): buyers choose an offer by ratio, share ∝ brand × access × gain^BUY_BETA (worldfx/choice.ts),
 *  gain the value of the hours its lineup does less their price: twice the gain, four times the odds, early (small gains)
 *  and late alike [D: the paper check's middle, C:/tmp/paper3/beta.ts; to calibrate against how vendor shares spread with
 *  capability gaps, R1 §6]. */
export const BUY_BETA = 2;
/** MK-9: an open-weight host's consumer plan as a share of the willingness to pay (the old ×1.2-over-cost host against
 *  the old standard ×2.5: ×0.48): a flat share of the cap, not a going-rate seller. Closed sellers' plans follow the going
 *  rate (PLAN_MARKUP, worldfx/mix.ts planTargets), at most CONSUMER_MKT.wtpMonth. */
export const OPEN_PLAN_SHARE = 1.2 * 0.4;

/** MARKET-V4 B5 (Chat): users choose an app by ratio, as business buyers choose a lab: share ∝ brand × access × q^CHAT_BETA,
 *  q the coverage of consumer chat of the app's FREE-tier model (the share of what people ask a chat app that it gets
 *  right: a scale-free ratio in (0, 1), so the same gap in quality is a large ratio early, when coverage is small, and a
 *  small one late, when every model does most of it); stickiness is the customer stock (CUSTOMER_TAU.consumer). β = 2 [D]:
 *  the business choice's β (BUY_BETA: twice the quality, four times the odds). The old logit, exp(4·ΔOOM) on the free
 *  tier's fit, made a 1.7 OOM gap a ×1000 and moved 99% of users to the best free model within a year (the player's Chat:
 *  610M users to 5M). */
export const CHAT_BETA = 2;

/** MARKET-V4 B5 (Chat): a plan's going price. A closed seller's plan lists at PLAN_MARKUP × the lower median, over the other
 *  labs, of the serving cost of a paying user's month at the standard plan's allowance (worldfx/mix.ts planTargets),
 *  floored at its own such cost × PRICE_FLOOR and capped at CONSUMER_MKT.wtpMonth; a 'share' stance takes
 *  WIN_SHARE_FRACTION of the margin as in business; list prices move toward it at PRICE_TAU. PLAN_MARKUP [fit, rough]:
 *  GOING_MARKUP (1.6) is anchored on API list prices per token; a flat plan is the price of a whole month with the heavy
 *  users' use inside it (the allowance, CONSUMER_MKT.limits, is twice what the plan may cost to serve and ≈ 4 × a typical
 *  month's use), so it is set to list the start plans at the sourced ≈ $20 (research/MARKET-V4-sources.md §5: Plus and
 *  Pro $20 against a few dollars of compute for average chat use), and the price falls below the cap only if a month's
 *  cost falls more than its use grows. */
export const PLAN_MARKUP = 9;

/** Safeguards and the AI-control layer cost fit, in OOM [D] (RD-U01: v2's level offsets restated in OOM): hardened
 *  −0.1667 (was −0.2 L), classifiers −0.0417 (was −0.05 L), control layer −0.0833 (was −0.1 L). The UI shows these. */
export const SAFEGUARD_DG: Record<'minimal' | 'standard' | 'classifiers' | 'hardened', number> = { minimal: 0, standard: 0, classifiers: -0.0417, hardened: -0.1667 };
export const CONTROL_LAYER_DG = -0.0833;

/** Customers are a stock (V4.2): each segment's provider shares move toward the target with this time constant (years):
 *  consumers keep their chat app for about a year (MARKET-V4 B5: was 3 weeks, which let the best free tier of the month
 *  take 99% of users: habit, history and brand are the stickiness, ChatGPT held 700M → 900M+ weekly users from Jul 2025
 *  to Feb 2026 while Gemini's app grew 650M → 1B monthly users, research/22 §2c, §2h [P]; its share of chatbot traffic fell
 *  by about a fifth in a year to a catching-up rival [secondary, Similarweb, not re-checked]); government and defence
 *  over contract cycles [D]. A8: sector buyers 0.65 y [D from P]: a
 *  segment's stock re-chooses at the target as new spend arrives and as existing buyers switch, 1/τ = g + ρ. Enterprise
 *  LLM spend grew $3.5B (Nov 2024) → $8.4B (mid-2025), g = ln 2.4 ÷ 0.63 y ≈ 1.4/y, and 11% of builders switched vendor
 *  in a year (66% upgraded within their provider), ρ ≈ 0.11/y (Menlo Ventures, "2025 Mid-Year LLM Market Update", Jul
 *  2025 [P]). Was 0.25 [D]. */
export const CUSTOMER_TAU = { consumer: 1, sector: 0.65, gov: 0.75 } as const;

/** A7: free chat tiers (design/archive/notes/A7.md). Every lab (the player, rivals, China) serves its free users on the
 *  cheapest model that holds its consumer model's chat fit less `years` of the reference frontier's progress
 *  (PRE_GAME_G_PER_YEAR OOM a year): a distilled student sized by the cheapestAt rule (δ =
 *  DISTILL.a + DISTILL.b·log₁₀(N_T/N_S), ≥ 1B active). MARKET-V4 B5: every lab's free tier (the player's default slot, rivals', China's: RD-P02's real lineup models) is the cheapest to serve that holds its main model's chat fit less `oom` (worldfx/serving.ts freeTierVersion, mix.ts labFreeTier); it also sizes RefBot's cheap tier.
 *  Free tiers in mid-2025 ran a generation below the paid frontier: ChatGPT's free users on GPT-4o (a May 2024 model)
 *  with a GPT-4.1 mini fallback at the limits, paid users on o3 [P/R: ChatGPT release notes, 14 May 2025 (help.openai.com,
 *  read via an extract)]; the Gemini app on 2.0 / 2.5 Flash [P: Gemini release notes 2025-01-30 (extract); Google blog
 *  "Gemini 2.5 Flash", Apr 2025]; small models match the previous frontier within months (research/12 §0.6). One year
 *  gives a student 1/12.5 the size of its teacher (28B active under the 354B V0): a free message ≈ 0.65 H100e-s ≈ 0.13 Wh
 *  of accelerator energy, against Google's measured 0.24 Wh median Gemini Apps prompt (0.14 Wh on the accelerators;
 *  arXiv 2508.15734 [P]). */
export const FREE_TIER = { oom: 1.2 } as const; // was 1 progress-year

/** TIERS: product lineups (design/archive/V3-BUILD.md "TIERS notes"). Every provider (the player's sector products, rivals, China) sells
 *  its model and distilled students of it at these sizes relative to the model's active parameters, so at these prices
 *  per token relative to the model's (serving cost ∝ active parameters at one markup [D]). Each student's fit follows
 *  the distillation rule (δ = DISTILL.a + DISTILL.b·log₁₀(1/r), N_S ≥ 1B active: worldfx/serving.ts lineupSizes; RD-P02: rivals' students are made by their distill step after RIVAL_DISTILL_LAG_DAYS, actors/rivalModel.ts); buyers
 *  buy each level of the work from an offer's cheapest tier able to do it (worldfx/choice.ts). The rungs are the geometric means of the two four-tier
 *  lineups on the labs' pricing pages, Nov 2026 [P, fetched 2026-11-21; input / output $ per M tokens]:
 *  - Anthropic (platform.claude.com/docs/en/about-claude/pricing): Claude Fable 5.2 $8 / $40, Opus 5.5 $4 / $20,
 *    Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50 (prompts ≤ 100k): 1, 1/2, 1/4, 1/80.
 *  - OpenAI (developers.openai.com/api/docs/pricing, Standard): gpt-6.2-astra $8 / $40, gpt-6.2-sol $2 / $10,
 *    gpt-6.1-terra $1 / $5, gpt-6-luna $0.10 / $0.50: 1, 1/4, 1/8, 1/80.
 *  Google's (aistudio.google.com/docs/pricing) is narrower: Gemini 4 Carbon $4 / $20 (from 1 Dec 2026), 3.8 Flash
 *  $1.50 / $7.50 (from 1 Jan 2027), 3.5 Flash-Lite $0.30 / $2.50: 1, 1/2.7, 1/8–1/13. */
export const LINEUP = { ratios: [1 / Math.SQRT2 / 2, 1 / Math.SQRT2 / 4, 1 / 80] } as const;

/** Consumer market (A2b; MARKET-V4 B5; research/22 §2–3 [R22]). Two stocks per region and one ratio choice:
 *    reach R_r      share of online adults who use an AI chat app weekly (any provider), a Bass stock toward
 *                   R*_r = row_r · max · (base + (1 − base) · c), c the best accessible model's coverage of consumer chat
 *    user share     each provider's share of those users (the customer stock, CUSTOMER_TAU.consumer, toward the ratio
 *                   choice ∝ brand × access × q^CHAT_BETA, q the free tier's coverage of consumer chat)
 *    paid share P   each provider's share of its users who subscribe, a stock toward
 *                   P* = min(max, (p0 + p1 · gap) · (p̄ ÷ price)^ε), gap = its paid model's coverage of consumer chat minus
 *                   its free tier's (what only the paid model does), p̄ the going price (users' share-weighted
 *                   subscription price in the region)
 *  subscribers = adults × R × user share × P; consumer revenue = subscribers × price × 12 (independent of work hours).
 *  Price (PLAN_MARKUP): a flat monthly plan, the going rate of the other labs' serving cost of a paying user's month at the
 *  allowance × the markup, at most the willingness to pay (wtp), at least the seller's own such cost × PRICE_FLOOR.
 *  Limits (`limits`): automatic, no control. A subscriber's monthly allowance is the compute that costs at most `subShare`
 *  of the plan price to serve, a free user's a fixed small allowance; use above it is not served (no cost, no revenue).
 *  Use per user grows with what models can do, as the business token profile does (worldfx/serving.ts tokenGrowthSince).
 *  Most consumer use is not work (non-work share 0.7), so its value is what people pay for it, not wage × hours
 *  saved, and real plans held at $20 while their serving cost fell far below it. Free users (users − subscribers) pay nothing, run on the product's free tier and are served last;
 *  they are the pool subscribers convert from, so serving them is what buys subscribers (unserved need erodes the
 *  user share through the capacity penalty). CN is served at home (no adults here). */
export const CONSUMER_MKT = {
  /** Online adults [D]: US ≈ 262M adults (UN WPP 2024); rest of world excl. China ≈ 4.5B adults × ≈ 0.72 online (ITU
   *  2025: ≈ 74% of the world online, China and the US above it) ≈ 3.2B. Recalled, not fetched this session. */
  adults: { US: 2.6e8, CN: 0, ROW: 3.2e9 } as Record<RegionId, number>,
  /** Non-work share of consumer chat use [R22 2a–2b: ChatGPT 73% of messages (Jun 2025), Claude.ai 54%; range
   *  0.55–0.75]: why the consumer price is capped by willingness to pay, not by the wage of the time saved. */
  nonWorkShare: 0.7,
  /** Reach. US start 0.46 [D from R22 §2: RPS non-work genAI use ≈ 50% of US adults in Nov 2025, +10.4 pp yoy, so ≈ 46%
   *  in Jul 2025]. Target ceiling `max` 0.9 of online adults (an internet-like saturation) [D]; `base` 0.5 puts the
   *  start model's target (consumer-chat coverage 0.14) at ≈ 0.51, the Nov 2025 level [D]. ROW at `row` × the US
   *  [D: the leader's ≈ 900M weekly users in Feb 2026 (R22 2c, ≈ 15% of world adults) at a ≈ 0.55–0.6 share of distinct
   *  users need ≈ 1.5–1.6B weekly users outside China, i.e. ROW reach ≈ 0.43 at a US 0.5]. Speed (p + q·R) per year
   *  toward the target, p 1, q 2 (V4a's reach dynamics), and 0.2/yr down [D].
   *  ROW starts at `startRow` × the US start (A6b, P5): the leader's weekly users on the start day are ChatGPT's ≈ 700M
   *  (Jul 2025, NBER w34255 [P, R22 2c]). `row` was derived at a 0.55–0.6 leader share; MARKET-V4 B5: users choose by the
   *  ratio of the free tiers' coverage and the start leader holds ≈ 0.57 of users (the other four labs' free tiers are
   *  within a generation of it), so the start market is 700M ÷ 0.57 ≈ 1.2B weekly users outside China (ROW reach 0.35),
   *  not 0.92B [fit: the leader's day-1 users]. The target keeps `row`, so ROW grows toward it at the reach speed (the
   *  leader ≈ 0.9B in Feb 2026, R22 2c). */
  reach: { startUS: 0.46, startRow: 0.76, max: 0.9, base: 0.5, row: 0.85, p: 1, q: 2, down: 0.2 },
  /** Paid share, P* = (p0 + p1 · gap) · (p̄ ÷ price)^ε, capped at `max` [D 0.5]. gap = the paid model's coverage of consumer
   *  chat minus the free tier's (0..1): the share of what people ask a chat app that only the paid model does. p0 + p1·gap
   *  ≈ 5.6% at the start [R22 2e: ChatGPT ≈ 5.6% of weekly users pay (50M / 900M, Feb 2026); 5–6% while list plans stayed
   *  at $20]: p0 = 0.05 is the share who pay for the bigger allowance and the brand whatever the models differ by [D],
   *  p1 = 0.2 [D]: a paid model that does 30 points more of what people ask than the free one converts 6 points more of
   *  its users. Price relative to the going price with elasticity ε = 1 [D]: a plan cheaper than the market's converts
   *  more of its users, a dearer one fewer; relative, not absolute, because the measured paid share held at 5–6% with
   *  plans at $20 (an absolute response would let the market's falling costs alone multiply subscribers). The stock moves
   *  toward its target with τ ≈ 8 weeks [D: monthly billing; conversion and churn over a couple of billing cycles]. */
  paid: { p0: 0.05, p1: 0.2, max: 0.5, elasticity: 1, tau: 8 / 52 },
  /** Willingness to pay ($ per subscriber-month) [R22 §2 ARPU [X]: $8–20 plans plus a few $100–200 plans ≈ $20–25; mid
   *  22]: the price of a Standard (and Premium) consumer plan, the most any plan sells at (PLAN_MARKUP). */
  wtpMonth: 22,
  /** FLOP-bearing tokens per user-day [R20 D2, R22 §3]: a paying user ≈ 10 reasoning turns (30k uncached input, 8k
   *  output); a free weekly user 3.75 messages a day [R22 2g: 2,627M messages ÷ 700M WAU] × ≈ 2k of prompt and context and
   *  0.4k of answer ≈ 9k tokens (R22: ≈ 8–20k per WAU-day; was 1.6k). */
  perDay: { paid: { input: 3e4, output: 8e3 }, free: { input: 7.5e3, output: 1.5e3 } },
  messagesPerDay: 3.75,
  /** The date of the per-day profiles above (R22: Jun–Jul 2025, the start): use per user grows from it with the frontier's
   *  horizon, as the business token profile (BUSINESS_TOKENS.growthExp, the same helper). */
  profileYear: 2025.5,
  /** Automatic usage limits (MARKET-V4 V10). A subscriber's allowance is the compute whose serving cost is `subShare` of the
   *  plan price [D 0.5: the other half pays for the free users they were converted from, the model's training amortisation
   *  and margin; flat plans carry heavy users inside a price that covers the average, research/MARKET-V4-sources.md §5b:
   *  Anthropic's weekly limits touched < 5% of subscribers [secondary]]. A free user's allowance is `freeShare` of a subscriber's at
   *  the standard plan (wtpMonth) [D 0.1: free plans carry caps an order of magnitude below the paid ones, "limits apply",
   *  §5a; no token numbers are published]. Use per user across a plan's users is exponential about the mean profile [D: one
   *  parameter, a heavy tail], so the share at the limit is e^(−allowance ÷ mean use) and the served use of a user
   *  mean × (1 − that). */
  limits: { subShare: 0.5, freeShare: 0.1 },
};
