// Outside world: sectors × regions, jobs, control, techs, robots (V2-SPEC §3.11; research/16 Part 1). Owner: WS5.
//
// Per tick, per region r and sector s (research/16 §1A.2, implemented as written; fractions 0..1):
//   1 Le_d   = min(L_d, L_AGENCY + 2) (cognitive display levels), PHYS capped by robots — m* = share-weighted mix (mix.ts)
//   2 F      = coverage of the sector's work type on the market's mix of models (model v3 V4.1; worldfx/serving.ts):
//              (1 − w_PHYS)·Σ share·a_cog + w_PHYS·σ((Le_PHYS − fMid − θ_s)/fSpread)
//   3 K      = Σ share·σ(ln(Wage·W0 / (price + Wage·W0/λ))/0.7)   the cost gate on each provider's price per work-hour
//              and the review each work-hour takes (worldfx/serving.ts buyerCostOf)
//   4 R      = R0·frictionScale + policy + incidents − certification; room = (1 − R)·c_r (worldfx/use.ts adoptionRoom)
//   5 A      = Σ of the buyer markets' stores ÷ E0·2000 (design/MARKET-V4.md "Demand", worldfx/adoption.ts; per buyer market
//              small firms / large organisations / vetted buyers, worldfx/mix.ts MarketMix: each keeps its own work): the
//              AI work-hours each seller's tiers do, moving toward the buyers' choice × the work-hours × room × the cost gate
//              K × autonomy u of the tier serving each level (u = ATTENDED_AI_SHARE where a person attends every AI
//              work-hour: the no-drop-in policy, the US human-in-the-loop law) at one speed TAU_WORK (moved by the revenue
//              system, worldfx/mix.ts advanceStocks); each starts at its target (initSectorStart). A* the targets' sum
//     W     += (p + q'·W/W*)(W* − W)/365·DiffMult   workers using AI at work, W* = W_b + (1 − W_b)·F (A2a,
//              worldfx/use.ts; p, q: R16's × ECON.bassFit, CAL2-X; q' + the AGENCY term of the sector's buyers + Mansfield's
//              profitability term a·π_ref·(v/v0 − 1), CAL3-A; W* < W → decays at 0.5/yr); person-hours of use
//              P = W·h_s·E0·2000 (readouts and Chat only)
//   6 (no substitution share: AI's work is A itself)
//   7 E      = E0·(1 − A)(1 + η·CR) ≥ floor;   CR = A·(1 − P_cost/(Wage·W0)), P_cost the buyer's cost per AI work-hour
//              (use.ts costReduction / demandExpansion)
//   8 Hire   = 1 − hireSlope·ΔF (1.2, CAL2-X; ΔF vs a pre-LLM model's coverage) → youth (22–25) employment, youth unemployment
//   9 Pool  += layoffs beyond 1.5%/month attrition; −= Pool·r_re; exit 0.25/yr (×3 under basic income); U = U_base + Pool/LF
import {
  ADOPTION, AGENT0_PROFILE, ECON, PRE_LLM_LEVEL, REGIONS, REGION_SCALE, SECTORS, SECTOR_IDS, U_BASE, US_EMPLOYMENT,
  type SectorDef,
} from '../../../data/v2/sectors';
import { WORLD_TECHS } from '../../../data/v2/techs';
import type {
  ControlDomainId, ControlState, DomainId, EngineSystem, GameStateV2, LabId, MacroState, RegionId, SectorId,
  SectorState, SellerWork, SystemCtx, WorldEconomy, WorldFxState, WorldTechState,
} from '../types';
import { initialControl, updateControl } from './control';
import { G_BASE } from './economy';
import { fireHeadlines } from './headlines';
import { movedStores, playerCustomerParts, worldMix, type SectorMix, type WorldMix } from './mix';
import { preLlmCover, reachTarget } from './serving';
import { CONSUMER_MKT } from '../../../data/v2/serving';
import { costReduction, demandExpansion, workerTarget } from './use';
import { sigmoid, clamp01, clampR } from './util';
import { lawsInForce } from '../../../data/v2/laws';
import { USGOV } from '../world/usgov';
import { ROBOT, advanceRobots } from './robots';
import { advanceTechs, worldTechEffects } from './techtree';
import { aiShareOf } from './adoption';
import { levelGate, v2LevelGate } from '../models/capability';
import { CERT_FRICTION_CUT, needsCert } from '../../../data/v2/tools';
import { certifiedBuyerShare } from '../models/certs';

