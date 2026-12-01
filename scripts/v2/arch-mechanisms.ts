// The player lab's mechanisms as a causal model (architecture work, design/ARCHITECTURE.md; units in
// design/arch/INPUT-REVIEW.md). Pure data, written from the game's design, not its code structure, so the designer can
// decide how to split the lab into parts that can be understood and calibrated on their own. It is an INVENTORY: no
// parts or groupings are proposed here.
//
//   QUANTITIES  every number a lab mechanism reads or writes, in game terms. `kind: 'choice'` = a player lever.
//               `outside` = it belongs to an outside unit (the lab's boundary); those units' own mechanisms are not
//               modelled. `statePaths` = where it lives in the game state: paths at depth <= 3 use the notation of
//               design/arch/INPUT-MAP.md ([] each element, {} an id-keyed record); deeper ones are plain engine paths.
//               `targets` = ids in balance/targets.ts whose statement checks this quantity.
//   MECHANISMS  one causal step a designer would name and could tune on its own. `spec` = the design doc and section;
//               `code` = what runs (src/engine/v2/...). Where the spec and code differ, `what` describes the code and
//               `note` says how it differs; a mechanism found in only one of them says so in `note`.
//
// Sources, in order: design/MODEL-V3.md, design/FINANCE-V3.md, design/corp/CORPORATE.md, design/DATACENTERS.md,
// design/archive/MARKET.md (lab side), design/V2-SPEC.md (lab sections), design/world/OUTSIDE-WORLD.md §8 (the player's levers);
// the engine's registry (src/engine/v2/core/registry.ts SYSTEMS, ACTIONS) and the lab systems/actions it lists;
// balance/targets.ts (133 targets); design/arch/INPUT-MAP.md (recorded paths).
// Left out by the brief: UI-only code, bots, the events catalog text, endings (Retire, ending checks).
// Cadence: the cadence of the step itself; an action-started process that then runs on a clock gives the clock.
// Granularity (lead's call while reading): a step that crosses the lab's boundary, or is driven by its own lever, is its
// own mechanism, so the count (88) is above the brief's 40-80. Distress options, and disclosure with leaks, were merged.
// Targets not tagged here check outside units only (economy, product-market reach and prices, chip supply, rivals'
// finance), bots' win rates or headlines.
// Not covered: events with choices (the director's catalog: DPA pooling, clearances, merger offers…) except where a lab
// number they set is listed as a boundary input.
// Written 2026-11-29 (branch mech, from master 333a54ad).

export type QuantityKind = 'stock' | 'rate' | 'level' | 'price' | 'choice'; // choice = a player decision variable (a lever)
export interface Quantity {
  id: string;
  label: string; // game terms, <= 4 words
  unit: string;
  kind: QuantityKind;
  outside?: string; // unit id if it belongs to an outside unit
  statePaths: string[];
  targets: string[];
}
export interface Mechanism {
  id: string;
  label: string; // <= 6 words
  what: string; // <= 30 words, the causal rule in plain words
  inputs: string[];
  outputs: string[]; // Quantity ids
  cadence: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'on action' | 'on event';
  spec: string;
  code: string;
  note?: string;
}

const E = 'src/engine/v2/';

// ───────────────────────────── quantities ─────────────────────────────

