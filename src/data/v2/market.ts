// The business markets, their sizes and the value of an hour by level (design/MARKET-V4.md V3 "No ladder", "Markets and
// products", "Work by level"; B3, B4). Owner: market.
// Engine: worldfx/mix.ts (one buyer choice per market, each over its own offers). Tags: [P] primary source, [P-analogue]
// primary source for a nearby quantity, [D] design value. Sources: research/MARKET-V4-sources.md §8 (R1: Census SUSB 2022
// employment by firm size; BLS QCEW public share of whole industries), research/MARKET-sources.md §1–§2 (the finer
// SUSB 2022 industry rows where R1 §8a has no row of the sector's own).
//
// Per sector × region the business work splits by its buyers into three markets, each buying one product:
//   API        small firms (and developers)                                   → the API product
//   Enterprise large organisations: large firms and all government-run work   → the Enterprise product
//   Vetted     organisations trusted with the most advanced models: trusted on how they use them and secure against
//              leaks (banks and large financial firms, federal and health agencies, defence contractors, trusted cyber
//              firms, national security)                                      → the Vetted product
// A buyer belongs to one market and never falls back to another's product (no ladder).
//   largeOrg = L_s × regionScale × (1 − p_s) + p_s   large private firms plus all government-run work (schools, state and
//                                                    local government and non-security agencies buy like large firms)
//   vetted   = min(V_s, largeOrg)   (Military: all of it)   the trusted, security-regulated part of the sector
//   large    = largeOrg − vetted
//   small    = 1 − largeOrg
// p_s PUBLIC_SHARE (same in every region), V_s VETTED_SHARE (same in every region, capped by the region's large
// organisations), so no group is negative. Shares of employment stand for shares of the sector's work-hours.
import type { BuyerGroupId, RegionId, SectorId } from '../../engine/v2/types';
import { COVER } from './workTypes';

/** L_s: US share of private employment in firms with ≥ 500 employees, 1 − ("<500" ÷ "Total") [Census SUSB 2022, enterprise
 *  employment size, released 10 Apr 2025: R1 §8a for the sectors named so, else the detailed NAICS rows of
 *  MARKET-sources §1]. Enterprise size, so a large firm's establishment counts as large even inside a small-firm
 *  industry. SUSB is by industry, not occupation, so OFFICE and LEGAL are approximations. */
export const LARGE_SHARE: Record<SectorId, number> = {
  /** [P] blend of NAICS 5112 software publishers 74.2%, 5182 data processing 65.7%, 5415 computer systems design 51.8%
   *  (MARKET-sources §1; R1 §8a has only the whole of 51 Information, 73.2%). */
  SOFT: 0.595,
  /** [P-analogue] all private sectors 54.1% [R1 §8a]: clerical work sits in every industry; NAICS 56 alone is 71.3%. */
  OFFICE: 0.541,
  /** [P] NAICS 52 finance and insurance 72.5% [R1 §8a]. */
  FIN: 0.725,
  /** [P] NAICS 5411 legal services 19.2% (MARKET-sources §1; R1 §8a has only NAICS 54 as a whole, 44.6%); in-house legal
   *  staff not captured. */
  LEGAL: 0.192,
  /** [P] blend of 5418 advertising/PR 44.5%, 512 film, 515 broadcasting, 71 arts 36.3% (MARKET-sources §1). */
  MEDIA: 0.429,
  /** [P] blend of 5417 scientific R&D 69.9% and 5413 architecture/engineering 45.7% (MARKET-sources §1). */
  SCI: 0.545,
  /** [P] NAICS 62 health care and social assistance 56.3% [R1 §8a], private employers only. */
  HEALTH: 0.563,
  /** [P] NAICS 61 educational services 52.7% [R1 §8a], private schools only (the public ones buy as large organisations, PUBLIC_SHARE). */
  EDU: 0.527,
  /** [D] SUSB excludes government, so there is no value; 1.0 for completeness; unused, since GOV is all public
   *  (p = 1) and every buyer is vetted. */
  GOV: 1.0,
  /** [P-analogue] NAICS 3364 aerospace as the defence-industry proxy (3345 instruments 75.0%): ~89%. Unused: MIL is all public (p = 1). */
  MIL: 0.89,
  /** [P] NAICS 31–33 manufacturing 59.1% [R1 §8a]. */
  MFG: 0.591,
  /** [P] NAICS 48–49 transport and warehousing 66.8% [R1 §8a]. */
  LOG: 0.668,
  /** [P] blend of 22 utilities 81.2%, 23 construction 19.3% (86% of the jobs; R1 §8a), 21 mining 52.6% (MARKET-sources §1). */
  ENGY: 0.26,
  /** [P] blend of 44–45 retail 65.8% and 72 accommodation and food 37.2% [R1 §8a], 81 other services 15.0% (MARKET-sources §1). */
  SERV: 0.467,
};

