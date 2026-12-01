// Safety rework R1: shape of the new data tables (data/v2/safetyItems.ts, ProgrammeDef in agendas.ts, `output` on
// safety tree nodes) against the old techniques table they replace. Run: npx tsx scripts/v2/safetyitems.ts
// Guards: every technique id has exactly one fate and an item exists exactly for the `item` fates; every non-star safety
// node has exactly one output that points at a real item of the same kind (or a stated unlock); every item has a
// programme that is an agenda, and an owning node; every programme id is an agenda id.
// Cost: reads data tables only, no game, well under a second. Tier: quick and full.
import { TECHNIQUES } from '../../src/data/v2/techniques';
import { AGENDA_IDS, PROGRAMMES } from '../../src/data/v2/agendas';
import { SAFETY_ITEMS, SAFETY_ITEM_BY_ID, TECHNIQUE_FATE } from '../../src/data/v2/safetyItems';
import { TREE } from '../../src/data/v2/tree';
import { check, finish } from './lib';

const SAFETY_COLUMNS = ['alignment', 'interp', 'evals'];
const techIds = TECHNIQUES.map((t) => t.id);
check(techIds.length === 36 && new Set(techIds).size === 36, '36 distinct technique ids', String(techIds.length));

// Techniques: exactly one fate each; no fate for an unknown id; an item row exactly for the item fates.
const itemIds = SAFETY_ITEMS.map((i) => i.id);
check(new Set(itemIds).size === itemIds.length, 'item ids are distinct');
for (const id of Object.keys(TECHNIQUE_FATE)) check(techIds.includes(id), `fate ${id} names a technique`);
for (const t of TECHNIQUES) {
  const f = TECHNIQUE_FATE[t.id];
  check(!!f, `${t.id} has a fate`);
  if (!f) continue;
  check((f.fate === 'item') === !!SAFETY_ITEM_BY_ID[t.id], `${t.id}: ${f.fate} fate and item row agree`);
  if (f.fate !== 'item') check(f.why.length > 10, `${t.id}: ${f.fate} carries its reason`);
}
for (const i of SAFETY_ITEMS) check(TECHNIQUE_FATE[i.id]?.fate === 'item', `item ${i.id} comes from a technique with the item fate`);

// Items: programme, kind rules, start set carried over from the techniques.
for (const i of SAFETY_ITEMS) {
  const t = TECHNIQUES.find((x) => x.id === i.id);
  if (!t) { check(false, `item ${i.id} has a technique`); continue; }
  check(AGENDA_IDS.includes(i.programme) && i.programme === t.agenda, `${i.id} programme ${i.programme} is its agenda`);
  check((i.kind === 'instrument') === (t.role === 'detect'), `${i.id}: instrument iff detect`);
  check((i.kind === 'instrument') === (!!i.instKind && !!i.reads), `${i.id}: instKind and reads only on instruments`);
  check(i.s0 > 0 && i.s0 <= 1, `${i.id} s0 in (0, 1]`);
  check(!!i.start === !!t.startUnlocked, `${i.id} start flag matches`);
  const owners = TREE.filter((n) => n.output && 'item' in n.output && n.output.item === i.id || (n.star && n.id === i.id));
  check(owners.length === 1, `${i.id} has exactly one owning node`, String(owners.length));
}

// Safety nodes: every non-star one has exactly one output, consistent with its item.
const safetyNodes = TREE.filter((n) => SAFETY_COLUMNS.includes(n.column));
for (const n of safetyNodes) {
  if (n.star) { check(!n.output, `star ${n.id} has no output`); continue; }
  const o = n.output;
  check(!!o, `${n.id} has an output`);
  if (!o) continue;
  if (o.kind === 'unlock') {
    const f = TECHNIQUE_FATE[n.id];
    check(o.unlocks.length > 0 && (!f || (f.fate === 'unlock' && f.unlocks === o.unlocks)), `${n.id} unlock ${o.unlocks} agrees with its fate`);
  } else {
    check(SAFETY_ITEM_BY_ID[o.item]?.kind === o.kind, `${n.id} output ${o.kind} ${o.item} is an item of that kind`);
    check(SAFETY_ITEM_BY_ID[o.item]?.programme === n.agenda, `${n.id} and its item share a programme`);
  }
}
check(TREE.filter((n) => !SAFETY_COLUMNS.includes(n.column) && n.output).length === 0, 'no output outside the safety columns');

// Programmes.
check(PROGRAMMES.length === 18 && PROGRAMMES.every((p, k) => p.id === AGENDA_IDS[k]), 'one programme per agenda id, in order');
for (const p of PROGRAMMES) check(p.odds > 0 && p.odds < 1 && p.T1 > 0 && p.computeNeed > 0 && p.r > 0, `${p.id} odds, T1, computeNeed, r in range`);
check(PROGRAMMES.filter((p) => p.giveUpText).map((p) => p.id).join() === 'AG04,AG10,AG12', 'give-up texts on AG04, AG10, AG12');
finish('safetyitems');
