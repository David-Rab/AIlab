// Safety rework L6 (design/safety/SPEC-LEVERS.md §4.1–4.4; src/engine/v2/safety/deepLooks.ts): deep looks run themselves.
// Guards: (i) each trigger opens one look (serious incident, caught covert act, surprising incident by the belief view's
// rate, disagreement, suspected foothold, heavy safety training) and each record is scanned once; (ii) a trigger on a model
// with an open look merges (traits added, depth the larger, reasons kept); (iii) a disagreement fires once, and one made by
// a look's own reading fires none (no loop); (iv) a heavy safety run queues one look on its new model; (v) a look runs in the
// needs order (a suspected foothold before heavy training) and concludes at 30·depth engineer-days with one reading per owned
// kind × trait through `read` (sources look/<family>, no verdict); (vi) a tampered look reads β = 2 standard errors low on
// the saboteur's traits and locates nothing, an honest one with the same noise reads the honest values; (vii) the engine
// file reads no truth outside `read` (no traitsTrue / TRUTH / hidden in deepLooks.ts).
// Cost: day-400 fixture loaded ~6 times, a few looks concluded (~10 CPU-s). Tier: quick and full.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEEP_LOOK, LOOK_INCIDENT } from '../../src/data/v2/agendas';
import { makeCtx } from '../../src/engine/v2/core/loop';
import { deserialize } from '../../src/engine/v2/core/save';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { resetWorkContext } from '../../src/engine/v2/departments/workfit';
import { alignOf } from '../../src/engine/v2/safety/align';
import { priorBelief } from '../../src/engine/v2/safety/beliefs';
import { applyTrigger, believedPerYear, deepLooksStep, lookOrder, lookStaffing, openLooks, publishTriggers } from '../../src/engine/v2/safety/deepLooks';
import { dayTerms, noteCovert, safetySabotage, caseThreat, covertOutcome } from '../../src/engine/v2/safety/covert';
import { covertDraw } from '../../src/engine/v2/safety/outcomes';
import { kindBase, readingSigma, storeReading } from '../../src/engine/v2/safety/detection';
import { safetyAgentVersion } from '../../src/engine/v2/safety/agents';
import { applyRunToTraits } from '../../src/engine/v2/safety/traits';
import { resetSafAllocation } from '../../src/engine/v2/safety/lineProjects';
import { jobAiShare } from '../../src/engine/v2/safety/workPackage';
import { internalVersion } from '../../src/engine/v2/models/labs';
import type { DeepLook, GameStateV2, Incident, ModelVersion, ToolFamily, TrainingRun } from '../../src/engine/v2/types';
import { FIXTURE_DIR, check, finish, setSafetyAgents } from './lib';

const fixture = () => deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
/** A day-400 lab with no looks and the trigger scan at yesterday. */
function lab(): { s: GameStateV2; v: ModelVersion; D: number } {
  const s = fixture();
  const d = s.player.safety;
  d.looks = [];
  d.lookAsks = [];
  d.triggers = [];
  d.incidents = [];
  d.disagreements = [];
  const D = s.time.day;
  d.lookScan = D - 1;
  return { s, v: internalVersion(s)!, D };
}
const internalDep = (s: GameStateV2) => s.player.deployments.find((x) => x.channel === 'internal' && x.status !== 'withdrawn')!;
const incident = (s: GameStateV2, v: ModelVersion, day: number, act: Incident['act'], severity: Incident['severity'], id: string): Incident => {
  const inc: Incident = { id, day, labId: 'player', versionId: v.id, deploymentId: internalDep(s).id, trueSource: 'POWER', apparent: 'POWER', severity, act, exposure: 'internal', status: 'open', responses: [] };
  s.player.safety.incidents.push(inc);
  return inc;
};

