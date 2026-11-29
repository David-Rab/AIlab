// Data-flow guard and input map (ARCHITECTURE.md S1). What it guards: which part of the game state each engine system
// (and each player action) reads and writes, by the designer's units (scripts/v2/arch-units.ts: SYSTEM_UNIT maps engine
// system ids, every action is the lab's). Wiring (clock, director, endings, recorder) counts for writes, but its reads are
// not inputs. A path written by two units is a place where one part cannot be calibrated or reasoned about alone, so the set of such shared writes
// may not grow (FAIL `flow cross-writes`). Growth in a system's or action's cross-group input count only WARNs: reach
// shifts when fixtures are regenerated. It also generates design/arch/INPUT-MAP.md, the input map for the S2 review.
//   npx tsx scripts/v2/flow.ts           check against scripts/v2/flow-baseline.json (writes nothing)
//   npx tsx scripts/v2/flow.ts --write   regenerate the baseline and the map from the current code
//   npx tsx scripts/v2/flow.ts --json F  also write the dashboard export to file F (with or without --write)
// Method: each system's run() and each action's apply() gets a recording Proxy of the state (paths: array index -> [],
// id-keyed records -> {}, depth 3) and a recording ctx.memo. Recording must not change behaviour: a plain run on a clone
// has to end in the same stateHash (FAIL `flow: recording changed behaviour` otherwise).
// Second level: every lab actor also has a `part` (scripts/v2/arch-units.ts: SYSTEM_LAB_PART, and ACTION_SYSTEM_LAB_PART by
// the action's own `system` label; 'wiring' = writes count, reads do not). A path written by two lab parts may not gain a
// writing part (FAIL `flow lab cross-writes`); the map gets an "Inside your lab" section and --json the lab flows.
// Cost: fixtures day400 and day900, 100 days each, ticked twice (recorded + plain), plus one act() per available action
// on a clone of each fixture; no days simulated to get anywhere. Tier: full (it ticks the engine).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIONS, SYSTEMS } from '../../src/engine/v2/core/registry';
import { deserialize, stateHash } from '../../src/engine/v2/core/save';
import { act, tick } from '../../src/engine/v2/core/loop';
import type { SystemCtx } from '../../src/engine/v2/types';
import { FIXTURE_DIR, HERE, check, finish } from './lib';
import { ACTION_SYSTEM_LAB_PART, ACTION_UNIT, LAB_PARTS, PLANNED_MOVES, SYSTEM_LAB_PART, SYSTEM_UNIT, UNITS } from './arch-units';
import type { LabPartId, UnitId } from './arch-units';

const WRITE = process.argv.includes('--write');
const jiArg = process.argv.indexOf('--json');
const JSON_OUT = jiArg >= 0 ? process.argv[jiArg + 1] : undefined;
const FIXTURES = ['day400', 'day900'];
const DAYS = 100;
const BASELINE = join(HERE, 'flow-baseline.json');
const MAP = join(HERE, '../../design/arch/INPUT-MAP.md');
const MAXD = 3;
/** Time, setup, randomness and bookkeeping everybody touches: listed in the map, not counted as coupling. */
const BASIC = (p: string) => /^(time|setup|rng|causes|log|headlines|series|flags|tutorial|version|schemaRev|decisions|player[.]actionDay)(\.|$)/.test(p);

type Part = LabPartId | 'wiring';
interface Actor { key: string; group: UnitId; part?: Part; r: Set<string>; w: Set<string> }
const actors = new Map<string, Actor>();
const actorOf = (key: string, group: UnitId, part?: Part) => {
  let a = actors.get(key);
  if (!a) actors.set(key, (a = { key, group, part, r: new Set(), w: new Set() }));
  return a;
};
let cur: Actor | null = null;
const rec = (path: string, kind: 'r' | 'w') => {
  if (cur) (kind === 'r' ? cur.r : cur.w).add(path);
};

