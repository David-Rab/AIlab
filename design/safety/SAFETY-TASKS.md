# Safety rework: task log

Plan: [MECHANICS.md](MECHANICS.md) (M1–M13), **approved by the designer 2026-12-01** ("I approve the plan and
recommendations"). Map of the system before the rework: [TODAY.md](TODAY.md). Info design (after the mechanics):
[info-diagrams.md](info-diagrams.md).

Integration branch `saf` (worktree `../AI27-saf`, base master 366f24b0). Task branches fork from `saf`, each in its own
worktree (`bash scripts/tools/new-worktree.sh <topic> saf`), and merge back into `saf`; `saf` merges to master at the
end of each phase. Never `git worktree remove` across the node_modules junction (unlink it first:
`cmd //c rmdir <wt>\\node_modules`).

Rules for every task: one concern; tsc + its own targeted check + "moves calibration: yes/no/maybe"; no heavy runs
without the designer's OK (TESTING.md §7); delete what the change makes dead, no shims, saves may break (bump the
schema, no migrations); architecture brief paragraph (ARCHITECTURE.md "For agent briefs").

## Phase 0: no behaviour change

| ID | Task | Model | Status |
|---|---|---|---|
| S0a | Capability scale (level ↔ G, V0, horizon growth, domain levels; safety's OOM ↔ level) moved to a shared basic below models and safety; fixtures byte-identical | Sonnet high | **merged** (core/capScale.ts; domainsOf, h50Of stay in models: not pure); cycle files 90 → 85, baseline locked |
| S0b | Delete the 7 "unused" safety readouts | Sonnet medium | **dropped**: premise wrong (they feed `safetyView`; the UI reads 4 of its 13 fields). Folded into M12: trim `safetyView` to sightLimit, validation, findings, framework and delete lineBadges, techniqueRows, incidentRows, uModeCards, beliefView, lineRows/safetyUtilisation if then unused |

## Phase 1: specs (design, read-only on code)

| ID | Spec | Covers | Model | Status |
|---|---|---|---|---|
| D1 | SPEC-RESEARCH.md: one research machine (safety + unlock projects on the candidate lifecycle, taste), results as owned instruments / methods / safeguards / discoveries, sabotage as a biased test reading, safety AI staff split | M1, M2, M10 | Opus high | **written** (6 choices, 13 tasks R1–R6…, 3 Opus) |
| D2 | SPEC-HARM.md: one harm machine, one reading rule, safety as one unit with declared inputs and outputs | M7, M3, M13 | Opus high | **written** (5 choices C1–C5, 15 tasks H1–H15, 4 Opus) |
| D3 | SPEC-LEVERS.md: automatic deep looks, automatic fixes, restraint levels per deployment, the five decisions' controls | M4, M5, M6 | Opus high | **written** (controls 49 → 25; 6 choices, 15 tasks L1–L15, 3 Opus) |
| D4 | SPEC-DIALS.md: unknown failure modes audit (fold / keep ≤ 6), hidden world dials | M8, M9 | Opus high | **written** (5 choices, 9 tasks DL1–DL9, 1 Opus) |

Each spec ends with: the choices it needs from the designer (short list), the build tasks (one concern each, model
line), the calibration impact, and the cleanup list for M12.

## Phase 2: build (all four specs and CHOICES.md approved 2026-12-01)

Task ids are the specs' (R = SPEC-RESEARCH, H = SPEC-HARM, L = SPEC-LEVERS, DL = SPEC-DIALS). CHOICES.md §E overrides
the specs where they differ. **Test rule over every spec's "done when":** checks are constructed cases (TESTING.md,
skill good-tests); where a spec's done-when says "a fixture played N days" or "over seeds", the brief replaces it with
a constructed case; any game run or multi-seed run needs the lead's OK, and heavy runs the designer's. At most 4 task
agents at a time. `saf` merges `master` in before each wave; `saf` → master only at the end (CP3), the game may be
uneven between waves.

