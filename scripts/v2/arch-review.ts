// The S2 input review as data, for the architecture dashboard (scripts/v2/archdash.ts). It holds the decisions
// (questions to the designer, with answers once given), the classification of every cross-unit link, the proposed
// owners of numbers written by more than one unit, and stage status. The prose version is
// design/arch/INPUT-REVIEW.md. When the designer answers, record it here (answer + date) and in that file.
import type { LabPartId, UnitId } from './arch-units';

export type LinkStatus = 'intended' | 'decide' | 'check';
export const STATUS_LABEL: Record<LinkStatus, string> = {
  intended: 'Intended',
  decide: 'Designer decides',
  check: 'Lead checks in S5',
};

export interface Decision { id: string; title: string; question: string; suggestion: string; answer?: string; answeredOn?: string }
export const DECISIONS: Decision[] = [
  { id: 'Q1', title: 'The units', question: 'Are these the units to calibrate alone? Labour market its own unit? Power part of the compute market?', suggestion: 'Yes to both.', answer: 'Labour market becomes its own unit; power becomes part of the compute market.', answeredOn: '2026-11-29' },
  { id: 'Q3', title: 'Parts of your lab', question: 'Are these the parts of your lab to understand and calibrate separately: People, Research, Models, Products, Safety, Security, Compute, Finance, Outreach?', suggestion: 'Yes; they follow the code\'s own labels. Merge or split any you see differently.' },
  { id: 'Q2', title: 'Owner principle', question: 'Markets make offers and record their own results; each lab owns its books, products and models; actors change another unit only by sending something the owner applies. Is theft (your model stolen to China) an intended channel?', suggestion: 'Yes to the principle; theft intended, only who applies it changes.' },
  { id: 'D1', title: 'Actors see unreleased models', question: 'Public and both governments read rivals\' internal (unreleased) models and moving state; the frontier they see picks the leader by internal capability.', suggestion: 'Accidental: public models and reported figures only; intelligence only via theft or briefing.' },
  { id: 'D2', title: 'Actors read your pay', question: 'Public and both governments read your engineers\' pay and the chip rental price (they recompute your milestones on the spot).', suggestion: 'Accidental: your lab computes each milestone once; actors read the result.' },
  { id: 'D3', title: 'Outsiders read true skill', question: 'Investors, public, governments, rivals and the economy read your full model record, including true skill.', suggestion: 'Rule: outsiders see deployed versions\' public numbers only, through the public-facts layer.' },
  { id: 'D4', title: 'Economy reads safety papers', question: 'The economy reads published safety findings.', suggestion: 'Unsure: why would the economy depend on them?' },
  { id: 'D5', title: 'Economy reads rivals', question: 'The economy reads rivals\' race pressure and rivals\' money.', suggestion: 'Pressure accidental; money unsure (AI investment in GDP?).' },
  { id: 'D6', title: 'Chip market reads hype', question: 'The compute market reads investor hype directly.', suggestion: 'Accidental: hype reaches chip demand through labs\' money and orders.' },
  { id: 'D7', title: 'Product market reads your books', question: 'The product market reads your ownership, books and partner deals (it splits revenue to a parent or partners).', suggestion: 'Accidental: the market reports revenue; your finance splits it.' },
  { id: 'D8', title: 'Chip market reads your books', question: 'The compute market reads your finance working state.', suggestion: 'Accidental: it reads your orders and contracts only.' },
  { id: 'D9', title: 'Rivals read your deals', question: 'Rival labs read your partner deals.', suggestion: 'Unsure: do rivals react to your deals?' },
  { id: 'D10', title: 'Rivals read your approval', question: 'Rival labs read public approval of you.', suggestion: 'Unsure.' },
  { id: 'D11', title: 'Governments have no outputs', question: 'Nothing reads the US or China government\'s numbers in the recorded windows; they act only through events and laws.', suggestion: 'Check: intended (events only), or missing output channels?' },
];

/** A link = one path read by one unit that doesn't write it. First matching rule wins; paths match by prefix. */
export interface LinkRule { paths: string[]; readers?: UnitId[]; status: LinkStatus; decision?: string; note?: string }
const OUT: UnitId[] = ['financeMarket', 'public', 'usgov', 'chinagov', 'rivalLabs', 'economy'];
const GOV_PUBLIC: UnitId[] = ['public', 'usgov', 'chinagov'];
export const LINK_RULES: LinkRule[] = [
  // designer decides
  { paths: ['rivals.[].internal', 'rivals.[].npc', 'china.lab.internal', 'china.lab.npc'], readers: GOV_PUBLIC, status: 'decide', decision: 'D1' },
  { paths: ['player.pay', 'market.rental'], readers: GOV_PUBLIC, status: 'decide', decision: 'D2' },
  { paths: ['player.models.versions'], readers: OUT, status: 'decide', decision: 'D3' },
  { paths: ['knowledge.publishedResults'], readers: ['economy'], status: 'decide', decision: 'D4' },
  { paths: ['rivals.[].pressure', 'rivals.[].finance'], readers: ['economy'], status: 'decide', decision: 'D5' },
  { paths: ['capital.hype'], readers: ['computeMarket'], status: 'decide', decision: 'D6' },
  { paths: ['player.finance.ownership', 'player.finance.deals', 'player.finance.{}'], readers: ['productMarket'], status: 'decide', decision: 'D7' },
  { paths: ['player.finance.{}'], readers: ['computeMarket'], status: 'decide', decision: 'D8' },
  { paths: ['player.finance.deals'], readers: ['rivalLabs'], status: 'decide', decision: 'D9' },
  { paths: ['public.approval'], readers: ['rivalLabs'], status: 'decide', decision: 'D10' },
  // lead checks in S5 (no designer action)
  { paths: ['rivals.[].internal', 'china.lab.internal', 'rivals.[].npc', 'china.lab.npc'], readers: ['lab'], status: 'check', note: 'your lab\'s systems read rivals\' hidden state (theft, milestones, incidents): mechanics or leak?' },
  { paths: ['rivals.[].npc'], readers: ['financeMarket'], status: 'check', note: 'investors should read reported figures only' },
  { paths: ['rivals.[].core', 'china.lab.core'], readers: ['lab'], status: 'check', note: 'your lab reads rivals for knowledge spread and the frontier: check each use' },
  { paths: ['player.safety.incidents'], status: 'check', note: 'intended, but only public incidents should count' },
  { paths: ['market.listPrice', 'market.{}.labOrders', 'world.techs'], readers: ['financeMarket'], status: 'check', note: 'does the finance market need this?' },
  // intended
  { paths: ['player.features', 'player.safety.restraintOut'], readers: ['productMarket'], status: 'intended', note: 'features and restrictions shape what a product offers (market v4, safety v4)' },
  { paths: ['player.features', 'player.safety.restraintOut'], status: 'check', note: 'they rebuild the product market\'s customer mix themselves (observe.ts attention); should read the market\'s result instead' },
  { paths: ['market.', 'capital.', 'player.finance.rating', 'world.', 'memo:WS5:mix', 'public.', 'commitments', 'player.cloud', 'player.computeOnline', 'player.finance', 'player.milestoneDays', 'player.models.versions', 'player.orders', 'player.policies', 'player.sites', 'power', 'player.deployments', 'rivals.', 'china.lab.', 'knowledge.openWeightsG'], status: 'intended' },
];

