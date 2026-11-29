# UI fixes 2026-11-29: task log (lead: session ai27-da)

Designer's list of 9 items (tags, tooltips, nav order, allocation locks, allocation group, run shares, distill sizes,
race, compute charts). Evidence: SURVEY.md (alloc/runs/distill/charts), NOTIF-INVENTORY.md (notifications),
RACE-DIAG.md (race). Spec for tags: design/ux/TAGS.md (live spec).

## Designer decisions (2026-11-29)
- Tags: catalog in TAGS.md approved; render a mockup before wiring.
- Run shares: stay separate asks (engine unchanged); the UI shows unused training compute.
- Race: move to Powers; switch Powers + China mechanics to the less wrong (leadDays) family now; full fix later (OPEN.md).
- Allocation locks: saved with the game.
- Nav: Overview; R&D: Lab, Research, Training, Models, Safety; Company: Compute, Products, Finance; World: Powers, World; Codex bottom.
- Distill sizes: fractions of the parent (1/2, 1/4, 1/8, 1/16).
- Charts: shared quarter axis, fixed default window, scroll to the future.

## Tasks
| id | item | branch / worktree | model | status |
|---|---|---|---|---|
| T1 | tooltips + nav order (2, 3) | uf-tips | Sonnet high | merged into uifix (bf9f8cba) |
| T2 | allocation locks + group (4, 5) | uf-alloc | Sonnet high | merged into uifix (a9ed344b; optional field, no SCHEMA_REV bump; one-column editor) |
| T3 | run shares + distill sizes (6, 7) | uf-runs | Sonnet high | merged into uifix (bca76a03; fix: Running now drops its duplicate share row) |
| T4 | compute charts shared axis (9) | uf-charts | Sonnet high | merged into uifix (7caeb4d0; fix: gutter 220→130 px) |
| T5 | race to Powers + leadDays family for Powers/China (8) | uf-race | Opus high, reason (b) | merged into uifix (1319c424); fixtures need regenerating (leadHist now days) |
| T6a | tags mockup (1) | uf-tagmock | Sonnet high | done (3fe82b31), approved with changes (TAGS.md §0) |
| T6b-1 | tags data layer + pause rules | uf-tags | Sonnet high | merged into uifix (82053083) |
| T6b-2 | tags visuals | uf-tagui | Sonnet high | merged into uifix (989042d8) |
| T7a | test fixes after test:full | uf-fix | Sonnet high | merged (ff7056b0); test:ui 620 passed / 0 failed |
| T7 | cleanup + OPEN.md + archive | uifix | lead | done: OPEN.md rows, SCHEMA_REV 129 + fixtures, docs archived here, merged to master |

## Stock check of needs-you tags (T6b-1, one RefBot game ousted d823; lead's judgement 2026-11-29)
Over 20% of weeks: owe 67%, trainingIdle 50%, runway 50%, boardLow 33%, newerModel 32%, chipsIdle 22%.
Kept, not raised: each is a condition the player can fix (lend idle training compute / start a run, upgrade policy,
power for chips, finance moves); the share is high because this bot ignores them and loses early (distress), not
because they describe normal state. idleServing (100%) was dropped as a true stock. Re-check with a competent bot when
the balance bots improve (OPEN.md).
Default pauses ≈ 21/yr from tags (runDone 10.6, firstEval 8.4, runway 2.2) plus decisions.