| Wave | Tasks (parallel within a wave) | Notes |
|---|---|---|
| W1 | DL1 fold U-modes out · DL2 edge grades out · R1 research data and types · R7 split safety AI staff | **done 2026-12-01** (schema 135) |
| W2 | H1 alignment state into safety · H13 pure moves · R2 unlock projects on the lifecycle | **done 2026-12-01** (schema 137; unlock effort refit ×0.5) |
| W3 | H2 inputs snapshot · H3 truth/belief views · R3 safety projects on the lifecycle (Opus) | **done 2026-12-01** (schema 139) |
| W4 | H4 one stop function (Opus) · R4 programmes and planner · R5a instruments as items (Opus); then H5 act table (after H4) | **done 2026-12-01** (schema 141) | **CP1** after W4: test:quick + fixtures; designer OK for heavier |
| W5 | H6 outcomes · H7 end check · H8 reading rule · R5b methods · R5c safeguard interim | |
| W6 | H9 belief rule (Opus) · H10 run results in safety's step (Opus) · R6 sabotage in research (Opus) · DL3 links fold (Opus) | DL3 after R3, H8 |
| W7 | H11 one safety system (Opus) · H12 readers to state · DL4 blind spots · L1 restraint data | |
| W8 | L2 monitors and watcher (Opus) · L6 deep looks engine (Opus) · R9 results log · DL6 learned difficulty | **CP2** after W8 |
| W9 | L3 restraint outputs (Opus) · L4 restrain action · L9 stop controls · L10 tell · DL5 naming/finding · DL7 learned recall | |
| W10 | L5 framework minimums · L7 look-into-this-now · L8 automatic fixes · L11 alerts | |
| W11 | R8 RESEARCH rows · L12 UI restrain · L13 UI incidents/hold/tell · DL8 end screen | UI: good-ui, shot.mjs |
| W12 | L14 bots · R10 safety research checks · H14 stand-in | |
| W13 | Cleanup: H15 + R11 + L15 + DL9 + M12 (trim `safetyView`), metrics ratchet | **CP3**: designer-approved heavy runs, then merge `saf` → master; calibration session with the designer after |

