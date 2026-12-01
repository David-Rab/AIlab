// Idle stocks (STRUCTURE §8, rule R5): a resource the player owns must not sit unused without an alert.
// Guards: every stock kind the engine lists (core/limitsView.ts idleStocks: dark chips, science teams with no project,
// serving compute no product needs) has its alert, a needs-you tag (ui/v2/shell/tags.ts; serving headroom has none: it is
// on in nearly every week, so a tag on it would be a stock, TAGS.md §1); the alert shows the day the stock is idle (the engine keeps no timer, so it is always inside the 30-day
// bound), keeps showing while the stock stays idle, and goes when the stock is used. Stocks with a default use are checked
// to flow there: spare training compute stays idle unless the lend policy is on, then it goes to experiments; safety
// research engineers are never silently lost (on a need, on line experiments, or listed idle).
// Constructed cases from the day-400 fixture, one clone per case: set the state, read the selectors. 30 days are ticked
// with no bot only to see that idle chips and serving compute stay idle with their alert, and that the planners take idle science teams. No bot games.
// The continual-learning stream (DATA-TRAINING §3), constructed on clones with no tick: it takes min(its share, what its
// fresh tokens can use) of the pool, the cap scales with active parameters, no fresh tokens take nothing, and it shares an
// over-asked pool with the runs alike.
// Cost: 4 x 30 ticks of a day-400 state, ~10 CPU-s. Tiers: quick, full.
//   npx tsx scripts/v2/idle.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { USAGE_HUMAN_PER_REPLY } from '../../src/data/v2/dataAssets';
import { usageRateAt } from '../../src/engine/v2/production/data';
import { chipFit } from '../../src/engine/v2/compute/forecast';
import { poolsOf } from '../../src/engine/v2/compute/power';
import { IDLE_STOCK_IDS, idleStocks, type IdleStockId } from '../../src/engine/v2/core/limitsView';
import { tick } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { expPoolH100e } from '../../src/engine/v2/models/research';
import { safReAllocView } from '../../src/engine/v2/models/researchView';
import { internalVersion } from '../../src/engine/v2/models/labs';
import { freshTokensPerDay, goodputOf, idleTrainingShare, lentTrainingH100e, poolAllocation, runOpsServed, streamCapFlopPerDay, streamFlopPerDay, streamShare, trainingFlopPerDay } from '../../src/engine/v2/models/runs';
import { idleTeams, projectTeams } from '../../src/engine/v2/models/tree';
import { resetSafAllocation } from '../../src/engine/v2/safety/lineProjects';
import { revenueReadout } from '../../src/engine/v2/worldfx/revenue';
import { needItems } from '../../src/ui/v2/shell/tags';
import type { GameStateV2, TrainingRun } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const RAW = readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8');
/** A fresh clone of the day-400 state (the fixture is a serialized state, so deserialize is the clone). */
const fresh = (): GameStateV2 => deserialize(RAW);
const IDLE_DAYS = 30;

/** The needs-you tag of each idle stock (none for serving headroom). */
const ALERT: Record<IdleStockId, string | undefined> = { chips: 'chipsIdle', scienceTeams: 'scienceIdle', serving: undefined };
/** Is the stock's tag showing? */
const alerting = (s: GameStateV2, id: IdleStockId): boolean => !!ALERT[id] && needItems(s).some((w) => w.type === ALERT[id]);
/** An idle stock is flagged when it has a tag and the tag shows (a stock without a tag is only checked to be listed). */
const flagged = (s: GameStateV2, id: IdleStockId) => !ALERT[id] || alerting(s, id);
const listed = (s: GameStateV2, id: IdleStockId) => idleStocks(s).some((x) => x.id === id);

check(IDLE_STOCK_IDS.length === 3 && IDLE_STOCK_IDS.every((id) => id in ALERT), 'every idle stock kind has an alert tag or is deliberately without one (serving headroom)', IDLE_STOCK_IDS.join(', '));

