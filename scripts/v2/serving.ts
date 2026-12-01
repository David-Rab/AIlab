// GUARDS: the serving / pricing / consumer / seat / work-demand invariants of the market (who pays what for work use, price
// never below cost, shares sum to 1, preview = effect, AI work within the work demand) and the exact decomposition of the fixed-capability
// price. Mechanism checks (shape, identities); the sourced start numbers (C1 700M users, A7 0.24 Wh, A8 revenue and spend
// shares, C5 paid share, A3 decline band) are calibration targets in scripts/v2/calreport/market.ts (TESTING.md §0).
// COST: quick (--smoke) ≈ 15 CPU-s: one game built once and cloned (day 3 / day 20), the day-0/400/900 fixtures, about 130
// simulated days in all; D2 runs 30 RefBot days from the day-900 fixture. Full: D2 runs 300 RefBot days (day 900 → 1200,
// ≈ 50 CPU-s more). TIER: quick (needs run.ts to pass --smoke) and full.
// Serving, products and sectors on work types (model v3 V4.4; design/archive/V3-BUILD.md "V4" and "V4 notes"). Owner: WS5.
//   S1  cost per work-hour ∝ FLOP per token (2·N_active) × tokens; a bigger model costs more per task (the size → cost
//       link v2's revenue exponent damped)
//   S2  capacity ∝ serving H100e (work-hours a year = H100e × 8766 ÷ H100e-hours per work-hour); revenue = min(demand,
//       capacity) × price
//   S3  price never below cost; never above the value of an hour at the tier's level unless serving costs more
//   S4  buyers move gradually: a better model raises the player's target work at once and its store moves toward it at
//       TAU_WORK (task S), not on release day
//   S5  sector feasibility is the shared work-type coverage function (monotone in fit and horizon); the cost gate reads
//       the physical price
//   S6  features are typed (enabler / horizon / scaffold) and apply to products and to internal agents
//   S7  lint: no revenue, price, cost or sector reader uses serveCost, multiplierRef or the M bridge
//   S8  NPC sellers on the same chain (MARKET-V4 B6): an NPC model's size is a function of its capability alone, anchored
//       on the player's start model; a rival short of serving compute turns the excess away, re-chosen and billed at the
//       receivers' prices (revenue.ts ration)
//   C1–C6 consumer demand (A2b, research/22 §2–3): reach and paid share are stocks moving toward their targets;
//       subscribers × price × 12 is the consumer line, independent of work hours; free users' need uses ≈ 9k tokens a
//       weekly-user-day (grown with the frontier, under an allowance) and is cut first; a better model than the free tier
//       raises the paid share; no subscription above the willingness to pay
//   H1–H6 Chat (MARKET-V4 B5): users choose by the ratio of free tiers' coverage; the paid share rises with the paid–free
//       gap and falls with a price above the going one; automatic usage limits; plan prices at the going rate
//   B1–B7 who pays for work use, and leverage (A2c, MARKET-V4 B2, research/22 §3–7): paid seats ⊆ the workers who use AI;
//       the providers' AI work-hours add up to A·E0·2000 within the work demand; seat revenue = seats × price × 12;
//       person-hours of use bill no one; leverage rises with horizon and coverage (attended use ≤ 1); a longer horizon and
//       token intensity raise the serving need, not people's hours; per-hour billing stays cost-plus
//   D1–D5 AI work within the work demand (rule 5); leverage = the tier mix's (λ − 1)·gate; the target attention- then
//       capability-limited; D5 the store's target per tier
//   A1–A3 price of a fixed capability (task A3, research/20 D3 ≈ ×10/yr): the cheapest model the lab could serve at
//       V0's level (a version or a distilled student) is a run planRun accepts; its price falls ×6–×900 a year (M9: the sourced ×9–×900), decomposed
//       into active parameters × FLOP per parameter × serving stack (utilisation) × tokens per task × $ per H100e-hour ×
//       margin (D10)
//   V1–V4 serving-efficiency ideas and tokens per task (task D10, research/20 D1–D3): the reference lab's serving stack
//       grows by its Inference-efficiency line (and rivals' by their aggregate research); decode utilisation and new
//       versions' FLOP per token follow it at the stated sizes (0.07 → 0.15, then 10^−rest); a model's reasoning tokens
//       fall with its RL recipe's G-equivalent (1 OOM per OOM, ≥ 0.1), not with the calendar
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRODUCT_TOOLS as FEATURES, PRODUCT_TOOL_BY_ID as FEATURE_BY_ID } from '../../src/data/v2/tools';
import { AGENT_WORK, ATTENDED_AI_SHARE, BUSINESS_TOKENS, CONSUMER_MKT } from '../../src/data/v2/serving';
import { TOOL_BY_ID } from '../../src/data/v2/features';
/** The old standard tier's markup (margin 0.6), kept here only as offer arithmetic for these checks (offerOf's
 *  markup); the game prices by the going rate (worldfx/mix.ts, worldfx/prices.ts). */
const MARKUP = { standard: 1 / 0.4 };
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { resolve, tick } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { decimalYear } from '../../src/engine/v2/core/time';
import { EVENT_BY_ID } from '../../src/engine/v2/core/registry';
import { engine } from '../../src/engine/v2/index';
import { refBot } from '../../src/engine/v2/bots/ref';
import { flopPerToken, labourOf, workFit } from '../../src/engine/v2/departments/workfit';
import { versionById } from '../../src/engine/v2/models/labs';
import { BUYER_GROUP_IDS, OPEN_MARKUP, appealOf, levelPaid, marketSeg, worldMix, type ServedTargets, type TierKind, type WorldMix } from '../../src/engine/v2/worldfx/mix';
import { offerGain, ratioChoice, type MarketWork, type Tier } from '../../src/engine/v2/worldfx/choice';
import { levelOfCover } from '../../src/engine/v2/worldfx/levels';
import { levelValueG } from '../../src/data/v2/market';
import { consumerUsers, providerSectorRevenue, revenueReadout, sectorSpendParts, sellerServing, servingPool } from '../../src/engine/v2/worldfx/revenue';
import { productCardView } from '../../src/engine/v2/worldfx/marketView';
import { adoptionRoom, personHoursOf, sectorHoursOf } from '../../src/engine/v2/worldfx/use';
import { WORK_STEP, perShareOf } from '../../src/engine/v2/worldfx/adoption';
import { REGIONS, REGION_SCALE, SECTORS } from '../../src/data/v2/sectors';
import { scaleAiWork } from '../../src/engine/v2/worldfx/sectors';
import { BUY_BETA, CHAT_BETA, LINEUP, OPEN_PLAN_SHARE, PLAN_MARKUP, PRICE_FLOOR, PRICE_TAU, WIN_SHARE_FRACTION } from '../../src/data/v2/serving';
import {
  blendTiers, buyerCostMixOf, businessTokens, lineupSizes, studentToHold, fxOn, h100eHoursPer, internalFx, offerOf, paidShareTarget, productOffer, reachTarget, sectorCover, sectorTheta, serveDollarsPerHour,
  tokEff, wagePerHour, chatFreeTier, labToolOpts, planCost, subscriberDay, freeUserDay, monthCost, tokenGrowth, tokenGrowthSince, chatGrowth, chatHoursPerDay,
} from '../../src/engine/v2/worldfx/serving';
import { consumerUse, workBilling } from '../../src/engine/v2/worldfx/readouts';
import { productOut } from '../../src/engine/v2/core/restraint';
import { paramsOfVersion, planRun } from '../../src/engine/v2/models/runs';
import { DISTILL } from '../../src/data/v2/runDesign';
import { baseParams, fptOfParams, fptOfSimpleModel, npcDecodeU, npcServeFpt, npcServeOom } from '../../src/engine/v2/npc/model';
import { npcModelFlop, setNpcModel } from '../../src/engine/v2/npc/lab';
import { gV0 } from '../../src/engine/v2/core/capScale';
import { SERVE_FLOP_MAX, TOK_MIN, TOK_PER_RL_OOM, INTERNAL_TOKENS_PER_WORK_HOUR, U_DECODE, U_DECODE_MAX, U_PREFILL } from '../../src/data/v2/workTypes';
import { SERVE_RATE0 } from '../../src/data/v2/npcLabs';
import { decodeUtilNow, decodeUtilOf, rlGOfBuild, serveFlopOomOf, serveNow, SERVE_U_OOM } from '../../src/engine/v2/models/stacks';
import { serveTechMult } from '../../src/engine/v2/models/runs';
import { agentFpt, agentFptEq, computeHoursPerWorkHour, lambdaOf } from '../../src/engine/v2/departments/workfit';
import type { BuyerGroupId, Deployment, GameStateV2, ModelVersion, SectorId } from '../../src/engine/v2/types';
import { FIXTURE_DIR, SMOKE, check, finish, pushVersionCopy } from './lib';
import { cheapestAt } from './cheapest';


const game = () => newGame(defaultSetupV2({ seed: 2027, world: 'tl-central', alignment: 'medium', tutorial: false }));
// One game is built once and cloned per section (TESTING §2): day 0, day 3 (the old "run(s, 3)" start) and, lazily, day 20.
const DAY0 = game();
const fresh0 = () => structuredClone(DAY0);
const DAY3 = structuredClone(DAY0);
for (let i = 0; i < 3; i++) tick(DAY3, { skip: ['endings'] });
const fresh = () => structuredClone(DAY3);
let day20: GameStateV2 | undefined;
const fresh20 = () => {
  if (!day20) {
    day20 = fresh();
    for (let i = 0; i < 17; i++) tick(day20, { skip: ['endings'] });
  }
  return structuredClone(day20);
};
const run = (s: GameStateV2, n: number) => {
  for (let i = 0; i < n; i++) tick(s, { skip: ['endings'] });
};
const prod = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch && d.status !== 'withdrawn')!;
const near = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1e-12, Math.abs(b));
const fixture = (d: number) => deserialize(readFileSync(join(FIXTURE_DIR, `day${d}.json`), 'utf8'));
function cloneVersion(s: GameStateV2, from: ModelVersion, id: string, over: Partial<ModelVersion>): ModelVersion {
  const v = { ...JSON.parse(JSON.stringify(from)), id, name: `${from.name}-${id}`, status: 'ready', ...over } as ModelVersion;
  pushVersionCopy(s, v, from.id);
  return v;
}

// ───────── S1 cost ∝ N_active × tokens; a bigger model costs more per task ─────────
{
  const tok = INTERNAL_TOKENS_PER_WORK_HOUR;
  const h1 = h100eHoursPer(2e12, tok);
  check(near(h100eHoursPer(4e12, tok), 2 * h1) && near(h100eHoursPer(2e12, { input: 2 * tok.input, output: 2 * tok.output }), 2 * h1),
    'S1 H100e-hours per work-hour ∝ FLOP per token and ∝ tokens', `${h1.toFixed(3)} H100e-h per agentic work-hour at 1T active`);
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const big = cloneVersion(s, v0, 'VB', { fpt: 2 * (v0.fpt ?? 2e12) });
  const rate = serveDollarsPerHour(s);
  const o1 = offerOf(s, [{ v: v0, fpt: flopPerToken(s, v0), w: 1 }], 'SOFT', { markup: MARKUP.standard, rate });
  const o2 = offerOf(s, [{ v: big, fpt: flopPerToken(s, big), w: 1 }], 'SOFT', { markup: MARKUP.standard, rate });
  check(near(o2.cost, 2 * o1.cost) && o2.price > o1.price, 'S1 a model with twice the active parameters costs twice as much per work-hour (and is priced higher)', `$${o1.cost.toFixed(2)} → $${o2.cost.toFixed(2)} per work-hour`);
  const g0 = workFit(s, v0, 'SWE').fit;
  void g0;
  // Model v3 F1: an NPC model serves its own base: 10× the training FLOP at the same tokens per parameter is √10 × the active
  // parameters and FLOP per token (N = √(FLOP/(6·tpp))), whatever its recipe.
  const rb = (flop: number, _e = 0) => fptOfParams(baseParams(flop));
  check(near(rb(3e27, 0) / rb(3e26, 0), Math.sqrt(10)) && rb(3e26, 0) === rb(3e26, 2), 'S1 NPC models: FLOP per token from their own base (×√10 per 10× training FLOP)', `${(rb(3e27, 0) / rb(3e26, 0)).toFixed(3)}×`);
}

// ───────── S2 capacity ∝ H100e; revenue = min(demand, capacity) × price ─────────
{
  const s = fresh();
  const rd1 = revenueReadout(s);
  const pool1 = servingPool(s);
  s.player.computeOnline *= 2;
  const rd2 = revenueReadout(s);
  // Work-hours per H100e of need are a property of the models and tokens, not of the pool. Restated (one queue, 2026-11-30):
  // was "$ per H100e fixed at any pool", a property of the product-average ranking and flat rationing, both gone; under the
  // one queue a bigger pool serves lower-earning buyers too, so revenue never falls and the products' compute doubles.
  const per = (x: { hours: number; needH100e: number }) => x.hours / Math.max(1e-9, x.needH100e);
  const sector = rd1.deps.filter((x) => x.channel !== 'consumer' && x.needH100e > 0);
  const ok = sector.length > 0 && sector.every((x) => near(per(rd2.deps.find((z) => z.id === x.id)!), per(x), 1e-6));
  const used = (rd: typeof rd1) => rd.deps.reduce((a, x) => a + x.servingH100e, 0);
  check(near(servingPool(s), 2 * pool1, 1e-9) && ok && rd2.total >= rd1.total - 1e-9 && near(used(rd2), 2 * used(rd1), 1e-6),
    'S2 serving compute: work-hours per H100e of need fixed by the models and tokens; double the pool, the products get double the compute and earn no less',
    `${sector.map((x) => `${x.channel} ${Math.round(per(x))} work-hours per H100e-year`).join('; ')}; revenue ${rd1.total.toFixed(2)}B → ${rd2.total.toFixed(2)}B`);
  check(rd2.deps.every((x) => x.revenue <= Math.min(x.demand, x.capacity) + 1e-9), 'S2 revenue never exceeds demand or capacity');
  const rate = serveDollarsPerHour(s);
  const api = rd2.deps.find((x) => x.channel === 'api')!;
  check(api.hours > 0 && api.pricePerHour > api.costPerHour, 'S2 a product prices above its cost (its list price: the going rate, ≥ cost × PRICE_FLOOR)', `cost $${api.costPerHour.toFixed(2)}, price $${api.pricePerHour.toFixed(2)} per work-hour at $${rate.toFixed(2)}/H100e-h`);
}

