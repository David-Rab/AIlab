# Safety rework: the review page before the master merge (2026-12-02)

Designer (2026-12-01): "keep going, I trust you on the controls and checkpoints. Collect major decisions for the end to
present to me, right before we merge to master (after we ran the tests and everything)."

**What was built** (everything you approved in MECHANICS.md, the four specs and CHOICES.md; plain-words tour with
diagrams: [AS-BUILT.md](AS-BUILT.md)):
- Your safety job is five decisions — train safely · invest in seeing · restrain · hold or stop · tell the world —
  and everything else runs by itself (deep looks, fixes, validation, framework minimums, external evaluations).
- One research machine for capability unlocks and safety (ideas, tests, owned results; taste matters everywhere).
- One harm machine and one stop function; your loss-of-control risk is the same arithmetic on your beliefs.
- One reading rule and one belief rule (no over-confidence, no bias from clamped readings); 3 blind spots; you learn
  the world's difficulty and how well planted tests transfer.
- Safety is one unit with declared inputs and outputs; it can run alone on a recording (STANDIN.md).
- Code: import loop 90 → 75 files, folder pairs 55 → 51, over-complex functions 152 → 108, type escapes 251 → 211.
- Tests: full tier all classified (no game bugs found at any checkpoint); UI test 625/625.

**Screens** (in [shots/](shots/)): Restrain `restrain.png`, `restrain-framework-minimum.png` · Incidents
`incidents.png` · Hold or stop `hold-or-stop.png` · Tell `tell.png` · RESEARCH `research-day900.png`,
`research-drawer-safety.png` · end screen `end-this-world.png` · alert `alert-hover.png`.

## The 20 decisions I took (confirm or reverse; each is a small change)

Most consequential first.

| # | Decision | Why | To reverse |
|---|---|---|---|
| 18 | Your AI staff start at **Standard** (5% monitoring, 2% spot-checks, no human review), not Light + review | the approved spec's default | pick Light in Restrain, or change the start default |
| 19 | The reference bot no longer overrides framework holds by itself (it did 5× in 400 days); the race bot still does | fix the bot: same capability and research speed without it | restore one call in RefBot |
| 17 | A triggered framework rule raises the deployment's level automatically, and your pick returns when no rule asks; with evaluator "none", a Critical rule still orders independent evaluators | approved §3.4; avoids a deadlock | change a rule's minimum, or override |
| 10 | A framework hold takes effect the **next day** (safety is one daily step) | approved single daily step | a tiny "holds" step before training |
| 16 | A change of restraint level, model or watcher reaches AI work and revenue one day later | safety's outputs are state, written once a day | none needed |
| 11 | Monitors cost a share of the watched work's own compute; the watcher is the trusted model leaving the least believed harm (can be a copy of the watched model) | approved C2; the rule is the stop function itself | pin a watcher in Restrain |
| 20 | Monitor upkeep for engineers scales with the monitoring budget (0.4 team-weeks/week at Standard) | a flat line left small labs short of engineers | none |
| 9 | Clamped readings of near-zero traits are treated as "at most 0" (beliefs and the world-difficulty estimate were biased +0.1; the estimate had drifted to 2× the truth) | correctness | none |
| 3 | Sabotage is only rigged test readings and dud ideas; the old "sabotage slows safety lines" rule is gone | would double-count | re-add a labour cut |
| 4 | A rigged reading is lifted by 2 standard errors of the small test, on both tests | the spec's rule did nothing at the frontier test | change one constant |
| 6 | Internals and formal checks get no "blind spot floor" unless trained against; repeated readings keep the most precise ten per kind | consistent with "unnamed blind spots never enter beliefs" | add a floor value |
| 7 | Every safety result is one record; side finds (naming a blind spot 15% / 5%, a know-how spill 10%) are design values | one vocabulary | tune the odds |
| 8 | Two old catalogue-only effects are gone: jailbreak ×3 misuse demand, forensics "benign" weight | only the deleted catalogue set them | re-add as mechanisms |
| 2 | Negative research findings no longer weaken safeguards you own; weak tools read weak in their own tests | one machine | turn them back into events |
| 1 | The gatekeeper's end-check bonus scales with its owned strength (was a bonus read from a hidden value) | no hidden reads | flat bonus |
| 12 | Almost every incident opens a deep look (believed rates are tiny, so all are "surprising") | incidents are rare | raise the threshold |
| 13 | Automatic environment hardening only after reward-hacking or proxy-gaming incidents, ≤ once per 90 days per family | the spec's table | add "notices tests" |
| 14 | Withholding a found blind spot or hidden-goal evidence costs nothing (only incidents have legal clocks and cover-ups) | policy "none: nothing"; a default shouldn't punish everyone | add exposure risk |
| 15 | The monitorability pledge is only a public promise; it no longer slows how fast models learn to hide reasoning | approved §E | none |
| 5 | With no release evaluation required, a new model is released the day after it's made | a model needs its alignment state before anything reads it | none |

Already decided by you during the build: unlock projects' fitted effort ×0.5 (capability milestones keep their
timing); CPU time over budget deferred.

## For our calibration session (after the merge)

The full list is in [OPEN.md § Safety calibration](../OPEN.md). The ones that matter most:
1. **Safety research pace** (your A1: a project's reference time is one clean pass) and the two design values of
   the version law (r = 0.25, first gain 0.15).
2. **Stop rates and coverage**: the old free half-credit for monitors is gone; at Standard the reference bot watches
   ~28% of its AI staff work. Framework triggers now put AI staff at Strict (~7% slower) and **training waits for a
   deep look**, so training pauses will appear.
3. **Win bands per alignment level**: your models lost ~7 extra failure modes rivals never had; the hidden world is
   one difficulty factor (rival misalignment at ASI 0.31 / 0.45 / 0.53 / 0.57 from easy to hard).
4. **Rogue ending frequency**: escapes depend on watchers; a caught escape is stopped.
5. **Restrain costs**: a product at Standard pays ×0.91 capability for misuse classifiers — check against the source.
6. **Engineers**: in the day-400 reference game, engineering upkeep (6.3) now slightly exceeds engineer capacity (6.2),
   so environment suites decay; and the reference game's useful-share readout moved (15% vs 24% on master) since the
   fixtures now play the bot's whole turn — both to look at before judging.
7. **Incidents**: none in the first 400 days at today's settings — the stand-in needs a longer recording to calibrate
   incident rates.