// Per stock kind: how to make it idle and how to make it used, set directly on a clone.
const cases: Record<IdleStockId, { label: string; idle: (s: GameStateV2) => void; used: (s: GameStateV2) => void }> = {
  chips: {
    label: 'dark chips (delivered, no free rack)',
    idle: (s) => {
      const inv = s.player.finance.ws3.inventory;
      inv.transit = 0;
      inv.ready = chipFit(s).free + 0.3 * s.player.computeOnline; // more than the racks take, well over 5% of the fleet
    },
    used: (s) => {
      s.player.finance.ws3.inventory.transit = 0;
      s.player.finance.ws3.inventory.ready = 0;
    },
  },
  scienceTeams: {
    label: 'science teams with no project',
    idle: (s) => { for (const t of projectTeams(s)) delete t.projectId; },
    used: (s) => { for (const t of projectTeams(s)) t.projectId = t.projectId ?? 'x'; },
  },
  serving: {
    label: 'serving compute no product needs',
    idle: (s) => { s.player.split.serving = Math.min(0.95, Math.max(s.player.split.serving, 0.4) * 2.5); },
    used: (s) => {
      const need = revenueReadout(s).deps.reduce((a, d) => a + d.needH100e, 0);
      s.player.split.serving = need / s.player.computeOnline; // the pool is what the products need: nothing spare
    },
  },
};

for (const id of IDLE_STOCK_IDS) {
  const c = cases[id];
  const u = fresh();
  c.used(u);
  check(!listed(u, id) && !alerting(u, id), `${id}: no alert while the stock is used (${c.label})`, `listed ${listed(u, id)}, alert ${alerting(u, id)}`);
  const s = fresh();
  c.idle(s);
  const first = idleStocks(s).find((x) => x.id === id);
  check(!!first && first.amount > 0, `${id}: the constructed state is idle (${c.label})`, first ? `${first.amount.toFixed(1)} ${first.unit}` : 'not listed');
  check(flagged(s, id), `${id}: the alert shows the day the stock is idle`);
  // The alert goes the day the stock is used again.
  c.used(s);
  check(!listed(s, id) && !alerting(s, id), `${id}: the alert goes when the stock is used again`);
}

// 30 days on with no bot acting: all three stocks idle on one state stay idle and keep their alerts (the alert is a
// function of the state, so this is what "idle for 30 days" can mean: nothing in a quiet month uses the stock).
{
  const s = fresh();
  for (const id of IDLE_STOCK_IDS) cases[id].idle(s);
  // Science teams are not held idle: the planners give every idle team a project within a day (capability priorities; safety
  // programmes, unranked ones automatically by value, CHOICES A6 / R4), so only chips and serving compute can sit quiet.
  const quiet = IDLE_STOCK_IDS.filter((id) => id !== 'scienceTeams');
  const at = (d: number) => quiet.filter((id) => !listed(s, id) || !flagged(s, id)).map((id) => `${id} day ${d}`);
  const lost = at(0);
  check(listed(s, 'scienceTeams') && flagged(s, 'scienceTeams'), 'science teams: idle with their alert on day 0');
  for (let d = 1; d <= IDLE_DAYS; d++) {
    tick(s, { skip: ['endings'] });
    if (d === 1) check(!listed(s, 'scienceTeams') && !alerting(s, 'scienceTeams'), 'science teams: the planners give every idle team a project within a day (no alert left)', `${idleTeams(s).length} idle`);
    if (d === 15 || d === IDLE_DAYS) lost.push(...at(d));
  }
  check(lost.length === 0, `chips and serving compute stay idle with their alert across ${IDLE_DAYS} quiet days (checked on day 0, 15, ${IDLE_DAYS})`, lost.join(', '));
}

