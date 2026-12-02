# Triage: NPC labs, Data centres, Market and revenue, UI (OPEN.md lines 71-110, 151-171)

| # | Row | Status | Evidence | What's left or why | Drop? |
|---|---|---|---|---|---|
| N1 | N13 shape checks (spec §14) script + dashboard tab | OPEN | archive/npc/NPC-TASKS.md:33,54; no shape-check script in scripts/v2 | The script and tab were never built | |
| N2 | Calibration comparisons: finance, serving, calib, ws4 T3/T4 | UNSURE | NPC-TASKS.md:54; market v4 and finance work since then | Finance/serving halves likely folded into the market-v4 calibration list (M4). Settle by asking whether any of the four comparisons still has a reference run | maybe merge into M4 |
| N3 | Release lags are design values; source from system cards | OPEN | src/data/v2/npcLabs.ts:110,122,134 releaseLagDays still "[D] no source"; CAST-2025.md §9 item 3 | No primary source found | |
| N4 | Market has no established-product effect (leader chat users 610M vs ~700M) | OPEN (changed numbers) | Market v4 replaced the market; M4 item 5 now says biggest app 701M -> 423M by end-2026 | Number is stale; the issue is now covered by M4 item (5) | DUPLICATE of M4(5): merge |
| N5 | Premium-poaching setback size | UNSURE | src/engine/v2/npc/shocks.ts:181 poachInDays still exists | Needs a read of MERGE-MASTER.md to know the size. No change found since merge | |
| N6 | Tool capability bars: questions 2-6 | DONE (likely) | design/npc/TOOL-REQUIREMENTS.md:48: only 3 tools carry a real bar (coding 60, research 11, computer use 20); Agent mode bar removed in MARKET-V4 B4c | The table gives a proposal for each tool; only designer sign-off on the [D] values is left | yes, close |
| N7 | Rival distillation into the player (balance fix E) | OPEN | Only China-distils-player exists (actors/rivals.ts:104 shock.distill). No rival->player path found | Deferred balance item; only start with the designer | |
| N8 | NPC labs have no data-centre sites | OPEN | No site code under src/engine/v2/npc; DC campuses are player-only | Still by design (count only through outside-world waits) | maybe drop (NPC simple-shape principle) |
| N9 | Hours turned away by capacity-short NPC go to open-weight hosts with no limit | DUPLICATE | M4 item (4) "open-weight hosts have no capacity limit" | Same issue, with the same decision | merge into M4(4) |
| N10 | Pellory placeholder numbers (30k H100e, 3-month lag) and race-pressure band pinned at 1 | OPEN (partly) | src/data/v2/npcLabs.ts:273-286: compute still 0.03e6 [D] placeholder; the 3-month lag is gone (lag now follows from compute, npc/lab.ts startLagDays) | Only the 30k compute and the pinned race-pressure band (npc/risk.ts) are left; row text is out of date | maybe drop (NPC is background) |
| D1 | Bot competence and spend size ($300B gas campuses) | OPEN | dc/CALIBRATION-NOTE.md "Bots" | Calibration item, needs the designer | |
| D2 | Design values with no per-project data (rush power, etc.) | OPEN (Parked) | CALIBRATION-NOTE.md "Open sourced-parameter questions" | Nothing to build until a source exists | yes, drop |
| D3 | Grid-wait and turbine-wait easing 2027-30 | OPEN (Parked) | CALIBRATION-NOTE.md | Parked | |
| D4 | Sites abroad (Gulf-style) | OPEN | corp/CORPORATE.md §5.6 and line 55; no overseas site code in src/engine/v2 | Feature never started; a new mechanic | |
| M1 | Vetted "Usage terms" link and explicit Chat free-tier picker | OPEN | No "Usage terms" text in src/ui/v2; Products.tsx:343 shows free tier tip but no picker | Source row cites archive/MARKET.md, so it may be out of date; check against MARKET-V4 | maybe drop (small, old market) |
| M2 | Buyers turned away by a full rival join the player's queue by depTierW | OPEN (Decide) | worldfx/mix.ts:147,813; revenue.ts:6,403; MARKET-V4.md:176 | Designer decision on tier-mix vs offer's choice | |
| M3 | Calibration list from market-v4 dashboard (6 items) | OPEN | MARKET-V4-CAL.md; master eb2167fd | Calibration session with the designer. Items (4) and N9 are the same | |
| M4 | Product/lineup popovers freeze UI 2-7 s | UNSURE | UI side done per row; engine-side editDelta speed-up not seen; revenue.ts/mix.ts changed after 12-01 (task S store 98474a75) | Re-measure the popover at day 900; the pre-task-S FINDINGS may be stale | |
| M5 | 2027 revenue $73B vs ~$140B sourced (F11) | OBSOLETE / DUPLICATE | bal/B6-PREP.md is from the old market; M3 item (2) restates F11 with market-v4 numbers ($20.4B leader vs 98-182) | Covered by M3(2) | merge |
| M6 | Sector value per $ of revenue rises in game, falls in sources (VAL) | OBSOLETE (likely) | Cites archive/V3-TASKS.md; finance v3 story-based valuation replaced it | Re-check only if valuations look off after finance v3 | yes, drop |
| U1 | SAFETY model picker | DONE | design/safety/SAFETY-TASKS.md CP3, commit 999f7331 | struck through | |
| U2 | Evals tab still shows raw levels (OQ-6) | OPEN (unclear) | src/ui/v2/panels/Evals.tsx:222,270 still print "levels" and a Level column | Depends on what "raw" means; the designer must say if the Level numbers are wanted | maybe drop |
| U3 | Two registry limits without readout (rePerProject, hardenFloor) | OPEN (half) | rePerProject: no <Limit id> in src/ui/v2 (only limits.ts:24). hardenFloor: readout exists at SafetyIncidents.tsx:248 | rePerProject still has no readout on Research > Projects; the UI test needs an incident with fix.family | |
| U4 | Retire version preview says ok for a version in a live lineup | OPEN | models/actions.ts:251-256 preview never checks; deployments.ts:183-191 refuses it | Small bug: the preview needs the same refusal check | |
| U5 | Lab > People action click ~1.2 s | UNSURE | G7-report.md:17 measurement is from before the safety/data merges | Re-time one click; no code change seen | |
| U6 | SAFETY > Safeguards as one home | DONE | struck through; design/safety/SAFETY-TASKS.md L12 | | |
| U7 | Race "YOU · Atlas-2.10": which model the lead is measured on | DONE | src/ui/v2/panels/Race.tsx:42,73: "you" = bestMeasuredVersion (UB-F); Race now on Powers | | |
| U8 | Race full fix (continuous-clock lead, stored report errors, etc.) | OPEN | archive/uifix/RACE-DIAG.md; observe.ts:136-142 still uses lagDays per lane | Whole redesign still to do | |
| U9 | Overview is the Hub only: anything else belongs there? | OPEN (Decide) | Overview.tsx last changed 2026-11-29 | Designer decision, no code needed | maybe drop |
| U10 | Needs-you tags on >20% of weeks in a RefBot game | OPEN | archive/uifix/TASKS.md | Needs re-measure with a competent bot; also depends on the bot | maybe drop |
| U11 | Star Hire preview says "no project moves today" for taste gain | DONE (likely) | departments/teamActions.ts:112 now says "star taste acts on new ideas: no project is finding ideas"; RD-B18 commit 8c2a541f (B34 one star taste) | Only the case when no project finds ideas keeps a "no project" line, which now explains why | |
| U12 | Skipped readouts (revenue history per product, rival price per sector, win-back previews, licence sellers, spy estimate) | OPEN | archive/RD-AUDIT/UI-BUILD.md | Five small readouts; market v4 may have made some (win-back) obsolete | maybe drop in part |
| U13 | SL1-SL5 labels dropped (mapping not sourced) | OPEN (Parked) | UI-BUILD | Nothing to do without a source | yes, drop |
| U14 | Codex says "rivals are simplified" | DONE | src/data/v2/limits.ts:48 registry limit rivals.simplified, home codex | | |
| U15 | Regenerate GLOSSARY.md after DC and NPC merges | DONE | design/ux/GLOSSARY.md regenerated 95a3cf94 (2026-12-01) and edited 04aaf008 (12-02), after both merges | | |

Note: NPC rows N1..N10 numbered in order (OPEN.md has 10 NPC rows after the header); market rows M1..M6; UI rows U1..U15 (struck rows included).
