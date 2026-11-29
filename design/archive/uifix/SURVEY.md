# UI survey for requests 4, 5, 6, 7, 9 (read-only; master e6dc375d)

Paths are under C:/Users/david/Documents/projects/AI27. Line numbers as read on 2026-11-29.

## 4 + 5. Compute split (Lab allocation)

### Engine model
- Type `ComputeSplit`, src/engine/v2/types.ts:343-357. Eleven flat numeric lines, each a share of `computeOnline`:
  `training, synthetic, experiments, routine, frontier, engineering, safetyAgents, monitors, safety, serving, idle`.
  Doc (types.ts:340-342): fractions sum to 1, `idle` included.
- Held as `LabCore.split` (types.ts:368), so `s.player.split`. Rivals and China use the same shape (`allocOf`, departments/split.ts:125).
- The engine has NO nested/subdivision structure. The "zoomed-in subdivision" is a pure UI magnifier (below). The engine's
  only grouping, `GROUPS` in departments/split.ts:154, is used for presets only (training: training+synthetic; research:
  experiments+routine+frontier; engineering; serving; safety: safetyAgents+monitors+safety).
- `SPLIT_KEYS`, `SPLIT_LABEL`, `emptySplit`: split.ts:21-33.

### Normalisation (the invariant)
- `normalizeSplit(sp)` split.ts:103-110: clamp negatives to 0, divide every line by the sum; sum 0 gives `{idle: 1}`.
- `setSplit(s, sp)` split.ts:203-206 is just `s.player.split = normalizeSplit(sp)` and never rejects.
  This is the ONLY redistribution rule a player edit goes through today: a proportional rescale of all 11 lines (idle included).
- Helpers not used by the Lab editor:
  - `withFixed(base, fixed)` split.ts:114-120: fix some lines, rescale the rest pro rata to fill `1 - sum(fixed)`.
    Already the "lock the others" arithmetic, but not wired to any action; it treats `idle` as a free line.
  - `moveShare(s, key, value, from='idle')` split.ts:133-146: change one line and take/give the difference from `from`
    (default idle); only if `from` cannot cover it, the remainder comes from all other uses pro rata. NO callers anywhere
    (grep in src and scripts finds only its definition).
  - `presetSplit` split.ts:172+ (group totals set, within-group proportions kept).
- Other writers of `s.player.split` (all keep the sum at 1):
  - `autoSplitSystem` departments/autoSplit.ts:57-65 (daily, order 62).
  - `splitWithChange`, `startAgents`, `withMonitors`: departments/agentActions.ts:69-82, 242-246, 350-356. They shuffle
    `safety` <-> `safetyAgents` / `monitors` and `routine` <-> `frontier` with the sum fixed. Monitors are set on
    Safety > Safeguards, not in the Lab editor.
  - NPC labs npc/lab.ts:302; reference bot bots/ref.ts:339.

### Actions
- `setSplit` models/actions.ts:363-368: params = any subset of the 11 keys (numbers); missing keys keep the current share
  (`splitFromParams` actions.ts:323-327); then `setSplit` normalises. Preview = `splitPreview` actions.ts:340-360
  (sums deltas per currency: progress/revenue/alignment/compute).
- `splitPreset` actions.ts:369 (`reference | race | balanced | safety`).
- `compute.autoSplit` actions.ts:376 (params `on`, `to` = comma-separated use keys; at least one use required).
- `compute.lendTraining` actions.ts:399 (param `on`).
- `PlayerPolicies.autoSplit = {on, to[], last?}` types.ts:1534-1551; default `{on:false, to:['experiments']}` core/init.ts:263.
- `servingAuto` (types.ts:1556, default true, init.ts:263) is NOT a split policy: it decides how the serving pool is
  shared among products (worldfx/revenue.ts:361, 1188), toggled through `products.policy` (models/productOps.ts:459-482;
  UI Products.tsx:167). It never changes `player.split`.
