// Online compute, power and O&M bills, and compute pools (V2-SPEC §2.2 order 20; sites: DATACENTERS.md). Owner: WS3.
import { CHIP_HOURS_PER_YEAR } from '../../../data/v2/workTypes';
import { OM_RATE, POWER_PRICE, SOURCES } from '../../../data/v2/deals';
import type { ComputeSplit, Day, EngineSystem, GameStateV2, LabId, PowerGrid, Site } from '../types';
import { ensureWs3 } from '../finance/ext';
import { labCore } from '../models/labs';
import { hiddenComputeH } from '../safety/footholds';
import { allocOf, emptySplit, SPLIT_KEYS } from '../departments/split';
import { treatyCap } from '../world/chinagov';

/** kW/H100e 0.93 → 0.70 (Q4 2026) [R15]; the waits' history starts empty (sitesQ appends one value a quarter). */
export function initialPower(): PowerGrid {
  return { kWPerH100e: 0.93, waitHist: { grid: [], gas: [], rent: [] } };
}

/** kW per H100e `k` quarters on from `kW` (×0.944 a quarter, 1.26×/yr efficiency [R15, AI27]); sitesQ steps it with k = 1. */
export const kWPerH100eAt = (kW: number, k: number) => kW * Math.pow(0.944, k);

/** Facility H100e capacity of a site at today's kW/H100e (fleet refresh keeps sites full of current chips) [D]. */
export const siteCapacityH = (s: GameStateV2, mw: number) => (mw * 1000) / s.power.kWPerH100e;

/** MW of a site live on `day` (DATACENTERS §5b): building MW × buildings live by then (ws3.liveDays); a live site
 *  with no campus schedule (one building, start sites) has all of Site.mw; 0 before the first building is live. */
export function siteLiveMW(site: Pick<Site, 'stage' | 'mw' | 'ws3'>, day: Day): number {
  if (site.stage !== 'live') return 0;
  const days = site.ws3.liveDays;
  if (!days || days.length <= 1) return site.mw;
  let n = 0;
  for (const d of days) if (d <= day) n++;
  return (site.ws3.buildingMW ?? site.mw / days.length) * Math.max(1, n);
}

/** Player-owned online H100e (installed in live sites, MW-limited to the buildings live today). */
export function ownedOnline(s: GameStateV2): number {
  let h = 0;
  for (const site of s.player.sites) if (site.stage === 'live') h += Math.min(site.installed, siteCapacityH(s, siteLiveMW(site, s.time.day)));
  return h;
}

/** Live cloud contracts + spot rentals (H100e). */
export function rentedOnline(s: GameStateV2): number {
  let h = 0;
  for (const c of s.player.cloud) if (c.startDay <= s.time.day && c.endDay > s.time.day) h += c.h100e;
  for (const r of s.player.finance.ws3?.rentals ?? []) if (r.endDay > s.time.day) h += r.h100e;
  return h;
}

/** Player online H100e = installed in live sites (MW-limited) + live cloud contracts + spot rentals. */
export function computeOnlineOf(s: GameStateV2): number {
  return ownedOnline(s) + rentedOnline(s);
}

/** Compute per use (H100e) of a lab: online × its flat allocation (§3.4.2; RD-A05a: departments/split.ts allocOf, the
 *  one allocation every reader uses). */
export function poolsOf(s: GameStateV2, lab: LabId = 'player'): ComputeSplit {
  const c = labCore(s, lab);
  const out = emptySplit();
  if (!c) return out;
  const a = lab === 'player' ? allocOf(s) : c.split;
  for (const k of SPLIT_KEYS) out[k] = c.computeOnline * (a[k] ?? 0);
  return lab === 'player' ? treatyCap(s, out) : out; // W6: a verified treaty caps the player's AI R&D compute
}

/** Power + O&M of owned sites, $B/yr: kW × CHIP_HOURS_PER_YEAR h × $0.083/kWh × source multiplier (gas 0.5×), plus 3% a year of the
 *  capex of the buildings live today (a campus's capex × live MW ÷ total MW) and of the chip book [R15]. */
export function powerAndOMPerYear(s: GameStateV2): number {
  const kW = s.power.kWPerH100e;
  let power = 0;
  let capex = 0;
  for (const site of s.player.sites) {
    if (site.stage !== 'live') continue;
    const liveMW = siteLiveMW(site, s.time.day);
    const h = Math.min(site.installed, siteCapacityH(s, liveMW));
    power += h * kW * CHIP_HOURS_PER_YEAR * POWER_PRICE * SOURCES[site.path].powerCostMult;
    capex += site.mw > 0 ? site.capex * (liveMW / site.mw) : site.capex;
  }
  const chipBook = s.player.finance.ws3?.chipBook ?? 0;
  return power / 1e9 + OM_RATE * (capex + chipBook);
}

/** computeOnline (20, daily): player online H100e less what hidden compute footholds reserve (model v3 E8: the lab's
 *  usable compute; the gap to the installed fleet is the "unexplained compute use" symptom). Rivals' and China's online compute grows by chip deliveries in marketQ (installed directly; no site model for
 *  non-player labs). */
export const computeOnlineSystem: EngineSystem = {
  id: 'computeOnline', owner: 'WS3', cadence: 'daily', order: 20, system: 'compute',
  run(s) {
    ensureWs3(s);
    const online = computeOnlineOf(s);
    const hidden = hiddenComputeH(s);
    s.player.computeOnline = hidden > 0 ? Math.max(0, online - hidden) : online;
  },
};
