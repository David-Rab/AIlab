// Derived world readouts (selectors for the UI, other workstreams and tests). Owner: WS5.
// Pure functions of world state; no truth fields (safe for the UI). Hours in two units (design/MARKET-V4.md V1):
// person-hours of use and work-hours (worldfx/use.ts).
import { ECON, REGIONS, SECTORS } from '../../../data/v2/sectors';
import type { GameStateV2, Money, RegionId } from '../types';
import { sectorHoursOf } from './use';
import { CONSUMER_MKT } from '../../../data/v2/serving';
import { BUYER_GROUP_IDS, worldMix, type WorldMix } from './mix';
import { consumerSpend, consumerUsers, regionSubscribers, sectorSpendParts } from './revenue';
import { billedTokensPerWorkHour, chatGrowth, lineupVersions, reachTarget, tokEff, tokenGrowth } from './serving';
import { versionById } from '../models/labs';

/** Share of the work-hours of US remote-work (pure cognitive) sectors AI does (AI 2027 Oct 2027: 25% of remote-work
 *  jobs). */
export function remoteWorkAutomation(s: GameStateV2): number {
  let a = 0;
  let e = 0;
  for (const def of SECTORS) {
    if (!def.remote) continue;
    const st = s.world.sectors.US[def.id];
    a += st.A * st.E0;
    e += st.E0;
  }
  return e ? a / e : 0;
}

/** US firm AI adoption (Census BTOS analogue): employment-weighted 1 − exp(−k·A), A the share of the sector's
 *  work-hours AI does (not the workers' use W: BTOS counts firms, ≈18–20% in 2026, vs ≈40% of workers, research/22 §1). */
export function firmAdoption(s: GameStateV2): number {
  let a = 0;
  let e = 0;
  for (const def of SECTORS) {
    const st = s.world.sectors.US[def.id];
    a += (1 - Math.exp(-ECON.firmK * st.A)) * st.E0;
    e += st.E0;
  }
  return a / e;
}

/** A2a, employment-weighted over a region's sectors: `use` the person-hours of AI use as a share of all work-hours (US:
 *  the RPS "hours with AI assistance", research/22 §1: 4.1% Q3 2024, 6.3% Q2 2026), `workers` the share of workers
 *  who use AI at work (RPS 39–41% in 2026), `ai` the share of the work-hours AI does (RPS "hours saved" 2.2% in 2026)
 *  and `perUse` the AI work-hours per person-hour of use (a readout; RPS 0.35 saved per hour of use). Firm
 *  adoption above stays a separate (firm-weighted) quantity. */
export function workUse(s: GameStateV2, r: RegionId = 'US'): { use: number; workers: number; ai: number; perUse: number } {
  let p = 0;
  let w = 0;
  let ai = 0;
  let h0 = 0;
  let e = 0;
  for (const def of SECTORS) {
    const st = s.world.sectors[r][def.id];
    const h = sectorHoursOf(st, def.id);
    p += h.person;
    ai += h.ai;
    h0 += h.H0;
    w += st.W * st.E0;
    e += st.E0;
  }
  return { use: h0 > 0 ? p / h0 : 0, workers: e > 0 ? w / e : 0, ai: h0 > 0 ? ai / h0 : 0, perUse: p > 0 ? ai / p : 0 };
}
export interface ConsumerRegionRead {
  /** Weekly reach (share of online adults using an AI chat app) and the target it moves toward. */
  reach: number; reachTarget: number;
  /** Weekly users and subscribers, all providers; paid share = subscribers ÷ users; the going (users' share-weighted)
   *  subscription price ($/month, plans at or below the willingness to pay) and consumer spend ($B/yr). */
  users: number; subs: number; paidShare: number; going: number; spend: number;
  /** The player's users (its customer stock), its paid share (stock) and that share's target; 0 without a Chat product. */
  playerUsers: number; playerPaid: number; playerPaidTarget: number;
}
/** A2b: consumer chat by region (US and ROW; CN is served at home), and the world totals. Messages per day and their
 *  non-work share are the measured averages (research/22 §2), not simulated. */
