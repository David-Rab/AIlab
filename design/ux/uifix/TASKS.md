# UI fixes 2026-11-29: task log (lead: session ai27-da)

Designer's list of 9 items (tags, tooltips, nav order, allocation locks, allocation group, run shares, distill sizes,
race, compute charts). Evidence: SURVEY.md (alloc/runs/distill/charts), NOTIF-INVENTORY.md (notifications),
RACE-DIAG.md (race). Spec for tags: TAGS.md.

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
| T2 | allocation locks + group (4, 5) | uf-alloc | Sonnet high | follow-up: optional field (no SCHEMA_REV bump), locks hold in agent/preset paths, screenshot |
| T3 | run shares + distill sizes (6, 7) | uf-runs | Sonnet high | merged into uifix (bca76a03; fix: Running now drops its duplicate share row) |
| T4 | compute charts shared axis (9) | uf-charts | Sonnet high | merged into uifix (7caeb4d0; fix: gutter 220→130 px) |
| T5 | race to Powers + leadDays family for Powers/China (8) | uf-race | Opus high, reason (b) mechanic input change | running |
| T6a | tags mockup (1) | uf-tagmock | Sonnet high | done (3fe82b31), approved with changes (TAGS.md §0) |
| T6b | tags build (1) | after T1–T5 merge | tbd | waiting for mockup approval |
| T7 | cleanup + OPEN.md + archive | uifix | lead | waiting |
