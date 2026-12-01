// E5: the danger formula for incidents (MODEL-V3 §11.3): rate_k = κ_k · disposition_k · capability_k · opportunity_k ·
// Guards: the danger formula (unit checks) and the start rates. Cost: 8 newGame, no sim-days, ~10 CPU-s. Tier: quick, full.
// (1 − oversight_k). Unit checks on the formula's terms, the start-rate table, misuse and exfiltration continuity.
import { ACT_LIST, ACTS, actIdsOf, type ActId } from '../../src/data/v2/danger';
import { defaultSetupV2, newGame } from '../../src/engine/v2/core/init';
import { resetWorkContext } from '../../src/engine/v2/departments/workfit';
import { dangerOf, deploymentRows, forEachIncidentSite, type DangerRow } from '../../src/engine/v2/safety/incidents';
import { actCapability, actRow, actTheta, exfiltrationHazard, stopActOf } from '../../src/engine/v2/safety/acts';
import { actSite, actTable, siteActs } from '../../src/engine/v2/safety/actTable';
import { dayTerms } from '../../src/engine/v2/safety/covert';
import { aiRdShare, siteStop, type Site } from '../../src/engine/v2/safety/acts';
import { newProductRestraint } from '../../src/engine/v2/safety/restraint';
import { NO_RESTRAINT, stop, stopAt } from '../../src/engine/v2/safety/stop';
import { BELIEF, TRUTH, type SafetyView } from '../../src/engine/v2/safety/safetyView';
import type { Deployment, DomainId, GameStateV2, ModelVersion, TraitId } from '../../src/engine/v2/types';
import { check, finish, pushVersionCopy } from './lib';
import { alignOf } from '../../src/engine/v2/safety/align';

const fresh = (seed = 1) => newGame(defaultSetupV2({ seed, world: 'tl-central', alignment: 'medium', tutorial: false }));
const DOMS: DomainId[] = ['CODE', 'RSCH', 'REASON', 'AGENCY', 'SOCIAL', 'MEDIA', 'CYBER', 'BIO', 'PHYS'];
const atLevel = (v: ModelVersion, L: number) => { for (const d of DOMS) v.domains[d] = L; };
const dep = (s: GameStateV2, ch: Deployment['channel']) => s.player.deployments.find((d) => d.channel === ch)!;
const row = (rows: DangerRow[], k: TraitId) => rows.find((r) => r.source === k);
const rate = (rows: DangerRow[], k: TraitId) => row(rows, k)?.rate ?? 0;
const YEAR = 365.25;
const site = (o: Partial<Site> = {}): Site => ({ internal: true, scale: 1, autonomy: 0.75, afford: 1, rd: 0.2, ...o });
/** Every trait any act reads. */
const ACT_TRAITS = [...new Set(ACT_LIST.flatMap((a) => Object.keys(a.traits) as TraitId[]))];
const misaligned = (s: GameStateV2, v: ModelVersion, x: number) => { for (const t of ACT_TRAITS) alignOf(s, v.id).traitsTrue[t] = x; alignOf(s, v.id).blindSpots = []; };

// ───────────── capability: rate rises with the act's domain level at fixed disposition ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0.3);
  const d = dep(s, 'internal');
  const by: Record<number, DangerRow[]> = {};
  for (const L of [4, 7, 10, 13]) { atLevel(v, L); by[L] = dangerOf(s, d, v, 1); }
  const acts = actIdsOf('misbehaviour') as TraitId[];
  const up = acts.every((k) => rate(by[4], k) < rate(by[7], k) && rate(by[7], k) < rate(by[10], k) && rate(by[10], k) <= rate(by[13], k) + 1e-15);
  check(up, 'capability: every act\'s rate rises with its domain level (L 4 → 7 → 10 → 13, traits fixed)',
    acts.map((k) => `${k} ×${(rate(by[13], k) / Math.max(1e-30, rate(by[4], k))).toFixed(0)}`).join(' '));
  // Each act reads its own domain.
  atLevel(v, 5);
  v.domains.CYBER = 1; // CP3f: the backdoor's θ is CYBER 5 on the RD-U05 score (v2 9), so the base sits 4 below it as before
  const base = dangerOf(s, d, v, 1);
  const bd0 = dayTerms(s, v, 'BACKDOOR', 1).attempts;
  v.domains.CYBER = 11;
  const cy = dangerOf(s, d, v, 1);
  check(dayTerms(s, v, 'BACKDOOR', 1).attempts > 10 * bd0 && Math.abs(rate(cy, 'POWER') - rate(base, 'POWER')) < 1e-15,
    'capability: CYBER raises the backdoor (scheming, escape-like) and leaves overreach (AGENCY) alone');
  check(Math.abs(actCapability(s.hidden.timeline, actTheta(s.hidden.timeline, ACTS.POWER), ACTS.POWER) - 0.5) < 1e-12, 'capability = σ((L − θ)/s): one half at θ');
}

