// R7 (safety rework M10): the safety AI staff job split. Constructed case on the day-400 fixture, no play.
// Guards: at the default 81 : 19 split of the safety AI compute each job's labour multiplier stays within 10% of what the
// old single lane gave (the old lane spread the same compute over the two work types in proportion to t·a·H: rebuilt here
// as the proportional split of the two lines); spot-check demand counts the safety engineers' AI work only (it does not
// move when the scientists' compute does).
// Cost: loads one fixture, a handful of labour evaluations (~2 CPU-s). Tier: quick, full.
//   npx tsx scripts/v2/safjobs.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAFETY_AGENT_DEFAULT_SHARE, SAFETY_JOB_SHARES } from '../../src/data/v2/agents';
import { deserialize } from '../../src/engine/v2/core/save';
import { newestInternal } from '../../src/engine/v2/departments/agents';
import { resetSafetyLabour, safetyLabour } from '../../src/engine/v2/departments/workfit';
import { SPOT_COST, spotCheckFte } from '../../src/engine/v2/safety/workPackage';
import { lineNodeId } from '../../src/data/v2/tree';
import { WORK_TYPES } from '../../src/data/v2/workTypes';
import { publishLanes } from '../../src/engine/v2/departments/staffLanes';
import { FIXTURE_DIR, check, finish, setSafetyAgents } from './lib';

const s = deserialize(readFileSync(join(FIXTURE_DIR, 'day400.json'), 'utf8'));
const p = s.player;
const v = newestInternal(s);
if (!v) throw new Error('fixture has no internal model');
if (v.build) v.build.dg += 3; // enough fit that AI covers part of the safety work
p.policies.trustedToAI = 1;
const sci = p.teams.find((t) => t.role === 'sci' && t.dept === 'saf');
if (!sci) throw new Error('fixture has no safety science team');
sci.projectId = lineNodeId('AG08'); // scientists on a safety line: the ideas work AI can be handed
const TOTAL = SAFETY_AGENT_DEFAULT_SHARE * p.split.safety; // what Trusted to AI starts the safety agents on (the default)
const read = () => { resetSafetyLabour(s); return safetyLabour(s); };

setSafetyAgents(p.split, TOTAL);
const dflt = read();
check(Math.abs(p.split.safetyRe / TOTAL - SAFETY_JOB_SHARES.safetyRe) < 1e-12 && Math.abs(SAFETY_JOB_SHARES.safetyRe - 0.8125) < 1e-12, 'default split is capability reference 81 : 19', `${(SAFETY_JOB_SHARES.safetyRe * 100).toFixed(1)} / ${(SAFETY_JOB_SHARES.safetySci * 100).toFixed(1)}`);
check(dflt.exp.A > 0 && dflt.ideas.A > 0 && dflt.exp.versionId !== undefined && dflt.ideas.versionId !== undefined, 'both jobs run and the model covers part of each work type', `A exp ${dflt.exp.A.toFixed(2)} ideas ${dflt.ideas.A.toFixed(2)}`);

// The old single lane: the same compute spread over the two work types ∝ t·a·H.
const wE = dflt.exp.t * dflt.exp.fit.a * dflt.exp.H;
const wI = dflt.ideas.t * dflt.ideas.fit.a * dflt.ideas.H;
p.split.safetyRe = (TOTAL * wE) / (wE + wI);
p.split.safetySci = (TOTAL * wI) / (wE + wI);
const old = read();
for (const k of ['exp', 'ideas'] as const) {
  const r = dflt[k].m / old[k].m;
  check(Math.abs(r - 1) <= 0.1, `${k} job: labour multiplier at 81 : 19 within 10% of the single lane's`, `${dflt[k].m.toFixed(3)} vs ${old[k].m.toFixed(3)} (×${r.toFixed(3)})`);
}

// Spot-check demand counts the engineers' AI work only.
setSafetyAgents(p.split, TOTAL);
const a = read();
publishLanes(s); // spot-check demand reads the published lanes (L1)
const q = 0.1;
const demand = spotCheckFte(s, q);
check(Math.abs(demand - q * SPOT_COST * a.exp.A * a.exp.H * WORK_TYPES.SAF_EXP.heads) < 1e-9 && demand > 0, 'spot-check demand = q · cost · engineers\' A · H · heads', demand.toFixed(2));
p.split.safetySci *= 4;
const b = read();
publishLanes(s);
check(b.ideas.aiFte > a.ideas.aiFte * 3 && Math.abs(spotCheckFte(s, q) - demand) < 1e-9, 'more scientists\' AI compute does not move spot-check demand', `ideas AI ${a.ideas.aiFte.toFixed(1)} → ${b.ideas.aiFte.toFixed(1)} FTE, demand ${demand.toFixed(2)} → ${spotCheckFte(s, q).toFixed(2)}`);
finish('safjobs');