- Auto-split (autoSplit.ts:31-52): idle shares (unallocated, training no run uses, serving no product needs, monitors beyond
  full watch) move daily to the listed uses in equal parts; a listed use keeps its own idle; moves below
  `AUTO_SPLIT_MIN = 0.001` are skipped. With locks, Auto-split would also need to know which lines are locked.
- Lock/hold concept: NONE anywhere (engine, policies, UI). The only "fixed" things are the unused `withFixed` and the
  read-only monitors row in the editor.

### Lab UI (src/ui/v2/panels/Lab.tsx)
- `LabBoard` Lab.tsx:561-572 holds `edit` state (`Key | 'auto' | null`) and renders `AllocBar`, then Workforce and BestMoves.
  The Allocation tab is `board`; LabTabs.tsx (LabPeople, LabWork, LabSecurity) has nothing on the split.
  The card is `id="ctl-split" home="split"` (Lab.tsx:141). Other panels link with anchor `split` (Compute header Ref
  `split`; Runs.tsx `trainingAlloc` Ref to `lab/board/split`).
- `AllocBar` Lab.tsx:110-187: the stacked bar (`data-test=alloc-bar`, one `SegBox` per use, flex = share), idle chip
  (`alloc-idle`), group legend (`alloc-group.cap|saf|prod`). Clicking a segment calls `pick` and opens the editor.
- The "zoomed-in subdivision" is the INSET (Lab.tsx:34-35, 113-114, 135-139, 167-182):
  `INSET = [engineering, routine, frontier, safetyAgents, safety, monitors]` (AI staff by job, Safety work, Safeguards).
  It appears only when `insetSum < 0.15` (`useInset`): those lines are pulled into one cluster in the main bar
  (`alloc-cluster`, Lab.tsx:125) and re-drawn magnified underneath (`alloc-inset`, `.lab-lens`, dashed connector svg
  `.lab-lensln`; widths `insetFlex`, minimum 0.13 of the inset so tiny lines stay visible). It is READ-ONLY: its segments call
  the same `pick`. It has no total of its own and no controls. Groups (Lab.tsx:29-32): cap = training, synthetic,
  experiments, engineering, routine, frontier; saf = safetyAgents, safety, monitors; prod = serving; idle.
  Bar order `ORDER` (Lab.tsx:28): training, synthetic, experiments, engineering, routine, frontier, safetyAgents, safety,
  monitors, serving, idle.
- `AllocEditor` Lab.tsx:191-230 (`data-test=alloc-editor`): local draft `alloc` (`useState(cur)`); one row per `ORDER` key
  (id `ctl-split-<key>`, class `alloc-row split-row`): dot+label, `<Slider>` (min 0, max `min(1, max(0.05, cur*4))`, step
  0.0005, Lab.tsx:210; monitors shows "set by safeguards" instead), normalised % and a "was X%" cell. Below:
  `LendRow` (Lab.tsx:234-247, `compute.lendTraining`, testId `lendTraining.toggle`) and `AutoSplitRow` (Lab.tsx:250-270,
  `compute.autoSplit`, testIds `autoSplit.toggle`, `autoSplit.to.<use>`). Warnings `split-warn` when training = 0 with
  runs running, or serving = 0 with live products. Buttons: `ActBtn id=setSplit` (Apply, params = normalised draft),
  `alloc-reset`, `alloc-close`.
- REDISTRIBUTION TODAY, Lab.tsx:195-196:
  ```
  const sum = SPLIT_KEYS.reduce((a, k) => a + Math.max(0, alloc[k]), 0) || 1;
  const norm = Object.fromEntries(SPLIT_KEYS.map((k) => [k, Math.max(0, alloc[k]) / sum]));
  ```
  A slider change only sets `alloc[k]` (Lab.tsx:210 `setAlloc({...alloc,[k]: v})`); nothing else moves in the draft.
  Every row's displayed % is `norm[k]`, so all other rows shrink or grow proportionally (idle too, being one more line).
  The slider thumbs show the raw draft, not `norm`. Nothing is applied until "Apply allocation" sends `norm` to
  `setSplit`, which normalises again (idempotent).
