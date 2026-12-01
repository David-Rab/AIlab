// Safety rework R5a (design/safety/SPEC-RESEARCH.md §2.2, §2.6, §2.10; CHOICES A5): instruments are owned items.
// Guards: (1) the start instruments are owned with the published estimate and a hidden per-world truth around it (clamped);
// (2) believed reliability equals true reliability when est = truth and no penalty or trust applies (model-free, and on a
// model for a formal instrument, which has no per-model penalty); (3) validation measures truth: on forced planted cases
// (a stratified draw, human-run) the count follows the item's truth, not its estimate; (4) an instrument result in research's
// finished-results log is adopted once into an owned item, its truth clamped to [0, ITEM_MAX]; a second result for the
// same item is its next version; a version result (R4: a Δ in logit units) moves the programme's main instrument.
// Cost: one newGame, a handful of reliability calls and two validations; well under a CPU-second. Tier: quick and full.
import { publishedStrength } from '../../src/data/v2/safetyItems';
import { VAL_N } from '../../src/data/v2/agendas';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { adoptFinishedResults } from '../../src/engine/v2/safety/results';
import { instruments, reliability } from '../../src/engine/v2/safety/instruments';
import { ITEM_MAX, adoptItem, startTruth } from '../../src/engine/v2/safety/items';
import { completeValidation, plantedRecall, trueRecall } from '../../src/engine/v2/safety/validation';
import { versionOom } from '../../src/engine/v2/safety/oversight';
import type { FinishedSafetyResult, GameStateV2, RngLike } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const SEED = 11;
const proto = newGame(defaultSetupV2({ seed: SEED, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = (): GameStateV2 => structuredClone(proto);
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol;

// (1) Start items (A5).
{
  const s = fresh();
  const own = instruments(s).map((t) => t.id).sort();
  check(own.join() === 'T-COTMON,T-NOISE,T-PROBE,T-PROP', '(1) the four start instruments are owned items', own.join());
  check(instruments(s).every((t) => near(t.est, publishedStrength(t.id)) && t.truth === startTruth(SEED, t.id) && t.truth >= 0 && t.truth <= ITEM_MAX && t.version === 1 && t.built.on === null),
    '(1) a start item: estimate = the published value, truth = the world\'s hidden draw (clamped), built on V0',
    instruments(s).map((t) => `${t.id} est ${t.est.toFixed(3)} truth ${t.truth.toFixed(3)}`).join('; '));
  check(startTruth(SEED, 'T-PROBE') !== startTruth(SEED + 1, 'T-PROBE') && instruments(s).some((t) => !near(t.truth, t.est, 1e-6)),
    '(1) the truth differs between worlds and from the estimate (something for validation to learn)');
}

// (2) Believed = true when est = truth and no penalties.
{
  const s = fresh();
  const v = s.player.models.versions[0];
  const t = s.player.safety.items['T-PROBE'];
  t.est = t.truth;
  const xs = [0, 1, 3, 6, 10];
  check(xs.every((x) => near(reliability(s, t, { x }, true).value, reliability(s, t, { x }, false).value)),
    '(2) model-free: believed reliability = true reliability when est = truth (decay and Goodhart shared, trust 1)',
    xs.map((x) => reliability(s, t, { x }, false).value.toFixed(3)).join(' '));
  t.trainedAgainst = 0.5;
  check(xs.every((x) => near(reliability(s, t, { x }, true).value, reliability(s, t, { x }, false).value)) && reliability(s, t, { x: 0 }, false).goodhart < 1,
    '(2) the Goodhart factor (trained against) applies to both sides alike');
  const m = adoptItem(s, 'T-MAD', { est: 0.6, estSd: 0.1, truth: 0.6 }, { day: 0, built: { on: null, oom: 0 }, tested: { aiShare: 0, spot: 0, expected: 1 } });
  const x = versionOom(s, v);
  const tb = reliability(s, m, { x, v, trait: 'SCHEME' }, true);
  const tt = reliability(s, m, { x, v, trait: 'SCHEME' }, false);
  check(near(tb.value, tt.value) && tb.penalty === 1 && tt.penalty === 1, '(2) on a model: a formal instrument (no per-model penalty) reads the same believed and true', `${tb.value.toFixed(3)} vs ${tt.value.toFixed(3)}`);
  m.est = 0.3;
  check(reliability(s, m, { x, v, trait: 'SCHEME' }, true).value < tt.value && near(reliability(s, m, { x, v, trait: 'SCHEME' }, false).value, tt.value),
    '(2) the believed side reads est, the true side truth (est lowered: believed falls, true unchanged)');
}

// (3) Validation measures truth: forced planted cases.
{
  /** Stratified draws (k + ½)/n: a binomial of n draws at p counts round(p·n). */
  const strata = (): RngLike => { let k = 0; return { float: () => ((k++ % VAL_N) + 0.5) / VAL_N } as RngLike; };
  const measure = (est: number, truth: number) => {
    const s = fresh();
    const v = s.player.models.versions[0];
    const t = s.player.safety.items['T-PROP'];
    Object.assign(t, { est, truth });
    completeValidation(s, strata(), 1, { id: 'VJ', tool: 'T-PROP', model: v.id, progress: 1, by: 'player', day: 0, human: true });
    return { found: t.measured?.found ?? -1, want: Math.round(plantedRecall(s, trueRecall(s, t, v)) * VAL_N), trust: t.trust?.byModel[v.id] };
  };
  const a = measure(0.6, 0.6), b = measure(0.9, 0.6), c = measure(0.6, 0.3);
  check(a.found === a.want && b.found === a.found && c.found === c.want && c.found < a.found,
    '(3) a human-run validation counts the planted cases the TRUE reliability finds: the estimate does not move it, the truth does',
    `est 0.6/truth 0.6: ${a.found} of ${VAL_N}; est 0.9/truth 0.6: ${b.found}; est 0.6/truth 0.3: ${c.found}`);
  check((b.trust ?? 1) < (a.trust ?? 1), '(3) the measurement corrects the believed side: an over-estimated instrument\'s trust factor falls', `trust ${a.trust} vs ${b.trust}`);
}

// (4) Adoption from the finished-results log: once, truth clamped; a second result is the next version.
{
  const s = fresh();
  s.player.policies.trustedToAI = 0; // no AI share in the line's work: no sabotage roll
  const ctx = makeCtx(s);
  const log = s.player.research.finished;
  const push = (truth: number, est: number) => {
    const r: FinishedSafetyResult = { id: log.length + 1, node: 'T-HONEY', programme: 'AG08', kind: 'instrument', item: 'T-HONEY', outcome: 'result', est, estSd: 0.08, truth, odds: 0.67, teamMonths: 6, day: s.time.day, tested: { ai: 0, human: 1 } };
    log.push(r);
  };
  push(1.4, 0.8);
  const f0 = s.player.safety.results.filter((r) => !r.from).length;
  adoptFinishedResults(s, ctx);
  adoptFinishedResults(s, ctx);
  const t = s.player.safety.items['T-HONEY'];
  check(!!t && t.version === 1 && t.truth === ITEM_MAX && t.est === 0.8 && t.estSd === 0.08 && s.player.safety.results.filter((r) => !r.from).length === f0 + 1 && s.player.safety.cursors.finished === log.length,
    '(4) an instrument result is adopted once into an owned item, its unclamped truth 1.4 clamped to ITEM_MAX', t ? `v${t.version} truth ${t.truth} est ${t.est}; findings +${s.player.safety.results.filter((r) => !r.from).length - f0}` : 'not adopted');
  push(0.7, 0.75);
  adoptFinishedResults(s, ctx);
  const t2 = s.player.safety.items['T-HONEY'];
  check(t2.version === 2 && t2.truth === 0.7 && t2.est === 0.75 && !t2.measured, '(4) a second result for the same instrument is its next version (new truth and estimate, not yet validated)', `v${t2.version} truth ${t2.truth}`);
  // R4's version result: a Δ in logit units on the programme's main item (AG08: Propensity evals, owned at the start).
  const p0 = { ...s.player.safety.items['T-PROP'] };
  log.push({ id: log.length + 1, node: 'line:AG08', programme: 'AG08', kind: 'version', outcome: 'result', est: 0.2, estSd: 0.1, truth: 0.3, odds: 1, teamMonths: 3, day: s.time.day, tested: { ai: 0, human: 1 } });
  adoptFinishedResults(s, ctx);
  const p1 = s.player.safety.items['T-PROP'];
  const lg = (x: number) => Math.log(x / (1 - x));
  check(p1.version === p0.version + 1 && near(lg(p1.est) - lg(p0.est), 0.2, 1e-9) && near(lg(p1.truth) - lg(p0.truth), 0.3, 1e-9) && p1.estSd > p0.estSd * p1.est * (1 - p1.est) / (p0.est * (1 - p0.est)),
    "(4) a version result moves the main instrument's estimate and truth by its Δ in logit units (a new version; the estimate's range widens by the Δ's)",
    `est ${p0.est.toFixed(3)} → ${p1.est.toFixed(3)}, truth ${p0.truth.toFixed(3)} → ${p1.truth.toFixed(3)}, v${p1.version}`);
}

finish('instrumentitems');
