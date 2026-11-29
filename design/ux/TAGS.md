# Tags: the one notification channel (spec, designer-approved 2026-11-29)

Replaces: nav badges (shell/watch.ts navBadges), tab badges that count stock, the bottom-bar alert chip
(shell/AlertQueue.tsx alertGroups + Watch list), the speed-1–4 auto-pause rules and the separate fast-forward stop
rules (store.ts tickOnce / stopReason). Evidence: NOTIF-INVENTORY.md (one RefBot game).

## 0. Mockup decisions (designer, 2026-11-29; mockups design/ux/mockups/tags/ on branch uf-tagmock)
- Build as the mockups show. "New" tags use the game's existing teal info colour (not blue); needs-you amber; severe
  red AND a "!" glyph (not colour alone).
- Each line in a hover list names its sub-tab (a panel's hover mixes sub-tabs).
- The pause toggles live in a "Pause on" button next to the speed controls (two-column panel grouped by panel);
  the old three auto-pause switches in the ≡ menu go.

## 1. Model
- A **tag** is attached to one **sub-tab** (panel + tab). Tags add up to the panel's nav item: the nav item shows the
  total count and the worst tone of its sub-tabs. Hover a nav tag or tab tag: the list of its items (one line each,
  date). Click the nav tag: opens the sub-tab with the worst/newest tag.
- Two kinds:
  - **New** (info, blue): something finished or arrived. Clears when the player opens that sub-tab (seen-watermark
    per sub-tab: an item shows while its day > lastSeen[sub-tab]). The watermark is saved with the game.
  - **Needs you** (warn amber; bad red when severe): a live problem with its fix on that sub-tab. Clears when the
    condition clears, not when seen. Not dismissible.
- No other badge exists. A tab badge that counts a stock (runs active, evals queued) is removed.
- **Rule against stock tags:** a needs-you tag on in more than ~20% of sampled weeks of a played game is a stock, not
  a signal: raise its threshold or drop it (checked once at build time with a one-game script, not a test).

## 2. Catalog (⏸ = pauses by default; each type toggles in the speed menu)

| Panel › sub-tab | New | Needs you |
|---|---|---|
| Models › Your models | training run finished: pretraining, post-training, player-launched distill ⏸ (automatic cheap-tier distills: no tag, no pause); milestone reached ⏸ | — |
| Models › Evals | first eval result on a model ⏸ | — |
| Training › Runs | — | training compute with no running run to draw it; a run stalled |
| Research › Projects | project result (works / fails / built into the recipe) | science teams with no project |
| Products | product launched | a newer model is ready to serve a product; products capped by serving compute |
| Compute | chips delivered; site or building live | delivered chips idle (racks full) |
| Lab › Board / People | — | compute no use draws on (above a real threshold); morale low |
| Safety | key finding (DISC / NEG / revealed false) | critical traits unseen; incident about to go public ⏸ |
| Finance | raise closed; contract signed | runway turning tight/distress ⏸; covenant or promise at risk; board confidence low |
| Powers | rival or China milestone; new law in force | a binding pledge waiting for Honour/Amend/Break |

Decisions (event chips) and crises always pause (not a tag type; they stay in the bottom bar).

## 3. Pausing
- One rule set for speeds 1–4 and fast-forward: stop on a decision, a crisis, the ending, and on any tag item whose
  type has pause on. Fast-forward targets (next run done, quarter, date) still stop where they target.
- The speed menu lists the tag types with a pause toggle each (saved in prefs, as today).
- The old catch-all "any log entry with severity ≥ 3 pauses" is removed.

## 4. Bottom bar
- Keeps: decision chips with ring timers; the flash after a player action; one headline line (world news only:
  headlines, plus world-scale lines). Removed: the alert chip and its list.
- Per-tool validation lines, team-joins lines and other routine severity-1 lines no longer feed the ticker (they stay
  in their panel's own history where one exists).

## 5. Overview
The Overview's Watch card is already gone; no digest of tags is added (the nav is the index).

## 6. Engine
- "New" items need a stable record: the log entries that feed them carry a `tag` id (one of the catalog's New types)
  set at the call site. Mapping by log `kind` is too coarse (180 call sites).
- "Needs you" items are pure selectors over visible state (as shell/watch.ts is today), moved into the tag catalog.
- The catalog is one table in the UI layer: id, panel, tab, kind, tone rule, default pause, label, selector or log tag.
