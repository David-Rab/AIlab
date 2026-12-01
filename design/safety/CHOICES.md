# Safety rework: every choice on one page (APPROVED by the designer 2026-12-01: all ★)

The four specs ([SPEC-RESEARCH](SPEC-RESEARCH.md), [SPEC-HARM](SPEC-HARM.md), [SPEC-LEVERS](SPEC-LEVERS.md),
[SPEC-DIALS](SPEC-DIALS.md)) each ended with choices. They are grouped here by topic. ★ = recommendation (the spec's
and the lead's agree on every one). Answer with the exceptions only.

## A. Research (SPEC-RESEARCH)

| # | Choice | ★ Recommendation | Other options |
|---|---|---|---|
| A1 | Pace of safety (and unlock) projects | A project's reference time is one clean pass: about 2–2.5× slower than today; staffing and compute set the pace | keep today's pace |
| A2 | Hidden draws | Each project its own "does it work / how well" draw | a shared part per programme (lets you "bet on interpretability") |
| A3 | Sabotage forms | AI engineers can rig tests and AI scientists can propose duds (sandbagging, AI 2027's mechanism) | rigged tests only |
| A4 | "AI share allowed" | One policy for both safety AI jobs | one per job; drop it |
| A5 | Starting tools | Hidden true strength around the published value, learnt by validation | exactly the published value |
| A6 | Programmes you haven't ranked | Get spare teams automatically, by value | only ranked programmes get teams |

## B. Harm and seeing (SPEC-HARM)

| # | Choice | ★ Recommendation | Other options |
|---|---|---|---|
| B1 | How a monitor spots an act | The watcher's capability gap × whether the reasoning is readable (95% vs 60%, Baker 2025), plus a probe route when you own a ported internals instrument | gap only; instruments only |
| B2 | A caught escape | Stopped in the act; an uncaught one stays hidden until its traffic gives it away | today: a noticed escape still gets out |
| B3 | Duplicate internal acts | Fold research sabotage, scheming and collusion rows into the covert acts that carry consequences | keep them as extra incident signals |
| B4 | Repeated readings | One kind of instrument can't make you more certain than its own blind spot allows (fixes over-confident beliefs) | readings keep adding precision |
| B5 | Internals instruments fading with capability | Not added (no source) | add a design-value fade |

## C. Your controls (SPEC-LEVERS): 49 controls → 25

| # | Choice | ★ Recommendation | Other options |
|---|---|---|---|
| C1 | Restraint ladder | Four levels, Light · Standard · Strict · Locked down, for each product and for your AI staff as a whole | three levels; separate ladders |
| C2 | Monitors | The level sets the monitoring budget as a share of the watched work's own compute; a rule picks the watcher that leaves the least believed harm among trusted models | keep a LAB monitor line and "most capable trusted model" |
| C3 | Spot-checks of AI safety work | Part of the AI staff restraint level (Standard 2%, Strict 10%) | a separate setting on LAB |
| C4 | Stop controls | Two: **pause frontier training** (new switch) and **stop using a model** (roll back), under Hold or stop | rollback only; neither |
| C5 | Framework evidence | The misalignment and AI-R&D rules also require a finished deep look before the next step (training waits ~2–5 weeks) | rules ask only levels and evaluations |
| C6 | Safety engineers' needs order | Fixed order; you choose how many engineers, not the order | keep the reorder action |

## D. The hidden world (SPEC-DIALS)

| # | Choice | ★ Recommendation | Other options |
|---|---|---|---|
| D1 | Blind spots kept | Three: tests, internals or reasoning-reading read a model line worse | add "sabotages safety work"; add "watchers cover for it" |
| D2 | How common | Even odds per new base model, fixed | one in four; a hidden per-world draw |
| D3 | Named blind spots in beliefs | Once named, it widens your ranges on lines nobody has checked; a deep look that finds nothing narrows them | only found blind spots count |
| D4 | Show what you learnt about the world | The training plan shows "this world: training generalises ×a–b (from N models)" | keep it implicit |
| D5 | What the alignment level moves | Only how training generalises (not research payoff, not rivals) | also research payoff, as today |

## E. Settled by the lead (conflicts between the specs; no answer needed unless you object)

- **Spot-checks and the watcher pick live in the AI staff restraint level** (C3, C2), not on LAB's job cards as
  SPEC-RESEARCH has them; SPEC-RESEARCH is amended.
- **Blind spots are factors on readings only** (SPEC-DIALS): they add no acts and no sabotage; named ones enter beliefs.
  SPEC-HARM is amended (its edits H-1, H-2).
- **SPEC-HARM's safety inputs gain** the AI staff level's monitoring coverage (two training pressures read it), laws,
  cyber defence, the compute pool, milestone gates and the whistleblower policy; the LAB "monitor budget" input goes (C2).
- **KYC moves to PRODUCTS** (it trades demand for less distillation leak; it stops no harmful act). **Rollback is a
  Hold-or-stop control**, not restraint (it stops using a model everywhere).
- **A product's control protocol costs once** (usage), not twice (today also a capability penalty).
- **The monitorability pledge** stops changing training physics (it is a promise; the training choice is "how the
  model reasons"); it stays a public commitment under Tell the world.
- **Latent reasoning disables reasoning-reading instruments** as a known rule (was a hidden world cliff in 16% of
  worlds).
- Dead `flags.paused` deleted.

## What moves calibration (to re-check with you in session, with the safety stand-in)

Safety research pace (A1), capability milestone timing (19 unlock projects join the lifecycle), internal incident
counts (B3), the rogue ending's frequency (B2), training pauses appearing (C5), player misalignment slightly lower
(about 7 extra failure modes per line removed), so the win bands per alignment level are re-measured.

## Size

52 build tasks across the four specs (R 13, H 15, L 15, DL 9), about 11 on Opus with a named reason, the rest Sonnet;
plus the M12 cleanup and the information design after.
