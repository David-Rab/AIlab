# Data, evals, amplify and continual learning (spec draft for review)

Status: approved 2026-12-01 (designer: direction in session, decisions E1, D3, D4 in §9). Build log: §10.
Read at master 366f24b0. Mechanism maps it rests on: C:\tmp\dataspec\A-data-mechanics.md (data),
B-training-evals-stream.md (evals, amplify, stream), C-datawall.md (measured data wall, RefBot, tl-central and tl-slow).

Rule for every part: it must work in every era — early (2023–25), the data wall, automated research, ASI and after.
A constant that is really a 2025 snapshot is a bug (memory: game spans to ASI).

---

## 0. Why

| Area | Today (code) | Problem |
|---|---|---|
| Evals | Work ÷ capacity, but each suite has a staff cap (4 / 10 / 15) and AI labour only frees people: minimum 7 / 14 / 21 days at any AI level. Rollouts are always one-hour tasks. | Frozen 2025 numbers. In 2032 a superhuman AI lab still waits two weeks, and an eval of a model that works for a month costs the same tokens as in 2025. Unlike every other job in the game. |
| Amplify | A separate action with a fixed RL budget (0.15 × base FLOP), ignores the post-training budget choice. Default pool share 0.3 reads as a fixed cost. | A second, rigid copy of post-training. The bot never uses it. |
| Continual learning | A fixed 15% of the training pool, taken off the top, for any model. Draws its tokens from the pretraining portfolio. | The player can't set it. Cost doesn't scale with the model, and nothing limits it to what's useful. |
| Data | 5 asset kinds × 9 domains × quality, licence tiers by domain, three quality terms, filters as slice edits. The "finite" web is a constant 270T nobody depletes. Passive synthetic data grows the stock 311T → ~5,000T by 2028. | Heavy and doesn't matter: in RefBot games (central, slow) no base ever lost a bit of capability to repetition; the bot never touches a data action. |

---

## 1. Evals: ordinary work

An eval suite is a job like any other: work on the evals need plus inference compute, plus a little engineer time.

- **Work**: research-engineer team-weeks per depth (unchanged: basic 4, full 20, deep 45 staff-weeks). It runs on the
  safety research engineers' 'evals' need in the player's order, and **AI labour raises its rate the way it raises
  other safety work** (the safety labour CES). No per-suite staff cap, no "frees people but not shorter" rule. Several
  suites share the need in queue order.