export const QUANTITIES: Quantity[] = [
  // ── player levers (choices) ──
  { id: 'chSiteBuild', label: 'Site build choices', unit: 'source, size, campus, speed-ups', kind: 'choice', statePaths: ['player.sites.[]'], targets: [] },
  { id: 'chSiteUnblock', label: 'Blocked-site response', unit: 'deal / relocate / sue', kind: 'choice', statePaths: ['player.sites.[]'], targets: [] },
  { id: 'chBuyChips', label: 'Chip orders', unit: 'H100e, term, firmness, payment', kind: 'choice', statePaths: ['player.orders.[]'], targets: [] },
  { id: 'chRent', label: 'Compute rental', unit: 'H100e, term, firm or cancellable', kind: 'choice', statePaths: ['player.cloud.[]'], targets: [] },
  { id: 'chSplit', label: 'Compute split', unit: 'share per use', kind: 'choice', statePaths: ['player.split', 'player.policies.lendTraining'], targets: [] },
  { id: 'chAutoSplit', label: 'Auto-split policy', unit: 'on/off, target uses', kind: 'choice', statePaths: ['player.policies.autoSplit'], targets: [] },
  { id: 'chProjectQueue', label: 'Research priorities', unit: 'ranked projects, teams wanted', kind: 'choice', statePaths: ['player.research.queue', 'player.research.want'], targets: [] },
  { id: 'chRiskPolicy', label: 'Research risk policy', unit: 'safe / balanced / speculative', kind: 'choice', statePaths: ['player.research.risk'], targets: [] },
  { id: 'chReAlloc', label: 'Research engineers by need', unit: 'order, caps', kind: 'choice', statePaths: ['player.research.re'], targets: [] },
  { id: 'chSafReAlloc', label: 'Safety engineers by need', unit: 'order, caps', kind: 'choice', statePaths: ['player.research.safRe'], targets: [] },
  { id: 'chEngAlloc', label: 'Engineers by need', unit: 'order, caps', kind: 'choice', statePaths: ['player.build.alloc'], targets: [] },
  { id: 'chLicense', label: 'Data licences', unit: 'domain, quality tier', kind: 'choice', statePaths: ['player.dataPortfolio.pending'], targets: [] },
  { id: 'chSynth', label: 'Synthetic data job', unit: 'pool share, teacher, days', kind: 'choice', statePaths: ['player.dataPortfolio.synJob'], targets: [] },
  { id: 'chUsagePolicy', label: 'Usage-data policy', unit: 'none / standard / broad', kind: 'choice', statePaths: ['player.dataPortfolio.usageShare'], targets: [] },
  { id: 'chBaseDesign', label: 'Base model blueprint', unit: 'params, tokens/param, data mix, architecture', kind: 'choice', statePaths: ['player.models.runs'], targets: [] },
  { id: 'chPostDesign', label: 'Post-training design', unit: 'RL budget, family mix, CoT policy', kind: 'choice', statePaths: ['player.models.runs'], targets: [] },
  { id: 'chDerive', label: 'Distil or continue', unit: 'student size, tokens; added FLOP', kind: 'choice', statePaths: ['player.models.runs'], targets: [] },
  { id: 'chRunShare', label: 'Run pool shares', unit: 'share of training pool', kind: 'choice', statePaths: ['player.models.runs'], targets: [] },
  { id: 'chStream', label: 'Continual-learning stream', unit: 'version on/off', kind: 'choice', statePaths: ['player.models.stream'], targets: [] },
  { id: 'chSuiteWork', label: 'Suite builds, hardening', unit: 'family, passes', kind: 'choice', statePaths: ['player.build.queue'], targets: [] },
  { id: 'chEvalPolicy', label: 'Evaluation policy', unit: 'run now, auto-evaluate', kind: 'choice', statePaths: ['player.policies.autoEvaluate'], targets: [] },
  { id: 'chHiringTargets', label: 'Keep-hiring targets', unit: 'teams per kind', kind: 'choice', statePaths: ['player.hiring.targets'], targets: [] },
  { id: 'chPremium', label: 'Pay premium', unit: 'share above market wage', kind: 'choice', statePaths: ['player.hiring.premium'], targets: [] },
  { id: 'chTeamMoves', label: 'Let go, move teams', unit: 'team', kind: 'choice', statePaths: ['player.teams.[]'], targets: [] },
  { id: 'chStar', label: 'Star hires', unit: 'named researcher', kind: 'choice', statePaths: ['labour.stars.[]'], targets: [] },
  { id: 'chPoach', label: 'Poach a team', unit: 'rival lab', kind: 'choice', statePaths: ['player.actionDay.{}'], targets: [] },
  { id: 'chAgents', label: 'Agent packages', unit: 'model per internal use', kind: 'choice', statePaths: ['player.agents.safetyRe', 'player.agents.safetySci', 'player.agents'], targets: [] },
  { id: 'chTrusted', label: 'Trusted to AI', unit: 'share of safety work', kind: 'choice', statePaths: ['player.policies.trustedToAI'], targets: [] },
  { id: 'chProduct', label: 'Product line-up', unit: 'channel, models, stance, safeguards, usage terms', kind: 'choice', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'chNoDropIn', label: 'No drop-in agents', unit: 'pledge on/off', kind: 'choice', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'chTools', label: 'Product tools', unit: 'tool per product', kind: 'choice', statePaths: ['player.features', 'player.deployments.[]'], targets: [] },
  { id: 'chServing', label: 'Serving shares', unit: 'auto or share per product', kind: 'choice', statePaths: ['player.deployments.[]', 'player.policies.servingAuto'], targets: [] },
  { id: 'chProductPolicy', label: 'Product auto policies', unit: 'upgrade newest', kind: 'choice', statePaths: ['player.policies.upgradeToNewest'], targets: [] },
  { id: 'chOpenWeights', label: 'Open-weights release', unit: 'version', kind: 'choice', statePaths: ['player.models.versions'], targets: [] },
  { id: 'chMethods', label: 'Alignment methods policy', unit: 'methods used in training', kind: 'choice', statePaths: ['player.safety.useAllMethods'], targets: [] },
  { id: 'chValidation', label: 'Validation policy', unit: 'instruments to validate', kind: 'choice', statePaths: ['player.safety.validation'], targets: [] },
  { id: 'chInvestigate', label: 'Investigations opened', unit: 'case on model or incident', kind: 'choice', statePaths: ['player.safety.investigations'], targets: [] },
  { id: 'chControl', label: 'Control and safeguards', unit: 'control on/off, spot checks, packages', kind: 'choice', statePaths: ['player.deployments.[]', 'player.agents'], targets: [] },
  { id: 'chResponse', label: 'Responses to findings', unit: 'patch / retrain / restrict / roll back …', kind: 'choice', statePaths: ['player.safety.incidents'], targets: [] },
  { id: 'chDisclosure', label: 'Disclosure policy', unit: 'policy, per-incident override', kind: 'choice', statePaths: ['player.safety.incidents'], targets: [] },
  { id: 'chPublish', label: 'Publish findings', unit: 'none / selective / all', kind: 'choice', statePaths: ['player.policies.publishSafety'], targets: [] },
  { id: 'chFramework', label: 'Safety framework rules', unit: 'rules, eval depth, overrides', kind: 'choice', statePaths: ['player.safety.framework'], targets: [] },
  { id: 'chSecurity', label: 'Security target', unit: 'WSL target (2-5), spend', kind: 'choice', statePaths: ['player.security.target', 'player.security.spendRate'], targets: [] },
  { id: 'chSiloing', label: 'Siloing, counter-intel', unit: 'levels', kind: 'choice', statePaths: ['player.security.siloing'], targets: [] },
  { id: 'chRaise', label: 'Equity raise', unit: '$B, thesis milestone, pitch', kind: 'choice', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'chDebt', label: 'Borrow or repay', unit: '$B, instrument', kind: 'choice', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'chPartner', label: 'Partner deal', unit: 'partner, size, strings', kind: 'choice', statePaths: ['player.finance.deals'], targets: [] },
  { id: 'chDistress', label: 'Distress moves', unit: 'down round, rescue, renegotiate, cancel, sell chips', kind: 'choice', statePaths: ['player.finance.ledger', 'player.finance.{}'], targets: [] },
  { id: 'chIPO', label: 'IPO', unit: 'once; dual-class option', kind: 'choice', statePaths: ['player.finance.ownership'], targets: [] },
  { id: 'chRecap', label: 'Lift the profit cap', unit: 'once', kind: 'choice', statePaths: ['player.charter'], targets: [] },
  { id: 'chCritics', label: "Critics' seat", unit: 'once below 40', kind: 'choice', statePaths: ['player.board'], targets: [] },
  { id: 'chBriefing', label: 'Briefing level', unit: 'none / partial / full', kind: 'choice', statePaths: ['player.policies.govBriefing'], targets: [] },
  { id: 'chPledges', label: 'Pledges and answers', unit: 'pledge; honour / amend / break', kind: 'choice', statePaths: ['commitments.[]', 'player.safety.monitorabilityCommitment', 'player.policies.whistleblowerChannel'], targets: [] },
  { id: 'chTransitionFund', label: 'Transition fund', unit: '$B/yr', kind: 'choice', statePaths: ['player.policies.transitionFund'], targets: [] },
  { id: 'chMoonshot', label: 'Moonshot spending', unit: '$B on a world technology', kind: 'choice', statePaths: ['world.techs.{}'], targets: [] },

  // ── compute ──
  { id: 'siteMW', label: 'Live site power', unit: 'MW', kind: 'stock', statePaths: ['player.sites.[]'], targets: ['F7.power2026', 'F10.siteBuild', 'F10.sitesBlockedDelayed'] },
  { id: 'capexPaid', label: 'Capex spent', unit: '$B/yr', kind: 'rate', statePaths: ['player.sites.[]', 'player.finance.ledger'], targets: ['F7.capex2026'] },
  { id: 'chipOrders', label: 'Chips on order', unit: 'H100e', kind: 'stock', statePaths: ['player.orders.[]'], targets: [] },
  { id: 'inventory', label: 'Chips awaiting space', unit: 'H100e', kind: 'stock', statePaths: ['player.finance.ws3.inventory'], targets: [] },
  { id: 'installedChips', label: 'Installed chips', unit: 'H100e', kind: 'stock', statePaths: ['player.sites.[]'], targets: [] },
  { id: 'cloudContracts', label: 'Rented compute', unit: 'H100e', kind: 'stock', statePaths: ['player.cloud.[]', 'player.finance.ws3.rentals'], targets: [] },
  { id: 'computeOnline', label: 'Compute online', unit: 'H100e', kind: 'stock', statePaths: ['player.computeOnline'], targets: [] },
  { id: 'poolTraining', label: 'Training compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolExperiments', label: 'Experiment compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolAgents', label: 'Agent compute', unit: 'H100e (research, engineering, safety agents)', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolMonitors', label: 'Monitoring compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolSafety', label: 'Safety compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolServing', label: 'Serving compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'poolSynthetic', label: 'Synthetic-data compute', unit: 'H100e', kind: 'level', statePaths: ['player.split', 'player.computeOnline'], targets: [] },
  { id: 'idleCompute', label: 'Idle compute', unit: 'H100e', kind: 'level', statePaths: ['player.split'], targets: [] },

  // ── research ──
  { id: 'sciOnProjects', label: 'Scientists on projects', unit: 'teams per project', kind: 'level', statePaths: ['player.teams.[]'], targets: [] },
  { id: 'reOnNeeds', label: 'Research engineers served', unit: 'team-equivalents per need', kind: 'level', statePaths: ['player.research.last'], targets: [] },
  { id: 'runOpsServed', label: 'Run operations served', unit: 'share of need', kind: 'level', statePaths: [], targets: [] },
  { id: 'taste', label: 'Research taste', unit: 'taste (company mean = 1)', kind: 'level', statePaths: ['player.teams.[]', 'labour.stars.[]'], targets: [] },
  { id: 'candidates', label: 'Candidate ideas', unit: 'ideas with beliefs', kind: 'stock', statePaths: ['player.tree'], targets: [] },
  { id: 'expWork', label: 'Experiment throughput', unit: 'unit projects/day', kind: 'rate', statePaths: ['player.research.last'], targets: ['M.startReadout'] },
  { id: 'projectResults', label: 'Finished project estimates', unit: 'effect band (OOM)', kind: 'stock', statePaths: ['player.tree'], targets: [] },
  { id: 'linePools', label: 'Idea pool depletion', unit: 'cumulative research input', kind: 'level', statePaths: ['player.tree'], targets: [] },
  { id: 'stacks', label: 'Recipe stacks', unit: 'OOM per stack', kind: 'stock', statePaths: ['player.research.stacks', 'player.research.adopted'], targets: ['STACK.pretrainRate.ai2027'] },
  { id: 'knownIdeas', label: 'Known ideas, unlocks', unit: 'ideas', kind: 'stock', statePaths: ['player.tree', 'player.research.adopted'], targets: [] },
  { id: 'diffused', label: 'Diffused know-how', unit: 'OOM (recipe G)', kind: 'level', statePaths: ['player.research.diffused'], targets: [] },

  // ── data ──
  { id: 'dataPortfolio', label: 'Data portfolio', unit: 'tokens by kind, domain, quality', kind: 'stock', statePaths: ['player.dataPortfolio.pending', 'player.dataPortfolio.synJob', 'player.dataPortfolio.usageShare'], targets: [] },
  { id: 'unlicensedTokens', label: 'Unlicensed web tokens', unit: 'T tokens', kind: 'stock', statePaths: ['player.dataPortfolio'], targets: [] },

  // ── models ──
  { id: 'runs', label: 'Training runs', unit: 'FLOP done / needed', kind: 'stock', statePaths: ['player.models.runs'], targets: [] },
  { id: 'bases', label: 'Base models', unit: 'G_pre (OOM)', kind: 'stock', statePaths: ['player.models.bases'], targets: [] },
  { id: 'versions', label: 'Model versions', unit: 'G (OOM effective compute)', kind: 'stock', statePaths: ['player.models.versions'], targets: ['GPATH.ai2027.2026', 'GPATH.anchorDeviation', 'START.spinout.firstModel', 'START.bigtech.catchUp', 'START.challenger.parity'] },
  { id: 'domainLevels', label: 'Domain levels, horizon', unit: 'level 0-15 per domain; h50 minutes', kind: 'level', statePaths: ['player.models.versions'], targets: ['METR.h50.doubling'] },
  { id: 'servingCost', label: 'Serving cost per token', unit: 'FLOP/token', kind: 'level', statePaths: ['player.models.versions'], targets: ['A7.freeMessageWh'] },
  { id: 'suites', label: 'RL environment suites', unit: 'fidelity, exploitability per family', kind: 'stock', statePaths: ['player.suites.swe', 'player.suites.mlResearch', 'player.suites.math', 'player.suites.longHorizon', 'player.suites.cyber', 'player.suites.bio'], targets: ['F1.hackRate.typical', 'F1.hackRate.mlCheap', 'F1.hackRate.sweCheap'] },
  { id: 'evalTasks', label: 'Eval suites running', unit: 'work left (team-weeks, H100e-days)', kind: 'stock', statePaths: ['player.models.evals', 'player.models.evalSpent'], targets: ['EV9.releaseSuites'] },
  { id: 'measuredLevels', label: 'Measured levels', unit: 'level with error', kind: 'level', statePaths: ['player.models.versions'], targets: [] },
  { id: 'milestoneDays', label: 'Milestone days', unit: 'day of first crossing', kind: 'stock', statePaths: ['player.milestoneDays.{}'], targets: ['T1.golden.milestones'] },

  // ── people ──
  { id: 'openPositions', label: 'Open positions', unit: 'heads per kind', kind: 'level', statePaths: ['player.hiring.targets', 'player.hiring.progress'], targets: [] },
  { id: 'teams', label: 'Staff teams', unit: 'teams (eng 150, RE 100, sci 40)', kind: 'stock', statePaths: ['player.teams.[]', 'player.staff.cap', 'player.staff.saf'], targets: [] },
  { id: 'pay', label: 'Pay per head', unit: '$/yr per role', kind: 'price', statePaths: ['player.pay.eng', 'player.pay.re', 'player.pay.sci'], targets: [] },
  { id: 'morale', label: 'Staff morale', unit: '0-100 (overall, safety)', kind: 'level', statePaths: ['player.morale'], targets: [] },
  { id: 'payroll', label: 'Payroll', unit: '$B/yr', kind: 'rate', statePaths: ['player.pay.eng', 'player.teams.[]'], targets: [] },
  { id: 'aiLabour', label: 'AI labour by work', unit: 'effective labour multiplier, AI FTE', kind: 'level', statePaths: ['player.agents.safetyRe', 'player.agents.safetySci', 'player.agents'], targets: ['T2.labour.SCband'] },
  { id: 'buildQueue', label: 'Build queue', unit: 'team-weeks', kind: 'stock', statePaths: ['player.build.queue', 'player.build.nextId'], targets: [] },
  { id: 'upkeepServed', label: 'Upkeep met', unit: 'share of upkeep need', kind: 'level', statePaths: ['player.build'], targets: [] },

  // ── products ──
  { id: 'deployments', label: 'Live products', unit: 'product (model, tools, stance)', kind: 'stock', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'servingCompute', label: 'Serving per product', unit: 'H100e', kind: 'level', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'revenueRun', label: 'Revenue run-rate', unit: '$B/yr (30-day smoothed)', kind: 'rate', statePaths: ['player.finance.{}'], targets: ['F7.revenue2026', 'F11.startRunRate', 'F11.revenue2027'] },

  // ── safety ──
  { id: 'signals', label: 'Training pressure signals', unit: 'S1-S9 per run', kind: 'level', statePaths: ['player.models.versions'], targets: [] },
  { id: 'traits', label: 'True model traits', unit: '0-1 per trait (hidden)', kind: 'level', statePaths: ['player.safety.models'], targets: ['S4.refBot.pMis', 'S4.safeRecipe.pMis', 'E18.afGateAtV0', 'F5.evalAwarenessStart', 'F5.evalAwareness2026', 'F5.eaRisePerOOM', 'F5.antiScheming.eaMultiplier', 'F5.antiScheming.cut', 'F2.afReasoningAfterHacking', 'F2.afReasoningControl', 'F2.inoculation.mis', 'F2.inoculation.af', 'F2.inoculation.sabotage', 'F2.inoculation.persona', 'F6.persistence.scheme', 'F6.persistence.schemeStart', 'F6.persistence.noHealing', 'F6.persistence.af', 'F6.persistence.sand', 'F6.persistence.frontierEA', 'F3.distilledTransfer'] },
  { id: 'masks', label: 'Hidden masks', unit: 'per trait and detector family', kind: 'level', statePaths: ['player.safety.models'], targets: [] },
  { id: 'safAlloc', label: 'Safety engineers served', unit: 'team-equivalents, H100e per need', kind: 'level', statePaths: ['player.research.safRe'], targets: [] },
  { id: 'lineResults', label: 'Safety findings', unit: 'findings, line health', kind: 'stock', statePaths: ['player.safety.agendas', 'player.safety.findings'], targets: ['S5.halfStaffDeepensLag'] },
  { id: 'techniques', label: 'Safety tools owned', unit: 'instruments (owned items), methods and safeguards', kind: 'stock', statePaths: ['player.safety.items', 'player.safety.techniques'], targets: [] },
  { id: 'beliefs', label: 'Beliefs about traits', unit: 'range per trait', kind: 'level', statePaths: ['player.safety.models', 'player.safety.disagreements'], targets: ['F5.afComplianceGap2026', 'F5.afGapOversightConditional'] },
  { id: 'reliability', label: 'Measured instrument reliability', unit: 'share found of planted', kind: 'level', statePaths: ['player.safety.validation'], targets: ['S5.mixedVsRef.sightLimit'] },
  { id: 'cases', label: 'Investigations', unit: 'cases, verdicts', kind: 'stock', statePaths: ['player.safety.investigations'], targets: [] },
  { id: 'oversight', label: 'Oversight strength', unit: '0-1 per act', kind: 'level', statePaths: ['player.agents', 'player.deployments.[]'], targets: [] },
  { id: 'incidents', label: 'Incidents', unit: 'acts per lab-year, severity', kind: 'stock', statePaths: ['player.safety.incidents'], targets: ['DANGER.start.actRate', 'DANGER.start.common', 'DANGER.start.rareActs'] },
  { id: 'covertActs', label: 'Covert sabotage acts', unit: 'attempts per run or day', kind: 'rate', statePaths: ['player.safety.footholds'], targets: ['F2.sabotageAfterHacking', 'F2.sabotageControl'] },
  { id: 'footholds', label: 'Footholds', unit: 'hidden AI assets', kind: 'stock', statePaths: ['player.safety.footholds'], targets: [] },
  { id: 'hiddenCompute', label: 'Hidden compute reservations', unit: 'H100e', kind: 'level', statePaths: ['player.safety.footholds'], targets: [] },
  { id: 'effectiveControl', label: 'Effective control', unit: '0-1', kind: 'level', statePaths: ['player.safety.effectiveControl'], targets: [] },
  { id: 'escape', label: 'Escaped copy', unit: 'yes/no, growth', kind: 'stock', statePaths: ['player.security.loose'], targets: [] },
  { id: 'publicIncidents', label: 'Public incidents, leaks', unit: 'severity-weighted', kind: 'stock', statePaths: ['player.safety.incidents'], targets: [] },
  { id: 'publishedFindings', label: 'Published findings', unit: 'findings', kind: 'stock', statePaths: ['knowledge.publishedFindings.[]', 'player.research.pubRate'], targets: [] },
  { id: 'frameworkHolds', label: 'Framework holds', unit: 'held deploys, paused runs', kind: 'level', statePaths: ['player.safety.framework', 'player.deployments.[]'], targets: [] },

  // ── security ──
  { id: 'wsl', label: 'Weight security level', unit: 'WSL 1-5', kind: 'level', statePaths: ['player.security.wsl'], targets: [] },
  { id: 'spies', label: 'Spies inside', unit: 'people', kind: 'level', statePaths: ['player.security'], targets: [] },
  { id: 'thefts', label: 'Detected thefts', unit: 'events', kind: 'stock', statePaths: ['player.security'], targets: [] },

  // ── finance ──
  { id: 'cash', label: 'Cash', unit: '$B', kind: 'stock', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'computeCosts', label: 'Compute running costs', unit: '$B/yr', kind: 'rate', statePaths: ['player.finance.{}'], targets: ['F7.compute2026'] },
  { id: 'ledger', label: 'Contract commitments', unit: '$B/quarter', kind: 'stock', statePaths: ['player.finance.ledger'], targets: ['F8.fundingMix'] },
  { id: 'ownership', label: 'Cap table', unit: 'shares by holder and class', kind: 'stock', statePaths: ['player.finance.ownership'], targets: ['F9.dilution', 'F9.dilutionCap'] },
  { id: 'equityRaised', label: 'Equity raised', unit: '$B/yr, rounds/yr', kind: 'rate', statePaths: ['player.finance.{}'], targets: ['FIN2.roundsPerYear', 'FIN5a.equity2025H2', 'FIN5a.equity2026'] },
  { id: 'promises', label: 'Promises to investors', unit: 'milestone, deadline, weight', kind: 'stock', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'credibility', label: 'Credibility', unit: '0-100 (ladder)', kind: 'level', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'debts', label: 'Debt', unit: '$B by instrument', kind: 'stock', statePaths: ['player.finance.{}'], targets: [] },
  { id: 'rating', label: 'Credit rating', unit: 'BBB / BB / B / closed', kind: 'level', statePaths: ['player.finance.rating'], targets: [] },
  { id: 'deals', label: 'Partner deals', unit: 'deals, tranches, strings', kind: 'stock', statePaths: ['player.finance.deals', 'player.finance.tranches'], targets: ['FIN4a.dealShare', 'FIN4a.dealShape', 'FIN4b.dealStrings', 'F8.fundingMix'] },
  { id: 'financeState', label: 'Runway and distress', unit: 'quarters; healthy / tight / distress', kind: 'level', statePaths: ['player.finance.runwayQ', 'player.finance.{}'], targets: ['F8.refNoDistress', 'F8.noRescueDistress', 'F8.capex2xDistress', 'FIN5c.divisionBot'] },
  { id: 'boardConfidence', label: 'Board confidence', unit: '0-100', kind: 'level', statePaths: ['player.board'], targets: ['FIN3a.boardConfidence'] },
  { id: 'control', label: 'Board and controller', unit: 'seats, controller, powers', kind: 'level', statePaths: ['player.board', 'player.charter', 'player.finance.ownership'], targets: [] },
  { id: 'charterBlock', label: 'Charter release block', unit: 'held releases', kind: 'level', statePaths: ['player.charter'], targets: ['FIN3b.committeeShare'] },

  // ── outreach ──
  { id: 'govView', label: 'What government sees', unit: 'briefed milestones, tested model', kind: 'level', statePaths: ['player.policies.govBriefing', 'player.milestoneDays.{}'], targets: [] },
  { id: 'commitments', label: 'Commitments signed', unit: 'pledges, binding status', kind: 'stock', statePaths: ['commitments.[]'], targets: [] },

  // ── boundary: inputs from and outputs to the outside units ──
  { id: 'powerWaits', label: 'Power waits', unit: 'quarters (grid, turbine, rent)', kind: 'level', outside: 'computeMarket', statePaths: ['power.{}'], targets: [] },
  { id: 'chipPrice', label: 'Chip price', unit: '$K per H100e (cost, list, premium)', kind: 'price', outside: 'computeMarket', statePaths: ['market.cost', 'market.listPrice', 'market.premium'], targets: ['F6.supplierMargin', 'F6.supplierMarginMin'] },
  { id: 'rentalPrice', label: 'Rental price', unit: '$ per H100e-hour', kind: 'price', outside: 'computeMarket', statePaths: ['market.rental'], targets: ['F5.spotDemandShock', 'F5.spotGlut'] },
  { id: 'chipsDelivered', label: 'Chips delivered', unit: 'H100e/quarter', kind: 'rate', outside: 'computeMarket', statePaths: ['market.{}.labOrders', 'player.orders.[]'], targets: [] },
  { id: 'valuation', label: 'Valuation', unit: '$B', kind: 'price', outside: 'financeMarket', statePaths: ['player.finance.valuation'], targets: ['F7.valuation2026', 'F9.fc1.start', 'F9.fc1.late2026', 'F9.fc2.leaderMultiple', 'F9.fc2.slowerLowerMultiple', 'F9.fc2.2026', 'F9.fc2.2027'] },
  { id: 'poolShare', label: 'Investor pool for you', unit: '$B/quarter, IPO window', kind: 'level', outside: 'financeMarket', statePaths: ['capital.{}.playerPoolQ', 'capital.{}.playerShare', 'capital.{}.playerTakenQ'], targets: ['F9.doubtShock'] },
  { id: 'creditSpread', label: 'Rates and spreads', unit: 'SOFR + bp', kind: 'price', outside: 'financeMarket', statePaths: ['capital.sofr', 'capital.{}.spreadAddBp'], targets: [] },
  { id: 'outsidePool', label: 'Outside talent pool', unit: 'people per kind; stars', kind: 'stock', outside: 'labourMarket', statePaths: ['labour.pools', 'labour.stars.[]'], targets: [] },
  { id: 'marketWage', label: 'Market wage', unit: '$/yr per kind', kind: 'price', outside: 'labourMarket', statePaths: ['labour.pools'], targets: [] },
  { id: 'productRevenue', label: 'Product sales', unit: '$B/yr per product', kind: 'rate', outside: 'productMarket', statePaths: ['player.deployments.[]'], targets: ['A8.leaderRevenue', 'A8.chatRevenueShare'] },
  { id: 'servingNeed', label: 'Serving need', unit: 'H100e per product', kind: 'level', outside: 'productMarket', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'servedTokens', label: 'Tokens served', unit: 'tokens/day per model', kind: 'rate', outside: 'productMarket', statePaths: ['player.deployments.[]'], targets: [] },
  { id: 'publicKnowhow', label: 'Public know-how', unit: 'OOM (recipe G)', kind: 'level', outside: 'rivalLabs', statePaths: ['rivals.[].core', 'china.lab.core'], targets: [] },
  { id: 'rivalsBest', label: "Rivals' public models", unit: 'G, level, lag days', kind: 'level', outside: 'rivalLabs', statePaths: ['rivals.[].publicModel', 'china.lab.publicModel'], targets: ['CAST.rivalGaps.start', 'CAST.china.startLead', 'CAST.china.trailMean', 'CAST.china.behindShare'] },
  { id: 'chinaLab', label: "China's lab state", unit: 'lag, stolen models', kind: 'level', outside: 'rivalLabs', statePaths: ['china.lab.npc', 'china.lab.core'], targets: [] },
  { id: 'openWeightsG', label: 'Open-weights frontier', unit: 'G (OOM)', kind: 'level', outside: 'rivalLabs', statePaths: ['knowledge.openWeightsG'], targets: [] },
  { id: 'approval', label: 'Approval of you', unit: '-100..100', kind: 'level', outside: 'public', statePaths: ['public.approval'], targets: [] },
  { id: 'publicConcern', label: 'Public concern', unit: '0-100', kind: 'level', outside: 'public', statePaths: ['public.concern'], targets: [] },
  { id: 'usgovRequirements', label: 'Government stage requirements', unit: 'oversight review, clearances, security floor, golden share', kind: 'level', outside: 'usgov', statePaths: ['usgov.stage', 'usgov.oversight'], targets: [] },
  { id: 'laws', label: 'US laws', unit: 'reporting deadlines, frictions', kind: 'level', outside: 'usgov', statePaths: ['usgov.laws'], targets: [] },
  { id: 'chinaTension', label: 'China tension', unit: '0-4', kind: 'level', outside: 'chinagov', statePaths: ['chinagov.tension'], targets: [] },
  { id: 'treaty', label: 'Verified treaty', unit: 'yes/no (AI R&D compute cap)', kind: 'level', outside: 'chinagov', statePaths: ['chinagov.treaty'], targets: [] },
  { id: 'worldTechs', label: 'World technologies', unit: 'progress per technology', kind: 'stock', outside: 'economy', statePaths: ['world.techs.{}'], targets: [] },
  { id: 'reemployment', label: 'Worker re-employment', unit: 'share of displaced workers', kind: 'rate', outside: 'economy', statePaths: ['world.fx.uHist'], targets: [] },
];

