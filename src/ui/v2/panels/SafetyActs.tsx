// SAFETY > Overview "by act" drawer tab (stub: renders the old tab until its task lands). Follows design/ux/mockups/saf2/byact.png.
// Props: the game state only; the picked model comes from useSafetyPick (safetyKit).
import type { GameStateV2 } from '../../../engine/v2';

// The Overview "by act" link opens this drawer.
export function ActsDrawer(_props: { s: GameStateV2; open?: boolean; onClose?: () => void }) { return null; }
