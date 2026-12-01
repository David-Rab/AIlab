// MARKET-V4 "Serving" (designer, 2026-11-30): one queue, "a customer is a customer", and each buyer market keeps its own
// work. Guards: a seller short of serving compute serves every buyer in one order, by what it earns per H100e, so adding a
// model to a lineup or swapping in a better one never lowers what its compute earns the next day (the day-622 save lost
// $15B/yr previewing a big low-margin main model, because whole products were ranked by their average and every model of a
// product cut by the same fraction); and a change to one product never moves another market's work-hours (the same save:
// a better Enterprise model took work-hours from API, whose small-firm buyers cannot buy Enterprise). It does not guard
// any fitted number.
// And the store (MARKET-V4 "Demand", task S: one store per market × seller × tier, moving toward its daily target at one
// speed, the lab routing its own work when its lineup changes): a model that reaches harder work adds hours there only as
// buyers adopt it and never moves the hours its old models do; a removed model's work moves at once to the tier now serving
// its levels; a rival's release or a better model moves work gradually; and the market's AI work stays within the work
// there is while buyers move (the paper check C:/tmp/store/paper.mjs, ported).
// Cases (no played game): Q1 the queue itself on constructed segments of the day-622 shape (cheap high-margin models, Chat,
// free users, and a big low-margin main model added at any size, on any pool); Q2–Q8 the day-400 fixture with the
// player's serving pool cut to a fraction of its buyers' need (a compute-short seller), edited by hand and read the next
// day (previewDeployments with years 0, worldMix: what the next tick computes); the following days are the store's own step
// (one advanceStocks, then movedStores with the targets held, closed form), against the paper path T × (1 − (1 − k)^d).
// Cost: no sim; one fixture read and about 40 worldMix / revenueReadout calls, about 6 CPU-s. Tier: quick (and full).
//   Q1  the queue: rank order (no item gets compute while a higher-earning one is short; free users last), and adding the
//       big model's buyers to the day-622 shape never lowers the earnings at any size of it or of the pool
//   Q2  compute-short (day 400): adding a big low-margin model to Enterprise's lineup, or swapping in a better main model at
//       the same cost, never lowers the next-day earnings of the products' compute
//   Q3  a better Enterprise model leaves the small firms' market (API's buyers) unchanged: the player's and every seller's
//       work-hours and targets there, in every sector and region (Enterprise's own targets rise)
//   Q4  adding a model that reaches above every seller's, settled and mid-adoption: the next day every market's AI
//       work-hours and the hours on each of the seller's old models are unchanged, and none is on the new model; over the
//       following days its work grows from zero at the store's speed
//   Q5  a rival's release takes the player's work gradually (none the next day)
//   Q6  removing a model moves its work at once to the tier now serving its levels, none lost
//   Q7  in a switch (the rival's release), Σ W ≤ the work there is and never above the larger of its old sum and Σ T
//   Q8  a better main model's gain is gradual (no overnight jump)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMAIN_IDS } from '../../src/data/v2/calibration';
import { REGIONS, SECTORS } from '../../src/data/v2/sectors';
import { deserialize } from '../../src/engine/v2/core/save';
import { flopPerToken } from '../../src/engine/v2/departments/workfit';
import { BUYER_GROUP_IDS, advanceStocks, movedStores, worldMix, type MarketMix } from '../../src/engine/v2/worldfx/mix';
import { previewDeployments, hypothetical, marketBase } from '../../src/engine/v2/worldfx/productView';
import { revenueReadout, serveQueue, servingPool, type QueueItem } from '../../src/engine/v2/worldfx/revenue';
import type { Deployment, GameStateV2, ModelVersion, SectorId } from '../../src/engine/v2/types';
import { REGION_SCALE } from '../../src/data/v2/sectors';
import { WORK_STEP } from '../../src/engine/v2/worldfx/adoption';
import { levelMass } from '../../src/engine/v2/worldfx/levels';
import { scaleAiWork, settleAiWork } from '../../src/engine/v2/worldfx/sectors';
import { setNpcModel } from '../../src/engine/v2/npc/lab';
import { adoptionRoom, humanHoursOf } from '../../src/engine/v2/worldfx/use';
import { FIXTURE_DIR, check, finish, pushVersionCopy } from './lib';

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
  pushVersionCopy(s, nv, v0.id);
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
  // Q3: the small firms' market reads nothing of Enterprise (each market keeps its own work). Since the store (task S) a
  // better model moves no work overnight (its buyers move toward it at TAU_WORK), so the edit shows in Enterprise's targets:
  // they rise, while every seller's work-hours and targets in the small firms' market stay.
  const m0 = worldMix(s);
  const m1 = worldMix(hypothetical(s, edit({ versionId: better })));
  const pi = m0.providers.findIndex((p) => p.key === 'player');
  let cells = 0;
  let moved = 0;
  let large = 0;
  let small = 0;
  const near = (x: number, y: number | undefined) => Math.abs(x - (y ?? NaN)) <= 1e-9 * Math.max(1, Math.abs(x));
  for (const r of REGIONS) for (const def of SECTORS) {
    const a = m0.sec[r][def.id].mk;
    const b = m1.sec[r][def.id].mk;
    if (a.small) {
      cells++;
      small += a.small.work[pi];
      a.small.work.forEach((x, i) => {
        if (!near(x, b.small?.work[i]) || !near(a.small!.term[i], b.small?.term[i])) moved++;
      });
    }
    if (a.large && b.large) large += (b.large.term[pi] - a.large.term[pi]) * a.large.w * m0.sec[r][def.id].H0;
  }
  check(cells > 0 && small > 0 && moved === 0 && large > 0,
    "Q3 a better Enterprise model (+0.3 OOM, same cost) leaves the small firms' market unchanged: every seller's work-hours and targets there, in every sector and region, the next day",
    `${cells} small-firm markets, API's work ${(small / 1e9).toFixed(2)}B work-hours a year; ${moved} seller-markets moved; Enterprise's large-firm target +${(large / 1e9).toFixed(2)}B work-hours a year`);
}