export { REGIONS };

/** Regional employment base E0 (persons). */
export const E0of = (def: SectorDef, r: RegionId) => US_EMPLOYMENT * (def.empPct / 100) * REGION_SCALE[r].emp;
/** Labor force by region (employment / (1 − U_base)). */
export const laborForce = (r: RegionId) => (US_EMPLOYMENT * REGION_SCALE[r].emp) / (1 - U_BASE[r] / 100);

/** Hourly wage of a sector's work in a region ($). */
export const wageOf = (def: SectorDef, r: RegionId) => def.wage * REGION_SCALE[r].wage * ECON.W0;

/** CAL3-A: Mansfield (1961; restated in Mansfield 1965, NBER c7056, eq. 13–14): the imitation rate is linear in the
 *  innovation's relative profitability π (required payout period ÷ the innovation's payout period), φ = Z + a·π. Here
 *  π = π_ref·v/v0, v the buyer's net saving per AI work-hour (the same 1 − P_cost/(Wage·W0) as costReduction), v0
 *  its first-tick value; the sector intercept Z is the fitted q (CAL2-X) at the reference, so Δq = a·π_ref·(v/v0 − 1)
 *  (per year, added to the fitted q, not scaled by bassFit). */
export function mansfieldDq(v: number, v0: number): number {
  return ECON.mansfieldA * ECON.mansfieldPiRef * (v / Math.max(1e-6, v0) - 1);
}

/** One sector's speed of the workers who use AI at work in a region (the Bass p and q of the stock W) and the buyer's net
 *  saving v per AI work-hour, on the sector's buyers `m` (their AGENCY level and cost per AI work-hour). */
export function bassOf(eff: ReturnType<typeof worldTechEffects>, def: SectorDef, r: RegionId, st: SectorState, m: Pick<SectorMix, 'qAgency' | 'pCost'>): { p: number; q: number; v: number } {
  // CAL2-X: R16's p, q × ECON.bassFit.
  const p = def.p * ECON.bassFit;
  // RD-P04a: v2's +0.15 per AGENCY level above 8 (mix.ts addMarket).
  let q = def.q * ECON.bassFit * m.qAgency;
  if (def.id === 'SCI') q *= 1 + eff.sciQ;
  // CAL3-A: Mansfield's imitation rate rises with the profitability of adopting (net saving per AI work-hour).
  const v = 1 - m.pCost / wageOf(def, r);
  const v0 = st.v0 ?? (v > 0.05 ? v : undefined);
  if (v0 !== undefined) q = Math.max(0, q + mansfieldDq(v, v0));
  return { p, q, v };
}

/** Start-state feasibility from display levels (v2's σ((Le − fMid − θ)/fSpread) per domain), used only for the world
 *  before the first tick computes coverage from the deployed models; fMid/fSpread still set the robot-bound PHYS part. */
export function feasibility(def: SectorDef, le: Record<DomainId, number>): number {
  let F = 0;
  for (const [d, w] of TASK_ENTRIES[def.id]) F += w * sigmoid((le[d] - ECON.fMid - def.theta) / ECON.fSpread);
  return F;
}
const TASK_ENTRIES = Object.fromEntries(SECTORS.map((d) => [d.id, Object.entries(d.tasks) as [DomainId, number][]])) as Record<SectorId, [DomainId, number][]>;

