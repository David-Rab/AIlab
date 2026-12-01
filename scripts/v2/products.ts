// GUARDS: product launch, live edit (preview = next tick), monitors and incident exposure, Auto serving, tool build and
// upkeep, Agent mode gates, retire / save, and the internal agent packages (monitor budget, fleets). Mechanism checks.
// COST: no long runs: one game built once and cloned (day 0 / day 3), the day-900 fixture for R7, 5-20 simulated days in
// all; the incident roll is rigged (no sampling) and the eval cadence constructed. About 11 CPU-s. TIER: quick.
// Products and live edit (BUILD-PLAN R6; STRUCTURE §1 R4, §4.4; decisions D5, D7). Owner: WS1.
//   P1  products at the leader start: kind, standard tier, no features/mini/monitor; policies; sector packs built (D5)
//   P2  neutral package: a product's domain G is its model's plus its settings ΔG (RD-P04b productGVec); capacity rate has no monitor/mini term
//   P3  live edit: product.update (price, model, monitor) keeps the product live (same id, start day); the before →
//       after preview equals what the next tick computes; changes apply at the next tick (D7)
//   P4  D7 monitor overhead = 0.25 × serve ratio (mini on its full model 6.25%); catch rate falls with the gap
//   P5  monitor hooks the incident hazard: a caught incident stays internal (no public timer)
//   P6  Auto serving: most $ per H100e first, cut recorded on the lowest-rate product, Σ served = pool; no cut with
//       slack; the override (product.serving) turns Auto off and keeps hand-set shares
//   P7  features: build through the engineers' queue (cash + team-weeks), switch on per product, effect on demand;
//       unknown idea / not built are refused with their reason
//   P8  Agents launch gate: measured time horizon vs the task length; eval suites no longer expire; auto-evaluate
//       refreshes the internal model; upgrade-to-newest moves a product to a better cleared version
//   P9  retire; save round trip with an edited product
//   C2  tool data (every product tool acts where offered) and tool upkeep (block at the end)
//   MK-11: features and sector adaptations are the product tools of data/v2/tools.ts (FEATURES / FEATURE_BY_ID below
//   are PRODUCT_TOOLS / PRODUCT_TOOL_BY_ID); certification follows a harness (models/certs.ts).
import type { FeatureFx } from '../../src/data/v2/features';
import { CERT_CASH, CERT_DAYS, PRODUCT_TOOLS as FEATURES, PRODUCT_TOOL_BY_ID as FEATURE_BY_ID } from '../../src/data/v2/tools';
import { PRODUCT_MONITOR_WATCH } from '../../src/data/v2/oversight';
import { SECTORS } from '../../src/data/v2/sectors';
import { engDemand, featureInUse, featureUpkeepTW, upkeepLines } from '../../src/engine/v2/departments/build';
import { fxOn, productOffer, settingsDG } from '../../src/engine/v2/worldfx/serving';
import { ATTENDED_AI_SHARE } from '../../src/data/v2/serving';
import { productGVec } from '../../src/engine/v2/worldfx/mix';
import { domainScaleGs } from '../../src/engine/v2/models/capability';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { featureView, previewDeployments } from '../../src/engine/v2/worldfx/productView';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { act, makeCtx, tick } from '../../src/engine/v2/core/loop';
import { deserialize, serialize, stateHash } from '../../src/engine/v2/core/save';
import { deployGate } from '../../src/engine/v2/models/deployments';
import { previewEdit } from '../../src/engine/v2/models/productOps';
import { monitorOverhead } from '../../src/engine/v2/models/products';
import { AGENT_USES } from '../../src/data/v2/agents';
import { COLLUSION_TRAITS } from '../../src/data/v2/features';
import { catchOf, deploymentRows, incidentsSystem } from '../../src/engine/v2/safety/incidents';
import { watchStrength } from '../../src/engine/v2/safety/acts';
import { NO_RESTRAINT, stop } from '../../src/engine/v2/safety/stop';
import { productWatcher, setProductWatcher, setStaffWatcher, staffWatcher } from '../../src/engine/v2/safety/restraint';
import { TRUTH } from '../../src/engine/v2/safety/safetyView';
import type { Deployment, GameStateV2, ModelVersion, SectorId, TraitId } from '../../src/engine/v2/types';
import { applyRevenue, revenueReadout, servingPool } from '../../src/engine/v2/worldfx/revenue';
import { FIXTURE_DIR, check, finish, pushVersionCopy } from './lib';
import { safetyAgents } from '../../src/engine/v2/departments/split';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentSplitShare, agentVersion, internalFleets, monitorBudget, monitorCostRatio, monitorCoverage } from '../../src/engine/v2/departments/agents';
import { MONITOR_SAME } from '../../src/data/v2/agents';
/** A product monitor's watcher part at full watch (the one stop function, TRUTH). */
const productFlag = (s: GameStateV2, v: ModelVersion, m: ModelVersion) => stop(s, { kind: 'misbehaviour', trait: 'RH' }, { internal: false, humanShare: 0 }, v, { ...NO_RESTRAINT, monitors: [{ m, watched: 1 }] }, TRUTH).watchers[0];
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
import { agentsView, previewAgentChange } from '../../src/engine/v2/departments/agentActions';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { REEVAL_DAYS } from '../../src/data/v2/evals';
import { autoEvaluate, openEval, reevalReason } from '../../src/engine/v2/models/evals';
import { ACTION_BY_ID } from '../../src/engine/v2/core/registry';

import { POSITION_BY_ID } from '../../src/data/v2/starts';
import { distillDaysPerYear } from '../../src/engine/v2/models/productOps';
import { RECIPE_LEAK_SHARE } from '../../src/engine/v2/production/diffusion';
import { alignOf } from '../../src/engine/v2/safety/align';

const game = () => newGame(defaultSetupV2({ seed: 2027, world: 'tl-central', alignment: 'medium', tutorial: false }));
// One game is built once and cloned per block (TESTING §2): day 0 and day 3 (the old "run(s, 3)" start).
const DAY0 = game();
const fresh0 = () => structuredClone(DAY0);
const DAY3 = structuredClone(DAY0);
for (let i = 0; i < 3; i++) tick(DAY3, { skip: ['endings'] });
const fresh = () => structuredClone(DAY3);
const run = (s: GameStateV2, n: number) => {
  for (let i = 0; i < n; i++) tick(s, { skip: ['endings'] });
};
const prod = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch && d.status !== 'withdrawn')!;
const near = (a: number, b: number, rel = 0.01) => Math.abs(a - b) <= rel * Math.max(1e-9, Math.abs(b));
/** A copy of a version as another variant (tests only). */
function cloneVersion(s: GameStateV2, from: ModelVersion, id: string, over: Partial<ModelVersion>): ModelVersion {
  const v = { ...JSON.parse(JSON.stringify(from)), id, name: `${from.name}-${id}`, status: 'ready', ...over } as ModelVersion;
  pushVersionCopy(s, v, from.id);
  return v;
}