const seg = (parent: object, k: string) => (Array.isArray(parent) ? '[]' : /[0-9-]/.test(k) || Object.keys(parent).length > 40 ? '{}' : k);
const raw = new WeakMap<object, object>();
const prox = new WeakMap<object, Map<string, object>>();
function wrap<T extends object>(t: T, path: string, depth: number): T {
  if (t instanceof Map || t instanceof Set || ArrayBuffer.isView(t) || t instanceof Date) return t;
  let byPath = prox.get(t);
  if (!byPath) prox.set(t, (byPath = new Map()));
  const hit = byPath.get(path);
  if (hit) return hit as T;
  const sub = (o: object, k: string) => path + (path ? '.' : '') + seg(o, k);
  const p = new Proxy(t, {
    get(o, k, r) {
      const v = Reflect.get(o, k, r);
      if (typeof k === 'symbol' || typeof v === 'function') return v;
      const sp = sub(o, k);
      if (depth >= MAXD || v === null || typeof v !== 'object') {
        rec(depth >= MAXD ? path : sp, 'r');
        return v;
      }
      return wrap(v as object, sp, depth + 1);
    },
    set(o, k, v) {
      if (typeof k !== 'symbol') rec(depth >= MAXD ? path : sub(o, k), 'w');
      return Reflect.set(o, k, (v && typeof v === 'object' && raw.get(v)) || v);
    },
    deleteProperty(o, k) {
      if (typeof k !== 'symbol') rec(depth >= MAXD ? path : sub(o, k), 'w');
      return Reflect.deleteProperty(o, k);
    },
  });
  raw.set(p, t);
  byPath.set(path, p);
  return p as T;
}
/** A ctx whose memo records reads and writes (keys cut to their first two ':' parts). */
function recCtx(ctx: SystemCtx): SystemCtx {
  const m = ctx.memo;
  const key = (k: string) => 'memo:' + k.split(':').slice(0, 2).join(':');
  ctx.memo = {
    has: (k: string) => m.has(k),
    get: (k: string) => (rec(key(k), 'r'), m.get(k)),
    set: (k: string, v: unknown) => (rec(key(k), 'w'), m.set(k, v), m),
  } as unknown as Map<string, unknown>;
  return ctx;
}

// ───────── 1. record ─────────
const states = FIXTURES.map((f) => deserialize(readFileSync(join(FIXTURE_DIR, `${f}.json`), 'utf8')));
const plainHash = states.map((s) => {
  const c = structuredClone(s);
  for (let d = 0; d < DAYS; d++) tick(c);
  return stateHash(c);
}); // unrecorded runs first: the wrappers below stay installed for the rest of the script

for (const sys of SYSTEMS) {
  const orig = sys.run.bind(sys);
  const unit = SYSTEM_UNIT[sys.id];
  if (unit === undefined) check(false, `flow: unmapped system ${sys.id}`, 'add it to SYSTEM_UNIT in scripts/v2/arch-units.ts');
  const part = unit === 'lab' ? SYSTEM_LAB_PART[sys.id] : undefined;
  if (unit === 'lab' && part === undefined) check(false, `flow: unmapped lab system ${sys.id}`, 'add it to SYSTEM_LAB_PART in scripts/v2/arch-units.ts');
  const a = actorOf('system:' + sys.id, unit ?? 'wiring', part);
  sys.run = (s, ctx) => {
    cur = a;
    try {
      orig(wrap(s, '', 0), recCtx(ctx));
    } finally {
      cur = null;
    }
  };
}
for (const ad of ACTIONS) {
  const orig = ad.apply.bind(ad);
  const part = ACTION_SYSTEM_LAB_PART[ad.system];
  if (part === undefined) check(false, `flow: unmapped lab action system ${ad.system} (${ad.id})`, 'add it to ACTION_SYSTEM_LAB_PART in scripts/v2/arch-units.ts');
  const a = actorOf('action:' + ad.id, ACTION_UNIT, part);
  ad.apply = (s, ctx, p) => {
    cur = a;
    try {
      return orig(wrap(s, '', 0), recCtx(ctx), p);
    } finally {
      cur = null;
    }
  };
}
const ran: number[] = [];
states.forEach((s, i) => {
  const c = structuredClone(s);
  for (let d = 0; d < DAYS; d++) tick(c);
  check(stateHash(c) === plainHash[i], `flow: recording did not change behaviour on ${FIXTURES[i]}`);
  let n = 0;
  for (const ad of ACTIONS) {
    if (ad.available(s) !== true) continue;
    // A refused or throwing default request still records what it touched before failing; only applied ones count as run.
    if (act(structuredClone(s), ad.id, {}) === undefined) n++;
  }
  ran.push(n);
  check(n >= 1, `flow: actions recorded on ${FIXTURES[i]}`, `${n} available actions applied`);
});

