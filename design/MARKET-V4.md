# Market v4: hours, demand and prices (draft, 2026-11-29)

Status: **adopted by the designer 2026-11-29 (P0c prototype passed); build next.** It replaces [archive/MARKET.md](archive/MARKET.md), which the designer does not trust; nothing here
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
| V12 (2026-11-30) | **"A customer is a customer": one queue.** A seller short of serving compute serves every hour it is asked for in one order, by revenue per H100e: each model's hours in each market of each product, Chat's paying users, free users last (they pay nothing). Buyers who arrive because a rival was full are ordinary buyers of the receiving product's models, at its price, ranked with everyone else (no spill class, no priority); over time they move into the receiver's customer stock. The same rule for the NPC labs. No "overflow" on screen. |
| V13 (2026-11-30) | **Each market keeps its own work.** A seller's work in a sector is computed per buyer market (small firms → API, large organisations → Enterprise, vetted buyers → Vetted), each from that market's own weight, customer stock and the selling product's own coverage, so a change to one product cannot move another market's hours. The outside world (A, AI work-hours, jobs) reads the sum. |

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

### Demand (V5, as built B4b; per buyer market since V13; one store since task S)

Per sector × region and per buyer market of it (V13, 2026-11-30), business AI work is **one store** (task S, designer
2026-12-01 after the paper check C:/tmp/store/paper.mjs, all 15 checks passing): per market × seller × tier, the
work-hours a year that tier does there, W (SectorState.work; worldfx/adoption.ts, mix.ts `marketOf` / `movedStores`).
Every term below is the market's own; the sector's A, A*, F and K are the markets' weighted by their sizes w_g (AI
work-hours summed).

- **Levels** ("Work by level" below): an hour of the sector's cognitive work needs a level ℓ (OOM against the median
  professional) on the coverage curve's logistic; a tier does every hour up to its level COVER.s·logit(a). Each seller's
  tiers its buyers buy are **steps** up the levels (mix.ts `stairsOf`, cheapest serving cost first): each level goes to the
  seller's cheapest tier able to do it, so step e serves (L[e − 1], L[e]].
- **The daily target T** of a tier: its seller's buyer share (today's ratio choice, unchanged; where a full seller turns
  buyers away, the share on served hours, "Serving" below) × the market's work-hours × room × the tier's cost gate
  K = σ(ln(wage ÷ (price + wage ÷ λ)) ÷ 0.7) × its autonomy u × the level mass it serves, room = (1 − R) × c_r (R
  friction / policy / incidents / certification, c_r the region's adoption scale, US 1). A seller that cannot do a level
  gets none of it: its buyers' part of that level stays by hand. The robot-bound physical part of the work adds room × the
  PHYS gate of the buyers' choice × the seller's mean K × u over its steps, spread over its tiers as its cognitive target
  is. `perShare` (MarketMix) is T at a buyer share of 1; T = share × perShare. The market's A* = Σ T ÷ its work-hours ≈
  F × K × (1 − R) (for one-tier sellers exactly Σ share × coverage × gate × room × u; serving.ts D5).
- **Attended use** (the US human-in-the-loop law and the no-drop-in policy): u = ATTENDED_AI_SHARE = 0.5 for a product
  with the no-drop-in usage policy, and for every offer in the US while the law holds; else 1. Agent mode is an ordinary
  harness (B4c): a horizon ×1.5 on all work, no gate.
- **Movement**: every store moves toward its target at **one speed**, dW = (T − W) × dt ÷ TAU_WORK (TAU_WORK = 0.4 years,
  "Calibration"), moved daily by the revenue system with Chat's stocks and the list prices (mix.ts `advanceStocks`). One
  linear speed is what keeps the market's AI work within the work there is while buyers move: Σ W is a mix of its old sum
  and Σ T, never more (queueRules Q7). So a rival's release takes a seller's work gradually (Q5), a better model's gain is
  gradual (Q8), and a model that only reaches harder work starts there at 0 and grows (Q4).
- **Routing inside a lab**: when a seller's lineup changes (a model added, removed or swapped, a tier's level moved), the
  work its steps did moves at once to its step now serving those levels, by level mass (adoption.ts `routeWork`, on every
  read of the market: the next-day preview sees it). No buyer moves; work on levels it can no longer do is dropped
  (a seller with no offer left in a market: all of it). Nothing is double counted (Q6). This replaces the per-level split
  of task L, under which a seller newly able to do levels other sellers did took its buyers' part of them at once.