// ───────── P1, P2 ─────────
{
  const s = fresh0();
  const ext = s.player.deployments.filter((d) => d.channel !== 'internal');
  // CP3 rewrite (RD-P01a / TIERS): a product may start with a lineup of the lab's own versions (no single mini).
  const own = new Set(s.player.models.versions.map((v) => v.id));
  // CP4b (RF-P1): the leader starts with the tools OpenAI had shipped by 2025-07-01 (data/v2/starts.ts), each product
  // carrying the start's list for its channel, all of them built.
  const startTools = (ch: Deployment['channel']) => POSITION_BY_ID.frontier.products.find((x) => x.channel === ch)?.features ?? [];
  const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
  check(ext.length === 3 && ext.every((d) => d.kind === 'product' && d.stance === 'profit' && sameSet(d.features, startTools(d.channel)) && d.features.every((f) => s.player.features.includes(f)) && !productWatcher(d) && (d.lineup ?? []).every((id) => own.has(id))),
    'P1 leader start: Chat, API, Enterprise are products at the standard tier with the start\'s built tools for their channel (RF-P1) and no monitor; any lineup is of the lab\'s own versions',
    ext.map((d) => `${d.channel}: ${d.features.join('+') || '-'}`).join('; '));
  const pol = s.player.policies;
  check(pol.servingAuto && pol.autoEvaluate && !pol.upgradeToNewest && !pol.autoSplit.on, 'P1 policies: Auto serving on, auto-evaluate on, upgrade off; Auto-split idle compute off');
  // CP3: "P1 D5 the leader start has sector packs built" deleted (RD-P08 deleted the sectorPacks feature).
  const v0 = s.player.models.versions[0];
  const g0 = domainScaleGs(s.hidden.timeline, v0);
  check(ext.every((d) => productGVec(s, d, v0).every((x, i) => Math.abs(x - g0[DOMAIN_IDS[i]] - settingsDG(s, d)) < 1e-12)), 'P2 a plain product\'s domain G is its model\'s plus its settings ΔG (neutral)');
  check(ext.every((d) => monitorOverhead(s, d) === 0), 'P2 no monitor, no overhead');
}

// ───────── P3 live edit ─────────
{
  const s = fresh();
  const api = prod(s, 'api');
  const id = api.id;
  const start = api.startDay;
  const v0 = s.player.models.versions[0];
  const pv = previewEdit(s, api, { stance: 'share', monitorId: v0.id }, undefined, 0); // the edit's first day: what the next tick computes
  const year = previewEdit(s, api, { stance: 'share', monitorId: v0.id });
  check(!!pv.before && !!pv.after && pv.fromDay === s.time.day + 1 && year.years === 1 && !!year.after, 'P3 preview has before and after, for the next day and for the coming year, and takes effect at the next tick', `from ${pv.fromDay}`);
  const err = act(s, 'product.update', { id, stance: 'share', monitorId: v0.id });
  check(!err, 'P3 product.update applies', err ?? '');
  const d = prod(s, 'api');
  check(d.id === id && d.startDay === start && d.status === 'live' && d.stance === 'share' && productWatcher(d) === v0.id, 'P3 the product stays live (same id and start day) with the new stance and monitor');
  tick(s, { skip: ['endings'] });
  const after = d.revenueRate ?? 0;
  check(near(after, pv.after!.revenue, 0.03), 'P3 the preview of the first day is what the next tick computes: revenue (±3%)', `${pv.after!.revenue.toFixed(3)} vs ${after.toFixed(3)}`);
  check(near(d.needH100e ?? 0, pv.after!.needH100e, 0.05), 'P3 the preview of the first day: serving need (incl. monitor) matches the next tick (±5%)', `${pv.after!.needH100e.toFixed(0)} vs ${d.needH100e}`);
  const err2 = act(s, 'product.update', { id, monitorId: 'none', stance: 'profit' });
  check(!err2 && !productWatcher(prod(s, 'api')) && prod(s, 'api').stance === 'profit', 'P3 a monitor can be removed live; the stance changed back');
  const bad = act(s, 'product.update', { id, versionId: 'nope' });
  check(!!bad, 'P3 an unknown model is refused', bad ?? '');
}

