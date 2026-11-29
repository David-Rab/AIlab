'use strict';
// Architecture dashboard client: reads the inlined data block and draws three tabs. No libraries, no network.
const D = JSON.parse(document.getElementById('data').textContent);
const NS = 'http://www.w3.org/2000/svg';
const U = Object.fromEntries(D.units.map((u) => [u.id, u]));
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// ---------- small DOM helpers ----------
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  const plain = (x) => x && typeof x === 'object' && !(x instanceof Node) && !Array.isArray(x);
  if (typeof props === 'string') { e.className = props; if (plain(kids[0])) props = kids.shift(); else props = null; }
  if (props) for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}
function icon(name, size = 16, cls = '') {
  const s = sv('svg', { class: 'ic ' + cls, width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  s.innerHTML = D.icons[name];
  return s;
}
function iconG(name, size, x, y) {
  const g = sv('g', { class: 'ico', transform: `translate(${x - size / 2},${y - size / 2}) scale(${size / 24})`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  g.innerHTML = D.icons[name];
  return g;
}

// ---------- tooltips (L3) ----------
const TIPS = [];
const tipEl = document.getElementById('tip');
/** spec: string | { t: title, l: [lines], r: [[key, value]], raw: path } */
function tip(node, spec, focusable) {
  TIPS.push(typeof spec === 'string' ? { t: spec } : spec);
  node.setAttribute('data-tip', TIPS.length - 1);
  if (focusable) node.setAttribute('tabindex', '0');
  return node;
}
function showTip(node, x, y) {
  const s = TIPS[+node.getAttribute('data-tip')];
  tipEl.replaceChildren();
  if (s.t) tipEl.append(h('div', 't', s.t));
  for (const l of s.l || []) tipEl.append(h('div', 'l', l));
  if (s.r && s.r.length) { const g = h('div', 'r'); for (const [k, v] of s.r) g.append(h('span', '', k), h('span', '', v)); tipEl.append(g); }
  if (s.raw) tipEl.append(h('code', 'raw', s.raw));
  tipEl.hidden = false;
  const w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
  let px = x + 14, py = y + 16;
  if (px + w > innerWidth - 8) px = x - w - 14;
  if (py + hh > innerHeight - 8) py = y - hh - 12;
  tipEl.style.left = Math.max(8, px) + 'px'; tipEl.style.top = Math.max(8, py) + 'px';
}
const hideTip = () => { tipEl.hidden = true; };
document.addEventListener('mouseover', (e) => { const n = e.target.closest && e.target.closest('[data-tip]'); if (n) showTip(n, e.clientX, e.clientY); else hideTip(); });
document.addEventListener('mousemove', (e) => { const n = e.target.closest && e.target.closest('[data-tip]'); if (n) showTip(n, e.clientX, e.clientY); });
document.addEventListener('focusin', (e) => { const n = e.target.closest && e.target.closest('[data-tip]'); if (n) { const r = n.getBoundingClientRect(); showTip(n, r.left + 20, r.bottom - 6); } });
document.addEventListener('focusout', hideTip);

const TERMS = {
  'cross-unit': 'A number that one unit reads and a different unit writes.',
  'shared number': 'A number written by two or more units. Each should have one owner.',
  'unit': 'A part of the game you can understand and calibrate on its own.',
  'import cycle': 'Files that import each other in a loop: you cannot change one without the others.',
  'tangled folder pair': 'Two folders that import each other.',
  'complexity': 'How many branches a function has. Above 15 it is hard to read and test.',
  'type escape': 'A place where the code switches type checking off (any, as unknown as, !).',
  'hotspot': 'A file that changes often and is complex: where rework and bugs pile up.',
  'upward': 'An import from a lower-level folder up to a higher-level one. These make folders depend on each other both ways.',
  'lab': 'Your lab: the one actor you play. Everything it reads or writes is yours.',
  'part': 'A part of your lab (people, research, models...) that should be understandable on its own.',
  'market': 'A part of the world that makes offers and sets prices (products, chips, money, people).',
  'actor': 'A party that acts on its own: rival labs, governments, the public, the economy.',
};
function term(text, key) { return tip(h('span', 'term', text), TERMS[key || text] || text, true); }

// ---------- derived data ----------
const STATUS = {
  intended: { icon: 'circle-check', cls: 'intended' }, decide: { icon: 'circle-help', cls: 'decide' }, check: { icon: 'eye', cls: 'check' },
  none: { icon: 'circle-dashed', cls: 'none' },
};
const NONE_LABEL = 'Not reviewed';
const decById = Object.fromEntries(D.decisions.map((d) => [d.id, d]));
const MAIN_UNITS = D.units.filter((u) => u.kind !== 'wiring');
const PARTS = D.labParts;
const P = Object.fromEntries(PARTS.map((p) => [p.id, p]));
const ENT = { ...U, ...P }; // units and lab parts: everything a node, icon or panel row can name
const decNum = (id) => parseInt(id.slice(1));
const uniq = (a) => [...new Set(a)];

function short(l) {
  if (!l.meaning) return l.path;
  let s = l.meaning;
  for (const sep of [': ', ' (', '. ', '; ']) { const i = s.indexOf(sep); if (i > 8) s = s.slice(0, i); }
  s = s.replace(/\.$/, '');
  return s.length > 64 ? s.slice(0, 61).trimEnd() + '...' : s;
}
function actorName(k) { return k.startsWith('action:') ? 'action ' + k.slice(7) : k.replace(/^system:/, ''); }
function names(list) { const n = list.map(actorName); return n.length > 6 ? n.slice(0, 6).join(', ') + ` +${n.length - 6} more` : n.join(', ') || 'n/a'; }
function uname(id) { return ENT[id] ? ENT[id].label : id; }
const KIND_TEXT = { lab: 'Your lab: the one actor you play.', part: 'A part of your lab.', market: 'A market: makes offers and sets prices.', actor: 'An actor: acts on its own.', wiring: 'Wiring (clock, events, endings): not a unit.' };
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
function unitSpec(id) { const u = ENT[id]; return { t: u.label, l: [KIND_TEXT[u.kind] + (u.note ? ' ' + cap1(u.note) + '.' : '')].map((x) => x.replace(/\.\.$/, '.')), r: [] }; }
function unitIcon(id, size = 14) { const u = ENT[id]; return tip(h('span', 'uico k-' + (u ? u.kind : 'wiring'), icon(u ? u.icon : 'clock', size)), unitSpec(id)); }
function who(id) { return tip(h('span', 'who', unitIcon(id), uname(id)), unitSpec(id)); }

function linkTip(l) {
  const r = [['Changed by', l.changedBy || 'not described yet'], ['Written by', `${uname(l.from)}: ${names(l.writers)}`], ['Read by', `${uname(l.to)}: ${names(l.readers)}`]];
  if (l.note) r.push(['Note', l.note]);
  return { t: l.meaning || 'No plain meaning yet', r, raw: l.path };
}
function statusChip(l) {
  const s = STATUS[l.status];
  const label = l.status === 'none' ? NONE_LABEL : l.status === 'decide' ? `${D.statusLabel.decide}${l.decision ? ' ' + l.decision : ''}` : D.statusLabel[l.status];
  let spec;
  if (l.status === 'decide') { const d = decById[l.decision]; spec = { t: d ? `${d.id}: ${d.title}` : 'Needs your decision', l: d ? [d.suggestion] : [] }; }
  else if (l.status === 'check') spec = { t: 'Lead checks in S5', l: [l.note || 'The lead engineer reviews this link; no action for you.'] };
  else if (l.status === 'none') spec = { t: NONE_LABEL, l: ['Links between the parts of your lab have not been reviewed yet. No decision is open on them.'] };
  else spec = { t: 'Intended', l: ['This link is by design.'] };
  return tip(h('span', 'chip ' + s.cls, icon(s.icon, 13), label), spec, true);
}
function item(l, route) {
  const sub = h('div', 's', h('span', 'raw', l.path), statusChip(l));
  return tip(h('div', 'item', h('div', 'm', short(l)), route ? h('div', 'rt', who(l.from), icon('arrow-right', 12), who(l.to)) : null, sub), linkTip(l), true);
}
const statusRank = { decide: 0, check: 1, intended: 2, none: 3 };
const sortLinks = (ls) => [...ls].sort((a, b) => statusRank[a.status] - statusRank[b.status] || b.readers.length - a.readers.length || a.path.localeCompare(b.path));

// ---------- graph models: Units level and Lab level share every rule ----------
const VW = 1500;
const NODE_R = { lab: 46, market: 38, actor: 40, part: 36 };
const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const widthOf = (n, max) => 1.5 + 8.5 * (Math.sqrt(n) - 1) / Math.max(1e-6, Math.sqrt(max) - 1);

/** nodes: { id, kind, x, y, ly (label offset) }; links: the level's numbers. */
function makeModel(level, nodes, links, vh) {
  const edges = [];
  for (const l of links) {
    const key = l.from + '>' + l.to;
    let e = edges.find((x) => x.key === key);
    if (!e) { e = { key, from: l.from, to: l.to, links: [], decisions: [] }; edges.push(e); }
    e.links.push(l);
    if (l.decision && !e.decisions.includes(l.decision)) e.decisions.push(l.decision);
  }
  for (const e of edges) { e.n = e.links.length; e.decisions.sort((a, b) => decNum(a) - decNum(b)); }
  const nodeData = nodes.map((n) => ({ ...n, r: NODE_R[n.kind], ent: ENT[n.id] }));
  return { level, vh, nodes: nodeData, byId: Object.fromEntries(nodeData.map((n) => [n.id, n])), links, edges, nodeEls: {}, badgeEls: [], gE: null, gC: null, drawn: [] };
}
// Units level (positions as before).
const arcAt = (cx, cy, rx, ry, deg, up) => { const t = deg * Math.PI / 180; return { x: cx + rx * Math.sin(t), y: cy + (up ? -1 : 1) * ry * Math.cos(t) }; };
const arc = (deg, up) => arcAt(750, 272, 640, 190, deg, up);
const UPOS = {
  lab: { x: 750, y: 272 },
  productMarket: arc(-58, true), computeMarket: arc(-20, true), financeMarket: arc(20, true), labourMarket: arc(58, true),
  rivalLabs: arc(-64, false), usgov: arc(-32, false), chinagov: arc(0, false), public: arc(32, false), economy: arc(64, false),
};
const unitNode = (u, p) => ({ id: u.id, kind: u.kind, x: p.x, y: p.y, ly: u.kind === 'market' ? -(u.kind === 'lab' ? 62 : 50) : 62 });
const UNITS_M = makeModel('units', MAIN_UNITS.map((u) => unitNode(u, UPOS[u.id])), D.links, 580);

// Lab level: the nine parts in a boundary (heavy traffic next to each other), outside units around it on the side of their main partner.
const BOX = { x: 290, y: 150, w: 920, h: 365 };
const PART_GRID = [['people', 'research', 'models'], ['finance', 'outreach', 'products'], ['compute', 'security', 'safety']];
const COLX = [480, 750, 1020], ROWY = [228, 333, 438];
const partPos = {};
PART_GRID.forEach((row, ri) => row.forEach((id, ci) => { partPos[id] = { x: COLX[ci], y: ROWY[ri] }; }));
function labNodes() {
  const nodes = PARTS.map((p) => ({ id: p.id, kind: 'part', x: partPos[p.id].x, y: partPos[p.id].y, ly: 54 }));
  const outside = MAIN_UNITS.filter((u) => u.id !== 'lab');
  // Main partner: the x of the lab parts a unit shares most numbers with.
  const bx = (u) => {
    let sw = 0, sx = 0;
    for (const l of D.labLinks) { const o = l.from === u.id ? l.to : l.to === u.id ? l.from : null; if (o && partPos[o]) { sw++; sx += partPos[o].x; } }
    return sw ? sx / sw : 750;
  };
  const row = (list, y, ly) => {
    list.sort((a, b) => bx(a) - bx(b));
    const step = (VW - 260) / (list.length - 1 || 1);
    list.forEach((u, i) => nodes.push({ id: u.id, kind: u.kind, x: list.length === 1 ? 750 : 90 + i * step, y, ly }));
  };
  row(outside.filter((u) => u.kind === 'market'), 72, -50);
  row(outside.filter((u) => u.kind !== 'market'), 585, 62);
  return nodes;
}
const LAB_M = makeModel('lab', labNodes(), D.labLinks, 670);
const MODELS = { units: UNITS_M, lab: LAB_M };
let level = 'units';
let M = UNITS_M;

const incoming = (id) => M.links.filter((l) => l.to === id);
const outgoing = (id) => M.links.filter((l) => l.from === id);
const openDecideLinks = (id) => M.links.filter((l) => l.status === 'decide' && !(decById[l.decision] && decById[l.decision].answer) && (l.from === id || l.to === id));
const unitCrossing = uniq(D.links.map((l) => l.path)).length;
const labCrossing = uniq(D.labLinks.filter((l) => P[l.from] && P[l.to]).map((l) => l.path)).length;
const sharedCount = D.shared.filter((s) => s.inCrossWrites).length;
const labSharedCount = D.labShared.filter((s) => s.inCrossWrites).length;
const openDecisions = D.decisions.filter((d) => !d.answer);
const labSharedOf = (part) => D.labShared.filter((s) => s.inCrossWrites && s.writerUnits.includes(part));

// ---------- state ----------
let tab = 'units';
let sel = null; // { k: 'node'|'edge'|'dec'|'fn', id }
let showOutside = false; // Lab view, All filter: also draw the lines between parts and outside units
let filter = 'all'; // graph filter: all | decide | check (a selected decision with links forces decide)
const sections = {};
const levelEls = {};
const sameSel = (s) => sel && sel.k === s.k && sel.id === s.id;
function setSel(s) { sel = s && sameSel(s) ? null : s; refreshSel(); }
function clearSel() { sel = null; refreshSel(); }
function refreshSel() { renderPanel(); renderEdges(); applyFocus(); syncFilter(); document.querySelectorAll('.dec').forEach((d) => d.classList.toggle('sel', !!sel && sel.k === 'dec' && sel.id === d.dataset.id)); }
const decHasLinks = (id) => M.links.some((l) => l.decision === id);
const effMode = () => (sel && sel.k === 'dec' && decHasLinks(sel.id) ? 'decide' : filter);
function setLevel(lv) {
  if (lv === level) return;
  level = lv; M = MODELS[lv]; sel = null;
  for (const [k, el] of Object.entries(levelEls)) el.hidden = k !== lv;
  updateStats(); refreshSel(); hideTip();
}

// ---------- L0 strip ----------
function buildL0() {
  const l0 = document.getElementById('l0');
  const tabs = h('nav', 'tabs', { role: 'tablist' });
  [['units', 'Units', 'network', '1'], ['health', 'Code health', 'heart-pulse', '2'], ['plan', 'Plan', 'route', '3']].forEach(([id, label, ic, k]) => {
    const b = h('button', { role: 'tab', 'aria-selected': id === tab, 'data-tab': id }, icon(ic, 16), label, h('kbd', '', k));
    b.addEventListener('click', () => switchTab(id));
    tabs.append(b);
  });
  l0.append(h('h1', '', 'Architecture'), tabs, h('div', 'stats', { id: 'stats' }));
  updateStats();
}
function updateStats() {
  const stat = (val, label, tipSpec, sub) => tip(h('div', 'stat', h('b', '', val, sub ? h('small', '', ' of ' + sub) : null), h('span', '', label)), tipSpec, true);
  const open = stat(fmt(openDecisions.length), 'open decisions', { t: 'Open decisions', l: ['Questions waiting for your answer. They are listed under Decisions on the Units tab.'] }, fmt(D.decisions.length));
  const st = document.getElementById('stats');
  st.replaceChildren(...(level === 'lab' ? [
    stat(fmt(labCrossing), 'numbers crossing parts', { t: 'Numbers crossing parts', l: ['Distinct game numbers that one part of your lab writes and a different part reads.'] }),
    stat(fmt(labSharedCount), 'shared inside the lab', { t: 'Shared inside your lab', l: ['Numbers that more than one part of your lab writes. Each should have one owner (see Shared inside your lab).'] }),
    open,
  ] : [
    stat(fmt(unitCrossing), 'numbers crossing units', { t: 'Numbers crossing units', l: ['Distinct game numbers that one unit writes and a different unit reads. The wiring (clock, events) is not counted.'] }),
    stat(fmt(sharedCount), 'numbers written by 2+ units', { t: 'Shared numbers', l: ['Numbers that more than one unit writes. Each should have one owner (see Shared numbers).'] }),
    open,
  ]));
}
function switchTab(id) {
  tab = id;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === id));
  for (const [k, s] of Object.entries(sections)) s.hidden = k !== id;
  if (id !== 'units' && sel && sel.k !== 'fn') sel = null;
  if (id === 'units' && sel && sel.k === 'fn') sel = null;
  renderPanel(); applyFocus(); hideTip();
}

// ---------- graphs ----------
/** Edges to draw now. All: one line per pair. To decide / Lead checks: directed, only those links (a selected decision: only its links). */
function edgeSpecs() {
  const mode = effMode(), decId = sel && sel.k === 'dec' && decHasLinks(sel.id) ? sel.id : null;
  if (mode === 'all') {
    const m = new Map();
    for (const e of M.edges) {
      const key = pk(e.from, e.to);
      if (!m.has(key)) { const [a, b] = key.split('|'); m.set(key, { key, from: a, to: b, directed: false, links: [], ab: 0, ba: 0, decisions: [] }); }
      const p = m.get(key); p.links.push(...e.links);
      if (e.from === p.from) p.ab += e.n; else p.ba += e.n;
    }
    let all = [...m.values()].map((p) => ({ ...p, n: p.links.length }));
    // Lab view: lines to outside units only when asked for (toggle, or the part / unit / line selected).
    if (M.level === 'lab' && !showOutside) {
      const isPart = (id) => !!P[id];
      all = all.filter((p) => (isPart(p.from) && isPart(p.to)) || (sel && ((sel.k === 'node' && (p.from === sel.id || p.to === sel.id)) || (sel.k === 'edge' && sel.id === p.key))));
    }
    return all;
  }
  const st = mode === 'decide' ? 'decide' : 'check';
  const out = [];
  for (const e of M.edges) {
    const ls = e.links.filter((l) => l.status === st && (!decId || l.decision === decId));
    if (!ls.length) continue;
    out.push({ key: e.key, from: e.from, to: e.to, directed: true, links: ls, n: ls.length, decisions: uniq(ls.map((l) => l.decision).filter(Boolean)).sort((a, b) => decNum(a) - decNum(b)), style: st });
  }
  return out;
}
function edgeGeom(e, w) {
  const A = M.byId[e.from], B = M.byId[e.to];
  const dx = B.x - A.x, dy = B.y - A.y;
  const base0 = e.directed ? 0.2 : 0.07;
  const norm = (vx, vy) => { const l = Math.hypot(vx, vy) || 1; return { x: vx / l, y: vy / l }; };
  const ctl = (k) => ({ x: (A.x + B.x) / 2 - dy * k, y: (A.y + B.y) / 2 + dx * k });
  // Between two parts: bend more (inside the graph) when the line would pass behind a third part.
  const others = M.nodes.filter((n) => n !== A && n !== B && n.kind === 'part');
  const clear = (C) => { for (let t = 0.12; t < 0.9; t += 0.06) { const x = (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * C.x + t * t * B.x, y = (1 - t) * (1 - t) * A.y + 2 * (1 - t) * t * C.y + t * t * B.y; if (others.some((n) => Math.hypot(n.x - x, n.y - y) < n.r + 8)) return false; } return true; };
  let C = ctl(base0);
  if (A.kind === 'part' && B.kind === 'part') search: for (const mag of [base0, 0.16, 0.26]) for (const sgn of [1, -1]) { const c = ctl(mag * sgn); if (clear(c)) { C = c; break search; } }
  const sd = norm(C.x - A.x, C.y - A.y), ed = norm(B.x - C.x, B.y - C.y);
  const rA = A.r + 3, rB = B.r + (e.directed ? 4 : 3);
  const alen = e.directed ? 8 + w * 0.9 : 0, ahalf = 4 + w * 0.7;
  const S = { x: A.x + sd.x * rA, y: A.y + sd.y * rA };
  const tip_ = { x: B.x - ed.x * rB, y: B.y - ed.y * rB };
  const base = { x: tip_.x - ed.x * alen, y: tip_.y - ed.y * alen };
  const nx = -ed.y, ny = ed.x;
  return { S, C, base, d: `M${S.x.toFixed(1)},${S.y.toFixed(1)} Q${C.x.toFixed(1)},${C.y.toFixed(1)} ${base.x.toFixed(1)},${base.y.toFixed(1)}`,
    head: `${tip_.x.toFixed(1)},${tip_.y.toFixed(1)} ${(base.x + nx * ahalf).toFixed(1)},${(base.y + ny * ahalf).toFixed(1)} ${(base.x - nx * ahalf).toFixed(1)},${(base.y - ny * ahalf).toFixed(1)}` };
}
function renderEdges() {
  if (!M.gE) return;
  M.gE.replaceChildren(); M.gC.replaceChildren(); M.drawn = [];
  const specs = edgeSpecs();
  const max = Math.max(1, ...specs.map((e) => e.n));
  const placed = [];
  const bez = (g, t) => ({ x: (1 - t) * (1 - t) * g.S.x + 2 * (1 - t) * t * g.C.x + t * t * g.base.x, y: (1 - t) * (1 - t) * g.S.y + 2 * (1 - t) * t * g.C.y + t * t * g.base.y });
  // Things a decision chip must not sit on: node labels, the nodes' own badges, the lab boundary's title.
  const boxes = M.nodes.map((n) => ({ x: n.x, y: n.y + n.ly, w: n.ent.label.length * 8 + 8 }));
  for (const n of M.nodes) {
    if (openDecideLinks(n.id).length) boxes.push({ x: n.x + n.r + 4 + 45, y: n.y - n.r * 0.55, w: 90 });
    if (M.level === 'lab' && labSharedOf(n.id).length) boxes.push({ x: n.x - n.r - 4 - 28, y: n.y - n.r * 0.55, w: 56 });
  }
  if (M.level === 'lab') boxes.push({ x: BOX.x + 95, y: BOX.y + 24, w: 150 });
  const free = (pt, w) => !boxes.some((q) => Math.abs(q.x - pt.x) < (q.w + w) / 2 && Math.abs(q.y - pt.y) < 19) && !placed.some((q) => Math.abs(q.x - pt.x) < (q.w + w) / 2 + 3 && Math.abs(q.y - pt.y) < 21) && !M.nodes.some((n) => Math.hypot(n.x - pt.x, n.y - pt.y) < n.r + 18);
  for (const e of specs.sort((a, b) => b.n - a.n)) {
    const w = widthOf(e.n, max), g = edgeGeom(e, w);
    const warn = e.directed && e.style === 'decide';
    const grp = sv('g', { class: 'edge' + (warn ? ' warn' : '') + (e.directed && e.style === 'check' ? ' chk' : ''), 'data-key': e.key });
    if (warn) grp.append(sv('path', { class: 'under', d: g.d, 'stroke-width': (w + 2).toFixed(1) }));
    grp.append(sv('path', { class: 'line', d: g.d, 'stroke-width': w.toFixed(1) }));
    if (e.directed) grp.append(sv('polygon', { class: 'head', points: g.head }));
    grp.append(sv('path', { class: 'hit', d: g.d, 'stroke-width': Math.max(w, 14) }));
    if (!e.directed) {
      const cnt = (a, b, n) => (n ? `${uname(a)} → ${uname(b)}  ${fmt(n)}` : null);
      tip(grp, { t: `${uname(e.from)} and ${uname(e.to)}: ${fmt(e.n)} number${e.n === 1 ? '' : 's'}`, l: [cnt(e.from, e.to, e.ab), cnt(e.to, e.from, e.ba)].filter(Boolean) });
    } else {
      const top = [...e.links].sort((a, b) => b.readers.length - a.readers.length).slice(0, 4);
      tip(grp, { t: `${uname(e.from)} to ${uname(e.to)}: ${fmt(e.n)} number${e.n === 1 ? '' : 's'}`, l: [...top.map((l) => '• ' + short(l)), e.n > 4 ? `+ ${e.n - 4} more` : null, e.decisions.length ? `Needs your decision: ${e.decisions.join(', ')}` : null].filter(Boolean) });
    }
    grp.addEventListener('click', (ev) => { ev.stopPropagation(); setSel({ k: 'edge', id: e.key }); });
    M.gE.append(grp);
    const rec = { key: e.key, ends: [e.from, e.to], el: grp, chip: null };
    if (warn && e.decisions.length) {
      const txt = e.decisions.join(' '), cw = txt.length * 6.6 + 12;
      let at = bez(g, 0.5);
      for (const t of [0.5, 0.42, 0.58, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75]) { const pt = bez(g, t); if (free(pt, cw)) { at = pt; break; } }
      placed.push({ x: at.x, y: at.y, w: cw });
      const chip = sv('g', { class: 'chipbox', transform: `translate(${at.x.toFixed(1)},${at.y.toFixed(1)})` }, sv('rect', { x: -cw / 2, y: -9, width: cw, height: 18, rx: 9 }));
      const t = sv('text', { y: 4 }); t.textContent = txt; chip.append(t);
      tip(chip, { t: `Needs your decision: ${e.decisions.join(', ')}`, l: [e.decisions.map((d) => `${d}: ${decById[d].title}`).join('\n')] });
      chip.addEventListener('click', (ev) => { ev.stopPropagation(); setSel({ k: 'edge', id: e.key }); });
      M.gC.append(chip); rec.chip = chip;
    }
    M.drawn.push(rec);
  }
}
function shapeFor(n) {
  if (n.kind === 'lab') return [sv('circle', { class: 'ring', r: 46 }), sv('circle', { class: 'shape', r: 38 })];
  if (n.kind === 'part') return [sv('circle', { class: 'shape', r: 31 })];
  if (n.kind === 'market') return [sv('rect', { class: 'shape', x: -33, y: -33, width: 66, height: 66, rx: 15 })];
  const pts = [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(39 * Math.cos(a)).toFixed(1)},${(39 * Math.sin(a)).toFixed(1)}`; }).join(' ');
  return [sv('polygon', { class: 'shape', points: pts, 'stroke-linejoin': 'round' })];
}
function badge(model, x, y, text, spec, opts = {}) {
  const w = text.length * 6.3 + 16;
  const g = sv('g', { class: 'badge' + (opts.dashed ? ' dashed' : '') + (opts.onclick ? ' link' : ''), transform: `translate(${x},${y})` },
    sv('rect', { x: -w / 2, y: -9, width: w, height: 18, rx: 9 }), (() => { const t = sv('text', { y: 4 }); t.textContent = text; return t; })());
  tip(g, spec);
  if (opts.onclick) g.addEventListener('click', (ev) => { ev.stopPropagation(); opts.onclick(); });
  model.badgeEls.push({ g, unit: opts.unit });
  return g;
}
function buildGraph(model) {
  const prevM = M; M = model; // incoming/outgoing/openDecideLinks read the current model
  const svg = sv('svg', { viewBox: `0 0 ${VW} ${model.vh}`, role: 'img', 'aria-label': model.level === 'lab' ? 'The parts of your lab and the numbers flowing between them' : 'Units and the numbers flowing between them', preserveAspectRatio: 'xMidYMid meet' });
  svg.addEventListener('click', (ev) => { if (ev.target === svg || ev.target.classList.contains('bg')) clearSel(); });
  svg.append(sv('rect', { class: 'bg', x: 0, y: 0, width: VW, height: model.vh, fill: 'transparent' }));
  if (model.level === 'lab') {
    svg.append(sv('rect', { class: 'boundary', x: BOX.x, y: BOX.y, width: BOX.w, height: BOX.h, rx: 30 }));
    const t = sv('text', { class: 'blabel', x: BOX.x + 52, y: BOX.y + 29 }); t.textContent = 'Your lab';
    svg.append(iconG('flask-conical', 20, BOX.x + 30, BOX.y + 24), t);
  }
  const gN = sv('g'); model.gE = sv('g'); model.gC = sv('g');
  const planned = Object.fromEntries(D.plannedMoves.map((m) => [m.to, m]));
  for (const n of model.nodes) {
    const u = n.ent, up = n.ly < 0;
    const g = sv('g', { class: `node k-${n.kind}`, transform: `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`, 'data-id': n.id, tabindex: 0 });
    const shapes = shapeFor(n);
    if (n.id === 'labourMarket') shapes.forEach((s) => s.setAttribute('stroke-dasharray', '7 5'));
    g.append(...shapes, sv('circle', { class: 'sel-ring', r: n.kind === 'lab' ? 53 : n.kind === 'part' ? 38 : 46 }), iconG(u.icon, n.kind === 'part' ? 26 : 30, 0, 0));
    const lbl = sv('text', { class: 'lbl', y: n.ly }); lbl.textContent = u.label; g.append(lbl);
    const r = incoming(n.id), w = outgoing(n.id);
    const wUnits = uniq(w.map((l) => l.to)).length, rUnits = uniq(r.map((l) => l.from)).length;
    const what = model.level === 'lab' ? 'other' : 'unit';
    const spec = unitSpec(n.id);
    if (n.id === 'lab') spec.l.push('Double-click to open its nine parts.');
    tip(g, { ...spec, r: [['Reads', `${fmt(r.length)} numbers from ${rUnits} ${what}${rUnits === 1 && what === 'unit' ? '' : 's'}`], ['Shares', w.length ? `${fmt(w.length)} numbers with ${wUnits} ${what}${wUnits === 1 && what === 'unit' ? '' : 's'}` : 'no numbers read by others']] });
    // The lab node waits a moment for a second click: the panel opening on the first one would shift the graph under the pointer.
    let pending = 0;
    g.addEventListener('click', (ev) => { ev.stopPropagation(); if (n.id === 'lab' && model.level === 'units') { clearTimeout(pending); pending = setTimeout(() => setSel({ k: 'node', id: n.id }), 260); } else setSel({ k: 'node', id: n.id }); });
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') setSel({ k: 'node', id: n.id }); });
    if (n.id === 'lab') g.addEventListener('dblclick', (ev) => { ev.stopPropagation(); clearTimeout(pending); setLevel('lab'); });
    gN.append(g); model.nodeEls[n.id] = g;
    const open = openDecideLinks(n.id);
    if (open.length) {
      const ids = uniq(open.map((l) => l.decision)).sort((a, b) => decNum(a) - decNum(b));
      const txt = `${open.length} to decide`, bw = txt.length * 6.2 + 30;
      const bg = sv('g', { class: 'dbadge', transform: `translate(${(n.x + n.r + 4).toFixed(1)},${(n.y - n.r * 0.55).toFixed(1)})` }, sv('rect', { x: 0, y: -10, width: bw, height: 20, rx: 10 }));
      bg.append(iconG('circle-help', 13, 12, 0));
      const t = sv('text', { x: 22, y: 4 }); t.textContent = txt; bg.append(t);
      tip(bg, { t: `${open.length} number${open.length === 1 ? '' : 's'} to decide`, l: ['Open decisions: ' + ids.join(', ')] });
      bg.addEventListener('click', (ev) => { ev.stopPropagation(); setSel({ k: 'node', id: n.id }); });
      gN.append(bg); model.badgeEls.push({ g: bg, unit: n.id });
    }
    if (model.level === 'lab') {
      const sh = labSharedOf(n.id);
      if (sh.length) {
        const txt = `${sh.length} shared`, bw = txt.length * 6.3 + 16;
        gN.append(badge(model, n.x - n.r - 4 - bw / 2, n.y - n.r * 0.55, txt, { t: `${sh.length} number${sh.length === 1 ? '' : 's'} also written by another part`, l: sh.map((s) => '• ' + s.name) }, { unit: n.id, onclick: () => setSel({ k: 'node', id: n.id }) }));
      }
      continue;
    }
    const by = up ? n.y - 74 : n.y + 82;
    if (n.id === 'lab') gN.append(badge(model, n.x, by, `${PARTS.length} parts ⤢`, { t: 'Open your lab', l: ['Its nine parts and the numbers flowing between them.'] }, { onclick: () => setLevel('lab'), unit: n.id }));
    if (n.id === 'labourMarket') gN.append(badge(model, n.x, by, 'no system yet', { t: 'No system yet', l: [planned.labourMarket.note ? 'Hiring runs inside your lab today; ' + planned.labourMarket.note + '.' : ''] }, { dashed: true, unit: n.id }));
    if (n.id === 'computeMarket') gN.append(badge(model, n.x, by, 'power moving here', { t: 'Power is moving here', l: ['Chip power draw is decided to move from your lab to the compute market (not built yet).'] }, { unit: n.id }));
    if (w.length === 0 && n.id !== 'labourMarket') gN.append(badge(model, n.x, by, 'no outputs', { t: 'No outputs', l: ['Nothing reads this unit\'s numbers. See D11.'] }, { onclick: () => setSel({ k: 'dec', id: 'D11' }), unit: n.id }));
  }
  svg.append(model.gE, gN, model.gC);
  M = prevM;
  setTimeout(() => { if (M === model) { renderEdges(); applyFocus(); } }, 0);
  return svg;
}
function legendShape(kind) {
  const s = sv('svg', { width: 18, height: 18, viewBox: '-10 -10 20 20' });
  if (kind === 'lab') s.append(sv('circle', { r: 7, fill: 'none', stroke: 'var(--lab)', 'stroke-width': 2.5 }), sv('circle', { r: 9.4, fill: 'none', stroke: 'var(--lab)', 'stroke-width': 1 }));
  else if (kind === 'part') s.append(sv('circle', { r: 8, fill: 'none', stroke: 'var(--lab)', 'stroke-width': 2.5 }));
  else if (kind === 'market') s.append(sv('rect', { x: -7, y: -7, width: 14, height: 14, rx: 3, fill: 'none', stroke: 'var(--market)', 'stroke-width': 2.5 }));
  else s.append(sv('polygon', { points: [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(8 * Math.cos(a)).toFixed(1)},${(8 * Math.sin(a)).toFixed(1)}`; }).join(' '), fill: 'none', stroke: 'var(--actor)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  return s;
}
/** One graph card (legend, filter, graph/table switch, caption) for a model. */
function buildGraphCard(model) {
  const lab = model.level === 'lab';
  const legend = h('div', 'legend',
    lab ? h('span', '', legendShape('part'), term('Part of your lab', 'part')) : h('span', '', legendShape('lab'), term('Your lab', 'lab')),
    h('span', '', legendShape('market'), term('Market', 'market')), h('span', '', legendShape('actor'), term('Actor', 'actor')),
    tip(h('span', '', (() => { const s = sv('svg', { width: 34, height: 16, viewBox: '0 0 34 16' }); s.append(sv('path', { d: 'M1,11 L33,11', stroke: 'var(--edge)', 'stroke-width': 2 }), sv('path', { d: 'M1,4 L33,4', stroke: 'var(--edge)', 'stroke-width': 6 })); return s; })(), 'width = numbers'), { t: 'Line width', l: [`The more distinct numbers two ${lab ? 'parts' : 'units'} share (both directions), the wider the line.`] }, true),
    tip(h('span', '', h('span', 'chip decide', icon('circle-help', 13), 'N to decide'), 'open decisions'), { t: 'To decide', l: [`Numbers a ${lab ? 'part' : 'unit'} reads or writes whose link needs your answer.`] }, true));
  const filterSeg = h('div', 'seg flt', { role: 'group', 'aria-label': 'Graph filter' });
  [['all', 'All', 'network', lab ? 'All pairs, one line each.' : 'All unit pairs, one line each.'], ['decide', 'To decide', 'circle-help', 'Only links that need your decision, as arrows.'], ['check', 'Lead checks', 'eye', 'Only links the lead engineer checks later, as arrows.']].forEach(([id, label, ic, t]) => {
    const b = h('button', { 'aria-pressed': id === 'all', 'data-filter': id }, icon(ic, 14), label);
    tip(b, t);
    b.addEventListener('click', () => { if (sel && sel.k === 'dec') sel = null; filter = id; refreshSel(); });
    filterSeg.append(b);
  });
  if (lab) {
    const ob = h('button', { class: 'tgl', 'aria-pressed': 'false' }, icon('route', 14), 'Outside links');
    tip(ob, 'Also draw the lines between parts and outside units (always shown for a selected part or unit, and under To decide / Lead checks).');
    ob.addEventListener('click', () => { showOutside = !showOutside; ob.setAttribute('aria-pressed', showOutside); refreshSel(); });
    model.outsideBtn = ob;
  }
  const gbtn = h('button', { 'aria-pressed': 'true' }, icon('network', 14), 'Graph'), tbtn = h('button', { 'aria-pressed': 'false' }, icon('table', 14), 'Table');
  const graphBox = h('div', 'graph' + (lab ? ' lab' : '')); graphBox.append(buildGraph(model));
  const tableBox = buildTable(model); tableBox.hidden = true;
  const setView = (v) => { gbtn.setAttribute('aria-pressed', v === 'graph'); tbtn.setAttribute('aria-pressed', v === 'table'); graphBox.hidden = v !== 'graph'; tableBox.hidden = v !== 'table'; hideTip(); };
  gbtn.addEventListener('click', () => setView('graph')); tbtn.addEventListener('click', () => setView('table'));
  const title = lab
    ? h('nav', 'crumbs', { 'aria-label': 'Breadcrumb' }, (() => { const b = h('button', 'crumb', icon('arrow-left', 14), 'Units'); tip(b, 'Back to the units (Esc or Backspace)'); b.addEventListener('click', () => setLevel('units')); return b; })(), icon('chevron-right', 14), h('h2', '', 'Your lab'))
    : h('h2', '', term('Units', 'unit'));
  return h('div', 'card',
    h('div', 'toolbar', title, legend, h('div', 'seg', gbtn, tbtn)),
    h('div', 'toolbar', filterSeg, model.outsideBtn || null),
    h('p', 'cap', lab ? 'Line = numbers two parts of your lab share, or a part and an outside unit; width = how many. Outside units show their lines when you select one or switch on Outside links. Click a part or a line for the list.' : 'Line = numbers two units share; width = how many. Click a unit or a line for the list; double-click Your lab to open its parts.'), graphBox, tableBox);
}
function buildUnits() {
  const sec = h('section');
  levelEls.units = h('div', 'lvl', buildGraphCard(UNITS_M), buildShared(D.shared, 'Shared numbers', 'shared number', 'Written by several units today. Arrow points to the proposed single owner.'));
  levelEls.lab = h('div', 'lvl', buildGraphCard(LAB_M), buildShared(D.labShared, 'Shared inside your lab', null, 'Written by several parts of your lab today. Arrow points to the proposed single owner.'));
  levelEls.lab.hidden = true;
  sec.append(levelEls.units, levelEls.lab, buildDecisions());
  return sec;
}
function buildTable(model) {
  const rows = [...model.links].sort((a, b) => uname(a.from).localeCompare(uname(b.from)) || uname(a.to).localeCompare(uname(b.to)) || a.path.localeCompare(b.path));
  const t = h('table', '', h('thead', '', h('tr', '', ...['Number', 'From', 'To', 'Status'].map((c) => h('th', '', c)))));
  const tb = h('tbody');
  for (const l of rows) {
    const tr = h('tr', 'row', h('td', '', h('div', 'm', short(l)), h('div', 'raw', l.path)), h('td', '', who(l.from)), h('td', '', who(l.to)), h('td', '', statusChip(l)));
    tip(tr, linkTip(l));
    tr.addEventListener('click', () => { setSel({ k: 'edge', id: pk(l.from, l.to) }); });
    tb.append(tr);
  }
  t.append(tb);
  return h('div', 'tablebox', t);
}
function buildShared(list, title, termKey, caption) {
  const cards = h('div', 'cards');
  for (const s of list) {
    const writers = s.writerUnits;
    const flow = h('div', 'flow', ...writers.map((w) => tip(unitIcon(w, 14), uname(w) + ' writes it', true)), icon('arrow-right', 14),
      tip(h('span', 'own', s.owner ? unitIcon(s.owner, 14) : null, s.owner ? uname(s.owner) : 'no owner yet'), 'Proposed owner', true));
    const c = h('div', 'scard', h('div', 'nm', s.name), flow);
    tip(c, { t: s.name, l: [s.how || 'No proposal yet.'], r: [['Written by', writers.map(uname).join(', ') + (s.writers.length ? ' (' + names(s.writers) + ')' : '')], ['Proposed owner', s.owner ? uname(s.owner) : 'none']], raw: s.path }, true);
    cards.append(c);
  }
  return h('div', 'card', h('h2', '', termKey ? term(title, termKey) : title), h('p', 'cap', caption), cards);
}
function buildDecisions() {
  const row = h('div', 'decs');
  for (const d of D.decisions) {
    const done = !!d.answer;
    const open = () => { if (d.id === 'Q3') setLevel('lab'); else if (level === 'lab' && !D.labLinks.some((l) => l.decision === d.id)) setLevel('units'); setSel({ k: 'dec', id: d.id }); };
    const c = h('div', 'dec ' + (done ? 'done' : 'open'), { 'data-id': d.id, tabindex: 0 }, icon(done ? 'circle-check' : 'circle-help', 15), h('b', '', d.id), h('span', 'w', done ? 'answered' : d.title));
    tip(c, { t: `${d.id}: ${d.title}`, l: [done ? 'Answered ' + d.answeredOn : 'Open: waiting for you'] });
    c.addEventListener('click', open);
    c.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') open(); });
    row.append(c);
  }
  return h('div', 'card', h('h2', '', 'Decisions', h('span', 'cap', `${openDecisions.length} open of ${D.decisions.length}`)), row);
}

// ---------- focus (dimming) ----------
function syncFilter() { document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filter === effMode())); }
function applyFocus() {
  let nodeOn = null, edgeOn = null;
  if (sel && tab === 'units' && sel.k !== 'fn' && !(sel.k === 'dec' && !decHasLinks(sel.id))) {
    edgeOn = new Set(); nodeOn = new Set();
    if (sel.k === 'node') { nodeOn.add(sel.id); for (const d of M.drawn) if (d.ends.includes(sel.id)) { edgeOn.add(d.key); d.ends.forEach((x) => nodeOn.add(x)); } }
    else if (sel.k === 'edge') { const d = M.drawn.find((x) => x.key === sel.id); if (d) { edgeOn.add(d.key); d.ends.forEach((x) => nodeOn.add(x)); } }
    else if (sel.k === 'dec') { for (const d of M.drawn) { edgeOn.add(d.key); d.ends.forEach((x) => nodeOn.add(x)); } }
  }
  for (const d of M.drawn) {
    const dim = edgeOn && !edgeOn.has(d.key);
    d.el.classList.toggle('dim', !!dim);
    d.el.classList.toggle('sel', !!sel && sel.k === 'edge' && sel.id === d.key);
    if (d.chip) d.chip.classList.toggle('dim', !!dim);
  }
  for (const n of M.nodes) {
    M.nodeEls[n.id].classList.toggle('dim', !!nodeOn && !nodeOn.has(n.id));
    M.nodeEls[n.id].classList.toggle('sel', !!sel && sel.k === 'node' && sel.id === n.id);
  }
  for (const b of M.badgeEls) b.g.classList.toggle('dim', !!nodeOn && !nodeOn.has(b.unit));
}

