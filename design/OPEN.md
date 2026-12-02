# Open items ("for later")

The one list of everything noted for later and not yet done, across workstreams. Consolidated 2026-11-27 from the
task files, handoffs, build logs and memory; triaged 2026-12-02 against master (done, obsolete, duplicate and dropped
rows removed; notes found outside this file added): evidence in
[archive/open-triage-2026-12-02/](archive/open-triage-2026-12-02/TRIAGE.md). One line per item, with the place that
has the detail.

Kinds: **Decide** = needs the designer · **Check** = may already be fixed, verify before acting · **Bug** = known
wrong · **Later** = planned, deliberately not now · **Parked** = small, deliberate, do when convenient · **Small fix**
= mechanical, about an hour or less, no design question; do them as one batch.

When an item is done or dropped, delete its line here. New "for later" items go here, not into task files or memory.

## Cross-cutting

| Item | Kind | Detail |
|---|---|---|
| Architecture S2: input review. Open for the designer: Q2 (owner principle, theft), D1–D11 (links that may be accidental), and how to split the lab (Mechanisms tab, groupings A/B/C) | Decide (designer) | `npm run arch:dash`; design/arch/INPUT-REVIEW.md; scripts/v2/arch-review.ts |
| Architecture S3a–d: one owner each for cash, the build pipeline, rival labs' compute/money, deployments | Later (after S2, per area) | ARCHITECTURE.md "Plan in stages" |
| Architecture S4: re-filing (`core/` split, action files, shared basics, misplaced pieces) | Later (quiet window) | ARCHITECTURE.md "Plan in stages" |
| Architecture S5: declared inputs + stand-in, one group at a time (enables calibrating that group alone). Safety is done (design/safety/STANDIN.md) | Later (designer picks the order) | ARCHITECTURE.md "Plan in stages" |
| Economy shape (outside-world session, parked by the designer 2026-11-28): with no player, AI does 32–44% of US work by the end but US unemployment ends at ~6% (youth 24–30%) and AI revenue is only 2.5–5% of GDP. Check re-employment (sectors.ts openJobs, displaced pool), the automation measure and the AI share of income | Later | design/world/WORLD-TASKS.md (obs-quiet, obs-built); design/world/SESSION-HEAD.md §14 |
| AI 2027 canon left in player-visible content: China lab "DeepCent", default company "OpenBrain" (core/init.ts), milestone `Agent-N` names and canon dates, the end screen's AI 2027 reference line and glossary term, the v1 glossary. One naming pass (vision/MEDIUM.md question 1) | Later | design/world/OUTSIDE-WORLD.md §15; design/world/SESSION-HEAD.md §10 |
| A fresh day-0 look at a leader start (replaces the 2026-11-17 tycoon-era deferrals): do science teams sit idle with an empty research queue (old R1, P2, P4), and do the start model's evaluations include the horizon (old M6)? | Check | archive/JANK-AUDIT.md; archive/open-triage-2026-12-02/A-other.md X10 |
| Speed: games ~15–25% slower after the data/evals/stream rebuild (SIMCACHE off: finance 120 vs 106 CPU-s, directorEndings 67 vs 54 against bf10bb32; suspects RefBot's stream cap and data-wall checks, fresh tokens, the text stock); the full tier ran 57.8 cpu-min vs its 18 budget on 2026-12-01 (pt branch, machine load 93%); the safety watcher rule costs ~5–7% of tick time, fixture regeneration ~1m47s, the stand-in recording goes stale after any change before safety. Settle with a same-time A/B vs master, cache off, quiet machine, coarse timers (not profiles) | Check (designer: open) | DATA-TRAINING.md §10; SAFETY-TASKS L2, L14; STANDIN.md; memory ai27-perf-speed |
| Music: the designer's listening verdict on the procedural prototype (C:/tmp/music, not in the repo); then integration (worker render, on/off + volume in settings); game-state reactivity later (slow drift only for now) | Decide | memory ai27-music-direction |

## Balance and calibration

Owner: the balance session. Its live list was [bal/RECAP-2026-11-27.md](bal/RECAP-2026-11-27.md) §2–3.

| Item | Kind | Detail |
|---|---|---|
| Integrated RefBot economy collapses (sanity.ts): revenue falls far under band and the lab goes insolvent (seed 2027 tl-central: $15B → < $1B, insolvent ~day 1400, no SC in 16 y; measured before market v4 replaced the revenue code). Re-measure under market v4; the revenue side is item (2) of the market calibration list (Market and revenue) | Bug (KNOWN in sanity.ts; re-measure) | test-audit/CRA-report.md; MARKET-V4-CAL.md |
| RefBot is ousted before ASI on the first CAL seed in every timeline: fast 2029.0, central 2028.3, slow 2028.3 (dataspec e803cac6, 2026-12-01); BOTS-RESULTS had 1 ousted in 10 seeds. It also hides everything after 2029 from bot measurements (data wall, continual learning). Probably shares a root with the revenue shortfall | Later (designer 2026-12-01) | design/data/DATAWALL-AFTER.md, design/data/DATAWALL-BEFORE.md |
| Difficulty labels per lab kind (positions are placeholders: contender Hard, the rest Impossible) and the deal-balance bot check (no partner deal is free money or never worth taking; offer script C:/tmp/corp-audit/offers2.mts). With it, start money per kind: the big-tech division starts with $20B of its own cash plus the parent's $16B (the capital-heavy position's cash also goes to the division), and an owner budget for any start whose controller is a company, in the engine and not only startFinance. Measure after the revenue fix | Later (calibration) | corp/CORP-TASKS.md C9 and notes; corp/CORPORATE.md §5, §6; data/v2/starts.ts POSITIONS; FINANCE-V3.md §16 |
| Calibration targets out of band when the tests still held them (2026-11-28, before market v4: re-measure, then rewrite this row; now rows of the calibration report `scripts/v2/calreport.ts`, bands in balance/targets.ts): worldfx 2026 and 2027 revenue, late-2026 youth employment, Jul 2027 AI-friend share, tokens/day growth over 2026, exposed 22–25 vs counterfactual; finance FIN5a RefBot equity raised; serving C1 leader Chat users, A7 free message Wh (0.02 vs 0.24), A8 day-1 revenue and Chat share; G path to 2026, METR h50 doubling (9.4 vs 4.2 months); China behind the US frontier on ≥ 95% of days (69.5%; is China ahead ~30% of days intended?); the reference bot builds 3 sites in its first five quarters (sites.ts INFO) | Later | test-audit/G3, G4, G6, G8 reports; scripts/v2/sites.ts ~471 |
| Stage 1 confirmation on tl-fast and tl-slow (central is fitted: MIX1), plus observer runs, on current master (after market v4, data/training, safety v4; includes the re-measure after the shared agent-tokens table and the release-lumps check). If they miss, the candidate mechanisms: fit within source ranges (P24 strength, SC threshold offset; RECAP §3.2), P24's permanent extra returns with no AIFM counterpart (§2.4), AI efficiency across tasks (§2.5, LABOUR-ROUND §12 Q1), the built-but-unused per-timeline horizon law (FIXC-TRANSLATION §6), idea diminishing returns within a project (STAGE1-DESIGN R2.4 D) | Later (heavy runs: ask first) | bal/HANDOFF-CALIBRATION.md §2; RECAP §2–3 |
| Bot training share in forced runs: base training FLOP grows faster than the forced fleet (the bot's training share rises 0.11 → 0.20), so software sits ~0.1–0.5 OOM below S_ref before SC while compute makes up the sum. Decide whether forced runs follow the AIFM's own compute-by-use split (re-measure after the data rebuild moved the synthetic share into experiments) | Stage 1 follow-up | bal/BAL-TASKS.md; AI27-bal/.scratch/s1b/S1B.md; MIX1 swpaired tables |
| World: the lead NPC lab shows a research agent (milestone 2) by mid-2026 in ~half the seeds on every timeline, so US stage 1 / concern / China's collective fire before Nov 2026. Cause: the per-draw coverage curve (covS, covTop; workfit.ts) puts coverage near 0.5 at the start; the same steep curve makes the market's day-0 business spend depend on the seed (market calibration item 1). Place the curve so start coverage = the AIFM's 2025 automation fraction | Stage 1 follow-up (world) | AI27-bal/.scratch/w1a/W1A.md; MARKET-V4-CAL.md |
| World: the NPC lead lab reaches ASI ~10 y before the AIFM in long (slow-tail) draws (observer seed 2027: 2035.6 vs 2045.4); and in the 2026-11-28 world runs China's lab overtakes the US in slow runs (median end gap −23 months). Both measured before the NPC fixes and safety v4: re-check with the Stage 1 confirmation | Stage 1 follow-up (world) | NPC-FIX follow-up; refG/refS tails; design/world/WORLD-TASKS.md run findings (a) |
| Fold the data-centre calibration note into the scenario checks | Later | dc/CALIBRATION-NOTE.md |
| Stage 2: sourced realistic-lab policy in the coupled game (money → compute, hiring at market wages; finance and payroll calibrated here). A realistic-lab bot exists on the unmerged branch `cal-bot` (bots/realistic.ts, scripts/v2/s2check.ts, bal/REALISTIC-LAB.md; tooling only); its first result predates market v4. Decide whether to merge it and rerun | Later | RECAP §3.5; branch cal-bot |
| Stage 3: strong bot, gap to realistic, the five alignment difficulty levels (win bands per level: Safety calibration), end-screen score weights (B5 §F6) | Later | RECAP §3.6; bal/SCENARIOS.md |
| Successor-pull checks fail on master (pull grows with automation; steering act), no owner | Bug (parked 11-27; KNOWN in successor.ts) | RECAP §2.7 |
| Default start: product upkeep (6.07 team-wk/wk) exceeds the engineers' build capacity (6.05) by ~day 60, so builds stop under the default order (found by fix-cp3). Still seen on market v4: upkeep > capacity days 10–240 in seed 2027 (5.2 vs 4.2; 4 engineer units, low SWE coverage at start) | Check (balance/market) | MARKET-V4-CAL.md item 13; departments/build.ts |
| Data and training calibration movers (DATA-TRAINING, calibration session; measure before judging): (1) eval timing without the 7/14/21-day floor and with tokens scaled by the model's horizon, RefBot SC dates were a knife edge; (2) the stream's pool share = its useful cap (about 9-20%, was a fixed 15%); (3) the fQ drag is gone: RefBot bases from 2026 gain +0.08 to +0.11 OOM; (4) the reference compute split's synthetic share folded into experiments (56%, was 35%); (5) copyright exposure now priced on the true web (about 107T, not 270T; flagged for the money calibration); (6) does the data wall bind in the 2030s with the 100T web growing 7%/yr and kappa 2 | Later (calibration) | DATA-TRAINING.md §9–10; data/R1-sources.md |
| Registry reconcile: F9.dilutionCap 14% in balance/targets.ts vs 8% in code (equity.ts, the corp designer decision); the two F10 site entries are stale; F11.startRunRate and A8.leaderRevenue measure the same start revenue with two bands | Small fix | estimates/MAP-B.md; balance/targets.ts ~418–462, ~1057 |

## NPC labs

Spec [npc/NPC-LABS.md](npc/NPC-LABS.md); build log archive/npc/NPC-TASKS.md (merged 98e690c).

| Item | Kind | Detail |
|---|---|---|
| N13 shape checks (spec §14) as a script and dashboard tab | Later | archive/npc/NPC-TASKS.md |
| Calibration comparisons: finance, serving, calib, ws4 T3/T4. Do any still have a reference run after market v4, or are they folded into the market calibration list? | Check | archive/npc/NPC-TASKS.md (merge row) |
| Release lags are design values ("[D] no source" in npcLabs.ts); source them from system cards | Later | npc/CAST-2025.md §9 |
| Premium-poaching setback size | Check | archive/npc/NPC-TASKS.md; archive/npc/MERGE-MASTER.md; npc/shocks.ts poachInDays |
| Rival distillation into the player (balance fix E); only China distilling the player exists | Later | memory ai27-balance-deferred |
| Pellory's placeholder compute (30k H100e, [D]) and the race-pressure band it pins at 1 all game (npc/risk.ts). Its lag now follows from compute | Later (numbers pass) | npcLabs.ts ~273–286; AUDIT.md #8 |

## Data centres

Spec [DATACENTERS.md](DATACENTERS.md); calibration [dc/CALIBRATION-NOTE.md](dc/CALIBRATION-NOTE.md) (merged 47ee6fc6).

| Item | Kind | Detail |
|---|---|---|
| Bot competence and spend size (≈ $300B of gas campuses by mid-2027 in seed 1) | Later (calibration) | dc/CALIBRATION-NOTE.md "Bots" |
| Grid-wait and turbine-wait easing 2027–30 | Parked | dc/CALIBRATION-NOTE.md |
| Sites abroad (Gulf-style): sovereign money paired with an overseas campus; cheap power and fast builds against export-control and security risk (the US government's trust). Replaces the dropped sovereign partner | Later | corp/CORPORATE.md §5.6 |

## Market and revenue

Spec [MARKET-V4.md](MARKET-V4.md) (the old [archive/MARKET.md](archive/MARKET.md) is superseded); checkpoint report archive/MARKET-CP.md.

| Item | Kind | Detail |
|---|---|---|
| Buyers turned away by a full rival who re-choose a player product join its queue on its models in the mix of its own work (MarketMix.depTierW), so a model new to the lineup gets none of them until its own work grows, and a better offer wins more of them at once, on the cheaper tiers (day-622 save, Aedile-1.0 into Enterprise's main slot: own work unchanged the next day, buyers from full rivals 1.03B → 3.05B work-hours a year, next-day revenue +$9.6B). Decide whether they buy by the offer's tier mix (the choice's) instead: some would then sit on a big low-margin model, low in the queue, and adding such a model could lower the next day's earnings (queueRules Q2) | Decide | MARKET-V4.md "Serving", task S; worldfx/revenue.ts playerBuyers |
| Calibration list from the market-v4 dashboard (master eb2167fd, 2026-12-01; 5 RefBot games: tl-central seeds 2027/7/42, fast, slow). Suggested order: (1) **the start depends on the seed**: day-0 business spend $4.7B / $0.27B / $0.07B (seeds 2027/7/42) because the sector coverage threshold sits on the per-game superhuman-coder draw (gSC 31.8–41.4) on a steep curve (COVER.s 0.8) — anchor it to the start / sourced 2025 coverage; (2) **adoption lag**: business AI work trails its target by 30–40% (TAU_WORK 0.4 y) — US share of work mid-2026 1.56% vs 1.7–2.7%, world business spend mid-2026 $19B, mid-2027 $112B, leading lab 2026 $11.6B vs F7 36–67, 2027 $20.4B vs F11 98–182; (3) **markups and serving cost**: flagship lists at ~Sonnet's price ($6.6/M out end-2026 vs $40/$20/$10 tiers), rival margins 34–56% vs reported 60–85%, player at the price floor from 2028 (GOING_MARKUP, U_DECODE; serving cost may be too high: decode utilisation 0.07, MARKET-V4.md "separate, later check"); (4) **open-weight hosts have no capacity limit**: they take 44–90% of turned-away work in 2028 and up to 56% of US AI work, including the hours capacity-short NPC labs turn away (US shares of China 3.6% → 17% by mid-2028) — does hosting open weights need a limit or a price that rises with load? (design decision); (5) **Chat**: biggest app 701M → 423M users by end-2026 (vs ~900M; no established-product effect), subscribers at their limit 22–43% end-2026 and 74–95% by 2029 (source < 5%); (6) US unemployment flat at 4.3% until 2028 (layoffs inside attrition); RefBot never opens Vetted (~$1–4B/yr forgone) | Later (calibration session with the designer) | [MARKET-V4-CAL.md](MARKET-V4-CAL.md) (item rows with causes and candidate knobs), dashboard diagrams/MV4-cal-eb2167fd.png; MARKET-V4.md "Calibration (minimal)", B6 row |
| Product and lineup popovers froze the UI 2–7 s per open at day 900 (playtest 2026-12-01): each option runs a year-ahead `editDelta` (1–3 s) against the shared `marketBase`; the "before" year is recomputed per option and the adoption-by-level step (`meanCohorts`/`stepCohorts`, 98 markets × 365 days) dominates. Target well under 1 s with identical results. The UI side (previews only on hover, cached per day) is done; re-time after task S before working on it | Speed (market owner) | measurements C:/tmp/playtest-1201/perf/FINDINGS.md (pre task S) |
| V6: one shared token table (internal research agents still keep their own) | Later | MARKET-V4.md ~82 |
| Usage data still reads the assisted-hour profile for every channel (left out of B1 on purpose) | Later | MARKET-V4.md ~418 |

## Safety

The safety rework (2026-12-01 to 12-02) is built: the system as built is design/safety/AS-BUILT.md, the log design/safety/SAFETY-TASKS.md.

| Item | Kind | Detail |
|---|---|---|
| Residual leak: an instrument's `built.oom` is set from the true capability at validation and feeds the believed reliability of unmeasured models (small) | Small fix (bug) | design/safety/SAFETY-TASKS.md (cleanup B); safety/instruments.ts, safeguardItems.ts, validation.ts |
| safety/lineProjects.ts header says taste "is a readout; no safety rate reads it", but AS-BUILT §3 says safety and unlock projects share one lifecycle where taste matters: fix the stale comment, or the gap if it is real | Small fix (check) | AS-BUILT.md §3; safety/lineProjects.ts:14-15 |

### Safety calibration (with the designer)

From design/safety/FOR-DESIGNER.md "For the calibration session"; tools: design/safety/STANDIN.md (safety alone, open loop).

| Item | Kind | Detail |
|---|---|---|
| F6 persistence of SCHEME through a standard safety run: healing reads the owned Safety training item's per-world truth (R5b); seed-1 probe 0.78 to 0.68, still below the sourced ~0.8. Closing it is a design bet | Safety calibration | scripts/v2/safetyrates.ts; FOR-DESIGNER |
| Framework (L5): a triggered misalignment or AI-R&D rule puts AI staff at Strict (about 7% slowdown) and training waits for a concluded deep look (C5); training pauses will appear | Safety calibration | FOR-DESIGNER |
| Safeguards costs: a product at Standard pays x0.91 capability for misuse classifiers; Locked down cuts 75% of usage. Check against the source | Safety calibration | FOR-DESIGNER (design/safety/shots/safeguards.png) |
| Safety research pace (A1) and the version law (r = 0.25, first-version mean 0.15 logit: two design values) | Safety calibration | FOR-DESIGNER; R4 |
| Beliefs (H9): ranges at day 400; RefBot's monitor coverage and what live monitoring tells you | Safety calibration | FOR-DESIGNER |
| Sabotage (R6): rates and visibility changed; give-ups no longer lower believed programme odds | Safety calibration | FOR-DESIGNER |
| Hidden world (DL3): one link factor replaces six latents; E19 successor/AF chain 5-15% weaker in hard worlds; rival misalignment at ASI 0.31 / 0.45 / 0.53 / 0.57 (easy to hard) | Safety calibration | FOR-DESIGNER |
| Escapes (H6, B2): a caught escape is stopped; hidden copies surface only through traffic; the rogue ending's frequency moves | Safety calibration | FOR-DESIGNER |
| Readings (H8): release evaluations read once, internals at release, monitor noise follows the square root of coverage, the hidden audit and research readings are gone | Safety calibration | FOR-DESIGNER |
| Internal stop rates fell (the half-coverage floor was removed, H4); check against the sources | Safety calibration | FOR-DESIGNER |
| Day-900 RefBot fixture: believed sight limit "none" (only weak start instruments); is RefBot under-researching or are the start instruments too weak | Safety calibration | FOR-DESIGNER; SAFETY-TASKS CP1 |
| Player misalignment slightly lower (about 7 failure modes per line removed, DL1); win bands per alignment level need re-measuring (they feed Stage 3). The 2026-11-28 world runs ended early in misaligned takeover/catastrophe in many runs at medium alignment (before safety v4): see whether that still holds | Safety calibration | FOR-DESIGNER; design/world/WORLD-TASKS.md run findings (c) |
| Nearly every incident opens a deep look (believed rates are tiny); revisit the surprise threshold if incidents become common | Safety calibration | SAFETY-TASKS L6 |
| Side-find odds (discovery 0.15 / 0.05, internals spill 0.1) and METHOD_MAX 2 are design values with no source | Safety calibration | SAFETY-TASKS R9, R5b |
| End screen: check the "Planted vs real" range (100% on the day-900 game: grid saturating at 1.0?) and the methods-at-scale prior | Safety calibration | SAFETY-TASKS DL8 |

## UI

From the R&D UI phase follow-ups (archive/RD-AUDIT/UI-BUILD.md) unless noted.

| Item | Kind | Detail |
|---|---|---|
| Two registry limits have no readout where they bind: `research.rePerProject` (Research › Projects: still no readout), `response.hardenFloor` (Safety › Disclosure: the readout exists (SafetyDisclosure.tsx) but the UI test's incidents carry no automatic fix, so it never renders there; give the test an incident with `fix.family`) | Bug (KNOWN in uitest R10) | UI-BUILD; test-audit/G7-report.md |
| Retire version preview says ok for a version in a live lineup; the act then refuses it (models/actions.ts preview vs deployments.ts) | Small fix (bug; KNOWN in uitest F6c) | test-audit/G7-report.md |
| Products tab: `FeatureTip` (src/ui/v2/panels/Products.tsx) grew to complexity 29 (baseline 24) around 2026-12-01, so `npm run metrics` fails on master. Split it into named pieces with no visible change when the Products tab is next worked on; don't raise the baseline | Bug (owner: next Products work; designer 2026-12-02) | `npm run metrics`; noted by the dataspec and safety task logs as "master's" |
| Lab › People: each action click took ≈ 1.2 s in the app (13 clicks ≈ 16 s of uitest; measured before the safety and data merges): re-time one click | Check (performance) | test-audit/G7-report.md |
| Race full fix: one continuous-clock lead measure for every lab (lagDays on the stepped line is not additive: US lead over China ≠ sum of the lanes), stored report errors (removes the leadDays leak of China's true lag), a stored player-estimate history so the Powers China spark returns, explicit truth twin for tension/talks/end screen, one rule for theft odds (estimate vs truth), re-base the attention lag | Later | archive/uifix/RACE-DIAG.md |
| Needs-you tags on > 20% of weeks in a RefBot game (owe 67%, trainingIdle 50%, runway 50%, boardLow 33%, newerModel 32%, chipsIdle 22%): kept as fixable; re-measure with a competent bot and raise thresholds that stay high | Check | archive/uifix/TASKS.md |
| Skipped readouts: revenue history per product, rival price per sector, licence sellers, spy estimate | Later | UI-BUILD |
| Dashboard: wire public/usgov/china into the History (concern vs Pew) and Reactions rows | Parked | design/world/WORLD-TASKS.md ~137 |
| SAFETY Alignment and Overview read the run in training, not the TRAINING plan (the plan is local UI state, so the cards show the standard plan when no run is going) | Later | design/safety/ui/UI-TASKS.md |

## Finance and model

| Item | Kind | Detail |
|---|---|---|
| Relations C6 "Open weights" has no trust-vote version: `transferVote` (finance/charter.ts, channel 'open') exists but the C6 action (models/openWeights.ts) never calls it | Small fix | archive/FINANCE-BUILD.md |
| RefBot release suites wait 29-89 d in a year while the ready-date preview says 14-24 d (evals EV9: a full suite is 14 d at full staffing): staffing/queue question, or preview ≠ effect. The evals rebuild (data/training) may have changed it: read the EV9 line in the next quick run | Check (KNOWN in evals EV9) | test-audit/G2-report.md |
| Azimuth custom-chip commitment lands in 8 quarters (first year ~4× the leader's revenue): spread it over the 6-year deal like cloud; bots' `exclusive: true` is silently dropped when not on offer | Bug | design/corp/CORP-TASKS.md ~29 |
| Corp: `startOf` is a transitional alias of `positionOf` in board.ts; switch the callers and delete it | Small fix | design/corp/CORP-TASKS.md ~32 |

## Future phases

| Item | Kind | Detail |
|---|---|---|
| Medium vision (build target): US labs only, 2023 start, first post-ASI stages, setup cleanup; its open questions 1–8 | Later | vision/MEDIUM.md; vision/TIME.md questions |
| Far vision: play any actor, start 2015–2023, play past ASI, configurable worlds | Later | vision/README.md, ACTORS.md, TIME.md, WORLDS.md |
| Endings: post-ending play; a 2015–2025 prelude | Later | memory ai27-endings-direction |
| Physical-world data (robots, wet labs) for PHYS and BIO: the post-ASI bottleneck, grows at physical rates, can't be synthesised | Later (designer 2026-12-01) | DATA-TRAINING.md §4.6, §9 |
| Plans A–D gaps after the outside-world build: AI Futures plan B (US sabotage of China: an "offensive options" beat at stage 3+) and plan A's handoff (a lift condition for the treaty cap) | Later | design/world/PLANS.md §5 |
| Government as a customer (defence contracts), in the product markets | Later | design/world/OUTSIDE-WORLD.md ~261 |

## Housekeeping

| Item | Kind | Detail |
|---|---|---|
| `scripts/v2/_w1b/` stays tracked only because balance/params/worldfx.ts names it as `fit.script`; re-point to a committed script, then delete | Small fix | test-audit/P1b-report.md |
| Balance docs still link to `../AI27-vision/...` (design/BAL-TASKS.md, bal/HANDOFF-CALIBRATION.md, bal/LABOUR-INVENTORY.md, vision/HANDOFF-BOTS.md) | Small fix | — |
| Remove dead branches (cal, fix-f1, mkt, mkt-k2, mkt-k4, proto2-bestprice, proto3-p0c, speed, worktree-agent-aa7d33bc…), merged worktrees (scripts/tools/clean-worktrees.sh, which unlinks node_modules junctions first) and leftover folders (AI27-npc, AI27-compute, AI27-rd, AI27-rf-s2); temp files `_c7a*.ts`, `_cp1a.ts` go with their worktrees. Not while other sessions run in them | Parked (designer approved 2026-12-02) | archive/open-triage-2026-12-02/TRIAGE.md §7 |

## Tests

The 2026-11-28 test audit ([test-audit/TEST-AUDIT.md](test-audit/TEST-AUDIT.md)) classified every failing check. Known
deviations print WARN (`KNOWN` in scripts/v2/lib.ts and uitest.mjs) and point at a row in this file. Rules for new
tests: [TESTING.md](TESTING.md).

| Item | Kind | Detail |
|---|---|---|
| distribution S2 "partner customers get serving only once the product's own are served" fails on master dabb199f too (api partner 0.08, enterprise 0.09 served) | Check | scripts/v2/distribution.ts |
| `npcMisalignment` 12-seed check "median M at ASI within 0.02" fails for medium (0.449 vs 0.42) and central-hard (0.514 vs 0.492) since DL1: calibration inside a test; move it to the calibration report | Later (test cleanup) | design/safety/SAFETY-TASKS.md ~70 |
| Back-of-envelope estimates (`npx tsx scripts/v2/estimates.ts`, ≈ 2 s, in quick): 28 of 76 out of band on 2026-11-28 (count stale; rows added since) — the balance/money sessions' list to work from | Later (balance session) | design/estimates/TASKS.md |
| Estimates extractions: the NPC target-lag + relax step (src/engine/v2/npc/lab.ts; fit-npclag is now merged, so unblocked) and `aiFteOf` (departments/workfit.ts; market v4 merged); they unblock T2.labour.SCband, China trailMean, W.hireRate10 | Later | design/estimates/MAP-A.md (c), (d) |
| One `cloneGame(setup)` helper in lib.ts to replace the local build-once-and-clone copies in ~10 scripts | Parked (cleanup) | test-audit/G1, G3 reports |
| The reference-path lint (worktypes: no player mechanism reads frontierFlop, hRef, shareRefAt …) and the other rule-guard greps belong in a lint-* script | Parked (cleanup) | test-audit/P1c, G2 reports |
| finance.ts ~1179 TODO: a constructed version of the 6-year site-wait check from siteSchedule (full tier only) | Parked | scripts/v2/finance.ts |
| The kW-per-H100e step (×0.944 a quarter) is still inline in finance/plan.ts (~97, 262, 273, 286) and compute/forecast.ts:9 (`KW_STEP`): call compute/power.ts `kWPerH100eAt` | Small fix | design/estimates/E2m-report.md |
| danger.ts KAPPA_ITEM / KAPPA_RD repeat the literal 0.8; naming it needs balance/params/safety-data.ts to re-point its two text anchors first | Small fix | design/estimates/E2s-report.md |
