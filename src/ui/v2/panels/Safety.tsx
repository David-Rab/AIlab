// SAFETY shell: header (icon, title, model picker, tabs) and the tab switch. One file per tab (SafetyOverview, SafetyAlignment,
// SafetyInstruments, SafetySafeguards, SafetyFramework, SafetyDisclosure); the "by act" drawer is SafetyActs. Approved mockups
// design/ux/mockups/saf2/*.png; the header follows saf2/head.js.
import { Compass, Hourglass, LayoutDashboard, Megaphone, ScanEye, ScrollText, Shield } from 'lucide-react';
import { versionById } from '../../../engine/v2';
import type { GameStateV2, SafetyModelOption } from '../../../engine/v2';
import { store } from '../store';
import { Term, Tip, TipCard } from '../ui';
import { tabOf, Tabs } from '../kit';
import { ICON } from '../icons';
import { useSafetyPick } from './safetyKit';
import { SafetyOverview } from './SafetyOverview';
import { SafetyAlignment } from './SafetyAlignment';
import { InstrumentsTab } from './SafetyInstruments';
import { SafetySafeguards } from './SafetySafeguards';
import { SafetyFramework } from './SafetyFramework';
import { SafetyDisclosure } from './SafetyDisclosure';
import './safety.css';

/** Old tab ids other screens still link to (re-pointed and removed in the cleanup task). */
const TAB_ALIAS: Record<string, string> = {
  risks: 'overview', lines: 'overview', model: 'alignment', graph: 'alignment', restrain: 'safeguards', footholds: 'safeguards',
  hold: 'framework', tell: 'disclosure', incidents: 'disclosure',
};

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'alignment', label: 'Alignment', icon: Compass },
  { id: 'instruments', label: 'Instruments', icon: ScanEye }, { id: 'safeguards', label: 'Safeguards', icon: Shield },
  { id: 'framework', label: 'Framework', icon: ScrollText }, { id: 'disclosure', label: 'Disclosure', icon: Megaphone },
];

const what = (m: SafetyModelOption) => [m.jobs.length ? `AI staff: ${m.jobs.join(', ')}` : '', m.products ? `${m.jobs.length ? 'also in ' : 'in '}${m.products} product${m.products > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');

function SafetyHeader({ s }: { s: GameStateV2 }) {
  const { models, pick, id } = useSafetyPick(s);
  const testing = models.find((m) => m.evaluating);
  return (
    <div className="sfh" data-home="safetyHeader">
      <div className="phead sfh-pick">
        <ICON.safety size={20} className="phead-ic" />
        <h1>Safety</h1>
        <Tip content={() => <TipCard title="Model" value={pick?.name ?? '—'}>The model every Safety tab reads. It starts on your riskiest running model (the highest Loss-of-control risk), the one the top bar names.</TipCard>}>
          <label className="sfh-mpick"><ICON.models size={15} />
            <select data-test="sf-model" value={id ?? ''} onChange={(e) => store.select({ versionId: e.target.value })}>
              {models.map((m) => <option key={m.id} value={m.id}>{m.name}{what(m) ? ` · ${what(m)}` : ''}</option>)}
              {id && !models.some((m) => m.id === id) && <option value={id}>{versionById(s, id)?.name ?? id} · not running</option>}
            </select>
          </label>
        </Tip>
        {testing && <Tip content={() => <TipCard title={<>{testing.name} in testing</>}>Its evals have not finished, so its own skills are not measured yet: its Able to reads a measured relative&apos;s skill until they do.</TipCard>}>
          <span className="sfh-chip" data-test="sf-testing"><Hourglass size={12} /> {testing.name} in testing: <Term id="actCapability">Able to</Term> unknown until evals finish</span>
        </Tip>}
        <Tabs panel="safety" def="overview" tabs={TABS} />
      </div>
    </div>
  );
}

export function Safety({ s }: { s: GameStateV2 }) {
  const raw = tabOf('safety', 'overview');
  const tab = TAB_ALIAS[raw] ?? raw;
  return (
    <div className="panel-v2 safety" data-panel="safety">
      <SafetyHeader s={s} />
      {tab === 'overview' && <SafetyOverview s={s} />}
      {tab === 'alignment' && <SafetyAlignment s={s} />}
      {tab === 'instruments' && <InstrumentsTab s={s} />}
      {tab === 'safeguards' && <SafetySafeguards s={s} />}
      {tab === 'framework' && <SafetyFramework s={s} />}
      {tab === 'disclosure' && <SafetyDisclosure s={s} />}
    </div>
  );
}