- BestMoves cards build a `next` split by hand and send `setSplit` (Lab.tsx:470-481).
- Selector re-exports core/selectors.ts:40; glossary data/v2/glossary.ts:79 (`split`: "Set on Lab only").

### What 4 and 5 touch (facts only)
- No engine field for locks. Locks could live in the editor draft only (set locked lines fixed, rescale the unlocked into
  `1 - sum(locked)`; `withFixed` is that arithmetic but includes idle as free) or be persisted as a policy field if they must
  survive a reload. `setSplit` already takes a full vector, so a draft-only lock needs no engine change. If Auto-split
  should respect locks, `autoSplitPlan` would need the locked set.
- A subdivision with its own total maps onto the INSET keys: total = sum of those shares; inside, shares normalised to
  that total; all doable in the draft before `setSplit`. `monitors` is in INSET but read-only (set on Safety), so it must be
  fixed inside the subdivision. Today the inset is shown only when its sum < 15%, while the editor always lists all 11 rows flat.

### Tests
- scripts/v2/uitest.mjs:395-415: Compute has no allocation controls; Lab bar (`alloc-bar [data-seg=training]`, `alloc-idle`,
  five `data-row`, `data-home=bestMoves`); a bar segment opens `alloc-editor`; slider `#ctl-split-training input[type=range]`;
  `[data-act=setSplit]` applies; Best moves Do; split restored with `ai27v2.act('setSplit', ...)`.
- uitest.mjs:531-534 (idle inside training segment `.idle`, `alloc-idle`, autoSplit toggles `[data-home=autoSplit]`),
  :552-565 (zero training shows `split-warn`, `setSplit` applies zero; 0.3 case), :2361 (idle serving `[data-seg=serving] .idle`).
- scripts/v2/idle.ts and scripts/v2/products.ts write `player.split` directly; scripts/v2/lint-ux.ts lists `split` as a term.
- No test names `alloc-cluster` or `alloc-inset`, and none tests `moveShare`, `withFixed` or `normalizeSplit` directly.

## 6. Runs sub-tab: share of training per run

### Engine: already present
- `TrainingRun.poolShare: number` (types.ts:632, "share of the training pool this run takes (player sets priority)").
  `POOL_SHARE_RANGE = [0.02, 1]` (models/runs.ts:74); `RUN_POOL_DEFAULT = {base 0.6, post 0.2, distill 0.1, continue 0.3}`
  (runs.ts:72). The continual-learning stream takes `STREAM_POOL_SHARE = 0.15` first (data/v2/runDesign.ts:124;
  `streamShare` runs.ts:119).
- Allocation across concurrent runs, `poolAllocation` models/runs.ts:126-132: each training run (`trainingRuns`, runs.ts:122:
  status running, not waiting for setup, FLOP not done) gets its `poolShare`; if the sum exceeds `1 - streamShare`, all are
  scaled by one factor `k = avail/sum`. Shares are asks, not a normalised split.
  Used by `runsSystem` (daily, order 40) runs.ts:965-975 (`run.flopDone += alloc.get(id) * runFlopPerShareDay(s, run) * ops`),
  `runEtaDays` runs.ts:157-163, `shareIfLaunched` runs.ts:148-153, `idleTrainingShare` runs.ts:134-139
  (`1 - stream - sum(poolShare)`, floored at 0; that idle goes to experiments / data generation or is lent), `planRun` runs.ts:727-728.
  The pool itself is `p.split.training * computeOnline`.
- ACTION ALREADY EXISTS: `runs.setShare` models/actions.ts:188-205: params `runId`, `share`; apply sets
  `r.poolShare = clamp(share, 0.02, 1)` on a run with status running or paused; available only when some run is running;
  preview gives a progress and compute delta. Called by the reference bot (bots/ref.ts:679-680). NO UI calls it
  (grep `runs.setShare` in src/ui finds nothing).
