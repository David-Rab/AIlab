# SAFETY readout audit (old tabs at 663e3a91 against the six new tabs)

Rule: a rework never drops a readout of something a mechanic still does, unless it is hidden truth. Demote (L2/L3), never delete.
Columns: old readout, old file, new home. RESTORED-HERE = put back by this pass. LINK-ONLY = only a link/prose dropped. ask = designer to decide.

| Old readout | Old file | New home |
|---|---|---|
| Detection grid (read chance per hidden goal by capability level) | Instruments | RESTORED-HERE: "by goal" chip on Overview Sight card opens SafetyDetection drawer |
| Capability vs sight-limit history chart (race chart, series Lmeasured/U, "sight limit if idea works") | Instruments drawer | RESTORED-HERE: second section of the detection drawer (data-test race-chart, u-point), same series and projection |
| What to watch for (symptom, catching channel, lever) | Control | RESTORED-HERE: collapsed section on Safeguards |
| Restraint levels cross-link from Framework | Hold | RESTORED-HERE: the rule's restraint term links to Safeguards |
| Foothold "removed automatically when its engineers are free", exfiltrated copy "only the hunt" | Control | RESTORED-HERE: "removing" / "hunt only" chips on Safeguards footholds (tooltip: engineers, days, AI staff off, OOM lost) |
| Next model's extrapolated reliability (column) | Instruments | RESTORED-HERE: "On the next run" row in each instrument tooltip |
| Trained against / waiting to be ported (footer counts) | Instruments | RESTORED-HERE: chips "trained against" / "to port" on the instrument row, only when true |
| Planted-to-real factor (x0.7 note) | Instruments | RESTORED-HERE: "Real use vs planted" row (the learned realism and its range) in the reliability tooltip |
| Loss-of-control tooltip: Certainty, Stop rate | Risks | RESTORED-HERE: rows in the big-number tooltip |
| Loss-of-control tooltip: Would try, Footholds known+unfound, backdoor reach, what the world survives | Risks | Overview chain factor tooltips and chart |
| Sight tooltip: "Against your internal model" / "Against the next run" gaps, "Validations under way" | Risks | RESTORED-HERE: Sight card tooltip rows |
| Sight curve, next-run point, 50% edge | Risks | Overview Sight card |
| Unstopped harm: acts/yr, range, 1-in-N, where, severity bins | Risks | Overview Unstopped harm card |
| Framework tile: hold / no hold, held rule, next capability rule + levels to go | Risks | Overview Framework card and Framework tab |
| Act table (Would try, Able to, Chances, Stop rate, Unstopped, severity, not-measured note) | Risks | By-act drawer (SafetyActs) |
| Footholds suspected/located count on the act table | Risks | By-act drawer footer |
| Deployment safeguard rows (slowdown, people) | Risks | Safeguards compare grid |
| Trait beliefs (best guess, 90% range, certainty, readings by kind, no instrument reads it, framework-line flag) | Model | Alignment tab rows and trait drawer |
| Risk family rows (highest trait, range, certainty) | Model | Alignment tab |
| Where beliefs come from (started from, evaluated, trained with, trusted watcher) | Model | Alignment tab sources |
| Evidence trail, counts-for weights, instruments that read the trait, "1 in N", weak-evidence notes | Model | Alignment evidence drawer |
| Notices tests, misbehaves x-y in real use, per-eval test vs real range | Model | Instruments > In tests vs real use |
| Real-use logs "higher in use than tests" per trait; "none yet on this model" | Model | Instruments tooltip rows; "none yet" RESTORED-HERE |
| Level selector, what each level stops/costs, level in force, edited mark, framework minimum | Restrain | Safeguards rows and compare grid |
| Item editors (monitor budget, control protocol, review, spot-checks, lockdown, misuse filter, restriction), locked reasons, watchers per job + watched share | RestrainItems | Safeguards Items drawer |
| Stop rate step by step, per act, "what binds" | Steps | Safeguards expanded AI staff row |
| Held now (training paused by you, frontier runs, holds + missing needs, Override) | Hold | Framework status strip and hold rows |
| Release checks depth, external evaluation, stop using a model | Hold | Framework tab |
| Rules: line editor, skill vs median expert/best human, needs, can-evade, belief top | Hold | Framework rules |
| Disclosure policy, must-report waiting + nearest deadline | Tell | Disclosure tab; waiting count also on Overview card and RESTORED-HERE in incident-count tooltip |
| "Went public before you chose", "disclosed by you" | Tell | RESTORED-HERE: incident-count tooltip (Incidents card header) |
| Findings you could disclose, public commitments | Tell | Disclosure tab |
| Incident timeline, severity, apparent cause, status chips, report clock, override | Incidents | Disclosure tab |
| Incident counts (open, looked into, went public) | Incidents | incident-count tooltip (open, waiting, public, disclosed, looked into) |
| Incident exposure (covered up / inside the lab / customers saw it), apparent-cause explanation, automatic environment fix | Incidents | RESTORED-HERE: "What happened" tooltip rows (fix was there) |
| Per-incident deep-look state | Incidents | RESTORED-HERE: same tooltip row |
| Per-incident "Look into this now" and "Stop using this model" buttons | Incidents | RESTORED-HERE: small actions on each Disclosure incident row (inc-look.<id>, inc-stop.<id>), same actions and refusal reasons |
| Deep looks list, running/waiting counts, before/after beliefs | Incidents | Instruments > Deep looks |
| Disagreements (two instruments far apart) | Instruments | Instruments > Deep looks header chip and tooltip |
| Instrument reliability (best guess, range, certainty, basis), main limits, validation history | Instruments | Instruments row and tooltip |
| Hidden goals you can read (per trait read chance, count at 50%+) | Instruments | Instruments > Hidden goals ("N of M at 50%+" count in the card header, tooltip has the old sentence: RESTORED-HERE) |
| Validation queue, methods at scale, policy toggles, validate buttons | Instruments | Instruments settings strip |
| Real-use logs row, watched share | Instruments | Instruments logs row |
| Results list and Publish buttons, publish policy | Instruments | Disclosure > Published results |
