// Safety rework R1: shape of the safety data tables (data/v2/safetyItems.ts, ProgrammeDef in agendas.ts, `output` on
// safety tree nodes). Run: npx tsx scripts/v2/safetyitems.ts
// Guards: every item has a programme that is an agenda, an owning node and a kind-consistent shape; every non-star safety
// node has exactly one output that points at a real item of the same kind (or a stated unlock); every programme id is an
// agenda id. (The one-off checks against the old techniques table were dropped in R10: TESTING.md §4.)
// Cost: reads data tables only, no game, well under a second. Tier: quick and full.
import { AGENDA_IDS, PROGRAMMES } from '../../src/data/v2/agendas';
import { SAFETY_ITEMS, SAFETY_ITEM_BY_ID } from '../../src/data/v2/safetyItems';
import { TREE } from '../../src/data/v2/tree';
import { check, finish } from './lib';

const SAFETY_COLUMNS = ['alignment', 'interp', 'evals'];
const itemIds = SAFETY_ITEMS.map((i) => i.id);
check(itemIds.length > 0 && new Set(itemIds).size === itemIds.length, 'item ids are distinct');

// Items: programme, kind rules, one owning node.
for (const i of SAFETY_ITEMS) {
  check(AGENDA_IDS.includes(i.programme), `${i.id} programme ${i.programme} is an agenda`);
  check((i.kind === 'instrument') === (!!i.instKind && !!i.reads), `${i.id}: instKind and reads only on instruments`);
  check(i.s0 > 0 && i.s0 <= 1, `${i.id} s0 in (0, 1]`);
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
    check(o.unlocks.length > 0, `${n.id} names what it unlocks`);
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