/** p_s: government-run share of the sector's employment, the same in every region [P, BLS QCEW 2025 annual average:
 *  R1 §8b]. All government-run employment buys as large organisations (Enterprise), minus its vetted part
 *  (VETTED_SHARE). Sectors R1 §8b gives no public share for are 0 (private
 *  industries) [D]. */
export const PUBLIC_SHARE: Record<SectorId, number> = {
  SOFT: 0, OFFICE: 0, FIN: 0, LEGAL: 0, MEDIA: 0, SCI: 0,
  /** [P] government holds 8.4% of health care and social assistance jobs (NAICS 62: 2.11M of 25.10M) [R1 §8b]. */
  HEALTH: 0.084,
  /** [P] government holds 75.6% of educational services jobs (NAICS 61: 10.08M of 13.33M) [R1 §8b]: public schools,
   *  colleges and universities buy like large firms. */
  EDU: 0.756,
  /** [P] by definition (government). */
  GOV: 1,
  /** [P] military, DoD civilians and the defence industrial base are all government-run [Military OneSource 2024;
   *  CRS IF11510, IF10548; MARKET-sources §2 anchors 2e, 2f]. */
  MIL: 1,
  MFG: 0, LOG: 0, ENGY: 0, SERV: 0,
};

/** V_s: share of the sector's employment in organisations trusted with the most advanced models, trusted on how they use
 *  them and secure against leaks: its Vetted buyers [D, designer's definition 2026-11-29; rough shares, no official
 *  figure exists: CISA's critical-infrastructure sectors list no workforce shares]. A share of all the sector's
 *  employment, the same in every region, and capped by the region's large organisations (buyerGroups). Sectors not
 *  listed (Education and all others) have none. */
export const VETTED_SHARE: Record<SectorId, number> = {
  /** [D] trusted cyber companies. */
  SOFT: 0.05,
  OFFICE: 0,
  /** [D] large regulated banks and insurers. */
  FIN: 0.33,
  LEGAL: 0,
  MEDIA: 0,
  /** [D] defence and national labs. */
  SCI: 0.15,
  /** [D] a few federal and defence health systems. */
  HEALTH: 0.03,
  EDU: 0,
  /** [D] federal security and health agencies; state and local government is not vetted. */
  GOV: 0.25,
  /** [D] all of the sector: the armed forces, DoD civilians and the defence industrial base. */
  MIL: 1,
  /** [D] defence contractors (DIB ≈ 1.1M of 12.2M manufacturing jobs ≈ 9% [CRS IF10548], few of them cleared). */
  MFG: 0.05,
  LOG: 0,
  /** [D] critical utilities (CISA Energy, Water, Nuclear). */
  ENGY: 0.03,
  SERV: 0,
};

/** Large-firm share of a region relative to the US all-industries share 54.1% [P, SUSB 2022: R1 §8a], applied to every
 *  sector's L_s (no per-sector split outside the US) [D].
 *  ROW: EU business economy share in 250+ firms 37.4% [P-analogue, Eurostat sbs_sc_ovw 2022: 60.0M of 160.6M; the
 *       cutoff differs from SUSB's 500] → 37.4 / 54.1 ≈ 0.69.
 *  CN:  large enterprises ≈ 20.6% of enterprise employment (SMEs 79.4%, end 2018) [P, NBS China Fourth Economic Census
 *       report no. 12; size thresholds are industry-specific] → 20.6 / 54.1 ≈ 0.38. */
