# Market v4: hours, demand and prices (draft, 2026-11-29)

Status: **adopted by the designer 2026-11-29 (P0c prototype passed); build next.** It replaces [MARKET.md](MARKET.md), which the designer does not trust; nothing here
relies on it. Branch `hours`. Measurements below are on master 91733bbf with the committed fixtures (tl-central RefBot,
start 2025-07-01); probes in `C:/tmp/mkt-probe/`.

## Why

Playing, demand feels very low, and upgrading a model often loses money. The player's controls are right; the engine is not.

Measured:

1. **Price follows serving cost, including your own.** choice.ts `bandMu` sets each band's price scale to the cheapest
   serving cost among all tiers that do the work, yours included ÷ 0.3, and margins are that scale ÷ (1 − share). A copy
   of the API/Enterprise model 0.3 OOM better, day 400, business profit change $B/yr after 120 days: half the serving
   cost +0.14, same +0.33, double +0.54, triple +0.79; the same model at half the cost −0.20, for good. A new model's
   margin is also seeded ∝ its own cost.
2. **The whole business market shrinks as use grows.** All sellers, all regions, day 0 → 400: adopted hours 16.5B → 21.4B
   a year, paid seats 22M → 80M, agent-hours 0 → 5.0B, while spend falls $15.5B → $13.9B (price per adopted hour
   $0.58–1.40 → $0.13–0.77; seats $10–18 → $0.6–5.7 a month).
3. **Price does not matter to buyers.** The buyer's cost of an AI hour is $16.30 in US Software at day 400, of which
   $0.36 is the AI's price; the rest is human review. Price only moves buyers between labs.
4. **Three kinds of hour are mixed.** The market's unit, the "adopted task-hour", is at once a labour-hour handed to AI
   (its α part, autonomous tokens) and a person's hour working with AI (its 1 − α part, chat tokens, saving 0.3 h), and
   the same 1 − α part also counts as supervising hours that direct more agents. The internal agents' tokens per
   work-hour (workTypes `TOKENS_PER_WORK_HOUR`, 200k / 40k) and the market's (serving `TOKENS.autonomous`, 375k / 62k)
   differ for the same thing; both came from per-developer-day usage read as one-hour tasks (research/20 §D2). The
   Products card's "Work sold" adds work-hours and seat (usage) hours.
5. **Seats jump**: a seller under 39% share sells seats at ≈ 2.6 × serving cost (your Enterprise seats $1.2 a month at
   day 400); at 39% the price jumps to the $27.5 cap.

## Decisions (designer, 2026-11-29)

