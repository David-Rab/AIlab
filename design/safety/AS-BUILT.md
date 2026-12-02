# The safety system as built (2026-12, after the rework)

For the designer. This replaces the "system today" map ([TODAY.md](TODAY.md), now historical) and the plan
([MECHANICS.md](MECHANICS.md), approved 2026-12-01). Why each choice was made: [CHOICES.md](CHOICES.md) and the four specs
(SPEC-RESEARCH, SPEC-HARM, SPEC-LEVERS, SPEC-DIALS), each with an "As built" note at the top. The build log is
[SAFETY-TASKS.md](SAFETY-TASKS.md); the decisions taken on the way are in [FOR-DESIGNER.md](FOR-DESIGNER.md).
Diagram sources: [as-built-diagrams.md](as-built-diagrams.md) (render: `node design/render.mjs design/safety/as-built-diagrams.md SAFB`).
Colours: red = hidden truth, blue = what you see, green = what you decide, grey = runs by itself.

## 1. The whole thing in one picture

You make **five decisions**. Everything else runs by itself.

![the five decisions and what runs by itself](../diagrams/SAFB1.png)

| Decision | What you control | Where on screen |
|---|---|---|
| 1 Train safely | How much safety a run gets, which safety methods it uses (all you own by default), training against an instrument, how the model reasons (visible or hidden), hardening environments | TRAINING (the run plan) |
| 2 Invest in seeing | Safety people to hire, safety compute, which safety programmes come first, how much safety work AI staff may do and which models do it; the "look into this now" button on an incident, model or suspicion | LAB, RESEARCH; the button on SAFETY |
| 3 Safeguards | One **restraint level** per deployment (each product, and your AI staff as a whole): Light, Standard, Strict, Locked down. Each shows what it stops, its slowdown and its cost before you pick. Single items can be edited underneath | SAFETY > Safeguards ([shot](shots/safeguards.png), [framework minimum](shots/safeguards-framework-minimum.png)) |
| 4 Framework | Your framework: release checks, rules and thresholds, override of a rule for one model; **pause frontier training**; **stop using a model** (roll back) | SAFETY > Framework ([shot](shots/framework.png), [a hold](shots/framework-hold.png)) |
| 5 Disclosure | Disclosure policy, disclose or withhold one incident, publish safety results, public commitments | SAFETY > Disclosure ([shot](shots/disclosure.png)): policy, results and commitments on the right, incidents on the left |

The other SAFETY tabs are read-only pictures: Overview (risk, sight, unstopped harm, the five decisions), Alignment (what the model would try; the run in training) and Instruments (what you can see). Alignment and Instruments link to TRAINING, RESEARCH and LAB, where their controls live. The research rows are on RESEARCH
([shot](shots/research-day900.png), [drawer](shots/research-drawer-safety.png)). A red alert appears only when a
decision is due ([shot](shots/alert-hover.png)). The end screen has a "This world" card ([shot](shots/end-this-world.png)).

## 2. What runs by itself

- **Safety research** (section 3).
- **Readings** of your models: release evaluations, live monitors, deep looks (section 5).
- **Deep looks** (the old "cases"): they open on triggers: a serious or surprising incident, two kinds of instrument
  disagreeing, a suspected foothold, your framework asking for one before a release or after a heavy safety run. They use
  safety engineers in a fixed order and every instrument you own, and end on their own. Nearly every incident counts as
  surprising, so each opens one.
- **Fixes that are not trade-offs:** a gamed grader or environment gets a hardening pass (reward hacking and proxy gaming
  only, at most once per 90 days per environment family); every run uses all the methods you own; a located foothold is
  removed (engineers and a few days of AI staff downtime).
- **Validation** of instruments and methods on each new model.
- **Framework minimums:** when a rule triggers, the deployment's restraint rises to the rule's minimum level and your own
  pick returns when no rule asks. With evaluator "none", a Critical rule still orders independent evaluators.
- **The watcher** for each AI staff job and each product: the trusted model that leaves the least believed harm. It can
  be a copy of the watched model when cheaper watchers are too weak. A pick is an optional edit.
- **Alerts:** a hold, a legal clock, a suspicion found, a loose copy.

Timing: safety is **one system with one daily step**. A hold, a change of restraint level, model or watcher takes
effect **the next day**.

## 3. The one research machine

All safety projects and all capability unlock projects use the same lifecycle (taste matters for both).

![research machine](../diagrams/SAFB2.png)

- A project's reference time is one clean pass, about 2 to 2.5 times slower than the old safety lines. Capability unlocks
  were refitted by ×0.5 so milestones keep their timing.
- Each project has its own hidden draw ("does it work, how well"). The old 18 hidden line efficacies are gone.
- A finished result is one of four owned things: an **instrument** (reliability), a **method** (strength), a **safeguard**
  upgrade (stop rate) or a **discovery** (a failure mode becomes nameable). There is no separate findings catalogue.
- **Two safety AI staff jobs:** safety engineers (experiments, validation, deep looks, release evaluations) and safety
  scientists (ideas). One policy sets how much of the work AI staff may do.
- **Sabotage** is a biased reading, not a special result: AI engineers that sabotage can make a rigged test read about two
  standard errors too high, and AI scientists can propose duds. Spot-checks (part of the AI staff restraint level:
  Standard 2%, Strict 10%) catch some. Validation on planted behaviour later shows a rigged instrument's real strength.
