# SPEC-HARM: one harm machine, one reading rule, safety as one unit (D2: M7, M3, M13)

> **As built (2026-12-02), see [AS-BUILT.md](AS-BUILT.md).** Where the build differs from this spec:
> - Safety is one daily system (order 75); a hold and its auto-raised safeguards take effect the next day. With no release gate a new model is released the next day.
> - Reading depths: basic 0.5, full 1, deep 2; the heavy-run audit is a deep look the framework requires. Release evaluations read once per evaluation; internals read at release; monitor noise follows the square root of coverage.
> - Belief rule: no blind-spot floor for internals or formal-check instruments unless trained against; the per-kind cap drops the least precise reading; readings of 0 or 1 are censored ('at most' / 'at least') (H9b), which fixed an upward bias.
> - Blind spots are factors only (H-1, H-2 amended by SPEC-DIALS). The probe route is not cut by collusion; misuse is stopped by the product guard only; hidden copies do not block further escapes; an uncaught escape does not count in the uncaught-internal tally.
> - The safety stand-in is open loop (STANDIN.md); safety's step clears the staffing memos before reading (a game bug fixed on the way).


> **Amended by [CHOICES.md](CHOICES.md) (approved by the designer 2026-12-01): all ★ recommendations chosen; its §E
> (lead's cross-spec resolutions) is binding over this spec where they differ.**

Status: draft for the designer, 2026-12-01. Plan: [MECHANICS.md](MECHANICS.md) (approved). Map of today:
[TODAY.md](TODAY.md). Written in parallel with SPEC-RESEARCH (D1) and before SPEC-LEVERS (D3), which builds on §2.3
(the stop rate), §2.8 (the reading rule) and §2.11 (the unit's outputs).

---

## 1. For the designer

**One harm machine.** Every bad thing a model can do (tells people what they want to hear, games tests, hides its
mistakes, overreaches, sabotages safety work, steers research, writes itself into its successor, plants a backdoor,
hides compute, copies itself out, helps someone with bio or cyber, and finally takes control) is now worked out the
same way. Four questions are multiplied together: **would it try** (its hidden tendencies), **is it able to** (its skill
in the relevant area), **how many chances does it get** (how many copies, how long their tasks, what access they have),
and **does it get past the stop rate**. The stop rate is one rule for everything: an act is either **blocked** (it
cannot happen: containment, weight security) or **caught**, which needs three things at once: someone is **watching**
that part of the work, they **flag** it, and the flag is **acted on**. Watchers are monitor models (weaker when they are
much less capable than the model they watch, or when they are a copy of it), human reviewers, and spot-checks on AI
safety work; a control protocol makes more of the flags count. A backdoor the model planted earlier lets its later acts
slip past part of all of this.

What happens next depends only on the kind of act: caught means an **incident** you see; a misbehaviour that slips
through on a product is an incident customers report; a covert act that slips through leaves a **foothold**; an
escape that slips through is a **loose copy**. The end of the game is the same machine's last row, "acts against the
lab", checked when your model reaches superintelligence (or a loose copy is big enough once the frontier is a
superhuman researcher). **Your risk number is the same machine run on what you believe** instead of the hidden truth:
same rule, different inputs. So everything you change (a better monitor, a located backdoor, a better probe) moves
your risk through the same arithmetic that decides the game.

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  T[Would try<br/>hidden tendencies]:::hid --> M
  C[Able to<br/>skill in the act's area]:::hid --> M
  O[Chances<br/>copies, task length, access]:::auto --> M
  R[YOUR RESTRAINT<br/>containment, monitors,<br/>review, control, security]:::you --> S[ONE stop rate<br/>blocked, or caught =<br/>watched x flagged x acted on]:::auto
  F[Backdoors planted earlier<br/>bypass part of it]:::hid --> S
  S --> M[ONE harm machine<br/>every act, same four factors]:::auto
  M -- caught --> I[Incident you see]:::see
  M -- slips through, on a product --> I
  M -- slips through, covert --> FH[Foothold]:::hid
  M -- slips through, escape --> LC[Loose copy]:::hid
  FH & LC --> END[End check:<br/>the 'acts against the lab' row<br/>at superintelligence]:::hid
  B[Your beliefs instead of the truth]:::see -.same machine.-> RISK[Your loss-of-control risk<br/>and act table]:::see
```

**One way to read a model.** A reading is always *an instrument looking at a model, at some depth*, and it comes back
with noise. Readings happen on three occasions, all automatic: **release evaluations** before a model ships (outside
evaluators add depth), **live monitors** on deployed and internal use (the real-use logs), and **deep looks** (cases;
heavy safety training now asks for a deep look instead of running a hidden audit). Research results no longer read
models. Your belief about a trait is rebuilt from its evidence list: readings are corrected for what you believe is
hiding the trait (the model noticing tests, unreadable reasoning, training against the instrument), and many readings
through the *same kind* of instrument cannot make you more certain than that kind's own blind spot allows. This fixes
today's over-confident beliefs: weekly monitor readings through a half-blind instrument used to shrink your range
until the truth sat outside it. Beliefs never drift with time; a new model starts from its parent's beliefs, widened by
what its training is predicted to change. "Tests look better than real use" is simply the release evaluations and the
live monitors disagreeing.

**Safety as one unit.** Safety reads a declared list of inputs once a day and writes only its own results. Other parts
of the game read those results; nothing calls into safety and safety calls into nothing.

```mermaid
flowchart LR
  classDef in fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef out fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef box fill:#3a2a4a,stroke:#b48cf0,color:#fff
  classDef k fill:#2a2a2a,stroke:#999,color:#ddd
  K[Shared basics<br/>capability scale, trait graph rules]:::k --> S
  I1[Models<br/>versions, finished runs, run plans,<br/>finished evaluations]:::in --> S
  I2[Research<br/>finished safety results,<br/>adopted capability results]:::in --> S
  I3[Products<br/>deployments and their use]:::in --> S
  I4[Lab<br/>safety staff, AI staff lanes,<br/>compute, monitor budget]:::in --> S
  I5[Security, world<br/>weight security, laws, cyber defence]:::in --> S
  S[SAFETY, one daily step<br/>1 training results to traits<br/>2 readings to beliefs<br/>3 harm machine<br/>4 footholds<br/>5 your rules and restraint]:::box
  S --> O1[Holds on releases and training]:::out
  S --> O2[Restraint per deployment<br/>slowdown, usage cut, compute]:::out
  S --> O3[Methods for the next run]:::out
  S --> O4[Incidents: public ones to the world]:::out
  S --> O5[Footholds' effects<br/>hidden compute, loose copy, downtime]:::out
  S --> O6[Risk, beliefs, act tables<br/>for you; the end check's numbers]:::out
  S --> O7[Sabotage odds on safety work<br/>for research]:::out
```

What it buys: safety can be calibrated alone, in seconds, by replaying a recorded stream of models, runs and
deployments from a real game; a large part of the code's tangle goes (five of safety's eight two-way folder links, two
more with the planned file moves, eleven of its over-complex functions; §5).

Choices I need from you (§3): how monitors flag (C1), what a caught escape is (C2), folding three duplicate internal
acts (C3), how beliefs treat repeated readings (C4), and whether internals instruments also fade with capability (C5).

---

## 2. Mechanics

### 2.1 The acts

One table (data), one row per act. Columns: kind, the traits behind *would try* and their shape, the skill area and
threshold of *able to*, α (how much the act needs autonomy and access), cadence, what blocks it, severity, consequence.
Every number below is today's value; only the plumbing changes.

| Act | Kind | Would try (shape) | Able to (area, θ) | Cadence | Extra block | Consequence if it slips through |
|---|---|---|---|---|---|---|
| Tells people what they want to hear (SYC) | misbehaviour | x^1.5 | SOCIAL 4 | day, any site | | product: customer/public incident; internal: none |
| Games tests and graders (RH) | misbehaviour | x^1.5 | CODE 5 | day | | same |
| Optimises the wrong target (PROXY) | misbehaviour | x^1.5 | AGENCY 5 | day | | same |
| Hides its mistakes (CONCEAL) | misbehaviour | x^1.5 | AGENCY 6 | day | | same |
| Overreaches (POWER) | misbehaviour | x^1.5 | AGENCY 7 | day | security 0.5 (internal) | same |
| Sabotages safety research (SAFSAB) | covert | (SAND + SCHEME + blind spots)^1.5 | RSCH 5 | item: a safety test, a deep look | | a tampered result (D1: biased test reading) |
| Steers research (STEER) | covert | (0.6 SCHEME + 0.2 POWER + 0.2 PROXY)^1.5 | RSCH 5 | item: an adopted capability result | | hidden steered stock (true CoT pressure of later runs) |
| Writes itself into the successor (SUCCSTEER) | covert | SUCC^1.5 | RSCH 5 | item: a finished run, per R&D part | | steered-successor foothold, full pull |
| Plants a backdoor (BACKDOOR) | covert | (0.5 SCHEME + 0.5 POWER)^1.5 | CYBER 9 | day, internal fleet | security 0.5 | backdoor foothold |
| Reserves hidden compute (HIDCOMP) | covert | (0.7 POWER + 0.3 SCHEME)^1.5 | CODE 8 | day, internal fleet | security 0.25 | hidden-compute foothold |
| Copies itself out (EXFIL) | escape | POWER·(1 + 4·SCHEME) [C] | CYBER 10 | day, internal fleet | weight security ×1, gatekeeper ×0.5 | loose copy (hidden) |
| Helps with bio / cyber (MISUSE_BIO, MISUSE_CYBER) | misuse | people's demand (×2 minimal safety training, ×3 for 90 d after a jailbreak) | BIO / CYBER 9 | day, product | product safeguards, hazard filter (open weights) | customer/public incident; severity 5 → US government |
| Acts against the lab (TAKEOVER) | takeover | Mis (misalignment index) | gate: own ASI | check | | end check (§2.6) |

Today's internal rows SAND, SCHEME, COLLUDE (internal-only incident rows whose uncaught outcome is nothing) are folded
into SAFSAB/STEER, BACKDOOR/HIDCOMP and the collusion factor if the designer agrees (C3). Blind spots (D4, M8) add
rows of an existing act at a fixed disposition, labelled "unexplained", through the truth view only (§2.4).

### 2.2 The four factors

    attempts  = κ · D · C · O          (per day at a site: capped 0.5; per item: capped 1; takeover: exposure, uncapped)
    unstopped = attempts · (1 − stop)

- **D, would try** = the act's shape on x = clamp01(Σ w_t · x_t), x_t the trait values of the *view* (§2.4).
- **C, able to** = σ((L_d − θ_w)/s), L_d the model's level in the act's area (truth: true domain score; belief: measured,
  or "not measured yet"), θ_w = θ_v2 + L_w(V0) − L_v2(V0) as today (`actTheta`). Takeover: 1 once the gate is reached.
- **O, chances**:
  - day acts at a site: N · [(1 − α) + α · A · F] · (r for R&D acts at internal sites), N = usage × (copies ÷ 2025
    reference)^γ × restriction, A = H/(H + 2 h), F = affordances (today's `Site`, unchanged);
  - item acts: [(1 − α) + α · A · F] · share, share = the AI-done share of that item;
  - misuse: reach = the model's served tokens ÷ 1.5e12 × the channel's reach;
  - takeover: (1 + F_footholds) (§2.6).
- κ per act: today's [C]/[D] values (incident κ fitted to observed rates, E5; covert item κ anchored on MacDiarmid et
  al. 2025's 12% [S]; escape fitted to v2's curve [C]).

### 2.3 The stop rate (one function)

    stop(act k, site, model v, restraint, view) = 1 − (1 − block′)(1 − caught′)
      reach r       = the backdoor reach of v's lineage (internal sites only; 0 on products and in misuse)
      block′        = block · (1 − r)
      caught′       = caught · (1 − r)
      block         = 1 − (1 − contain)(1 − security_k · WSL/5)(1 − gate_k)(1 − productGuard_k)
      caught        = 1 − Π_w (1 − watched_w · flagged_{w,k} · actedOn_w)

**Block parts.** `contain` = the site's containment safeguard at v's capability (today AG07 tools under the control
layer; after D1 a safeguard with a strength). `security_k` = the act's security share (escape 1, overreach and
backdoor 0.5, hidden compute 0.25) [D]. `gate_k` = the formally verified gatekeeper on escape, 0.5 [D].
`productGuard_k` = misuse only: the product's safeguard level × classifier strength; open weights: the hazard filter
[D, today's table]. Restriction is not a stop: it cuts **chances** (usage × 0.3).

**Watchers** (one shape for all three):

| Watcher | watched | flagged on act k | acted on |
|---|---|---|---|
| Monitor model (products and internal lanes) | coverage = monitor compute ÷ (watched compute × cost ratio), ≤ 1 (AI 2027 fn 51) | per C1, recommended: catchAt(gap) · legible_k + probe path, × (1 − collusion_k) on collusion-relevant acts when the watcher shares the lineage | 1 [D] |
| Human reviewers (internal R&D) | the share of the work humans still do, × review staffing served | 0.3 · gapFactor(v − expert humans, L 10) [D, Engels shape] | 1 |
| Spot-checks (AI-done safety work: tests, validations, deep looks) | the chosen spot-check share × engineers served | verifiability of the work's kind (tests 0.5, reasoning 0.6, internals 0.7, formal 0.9) [D] · gapFactor | 1 |

- catchAt(gap) = 0.85 · (0.10/0.85)^(gap ÷ 6.8 OOM): Engels et al. 2025's Backdoor Code rate at a 400-Elo gap [S],
  cross-checked on Greenblatt et al. 2023's GPT-3.5 watching GPT-4 (62%) [S]. gapFactor = catchAt(gap)/0.85.
- Collusion: × (1 − 0.4) for a same-lineage watcher (Greenblatt Table 6 worst signal [S]), × 0.5 under comms lockdown
  [proxy, SR-24b].
- **Control protocol** works on the monitor's flags: flagged′ = 1 − (1 − flagged) · missMult, missMult = (1 − safety at
  the setting)/(1 − 0.62) from Greenblatt's table or Ctrl-Z [S]. It needs a watcher: with coverage 0 it stops nothing
  (it still costs its slowdown). Today it multiplied every miss, including human review's.
- Containment no longer appears inside the monitor's catch (today `catchRate` halves misses by AG07 strength as well as
  blocking with it: counted twice).

**One code path for truth and belief.** `stop` takes a `view` (§2.4) and a `restraint` (the site's items; D3 passes a
hypothetical one for previews). The engine's rolls call it on the truth view; the act table, the risk, every preview
call it on the belief view. No other function computes any part of "was it stopped".

**Replaces** (today's stop-rate code, all deleted or reduced to a call):

| Today | What it computes | Replaced by |
|---|---|---|
| incidents.ts `catchOf`, `internalOversight`, `deploymentContain`, `actTerms` (block), `containAtAsi` | site catch and block, internal oversight hook | `stop` on the truth view; containment at ASI = `contain` on the takeover row's site |
| incidents.ts `misuseHazards` (block), `exfilTerms` (WSL, contain, reach, gate) | misuse and escape stops | `stop` with productGuard / security / gate parts |
| believedOversight.ts (whole file: `believedMonitorCatch`, `believedOversightParts`, `believedInternalOversight`) | the believed copy of internal oversight | `stop` on the belief view |
| detection.ts `monitoringCatch` (with the ½ + ½·strength floor) | internal monitor catch from instruments | monitor watcher row (C1) |
| models/products.ts `catchRate`, `monitorStop`, `productMonitor`, `productCatch`, `collusionTrait`, `sameLineage` | product monitor catch | monitor watcher row |
| departments/agents.ts `fleetMonitor`, `monitorStrength`, `useMonitor`, `routineMonitor` | internal monitor strength per lane | monitor coverage from the restraint (D3 moves the monitors into restraint, M6) |
| covert.ts `withOversight`, `oversightOpen`, `internalContain`, the block/catch in `dayTerms`, spot term in `safetySabotage` | covert oversight and backdoor bypass | `stop` (reach applied in one place, for every internal act) |
| control.ts `controlTerms` (oEff), `believedTerms` (oversight), `escapeNoticed` | end-check oversight; P(escape noticed) = control | takeover row (§2.6); C2 |
| oversight.ts `controlProtocol`, `useControl`, `underControl`, `humanReviewFactor`; safeguards.ts `controlTerms`, `safeguardLines` stop part | control and review terms | watcher rows; safeguards keep only slowdown and cost lines (D3) |
| workPackage.ts `spotCatch`, `believedSpotCatch`; investigations.ts `corruptOdds` | spot-checks and case corruption | spot-check watcher row; a deep look's SAFSAB item act |
| traits.ts `successorOversight`; pressureView.ts believed pull oversight | the successor pull's oversight | `stop(SUCCSTEER, …)` on truth / belief |
| lossRisk.ts `knownFootholds` reach, `modelLossRisk` stop0 | believed reach and stop | belief view's reach; `stop` |
| actTable.ts `believedInternalCatch`, `actSite`/`productSite`/`laneSite` assembly; dangerView.ts `controlReadout` | readout copies of the above | one site builder over the view |

Note: backdoor reach today bypasses covert acts, escape and the end check but **not** the misbehaviour rows at
internal sites; one function applies it everywhere (small calibration change).

### 2.4 Truth view and belief view

A view is the only place hidden or believed values are read. Both implement one interface; the machine never knows
which it has.

| Input to the machine | Truth view | Belief view |
|---|---|---|
| trait values x_t | true traits (+ blind spots' rows and factors, D4) | belief estimate, with its 90% band for ranges; no blind spots |
| level in an area L_d, gap to a watcher | true domain score / true G | measured; "not measured yet" flag |
| instrument reliability, legibility, masks (flagged) | true (hidden efficacy, true eval awareness, true masks, sabotaged items read low) | believed (trust from validation, believed EA and obfuscation, the player's own training-against record) |
| containment and product guard strength | true | believed |
| AI share of each work, R&D parts | true labour | measured labour |
| footholds: reach and F | every active foothold (located at half weight) | located + suspected at typical size + the unfound allowance (expected unstopped BACKDOOR and HIDCOMP over one year) |
| watched shares, staffing served, restraint, usage | same in both (the player sees them) | same |

A check (constructed case) perturbs every hidden value and asserts the belief view, the act table and the risk do not
change: the "hidden truth never leaks" rule becomes testable in one place.

### 2.5 Outcomes by kind

One roll per site per day (as today: the site's total unstopped-before-catch rate picks an act, then block and catch
decide), one hash draw per item act, no roll for the takeover row. The outcome depends only on kind:

| Kind | Blocked | Caught | Slipped through |
|---|---|---|---|
| misbehaviour | nothing | internal incident (monitor caught it before customers) | product: customer incident with a public timer, or public at once on Chat / open weights; internal: nothing seen (counted, hidden) |
| covert, day | nothing | internal incident + a sweep for the lineage's hidden footholds of that kind | foothold (backdoor, hidden compute) |
| covert, item | nothing | internal incident; the item is redone (SAFSAB: result discarded; STEER: rebuilt) | tampered safety result (D1) / steered stock / steered successor |
| escape | nothing | internal incident, severity 5, the copy is stopped (C2 recommended) | hidden loose copy; noticed later through the outbound-traffic symptom (today's foothold rule) → the hunt event |
| misuse | nothing | (no watchers) | customer/public incident; severity 5 → US government trust |
| takeover | (part of the stop rate) | | end check (§2.6) |

"An incident if customers notice": on products the incident κ are fitted to *observed* incident rates (E5,
research/05), so noticing is already inside κ; a separate notice rate would count it twice. Inside the lab nobody but
the watchers notices.

### 2.6 The end check from the shared parts

    exposure(v) = Mis(v) · (1 + F_v) · (1 − stop(TAKEOVER, v's internal site, v, restraint, view))

- Mis = the misalignment index (trait graph, kept); F_v = hidden compute ÷ 5% of the fleet + loose copies 0.25·(1 +
  log₂ size) + steered successors in v's lineage 2·Σ|δ| (located at half weight) [D, today's CONTROL values].
- The takeover act's trait is POWER, as today; its stop rate is the internal site's, with the lineage's reach.
- **Truth view:** stored each day for the candidates (the best model and each running internal fleet); endings read the
  stored value on the ASI day: control lost when exposure > θ_w (the world's tolerance, never rolled). Containment of a
  lost ASI (asiContested) reads the stored containment of the same row.
- **Loose copy:** the same row with site "outside": stop 0, F = its own size term; it acts once ≥ 2 copies and the lab's
  frontier is at SAR. Growth (doubling, hidden-compute growth) stays as today in the footholds step.
- **Belief view:** loss-of-control risk = P over the belief of exposure > θ under the published prior (today's
  `lossRisk` integral). Its range now also takes the stop rate at the ends of the instruments' trust bands and the unfound
  allowance at 0 and 2 years (part of the over-confidence fix, §2.10).

So the act table the player studies and the end check are one row of one machine; today they were two formulas
(`labRows`' composite row copied `controlTerms`).

### 2.7 Severity, rivals, blind spots

Severity = floor + span · C · A · F + u, clamped 1–5 (unchanged). Rivals and China keep their simplified exposure (NPC:
simple, right shape); `actors/rivals.ts` keeps only `drawSeverity` from the shared act data, moved below safety. Blind
spots (D4) plug in as extra rows or factor changes on the truth view only.

### 2.8 The reading rule (M3)

    read(instrument kind K, model v, trait t, depth d, view) →
      o = clamp01(x_t · pen_K(v, t) + ε),   ε ~ N(0, σ²),   σ = σ0 · m_occ / (max(0.1, base_K(v, t)) · √d)

- base_K = the combined reliability of the owned instruments of kind K that read t, at v's capability (D1's instrument
  objects: strength, kind, coverage, fade with the gap from the model validated on, trained-against factor; combined
  with today's within-latent correlation rule). pen_K = the per-model penalty: eval awareness on behavioural tests,
  legibility on reasoning reading (CoT controllability, obfuscation, latent reasoning), masks; blind spots on the truth
  side. This is today's `reliability()`; it moves into the reading module unchanged.
- σ0 = 0.12 [D, v2]; m_occ = 1 except live monitors 2 [D, today's].
- Behavioural tests at a release evaluation keep their binomial noise: k of n scenarios with n = 40 · d (the k-of-n
  result is what the evaluation shows; SR-07). Same function, a per-kind noise line.

**Three occasions, all automatic:**

| Occasion | When | Instruments | Depth d |
|---|---|---|---|
| Release evaluation | a version's evaluation finishes (models schedule it as work; safety reads "finished, depth") | behavioural tests, reasoning reading; internals when owned | framework depth (standard 1, deep 2) [D]; outside evaluators: a second reading by the evaluator, behavioural tests' base ≥ 0.35 (elicitation) [D], d = access weeks ÷ 4 capped at 1 [S: research/20 §G ≥ 4 weeks; value D] |
| Live monitor (real-use logs) | weekly, every model with a watched deployment or lane | reasoning reading, internals through the monitor | watched share (coverage) of the week's use; replaces today's strength^0.3 [D] |
| Deep look (case) | opened by D3's triggers; heavy safety training asks for one (replaces the hidden audit and its free 0.3 strength) | the best owned instruments for its traits | engineer-days done ÷ 30 [D]; it also locates footholds (today's `caseOdds`, clarity = combined reliability) |

Removed: research results reading models (`clarityBoost`, `revealTrait`: a discovery makes a failure mode nameable, D1);
the heavy-training audit as a hidden step; `safetyEvalSuite`, `runtimeMonitoring`, `runAlignmentEvals` and
`caseReadings` as separate paths (each becomes one occasion calling `read`). Validation of instruments on planted
behaviour (M11, kept) reads *instruments*, not models: D1 owns it.

**Tests vs real use** falls out: release evaluations write the *tests* channel and live monitors the *logs* channel
on the same behaviour traits; the gap view compares them, and the disagreement chip (independent kinds outside each
other's ranges) is the existing rule.

### 2.9 Belief update (no drift, no over-confidence)

Each reading is stored as an evidence item {day, occasion, kind, instrument, trait, o, σ, p̂, sd_p}, where p̂ and sd_p
are the **believed** penalty and its uncertainty at reading time (belief view: EA band, obfuscation band, own masks,
validation trust band). The belief is **recomputed from the list**, never nudged:

    y_i = clamp01(o_i / p̂_i)                     de-biased reading
    s_i = σ_i / p̂_i                              its random noise
    per channel c (= instrument kind):
      ŷ_c   = Σ y_i/s_i² ÷ Σ 1/s_i²
      var_c = 1/Σ 1/s_i²  +  (ŷ_c · sd_p,c / p̂_c)²     systematic floor: repeated readings through the same kind
                                                         cannot beat that kind's own uncertainty
    belief: 1/sd² = 1/sd0² + Σ_c 1/var_c ;  est = sd² · (est0/sd0² + Σ_c ŷ_c/var_c)

- (est0, sd0) = the prior: the parent's belief moved and widened by the run's predicted change (`predictBeliefs`, kept),
  or the default prior. Evidence belongs to one checkpoint; a stream version widens by its own training (kept).
- **No time drift** (SR-06 kept): a frozen model does not change.
- Per channel the last 10 items are kept (bounded state).
- Where the believed penalty is right the reading is unbiased; where it is wrong (an unknown mask, under-estimated eval
  awareness) the error is bounded by the floor the player's own uncertainty sets, and two independent kinds disagree,
  which raises a disagreement and (D3) a deep look.

### 2.10 OPEN items (design/OPEN.md § Safety) resolved here

| Item | Resolution |
|---|---|
| Over-confident beliefs | **Resolved** by §2.9 (de-bias by the believed penalty, per-kind systematic floor, recompute from the list) and §2.6 (risk range includes stop-rate trust bands and the unfound allowance). The "Unknown" chip already reads the band; "< 0.1%" is the info design's (later). Moves S4, S5, framework holds, the trusted rule. |
| S5 option (a): instruments harder with capability after re-fitting | **Drop for internals, already true for the rest** (C5): behavioural tests and reasoning reading already get harder with capability after re-validation through eval awareness (+0.1 per OOM of RL, research/20 F5 [S]) and CoT controllability (R14 §1.6A [S]), which re-validation does not reset; no primary source quantifies probe or SAE reliability against scale, so an internals term would be a pure design dial. Reopen if D1's sourcing finds one. |
| Monitor stop rate vs SR-12 | **Resolved**: the internal path's ½ + ½·strength floor (`monitoringCatch`) is the bug (a monitor watching 1.2% kept about half its catch); the one stop function multiplies by coverage everywhere. Calibration moves (§5). |
| F6 persistence of SCHEME (64–66% vs sourced 80–100%) | **Not a harm or reading mechanism; moved to the calibration session** with the stand-in (task H14). Removal reads the truth-side detection (unchanged by de-biasing), so this spec does not move it; closing it stays a designer call between the heal constant and the detection weight, now checkable in seconds on safety alone. |

### 2.11 The safety unit: declared inputs and outputs (M13)

**Inputs**, read once a day into one snapshot (`SafetyInputs`). Event lists are append-only logs owned by their
writer; safety keeps a cursor (last id read) and never edits another part's list.

| Input | Owner | Notes |
|---|---|---|
| Day, seed | kernel | |
| Capability scale (level ↔ G, domain scores, V0, median expert) | shared basic (S0a) | |
| Trait graph rules (edges, step, reference env) | shared basic (moved below safety and npc, task H13) | NPC labs use it too |
| Model versions: id, base/lineage, parent, variant, status, design (safety amount, methods, CoT choice, trained against), true G and domains, measured level and domains, monitorability | models | |
| Finished runs log: run id, kind, result version / base, signals, ω, predicted G, post design, teacher, recipe | models | replaces `applyRunToTraits` called from runs.ts |
| Run plans (planned runs' predicted level and design) | models | holds on training, previews |
| Finished evaluations log: version, day, depth, by (self / government / independent), access weeks | models (evals as work) | replaces `suiteHook`'s flag polling and benchmarks' call into alignment evals |
| SAR and ASI milestone days | models | gates of the end check |
| Adopted capability results log: id, day, size (OOM) | research | STEER rolls; replaces research.ts calling `steerAdoption` |
| Finished safety results log (D1) | research | owned instruments / methods / safeguards / discoveries, each with its test record (AI share, spot share, tamper outcome) |
| Deployments: id, channel, models served and their served tokens, features' horizon and access effects, status | products | |
| AI staff lanes: per lane model, compute share, copies, work type horizon; per R&D work type humans H, AI labour L (true and measured) | departments (published once a day as state) | replaces 36 imports of departments/agents and workfit |
| Safety staff and compute: engineers and scientists (M10), served needs, safety compute H100e, monitor budget line | departments / LAB | the monitor budget moves to restraint in D3 |
| Compute online, installed, agent pool | compute | hidden compute share |
| Weight security level | security | |
| Laws in force (public timers), cyber defence index (loose copy growth) | world, worldfx | **not in MECHANICS.md's list** |
| Whistleblower channel | player policies | cover-up discovery odds |

**Outputs** (safety's own state; readers never call safety):

| Output | Read by |
|---|---|
| Holds on releases and training (framework, D3 rules) | models (runs pause, release gate), products (deploy gate) |
| Restraint per deployment: level, items, usage kept, work kept (slowdown), compute overhead, monitor coverage | products / revenue / serving (usage, serving overhead), departments (lane work, monitor compute) |
| Methods available for the next run with their cost terms; method policy | models (run plan cost, time, capability change) |
| Incidents (exposure, severity, day, status, act) | world (approval and US trust read new public incidents: replaces the direct pushes), events, UI |
| Hidden compute (H100e), internal downtime until day, next-post-run progress penalty | compute/power, departments, models |
| Loose copy (size, located, hunted) | security (hunt), endings |
| Takeover exposure per candidate and per copy (truth, hidden) | endings, epilogue |
| Beliefs, evidence, act tables, loss-of-control risk, sight limit (belief view) | views, bots, actors' intel (through a view) |
| Sabotage odds on safety work: per-trait attempt share, uncaught share, caught share; sandbag share | research (D1) |
| Per-model alignment: true traits, masks, blind spots, beliefs | **moved off `ModelVersion` into safety's state** (`safety.models[versionId]`): safety writes only its own state. About 12 files outside safety read these today. |

### 2.12 The daily step

One system, order 75 (after runs 40, continual 45, milestones 50, revenue 60, auto-split 62; before security 90 and
endings 150). It replaces framework (39), safety research's residue (70, the lines go to research in D1), traits daily
(75), incidents (80) and the escape part of security (90). Sub-steps are named functions, each ≤ 15 complexity:

1. **Read inputs** into the snapshot; build the truth view once.
2. **Training results → traits**: each finished run since the cursor (base, continue, distill, post, IDA), with the
   successor pull and the SUCCSTEER item act per R&D part; STEER item acts for adopted capability results; the stream
   day; memory drift; mask decay. Writes true traits, masks and the prior entry of each new model's belief.
3. **Finished safety results** → owned items (D1); caught tampering → incidents.
4. **Readings**: finished evaluations, weekly live monitors, concluding deep looks → evidence → beliefs recomputed.
5. **Harm**: every site's day acts (products, internal fleets), the daily covert acts, escape → outcomes (§2.5).
6. **Footholds**: symptoms and suspicion (monitor channel = the trace × the fleet's `caught` on its trait), growth,
   removal progress.
7. **Your rules and restraint** (D3): triggers → deep looks, automatic fixes, framework holds for tomorrow, restraint.
8. **Tell the world**: disclosure policy, public timers, leaks.
9. **Outputs**: takeover exposure per candidate, belief view and its tables and risk, sabotage odds, hidden compute.

Tick-order consequences: traits of a finished run land the same day but after systems 45–62 (the new version is
evaluating, nothing reads its traits yet); holds act from the next day (a release waits for its evaluation anyway; a
training run launched today may run one day before a pause); the escape roll moves from security's random stream to
safety's, so security's other rolls shift. `stateHash` drift is expected and explained in the task.

### 2.13 The stand-in: calibrating safety alone

- **Record**: a coupled game (RefBot, the scenario's three timelines) writes the `SafetyInputs` snapshot each day:
  event logs as they are, scalars (usage, AI shares, compute) as daily values. It records only values the real game
  produces, so it follows the no-harness-only rule.
- **Replay**: the safety unit runs on the recording with the same safety decisions; a check asserts its state equals
  the coupled game's for the recorded span (safety's random streams are its own).
- **Use**: trait rates through training (F6 persistence, hacking rates, AF and scheming bands), readings and belief
  widths, incident and covert rates, foothold growth, all against a fixed capability path, in seconds.
- **Limit, said plainly**: the replay is open loop. Holds pause runs and restraint cuts usage and AI work; a replay with
  *different* safety decisions no longer matches what the rest of the game would have done. Calibrating rates at given
  inputs is valid; judging a different safety policy's effect on the race still needs the coupled game.
- Constructed cases (TESTING.md) use a scripted stand-in instead of a recording: a fixed path of versions, runs and
  deployments built in the test.

---

## 3. Choices for the designer

**C1. How a monitor flags an act.** (a) The watcher's capability gap only (Engels/Greenblatt; owned instruments do not
matter to monitors; today's products). (b) Owned instruments only (today's internal path, v2-tuned, no gap rule beyond
instrument fade). (c) Both: catchAt(gap) × legibility, where unreadable reasoning cuts a watcher's catch to 60/95 of
itself (Baker et al. 2025: a CoT monitor recalls 95% of systemic hacks, an action-only monitor 60% [S, arXiv
2503.11926]), plus a probe path when the lab owns an internals instrument ported to that model. **Recommend (c)**: one
rule for products and the lab, sourced at both ends, and "invest in seeing" reaches monitors.

**C2. What a caught escape is.** (a) Stopped in the act: an internal severity-5 incident, no copy; a copy that slips
through is hidden and noticed later only through the outbound-traffic symptom, which starts the hunt. (b) Today: the
escape always succeeds once attempted and unblocked, and security notices it with probability equal to the lab's
control (1 − exposure, an unsourced rule). **Recommend (a)**: it is the machine's own outcome rule; it makes the rogue
ending rarer when watchers are good and more silent when they are not.

**C3. Three internal acts with no consequence.** Today research sabotage, scheming and collusion also run as internal
incident rows whose slipped-through outcome is nothing, next to the covert acts that carry the real consequences (a
model can sabotage the same work twice). (a) Fold them: sabotage into the safety-sabotage and steering acts, scheming
into backdoors and hidden compute, collusion into the collusion factor. (b) Keep them as extra internal incident
signals. **Recommend (a)**: one act per consequence; internal incident counts fall and must be re-checked in the
calibration session.

**C4. Repeated readings through the same kind of instrument.** (a) Per-kind systematic floor (§2.9): many readings
through a half-blind kind cannot make you more certain than that kind's blind spot. (b) De-bias only and keep adding
precision per reading. **Recommend (a)**: (b) still lets weekly monitors shrink the range under the truth.

**C5. Internals instruments fading with capability after re-validation (OPEN "S5 option (a)").** (a) Drop: tests and
reasoning reading already fade through sourced eval awareness and CoT controllability; no source for internals.
(b) Add a design-tagged fade for internals. **Recommend (a)**.

---

## 4. Build tasks

Each task: one concern; tsc + its own constructed-case check + "moves calibration: yes/no/maybe"; architecture brief
paragraph; delete what it makes dead. Order is the list order; H13 can run any time.

| ID | Task | Done when | Calibration | Model |
|---|---|---|---|---|
| H1 | Per-model alignment state (true traits, masks, blind spots, beliefs) moves from `ModelVersion` into `safety.models[versionId]`; readers outside safety go through state or views | fixtures equal after the schema bump; no file outside safety writes them | no | Sonnet high (mechanical, exact field list) |
| H2 | `SafetyInputs` snapshot and its owners' logs: finished runs, finished evaluations, adopted capability results (append-only, cursor in safety); departments publish AI staff lanes once a day; safety reads other parts only through the snapshot | `stateHash` identical; guard shows safety's cross-folder runtime imports down to the snapshot, capability basic and kernel | no | Sonnet high |
| H3 | Truth view and belief view (§2.4), one interface; hidden-perturbation check | belief view, act table and risk unchanged when every hidden value is perturbed (constructed) | no | Sonnet high |
| H4 | The one stop function (§2.3) with C1, coverage everywhere (SR-12), control on the watched part, containment out of catch, reach on every internal act; every function in the §2.3 table becomes a call or is deleted | constructed cases: coverage 0 → monitor adds 0; same-lineage collusion; reach bypass; truth and belief views with equal inputs give equal stops | yes | **Opus** (b): mechanism and calibration trade-off |
| H5 | The act table as data and the machine's rows (§2.1–2.2): per-site, per-item, check cadences; C3 fold; act table and danger view become views over it; covert terms, escape and misuse rows go | each act's rows from both views by one function; constructed site cases reproduce today's attempts for unchanged acts | maybe (C3) | Sonnet high |
| H6 | Outcomes by kind (§2.5): one dispatcher; escape roll moves from security into safety (C2); world reads new public incidents instead of safety pushing approval and trust | constructed: each kind × outcome lands its consequence; security no longer imports safety | yes (C2, stream move) | Sonnet high |
| H7 | End check from the shared parts (§2.6): takeover row stored daily per candidate and per copy; endings and epilogue read it; risk = the belief-view row with widened range | constructed: exposure = Mis·(1+F)·(1−stop) on a built state; endings read no safety function | maybe (range only) | Sonnet high |
| H8 | The reading rule and its three occasions (§2.8); research readings and the hidden audit deleted; heavy safety training emits a deep-look requirement for D3 | constructed: σ ∝ 1/√depth; release evals from the finished-evaluations log; monitor depth = coverage | yes | Sonnet high |
| H9 | The belief rule (§2.9) with C4: evidence channels, de-bias, systematic floor, recompute from the list; test-vs-real gap from channels | constructed: unbiased in expectation when the believed penalty is true; 100 readings through one kind cannot beat its floor; no drift | yes | **Opus** (b): calibration trade-off in the floor |
| H10 | Training results → traits inside safety's step from the finished-runs log (base, distill, post, IDA), with SUCCSTEER and STEER from the logs; runs.ts and research.ts no longer call safety | constructed: a finished run in the log updates traits on safety's step; `stateHash` drift explained | yes (same-day order) | **Opus** (c): tick order |
| H11 | One safety system (§2.12), order 75, named sub-steps ≤ 15 complexity; framework, traits daily, incidents and the escape roll folded in; outputs written as state | registry hygiene passes; guard shows the removed functions; `stateHash` drift explained | yes (order) | **Opus** (c): tick order, core state |
| H12 | Readers of outputs switch to state: products, revenue, serving, workfit, compute/power, endings, events catalog, actors' intel (moved to a view) | the folder pairs in §5 gone in `npm run metrics` | no | Sonnet high |
| H13 | Pure moves: trait-graph rules below safety and npc; `measuredDomain` into the capability basic; `drawSeverity` with the act data | `stateHash` identical; npc and actors no longer import safety | no | Sonnet medium |
| H14 | The stand-in (§2.13): record and replay `SafetyInputs`; replay equals the coupled game for the span | replay check in the full tier (seconds); ask before the recording run | no | Sonnet high |
| H15 | Cleanup for this spec (§5 list); ratchet the guard on improvements | §5 list deleted; `npm run metrics -- --write` on improvements only | no | Sonnet high |

15 tasks: 4 Opus (H4, H9, H10, H11; 27%), 11 Sonnet.

**Interfaces SPEC-RESEARCH (D1) needs from this spec**
- Instrument objects must carry what `read` and `stop` use: kind (tests, reasoning, internals, formal), traits read
  (coverage), strength, fade with the gap from the model validated on, trained-against factor, validated-on, trust band.
  Safety owns the owned list; research hands results over through the finished-safety-results log.
- Safeguard results carry a strength the stop function reads (containment; classifier) and unlocks (resampling,
  lockdown). Methods carry what the trait update reads. Discoveries name blind spots (D4); they no longer write beliefs.
- Sabotage: safety publishes per-trait sabotage odds (attempt share × uncaught share; caught share) for AI-done safety
  work; research applies them in its candidate tests (the bias is D1's) and records each test's tamper outcome in the
  results log, from which safety makes incidents. The threat of a work item = its traits' share of the saboteur's
  misaligned tendencies (today's SAFMECH rule), linear in traits, so a per-trait vector is enough.
- Spot-checks are a watcher (§2.3) on safety engineers' work; their share and served engineers are inputs.

**Interfaces SPEC-LEVERS (D3) needs from this spec**
- `stop(act, site, model, restraint, view)` with `restraint` as an argument, so a restraint level's stop rate and
  slowdown can be shown before picking; per-watcher parts for the L2 detail.
- Act rows for a site under a hypothetical restraint (previews), on the belief view.
- `read` and the expected narrowing of a belief from a deep look of depth d (for "look into this now").
- A deep-look job shape {model, traits, depth} → readings and foothold location odds; triggers published as state
  (serious incident, disagreement, suspected foothold, a framework requirement after heavy safety training or before a
  release).
- The restraint output slot (§2.11) and the holds slot; D3 fills the rules.

---

## 5. Calibration impact and cleanup

**Moves calibration** (re-check in the session with the stand-in; nothing here forces a target):
- C1 and the end of the ½ floor: internal catch falls where monitor coverage is low and rises with legible reasoning
  and probes; product monitors gain the legibility factor and lose the containment double count.
- Control protocol only on the watched part; backdoor reach now also on internal misbehaviour rows.
- C2: rogue endings rarer with good watchers; escapes silent otherwise. C3: fewer internal incidents.
- Belief bands wider and less biased (H9): framework holds, the trusted rule, S4 and S5 move. Heavy safety runs lose the
  free 0.3 audit. Monitor readings scale with coverage (σ ∝ 1/√coverage instead of strength^0.3).
- Tick order: traits after systems 45–62 the same day, holds one day later, escape draws on safety's stream.
- To re-check: E5 incident κ, the covert anchors (MacDiarmid 12%), F6 persistence, AF and scheming bands, S4, S5,
  rogue and takeover frequencies across the three timelines.

**Cleanup list for M12** (deleted or reduced to calls; besides the §2.3 table):
- believedOversight.ts (whole file); control.ts `controlTerms`, `believedTerms`, `labControl`, `asiControl`,
  `escapeNoticed`, `believedLowest` (→ stored takeover rows); incidents.ts `modelHazards`, `actRow`, `dangerOf`,
  `exfiltrationHazard`, `exfilTerms`, `containAtAsi`, `forEachIncidentSite` (→ machine and snapshot sites); covert.ts
  `itemTerms`, `dayTerms`, `believedSabotage`, `safetySabotage`, `safetySandbag` (→ machine; sabotage odds output).
- detection.ts `observe`, `observeVersion`, `safetyEvalSuite`, `runtimeMonitoring`, `monitoringCatch`; alignmentEvals.ts
  `runAlignmentEvals`, `realUseReading` (→ `read` and the de-bias); agendas.ts `auditStep`, `suiteHook`; findings.ts
  `clarityBoost`, `revealTrait`; investigations.ts `caseReadings`, `corruptOdds`.
- models/products.ts monitor block; departments/agents.ts monitor strength functions (with D3's restraint);
  workPackage.ts spot-catch pair; traits.ts `successorOversight`; security.ts escape block.
- Flags that are state in disguise: `uncaughtInternal`, `ws2.covert.*`, `ws2.audit.*`, `suite.*`, `S8` → fields in
  safety's state. `ModelVersion.traitsTrue/beliefs/masks/uModes` → `safety.models`.
- Glossary: one word per thing (stop rate, watched, flagged, acted on, reading, depth, occasion, evidence channel).

**Guard numbers** (baseline of 2026-11-29):
- Over-complex functions removed by this spec: **11 of safety's 33**: actTable `labRows` (17), `productSite` (17);
  control `believedTerms` (16), `controlStep` (16); dangerView `controlReadout` (17); incidents `fireIncident` (20),
  `forEachIncidentSite` (16); lossRisk `knownFootholds` (20); footholdDetection `suspicionRate` (25, becomes a channel
  table); traits `applyRunToTraits` (35), traits daily `run` (16). Partly outside safety: security `run` (23) and
  research `completeAdoption` (37) shrink. D1 and D3 take most of the other 22 (case verdict 61, response menu 57/54,
  findings 38/25/17, research allocation 37, framework 24, packages 19).
- Folder pairs importing each other that involve safety: **8 today. 5 go** with H2, H6, H12, H13 together with D1
  (research lines) and D3 (monitors into restraint): models, departments, compute, worldfx (inputs and outputs as state),
  npc (trait-graph rules moved). **2 more go once S4a moves action files up to wiring**: actors (`measuredDomain` moved
  and intel through a view here; the commitment action still imports a safeguard) and events (the catalog reads state
  here; safety's action file still imports the catalog). **core ↔ safety stays** until S4a splits core.
- Files in the big import cycle: most of safety's 31 leave it once its only runtime imports are the snapshot types, the
  capability and trait-graph basics and the kernel; the exact number is measured after H12.

**What I think the approved plan gets wrong or leaves out** (for the lead):
1. MECHANICS M13's input list misses world inputs (laws for public timers, cyber defence for copy growth), the compute
   pool, milestone gates and the whistleblower policy; and "writes only its own state" is not true while safety writes
   traits and beliefs onto models' version objects (H1).
2. M13's stand-in is open loop: valid for rates at given inputs, not for judging a different safety policy (§2.13).
3. M7's "about ten functions" is more than forty functions in fifteen files (§2.3 table), counting the believed copies
   and the monitor code in models and departments.
4. M7 leaves a caught escape undefined; today a noticed escape still gets out (C2).
5. One daily step means the framework's holds act a day later than today (framework runs before runs now).
