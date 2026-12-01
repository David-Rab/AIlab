// Safety rework H3 (design/safety/SPEC-HARM.md 2.4; src/engine/v2/safety/safetyView.ts): the belief view reads no hidden truth, the truth view does.
// Guards: perturbing EVERY hidden value (true traits, masks, blind spots, true levels and labour, true tool efficacy and rigged items, the world's links (DL6: k̂ and the believed run view stay), the sabotage odds and tamper log (R6),
//   hidden footholds, the world's tolerance) leaves unchanged (1) every BELIEF view reading, (2) the believed act table of every site (product,
//   internal fleet, internal lane) (3) the loss-of-control risk and control readout and (4) the restrain preview; and the TRUTH view's exposure and act table DO change
//   (so the check can fail). Cost: 2 fixtures x one perturbed copy x all sites, ~3 CPU-s. Tier: quick, full.
import { publishLanes } from '../../src/engine/v2/departments/staffLanes';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TRAIT_IDS } from '../../src/data/v2/traits';
import { AGENT_USES } from '../../src/data/v2/agents';
import { deserialize } from '../../src/engine/v2/core/save';
import { internalFleets } from '../../src/engine/v2/departments/agents';

import { actSite, actTable, siteActs, type ActTable } from '../../src/engine/v2/safety/actTable';
import { alignOf } from '../../src/engine/v2/safety/align';
import { exposureTerms } from '../../src/engine/v2/safety/control';
import { controlReadout } from '../../src/engine/v2/safety/dangerView';
import { lineageOf } from '../../src/engine/v2/safety/footholds';
import { lossOfControlRisk, unstoppedHarmPerYear } from '../../src/engine/v2/safety/lossRisk';
import { BELIEF, TRUTH, type SafetyView } from '../../src/engine/v2/safety/safetyView';
import { believedRunView } from '../../src/engine/v2/safety/traits';
import { worldKRange } from '../../src/engine/v2/safety/worldK';
import { realismMean, realismRange } from '../../src/engine/v2/safety/realism';
import { instruments } from '../../src/engine/v2/safety/instruments';
import { realUseRange, validationRange } from '../../src/engine/v2/safety/validation';
import { instrumentRange } from '../../src/engine/v2/safety/readoutsInstruments';
import { methodQRange, ownedMethods } from '../../src/engine/v2/safety/methods';
import { LOOK_NOW } from '../../src/engine/v2/safety/lookNow';
import { restraintLevels } from '../../src/engine/v2/core/restraintView';
import type { DomainId, FootholdKind, GameStateV2, ModelVersion } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish } from './lib';

const DOMS: DomainId[] = ['CODE', 'RSCH', 'REASON', 'AGENCY', 'SOCIAL', 'MEDIA', 'CYBER', 'BIO', 'PHYS'];
const fixture = (n: string) => deserialize(readFileSync(join(FIXTURE_DIR, n), 'utf8'));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
/** JSON with numbers to 9 significant digits: the believed labour cancels the true G inside floating point (1e-16 noise, not a leak). */
const json = (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(9)) : v));

/** A table without the deployment / model objects (they carry true levels): rows, the site's numbers, the guards. */
function plain(t: ActTable | undefined) {
  if (!t) return null;
  const { site: a } = t;
  return { rows: t.rows, guards: t.guards, site: { usage: a.usage, layer: a.layer, contain: a.contain, monitor: a.monitor, human: a.human, controlMiss: a.controlMiss, watched: a.watched, scale: a.site.scale, autonomy: a.site.autonomy, afford: a.site.afford, rd: a.site.rd, monitored: a.monitored } };
}

/** Every act table the lab reads: each product, each internal fleet, each internal lane. */
function tables(s: GameStateV2, view: SafetyView) {
  const out: unknown[] = [];
  for (const d of s.player.deployments) {
    if (d.status === 'withdrawn') continue;
    if (d.channel !== 'internal') { out.push(plain(actTable(s, { deploymentId: d.id }, view))); continue; }
    for (const fl of internalFleets(s)) out.push(plain(actTable(s, { deploymentId: d.id, versionId: fl.v.id, usage: fl.usage }, view)));
  }
  for (const u of AGENT_USES) {
    const a = actSite(s, { use: u }, view);
    out.push(a ? { use: u, rows: siteActs(s, a, view) } : null);
  }
  return out;
}