- **Compute**: rollouts × tokens per rollout × the evaluated model's FLOP per token, from the safety line (unchanged).
  **Tokens per rollout scale with the model's time horizon**: a benchmark that measures a horizon h needs tasks around
  h long, so tokens per rollout = tokens per task-hour × the model's believed h50 (hours) × `EVAL_SPAN` [D, ≈1], floor
  one hour. Believed h50 = the version's last measured horizon, else the forecast of its run (never the hidden truth).
  A new constant `EVAL_TOKENS_PER_HOUR`, separate from the AI-staff costing constant it shares today (that one stays,
  so Stage 1 labour numbers don't move).
- **Engineers**: harness work on the build queue (unchanged).
- **Depth**: rollouts per benchmark (noise ∝ 1/√rollouts) and elicitation (unchanged).
- **External evaluators**: their own fixed human team (`EXT_EVAL_STAFF`, unchanged). This stays a human bottleneck on
  purpose: outside review is policy friction, and its length is the price of an external report [E1].
- **The release gate** (safety framework depth) and auto-evaluate (re-test after 30 days or a 0.25 OOM change) are
  unchanged.

Result across eras: early, a suite takes weeks because people are few; late, AI labour makes it short in work but
long-horizon models make it expensive in compute.

## 2. Amplify: a post-training option

Amplify (iterated distillation and amplification, discovery P18) becomes a **grader choice on a post-training run**:
"graded by a teacher" (the lab's best model) instead of the standard graders.

- Same design as any post-training run: the RL budget (light / standard / heavy as a share of the base's training
  FLOP, so it scales with model size), the environment focus, the pool share slider. Its gain follows the same RL
  curve, so the preview shows when more budget stops helping (the curve's ceiling).
- Starts from a full version (a distilled student can't be amplified, as today).
- Safety: misalignment pressure from the run's own RL share (not a fixed 0.15) and the ×1.1 compounding per cycle,
  as today.
- Removed: the `idaCycle` action, `IDA_RL_SHARE`, its own default pool share, setup and operations constants.

## 3. Continual learning: a rate the player sets, capped by fresh experience

A stream keeps one version learning in place. Each week it does a little continued pretraining and an RL refresh
(unchanged), on **fresh** tokens.

- **Rate**: the player sets the stream's share of the training pool with the same slider as a run. The stream is a
  pool claimant like any run (scaled with the others when the pool is over-asked), not a fixed 15% off the top.
- **Useful cap**: learning without new data only repeats. The stream's useful compute per day is
  6 × model parameters × fresh tokens per day × (1 + its RL : pretraining ratio). Compute above the cap is not taken
  (it stays in the pool). So cost scales with model size (bigger model, more FLOP per token learned), and the cap
  grows with use.
- **Fresh tokens per day** = consumer usage the data policy allows (§4.3) + the lab's own AI staff work (internal
  agent trajectories are the lab's own data, no policy needed). Early, with few users and no AI staff, the stream is
  small; late, with huge internal agent use, it can be large.
- Its tokens are new by definition: no draw from the pretraining stock, no repetition penalty.
- The preview shows the gain per month and "useful up to X% of the pool today".
- Removed: `STREAM_POOL_SHARE`, the fixed off-the-top share, the stream's portfolio draw.

## 4. Data: one stock, details where they matter

![Data flow](diagrams/DT1.png)

```mermaid
flowchart LR
  WEB[Public web<br/>world stock, grows slowly] --> S
  LIC[Licences<br/>cash → tokens] --> S
  SYN[Synthetic<br/>compute + teacher] --> S
  USE[Consumer usage<br/>× data policy] --> S
  USE --> F
  AGT[Own AI staff work] --> F
  S[Text stock<br/>effective tokens] --> BASE[Pretraining a base<br/>repetition if tokens > stock]
  F[Fresh experience<br/>tokens per day] --> CL[Continual learning cap]
  EXP[Expert human data<br/>cash] --> SUITE[RL environment suites<br/>per family: specialisation]
```

### 4.1 The text stock

One number: **effective tokens** S = Σ over sources of tokens × worth. A base needs D = N × tokens-per-parameter;
if D exceeds S it repeats, with the existing Muennighoff law (up to ~4 epochs nearly free, beyond ~16 worthless).
That repetition term is the only data term in G. Readout on the blueprint: "data wall: this base uses D of S
(x epochs), capability lost y". The Data panel shows S by source and its growth.

Sources:

| Source | How | Worth per token | Notes |
|---|---|---|---|
| Public web | free, the same world stock for every lab | 1 (the reference) | Grows slowly over time [R1: source the rate]. Reading doesn't deplete it; every lab has it, so it gives no edge: it sets when the wall arrives. |
| Licences | cash, one price per token, delivered after a delay | w_lic [D, >1: curated text] | No domain tiers. The web licence (copyright) stays as it is: a legal deal, not tokens. |
| Synthetic | a compute line + a teacher model | grows with the teacher, capped (P10 raises the cap) | **Saturates**: one teacher's data repeats its knowledge, so its effective tokens follow the same repetition form against a diversity scale tied to the teacher [R1]. This is the long-run escape from the wall and the one place with real detail. |
| Consumer usage | live consumer products × the data policy (none / standard / broad) | w_use [D] | Privacy and trust trade-off, as today. Business and API customers' data is off-limits (their contracts), as today. |

### 4.2 Quality

Counted once, as worth per token in S. The separate quality term in G (`fQ`) and `Q_REF` go. The **quality filter
becomes a pretraining idea** (a recipe efficiency gain, as filtering is in the literature), not a per-asset property.
P21 (data efficiency) keeps multiplying every token's worth.

### 4.3 Specialisation

Only through RL environment suites (unchanged: per family, fidelity, transfer to domains). The pretraining domain mix
and the specialisation it gave (s_d,data, `ALPHA_DATA`, `SPEC_CAP`, `REF_SHARE`, mix presets, `REFBOT_DATA_SHARES`)
go. The per-domain field on builds stays for research ideas' domain effects only.

### 4.4 Things that read domains today, with their direct replacement

- **AI-related share of the training data** (safety signal S5): per source instead of per domain. Web, licensed and
  synthetic use the AI-related share their 2025 mixes give today (computed once), usage uses its own share; the
  value at the start is unchanged.
- **Hazard filter**: one toggle on the base. Effect as measured today: BIO and CYBER −0.26 OOM, and the
  open-weights safeguard 0.5. No slice edits.
- **Expert human data**: owned by each suite (its hours and fidelity), out of the pretraining portfolio.

### 4.5 Removed

Domain mix per asset and per base, licence tiers by domain, per-asset quality, `fQ` and `Q_REF`, the quality filter
as a toggle, the slice draw, `inheritsTraits` (never read), the research nodes that only unlock mix presets
(codeMath, scienceData, multimodal) [D3], the passive synthetic share as a hidden default (synthetic becomes
a compute line the player sets, default 0 for a new lab; RefBot sets it).

### 4.6 Later (OPEN.md)

Physical-world data (robots, wet labs) for PHYS and BIO: the post-ASI bottleneck, grows at physical rates, can't be
synthesised. Not in this round.

---

## 5. Research task first (R1)

Primary sources only (memory: primary sources). One Sonnet-high agent, ~60 min, output a short source note:
1. Growth of the public text stock per year (Villalobos et al. 2024 and Epoch's updates), and whether AI-written text
   changes its worth.
2. How much synthetic data is worth as it grows: rephrasing (Maini et al. 2024), phi-4, accumulate-vs-replace
   (Gerstgrasser et al. 2024), model collapse (Shumailov et al. 2024), any result on diminishing value of more
   synthetic tokens from one teacher. Goal: the diversity scale's form and size, or "no source" (then [D]).
3. Licensed data worth and price per token (any public deal sizes).

---

## 6. Calibration and bots

- Expected movers: the eval floor going (RefBot's eval timing moved SC dates before, a known knife edge), `fQ` going
  (today −0.08 to −0.11 OOM from 2026), synthetic saturating (the wall may start binding in the late 2020s or 2030s).
- **RefBot must manage data** once the wall can bind: set the synthetic line and licences from the blueprint's
  data-wall readout (fix the bot, not the rules). It must also set the stream rate and may use amplify.
- Calibration is a session with the designer after the build, not part of the tasks.

## 7. Checks (good-tests rules: constructed cases, no played games in quick)

- Evals: duration falls as AI labour on the evals need rises; tokens per rollout double when the believed h50 doubles;
  external suites unchanged.
- Amplify: a teacher-graded post run with budget b costs b × base FLOP; its gain is on the RL curve.
- Stream: compute taken = min(share × pool, cap); cap doubles with params at equal fresh tokens; zero fresh tokens
  → zero stream.
- Data: S sums the sources; a base with D ≤ S loses nothing, D = 4S loses about what Muennighoff gives; synthetic
  tokens' effective count flattens.
- Removed checks rewritten, not deleted silently: the EV duration checks, the stream-share lint, the data.ts suite.

## 8. Tasks (each its own worktree; Sonnet high unless named)

| # | Task | Notes |
|---|---|---|
| R1 | Sources for §5 | before T5 |
| T1 | Evals as ordinary work (§1) | engine + data + checks |
| T2 | Amplify as a post-training grader (§2) | engine, safety traits, UI action, glossary |
| T3 | Continual learning rate and cap (§3) | engine, pool, UI slider, bot |
| T4 | Data: remove domains and quality terms, direct replacements (§4.2–4.5) | Opus high, reason (c): touches capability, safety signal S5, suites, saves |
| T5 | Data: stock, web growth, synthetic saturation, wall readout (§4.1) | after R1 and T4 |
| T6 | Data panel and blueprint readout (UI) | good-ui; after T5 |
| T7 | RefBot: data, stream, amplify | after T3, T5 |
| T8 | Cleanup: dead code, glossary, OPEN.md, docs (MODEL-V3 §4.5–4.6, §9, §10 point here) | last |

## 9. Decisions (designer, 2026-12-01)

- **E1 yes**: external evaluators stay a fixed human team (outside review as policy friction).
- **D3 yes**: remove the three research nodes that only unlock data mix presets (codeMath, scienceData, multimodal).
- **D3 amended (designer, 2026-12-01)**: the multimodal node stays (it also gates product tools, P06 and P22); only its preset unlock goes. codeMath and scienceData are removed.
- **U01 (designer, 2026-12-01)**: subliminal trait transfer's presence is again raised by synthetic data, now ×(1 + 0.5 × the base's synthetic share relative to the old preset's), up to ×1.5 (built in T5).
- **D4 yes**: the lab's own AI staff work counts as fresh experience for continual learning (§3).

- **R1 decisions (designer, 2026-12-01, from design/data/R1-sources.md)**:
  - (a) Public web starts at ≈100T (Villalobos et al. 2024 quality-adjusted stock; the old 300T was their
    repetition-adjusted figure, so the game's own repetition law counted repetition twice) and grows 7 %/yr (Epoch's
    assumption, range 0–10 %). The same stock for every lab.
  - (b) Synthetic data is one lane, rephrasing: effective synthetic tokens = K·(1 − e^(−generated/K)), K = κ × the lab's
    real (non-synthetic) text, κ = 2 [D]; P10 (synthetic data flywheel) raises κ. About 1 kept token per generated
    token; generation cost = a small rephrasing model's FLOP per token (bigger teachers don't help rephrasing). Replaces
    the teacher-quality rule and SYN_OVERGEN.
  - (c) Licence price per token is [D], below the ≈$22B per T tokens implied by the Bartz settlement (a damages
    figure, not a market price).
  - (d) Usage splits into human-written text (worth as web) and model replies (worth as synthetic).

- **T5 follow-ups (designer, 2026-12-01)**:
  1. Rephrasing is automatic: an 8B rephraser fills the cap within days at negligible compute, so the stock always
     holds rephrasings up to K; their small compute cost is shown, no synthetic compute slider.
  2. The generate-data job goes; the writer of rephrasings (whose traits they carry) is the lab's cheapest model.
  3. Users' words count at the web's quality adjustment (×0.2, 100T of 510T raw, Villalobos et al. 2024).
  4. Continual learning's fresh tokens include users' turns (×295/441 on top of replies).
  5. Copyright exposure priced on the true web (≈107T) is accepted; flagged for the money calibration.

- **Keep data simple (designer, 2026-12-01)**: the player sees one number (the text stock) and has three levers: data
  policy, licences, hazard filter. Rephrasing is the closed form S = real text × (1 + κ), real text = web + licensed +
  0.2 × users' words; no tracked synthetic tokens or assets, model replies don't feed the stock (only continual
  learning's fresh tokens). U01's synthetic share is κ/(1+κ). This supersedes the saturation curve in R1 (b).

- **T5b leftovers (designer, 2026-12-01)**: (a) the reference compute split's synthetic share folds into experiments
  (the AI Futures Model counts synthetic data inside experiment compute: 35% + 21% = its 56%); a calibration mover for
  the calibration session. The rephrasing compute cost is neither charged nor shown (≈100 H100e at the start); the stock's
  tooltip mentions it.

## 10. Build log

| Task | Branch | Model | Status |
|---|---|---|---|
| R1 sources | (none; note design/data/R1-sources.md) | Sonnet high | done; decisions (a)–(d) in §9 |
| T1 evals | dt-evals | Sonnet high | merged 31249203; moves calibration (no eval floor; long-horizon evals cost more) |
| T2 amplify | dt-amplify | Sonnet high | merged 718fdb1a; teacher = best full version on the chosen base; RefBot never amplifies |
| T3 stream | dt-stream | Sonnet high | merged 4c89cd9b; AI staff work = all AI staff FTE × 2000 h/yr (D4); a version without a base uses fpt/2 as N; start cap ≈ 9% of pool |
| T4 data removal | dt-data | Opus high (c) | merged; one stock, fQ / domain mix / quality toggle gone, S5 per source, hazard −0.2433 OOM BIO/CYBER, expert data on suites, one licence ($2B/T placeholder); reference base G unchanged, RefBot bases +0.08–0.11 OOM from 2026 (fQ drag gone); note C:/tmp/dataspec/T4-data.md |
| T5 stock | dt-stock | Opus high (b) | merged; web 100T mid-2024 × 1.07/yr (no crawl coverage), rephrasing lane K·(1 − e^(−G/K)) with K = 2 × real text (P10 +2 per unit), 8B rephraser at serving utilisation, usage = human turns (295/441) + replies to generated, U01 presence by synthetic share; start S 310T → 156T; note C:/tmp/dataspec/T5-stock.md |
| T5b stock follow-ups | dt-stock2 | Sonnet high | done; rephrasings automatic and untracked (S = real x (1 + kappa), real = web + licensed + 0.2 x users' words), no synthetic split line, no generate-data job, writer = cheapest model, stream counts users' turns raw; note C:/tmp/dataspec/T5b.md |
| T5b | dt-stock2 | Sonnet high | merged c91da348; S = real × (1+κ) × P21, start S 411T; writer = cheapest model; open: the reference synthetic compute share (21–28%) now idle; rephrasing cost display only (~100 H100e) |
| split fold | dataspec (lead) | — | 98f24c13: synthetic share → experiments, DAY0_EXPERIMENT_SHARE 0.56 |
| T6 Data panel | dt-ui | Sonnet high | merged; one headline stock, sources card with levers in their rows, data-wall gauge; blueprint one line. Lead fix 86c5c515: eval estimate queues behind unfinished suites (was 'a year' whenever suites were queued) |
| T7 RefBot | dt-bot | Sonnet high | merged; stream share = useful cap; licences bought by value ((10^Δ − 1) × run compute cost vs price; 4/2/1-pass sizes), runway ≥ 5 quarters, one round per base; never shrinks the base |
| T8 cleanup | dt-clean | Sonnet high | running (U01 link removed, dead code, lints, docs as built, OPEN rows) |
| Checkpoint | | | after T8: ask designer (SCHEMA_REV, fixtures, golden, uitest, full tier, a few bot games) |

Merge plan: each task branch merges into `dataspec`; one checkpoint run (asked first) before `dataspec` → master.
