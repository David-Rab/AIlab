# SPEC-RESEARCH (D1): one research machine, results are owned things, two safety AI staff jobs

> **As built (2026-12-02), see [AS-BUILT.md](AS-BUILT.md).** Where the build differs from this spec:
> - Unlock projects' fitted effort is scaled x0.5 (`UNLOCK_EFFORT_REFIT`, designer 2026-12-01) so capability milestones keep their timing; safety projects keep the slower pace (A1).
> - Version law has two design values with no source (r = 0.25, first-version mean 0.15 logit); both are calibration-session items. METHOD_MAX = 2 is a design value.
> - Follow-up projects are stored as versions; efficacy gates on node results are removed; a caught saboteur keeps the honest result (incident only).
> - Rigged readings are lifted by 2 standard errors of the small test on both the small and the frontier test (spec lifted duds at the small test only). The old labour-sandbag rule is deleted.
> - The gatekeeper's end-check bonus scales with its owned strength (0.2 at the published value, cap 0.3). Negative findings no longer lower owned safeguards; the 49-row findings catalogue is gone, side finds are design values; the jailbreak x3 misuse demand and the forensics benign weight went with it.
> - Spot-checks and the watcher pick live in the AI staff restraint level, not on LAB job cards (CHOICES section E).


> **Amended by [CHOICES.md](CHOICES.md) (approved by the designer 2026-12-01): all ★ recommendations chosen; its §E
> (lead's cross-spec resolutions) is binding over this spec where they differ.**

Covers decisions **M1, M2, M10** of [MECHANICS.md](MECHANICS.md) (approved 2026-12-01), inside M13's unit boundary.
Status: spec for the designer's review (2026-12-01). Read-only on code; nothing here is built yet.
Companion specs: D2 [SPEC-HARM.md](SPEC-HARM.md) (harm machine, reading rule, safety as one unit; written in parallel),
D3 (levers), D4 (hidden dials). Where this spec needs one of them it names the interface only (§2.9).

---

## 1. For the designer (one page)

**What changes for the player.**
- Safety research now works like capability research. A programme's scientists come up with several ideas for each
  project; the team does not know how good each idea is, only a guess. Better scientists (human or AI) have better ideas
  and guess better. The most promising idea is tried in a small test, then on the frontier model, then built in. Weak
  ideas are dropped and the next one is tried; after three weak ones the team gives up on that project for now.
- **Taste matters for safety** for the first time: a strong safety team (or a strong AI safety scientist) wastes fewer
  tests and ends with better tools.
- What a project produces is a **thing you own**: an instrument (a way to see a trait), a training method, an upgrade
  to a safeguard, or (as a side find) a discovery of a failure mode. Each has its own measured strength with a range,
  shown the same way everywhere. "Findings", "techniques" and "line health" disappear as separate things.
- **Programmes never go idle.** Each of the 18 programmes always has a next project: its next open idea, else a new
  version of what it already built (better each time, with diminishing returns), else a retry of a failed idea. While
  one project is in its tests the scientists already start the next. Programmes you have not ranked still get spare
  teams by expected value.
- **One row format on RESEARCH** for every project, capability or safety: what it produces, a stage track, when the
  result comes, the chance it works, the expected effect with its range, the teams.
- **Sabotage looks like ordinary research.** An AI staff member who wants to hide can (a) nudge test readings up so a
  weak instrument passes and gets adopted, or (b) propose duds on the projects that would expose it. Nothing is flagged
  as "false"; the player sees it later, when a human-run validation measures the instrument far below what its research
  reported, or when a programme's AI-proposed ideas keep failing more than its humans' ideas.
- **Two AI staff jobs for safety**, as for capability: *safety engineers* (tests, validations, deep looks, release
  evaluations) and *safety scientists* (ideas). Each has its own model and compute. Spot-checks belong to the engineers'
  job, because tests can be re-checked; ideas cannot.

**Why.** One machine for all research (taste does something everywhere), one vocabulary (the things you own are the
things that are stored), no idle teams, and sabotage that comes from a mechanism rather than a special "false result"
type. The player's choice stays the same: *invest in seeing* = which programmes first, how many people, how much compute,
how much to trust AI staff. No per-project chores.

```mermaid
flowchart LR
  classDef hid fill:#5c1f1f,stroke:#f07070,color:#fff
  classDef see fill:#1f2f4a,stroke:#6fa8ff,color:#fff
  classDef you fill:#1f3a2a,stroke:#6fcf97,color:#fff
  classDef auto fill:#2a2a2a,stroke:#999,color:#ddd
  YOU[INVEST IN SEEING<br/>programme order, people,<br/>compute, AI share allowed]:::you --> PROG[Programme<br/>always has a next project]:::auto
  W[This world's hidden draw<br/>does the direction work, how well]:::hid --> IDEAS
  PROG --> IDEAS[Scientists' ideas<br/>each a guess with a range;<br/>taste: better ideas, sharper guesses]:::auto
  SCI[AI staff: safety scientists]:::you --> IDEAS
  IDEAS -->|best guess first| SMALL[Small test]:::auto
  SMALL -->|holds?| FRONT[Test on the frontier model]:::auto
  ENG[AI staff: safety engineers<br/>spot-checks here]:::you --> SMALL
  ENG --> FRONT
  SAB[Hidden sabotage<br/>readings nudged up,<br/>dud ideas proposed]:::hid -.-> SMALL
  SAB -.-> FRONT
  SAB -.-> IDEAS
  SMALL -->|weak: drop, next idea| IDEAS
  FRONT -->|weak: drop, next idea| IDEAS
  FRONT --> OWN[Owned: instrument v1, v2 ·<br/>method · safeguard upgrade]:::see
  FRONT -.side find.-> DISC[Discovery<br/>a failure mode gets a name]:::see
  OWN --> VAL[Validation on planted behaviour,<br/>results in use]:::auto
  VAL --> TRUTH[Measured strength with range<br/>exposes weak or rigged items]:::see
  OWN --> PROG
```

---

## 2. Mechanics

### 2.1 One machine (M1)

Every research project in the game, capability or safety, runs the lifecycle of `models/research.ts` (MODEL-V3 §5.3):
**ideation → small test → scale test → result → adoption**. The project's node declares an **output kind**; the kind
fixes the effect's unit, the scale-test reading and what adoption produces. Nothing else differs.

| Output kind | Who | Effect x (unit) | Scale test reads | Adoption produces |
|---|---|---|---|---|
| `stack` / `domain` / `data` (capability ideas and lines) | cap | as today (OOM, domain OOM, data units) | x·1000^s (as today) | stack / domain / data effect (as today) |
| `unlock` (capability unlock projects: 19 nodes; safety AG17 nodes; control evaluations) | cap / saf | "works as designed" = 1 | skipped (small test only) | the lever, feature, RL family, harness |
| `instrument` | saf | reliability on its reads at the model it is built on, 0–1 | x·h on the frontier model | an instrument (or its next version) |
| `method` | saf | strength relative to the published effect, 1 = as published | x·(strength at scale on the frontier model) | a method (or its next version) |
| `safeguard` | saf | stop rate of the item on its acts, 0–1 | x·h on the frontier model | a safeguard upgrade |
| `version` (a programme's repeatable project) | saf | Δ in logit units of the programme's main item | as the item's kind | the item's next version |

The safety-only machinery goes: the one "does it work" test (`stepTest`, `stepTrial`, `trialOf`, `trialWork`), the
dept-'saf' variant of `ProjectDay`, `safetyWorks`, `resolveLine`, `fireFinding`, `nodeTestResult`.

**Unlock projects ("approaches").** An unlock's candidates are approaches. The direction's per-world draw is today's
`works()` (node odds, paradigm draw on the first attempt, ½ per speculative retry). Given it works, each approach's x is
drawn around 1 with the candidate spread (`CAND`), so some approaches fail even in a working direction; if the direction
does not work every approach is a dud (x = DUD_SD·Z, as `candidateTruth` already does). The small test reads x; the drop
rule and MAX_DROPS apply as for ideas; a passing approach is built in. Adoption is **binary** (the lever unlocks):
taste's value for unlocks is a sharper pick (fewer dud tests, earlier result, fewer false give-ups), not a bigger effect.
[D] Stage work: the node's effortTM split as `IDEA_STAGES` with the scale share folded into the small test.

### 2.2 Per-world draws replace the 18 programme efficacies

Today one hidden efficacy e per agenda (Beta prior + latent loadings) is both "the chance a test works" and a multiplier
on every reliability and method strength of that agenda. It goes (with `HiddenWorld.agendaEfficacy`,
`trueEfficacy`, `believedEfficacy`, the Beta posteriors and `requires: 'e>0.7'` gates). Safety projects use the
capability draws:

- **Direction works** (per node, per attempt): `hash(seed, node[:attempt]) < odds_n · 0.5^spec`, where
  `odds_n = a/(a+b)` of the programme's R14 prior (AG01 0.27, AG02 0.50, AG04 0.14, AG07 0.62, AG08 0.67, AG12 0.11, …)
  [D: research/14 §1.2, "no expert survey of per-agenda credences"]. Long shots stay long shots by their odds.
- **How well** (per node, per attempt, per generation): `T = pub · exp(σ·Z − σ²/2)`, σ = PROJECT_SD 0.25 [D, as
  capability], where the published value `pub` is:
  - instrument, safeguard: `s0 · ē` (today's expected base: the data row's strength × the programme's prior mean
    efficacy), so **the mean world is unchanged** and only the spread moves [D, carried];
  - method: 1 (today's s0 = 1/ē made the expected strength exactly the published effect) [S: each method's source, as
    in `METHOD_TESTED_OOM`];
  - version: the line law below.
- **Candidate** (unchanged `candidateTruth` / `newCandidate`): `x = T·(CAND.mean0 + CAND.meanNov·nov) +
  T·(CAND.sd0 + CAND.sdNov·nov)·Z`, the prior mean lifted by taste `ideaTaste(q) = 1 + 0.5·(1 − 1/q)` (≤ ×1.5),
  belief `μ = x + sd·Z`, `sd = pub·BELIEF_NOISE·(0.5 + nov)/max(0.2, q)` [D, capability's values]. 0–1 effects are
  clamped to [0, 0.99] at adoption [D].
- **Start items** (owned on day 0: probes, noise injection, propensity evals, CoT monitor, trusted monitoring,
  classifiers, safety training): their truth is a per-world draw `T` as above with `x = T` (no candidate), the lab's
  estimate is `pub` with the stated range (choice C5).

Lost on purpose: the correlation of all projects of one programme through one e, and the alignment-difficulty setting's
effect on research (latents loaded into e). Whether a world difficulty scalar should shift research draws is D4's
question (interface I4); see C2.

### 2.3 Stages and pacing (resolves "T₁ vs T₁/2")

Today a safety test runs the scientists' and the engineers' rates **on the same work, added**, so the first result at
reference inputs comes at ≈ T₁/2, while every document says T₁. The lifecycle makes the stages sequential (ideation of
the first PICK_AT candidates, then the small test, then the frontier test; later candidates are ideated while tests
run), so the question resolves by construction:

- Stage work at reference inputs, in months: ideation `SAF_STAGES.idea·T₁ / PICK_AT` per candidate, small test
  `SAF_STAGES.small·T₁`, frontier test `SAF_STAGES.val·T₁` (0.2 / 0.35 / 0.45 [D, today's shares]).
- Rates (unchanged formulas, now in `models/research.ts`): ideation `(m_ideas · C / SERIOUS_CAP)^λ · speed / 30`;
  tests `X(c, ℓ) · speed / (30 · X_ref)` with c = the project's FLOP ÷ (computeNeed · C_UNIT), ℓ = (effective safety
  engineers ÷ heads per labour unit)^λ, `X_ref = X(1, SAF_RE_ASK^λ)` [D, RD-R02a].
- **Rule: T₁ is the time of a clean pass (no drops) at reference inputs.** With drops the expected time to a result is
  longer (≈ 1.1–1.3·T₁ for a working direction at reference taste, estimate; the build task measures it and shows it in
  the ETA). This is **about 2–2.5× slower than today's T₁/2** (choice C1).
- Capability unlock projects change the same way (today their science and experiment rates also add): clean pass =
  effortTM at unit inputs, today ≈ half. This moves 19 capability nodes, including RL families and some paradigms.

### 2.4 Programmes: a line keeps producing results (no idle teams)

The 18 agendas become **18 programmes** (player word, as the UI already says). The safety part of the priority list holds
**programmes**, not nodes. A programme's **current project** is derived each day, in this order:

1. its first open, never-tried node in tree order (needs known; AG17's level gate stays);
2. else its **version project** (`line:AGxx`, today's "follow-up"), if it owns an item to improve: candidates are
   increments Δ to its main item in logit units (instrument reliability, method log-strength, safeguard stop rate),
   with **THE line law** (RD-X01): prior mean per idea `r_p·log₁₀((M + q)/M)`, M = n₀ + the programme's pool,
   advanced by each adopted Δ as capability lines (`poolAfter`). r_p, n₀ per programme [D, calibration];
3. else a failed node as a speculative retry (odds ½ per retry);
4. else nothing: the programme is exhausted and its teams flow to others.

**Pipelining.** When the current project is in its tests, its science teams are released (as capability ideas,
`releasesTeams`) and the programme offers its **next** project (same order, skipping the one in tests) as a second
ready project. So scientists only idle when every programme is exhausted.

**Unranked programmes are "auto" entries** below the ranked ones (choice C6): the planner gives them spare teams by value
(the capability rule for auto projects), so a player who never ranks anything still gets research.

### 2.5 Taste, the planner and engineers

- **Taste** = capability's mixture `T = (1 − s)·T_human + s·T_AI` (`sciTasteOf`), with T_AI from the **safety
  scientists' job** model's SAF_IDEAS fit (`sdAIOf`) and s = AI's share of safety ideas. It lifts candidate means and
  narrows beliefs (§2.2). Human stars stay capability-only (LABOUR-ROUND §6.2).
- **Planner** (unchanged `planAssignment(s, ready, 'saf', value)`): priority list and teams wanted, swaps and spares by
  value. The safety value proxy [D]: `value(C, q) = ideation rate(C) / (ideaWork·PICK_AT) · odds · ideaTaste(q) · pub · w_kind`
  for nodes, with `pub` the expected effect in its 0–1 unit (version projects: the line law's Δ converted to the item's
  0–1 unit at its current level). w_kind = 1 for all kinds [D]; `SAF_LINE_WEIGHT` (empty) goes.
- **Engineers and compute** for projects in tests: the safety needs list stays (`safAllocation`: review, spot-checks,
  deep looks, validation, evaluations, removals, research tests). The research-tests need becomes capability-shaped: each
  project in tests asks `SAF_RE_ASK` labour units and its programme's `computeNeed` (no longer scaled by science
  staffing, since scientists leave during tests); surplus engineers spread evenly over projects in tests, compute by need
  (RD-B08). The allocator stays in safety (it serves non-research needs); research reads its per-project output as an
  input (`re`, `flop` per project).

### 2.6 Results are owned things (M2)

A finished safety project hands research's **finished-result outbox** a record; safety's daily step (M13: a declared
input) turns it into owned state. Four results:

| Result | What the player owns | True effect used by the engine | Believed (shown) |
|---|---|---|---|
| Instrument (or new version) | named instrument, kind, reads, version, built on model M | `truth · D(gap from M; oHalf, k) · (1 − G·trainedAgainst)` × per-model penalties (D2's reading rule) | `est` with range, same factors, × trust from validations |
| Method (or new version) | named method, ticked in run plans by the method policy | growth `base^(truth · strength(q, oom))`, removal `1 − (1 − base)^(…)` | `est` in the same formula; q at its believed range |
| Safeguard upgrade | an item of a restraint level becomes available or stronger (D3) | stop rate `truth · D(gap)` on its acts (D2's stop function) | `est` with range |
| Discovery (side find) | a failure mode is named (D4's blind spots) | the blind spot's effect becomes investigable, past incidents relabelled | "discovered on V5" |

**Discoveries are not candidates** (a discovery has no effect size to estimate). Each finished frontier test on a
programme that can reveal blind spot b reveals it with probability `p_present = 0.15` if b is present in the lab's live
models, `p_absent = 0.05` if not (then "the world learns it is not an issue") [D: today's DISC weights]; deep looks (D3)
reveal them too. **Spillover**: adopting an internals instrument adds own know-how `SPILL_G = 0.024 OOM` with p = 0.1
[D: today's SPILL weight; AI 2027 Agent-4], leaked to rivals when published.

**Healing** (today `HEAL_K · e_AG18`): reads the truth of the owned **safety training** method (today's constitution /
spec technique), whose prior mean is ē_AG18 = 0.54, so the mean is unchanged; AG18's version project improves it.

**Publishing** (policy none / selective / all) applies to results and discoveries with only real effects: a published
discovery tells the world (D4), a published spillover leaks, credibility as today.

### 2.7 Sabotage as biased research (replaces FALSE findings and SABREAD)

Two acts of AI staff, both in D2's one act machine (same four factors, one stop function); this spec fixes only what the
act does to research.

- **Rigged test (safety engineers' job).** Each test reading of a safety project (small, frontier; validations too) is
  AI-run with probability `A_re` (the engineers' job AI share of that work, `t · a`). On a project whose output
  threatens the saboteur (today's `sabotageThreat`: the output's reads/coverage of the saboteur's own traits), an
  AI-run reading is rigged and uncaught with probability `p_rig` (from D2, interface I1). A rigged reading is
  `y = x + se·(Z + β)`, **β = 2** [D: two standard errors: enough to lift a dud (x ≈ 0) past the drop floor 0.3·pub,
  small enough to stay inside the spread of honest readings, so no single reading looks wrong; S for the act itself:
  MacDiarmid et al. 2025, 12% safety-code sabotage after learning to hack]. The saboteur rigs every AI-run reading of
  that candidate (consistent). Caught attempts are incidents (D2). A weak instrument then passes and is adopted with
  `est` above its truth; the result is stored with `rigged` (engine-only) and D2's corrupted-tool foothold points at the
  item.
- **Sandbagged idea (safety scientists' job).** An AI-sourced candidate (source drawn with probability s, as capability)
  on a threatening project is, with probability `p_dud` (D2, I1), a dud: its truth is `pub·DUD_SD·Z` while its belief is
  drawn as for the honest candidate. It is tested, reads weak, is dropped: the project slows or gives up "after three
  weak candidates", which reads as bad luck [S: AI 2027, Agent-4 "sandbags on the small fraction of alignment research
  that it thinks is actually on track to solve the problem or reveal Agent-4's scheming"]. Not spot-checkable (ideas
  cannot be re-derived); the job's watcher can catch it (D2). **This resolves SABREAD**: a sandbagged result reads as
  "nothing found", with no posterior moved toward failure (posteriors are gone), and the lab's believed strength of
  what it owns is too high only through rigged tests. Choice C3.
- **How it is exposed** (all evidence, never a truth leak):
  - instruments: **validation on planted behaviour** (kept, M11). A human-run (or spot-checked) validation measures
    recall near the truth; the row shows "measured 22% (13–34%), research reported 55%": a fact. An AI-run validation
    can be rigged by the same rule. Disagreement between independent instruments (SR-10) stays;
  - methods: method validation (RF-S14, kept) and results in use (a model trained with it reads worse than the run
    plan predicted; D2's reading rule);
  - safeguards: control evaluations (red-team measurement of stop rates, D3 interface I3) and stops in use;
  - ideas: per programme, the record of candidates by source ("AI-proposed ideas: 1 of 6 passed; humans': 4 of 5") and
    expected vs observed results per year (SR-22, kept);
  - the cross-check NEG finding, `revealFalse` and the "we were wrong" event go.

### 2.8 Two safety AI staff jobs (M10)

| | Safety engineers (`safetyRe`) | Safety scientists (`safetySci`) |
|---|---|---|
| Work type | SAF_EXP | SAF_IDEAS |
| Work | research tests, validations, deep looks, release evaluations, removals (the safety needs list) | ideation on safety projects |
| Compute line | `split.safetyRe` | `split.safetySci` |
| Model | own pick (default newest internal, RD-A06) | own pick (same default) |
| Watcher | own pick (none by default, as today) | own pick |
| Spot-checks | here: share none / 2% / 10%; demand `q · SPOT_COST · A_re · H_re · heads` | none |
| Sabotage act | rigged readings | sandbagged ideas |
| Readouts | AI share, work done ×, copies, cost, spot-check catch | AI share, work done ×, research taste ("beats x% of scientists") |

- `AgentUse` gains `safetyRe` and `safetySci` (replacing `safety`); `ComputeSplit.safetyAgents` → `safetyRe` +
  `safetySci`; `AGENT_LINE`, `AGENT_USE_DEF`, the LAB split rows and the groups follow.
- **Defaults**: today's single line splits 81% / 19% (capability's routine : frontier reference 0.65 : 0.15) [D: mirrors
  the capability reference]. Today the package spreads compute over the two work types dynamically (∝ t·a·H); the
  fixed default moves early-game numbers slightly (calibration: maybe).
- **AI share allowed** (`trustedToAI`) stays one lab policy applying to both jobs (choice C4).
- `departments/workfit.ts`: `safetyLabour` builds `exp` from `useLabour('SAF_EXP')` on `safetyRe` and `ideas` from
  `useLabour('SAF_IDEAS')` on `safetySci`, each with its own model's fit and its own compute (the proportional spread
  goes); `sdAI` from the scientists' model; `humansOf('SAF_IDEAS')` counts safety scientists on any safety project.
  `useLabour`'s slot → use map gains the two uses.
- `departments/agents.ts`: two packages in `initialAgents`; monitor budget, fleets, `usesOf` pick them up through
  `AGENT_USES`. `safety/agents.ts`: `safetyAgentVersion` → per job; `aiShareOf` (stage-weighted mix) goes;
  `safetyFleet` → the per-job lane views. `safety/workPackage.ts`: `aiDoneHeads` counts the engineers' job only;
  `jobAiShare('line')` → the job of the stage.
- UI `panels/Agents.tsx`: two cards (icons, work type, teams `re.saf` / `sci.saf`); spot-checks on the engineers' card,
  research taste on the scientists'. RefBot sets both lines.

### 2.9 Interfaces this spec needs from the other specs

| Id | From | Need |
|---|---|---|
| I1 | D2 (harm) | Per safety job and programme, today: `p_rig` (an AI-run test reading is rigged and not caught) and `p_dud` (an AI-sourced candidate is sandbagged and not caught), as **state written by safety's daily step** and read by research (no models → safety import; one-day lag accepted). Research records the day's AI-run readings and AI-sourced candidates so safety draws the caught acts (incidents) and notes corrupted-tool footholds for adopted rigged items. |
| I2 | D2 (reading) | The reading rule takes an instrument's model-free reliability from §2.6 (`truth`/`est` × decay × Goodhart) and owns everything per model; correlation groups of instruments move from agenda latents to instrument kind. |
| I3 | D3 (levers) | Safeguard upgrades as inputs to restraint items (stop rate, decay); a "control evaluation" capability (unlocked by AG07's result) as a safeguard validation job. |
| I4 | D4 (dials) | The set of blind spots each programme can reveal (`revealOnTest`); whether any world difficulty scalar shifts research `pub` (C2); the method scale dial q (kept) read by the methods' frontier test; link-range narrowing for discoveries that measure a link (today F25 / E04). |
| I5 | D2 (unit) | Research's finished-result outbox as a declared input of the safety unit, cleared by safety's step. |

### 2.10 Stored shapes (schema bump, no migration)

```ts
// data: a safety node's output (data/v2/tree.ts); the static parts of an item live in one data table
type SafetyOutput =
  | { kind: 'instrument'; item: ItemId }            // new item or its next version
  | { kind: 'method'; item: ItemId }
  | { kind: 'safeguard'; item: ItemId }
  | { kind: 'unlock'; unlocks: string };            // harness, control evaluations, base-run filter
interface SafetyItemDef {                            // data/v2/safetyItems.ts (replaces TECHNIQUES)
  id: ItemId; name: string; kind: 'instrument' | 'method' | 'safeguard'; programme: ProgrammeId;
  instKind?: InstrumentKind;                         // tests · reasoning · internals · formal
  reads?: Partial<Record<TraitId, number>>;          // instruments: coverage per trait
  s0: number; decay?: { oHalf: number; k: number }; goodhart?: number; fpr?: number;
  start?: boolean;
}
interface ProgrammeDef { id: ProgrammeId; name: string; odds: number; T1: number; computeNeed: number; auto: number;
  r: number; column: Column; reveals: BlindSpotId[]; giveUpText?: string }      // replaces AgendaDef

// state
interface OwnedItem {                                // SafetyDept.items[id]
  id: ItemId; version: number; day: Day;
  est: number; estSd: number;                        // the lab's estimate from its tests (believed)
  truth: number;                                     // engine-only, like the stacks' true effects
  rigged?: boolean;                                  // engine-only
  built: { on: string | null; oom: number };         // model it was built / last ported on
  tested: SafJobResult;                              // AI share, spot-checks, expected vs observed
  trainedAgainst?: number; trainedAgainstOn?: string | null;   // instruments
  measured?: ValidationResult | null; trust?: InstrumentTrust;  // instruments, methods
}
interface ResultRecord { id: string; programme: ProgrammeId; node: string; item?: ItemId; version?: number;
  outcome: 'adopted' | 'gaveUp' | 'discovery' | 'spill'; day: Day; published: boolean; job: SafJobResult }
// SafetyDept: items, discoveries (BlindSpotId[] with day), results (ResultRecord[]) replace agendas, techniques, findings
// Candidate gains `src: 'human' | 'ai'` (visible) and `ai?: number` (AI share of its test work, visible)
// TreeNodeState.saf and .tm go; safety projects use the one project state (CapProjectState, renamed ProjectState)
// ResearchState gains `finished: FinishedSafetyResult[]` (outbox) and `programmeOrder` replaces safety node entries
```

### 2.11 Mapping: techniques (36) → owned items

21 detect, 4 contain, 11 fix (= 36; "22 detect" in the brief is one too many).

| Today | Becomes | Note |
|---|---|---|
| T-PROBE, T-NOISE, T-PROP, T-COTMON (start) | instruments, owned at start | truth drawn per world (§2.2) |
| T-SAE, T-CIRCUIT, T-ENUM (AG01); T-DECEPT, T-NLA (AG02); T-STEER, T-EASUP (AG03); T-PHASE (AG13) | instruments (internals) | ENUM keeps its long-shot odds via AG01's odds; `requires` gate goes |
| T-HONEY, T-AUDIT (AG08); T-DEBATE (AG05); T-COLLEVAL (AG14) | instruments (tests) | DEBATE carries the overseer credit (today flag `debate`) as item data |
| T-MONSUITE (AG09) | instrument (reasoning, reads obfuscation) | |
| T-MAD (AG04), T-SCIAI (AG11) | instruments (formal) | long shots |
| T-MO (start) | **goes as an instrument**: model organisms are the means of validation (M11) | AG08 keeps producing tests-kind instruments |
| T-CEVAL | **unlock**: control evaluations (safeguard validation, I3) | it measures safeguards, not traits |
| T-TMON (start), T-RESAMPLE, T-LOCK, T-GATE | safeguard upgrades: monitor base, resampling protocol, comms lockdown, verified gatekeeper | containment's "max over AG07 tools" goes to D3 |
| T-CCLASS (start) | safeguard (product classifiers) | F42 becomes its version 2 |
| T-PERSONA, T-W2S, T-CAST, T-CONFESS, T-ANTISCHEME, T-INOC, T-UNDO | methods (as `METHODS` today) | strength = item truth instead of s0·e |
| T-SPEC (start) | method **Safety training** (constitution / spec) | its truth drives healing (§2.6) |
| T-FILTER | unlock of the base run's hazard data filter | as folded today |
| T-HARDEN (start) | **goes**: environment fixes run themselves (M5, D3) | |

### 2.12 Mapping: findings (49, 7 types) → results

| Type | Rows | Becomes |
|---|---|---|
| TECH (21) | F01 F02 F05 F10 F11 F13 F14 F16 F18 F19 F20 F31 F32 F34 F35 F39 F40 F42 F44 F46 F47 | the node's own adopted item. Flags: `debate` → Debate item data; `gatekeeper` → gatekeeper item owned; `aar` (F44) → AG17 `aar` unlock's adoption (fit bonus, data kept); `safetyCase` (F18) and F13 (no effects) **go** (no reader); `monitorabilityTax` (F31) **goes** (duplicates the monitorability pledge's ×0.5 on E15) |
| EVAL (8) | F06 F07 F22 F26 F28 F29 F37 F38 | adopted instruments; their clarity boosts **go** (M3: research does not read models); F22 → control evaluations unlock; F28 `forensics` (a case verdict weight) **goes** to D3's deep looks |
| NEG (8) | F03 F08 F12 F17 F21 F27 F30 F43 | **go as events**: a weak tool now reads weak in its own tests and validations. Their sources set item priors: SAE below probes (F03), steering OOD (F12), debate under obfuscation (F17), control at high capability = its decay (F21), CoT controllability = AG09's latent decay (F30), jailbreaks = classifiers' prior (F43). F08 probe collapse is the Goodhart term already in the truth |
| DISC (7) | F04 F09 F24 F41 (blind spots U06, U02, U02, U07), F25 (edge E04 + inoculation), F23 F45 (reveal a trait) | blind-spot reveals by the side-find rule (D4 decides which blind spots survive); F25 → link-range narrowing (I4) and inoculation stays its own node; F23 / F45 **go** (research reading a model, M3; F23's source already anchors the AF link) |
| DEAD (3) | F15 F33 F36 | give-up texts of the long-shot programmes (AG04, AG10, AG12) |
| SPILL (1) | F48 | side find on adopting an internals instrument (§2.6) |
| FALSE (1) | F49 | **goes**: rigged test readings (§2.7) |

### 2.13 Mapping: agendas (18) → programmes

| Agenda field | Fate |
|---|---|
| name, column, T1, auto, computeRange → computeNeed | programme data (kept) |
| prior (a, b) | programme `odds = a/(a+b)` and the instruments' / safeguards' `pub = s0·ē` |
| loadings, mainLatent | go (D4 folds latents; correlation groups → instrument kind, I2) |
| oHalf, k, G, family, coverage | move to each item's data (decay, Goodhart, kind, reads) |
| AgendaState (computeShare, posterior, status, deadEndTM) | go; readouts derive from projects and results (results / year, team-months on given-up attempts) |
| SERIOUS_CAP, SAF_RE_ASK, SAF_STAGES, LINE_MULT_MAX | kept as research inputs (LINE_MULT_MAX only where AG17's harness reads it) |

### 2.14 RESEARCH: one row format

Every project row (capability project, safety programme's current project):

`#rank · [tag: capability / see / stop / fix / unlock] Name · produces <item and version, or effect> · stage track
(Ideas · Small test · Scale or Frontier test · Build; unlocks: Ideas · Test · Build) · result in N d · chance it works
x% · expected effect lo–hi (OOM, reliability %, strength %, stop rate %) · teams pips · AI share of its tests ·
limited-by flag`.

L2 drawer: the candidates (source human / AI, belief range, status), drops so far "1 of 3", the give-up text, for
safety the item it improves and its current measured strength. L1 home of every datum stays as the UI standard; the
SafCard / SafDrawer pair and the "outlook" band go (the outlook word is replaced by chance it works and expected effect).

---

## 3. Choices for the designer

| # | Fork | Options | Recommendation |
|---|---|---|---|
| C1 | Pacing of safety projects (and unlock projects) | (a) T₁ is a clean pass at reference inputs: results ≈ 2–2.5× slower than today; (b) keep today's pace (stage work = T₁/2) | **(a)**: one documented meaning; calibration is redone in session anyway, and reference inputs (staffing, compute) are the levers that set pace |
| C2 | Correlation inside a programme | (a) independent draw per project (approved M1); (b) a shared per-programme component (a "bet on interpretability" stays learnable); (c) (a) plus a world difficulty scalar from D4 shifting all safety `pub` | **(a)**, with (c) only if D4 keeps a difficulty scalar. Note: (a) removes the alignment-difficulty setting's effect on research |
| C3 | Sabotage forms | (a) rigged tests (engineers) and sandbagged ideas (scientists); (b) rigged tests only | **(a)**: sandbagging is the sourced AI 2027 mechanism and the fix for SABREAD; (b) leaves the scientists' job without risk |
| C4 | "AI share allowed" after the split | (a) one policy for both jobs; (b) one per job; (c) drop it, compute per job is the control (as capability) | **(a)** now (no new knob, no calibration move); revisit (c) at calibration |
| C5 | Truth of start items | (a) hidden per-world draw around the published value, learnt by validation; (b) exactly the published value | **(a)**: every owned thing has a truth to learn; validation is meaningful from day 0 |
| C6 | Programmes the player has not ranked | (a) "auto": spare teams go to them by value; (b) only ranked programmes get teams (SAF-23 today) | **(a)**: five-decisions frame ("everything else runs on its own"); the player still sets order and teams wanted |

---

## 4. Build tasks

Branch `saf`, each task in its own worktree. Each: one concern, tsc + its own targeted check, "moves calibration:
yes / no / maybe", delete what it makes dead, schema bump where state changes. Architecture paragraph for briefs: research
is one machine in `models/research.ts`; safety reads research's outbox and writes its own state; no new models → safety
imports (layer order, design/ARCHITECTURE.md).

| Id | Task (one concern) | Files (main) | Done when | Depends | Model |
|---|---|---|---|---|---|
| R1 | Data and types: `SafetyItemDef` table from the techniques mapping (§2.11), `ProgrammeDef` from agendas (§2.13), `output` on safety nodes, owned-item / result / candidate-source types (additive) | data/v2/safetyItems.ts (new), data/v2/agendas.ts, data/v2/tree.ts, engine/v2/types.ts | tsc; a data check: every technique id has exactly one fate, every non-star safety node has one output, every item has a programme | — | Sonnet high |
| R2 | Capability unlock projects on the lifecycle (approaches, binary adoption, §2.1); delete `stepTest`, `stepTrial`, `trialOf`, `trialWork`, `CapProjectState.trial` | models/research.ts, models/tree.ts, ui readouts of unlock ETA | targeted check: an unlock with odds 1 is built after a clean pass at unit inputs = effortTM; a direction that fails gives up after MAX_DROPS; taste lowers mean drops | — | Sonnet high |
| R3 | Safety projects on the lifecycle: output kinds and units, `pub`, frontier test per kind, sequential stages and T₁ pacing, per-project engineers/compute as inputs, finished-result outbox; delete the 'saf' `ProjectDay`, `safetyWorks`, `lineRates` (moved), `freshSaf`, `safState`, `resolveLine`, `trueEfficacy` use in research | models/research.ts, models/tree.ts, safety/lineProjects.ts, data/v2/research.ts | check: clean pass at reference = T₁ (±1 day); mean adopted instrument truth over seeds ≈ s0·ē; taste q = 2 vs 1 gives fewer drops and higher mean truth | R1, R2 | **Opus** (c) core state, (b) pacing trade-off |
| R4 | Programmes and the planner: programme order replaces safety node entries, current-project derivation, version projects with the line law, pipelining, auto entries, new value proxy, start programmes, RefBot | models/tree.ts, models/research.ts, safety/safetyReadouts.ts, bots/ref.ts, data/v2/research.ts | check: a fixture played 400 days has 0 idle safety teams while any programme is not exhausted; version gains diminish per the line law | R3 | Sonnet high |
| R5a | Instruments as owned items: safety's step adopts outbox results; reliability reads `truth`/`est` (s0·efficacy goes); validation, disagreement, detection, cases, P14 probe steering, readouts read items | safety/instruments.ts, techniques.ts, detection.ts, validation.ts, investigations.ts, footholdDetection.ts, ideas.ts, safetyReadouts.ts, readoutsInstruments.ts, sightLimit.ts, core/selectors.ts | tsc; reliability check: believed = true when est = truth and no penalties; validation measures truth | R1, R3 | **Opus** (c) cross-cutting (32 files read techniques) |
| R5b | Methods and healing as owned items: method strength = item truth/est, healing reads the Safety training method, RF-S14 method validation on items | safety/methods.ts, safety/traits.ts | safetyrates F2 / F5 cuts unchanged in expectation at truth = 1 (re-reported) | R5a | Sonnet high |
| R5c | Safeguard upgrades (interim until D3): containment and the gatekeeper read upgrades; epilogue reads owned gatekeeper truth; classifiers v2 | safety/techniques.ts containment, safety/incidents.ts, endings/epilogue.ts | tsc; containment equals today's at truth = s0·ē | R5a | Sonnet high |
| R6 | Sabotage in research: rigged readings (β = 2) and sandbagged AI candidates from I1's state; readings record for caught acts; corrupted-tool foothold on adopting a rigged item; candidate sources shown; delete FALSE, `falseTool`, `revealFalse`, cross-check, `falseValidated` | models/research.ts, safety/covert.ts, safety/footholds.ts, types | check: with p_rig = 1 a dud instrument is adopted with est > truth and a human validation measures truth; with p_dud = 1 a project gives up with no failure posterior; deep sabotage check (S5 b) re-reported | R3, R5a, D2's I1 (or a stub on today's `safetySabotage`) | **Opus** (b) mechanism vs overconfidence |
| R7 | Split the safety AI staff job (M10): uses, compute lines, `safetyLabour` per job, spot-checks on engineers, actions, previews, LAB rows, Agents cards, glossary, RefBot | data/v2/agents.ts, departments/agents.ts, workfit.ts, agentActions.ts, split.ts, safety/agents.ts, workPackage.ts, ui/v2/panels/Agents.tsx, Lab.tsx, bots/ref.ts | tsc; check: at today's default compute both jobs' labour multipliers within 10% of today's; spot-check demand counts the engineers' AI work only; uitest Agents | — (parallel) | Sonnet high |
| R8 | RESEARCH one row format and drawer (§2.14); one project view for both departments; SafCard / SafDrawer and outlook go | ui/v2/panels/Portfolio.tsx, Research.tsx, safety/safetyReadouts.ts, core/selectors.ts | shot.mjs screenshots checked against good-ui; uitest | R4, R5a | Sonnet high |
| R9 | Results log and publishing: `ResultRecord` replaces findings; discoveries and spill side finds (I4 interface, stub until D4); publish effects; events catalog, endings view, safety view | safety/findings.ts → safety/results.ts, events/catalog/safety.ts, endings/view.ts, safety/view.ts | tsc; check: publishing a discovery tells the world, a spill leaks; nothing reads findings | R5a | Sonnet high |
| R10 | Checks for the new machine (TESTING.md, good-tests): rewrite `scripts/v2/safetyresearch.ts` (pacing, taste, no idle, sabotage symptoms), drop checks of deleted mechanisms | scripts/v2/safetyresearch.ts, scripts/v2/safetyrates.ts (re-point) | quick tier within budget; known failures listed, none hidden | R2–R7 | Sonnet high |
| R11 | Cleanup (M12 share): delete the dead list (§5.2); rename `CapProjectState` → `ProjectState`, `TreeNodeState.cap` → `proj`; glossary; `npm run metrics -- --write` only on improvements | many (mechanical) | tsc; metrics no worse; grep for old names empty | all | Sonnet high |

13 tasks: **3 Opus** (R3, R5a, R6), **10 Sonnet high**. Order: R1, R2, R7 in parallel → R3 → R4, R5a → R5b, R5c, R6
(needs D2's I1) → R8, R9 → R10 → R11.

---

## 5. Calibration impact and cleanup

### 5.1 What moves (re-check with the designer, in session)

| Change | Moves | Re-check |
|---|---|---|
| Pacing T₁/2 → clean pass T₁ (C1) | every safety timeline: fewer instruments and versions per year, later validations | S4 / S5 understanding at SAR; safetyresearch pacing |
| Unlock projects sequential + drops | **capability milestones** (19 unlock nodes incl. RL families, P05 P07 P08 P14 P15 P17 P18 P23 P25) | golden milestone dates per timeline |
| Per-project draws replace programme efficacy | spread of instrument reliability and method strength across worlds (mean kept) | safetyrates (F-rows), believed vs true U |
| Research no longer reads models (clarity boosts go) | early clarity on AF / SCHEME / EA lower | red-flag timing, framework holds |
| Taste on safety | late game (AI safety scientists) better candidates, fewer drops: safety catches up faster after SAR | S5 at SIAR |
| Rigged readings / sandbagged ideas replace FALSE | sabotage rates and overconfidence | deep sabotage check (S5 b, SABREAD) |
| Healing from the Safety training method | none in expectation; spread per world | F6 persistence (OPEN.md) |
| Two AI staff jobs with a fixed default split | early-game safety AI labour slightly | LAB numbers at day 0 / 400 fixtures |

NPC labs are untouched (no research machinery for rivals).

### 5.2 Cleanup list (goes)

- **Data**: `data/v2/findings.ts` (all); `data/v2/techniques.ts` (→ safetyItems); in `data/v2/agendas.ts` the loadings,
  mainLatent, prior (→ odds), oHalf / k / G / family / coverage (→ items), `computeRange`/`computeRef` (folded),
  `AG17_MIN_L` stays; `SAF_LINE_WEIGHT`; findings' `requires` vocabulary; `LINE_NODES` "follow-up" naming (→ version
  projects).
- **Engine**: `safety/findings.ts` (applyEffects, fireFinding, nodeTestResult, sabotage, falseTool, revealFalse,
  genericPositive, clarityBoost, candidates, revealableUModes → D4); in `safety/lineProjects.ts` lineRates (moved),
  lineEtaDays, lineCycleDays, freshSaf, safState, safProgress, lineProjectsOf, lineLabour's stage-weighted aiShare;
  in `safety/agendas.ts` posteriorBand, promisingIdle, deadEndTotal, lineCapacity / lineMult / lineMultCapped,
  recomputeComputeShares, lineResultsPerYear, lineStaffed, `AgendaState` init; in `safety/techniques.ts`
  techniqueFromDef, initialTechniques, unlockTechnique, isUnlocked, `falseValidated`, the efficacy factor of
  reliabilityBase; `safety/common.ts` trueEfficacy, believedEfficacy; `world/hidden.ts` agendaEfficacy;
  `safety/methods.ts` methodEfficacy, methodS0, FOLDED_METHODS; `safety/agents.ts` aiShareOf;
  `safety/ideas.ts` aarFindingOom (→ AG17 unlock); `models/research.ts` ProjectDay 'saf', stepTest, stepTrial,
  trialOf, trialWork, safetyWorks, the trueEfficacy / AGENDA_BY_ID imports; `models/tree.ts` resolveLine,
  safProjectValue (replaced), safIdleFlag's "add projects" wording, START_SAFETY_PROJECTS (→ start programme order).
- **Types**: AgendaState, TechniqueState, FindingRecord, FindingType, FindingId, SafProjectState,
  TreeNodeState.saf / .tm, SafetyDept.agendas / techniques / findings / edgeGrades (if D4 drops link grades),
  HiddenWorld.agendaEfficacy, AgentUse 'safety', ComputeSplit.safetyAgents.
- **UI and text**: SafCard, SafDrawer, outlook labels; glossary entries agendaEfficacy, finding types, outlook,
  safetyAgents (→ two entries), trustedToAI text ("false results" → "rigged tests, sandbagged ideas").
- **Checks**: safetyresearch E1 (T₁/2), the AI-labour-copies check and every finding-type check (R10 rewrites).
- **OPEN.md § Safety items resolved here**: idle safety teams (§2.4), line pacing T₁ vs T₁/2 (§2.3, C1), SABREAD
  (§2.7, C3); "The day-400 fixture has no safety scientist staffed on a line" (auto entries, C6); OPEN.md line 50
  "Taste effects for unlock and safety projects; full safety candidate lifecycle" (this spec).