/** Pre-LLM (late 2022) feasibility per sector: hiring baseline for ΔF. */
/** Consumer SOCIAL level at which the AI-friend share is half its ceiling (RD-P04b: read on the users' share-weighted
 *  SOCIAL domain G, OOM, through the one λ) (research/16 §2.1) [D]. M2: 7 → 6.5 on
 *  integrated RefBot play, whose consumer channel serves distilled minis (SOCIAL ≈ 0.5 L below the WS5 probe's
 *  "internal − 0.5 L" public model). */
const FRIEND_SOCIAL_MID = 6.5;
/** Equilibrium share of US adults with an AI friend: 0.03 + 0.18 × the SOCIAL level gate × US reach × the companion-law factor (1 = no law). */
export const friendTarget = (w: Parameters<typeof v2LevelGate>[0], socialG: number, reachUS: number, companion: number) =>
  0.03 + 0.18 * v2LevelGate(w, 'SOCIAL', socialG, FRIEND_SOCIAL_MID, 1) * reachUS * companion;

/** Hiring-rate adjustment time (years) [D, M4]. */
export const HIRE_TAU = 0.05;
/** Hiring index vs a pre-LLM model's coverage of the sector's work (research/16 step 8; serving.ts preLlmCover). */
export const hireRateOf = (s: GameStateV2, sid: SectorId, F: number) => clamp01(1 - ECON.hireSlope * Math.max(0, F - preLlmCover(s.hidden.timeline)[sid]));
/** Pre-LLM hiring baseline of the start state (display levels at PRE_LLM_LEVEL, before the first tick). */
const F_PRE_START: Record<SectorId, number> = (() => {
  const le = {} as Record<DomainId, number>;
  for (const k of Object.keys(AGENT0_PROFILE) as DomainId[]) le[k] = k === 'PHYS' ? 0 : PRE_LLM_LEVEL;
  return Object.fromEntries(SECTORS.map((d) => [d.id, feasibility(d, le)])) as Record<SectorId, number>;
})();

/** Friction R_s for a region (research/16 §1A.2 step 4). The EU AI Act's general-purpose-AI obligations add +0.03 in
 *  ROW from their date; US frontier licensing (world/usgov.ts) adds USGOV.licensingFriction on LEGAL, HEALTH and FIN
 *  (data/v2/laws.ts, the one laws table).
 *  certShare (RF-P3, DD-04): the share of the sector's US buyers who buy from a certified player product; their friction
 *  is CERT_FRICTION_CUT lower, so the sector's is that x the share lower. */
export function frictionOf(s: GameStateV2, r: RegionId, def: SectorDef, certShare = 0): number {
  let R = def.R0 * ADOPTION.frictionScale * REGION_SCALE[r].R;
  const id = def.id;
  if (r === 'US') {
    R -= CERT_FRICTION_CUT * certShare;
    if (lawsInForce(s).licensing && (id === 'LEGAL' || id === 'HEALTH' || id === 'FIN')) R += USGOV.licensingFriction;
  }
  if (r === 'ROW' && lawsInForce(s).euGpai) R += 0.03;
  R += s.world.fx.incidentR[id] ?? 0;
  return clampR(R, 0, 0.95);
}

/** A sector's state before the first market is read (initialWorld): coverage from the start profile, no AI work yet
 *  (A, A*, K 0; employment E0); initSectorStart then sets them from the day-0 market. */
function sectorState(def: SectorDef, r: RegionId, le: Record<DomainId, number>, R: number): SectorState {
  const F = feasibility(def, le);
  const E0 = E0of(def, r);
  const hireRate = clamp01(1 - ECON.hireSlope * Math.max(0, F - F_PRE_START[def.id]));
  // A2a: the workers' use stock starts at its ceiling (the measured share of workers using AI at work).
  const W = workerTarget(def, r, F);
  return { F, K: 0, R, Astar: 0, A: 0, work: {}, W, E: E0, E0, hireRate, binding: 'diffusion' };
}

