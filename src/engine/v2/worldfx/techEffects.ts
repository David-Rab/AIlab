// The world technologies' summed effects at their current ramp (R16 §3; worldfx/techtree.ts builds the progress they ramp with).
// Split out so the workers' adoption speed (worldfx/sectors.ts bassOf) can read them without importing the tech tree's market reads.
// Owner: WS5. Pure function of the state.
import { WORLD_TECHS, type TechEffects } from '../../../data/v2/techs';
import type { GameStateV2 } from '../types';

/** Summed effects of all technologies at their current ramp. WS1 reads `computeEff`; macro reads `g`. */
export function worldTechEffects(s: GameStateV2): Required<TechEffects> {
  const out: Required<TechEffects> = { g: 0, expCap: 0, sciQ: 0, energy: 0, physFloor: 0, logPhys: 0, benefit: 0, computeEff: 0, persuasion: 0, milP: 0, infraP: 0 };
  const techs = s.world.techs;
  for (const [id, k, x] of EFFECT_LIST) {
    const r = techs[id]?.ramp ?? 0;
    if (r) out[k] += x * r;
  }
  return out;
}
const EFFECT_LIST: [string, keyof TechEffects, number][] = WORLD_TECHS.flatMap((t) =>
  (Object.entries(t.effects) as [keyof TechEffects, number][]).map(([k, x]) => [t.id, k, x] as [string, keyof TechEffects, number]));

