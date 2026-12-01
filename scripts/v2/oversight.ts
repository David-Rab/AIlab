// E6: oversight measured in capability gaps (OOM of effective compute between the overseen model and its overseer), not
// in the research multiplier M (MODEL-V3 §11.5–11.6, research/20 F4). Monitor catch vs the Engels et al. 2025 anchor,
// tool decay above the validated capability, the control tax (Greenblatt et al. 2023), human review, and a lint: no
// safety module reads M. H4 (SPEC-HARM §2.3, CHOICES B1): constructed cases of the one stop function (safety/stop.ts):
// coverage 0 adds nothing, same-lineage collusion ×0.6, legible vs unreadable reasoning 95 / 60, the probe route, control
// on the watched part, backdoor reach on internal acts only, truth and belief views with equal inputs give equal stops,
// a restraint passed as an argument changes the stop without touching state.
// Guards: safety/stop.ts, incidents.ts restraint builders. Cost: no sim; one newGame cloned + 3 world newGames for the
// level map, < 3 CPU-s; tier quick.
import { setControl } from '../../src/engine/v2/safety/safeguards';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AG05_OVERSIGHT, ENGELS_400, MONITOR_CATCH_BASE, OOM_PER_400_ELO } from '../../src/data/v2/oversight';
import { LEVEL_KNOTS } from '../../src/data/v2/calibration';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { labourOf, resetSafetyLabour, resetWorkContext } from '../../src/engine/v2/departments/workfit';
import { agentsView } from '../../src/engine/v2/departments/agentActions';
import { gOfLevel, gV0, levelKnotsG, levelOfG } from '../../src/engine/v2/core/capScale';
import { controlProtocol, oversightGap, useControl, versionOom } from '../../src/engine/v2/safety/oversight';
import { NO_RESTRAINT, stop, type Restraint, type StopParts, type WatcherPart } from '../../src/engine/v2/safety/stop';
import { BELIEF, TRUTH, type SafetyView } from '../../src/engine/v2/safety/safetyView';
import { HUMAN_REVIEW } from '../../src/data/v2/danger';
import { gapFactor, monitorCatchAt } from '../../src/engine/v2/core/traitInputs';
import { decayOom, levelOfOom, oomOfLevel } from '../../src/engine/v2/core/capScale';
import { decayAt, instrumentStrength, itemDef } from '../../src/engine/v2/safety/instruments';
import { sightLimit, trueSightLimit } from '../../src/engine/v2/safety/sightLimit';
// SR-11: the sight limit in the shape these analyses read (U = sight limit, margin = sight limit − level).
const understanding = (s: GameStateV2) => { const r = sightLimit(s); return { U: r.L, margin: r.gap, perTrait: r.perTrait }; };
void trueSightLimit;
import type { GameStateV2, ModelVersion, TraitId } from '../../src/engine/v2/types';
import { HERE, check, finish, pushVersionCopy } from './lib';
import { alignOf } from '../../src/engine/v2/safety/align';

const proto = newGame(defaultSetupV2({ seed: 2027, world: 'tl-central', alignment: 'medium', tutorial: false }));
const fresh = () => structuredClone(proto); // one game, cloned per case
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;
function cloneVersion(s: GameStateV2, from: ModelVersion, id: string, over: Partial<ModelVersion>): ModelVersion {
  const v = { ...JSON.parse(JSON.stringify(from)), id, name: `${from.name}-${id}`, status: 'ready', ...over } as ModelVersion;
  pushVersionCopy(s, v, from.id);
  return v;
}
const reset = (s: GameStateV2) => { resetWorkContext(s); resetSafetyLabour(s); };

/** H4: the stop function at a constructed internal place: a view with given inputs (levels true; legibility, probe,
 *  containment, reach as stated), one monitor watching `watched` of the work, no humans, no spot-checks. */