export const REGION_LARGE_SCALE: Record<RegionId, number> = {
  US: 1,
  ROW: 37.4 / 54.1,
  CN: 20.6 / 54.1,
};

export interface BuyerGroups { small: number; large: number; vetted: number }
/** The buyer markets, in order. */
export const BUYER_GROUP_IDS: readonly BuyerGroupId[] = ['small', 'large', 'vetted'];

/** The three markets' shares of a sector's business work in a region (sum 1, none negative): small firms (API),
 *  large organisations less the vetted (Enterprise), vetted buyers (Vetted). Vetted never exceeds the region's large
 *  organisations, except Military, where all of the sector is vetted. */
export function buyerGroups(sector: SectorId, region: RegionId): BuyerGroups {
  const p = PUBLIC_SHARE[sector];
  const largeOrg = Math.min(1, LARGE_SHARE[sector] * REGION_LARGE_SCALE[region]) * (1 - p) + p;
  const vetted = sector === 'MIL' ? 1 : Math.min(VETTED_SHARE[sector], largeOrg);
  const large = Math.max(0, largeOrg - vetted);
  const small = Math.max(0, 1 - largeOrg);
  return { small, large, vetted };
}

/** The value of an hour by the level it needs (MARKET-V4 "Work by level", B4; worldfx/levels.ts): v(ℓ) = wage × g_s^ℓ.
 *  g_s maps the 90th/10th percentile ratio of hourly pay in the sector's occupations percentile to percentile onto the
 *  level curve, whose 10th and 90th percentiles lie ±LEVEL_P90 = COVER.s·ln 9 ≈ 1.76 OOM from the median:
 *  g_s = ratio^(1 ÷ (2 × LEVEL_P90)) (Software ≈ 1.31 per OOM). Ratios: BLS OEWS May 2025 national estimates
 *  (research/MARKET-V4-sources.md §7), the employment-weighted geometric mean of the listed occupations [P]; sectors with
 *  no occupation of their own in §7 take §7's "for the game" value of their kind, knowledge work 2.6 or routine service
 *  2.0 [D]. Pay measures the people's wage, not the output value of harder hours (§7's weak point). */
export const WAGE_RATIO_90_10: Record<SectorId, number> = {
  /** [P] software developers 2.60, computer user support 2.45, data scientists 2.96, research scientists 2.81. */
  SOFT: 2.59,
  /** [P] customer service representatives 2.00, secretaries and administrative assistants 1.99. */
  OFFICE: 2.0,
  /** [P] accountants and auditors 2.57, financial and investment analysts 2.84. */
  FIN: 2.62,
  /** [P] lawyers 4.49, paralegals 2.27. */
  LEGAL: 3.55,
  /** [P] market research analysts and marketing specialists 3.58, writers and authors 3.16. */
  MEDIA: 3.56,
  /** [P] data scientists 2.96, computer and information research scientists 2.81. */
  SCI: 2.94,
  /** [P] registered nurses 1.99, physicians 6.31. */
  HEALTH: 2.46,
  /** [D] knowledge work. */
  EDU: 2.6,
  /** [D] knowledge work. */
  GOV: 2.6,
  /** [D] knowledge work. */
  MIL: 2.6,
  /** [D] knowledge work (the AI-doable part: planning, engineering, office). */
  MFG: 2.6,
  /** [D] routine service. */
  LOG: 2.0,
  /** [D] knowledge work (the AI-doable part: planning, engineering, office). */
  ENGY: 2.6,
  /** [D] routine service. */
  SERV: 2.0,
};
/** The level curve's 90th percentile (OOM above the median professional): COVER.s·ln 9. */
export const LEVEL_P90 = COVER.s * Math.log(9);
/** g_s, the value of an hour per OOM of the level it needs, in a sector. */
export const levelValueG = (sector: SectorId) => Math.pow(WAGE_RATIO_90_10[sector], 1 / (2 * LEVEL_P90));
