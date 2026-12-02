// SAFETY > Disclosure tab. Follows design/ux/mockups/saf2/disclosure.png. HOME of: the incident timeline and list with each
// incident's disclosure status, legal clock and override; the disclosure policy; findings you could disclose; the link to
// published results; the public commitments. Reads incidentView (readoutsIncidents.ts) and tellControls (safety/tell.ts).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Ban, BookOpenCheck, Check, ChevronDown, ChevronRight, ChevronUp, Clock, Eye, EyeOff, FileSearch, Handshake, Megaphone, ScanSearch, ScrollText, Siren, Timer } from 'lucide-react';
import { apparentAct, dateOf, fmtDate, incidentView, lookRows, mustReport, safetyView, tellControls, versionById, willDisclose } from '../../../engine/v2';
import type { GameStateV2, Incident, IncidentView } from '../../../engine/v2';
import { lookNowRefusal } from '../../../engine/v2/safety/lookNow';
import { stopPlan } from '../../../engine/v2/safety/stopModel';
import { ActBtn, Limit, Term, Tip, TipCard } from '../ui';
import { FTYPE, recordRows } from './resultRecord';
import { Hov, SfDrawer } from './safetyKit';
import * as F from '../fmt';
import { RL_FAMILY_LABEL } from '../../../data/v2/suites';
import './safetyDisclosure.css';

/** Severity ramp, Minor to Catastrophic: grey, amber, orange, red, deep red. */
const SC = ['#8b93a3', '#e9b44c', '#ee8f50', '#ef6b6b', '#d6304a'];
const SEV = ['Minor', 'Serious', 'Severe', 'Critical', 'Catastrophic'];
const COMMIT_ICON = { framework: ScrollText, monitorability: Eye, whistleblower: Handshake } as const;
const COMMIT_VERB = { framework: 'Publish', monitorability: 'Pledge', whistleblower: 'Open' } as const;
const NO_FIX: Record<string, string> = {
  floor: 'those environments are already as hard as they get', recent: 'one finished in the last 90 days',
  queued: 'one is already queued', cash: 'not enough cash', none: 'no environment you own was in its post-training',
};
/** Rows shown before the earlier-incidents toggle; open and covered ones always show. */
const SHOWN = 6;

