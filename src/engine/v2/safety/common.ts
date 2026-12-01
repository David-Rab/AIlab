// Shared helpers for the safety modules (V2-SPEC §3.5). Owner: WS2.
// Engine-side only: several helpers read truth (efficacy); capability for oversight is in core/oversight.ts (model
// v3 E6: OOM of effective compute, no research multiplier). UI code reads safety/view.ts selectors instead.
import { gV0, levelOfG } from '../core/capScale';
import { bestPlayerVersion } from '../models/labs';
import { reportDays } from '../../../data/v2/laws';
import type { AgendaId, DeepLook, GameStateV2, Incident, ModelAlign, ModelVersion } from '../types';

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function versionById(s: GameStateV2, id: string | undefined): ModelVersion | undefined {
  if (!id) return undefined;
  return s.player.models.versions.find((v) => v.id === id);
}

export function adopted(s: GameStateV2, paradigm: string): boolean {
  return s.player.tree[paradigm]?.status === 'known';
}

/** Red flags (§4.2; the old E17 event, now the Safety framework's misalignment rule, SR-19): the traits whose measured belief is a red line, and the line: estimate above 30% with clarity
 *  above 0.4 (what the player's own evals and probes show, never the truth). The framework's rule reads the internal model's. The
 *  mission body's safety committee uses the same traits at a stricter estimate (FINANCE-V3 §7.2, FIN3b: finance/charter). */
export const RED_FLAG_TRAITS = ['SCHEME', 'AF', 'SAND'] as const;
export const RED_FLAG = { est: 0.3, clarity: 0.4 } as const;
export function redFlags(v: Pick<ModelAlign, 'beliefs'>, minEst: number = RED_FLAG.est): { trait: (typeof RED_FLAG_TRAITS)[number]; est: number }[] {
  const out: { trait: (typeof RED_FLAG_TRAITS)[number]; est: number }[] = [];
  for (const t of RED_FLAG_TRAITS) {
    const b = v.beliefs[t];
    if (b && b.est > minEst && b.clarity > RED_FLAG.clarity) out.push({ trait: t, est: b.est });
  }
  return out;
}

/** WS2 flags live under s.flags['ws2.<name>'] (plain JSON). */
export function flag(s: GameStateV2, name: string): number | boolean | string | undefined {
  return s.flags[`ws2.${name}`];
}
export function flagNum(s: GameStateV2, name: string, dflt = 0): number {
  const v = s.flags[`ws2.${name}`];
  return typeof v === 'number' ? v : dflt;
}
export function setFlag(s: GameStateV2, name: string, v: number | boolean | string) {
  s.flags[`ws2.${name}`] = v;
}

/** A live model of the lab uses latent reasoning (a known fact of the player's own choices, no hidden λ2; DL3). */
export function latentReasoningLive(s: GameStateV2): boolean {
  return s.player.models.versions.some((v) => v.status !== 'retired' && v.status !== 'rolledBack' && v.design.cot === 'latent');
}

/** BELIEVED efficacy: the posterior mean. Safe for UI and for U. */
export function believedEfficacy(s: GameStateV2, ag: AgendaId): number {
  const p = s.player.safety.agendas[ag].posterior;
  return clamp01(p.a / (p.a + p.b));
}

/** Copy a trait record (plain JSON). */
export function copyRec<T extends object>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

/** The lab's capability tier input (lineage priors SA / EA, blind spot presence at SC, E15's CoT controllability): the
 *  display level λ(G) of its best live model (V0's G before any; L 5 at the start). Model v3 E18: was F3's
 *  pa-equivalent λ(G(V0) + B·(pa₀ − pm(V0)) + the stacks' G-equivalent), the old know-how readout written in G, which led
 *  the best model by +1.2 L at the start (6.2 vs 5.0) and lagged it after a new base (up to −1.3 L). */
export const labLevel = (s: GameStateV2) => {
  const w = s.hidden.timeline;
  return levelOfG(w, bestPlayerVersion(s)?.G ?? gV0(w));
};

export function newIncidentId(s: GameStateV2): string {
  const base = `I${s.time.day}-`;
  let n = 1;
  while (s.player.safety.incidents.some((i) => i.id === `${base}${n}`)) n++;
  return `${base}${n}`;
}

/** Add an incident to the player's log (the oldest closed one drops past 200). */
export function pushIncident(s: GameStateV2, inc: Incident): void {
  // The legal clock (SPEC-LEVERS §5.3): outside the lab, severity ≥ 3, under a reporting law (the shortest in force) at the day.
  const clock = inc.exposure !== 'internal' && inc.severity >= 3 ? reportDays(s, inc.day) : undefined;
  if (clock !== undefined) inc.reportBy = inc.day + clock;
  s.player.safety.incidents.push(inc);
  if (s.player.safety.incidents.length > 200) {
    const drop = s.player.safety.incidents.findIndex((i) => i.status !== 'open');
    if (drop >= 0) s.player.safety.incidents.splice(drop, 1);
  }
}

/** The latest concluded look on a version at depth ≥ `minDepth` (the framework's evidence, CHOICES C5). */
export function concludedLook(s: GameStateV2, versionId: string, minDepth = 0): DeepLook | undefined {
  const ls = s.player.safety.looks;
  for (let i = ls.length - 1; i >= 0; i--) if (ls[i].versionId === versionId && (ls[i].end?.depth ?? -1) >= minDepth) return ls[i];
  return undefined;
}