/** The start state's AI work (core/init, after Chat's user stock): per sector × region F, K and the target A* on the day-0
 *  market, every market's store at its target (so the start neither grows nor decays by construction; MARKET-V4 B5
 *  calibration) and employment at its target, so the start makes no day-1 layoffs. */
export function initSectorStart(s: GameStateV2) {
  const mix = worldMix(s);
  settleAiWork(s, mix);
  for (const r of REGIONS) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    const m = mix.sec[r][def.id];
    st.F = m.F;
    st.K = m.K;
    st.E = employmentTarget(def, r, st.E0, st.A, m.pCost);
    st.binding = bindingOf(st.F, st.K, st.R, st.A, st.Astar);
  }
}

/** Put every market's store at its targets on the market `mix` (the start; constructed settled states), and A, A* with it. */
export function settleAiWork(s: GameStateV2, mix: WorldMix) {
  const work = movedStores(mix, undefined, 1);
  for (const r of REGIONS) for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    st.work = work[r][def.id];
    st.Astar = mix.sec[r][def.id].Astar;
    st.A = aiShareOf(st);
  }
}

/** A sector's store with every tier's work × k, from the stores `from` (default its own), and A with it: constructed states
 *  (checks and estimates). */
export function scaleAiWork(st: SectorState, k: number, from: SectorState['work'] = st.work) {
  const out: SectorState['work'] = {};
  for (const [g, m] of Object.entries(from) as [keyof SectorState['work'], Record<string, SellerWork>][]) {
    const row: Record<string, SellerWork> = {};
    for (const key in m) row[key] = { k: m[key].k.slice(), L: m[key].L.slice(), w: m[key].w.map((x) => x * k) };
    out[g] = row;
  }
  st.work = out;
  st.A = aiShareOf(st);
}

/** E = E0·(1 − A)(1 + η·CR), floored (R16 §1A.2 step 7): A the share of the sector's work-hours AI does; CR = A·(1 −
 *  P_cost/wage), P_cost the buyer's cost per AI work-hour (price + the person-hours it takes, serving.ts boughtLeverageOf). */
export function employmentTarget(def: SectorDef, r: RegionId, E0: number, A: number, pCost: number): number {
  const CR = costReduction(A, pCost, wageOf(def, r));
  return Math.max(def.floor * E0, E0 * (1 - A) * demandExpansion(def, CR));
}

/** The binding constraint shown in the World panel: diffusion while A is well below A*; otherwise the smallest of
 *  coverage F, cost gate K, 1 − R. */
export function bindingOf(F: number, K: number, R: number, A: number, Astar: number): SectorState['binding'] {
  if (Astar > 0.02 && A < 0.8 * Astar) return 'diffusion';
  const m = Math.min(F, K, 1 - R);
  return m === F ? 'capability' : m === K ? 'cost' : 'friction';
}

/** World at Jul 2025 (start values from research/16; derived values use the R16 Agent-0 profile until the first
 *  tick recomputes them from the actual deployed models). Fractions are 0..1. */
