# SPEC-LEVERS: the five decisions' controls, restraint levels, deep looks that run themselves, incident fixes (D3: M4, M5, M6)

> **As built (2026-12-02), see [AS-BUILT.md](AS-BUILT.md).** Where the build differs from this spec:
> - Monitors cost a share of the watched work's own compute; the watcher rule minimises the believed harm of the day's acts and may pick a copy of the watched model.
> - Nearly every incident counts as surprising and opens a deep look. Automatic hardening triggers on reward hacking and proxy gaming only, once per 90 days per environment family.
> - Withholding a found blind spot or hidden-goal evidence costs nothing. The monitorability pledge is only a public promise.
> - When a framework rule triggers the restraint level is raised to its minimum; with evaluator 'none' a Critical rule still orders independent evaluators. Changes reach AI work and revenue one day later.
> - AI staff default to Standard (spec default; the build first kept Light plus review to keep behaviour identical). Monitor upkeep for engineers scales with the monitor budget (0.4 team-weeks per week at 5%).
> - A newly launched product falls back to a default from its restraint level on its first day.


> **Amended by [CHOICES.md](CHOICES.md) (approved by the designer 2026-12-01): all ★ recommendations chosen; its §E
> (lead's cross-spec resolutions) is binding over this spec where they differ.**

Status: draft for the designer, 2026-12-01. Plan: [MECHANICS.md](MECHANICS.md) (approved). Builds on
[SPEC-HARM.md](SPEC-HARM.md) (D2: the stop rate §2.3, the reading rule §2.8, the unit's outputs §2.11),
[SPEC-RESEARCH.md](SPEC-RESEARCH.md) (D1: owned items, two safety AI staff jobs, sabotage as biased tests) and
[SPEC-DIALS.md](SPEC-DIALS.md) (D4: three blind spots, found by deep looks). D2's choices C1–C5, D1's C1–C6 and D4's
are assumed accepted as recommended. Read-only on code; nothing here is built.

---

## 1. For the designer

**You make five decisions. Everything else runs on its own.** Today the player has about 49 safety controls spread
over six screens (17 safety actions, one of them a menu of 10 responses, plus monitors, watchers, budgets, packages,
pledges and policies elsewhere). After this spec there are 25, each with one home and a before → after preview.

| Decision | Your controls | Where |
|---|---|---|
| **1 Train safely** | safety amount of a run · which safety methods it uses (all you own, by default) · train against an instrument · how the model reasons (visible or hidden) · harden training environments | TRAINING (the run plan; environments) |
| **2 Invest in seeing** | safety people (hire) · safety compute · which safety programmes first · how much safety work AI staff may do · which models do it · **look into this now** (one button on an incident, a model or a suspicion) | LAB, RESEARCH; the button on SAFETY |
| **3 Restrain** | **one restraint level per deployment** (each product, and your AI staff): Light · Standard · Strict · Locked down; each level's stop rates, slowdown and cost shown before you pick. Optional: edit single items underneath | SAFETY › Restrain |
| **4 Hold or stop** | your framework's release checks (how deep, who evaluates) · its rules (thresholds, within limits) · override a rule for one model · **pause frontier training** · **stop using a model** (roll back to its checkpoint) | SAFETY › Hold or stop |
| **5 Tell the world** | disclosure policy · disclose or withhold one incident · publish safety results (policy, and per result) · public commitments (publish your framework, monitorability pledge, whistleblower channel) | SAFETY › Tell; results on RESEARCH |

**What now runs by itself.**
- **Deep looks** (today's cases): they start when something deserves a closer look (a serious or surprising incident,
  two kinds of instrument disagreeing, a suspected foothold, your framework asking for one before a release, a heavy
  safety training run), take safety engineers in a fixed order, use every instrument you own, and end on their own.
  You see "2 deep looks running" and their results in your beliefs. Your only control is the button that moves one to
  the front.
- **Fixes that are not trade-offs**: a gamed grader or environment gets a hardening pass; every run uses every safety
  method you own unless you untick it in the plan; a located foothold is removed (engineers and a few days of AI
  staff downtime, stated in the log).
- **Validation** of your instruments and methods on each new model.
- **Your framework's minimums**: when a rule triggers, the deployment's restraint rises to the level the rule asks; going
  below it is an override, with its cost stated.
- **External evaluations** your framework asks for are ordered when the model is ready.
- **Which model watches which**: the one that catches most for the level's monitoring budget, among models you trust.

**The alert channel speaks only when a decision is due**: frontier training or a live product is held, a
must-report incident will go unreported, a deep look finds evidence of hidden goals in a model you run, a copy is
loose. Everything else is a log line.

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  D1[1 TRAIN SAFELY<br/>run plan: safety amount,<br/>methods, harden environments]:::you --> TR[Hidden traits]:::hid
  D2[2 INVEST IN SEEING<br/>people, compute, programmes,<br/>AI share; look into this now]:::you --> LOOK
  TR --> ACT[Acts at each deployment]:::hid
  D3[3 RESTRAIN<br/>one level per deployment:<br/>Light, Standard, Strict, Locked down]:::you --> ACT
  ACT -- caught or reported --> INC[Incident card<br/>reports and links]:::see
  INC --> FIX[Fixes run themselves<br/>hardening pass, methods in<br/>next run, foothold removal]:::auto
  INC --> LOOK[Deep looks run themselves<br/>triggers, fixed order, all instruments]:::auto
  LOOK --> BEL[Beliefs and risk]:::see
  BEL --> FW[Framework minimums<br/>raise levels, order evaluations,<br/>hold what lacks evidence]:::auto
  FW --> D3
  FW --> D4[4 HOLD OR STOP<br/>rules, overrides, pause training,<br/>stop using a model]:::you
  INC --> D5[5 TELL THE WORLD<br/>disclosure, publishing,<br/>commitments]:::you
  FW -. decision due .-> AL[Alert]:::see
  INC -. legal clock .-> AL
```

Choices I need from you (§7): the restraint ladder (C1), how monitors are paid and picked (C2), where spot-checks live
(C3), the two stop controls (C4), deep looks as framework evidence (C5), and a fixed order for the safety engineers'
needs (C6).

---

## 2. The control inventory (every player-facing safety control today)

Verdicts: **KEEP** (one of the five decisions' controls), **AUTO** (a rule runs it), **CUT** (why), **MOVE** (not a
safety control; leaves the safety frame). "Respond" counts as its 10 kinds.

| # | Control today | Where today | Verdict | New home / rule |
|---|---|---|---|---|
| 1 | Open case (`safety.investigate`: model, trait, 5–40 engineers, compute share, instruments) | SAFETY › Cases, Control | **AUTO** + one button | deep looks (§4); "look into this now" (KEEP, decision 2) on the incident card, model drill-down, foothold row |
| 2 | Close case (`safety.closeCase`) | SAFETY › Cases | **CUT** | looks end themselves (work done or 120 d) |
| 3 | Respond: harden environments (`patchSignal`) | Incidents | **AUTO** | §5.1 env fix; the verb itself stays in TRAINING (#36) |
| 4 | Respond: add method to later runs (`addMethod`) | Incidents | **CUT** | moot: every plan lists every owned method (#33) |
| 5–6 | Respond: restrict / lift restriction | Safeguards, Incidents | **CUT** | an item of the restraint level (§3) |
| 7–8 | Respond: add / remove control protocol | Safeguards, Incidents | **CUT** | an item of the restraint level |
| 9–10 | Respond: add / remove comms lockdown | Safeguards, Incidents | **CUT** | an item of the restraint level |
| 11 | Respond: roll back | Incidents | **KEEP** (C4) | decision 4: "stop using this model" |
| 12 | Respond: remove foothold | SAFETY › Control | **AUTO** | §5.1 removal |
| 13 | Disclose / withhold an incident (`safety.disclose`) | Incident card | **KEEP** | decision 5, on the incident card |
| 14 | Disclosure policy (`safety.disclosurePolicy`) | Cases | **KEEP** | decision 5, SAFETY › Tell |
| 15 | Publish a result (`safety.publish`) | Instruments | **KEEP** | decision 5, on the result's row (RESEARCH, D1 §2.14); shown only under "selective" |
| 16 | Publish policy (`safety.publishPolicy`) | Instruments | **KEEP** | decision 5, SAFETY › Tell |
| 17 | Monitorability pledge (`safety.pledge`) | Other | **KEEP** (commitment) | decision 5; its training effect (obfuscation push ×0.5) is **cut**: a promise does not change training; the runs it forbids already carry their own pressure |
| 18–19 | Framework: release eval depth; external review (`safety.frameworkEvals`) | SAFETY header | **KEEP** (one control) | decision 4; external evaluator becomes none · independent · US government (folds #29) |
| 20 | Framework: edit rule (`safety.frameworkRule`) | SAFETY header | **KEEP** | decision 4, L2 |
| 21 | Framework: override (`safety.frameworkOverride`) | SAFETY header, holds | **KEEP** | decision 4; also reached by picking a level below a minimum (§3.4) |
| 22 | Framework safeguards package (`safety.package`) | Safeguards, Control | **CUT** | the framework raises the level itself (§6) |
| 23 | Control setting (`safety.controlSetting`: defer 10% / 20% / resample) | Safeguards | **CUT** | an item of the level; L2 edit |
| 24 | Validate an instrument or method, human-run option (`safety.validate`) | Instruments | **AUTO** | every new model, in the needs list; human-run follows the AI share allowed (D1) |
| 25–26 | Validate each new model: instruments; methods (`safety.validationPolicy`) | Instruments | **AUTO** (cut both toggles) | always on |
| 27 | Use all known methods (`safety.methodPolicy`) | Training | **CUT** | the run plan lists every owned method by default (#33) |
| 28 | Spot-check share (`safety.spotCheck`) | LAB › AI staff | **KEEP as an item** (C3) | AI staff restraint level; LAB shows it as a readout |
| 29 | Pre-deploy testing (`A1`) | Relations | **CUT as a separate verb** | the framework's external evaluator "US government" signs the testing agreement (#18) |
| 30 | Publish framework (`A3`) | Relations | **KEEP** (commitment) | decision 5 |
| 31 | Whistleblower channel (`A6`) | Relations | **KEEP** (commitment) | decision 5 |
| 32 | Safety amount of a run (minimal / standard / heavy) | TRAINING plan | **KEEP** | decision 1; heavy now also queues a deep look (§4) |
| 33 | Methods in a run plan (per plan ticks) | TRAINING plan | **KEEP** | decision 1, L2 of the plan; default = all owned, each shows its cost (anti-scheming: eval awareness ×2) |
| 34 | Train against an instrument | TRAINING plan | **KEEP** | decision 1 |
| 35 | Reasoning choice (visible / latent / CoT pressure) | TRAINING plan | **KEEP** | decision 1 |
| 36 | Harden environments (`suite.harden`) | TRAINING › Environments | **KEEP** + auto trigger | decision 1; incidents queue it too (§5.1) |
| 37 | Trusted to AI: AI share of safety work (`agents.trusted`) | LAB › AI staff | **KEEP** | decision 2 (D1 C4: one policy for both jobs) |
| 38 | Monitoring budget (`agents.monitorBudget`, the "Safeguards" line of the allocation) | LAB, SAFETY | **CUT** | the level's monitor budget, billed to the deployment it watches (C2) |
| 39 | Watcher per AI staff use (`agents.set` monitorId: auto / none / copy / a model) | LAB › AI staff | **AUTO** | watcher rule (§3.3); a pick is an L2 item edit |
| 40 | Control layer per AI staff use (`agents.set` control) | LAB › AI staff | **CUT** | an item of the AI staff level |
| 41 | Safety engineers' needs order (`research.safReAlloc`) | LAB | **CUT** (C6) | fixed order (§4.3); the list stays a readout |
| 42 | Product misuse safeguards level (`product.update` safeguards) | SAFETY › product guards | **CUT** | an item of the product's level |
| 43 | Product monitor (`product.update` monitorId) | SAFETY › product guards | **AUTO** | watcher rule; L2 edit |
| 44 | Product KYC (`product.update` kyc) | SAFETY › product guards | **MOVE** | PRODUCTS: KYC stops no harmful act; it trades demand for less distillation leak (a business and security choice) |
| 45 | Safety staff hiring | LAB | **KEEP** | decision 2 |
| 46 | Safety compute (allocation lines: research, AI staff jobs) | LAB | **KEEP** | decision 2 |
| 47 | Safety programme order | RESEARCH | **KEEP** | decision 2 (D1 §2.4) |
| 48 | Safety AI staff models (`agents.set` for the two jobs) | LAB | **KEEP** | decision 2 (D1 §2.8) |
| 49 | Events: E01 "First finding" (disclose / keep quiet) | event | **CUT** | duplicates the tell decision: confirmed flaws and found blind spots are disclosable items under the policy (§5.3) |
| — | Events: E19 leak, E25 copy loose | event | **KEEP** | real decisions no mechanism models (E25 is the loose-copy alert) |
| — | Weight security | LAB / security | not a safety control | the stop rate reads it (D2); shown in Restrain as a link |
| — | Run evals (`runEvals`) | MODELS | not a safety control | stays a MODELS measuring verb; framework-required evaluations are ordered automatically |

**Count:** 49 → 25 (train safely 5, invest in seeing 6, restrain 2, hold or stop 5, tell 7). Cut 16, automated 8
(cases keep one button), moved 1 (KYC), folded 3 (spot-checks into the level, A1 into the evaluator choice, the two
framework eval settings into one control); new 3 (the level, its item edits, the training pause).

### 2.1 End state: controls per decision, home, preview

| Decision | Control | Home (one) | Preview before commit (before → after) |
|---|---|---|---|
| Train safely | Safety amount | TRAINING run plan | predicted traits of the result (family bars), capability cost, run days (today's run preview) |
| | Methods (ticks; all owned by default) | TRAINING run plan, L2 | each method's predicted trait change and its side cost |
| | Train against an instrument | TRAINING run plan | visible trait −70–90%, true −20–40%, the instrument's reliability on the new model (today's) |
| | Reasoning choice | TRAINING run plan | monitorability and the reasoning-reading penalty of the result |
| | Harden environments | TRAINING › Environments | exploitable share before → after, cash, engineer team-weeks (today's `suite.harden`) |
| Invest in seeing | Hire safety staff | LAB › People | needs served, results / year, idle |
| | Safety compute lines | LAB › Compute | per job: work done ×, programme ETAs |
| | Programme order | RESEARCH | ETAs and expected effects (D1) |
| | AI share allowed | LAB › AI staff | work done × and believed sabotage odds (D1) |
| | Safety AI staff models | LAB › AI staff | labour, taste, cost (D1) |
| | Look into this now | SAFETY (incident card, model drill-down, foothold row) | engineers and days, looks it delays (+N d), expected range after (§4.6) |
| Restrain | Level per deployment | SAFETY › Restrain | per level: believed stop rate per act group, slowdown, usage kept, compute, people, capability cost; AI staff: loss-of-control risk before → after (§3.5) |
| | Item edits | SAFETY › Restrain, L2 | the same lines for the edited items |
| Hold or stop | Release checks (depth, evaluator) | SAFETY › Hold or stop | days each release waits, evaluator cost, commitment signed (testing agreement) |
| | Rule edit | SAFETY › Hold or stop, L2 | holds in force today before → after; levels raised |
| | Override | the hold row (and the level picker) | morale −5, one red flag; holds released |
| | Pause frontier training | SAFETY › Hold or stop | frontier runs' ETA shift per week, compute freed and where it goes |
| | Stop using a model | SAFETY › Hold or stop (linked from incident card and model) | level lost, deployments and AI staff moved, revenue change, believed traits of the checkpoint |
| Tell | Disclosure policy | SAFETY › Tell | per must-report incident: fine or none; per disclosed incident: approval; legal clocks |
| | Disclose / withhold one item | incident card (and the finding's row) | as the policy line, for this item |
| | Publish policy | SAFETY › Tell | results a year, what rivals learn, credibility (D1 §2.6) |
| | Publish a result | the result row (RESEARCH) | the same, one result |
| | Publish framework · monitorability pledge · whistleblower channel | SAFETY › Tell | what binds, what breaking it costs (commitments' existing previews) |

---

## 3. Restraint levels (M6)

### 3.1 One ladder, four levels, contents per kind

One restraint level per **deployment**: each product, and **your AI staff** as one deployment (every AI staff job:
capability research, engineering, safety engineers and scientists). Open weights carry no restraint (only the
hazard filter in training). The four names are shared; what each holds differs by kind because the acts differ
(products: misbehaviour and misuse; AI staff: misbehaviour, covert acts, escape).

**AI staff**

| Item | Light | **Standard** (default) | Strict | Locked down | Source |
|---|---|---|---|---|---|
| Monitor budget (share of the watched job's compute) | 1% | 5% | 10% | 20% | 1%: AI 2027 fn 51's example; 5%: AI 2027 compute forecast ("10x lower cost … roughly half of all tokens", ÷ 20) [S]; 10%: every action watched by a 1/10-cost watcher (Greenblatt et al. 2023 trusted monitoring watches all) [S shape]; 20% [D] |
| Control protocol | off | off | defer 10% to trusted; resample once owned | defer 20%; resample once owned | Greenblatt et al. 2023 table: 62% → 83% at 93% useful, → 92% at 83%; Ctrl-Z (Bhatt et al. 2025) 58% → 7% attack success at 95% useful [S] (today's `CONTROL_SETTINGS`) |
| Containment (owned containment safeguard, D1 R5c) | — | — | with the control protocol | with the control protocol | as today (its strength from research) |
| Human review of the work humans still do | off | off | on | on | staff `REVIEW_STAFF` 2.5 engineers per 10% human share [D] |
| Spot-checks of AI safety work (C3) | none | 2% | 10% | 10% | Greenblatt et al. 2023 2% human audit budget [S]; 10% [D, today's top step] |
| Comms lockdown | off | off | off | on, once owned | collusion ×0.5 [proxy: Greenblatt Table 6, SR-24b]; slowdown 3% [D] |

Resample dominates both deferral settings once owned (a lower miss multiplier, 0.12 against 0.45 / 0.21, at less
slowdown, 5% against 7% / 17%), so the level takes it as soon as the lab owns it. "Strongest owned" is a rule, not a
choice.

**Products**

| Item | Light | **Standard** (default; today's start products) | Strict | Locked down | Source |
|---|---|---|---|---|---|
| Misuse filter | usage policy (blocks 30%) | classifiers (60%, × the owned classifier's strength) | hardened (85%) | hardened | today's table [D]; capability cost 0 / −0.04 / −0.17 OOM (`SAFEGUARD_DG`) [D] |
| Monitor budget (share of serving) | 0 | 0 | 10% | 20% | as AI staff |
| Control protocol | off | off | off | strongest owned | as AI staff |
| Restriction (scoped context, no tools) | off | off | off | on: usage ×0.3 | [D, today's `RESTRICT`] |

Today's "minimal" misuse setting goes: it costs the same as the usage policy and stops less (dominated).

### 3.2 Stop rates and costs come from the one stop function

The level is a value of D2's `restraint` argument. For each deployment and level, the preview calls
`stop(act, site, model, restraint, belief view)` on every act row of the site and the act table's believed rates
(D2 §2.3, §2.6). Illustration (AI staff, watcher 1 OOM below the watched model, legible reasoning, no collusion, no
human share; catch at that gap = 62%, Engels et al. 2025 / Greenblatt 2023 [S]):

| | Light | Standard | Strict | Locked down |
|---|---|---|---|---|
| Watched share (1/10-cost watcher) | 10% | 50% | 100% | 100% |
| Caught (monitor × control) | 6% | 31% | 83% | 92% (defer 20%) · 95% (resample) |
| Slowdown of AI staff work | 0 | 0 | up to 7% | up to 17% + 3% · 5% + 3% |
| Compute (of the job's own) | 1% + 0 | 5% | 10% + 1% control | 20% + 2% · 0.5% control |
| People | 0 | spot-checks at 2% | review + spot-checks 10% | same |

Costs are the engine's own charges, not new numbers: control slowdown `controlTerms` (gap-scaled), control compute
deferred share × 0.1, lockdown 3%, review staff, spot-check staff (`spotCheckFte`), misuse filter capability cost,
restriction usage ×0.3.

**One cost per item.** Today a product's control protocol costs twice: a capability penalty (`CONTROL_LAYER_DG`,
−0.083 OOM) and a usage cut (`productUsageMult` × usefulness). Keep only the usefulness loss (sourced); drop the
capability penalty.

### 3.3 Monitors: who pays, who watches (replaces the monitor budget line and the "trusted" watcher picker)

- **Paid by the watched deployment.** Monitor compute = the level's budget × the watched job's compute (AI staff) or ×
  the product's serving need (products). It comes out of that job's own compute (its work falls by that share,
  through workfit) or adds to the product's serving need. The LAB allocation loses its "Safeguards" line
  (`split.monitors`); LAB shows "of which safeguards" per job as a readout. (SAFETY-REDESIGN §5: "billed to the
  deployment it protects".)
- **Watched share** = min(1, budget ÷ the watcher's cost ratio) (AI 2027 fn 51, unchanged).
- **Watcher rule** (per job and per product, daily): among live models the lab **trusts** (the trust rule kept: top
  of each red-flag trait's 90% range at or below the framework's misalignment line, or measured below the
  scheming-capable level), including the watched model itself when trusted, pick the one that **minimises the
  believed unstopped harm** at the site at the level's budget (belief-view `stop` over the site's act rows; ties to
  the cheaper). A bigger watcher catches more per action but watches fewer actions for the same budget; the rule weighs
  both through the one stop function. If no model is trusted, the monitor item reads "no model you trust to watch"
  (the level's stop rates show it); the player may pick any model as an L2 edit.
- Gone: `MONITOR_AUTO` / `MONITOR_SAME` / `monitorId` on AI staff packages and products, `autoWatcher`,
  `monitorBudget`, `MONITOR_STD_POOL_SHARE`, `agents.monitorBudget`, RefBot's monitor picker.

### 3.4 Framework minimums and custom edits

- **Minimum.** A framework rule names a minimum level per kind (§6.1). While a rule is triggered for a model a
  deployment runs, the deployment's level is raised to the minimum on the day (log line with its cost: "Your framework
  raised Chat to Strict: hardened filter, monitor 10%; capability −0.17 OOM, serving +3%"). It is lowered back to the
  player's chosen level when no rule asks any more.
- **Choosing below a minimum** is an override of the rule(s) asking it, for that model: the level picker shows those
  levels with "below your framework: override (safety morale −5, one red flag)" and applies the override in the same
  act. No separate "removed part, rule holds" state.
- **Item edits (L2).** Each item has its ordered settings (monitor budget 0 → 20%, control off → defer 10% → defer 20% →
  resample, review off/on, spot-checks none/2%/10%, lockdown off/on, misuse filter, restriction off/on, watcher auto or a
  named model). Stored as edits on top of the level: `Restraint = { level, edits: Partial<Items> }`.
  The deployment shows the **highest level whose every item it meets**, marked "edited". Raising an item is free;
  lowering one below the minimum level's value is the override above. Edits are never required: a player who never
  opens L2 plays the whole game with the four levels.
- Unlocks: "resample" needs the owned resampling safeguard, lockdown the owned lockdown (D1 §2.11); before that the
  levels use their fallback (defer 20%; lockdown item absent) and say so.

### 3.5 What the restrain screen shows (L1 tile → L2)

L1 tile "Would it be stopped?": per deployment its level, the believed stop rate on its worst act and the slowdown.
L2: the act table of the deployment (D2's rows) with the four levels as columns (stop per act group, slowdown, usage
kept, compute, people, capability cost) and, for AI staff, loss-of-control risk at each level (the takeover row's stop
on the belief view, D2 §2.6). Pick = one click. Items under a disclosure. Weight security shown as a link.

---

## 4. Deep looks run themselves (M4)

### 4.1 Triggers (published as state by safety's daily step, sub-step 7 of D2 §2.12)

| Trigger | Fires when | Model and traits | Depth d |
|---|---|---|---|
| Framework evidence | a triggered rule asks a deep look of a version (§6.1) before release or to keep training | that version; the rule's red-flag traits | 1; 2 for Critical rules |
| Suspected foothold | a foothold becomes suspected (D2 §2.12 step 6) | the newest live model of its lineage; the kind's act traits (backdoor, hidden compute: SCHEME, POWER; steered successor: SUCC; corrupted tool: SAND, SCHEME) | 2 |
| Serious incident | severity ≥ 3, or any caught covert or escape act | the incident's model; the act's would-try traits (D2 §2.1) | 1 |
| Surprising incident (D4 L-1) | an incident whose act the belief view expected less than 0.5 times a year at that site | as above | 1 |
| Disagreement (D4 H-4) | two independent instrument kinds disagree on a trait of a live model (the existing chip rule); fires once per new disagreement record | that model, that trait | 1 |
| Heavy safety training | a run with heavy safety finishes (replaces the hidden audit, D2 §2.8) | the result; red-flag traits | 1 |
| Look into this now | the player's button | the item's model and traits | as its trigger, else 1 |

- **Merge.** A trigger on a model with an open look adds its traits to that look and raises its depth to the larger.
- **No loops.** A disagreement fires once per record (D4 H-4); a look's own readings never re-trigger it. An incident
  always counts (each is new evidence) but merges into an open look.
- Depth d = engineer-days done ÷ 30 (`CASE_WORK`, proxy: Taylor et al. 2025 blue-team budget ≈ 240 person-hours;
  D2 §2.8). Framework depth "deep" = 2 [D].

### 4.2 Running a look

- Work = 30 · d engineer-days. Each look asks 15 safety engineers [D: today's default case] and 5% of the safety
  research line's compute [D: today's default], served in the needs order; engineer-days a day = served engineers × the
  safety engineers' AI labour multiplier × compute served (`caseDailyWork`, kept). A look ends when its work is done or
  at 120 days (`INV_MAX_DAYS`) with d = work done ÷ 30.
- **Instruments:** every owned instrument that reads one of its traits (D1 owned items), all kinds. No picking.
- **Sabotage:** the look's AI-done share is a SAFSAB item act (D2 §2.1, watched by spot-checks). A tampered look's
  readings on the saboteur's traits are biased down by β = 2 standard errors (D1 §2.7's β) and it locates nothing; a
  caught attempt is an incident.

### 4.3 Order in the safety engineers' needs (C6: fixed)

1 human review (restraint) · 2 spot-checks (restraint) · 3 release evaluations · 4 deep looks that a hold waits on ·
5 foothold removals · 6 other deep looks · 7 validations · 8 research tests (D1).
Among deep looks (4 and 6): a "look into this now" first, then suspected foothold, serious and surprising incidents
(highest severity first), disagreement, heavy training; oldest first within a class. Reason: what blocks a release or
training, and what may be an active foothold, first; research gets what is left (D1 spreads the rest over projects).

### 4.4 Outcomes

- **Readings:** one evidence item per owned instrument kind × trait at depth d through D2's `read` (§2.8); beliefs
  are recomputed (D2 §2.9). No separate verdict draw: today's weighted confirmed / benign / inconclusive / false
  alarm draw from the truth goes (M3: one reading rule).
- **Footholds:** each foothold of the model's lineage is located / suspected with today's `caseOdds`, clarity = the
  look's combined reliability × done share (D2 §2.8).
- **Blind spots (D4 §2.2):** found with p = min(0.9, 0.5 · c · n · t); "checked, not found" updates q.
- **The result line** says only what changed: "Deep look on V5 (serious incident) ended: scheming 4–30% → 6–15%;
  1 backdoor located; checked for 'acts differently when tested': not found." Labels from the belief change: raised,
  lowered, narrowed, nothing new.
- **Hidden-goal evidence:** if after a look the bottom of a red-flag trait's 90% range is above the misalignment line on
  a model that runs as AI staff or in a product, that is an alert (§5.4). This replaces E01 as the story beat.

### 4.5 What the player sees

- SAFETY › Invest in seeing, L2: "Deep looks: 2 running, 1 waiting · next result in about 12 d"; rows: model, why
  (trigger in words), progress, engineers, ETA. No other controls.
- Results reach the player through beliefs (trait bars, risk) and the log. Alerts only per §5.4.

### 4.6 "Look into this now" (the one button)

On an incident card, a model's trait row, a foothold row. Moves (or opens) the look to the front of the deep looks.
Preview: "15 safety engineers for about 18 d; delays 2 other looks by about 10 d; scheming in V5: 4–30% → about 6–15%
if your instruments are as reliable as believed; can locate footholds of this lineage" (D2's expected narrowing at
depth d, believed reliability). Disabled with the reason when no owned instrument reads the traits.

---

## 5. Incidents (M5)

### 5.1 Automatic fixes

| Fix | Trigger | What happens | Cost (shown in the log and on the incident card) |
|---|---|---|---|
| **Environment / grader fix** | an incident of act RH (games tests and graders) or PROXY (optimises the wrong target), caught or reported | a hardening pass (`suite.harden`) on the RL family with the highest exploitable share among the families the model's post-training used | its own: cash and capability engineer team-weeks (models/suites.ts); skipped at the family's floor, if a pass is queued, or if one finished in the last 90 days [D] |
| **Method into the next run** | any incident on a trait an owned method addresses | nothing to do: every new plan lists every owned method; the card says "the next run plan uses persona vectors" or "no owned method addresses this; programme X would" (link) | the method's own side cost, in the plan |
| **Foothold removal** | a foothold becomes located | queued as the "removals" need; starts when its engineers are served (no refusal) | today's table [D]: backdoor 10 engineers × 30 d, AI staff off 7 d; hidden compute 5 × 14 d, off 3 d; steered successor 10 × 30 d, −0.024 OOM on the next post-run; corrupted tool 5 × 14 d, the item's estimate reset to its measured value (D1) |
| Loose copy | — | not removable by the lab: E25 (hunt) is the decision | — |

### 5.2 What stays a decision after an incident

- **Restrain**: the incident card links to the deployment's level, with the level preview on the card's link.
- **Stop using this model** (decision 4, C4): moves every deployment and AI staff job on the model to its checkpoint
  and shelves it (today's rollback).
- **Tell**: the policy decides; the per-incident override (disclose now / withhold) on the card.
- **Look into this now** (decision 2).

### 5.3 Tell the world: policy, override, legal clocks

- Policy: **legal minimum** (default) · **full** · **none**. Disclosable items: incidents, found blind spots (D4 L-2),
  hidden-goal evidence (§4.4; replaces E01). Legal: incidents that must be reported. Full: every external incident,
  internal ones of severity ≥ 3, found blind spots and hidden-goal evidence. None: nothing.
- **Legal clock** (new): a must-report incident (reporting law in force, not internal, severity ≥ 3) has a report
  deadline: 72 h under RAISE, 15 days under SB 53 (the shortest in force) [S: statutes]. Under legal and full it is
  reported on day 0 (as today). Under none, or after "withhold", it becomes a cover-up only at the deadline (today: on
  the day), so the player has the window to change course.
- Public timers for customer incidents (outsiders find it), leaks, approval effects: unchanged.

### 5.4 The alert channel (L0): an alert only when a decision is due

| Alert | Decision due | Ends |
|---|---|---|
| Frontier training held (framework or your pause has no alert: you chose it) | override, wait for the evidence, or change restraint | hold released |
| A live product held | override or wait | released |
| Must-report incident will go unreported (policy none or withheld), N days left | disclose or accept the cover-up | reported or deadline passed |
| Hidden-goal evidence on a model you run (§4.4) | restrain, stop using it, pause training, or carry on | the player opens it, or the evidence is cleared |
| A copy is loose | E25 (hunt) | the event |

One alert per (kind, model or item) until it ends. Not alerts (log only): incidents themselves, deep looks starting
or ending, located footholds (removal is automatic), automatic fixes, levels raised by the framework, a launch refused
by a hold (the launch preview already says why), holds waiting only on release evaluations already running.

### 5.5 The incident card (reports and links only)

What happened (act in player words, deployment, severity, internal / customer / public), who caught it (the watcher)
or that customers did, the believed cause (the act's traits), the automatic responses with their state ("hardening
pass queued: coding environments 34% → 26% exploitable, $12M, done ≈ day 410"; "deep look running, ETA 14 d";
"backdoor removal: AI staff off 7 d from day 402"), disclosure status and legal clock. Links: the deployment's
restraint, the model's beliefs, "look into this now", stop using this model, disclose / withhold. No response menu.

---

## 6. Hold or stop (the framework as decision 4)

### 6.1 What stays, what changes

Kept: the six sourced rules (OAI-PF2, ANT-RSP, GDM-FSF: bio / cyber High and Critical, AI R&D Critical, misalignment
signs gated on the scheming-capable level), their triggers on measured levels and beliefs, the edit limits (±2 levels,
±20 points; requirements only added), per-rule-per-version override (safety morale −5, one red flag), the base rule
(release evaluation depth none / basic / full / deep; external evaluation), holds read beliefs only.

| Rule | Today asks | Now asks (minimum level; evidence) |
|---|---|---|
| Biological / Cyber: High | classifiers; suite | products ≥ Standard; release evaluation |
| Biological / Cyber: Critical | hardened; suite, external | products ≥ Strict; release evaluation, external evaluation |
| AI R&D: Critical | control + review on internal work; suite, external | AI staff ≥ Strict; release evaluation, external evaluation, deep look (C5) |
| Misalignment signs | control on internal work | AI staff ≥ Strict; deep look (C5) |

- **Automatic:** levels raised to minimums (§3.4); release evaluations (as today); **external evaluations ordered** when
  a version that a rule or the base rule asks it of becomes ready (today the player had to order them, a chore), by
  the evaluator the player picked; deep looks the rules ask for (§4.1); holds refreshed daily; frontier runs paused and
  resumed with training holds.
- **Holds** remain only for **missing evidence** (an evaluation or a deep look not yet done) and for the player's
  pause. A level below a minimum cannot exist without an override, so the "safeguards missing" holds and the package
  go.
- **External evaluator** (#18 + #29): none · independent · US government. Choosing the government signs the
  pre-deployment testing agreement (today's A1: government sees the tested model; each frontier launch waits its access
  weeks, D2 §2.8 depth from access weeks).

### 6.2 The two stop controls (C4)

- **Pause frontier training**: a standing switch; while on, the lab's own training hold applies (base and post runs
  pause, research and small runs continue, as framework training holds do today). Preview: per week, each running
  frontier run's ETA +7 d and its training compute (idle, lent per the lab's lending policy). No override, no alert
  (the player chose it). Replaces the dead `flags.paused` (read in workfit, set nowhere).
- **Stop using a model**: today's rollback, moved. Preview from today's `rollback` lines plus the product revenue
  change (product preview on the swapped lineup).

---

## 7. Choices for the designer

**C1. The restraint ladder.** (a) Four levels with shared names, contents per kind (§3.1); AI staff as one deployment.
(b) Three levels (drop Light). (c) Separate ladders for products and AI staff. **Recommend (a)**: the approved
example names; Light is the race-bot's real choice and shows what minimal monitoring buys; one AI staff level keeps the
decision small (per-job differences are L2 edits).

**C2. Monitor budget and watcher.** (a) The level sets a budget as a share of the watched deployment's own compute,
paid by it; a rule picks the watcher that minimises believed unstopped harm among trusted models (§3.3). (b) Keep a
LAB "Safeguards" allocation line and today's "most capable trusted model" watcher. **Recommend (a)**: one home (the
level), cost visible as the deployment's slowdown, Standard = the AI 2027 monitoring reference, and the rule is the
stop function itself rather than a separate preference. (b) can pick a watcher as large as the watched model, which
makes full coverage cost as much as the work.

**C3. Spot-checks of AI safety work.** (a) An item of the AI staff level (Standard 2%, Strict 10%). (b) A separate
setting on LAB's safety engineers card (D1 §2.8). **Recommend (a)**: a spot-check is a watcher (D2 §2.3) of AI staff
work, so it is restraint; one fewer control. LAB shows it as a readout. (Changes D1's home for it.)

**C4. Stop controls.** (a) Both: "pause frontier training" (new standing switch) and "stop using a model" (rollback)
under Hold or stop. (b) Rollback only (training pauses only through rules). (c) Neither (swaps and retire on PRODUCTS
/ LAB / MODELS do the same). **Recommend (a)**: the slowdown is the central decision of AI 2027's good branch;
without (a) the player can pause only by editing a rule's threshold, which is indirect.

**C5. Deep looks as framework evidence.** (a) The misalignment and AI R&D Critical rules also ask a concluded deep look
on the version (training waits for it: typically 2–5 weeks) [S shape: ANT-RSP AI R&D-4 "affirmative misalignment
case"; Anthropic's pre-deployment alignment audit of Claude Opus 4, system card May 2025]. (b) Rules ask only levels
and evaluations; looks run from the other triggers. **Recommend (a)**: a hold that waits on evidence is what a
framework does; it gives "hold" real content once levels are automatic. Calibration: frontier training pauses
appear where today none do.

**C6. Safety engineers' needs order.** (a) Fixed (§4.3), the list a readout. (b) Keep the player's reorder.
**Recommend (a)**: every need above research is bounded and automatic; the real choice is how many engineers
(decision 2). Removes the action whose title breaks the lint (OPEN.md UI).

---

## 8. Build tasks

Each task: one concern; tsc + its own constructed-case check + "moves calibration: yes / no / maybe"; architecture
paragraph (safety is one unit: it writes the restraint and holds slots, readers read state, D2 §2.11); delete what it
makes dead; schema bump, no migration. Model: Sonnet high unless named.

| ID | Task | Done when | Depends | Calib. | Model |
|---|---|---|---|---|---|
| L1 | **Restraint data and state**: `RESTRAINT_LEVELS` table (§3.1, sources in comments), `Restraint {level, edits}` per deployment, `restraintItems(dep, s)` resolver (unlock fallbacks, strongest-owned control), "highest level met" label. Replaces `Deployment.guards`, `.safeguards` (product filter), `.monitorId`, `AgentPackage.control / .monitorId`, `agents.safety.spotCheck`; 'minimal' filter dropped | data check: every item has 4 ordered values per kind; resolver constructed cases (edits above / below; unlock fallback) | H1 | no (state only) | Sonnet high |
| L2 | **Monitors paid by the watched deployment, watcher rule** (§3.3): monitor compute out of the job's compute / into serving need; `split.monitors` line and `monitorBudget`, `MONITOR_AUTO/SAME`, `autoWatcher` deleted; watcher = argmin believed unstopped harm among trusted models | constructed: budget 5% with a 1/10-cost watcher → coverage 0.5 and job work −5%; no trusted model → no watcher; a cheaper weaker watcher wins when its coverage gain outweighs its catch loss | L1, H4 | yes | **Opus** (b): mechanism and calibration trade-off (watcher choice, labour moves) |
| L3 | **Restraint output slot** (D2 O2): safety's step writes per deployment usage kept, work kept, compute overhead, coverage, review and spot-check staff; products, serving, revenue, workfit and the needs list read it; product control's `CONTROL_LAYER_DG` double cost removed | `stateHash` drift explained; no reader outside safety reads restraint items directly (guard); constructed: Strict on AI staff gives the stated slowdown in workfit | L1, L2, H11, H12 | yes | **Opus** (c): core state and tick order across products, compute and departments |
| L4 | **Restrain action and preview**: `safety.restraint {deploymentId, level, edits?}`; preview per level from `stop` on the belief view (stop per act group, slowdown, usage, compute, people, capability cost; AI staff: risk); below-minimum = override in the same act | constructed: preview lines equal the applied state's next-day outputs; below-min refused without the override flag and applied with it (morale, red flag) | L3, H4, H5, H7 | no | Sonnet high |
| L5 | **Framework minimums and evidence** (§6.1): `rule.safeguards` → `rule.minLevel`; auto-raise / lower; deep-look and auto-ordered external evaluation as evidence; evaluator none / independent / government (A1 folded; signs the testing agreement); package code and action deleted | constructed: a triggered Critical bio rule raises a Standard product to Strict and lowers it back; a hold exists only for missing evidence; external evaluation is queued on ready | L1, L4, L6 | maybe (C5) | Sonnet high |
| L6 | **Deep looks engine** (§4.1–4.4): triggers as state, merge, no-loop rule, order, depth, staffing from the needs list, all owned instruments, readings via `read`, foothold odds, blind-spot find (D4 DL5 hook), SAFSAB tampering; `Investigation` → `DeepLook`; verdict draw, manual case form and close deleted | constructed: each trigger opens one look; merge; a disagreement fires once; a heavy run queues one; a tampered look reads low and locates nothing; no look reads truth outside `read` | H8, H9, R5a, R7 | yes | **Opus** (b): replaces the verdict draw with readings; trigger loops and queue are a mechanism trade-off |
| L7 | **Look into this now** action and preview (§4.6) | preview's delay and narrowing match the next days of a constructed run | L6 | no | Sonnet high |
| L8 | **Automatic fixes** (§5.1): env fix trigger and family rule; methods policy and `requiredMethods` deleted (plans list all owned); removal queued automatically (waits, never refused); `safety.respond`, `responses.ts` menu, `methodPolicy` action deleted | constructed: an RH incident queues one pass on the right family, none within 90 d or at the floor; a located backdoor is removed with the stated downtime | L6 (needs order), R5b | yes (auto passes, removals) | Sonnet high |
| L9 | **Stop controls** (§6.2): player training pause in the holds slot (`flags.paused` deleted); "stop using a model" (rollback moved, preview with revenue) | constructed: pause stops base/post runs only; stop moves every deployment and job to the checkpoint | H11 | no | Sonnet high |
| L10 | **Tell** (§5.3): legal clocks (RAISE 72 h, SB 53 15 d); disclosable items (blind spots, hidden-goal evidence); E01 deleted; monitorability pledge's ×0.5 training term and `ws2.monitorabilityTax` deleted; commitments listed under Tell | constructed: under policy none a must-report incident becomes a cover-up at the deadline, not before; full discloses a found blind spot | D4 DL5, R9 | maybe (pledge term) | Sonnet high |
| L11 | **Alert channel** (§5.4): one rule table, one alert per (kind, subject) until it ends; every other safety alert-level log line demoted | constructed: each alert kind fires once and ends; a framework level raise, a look ending and an automatic fix raise no alert | L5, L6, L10 | no | Sonnet high |
| L12 | **UI: Restrain** (good-ui): L1 tile, L2 level columns and items, product guard drawer and SafetyControl package row replaced, LAB AI staff watcher / control chips and monitor budget become readouts, KYC to PRODUCTS | shot.mjs screens checked against good-ui; uitest | L4 | no | Sonnet high |
| L13 | **UI: incidents, looks, hold, tell**: incident card (§5.5), deep-looks line and rows, Hold or stop controls, Tell tile; Cases tab, case form, response menu, validation buttons removed | shot.mjs; uitest | L6–L11 | no | Sonnet high |
| L14 | **Bots** (fix the bot, not the rule): RefBot AI staff Standard, products Standard; `refMonitors`, `refFootholds`, `keepLockdown` deleted (lockdown via Locked down or an item edit when owned); safe bot Strict and government evaluator; race Light; mixed / capex Standard; `patchSignal` / `addMethod` / `investigate` / `monitorBudget` calls deleted; `answerFramework` kept | each bot plays a 400-day fixture without refused actions; bot settings' monitor fields removed | L4, L5, L8, L9 | yes (bot play) | Sonnet high |
| L15 | **Cleanup** (§9 list), glossary (restraint level, deep look, watcher rule, legal clock), `npm run metrics -- --write` on improvements only | the list deleted; grep for old names empty; metrics no worse | all | no | Sonnet high |

15 tasks: **3 Opus** (L2, L3, L6; 20%), 12 Sonnet high. Order: L1 → L2 → L3 → L4; L6 → L7, L8; L5 after L4 + L6;
L9, L10 in parallel after H11; L11 → L12, L13 → L14 → L15. Upstream: D2 H1, H4, H5, H7, H8, H9, H11, H12; D1 R5a, R5b,
R7, R9; D4 DL5.

---

## 9. Calibration impact and cleanup

**Moves calibration** (re-check in the session; nothing here forces a target):
- Internal monitoring: the default becomes Standard (5% of each job's compute), paid by the job: AI labour falls about
  5% where today the monitors' line was separate; coverage follows the watcher rule rather than "most capable trusted".
  RefBot's AI 2027 spend is unchanged in size.
- Product control protocol loses its capability penalty (−0.083 OOM): products under control sell slightly more.
- Spot-checks at 2% by default (today none): a few safety engineers; sabotage catches rise.
- Strict on AI staff (misalignment and AI R&D Critical rules) now includes human review and 10% spot-checks: more
  engineers taken when those rules trigger.
- C5: frontier training waits for a deep look when the misalignment or AI R&D Critical rule triggers.
- Deep looks happen without the player: more readings, earlier located footholds (RefBot already investigated suspected
  footholds); automatic hardening passes spend cash and engineer time after reward-hacking incidents; validation of
  methods on each new model now always on (engineer load).
- Removals wait for engineers instead of being refused.
- Legal clocks: cover-ups happen at the deadline instead of on the day.
- Monitorability pledge no longer halves the obfuscation push.
- Re-check: E5 incident rates (products unchanged at Standard), S4 / S5 sight at SAR, AI labour fixtures at day 0 / 400,
  frontier milestone dates per timeline (C5 pauses), RefBot's safety spend.

**Cleanup list (M12 share)**:
- `safety/actions.ts`: INVESTIGATE, CLOSE_CASE, RESPOND (`respondPreview`, `hardenLines`, `caseOutlook`, `caseGains`),
  SAFEGUARD_PACKAGE, CONTROL_SETTING, VALIDATE, VALIDATION_POLICY, METHOD_POLICY, SPOT_CHECK, PREDEPLOY_TESTING (A1).
- `safety/responses.ts`: the menu (`RESPONSE_INFO`, `CAUSE_RESPONSES`, `UNDO_RESPONSES`, `believedCause`,
  `responseOptions`, `applyResponse`, `methodChoice`, `restrictTargets`, `bestDetector`, `hardenLevel`); disclosure
  functions move to `safety/tell.ts`. Type `ResponseKind`.
- `safety/investigations.ts`: `openInvestigation`, `closeInvestigation`, `resolveInvestigation` (verdict draw,
  complexity 61), `caseReliability`, `caseReadings`, `corruptOdds`, `casePreview`, `defaultTools`, `INV_FTE`; becomes
  `safety/deepLooks.ts`. Types `Investigation`, `CaseChange`, case outcomes.
- `safety/packages.ts` (whole file); `safety/safeguards.ts` `addSafeguard`, `removeSafeguard`, `setControl`,
  `cannotAdd`, `guardOf`, `labControlSetting`, `safeguardLines`, `productUsageMult`, `productSafeguardOverhead` (→ the
  restraint resolver and output slot); `safety/framework.ts` `requiredSafeguards`, `missingFor`'s safeguard half.
- `departments/agents.ts` `syncInternalControl`, `monitorVersion`, `monitorCostRatio`, `monitorNeedShare`,
  `monitorBudget`, `monitorH100e`, `useMonitor`, `monitorStrength`, `fleetMonitor`, `routineMonitor`, `monitoredUses`;
  `agentActions.ts` AGENTS_MONITOR_BUDGET, `withMonitors`, `monitorAt`, the control / monitor parts of `agents.set`;
  `split.monitors`, `MONITOR_STD_POOL_SHARE`, `MONITOR_AUTO`, `MONITOR_SAME`; `safety/trusted.ts` `autoWatcher`
  (trust rule kept).
- `models/products.ts` `productMonitorVersion`, `productMonitorCostRatio`, `monitorOverhead`, `productMonitor`,
  `productCatch` (with D2's monitor block); `worldfx/serving.ts` `CONTROL_LAYER_DG` and its term in `settingsDG`.
- `models/treeActions.ts` `research.safReAlloc`; `data/v2/research.ts` `DEFAULT_SAF_RE_ALLOC` (fixed `SAF_RE_NEEDS`).
- `safety/methods.ts` `methodPolicyOn`, `defaultMethods`' policy branch, `SafetyDept.useAllMethods`, `requiredMethods`.
- `safety/validation.ts` `autoNew`, `methods` toggles, the `by: 'player'` / `human` job options.
- `safety/traits.ts` monitorability-pledge term; E14 / E22 read the AI staff level's coverage instead of
  `routineMonitor` (interface to D2 H10).
- `footholdDetection.ts` `removalPreview`, the refusal in `removeFoothold` (→ automatic, waits).
- `events/catalog/safety.ts` E01, `firstFindingText`, `dilemma`; `workfit.ts` `flags.paused` read.
- UI: `SafetyControl.tsx` package row; `SafetyProductGuards.tsx` (→ restraint L2, KYC to PRODUCTS); case form,
  response buttons and Cases list in `SafetyIncidents.tsx`; validation buttons and toggles in `SafetyInstruments.tsx`;
  monitor / control chips and the spot-check segment in `Agents.tsx`; the control drawer in `SafetySafeguards.tsx`.
- Bots: `refMonitors`, `refFootholds`, `keepLockdown`, `REF_MONITOR_*`, settings `monitorSpend`, `monitorCost`,
  `monitored`, `monitorShareCap`, `monitorTolerance`, `footholdCaseFte`.
- OPEN.md items resolved: "SAFETY › Safeguards as the one home for monitors, safeguard level, KYC" (monitors and level:
  Restrain; KYC: PRODUCTS); `response.hardenFloor` readout (the incident card shows the floor); the over-long
  `research.safReAlloc` title (action gone).
- Guard: the complexity list loses the case verdict (61), the response preview and apply (57, 54), packages (19) and
  the framework refresh's safeguard half; the departments ↔ safety and models ↔ safety pairs lose the monitor and
  control code (with D2 H12).

---

## 10. Interfaces this spec needs

| From | Need |
|---|---|
| D2 (harm) | `stop(…, restraint, view)` taking a hypothetical `Restraint` (items resolved), and per-watcher parts for L2; act rows per site under a hypothetical restraint; the takeover row's stop for the AI staff risk line; disagreement records (D4 H-4); the restraint and holds output slots |
| D2 (reading) | `read` and the expected narrowing at depth d (for §4.6); the deep-look job shape {model, traits, depth} → readings and foothold odds; heavy-run finish in the finished-runs log |
| D1 (research) | owned safeguard upgrades: containment strength, resampling, lockdown, classifier strength as item unlocks and strengths (R5c, I3); spot-check share now from the AI staff level (C3) instead of the engineers' card; the needs list keeps its allocator, order fixed (C6) |
| D4 (dials) | the find / checked rule called from a deep look's result (DL5); found blind spots as disclosable items |

## 11. What I think is wrong or missing in the plan and in SPEC-HARM

1. **M6 lists KYC as a restraint item.** KYC stops no harmful act; it trades demand for less distillation leak. It
   belongs on PRODUCTS.
2. **M5 puts rollback under restrain.** Rollback is not an item of a deployment; it stops using a model everywhere. It
   fits "hold or stop" (C4).
3. **Products' control protocol is charged twice today** (capability penalty and usage cut); and the
   **monitorability pledge changes training physics** (×0.5 on the obfuscation push) although it is only a promise.
4. **External evaluations the framework requires must today be ordered by hand**; nothing in M1–M13 names it. It is a
   chore under the five-decision frame (automated in §6.1).
5. **SPEC-HARM omits two monitor readers in trait growth**: training pressures E14 and E22 read `routineMonitor` (the
   monitor strength on routine research). With monitors in restraint they need the AI staff level's coverage as a
   declared input (H10's input list).
6. **SPEC-HARM §2.11** keeps "monitor budget line" as an input from LAB; under C2 it is gone: coverage and monitor
   compute are restraint outputs that safety itself writes (no input).
7. **SPEC-RESEARCH §2.8** keeps the spot-check setting on LAB and a "watcher: own pick" per job; under C2 and C3 both
   become items of the AI staff restraint level.
8. The voluntary pause of frontier training (`flags.paused`) is read in workfit and set nowhere: dead today.
