// SAFETY > Overview "by goal" drawer (L2): the detection grid, the believed reading of each hidden-goal trait at each
// capability level around the internal model's level (sightGrid). HOME of: detectionByLevel. Beliefs only.
import { useMemo } from 'react';
import { Crosshair } from 'lucide-react';
import { dateOf, fmtDate, nodeKnown, projectEta, projectReady, riskFamilies, safetyView, sightGrid, sightLimit, sightLimitIfOwned, teamsOn } from '../../../engine/v2';
import type { GameStateV2, TraitId } from '../../../engine/v2';
import { CRITICAL_TRAITS, TRAIT_BY_ID } from '../../../data/v2/traits';
import { SAFETY_ITEM_BY_ID } from '../../../data/v2/safetyItems';
import { PROJECT_BY_ID, TREE, isLineNode } from '../../../data/v2/tree';
import { Term, Tip, TipCard } from '../ui';
import { store } from '../store';
import * as F from '../fmt';
import { TRAIT_ICON } from '../icons';
import { C, div } from '../theme';
import { SfDrawer } from './safetyKit';
import './safetyDetection.css';

type SV = ReturnType<typeof safetyView>;
const tname = (t: string) => TRAIT_BY_ID[t as TraitId]?.name ?? F.words(t);

type Fams = ReturnType<typeof riskFamilies>;
const famRead = (f: Fams[number], pt: Partial<Record<TraitId, number>>) => { const ks = f.traits.filter((k) => CRITICAL_TRAITS.includes(k)); return ks.length ? ks.reduce((a, k) => a + (pt[k] ?? 0), 0) / ks.length : 1; };
const weakFamily = (fams: Fams, pt: Partial<Record<TraitId, number>>) => [...fams].filter((f) => f.critical).sort((a, b) => famRead(a, pt) - famRead(b, pt))[0];

/** The idea that would most help the family the instruments see least: a detection instrument not yet known, preferring
 *  one with teams on it, then one that can start now. */
function bestIdea(s: GameStateV2, fams: Fams): { id: string; name: string; active: boolean } | undefined {
  const weak = weakFamily(fams, sightLimit(s).perTrait);
  if (!weak) return undefined;
  let best: { id: string; name: string; score: number; active: boolean } | undefined;
  for (const n of TREE) {
    if (n.output?.kind !== 'instrument' || !isLineNode(n) || nodeKnown(s, n.id)) continue;
    const t = SAFETY_ITEM_BY_ID[n.output.item];
    if (!t) continue;
    const cov = weak.traits.reduce((a, k) => a + (t.reads?.[k] ?? 0), 0);
    if (cov <= 0) continue;
    const active = teamsOn(s, n.id).length > 0;
    const ready = projectReady(s, n.id) === true;
    const score = cov + (active ? 10 : ready ? 5 : 0);
    if (!best || score > best.score) best = { id: n.id, name: n.name, score, active };
  }
  return best ? { id: best.id, name: best.name, active: best.active } : undefined;
}

/** Sight limit if an idea works (at its instrument's published estimate): with its instrument owned. */
function uIfWorks(s: GameStateV2, id: string): number | undefined {
  const o = PROJECT_BY_ID[id]?.output;
  return o?.kind === 'instrument' ? sightLimitIfOwned(s, o.item) : undefined;
}

/** Month-start labels along the chart's week axis (history from the series days, then weekly ahead of today). */
function monthMarks(s: GameStateV2, days: number[], today: number, back: number, t0: number, total: number) {
  const dayAt = (i: number) => (i < back ? days[i] : today + (i - t0) * 7);
  const out: { i: number; label: string }[] = [];
  for (let i = 1; i <= total; i++) {
    const a = dateOf(s, dayAt(i - 1));
    const b = dateOf(s, dayAt(i));
    if (a.getUTCMonth() !== b.getUTCMonth()) out.push({ i, label: b.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) });
  }
  return out;
}

