// SAFETY › Overview (L1; approved mockup design/ux/mockups/saf2/overview.png). HOME of: the picked model's loss-of-control
// chain (would it act against you × gets past safeguards × footholds = exposure) with its exposure against what the world
// survives, the sight curve (how often your instruments read a hidden goal, by capability), unstopped harm by severity, and
// the state of the five decisions (Alignment, Instruments, Safeguards, Framework, Disclosure), each linking to where it is
// set. Reads believed, measured and fact readouts only.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, Compass, Eye, EyeOff, Megaphone, ScanEye, ScrollText, Shield, TriangleAlert, type LucideIcon } from 'lucide-react';
import {
  engine, incidentView, instrumentsGrid, isUnknown, measuredDomainOf, measuredLOf, MILESTONE_NAMES, ownedMethods, reAllocView, riskTableOf, runBand,
  runTraitPressure, safetyView, safPriorityList, sightCurve, sightGaps, tellControls, teamsOfKey, unstoppedBySeverity, versionById,
} from '../../../engine/v2';
import type { GameStateV2, LossRisk } from '../../../engine/v2';
import { LEVEL_KNOTS } from '../../../data/v2/calibration';
import { RISK_FAMILIES } from '../../../data/v2/agents';
import { CONTROL, THETA_PRIOR } from '../../../data/v2/danger';
import { RESTRAINT_LEVELS } from '../../../data/v2/restraint';
import { PRODUCT_DEFS } from '../../../data/v2/features';
import { SAFETY_ITEMS } from '../../../data/v2/safetyItems';
import { AGAINST } from '../../../engine/v2/core/traitInputs';
import { deploymentLevel } from '../../../engine/v2/core/restraint';
import { restrainDeployment } from '../../../engine/v2/safety/restrain';
import { chanceCertainty } from '../../../engine/v2/core/certainty';
import { store } from '../store';
import { Term, Tip, TipCard } from '../ui';
import * as F from '../fmt';
import { ICON } from '../icons';
import { arrows } from './runEffects';
import { CantSeeRange, chance, Hov, rate, useSafetyPick } from './safetyKit';
import { ActsDrawer } from './SafetyActs';
import { DetectionDrawer } from './SafetyDetection';
import './safetyOverview.css';

const Z90 = 1.64;
const CAP = '#9b6be0';
const DOMAIN_WORD: Record<string, string> = { CODE: 'Code', RSCH: 'AI research', REASON: 'Math & reasoning', AGENCY: 'Long tasks', SOCIAL: 'Social & general text', MEDIA: 'Media', CYBER: 'Cyber', BIO: 'Bio', PHYS: 'Physical' };
const cap1 = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
/** "0–14%" / "< 0.1%–0.9%": the low end without its sign. */
const span = (a: number, b: number) => `${a < 0.001 ? '0' : chance(a).replace('%', '')}–${chance(b)}`;

// ───────── small pieces ─────────

/** A link chip to another tab or screen (the one that moves a number). */
function Link({ to, label, icon: Icon, test }: { to: { panel: string; tab?: string }; label: string; icon?: LucideIcon; test?: string }) {
  return (
    <button className="sov-chip" data-test={test} onClick={() => store.goto(to.panel, to.tab ? { tab: to.tab } : {})}>
      {Icon && <Icon size={12} />}{label}{!Icon && <ChevronRight size={12} />}
    </button>
  );
}
const SAF = (tab: string) => ({ panel: 'safety', tab });

/** An element's pixel size, kept current: the charts are drawn to fit their box. */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [sz, setSz] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSz({ w: Math.floor(el.clientWidth), h: Math.floor(el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, sz] as const;
}

// ───────── what the world survives ─────────

const softplus = (x: number) => (x > 30 ? x : Math.log1p(Math.exp(x)));
/** P(world's limit < x): mirrors thetaCdf in engine/v2/safety/lossRisk.ts from the published prior (THETA_PRIOR) and the
 *  tolerance spread (CONTROL.toleranceSd); only public setup is read. */
function thetaCdf(sampled: boolean, x: number): number {
  if (x <= 0.05) return 0;
  if (x > 0.95) return 1;
  return thetaCdfRaw(sampled, x);
}
/** The same curve without the 5%..95% clip (the density is its slope; clipping it would draw a spike at the clip edge). */
function thetaCdfRaw(sampled: boolean, x: number): number {
  const w = CONTROL.toleranceSd;
  if (!sampled) return 1 / (1 + Math.exp(-(x - THETA_PRIOR.centre) / w));
  return Math.max(0, Math.min(1, (w / (THETA_PRIOR.hi - THETA_PRIOR.lo)) * (softplus((x - THETA_PRIOR.lo) / w) - softplus((x - THETA_PRIOR.hi) / w))));
}

function WorldChart({ w, h, sampled, r, lo, hi }: { w: number; h: number; sampled: boolean; r: LossRisk; lo: number; hi: number }) {
  const X1 = 0.7;
  const px = (x: number) => (x / X1) * w;
  const base = h - 26;
  const xs = Array.from({ length: 141 }, (_, i) => (i / 140) * X1);
  const dens = xs.map((x) => (x < 0.05 || x > 0.95 ? 0 : (thetaCdfRaw(sampled, x + 0.0025) - thetaCdfRaw(sampled, x - 0.0025)) / 0.005));
  const dmax = Math.max(1e-9, ...dens);
  const py = (d: number) => base - (d / dmax) * (h - 50);
  const curve = xs.map((x, i) => `${px(x).toFixed(1)},${py(dens[i]).toFixed(1)}`).join(' ');
  const peak = xs[dens.indexOf(dmax)];
  const ex = px(r.exposure);
  const flip = ex > w - 150;
  return (
    <svg className="sov-chart" width={w} height={h} data-test="ov-world">
      <polygon points={`0,${base} ${curve} ${w},${base}`} fill="rgba(239,107,107,.16)" stroke="none" />
      <polyline points={curve} fill="none" stroke="#ef6b6b" strokeWidth={2} />
      <rect x={px(lo)} y={h - 52} width={Math.max(3, px(hi) - px(lo))} height={14} rx={4} fill="rgba(233,180,76,.35)" stroke="#e9b44c" />
      <line x1={ex} x2={ex} y1={h - 64} y2={base} stroke="#fff" strokeWidth={2.5} />
      <line x1={0} x2={w} y1={base} y2={base} stroke="#33435a" />
      {[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t) => <text key={t} x={Math.min(w - 16, px(t) + 2)} y={h - 8} fill="#6b7c91" fontSize={12} className="sov-mono">{Math.round(t * 100)}%</text>)}
      <text x={flip ? ex - 8 : ex + 8} y={h - 68} textAnchor={flip ? 'end' : 'start'} fill="#fff" fontSize={13} fontWeight={650}>your exposure {chance(r.exposure)}</text>
      <text x={px(peak)} y={py(dmax) - 8} textAnchor="middle" fill="#f3a5a5" fontSize={13} fontWeight={650}>what the world survives</text>
    </svg>
  );
}

