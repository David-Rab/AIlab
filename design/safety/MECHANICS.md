# Safety mechanics: decisions (approved by the designer 2026-12-01)

Input: [TODAY.md](TODAY.md) (the system as built), the designer's points of 2026-12-01, and the agreed frame: **the player
makes five decisions** (train safely · invest in seeing · restrain · hold or stop · tell the world); **everything else
runs on its own**. Each item below is one decision, with today's state, the options and a recommendation. **All recommendations
approved by the designer 2026-12-01**; build log in [SAFETY-TASKS.md](SAFETY-TASKS.md).

Rules applied: emergent outcomes (no forcing rules), leave code cleaner (one vocabulary, dead code deleted), saves can
break (no migrations), sourced mechanisms only.

![proposed loop](../diagrams/SAFM1.png)

---

## M1. One research machine for safety and unlock projects

**Today.** Capability candidate projects run a lifecycle: ideas arrive as candidates with a hidden effect, the team's
belief about each is noisy (taste lowers the noise and raises idea quality), the best is tested small, then at scale,
then adopted. Unlock projects and all safety projects skip all of it: one test, then a hidden works / doesn't draw. So
**taste does nothing** for them, safety lines carry 18 extra hidden "line efficacy" dials, and a known bug leaves safety
teams idle after a line's first result.

**Options.** (a) Unlock and safety projects both get the candidate lifecycle; (b) safety only; (c) keep the single test
and give taste a separate effect (speed or odds).

**Recommendation: (a).** One machine for all research. A safety candidate's hidden effect is in the unit of what it
produces (M2): reliability for an instrument, strength for a method, stop rate for a safeguard. An unlock candidate is
an *approach*: its hidden effect is whether it works, and taste makes the team's guess about which approach to try
sharper. The 18 line efficacies become the same per-world project draws capability already has. The idle-teams bug goes
with the old line code.

## M2. Research produces the owned things directly (one vocabulary)

**Today.** The engine stores v2 objects (18 agendas, 36 "techniques" with base strength, half-life, Goodhart factor and
coverage, 49 findings of 7 types, link grades); the redesign's *instruments, safeguards, methods* are views over them.
Most rules exist twice.

**Recommendation.** A finished safety result **is** one of: an **instrument** (or a better version), a **method**, a
**safeguard** upgrade, or a **discovery** (a new failure mode becomes nameable). These are the stored objects; techniques
and findings go as storage. A **sabotaged result** stops being a special "FALSE finding" type: when AI staff run the
tests, a saboteur can make a candidate's measured effect read higher than its truth, so a weak instrument gets adopted
and shows up later as low reliability when validated. That is the candidate lifecycle's own noise, biased.

## M3. One way to read a model

**Today.** Six occasions write beliefs, each with its own strength rule: the eval suite, external evaluators, weekly
monitors, the audit hidden inside heavy safety training, research findings, and cases.

**Recommendation.** One reading rule: *instrument × model × depth → a reading with noise*, depth paid in engineer-weeks
and compute. Three automatic occasions:
1. **Release evaluations** (the framework requires them; external evaluators add depth and elicitation).
2. **Live monitors** (continuous readings from deployed and internal use: the real-use logs).
3. **Deep looks** (cases, M4).
The heavy-training audit becomes a deep look the framework can require. Research results no longer read models. A
single rule also makes "tests vs real use" (eval awareness) a direct comparison of occasions 1 and 2.

## M4. Cases run themselves

**Today.** A case is opened by hand: pick a model and trait (or an incident), 5–40 engineers, compute, instruments;
up to 120 days. Automatic opening by the framework was planned and never built. The incident response menu does not
need a case.

**Recommendation.** Cases become the automatic **deep look**: opened by triggers (serious incident, disagreement between
instruments, a suspicious sign of a foothold, a framework requirement before a release), staffed from the safety
engineers' needs list. The player's only control is *how much* goes to seeing (decision 2). One optional "look into this
now" button on an incident or model moves it to the front; no sizing, no instrument picking.

## M5. Incident responses split between automatic fixes and the restrain decision

**Today.** After an incident the player picks from 10 response kinds (patch environment, add method, restrict, add
control, lockdown, rollback, remove foothold, and their undos).

**Recommendation.** Fixes that are not a trade-off run themselves: a broken environment or grader gets fixed, the method
that addresses the trait goes into the next run (method policy), located footholds get removed. What costs speed or
revenue (restrict, control, lockdown, rollback) is the **restrain** decision and lives with the safeguards. Disclosure
stays the **tell** decision (policy, plus a per-incident override). The incident card then only reports and links.

## M6. Restrain = one level per deployment, items underneath

**Today.** Safeguards are separate items per deployment (control protocol with 3 settings, human review, restriction,
comms lockdown, monitors, classifiers, KYC), plus framework packages that add some automatically.

**Recommendation.** The decision is one **restraint level** per deployment (e.g. light · standard · strict · locked
down), each a package of items with its stop rate and slowdown shown before you pick. The framework sets minimum levels.
The items stay as the detail (L2), editable for players who want to, never required.

## M7. One harm machine

**Today.** Three paths turn misalignment into harm, each with its own formula: incidents at sites (8 acts + misuse +
escape), covert acts by the internal AI workforce (5 acts), and the end check (misalignment index × not stopped × 1 +
footholds). About ten functions compute "was it stopped", and the believed and true versions are separate code.

**Recommendation.** Every act (misbehaviour, covert, escape, misuse, the takeover act) uses the same four factors and
**one stop-rate function** (blocked, or caught = watched × flagged × acted on), with one code path for truth and belief
(different inputs, same function). What happens next depends only on the act's kind: caught → an incident; uncaught
misbehaviour → an incident if customers notice, else nothing; uncaught covert act → a foothold; uncaught escape → a
loose copy. The end check stays the takeover row at ASI (or a loose copy at SAR), now built from the shared parts.