function RaceChart({ s, sv, cand }: { s: GameStateV2; sv: SV; cand: ReturnType<typeof bestIdea> }) {
  const S = s.series;
  const up = sv.validation;
  const n = S.Lmeasured.length;
  const back = Math.min(26, n);
  const L = S.Lmeasured.slice(n - back);
  const U = S.U.slice(n - back);
  const days = S.day.slice(n - back);
  const today = s.time.day;
  const ahead = 17;
  const Lnow = up.L;
  const Unow = sv.sightLimit.L;
  const capWk = (up.capPerMo * 7) / 30.4;
  const projL = Array.from({ length: ahead + 1 }, (_, i) => Lnow + capWk * i);
  const projU = Array.from({ length: ahead + 1 }, () => Unow);
  const ifU = useMemo(() => (cand ? uIfWorks(s, cand.id) : undefined), [s, store.version, cand?.id]);
  const ifEta = cand ? projectEta(s, cand.id) : Infinity;
  const ifWk = Number.isFinite(ifEta) ? Math.ceil(ifEta / 7) : undefined;
  const all = [...L, ...U, ...projL, ...projU, ...(ifU !== undefined ? [ifU] : [])].filter((x) => Number.isFinite(x));
  const lo = Math.max(0, Math.floor((Math.min(...all, Lnow) - 0.3) * 2) / 2); // levels start at 0
  const hi = Math.ceil((Math.max(...all, Lnow) + 0.3) * 2) / 2;
  const W = 700, H = 260, pl = 34, pr = 96, pt = 14, pb = 24;
  const total = back - 1 + ahead;
  const x = (i: number) => pl + (i / Math.max(1, total)) * (W - pl - pr);
  const y = (v: number) => pt + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (H - pt - pb);
  const path = (vs: number[], off = 0) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i + off).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const t0 = back - 1;
  const top = L.map((l, i) => Math.max(l, U[i]));
  const blind = `${top.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')} ${[...U].reverse().map((v, j) => `L${x(back - 1 - j)},${y(v)}`).join(' ')} Z`;
  const ptop = projL.map((l, i) => Math.max(l, projU[i]));
  const pblind = `${ptop.map((v, i) => `${i ? 'L' : 'M'}${x(t0 + i)},${y(v)}`).join(' ')} ${[...projU].reverse().map((v, j) => `L${x(t0 + ahead - j)},${y(v)}`).join(' ')} Z`;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += hi - lo > 3 ? 1 : 0.5) ticks.push(v);
  const months = monthMarks(s, days, today, back, t0, total);
  return (
    <div className="sfdet-race">
      <div className="sfdet-cap row-i"><Term id="sightLimit">Capability vs sight limit</Term> <span className="t3">· internal model · 6 mo back, 4 ahead</span><span className="sp" />
        <span className="sfdet-leg small"><span><i style={{ background: C.cap }} />Capability</span><span><i style={{ background: C.und }} />Sight limit</span><span><i className="hatch" />past it</span><span className="dim">- - projected</span></span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="sfdet-svg" data-test="race-chart">
        <defs><pattern id="sfdHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke={C.bad} strokeWidth="2" opacity="0.55" /></pattern></defs>
        {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="sfdet-grid" /><text x={pl - 6} y={y(v) + 3} className="sfdet-ax" textAnchor="end">{v.toFixed(1)}</text></g>)}
        {months.map((m) => <text key={m.i} x={x(m.i)} y={H - 6} className="sfdet-ax" textAnchor="middle">{m.label}</text>)}
        <path d={blind} fill="url(#sfdHatch)" />
        <path d={pblind} fill="url(#sfdHatch)" opacity={0.5} />
        <line x1={x(t0)} x2={x(t0)} y1={pt} y2={H - pb} className="sfdet-today" />
        <text x={x(t0) + 4} y={pt + 8} className="sfdet-ax">today</text>
        <path d={path(L)} stroke={C.cap} strokeWidth={3} fill="none" />
        <path d={path(U)} stroke={C.und} strokeWidth={3} fill="none" />
        <path d={path(projL, t0)} stroke={C.cap} strokeWidth={3} fill="none" strokeDasharray="5 4" />
        <path d={path(projU, t0)} stroke={C.und} strokeWidth={3} fill="none" strokeDasharray="5 4" />
        {ifU !== undefined && ifWk !== undefined && ifWk <= ahead && ifU > projU[ifWk] + 0.05 && (
          <g>
            <path d={`M${x(t0)},${y(Unow)} L${x(t0 + ifWk)},${y(projU[ifWk])} L${x(t0 + ifWk)},${y(ifU)} L${x(t0 + ahead)},${y(ifU)}`} stroke={C.watch} strokeWidth={3} fill="none" strokeDasharray="4 3" />
            <text x={x(t0 + ahead) + 4} y={y(ifU) + 3} className="sfdet-lab" fill={C.watch}><tspan>Sight limit</tspan><tspan x={x(t0 + ahead) + 4} dy={11}>if {cand?.name.split(' ')[0].toLowerCase()} works</tspan></text>
          </g>
        )}
        <text x={x(total) + 4} y={y(projL[ahead]) + 3 + (projL[ahead] >= projU[ahead] ? -6 : 6)} className="sfdet-lab" fill={C.cap}>capability</text>
        <text x={x(total) + 4} y={y(projU[ahead]) + 3 + (projL[ahead] >= projU[ahead] ? 6 : -6)} className="sfdet-lab" fill={C.und}>sight limit</text>
        {L.map((l, i) => (
          <Tip key={i} as="g" content={() => <TipCard title={fmtDate(dateOf(s, days[i]))} rows={[{ label: <Term id="L">Capability</Term>, value: F.num(l, 2) }, { label: <Term id="sightLimit">Sight limit</Term>, value: F.num(U[i], 2) }, { label: 'Past it by', value: F.num(Math.max(0, l - U[i]), 2), tone: l > U[i] ? 'neg' : 'neutral' }]} />}>
            <rect x={x(i) - 6} y={pt} width={12} height={H - pt - pb} fill="transparent" />
          </Tip>
        ))}
        <Tip as="g" content={() => <TipCard title={<><Term id="sightLimit">Sight limit</Term> · {fmtDate(dateOf(s, s.time.day))}</>} value={F.sight(sv.sightLimit)} rows={[
          { label: <>capability {F.num(up.capPerMo, 2, true)}/mo</>, value: up.notOnCurrent ? `${up.notOnCurrent} not validated on ${up.model ?? 'the model'}` : 'all validated on the model', tone: up.notOnCurrent ? 'neg' : 'pos' },
          ...(cand && ifU !== undefined ? [{ label: <>{cand.name} works</>, value: `level ${F.num(sv.sightLimit.L, 1)} → level ${F.num(ifU, 1)}` }] : []),
        ]}>The highest capability level at which your instruments together still read hidden-goal traits at 50% or better. The range is your uncertainty about each instrument.</TipCard>}>
          <circle cx={x(t0)} cy={y(Unow)} r={6} fill={C.panel} stroke={C.und} strokeWidth={2} data-test="u-point" />
        </Tip>
      </svg>
    </div>
  );
}


