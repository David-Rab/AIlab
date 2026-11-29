# Race vs China numbers: diagnosis (2026-11-29)

Diagnosis agent report (Opus), condensed by the lead. Script: C:/tmp/race-diag/race.mts (one RefBot game, seed 1,
default setup; ousted d823 so the last sample is Sep 2027).

## Displays

| # | Display | file:line | Selector | Quantity |
|---|---|---|---|---|
| A | Overview "The race" lanes + tooltip | src/ui/v2/panels/Overview.tsx:152-195 | `leadLanes` (engine/v2/core/hubView.ts:176) → `leadDays` | you vs each lab, public models, est ± 1.64·sd; days, + = they ahead |
| B | Top-strip LEAD chip | src/ui/v2/shell/TopStrip.tsx:66-85 | `nearestRival` (shell/selectors.ts) → `leadDays` | same; + = you ahead |
| C | World › Risk › Flows China node | src/ui/v2/panels/RiskMap.tsx:44-50 | `leadDays` | ± 1 sd |
| D | World › Risk China/Theft rows | engine/v2/actors/intel.ts:68-75, :118 | `riskSources` → `leadDays` | % |
| E | Open-weights card "China X–Y days behind" | engine/v2/models/productOps.ts:309 | `leadDays` | ± 1 sd |
| F | Action-card lead meter, quarter recap | src/ui/v2/kit.tsx:160, store.ts:380 | `leadDays` (min over labs) | days |
| G | Powers › China "US lead over China" + spark + bar | src/ui/v2/panels/Powers.tsx:370-399 | `usLeadOverChinaMonths(s, frontier(s))` (engine/v2/world/observe.ts:153, :123) | best US lab vs China; months, + = US ahead, no range |
| H | Powers rail "x mo behind the public frontier" | Powers.tsx:57 | `attentionParts` → `frontier` | months |
| I | End screen China line | EndScreen.tsx:234; endings/view.ts:311 | `lagDays(china, bestUsLab)` | truth (fine at the end) |

China's tension and talks read G's quantity (engine/v2/world/chinagov.ts:208, :328): G is a mechanic input.

## Side by side (days, + = US / you ahead)

| Date | A/B est | G Powers | G no noise | A no noise | continuous clock you vs China | continuous clock best US vs China |
|---|---|---|---|---|---|---|
| Jul 2025 | +239 | 331 | 334 | 242 | 243 | 243 |
| Jul 2026 | +32 | 95 | 207 | 145 | 24 | 37 |
| Jan 2027 | +52 | 76 | 133 | 110 | 113 | 120 |
| Jul 2027 | −35 | 143 | 217 | 40 | 41 | 74 |
| Sep 2027 | +34 | 36 | 111 | 110 | 76 | 194 |

## Root cause
1. Different question (you vs China; best US vs China), unlabelled.
2. Three sign/unit conventions.
3. Scale: `lagDays`/`daysSinceG` (capability.ts:330, :352) measure along the leader's stepped public line (inflates when
   the line is slow, grows 1 d/day between releases). `frontier()` (observe.ts:123-150) places NPC labs by reported
   lag behind the continuous frontier (not their public model) and the player by deployed G against an NPC's stepped
   public line: two zero points. Bias of G before noise: +91, +170, +13, +143, −83 d.
4. Noise: `leadDays` = exact public gap − today's TRUE `npc.d` + last report (leak: moves between reports with
   China's hidden lag, intel.ts:26). Powers uses the raw report with no range; its big number is the instant value
   though its glossary says four-quarter average.

## Verdict
Overview family = right shape (truth + one report error, range), distorted by the stepped-line measure, small leak.
Powers = wrong in construction. Designer decision 2026-11-29: move the race to Powers and switch Powers + China
mechanics to the less wrong (leadDays) family now; the full fix (one continuous-clock race measure, stored report
error, truth twin for theft/endings) later → design/OPEN.md.

## T5 result (2026-11-29, merged into uifix e7c20eea)
- Race card → src/ui/v2/panels/Race.tsx, on Powers above the three columns; LEAD chip, DecisionModal rival link and
  World › Risk lead lever jump to powers#ctl-leadtrack. Overview keeps the Hub (+ Goals).
- `usLeadOverChina(s, 'truth' | 'player')` (engine/v2/world/observe.ts:160): max over US labs of lagDays lead over
  China's public model, days, + = US ahead; 'player' adds report errors like leadDays. China tension/talks read
  'truth' via chinaSeenLead (chinagov.ts:192); leadHist now in days (thresholds unchanged: 6 / 3 months).
- Powers China card: estimate in days with a 90% range; the spark and "smoothed over four quarters" row removed
  (leadHist holds truth; drawing it would leak).
- Before/after (RefBot seeds 1, 2): seed 1 tension now reaches rung 2 (d436–636), as seed 2 already did; talks never
  open in either. Nothing tuned.
- Known inconsistency left for the full fix: lagDays is not additive (e.g. Tarnwick +165 d vs you, China −36 d vs
  you, yet US lead over China +256 d, not ~201 d).

## Full fix (later → design/OPEN.md)
1. One continuous-clock race measure replacing lagDays on the stepped line; re-base the attention lag (Powers rail
   "x mo behind the public frontier") and retire frontier().lagMonths.
2. Store each report's error instead of reported − today's true npc.d (removes the leak in leadDays and 'player').
3. A stored history of the player's estimate so the Powers spark can return.
4. Tension/talks ticks and the end screen read an explicit truth twin.
5. Theft: theftYearOdds takes leadDays (estimate) while rivalTheftHazard uses truth: pick one rule.
6. After-run tension days identical across seeds: check whether quarter alignment dominates.
