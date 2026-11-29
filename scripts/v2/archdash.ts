// Architecture dashboard: ONE self-contained HTML page that shows the simulation's structure as diagrams for the
// designer (design/ARCHITECTURE.md, design/arch/INPUT-REVIEW.md). Four tabs: Units (the ten units and what flows between
// them, shared numbers, the open decisions; "Your lab" opens a second level: its nine parts, their links and the numbers
// shared inside the lab), Code health (guard metrics, folder import matrix, hotspots), Plan (stages), Mechanisms (the lab's mechanisms and three candidate ways to split it into parts, scored).
//   npm run arch:dash                                          run flow + metrics, write design/arch/dash/index.html
//   npx tsx scripts/v2/archdash.ts --flow F --metrics M       reuse existing exports (flow.ts --json F, metrics.ts --json M)
//   --out file.html                                            another output path
// The data is joined here (units, review decisions, link status, glossary, lucide icons) and inlined as one JSON block into
// scripts/v2/archdash-assets/template.html with style.css and client.js: no network, no libraries.
// Cost: without --flow/--metrics it runs flow.ts (about 40 CPU-s: ticks the engine on two fixtures) and metrics.ts (about
// 20 CPU-s) one after the other; with both flags it is instant. Tooling only: reads exports, never touches game code.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAB_PARTS, UNITS } from './arch-units';
import type { UnitId } from './arch-units';
import { LAB_PROPOSED_OWNERS, PROPOSED_OWNERS, STAGES, STATUS_LABEL, DECISIONS, linkStatus } from './arch-review';
import type { LinkStatus } from './arch-review';
import { meaningOf } from './arch-glossary';
import { MECHANISMS, QUANTITIES } from './arch-mechanisms';
import { GROUPINGS, scoreGrouping } from './arch-lab-parts';
import { TARGETS } from '../../balance/targets';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const ASSETS = join(HERE, 'archdash-assets');
const argv = process.argv.slice(2);
const arg = (n: string): string | undefined => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };

interface FlowJson {
  generatedFrom: { fixtures: string[]; days: number };
  units: unknown[];
  plannedMoves: { what: string; paths: string[]; from: string; to: string; decided: string; note?: string }[];
  actors: { key: string; unit: string; part?: string; reads: string[]; writes: string[] }[];
  paths: Record<string, { writers: string[]; readers: string[]; writerUnits: string[]; readerUnits: string[]; basic: boolean }>;
  crossWrites: { path: string; units: string[]; writers: string[] }[];
  flows: { from: string; to: string; paths: string[] }[];
  labCrossWrites: { path: string; parts: string[]; writers: string[] }[];
  labFlows: { from: string; to: string; paths: string[] }[];
}
interface MetricsJson {
  metrics: { id: string; label: string; value: number; baseline: number; lowerIsBetter: boolean }[];
  topFunctions: { file: string; line: number; name: string; cc: number; lines: number }[];
  hotspots: { file: string; commits: number; cx: number; lines: number; maxFn: number }[];
  folders: { id: string; files: number }[];
  folderEdges: { from: string; to: string; imports: number }[];
  mutualPairs: [string, string][];
}

/** Run a script of this repo that writes a JSON export (flow.ts / metrics.ts --json F). Its exit code is not the export's validity. */
function runExport(script: string, file: string): void {
  console.log(`archdash: running ${script} (writes ${file})`);
  const r = spawnSync(process.execPath, ['--import', 'tsx', join('scripts/v2', script), '--json', file], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'] });
  if (!existsSync(file)) { console.error(`archdash: ${script} wrote no export (exit ${r.status})`); process.exit(1); }
}

/** Lucide icon bodies (the SVG child elements as markup), taken from node_modules at build time. */
function loadIcons(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) {
    let src = readFileSync(join(ROOT, 'node_modules/lucide-react/dist/esm/icons', `${n}.mjs`), 'utf8');
    const alias = /export \{ default \} from '\.\/([\w-]+)\.mjs'/.exec(src); // renamed icons re-export the new name
    if (alias) src = readFileSync(join(ROOT, 'node_modules/lucide-react/dist/esm/icons', `${alias[1]}.mjs`), 'utf8');
    const at = src.indexOf('node: [');
    if (at < 0) throw new Error(`lucide icon ${n}: iconNode not found`);
    let depth = 0, end = at + 6; // the array literal is bracket-balanced; strings hold no brackets
    for (let i = at + 6; i < src.length; i++) { if (src[i] === '[') depth++; else if (src[i] === ']' && --depth === 0) { end = i + 1; break; } }
    const nodes = new Function(`return ${src.slice(at + 6, end)}`)() as [string, Record<string, string>][];
    out[n] = nodes.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  }
  return out;
}

