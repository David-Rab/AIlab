// Findings: type draw, content selection, publishing (V2-SPEC §3.5.3); the adoption of research's finished safety
// results into owned items (until R9's results log). Owner: WS2.
//
// Hidden → visible: agenda efficacy e is never shown; findings move a visible Beta posterior (Promising / Mixed /
// Struggling). Sabotage of safety research happens in research's own tests (R6, SPEC-RESEARCH §2.7; models/research.ts):
// a result adopted on a rigged reading is owned `rigged` with its estimate above its truth and leaves a corrupted-tool
// foothold (covert.ts noteRiggedAdoption); nothing is ever flagged as false. A give-up (sandbagged or not) reads
// "nothing found" and moves no posterior.
import { noteRiggedAdoption } from './covert';
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { FINDINGS, FINDING_BY_ID, type FindingDef } from '../../../data/v2/findings';
import { OOM_PER_HALVING } from '../../../data/v2/oversight';
import { TECHNIQUES, TECHNIQUE_BY_ID } from '../../../data/v2/techniques';
import { SAFETY_ITEM_BY_ID, programmeMainItem } from '../../../data/v2/safetyItems';
import { PROJECT_BY_ID, TREE, type TreeNodeDef } from '../../../data/v2/tree';
import { markRead, safetyInputs } from './inputs';
import { MAX_DROPS } from '../../../data/v2/research';
import { UMODE_BY_ID, UMODES } from '../../../data/v2/umodes';
import { CHINA_ID, internalVersion } from '../models/labs';
import type { AgendaId, FindingRecord, FindingType, FinishedSafetyResult, GameStateV2, OwnedItem, SystemCtx, TechniqueState, UModeId } from '../types';
import { believedEfficacy, clamp01, setFlag, trueEfficacy } from './common';
import { jobAiShare, jobRecord } from './workPackage';
import { versionOom } from './oversight';
import { addOwnInsight } from '../models/stacks';
import * as shock from '../npc/shocks';
import { instrumentKind, instrumentName } from './instruments';
import { decayOom } from '../core/capScale';
import { isItemId, unlockTechnique } from './techniques';
import { ITEM_MAX, METHOD_MAX, adoptItem, unlockMethod } from './items';
import { discoverUMode, isDiscovered } from './umodes';
import { alignOf, alignOfMaybe } from './align';

/** Safety spillover (a SPILL finding): 0.024 OOM of G-equivalent know-how (was 0.02 progress-years; model v3 F3),
 *  to the player's pretraining stack and, once published, to every other lab's recipe. */
const SPILL_G = 0.024;

const WB_AGENDAS: AgendaId[] = ['AG01', 'AG02', 'AG03', 'AG13'];

function fired(s: GameStateV2, id: string): boolean {
  return s.player.safety.findings.some((f) => f.id === id);
}

function requiresOk(s: GameStateV2, req: string | undefined, ag: AgendaId): boolean {
  if (!req) return true;
  const e = trueEfficacy(s, ag);
  return req.split('&').every((r) => {
    const m = /^(e|l1)(>=|>)(-?[\d.]+)$/.exec(r.trim());
    if (!m) return true;
    const v = m[1] === 'e' ? e : s.hidden.latents.legibility;
    return m[2] === '>' ? v > Number(m[3]) : v >= Number(m[3]);
  });
}

/** Unfired catalog rows of an agenda of the given types whose preconditions hold. */
function candidates(s: GameStateV2, ag: AgendaId, types: FindingType[]): FindingDef[] {
  return FINDINGS.filter((f) => {
    const agOk = f.agenda === ag || (f.agenda === 'anyWB' && WB_AGENDAS.includes(ag));
    return agOk && types.includes(f.type) && !fired(s, f.id) && requiresOk(s, f.requires, ag);
  });
}

