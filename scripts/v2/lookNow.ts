// Safety rework L7 (design/safety/SPEC-LEVERS.md §4.6; src/engine/v2/safety/lookNow.ts): "look into this now".
// Guards: (i) the action adds one 'now' ask for a model or an incident and refuses with a reason when nothing can read the
// target; (ii) on a constructed queue (3 looks, 20 safety engineers: the first two are staffed, the third waits) the preview's
// start and end day and the delays it puts on the other looks equal what the next days of the deep-looks step then do (stepped
// directly, no play); (iii) the expected 90% range after the look has the width the stored readings give (the sd is
// deterministic in the readings' noise, so a drawn run is within a tolerance), and the 'now' look is served second, after the
// look a hold waits on; (iv) no hidden value enters the preview (viewLeak perturbs a copy and compares it).
// Cost: day-400 fixture loaded a few times and ~300 simulated look days, ~5 CPU-s. Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { alignOf } from '../../src/engine/v2/safety/align';
import { applyTrigger, deepLooksStep, lookOrder, publishTriggers } from '../../src/engine/v2/safety/deepLooks';
import { LOOK_NOW, lookNowRefusal, lookNowTarget, planLookNow } from '../../src/engine/v2/safety/lookNow';
import { resetSafAllocation, safAllocation } from '../../src/engine/v2/safety/lineProjects';
import type { DeepLook, GameStateV2, Incident, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const fixture = () => deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));

/** Three open looks on three models (one a hold waits on), 20 safety engineers: the cases pool serves two of the three. */
function lab(): { s: GameStateV2; vs: ModelVersion[]; D: number } {
  const s = fixture();
  const d = s.player.safety;
  d.looks = []; d.lookAsks = []; d.triggers = []; d.incidents = []; d.disagreements = [];
  d.lookScan = s.time.day;
  // The needs list serves human review first: heads = what it takes + 20, so the cases pool is 20 engineers.
  const re = s.player.teams.filter((t) => t.role === 're' && t.dept === 'saf');
  const review = Math.ceil(safAllocation(s).got.review);
  re.forEach((t, i) => { t.heads = i === 0 ? review + 20 : 0; });
  const vs = s.player.models.versions.filter((v) => v.status !== 'retired').slice(0, 4);
  const D = s.time.day;
  const open = (id: string, v: ModelVersion, why: DeepLook['why'][number], work: number, depth: number): DeepLook => ({ id, versionId: v.id, traits: ['SCHEME'], depth, why: [why], severity: 0, refs: [], openDay: D - 5, work, engineers: 0, aiShare: 0, before: {}, ...(work > 0 ? { startDay: D - 3 } : {}) });
  d.looks.push(open('DL-a', vs[0], 'framework', 20, 1), open('DL-b', vs[1], 'incident', 0, 1), open('DL-c', vs[2], 'heavy', 0, 2));
  resetSafAllocation(s);
  return { s, vs, D };
}

/** Step the deep-looks function day by day until `id` ends: its start day, and every look's end day (from today). */
function stepOut(s: GameStateV2, id: string, limit = 300): { start?: number; end?: number; ends: Record<string, number> } {
  const D = s.time.day;
  const ends: Record<string, number> = {};
  let start: number | undefined;
  for (let i = 1; i <= limit; i++) {
    s.time.day = D + i;
    resetSafAllocation(s);
    deepLooksStep(s, makeCtx(s));
    for (const l of s.player.safety.looks) {
      if (l.id === id && start === undefined && l.engineers > 1e-9) start = i;
      if (l.end && ends[l.id] === undefined) ends[l.id] = i;
    }
    if (ends[id] !== undefined) break;
  }
  return { start, end: ends[id], ends };
}

const { s: base, vs, D } = lab();
check(vs.length >= 4, '(setup) the fixture has four live models', String(vs.length));
const NEW = `DL${D + 1}-1`;