export function initialWorld(labIds: LabId[]): WorldEconomy {
  const sectors = {} as Record<RegionId, Record<SectorId, SectorState>>;
  for (const r of REGIONS) {
    const row = {} as Record<SectorId, SectorState>;
    for (const def of SECTORS) {
      const le = { ...AGENT0_PROFILE };
      le.PHYS = 0; // robot-bound at start
      const R = clampR(def.R0 * REGION_SCALE[r].R, 0, 0.95);
      row[def.id] = sectorState(def, r, le, R);
    }
    sectors[r] = row;
  }
  const playerShare = 0.45;
  const others = labIds.filter((l) => l !== 'player');
  const shareRow = (): Record<LabId, number> => ({ player: playerShare, ...Object.fromEntries(others.map((l) => [l, (1 - playerShare) / Math.max(1, others.length)])) });
  const shares = {} as Record<SectorId, Record<LabId, number>>;
  for (const id of SECTOR_IDS) shares[id] = shareRow();
  const techs: Record<string, WorldTechState> = {};
  for (const t of WORLD_TECHS) {
    techs[t.id] = { prog: t.start, ramp: t.start >= 1 ? 1 : 0, exposure: 0 };
    if (t.start >= 1) techs[t.id].discoveredDay = 0;
  }
  // GDP 2025 ($B): US ≈ 30T, China ≈ 19T, rest of world ≈ 60T (GATE GWP $110T [V]).
  const macro = (gdp: number, g: number): MacroState => ({ gdp, g });
  const youthRel = {} as Record<SectorId, number>;
  const incidentR = {} as Record<SectorId, number>;
  for (const d of SECTORS) {
    youthRel[d.id] = d.youthExposed ? ECON.youthRel0 : 1;
    incidentR[d.id] = 0;
  }
  const fx: WorldFxState = {
    // A2b: weekly AI chat reach by region (research/22 §2: ≈46% of US adults in Jul 2025; ROW × startRow, A6b: the
    // leader's ≈ 700M weekly users at the start), paid shares empty (they start at their targets on the first revenue tick).
    reach: { US: CONSUMER_MKT.reach.startUS, CN: CONSUMER_MKT.reach.startUS * CONSUMER_MKT.reach.row, ROW: CONSUMER_MKT.reach.startUS * CONSUMER_MKT.reach.startRow },
    paid: { US: {}, CN: {}, ROW: {} },
    youthRel,
    incidentR,
    autoHist: { US: [], CN: [], ROW: [] },
    uHist: [U_BASE.US],
    layoffs30: 0,
    sezDay: -1,
    humanoidProd: ROBOT.humanoid0,
    sezProd: 0,
    robotUS: ROBOT.usShare0,
    hl: {},
    chatShare: { US: {}, CN: {}, ROW: {} },
  };
  return {
    gdp0: 0,
    sectors,
    displacedPool: { US: 0, CN: 0, ROW: 0 },
    unemployment: { ...U_BASE },
    youthUnemployment: ECON.youthU0,
    control: initialControl(shareRow),
    infoShare: shareRow(),
    friendShare: 0.03, // ≈3% of adults [D, R16 N3a]
    techs,
    robots: { stockHWE: ROBOT.stock0, prodPerYear: ROBOT.conventional0, doublingYears: ROBOT.baseDoublingYears, sezOpen: false },
    macro: { US: macro(30000, G_BASE.US), CN: macro(19000, 0.045), ROW: macro(60000, 0.028) },
    aiIncomeShare: 0,
    shares,
    fx,
  };
}

/** Player transition fund + the US worker-relief law → Retrain (the fund: each $10B/yr +0.1; relief USGOV.reliefRetrain;
 *  cap +0.5; R16 §1A.2 step 9). */
export function retrainOf(s: GameStateV2): number {
  return Math.min(0.5, (0.1 * s.player.policies.transitionFund) / 10 + (lawsInForce(s).relief ? USGOV.reliefRetrain : 0));
}