const UNIT_ICON: Record<string, string> = {
  lab: 'flask-conical', productMarket: 'shopping-cart', computeMarket: 'cpu', financeMarket: 'landmark', labourMarket: 'users',
  rivalLabs: 'swords', usgov: 'flag', chinagov: 'building-2', public: 'megaphone', economy: 'factory', wiring: 'clock',
};
const PART_ICON: Record<string, string> = {
  people: 'users', research: 'microscope', models: 'brain', products: 'package', safety: 'shield-check', security: 'lock', compute: 'server', finance: 'wallet', outreach: 'handshake',
};
const OTHER_ICONS = ['maximize-2', 'arrow-left', 'circle-check', 'circle-help', 'eye', 'x', 'table', 'network', 'heart-pulse', 'route', 'circle-dot', 'circle-dashed', 'equal', 'arrow-up', 'arrow-down', 'arrow-right', 'external-link', 'check', 'triangle-alert', 'git-compare', 'chevron-right', 'list', 'sliders-horizontal', 'target', 'cog', 'layers', 'boxes'];
// Plain names of the shared numbers (the glossary holds sentences, the strip needs a short name).
const SHARED_NAME: Record<string, string> = {
  'player.finance.{}': 'Finance working state', 'player.finance.tranches': 'Promised payments', 'player.finance.valuation': 'Your valuation',
  'capital.{}.playerTakenQ': 'Money raised this quarter', 'rivals.[].finance': "Rivals' money", 'market.{}.labOrders': 'Chip order book',
  'china.lab.npc': "China lab's moving state", 'player.deployments.[]': 'Live products', 'world.techs.{}': 'World technologies', 'capital.sofr': 'Interest rate',
  // inside your lab
  'commitments.[]': 'Public commitments', 'player.teams.[]': 'Teams', 'player.cloud.[]': 'Cloud contracts', 'player.finance.ledger': 'Payment ledger',
  'player.build.nextId': 'Build job numbers', 'player.build.queue': 'Build queue', 'player.models.evals': 'Model evals', 'player.models.evalSpent': 'Eval spending', 'player.safety.disagreements': 'Safety disagreements',
};

/** Order the folders so imports mostly go from later rows to earlier columns (few above the diagonal): hill climbing by moving one folder. */
function orderFolders(ids: string[], imp: (a: string, b: string) => number): string[] {
  const above = (o: string[]): number => { let s = 0; for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) s += imp(o[i], o[j]); return s; };
  let best = [...ids].sort((a, b) => {
    const net = (x: string) => ids.reduce((s, y) => s + imp(x, y) - imp(y, x), 0);
    return net(a) - net(b) || a.localeCompare(b);
  });
  let cur = above(best);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < best.length; i++) {
      for (let j = 0; j < best.length; j++) {
        if (i === j) continue;
        const o = [...best]; const [x] = o.splice(i, 1); o.splice(j, 0, x);
        const s = above(o);
        if (s < cur) { best = o; cur = s; improved = true; }
      }
    }
  }
  return best;
}

/** The Mechanisms tab: the lab's mechanisms and quantities, the plain target statements they name, and each candidate grouping with its score. */
function buildMech() {
  const used = new Set(QUANTITIES.flatMap((q) => q.targets));
  return {
    quantities: QUANTITIES.map((q) => ({ id: q.id, label: q.label, unit: q.unit, kind: q.kind, outside: q.outside ?? null, targets: q.targets })),
    mechanisms: MECHANISMS.map((m) => ({ id: m.id, label: m.label, what: m.what, inputs: m.inputs, outputs: m.outputs, cadence: m.cadence, spec: m.spec, code: m.code, note: m.note ?? null })),
    targets: Object.fromEntries(TARGETS.filter((t) => used.has(t.id)).map((t) => [t.id, t.statement])),
    groupings: GROUPINGS.map((g) => ({ id: g.id, label: g.label, idea: g.idea, parts: g.parts, score: scoreGrouping(g) })),
  };
}

