// Candidate ways to split the player's lab into parts, built from its mechanisms (scripts/v2/arch-mechanisms.ts), not
// from the code's structure (designer 2026-11-29: "look at the mechanisms and decide"). The designer picks one (or a
// mix); the architecture dashboard (npm run arch:dash, Mechanisms tab) draws and scores them. scoreGrouping() is the one
// scoring rule: an internal quantity "crosses" when one part produces it and another part uses or also produces it;
// player levers (choices) and outside units' quantities don't count as crossings.
import { MECHANISMS, QUANTITIES, type Mechanism, type Quantity } from './arch-mechanisms';

export interface PartDef { id: string; label: string; what: string; mechanisms: string[] }
export interface Grouping { id: string; label: string; idea: string; parts: PartDef[] }
const s = (x: string) => x.split(/\s+/).filter(Boolean);

export const GROUPINGS: Grouping[] = [
  { id: 'A', label: 'By function', idea: 'One part per job a lab has, like departments.', parts: [
    { id: 'compute', label: 'Compute', what: 'sites, chips, rentals, compute online, the split', mechanisms: s('siteBuild siteOpposition siteUnblock buyChips deliverChips installChips rentCompute computeOnline computeSplit autoSplit') },
    { id: 'research', label: 'Research', what: 'ideas, experiments, adoption, data', mechanisms: s('diffusion assignScientists reNeeds ideation experiments ideaPools adopt dataStock licenseData usageData copyright') },
    { id: 'models', label: 'Models', what: 'design, training, levels, suites, evals, milestones', mechanisms: s('baseDesign postDesign derive trainRuns completeRun levels stream suites evals milestones') },
    { id: 'people', label: 'People', what: 'hiring, teams, stars, AI labour, the build queue', mechanisms: s('openPositions hires teamMoves stars poach aiLabour buildQueue') },
    { id: 'products', label: 'Products', what: 'launches, tools, serving, revenue, open weights', mechanisms: s('launch tools productPolicies serving revenueRun openWeights distillLeak') },
    { id: 'safety', label: 'Safety', what: 'traits, alignment methods, detection, restraint, incidents, fixes, holds', mechanisms: s('signals traitPressure methods traitDrift safAlloc safetyLines sabotage detection blindSpots learnWorld validation deepLooks restraint watcherRule monitors incidents covert footholds exfil leaks autoFixes framework stopModel publish') },
    { id: 'security', label: 'Security', what: 'weight security, spies, theft, staff leaks', mechanisms: s('wsl spies secretsLeak theft whistle') },
    { id: 'finance', label: 'Finance', what: 'costs, payroll, contracts, raises, debt, rating, runway', mechanisms: s('runningCosts payroll contracts raise promises debt rating partner distressMoves ipo runway') },
    { id: 'governance', label: 'Governance', what: 'control, board, ouster, profit cap, owner budget', mechanisms: s('recap control boardMood ouster ownerBudget') },
    { id: 'outreach', label: 'Outreach', what: 'briefing, pledges, transition fund, moonshots', mechanisms: s('briefing pledges transitionFund moonshot') },
  ] },
  { id: 'B', label: 'By flow loop', idea: 'Follow what flows: assets and their money, where compute and people go, ideas, building and shipping, alignment, exposure.', parts: [
    { id: 'capital', label: 'Capital', what: 'compute assets and the money that pays for them', mechanisms: s('siteBuild siteOpposition siteUnblock buyChips deliverChips installChips rentCompute computeOnline runningCosts contracts debt rating runway distressMoves partner') },
    { id: 'allocation', label: 'Allocation', what: 'where compute and people go: the split, teams, AI labour, restraint and watchers, payroll', mechanisms: s('computeSplit autoSplit assignScientists reNeeds aiLabour restraint watcherRule monitors safAlloc openPositions hires teamMoves stars poach payroll') },
    { id: 'research', label: 'Research', what: 'ideas, experiments, adoption, data', mechanisms: s('diffusion ideation experiments ideaPools adopt dataStock licenseData usageData copyright') },
    { id: 'building', label: 'Building', what: 'models from design to launch, and the products that sell them', mechanisms: s('baseDesign postDesign derive trainRuns completeRun levels stream suites buildQueue evals milestones launch tools productPolicies serving revenueRun openWeights distillLeak') },
    { id: 'alignment', label: 'Alignment', what: 'hidden traits, methods, detection, footholds, fixes, the framework, stop controls', mechanisms: s('signals traitPressure methods traitDrift safetyLines sabotage detection blindSpots learnWorld validation deepLooks covert footholds exfil autoFixes framework stopModel publish') },
    { id: 'exposure', label: 'Exposure', what: 'incidents and what leaks out: spies, theft, whistle-blowers', mechanisms: s('incidents leaks whistle wsl spies secretsLeak theft') },
    { id: 'corporate', label: 'Corporate', what: 'equity, promises, IPO, control, board', mechanisms: s('raise promises ipo recap control boardMood ouster ownerBudget') },
    { id: 'outreach', label: 'Outreach', what: 'briefing, pledges, transition fund, moonshots', mechanisms: s('briefing pledges transitionFund moonshot') },
  ] },
  { id: 'C', label: 'Five big parts', idea: 'Few, large parts: what you have, what you can do, how you earn, what can go wrong, what you give the world.', parts: [
    { id: 'resources', label: 'Resources', what: 'compute, people, the split and their running costs', mechanisms: s('siteBuild siteOpposition siteUnblock buyChips deliverChips installChips rentCompute computeOnline computeSplit autoSplit assignScientists reNeeds aiLabour openPositions hires teamMoves stars poach payroll runningCosts contracts') },
    { id: 'capability', label: 'Capability', what: 'research and models', mechanisms: s('diffusion ideation experiments ideaPools adopt dataStock licenseData usageData copyright baseDesign postDesign derive trainRuns completeRun levels stream suites buildQueue evals milestones') },
    { id: 'business', label: 'Business', what: 'products, revenue, finance and control', mechanisms: s('launch tools productPolicies serving revenueRun openWeights distillLeak raise promises debt rating partner distressMoves ipo runway recap control boardMood ouster ownerBudget') },
    { id: 'safetySecurity', label: 'Safety & security', what: 'alignment, incidents, control, security', mechanisms: s('signals traitPressure methods traitDrift safAlloc safetyLines sabotage detection blindSpots learnWorld validation deepLooks restraint watcherRule monitors incidents covert footholds exfil leaks autoFixes framework stopModel publish wsl spies secretsLeak theft whistle') },
    { id: 'outreach', label: 'Outreach', what: 'briefing, pledges, transition fund, moonshots', mechanisms: s('briefing pledges transitionFund moonshot') },
  ] },
];