/** One region's sector update. Returns US layoffs today. */
function updateRegion(s: GameStateV2, ctx: SystemCtx, r: RegionId, mix: WorldMix): number {
  const econ = ADOPTION;
  const dt = 1 / 365;
  const w = s.hidden.timeline;
  const row = s.world.sectors[r];
  const eff = worldTechEffects(s);
  const playerIdx = mix.providers.findIndex((p) => p.key === 'player');
  let layoffs = 0;
  let Dw = 0;
  let Ew = 0;
  for (const def of SECTORS) {
    const st = row[def.id];
    const m = mix.sec[r][def.id];
    st.F = m.F;
    st.K = m.K;
    const certShare = r === 'US' && playerIdx >= 0 && needsCert(def.id) ? certifiedBuyerShare(s, def.id, playerCustomerParts(m, playerIdx)) : 0;
    st.R = frictionOf(s, r, def, certShare);
    const { p, q, v } = bassOf(eff, def, r, st, m);
    if (st.v0 === undefined && v > 0.05) st.v0 = v;
    // MARKET-V4 "Demand": the share AI does is the stores' sum (moved today by the revenue system), A* the markets' targets.
    st.A = aiShareOf(st);
    st.Astar = m.Astar;
    // A2a: workers who use AI at work (Bass at the sector's p and q toward W*; slow disadoption above it).
    const Wstar = workerTarget(def, r, st.F);
    if (st.W < Wstar) st.W += (p + (q * st.W) / Math.max(1e-6, Wstar)) * (Wstar - st.W) * dt * econ.diffMult;
    else st.W -= 0.5 * (st.W - Wstar) * dt;
    st.W = clamp01(st.W);
    // Jobs read the share of the work AI does (design/MARKET-V4.md V5).
    const target = employmentTarget(def, r, st.E0, st.A, m.pCost);
    const dE = target - st.E;
    const attrition = (ECON.attritionPerMonth * 12 * dt) * st.E;
    if (-dE > attrition) layoffs += -dE - attrition;
    st.E = target;
    // Hiring adjusts with a lag (M4) [D]: postings follow what the newest model can do over ~HIRE_TAU years instead
    // of jumping on the release day.
    st.hireRate += (hireRateOf(s, def.id, st.F) - st.hireRate) * Math.min(1, dt / HIRE_TAU);
    st.binding = bindingOf(st.F, st.K, st.R, st.A, st.Astar);
    Dw += st.A * st.E0;
    Ew += st.E0;
    if (r === 'US') {
      const fx = s.world.fx;
      fx.youthRel[def.id] += ((st.hireRate - fx.youthRel[def.id]) * dt) / ECON.youthTau;
    }
  }

  // Displaced pool and unemployment.
  const W = s.world;
  const LF = laborForce(r);
  let physE = 0;
  let allE = 0;
  for (const def of SECTORS) {
    const E = row[def.id].E;
    allE += E;
    physE += E * (def.tasks.PHYS ?? 0);
  }
  const mismatch = 1 - 0.5 * (physE / Math.max(1, allE));
  // RD-P04b: the best public AGENCY domain G (OOM); v2's L 10 / 1.5 L gate through the one λ.
  const nuEff = econ.nu * (1 - levelGate(w, mix.bestPublic.AGENCY, 10, 1.5));
  const gAI = Math.max(0, W.macro[r].g - G_BASE[r]);
  const openJobs = 0.4 * (1 - 0.6 * (Dw / Math.max(1, Ew))) + 5 * nuEff * gAI;
  const retrain = r === 'US' ? retrainOf(s) : 0;
  const rRe = 2.0 * mismatch * (1 + retrain) * openJobs;
  const exit = 0.25 * (r === 'US' && lawsInForce(s).ubi ? USGOV.ubiExitMult : 1); // basic income: more of the displaced leave the labour force
  const pool0 = W.displacedPool[r];
  const pool = Math.max(0, pool0 + layoffs - pool0 * (rRe + exit) * dt);
  W.displacedPool[r] = pool;
  const U = U_BASE[r] + (100 * pool) / LF;
  const dU = U - W.unemployment[r];
  if (r === 'US') {
    if (Math.abs(dU) >= 0.002) ctx.cause('world.unemployment.US', dU, dU > 0 ? 'AI displacement' : 're-employment');
  }
  W.unemployment[r] = U;
  return r === 'US' ? layoffs : 0;
}