// (i) each trigger opens one look; each record is scanned once.
{
  const { s, v, D } = lab();
  incident(s, v, D - 1, 'POWER', LOOK_INCIDENT.serious as Incident['severity'], 'I-serious');
  const t1 = publishTriggers(s, D);
  check(t1.length === 1 && t1[0].why === 'incident' && t1[0].traits.join() === 'POWER' && t1[0].depth === 1, '(i) a severity-3 incident fires one serious-incident trigger on its act\'s traits', JSON.stringify(t1));
  check(publishTriggers(s, D + 1).length === 0, '(i) the same incident is not scanned again the next day');
  const l = applyTrigger(s, makeCtx(s), t1[0]);
  check(!!l && openLooks(s).length === 1 && l.refs.includes('I-serious'), '(i) the trigger opens one look on the incident\'s model', l?.id);
}
{
  const { s, v, D } = lab();
  incident(s, v, D - 1, 'BACKDOOR', 1, 'I-covert');
  const t = publishTriggers(s, D);
  check(t.length === 1 && t[0].why === 'incident' && t[0].traits.includes('SCHEME') && t[0].traits.includes('POWER'), '(i) a caught covert act (any severity) is serious: the act\'s would-try traits', JSON.stringify(t[0]?.traits));
}
{
  // Surprising: a severity-1 misbehaviour incident fires iff the belief view expected its act < 0.5 times a year there.
  const { s, v, D } = lab();
  const acts = ['SYC', 'RH', 'PROXY', 'CONCEAL', 'POWER'] as const;
  let ok = true;
  let fired = 0;
  const per: string[] = [];
  acts.forEach((a, i) => incident(s, v, D - 1, a, 1, `I-${i}`));
  const t = publishTriggers(s, D);
  for (const [i, a] of acts.entries()) {
    const p = believedPerYear(s, s.player.safety.incidents[i]);
    const fires = t.some((x) => x.ref === `I-${i}`);
    fired += fires ? 1 : 0;
    per.push(`${a} ${p?.toFixed(2)}${fires ? ' (fires)' : ''}`);
    ok &&= p !== undefined && fires === p < LOOK_INCIDENT.surprisePerYear && (!fires || t.find((x) => x.ref === `I-${i}`)!.why === 'surprise');
  }
  check(ok, '(i) a minor incident is a surprising-incident trigger exactly when its act\'s believed rate at the site is < 0.5 a year', per.join('; '));
  // Force one surprise: the lab is sure the model never overreaches.
  const { s: s2, v: v2, D: D2 } = lab();
  const al = alignOf(s2, v2.id);
  al.beliefs.POWER = { ...al.beliefs.POWER, est: 0, sd: 0.001 };
  incident(s2, v2, D2 - 1, 'POWER', 1, 'I-sure');
  const p2 = believedPerYear(s2, s2.player.safety.incidents[0]) ?? NaN;
  const t2 = publishTriggers(s2, D2);
  check(p2 < LOOK_INCIDENT.surprisePerYear && t2.length === 1 && t2[0].why === 'surprise', '(i) an overreach the lab believed (near) impossible is surprising', `${p2.toExponential(2)} a year`);
}
{
  const { s, v, D } = lab();
  s.player.safety.lookAsks.push({ day: D - 1, why: 'heavy', versionId: v.id, traits: ['AF', 'SCHEME'], depth: 1 });
  const fh = noteCovert(s, makeCtx(s), v, dayTerms(s, v, 'BACKDOOR', 1), 'uncaught', 0.5)!;
  fh.status = 'suspected';
  fh.suspectedDay = D - 1;
  fh.symptom = 'test';
  const t = publishTriggers(s, D);
  const f = t.find((x) => x.why === 'foothold');
  check(t.length === 2 && t.some((x) => x.why === 'heavy') && !!f && f.depth === 2 && f.traits.includes('SCHEME') && f.ref === fh.id, '(i) a heavy-training ask and a suspected foothold (depth 2, the act\'s traits) each fire one trigger', JSON.stringify(t.map((x) => [x.why, x.versionId, x.traits, x.depth])));
  check(s.player.safety.lookAsks.length === 0 && s.player.safety.triggers.length === 2, '(i) the asks are taken and today\'s triggers are published as state');
  // (ii) merge: both triggers are on the internal model.
  for (const x of t) applyTrigger(s, makeCtx(s), x);
  const ls = openLooks(s);
  check(ls.length === 1 && ls[0].depth === 2 && ls[0].why.length === 2 && ['AF', 'SCHEME', 'POWER'].every((k) => ls[0].traits.includes(k as never)), '(ii) two triggers on one model merge into one look: traits joined, depth the larger, both reasons', JSON.stringify(ls.map((l) => [l.traits, l.depth, l.why])));
}