| # | Decision |
|---|---|
| V1 | **Three units, never mixed**: an H100e-hour of compute; a person-hour of use; a work-hour (labour-equivalent). They convert only through two named ratios: **leverage** L (work-hours per person-hour) and **compute per work-hour**. |
| V2 | **One person-hour drives many model-hours at once**: parallel sessions, and models orchestrating models. Leverage rises with capability; all use drifts toward agent-like. |
| V3 | **No ladder.** Each buyer belongs to one market: consumers → Chat, small firms → API, large firms → Enterprise, vetted buyers → Vetted. A buyer never falls back to a lower product. The market sizes are rough estimates; no part of large firms is moved to API. |
| V4 (D1) | **Going-rate prices, no equilibrium.** A model's price per work-hour is the going rate for the hours it does: at each level, rival labs' serving cost of their cheapest model able to do it × a standard markup. Your own cost never sets your price (only a floor just above it). Two earlier rules were prototyped and dropped (P0a: a buyer-side price scale per band; P0b: a best-price search), see "Prototypes". |
| V4b | **No bands.** A sector's hours are spread by the level they need on one continuous curve around the median professional; an hour's value rises with its level; a model does every hour at or below its level. |
| V4c | **Buyers choose a product by its whole offer**: the value of all the hours its lineup does minus what they pay, against the other products and doing it all by hand; inside the chosen product each hour goes to its cheapest model able to do it. |
| V5 (D2) | **Rebuild sector demand and job losses on work-hours** (not only the market). |
| V6 (D3) | **Internal research agents read the same tokens-per-work-hour table**, landed with the Stage 1 re-measure. |
| V7 (D4) | **Business pays for usage only, per work-hour.** No business seats. |
| V8 | **Chat keeps plans**, clear to the player in three lines: your free tier wins users (each costs compute and pays nothing, but brings usage data and is a possible subscriber); some users subscribe; subscribers pay a flat monthly price, with usage limits keeping each cheaper to serve than they pay. |
| V9 (Q1) | **The paid share depends on how much better your paid model is than your free one** (and on your price vs other apps'). |
| V10 (Q2) | **Usage limits are automatic** (no new control): a subscriber's allowance is the compute that keeps their serving cost at a set share of the price [R1]; free users get a smaller fixed allowance. "Subscribers at their limit" is a readout. |
| V11 | **The player's controls do not change.** Readouts change only to say the right unit. |

## What "works" means (the checks)

Rules, checked on constructed cases and the fixtures; the build is not done until all pass.

1. A pure cost cut (same model, cheaper to serve) never lowers your profit once prices settle; the same model dearer to
   serve never raises it. (Follows when your price is your best response to a demand that does not depend on your cost:
   at a lower cost you could always repeat the old price.)
2. A better model at the same cost never lowers your long-run profit, unless it takes buyers from your own products, and
   then the preview says so.
3. Easy hours, which tiny models do, sell near those models' cost (cheap tiers win them); a better model reaches harder
   hours and so gets more customers and a higher price; a clear leader takes most buyers at a moderate price, not the
   work's value; your own cost is only a floor.
4. Every quantity is in one of the three units; conversions only through L and compute per work-hour (a units check over
   the market, sector and internal code).
5. AI work never exceeds the work there is, and spend on it never exceeds its value.
6. As capability rises, use and spend grow, and tokens grow faster than people's hours (shape, not a fitted number).
7. A preview equals what then happens over its year, buyers moving included.

## The model

### Units and the conversions (as built, B4b)

- **Compute per work-hour** (business): tokens per work-hour × FLOP per token ÷ throughput, on `BUSINESS_TOKENS`
  (data/v2/serving.ts): the sourced coding-agent developer-day (22.1M cache reads, 1.228M uncached input, 125k output;
  research/MARKET-V4-sources.md §1a) ÷ D = 2 work-hours per developer-day, × (frontier h50 now ÷ frontier h50 at the
  profile's date, Nov 2026)^0.5 on the continuous reference frontier (worldfx/serving.ts `tokenGrowth`, npc/reference.ts
  `refGAt`: smooth, no steps at releases). Output tokens × the model's reasoning factor τ. Cache reads cost (and so are
  priced at) 0.1 × an uncached input token. All billed tokens count; product tools add no tokens to a business work-hour
  (the profile is already agentic; they keep their quality effects). `workComputeHours`, `billedTokensPerWorkHour`.
- **Internal research agents keep their own table** (workTypes `INTERNAL_TOKENS_PER_WORK_HOUR`, 200k / 40k; departments/
  workfit.ts `computeHoursPerWorkHour`), so AI staff per H100e and Stage 1 do not move. V6 (one shared table) is not done:
  the two tables are named for what reads them.
- **Review per work-hour**: λ = 1 ÷ (check-in ÷ h80 + review × (1 − a) + floor) work-hours one person-hour directs
  (workfit `lambdaOf`, AGENT_WORK); a buyer pays wage ÷ λ of review on top of each AI work-hour's price. Leverage (work-hours
  per person-hour of use) is gone: `leverageOf`, the attended leverage cap and person-hours as a demand input are deleted.
- **Person-hours of use** (W, h; use.ts `personHoursOf`) stay for readouts (World › Sectors, A2a) and Chat only; "work per
  hour of use" is a readout (AI work-hours ÷ hours of use).
- **The market's $ per H100e-hour** (worldfx/serving.ts `serveDollarsPerHour`): cloud price on the R11 TCO path,
  MARKET.cloudMult 1.6 × $14k per H100e-year × 0.8^(t − 2025.5) ÷ 8766 ($2.56 at mid-2025, −20% a year), for every serving
  cost the market reads (offers, going rates, plan costs, product cards). The compute market's spot rental
  (s.market.rental, $2.02 → 0.65 → 0.25 → 0.11 in steps) still sets the player's real compute costs and finance.

### Demand (V5, as built B4b)

Per sector × region (worldfx/use.ts, mix.ts `sectorWork`, sectors.ts):

