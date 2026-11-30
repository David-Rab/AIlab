// MARKET-V4 "Serving" (designer, 2026-11-30): one queue, "a customer is a customer", and each buyer market keeps its own
// work. Guards: a seller short of serving compute serves every buyer in one order, by what it earns per H100e, so adding a
// model to a lineup or swapping in a better one never lowers what its compute earns the next day (the day-622 save lost
// $15B/yr previewing a big low-margin main model, because whole products were ranked by their average and every model of a
// product cut by the same fraction); and a change to one product never moves another market's work-hours (the same save:
// a better Enterprise model took work-hours from API, whose small-firm buyers cannot buy Enterprise). It does not guard
// any fitted number.
// And each market's AI work adopts level by level (MARKET-V4 "Demand", task L): a model that reaches harder work
// adds hours there only as buyers adopt it, and never moves the hours on the levels the market already does (the paper
// test C:/tmp/ladder/paper.mjs: one stock spread over every level the lineup covers lost $1.6B/yr the next day when compute
// was short and jumped overnight otherwise).
// Cases (no played game): Q1 the queue itself on constructed segments of the day-622 shape (cheap high-margin models, Chat,
// free users, and a big low-margin main model added at any size, on any pool); Q2–Q4 the day-400 fixture with the
// player's serving pool cut to a fraction of its buyers' need (a compute-short seller), edited by hand and read the next
// day (previewDeployments with years 0, worldMix: what the next tick computes); Q4's following days are the tick's own
// adoption step (adoption.ts stepCohorts) on one market, against adoptStep's path (a paper calculation).
// Cost: no sim; one fixture read, a handful of worldMix / revenueReadout calls and 240 adoption steps of one market,
// about 3 CPU-s. Tier: quick (and full).
//   Q1  the queue: rank order (no item gets compute while a higher-earning one is short; free users last), and adding the
//       big model's buyers to the day-622 shape never lowers the earnings at any size of it or of the pool
//   Q2  compute-short (day 400): adding a big low-margin model to Enterprise's lineup, or swapping in a better main model at
//       the same cost, never lowers the next-day earnings of the products' compute
//   Q3  a better Enterprise model leaves the small firms' market (API's buyers) unchanged: the player's and every seller's
//       work-hours there, in every sector and region
//   Q4  adding a model that reaches above every seller's (the market frontier), settled and mid-adoption: the next day every
//       market's AI work-hours and the hours on each of the seller's old models are unchanged, and none is on the new
//       levels; over the following days the new levels' work grows from zero at the adoption speed (adoptStep from 0 toward
//       their target)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { REGIONS, SECTORS } from '../../src/data/v2/sectors';
import { deserialize } from '../../src/engine/v2/core/save';
import { flopPerToken } from '../../src/engine/v2/departments/workfit';
import { BUYER_GROUP_IDS, worldMix } from '../../src/engine/v2/worldfx/mix';
import { previewDeployments, hypothetical, marketBase } from '../../src/engine/v2/worldfx/productView';
import { revenueReadout, serveQueue, servingPool, type QueueItem } from '../../src/engine/v2/worldfx/revenue';
import type { Deployment, GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { REGION_SCALE } from '../../src/data/v2/sectors';
import { adoptStep, bassOf, cohortPieces, stepCohorts } from '../../src/engine/v2/worldfx/adoption';
import { scaleAiWork, settleAiWork } from '../../src/engine/v2/worldfx/sectors';
import { worldTechEffects } from '../../src/engine/v2/worldfx/techEffects';
import { adoptionRoom } from '../../src/engine/v2/worldfx/use';
import { FIXTURE_DIR, check, finish } from './lib';

const f2 = (x: number) => x.toFixed(2);
const f4 = (x: number) => x.toFixed(4);
const earn = (items: readonly QueueItem[], pool: number) => serveQueue(items, pool).reduce((a, g, i) => a + (items[i].need > 0 ? (items[i].dem * g) / items[i].need : 0), 0);

// ───────────────────────── Q1 the queue ─────────────────────────
{
  // Rank order on a constructed list (needs H100e, demand $B/yr): every item gets all it needs before a lower-earning one
  // gets any (two within 1% share pro rata); free users (rank 0) only after every paying item.
  const items: QueueItem[] = [[50e3, 9], [120e3, 6], [80e3, 12], [40e3, 0], [200e3, 3], [60e3, 3.02]].map(([need, d]) => ({ need, dem: d, rank: (d * 1e9) / need }));
  const got = serveQueue(items, 230e3);
  const order = items.map((_, i) => i).sort((a, b) => items[b].rank - items[a].rank);
  let ok = Math.abs(got.reduce((a, b) => a + b, 0) - 230e3) < 1e-6;
  for (let x = 0; x < order.length; x++) for (let y = x + 1; y < order.length; y++) {
    const hi = order[x];
    const lo = order[y];
    if (items[lo].rank >= items[hi].rank * 0.99 && items[hi].rank > 0) continue; // within 1%: shared pro rata
    if (got[lo] > 1e-9 && got[hi] < items[hi].need - 1e-9) ok = false;
  }
  check(ok && got[3] === 0, 'Q1 the queue serves the most earning per H100e first: no item gets compute while a higher-earning one is short; free users last',
    items.map((x, i) => `$${Math.round(x.rank / 1e3)}K per H100e-year: ${Math.round(got[i] / 1e3)}k of ${x.need / 1e3}k`).join(', '));

  // The day-622 shape (C:/tmp/queue/paper.mjs, numbers from the save): Chat subscribers and free users, API's models,
  // Enterprise's cheap micro and nano, and buyers who came from full rivals (ordinary buyers of those models, at their
  // rank), on a 530,550 H100e pool. Adding the big low-margin main model (16.4K $ per H100e-year) moves part of the micro's
  // hours to it (the micro keeps the hours below its level, at a higher price, as in the save).
  const seg = (need: number, rank: number): QueueItem => ({ need, rank, dem: (need * rank) / 1e9 });
  const BEFORE = [seg(108_826, 49_190), seg(84_533, 0), seg(128_699, 64_960), seg(125_447, 57_900), seg(5_123, 173_880), seg(1_660_000, 57_000)];
  const after = (main: number) => [...BEFORE.slice(0, 3), seg(99_760, 81_988), BEFORE[4], BEFORE[5], ...(main > 0 ? [seg(main, 16_371)] : [])];
  const POOL = 530_550;
  const e0 = earn(BEFORE, POOL);
  const e1 = earn(after(2_205_128), POOL);
  let worstSize = Infinity;
  for (let m = 0; m <= 2_400_000; m += 50_000) worstSize = Math.min(worstSize, earn(after(m), POOL) - e0);
  let worstPool = Infinity;
  for (let p = 200_000; p <= 4_000_000; p += 50_000) worstPool = Math.min(worstPool, earn(after(2_205_128), p) - earn(BEFORE, p));
  check(e1 >= e0 && worstSize >= 0 && worstPool >= 0,
    'Q1 day-622 shape: adding a big low-margin main model to cheap high-margin models never lowers what the compute earns, at any size of the model or the pool',
    `$${f2(e0)}B → $${f2(e1)}B a year; worst change over the model's size ${f2(worstSize)}, over the pool ${f2(worstPool)} $B`);
}

// ───────────────────────── Q2–Q4 on the day-400 fixture ─────────────────────────
const D400 = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
D400.player.policies.upgradeToNewest = false;
const ent = D400.player.deployments.find((d) => d.channel === 'enterprise' && d.status !== 'withdrawn')!;
/** A copy of Enterprise's main model, `dG` OOM better in every domain and `k` × its serving FLOP per token. */
function model(s: GameStateV2, id: string, dG: number, k: number): string {
  const v0 = s.player.models.versions.find((v) => v.id === ent.versionId)!;
  const nv = structuredClone(v0) as ModelVersion & { domainDg?: Record<string, number> };
  nv.id = id;
  nv.name = id;
  nv.status = 'ready';
  nv.G += dG;
  nv.fpt *= k;
  nv.domainDg = { ...(nv.domainDg ?? {}) };
  for (const d of DOMAIN_IDS) nv.domainDg[d] = (nv.domainDg[d] ?? 0) + dG;
  s.player.models.versions.push(nv);
  return id;
}
// Compute-short: the products' serving share cut so the pool holds 40% of what their buyers need today.
const s = structuredClone(D400);
const big = model(s, 'VBIG', 0.4, 8);
const better = model(s, 'VBETTER', 0.3, 1);
const need0 = revenueReadout(s).deps.reduce((a, x) => a + x.needH100e, 0);
s.player.split.serving *= (0.4 * need0) / servingPool(s);
const edit = (c: Partial<Deployment>) => s.player.deployments.map((d) => (d.id === ent.id ? { ...d, ...c } : d));
{
  const base = marketBase(s);
  const lineup = ent.lineup ?? [];
  const cheap = lineup.filter((id) => {
    const v = s.player.models.versions.find((x) => x.id === id);
    return v && flopPerToken(s, v) < flopPerToken(s, s.player.models.versions.find((x) => x.id === ent.versionId)!);
  });
  const add = previewDeployments(s, edit({ lineup: [...lineup, big] }), ent.id, {}, base, 0);
  const swap = previewDeployments(s, edit({ versionId: better }), ent.id, {}, base, 0);
  const bigRow = add.after?.lineup?.find((r) => r.id === big);
  // The queue never cuts a better-earning buyer for the big model's (Q1), and the levels its cheaper models do keep their
  // hours (each level adopts on its own, Q4), so the big model's buyers' hours come on top.
  check(base.rd.total > 0 && servingPool(s) < 0.5 * need0 && cheap.length > 0 && !!bigRow && add.totalAfter >= add.totalBefore - 1e-9,
    'Q2 compute-short (day 400): adding a big low-margin model (+0.4 OOM, 8× the serving FLOP) to Enterprise\'s lineup of cheaper models never lowers the next-day earnings of the products\' compute',
    `${cheap.length} cheaper model(s) in the lineup; pool ${Math.round(servingPool(s))} of ${Math.round(need0)} H100e needed; revenue $${add.totalBefore.toFixed(6)}B → $${add.totalAfter.toFixed(6)}B a year; the big model's buyers need ${Math.round(bigRow?.need ?? 0)} H100e, get ${Math.round(bigRow?.servedH100e ?? 0)}`);
  check(swap.totalAfter >= swap.totalBefore - 1e-9,
    'Q2 compute-short (day 400): swapping in a better main model at the same serving cost never lowers the next-day earnings of the products\' compute',
    `revenue $${f4(swap.totalBefore)}B → $${f4(swap.totalAfter)}B a year`);
}
{
  // Q3: the small firms' market reads nothing of Enterprise (each market keeps its own work).
  const m0 = worldMix(s);
  const m1 = worldMix(hypothetical(s, edit({ versionId: better })));
  const pi = m0.providers.findIndex((p) => p.key === 'player');
  let cells = 0;
  let moved = 0;
  let large = 0;
  let small = 0;
  for (const r of REGIONS) for (const def of SECTORS) {
    const a = m0.sec[r][def.id].mk;
    const b = m1.sec[r][def.id].mk;
    if (a.small) {
      cells++;
      small += a.small.work[pi];
      a.small.work.forEach((x, i) => {
        if (Math.abs(x - (b.small?.work[i] ?? NaN)) > 1e-9 * Math.max(1, x)) moved++;
      });
    }
    for (const g of BUYER_GROUP_IDS) if (g === 'large') large += (b[g]?.work[pi] ?? 0) - (a[g]?.work[pi] ?? 0);
  }
  check(cells > 0 && small > 0 && moved === 0 && large > 0,
    'Q3 a better Enterprise model (+0.3 OOM, same cost) leaves the small firms\' market unchanged: every seller\'s work-hours there, in every sector and region, the next day',
    `${cells} small-firm markets, API's work ${(small / 1e9).toFixed(2)}B work-hours a year; ${moved} seller-markets moved; Enterprise's large-firm work +${(large / 1e9).toFixed(2)}B`);
}

{
  // Q4: each level adopts on its own. A copy of Enterprise's main model 1.5 OOM better at 8× the serving FLOP reaches above
  // every seller in US Software's large-firm market (the market frontier rises); the base is the fixture's market with every
  // market's AI work at its targets level by level (settled) or at half of them (mid-adoption).
  const sq = structuredClone(s);
  const top = model(sq, 'VTOP', 1.5, 8);
  const m0 = worldMix(sq);
  const pi = m0.providers.findIndex((p) => p.key === 'player');
  const lineup = ent.lineup ?? [];
  for (const [tag, k] of [['settled', 1], ['mid-adoption', 0.5]] as const) {
    const s0 = structuredClone(sq);
    for (const r of REGIONS) for (const def of SECTORS) {
      settleAiWork(s0.world.sectors[r][def.id], r, m0.sec[r][def.id]);
      if (k < 1) scaleAiWork(def, r, s0.world.sectors[r][def.id], k);
    }
    const s1 = hypothetical(s0, s0.player.deployments.map((d) => (d.id === ent.id ? { ...d, lineup: [...lineup, top] } : d)));
    const a = worldMix(s0);
    const b = worldMix(s1);
    // The next day: every market's AI work-hours, and the hours on each of Enterprise's old models in its markets.
    let markets = 0;
    let moved = 0;
    let oldMoved = 0;
    let oldH = 0;
    const tot = (w: readonly number[]) => w.reduce((u, v) => u + v, 0);
    for (const r of REGIONS) for (const def of SECTORS) for (const g of BUYER_GROUP_IDS) {
      const x = a.sec[r][def.id].mk[g];
      const y = b.sec[r][def.id].mk[g];
      if (!x || !y) continue;
      markets++;
      if (Math.abs(tot(y.work) - tot(x.work)) > 1e-9 * Math.max(1, tot(x.work))) moved++;
      if (x.dep !== ent.id) continue;
      x.depTierW.forEach((w, j) => {
        oldH += x.work[pi] * w;
        if (Math.abs(y.work[pi] * y.depTierW[j] - x.work[pi] * w) > 1e-9 * Math.max(1, x.work[pi])) oldMoved++;
      });
    }
    // The following days in US Software's large-firm market: the tick's own step, read on the levels above the old frontier
    // (one band: the new model alone reaches them), against adoptStep's path from 0 toward that band's target.
    const st = s1.world.sectors.US.SOFT;
    const x = b.sec.US.SOFT.mk.large!;
    const oldF = a.sec.US.SOFT.mk.large!.lv.top.at(-1)!;
    const lv = x.lv;
    const room = adoptionRoom(st.R, REGION_SCALE.US.adopt);
    const { p, q } = bassOf(worldTechEffects(s1), SECTORS.find((d) => d.id === 'SOFT')!, 'US', st, x);
    const star = room * lv.cover[lv.cover.length - 1];
    let co = st.cohorts.large;
    let paper = 0;
    let worst = 0;
    let neverFalls = true;
    let prev = -1;
    const at: number[] = [];
    for (let d = 0; d <= 120; d++) {
      let w = 0;
      let mass = 0;
      for (const pc of cohortPieces(co, lv, room)) if (pc.lo >= oldF) {
        w += pc.a * pc.mass;
        mass += pc.mass;
      }
      const aNew = mass > 0 ? w / mass : NaN;
      worst = Math.max(worst, Math.abs(aNew - paper));
      if (d > 0 && !(aNew >= prev)) neverFalls = false;
      prev = aNew;
      if (d === 1 || d === 30 || d === 120) at.push(aNew / star);
      co = stepCohorts(co, lv, room, p, q, 1 / 365);
      paper = adoptStep(paper, star, p, q, 1 / 365);
    }
    check(markets > 0 && moved === 0 && oldH > 0 && oldMoved === 0 && lv.top.at(-1)! > oldF && star > 0 && worst < 1e-12 && neverFalls && at[0] > 0,
      `Q4 ${tag} (day 400): a model reaching above every seller leaves every market's AI work-hours and the hours on the seller's old models unchanged the next day; the new levels' work grows from zero at the adoption speed (adoptStep from 0 toward their target)`,
      `${markets} markets, ${moved} moved; Enterprise's old models ${(oldH / 1e9).toFixed(3)}B work-hours, ${oldMoved} moved; frontier ${oldF.toFixed(2)} → ${lv.top.at(-1)!.toFixed(2)} OOM; new levels at ${at.map((v) => `${(v * 100).toFixed(1)}%`).join(' / ')} of their target after 1 / 30 / 120 days (paper path within ${worst.toExponential(1)})`);
  }
}

finish('queueRules');