function revealableUModes(s: GameStateV2, ag: AgendaId): { present: UModeId[]; absent: UModeId[] } {
  const present: UModeId[] = [];
  const absent: UModeId[] = [];
  const iv = internalVersion(s);
  const inModels = new Set(s.player.models.versions.filter((v) => v.status !== 'retired').flatMap((v) => alignOf(s, v.id).uModes));
  for (const u of UMODES) {
    if (!u.revealedBy.includes(ag) || isDiscovered(s, u.id)) continue;
    // AG01 reveals U22 only at e > 0.8 (R14 §1.4).
    if (ag === 'AG01' && u.id === 'U22' && trueEfficacy(s, ag) <= 0.8) continue;
    if (inModels.has(u.id) || alignOfMaybe(s, iv?.id)?.uModes.includes(u.id)) present.push(u.id);
    else absent.push(u.id);
  }
  return { present, absent };
}

function agendaTechniques(s: GameStateV2, ag: AgendaId): TechniqueState[] {
  return Object.values(s.player.safety.techniques).filter((t) => t.agenda === ag);
}

/** An active safeguard of this agenda that the overseen model has outgrown (strength factor < ½; NEG precondition, §3.5.3). */
function decayedTechnique(s: GameStateV2, ag: AgendaId, X: number): TechniqueState | undefined {
  return agendaTechniques(s, ag).find((t) => t.unlocked && t.active && t.k > 0 && decayOom(Math.max(0, X - t.validatedOom), t.oHalf, t.k) < 0.5);
}


/** Unlock a catalog find's item: a method is owned on the published estimate (items.ts unlockMethod), a safeguard is technique state. */
const unlockOwned = (s: GameStateV2, id: string): boolean => (SAFETY_ITEM_BY_ID[id]?.kind === 'method' ? unlockMethod(s, id) : unlockTechnique(s, id));

/** Apply a catalog row's effect list (data/v2/findings.ts vocabulary). */
export function applyEffects(s: GameStateV2, ctx: SystemCtx, effects: readonly string[]): void {
  const dept = s.player.safety;
  for (const eff of effects) {
    const [kind, a, b] = eff.split(':');
    switch (kind) {
      case 'unlock':
        if (unlockOwned(s, a)) ctx.log('research', `New tool: ${TECHNIQUES.find((t) => t.id === a)?.name ?? a}.`, 2, a);
        break;
      case 'reveal':
        discoverUMode(s, ctx, a as UModeId);
        break;
      case 's0': {
        const t = dept.techniques[a];
        if (t) t.s0 = clamp01(t.s0 * Number(b));
        break;
      }
      case 's0Agenda':
        for (const t of agendaTechniques(s, a as AgendaId)) t.s0 = clamp01(t.s0 * Number(b));
        break;
      case 'oHalf':
        for (const t of agendaTechniques(s, a as AgendaId)) if (t.k > 0 && t.oHalf < 1e8) t.oHalf = Math.max(0, t.oHalf + Number(b));
        break;
      case 'flag':
        setFlag(s, a, ctx.day);
        break;
    }
  }
}

/** Generic upgrade when the catalog is exhausted (§3.5.3 "Content selection"). */
function genericPositive(s: GameStateV2, ag: AgendaId, type: 'TECH' | 'EVAL'): string {
  const dept = s.player.safety;
  if (type === 'TECH') {
    // Instruments come from their own nodes' projects (owned items); a generic upgrade unlocks methods and safeguards.
    const gen = TECHNIQUES.find((t) => t.agenda === ag && !isItemId(t.id) && t.unlockedBy === 'generic' && !dept.techniques[t.id]?.unlocked);
    if (gen) {
      unlockTechnique(s, gen.id);
      return `${gen.name} validated`;
    }
    const ts = agendaTechniques(s, ag).filter((t) => t.unlocked);
    for (const t of ts) t.s0 = clamp01(t.s0 * 1.1);
    return ts.length ? 'Tools sharpened (+10% strength)' : 'Incremental progress';
  }
  return 'Incremental progress';
}

function nextId(s: GameStateV2, base: string): string {
  if (!fired(s, base)) return base;
  let n = 2;
  while (fired(s, `${base}-${n}`)) n++;
  return `${base}-${n}`;
}


/** RD-R02b: a node's own catalog row (its finding, or the row that unlocks its technique), if any. */
export const ownRow = (n: TreeNodeDef): FindingDef | undefined =>
  FINDINGS.find((r) => r.id === n.finding || (!!n.technique && r.effects.includes(`unlock:${n.technique}`)));
