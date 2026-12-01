# Calibration measurements on master eb2167fd (2026-12-01)

Dashboard: [diagrams/MV4-cal-eb2167fd.png](diagrams/MV4-cal-eb2167fd.png) (27 panels; scripts in C:/tmp/cal2). 5 RefBot games, 1,500 days, one at a time: tl-central seeds 2027 / 7 / 42, fast,
slow (CPU 138 / 142 / 131 / 143 / 108 s). Previous: C:/tmp/hours-cal (df51168b). Knobs not tested; nothing changed.

| # | Item | Verdict (seed 2027 unless stated) | vs previous | Likely cause | Candidate knobs |
|---|---|---|---|---|---|
| 1 | Business AI spend | start world $4.7B (US $3.1B vs Menlo US $8.4B); mid-26 $19B; end-26 $55B; mid-27 $112B; 2029 $587B; largest lab end-26 $27.5B vs Anthropic $44B annualised | worse (was 26/81/162/751) | stores trail targets by TAU_WORK; seed tail at start | TAU_WORK down; COVER.s / SECTOR_REF.mid |
| 2 | Leading lab vs F7/F11 | 2026 $11.6B (band 36–67), 2027 $20.4B (98–182); start run-rate $12.7B in band | worse | market lag; player share 21–23% → 11–14%; Chat shrinks | TAU_WORK; GOING_MARKUP; CHAT_BETA |
| 3 | Share of US work AI does (mid-26 band 1.7–2.7%) | 1.56% (seeds 7/42 0.24/0.14%, fast 2.67%, slow 0.03%); unemployment flat 4.3% to 2028, 5.2% 2029 | worse (was 2.04%) | lag; layoffs stay inside 1.5%/month attrition | TAU_WORK; ECON.attritionPerMonth |
| 4 | Price per work-hour / per token | $1.46 start → in $3–6 band from ~2026.8; flagship $6.6/M out end-26 vs $40/$20/$10 tiers | same | going rate = markup × rivals' cost | GOING_MARKUP; U_DECODE; BUSINESS_TOKENS |
| 5 | Token growth 2026 (×4.6–20) | ×6.5 (×6.0–8.3; slow ×2.7) | same | follows hours | TAU_WORK |
| 6 | Chat | users 701M → 517M mid-26 (vs ~900M) → 423M; paid share in band; plan pinned $22; at limit 22–43% end-26, 74–95% 2029 (source <5%) | same | ratio choice + 1y stickiness; use grows vs fixed allowance | limits.subShare; CHAT_BETA; wtpMonth |
| 7 | Business shares by market | leader 46–47% API/Ent mid-26 (Menlo 40–55%); moves 15–22 pts/120 d (Ramp +20) | better | ratio choice + TAU_WORK | BUY_BETA |
| 8 | Open-weight hosts | 1–8% end-26 (Menlo 4–11%), 17–56% 2028 | better early, still large late | no capacity limit, lowest price | design: open-host capacity; OPEN_MARKUP; access |
| 9 | Margins | rivals 34–56% (reported 60–85%); player 5% from 2028 (price floor) | same | markup 1.6, high serving cost | U_DECODE; GOING_MARKUP |
| 10 | Bot never opens Vetted | Vetted ~8% of business work; paper: ~$1–4B/yr forgone | same | bot setting | bot productChannels |
| 11 | Turned-away work | 7–12% of business spend at peak (fast 30%); goes 44–90% to open hosts in 2028 | new | open hosts unlimited and cheapest | design decision (OPEN.md) |
| 12 | Start depends on seed | day-0 spend $4.7B / 0.27 / 0.07 / fast 6.15 / slow 0 | same | sector threshold from per-seed gSC draw, steep coverage curve | COVER.s up; SECTOR_REF.mid down / anchor to start |
| 13 | Engineers vs upkeep | upkeep > capacity days 10–240 in seed 2027 only (5.2 vs 4.2); later capacity explodes | new | 4 engineer units, low SWE coverage at start | UPKEEP; startTeams |