// ───────── P4, P5 monitors ─────────
{
  const s = fresh0();
  const v0 = s.player.models.versions[0];
  // V4: the monitor overhead reads FLOP per token (a quarter-size mini: ×0.25).
  const mini = cloneVersion(s, v0, 'VM', { variant: 'mini', fpt: v0.fpt * 0.25 });
  const api = prod(s, 'api');
  setProductWatcher(api, mini.id);
  check(Math.abs(monitorOverhead(s, api) - PRODUCT_MONITOR_WATCH * 0.25) < 1e-9, 'P4 SR-12: a quarter-size mini monitor watching every pass costs 25% of serving need (watched share × cost ratio)', monitorOverhead(s, api).toFixed(4));
  // Late-game levels (M grows with level; at the start every model has M ≈ 1, so there is no gap yet).
  // CP3 rewrite (SR-12): the real catch reads the true levels (Lg); measured levels only feed the believed rate.
  const hi = cloneVersion(s, v0, 'VH', {});
  hi.Lg = 11;
  mini.Lg = 9.5;
  const same = productFlag(s, hi, hi);
  const weak = productFlag(s, hi, mini);
  check(same.flagged > weak.flagged && weak.gapOom > 0 && same.gapOom === 0, "P4 a product monitor's flag falls with the oversight gap (the stop function's monitor watcher)", `same ${same.flagged.toFixed(2)}, mini ${weak.flagged.toFixed(2)}, gap ${weak.gapOom.toFixed(2)}`);
  // P5: force hazard on Chat with a same-model monitor: caught incidents are internal.
  const chat = prod(s, 'consumer');
  setProductWatcher(chat, v0.id);
  alignOf(s, v0.id).traitsTrue.SYC = 1;
  alignOf(s, v0.id).traitsTrue.RH = 1;
  const before = s.player.safety.incidents.length;
  const ctx = makeCtx(s);
  // Every act trait at 1; obfuscation kept at its start value, so the monitor reads legible reasoning (CHOICES B1).
  const obf = alignOf(s, v0.id).traitsTrue.OBF;
  for (const t of Object.keys(alignOf(s, v0.id).traitsTrue) as TraitId[]) alignOf(s, v0.id).traitsTrue[t] = 1;
  alignOf(s, v0.id).traitsTrue.OBF = obf;
  // CP3d: RD-P10 rolls each product at its served usage per model (servedBy), which the revenue system (order 60) sets
  // before incidents (80) every day; a fresh game has none yet, so serve once first.
  applyRevenue(s, ctx);
  // P5 forced odds (TESTING §2, no rare-event sampling): the incident roll is rigged so every site's hazard fires every
  // run, on the highest-hazard non-misuse act, and every catch roll succeeds. Then one run per case shows what the monitor
  // does to an incident's exposure; the catch rate itself (what the real rolls would give) is read from catchOf.
  const rig = {
    chance: () => true, float: () => 0.5, range: (lo: number) => lo, int: (lo: number) => lo,
    weighted: <T,>(xs: { item: T; weight: number }[]) => [...xs].filter((x) => (x.item as { source: string }).source !== 'misuse').sort((p, q) => q.weight - p.weight)[0].item,
  };
  const rigged = { ...ctx, rng: () => rig } as unknown as typeof ctx;
  const chatInc = () => s.player.safety.incidents.slice(before).filter((x) => x.deploymentId === chat.id && x.trueSource !== 'misuse');
  incidentsSystem.run(s, rigged);
  const withMon = chatInc();
  check(withMon.length >= 1 && withMon.every((x) => x.exposure === 'internal' && x.publicTimerDays === undefined),
    'P5 a monitored product: its caught incident stays internal (no public exposure, no timer)', `${withMon.length} incident(s): ${withMon.map((x) => x.exposure).join(', ')}`);
  const rowsC = deploymentRows(s, chat, v0, 1).filter((r) => r.source !== 'misuse' && r.h > 0);
  const coll = (r: { source: string }) => COLLUSION_TRAITS.includes(r.source as TraitId);
  const plainC = rowsC.filter((r) => !coll(r)).map((r) => catchOf(s, chat, v0, r));
  const collC = rowsC.filter(coll).map((r) => catchOf(s, chat, v0, r));
  check(plainC.length > 0 && plainC.every((c) => c > 0.5) && collC.every((c) => c < Math.min(...plainC) && c > 0.3),
    'P5 a same-model monitor catches most of the product incidents (catch > 0.5 on every act a copy does not cover for; lower, ×0.6 of the flag, on the collusion-relevant ones)',
    `plain ${plainC.map((c) => c.toFixed(2)).join(' / ')}; collusion-relevant ${collC.map((c) => c.toFixed(2)).join(' / ')} (same-model flag ${productFlag(s, v0, v0).flagged.toFixed(2)})`);
  setProductWatcher(chat, undefined);
  const n1 = chatInc().length;
  incidentsSystem.run(s, rigged);
  const noMon = chatInc().slice(n1);
  check(noMon.length >= 1 && noMon.every((x) => x.exposure === 'public'), 'P5 without the monitor the same incident is public (consumer channel)', `${noMon.map((x) => x.exposure).join(', ')}`);
}

// ───────── P6 Auto serving ─────────
{
  const s = fresh0();
  // A7: the start serves its whole need (sector buyers spread as measured, free users on a free tier), so the test moves
  // four fifths of the serving share to training to make the pool short.
  s.player.split.training += 0.8 * s.player.split.serving;
  s.player.split.serving *= 0.2;
  run(s, 5);
  const rd = revenueReadout(s);
  const pool = servingPool(s);
  const served = rd.deps.reduce((a, x) => a + x.servingH100e, 0);
  check(near(served, pool, 1e-6), 'P6 Auto uses the whole serving pool', `${served.toFixed(0)} of ${pool.toFixed(0)}`);
  const short = rd.deps.reduce((a, x) => a + x.needH100e, 0) > pool;
  if (short) {
    // A6b: Chat's paying users (a $22 plan) earn the most per H100e and are served first, then the work-hours by revenue
    // per H100e, and Chat's free users (earning nothing) last.
    const chat = rd.deps.find((x) => x.channel === 'consumer')!;
    const cutShare = (x: (typeof rd.deps)[number]) => x.cutH100e / Math.max(1, x.needH100e);
    const paid = rd.deps.filter((x) => x.channel !== 'consumer');
    const freeFirst = chat.cutH100e <= (chat.needFree ?? 0) + 1e-6 && (chat.cutFree ?? 0) >= (chat.needFree ?? 0) - 1e-6 && (chat.needFree ?? 0) > 0;
    // MK-CP restatement: since MK-6 prices are set by competition, not cost-plus, so per-hour work no longer earns the same
    // per H100e on every product; Auto serves the most revenue per H100e first (design/MARKET-V4.md "Serving": one queue
    // over every model's buyers, revenue.ts serveQueue), so the cut shares differ. Was: an equal cut share everywhere.
    check(freeFirst && paid.some((x) => x.cutH100e > 0) && paid.every((x) => cutShare(x) <= 1 + 1e-9),
      'P6 short of serving: Chat\'s free users are cut first, then work-hours (by revenue per H100e)', rd.deps.map((x) => `${x.channel} cut ${Math.round(x.cutH100e)} of ${Math.round(x.needH100e)}${x.needFree !== undefined ? ` (free need ${Math.round(x.needFree)})` : ''}`).join(', '));
    check(s.player.deployments.some((d) => (d.cutH100e ?? 0) > 0), 'P6 the cut is recorded on the product (cutH100e)');
  } else check(false, 'P6 a fifth of the serving share is short of serving');
  // Plenty of serving: no cut.
  const s2 = fresh0();
  s2.player.computeOnline *= 20;
  const rd2 = revenueReadout(s2);
  check(rd2.deps.every((x) => x.cutH100e < 1e-6 && x.revenue >= x.demand - 1e-9), 'P6 with slack nothing is cut and every product is demand-bound');
  // Override.
  const chat = prod(s, 'consumer');
  const err = act(s, 'product.serving', { id: chat.id, share: 0.6 });
  check(!err && !s.player.policies.servingAuto && Math.abs(prod(s, 'consumer').servingShare - 0.6) < 1e-9, 'P6 override: a hand-set share turns Auto off', err ?? '');
  tick(s, { skip: ['endings'] });
  check(Math.abs(prod(s, 'consumer').servingShare - 0.6) < 1e-9, 'P6 with Auto off the share stays as set');
  check(!act(s, 'products.policy', { servingAuto: true }) && s.player.policies.servingAuto, 'P6 Auto can be switched back on');
}