- **What reads it**: a market's AI share of its work-hours = Σ W ÷ (w_g × E0 × 2000); the sector's A = Σ of its stores ÷
  E0 × 2000 (`aiShareOf`). Jobs and unemployment, the automation share, GDP, control and the readouts read A as before. A
  seller's offer readouts (gate, buyer's cost, autonomy, price per work-hour: what K, jobs and the Mansfield term read) are
  those of the tiers its work is done on (`workedOffers`; with none yet, its buyers' tier mix). A seller's share of a
  market (MarketMix.share: what the customers' numbers are weighted by and the "share of buyers" readouts show) is its
  share of the market's AI work; the product card's target is its share of the targets. Serving reads the stores' work
  ("Serving: one queue", unchanged).
- **Start**: every store at its target (sectors.ts `initSectorStart` / `settleAiWork`), so the start neither grows nor
  decays by construction. Size: in the tl-central RefBot game every one of the 98 markets holds 7 sellers and 35–44 tier
  entries (median 35 at mid-2026, 43 from 2028; the NPC labs' lineups are long), about 2.0–2.5 KB of JSON a market, ≈ 240
  KB a save.
- **Gone** (task S): the business customer-share stock per market (fx.cust; Chat keeps its user stock, fx.chatShare, and
  its paid shares), the adoption groups (SectorState.cohorts, COHORT_TOL, `stepCohorts`, `meanCohorts`, the stranded work
  above a fallen frontier), the Bass / Mansfield / AGENCY speed of business AI work (`adoptStep`, ECON.aiWorkSpeed, the
  per-market q factor) and CUSTOMER_TAU for business markets, and the fresh daily re-split of a market's work between
  sellers. The Bass p, q (× ECON.bassFit), the AGENCY q factor and Mansfield's term stay for the workers who use AI at work
  (the stock W, person-hours of use: readouts and Chat; sectors.ts `bassOf`).
- **Jobs**: E = E0·(1 − A)(1 + η·CR) as before; the binding limit is capability, cost, friction or diffusion (no attention).

### Markets and products (V3, V7)

Each sector × region's work splits into the API, Enterprise and Vetted markets by its buyers (small firms, large firms,
vetted buyers; sizes re-sourced in R1). One buyer choice per market, over the sellers who offer that product: no
fallback, so no buyers moving between your own products. Business is billed per work-hour (agent mode, API use and
enterprise use alike). A model on two products has a price on each.

**Each market keeps its own work (V13, 2026-11-30).** Before, the sector's AI work was one pool and the player's share of
it was split between its products by their current targets, so a better Enterprise offer took hours from API, whose
small-firm buyers cannot buy Enterprise (day-622 save: US Software's API hours 0.220B → 0.077B while the small firms' own
target was unchanged). Now each market has its own store of AI work (SectorState.work, "Demand"; task S, which replaced
task Q's customer stock per market and task L's groups by level), its own choice, and each seller's offer to it (other labs sell one offer everywhere; the player's is its
product of that market's channel, MK-5b the hours-weighted mix of the tiers its buyers buy). Nothing in a market reads
another's: a better Enterprise model leaves every seller's work-hours in the small firms' market unchanged
(scripts/v2/queueRules.ts Q3). Readers that want the sector read the markets' sums (SectorMix share, target, work, A*).
Certification's friction cut stays sector-wide (frictionOf), weighted by the share of the sector's buyers on a certified
product (mix.ts `playerCustomerParts`). A full rival's room is one pool of compute for all its markets, so the buyers it
sends to the player's API can change when Enterprise changes (they are ordinary buyers, below).

### Serving: one queue (V12, 2026-11-30)

worldfx/revenue.ts. **"A customer is a customer."** A seller short of serving compute serves every hour it is asked for
in one order, by what it earns per H100e (`serveQueue`): each model's hours in each sector × region of each product,
Chat's paying users per region, free users last (rank 0). Items within 1% of each other's rank share what is left pro
rata. The player's products share one queue on the products' compute (Auto; manual: each product's share of the pool,
served in the same order); spare compute is spread over the products by need, as before.

- **Buyers from full rivals are ordinary buyers.** The other sellers are served first (`sellerServing`: each lab's queue
  over its models' hours and its subscribers, capacity = online compute × the reference serving share, B6). What a full
  lab turns away re-runs its market's choice without it and without every seller with no room; the player's product of
  that market takes its share as buyers of its own (its models by its buyers' tier mix there, at its prices) and they join
  its queue with everyone else; a rival with room takes its share up to that room (the excess to the destinations that
  took theirs in full, else no AI); open weights take all (many hosts). A rival's room is what its paying buyers leave of
  its compute (its free users come after incoming paying buyers).
- **The rest is turned away.** What the player's queue does not serve (its own buyers and those who came from rivals
  alike) re-runs its market's choice without the product and without the sellers with no room left: rivals with room, open
  weights, else no AI. Chat's turned-away subscribers go to the other apps with room by user share; free users are
  rate-limited (no spillover, no share loss).
- **Buyers stay as far as they are served** (M4): a store's target is read at the buyer shares on served hours, per market
  (revenue.ts `servedTargets`): the player's share is at most the share its served work is (its work × its served share
  there × (served + spare) ÷ served ÷ its work at a share of 1), the released share to the sellers that took its buyers; a
  full rival's at most its work × its served share ÷ its work at a share of 1, released to those that took its buyers (the
  player's product by the part its queue served). Chat's user stock the same on served subscribers. (Task S: the
  business customer stocks these targets used to move are gone; the stores move toward the targets at these shares.)
- **One booking per seller.** A product's hours, revenue and demand are its buyers', whoever they came from. The other
  sellers' market revenue is booked once, as served (fx.servedRev: own buyers served + buyers taken, at their own prices;
  rival finance reads it through `labMarketRevenue`). Gone: the separate spill booking (fx.spillRev, the products'
  `spillIn`, the "room = spare compute only" path, "Taken by your other products"), fx.cutRev, `sellerCaps`,
  `servingSplit` and its product-average ranking (`rpH`), flat rationing within a product.
- **Why** (day-622 save, previewing Aedile-1.0 as Enterprise's main model): the product-average ranking put Enterprise
  (average $19.6K per H100e-year with the big model) below Chat and API, every model of Enterprise was then cut by the
  same fraction (its cheap models earning $82–174K per H100e-year with the big one earning $16K), and the rivals'
  turned-away buyers ($3–4B per product) were booked only into spare compute. The preview said −$15.0B revenue the next
  day and −$14.3B profit over the year. As built (task Q): −$1.0B the next day (the market's work was then one stock split
  by coverage), +$4.75B revenue and +$2.45B profit over the year; since task L (adoption by level) +$2.4B the next day
  (Aedile-1.0 sits below the rivals' frontier, so it adds no new levels; it takes its buyers' part of levels other sellers
  did) and +$5.2B revenue, +$3.3B profit over the year (on the save with each market's groups seeded from its A).
- **Checks**: scripts/v2/queueRules.ts (quick, no sim): Q1 the queue's order and the day-622 shape at any model or pool size;
  Q2 compute-short day 400, adding a big low-margin model / swapping in a better one never lowers the next-day earnings;
  Q3 a better Enterprise model leaves the small firms' market's work and targets unchanged; Q4 a model reaching above every
  seller leaves every market's work-hours and the seller's old models' hours unchanged the next day, settled and
  mid-adoption, and its work grows from zero at the store's speed; task S: Q5 a rival's release takes work gradually, Q6 a
  removed model's work moves at once to the tier now serving its levels, none lost, Q7 Σ W stays within the work there is
  in a switch, Q8 a better model's gain is gradual.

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
  identical product adds no share). The stores move toward the targets at TAU_WORK ("Demand").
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
- Rivals and NPC labs: the same rule on their own models, sized and priced by the same compute chain (B6, built): an NPC
  model's training FLOP is the reference frontier's base run at the date the reference reaches its capability, anchored on
  the player's start model (npc/lab.ts `npcModelFlop`), so its serving cost per token comes from its size by the player's
  chain and a lab's own compute no longer sizes it; the lab's compute sets its lag and its serving capacity (below).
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

### Chat (V8–V10, as built B5)

What the player reads, in three lines (Products › Chat card; glossary freeTier, paidShare, goingPrice, usageLimit, wtp):

1. **Your free tier wins users.** Each free user costs compute and pays nothing, but brings usage data and is a possible subscriber.
2. **Some users subscribe**: more when your paid model is clearly better than your free one, fewer when your price is above other apps'.
3. **Subscribers pay a flat monthly price**, and usage limits keep each one cheaper to serve than they pay.

How it works:

- **Users choose an app by ratio**, as business buyers choose a lab: share ∝ brand × access × q^β, q the coverage of consumer chat of the app's FREE-tier model (the share of what people ask a chat app that it gets right, 0..1: scale-free, so a gap is a big ratio early, when coverage is small, and a small one late, when every model does most of it), β = CHAT_BETA = 2 (the business β). Stickiness is the existing customer stock, with CUSTOMER_TAU.consumer 1 year (was 3 weeks). The old logit (exp(4 × ΔOOM of free-tier fit)) is gone (worldfx/mix.ts chatShares).
- **Free tier**: the player's Chat free users get the cheapest model to serve in the product's lineup (main model included; worldfx/serving.ts freeTierVersion; designer, 2026-11-30): the player curates the lineup (2–3 models), so choosing the lineup chooses the free tier, and there is no separate free-tier slot or "auto-make cheap tiers" policy. The rival labs' and China's free tier is a background rule: the cheapest within FREE_TIER.oom (1.2 OOM) of the lab's main model's chat fit (mix.ts labFreeTier). They are served last; their use is usage data.
- **Paid share** P* = min(0.5, (p0 + p1 × gap) × (p̄ ÷ price)), the gap = the paid model's coverage of consumer chat minus the free tier's (the share of chat tasks only the paid model does; chosen over fit because it is bounded, scale-free and what a user sees), p0 = 0.05, p1 = 0.2; 5.7% of the start leader's weekly users (50M of 900M, Feb 2026: 5.6%). Price above the going price p̄ (users' share-weighted price of plans at or below the cap) converts fewer; a plan above the willingness to pay finds none.
- **Automatic usage limits**, no control (data/v2/serving.ts CONSUMER_MKT.limits): a subscriber's monthly allowance is the compute whose serving cost is 0.5 of the plan price; a free user's allowance is a fixed tenth of a subscriber's at the $22 plan; use above the limit is not served (no compute, no revenue). Use across a plan's users is exponential about the profile mean (one parameter, a heavy tail), so the share at the limit is e^(−allowance ÷ mean use) and a user's served use mean × (1 − that). **Use per user grows with the frontier**: the profile (CONSUMER_MKT.perDay, dated mid-2025) × (frontier h50 now ÷ then)^0.5, the same helper as the business token profile (worldfx/serving.ts tokenGrowthSince; tokenGrowth is its Nov 2026 instance). Readout: share of subscribers (and of free users) at their limit.
- **Plan prices follow the business idea without margin stocks**: a closed seller's plan lists at PLAN_MARKUP × the lower median, over the other labs, of the serving cost of a paying user's month at the standard plan's allowance, floored at its own such cost × PRICE_FLOOR, capped at the willingness to pay ($22); Win share keeps WIN_SHARE_FRACTION of the margin; open-weight hosts a flat OPEN_PLAN_SHARE of the cap; the list price is a stock fx.planP moving toward the target at PRICE_TAU. Gone: fx.planM, the plan Nash targets and μ_plan.

### Previews and readouts (V11)

- An edit's preview shows the year ahead including buyers moving toward their new targets: Chat's stocks and the list
  prices move on exponentials and every store at one linear speed, so the year's mean is closed form and exact without
  simulating (mix.ts `storesAtYearMean`: T + (W0 − T) × the mean of (1 − k)^d over the year's daily steps; previewYear.ts).
- Business cards: work done (work-hours a year), price per work-hour, compute; Chat: users, subscribers, plan price, at
  their limit. Every term has its tooltip; no card adds unlike hours.
- No "overflow" on screen (V12): a product's work done, revenue and demand are its buyers', whoever they came from; a
  lineup row's work-hours are what that model serves. A swap / add / launch preview says plainly when a model's buyers
  would need more serving compute than is available to them (more than 5% short), e.g. "Aedile-1.0's buyers would need
  3.2M H100e; about 186k is available to them." (productView.ts `shortOf`, EditPreview.short; the lineup popover's row
  note and tooltip, the launch / update action's serving-need line). Gone from the screen: "Taken by your other products"
  (strip) and "Taken from your other products" (Work done tooltip).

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
| TAU_WORK 0.4 years (task S; replaces the speed × 30 on A's Bass p, q) | data/v2/serving.ts | the store's one speed, dW = (T − W) × dt ÷ τ. Anthropic's share of Ramp businesses went 17.8% → 38.1% in four months (Dec 2025 → Apr 2026, research/MARKET-V4-sources.md §6b): at 0.4 a store covers 57% of a target's jump in four months. US share of work AI does at mid-2026 1.77% (survey 1.7–2.7%, A2a.hoursSaved2026; tl-central RefBot, seed 2027), so not tuned: with A* rising ×4 over H1 2026 the store lags it by about τ, where task L's Bass × 30 lagged about a month (2.50%) |
| market $ per H100e-hour = 1.6 × the R11 TCO path | worldfx/serving.ts serveDollarsPerHour | smooth instead of the unsourced rental steps; cloud = 1.6 × owned TCO (R15), so the start stays near the $2.02 rental the markup was set at |
| CN 0.11, ROW 0.05 adoption scale | REGION_SCALE.adopt | US ≈ 2/3 of business AI spend (Anthropic billing ≈ 2/3 US 2025, 72% H1 2026 [UNVERIFIED]; Menlo US $8.4B of $12.5B): US 61% at mid-2026, 68% at mid-2028 (was 21% / 13%). Replaces the dead start-adoption scale A0 |
| ATTENDED_AI_SHARE 0.5 | data/v2/serving.ts | what α ≤ 0.5 meant: one autonomous hour per attended hour |
| CHAT_BETA 2 | data/v2/serving.ts | the business choice's β (BUY_BETA): twice the free tier's coverage, four times the odds; scale-free, so the lead shrinks as every model does most of chat |
| CHAT_USER_TAU 1 year (was 3 weeks; CUSTOMER_TAU.consumer until task S) | data/v2/serving.ts | habit, history and brand: ChatGPT held 700M to 900M+ weekly users (Jul 2025 to Feb 2026) while Gemini's app grew 650M to 1B monthly users (research/22 §2c, §2h); its share of chatbot traffic fell by about a fifth in a year to a catching-up rival [secondary, Similarweb, not re-checked]. At 3 weeks the best free tier of the month took 99% of users |
| NPC labs' free tier = the cheapest model within FREE_TIER.oom (1.2 OOM) of the main model's chat fit; the player's = the cheapest in the lineup | mix.ts labFreeTier; worldfx/serving.ts freeTierVersion | A7's rule for the background labs (a lab's free tier runs about a generation under its paid model); the player curates the lineup, so the lineup chooses the free tier (a nano in it makes the free tier a nano) |
| paid share p0 0.05, p1 0.2 on the gap (paid coverage − free coverage) | CONSUMER_MKT.paid | p0 + p1 × gap = 5.7% at the start (R22 2e: 50M of 900M = 5.6%); p0 is the share who pay for the bigger allowance and the brand whatever the models differ by; p1: 30 points more of what people ask done by the paid model than the free one = 6 points more of the users subscribe [D] |
| subscriber allowance 0.5 of the plan price | CONSUMER_MKT.limits.subShare | the other half of the price pays for the free users they were converted from, training and margin; flat plans carry heavy users inside a price that covers the average; Anthropic's weekly limits touched under 5% of subscribers [secondary, research/MARKET-V4-sources.md §5b]; here 4% at the start |
| free allowance a tenth of a subscriber's at the $22 plan ($1.1 a month) | CONSUMER_MKT.limits.freeShare | free plans carry caps an order of magnitude under the paid ones ("limits apply", §5a; no token numbers published) [D] |
| use per user exponential about the profile mean | worldfx/serving.ts limitedDay | one parameter and a heavy tail (a few users use many times the mean); gives a continuous share at the limit, and served use mean × (1 − that) [D] |
| consumer use grows as the business profile: (frontier h50 now ÷ at mid-2025)^0.5 | CONSUMER_MKT.profileYear 2025.5, BUSINESS_TOKENS.growthExp | the same helper (tokenGrowthSince), e = 0.5; ×2.0 by day 400, ×4.8 by day 900 |
| PLAN_MARKUP 9 | data/v2/serving.ts | GOING_MARKUP (1.6) is anchored on API prices per token; a flat plan prices a whole month with the heavy users inside. The median rival's month at the allowance costs $2.14 at the start, so 9 lists the start plan at $19.3 (Plus $20, R1 §5a); it reaches the $22 cap within a year as use per user grows, and falls below it only if a month's cost falls more than use grows |
| ROW start reach × US start 0.76 (was 0.548) | CONSUMER_MKT.reach.startRow | the leader's day-1 users are ChatGPT's ≈ 700M (NBER w34255): with the ratio choice the start leader holds 0.57 of users (was 0.72), so the market is ≈ 1.2B weekly users outside China, not 0.92B |

Results and failing rows (information, not tuned away):

- US share of work AI does at mid-2026 1.86% (band 1.7–2.7%) ✓; at mid-2027 6.6%, mid-2028 15.7%, end 25.3%.
- Business AI spend, world: $4.1B at the start (Menlo: $8.4B US enterprise LLM API, $12.5B foundation-model APIs, 2025:
  **low ×2–3 at the start**), $21.8B at mid-2026, $140B mid-2027, $422B mid-2028, $672B end. US share 65% / 61% / 64% /
  68% / 67% at the start / 2026 / 2027 / 2028 / end.
- US price per AI work-hour: $1.43 at the start, $2.22 at mid-2026 (**below the $3–6 developer-spend band until 2027**),
  $4.24 mid-2027, ≈ $5.7 from 2028 (the business tokens grow faster than the TCO path falls).
- **Start revenue run-rate $13.0B (F11 $12–15B ✓; B5: Chat $9.3B of it, 71%, 60–75% ✓; was $11.2B / 72% before B5)**, Chat start paid share 5.7% (R22 5.6%). **After B6 (NPC sizes from capability): $12.3B run-rate, Chat $9.0B (73%), paid share 5.7%, all in band.**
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
| B5 | Chat: free tier, paid share on the paid–free gap, automatic limits, growing use | **done 2026-11-29**: see "Chat (V8–V10, as built B5)" and "Calibration (minimal)". **Diagnosis of the collapse** (tl-central RefBot, seed 2027, before: Chat revenue $8.0B → $0.38B by day 730, users 672M → 26M): (1) the player's free tier was frozen: the default free tier was the cheapest-to-serve model of the lineup, and the auto cheap-tier policy only adds students to it, so it stayed on the start's 4.5B nano (Agent-1-1.0-nano, 9 GFLOP/token, fit 25.65, 1.94 OOM under the main model) for the whole game while every rival's free tier rose with its models; (2) the user-share logit, exp(4 × ΔOOM), made a 1.74 OOM gap a ×1000 (day 120: a new rival whose free tier was its main model at 27.39 took target 0.999, the player's stock 0.72 → 0.10 in 60 days, 0.007 by day 180); (3) consumers moved at τ = 3 weeks, so the stock followed the target at once, and the share swung 0.72 → 0.01 (day 180) → 0.48 (day 300) → 0.02 (day 730) with every rival release. Not the reach (it kept growing), nor the paid share (4.5–6%), nor RefBot's models (its paid model led the whole game). Fix: the ratio choice, one free-tier rule for every lab, τ 1 year. After: users 701M → 478M (day 365) → 411M → 545M → 596M, the leader's share 0.57 → 0.34 → 0.26 → 0.28 → 0.26 (five similar labs; falls as rivals catch up, not to zero); start revenue run-rate $13.0B (F11 $12–15B ✓), Chat 71% (60–75% ✓), start paid share 5.7% (R22 5.6% ✓), subscribers at their limit 4% at the start, 27% in 2027, 72% in 2028–29 (use grows ×4.8 by day 900 against a flat $22 plan: a readout, not tuned) |
| B6 | NPC sellers on the same chain | **done 2026-11-29**: (1) **size from capability, one rule**: an NPC model's training FLOP = B0's (the player's V0) × frontierFlop at the clock year the reference reaches its G ÷ frontierFlop at V0's year (npc/lab.ts `npcModelFlop`, `setNpcModel(s, m, G)`; its parameters √(FLOP ÷ 6·400), FLOP per token 2 × parameters, serving stack and decode utilisation as the player's); the lab's compute plays no part in size (it sets the lag and the capacity). Day 400 FLOP per token (G): Lanternworks 905G (28.08), Tarnwick 1067G (28.32), Zorvane 968G (28.18), Wolderfield 643G (27.44), Pellory 940G (28.14, was 215G, a quarter), China 890G (28.06); the player's 646G at G 28.02 (RefBot's smaller base). (2) **capacity binds for every seller**: worldfx/revenue.ts `sellerCaps` gives each closed rival and China (and an open-weight lab's own Chat app) a served share, capacity ÷ its paying need (work-hours and subscribers; free users last); `ration` treats them as capacity-short sellers beside the player's products: the excess re-runs its market's choice without them and without every seller with no room, billed at the receivers' own prices (spillRev; the player's products take them into spare compute, Chat subscribers too); the seller's loss is `fx.cutRev`, subtracted in `labMarketRevenue`; the buyers' spend (marketSpend, consumerSpend) follows the hours as served; the lab's customer stock moves toward min(target, stock × served share). Open-weight labs' business hours stay unlimited (many hosts). Checks: serving.ts S8. Results in the 1,500-day RefBot run: Pellory's margin 84–86% → 32–39% and its US share 14–19% → 0.6–2.6%; the leader's margin 9–22% → 38–48%; capacity binds for Pellory from day 150, Lanternworks / Tarnwick / Zorvane from day 600–660; the turned-away hours go to open-weight hosts first (China ≈ 41–50%, Wolderfield 30–48%) |
| B7 | Readouts and the year-long preview | **done 2026-11-30**: (1) **Readouts**: a business card shows Work done (work-hours a year, served), Price per work-hour (revenue x 1e9 / work-hours: it showed $0.00, the $B were not scaled), profit and serving compute; Chat keeps its three B5 lines; "Work sold", "hours sold", "Price per hour" gone from the screen and glossary (terms `productWork`, `hourPrice`); the World screen's "Hours of use" now reads "People's time using AI" (person-hours, never mixed with work-hours). (2) **Preview = the coming year** (rule 7): `previewDeployments` (worldfx/productView.ts) returns year means for before (no edit) and after (edit), so the difference is the edit's own effect; every preview goes through it (lineup swap / add / remove, stance, launch, retire, tool and safeguard edits, Safety package parts); `years` 0 gives tomorrow's market (what the first tick computes). Prices, customer stocks and paid shares: the tick's own step with the exponential's mean, s* + (s0 - s*)(tau/T)(1 - e^(-T/tau)) (mix.ts `movedBuyers`, `yearMeanBuyers`, `yearMeanPrices`, `yearMeanFrac`; `advanceCustomers` calls the same `movedBuyers`); the buyers' targets are read at the year's mean prices (prices settle in a month, buyers in most of a year); the AI work share A (a Bass stock, not an exponential) is the tick's own daily step iterated (worldfx/adoption.ts `sectorsAtMeanAdoption`; `bassOf`, `adoptStep` moved there from sectors.ts, SectorMix gains `qAgency`); the tick is bit-identical (state hash after 120 days unchanged). (3) **Check**: scripts/v2/previewYear.ts (quick, ~15 CPU-s): A the formula against 365 steps of the tick; B the preview against a paired simulated year on the day-400 fixture with only clock, revenue and worldDaily running (rivals, frontier, compute, costs held) and tokens per work-hour held (BUSINESS_TOKENS.growthExp 0; they follow the reference frontier by date). Better model at the same cost on API: change in revenue +2.74 vs +2.56 $B simulated (+7%), serving compute need +74.9k vs +79.2k H100e (-5%), profit +1.42 vs +1.17 $B (+21%). Remaining gap: the preview holds each stock's target at its day-one value; in the year the targets move with the stocks (served targets of capacity-bound sellers, the adoption target following who buys). Without holding the world, the day-400 simulated change is 3.2 $B revenue (the market grows about 50% a year as tokens per work-hour and prices follow the reference frontier by date): a preview does not forecast the world. `products.ts` P3, P7 and RD-B20 asserted the one-day preview (next tick, no demand jump, same-day retire revenue); restated for the first day (`years` 0) plus the year. |
| Q | One queue and each market's own work (V12, V13; designer 2026-11-30, after the day-622 save) | **done 2026-11-30**: see "Markets and products", "Serving: one queue" and "Previews and readouts". Day-622 save, Aedile-1.0 as Enterprise's main model: next day −$15.0B → −$1.0B revenue, year −$14.3B → +$2.45B profit (+$4.75B revenue). tl-central RefBot (seed 2027, 1,500 days), before → after: total product revenue mid-2026 $14.6B → $14.2B, 2027 $26.4B → $24.5B, 2028 $63.6B → $62.6B, 2029 $103.6B → $107.5B (Chat lower every year, −5% to −23%: a full rival now cuts its lowest-earning business hours first and keeps its Chat subscribers, who earn more per H100e (day-900 fixture: Lanternworks, Tarnwick and Zorvane turn away 6.6B work-hours and no subscriber), so fewer users leave rivals for the player's Chat, and those turned away spread over every app with room; the player's own subscribers are fully served on both fixtures, its free users are the ones rate-limited; API and Enterprise higher from 2028); world business spend $28.4B → $28.2B, $158B → $160B, $432B → $456B, $712B → $739B; US AI share of work 2.47% → 2.45%, 7.44% → 7.46%, 15.8% → 16.5%, 25.4% → 25.7%; the player's turned-away work-hours 0 / 0 / 0.76B / 0 → 0 / 0 / 5.9B / 3.6B (it now takes full rivals' buyers as its own, and turns away what it cannot serve). 1,500 days 57.8 → 61.1 CPU-s. Checks: scripts/v2/queueRules.ts (new, quick); restated serving.ts S2, D1/D2 billing, B14, S8; marketRules R4; previewYear's customer stock (per market). Q2's add, KNOWN here (the within-market split), is fixed by task L |
| L | Adoption by level (designer 2026-11-30, after the paper test C:/tmp/ladder/paper.mjs: rule "perLvl" is the only one right in every case) | **done 2026-11-30**: see "Demand". SectorState.Am → SectorState.cohorts (SCHEMA_REV 131); worldfx/adoption.ts `LevelWork`, `cohortPieces`, `stepCohorts`, `cohortsAtTarget`, `meanCohorts`, `cohortShare`, `sectorShareOf`, `targetShare`; mix.ts `levelBands`, `levelHours`, `workedOffers`, `MarketMix.lv` / `tierWork` / `stranded`; use.ts `adoptionRoom` (`aiWorkTargets`, `MarketMix.cap`, `setAiShare` gone; `settleAiWork`, `scaleAiWork` for constructed states). Day-622 save, Aedile-1.0 as Enterprise's main model: next day −$1.0B → +$2.4B revenue, year +$4.75B → +$5.2B revenue, +$2.45B → +$3.3B profit. tl-central RefBot (seed 2027, 1,500 days), task Q → task L: product revenue mid-2026 $14.2B → $14.7B, 2027 $24.5B → $24.8B, 2028 $62.6B → $62.5B, 2029 $107.5B → $107.4B; world business spend $28.2B → $30.7B, $160B → $160B, $456B → $435B, $739B → $685B; US AI share of work 2.45% → 2.50%, 7.46% → 7.45%, 16.5% → 16.0%, 25.7% → 25.0%; US unemployment 4.3%, 4.8%, 6.2%, 6.3%; groups per market median 15 / 13 / 13 / 9, max 23 / 21 / 20 / 14. Checks: queueRules Q2's add a strict pass, Q4 new; previewYear A (adoption's year mean = the tick's steps) new; restated serving.ts B2, D5, E7, marketRules R4 |
| S | One store (designer 2026-12-01, after the paper check C:/tmp/store/paper.mjs, 15 checks passing) | **done 2026-12-01**: see "Demand", "Serving" (buyers stay as far as they are served) and "Calibration" (TAU_WORK). SectorState.cohorts and the business customer stocks → SectorState.work (per market × seller × tier, `SellerWork`), fx.cust → fx.chatShare (SCHEMA_REV 132); worldfx/adoption.ts `routeWork`, `perShareOf`, `movedWork`, `workMeanFrac`, `aiShareOf`; mix.ts `movedStores`, `advanceStocks`, `storesAtYearMean`, `yearMeanChat`, `initChatShare`, MarketMix `stairs` / `perShare`; CUSTOMER_TAU → CHAT_USER_TAU (Chat only), TAU_WORK 0.4. Gone: `adoptStep`, `stepCohorts`, `meanCohorts`, `cohortPieces`, `cohortsAtTarget`, `scaledCohorts`, `cohortShare`, `sectorShareOf`, `targetShare`, `sectorsAtMeanAdoption`, COHORT_TOL, LevelWork, `levelBands`, `levelHours`, `splitLevel`, `splitPhys`, `termsOf`, MarketMix `lv` / `stranded` / `qAgency`, ECON.aiWorkSpeed, CUSTOMER_TAU.sector / .gov, `advanceCustomers`, `yearMeanBuyers`, `initCustomerStocks`; `bassOf`, `wageOf`, `mansfieldDq` moved to sectors.ts (the workers' stock W). Closes the OPEN.md item "a seller newly able to do levels takes its part of them at once". Checks: queueRules Q3 restated on targets (a better model moves no work overnight now), Q4 on the store's step, new Q5–Q8 (the paper battery); previewYear A exact on the store, B on the store's year mean; serving S4, B5, D5 restated. Day-622 save, Aedile-1.0 as Enterprise's main model (seeded probe-side: each market's store at the save's sector stock, scaled to its A): next day +$9.59B revenue (own work unchanged; buyers from full rivals 1.03B → 3.05B work-hours a year, on the product's cheap tiers: OPEN.md row), year +$8.73B revenue, +$5.76B profit (task L: +$2.42B, +$3.25B). tl-central RefBot (seed 2027, 1,500 days), task L → task S: product revenue mid-2026 $14.7B → $11.1B (API 3.21 → 1.50, Enterprise 3.45 → 1.59, Chat 8.05 → 8.05), 2027 $24.8B → $15.0B, 2028 $62.5B → $62.7B, 2029 $107.4B → $95.8B; world business spend $30.7B → $20.3B, $160B → $114B, $435B → $330B, $685B → $558B; US AI share of work 2.50% → 1.77% (band 1.7–2.7%), 7.45% → 5.79%, 16.0% → 12.8%, 25.0% → 22.3%; US unemployment 4.32% → 4.30%, 4.76% → 4.30%, 6.17% → 4.44%, 6.30% → 5.08% |
| T | The seven rules as checks (constructed cases + fixtures) | all pass |
| C | Calibration with the designer: revenue path 2025–27, margins, token growth, unemployment, Stage 1 | designer accepts |
| X | Cleanup: the mixed adopted hour, cost-anchored μ, ratio seed, seats, the ladder, duplicate token tables, "Work sold"; the 8760-hour years in compute and finance onto CHIP_HOURS_PER_YEAR; the FLOP-per-token formula repeated for non-agent profiles (worldfx/serving.ts h100eHoursPer, hphOf; production/data.ts); usage data from served tokens, not the chat profile (B1 notes); MARKET.md to archive; README and OPEN.md updated | nothing of the old market left in code or docs |
