// The results log (SPEC-RESEARCH §2.6, R9): safety's adoption of research's finished safety projects into owned items and
// the log of what each project gave (ResultRecord, SafetyDept.results), the side finds of a finished frontier test
// (a blind spot named, a spillover insight) and publishing a result. Owner: WS2.
//
// Safety's daily step reads the new entries of research's finished-results log (cursor, safety/inputs.ts, interface I5)
// and records each once: an instrument, method or safeguard result (or the next version of an owned item) becomes an owned
// item; an unlock marks its node known; a give-up reads "nothing found" and moves no posterior (SABREAD, SPEC-RESEARCH
// §2.7: weak candidates can be bad luck or sandbagged ideas). Sabotage of safety research happens in research's own tests
// (R6, models/research.ts): a result adopted on a rigged reading is owned `rigged` with its estimate above its truth and
// leaves a corrupted-tool foothold (covert.ts noteRiggedAdoption); nothing is ever flagged as false.
import { noteRiggedAdoption } from './covert';
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { BLIND_SPOTS, BLIND_SPOT_BY_ID } from '../../../data/v2/blindSpots';
import { SAFETY_ITEM_BY_ID, programmeMainItem } from '../../../data/v2/safetyItems';
import { MAX_DROPS } from '../../../data/v2/research';
import { PROJECT_BY_ID, type TreeNodeDef } from '../../../data/v2/tree';
import { markRead, safetyInputs } from './inputs';
import { CHINA_ID, internalVersion } from '../models/labs';
import type { AgendaId, BlindSpotId, FinishedSafetyResult, GameStateV2, OwnedItem, ResultRecord, SystemCtx } from '../types';
import { setFlag } from './common';
import { jobAiShare, jobRecord } from './workPackage';
import { versionOom } from '../core/oversight';
import { addOwnInsight } from '../models/stacks';
import * as shock from '../npc/shocks';
import { instrumentKind, instrumentName } from './instruments';
import { ITEM_MAX, METHOD_MAX, adoptItem } from './items';
import { discoverBlindSpot, isDiscovered } from './blindSpots';
import { alignOf, alignOfMaybe } from './align';

/** Safety spillover: 0.024 OOM of G-equivalent know-how (was 0.02 progress-years; model v3 F3) to the player's pretraining
 *  stack, and, once published, a step of every rival's lag. Adopting an internals instrument has it with probability SPILL_P
 *  [D: today's SPILL weight; AI 2027 Agent-4]. */
const SPILL_G = 0.024;
const SPILL_P = 0.1;
/** A finished frontier test of a programme that can reveal a blind spot names it with this probability if a live model of
 *  the lab has it, a smaller one if not (SPEC-RESEARCH §2.6 [D: today's DISC weights]). */
const REVEAL_P = { present: 0.15, absent: 0.05 };

/** An item adopted today is built on the internal model (its true OOM: the decay's origin, engine state). */
const builtNow = (s: GameStateV2): OwnedItem['built'] => {
  const iv = internalVersion(s);
  return { on: iv?.id ?? null, oom: iv ? versionOom(s, iv) : 0 };
};

/** Append an entry to the results log; under the 'all' policy a new result is published as it lands (a spillover is not). */
function addRecord(s: GameStateV2, ctx: SystemCtx, rec: Omit<ResultRecord, 'published'>): ResultRecord {
  const rr: ResultRecord = { ...rec, published: false };
  s.player.safety.results.push(rr);
  if (s.player.policies.publishSafety === 'all' && rr.outcome !== 'spill') publishResult(s, ctx, rr.id);
  return rr;
}

/** The entry every project's result starts from: its log id, programme, node, candidates by source and the job's record
 *  (SR-22: `expected` = the attempt's chance it worked when it started; observed 1 for a working result). */
function projectRecord(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, fin: FinishedSafetyResult, outcome: 'adopted' | 'gaveUp'): Omit<ResultRecord, 'published'> {
  const agenda = n.agenda as AgendaId;
  return {
    id: `r${fin.id}`, programme: agenda, node: n.id, outcome, day: ctx.day, sources: { ...fin.tested, ...(fin.src ? { src: fin.src } : {}) },
    job: { ...jobRecord(s, jobAiShare(s, 'line', { agenda }), fin.odds), observed: outcome === 'adopted' ? 1 : 0 },
    ...(fin.rigged ? { rigged: true } : {}),
  };
}

