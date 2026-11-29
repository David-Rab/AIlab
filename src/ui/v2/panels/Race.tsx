// The race (lead lanes; mockups rd/overview.png, overview-tip.png): the HOME of the lead detail, on Powers since 2026-11-29.
// One lane per active lab with a public model: how far its newest public model is from yours, your best guess and its
// likely (90%) range (leadLanes, B·intel). The top-strip LEAD chip and the risk levers link here (anchor ctl-leadtrack).
import type { ReactNode } from 'react';
import { bestMeasuredVersion, dateOf, fmtDate, leadLanes } from '../../../engine/v2';
import type { GameStateV2, LeadLane } from '../../../engine/v2';
import { store } from '../store';
import { Term, Tip, TipCard } from '../ui';
import { Card } from '../kit';
import { ICON } from '../icons';
import { C, labColor as labHue, monogram } from '../theme';
import './race.css';

const days = (d: number) => `${Math.abs(Math.round(d))} d`;
const side = (d: number) => (Math.round(d) > 0 ? 'ahead' : Math.round(d) < 0 ? 'behind' : 'level');
function rangeWords(lo: number, hi: number) {
  if (lo > 0 || hi < 0) return `${Math.min(Math.abs(lo), Math.abs(hi))}–${Math.max(Math.abs(lo), Math.abs(hi))} d ${lo > 0 ? 'ahead' : 'behind'}`;
  const f = (x: number) => (x > 0 ? `${x} ahead` : x < 0 ? `${-x} behind` : 'level');
  return `${f(lo)} – ${f(hi)}`;
}
const labColor = (l: LeadLane) => labHue(l.id);

/** The lane's range strip for its tooltip: you at 0, their best guess and likely range. */
function RangeStrip({ l, D }: { l: LeadLane; D: number }) {
  const w = 410;
  const x = (d: number) => ((Math.max(-D, Math.min(D, d)) + D) / (2 * D)) * w;
  return (
    <svg width={w} height={46} className="race-strip">
      <line x1={0} y1={18} x2={w} y2={18} stroke="#33435a" strokeWidth={2} />
      <rect x={x(0)} y={4} width={w - x(0)} height={28} fill="rgba(239,107,107,.07)" />
      <line x1={x(0)} y1={2} x2={x(0)} y2={34} stroke={C.you} strokeWidth={2} />
      <rect x={x(l.lo)} y={13} width={Math.max(2, x(l.hi) - x(l.lo))} height={10} rx={5} fill={labColor(l)} opacity={0.45} />
      <circle cx={x(l.ahead)} cy={18} r={8} fill={labColor(l)} />
      <text x={x(0)} y={44} className="race-st you" textAnchor="middle">you</text>
      {Math.abs(x(l.lo) - x(0)) > 24 && <text x={x(l.lo)} y={44} className="race-st" textAnchor="middle">{l.lo < 0 ? '−' : ''}{days(l.lo)}</text>}
      {Math.abs(x(l.hi) - x(0)) > 24 && <text x={x(l.hi)} y={44} className="race-st" textAnchor="middle">{l.hi < 0 ? '−' : ''}{days(l.hi)}</text>}
    </svg>
  );
}

function LaneTip({ s, l, D }: { s: GameStateV2; l: LeadLane; D: number }) {
  const you = bestMeasuredVersion(s)?.name; // UB-F: "you" = your best measured model (not one still in testing, not the AI-staff model)
  const sd = side(l.ahead);
  const intro: ReactNode = sd === 'behind'
    ? <>How far {l.name}'s newest public model trails yours, by your estimate.</>
    : <>How long until your newest public model matches {l.name}'s, by your estimate.</>;
  return (
    <TipCard title={<span>{l.name} <span className="dim small">{l.china ? 'China' : 'US lab'}</span></span>}
      value={<span className={sd === 'ahead' ? 'tone-neg' : 'tone-pos'}>{days(l.ahead)} {sd}</span>}>
      <div className="race-tip">
        <div>{intro}</div>
        <div className="tip-cap"><Term id="likelyRange">Likely range</Term></div>
        <RangeStrip l={l} D={D} />
        <div className="tip-cap">How you know</div>
        <div className="race-brk">
          <span><Term id="intelError">Intel report</Term></span><span className="num">{l.reportDay !== undefined ? fmtDate(dateOf(s, l.reportDay)) : 'none yet'}</span>
          <span className="dim">{l.publicModel ? `Their newest public model (${l.publicModel}), plus the gap their safety framework allows before release` : 'No public model yet: evaluator reports and intel only'}</span><span />
          <span>Your best measured model</span><span className="num">{you ?? '—'}</span>
        </div>
        <div className="race-links"><button className="ref-chip" data-ref={`lane-risk.${l.id}`} onClick={() => store.goto('world', { tab: 'risk' })}><ICON.world size={12} /> Risk from their models <ICON.go size={11} /></button></div>
      </div>
    </TipCard>
  );
}

