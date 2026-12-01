// Safety rework L10 (design/safety/SPEC-LEVERS.md §5.3; src/engine/v2/safety/tell.ts): tell the world.
// Guards: (i) the legal clock: a must-report incident (outside the lab, severity ≥ 3, a reporting law in force) carries its deadline,
// 3 days under RAISE, 15 under SB 53 (the shortest in force), none for an internal or a mild one; (ii) policy none: the incident stays
// open until the deadline day, not before, and becomes a cover-up (and the statutory fine) on it; legal discloses on day 0; an
// override "withhold" under legal waits the same way; an override "disclose" under none discloses at once; (iii) items: a found
// blind spot is disclosed by full or by an override, never by legal or none; the world reads a disclosed item once; hidden-goal
// evidence (a red-flag trait whose 90% range is above the line on a model that runs) is a disclosable item once, not for a low one;
// (iv) the pledge changes no training (the player's moderators are identical with and without it); E01 is gone; the Tell controls
// list policy, overrides, the publish-results link and the three public commitments. Cost: one newGame (~2 CPU-s). Tier: quick, full.
import { dayOfDate } from '../../src/engine/v2/core/time';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { statutoryDaily } from '../../src/engine/v2/actors/commitments';
import { SAFETY_EVENTS } from '../../src/engine/v2/events/catalog/safety';
import { alignOf } from '../../src/engine/v2/safety/align';
import { priorBelief } from '../../src/engine/v2/safety/beliefs';
import { newIncidentId, pushIncident } from '../../src/engine/v2/safety/common';
import { playerMods } from '../../src/engine/v2/safety/traits';
import { disclosureStep, noteHiddenGoal, setIncidentDisclosure, setItemDisclosure, tellControls } from '../../src/engine/v2/safety/tell';
import { readPublicIncidents } from '../../src/engine/v2/world/public';
import type { GameStateV2, Incident } from '../../src/engine/v2/types';
import { check, finish } from './lib';

const fresh = (iso: string) => {
  const g = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
  g.time.day = dayOfDate(g.time.startDate, iso);
  return g;
};
const incident = (g: GameStateV2, exposure: Incident['exposure'], severity: Incident['severity']): Incident => {
  const v = g.player.models.versions[0];
  const inc: Incident = { id: newIncidentId(g), day: g.time.day, labId: 'player', versionId: v.id, trueSource: 'RH', apparent: 'RH', severity, exposure, status: 'open', responses: [] };
  pushIncident(g, inc);
  return inc;
};

// (i) the legal clock
{
  const g = fresh('2026-06-01');
  const a = incident(g, 'customer', 4);
  check(a.reportBy === g.time.day + 15, 'tell: under SB 53 a must-report incident has a 15-day deadline', `${a.reportBy} vs ${g.time.day}`);
  check(incident(g, 'internal', 5).reportBy === undefined && incident(g, 'customer', 2).reportBy === undefined, 'tell: an internal incident and a mild one have no legal clock');
  const r = fresh('2027-02-01');
  check(incident(r, 'public', 3).reportBy === r.time.day + 3, 'tell: under RAISE (the shortest in force) the deadline is 3 days');
  const old = fresh('2025-06-01');
  check(incident(old, 'customer', 5).reportBy === undefined, 'tell: with no reporting law in force there is no clock');
}

// (ii) policy none: a cover-up at the deadline, not before; legal on day 0; overrides
{
  const g = fresh('2026-06-01');
  const ctx = makeCtx(g);
  g.player.safety.disclosure = 'none';
  const a = incident(g, 'customer', 4);
  const day0 = g.time.day;
  disclosureStep(g, ctx);
  check(a.status === 'open', 'tell: policy none: the incident stays open on day 0');
  g.time.day = a.reportBy! - 1;
  disclosureStep(g, ctx);
  statutoryDaily(g, ctx);
  check(a.status === 'open' && g.flags[`stat:${a.id}`] === undefined, 'tell: policy none: still open, and no fine, the day before the deadline', `day ${g.time.day - day0} of 15`);
  g.time.day = a.reportBy!;
  disclosureStep(g, ctx);
  statutoryDaily(g, ctx);
  check(a.status === 'covered', 'tell: policy none: a cover-up on the deadline day');
  check(g.flags[`stat:${a.id}`] === true, 'tell: the statutory fine falls on the deadline day');

  const h = fresh('2026-06-01');
  const hc = makeCtx(h);
  const b = incident(h, 'customer', 4);
  disclosureStep(h, hc);
  check(b.status === 'disclosed' && b.public?.how === 'disclosed', 'tell: legal minimum: a must-report incident is disclosed on day 0');
  const w = fresh('2026-06-01');
  const wc = makeCtx(w);
  const c = incident(w, 'customer', 4);
  setIncidentDisclosure(w, wc, c, 'no');
  w.time.day = c.reportBy! - 1;
  disclosureStep(w, wc);
  check(c.status === 'open', 'tell: "withhold" under legal waits too: open the day before the deadline');
  w.time.day = c.reportBy!;
  disclosureStep(w, wc);
  check(c.status === 'covered', 'tell: ... and a cover-up on it');
  const d = fresh('2026-06-01');
  d.player.safety.disclosure = 'none';
  const dc = makeCtx(d);
  const e = incident(d, 'customer', 4);
  setIncidentDisclosure(d, dc, e, 'yes');
  check(e.status === 'disclosed', 'tell: an override "disclose" under none discloses at once');
}