const short = (s: GameStateV2, d: number) => dateOf(s, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
type IncidentDot = IncidentView['dots'][number];
const live = (i: Incident) => i.status === 'open' || i.status === 'covered';

export function SafetyDisclosure({ s }: { s: GameStateV2 }) {
  const [drawer, setDrawer] = useState(false);
  const iv = incidentView(s);
  const t = tellControls(s);
  return (
    <div className="sdc">
      <Incidents s={s} dots={iv.dots} />
      <div className="sdc-right">
        <div className="card2" data-home="disclosure" id="ctl-disclosure">
          <div className="sdc-hd"><Megaphone size={16} /><b><Term id="disclosure">Disclosure policy</Term></b></div>
          <div className="sdc-seg">{t.policies.map((p) => <span key={p.id} className={t.policy === p.id ? 'on' : ''}><ActBtn id="safety.disclosurePolicy" params={{ policy: p.id }} label={p.label} testId={`disclosure.${p.id}`} /></span>)}</div>
        </div>
        <div className="card2" data-home="disclosable">
          <div className="sdc-hd"><FileSearch size={16} /><b>Findings you could disclose</b><span className="q"><Hov title="Findings you could disclose" value={t.items.length || 'none'} rows={[{ label: 'Will be disclosed', value: F.count(t.items.filter((x) => x.willDisclose).length) }]} text="Things your safety work has found that you could tell the public. Each is disclosed or kept private by your policy or your choice.">{t.items.length || 'none'}</Hov></span></div>
          {t.items.map((i) => (
            <div className="sdc-rw f" key={i.id} data-test="tell-item">
              <ScanSearch size={16} /><span><Hov title={i.label} value={i.willDisclose ? 'Will be disclosed' : 'Stays private'} text="A finding you could tell the public. Your disclosure policy decides, unless you override it here.">{i.label}</Hov></span>
              <span className="sp" />
              <Chip tone="" icon={i.willDisclose ? Check : EyeOff}>{i.willDisclose ? 'Will be disclosed' : 'Stays private'}</Chip>
              <Override yes={i.willDisclose} override={i.override} params={{ itemId: i.id }} id={i.id} kind="item" />
            </div>
          ))}
        </div>
        <div className="card2" data-home="publishResults">
          <div className="sdc-hd"><BookOpenCheck size={16} /><b>Published results</b><span className="sp" /><button className="ref-chip" id="ctl-findings" data-test="results-open" onClick={() => setDrawer(true)}>Results <span className="num">{safetyView(s).results.length}</span> <ChevronRight size={12} /></button></div>
          <div className="sdc-pub">
            <span className="seg-acts">{(['none', 'selective', 'all'] as const).map((p) => <span key={p} className={t.publishResults.policy === p ? 'on' : ''}><ActBtn id="safety.publishPolicy" testId={`safety.publishPolicy.${p}`} params={{ policy: p }} label={p[0].toUpperCase() + p.slice(1)} /></span>)}</span>
            <Tip content={() => <TipCard title={<Term id="publishPolicy">Publish policy</Term>} value={F.count(t.publishResults.unpublished)} rows={[{ label: 'Unpublished', value: F.count(t.publishResults.unpublished) }]}>Safety research results not yet public. The policy decides which go out by themselves.</TipCard>}><span className="t3">{t.publishResults.unpublished ? `${F.count(t.publishResults.unpublished)} waiting` : 'none waiting'}</span></Tip>
          </div>
        </div>
        <div className="card2" data-home="commitments">
          <div className="sdc-hd"><Handshake size={16} /><b>Public commitments</b></div>
          {t.commitments.map((c, k) => {
            const Ic = COMMIT_ICON[c.id];
            return (
              <div className={`sdc-rw ${k ? '' : 'f'}`} key={c.id} data-test={`commit.${c.id}`}>
                <Ic size={16} /><span>{c.id === 'monitorability' ? <Term id="pledge">{c.label}</Term> : c.label}</span><span className="sp" />
                {c.done ? <Chip tone="good" icon={Check}>Made</Chip> : <ActBtn id={c.action} label={COMMIT_VERB[c.id]} testId={`commit-${c.id}`} />}
              </div>
            );
          })}
        </div>
      </div>
      <SfDrawer open={drawer} onClose={() => setDrawer(false)} title={<><BookOpenCheck size={18} /> <Term id="finding">Results</Term></>} sub={`· ${safetyView(s).results.length} from safety research`} home="findings" test="results-drawer">
        <Results s={s} />
      </SfDrawer>
    </div>
  );
}

const day = (s: GameStateV2, d: number) => fmtDate(dateOf(s, d)).replace(/, \d{4}$/, '');

/** Safety research results and their Publish buttons (the policy sits on the card). */
function Results({ s }: { s: GameStateV2 }) {
  const rows = [...safetyView(s).results].reverse();
  return (
    <div className="sdc-res find-list">
      {rows.map((f) => {
        const ft = FTYPE[f.type];
        return (
          <div className="sf-find sdc-find" key={f.id} data-finding={f.id}>
            <span className={`ftype2 ${ft.tone}`}><ft.icon size={12} />{ft.label}</span>
            <Tip content={() => <TipCard title={f.title} rows={recordRows(s, f)} />}><span className="ellip">{f.title}</span></Tip>
            <span className="t3 sm">{day(s, f.day)}</span>
            {f.published ? <span className="tag2 good">published</span> : f.type === 'gaveUp' ? null : <ActBtn id="safety.publish" testId={`safety.publish.${f.id}`} params={{ resultId: f.id }} label="Publish" />}
          </div>
        );
      })}
      {!rows.length && <div className="t3 small">No results yet.</div>}
    </div>
  );
}

function Chip({ tone, icon: Ic, children }: { tone: '' | 'good' | 'bad' | 'warn'; icon: typeof Check; children: ReactNode }) {
  return <span className={`sdc-chip ${tone}`}><Ic size={12} />{children}</span>;
}

/** Disclose / Withhold choice for one incident or finding; "Use policy" only once an override is set. */
function Override({ yes, override, params, id, kind }: { yes: boolean; override?: 'yes' | 'no'; params: Record<string, string>; id: string; kind: 'inc' | 'item' }) {
  return (
    <>
      <span className="sdc-two">
        <span className={override === 'yes' || (!override && yes) ? 'on' : ''}><ActBtn id="safety.disclose" params={{ ...params, choice: 'yes' }} label="Disclose" testId={`${kind}-disclose.${id}`} /></span>
        <span className={override === 'no' || (!override && !yes) ? 'on' : ''}><ActBtn id="safety.disclose" params={{ ...params, choice: 'no' }} label="Withhold" testId={`${kind}-withhold.${id}`} /></span>
      </span>
      {override && <ActBtn id="safety.disclose" params={{ ...params, choice: 'policy' }} label="Use policy" testId={`${kind}-policy.${id}`} />}
    </>
  );
}

/** The incident counts that the per-row chips do not add up for you. */
function IncCounts({ s }: { s: GameStateV2 }) {
  const iv = incidentView(s);
  const tc = tellControls(s);
  const waiting = tc.incidents.filter((i) => i.mustReport && i.status === 'open' && !i.willDisclose);
  const near = waiting.reduce<number | undefined>((m, i) => (i.daysLeft !== undefined && (m === undefined || i.daysLeft < m) ? i.daysLeft : m), undefined);
  const disclosed = s.player.safety.incidents.filter((i) => i.status === 'disclosed').length;
  return (
    <TipCard title={<Term id="incident">Incidents</Term>} value={F.count(iv.total)} rows={[
      { label: 'Open', value: F.count(iv.open) },
      { label: <Term id="reportClock">Waiting to be told</Term>, value: waiting.length ? `${F.count(waiting.length)}${near !== undefined ? ` · nearest deadline in ${F.days(near)}` : ''}` : 'none', tone: waiting.length ? 'neg' : 'neutral' },
      { label: <Term id="wentPublic">Went public before you chose</Term>, value: F.count(iv.wentPublic) },
      { label: 'Disclosed by you', value: F.count(disclosed) },
      { label: 'Taken up by a deep look', value: F.count(iv.looked) },
    ]}>Every incident your lab has had, on every model. Waiting ones are must-report incidents your policy or choice is holding back.</TipCard>
  );
}

function Incidents({ s, dots }: { s: GameStateV2; dots: IncidentDot[] }) {
  const [more, setMore] = useState(false);
  const incs = [...s.player.safety.incidents].sort((a, b) => b.day - a.day);
  if (!incs.length) {
    return (
      <div className="card2 sdc-inc" data-home="incidents">
        <div className="sdc-hd"><Siren size={16} /><b><Term id="incident">Incidents</Term></b><span className="q">none</span></div>
        <div className="sdc-empty" data-test="no-incidents">No incident so far.</div>
      </div>
    );
  }
  const today = s.time.day;
  const first = incs[incs.length - 1].day;
  const span = Math.max(1, today - first);
  const X = (d: number) => 2 + ((d - first) / span) * 96;
  const shown = incs.filter((i, k) => live(i) || k < SHOWN);
  const hidden = incs.filter((i) => !shown.includes(i));
  const byId = new Map(dots.map((d) => [d.id, d]));
  const ticks = [first, Math.round((first + today) / 2), today];
  return (
    <div className="card2 sdc-inc" data-home="incidents">
      <div className="sdc-hd">
        <Siren size={16} /><b><Term id="incident">Incidents</Term></b><Tip content={() => <IncCounts s={s} />}><span className="q" data-test="inc-counts">{incs.length}</span></Tip>
        <span className="sdc-lg">{SEV.map((w, i) => <span key={w}><i style={{ background: SC[i] }} /><Term id="severity">{w}</Term></span>)}</span>
      </div>
      <div className="sdc-strip" data-test="incident-timeline">
        <span className="ln" /><span className="today" />
        {incs.map((i) => {
          const d = byId.get(i.id);
          const r = 4 + i.severity * 1.6;
          return (
            <Tip key={i.id} as="span" content={() => <TipCard title={<>{d?.model} · {apparentAct(i.apparent).act}</>} value={<Term id="severity">{SEV[i.severity - 1]}</Term>} rows={[{ label: 'Date', value: fmtDate(dateOf(s, i.day)) }, { label: 'Where', value: d?.where ?? '' }]}>An incident: a harmful act that got through your safeguards.</TipCard>}>
              <span data-incident={i.id} className={`dt ${i.status === 'leaked' ? 'leak' : ''} ${live(i) ? '' : 'dim'}`} style={{ left: `${X(i.day)}%`, width: r * 2, height: r * 2, background: SC[i.severity - 1] }} />
            </Tip>
          );
        })}
        {ticks.map((d, k) => <span key={k} className="ax" style={{ left: `${k === 0 ? 2 : k === 2 ? 98 : 50}%` }}>{short(s, d)}</span>)}
      </div>
      <div className="sdc-lh"><span>Date</span><span>Severity</span><span>Model</span><span>What happened</span><span><Term id="apparentCause">Apparent cause</Term></span><span className="r"><Term id="disclosure">Disclosure</Term></span></div>
      {shown.map((i) => <Row key={i.id} s={s} inc={i} dot={byId.get(i.id)} />)}
      {hidden.length > 0 && (
        <div className="sdc-more" data-test="earlier-models">
          <span className="t2">{F.count(hidden.length)} earlier</span><span className="sp" />
          <button className="btn btn-sm" data-test="earlier-show" onClick={() => setMore(!more)}>{more ? 'hide' : 'show'} {more ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</button>
        </div>
      )}
      {more && hidden.map((i) => <Row key={i.id} s={s} inc={i} dot={byId.get(i.id)} />)}
    </div>
  );
}

function Row({ s, inc, dot }: { s: GameStateV2; inc: Incident; dot?: IncidentDot }) {
  const a = apparentAct(inc.apparent);
  const model = dot?.model ?? versionById(s, inc.versionId)?.name ?? 'a model';
  const stop = stopPlan(s, inc.versionId);
  return (
    <div className="sdc-ir" data-incident={inc.id}>
      <span className="t2">{short(s, inc.day)}</span>
      <span className="sdc-sv"><i style={{ background: SC[inc.severity - 1] }} /><Tip content={() => <TipCard title={<Term id="severity">{SEV[inc.severity - 1]}</Term>} value={`${inc.severity} of 5`}>How much harm it did, from Minor to Catastrophic.</TipCard>}><span>{SEV[inc.severity - 1]}</span></Tip></span>
      <span>{model}</span>
      <span><Fixes s={s} inc={inc}>{a.act}</Fixes> <span className="t3">· {dot?.where}</span></span>
      <span className="t2">{a.trait}</span>
      <span className="sdc-st"><Status s={s} inc={inc} /></span>
      <span className="sdc-acts">
        <ActBtn id="safety.lookNow" params={{ incidentId: inc.id }} label="Look into this now" testId={`inc-look.${inc.id}`} block={lookNowRefusal(s, { incidentId: inc.id })} />
        <ActBtn id="safety.stopModel" params={{ versionId: inc.versionId }} label="Stop using this model" testId={`inc-stop.${inc.id}`} block={typeof stop === 'string' ? stop : undefined} />
      </span>
    </div>
  );
}

/** What happened, with the automatic environment fix in its tooltip. */
function Fixes({ s, inc, children }: { s: GameStateV2; inc: Incident; children: ReactNode }) {
  const fix = inc.fix;
  const text = fix?.family
    ? <>Environments hardened: {RL_FAMILY_LABEL[fix.family]}. Later runs train on fewer loopholes. <Limit id="response.hardenFloor">Each pass cuts less.</Limit></>
    : fix?.skipped ? `No hardening pass: ${NO_FIX[fix.skipped]}.` : 'Nothing to fix by itself: every later run uses every safety method you own.';
  const lk = s.player.safety.looks.find((x) => x.refs.includes(inc.id));
  const row = lk ? [...lookRows(s).open, ...lookRows(s).done].find((r) => r.id === lk.id) : undefined;
  const look = !row ? 'none asked for' : row.end ? 'ended: see Deep looks on Instruments' : row.engineers > 0 ? `running${row.daysLeft !== undefined ? `, about ${F.days(row.daysLeft)} left` : ''}` : 'waiting for engineers';
  const cause = inc.apparent === 'misuse' ? 'misuse by a user: a product guard stops it' : ['RH', 'TGAME', 'PROXY'].includes(inc.apparent) ? 'a training signal: an exploitable grader or environment' : 'a trait in this model: a guess until a deep look confirms it';
  return (
    <Tip content={() => (
      <TipCard title="Automatic fix" rows={[
        { label: 'Seen by', value: inc.status === 'covered' ? 'covered up' : inc.exposure === 'internal' ? 'inside the lab' : 'customers' },
        { label: <Term id="apparentCause">Apparent cause</Term>, value: cause },
        { label: <Term id="deepLook">Deep look</Term>, value: look },
      ]}>{text}</TipCard>
    )}><span>{children}</span></Tip>
  );
}

/** Disclosure status chips, and the override on open incidents. */
function Status({ s, inc }: { s: GameStateV2; inc: Incident }) {
  if (inc.status === 'covered') return <Chip tone="bad" icon={Ban}>Covered up</Chip>;
  if (inc.status === 'disclosed') return <Chip tone="good" icon={Check}>Disclosed</Chip>;
  if (inc.status === 'leaked') return <Chip tone="bad" icon={Eye}>Went public</Chip>;
  const yes = willDisclose(s, inc);
  const left = inc.reportBy !== undefined ? Math.max(0, inc.reportBy - s.time.day) : undefined;
  const must = mustReport(inc) && inc.reportBy !== undefined && !yes;
  return (
    <>
      {yes && <Chip tone="" icon={Check}>Will be disclosed</Chip>}
      {must && (
        <Tip content={() => <TipCard title={<Term id="reportClock">Report clock</Term>} value={`${F.days(left ?? 0)} left`} rows={[{ label: 'Report by', value: fmtDate(dateOf(s, inc.reportBy ?? 0)) }]}>The law requires you to report this incident by then. Past it, not having reported is a cover-up: a fine, and worse if outsiders find it.</TipCard>}>
          <span data-test="inc-clock"><Chip tone="warn" icon={Clock}>Must report by {short(s, inc.reportBy ?? 0)} · {F.days(left ?? 0)}</Chip></span>
        </Tip>
      )}
      {!yes && !must && <span data-test="inc-disclosure"><Chip tone="" icon={EyeOff}>Withheld</Chip></span>}
      {inc.publicTimerDays !== undefined && !yes && <Limit id="incident.publicTimer" tone="bind"><Chip tone="warn" icon={Timer}>goes public in {F.days(inc.publicTimerDays)}</Chip></Limit>}
      <Override yes={yes} override={inc.disclose} params={{ incidentId: inc.id }} id={inc.id} kind="inc" />
    </>
  );
}