- Minimal change for (6): none required in the engine for a per-run weight. The state field (`poolShare`), the action
  (`runs.setShare`) and the tick use (`poolAllocation`, scaling when over-asked) all exist. Optional:
  - if the designer wants shares shown as a split of the pool that always sums to 100% (not asks that scale down), the UI
    can normalise a draft and send one `runs.setShare` per run, or a new batch action `runs.setShares` (many runId:share pairs
    at once) avoids intermediate states. `poolAllocation` already normalises over-asks. Under-asks leave idle training compute
    (the Lab idle chip), which is a design choice to settle.
  - the stream's 15% is fixed, not adjustable.

### Runs.tsx today (src/ui/v2/panels/Runs.tsx, 324 lines)
- Mounted by Training.tsx:165 (`tab === 'runs'` renders `<RunsView s={s} />`); tests call it panel `blueprint`, tab `runs`.
- `RunsView` Runs.tsx:35-55: memo keyed on day plus each run's (id, status, poolShare); computes `runHistory`, `poolAllocation`,
  `evalQueueView`; layout `Timeline`, then `ForecastPanel` + `RunningNow`, plus `RunDrawer` when a run is opened.
- `Timeline` (Runs.tsx:58-165): lanes Pretraining / Post-training / Distil / Evals, bars per run (`data-run`), month axis.
  Under it `div.rn-compute[data-test=runs-compute]`, "Training compute now": a stacked mini-bar `rn-cbar` of per-run
  effective shares + stream + idle, text `data-test=spare-share`, tooltip lists the runs, link chip to LAB. Read-only.
