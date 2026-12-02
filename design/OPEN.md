# Open items ("for later")

The one list of everything noted for later and not yet done, across workstreams. Consolidated 2026-11-27 from the
task files, handoffs, build logs and memory. One line per item, with the place that has the detail.

Kinds: **Decide** = needs the designer · **Check** = may already be fixed, verify before acting · **Bug** = known
wrong · **Later** = planned, deliberately not now · **Parked** = small, deliberate, do when convenient.

When an item is done or dropped, delete its line here. New "for later" items go here, not into task files or memory.

## Cross-cutting

| Item | Kind | Detail |
|---|---|---|
| Architecture S2: input review. Open for the designer: Q2 (owner principle, theft), D1–D11 (links that may be accidental), and how to split the lab (Mechanisms tab, groupings A/B/C) | Decide (designer) | `npm run arch:dash`; design/arch/INPUT-REVIEW.md; scripts/v2/arch-review.ts |
| Architecture S3a–d: one owner each for cash, the build pipeline, rival labs' compute/money, deployments | Later (after S2, per area) | ARCHITECTURE.md "Plan in stages" |
| Architecture S4: re-filing (`core/` split, action files, shared basics, misplaced pieces) | Later (quiet window) | ARCHITECTURE.md "Plan in stages" |
| Architecture S5: declared inputs + stand-in, one group at a time (enables calibrating that group alone) | Later (designer picks the order) | ARCHITECTURE.md "Plan in stages" |
| TRAINING › Runs: restore the per-run training-share −/+ (designer 2026-11-27; 001865c2 made it read-only with a link) | Later (small UI task) | memory ai27-datacenter-redesign; archive/RD-AUDIT/UI-BUILD.md |
| Economy shape (outside-world session, parked by the designer 2026-11-28): with no player, AI does 32–44% of US work by the end but US unemployment ends at ~6% (youth 24–30%) and AI revenue is only 2.5–5% of GDP. Check re-employment (sectors.ts openJobs, displaced pool), the automation measure and the AI share of income | Later | design/world/WORLD-TASKS.md (obs-quiet, obs-built); design/world/SESSION-HEAD.md §14 |
| Plans A–D gaps after the outside-world build: AI Futures plan B (US sabotage of China: an "offensive options" beat at stage 3+) and plan A's handoff (a lift condition for the treaty cap). Parked by the refocus | Later | design/world/PLANS.md §5 |
| AI 2027 canon left in player-visible content: China lab "DeepCent", default company "OpenBrain", milestone `Agent-N` names and canon dates, the end screen's AI 2027 reference line and glossary term, the v1 glossary. Parked from the outside-world session (2026-11-27) | Later | design/world/OUTSIDE-WORLD.md §15; design/world/SESSION-HEAD.md §10 |
| 2026-11-17 tycoon-era deferrals: R1 auto-pick from open projects, P2, P4, M3 best-model policy, M6, PR1 shortfall policy, O3, start-type presentation (ST1/ST2), follower catch-up. Most predate the v3 and R&D rebuilds; triage which still mean anything | Check | archive/JANK-AUDIT.md; archive/PROGRESS.md R9; memory ai27-tycoon-direction |

## Balance and calibration

Owner: the balance session. Its live list is [bal/RECAP-2026-11-27.md](bal/RECAP-2026-11-27.md) §2–3; summarised here.