// ───────── S3 price never below cost, never above value (unless the work is worth less than serving it) ─────────
for (const d of [400, 900]) {
  const s = fixture(d);
  const mix = worldMix(s);
  const rate = serveDollarsPerHour(s);
  let bad = 0;
  let n = 0;
  let tiers = 0;
  for (const r of ['US', 'CN', 'ROW'] as const) for (const [sid, m] of Object.entries(mix.sec[r]) as [SectorId, (typeof mix.sec.US)[SectorId]][]) {
    const wage = wagePerHour(sid, r);
    const capOf = (a: number) => wage * Math.pow(levelValueG(sid), levelOfCover(a));
    mix.providers.forEach((p, i) => {
      if (!p.model || !m.prices[i]) return;
      const o = offerOf(s, [{ v: p.model, fpt: p.fpt ?? 2e12, w: 1 }], sid, { markup: p.markup, rate, ud: p.ud, tools: p.tools, ...labToolOpts(p.tools, sid, 'enterprise') }); // D10: the provider's decode utilisation (M5); MK-CP: its tools as mix.ts builds it (MK-11 labToolOpts: harness ΔG, tokens, horizon)
      n++;
      // The provider sells a lineup (its model and its cheap tiers) in each market (a rival's tools can make its lines
      // differ between markets); every tier's price is in [cost, max(cost × the floor, the value of an hour at its level)]
      // and the provider's price is its customers' tier mix of the sector's tier prices (≥ the mix's cost).
      const T = m.tiers;
      let mixP = 0;
      let mixC = 0;
      let capMax = 0;
      T.offers[i].forEach((t, k) => {
        mixP += T.weight[i][k] * T.price[i][k];
        mixC += T.weight[i][k] * t.cost;
      });
      for (const g of BUYER_GROUP_IDS) m.rerun.lineups[g][i].forEach((t, k) => {
        tiers++;
        const cap = Math.max(capOf(t.a), t.cost * (p.open ? OPEN_MARKUP : PRICE_FLOOR));
        if (t.price < t.cost * (1 - 1e-9) || t.price > cap * (1 + 1e-9)) bad++;
        if (T.weight[i][k] > 0) capMax = Math.max(capMax, cap);
      });
      if (!near(T.offers[i][0].cost, o.cost, 1e-9) || !near(m.prices[i], mixP, 1e-9) || m.prices[i] < mixC * (1 - 1e-9) || m.prices[i] > capMax * (1 + 1e-9)) bad++;
    });
  }
  check(n > 0 && bad === 0, `S3 day ${d}: every provider's price per work-hour is ≥ its cost and ≤ the value of an hour at the tier's level (unless serving costs more), tier by tier and for its customers' tier mix`, `${n} providers, ${tiers} tiers, ${bad} outside`);
  const rd = revenueReadout(s, mix);
  check(rd.deps.every((x) => x.channel === 'consumer' ? (x.subPrice ?? 0) >= (x.subCost ?? 0) - 1e-9 && (x.subPrice ?? 0) <= Math.max(CONSUMER_MKT.wtpMonth, x.subCost ?? 0) + 1e-9 : x.hours === 0 || x.pricePerHour >= x.costPerHour - 1e-9),
    `S3 day ${d}: the player's products price at or above their cost (Chat at most the willingness to pay, $${CONSUMER_MKT.wtpMonth}/month)`, rd.deps.map((x) => `${x.channel} ${x.channel === 'consumer' ? `$${(x.subCost ?? 0).toFixed(1)}→$${(x.subPrice ?? 0).toFixed(1)}/mo` : `$${x.costPerHour.toFixed(2)}→$${x.pricePerHour.toFixed(2)}/h`}`).join(', '));
}

// ───────── S4 buyers move gradually ─────────
{
  const s = fresh20();
  const mix0 = worldMix(s);
  const pi = mix0.providers.findIndex((p) => p.key === 'player');
  /** The player's AI work-hours in US Software (its store, Σ over the markets) and its target work there: at the choice's
   *  share, and at the share its serving compute can hold (revenue.ts servedTargets: the store heads for that one, M4). */
  const soft = (m: WorldMix) => m.sec.US.SOFT.work[pi];
  const softT = (m: WorldMix, sh?: ServedTargets) => Object.entries(m.sec.US.SOFT.mk).reduce((a, [g, x]) => a + (sh?.sec.US[marketSeg('SOFT', g as BuyerGroupId)]?.[pi] ?? x.target[pi]) * x.perShare[pi].reduce((b, y) => b + y, 0), 0);
  const w0 = soft(mix0);
  // A much better model on every product: the target rises at once and the store follows at TAU_WORK.
  const v0 = versionById(s, prod(s, 'api').versionId)!;
  const better = cloneVersion(s, v0, 'VX', { build: { ...v0.build!, dg: (v0.build?.dg ?? 0) + 1.5 } });
  // Its larger target needs more serving as the work arrives; serving gets 90% of the lab's compute, and the store heads for
  // the target that compute can hold (its served share; rationing has its own checks).
  for (const k of Object.keys(s.player.split) as (keyof typeof s.player.split)[]) if (k !== 'serving') s.player.split[k] *= 0.1;
  s.player.split.serving = 0.9;
  for (const d of s.player.deployments) if (d.channel !== 'internal') d.versionId = better.id;
  const mT = worldMix(s);
  const tgt = softT(mT);
  const held = softT(mT, revenueReadout(s, mT).served);
  run(s, 1);
  const w1 = soft(worldMix(s));
  run(s, 14); // 15 days in all (each day costs ~0.1 s; the expectations scale with the day count)
  const m15 = worldMix(s);
  const w15 = soft(m15);
  const want = 1 - Math.pow(1 - WORK_STEP, 15);
  check(held > 1.5 * w0 && tgt >= held && w1 - w0 < 0.05 * (held - w0) && w15 > w0 + 0.5 * want * (held - w0),
    "S4 a much better model: the player's target work rises at once; its store moves a little a day toward it (TAU_WORK)",
    `US Software work ${(w0 / 1e9).toFixed(3)}B → day 1 ${(w1 / 1e9).toFixed(3)}B → day 15 ${(w15 / 1e9).toFixed(3)}B (target ${(tgt / 1e9).toFixed(3)}B, ${(held / 1e9).toFixed(3)}B at what its serving compute holds; ${(softT(m15) / 1e9).toFixed(3)}B on day 15)`);
  const c0 = worldMix(s).consumer.US.share[pi];
  check(Number.isFinite(c0) && c0 > 0, 'S4 consumers are a stock too (moves in weeks)', c0.toFixed(3));
}

// ───────── S5 sector feasibility on the shared coverage function ─────────
{
  const s = fresh();
  const w = s.hidden.timeline;
  const th = sectorTheta(w, 'SOFT');
  const a = (f: number, h: number) => sectorCover(w, 'SOFT', f, h);
  check(a(th + 1, 600) > a(th, 600) && a(th, 600) > a(th - 1, 600) && a(th, 6000) > a(th, 60), 'S5 sector coverage rises with fit and with the time horizon');
  check(Math.abs(a(th, 1e9) - 0.5) < 1e-6, 'S5 at the sector\'s median-professional point (θ) the logistic part is ½');
  run(s, 2);
  const m = worldMix(s).sec.US.SOFT;
  check(m.F > 0 && m.F < 1 && m.K > 0.5 && m.K < 1 && Math.abs(s.world.sectors.US.SOFT.F - m.F) < 0.005, 'S5 the sector state reads feasibility and the cost gate from the market mix', `F ${m.F.toFixed(3)}, K ${m.K.toFixed(3)}`);
  const off = worldMix(s).sec.US.LOG;
  check(off.F < m.F, 'S5 robot-bound work (Logistics, PHYS 0.75) is less feasible than software', `LOG ${off.F.toFixed(3)} vs SOFT ${m.F.toFixed(3)}`);
}

// ───────── S6 typed features in products and internal use ─────────
{
  check(FEATURES.every((f) => f.fx.length > 0 && f.fx.every((x) => ['enabler', 'horizon', 'scaffold'].includes(x.kind))), 'S6 every feature has typed effects (enabler / horizon / scaffold)', FEATURES.map((f) => `${f.id}:${f.fx.map((x) => x.kind).join('+')}`).join(' '));
  const s = fresh();
  const api = prod(s, 'api');
  const base = productOffer(s, api, 'SOFT');
  s.player.features.push('coding');
  api.features.push('coding');
  const withF = productOffer(s, api, 'SOFT');
  const sc = FEATURE_BY_ID.coding.fx[0] as { dG: number; tokens: number };
  check(near(withF.fit, base.fit + sc.dG, 1e-9) && sc.tokens !== 1 && near(withF.cost, base.cost, 1e-12), 'S6 scaffold (coding agent) on a product: +ΔG fit in Software & IT; its token multiplier leaves the cost of a business work-hour alone (MARKET-V4 B5: the sourced profile is already agentic; internal agents still pay it)', `fit ${base.fit.toFixed(3)} → ${withF.fit.toFixed(3)}, cost $${base.cost.toFixed(2)} → $${withF.cost.toFixed(2)}`);
  // RD-A06 (DD-03): a product tool acts only inside its product; the lab's internal agents get the same typed effect from
  // the internal tool it owns (INTERNAL_TOOLS, built by engineers): the coding harness is the internal coding scaffold.
  const sI = fresh();
  const l0 = labourOf(sI, 'SWE');
  const inTool = TOOL_BY_ID.codingHarness.fx[0] as { dG: number; tokens: number };
  check(internalFx(s, 'SWE').tok === 1 && near(labourOf(s, 'SWE').fit.fit, l0.fit.fit, 1e-6), 'S6 a product tool does not touch the internal agents (it acts only inside its product offer)');
  sI.player.tooling = [...(sI.player.tooling ?? []), 'codingHarness'];
  const l1 = labourOf(sI, 'SWE');
  check(near(l1.fit.fit, l0.fit.fit + inTool.dG, 1e-6) && internalFx(sI, 'SWE').tok === inTool.tokens, 'S6 the internal coding harness (the internal tool) applies the typed scaffold to the engineering agents (fit +ΔG, × tokens per work-hour)', `${l0.fit.fit.toFixed(3)} → ${l1.fit.fit.toFixed(3)}`);
  const hz = fxOn(FEATURE_BY_ID.memory.fx, 'OFFICE');
  check(hz.hMult === 1.3 && fxOn(FEATURE_BY_ID.memory.fx, 'EXP').hMult === 1.3, 'S6 horizon extender (memory): × h50 on every work type, products and internal');
  const ent = prod(s, 'consumer');
  const pi = worldMix(s).providers.findIndex((p) => p.key === 'player');
  const rd0 = revenueReadout(s).deps.find((x) => x.id === ent.id)!;
  const tg0 = worldMix(s).consumer.US.target[pi];
  s.player.features.push('companion');
  ent.features.push('companion');
  const rd1 = revenueReadout(s).deps.find((x) => x.id === ent.id)!;
  const tg1 = worldMix(s).consumer.US.target[pi];
  // RD-B11 (B14): the enabler acts once, through the users' app choice (× appeal in the logit): the target share rises
  // by at most ×(1 + share); the same day's users (the customer stock) do not jump, as they did when revenue also
  // multiplied them by (1 + share).
  const en = FEATURE_BY_ID.companion.fx.find((x) => x.kind === 'enabler')!.share;
  check(tg1 > tg0 && tg1 <= tg0 * (1 + en) * (1 + 1e-9) && near(rd1.users ?? 0, rd0.users ?? 0, 1e-9),
    'S6 / RD-B11 task enabler (companion) opens Chat users once: through the users\' app choice (target ≤ ×(1 + share)), not again on the users',
    `US target ${tg0.toFixed(4)} → ${tg1.toFixed(4)} (×${(tg1 / tg0).toFixed(3)}, enabler ${en}); same-day users ${((rd0.users ?? 0) / 1e6).toFixed(0)}M → ${((rd1.users ?? 0) / 1e6).toFixed(0)}M`);
  run(s, 10);
  const rd2 = revenueReadout(s).deps.find((x) => x.id === ent.id)!;
  check((rd2.users ?? 0) > (rd1.users ?? 0), 'S6 the companion enabler\'s users arrive through the customer stock', `${((rd1.users ?? 0) / 1e6).toFixed(0)}M → ${((rd2.users ?? 0) / 1e6).toFixed(0)}M users after 10 days`);
}