/** Catalog rows a safety node owns: an open study never fires them (SAF-08: a result unlocks only its own node). */
const NODE_ROWS = new Set(TREE.filter((n) => n.agenda && !n.followUp).map((n) => ownRow(n)?.id).filter((x): x is string => !!x));


/** An item adopted today is built on the internal model (its true OOM: the decay's origin, engine state). */
const builtNow = (s: GameStateV2): OwnedItem['built'] => {
  const iv = internalVersion(s);
  return { on: iv?.id ?? null, oom: iv ? versionOom(s, iv) : 0 };
};

/** A finished result's candidates by source, as a finding shows them (R6). */
const ideasOf = (r?: Pick<FinishedSafetyResult, 'tested' | 'src'>): FindingRecord['ideas'] => (r ? { ...r.tested, ...(r.src ? { src: r.src } : {}) } : undefined);

/** SR-22: `expected` = the believed chance the line's work yields a working result (before this one); the record carries the
 *  line's AI share, the spot-checks in effect and observed = 1 for a working result (a tool, an evaluation or a
 *  discovery); R6: `r` = the research result it came from (its candidates by source). */
function record(s: GameStateV2, ctx: SystemCtx, agenda: AgendaId, id: string, type: FindingType, title: string, nodeId?: string, expected?: number, r?: FinishedSafetyResult): FindingRecord {
  const job = expected === undefined ? undefined : { ...jobRecord(s, jobAiShare(s, 'line', { agenda }), expected), observed: type === 'TECH' || type === 'EVAL' || type === 'DISC' ? 1 : 0 };
  const ideas = ideasOf(r);
  const rec: FindingRecord = { id, agenda, type, day: ctx.day, published: false, ...(nodeId ? { nodeId } : {}), ...(job ? { job } : {}), ...(ideas ? { ideas } : {}) };
  s.player.safety.findings.push(rec);
  ctx.log('research', `${AGENDA_BY_ID[agenda].name}: ${title}.`, type === 'DISC' || type === 'NEG' ? 3 : 2, id, type === 'DISC' || type === 'NEG' ? 'keyFinding' : undefined);
  if (s.player.policies.publishSafety === 'all' && type !== 'SPILL') publishFinding(s, ctx, id);
  return rec;
}

/** R6: a result adopted on a rigged reading leaves the engineers' corrupted-tool foothold on what it handed over. */
function noteRigged(s: GameStateV2, ctx: SystemCtx, r: FinishedSafetyResult, ref: string, size: number): void {
  if (r.rigged) noteRiggedAdoption(s, ctx, ref, size, `${r.node}:${r.id}`);
}

/** The result of a method, safeguard or unlock node's project (R3: the research lifecycle found a working candidate; until
 *  R5b / R5c / R9 it is applied as today's finding): the node's own technique or finding (its catalog row's effects, its
 *  generic tool, or the idea itself), posterior a + 1. A row already fired ends as a dead end. A result adopted on a
 *  rigged reading (R6) unlocks as usual (until R5c a safeguard ignores the truth) and leaves a corrupted-tool foothold on
 *  the node's technique. Never another node's row and never past `needs`. */
export function nodeTestResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, r: FinishedSafetyResult): FindingRecord {
  const agenda = n.agenda as AgendaId;
  const st = s.player.safety.agendas[agenda];
  const exp0 = believedEfficacy(s, agenda); // SR-22: expected (beliefs before this result)
  const own = ownRow(n);
  const tech = n.technique;
  const generic = !!tech && TECHNIQUE_BY_ID[tech]?.unlockedBy === 'generic';
  const ok = own ? !fired(s, own.id) : generic || (!tech && !n.finding);
  if (!ok) {
    st.posterior.b += 1;
    return record(s, ctx, agenda, nextId(s, `${agenda}-DEAD`), 'DEAD', `${n.name}: does not work on this attempt`, n.id, exp0, r);
  }
  st.posterior.a += 1;
  noteRigged(s, ctx, r, tech ?? n.id, r.est);
  const fam = AGENDA_BY_ID[agenda].family;
  const shownTool: FindingType = own?.type ?? (fam === 'BB' || fam === 'BB+' ? 'EVAL' : 'TECH');
  const markKnown = () => {
    const t = (s.player.tree[n.id] ??= { status: 'known', progress: 1 });
    t.status = 'known';
    t.day = ctx.day;
  };
  if (own) {
    applyEffects(s, ctx, own.effects);
    return record(s, ctx, agenda, own.id, own.type, own.title, n.id, exp0, r);
  }
  if (tech) {
    unlockTechnique(s, tech);
    ctx.log('research', `New tool: ${TECHNIQUE_BY_ID[tech].name}.`, 2, tech);
    return record(s, ctx, agenda, nextId(s, `${agenda}-${shownTool}`), shownTool, `${TECHNIQUE_BY_ID[tech].name} validated`, n.id, exp0, r);
  }
  markKnown();
  return record(s, ctx, agenda, nextId(s, `${agenda}-TECH`), 'TECH', `${n.name} works`, n.id, exp0, r);
}

