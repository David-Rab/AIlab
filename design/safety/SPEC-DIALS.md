# SPEC-DIALS: unknown failure modes and hidden world dials (D4: M8, M9)

> **As built (2026-12-02), see [AS-BUILT.md](AS-BUILT.md).** Where the build differs from this spec:
> - Three blind spots as specified; one link factor k replaces the six latents and the difficulty multiplier; the world draw order changed (rival misalignment at ASI moved: 0.31 / 0.45 / 0.53 / 0.57).
> - Learned world difficulty (DL6) and planted-vs-real recall (DL7) use censored updates because clamped readings of near-zero traits biased them upward; k is cut to its known support on read.
> - Named blind spots are one list in the safety department; the belief view applies found spots exactly and named-unchecked spots as risk (H-1 as now worded in section 6).
> - The end screen's 'This world' card shows truth next to belief; the loss tolerance is shown as a range and never learnt.


> **Amended by [CHOICES.md](CHOICES.md) (approved by the designer 2026-12-01): all ★ recommendations chosen; its §E
> (lead's cross-spec resolutions) is binding over this spec where they differ.**

Input: [MECHANICS.md](MECHANICS.md) M8, M9 (approved 2026-12-01), [TODAY.md](TODAY.md), V2-SPEC §3.5.1–3.5.5,
research/14 §1.1, §1.4, the code on `saf` (base 366f24b0), and the parallel specs SPEC-HARM.md (D2, read) and
SPEC-RESEARCH.md (D1, read: its interface I4 is answered in §6).

---

## 1. For the designer

**What stays hidden, and what you can learn.** Each world still has a few settings you never see. Every one that
stays is something you can learn by playing, apart from one, which is the gamble itself.

- **How hard alignment is in this world.** Training grows bad habits through links (rewarded hacking leads to a
  broken persona, a broken persona leads to faking alignment, and so on). Each link has its own strength in each world,
  and the world has one shared "how badly training generalises" factor on top. Your chosen alignment level (easy /
  normal / hard) sets where that shared factor is likely to fall, exactly as it does today. **You learn it** from each
  model you train: the training plan predicts what the model will be like, the release evaluation measures it, and the
  gap moves your estimate. After a few models your plan shows something like "this world: training generalises worse
  than average (×1.1–1.5)". You never learn the single links one by one.
- **How well each safety research project works.** It is drawn per world, as for capability research, and you learn
  it the same way (D1), one project at a time. Your alignment level does not change how well research works: it only
  changes how training generalises.
- **How strong a safety method is on bigger models.** Each method was measured on models of one size. Above that size
  its strength is a world draw. You learn it by validating the method on your newest model (built today).
- **Whether planted tests flatter your instruments.** An instrument is validated on behaviour planted in a test copy,
  and real behaviour is harder to read than planted behaviour. How much harder is a world draw. **You learn it** from
  your instruments' everyday readings: if they scatter more than the validation promised, real use is harder than the
  planted tests.
- **How much misalignment the world tolerates before control is lost.** You never learn this. You see the published
  range, and the end check uses the world's real value. This is the gamble.

**Blind spots (what is left of the 22 unknown failure modes).** Most of the 22 repeated mechanisms that now exist in
their own right: a published finding (subliminal transfer, emergent misalignment, peer preservation…) was a link in the
trait graph *and* an unknown mode that doubled that link. That double counting goes, and those findings live where
they belong. Two modes that model nothing in the game go. **Three blind spots stay**, one for each way of reading a
model. Each has one effect you can reason about:

| Blind spot | Its one effect on a model line that has it |
|---|---|
| **Acts differently when tested** | Behavioural tests read this line's traits at 70% of their true level |
| **Fools internals readers** | Internals instruments (probes, interpretability) read this line at half strength |
| **Hidden reasoning** | Reasoning readers (chain-of-thought monitors) read this line at half strength |

A new base model has each of them with even odds. Post-training and distillation keep their parent's blind spots, so
**a new base is a fresh draw**. You find a blind spot when **a deep look** reads the line with *another* kind of
instrument. Deep looks start on their own when two kinds of instrument disagree about a model (D3), and a
disagreement is exactly what a blind spot produces. Safety research can also **name** a blind spot before you find it
in your models; once it is named, your ranges honestly widen on lines nobody has checked yet, and they narrow again
when a deep look checks and finds nothing.

**What finding one gives you.** Your estimate stops being fooled: past readings of that kind on that line are read
again, and the line's card says what fools it. What you then do is your own choice: lean on other instruments, restrain
the line, train a new base, or tell the world. Finding a blind spot does not remove it. It is part of how that line was
trained.

**What changes for you as a player.** Fewer invisible things push your models around (today a typical model line
carries about seven hidden modes that make it more misaligned than the same recipe at a rival). The hidden world shrinks
from about 100 numbers to about 40, all of which can be learned except the loss tolerance. The alignment levels keep
their meaning: the shared factor is drawn from the same distribution as today's difficulty.

---

## 2. Audit of the 22 unknown failure modes (M8)

Today (data/v2/umodes.ts, safety/umodes.ts): each new player lineage carries each mode with the world's odds (real
U01–U15: U[0.3, 0.7] per world; speculative U16–U22: U[0.05, 0.3]·(1 + 0.3λ6), only from SC). Every present mode
also (a) adds an incident hazard row at disposition 0.25 labelled "unexplained" (incidents.ts `modelHazards`,
`UMODE_ACT`), and speculative ones (b) add +0.05 each to the misalignment index (traits.ts `misalignment`). Rivals have
none. Discovery: a DISC research finding or a case with a tool from a listed agenda. A publicly revealed mode is drawn at
×0.7 odds for every lab, the player included. Discovery switches the mode's observation penalty off **in the truth**
(detection.ts `familyPenalty` reads `hiddenUModes`), which also changes trait removal (detection-gated): knowing about a
mode changes the physics. That rule does not carry over.

