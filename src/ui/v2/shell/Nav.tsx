// Left navigation (IA.md L0): panels grouped by sphere; each item carries its tag pill (new / needs you, summed over its
// sub-tabs, shell/tags.ts); hover lists the items, click opens the sub-tab holding the worst or newest. Locked panels show the act and its trigger.
import type { LucideIcon } from 'lucide-react';
import type { GameStateV2 } from '../../../engine/v2';
import { store, useV2 } from '../store';
import { ACT_NAMES, Tip, TipCard, UNLOCK_ACT, unlocked } from '../ui';
import { TagList, TagPill } from '../kit';
import { ICON } from '../icons';
import { ACT_TRIGGER } from './TopStrip';
import { tabLabel, tagsByPanel } from './tags';

export interface NavItem { id: string; label: string; icon: LucideIcon; desc: string; group?: string }
export const NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: ICON.overview, desc: 'Your company at a glance: the core loop, one box per screen, and what needs you now.' },
  { id: 'lab', label: 'Lab', icon: ICON.company, desc: 'Where your compute goes, who works on what (people and AI staff), and the best moves now.', group: 'R&D' },
  { id: 'research', label: 'Research', icon: ICON.research, desc: 'Your research portfolio in priority order, your know-how and your discoveries.', group: 'R&D' },
  { id: 'blueprint', label: 'Training', icon: ICON.runs, desc: 'Your next run (prediction, plan, limits, launch), training data, environments and runs in progress.', group: 'R&D' },
  { id: 'models', label: 'Models', icon: ICON.models, desc: 'Your models by base model, each model card (skills, milestones, what it works as) and your evals.', group: 'R&D' },
  { id: 'safety', label: 'Safety', icon: ICON.safety, desc: 'Traits, safety research, instruments, safeguards, incidents and deep looks.', group: 'R&D' },
  { id: 'compute', label: 'Compute', icon: ICON.computePanel, desc: 'Buying and building compute: chip market, orders, sites and power.', group: 'COMPANY' },
  { id: 'products', label: 'Products', icon: ICON.deploy, desc: 'What customers buy: lineup, tools, price, safeguards (all live), and serving.', group: 'COMPANY' },
  { id: 'finance', label: 'Finance', icon: ICON.finance, desc: 'Cash flow, raising, contracts, debt, board and markets.', group: 'COMPANY' },
  { id: 'powers', label: 'Powers', icon: ICON.relations, desc: 'The race (how far each lab is from you), and Washington, Beijing and the public: what they ask of you and what they think of you; your pledges.', group: 'WORLD' },
  { id: 'world', label: 'World', icon: ICON.world, desc: 'World risk (rival labs, China, misuse, theft, war), AI at work by sector, jobs, control index, technologies.', group: 'WORLD' },
  { id: 'codex', label: 'Codex', icon: ICON.codex, desc: 'How the game works (the core loop), every limit, term, trait, idea, benchmark and event.' },
];

export function Nav({ s }: { s: GameStateV2 }) {
  const st = useV2();
  const badges = tagsByPanel(s);
  let lastGroup: string | undefined;
  return (
    <nav className="nav2">
      {NAV.map((n) => {
        const ok = unlocked(s, n.id);
        const act = UNLOCK_ACT[n.id] ?? 1;
        const Icon = n.icon;
        const head = n.group && n.group !== lastGroup ? <div className="nav2-grp">{n.group}</div> : null;
        lastGroup = n.group ?? lastGroup;
        const bd = badges[n.id];
        const open = bd?.open;
        return (
          <div key={n.id} className={n.id === 'codex' ? 'nav2-bottom' : undefined}>
            {head}
            <Tip as="div" place="right" content={() => { const live = ok && store.state ? tagsByPanel(store.state)[n.id] : undefined; return live ? <TagList items={live.items} byTab hint={`Click: open ${tabLabel(live.open.panel, live.open.tab)}`} /> : <TipCard title={n.label} value={ok ? undefined : `Act ${act}`}>{ok ? n.desc : `Unlocks in Act ${act} · ${ACT_NAMES[act]} (${ACT_TRIGGER[act] ?? ''}).`}</TipCard>; }}>
              <button className={`nav2-it ${st.panel === n.id ? 'on' : ''} ${ok ? '' : 'lock'}`} data-nav={n.id} disabled={!ok} onClick={() => (open ? store.goto(open.panel, open.tab ? { tab: open.tab } : {}) : store.setPanel(n.id))}>
                {ok ? <Icon size={18} /> : <ICON.locked size={16} />}
                <span>{n.label}</span>
                {ok && bd && <TagPill n={bd.n} tone={bd.tone} id={n.id} />}
              </button>
            </Tip>
          </div>
        );
      })}
    </nav>
  );
}