/** worldDaily (110, daily): the share of work AI does, the workers' Bass diffusion, jobs, control penetration, tech progress, robots, headlines. */
export const worldDailySystem: EngineSystem = {
  id: 'worldDaily', owner: 'WS5', cadence: 'daily', order: 110, system: 'world',
  run(s, ctx) {
    const W = s.world;
    const fx = W.fx;
    const dt = 1 / 365;

    // Incidents in the wild raise friction in the affected sectors (+0.05 each, decays over a year).
    for (const id of SECTOR_IDS) fx.incidentR[id] = Math.max(0, fx.incidentR[id] * (1 - dt));
    for (const inc of s.player.safety.incidents) {
      if (inc.day !== ctx.day || inc.severity < 3 || inc.exposure === 'internal') continue;
      const dep = s.player.deployments.find((d) => d.id === inc.deploymentId);
      const secs = dep?.certs?.length ? dep.certs.map((p) => p.sector) : topPlayerSectors(s, 3); // MK-11: a certified product's sectors
      for (const id of secs) fx.incidentR[id] = Math.min(0.5, fx.incidentR[id] + 0.05);
    }

    const mix = worldMix(s, ctx);
    let layoffs = 0;
    for (const r of REGIONS) layoffs += updateRegion(s, ctx, r, mix);
    fx.layoffs30 = fx.layoffs30 * (1 - 1 / 30) + layoffs;

    // Youth (22–25) unemployment, US.
    let yu = 0;
    for (const def of SECTORS) yu += (def.empPct / 100) * (1 - fx.youthRel[def.id]);
    W.youthUnemployment = ECON.youthU0 + 30 * yu;

    // US shares (lab keys) and INFO channel.
    const us = mix.sec.US;
    for (const id of SECTOR_IDS) {
      const row: Record<LabId, number> = {};
      mix.providers.forEach((p, i) => {
        if (us[id].share[i] > 0) row[p.key] = round4(us[id].share[i]);
      });
      W.shares[id] = row;
    }
    const cons = mix.consumer.US;
    const info: Record<LabId, number> = {};
    mix.providers.forEach((p, i) => {
      if (cons.share[i] > 0) info[p.key] = round4(cons.share[i]);
    });
    W.infoShare = info;

    // Consumer reach and AI-friend share (research/16 §2.1).
    // A2b: weekly reach per region, a Bass stock toward the target set by the best accessible model's coverage of
    // consumer chat (serving.ts reachTarget).
    const RC = CONSUMER_MKT.reach;
    for (const r of REGIONS) {
      const R = fx.reach[r];
      const star = reachTarget(r, mix.consumer[r].bestCover);
      if (R < star) fx.reach[r] = R + (RC.p + RC.q * R) * (star - R) * dt;
      else fx.reach[r] = R - RC.down * (R - star) * dt;
    }
    const friendStar = friendTarget(s.hidden.timeline, cons.socialG, fx.reach.US, lawsInForce(s).sb243 ? USGOV.companionFactor : 1);
    W.friendShare += (friendStar - W.friendShare) * 3 * dt;

    // The player transition fund is charged only by WS3's payroll system (finance ledger); its effects on workers
    // (Retrain) are computed here (research/16 §1A.3).

    updateControl(s, ctx, mix);
    advanceRobots(s, ctx);
    advanceTechs(s, ctx);
    fireHeadlines(s, ctx);
  },
};

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** Sectors where the player's share × size is largest (US). */
export function topPlayerSectors(s: GameStateV2, n: number): SectorId[] {
  return [...SECTOR_IDS]
    .sort((a, b) => (s.world.shares[b].player ?? 0) * s.world.sectors.US[b].A * s.world.sectors.US[b].E0 - (s.world.shares[a].player ?? 0) * s.world.sectors.US[a].A * s.world.sectors.US[a].E0)
    .slice(0, n);
}


export { remoteWorkAutomation, firmAdoption, youthExposedEmployment, automationShare } from './readouts';
export type { ControlDomainId, ControlState };
