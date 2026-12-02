// SAFETY > Overview tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/overview.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import { useMemo } from 'react';
import { riskTableOf } from '../../../engine/v2';
import type { GameStateV2 } from '../../../engine/v2';
import { store } from '../store';
import { FrameworkTile, HarmTile, RiskTile, RisksTab, SightTile } from './SafetyRisks';
import { useSafetyPick } from './safetyKit';

export function SafetyOverview({ s }: { s: GameStateV2 }) {
  const { pick, id } = useSafetyPick(s);
  const rt = useMemo(() => riskTableOf(s, id), [s, store.version, id]);
  return (
    <>
      <div className="sfh-tiles">
        <RiskTile r={pick?.risk} />
        <HarmTile s={s} rt={rt} />
        <SightTile s={s} id={id} />
        <FrameworkTile s={s} id={id} />
      </div>
      <RisksTab s={s} />
    </>
  );
}