// ───────── C consumer demand from measured anchors (A2b; research/22 §2–3) ─────────
{
  // C1 reach is a stock that moves toward its target (the best model's consumer-chat coverage), in both directions.
  const s = fresh();
  const tUS = reachTarget('US', worldMix(s).consumer.US.bestCover);
  s.world.fx.reach.US = 0.2;
  run(s, 1);
  const r1 = s.world.fx.reach.US;
  run(s, 14); // day 15 (was 60; the reach speed is (p + q·R) a year, so ≈ +0.035 in 15 days from 0.2)
  const r60 = s.world.fx.reach.US;
  const tUS60 = reachTarget('US', worldMix(s).consumer.US.bestCover);
  check(r1 > 0.2 && r1 - 0.2 < 0.02 && r60 > r1 + 0.008 && r60 < tUS60, 'C1 reach below its target rises toward it over months, not at once',
    `0.200 → day 1 ${r1.toFixed(3)} → day 15 ${r60.toFixed(3)} (target ${tUS.toFixed(3)} → ${tUS60.toFixed(3)})`);
  s.world.fx.reach.US = 0.95;
  run(s, 10);
  check(s.world.fx.reach.US < 0.95 && s.world.fx.reach.US > 0.9, 'C1 reach above its target falls slowly', s.world.fx.reach.US.toFixed(3));
  const g0 = fresh0();
  check(Math.abs(g0.world.fx.reach.US - CONSUMER_MKT.reach.startUS) < 1e-12 && Math.abs(g0.world.fx.reach.ROW - CONSUMER_MKT.reach.startUS * CONSUMER_MKT.reach.startRow) < 1e-12,
    'C1 start reach: 46% of US adults weekly (RPS ≈ 50% non-work use in Nov 2025), ROW startRow × the US (A6b: the leader starts at ChatGPT’s ≈ 700M weekly users)', `US ${g0.world.fx.reach.US}, ROW ${g0.world.fx.reach.ROW.toFixed(3)}`);
}
{
  // C2 the paid share is a stock that moves toward its target; C5 a better consumer model raises the paid share.
  const s = fresh();
  const pi = worldMix(s).providers.findIndex((p) => p.key === 'player');
  const tgt = worldMix(s).consumer.US.paidTarget[pi];
  s.world.fx.paid.US.player = 0.01;
  run(s, 1);
  const p1 = s.world.fx.paid.US.player;
  run(s, 14); // day 15 (was 60)
  const p60 = s.world.fx.paid.US.player;
  check(tgt > 0.03 && tgt < 0.12 && p1 > 0.01 && p1 - 0.01 < 0.05 * (tgt - 0.01) && p60 > 0.01 + 0.5 * (1 - Math.exp(-15 / (CONSUMER_MKT.paid.tau * 365))) * (tgt - 0.01),
    'C2 the paid share moves toward its target over weeks (τ ≈ 8 weeks), not at once', `0.010 → day 1 ${p1.toFixed(4)} → day 15 ${p60.toFixed(4)} (target ${tgt.toFixed(4)})`);
  const chat = prod(s, 'consumer');
  const v0 = versionById(s, chat.versionId)!;
  const m0 = worldMix(s);
  const a0 = m0.consumer.US.cover[pi];
  const t0 = m0.consumer.US.paidTarget[pi];
  // Same price (same FLOP per token), better model: higher coverage of consumer chat → higher paid-share target.
  const better = cloneVersion(s, v0, 'VC', { build: { ...v0.build!, dg: (v0.build?.dg ?? 0) + 1 } });
  // the free tier stays the lineup's cheapest model (the better model has the main's cost): only the paid model improves
  chat.versionId = better.id;
  const m1 = worldMix(s);
  const sub0 = s.world.fx.paid.US.player;
  run(s, 15);
  check(m1.consumer.US.cover[pi] > a0 + 0.05 && m1.consumer.US.paidTarget[pi] > t0 * 1.05 && s.world.fx.paid.US.player > sub0,
    'C5 a better consumer model (same price) raises the paid-share target, and the stock follows',
    `coverage ${a0.toFixed(3)} → ${m1.consumer.US.cover[pi].toFixed(3)}, target ${t0.toFixed(4)} → ${m1.consumer.US.paidTarget[pi].toFixed(4)}, stock ${sub0.toFixed(4)} → ${s.world.fx.paid.US.player.toFixed(4)}`);
  check(paidShareTarget(0.14, 11, 22) > paidShareTarget(0.14, 22, 22) && paidShareTarget(1, 22, 22) > paidShareTarget(0.14, 22, 22) && paidShareTarget(0.14, 44, 22) === 0,
    'C5 paid-share target: a cheaper plan or a wider paid–free gap converts more; a plan above the willingness to pay finds none (the start value against the measured 5–6% is calreport/market.ts)',
    `${(paidShareTarget(0.14, 22, 22) * 100).toFixed(2)}% (half price ${(paidShareTarget(0.14, 11, 22) * 100).toFixed(2)}%, full gap ${(paidShareTarget(1, 22, 22) * 100).toFixed(2)}%)`);
}
{
  // C3 subscribers × price × 12 is the consumer revenue line, independent of work hours.
  const s = fresh20();
  const chat = prod(s, 'consumer');
  const x0 = revenueReadout(s).deps.find((x) => x.id === chat.id)!;
  const line = ((x0.subs ?? 0) * (x0.subPrice ?? 0) * 12) / 1e9;
  for (const r of REGIONS) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    scaleAiWork(st, 0);
    st.W = 0;
  }
  const x1 = revenueReadout(s).deps.find((x) => x.id === chat.id)!;
  const api1 = revenueReadout(s).deps.find((x) => x.channel === 'api')!;
  check((x0.subs ?? 0) > 1e6 && near(x0.demand, line, 1e-9) && near(x1.demand, x0.demand, 1e-9) && api1.demand < 1e-9,
    'C3 consumer demand = subscribers × price × 12, unchanged when no work-hours use AI (sector demand 0)',
    `${((x0.subs ?? 0) / 1e6).toFixed(1)}M × $${(x0.subPrice ?? 0).toFixed(2)} × 12 = $${line.toFixed(2)}B; without work use $${x1.demand.toFixed(2)}B (API $${api1.demand.toFixed(2)}B)`);
  check(x0.revenue <= x0.demand + 1e-9 && (x0.subs ?? 0) < (x0.users ?? 0) * CONSUMER_MKT.paid.max, 'C3 revenue ≤ the line; subscribers a paid share of the users');
}
{
  // C4 the free users' serving need uses the measured budget (≈ 9k tokens per weekly-user-day), served last.
  const fr = CONSUMER_MKT.perDay.free;
  const s = fresh();
  const chat = prod(s, 'consumer');
  const x = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
  // A7: on the free tier (its mini, else the cheapest student of its model).
  const ft = chatFreeTier(s, chat)!;
  const want = (((x.users ?? 0) - (x.subs ?? 0)) * freeUserDay(s, ft.fpt, ft.tau, decodeUtilNow(s)).served) / 24 * (1 + productOut(s, chat).monitorSpend);
  check(fr.input + fr.output >= 8e3 && fr.input + fr.output <= 1e4 && near(x.needFree ?? 0, want, 1e-6) && near((x.needPaid ?? 0) + (x.needFree ?? 0), x.needH100e, 1e-6),
    'C4 free users need ≈ 9k tokens per weekly-user-day (3.75 messages; R22: 8–10k, was 1.6k) on the free tier model; paid + free = the product\'s need',
    `${((x.users ?? 0) / 1e6).toFixed(0)}M users: free ${Math.round((x.needFree ?? 0) / 1e3)}k + paid ${Math.round((x.needPaid ?? 0) / 1e3)}k H100e; cut ${Math.round(x.cutH100e / 1e3)}k (free ${Math.round((x.cutFree ?? 0) / 1e3)}k)`);
  check((x.cutFree ?? 0) <= (x.needFree ?? 0) + 1e-6 && (x.cutH100e <= (x.needFree ?? 0) + 1e-6 || near(x.cutFree ?? 0, x.needFree ?? 0, 1e-6)), 'C4 the split cuts free users before paying ones');
}
{
  // A7 free tiers with parity: every provider's free tier holds its consumer model's chat fit less one year of the
  // reference frontier (RD-P02: rivals: their cheapest real lineup model); users choose on the free tier; the start's free users are
  // served.
  const s = fresh();
  const mix = worldMix(s);
  // RD-P02: a rival's free tier is its cheapest real lineup model (below its model's fit when it has a lineup).
  let bad = 0;
  mix.providers.forEach((p, i) => {
    if (!p.model || p.key === 'player') return;
    if (!(mix.consumer.US.freeFit[i] <= mix.consumer.US.fit[i] + 1e-9) || (p.tiers?.length && !(mix.consumer.US.freeFit[i] < mix.consumer.US.fit[i]))) bad++;
  });
  const chat = prod(s, 'consumer');
  const ft = chatFreeTier(s, chat)!;
  const v = versionById(s, chat.versionId)!;
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const gap = v ? mix.consumer.US.fit[pi] - ft.fit : 0;
  // CP3 rewrite (RD-P01a / P02): the free tier is a real model (the player's: the lineup's cheapest to serve), not a
  // student one year below; with a lineup it sits below the consumer model's fit.
  check(bad === 0 && near(mix.consumer.US.freeFit[pi], ft.fit, 1e-6) && gap >= -1e-9 && (!chat.lineup?.length || gap > 0),
    'A7 every lab\'s free tier is a real model of its lineup at or below its consumer model\'s fit (below with a lineup); users choose on it',
    `gap ${gap.toFixed(2)} OOM, player free fit ${mix.consumer.US.freeFit[pi].toFixed(2)} (model ${mix.consumer.US.fit[pi].toFixed(2)}), ${bad} rivals off the rule`);
  const x = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
  check((x.cutFree ?? 0) <= 0.1 * (x.needFree ?? 0) && (x.needFree ?? 0) > 0, 'A7 at the start the free users are served (≥ 90% of their need)', `free need ${Math.round((x.needFree ?? 0) / 1e3)}k cut ${Math.round((x.cutFree ?? 0) / 1e3)}k`);
  // (The free message's energy against Google's measured 0.24 Wh median is a calibration target: calreport/market.ts.)
}
{
  // The start: every market's store at its day-0 target (initSectorStart), so each seller's work there is its buyer share ×
  // its work at a share of 1 (MARKET-V4 "Demand", task S).
  const s = fresh0();
  const mix = worldMix(s);
  let bad = 0;
  for (const r of ['US', 'ROW', 'CN'] as const) for (const def of SECTORS) for (const m of Object.values(mix.sec[r][def.id].mk)) {
    m.work.forEach((x, i) => {
      const T = m.target[i] * m.perShare[i].reduce((a, y) => a + y, 0);
      if (Math.abs(x - T) > 1e-9 * Math.max(1, T)) bad++;
    });
  }
  // MARKET-V4 B5: buyers choose by ratio, share ∝ brand × access × gain^BUY_BETA. Toy market: provider 0 alone does the
  // harder hours (coverage 0.3); four rivals do 0.05. Its odds over a rival are (its gain ÷ the rival's)^β × the access
  // ratio; an offer that gains nothing gets nothing.
  const toy: MarketWork = { V: 30, g: 1.31 };
  const lead: Tier[] = [{ a: 0.3, price: 0.6, cost: 0.3 }];
  const riv: Tier[] = [{ a: 0.05, price: 0.5, cost: 0.25 }];
  const lin = [lead, riv, riv, riv, riv];
  const br = [1, 1, 1, 1, 1];
  const gainOf = (t: Tier[]) => offerGain(t, t.map((_, k) => k), toy, t.map(() => 0));
  const full = ratioChoice(lin, br, [1, 1, 1, 1, 1], toy);
  const odds = Math.pow(gainOf(lead) / gainOf(riv), BUY_BETA);
  const cut = ratioChoice(lin, br, [0.05, 1, 1, 1, 1], toy);
  const none = ratioChoice([lead, [{ a: 0.05, price: 1e4, cost: 1 }]], [1, 1], [1, 1], toy);
  check(bad === 0 && near(full.target[0] / full.target[1], odds, 1e-9) && near(cut.target[0] / cut.target[1], 0.05 * odds, 1e-9) && none.target[1] === 0 && none.target[0] === 1,
    'B5 the start\'s stores at their day-0 targets; buyers choose by ratio: odds = (gain ratio)^β × brand × access; an offer that gains nothing gets no share',
    `${bad} cells off; toy leader ${full.target[0].toFixed(3)} (odds ${odds.toFixed(1)} per rival), at access 0.05 ${cut.target[0].toFixed(3)}`);
}
for (const d of [400, 900]) {
  // C6 no provider's subscription is priced above the willingness to pay (unless serving a subscriber costs more).
  const s = fixture(d);
  const mix = worldMix(s);
  let bad = 0;
  let n = 0;
  mix.providers.forEach((p, i) => {
    if (!p.model) return;
    const cost = planCost(s, p.fpt ?? 2e12, tokEff(p.model), p.ud ?? decodeUtilNow(s));
    n++;
    if (mix.consumer.US.prices[i] > Math.max(CONSUMER_MKT.wtpMonth, PRICE_FLOOR * cost) + 1e-9 || mix.consumer.US.prices[i] < cost - 1e-9) bad++;
  });
  const chat = s.player.deployments.find((x) => x.channel === 'consumer' && x.status !== 'withdrawn');
  let prem = 'no Chat';
  if (chat) {
    chat.stance = 'profit';
    const x = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
    prem = `premium $${(x.subCost ?? 0).toFixed(2)} → $${(x.subPrice ?? 0).toFixed(2)}`;
    if ((x.subPrice ?? 0) > Math.max(CONSUMER_MKT.wtpMonth, x.subCost ?? 0) + 1e-9) bad++;
  }
  check(n > 0 && bad === 0, `C6 day ${d}: consumer prices ≤ the willingness to pay ($${CONSUMER_MKT.wtpMonth}/month) and ≥ cost, rivals and the player's premium tier too`, `${n} providers; ${prem}`);
  const cu = consumerUse(s, mix);
  console.log(`INFO  C day ${d}: weekly users ${(cu.users / 1e6).toFixed(0)}M (reach US ${(cu.regions.US.reach * 100).toFixed(1)}%, ROW ${(cu.regions.ROW.reach * 100).toFixed(1)}%), subscribers ${(cu.subs / 1e6).toFixed(0)}M (${((cu.subs / Math.max(1, cu.users)) * 100).toFixed(1)}%), spend $${cu.spend.toFixed(1)}B/yr, going price US $${cu.regions.US.going.toFixed(1)}`);
}

