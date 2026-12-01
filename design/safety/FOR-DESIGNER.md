# Safety rework: decisions and findings to present before the master merge

Designer (2026-12-01): "keep going, I trust you on the controls and checkpoints. Collect major decisions for the end to
present to me, right before we merge to master (after we ran the tests and everything). The CPU is yours."

So the lead runs W5–W13 and the checkpoints without stopping, decides within the approved plan (MECHANICS, the four
specs, CHOICES), and lists here every decision of consequence taken on the way, plus findings for the calibration
session. Presented as one page (with screenshots for UI) before `saf` merges to master.

## Decisions taken by the lead (designer to confirm or reverse)
| # | When | Decision | Why | Reversible how |
|---|---|---|---|---|
| 1 | R5c | The gatekeeper's end-check bonus scales with its owned strength (0.2 at the published value, cap 0.3) instead of +0.2 plus +0.1 when a hidden programme efficacy was high | the old rule read a hidden value; owned items carry their own strength | restore a flat bonus in control.ts storeEndCheck |
| 3 | R6 | The old 'sabotaging AI wastes part of its own labour so threatening safety lines slow down' rule is deleted; sabotage is now only rigged test readings and dud ideas (your approved A3) | counting both would double-count sabotage | re-add a labour cut in lineProjects |
| 4 | R6 | A rigged reading is lifted by 2 standard errors of the small test on both the small and the frontier test | the spec's '2 SE' only lifted duds at the small test; at the frontier test the noise is 5% of the result | change RIG_BETA or the frontier shift |
| 5 | H10 | When your framework requires no release evaluation, a new model is released the day after it's made (was the same day) | a model must have its alignment state before anything reads it; the alternative created a placeholder 'trusted' model | none needed (one day) |
| 6 | H9 | Beliefs: internals and formal-check instruments get no 'blind spot floor' unless trained against; repeated readings keep the most precise ten per kind | consistent with 'unnamed blind spots never enter beliefs' (D3) | add an unknown-unknowns floor value |
| 7 | R9 | The 49-row findings catalogue is gone: every safety result is one record; side finds (naming a blind spot 15% when a live model has it / 5%, an internals 'spill' 10%) are design values | one machine and one vocabulary (M2) | tune the side-find odds |
| 8 | R9 | Two catalogue-only effects are gone: the jailbreak ×3 misuse demand and the forensics 'benign' weight in cases | only the deleted catalogue set their flags | re-add as mechanisms if wanted |
| 9 | DL6b/H9b | Readings of near-zero traits are noisy and clamped at 0, which biased beliefs (and the learned world difficulty) about +0.1 too high; both now treat a 0 or 1 reading as 'at most' / 'at least' (censored) | the approved belief rule must be unbiased; the world-difficulty estimate had drifted to 2× the truth | none: a correctness fix |
| 10 | H11 | Safety is one daily system; a framework hold (and its auto-raised safeguards) takes effect the next day, not the same day | the approved spec's single daily step (§2.12); a run launched on a trigger day trains one day before pausing | add a minimal holds system before runs |
| 11 | L2 | Monitors cost a share of the watched work's own compute (shown as its slowdown), and the watcher is the trusted model that leaves the least believed harm — which can be a copy of the watched model itself when cheaper watchers are too weak | approved C2; the rule is the stop function itself | pin a watcher with an edit |
| 12 | L6 | Deep looks: almost every incident counts as 'surprising' (believed rates are tiny), so each opens a look | incidents are rare, so this costs little | raise the surprise threshold |
| 13 | L8 | Automatic environment hardening triggers on reward-hacking or proxy-gaming incidents only (not on 'notices tests'), at most once per 90 days per family | the spec's table; avoids repeated passes on one environment | add TGAME to ENV_FIX.traits |
| 14 | L10 | Withholding a found blind spot or hidden-goal evidence costs nothing (only incidents have legal clocks and cover-ups); the old 'keep it quiet' event that added a cover-up is gone | the spec's policy 'None: nothing'; a default policy shouldn't punish every player | let withheld items risk exposure later |
| 16 | L3 | A change of restraint level, model or watcher reaches AI work and revenue one day later (safety writes its outputs once a day; everything else reads them) | safety as one unit with outputs as state (approved M13) | none needed |
| 17 | L5 | When a framework rule triggers, the deployment's restraint level is raised automatically to the rule's minimum and your own pick is restored when no rule asks; with evaluator 'none', a Critical rule still orders independent evaluators | approved §3.4; prevents a deadlock where nothing can provide the required evidence | change a rule's minimum level or override |
| 18 | L14/cleanup | Your AI staff start at Standard (5% monitoring budget, 2% spot-checks, no human review) instead of today's Light + review | the approved spec's default; review is a Strict-level item | pick Light in Restrain |
| 19 | L14/cleanup | The reference bot no longer overrides framework holds automatically (it did 5 times in 400 days, each costing morale and a red flag); the race bot still does | fix the bot, not the rules; dropping it changed neither capability nor research speed | restore answerFramework in RefBot |
| 20 | L14 | Monitor upkeep for engineers scales with the monitor's budget (0.4 team-weeks/week at Standard's 5%) | the old flat line left small labs short of engineers | none |
| 15 | L10 | The monitorability pledge is now only a public promise; it no longer halves how fast models learn to obfuscate their reasoning | approved §E: training physics shouldn't depend on a promise | none |
| 2 | R5c | Negative research findings (e.g. 'control protocols underperform at high capability') no longer lower owned safeguards' strength; weak tools read weak in their own tests instead (SPEC-RESEARCH §2.12) | one machine: a result's strength is its own measured truth | R9 can turn such findings back into events |