// ───────── 2. analyse ─────────
const W = new Map<string, Set<Actor>>();
const R = new Map<string, Set<Actor>>();
for (const a of actors.values()) {
  for (const p of a.w) (W.get(p) ?? W.set(p, new Set()).get(p)!).add(a);
  for (const p of a.r) (R.get(p) ?? R.set(p, new Set()).get(p)!).add(a);
}
const groupsOf = (s: Set<Actor> | undefined): UnitId[] => [...new Set([...(s ?? [])].map((a) => a.group))].sort();
const groups = UNITS.map((u) => u.id).filter((id) => [...actors.values()].some((a) => a.group === id));
const counted = (p: string) => !BASIC(p);
const writtenPaths = [...W.keys()].filter(counted).sort();
const cross = writtenPaths.filter((p) => groupsOf(W.get(p)).length >= 2);
const flow: Record<string, number> = {};
/** Reading units of a path; wiring reads are not inputs. */
const readerUnits = (p: string) => groupsOf(R.get(p)).filter((g) => g !== 'wiring');
for (const p of writtenPaths)
  for (const a of groupsOf(W.get(p))) for (const b of readerUnits(p)) if (a !== b) flow[a + '>' + b] = (flow[a + '>' + b] ?? 0) + 1;
/** Paths an actor reads that some other group writes. */
const inputsOf = (a: Actor) => a.group === 'wiring' ? [] : [...a.r].filter(counted).filter((p) => groupsOf(W.get(p)).some((g) => g !== a.group)).sort();
const inCount: Record<string, number> = {};
for (const a of [...actors.values()].sort((x, y) => x.key.localeCompare(y.key))) inCount[a.key] = inputsOf(a).length;

// Second level: the parts of your lab. Lab actors only; actors of part 'wiring' write but do not read.
const partsOf = (s: Set<Actor> | undefined): Part[] => [...new Set([...(s ?? [])].filter((a) => a.group === 'lab').map((a) => a.part!))].sort();
const labActors = [...actors.values()].filter((a) => a.group === 'lab');
const parts: Part[] = [...LAB_PARTS.map((p) => p.id), 'wiring' as const].filter((id) => labActors.some((a) => a.part === id));
const labCross = writtenPaths.filter((p) => partsOf(W.get(p)).length >= 2);
/** Reading lab parts of a path (wiring reads are not inputs). */
const readerParts = (p: string) => partsOf(new Set([...(R.get(p) ?? [])].filter((a) => a.part !== 'wiring')));
const partFlow: Record<string, number> = {};
for (const p of writtenPaths) for (const a of partsOf(W.get(p))) for (const b of readerParts(p)) if (a !== b) partFlow[a + '>' + b] = (partFlow[a + '>' + b] ?? 0) + 1;
/** Numbers a lab part reads that another part writes / writes that another part reads. */
const partReads = (g: Part) => [...new Set(labActors.filter((a) => a.part === g).flatMap((a) => [...a.r].filter(counted).filter((p) => partsOf(W.get(p)).some((x) => x !== g))))].sort();
const partWrites = (g: Part) => writtenPaths.filter((p) => partsOf(W.get(p)).includes(g) && readerParts(p).some((x) => x !== g));