export function linkStatus(path: string, reader: UnitId): LinkRule | undefined {
  return LINK_RULES.find((r) => r.paths.some((p) => path === p || path.startsWith(p)) && (!r.readers || r.readers.includes(reader)));
}

/** Proposed owner for each number written by more than one unit (INPUT-REVIEW §2; depends on Q2). */
export const PROPOSED_OWNERS: { path: string; owner: UnitId; how: string }[] = [
  { path: 'player.finance.{}', owner: 'lab', how: 'The finance market makes offers; your lab books them.' },
  { path: 'player.finance.tranches', owner: 'lab', how: 'Contracts in your books, created from accepted offers.' },
  { path: 'player.finance.valuation', owner: 'financeMarket', how: 'The market\'s price of you; a deal reports its price to it.' },
  { path: 'capital.{}.playerTakenQ', owner: 'financeMarket', how: 'Your raise is a request to the market.' },
  { path: 'rivals.[].finance', owner: 'rivalLabs', how: 'Paid through the same offer route as yours.' },
  { path: 'market.{}.labOrders', owner: 'computeMarket', how: 'The order book; rivals order through it like you.' },
  { path: 'china.lab.npc', owner: 'rivalLabs', how: 'A theft is an event your security reports; China\'s lab applies it.' },
  { path: 'player.deployments.[]', owner: 'lab', how: 'The product market records users and revenue in its own numbers.' },
  { path: 'world.techs.{}', owner: 'economy', how: 'Your moonshot spending is an input to it.' },
  { path: 'capital.sofr', owner: 'financeMarket', how: 'Interest rates move in the finance market, not the clock.' },
];

/** Proposed owner for each number written by more than one part of your lab (same principle as Q2). */
export const LAB_PROPOSED_OWNERS: { path: string; owner: LabPartId; how: string }[] = [
  { path: 'player.build.queue', owner: 'people', how: 'The engineers\' build queue; research, models and products submit jobs to it.' },
  { path: 'player.build.nextId', owner: 'people', how: 'Numbering of build jobs, with the queue.' },
  { path: 'player.teams.[]', owner: 'people', how: 'People owns the teams; Research owns which team works on which project (its own number).' },
  { path: 'player.models.evals', owner: 'models', how: 'Research and products request evals; Models runs and records them.' },
  { path: 'player.models.evalSpent', owner: 'models', how: 'With the evals.' },
  { path: 'player.safety.disagreements', owner: 'safety', how: 'Research reports a disagreement; Safety records it.' },
  { path: 'player.deployments.[]', owner: 'products', how: 'Safety holds become Safety\'s own number, which Products reads.' },
  { path: 'player.cloud.[]', owner: 'compute', how: 'Cloud contracts are compute; partner deals request them.' },
  { path: 'player.finance.ledger', owner: 'finance', how: 'Payment commitments; Compute registers a contract with Finance.' },
  { path: 'player.finance.{}', owner: 'finance', how: 'Your books; Compute\'s purchases and sales are booked by Finance.' },
  { path: 'commitments.[]', owner: 'outreach', how: 'Public promises; Safety and Compute pledges are made through Outreach.' },
];

export type StageStatus = 'done' | 'active' | 'next' | 'later';
export const STAGES: { id: string; title: string; gives: string; status: StageStatus }[] = [
  { id: 'S0', title: 'Guard live', gives: 'Structure stops getting worse', status: 'done' },
  { id: 'S1', title: 'Data-flow check', gives: 'Map of who reads what', status: 'done' },
  { id: 'S2', title: 'Input review', gives: 'Units, owners, intended links', status: 'active' },
  { id: 'S3', title: 'One owner per shared number', gives: 'No mixed outputs', status: 'next' },
  { id: 'S4', title: 'Re-filing', gives: 'Visible layers', status: 'later' },
  { id: 'S5', title: 'Declared inputs per unit', gives: 'Calibrate a unit alone', status: 'later' },
];