// Default use of spare training compute (RD-A05b, UB-5c): idle unless the lend policy is on; then it is experiments.
{
  const s = fresh();
  tick(s, { skip: ['endings'] }); // settle: the first tick re-derives the online fleet from the live sites
  const p = s.player;
  p.policies.autoSplit.on = false;
  p.policies.lendTraining = false;
  p.split.training = Math.max(p.split.training, 0.4);
  const spare = idleTrainingShare(s) * poolsOf(s).training;
  check(spare > 1000, 'spare training compute: the constructed state has some', `${Math.round(spare)} H100e`);
  check(lentTrainingH100e(s) === 0 && Math.abs(expPoolH100e(s) - poolsOf(s).experiments) < 1e-6, 'spare training compute: with the lend policy off it stays idle (not in the experiments pool)');
  const before = expPoolH100e(s);
  p.policies.lendTraining = true;
  const lent = lentTrainingH100e(s);
  check(Math.abs(lent - spare) < 1e-6 && Math.abs(expPoolH100e(s) - (before + spare)) < 1e-6, 'spare training compute: with the lend policy on all of it joins the experiments pool', `lent ${Math.round(lent)} of ${Math.round(spare)}`);
  const train0 = poolsOf(s).training;
  tick(s, { skip: ['endings'] });
  check(Math.abs(poolsOf(s).training - train0) / train0 < 0.05 && lentTrainingH100e(s) > 0, 'spare training compute: after a tick it is still lent and the training pool is not reduced');
}

// Default use of safety research engineers: needs, then line experiments; whoever no need takes is listed idle.
{
  const s = fresh();
  const v = safReAllocView(s);
  const used = (x: ReturnType<typeof safReAllocView>) => x.needs.reduce((a, n) => a + n.got, 0);
  check(v.cap > 0, 'safety engineers: the fixture has some', `${v.cap.toFixed(0)} people`);
  check(Math.abs(used(v) + v.idle - v.cap) < 1e-6, 'safety engineers: every person is on a need or listed idle', `used ${used(v).toFixed(1)} + idle ${v.idle.toFixed(1)} vs ${v.cap.toFixed(1)}`);
  const team = s.player.teams.find((t) => t.role === 're' && t.dept === 'saf');
  if (team) {
    for (let i = 0; i < 4; i++) s.player.teams.push({ ...team, id: `${team.id}-x${i}` });
    resetSafAllocation(s);
  }
  const v2 = safReAllocView(s);
  check(!!team && v2.cap > v.cap, 'safety engineers: 4 more engineer teams raise the pool', `${v.cap.toFixed(0)} -> ${v2.cap.toFixed(0)}`);
  check(Math.abs(used(v2) + v2.idle - v2.cap) < 1e-6 && (v2.idle > 1e-9 ? v2.programmes === 0 : v2.programmes > 0), 'safety engineers: the added people are used (line experiments run) or listed idle (none runs), never lost', `programmes ${v2.programmes}, idle ${v2.idle.toFixed(1)}, used ${used(v2).toFixed(1)}`);
}

