// SAFETY › Incidents (SPEC-LEVERS §4.5, §5.5; L13). HOME of: the incident timeline by apparent cause, the incident cards (what
// happened, the automatic responses and their state, the legal clock and the disclose / withhold override, links), and the quiet
// list of deep looks (running, waiting, ended; what asked for each, what it found as belief changes). Reports and links only: no
// response menu. Reads believed, measured and fact readouts only (readoutsIncidents.ts, tell.ts); never an incident's true source.
import { useState } from 'react';
import { ChevronDown, ChevronUp, CircleDot, Eye, Hammer, History, Loader, Search, Siren } from 'lucide-react';
import {
  DEEP_LOOK, apparentAct, dateOf, fmtDate, incidentView, lookRows, mustReport, versionById, willDisclose,
} from '../../../engine/v2';
import { RL_FAMILY_LABEL } from '../../../data/v2/suites';
import { lookNowRefusal } from '../../../engine/v2/safety/lookNow';
import { stopPlan } from '../../../engine/v2/safety/stopModel';
import type { GameStateV2, Incident, IncidentView, LookRow, TraitId } from '../../../engine/v2';
import { TRAIT_BY_ID } from '../../../data/v2/traits';
import { ActBtn, Limit, Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import * as F from '../fmt';
import { useSafetyPick } from './SafetyRisks';
import './safetyIncidents.css';

/** Severity colours, Minor … Catastrophic (mockup palette). */
const SC = ['#8da2bd', '#e9b44c', '#ef8a5b', '#ef6b6b', '#d63a6a'];
const SEV = ['Minor', 'Serious', 'Severe', 'Critical', 'Catastrophic'];
const tname = (t: string) => TRAIT_BY_ID[t as TraitId]?.name ?? F.words(t);
const RISKS = { panel: 'safety', tab: 'risks' } as const;
const GUARDS = { panel: 'safety', tab: 'safeguards' } as const;
const BELIEFS = { panel: 'safety', tab: 'model' } as const;
const STAFF = { panel: 'lab', tab: 'work' } as const;
const short = (s: GameStateV2, d: number) => dateOf(s, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthYear = (s: GameStateV2, d: number) => dateOf(s, d).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function IncidentsTab({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const iv = incidentView(s, id);
  return (
    <div className="sfc sfc-one">
      <Timeline s={s} iv={iv} pickName={pick?.name ?? versionById(s, id)?.name} />
      <div className="sfc-cols">
        <Cards s={s} iv={iv} />
        <Looks s={s} />
      </div>
    </div>
  );
}

// ───────── timeline ─────────

function Legend({ pickName }: { pickName?: string }) {
  return (
    <span className="sfc-leg">
      {SEV.slice(0, 4).map((w, i) => <span key={w}><svg width={10 + 2 * i} height={10 + 2 * i}><circle cx={5 + i} cy={5 + i} r={4 + i} fill={SC[i]} /></svg><Term id="severity">{w}</Term></span>)}
      <span className="t3">·</span>
      <span><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#8da2bd" /></svg>{pickName ?? 'this model'}</span>
      <span><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="none" stroke="#8da2bd" strokeWidth="2" /></svg>earlier models</span>
      <span><svg width="16" height="16"><circle cx="8" cy="8" r="7" fill="none" stroke="#fff" strokeDasharray="2 2" /></svg><Term id="wentPublic">went public</Term></span>
    </span>
  );
}

function Timeline({ s, iv, pickName }: { s: GameStateV2; iv: IncidentView; pickName?: string }) {
  if (!iv.total) {
    return (
      <div className="card2 sfc-tl" data-home="incidentTimeline">
        <div className="sfc-hd"><Siren size={16} /><b><Term id="incident">Incidents</Term> by <Term id="apparentCause">apparent cause</Term></b><span className="q">none yet</span></div>
        <div className="sfc-empty" data-test="no-incidents">
          <CircleDot size={22} className="t3" />
          <div><b className="w">No incident so far.</b><div className="t3">An incident is a harmful act that got through your safeguards. <Term id="unstoppedHarm">Unstopped harm</Term> in the header is how many a year to expect; the act table shows where they would come from.</div></div>
          <span className="sp" /><Ref id="actTable" to={RISKS}>Risks</Ref>
        </div>
      </div>
    );
  }
  const today = s.time.day;
  const d0 = Math.min(iv.firstDay ?? today, today - 60) - 12;
  const d1 = today + 6;
  const W = 1180;
  const LX = 250;
  const LH = 30;
  const top = 16;
  const H = top + iv.lanes.length * LH + 24;
  const X = (d: number) => LX + ((d - d0) / Math.max(1, d1 - d0)) * (W - LX - 16);
  const laneY = (k: number) => top + k * LH + LH / 2;
  const months: { d: number; label: string }[] = [];
  for (let d = d0 + 1; d <= d1; d++) {
    const a = dateOf(s, d - 1);
    const b = dateOf(s, d);
    if (a.getUTCMonth() !== b.getUTCMonth()) months.push({ d, label: b.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) + (b.getUTCMonth() === 0 ? ` ${b.getUTCFullYear()}` : '') });
  }
  const showEvery = months.length > 18 ? 2 : 1;
  const laneOf = new Map(iv.lanes.map((l, k) => [l.apparent, k]));
  return (
    <div className="card2 sfc-tl" data-home="incidentTimeline">
      <div className="sfc-hd">
        <Siren size={16} /><b><Term id="incident">Incidents</Term> by <Term id="apparentCause">apparent cause</Term></b>
        <Tip content={() => <TipCard title={<Term id="incident">Incidents</Term>} value={`${iv.total}`} rows={[{ label: 'Open', value: `${iv.open}` }, { label: 'Taken up by a deep look', value: `${iv.investigated}` }, { label: <Term id="wentPublic">Went public</Term>, value: `${iv.wentPublic}` }]}>Every incident your lab has had, on every model. Open ones are still being handled; a fix and a disclosure are separate.</TipCard>}>
          <span className="q" data-test="inc-counts">{F.count(iv.total)} since {monthYear(s, iv.firstDay ?? today)} · <b className="w">{F.count(iv.open)} open</b>, {iv.investigated ? `${F.count(iv.investigated)} looked into` : 'none looked into'} · {iv.wentPublic ? F.count(iv.wentPublic) : 'none'} went public</span>
        </Tip>
        <span className="sp" />
        <Legend pickName={pickName} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="sfc-svg" data-test="incident-timeline">
        {iv.lanes.map((l, k) => (
          <g key={l.apparent} data-lane={l.apparent}>
            <line x1={LX} x2={W - 16} y1={laneY(k)} y2={laneY(k)} stroke="#243041" />
            <text x={0} y={laneY(k) - 1} className="sfc-ln">{l.act}</text>
            <text x={0} y={laneY(k) + 12} className="sfc-lt">{l.trait}</text>
            <text x={LX - 14} y={laneY(k) + 4} textAnchor="end" className="sfc-lc">{l.count}</text>
          </g>
        ))}
        {months.map((m, i) => (
          <g key={m.d}>
            <line x1={X(m.d)} x2={X(m.d)} y1={10} y2={top + iv.lanes.length * LH} stroke="#1b2430" />
            {i % showEvery === 0 && <text x={X(m.d)} y={H - 6} textAnchor="middle" className="sfc-ax">{m.label}</text>}
          </g>
        ))}
        {iv.holds.map((h) => (
          <g key={h.day} data-test="hold-mark">
            <line x1={X(h.day)} x2={X(h.day)} y1={6} y2={top + iv.lanes.length * LH} stroke="#e9b44c" strokeDasharray="3 3" />
            <text x={X(h.day) - 4} y={10} textAnchor="end" className="sfc-hold">{h.label}</text>
          </g>
        ))}
        {iv.dots.map((d) => {
          const k = laneOf.get(d.apparent) ?? 0;
          const r = 3 + d.severity;
          const c = SC[d.severity - 1];
          return (
            <Tip key={d.id} as="g" content={() => <TipCard title={<>{d.model} · {iv.lanes[k]?.act}</>} value={<Term id="severity">{d.word}</Term>} rows={[
              { label: 'Date', value: fmtDate(dateOf(s, d.day)) }, { label: 'Where', value: d.where },
              { label: 'Status', value: d.wentPublic ? 'went public' : d.status },
            ]} footer="The apparent cause is a guess; deep looks read the model behind it.">An incident: a harmful act that got through your safeguards.</TipCard>}>
              <g data-incident={d.id}>
                <circle cx={X(d.day)} cy={laneY(k)} r={r} fill={d.picked ? c : 'none'} fillOpacity={d.open ? 0.9 : 0.45} stroke={c} strokeWidth={d.picked ? 1 : 2} />
                {d.wentPublic && <circle cx={X(d.day)} cy={laneY(k)} r={r + 4} fill="none" stroke="#fff" strokeDasharray="2 2" />}
              </g>
            </Tip>
          );
        })}
      </svg>
    </div>
  );
}


// ───────── incident cards ─────────

/** Traits whose apparent cause is a training signal (an exploitable environment, grader or reward model). */
const SIGNAL_TRAITS: readonly string[] = ['RH', 'TGAME', 'PROXY'];
const CAUSE: Record<string, [string, string]> = {
  trait: ['a trait in this model', 'a guess until a deep look confirms it'],
  signal: ['a training signal', 'an exploitable grader or environment'],
  misuse: ['misuse by a user', 'a product guard stops it'],
};
const NO_FIX: Record<string, string> = {
  floor: 'those environments are already as hard as they get', recent: 'one finished in the last 90 days',
  queued: 'one is already queued', cash: 'not enough cash', none: 'no environment you own was in its post-training',
};

/** The deep look an incident asked for, if any. */
const lookOf = (s: GameStateV2, rows: LookRow[], inc: Incident): LookRow | undefined => {
  const l = s.player.safety.looks.find((x) => x.refs.includes(inc.id));
  return l ? rows.find((r) => r.id === l.id) : undefined;
};

function lookState(x: LookRow | undefined): string {
  if (!x) return 'none asked for';
  if (x.end) return 'ended: see Deep looks';
  return x.engineers > 0 ? `running${x.daysLeft !== undefined ? `, about ${F.days(x.daysLeft)} left` : ''}` : 'waiting for engineers';
}

function Cards({ s, iv }: { s: GameStateV2; iv: IncidentView }) {
  const [more, setMore] = useState(false);
  if (!iv.total) return null;
  const live = s.player.safety.incidents.filter((i) => i.status === 'open' || i.status === 'covered').sort((a, b) => b.severity - a.severity || b.day - a.day);
  const closed = s.player.safety.incidents.filter((i) => !live.includes(i)).sort((a, b) => b.day - a.day);
  const { open: lo, done: ld } = lookRows(s);
  const rows = [...lo, ...ld];
  return (
    <div className="sfc-groups" data-home="incidents">
      <div className="sfc-hd"><Siren size={16} /><b>To handle</b><span className="q">{live.length ? `${live.length} open` : 'none open'}</span></div>
      {!live.length && <div className="card2 sfc-none small"><CircleDot size={14} className="t3" /> No open incident.</div>}
      {live.map((i) => <IncidentCard key={i.id} s={s} inc={i} iv={iv} look={lookOf(s, rows, i)} />)}
      {closed.length > 0 && (
        <div className="card2 sfc-older" data-test="earlier-models">
          <div className="sfc-older-hd">
            <History size={14} className="t3" /><b className="w">Closed</b><Tip content={() => <TipCard title="Closed incidents" value={F.count(closed.length)} rows={[{ label: <Term id="wentPublic">Went public</Term>, value: F.count(iv.wentPublic) }]}>Incidents with nothing left to decide: disclosed, gone public, or settled.</TipCard>}><span className="t2">{F.count(closed.length)} incident{closed.length > 1 ? 's' : ''}{iv.wentPublic ? ` · ${F.count(iv.wentPublic)} went public` : ''}</span></Tip>
            <span className="sp" />
            <button className="btn btn-sm" data-test="earlier-show" onClick={() => setMore(!more)}>{more ? 'hide' : 'show'} {more ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</button>
          </div>
          {more && <div className="sfc-list">{closed.map((i) => <ClosedLine key={i.id} s={s} inc={i} iv={iv} />)}</div>}
        </div>
      )}
    </div>
  );
}

function ClosedLine({ s, inc, iv }: { s: GameStateV2; inc: Incident; iv: IncidentView }) {
  const d = iv.dots.find((x) => x.id === inc.id);
  return (
    <div className="sfc-inc small" data-incident={inc.id}>
      <span className="sfc-dot sm" style={{ background: SC[inc.severity - 1] }} />
      <span className="t2">{short(s, inc.day)}</span>
      <span className="w">{d?.model}</span><span className="t3">{apparentAct(inc.apparent).act}</span>
      <span className="sp" />
      <span className="t3">{inc.status === 'leaked' ? 'went public' : inc.status}</span>
    </div>
  );
}

function IncidentCard({ s, inc, iv, look }: { s: GameStateV2; inc: Incident; iv: IncidentView; look?: LookRow }) {
  const dot = iv.dots.find((x) => x.id === inc.id);
  const cause = CAUSE[inc.apparent === 'misuse' ? 'misuse' : SIGNAL_TRAITS.includes(inc.apparent) ? 'signal' : 'trait'];
  const covered = inc.status === 'covered';
  const stop = stopPlan(s, inc.versionId);
  return (
    <div className="card2 sfc-grp" data-incident={inc.id} data-group={inc.id}>
      <div className="sfc-grp-hd">
        <span className="sfc-dot" style={{ background: SC[inc.severity - 1] }} />
        <b className="w">{apparentAct(inc.apparent).act}</b>
        <Tip content={() => <TipCard title={<Term id="severity">{SEV[inc.severity - 1]}</Term>} value={`${inc.severity} of 5`}>How much harm it did, from Minor to Catastrophic.</TipCard>}><span className="t2">{SEV[inc.severity - 1]}</span></Tip>
        <span className="t3 small">{dot?.model} · {dot?.where} · {short(s, inc.day)}</span>
        <span className="sp" />
        <span className={`sfc-chip ${covered ? 'bad' : ''}`}>{covered ? 'covered up' : inc.exposure === 'internal' ? 'inside the lab' : 'customers saw it'}</span>
      </div>
      <div className="sfc-cause small"><span className="t2"><Term id="apparentCause">Apparent cause</Term>:</span> <b className="w">{cause[0]}</b> <span className="t3">({cause[1]})</span></div>
      <FixRow inc={inc} />
      <div className="sfc-resp" data-resp="look">
        <Search size={14} className="t3" />
        <span className="ellip small"><span className="w">Deep look</span> <span className="t3">{lookState(look)}</span></span>
        <ActBtn id="safety.lookNow" params={{ incidentId: inc.id }} label="Look into this now" testId={`inc-look.${inc.id}`} block={lookNowRefusal(s, { incidentId: inc.id })} />
      </div>
      <TellRow s={s} inc={inc} />
      <div className="sfc-links small">
        <Ref id="restraint" to={GUARDS}>Restraint</Ref><Ref id="modelBeliefs" to={BELIEFS}>Beliefs on {dot?.model}</Ref><Ref id="actTable" to={RISKS}>Act row</Ref>
        <span className="sp" />
        <ActBtn id="safety.stopModel" params={{ versionId: inc.versionId }} label="Stop using this model" testId={`inc-stop.${inc.id}`} block={typeof stop === 'string' ? stop : undefined} />
      </div>
    </div>
  );
}

/** The automatic environment fix and its state. */
function FixRow({ inc }: { inc: Incident }) {
  const fix = inc.fix;
  return (
    <div className="sfc-resp" data-resp="envFix">
      <Hammer size={14} className="t3" />
      <span className="ellip small">{fix?.family
        ? <><span className="w"><Term id="suiteHarden">Environments hardened</Term></span> <span className="t3">{RL_FAMILY_LABEL[fix.family]} · later runs train on fewer loopholes <Limit id="response.hardenFloor">each pass cuts less</Limit></span></>
        : <span className="t3">{fix?.skipped ? `No hardening pass: ${NO_FIX[fix.skipped]}` : 'Nothing to fix by itself: every later run uses every safety method you own'}</span>}</span>
      {fix?.family ? <Ref id="suiteHarden" to={{ panel: 'blueprint', tab: 'suites' }}>Environments</Ref> : <span />}
    </div>
  );
}

/** Disclosure status, the legal clock and the override. */
function TellRow({ s, inc }: { s: GameStateV2; inc: Incident }) {
  const yes = willDisclose(s, inc);
  const covered = inc.status === 'covered';
  const left = inc.reportBy !== undefined ? Math.max(0, inc.reportBy - s.time.day) : undefined;
  return (
    <div className="sfc-resp" data-resp="tell">
      <Eye size={14} className="t3" />
      <span className="ellip small" data-test="inc-disclosure">
        <span className="w">{covered ? 'Not reported by its deadline' : yes ? 'Will be reported' : 'Not reported'}</span>{' '}
        <span className="t3">{inc.disclose ? `(your choice: ${inc.disclose === 'yes' ? 'disclose' : 'withhold'})` : '(by your policy)'}</span>
        {inc.publicTimerDays !== undefined && !yes && <> <Limit id="incident.publicTimer" tone="bind">goes public in {F.days(inc.publicTimerDays)}</Limit></>}
        {mustReport(inc) && !covered && inc.reportBy !== undefined && <> <ReportClock s={s} by={inc.reportBy} left={left ?? 0} /></>}
      </span>
      <DisclosureBtns inc={inc} yes={yes} covered={covered} />
    </div>
  );
}

function DisclosureBtns({ inc, yes, covered }: { inc: Incident; yes: boolean; covered: boolean }) {
  if (covered) return null;
  return (
    <span className="sfc-btns">
      {!yes && <ActBtn id="safety.disclose" params={{ incidentId: inc.id, choice: 'yes' }} label="Disclose" testId={`inc-disclose.${inc.id}`} />}
      {yes && <ActBtn id="safety.disclose" params={{ incidentId: inc.id, choice: 'no' }} label="Withhold" testId={`inc-withhold.${inc.id}`} />}
      {inc.disclose && <ActBtn id="safety.disclose" params={{ incidentId: inc.id, choice: 'policy' }} label="Use policy" testId={`inc-policy.${inc.id}`} />}
    </span>
  );
}

function ReportClock({ s, by, left }: { s: GameStateV2; by: number; left: number }) {
  return (
    <Tip content={() => <TipCard title={<Term id="reportClock">Report clock</Term>} value={`${F.days(left)} left`} rows={[{ label: 'Report by', value: fmtDate(dateOf(s, by)) }]}>The law requires you to report this incident by then. Past it, not having reported is a cover-up: a fine, and worse if outsiders find it.</TipCard>}>
      <span className={left <= 5 ? 'tone-neg' : 't2'} data-test="inc-clock">report by {short(s, by)} ({F.days(left)} left)</span>
    </Tip>
  );
}

// ───────── deep looks ─────────

/** SPEC-LEVERS §4.5: the deep looks run themselves; this card only lists them (the one button is on the incident card). */
function Looks({ s }: { s: GameStateV2 }) {
  const { open, done } = lookRows(s);
  const running = open.filter((x) => x.engineers > 0);
  const next = Math.min(...running.map((x) => x.daysLeft ?? Infinity));
  return (
    <div className="card2 sfc-looks" data-home="investigations" id="ctl-investigate">
      <div className="sfc-hd">
        <Search size={16} /><b><Term id="investigation">Deep looks</Term></b>
        <Tip content={() => <TipCard title="Deep looks" value={F.count(open.length)} rows={[{ label: 'Running', value: F.count(running.length) }, { label: 'Waiting for engineers', value: F.count(open.length - running.length) }]}>They take safety engineers in a fixed order; the next result is the nearest finish among the running ones.</TipCard>}><span className="q" data-test="look-counts">{open.length ? `${running.length} running, ${open.length - running.length} waiting${Number.isFinite(next) ? ` · next result in about ${F.days(next)}` : ''}` : 'none open'}</span></Tip>
        <span className="sp" />
        <Ref id="safetyStaff" to={STAFF}>Safety staff</Ref>
      </div>
      <div className="sfc-looklist">
        {open.map((x) => <LookLine key={x.id} x={x} />)}
        {!open.length && <div className="t3 small">A deep look starts by itself after a serious or surprising incident, a disagreement between instruments, a suspected foothold or heavy safety training.</div>}
        {done.length > 0 && <div className="sfc-sep">Ended</div>}
        {done.map((x) => <LookLine key={x.id} x={x} />)}
        <div className="small t3"><Limit id="look.staffing">{DEEP_LOOK.engineers} engineers each · {DEEP_LOOK.maxDays} d at most</Limit></div>
      </div>
    </div>
  );
}

function LookLine({ x }: { x: LookRow }) {
  const changes = x.end?.changes ?? [];
  return (
    <div className={`sfc-look ${x.end ? 'done' : ''}`} data-case={x.id}>
      <div className="sfc-look-hd small">
        <span className={`sfc-chip ${x.end ? '' : x.engineers > 0 ? 'good' : ''}`}>{x.end ? 'ended' : x.engineers > 0 ? <><Loader size={11} /> running</> : 'waiting'}</span>
        <b className="w">{x.model}: {x.traits.map(tname).join(', ')}</b>
        <span className="sp" />
        {!x.end && x.daysLeft !== undefined && <Tip content={() => <TipCard title="Time left" value={`about ${F.days(x.daysLeft ?? 0)}`}>At today&apos;s engineers and compute; an estimate. A look stops after {DEEP_LOOK.maxDays} days whatever is done.</TipCard>}><span className="num t2">~{F.days(x.daysLeft)}</span></Tip>}
      </div>
      {!x.end && (
        <Tip content={() => <TipCard title="Deep look work" value={F.pct(x.progress)} rows={[{ label: <Term id="caseStaffing">Safety engineers</Term>, value: F.count(x.engineers) }, { label: <Term id="aiDoneShare">AI share</Term>, value: F.pct(x.aiShare) }]}>Share of its work done.</TipCard>}>
          <div className="sfc-pbar"><i style={{ width: `${Math.round(x.progress * 100)}%` }} /></div>
        </Tip>
      )}
      <div className="small t3">Asked by: {x.why.join(', ')}</div>
      {x.end && (
        <div className="small">
          {changes.length ? changes.map((c) => (
            <Tip key={c.trait} content={() => <TipCard title={<Term id={`trait:${c.trait}`}>{tname(c.trait)}</Term>} rows={[{ label: 'Before', value: `${F.pct(c.from.est)} ± ${F.pct(1.64 * c.from.sd)}` }, { label: 'After', value: `${F.pct(c.to.est)} ± ${F.pct(1.64 * c.to.sd)}` }]}>Your belief before and after the deep look.</TipCard>}>
              <span className="num sfc-chg">{tname(c.trait)} {F.pct(c.from.est)} → {F.pct(c.to.est)}</span>
            </Tip>
          )) : <span className="t3">Found nothing new</span>}
        </div>
      )}
    </div>
  );
}