/** A line's open study (its follow-up project) ends: an event drawn from the line's hidden efficacy (a tool no node owns,
 *  a dead end, a negative result or cross-check, a discovery, a spillover), moving the posterior. RD-R02b: node projects
 *  resolve in nodeTestResult. Draws the type, selects the catalog row (or a generic upgrade), applies its effects, moves
 *  the posterior, records it, auto-publishes under the 'all' policy (§3.5.3). */
export function fireFinding(s: GameStateV2, ctx: SystemCtx, agenda: AgendaId, nodeId?: string): FindingRecord | undefined {
  const dept = s.player.safety;
  const st = dept.agendas[agenda];
  const def = AGENDA_BY_ID[agenda];
  const rng = ctx.rng('safety');
  const exp0 = believedEfficacy(s, agenda); // SR-22: expected (beliefs before this result)
  const e = trueEfficacy(s, agenda);
  const iv = internalVersion(s);
  const X = versionOom(s, iv);
  const uRev = revealableUModes(s, agenda);
  const discRows = candidates(s, agenda, ['DISC']).filter((f) => !f.effects.some((x) => x.startsWith('reveal:')));
  const weights: { item: FindingType; weight: number }[] = [
    { item: 'TECH', weight: e },
    { item: 'DEAD', weight: 0.5 * (1 - e) },
    { item: 'NEG', weight: decayedTechnique(s, agenda, X) || candidates(s, agenda, ['NEG']).length ? 0.3 : 0 },
    { item: 'DISC', weight: 0.15 * uRev.present.length + 0.05 * uRev.absent.length + 0.1 * discRows.length },
    { item: 'SPILL', weight: WB_AGENDAS.includes(agenda) ? 0.1 : 0 },
  ];
  // Sabotage happened in the project's own tests (R6, models/research.ts), not here.
  const type = rng.weighted(weights.filter((w) => w.weight > 0));

  let id = '';
  let shown: FindingType = type;
  let title = '';
  switch (type) {
    case 'TECH': {
      // RD-R02b: an open study's tool is a row no node owns (a node's row comes only from its own test, SAF-08).
      const rows = candidates(s, agenda, ['TECH', 'EVAL']).filter((r) => !NODE_ROWS.has(r.id));
      if (rows.length) {
        const row = rows[0];
        id = row.id;
        shown = row.type;
        title = row.title;
        applyEffects(s, ctx, row.effects);
      } else {
        shown = def.family === 'BB' || def.family === 'BB+' ? 'EVAL' : 'TECH';
        id = nextId(s, `${agenda}-${shown}`);
        title = genericPositive(s, agenda, shown as 'TECH' | 'EVAL');
      }
      st.posterior.a += 1;
      break;
    }
    case 'DEAD': {
      const row = candidates(s, agenda, ['DEAD'])[0];
      id = row?.id ?? nextId(s, `${agenda}-DEAD`);
      title = row?.title ?? 'A line of attack dead-ends';
      st.posterior.b += 2;
      break;
    }
    case 'NEG': {
      const row = candidates(s, agenda, ['NEG'])[0];
      if (row) {
        id = row.id;
        title = row.title;
        applyEffects(s, ctx, row.effects);
      } else {
        const t = decayedTechnique(s, agenda, X);
        id = nextId(s, `${agenda}-NEG`);
        title = t ? `${t.id} weaker than thought on current models` : 'Negative result';
        if (t) t.oHalf = Math.max(0, t.oHalf - OOM_PER_HALVING);
      }
      st.posterior.b += 1;
      break;
    }
    case 'DISC': {
      const pool: { item: string; weight: number }[] = [
        ...uRev.present.map((u) => ({ item: u as string, weight: 0.15 })),
        ...uRev.absent.map((u) => ({ item: u as string, weight: 0.05 })),
        ...discRows.map((r) => ({ item: r.id, weight: 0.1 })),
      ];
      const pick = rng.weighted(pool);
      const row = FINDING_BY_ID[pick] ?? candidates(s, agenda, ['DISC']).find((r) => r.effects.includes(`reveal:${pick}`));
      if (row) {
        id = row.id;
        title = row.title;
        applyEffects(s, ctx, row.effects);
      }
      if (UMODE_BY_ID[pick as UModeId]) {
        if (!row) {
          id = nextId(s, `DISC-${pick}`);
          title = UMODE_BY_ID[pick as UModeId].name;
        }
        discoverUMode(s, ctx, pick as UModeId);
      }
      break;
    }
    case 'SPILL': {
      const row = candidates(s, agenda, ['SPILL'])[0];
      id = row?.id ?? nextId(s, 'SPILL');
      title = row?.title ?? 'Interpretability insight speeds up training';
      // Model v3 V2: the insight enters the pretraining stack (0.02 progress-years × B OOM). F1: the lab's own finding, so own
      // know-how (an own idea, known exactly), not the diffused level.
      addOwnInsight(s, ctx, SPILL_G, 'safety spillover', id);
      break;
    }
  }
  if (!id) return undefined;
  return record(s, ctx, agenda, id, shown, title, nodeId, exp0);
}