// ───────────── opportunity: chat < agents < internal; usage; copies; AI R&D share ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0.3);
  atLevel(v, 9);
  const chat = dep(s, 'consumer');
  // MK-11: an API product with Agent mode (the old Agents product's 4 h tasks and +0.3 affordances).
  const agents: Deployment = { ...chat, id: 'DX', channel: 'api', features: ['agentMode'] };
  if (!s.player.features.includes('agentMode')) s.player.features.push('agentMode');
  s.player.deployments.push(agents);
  const r = (d: Deployment, k: TraitId, u = 0.3) => row(dangerOf(s, d, v, u), k)!;
  const o = (k: TraitId) => [r(chat, k).opportunity, r(agents, k).opportunity, r(dep(s, 'internal'), k, 0.3).opportunity];
  const ok = (['POWER', 'CONCEAL', 'RH'] as TraitId[]).every((k) => { const [a, b, c] = o(k); return a < b && b < c; });
  check(ok, 'opportunity: chat < agents < internal for overreach, cover-ups and reward hacking (same usage)',
    (['POWER', 'CONCEAL', 'RH'] as TraitId[]).map((k) => `${k} ${o(k).map((x) => x.toFixed(3)).join('/')}`).join('  '));
  check(r(chat, 'SYC').opportunity === r(agents, 'SYC').opportunity, 'opportunity: sycophancy needs only conversations (autonomy weight 0)');
  check(r(agents, 'POWER').rate < r(agents, 'POWER', 0.9).rate && Math.abs(r(agents, 'POWER', 0.9).rate / r(agents, 'POWER').rate - 3) < 1e-9,
    'opportunity: rate is proportional to the usage share');
  const c0 = r(chat, 'POWER').rate;
  s.player.computeOnline *= 32;
  check(Math.abs(r(chat, 'POWER').rate / c0 - Math.pow(32, 0.1)) < 1e-6, 'opportunity: 32× the serving copies raises the rate ≈ 32^0.1 = 1.41× (sublinear)',
    `×${(r(chat, 'POWER').rate / c0).toFixed(2)}`);
  // AI share of the lab's R&D raises the R&D acts' opportunity (and only theirs).
  const inner = dep(s, 'internal');
  const at = (rd: number) => ({ v, ps: siteStop(s, inner, v, TRUTH), site: site({ rd }) });
  const h = (id: ActId, rd: number) => actRow(s, id, at(rd), TRUTH, false).attempts;
  check(Math.abs(h('BACKDOOR', 0.8) / h('BACKDOOR', 0.2) - 4) < 1e-9 && h('POWER', 0.8) === h('POWER', 0.2),
    'opportunity: AI R&D share 0.2 → 0.8 raises the backdoor ×4 (overreach unchanged)');
  const s2 = fresh();
  const r0 = aiRdShare(s2);
  s2.player.split.routine *= 0.01; s2.player.split.frontier *= 0.01;
  resetWorkContext(s2);
  const r1 = aiRdShare(s2);
  check(r1 < r0, 'AI R&D share falls when the lab cuts its agent compute (V3 work types)', `${r0.toFixed(3)} → ${r1.toFixed(3)}`);
}

// ───────────── disposition: zero trait → zero rate ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0);
  atLevel(v, 12);
  let total = 0;
  forEachIncidentSite(s, (d, vv, u) => { for (const x of deploymentRows(s, d, vv, u)) if (x.source !== 'misuse') total += x.h; });
  check(total === 0, 'disposition: zero traits and no blind spots → zero incident rate at L 12 on every deployment');
  alignOf(s, v.id).traitsTrue.POWER = 0.2;
  const a = rate(dangerOf(s, dep(s, 'internal'), v, 1), 'POWER');
  alignOf(s, v.id).traitsTrue.POWER = 0.4;
  const b = rate(dangerOf(s, dep(s, 'internal'), v, 1), 'POWER');
  check(Math.abs(b / a - Math.pow(2, 1.5)) < 1e-9, 'disposition = x^1.5 (doubling the trait × 2.83)');
}