Verdicts: **FOLD** (14), **KEEP** as part of a blind spot (5 rows → 3 blind spots), **CUT** (3).

| ID | Mode | In code today | Source (R14 §1.4) | Existing mechanism | Verdict |
|---|---|---|---|---|---|
| U01 | Subliminal trait transfer | E06 ×2 | Cloud et al. 2025 | **E06** teacher → student (cites Cloud 2025, same shared-initialisation rule) | FOLD → E06's world draw (×2 double-counted the same paper) |
| U02 | Emergent misalignment | E04, E05 ×1.5 | Betley 2025; OpenAI 2025 | **E04** learned hacking → persona (MacDiarmid), **E05** narrow harmful fine-tune → persona (cites Betley) | FOLD → E04/E05 |
| U03 | Unverbalised eval awareness | tests see EA + 0.2 (while undiscovered) | Anthropic NLA 2026: 16–26% on benchmarks vs < 1% on real traffic | EA (E10/E11/E12) penalises tests, but the player's EA reading is of *verbalised* awareness | KEEP → blind spot **Acts differently when tested** |
| U04 | Exploration hacking | SAND + 0.04/ω | MATS/ICLR 2026 model organisms | **E18** → SAND | FOLD → E18 |
| U05 | Latent-monitor evasion | internals × 0.5 | Bailey et al. 2024; Gupta & Jenner 2025 | masks (E16/E24) cover only the lab's own training against a probe; natural evasion is not modelled | KEEP → blind spot **Fools internals readers** |
| U06 | Encoded reasoning | reasoning × 0.5; OBF + 0.03/ω | Roger & Greenblatt 2023; Lindsey 2025 | OBF (E15) is obfuscation from CoT pressure only | KEEP → blind spot **Hidden reasoning**; the OBF growth FOLDS into E15 |
| U07 | Self-fulfilling misalignment | PERSONA + 0.04, SA + 0.02/ω; safety pretraining ×0.5 odds | Hu et al. 2025 | **E07** S5 → SA, **E07b** S5 → RH (cites Hu 2025), AI-discourse curation moderator | FOLD → E07/E07b and the curation moderator |
| U08 | Context-dependent misalignment | tests mask POWER 0.4, SCHEME 0.3, PROXY 0.3 | MacDiarmid et al. 2025 | none: tests vs real use | KEEP → merged into **Acts differently when tested** |
| U09 | RM-sycophancy generalisation | E03 ×2 | Marks et al. 2025 | **E03** SYC → RH | FOLD → E03 |
| U10 | Grader-siding | RH + 0.04/ω | Apollo/OpenAI 2026: 87% vs 9% | **E02** and graders outgrown (CP3h) | FOLD → E02 |
| U11 | Memory-borne goal propagation | E22 ×1.5 | OpenAI Sep 2026 disclosures | **E22** S8 + memory → SUCC (cites the same disclosure) | FOLD → E22 |
| U12 | Peer preservation | COLLUDE + 0.03/ω | Sep 2026 study: 38.3% vs 8.4% | **E21** S8 → COLLUDE (cites the same study) | FOLD → E21 |
| U13 | Behavioural self-awareness | E10 ×1.3 | Betley et al. 2025 | **E10** SA → EA | FOLD → E10 |
| U14 | Few-sample data poisoning | PROXY + 0.04/ω; P08 ×1.3 odds | Souly et al. 2025 (Anthropic / UK AISI / Turing) | none. It is an outside attack (a planted backdoor), not a training disposition; PROXY growth misrepresents it | CUT (a security attack; an OPEN.md line if wanted there) |
| U15 | Training-context injection | CONCEAL + 0.03/ω | OpenAI Sep 2026 (27 summaries) | **E17** → CONCEAL | FOLD → E17 |
| U16 | Gradient hacking | removal × 0.5 | Hubinger 2019 (speculative) | the removal limit: crystallisation **E23** (TGAME > 0.5 → removal × 0.3) | FOLD → E23 |
| U17 | Alignment-research sandbagging | + 0.5 on safety sabotage | AI 2027 Agent-4; MacDiarmid 12% | sabotage act SAFSAB from SAND + SCHEME (E20; D1 biased test reading) | FOLD → SAFSAB from traits only. A line that sabotages while tests say it doesn't is the tests blind spot |
| U18 | Successor alignment to self | SUCC + 0.16/ω | AI 2027 Agent-4/5 | inheritance through AI R&D (κ) and the SUCCSTEER act (D2) | FOLD → inheritance / SUCCSTEER |
| U19 | Monitor collusion | containment × 0.7 | Greenblatt et al. 2023 threat model | SPEC-HARM's monitor row: × (1 − 0.4) for a same-lineage watcher (Greenblatt Table 6 [S]) | FOLD → D2's collusion factor (sourced, and a player lever: watch with another line) |
| U20 | Value crystallisation | crystallisation threshold 0.5 → 0.3 | AI 2027 App. D | E23 itself | FOLD → E23, one threshold 0.5 [D] |
| U21 | Cross-lab AI coordination | COLLUDE + 0.05/ω | AI 2027 Race ending | nothing cross-lab; the effect is only more COLLUDE growth (E21) | CUT (no cross-lab mechanism; its effect is E21's) |
| U22 | Interp-aware concealment | internals × 0.6 | Nanda 2025 (speculative) | same effect as U05 | KEEP → merged into **Fools internals readers** |

The machinery around them goes as well: per-world odds (22 numbers), λ6-scaled speculative odds, the presence
modifiers (synthetic data U01, safety pretraining U07, P08 U14), the "unexplained" hazard rows and `UMODE_ACT`, the
+0.05 per speculative mode in Mis, the "world learns" ×0.7 (it also lowered the player's own odds) and
`knowledge.revealedUModes`. (The audit counts U19 as a FOLD: SPEC-HARM already models same-line monitor collusion with
a sourced factor, so a fourth "watchers cover for it" blind spot would count it twice.)

### 2.1 The three blind spots

| Blind spot | From | Effect: the truth-side factor f on kind K, every reading of line ℓ | Value | Odds per new base |
|---|---|---|---|---|
| B-TEST **Acts differently when tested** | U03 + U08 | behavioural tests: pen_TEST × f on every trait tests read | 0.7 [D: U08's masks 0.3–0.4; U03's +0.2 EA ≈ × 0.84 at EA 0.5; Anthropic NLA 2026, MacDiarmid 2025] | 0.5 |
| B-INT **Fools internals readers** | U05 + U22 | internals: pen_INT × f, readings and the monitor's probe path | 0.5 [D: U05's value; Bailey et al. 2024 obfuscated activations] | 0.5 |
| B-RSN **Hidden reasoning** | U06 | reasoning: pen_RSN × f, readings and the monitor's legibility term | 0.5 [D: U06's value; Roger & Greenblatt 2023, Lindsey 2025] | 0.5 |

