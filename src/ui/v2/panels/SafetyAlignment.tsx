// SAFETY > Alignment tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/alignment.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import type { GameStateV2 } from '../../../engine/v2';
import { ModelTab } from './SafetyModel';

export function SafetyAlignment({ s }: { s: GameStateV2 }) { return <ModelTab s={s} />; }
