// Ratcheting code-metrics guard. Measures import cycles, layer violations, per-function cyclomatic complexity and
// type-escape counts over src/**/*.{ts,tsx}, compares them with the committed scripts/v2/metrics-baseline.json, and
// FAILs only when something got WORSE than the baseline. Existing debt is never demanded fixed; the baseline only shrinks.
//   npx tsx scripts/v2/metrics.ts              check (never writes files)
//   npx tsx scripts/v2/metrics.ts --write      regenerate the baseline from the current code (lock in improvements)
//   npx tsx scripts/v2/metrics.ts --hotspots   informational: git commits per file x summed (cc-1), top 15
//   npx tsx scripts/v2/metrics.ts --json F     also write the dashboard export to file F (combines with the modes above)
//   npx tsx scripts/v2/metrics.ts --self-test  constructed in-memory cases, no repo files read
// Parser: rolldown/utils (oxc). rolldown is a transitive dependency of vite 8, so there is no new dependency.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync } from 'rolldown/utils';

export interface Src { path: string; code: string }
interface N { type: string; start: number; end: number; [k: string]: unknown }
interface Edge { from: string; to: string; typeOnly: boolean }
interface Fn { key: string; file: string; name: string; line: number; cc: number; lines: number }
interface Escapes { asUnknownAs: number; any: number; nonNull: number; tsDirectives: number }
export interface Baseline {
  _note?: string;
  layers: { violations: string[] };
  cycles: { cycleFiles: number; mutualPairs: string[] };
  complexity: { limit: number; functions: Record<string, number> };
  escapes: Escapes;
}
export interface Metrics {
  files: number;
  layerViolations: string[];
  cycleFiles: number;
  cycleGroups: string[][];
  mutualPairs: Record<string, { ab: string; ba: string }>;
  /** Runtime file-to-file imports between engine/v2 top-level folders, "a>b" -> count (both directions listed). */
  folderEdgeCounts: Record<string, number>;
  /** Files per engine/v2 top-level folder. */
  folderFiles: Record<string, number>;
  fns: Fn[];
  escapes: Escapes;
}
export interface Result { name: string; ok: boolean; summary: string; details: string[]; improved: string[] }

export const LIMIT = 15;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const BASELINE_PATH = path.join(HERE, 'metrics-baseline.json');
const FN_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const BRANCH = new Set(['IfStatement', 'ConditionalExpression', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'CatchClause', 'LogicalExpression']);