// ───────── H Chat (MARKET-V4 B5: free tier, paid share on the paid–free gap, automatic limits, going plan prices) ─────────
{
  // H1 users choose an app by the ratio of free tiers' coverage of consumer chat: target_i / target_j = (brand × access)
  // ratio × (q_i / q_j)^CHAT_BETA, scale-free; a worse free tier of the player's gets fewer users, a clearly better one more.
  const s = fresh();
  const chat = prod(s, 'consumer');
  const v0 = versionById(s, chat.versionId)!;
  const mix = worldMix(s);
  const cm = mix.consumer.US;
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const rv = mix.providers.map((_, i) => i).filter((i) => i !== pi && mix.providers[i].model && mix.providers[i].key !== 'china' && cm.target[i] > 0); // China's access in the US is not 1
  let bad = 0;
  for (let a = 0; a < rv.length; a++) for (let b = a + 1; b < rv.length; b++) {
    const i = rv[a];
    const j = rv[b];
    const pr = mix.providers;
    const want = ((pr[i].brand * pr[i].appeal) / (pr[j].brand * pr[j].appeal)) * Math.pow(cm.freeCover[i] / cm.freeCover[j], CHAT_BETA);
    if (!near(cm.target[i] / cm.target[j], want, 1e-9)) bad++;
  }
  const t0 = cm.target[pi];
  const mini = cloneVersion(s, v0, 'VH1', { variant: 'mini', fpt: v0.fpt / 2, build: { ...v0.build!, dg: (v0.build?.dg ?? 0) - 1 } });
  chat.lineup = [mini.id]; // a worse model, half the main model's cost: the lineup's cheapest, so the free tier
  const tWorse = worldMix(s).consumer.US.target[pi];
  delete chat.lineup; // the main model alone: the free tier is the main model
  const tMain = worldMix(s).consumer.US.target[pi];
  check(rv.length >= 3 && bad === 0 && tWorse < t0 * 0.999 && tMain > t0,
    'H1 users choose by the ratio of free tiers\' coverage: shares\' odds = brand × access × (coverage ratio)^CHAT_BETA; a worse free tier gets fewer users, the main model as the free tier more',
    `${bad} rival pairs off; player target ${t0.toFixed(3)} → worse free tier ${tWorse.toFixed(3)}, main model free ${tMain.toFixed(3)}`);
}
{
  // H2 the paid share target rises with the paid–free gap (coverage of consumer chat) and falls with a price above the going one.
  const s = fresh();
  const chat = prod(s, 'consumer');
  const v0 = versionById(s, chat.versionId)!;
  const mini = cloneVersion(s, v0, 'VH2', { variant: 'mini', fpt: v0.fpt / 2, build: { ...v0.build!, dg: (v0.build?.dg ?? 0) - 1 } });
  delete chat.lineup; // the main model alone: the free tier is the main model, gap 0
  const pi = worldMix(s).providers.findIndex((p) => p.key === 'player');
  const m0 = worldMix(s).consumer.US;
  chat.lineup = [mini.id]; // a worse model at half the cost is the lineup's cheapest: the free tier
  const m1 = worldMix(s).consumer.US;
  const formula = (m: typeof m0) => paidShareTarget(m.gap[pi], m.prices[pi], m.going);
  check(near(m0.gap[pi], 0, 1e-9) && m1.gap[pi] > 0.01 && m1.paidTarget[pi] > m0.paidTarget[pi] && near(m0.paidTarget[pi], formula(m0), 1e-9) && near(m1.paidTarget[pi], formula(m1), 1e-9)
    && paidShareTarget(0.1, 1.5 * m1.going, m1.going) < paidShareTarget(0.1, m1.going, m1.going) && paidShareTarget(0.1, 0.5 * m1.going, m1.going) > paidShareTarget(0.1, m1.going, m1.going),
    'H2 the paid-share target rises with the paid–free gap (free tier = the main model: gap 0) and falls with a price above the going price',
    `gap ${m0.gap[pi].toFixed(3)} → ${m1.gap[pi].toFixed(3)}, target ${(m0.paidTarget[pi] * 100).toFixed(2)}% → ${(m1.paidTarget[pi] * 100).toFixed(2)}%`);
}
{
  // H2b the player's Chat free tier is the cheapest model to serve in its lineup (designer, 2026-11-30): the main model
  // alone → the main model; a cheaper lineup model, in any position → that one; a dearer one changes nothing; free users'
  // compute follows the free tier's cost; the product card's "serves" column says the same.
  const s = fresh();
  const chat = prod(s, 'consumer');
  const v0 = versionById(s, chat.versionId)!;
  const cheap = cloneVersion(s, v0, 'VF1', { variant: 'mini', fpt: v0.fpt / 4 });
  const cheaper = cloneVersion(s, v0, 'VF2', { variant: 'mini', fpt: v0.fpt / 10 });
  const dear = cloneVersion(s, v0, 'VF3', { variant: 'mini', fpt: v0.fpt * 2 });
  const freeOf = () => chatFreeTier(s, chat)!.id;
  const need = () => revenueReadout(s).deps.find((z) => z.id === chat.id)!.needFree ?? 0;
  const serves = (id: string) => productCardView(s, chat.id)!.lineup.find((r) => r.id === id)?.serves;
  delete chat.lineup;
  const alone = freeOf();
  const needAlone = need();
  chat.lineup = [dear.id, cheap.id];
  const one = freeOf();
  const needCheap = need();
  chat.lineup = [cheap.id, dear.id, cheaper.id];
  const two = freeOf();
  const servesRows = [serves(v0.id), serves(cheap.id), serves(cheaper.id), serves(dear.id)];
  chat.lineup = [cheaper.id, cheap.id, dear.id];
  const reordered = freeOf();
  check(alone === v0.id && one === cheap.id && two === cheaper.id && reordered === cheaper.id && needCheap < needAlone * 0.5
    && servesRows.join() === ['paying', 'nobody', 'free', 'nobody'].join(),
    'H2b Chat free tier (yours) is the cheapest model to serve in its lineup (any order; the main model alone otherwise), the free-user compute follows its cost, and the lineup rows say who each serves',
    `free tier: alone ${alone}, [dear, cheap] ${one}, [cheap, dear, cheaper] ${two}, reordered ${reordered}; need ${needAlone.toFixed(0)} → ${needCheap.toFixed(0)} H100e; serves ${servesRows.join('/')}`);
}
{
  // H3 automatic usage limits: a subscriber's served month costs at most subShare of the plan price (and the share at the
  // limit is a readout); free users' allowance is smaller; use above the limit is not served; a lower price lowers the
  // allowance; use per user grows with the frontier on the business token profile's helper.
  const s = fresh20();
  const chat = prod(s, 'consumer');
  const x0 = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
  const L = CONSUMER_MKT.limits;
  const v = versionById(s, chat.versionId)!;
  const ud = decodeUtilNow(s);
  const fpt = flopPerToken(s, v);
  const price = x0.subPrice ?? 0;
  const sub = subscriberDay(s, fpt, tokEff(v), ud, price);
  const half = subscriberDay(s, fpt, tokEff(v), ud, price / 2);
  const free = freeUserDay(s, fpt, tokEff(v), ud);
  const d400 = fixture(400);
  const d900 = fixture(900);
  const lim = (st: GameStateV2) => subscriberDay(st, fpt, 1, decodeUtilNow(st), CONSUMER_MKT.wtpMonth).atLimit;
  check((x0.subCost ?? 0) <= L.subShare * price + 1e-9 && sub.served < sub.use && monthCost(s, sub) <= L.subShare * price + 1e-9 && (x0.atLimit ?? -1) > 0 && (x0.atLimit ?? 2) < 1 && near(x0.atLimit ?? 0, sub.atLimit, 1e-9)
    && half.served < sub.served && half.atLimit > sub.atLimit,
    'H3 a subscriber\'s served month costs at most half the plan price (use above the allowance is not served); a lower price shrinks the allowance; the share at the limit is a readout',
    `price $${price.toFixed(2)}, served cost $${(x0.subCost ?? 0).toFixed(2)}, at limit ${((x0.atLimit ?? 0) * 100).toFixed(1)}% (half price: ${(half.atLimit * 100).toFixed(1)}%)`);
  check(free.served < free.use && free.atLimit > 0 && L.freeShare < 1 && near(free.use, chatHoursPerDay(fpt, CONSUMER_MKT.perDay.free, tokEff(v), ud) * chatGrowth(s), 1e-9)
    && (x0.freeAtLimit ?? 0) > 0,
    'H3 free users get a smaller fixed allowance than subscribers: some are at their limit, their served use is below their use',
    `free at limit ${((x0.freeAtLimit ?? 0) * 100).toFixed(1)}%, subscribers ${((x0.atLimit ?? 0) * 100).toFixed(1)}%`);
  check(near(tokenGrowth(s), tokenGrowthSince(s, BUSINESS_TOKENS.profileYear), 1e-12) && near(chatGrowth(DAY0), 1, 0.02) && chatGrowth(d400) > chatGrowth(DAY0) && chatGrowth(d900) > chatGrowth(d400) && lim(d400) > lim(DAY0) && lim(d900) > lim(d400),
    'H3 use per user grows with the frontier on the business token profile\'s helper (tokenGrowthSince, e = 0.5): the same plan has more subscribers at its limit later',
    `chat growth ×${chatGrowth(DAY0).toFixed(2)} → ${chatGrowth(d400).toFixed(2)} → ${chatGrowth(d900).toFixed(2)}; at the limit on a $22 plan ${(lim(DAY0) * 100).toFixed(1)}% → ${(lim(d400) * 100).toFixed(1)}% → ${(lim(d900) * 100).toFixed(1)}%`);
}
{
  // H4 plan prices at the going rate: PLAN_MARKUP × the lower median of the other labs' cost of a subscriber's month at the
  // allowance, floored at the seller's own cost × PRICE_FLOOR, capped at the willingness to pay; open hosts at a flat share
  // of the cap; the list price moves toward the target at PRICE_TAU; Win share keeps WIN_SHARE_FRACTION of the margin.
  const s = fresh();
  const mix = worldMix(s);
  const wtp = CONSUMER_MKT.wtpMonth;
  let bad = 0;
  let n = 0;
  mix.providers.forEach((p, i) => {
    if (!p.model && p.key !== 'player') return;
    const others = mix.providers.map((q, j) => (q.lab !== p.lab && mix.plan.cost[j] >= 0 ? mix.plan.cost[j] : NaN)).filter(Number.isFinite).sort((a, b) => a - b);
    const going = others.length ? Math.min(wtp, PLAN_MARKUP * others[(others.length - 1) >> 1]) : wtp;
    const want = p.open ? Math.max(mix.plan.cost[i], OPEN_PLAN_SHARE * wtp) : Math.max(PRICE_FLOOR * mix.plan.cost[i], going);
    n++;
    if (!near(p.open ? mix.consumer.US.prices[i] : mix.plan.target[i], want, 1e-9)) bad++;
  });
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const chat = prod(s, 'consumer');
  chat.stance = 'profit';
  const xp = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
  chat.stance = 'share';
  const xs = revenueReadout(s).deps.find((z) => z.id === chat.id)!;
  const cost = mix.plan.cost[pi];
  check(n >= 4 && bad === 0 && near(xp.subPrice ?? 0, mix.plan.list[pi], 1e-9) && near(xs.subPrice ?? 0, cost + WIN_SHARE_FRACTION * (mix.plan.list[pi] - cost), 1e-9),
    'H4 a closed seller\'s plan lists at PLAN_MARKUP × the lower median of the other labs\' cost of a subscriber\'s month, within PRICE_FLOOR × its own cost and the willingness to pay; Win share keeps half the margin',
    `${n} sellers, ${bad} off; the player's plan $${(xp.subPrice ?? 0).toFixed(2)} (going target $${mix.plan.target[pi].toFixed(2)}), Win share $${(xs.subPrice ?? 0).toFixed(2)}`);
  // the list price is a stock moving toward the target at PRICE_TAU
  const s2 = fresh();
  const key = 'player';
  s2.world.fx.planP = { [key]: 10 };
  const tg = worldMix(s2).plan.target[worldMix(s2).providers.findIndex((p) => p.key === key)];
  run(s2, 1);
  const got = s2.world.fx.planP![key];
  check(Math.abs(got - (10 + (tg - 10) * (1 / 365 / PRICE_TAU))) < 0.02 * Math.abs(tg - 10) + 1e-6 && got > 10 && got < tg,
    'H4 a plan\'s list price moves toward its going-rate target at PRICE_TAU (about a month), no margin stock',
    `$10 → $${got.toFixed(3)} on day 1 toward $${tg.toFixed(2)}`);
}

// ───────── B who pays for work, the review a work-hour takes, tokens (MARKET-V4 B2, B3, B5; research/22 §3–7) ─────────
{
  // B1 business pays per work-hour only (no seats); B2 the units: person-hours of use P = W·h·E0·2000, the providers' AI
  // work-hours (the stores) add up to A·E0·2000 ≤ E0·2000 (rule 5), their spend ≤ that × the value of an hour at the best
  // tier's level.
  for (const [label, s] of [['start', fresh()], ['day 400', fixture(400)], ['day 900', fixture(900)]] as const) {
    let bad2 = 0;
    const mix = worldMix(s);
    for (const r of ['US', 'CN', 'ROW'] as const) for (const sid of Object.keys(s.world.sectors[r]) as SectorId[]) {
      const st = s.world.sectors[r][sid];
      const h = sectorHoursOf(st, sid);
      const sp = sectorSpendParts(mix, r, sid);
      let aTop = 0;
      for (const L of mix.sec[r][sid].tiers.offers) for (const o of L) aTop = Math.max(aTop, o.a);
      const value = h.H0 * wagePerHour(sid, r) * Math.max(1, Math.pow(levelValueG(sid), levelOfCover(aTop)));
      if (!near(h.person, personHoursOf(st, sid), 1e-12) || !near(sp.workHours, h.ai, 1e-9) || h.ai > h.H0 * (1 + 1e-9) || sp.spend * 1e9 > value * (1 + 1e-9)) bad2++;
    }
    check(bad2 === 0, `B2 ${label}: the providers' AI work-hours add up to A·E0·2000 ≤ E0·2000, their spend ≤ that × the value of an hour at the best tier's level (rule 5); person-hours of use = W·h·E0·2000`);
  }
  // B4 person-hours of use bill no one and set no demand: more of them (W × 1.5) change neither the billed AI work-hours
  // nor the target A* (MARKET-V4 B5: A* = Σ share·coverage·K·(1 − R)·autonomy reads no hours of use).
  const u0 = fresh();
  const billed = (g: GameStateV2) => {
    const mx = worldMix(g);
    let h = 0;
    for (const r of ['US', 'CN', 'ROW'] as const) for (const sid of Object.keys(g.world.sectors[r]) as SectorId[]) h += sectorSpendParts(mx, r, sid).workHours;
    return h;
  };
  const b0 = billed(u0);
  const target = (g: GameStateV2) => worldMix(g).sec.US.OFFICE.Astar;
  const t0 = target(u0);
  const h0 = personHoursOf(u0.world.sectors.US.OFFICE, 'OFFICE');
  for (const row of Object.values(u0.world.sectors)) for (const st of Object.values(row)) st.W = Math.min(1, st.W * 1.5);
  const b1 = billed(u0);
  const t1 = target(u0);
  const h1 = personHoursOf(u0.world.sectors.US.OFFICE, 'OFFICE');
  check(h1 > h0 * 1.2 && near(b1, b0, 1e-9) && near(t1, t0, 1e-12) && t0 > 0,
    'B4 person-hours of use bill no one and set no demand: more of them leave the billed AI work-hours and the target A* unchanged',
    `OFFICE US person-hours ${(h0 / 1e9).toFixed(2)}B → ${(h1 / 1e9).toFixed(2)}B; billed AI work-hours ${(b0 / 1e9).toFixed(2)}B → ${(b1 / 1e9).toFixed(2)}B; A* ${(t0 * 100).toFixed(3)}%`);
}
{
  // B5 the review a work-hour takes: λ (work-hours one person-hour directs) rises with the horizon and with coverage, ≤ 1/m;
  // an attended offer (no-drop-in) keeps its λ and does ATTENDED_AI_SHARE of the work it could.
  const l = (a: number, h50: number) => lambdaOf(a, h50);
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const rate = serveDollarsPerHour(s);
  const free = offerOf(s, [{ v: v0, fpt: flopPerToken(s, v0), w: 1 }], 'SOFT', { markup: 1, rate, dG: 3, hMult: 1000 });
  const att = offerOf(s, [{ v: v0, fpt: flopPerToken(s, v0), w: 1 }], 'SOFT', { markup: 1, rate, dG: 3, hMult: 1000, attended: true });
  check(l(0.2, 600) > l(0.2, 200) && l(0.5, 600) > l(0.2, 600) && l(1, 1e9) <= 1 / AGENT_WORK.floorH + 1e-9 && l(0.1, 203) > 1 && l(0.1, 203) < 3
    && free.autonomy === 1 && att.autonomy === ATTENDED_AI_SHARE && near(att.lam, free.lam, 1e-12) && near(att.cost, free.cost, 1e-12),
    'B5 work-hours one person-hour directs, λ = 1/(c/h80 + ρ(1 − a) + m), rise with the horizon and coverage, capped at 1/m; an attended offer (no drop-in, human in the loop) keeps its λ and cost and does ATTENDED_AI_SHARE of the work it could',
    `start-like (a 0.1, h50 203 min) λ ${l(0.1, 203).toFixed(2)}; h50 10 h λ ${l(0.1, 600).toFixed(2)}; a 0.5 λ ${l(0.5, 600).toFixed(2)}; cap ${(1 / AGENT_WORK.floorH).toFixed(0)}; autonomy ${free.autonomy} → attended ${att.autonomy}`);
  // B6 a longer horizon raises λ and coverage, so the product's part of the AI work-hours and their serving need, not the
  // person-hours of use; a scaffold's token multiplier leaves the compute per business work-hour unchanged (the sourced
  // profile is already agentic). Rig: the day-400 fixture's Enterprise, with Memory and Deep research taken off first.
  const f = fixture(400);
  const api = prod(f, 'enterprise');
  for (const id of ['memory', 'research'] as const) {
    api.features = api.features.filter((x) => x !== id);
    if (!f.player.deployments.some((d) => d.features.includes(id))) f.player.features = f.player.features.filter((x) => x !== id);
  }
  const people = (g: GameStateV2) => (['US', 'CN', 'ROW'] as const).reduce((a, r) => a + Object.keys(g.world.sectors[r]).reduce((b, sid) => b + personHoursOf(g.world.sectors[r][sid as SectorId], sid as SectorId), 0), 0);
  const x0 = revenueReadout(f).deps.find((x) => x.id === api.id)!;
  const P0 = people(f);
  f.player.features.push('memory');
  api.features.push('memory'); // horizon ×1.3
  const x1 = revenueReadout(f).deps.find((x) => x.id === api.id)!;
  const hphSci = () => productOffer(f, api, 'SCI').hph;
  const h1 = hphSci();
  f.player.features.push('research');
  api.features.push('research'); // scaffold: ΔG and × tokens on Science, Finance, Legal
  const h2 = hphSci();
  const workNeed = (x: typeof x0) => x.needH100e;
  check(x1.hours > x0.hours * 1.02 && workNeed(x1) > workNeed(x0) && near(people(f), P0, 1e-12),
    'B6 a longer horizon (memory ×1.3 h50) raises the product\'s AI work-hours and their serving need, not the person-hours of use',
    `work-hours ${(x0.hours / 1e9).toFixed(3)}B → ${(x1.hours / 1e9).toFixed(3)}B, their need ${(workNeed(x0) / 1e3).toFixed(2)}k → ${(workNeed(x1) / 1e3).toFixed(2)}k H100e; person-hours ${(P0 / 1e9).toFixed(1)}B unchanged`);
  check(near(h2, h1, 1e-12), 'B6 a scaffold\'s token multiplier (deep research) leaves the compute per business work-hour unchanged: the sourced profile is already agentic', `SCI ${h1.toExponential(3)} → ${h2.toExponential(3)} H100e-h per work-hour`);
}
for (const d of [400, 900]) {
  // B7 per-hour billing stays cost-plus: every provider's price per work-hour ≥ its customers' tier-mix cost (≤ the value
  // of an hour at its best tier's level unless serving costs more).
  const s = fixture(d);
  const mix = worldMix(s);
  let bad = 0;
  let n = 0;
  for (const r of ['US', 'CN', 'ROW'] as const) for (const [sid, m] of Object.entries(mix.sec[r]) as [SectorId, (typeof mix.sec.US)[SectorId]][]) {
    mix.providers.forEach((_, i) => {
      const T = m.tiers;
      if (!T.offers[i]?.length || !(m.share[i] > 0)) return;
      const wage = wagePerHour(sid, r);
      n++;
      const cost = T.offers[i].reduce((a, t, k) => a + T.weight[i][k] * t.cost, 0) / Math.max(1e-12, T.weight[i].reduce((a, w) => a + w, 0));
      const value = wage * Math.pow(levelValueG(sid), levelOfCover(Math.max(...T.offers[i].map((t) => t.a))));
      if (m.prices[i] < cost * (1 - 1e-9) || (m.prices[i] > value * (1 + 1e-9) && m.prices[i] > cost * Math.max(PRICE_FLOOR, OPEN_MARKUP) * (1 + 1e-9))) bad++;
    });
  }
  const rd = revenueReadout(s, mix);
  const playerOk = rd.deps.every((x) => x.channel === 'consumer' || x.hours === 0 || (x.pricePerHour >= x.costPerHour - 1e-9));
  check(n > 0 && bad === 0 && playerOk, `B7 day ${d}: per-hour billing stays cost-plus (work-hours ≥ cost, ≤ the value of an hour at the best tier's level)`,
    rd.deps.filter((x) => x.channel !== 'consumer').map((x) => `${x.channel} $${x.costPerHour.toFixed(2)}→$${x.pricePerHour.toFixed(2)}/h, ${(x.hours / 1e9).toFixed(2)}B work-hours`).join('; '));
  const b = workBilling(s, mix);
  const w = b.world;
  console.log(`INFO  B day ${d}: person-hours of use ${(w.person / 1e9).toFixed(0)}B/yr; AI work-hours ${(w.ai / 1e9).toFixed(1)}B (${(w.ai / Math.max(1, w.person)).toFixed(3)} per person-hour) ; spend ${w.spendWork.toFixed(1)}B; tokens/day ${((w.tokWork + b.consumerTokens) / 1e12).toFixed(0)}T (work ${(w.tokWork / 1e12).toFixed(0)}T)`);
}