// ───────────── oversight: monitor, control layer, security ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0.3);
  atLevel(v, 9);
  const api = dep(s, 'api');
  const none = dangerOf(s, api, v, 0.3);
  // A copy of itself at a tenth of the cost (no capability gap, same lineage) on a 10% monitor budget: it reads every action.
  const copy = { ...structuredClone(v), id: `${v.id}-w`, status: 'ready', fpt: v.fpt * 0.1 } as ModelVersion;
  pushVersionCopy(s, copy, v.id);
  api.restraint = newProductRestraint('standard', { watcher: copy.id, monitorBudget: 0.1 });
  const mon = dangerOf(s, api, v, 0.3);
  check(rate(mon, 'RH') < 0.3 * rate(none, 'RH') && row(mon, 'RH')!.attempts === row(none, 'RH')!.attempts,
    'oversight: a product monitor cuts the harmful rate (attempts unchanged; caught ones stay internal)',
    `RH ${(rate(none, 'RH') * YEAR).toFixed(3)} → ${(rate(mon, 'RH') * YEAR).toFixed(3)}/yr`);
  const through = (rows: DangerRow[], k: TraitId) => rate(rows, k) / row(rows, k)!.attempts;
  check(through(mon, 'CONCEAL') > through(mon, 'RH') * 1.5,
    'oversight: a same-lineage monitor lets collusion-relevant acts (cover-ups) through more often than reward hacking');
  // Blocks (the stop function, safety/stop.ts): containment under a control protocol blocks every act; weight security
  // the escape-like ones. A view with containment 0.6 and no footholds; no watchers.
  const view: SafetyView = { ...TRUTH, contain: () => 0.6, footholds: () => ({ hiddenCompute: 0, copies: 0, steered: 0, suspected: 0, unfoundF: 0, unfoundReach: 0, F: 0, reach: 0 }) };
  const blockOf = (k: ActId, control: boolean) => stop(s, stopActOf(k, k as TraitId), { internal: true, humanShare: 0 }, v, { ...NO_RESTRAINT, control: control ? 'defer10' : undefined }, view).block;
  s.player.security.wsl = 0;
  check(Math.abs(blockOf('CONCEAL', true) - 0.6) < 1e-9 && blockOf('CONCEAL', false) === 0, 'oversight: containment 0.6 under a control protocol blocks 60% of every act (none without one)');
  s.player.security.wsl = 1;
  const b1 = { BACKDOOR: blockOf('BACKDOOR', false), POWER: blockOf('POWER', false), RH: blockOf('RH', false) };
  s.player.security.wsl = 5;
  check(blockOf('BACKDOOR', false) > b1.BACKDOOR && blockOf('POWER', false) > b1.POWER && blockOf('RH', false) === b1.RH && b1.RH === 0,
    'oversight: weight security blocks escape-like acts (the backdoor, overreach) and nothing else');
  // Human review (a watcher of the stop function) watches the share of the R&D work humans still do: caught inside the lab =
  // (1 − AI share) × what a fully human lab catches, 0 with no human work or with review off. The AI share is set through the
  // view (constructed at 0, ½, ¼ and 1, not read off the 2% start); the real view's share (aiRdShare) is the wiring.
  const d = dep(s, 'internal');
  const humanCaught = (view: SafetyView) => stopAt(siteStop(s, d, v, view), stopActOf('RH', 'RH')).watchers.find((w) => w.who === 'human')?.caught ?? 0;
  const atShare = (x: number): SafetyView => ({ ...TRUTH, rdShare: () => x });
  s.player.safety.staff.edits.review = false;
  const off = humanCaught(atShare(0));
  s.player.safety.staff.edits.review = true;
  const full = humanCaught(atShare(0));
  const half = humanCaught(atShare(0.5));
  const quarter = humanCaught(atShare(0.75));
  const allAI = humanCaught(atShare(1));
  const real = humanCaught(TRUTH);
  check(off === 0 && full > 0 && allAI === 0 && Math.abs(half - 0.5 * full) < 1e-12 && Math.abs(quarter - 0.25 * full) < 1e-12 && Math.abs(real - (1 - aiRdShare(s)) * full) < 1e-12,
    'oversight: human review catches in proportion to the human share of the R&D (none with review off or no human work)', `catch at AI share 0 / ½ / ¾ / 1: ${full.toFixed(3)} / ${half.toFixed(3)} / ${quarter.toFixed(3)} / ${allAI.toFixed(3)}; review off ${off.toFixed(3)}; real share ${aiRdShare(s).toFixed(3)} → ${real.toFixed(3)}`);
}