// ───────── P7 features ─────────
{
  const s = fresh();
  // The leader start spends more engineer team-weeks on product upkeep than its engineers have (upkeep is served before
  // builds), so the build queue would wait; the player puts builds first (build.engAlloc) to use the queue (see report).
  act(s, 'build.engAlloc', { order: 'builds,upkeep,runs' });
  const cash0 = s.player.finance.cash;
  // CP4b (RF-P1): at the leader start every feature is built or its idea known (Companion), so the unknown-idea gate is
  // checked on the spinout start (no tools; Long context + memory unknown).
  const sp = newGame(defaultSetupV2({ seed: 2027, world: 'tl-central', alignment: 'medium', tutorial: false, labKind: 'breakaway' }));
  const no = act(sp, 'feature.build', { id: 'memory' });
  check(!!no && /Needs the idea/.test(no) && !sp.player.features.includes('memory') && !sp.player.build.queue.some((it) => it.kind === 'feature' && it.ref === 'memory'),
    'P7 a feature whose idea is unknown cannot be built', no ?? '');
  const chat = prod(s, 'consumer');
  const early = act(s, 'product.update', { id: chat.id, features: [...chat.features, 'companion'].join(',') });
  check(!!early && /not built/.test(early), 'P7 a feature cannot be switched on before it is built', early ?? '');
  const err = act(s, 'feature.build', { id: 'companion' });
  check(!err && s.player.build.queue.some((it) => it.kind === 'feature' && it.ref === 'companion') && s.player.finance.cash < cash0, 'P7 Companion mode goes on the engineers\' build queue and costs cash', err ?? '');
  let days = 0;
  while (!s.player.features.includes('companion') && days < 60) {
    run(s, 1);
    days++;
  }
  check(s.player.features.includes('companion'), 'P7 the engineers build it', `${days} d`);
  const c = prod(s, 'consumer');
  const pv = previewEdit(s, c, { features: [...c.features, 'companion'] }, undefined, 0); // the product's other tools stay on (RF-P1 start tools); the first day
  const yr = previewEdit(s, c, { features: [...c.features, 'companion'] }); // and the year: users arrive as the customer stock moves
  const on = act(s, 'product.update', { id: c.id, features: [...c.features, 'companion'].join(',') });
  // RD-B11 (B14): the enabler acts once, in the users' app choice: the preview shows it in the users at the target
  // share (the customer stock moves there gradually), not as a same-day jump in demand.
  const uT = (x: typeof pv.before) => x?.cust.usersTarget ?? 0;
  check(!on && c.features.includes('companion') && uT(pv.after) > uT(pv.before) * 1.001 && pv.after!.demand <= pv.before!.demand * (1 + 1e-9) && yr.after!.demand > yr.before!.demand,
    'P7 switched on for Chat: the companion segment (a task enabler) raises the users at the target share (preview); no jump in demand the first day, demand rises over the year as the customer stock moves',
    `target users ${(uT(pv.before) / 1e6).toFixed(0)}M → ${(uT(pv.after) / 1e6).toFixed(0)}M; demand first day ${pv.before!.demand.toFixed(2)} → ${pv.after!.demand.toFixed(2)}, year ${yr.before!.demand.toFixed(2)} → ${yr.after!.demand.toFixed(2)}`);
  const api = prod(s, 'api');
  const wrong = act(s, 'product.update', { id: api.id, features: [...api.features, 'companion'].join(',') });
  check(!!wrong, 'P7 a feature is offered only on its products', wrong ?? '');
}

// ───────── P8 gates and policies ─────────
{
  const s = fresh0();
  const v0 = s.player.models.versions[0];
  v0.evals.suiteDay = -200;
  check(deployGate(s, v0, 'api') === true, 'P8 an old eval suite no longer blocks a launch (no expiry)', String(deployGate(s, v0, 'api')));
  // MARKET-V4 B4c: Agent mode is an ordinary harness: a horizon extender, no gate. Its effect reaches the offer through
  // the same typed path as Memory's, for a weak model and a strong one alike (the weak model gains a little, the strong a lot).
  {
    const am = FEATURE_BY_ID.agentMode;
    check(am.fx.length === 1 && am.fx[0].kind === 'horizon' && am.fx[0].mult > 1 && am.fx[0].work === 'all', 'P8 Agent mode is a horizon extender on all work (no gate field)', JSON.stringify(am.fx));
    const gains: number[] = [];
    for (const dg of [-2, 3]) {
      const a = clone(s);
      const ap = prod(a, 'api');
      const mv = a.player.models.versions.find((v) => v.id === ap.versionId)!;
      mv.build = { ...mv.build!, dg: (mv.build?.dg ?? 0) + dg };
      const before = productOffer(a, ap, 'SOFT').a;
      a.player.features.push('agentMode');
      ap.features.push('agentMode');
      gains.push(productOffer(a, ap, 'SOFT').a - before);
    }
    check(gains.every((g) => g > 0), 'P8 Agent mode raises coverage on a weak model and on a strong one, with no horizon requirement', `coverage gain weak ${gains[0].toFixed(4)}, strong ${gains[1].toFixed(4)}`);
  }
  // MARKET-V4 B5: a product's buyers hand AI all the work it can do (autonomy 1) unless its no-drop-in usage policy makes
  // a person attend every AI work-hour (ATTENDED_AI_SHARE); Agent mode and its gate do not change it.
  {
    const a = clone(s);
    const ap = prod(a, 'api');
    const mv = a.player.models.versions.find((v) => v.id === ap.versionId)!;
    mv.build = { ...mv.build!, dg: (mv.build?.dg ?? 0) + 3 };
    const lev = () => productOffer(a, ap, 'SOFT').autonomy;
    const off = lev();
    a.player.features.push('agentMode');
    ap.features.push('agentMode');
    const on = lev();
    const A = ATTENDED_AI_SHARE;
    ap.usagePolicy.noDropInReplacement = true;
    const noDrop = lev();
    ap.usagePolicy.noDropInReplacement = false;
    check(off === 1 && on === 1 && noDrop === A, 'P8 (MARKET-V4 B5) a no-drop-in product is attended (AI does ATTENDED_AI_SHARE of the work it could); Agent mode leaves autonomy at 1', `autonomy off ${off}, on ${on}, no drop-in ${noDrop}`);
  }
  // Model v3 D7: a re-run is a suite as work (models/evals.ts); auto-evaluate queues one for a policy model whose suite is
  // REEVAL_DAYS old. Constructed (was: play 45 days and read the age; a running suite costs ~1 CPU-s a day): a fresh suite
  // queues nothing, an overdue one queues one suite, and with the policy off none.
  const iv = s.player.models.versions.find((v) => v.id === s.player.agents.capRoutine.versionId)!;
  iv.evals.suiteDay = s.time.day;
  autoEvaluate(s);
  const freshQ = !!openEval(s, iv.id);
  iv.evals.suiteDay = s.time.day - REEVAL_DAYS;
  s.player.policies.autoEvaluate = false;
  autoEvaluate(s);
  const offQ = !!openEval(s, iv.id);
  s.player.policies.autoEvaluate = true;
  autoEvaluate(s);
  check(!freshQ && !offQ && !!openEval(s, iv.id) && reevalReason(s, iv) === 'cadence', `P8 auto-evaluate queues a suite for the internal model once it is ${REEVAL_DAYS} days old (not before, not with the policy off)`, `queued: fresh ${freshQ}, policy off ${offQ}, overdue ${!!openEval(s, iv.id)}`);
  // Upgrade policy.
  const api = prod(s, 'api');
  const cur = s.player.models.versions.find((v) => v.id === api.versionId)!;
  const better = cloneVersion(s, cur, 'VU', { day: s.time.day, G: cur.G + 0.24 });
  better.evals.measuredL = (cur.evals.measuredL ?? 0) + 0.5;
  better.evals.suiteDay = s.time.day;
  run(s, 1);
  check(prod(s, 'api').versionId === cur.id, 'P8 upgrade policy off: the product keeps its model');
  act(s, 'products.policy', { upgradeToNewest: true });
  run(s, 1);
  check(prod(s, 'api').versionId === better.id && prod(s, 'api').status === 'live', 'P8 upgrade policy on: the product moves to the newer cleared model, live');
}