// ───────────────────────── Q4–Q8 the store (task S) ─────────────────────────
// The base: the compute-short day-400 state with every market's store at its targets (settled) or at half of them
// (mid-adoption). "After d days" with the targets held is the tick's own step applied d times, in closed form: movedStores
// with the fraction 1 − (1 − k)^d (k = WORK_STEP), exact for one linear speed.
const after = (d: number) => 1 - Math.pow(1 - WORK_STEP, d);
const tot = (w: readonly number[]) => w.reduce((u, v) => u + v, 0);
/** A copy of `s0` with every market's store at k × its targets on the market `m0`. */
function storesAt(s0: GameStateV2, k: number): GameStateV2 {
  const x = structuredClone(s0);
  settleAiWork(x, worldMix(x));
  if (k < 1) for (const r of REGIONS) for (const def of SECTORS) scaleAiWork(x.world.sectors[r][def.id], k);
  return x;
}
/** The player's AI work-hours in every market of a sector × region (Σ over the markets) on the mix `m`, and over all cells. */
const playerWork = (m: ReturnType<typeof worldMix>, pi: number) => {
  let h = 0;
  for (const r of REGIONS) for (const def of SECTORS) h += m.sec[r][def.id].work[pi] ?? 0;
  return h;
};
/** Provider i's work-hours by tier key in one market of a sector (`sid`) on the mix `m`. */
function byKey(m: ReturnType<typeof worldMix>, sid: SectorId, x: MarketMix, i: number): Map<string, number> {
  const keys = m.going[sid].key[i];
  return new Map(x.tierWork[i].map((w, k) => [keys[k], w]));
}
/** Every market's store moved `d` days toward the targets of `m` (held), as a state the mix reads. */
function stepped(s0: GameStateV2, m: ReturnType<typeof worldMix>, d: number): GameStateV2 {
  const x = structuredClone(s0);
  const work = movedStores(m, undefined, after(d));
  for (const r of REGIONS) for (const def of SECTORS) x.world.sectors[r][def.id].work = work[r][def.id];
  return x;
}

