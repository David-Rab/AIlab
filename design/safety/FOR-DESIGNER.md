# Safety rework: decisions and findings to present before the master merge

Designer (2026-12-01): "keep going, I trust you on the controls and checkpoints. Collect major decisions for the end to
present to me, right before we merge to master (after we ran the tests and everything). The CPU is yours."

So the lead runs W5–W13 and the checkpoints without stopping, decides within the approved plan (MECHANICS, the four
specs, CHOICES), and lists here every decision of consequence taken on the way, plus findings for the calibration
session. Presented as one page (with screenshots for UI) before `saf` merges to master.

## Decisions taken by the lead (designer to confirm or reverse)
| # | When | Decision | Why | Reversible how |
|---|---|---|---|---|

## Already decided by the designer during the build
- 2026-12-01: unlock projects' fitted effort ×0.5 (`UNLOCK_EFFORT_REFIT`) so capability milestones keep their timing.
- 2026-12-01: CPU time over budget deferred (not part of this rework).

## For the calibration session (after the merge)
- Escapes (H6, choice B2): now depend on the watchers' catch; a caught escape is stopped; hidden copies surface only through their traffic → the rogue ending's frequency moves.
- F6 persistence of scheming through standard safety training (was 64–66% vs the sourced ~80%): healing now reads the owned Safety training item's per-world truth (R5b); seed-1 probe 0.78 → 0.68.
- Readings changed (H8): release evaluations read once per evaluation, internals read at release, monitor noise follows √coverage, the hidden audit and research readings are gone.
- Safety research pace (A1) and the version law (two [D] values, r = 0.25, μ₁ = 0.15 logit; R4).
- Internal stop rates fell (½ coverage floor removed, H4); RefBot funds monitors at 7.7% coverage → fix the bot.
- Day-900 RefBot fixture: believed sight limit "none" (only weak start instruments).
- Player misalignment slightly lower (folded failure modes, DL1); win bands per alignment level re-measured.
- Rival misalignment at ASI moved (world draw order; the old pins were calibration in a test).
