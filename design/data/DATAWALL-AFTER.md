# STEP6 data wall on the new data system (DATA-TRAINING §0–§3)

Measured on branch dt-probe, commit **e803cac6** (from dataspec; SCHEMA_REV 134). Probe: scripts/v2/_probe_datawall2.ts in C:\Users\david\Documents\projects\AI27-dt-probe. RefBot (ALL.ref), first CAL seed (2027), alignment medium, start leader, played to the game's end / first ASI + 2 y / 2045. Raw logs: C:\tmp\dataspec\dt-<world>.json. Compare: design/data/DATAWALL-BEFORE.md (old system, master 366f24b0).

Columns: S = text stock (T) at launch; web/lic/use/reph = parts of S (T, after quality weights; reph = rephrasings); passes = tokens / S; lost = log10 fD (OOM of capability lost to repetition); lic bought = licences bought since the previous base (tokens T, $B).

## tl-fast

Ended 2029, ending: **ousted**; first ASI (milestone 6): not reached; 132.8 s.

Milestone days (raw, day 0 = game start): {"0":0,"1":193,"2":457,"3":1205}

### Bases

| kind | date | params (B) | tokens (T) | S (T) | web | lic | use | reph | passes | lost (OOM) | lic bought (T, $B) | stream share set/cap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| base | 2025.5 | 351 | 140 | 413 | 107 | 30 | 0.5 | 276 | 0.339 | 0 | - | - |
| base | 2026.3 | 608 | 243 | 466 | 113 | 30 | 12.7 | 311 | 0.522 | 0 | - | - |
| base | 2027 | 786 | 314 | 523 | 119 | 30 | 25.7 | 349 | 0.601 | 0 | - | - |
| base | 2027.8 | 1280 | 512 | 559 | 125 | 30 | 31.8 | 373 | 0.916 | 0 | - | 0.203/0.203 |
| base | 2028.5 | 1330 | 533 | 595 | 131 | 30 | 37.4 | 397 | 0.895 | 0 | - | 0.159/0.159 |

### Yearly

| year | S (T) | web | lic | use | reph | lic held raw T | lic pending T | usage share | replies T/day | fresh T/day | stream set | stream cap | stream got |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025 | 411 | 107 | 30 | 0 | 274 | 30 | 0 | 0.2 | 0.261 | 0.588 | - | - | - |
| 2026 | 443 | 111 | 30 | 7 | 295 | 30 | 0 | 0.2 | 0.41 | 1.09 | - | - | - |
| 2027 | 522 | 118 | 30 | 25.6 | 348 | 30 | 0 | 0.2 | 0.156 | 1.41 | - | - | - |
| 2028 | 573 | 127 | 30 | 34.4 | 382 | 30 | 0 | 0.2 | 0.318 | 2.17 | 0.19 | 0.194 | 0.19 |
| 2029 | 621 | 136 | 30 | 41.4 | 414 | 30 | 0 | 0.2 | 0.11 | 1.67 | 0.193 | 0.191 | 0.191 |

### Wall dates

- first base with passes > 1: never; > 4: never; capability lost > 0.01 OOM: never (max passes 0.916, worst loss 0 OOM)
- licence purchases: none
- stream share path (year: set/cap/got): 2028: 0.19/0.194/0.19; 2029: 0.193/0.191/0.191

## tl-central

Ended 2028.3, ending: **ousted**; first ASI (milestone 6): not reached; 107.7 s.

Milestone days (raw, day 0 = game start): {"0":457,"1":996}

### Bases

| kind | date | params (B) | tokens (T) | S (T) | web | lic | use | reph | passes | lost (OOM) | lic bought (T, $B) | stream share set/cap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| base | 2025.5 | 351 | 140 | 413 | 107 | 30 | 0.494 | 276 | 0.339 | 0 | - | - |
| base | 2026.3 | 597 | 239 | 467 | 113 | 30 | 12.8 | 311 | 0.512 | 0 | - | - |
| base | 2027 | 636 | 254 | 522 | 119 | 30 | 25.4 | 348 | 0.487 | 0 | - | - |
| base | 2027.8 | 1060 | 422 | 552 | 125 | 30 | 29.3 | 368 | 0.765 | 0 | - | - |

### Yearly

| year | S (T) | web | lic | use | reph | lic held raw T | lic pending T | usage share | replies T/day | fresh T/day | stream set | stream cap | stream got |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025 | 411 | 107 | 30 | 0 | 274 | 30 | 0 | 0.2 | 0.259 | 0.585 | - | - | - |
| 2026 | 445 | 111 | 30 | 7.74 | 297 | 30 | 0 | 0.2 | 0.363 | 0.962 | - | - | - |
| 2027 | 521 | 118 | 30 | 25.2 | 347 | 30 | 0 | 0.2 | 0.0805 | 0.787 | - | - | - |
| 2028 | 562 | 127 | 30 | 30.7 | 375 | 30 | 0 | 0.2 | 0.113 | 1.53 | - | - | - |

### Wall dates

- first base with passes > 1: never; > 4: never; capability lost > 0.01 OOM: never (max passes 0.765, worst loss 0 OOM)
- licence purchases: none
- stream share path (year: set/cap/got): no stream ran at a yearly sample