- **Target share of the work AI does**: A* = Σ_i share_i × cap_i × (1 − R) × u_i × c_r ≈ F × K × (1 − R), with
  cap_i = provider i's coverage (its best tiers bought; PHYS robot-bound) × its cost gate K_i = σ(ln(wage ÷ (price +
  wage ÷ λ)) ÷ 0.7) over its customers' tier mix, R friction / policy / incidents / certification, c_r the region's
  adoption scale (US 1) and u_i its autonomy.
- **Attended use** (the new home of the US human-in-the-loop law and the no-drop-in policy, which capped α at 0.5 before
  B2): u_i = ATTENDED_AI_SHARE = 0.5 for a product with the no-drop-in usage policy, and for every offer in the US while
  the human-in-the-loop law holds; else 1. So AI does at most half of the covered work there. Agent mode does not
  change demand through attendance (B2 also counted "no Agent mode" as attended; the brief named only the law and the
  policy, and with it the start target halves). Since B4c Agent mode is an ordinary harness: a horizon ×1.5 on all work (data/v2/tools.ts,
  sourced on the logit of its benchmark gains), no gate, and its +0.3 incident affordances.
- **A**, a Bass stock toward A* at the sector's p, q × ECON.bassFit × ECON.aiWorkSpeed, with the AGENCY and Mansfield terms
  and decay 0.5/yr above A*; it starts at A*(0) (sectors.ts `initSectorStart`, after the start's customer stocks), so the
  start neither grows nor decays by construction. SectorDef.A0 and the start constants K_START / PCOST_START are gone.
- **AI work-hours** = A × E0 × 2000, split between providers by their parts of A* (share × coverage × gate × autonomy).
  Business demand reads no person-hours of use and no leverage. Work ≤ E0·2000 and A* ≤ 1 − R by construction.
- **Jobs**: E = E0·(1 − A)(1 + η·CR) as before; the binding limit is capability, cost, friction or diffusion (no attention).

### Markets and products (V3, V7)

Each sector × region's work splits into the API, Enterprise and Vetted markets by its buyers (small firms, large firms,
vetted buyers; sizes re-sourced in R1). One buyer choice per market, over the sellers who offer that product: no
fallback, so no buyers moving between your own products. Business is billed per work-hour (agent mode, API use and
enterprise use alike). A model on two products has a price on each.

### Work by level (V4b)

- Per sector, the level an hour needs (OOM vs the median professional) follows the existing coverage curve (logistic,
  spread 0.8 OOM): all of the sector's hours, including those no model can do yet.
- An hour's value rises with its level: v(ℓ) = the median hour's value × g^ℓ, g from wage spreads by occupation [R1;
  placeholder 1.3 per OOM; a sigmoid if the sources say so].
- A model does every hour at or below its level (× its odds of finishing a task that long).

### Buyers (V4c, as built B4b: by ratio)

- Per market (API / Enterprise / Vetted, B3), share ∝ brand × access × gain^β, β = BUY_BETA = 2 (worldfx/choice.ts
  `ratioChoice`); access is the static availability by region (mix.ts `access`: a US lab's closed model 0.05 in China, a
  Chinese one 0.05 in the US), a weight, not a share of buyers.
- gain = Σ over the levels the offer's lineup does (each level on its cheapest-cost capable tier, bought where its price is
  below the hour's value) of density × (v(ℓ) − price). An offer with zero gain gets zero share. "By hand" is not in the
  choice: A covers it.
- A provider is one nest: its weight reads its best offer's gain; its share splits among its offers ∝ gain^β (a second
  identical product adds no share). Customer stocks move toward the targets as before (CUSTOMER_TAU).
- The multi-homing reach stock (A8: fx.secReach, MULTI_HOMING, reachTargets) is deleted: the paper check found it double-
  counts the quality ratio, and nothing else read it. The attention term and BUY_THETA are gone.

### Prices (V4)

- Each closed seller's model: price per work-hour = the mean, over the hours it does (above its lineup's next cheaper
  capable model, up to its level), of the going rate there: the median, over the other labs able to do that hour, of
  their cheapest capable model's serving cost, × the standard markup M [R1: lab gross margins; placeholder 2.5]. Where no
  other lab can do the hour, the cost of the closest rival model. Floor: own cost × 1.05. Capped at the hour's value.
