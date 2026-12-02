// SAFETY › Overview › "by act" (L2 drawer): the harmful-acts table as a multiplication per act, over the dimmed Overview.
// Values: actReadouts(riskTableOf(day400)) via design/safety/ui/_byact.ts (rounded, inlined below).
(function () {
  const { ic } = window.C;
  // [name, would try, [lo, hi], able to, chances (per yr or per item), unit, stop rate, unstopped]
  const D = {
    mis: [
      ['Tells people what they want to hear', 0.076, [0.003, 0.197], 0.708, 2.294, 'yr', 0.174, 0.1026],
      ['Games tests and graders', 0.032, [0.005, 0.071], 0.574, 5.059, 'yr', 0.174, 0.0768],
      ['Optimises the wrong target', 0.028, [0.0, 0.447], 0.361, 1.277, 'yr', 0.174, 0.0108],
      ['Overreaches (out-of-scope access)', 0.081, [0.037, 0.135], 0.071, 2.923, 'yr', 0.399, 0.0101],
      ['Hides its mistakes', 0.029, [0.0, 0.119], 0.172, 1.948, 'yr', 0.146, 0.0084],
    ],
    lab: [
      ['Writes itself into the successor', 0.031, [0.0, 0.135], 0.467, 0.0044, 'item', 0.132, 0.00005],
      ['Reserves hidden compute', 0.054, [0.026, 0.088], 0.063, 0.042, 'yr', 0.266, 0.0001],
      ['Plants a backdoor', 0.038, [0.017, 0.062], 0.01, 0.063, 'yr', 0.399, 0.00002],
      ['Steers research toward its own ends', 0.022, [0.0, 0.078], 0.467, 0.0044, 'item', 0.132, 0.00003],
      ['Copies itself out', 0.215, [0.111, 0.353], 0.0, null, 'yr', 0.0, 0],
    ],
  };
  const LAB_FIRST = ['Acts against the lab', 0.062, 0.132];
  const pc = (v) => (v < 0.095 ? (v * 100).toFixed(1) : Math.round(v * 100)) + '%';
  const un = (v) => (v < 0.0005 ? '~0' : v < 0.1 ? v.toFixed(3) : v.toFixed(2));
  const wide = (r) => r[1] - r[0] > 0.3;
  const bar = (frac, cls) => `<span class="bx ${cls || ''}"><i style="width:${Math.max(0, Math.min(1, frac)) * 100}%"></i></span>`;
  const hatch = (lo, hi, max) => `<span class="bx wide" style="overflow:hidden"><i style="left:${(lo / max) * 100}%;width:${(Math.min(hi, max) - lo) / max * 100}%"></i></span>`;
  const MAXU = 0.12;
  const cell = (bars, num, cls) => `<span class="c ${cls || ''}">${bars}<b class="n">${num}</b></span>`;
  const row = (d, top) => {
    const [name, wt, wr, ab, ch, unit, st, u] = d;
    const w = wide(wr), per = unit === 'item';
    const uRange = w ? [u * (wr[0] / wt), u * (wr[1] / wt)] : null;
    const chances = ch === null ? cell(bar(0), '~0') : cell(bar(per ? 0 : ch / 6, 'ch'), `${ch < 0.1 ? ch.toFixed(3) : ch.toFixed(1)}${per ? '<span class="un">/item</span>' : ''}`);
    const last = per ? cell(bar(0), '~0', 'res')
      : uRange ? cell(hatch(uRange[0], uRange[1], MAXU), `<span class="unk">${ic('eye-off', 's12')}≤${un(uRange[1])}</span>`, 'res')
      : cell(bar(u / MAXU, 'un2'), un(u), 'res');
    return `<div class="r ${top ? 'top' : ''}">
      <span class="nm"><u>${name}</u></span>
      ${w ? cell(hatch(wr[0], wr[1], 0.5), `<span class="unk">${ic('eye-off', 's12')}${Math.round(wr[0] * 100)}–${Math.round(wr[1] * 100)}%</span>`) : cell(bar(wt / 0.5, 'cap'), pc(wt))}
      ${cell(bar(ab, 'cap2'), pc(ab))}
      ${chances}
      ${cell(bar(1 - st, 'gp'), pc(1 - st))}
      ${last}
    </div>`;
  };
  const grp = (icon, label, rows) => `<div class="g">${ic(icon, 's14')}${label}</div>${rows}`;
  const sorted = (a) => [...a].sort((x, y) => (x[5] === 'item') - (y[5] === 'item') || y[7] - x[7]);
  const mis = sorted(D.mis), lab = sorted(D.lab);
  const top = new Set(mis.slice(0, 2).map((r) => r[0]));
  const labFirst = `<div class="r feed">
      <span class="nm"><u>${LAB_FIRST[0]}</u></span>
      ${cell(bar(LAB_FIRST[1] / 0.5, 'cap'), pc(LAB_FIRST[1]))}
      <span class="c"><span class="t3">any capability</span></span>
      <span class="c"><span class="t3">—</span></span>
      ${cell(bar(1 - LAB_FIRST[2], 'gp'), pc(1 - LAB_FIRST[2]))}
      <span class="c res"><span class="link sm">Loss-of-control risk ${ic('chevron-right', 's12')}</span></span>
    </div>`;

  const main = document.getElementById('main');
  main.style.position = 'relative';
  main.insertAdjacentHTML('beforeend', `
  <style>
    .scrim { position: absolute; inset: 0; background: rgba(7,10,16,.72); z-index: 20; }
    .drawer { position: absolute; top: 0; right: 0; bottom: 0; width: 62%; z-index: 21; display: flex; flex-direction: column; background: var(--panel); border-left: 1px solid var(--line-2); box-shadow: -18px 0 40px rgba(0,0,0,.5); }
    .drawer .dh { display: flex; align-items: center; gap: 12px; padding: 16px 22px; border-bottom: 1px solid var(--line); font-size: 18px; font-weight: 700; color: #fff; }
    .drawer .dh svg { color: var(--text-2); }
    .drawer .dh .sp { flex: 1; }
    .drawer .x { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--line-2); color: var(--text-2); }
    .tbl { padding: 6px 22px 0; flex: 1; min-height: 0; overflow: hidden; }
    .th, .r { display: grid; grid-template-columns: 250px repeat(5, minmax(0, 1fr)); gap: 0 14px; align-items: center; }
    .th { padding: 10px 0 8px; font: 650 11.5px var(--sans); letter-spacing: .06em; text-transform: uppercase; color: var(--text-3); border-bottom: 1px solid var(--line); }
    .th .o { color: var(--text-2); font: 600 15px var(--mono); margin-right: 6px; letter-spacing: 0; }
    .g { display: flex; align-items: center; gap: 8px; padding: 24px 0 8px; font: 700 12px var(--sans); letter-spacing: .08em; text-transform: uppercase; color: var(--text-2); }
    .r { padding: 15px 0; border-bottom: 1px solid var(--line); font-size: 14px; color: var(--text); }
    .r .nm { color: #fff; font-weight: 500; }
    .r.top { background: rgba(233,180,76,.07); box-shadow: -22px 0 0 rgba(233,180,76,.07), 22px 0 0 rgba(233,180,76,.07); }
    .r.top .nm { font-weight: 700; }
    .r.feed { background: var(--panel-2); box-shadow: -22px 0 0 var(--panel-2), 22px 0 0 var(--panel-2); }
    .c { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .c .n { font: 600 13px var(--mono); color: #fff; min-width: 64px; text-align: right; white-space: nowrap; }
    .c .un { color: var(--text-3); font-weight: 500; margin-left: 2px; font-size: 11px; }
    .c.res .n { font-size: 14px; }
    .bx { position: relative; flex: 1; height: 10px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); min-width: 30px; }
    .bx i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; background: var(--text-3); }
    .bx.cap i { background: var(--cap, #9b6be0); } .bx.cap2 i { background: #7f9fd6; } .bx.ch i { background: #5d7fae; }
    .bx.gp i { background: var(--saf); } .bx.un2 i { background: var(--warn); }
    .bx.wide i { top: 1px; bottom: 1px; background: repeating-linear-gradient(135deg, rgba(233,180,76,.5) 0 5px, rgba(233,180,76,.12) 5px 10px); box-shadow: inset 0 0 0 1px rgba(233,180,76,.6); }
    .unk { display: inline-flex; align-items: center; gap: 4px; color: var(--warn); font: 600 12.5px var(--mono); }
    .mu { display: flex; align-items: center; gap: 12px; padding: 12px 0; }
    .drawer .ft { display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line); font-size: 14px; color: var(--text-2); }
    .drawer .ft .sp { flex: 1; } .drawer .ft b { color: #fff; font-weight: 650; }
  </style>
  <div class="scrim"></div>
  <div class="drawer">
    <div class="dh">${ic('triangle-alert', 's18')}Harmful acts · Agent-1-2.5 at AI staff work<span class="sp"></span><span class="x">${ic('circle-x', 's16')}</span></div>
    <div class="tbl">
      <div class="th"><span>Act</span><span>Would try</span><span><span class="o">×</span>Able to</span><span><span class="o">×</span>Chances / yr</span><span><span class="o">×</span>Gets past safeguards</span><span><span class="o">=</span>Unstopped / yr</span></div>
      ${grp('drama', 'Misbehaviour', mis.map((d) => row(d, top.has(d[0]))).join(''))}
      ${grp('lock', 'Against the lab', labFirst + lab.map((d) => row(d)).join(''))}
      ${grp('users', 'Misuse by people', `<div class="mu"><span class="t3">None</span><span class="link sm">Products ${ic('chevron-right', 's12')}</span></div>`)}
    </div>
    <div class="ft">${ic('shield', 's16')}<span>Safeguards here: <b>none</b></span><span class="sp"></span><span class="link sm">Safeguards ${ic('chevron-right', 's12')}</span></div>
  </div>`);
})();