## Log
- 2026-12-01: plan approved; `saf` branch created; S0a, S0b, D1, D2, D4 started. S0b stopped correctly (lead's premise wrong); folded into M12. Worktree AI27-saf-s0b unused (clean with clean-worktrees.sh).
- 2026-12-01: D2 SPEC-HARM written. Its notes on the plan: M7 has 40+ stop functions in 15 files (not ~10); M13's inputs also need laws, cyber defence, compute pool, milestone gates, whistleblower policy; the stand-in is open loop (rates at given inputs, not policy comparison); one daily step delays framework holds by a day. D3 started.
- 2026-12-01: D1 SPEC-RESEARCH written. Its notes on the plan: unlock projects on the lifecycle move 19 capability nodes' timing (milestones move, not only safety); removing line efficacies removes the alignment-difficulty setting's effect on research (D4 must decide); discoveries are side finds of frontier tests; sabotage odds reach research as state with a one-day lag; techniques are 21 detect / 4 contain / 11 fix. Stray file left by D1 in the shared node_modules junction: node_modules/.d1render.mjs (rm was denied; designer to remove).
- 2026-12-01: D4 SPEC-DIALS written. 22 U-modes: 14 fold, 3 blind spots kept (from 5 rows), 3 cut (U19 counted cut but labelled fold in the table). Latents + difficulty → one link factor k drawn as today. Notes: λ2 is a real cliff (reasoning readers dead in 16% of worlds) → made a known rule (latent reasoning disables reasoning readers); player lines carry ~7 U-modes the NPC curve never had (player Mis +0.01–0.03, +0.06 from SC) so win bands need re-measuring; SPEC-HARM needs edits H-1/H-2 (blind spots are factors only; found ones enter beliefs). Stray probe folder C:/tmp/dials left (rm denied).
- 2026-12-01: D3 SPEC-LEVERS written. All 22 designer choices + lead's cross-spec resolutions consolidated in CHOICES.md, sent to the designer.
- 2026-12-01: designer approved CHOICES.md (all ★). Specs carry an amendment note. Build order W1–W13 written. W1 started.
- 2026-12-01: W1 DL2 merged (bc7826e9; schema 133; traitGraph arch-mechanism id renamed traitPressure). Note: `npm run metrics` escapes FAIL nonNull 254/251 comes from the master merge (eb2167fd), not from safety; treat as pre-existing on saf.
- 2026-12-01: W1 R1 merged (32 items: 19 instruments, 8 methods, 5 safeguards; 2 unlocks; T-MO, T-HARDEN dropped). Lead rulings: programme line-law r = 0.25 is a [D] stand-in, **R4 must replace it** (and store n0); safetyPretrain / aar / P27 as unlock outputs OK; safeguard coverage tables of T-TMON, T-RESAMPLE, T-LOCK, T-GATE stay in the old techniques data until **L1** carries them into restraint items; the finished-results outbox shape is **R3's**. R1 saw ~1e-10 float noise in fixture beliefs on regenerate (pre-existing; check at CP1).
- 2026-12-01: W1 done. DL1 merged (kept U03/U05/U06/U08/U22 at fixed odds 0.5 / 0.175 until DL4; F09, F24, F41 findings deleted; programme reveals cut to AG01 U06). R7 merged (agents.safetyRe / safetySci, 81/19; `lineLabour` stage-weighted AI share kept inline until R5/R6; AG17 gate uses the better job's model). Schema 135.
  - **KNOWN, calibration (not loosened):** `npcMisalignment` 12-seed "median M at ASI within 0.02" fails for medium (0.449 vs 0.42) and central-hard (0.514 vs 0.492) since DL1 (22 fewer world draws shift every later draw; mode fold). For the calibration session; this check is calibration in a test (TESTING.md §0) — move it to the calibration report in R10/H15 test cleanup.
  - Pre-existing on saf: registry lint `mod.capability.LEVEL_AT` (S0a moved LEVEL_AT to core/capScale) — fix in W2 (H13 pure moves).
  - Unrun by R7 (renamed fields only): safety, sabotage, footholds, products scripts (20–60 CPU-s each) → CP1.
  - Stray temp folders outside the repo left by agents (rm denied): C:/tmp/dials, C:/tmp/r7; node_modules/.d1render.mjs (shared junction).
- 2026-12-01: W2 H13 merged (core/traitGraph.ts + core/traitInputs.ts kernel; npc no longer imports safety; actors still does: addSafeguard, lossOfControlRisk → S4a/H12). Metrics baseline written with escapes nonNull held at 251 (master's +3 not accepted): cycles 84, pairs 54, complex 150.
- 2026-12-01: W2 R2 merged (schema 136). **Calibration flag for the designer:** at reference inputs every capability unlock is ~2.0× slower (clean pass = effortTM × 30 d; today's additive rates gave half). RL family nodes 144 → 288 d; P17 1187 → 2375 d. The fitted effort values (FITTED_EFFORT_TM, fitted under the old pace) — asked the designer whether to rescale them ×0.5 (refit to keep today's milestone timing) or keep the slower pace. Untracked probe files in AI27-saf-r2 (scripts/v2/_r2boe.ts, _r2probe.ts) and AI27-saf-h13 (_closure.cjs, _move.cjs, core/capScale.ts.imports.txt) left (rm denied).
- 2026-12-01: **Designer decision: unlock effort refit ×0.5** (`UNLOCK_EFFORT_REFIT` in data/v2/research.ts, applied in `stagesOf`) so capability milestones keep their fitted timing on the lifecycle. Safety projects keep the approved slower pace (A1; their T₁ come from research write-ups).
- 2026-12-01: H1 done on saf-h1 (alignment state in `s.player.safety.models[versionId]`, safety/align.ts accessors; lint-structure check 5: no writer outside safety; BaseModel.traitsTrue/uModes stay until DL4). Merge conflicted with H13/R2 → H1 agent merging saf into saf-h1. Pre-existing on saf (classify at CP1): `safety` S5 neuralese check, `danger` start incident-rate check (0.27), npcMisalignment M-at-ASI (logged), hygiene timing (load-dependent).
- 2026-12-01: W2 done (H1 merged 33d357f8). Metrics baseline: complex 149. BRIEF-COMMON: agents now merge `saf` into their branch before reporting.
- 2026-12-01: W3 H2 merged (schema 138). Snapshot is rebuilt per call (a per-tick memo would be stale for systems 75/80/90). **Lead ruling:** safety's readers of AI staff lanes (39 departments imports) switch to the published lanes in **H12** together with the test harness (scripts that mutate state and call resetWorkContext / resetSafetyLabour); not republished mid-day. Still to add to the snapshot when a consumer needs them: monitor coverage, laws, cyber defence, security level, deployments. `runAlignmentEvals` stays in benchmarks.ts until H9/H10 (RNG stream). Stray C:/tmp/h2 (rm denied).
- 2026-12-01: W3 H3 merged (3a92a47f). Leak fixed: believed control used the true AI share of R&D (now measured). Metrics baseline: complex 146. Leftovers for H4: `lossRisk.knownFootholds` vs BELIEF.footholds (suspected foothold valued at typical size vs flat suspectedF — merge = the spec's belief view, moves believed control when suspected footholds exist); covert terms still two implementations behind the view hooks (TRUTH covert.ts, BELIEF copies in safetyView.ts); `pressureView.successorPullView` believed pull not routed (different monitor formula, reads true workContext H/L and aiRdShare = a leak to fix in H4). Stray C:/tmp/saf-h3.
- 2026-12-01: W3 R3 merged (045d7049, schema 139). Finished safety results = append-only `research.finished` log read through `cursors.finished`. First working tool per programme at reference inputs: AG08 ~68 → ~116 d; AG02 ~120 → ~169 d; AG01 ~495 → ~420 d; AG12 ~4860 → ~1785 d (long shots sooner when they work, but only 3 attempts). T-CONFESS now known between day 400 and 900 in the RefBot fixture (was by 400). **Lead rulings on R3's open choices:** (1) frontier test reads x (h = 1); method scale dial stays at use — OK. (2) follow-ups as `version` until R4 — OK. (3) team release through tests + fixed engineer ask → R4. (4) safety results skip engineers' build-in; adoption into owned items is safety's step (R5a) — OK. (5) efficacy gates removed from node results; caught sabotage keeps the honest result (incident only, §2.7) — OK. Remaining `trueEfficacy` / `agendaEfficacy` readers listed in R3's report (findings, covert, methods, techniques, traits, readouts, sightLimit, view, endings, traitGraph, world/hidden, glossary, EndScreen) → R5a/R5b/R9/DL3. OPEN.md "safety line pacing T₁ vs T₁/2" resolved by R3. hygiene.ts cross-workstream hook entry ("research draws the safety stream for fireFinding") may be stale → R10. Stray: AI27-saf-r3 scripts/v2/_r3sec.txt, _r3boe.ts (gitignored), C:/tmp/r3.
- 2026-12-01: W4 R4 merged (schema 140). Idle safety teams fixed (OPEN row removed). Version law: two [D] values with no source (r = 0.25, first version mean μ₁ = 0.15 logit; n0 = 0.34 derived) — **calibration session item**. Results/yr at reference staffing: 3-month programmes ~3.4 → ~4.2; AG01 ~1.1 → ~1.4; AG12 ~0.28 → ~0.35 (ceiling set by the shared engineer and compute pool). RefBot loses idea preferences (tree order within a programme) — lead: OK, no pin control. Check (c) "unranked by value" is weak (value equals list order on the fixture) → strengthen in R10. Stray C:/tmp/r4.
- 2026-12-01: W4 H4 merged (99da234c; safety/stop.ts). Day-400 fixture before → after: internal trait acts' stop 87–94% → 72–80% (caught 68–79% → ~33%: the ½ coverage floor is gone and RefBot funds monitors at 7.7% coverage); takeover stop 90% → 71.5%; exposure 0.013 → 0.038; believed control 0.980 → 0.959 (fixture). **Bot issue (fix the bot): RefBot underfunds monitors → L2/L14.** Lead confirms H4's 9 open choices: probe route not cut by collusion; misuse = product guard only; lockdown on AI staff only; product's control its own; internal control = any AI staff job under control (until L1 levels); fleet watched share per job × pooled coverage; spot-check verifiability default tests 0.5 (findings to pass kind → R6); item acts use the restraint of the job doing the work; escape roll wiring = H6 (C2). `danger` human-review check is weak at 2% AI share → R10. Not rerun after H4 (→ CP1): control, sabotage, footholds, safety, safetyrates. Stray C:/tmp/saf-h4. Metrics: cycles 82, complex 143.
- 2026-12-01: W4 R5a merged (10c3a764, schema 141; safety/items.ts; instruments are owned items). Lead confirms R5a's calls: safeguards no longer read traits (only instruments read, §2.11); version Δ results move an owned instrument's est and truth as a new version (sd adds in logit space); until R6 an uncaught sabotage adopts the item `rigged` with truth 0; Debate grader credit from owning the Debate item; NEG findings F03/F08/F17/F27/F30 inert until R9. Red on saf (→ CP1): registry-lint 10 stale entries (BOT_IDEAS, beliefNoise, catchRate, blankBeliefPrior, GREENBLATT_TM ×3, CONTROL_DEFER, incidents.SAFEGUARD, UNFOUND_YEARS — params deleted by H1/H4/R4); `footholds` "removal refused without engineers" (since H4/R4). BRIEF-COMMON now requires registry-lint. Stray: AI27-saf-r5a scripts/v2/_r5adbg.ts, _r5acyc.ts; C:/tmp/r5a.
- 2026-12-01: W4 H5 merged (08482781; ACTS data + safety/acts.ts actRow; 4677 captured values identical except B3 −0.4%). Lead confirms H5's calls: a restricted internal deployment cuts escape chances ×0.3 (restrictions cut chances, consistent); no internal deployment → no escape chance; APPARENT_NAME keeps act names for old apparent traits. **Metrics all PASS** (nonNull 249 < 251: saf's deletions removed master's extra escapes); baseline written (cycles 82, pairs 54, complex 142, nonNull 249). W4 done → CP1 prep.
- 2026-12-01: Designer: "the cpu is yours" (OK for CP1 heavy runs: test:quick on saf after CP1 prep).
- 2026-12-01: Designer pointed out master moved (129 commits: DATA-TRAINING data/evals/amplify/continual rebuild, schema 134; playtest fixes). Re-ordered CP1: CP1 prep stops after registry-lint; an Opus agent merges master into saf on branch saf-mm (schema → 142); then CP1 classification + test:quick on the merged state. Rule from now on: merge master into saf at the start of EVERY wave (was: before each wave, but master moves fast).
- 2026-12-01: CP1 prep merged (b4787308): registry-lint 0 (40 stale entries, mostly from H5's ACTS); footholds red = test bug (memo), fixed; danger start-rate bands and npcMisalignment M-at-ASI pins = calibration, moved out (targets already registered; npcMisalignment now checks the easy<medium<central-hard<hard shape). On pre-merge saf every safety check passes (WARNs only). No real bugs. Weak checks left for R10: safetyresearch (c) by-value, danger human-review at 2%. All metrics PASS (nonNull 249/249). Stray C:/tmp/saf-cp1.