// ───────── 3. map ─────────
function mapText(): string {
  const L: string[] = [];
  L.push('# Input map: what reads and writes what', '');
  L.push(`Generated by \`npm run flow -- --write\` (scripts/v2/flow.ts). Do not edit by hand.`, '');
  L.push(`Recorded on fixtures ${FIXTURES.join(' and ')}, ${DAYS} days each, plus every available player action applied once per fixture (${ran.join(' / ')} applied). Groups are the designer's units (scripts/v2/arch-units.ts); wiring writes count but wiring reads are not inputs. Paths use \`[]\` for array indices and \`{}\` for id-keyed records, depth 3. Basics (time, setup, rng, causes, log, headlines, series, flags, tutorial, version, schemaRev, decisions) are not counted.`, '');
  L.push('## Group to group: distinct state paths one group writes and another reads', '');
  L.push('| from \\ to | ' + groups.join(' | ') + ' |', '|---|' + groups.map(() => '---:|').join(''));
  for (const a of groups) L.push(`| **${a}** | ` + groups.map((b) => (a === b ? '·' : String(flow[a + '>' + b] ?? ''))).join(' | ') + ' |');
  L.push('', '## Quantities written by more than one group', '');
  L.push('| path | groups | writers |', '|---|---|---|');
  for (const p of cross) L.push(`| \`${p}\` | ${groupsOf(W.get(p)).join(', ')} | ${[...W.get(p)!].map((a) => a.key).sort().join(', ')} |`);
  for (const g of groups) {
    const mine = [...actors.values()].filter((a) => a.group === g);
    L.push('', `## ${g}`, '', `Systems and actions: ${mine.map((a) => a.key).sort().join(', ')}`, '', `### ${g} reads from other groups`, '');
    L.push('| path | owned by | read by |', '|---|---|---|');
    const mineR = new Map<string, Actor[]>();
    for (const a of mine) for (const p of inputsOf(a)) (mineR.get(p) ?? mineR.set(p, []).get(p)!).push(a);
    for (const p of [...mineR.keys()].sort()) L.push(`| \`${p}\` | ${groupsOf(W.get(p)).filter((x) => x !== g).join(', ')} | ${mineR.get(p)!.map((a) => a.key).sort().join(', ')} |`);
    L.push('', `### ${g} writes that other groups read`, '', '| path | read by groups |', '|---|---|');
    for (const p of writtenPaths) if (groupsOf(W.get(p)).includes(g)) {
      const rd = readerUnits(p).filter((x) => x !== g);
      if (rd.length) L.push(`| \`${p}\` | ${rd.join(', ')} |`);
    }
  }
  L.push('', '## Inside your lab', '');
  L.push('The parts of your lab (scripts/v2/arch-units.ts: LAB_PARTS), same recording. A lab system belongs to the part its own label gives; an action to the part of its `system` label (`wiring`: the end-game choice, writes only).', '');
  L.push('### Part to part: distinct state paths one part writes and another reads', '');
  L.push('| from \\ to | ' + parts.join(' | ') + ' |', '|---|' + parts.map(() => '---:|').join(''));
  for (const a of parts) L.push(`| **${a}** | ` + parts.map((b) => (a === b ? '·' : String(partFlow[a + '>' + b] ?? ''))).join(' | ') + ' |');
  L.push('', '### Quantities written by more than one part', '');
  L.push('| path | parts | writers |', '|---|---|---|');
  for (const p of labCross) L.push(`| \`${p}\` | ${partsOf(W.get(p)).join(', ')} | ${[...W.get(p)!].filter((a) => a.group === 'lab').map((a) => a.key).sort().join(', ')} |`);
  for (const g of parts) {
    const mine = labActors.filter((a) => a.part === g);
    L.push('', `### ${g}`, '', `Systems and actions: ${mine.map((a) => a.key).sort().join(', ')}`, '', `#### ${g} reads from other parts`, '', '| path | written by |', '|---|---|');
    for (const p of partReads(g)) L.push(`| \`${p}\` | ${partsOf(W.get(p)).filter((x) => x !== g).join(', ')} |`);
    L.push('', `#### ${g} writes that other parts read`, '', '| path | read by parts |', '|---|---|');
    for (const p of partWrites(g)) L.push(`| \`${p}\` | ${readerParts(p).filter((x) => x !== g).join(', ')} |`);
  }
  const basics = [...new Set([...W.keys(), ...R.keys()].filter(BASIC))].sort();
  L.push('', '## Basics (listed, not counted)', '', basics.map((p) => `\`${p}\``).join(', '), '');
  return L.join('\n');
}