// ───────────────────────────── mechanisms ─────────────────────────────

export const MECHANISMS: Mechanism[] = [
  // ── compute: sites, chips, rental, the split ──
  {
    id: 'siteBuild', label: 'Sites turn capex into power', cadence: 'quarterly',
    what: 'A committed site runs permits, then construction and power side by side; buildings go live one by one at permits + max(power wait, construction). Capex is paid by stage.',
    inputs: ['chSiteBuild', 'powerWaits', 'cash'], outputs: ['siteMW', 'capexPaid', 'cash'],
    spec: 'design/DATACENTERS.md §3, §5, §5b', code: `${E}compute/sites.ts:sitesQSystem / stepSite (started by cmp.newSite)`,
    note: 'The waits are computed by the lab\'s sites code today (compute/waits.ts); designer 2026-11-29: power becomes part of the compute market.',
  },
  {
    id: 'siteOpposition', label: 'Local opposition blocks or delays sites', cadence: 'quarterly',
    what: 'When permits end a site may be blocked (money spent lost) or delayed 1-3 quarters; odds rise with public concern, are highest for gas, halved by a community package.',
    inputs: ['publicConcern', 'chSiteBuild'], outputs: ['siteMW', 'cash'],
    spec: 'design/DATACENTERS.md §3, §5; design/world/OUTSIDE-WORLD.md §5 (local opposition)', code: `${E}compute/sites.ts:stepSite`,
  },
  {
    id: 'siteUnblock', label: 'Blocked sites: deal, move or sue', cadence: 'on action',
    what: 'A blocked site stays blocked until the player pays a large community deal, relocates it, or sues; each has a cost and odds.',
    inputs: ['chSiteUnblock', 'cash'], outputs: ['siteMW', 'cash'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.2; design/FINANCE-V3.md §4 (community package)', code: `${E}compute/siteBlock.ts:SITE_DEAL / SITE_MOVE / SITE_SUE`,
  },
  {
    id: 'buyChips', label: 'Chip orders lock price, delivery', cadence: 'on action',
    what: 'An order (term × firmness) books chips at the expected market price path less a firm discount; a deposit or ledger payments follow; firm orders get priority in a shortage.',
    inputs: ['chBuyChips', 'chipPrice', 'poolShare', 'cash'], outputs: ['chipOrders', 'ledger', 'cash'],
    spec: 'design/FINANCE-V3.md §5', code: `${E}compute/orders.ts:chipQuote / placeOrder (cmp.buyChips)`,
    note: 'Supplier prepayment share follows your equity access (FINANCE-V3 §5): the action reads your share of the investor pool.',
  },
  {
    id: 'deliverChips', label: 'Delivered chips are paid for', cadence: 'quarterly',
    what: 'The compute market delivers ordered chips each quarter; the balance is paid in cash, by a financing lease or a chip-backed loan, and the chips enter inventory.',
    inputs: ['chipOrders', 'chipsDelivered'], outputs: ['inventory', 'cash', 'debts', 'ledger', 'capexPaid'],
    spec: 'design/FINANCE-V3.md §4-5', code: `${E}compute/market.ts:deliver (inside marketQSystem)`,
    note: 'Runs inside the compute market\'s quarterly clearing (marketQ), which writes the lab\'s orders and cash.',
  },
  {
    id: 'installChips', label: 'Chips install into free space', cadence: 'quarterly',
    what: 'Inventory installs into live buildings with free power after a one-quarter lag; chips without space earn nothing, space without chips is wasted capex.',
    inputs: ['inventory', 'siteMW'], outputs: ['installedChips', 'inventory'],
    spec: 'design/DATACENTERS.md §1 (point 5), §3', code: `${E}compute/sites.ts:installInventory`,
  },
  {
    id: 'rentCompute', label: 'Renting adds compute fast', cadence: 'on action',
    what: 'A cloud contract adds rented H100e from its start day; firm contracts pay the expected price path less a discount through the ledger, cancellable ones spot × 1.15.',
    inputs: ['chRent', 'rentalPrice', 'chipPrice', 'creditSpread'], outputs: ['cloudContracts', 'ledger'],
    spec: 'design/FINANCE-V3.md §5', code: `${E}compute/orders.ts:rentQuote / addCloud (cmp.rentCompute)`,
  },
  {
    id: 'computeOnline', label: 'Owned plus rented is online', cadence: 'daily',
    what: 'Compute online = installed chips (limited by live MW) + live cloud contracts and spot rentals, minus compute hidden by AI footholds.',
    inputs: ['installedChips', 'siteMW', 'cloudContracts', 'hiddenCompute'], outputs: ['computeOnline'],
    spec: 'design/V2-SPEC.md §3.8; design/MODEL-V3.md §11.4 (hidden compute)', code: `${E}compute/power.ts:computeOnlineSystem / computeOnlineOf`,
  },
  {
    id: 'computeSplit', label: 'Compute split fills every pool', cadence: 'daily',
    what: 'Each use gets compute online × its share: training, synthetic data, experiments, agents, monitors, safety, serving; the rest is idle. A verified treaty caps AI R&D compute.',
    inputs: ['computeOnline', 'chSplit', 'treaty'], outputs: ['poolTraining', 'poolExperiments', 'poolAgents', 'poolMonitors', 'poolSafety', 'poolServing', 'poolSynthetic', 'idleCompute'],
    spec: 'design/V2-SPEC.md §3.4.2; design/MODEL-V3.md §14 (compute row)', code: `${E}departments/split.ts:allocOf / setSplit; ${E}compute/power.ts:poolsOf`,
    note: 'V2-SPEC §3.4.2 has four top-level shares, an Auto research mix and minimum shares; code has one flat split of 11 lines and no Auto mix (RD-A02, RD-A05a).',
  },
  {
    id: 'autoSplit', label: 'Auto-split moves idle compute', cadence: 'daily',
    what: 'When the policy is on, today\'s idle compute is moved in equal parts to the uses the player listed.',
    inputs: ['chAutoSplit', 'idleCompute'], outputs: ['chSplit'],
    spec: 'none in the listed specs (R&D audit RD-A05b, design/archive/RD-AUDIT)', code: `${E}departments/autoSplit.ts:autoSplitSystem`,
    note: 'Code only. Off by default. It rewrites the player\'s own split (a lever writing a lever).',
  },

  // ── research ──
  {
    id: 'diffusion', label: 'Public know-how seeps into recipe', cadence: 'daily',
    what: 'The diffused level D steps toward the public know-how level P by (P − D)/τ a day; runs use the better of your own stacks and D.',
    inputs: ['publicKnowhow', 'diffused', 'stacks'], outputs: ['diffused'],
    spec: 'design/bal/NPC-FIX.md F1 (rule A)', code: `${E}production/production.ts:diffusionPerDay / productionSystem; ${E}models/stacks.ts:raiseDiffused`,
    note: 'Not in MODEL-V3 (its §5 has the lab learn only from its own research); added by the NPC fix F1.',
  },
  {
    id: 'assignScientists', label: 'Scientists follow the priority list', cadence: 'daily',
    what: 'Science teams fill each queued project up to its teams wanted, best specialty first, then pairwise swaps that raise expected value; spare teams go where they add most.',
    inputs: ['chProjectQueue', 'teams'], outputs: ['sciOnProjects'],
    spec: 'design/MODEL-V3.md §5.6', code: `${E}models/research.ts:planAssignment / assignCapTeams (via models/tree.ts:researchDay)`,
  },
  {
    id: 'reNeeds', label: 'Research engineers fill needs in order', cadence: 'daily',
    what: 'Capabilities research engineers, times their AI labour, serve run operations, then project experiments by priority, with the player\'s caps and order; unused capacity flows down.',
    inputs: ['chReAlloc', 'teams', 'aiLabour'], outputs: ['reOnNeeds', 'runOpsServed'],
    spec: 'design/MODEL-V3.md §5.6', code: `${E}models/research.ts:reAllocation / allocate / reOpsNeed`,
    note: 'Spec lists routine tuning, evaluations and safety tooling in this pool; code dropped tuning (RD-E03) and moved evaluations to the safety research engineers (SR-21).',
  },
  {
    id: 'ideation', label: 'Scientists generate candidate ideas', cadence: 'daily',
    what: 'Science work (times AI ideas labour) yields candidates with a hidden true effect and a belief whose noise falls with taste; the risk policy tilts which one is tested.',
    inputs: ['sciOnProjects', 'aiLabour', 'taste', 'chRiskPolicy', 'linePools'], outputs: ['candidates'],
    spec: 'design/MODEL-V3.md §5.3 (1), §8', code: `${E}models/research.ts:stepFlow / newCandidate / pickCandidate`,
  },
  {
    id: 'experiments', label: 'Experiments test ideas at scale', cadence: 'daily',
    what: 'Experiment FLOP and research-engineer labour (a CES) run small tests, then a scale test revealing hold, grow or fade; a weak candidate drops if a better one waits.',
    inputs: ['candidates', 'reOnNeeds', 'poolExperiments', 'idleCompute', 'chSiloing'], outputs: ['projectResults', 'expWork', 'candidates'],
    spec: 'design/MODEL-V3.md §5.3 (2-4)', code: `${E}models/research.ts:stepProject / resolveStage / experimentRate / dropRule`,
    note: 'Lent idle training compute adds to the experiment FLOP (compute.lendTraining); siloing slows research (security).',
  },
  {
    id: 'ideaPools', label: 'Each result makes the next harder', cadence: 'on event',
    what: 'A line\'s prior mean for its next result is r·log10 of its cumulative research input, so returns diminish; ideas of a new axis open fresh lines.',
    inputs: ['projectResults'], outputs: ['linePools'],
    spec: 'design/MODEL-V3.md §5.4', code: `${E}models/research.ts:linePool / repool / openMidGameLines`,
  },
  {
    id: 'adopt', label: 'Adoption builds results into recipe', cadence: 'on event',
    what: 'Engineers build a finished result in (team-weeks grow with its effect); its true effect then enters its stack (pretraining, RL efficiency, RL ceiling, training throughput, serving) or unlocks a lever.',
    inputs: ['projectResults', 'buildQueue'], outputs: ['stacks', 'knownIdeas', 'buildQueue'],
    spec: 'design/MODEL-V3.md §5.3 (5), §5.5', code: `${E}models/research.ts:completeAdoption; ${E}models/stacks.ts:addIdea`,
    note: 'Spec §5.5: part of the effect at once, the rest headroom closed by routine tuning. Code adds the full true effect at build-in (RD-E03, DD-12: no headroom, no tuning).',
  },

  // ── data ──
  {
    id: 'licenseData', label: 'Licences buy quality tokens', cadence: 'on action',
    what: 'Cash buys a licensed corpus in one domain at a quality tier, delivered later; licensing the web crawl adds no tokens but ends the copyright hazard.',
    inputs: ['chLicense', 'cash'], outputs: ['dataPortfolio', 'unlicensedTokens', 'cash'],
    spec: 'design/MODEL-V3.md §9', code: `${E}production/dataActions.ts:data.license; ${E}production/data.ts:licenceAsset / deliverData`,
  },
  {
    id: 'synthData', label: 'Compute and a teacher make data', cadence: 'daily',
    what: 'The synthetic pool generates tokens at the teacher\'s FLOP per token; quality grows with the teacher\'s G up to a ceiling; the asset inherits the teacher\'s traits.',
    inputs: ['poolSynthetic', 'chSynth', 'versions'], outputs: ['dataPortfolio'],
    spec: 'design/MODEL-V3.md §9', code: `${E}production/data.ts:syntheticAccrual`,
  },
  {
    id: 'usageData', label: 'Products yield usage data', cadence: 'daily',
    what: 'A share of served product output, set by the usage-data policy, becomes usage tokens in the portfolio.',
    inputs: ['servedTokens', 'chUsagePolicy'], outputs: ['dataPortfolio'],
    spec: 'design/MODEL-V3.md §9', code: `${E}production/data.ts:usageAccrual`,
    note: 'Spec mentions a privacy and trust trade-off; code has only the token flow.',
  },
  {
    id: 'copyright', label: 'Unlicensed data invites lawsuits', cadence: 'quarterly',
    what: 'Quarterly suit odds 0.02 × unlicensed tokens ÷ 100T; a suit settles automatically (about $1.5B per 270T), at most once a year.',
    inputs: ['unlicensedTokens'], outputs: ['cash'],
    spec: 'design/V2-SPEC.md §3.4.3 (data litigation)', code: `${E}finance/observe.ts:copyrightQSystem / copyrightExposure`,
    note: 'The rule exists in code only; it cites V2-SPEC §3.9.1, now replaced by OUTSIDE-WORLD.',
  },

  // ── models ──
  {
    id: 'baseDesign', label: 'Blueprint sets base compute, quality', cadence: 'on action',
    what: 'A base run needs FLOP = 6·N·D; its G = log FLOP + today\'s pretraining recipe + data quality and repetition − overtraining penalty; the data mix sets domain specialisation.',
    inputs: ['chBaseDesign', 'stacks', 'diffused', 'dataPortfolio', 'cash'], outputs: ['runs', 'cash'],
    spec: 'design/MODEL-V3.md §3.1-3.2', code: `${E}models/actions.ts:launchBase; ${E}models/effective.ts:gPreOf; ${E}production/data.ts:playerDraw`,
  },
  {
    id: 'postDesign', label: 'Post-training sets the RL budget', cadence: 'on action',
    what: 'A post run\'s RL FLOP is a share of the base\'s FLOP, split over RL families; it embodies today\'s RL recipe, suites and alignment methods, even on an old base.',
    inputs: ['chPostDesign', 'bases', 'suites', 'stacks', 'chMethods', 'cash'], outputs: ['runs', 'cash'],
    spec: 'design/MODEL-V3.md §4.1, §4.4', code: `${E}models/actions.ts:launchPost / idaCycle`,
  },
  {
    id: 'derive', label: 'Distil or continue a model', cadence: 'on action',
    what: 'Distillation trains a smaller student on teacher outputs (capped by the teacher, scaling law); continuing adds pretraining FLOP to a base at today\'s recipe for the added part.',
    inputs: ['chDerive', 'versions', 'bases', 'stacks', 'dataPortfolio'], outputs: ['runs'],
    spec: 'design/MODEL-V3.md §3.4, §4.5', code: `${E}models/actions.ts:launchDistill / launchContinue; ${E}models/effective.ts:distillGap / continueGPre`,
  },
  {
    id: 'trainRuns', label: 'Training compute fills runs', cadence: 'daily',
    what: 'Runs with a built setup share the training pool; FLOP accrues at pool × FLOP per chip-day × goodput (× RL efficiency) × run operations served. No minimum length.',
    inputs: ['runs', 'poolTraining', 'chRunShare', 'runOpsServed', 'stacks', 'buildQueue', 'frameworkHolds'], outputs: ['runs'],
    spec: 'design/MODEL-V3.md §3.3, §4.2 (wall time)', code: `${E}models/runs.ts:runsSystem / poolAllocation / runFlopPerShareDay`,
    note: 'Framework training holds pause frontier runs; unused training compute flows to experiments.',
  },
  {
    id: 'completeRun', label: 'Finished runs become models', cadence: 'on event',
    what: 'A finished base gets its G_pre; a version gets RL gains per family on the RL sigmoid (ceiling from base and suite fidelity), spread to domains by a transfer matrix.',
    inputs: ['runs', 'suites', 'stacks'], outputs: ['bases', 'versions', 'servingCost'],
    spec: 'design/MODEL-V3.md §4.2, §4.5', code: `${E}models/runs.ts:completeRun; ${E}models/effective.ts:rlGains / servingFlop`,
  },
  {
    id: 'levels', label: 'Effective compute sets levels, horizon', cadence: 'on event',
    what: 'Domain level = λ(G + data specialisation + RL gain in the domain) − the domain offset; the time horizon grows ×4.2 per OOM of agency or code effective compute.',
    inputs: ['versions'], outputs: ['domainLevels'],
    spec: 'design/MODEL-V3.md §2.2-2.4', code: `${E}models/capability.ts:refreshLevels / levelKnotsG; ${E}departments/workfit.ts (h50)`,
  },
  {
    id: 'stream', label: 'Continual learning refreshes a model', cadence: 'daily',
    what: 'A stream takes a fixed share of the training pool; each period that FLOP becomes continued pretraining plus an RL refresh of the version, at today\'s recipe.',
    inputs: ['chStream', 'poolTraining', 'runOpsServed', 'dataPortfolio', 'stacks', 'suites'], outputs: ['versions'],
    spec: 'design/MODEL-V3.md §4.6', code: `${E}models/runs.ts:continualSystem / applyStreamPeriod`,
  },
  {
    id: 'suites', label: 'Suites set RL ceiling, hackability', cadence: 'daily',
    what: 'Engineers and expert-data cash build or harden a family\'s suite: fidelity scales its RL ceiling, exploitability raises reward-hacking pressure; tasks go stale when upkeep is short.',
    inputs: ['chSuiteWork', 'cash', 'buildQueue', 'upkeepServed'], outputs: ['suites', 'cash'],
    spec: 'design/MODEL-V3.md §4.3', code: `${E}models/suites.ts:completeSuiteWork / decaySuites`,
  },
  {
    id: 'evals', label: 'Evaluations measure models as work', cadence: 'daily',
    what: 'A suite needs safety research engineers, inference compute and engineers; it yields measured levels with error; a release suite at the framework\'s depth lets a version out.',
    inputs: ['versions', 'safAlloc', 'buildQueue', 'chEvalPolicy', 'chFramework'], outputs: ['evalTasks', 'measuredLevels'],
    spec: 'design/MODEL-V3.md §10', code: `${E}models/evals.ts:evalsDay / releaseEvals / autoEvaluate`,
    note: 'Spec: research engineers + engineers. Code: the safety research engineers and the safety compute line (SR-21).',
  },
  {
    id: 'milestones', label: 'Work-type fit marks milestones', cadence: 'daily',
    what: 'Each day the live versions\' work-type fit is tested (coverage, cost vs the best human); first crossings record milestone days such as superhuman coder.',
    inputs: ['versions', 'domainLevels', 'pay', 'rentalPrice'], outputs: ['milestoneDays'],
    spec: 'design/MODEL-V3.md §6.4', code: `${E}models/capability.ts:milestonesSystem / updateMilestones; ${E}departments/workfit.ts:milestonesOf`,
  },

  // ── people ──
  {
    id: 'openPositions', label: 'Hiring targets open positions', cadence: 'weekly',
    what: 'Open positions per kind = (target teams − teams) × team size, less the hires already made toward the next team.',
    inputs: ['chHiringTargets', 'teams'], outputs: ['openPositions'],
    spec: 'design/bal/LABOUR-ROUND.md §4.2; design/MODEL-V3.md §8', code: `${E}departments/market.ts:marketWeek (via teams.ts:hiringSystem)`,
  },
  {
    id: 'hires', label: 'Labour market fills whole teams', cadence: 'weekly',
    what: 'Hires = a matching function of the outside pool, openings, pay premium, talent pull (approval) and morale; they add up until a full team arrives; pay relaxes toward the offer.',
    inputs: ['openPositions', 'chPremium', 'outsidePool', 'marketWage', 'approval', 'morale'], outputs: ['teams', 'pay'],
    spec: 'design/bal/LABOUR-ROUND.md §4.2', code: `${E}departments/market.ts:matchRate / marketWeek; ${E}departments/teams.ts:syncTeams`,
    note: 'The matching function and the wage are the labour market\'s (designer 2026-11-29: its own unit); today they run inside the lab\'s weekly hiring.',
  },
  {
    id: 'teamMoves', label: 'Letting go or moving costs morale', cadence: 'on action',
    what: 'Letting a team go costs morale by the share of the department let go; moving safety engineers to capabilities costs safety morale.',
    inputs: ['chTeamMoves', 'teams'], outputs: ['teams', 'morale'],
    spec: 'design/bal/LABOUR-ROUND.md (teams as whole chunks)', code: `${E}departments/teams.ts:releaseTeam / moveTeam`,
    note: 'The morale costs are code design values; no spec section states them.',
  },
  {
    id: 'stars', label: 'Stars raise research taste', cadence: 'on action',
    what: 'A named star from the outside group joins the researchers\' taste mean and adds their pay to payroll.',
    inputs: ['chStar', 'outsidePool'], outputs: ['taste', 'payroll'],
    spec: 'design/bal/LABOUR-ROUND.md §6', code: `${E}departments/stars.ts:starHire`,
  },
  {
    id: 'poach', label: 'Poaching takes a rival team', cadence: 'on action',
    what: 'A whole capabilities team joins from a rival with its tacit recipe (days of progress); the rival falls back; $0.5B cost, a 20% trade-secret suit risk, morale −3.',
    inputs: ['chPoach', 'cash', 'rivalsBest'], outputs: ['teams', 'diffused', 'cash', 'morale', 'chinaLab'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.1 (poach moves to the labour market)', code: `${E}departments/poach.ts:POACH (C4)`,
    note: 'No current spec section defines its numbers (research/17 §1.4). The rival side is the NPC poach-in shock (rivalLabs); chinaLab stands for the rival lab hit.',
  },
  {
    id: 'aiLabour', label: 'Agents add AI labour per work', cadence: 'daily',
    what: 'Each agent package (model + compute line) gives copies = compute ÷ FLOP per work-hour; the model\'s fit sets coverage; a CES with teams gives effective labour per work type.',
    inputs: ['chAgents', 'poolAgents', 'versions', 'domainLevels', 'teams', 'chTrusted', 'oversight'], outputs: ['aiLabour', 'taste'],
    spec: 'design/MODEL-V3.md §6.2-6.3, §8', code: `${E}departments/workfit.ts:workContext / effLabour / teamTaste; ${E}departments/agents.ts`,
    note: 'AI research taste (sd_AI) comes from the ideas fit of the frontier-research package.',
  },
  {
    id: 'buildQueue', label: 'Engineers work the build queue', cadence: 'daily',
    what: 'Build capacity (engineers + engineering agents) goes to run setups, adoptions and eval harnesses first, then upkeep of products, suites and monitors, then launches, tools and suite builds.',
    inputs: ['teams', 'aiLabour', 'chEngAlloc', 'deployments', 'suites', 'buildQueue'], outputs: ['buildQueue', 'upkeepServed'],
    spec: 'design/MODEL-V3.md §5.6 (engineers), §7.2', code: `${E}departments/build.ts:buildSystem / workQueue; ${E}departments/teams.ts:buildCapacity`,
  },

  // ── products ──
  {
    id: 'launch', label: 'Launches pass the deploy gate', cadence: 'on action',
    what: 'A product (channel, model line-up, price stance, safeguards, usage terms) goes live only if no evaluation, oversight review, charter, framework hold or commitment refuses it; engineers build the launch.',
    inputs: ['chProduct', 'chNoDropIn', 'versions', 'evalTasks', 'usgovRequirements', 'charterBlock', 'frameworkHolds', 'commitments', 'buildQueue'], outputs: ['deployments', 'buildQueue'],
    spec: 'design/MODEL-V3.md §7.1; design/archive/MARKET.md M1, M5-M6, M10', code: `${E}models/deployments.ts:deploy / deployGate; ${E}models/productOps.ts:product.launch / product.update / product.retire`,
    note: 'MODEL-V3 §7.3 has budget/standard/premium markups; MARKET M6 (built) has two stances, Best profit and Win share; prices are set in the product market.',
  },
  {
    id: 'tools', label: 'Tools extend what products do', cadence: 'on action',
    what: 'A tool unlocked by research is built by engineers for cash, then needs upkeep; it opens work types or sectors, extends horizon or adds a scaffold gain on its product.',
    inputs: ['chTools', 'knownIdeas', 'buildQueue', 'cash'], outputs: ['deployments', 'buildQueue', 'cash'],
    spec: 'design/MODEL-V3.md §7.2; design/archive/MARKET.md M9, M14', code: `${E}models/productOps.ts:feature.build / feature.toggle`,
    note: 'MODEL-V3 §7.2 has a thinking-effort feature; MARKET M8 removed it (effort fixed at max).',
  },
  {
    id: 'productPolicies', label: 'Products auto-upgrade their models', cadence: 'daily',
    what: 'Under the policies, live products switch to the newest model the gate clears.',
    inputs: ['chProductPolicy', 'versions', 'deployments'], outputs: ['deployments'],
    spec: 'design/MODEL-V3.md §14 (products row: the game does serving split, customers)', code: `${E}models/productOps.ts:productsSystem / upgradeProducts`,
    note: 'No spec section for the upgrade policy (R6 in code).',
  },
  {
    id: 'serving', label: 'Serving compute is split among products', cadence: 'daily',
    what: 'Auto: the serving pool serves the products earning most per H100e first and spreads spare by need; manual: the player\'s serving shares. A short product rations at its list price.',
    inputs: ['poolServing', 'chServing', 'servingNeed', 'productRevenue', 'frameworkHolds'], outputs: ['servingCompute'],
    spec: 'design/archive/MARKET.md M7 (Capacity); design/MODEL-V3.md §7.3', code: `${E}worldfx/revenue.ts:applyRevenue (servingPool); ${E}models/deployments.ts:setServing`,
    note: 'Runs inside the product market\'s revenue system, which also writes the lab\'s deployments (INPUT-REVIEW §2).',
  },
  {
    id: 'revenueRun', label: 'Sales become revenue run-rate', cadence: 'daily',
    what: 'The run-rate follows the products\' sales with 30-day smoothing; sales cash is booked as it accrues.',
    inputs: ['productRevenue', 'servingCompute', 'deployments', 'servingCost'], outputs: ['revenueRun', 'cash'],
    spec: 'design/FINANCE-V3.md §1 (momentum); design/V2-SPEC.md §3.7.6', code: `${E}finance/cashflow.ts:opexSystem (revenueRun); ${E}worldfx/revenue.ts:applyRevenue (cash)`,
    note: 'Revenue cash is booked by the product market\'s system, which also splits it to a parent or partners (INPUT-REVIEW D7). Sales depend on what the lab offers and serves.',
  },
  {
    id: 'openWeights', label: 'Open weights cost lead, move approval', cadence: 'on action',
    what: 'Releasing a model below your best raises the open-weights frontier rivals and China build on, and moves approval.',
    inputs: ['chOpenWeights', 'versions', 'control'], outputs: ['openWeightsG', 'approval', 'deployments'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.1', code: `${E}models/openWeights.ts:OPEN_WEIGHTS (C6); ${E}models/deployments.ts:releaseOpen`,
    note: 'A mission class\'s trust approval can refuse it (CORPORATE §2.3).',
  },
  {
    id: 'distillLeak', label: 'Rivals distil your live products', cadence: 'daily',
    what: 'China and rivals close part of their gap from your best servable product each release, by access and fit; KYC on APIs lowers access.',
    inputs: ['deployments', 'versions'], outputs: ['chinaLab'],
    spec: 'design/V2-SPEC.md §3.3.5 (distillation); design/world/OUTSIDE-WORLD.md §7.2', code: `${E}models/deployments.ts:distillationLeak; ${E}security/security.ts:securitySystem`,
    note: 'The catch-up rule itself is the rivals\' (npc/shocks.ts); the lab only supplies its products.',
  },

  // ── safety ──
  {
    id: 'signals', label: 'Training choices create trait pressure', cadence: 'on event',
    what: 'A run\'s quantities become signals: hackable reward (RL FLOP × suite exploitability), long-horizon RL, approval reward, CoT pressure, scale, distillation, eval-like data.',
    inputs: ['chPostDesign', 'chBaseDesign', 'suites', 'dataPortfolio', 'runs'], outputs: ['signals'],
    spec: 'design/MODEL-V3.md §11.2', code: `${E}safety/traits.ts (signals from run quantities, applyRunToTraits)`,
  },
  {
    id: 'traitPressure', label: 'Pressure moves hidden traits', cadence: 'on event',
    what: 'At each run every trait grows by its incoming edges\' pressure, in graph order; teacher traits pass to students within a base family; world draws set edge strengths.',
    inputs: ['signals', 'versions', 'traits'], outputs: ['traits'],
    spec: 'design/MODEL-V3.md §11.1-11.2; design/V2-SPEC.md §3.5.4', code: `${E}safety/traits.ts:stepTraits / applyRunToTraits / applyIdaCycle`,
  },
  {
    id: 'methods', label: 'Alignment methods heal or hide', cadence: 'on event',
    what: 'Methods used in training remove traits at a strength drawn per world; training against a detector adds masks that hide rather than heal.',
    inputs: ['chMethods', 'traits', 'techniques'], outputs: ['traits', 'masks'],
    spec: 'design/MODEL-V3.md §11.6', code: `${E}safety/methods.ts:methodRemoval / methodStrength`,
  },
  {
    id: 'traitDrift', label: 'Deployment drifts traits daily', cadence: 'daily',
    what: 'The learning stream and shared memory on the internal fleet drift goals (copies and memory signal); masks decay each day.',
    inputs: ['chStream', 'chAgents', 'traits', 'masks'], outputs: ['traits', 'masks'],
    spec: 'design/MODEL-V3.md §11.2 (S8); design/V2-SPEC.md §3.5.4', code: `${E}safety/traits.ts:traitsDailySystem`,
  },
  {
    id: 'safAlloc', label: 'Safety engineers and compute by need', cadence: 'daily',
    what: 'Safety research engineers (times AI labour) and the safety compute line serve evaluations, validation, cases and line experiments in the player\'s order.',
    inputs: ['teams', 'aiLabour', 'poolSafety', 'chSafReAlloc'], outputs: ['safAlloc'],
    spec: 'design/archive/RD-AUDIT/SAFETY-REDESIGN.md (SR-21); design/MODEL-V3.md §5.6 by analogy', code: `${E}safety/lineProjects.ts:safAllocation / resetSafAllocation`,
  },
  {
    id: 'safetyLines', label: 'Safety research finds tools, facts', cadence: 'daily',
    what: 'Safety projects run the research lifecycle: scientists ideate candidates (hidden effects drawn per project around the published value), safety engineers and compute run a small test and a frontier test; a finished result goes to research\'s outbox, which safety adopts (tools, line health).',
    inputs: ['sciOnProjects', 'safAlloc', 'chProjectQueue', 'versions'], outputs: ['lineResults', 'techniques', 'knownIdeas'],
    spec: 'design/safety/SPEC-RESEARCH.md §2.1–2.3', code: `${E}models/tree.ts:researchDay (safety part); ${E}models/research.ts:safResearchDay; ${E}safety/findings.ts:adoptFinishedResults`,
  },
  {
    id: 'detection', label: 'Evals and monitors update beliefs', cadence: 'daily',
    what: 'Behavioural evals (fooled by eval awareness), white-box audits, CoT reads and weekly runtime monitoring give noisy readings of traits into beliefs with ranges.',
    inputs: ['traits', 'masks', 'techniques', 'evalTasks', 'oversight'], outputs: ['beliefs'],
    spec: 'design/MODEL-V3.md §11.5', code: `${E}safety/detection.ts:safetyEvalSuite / runtimeMonitoring / observeVersion; ${E}safety/agendas.ts:safetyResearchSystem`,
  },
  {
    id: 'validation', label: 'Validation measures instrument reliability', cadence: 'daily',
    what: 'A job plants known behaviour in a test copy and counts how often an instrument (or method) finds it; reliability away from the measured model widens with the capability gap.',
    inputs: ['chValidation', 'techniques', 'safAlloc', 'versions'], outputs: ['reliability'],
    spec: 'design/MODEL-V3.md §11.5 (validated per model); SAFETY-REDESIGN SR-09', code: `${E}safety/validation.ts:validationStep`,
  },
  {
    id: 'investigations', label: 'Investigations give verdicts', cadence: 'daily',
    what: 'A case on a model or incident takes engineer-days and compute; its verdict odds come from the chosen instruments\' combined reliability; readings enter beliefs; footholds found are removed.',
    inputs: ['chInvestigate', 'safAlloc', 'techniques', 'incidents', 'traits'], outputs: ['cases', 'beliefs', 'footholds'],
    spec: 'design/MODEL-V3.md §11.5; design/V2-SPEC.md §3.5.8', code: `${E}safety/investigations.ts:investigationsStep`,
  },
  {
    id: 'monitors', label: 'Monitoring and control buy oversight', cadence: 'daily',
    what: 'Monitor coverage = budget ÷ (watched compute × cost ratio); strength = coverage × catch vs the watched model; control and human review add oversight, taxing AI labour.',
    inputs: ['poolMonitors', 'chControl', 'versions', 'chTrusted'], outputs: ['oversight', 'aiLabour'],
    spec: 'design/MODEL-V3.md §11.3 (oversight), §11.6 (control tax)', code: `${E}departments/agents.ts (monitor strength, agents.monitorBudget); ${E}safety/control.ts:controlTerms`,
  },
  {
    id: 'incidents', label: 'Danger formula makes incidents', cadence: 'daily',
    what: 'Per product and internal fleet, each act\'s rate = disposition × capability × opportunity × (1 − oversight); caught acts are internal incidents, the rest reach customers or stay silent.',
    inputs: ['traits', 'domainLevels', 'deployments', 'servedTokens', 'oversight', 'aiLabour'], outputs: ['incidents'],
    spec: 'design/MODEL-V3.md §11.3', code: `${E}safety/incidents.ts:incidentsSystem / deploymentRows / fireIncident`,
    note: 'Replaces V2-SPEC §3.5.10\'s κ·x^1.5 hazard (MODEL-V3 §15).',
  },
  {
    id: 'covert', label: 'Internal fleets act covertly', cadence: 'daily',
    what: 'With automated R&D, internal fleets attempt sabotage, backdoors, steering and hidden compute; uncaught acts become footholds or false safety findings.',
    inputs: ['traits', 'domainLevels', 'aiLabour', 'oversight'], outputs: ['covertActs', 'footholds', 'lineResults', 'hiddenCompute'],
    spec: 'design/MODEL-V3.md §11.3-11.4', code: `${E}safety/covert.ts:rollFleetCovert / safetySabotage / steerSuccessor`,
  },
  {
    id: 'footholds', label: 'Footholds grow when control slips', cadence: 'daily',
    what: 'Symptoms of hidden footholds can be seen and cases remove them; once effective control is low, footholds grow toward loss of control.',
    inputs: ['footholds', 'covertActs', 'oversight', 'cases', 'wsl'], outputs: ['footholds', 'effectiveControl', 'hiddenCompute'],
    spec: 'design/MODEL-V3.md §11.4', code: `${E}safety/footholdDetection.ts:footholdsStep; ${E}safety/control.ts:controlStep`,
  },
  {
    id: 'exfil', label: 'Capable schemers can escape', cadence: 'daily',
    what: 'Daily escape odds from power-seeking and scheming, CYBER level, the fleet\'s opportunity, weight security and containment; a noticed escape starts the hunt, an unnoticed one is a hidden foothold.',
    inputs: ['traits', 'domainLevels', 'wsl', 'oversight'], outputs: ['escape', 'footholds'],
    spec: 'design/V2-SPEC.md §3.5.10 (exfiltration); design/MODEL-V3.md §11.4', code: `${E}safety/incidents.ts:exfiltrationHazard; ${E}security/security.ts:securitySystem; ${E}safety/control.ts:escapeNoticed`,
  },
  {
    id: 'leaks', label: 'Incidents reach the public', cadence: 'daily',
    what: 'The disclosure policy and reporting laws decide what is disclosed; an undisclosed customer incident leaks when its public timer ends, a cover-up may be exposed; each moves approval.',
    inputs: ['incidents', 'chDisclosure', 'laws'], outputs: ['publicIncidents', 'approval'],
    spec: 'design/V2-SPEC.md §3.5.10 (detection and exposure); design/world/OUTSIDE-WORLD.md §8.1, §6.3', code: `${E}safety/responses.ts:disclosureStep / discloseIncident; ${E}safety/incidents.ts:tickTimers`,
    note: 'The lab pushes the public\'s approval directly (approvalPush); under the INPUT-REVIEW principle the public would apply it.',
  },
  {
    id: 'responses', label: 'Responses patch, retrain or restrict', cadence: 'on action',
    what: 'For a finding or incident: patch the signal for later runs, retrain against a detector (hides), targeted training, restrict a product, add control, or roll back a version.',
    inputs: ['chResponse', 'beliefs', 'techniques'], outputs: ['traits', 'masks', 'signals', 'deployments', 'versions'],
    spec: 'design/MODEL-V3.md §11.6; design/V2-SPEC.md §3.5.9', code: `${E}safety/responses.ts:applyResponse`,
  },
  {
    id: 'framework', label: 'Framework rules hold releases, runs', cadence: 'daily',
    what: 'Rules triggered by measured levels or believed traits require safeguards and evidence; the framework applies its package; what stays unmet holds deploys or frontier runs. Overrides cost safety morale.',
    inputs: ['chFramework', 'measuredLevels', 'beliefs', 'deployments'], outputs: ['frameworkHolds', 'deployments', 'morale'],
    spec: 'design/archive/RD-AUDIT/SAFETY-REDESIGN.md §3.8 (SR-19)', code: `${E}safety/packages.ts:frameworkSystem; ${E}safety/framework.ts:refreshFramework`,
    note: 'Not in MODEL-V3 (whose §10 has an eval policy only); specified in the archived safety redesign.',
  },
  {
    id: 'publish', label: 'Publishing findings informs the world', cadence: 'on action',
    what: 'Under the publish policy, findings join the world\'s published knowledge, which other labs\' safety and the economy read.',
    inputs: ['chPublish', 'lineResults'], outputs: ['publishedFindings'],
    spec: 'design/V2-SPEC.md §3.4.3 (publish or keep secret)', code: `${E}safety/findings.ts:publishFinding (safety.publish / safety.publishPolicy)`,
    note: 'INPUT-REVIEW D4: why the economy reads published findings is open.',
  },

  // ── security ──
  {
    id: 'wsl', label: 'Security spend raises weight security', cadence: 'daily',
    what: 'WSL moves toward the target by up to 0.006 a day while spend covers the requirement (rising with level and compute), decays when underfunded, never below the status-quo floor.',
    inputs: ['chSecurity', 'computeOnline'], outputs: ['wsl'],
    spec: 'design/V2-SPEC.md §3.6', code: `${E}security/security.ts:securitySystem / reqSpend / wslFloor`,
  },
  {
    id: 'spies', label: 'Privileged staff attract spies', cadence: 'daily',
    what: 'Spies = privileged staff (cut by siloing) × spy rate (doubles at China tension 2+) × clearances factor.',
    inputs: ['teams', 'chSiloing', 'chinaTension', 'usgovRequirements'], outputs: ['spies'],
    spec: 'design/V2-SPEC.md §3.6', code: `${E}security/security.ts:securitySystem / privilegedOf / spyRate`,
  },
  {
    id: 'secretsLeak', label: 'Spies leak secrets to China', cadence: 'daily',
    what: 'Each day spies with weak secrets security pull China\'s lab toward you by a share of the gap.',
    inputs: ['spies', 'wsl'], outputs: ['chinaLab'],
    spec: 'design/V2-SPEC.md §3.6 (secrets leak)', code: `${E}security/theft.ts:secretsLeakDaily; ${E}security/security.ts:securitySystem`,
  },
  {
    id: 'theft', label: 'Weak security invites weight theft', cadence: 'daily',
    what: 'Daily theft odds from China\'s attacker level vs your defence (WSL less spies); a theft gives China your best internal model; detection rises with WSL and counter-intelligence.',
    inputs: ['wsl', 'spies', 'chinaTension', 'chSiloing', 'versions'], outputs: ['chinaLab', 'thefts'],
    spec: 'design/V2-SPEC.md §3.6; design/world/OUTSIDE-WORLD.md §7.2', code: `${E}security/theft.ts:theftHazardDaily / executeTheft`,
    note: 'INPUT-REVIEW §2: today the lab\'s security writes China\'s lab state directly.',
  },
  {
    id: 'whistle', label: 'Low morale breeds staff leaks', cadence: 'daily',
    what: 'Whistleblower odds grow with what is worth leaking and low safety morale; with a whistleblower channel the concern is handled inside instead (safety morale +5).',
    inputs: ['morale', 'incidents', 'chPledges'], outputs: ['publicIncidents', 'morale'],
    spec: 'design/V2-SPEC.md §3.6 (insider leak); design/world/OUTSIDE-WORLD.md §8.2 (The leak)', code: `${E}security/security.ts:whistleHazard / securitySystem`,
  },

  // ── finance ──
  {
    id: 'runningCosts', label: 'Running costs drain cash daily', cadence: 'daily',
    what: 'Each day cash pays power and upkeep of owned sites (grid or gas price, 3% of capex a year), spot rentals and debt interest.',
    inputs: ['siteMW', 'installedChips', 'cloudContracts', 'debts', 'creditSpread'], outputs: ['cash', 'computeCosts'],
    spec: 'design/V2-SPEC.md §3.7.6; design/DATACENTERS.md §2', code: `${E}finance/cashflow.ts:opexSystem; ${E}compute/power.ts:powerAndOMPerYear; ${E}finance/debt.ts:interestPerYear`,
  },
  {
    id: 'payroll', label: 'Payroll drains cash monthly', cadence: 'monthly',
    what: 'Each month cash pays every head\'s pay (stars included), the security spend and the transition fund.',
    inputs: ['teams', 'pay', 'chSecurity', 'chTransitionFund'], outputs: ['cash', 'payroll'],
    spec: 'design/V2-SPEC.md §3.7.6', code: `${E}finance/cashflow.ts:payrollSystem; ${E}departments/teams.ts:payrollOf`,
  },
  {
    id: 'contracts', label: 'Contracts pay out monthly', cadence: 'monthly',
    what: 'Each month the ledger pays take-or-pay cloud, chip tranches, leases and power contracts; partners take their revenue share or distribution cut.',
    inputs: ['ledger', 'revenueRun', 'deals'], outputs: ['cash', 'computeCosts', 'capexPaid'],
    spec: 'design/FINANCE-V3.md §4-5; design/corp/CORPORATE.md §5.2', code: `${E}finance/cashflow.ts:payrollSystem (ledger, revenueShareRate, distributionCut)`,
  },
  {
    id: 'raise', label: 'Equity rounds trade shares for cash', cadence: 'quarterly',
    what: 'A round up to min(dilution cap × valuation, your pool left) closes next quarter at the mark; it dilutes holders and adds a promise (milestone, pitch).',
    inputs: ['chRaise', 'valuation', 'poolShare', 'credibility', 'control'], outputs: ['cash', 'ownership', 'promises', 'equityRaised'],
    spec: 'design/FINANCE-V3.md §2.1-2.2', code: `${E}finance/equity.ts:startRaise / closePendingRound (fin.raise, fin.followOn)`,
    note: 'Closing runs inside the finance market\'s quarterly system (capitalQ).',
  },
  {
    id: 'promises', label: 'Promises are judged at deadline', cadence: 'quarterly',
    what: 'Each round\'s milestone is judged at its deadline, weighted by the round\'s size: met raises credibility and board mood, missed by more than 20% lowers both.',
    inputs: ['promises', 'versions', 'computeOnline', 'revenueRun'], outputs: ['credibility', 'boardConfidence'],
    spec: 'design/FINANCE-V3.md §2.3-2.4', code: `${E}finance/promises.ts:judgePromises`,
    note: 'Runs inside the finance market\'s quarterly system (capitalQ).',
  },
  {
    id: 'debt', label: 'Debt borrows against assets, cash flow', cadence: 'on action',
    what: 'Credit line ≈ 2-4% of valuation, chip-backed loans up to 60% of chip value, bonds only with positive cash flow; interest = rates + a spread by rating.',
    inputs: ['chDebt', 'valuation', 'installedChips', 'creditSpread', 'rating'], outputs: ['debts', 'cash'],
    spec: 'design/FINANCE-V3.md §3', code: `${E}finance/debt.ts:drawDebt / repayDebt / creditLineCapacity`,
  },
  {
    id: 'rating', label: 'Cash flow and leverage set rating', cadence: 'quarterly',
    what: 'The rating comes from operating cash flow, liquidity vs fixed obligations and debt plus commitments vs revenue; a covenant breach or unpaid maturity hits the board.',
    inputs: ['cash', 'revenueRun', 'computeCosts', 'payroll', 'debts', 'ledger'], outputs: ['rating', 'boardConfidence', 'debts'],
    spec: 'design/FINANCE-V3.md §3', code: `${E}finance/debt.ts:ratingScore / covenantsBreached / rollMaturities`,
    note: 'Runs inside the finance market\'s quarterly system (capitalQ).',
  },
  {
    id: 'partner', label: 'Partner deals swap equity for commitment', cadence: 'on action',
    what: 'A partner invests in tranches paid as you spend your dollar commitment on its supply (≈ 4×); exclusivity, IP access and distribution cost visibly and end with the deal.',
    inputs: ['chPartner', 'valuation', 'chipPrice', 'creditSpread', 'poolShare'], outputs: ['deals', 'ledger', 'cash', 'ownership'],
    spec: 'design/corp/CORPORATE.md §5.2-5.4; design/FINANCE-V3.md §6', code: `${E}finance/deals.ts:signPartner / signFollowOn; ${E}finance/investors.ts:settleTranches`,
    note: 'IP access lets the partner\'s rival lab close on you (rivalLabs side). Tranches settle in capitalQ (finance market).',
  },
  {
    id: 'distressMoves', label: 'Distress moves buy time', cadence: 'on action',
    what: 'Down round (anti-dilution, board mood −15), rescue (a partner stake with strings), renegotiating commitments for warrants, cancelling cancellable contracts, selling chips at the rental-market price.',
    inputs: ['chDistress', 'financeState', 'valuation', 'installedChips', 'rentalPrice'], outputs: ['cash', 'ownership', 'ledger', 'boardConfidence', 'installedChips'],
    spec: 'design/FINANCE-V3.md §2.5, §6.2, §8', code: `${E}finance/actions.ts:fin.downRound / fin.rescue / fin.renegotiate / fin.cancelContract / fin.sellChips / fin.acceptRepriced / fin.pullRepriced`,
  },
  {
    id: 'ipo', label: 'Listing opens the public pool', cadence: 'on action',
    what: 'Once, while healthy and the window is open: up to 5% dilution plus a one-time public pool; public holders get seats; dual-class keeps founder votes.',
    inputs: ['chIPO', 'financeState', 'poolShare'], outputs: ['cash', 'ownership', 'control'],
    spec: 'design/FINANCE-V3.md §2.6; design/corp/CORPORATE.md §4', code: `${E}finance/actions.ts:fin.ipo`,
  },
  {
    id: 'recap', label: 'Lifting the profit cap: a year', cadence: 'quarterly',
    what: 'After about four quarters of review the profit cap goes and conditional tranches are paid; the mission body stays; safety morale −3.',
    inputs: ['chRecap'], outputs: ['control', 'deals', 'morale'],
    spec: 'design/corp/CORPORATE.md §4', code: `${E}finance/actions.ts:fin.recap / fin.refuseRecap; ${E}finance/investors.ts:capitalQSystem`,
  },
  {
    id: 'control', label: 'Votes decide board and controller', cadence: 'on event',
    what: 'Seats follow votes (the CEO plus 6, largest remainder); a holder above 50% controls; class powers (safety committee, trust or security approval) can block releases.',
    inputs: ['ownership', 'usgovRequirements'], outputs: ['control', 'charterBlock'],
    spec: 'design/corp/CORPORATE.md §2-3', code: `${E}finance/control.ts:holdingsOf / controllerOf; ${E}finance/charter.ts:charterReleaseBlock`,
    note: 'Recomputed when a round, deal, IPO, rescue or merger closes; the government\'s golden share comes from the DPA event.',
  },
  {
    id: 'boardMood', label: 'Board mood follows named causes', cadence: 'quarterly',
    what: 'Confidence reverts toward 60 and falls when behind the best rival and for public incidents, weighted by seat kinds; promises, down rounds and breaches push it too.',
    inputs: ['rivalsBest', 'versions', 'publicIncidents', 'control', 'boardConfidence'], outputs: ['boardConfidence'],
    spec: 'design/FINANCE-V3.md §7.4', code: `${E}finance/board.ts:boardQSystem / boardMood`,
  },
  {
    id: 'ouster', label: 'Low confidence leads to ouster', cadence: 'quarterly',
    what: 'Below 40 the critics can get a seat (+15 now, the board leans their way); below 25 after a 60-day warning the board votes seat by seat on removing you.',
    inputs: ['boardConfidence', 'control', 'chCritics'], outputs: ['control', 'boardConfidence'],
    spec: 'design/FINANCE-V3.md §7.5; design/corp/CORPORATE.md §3.3', code: `${E}finance/board.ts:ousterVote (boardQSystem); ${E}finance/actions.ts:fin.critics`,
  },
  {
    id: 'runway', label: 'Runway sets financial state', cadence: 'quarterly',
    what: 'Runway in quarters sets healthy (6+), tight or distress (under 3 or a breach); cash below zero past a 30-day grace, after the credit line, is insolvency.',
    inputs: ['cash', 'payroll', 'computeCosts', 'revenueRun', 'ledger', 'debts'], outputs: ['financeState', 'boardConfidence'],
    spec: 'design/FINANCE-V3.md §8', code: `${E}finance/board.ts:updateRunwayState; ${E}finance/cashflow.ts:checkSolvency (daily)`,
  },
  {
    id: 'ownerBudget', label: 'Owners fund divisions by budget', cadence: 'quarterly',
    what: 'A controlling parent or government pays its yearly plan × min(1, 0.5 + confidence ÷ 120) each quarter and judges yearly goals; overspending costs confidence.',
    inputs: ['control', 'boardConfidence', 'cash'], outputs: ['cash', 'boardConfidence'],
    spec: 'design/corp/CORPORATE.md §3.2; design/FINANCE-V3.md §13', code: `${E}finance/parent.ts:divisionQ`,
  },

  // ── outreach ──
  {
    id: 'briefing', label: 'Briefing shows government your lab', cadence: 'on action',
    what: 'The briefing level decides how much of your internal progress (milestones, the tested model) the government sees; the government moves trust.',
    inputs: ['chBriefing', 'milestoneDays', 'versions'], outputs: ['govView'],
    spec: 'design/world/OUTSIDE-WORLD.md §3.1, §8.1', code: `${E}world/usgov.ts:BRIEF_OFFICIALS (B7) / briefingEffect`,
  },
  {
    id: 'pledges', label: 'Pledges bind future choices', cadence: 'on action',
    what: 'Pre-deploy testing, a published framework, a whistleblower channel and safety pledges become commitments; binding ones refuse what they forbid; honour, amend or break move approval and trust.',
    inputs: ['chPledges'], outputs: ['commitments', 'approval', 'govView'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.1-8.2', code: `${E}safety/actions.ts:A1 / A3 / A6 / safety.pledge; ${E}actors/commitmentActions.ts:CMT_HONOUR / CMT_AMEND / CMT_BREAK`,
  },
  {
    id: 'transitionFund', label: 'Transition fund re-employs workers', cadence: 'monthly',
    what: 'A yearly sum (paid monthly with payroll) speeds re-employment of workers AI displaced.',
    inputs: ['chTransitionFund'], outputs: ['reemployment'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.1', code: `${E}worldfx/actions.ts:wfx.transitionFund`,
    note: 'The economy reads the lab\'s policy value directly; the cash leg is in payroll.',
  },
  {
    id: 'moonshot', label: 'Moonshots speed world technologies', cadence: 'on action',
    what: 'Cash spent on a world technology advances it, gated on your models\' domain levels.',
    inputs: ['chMoonshot', 'cash', 'domainLevels'], outputs: ['worldTechs', 'cash'],
    spec: 'design/world/OUTSIDE-WORLD.md §8.1; design/MODEL-V3.md §7.4', code: `${E}worldfx/actions.ts:wfx.moonshot`,
    note: 'INPUT-REVIEW §2: the action writes the economy\'s technologies directly.',
  },
];
