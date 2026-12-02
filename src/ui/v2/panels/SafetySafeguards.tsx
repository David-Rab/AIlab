// SAFETY > Safeguards tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/safeguards.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import type { GameStateV2 } from '../../../engine/v2';
import { RestrainTab } from './SafetyRestrain';

export function SafetySafeguards({ s }: { s: GameStateV2 }) { return <RestrainTab s={s} />; }