const asNode = (v: unknown): N | undefined => (v && typeof v === 'object' && typeof (v as N).type === 'string' ? (v as N) : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const unwrap = (n: N | undefined): N | undefined => (n && n.type === 'ParenthesizedExpression' ? unwrap(asNode(n.expression)) : n);

// ---- per-file analysis -------------------------------------------------------------------------------------------
interface FileInfo { imports: { spec: string; typeOnly: boolean }[]; fns: Fn[]; escapes: Escapes }

export function analyzeFile(src: Src): FileInfo {
  const { program, comments } = parseSync(src.path, src.code) as unknown as { program: N; comments: { value: string }[] };
  const nl: number[] = [];
  for (let i = 0; i < src.code.length; i++) if (src.code.charCodeAt(i) === 10) nl.push(i);
  const lineOf = (off: number): number => { let lo = 0, hi = nl.length; while (lo < hi) { const m = (lo + hi) >> 1; if (nl[m] < off) lo = m + 1; else hi = m; } return lo + 1; };
  const imports: FileInfo['imports'] = [];
  const raw: Omit<Fn, 'key'>[] = [];
  const escapes: Escapes = { asUnknownAs: 0, any: 0, nonNull: 0, tsDirectives: 0 };
  for (const c of comments ?? []) if (/@ts-(ignore|expect-error|nocheck)/.test(c.value)) escapes.tsDirectives++;

  const declTypeOnly = (n: N, kindKey: 'importKind' | 'exportKind'): boolean => {
    if (n[kindKey] === 'type') return true;
    const specs = (n.specifiers as N[] | undefined) ?? [];
    return specs.length > 0 && specs.every((s) => s.importKind === 'type' || s.exportKind === 'type');
  };

  const visit = (node: N, cur: { cc: number } | null, hint: string | undefined): void => {
    const t = node.type;
    let me = cur;
    if (FN_TYPES.has(t)) {
      const rec = { file: src.path, name: str(asNode(node.id)?.name) || hint || '<anon>', line: lineOf(node.start), cc: 1, lines: lineOf(node.end) - lineOf(node.start) + 1 };
      raw.push(rec);
      me = rec;
    } else if (me) {
      if (BRANCH.has(t) || (t === 'SwitchCase' && node.test)) me.cc++;
    }
    if (t === 'ImportDeclaration' || ((t === 'ExportNamedDeclaration' || t === 'ExportAllDeclaration') && node.source)) {
      const spec = str(asNode(node.source)?.value);
      if (spec) imports.push({ spec, typeOnly: declTypeOnly(node, t === 'ImportDeclaration' ? 'importKind' : 'exportKind') });
    } else if (t === 'ImportExpression') {
      const spec = str(asNode(node.source)?.value);
      if (spec) imports.push({ spec, typeOnly: false });
    } else if (t === 'TSAsExpression') {
      const inner = unwrap(asNode(node.expression));
      if (inner?.type === 'TSAsExpression' && asNode(inner.typeAnnotation)?.type === 'TSUnknownKeyword') escapes.asUnknownAs++;
    } else if (t === 'TSAnyKeyword') escapes.any++;
    else if (t === 'TSNonNullExpression') escapes.nonNull++;

    for (const k in node) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = node[k];
      let h: string | undefined;
      if (t === 'VariableDeclarator' && k === 'init') h = str(asNode(node.id)?.name);
      else if ((t === 'Property' || t === 'MethodDefinition' || t === 'PropertyDefinition') && k === 'value') { const key = asNode(node.key); h = str(key?.name) ?? str(key?.value); }
      else if (t === 'CallExpression' && k === 'arguments') h = (hint ? hint + '>' : '') + 'cb';
      if (Array.isArray(v)) { for (const c of v) { const cn = asNode(c); if (cn) visit(cn, me, h); } }
      else { const vn = asNode(v); if (vn) visit(vn, me, h); }
    }
  };
  visit(program, null, undefined);

  const seen = new Map<string, number>();
  const fns: Fn[] = raw.map((r) => {
    const base = `${r.file}::${r.name}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...r, key: n === 1 ? base : `${base}#${n}` };
  });
  return { imports, fns, escapes };
}

// ---- graph, layers, cycles -------------------------------------------------------------------------------------------
function resolveSpec(from: string, spec: string, known: Set<string>): string | null {
  if (!spec.startsWith('.')) return null;
  const b = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  for (const c of [b, b + '.ts', b + '.tsx', b + '/index.ts', b + '/index.tsx']) if (known.has(c)) return c;
  return null;
}

export function sccs(nodes: string[], adj: Map<string, string[]>): string[][] {
  let i = 0;
  const idx = new Map<string, number>(), low = new Map<string, number>(), stack: string[] = [], on = new Set<string>(), out: string[][] = [];
  const go = (v: string): void => {
    idx.set(v, i); low.set(v, i); i++; stack.push(v); on.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!idx.has(w)) { go(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!));
    }
    if (low.get(v) === idx.get(v)) {
      const c: string[] = []; let w: string;
      do { w = stack.pop()!; on.delete(w); c.push(w); } while (w !== v);
      if (c.length > 1) out.push(c);
    }
  };
  for (const n of nodes) if (!idx.has(n)) go(n);
  return out;
}

const engineFolder = (f: string): string | null => { const p = f.split('/'); return p[0] === 'src' && p[1] === 'engine' && p[2] === 'v2' && p.length > 4 ? p[3] : null; };