// Continual-learning stream: the useful cap and the shared pool.
{
  /** A day-400 state with a stream on the internal version at pool share `share`, no runs. */
  const withStream = (share: number): GameStateV2 => {
    const s = fresh();
    const v = internalVersion(s)!;
    s.player.models.runs = [];
    s.player.models.stream = { versionId: v.id, startedDay: s.time.day, lastAuditDay: s.time.day, periodDay: s.time.day, flop: 0, poolShare: share };
    return s;
  };
  const poolFlop = (s: GameStateV2) => trainingFlopPerDay(s) * goodputOf(s) * runOpsServed(s);
  const capOf = (s: GameStateV2) => streamCapFlopPerDay(s, internalVersion(s)!);
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

  // (a) taken = min(share x pool, cap): a small share is taken in full, a large one only up to the cap.
  const lo = withStream(0.02), hi = withStream(1);
  const cap = capOf(lo);
  check(freshTokensPerDay(lo) > 0 && cap > 0 && cap < poolFlop(lo), 'stream: the day-400 lab has fresh tokens, and its cap is below the pool', `fresh ${freshTokensPerDay(lo).toExponential(2)} tokens/day, cap ${(cap / poolFlop(lo) * 100).toFixed(1)}% of the pool`);
  check(0.02 * poolFlop(lo) < cap && near(streamFlopPerDay(lo), 0.02 * poolFlop(lo)), 'stream: a share under the cap is taken in full (taken = share x pool)');
  check(near(streamFlopPerDay(hi), cap) && streamShare(hi) < 1, 'stream: a share over the cap takes only the cap (taken = cap), the rest stays in the pool', `takes ${(streamShare(hi) * 100).toFixed(1)}% of the pool`);
  check(near(idleTrainingShare(hi), 1 - streamShare(hi)), 'stream: what it does not take is idle training compute, free for others');

  // (b) the cap doubles when the active parameters double, at equal fresh tokens.
  const big = withStream(1);
  const base = big.player.models.bases.find((b) => b.id === internalVersion(big)!.baseId)!;
  base.params *= 2;
  check(near(freshTokensPerDay(big), freshTokensPerDay(lo)) && near(capOf(big), 2 * cap), 'stream: doubling the active parameters doubles the cap at equal fresh tokens', `x${(capOf(big) / cap).toFixed(3)}`);

  // The AI staff's work reaches the stream through the departments' published lanes (one publication a day, so a clone
  // with no tick still holds yesterday's): switching the staff off also empties the lanes, as the next publication would.
  const agentsOff = (st: GameStateV2) => { for (const l of Object.values(st.player.staffLanes.lanes)) l.aiFte = 0; };

  // (c) no fresh tokens (no usage trained on, AI staff off): the stream takes nothing.
  const none = withStream(1);
  none.player.dataPortfolio.usageShare = 0;
  none.player.safety.agentsOffUntil = none.time.day + 100;
  agentsOff(none);
  check(freshTokensPerDay(none) === 0 && streamFlopPerDay(none) === 0 && streamShare(none) === 0 && idleTrainingShare(none) === 1, 'stream: with no fresh tokens it takes no compute at all');

  // (c2) fresh tokens count the users' turns too: allowed replies x (1 + 295/441), raw (not the stock's 0.2).
  const usr = withStream(1);
  usr.player.safety.agentsOffUntil = usr.time.day + 100;
  agentsOff(usr);
  const withUsage = freshTokensPerDay(usr);
  const replies = usageRateAt(usr, usr.player.dataPortfolio.usageShare) * 1e12;
  check(replies > 0 && near(withUsage, replies * (1 + USAGE_HUMAN_PER_REPLY)) && near(withUsage / replies, 1 + 295.58 / 441.34),
    'stream: fresh tokens are the allowed replies x (1 + 295/441): the users\' turns count raw', `x${(withUsage / replies).toFixed(4)}`);

  // (d) an over-asked pool scales the runs and the stream alike.
  const over = withStream(1);
  const run = (id: string, share: number) => ({ id, kind: 'base', status: 'running', flopDone: 0, flopNeeded: 1e30, poolShare: share }) as unknown as TrainingRun;
  over.player.models.runs = [run('a', 0.6), run('b', 0.6)];
  const ask = capOf(over) / poolFlop(over); // the stream asks its cap share
  const k = 1 / (1.2 + ask);
  const alloc = poolAllocation(over);
  check(near(alloc.get('a')!, 0.6 * k) && near(alloc.get('b')!, 0.6 * k) && near(streamShare(over), ask * k) && near(alloc.get('a')! + alloc.get('b')! + streamShare(over), 1),
    'stream: when runs and stream ask for more than the pool, all are scaled by one factor and the pool is full', `factor ${k.toFixed(3)}`);
}

finish('idle');