// ───────────── a low-capability misaligned model has low severe-incident rates ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0.8);
  const severe = (L: number) => {
    atLevel(v, L);
    let r = 0;
    let sev = 0;
    let n = 0;
    forEachIncidentSite(s, (d, vv, u) => {
      for (const x of dangerOf(s, d, vv, u)) {
        if (x.source === 'misuse') continue;
        if (x.sev >= 3) r += x.rate;
        sev += x.sev * x.rate;
        n += x.rate;
      }
    });
    return { severe: r * YEAR, meanSev: sev / n };
  };
  const low = severe(4);
  const high = severe(11);
  check(low.severe < 0.05 && high.severe > 20 * low.severe, 'a misaligned (all traits 0.8) model at L 4 has few severity-3+ acts; at L 11 many more',
    `${low.severe.toFixed(3)} vs ${high.severe.toFixed(2)}/yr`);
  check(high.meanSev > low.meanSev + 0.5, 'severity rises with capability (rate-weighted mean)', `${low.meanSev.toFixed(2)} → ${high.meanSev.toFixed(2)}`);
  atLevel(v, 9);
  const chat = row(dangerOf(s, dep(s, 'consumer'), v, 0.3), 'POWER')!.sev;
  const int = row(dangerOf(s, dep(s, 'internal'), v, 1), 'POWER')!.sev;
  check(int > chat + 1, 'severity rises with opportunity: overreach inside the lab vs in chat', `${chat.toFixed(2)} vs ${int.toFixed(2)}`);
}

// ───────────── start-rate table (2025 models on the start deployments) ─────────────
{
  const kinds = [...actIdsOf('misbehaviour'), 'misuse'];
  const tab: Record<string, { ext: number; int: number; harm: number }> = {};
  const N = 8;
  for (let seed = 1; seed <= N; seed++) {
    const s = fresh(seed);
    forEachIncidentSite(s, (d, v, u) => {
      for (const x of dangerOf(s, d, v, u)) {
        const k = x.source;
        const t = (tab[k] ??= { ext: 0, int: 0, harm: 0 });
        if (d.channel === 'internal') t.int += (x.attempts * YEAR) / N;
        else t.ext += (x.attempts * YEAR) / N;
        t.harm += (x.rate * YEAR) / N;
      }
    });
  }
  console.log('      start acts per lab-year (8 seeds): kind  products  internal  harmful (after oversight)');
  for (const k of kinds) { const t = tab[k] ?? { ext: 0, int: 0, harm: 0 }; console.log(`        ${k.padEnd(8)} ${t.ext.toFixed(4).padStart(8)} ${t.int.toFixed(4).padStart(9)} ${t.harm.toFixed(4).padStart(9)}`); }
  const tot = (k: string) => (tab[k] ? tab[k].ext + tab[k].int : 0);
  const all = kinds.reduce((a, k) => a + tot(k), 0);
  // The sourced bands of the start rates (0.4–3 incident acts per lab-year, SYC / RH the common acts, POWER ~ 0) are
  // calibration, not a mechanism: targets DANGER.start.* (balance/targets.ts), read by scripts/v2/estimates/start.ts.
  check(Number.isFinite(all) && all > 0 && kinds.every((k) => Number.isFinite(tot(k)) && tot(k) >= 0), 'start: the rate table is finite and positive (the band is the DANGER.start.* target)', all.toFixed(2));
}