interface StopCase { trait?: TraitId; legible?: number; probe?: number; contain?: number; reach?: number; watched?: number; control?: boolean; lockdown?: boolean; product?: boolean }
function caseView(base: SafetyView, o: StopCase): SafetyView {
  return {
    ...base, level: (_s, v) => v.Lg, legible: () => o.legible ?? 1, probe: () => o.probe ?? 0, contain: () => o.contain ?? 0, gate: () => false,
    footholds: () => ({ hiddenCompute: 0, copies: 0, steered: 0, suspected: 0, unfoundF: 0, unfoundReach: 0, F: 0, reach: o.reach ?? 0 }),
  };
}
function stopOf(s: GameStateV2, v: ModelVersion, m: ModelVersion, o: StopCase, base: SafetyView = TRUTH): StopParts {
  const r: Restraint = { ...NO_RESTRAINT, lockdown: !!o.lockdown, control: o.control || o.contain ? 'defer10' : undefined, monitors: [{ m, watched: o.watched ?? 1 }] };
  // Containment needs a control protocol in force (stop.ts): a case with containment runs under one.
  return stop(s, { kind: 'misbehaviour', trait: o.trait ?? 'RH' }, o.product ? { internal: false, humanShare: 0 } : { internal: true, humanShare: 0 }, v, r, caseView(base, o));
}
/** The monitor watcher's part (watched 1). */
const mon = (s: GameStateV2, v: ModelVersion, m: ModelVersion, o: StopCase = {}): WatcherPart => stopOf(s, v, m, { ...o, watched: 1 }).watchers.find((x) => x.who === 'monitor')!;

// ───────────── the level ↔ OOM map ─────────────
{
  const s = fresh();
  const w = s.hidden.timeline;
  const trip = [0.5, 3, 5, 7.5, 10, 11, 12, 13, 14.5].every((L) => near(levelOfOom(w, oomOfLevel(w, L)), L, 1e-9));
  check(trip && near(oomOfLevel(w, LEVEL_KNOTS[0]), 0, 1e-12), 'map: oomOfLevel is the inverse of λ(G) (round trip on 0.5 … 14.5; V0 = 0 OOM)');
  check([0, 1.5, 3, 6, 9].every((x) => near(levelOfOom(w, x), levelOfG(w, gV0(w) + x))), 'map: levelOfOom(x) = λ(G_V0 + x)');
}

// ───────────── RD-U02: one λ (oomOfLevel = gOfLevel − G_V0; versionOom = G − G_V0) ─────────────
{
  // One λ in every world: oomOfLevel = gOfLevel - G_V0, exactly (the per-world timeline is the only input; seed 2027, the draws differ by world).
  let oneSource = true;
  for (const world of ['tl-fast', 'tl-central', 'tl-slow'] as const) {
    const w = newGame(defaultSetupV2({ seed: 2027, world, alignment: 'medium', tutorial: false })).hidden.timeline;
    for (let L = 0; L <= 16; L += 0.25) oneSource &&= oomOfLevel(w, L) === gOfLevel(w, L) - gV0(w);
  }
  check(oneSource, 'RD-U02: oomOfLevel = gOfLevel − G_V0 on L 0 … 16 (3 worlds)');
  const s = fresh();
  const w = s.hidden.timeline;
  const v0 = s.player.models.versions[0];
  const asiG = levelKnotsG(w)[4];
  const a = cloneVersion(s, v0, 'u02a', { G: asiG + 0.5, Lg: 15 });
  const b = cloneVersion(s, v0, 'u02b', { G: asiG + 2, Lg: 15 });
  check(near(versionOom(s, a), asiG + 0.5 - gV0(w)) && versionOom(s, b) - versionOom(s, a) > 1.4, 'RD-U02: two post-ASI models get different versionOom (true G − G_V0)',
    `${versionOom(s, a).toFixed(3)} vs ${versionOom(s, b).toFixed(3)}`);
  const sub = [0.5, 3, 7, 11, 14.5].every((L) => near(versionOom(s, { ...v0, G: gOfLevel(w, L), Lg: L }), oomOfLevel(w, L), 1e-9));
  check(sub, 'RD-U02: below λ 15 versionOom (G − G_V0) equals the old λ⁻¹(Lg) − G_V0');
}