// ───────── P9 retire, save ─────────
{
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const ent = prod(s, 'enterprise');
  act(s, 'product.update', { id: prod(s, 'api').id, monitorId: v0.id, stance: 'share' });
  const r = act(s, 'product.retire', { id: ent.id });
  check(!r && ent.status === 'withdrawn', 'P9 product.retire withdraws the product', r ?? '');
  run(s, 1);
  check(!revenueReadout(s).deps.some((x) => x.id === ent.id), 'P9 a retired product earns nothing');
  const blocked = act(s, 'retireVersion', { versionId: v0.id });
  check(!!blocked, 'P9 a model in use (product or monitor) cannot be retired', blocked ?? '');
  const s2 = deserialize(serialize(s));
  run(s, 5);
  run(s2, 5);
  check(stateHash(s) === stateHash(s2), 'P9 save round trip with an edited product stays deterministic');
}

// ───────── R7: internal agent packages (Company › Agents at work) ─────────
{
  const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day900.json'), 'utf8'));
  // SAFMECH: monitoring coverage from monitoring compute (AI 2027 fn 51). The default package (a copy of the watched
  // model on routine and frontier research) at the default budget (20% of the safety pool).
  check(Math.abs(monitorCoverage(0.01, 1, 0.1) - 0.1) < 1e-12 && monitorCoverage(0.2, 1, 0.1) === 1 && monitorCoverage(0, 1, 0.1) === 0,
    'M1 AI 2027 fn 51: "a monitoring budget of 1% of total compute" with "a distilled system that has 10% of the cost" monitors "1/10 of the forward passes" (capped at 1)', `${monitorCoverage(0.01, 1, 0.1)}`);
  setStaffWatcher(s, 'capRoutine', MONITOR_SAME);
  setStaffWatcher(s, 'capFrontier', MONITOR_SAME);
  s.player.split.monitors = 0.2;
  const b = monitorBudget(s);
  const watched = agentSplitShare(s, 'capRoutine') + agentSplitShare(s, 'capFrontier') + (staffWatcher(s, 'eng') ? agentSplitShare(s, 'eng') : 0) + (staffWatcher(s, 'safetyRe') ? agentSplitShare(s, 'safetyRe') : 0) + (staffWatcher(s, 'safetySci') ? agentSplitShare(s, 'safetySci') : 0);
  // RD-A05a: the monitors' line is a share of TOTAL compute (split.monitors), not of the safety pool; SR-13b: the control
  // protocol's trusted-model compute (`control`) comes out of the line first, the monitors get the rest.
  const left = b.budget - Math.min(b.budget, b.control);
  check(Math.abs(b.need - watched) < 1e-12 && Math.abs(b.coverage - Math.min(1, left / watched)) < 1e-12 && Math.abs(b.used - (Math.min(b.budget, b.control) + Math.min(left, watched))) < 1e-12,
    'M2 copies of the watched models: coverage = (the monitors line, 20% of total compute, less the control protocol share) ÷ the watched compute (cost ratio 1); unspent budget stays with the lines', JSON.stringify(b));
  const iv = internalVersion(s)!;
  const onIv = AGENT_USES.filter((u) => agentVersion(s, u)?.id === iv.id).reduce((a, u) => a + agentSplitShare(s, u), 0);
  check(Math.abs(watchStrength(s, iv) - (watched / onIv) * b.coverage) < 1e-12 && internalFleets(s).length === 1 && internalFleets(s)[0].usage === 1, 'A1 default: one internal fleet at usage 1, monitor strength = coverage × the monitored jobs share of the fleet (no gap)', `${watchStrength(s, iv)}`);
  const more = clone(s);
  more.player.split.monitors = 0.6;
  const mini = s.player.models.versions.find((v) => v.variant === 'mini' && (v.status === 'ready' || v.status === 'deployed'));
  check(monitorBudget(more).coverage > b.coverage || b.coverage === 1, 'M3 a larger monitoring budget watches more of the fleet', `${b.coverage.toFixed(3)} → ${monitorBudget(more).coverage.toFixed(3)}`);
  if (mini) {
    const cheap = clone(s);
    setStaffWatcher(cheap, 'capRoutine', mini.id);
    setStaffWatcher(cheap, 'capFrontier', mini.id);
    const bc = monitorBudget(cheap);
    check(bc.need < b.need && (bc.coverage > b.coverage || b.coverage === 1) && Math.abs(bc.need - watched * monitorCostRatio(cheap, 'capRoutine')) < 1e-9 * watched,
      'M4 a cheaper monitor (a distilled mini) costs its FLOP-per-token ratio per watched pass, so the same budget watches more', `need ${b.need.toFixed(4)} → ${bc.need.toFixed(4)}; coverage ${b.coverage.toFixed(3)} → ${bc.coverage.toFixed(3)}`);
  }
  const pv = act(clone(s), 'agents.monitorBudget', { share: 0.5 });
  check(!pv, 'M5 the monitoring budget is the player\'s setting (agents.monitorBudget)', pv ?? '');
  const old = s.player.models.versions.find((v) => v.variant === 'full' && v.status !== 'retired' && (v.evals.measuredL ?? 0) < (iv.evals.measuredL ?? 0) - 2);
  if (old) {
    const pf = previewAgentChange(s, 'capFrontier', { versionId: old.id });
    check(pf.after.mIdeas <= pf.before.mIdeas && pf.after.sdAI < pf.before.sdAI, 'A2 an older frontier-research model lowers AI taste and AI ideas labour', `${pf.before.mIdeas.toFixed(2)} → ${pf.after.mIdeas.toFixed(2)}`);
    const pm = previewAgentChange(s, 'capRoutine', { monitorId: old.id });
    check(pm.after.lanes.capRoutine.strength < 1 && pm.after.lanes.capRoutine.gap > 0, 'A3 an older monitor has an oversight gap and less than full strength', `gap ${pm.after.lanes.capRoutine.gap.toFixed(2)}`);
    const e = act(s, 'agents.set', { use: 'eng', versionId: old.id });
    check(!e && internalFleets(s).length === 2 && Math.abs(internalFleets(s).reduce((a, f) => a + f.usage, 0) - 1) < 1e-9, 'A4 an engineering model of its own is a second internal fleet (usages sum to 1)');
  }
  // RD-A05a: engineering agents have their own line on the Lab allocation (split.engineering; agents.set refuses a compute
  // change for 'eng'), so the check moves compute from that line to routine research and reads the Agents view.
  const less = clone(s);
  less.player.split.routine += 0.99 * less.player.split.engineering;
  less.player.split.engineering *= 0.01;
  const av0 = agentsView(s);
  const av1 = agentsView(less);
  check(av1.build < av0.build && av1.mExp >= av0.mExp, 'A5 less engineering compute: less build capacity, no fewer research agents (build is mostly human-bound at day 900, so the cut is small)', `build ${av0.build.toFixed(2)} → ${av1.build.toFixed(2)}; AI labour in experiments ${av0.mExp.toFixed(4)} → ${av1.mExp.toFixed(4)}`);
  act(s, 'agents.set', { use: 'capRoutine', monitorId: '' });
  act(s, 'agents.set', { use: 'capFrontier', monitorId: '' });
  const b6 = monitorBudget(s);
  check(b6.need === 0 && b6.used === Math.min(b6.budget, b6.control) && watchStrength(s, iv) === 0, 'A6 no monitors: no monitor compute reserved (only the control protocol line, SR-13b) and no monitoring of the fleet', JSON.stringify(b6));
  const t0 = s.player.policies.trustedToAI;
  const r = act(s, 'agents.trusted', { share: 0.9 });
  check(!r && Math.abs(s.player.policies.trustedToAI - 0.9) < 1e-12 && s.player.policies.trustedToAI > t0 && safetyAgents(s.player.split) > 0, 'A7 Trusted to AI: any share 0–100% (E2: no cap); starts the safety agents', `${s.player.policies.trustedToAI} · ${safetyAgents(s.player.split)}`);
}