/** Every reading of a view on every model, then the tables built on it. */
function readings(s: GameStateV2, view: SafetyView) {
  const models = s.player.models.versions.map((v) => ({
    id: v.id,
    traits: TRAIT_IDS.map((t) => [view.trait(s, v, t), view.traitSd(s, v, t), view.legible(s, v, t), view.probe(s, v, t)]),
    mis: view.mis(s, v), level: view.level(s, v), levels: DOMS.map((d) => view.domainLevel(s, v, d)),
    contain: view.contain(s, v), gate: view.gate(s), footholds: view.footholds(s, v), exposure: exposureTerms(s, v, view),
    parts: view.rdParts(s).map((p) => [p.slot, p.v.id, p.share]),
  }));
  // DL6: what the lab believes about the world's k (k̂, its range, the believed run view's link strengths).
  // DL7: what the lab believes about organism realism (r̂, its range) and the validation readouts built on it.
  const realism = [s.player.safety.realism, realismMean(s), realismRange(s), realUseRange(s, 14, 20), s.player.models.versions.map((v) => instruments(s).map((t) => [instrumentRange(s, t, v), validationRange(s, t, v)])), ownedMethods(s).map((m) => methodQRange(s, m))];
  return json({ rdShare: view.rdShare(s), models, tables: tables(s, view), worldK: [s.player.safety.worldK, worldKRange(s), believedRunView(s, undefined).w], realism });
}

/** Perturb every hidden value of the state (a copy): the truth moves, what the player can see does not. */
function perturb(s: GameStateV2): GameStateV2 {
  const p = clone(s);
  for (const a of Object.keys(p.hidden.agendaEfficacy)) p.hidden.agendaEfficacy[a as keyof typeof p.hidden.agendaEfficacy] = 0.05;
  for (const t of Object.values(p.player.safety.items)) Object.assign(t, { truth: 0.05, rigged: true });
  // R6: the safety jobs' sabotage odds (true traits) and research's tamper log are engine-only.
  const all = Object.fromEntries(TRAIT_IDS.map((k) => [k, 1]));
  p.player.safety.sabotageOdds.safetyRe.attempts = all;
  p.player.safety.sabotageOdds.safetySci = { attempts: all, uncaught: 1, caught: 0 };
  p.player.research.tamper.push({ id: 999, day: p.time.day, node: 'T-HONEY', programme: 'AG08', job: 'safetySci', outcome: 'uncaught' });
  for (const v of p.player.models.versions) {
    const al = alignOf(p, v.id);
    for (const k of TRAIT_IDS) { al.masks[k] = { BB: 0.9, COT: 0.9, WB: 0.9 }; al.traitsTrue[k] = Math.min(1, al.traitsTrue[k] + 0.3); }
    al.blindSpots = [...new Set([...al.blindSpots, ...(['B-TEST', 'B-INT'] as const)])];
    v.Lg += 2;
    v.G += 0.8;
    const dg = v as ModelVersion & { domainDg?: Partial<Record<DomainId, number>> };
    dg.domainDg = Object.fromEntries(DOMS.map((d) => [d, (dg.domainDg?.[d] ?? 0) + 0.8]));
    for (const d of DOMS) v.domains[d] += 2;
    // Hidden footholds of every kind in the lineage (the lab has not found them).
    for (const kind of ['backdoor', 'hiddenCompute', 'exfiltratedCopy', 'steeredSuccessor'] as FootholdKind[]) {
      p.player.safety.footholds.push({ id: `HX-${v.id}-${kind}`, kind, versionId: v.id, lineage: lineageOf(p, v), day: p.time.day, acts: 1, severity: 3, size: 0.4, status: 'hidden', ...(kind === 'steeredSuccessor' ? { delta: { SCHEME: 0.2 }, ref: v.id } : {}) });
    }
  }
  for (const f of p.player.safety.footholds) if (f.status === 'hidden') f.size *= 1.7;
  // DL6: the world's links (k and every draw) are hidden; k̂ reads results only.
  p.hidden.links = { k: p.hidden.links.k * 1.35, w: Object.fromEntries(Object.entries(p.hidden.links.w).map(([e, w]) => [e, w * 1.6])) };
  p.hidden.organismRealism = 1.0 - (p.hidden.organismRealism ?? 0.7) + 0.4; // DL7: the world's organism realism is hidden; r̂ reads readings only
  p.hidden.toleranceNoise = (p.hidden.toleranceNoise ?? 0) + 0.15;
  p.hidden.doomThreshold = Math.min(0.9, p.hidden.doomThreshold + 0.1);
  publishLanes(p);
  return p;
}

