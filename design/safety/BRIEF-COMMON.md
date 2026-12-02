# Rules for every safety-rework build task (read before starting)

- **Worktree.** Create yours from `saf`: `cd C:/Users/david/Documents/projects/AI27 && bash scripts/tools/new-worktree.sh <task-branch> saf`,
  then work ONLY in `C:/Users/david/Documents/projects/AI27-<task-branch>`. Never touch the main checkout, `AI27-saf`
  or other worktrees; never stash / reset / checkout there. Never `git worktree remove` (node_modules is a junction to
  the main checkout; removal follows it and deletes the shared packages). Write temp files only inside your worktree's
  own folders (not node_modules) or C:/tmp/<task-id>/, and delete them before you finish.
- **Spec.** Your task row and the sections it cites in design/safety/SPEC-*.md. design/safety/CHOICES.md (approved;
  its §E overrides the specs). design/safety/MECHANICS.md for the why.
- **Scope.** One concern. Only the files your task needs. Shared files (save schema rev in core/save.ts, fixtures,
  metrics baseline, design task tables) : you may bump the schema rev if your state shape changes (no migrations: old
  saves may break), regenerate fixtures only if the brief says so, never `npm run metrics -- --write`, never edit
  SAFETY-TASKS.md or the specs (report instead).
- **Clean.** Delete what your change makes dead (functions, types, constants, data, glossary entries, UI bits, scripts'
  checks of deleted mechanisms). No shims, no aliases, no compatibility branches.
- **Parameter registry.** `npx tsx scripts/v2/registry-lint.ts` must pass: when you delete or move a parameter,
  delete or re-point its registry entry (balance/params/*.ts) in the same change.
- **Architecture.** Layer order in design/ARCHITECTURE.md (types/data → kernel → systems → wiring → views → bots/UI;
  import only downwards; between systems read state, don't call functions). New functions complexity ≤ 15.
  `npm run metrics` must pass. If the change needs an upward import or a new folder-to-folder cycle, stop and ask.
- **Tests** (design/TESTING.md). tsc (`npx tsc --noEmit -p .` and `-p scripts/v2`), your task's own check as a
  constructed case (call the mechanism on a built state; never play games to get somewhere, never sample rare events,
  no multi-seed runs). If a spec's "done when" says "played N days" or "over seeds", replace it with a constructed
  case. New checks: header with guards / cost / tier; register in scripts/v2/run.ts like neighbouring checks. Update
  the tests your change breaks in the same change; classify any other red (stale / test bug / bug / calibration) in
  your report, don't loosen thresholds. One test process at a time; nothing over ~1 CPU-min without asking the lead.
- **Calibration.** Say "moves calibration: yes / no / maybe" with one line why.
- **Before reporting, merge the current `saf` into your branch** (`git merge saf` in your worktree), resolve any
  conflicts keeping both sides' intent (other tasks merge while you work), bump the schema rev above `saf`'s if both
  changed it, regenerate fixtures if either side changed state, re-run your checks, then report the merged head.
- **Known on `saf` (not yours to fix):** `npm run metrics` escapes line nonNull 254/251 (from master);
  `npcMisalignment` M-at-ASI, `safety` S5 neuralese, `danger` start incident rate, `hygiene` timing.
- **Commit** on your task branch; message ends with `Co-Authored-By: Claude <model> 5.5 <noreply@anthropic.com>`.
- **Stop and ask** (report back) on any judgement call the spec doesn't settle, any premise that doesn't match the
  code, or at your time budget.
- **Report (~15 lines):** what changed, what was deleted, checks run and results, moves calibration, anything the spec
  got wrong, commit hash.