function buildData(flow: FlowJson, met: MetricsJson) {
  const unitIds = new Set(UNITS.filter((u) => u.kind !== 'wiring').map((u) => u.id));
  const actorsBy = (path: string, unit: string, side: 'reads' | 'writes') => flow.actors.filter((a) => a.unit === unit && a[side].includes(path)).map((a) => a.key).sort();
  let unclassified = 0;
  const links = [] as {
    id: number; path: string; from: UnitId; to: UnitId; status: LinkStatus; decision: string | null; note: string | null; meaning: string | null; changedBy: string | null; writers: string[]; readers: string[];
  }[];
  for (const f of flow.flows) {
    if (!unitIds.has(f.from as UnitId) || !unitIds.has(f.to as UnitId)) continue; // wiring is not a unit
    for (const path of f.paths) {
      const rule = linkStatus(path, f.to as UnitId);
      if (!rule) unclassified++;
      const g = meaningOf(path);
      links.push({
        id: links.length, path, from: f.from as UnitId, to: f.to as UnitId, status: rule?.status ?? 'check', decision: rule?.decision ?? null,
        note: rule?.note ?? (rule ? null : 'not classified yet'), meaning: g?.meaning ?? null, changedBy: g?.changedBy ?? null,
        writers: actorsBy(path, f.from, 'writes'), readers: actorsBy(path, f.to, 'reads'),
      });
    }
  }
  const shared = [...flow.crossWrites.map((c) => ({ path: c.path, units: c.units, writers: c.writers }))];
  for (const p of PROPOSED_OWNERS) {
    if (shared.some((s) => s.path === p.path)) continue;
    const info = flow.paths[p.path];
    shared.push({ path: p.path, units: info?.writerUnits ?? [], writers: info?.writers ?? [] });
  }
  // Second level: links between the parts of your lab, and between a part and each outside unit (both directions).
  const partIds = new Set<string>(LAB_PARTS.map((p) => p.id));
  const actorsOfEnd = (path: string, end: string, side: 'reads' | 'writes') => flow.actors.filter((a) => (partIds.has(end) ? a.part === end : a.unit === end) && a[side].includes(path)).map((a) => a.key).sort();
  const labLinks = [] as (Omit<(typeof links)[number], 'status'> & { status: LinkStatus | 'none' })[];
  for (const f of flow.labFlows) {
    const fromPart = partIds.has(f.from), toPart = partIds.has(f.to);
    for (const path of f.paths) {
      // Inside the lab there is no review yet; links with an outside unit inherit the unit-level status.
      const rule = fromPart && toPart ? undefined : fromPart ? linkStatus(path, f.to as UnitId) : linkStatus(path, 'lab');
      const g = meaningOf(path);
      labLinks.push({
        id: labLinks.length, path, from: f.from as UnitId, to: f.to as UnitId, status: fromPart && toPart ? 'none' : rule?.status ?? 'check', decision: rule?.decision ?? null,
        note: rule?.note ?? (!(fromPart && toPart) && !rule ? 'not classified yet' : null), meaning: g?.meaning ?? null, changedBy: g?.changedBy ?? null,
        writers: actorsOfEnd(path, f.from, 'writes'), readers: actorsOfEnd(path, f.to, 'reads'),
      });
    }
  }
  const labShared = LAB_PROPOSED_OWNERS.map((o) => {
    const c = flow.labCrossWrites.find((x) => x.path === o.path);
    const writers = c?.writers ?? flow.actors.filter((a) => a.unit === 'lab' && a.writes.includes(o.path)).map((a) => a.key);
    const parts = c?.parts ?? [...new Set(flow.actors.filter((a) => a.unit === 'lab' && a.writes.includes(o.path)).map((a) => a.part ?? ''))].filter(Boolean);
    return { path: o.path, name: SHARED_NAME[o.path] ?? o.path, writerUnits: parts, writers, owner: o.owner, how: o.how, meaning: meaningOf(o.path)?.meaning ?? null, inCrossWrites: !!c };
  });
  for (const c of flow.labCrossWrites) if (!labShared.some((x) => x.path === c.path)) labShared.push({ path: c.path, name: SHARED_NAME[c.path] ?? c.path, writerUnits: c.parts, writers: c.writers, owner: null as never, how: null as never, meaning: meaningOf(c.path)?.meaning ?? null, inCrossWrites: true });
  const sharedCards = shared.map((s) => {
    const o = PROPOSED_OWNERS.find((p) => p.path === s.path);
    return { path: s.path, name: SHARED_NAME[s.path] ?? s.path, writerUnits: s.units, writers: s.writers, owner: o?.owner ?? null, how: o?.how ?? null, meaning: meaningOf(s.path)?.meaning ?? null, inCrossWrites: flow.crossWrites.some((c) => c.path === s.path) };
  });
  // Folder matrix.
  const imports = new Map<string, number>();
  for (const e of met.folderEdges) imports.set(`${e.from}>${e.to}`, e.imports);
  const imp = (a: string, b: string): number => imports.get(`${a}>${b}`) ?? 0;
  const order = orderFolders(met.folders.map((f) => f.id), imp);
  const matrix = {
    order, files: Object.fromEntries(met.folders.map((f) => [f.id, f.files])),
    cells: order.map((a) => order.map((b) => imp(a, b))),
    mutual: order.map((a) => order.map((b) => met.mutualPairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)))),
  };
  const hotspots = [...met.hotspots].sort((a, b) => b.commits * b.cx - a.commits * a.cx).slice(0, 15).map((h) => {
    const fn = met.topFunctions.filter((t) => t.file === h.file).sort((a, b) => b.cc - a.cc)[0];
    return { ...h, score: h.commits * h.cx, worstFn: fn && fn.cc === h.maxFn ? fn.name : null };
  });
  const icons = loadIcons([...new Set([...Object.values(UNIT_ICON), ...Object.values(PART_ICON), ...OTHER_ICONS])]);
  const data = {
    generated: new Date().toISOString().slice(0, 16).replace('T', ' '),
    basis: `${flow.generatedFrom.fixtures.join(' + ')}, ${flow.generatedFrom.days} days each`,
    units: UNITS.map((u) => ({ id: u.id, label: u.label, kind: u.kind, note: u.note ?? null, icon: UNIT_ICON[u.id] })),
    plannedMoves: flow.plannedMoves,
    labParts: LAB_PARTS.map((p) => ({ ...p, kind: 'part', icon: PART_ICON[p.id] })),
    labLinks, labShared,
    links, shared: sharedCards,
    statusLabel: STATUS_LABEL,
    decisions: DECISIONS,
    metrics: met.metrics, functions: met.topFunctions.slice(0, 15), hotspots, matrix, mutualPairs: met.mutualPairs.length,
    stages: STAGES,
    mech: buildMech(),
    icons,
  };
  return { data, unclassified };
}

