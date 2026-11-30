// W6 test: the China government (src/engine/v2/world/chinagov.ts) on constructed cases over the fixture states, stepping
// the daily step directly (no sampled games). The US lead over China (Beijing's view, observe.ts usLeadOverChina 'truth')
// is set through China's public model and held while the test steps days.   npx tsx scripts/v2/worldChina.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from '../../src/engine/v2/core/save';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { cadencesDue, decimalYear } from '../../src/engine/v2/core/time';
import { aiRdOf, CHINAGOV, initialChinagov, resolveTreaty, stepChinagov, treatyNpcLab } from '../../src/engine/v2/world/chinagov';
import { playerAttention, USGOV } from '../../src/engine/v2/world/usgov';
import { publicMilestones, usLeadOverChina } from '../../src/engine/v2/world/observe';
import { taiwanHazardQ } from '../../src/engine/v2/compute/market';
import { poolsOf } from '../../src/engine/v2/compute/power';
import { refYear } from '../../src/engine/v2/npc/reference';
import { signCommitment } from '../../src/engine/v2/actors/commitments';
import { endingsSystem } from '../../src/engine/v2/endings/endings';
import { securitySystem } from '../../src/engine/v2/security/security';
import { theftHazardDaily } from '../../src/engine/v2/security/theft';
import { DAYS_PER_MONTH } from '../../src/engine/v2/npc/lab';
import { publicG, versionById } from '../../src/engine/v2/models/labs';
import { FIXTURE_DIR, check, finish } from './lib';
import type { GameStateV2 } from '../../src/engine/v2/types';

const load = (n: string): GameStateV2 => {
  const s = deserialize(readFileSync(join(FIXTURE_DIR, n), 'utf8'));
  s.chinagov = initialChinagov();
  s.market.exportPolicy = 'caseByCase';
  s.usgov.thefts = [];
  return s;
};
/** The day-900 fixture with a LEADING player: the reference player's deployed model is not ahead of the public frontier there (an NPC
 *  lab's is better, so its attention decays as days pass and China is within three months of it), so every deployed version is
 *  made half an OOM better: the player's public model leads the NPC labs and China (lead reads on public models, F7). */
