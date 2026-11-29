// Bottom bar (IA.md L0 item 7, TAGS.md §4): decision chips with ring timers, the flash after a player action, and ONE
// headline line (s.headlines only; the recent list on hover). Everything else that needs the player is a tag (shell/tags.ts).
import { dateOf, eventDef, fmtMonth, isCapProject } from '../../../engine/v2';
import { PROJECT_BY_ID } from '../../../data/v2/tree';
import type { GameStateV2, LogEntry } from '../../../engine/v2';
import { store } from '../store';
import { Rich, Tip, TipCard } from '../ui';
import { ICON } from '../icons';
import { C } from '../theme';

export const KIND_PANEL: Record<string, string> = {
  incident: 'safety', research: 'safety', finance: 'finance', gov: 'powers', china: 'powers', rival: 'powers', public: 'powers',
  world: 'world', company: 'lab', milestone: 'models', alert: 'risk', news: 'world', model: 'safety', security: 'lab',
};
export const KIND_ICON: Record<string, typeof ICON.alert> = {
  incident: ICON.incident, research: ICON.finding, finance: ICON.finance, gov: ICON.exec, china: ICON.china, rival: ICON.rival, public: ICON.public,
  world: ICON.world, company: ICON.company, milestone: ICON.milestone, alert: ICON.alert, news: ICON.headline, model: ICON.models, security: ICON.securityEvent,
};
const KIND_TAG: Record<string, string> = { incident: 'SAFETY', research: 'SAFETY', model: 'SAFETY', finance: 'FINANCE', company: 'COMPANY', gov: 'GOVERNMENT', china: 'CHINA', rival: 'RIVALS', public: 'PUBLIC', world: 'WORLD', milestone: 'MODELS', alert: 'RISK', security: 'SECURITY' };
export const kindTag = (k: string) => KIND_TAG[k] ?? k.toUpperCase();

/** B4: where a log entry opens. Entries of kind `research` go to Safety (lines, tools, findings, investigations) except
 *  capability ones: a capability project's result opens its card on Research › Projects, a run, base or version opens
 *  Models (their home). Everything else by kind (KIND_PANEL). */
export interface LogRoute { key: string; panel: string; tab?: string; projectId?: string; tag: string }
export function logRoute(s: GameStateV2, e: Pick<LogEntry, 'kind' | 'ref'>): LogRoute {
  if (e.kind === 'research' && e.ref) {
    if (isCapProject(PROJECT_BY_ID[e.ref])) return { key: 'research.cap', panel: 'research', tab: 'projects', projectId: e.ref, tag: 'RESEARCH' };
    const m = s.player.models;
    if (m.runs.some((r) => r.id === e.ref) || m.bases.some((b) => b.id === e.ref) || m.versions.some((v) => v.id === e.ref)) return { key: 'research.models', panel: 'models', tag: 'MODELS' };
  }
  return { key: e.kind, panel: KIND_PANEL[e.kind] ?? 'overview', tag: kindTag(e.kind) };
}
export function openRoute(r: LogRoute) {
  if (r.projectId) store.setTab('research.drawer', r.projectId);
  store.goto(r.panel, r.tab ? { tab: r.tab } : {});
}

/** Ring timer: fraction of the decision window left. */
export function Ring({ left, total, size = 20 }: { left: number; total: number; size?: number }) {
  const r = size / 2 - 2;
  const f = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const a = 2 * Math.PI * f;
  const x = size / 2 + r * Math.sin(a);
  const y = size / 2 - r * Math.cos(a);
  const col = left <= 3 ? C.bad : left <= 7 ? C.watch : C.und;
  return (
    <svg width={size} height={size} className="ring">
      <circle cx={size / 2} cy={size / 2} r={r} stroke={C.line2} strokeWidth={2.5} fill="none" />
      {f >= 0.999 ? <circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={2.5} fill="none" /> : <path d={`M${size / 2} ${size / 2 - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}`} stroke={col} strokeWidth={2.5} fill="none" />}
    </svg>
  );
}

export function AlertQueue({ s }: { s: GameStateV2 }) {
  const pend = [...s.events.pending].sort((a, b) => a.deadline - b.deadline);
  const heads = s.headlines.slice(-12).reverse();
  return (
    <div className="bottombar2">
      <div className="queue-row" data-test="queue">
        {pend.map((p) => {
          const def = eventDef(p.id);
          const left = p.deadline - s.time.day;
          const Icon = KIND_ICON[def?.icon ?? 'alert'] ?? ICON.decision;
          return (
            <Tip key={p.instance} content={() => <TipCard title={def?.title ?? p.id} value={`${left} d left`}>{`On expiry: ${def?.choices[def.defaultChoice]?.label ?? '—'}. Click to decide.`}</TipCard>}>
              <button className={`dec-chip2 ${p.crisis ? 'crisis' : ''}`} data-decision={p.instance} onClick={() => store.openDecision(p.instance)}>
                <Ring left={left} total={def?.deadlineDays ?? 14} />
                <Icon size={14} />
                <b>{def?.title ?? p.id}</b>
                <span className={`num small ${left <= 3 ? 'tone-neg' : left <= 7 ? 'tone-warn' : 'dim'}`}>{left}d</span>
              </button>
            </Tip>
          );
        })}
        {!pend.length && <span className="dim small">No decisions</span>}
        {store.flash && performance.now() - store.flash.at < 6000 && <span className={`flash tone-${store.flash.tone}`} data-test="flash">{store.flash.text}</span>}
        <span className="sp" />
        {heads[0] && (
          <Tip as="div" className="headline" content={() => <TipCard title="Headlines" rows={heads.map((i) => ({ label: <span className="small"><Rich text={i.text} /></span>, value: <span className="dim small">{fmtMonth(dateOf(s, i.day))}</span> }))} />}>
            <span className="headline-in" data-test="ticker"><ICON.headline size={14} /> <span className="ellip">{heads[0].text}</span></span>
          </Tip>
        )}
      </div>
    </div>
  );
}
