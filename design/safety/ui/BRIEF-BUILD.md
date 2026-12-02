# Brief: build one SAFETY tab (common part for T1–T7)

Model: Sonnet high. Budget 60 min: at the budget, stop, commit what works, and report.

## Setup
You work in your own worktree on your own branch, created for you from `safui` (named in your task). Commit there
(message ends with "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"). Never touch master or `safui`, never
push, never run `git worktree remove`. Other agents build the other tabs at the same time in their own worktrees.

## Read first
- design/safety/ui/UI-TASKS.md (plan, decisions, the information map: every datum has exactly one home).
- Your tab's approved mockup PNG and its code in design/ux/mockups/saf2/ (the visual spec: layout, labels, order,
  what is shown vs moved to a tooltip). Its probe design/safety/ui/_<tab>*.ts names the engine selectors that give
  every number — use the same selectors; never compute a number the engine already gives.
- The old tab's React source in src/ui/v2/panels/ (named in your task): copy its working logic (selectors, actions,
  data-test ids, tooltips) into your new file. Never import from an old tab file; shared helpers live in
  safetyKit.tsx (useSafetyPick, chance, rate, CantSeeRange), ../ui (Term, Tip, TipCard), ../kit (Ref, Tabs), ../fmt.
- The designer's UI rules: C:/Users/david/.claude/skills/good-ui/SKILL.md (read it).

## Rules
- Match the mockup. Where the mockup drew a dotted-underlined term, the build has a `<Term id=…>` or a `Tip` with a
  `TipCard` (≤ 2 sentences + rows) carrying the detail that left the permanent UI (old prose, evidence, sources).
- No prose in permanent UI; labels 1–3 words; no dev talk, formulas, spec codes, "now / no longer"; text describes only
  what the game does. Numbers via ../fmt or safetyKit formatters (no raw floats).
- Keep every player control the old tab had (same actions, same data-test ids where the control survives). A control
  must still do what it did. If the mockup dropped a control, keep it in a tooltip-reachable or L2 place and report it.
- Mark the home of each datum with `data-home="<id>"` once (the uitest checks one home per datum); reuse the old id
  when the datum is the same.
- New glossary terms: add them to src/data/v2/glossary.ts directly after a related existing safety entry (not at the end
  of the file), ≤ 2 sentences, player language.
- Files you may write: the files your task names, src/data/v2/glossary.ts (new entries only). Anything else, or a change
  in src/engine: stop and report instead (if a number has no selector, leave the element out and say so).

## Checks (only these)
`npx tsc --noEmit` clean · `npx vite build` · `node scripts/tools/shot.mjs C:/tmp/safui/<task>-<fixture>.png --fixture
<fixture> --panel safety --tab <tab> [--full]` on day400 and day900 (and your task's extra fixtures). Open each PNG and
compare with the mockup: layout, no clipping or overlap, no "Unknown" badges, no raw floats, no page errors. Fix and
re-shoot (at most ~6 rounds). Do not run uitest or test suites.

## Report (~15 lines)
What you built, files, check results, any datum or control you could not place, anything in the mockup that did not
match the game, and the new glossary ids. Commit on your branch.
