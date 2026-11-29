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

### Units and the two ratios

- **Leverage** L(model, sector): work-hours AI adds per person-hour of use. One curve from chat help to agent swarms,
  on today's agent-work shape: λ = 1 ÷ (check-in ÷ h80 + review × (1 − a) + floor) work-hours one person-hour keeps
  running, L = max(0, λ − 1) (the person gives up their own hour to direct it; B2 review, lead 2026-11-29: coverage a
  enters only the capability side of the demand, not L), h80 the model's 80% horizon. A short horizon gives L < 1 (help on the person's own work: it replaces the
  "assisted" kind); a long one lets one person run many sessions, L ≫ 1. Orchestration is the same effect: the check-ins
  a model handles itself stop costing the person, so L rises with capability, at a token overhead per work-hour [R1].
  Fitted at two sourced points [R1]: the measured time saved per hour of assisted use, and heavy agentic coding.
- **Compute per work-hour**: tokens per work-hour (one table, by work type) × the model's reasoning-token factor × FLOP
  per token ÷ throughput. Read by the market, the internal research agents (V6) and the NPC labs. Usage measured per
  person (per developer-day, per user-day) is divided by L at its date, never read as work-hours.
- So one person-hour of use costs L × compute per work-hour: many compute-hours at once when L is large.

### Demand (V5)

Per sector × region:

