# Playtest fixes 2026-12-01 (branch `pt`) — finished log

The designer's playtest list (7 points) → findings → fixes. Lead: Opus; workers mostly Sonnet high (Opus: T3, T12, TM,
T13b with named reasons). Findings were kept in C:/tmp/playtest-1201/*/FINDINGS.md during the work; the essentials are here.

## The playtest points and what was done
1. Distil size ignored (launch sent `studentFrac` as a string; the engine read only `studentParams`, so every student
   was 1/8): one shared size function for preview and launch; 1/32 and 1/64 added (T1).
2. Products tools menu lag: every ActBtn ran its action's year-ahead preview on every render (3-5 s per button at day
   900): availability check only, preview on hover, cached per day (T2). The tools menu now uses the lineup popover
   (add/remove with year-ahead deltas; build-then-switch-on via `onFor` on build items; locked rows link to research)
   (T8, T13e, T13f). Preview cost itself (1-3 s per option) → OPEN.md § Market (market owner).
3. Leftover rules: Enterprise full-model-only and the whole CHANNEL_VARIANTS table deleted; imported models sellable and
   distillable (T4); AG17 level-10 gate, `soon` gate, migration helpers, dead glossary entries, stale V2-SPEC §3.3.5
   removed; continual learning "full only, one stream" written into MODEL-V3 §4.6 (T6). Rival tools now obey the same
   per-product limits as the player (`toolOffered`; per-market rival lines; T5, redone on task S's store in TM).
4. Player text: style rules (top of src/data/v2/glossary.ts), `details` rows on glossary terms, Finance & board sample
   approved, then the bulk sweep of ~335 glossary entries and ~110 UI/engine strings (T11a-f, T13a). Text follows the
   code: false claims removed (antitrust scrutiny, rival fundraising, nonprofit-board reluctance, board approval of 10%
   rounds, tight-runway confidence loss, KYC "a quarter" → tenfold, rescue partner choice).
5. Radar restored on the Models card: headline level, per-skill hover, "Compare with" overlay; levels on the family tree
   and Evals (T9).
6. Pellory: (a) `leadDays` gave a phantom ±30 d estimate for labs without a public model, read by the top strip, board,
   endings, usgov, risk weights, theft odds: "no estimate" everywhere (T3, T3b; `lagDays` returns undefined). (b) its
   start lag used the 3-month uncertainty band as the lag: a no-measured-lag lab now starts behind by its compute
   shortfall vs the leader (Pellory 91 → 404 d) (T7).
7. History graphs: weekly profit, net cash flow, per-product revenue/profit/users, nearest-lab lead; sparklines on the
   Products strip and cards, Finance cash flow, the Cash and Lead tooltips, beside the radar headline (T10, T14).

## Designer decisions (2026-12-01)
Keep tool–product limits and apply them to rivals; tools menu unified with the lineup popover; text follows code, no
mechanics built from text; keep numbers shown nowhere else in details rows; hours/task S merges first, pt adapts; preview
speed is the market owner's (OPEN.md); record the safety.disagreements cross-write in the flow baseline (OPEN.md §
Safety); full-tier CPU budget question left open (OPEN.md § Tests). US government fallback lab uses public lags.

## Checks at merge
tsc (main + scripts) clean; metrics PASS (cc>15 150/152, nonNull 247/251); flow PASS (baseline recorded); fixtures
regenerated at SCHEMA_REV 133, byte-identical after the T13c refactor; test:ui 623 passed / 0 failed / 1 known warn; full
tier: all scripts pass except distribution S2 (fails on master too, OPEN.md) and the CPU budget gate (open).
Calibration moves (for the calibration session): RefBot revenue run-rate vs master's fixtures: day 400 $10.9B → $12.0B,
day 900 $32.5B → $30.1B (rival tool limits, Pellory start, lead rules); rivals' sector tier prices where tools differ by
product (mainly China); safe bot can start AG17 earlier; no-public-model starts: neutral survival score, no early theft.
