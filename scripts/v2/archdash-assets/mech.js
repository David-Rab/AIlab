// ---------- Mechanisms tab ----------
// The lab's mechanisms as a causal model (scripts/v2/arch-mechanisms.ts) and three candidate ways to split the lab into parts
// (scripts/v2/arch-lab-parts.ts, scored there). Overview: the selected grouping's parts and the quantities crossing between
// them; click a part or a line for the list (panel); double-click a part for its causal diagram.
const MD = D.mech;
const MQ = Object.fromEntries(MD.quantities.map((q) => [q.id, q]));
const MM = Object.fromEntries(MD.mechanisms.map((m) => [m.id, m]));
const MLEVERS = MD.quantities.filter((q) => q.kind === 'choice').length;
const MOUT_UNITS = uniq(MD.quantities.filter((q) => q.outside).map((q) => q.outside));
const MNOTED = MD.mechanisms.filter((m) => m.note);
const PRODUCERS = {}, USERS = {}; // quantity id -> mechanism ids
for (const m of MD.mechanisms) {
  for (const q of m.outputs) (PRODUCERS[q] = PRODUCERS[q] || []).push(m.id);
  for (const q of m.inputs) (USERS[q] = USERS[q] || []).push(m.id);
}
const isInternal = (q) => MQ[q].kind !== 'choice' && !MQ[q].outside;
const isLever = (q) => MQ[q].kind === 'choice';
const mst = { g: 'A', sel: null /* { k: 'part'|'edge'|'unit'|'spec', id } */, drill: null, dsel: null, outside: false };
const VWM = 1500, VHM = 565, MBOX = { x: 290, y: 76, w: 920, h: 416 };
const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
const mlabel = (id) => (MM[id] ? MM[id].label : id);
const qlabel = (id) => MQ[id].label;
const listOf = (a, n = 4) => (a.length > n ? a.slice(0, n).join(', ') + ` +${a.length - n} more` : a.join(', '));

// ---------- per-grouping derived data ----------
const GI = {};
const gInfo = (gid) => GI[gid] || (GI[gid] = buildGInfo(gid));
function buildGInfo(gid) {
  const g = MD.groupings.find((x) => x.id === gid), sc = g.score;
  const partOf = {};
  for (const p of g.parts) for (const m of p.mechanisms) partOf[m] = p.id;
  const parts = Object.fromEntries(g.parts.map((p) => [p.id, p]));
  const ps = Object.fromEntries(sc.parts.map((p) => [p.part, p]));
  const pairs = new Map();
  const addPair = (from, to, q) => {
    const key = pk(from, to);
    if (!pairs.has(key)) { const [a, b] = key.split('|'); pairs.set(key, { key, a, b, entries: [] }); }
    const e = pairs.get(key);
    if (!e.entries.some((x) => x.q === q && x.from === from && x.to === to)) e.entries.push({ q, from, to });
  };
  for (const q of MD.quantities) {
    if (!isInternal(q.id)) continue;
    const pp = uniq((PRODUCERS[q.id] || []).map((m) => partOf[m]).filter(Boolean)), up = uniq((USERS[q.id] || []).map((m) => partOf[m]).filter(Boolean));
    for (const p of pp) for (const u of up) if (p !== u) addPair(p, u, q.id);
    for (let i = 0; i < pp.length; i++) for (let j = i + 1; j < pp.length; j++) addPair(pp[i], pp[j], q.id);
  }
  const pe = [...pairs.values()].map((e) => ({ ...e, qs: uniq(e.entries.map((x) => x.q)) }));
  const outs = new Map();
  for (const m of MD.mechanisms) {
    const p = partOf[m.id];
    if (!p) continue;
    for (const [list, dir] of [[m.inputs, 'in'], [m.outputs, 'out']]) for (const q of list) {
      const u = MQ[q].outside;
      if (!u) continue;
      const key = p + '|' + u;
      if (!outs.has(key)) outs.set(key, { key, part: p, unit: u, entries: [] });
      const e = outs.get(key);
      if (!e.entries.some((x) => x.q === q && x.dir === dir && x.mech === m.id)) e.entries.push({ q, dir, mech: m.id });
    }
  }
  const oe = [...outs.values()].map((e) => ({ ...e, qs: uniq(e.entries.map((x) => x.q)) }));
  const info = { g, sc, partOf, parts, ps, pe, oe, pos: null };
  info.pos = layoutParts(info);
  return info;
}
/** Parts on an ellipse; the order that keeps heavily linked parts close (swap hill-climbing, fixed seed). */
function layoutParts(gi) {
  const ids = gi.g.parts.map((p) => p.id), n = ids.length;
  // two rows (the first one longer when n is odd): labels and badges sit under each node, so rows need room
  const slots = [], top = Math.ceil(n / 2);
  for (const [cnt, y] of [[top, 178], [n - top, 360]]) for (let i = 0; i < cnt; i++) slots.push({ x: 750 + (i - (cnt - 1) / 2) * Math.min(260, 1000 / cnt), y });
  const w = {};
  for (const e of gi.pe) w[e.key] = e.qs.length;
  const ow = (id) => gi.oe.filter((e) => e.part === id).map((e) => ({ u: e.unit, w: 0.35 * e.qs.length }));
  const cost = (ord) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) s += (w[pk(ord[i], ord[j])] || 0) * Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y);
      for (const o of ow(ord[i])) s += o.w * Math.hypot(slots[i].x - OUT_POS[o.u].x, slots[i].y - OUT_POS[o.u].y);
    }
    return s;
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  let best = null, bc = Infinity;
  for (let r = 0; r < 40; r++) {
    const ord = [...ids];
    if (r) for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
    let c = cost(ord);
    for (let imp = true; imp;) {
      imp = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        [ord[i], ord[j]] = [ord[j], ord[i]];
        const c2 = cost(ord);
        if (c2 < c - 1e-9) { c = c2; imp = true; } else [ord[i], ord[j]] = [ord[j], ord[i]];
      }
    }
    if (c < bc) { bc = c; best = [...ord]; }
  }
  return Object.fromEntries(best.map((id, i) => [id, slots[i]]));
}
// Outside units keep their place whatever the grouping: markets along the top, actors along the bottom.
const OUT_POS = (() => {
  const pos = {};
  const row = (kind, y) => {
    const list = LAB_M.nodes.filter((n) => n.kind === kind).sort((a, b) => a.x - b.x);
    list.forEach((n, i) => { pos[n.id] = { x: 750 + (i - (list.length - 1) / 2) * (list.length > 1 ? 1180 / (list.length - 1) : 0), y }; });
  };
  row('market', 38); row('actor', 522);
  return pos;
})();
const nodeR = (gi, id) => 18 + 5 * Math.sqrt(gi.ps[id].mechanisms);