// ───────── C2: every feature acts where it is offered; feature upkeep ─────────
//   C2a for each feature and each product it is offered on, at least one typed effect acts there (engine functions:
//       Chat reads fxOn / a tool's Chat appeal on 'CHAT' (RD-P07); sector products on the sectors they sell to; sector packs act
//       on every product); every typed effect acts on at least one of its products; the card's "here" flags agree
//   C2b Voice & vision on the API opens Media work (preview demand rises)
//   C2c built features charge the engineers' upkeep: ½ buildTW a year in use, a tenth while off everywhere, always in
//       use when they help the internal agents; sector packs nothing; featureView shows the same numbers
{
  const sectorsOf = (_ch: Deployment['channel']): SectorId[] => SECTORS.map((x) => x.id); // MK-1: Vetted sells into every sector
  const moves = (x: { dG: number; hMult: number; tok: number }) => x.dG !== 0 || x.hMult !== 1 || x.tok !== 1;
  // RD-P07: a tool acts on Chat through the app choice (consumer share), on a sector through its coverage there.
  const enOn = (fx: FeatureFx, sid: SectorId | 'CHAT') => fx.kind === 'enabler' && fx.share > 0 && (sid === 'CHAT' ? !!fx.consumer : !!fx.sectors?.includes(sid));
  const acts = (fx: FeatureFx, ch: Deployment['channel']): boolean => {
    if (ch === 'consumer') return fx.kind === 'enabler' ? enOn(fx, 'CHAT') : moves(fxOn([fx], 'CHAT'));
    return sectorsOf(ch).some((sid) => (fx.kind === 'enabler' ? enOn(fx, sid) : moves(fxOn([fx], sid))));
  };
  const deadPairs: string[] = [];
  const deadFx: string[] = [];
  const viewOff: string[] = [];
  for (const f of FEATURES) {
    for (const ch of f.products) {
      if (!f.fx.some((fx) => acts(fx, ch))) deadPairs.push(`${f.id}@${ch}`);
      if (!featureView(f, ch).lines.some((l) => l.here)) viewOff.push(`${f.id}@${ch}`);
    }
    // An enabler's consumer and sector parts count apart (Voice & vision's Media part could not act before C2).
    const parts = f.fx.flatMap((fx): FeatureFx[] => (fx.kind === 'enabler' && fx.consumer && fx.sectors?.length ? [{ ...fx, sectors: undefined }, { ...fx, consumer: undefined }] : [fx]));
    parts.forEach((fx, i) => { if (!f.products.some((ch) => acts(fx, ch))) deadFx.push(`${f.id}#${i}`); });
  }
  check(FEATURES.length > 0 && !deadPairs.length, 'C2a every feature has a typed effect that acts on each product it is offered on', deadPairs.join(', '));
  check(!deadFx.length, 'C2a every typed effect acts on at least one of its feature\'s products', deadFx.join(', '));
  check(FEATURES.length > 0 && !viewOff.length, 'C2a the feature row shows an effect "here" on every product it is offered on', viewOff.join(', '));

  const s = fresh();
  // CP4b (RF-P1), MK-11: the leader's API sells Creative studio (Media work moved there from Voice & vision, now
  // Chat-only); the preview adds it to the API without it (its other tools kept), so only Creative studio moves.
  const api = prod(s, 'api');
  const apiTools = [...api.features];
  api.features = apiTools.filter((f) => f !== 'creative');
  const pv = previewEdit(s, api, { features: [...api.features, 'creative'] });
  api.features = apiTools;
  check(s.player.features.includes('creative') && pv.after!.demand > pv.before!.demand, 'C2b Creative studio on the API opens Media work (demand rises)', `${pv.before!.demand.toFixed(3)} → ${pv.after!.demand.toFixed(3)}`);

  const fl = (g: GameStateV2) => upkeepLines(g).filter((l) => l.kind === 'feature');
  // CP4b (RF-P1): every tool the leader starts with is on a product, so each carries the in-use upkeep and nothing else does.
  const f0 = fl(s);
  check(f0.length === s.player.features.length && s.player.features.every((id) => near(f0.find((l) => l.ref === id)?.tw ?? NaN, featureUpkeepTW(FEATURE_BY_ID[id as keyof typeof FEATURE_BY_ID]), 1e-9)),
    'C2c the leader start carries the in-use upkeep (½ buildTW a year) of each tool it starts with, and no other feature upkeep', JSON.stringify(f0));
  const comp = FEATURE_BY_ID.companion;
  const mem = FEATURE_BY_ID.memory;
  const u0 = engDemand(s).upkeep;
  s.player.features.push('companion');
  const idle = fl(s).find((l) => l.ref === 'companion')?.tw ?? NaN;
  const u1 = engDemand(s).upkeep;
  check(near(idle, (0.1 * 0.5 * comp.buildTW) / 52, 1e-9) && near(u1 - u0, idle, 1e-6), 'C2c a built feature off everywhere costs a keep-alive (a tenth of ½ buildTW a year) on the upkeep need', `${idle.toFixed(4)} t-wk/wk`);
  const e = (() => { const cp = prod(s, 'consumer'); return act(s, 'product.update', { id: cp.id, features: [...cp.features, 'companion'].join(',') }); })();
  const full = fl(s).find((l) => l.ref === 'companion')?.tw ?? NaN;
  check(!e && near(full, (0.5 * comp.buildTW) / 52, 1e-9) && near(engDemand(s).upkeep - u0, full, 1e-6), 'C2c switched on for a live product it costs ½ its build team-weeks a year', `${full.toFixed(4)} t-wk/wk ${e ?? ''}`);
  // CP4b: Memory is built at the leader start (RF-P1) and on Chat / Enterprise. Since RD-A06 features no longer act on
  // the internal agents (their memory is the Agent memory tool, INTERNAL_TOOLS), so off on every product Memory is
  // idle like any feature: the keep-alive, not the in-use upkeep.
  const mem0 = fl(s).find((l) => l.ref === 'memory')?.tw ?? NaN;
  for (const d of s.player.deployments) d.features = d.features.filter((f) => f !== 'memory');
  const m = fl(s).find((l) => l.ref === 'memory')?.tw ?? NaN;
  check(near(mem0, featureUpkeepTW(mem), 1e-9) && near(m, featureUpkeepTW(mem, false), 1e-9) && !featureInUse(s, mem),
    'C2c Memory (RD-A06: no longer acts on the internal agents) is in use while on a product and idle at the keep-alive when off on every product', `${mem0.toFixed(3)} → ${m.toFixed(3)} t-wk/wk`);
  const vc = featureView(comp, 'consumer');
  const vm = featureView(mem, 'consumer');
  check(near(vc.upkeepTW, full, 1e-9) && near(vc.idleTW, idle, 1e-9) && near(vm.upkeepTW, mem0, 1e-9) && near(vm.idleTW, m, 1e-9),
    'C2c the feature tooltip\'s upkeep is the engine\'s (in use / off everywhere)', `companion ${vc.upkeepTW.toFixed(3)}/${vc.idleTW.toFixed(3)}, memory ${vm.upkeepTW.toFixed(3)}/${vm.idleTW.toFixed(3)}`);
}
// ───────── RD-B12 product lifecycle: packs on the product, launch features ─────────
{
  const s = fresh();
  act(s, 'build.engAlloc', { order: 'builds,upkeep,runs' }); // as in P7: upkeep would otherwise starve the launch's build
  const until = (g: GameStateV2, ok: () => boolean, max = 120) => {
    for (let i = 0; i < max && !ok(); i++) run(g, 1);
    return ok();
  };
  // MK-11 (M14): the leader's Enterprise carries the Research agent (covers Finance): its Finance certification started
  // on the first day, CERT_DAYS long. Back-office agent switched on starts Government's the next day, at CERT_CASH.
  const ent = prod(s, 'enterprise');
  const fin = (ent.certs ?? []).find((c) => c.sector === 'FIN');
  check(!!fin && fin.certDone - CERT_DAYS <= 1 && !(ent.certs ?? []).some((c) => c.sector === 'GOV'),
    'MK-11 a product carrying a harness that covers a certification sector starts that certification (Research agent → Finance)', JSON.stringify(ent.certs));
  s.player.features.push('backOffice');
  const tg = act(s, 'product.update', { id: ent.id, features: [...ent.features, 'backOffice'].join(',') });
  const cash1 = s.player.finance.cash;
  run(s, 1);
  const gov = (ent.certs ?? []).find((c) => c.sector === 'GOV');
  check(!tg && !!gov && Math.abs(gov.certDone - (s.time.day + CERT_DAYS)) <= 1,
    'MK-11 switching on a harness starts its sectors\' certifications (Back-office agent → Government)', `${tg ?? ''} ${JSON.stringify(ent.certs)} cash ${cash1.toFixed(3)} → ${s.player.finance.cash.toFixed(3)}`);
  const pk = [...(ent.certs ?? [])];
  // Relaunch (retire, then launch on the same channel): the new product takes the certifications over.
  const re = deserialize(serialize(s));
  const reEnt = prod(re, 'enterprise');
  act(re, 'product.retire', { id: reEnt.id });
  const l = act(re, 'product.launch', { channel: 'enterprise', versionId: reEnt.versionId });
  until(re, () => re.player.deployments.some((d) => d.channel === 'enterprise' && d.status !== 'withdrawn'));
  const ne = prod(re, 'enterprise');
  check(!l && !!ne && ne.id !== reEnt.id && JSON.stringify(ne.certs) === JSON.stringify(pk) && reEnt.certs.length === 0,
    'RD-B12 a relaunch on the channel takes over the retired product\'s certifications', l ?? JSON.stringify(ne?.certs));
  // A new launch starts with the lab's built tools for its channel on.
  const f = fresh();
  act(f, 'build.engAlloc', { order: 'builds,upkeep,runs' });
  f.player.features.push('agentMode', 'companion');
  const fa = prod(f, 'api');
  act(f, 'product.retire', { id: fa.id });
  const la = act(f, 'product.launch', { channel: 'api', versionId: fa.versionId });
  until(f, () => f.player.deployments.some((d) => d.channel === 'api' && d.status !== 'withdrawn'));
  const na = prod(f, 'api');
  check(!la && !!na && na.features.includes('agentMode') && !na.features.includes('companion'),
    "RD-B12 a new launch has the lab's built features for its channel on (other channels' and lab-level features not)", la ?? JSON.stringify(na?.features));
}