// (iii) items: found blind spots and hidden-goal evidence
{
  const g = fresh('2026-06-01');
  const ctx = makeCtx(g);
  const v = g.player.models.versions[0];
  const dept = g.player.safety;
  dept.disclosable.push({ id: 'bs:L:B-INT', kind: 'blindSpot', spot: 'B-INT', line: 'L', versionId: v.id, day: g.time.day });
  const item = dept.disclosable[0];
  for (const p of ['legal', 'none'] as const) { dept.disclosure = p; disclosureStep(g, ctx); }
  check(!item.public, 'tell: legal minimum and none do not disclose a found blind spot');
  dept.disclosure = 'full';
  disclosureStep(g, ctx);
  check(!!item.public, 'tell: full discloses a found blind spot');
  const a0 = g.public.approval;
  readPublicIncidents(g, ctx);
  const a1 = g.public.approval;
  readPublicIncidents(g, ctx);
  check(a1 !== a0 && g.public.approval === a1, 'tell: the world reads a disclosed item once', `${a0.toFixed(2)} → ${a1.toFixed(2)}`);

  const h = fresh('2026-06-01');
  const hv = h.player.models.versions[0];
  h.player.safety.disclosable.push({ id: 'bs:L:B-RSN', kind: 'blindSpot', spot: 'B-RSN', line: 'L', versionId: hv.id, day: h.time.day });
  const hi = h.player.safety.disclosable[0];
  setItemDisclosure(h, makeCtx(h), hi, 'yes');
  check(!!hi.public, 'tell: an override "disclose" on an item discloses it under the legal policy');

  // hidden-goal evidence
  const k = fresh('2026-06-01');
  const kc = makeCtx(k);
  const kv = k.player.models.versions[0];
  const live = k.player.deployments.some((d) => d.versionId === kv.id && d.status === 'live');
  alignOf(k, kv.id).beliefs.SCHEME = priorBelief(0.25, 'prior', 0.2, 0.06);
  noteHiddenGoal(k, kc, kv.id);
  check(live && k.player.safety.disclosable.length === 0, 'tell: no hidden-goal evidence while the low end of the range is below the line (est 0.25 ± 0.1)');
  alignOf(k, kv.id).beliefs.SCHEME = { ...alignOf(k, kv.id).beliefs.SCHEME!, est: 0.6, sd: 0.05 };
  noteHiddenGoal(k, kc, kv.id);
  noteHiddenGoal(k, kc, kv.id);
  check(k.player.safety.disclosable.length === 1 && k.player.safety.disclosable[0].kind === 'hiddenGoal', 'tell: a red-flag trait wholly above the line is one disclosable item (once)');
  k.player.safety.disclosure = 'full';
  disclosureStep(k, kc);
  check(!!k.player.safety.disclosable[0].public, 'tell: full discloses hidden-goal evidence');
}

// (iv) the pledge, E01, the controls
{
  const g = fresh('2026-06-01');
  const before = JSON.stringify(playerMods(g, undefined));
  g.player.safety.monitorabilityCommitment = true;
  check(JSON.stringify(playerMods(g, undefined)) === before, 'tell: the monitorability pledge changes no training (the player\'s moderators are identical with and without it)');
  check(!SAFETY_EVENTS.some((e) => e.id === 'E01'), 'tell: the event E01 is gone');
  const c = tellControls(g);
  check(c.policy === 'legal' && c.policies.length === 3 && c.publishResults.policy === g.player.policies.publishSafety
    && c.commitments.map((x) => x.id).join() === 'framework,monitorability,whistleblower' && c.commitments.find((x) => x.id === 'monitorability')?.done === true, 'tell: the controls list the policy, the publish-results link and the three public commitments');
  const inc = incident(g, 'customer', 4);
  const row = tellControls(g).incidents.find((x) => x.id === inc.id);
  check(row?.mustReport === true && row.reportBy === inc.reportBy && row.daysLeft === 15, 'tell: an open incident lists its legal clock', `${row?.daysLeft} d left`);
}
finish('tell');
