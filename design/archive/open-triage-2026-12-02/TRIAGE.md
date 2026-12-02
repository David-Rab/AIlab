# OPEN.md triage, 2026-12-02 (master f0b0d6d9)

Detail tables per section: B-balance.md, C-npc-dc-market-ui.md, A-other.md, E-missing.md (same folder).
Row ids: X cross-cutting, B balance, N NPC, D data centres, M market, S safety, U UI, F finance/model, V future,
H housekeeping, T tests, E = notes found outside OPEN.md.

## 1. Done: delete (24)
X6 per-run training share (Runs.tsx PoolShares) · X10d M3 best-model policy (agents.ts newestInternal) ·
X1 architecture S1 (on archrefresh; row goes when it merges) · S1 disagreements has one writer · S2 S3 S5 S6 S8 S11
U1 U6 (already struck) · F1 supplier terms (story.ts supplierTerms) · F2 FIN4 guarantee (capex.ts leaseGuarantor) ·
F4 continual learning (data/training rebuild) · F5 dead fields C04/C05/C07, P26 · B13 NPC labour rule (NPC merge) ·
B15 review staffing 2.5 (safeguards.ts:27) · B22 data wall (rebuilt) · B19 taste for safety/unlock projects (AS-BUILT
§3; but safety/lineProjects.ts:14-15 still says "no safety rate reads it": stale comment or gap, one Check row) ·
U7 race model (bestMeasuredVersion) · U11 Star Hire preview explains itself · U14 codex "rivals simplified" ·
U15 glossary regenerated (95a3cf94).

## 2. Obsolete or duplicate: delete or fold (16)
B1 + B8 RefBot revenue collapse: old revenue code, replaced by market v4; live issue = M3 item 2 (revenue under band).
  sanity.ts:27,54,65 KNOWN strings cite B8: re-point to M3 first.
B5 M4 run: superseded by the MIX1 fit + B24. B27 re-measure after D19: trigger fired, part of B24. B6, B20 fold into B24.
S4 S4 band: re-sourced by CAL2-S; re-measure is S21.
X10f PR1, X10g O3, X10h ST1/ST2, X10i follower catch-up: premises replaced (market v4, five lab-kind positions).
M5 2027 revenue = M3 item 2. M6 VAL: old V3 valuation, replaced by story valuation. N4 Chat users = M3 item 5.
N9 open-weight hosts = M3 item 4. V4/B35 physical-world data: one row (keep Future phases). T1 = B38 (one speed row,
  with S25). E16 = B28. E17 = B32(5). E13 decode utilisation -> M3 item 3.

## 3. Drop candidates: designer decides (recommendation in brackets)
P1 B14 foothold crews sized for 100-head teams [drop]
P2 B16 P24 returns, B17 AI efficiency across tasks, B29 per-timeline horizon law, B30 idea diminishing returns:
   all "if M4 shows it"; M4 is gone [fold into B24 as "candidate mechanisms if fast/slow fail"]
P3 B21 small-model size ceiling ("probably not crucial") [drop]
P4 B31 registry housekeeping from 11-27 (stale list) [drop; keep B9's concrete mismatches]
P5 B33 licence price, B34 kappa: decisions already recorded in DATA-TRAINING §9 [drop]
P6 B36 rephrasing compute not charged [drop]
P7 X8 plans A-D gaps (US sabotage of China, treaty lift) [move to Future phases]
P8 X10a R1, X10b P2, X10c P4, X10e M6: four old start-of-game items [replace with one Check: a fresh day-0 look]
P9 D2 DC design values with no per-project data [drop]
P10 M1 Vetted usage-terms link, Chat free-tier picker (old market) [drop]
P11 N6 + E19 tool capability bars: agent-mode bar removed in market v4, the rest proposed [close]
P12 N8 NPC labs have no data-centre sites [drop: NPCs are a simple background]
P13 U2 Evals tab "raw levels" (nobody can say what it means now) [drop]
P14 U9 Overview = Hub only, anything else? [drop; decide when the hub is next touched]
P15 U13 SL1-SL5 labels (no source) [drop]
P16 U12 skipped readouts: win-back previews obsolete under market v4 [keep the other four]
P17 T3 day-400 fixture has no safety scientist (worked around) [drop]
P18 E2, E3 safety FOR-DESIGNER alternatives not taken [don't add: decided, recorded there]
P19 E8 OUTSIDE-WORLD Q3-5, E18 NPC MISALIGNMENT Q1-7, E23 MODEL-V3 questions, E24 FINANCE-V3 questions: written before
    those builds, likely answered by them [don't add; mark the docs' sections as closed]
P20 E12 corp fixture names / uitests not re-run in a browser (test audit since) [don't add]
P21 E22 academia "publish what they learn" [don't add; belongs to far vision]

## 4. Unsure: cheap checks (no heavy runs)
N2 NPC calibration comparisons (finance, serving, calib, ws4) still meaningful? · N5 premium-poaching setback size ·
M4 popover freeze after task S (re-time at day 900) · U5 Lab > People click 1.2 s (re-time) · F6 release-suite waits
vs preview after the evals rebuild (read EV9 in the next quick run) · B38/T1/S25 speed: one same-time A/B on a quiet
machine (needs your OK).

## 5. Small, do soon (mechanical; one cleanup batch)
U4 retire-version preview missing the live-lineup refusal (bug) · S12 built.oom leak (bug) · F3 C6 open weights:
call transferVote · B9 registry mismatches (F9 14% vs 8%, stale F10, F11/A8 duplicate bands) · T7 NPC target-lag
extraction (now unblocked) · T8 five inline kW steps -> kWPerH100eAt · T9 KAPPA 0.8 · E9 corp startOf alias ·
H1 _w1b re-point · H4 ../AI27-vision links · U3 rePerProject readout · B19 lineProjects comment vs AS-BUILT.

## 6. Add to OPEN.md (from the sweep)
E1 npcMisalignment 12-seed check is calibration inside a test -> calibration report · E4, E5 world runs: China ahead
in slow runs, early takeover endings at medium -> fold into S16/S21 (safety calibration) · E6 dashboard wiring
(public/usgov/china rows) [Parked] · E7 government as a customer [Future phases] · E10 owner budget for
company-controlled starts -> fold into B3 · E11 Azimuth chip commitment lands as ~4x leader revenue; bots'
`exclusive` silently dropped [Bug] · E14 market V6 one shared token table [Later] · E15 usage data on the
assisted-hour profile [Later] · E25 music: listening verdict + integration [Decide] · E28 finance.ts:1179 TODO
(constructed 6-year site-wait check) [Parked].

## 7. Branches and folders
Unmerged: archrefresh (live) · cal-bot (Stage 2 realistic-lab bot; decide with B11) · dead: cal, fix-f1, mkt,
mkt-k2, mkt-k4, proto2-bestprice, proto3-p0c, speed, worktree-agent-aa7d... ·
~29 worktrees, most for merged work; leftover folders AI27-npc, -compute, -rd, -rf-s2; temp files in corp-c7a,
cp1-master, saf-cp1b. Removal: unlink node_modules junctions first (worktree-junction-removal).