## tl-slow

Ended 2028.3, ending: **ousted**; first ASI (milestone 6): not reached; 78.3 s.

Milestone days (raw, day 0 = game start): {"0":740}

### Bases

| kind | date | params (B) | tokens (T) | S (T) | web | lic | use | reph | passes | lost (OOM) | lic bought (T, $B) | stream share set/cap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| base | 2025.5 | 351 | 140 | 413 | 107 | 30 | 0.491 | 276 | 0.339 | 0 | - | - |
| base | 2026.3 | 587 | 235 | 474 | 113 | 30 | 15.4 | 316 | 0.495 | 0 | - | - |
| base | 2027 | 615 | 246 | 546 | 119 | 30 | 33.6 | 364 | 0.45 | 0 | - | - |
| base | 2027.8 | 904 | 362 | 624 | 125 | 30 | 53.6 | 416 | 0.579 | 0 | - | - |

### Yearly

| year | S (T) | web | lic | use | reph | lic held raw T | lic pending T | usage share | replies T/day | fresh T/day | stream set | stream cap | stream got |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2025 | 411 | 107 | 30 | 0 | 274 | 30 | 0 | 0.2 | 0.255 | 0.579 | - | - | - |
| 2026 | 448 | 111 | 30 | 8.7 | 299 | 30 | 0 | 0.2 | 0.452 | 1.11 | - | - | - |
| 2027 | 545 | 118 | 30 | 33.2 | 363 | 30 | 0 | 0.2 | 0.521 | 1.77 | - | - | - |
| 2028 | 649 | 127 | 30 | 59.6 | 433 | 30 | 0 | 0.2 | 0.22 | 1.8 | 0.218 | 0.214 | 0.214 |

### Wall dates

- first base with passes > 1: never; > 4: never; capability lost > 0.01 OOM: never (max passes 0.579, worst loss 0 OOM)
- licence purchases: none
- stream share path (year: set/cap/got): 2028: 0.218/0.214/0.214

## Summary

| world | ended | ending | ASI | bases | passes>1 | passes>4 | lost>0.01 | licences |
|---|---|---|---|---|---|---|---|---|
| tl-fast | 2029 | ousted | - | 5 | never | never | never | 0 |
| tl-central | 2028.3 | ousted | - | 4 | never | never | never | 0 |
| tl-slow | 2028.3 | ousted | - | 4 | never | never | never | 0 |

## Milestone dates (decimal year = 2025.5 + day/365.25; index = milestoneDays key, the game's M0.. order)

| world | milestones (index: year) |
|---|---|
| tl-fast | 0: 2025.5, 1: 2026.0, 2: 2026.75, 3: 2028.8 |
| tl-central | 0: 2026.75, 1: 2028.2 |
| tl-slow | 0: 2027.5 |

## Comparison with DATAWALL-BEFORE.md (same seed 2027, alignment medium, RefBot)

| | before (master 366f24b0) | now (dt-probe e803cac6) |
|---|---|---|
| tl-fast | not run | ended 2029.0, ousted; 5 bases; ASI never |
| tl-central | ended 2028.5, ousted; ASI not reached; 5 bases | ended 2028.3, ousted; ASI not reached; 4 bases |
| tl-slow | ended 2028.25, ousted; ASI not reached; 4 bases | ended 2028.3, ousted; ASI not reached; 4 bases |
| wall | never binds (passes 0.06-0.6, fD = 0) | never binds (passes 0.34-0.92, lost = 0) |
| stock | U 311T -> 5,000-5,600T by 2028 (synthetic accrual 2,000-3,000T/yr) | S 411T -> 560-650T by 2028-29 (web x1.07/yr, rephrasings = 2 x real text; no accrual) |
| licences | none | none (RefBot's refBaseData found nothing worth buying: loss is 0 at every base) |
| quality drag | fQ -0.08 to -0.11 OOM from 2026 | not part of this system (only fD remains) |

Findings:
- Both games again end in "ousted" before ASI (the games are the same length as before to within 0.2 y), so nothing is measured past 2029. Milestone dates were not recorded in the before-file; only the endings are comparable, and they are the same.
- The wall is much closer than before (passes 0.9 at the last tl-fast bases against 0.06 before) because S no longer balloons, but the RefBot's bases grew only to 1.3T parameters x 400 tokens/param = 530T, still below S (595T). Passes grow with base size faster than S (bases +1.6x/yr in tl-fast, S +1.1x/yr), so the wall would arrive around the next base after 2029 (tl-fast), had the game continued; this is extrapolation, not measured.
- Continual-learning stream: ran in tl-fast (from 2027.8) and tl-slow (2028), set to its cap (set = cap within 0.005; share 0.16-0.22 of the pool). None in tl-central by its end (no stream at a yearly sample).
- Usage data: 7-60T of users' words in S by 2028 (about 5-9 % of S); policy stays at 0.2.
- Probe caveat: S parts per base are read from the state on the tick the run record first appears (launch day or a day later); `stock` and `passes` come from the base's own frozen draw.
