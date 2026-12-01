// Safety rework R5c (design/safety/SPEC-RESEARCH.md §2.10-2.11, §4 row R5c; CHOICES A5): the five safeguards are owned items.
// Guards: (1) the start safeguards (trusted monitoring, classifiers) are owned with the published estimate and a hidden per-world
// truth whose mean over worlds is the published value; resampling, lockdown and the gatekeeper are not owned at the start;
// (2) containment = the best owned AI-control safeguard's strength: today's s0 · ē · D(gap) at truth = the published value,
// TRUE reads truth, BELIEVED the estimate, none without a control protocol, a safeguard of another programme (classifiers,
// gatekeeper) does not count; (3) a safeguard result in research's finished log is adopted once (clamped), a second is its next
// version, a version result moves the programme's main item; a catalog unlock hands a safeguard over on the published estimate;
// (4) the gatekeeper blocks GATE_BLOCK at its published strength, scaled by truth (TRUE) / estimate (BELIEVED), and adds 0.2
// (at most 0.3) to the end check's containment; (5) the classifier strength is the item's, none unowned.
// Cost: a handful of calls on one newGame (about 5 CPU-seconds, mostly the start). Tier: quick and full.
import { AGENDA_BY_ID } from '../../src/data/v2/agendas';
import { SAFETY_ITEMS, SAFETY_ITEM_BY_ID, publishedStrength } from '../../src/data/v2/safetyItems';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { decayOom } from '../../src/engine/v2/core/capScale';
import { adoptFinishedResults } from '../../src/engine/v2/safety/results';
import { ITEM_MAX, startTruth, unlockItem } from '../../src/engine/v2/safety/items';
import { classifierStrength, containment } from '../../src/engine/v2/safety/safeguardItems';
import { storeEndCheck } from '../../src/engine/v2/safety/control';
import { GATE_BLOCK, NO_RESTRAINT, placeStop } from '../../src/engine/v2/safety/stop';
import { BELIEF, TRUTH } from '../../src/engine/v2/safety/safetyView';
import { internalVersion } from '../../src/engine/v2/models/labs';
import type { FinishedSafetyResult, GameStateV2 } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const SEED = 11;
const proto = newGame(defaultSetupV2({ seed: SEED, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol;
const give = (s: GameStateV2, id: string, est: number, truth: number) => {
  s.player.safety.items[id] = { id, version: 1, day: 0, est, estSd: 0.1, truth, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1, observed: 1 } };
};
const owned = (s: GameStateV2) => Object.keys(s.player.safety.items).filter((id) => SAFETY_ITEMS.find((d) => d.id === id)?.kind === 'safeguard').sort();

// (1) Start safeguards (A5).
{
  const s = fresh();
  const t = s.player.safety.items['T-TMON'];
  check(owned(s).join() === 'T-CCLASS,T-TMON', '(1) the start safeguards (classifiers, trusted monitoring) are owned; resampling, lockdown and the gatekeeper are not', owned(s).join());
  check(t.est === publishedStrength('T-TMON') && t.truth === startTruth(SEED, 'T-TMON') && t.truth !== t.est && t.version === 1,
    '(1) trusted monitoring: estimate = the published value, truth = the world\'s hidden draw', `est ${t.est.toFixed(3)} truth ${t.truth.toFixed(3)}`);
  const draws = Array.from({ length: 2000 }, (_, i) => startTruth(i + 1, 'T-TMON'));
  const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
  check(Math.abs(mean / publishedStrength('T-TMON') - 1) < 0.02 && draws.every((x) => x >= 0 && x <= ITEM_MAX), '(1) the mean of a start safeguard\'s truth over worlds is the published value', `mean ${mean.toFixed(4)} vs ${publishedStrength('T-TMON').toFixed(4)}`);
}

// (2) Containment.
{
  const s = fresh();
  const pub = (id: string) => publishedStrength(id);
  const ag = AGENDA_BY_ID.AG07;
  const oddsAG07 = ag.prior[0] / (ag.prior[0] + ag.prior[1]);
  give(s, 'T-TMON', pub('T-TMON'), pub('T-TMON'));
  const x = 3;
  const want = 0.8 * oddsAG07 * decayOom(x, ag.oHalf, ag.k); // the published strength s0 · ē, decayed by D(gap)
  check(near(containment(s, x, true, false), want) && near(containment(s, x, true, true), want), '(2) containment at truth = estimate = the published value equals s0 · ē · D(gap) (the strength decays with the capability gap)', `${containment(s, x, true).toFixed(4)} vs ${want.toFixed(4)}`);
  check(containment(s, x, false) === 0, '(2) no containment without a control protocol');
  const d0 = decayOom(0, ag.oHalf, ag.k); // D at the model the item was built on is not 1 (the decay is a logistic in the gap)
  give(s, 'T-TMON', 0.6, 0.3);
  check(near(containment(s, 0, true, false), 0.3 * d0) && near(containment(s, 0, true, true), 0.6 * d0), '(2) TRUE containment reads the item\'s truth, BELIEVED its estimate');
  give(s, 'T-GATE', 0.9, 0.9);
  give(s, 'T-CCLASS', 0.9, 0.9);
  check(near(containment(s, 0, true, false), 0.3 * d0), '(2) the classifiers and the gatekeeper are not AI-control containment');
  give(s, 'T-RESAMPLE', 0.9, 0.7);
  check(near(containment(s, 0, true, false), 0.7 * d0), '(2) containment is the best owned AI-control safeguard');
}

// (3) Adoption from the finished-results log.
{
  const s = fresh();
  s.player.policies.trustedToAI = 0; // no AI share in the line's work: no sabotage roll
  const ctx = makeCtx(s);
  const log = s.player.research.finished;
  const push = (truth: number, est: number) => log.push({ id: log.length + 1, node: 'T-LOCK', programme: 'AG07', kind: 'safeguard', item: 'T-LOCK', outcome: 'result', est, estSd: 0.1, truth, odds: 0.5, teamMonths: 3, day: s.time.day } as FinishedSafetyResult);
  push(1.4, 0.5);
  const f0 = s.player.safety.results.filter((r) => !r.from).length;
  adoptFinishedResults(s, ctx);
  adoptFinishedResults(s, ctx);
  const t = s.player.safety.items['T-LOCK'];
  check(!!t && t.version === 1 && t.truth === ITEM_MAX && t.est === 0.5 && s.player.safety.results.filter((r) => !r.from).length === f0 + 1,
    '(3) a safeguard result is adopted once into an owned item (truth 1.4 clamped to ITEM_MAX)', t ? `v${t.version} truth ${t.truth} est ${t.est}` : 'not adopted');
  push(0.6, 0.55);
  adoptFinishedResults(s, ctx);
  const t2 = s.player.safety.items['T-LOCK'];
  check(t2.version === 2 && t2.truth === 0.6 && t2.est === 0.55, '(3) a second result for the same safeguard is its next version', `v${t2.version}`);
  // A version result on AG07: its main item is the first owned (data order: trusted monitoring), moved in logit units.
  const p0 = { ...s.player.safety.items['T-TMON'] };
  log.push({ id: log.length + 1, node: 'line:AG07', programme: 'AG07', kind: 'version', outcome: 'result', est: 0.3, estSd: 0.1, truth: 0.2, odds: 1, teamMonths: 3, day: s.time.day, tested: { ai: 0, human: 1 } });
  adoptFinishedResults(s, ctx);
  const p1 = s.player.safety.items['T-TMON'];
  const logit = (p: number) => Math.log(p / (1 - p));
  check(p1.version === p0.version + 1 && near(logit(p1.est) - logit(p0.est), 0.3, 1e-9) && near(logit(p1.truth) - logit(p0.truth), 0.2, 1e-9),
    '(3) a version result moves the programme\'s main safeguard (trusted monitoring) by its Δ in logit units', `est ${p0.est.toFixed(3)} → ${p1.est.toFixed(3)}`);
  // A safeguard handed over without a research result (a start position's known tool) is owned on the published estimate, once.
  const s2 = fresh();
  unlockItem(s2, 'T-RESAMPLE');
  const r = s2.player.safety.items['T-RESAMPLE'];
  check(!!r && r.est === publishedStrength('T-RESAMPLE') && r.truth === startTruth(SEED, 'T-RESAMPLE') && r.version === 1, '(3) an unlock owns the safeguard on the published estimate with the world\'s hidden truth');
  const before = { ...r };
  unlockItem(s2, 'T-RESAMPLE');
  check(s2.player.safety.items['T-RESAMPLE'].version === before.version, '(3) a second unlock changes nothing');
  s2.player.research.finished.push({ id: s2.player.research.finished.length + 1, node: 'T-CEVAL', programme: 'AG07', kind: 'unlock', unlocks: 'controlEvaluations', outcome: 'result', est: 1, estSd: 0, truth: 1, odds: 0.5, teamMonths: 3, day: s2.time.day, tested: { ai: 0, human: 1 } });
  adoptFinishedResults(s2, makeCtx(s2));
  check(s2.player.tree['T-CEVAL']?.status === 'known' && !s2.player.safety.items['T-CEVAL'], '(3) an unlock result (control evaluations) is its tree node known, not an item');
}

// (4) The gatekeeper.
{
  const s = fresh();
  const v = internalVersion(s)!;
  const place = { internal: true, humanShare: 0 };
  const gateOf = (view: typeof TRUTH) => placeStop(s, v, place, NO_RESTRAINT, view).gate;
  check(gateOf(TRUTH) === 0 && gateOf(BELIEF) === 0, '(4) no gatekeeper owned: no block');
  const pub = publishedStrength('T-GATE');
  give(s, 'T-GATE', pub, pub);
  check(near(gateOf(TRUTH), GATE_BLOCK) && near(gateOf(BELIEF), GATE_BLOCK), '(4) at truth = estimate = the published value the gatekeeper blocks GATE_BLOCK (today\'s 0.5)', String(gateOf(TRUTH)));
  give(s, 'T-GATE', pub * 0.5, pub * 1.5);
  check(near(gateOf(TRUTH), GATE_BLOCK * 1.5) && near(gateOf(BELIEF), GATE_BLOCK * 0.5), '(4) TRUE reads the item\'s truth, BELIEVED its estimate');
  const contain = (g?: number) => {
    const w = structuredClone(s);
    delete w.player.safety.items['T-GATE'];
    if (g !== undefined) give(w, 'T-GATE', pub, g);
    storeEndCheck(w);
    return w.player.safety.endCheck.contain;
  };
  const base = contain();
  check(base < 0.6 && near(contain(pub) - base, 0.2, 1e-9) && near(contain(10 * pub) - base, 0.3, 1e-9) && contain(0) === base,
    '(4) the end check adds 0.2 at the published gatekeeper, at most 0.3, nothing unowned or at truth 0', `${base.toFixed(3)} + ${(contain(pub) - base).toFixed(3)} / ${(contain(10 * pub) - base).toFixed(3)}`);
}

// (5) Classifiers.
{
  const s = fresh();
  give(s, 'T-CCLASS', 0.5, 0.4);
  const dc = decayOom(0, SAFETY_ITEM_BY_ID['T-CCLASS'].decay!.oHalf, SAFETY_ITEM_BY_ID['T-CCLASS'].decay!.k);
  check(near(classifierStrength(s, 0, false) ?? NaN, 0.4 * dc) && near(classifierStrength(s, 0, true) ?? NaN, 0.5 * dc), '(5) the classifier strength is the item\'s truth (TRUE) or estimate (BELIEVED)');
  delete s.player.safety.items['T-CCLASS'];
  check(classifierStrength(s, 0, false) === undefined && TRUTH.classifier(s, s.player.models.versions[0]) === undefined, '(5) no classifier owned: none');
}

finish('safeguarditems');