const loadLeading = (): GameStateV2 => {
  const s = load('day900.json');
  for (const v of new Set(s.player.deployments.map((d) => versionById(s, d.versionId)!))) { v.G += 0.5; if (v.build) v.build.gPre += 0.5; }
  return s;
};
/** The US lead over China (days) as Beijing sees it. */
const chinaLead = (s: GameStateV2) => usLeadOverChina(s, 'truth')?.days ?? NaN;
/** The lead each state holds while stepped (the fixture's public lines do not move, so the lead would grow a day a day). */
const held = new WeakMap<GameStateV2, number>();
/** Place China's public model so the US lead is `days` (bisection on its G: the lead falls as China's G rises). */
const applyLead = (s: GameStateV2, days: number) => {
  const m = s.china.lab.publicModel!;
  let lo = m.G - 8;
  let hi = m.G + 8;
  for (let i = 0; i < 24; i++) { m.G = (lo + hi) / 2; if (chinaLead(s) > days) lo = m.G; else hi = m.G; }
};
/** Set and hold the US lead over China (months, as the CHINAGOV thresholds are stated). */
const setLead = (s: GameStateV2, months: number) => { held.set(s, months * DAYS_PER_MONTH); applyLead(s, months * DAYS_PER_MONTH); };
const step = (s: GameStateV2, days: number, each?: (s: GameStateV2) => void) => {
  for (let i = 0; i < days; i++) { s.time.day++; const d = held.get(s); if (d !== undefined) applyLead(s, d); stepChinagov(s, makeCtx(s)); each?.(s); }
};
/** A US NPC lab reached milestone i long ago (public by now). */
const reach = (s: GameStateV2, i: number) => { const r = s.rivals.find((x) => x.core.status === 'active' && x.npc && x.core.id !== 'china')!; r.core.milestoneDays[i as 0] = s.time.day - 400; };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// S5: a growing US lead climbs tension 0 -> 1 -> 2 (the national collective); strict export controls alone reach 1.
{
  const s = load('day400.json');
  setLead(s, 7);
  check(near(chinaLead(s), 7 * DAYS_PER_MONTH, 1e-3), "fixture: the US lead (Beijing's view) is set by China's public model", String(chinaLead(s)));
  step(s, CHINAGOV.holdDays - 2);
  check(s.chinagov.tension === 0, 'S5: a 7-month lead does not climb before the hold', String(s.chinagov.tension));
  step(s, 3);
  check(s.chinagov.tension === 1, 'S5: a 7-month lead held 60 days -> tension 1 (acquisition push)', String(s.chinagov.tension));
  // A large lead with no milestone 2 stays at rung 1; with it, rung 2 (the national collective).
  step(s, 400);
  check(s.chinagov.tension === 1 && !s.chinagov.centralised, 'S5: a large lead with no US milestone 2 stays at tension 1 (no collective)', String(s.chinagov.tension));
  const c0 = s.china.lab.core.computeOnline;
  const a0 = s.china.access;
  reach(s, 2);
  check(publicMilestones(s)[2] !== undefined, 'fixture: milestone 2 is public', '');
  step(s, CHINAGOV.holdDays + 1);
  check(s.chinagov.tension === 2 && s.chinagov.centralised, 'S5: milestone 2 public and a long lead -> tension 2, the national collective', `${s.chinagov.tension}, centralised ${s.chinagov.centralised}`);
  check(near(s.china.lab.core.computeOnline / c0, CHINAGOV.centralMult) && near(s.china.access / a0, CHINAGOV.centralMult), `S5: the collective multiplies China's lab compute and chip access by ${CHINAGOV.centralMult}`, `${(s.china.lab.core.computeOnline / c0).toFixed(3)}, ${(s.china.access / a0).toFixed(3)}`);
  step(s, 400);
  check(s.chinagov.tension === 2, 'S5: rung 3 needs milestone 4 or US stage 3, not time', String(s.chinagov.tension));
  reach(s, 4);
  step(s, CHINAGOV.holdDays + 1);
  check(s.chinagov.tension === 3, 'S5: milestone 4 public at tension 2 -> tension 3 (coercion)', String(s.chinagov.tension));
  const w = load('day400.json');
  setLead(w, 0);
  w.chinagov.tension = 2;
  w.usgov.stage = CHINAGOV.coerceStage as typeof w.usgov.stage;
  step(w, CHINAGOV.holdDays + 1);
  check((w.chinagov.tension as number) === 3, 'S5: US stage 3 at tension 2 -> tension 3', String(w.chinagov.tension));
  // The smoothed lead: one noisy quarter does not swing it.
  const sm = load('day400.json');
  setLead(sm, 12);
  sm.chinagov.leadHist = [2, 2, 2, 2].map((m) => m * DAYS_PER_MONTH);
  step(sm, CHINAGOV.holdDays + 5);
  check(sm.chinagov.tension === 0, 'S5: tension reads the smoothed lead (history 2, 2, 2, 2 against a noisy 12)', String(sm.chinagov.tension));
  setLead(s, 0);
  step(s, 400);
  check(s.chinagov.tension === 3, 'S5: rung 3 is sticky (lead gone for 400 days)', String(s.chinagov.tension));

  const t = load('day400.json');
  setLead(t, 0);
  t.market.exportPolicy = 'strict';
  step(t, CHINAGOV.holdDays + 1);
  check(t.chinagov.tension === 1, 'S5: strict export controls alone -> tension 1', String(t.chinagov.tension));
  step(t, 365);
  check(t.chinagov.tension === 1, 'S5: strict export controls alone never reach 2', String(t.chinagov.tension));
  t.market.exportPolicy = 'caseByCase';
  step(t, CHINAGOV.downDays + 1);
  check(t.chinagov.tension === 0, 'S5: tension 1 eases 180 days after its condition fails', String(t.chinagov.tension));

  const u = load('day400.json');
  setLead(u, 1);
  u.usgov.stage = 1;
  step(u, 30);
  check(u.chinagov.talks === 0, 'S5: a 1-month lead at US stage 1 opens no talks', String(u.chinagov.talks));
  u.usgov.stage = 2;
  step(u, 1);
  check(u.chinagov.talks === 1, 'S5: a lead under 3 months with the US at stage 2 opens talks', String(u.chinagov.talks));
  const v = load('day400.json');
  setLead(v, 5);
  v.usgov.stage = 2;
  step(v, 30);
  check(v.chinagov.talks === 0, 'S5: a 5-month lead without a scare opens no talks', String(v.chinagov.talks));
}