- `RunningNow` (Runs.tsx:~218-262): shows only the run with the largest allocation: `data-test=run-share` ("Training share:
  X% of training compute", tooltip Asks vs Gets today) and a `Ref id=trainingAlloc` to `lab/board/split`. Other running runs are
  only chips ("Also running") that open the drawer. No controls except Cancel run.
- `RunDrawer` (Runs.tsx:~265-324): "Training share ... asked", read-only.
- uitest comment "UB-F" records a deliberate earlier decision: the share -/+ was removed from Running now so the allocation's
  one home is LAB. Request (6) reverses that for training shares.

### Tests
- scripts/v2/uitest.mjs:515-528: launches a base run; `[data-test=runs-timeline] .rn-bar[data-run]` count = runs;
  `[data-home=runningNow]` has `run-share` and `run-eta`; asserts there is NO `[data-act^="run-share-"]` in Running now (must change);
  `[data-ref=trainingAlloc]` opens LAB; `[data-test=runs-compute] .dv-chip` and text `idle`.
- Present but unasserted data-tests: `runs-view`, `fc-rows`, `fc-inside`, `run-drawer`, `run-open`, `run-stall` / `run-ok`, `spare-share`.
- Launch-time share: Training.tsx:105, 240, 690-705 (LimitsStrip buttons 20/40/60/80/100%, `data-pool`); poolShare is also
  referenced in scripts/v2/data.ts, effective.ts, lint-tips.ts, lint-ux.ts. No engine test targets `runs.setShare` or
  `poolAllocation` directly.

## 7. Distill size dropdown

- Built in src/ui/v2/panels/Training.tsx `DistilRows`, lines 509-530. The student row (`data-line="student"`) is
  `<select data-test="bp-hold" value={p.holdVersionId ?? ''}>` with:
  - `<option value="">{STUDENT_WORDS} the teacher</option>` (Training.tsx:522). `STUDENT_WORDS` (line 50) comes from
    `STUDENT_DEFAULT = 1/8` (data/v2/runDesign.ts:115): "an eighth". This is the "1/8" option.
  - `vs.filter(v => v.id !== p.teacherVersionId).map(v => <option value={v.id}>match {v.name}</option>)` (Training.tsx:523):
    one option per other non-retired, non-rolled-back model version. This is the "sizes of other models": "match X" = the
    smallest student that reaches version X's skill. The tooltip (Training.tsx:520) says so.
- State and conversion: `p.holdVersionId` lives in the launch params. `toLP` Training.tsx:101-115:
  `if (t && hold) lp.studentParams = studentToHold(s, t, hold)`; with no hold `studentParams` stays undefined.
  `studentToHold` worldfx/serving.ts:83-88 calls `studentParamsFor(nT, gap)` serving.ts:78-82: smallest student at most `gap`
  OOM below the teacher on SWE work, floored at `PARAM_RANGE[0]`, capped at the teacher's size.
  The `launchDistill` params builder (models/actions.ts:108-116) accepts `teacherVersionId`, optional numeric `studentParams`
  and optional `holdVersionId`. Bots pass `studentParams` directly (bots/ref.ts:478-500). `CHEAP_TIER_RATIO =
  LINEUP.ratios[1]` (models/cheapTier.ts:16; data/v2/serving.ts:222, ~0.177) is used by Auto-make cheap tiers, not this dropdown.
- What the engine accepts: `pretrainSourceOfParams` models/runs.ts:534-540:
  `nS = clamp(p.studentParams ?? nT * STUDENT_DEFAULT, PARAM_RANGE[0], nT)`; `PARAM_RANGE = [1e9, 1e14]` (runDesign.ts:46).
  So any student from 1e9 active parameters up to the teacher's own size; no minimum or maximum fraction of the parent.
  Tokens = `DISTILL_TPP * nS` (DISTILL_TPP = 20, runDesign.ts:112). The launched run freezes `studentParams` and `tokens`
  (runs.ts:793-798).
- Cost and quality: `distillFlop = 2*nT*tokens + 6*nS*tokens` (models/effective.ts:275); gap
  `distillGap = max(0, DISTILL.a + DISTILL.b*log10(nT/nS) + slope*short-of-tokens)` (effective.ts:269-273): a smaller student
  costs fewer FLOP, serves cheaper, and lands further below the teacher. Default pool share for a distill run is 0.1.
- A fraction dropdown (1/2, 1/4, 1/8, ...) needs no engine change: `lp.studentParams = fraction * paramsOfVersion(s, teacher)`
  (clamped by the engine), set in `toLP` in place of the `holdVersionId` path. Runs.tsx:289 shows "Student size" from
  `run.studentParams` in the drawer, so it already displays any value.

### Tests
- No uitest touches `bp-hold`, `bp-teacher` or `DistilRows` (grep of scripts finds none).
- scripts/v2/serving.ts:1000 (engine-level comment/test using `launchDistill holdVersionId`), scripts/v2/shots/build-b.mjs:48
  (screenshot script drives `launchDistill`). The Launch panel is exercised in uitest for base runs (`[data-act=launchBase]`).

## 9. Compute bar chart vs Sites chart (src/ui/v2/panels/Compute.tsx)

Both are on Compute > Overview (`Overview`, Compute.tsx:828-843), inside grid `.cmp-main` (compute.css:52-55: columns
`minmax(0,1fr) 440px`; chart row height 590px; sites row below in column 1). BuildLoad.tsx is unrelated (it is the engineers'
build-capacity bar with no time axis).

### Bar chart: `Forecast`, "Capacity and fleet" (Compute.tsx:128-222)
- Data: `Overview` passes `[...computeHistory(s, 4), ...computeForecast(s, 10).quarters]` (Compute.tsx:829-836).
  `computeHistory` (compute/forecast.ts:216-222): up to 4 recorded past quarters (`finance.ws3.computeHist`, kept to 8,
  written by `computeHistQSystem`; none at game start). `computeForecast` (forecast.ts:139-214): the current quarter plus
  10 ahead = 11 bars. So up to 15 bands.
- X axis: categorical quarter bands in one SVG, `bw = (W - L - R) / n`, `x(i) = L + i*bw`, `L=54, R=14`, `n = fc.length`
  (Compute.tsx:130-136). Labels `qLabel` (Compute.tsx:34-37, "Q3 26"). The "today" dashed line sits at `x(nowIdx+1)`.
  SVG width = card width via `useBox` ResizeObserver (Compute.tsx:51-65). No scrolling, no zoom: all bands always fit.
- Future data (forecast.ts:139-214): open orders assumed to fill in full (`deliveries` per quarter from `s.player.orders`: undelivered
  qty at `max(dueQ, q0+1)`, LTA orders repeating each quarter until `ltaEndQ`); racks from each site's per-building go-live
  quarters (`siteBuildingLiveQs`, so campuses add racks building by building); cloud contract start/end; chips' kW per H100e
  shrinking by `KW_STEP` per quarter. Events past the last bar are returned as `later` and drawn as text at top right
  (`later.slice(0, 2)`, Compute.tsx:214). Planned bars use hatched fills (`url(#cfcRun)` etc.); line = powered capacity.
  Y axis: nice-rounded max recomputed from the data (<= 6 ticks).
- `computeForecast(s, ahead)` takes `ahead`; only 10 is requested.

### Sites chart: `SiteRows` (Compute.tsx:911-1011); data from `siteBars` and `siteBuildingsView` (forecast.ts:60-108)
- One grid row per site (`.dcs-row`, compute.css:102: columns `150px 92px minmax(0,1fr) 104px 286px`); the 3rd column `.dcs-tr`
  is the timeline track. DOM/CSS, not SVG: `<i>` bars with `left: X(q)` and `width: W(a,b)` in percent.
- X axis (Compute.tsx:~925-935): continuous quarter coordinate. `Q0 = floor(min(q0 - 5, ...starts))`,
  `Q1 = ceil(max(q0 + 8, ...ends))`, where `starts` are the earliest permit/power/construction starts of sites not yet fully
  live and `ends` are `(lastLiveQ ?? liveQ) + 1`. `frac(q) = (q - Q0)/(Q1 - Q0)`, clamped 0..1. `now` is the fractional current
  quarter. So the window is at least 5 quarters back .. 8 ahead (13 quarters) and widens with the data; px per quarter changes
  with it. Year ticks and a "today" tick and `.nl` line at `X(now)`. No scroll.
- Future data: `siteBars` (forecast.ts:87-108): permit, power-wait and construction intervals plus `liveQ` / `lastLiveQ` from
  `siteBuildingLiveQs`; per-building diamonds (`.lv`) at `b.liveQ`; each bar drawn solid before now and hatched after (`part()`).
  Orders and cloud are not on this chart.

### Why they do not align today
- Different coordinate systems. Bar chart: n equal bands, window q0-4 .. q0+10, plot x from 54 to W-14 inside an SVG.
  Sites: percent of the 3rd grid column (which starts after 150+92+gaps px), window q0-5 .. q0+8 or wider, data-dependent.
  Window start, window end, left edge in px and width in px all differ, and each is recomputed from its own data.
- To share one x axis, a single `quarter -> px` mapping (same window `[Qa, Qb]`, same left inset and same width) must feed both,
  and the Sites grid's first two columns (about 252 px plus gaps) and the SVG's `L=54` must be reconciled, e.g. one wrapper whose
  inner scroller holds both with a common left gutter. For "fixed visible frame, scroll into the future" both sit in one
  horizontal scroll container. The data already reaches further: `computeForecast(s, ahead)` accepts a larger `ahead`, `later`
  already lists later events, and `siteBars` has no horizon limit. Row heights and `.cfc-box` min-height 380 (compute.css:82-84),
  `height: 590px` (compute.css:53) are fixed, which a scroller must preserve.
- Tooltips key on `q` (`data-q`, `QuarterTip` Compute.tsx:224-241).

### Tests
- scripts/v2/uitest.mjs ~1728-1760: `[data-home=sites] .dcs-row:not(.ax)` count equals `s.player.sites.length`,
  `[data-test=sites-live]` text, no `[data-tab=sites]`; `[data-test=site-buildings] [data-opt=...]` (BuildCard, 1747-1760).
- uitest.mjs:397: Compute has no `[data-tab=split]`; `[data-panel=compute] [data-ref=split]` link.
- scripts/v2/sites.ts: engine checks for `siteBars` (:168-180), `computeForecast(s, 10)` (:627), `siteBuildingsView`,
  `siteBuildingLiveQs`, `siteLiveQ`. scripts/v2/_probe_fc.ts and _probe_lta2.ts are probes, not checks.
- No test asserts `.cfc-svg`, `data-q`, the chart axis, or alignment between the two charts.