// ───────── S7 lint ─────────
{
  const files = ['src/engine/v2/worldfx/revenue.ts', 'src/engine/v2/worldfx/mix.ts', 'src/engine/v2/worldfx/serving.ts', 'src/engine/v2/worldfx/sectors.ts', 'src/engine/v2/worldfx/productView.ts', 'src/engine/v2/core/limitsView.ts'];
  const bad: string[] = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
      if (/^\s*\*/.test(line)) return;
      if (/\b(serveCost|multiplierRef|bridgeQ|RPH_BASE|thetaPrice|aiCostPerHour)\b/.test(code)) bad.push(`${f}:${i + 1}`);
    });
  }
  check(bad.length === 0, 'S7 lint: revenue, prices, costs and sectors read no serveCost, multiplierRef / bridgeQ (the M bridge) or v2 price stand-ins', bad.join(', '));
}

/** A5: the world's AI work-hours by the kind of tier they are bought on (each provider's work-hours × its tier mix). */
function hoursByKind(mix: WorldMix): Record<TierKind, number> {
  const out: Record<TierKind, number> = { model: 0, mini: 0, student: 0 };
  let tot = 0;
  for (const r of ['US', 'CN', 'ROW'] as const) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    m.work.forEach((h, i) => m.tiers.weight[i].forEach((w, k) => {
      out[m.tiers.kind[i][k]] += h * w;
      tot += h * w;
    }));
  }
  for (const k of Object.keys(out) as TierKind[]) out[k] /= tot || 1;
  return out;
}