## Already decided by the designer during the build
- 2026-12-01: unlock projects' fitted effort ×0.5 (`UNLOCK_EFFORT_REFIT`) so capability milestones keep their timing.
- 2026-12-01: CPU time over budget deferred (not part of this rework).

## For the calibration session (after the merge)
- Framework (L5): when the misalignment or AI-R&D rule triggers, your AI staff go to Strict (slowdown ~7%) and training waits for a concluded deep look (C5) — training pauses will appear.
- Restrain (restrain.png): a product at Standard pays ×0.91 capability for its misuse classifiers; Locked down cuts 75% of usage. Check the classifier cost against its source.
- Monitor upkeep: every watched AI staff job now carries a flat engineer upkeep line (0.4 team-weeks/week), which leaves the small breakaway start short of engineers in its first quarter (decided in L14; see SAFETY-TASKS).
- RefBot staffs 1 safety science team against 26 capability teams at day 900 (research-day900.png) — bot behaviour to fix in L14 before judging safety research pace.
- Beliefs (H9): at day 400 your ranges are narrower and centred on the truth (the old code fed near-useless monitor readings back into evaluations). RefBot's 7.7% monitor coverage makes live monitoring nearly uninformative.
- Sabotage (R6): rates and visibility changed; give-ups no longer lower your believed programme odds.
- Hidden world (DL3): one link factor k replaces six latents; world draw order changed; E19 (successor/AF chain) 5–15% weaker in hard worlds; rival healing no longer varies with the alignment level. Rival misalignment at ASI: 0.31 / 0.45 / 0.53 / 0.57 (easy / medium / central-hard / hard).
- Escapes (H6, choice B2): now depend on the watchers' catch; a caught escape is stopped; hidden copies surface only through their traffic → the rogue ending's frequency moves.
- F6 persistence of scheming through standard safety training (was 64–66% vs the sourced ~80%): healing now reads the owned Safety training item's per-world truth (R5b); seed-1 probe 0.78 → 0.68.
- Readings changed (H8): release evaluations read once per evaluation, internals read at release, monitor noise follows √coverage, the hidden audit and research readings are gone.
- Safety research pace (A1) and the version law (two [D] values, r = 0.25, μ₁ = 0.15 logit; R4).
- Internal stop rates fell (½ coverage floor removed, H4); RefBot funds monitors at 7.7% coverage → fix the bot.
- Day-900 RefBot fixture: believed sight limit "none" (only weak start instruments).
- Player misalignment slightly lower (folded failure modes, DL1); win bands per alignment level re-measured.
- Rival misalignment at ASI moved (world draw order; the old pins were calibration in a test).