// ---------- state changes ----------
const sameM = (a, b) => a && b && a.k === b.k && a.id === b.id;
function mechSel(s) { mst.sel = sameM(mst.sel, s) ? null : s; mechRender(); }
function mechClear() { if (mst.sel || mst.dsel) { mst.sel = null; mst.dsel = null; mechRender(); } }
function mechEscape() {
  if (mst.dsel) mst.dsel = null; else if (mst.sel) mst.sel = null; else if (mst.drill) mst.drill = null; else return;
  mechRender();
}
function mechGroup(g) { if (g === mst.g) return; mst.g = g; mst.sel = null; mst.drill = null; mst.dsel = null; mechRender(); }
function mechDrill(pid) { mst.drill = pid; mst.sel = null; mst.dsel = null; mechRender(); window.scrollTo(0, 0); }

// ---------- L0 strip ----------
function mechStats() {
  const stat = (val, label, spec, sub) => tip(h('div', 'stat', h('b', '', val, sub ? h('small', '', ' of ' + sub) : null), h('span', '', label)), spec, true);
  return [
    stat(fmt(MD.mechanisms.length), 'mechanisms', { t: 'Mechanisms', l: ['Causal steps of your lab that a designer would name and could tune on their own.'] }),
    stat(fmt(MD.quantities.length), 'quantities', { t: 'Quantities', l: ['Every number the lab mechanisms read or write, including your levers and the outside units\' numbers.'] }),
    stat(fmt(MLEVERS), 'your levers', { t: 'Your levers', l: ['Quantities that are your own choices (what you build, buy, hire, publish...).'] }),
    stat(fmt(MD.quantities.filter((q) => q.outside).length), 'boundary points', { t: 'Boundary points', l: ['Quantities that belong to an outside unit (markets, rivals, governments, the public, the economy). They are where your lab meets the world.'] }),
  ];
}

// ---------- the tab ----------
let mechRoot = null, mechSvg = null;
function buildMech() {
  mechRoot = h('section');
  mechRender();
  return mechRoot;
}
function mechRender() {
  const gi = gInfo(mst.g);
  const scroll = window.scrollY;
  mechRoot.replaceChildren(mechHead(gi), mst.drill ? mechDrillCard(gi) : mechOverview(gi));
  if (tab === 'mech') { renderPanel(); window.scrollTo(0, scroll); }
  hideTip();
}
function mechHead(gi) {
  const seg = h('div', 'seg flt', { role: 'group', 'aria-label': 'Grouping' });
  for (const g of MD.groupings) {
    const b = h('button', { 'aria-pressed': g.id === mst.g, 'data-g': g.id }, h('b', 'gl', g.id), g.label);
    tip(b, { t: `${g.id}: ${g.label}`, l: [g.idea, `${g.parts.length} parts`] });
    b.addEventListener('click', () => mechGroup(g.id));
    seg.append(b);
  }
  const act = h('div', 'mact');
  if (!mst.drill) {
    const ob = h('button', { class: 'tgl', 'aria-pressed': mst.outside }, icon('route', 14), 'Outside links');
    tip(ob, 'Also draw the lines between parts and the outside units (always shown for a selected part, unit or line).');
    ob.addEventListener('click', () => { mst.outside = !mst.outside; mechRender(); });
    act.append(ob);
  }
  const sb = h('button', 'btn' + (mst.sel && mst.sel.k === 'spec' ? ' on' : ''), icon('git-compare', 14), 'Spec vs code', h('span', 'cnt', fmt(MNOTED.length)));
  tip(sb, { t: 'Spec vs code', l: [`${plural(MNOTED.length, 'mechanism')} where the written design and the code differ, or only one of them has it. Click for the list.`] });
  sb.addEventListener('click', () => mechSel({ k: 'spec', id: 'all' }));
  act.append(sb);
  return h('div', 'card mhead', h('div', 'toolbar', h('h2', '', 'Parts of your lab, from its mechanisms'), seg, act), h('p', 'cap', h('b', '', gi.g.label + ': '), gi.g.idea));
}

// ---------- overview: tiles, comparison strip, graph ----------
function mechOverview(gi) {
  const sc = gi.sc;
  const noT = sc.parts.filter((p) => !p.targets.length).map((p) => gi.parts[p.part].label);
  const tile = (k, v, d, spec, warn) => tip(h('div', 'tile mtile' + (warn ? ' warnt' : ''), h('div', 'k', k), h('div', 'v', fmt(v)), h('div', 'd', d)), spec, true);
  const tiles = h('div', 'mtiles',
    tile('Parts', gi.g.parts.length, `${plural(MD.mechanisms.length, 'mechanism')} split`, { t: 'Parts', l: ['How many parts this grouping has. Fewer parts are easier to hold in your head; more parts are easier to calibrate one by one.'] }),
    tile('Quantities crossing parts', sc.crossing.length, 'lower is better', { t: 'Quantities crossing parts', l: ['Distinct quantities that one part produces and a different part uses (or also produces). Each crossing is a place where the parts depend on each other. Your levers and the outside units\' numbers do not count.'] }),
    tile('Written by 2+ parts', sc.shared.length, 'lower is better', { t: 'Quantities written by 2+ parts', l: ['Quantities that more than one part produces. Each one has no single owner, so calibrating one part can silently change another.'] }),
    tile('Parts without targets', noT.length, noT.length ? noT.join(', ') : 'every part has one', { t: 'Parts without calibration targets', l: ['A part none of whose outputs is checked by a calibration target cannot be calibrated on its own.', noT.length ? 'Without targets: ' + noT.join(', ') + '.' : 'Every part has at least one target.'] }, noT.length > 0));
  const strip = mechStrip();
  const card = h('div', 'card mgraphcard',
    h('div', 'toolbar', h('h2', '', 'Parts and what crosses between them'), mechLegend()),
    h('p', 'cap', 'Line = quantities one part makes and another uses; width = how many. Node size = mechanisms. Click a part or line for the list; double-click a part to open its diagram.'),
    h('div', 'graph mech', mechGraph(gi)));
  return h('div', '', h('div', 'mrow', tiles, strip), card);
}
function mechLegend() {
  const sw = (cls, w) => { const s = sv('svg', { width: 34, height: 16, viewBox: '0 0 34 16' }); s.append(sv('path', { d: 'M1,8 L33,8', stroke: 'var(--edge)', 'stroke-width': w, class: cls || '', fill: 'none' })); return s; };
  return h('div', 'legend',
    h('span', '', legendShape('part'), term('Part of your lab', 'part')), h('span', '', legendShape('market'), term('Market', 'market')), h('span', '', legendShape('actor'), term('Actor', 'actor')),
    tip(h('span', '', sw('', 5), 'between parts'), { t: 'Between parts', l: ['Quantities that cross from one part to another. Solid lines.'] }, true),
    tip(h('span', '', sw('dash', 2.5), 'outside link'), { t: 'Outside link', l: ['Quantities a part reads from, or writes to, an outside unit. Dashed lines.'] }, true));
}
const MSTRIP = [
  ['Crossing', (s) => s.crossing.length, 'Quantities crossing parts'],
  ['Written by 2+', (s) => s.shared.length, 'Quantities written by 2+ parts'],
  ['No targets', (s) => s.parts.filter((p) => !p.targets.length).length, 'Parts without targets'],
];
function mechStrip() {
  const W = 430, H = 98, gw = W / 3;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'The three scores for each grouping, side by side' });
  MSTRIP.forEach(([title, fn, long], mi) => {
    const vals = MD.groupings.map((g) => fn(g.score)), max = Math.max(1, ...vals), x0 = mi * gw;
    const t = sv('text', { x: x0 + gw / 2, y: 13, class: 'st', 'text-anchor': 'middle' }); t.textContent = title; svg.append(t);
    MD.groupings.forEach((g, gi_) => {
      const v = vals[gi_], bh = Math.max(2, 44 * v / max), bx = x0 + 18 + gi_ * 34, sel = g.id === mst.g;
      const grp = sv('g', { class: 'sbar' + (sel ? ' sel' : ''), tabindex: 0 });
      grp.append(sv('rect', { class: 'hit', x: bx - 5, y: 20, width: 34, height: 74, fill: 'transparent' }), sv('rect', { class: 'b', x: bx, y: 76 - bh, width: 24, height: bh, rx: 2 }));
      const vt = sv('text', { x: bx + 12, y: 72 - bh, class: 'sv', 'text-anchor': 'middle' }); vt.textContent = v;
      const lt = sv('text', { x: bx + 12, y: 91, class: 'sl', 'text-anchor': 'middle' }); lt.textContent = g.id;
      grp.append(vt, lt);
      tip(grp, { t: `${g.id}: ${g.label}`, l: [`${long}: ${v}${sel ? ' (selected)' : ''}. Lower is better. Click to select.`] });
      grp.addEventListener('click', () => mechGroup(g.id));
      svg.append(grp);
    });
  });
  svg.append(sv('line', { x1: 8, x2: W - 8, y1: 76, y2: 76, stroke: 'var(--axis)', 'stroke-width': 1 }));
  return h('div', 'mstrip card', h('div', 'sk', 'Compare groupings', h('span', 'lo', 'lower is better')), svg);
}