| Item | Kind | Detail |
|---|---|---|
| RefBot revenue collapses from ≈ $15B (Oct 2025) to ≈ $7B (Jan 2026) and the leader falls into distress (seed 1, refPlay + REF_AUTOPILOT; the same on master 5f3fb8cb and on corp, so not from the corporate redesign). It fails finance.ts F7/F8/F9/F11 and FIN3a (board confidence median 6). Designer takes it in a new session after the corp merge | Bug | probe C:/tmp/corp-probe/rev.mts; corp/CORP-TASKS.md notes |
| Difficulty labels per lab kind (positions are placeholders: contender Hard, the rest Impossible) and the deal-balance bot check (no partner deal is free money or never worth taking; offer script C:/tmp/corp-audit/offers2.mts): measure after the RefBot revenue fix | Later (calibration) | corp/CORP-TASKS.md C9; corp/CORPORATE.md §5, §6 |
| The big-tech division starts with $20B of its own cash plus the parent's $16B budget: the capital-heavy position's cash (sized for the market-funded founder racer) also goes to the division (was $4B). Decide per kind or per controller | Later (calibration) | data/v2/starts.ts POSITIONS capital; corp/CORPORATE.md §6 |
| The reference bot builds 3 sites in its first five quarters after the corp redesign (5 on master): less cash from Northwind's legacy 20% revenue share and 4× partner commitments. sites.ts now prints it as INFO (calibration, not a test); judge it in the calibration report with the revenue fix | Later (calibration) | scripts/v2/sites.ts ~471; corp/CORP-TASKS.md notes |
| M4: the 36 M3 games on the full tree, read against M3 | Later (next) | RECAP §3.1; bal/LABOUR-ROUND.md §11 |
| Fit within source ranges what M4 leaves off (P24 strength; SC threshold only for a constant offset) | Later | RECAP §3.2 |
| Fold the data-centre calibration note into the scenario checks | Later | dc/CALIBRATION-NOTE.md |
| Integrated RefBot economy collapses (sanity.ts): seed 2027 tl-central, revenue ~$15B → < $1B, insolvent by ~day 1400 (min cash −$491B), no SC in 16 y with integrated finance; SC 2029.55 with stub finance. Stage 2 (the money loop) | Bug (balance session, Stage 2; KNOWN in sanity.ts) | test-audit/CRA-report.md |
| Money session, reconcile: F9.dilutionCap 14% in the registry vs 8% in code (corp designer decision); the two F10 site entries stale; F11.startRunRate and A8.leaderRevenue measure the same start revenue with two bands. Also the back-of-envelope finding: along the reference path the money loop closes (2026 ≈ $45B, 2027 ≈ $157B), but in the committed fixtures player revenue falls $12B → $8.4B (d400) → $2.6B (d900) with compute pinned, so the collapse starts on the revenue side | Later (money session) | estimates/MAP-B.md |
| Calibration targets out of band when the tests still held them (2026-11-28; now rows of the calibration report `scripts/v2/calreport.ts`, bands in balance/targets.ts): worldfx 2026 and 2027 revenue (player ≈ 5× under), late-2026 youth employment, Jul 2027 AI-friend share, tokens/day growth over 2026, exposed 22–25 vs counterfactual; finance FIN5a RefBot equity raised; serving C1 leader Chat users (620M vs 700M), A7 free message Wh (0.02 vs 0.24, since RD-P02), A8 day-1 revenue and Chat share; G path to 2026, METR h50 doubling (9.4 vs 4.2 months); China behind the US frontier on ≥ 95% of days (69.5%; is China ahead ~30% of days intended?) | Later | test-audit/G3, G4, G6, G8 reports |
| Stage 2: sourced realistic-lab policy in the coupled game (money → compute, hiring at market wages; finance and payroll calibrated here) | Later | RECAP §3.5 |
| Stage 3: strong bot, gap to realistic, the five alignment difficulty levels, end-screen score weights (B5 §F6) | Later | RECAP §3.6; bal/SCENARIOS.md |
| Labour market vs NPC labs: one simple rule for NPC staff and poaching | Check | RECAP §2.1; likely settled by the NPC merge (archive/npc/MERGE-MASTER.md: background demand, one shock per direction, no NPC stars) |
| Foothold removal crews sized for 100-head teams | Parked (designer 11-27) | RECAP §2.2 |
| Review staffing 5 → 2.5 per 10% reviewed (lead's change) | Parked (designer 11-27) | RECAP §2.3 |
| P24's permanent extra returns (rShare 0.3) have no AIFM counterpart | Parked (designer 11-27; M4 shows if visible) | RECAP §2.4 |
| AI efficiency across tasks (AIFM: cheaper on easy tasks; game: flat) | Parked (designer 11-27; M4 measures the gap) | RECAP §2.5; LABOUR-ROUND §12 Q1 |
| Successor-pull checks fail on master (pull grows with automation; steering act) — no owner | Bug (parked 11-27) | RECAP §2.7 |
| Taste effects for unlock and safety projects; full safety candidate lifecycle (~700 lines) | Later (parked mechanism) | bal/SAFETY-UNIFY.md |
| Release lumps (fix D) | Check (M4) | RECAP §2 |
| Small-model size ceiling (M3), with the SCALE-DIAG S1–S4 settings | Later (own session; designer 2026-11-28: probably not crucial). Late students beat the loss-law floor by up to 3 OOM | bal/SCALE-DIAG.md §5 |
| Data wall: synthetic data grows the token stock 310T → 18,700T by 2029, so data never limits pretraining | Being rebuilt: DATA-TRAINING.md §4 (synthetic saturation, web growth, R1 sources) | DATA-TRAINING.md; AI27-bal/.scratch/size/SIZE.md |
| Bot training share in forced runs: base training FLOP grows faster than the forced fleet (the bot's training share rises 0.11 → 0.20), so software sits ~0.1–0.5 OOM below S_ref before SC while compute makes up the sum. Decide whether forced runs follow the AIFM's own compute-by-use split | Stage 1 follow-up | bal/BAL-TASKS.md; AI27-bal/.scratch/s1b/S1B.md; MIX1 swpaired tables |
| Stage 1 confirmation on tl-fast and tl-slow (central is fitted: MIX1), plus observer runs, on the final code | Stage 1 follow-up | bal/HANDOFF-CALIBRATION.md §2 |
| World: the lead NPC lab shows a research agent (milestone 2) by mid-2026 in ~half the seeds on every timeline, so US stage 1 / concern / China's collective fire before Nov 2026. Cause: the per-draw coverage curve (covS, covTop; workfit.ts:85-91, :568) puts coverage near 0.5 at the start. Place the curve so start coverage = the AIFM's 2025 automation fraction | Stage 1 follow-up (world) | AI27-bal/.scratch/w1a/W1A.md |
| World: the NPC lead lab reaches ASI ~10 y before the AIFM in long (slow-tail) draws (observer seed 2027: 2035.6 vs 2045.4) | Stage 1 follow-up (world) | NPC-FIX follow-up; refG/refS tails |
| Re-measure Stage 1 after the market's shared agent tokens table (D19, K2: internal AI FTE per H100e ~19.5 → ~5) lands on master | Stage 1 follow-up | market session ai27-d8; design/market/DECISIONS.md D19 |
| Default start: product upkeep (6.07 team-wk/wk) exceeds the engineers' build capacity (6.05) by ~day 60, so builds stop under the default order (found by fix-cp3, research.ts). The saf day-400 fixture too: upkeep 6.33 (monitors 2.0 of it) vs capacity 6.16, so every RL suite decays 3% a day-share and a finished suite build/hardening misses its preview (CP3: the UI D6 case adds engineer teams) | Check (balance/market) | AI27-l8 fix-cp3 report; departments/build.ts |
| Per-timeline horizon law (built, unused) | Parked (raise only if M4 shows it blocks calibration) | bal/FIXC-TRANSLATION.md §6 |
| Idea diminishing returns within a project (R2.4 option D) | Parked (raise only if M4 shows it blocks calibration) | BAL-TASKS.md; bal/STAGE1-DESIGN.md |
| Registry housekeeping: 9 comment/code mismatches (§B), 12 duplicated constants (§C), closure-held effects (§D), target re-triage (§E), one-offs (§F); the B6 target discussion | Parked | bal/B5-QUESTIONS.md; bal/B6-PREP.md |
| Data and training calibration movers (DATA-TRAINING, calibration session; measure before judging): (1) eval timing without the 7/14/21-day floor and with tokens scaled by the model's horizon, RefBot SC dates were a knife edge; (2) the stream's pool share = its useful cap (about 9-20%, was a fixed 15%); (3) the fQ drag is gone: RefBot bases from 2026 gain +0.08 to +0.11 OOM; (4) the reference compute split's synthetic share folded into experiments (56%, was 35%); (5) copyright exposure now priced on the true web (about 107T, not 270T); (6) does the data wall bind in the 2030s with the 100T web growing 7%/yr and kappa 2 | Later (calibration) | DATA-TRAINING.md §9–10; data/R1-sources.md |
| Licence price per token ($2B per T tokens, placeholder), below the about $22B/T implied by the Bartz settlement (a damages figure) | Decide [D] | DATA-TRAINING.md §9 (R1 c); data/R1-sources.md |
| kappa = 2 (synthetic rephrasings per unit of real text; P10 adds 2 per unit), users' words weight 0.2 and web growth 7%/yr (Epoch range 0-10%) | Decide [D] (kappa); the others sourced | DATA-TRAINING.md §9 (R1 b); data/R1-sources.md |
| Physical-world data (robots, wet labs) for PHYS and BIO: the post-ASI bottleneck, grows at physical rates, cannot be synthesised | Later | DATA-TRAINING.md §9 |
| Rephrasing compute (about 100 H100e at the start) is neither charged nor shown as a line; the stock's tooltip mentions it. Charge it if it ever matters | Parked | DATA-TRAINING.md §9 (T5b leftovers) |
| RefBot is ousted before ASI on the first CAL seed in every timeline: fast 2029.0, central 2028.3, slow 2028.3 (dataspec e803cac6, 2026-12-01); the same on master before the data rebuild (central 2028.5, slow 2028.25). BOTS-RESULTS had 1 ousted in 10 seeds, so ousting looks far more common since (corporate-structure work?). It also hides everything after 2029 from bot measurements (data wall, continual learning) | Later (designer 2026-12-01) | design/data/DATAWALL-AFTER.md, design/data/DATAWALL-BEFORE.md |
| Games ~15–25% slower after the data/evals/stream rebuild (SIMCACHE off, same load: finance 120 vs 106 CPU-s, directorEndings 67 vs 54 against master bf10bb32). Suspects: new daily work (RefBot's stream cap and data-wall checks, fresh tokens, the text stock). Count the work with coarse timers, not profiles | Later (designer merged first, 2026-12-01) | DATA-TRAINING.md §10 |

## NPC labs

Spec [npc/NPC-LABS.md](npc/NPC-LABS.md); build log archive/npc/NPC-TASKS.md (merged 98e690c).

| Item | Kind | Detail |
|---|---|---|
| N13 shape checks (spec §14) as a script and dashboard tab | Later | archive/npc/NPC-TASKS.md |
| Calibration comparisons: finance, serving, calib, ws4 T3/T4 | Later | archive/npc/NPC-TASKS.md (merge row) |
| Release lags are design values; source them from system cards | Later | npc/CAST-2025.md §9 |
| The market has no established-product effect (leader start chat users 610M vs ≈ 700M) | Later | archive/npc/NPC-TASKS.md |
| Premium-poaching setback size | Check | archive/npc/NPC-TASKS.md; archive/npc/MERGE-MASTER.md |
| Tool capability bars: questions 2–6 | Check (N4 may have settled them) | npc/TOOL-REQUIREMENTS.md; archive/npc/N4-RESULT.md |
| Rival distillation into the player (balance fix E) | Later | memory ai27-balance-deferred |
| NPC labs have no data-centre sites (count only through the outside-world waits) | Later | DATACENTERS.md; dc/CALIBRATION-NOTE.md |
| Hours a capacity-short NPC lab turns away (B6) go mostly to open-weight hosts, which have no capacity limit (China 41–50%, Wolderfield 30–48% in the reference run): US shares of China 3.6% → 17% by mid-2028. Decide whether hosting open weights needs a limit or a price that rises with load | Decide (designer; calibration) | MARKET-V4.md B6 row |
| Pellory's placeholder numbers (30k H100e, 3-month lag "capability unknown") and the race-pressure band they pin at 1 all game (npc/risk.ts) | Later (numbers pass) | npcLabs.ts:262–275; AUDIT.md #8 |

## Data centres

Spec [DATACENTERS.md](DATACENTERS.md); calibration [dc/CALIBRATION-NOTE.md](dc/CALIBRATION-NOTE.md) (merged 47ee6fc6).

| Item | Kind | Detail |
|---|---|---|
| Bot competence and spend size (≈ $300B of gas campuses by mid-2027 in seed 1) | Later (calibration) | dc/CALIBRATION-NOTE.md "Bots" |
| Design values with no per-project data: rush power, fast-track price, crash premium, community package, opposition odds | Parked | dc/CALIBRATION-NOTE.md; research/23 §8 |
| Grid-wait and turbine-wait easing 2027–30 | Parked | dc/CALIBRATION-NOTE.md |
| Sites abroad (Gulf-style): sovereign money paired with an overseas campus; cheap power and fast builds against export-control and security risk (the US government's trust). Replaces the dropped sovereign partner | Later | corp/CORPORATE.md §5.6 |

## Market and revenue

Spec [MARKET-V4.md](MARKET-V4.md) (the old [archive/MARKET.md](archive/MARKET.md) is superseded); checkpoint report archive/MARKET-CP.md.

| Item | Kind | Detail |
|---|---|---|
| Vetted "Usage terms" link and an explicit Chat free-tier picker are not on the screen | Later | archive/MARKET.md |
| Buyers turned away by a full rival who re-choose a player product join its queue on its models in the mix of its own work (MarketMix.depTierW), so a model new to the lineup gets none of them until its own work grows, and a better offer wins more of them at once, on the cheaper tiers (day-622 save, Aedile-1.0 into Enterprise's main slot: own work unchanged the next day, buyers from full rivals 1.03B → 3.05B work-hours a year, next-day revenue +$9.6B). Decide whether they buy by the offer's tier mix (the choice's) instead: some would then sit on a big low-margin model, low in the queue, and adding such a model could lower the next day's earnings (queueRules Q2) | Decide | MARKET-V4.md "Serving", task S; worldfx/revenue.ts playerBuyers |
| Calibration list from the market-v4 dashboard (master eb2167fd, 2026-12-01; 5 RefBot games: tl-central seeds 2027/7/42, fast, slow). Suggested order: (1) **the start depends on the seed**: day-0 business spend $4.7B / $0.27B / $0.07B (seeds 2027/7/42) because the sector coverage threshold sits on the per-game superhuman-coder draw (gSC 31.8–41.4) on a steep curve (COVER.s 0.8) — anchor it to the start / sourced 2025 coverage; (2) **adoption lag**: business AI work trails its target by 30–40% (TAU_WORK 0.4 y) — US share of work mid-2026 1.56% vs 1.7–2.7%, world business spend mid-2026 $19B, mid-2027 $112B, leading lab 2026 $11.6B vs F7 36–67, 2027 $20.4B vs F11 98–182; (3) **markups and serving cost**: flagship lists at ~Sonnet's price ($6.6/M out end-2026 vs $40/$20/$10 tiers), rival margins 34–56% vs reported 60–85%, player at the price floor from 2028 (GOING_MARKUP, U_DECODE); (4) **open-weight hosts have no capacity limit**: they take 44–90% of turned-away work in 2028 and up to 56% of US AI work (design decision); (5) **Chat**: biggest app 701M → 423M users by end-2026 (vs ~900M), subscribers at their limit 22–43% end-2026 and 74–95% by 2029 (source < 5%); (6) US unemployment flat at 4.3% until 2028 (layoffs inside attrition); engineers' capacity below product upkeep days 10–240 in seed 2027; RefBot never opens Vetted (~$1–4B/yr forgone) | Later (calibration session with the designer) | [MARKET-V4-CAL.md](MARKET-V4-CAL.md) (item rows with causes and candidate knobs), dashboard diagrams/MV4-cal-eb2167fd.png; MARKET-V4.md "Calibration (minimal)" |
| Product and lineup popovers freeze the UI 2–7 s per open at day 900 (playtest 2026-12-01): each option runs a year-ahead `editDelta` (1–3 s) against the shared `marketBase`; the "before" year is recomputed per option and the adoption-by-level step (`meanCohorts`/`stepCohorts`, 98 markets × 365 days) dominates. Target well under 1 s with identical results. The UI side (previews only on hover, cached per day) is done | Speed (market owner) | measurements C:/tmp/playtest-1201/perf/FINDINGS.md (pre task S) |
| 2027 revenue $73B vs ≈ $140B sourced (F11) | Check (after M4) | bal/B6-PREP.md |
| Sector value per $ of revenue rises in the game, falls in the sources (VAL) | Check | archive/V3-TASKS.md |

## Safety

The safety rework (2026-12-01 to 12-02) is built: the system as built is design/safety/AS-BUILT.md, the log design/safety/SAFETY-TASKS.md. Rows below say which task resolved each old item.

| Item | Kind | Detail |
|---|---|---|
| `player.safety.disagreements` has two writers (system:research and system:safetyResearch). Both systems are now folded into one safety system (H11); confirm the list has one owner in the flow baseline at the next regeneration | Check (probably done by H11) | design/safety/SAFETY-TASKS.md (H11); safety/disagreement.ts |
| ~~Over-confident beliefs~~ done by the belief rule (H9, H9b; choice B4) | Done | design/safety/SAFETY-TASKS.md |
| ~~S5 option (a): instruments get harder with capability~~ dropped (CHOICES B5: no source, not added) | Dropped | design/safety/CHOICES.md |
| S4 re-judge; the S4 band 0.55-0.85 has no source | Safety calibration (below) | archive/RD-AUDIT/REVIEW-FIXES.md; archive/PROGRESS.md |
| ~~Monitor stop rate vs SR-12~~ replaced by the one stop function (H4) and the watcher rule (L2); its calibration is in the list below | Done | design/safety/SAFETY-TASKS.md |
| ~~Sandbagged discoveries should read "nothing found" (SABREAD)~~ done by the safety rework R6 | Done | design/safety/SAFETY-TASKS.md |
| F6 persistence of SCHEME through a standard safety run: healing now reads the owned Safety training item's per-world truth (R5b); seed-1 probe 0.78 to 0.68, still below the sourced ~0.8. Closing it is a design bet | Safety calibration (below) | scripts/v2/safetyrates.ts; design/safety/FOR-DESIGNER.md |
| ~~Safety line pacing T1 vs T1/2~~ resolved by the safety rework R3 (T1 = one clean pass; designer A1 2026-12-01) | Done | design/safety/SAFETY-TASKS.md |

### Safety calibration (with the designer)

From design/safety/FOR-DESIGNER.md "For the calibration session"; tools: design/safety/STANDIN.md (safety alone, open loop).

| Item | Kind | Detail |
|---|---|---|
| Framework (L5): a triggered misalignment or AI-R&D rule puts AI staff at Strict (about 7% slowdown) and training waits for a concluded deep look (C5); training pauses will appear | Safety calibration | FOR-DESIGNER |
| Restrain costs: a product at Standard pays x0.91 capability for misuse classifiers; Locked down cuts 75% of usage. Check against the source | Safety calibration | FOR-DESIGNER (restrain.png) |
| ~~Monitor upkeep leaves the breakaway start short of engineers~~ fixed in L14 (upkeep scales with the monitor's spend) | Done | design/safety/SAFETY-TASKS.md |
| Residual leak: an instrument's `built.oom` is set from the true capability at validation and feeds the believed reliability of unmeasured models (small) | Bug (safety, small) | design/safety/SAFETY-TASKS.md (cleanup B) |
| Safety research pace (A1) and the version law (r = 0.25, first-version mean 0.15 logit: two design values) | Safety calibration | FOR-DESIGNER; R4 |
| Beliefs (H9): ranges at day 400; RefBot's monitor coverage and what live monitoring tells you | Safety calibration | FOR-DESIGNER |
| Sabotage (R6): rates and visibility changed; give-ups no longer lower believed programme odds | Safety calibration | FOR-DESIGNER |
| Hidden world (DL3): one link factor replaces six latents; E19 successor/AF chain 5-15% weaker in hard worlds; rival misalignment at ASI 0.31 / 0.45 / 0.53 / 0.57 (easy to hard) | Safety calibration | FOR-DESIGNER |
| Escapes (H6, B2): a caught escape is stopped; hidden copies surface only through traffic; the rogue ending's frequency moves | Safety calibration | FOR-DESIGNER |
| Readings (H8): release evaluations read once, internals at release, monitor noise follows the square root of coverage, the hidden audit and research readings are gone | Safety calibration | FOR-DESIGNER |
| Internal stop rates fell (the half-coverage floor was removed, H4); check against the sources | Safety calibration | FOR-DESIGNER |
| Day-900 RefBot fixture: believed sight limit "none" (only weak start instruments); is RefBot under-researching or are the start instruments too weak | Safety calibration | FOR-DESIGNER; SAFETY-TASKS CP1 |
| Player misalignment slightly lower (about 7 failure modes per line removed, DL1); win bands per alignment level need re-measuring | Safety calibration | FOR-DESIGNER |
| Nearly every incident opens a deep look (believed rates are tiny); revisit the surprise threshold if incidents become common | Safety calibration | SAFETY-TASKS L6 |
| Side-find odds (discovery 0.15 / 0.05, internals spill 0.1) and METHOD_MAX 2 are design values with no source | Safety calibration | SAFETY-TASKS R9, R5b |
| End screen: check the "Planted vs real" range (100% on the day-900 game: grid saturating at 1.0?) and the methods-at-scale prior | Safety calibration | SAFETY-TASKS DL8 |
| CPU: the watcher rule costs about 5-7% of tick time; fixture regeneration takes ~1m47s; stand-in recording is stale after any change to the game before safety | Later (speed) | SAFETY-TASKS L2, L14; STANDIN.md |

## UI

From the R&D UI phase follow-ups (archive/RD-AUDIT/UI-BUILD.md) unless noted.

| Item | Kind | Detail |
|---|---|---|
| Products tab: `FeatureTip` (src/ui/v2/panels/Products.tsx) grew to complexity 29 (baseline 24) around 2026-12-01, so `npm run metrics` fails on master. Split it into named pieces with no visible change when the Products tab is next worked on; don't raise the baseline | Bug (owner: next Products work; designer 2026-12-02) | `npm run metrics`; noted by the dataspec and safety task logs as "master's" |
| ~~SAFETY's model picker could start on a model that runs nowhere~~ fixed at CP3: running models first, then by risk (spec: 'your riskiest running model') | Done | design/safety/SAFETY-TASKS.md CP3 |
| Evals tab still shows raw levels (OQ-6) | Check | UI-BUILD |
| Two registry limits have no readout where they bind: `research.rePerProject` (Research › Projects), `response.hardenFloor` (Safety › Cases: the readout now exists (L8) but the UI test's incidents carry no automatic fix, so it never renders there; give the test an incident with `fix.family`) | Bug (KNOWN in uitest R10) | UI-BUILD; test-audit/G7-report.md |
| Retire version preview says ok for a version in a live lineup; the act then refuses it | Bug (small; KNOWN in uitest F6c) | test-audit/G7-report.md |
| Lab › People: each action click takes ≈ 1.2 s in the app (13 clicks ≈ 16 s of uitest) | Check (performance) | test-audit/G7-report.md |
| ~~SAFETY › Safeguards as the one home for monitors, safeguard level, KYC~~ done by L12 (Restrain tab, KYC on PRODUCTS) | Done | design/safety/SAFETY-TASKS.md |
| Race (now on Powers) "YOU · Atlas-2.10": which model the lead is measured on (the NPC merge rebuilt lead measurement) | Check | UI-BUILD |
| Race full fix: one continuous-clock lead measure for every lab (lagDays on the stepped line is not additive: US lead over China ≠ sum of the lanes), stored report errors (removes the leadDays leak of China's true lag), a stored player-estimate history so the Powers China spark returns, explicit truth twin for tension/talks/end screen, one rule for theft odds (estimate vs truth), re-base the attention lag | Later | archive/uifix/RACE-DIAG.md |
| Overview is the Hub only since the race moved to Powers (2026-11-29): anything else belongs there? | Decide | archive/uifix/TASKS.md |
| Needs-you tags on > 20% of weeks in a RefBot game (owe 67%, trainingIdle 50%, runway 50%, boardLow 33%, newerModel 32%, chipsIdle 22%): kept as fixable; re-measure with a competent bot and raise thresholds that stay high | Check | archive/uifix/TASKS.md |
| Star Hire preview says "no project moves today" for a lasting taste gain | Bug | bal/RECAP-2026-11-27.md §2.6 |
| Skipped readouts: revenue history per product, rival price per sector, win-back previews, licence sellers, spy estimate | Later | UI-BUILD |
| SL1–SL5 labels dropped (mapping not sourced) | Parked | UI-BUILD |
| Codex says "rivals are simplified" (decided 2026-11-16) | Check | archive/LIMITS.md |
| Regenerate GLOSSARY.md (`lint-ux --doc`) after the data-centre and NPC merges | Parked | ux/GLOSSARY.md |

## Finance and model

| Item | Kind | Detail |
|---|---|---|
| Supplier terms follow your equity access (spec §5): not built | Later | FINANCE-V3.md §5; archive/FINANCE-BUILD.md |
| FIN4 partner guarantee | Later | archive/FINANCE-BUILD.md |
| Relations C6 "Open weights" has no trust-vote version | Check | archive/FINANCE-BUILD.md |
| Continual learning ("later idea") | Later | MODEL-V3.md §4.6 |
| Dead fields RD-C04 / C05 / C07 and the P26 placeholder | Check | archive/V3-TASKS.md |
| RefBot release suites wait 29-89 d in a year while the ready-date preview says 14-24 d (evals EV9: a full suite is 14 d at full staffing): staffing/queue question, or preview ≠ effect | Check (KNOWN in evals EV9) | test-audit/G2-report.md |

## Future phases

| Item | Kind | Detail |
|---|---|---|
| Medium vision (build target): US labs only, 2023 start, first post-ASI stages, setup cleanup | Later | vision/MEDIUM.md |
| Far vision: play any actor, start 2015–2023, play past ASI, configurable worlds | Later | vision/README.md, ACTORS.md, TIME.md, WORLDS.md |
| Endings: post-ending play; a 2015–2025 prelude | Later | memory ai27-endings-direction |
| Physical-world data (robots, wet labs) for PHYS and BIO: the post-ASI bottleneck, grows at physical rates, can't be synthesised | Later (designer 2026-12-01) | DATA-TRAINING.md §4.6 |

## Housekeeping

| Item | Kind | Detail |
|---|---|---|
| `scripts/v2/_w1b/` stays tracked only because balance/params/worldfx.ts names it as `fit.script`; re-point to a committed script, then delete (the other `_*` dirs were removed 2026-11-28; `_mk6` went with the Nash prices in MARKET-V4 B4) | Parked (balance session) | test-audit/P1b-report.md |
| Untracked scratch in the main checkout: `scripts/v2/_sabtmp/`, `design/ux/mockups/_icons-compute.txt`, `_render-compute.html` | Parked | — |
| Leftover folders (not worktrees): AI27-npc (locked at removal), AI27-compute, AI27-rd, AI27-rf-s2, two `AI27-agent120-*.log` folders | Parked | — |
| Balance docs still link to `../AI27-vision/...` and to docs now in archive/; fix when that session ends | Parked | BAL-TASKS.md; bal/HANDOFF-CALIBRATION.md |
| Remove `lab-*`, `cal*` worktrees after the balance session; perf worktrees with the speed-up decision | Parked | scripts/tools/clean-worktrees.sh |

## Tests

The 2026-11-28 test audit ([test-audit/TEST-AUDIT.md](test-audit/TEST-AUDIT.md)) classified every failing check; the
19 uitest failures listed here before were fixed, re-derived, deleted as stale, or are the UI bugs above. Known
deviations print WARN (`KNOWN` in scripts/v2/lib.ts and uitest.mjs) and point at a row in this file. Rules for new
tests: [TESTING.md](TESTING.md).

| Item | Kind | Detail |
|---|---|---|
| Full tier ran 57.8 cpu-min vs its 18 budget on 2026-12-01 (pt branch, machine load 93%): finance 440/140 s, hygiene 281/100, worktypes 194/70, directorEndings 166/60, sanity 430/300. Load or a real slowdown (market store, per-market rival lines, weekly history)? Settle with a same-time A/B of one or two scripts vs master, cache off, on a quiet machine | Check (designer: open) | .simcache/last-run.json on the pt worktree |
| distribution S2 "partner customers get serving only once the product's own are served" fails on master dabb199f too (api partner 0.08, enterprise 0.09 served) | Check | scripts/v2/distribution.ts |
| The day-400 fixture has no safety scientist staffed on a line (safetyideas F44 had to staff one) | Check | test-audit/G2-report.md |
| One `cloneGame(setup)` helper in lib.ts to replace the local build-once-and-clone copies in ~10 scripts | Parked (cleanup) | test-audit/G1, G3 reports |
| The reference-path lint (worktypes: no player mechanism reads frontierFlop, hRef, shareRefAt …) and the other rule-guard greps belong in a lint-* script | Parked (cleanup) | test-audit/P1c, G2 reports |
| Back-of-envelope estimates (`npx tsx scripts/v2/estimates.ts`, ≈ 2 s, in quick): 28 of 76 out of band on 2026-11-28 — the balance/money sessions' list to work from (design/estimates/E1a, E1b, E2m, E2s reports) | Later (balance session) | design/estimates/TASKS.md |
| Estimates extractions still deferred: the NPC target-lag + relax step (src/engine/v2/npc/lab.ts ~90/~139, after the balance branch fit-npclag lands) and `aiFteOf` (departments/workfit.ts ~355, after the market branch mkt lands); they unblock T2.labour.SCband, China trailMean, W.hireRate10 | Later | design/estimates/MAP-A.md (c), (d) |
| The kW-per-H100e step (×0.944 a quarter) is still inline in finance/plan.ts (96, 261, 272, 285) and compute/forecast.ts:9: call compute/power.ts `kWPerH100eAt` | Parked (cleanup) | design/estimates/E2m-report.md |
| danger.ts KAPPA_ITEM / KAPPA_RD repeat the literal 0.8; naming it needs balance/params/safety-data.ts to re-point its two text anchors first | Parked (balance session) | design/estimates/E2s-report.md |