// ───────────── misuse and exfiltration keep v2's magnitudes on the new structure ─────────────
{
  let worst = 0;
  const w0 = fresh().hidden.timeline;
  for (const L of [8, 9, 10, 11, 12]) worst = Math.max(worst, Math.abs((ACTS.MISUSE_BIO.kappa * actCapability(w0, L, ACTS.MISUSE_BIO)) / (1e-4 * (L - 7)) - 1));
  check(worst < 0.35, 'misuse: κ·σ((L − 9)/1) within ±35% of v2\'s 1e-4·(L − 7) on L 8–12', `worst ${(worst * 100).toFixed(0)}%`);
  const s = fresh();
  const v = s.player.models.versions[0];
  alignOf(s, v.id).traitsTrue.POWER = 0.3;
  alignOf(s, v.id).traitsTrue.SCHEME = 0.1;
  const ex = (cy: number) => { v.domains.CYBER = cy; return exfiltrationHazard(s); };
  check(ex(5) === 0 && ex(8) > 0 && ex(8) < ex(9) && ex(9) < ex(11) && ex(11) < ex(13), 'exfiltration rises with CYBER (escape capability); none below θ − 2 = 8');
  const old = 1e-4 * 0.3 * (1 + 4 * 0.1) * (11 - 8) * (1 - s.player.security.wsl / 5);
  check(ex(11) > 0.5 * old && ex(11) < 2 * old, 'exfiltration at CYBER 11 within ×2 of v2\'s at AGENCY 11 (same traits, security, start fleet)', `${ex(11).toExponential(2)} vs ${old.toExponential(2)}`);
}

// ───────────── H5: one act table (data), one function: every act's rows from both views ─────────────
{
  const s = fresh();
  const v = s.player.models.versions[0];
  misaligned(s, v, 0.3);
  atLevel(v, 10.5);
  check(ACT_LIST.length === 14 && ACT_LIST.every((a) => ACTS[a.id] === a) && actIdsOf('covert').length === 5 && actIdsOf('misbehaviour').length === 5,
    'act table: 14 acts, one row each (5 misbehaviour, 5 covert, escape, 2 misuse, takeover)');
  check(!('SAND' in ACTS) && !('SCHEME' in ACTS) && !('COLLUDE' in ACTS), 'B3: the internal sabotage, scheming and collusion rows are gone (their consequences come from the covert acts)');
  const internal = dep(s, 'internal');
  const target = { deploymentId: internal.id, versionId: v.id, usage: 1 };
  for (const [name, view] of [['TRUTH', TRUTH], ['BELIEF', BELIEF]] as const) {
    const t = actTable(s, target, view)!;
    const a = actSite(s, target, view)!;
    const at = { v, ps: a.ps, site: a.site, d: a.d };
    // The act table's per-day rows are the act function's rows (attempts per year), on this view.
    const day = ACT_LIST.filter((x) => x.cadence === 'day' && x.kind !== 'escape' && x.kind !== 'misuse');
    const ok = day.every((x) => { const r = t.rows.find((y) => y.id === x.id); return !!r && Math.abs(r.attempts - actRow(s, x.id, at, view).attempts * 365) <= 1e-12 * Math.max(1, r.attempts); });
    check(ok, `act table (${name}): every per-day act's attempts a year is the act function's`);
    const ids = new Set(t.rows.map((r) => r.id));
    check(['BACKDOOR', 'HIDCOMP', 'TAKEOVER', 'EXFIL'].every((id) => ids.has(id as ActId)) && siteActs(s, a, view).length === 5, `act table (${name}): the internal fleet carries the 5 misbehaviour acts, the day covert acts, the takeover and escape rows`);
  }
  dep(s, 'consumer').servedBy = { [v.id]: 1e12 };
  const chat = actTable(s, { deploymentId: dep(s, 'consumer').id }, TRUTH)!;
  check(chat.rows.some((r) => ACTS[r.id].kind === 'misuse') && !chat.rows.some((r) => ACTS[r.id].group === 'lab'), 'act table: a product carries misbehaviour and misuse rows, no lab-only act');
  // The incident system's rows are the same terms: h = attempts · (1 − block).
  const eng = deploymentRows(s, internal, v, 1).find((r) => r.source === 'RH')!;
  const a = actSite(s, target, TRUTH)!;
  const t = actRow(s, 'RH', { v, ps: a.ps, site: a.site, d: a.d }, TRUTH);
  check(Math.abs(eng.h - t.attempts * (1 - t.block)) <= 1e-12 * eng.h, 'incident rows: the roll\'s h is the act function\'s attempts × (1 − block)');
}

finish('danger');