// ---------- overview graph ----------
function curveGeom(A, B, ra, rb, bend) {
  const dx = B.x - A.x, dy = B.y - A.y;
  const C = { x: (A.x + B.x) / 2 - dy * bend, y: (A.y + B.y) / 2 + dx * bend };
  const nrm = (vx, vy) => { const l = Math.hypot(vx, vy) || 1; return { x: vx / l, y: vy / l }; };
  const sd = nrm(C.x - A.x, C.y - A.y), ed = nrm(B.x - C.x, B.y - C.y);
  const S = { x: A.x + sd.x * (ra + 3), y: A.y + sd.y * (ra + 3) }, T = { x: B.x - ed.x * (rb + 3), y: B.y - ed.y * (rb + 3) };
  return { d: `M${S.x.toFixed(1)},${S.y.toFixed(1)} Q${C.x.toFixed(1)},${C.y.toFixed(1)} ${T.x.toFixed(1)},${T.y.toFixed(1)}` };
}
function mbadge(x, y, text, spec, o = {}) {
  const ic = o.icon ? 13 : 0, w = text.length * 6.1 + 14 + ic;
  const g = sv('g', { class: 'badge' + (o.warn ? ' mwarn' : '') + (o.dashed ? ' dashed' : ''), transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }, sv('rect', { x: -w / 2, y: -9, width: w, height: 18, rx: 9 }));
  const t = sv('text', { x: ic ? ic / 2 : 0, y: 4 }); t.textContent = text;
  g.append(t);
  if (o.icon) g.append(iconG(o.icon, 11, -w / 2 + 12, 0));
  tip(g, spec);
  return { g, w };
}
function mechGraph(gi) {
  const svg = sv('svg', { viewBox: `0 0 ${VWM} ${VHM}`, role: 'img', 'aria-label': 'The parts of your lab and the quantities crossing between them', preserveAspectRatio: 'xMidYMid meet' });
  mechSvg = svg;
  svg.append(sv('rect', { class: 'bg', x: 0, y: 0, width: VWM, height: VHM, fill: 'transparent' }));
  svg.addEventListener('click', (ev) => { if (ev.target === svg || ev.target.classList.contains('bg') || ev.target.classList.contains('boundary')) mechClear(); });
  svg.append(sv('rect', { class: 'boundary', x: MBOX.x, y: MBOX.y, width: MBOX.w, height: MBOX.h, rx: 30 }));
  const bt = sv('text', { class: 'blabel', x: MBOX.x + 52, y: MBOX.y + 29 }); bt.textContent = 'Your lab';
  svg.append(iconG('flask-conical', 20, MBOX.x + 30, MBOX.y + 24), bt);
  const sel = mst.sel;
  const partSel = sel && sel.k === 'part' ? sel.id : null, unitSel = sel && sel.k === 'unit' ? sel.id : null;
  const edgeSel = sel && sel.k === 'edge' ? sel.id : null;
  const showO = (e) => mst.outside || (partSel && e.part === partSel) || (unitSel && e.unit === unitSel) || (edgeSel && edgeSel === 'o:' + e.key);
  const outVis = gi.oe.filter(showO);
  const max = Math.max(1, ...gi.pe.map((e) => e.qs.length), ...outVis.map((e) => e.qs.length));
  const gE = sv('g'), gN = sv('g');
  const R = (id) => nodeR(gi, id);
  const nodeOn = new Set(), unitOn = new Set();
  const focus = partSel || unitSel || edgeSel;
  const edgeOn = (ends, key) => !focus || (partSel && ends.includes(partSel)) || (unitSel && ends.includes(unitSel)) || edgeSel === key;
  const drawEdge = (e, A, B, ra, rb, w, ends, key, cls, tp, bend) => {
    const geo = curveGeom(A, B, ra, rb, bend);
    const on = edgeOn(ends, key);
    if (on) for (const x of ends) (gi.parts[x] ? nodeOn : unitOn).add(x);
    const grp = sv('g', { class: 'edge medge ' + cls + (on ? '' : ' dim') + (edgeSel === key ? ' sel' : '') });
    grp.append(sv('path', { class: 'line', d: geo.d, 'stroke-width': w.toFixed(1) }), sv('path', { class: 'hit', d: geo.d, 'stroke-width': Math.max(w, 14) }));
    tip(grp, tp);
    grp.addEventListener('click', (ev) => { ev.stopPropagation(); mechSel({ k: 'edge', id: key }); });
    gE.append(grp);
  };
  for (const e of gi.pe) {
    const a = gi.pos[e.a], b = gi.pos[e.b];
    const ab = uniq(e.entries.filter((x) => x.from === e.a && x.to === e.b).map((x) => x.q)).length, ba = uniq(e.entries.filter((x) => x.from === e.b && x.to === e.a).map((x) => x.q)).length;
    const both = e.qs.filter((q) => PRODUCERS[q].some((m) => gi.partOf[m] === e.a) && PRODUCERS[q].some((m) => gi.partOf[m] === e.b)).length;
    const top = e.qs.slice(0, 4).map((q) => '• ' + qlabel(q));
    drawEdge(e, a, b, R(e.a), R(e.b), widthOf(e.qs.length, max), [e.a, e.b], e.key, '', {
      t: `${gi.parts[e.a].label} and ${gi.parts[e.b].label}: ${plural(e.qs.length, 'quantity')}`,
      l: [ab ? `${gi.parts[e.a].label} → ${gi.parts[e.b].label}: ${ab}` : null, ba ? `${gi.parts[e.b].label} → ${gi.parts[e.a].label}: ${ba}` : null, ...top, e.qs.length > 4 ? `+ ${e.qs.length - 4} more` : null, both ? `${both} written by both` : null].filter(Boolean),
    }, 0.07);
  }
  for (const e of outVis) {
    const a = gi.pos[e.part], u = OUT_POS[e.unit];
    const ins = e.entries.filter((x) => x.dir === 'in').length, outs = e.entries.filter((x) => x.dir === 'out').length;
    drawEdge(e, a, u, R(e.part), 24, widthOf(e.qs.length, max), [e.part, e.unit], 'o:' + e.key, 'out', {
      t: `${gi.parts[e.part].label} and ${uname(e.unit)}: ${plural(e.qs.length, 'quantity')}`,
      l: [ins ? `${uname(e.unit)} → ${gi.parts[e.part].label}: ${ins}` : null, outs ? `${gi.parts[e.part].label} → ${uname(e.unit)}: ${outs}` : null, ...e.qs.slice(0, 3).map((q) => '• ' + qlabel(q))].filter(Boolean),
    }, 0.04);
  }
  // outside units on the rim
  for (const uid of MOUT_UNITS) {
    const u = U[uid], p = OUT_POS[uid], up = u.kind === 'market';
    const links = gi.oe.filter((e) => e.unit === uid);
    const g = sv('g', { class: `node mout k-${u.kind}` + (focus && !unitOn.has(uid) ? ' dim' : '') + (unitSel === uid ? ' sel' : ''), transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`, 'data-id': uid, tabindex: 0 });
    const shape = u.kind === 'market' ? sv('rect', { class: 'shape', x: -22, y: -22, width: 44, height: 44, rx: 11 })
      : sv('polygon', { class: 'shape', 'stroke-linejoin': 'round', points: [0, 1, 2, 3, 4, 5].map((i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(26 * Math.cos(a)).toFixed(1)},${(26 * Math.sin(a)).toFixed(1)}`; }).join(' ') });
    if (uid === 'labourMarket') shape.setAttribute('stroke-dasharray', '6 4');
    const lbl = sv('text', { class: 'lbl', y: up ? -32 : 44 }); lbl.textContent = u.label;
    g.append(shape, sv('circle', { class: 'sel-ring', r: 30 }), iconG(u.icon, 22, 0, 0), lbl);
    const nq = MD.quantities.filter((q) => q.outside === uid).length;
    tip(g, { t: u.label, l: [KIND_TEXT[u.kind]], r: [['Quantities', `${nq} where your lab meets it`], ['Linked parts', links.length ? listOf(uniq(links.map((e) => gi.parts[e.part].label)), 6) : 'none']] });
    g.addEventListener('click', (ev) => { ev.stopPropagation(); mechSel({ k: 'unit', id: uid }); });
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') mechSel({ k: 'unit', id: uid }); });
    gN.append(g);
  }
  // part nodes
  for (const p of gi.g.parts) {
    const pos = gi.pos[p.id], sc = gi.ps[p.id], r = R(p.id);
    const shared = gi.sc.shared.filter((s) => s.parts.includes(p.id));
    const on = !focus || nodeOn.has(p.id);
    const g = sv('g', { class: 'node k-part mnode' + (on ? '' : ' dim') + (partSel === p.id ? ' sel' : ''), transform: `translate(${pos.x.toFixed(1)},${pos.y.toFixed(1)})`, 'data-id': p.id, tabindex: 0 });
    g.append(sv('circle', { class: 'shape', r }), sv('circle', { class: 'sel-ring', r: r + 6 }));
    const lbl = sv('text', { class: 'lbl', y: r + 18 }); lbl.textContent = p.label;
    g.append(lbl);
    const topIn = sc.inputsFromOtherParts.slice(0, 3).map(qlabel), topOut = sc.outputsToOtherParts.slice(0, 3).map(qlabel);
    tip(g, {
      t: p.label, l: [cap1(p.what) + '.', topIn.length ? 'Takes: ' + topIn.join(', ') + (sc.inputsFromOtherParts.length > 3 ? ` +${sc.inputsFromOtherParts.length - 3} more` : '') : 'Takes nothing from other parts.', topOut.length ? 'Gives: ' + topOut.join(', ') + (sc.outputsToOtherParts.length > 3 ? ` +${sc.outputsToOtherParts.length - 3} more` : '') : 'Gives nothing to other parts.', 'Double-click to open its diagram.'],
      r: [['Mechanisms', fmt(sc.mechanisms)], ['Takes from other parts', plural(sc.inputsFromOtherParts.length, 'quantity')], ['Gives to other parts', plural(sc.outputsToOtherParts.length, 'quantity')], ['Also written elsewhere', plural(shared.length, 'quantity')], ['Targets', fmt(sc.targets.length)], ['Levers', fmt(sc.levers)]],
    });
    let pending = 0;
    g.addEventListener('click', (ev) => { ev.stopPropagation(); clearTimeout(pending); pending = setTimeout(() => mechSel({ k: 'part', id: p.id }), 250); });
    g.addEventListener('dblclick', (ev) => { ev.stopPropagation(); clearTimeout(pending); mechDrill(p.id); });
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') mechSel({ k: 'part', id: p.id }); });
    gN.append(g);
    // badges under the label
    const rows = [[mbadge(0, 0, `${sc.mechanisms} mech`, { t: `${plural(sc.mechanisms, 'mechanism')}`, l: ['Causal steps that sit in this part.'] })]];
    if (shared.length) rows[0].push(mbadge(0, 0, `${shared.length} shared`, { t: `${plural(shared.length, 'quantity')} also written by another part`, l: shared.slice(0, 6).map((s) => '• ' + qlabel(s.quantity) + ' (with ' + s.parts.filter((x) => x !== p.id).map((x) => gi.parts[x].label).join(', ') + ')'), r: [] }, { dashed: true }));
    if (!sc.targets.length) rows.push([mbadge(0, 0, 'no targets', { t: 'No calibration targets', l: ['None of this part\'s outputs is checked by a calibration target, so it cannot be calibrated on its own.'] }, { warn: true, icon: 'triangle-alert' })]);
    rows.forEach((row, ri) => {
      const total = row.reduce((s, b) => s + b.w, 0) + 6 * (row.length - 1);
      let x = pos.x - total / 2;
      for (const b of row) { b.g.setAttribute('transform', `translate(${(x + b.w / 2).toFixed(1)},${(pos.y + r + 40 + ri * 22).toFixed(1)})`); if (!on) b.g.classList.add('dim'); gN.append(b.g); x += b.w + 6; }
    });
  }
  svg.append(gE, gN);
  return svg;
}