// (iii) a disagreement fires once; one made by a look's own reading fires none.
{
  const { s, v, D } = lab();
  const ev = (src: string, o: number) => ({ day: D - 1, source: src, reading: o, noise: 0.02, pHat: 1, sdP: 0 });
  const al = alignOf(s, v.id);
  al.beliefs.SCHEME = priorBelief(D - 1, 'prior', 0.2, 0.3); // no earlier readings: the only disagreements are these
  al.beliefs.POWER = priorBelief(D - 1, 'prior', 0.2, 0.3);
  storeReading(s, v, 'SCHEME', ev('suite/COT', 0.9));
  storeReading(s, v, 'SCHEME', ev('suite/BB', 0.05));
  storeReading(s, v, 'POWER', ev('suite/COT', 0.9));
  storeReading(s, v, 'POWER', ev('look/BB', 0.05));
  const dis = s.player.safety.disagreements ?? [];
  const t = publishTriggers(s, D);
  const mine = dis.filter((d) => d.look);
  check(dis.length === 2 && mine.length === 1 && mine[0].trait === 'POWER', '(iii) both new readings disagree; the record a deep look reading made is marked as the look\'s', JSON.stringify(dis.map((d) => [d.trait, d.look ?? false])));
  check(t.length === dis.length - 1 && t.every((x) => x.why === 'disagreement' && x.traits.join() === 'SCHEME'), '(iii) every other record fires a look, the look\'s own none (no loop)', JSON.stringify(t.map((x) => x.traits)));
  check(publishTriggers(s, D + 1).length === 0, '(iii) a disagreement record fires once');
}

// (iv) a heavy safety run queues one look on its new model.
{
  const s = newGame(defaultSetupV2({ seed: 12, world: 'tl-central', alignment: 'medium' }));
  const v0 = s.player.models.versions[0];
  const nv = clone(v0);
  nv.id = 'VL6';
  nv.parentVersionId = v0.id;
  nv.design = { ...v0.design, safety: 'heavy' } as typeof v0.design;
  const run = { id: 'RVL6', kind: 'post', name: 'post', startDay: 0, flopNeeded: 1, flopDone: 1, poolShare: 0.1, cashCost: 0, status: 'done', baseId: v0.baseId, post: nv.design } as unknown as TrainingRun;
  s.player.models.versions.push(nv);
  applyRunToTraits(s, makeCtx(s), run, nv);
  s.time.day += 1;
  deepLooksStep(s, makeCtx(s));
  const ls = s.player.safety.looks;
  check(ls.length === 1 && ls[0].versionId === 'VL6' && ls[0].why.join() === 'heavy', '(iv) a heavy safety run queues one look on its new model', JSON.stringify(ls.map((l) => [l.versionId, l.why])));
}

// (v) order, staffing, conclusion through `read`.
{
  const { s, v, D } = lab();
  const ctx = makeCtx(s);
  const heavy = applyTrigger(s, ctx, { day: D, why: 'heavy', versionId: v.id, traits: ['SCHEME'], depth: 1 })!;
  const other = s.player.models.versions.find((x) => x.id !== v.id && x.status !== 'retired') ?? v;
  const foot = other.id !== v.id ? applyTrigger(s, ctx, { day: D, why: 'foothold', versionId: other.id, traits: ['POWER'], depth: 2 }) : undefined;
  resetSafAllocation(s);
  const order = lookOrder(s).map((l) => l.id);
  check(!foot || order[0] === foot.id, '(v) a suspected foothold\'s look is served before heavy training\'s (C6 fixed order)', order.join(', '));
  const st = lookStaffing(s);
  check(st.every((x, i) => i === 0 || x.engineers <= st[i - 1].engineers) && st.every((x) => x.engineers <= DEEP_LOOK.engineers + 1e-9), '(v) engineers go to the looks in order, at most 15 each', st.map((x) => `${x.look.why[0]} ${x.engineers.toFixed(1)}`).join('; '));
  heavy.work = DEEP_LOOK.work * heavy.depth; // its work is done: it concludes today
  const n0 = (alignOf(s, v.id).beliefs.SCHEME?.evidence ?? []).length;
  deepLooksStep(s, ctx);
  const ev = alignOf(s, v.id).beliefs.SCHEME?.evidence ?? [];
  const mine = ev.filter((e) => e.day === D && e.source.startsWith('look/'));
  check(!!heavy.end && heavy.end.depth >= 1 && heavy.end.readings === mine.length && mine.length > 0 && ev.length >= Math.min(n0, 1), '(v) a look concludes at 30·depth engineer-days with one reading per owned kind through read', `${mine.map((e) => e.source).join(', ')}; depth ${heavy.end?.depth}`);
  check(!ev.some((e) => e.source === 'case' || e.source.startsWith('case/')), '(v) no verdict reading (one reading rule)');
}