// ───────── 4. baseline and ratchet ─────────
interface Baseline { _note: string; crossWrites: Record<string, string[]>; labCrossWrites: Record<string, string[]>; inputs: Record<string, number> }
const current: Baseline = {
  _note: 'Generated by `npm run flow -- --write` (scripts/v2/flow.ts). crossWrites: state paths written by 2+ groups and which groups; labCrossWrites: the same for the parts inside your lab; inputs: per system/action, paths it reads that another group writes. Lock in improvements with --write; do not edit by hand.',
  crossWrites: Object.fromEntries(cross.map((p) => [p, groupsOf(W.get(p))])),
  labCrossWrites: Object.fromEntries(labCross.map((p) => [p, partsOf(W.get(p))])),
  inputs: inCount,
};
const topIn = Object.entries(inCount).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
console.log(`flow: ${writtenPaths.length} written paths (depth ${MAXD}), ${cross.length} written by 2+ groups, ${labCross.length} by 2+ lab parts; actions applied ${ran.join(' / ')}; top inputs ${topIn.map(([k, n]) => `${k} ${n}`).join(', ')}`);

if (JSON_OUT) {
  const allPaths = [...new Set([...W.keys(), ...R.keys()])].sort();
  const paths: Record<string, unknown> = {};
  for (const p of allPaths) paths[p] = { writers: [...(W.get(p) ?? [])].map((a) => a.key).sort(), readers: [...(R.get(p) ?? [])].map((a) => a.key).sort(), writerUnits: groupsOf(W.get(p)), readerUnits: groupsOf(R.get(p)), basic: BASIC(p) };
  const fl = new Map<string, string[]>();
  for (const p of writtenPaths) for (const a of groupsOf(W.get(p))) for (const b of readerUnits(p)) if (a !== b) (fl.get(a + '>' + b) ?? fl.set(a + '>' + b, []).get(a + '>' + b)!).push(p);
  const lf = new Map<string, string[]>();
  const addLf = (a: string, b: string, p: string) => (lf.get(a + '>' + b) ?? lf.set(a + '>' + b, []).get(a + '>' + b)!).push(p);
  for (const p of writtenPaths) {
    for (const a of partsOf(W.get(p))) {
      for (const b of readerParts(p)) if (a !== b) addLf(a, b, p);
      for (const u of readerUnits(p)) if (u !== 'lab') addLf(a, u, p);
    }
    for (const u of groupsOf(W.get(p))) if (u !== 'lab' && u !== 'wiring') for (const b of readerParts(p)) addLf(u, b, p);
  }
  const out = {
    generatedFrom: { fixtures: FIXTURES, days: DAYS },
    units: UNITS,
    plannedMoves: PLANNED_MOVES,
    actors: [...actors.values()].sort((x, y) => x.key.localeCompare(y.key)).map((a) => ({ key: a.key, unit: a.group, ...(a.group === 'lab' ? { part: a.part } : {}), reads: [...a.r].sort(), writes: [...a.w].sort() })),
    paths,
    crossWrites: cross.map((p) => ({ path: p, units: groupsOf(W.get(p)), writers: [...W.get(p)!].map((a) => a.key).sort() })),
    labParts: LAB_PARTS,
    labCrossWrites: labCross.map((p) => ({ path: p, parts: partsOf(W.get(p)), writers: [...W.get(p)!].filter((a) => a.group === 'lab').map((a) => a.key).sort() })),
    labFlows: [...lf].sort().map(([k, ps]) => ({ from: k.split('>')[0], to: k.split('>')[1], paths: ps })),
    flows: [...fl].sort().map(([k, ps]) => ({ from: k.split('>')[0], to: k.split('>')[1], paths: ps })),
  };
  writeFileSync(JSON_OUT, JSON.stringify(out));
  console.log(`wrote ${JSON_OUT}`);
}
if (WRITE) {
  writeFileSync(BASELINE, JSON.stringify(current, null, 1) + '\n');
  writeFileSync(MAP, mapText());
  console.log(`wrote ${BASELINE} and ${MAP}`);
} else if (!existsSync(BASELINE)) {
  check(false, 'flow cross-writes', 'no baseline: run with --write');
} else {
  const base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline;
  const bad: string[] = [];
  for (const p of cross)
    for (const g of groupsOf(W.get(p)))
      if (!(base.crossWrites[p] ?? []).includes(g)) bad.push(`${p}: new writer group ${g} (${[...W.get(p)!].filter((a) => a.group === g).map((a) => a.key).join(', ')})`);
  check(!bad.length, 'flow cross-writes', bad.length ? `${bad.length} new: ${bad.join('; ')}` : `${cross.length} shared quantities, none new`);
  const labBad: string[] = [];
  for (const p of labCross) for (const g of partsOf(W.get(p))) if (!(base.labCrossWrites?.[p] ?? []).includes(g)) labBad.push(`${p}: new writer part ${g} (${[...W.get(p)!].filter((a) => a.part === g).map((a) => a.key).join(', ')})`);
  check(!labBad.length, 'flow lab cross-writes', labBad.length ? `${labBad.length} new: ${labBad.join('; ')}` : `${labCross.length} paths shared between lab parts, none new`);
  const labGone = Object.keys(base.labCrossWrites ?? {}).filter((p) => base.labCrossWrites[p].some((g) => !(partsOf(W.get(p)) as string[]).includes(g)) || partsOf(W.get(p)).length < 2);
  if (labGone.length) console.log(`  improved: ${labGone.length} lab cross-part write(s) no longer shared (${labGone.slice(0, 5).join(', ')}); run with --write to lock it in`);
  const gone = Object.keys(base.crossWrites).filter((p) => base.crossWrites[p].some((g) => !(groupsOf(W.get(p)) as string[]).includes(g)) || groupsOf(W.get(p)).length < 2);
  if (gone.length) console.log(`  improved: ${gone.length} cross-group write(s) no longer shared (${gone.slice(0, 5).join(', ')}); run with --write to lock it in`);
  const worse = Object.entries(inCount).filter(([k, n]) => n > (base.inputs[k] ?? 0));
  const better = Object.entries(inCount).filter(([k, n]) => n < (base.inputs[k] ?? Infinity));
  if (worse.length) console.log(`WARN  flow inputs: ${worse.length} system/action(s) read more other-group state than baseline: ${worse.map(([k, n]) => `${k} ${base.inputs[k] ?? 0}->${n}`).join(', ')}`);
  else console.log('PASS  flow inputs: no system or action reads more other-group state than baseline');
  if (better.length) console.log(`  improved: ${better.length} system/action(s) read fewer other-group paths; run with --write to lock it in`);
}
finish('flow');