export function computeMetrics(files: Src[]): Metrics {
  const known = new Set(files.map((f) => f.path));
  const infos = files.map((f) => ({ f, info: analyzeFile(f) }));
  const edges: Edge[] = [];
  for (const { f, info } of infos) for (const im of info.imports) { const to = resolveSpec(f.path, im.spec, known); if (to) edges.push({ from: f.path, to, typeOnly: im.typeOnly }); }

  const viol = new Set<string>();
  for (const e of edges) {
    const fromLow = e.from.startsWith('src/engine/') || e.from.startsWith('src/data/');
    if (fromLow && e.to.startsWith('src/ui/')) viol.add(`${e.from} -> ${e.to}`);
    if (!e.typeOnly && e.from.startsWith('src/data/') && e.to.startsWith('src/engine/')) viol.add(`${e.from} -> ${e.to}`);
  }

  const adj = new Map<string, string[]>();
  for (const e of edges) if (!e.typeOnly) { const a = adj.get(e.from) ?? []; a.push(e.to); adj.set(e.from, a); }
  const groups = sccs([...known].sort(), adj).sort((a, b) => b.length - a.length);

  const folderEdge = new Map<string, string>(); // "a>b" -> example edge
  const folderEdgeCounts: Record<string, number> = {};
  for (const e of edges) {
    if (e.typeOnly) continue;
    const a = engineFolder(e.from), b = engineFolder(e.to);
    if (a && b && a !== b) {
      folderEdgeCounts[`${a}>${b}`] = (folderEdgeCounts[`${a}>${b}`] ?? 0) + 1;
      if (!folderEdge.has(`${a}>${b}`)) folderEdge.set(`${a}>${b}`, `${e.from} -> ${e.to}`);
    }
  }
  const folderFiles: Record<string, number> = {};
  for (const f of known) { const d = engineFolder(f); if (d) folderFiles[d] = (folderFiles[d] ?? 0) + 1; }
  const mutualPairs: Metrics['mutualPairs'] = {};
  for (const [k, ab] of folderEdge) {
    const [a, b] = k.split('>');
    const ba = folderEdge.get(`${b}>${a}`);
    if (a < b && ba) mutualPairs[`${a}<->${b}`] = { ab, ba };
  }

  const escapes: Escapes = { asUnknownAs: 0, any: 0, nonNull: 0, tsDirectives: 0 };
  for (const { info } of infos) for (const k of Object.keys(escapes) as (keyof Escapes)[]) escapes[k] += info.escapes[k];
  return { files: files.length, layerViolations: [...viol].sort(), cycleFiles: groups.reduce((s, g) => s + g.length, 0), cycleGroups: groups, mutualPairs, folderEdgeCounts, folderFiles, fns: infos.flatMap((x) => x.info.fns), escapes };
}

// ---- baseline and ratchet ----------------------------------------------------------------------------------------------
export function makeBaseline(m: Metrics): Baseline {
  const functions: Record<string, number> = {};
  for (const f of [...m.fns].sort((a, b) => (a.key < b.key ? -1 : 1))) if (f.cc > LIMIT) functions[f.key] = f.cc;
  return {
    _note: 'Ratchet baseline for scripts/v2/metrics.ts: the debt that exists today. The check fails only when a metric gets worse than this. It should only ever get smaller; regenerate with `npm run metrics -- --write` after an improvement, never to excuse a regression.',
    layers: { violations: m.layerViolations },
    cycles: { cycleFiles: m.cycleFiles, mutualPairs: Object.keys(m.mutualPairs).sort() },
    complexity: { limit: LIMIT, functions },
    escapes: { ...m.escapes },
  };
}

const imp = (metric: string, o: number | string, n: number | string): string => `  improved: ${metric} ${o} -> ${n}; run npm run metrics -- --write to lock it in`;