export interface PartScore { part: string; mechanisms: number; inputsFromOtherParts: string[]; outputsToOtherParts: string[]; targets: string[]; levers: number }
export interface GroupingScore { grouping: string; crossing: string[]; shared: { quantity: string; parts: string[] }[]; parts: PartScore[]; unassigned: string[] }

export function scoreGrouping(g: Grouping, mechs: Mechanism[] = MECHANISMS, qs: Quantity[] = QUANTITIES): GroupingScore {
  const Q = new Map(qs.map((q) => [q.id, q]));
  const internal = (id: string) => { const q = Q.get(id); return !!q && q.kind !== 'choice' && !q.outside; };
  const partOf = new Map<string, string>(); for (const p of g.parts) for (const m of p.mechanisms) partOf.set(m, p.id);
  const prod = new Map<string, Set<string>>(), use = new Map<string, Set<string>>();
  for (const m of mechs) { const p = partOf.get(m.id); if (!p) continue;
    for (const q of m.outputs) if (internal(q)) (prod.get(q) ?? prod.set(q, new Set()).get(q)!).add(p);
    for (const q of m.inputs) if (internal(q)) (use.get(q) ?? use.set(q, new Set()).get(q)!).add(p); }
  const crossing = [...prod].filter(([q, ps]) => ps.size > 1 || [...(use.get(q) ?? [])].some((u) => !ps.has(u))).map(([q]) => q).sort();
  const shared = [...prod].filter(([, ps]) => ps.size > 1).map(([quantity, ps]) => ({ quantity, parts: [...ps].sort() })).sort((a, b) => a.quantity.localeCompare(b.quantity));
  const parts = g.parts.map((p): PartScore => {
    const ms = mechs.filter((m) => partOf.get(m.id) === p.id);
    const outs = new Set(ms.flatMap((m) => m.outputs).filter(internal));
    const ins = [...new Set(ms.flatMap((m) => m.inputs).filter((q) => internal(q) && !outs.has(q)))].sort();
    const toOthers = [...outs].filter((q) => [...(use.get(q) ?? [])].some((u) => u !== p.id)).sort();
    const targets = [...new Set([...outs].flatMap((q) => Q.get(q)!.targets))].sort();
    const levers = new Set(ms.flatMap((m) => m.inputs).filter((q) => Q.get(q)?.kind === 'choice')).size;
    return { part: p.id, mechanisms: ms.length, inputsFromOtherParts: ins, outputsToOtherParts: toOthers, targets, levers };
  });
  return { grouping: g.id, crossing, shared, parts, unassigned: mechs.filter((m) => !partOf.has(m.id)).map((m) => m.id) };
}
