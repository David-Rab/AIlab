# Data, evals, amplify and continual learning

Status: built (branch dataspec, tasks T1–T7, cleanup T8); waiting for the checkpoint run. Decisions in §9, build log in §10.
Sources for the data numbers: [data/R1-sources.md](data/R1-sources.md). This text replaces MODEL-V3 §4.5–4.6, §9 and §10.

Rule for every part: it works in every era (early, the data wall, automated research, ASI and after). A constant that is
really a 2025 snapshot is a bug.

---

## 0. What changed and why

| Area | Before | Now |
|---|---|---|
| Evals | Staff caps per suite, minimum 7 / 14 / 21 days at any AI level, one-hour rollouts always. | An eval is ordinary work: AI labour speeds it up, and long-horizon models cost more tokens to test. |
| Amplify | A separate action with its own fixed budget. | A grader choice on a post-training run. |
| Continual learning | A fixed 15% of the pool off the top. | A share the player sets, limited by how much fresh experience there is. |
| Data | 5 asset kinds × 9 domains × quality, tiers, filters, a "finite" web nobody depleted, synthetic data growing the stock to thousands of T. | One text stock and three levers. |

The old data system was heavy and did not matter: in RefBot games no base ever lost capability to repetition.

## 1. Evals: ordinary work

A suite is work on the safety research engineers' "evals" need plus inference compute plus a little engineer time.

- **Work**: staff-weeks per depth (basic 4, full 20, deep 45). AI labour raises the rate the way it does for other
  safety work. No per-suite staff cap and no minimum duration. Suites share the need in queue order; a new suite's
  estimate waits behind the unfinished ones.
- **Compute**: rollouts × tokens per rollout × the model's FLOP per token. Tokens per rollout = tokens per task-hour ×
  the model's believed 50% time horizon in hours (at least one hour) × `EVAL_SPAN` (1 [D]). "Believed" = the last measured
  horizon, else the forecast; never the hidden truth.
- **External evaluators**: a fixed human team (`EXT_EVAL_STAFF`) on purpose: outside review is policy friction, and its
  length is the price of an external report [E1].
- Depth (rollouts, elicitation), the release gate and auto-evaluate are unchanged.

Early, a suite takes weeks because people are few; late, AI labour makes the work short but long-horizon models make
the compute expensive.

## 2. Amplify: a grader choice

Amplify (iterated distillation and amplification, P18) is the "Graders" row on a post-training run: **Standard** or
**Teacher (Amplify)**, the teacher being the best full version on the chosen base.

- Same run as any post-training: RL budget light / standard / heavy as a share of the base's FLOP, pool share, setup.
  The gain follows the same RL curve. Needs P18 and a full model on the base; a distilled student cannot be amplified.
- Safety: the run's own RL share drives misalignment pressure, and traits compound ×1.1 per cycle.
- The old `idaCycle` action and its constants are gone. RefBot never amplifies.

## 3. Continual learning: a share the player sets, limited by fresh data

A stream keeps one version learning in place: each week a little continued pretraining and an RL refresh, on fresh tokens.
Only a full model can be streamed (not a distilled student), and the lab runs one stream at a time.

- **Share**: set with the same slider as a run (`setStreamShare`). The stream is a pool claimant like a run; when the
  pool is over-asked, runs and stream scale together.
- **Useful cap**: learning without new data only repeats, so the stream takes at most 6 × the model's active parameters ×
  fresh tokens per day ÷ (1 − q), where q is the RL part of its mix. Anything above stays in the pool. The cap grows with
  model size and with use.
- **Fresh tokens per day**: users' turns the data policy allows (the full conversation: their words and the replies,
  ×(1 + 295/441)) plus the lab's own AI staff work (all AI staff × 2000 h/yr × output tokens per work-hour; internal
  agent trajectories are the lab's own data, D4). Few users and no AI staff early: a small stream (about 9% of the pool at
  the start). Late, with huge internal agent use: large.
- No draw from the stock, no repetition penalty. The Runs panel shows the share, "useful up to X% of the pool today" and
  the gain a month.

## 4. Data: one stock, three levers


The player sees one number, the **text stock** S (effective tokens), and has three levers: the **data policy**
(none / standard / broad use of consumer users' data), **licences** (buy text) and the **hazard filter** (a toggle on
the base).

### 4.1 The stock

**S = real text × (1 + κ) × P21's worth**, where real text = public web + licensed text + 0.2 × users' words.

- **Public web**: about 100T of quality-adjusted text in mid-2024 (Villalobos et al. 2024), growing 7%/yr (Epoch's
  assumption, range 0–10%). The same for every lab; reading does not deplete it, so it gives no edge and sets when the
  wall arrives.
- **Licensed text**: cash, one price per token ($2B per T [D]), delivered after 60 days. The web copyright licence is a
  separate legal deal.
- **Users' words**: what consumer users type, kept under the data policy, counts at 0.2 (the web's quality
  adjustment). Business and API customers' data is off-limits. Model replies feed no stock; they only feed continual
  learning (§3).