export function checkAgainst(m: Metrics, b: Baseline): Result[] {
  const out: Result[] = [];

  const lay: Result = { name: 'layers', ok: true, summary: '', details: [], improved: [] };
  const baseV = new Set(b.layers.violations);
  const newV = m.layerViolations.filter((v) => !baseV.has(v));
  for (const v of newV) lay.details.push(`  new layer violation: ${v}`);
  lay.ok = newV.length === 0;
  lay.summary = `${m.layerViolations.length} violation(s), baseline ${baseV.size}`;
  if (lay.ok && m.layerViolations.length < baseV.size) lay.improved.push(imp('layer violations', baseV.size, m.layerViolations.length));
  out.push(lay);

  const cyc: Result = { name: 'cycles', ok: true, summary: '', details: [], improved: [] };
  const baseP = new Set(b.cycles.mutualPairs);
  const pairs = Object.keys(m.mutualPairs);
  if (m.cycleFiles > b.cycles.cycleFiles) { cyc.ok = false; cyc.details.push(`  cycleFiles ${b.cycles.cycleFiles} -> ${m.cycleFiles}`); }
  for (const p of pairs.filter((x) => !baseP.has(x))) {
    cyc.ok = false;
    const { ab, ba } = m.mutualPairs[p];
    cyc.details.push(`  new mutual folder pair ${p}: ${ab}  |  ${ba}`);
  }
  cyc.summary = `${m.cycleFiles} file(s) in ${m.cycleGroups.length} runtime cycle group(s) (baseline ${b.cycles.cycleFiles}), ${pairs.length} mutual engine/v2 folder pair(s) (baseline ${baseP.size})`;
  if (cyc.ok) {
    if (m.cycleFiles < b.cycles.cycleFiles) cyc.improved.push(imp('cycleFiles', b.cycles.cycleFiles, m.cycleFiles));
    if (pairs.length < baseP.size) cyc.improved.push(imp('mutualPairs', baseP.size, pairs.length));
  }
  out.push(cyc);

  const cx: Result = { name: 'complexity', ok: true, summary: '', details: [], improved: [] };
  const over = m.fns.filter((f) => f.cc > LIMIT);
  let better = 0;
  for (const f of over) {
    const bc = b.complexity.functions[f.key];
    if (bc === undefined || f.cc > bc) { cx.ok = false; cx.details.push(`  ${f.key} line ${f.line}: cc ${f.cc}, baseline ${bc ?? 'none (limit ' + LIMIT + ')'}`); }
    else if (f.cc < bc) better++;
  }
  const present = new Set(over.map((f) => f.key));
  const gone = Object.keys(b.complexity.functions).filter((k) => !present.has(k)).length;
  cx.summary = `${over.length} function(s) with cc > ${LIMIT}, baseline ${Object.keys(b.complexity.functions).length}`;
  if (cx.ok && (better || gone)) cx.improved.push(imp('functions over limit', `${Object.keys(b.complexity.functions).length}`, `${over.length} (${gone} fixed, ${better} reduced)`));
  out.push(cx);

  const esc: Result = { name: 'escapes', ok: true, summary: '', details: [], improved: [] };
  for (const k of Object.keys(m.escapes) as (keyof Escapes)[]) {
    if (m.escapes[k] > b.escapes[k]) { esc.ok = false; esc.details.push(`  ${k}: ${b.escapes[k]} -> ${m.escapes[k]}`); }
    else if (m.escapes[k] < b.escapes[k]) esc.improved.push(imp(k, b.escapes[k], m.escapes[k]));
  }
  if (!esc.ok) esc.improved.length = 0;
  esc.summary = (Object.keys(m.escapes) as (keyof Escapes)[]).map((k) => `${k} ${m.escapes[k]}/${b.escapes[k]}`).join(', ');
  out.push(esc);
  return out;
}

