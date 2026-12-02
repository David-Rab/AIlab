# Design docs

**Open items ("for later"): [OPEN.md](OPEN.md)** — the one list; add new ones there.

**Writing or changing a test: [TESTING.md](TESTING.md)** — cost follows importance, constructed cases, no heavy runs without asking. Audit 2026-11-28: [test-audit/TEST-AUDIT.md](test-audit/TEST-AUDIT.md).

## Live specs (what the game is)

| Area | Spec |
|---|---|
| Overall game (v2 base, sections updated by later work) | [V2-SPEC.md](V2-SPEC.md) |
| Models, research, products, safety (v3) | [MODEL-V3.md](MODEL-V3.md) |
| Safety (rework 2026-12, built): **the system as built** | [safety/AS-BUILT.md](safety/AS-BUILT.md) |
| Safety rework: plan, old map (historical), task log, safety stand-in, decisions for the designer | [safety/MECHANICS.md](safety/MECHANICS.md), [safety/TODAY.md](safety/TODAY.md), [safety/SAFETY-TASKS.md](safety/SAFETY-TASKS.md), [safety/STANDIN.md](safety/STANDIN.md), [safety/FOR-DESIGNER.md](safety/FOR-DESIGNER.md) |
| Model naming | [MODEL-NAMING.md](MODEL-NAMING.md) |
| Finance | [FINANCE-V3.md](FINANCE-V3.md) (governance, board, partners and starts superseded by corp) |
| Corporate structure, partners, lab kinds | [corp/CORPORATE.md](corp/CORPORATE.md), audit [corp/DEALS-AUDIT.md](corp/DEALS-AUDIT.md), tasks [corp/CORP-TASKS.md](corp/CORP-TASKS.md) |
| Market, customers, pricing | [MARKET-V4.md](MARKET-V4.md), sources [../research/MARKET-V4-sources.md](../research/MARKET-V4-sources.md) (the old [archive/MARKET.md](archive/MARKET.md) is superseded and not trusted) |
| Data centres | [DATACENTERS.md](DATACENTERS.md), calibration note [dc/CALIBRATION-NOTE.md](dc/CALIBRATION-NOTE.md) |
| Data, evals, amplify, continual learning | [DATA-TRAINING.md](DATA-TRAINING.md) (replaces MODEL-V3 §4.5–4.6, §9, §10); sources and the data-wall before-measurement in [data/](data/) |
| NPC labs | [npc/NPC-LABS.md](npc/NPC-LABS.md), sources [npc/CAST-2025.md](npc/CAST-2025.md), [npc/MISALIGNMENT.md](npc/MISALIGNMENT.md), [npc/TOOL-REQUIREMENTS.md](npc/TOOL-REQUIREMENTS.md) |
| UI | [ux/IA.md](ux/IA.md), [ux/TAGS.md](ux/TAGS.md) (notification tags), [ux/DESIGN-SYSTEM.md](ux/DESIGN-SYSTEM.md), [ux/GLOSSARY.md](ux/GLOSSARY.md) (generated), mockups in ux/mockups*, diagrams in diagrams/ |
| Outside world (governments, public, economy) | [world/OUTSIDE-WORLD.md](world/OUTSIDE-WORLD.md), sources [world/SOURCES.md](world/SOURCES.md), plans [world/PLANS.md](world/PLANS.md), UI proposal [world/ui/](world/ui/) (map: [world/ui/IA-WORLD.md](world/ui/IA-WORLD.md)), balance handoff [world/HANDOFF-BAL.md](world/HANDOFF-BAL.md) |
| Code architecture (layers, metrics guard, staged plan) | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Vision (medium and far) | [vision/README.md](vision/README.md), build target [vision/MEDIUM.md](vision/MEDIUM.md) |

## Workstreams in progress

| Workstream | Start here |
|---|---|
| Balance and calibration | [bal/HANDOFF-CALIBRATION.md](bal/HANDOFF-CALIBRATION.md), latest recap [bal/RECAP-2026-11-27.md](bal/RECAP-2026-11-27.md), task log [BAL-TASKS.md](BAL-TASKS.md) |
| Outside world (rebuild of governments, public, economy) | [world/WORLD-TASKS.md](world/WORLD-TASKS.md), spec [world/OUTSIDE-WORLD.md](world/OUTSIDE-WORLD.md) |

## History

[archive/](archive/) holds finished build logs, task files, audits and per-task notes, kept for provenance (code
comments cite them). Main entries: build logs PROGRESS, V3-BUILD, FINANCE-BUILD; task files V3-TASKS, DC-TASKS,
npc/NPC-TASKS; the R&D audit and its decisions (RD-AUDIT/, DECISIONS.md, the verbatim designer conversation
SESSION-HEAD.md); early structure and redesign drafts (STRUCTURE, REDESIGN, TECH-TREE, LIMITS, JANK-AUDIT); old UI
audits and plans (ux/); the market checkpoint report (MARKET-CP).