// ───────── loss-of-control chain ─────────

function Factor({ q, value, range, bar, tip, by, tone }: { q: ReactNode; value: ReactNode; range?: ReactNode; bar: ReactNode; tip: () => ReactNode; by: ReactNode; tone?: 'res' }) {
  return (
    <div className={`sov-fac ${tone ?? ''}`}>
      <div className="q">{q}</div>
      <Tip as="div" className="sov-facv" content={tip}>
        <div className="v">{value}{range && <span className="r">{range}</span>}</div>
        {bar}
      </Tip>
      <div className="by">{by}</div>
    </div>
  );
}

function Chain({ s, risk, name, onActs }: { s: GameStateV2; risk?: LossRisk; name: string; onActs: () => void }) {
  const [box, sz] = useBox();
  if (!risk) {
    return (
      <section className="sov-card sov-chain" data-home="lossRiskChain">
        <div className="sov-hd"><span className="ttl"><ICON.risk size={16} /><Term id="lossRisk">Loss-of-control risk</Term></span><span className="sp" /></div>
        <div className="sov-empty">{name === 'your model' ? 'No model runs yet.' : `${name} runs nowhere yet.`}</div>
      </section>
    );
  }
  const r = risk;
  const unk = isUnknown(r.lo, r.hi);
  const misLo = Math.max(0, r.mis - Z90 * r.misSd);
  const misHi = Math.min(1, r.mis + Z90 * r.misSd);
  const misUnk = isUnknown(misLo, misHi);
  const k = (1 - r.stopRate) * (1 + r.F);
  const sampled = s.setup.alignment === 'sampled';
  const world = thetaCdf(sampled, r.exposure);
  const verdict = world < 0.01 ? 'far below the limit' : world < 0.1 ? 'below the limit' : world < 0.5 ? 'near the limit' : 'past the limit';
  const barAt = (x: number, max: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  const MAXM = 0.3;
  return (
    <section className="sov-card sov-chain" data-home="lossRiskChain">
      <div className="sov-hd">
        <span className="ttl"><ICON.risk size={16} /><Term id="lossRisk">Loss-of-control risk</Term></span>
        <span className="q"><Hov title="Could act now" text={`The chain assumes ${name} could act against you today, with nothing able to stop it. It is a what-if, not a forecast.`}>if {name} could act now</Hov></span><span className="sp" />
        <button className="sov-chip" data-test="ov-by-act" onClick={onActs}>by act <ChevronRight size={12} /></button>
      </div>
      <div className="sov-top">
        <Tip as="div" className="sov-topv" content={() => <TipCard title={<Term id="lossRisk">Loss-of-control risk</Term>} value={unk ? "can't see" : chance(r.p)} rows={[
          ...(unk ? [] : [{ label: 'Best guess', value: chance(r.p) }]), { label: '90% range', value: `${chance(r.lo)} – ${chance(r.hi)}` },
          { label: 'Certainty', value: unk ? 'Unknown (range wider than 30 points)' : chanceCertainty(r.lo, r.hi).word },
          { label: <Term id="effOversight">Stop rate</Term>, value: F.pct(r.stopRate) },
        ]} footer="If it could act now. Your estimate only.">Your believed chance that {name} could act against you with nothing able to stop it.</TipCard>}>
          {unk ? <span className="big cant" data-test="sf-risk" data-risk={r.p.toFixed(5)}><EyeOff size={22} /> {chance(r.lo)} – {chance(r.hi)}</span>
            : <><span className="big" data-test="sf-risk" data-risk={r.p.toFixed(5)}>{chance(r.p)}</span><span className="t2 num rng">range {chance(r.lo)} – {chance(r.hi)}</span></>}
        </Tip>
      </div>
      <div className="sov-factors">
        <Factor q={<Term id="wouldAct">Would it act against you?</Term>} value={misUnk ? <EyeOff size={20} className="cant" /> : F.pct(r.mis, r.mis < 0.1 ? 1 : 0)} range={span(misLo, misHi)}
          tip={() => <TipCard title={<Term id="wouldAct">Would it act against you?</Term>} value={misUnk ? "can't see" : F.pct(r.mis, r.mis < 0.1 ? 1 : 0)} rows={[{ label: '90% range', value: span(misLo, misHi) }]}>How likely it is to act against you if it could, from your belief in its traits.</TipCard>}
          bar={misUnk ? <CantSeeRange est={r.mis} lo={misLo} hi={misHi} max={MAXM} /> : <div className="bar"><i style={{ width: barAt(r.mis, MAXM), background: CAP }} /><span className="rg" style={{ left: barAt(misLo, MAXM), width: `calc(${barAt(misHi, MAXM)} - ${barAt(misLo, MAXM)})` }} /></div>}
          by={<Link to={SAF('alignment')} label="Alignment" icon={Compass} test="ov-link-alignment" />} />
        <div className="op">×</div>
        <Factor q={<Term id="getsPast">Gets past safeguards</Term>} value={F.pct(1 - r.stopRate)} range={`stopped ${F.pct(r.stopRate)}`}
          tip={() => <TipCard title={<Term id="getsPast">Gets past safeguards</Term>} value={F.pct(1 - r.stopRate)} rows={[{ label: <Term id="effOversight">Stop rate</Term>, value: F.pct(r.stopRate) }]}>The share of its attempts your safeguards do not stop.</TipCard>}
          bar={<div className="bar"><i style={{ width: barAt(1 - r.stopRate, 1), background: '#8da2bd' }} /></div>}
          by={<Link to={SAF('safeguards')} label="Safeguards" icon={Shield} test="ov-link-safeguards" />} />
        <div className="op">×</div>
        <Factor q={<Term id="footholdCapacity">Footholds</Term>} value={`×${F.num(1 + r.F, 1)}`} range={r.knownF > 0 ? `${F.num(r.knownF, 2)} known` : 'none found'}
          tip={() => <TipCard title={<Term id="footholdCapacity">Footholds</Term>} value={`×${F.num(1 + r.F, 2)}`} rows={[{ label: 'Known', value: F.num(r.knownF, 2) }, { label: 'Expected, not found', value: F.num(r.unfoundF, 2) }, ...(r.reach > 0 ? [{ label: 'Backdoor reach', value: F.pct(r.reach) }] : [])]}>Hidden assets it has built multiply what gets past. Footholds you have not found are allowed for.</TipCard>}
          bar={<div className="bar"><i style={{ width: barAt(r.F, 1), background: '#ef6b6b' }} /></div>}
          by={<Link to={SAF('instruments')} label="Instruments" icon={ScanEye} test="ov-link-instruments" />} />
        <div className="op">=</div>
        <Factor tone="res" q={<Term id="exposure">Exposure</Term>} value={chance(r.exposure)} range={span(misLo * k, misHi * k)}
          tip={() => <TipCard title={<Term id="exposure">Exposure</Term>} value={chance(r.exposure)} rows={[{ label: '90% range', value: span(misLo * k, misHi * k) }]}>Would it act × gets past × footholds. Compare it with what the world survives below.</TipCard>}
          bar={<div className="bar"><i style={{ width: barAt(r.exposure, 0.7), background: 'var(--warn)' }} /></div>}
          by={verdict} />
      </div>
      <div className="sov-world">
        <div className="lbl">
          <span>Exposure vs <Term id="worldSurvives">what the world survives</Term></span>
          <span className="lg"><i className="mine" />your range</span><span className="lg"><i className="lim" />where the limit may be</span>
        </div>
        <div className="sov-box" ref={box}>{sz.w > 0 && sz.h > 0 && <WorldChart w={sz.w} h={sz.h} sampled={sampled} r={r} lo={misLo * k} hi={misHi * k} />}</div>
      </div>
    </section>
  );
}

// ───────── sight ─────────

/** Mean believed reading at a level, read off the curve. */
const readAt = (pts: { level: number; mean: number }[], L: number) => {
  for (let i = 0; i < pts.length - 1; i++) if (L <= pts[i + 1].level) return pts[i].mean + ((pts[i + 1].mean - pts[i].mean) * (L - pts[i].level)) / Math.max(1e-9, pts[i + 1].level - pts[i].level);
  return pts[pts.length - 1]?.mean ?? 0;
};

function SightChart({ w, h, pts, L, name, nextL, nextBand, edge, lo, hi }: {
  w: number; h: number; pts: { level: number; mean: number }[]; L: number; name: string; nextL?: number; nextBand?: [number, number]; edge?: number; lo: number; hi: number;
}) {
  const YMAX = Math.max(0.7, Math.min(1, Math.max(...pts.map((p) => p.mean)) * 1.08));
  const sx = (l: number) => 40 + ((l - lo) / (hi - lo)) * (w - 60);
  const sy = (v: number) => h - 30 - (v / YMAX) * (h - 50);
  const line = pts.map((p) => `${sx(p.level).toFixed(1)},${sy(p.mean).toFixed(1)}`).join(' ');
  const nowV = readAt(pts, L);
  const nextV = nextL !== undefined ? readAt(pts, nextL) : 0;
  // Milestone names under the axis, skipping one that would overlap the last drawn.
  const ticks: { k: number; n: string }[] = [];
  let lastX = -Infinity;
  LEVEL_KNOTS.forEach((kn, i) => { if (kn <= lo || kn >= hi) return; if (sx(kn) - lastX > 100) { lastX = sx(kn); ticks.push({ k: kn, n: MILESTONE_NAMES[i] }); } });
  const right = sx(L) > w - 150;
  const nextRight = nextL !== undefined && sx(nextL) > w - 130;
  return (
    <svg className="sov-chart" width={w} height={h} data-test="sight-curve">
      {edge !== undefined && <rect x={sx(edge)} y={sy(YMAX)} width={Math.max(0, sx(hi) - sx(edge))} height={sy(0) - sy(YMAX)} fill="rgba(239,107,107,.07)" />}
      <line x1={40} x2={w - 20} y1={sy(0.5)} y2={sy(0.5)} stroke="#6b7c91" strokeDasharray="5 5" />
      <text x={4} y={sy(0.5) + 4} fill="#9fb0c3" fontSize={12} className="sov-mono">50%</text>
      <text x={4} y={sy(0) + 4} fill="#6b7c91" fontSize={12} className="sov-mono">0%</text>
      <polyline points={line} fill="none" stroke="#22a394" strokeWidth={3} strokeLinejoin="round" />
      {edge !== undefined && <>
        <line x1={sx(edge)} x2={sx(edge)} y1={sy(YMAX)} y2={sy(0)} stroke="#9fb0c3" strokeDasharray="3 4" />
        <text x={sx(edge) + 6} y={sy(YMAX) + 14} fill="#9fb0c3" fontSize={12.5}>sight limit {F.level(edge)}</text>
        {sx(hi) - sx(edge) > 130 && <text x={sx(edge) + (sx(hi) - sx(edge)) * 0.6} y={sy(YMAX) + 14} fill="#f3a5a5" fontSize={12.5}>blind</text>}
      </>}
      {nextL !== undefined && <>
        {nextBand && <rect x={sx(nextBand[0])} y={sy(nextV) - 6} width={Math.max(4, sx(nextBand[1]) - sx(nextBand[0]))} height={12} rx={4} fill="rgba(233,180,76,.3)" stroke="#e9b44c" strokeDasharray="3 2" />}
        <circle cx={sx(nextL)} cy={sy(nextV)} r={5.5} fill="#e9b44c" />
        <text x={nextRight ? sx(nextL) - 12 : sx(nextL) + 12} y={sy(nextV) + 4} textAnchor={nextRight ? 'end' : 'start'} fill="#f4d79a" fontSize={13} fontWeight={650}>next run ~{F.pct(nextV)}</text>
      </>}
      <circle cx={sx(L)} cy={sy(nowV)} r={5.5} fill="#fff" />
      <text x={right ? sx(L) - 8 : sx(L) + 8} y={sy(nowV) - 12 < sy(YMAX) + 26 ? sy(nowV) + 22 : sy(nowV) - 12} textAnchor={right ? 'end' : 'start'} fill="#fff" fontSize={13} fontWeight={650}>{name} {F.pct(nowV)}</text>
      {ticks.map((t) => <g key={t.k}><line x1={sx(t.k)} x2={sx(t.k)} y1={sy(0) - 4} y2={sy(0) + 4} stroke="#6b7c91" /><text x={sx(t.k)} y={h - 8} textAnchor="middle" fill="#6b7c91" fontSize={12}>{t.n}</text></g>)}
    </svg>
  );
}

/** Which sight-curve window to draw: the level now, the next run's expected level, the axis range and the 50% edge. */
function sightWindow(s: GameStateV2, L: number) {
  const sc = sightCurve(s);
  const run = s.player.models.runs.find((r) => r.status === 'running' || r.status === 'paused');
  const band = run ? runBand(s, run) : undefined;
  const nextL = band && band[1] > 0 ? (band[0] + band[1]) / 2 : undefined;
  const lo = Math.max(0, Math.floor(Math.min(L, nextL ?? L) - 3.5));
  const hi = Math.min(15, Math.max(lo + 8, Math.ceil(Math.max(L, nextL ?? L) + 2)));
  const pts = sc.points.filter((p) => p.level >= lo - 1e-9 && p.level <= hi + 1e-9);
  const above = pts.filter((p) => p.mean >= 0.5);
  const edge = above.length ? above[above.length - 1].level : undefined;
  return { sc, band, nextL, lo, hi, pts, edge };
}

function SightWarn({ pts, nextL }: { pts: { level: number; mean: number }[]; nextL: number }) {
  return (
    <Tip content={() => <TipCard title="Next run past your sight" value={`~${F.pct(readAt(pts, nextL))} read`}>Your instruments would read a hidden goal in the next model less than half the time.</TipCard>}>
      <span className="sov-warn" data-test="ov-sight-warn"><TriangleAlert size={12} />next run past your sight</span>
    </Tip>
  );
}

function SightTip({ s, pts, L, name, nextL, edge }: { s: GameStateV2; pts: { level: number; mean: number }[]; L: number; name: string; nextL?: number; edge?: number }) {
  const gaps = sightGaps(s, nextL);
  const jobs = safetyView(s).validation.jobs;
  return (
    <TipCard title={<Term id="sightLimit">Sight</Term>} value={edge !== undefined ? `50% up to level ${F.level(edge)}` : 'below 50% everywhere'} rows={[
      { label: `${name} (level ${F.level(L)})`, value: `~${F.pct(readAt(pts, L))} read` },
      ...(nextL !== undefined ? [{ label: `Next run (level ${F.level(nextL)})`, value: `~${F.pct(readAt(pts, nextL))} read` }] : []),
      { label: 'Against your internal model', value: gaps.current.text },
      ...(gaps.planned && nextL !== undefined ? [{ label: 'Against the next run', value: gaps.planned.text }] : []),
      { label: 'Validations under way', value: jobs.length ? `${jobs.length} on ${jobs[0].model}` : 'none' },
    ]} footer="From what you believe of your instruments, not the truth.">How often your instruments together would read a hidden goal in a model of each capability level. Below the 50% line they miss more than they find.</TipCard>
  );
}

function Sight({ s, id, name, onGoals }: { s: GameStateV2; id?: string; name: string; onGoals: () => void }) {
  const [box, sz] = useBox();
  const v = versionById(s, id);
  const L = v ? measuredLOf(s, v).L : sightCurve(s).L;
  const { band, nextL, lo, hi, pts, edge } = useMemo(() => sightWindow(s, L), [s, store.version, L]);
  const past = nextL !== undefined && edge !== undefined && nextL > edge;
  return (
    <section className="sov-card sov-sight" data-home="sightCurve">
      <div className="sov-hd">
        <span className="ttl"><Eye size={16} /><Term id="sightLimit">Sight</Term></span>
        <span className="q">chance your instruments read a hidden goal</span><span className="sp" />
        {past && <SightWarn pts={pts} nextL={nextL} />}
        <button className="sov-chip" data-test="ov-by-goal" onClick={onGoals}>by goal <ChevronRight size={12} /></button>
      </div>
      <Tip as="div" className="sov-sightbox" content={() => <SightTip s={s} pts={pts} L={L} name={name} {...(nextL !== undefined ? { nextL } : {})} {...(edge !== undefined ? { edge } : {})} />}>
        <div className="sov-box" ref={box}>{sz.w > 0 && sz.h > 0 && pts.length > 1 && <SightChart w={sz.w} h={sz.h} pts={pts} L={L} name={name} lo={lo} hi={hi} {...(nextL !== undefined ? { nextL } : {})} {...(nextL !== undefined && band ? { nextBand: band } : {})} {...(edge !== undefined ? { edge } : {})} />}</div>
      </Tip>
    </section>
  );
}

// ───────── unstopped harm ─────────

function Harm({ s, id }: { s: GameStateV2; id?: string }) {
  const rt = useMemo(() => riskTableOf(s, id), [s, store.version, id]);
  const h = rt ? unstoppedBySeverity(rt.table) : undefined;
  const wide = !!h && h.acts > 0 && h.hi > 3 * Math.max(h.lo, 1e-9);
  const bins = (h?.bins ?? []).filter((b) => b.acts >= 0.0005);
  const max = Math.max(1e-9, ...bins.map((b) => b.acts));
  const per = h && h.acts >= 0.0005 && h.acts < 1 ? `about 1 in ${F.count(Math.round(1 / h.acts))} years` : '';
  return (
    <section className="sov-card sov-harm" data-home="unstoppedHarm">
      <div className="sov-hd">
        <span className="ttl"><ICON.incident size={16} /><Term id="unstoppedHarm">Unstopped harm</Term></span><span className="sp" />
        {h && <Tip content={() => <TipCard title={<Term id="unstoppedHarm">Unstopped harm</Term>} value={`${rate(h.acts)} acts / yr`} rows={[
          { label: '90% range', value: `${rate(h.lo)} – ${rate(h.hi)} / yr` }, ...(per ? [{ label: 'Best guess', value: per }] : []),
          { label: 'Where', value: rt!.where === 'staff' ? 'AI staff work' : rt!.product ?? 'a product' },
        ]} footer="Acts against the lab are left out: they feed Loss-of-control risk.">The harmful acts your safeguards are expected not to stop in a year; it predicts incidents.</TipCard>}>
          <span className="sov-harmv" data-test="sf-harm"><b className="num">{rate(h.acts)}</b><span className="t2"> acts / yr{wide ? ` (${rate(h.lo)}–${rate(h.hi)})` : per ? ` · ${per}` : ''}</span></span>
        </Tip>}
      </div>
      {!h && <div className="sov-empty sm">No AI staff work and no product yet.</div>}
      {h && <div className="sev">
        {bins.map((b) => <Tip key={b.word} as="div" className="sevr" content={() => <TipCard title={<Term id="severity">{b.word}</Term>} value={`${rate(b.acts)} / yr`}>Unstopped acts a year expected to be {b.word.toLowerCase()}.</TipCard>}>
          <span>{b.word}</span><i style={{ width: `${Math.max(2, (b.acts / max) * 100)}%` }} /><b className="num">{rate(b.acts)}</b>
        </Tip>)}
        {!bins.length && <span className="t3 none">none expected</span>}
      </div>}
    </section>
  );
}

// ───────── the five decisions ─────────

function Dec({ icon: Icon, name, set, sub, test, moves, links, children }: { icon: LucideIcon; name: string; set: ReactNode; sub: ReactNode; test: string; moves: ReactNode; links: ReactNode; children?: ReactNode }) {
  return (
    <section className="sov-card sov-dec" data-test={test}>
      <div className="sov-hd"><span className="ic"><Icon size={16} /></span><span className="ttl">{name}</span></div>
      <div className="set">{set}</div><div className="sub">{sub}</div>
      <div className="body">{children}</div>
      <div className="ft"><span className="mv">{moves}</span><span className="sp" />{links}</div>
    </section>
  );
}
const KV = ({ k, v, tone }: { k: ReactNode; v: ReactNode; tone?: string }) => <div className="kv"><span>{k}</span><b className={tone}>{v}</b></div>;

const RUN_WORD: Record<string, string> = { base: 'pretraining run', post: 'post-training run', continue: 'continued pretraining run', distill: 'distillation run' };
const SAFETY_NAME: Record<string, string> = Object.fromEntries(SAFETY_ITEMS.map((d) => [d.id, d.name]));

function AlignmentCard({ s }: { s: GameStateV2 }) {
  const run = s.player.models.runs.find((r) => r.status === 'running' || r.status === 'paused');
  const post = run?.post;
  const pushes = useMemo(() => {
    if (!run) return undefined;
    try {
      const tp = runTraitPressure(s, {
        kind: run.kind, poolShare: run.poolShare, ...(run.baseId ? { baseId: run.baseId } : {}), ...(run.base ? { base: run.base } : {}), ...(run.post ? { post: run.post } : {}),
        ...(run.grader ? { grader: run.grader } : {}), ...(run.teacherVersionId ? { teacherVersionId: run.teacherVersionId } : {}),
      });
      return RISK_FAMILIES.map((f) => ({ f, d: f.traits.reduce((a, t) => a + (tp[t] ?? 0), 0) })).filter((x) => arrows(x.d));
    } catch { return undefined; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, store.version, run?.id]);
  const used = (post?.methods ?? []).filter((m) => !m.startsWith(AGAINST));
  const owned = ownedMethods(s).length;
  const methods = used.length ? used.map((m) => SAFETY_NAME[m] ?? m).join(', ') : owned ? 'none used' : 'none owned yet';
  return (
    <Dec icon={Compass} name="Alignment" test="ov-dec-alignment" set={post ? cap1(post.safety) : run ? cap1(RUN_WORD[run.kind]) : 'No run'} sub={run ? (post ? 'safety in the running run' : 'safety is set in post-training') : 'nothing training'}
      moves={<>moves <Term id="wouldAct">Would it act against you?</Term></>} links={<Link to={{ panel: 'blueprint' }} label="Training" test="ov-link-training" />}>
      <KV k={<Term id="safetyMethod">Methods</Term>} v={post ? methods : '—'} />
      <KV k={<Term id="cot">Reasoning</Term>} v={post ? post.cot : '—'} />
      <div className="kv col"><span>Run in training <Term id="trainingPressure">pushes</Term></span>
        <span className="pushes" data-test="ov-pushes">{pushes === undefined ? <b>—</b> : pushes.length === 0 ? <b className="t2">little</b> : <>
          {pushes.filter((x) => x.d > 0).map(({ f }) => <span key={f.id} className="tone-neg">▲ {f.label}</span>)}
          {pushes.some((x) => x.d < 0) && <Tip content={() => <TipCard title="Pushed down" value={F.count(pushes.filter((x) => x.d < 0).length)}>{pushes.filter((x) => x.d < 0).map((x) => x.f.label).join(', ')}.</TipCard>}><span className="tone-pos">▼ {pushes.filter((x) => x.d < 0).length} lower</span></Tip>}
        </>}</span>
      </div>
    </Dec>
  );
}

function InstrumentsCard({ s, id }: { s: GameStateV2; id?: string }) {
  const teams = teamsOfKey(s.player, 'sci.saf').length;
  const list = useMemo(() => safPriorityList(s), [s, s.time.day, s.player.research.programmeOrder.join(','), s.player.teams.length]);
  const staffed = list.filter((v) => v.teams.length > 0).length;
  const grid = useMemo(() => instrumentsGrid(s, id), [s, store.version, id]);
  const validated = grid.rows.filter((r) => r.range.basis === 'validated').length;
  // The same reading as RESEARCH › Portfolio's research-engineer verdict.
  const re = reAllocView(s);
  const lim = engine.production(s, 'player').label;
  const nRE = teamsOfKey(s.player, 're.cap').length;
  const reShort = re.needs.some((n) => n.short > 1e-6 && Number.isFinite(n.demand));
  const warn = nRE === 0 ? 'no research engineers' : lim === 'labor-bound' || lim === 'human-bound' || list.some((v) => v.limited) ? 'limited by research engineers' : reShort ? 'short of research engineers' : undefined;
  return (
    <Dec icon={ScanEye} name="Instruments" test="ov-dec-instruments" set={<Hov title="Safety teams" value={F.count(teams)} rows={[{ label: 'Programmes staffed', value: `${staffed} of ${list.length}` }]} text="Teams assigned to safety research. Each one works a programme from the priority list.">{`${teams} safety ${teams === 1 ? 'team' : 'teams'}`}</Hov>}
      sub={<Hov title="Safety programmes" value={`${staffed} of ${list.length}`} text="Programmes with at least one team on them. Unstaffed programmes make no progress.">{`${staffed} of ${list.length} programmes staffed`}</Hov>}
      moves={<>moves <Term id="sightLimit">Sight</Term></>}
      links={<><Link to={{ panel: 'research', tab: 'projects' }} label="Research" test="ov-link-research" /><Link to={{ panel: 'lab' }} label="Lab" test="ov-link-lab" /></>}>
      <Tip as="div" className="dots" content={() => <TipCard title="Safety programmes" value={`${staffed} of ${list.length} staffed`}>Each square is a programme: solid has the teams it wants, hatched has some, empty has none.</TipCard>}>
        {list.map((v) => <span key={v.rowId} className={v.teams.length >= Math.max(1, v.want) ? 'on' : v.teams.length ? 'part' : ''} />)}
      </Tip>
      {warn && <div className="kv"><span className="warn"><TriangleAlert size={12} /> {warn}</span></div>}
      <KV k={<Term id="validation">Instruments validated</Term>} v={grid.rows.length ? <Hov title="Instruments validated" value={`${validated} of ${grid.rows.length}`} text="Instruments whose reading has been checked against known cases, so their range is narrow. Unchecked ones are guesses.">{`${validated} of ${grid.rows.length}`}</Hov> : 'none owned'} />
    </Dec>
  );
}

function SafeguardsCard({ s }: { s: GameStateV2 }) {
  const staff = restrainDeployment(s, 'staff');
  const products = s.player.deployments.filter((d) => d.status !== 'withdrawn' && d.channel !== 'internal' && d.channel !== 'open');
  const rows = [...(staff ? [{ d: staff, name: 'AI staff' }] : []), ...products.map((d) => ({ d, name: PRODUCT_DEFS[d.channel]?.name ?? d.channel }))].map((x) => ({ ...x, lv: deploymentLevel(x.d, s) }));
  const labels = new Set(rows.map((r) => r.lv?.label ?? '—'));
  const SHOWN = 4;
  return (
    <Dec icon={Shield} name="Safeguards" test="ov-dec-safeguards" set={!rows.length ? 'Nothing to restrain' : labels.size === 1 ? `${[...labels][0]} everywhere` : 'Mixed levels'} sub={<Hov title="Deployments" value={F.count(rows.length)} text="The ways your models run for others or for you (AI staff and live products). Each has its own restraint level.">{`${rows.length} ${rows.length === 1 ? 'deployment' : 'deployments'}`}</Hov>}
      moves={<>moves <Term id="getsPast">Gets past safeguards</Term></>} links={<Link to={SAF('safeguards')} label="Safeguards" test="ov-link-safeguards-card" />}>
      {rows.slice(0, SHOWN).map((r) => (
        <div className="kv" key={r.d.id} data-dep={r.d.id}>
          <span>{r.name}</span>
          <Tip content={() => <TipCard title={<Term id="restraintLevel">Restraint level</Term>} value={r.lv?.label ?? '—'}>The highest level whose every item this deployment meets. Change it on Safeguards.</TipCard>}>
            <span className="lvrow"><span className="lvl">{[1, 2, 3, 4].map((i) => <span key={i} className={i <= RESTRAINT_LEVELS.indexOf(r.lv?.level ?? 'light') + 1 ? 'on' : ''} />)}</span><b>{r.lv?.label ?? '—'}</b></span>
          </Tip>
        </div>
      ))}
      {rows.length > SHOWN && <div className="kv"><span className="t3">+{rows.length - SHOWN} more</span></div>}
    </Dec>
  );
}

/** The capability rule closest to holding this model: the smallest gap above its measured skill. */
function closestRule(s: GameStateV2, fw: ReturnType<typeof safetyView>['framework'], v: ReturnType<typeof versionById>) {
  if (!v) return undefined;
  return fw.rules.filter((r) => r.trigger.kind === 'capability').map((r) => {
    const t = r.trigger as { domain: string; level: number };
    const at = measuredDomainOf(s, v, t.domain as never);
    return { r, t, at, gap: t.level - at };
  }).filter((x) => x.gap > 0).sort((a, b) => a.gap - b.gap)[0];
}

function NextRule({ next, name }: { next: NonNullable<ReturnType<typeof closestRule>>; name: string }) {
  const max = Math.max(next.t.level, next.at) * 1.14;
  return (
    <>
          <KV k="Next rule" v={next.r.label} />
          <Tip as="div" className="mini" content={() => <TipCard title={next.r.label} value={`at ${F.level(next.t.level)}`} rows={[{ label: `${name}: ${DOMAIN_WORD[next.t.domain] ?? next.t.domain} (measured)`, value: F.level(next.at) }, { label: 'Levels to go', value: F.level(next.gap) }]}>When its measured skill reaches the level, the rule {next.r.holds === 'training' ? 'holds frontier training' : 'holds launches'} until its safeguards and evidence are in place.</TipCard>}>
            <i style={{ width: `${Math.min(100, (next.at / max) * 100)}%`, background: CAP }} /><span className="tk" style={{ left: `${(next.t.level / max) * 100}%` }} />
          </Tip>
          <div className="kv"><span className="num t3"><Hov title={`${name}: ${DOMAIN_WORD[next.t.domain] ?? next.t.domain}`} value={F.level(next.at)} rows={[{ label: 'Rule line', value: F.level(next.t.level) }, { label: 'Levels to go', value: F.level(next.gap) }]} text="The model's measured skill in the domain the next rule watches.">{DOMAIN_WORD[next.t.domain] ?? next.t.domain} {F.level(next.at)}</Hov></span><span className="num t3"><Hov title={next.r.label} value={`at ${F.level(next.t.level)}`} rows={[{ label: 'Measured now', value: F.level(next.at) }, { label: 'Levels to go', value: F.level(next.gap) }]} text={`When measured skill reaches the line, the rule holds ${next.r.holds === 'training' ? 'frontier training' : 'launches'} until its safeguards and evidence are in place.`}>holds {next.r.holds === 'training' ? 'training' : 'launches'} at {F.level(next.t.level)}</Hov></span></div>
    </>
  );
}

function FrameworkCard({ s, id }: { s: GameStateV2; id?: string }) {
  const fw = safetyView(s).framework;
  const v = versionById(s, id);
  const hold = fw.holds[0];
  const holdRule = hold ? fw.rules.find((r) => r.id === hold.ruleId) : undefined;
  const next = closestRule(s, fw, v);
  return (
    <Dec icon={ScrollText} name="Framework" test="ov-dec-framework"
      set={hold ? <span className="bad" data-test="sf-hold">Hold</span> : <span className="good" data-test="sf-hold">No hold</span>}
      sub={hold ? `${holdRule?.label ?? hold.ruleId} holds ${hold.target === 'training' ? 'frontier training' : 'a launch'}${fw.holds.length > 1 ? ` (+${fw.holds.length - 1})` : ''}` : 'nothing held'}
      moves="gates what runs" links={<Link to={SAF('framework')} label="Framework" test="ov-link-framework" />}>
      {hold ? <KV k="Needs" v={hold.missing.join(', ') || '—'} />
        : next ? <NextRule next={next} name={v?.name ?? 'Model'} /> : <KV k="Next rule" v="none" />}
      <KV k={<Term id="releaseChecks">Release checks</Term>} v={cap1(fw.evalDepth)} />
    </Dec>
  );
}

function DisclosureCard({ s, id }: { s: GameStateV2; id?: string }) {
  const t = tellControls(s);
  const iv = incidentView(s, id);
  const waiting = t.incidents.filter((i) => i.mustReport && i.status === 'open' && !i.willDisclose).length;
  const done = t.commitments.filter((c) => c.done).length;
  return (
    <Dec icon={Megaphone} name="Disclosure" test="ov-dec-disclosure" set={t.policies.find((p) => p.id === t.policy)?.label ?? '—'} sub={<Term id="disclosure">disclosure policy</Term>}
      moves="moves what the world knows" links={<Link to={SAF('disclosure')} label="Disclosure" test="ov-link-disclosure" />}>
      <KV k={<Term id="incident">Incidents</Term>} v={iv.total ? `${F.count(iv.total)}${iv.open ? ` · ${F.count(iv.open)} open` : ''}` : 'none'} />
      <KV k={<Term id="reportClock">Must report</Term>} v={waiting ? `${F.count(waiting)} waiting` : 'nothing waiting'} {...(waiting ? { tone: 'warn' } : {})} />
      <KV k={<Term id="publicCommitments">Public commitments</Term>} v={<Hov title="Public commitments" value={`${done} of ${t.commitments.length}`} text="Promises you made in public that you have kept so far. Breaking one costs trust.">{`${done} of ${t.commitments.length}`}</Hov>} />
    </Dec>
  );
}

// ───────── the tab ─────────

export function SafetyOverview({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const [acts, setActs] = useState(false);
  const [goals, setGoals] = useState(false);
  const name = pick?.name ?? versionById(s, id)?.name ?? 'your model';
  return (
    <div className="sov">
      <Chain s={s} {...(pick?.risk ? { risk: pick.risk } : {})} name={name} onActs={() => setActs(true)} />
      <div className="sov-right">
        <Sight s={s} {...(id ? { id } : {})} name={name} onGoals={() => setGoals(true)} />
        <Harm s={s} {...(id ? { id } : {})} />
      </div>
      <div className="sov-decs" data-home="decisionStates">
        <AlignmentCard s={s} />
        <InstrumentsCard s={s} {...(id ? { id } : {})} />
        <SafeguardsCard s={s} />
        <FrameworkCard s={s} {...(id ? { id } : {})} />
        <DisclosureCard s={s} {...(id ? { id } : {})} />
      </div>
      {goals && <DetectionDrawer s={s} onClose={() => setGoals(false)} />}
      {acts && <ActsDrawer s={s} onClose={() => setActs(false)} />}
    </div>
  );
}
