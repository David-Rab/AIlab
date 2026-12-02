# SAFETY screen rework: plan and log

Branch `safui` (worktree `../AI27-safui`). Approved mockups: `design/ux/mockups/saf2/*.png` (designer, 2026-12-02:
"look good"). Mockup code (`saf2/*.js`) is the visual reference for every task; its numbers come from the engine
selectors named in the probes `design/safety/ui/_*.ts`.

## Decisions (designer)

- Tabs: **Overview · Alignment · Instruments · Safeguards · Framework · Disclosure** (professional nouns; never
  "train / see / restrain / hold / tell" in player-facing text).
- Alignment and Instruments only show state and **link** to TRAINING / RESEARCH / LAB, where their controls live.
- Decisions are told apart by icon, not colour. Colour = state (good / warn / bad) and the existing spheres.
- A range wider than 30 points is the hatched amber "can't see" range with an eye-off mark, never an "Unknown" badge.
- No prose in permanent UI; explanations live in tooltips (≤ 2 sentences + rows).

## Information map (one home per datum)

| Datum | Home (level) | Was |
|---|---|---|
| Loss-of-control risk (lab's highest) | top bar (L0), links to SAFETY › Overview | top bar + SAFETY header tile |
| LoC risk of the picked model, its chain (would act against you, gets past safeguards, footholds, exposure) and exposure vs what the world survives | Overview, chain card (L1) | header tile + its tooltip |
| Sight curve, sight limit, next run's read chance | Overview, Sight card (L1) | header tile |
| Unstopped harm (picked model) by severity | Overview, harm card (L1) | header tile |
| Unstopped harm per deployment | Safeguards, deployment row (L1) | — |
| State of the five decisions | Overview, decision cards (L1), each links to its home | — |
| Harmful-acts table | Overview › "by act" drawer (L2) | Risks tab |
| Trait beliefs (family + trait, range, framework line, hidden-goal mark) | Alignment (L1); evidence per trait in its tooltip (L3) | Model tab |
| Next run pushes, training settings (read-only) | Alignment, right column (L1); controls on TRAINING | Model / TRAINING |
| Where beliefs come from | Alignment, title tooltip (L3) | Model tab card |
| Instrument reliability, validation, settings toggles | Instruments (L1); main limit + history in tooltip (L3) | Instruments tab |
| Hidden goals you can read | Instruments (L1) | Instruments tab |
| Tests vs real use | Instruments (L1) | Model tab |
| Deep looks, disagreements, "Look into this model" | Instruments (L1) | Incidents tab, Instruments tab |
| Safeguard level per deployment (control), its key stop / cost / harm | Safeguards row (L1); full comparison on expand (L2); items (L2) | Restrain tab |
| Framework hold, pause frontier training | Framework status strip (L1) | Hold or stop + header tile |
| Framework rules (skill vs line, requirements, threshold stepper, status) | Framework (L1) | Hold or stop |
| Release checks, external evaluation, stop using a model (+ cost) | Framework, right column (L1) | Hold or stop |
| Incidents (timeline + list, disclosure status, override) | Disclosure (L1) | Incidents tab |
| Disclosure policy, findings, published results, commitments | Disclosure, right column (L1) | Tell tab |

Old tab ids keep working through `TAB_ALIAS` until T8 re-points every link (tags.ts, limits.ts, other panels) and
removes the aliases: risks/lines → overview · model/graph → alignment · restrain/safeguards/footholds → safeguards ·
hold → framework · tell/incidents → disclosure.

## Tasks

Order: T0 alone; then T1–T7 in parallel (each in its own worktree branched from `safui` after T0, one new file + its
css each, so they don't collide); then T8. Model: Sonnet high for all (exact specs from the mockups).

| # | Task | Owns (writes) | Status |
|---|---|---|---|
| T0 | Foundation: Safety.tsx header (title, picker, six tabs with icons; tiles removed), TAB_ALIAS, DEFAULT_TAB, stub files for the new tabs + drawer (each stub renders the old tab's component, so the game works between tasks), shared bits moved to safetyKit.tsx (useSafetyPick, chance/rate formatters, CantSeeRange bar) | Safety.tsx, safetyKit.tsx, safety.css, stubs, tags.ts DEFAULT_TAB | done |
| T1 | Overview tab | SafetyOverview.tsx, safetyOverview.css | |
| T2 | "By act" drawer | SafetyActs.tsx, safetyActs.css | |
| T3 | Alignment tab | SafetyAlignment.tsx, safetyAlignment.css | |
| T4 | Instruments tab (incl. tests vs real use, deep looks), rewritten in place | SafetyInstruments.tsx, safetyInstruments.css | |
| T5 | Safeguards tab | SafetySafeguards.tsx, safetySafeguards.css | |
| T6 | Framework tab | SafetyFramework.tsx, safetyFramework.css | |
| T7 | Disclosure tab (incl. incidents) | SafetyDisclosure.tsx, safetyDisclosure.css | |
| T8 | Cleanup: delete the old tab files and css, re-point links to new tab ids and drop TAB_ALIAS, glossary terms for every new label, uitest updates (data-test ids, Term/one-home/raw-float checks pass), AS-BUILT "Where on screen" column, OPEN.md rows | old Safety*.tsx, uitest.mjs, glossary.ts, docs | done |

Rules for T1–T7: may read any old Safety*.tsx and copy code, but never import from an old tab file (only from
safetyKit.tsx, engine, ui, kit); new glossary terms are added in glossary.ts directly after an existing safety
entry they relate to; checks = `npx tsc --noEmit` + `npx vite build` + `node scripts/tools/shot.mjs` of the tab on
day400 and day900, compared by eye with the mockup. No uitest runs in task agents (T8 runs it, after asking).

## Log
- T0 done: new Safety.tsx shell (icon tabs, no tiles), TAB_ALIAS + DEFAULT_TAB, five stubs + ActsDrawer stub, tiles exported from SafetyRisks (shown above the old Risks tab in SafetyOverview for now), useSafetyPick/chance/rate + CantSeeRange (css .sf-tb) in safetyKit; tsc + vite build clean, six day400 shots checked.
- 2026-12-02 lead: merged T4 (saf-in), T2 (saf-acts), T6 (saf-fw, + lead fix: wider rule-name column), T5 (saf-sg). tsc clean.

### For T8 (collected from task reports)
- Header model picker label is too long and truncates ("…safety scien"): show name + "AI staff + N products", jobs in its tooltip.
- Safeguards › expanded AI staff › "Stop rate, step by step": the "What binds: …" sentence is prose in permanent UI → tooltip.
- Dropped, need the designer's yes/no: old "Detection grid" drawer (Instruments; the Overview sight curve covers it), old "What to watch for" card (Safeguards), "Restraint levels" cross-link (Framework).
- Results drawer (publish policy + per-result Publish) moves to Disclosure (T7 told).
- Not seen rendered (no fixture state): Framework active hold + Override/Resume, framework-minimum marker on Safeguards. T8 constructs these states for shots.
- Items editor ids changed: `rst-items.<id>` → `sg-items.<id>`; uitest to follow.
- Old files now unreferenced or soon: SafetyRisks, SafetyModel, SafetyRestrain, SafetyRestrainItems, SafetySteps, SafetyControl, SafetyHold, SafetyIncidents, SafetyTell + their css; `.sf-tabs` rule.
- 2026-12-02 lead: merged T3 (saf-al).
- T8: Alignment's "Next run" card reads the run in training (the Training plan is local UI state); title it "Run in training · ready <date>" when a run is going, "Next run (standard plan)" otherwise. Footer counts all 17 traits (incl. Other traits); fine. safetyKit RangeVal still prints "Unknown" in the evidence drawer → "can't see".
- 2026-12-02 lead: merged T7 (saf-dc). Its worktree holds two untracked throwaway files (scripts/v2/fixtures/tmpinc.json, design/safety/ui/_tmpfix.ts), never committed; they go with the worktree.
- T8: Disclosure row "Withheld" shows a stray icon between its two chips; publish-policy segment labels lower-case ("none / selective / all") → capitalised like the other segmented controls.
- 2026-12-02 lead: merged T1 (saf-ov); glossary conflict resolved (kept T6's releaseChecks/externalEval/canEvade; one getsPast entry). tsc clean, build ok, Overview shot matches the mockup.
- T8: Overview › Instruments card: check the binding-limit line ("short of research engineers") appears when RESEARCH shows "limited by research engineers" (day400 shows it on Research but not on the card). Exposure chart: a thin red spike at the exposure marker (density drawn through the marker?) — check.
- 2026-12-02 T8 done: nine old tab files and four css files deleted, dead rules pruned from safety.css, TAB_ALIAS gone; every link, tag, alert tab (engine alerts.ts now names framework / disclosure / safeguards) and limit home points at the new tabs; the For T8 items fixed (picker label, What binds tooltip, run-in-training title, Can't see range, Disclosure labels and stray limit icon, Instruments limit line, exposure chart edge); uitest follows the six tabs (not run); AS-BUILT and OPEN.md renamed; shots of every tab on day0/day400/day900 plus a hold, an incident set and the framework-minimum marker checked. Still open for the designer: the three dropped items above (Detection grid drawer, What to watch for card, Restraint levels cross-link).
- 2026-12-02 saf-rs (readout restore): detection grid drawer (Overview 'by goal'), What to watch for (Safeguards, collapsed), framework restraint term links to Safeguards, 'removing'/'hunt only' foothold chips, instrument tooltip rows (next run, real vs planted), 'trained against'/'to port' row chips, chain tooltip Certainty + Stop rate, Sight tooltip gaps + validations, incident-count tooltip (waiting, went public, disclosed), incident tooltip (exposure, cause, deep-look state); audit in READOUT-AUDIT.md; ask: race chart, per-incident Look/Stop buttons. tsc clean, build ok, metrics only the pre-existing FeatureTip.
- 2026-12-02 saf-rs2: restored the capability vs sight-limit chart (detection drawer, second section), per-incident Look into this now / Stop using this model on Disclosure rows (inc-look.<id>, inc-stop.<id>), and the 'N of M at 50%+' count on Instruments hidden goals (hg-count). tsc clean, build ok.
- 2026-12-02 lead: restore tasks merged (saf-rs, saf-rs2; READOUT-AUDIT.md), uitest fixed (test-side selectors), every SAFETY number tooltipped (coverage 68% → 100%), look.staffing limit home → instruments. Full uitest: 624 passed, 2 warned (known), 1 failed (R10 look.staffing) → fixed, R10 group re-run green. Ready for designer review.