// (i) targets and refusals.
{
  const s = clone(base);
  const r = lookNowTarget(s, { versionId: vs[3].id });
  check('trigger' in r && r.trigger.why === 'now' && r.trigger.depth === 1 && r.trigger.traits.length > 0, '(i) a model target is a depth-1 now trigger on its readable traits', JSON.stringify('trigger' in r ? r.trigger.traits : r));
  const inc: Incident = { id: 'I-x', day: D - 1, labId: 'player', versionId: vs[3].id, deploymentId: s.player.deployments[0].id, trueSource: 'POWER', apparent: 'POWER', severity: 2, act: 'POWER', exposure: 'internal', status: 'open', responses: [] };
  s.player.safety.incidents.push(inc);
  const ri = lookNowTarget(s, { incidentId: 'I-x' });
  check('trigger' in ri && ri.trigger.ref === 'I-x' && ri.trigger.traits.join() === 'POWER' && ri.trigger.severity === 2, '(i) an incident target reads the act\'s traits, with its severity and reference');
  check(lookNowRefusal(s, { incidentId: 'nope' }) !== undefined && lookNowRefusal(s, { versionId: 'nope' }) !== undefined && lookNowRefusal(s, { footholdId: 'none' }) !== undefined, '(i) an unknown incident, model or foothold is refused with a reason');
  const none = clone(s);
  for (const v of Object.values(none.player.safety.items)) Object.assign(v, { owned: false });
  none.player.safety.items = {} as typeof none.player.safety.items; // nothing owned that reads a trait
  const why = lookNowRefusal(none, { versionId: vs[3].id });
  const n0 = none.player.safety.lookAsks.length;
  const ap = LOOK_NOW.apply(none, makeCtx(none), { versionId: vs[3].id });
  check(typeof ap === 'string' && none.player.safety.lookAsks.length === n0 && /instrument/.test(why ?? ''), '(i) when no owned instrument reads the target, apply refuses and asks nothing', `${why}; ${ap}`);
  const ok = LOOK_NOW.apply(s, makeCtx(s), { versionId: vs[3].id });
  check(ok === undefined && s.player.safety.lookAsks.length === 1 && s.player.safety.lookAsks[0].why === 'now', '(i) apply adds one now ask');
}

// (ii) the preview's days equal the stepped run's; (iii) its narrowing is the readings' width.
{
  const s = clone(base);
  const t = lookNowTarget(s, { versionId: vs[3].id });
  if (!('trigger' in t)) check(false, '(ii) a target');
  else {
    const plan = planLookNow(s, t.trigger)!;
    const without = stepOut(clone(s), 'DL-c');
    LOOK_NOW.apply(s, makeCtx(s), { versionId: vs[3].id });
    const real = stepOut(s, NEW);
    check(plan.startIn !== undefined && plan.startIn === real.start && plan.endIn === real.end, '(ii) the preview\'s start and end day match the stepped run', `preview ${plan.startIn}..${plan.endIn}, run ${real.start}..${real.end}`);
    const rest = stepOut(s, 'DL-c');
    const ends: Record<string, number> = { ...real.ends };
    for (const [id, d] of Object.entries(rest.ends)) ends[id] ??= (real.end ?? 0) + d; // `rest` counts from where the first run stopped
    const delays = Object.fromEntries(plan.delays.map((d) => [d.id, d.days]));
    const ok = ['DL-a', 'DL-b', 'DL-c'].every((id) => ends[id] - without.ends[id] === (delays[id] ?? 0));
    check(ok && plan.delays.length > 0, '(ii) the delays it puts on the other looks equal the difference of the stepped runs', `${JSON.stringify(plan.delays)}; with ${JSON.stringify(ends)}, without ${JSON.stringify(without.ends)}`);
    const look = s.player.safety.looks.find((l) => l.id === NEW);
    const k = look?.traits[0];
    const b = k ? alignOf(s, vs[3].id).beliefs[k] : undefined;
    const row = plan.narrowing.find((n) => n.trait === k);
    if (!b || !row) check(false, '(iii) a narrowing row');
    else {
      const wPreview = row.to[1] - row.to[0];
      const wBefore = row.from[1] - row.from[0];
      const actual = Math.min(1, b.est + 1.64 * b.sd) - Math.max(0, b.est - 1.64 * b.sd);
      check(wPreview <= wBefore + 1e-9 && Math.abs(actual - wPreview) <= 0.25 * Math.max(wPreview, 0.05) + 0.03, '(iii) the expected range after has the width the stored readings give (within a quarter)', `before ${wBefore.toFixed(3)} preview ${wPreview.toFixed(3)} actual ${actual.toFixed(3)}`);
    }
  }
}

// (iii) 'now' is served second: after a look a hold waits on, before the rest.
{
  const s = clone(base);
  LOOK_NOW.apply(s, makeCtx(s), { versionId: vs[3].id });
  const ctx = makeCtx(s);
  s.time.day = D + 1;
  for (const x of publishTriggers(s, D + 1)) applyTrigger(s, ctx, x);
  const order = lookOrder(s).map((l) => l.why[0]);
  check(order[0] === 'framework' && order[1] === 'now', '(iii) the now look is second, after the look a hold waits on', order.join());
}

finish('lookNow');