- **Person-hours of use**: workers who use AI at work (today's W stock) × the share of their hours they use it.
- **AI work-hours** = min(person-hours × L, the work the models can do: coverage × the sector's work demand H*), and
  only where the buyer gains: the buyer's cost per work-hour = price + supervision (wage ÷ L) against doing it by hand
  at the wage (the outside option, in the same choice as the sellers). As L rises the AI's price starts to matter.
- Adoption speed stays a diffusion stock (frictions), on work-hours.
- **Jobs**: displacement reads AI work-hours ÷ the sector's work-hours (the substitution share α as a separate input goes);
  demand expansion (η) as today.
- Workers' AI use through their own consumer apps stays in Chat (today's work share of consumer use), not billed to firms.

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

### Buyers (V4c)

- Per market, a buyer's gain from a product = Σ over the hours its lineup does of (value − price), each hour on the
  product's cheapest model able to do it; hours no model of it does are done by hand (gain 0).
- Shares: a logit over the products' gains and "all by hand" (gain 0), with brand and access as today; its scale is
  θ × the median hour's value, one constant setting how strongly buyers follow the best offer, calibrated to how shares
  spread against capability gaps [R1: enterprise share data]. Customer stocks move toward these targets slowly, as now.
- Supervision (wage ÷ leverage per work-hour) joins the buyer's cost with the units rebuild (B1–B2).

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
- Buyer market sizes: employment shares of small firms, large firms and vetted buyers (government, defence, regulated).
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
| B3 | Markets without the ladder; business billed per work-hour; seats deleted (see "Build plan") | **done 2026-11-29**: each sector × region's work splits into API (small firms), Enterprise (large firms) and Vetted (government, defence, regulated large firms) by data/v2/market.ts buyerGroups, sizes from R1 §8 (SUSB 2022 large-firm share by NAICS sector where R1 has the row, else the finer SUSB rows of MARKET-sources §1; QCEW public share: education 75.6%, health 8.4%; the old Education rule is gone, so public schools are vetted); r_s stays [D]; one choice per market over every rival's offer and the player's product of that channel (mix.ts GROUP_CHANNEL, choice.ts `sold`); no fallback, so a player without a Vetted product sells nothing to vetted buyers; seats gone (σ, SEATS, seat cost/margins/price, hphAs, seat readouts and targets A2c.seats.*); rationing and spill per work-hour within the market. Known: start revenue run-rate $32.5B (target $12–15B), EDU/GOV/MIL are vetted-only so RefBot (no Vetted product) sells there nothing |
| B4 | Prices: P0c's rule rebuilt cleanly, with smoothing and the start-anchored markup | **done 2026-11-29**: work by level in worldfx/levels.ts (the logistic of spread COVER.s on 128 cells, a tier's level COVER.s·logit(a), all hours incl. those no model does), v(ℓ) = wage × g_s^ℓ with g_s = (BLS 90/10 ratio)^(1 ÷ (2 × 1.76)) per sector (data/v2/market.ts WAGE_RATIO_90_10, R1 §7: Software 2.59 → 1.31; sectors with no R1 occupation 2.6 knowledge / 2.0 routine [D]); MARKET_BANDS, bands, bandMu, adequacy and the fit bonus gone. Buyers (worldfx/choice.ts): an offer is a seller's tiers on sale in the market (each player product its own); each level goes to its cheapest-cost capable tier and is bought where price < v(ℓ); a buyer's work per hour of the sector's human work w = min(att × L̄, Ḡ × M × room) (att = P ÷ H0, room = (1 − R) × the cognitive share; the demand expansion left out, it follows from the choice), spread pro rata over the bought levels [D]; gain = w ÷ M × Σ f·(v − p); logit with μ = BUY_THETA (0.02) × V and "all by hand" (gain 0). Prices (worldfx/prices.ts, per sector, region-independent): the density mean over the hours a tier does in its lineup of GOING_MARKUP × the lower median of the other labs' cheapest capable cost (none: their top tier's cost); floor cost × PRICE_FLOOR, cap v at the tier's level, Win share cost + ½ margin, open hosts × 1.2; the listed rate is the stock fx.going (sector × seller × tier) at PRICE_TAU, a new tier lists at its target. Gone: fx.priceM, nashTargets, SEED_MARKUP, initPrices, the sector priceFactor, the wage cap in revenue (billing at the list price), scripts/v2/_mk6. GOING_MARKUP 1.6: the day-0 player API main model in US Software lists at $1.81 in / $9.06 out per M (its going cost there is the rival frontier's, at its own cost). Fix on the way: the player's coverage (F and its capability side) is each product's top tier's by product part, not the hours-weighted mean over its cheap tiers. Checks (scripts/v2/_hours/better.ts, day 400, business profit Δ after 120 d): half the cost +0.036, double −0.031, better (+0.3 OOM) +0.105 with main price $0.285 → $0.319 and share 0.114 → 0.143; cheap tiers win 74–100% of the easiest tenth of AI hours at ×1.6–1.7 cost; no one-day price jump above 15% in 120 days; ticks 17–18% faster, newGame ≈ 2× faster. Known: start gains are small (attention-bound, 0.35–0.67 μ for the leader), so start target shares are flat (US small firms: wolderfield 29%, player 22%) and offers doing no work (λ < 1) tie with by hand and take customers; US AI share of work at day 365 1.0% (B3 2.0%), business spend $4B (B3 $18B); start revenue run-rate $17.0B (Chat 47%; target $12–15B, 60–75%); serving.ts S5 (start K > 0.5) fails at K 0.335 |
| B5 | Chat: free tier, paid share on the paid–free gap, automatic limits, growing use | the three lines hold on a constructed case |
| B6 | NPC sellers on the same chain | NPC serving ≤ capacity; size and price from one chain |
| B7 | Readouts and the year-long preview | rule 7; UI test and screenshots |
| T | The seven rules as checks (constructed cases + fixtures) | all pass |
| C | Calibration with the designer: revenue path 2025–27, margins, token growth, unemployment, Stage 1 | designer accepts |
| X | Cleanup: the mixed adopted hour, cost-anchored μ, ratio seed, seats, the ladder, duplicate token tables, "Work sold"; the 8760-hour years in compute and finance onto CHIP_HOURS_PER_YEAR; the FLOP-per-token formula repeated for non-agent profiles (worldfx/serving.ts h100eHoursPer, hphOf; production/data.ts); usage data from served tokens, not the chat profile (B1 notes); MARKET.md to archive; README and OPEN.md updated | nothing of the old market left in code or docs |
