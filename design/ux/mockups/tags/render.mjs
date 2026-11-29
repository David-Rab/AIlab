// Renders the tag-system mockups (T6a) to PNG. Run from the worktree root: node design/ux/mockups/tags/render.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'design/ux/mockups/tags';
const ICONS = 'node_modules/lucide-react/dist/esm/icons';
function icon(name, size = 18) {
  const src = fs.readFileSync(path.join(ICONS, `${name}.mjs`), 'utf8');
  const i0 = src.indexOf('node: [') + 6;
  let depth = 0, i = i0;
  do { if (src[i] === '[') depth++; else if (src[i] === ']') depth--; i++; } while (depth > 0);
  const nodes = eval(src.slice(i0, i));
  const inner = nodes.map(([t, a]) => `<${t} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

const CSS = `
:root { --bg:#0b0f15; --bg-2:#10161e; --panel:#151c26; --panel-2:#1b2430; --panel-3:#222d3b; --line:#243041; --line-2:#33435a;
  --text:#e3e9f1; --text-2:#9fb0c3; --text-3:#6b7c91; --good:#4cc38a; --watch:#e9b44c; --bad:#ef6b6b; --und:#22a394; --you:#3a8ae0; --new:#5aa9ff;
  --mono:'JetBrains Mono','Cascadia Mono',Consolas,monospace; --sans:Inter,'Segoe UI',system-ui,sans-serif; }
* { box-sizing:border-box; } html,body { margin:0; background:var(--bg); color:var(--text); font:13px var(--sans); }
.ic { flex-shrink:0; display:block; }
.game { width:1600px; height:900px; display:grid; grid-template-rows:auto minmax(0,1fr) auto; position:relative; overflow:hidden; }
.topstrip2 { display:flex; align-items:stretch; height:56px; background:linear-gradient(#141b25,#10161e); border-bottom:1px solid var(--line); white-space:nowrap; }
.ts-seg { display:flex; align-items:center; gap:12px; padding:0 14px; border-right:1px solid var(--line); }
.speedctl2 { display:flex; gap:3px; align-items:center; }
.spd { position:relative; width:30px; height:30px; border-radius:7px; display:inline-grid; place-items:center; background:var(--panel-2); border:1px solid var(--line-2); color:var(--text-2); }
.spd.on { background:#24364f; border-color:var(--you); color:#fff; }
.spd .k { position:absolute; bottom:0; right:2px; font:700 8px var(--mono); color:var(--text-3); }
.pausebtn { display:inline-flex; align-items:center; gap:5px; height:30px; padding:0 9px; border-radius:7px; background:var(--panel-2); border:1px solid var(--line-2); color:var(--text-2); font:600 11.5px var(--sans); margin-left:6px; }
.pausebtn.open { border-color:var(--you); color:#fff; background:#24364f; }
.ts-date { display:flex; flex-direction:column; line-height:1.15; } .ts-date .num { font-size:15px; font-weight:600; color:#fff; } .ts-act { font-size:11px; color:var(--text-3); }
.ts-l { font-size:10.5px; color:var(--text-3); letter-spacing:.04em; } .ts-v { font:600 15px var(--mono); color:#fff; } .ts-v small { font:400 10.5px var(--sans); color:var(--text-3); }
.tone-watch { color:var(--watch); }
.sp { flex:1; }
.ibtn { width:30px; height:30px; border-radius:6px; display:grid; place-items:center; border:1px solid var(--line-2); background:var(--panel-2); color:var(--text-2); }
.body { display:grid; grid-template-columns:92px minmax(0,1fr); min-height:0; }
.nav2 { border-right:1px solid var(--line); background:var(--bg-2); padding:8px 5px; display:flex; flex-direction:column; gap:2px; position:relative; z-index:5; }
.nav2-grp { margin:8px 0 2px; text-align:center; font-size:9.5px; letter-spacing:.1em; color:var(--text-3); font-weight:700; }
.nav2-w { position:relative; }
.nav2-it { position:relative; display:flex; flex-direction:column; align-items:center; gap:3px; width:100%; padding:7px 2px 6px; border-radius:7px; color:var(--text-2); font:11px var(--sans); background:none; border:0; }
.nav2-it.hov { background:var(--panel); color:#fff; }
.nav2-it.on { background:#1d2a3b; color:#fff; box-shadow:inset 2px 0 0 var(--you); }
.nav2-bottom { margin-top:auto; }
.tag { display:inline-block; min-width:15px; height:15px; border-radius:8px; font:700 10px/15px var(--sans); text-align:center; color:#10161e; padding:0 4px; }
.tag.new { background:var(--new); } .tag.need { background:var(--watch); } .tag.sev { background:var(--bad); }
.nav2-it .tag { position:absolute; top:2px; right:11px; }
.center { padding:12px 16px; overflow:hidden; background:var(--bg); }
.ptitle { font:600 11px var(--sans); text-transform:uppercase; letter-spacing:.08em; color:var(--text-2); margin-bottom:8px; }
.tabs { display:flex; gap:4px; margin-bottom:12px; border-bottom:1px solid var(--line); padding-bottom:6px; }
.tab2 { display:inline-flex; align-items:center; gap:6px; padding:4px 11px; border-radius:6px; color:var(--text-2); font:600 12px var(--sans); }
.tab2.on { background:var(--panel-3); color:#fff; }
.tab2 .tag { height:14px; line-height:14px; min-width:14px; font-size:10px; }
.sect { background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:12px 14px; margin-bottom:12px; }
.sect h3 { margin:0 0 8px; font:600 13px var(--sans); color:#fff; } .sect h3 span { font-weight:400; color:var(--text-3); font-size:11.5px; margin-left:8px; }
table { border-collapse:collapse; width:100%; } th { text-align:left; font:600 10.5px var(--sans); color:var(--text-3); letter-spacing:.04em; padding:4px 8px; border-bottom:1px solid var(--line); }
td { padding:8px; border-bottom:1px solid var(--line); font-size:12.5px; } td.m, th.m { font-family:var(--mono); text-align:right; } tr:last-child td { border-bottom:0; }
.pill { font:600 10.5px var(--sans); border:1px solid var(--line-2); border-radius:9px; padding:1px 7px; color:var(--text-2); }
.pill.g { color:var(--good); border-color:rgba(76,195,138,.5); } .pill.b { color:var(--new); border-color:rgba(90,169,255,.5); }
.bar { height:6px; background:var(--line); border-radius:3px; width:120px; display:inline-block; vertical-align:middle; overflow:hidden; } .bar i { display:block; height:100%; background:var(--und); }
.bottombar2 { border-top:1px solid var(--line); background:var(--bg-2); display:flex; align-items:center; height:44px; padding:0 10px; gap:8px; }
.dec-chip2 { display:inline-flex; align-items:center; gap:7px; height:30px; padding:0 10px 0 6px; border-radius:15px; background:rgba(233,180,76,.08); border:1px solid rgba(233,180,76,.6); font-size:12px; white-space:nowrap; }
.dec-chip2.crisis { border-color:var(--bad); background:rgba(239,107,107,.12); }
.dec-chip2 b { font-weight:700; } .dec-chip2 .d { font:700 11px var(--mono); color:var(--text-2); }
.headline { display:flex; align-items:center; gap:8px; color:var(--text-2); font-size:12.5px; margin-left:auto; }
.hover { position:absolute; left:calc(100% + 6px); z-index:40; background:#0f151e; border:1px solid var(--line-2); border-radius:6px; padding:8px 10px; box-shadow:0 8px 28px rgba(0,0,0,.55); white-space:nowrap; font-size:12px; }
.hover::before { content:''; position:absolute; left:-5px; top:14px; width:8px; height:8px; background:#0f151e; border-left:1px solid var(--line-2); border-bottom:1px solid var(--line-2); transform:rotate(45deg); }
.hover.up::before { top:auto; bottom:14px; }
.hover .hh { display:flex; align-items:center; gap:7px; font:700 10px var(--sans); letter-spacing:.08em; text-transform:uppercase; color:var(--text-3); margin-bottom:6px; }
.hover .row { display:flex; align-items:center; gap:8px; padding:3px 0; }
.hover .dot { width:7px; height:7px; border-radius:50%; flex-shrink:0; }
.hover .dt { margin-left:14px; color:var(--text-3); font:11px var(--mono); }
.hover .go { color:var(--new); font-weight:600; margin-left:6px; }
.hover .foot { border-top:1px solid var(--line); margin-top:6px; padding-top:5px; color:var(--text-3); font-size:11px; }
.dot.new { background:var(--new); } .dot.need { background:var(--watch); } .dot.sev { background:var(--bad); }
.pm { position:absolute; left:300px; top:50px; z-index:60; width:640px; background:#0f151e; border:1px solid var(--line-2); border-radius:8px; padding:12px 14px 10px; box-shadow:0 12px 36px rgba(0,0,0,.65); }
.pm-h { display:flex; align-items:center; gap:10px; margin-bottom:8px; } .pm-h b { font:700 13px var(--sans); color:#fff; }
.pm-leg { margin-left:auto; display:flex; gap:12px; font-size:11px; color:var(--text-2); } .pm-leg span { display:inline-flex; align-items:center; gap:5px; }
.pm-cols { display:grid; grid-template-columns:1fr 1fr; column-gap:22px; }
.pm-g { font:700 10px var(--sans); letter-spacing:.1em; text-transform:uppercase; color:var(--text-3); margin:9px 0 2px; padding-bottom:2px; border-bottom:1px solid var(--line); }
.pm-r { display:flex; align-items:center; gap:7px; height:24px; font-size:12px; }
.pm-r .dot { width:7px; height:7px; border-radius:50%; flex-shrink:0; }
.sw { margin-left:auto; width:28px; height:15px; border-radius:8px; background:var(--panel-3); border:1px solid var(--line-2); position:relative; flex-shrink:0; }
.sw::after { content:''; position:absolute; top:1px; left:1px; width:11px; height:11px; border-radius:50%; background:var(--text-3); }
.sw.on { background:var(--you); border-color:var(--you); } .sw.on::after { left:14px; background:#fff; }
.pm-fixed { margin-top:10px; padding-top:8px; border-top:1px solid var(--line-2); display:flex; gap:22px; color:var(--text-2); font-size:12px; }
.pm-fixed span { display:inline-flex; align-items:center; gap:6px; }
`;

const NAV = [
  ['Overview', 'radar'], ['R&D'], ['Lab', 'workflow'], ['Research', 'flask-conical'], ['Training', 'rocket'], ['Models', 'brain'], ['Safety', 'microscope'],
  ['COMPANY'], ['Compute', 'server'], ['Products', 'boxes'], ['Finance', 'landmark'], ['WORLD'], ['Powers', 'handshake'], ['World', 'globe'],
];
function nav(hover) {
  const tags = { Models: ['new', 2], Training: ['need', 1], Finance: ['sev', 1], Powers: ['new', 1] };
  let h = '<nav class="nav2">';
  for (const [label, ic] of NAV) {
    if (!ic) { h += `<div class="nav2-grp">${label}</div>`; continue; }
    const t = tags[label];
    h += `<div class="nav2-w"><div class="nav2-it ${label === 'Models' ? 'on' : ''} ${hover[label] ? 'hov' : ''}">${icon(ic)}<span>${label}</span>${t ? `<span class="tag ${t[0]}">${t[1]}</span>` : ''}</div>${hover[label] ?? ''}</div>`;
  }
  h += `<div class="nav2-w nav2-bottom"><div class="nav2-it">${icon('book-open')}<span>Codex</span></div></div></nav>`;
  return h;
}

function ring(frac, col, size = 20) {
  const r = size / 2 - 2, a = 2 * Math.PI * frac, x = size / 2 + r * Math.sin(a), y = size / 2 - r * Math.cos(a);
  return `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="#33435a" stroke-width="2.5" fill="none"/><path d="M${size / 2} ${size / 2 - r} A${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x} ${y}" stroke="${col}" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>`;
}

function top(open) {
  return `<div class="topstrip2">
  <div class="ts-seg"><div class="speedctl2"><span class="spd">${icon('pause', 14)}<span class="k">␣</span></span><span class="spd on">${icon('play', 14)}<span class="k">1</span></span><span class="spd">${icon('chevrons-right', 14)}<span class="k">2</span></span><span class="spd">${icon('fast-forward', 14)}<span class="k">3</span></span><span class="spd">${icon('skip-forward', 14)}<span class="k">F</span></span>
  <span class="pausebtn ${open ? 'open' : ''}">${icon('pause', 12)} Pause on ${icon('chevron-down', 12)}</span></div></div>
  <div class="ts-seg"><div class="ts-date"><span class="num">14 Mar 2027</span><span class="ts-act">Act 3 · Automation</span></div></div>
  <div class="ts-seg"><div><div class="ts-l">NORTHWIND</div><div class="ts-v" style="font-family:var(--sans)">Agent-2</div></div></div>
  <div class="ts-seg"><div><div class="ts-l">CASH</div><div class="ts-v">$25B</div></div></div>
  <div class="ts-seg"><div><div class="ts-l">RUNWAY</div><div class="ts-v tone-watch">3.5q <small>tight</small></div></div></div>
  <div class="ts-seg"><div><div class="ts-l">LEAD · NEAREST</div><div class="ts-v">+203d <small>DeepCent</small></div></div></div>
  <div class="sp"></div>
  <div class="ts-seg" style="border:0"><span class="ibtn">${icon('circle-question-mark', 15)}</span><span class="ibtn">${icon('menu', 15)}</span></div>
</div>`;
}

const models = [
  ['Agent-2', 'Frontier', '12 Mar 2027', 'Pre-training done · post-training next', 82, '<span class="pill b">New base</span>'],
  ['Agent-2-mini', 'Cheap tier', '2 Mar 2027', 'Serving · 3 products', 54, '<span class="pill g">Live</span>'],
  ['Agent-1', 'Frontier', '11 Oct 2026', 'Serving · 2 products', 41, '<span class="pill g">Live</span>'],
  ['Agent-1-mini', 'Cheap tier', '19 Nov 2026', 'Serving · 4 products', 27, '<span class="pill g">Live</span>'],
];
function center() {
  return `<div class="center"><div class="ptitle">Models</div>
  <div class="tabs"><span class="tab2 on">Your models <span class="tag new">1</span></span><span class="tab2">Evals <span class="tag new">1</span></span><span class="tab2">Compare</span></div>
  <div class="sect"><h3>Your models<span>by base model, newest first</span></h3>
  <table><tr><th>Model</th><th>Tier</th><th class="m">Trained</th><th>Status</th><th>Capability</th><th></th></tr>
  ${models.map((m) => `<tr><td><b>${m[0]}</b></td><td>${m[1]}</td><td class="m">${m[2]}</td><td>${m[3]}</td><td><span class="bar"><i style="width:${m[4]}%"></i></span> <span style="font-family:var(--mono);color:var(--text-2)">${m[4]}</span></td><td>${m[5]}</td></tr>`).join('')}</table></div>
  <div class="sect"><h3>Milestones<span>Agent-2</span></h3><div style="color:var(--text-2)">Writes and debugs research code at expert level · Runs 12 h autonomous tasks</div></div>
  <div class="sect"><h3>Training<span>latest runs</span></h3>
  <table><tr><th>Run</th><th>Stage</th><th class="m">Compute</th><th class="m">Finished</th></tr>
  <tr><td><b>Agent-2</b></td><td>Pre-training</td><td class="m">4.1e27 FLOP</td><td class="m">12 Mar 2027</td></tr>
  <tr><td><b>Agent-2-mini</b></td><td>Distillation</td><td class="m">3.0e25 FLOP</td><td class="m">2 Mar 2027</td></tr>
  <tr><td><b>Agent-1</b></td><td>Post-training</td><td class="m">6.5e26 FLOP</td><td class="m">11 Oct 2026</td></tr></table></div>
  </div>`;
}

function bottom() {
  return `<div class="bottombar2">
  <span class="dec-chip2">${ring(0.7, '#e9b44c')}<b>Chip export licence</b><span class="d">9d</span></span>
  <span class="dec-chip2 crisis">${ring(0.2, '#ef6b6b')}<b>Press asks about leak</b><span class="d">3d</span></span>
  <span class="headline">${icon('newspaper', 15)} Meridian starts Atlas-3 run on a 2M-GPU cluster</span></div>`;
}

const tip = (head, rows, foot, cls, style) => `<div class="hover ${cls}" style="${style}"><div class="hh">${head}</div>${rows}${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
const rowNew = (t, d) => `<div class="row"><span class="dot new"></span><span>${t}</span><span class="dt">${d}</span></div>`;
const page = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${inner}</body></html>`;
const game = (open, hover, extra = '') => `<div class="game">${top(open)}<div class="body">${nav(hover)}${center()}</div>${bottom()}${extra}</div>`;

const hoverModels = tip('<span class="tag new">2</span> New in Models', rowNew('Agent-2 finished pre-training', '12 Mar 2027') + rowNew('First eval result: Agent-2-mini', '9 Mar 2027'), 'Click: open Your models', '', 'top:0');
const hoverTraining = tip('<span class="tag need">1</span> Needs you · Training', '<div class="row"><span class="dot need"></span><span>Training compute idle: 18% of compute has no run to draw on</span><span class="go">Start a run ›</span></div>', 'Clears when a run draws it', 'up', 'bottom:0');

const N = 'new', Y = 'need';
const GROUPS = {
  Models: [['Training run finished', N, 1], ['Milestone reached', N, 1], ['First eval result', N, 1]],
  Training: [['Compute with no run', Y, 0], ['Run stalled', Y, 0]],
  Research: [['Project result', N, 0], ['Team with no project', Y, 0]],
  Products: [['Product launched', N, 0], ['Newer model ready', Y, 0], ['Capped by serving', Y, 0]],
  Compute: [['Chips delivered', N, 0], ['Site or building live', N, 0], ['Delivered chips idle', Y, 0]],
  Lab: [['Compute unused', Y, 0], ['Morale low', Y, 0]],
  Safety: [['Key finding', N, 0], ['Critical traits unseen', Y, 0], ['Incident going public', Y, 1]],
  Finance: [['Raise closed', N, 0], ['Contract signed', N, 0], ['Runway tight', Y, 1], ['Covenant at risk', Y, 0], ['Board confidence low', Y, 0]],
  Powers: [['Rival or China milestone', N, 0], ['New law in force', N, 0], ['Pledge waiting', Y, 0]],
};
const grp = (n) => `<div><div class="pm-g">${n}</div>${GROUPS[n].map(([l, k, on]) => `<div class="pm-r"><span class="dot ${k}"></span><span>${l}</span><span class="sw ${on ? 'on' : ''}"></span></div>`).join('')}</div>`;
const pm = `<div class="pm"><div class="pm-h">${icon('pause', 15)}<b>Pause on</b><span class="pm-leg"><span><i class="dot new" style="width:7px;height:7px;border-radius:50%;display:inline-block"></i>New</span><span><i class="dot need" style="width:7px;height:7px;border-radius:50%;display:inline-block"></i>Needs you</span></span></div>
<div class="pm-cols"><div>${['Models', 'Training', 'Research', 'Products', 'Compute'].map(grp).join('')}</div><div>${['Lab', 'Safety', 'Finance', 'Powers'].map(grp).join('')}</div></div>
<div class="pm-fixed"><span>${icon('lock', 13)} Decisions and crises always pause</span><span>${icon('lock', 13)} The ending always pauses</span></div></div>`;

const shots = {
  'tags-1-nav': page(game(false, {})),
  'tags-2-hover': page(game(false, { Models: hoverModels, Training: hoverTraining })),
  'tags-3-pause': page(game(true, {}, pm)),
};
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const pg = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
for (const [name, html] of Object.entries(shots)) {
  await pg.setContent(html);
  await pg.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name);
}
await browser.close();