- Win share: a lower markup (a stated fraction of M's margin).
- Open-weight hosts: cost × 1.2.
- No equilibrium, no iteration, no margin stocks, no starting seeds: a new model has its price the day it appears; the
  going rate is recomputed daily (cheap), and each list price moves toward it over about a month [D], so a rival's
  release does not jump its neighbours' prices (P0c: +72% / −23% one-day jumps without it). The target never reads the
  seller's own cost, so smoothing keeps the invariants.
- Rivals and NPC labs: the same rule on their own models, sized and priced by the same compute chain (closes OPEN.md's
  NPC sized-vs-priced item).
- B4b: every serving cost here is at the market's smooth $ per H100e-hour (cloud price on the TCO path, see "Units"), on
  the business token profile; GOING_MARKUP stays 1.6, so the start leader's frontier list price is ≈ 1.27 × B4's (≈ $11.5 per
  M output tokens against the real $8–10).
- Paper check (day-400 US Software, `C:/tmp/mkt-probe/paper2.mjs`): your main model at half the cost keeps its $0.366
  price, profit +44%; at double the cost −87%; better (11.3% → 16.8% of hours) price $0.440, share 4.7% → 23.8%, profit
  11×; a clear lead (25%) 86% share at $0.571 (70% margin).

### Prototypes (dropped rules, for the record)

- P0a, μ_b = κ × value × band difficulty: a pure cost cut still lost profit (one model price blended over bands of
  different price sensitivity) and easy work stayed at 3–13× cost; new flagships seeded from cheap tiers crashed prices.
- P0b, best-price search with buyers comparing price per work done as a ratio: invariants held, but buyers' per-task
  re-shopping across all labs made frontier hours monopolies priced at ≈ 0.75 × value (business revenue 4–12×) and the
  search cost 2.5–3 s a day. Kept from it: no separate fit bonus, the by-hand option.
- **P0c, this design (branch proto3-p0c 09c4965c, reference only, not merged): passed.** Day 400, business profit change
  after 120 days: same model at half the cost +0.03 $B/yr, at double −0.02, better at the same cost +0.48 (main price
  $0.380 → $0.446, target share 8.3% → 22.9%); paper prices reproduced; cheap tiers win 100% of the easiest tenth of AI
  hours at ≈ 2× (students) and 3–6× (minis) cost; 43 ms a day as master. Open: the price jumps (smoothing above); each
  US buyer reaches ≈ half the labs, which caps a leader's share (46% vs 86% on paper; R1 checks real multi-homing);
  revenue still low (business $1.26B at day 400): the volume side (B1–B2) is what sets it.

### Chat (V8–V10)

- Users choose an app by its free tier (model quality, brand, access, tools); free users cost compute and pay nothing;
  their traffic is usage data under your usage policy; they are served last when compute is short.
- Paid share target rises with the gap between your paid and free models and falls with your price above the going price.
- One flat plan per app, priced by competition up to what people pay [R1].
- Usage per user grows with what the models can do (leverage, agent-like use); each plan's limit caps a subscriber's
  serving cost at a set share of the price, free users at a smaller allowance; use above the limit is not served.
  Readout: subscribers at their limit.

### Previews and readouts (V11)

- An edit's preview shows the year ahead including buyers moving toward their new targets (each customer stock moves on
  an exponential, so the year is exact without simulating).
- Business cards: work done (work-hours a year), price per work-hour, compute; Chat: users, subscribers, plan price, at
  their limit. Every term has its tooltip; no card adds unlike hours.

## Research (R1, primary sources only)

Per item the value, its source (paper, official docs, filing) and the date it holds:

- Tokens per person-hour of use: consumer chat, enterprise knowledge work, coding agents (2025–26).
- Leverage: time saved per hour of assisted use; work-hours per developer-hour with agents; orchestration's token overhead.
- Price of a fixed capability over time; frontier price per token across generations; open-weights hosting prices.
- Lab gross margins on serving.
- Consumer plans: prices, tiers, usage limits and how they changed; paid share of weekly users.
- Buyer market sizes: employment shares of small firms, large organisations (large firms and all government) and vetted buyers (trusted, security-regulated organisations; B3 row).
- Value of an hour by level: wage spreads within occupations (percentiles), to set how an hour's value rises with the
  level it needs.