/** Blind spots a live model of the lab (or its internal model) has. */
function presentBlindSpots(s: GameStateV2): Set<BlindSpotId> {
  const iv = internalVersion(s);
  const live = s.player.models.versions.filter((v) => v.status !== 'retired').flatMap((v) => alignOf(s, v.id).blindSpots);
  return new Set([...live, ...(alignOfMaybe(s, iv?.id)?.blindSpots ?? [])]);
}

/** Side finds of a finished frontier test (SPEC-RESEARCH §2.6, interface I4): each blind spot the programme can reveal
 *  (data/v2/blindSpots.ts revealedBy, SPEC-DIALS R-2) and the lab has not named is named with REVEAL_P (found on the lines that
 *  have it); an internals instrument adopted may carry a spillover insight. Each is its own entry, so each can be published. */
function sideFinds(s: GameStateV2, ctx: SystemCtx, from: ResultRecord, internals: boolean): void {
  const rng = ctx.rng('safety');
  const present = presentBlindSpots(s);
  for (const b of BLIND_SPOTS) {
    if (!b.revealedBy.includes(from.programme) || isDiscovered(s, b.id)) continue;
    if (!rng.chance(present.has(b.id) ? REVEAL_P.present : REVEAL_P.absent)) continue;
    discoverBlindSpot(s, ctx, b.id);
    addRecord(s, ctx, { id: `${from.id}:${b.id}`, programme: from.programme, node: from.node, outcome: 'discovery', blindSpot: b.id, from: from.id, day: ctx.day });
  }
  if (internals && rng.chance(SPILL_P)) {
    // The insight is the lab's own idea (known exactly), so own know-how, not the diffused level.
    addOwnInsight(s, ctx, SPILL_G, 'safety spillover', from.id);
    addRecord(s, ctx, { id: `${from.id}:spill`, programme: from.programme, node: from.node, outcome: 'spill', from: from.id, day: ctx.day });
    ctx.log('research', 'Interpretability insight speeds up training.', 2, `${from.id}:spill`);
  }
}

/** The result of an unlock node's project (a control evaluation, the base run's hazard filter, automated alignment research):
 *  the node is known. An unlock reads no trait, so it is never sabotaged (R6). Posterior a + 1. */
function unlockResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, fin: FinishedSafetyResult): void {
  const agenda = n.agenda as AgendaId;
  s.player.safety.agendas[agenda].posterior.a += 1;
  const t = (s.player.tree[n.id] ??= { status: 'known', progress: 1 });
  t.status = 'known';
  t.day = ctx.day;
  if (n.id === 'aar') setFlag(s, 'aar', ctx.day);
  ctx.log('research', `New tool: ${n.name}.`, 2, n.id);
  const rec = addRecord(s, ctx, { ...projectRecord(s, ctx, n, fin, 'adopted'), kind: 'unlock' });
  sideFinds(s, ctx, rec, false);
}

/** A give-up after MAX_DROPS weak candidates: "nothing found", no posterior moved toward failure, the attempt's team-months
 *  to the line's dead-end count. */
function gaveUp(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, fin: FinishedSafetyResult): void {
  const agenda = n.agenda as AgendaId;
  const st = s.player.safety.agendas[agenda];
  st.deadEndTM = Math.round(((st.deadEndTM ?? 0) + fin.teamMonths) * 100) / 100;
  addRecord(s, ctx, projectRecord(s, ctx, n, fin, 'gaveUp'));
  ctx.log('research', `${AGENDA_BY_ID[agenda].name}: ${n.name}: nothing found after ${MAX_DROPS} weak candidates.`, 2, `r${fin.id}`);
}

/** R5a / R5b / R5c (SPEC-RESEARCH §2.6): an instrument, method or safeguard result (or its next version) becomes an owned item:
 *  the frontier test's estimate, the candidate's truth (clamped at adoption), built on today's internal model, posterior
 *  a + 1, recorded once in the results log. R6: a result adopted on a rigged reading is owned `rigged` (its estimate above
 *  what its truth reads) and leaves a corrupted-tool foothold on the item. Then its side finds. */