// ───────── A1–A3 price of a fixed capability (task A3; research/20 D3: Cottier et al. 2025 ×10/yr, ×9–×900) ─────────
// The fixed-capability price is the price of the cheapest model the lab could serve at V0's capability (cheapestAt: one
// of its versions, or a student distilled to hold the level under the game's distillation rule), at the standard
// markup, per task (an agentic work-hour) and per million blended tokens. Per task it decomposes exactly into factors
// (× per year; their product is the decline): active parameters, serving FLOP per active parameter (shape, the serving
// stack's FLOP part), the serving stack's utilisation, tokens per task (the model's reasoning tokens, D10), $ per
// H100e-hour (rental), margin. Per token = per task ÷ the fall in tokens per task (Cottier et al. measure per token).
{
  // A1 the cheapest-at-G model is a run the lab can launch: planRun's distillation gap for that student = fit − G
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const g0 = workFit(s, v0, 'SWE').fit;
  const at0 = cheapestAt(s, g0)!;
  const lower = cheapestAt(s, g0 - 0.5)!;
  const plan = planRun(s, { kind: 'distill', teacherVersionId: v0.id, studentParams: lower.params });
  check(at0.versionId === v0.id && !at0.student && near(at0.fpt, flopPerToken(s, v0)) && cheapestAt(s, g0 + 0.01) === undefined,
    'A1 at the start the cheapest model at V0\'s capability is V0 itself (no version above it to distil from; nothing holds a higher level)', `${(at0.params / 1e9).toFixed(0)}B active`);
  check(lower.student && near(lower.gap, 0.5, 1e-9) && near(plan.g.gap ?? -1, lower.gap, 1e-9) && near(lower.fpt / flopPerToken(s, v0), lower.params / at0.params),
    'A1 0.5 OOM below V0 the cheapest model is a student of V0 sized so the distillation gap is exactly 0.5 OOM (the gap planRun gives that student); FLOP per token ∝ its active parameters',
    `${(lower.params / 1e9).toFixed(0)}B active (δ = ${DISTILL.a} + ${DISTILL.b}·log₁₀ ${(at0.params / lower.params).toFixed(2)})`);
}
{
  // Snapshots of one canary game (seed 2027, central, RefBot): day 0, day 400, day 900 from the committed fixtures
  // (scripts/v2/fixtures) instead of playing 580 RefBot days to 2027-02-01. The decomposition below is an identity on any
  // two snapshots; the decline per year is read over day 0 → day 900 (2.46 y; it was Aug 2025 → Feb 2027, 1.5 y).
  const states = [fixture(0), fixture(400), fixture(900)];
  const s = states[0];
  const fixedG = workFit(s, s.player.models.versions[0], 'SWE').fit; // V0's capability, held fixed
  const tok = INTERNAL_TOKENS_PER_WORK_HOUR;
  // D10: per task (one agentic work-hour: uncached input and τ × output tokens at the lab's decode utilisation), and per
  // million blended tokens of that task (price per task ÷ its tokens).
  const secPerFlop = (tau: number, ud: number) => tok.input / U_PREFILL + (tok.output * tau) / ud; // peak-seconds per FLOP per task
  const perTask = (fpt: number, tau: number, ud: number, markup: number, rate: number) => h100eHoursPer(fpt, { input: tok.input, output: tok.output * tau }, ud) * rate * markup;
  const perM = (fpt: number, tau: number, ud: number, markup: number, rate: number) => (perTask(fpt, tau, ud, markup, rate) / (tok.input + tok.output * tau)) * 1e6;
  type Snap = { t: number; N: number; fpp: number; tau: number; ud: number; rate: number; markup: number; task: number; price: number; serve: number; rivalServe: number };
  const snaps: Snap[] = [];
  // What customers actually pay for V0's capability in the market (US Software & IT): the hours at V0's level, the top
  // LEVEL_WINDOW OOM of the levels V0 does, at the customer stocks (mix.ts levelPaid), per M FLOP-bearing tokens of a
  // work-hour; `below` the window just under it.
  const L0 = levelOfCover(offerOf(s, [{ v: s.player.models.versions[0], fpt: flopPerToken(s, s.player.models.versions[0]), w: 1 }], 'SOFT', { markup: MARKUP.standard, rate: serveDollarsPerHour(s) }).a);
  const LEVEL_WINDOW = 0.25;
  type Paid = { t: number; perM: number; below: number; own: number; rate: number; margin: number; hphM: number; kind: Record<TierKind, number>; world: Record<TierKind, number>; prov: Record<string, number> };
  const paid: Paid[] = [];
  const rows: string[] = [];
  for (const st of states) {
    const api = prod(st, 'api');
    const v = versionById(st, api.versionId)!;
    const c = cheapestAt(st, fixedG)!;
    const teacher = versionById(st, c.versionId)!;
    const tau = tokEff(teacher); // a student reasons like its teacher (it learns from its traces)
    const ud = decodeUtilNow(st);
    const rate = serveDollarsPerHour(st);
    const snap: Snap = {
      t: decimalYear(st), N: c.params, fpp: c.fpt / c.params, tau, ud, rate, markup: MARKUP.standard,
      task: perTask(c.fpt, tau, ud, MARKUP.standard, rate), price: perM(c.fpt, tau, ud, MARKUP.standard, rate), serve: serveNow(st),
      rivalServe: npcServeOom(st.time.day),
    };
    snaps.push(snap);
    const mix = worldMix(st);
    const perTok = 1e6 / (INTERNAL_TOKENS_PER_WORK_HOUR.input + INTERNAL_TOKENS_PER_WORK_HOUR.output);
    const bp = levelPaid(mix, 'US', 'SOFT', L0 - LEVEL_WINDOW, L0);
    paid.push({
      t: snap.t, perM: bp.price * perTok, below: levelPaid(mix, 'US', 'SOFT', L0 - 2 * LEVEL_WINDOW, L0 - LEVEL_WINDOW).price * perTok, own: bp.ownModelPrice * perTok, rate: snap.rate,
      margin: bp.price / (snap.rate * bp.hph), hphM: bp.hph * perTok, kind: bp.byKind, world: hoursByKind(mix), prov: bp.byProvider,
    });
    rows.push(`${snap.t.toFixed(2)}: API ${v.name} ${(paramsOfVersion(st, v) / 1e9).toFixed(0)}B $${perM(flopPerToken(st, v), tokEff(v), ud, MARKUP.standard, rate).toFixed(2)}/M; V0-level cheapest ${c.student ? `student of ${teacher.name} (fit +${(c.teacherFit - fixedG).toFixed(2)}, δ ${c.gap.toFixed(2)})` : teacher.name} ${(c.params / 1e9).toFixed(1)}B $${snap.price.toFixed(3)}/M, $${snap.task.toFixed(3)}/task (τ ${tau.toFixed(3)}); serving stack ${snap.serve.toFixed(3)} OOM (U_decode ${ud.toFixed(3)}), rivals' mean ${snap.rivalServe.toFixed(3)}; rental $${snap.rate.toFixed(2)}/H100e-h`);
  }
  const sEnd = states[states.length - 1]; // the end state (day 900) for V1's counts
  const a = snaps[0];
  const b = snaps[snaps.length - 1];
  const yrs = b.t - a.t;
  const py = (x: number) => Math.pow(x, 1 / yrs);
  // Serving stack (utilisation) at the start's reasoning tokens, then tokens per task at the end's utilisation: exact.
  const f = {
    params: py(a.N / b.N), fpp: py(a.fpp / b.fpp), util: py(secPerFlop(a.tau, a.ud) / secPerFlop(a.tau, b.ud)), tokens: py(secPerFlop(a.tau, b.ud) / secPerFlop(b.tau, b.ud)),
    hardware: py(a.rate / b.rate), margin: py(a.markup / b.markup),
  };
  const total = py(a.task / b.task);
  const prod6 = f.params * f.fpp * f.util * f.tokens * f.hardware * f.margin;
  const perTok = py(a.price / b.price);
  const tokCount = py((tok.input + tok.output * a.tau) / (tok.input + tok.output * b.tau));
  const fmt = (x: number) => `×${x.toFixed(2)}`;
  console.log(`INFO  A3 price of V0's capability (standard markup; per agentic task and per M blended tokens):\n      ${rows.join('\n      ')}`);
  check(near(prod6, total, 1e-9) && near(perTok * tokCount, total, 1e-9),
    'A3 the fixed-capability decline per task = active parameters × FLOP per parameter × serving stack (utilisation) × tokens per task × $ per H100e-hour × margin (exact); per token = per task ÷ tokens per task',
    `params ${fmt(f.params)}, FLOP/param (shape, serving-stack FLOP part) ${fmt(f.fpp)}, serving stack (decode utilisation ${a.ud.toFixed(3)} → ${b.ud.toFixed(3)}) ${fmt(f.util)}, tokens per task (τ ${a.tau.toFixed(3)} → ${b.tau.toFixed(3)}; H100e-time) ${fmt(f.tokens)}, hardware (rental) ${fmt(f.hardware)}, margin ${fmt(f.margin)} → ${fmt(total)}/yr per task; per token ${fmt(perTok)}/yr (token count per task ${fmt(tokCount)}/yr)`);
  // (The decline's size against the sourced ×6–×900 a year, Cottier et al. 2025, is a calibration target: calreport/market.ts.)
  console.log(`INFO  A3 the price of V0's capability falls ${fmt(total)}/yr per task, ${fmt(perTok)}/yr per token over ${a.t.toFixed(2)}–${b.t.toFixed(2)}`);
  // V1 (D10): the reference lab's serving stack grows by mechanism (its Inference-efficiency line: adopted ideas in the
  // serve stack), and so does the rivals' aggregate one (RivalPhys.serve from their research speed).
  const nServe = sEnd.player.research.stacks.serve.n;
  const yr1 = snaps.find((x) => x.t >= a.t + 0.95) ?? b;
  check(b.serve > a.serve + 0.05 && nServe > 0 && (sEnd.player.research.want['L.infer'] ?? 0) >= 1 && b.rivalServe > a.rivalServe + 0.05,
    'V1 the reference lab\'s serving stack grows by its Inference-efficiency line (RefBot ranks it), the rivals\' with their aggregate research',
    `RefBot ${a.serve.toFixed(3)} → ${b.serve.toFixed(3)} OOM over ${yrs.toFixed(2)} y (${nServe} ideas adopted; first year ${(yr1.serve - a.serve).toFixed(3)}), decode utilisation ${a.ud.toFixed(3)} → ${b.ud.toFixed(3)}; rivals' mean ${a.rivalServe.toFixed(3)} → ${b.rivalServe.toFixed(3)} OOM (SERVE_RATE0 ${SERVE_RATE0}/yr at rs 1)`);
  check(b.tau < a.tau - 0.05,
    'V3 the tokens per task of V0\'s capability fall in the reference run (the cheapest model\'s teacher has a better RL recipe)',
    `τ ${a.tau.toFixed(3)} → ${b.tau.toFixed(3)}: per task ×${(secPerFlop(a.tau, b.ud) / secPerFlop(b.tau, b.ud)).toFixed(2)} of H100e-time at fixed utilisation`)
  // A5 E9: the market-weighted price customers pay for V0's capability, decomposed exactly into the rental, the margin
  // and the H100e-hours per M tokens of the models they buy (model size × utilisation); the tier shift is the gap to
  // what the same customers would pay on the providers' own models.
  const pa = paid[0];
  const pb = paid[paid.length - 1];
  const pTot = py(pa.perM / pb.perM);
  const pf = { hardware: py(pa.rate / pb.rate), margin: py(pa.margin / pb.margin), models: py(pa.hphM / pb.hphM) };
  const pct = (o: Record<string, number>) => Object.entries(o).filter(([, x]) => x > 0.005).map(([k, x]) => `${k} ${(x * 100).toFixed(0)}%`).join(' ');
  console.log(`INFO  A5 price customers pay for V0's capability (US Software & IT, the hours within ${LEVEL_WINDOW} OOM below V0's level ${L0.toFixed(2)} OOM; per M tokens):\n      ${paid.map((x) => `${x.t.toFixed(2)}: $${x.perM.toFixed(3)}/M (the window below ${x.below.toFixed(3)}; on the providers' own models $${x.own.toFixed(3)}); its hours by tier ${pct(x.kind)}; by provider ${pct(x.prov)}; all adopted hours (world) by tier ${pct(x.world)}`).join('\n      ')}`);
  // M10 (lead decision after MKT): the decline's size is INFO, not binding. The ×6–×30 band came from Cottier et al.
  // (Epoch AI, Mar 2025; research/20 D3), which prices the CHEAPEST model on sale above a capability threshold: that is
  // A3's instrument, and A3 binds above. The market-weighted price customers actually pay is a different quantity with
  // no sourced band; the one primary source on it (OpenRouter / a16z 100T-token study, arXiv 2601.10088 §8: demand
  // "relatively price-inelastic", closed models keep high-value tasks) says it lags the cheapest offer, as the game's
  // does (design/archive/V3-BUILD.md "MKT notes": 20-seed median ×4.33 [×3.56–6.18] vs ×18.9 cheapest). The exact
  // decomposition stays a binding check. TIERS (design/archive/V3-BUILD.md "TIERS notes"): every provider sells a four-tier lineup (20-seed
  // median ×4.50 → ×4.10: the player's lineup raises it, rivals' coarser lineups, replacing a student per band edge,
  // lower it).
  check(near(pf.hardware * pf.margin * pf.models, pTot, 1e-9),
    'A5 E9 the price customers actually pay for V0\'s capability (market-weighted) = rental × margin × model H100e-hours per token bought (exact decomposition)',
    `${fmt(pTot)}/yr = hardware ${fmt(pf.hardware)} × margin ${fmt(pf.margin)} × models bought ${fmt(pf.models)}`);
  console.log(`INFO  A5 E9 price customers pay for V0's capability (market-weighted; no sourced band since M10: Cottier's ×6–×30 is the cheapest-offer measure, checked by A3): ${fmt(pTot)}/yr over ${pa.t.toFixed(2)}–${pb.t.toFixed(2)}: hardware ${fmt(pf.hardware)}, margin ${fmt(pf.margin)}, models bought ${fmt(pf.models)}; the window below ${fmt(py(pa.below / pb.below))}/yr; on own models only ${fmt(py(pa.own / pb.own))}/yr; cheap tiers ${((pb.kind.mini + pb.kind.student) * 100).toFixed(0)}% of the window's hours at the end (${((pa.kind.mini + pa.kind.student) * 100).toFixed(0)}% at the start)`);
}

// ───────── V2–V4 serving-efficiency ideas and tokens per task (task D10; research/20 D1–D3) ─────────
{
  // V2 decode utilisation and new versions' FLOP per token follow the serving stack at the stated sizes.
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const rate = serveDollarsPerHour(s);
  const off = () => productOffer(s, prod(s, 'api'), 'SOFT');
  const cost0 = off().hph;
  const tk = businessTokens(1); // ratios: the growth factor cancels
  const at = (ud: number) => (tk.input + BUSINESS_TOKENS.cacheReadCost * tk.cacheRead) / U_PREFILL + (tk.output * tokEff(v0)) / ud;
  const sizes = near(SERVE_U_OOM, Math.log10(U_DECODE_MAX / U_DECODE)) && near(decodeUtilOf(0.2), U_DECODE * Math.pow(10, 0.2)) && near(decodeUtilOf(1), U_DECODE_MAX)
    && decodeUtilOf(0) === U_DECODE && serveFlopOomOf(0.2) === 0 && near(serveFlopOomOf(0.5), 0.5 - SERVE_U_OOM) && serveFlopOomOf(30) === SERVE_FLOP_MAX;
  s.player.research.stacks.serve.base += 0.2; // a serving-stack raise (the stack's value is base + ideas)
  const ud1 = decodeUtilNow(s);
  const cost1 = off().hph;
  const tm1 = serveTechMult(s);
  s.player.research.stacks.serve.base += 0.3;
  const ud2 = decodeUtilNow(s);
  const cost2 = off().hph;
  const tm2 = serveTechMult(s);
  const internal = near(computeHoursPerWorkHour(agentFpt(s, v0)), (flopPerToken(s, v0) * (INTERNAL_TOKENS_PER_WORK_HOUR.input / U_PREFILL + INTERNAL_TOKENS_PER_WORK_HOUR.output / ud2)) / 1e15 / 3600, 1e-9);
  check(sizes && near(ud1, 0.07 * Math.pow(10, 0.2)) && near(cost1 / cost0, at(ud1) / at(U_DECODE), 1e-6) && tm1 === 1
    && near(ud2, U_DECODE_MAX) && near(cost2 / cost0, at(U_DECODE_MAX) / at(U_DECODE), 1e-6) && near(tm2, Math.pow(10, -(0.5 - SERVE_U_OOM))) && internal,
    'V2 the serving stack\'s first 0.33 OOM raise decode utilisation 0.07 → 0.15 for every model the lab serves (products and internal agents); beyond it new versions\' FLOP per token fall 10^−(rest)',
    `stack 0.2: U_decode ${ud1.toFixed(4)}, API cost per hour ×${(cost1 / cost0).toFixed(3)}, new versions' FLOP ×${tm1.toFixed(3)}; stack 0.5: U_decode ${ud2.toFixed(3)} (cap), cost ×${(cost2 / cost0).toFixed(3)}, new versions' FLOP ×${tm2.toFixed(3)}`);
  void rate;
}
{
  // V3 a model's reasoning tokens fall with its RL recipe at fixed capability, and not with the calendar alone.
  const s = fresh();
  const v0 = s.player.models.versions[0];
  const rate = serveDollarsPerHour(s);
  const b0 = v0.build!;
  const better = cloneVersion(s, v0, 'VR', {});
  better.build = { ...JSON.parse(JSON.stringify(b0)), eRL: b0.eRL + 0.3, aRL: (b0.aRL ?? 0) + 0.1 };
  const g = rlGOfBuild(better.build!);
  const tau = tokEff(better);
  const fit0 = workFit(s, v0, 'SWE').fit;
  const fit1 = workFit(s, better, 'SWE').fit;
  const o = (v: ModelVersion) => offerOf(s, [{ v, fpt: flopPerToken(s, v), w: 1 }], 'SOFT', { markup: MARKUP.standard, rate });
  const tk = businessTokens(1); // ratios: the growth factor cancels
  const tin = tk.input + BUSINESS_TOKENS.cacheReadCost * tk.cacheRead;
  const exp = (tin / U_PREFILL + (tk.output * tau) / U_DECODE) / (tin / U_PREFILL + tk.output / U_DECODE);
  check(g > 0 && near(tau, Math.max(TOK_MIN, Math.pow(10, -TOK_PER_RL_OOM * g))) && tokEff(v0) === 1 && near(fit1, fit0, 1e-12) && near(o(better).hph / o(v0).hph, exp, 1e-9),
    'V3 at the same fit a version with a better RL recipe needs fewer reasoning tokens for the same work: τ = 10^(−1·its RL G-equivalent) on output tokens (the business work-hour profile)',
    `RL G-equivalent +${g.toFixed(3)} OOM → τ ${tau.toFixed(3)}, cost per work-hour ×${(o(better).hph / o(v0).hph).toFixed(3)}, fit ${fit0.toFixed(3)} = ${fit1.toFixed(3)}`);
  // the calendar alone: the same versions 200 days later (passive) keep their τ
  const tBefore = [tokEff(v0), tokEff(better)];
  run(s, 5); // tokEff reads only the version's own recipe; a few ticks show no calendar term (was 200 days)
  check(tokEff(v0) === tBefore[0] && tokEff(better) === tBefore[1], 'V3 not with the calendar: the same versions keep their reasoning tokens 5 days later (τ is a property of the RL recipe they were trained with)',
    `τ ${tBefore.map((x) => x.toFixed(3)).join(', ')} at day 0 and ${[tokEff(v0), tokEff(better)].map((x) => x.toFixed(3)).join(', ')} at day ${s.time.day}`);
  // a distilled student of the better version reasons like its teacher; the floor
  const student = cloneVersion(s, better, 'VS', { variant: 'mini' });
  check(tokEff(student) === tau && tokEff({ rlG: 0.5 }) === Math.pow(10, -0.5) && tokEff({ rlG: 5 }) === TOK_MIN && tokEff({ rlG: -0.2 }) === 1,
    'V3 a student keeps its teacher\'s reasoning tokens; rivals\' models by the RL part of their G; at most ×0.1; a recipe below the day-0 one keeps the 2025 profiles', `rlG 0.5 → ${tokEff({ rlG: 0.5 }).toFixed(3)}`);
}
{
  // V4 rivals: serving stack from their research, their offers at their utilisation and FLOP part, the consumer chat
  // price and need on τ and utilisation (fixture day 400).
  const s = fixture(400);
  const mix = worldMix(s);
  let bad = 0;
  let n = 0;
  for (const p of mix.providers) {
    if (p.lab === 'player' || !p.model) continue;
    n++;
    if (!(p.ud === npcDecodeU(s) && p.fpt === npcServeFpt(s, p.model as never) && (p.ud ?? 0) >= U_DECODE)) bad++;
  }
  const r0 = s.rivals[0];
  const ok = near(agentFptEq(2e12, 0.5, 0.1) / 2e12, (INTERNAL_TOKENS_PER_WORK_HOUR.input / U_PREFILL + (INTERNAL_TOKENS_PER_WORK_HOUR.output * 0.5) / 0.1) / (INTERNAL_TOKENS_PER_WORK_HOUR.input / U_PREFILL + INTERNAL_TOKENS_PER_WORK_HOUR.output / U_DECODE));
  check(n > 0 && bad === 0 && ok, 'V4 rivals and China serve at their own decode utilisation and serving-stack FLOP part (npc/model.ts npcServeOom), their internal agents too (agentFptEq)',
    `${n} providers; ${r0.core.id} serving stack ${npcServeOom(s.time.day).toFixed(3)} OOM, U_decode ${npcDecodeU(s).toFixed(3)}, rlG ${(r0.internal.rlG ?? 0).toFixed(3)} → τ ${tokEff(r0.internal).toFixed(3)}`);
}

// ───────── D1–D5 AI work within the work there is (MARKET-V4 B5; rule 5) ─────────
// A sector's AI work-hours A·H0 ≤ its human work-hours H0 = E0·2000 and the target A* ≤ 1 − R, and their spend ≤ H0 × the
// value of an hour at the best tier's level there (rule 5; MARKET-V4 B4: an hour's value rises with its level, and every
// tier's price is at most the value at its own level).
type CellRead = { cells: number; worstHours: number; worstSpend: number; bad: string[] };
function demandCells(s: GameStateV2): CellRead {
  const mix = worldMix(s);
  const rd = revenueReadout(s, mix);
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const billed = rd.deps.filter((x) => x.channel !== 'consumer').reduce((a, x) => a + x.hours, 0);
  let mixPlayer = 0;
  const out: CellRead = { cells: 0, worstHours: 0, worstSpend: 0, bad: [] };
  for (const r of ['US', 'CN', 'ROW'] as const) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    const m = mix.sec[r][def.id];
    const p = sectorSpendParts(mix, r, def.id);
    if (pi >= 0) mixPlayer += m.work[pi];
    let aTop = 0;
    for (const L of m.tiers.offers) for (const o of L) aTop = Math.max(aTop, o.a);
    const value = (m.H0 * wagePerHour(def.id, r) * Math.max(1, Math.pow(levelValueG(def.id), levelOfCover(aTop)))) / 1e9;
    const hr = p.workHours / m.H0;
    const sr = p.spend / value;
    out.cells++;
    out.worstHours = Math.max(out.worstHours, hr, m.Astar);
    out.worstSpend = Math.max(out.worstSpend, sr);
    if (hr > 1 + 1e-9 || m.Astar > Math.max(0, 1 - st.R) + 1e-9 || sr > 1 + 1e-9) out.bad.push(`${r}/${def.id} hours ${hr.toFixed(3)} target ${m.Astar.toFixed(3)} spend ${sr.toFixed(3)}`);
  }
  // the player's products bill at most its AI work-hours in the mix (each product its own market's, × the buyers it keeps)
  // plus the buyers full rivals sent them (restated with the one queue, 2026-11-30: those are ordinary buyers of theirs)
  let sent = 0;
  for (const t of Object.values(rd.rivalAway)) for (const x of rd.deps) sent += t.to[x.id]?.hours ?? 0;
  if (billed > (mixPlayer + sent) * (1 + 1e-9)) out.bad.push(`player billed ${(billed / 1e9).toFixed(3)}B work-hours of ${(mixPlayer / 1e9).toFixed(3)}B + ${(sent / 1e9).toFixed(3)}B sent by full rivals`);
  return out;
}
const cellNote = (c: CellRead) => `worst AI work ÷ work-hours ${c.worstHours.toFixed(3)}, spend ÷ (H0 × the top hour's value) ${c.worstSpend.toFixed(3)}`;
for (const d of [400, 900]) {
  // D1 on the fixtures: AI work-hours, the target and spend within the work there is in every sector and region.
  const s = fixture(d);
  const c = demandCells(s);
  check(c.bad.length === 0, `D1 day ${d}: in every sector and region AI work-hours ≤ E0·2000, the target A* ≤ 1 − R and their spend ≤ that × the value of an hour at the best tier's level (rule 5)`, c.bad.length ? c.bad.slice(0, 4).join('; ') : cellNote(c));
  const b = workBilling(s).world;
  console.log(`INFO  D day ${d}: AI work-hours ${(b.ai / 1e9).toFixed(1)}B (${(b.ai / Math.max(1, b.person)).toFixed(3)} per person-hour of use); work spend $${b.spendWork.toFixed(1)}B`);
}
{
  // D2 a takeoff run: RefBot on from the day-900 fixture (the same seed-2027 central game) to day 1200 in full, to day 930
  // in quick (--smoke); every 20 (quick 10) days every cell stays within the work there is.
  const end = SMOKE ? 930 : 1200;
  const every = SMOKE ? 10 : 20;
  const s = fixture(900);
  const bad: string[] = [];
  let worst = { hours: 0, spend: 0 };
  let n = 0;
  let atEnd = '';
  while (s.time.day < end && !s.ending) {
    for (const p of [...s.events.pending]) if (resolve(s, p.instance, refBot.decide(s, p))) resolve(s, p.instance, EVENT_BY_ID.get(p.id)?.defaultChoice ?? 0);
    refBot.act(s, engine);
    tick(s, { skip: ['endings'] });
    if (s.time.day % every !== 0 && s.time.day !== end) continue;
    const c = demandCells(s);
    n++;
    bad.push(...c.bad.map((x) => `day ${s.time.day} ${x}`));
    worst = { hours: Math.max(worst.hours, c.worstHours), spend: Math.max(worst.spend, c.worstSpend) };
    if (s.time.day === end) {
      const w = workBilling(s).world;
      atEnd = `day ${end}: AI work-hours ${(w.ai / 1e9).toFixed(0)}B (${(w.ai / Math.max(1, w.person)).toFixed(2)} per person-hour), work spend $${w.spendWork.toFixed(0)}B`;
    }
  }
  check(bad.length === 0 && n >= 3 && s.time.day >= end, `D2 takeoff (RefBot from the day-900 fixture to day ${end}, ${n} checkpoints): AI work-hours and their spend stay within the work there is in every sector, region and checkpoint`,
    bad.length ? bad.slice(0, 4).join('; ') : `worst AI work ÷ work-hours ${worst.hours.toFixed(3)}, spend ÷ (H0 × the top hour's value) ${worst.spend.toFixed(3)}; ${atEnd}`);
}
{
  // D3 each provider's cost gate, buyer's cost per work-hour and autonomy are its customers' tier mix at its tiers' prices
  // (serving.ts buyerCostMixOf); the US human-in-the-loop law makes every US offer attended (ATTENDED_AI_SHARE).
  for (const [label, s] of [['day 3', fresh()], ['day 400', fixture(400)]] as const) {
    const mix = worldMix(s);
    let diff = 0;
    let n = 0;
    for (const r of ['US', 'CN', 'ROW'] as const) for (const def of SECTORS) {
      const m = mix.sec[r][def.id];
      const T = m.tiers;
      mix.providers.forEach((_, i) => {
        if (!T.offers[i]?.length || m.fit[i] === -Infinity) return;
        const P = T.offers[i].map((t, k) => ({ ...t, price: T.price[i][k] }));
        const want = buyerCostMixOf(P, T.weight[i], wagePerHour(def.id, r));
        n++;
        if (!near(m.autonomy[i], want.autonomy, 1e-9) || !near(m.gate[i], want.gate, 1e-9) || !near(m.buyerCost[i], want.bc, 1e-9)) diff++;
      });
    }
    check(n > 0 && diff === 0, `D3 ${label}: every provider's cost gate, buyer's cost per work-hour and autonomy are its customers' tier mix at its tiers' prices (no law in force)`, `${n} provider offers, ${diff} differ`);
  }
  const s = fixture(900);
  const free = worldMix(s);
  s.usgov.laws.hitl = s.time.day;
  const law = worldMix(s);
  let off = 0;
  let other = 0;
  for (const def of SECTORS) {
    law.sec.US[def.id].autonomy.forEach((x, i) => { if (law.sec.US[def.id].share[i] > 0 && x !== ATTENDED_AI_SHARE) off++; });
    if (law.sec.ROW[def.id].autonomy.some((x, i) => x !== free.sec.ROW[def.id].autonomy[i])) other++;
  }
  const us = (m: WorldMix) => m.sec.US.SOFT.Astar;
  check(off === 0 && other === 0 && near(us(law), ATTENDED_AI_SHARE * us(free), 1e-9), 'D3 the US human-in-the-loop law: AI does at most ATTENDED_AI_SHARE of the work it could in the US (every offer attended), not in other regions',
    `US SOFT A* ${(us(free) * 100).toFixed(2)}% → ${(us(law) * 100).toFixed(2)}%`);
}
{
  // D5 the target (MARKET-V4 "Demand", the store since task S): a tier's target at a buyer share of 1 is the market's
  // cognitive work-hours × room × its gate × autonomy × the level mass it serves (each level on the seller's cheapest tier
  // able to do it), plus its part of the physical work; summed over a seller's tiers and × its share, the closed form share ×
  // coverage × gate × autonomy × room for a one-tier seller, and at most 1 − R of the work at gate 1 (adoption.ts
  // perShareOf). Constructed: a seller with a cheap tier (coverage 0.2, gate 0.8, attended) and a main tier (coverage 0.3,
  // gate 0.9) on 1B cognitive work-hours, R 0.1; and a one-tier seller covering everything at gate 1, with 40% physical work.
  const R = 0.1;
  const room = adoptionRoom(R, 1);
  const L = [0.2, 0.3].map(levelOfCover);
  const gu = [0.8 * ATTENDED_AI_SHARE, 0.9];
  const two = perShareOf([{ L: L[0], k: 1, gu: gu[0] }, { L: L[1], k: 0, gu: gu[1] }], 2, 1e9 * room, 0);
  const want = [1e9 * room * 0.9 * (0.3 - 0.2), 1e9 * room * gu[0] * 0.2];
  const one = perShareOf([{ L: levelOfCover(0.3), k: 0, gu: 0.9 }], 1, 1e9 * room, 0)[0];
  const row = perShareOf([{ L: levelOfCover(0.3), k: 0, gu: 0.9 }], 1, 1e9 * adoptionRoom(R, REGION_SCALE.ROW.adopt), 0)[0];
  const all = perShareOf([{ L: Infinity, k: 0, gu: 1 }], 1, 0.6e9 * room, 0.4e9 * room)[0];
  check(near(two[0], want[0], 1e-9) && near(two[1], want[1], 1e-9) && near(one, 0.3 * 0.9 * room * 1e9, 1e-9) && near(row, one * REGION_SCALE.ROW.adopt, 1e-9) && near(all, (1 - R) * 1e9, 1e-12),
    'D5 the store\'s target per tier = work-hours × room × gate × autonomy × the level mass it serves (the cheap tier the easy levels, the main tier the rest): share × coverage × gate × autonomy × room for one tier, at most 1 − R of the work',
    `cheap tier ${(two[1] / 1e9).toFixed(4)}B, main ${(two[0] / 1e9).toFixed(4)}B work-hours at a share of 1; one tier ${((one / 1e9) * 100).toFixed(2)}% of the work; everything covered at gate 1: ${((all / 1e9) * 100).toFixed(0)}%`);
}

// ───────── E1–E8 cheap tiers and the whole-offer choice (MARKET-V4 B4, B5; worldfx/choice.ts) ─────────
// Each market's buyers choose a whole offer: every level of the sector's work goes to the offer's cheapest capable tier and
// is bought where its price is below the hour's value; an offer's gain is Σ over those levels of (value − price), the
// shares ∝ brand × access × gain^β (BUY_BETA). Cheap tiers: the player's product minis, other providers' students.
{
  const V = 30;
  const mk: MarketWork = { V, g: 1.31 };
  const tier = (a: number, price: number): Tier => ({ a, price, cost: price / 2 });
  const gainOf = (t: Tier[]) => offerGain(t, t.map((_, k) => k), mk, t.map(() => 0));
  // E1 inside an offer the cheapest capable tier takes every level it can do: a tier of coverage 0.1 under one of 0.3 does
  // the easiest 0.1 of the 0.3 its lineup does.
  const hrs = [0, 0];
  offerGain([tier(0.3, 2), tier(0.1, 0.2)], [0, 1], mk, hrs);
  check(near(hrs[1], 0.1 / 0.3, 2e-3) && near(hrs[0] + hrs[1], 1, 1e-12), 'E1 inside an offer the cheapest capable tier takes every level it can do (coverage 0.1 under 0.3: a third of the lineup\'s hours)',
    `cheap tier ${hrs[1].toFixed(4)}, big ${hrs[0].toFixed(4)}`);
  // The same coverage at a tenth of the price: the cheap offer's odds over the dear one are (its gain ÷ the dear one's)^β.
  const c1 = ratioChoice([[tier(0.3, 2)], [tier(0.3, 0.2)]], [1, 1], [1, 1], mk);
  const g1 = gainOf([tier(0.3, 0.2)]);
  const g0 = gainOf([tier(0.3, 2)]);
  check(c1.target[1] > c1.target[0] && near(c1.target[1] / c1.target[0], Math.pow(g1 / g0, BUY_BETA), 1e-9) && near(g1 - g0, 0.3 * 1.8, 2e-3) && near(c1.target[0] + c1.target[1], 1, 1e-12),
    'E1 the same coverage at a tenth of the price wins more buyers: odds (gain ratio)^β, Δgain = the work × Δprice',
    `dear ${c1.target[0].toFixed(4)}, cheap ${c1.target[1].toFixed(4)}; gains $${g0.toFixed(3)} vs $${g1.toFixed(3)} per hour of work`);
  // E2 a better offer (more of the work) at the same price wins more buyers; an hour priced above its value is not bought
  //    (an offer priced above the value of every hour it can do gains nothing and gets no buyers).
  const c2 = ratioChoice([[tier(0.4, 1)], [tier(0.2, 1)]], [1, 1], [1, 1], mk);
  const dear = tier(0.2, V * 10);
  const c2b = ratioChoice([[dear]], [1], [1], mk);
  check(c2.target[0] > c2.target[1] && gainOf([dear]) === 0 && c2b.labs === 0 && c2b.target[0] === 0,
    'E2 a better offer at the same price wins more buyers; hours priced above their value are not bought (gain 0, no buyers)',
    `coverage 0.4 ${c2.target[0].toFixed(3)} vs 0.2 ${c2.target[1].toFixed(3)}`);
  // E5 access weighs a provider's odds: at access 0.05 a better model's odds are 0.05 × its gain ratio^β.
  const c5 = ratioChoice([[tier(0.5, 1)], [tier(0.2, 1)]], [1, 1], [0.05, 1], mk);
  check(near(c5.target[0] / c5.target[1], 0.05 * Math.pow(gainOf([tier(0.5, 1)]) / gainOf([tier(0.2, 1)]), BUY_BETA), 1e-9) && near(c5.target[0] + c5.target[1], 1, 1e-12),
    'E5 access weighs a provider\'s odds (× access): a provider few buyers can reach needs a much better offer',
    `${c5.target[0].toFixed(4)} of the buyers at access 0.05`);
}
for (const [label, s] of [['day 1', fresh()], ['day 400', fixture(400)], ['day 900', fixture(900)]] as const) {
  // E6 shares sum to 1 (targets and stocks) in every sector and region; E4 the tier mix of every provider sums to 1 (B3: or 0
  // for the player where its products sell in none of the sector's markets: Government and Military buy only Vetted).
  const mix = worldMix(s);
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  let bad = 0;
  let cells = 0;
  for (const r of ['US', 'CN', 'ROW'] as const) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    cells++;
    const t = m.target.reduce((a, x) => a + x, 0);
    const st = m.share.reduce((a, x) => a + x, 0);
    if (!near(t, 1, 1e-9) || !near(st, 1, 1e-5) || m.tiers.weight.some((x, i) => x.length && !near(x.reduce((a, y) => a + y, 0), 1, 1e-9) && !(i === pi && x.every((y) => y === 0)))) bad++;
  }
  check(cells === 42 && bad === 0, `A5 E6 ${label}: target and customer-stock shares sum to 1 in every sector and region; every provider's tier mix sums to 1 (the player's: or 0 where it sells in none of the sector's markets)`, `${bad} of ${cells} cells off`);
}
{
  // E7 the player's cheap tier: a student sized by the cheapestAt rule to hold a weaker version's capability
  // (launchDistill holdVersionId) set as the API's mini takes the easy bands, lowers the API's price per hour and the
  // serving it needs; the customer stock follows gradually.
  const s = fresh20();
  const api = prod(s, 'api');
  const v0 = versionById(s, api.versionId)!;
  const weaker = cloneVersion(s, v0, 'VW', { build: { ...v0.build!, dg: (v0.build?.dg ?? 0) - 1.2 } });
  const nS = studentToHold(s, v0, weaker);
  const gap = DISTILL.a + DISTILL.b * Math.log10(paramsOfVersion(s, v0) / nS);
  const mini = cloneVersion(s, v0, 'VM', { variant: 'mini', params: nS, fpt: (flopPerToken(s, v0) * nS) / paramsOfVersion(s, v0), build: { ...v0.build!, dg: (v0.build?.dg ?? 0) - gap } });
  check(near(workFit(s, mini, 'SWE').fit, workFit(s, weaker, 'SWE').fit, 1e-9) && near(nS, paramsOfVersion(s, v0) / Math.pow(10, (1.2 - DISTILL.a) / DISTILL.b), 1e-9),
    'A5 E7 a student sized to hold a weaker version\'s capability (cheapestAt on the product\'s teacher) lands on its fit at a fraction of the size', `${(nS / 1e9).toFixed(0)}B of ${(paramsOfVersion(s, v0) / 1e9).toFixed(0)}B`);
  // TIERS: the API's lineup students take the bands they do adequately, so the API's cost and price per hour sit below
  // its main model's; a mini of the player's own is one more tier of the lineup (its share of the hours the market's).
  const mix0 = worldMix(s);
  const pi = mix0.providers.findIndex((p) => p.key === 'player');
  const w0 = mix0.sec.US.SOFT.mk.small?.depTierW ?? [];
  const main = productOffer(s, api, 'SOFT');
  const t0 = mix0.sec.US.SOFT.target[pi];
  const sh0 = mix0.sec.US.SOFT.share[pi];
  const stud = 1 - (w0[0] ?? 1);
  const blended = blendTiers(mix0.lineupBy.get(`${api.id}|SOFT`) ?? [main], w0);
  check(w0.length === 1 + lineupSizes(paramsOfVersion(s, v0)).length && stud > 0.05 && near(w0.reduce((a, x) => a + x, 0), 1, 1e-9) && blended.cost < main.cost && blended.price < main.price,
    'TIERS E7 the API sells its lineup: its students take the US Software bands they do adequately (hours by tier sum to 1), so its cost and price per work-hour there are below its main model\'s',
    `hours by tier ${w0.map((x) => x.toFixed(2)).join(' / ')}; cost $${main.cost.toFixed(3)} → $${blended.cost.toFixed(3)}, price $${main.price.toFixed(3)} → $${blended.price.toFixed(3)} per adopted task-hour (main model → lineup)`);
  // A mini of the player's own (a student 1.2 OOM below, between the lineup's 0.88 and 1.94 OOM rungs) is one more tier.
  // CP3 rewrite (RD-P01a): the lineup is an explicit list of the lab's versions; one more tier = the mini appended.
  api.lineup = [...(api.lineup ?? []), mini.id];
  const mix1 = worldMix(s);
  const w1 = mix1.sec.US.SOFT.mk.small?.depTierW ?? [];
  // The mini takes the levels below its own from the dearer tier that did them (each level's work on the cheapest tier able
  // to do it); since each level's work is split by the parts of the sellers able to do it (share × the serving tier's gate ×
  // autonomy, MARKET-V4 "Demand"), the levels it takes keep the player's work only as far as its gate holds (at its going-rate
  // price it may hold fewer), so the check is on those levels: the tiers it displaces and it serve them cheaper per hour, and
  // every other tier keeps its hours (the API's US Software small-firm market, the next day).
  const hrs = (m: typeof mix0, n: number) => {
    const x = m.sec.US.SOFT.mk.small!;
    return Array.from({ length: n }, (_, k) => x.work[pi] * (x.depTierW[k] ?? 0));
  };
  const cost = (mix1.lineupBy.get(`${api.id}|SOFT`) ?? []).map((o) => o.cost);
  const h0 = hrs(mix0, w1.length);
  const h1 = hrs(mix1, w1.length);
  const moved = h0.map((x, k) => k < w0.length && h1[k] < x - 1e-9 * Math.max(1, x));
  const kept = h0.every((x, k) => k >= w0.length || moved[k] || Math.abs(h1[k] - x) <= 1e-9 * Math.max(1, x));
  const perHour = (h: number[], on: (k: number) => boolean) => {
    let c = 0;
    let z = 0;
    h.forEach((x, k) => { if (on(k)) { c += x * cost[k]; z += x; } });
    return z > 0 ? c / z : NaN;
  };
  const c0 = perHour(h0, (k) => moved[k]);
  const c1 = perHour(h1, (k) => moved[k] || k === w1.length - 1);
  const pk = mix1.sec.US.SOFT.tiers.kind[pi];
  run(s, 1);
  const sh1 = worldMix(s).sec.US.SOFT.share[pi];
  // CP3 rewrite (RD-P01a): the start lineups are already kind 'mini' tiers, so the appended mini adds exactly one.
  const minis0 = mix0.sec.US.SOFT.tiers.kind[pi].filter((k) => k === 'mini').length;
  check(w1.length === w0.length + 1 && pk.filter((k) => k === 'mini').length === minis0 + 1 && near(w1.reduce((a, x) => a + x, 0), 1, 1e-9) && near(w1[w1.length - 1], w1[w1.length - 1], 1e-12)
    && moved.some(Boolean) && kept && c1 < c0 && mix1.sec.US.SOFT.target[pi] >= t0 - 1e-9 && Math.abs(sh1 - sh0) < 0.02,
    'A5 E7 a mini of the player\'s own is one more tier of the API\'s lineup: hours by tier still sum to 1, the levels it takes are served cheaper per hour and every other tier keeps its hours, the player\'s share target does not fall and the stock moves gradually',
    `tiers ${w0.length} → ${w1.length}, kinds ${pk.join('/')}; mini ${(w1[w1.length - 1] * 100).toFixed(0)}% of the API's US Software small-firm hours; on the levels it takes $${c0.toFixed(3)} → $${c1.toFixed(3)} per hour; target ${t0.toFixed(3)} → ${mix1.sec.US.SOFT.target[pi].toFixed(3)}, stock ${sh0.toFixed(3)} → ${sh1.toFixed(3)}`);
}
{
  // TIERS E8 parity: every provider's lineup is its model and the LINEUP students of it (data/v2/serving.ts): rivals'
  // and China's under their model, the player's under each sector product's main model. Each student costs and prices
  // r × the model (FLOP per token ∝ active parameters, the model's markup), sits g = DISTILL.a + DISTILL.b·log₁₀(1/r)
  // below it and covers no more than it; the bottom rung is 1/80 of the model (the sourced span) above the 1B floor.
  const s = fixture(400);
  const mix = worldMix(s);
  let n = 0;
  let nP = 0;
  let bad = 0;
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  for (const def of SECTORS) {
    const m = mix.sec.US[def.id];
    mix.providers.forEach((p, i) => {
      const L = m.tiers.offers[i];
      const K = m.tiers.kind[i];
      for (let k = 0; k < L.length; ) {
        // a lineup: one 'model' tier then its students (the player has one per sector product)
        if (K[k] !== 'model') { k++; continue; }
        const T = L[k];
        // RD-P02: rivals' tiers are lab-state models (RivalLab.lineup), each at its own fit and cost: below the model.
        const rival = p.lab !== 'player';
        let j = k + 1;
        let q = 0;
        while (j < L.length && K[j] === 'student') {
          const o = L[j];
          const r = o.cost / T.cost;
          const g = DISTILL.a + DISTILL.b * Math.log10(1 / r);
          if (rival ? !(o.fit <= T.fit + 1e-9) : !near(o.price / T.price, r, 1e-9) || !near(o.fit, T.fit - g, 1e-9) || o.a > T.a + 1e-12) bad++;
          if (i === pi) nP++;
          else n++;
          j++;
          q++;
        }
        k = j;
      }
    });
  }
  const rr = lineupSizes(1e12);
  // CP3 rewrite (RD-P01a / P02): the player's lineup entries are its own versions (kind 'mini', not 'student'), so any
  // player student tier is checked on the r rule but none is required; rivals' students are real models at or below the fit.
  check(n > 0 && bad === 0 && rr.length === LINEUP.ratios.length && near(rr[rr.length - 1], 1 / 80, 1e-12) && lineupSizes(2e9).length === 1 && lineupSizes(1e9).length === 0,
    'TIERS E8 day 400: every rival and China sells its model and its real lineup students at or below its fit (any player student tier at r × cost and price, DISTILL below its fit); the bottom rung 1/80 above the 1B floor',
    `${n} rival and China student tiers, ${nP} of the player's, ${bad} off; rungs under a 1T model ${rr.map((x) => `1/${(1 / x).toFixed(1)}`).join(', ')}`);
}

