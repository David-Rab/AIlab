// SAFETY › Tell (SPEC-LEVERS §5.3; L13). HOME of the fifth decision: the disclosure policy, the items besides incidents that can be
// disclosed (found blind spots, hidden-goal evidence), the link to publishing results, and the public commitments. Everything is
// read from tellControls (safety/tell.ts), the one list of the decision's controls. A single incident's disclose / withhold sits
// on its card (Incidents); this tab counts what waits on a report.
import { Check, FileText, Megaphone, ScrollText } from 'lucide-react';
import { tellControls } from '../../../engine/v2';
import type { GameStateV2 } from '../../../engine/v2';
import { ActBtn, Term, Tip, TipCard } from '../ui';
import { Ref } from '../kit';
import * as F from '../fmt';
import './safetyHold.css';

const POLICY_NOTE: Record<string, string> = {
  legal: 'Report what the law requires, on time. Nothing else.',
  full: 'Report every incident outsiders could see, serious internal ones, and every finding.',
  none: 'Report nothing. A must-report incident becomes a cover-up at its deadline.',
};

const COMMIT_VERB = { framework: 'Publish', monitorability: 'Pledge', whistleblower: 'Open' } as const;

export function TellTab({ s }: { s: GameStateV2 }) {
  const t = tellControls(s);
  const inc = s.player.safety.incidents;
  const waiting = t.incidents.filter((i) => i.mustReport && i.status === 'open' && !i.willDisclose);
  const near = waiting.reduce<number | undefined>((m, i) => (i.daysLeft !== undefined && (m === undefined || i.daysLeft < m) ? i.daysLeft : m), undefined);
  const leaked = inc.filter((i) => i.status === 'leaked').length;
  const disclosed = inc.filter((i) => i.status === 'disclosed').length;
  return (
    <div className="sfc sfc-two">
      <div className="sfc-main">
        <div className="card2 sft-policy" data-home="disclosure" id="ctl-disclosure">
          <div className="sfc-hd">
            <Megaphone size={16} /><b><Term id="disclosure">Disclosure policy</Term></b>
            <span className="sp" />
            <span className="sfc-seg">{t.policies.map((p) => <span key={p.id} className={t.policy === p.id ? 'on' : ''}><ActBtn id="safety.disclosurePolicy" params={{ policy: p.id }} label={p.label} testId={`disclosure.${p.id}`} /></span>)}</span>
          </div>
          <div className="small t2 sfo-note">{POLICY_NOTE[t.policy]}</div>
          <div className="sfo-row" data-test="tell-waiting">
            <span className="sfo-what small">
              {waiting.length
                ? <Tip content={() => <TipCard title={<Term id="reportClock">Report clock</Term>} value={`${F.count(waiting.length)} waiting`}>Incidents the law requires you to report that your policy or your choice is holding back. Each becomes a cover-up at its deadline.</TipCard>}><span><b className="w num">{F.count(waiting.length)}</b> <span className="t2">must-report incident{waiting.length > 1 ? 's' : ''} not reported{near !== undefined ? `; the nearest deadline is in ${F.days(near)}` : ''}</span></span></Tip>
                : <span className="t2">No must-report incident is waiting.</span>}
            </span>
            <span className="sp" />
            {waiting.length > 0 && <Ref id="incidents" to={{ panel: 'safety', tab: 'incidents' }}>Incidents</Ref>}
          </div>
          {inc.length > 0 && (
            <Tip content={() => <TipCard title={<Term id="wentPublic">Went public</Term>} value={`${leaked}`} rows={[{ label: 'Disclosed by you', value: `${disclosed}` }]}>Incidents outsiders found before you chose.</TipCard>}>
              <div className="small t2"><b className="w num">{F.count(leaked)}</b> went public before you chose{disclosed ? ` · ${F.count(disclosed)} disclosed by you` : ''}</div>
            </Tip>
          )}
        </div>
        <div className="card2 sft-items" data-home="disclosable">
          <div className="sfc-hd"><FileText size={16} /><b>Findings you could disclose</b><span className="q">{t.items.length ? `${t.items.length} not public` : 'none'}</span></div>
          {t.items.map((i) => (
            <div className="sfo-row" key={i.id} data-test="tell-item">
              <span className="sfo-what small"><span className="w">{i.label}</span> <span className="t3">{i.override ? `(your choice: ${i.override === 'yes' ? 'disclose' : 'withhold'})` : '(by your policy)'} {i.willDisclose ? 'will be disclosed' : 'stays private'}</span></span>
              <span className="sp" />
              <span className="sfc-btns">
                {!i.willDisclose && <ActBtn id="safety.disclose" params={{ itemId: i.id, choice: 'yes' }} label="Disclose" testId={`item-disclose.${i.id}`} />}
                {i.willDisclose && <ActBtn id="safety.disclose" params={{ itemId: i.id, choice: 'no' }} label="Withhold" testId={`item-withhold.${i.id}`} />}
                {i.override && <ActBtn id="safety.disclose" params={{ itemId: i.id, choice: 'policy' }} label="Use policy" testId={`item-policy.${i.id}`} />}
              </span>
            </div>
          ))}
          {!t.items.length && <div className="t3 small">A blind spot you found or evidence of hidden goals in a model you run shows up here. Only the full policy discloses them by itself.</div>}
        </div>
      </div>
      <div className="sfc-side">
        <div className="card2 sft-publish" data-home="publishResults">
          <div className="sfc-hd"><ScrollText size={16} /><b><Term id="publishPolicy">Publish results</Term></b><span className="sp" /><Ref id="safetyResults" to={{ panel: 'safety', tab: 'instruments' }}>Results</Ref></div>
          <div className="small t2 sfo-note">Policy: <b className="w">{t.publishResults.policy}</b> · <Tip content={() => <TipCard title="Unpublished results" value={F.count(t.publishResults.unpublished)}>Safety research results not yet public. The policy decides which go out by themselves.</TipCard>}><span>{t.publishResults.unpublished ? `${F.count(t.publishResults.unpublished)} result${t.publishResults.unpublished > 1 ? 's' : ''} unpublished` : 'nothing waiting'}</span></Tip></div>
        </div>
        <div className="card2 sft-commit" data-home="commitments">
          <div className="sfc-hd"><Megaphone size={16} /><b>Public commitments</b></div>
          <div className="t3 small sfo-note">A promise made in public; breaking it later is seen.</div>
          {t.commitments.map((c) => (
            <div className="sfo-row" key={c.id} data-test={`commit.${c.id}`}>
              <span className="sfo-what w">{c.id === 'monitorability' ? <Term id="pledge">{c.label}</Term> : c.label}</span>
              <span className="sp" />
              {c.done ? <span className="sfc-chip good"><Check size={12} /> done</span> : <ActBtn id={c.action} label={COMMIT_VERB[c.id]} testId={`commit-${c.id}`} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