function printResults(rs: Result[]): void {
  for (const r of rs) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.summary}`);
    for (const d of r.details) console.log(d);
    for (const d of r.improved) console.log(d);
  }
}

function summary(m: Metrics): void {
  const ccs = m.fns.map((f) => f.cc);
  console.log('--- metrics summary ---');
  console.log(`  files ${m.files}; functions ${m.fns.length}; cc>10: ${ccs.filter((c) => c > 10).length}; cc>20: ${ccs.filter((c) => c > 20).length}; max ${Math.max(...ccs)}`);
  console.log(`  layer violations ${m.layerViolations.length}; runtime cycle files ${m.cycleFiles} in ${m.cycleGroups.length} group(s); mutual engine/v2 folder pairs ${Object.keys(m.mutualPairs).length}`);
  console.log(`  escapes: as unknown as ${m.escapes.asUnknownAs}, any ${m.escapes.any}, non-null ${m.escapes.nonNull}, ts directives ${m.escapes.tsDirectives}`);
  console.log('  top 10 most complex functions (cc, file:line, name):');
  for (const f of [...m.fns].sort((a, b) => b.cc - a.cc).slice(0, 10)) console.log(`    cc=${String(f.cc).padStart(3)}  ${f.file}:${f.line}  ${f.name}`);
}

// ---- IO ----------------------------------------------------------------------------------------------------------------
function loadSources(): Src[] {
  const out: Src[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push({ path: path.relative(ROOT, p).split(path.sep).join('/'), code: readFileSync(p, 'utf8') });
    }
  };
  walk(path.join(ROOT, 'src'));
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}

interface Hotspot { file: string; commits: number; cx: number; lines: number; maxFn: number }
function hotspotRows(m: Metrics, srcs: Src[]): Hotspot[] {
  const log = execFileSync('git', ['log', '--no-merges', '--name-only', '--format='], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  const commits = new Map<string, number>();
  for (const l of log.split('\n')) if (l.startsWith('src/')) commits.set(l, (commits.get(l) ?? 0) + 1);
  const cx = new Map<string, number>();
  for (const f of m.fns) cx.set(f.file, (cx.get(f.file) ?? 0) + f.cc - 1);
  const maxFn = new Map<string, number>();
  for (const f of m.fns) maxFn.set(f.file, Math.max(maxFn.get(f.file) ?? 0, f.cc));
  const lineCount = new Map(srcs.map((s) => [s.path, s.code.split('\n').length]));
  return [...cx].map(([f, c]) => ({ file: f, commits: commits.get(f) ?? 0, cx: c, lines: lineCount.get(f) ?? 0, maxFn: maxFn.get(f) ?? 0 }))
    .filter((r) => r.commits > 0).sort((a, b) => b.commits * b.cx - a.commits * a.cx).slice(0, 15);
}
function hotspots(m: Metrics, srcs: Src[]): void {
  console.log('--- hotspots (informational): commits x summed (cc-1) ---');
  for (const r of hotspotRows(m, srcs)) console.log(`  ${String(r.commits * r.cx).padStart(7)}  commits=${String(r.commits).padStart(3)} cx=${String(r.cx).padStart(4)}  ${r.file}`);
}

/** Dashboard export (--json F): the four checks with their baselines, top functions, hotspots and folder coupling. */
function exportJson(m: Metrics, srcs: Src[], file: string): void {
  const b = existsSync(BASELINE_PATH) ? (JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline) : null;
  const over = m.fns.filter((f) => f.cc > LIMIT).length;
  const e = m.escapes;
  const eb = b?.escapes;
  const row = (id: string, label: string, value: number, baseline: number | null) => ({ id, label, value, baseline, lowerIsBetter: true });
  const metrics = [
    row('cycleFiles', 'Files in runtime cycles', m.cycleFiles, b?.cycles.cycleFiles ?? null),
    row('mutualPairs', 'Mutual folder pairs', Object.keys(m.mutualPairs).length, b?.cycles.mutualPairs.length ?? null),
    row('overLimit', `Functions over complexity ${LIMIT}`, over, b ? Object.keys(b.complexity.functions).length : null),
    row('escapes', 'Type escapes', e.asUnknownAs + e.any + e.nonNull + e.tsDirectives, eb ? eb.asUnknownAs + eb.any + eb.nonNull + eb.tsDirectives : null),
    row('asUnknownAs', 'as unknown as', e.asUnknownAs, eb?.asUnknownAs ?? null),
    row('any', 'any', e.any, eb?.any ?? null),
    row('nonNull', 'Non-null assertions', e.nonNull, eb?.nonNull ?? null),
    row('tsDirectives', 'ts directives', e.tsDirectives, eb?.tsDirectives ?? null),
  ];
  const out = {
    metrics,
    topFunctions: [...m.fns].sort((x, y) => y.cc - x.cc).slice(0, 15).map((f) => ({ file: f.file, line: f.line, name: f.name, cc: f.cc, lines: f.lines })),
    hotspots: hotspotRows(m, srcs),
    folders: Object.entries(m.folderFiles).sort().map(([id, files]) => ({ id, files })),
    folderEdges: Object.entries(m.folderEdgeCounts).sort().map(([k, imports]) => ({ from: k.split('>')[0], to: k.split('>')[1], imports })),
    mutualPairs: Object.keys(m.mutualPairs).sort().map((k) => k.split('<->')),
  };
  writeFileSync(file, JSON.stringify(out));
  console.log(`wrote ${file}`);
}

// ---- self-test -------------------------------------------------------------------------------------------------------
function selfTest(): boolean {
  let bad = 0;
  const t = (name: string, ok: boolean): void => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} self-test ${name}`); };
  const s = (p: string, code: string): Src => ({ path: `src/${p}.ts`, code });
  const cyc = computeMetrics([s('a', "import { b } from './b'; export const a = b;"), s('b', "import { c } from './c'; export const b = c;"), s('c', "import { a } from './a'; export const c = a;")]);
  t('cycle a->b->c->a is one SCC of 3', cyc.cycleGroups.length === 1 && cyc.cycleFiles === 3);
  const noCyc = computeMetrics([s('a', "import { b } from './b'; export const a = b;"), s('b', "import { c } from './c'; export const b = c;"), s('c', "import type { a } from './a'; export type c = typeof a;")]);
  t('type-only back edge gives no SCC', noCyc.cycleGroups.length === 0);
  const fx = analyzeFile(s('f', 'export function f(x: number, y: number) { if (x && y) { return 2; } switch (x) { case 1: return 3; case 2: return 4; } const g = () => 1; return g(); }')).fns;
  t('cc = 1 + if + && + 2 cases = 5', fx.find((f) => f.name === 'f')?.cc === 5);
  t('nested arrow counted separately', fx.find((f) => f.name === 'g')?.cc === 1 && fx.length === 2);
  const base = makeBaseline(computeMetrics([s('a', 'export const a = 1 as unknown as string;')]));
  const worse = computeMetrics([s('a', 'export const a = 1 as unknown as string; export const b = 2 as unknown as string;')]);
  const better = computeMetrics([s('a', 'export const a = 1;')]);
  t('ratchet fails when a metric exceeds baseline', checkAgainst(worse, base).some((r) => r.name === 'escapes' && !r.ok));
  const rb = checkAgainst(better, base);
  t('ratchet passes and reports improvement when lower', rb.every((r) => r.ok) && rb.some((r) => r.improved.length > 0));
  const data = computeMetrics([{ path: 'src/data/d.ts', code: "import { r } from '../engine/r';" }, { path: 'src/engine/r.ts', code: 'export const r = 1;' }]);
  t('layer rule flags data -> engine runtime edge', data.layerViolations.length === 1);
  return bad === 0;
}

// ---- main --------------------------------------------------------------------------------------------------------------
function main(): void {
  const args = new Set(process.argv.slice(2));
  if (args.has('--self-test')) { process.exit(selfTest() ? 0 : 1); }
  const srcs = loadSources();
  const m = computeMetrics(srcs);
  const ji = process.argv.indexOf('--json');
  if (ji >= 0) exportJson(m, srcs, process.argv[ji + 1]);
  if (args.has('--hotspots')) { hotspots(m, srcs); return; }
  if (args.has('--write')) {
    writeFileSync(BASELINE_PATH, JSON.stringify(makeBaseline(m), null, 2) + '\n');
    console.log(`OK baseline written: ${path.relative(ROOT, BASELINE_PATH)}`);
    summary(m);
    return;
  }
  if (!existsSync(BASELINE_PATH)) { console.log('FAIL baseline missing: run npm run metrics -- --write'); process.exit(1); }
  const results = checkAgainst(m, JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline);
  printResults(results);
  summary(m);
  if (results.some((r) => !r.ok)) process.exit(1);
}

main();
