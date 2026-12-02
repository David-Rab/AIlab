// SAFETY > Framework tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/framework.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import type { GameStateV2 } from '../../../engine/v2';
import { HoldTab } from './SafetyHold';

export function SafetyFramework({ s }: { s: GameStateV2 }) { return <HoldTab s={s} />; }