export function itemResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, fin: FinishedSafetyResult, r: Pick<FinishedSafetyResult, 'est' | 'estSd' | 'truth'> & { item: string }): ResultRecord {
  s.player.safety.agendas[n.agenda as AgendaId].posterior.a += 1;
  const base = projectRecord(s, ctx, n, fin, 'adopted');
  const t = adoptItem(s, r.item, r, { day: ctx.day, built: builtNow(s), tested: base.job as OwnedItem['tested'], ...(fin.rigged ? { rigged: true } : {}) });
  if (fin.rigged) noteRiggedAdoption(s, ctx, t.id, t.est, `${fin.node}:${fin.id}`);
  const kind = SAFETY_ITEM_BY_ID[r.item].kind;
  ctx.log('research', `New ${kind}: ${instrumentName(t)}${t.version > 1 ? ` (version ${t.version})` : ''}.`, 2, t.id);
  const rec = addRecord(s, ctx, { ...base, kind: fin.kind, item: t.id, version: t.version, est: t.est, estSd: t.estSd });
  sideFinds(s, ctx, rec, kind === 'instrument' && instrumentKind(t) === 'internals');
  return rec;
}

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const P_MIN = 1e-3;

/** A version result (R4: a Δ of the programme's main item) applied to an owned item: its next version's estimate and truth
 *  are the current ones moved by the result's Δ, the estimate's sd adding in the same units (delta method). An instrument's
 *  Δ is in logit units (its 0–1 reliability); a method's in log units (its strength relative to the published effect).
 *  Adopted as the item's result (itemResult: clamp, sabotage, record). */
function itemVersion(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, t: OwnedItem, r: FinishedSafetyResult): void {
  if (SAFETY_ITEM_BY_ID[t.id]?.kind === 'method') {
    const p = (x: number) => Math.min(METHOD_MAX, Math.max(P_MIN, x));
    const est = p(t.est) * Math.exp(r.est);
    itemResult(s, ctx, n, r, { item: t.id, est, estSd: est * Math.hypot(t.estSd / p(t.est), r.estSd), truth: p(t.truth) * Math.exp(r.truth) });
    return;
  }
  const p = (x: number) => Math.min(ITEM_MAX, Math.max(P_MIN, x));
  const e0 = p(t.est);
  const est = sigmoid(logit(e0) + r.est);
  const estSd = est * (1 - est) * Math.hypot(t.estSd / (e0 * (1 - e0)), r.estSd);
  itemResult(s, ctx, n, r, { item: t.id, est, estSd, truth: sigmoid(logit(p(t.truth)) + r.truth) });
}

/** Safety's daily step reads the new entries of research's finished-results log (its cursor, safety/inputs.ts,
 *  SPEC-RESEARCH §2.6, interface I5) and records each once. A version project exists only while the lab owns an item of its
 *  programme (models/tree.ts programmeProjects), so a version result improves that item. */
export function adoptFinishedResults(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  for (const r of inp.newFinished) {
    const n = PROJECT_BY_ID[r.node];
    if (!n) continue;
    if (r.outcome === 'gaveUp') gaveUp(s, ctx, n, r);
    else if (r.kind === 'version') {
      const items = s.player.safety.items;
      const main = programmeMainItem(r.programme, (id) => !!items[id]);
      if (main) itemVersion(s, ctx, n, items[main.id], r);
    } else if ((r.kind === 'instrument' || r.kind === 'method' || r.kind === 'safeguard') && r.item) itemResult(s, ctx, n, r, { ...r, item: r.item });
    else unlockResult(s, ctx, n, r);
  }
  markRead(s, inp, 'finished');
}

/**
 * Publish a result (the Publish action; the 'all' policy as it lands): it joins the world's published knowledge. A published
 * discovery tells the world the blind spot exists (knowledge.namedBlindSpots); a published spillover leaks capability (every
 * rival's and China's lag falls a fixed small step).
 */
export function publishResult(s: GameStateV2, ctx: SystemCtx, id: string): void {
  const rec = s.player.safety.results.find((r) => r.id === id);
  if (!rec || rec.published) return;
  rec.published = true;
  s.knowledge.publishedResults.push(rec.id);
  if (rec.outcome === 'discovery' && rec.blindSpot && !s.knowledge.namedBlindSpots.includes(rec.blindSpot)) {
    s.knowledge.namedBlindSpots.push(rec.blindSpot);
    ctx.log('research', `You published ${BLIND_SPOT_BY_ID[rec.blindSpot].name}: the world knows this failure mode exists.`, 2, rec.id);
  }
  if (rec.outcome === 'spill') {
    // N6: every active lab's lag falls a fixed small step (npc/shocks.ts spill).
    for (const m of shock.spillMoves(s)) {
      m.lab.npc.d -= m.days;
      ctx.cause(`${m.lab.core.id}.lag`, -m.days, 'safety spillover', m.lab.core.id === CHINA_ID ? `${CHINA_ID}:${rec.id}` : rec.id);
    }
  }
}
