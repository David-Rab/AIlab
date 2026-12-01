// A safety result as the player reads it: its type word and icon, and the record behind it (programme, date, what it was adopted
// as, who tested it, what was tried). One home for the words: SAFETY › Instruments results drawer and RESEARCH › Portfolio drawer.
import { Activity, Ban, ClipboardCheck, Droplets, FlaskConical, Ruler, Telescope, Wrench, type LucideIcon } from 'lucide-react';
import { AGENDA_BY_ID } from '../../../data/v2/agendas';
import { dateOf, fmtDate } from '../../../engine/v2';
import type { GameStateV2, ResultRow, ResultType } from '../../../engine/v2';
import { Term } from '../ui';
import * as F from '../fmt';

export const FTYPE: Record<ResultType, { icon: LucideIcon; label: string; tone: string }> = {
  instrument: { icon: Wrench, label: 'Instrument', tone: 'good' }, eval: { icon: Ruler, label: 'Eval', tone: 'good' }, method: { icon: FlaskConical, label: 'Method', tone: 'good' },
  safeguard: { icon: ClipboardCheck, label: 'Safeguard', tone: 'good' }, unlock: { icon: Activity, label: 'Tool', tone: 'good' }, discovery: { icon: Telescope, label: 'Discovery', tone: 'warn' },
  gaveUp: { icon: Ban, label: 'Failed', tone: 'neu' }, spill: { icon: Droplets, label: 'Spillover', tone: 'neu' },
};
/** A result's ideas tried by who proposed them, and whose passed. */
function ideasText(x: NonNullable<ResultRow['sources']>): string {
  const won = x.src === 'ai' ? 'an AI-proposed one passed' : x.src === 'human' ? "your scientists' one passed" : 'none passed';
  return `${x.ai} AI-proposed, ${x.human} from your scientists · ${won}`;
}
const lineName = (id: string) => AGENDA_BY_ID[id as keyof typeof AGENDA_BY_ID]?.name ?? id;

/** The record of one result: programme, date, the estimate it was adopted at, who tested it and what was tried. */
export function recordRows(s: GameStateV2, f: ResultRow) {
  return [
    { label: 'Programme', value: lineName(f.programme) },
    { label: 'Date', value: fmtDate(dateOf(s, f.day)) },
    ...(f.item ? [{ label: 'Adopted as', value: `${f.title}${f.est !== undefined ? `, estimated ${F.pct(f.est)}${f.estSd ? ` ± ${F.pct(f.estSd)}` : ''}` : ''}` }] : []),
    ...(f.note ? [{ label: 'Why', value: f.note }] : []),
    ...(f.job ? [{ label: <Term id="expectedObserved">Expected vs observed</Term>, value: `${F.pct(f.job.expected)} chance it works · ${f.job.observed ? 'worked' : 'did not'}` }, { label: <Term id="aiDoneShare">AI share</Term>, value: `${F.pct(f.job.aiShare)}${f.job.aiShare > 0 ? ` · spot-checked ${F.pct(f.job.spot)}` : ''}` }] : []),
    ...(f.sources && f.sources.ai + f.sources.human > 0 ? [{ label: <Term id="ideaSources">Ideas tried</Term>, value: ideasText(f.sources) }] : []),
    ...(f.from ? [{ label: 'Side find of', value: f.from }] : []),
  ];
}