// ───────── RD-B11 market fixes (design/archive/RD-AUDIT SYNTHESIS B14, B15, B16, B41) ─────────
{
  // B15: a Chat mini serves only the free users: the paying users' fit and coverage (the reach target's input) read the
  // main model; the free tier's fit and coverage (the users' app choice, and with it the paid–free gap) move.
  const s = fresh();
  const chat = prod(s, 'consumer');
  const v0 = versionById(s, chat.versionId)!;
  const mini = cloneVersion(s, v0, 'VMC', { variant: 'mini', build: { ...v0.build!, dg: (v0.build?.dg ?? 0) - 1 } });
  const pi = worldMix(s).providers.findIndex((p) => p.key === 'player');
  const m0 = worldMix(s).consumer.US;
  const a0 = { paid: m0.paidTarget[pi], fit: m0.fit[pi], cover: m0.cover[pi], free: m0.freeFit[pi], best: m0.bestCover };
  chat.lineup = [mini.id];
  const m1 = worldMix(s).consumer.US;
  check(near(m1.fit[pi], a0.fit, 1e-12) && near(m1.cover[pi], a0.cover, 1e-12) && near(m1.bestCover, a0.best, 1e-12) && Math.abs(m1.freeFit[pi] - a0.free) > 0.05,
    'RD-B11 B15 a Chat mini (1 OOM below its main model) leaves the paying users\' fit and coverage and the reach input unchanged; only the free tier (users\' app choice, the paid–free gap) reads it',
    `paid target ${a0.paid.toFixed(4)} → ${m1.paidTarget[pi].toFixed(4)}; cover ${a0.cover.toFixed(4)} → ${m1.cover[pi].toFixed(4)}; free-tier fit ${a0.free.toFixed(3)} → ${m1.freeFit[pi].toFixed(3)}`);
}
{
  // B14: a sector enabler never sells more work-hours than the sector's AI does (its part × (1 + enabler) ≤ 1).
  const s = fresh();
  const api = prod(s, 'api');
  s.player.features.push('computerUse');
  api.features.push('computerUse');
  // the API alone sells sector work (no other product's channel weight dilutes its enabler)
  for (const d of s.player.deployments) if (d.id !== api.id && d.channel !== 'consumer' && d.kind === 'product') d.status = 'withdrawn';
  // The API sells in the small firms' market (MARKET-V4 V3): the player holds 95% of US Office's small-firm buyers and
  // nothing elsewhere (the customer stock and the work of that one market set by hand; its AI work as the mix made it).
  const mix = structuredClone(worldMix(s));
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const x0 = mix.sec.US.OFFICE.mk.small!;
  const marketH = x0.work.reduce((a, b) => a + b, 0);
  for (const r of ['US', 'CN', 'ROW'] as const) for (const def of SECTORS) {
    const m = mix.sec[r][def.id];
    for (const g of ['small', 'large', 'vetted'] as const) {
      const x = m.mk[g];
      if (!x) continue;
      const hi = r === 'US' && def.id === 'OFFICE' && g === 'small';
      x.share = x.share.map((y, i) => (i === pi ? (hi ? 0.95 : 0) : hi ? 0.05 / Math.max(1, x.share.length - 1) : y));
      x.work = x.share.map((y, i) => (hi ? y * marketH : i === pi ? 0 : x.work[i]));
    }
    m.work = m.work.map((_, i) => (['small', 'large', 'vetted'] as const).reduce((a, g) => a + (m.mk[g]?.work[i] ?? 0), 0));
  }
  const rd = revenueReadout(s, mix);
  const mine = rd.deps.filter((x) => x.channel !== 'consumer').reduce((a, x) => a + x.hours, 0);
  let sent = 0;
  for (const t of Object.values(rd.rivalAway)) for (const x of rd.deps) sent += t.to[x.id]?.hours ?? 0;
  const en = FEATURE_BY_ID.computerUse.fx.find((x) => x.kind === 'enabler')!.share;
  // CP3 rewrite (RD-P07): the tool now acts in the buyers' choice (coverage), not as a capped ×(1 + share) after it, so
  // only the bound stands: never more than its market's AI work (restated per market with the one queue, 2026-11-30: was
  // the sector's; plus any buyers full rivals sent it, ordinary buyers of its own).
  check(mine <= (marketH + sent) * (1 + 1e-9) && mine > 0 && 0.95 * (1 + en) > 1,
    'RD-B11 B14 a sector tool (computer use) is held to its market\'s AI work: holding 95% of it the API sells at most the market\'s AI work-hours, not 95% × (1 + share)',
    `API ${(mine / 1e6).toFixed(1)}M vs the market's ${(marketH / 1e6).toFixed(1)}M AI work-hours a year + ${(sent / 1e6).toFixed(1)}M sent by full rivals (uncapped ×${(0.95 * (1 + en)).toFixed(3)})`);
}
{
  // B16: Trusted access's ×3 is a price in its offer (the market's choice reads productOffer), not a factor after it.
  const s = fresh();
  const api = prod(s, 'api');
  const plain = { ...api, channel: 'enterprise' as const, kyc: 0 as const, features: [] };
  // MK-CP restatement: Trusted and its ×3 are gone (archive/MARKET.md M1, M6, "Removed": CHANNEL_PRICE); the market sets prices
  // (M5), so the offer carries no channel factor: Vetted's offer has Enterprise's price, cost and fit.
  const trusted = { ...plain, channel: 'vetted' as const };
  const o0 = productOffer(s, plain, 'FIN');
  const o1 = productOffer(s, trusted, 'FIN');
  check(near(o1.price, o0.price, 1e-9) && near(o1.cost, o0.cost, 1e-9) && near(o1.fit, o0.fit, 1e-12),
    'RD-B11 B16 no channel price factor (MK-CP; was Trusted access\'s ×3): Vetted\'s offer has Enterprise\'s price, cost and fit',
    `$${o0.price.toFixed(2)} → $${o1.price.toFixed(2)} per work-hour (cost $${o1.cost.toFixed(2)})`);
  // B41: one appeal table: the market reads the version's own appeal (POST_PREF), the number the Models card shows.
  const v = versionById(s, api.versionId)!;
  check(appealOf({ ...v, appeal: 0.7, design: { ...v.design, pref: 'minimal' } }) === 0.7 && appealOf({ ...v, appeal: undefined }) === 1,
    'RD-B11 B41 the consumer market reads a version\'s own appeal (minimal 0.7, as the Models card shows), not a second table');
}