- Multi-homing: how many AI labs / models a firm uses, and how vendor shares spread against capability gaps.

## Changes elsewhere (what moves)

- Outside world: sector A, α, seats stock and job losses re-derived from work-hours; unemployment and the automation
  measure re-checked with the designer (calibrated 2026-11-28).
- Internal research: AI staff per H100e from the shared table; Stage 1 re-measured (OPEN.md Stage 1 follow-up).
- Finance: revenue path; the money-loop items in OPEN.md re-measured, not tuned.
- Saves break (no migration).

## Settled after R1 (designer, 2026-11-29)

- **Rough numbers are enough**: get the feel and roughly the right magnitudes; no exact fitting of every number.
- **Markup**: set so the start leader's frontier price per token is roughly the real leader's mid-2025 list price (o3 /
  GPT-5 $1.25–2 in, $8–10 out per M), ≈ 1.6–2 × the game's own serving cost then ($1.13 / $5.66 per M for Agent-1-1.0 at
  $2.02 per H100e-hour). Not from reported gross margins (measured on labs' own cheaper compute). Whether the game's
  serving cost is too high (decode utilisation 0.07) is a separate, later check.
- **Leverage**: the existing agent formula is the one conversion, L = 1 / (check-in ÷ h80 + review × (1 − a) + floor) − 1
  (B2 review: not × a; ≈ 0.33 work-hours per person-hour at 2025 horizons, inside the measured assisted range; rises toward 1 ÷ floor − 1 = 49 as
  horizons grow; orchestration is the same effect). Constants are design values judged by shape: tokens and spend grow
  far faster than people's hours. Re-check whether the cap binds too early in fast timelines.
- **Value by level**: ×1.31 per OOM in Software from BLS 90/10 wage ratios mapped percentile to percentile (±1.76 OOM is
  the 10th–90th percentile of the level curve); per sector from its occupations' ratios.

## Calibration (minimal, B4b; designer: "choose something reasonable that works")

Each value [D], one knob per job, no exact fitting. Measured on one tl-central RefBot game (seed 2027, 1,500 days).

| Value | Where | Reason |
|---|---|---|
| D = 2 work-hours per developer-day | BUSINESS_TOKENS.workHoursPerDevDay | no source publishes active hours; the paper check's middle of 1–4 |
| e = 0.5, profile date 2026.83 | BUSINESS_TOKENS.growthExp, profileYear | work gets more agentic as horizons grow, less than in proportion; tokens a day ×8.5 over 2026 (A2c ×4.6–20) |
| cache reads 0.1 × uncached input | BUSINESS_TOKENS.cacheReadCost | the providers' cache-read price is 0.1 × input (Sonnet 4.6 $0.30 vs $3 per M) |
| β = 2 | BUY_BETA | the paper check's middle; shares follow gain ratios early and late alike |
| A starts at A*(0) | sectors.ts initSectorStart | A0 (task-share fit) sat above A*, so A decayed at the start |
| speed × 30 on A's Bass p, q | ECON.aiWorkSpeed | A* rises ×4 over H1 2026; at 30 A lags it by about a month and the US share of work AI does is 1.86% at mid-2026 (survey 1.7–2.7%); 20 gives 1.73%, 10 gives 1.39%. The workers' stock W keeps bassFit alone |
| market $ per H100e-hour = 1.6 × the R11 TCO path | worldfx/serving.ts serveDollarsPerHour | smooth instead of the unsourced rental steps; cloud = 1.6 × owned TCO (R15), so the start stays near the $2.02 rental the markup was set at |
| CN 0.11, ROW 0.05 adoption scale | REGION_SCALE.adopt | US ≈ 2/3 of business AI spend (Anthropic billing ≈ 2/3 US 2025, 72% H1 2026 [UNVERIFIED]; Menlo US $8.4B of $12.5B): US 61% at mid-2026, 68% at mid-2028 (was 21% / 13%). Replaces the dead start-adoption scale A0 |
| ATTENDED_AI_SHARE 0.5 | data/v2/serving.ts | what α ≤ 0.5 meant: one autonomous hour per attended hour |

Results and failing rows (information, not tuned away):

- US share of work AI does at mid-2026 1.86% (band 1.7–2.7%) ✓; at mid-2027 6.6%, mid-2028 15.7%, end 25.3%.
- Business AI spend, world: $4.1B at the start (Menlo: $8.4B US enterprise LLM API, $12.5B foundation-model APIs, 2025:
  **low ×2–3 at the start**), $21.8B at mid-2026, $140B mid-2027, $422B mid-2028, $672B end. US share 65% / 61% / 64% /
  68% / 67% at the start / 2026 / 2027 / 2028 / end.
- US price per AI work-hour: $1.43 at the start, $2.22 at mid-2026 (**below the $3–6 developer-spend band until 2027**),
  $4.24 mid-2027, ≈ $5.7 from 2028 (the business tokens grow faster than the TCO path falls).
- **Start revenue run-rate $11.2B (F11 $12–15B: just under)**, Chat 72% (60–75% ✓).
- Token growth over 2026 ×8.5 (A2c ×4.6–20 ✓). Largest one-day list-price move in the game 6.5% (≤ 15% ✓).
- serving.ts S5 (start K > 0.5) passes now (K 0.50–0.51 on day 2 in US SOFT).
- Invariants (scripts/v2/_hours/better.ts, day-400 fixture, business profit Δ $B/yr at +120 d): same model at half the cost
  +0.88, at double −0.37, better (+0.3 OOM) at the same cost +1.22 with main price $2.70 → $3.19 and US SOFT target share
  0.067 → 0.156.

## Build plan (B1–B3)

One branch (`hours`), tasks in this order (B2 and B3 touch the same files), each a Sonnet subagent with its own cheap
check; the lead reviews between tasks.

**B1 Units** (small; no behaviour change outside the market's agent-hour cost):
- One home for the conversions: hours a year of a chip (8766) and of an FTE (2000), now duplicated in four places.
- One tokens-per-work-hour table: agent work = the internal agents' 200k uncached input / 40k output (so internal AI
  staff per H100e, and Stage 1, do not move); the market's 375k / 62k autonomous profile goes. The 30k / 8k profile
  stays only as consumer chat's tokens per person-hour of use.
- Helpers named by unit: compute-hours per work-hour (FLOP per token, reasoning factor, utilisation) and leverage
  (the agent formula moved out of the offer builder).
- Fix on the way: the Models / Agents "cost per hour of work" readout is a person-hour cost (relabel or compute per
  work-hour); usage data reads served tokens, not the chat profile for every channel.

**B2 Demand on work-hours** (sectors.ts, use.ts and their readers; code map §1):
- Person-hours of use = workers using AI (the W stock) × the share of their hours they use it × E0 × 2000.
- AI work-hours from a product = its buyers' person-hours × its leverage, at most its coverage of the sector's work;
  the whole-offer gain per work-hour counts price + supervision (wage ÷ L).
- The adoption share A, its stock and α go: the share of work AI does is AI work-hours ÷ the sector's work-hours
  (what job losses, the automation measure, GDP and control read). The US human-in-the-loop law becomes a cap on L.
- The agent ceiling becomes one rule: AI work-hours ≤ the sector's work demand H*; spend ≤ its value.
- Restate the targets and checks that assert on the old hours (code map "Checks"); report the no-player unemployment
  and AI-share paths before/after for the designer.

**B3 Markets** (mix.ts, revenue.ts, choice.ts):
- Each sector's work splits into the API, Enterprise and Vetted markets by firm size and government share (R1: Census
  SUSB, QCEW); no ladder.