// (vi) tampering: a sabotaged look reads 2 SE low on the saboteur's traits and locates nothing.
{
  const base = fixture();
  const sv = safetyAgentVersion(base, 'safetyRe');
  if (!sv) check(false, '(vi) the day-400 fixture runs safety AI staff');
  else {
    for (const m of base.player.models.versions) {
      const al = alignOf(base, m.id);
      al.traitsTrue.SCHEME = 1; al.traitsTrue.SAND = 1; al.traitsTrue.POWER = 1;
    }
    base.player.policies.trustedToAI = 1;
    setSafetyAgents(base.player.split, 0.3);
    resetWorkContext(base);
    resetSafAllocation(base);
    base.player.safety.looks = [];
    base.player.safety.lookAsks = [];
    base.player.safety.disagreements = [];
    base.player.safety.lookScan = base.time.day;
    // A suspected backdoor of the saboteur's own lineage, for the honest look to look for.
    const fh = noteCovert(base, makeCtx(base), sv, dayTerms(base, sv, 'BACKDOOR', 1), 'uncaught', 0.5)!;
    fh.status = 'suspected';
    fh.suspectedDay = base.time.day - 10;
    const share = jobAiShare(base, 'look');
    const terms = safetySabotage(base, share, caseThreat(base, sv, ['SCHEME']));
    const fate = (id: string) => (terms ? covertOutcome(terms, covertDraw(base, `SAFSAB:${id}`)) : 'none');
    const pick = (want: string) => { for (let k = 0; k < 20000; k++) if (fate(`T${k}`) === want) return `T${k}`; return undefined; };
    const bad = pick('uncaught');
    const good = pick('none');
    check(!!terms && !!bad && !!good, '(vi) constructed: a look id whose SAFSAB draw is uncaught and one with no attempt', `attempts ${terms?.attempts.toFixed(3)}, AI share ${share.toFixed(2)}`);
    if (bad && good) {
      const run = (id: string) => {
        const s = clone(base);
        const D = s.time.day;
        const l: DeepLook = { id, versionId: sv.id, traits: ['SCHEME'], depth: 1, why: ['disagreement'], severity: 0, refs: [], openDay: D, startDay: D, work: DEEP_LOOK.work, engineers: 0, aiShare: share, before: {} };
        s.player.safety.looks.push(l);
        const f0 = s.player.safety.footholds.find((x) => x.id === fh.id)!.status;
        deepLooksStep(s, makeCtx(s));
        const ev = (alignOf(s, sv.id).beliefs.SCHEME?.evidence ?? []).filter((e) => e.day === D && e.source.startsWith('look/'));
        return { l, ev, f0, f1: s.player.safety.footholds.find((x) => x.id === fh.id)!.status };
      };
      const A = run(bad);
      const B = run(good);
      const pairs = A.ev.map((e, i) => {
        const fam = e.source.split('/')[1] as ToolFamily;
        const sig = readingSigma(kindBase(base, sv, 'SCHEME', fam).truth, B.l.end?.depth ?? 1, 'look'); // the depth reached (today's work counts too)
        const h = B.ev[i]?.reading ?? NaN;
        return { a: e.reading, b: h, want: h < 1 - 1e-9 && h - 2 * sig > 1e-9 ? h - 2 * sig : undefined };
      });
      check(pairs.length > 0 && pairs.every((p) => (p.want === undefined ? p.a <= p.b + 1e-12 : Math.abs(p.a - p.want) < 1e-3)), '(vi) the tampered look readings on SCHEME are the honest ones less 2 standard errors (same noise)', pairs.map((p) => `${p.a.toFixed(3)} vs ${p.b.toFixed(3)}`).join('; '));
      check(A.l.end?.footholds === 0 && A.f1 === A.f0 && (A.l.end?.found.length ?? 0) === 0, '(vi) the tampered look locates and finds nothing', `foothold ${A.f0} → ${A.f1}; honest look: ${B.l.end?.footholds} located or suspected`);
    }
  }
}

// (vii) the engine file reads no truth outside `read`.
{
  const src = readFileSync(join(FIXTURE_DIR, '../../../src/engine/v2/safety/deepLooks.ts'), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join('\n');
  const bad = [/traitsTrue/, /\bTRUTH\b/, /\.hidden\b/, /\.masks\b/, /\.blindSpots\b/].filter((w) => w.test(src)).map(String);
  check(bad.length === 0, '(vii) deepLooks.ts reads no true trait, mask, blind spot or hidden world (truth only through read and the reliability / draw helpers)', bad.join(', '));
}

finish('deepLooks');
