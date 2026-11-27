# Code architecture: layers and the metrics guard

What the code's structure should be, how it's checked, and the plan to get there from today (baseline 2026-11-27).

## Why

On 2026-11-27, 88 of the engine's ~200 files sat in one runtime import cycle, and 43 pairs of `engine/v2` folders
imported each other in both directions. In practice every system can reach every other one. Any edit can ripple
anywhere, no system can be read or tested on its own, and an agent writing new code has no structure telling it where
the code belongs. The game runs fine, since ES modules tolerate cycles. The cost is the time and risk of each change, and it
grows every time a new cross-import is added.

## Target layers

Each layer may import only from layers **below** it. Type-only imports (`import type`) are exempt: shared types in
`engine/v2/types.ts` are fine everywhere.

| Layer | What | Where (today) |
|---|---|---|
| 5 | **Bots, UI** | `engine/v2/bots/`, `ui/` |
| 4 | **Views**: read-only adapters that shape state for the UI. They never mutate state. | `*View.ts`, `endings/view.ts`, `safety/view.ts`, `core/hubView.ts`, `core/limitsView.ts`, `core/selectors.ts`, `models/suitesPreview.ts` |
| 3 | **Wiring**: puts the game together and runs a day | `core/loop.ts`, `core/init.ts`, `core/registry.ts`, `core/starts.ts`, `core/record.ts`, `events/`, `endings/` (except its view), `engine/v2/index.ts` |
| 2 | **Systems**: one folder per domain | `compute/`, `departments/`, `production/`, `models/`, `safety/`, `security/`, `finance/`, `worldfx/`, `actors/`, `npc/`, `world/` |
| 1 | **Kernel**: depends on nothing in the engine | `core/time.ts`, `core/clock.ts`, `core/rng.ts`, `core/memo.ts`, `core/forcing.ts`, `core/causes.ts`, `core/certainty.ts`, `core/previewTick.ts`, `core/save.ts`, `engine/rng.ts` |
| 0 | **Types and data** | `engine/v2/types.ts`, `data/` (data never imports engine code at runtime) |

Two different problems today:
- **Folder level:** `core/` mixes layers 1, 3 and 4, so at folder level `models/` → `core/` (time) and `core/` →
  `models/` (hubView) look like a two-way dependency. The same holds for every system. No file in `core/` is in a
  runtime cycle, though, so this is a matter of clarity, not of cycles.
- **File level, the real cycle:** the 88-file runtime cycle is made only of systems: safety (31 files), finance (11),
  actors (10), models (10), npc (7), worldfx (5), departments (5), production (3), compute (2), security (2). Only
  untangling the systems from each other (step 3) shrinks it.

## Rules for code between systems (layer 2)

- A system may **read another system's state** (fields on `GameStateV2`). Calling another system's functions is the
  exception and needs a reason.
- When two systems need the same **formula**, move it into a small shared module below both of them. Don't import
  across.
- When a system needs another system's **derived value** every tick, compute it once per tick and read it from there.
  `ctx.memo` (`core/memo.ts`) already exists for this. Alternatively, store the value in state when its owner
  updates it.
- When a lower layer has to trigger something in a higher one, register the hook from above, the way
  `core/previewTick.ts` lets action modules run a preview day without importing the loop. Don't import upwards.
- The order *within* layer 2 is decided when the untangling starts (step 3 below), using the edge counts from
  `npm run metrics`. Until then the guard's rule applies: no new pair of folders that import each other.

## The guard: `npm run metrics`

`scripts/v2/metrics.ts` runs in `test:quick` and `test:full` and takes a few seconds. It compares the code against
`scripts/v2/metrics-baseline.json` and **fails only when something got worse**:

| Check | Fails when |
|---|---|
| layers | `engine/` or `data/` imports `ui/`, or `data/` imports engine code at runtime, beyond the listed known cases |
| cycles | more files in runtime import cycles than the baseline, or a new pair of `engine/v2` folders importing each other |
| complexity | a function's cyclomatic complexity is above **15** and it is new or has grown past its baseline value |
| type escapes | more `as unknown as`, explicit `any`, `!` non-null assertions or `@ts-ignore`/`@ts-expect-error` than the baseline |

When a number improves, the guard says so. Lock in the improvement with `npm run metrics -- --write`, and the baseline
only ever shrinks. **Never use `--write` to accept a regression.** If a change truly needs one (rare), the lead decides
and says why in the commit message. `npm run metrics -- --hotspots` lists the files that are both complex and often
changed: the best places to clean up.

## Plan

1. **Guard and baseline** (done with this doc). Stops things getting worse; demands nothing of existing code.
2. **Split `core/`** into kernel, wiring and views, and move the `*View.ts` files to the views layer. This only moves
   files and changes import paths, so behaviour can't change. `tsc` catches every broken path, and fixtures and
   `stateHash` must stay identical. It's low-risk and merges easily alongside other work, because git follows renamed
   files. It makes the layers visible and enforceable, but does **not** shrink the 88-file cycle. Default: do it as the
   first move of the first step-3 task.
3. **Untangle the systems, area by area, as work passes through.** When a workstream is working in an area anyway,
   its cleanup task untangles that area's pairs. Biggest pairs: models ↔ safety (30/47 imports), departments ↔ safety
   (10/38), models ↔ departments (19/26), models ↔ production (13/14). This is **not** just moving files. A shared
   formula moves down, or a derived value is read from `ctx.memo` or state instead of being called. Watch tick order:
   computing a value once per tick instead of on demand mid-day can change results. `stateHash` catches that, but
   the cause then has to be found. Run `--write` after each untangling. Safety (31 files in the cycle) is the core of
   it, so schedule it deliberately before any big new safety work.
4. **Complexity hotspots on touch**: when a task works in one of the top functions (`refPlay`, `endingView`,
   `ration`, `computeMix`, `financeAutopilot`, …), it leaves that function split into named steps or a rule table.
   No big cleanup pass.

## For agent briefs

> Architecture: follow the layer order in design/ARCHITECTURE.md (types/data → kernel → systems → wiring → views →
> bots/UI; import only downwards; between systems read state, don't call functions). New functions stay at
> complexity ≤ 15. `npm run metrics` must pass; never `--write` the baseline to accept a regression. If the change
> needs an upward import or a new folder-to-folder cycle, stop and ask.