// ---------- side panel (L2) ----------
function renderPanel() {
  const p = document.getElementById('panel');
  p.replaceChildren();
  if (!sel) { p.hidden = true; return; }
  p.hidden = false;
  const head = (iconEl, title, sub) => h('div', 'ph', iconEl, h('div', 'grow', h('h3', '', title), sub ? h('div', 'sub', sub) : null), (() => { const b = h('button', { class: 'xbtn', 'aria-label': 'Close' }, icon('x', 16)); b.addEventListener('click', clearSel); tip(b, 'Close (Esc)'); return b; })());
  const body = h('div', 'pb');
  const group = (title, id, ls) => h('div', 'grp', h('h4', '', unitIcon(id, 13), title, h('span', 'n', `${ls.length}`)), ...sortLinks(ls).map((l) => item(l)));
  if (sel.k === 'node') {
    const u = ENT[sel.id], r = incoming(u.id), w = outgoing(u.id), lab = level === 'lab';
    p.append(head(unitIcon(u.id, 18), u.label, `Reads ${fmt(r.length)} · shares ${fmt(w.length)}`));
    if (u.kind === 'part') body.append(h('p', 'cap pnote', cap1(u.note) + '.'));
    if (u.id === 'lab') { const b = h('button', 'btn openlab', icon('maximize-2', 14), 'Open lab'); tip(b, 'Show the nine parts of your lab (or double-click the node)'); b.addEventListener('click', () => setLevel('lab')); body.append(b); }
    body.append(h('div', 'sec', 'Reads'));
    const srcs = [...new Set(r.map((l) => l.from))].sort((a, b) => r.filter((l) => l.from === b).length - r.filter((l) => l.from === a).length);
    if (!srcs.length) body.append(h('p', 'cap', lab ? 'Reads nothing from other parts or units.' : 'Reads nothing from other units.'));
    for (const s of srcs) body.append(group(uname(s), s, r.filter((l) => l.from === s)));
    body.append(h('div', 'sec', 'Writes that others read'));
    const dst = [...new Set(w.map((l) => l.to))].sort((a, b) => w.filter((l) => l.to === b).length - w.filter((l) => l.to === a).length);
    if (!dst.length) body.append(h('p', 'cap', lab ? 'None: nothing outside this part reads its numbers.' : 'None: no other unit reads its numbers.'));
    for (const d of dst) body.append(group(uname(d), d, w.filter((l) => l.to === d)));
  } else if (sel.k === 'edge') {
    const pair = sel.id.includes('|'), [a, b] = sel.id.split(pair ? '|' : '>');
    const ls = pair ? M.links.filter((l) => pk(l.from, l.to) === sel.id) : M.links.filter((l) => l.from === a && l.to === b);
    const shown = !pair && effMode() !== 'all' ? ls.filter((l) => l.status === effMode()) : ls;
    p.append(head(h('span', 'who', unitIcon(a, 18), icon(pair ? 'git-compare' : 'arrow-right', 14), unitIcon(b, 18)), pair ? `${uname(a)} and ${uname(b)}` : `${uname(a)} to ${uname(b)}`, `${fmt(shown.length)} number${shown.length === 1 ? '' : 's'}${pair ? ', both directions' : ''}`));
    body.append(h('div', 'grp', ...sortLinks(shown).map((l) => item(l, pair))));
  } else if (sel.k === 'dec') {
    const d = decById[sel.id], ls = M.links.filter((l) => l.decision === d.id);
    p.append(head(icon(d.answer ? 'circle-check' : 'circle-help', 20), `${d.id}: ${d.title}`, d.answer ? 'Answered ' + d.answeredOn : 'Open'));
    body.append(h('div', 'q', h('h5', '', 'Question'), h('p', '', d.question)), h('div', 'q', h('h5', '', 'Suggestion'), h('p', '', d.suggestion)));
    if (d.answer) body.append(h('div', 'q', h('h5', '', 'Answer'), h('p', '', d.answer)));
    body.append(h('div', 'sec', ls.length ? `Numbers involved (${ls.length}), highlighted in the graph` : 'Numbers involved'));
    if (!ls.length) body.append(h('p', 'cap', 'A general question: no single number.'));
    body.append(h('div', 'grp', ...sortLinks(ls).map((l) => item(l, true))));
  } else if (sel.k === 'fn') {
    p.append(head(icon('list', 18), 'Most complex functions', 'Top 15 by complexity'));
    const t = h('table', '', h('thead', '', h('tr', '', ...['Function', 'Cx', 'Lines'].map((c) => h('th', '', c)))));
    const tb = h('tbody');
    for (const f of D.functions) {
      const tr = h('tr', '', h('td', '', h('div', 'm', f.name), h('div', 'raw', `${f.file.replace('src/engine/v2/', '')}:${f.line}`)), h('td', 'num', fmt(f.cc)), h('td', 'num', fmt(f.lines)));
      tip(tr, { t: f.name, r: [['Complexity', fmt(f.cc)], ['Lines', fmt(f.lines)]], raw: `${f.file}:${f.line}` });
      tb.append(tr);
    }
    t.append(tb); body.append(t);
  }
  p.append(body);
  p.scrollTop = 0;
}