- Business revenue = work-hours × price per work-hour; serving need = work-hours × compute-hours per work-hour ÷ 8766.
- Seats deleted everywhere (code map "Seats"); rationing and spill per work-hour, rivals billed at their own price for
  the hours they take.

B4–B7 get their plans after B3 lands.

## Tasks

Small, one concern each; own cheap check; no heavy runs without asking. Calibration in session with the designer.

| # | Task | Done when |
|---|---|---|
| P0 | Prototype V4–V4c on today's engine | **done 2026-11-29**: P0a, P0b dropped; P0c passed, adopted by the designer |
| R1 | Research above | **done**: research/MARKET-V4-sources.md; code map design/MARKET-V4-CODEMAP.md |
| B1 | Units (see "Build plan") | **done 2026-11-29**: old token tables gone; internal AI staff per H100e unchanged. Left out of B1 on purpose: usage data still reads the assisted-hour profile for every channel |
| B2 | Demand on work-hours (see "Build plan") | **done 2026-11-29**: person-hours P = W·h·E0·2000; per provider L = its tier mix's a·λ·gate; A* = Σ share·min(P·L, a·K·(1 − R)·H*) ÷ H0, A a Bass stock of AI work-hours split by those terms; α, adopted / assisted / supervising / agent-hours and agentCeilingOf gone; human-in-the-loop law, no-drop-in policy and no Agent mode cap L at AGENT_WORK.attended = 1; rule 5 by construction (checked: serving.ts B2, D1–D5). Review fix (lead): L = max(0, λ − 1) × gate, no × coverage. Left for C: A0 kept from the task-share fit (not refit), above A* at the start (US SOFT 4.0% vs 1.6%); weaker start models have λ < 1, so L = 0 and the player takes ≈ 78% of the start's AI work-hours (capacity-bound: free users and partner customers cut at the start); start revenue run-rate ≈ $35B (target $12–15B); seats still bill and serve on top of the work-hours until B3 |
| B3 | Markets without the ladder; business billed per work-hour; seats deleted (see "Build plan") | **done 2026-11-29**: each sector × region's work splits into API (small firms), Enterprise (large organisations) and Vetted (trusted, security-regulated organisations) by data/v2/market.ts buyerGroups, sizes from R1 §8 (SUSB 2022 large-firm share by NAICS sector where R1 has the row, else the finer SUSB rows of MARKET-sources §1; QCEW public share: education 75.6%, health 8.4%). **Definition (designer, 2026-11-29, B3b)**: Vetted buyers are organisations trusted with access to the most advanced models, trusted on how they use them and secure against leaks (banks and large financial firms, federal and health agencies, defence contractors, trusted cyber companies, national security); they are NOT all of government. Enterprise = large private firms (SUSB ≥ 500, regional scaling kept) + ALL government-run employment (p_s; public schools, state and local government and non-security agencies buy like large firms) minus the vetted part; Vetted = V_s (VETTED_SHARE [D], a share of the sector's employment: MIL 1.0, FIN 0.33, GOV 0.25, SCI 0.15, SOFT 0.05, MFG 0.05, HEALTH 0.03, ENGY 0.03, rest 0), capped by the region's large organisations except MIL; API = the rest. The old r_s (REGULATED_FRACTION) and the rule "the public share is vetted" are gone;  one choice per market over every rival's offer and the player's product of that channel (mix.ts GROUP_CHANNEL, choice.ts `sold`); no fallback, so a player without a Vetted product sells nothing to vetted buyers; seats gone (σ, SEATS, seat cost/margins/price, hphAs, seat readouts and targets A2c.seats.*); rationing and spill per work-hour within the market. Known: start revenue run-rate is about $11.7B after B3b (B3b measured it; target $12–15B); only the Vetted part (7.1% of US business work, all of MIL) is out of RefBot's reach (no Vetted product) |
| B4 | Prices: P0c's rule rebuilt cleanly, with smoothing and the start-anchored markup | **done 2026-11-29**: work by level in worldfx/levels.ts (the logistic of spread COVER.s on 128 cells, a tier's level COVER.s·logit(a), all hours incl. those no model does), v(ℓ) = wage × g_s^ℓ with g_s = (BLS 90/10 ratio)^(1 ÷ (2 × 1.76)) per sector (data/v2/market.ts WAGE_RATIO_90_10, R1 §7: Software 2.59 → 1.31; sectors with no R1 occupation 2.6 knowledge / 2.0 routine [D]); MARKET_BANDS, bands, bandMu, adequacy and the fit bonus gone. Buyers (worldfx/choice.ts): an offer is a seller's tiers on sale in the market (each player product its own); each level goes to its cheapest-cost capable tier and is bought where price < v(ℓ); a buyer's work per hour of the sector's human work w = min(att × L̄, Ḡ × M × room) (att = P ÷ H0, room = (1 − R) × the cognitive share; the demand expansion left out, it follows from the choice), spread pro rata over the bought levels [D]; gain = w ÷ M × Σ f·(v − p); logit with μ = BUY_THETA (0.02) × V and "all by hand" (gain 0). Prices (worldfx/prices.ts, per sector, region-independent): the density mean over the hours a tier does in its lineup of GOING_MARKUP × the lower median of the other labs' cheapest capable cost (none: their top tier's cost); floor cost × PRICE_FLOOR, cap v at the tier's level, Win share cost + ½ margin, open hosts × 1.2; the listed rate is the stock fx.going (sector × seller × tier) at PRICE_TAU, a new tier lists at its target. Gone: fx.priceM, nashTargets, SEED_MARKUP, initPrices, the sector priceFactor, the wage cap in revenue (billing at the list price), scripts/v2/_mk6. GOING_MARKUP 1.6: the day-0 player API main model in US Software lists at $1.81 in / $9.06 out per M (its going cost there is the rival frontier's, at its own cost). Fix on the way: the player's coverage (F and its capability side) is each product's top tier's by product part, not the hours-weighted mean over its cheap tiers. Checks (scripts/v2/_hours/better.ts, day 400, business profit Δ after 120 d): half the cost +0.036, double −0.031, better (+0.3 OOM) +0.105 with main price $0.285 → $0.319 and share 0.114 → 0.143; cheap tiers win 74–100% of the easiest tenth of AI hours at ×1.6–1.7 cost; no one-day price jump above 15% in 120 days; ticks 17–18% faster, newGame ≈ 2× faster. Known: start gains are small (attention-bound, 0.35–0.67 μ for the leader), so start target shares are flat (US small firms: wolderfield 29%, player 22%) and offers doing no work (λ < 1) tie with by hand and take customers; US AI share of work at day 365 1.0% (B3 2.0%), business spend $4B (B3 $18B); start revenue run-rate $17.0B (Chat 47%; target $12–15B, 60–75%); serving.ts S5 (start K > 0.5) fails at K 0.335 |
| B4b | The simpler business chain (designer-approved after the paper check, design/market-v4-diagrams.md second diagram) and a minimal calibration | **done 2026-11-29**: see "Units", "Demand", "Buyers" (as built) and "Calibration (minimal)". Gone: person-hours × leverage as demand, leverageOf / leverageMixOf / boughtLeverageOf, AGENT_WORK.attended, aiWorkTerms, H* (workDemandOf), the attention limit, surplusChoice and its choice sets, BUY_THETA, the multi-homing reach stock (fx.secReach, MULTI_HOMING, reachTargets), SectorDef.A0, K_START / PCOST_START, the tools' token multiplier on business work-hours. refGAt / refYear moved to npc/reference.ts. |
| B4c | Agent mode as an ordinary harness (designer 2026-11-29: an agent is capability and time horizon plus a harness) | **done 2026-11-29**: a horizon extender x1.5 on all work (data/v2/tools.ts: success logit change = beta ln m, beta 0.792; SpreadsheetBench o3 23.25 to agent 35.27 gives m 2.10, BrowseComp 51.5 to 68.9 gives 2.53 including a retrained model; the harness part is set by the coding harness's same-model logit change 0.30, m 1.46, rounded to 1.5 [D]), no dG, no gate, afford +0.3 kept. Gone: agentsGate, agentModeOn, agentGateH, AGENT_TASK_HOURS, productSiteTerms.minH, agentsReady's gate fields (agentsReady is now launchReady), Agent mode's NPC requirement, the Products gate row, RefBot's special routine (now one rule for every general tool) |
| B5 | Chat: free tier, paid share on the paid–free gap, automatic limits, growing use | the three lines hold on a constructed case |
| B6 | NPC sellers on the same chain | NPC serving ≤ capacity; size and price from one chain |
| B7 | Readouts and the year-long preview | rule 7; UI test and screenshots |
| T | The seven rules as checks (constructed cases + fixtures) | all pass |
| C | Calibration with the designer: revenue path 2025–27, margins, token growth, unemployment, Stage 1 | designer accepts |
| X | Cleanup: the mixed adopted hour, cost-anchored μ, ratio seed, seats, the ladder, duplicate token tables, "Work sold"; the 8760-hour years in compute and finance onto CHIP_HOURS_PER_YEAR; the FLOP-per-token formula repeated for non-agent profiles (worldfx/serving.ts h100eHoursPer, hphOf; production/data.ts); usage data from served tokens, not the chat profile (B1 notes); MARKET.md to archive; README and OPEN.md updated | nothing of the old market left in code or docs |