export function DetectionDrawer({ s, onClose }: { s: GameStateV2; onClose: () => void }) {
  const g = useMemo(() => sightGrid(s), [s, store.version]);
  const cur = Math.round(g.L);
  const sv = useMemo(() => safetyView(s), [s, store.version]);
  const cand = useMemo(() => bestIdea(s, riskFamilies(s)), [s, store.version]);
  return (
    <SfDrawer open onClose={onClose} title={<><Crosshair size={18} /> <Term id="detectionGrid">Detection by goal</Term></>} sub="· hidden-goal traits by capability level" home="detectionByLevel" test="detection-drawer">
      <div className="sfdet-cap">Believed reading of each hidden-goal trait at each capability level <span className="t3">(10 = best human)</span></div>
      <div className="det-grid" style={{ gridTemplateColumns: `150px repeat(${g.levels.length}, minmax(0, 1fr))` }}>
        <span />
        {g.levels.map((l) => <span key={l} className={`det-h num ${l === cur ? 'cur' : ''}`}>{l}</span>)}
        {g.rows.map((r) => {
          const Icon = TRAIT_ICON[r.trait];
          return [
            <span key={r.trait} className="det-t">{Icon && <Icon size={12} />}<Term id={`trait:${r.trait}`}>{tname(r.trait).replace('Successor alignment to self', 'Successor align.')}</Term></span>,
            ...r.det.map((d, i) => {
              const edge = d >= 0.5 && (r.det[i + 1] ?? 1) < 0.5;
              return (
                <Tip key={`${r.trait}${i}`} content={() => <TipCard title={`${tname(r.trait)} at level ${g.levels[i]}`} value={`${F.idx(d * 100)}% read`}>{d >= 0.5 ? 'Your instruments would read it at this level.' : 'Below 50%: your instruments would likely miss it at this level.'}</TipCard>}>
                  <span className={`det-c num ${g.levels[i] === cur ? 'cur' : ''} ${edge ? 'edge' : ''}`} style={{ background: div((d - 0.5) * 2.2) }}>{g.levels[i] === cur ? F.idx(d * 100) : ''}</span>
                </Tip>
              );
            }),
          ];
        })}
      </div>
      <div className="det-leg small dim">
        <span className="row-i"><i className="det-sw cur" /> your level</span>
        <span className="row-i"><i className="det-sw edge" /> last level at 50% or better</span>
      </div>
      <RaceChart s={s} sv={sv} cand={cand} />
    </SfDrawer>
  );
}
