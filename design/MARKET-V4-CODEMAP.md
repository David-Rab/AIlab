# Market v4: code map of the hour units (2026-11-29, master 2eab22ca)

Where the engine made and read hours before B2, for the B1–B3 briefs. B2 (branch hours) removed §1's mixed sources: A is the
share of the work-hours AI does, hours of use are person-hours P (`use` personHoursOf, sectorHoursOf), the market bills each
provider's AI work-hours (SectorMix.work) per work-hour; seats remain until B3. Units: [C] H100e compute-hours, [P] person-hours of use,
[W] work-hours, [M] mixed. Paths: `sectors` worldfx/sectors.ts, `use` worldfx/use.ts, `dserv` data/v2/serving.ts, `wt`
data/v2/workTypes.ts, `serv` worldfx/serving.ts, `wf` departments/workfit.ts, `mix` worldfx/mix.ts, `rev`
worldfx/revenue.ts, `mv` marketView.ts, `pv` productView.ts, `sv` sectorView.ts, `ro` readouts.ts, `gl` data/v2/glossary.ts.
Line numbers drift; search by name.

## The mixed sources (fix these, the rest inherit)

1. **A** (`sectors` Bass stock, "share of work-hours handed to AI"): α substituted [W] + (1 − α) assisted [P]. Read by
   `use` (U, workHoursOf), D = α·A, CR, `ro` automationShare (→ GDP economy.ts, WorldWork "share of US work-hours AI does
   itself"), remoteWorkAutomation (headline H10), firmAdoption, control.ts, topPlayerSectors, `sv`, estimates/market.ts
   (bisects A to the hours-of-use target).
2. **workHoursOf.adopted** = A·E0·2000 [M] and everything priced per adopted hour: offerOf hph/cost/price, adoptedTokens
   (α·autonomous + (1 − α)·assisted, **US α for every region**), valuePerHour (= wage × hf), mix prices, choice bands.
3. **supervising** = (1 − α)·adopted + seated: the base of every agent-hour (mix agentK fill, rev agent volumes, spend parts).
4. **agentCeilingOf**: adds adopted [M] + agent [W] hours against H* = E0·2000·X; c̄ averages cost per hour saved with
   cost per agent-hour.
5. **U = A + h(W − A)** (useShareOf): hours of use with the A part mixed; sectorHours (target A8.hoursRatio).

## Token tables and hour conversions (after B1)

- `wt` TOKENS_PER_WORK_HOUR 200k/40k [W]: the one table for agent work (internal agents, market agent-hours, the α part of
  adopted hours, evals). The old `dserv` TOKENS.agentic and TOKENS.autonomous (375k/62k) are gone.
- `dserv` TOKENS_PER_ASSISTED_HOUR 30k/8k [P]: SECTOR_WORK.tokens, seat cost, the (1 − α) part of adopted hours,
  **usage data for every channel** (production/data.ts). B2/B3 remove the adopted/seat uses.
- CONSUMER_MKT.perDay: a paid user-day = one assisted hour [P].
- `wt` CHIP_HOURS_PER_YEAR (8766) and FTE_HOURS_PER_YEAR (2000): the one home of each (ECON.hours and
  SERVE_HOURS_PER_YEAR are gone). Other 8760 literals (compute/market.ts, power.ts, orders.ts, finance, production.ts,
  Compute.tsx) are a separate, slightly different convention.
- `wf` computeHoursPerWorkHour (H100e-hours per work-hour), leverageOf (a × λ), lambdaOf (λ): the engine helpers.
  `serv` offerOf reads them (hphAg, k, lam); useHourCost.workHour is the cost per work-hour (Models panel).

## Revenue and rationing (inherit [M])

`rev` sellerCaps secHours (adopted + agent + seated), player products a.hours (adopted + agent), noDropIn rescale,
capHours, pricePerHour/costPerHour, ration (turned-away hours, prodHph, served-hours targets, **rival spill billed at the
adopted-hour price for agent and seated hours too**), rerunChoice; providerSectorRevenue / labMarketRevenue → rivals'
revenueRun → economy aiRevenue, NPC reported revenue.

## Readouts, UI, glossary

workSoldOf and avgPrice (`mv`), econOf askedHours and lineup price per billed hour (`pv`), `sv` buyer cost / tokens per
adopted hour, `ro` workUse / workBilling / automationShare; Products.tsx (Work sold, price /h, turned away h),
WorldSectors.tsx, Models.tsx and Agents.tsx "cost per hour of work" (useHourCost.workHour is now a [W] cost, `gl`), glossary entries on hours, seats, markup, price tiers.

## Seats and the ladder (removed in B3)

Seats lived in: sectors σ stock; use seated / seats / seatHoursPerMonth; serv seat cost and seatTarget; mix seat margins and
fx.seatM; rev seat segment; pv / mv / sv / ro seat readouts; Products.tsx; shell/selectors.ts; glossary; targets A2c.seats.*;
balance/params/market.ts SEATS; scripts serving.ts, estimates/market.ts, calreport/world.ts. All deleted.
The ladder (a group buys its own product or any below it) lived in mix.ts BUYER_RUNG / gReach / BUYER_LADDER_TEST and
choice.ts surplusChoice `reach`; now mix.ts GROUP_CHANNEL (one product per market) and choice.ts `sold`.

## Checks and targets that assert on these hours

scripts/v2: serving.ts (B1/B2 adopted + seated + unseated = use, B4, B6, B7, D2–D4, ceiling), _mk6/check.ts,
products.ts P8, worktypes.ts, oversight.ts, safety.ts, calreport/world.ts, calreport/market.ts, calreport/milestones.ts,
estimates/market.ts (setSourced2026Stocks), uitest.mjs (prod-hours / prod-price), lint-ux.ts, registry-lint.ts.
balance/targets.ts: A2a hoursOfUse2026, hoursSaved2026, workers2026, savedPerHour, agencyRise, firmsBelowWorkers; A2c
seats, tokenGrowth2026, agentHoursRising; A8 hoursRatio, leaderShare, usBuyerShare, leaderRevenue; A3 priceDecline; F7,
F11 revenue.

## Dead code found

`serv` buyerCost / costGateOf: removed in B1 (never called; the inline version at mix pCost is the live one).