// S6: the Taiwan hazard scales with tension by the stated factor (the shock itself is compute/market.ts taiwanShock).
{
  const s = load('day400.json');
  const h0 = taiwanHazardQ(s);
  s.chinagov.tension = 3;
  const h3 = taiwanHazardQ(s);
  const f3 = 1 + 2 * CHINAGOV.taiwanLowRung + CHINAGOV.taiwanHighRung;
  const want = h0 * f3 + CHINAGOV.taiwanCoercion;
  check(near(h3, want), `S6: Taiwan hazard at tension 3 = tension 0 × ${f3} + ${CHINAGOV.taiwanCoercion}`, `${h0.toFixed(4)} -> ${h3.toFixed(4)} (want ${want.toFixed(4)})`);
  s.chinagov.tension = 1;
  check(near(taiwanHazardQ(s), h0 * (1 + CHINAGOV.taiwanLowRung)), 'S6: tension 1 lifts it by the low-rung factor (not none)', taiwanHazardQ(s).toFixed(4));
  s.chinagov.tension = 2;
  check(near(taiwanHazardQ(s), h0 * (1 + 2 * CHINAGOV.taiwanLowRung)), 'S6: tension 2 = two low rungs (no coercion add)', taiwanHazardQ(s).toFixed(4));
}

// Treaty: talks -> restraint (E23 to an attended player) -> verified only with pre-deploy testing; the player's AI R&D
// pool stays at the signing-day cap; the NPC reference clock slows.
{
  const s = loadLeading(); // the player leads (attention 1)
  setLead(s, 2);
  s.usgov.stage = 2;
  const att = playerAttention(s);
  check(att >= USGOV.attentionMin, 'treaty fixture: the player is attended (E23 goes to it)', att.toFixed(2));
  step(s, 1);
  check(s.chinagov.talks === 1, 'treaty: talks open', String(s.chinagov.talks));
  step(s, CHINAGOV.quietDays + 1);
  check(s.chinagov.talks === 1 && s.events.requests.some((r) => r.id === 'E23'), 'treaty: 180 quiet days -> E23 to the player (talks wait)', `talks ${s.chinagov.talks}`);
  resolveTreaty(s, makeCtx(s), true);
  check(s.chinagov.talks === 2 && s.chinagov.treaty === 'restraint', 'treaty: Back it -> restraint', s.chinagov.treaty);
  step(s, CHINAGOV.verifyDays + 30);
  check(s.chinagov.talks === 2, 'treaty: no verified treaty without pre-deploy testing (attended player)', String(s.chinagov.talks));
  signCommitment(s, makeCtx(s), 'testingAgreement', 'Pre-deployment testing', 'preDeployTesting', { days: 21 });
  const npc = treatyNpcLab(s)!;
  const post = s.hidden.rivalPostures[npc.core.id]!;
  const access0 = post.externalAccess;
  post.externalAccess = CHINAGOV.treatyTestAccess;
  s.public.concern = 60;
  step(s, 1);
  check(s.chinagov.talks === 2, 'treaty: pledge and open leaders but concern 60 -> no verified treaty', `talks ${s.chinagov.talks}`);
  s.public.concern = 75;
  post.externalAccess = CHINAGOV.treatyTestAccess - 0.05;
  step(s, 1);
  check(s.chinagov.talks === 2, 'treaty: concern 75 but the leading NPC lab shows too little outside access -> no verified treaty', `talks ${s.chinagov.talks}, access ${post.externalAccess}`);
  post.externalAccess = Math.max(access0, CHINAGOV.treatyTestAccess);
  step(s, 1);
  check(s.chinagov.talks === 3 && s.chinagov.treaty === 'verified' && s.chinagov.cap !== undefined, 'treaty: pre-deploy testing makes it verifiable -> verified', `${s.chinagov.treaty}, cap ${s.chinagov.cap}`);
  const cap = s.chinagov.cap!;
  check(near(aiRdOf(poolsOf(s)), cap), 'treaty: on the signing day the AI R&D pool is the cap', `${aiRdOf(poolsOf(s)).toFixed(0)} vs ${cap.toFixed(0)}`);
  s.player.computeOnline *= 2;
  const p = poolsOf(s);
  check(near(aiRdOf(p), cap) && p.idle > 0, 'treaty: with twice the compute the AI R&D pool stays at the cap (the rest idles)', `${aiRdOf(p).toFixed(0)} vs ${cap.toFixed(0)}, idle ${p.idle.toFixed(0)}`);
  const y0 = decimalYear(s) - refYear(s);
  step(s, 100);
  const lost = (decimalYear(s) - refYear(s) - y0) * 365.25;
  check(near(lost, 100 * (1 - CHINAGOV.treatyClockRate), 1e-6), `treaty: 100 verified days hold the NPC reference clock back ${(100 * (1 - CHINAGOV.treatyClockRate)).toFixed(0)} days`, lost.toFixed(2));

  // Oppose: rejected (concern 50), or overridden by the public (concern 80).
  for (const [concern, want] of [[50, 'rejected'], [80, 'restraint']] as const) {
    const o = load('day400.json');
    o.chinagov.talks = 1;
    o.public.concern = concern;
    resolveTreaty(o, makeCtx(o), false);
    check(want === 'rejected' ? o.chinagov.rejected && (o.chinagov.talks as number) === 0 : o.chinagov.treaty === 'restraint', `treaty: Oppose at concern ${concern} -> ${want}`, `${o.chinagov.treaty}, rejected ${o.chinagov.rejected}`);
  }

  // A player Washington ignores: restraint and the verified treaty come without it (no E23, no pledge needed; concern and the leading lab's testing still are).
  const w = load('day400.json');
  w.player.deployments = [];
  setLead(w, 2);
  w.usgov.stage = 2;
  w.public.concern = 75;
  w.hidden.rivalPostures[treatyNpcLab(w)!.core.id]!.externalAccess = CHINAGOV.treatyTestAccess;
  const attW = playerAttention(w);
  step(w, 1 + CHINAGOV.quietDays + 1 + CHINAGOV.verifyDays + 1);
  check(attW < USGOV.attentionMin && w.chinagov.treaty === 'verified' && !w.events.requests.some((r) => r.id === 'E23'), 'treaty: with low player attention it reaches verified without E23', `attention ${attW.toFixed(2)}, ${w.chinagov.treaty}`);
}