export function consumerUse(s: GameStateV2, mix: WorldMix = worldMix(s)): { regions: Record<'US' | 'ROW', ConsumerRegionRead>; users: number; subs: number; spend: number; messagesPerDay: number; nonWorkShare: number } {
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const one = (r: 'US' | 'ROW'): ConsumerRegionRead => {
    const cm = mix.consumer[r];
    const users = consumerUsers(s, r);
    const subs = regionSubscribers(s, mix, r);
    return {
      reach: s.world.fx.reach[r], reachTarget: reachTarget(r, cm.bestCover), users, subs, paidShare: users > 0 ? subs / users : 0, going: cm.going,
      spend: consumerSpend(s, mix, r),
      playerUsers: pi >= 0 ? users * cm.share[pi] : 0, playerPaid: pi >= 0 ? cm.paid[pi] : 0, playerPaidTarget: pi >= 0 ? cm.paidTarget[pi] : 0,
    };
  };
  const regions = { US: one('US'), ROW: one('ROW') };
  const users = regions.US.users + regions.ROW.users;
  return {
    regions, users, subs: regions.US.subs + regions.ROW.subs, spend: regions.US.spend + regions.ROW.spend,
    messagesPerDay: users * CONSUMER_MKT.messagesPerDay, nonWorkShare: CONSUMER_MKT.nonWorkShare,
  };
}

export interface BillingRead {
  /** Person-hours of use a year (P); AI work-hours a year (A·H0) [work-hours]. */
  person: number; ai: number;
  /** The workers who use AI (W·E). */
  workers: number;
  /** Business spend on AI work-hours ($B/yr, all providers). */
  spendWork: Money;
  /** Billed tokens a day of the AI work-hours (cache reads, uncached input, output × τ: BUSINESS_TOKENS). The rest of
   *  the workers' use runs on consumer apps (counted there). */
  tokWork: number;
}
/** What business pays for work and what it costs in tokens, by region and in the world; consumer tokens a day (paying and
 *  free users, A2b budgets). Reported for the World panel (B3) and the serving tests. */
export function workBilling(s: GameStateV2, mix: WorldMix = worldMix(s)): { regions: Record<RegionId, BillingRead>; world: BillingRead; consumerTokens: number } {
  const pi = mix.providers.findIndex((p) => p.key === 'player');
  const z = (): BillingRead => ({ person: 0, ai: 0, workers: 0, spendWork: 0, tokWork: 0 });
  const regions = { US: z(), CN: z(), ROW: z() } as Record<RegionId, BillingRead>;
  const world = z();
  // MKT (D10's open readout item): the tokens a day count the reasoning tokens of the models bought, τ on the output
  // tokens (tokEff, as the offers' serving cost does), not the 2025 profiles: per provider its model's τ (the player: per
  // market the product sold there, blended over its lineup by the hours its buyers take on it; students reason like their
  // teacher); work tokens by each provider's AI work-hours.
  const tauRival = mix.providers.map((p) => tokEff(p.model));
  const depTau = (id: string | undefined, w?: readonly number[]) => {
    const d = id ? s.player.deployments.find((x) => x.id === id) : undefined;
    const t = tokEff(d ? versionById(s, d.versionId) : undefined);
    if (!d || !w || w.length < 2) return t;
    // RD-P01a: blended over the product's lineup (main model, then its real entries) by its buyers' hours on each.
    const vs = lineupVersions(s, d);
    let tau = (w[0] ?? 0) * t;
    for (let k = 1; k < w.length; k++) tau += (w[k] ?? 0) * tokEff(vs[k - 1]);
    return tau;
  };
  const outW = (tk: { input: number; output: number }, tau: number) => tk.input + tk.output * tau;
  const growth = tokenGrowth(s);
  for (const r of REGIONS) {
    const x = regions[r];
    for (const def of SECTORS) {
      const st = s.world.sectors[r][def.id];
      const h = sectorHoursOf(st, def.id);
      const p = sectorSpendParts(mix, r, def.id);
      const m = mix.sec[r][def.id];
      let tokW = 0;
      for (let i = 0; i < m.share.length; i++) {
        if (i !== pi) {
          if (m.share[i]) tokW += m.work[i] * billedTokensPerWorkHour(growth, tauRival[i]);
          continue;
        }
        // The player: per market, its product sold there by its buyers' hours on each model of the lineup.
        for (const g of BUYER_GROUP_IDS) {
          const x = m.mk[g];
          if (x?.dep && x.work[i] > 0) tokW += x.work[i] * billedTokensPerWorkHour(growth, depTau(x.dep, x.depTierW));
        }
      }
      x.person += h.person;
      x.ai += h.ai;
      x.workers += st.W * st.E;
      x.spendWork += p.spend;
      x.tokWork += tokW / 365;
    }
    for (const k of Object.keys(world) as (keyof BillingRead)[]) world[k] += x[k];
  }
  let consumerTokens = 0;
  const P = CONSUMER_MKT.perDay;
  const cgrowth = chatGrowth(s);
  for (const r of REGIONS) {
    const cm = mix.consumer[r];
    const u = consumerUsers(s, r);
    for (let i = 0; i < cm.share.length; i++) {
      const tau = i === pi ? depTau(cm.playerDep) : tauRival[i];
      // Served tokens: the profile grown with the frontier (chatGrowth), the use above the allowance not served.
      consumerTokens += cm.share[i] * u * cgrowth * (cm.paid[i] * (1 - cm.atLimit[i]) * outW(P.paid, tau) + (1 - cm.paid[i]) * (1 - cm.freeAtLimit[i]) * outW(P.free, tau));
    }
  }
  return { regions, world, consumerTokens };
}

