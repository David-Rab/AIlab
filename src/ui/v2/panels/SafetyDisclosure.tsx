// SAFETY > Disclosure tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/disclosure.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import type { GameStateV2 } from '../../../engine/v2';
import { IncidentsTab } from './SafetyIncidents';
import { TellTab } from './SafetyTell';

export function SafetyDisclosure({ s }: { s: GameStateV2 }) { return <><TellTab s={s} /><IncidentsTab s={s} /></>; }
