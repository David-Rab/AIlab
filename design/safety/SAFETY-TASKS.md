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

## Phase 2+: build (task lists come from the specs)

## Log
- 2026-12-01: plan approved; `saf` branch created; S0a, S0b, D1, D2, D4 started. S0b stopped correctly (lead's premise wrong); folded into M12. Worktree AI27-saf-s0b unused (clean with clean-worktrees.sh).
- 2026-12-01: D2 SPEC-HARM written. Its notes on the plan: M7 has 40+ stop functions in 15 files (not ~10); M13's inputs also need laws, cyber defence, compute pool, milestone gates, whistleblower policy; the stand-in is open loop (rates at given inputs, not policy comparison); one daily step delays framework holds by a day. D3 started.
- 2026-12-01: D1 SPEC-RESEARCH written. Its notes on the plan: unlock projects on the lifecycle move 19 capability nodes' timing (milestones move, not only safety); removing line efficacies removes the alignment-difficulty setting's effect on research (D4 must decide); discoveries are side finds of frontier tests; sabotage odds reach research as state with a one-day lag; techniques are 21 detect / 4 contain / 11 fix. Stray file left by D1 in the shared node_modules junction: node_modules/.d1render.mjs (rm was denied; designer to remove).
- 2026-12-01: D4 SPEC-DIALS written. 22 U-modes: 14 fold, 3 blind spots kept (from 5 rows), 3 cut (U19 counted cut but labelled fold in the table). Latents + difficulty → one link factor k drawn as today. Notes: λ2 is a real cliff (reasoning readers dead in 16% of worlds) → made a known rule (latent reasoning disables reasoning readers); player lines carry ~7 U-modes the NPC curve never had (player Mis +0.01–0.03, +0.06 from SC) so win bands need re-measuring; SPEC-HARM needs edits H-1/H-2 (blind spots are factors only; found ones enter beliefs). Stray probe folder C:/tmp/dials left (rm denied).
- 2026-12-01: D3 SPEC-LEVERS written. All 22 designer choices + lead's cross-spec resolutions consolidated in CHOICES.md, sent to the designer.