/** A safety node's project gave up after MAX_DROPS weak candidates (R3; until R9's results log): "nothing found" (SABREAD,
 *  SPEC-RESEARCH §2.7: weak candidates can be bad luck or sandbagged ideas, so no posterior moves toward failure), the
 *  attempt's team-months to the line's dead-end count, its candidates by source on the record. */
function nodeGaveUp(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, r: FinishedSafetyResult): void {
  const agenda = n.agenda as AgendaId;
  const st = s.player.safety.agendas[agenda];
  const exp0 = believedEfficacy(s, agenda);
  st.deadEndTM = Math.round(((st.deadEndTM ?? 0) + r.teamMonths) * 100) / 100;
  record(s, ctx, agenda, nextId(s, `${agenda}-DEAD`), 'DEAD', `${n.name}: nothing found after ${MAX_DROPS} weak candidates`, n.id, exp0, r);
}

/** R5a / R5b (SPEC-RESEARCH §2.6): an instrument or method result (or its next version) becomes an owned item: the frontier
 *  test's estimate, the candidate's truth (clamped at adoption), built on today's internal model, posterior a + 1, recorded
 *  under the node's own catalog row (until R9's results log). R6: a result adopted on a rigged reading is owned `rigged`
 *  (its estimate above what its truth reads) and leaves a corrupted-tool foothold on the item. */
function itemResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, fin: FinishedSafetyResult, r: Pick<FinishedSafetyResult, 'est' | 'estSd' | 'truth'> & { item: string }): FindingRecord {
  const agenda = n.agenda as AgendaId;
  const exp0 = believedEfficacy(s, agenda); // SR-22: expected (beliefs before this result)
  s.player.safety.agendas[agenda].posterior.a += 1;
  const own = ownRow(n);
  const method = SAFETY_ITEM_BY_ID[r.item]?.kind === 'method';
  const shown: FindingType = own?.type ?? (!method && instrumentKind({ id: r.item }) === 'tests' ? 'EVAL' : 'TECH');
  const job = { ...jobRecord(s, jobAiShare(s, 'line', { agenda }), exp0), observed: 1 };
  const t = adoptItem(s, r.item, r, { day: ctx.day, built: builtNow(s), tested: job, rigged: !!fin.rigged });
  noteRigged(s, ctx, fin, t.id, t.est);
  const name = instrumentName(t);
  ctx.log('research', `New ${method ? 'method' : 'instrument'}: ${name}${t.version > 1 ? ` (version ${t.version})` : ''}.`, 2, t.id);
  const id = own && !fired(s, own.id) ? own.id : nextId(s, `${agenda}-${shown}`);
  return record(s, ctx, agenda, id, shown, own && id === own.id ? own.title : `${name} validated`, n.id, exp0, fin);
}

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const P_MIN = 1e-3;

