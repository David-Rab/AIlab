// SAFETY (UB-9 header + Risks; UB-C Model, Instruments; L12 Restrain; L13 Incidents, Hold or stop, Tell; UI-IA §1 SAFETY, approved mockups
// design/ux/mockups/rd/safety*.png and saf-*.png). The header (model picker, Loss-of-control risk, Unstopped harm, sight
// curve, Safety framework) and the Risks tab live in SafetyRisks.tsx; each other tab in its own file. Safety programmes
// live on RESEARCH › Portfolio (a link chip here).
import type { GameStateV2 } from '../../../engine/v2';
import { Ref, tabOf, Tabs } from '../kit';
import { RisksTab, SafetyHeader } from './SafetyRisks';
import { ModelTab } from './SafetyModel';
import { InstrumentsTab } from './SafetyInstruments';
import { RestrainTab } from './SafetyRestrain';
import { IncidentsTab } from './SafetyIncidents';
import { HoldTab } from './SafetyHold';
import { TellTab } from './SafetyTell';
import './safety.css';

/** UB-9 tab ids, and the old ids other screens still link to. */
const TAB_ALIAS: Record<string, string> = { overview: 'risks', graph: 'model', footholds: 'restrain', safeguards: 'restrain', lines: 'risks' };

export function Safety({ s }: { s: GameStateV2 }) {
  const raw = tabOf('safety', 'risks');
  const tab = TAB_ALIAS[raw] ?? raw;
  return (
    <div className="panel-v2 safety" data-panel="safety">
      <SafetyHeader s={s} />
      <div className="sf-tabs">
        <Tabs panel="safety" def="risks" tabs={[
          { id: 'risks', label: 'Risks' }, { id: 'model', label: 'Model' }, { id: 'instruments', label: 'Instruments' },
          { id: 'restrain', label: 'Restrain' },
          { id: 'incidents', label: 'Incidents' }, { id: 'hold', label: 'Hold or stop' }, { id: 'tell', label: 'Tell' },
        ]} />
        <Ref id="safetyProgrammes" to={{ panel: 'research', tab: 'projects' }}>Safety programmes</Ref>
      </div>
      {tab === 'risks' && <RisksTab s={s} />}
      {tab === 'model' && <ModelTab s={s} />}
      {tab === 'instruments' && <InstrumentsTab s={s} />}
      {tab === 'restrain' && <RestrainTab s={s} />}
      {tab === 'incidents' && <IncidentsTab s={s} />}
      {tab === 'hold' && <HoldTab s={s} />}
      {tab === 'tell' && <TellTab s={s} />}
    </div>
  );
}
