# Triage A-other (Cross-cutting X, Safety S, Finance F, Future V, Housekeeping H, Tests T) — 2026-12-02, master f0b0d6d9

Architecture rows are reported per branch archrefresh (28bd2742): S1 done, S2 rewritten, FeatureTip row added there.
Numbering: X = Cross-cutting rows in order; S = Safety table rows 1-8, then calibration rows 9-25; F, V, H, T in order.

| # | Row | Status | Evidence | What's left / why | Drop? |
|---|---|---|---|---|---|
| X1 | Architecture S1 data-flow check + input map | DONE (on archrefresh, not master) | scripts/v2/flow.ts, flow-baseline.json on master; design/arch/INPUT-MAP.md on archrefresh; archrefresh 28bd2742 | Row disappears when archrefresh merges | |
| X2 | Architecture S2 input map review | OPEN | archrefresh rewrites it: Q2 owner principle/theft, D1-D11 links, how to split the lab; design/arch/INPUT-REVIEW.md | Designer decisions | |
| X3 | Architecture S3a-d one owner each | OPEN | INPUT-REVIEW.md owner table; not started | Waits on S2 | |
| X4 | Architecture S4 re-filing | OPEN | scripts/v2/arch-review.ts:97 status 'later' | Quiet window | |
| X5 | Architecture S5 declared inputs + stand-in per group | OPEN (safety group done) | design/safety/STANDIN.md, merged 4838ddfe | Remaining groups; designer picks order | |
| X6 | TRAINING > Runs: restore per-run training-share -/+ | DONE | src/ui/v2/panels/Runs.tsx:192-200 `PoolShares`: a slider per running run for what it asks (data/training rebuild L1, de21ad05) | Delete row | |
| X7 | Economy shape (AI 32-44% of work, unemployment ~6%, revenue 2.5-5% GDP) | OPEN | design/world/WORLD-TASKS.md obs-quiet; nothing since | Re-employment / automation measure check; parked by designer | |
| X8 | Plans A-D gaps (plan B sabotage, plan A handoff) | OPEN | design/world/PLANS.md plan B "offensive options" parked | Parked by design | Yes: parked by refocus, no mechanism asked for |
| X9 | AI 2027 canon left in player content | OPEN | 14 hits for DeepCent/OpenBrain in src: core/init.ts:80 companyName 'OpenBrain', endings/view.ts:266 "DeepCent", data/v2/{aftermath,serving,calibration}.ts, worldfx/{economy,mix}.ts | Rename pass when designer wants | Maybe (cosmetic) |
| X10a | R1 auto-pick from open projects (empty queue) | UNSURE | Research rebuilt (RD-A03): queue + teams-wanted + `wantAuto` (models/treeActions.ts:255, planAssignment research.ts:567); auto distributes only among queued projects; tag `scienceIdle` exists (ui/v2/shell/tags.ts:40,119) | Play a day-0 leader: are science teams idle with an empty queue? | Maybe |
| X10b | P2 team card shows project/idle | UNSURE, probably OBSOLETE | Team/Lab/Research UI rebuilt since 11-17; `scienceIdle` tag covers the signal | Look at Lab > People at day 0 | Yes |
| X10c | P4 keep-hiring fills idle science targets | UNSURE | `keepHiring` target still exists (glossary.ts:292, departments/market.ts:93) | Check whether hiring ignores idle teams | Yes: small |
| X10d | M3 best-model policy for internal agents | DONE | RD-A06: departments/agents.ts:45-56 `newestInternal`, default of a package with no own pick; products have `upgradeToNewest` + `newerModel` tag | Delete the M3 part | |
| X10e | M6 start evals include the horizon | UNSURE | policies.autoEvaluate defaults true (core/init.ts:266, models/evals.ts:224); start model's horizon not checked | Check a day-0 save for bench.horizon | Yes: small |
| X10f | PR1 serving shortfall policy | OBSOLETE | Market v4 (eb2167fd) replaced serving shares with one work store/queue; premise was the old serving model | A remaining day-0 shortfall would be a market-v4 calibration item | |
| X10g | O3 first screen shows a problem | OBSOLETE (likely) | depended on R1/PR1 and the four 11-17 start types; starts are now five positions (data/v2/starts.ts:107-187) | Fresh first-screen look if wanted | Yes |
| X10h | ST1/ST2 start-type presentation (spinout, big tech) | OBSOLETE | starts replaced by lab-kind positions frontier/contender/talent/capital/scratch (starts.ts); big tech is a corporate structure (corp merge 11-28) | Covered by Balance rows on difficulty labels and big-tech division cash | |
| X10i | Follower catch-up | OBSOLETE | follower starts are positions with difficulty labels (starts.ts:17,36,81); designer accepted measured labels | Covered by Balance row "Difficulty labels per lab kind" | |
| S1 | `safety.disagreements` two writers | DONE | one writer: safety/disagreement.ts:74 (only `??=`/push site in src/engine/v2); flow-baseline.json has no `safetyResearch`; baseline regenerated 009b29b8 | Delete row | |
| S2 | Over-confident beliefs (struck) | DONE | belief rule H9/H9b | Delete line | |
| S3 | S5 option (a) (struck, dropped) | DONE (dropped) | CHOICES B5 | Delete line | |
| S4 | S4 re-judge; band 0.55-0.85 no source | OBSOLETE | balance/targets.ts:683-691 `S4.refBot.pMis` already re-sourced by CAL2-S (decision 2, says "earlier 0.55-0.85 had no source"); re-measure after the safety rework is S21 | Delete; S21 covers it | |
| S5 | Monitor stop rate vs SR-12 (struck) | DONE | H4/L2 | Delete line | |
| S6 | Sandbagged discoveries read "nothing found" (struck) | DONE | R6 | Delete line | |
| S7 | F6 persistence of SCHEME 0.78 -> 0.68 vs ~0.8 | OPEN | scripts/v2/safetyrates.ts line 53 (now a mechanism test; bands live in estimates/safety.ts, d46c232a); FOR-DESIGNER | Design bet; belongs with the calibration list | Maybe |
| S8 | Safety line pacing T1 vs T1/2 (struck) | DONE | R3 | Delete line | |
| S9 | Framework L5: AI staff at Strict ~7%, training pauses | OPEN | FOR-DESIGNER; no duplicate in OPEN.md | Calibration | |
| S10 | Restrain costs (x0.91, locked down -75%) vs source | OPEN | FOR-DESIGNER restrain.png | Calibration | |
| S11 | Monitor upkeep (struck, fixed L14) | DONE | L14 | Delete line | |
| S12 | Residual leak: `built.oom` from true capability feeds believed reliability | OPEN (small bug) | still `t.built.oom` in safety/instruments.ts:64, safeguardItems.ts:23, validation.ts:285; SAFETY-TASKS line 133 | Small fix | |
| S13 | Safety research pace A1, version law | OPEN | FOR-DESIGNER; R4 | Calibration | |
| S14 | Beliefs H9 ranges at day 400, RefBot monitor coverage | OPEN | FOR-DESIGNER | Calibration | |
| S15 | Sabotage R6 rates/visibility | OPEN | FOR-DESIGNER | Calibration | |
| S16 | Hidden world DL3 (E19 chain, rival misalignment 0.31-0.57) | OPEN | FOR-DESIGNER | Calibration | |
| S17 | Escapes H6/B2, rogue ending frequency | OPEN | FOR-DESIGNER | Calibration | |
| S18 | Readings H8 | OPEN | FOR-DESIGNER | Calibration | |
| S19 | Internal stop rates fell (H4) | OPEN | FOR-DESIGNER | Calibration | |
| S20 | Day-900 RefBot believed sight limit "none" | OPEN | SAFETY-TASKS CP1 | Calibration (bot vs start instruments) | |
| S21 | Player misalignment lower; win bands per alignment level | OPEN | FOR-DESIGNER; overlaps (not duplicate) Balance row "Stage 3 ... five alignment difficulty levels"; absorbs old S4 re-judge | Re-measure | Consider merging with Stage 3 row |
| S22 | Nearly every incident opens a deep look | OPEN | SAFETY-TASKS L6 | Revisit threshold if incidents common | |
| S23 | Side-find odds, METHOD_MAX 2 no source | OPEN | SAFETY-TASKS R9/R5b | Design values | Maybe |
| S24 | End screen "Planted vs real" 100%; methods-at-scale prior | OPEN | src/ui/v2/end/EndScreen.tsx:657 (dom 0.4-1); DL8 | Check grid saturation | |
| S25 | CPU: watcher rule 5-7%, fixture regen ~1m47, stand-in stale | OPEN | SAFETY-TASKS L2/L14, STANDIN.md; topically overlaps Balance "Games ~15-25% slower" | Operational note more than a task | Maybe |
| F1 | Supplier terms follow equity access | DONE | finance/story.ts:294 `supplierTerms`, used compute/orders.ts:13,63 ("spec §5, FIN5a") | Delete row | |
| F2 | FIN4 partner guarantee | DONE | finance/capex.ts:15 `leaseGuarantor`, :27 guarantee premium; archive/FINANCE-BUILD.md:902 (FIN4b) | Delete row | |
| F3 | Relations C6 "Open weights" has no trust-vote version | OPEN | finance/charter.ts:47 `transferVote` (channel 'open') exists, but action C6 (models/openWeights.ts:16) has no vote/approval call | Wire `transferVote` into C6 (and the open-channel deploy path) | Maybe (narrow: mission-body structure only) |
| F4 | Continual learning "later idea" | DONE | MODEL-V3.md §4.6 now says superseded, built in DATA-TRAINING; limits.ts:25 `run.stream` | Delete row | |
| F5 | Dead fields RD-C04/C05/C07, P26 placeholder | DONE | 9643d65d (C04), 564e32e6 (C05), 0b69b73e (C07); merges e8e4cdd6, 106bf6c8; data/v2/paradigms.ts:39 P26 cut; world/hidden.ts:93,116 explicit skipped draw | Delete row | |
| F6 | RefBot release suites wait 29-89 d vs preview 14-24 d (EV9) | UNSURE | evals rebuilt in data/training (de21ad05: eval timing without the 7/14/21-day floor) so premise may have changed | Re-read the evals EV9 KNOWN line in the next quick run | |
| V1 | Medium vision build target | OPEN | design/vision/MEDIUM.md | Big later item | |
| V2 | Far vision | OPEN | design/vision/README.md | Later | |
| V3 | Endings: post-ending play, 2015-2025 prelude | OPEN | memory ai27-endings-direction | Later | |
| V4 | Physical-world data for PHYS/BIO | DUPLICATE | same item as Balance row at OPEN.md line 66 (both cite DATA-TRAINING §9/§4.6) | Keep one (V4 carries the 2026-12-01 designer mark); drop the Balance copy | |
| H1 | `scripts/v2/_w1b/` tracked only for fit.script | OPEN | still tracked (before.txt, after.txt, paths.ts); balance/params/worldfx.ts:62 `script: 'scripts/v2/_w1b/paths.ts'`; worldfx/economy.ts:7 comment | Re-point then delete | |
| H2 | Untracked scratch in main checkout | OPEN (partly stale) | git status: `design/ux/mockups/_icons-compute.txt` and `_render-compute.html` untracked; `scripts/v2/_sabtmp/` exists (probe1-3.ts) but is git-ignored | Designer deletes or commits the two mockup files | Yes: trivial |
| H3 | Leftover folders AI27-npc, -compute, -rd, -rf-s2, two agent120 logs | OPEN (agent120 gone) | all four siblings exist (npc: dist/index.html; compute: full copy; rd: .vite only; rf-s2: node_modules); no `*agent120*` folders | Delete the 4 when OK'd; drop agent120 mention | Yes |
| H4 | Balance docs link `../AI27-vision/...` | OPEN | grep hits in design/BAL-TASKS.md, bal/HANDOFF-CALIBRATION.md, also bal/LABOUR-INVENTORY.md and vision/HANDOFF-BOTS.md | Fix links | Yes: trivial |
| H5 | Remove `lab-*`, `cal*` worktrees; perf worktrees | PARTLY DONE | no `lab-*` worktree listed; still: AI27-cal, AI27-cal-bot, AI27-hours-cal, AI27-speed (plus ~25 other worktrees: arch*, hours*, mkt*, l1/l5/l8, safui, rebal ...) | Broader stale-worktree cleanup decision (unlink node_modules junctions first) | |
| T1 | Full tier 57.8 cpu-min vs 18 budget (pt branch) | UNSURE | .simcache/last-run.json on master is from 2026-11-27 (quick tier); the data is on the pt worktree. Same question as Balance row "Games ~15-25% slower" | Same-time A/B vs master, cache off, quiet machine | Possibly merge with that Balance row |
| T2 | distribution S2 fails on master | OPEN | scripts/v2/distribution.ts:72 KNOWN (65fe7929) | Fix mechanism or re-derive the check | |
| T3 | Day-400 fixture has no safety scientist on a line | OPEN (worked around) | scripts/v2/safetyideas.ts:65-70 `staffLine` compensates; fixtures regenerated at 009b29b8 | Staff a line at fixture build, or accept | Yes: small |
| T4 | One `cloneGame(setup)` helper in lib.ts | OPEN | no `cloneGame` in scripts/v2/lib.ts; 39 scripts use clone patterns | Cleanup | Maybe |
| T5 | Reference-path lint into a lint-* script | OPEN | rule still in scripts/v2/worktypes.ts:220 (FORBIDDEN regex); no lint-* script has it | Move | Maybe |
| T6 | Estimates: 28 of 76 out of band (2026-11-28) | OPEN (stale count) | design/estimates/TASKS.md; estimates since extended (E3 safety rows d46c232a) | Run `estimates.ts` (about 2 s, in quick) for a fresh count | |
| T7 | Estimates extractions: NPC target-lag + relax; `aiFteOf` | OPEN, one blocker gone | `fit-npclag` IS an ancestor of master, so npc/lab.ts:136 extraction is unblocked; `aiFteOf` does not exist in src yet; `mkt` branch is not an ancestor, but market v4 merged separately (eb2167fd) so that blocker is likely gone | Do both; update row | |
| T8 | kW step x0.944 still inline | OPEN, narrowed | `kWPerH100eAt` exists (compute/power.ts:16) and is used by market.ts, sites.ts:442; still inline: finance/plan.ts:97,262,273,286 and compute/forecast.ts:9 `KW_STEP` | Replace 5 sites | |
| T9 | danger.ts KAPPA literal 0.8 | OPEN | src/data/v2/danger.ts:92,99 still repeat `* 0.8` | Re-point balance anchors first | Yes: tiny |

## Cross-checks asked for
- Safety calibration rows are not duplicated elsewhere in OPEN.md (S21 vs the Stage 3 row, and S25 vs the "15-25% slower" row, overlap only in topic). S20 differs from the Balance row on day-400 fixture upkeep (engineers' capacity, not beliefs).
- "Physical-world data": duplicate confirmed (Balance line 66, Future phases line 191).
- The FeatureTip complexity row exists only on archrefresh (UI table); not on master.