- Programmes you have not ranked still get spare teams, by value.
- Starting tools have a hidden true strength around the published value, learnt by validation.

## 4. The one harm machine and the stop function

![harm machine](../diagrams/SAFB3.png)

Every act (misbehaviour, covert act by the AI workforce, escape, misuse, the takeover act) has the same three factors
(would it try, is it able, how many chances) and passes through **one stop function**: it is either **blocked** or
**caught** (watched, then flagged, then acted on). The same function gives the true outcome and your believed one; only
the inputs differ.

What happens next depends only on the kind of act: caught means an incident; an uncaught misbehaviour is an incident only
if customers notice; an uncaught covert act becomes a foothold; an uncaught escape becomes a loose copy that surfaces only
through its traffic (a caught escape is stopped in the act); the takeover act is the end check at ASI.

How a watcher spots an act: its capability gap, and whether the reasoning is readable (95% against 60%), plus a probe route
when you own a ported internals instrument. The restraint level sets the monitoring budget as a share of the watched
work's own compute.

## 5. Reading rule and belief rule

![reading and belief](../diagrams/SAFB4.png)

One **reading rule**: instrument x model x depth gives a reading with noise. Depth (basic, full, deep) costs engineer-weeks
and compute. Three occasions use it, all automatic: release evaluations (the framework requires them; external evaluators
add depth), live monitors (readings from real use), deep looks. Latent reasoning switches off reasoning-reading
instruments as a known rule. Because tests and real use are two occasions of the same rule, "the model behaves
differently when tested" is a direct comparison.

One **belief rule** turns readings into a best guess and a range. A reading of 0 or 1 counts as "at most" or "at least"
(so near-zero traits are not biased upward). One kind of instrument cannot make you more certain than its own blind spot
allows, and only the 10 most precise readings per kind count. Internals and formal-check instruments carry no blind-spot
floor unless trained against. A found blind spot is applied exactly; a named but unchecked one counts as risk and widens
the range.

## 6. Blind spots and what you learn about the world

![blind spots and the world](../diagrams/SAFB5.png)

**Three blind spots** (down from 22 unknown failure modes; 14 were folded into mechanisms that exist anyway, 3 cut): the
tests, the internals instruments, or the reasoning-reading instruments read a model line worse. Each new base model has
even odds of each, fixed. They change readings only (no extra acts). A deep look can find one; a side find in research can
name one (15% when a live model has it, else 5%).

What the world hides that you can learn about:
- **How strongly training generalises** (one link factor, replacing six latents and a difficulty multiplier): learnt from
  how models turn out and shown on the training plan as "this world: training generalises x a to b, from N models".
- **Planted versus real recall** of your instruments: learnt by validation.
- **Methods at scale:** learnt by use at scale; wide until tried.
- **Loss tolerance** (the gamble itself): never learnt; stays a range.

The alignment level now moves only how training generalises (not research payoff, not rivals). The end screen's
"This world" card shows the truth next to what you believed.

## 7. The safety unit: inputs and outputs

![safety unit](../diagrams/SAFB6.png)

Safety reads only its declared inputs once a day and writes only its own state; other systems read its outputs as state.
This is what lets safety be calibrated alone: [STANDIN.md](STANDIN.md) (a recorded 400-day game that safety replays in
about 8 CPU-seconds, valid for rates at the given inputs, not for how a policy changes the race).

## 8. Defaults worth knowing

- Your AI staff start at **Standard** (5% monitoring budget, 2% spot-checks, no human review); products start Standard.
- Standard on a product costs x0.91 capability (misuse classifiers); Locked down cuts 75% of usage.
- KYC lives on PRODUCTS (it trades demand for less distillation leak). The monitorability pledge is only a public promise.
- Monitor upkeep for engineers: 0.4 team-weeks per week at a 5% budget, scaling with the budget.
- Rivals use a simple reference curve (unchanged). The trait graph (17 traits, 30 links) is unchanged.

## Code map (for whoever builds next)

| Plain term | Where in the code, approximate (`src/engine/v2/safety/` unless noted) |
|---|---|
| The one daily step | `daily.ts`, inputs `inputs.ts` |
| Research machine, results | `lineProjects.ts`, `results.ts`, `items.ts` (instruments, methods), `safeguardItems.ts` |
| Sabotage | `lineProjects.ts` |
| Stop function, acts, outcomes | `stop.ts`, `acts.ts`, `actTable.ts`, `outcomes.ts`, `covert.ts`, `footholds.ts` |
| Watcher | `watchers.ts`, `trusted.ts` |
| Reading and belief rules | `detection.ts` (read), `alignmentEvals.ts`, `beliefs.ts`, `censored.ts` |
| Blind spots, world dials | `blindSpots.ts`, `worldK.ts`, `realism.ts` |
| Deep looks, look now | `deepLooks.ts`, `lookNow.ts` |
| Restraint | `restraint.ts`, `restraintOut.ts`, `restrain.ts`; data `data/v2/restraint.ts`; `core/restraint.ts` |
| Framework and holds | `framework.ts`, `stopModel.ts` |
| Fixes, disclosure, alerts | `fixes.ts`, `tell.ts`, `alerts.ts` |
| End check, loss-of-control risk | `control.ts` (end check), `lossRisk.ts` |
| Screens | `src/ui/v2/panels/Safety*.tsx` |
| Stand-in | `scripts/v2/standin.ts`, `standinLib.ts` |