for (const fx of ['day400.json', 'day900.json']) {
  const s = fixture(fx);
  // The control layer on every internal deployment, so containment and review count in the readings.
  s.player.safety.staff.edits.control = 'defer10';
  // Beliefs (visible to the player) high enough that the risk readout is not zero in both arms.
  for (const v of s.player.models.versions) for (const k of TRAIT_IDS) alignOf(s, v.id).beliefs[k] = { ...alignOf(s, v.id).beliefs[k], est: 0.6, sd: 0.15 };
  publishLanes(s);
  const p = perturb(s);
  const label = `H3 (${fx})`;
  const b0 = readings(s, BELIEF);
  const b1 = readings(p, BELIEF);
  check(b0 === b1, `${label}: perturbing every hidden value leaves the belief view's readings (traits, levels, oversight, footholds, exposure) and the believed act tables of every site unchanged`, b0 === b1 ? `${b0.length} chars compared` : firstDiff(b0, b1));
  const r0 = lossOfControlRisk(s);
  const r1 = lossOfControlRisk(p);
  const c0 = controlReadout(s);
  const c1 = controlReadout(p);
  check(json(r0) === json(r1) && !!r0, `${label}: the loss-of-control risk readout is unchanged (p ${r0?.p.toFixed(4)} -> ${r1?.p.toFixed(4)}, range ${r0?.lo.toFixed(4)}-${r0?.hi.toFixed(4)})`);
  check(json([c0.mis, c0.oversight, c0.F, c0.exposure, unstoppedHarmPerYear(s)]) === json([c1.mis, c1.oversight, c1.F, c1.exposure, unstoppedHarmPerYear(p)]),
    `${label}: the control readout and the unstopped harm per year are unchanged`);
  // L7: the "look into this now" preview (queue, days, expected range after) reads beliefs and the lab's own queue only.
  const live = s.player.models.versions.filter((v) => v.status !== 'retired').slice(0, 3);
  const lp0 = json(live.map((v) => LOOK_NOW.preview(s, { versionId: v.id })));
  const lp1 = json(live.map((v) => LOOK_NOW.preview(p, { versionId: v.id })));
  check(lp0 === lp1 && live.length > 0, `${label}: the look-into-this-now preview is unchanged by every hidden value`, lp0 === lp1 ? `${lp0.length} chars compared` : firstDiff(lp0, lp1));
  // L4: the restrain preview (every level of the AI staff and of each product) reads beliefs, measured levels and the lab's own state only.
  const ids = ['staff', ...s.player.deployments.filter((d) => d.channel !== 'internal' && d.channel !== 'open' && d.status !== 'withdrawn').map((d) => d.id)];
  const rp0 = json(ids.map((id) => restraintLevels(s, id)));
  const rp1 = json(ids.map((id) => restraintLevels(p, id)));
  check(rp0 === rp1 && rp0.length > 100, `${label}: the restrain preview (stop per act group, slowdown, compute, people, risk at every level) is unchanged by every hidden value`, rp0 === rp1 ? `${rp0.length} chars compared` : firstDiff(rp0, rp1));
  // The check can fail: the truth view moves under the same perturbation (exposure, the truth act tables).
  const t0 = readings(s, TRUTH);
  const t1 = readings(p, TRUTH);
  const vi = s.player.models.versions.findIndex((x) => x.status !== 'retired');
  const e0 = exposureTerms(s, s.player.models.versions[vi], TRUTH).exposure;
  const e1 = exposureTerms(p, p.player.models.versions[vi], TRUTH).exposure;
  check(t0 !== t1 && e0 !== e1 && JSON.stringify(tables(s, TRUTH)) !== JSON.stringify(tables(p, TRUTH)), `${label}: the same perturbation moves the truth view (exposure ${e0.toFixed(4)} -> ${e1.toFixed(4)}) and the truth act tables`);
}

/** Where two readings first differ (for the failure line). */
function firstDiff(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `first difference at ${i}: ${a.slice(Math.max(0, i - 80), i + 60)}  VS  ${b.slice(Math.max(0, i - 80), i + 60)}`;
}

finish('viewLeak');