// ───────────── (a) monitor catch rate vs the capability gap (Engels et al. 2025) ─────────────
{
  const gaps = [0, 0.5, 1, 2, 4, OOM_PER_400_ELO, 9, 12];
  const c = gaps.map(monitorCatchAt);
  check(c.every((x, i) => i === 0 || x < c[i - 1]), 'catch: a monitor\'s catch falls with the capability gap (0 → 12 OOM)', c.map((x) => x.toFixed(3)).join(' '));
  check(near(monitorCatchAt(0), MONITOR_CATCH_BASE) && near(monitorCatchAt(OOM_PER_400_ELO), ENGELS_400.backdoorCode, 1e-12),
    'catch: 85% with no gap; Engels\' Backdoor Code 10% at the mapped 400-Elo gap (6.8 OOM)', `${monitorCatchAt(OOM_PER_400_ELO).toFixed(4)}`);
  check(monitorCatchAt(OOM_PER_400_ELO) >= 0.09 && monitorCatchAt(OOM_PER_400_ELO) <= 0.52, 'catch: within Engels\' 9–52% band at 400 Elo');
  check(Math.abs(monitorCatchAt(1) - 0.62) < 0.01, 'catch: a monitor ≈ 1 OOM weaker catches ≈ 62% (Greenblatt et al. 2023: GPT-3.5 trusted monitoring GPT-4)', monitorCatchAt(1).toFixed(3));

  // On real versions: levels → gap in OOM → the monitor watcher's flag in the one stop function (safety/stop.ts).
  const s = fresh();
  const w = s.hidden.timeline;
  const v0 = s.player.models.versions[0];
  const hi = cloneVersion(s, v0, 'VH', { baseId: 'B-hi' });
  hi.Lg = 12;
  const mons = [12, 11, 10, 8, 5].map((L, i) => { const m = cloneVersion(s, v0, `VM${i}`, { baseId: `B-m${i}` }); m.Lg = L; return m; });
  const rates = mons.map((m) => mon(s, hi, m));
  check(rates.every((r, i) => i === 0 || r.flagged < rates[i - 1].flagged) && rates[0].gapOom === 0,
    'catch: on versions, the monitor\'s flag falls as its level drops below the watched model\'s (L 12 watched by L 12 → 5)',
    rates.map((r) => `${r.flagged.toFixed(2)} (${r.gapOom.toFixed(1)} OOM)`).join(', '));
  const g = oversightGap(w, 12, 10);
  check(near(rates[2].gapOom, g.oom) && near(rates[2].flagged, monitorCatchAt(g.oom)) && near(g.elo, (g.oom * 400) / OOM_PER_400_ELO) && g.levels === 2,
    'catch: the flag reads the gap in OOM (levels and Elo as readouts); fully legible reasoning, no probe: flag = catchAt(gap)', `L12 vs L10: ${g.oom.toFixed(2)} OOM, ${g.levels} levels, ${Math.round(g.elo)} Elo`);
  const xHi = oomOfLevel(w, 15);
  const L400 = levelOfOom(w, xHi - OOM_PER_400_ELO);
  const m400 = cloneVersion(s, v0, 'V400', { baseId: 'B-400' });
  m400.Lg = L400;
  const top = cloneVersion(s, v0, 'VT', { baseId: 'B-top' });
  top.Lg = 14.9999;
  check(Math.abs(mon(s, top, m400).flagged - ENGELS_400.backdoorCode) < 0.002, 'catch: a monitor 400 Elo (6.8 OOM) below an ASI-level model flags 10%', `monitor L ${L400.toFixed(2)}`);

  // H4 (SPEC-HARM §2.3, CHOICES B1): constructed cases of the one stop function.
  const copy = cloneVersion(s, hi, 'VC', {});
  const coll = mon(s, hi, copy, { trait: 'SCHEME' });
  const plain = mon(s, hi, copy, { trait: 'RH' });
  check(coll.copy && plain.gapOom === 0 && near(coll.flagged, plain.flagged * 0.6), 'H4 collusion: a same-lineage watcher flags collusion-relevant acts ×0.6 (Greenblatt Table 6)', `${plain.flagged.toFixed(3)} → ${coll.flagged.toFixed(3)}`);
  check(near(mon(s, hi, copy, { trait: 'SCHEME', lockdown: true }).flagged, plain.flagged * 0.8), 'H4 collusion: comms lockdown halves the same-lineage penalty (×0.8)');
  check(near(mon(s, hi, mons[2], { trait: 'SCHEME' }).flagged, mon(s, hi, mons[2], { trait: 'RH' }).flagged), 'H4 collusion: a watcher from another base has no penalty');
  const leg = mon(s, hi, mons[2], { legible: 1 }).flagged;
  const unr = mon(s, hi, mons[2], { legible: 0 }).flagged;
  check(near(leg / unr, 0.95 / 0.6), 'H4 B1: legible vs unreadable reasoning: the watcher\'s catch in the ratio 95 / 60 (Baker et al. 2025)', `${leg.toFixed(3)} / ${unr.toFixed(3)} = ${(leg / unr).toFixed(4)}`);
  const pr = mon(s, hi, mons[2], { probe: 0.5 }).flagged;
  check(near(pr, 1 - (1 - leg) * 0.5), 'H4 B1: an owned internals instrument adds a probe route: flag = 1 − (1 − catchAt·legible)(1 − probe)');
  const p0 = stopOf(s, hi, mons[2], { watched: 0, probe: 0.5 });
  const p1 = stopOf(s, hi, mons[2], { watched: 0.4 });
  check(p0.caught === 0 && p0.stop === 0 && near(p1.caught, 0.4 * leg), 'H4 coverage: a monitor watching nothing adds nothing (probe, control and all); caught = watched × flagged × acted on',
    `watched 0: ${p0.caught}; watched 0.4: ${p1.caught.toFixed(3)}`);
  const pc = stopOf(s, hi, mons[2], { watched: 0, control: true });
  check(pc.caught === 0, 'H4 coverage: a control protocol with nothing watched stops nothing (it acts on the monitors\' flags)');
  const c1 = stopOf(s, hi, mons[2], { watched: 1, control: true });
  check(near(c1.caught, 1 - (1 - leg) * (0.17 / 0.38)), 'H4 control: on the watched part, flags × Greenblatt\'s miss multiplier (0.17 / 0.38)', c1.caught.toFixed(4));
  const r0 = stopOf(s, hi, mons[2], { watched: 1, contain: 0.5 });
  const r1 = stopOf(s, hi, mons[2], { watched: 1, contain: 0.5, reach: 0.4 });
  check(near(r1.block, r0.block * 0.6) && near(r1.caught, r0.caught * 0.6) && r0.block === 0.5, 'H4 reach: a backdoor\'s reach 0.4 bypasses 40% of the block and of the catch on an internal act',
    `block ${r0.block.toFixed(3)} → ${r1.block.toFixed(3)}, caught ${r0.caught.toFixed(3)} → ${r1.caught.toFixed(3)}`);
  const prod = stopOf(s, hi, mons[2], { watched: 1, contain: 0.5, reach: 0.4, product: true });
  check(near(prod.block, 0.5) && near(prod.caught, r0.caught), 'H4 reach: none on a product');
  // Truth and belief views with equal inputs give equal stops; restraint as an argument, no state touched.
  const inputs = { legible: 0.7, probe: 0.2, contain: 0.3, reach: 0.1 };
  const before = JSON.stringify(s);
  let same = true;
  for (const ctl of [false, true]) for (const watched of [0, 0.3, 1]) for (const trait of ['RH', 'SCHEME', 'POWER'] as TraitId[]) {
    const a = stopOf(s, hi, copy, { ...inputs, watched, control: ctl, trait }, TRUTH);
    const b = stopOf(s, hi, copy, { ...inputs, watched, control: ctl, trait }, BELIEF);
    same &&= JSON.stringify(a) === JSON.stringify(b);
  }
  check(same, 'H4 views: the truth and the belief view with equal inputs give equal stops (one code path)');
  const rA = stopOf(s, hi, mons[2], { watched: 0.2 });
  const rB = stopOf(s, hi, mons[2], { watched: 0.9, control: true });
  check(rB.stop > rA.stop && JSON.stringify(s) === before, 'H4 restraint: a hypothetical restraint passed as an argument changes the stop and leaves the state untouched',
    `${rA.stop.toFixed(3)} → ${rB.stop.toFixed(3)}`);
}

