// Safety rework R9 (design/safety/SPEC-RESEARCH.md §2.6, §4 row R9; SPEC-DIALS R-2): the results log. Safety's step records each
// finished safety project once (ResultRecord) and adopts it into an owned item or an unlock; side finds are their own entries.
// Guards: (1) an instrument result is recorded once, with its estimate and sd, the job (AI share, expected vs observed) and the
// candidates by source; a rigged one keeps the flag on the record (engine-only); a give-up is a record that moves no posterior;
// (2) with every roll succeeding, a frontier test of a programme that can reveal a blind spot names it (R-2 `revealedBy`), once,
// found on the lines that have it, and an internals instrument carries a spillover (own know-how up); a programme that cannot
// reveal it names nothing; (3) publishing a discovery tells the world (knowledge.namedBlindSpots), publishing a spillover leaks
// (a rival's lag falls), publishing twice changes nothing; the 'all' policy publishes a new result as it lands but not a spillover;
// (4) the results view carries the record; the safety view holds what the screen reads and nothing else.
// Cost: a handful of calls on one newGame (about 5 CPU-seconds, mostly the start). Tier: quick and full.
import { BLIND_SPOTS } from '../../src/data/v2/blindSpots';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { adoptFinishedResults, publishResult } from '../../src/engine/v2/safety/results';
import { resultRows, safetyView } from '../../src/engine/v2/safety/view';
import { spillMoves } from '../../src/engine/v2/npc/shocks';
import { alignOf } from '../../src/engine/v2/safety/align';
import { internalVersion } from '../../src/engine/v2/models/labs';
import type { FinishedSafetyResult, GameStateV2, SystemCtx } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const proto = newGame(defaultSetupV2({ seed: 11, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => {
  const s = structuredClone(proto);
  s.player.policies.trustedToAI = 0;
  s.player.policies.publishSafety = 'selective';
  return s;
};
/** A context whose every chance roll gives `answer` (side finds are rolls; no sampling of rare events). */
const rolls = (s: GameStateV2, answer: boolean): SystemCtx => {
  const ctx = makeCtx(s);
  return { ...ctx, rng: (id) => ({ ...ctx.rng(id), chance: () => answer }) } as SystemCtx;
};
const push = (s: GameStateV2, r: Partial<FinishedSafetyResult>) => {
  const log = s.player.research.finished;
  log.push({ id: log.length + 1, outcome: 'result', est: 0.6, estSd: 0.1, truth: 0.5, odds: 0.4, teamMonths: 3, day: s.time.day, tested: { ai: 1, human: 2 }, src: 'human', ...r } as FinishedSafetyResult);
};
const projects = (s: GameStateV2) => s.player.safety.results.filter((r) => !r.from);
const SAE = { node: 'T-SAE', programme: 'AG01', kind: 'instrument', item: 'T-SAE' } as const;

// (1) One record per finished project.
{
  const s = fresh();
  const ctx = rolls(s, false);
  push(s, SAE);
  const post0 = { ...s.player.safety.agendas.AG01.posterior };
  adoptFinishedResults(s, ctx);
  adoptFinishedResults(s, ctx);
  const r = projects(s)[0];
  const item = s.player.safety.items['T-SAE'];
  check(projects(s).length === 1 && s.player.safety.results.length === 1 && r.outcome === 'adopted' && r.item === 'T-SAE' && r.version === 1 && r.est === item.est && r.estSd === item.estSd
    && r.sources?.ai === 1 && r.sources?.human === 2 && r.sources?.src === 'human' && r.job?.observed === 1 && !r.published && r.rigged === undefined && s.player.safety.agendas.AG01.posterior.a === post0.a + 1,
  '(1) an instrument result is recorded once, with its estimate, job and candidates by source; the posterior moves once', `${s.player.safety.results.length} entries; est ${r?.est}`);
  push(s, { ...SAE, rigged: true });
  adoptFinishedResults(s, ctx);
  check(projects(s)[1]?.rigged === true && s.player.safety.items['T-SAE'].version === 2, '(1) a rigged reading keeps its flag on the record (engine-only) and the item is version 2');
  const view = resultRows(s);
  check(view.length === 2 && view[1].title === 'SAE feature search version 2' && view[0].title === 'SAE feature search' && view.every((v) => !('rigged' in v)), '(1) the results view names the item and version and carries no hidden flag');
  check(s.player.safety.results.length === 2, '(1) with every roll failing, a finished test has no side find');
  const s2 = fresh();
  const dead0 = s2.player.safety.agendas.AG08.deadEndTM;
  const p0 = { ...s2.player.safety.agendas.AG08.posterior };
  push(s2, { node: 'T-HONEY', programme: 'AG08', kind: 'instrument', item: 'T-HONEY', outcome: 'gaveUp', teamMonths: 4 });
  adoptFinishedResults(s2, rolls(s2, true));
  const g = s2.player.safety.results[0];
  check(s2.player.safety.results.length === 1 && g.outcome === 'gaveUp' && g.job?.observed === 0 && !s2.player.safety.items['T-HONEY'] && s2.player.safety.agendas.AG08.deadEndTM === dead0 + 4
    && JSON.stringify(s2.player.safety.agendas.AG08.posterior) === JSON.stringify(p0), '(1) a give-up is a record: no item, the team-months to the dead-end count, no posterior moved, no side find');
}

// (2) Side finds.
{
  const s = fresh();
  const ctx = rolls(s, true);
  const want = BLIND_SPOTS.filter((b) => b.revealedBy.includes('AG01')).map((b) => b.id);
  const stack0 = JSON.stringify(s.player.research.stacks.pre);
  push(s, SAE);
  adoptFinishedResults(s, ctx);
  const disc = s.player.safety.results.filter((r) => r.outcome === 'discovery');
  const spill = s.player.safety.results.filter((r) => r.outcome === 'spill');
  const iv = internalVersion(s)!;
  const found = Object.values(s.player.safety.found).flat();
  check(disc.map((d) => d.blindSpot).sort().join() === [...want].sort().join() && disc.every((d) => d.from === 'r1' && !d.published) && s.player.safety.namedBlindSpots.length === want.length
    && found.every((b) => alignOf(s, iv.id).blindSpots.includes(b)),
  '(2) a frontier test of AG01 names each blind spot AG01 can reveal (R-2), found only on lines that have it', `named ${disc.map((d) => d.blindSpot).join()}`);
  check(spill.length === 1 && JSON.stringify(s.player.research.stacks.pre) !== stack0, '(2) an internals instrument carries a spillover: own know-how goes up');
  const n = s.player.safety.results.length;
  push(s, { ...SAE, node: 'line:AG01', kind: 'version', est: 0.1, estSd: 0.1, truth: 0.1 });
  adoptFinishedResults(s, ctx);
  check(s.player.safety.results.filter((r) => r.outcome === 'discovery').length === want.length && s.player.safety.results.length === n + 2,
    '(2) a blind spot already named is not named again (the next test adds its record and the spillover only)', `${s.player.safety.results.length - n} new entries`);
  const s3 = fresh();
  push(s3, { node: 'T-LOCK', programme: 'AG07', kind: 'safeguard', item: 'T-LOCK' });
  adoptFinishedResults(s3, rolls(s3, true));
  check(s3.player.safety.results.length === 1, '(2) a test of a programme that cannot reveal a blind spot and adopts no internals instrument has no side find');
}

// (3) Publishing.
{
  const s = fresh();
  const ctx = rolls(s, true);
  push(s, SAE);
  adoptFinishedResults(s, ctx);
  const disc = s.player.safety.results.find((r) => r.outcome === 'discovery')!;
  const spill = s.player.safety.results.find((r) => r.outcome === 'spill')!;
  const lag0 = spillMoves(s).map((m) => m.lab.npc.d);
  check(!s.knowledge.namedBlindSpots.length && !s.knowledge.publishedResults.length, '(3) nothing is published under the selective policy until the player presses Publish');
  publishResult(s, ctx, disc.id);
  publishResult(s, ctx, disc.id);
  check(disc.published && s.knowledge.namedBlindSpots.join() === disc.blindSpot && s.knowledge.publishedResults.join() === disc.id, '(3) publishing a discovery tells the world the failure mode exists, once');
  check(spillMoves(s).map((m) => m.lab.npc.d).join() === lag0.join(), '(3) a published discovery leaks no capability');
  publishResult(s, ctx, spill.id);
  const lag1 = spillMoves(s).map((m) => m.lab.npc.d);
  check(spill.published && lag1.length > 0 && lag1.every((d, i) => d < lag0[i]), "(3) publishing a spillover leaks: every rival lab's lag falls", `${lag0.join()} → ${lag1.join()}`);
  const all = fresh();
  all.player.policies.publishSafety = 'all';
  push(all, SAE);
  adoptFinishedResults(all, rolls(all, true));
  const rs = all.player.safety.results;
  check(rs.length > 2 && rs.filter((r) => r.outcome !== 'spill').every((r) => r.published) && !rs.find((r) => r.outcome === 'spill')!.published,
    '(3) under the all policy a new result and its discoveries are published as they land, a spillover is not');
}

// (4) The safety view holds what the screen reads.
{
  const s = fresh();
  push(s, SAE);
  adoptFinishedResults(s, rolls(s, true));
  const v = safetyView(s);
  check(Object.keys(v).sort().join() === 'framework,results,sightLimit,validation' && v.results.length === s.player.safety.results.length, '(4) the safety view is the sight limit, the results, the validation queue and the framework');
}
finish('results');