// ---------- panel (L2) ----------
function qRow(q, sub, extra) {
  const x = MQ[q];
  const prod = uniq((PRODUCERS[q] || []).map(mlabel)), use = uniq((USERS[q] || []).map(mlabel));
  return tip(h('div', 'item', h('div', 'm', x.label, h('span', 'u', ' ' + x.unit)), sub ? h('div', 'rt', sub) : null, extra || null),
    { t: x.label, l: [x.unit], r: [['Made by', prod.length ? listOf(prod, 5) : (x.outside ? uname(x.outside) : 'nothing in the lab (a given)')], ['Used by', use.length ? listOf(use, 5) : 'nothing in the lab']] }, true);
}
function mechRow(id, what = true) {
  const m = MM[id];
  const r = [['Spec', m.spec], ['Code', m.code]];
  if (m.note) r.push(['Differs', m.note]);
  return tip(h('div', 'item', h('div', 'm', m.label, m.note ? tip(h('span', 'spc', icon('git-compare', 12)), 'Spec and code differ: see Spec vs code') : null), what ? h('div', 'rt wrap', m.what) : null), { t: m.label, l: [m.what], r, raw: null }, true);
}
function mhead(iconEl, title, sub) {
  const b = h('button', { class: 'xbtn', 'aria-label': 'Close' }, icon('x', 16));
  b.addEventListener('click', () => { mst.sel = null; mst.dsel = null; mechRender(); });
  tip(b, 'Close (Esc)');
  return h('div', 'ph', iconEl, h('div', 'grow', h('h3', '', title), sub ? h('div', 'sub', sub) : null), b);
}
function renderMechPanel(p) {
  const gi = gInfo(mst.g), sel = mst.sel;
  if (mst.drill && mst.dsel) { p.hidden = false; p.append(drillPanel(gi)); p.scrollTop = 0; return; }
  if (!sel || mst.drill) { p.hidden = true; return; }
  p.hidden = false;
  const body = h('div', 'pb');
  if (sel.k === 'part') {
    const part = gi.parts[sel.id], sc = gi.ps[sel.id];
    p.append(mhead(legendShape('part'), part.label, `${plural(sc.mechanisms, 'mechanism')} · ${plural(sc.levers, 'lever')}`));
    const ob = h('button', 'btn openlab', icon('maximize-2', 14), 'Open part diagram');
    tip(ob, 'Causal diagram of this part: what comes in, the mechanisms in order, what goes out (or double-click the node)');
    ob.addEventListener('click', () => mechDrill(sel.id));
    body.append(h('p', 'cap pnote', cap1(part.what) + '.'), ob);
    body.append(h('div', 'sec', `Mechanisms (${part.mechanisms.length})`), h('div', 'grp', ...part.mechanisms.map((id) => mechRow(id))));
    const src = (q) => uniq((PRODUCERS[q] || []).map((m) => gi.partOf[m]).filter((x) => x && x !== sel.id)).map((x) => gi.parts[x].label);
    const dst = (q) => uniq((USERS[q] || []).map((m) => gi.partOf[m]).filter((x) => x && x !== sel.id)).map((x) => gi.parts[x].label);
    body.append(h('div', 'sec', `Takes from other parts (${sc.inputsFromOtherParts.length})`));
    if (!sc.inputsFromOtherParts.length) body.append(h('p', 'cap', 'Nothing: this part runs on its own numbers and the outside world.'));
    body.append(h('div', 'grp', ...sc.inputsFromOtherParts.map((q) => qRow(q, src(q).length ? 'from ' + src(q).join(', ') : 'also written here'))));
    body.append(h('div', 'sec', `Gives to other parts (${sc.outputsToOtherParts.length})`));
    if (!sc.outputsToOtherParts.length) body.append(h('p', 'cap', 'Nothing: no other part uses what this part makes.'));
    body.append(h('div', 'grp', ...sc.outputsToOtherParts.map((q) => qRow(q, 'to ' + dst(q).join(', ')))));
    body.append(h('div', 'sec', `Calibration targets (${sc.targets.length})`));
    if (!sc.targets.length) body.append(h('p', 'cap nt', icon('triangle-alert', 13), ' None: nothing this part makes is checked by a target.'));
    for (const t of sc.targets) body.append(tip(h('div', 'tgt', MD.targets[t] || t), { t: 'Target', l: [MD.targets[t] || t], raw: t }, true));
    const lev = uniq(part.mechanisms.flatMap((m) => MM[m].inputs).filter(isLever));
    body.append(h('div', 'sec', 'Levers'), tip(h('div', 'item', h('div', 'm', icon('sliders-horizontal', 14), ` ${plural(lev.length, 'lever')} you pull here`)), { t: `${plural(lev.length, 'lever')}`, l: lev.map((q) => '• ' + qlabel(q)) }, true));
  } else if (sel.k === 'edge') {
    const isO = sel.id.startsWith('o:');
    const e = isO ? gi.oe.find((x) => 'o:' + x.key === sel.id) : gi.pe.find((x) => x.key === sel.id);
    if (!e) { p.hidden = true; return; }
    const A = isO ? gi.parts[e.part].label : gi.parts[e.a].label, B = isO ? uname(e.unit) : gi.parts[e.b].label;
    p.append(mhead(h('span', 'who', icon('git-compare', 18)), `${A} and ${B}`, plural(e.qs.length, 'quantity')));
    for (const q of e.qs) {
      const prods = (PRODUCERS[q] || []).filter((m) => !isO || gi.partOf[m] === e.part || true), users = USERS[q] || [];
      const sub = isO
        ? e.entries.filter((x) => x.q === q).map((x) => (x.dir === 'in' ? `${B} → ${mlabel(x.mech)}` : `${mlabel(x.mech)} → ${B}`)).join('; ')
        : e.entries.filter((x) => x.q === q).map((x) => `${gi.parts[x.from].label} → ${gi.parts[x.to].label}`).join('; ');
      const mk = h('div', 'rt wrap', 'Made by ' + listOf(uniq(prods.map(mlabel)), 3) + ' · used by ' + listOf(uniq(users.map(mlabel)), 3));
      body.append(qRow(q, sub, mk));
    }
  } else if (sel.k === 'unit') {
    const u = U[sel.id], links = gi.oe.filter((e) => e.unit === sel.id);
    p.append(mhead(unitIcon(sel.id, 18), u.label, `${plural(MD.quantities.filter((q) => q.outside === sel.id).length, 'quantity')} at the boundary`));
    body.append(h('p', 'cap pnote', KIND_TEXT[u.kind]));
    for (const e of links) {
      body.append(h('div', 'sec', `${gi.parts[e.part].label} (${e.qs.length})`), h('div', 'grp', ...e.qs.map((q) => {
        const dirs = e.entries.filter((x) => x.q === q);
        return qRow(q, dirs.map((x) => (x.dir === 'in' ? `${u.label} → ${mlabel(x.mech)}` : `${mlabel(x.mech)} → ${u.label}`)).join('; '));
      })));
    }
    if (!links.length) body.append(h('p', 'cap', 'No mechanism of this grouping reads or writes this unit.'));
  } else if (sel.k === 'spec') {
    p.append(mhead(icon('git-compare', 18), 'Spec vs code', `${plural(MNOTED.length, 'mechanism')} where they differ`));
    body.append(h('p', 'cap pnote', 'Where the written design and the code disagree, or a mechanism exists in only one of them.'));
    for (const m of MNOTED) {
      const part = gi.partOf[m.id] ? gi.parts[gi.partOf[m.id]].label : null;
      body.append(tip(h('div', 'item scitem', h('div', 'm', m.label, part ? h('span', 'u', ' · ' + part) : null), h('div', 'note', m.note), h('div', 'raw', 'Spec: ' + m.spec), h('div', 'raw', 'Code: ' + m.code)), { t: m.label, l: [m.what] }, true));
    }
  }
  p.append(body);
  p.scrollTop = 0;
}