// ───────── RD-B20 preview truth, products: every preview line is what the action applies ─────────
{
  const pvOf = (s: GameStateV2, id: string, p: Record<string, string | number | boolean>) => ACTION_BY_ID.get(id)!.preview(s, p);
  const lines = (pv: ReturnType<typeof pvOf>) => [...pv.costs, ...pv.gains, ...pv.exposure].filter((l) => l.amount !== 0);
  const signed = (pv: ReturnType<typeof pvOf>, cur: string) => [...pv.gains.filter((l) => l.currency === cur).map((l) => l.amount), ...pv.costs.filter((l) => l.currency === cur).map((l) => -Math.abs(l.amount))].reduce((a, x) => a + x, 0);
  const only = (pv: ReturnType<typeof pvOf>, ok: string[]) => lines(pv).every((l) => ok.includes(l.currency) && l.probability === undefined) && !pv.exposure.length;
  const s = fresh();
  // MK-11: the sector adaptation and its preview are gone; a harness is a tool (build / toggle previews below). Its
  // certification's cash is booked the day it starts (models/certs.ts certStep).
  const c = clone(s);
  const ce = prod(c, 'enterprise');
  c.player.features.push('clinical');
  act(c, 'product.update', { id: ce.id, features: [...ce.features, 'clinical'].join(',') });
  const certCauses = () => Object.values(c.causes.byKey).flat().filter((x) => x.source === 'sector certification');
  const n0 = certCauses().length;
  run(c, 1);
  const paid = certCauses().slice(n0).reduce((a, x) => a + x.delta, 0);
  check((ce.certs ?? []).some((x) => x.sector === 'HEALTH') && near(paid, -CERT_CASH, 1e-9),
    'MK-11 a harness switched on books its certification\'s cash (Clinical assistant → Healthcare)', `${JSON.stringify(ce.certs)} paid ${paid}`);
  // Retire: the preview is the coming year without the product (buyers moving; the same market the revenue system computes on
  // the withdrawn state), its first day exactly the withdrawal's revenue; serving compute and rivals' distillation as it leaves them.
  const api = prod(s, 'api');
  const rt = pvOf(s, 'product.retire', { id: api.id });
  const r = clone(s);
  const rd0 = revenueReadout(r).total;
  const dd0 = distillDaysPerYear(r);
  const without = s.player.deployments.map((x) => (x.id === api.id ? { ...x, status: 'withdrawn' as const } : x));
  const yearRev = (y: number) => { const e = previewDeployments(s, without, api.id, {}, undefined, y); return e.totalAfter - e.totalBefore; };
  act(r, 'product.retire', { id: api.id });
  const lead = signed(rt, 'leadDays');
  // CP3 rewrite (RD-P01a / P08): the retired product's model may stay public through the other products' lineups, so
  // the distillation line is whatever the retirement really ends (possibly none), not always > 0.
  check(only(rt, ['revenue', 'compute', 'leadDays']) && Math.abs(signed(rt, 'revenue') - yearRev(1)) <= 0.006 && Math.abs(yearRev(0) - (revenueReadout(r).total - rd0)) <= 0.006 && Math.abs(lead + Math.round(distillDaysPerYear(r) - dd0)) <= 0.5,
    'RD-B20 retire preview: the revenue over the coming year without the product (its first day exactly what the withdrawal leaves) and the distillation it really ends; no trust risk', `${JSON.stringify(rt)} real rev ${revenueReadout(r).total - rd0} lead ${distillDaysPerYear(r) - dd0}`);
  // Update (model swap), serving share, tool change, product policy: no product-team time, no invented lead / approval risks.
  const up = pvOf(s, 'product.update', { id: api.id, stance: 'share' });
  const sv = pvOf(s, 'product.serving', { id: api.id, share: 0.1 });
  s.player.features.push('agentMode');
  const ft = pvOf(s, 'product.update', { id: api.id, features: [...api.features, 'agentMode'].join(',') });
  const po = pvOf(s, 'products.policy', { upgradeToNewest: true, autoEvaluate: false });
  check(only(up, ['revenue', 'compute', 'leadDays']) && only(sv, ['revenue', 'compute']) && only(ft, ['revenue', 'compute', 'leadDays']) && lines(po).length === 0,
    'RD-B20 update / serving / feature / policy previews carry only market and distillation lines', JSON.stringify({ up, sv, ft, po }));
  // Launch: build team-weeks as queued, market lines, the distillation the new product adds; no lead / approval odds.
  const L = clone(s);
  act(L, 'product.retire', { id: api.id });
  const ln = pvOf(L, 'product.launch', { channel: 'api', versionId: api.versionId });
  const lc = clone(L);
  const le = act(lc, 'product.launch', { channel: 'api', versionId: api.versionId });
  const lq = lc.player.build.queue.find((it) => it.kind === 'launch');
  const ltw = ln.costs.find((l) => l.currency === 'staffTime');
  check(!le && only(ln, ['revenue', 'compute', 'staffTime', 'leadDays']) && !!lq && !!ltw && near(-ltw.amount, lq.needTW, 1e-6),
    'RD-B20 launch preview: engineer team-weeks as queued, market and distillation lines only', `${le ?? ''} ${JSON.stringify(ln)}`);
  // RD-P05: open weights are a release act on the model (releaseOpen). RF-P6: China's line is the share of its recipe
  // gap it absorbs (openWeightsReleased's RECIPE_LEAK_SHARE.openWeights) with your estimate of its gap, not the hidden
  // gap; the rest is the rivals' distillation and the one-way release itself.
  const o = clone(s);
  const v = o.player.models.versions.find((x) => x.id === api.versionId)!;
  const op = pvOf(o, 'releaseOpen', { versionId: v.id });
  const cnLine = op.costs.find((l) => /China/.test(String(l.target)));
  check(only(op, ['progress']) && cnLine?.amount === -Math.round(RECIPE_LEAK_SHARE.openWeights * 100) && cnLine.unit === '%' && op.gains.length === 0,
    "RD-B20 / RD-P05 / RF-P6 open-release preview: China absorbs the open-weights share of its recipe gap (no hidden gap), no academia trust gain", JSON.stringify(op));
}

finish('products');