function Lanes({ s }: { s: GameStateV2 }) {
  const lanes = leadLanes(s);
  const far = Math.max(365, ...lanes.map((l) => Math.max(Math.abs(l.lo), Math.abs(l.hi))));
  const D = far <= 365 ? 365 : Math.ceil(far / 180) * 180;
  const P = (d: number) => ((Math.max(-D, Math.min(D, d)) + D) / (2 * D)) * 100;
  const ticks = [-730, -540, -365, -180, -90, 90, 180, 365, 540, 730].filter((t) => Math.abs(t) <= D && (D <= 365 || Math.abs(t) !== 90));
  const tl = (t: number) => `${t > 0 ? '+' : '−'}${Math.abs(t) === 365 ? '1 yr' : Math.abs(t) === 730 ? '2 yr' : `${Math.abs(t)} d`}`;
  const you = bestMeasuredVersion(s)?.name; // UB-F: "you" = your best measured model (not one still in testing, not the AI-staff model)
  return (
    <div className="lanes" data-home="leadTrack" data-test="leadtrack">
      <div className="lane-ax">
        <div className="zone" style={{ left: `${P(0)}%` }} />
        {ticks.map((t) => <span key={t}><i className="axg" style={{ left: `${P(t)}%` }} /><span className="axl" style={{ left: `${P(t)}%` }}>{tl(t)}</span></span>)}
        <span className="zl behind" style={{ right: `${100 - P(0) + 1}%` }}>← behind you</span>
        <span className="zl ahead" style={{ left: `${P(0) + 1}%` }}>ahead of you →</span>
        <i className="youline" style={{ left: `calc(${P(0)}% - 1px)` }} />
        <span className="youtag" style={{ left: `${P(0)}%` }}>YOU{you ? ` · ${you}` : ''}</span>
      </div>
      {lanes.map((l) => (
        <Tip as="div" key={l.id} className="lane-w" content={() => <LaneTip s={s} l={l} D={D} />}>
          <div className="lane" data-lane={l.id}>
            <span className="ln">{l.name}<span className={`fl ${l.china ? 'cn' : ''}`}>{l.china ? 'China' : 'US'}</span></span>
            <div className="tr">
              <i className="base" />
              <i className="rg" style={{ left: `${P(l.lo)}%`, width: `${Math.max(0.4, P(l.hi) - P(l.lo))}%`, background: labColor(l) }} />
              <span className="dt" style={{ left: `${P(l.ahead)}%`, background: labColor(l) }}>{monogram(l.name)}</span>
            </div>
            <div className="lval">
              <b className={`num ${side(l.ahead)}`}>{days(l.ahead)}</b><span className="w2">{side(l.ahead) === 'level' ? 'level with you' : `${side(l.ahead)} ${side(l.ahead) === 'ahead' ? 'of ' : ''}you`}</span>
              <div className="rg2">likely {rangeWords(l.lo, l.hi)}</div>
            </div>
          </div>
        </Tip>
      ))}
      {!lanes.length && <div className="dim small">No rival lab is active.</div>}
    </div>
  );
}

/** The race card: the lanes, with their legend. */
export function Race({ s }: { s: GameStateV2 }) {
  return (
    <Card className="race-card" title={<span className="race-ttl"><ICON.lead size={18} /> The race</span>} sub="how far each lab's newest public model is from yours, in days of progress · your estimate" id="ctl-leadtrack"
      right={<span className="legend2"><span><i className="race-dot" style={{ background: C.rival }} />US lab</span><span><i className="race-dot" style={{ background: '#e05a9c' }} />China</span><span><i style={{ background: C.rival, opacity: 0.4, width: 22, height: 8, borderRadius: 4 }} /><Term id="likelyRange">likely range</Term></span></span>}>
      <Lanes s={s} />
    </Card>
  );
}