// ───────── S8 (MARKET-V4 B6) NPC sellers on the same chain: size from capability; serving capacity binds ─────────
{
  const s = fixture(400);
  const w = s.hidden.timeline;
  // Size: one rule for every lab, a function of the model's capability G alone (npc/lab.ts npcModelFlop), anchored so the
  // player's start model V0 has its own size; a bigger G is a bigger model; each public model sits on the rule.
  const v0 = s.player.models.versions[0];
  const probe = { ...s.rivals[0].publicModel!, id: 'probe', name: 'probe' };
  setNpcModel(s, probe, gV0(w));
  check(near(fptOfSimpleModel(probe), v0.fpt, 1e-9), 'S8 an NPC model at V0\'s capability is V0\'s size (the rule is anchored on the player\'s start model)', `${(fptOfSimpleModel(probe) / 1e9).toFixed(0)} vs ${(v0.fpt / 1e9).toFixed(0)} GFLOP per token`);
  setNpcModel(s, probe, gV0(w) + 0.5);
  const up = fptOfSimpleModel(probe);
  setNpcModel(s, probe, gV0(w) + 1);
  check(up > v0.fpt && fptOfSimpleModel(probe) > up, 'S8 a more capable NPC model is bigger (the frontier run grows along the reference path)');
  const labs = [...s.rivals, s.china.lab].filter((r) => r.publicModel);
  check(labs.length >= 5 && labs.every((r) => near(fptOfSimpleModel(r.publicModel!), fptOfParams(baseParams(npcModelFlop(s, r.publicModel!.G))), 1e-9)),
    'S8 every NPC public model\'s FLOP per token is the rule\'s at its capability, whatever its lab\'s compute', labs.map((r) => `${r.core.id} ${(r.core.computeOnline / 1e3).toFixed(0)}k → ${(fptOfSimpleModel(r.publicModel!) / 1e9).toFixed(0)}G`).join(', '));
  // Capacity: a closed rival with a twentieth of its compute serves only what that compute holds; the rest of its buyers are
  // turned away, re-choose in their market and are billed at the receivers' prices; with ample compute nobody is turned away.
  const mix0 = worldMix(s);
  const caps0 = sellerServing(s, mix0);
  const key = mix0.providers.filter((q) => !q.open && q.key !== 'player' && (caps0.get(q.key)?.need ?? 0) > 0).sort((a, b) => caps0.get(b.key)!.need - caps0.get(a.key)!.need)[0].key;
  const labOf = (st: GameStateV2) => [...st.rivals, st.china.lab].find((r) => r.core.id === key)!;
  const ample = structuredClone(s);
  labOf(ample).core.computeOnline *= 20;
  const short = structuredClone(s);
  labOf(short).core.computeOnline /= 20;
  const rdAmple = revenueReadout(ample);
  const mixS = worldMix(short);
  const capS = sellerServing(short, mixS).get(key)!;
  const rdS = revenueReadout(short, mixS);
  const away = rdS.rivalAway[key];
  const parts = away ? Object.values(away.to).reduce((a, x) => a + x.hours, 0) : 0;
  // Its market revenue as asked: its work-hours × its prices and its subscribers × its plan (the mix's, before any queue).
  const ji = mixS.providers.findIndex((q) => q.key === key);
  let asked = 0;
  for (const r of REGIONS) {
    for (const def of SECTORS) asked += providerSectorRevenue(mixS, r, def.id, ji);
    const cm = mixS.consumer[r];
    asked += (cm.share[ji] * consumerUsers(short, r) * cm.paid[ji] * cm.prices[ji] * 12) / 1e9;
  }
  const lost = asked - rdS.sellerRev[key];
  check(!rdAmple.rivalAway[key], 'S8 a rival with ample serving compute turns nobody away');
  check(near(capS.served, capS.cap, 1e-9) && capS.served < capS.need && !!away && away.hours > 0 && near(parts, away.hours, 1e-9) && lost > 0 && near(lost, away.dollars, 1e-9),
    'S8 a rival short of serving compute serves all its compute can and turns the rest away, every hour of it to a destination or to no AI, and loses that revenue',
    `${key}: serves ${((capS.served / capS.need) * 100).toFixed(0)}% of its paying buyers' need, turns away ${((away?.hours ?? 0) / 1e9).toFixed(2)}B work-hours ($${lost.toFixed(2)}B/yr)`);
  const got = Object.entries(away?.to ?? {}).filter(([k]) => k !== 'none').reduce((a, [, v]) => a + v.dollars, 0);
  check(got > 0 && got < 2 * (away?.dollars ?? 0), 'S8 the turned-away work-hours are billed to the sellers that take them, at their own prices', `$${got.toFixed(3)}B/yr received for $${(away?.dollars ?? 0).toFixed(3)}B/yr turned away`);
}

finish('serving');
