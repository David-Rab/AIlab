// The designer's units for the architecture dashboard (design/ARCHITECTURE.md): the parts of the game that should each
// be understandable and calibratable on their own. Pure data. scripts/v2/flow.ts groups every engine system (by id) and
// every player action into one of these; a new system must be assigned here (flow FAILs `unmapped system`).
export type UnitKind = 'lab' | 'market' | 'actor' | 'wiring';
export type UnitId = 'lab' | 'productMarket' | 'computeMarket' | 'financeMarket' | 'labourMarket' | 'rivalLabs' | 'usgov' | 'chinagov' | 'public' | 'economy' | 'wiring';
export interface Unit { id: UnitId; label: string; kind: UnitKind; note?: string }

export const UNITS: Unit[] = [
  { id: 'lab', label: 'Your lab', kind: 'lab' },
  { id: 'productMarket', label: 'Product market', kind: 'market' },
  { id: 'computeMarket', label: 'Compute market', kind: 'market', note: 'chips and power' },
  { id: 'financeMarket', label: 'Finance market', kind: 'market' },
  { id: 'labourMarket', label: 'Labour market', kind: 'market', note: "no system of its own yet: runs inside your lab's hiring (designer 2026-11-29: becomes its own unit)" },
  { id: 'rivalLabs', label: 'Rival labs', kind: 'actor', note: "NPC labs, China's included" },
  { id: 'usgov', label: 'US government', kind: 'actor' },
  { id: 'chinagov', label: 'China government', kind: 'actor' },
  { id: 'public', label: 'Public', kind: 'actor' },
  { id: 'economy', label: 'Economy', kind: 'actor' },
  { id: 'wiring', label: 'Wiring', kind: 'wiring', note: 'clock, event director, endings, recorder: not a unit' },
];

/** Engine system id -> unit. */
export const SYSTEM_UNIT: Record<string, UnitId> = {
  computeOnline: 'lab', production: 'lab', research: 'lab', build: 'lab', safetyFramework: 'lab', runs: 'lab', continual: 'lab', milestones: 'lab', autoSplit: 'lab', safetyResearch: 'lab', traitsDaily: 'lab', incidents: 'lab', security: 'lab', opex: 'lab', products: 'lab', hiring: 'lab', payroll: 'lab', staffLanes: 'lab', sitesQ: 'lab', boardQ: 'lab', copyrightQ: 'lab',
  revenue: 'productMarket',
  marketQ: 'computeMarket', computeHistQ: 'computeMarket', geoShocksQ: 'computeMarket',
  capitalQ: 'financeMarket',
  rivalsChina: 'rivalLabs', npcQ: 'rivalLabs',
  usgovDaily: 'usgov', actorsDaily: 'usgov',
  chinagovDaily: 'chinagov',
  publicDaily: 'public',
  economy: 'economy', worldDaily: 'economy',
  clock: 'wiring', director: 'wiring', endings: 'wiring', record: 'wiring',
};
/** Player actions all belong to the lab (they are the player's decisions). */
export const ACTION_UNIT: UnitId = 'lab';
/** The parts inside your lab (designer 2026-11-29: "within the lab, we have various sub-systems as well"). Proposed
 *  from the code's own `system` label of each lab system and action; the list is open for the designer (Q3). */
export type LabPartId = 'people' | 'research' | 'models' | 'products' | 'safety' | 'security' | 'compute' | 'finance' | 'outreach';
export interface LabPart { id: LabPartId; label: string; note: string }
export const LAB_PARTS: LabPart[] = [
  { id: 'people', label: 'People', note: 'hiring, teams, pay, the engineers\' build queue' },
  { id: 'research', label: 'Research', note: 'the research tree, experiments, data' },
  { id: 'models', label: 'Models', note: 'training runs, model versions, evals, milestones' },
  { id: 'products', label: 'Products', note: 'deployments, product policies' },
  { id: 'safety', label: 'Safety', note: 'safety framework, safety research, traits, incidents' },
  { id: 'security', label: 'Security', note: 'security against theft' },
  { id: 'compute', label: 'Compute', note: 'your sites, chips, compute online, allocation' },
  { id: 'finance', label: 'Finance', note: 'cash, costs, payroll, board, raises, legal' },
  { id: 'outreach', label: 'Outreach', note: 'your actions toward the world: commitments, government briefing, moonshots' },
];
/** Lab engine system id -> lab part. */
export const SYSTEM_LAB_PART: Record<string, LabPartId> = {
  computeOnline: 'compute', autoSplit: 'compute', sitesQ: 'compute',
  production: 'research', research: 'research',
  build: 'people', hiring: 'people', staffLanes: 'people',
  runs: 'models', continual: 'models', milestones: 'models',
  products: 'products',
  safetyFramework: 'safety', safetyResearch: 'safety', traitsDaily: 'safety', incidents: 'safety',
  security: 'security',
  opex: 'finance', payroll: 'finance', boardQ: 'finance', copyrightQ: 'finance',
};
/** Player action -> lab part, by the action's own `system` label. `core` (only Retire, the end-game choice) is wiring. */
export const ACTION_SYSTEM_LAB_PART: Record<string, LabPartId | 'wiring'> = {
  people: 'people', research: 'research', models: 'models', products: 'products', safety: 'safety', compute: 'compute',
  finance: 'finance', relations: 'outreach', world: 'outreach', core: 'wiring',
};

/** Decided moves not yet made in code (designer 2026-11-29). */
export const PLANNED_MOVES = [
  { what: 'Power (chip power draw)', paths: ['power'], from: 'lab', to: 'computeMarket', decided: '2026-11-29' },
  { what: 'Labour market', paths: [], from: 'lab', to: 'labourMarket', decided: '2026-11-29', note: 'hiring market logic (departments/market.ts) gets its own system' },
] as const;