/** Employment of 22–25-year-olds in the most exposed jobs vs counterfactual (Canaries; 1 = no effect). */
export function youthExposedEmployment(s: GameStateV2): number {
  let a = 0;
  let e = 0;
  for (const def of SECTORS) {
    if (!def.youthExposed) continue;
    a += s.world.fx.youthRel[def.id] * def.empPct;
    e += def.empPct;
  }
  return a / e;
}

/** Economy-wide value-weighted automation Σ v_s·A_s: the wage-weighted share of the work-hours AI does. GATE explosive
 *  threshold 0.5 (R16 §4.3). */
export function automationShare(s: GameStateV2, r: RegionId = 'US'): number {
  let a = 0;
  let v = 0;
  for (const def of SECTORS) {
    const w = def.empPct * def.wage;
    a += w * s.world.sectors[r][def.id].A;
    v += w;
  }
  return a / v;
}

/** Weight of each defensive technology's impact ramp in the defence index [D]: a fully ramped countermeasure removes
 *  most, not all, of the civilisation-scale tail. */
export const DEFENCE_TECHS: Record<'bio' | 'cyber', [string, number][]> = {
  bio: [['W06', 0.6]], // new antibiotics and antivirals (medical countermeasures)
  cyber: [['W24', 0.6]], // autonomous cyber defense (find and patch zero-days at scale)
};

/** Defence index 0..1 against misuse catastrophes (R16 §3.1: misuse P = Exposure × (1 − Defense) × intent), from the
 *  ramps of the defensive world technologies; for one risk, or the mean over bio and cyber. Used by WS4's
 *  catastrophe check (§5.1 #4). */
export function defenceIndex(s: GameStateV2, risk?: 'bio' | 'cyber'): number {
  const of = (k: 'bio' | 'cyber') => DEFENCE_TECHS[k].reduce((a, [id, w]) => a + w * (s.world.techs[id]?.ramp ?? 0), 0);
  const d = risk ? of(risk) : (of('bio') + of('cyber')) / 2;
  return d < 0 ? 0 : d > 1 ? 1 : d;
}

/** US unemployment change over the last 12 months (pp), from the monthly history. */
export function unemploymentChange12m(s: GameStateV2): number {
  const h = s.world.fx.uHist;
  return h.length ? s.world.unemployment.US - h[0] : 0;
}