// ───────────── (b) instrument decay above the validated capability ─────────────
{
  const s = fresh();
  const w = s.hidden.timeline;
  const t = s.player.safety.items['T-PROP']; // AG08, v2 M½ 25 (SAR), k 1 (a start instrument, built on V0)
  const xs = [0, 2, 4, 6, 8, 10, 12];
  const str = xs.map((x) => instrumentStrength(s, t, x, false));
  check(str.every((x, i) => i === 0 || x < str[i - 1]), 'decay: an instrument\'s strength falls as the overseen model grows past its validated capability (0 → 12 OOM)', str.map((x) => x.toFixed(3)).join(' '));
  // oHalf is item data in OOM (data/v2/safetyItems.ts: AG08 4.218, white-box AG02/AG09 10.018, from v2's M½ 25 / 250; the AG07
  // safeguards 4.678 stay on the old techniques until R5c). The checks are the shape: half strength exactly at oHalf on every
  // start instrument, and the white-box ones hold to a higher gap than the behavioural ones and the monitor safeguard.
  const oh = (id: string) => itemDef({ id }).decay?.oHalf ?? NaN;
  const tools = ['T-PROP', 'T-PROBE', 'T-COTMON'].map((id) => s.player.safety.items[id]);
  check(tools.every((x) => !!x && near(decayAt(s, x, oh(x.id), false), 0.5, 1e-9) && oh(x.id) > 0 && oh(x.id) < 15),
    'decay: every start instrument has half strength at its oHalf (0 < oHalf < 15 OOM)', tools.map((x) => `${x?.id} ${oh(x?.id ?? '')}`).join(', '));
  const tmon = s.player.safety.techniques['T-TMON'];
  check(oh('T-PROP') <= tmon.oHalf && tmon.oHalf < oh('T-PROBE') && tmon.oHalf < oh('T-COTMON'),
    'decay: the white-box instruments (probes, CoT monitors) stay valid to a larger gap than the behavioural ones and the monitor safeguard (AG08 ≤ AG07 < AG02/AG09)');
  // Re-validation on a more capable model moves the gap's origin: the same model is seen better.
  const x = oomOfLevel(w, 12.5);
  const before = instrumentStrength(s, t, x, false);
  t.built = { on: t.built.on, oom: t.built.oom + 1 };
  check(instrumentStrength(s, t, x, false) > before, 'decay: validating on a model 1 OOM more capable restores strength on the same model', `${before.toFixed(3)} → ${instrumentStrength(s, t, x, false).toFixed(3)}`);
  check(decayOom(50, 1e9, 1) === 1 && decayOom(50, 3, 0) === 1, 'decay: k = 0 or oHalf = ∞ never decays');
  // AG05: Engels' debate rate per 400-Elo gap above an overseer at the SC level; the Debate item carries the overseer credit.
  const deb = { ...t, id: 'T-DEBATE' };
  const xo = oomOfLevel(w, 10) + AG05_OVERSIGHT.debateCreditOom;
  check(near(decayAt(s, deb, xo, false), 1) && near(decayAt(s, deb, xo + OOM_PER_400_ELO, false), ENGELS_400.debate, 1e-12),
    'decay: AG05 scalable oversight = 1 at the overseer\'s level (+ Debate\'s credit), Engels\' debate 51.7% at a 400-Elo gap above it');
  // U is computed on levels through the OOM map (no M): it still exists and lies in [0, 15].
  const u = understanding(s);
  check(u.U >= 0 && u.U <= 15 && Number.isFinite(u.margin), 'understanding: U and its margin computed in levels', `U ${u.U}, margin ${u.margin}`);
}