{
  // Q4: a copy of Enterprise's main model 1.5 OOM better at 8× the serving FLOP reaches above every seller in US Software's
  // large-firm market; it is added to Enterprise's lineup.
  const sq = structuredClone(s);
  const top = model(sq, 'VTOP', 1.5, 8);
  const lineup = ent.lineup ?? [];
  for (const [tag, k] of [['settled', 1], ['mid-adoption', 0.5]] as const) {
    const s0 = storesAt(sq, k);
    const s1 = hypothetical(s0, s0.player.deployments.map((d) => (d.id === ent.id ? { ...d, lineup: [...lineup, top] } : d)));
    const a = worldMix(s0);
    const b = worldMix(s1);
    const pi = a.providers.findIndex((p) => p.key === 'player');
    // The next day: every market's AI work-hours, and the hours on each of Enterprise's old models in its markets.
    let markets = 0;
    let moved = 0;
    let oldMoved = 0;
    let oldH = 0;
    let newH = 0;
    for (const r of REGIONS) for (const def of SECTORS) for (const g of BUYER_GROUP_IDS) {
      const x = a.sec[r][def.id].mk[g];
      const y = b.sec[r][def.id].mk[g];
      if (!x || !y) continue;
      markets++;
      if (Math.abs(tot(y.work) - tot(x.work)) > 1e-9 * Math.max(1, tot(x.work))) moved++;
      if (x.dep !== ent.id) continue;
      const yk = byKey(b, def.id, y, pi);
      for (const [key, w] of byKey(a, def.id, x, pi)) {
        oldH += w;
        if (Math.abs((yk.get(key) ?? NaN) - w) > 1e-9 * Math.max(1, w)) oldMoved++;
      }
      newH += yk.get(`${ent.id}|${top}`) ?? NaN;
    }
    // The following days in US Software's large-firm market: the new model's work after one tick of the store
    // (advanceStocks), and after 30 / 120 days, against the paper path T × (1 − (1 − k)^d) from 0 toward its target.
    const x = b.sec.US.SOFT.mk.large!;
    const kTop = b.going.SOFT.key[pi].indexOf(`${ent.id}|${top}`);
    const T = x.target[pi] * x.perShare[pi][kTop];
    const s2 = structuredClone(s1);
    advanceStocks(s2, b, 1 / 365);
    const day1 = worldMix(s2).sec.US.SOFT.mk.large!.tierWork[pi][kTop];
    const at = [1, 30, 120].map((d) => worldMix(stepped(s1, b, d)).sec.US.SOFT.mk.large!.tierWork[pi][kTop]);
    const paper = [1, 30, 120].map((d) => T * after(d));
    const worst = Math.max(...at.map((v, i) => Math.abs(v - paper[i]) / Math.max(1e-9, paper[i])), Math.abs(day1 - paper[0]) / Math.max(1e-9, paper[0]));
    check(markets > 0 && moved === 0 && oldH > 0 && oldMoved === 0 && newH === 0 && T > 0 && worst < 1e-9 && at[0] < at[1] && at[1] < at[2] && at[2] < T,
      `Q4 ${tag} (day 400): a model reaching above every seller leaves every market's AI work-hours and the hours on the seller's old models unchanged the next day; the new model's work grows from zero at the store's speed (T × (1 − (1 − k)^d))`,
      `${markets} markets, ${moved} moved; Enterprise's old models ${(oldH / 1e9).toFixed(3)}B work-hours, ${oldMoved} moved; the new model's work at ${at.map((v) => `${((v / T) * 100).toFixed(1)}%`).join(' / ')} of its target after 1 / 30 / 120 days (paper path within ${worst.toExponential(1)})`);
  }
}

