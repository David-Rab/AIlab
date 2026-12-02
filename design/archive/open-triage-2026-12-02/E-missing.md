# E: "for later" items outside design/OPEN.md and not covered by a row there (read-only sweep, 2026-12-02)

Compared against design/OPEN.md and C:/tmp/open-triage/OPEN-archrefresh.md. Kind is a guess. Items answered by a later decision may still show as open in their source doc; not judged.

| # | Item | Source | Kind |
|---|---|---|---|
| 1 | `npcMisalignment` 12-seed check "median M at ASI within 0.02" fails for medium (0.449 vs 0.42) and central-hard (0.514 vs 0.492) since DL1; it is calibration inside a test, to move to the calibration report (R10/H15 cleanup) | design/safety/SAFETY-TASKS.md:70 | Later (calibration/test cleanup) |
| 2 | Safety FOR-DESIGNER: two old catalogue-only effects removed (jailbreak x3 misuse demand, forensics "benign" weight); alternative "re-add as mechanisms" | design/safety/FOR-DESIGNER.md:40 (row 8) | Later |
| 3 | Safety FOR-DESIGNER alternatives not taken: negative research findings no longer weaken safeguards (turn back into events); withholding a found blind spot costs nothing (add exposure risk); auto hardening only after reward-hacking incidents (add "notices tests") | design/safety/FOR-DESIGNER.md:41-45 (rows 2, 13, 14) | Parked |
| 4 | World run findings (a): China's lab overtakes the US in slow runs, median end gap -23 months | design/world/WORLD-TASKS.md:127 | Check |
| 5 | World run findings (c): many runs end early in misaligned takeover/catastrophe at medium alignment | design/world/WORLD-TASKS.md:127-133 | Check |
| 6 | Dashboard follow-up: wire public/usgov/china into the History (concern vs Pew) and Reactions rows | design/world/WORLD-TASKS.md:137 | Later |
| 7 | Government as a customer (defence contracts) "belongs to the product markets later" | design/world/OUTSIDE-WORLD.md:261 | Later |
| 8 | OUTSIDE-WORLD open questions Q3 (laws list right set?), Q4 (hiring pull: one approval or separate researcher standing), Q5 (fold evaluators/Safety Index) | design/world/OUTSIDE-WORLD.md:380-386 | Decide (may be settled by the build) |
| 9 | Corp: `startOf` is a transitional alias of `positionOf` in board.ts; switch and delete | design/corp/CORP-TASKS.md:32 | Parked (cleanup) |
| 10 | Corp: owner budget for any start whose controller is a company (engine, not only startFinance); C6 shows it | design/corp/CORP-TASKS.md:32 | Later |
| 11 | Corp: Azimuth custom-chip commitment lands in 8 quarters (first year ~4x leader revenue); spread over the 6-year deal like cloud; bots' `exclusive: true` silently dropped when not on offer | design/corp/CORP-TASKS.md:29 | Bug/Later |
| 12 | Corp: old fixture names start-challenger/start-spinout to start-safety/start-breakaway; the two uitest fixes at 660cf7ac not re-run in a browser | design/corp/CORP-TASKS.md:32,47 | Check |
| 13 | Market: serving cost may be too high (decode utilisation 0.07); "separate, later check" | design/MARKET-V4.md:327 | Check |
| 14 | Market: V6 (one shared token table; internal research agents keep their own table) not done | design/MARKET-V4.md:82 | Later |
| 15 | Market: usage data still reads the assisted-hour profile for every channel (left out of B1 on purpose) | design/MARKET-V4.md:418 | Later |
| 16 | Market cal #13: engineers vs upkeep, upkeep > capacity days 10-240 in seed 2027 only; cause 4 engineer units, low SWE coverage at start (OPEN has a default-start upkeep row; possible overlap) | design/MARKET-V4-CAL.md:20 | Check (possible duplicate) |
| 17 | Data: copyright exposure priced on the true web (~107T) "accepted; flagged for the money calibration" | design/DATA-TRAINING.md (T5 follow-up 5, ~line 170) | Later (calibration) |
| 18 | NPC misalignment open questions Q1-Q7 (statistic, M_world offset, k option B, lead pressure from small lead, NPC start incident rate / RIVAL_SITE.usage, z_lab fixed vs redrawn, theft rule) | design/npc/MISALIGNMENT.md:238-262 | Decide (may be settled by the NPC merge) |
| 19 | Tool requirements Q1: agent mode 120 vs 240 min (AGENT_TASK_HOURS 2 vs 4 h changes the player's game). OPEN covers Q2-6 only | design/npc/TOOL-REQUIREMENTS.md:55-60 | Decide |
| 20 | Vision MEDIUM open questions 1-8 (naming pass, lab kinds, who government/public react to, real dates vs mechanisms, end rule, loss of control final?, post-ASI content, physical ceilings shift 2030s) | design/vision/MEDIUM.md:169-178 | Decide |
| 21 | Vision TIME questions 1-8 (2023 as first start, real dates, missable paradigms, capability scale below 0, which post-ASI world first, player's role post-ASI, calendar end, logistic ceilings) | design/vision/TIME.md:113-125 | Decide |
| 22 | Vision ACTORS: academia `pipeline`/`publishLagDays` never read; "publish what they learn" not built | design/vision/ACTORS.md:49 | Parked |
| 23 | MODEL-V3 open questions: nine domains enough, seventeen traits, price policy as markup tiers, usage data in V5 or later | design/MODEL-V3.md:600-606 | Decide (likely stale) |
| 24 | FINANCE-V3 open questions: rival exit by license-and-hire as default; big-tech division budget rule (OPEN has the division cash row only); [D]/[fit] numbers | design/FINANCE-V3.md:341-345 | Decide (likely stale) |
| 25 | Music: designer's listening verdict awaited; prototype C:/tmp/music not in repo; integration needs worker render, on/off + volume in settings; game-state reactivity deferred (slow drift only) | memory ai27-music-direction | Later/Decide |
| 26 | Leftover worktrees AI27-hours(-t,-x,-cal) hold node_modules junctions; unlink before removal (OPEN housekeeping does not name them) | memory ai27-market-v4-direction | Parked (housekeeping) |
| 27 | Untracked temp files: ../AI27-corp-c7a scripts/v2/_c7atmp.ts, _c7adbg.ts; worktrees AI27-cp1-master, AI27-saf-cp1b with scripts/v2/_cp1a.ts (OPEN names `_sabtmp` only) | design/corp/CORP-TASKS.md:31; design/safety/SAFETY-TASKS.md:92 | Parked (housekeeping) |
| 28 | Code TODO: scripts/v2/finance.ts:1179 constructed version of the 6-year site-wait check from siteSchedule (full tier only). This is the only TODO/FIXME/LATER in src+scripts | scripts/v2/finance.ts:1179 | Later (test) |

Probable overlaps with OPEN if read loosely: #16, #19 (partly), #24.

## Unmerged branches (git branch --no-merged master)

| Branch | Last commit | Subject | Guess |
|---|---|---|---|
| archrefresh | 2026-12-02 | OPEN.md: FeatureTip note; architecture S1 done, S2 waiting on designer | live, awaiting merge |
| cal | 2026-11-28 | Overnight: supporting tables and diagnoses under design/bal/overnight | memory says overnight diagnoses unreliable; likely dead |
| cal-bot | 2026-11-27 | Stage 2 tooling: forced aifm-money, finance/staff series, realistic-fc policy, s2check | unmerged tooling, possibly valuable for Stage 2 |
| fix-f1 | 2026-11-28 | WIP (abandoned): F1 attempt stopped to merge master first | abandoned |
| mkt | 2026-11-28 | market: K3b done in the task table; notes | superseded by market v4, likely dead |
| mkt-k2 | 2026-11-28 | K2: back-of-envelope estimate of hours/tokens chain, 29 registry rows | superseded, likely dead |
| mkt-k4 | 2026-11-28 | K4: world reads AI work from the chain (employment formula, CR) | superseded, likely dead |
| proto2-bestprice | 2026-11-29 | Prototype 2: surplus choice, best-response prices | dead prototype |
| proto3-p0c | 2026-11-29 | Prototype 3 (P0c): hours by level, whole-offer buyers | idea adopted via hours branch; dead |
| speed | 2026-11-28 | Speed: MK-7 rationing re-runs keyed on buyer group | perf finding; possibly dead after market v4 single store |
| worktree-agent-aa7d33bc16892b79c | 2026-11-29 | Prototype: band price scale from buyer's side | dead prototype |