// ───────────── (c) human review falls with the gap above expert humans ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  const human = () => stop(s, { kind: 'misbehaviour', trait: 'RH' }, { internal: true, humanShare: 1 }, v, { ...NO_RESTRAINT, review: 1 }, caseView(TRUTH, {})).watchers.find((x) => x.who === 'human')!.flagged / HUMAN_REVIEW;
  const f = [5, 10, 11, 12, 13.5, 15].map((L) => { v.Lg = L; return human(); });
  check(f[0] === 1 && f[1] === 1 && f.slice(1).every((x, i) => i === 0 || x < f[i]), 'human review: full below expert-human level (L 10), then falls with the gap',
    f.map((x) => x.toFixed(3)).join(' '));
  check(near(gapFactor(OOM_PER_400_ELO), ENGELS_400.backdoorCode / MONITOR_CATCH_BASE), 'human review: the monitor rule as a factor');
}

// ───────────── (e) control tax on AI labour, and control raises catch ─────────────
{
  const p = controlProtocol(1);
  check(near(p.usefulness, 0.93) && near(p.missMult, 0.17 / 0.38) && near(controlProtocol(0).usefulness, 0.97) && near(controlProtocol(0.5).usefulness, 0.95),
    'control: Greenblatt trusted monitoring with 10% deferral: 93% usefulness at a 1-OOM-weaker trusted model, 97% with no gap; misses ×0.45',
    `u(1 OOM) ${p.usefulness.toFixed(3)}, u(0) ${controlProtocol(0).usefulness.toFixed(3)}, miss ×${p.missMult.toFixed(3)}`);
  const s = fresh();
  const v = s.player.models.versions[0];
  for (const k of Object.keys(alignOf(s, v.id).traitsTrue) as TraitId[]) alignOf(s, v.id).traitsTrue[k] = 0.4;
  const internal = s.player.deployments.find((d) => d.channel === 'internal')!;
  reset(s);
  const offSwe = labourOf(s, 'SWE');
  setControl(internal, true); for (const a of Object.values(s.player.agents)) a.control = true;
  reset(s);
  // CP3: three controlLayer-era checks deleted (SR-13: control is a safeguard item with settings; its Slowdown and stop
  // rates are scripts/v2/_sr13/check.ts @ d212135c's): EXP ×0.97 / SWE ×0.93 labour, misses ×0.45, lane taxes 3% / 7%.
  // A weaker trusted monitor: the per-deferral loss grows with the gap.
  const mini = cloneVersion(s, v, 'VMINI', { baseId: 'B-mini' });
  mini.evals.measuredL = (v.evals.measuredL ?? v.Lg) - 1;
  const c1 = useControl(s, v, mini, true, false);
  check(c1.tax > 0.03 && c1.tax <= 0.07 + 1e-12, 'control tax: grows with the gap to the trusted model (between 3% and 7%)', `${c1.gapOom.toFixed(2)} OOM: ${(c1.tax * 100).toFixed(1)}%`);
  setControl(internal, false); for (const a of Object.values(s.player.agents)) delete a.control;
  reset(s);
  check(!agentsView(s).lanes.eng.control.on && near(labourOf(s, 'SWE').aiFte, offSwe.aiFte), 'control tax: none without the control layer');
}

// ───────────── lint: no safety module reads the research multiplier ─────────────
{
  const root = join(HERE, '..', '..', 'src', 'engine', 'v2');
  const files = [...readdirSync(join(root, 'safety')).filter((f) => f.endsWith('.ts')).map((f) => join(root, 'safety', f)), join(root, 'models/products.ts'), join(root, 'departments/agents.ts')];
  const bad = /\b(multiplierAt|multiplierRef|versionM|mAtLevel|mAtPm|bridgeQ|researchSpeed)\b|prodCache\??\.M\b/;
  // No exceptions: E4's successor pull replaced the lineage inheritance κ·(1 − 1/M) and reads E6's internalOversight (E7 step 0).
  const hits: string[] = [];
  for (const f of files) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      const code = l.replace(/\/\/.*$/, '');
      if (/^\s*(\*|\/\*\*)/.test(l) || !bad.test(code)) return;
      hits.push(`${f.slice(root.length + 1)}:${i + 1}`);
    });
  }
  check(hits.length === 0, 'lint: no safety module (nor the monitor catch code) reads M (multiplierAt / versionM / mAtLevel / the M bridge)', hits.join(', ') || 'none (E4 removed the lineage-inheritance read)');
}

finish('oversight');