{
  // Q5 + Q7: a rival's release (its public model replaced by one 0.6 OOM better, a new model id) on the settled base. The
  // next day nobody's work moves (the rival routes its old model's work onto the new one); over the following year the
  // player's work falls toward its lower target, gradually. And in every market, at every day, the AI work stays within the
  // work there is: Σ W ≤ the market's work-hours × room on the levels some seller can do (the gate ≤ 1), and never above the
  // larger of its sum at the switch and the targets' sum (one linear speed: no double counting while buyers move).
  const s0 = storesAt(s, 1);
  const m0 = worldMix(s0);
  const pi = m0.providers.findIndex((p) => p.key === 'player');
  const rel = structuredClone(s0);
  const lab = rel.rivals.filter((r) => r.core.status === 'active' && r.publicModel).sort((x, y) => y.publicModel!.G - x.publicModel!.G)[0];
  const nm = structuredClone(lab.publicModel!);
  nm.id = `${nm.id}-REL`;
  setNpcModel(rel, nm, nm.G + 0.6);
  lab.publicModel = nm;
  const m1 = worldMix(rel);
  const ri = m1.providers.findIndex((p) => p.key === lab.core.id);
  const w0 = playerWork(m0, pi);
  const w1 = playerWork(m1, pi);
  const rival0 = tot(REGIONS.flatMap((r) => SECTORS.map((def) => m0.sec[r][def.id].work[ri] ?? 0)));
  const rival1 = tot(REGIONS.flatMap((r) => SECTORS.map((def) => m1.sec[r][def.id].work[ri] ?? 0)));
  const keep = (d: number) => playerWork(worldMix(stepped(s0, m0, d)), pi);
  const yr = (d: number) => playerWork(worldMix(stepped(rel, m1, d)), pi);
  const p30 = yr(30);
  const p365 = yr(365);
  check(Math.abs(w1 - w0) <= 1e-9 * w0 && Math.abs(rival1 - rival0) <= 1e-9 * rival0 && p30 < w0 && p365 < p30 && p365 < keep(365) && (w0 - p30) < 0.5 * (w0 - p365),
    `Q5 (day 400, settled): a rival's release (${lab.core.name}, +0.6 OOM) takes the player's work gradually: none the next day, part within a month, more over the year`,
    `player's work ${(w0 / 1e9).toFixed(3)}B → next day ${(w1 / 1e9).toFixed(3)}B → day 30 ${(p30 / 1e9).toFixed(3)}B → day 365 ${(p365 / 1e9).toFixed(3)}B (without the release ${(keep(365) / 1e9).toFixed(3)}B); the rival's work next day ${(rival0 / 1e9).toFixed(3)}B → ${(rival1 / 1e9).toFixed(3)}B`);
  let markets = 0;
  let over = 0;
  let worst = 0;
  const days = [0, 1, 30, 120, 365];
  const reads = days.map((d) => worldMix(stepped(rel, m1, d)));
  for (const r of REGIONS) for (const def of SECTORS) for (const g of BUYER_GROUP_IDS) {
    const x = m1.sec[r][def.id].mk[g];
    if (!x) continue;
    const st = rel.world.sectors[r][def.id];
    const room = adoptionRoom(st.R, REGION_SCALE[r].adopt);
    const physW = def.tasks.PHYS ?? 0;
    let topL = -Infinity;
    for (const stp of x.stairs) if (stp?.length) topL = Math.max(topL, stp[stp.length - 1].L);
    const there = x.w * humanHoursOf(st) * room * ((1 - physW) * levelMass(-Infinity, topL) + physW);
    const sumT = tot(x.perShare.map((row, i) => x.target[i] * tot(row)));
    const cap = Math.max(tot(x.work), sumT);
    markets++;
    for (const m of reads) {
      const W = tot(m.sec[r][def.id].mk[g]!.work);
      worst = Math.max(worst, there > 0 ? W / there : 0);
      if (W > there * (1 + 1e-9) || W > cap * (1 + 1e-9) || sumT > there * (1 + 1e-9)) over++;
    }
  }
  check(markets > 0 && over === 0,
    'Q7 a rival\'s release (day 400, settled): in every market at days 0 / 1 / 30 / 120 / 365, Σ W ≤ the work there is (work-hours × room on the levels some seller can do) and ≤ the larger of Σ W at the switch and Σ T',
    `${markets} markets × ${days.length} days, ${over} over; the largest Σ W is ${(worst * 100).toFixed(1)}% of the work there is`);
}