// ---------- Code health tab ----------
const HEALTH = [
  ['cycleFiles', 'Files in import cycles', 'Files that import each other in a loop. Lower is better.', 'import cycle'],
  ['mutualPairs', 'Tangled folder pairs', 'Folder pairs that import each other. Lower is better.', 'tangled folder pair'],
  ['overLimit', 'Complex functions', 'Functions over the complexity limit of 15. Lower is better.', 'complexity'],
  ['escapes', 'Type escapes', 'Places where type checking is switched off. Lower is better.', 'type escape'],
];
function buildHealth() {
  const sec = h('section');
  const tiles = h('div', 'tiles');
  for (const [id, label, sentence, termKey] of HEALTH) {
    const m = D.metrics.find((x) => x.id === id);
    const delta = m.value - m.baseline;
    const state = delta === 0 ? 'at baseline' : delta < 0 === m.lowerIsBetter ? 'better' : 'worse';
    const chip = h('span', 'chip ' + (state === 'better' ? 'good' : state === 'worse' ? 'crit' : ''), icon(state === 'at baseline' ? 'equal' : delta < 0 ? 'arrow-down' : 'arrow-up', 13), state);
    tip(chip, { t: state === 'at baseline' ? 'At baseline' : state === 'better' ? 'Better than baseline' : 'Worse than baseline', l: ['The guard fails only when a number gets worse than its baseline.'] }, true);
    const t = h('div', 'tile', h('div', 'k', term(label, termKey)), h('div', 'v', fmt(m.value)), h('div', 'd', chip, h('span', '', `baseline ${fmt(m.baseline)}`, delta ? ` (${delta > 0 ? '+' : '−'}${fmt(Math.abs(delta))})` : '')));
    tip(t, { t: label, l: [sentence] }, true);
    tiles.append(t);
  }
  sec.append(tiles, h('div', 'two', buildMatrix(), buildHotspots()));
  return sec;
}
const BUCKETS = [[1, 2], [3, 5], [6, 11], [12, 24], [25, Infinity]];
const bucketOf = (v) => BUCKETS.findIndex(([a, b]) => v >= a && v <= b);
function buildMatrix() {
  const m = D.matrix, n = m.order.length, C = 34, L = 112, T = 92, R = 56;
  const W = L + n * C + R, H = T + n * C + 6;
  const svg = sv('svg', { class: 'mat', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Imports between engine folders', style: `width:100%;max-width:${W * 1.2}px;height:auto` });
  m.order.forEach((f, i) => {
    const cl = sv('text', { transform: `translate(${L + i * C + C / 2 + 3},${T - 6}) rotate(-50)` }); cl.textContent = f; svg.append(cl);
    const rl = sv('text', { x: L - 6, y: T + i * C + C / 2 + 4, 'text-anchor': 'end' }); rl.textContent = f; svg.append(rl);
  });
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = m.cells[i][j], x = L + j * C, y = T + i * C, a = m.order[i], b = m.order[j];
    const g = sv('g', { class: 'cell', transform: `translate(${x},${y})` });
    if (i === j) { g.append(sv('rect', { class: 'fill', x: 1.5, y: 1.5, width: C - 3, height: C - 3, rx: 3, fill: 'var(--grid)' })); svg.append(g); continue; }
    const bk = v > 0 ? bucketOf(v) : -1;
    const mutual = m.mutual[i][j];
    g.append(sv('rect', { class: 'fill', x: mutual ? 3.5 : 1.5, y: mutual ? 3.5 : 1.5, width: C - (mutual ? 7 : 3), height: C - (mutual ? 7 : 3), rx: 3, fill: bk >= 0 ? `var(--h${bk + 1})` : 'var(--wash)' }));
    if (mutual) g.append(sv('rect', { x: 0.75, y: 0.75, width: C - 1.5, height: C - 1.5, rx: 4, fill: 'none', stroke: 'var(--ink2)', 'stroke-width': 1.5 }));
    if (v > 0) { const t = sv('text', { class: 'cnt', x: C / 2, y: C / 2 + 4, 'text-anchor': 'middle', fill: `var(--on-h${bk + 1})`, style: `fill:var(--on-h${bk + 1})` }); t.textContent = v; g.append(t); }
    const back = m.cells[j][i];
    tip(g, { t: `${a} imports ${b} ${fmt(v)} time${v === 1 ? '' : 's'}`, l: [`${b} imports ${a} ${fmt(back)} time${back === 1 ? '' : 's'}`, mutual ? 'Both import each other: a tangled pair.' : i < j ? 'Above the diagonal: an upward import.' : ''].filter(Boolean) }, true);
    svg.append(g);
  }
  svg.append(sv('line', { x1: L, y1: T, x2: L + n * C, y2: T + n * C, stroke: 'var(--axis)', 'stroke-width': 1, 'pointer-events': 'none' }));
  const sw = (c) => { const s = sv('svg', { width: 14, height: 14 }); s.append(sv('rect', { width: 14, height: 14, rx: 3, fill: c })); return s; };
  const legend = h('div', 'legend', ...BUCKETS.map(([a, b], i) => h('span', '', sw(`var(--h${i + 1})`), b === Infinity ? `${a}+` : a === b ? `${a}` : `${a}–${b}`)),
    tip(h('span', '', (() => { const s = sv('svg', { width: 16, height: 16 }); s.append(sv('rect', { x: 1, y: 1, width: 14, height: 14, rx: 3, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5 }), sv('rect', { x: 4, y: 4, width: 8, height: 8, rx: 2, fill: 'var(--h3)' })); return s; })(), 'both import each other'), { t: 'Tangled pair', l: ['These two folders import each other, so neither stands alone.'] }, true));
  return h('div', 'card', h('div', 'toolbar', h('h2', '', 'Folder imports'), legend),
    h('p', 'cap', 'Row imports column; cells above the diagonal point ', term('upward'), '.'), h('div', { style: 'margin-top:6px' }, svg));
}
function buildHotspots() {
  const max = Math.max(...D.hotspots.map((x) => x.score));
  const rows = h('div', 'hot');
  for (const x of D.hotspots) {
    const short_ = x.file.replace('src/engine/v2/', '').replace('src/', '');
    const r = h('div', 'hrow', h('div', 'f', short_), h('div', '', h('div', 'bar', { style: `width:${(100 * x.score / max).toFixed(1)}%` })), h('div', 'val', fmt(x.score)));
    tip(r, { t: short_, r: [['Commits', fmt(x.commits)], ['Complexity', fmt(x.cx)], ['Lines', fmt(x.lines)], ['Worst function', x.worstFn ? `${x.worstFn} (${fmt(x.maxFn)})` : `complexity ${fmt(x.maxFn)}`]], l: ['Bar = commits × complexity.'] }, true);
    rows.append(r);
  }
  const fb = h('button', 'btn', icon('list', 14), 'Functions'); fb.addEventListener('click', () => setSel({ k: 'fn', id: 'top' })); tip(fb, 'Show the 15 most complex functions');
  return h('div', 'card', h('div', 'toolbar', h('h2', '', term('Hotspots', 'hotspot')), fb), h('p', 'cap', 'Top 15 files by commits × complexity.'), rows);
}

// ---------- Plan tab ----------
function buildPlan() {
  const sec = h('section');
  const ST = { done: ['circle-check', 'done'], active: ['circle-dot', 'active'], next: ['arrow-right', 'next'], later: ['circle-dashed', 'later'] };
  const plan = h('div', 'plan');
  D.stages.forEach((s, i) => {
    const [ic] = ST[s.status];
    const step = h('div', `step ${s.status}${i === 0 ? ' first' : ''}${i === D.stages.length - 1 ? ' last' : ''}${i > 0 && D.stages[i - 1].status === 'done' ? ' prevdone' : ''}`, { tabindex: 0 },
      h('div', 'trk', h('i', 'l'), h('i', 'r')), h('div', 'dot', icon(ic, 32)), h('div', 'sid', s.id), h('div', 'ttl', s.title), h('div', 'gv', s.gives),
      h('div', 'st', h('span', 'chip ' + (s.status === 'done' ? 'good' : ''), icon(ic, 13), s.status)));
    tip(step, { t: `${s.id}: ${s.title}`, l: [s.gives], r: [['Status', s.status]] });
    plan.append(step);
  });
  const link = h('a', { href: '../../ARCHITECTURE.md', target: '_blank', rel: 'noopener' }, 'ARCHITECTURE.md › Plan in stages', icon('external-link', 13));
  sec.append(h('div', 'card plan-card', h('div', 'toolbar', h('h2', '', 'Plan'), h('span', { style: 'margin-left:auto' }, link)), plan));
  return sec;
}

// ---------- boot ----------
buildL0();
const main = document.getElementById('main');
sections.units = buildUnits(); sections.health = buildHealth(); sections.plan = buildPlan();
for (const [k, s] of Object.entries(sections)) { s.hidden = k !== tab; main.append(s); }
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { if (!tipEl.hidden) hideTip(); if (sel) clearSel(); else if (level === 'lab' && tab === 'units') setLevel('units'); }
  else if (e.key === 'Backspace') { if (!sel && level === 'lab' && tab === 'units') { e.preventDefault(); setLevel('units'); } }
  else if (e.key === '1') switchTab('units'); else if (e.key === '2') switchTab('health'); else if (e.key === '3') switchTab('plan');
});
document.addEventListener('click', (e) => { if (!e.target.closest('.edge,.node,.chipbox,.badge,.dec,aside,.btn,.tablebox,.seg')) { if (sel && tab === 'units') clearSel(); } });
if (location.hash === '#lab') setLevel('lab');
applyFocus();