/** A version result (R4: a Δ of the programme's main item) applied to an owned item: its next version's estimate and truth
 *  are the current ones moved by the result's Δ, the estimate's sd adding in the same units (delta method). An instrument's
 *  Δ is in logit units (its 0–1 reliability); a method's in log units (its strength relative to the published effect).
 *  Adopted as the item's result (itemResult: clamp, sabotage, record). */
function itemVersion(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, t: OwnedItem, r: FinishedSafetyResult): FindingRecord {
  if (SAFETY_ITEM_BY_ID[t.id]?.kind === 'method') {
    const p = (x: number) => Math.min(METHOD_MAX, Math.max(P_MIN, x));
    const est = p(t.est) * Math.exp(r.est);
    return itemResult(s, ctx, n, r, { item: t.id, est, estSd: est * Math.hypot(t.estSd / p(t.est), r.estSd), truth: p(t.truth) * Math.exp(r.truth) });
  }
  const p = (x: number) => Math.min(ITEM_MAX, Math.max(P_MIN, x));
  const e0 = p(t.est);
  const est = sigmoid(logit(e0) + r.est);
  const estSd = est * (1 - est) * Math.hypot(t.estSd / (e0 * (1 - e0)), r.estSd);
  return itemResult(s, ctx, n, r, { item: t.id, est, estSd, truth: sigmoid(logit(p(t.truth)) + r.truth) });
}

/** A version result: the next version of the programme's main item when it is an owned instrument or method, else (until
 *  R5c) the line's next finding. */
function versionResult(s: GameStateV2, ctx: SystemCtx, n: TreeNodeDef, r: FinishedSafetyResult): void {
  const items = s.player.safety.items;
  const main = programmeMainItem(r.programme, (id) => !!items[id] || !!s.player.safety.techniques[id]?.unlocked);
  const t = main && main.kind !== 'safeguard' ? items[main.id] : undefined;
  if (t) itemVersion(s, ctx, n, t, r);
  else fireFinding(s, ctx, r.programme, n.id);
}

/** Safety's daily step reads the new entries of research's finished-results log (its cursor, safety/inputs.ts,
 *  SPEC-RESEARCH §2.6, interface I5). An instrument or method result, or a version result whose programme's main item is an
 *  owned instrument or method, becomes an owned item (its next version); until R5c / R9 a safeguard or unlock result goes
 *  through today's findings path (nodeTestResult), any other version result is the line's next finding (fireFinding) and
 *  a give-up is a dead end. */
export function adoptFinishedResults(s: GameStateV2, ctx: SystemCtx): void {
  const inp = safetyInputs(s);
  for (const r of inp.newFinished) {
    const n = PROJECT_BY_ID[r.node];
    if (!n) continue;
    if (r.outcome === 'gaveUp') nodeGaveUp(s, ctx, n, r);
    else if (r.kind === 'version') versionResult(s, ctx, n, r);
    else if ((r.kind === 'instrument' || r.kind === 'method') && r.item) itemResult(s, ctx, n, r, { ...r, item: r.item });
    else nodeTestResult(s, ctx, n, r);
  }
  markRead(s, inp, 'finished');
}

/**
 * Publish a finding (§3.5.3): knowledge.publishedFindings;
 * SPILL leaks capability (every rival's and China's recipe +SPILL_G OOM).
 */
export function publishFinding(s: GameStateV2, ctx: SystemCtx, findingId: string): void {
  const rec = s.player.safety.findings.find((f) => f.id === findingId);
  if (!rec || rec.published) return;
  rec.published = true;
  s.knowledge.publishedFindings.push(rec.id);
  if (rec.type === 'SPILL') {
    // N6: every active lab's lag falls a fixed small step (npc/shocks.ts spill).
    for (const m of shock.spillMoves(s)) {
      m.lab.npc.d -= m.days;
      ctx.cause(`${m.lab.core.id}.lag`, -m.days, 'safety spillover', m.lab.core.id === CHINA_ID ? `${CHINA_ID}:${rec.id}` : rec.id);
    }
  }
}


