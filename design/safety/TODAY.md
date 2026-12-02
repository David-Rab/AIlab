Historical: the system before the 2026-12 rework; see [AS-BUILT.md](AS-BUILT.md).

# The safety system today (as built, master 2026-12-01)

A map of what the code does now, for the safety discussion. Diagram sources: [today-diagrams.md](today-diagrams.md)
(render: `node design/render.mjs design/safety/today-diagrams.md SAF`). Red = hidden truth, blue = what the player sees,
green = what the player owns or does.

History: MODEL-V3 §11 set the physics (2026-11); the RD audit's SAFETY-REDESIGN (archive/RD-AUDIT) rebuilt the player
side around a safety case (SR-01…SR-24, mostly built and merged). The redesign was layered on the v2 engine rather than
replacing it, so both vocabularies are still alive.

## 1. The whole loop

![big picture](../diagrams/SAF1.png)

## 2. Where a model's alignment comes from

![trait growth](../diagrams/SAF2.png)

## 3. How the player sees it

![seeing](../diagrams/SAF3.png)

## 4. How misalignment turns into harm (three separate paths)

![harm paths](../diagrams/SAF4.png)

## 5. What the player can do (17 safety actions + run plan)

| Screen | Verbs |
|---|---|
| RESEARCH | staff 18 safety lines; publish policy |
| TRAINING | safety training amount; methods ("use all known methods"); train against an instrument |
| SAFETY › Instruments | validate an instrument on a model; auto-validation policy |
| SAFETY › Safeguards | control protocol (3 settings), human review, restriction, comms lockdown; product guards (monitors, classifiers, KYC) |
| SAFETY › Incidents & cases | open / close a case; cause-aware responses (10 kinds); disclosure policy and per-incident override |
| Framework (SAFETY header) | eval depth, external review, rules, overrides; safeguard packages |
| LAB | safety engineers' needs order; AI safety work package; spot-check share |
| Other | monitorability pledge |

## 6. Hidden per-world dials

6 safety latents · 18 line efficacies · 30 link strengths · 22 unknown-mode odds · difficulty multiplier · loss
tolerance (threshold + noise) · organism realism · hidden method strength per method · rival postures.

## 7. Size

| Part | Lines |
|---|---|
| Trait growth (traits, pressure readouts, unknown modes, latents, safety ideas) | ≈ 2,150 |
| Seeing (detection, instruments, techniques, validation, disagreement, alignment evals, trusted, sight limit) | ≈ 1,560 |
| Harm (incidents, covert acts, act table, footholds, foothold detection, control, loss risk, oversight, danger view) | ≈ 2,750 |
| Stopping and fixing (safeguards, packages, framework, methods, responses, cases) | ≈ 1,800 |
| Safety research (lines, projects, findings, AI work package, agents, spend) | ≈ 1,270 |
| Readouts (view, safety readouts, 4 readout files) | ≈ 1,450 |
| Player actions | ≈ 800 |
| UI (SAFETY screen) | ≈ 2,400 |
| Balance parameter notes | ≈ 2,600 |
| **Total** | **≈ 17,500** |

## 8. First impressions (to discuss, not conclusions)

1. **Three separate paths from misalignment to harm.** Incidents (per site, 8 acts), covert acts (5 acts, internal
   workforce) and the end check (one "misalignment index" × oversight × footholds) each have their own formula. About
   ten different functions compute some version of "was it stopped". The end check, which decides the game, reads
   the misalignment index rather than the act table the player studies.
2. **Two vocabularies at once.** The engine stores v2 objects (agendas, 36 techniques with base strength, half-life,
   Goodhart and coverage, 49 findings, 22 unknown modes, masks, link grades). The redesign's instruments, safeguards and
   methods are views over them, so most rules exist in both an old and a new form.
3. **Six different occasions write beliefs**, each with its own strength rule: suites, external evaluators, weekly
   monitors, the heavy-training audit, research findings and cases.
4. **Many hidden dials the player can never learn** (§6). Most of them only make outcomes noisier without the player
   being able to see or test them.
5. **Safety research is a different machine from capability research**: one works / doesn't draw per project, which
   unlocks techniques in three roles. There is a known bug where programmes stop after one finished project and teams
   sit idle (OPEN.md § Safety).
6. **Dead work.** The SAFETY screen's main readout bundle computes 13 readouts every time it is drawn; the screens read
   4 of them (sight limit, validation, results, framework). Five old v2 readouts (line badges, technique rows, incident
   rows, unknown-mode cards, belief view) feed only the unread fields. (Corrected 2026-12-01: an earlier version of
   this note said seven readouts were unused anywhere.)
7. **The trait graph is the best-grounded part** (sourced links, run quantities as pressures). The complexity sits
   mostly downstream of it, in seeing and in harm.
