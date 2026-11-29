// Overview (UI-IA §5 Q4; mockups rd/overview.png, overview-tip.png): a HUB. "Your lab": the lab's loop, one box per
// screen with one verdict and a short reading (hubVerdicts, beliefs and facts); each box opens its screen, its numbers
// live there (tooltip = the breakdown). The race (lead lanes) lives on Powers (Race.tsx). No risk number here: your
// models' risk lives on SAFETY, world risk on World. Goals show only while the tutorial runs.
import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { hubVerdicts } from '../../../engine/v2';
import type { GameStateV2, HubBox, HubId } from '../../../engine/v2';
import { store } from '../store';
import { Term, Tip, TipCard } from '../ui';
import { Card } from '../kit';
import { ICON } from '../icons';
import { C } from '../theme';
import { Goals, goalsActive } from '../shell/Onboarding';
import './overview.css';

// ───────────────────────────── Your lab (hub) ─────────────────────────────

const BOX: Record<HubId, { name: string; icon: typeof ICON.L; panel: string; tab?: string; desc: string }> = {
  compute: { name: 'Compute', icon: ICON.computePanel, panel: 'compute', desc: 'Chips online, on order and waiting for power.' },
  lab: { name: 'Lab', icon: ICON.company, panel: 'lab', desc: 'Where your compute and people go, and what sits idle.' },
  research: { name: 'Research', icon: ICON.research, panel: 'research', desc: 'Your research programmes and what limits them.' },
  training: { name: 'Training', icon: ICON.runs, panel: 'blueprint', desc: 'Runs in progress and the next run.' },
  models: { name: 'Models', icon: ICON.models, panel: 'models', desc: 'Your models: in use and in testing.' },
  products: { name: 'Products', icon: ICON.deploy, panel: 'products', desc: 'What customers buy and what limits revenue.' },
  finance: { name: 'Finance', icon: ICON.finance, panel: 'finance', desc: 'Cash, runway and raising.' },
  safety: { name: 'Safety', icon: ICON.safety, panel: 'safety', desc: 'Safety staff and what they cover.' },
  world: { name: 'World', icon: ICON.world, panel: 'world', tab: 'risk', desc: 'Risk from rival labs, China, misuse and war.' },
};
const ROW: HubId[] = ['compute', 'lab', 'research', 'training', 'models', 'products', 'finance'];
const EDGE = ['chips', 'people', 'know-how', 'models', 'models', 'revenue'];
const TONE: Record<HubBox['tone'], string> = { good: C.good, warn: C.watch, info: '#8fb8ea', bad: C.bad };

function HubNode({ b, x, y, w, h, side }: { b: HubBox; x: number; y: number; w: number; h: number; side?: boolean }) {
  const d = BOX[b.id];
  const Icon = d.icon;
  return (
    <Tip as="div" className="hub-tipw" style={{ left: x, top: y, width: w, height: h }} content={() => (
      <TipCard title={d.name} value={<span style={{ color: TONE[b.tone] }}>{b.verdict}</span>} rows={b.rows.map((r) => ({ label: r.label, value: r.value }))}>
        {`${d.desc} Click to open ${d.name}.`}
      </TipCard>
    )}>
      <button className={`hn ${b.tone} ${side ? 'side' : ''}`} data-hub={b.id} onClick={() => store.goto(d.panel, d.tab ? { tab: d.tab } : {})}>
        <span className="h"><Icon size={14} />{d.name}<ChevronRight size={14} className="go" /></span>
        <span className="vd" data-test={`hub-verdict.${b.id}`}><i className="dot" />{b.verdict}</span>
        <span className="sb">{b.sub}</span>
      </button>
    </Tip>
  );
}

function Hub({ s }: { s: GameStateV2 }) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(1500);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const v = hubVerdicts(s);
  const NW = Math.min(190, (W - 32 - 6 * 50) / 7);
  const NH = 92;
  const Y = 124;
  const gap = (W - 32 - 7 * NW) / 6;
  const X = (i: number) => 16 + i * (NW + gap);
  const cx = (i: number) => X(i) + NW / 2;
  const mid = Y + NH / 2;
  const sy = Y + NH + 58;
  const sx = (cx(4) + cx(5)) / 2 - NW / 2;
  const H = sy + NH + 8;
  const line = '#4a5b72';
  const arrow = (x1: number, x2: number, y: number) => <g key={`a${x1}`}><line x1={x1} y1={y} x2={x2 - 7} y2={y} stroke={line} strokeWidth={2} /><path d={`M${x2 - 8},${y - 5} L${x2},${y} L${x2 - 8},${y + 5}`} fill={line} /></g>;
  const down = (x: number, y: number, col: string) => <path d={`M${x - 5},${y - 10} L${x},${y - 2} L${x + 5},${y - 10}`} fill={col} />;
  return (
    <div className="hub" ref={ref} style={{ height: H }} data-test="hub">
      <svg className="edges" width={W} height={H}>
        <path d={`M${cx(6)},${Y - 2} L${cx(6)},36 L${cx(0)},36 L${cx(0)},${Y - 9}`} fill="none" stroke={line} strokeWidth={2} />{down(cx(0), Y, line)}
        <path d={`M${cx(4)},${Y - 2} L${cx(4)},80 L${cx(1)},80 L${cx(1)},${Y - 9}`} fill="none" stroke="#7fe0cf" strokeWidth={2} strokeDasharray="6 5" />{down(cx(1), Y, '#7fe0cf')}
        {ROW.slice(0, -1).map((_, i) => arrow(X(i) + NW + 4, X(i + 1) - 4, mid))}
        <path d={`M${sx + NW / 2},${sy} L${sx + NW / 2},${sy - 22} M${cx(4)},${Y + NH} L${cx(4)},${sy - 22} L${cx(5)},${sy - 22} L${cx(5)},${Y + NH}`} fill="none" stroke="#22a394" strokeWidth={2} strokeDasharray="3 4" />
        <path d={`M${cx(6)},${sy} L${cx(6)},${Y + NH + 2}`} fill="none" stroke={line} strokeWidth={2} strokeDasharray="3 4" />
      </svg>
      <span className="el" style={{ left: (cx(0) + cx(6)) / 2, top: 27 }}>revenue and investors pay for chips and people</span>
      <span className="el ai" style={{ left: (cx(1) + cx(4)) / 2, top: 71 }}><ICON.agents size={12} /> your models join the lab as <Term id="agentPackage">AI staff</Term>: the <Term id="takeoffLoop">takeoff loop</Term></span>
      <span className="el saf" style={{ left: (cx(4) + cx(5)) / 2, top: sy - 32 }}>watches models at work</span>
      {EDGE.map((t, i) => <span key={i} className="el bare" style={{ left: X(i) + NW + gap / 2, top: mid + 8 }}>{t}</span>)}
      {ROW.map((id, i) => <HubNode key={id} b={v[id]} x={X(i)} y={Y} w={NW} h={NH} />)}
      <HubNode b={v.safety} x={sx} y={sy} w={NW} h={NH} side />
      <HubNode b={v.world} x={X(6)} y={sy} w={NW} h={NH} side />
    </div>
  );
}

export function Overview({ s }: { s: GameStateV2 }) {
  const goals = goalsActive(s);
  return (
    <div className="panel-v2 overview" data-panel="overview">
      <Card title={<span className="ov-ttl"><ICON.company size={18} /> Your lab</span>} sub="how the parts feed each other · each box opens its screen" id="ctl-coreloop">
        <Hub s={s} />
      </Card>
      {goals && <Goals s={s} />}
    </div>
  );
}