// War: the ending fires only at tension 4 (CHINAGOV.warPerQuarter a quarter).
{
  const war = (tension: 3 | 4) => {
    const s = load('day400.json');
    s.flags['harness:observer'] = true; // player endings off: only world endings
    s.chinagov.tension = tension;
    for (let q = 0; q < 24 && !s.ending; s.time.day++) if (cadencesDue(s.time.startDate, s.time.day).includes('quarterly')) { q++; endingsSystem.run(s, makeCtx(s)); }
    return s.ending?.id;
  };
  const w3 = war(3);
  const w4 = war(4);
  check(w3 !== 'war', 'war: no war ending in 24 quarters at tension 3', String(w3));
  check(w4 === 'war', 'war: the war ending within 24 quarters at tension 4', String(w4));
}

// Theft: weight theft starts at tension 2 (rung 1 is the acquisition push): none at 0 or 1; attempts at 2 with a leading, attended player.
{
  const attempts = (tension: 0 | 1 | 2) => {
    const s = loadLeading(); // the player leads China by over a year, attention 1
    s.china.lab.publicModel!.G = publicG(s, 'player') - 1; // China's public model is a year behind the player's (the lead reads the public models, F7)
    s.chinagov.tension = tension;
    s.player.security.wsl = 1; // a lab at the industry floor (the security system raises it there)
    s.rivals = []; // theft against the NPC labs is not under test, and its per-day hazard (frontier read per lab) was most of this loop's cost
    const h = theftHazardDaily(s);
    const a0 = s.player.security.theftAttempts;
    for (let i = 0; i < 3 * 365; i++) { s.time.day++; securitySystem.run(s, makeCtx(s)); }
    return { h, n: s.player.security.theftAttempts - a0 };
  };
  const t0 = attempts(0);
  const t1 = attempts(1);
  const t2 = attempts(2);
  check(t0.h === 0 && t0.n === 0, 'theft: tension 0 -> no Chinese theft attempts in 3 years', `hazard ${t0.h}, attempts ${t0.n}`);
  check(t1.h === 0 && t1.n === 0, 'theft: tension 1 (acquisition push) -> no weight theft in 3 years', `hazard ${t1.h}, attempts ${t1.n}`);
  check(t2.h > 0 && t2.n > 0, 'theft: tension 2, a leading attended player -> attempts in 3 years', `hazard ${t2.h.toFixed(4)}/day, attempts ${t2.n}`);
}

finish('worldChina');