function main(): void {
  let flowFile = arg('--flow'); let metFile = arg('--metrics');
  const tmp = !flowFile || !metFile ? mkdtempSync(join(tmpdir(), 'archdash-')) : '';
  if (!flowFile) { flowFile = join(tmp, 'flow.json'); runExport('flow.ts', flowFile); }
  if (!metFile) { metFile = join(tmp, 'metrics.json'); runExport('metrics.ts', metFile); }
  const flow = JSON.parse(readFileSync(flowFile, 'utf8')) as FlowJson;
  const met = JSON.parse(readFileSync(metFile, 'utf8')) as MetricsJson;
  const { data, unclassified } = buildData(flow, met);
  const out = resolve(ROOT, arg('--out') ?? 'design/arch/dash/index.html');
  // The data sits in a JSON <script> block: escape '<' so no string can close the tag (JSON.parse reads it back).
  const json = JSON.stringify(data).split('<').join('\\u003c');
  const html = readFileSync(join(ASSETS, 'template.html'), 'utf8')
    .replace('/*__CSS__*/', () => readFileSync(join(ASSETS, 'style.css'), 'utf8'))
    .replace('/*__JS__*/', () => ['client.js', 'mech.js', 'boot.js'].map((f) => readFileSync(join(ASSETS, f), 'utf8')).join('\n').replace(/<\/script/gi, '<\\/script'))
    .replace('/*__DATA__*/', () => json);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`arch:dash: ${out} (${data.links.length} links, ${data.shared.length} shared numbers, ${data.labLinks.length} lab links, ${data.labShared.length} lab shared numbers, ${data.decisions.length} decisions${unclassified ? `, ${unclassified} links not classified` : ''})`);
}

main();
