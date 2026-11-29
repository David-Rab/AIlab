# Code architecture: layers and the metrics guard

What the code's structure should be, how it's checked, and the staged plan to get there (first measured 2026-11-27,
re-measured 2026-11-29). The aim is code that's cheaper to change, and parts of the simulation that can be
calibrated on their own.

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

## Measurements behind the plan (master, 2026-11-29)

- **Imports:** 90 files in one runtime cycle, 55 mutually-importing folder pairs (43 two days earlier, with no guard
  merged). Of 945 runtime imports between folders, the best possible folder order still has 174 pointing upward. About
  40 of those go away by re-filing (action files up to wiring, `bookCash`/`fx`/`events/request` down to kernel), about
  90 are single misplaced functions or constants, and about 45 are two real knots: models ↔ safety and models ↔
  departments.
- **Data flow** (a recording of which system reads and writes which state in a two-year idle game; the recording
  leaves `stateHash` unchanged): who owns what is mostly clean. Only **11 of 268** written quantities have writers
  from two or more groups: cash (compute systems pay into the books directly), the build queue and evals (research,
  people, models and products), rival labs' compute and money (the compute market and capital systems as well as the
  rivals), and deployments (safety framework and revenue). The real problem is **breadth of inputs**: a typical system
  reads 6–20 quantities owned by 5–8 other groups, and nothing declares them. A lot of the coupling also runs through
  function calls into other areas, not through state.
- **What this means for calibration:** to run any part alone, you must supply everything it reads, and today the only
  way to find out what that is is to read the code. The goal is not fewer links (a coupled world needs them). It's
  that **each part's inputs are explicit, few and pluggable**, so any part can run with stand-ins for the rest.

## Plan in stages

**Interleaving rules**
- Each stage is self-contained: it ends merged to master with its own checks green, and nothing is left half-done.
  Any other development can happen between stages. From S0 on, the guard stops the structure getting worse meanwhile.
- **Quiet window** = the stage changes import lines across the engine. Land it when few branches have engine changes
  in flight (`git diff --name-only master...<branch> -- src/engine`). All other stages touch only their own area, so
  schedule each one when that area isn't mid-flight.
- Stages after S2 follow the designer's decisions from S2. The designer also chooses the order of the S3 and S5
  sub-stages.
- The tests that apply: tsc, each task's own targeted check, fixtures, and `stateHash` comparisons (TESTING.md).
  Heavy runs happen only at the designer's say-so.

| Stage | What | You get | Needs the designer | Size | Behaviour risk | Window |
|---|---|---|---|---|---|---|
| S0 | Guard live | Structure stops getting worse | no | 15 min | none | any |
| S1 | Data-flow check + generated input map | A readable map of who reads what; new tangles are caught | no | 1 task | none | any |
| S2 | Input map review | Decisions: intended vs accidental links, owners, layer order | **yes, 1–2 h, can be split** | session | none | any |
| S3a–d | One owner per shared quantity | Cash, pipeline, rival labs and deployments each have one owner | review | 4 small tasks | low | per area |
| S4a–b | Re-filing + misplaced pieces | Visible layers; upward imports 174 → about 45 | no | 1 + 2–3 tasks | none | **quiet** |
| S5·group | Declared inputs + stand-in, one group at a time | **That group can be calibrated alone** | picks the order | 1–3 tasks per group | medium (tick order) | per area |

**S0: Guard live.** Re-baseline `npm run metrics` to today's code and merge. Done when `test:quick` shows `metrics`
passing on master.

**S1: Data-flow check.** Turn the recording into `scripts/v2/flow.ts`. It plays one short idle game and one short bot
game (so player actions are covered too) with the recording on, and checks that the recording changes nothing. It
generates `design/arch/INPUT-MAP.md`, which lists in plain names, per group: what the group reads from each other
group, what it writes that others read, and the shared quantities. The ratchet fails on a new quantity gaining
writers from a second group, or on a system's cross-group inputs growing. Full tier (about 10–20 s). Tooling only.

**S2: Input map review** (designer and lead). Go through the map group by group. Each link is marked *intended*
(part of the model), *accidental* (code convenience) or *unsure*. Decide who owns each of the 11 shared quantities.
Confirm the layer order of the systems, and the order for S3 and S5. Output: `design/arch/INPUT-DECISIONS.md`. It's a
finite list and can be spread over several sessions.

**S3: One owner per shared quantity.** Four independent sub-stages, in any order, each its own small task and merge:
S3a cash (compute pays through finance's ledger), S3b the engineering pipeline (build queue and evals), S3c rival
labs' compute and money, S3d deployments. Other parts send requests to the owner instead of writing the quantity
directly. `stateHash` stays identical unless an S2 decision changes behaviour on purpose, and any drift is explained
before the merge.

**S4: Re-filing** (quiet window). S4a: split `core/` into kernel, wiring and views, move the action files up to
wiring and the shared basics down to kernel. S4b: move the misplaced functions and constants, in 2–3 batches by area,
from a destination list the lead writes using S2's layer order. Pure moves, so `stateHash` stays identical. Afterwards
the guard's cycle check becomes "no import points up the declared order", using the remaining count as its baseline.

**S5: Declared inputs, one group at a time.** This is the payoff. For a group the designer picks:
- remove the accidental links marked in S2;
- gather the intended inputs into one declared input, read once per tick, with other groups' derived values exposed
  as state or memo rather than called;
- add a stand-in for those inputs: fixed values, a scripted path, or a **replay recorded from a coupled game**. A
  replay feeds only values the real game produces, so it follows the no-harness-only rule.

S5 for a group is done when that group's systems run in a constructed test with only their declared inputs supplied,
and the guard holds the input list at its baseline. After that, calibrating the group alone means running it with
stand-ins for everything else. The first group gets an Opus design pass, because it sets the pattern; later groups
follow it on Sonnet. The models ↔ safety and models ↔ departments import knots get resolved inside the S5 stages for
those groups. The behaviour risk is tick order (a value computed once per tick instead of on demand mid-day). Any
`stateHash` drift is explained before the merge.

**Ongoing, not a stage:** when a task works in one of the hotspot functions (`refPlay`, `endingView`, `ration`,
`computeMix`, `financeAutopilot`, …), it leaves that function split into named steps or a rule table. Coding briefs
carry the paragraph below.

## For agent briefs

> Architecture: follow the layer order in design/ARCHITECTURE.md (types/data → kernel → systems → wiring → views →
> bots/UI; import only downwards; between systems read state, don't call functions). New functions stay at
> complexity ≤ 15. `npm run metrics` must pass; never `--write` the baseline to accept a regression. If the change
> needs an upward import or a new folder-to-folder cycle, stop and ask.