## M8. Unknown failure modes (22 today)

**Today.** 22 hidden per-lineage modifiers (U01–U22) with assorted effects: observation biases, instrument penalties,
trait amplifiers, link multipliers, removal limits. Found only by cases. Several duplicate mechanisms that now exist
in their own right (e.g. subliminal transfer is the teacher-trait link; gradient hacking is the removal limit).

**Options.** (a) keep all 22; (b) fold the duplicates into the mechanisms they repeat and keep a small set (≤ 6) of
discoverable **blind spots**, each with one clear effect; (c) remove them.

**Recommendation: (b).** "There are failure modes you have not named yet" is real and worth keeping as a reason why
seeing is never complete, but 22 assorted modifiers is noise the player cannot reason about.

## M9. Hidden world dials: keep only learnable uncertainty

**Today.** 6 safety latents, 18 line efficacies, 30 link strengths, 22 unknown-mode odds, a difficulty multiplier, the
loss tolerance (threshold + noise), organism realism, method strength at scale, plus visible "link grades".

**Recommendation.** Keep the dials that are real open questions the player learns about through play: **link strengths**
(how training generalises; seen through what models turn out like), **research project draws** (as capability, M1),
**method strength at scale**, **real vs planted recall** of instruments, and the **loss tolerance** (the gamble itself,
never learnt). Fold the 6 latents and the difficulty multiplier into the link strengths (they only scale them today);
the line efficacies go with M1; link grades go (dead UI).

## M10. Split the safety AI staff card

**Today.** Capability has two AI staff jobs (research engineers, scientists); safety has one covering both, though the
engine already tracks the two kinds of work separately.

**Recommendation.** Two jobs, **safety engineers** (experiments, validation, deep looks, release evaluations) and
**safety scientists** (ideas), each with its own model and compute, as capability. Spot-checks belong to the engineers'
job, where a saboteur's work is checkable (tests, validations, deep looks).

## M11. Kept as is

The trait graph (17 traits, 30 links, 9 training pressures from run quantities: the best-grounded part), validation of
instruments on planted behaviour, the framework rules and holds, the five foothold kinds (each a distinct consequence),
loss-of-control risk as the headline, rivals' simple reference curve.

## M12. Cleanup (last task of the build)

Delete the old v2 objects and readouts (7 readouts are already unused), the six reading paths, the separate believed /
true stop-rate code, the response menu, the manual case form; update the glossary; one vocabulary everywhere.

---

## M13. Architecture: the rework is safety's architecture stage

**Today** (design/ARCHITECTURE.md, measured on master). Safety is the biggest single source of the code tangle:
- **31 of the ~90 files** in the one big import cycle are safety files;
- **8 of the 55** pairs of folders that import each other involve safety (models, departments, core, actors, compute,
  events, npc, world effects);
- **33 of the 152** over-complex functions are in safety. The five worst are exactly what M1–M5 replace: the case
  verdict (complexity 61, M4), the response menu's preview and apply (57 and 54, M5), research findings (38, M2) and the
  safety research allocation (37, M1);
- the models ↔ safety knot, one of the two real knots in the plan, is almost entirely: models running safety's research
  lines (M1 removes it), models calling safety when a run finishes (trait update), models asking the framework whether a
  release or run is held, and safety writing deployments (shared quantity S3d). Safety's own calls into models are
  mostly the capability scale (level of a model), a shared basic that belongs below both.

**Recommendation.** Do the safety rework **as safety's architecture stages** (S3d + S5 for safety, ahead of the
general order), with the target shape below. Safety becomes one unit that reads only declared inputs once a day and
writes only its own state; other parts read its outputs as state:

![safety as one unit](../diagrams/SAFM2.png)

- **Inputs:** model versions, finished runs and run plans (models); finished safety results (research, M1); deployments
  and their use (products); safety staff, AI staff and compute (people / LAB); weight security (security); the
  capability scale (a shared basic moved below both).
- **Outputs (state others read):** holds on releases and training; restraint per deployment with its slowdown and usage
  cut (M6: safety no longer writes deployments, so S3d is solved); methods for the next run; incidents (public ones
  reach the world); footholds' effects (hidden compute, a loose copy); risk and beliefs for the screen and the ending.
- **Run finished → traits:** the trait update happens in safety's own daily step from the list of finished runs,
  instead of models calling into safety.
- **What it buys:** safety can be **calibrated alone** with a recorded model/run stream as a stand-in (the S5 payoff),
  so the safety rates checks (persistence through training, hacking rates, AF and scheming bands) run in seconds
  against a fixed capability path; and the guard's cycle and complexity numbers drop by about a third.
- Monitors and watchers move from departments into safety's safeguards (M6); AI staff lanes stay in departments
  (M10), and safety reads them as inputs.

---

## Order of building (once decided)

0. Shared basics: move the capability scale below models and safety (pure move, no behaviour change).
1. M1 + M2 (research machine and its outputs): the biggest change; moves every safety timeline; removes models running
   safety research.
2. M7 (one harm machine) and M3 (one reading rule), built inside the unit boundary (M13): declared inputs, outputs as
   state, run-finished handled in safety's step.
3. M4, M5, M6, M10 (automation and the decision levers); S3d solved by M6.
4. M8, M9 (hidden dials), then the stand-in (recorded model/run stream) and calibration in session with the designer.
5. M12 cleanup; ratchet the guard (`npm run metrics -- --write` on improvements only); then the information design
   (overview + five tiles, info-diagrams.md).