{
  // Q6: removing a model reroutes its work at once to the seller's tier now serving those levels, none lost or doubled:
  // Enterprise's cheapest lineup model removed on the settled base, read the next day.
  const s0 = storesAt(s, 1);
  const lineup = ent.lineup ?? [];
  const fpt = (id: string) => flopPerToken(s0, s0.player.models.versions.find((v) => v.id === id)!);
  const cheapest = [...lineup].sort((x, y) => fpt(x) - fpt(y))[0];
  const s1 = hypothetical(s0, s0.player.deployments.map((d) => (d.id === ent.id ? { ...d, lineup: lineup.filter((id) => id !== cheapest) } : d)));
  const a = worldMix(s0);
  const b = worldMix(s1);
  const pi = a.providers.findIndex((p) => p.key === 'player');
  let markets = 0;
  let bad = 0;
  let movedH = 0;
  for (const r of REGIONS) for (const def of SECTORS) {
    const x = a.sec[r][def.id].mk.large;
    const y = b.sec[r][def.id].mk.large;
    if (!x || !y || x.dep !== ent.id) continue;
    // The removed model's hours before; none after, and the product's hours unchanged.
    markets++;
    movedH += byKey(a, def.id, x, pi).get(`${ent.id}|${cheapest}`) ?? 0;
    if (byKey(b, def.id, y, pi).has(`${ent.id}|${cheapest}`) || Math.abs(y.work[pi] - x.work[pi]) > 1e-9 * Math.max(1, x.work[pi])) bad++;
  }
  check(!!cheapest && markets > 0 && bad === 0 && movedH > 0,
    'Q6 removing a model (Enterprise\'s cheapest, day 400, settled): its work moves at once to the tier now serving those levels; the product\'s work-hours the next day are unchanged in every market (none lost or doubled)',
    `${markets} large-firm markets, ${bad} changed; ${(movedH / 1e9).toFixed(3)}B work-hours moved off the removed model`);
}

{
  // Q8: a better model's gain is gradual: Enterprise's main model swapped for one +0.3 OOM at the same cost on the settled
  // base. The next day its work-hours are unchanged (routed onto the new model; the levels only it reaches start at 0);
  // over the year they rise above the year without the swap.
  const s0 = storesAt(s, 1);
  const s1 = hypothetical(s0, s0.player.deployments.map((d) => (d.id === ent.id ? { ...d, versionId: better } : d)));
  const a = worldMix(s0);
  const b = worldMix(s1);
  const pi = a.providers.findIndex((p) => p.key === 'player');
  const large = (m: ReturnType<typeof worldMix>) => tot(REGIONS.flatMap((r) => SECTORS.map((def) => m.sec[r][def.id].mk.large?.work[pi] ?? 0)));
  const w0 = large(a);
  const w1 = large(b);
  const y0 = large(worldMix(stepped(s0, a, 365)));
  const y1 = large(worldMix(stepped(s1, b, 365)));
  const d30 = large(worldMix(stepped(s1, b, 30)));
  check(Math.abs(w1 - w0) <= 1e-9 * w0 && d30 > w1 && y1 > d30 && y1 > y0 && (d30 - w1) < 0.5 * (y1 - w1),
    'Q8 a better main model (+0.3 OOM, same cost; day 400, settled): Enterprise\'s work-hours are unchanged the next day and rise over the year, gradually (no overnight jump)',
    `${(w0 / 1e9).toFixed(3)}B → next day ${(w1 / 1e9).toFixed(3)}B → day 30 ${(d30 / 1e9).toFixed(3)}B → day 365 ${(y1 / 1e9).toFixed(3)}B (without the swap ${(y0 / 1e9).toFixed(3)}B)`);
}

finish('queueRules');