- **Rephrasings**: automatic. A small model (the lab's cheapest) rewrites real text, and the stock holds up to κ times
  as many rephrased tokens as real ones (κ = 2 [D]; P10, the synthetic data flywheel, adds 2). The compute is small
  (about 100 H100e at the start) and neither charged nor shown as a line; the stock's tooltip mentions it. Rephrasings
  carry the writer's traits (the base imitates them at their share of the draw, κ/(1 + κ)).
- P21 (data efficiency) multiplies the whole stock.

Start: S about 411T. The base draws its tokens from the sources in proportion to their part of S.

### 4.2 The data wall

A base needs D = parameters × tokens per parameter. If D ≤ S nothing is lost. Beyond that it repeats, with the
Muennighoff law (up to about 4 epochs nearly free, beyond about 16 worthless). That repetition term is the only data
term in G. The blueprint and the Data panel read "uses D of S (x passes), capability lost y". There is no separate
quality term (`fQ` is gone).

### 4.3 What else reads data

- **Specialisation** comes only from RL environment suites (per family). The pretraining domain mix is gone; expert
  human data belongs to each suite.
- **AI-related share of the training data** (safety signal S5) is per source (`AI_SOURCE_FRAC`).
- **Hazard filter**: one toggle on the base. BIO and CYBER −0.2433 OOM; the open-weights safeguard 0.5.
- **U01** (subliminal trait transfer) presence has no data term.
- Research: codeMath and scienceData are removed; multimodal stays (it gates product tools, P06, P22) without its
  preset unlock; P10 has no prerequisite.

### 4.4 Later

Physical-world data (robots, wet labs) for PHYS and BIO: the post-ASI bottleneck. See OPEN.md.

---

## 5. RefBot

- **Stream**: sets its share to the stream's useful cap.
- **Data**: before a base it reads the stock. If the base would repeat, it prices the licences that bring it to 4 / 2 / 1
  passes against the capability recovered, ((10^ΔOOM − 1) × the run's compute cost), and buys the best that is worth
  the price, is affordable and leaves at least 5 quarters of runway. One round per base; it waits for delivery and never
  shrinks the base. It never touches the data policy or the hazard filter.
- It never amplifies.

## 6. Checks

Constructed cases (no played games): `scripts/v2/evals.ts` (duration falls with AI labour, tokens double with the horizon,
external unchanged), `effective.ts` (teacher-graded run costs b × base FLOP, gain on the RL curve), `idle.ts` (stream =
min(share × pool, cap), cap doubles with parameters, no fresh tokens → no stream, over-ask scales together), `data.ts`
(S = real × (1 + κ), D ≤ S loses nothing, repetition follows Muennighoff, hazard filter, P21, users' words 0.2),
`signals.ts` (S5 per source, S6 0), `botdata.ts` (the bot's licence rule).

## 7. Calibration movers

Calibration is a session with the designer. What moved (rows in OPEN.md): eval timing without the floor, the stream
share equal to its cap, the fQ drag gone (RefBot bases from 2026 +0.08 to +0.11 OOM), the reference split's synthetic share
folded into experiments (56%), copyright exposure priced on the true web, and whether the wall binds in the 2030s.

## 8. Not yet regenerated

`save.ts` SCHEMA_REV, fixtures, golden files and the uitest runs are done at the checkpoint.

## 9. Decisions (designer, 2026-12-01)


- **E1 yes**: external evaluators stay a fixed human team (outside review as policy friction).
- **D3 yes**: remove the three research nodes that only unlock data mix presets (codeMath, scienceData, multimodal).
- **D3 amended (designer, 2026-12-01)**: the multimodal node stays (it also gates product tools, P06 and P22); only its preset unlock goes. codeMath and scienceData are removed.
- **U01 (designer, 2026-12-01)**: subliminal trait transfer's presence is again raised by synthetic data, now ×(1 + 0.5 × the base's synthetic share relative to the old preset's), up to ×1.5 (built in T5). Superseded: T8 removed the link (the synthetic share is now κ/(1+κ) for every lab, which would have raised U01 ×1.5 for everyone); U01 has no data term.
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
| T8 cleanup | dt-clean | Sonnet high | merged: U01 data link removed (it would have raised U01 x1.5 for every lab), dead registry rows and glossary regenerated, docs rewritten; then the checkpoint (ask designer) |
| Checkpoint | dataspec | Sonnet + lead | done 2026-12-01: SCHEMA_REV 134, fixtures, golden trace, full tier + UI test (stale checks fixed: EV9 cumulative, uitest split editor/attr/D3, flow baseline; complexity fixed); master's own failures left (metrics FeatureTip, distribution S2); games ~15–25% slower than master (finance 120 vs 106 CPU-s, directorEndings 67 vs 54) |

Merge plan: each task branch merges into `dataspec`; one checkpoint run (asked first) before `dataspec` → master.