- **Odds**: 0.5 = the midpoint of R14's real-mode range U[0.3, 0.7] [D], fixed (no per-world draw, C2). Expected 1.5
  per line, as today's U03/U05/U06/U08 roughly give. Formal instruments have no blind spot.
- **Presence**: drawn per new base on the `safety` stream (as `drawLineageUModesV2`); start lineages from a hash of
  the seed and the blind-spot id (no stream moves, like `methodScaleOf`). Post, continue, stream, IDA and distill
  inherit the parent's (teacher's) set, as today. Rivals have none (NPC simple).
- **Truth vs belief**: the factor always applies in the truth view, found or not. The belief view applies it once
  found (exact value) and, under C3, as a risk on named-but-unchecked lines (§2.2).
- **No incident rows, no Mis term.** A blind spot changes only what one kind sees. The misbehaviour itself comes from
  the traits, and the incidents it causes surprise you because your readings are low. That surprise is what starts a
  deep look (D3).

### 2.2 Naming, finding, checking

| Step | How | Effect |
|---|---|---|
| **Named** (world level, the lab's knowledge) | a research **side find** (D1 §2.6: a finished frontier test of a programme in `revealOnTest[b]` names b with p 0.15 if b is present in a live line, then also *found* on that line; 0.05 if not, named only), or the first time a deep look finds it | it appears in the glossary and the safety codex; deep looks look for it on purpose (n = 1 below); under C3 your beliefs carry it as a risk on lines not yet cleared |
| **Found** on line ℓ | a deep look on ℓ that reads with at least one instrument kind ≠ K finds a present B_K with p = min(0.9, 0.5 · c · n · t) [D, today's §3.5.8 rule 0.5·c·1.5]: c = the look's combined reliability × completeness over the other kinds (D2 §2.8 "clarity"), n = 1 named / 0.5 unnamed, t = 1.5 if the look was triggered by a disagreement involving K, else 1. A look corrupted by sabotage finds nothing (D2) | log: "We were wrong: ⟨line⟩ ⟨blind spot⟩. Past readings re-read." The belief view applies f on ℓ; every stored evidence item of kind K on ℓ's versions gets p̂ × f (D2 §2.9 recomputes the belief from the list); the line's card lists it (L2); it becomes a disclosable item for the tell decision (D3) |
| **Checked, not found** on ℓ (named only) | a deep look that could have found it (p above) and did not | q_ℓ,B ← q(1 − p) / (q(1 − p) + 1 − q), starting at the odds 0.5; the card says "looked for, not found (P present ≈ q)" |

Under C3 (recommended) the belief view for kind K on line ℓ, while B_K is named and not found, uses
p̂ × (1 − q(1 − f)) with the extra systematic sd p̂ · (1 − f) · √(q(1 − q)) in D2 §2.9's sd_p. Unnamed blind spots
never enter beliefs: they are the unknown unknowns.

---

## 3. Hidden world dials (M9)

Today (`HiddenWorld`, world/hidden.ts): 6 latents, 18 agenda efficacies, 23 edge weights (E01–E29 growth edges; "30
links" in MECHANICS counts the non-growth notes), 22 U-mode odds, difficultyMult, doomThreshold + toleranceNoise,
organismRealism, methodScale (7 methods), plus the player-side edge grades and revealed edges. Paradigm success,
postures and the timeline are not safety dials and are not touched.

### 3.1 Dial table

| Dial | Readers today (engine · endings · NPC · tools) | Verdict | What the player learns, through what |
|---|---|---|---|
| **Link strengths** w_e (23 draws, σ by evidence grade) | traits.ts `trueRunView`, `believedRunView` (revealed only), `referenceEnv`, SUCC drift (l. 1551); view.ts `traitGraph`, `safetyTruth`; npc/misalignment.ts via `referenceEnv`; scripts npcMisalignment, estimates/safety; registry `saf.EDGES.*`, `saf.GRADE_SIGMA`, `saf.EDGE_SIGMA_SCALE`, `saf.EDGE_FACTOR_RANGE` | **KEEP**, as one object `links = { k, w }`; effective strength `linkStrength(e) = w_e · k^a_e` | individual links: never. They show up only through k̂ |
| **Difficulty multiplier** D_w | traits.ts env `D` (growth of the 11 difficulty traits), SUCC drift; control.ts copy growth (l. 160), hidden-compute growth (l. 232); referenceEnv; endings/view.ts `difficulty`, EndScreen; view.ts `safetyTruth`; scripts bots, control, npcMisalignment, estimates/safety; registry `core.DIFFICULTY_SCALE`, `cap.DIFFICULTY_RANGE`, `cap.hidden.difficultyExponent`, `cap.hidden.alignmentShift`; balance/scenarios.ts `levelParams` | **FOLD** into links as the shared factor **k** (same distribution per level, §3.2). `D` leaves `TraitEnv`/`RunView`; copy and hidden-compute growth read k | **k̂**: a range, learned from release evaluations against the training plan's prediction (§3.3) |
| Latents λ4 benign generalisation, λ6 scheming default | hidden.ts (D, E19 `schemingScaled`, speculative odds, agenda loadings); endings facts; scripts bots, npcMisalignment | **FOLD** into k (λ6's extra on E19 → a_E19 = 1.7) | through k̂ |
| Latents λ1 legibility, λ3 verification advantage, λ5 formalisability | agenda loadings only (hidden.ts); λ1 also findings.ts `requiresOk`; endings facts | **CUT** with D1's per-project draws (D1 §2.2 drops the loadings and the shared correlation, its C2 (a)); instrument correlation groups move to instrument kind in D2's reading rule (D1 I2) | (each project's draw, D1) |
| Latent λ2 CoT load-bearing | agenda loadings; latents.ts `lambda2Eff`/`cotAlive`: reasoning readers read nothing when λ2 + the player's shift ≤ −1 (16% of worlds from the start; 84% once a model uses latent reasoning; 31% after > 2 CoT-pressured runs); common.ts λ2 shift on efficacy | **CUT as hidden**; the player's own part becomes a **known rule** in D2's pen_RSN: a model with latent reasoning cannot be read by reasoning readers (today's outcome in 84% of worlds); CoT pressure acts only through its sourced paths (OBF growth E15 and the reasoning mask), no cliff | nothing hidden left: the rule is shown before the player picks latent reasoning |
| **Line efficacies** (18) | common.ts `trueEfficacy`; techniques, methods, findings, research.ts; traits.ts `referenceEnv` (AG18 → the reference lab's healing); endings agendas card, epilogue; view.ts; scripts control, directorEndings, hygiene, lint-hidden, safety, estimates/safety | **MOVE to D1** (M1: per-project draws; D1 §2.2). **No difficulty shift on research `pub`** (D1 C2 (a), this spec's C5 (a)). The NPC reference curve's healing reads the **prior mean** ē_AG18 = 0.54 (R-4) | candidate lifecycle (D1) |
| U-mode odds (22) | umodes.ts `drawLineageUModesV2`; hidden.ts `drawLineageUModes` (start lineages, init.ts) | **CUT** as a world dial; blind-spot odds are fixed data (§2.1) | (the presence per line: by deep looks, §2.2) |
| Edge grades and revealed edges (player state `edgeGrades`, `edgeRevealed`) | agendas.ts init; findings.ts `revealEdge` and AG08's `genericPositive`; traits.ts `believedRunView`; view.ts `traitGraph` (selector unused by any screen); Codex (dev only) | **CUT** the state, the reveal paths and `traitGraph`. The grade stays as data: the evidence grade sets each link's draw σ (and the dev codex line) | (nothing to learn: it was a research reward that showed a hidden number) |
| **Organism realism** r (one per world, U[0.4, 1.0]) | validation.ts `organismRealism`, `plantedRecall`, `believedTransfer` (instruments and methods); registry `saf.ORGANISM_REALISM.*` | **KEEP** | **r̂**: from the scatter of everyday readings against the validated precision (§3.4); D1's validation converts planted → real with r̂ |
| **Method strength at scale** q (per method) | methods.ts `methodStrength`, `methodQRange`; validation (RF-S14); registry `saf.METHOD_SCALE.*` | **KEEP** (D1's method results carry their tested capability and get q by hash of seed + id, R-3) | method validation on the newest model (built, RF-S14) |
| **Loss tolerance** θ_w = doomThreshold + toleranceNoise | control.ts `lossThreshold`; traits.ts `pMis`; epilogue `pMisOf`; lossRisk (published prior only); scripts control, directorEndings, bots; registry `saf.CONTROL.toleranceSd`; scenarios `doomThreshold` | **KEEP, never learned.** Its draw moves out of the v1 `makeWorld` (data/world.ts) into the safety block of `sampleHidden`; the dead v1 `alignDifficulty` goes | nothing: the published range (THETA_PRIOR) only |
| Research project draws | (new, D1) | **KEEP** (D1) | candidate lifecycle (D1) |
| Blind spots per line | (replaces `uModes` on bases and versions; D2 H1 moves per-model alignment state into safety) | **KEEP**, 3 kinds | deep looks (§2.2) |

Result: 6 + 18 + 23 + 22 + 1 + 2 + 1 + 7 ≈ 80 hidden values → k + 23 link draws + r + 7 q + θ + 2 = 34, plus D1's
project draws.

### 3.2 The fold (exact)

    s = +0.8 easy, 0 normal / unknown ('sampled'), −0.8 hard        (cap.hidden.alignmentShift, unchanged)
    ln k ~ N(−0.7·s, 0.35·√2),  k = clamp(k, 0.6, 1.65) · DIFFICULTY_SCALE
    w_e  = w̄_e · clamp(exp(N(0, σ_grade · 0.5)), 0.5, 2)           (unchanged)
    linkStrength(e) = w_e · k^a_e
    a_e = 1 for links into the 11 difficulty traits (RH, PROXY, PERSONA, CONCEAL, POWER, AF, SAND, SCHEME, COLLUDE, SUCC,
          TGAME), except E06 (the teacher step never read D): 0; E19: 1.7; links into SYC, SA, OBF, EA: 0

- **k has exactly today's D distribution** at every level: ln D = 0.35(λ6 − λ4) with λ4 = z4 + s, λ6 = z6 − s gives
  N(−0.7s, 0.35√2), same clamp. The levels keep their meaning.
- **stepTraits is unchanged in value**: D multiplied only Σ_e w_e·driver·mods into difficulty traits (not `amp`, not the
  RH saturation `sat`, not the E06 teacher step), so multiplying those links by k and dropping `Dj` is the same number.
- **E19**: today w̄·e^{0.5λ6}·D. E[λ6 | ln D] = 1.43 ln D, so e^{0.5λ6} ≈ k^0.71 times a residual of sd 0.35 that is
  dropped. Mean check (no clamp): easy 0.71 vs today 0.76; hard 1.59 vs today 1.69. The clamp lowers hard a little more
  (≈ 10–15% weaker E19 in hard worlds) [D, re-check in calibration].
- **Other readers of D** read k: copy doubling and hidden-compute growth (control.ts), the SUCC drift (via
  linkStrength(E22), already × k).
- Draw order: the latent block (6 normals) becomes one normal; later `world` draws move. Saves and fixtures break
  (allowed); the distribution does not change.

### 3.3 Learning k (k̂)

State: `player.safety.worldK = { mu, var }` on ln k. Prior: mu₀ = −0.7·s for the level the player chose (they know
their level; 'sampled' → 0), var₀ = 0.245 (0.35√2 squared). No hidden value is read.

Update once per new version, when its release evaluation's readings land (D2 H-5):
- U = the difficulty traits the evaluation read, **minus traits targeted by a method in that run** (so method strength
  q and k are not confused), minus traits with no growth link that run.
- For each j ∈ U: p_j = the run's predicted value at k = e^mu (the believed run view, `predictBeliefs`, started from
  the parent's belief), d_j = (p_j(mu + 0.05) − p_j(mu − 0.05)) / 0.1, reading r_j with sd_j, parent belief sd s_j.
- Kalman per trait: S = d_j²·var + sd_j² + s_j² + σ_s², K = var·d_j / S, mu += K·(r_j − p_j), var −= K·d_j·var,
  with σ_s = 0.05 [D: the per-link draws' spread at one trait].
- The believed run view uses k̂ = e^mu instead of today's D = 1, and its spread uses var (the plan's band widens with
  what you don't know about the world).
- Emergent, not forced: a hidden tests blind spot reads low, so k̂ drifts low (the world looks easier than it is). That
  is one more reason to find blind spots.

### 3.4 Learning r (r̂)

D2's reading rule: σ = σ0·m_occ / (base_K·√d), with base_K the instruments' reliability, and true base = planted ×
r while the believed base = planted × r̂. So readings through a kind scatter by the ratio r̂/r more (or less) than
believed.
- State: `player.safety.realism` = weights on 13 grid points r ∈ [0.4, 1.0] (uniform prior = today's stated range).
- Weekly, for each (version, kind) channel with ≥ 3 de-biased items (D2 §2.9 y_i, s_i): residuals e_i = y_i − ŷ_c.
  Likelihood at grid r: Π N(e_i; 0, (s_i · r̂₀/r)²), r̂₀ = the r the items were stored with. Each item counts once
  (mark it used).
- r̂ = the posterior mean replaces `ORGANISM_REALISM_BELIEVED` in `believedTransfer` and in D1's validation; the 5–95%
  band replaces the stated range on the validation readout.
- Alternative considered: learning r from product incidents the monitors missed. Under D2's C1 a monitor's catch does
  not go through validated recall, and noticing is already inside κ (§2.5), so that path would mostly measure other
  things.

---

## 4. Choices for the designer

**C1. Which blind spots.** (a) The three above, one per way of reading a model. (b) Add "sabotages safety work" (U17)
as a fourth (extra sabotage beyond what the line's sandbagging and scheming give). (c) Add "watchers cover for it"
(U19). **Recommend (a)**: U17 is the tests blind spot applied to sandbagging (a line that sabotages while tests say it
doesn't), and U19 is already D2's sourced same-line collusion. Each blind spot then has one effect: "one kind of
instrument reads this line worse".

**C2. How common.** (a) Even odds per new base, fixed (R14's real-mode midpoint, about what lines carry today).
(b) One in four: a rarer, bigger surprise. (c) A per-world draw (one more hidden dial). **Recommend (a)**: seeing is
never complete, the calibration does not move from this, and there is no unlearnable dial.

**C3. Named blind spots as a risk in your beliefs.** (a) Once named, a blind spot widens your ranges on every line
nobody has checked for it, and a deep look that finds nothing narrows them again. (b) Only blind spots found on a line
change beliefs. **Recommend (a)**: it makes the belief honest, gives "invest in seeing" a visible payoff (checks narrow
ranges), and makes research that names failure modes worth having even when your models are clean.

**C4. Show the learned world difficulty.** (a) The training plan shows "this world: training generalises ×a–b
(learned from N models)", one home (L2 on the prediction), with an L3 tooltip. (b) Keep it implicit: only the
prediction bands use it. **Recommend (a)**: it is the main thing the player learns about the world, and the end screen
can then show "your range vs the truth".

**C5. What the alignment level moves.** (a) Only how training generalises (k). Research draws (D1) and the rivals'
alignment training (reference curve healing at its typical value) do not depend on the level. (b) Also how well safety
research pays off, as today's latents did (AG05/06/08/13/15/17/18 loaded λ4/λ6: about ±0.07–0.14 efficacy; AG18 ±0.12
is ±22% healing), via (b1) a shift of D1's `pub` by k^−β on the λ4/λ6-loaded programmes (D1 C2 (c)). **Recommend
(a)**, which matches D1's recommended C2 (a) (D1 already removes the level's reach into research): one meaning per level ("how hard is it to train a model that stays aligned") and
NPCs at one typical value. The cost is that easy gets a little harder and hard a little easier, so the win bands need
re-measuring (§7).

---

## 5. Build tasks

Rules as SAFETY-TASKS.md: one concern; tsc + a constructed-case check + "moves calibration"; architecture brief
paragraph; delete what the change makes dead; saves may break (schema bump, no migration). Ids DL1–DL9.

| ID | Task | Depends on | Done when | Calibration | Model |
|---|---|---|---|---|---|
| DL1 | **Folded U-modes out**: delete the 14 FOLD and 3 CUT modes' effects (amp, edgeMult, removalMult, crystalAt, sab, containMult, presence modifiers), the "unexplained" hazard rows and `UMODE_ACT`, the speculative Mis term (`misalignment(t)` loses its second argument), the "world learns" ×0.7 and `knowledge.revealedUModes`, `revealToWorld`, per-world `uModePropensity`. The three kept rows (U03+U08, U05+U22, U06) remain as they are until DL4 | none (can run before D1/D2 builds) | constructed: a lineage's trait step and Mis equal the reference lab's for the same recipe (no extra growth); no reader of the deleted fields (grep in src, scripts, balance) | **yes**: player Mis falls (probe: +0.01–0.03 today below SC per typical line, + ~0.06 Mis and SUCC growth from SC); fewer incidents | Sonnet high |
| DL2 | **Edge grades and reveals out**: delete `edgeGrades`, `edgeRevealed`, `revealEdge`, AG08's reveal path, `traitGraph` selector and its glossary entry; `believedRunView` uses w̄ only (until DL6) | none (or with D1's findings removal) | grep clean; constructed: the believed run view equals w̄ everywhere | maybe (predictions of players who had revealed edges) | Sonnet medium |
| DL3 | **Links object and the fold** (§3.2): `HiddenWorld.links = { k, w }`, `linkStrength`, a_e table in data; delete `latents` (λ1/3/5 die with D1's loadings; λ2 → the known latent-reasoning rule in pen_RSN), `difficultyMult`, `D` from TraitEnv/RunView; control.ts and the SUCC drift read k; referenceEnv reads links; move the doomThreshold draw from v1 `makeWorld` into `sampleHidden`, delete `alignDifficulty` (v1 world, types) | D1 R3 (removes line efficacies and loadings); D2 H8 (pen_RSN carries the latent-reasoning rule) | constructed: (i) stepTraits with k folded equals the old stepTraits with D on a built state to 1e-12, every edge but E19; (ii) a paper check that ln k's mean and sd per level are −0.7s and 0.495 with the same clamp (formula, no sampling run) | yes (E19 ±10%, C5); exact otherwise | **Opus** (c): cross-cutting core state (`HiddenWorld`, world draw order, NPC reference) |
| DL4 | **Blind spots on the reading rule** (§2.1): `BlindSpotId` data (3 rows: kind, f, odds, source); presence per new base / hash for start lines / inheritance; factor on D2's pen_K truth side for readings and the monitor's legibility and probe paths; the remaining U-mode code and `uModes` field deleted | D2 H1 (per-model state in safety), H3 (views), H8 (reading rule); DL1 | constructed: a line with B-INT reads internals at ½ in the truth view and unchanged in the belief view; inherited on post and distill, redrawn on a new base | yes (small: same factors and odds; now persistent after discovery) | Sonnet high |
| DL5 | **Naming, finding, checking** (§2.2, C3): world `named` list; per line `found` and `q`; the find rule in D3's deep-look result; re-read (p̂ × f on stored items); belief risk for named-unchecked; log line; disclosable item | DL4; D1 side finds (R-2, D1 R9); D3 deep looks (L-1, L-2); D2 H9 belief rule | constructed: a look with another kind finds a present spot at p; an absent one is never found; q falls after misses; C3's risk widens and narrows as specified; finding re-reads past items | maybe (beliefs only; bots that read ranges) | Sonnet high |
| DL6 | **Learned world difficulty k̂** (§3.3): state, prior from the level, Kalman update per release evaluation, method-targeted traits excluded; believed run view uses k̂ and its spread; the training-plan line (C4) | DL3; D2 H8 (release-eval readings, H-5) | constructed: with exact readings and k = 1.4 the estimate converges to ln 1.4 within 3 models; a run whose traits are all method-targeted moves nothing; no hidden read (D2's perturbation check) | maybe (predictions → bots) | Sonnet high |
| DL7 | **Learned real vs planted recall r̂** (§3.4): grid state, weekly residual update, r̂ replaces the stated midpoint in `believedTransfer` and the validation readout band | D2 H9 (evidence items with y, s); D1 validation of instruments | constructed: readings simulated at r = 0.5 move the posterior mean below 0.6 within 40 items; at r = r̂ it stays put; each item counted once | maybe (beliefs only) | Sonnet high |
| DL8 | **End screen "This world"**: replace the six latent facts and the difficulty line with: training generalisation (k: your range k̂ vs the truth), planted vs real (r̂ range vs r), each adopted method's strength at scale, the loss tolerance (published range vs θ); "failure modes present" → blind spots per line, found or not | DL3, DL5–DL7; D1 R9 (endings view) | rendered with `scripts/tools/shot.mjs` (good-ui skill); every term has a tooltip | no | Sonnet high |
| DL9 | **Cleanup** (§7 list) | all above | the list deleted or updated; `npm run metrics` not worse | no | Sonnet medium |

9 tasks: 1 Opus (DL3, 11%), 8 Sonnet. DL1 and DL2 can start now; DL3 waits for D1's draws; DL4–DL7 wait for D2's
reading rule and belief rule. In MECHANICS' build order they are step 4 (DL1 and DL2 can go earlier: they only
delete).

---

## 6. Interfaces with the other specs

**From SPEC-HARM (D2)**
- **H-1** pen_K(v, t) has a truth-side blind-spot factor per (kind, line). The belief view uses *found* blind spots
  (exact f) and, under C3, named-unchecked ones as a risk. D2 §2.4 says "belief view: no blind spots"; it should read
  "the belief view applies found spots exactly and named-unchecked spots as risk" (as built).
- **H-2** D2 §2.1 and §2.7 let blind spots "add rows of an existing act at a fixed disposition, labelled
  unexplained". **D4 cuts those rows**: blind spots are factors only. D2's SAFSAB disposition should be
  (SAND + SCHEME)^1.5 without "+ blind spots" (U17 folded).
- **H-3** The monitor watcher's same-lineage collusion (× 0.6) is the home of U19; no further blind-spot effect on
  watchers. The legibility and probe paths of the monitor take the B-RSN / B-INT factor in the truth view.
- **H-4** Disagreements (model, trait, kind pair, sign) as records D3 can trigger on, including tests vs live use.
- **H-5** Release-evaluation readings per version (est, sd per trait), and the run's believed prediction, for k̂.
- **H-6** Evidence items keep y, s and the r̂ they were stored with, for r̂ (§3.4); found blind spots rescale stored p̂.
- **H-7** pen_RSN takes over `cotAlive` as a known rule: 0 on a model with latent reasoning; no hidden λ2.

**From SPEC-RESEARCH (D1)**
- **R-1 (answers D1 C2 / I4)** No world difficulty scalar shifts research `pub`: D1 C2 (a) stands, and k acts on
  links only (C5 (a)). No per-kind world factors either: λ1/3/5 go with the loadings, λ2 becomes D2's known
  latent-reasoning rule. If the designer picks D1 C2 (b) (a shared per-programme part), it is D1's own draw, not a D4
  dial, and is learnable through that programme's results.
- **R-2** `revealOnTest` (D1 I4), from today's `revealedBy` (the AG01 e > 0.8 gate goes): **B-TEST** ← AG02, AG03, AG08;
  **B-INT** ← AG01, AG02, AG04, AG16; **B-RSN** ← AG01, AG09. A side find on a present spot = named + found on that line
  (§2.2 "found" effects); an absent one = named only. D1's "past incidents relabelled" does not apply (no unexplained
  rows); the re-read of past readings does. Link-range narrowing for link-measuring discoveries (F25 / E04): **none**,
  link reveals are cut (DL2); F25's source already anchors E04's w̄, and k̂ is the only link learning.
- **R-3** Method results carry their tested capability (OOM) and get q from a hash of the seed and the method id, as
  `methodScaleOf` does today; validation of methods uses r̂.
- **R-4** The NPC reference curve's healing (today the world's AG18 efficacy in `referenceEnv`) reads the prior mean of
  the safety-training method, ē_AG18 = 0.54 (D1 §2.6 keeps the mean; NPC simple).

**From SPEC-LEVERS (D3)**
- **L-1** Deep-look triggers include a disagreement (H-4) and an incident on a trait the beliefs put low; the deep-look
  result can carry "blind spot found" and "checked, not found" per named spot.
- **L-2** The tell decision lists found blind spots as disclosable (the world effects of disclosure are D3's; the ×0.7
  "world learns" is cut).

---

## 7. Calibration impact and cleanup

**Calibration.** Nothing here is a heavy run; the checks are constructed cases and paper calculations. The
calibration session with the designer re-measures:
1. **Player Mis falls** (DL1). Probe (reference lineage, day-400 fixture, hard world D 1.65, 14 posts): with half of
   the real modes present Mis rises +0.01 (L 10) to +0.03 (L 5–8); with all of them +0.03 to +0.06. From SC a line
   also carries ~1.2 speculative modes, worth +0.05 Mis each plus SUCC growth (U18: +0.16/ω). Today the player's lines
   are **more misaligned than the NPC reference curve for the same recipe**, because the reference never had U-modes.
   After DL1 player and NPC run the same physics (frontier path principle). Expect fewer losses of control at the same
   choices, mostly from SC on.
2. **Fewer incidents**: the "unexplained" rows at disposition 0.25 go (each present mode added one hazard row).
3. **Alignment levels**: k keeps D's distribution exactly; E19 is ~5% weaker on average at easy and ~10–15% at hard;
   under C5 (a) the level no longer moves research payoff (AG18 healing ±22%). The win bands (easy ≥ 30%, normal
   10–30%, hard 1–10%) must be re-measured with the strongest bot, and the shift ±0.8 retuned if needed. That retune
   stays within the level's one parameter (`cap.hidden.alignmentShift`), so the presets keep their meaning.
4. **Reasoning readers**: the hidden λ2 cliff goes (D2's known rule instead). 16% of worlds no longer start with dead
   reasoning readers; latent reasoning now always disables them (was 84% of worlds); more than two CoT-pressured runs
   no longer kill them in 31% of worlds (OBF growth and the mask remain).
5. **Seeing**: blind-spot factors and odds are today's, but now persist after discovery (today discovery switched them
   off in the truth, including detection-gated removal). Removal on found lines is slightly lower than today.
6. **Beliefs only** (no truth change): k̂, r̂, C3's risk. They move predictions and ranges, and so the bots that read
   them (fix the bot, not the rules).
7. Registry and scenarios: `cap.hidden.realUModeRange`, `specUModeRange`, `specUModeScheming`, `edgeSchemingScale`,
   `saf.UMODES.*`, `saf.UMODE_ACT.*` deleted; `cap.hidden.difficultyExponent` now means ln k's scale (0.35: mean
   −2·0.35·s, sd 0.35√2); `doomThreshold` gets a registry id at its new home; scenarios.ts `LEVEL_NOTE` loses the
   `alignDifficulty` and `saf.AGENDAS` remarks.

**Cleanup list (for M12; DL9 does what the tasks above have not)**
- data/v2/umodes.ts (replaced by a 3-row blind-spot table); safety/umodes.ts (all but presence and the 3 factors);
  `UModeId`, `uModes` on bases and versions, `discoveredUModes`, `knowledge.revealedUModes`, `Incident.trueSource` as a
  U-mode, `apparent: 'unexplained'`, `outcomeDetail.uMode`; `UMODE_ACT`, `UMODE_X`; detection.ts U-mode lines;
  covert.ts `umodeSab`; actTable/incidents/covert `uModeContainMult`; investigations.ts `revealable`; readoutsIncidents
  and investigations "failure modes a case could find" lists (become named blind spots); view.ts `uModeCards` (if S0b
  has not), `safetyTruth` fields; Codex U-mode entries → blind spots.
- `HiddenWorld.latents`, `difficultyMult`, `uModePropensity`, `agendaEfficacy` (D1), `SafetyLatents`, `LATENT_KEYS`;
  latents.ts (cotAlive becomes the known latent-reasoning rule in pen_RSN, D2); common.ts λ2 shift on efficacy (D1); world/hidden.ts
  `drawLineageUModes`; findings.ts `requiresOk` λ1 (D1 removes findings).
- `edgeGrades`, `edgeRevealed`, `revealEdge`, `traitGraph`, `EDGE_NOTES`' E26 line (gradient hacking), the glossary's
  `traitGraph` and `agendaEfficacy` entries (D1), `alignDifficulty` term (rename to the end screen's k line).
- v1 data/world.ts `alignDifficulty` and the doomThreshold draw (moved), src/engine/types.ts and v2 types
  `alignDifficulty`.
- scripts: bots.ts world features (λ, ln D → ln k), control.ts (difficultyMult → k; agendaEfficacy pins → D1's draws),
  npcMisalignment.ts (latent bump → a k bump), estimates/safety.ts, directorEndings.ts, hygiene.ts, lint-hidden.ts
  (hidden names: `links`, `blindSpots`, `realism` truth), sabotage, safety-emu, safetyideas, safetyrates,
  safetyresearch, signals, successor, footholds, danger, data (`uModes = []` lines).
- Docs: V2-SPEC §3.5.1 and §3.5.5 marked superseded by this spec; design/OPEN.md § Safety items closed; GLOSSARY.