// ---------- drill-down: the causal diagram of one part ----------
function mechDrillCard(gi) {
  const part = gi.parts[mst.drill];
  const crumbs = h('nav', 'crumbs', { 'aria-label': 'Breadcrumb' });
  const back = h('button', 'crumb', icon('arrow-left', 14), 'Parts');
  tip(back, 'Back to the parts (Esc)');
  back.addEventListener('click', () => { mst.drill = null; mst.dsel = null; mechRender(); });
  crumbs.append(back, icon('chevron-right', 14), h('span', 'bc', `${gi.g.id} ${gi.g.label}`), icon('chevron-right', 14), h('h2', '', part.label));
  const sc = gi.ps[part.id];
  const dg = drillGraph(gi, part);
  const legend = h('div', 'legend',
    h('span', '', (() => { const s = sv('svg', { width: 26, height: 16, viewBox: '0 0 26 16' }); s.append(sv('rect', { x: 1, y: 2, width: 24, height: 12, rx: 3, fill: 'var(--surface)', stroke: 'var(--lab)', 'stroke-width': 1.8 })); return s; })(), 'mechanism'),
    h('span', '', (() => { const s = sv('svg', { width: 16, height: 16, viewBox: '0 0 16 16' }); s.append(sv('circle', { cx: 8, cy: 8, r: 3.5, fill: 'var(--ink2)' })); return s; })(), 'quantity between mechanisms'),
    tip(h('span', '', icon('sliders-horizontal', 13), 'levers'), { t: 'Levers', l: ['Your own choices a mechanism reads: the number shown on each mechanism.'] }, true));
  return h('div', 'card mdrill',
    h('div', 'toolbar', crumbs, legend, h('span', 'dsum', `${plural(sc.mechanisms, 'mechanism')} · ${plural(sc.levers, 'lever')} · ${plural(sc.targets.length, 'target')}`)),
    h('p', 'cap', 'Left: what comes in from other parts and the outside. Middle: the mechanisms, in the order they depend on each other. Right: what goes out. Hover a box to follow its arrows; click it for details.'),
    h('div', 'dwrap', dg));
}
function drillGraph(gi, part) {
  const ms = part.mechanisms.map((id) => MM[id]), inPart = new Set(part.mechanisms);
  const prodHere = {}, useHere = {};
  for (const m of ms) { for (const q of m.outputs) if (!isLever(q)) (prodHere[q] = prodHere[q] || []).push(m.id); for (const q of m.inputs) if (!isLever(q)) (useHere[q] = useHere[q] || []).push(m.id); }
  // mechanism -> mechanism links inside the part (back edges dropped so the order is a DAG)
  const succ = {}, qOf = {};
  for (const m of ms) succ[m.id] = new Set();
  for (const q of Object.keys(prodHere)) for (const a of prodHere[q]) for (const b of useHere[q] || []) if (a !== b) { succ[a].add(b); (qOf[a + '>' + b] = qOf[a + '>' + b] || []).push(q); }
  const state = {}, back = new Set();
  const dfs = (a) => { state[a] = 1; for (const b of succ[a]) { if (state[b] === 1) back.add(a + '>' + b); else if (!state[b]) dfs(b); } state[a] = 2; };
  for (const m of ms) if (!state[m.id]) dfs(m.id);
  const edges = [];
  for (const a of Object.keys(succ)) for (const b of succ[a]) if (!back.has(a + '>' + b)) edges.push({ a, b, qs: uniq(qOf[a + '>' + b]) });
  const layer = {}; for (const m of ms) layer[m.id] = 0;
  for (let ch = true, k = 0; ch && k < 200; k++) { ch = false; for (const e of edges) if (layer[e.b] < layer[e.a] + 1) { layer[e.b] = layer[e.a] + 1; ch = true; } }
  const L = Math.max(...ms.map((m) => layer[m.id])) + 1;
  const cols = Array.from({ length: L }, () => []);
  for (const m of ms) cols[layer[m.id]].push(m.id);
  // boundary
  const inQ = [], outQ = [];
  for (const q of Object.keys(useHere)) if (!prodHere[q]) inQ.push(q);
  for (const q of Object.keys(prodHere)) {
    const x = MQ[q];
    if (x.outside || (USERS[q] || []).some((m) => !inPart.has(m))) outQ.push(q);
  }
  const inSrc = (q) => (MQ[q].outside ? 'out' : 'part');
  const partsOf = (list) => uniq((list || []).map((m) => gi.partOf[m]).filter((x) => x && x !== part.id)).map((x) => gi.parts[x].label);
  const inGroups = [['From other parts', inQ.filter((q) => inSrc(q) === 'part')], ['From outside units', inQ.filter((q) => inSrc(q) === 'out')]].filter((g) => g[1].length);
  const outGroups = [['To other parts', outQ.filter((q) => !MQ[q].outside)], ['To outside units', outQ.filter((q) => MQ[q].outside)]].filter((g) => g[1].length);
  // geometry
  const LW = 206, RW = 206, midX0 = LW + 40, midW = VWM - LW - RW - 80, boxH = 44, pitch = 56, itemP = 23;
  const boxW = Math.min(150, midW), colW = L > 1 ? (midW - boxW) / (L - 1) : 0;
  const listH = (gs) => gs.reduce((s, g) => s + 22 + g[1].length * itemP + 8, 0);
  // Boxes in a layer sit at the row nearest their predecessors; where layers are narrower than a box, boxes of neighbouring
  // layers take different rows so they never overlap.
  const mid = {}, slotOf = {}, placed = [];
  cols.forEach((c, i) => {
    const x = midX0 + colW * i;
    const bar = (id) => { const ps = edges.filter((e) => e.b === id && e.a in slotOf).map((e) => slotOf[e.a]); return ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : 2; };
    for (const id of [...c].sort((p, q) => bar(p) - bar(q))) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < 14; j++) {
        if (placed.some((q) => Math.abs(q.x - x) < boxW + 10 && Math.abs(q.j - j) < 1)) continue;
        const d = Math.abs(j - bar(id)) + 0.001 * j;
        if (d < bd) { bd = d; best = j; }
      }
      slotOf[id] = best; placed.push({ x, j: best }); mid[id] = { x, y: best * pitch };
    }
  });
  const ys = Object.values(mid).map((p) => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys) + boxH;
  const H = Math.max(y1 - y0, listH(inGroups), listH(outGroups), 260) + 50;
  for (const p of Object.values(mid)) p.y = 25 + p.y - y0 + (H - 50 - (y1 - y0)) / 2;
  const svg = sv('svg', { class: 'dsvg', viewBox: `0 0 ${VWM} ${H}`, role: 'img', 'aria-label': `Causal diagram of ${part.label}`, preserveAspectRatio: 'xMidYMin meet' });
  svg.append(sv('rect', { class: 'bg', x: 0, y: 0, width: VWM, height: H, fill: 'transparent' }));
  svg.addEventListener('click', (ev) => { if (ev.target === svg || ev.target.classList.contains('bg')) { mst.dsel = null; mechRender(); } });
  const gE = sv('g'), gD = sv('g'), gN = sv('g');
  const edgeEls = []; // { el, ends: [ids] }
  const link = (x1, y1, x2, y2) => { const dx = Math.max(24, (x2 - x1) * 0.5); return `M${x1.toFixed(1)},${y1.toFixed(1)} C${(x1 + dx).toFixed(1)},${y1.toFixed(1)} ${(x2 - dx).toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`; };
  const head = (x, y, dir) => sv('polygon', { class: 'ah', points: dir ? `${x},${y} ${x - 3.5},${y - 7 * dir} ${x + 3.5},${y - 7 * dir}` : `${x},${y} ${x - 7},${y - 3.5} ${x - 7},${y + 3.5}` });
  const edge = (d, x2, y2, ends, cls, dir) => { const g = sv('g', { class: 'de ' + (cls || '') }); g.append(sv('path', { d, class: 'dl' }), head(x2, y2, dir)); gE.append(g); edgeEls.push({ el: g, ends }); return g; };
  // left and right lists
  const place = (groups, x, w, side) => {
    const out = {};
    let y = 18;
    for (const [title, qs] of groups) {
      const t = sv('text', { class: 'gh', x: side === 'l' ? x : x + w, y: y + 4, 'text-anchor': side === 'l' ? 'start' : 'end' }); t.textContent = title;
      gN.append(t); y += 18;
      // order by the mean y of the mechanisms they touch
      const bar = (q) => { const ms2 = side === 'l' ? useHere[q] : prodHere[q]; return ms2.reduce((s, m) => s + mid[m].y, 0) / ms2.length; };
      for (const q of [...qs].sort((a, b) => bar(a) - bar(b))) {
        const qx = MQ[q], g = sv('g', { class: 'dpill', transform: `translate(${x},${y})`, tabindex: 0 });
        const lab = qx.label.length > 30 ? qx.label.slice(0, 29) + '…' : qx.label;
        g.append(sv('rect', { x: 0, y: 0, width: w, height: 19, rx: 9.5, class: qx.outside ? 'ext' : '' }));
        const txt = sv('text', { x: qx.outside ? 24 : 10, y: 13.5 }); txt.textContent = lab; g.append(txt);
        if (qx.outside) g.append(iconG(U[qx.outside].icon, 12, 13, 9.5));
        const mk = (list) => uniq(list.map(mlabel));
        tip(g, { t: qx.label, l: [qx.unit], r: [[side === 'l' ? 'Comes from' : 'Goes to', qx.outside ? uname(qx.outside) : (side === 'l' ? listOf(partsOf(PRODUCERS[q]), 4) : listOf(partsOf(USERS[q]), 4)) || 'nothing'], [side === 'l' ? 'Used here by' : 'Made here by', listOf(mk(side === 'l' ? useHere[q] : prodHere[q]), 5)]] });
        gN.append(g);
        out[q] = { x: side === 'l' ? x + w : x, y: y + 9.5 };
        y += itemP;
      }
      y += 8;
    }
    return out;
  };
  // mechanism boxes first (positions needed for ordering the lists)
  const L1 = place(inGroups, 12, LW - 12, 'l'), R1 = place(outGroups, VWM - RW, RW - 12, 'r');
  for (const q of Object.keys(L1)) for (const m of useHere[q]) { const t = mid[m]; edge(link(L1[q].x, L1[q].y, t.x, t.y + boxH / 2), t.x, t.y + boxH / 2, [m], 'in'); }
  for (const q of Object.keys(R1)) for (const m of prodHere[q]) { const s = mid[m]; edge(link(s.x + boxW, s.y + boxH / 2, R1[q].x, R1[q].y), R1[q].x, R1[q].y, [m], 'outg'); }
  for (const e of edges) {
    const s = mid[e.a], t = mid[e.b];
    let d, x2, y2, dir = 0, mx, my;
    if (t.x >= s.x + boxW + 12) { const x1 = s.x + boxW, y1 = s.y + boxH / 2; x2 = t.x; y2 = t.y + boxH / 2; d = link(x1, y1, x2, y2); mx = (x1 + x2) / 2; my = (y1 + y2) / 2; }
    else {
      dir = t.y > s.y ? 1 : -1;
      const x1 = s.x + boxW * 0.62, y1 = s.y + (dir > 0 ? boxH : 0); x2 = t.x + boxW * 0.38; y2 = t.y + (dir > 0 ? 0 : boxH);
      const dy = Math.max(14, Math.abs(y2 - y1) * 0.5) * dir; d = `M${x1.toFixed(1)},${y1.toFixed(1)} C${x1.toFixed(1)},${(y1 + dy).toFixed(1)} ${x2.toFixed(1)},${(y2 - dy).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`; mx = (x1 + x2) / 2; my = (y1 + y2) / 2;
    }
    edge(d, x2, y2, [e.a, e.b], '', dir);
    const dot = sv('circle', { class: 'dq', cx: mx.toFixed(1), cy: my.toFixed(1), r: e.qs.length > 1 ? 4.5 : 3.5 });
    tip(dot, { t: e.qs.length === 1 ? qlabel(e.qs[0]) : plural(e.qs.length, 'quantity'), l: [...e.qs.slice(0, 5).map((q) => (e.qs.length === 1 ? MQ[q].unit : '• ' + qlabel(q))), `${mlabel(e.a)} → ${mlabel(e.b)}`] });
    gD.append(dot); edgeEls.push({ el: dot, ends: [e.a, e.b] });
  }
  // quantities a mechanism makes that nothing uses: a small dot at its right edge
  for (const m of ms) {
    const sinks = m.outputs.filter((q) => !isLever(q) && !(useHere[q] || []).some((x) => x !== m.id) && !R1[q]);
    if (!sinks.length) continue;
    const s = mid[m.id], dot = sv('circle', { class: 'dq sink', cx: (s.x + boxW + 8).toFixed(1), cy: (s.y + boxH / 2).toFixed(1), r: 3 });
    tip(dot, { t: 'Nothing uses it in the lab', l: sinks.map((q) => '• ' + qlabel(q)) });
    gD.append(dot); edgeEls.push({ el: dot, ends: [m.id] });
  }
  const boxEls = {};
  const cpl = Math.max(8, Math.floor((boxW - 14) / 5.8));
  for (const m of ms) {
    const p = mid[m.id];
    const g = sv('g', { class: 'mbox' + (mst.dsel === m.id ? ' sel' : ''), transform: `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`, tabindex: 0, 'data-id': m.id });
    g.append(sv('rect', { class: 'bx', width: boxW, height: boxH, rx: 7 }));
    // label over two lines
    const words = m.label.split(' '), lines = [''];
    for (const w of words) { const cur = lines[lines.length - 1]; if ((cur + ' ' + w).trim().length <= cpl || !cur) lines[lines.length - 1] = (cur + ' ' + w).trim(); else lines.push(w); }
    const shown = lines.slice(0, 2); if (lines.length > 2) shown[1] = shown[1].slice(0, cpl - 1) + '…';
    shown.forEach((ln, i) => { const t = sv('text', { x: 7, y: 17 + i * 13.5 }); t.textContent = ln.length > cpl ? ln.slice(0, cpl - 1) + '…' : ln; g.append(t); });
    const lv = uniq(m.inputs.filter(isLever));
    if (lv.length) {
      const pill = sv('g', { class: 'lvr', transform: `translate(${boxW - 4},-1)` }, sv('rect', { x: -30, y: -8, width: 30, height: 15, rx: 7.5 }), iconG('sliders-horizontal', 10, -22, 0));
      const t = sv('text', { x: -9, y: 3.5, 'text-anchor': 'middle' }); t.textContent = lv.length; pill.append(t);
      tip(pill, { t: plural(lv.length, 'lever'), l: lv.map((q) => '• ' + qlabel(q)) });
      g.append(pill);
    }
    const r = [['Spec', m.spec], ['Code', m.code]]; if (m.note) r.push(['Differs', m.note]);
    tip(g, { t: m.label, l: [m.what], r });
    g.addEventListener('click', (ev) => { ev.stopPropagation(); mst.dsel = mst.dsel === m.id ? null : m.id; mechRender(); });
    g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { mst.dsel = mst.dsel === m.id ? null : m.id; mechRender(); } });
    g.addEventListener('mouseenter', () => follow(m.id)); g.addEventListener('mouseleave', () => follow(mst.dsel));
    boxEls[m.id] = g; gN.append(g);
  }
  function follow(id) {
    svg.classList.toggle('focus', !!id);
    for (const e of edgeEls) e.el.classList.toggle('hi', !!id && e.ends.includes(id));
    for (const [k, el] of Object.entries(boxEls)) el.classList.toggle('dimb', !!id && k !== id && !edgeEls.some((e) => e.ends.includes(id) && e.ends.includes(k) && e.ends.length > 1));
  }
  svg.append(gE, gD, gN);
  setTimeout(() => follow(mst.dsel), 0);
  return svg;
}
function drillPanel(gi) {
  const m = MM[mst.dsel], wrap = h('div', '');
  const ins = m.inputs.filter((q) => !isLever(q)), lev = m.inputs.filter(isLever), outs = m.outputs.filter((q) => !isLever(q));
  wrap.append(mhead(icon('cog', 18), m.label, `in ${gi.parts[gi.partOf[m.id]].label} · ${m.cadence}`));
  const body = h('div', 'pb');
  body.append(h('p', 'cap pnote', m.what));
  body.append(h('div', 'sec', `Reads (${ins.length})`), h('div', 'grp', ...ins.map((q) => qRow(q, MQ[q].outside ? uname(MQ[q].outside) : (PRODUCERS[q] ? 'from ' + listOf(uniq(PRODUCERS[q].map(mlabel)), 2) : 'a given')))));
  body.append(h('div', 'sec', `Levers (${lev.length})`), h('div', 'grp', ...lev.map((q) => qRow(q))));
  body.append(h('div', 'sec', `Makes (${outs.length})`), h('div', 'grp', ...outs.map((q) => qRow(q, 'used by ' + (USERS[q] ? listOf(uniq(USERS[q].map(mlabel)), 3) : 'nothing in the lab')))));
  body.append(h('div', 'sec', 'Where it comes from'), h('div', 'q', h('h5', '', 'Spec'), h('p', 'raw', m.spec)), h('div', 'q', h('h5', '', 'Code'), h('p', 'raw', m.code)));
  if (m.note) body.append(h('div', 'q', h('h5', '', 'Spec and code differ'), h('p', '', m.note)));
  wrap.append(body);
  return wrap;
}
