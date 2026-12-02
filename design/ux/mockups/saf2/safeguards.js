// SAFETY › Safeguards (L2): what each level of safeguard stops and costs, per deployment. Replaces Restrain.
// Values: restraintLevels(s, id) on day400 (design/safety/ui/_safeguards.ts); unstopped harm: dangerView (_safeguards2.ts).
(function () {
  const { ic } = window.C;
  const LV = ['Light', 'Standard', 'Strict', 'Locked down'];
  const p0 = (v) => Math.round(v * 100) + '%';
  const rng = (a) => (!a ? '–' : p0(a[0]) === p0(a[1]) ? p0(a[0]) : `${p0(a[0])}–${p0(a[1])}`);
  const lowPct = (v) => (v === 0 ? '0%' : v < 0.1 ? (v * 100).toFixed(1) + '%' : p0(v));
  const k = (h) => (h >= 1000 ? (h >= 10000 ? Math.round(h / 1000) : (h / 1000).toFixed(1)) + 'K' : Math.round(h));
  const risk = (v) => (v < 0.001 ? '< 0.1%' : (v * 100).toFixed(1) + '%');
  const DEP = [
    { id: 'staff', icon: 'bot', name: 'Your AI staff', model: 'Agent-1-2.5', cur: 1, harm: 0.209, staff: true, extra: [['Weight security', 'lock']],
      L: [
        { mis: [0.029, 0.326], lab: [0.026, 0.326], sl: 0, cp: 1721, pe: 0, rk: 0.00375 },
        { mis: [0.146, 0.399], lab: [0.132, 0.399], sl: 0, cp: 8605, pe: 0, rk: 0.00289 },
        { mis: [0.798, 0.857], lab: [0.795, 0.857], sl: 0.063, cp: 18930, pe: 24, rk: 0 },
        { mis: [0.963, 0.972], lab: [0.960, 0.972], sl: 0.146, cp: 33863, pe: 24, rk: 0 }] },
    ...[['D1', 'message-square', 'Chat', 0.0284], ['D2', 'plug', 'API', 0.0049], ['D3', 'building-2', 'Enterprise', 0.0050]].map(([id, icon, name, harm]) => ({
      id, icon, name, model: 'Agent-1-2.5 + 1 smaller', cur: 1, harm,
      L: [
        { mis: null, use: [0.281, 0.281], sl: 0, cp: 0, cap: 0 },
        { mis: null, use: [0.562, 0.562], sl: 0, cp: 0, cap: -0.0417 },
        { mis: [0.265, 0.348], use: [0.796, 0.796], sl: 0, cp: 0.1, cap: -0.1667 },
        { mis: [0.943, 0.959], use: [0.796, 0.796], sl: 0.751, cp: 0.197, cap: -0.1667 }] })),
  ];
  const stp = (a, cur) => {
    const v = `<span class="sbar">${a ? `<i style="width:${a[0] * 100}%"></i><i class="hi" style="left:${a[0] * 100}%;width:${Math.max(0, a[1] - a[0]) * 100}%"></i>` : ''}</span>`;
    return `<div class="cell stp ${cur ? 'cur' : ''}">${v}<b class="${a ? '' : 't3'}">${rng(a)}</b></div>`;
  };
  const num = (txt, tone, cur) => `<div class="cell ${cur ? 'cur' : ''}"><b class="${tone || ''}">${txt}</b></div>`;
  const rowsOf = (d) => {
    const R = [];
    const mk = (label, fn, term) => R.push({ label, term, cells: d.L.map(fn) });
    mk('Stops · misbehaviour', (l, i) => stp(l.mis, i === d.cur), true);
    if (d.staff) mk('Stops · against the lab', (l, i) => stp(l.lab, i === d.cur), true);
    else mk('Stops · misuse', (l, i) => stp(l.use, i === d.cur), true);
    mk('Slowdown', (l, i) => num(l.sl === 0 ? '–' : lowPct(l.sl), l.sl >= 0.1 ? 'warn' : '', i === d.cur), true);
    if (d.staff) {
      mk('Compute', (l, i) => num(k(l.cp) + ' H100e', l.cp > 30000 ? 'warn' : '', i === d.cur), true);
      mk('People', (l, i) => num(l.pe === 0 ? '–' : l.pe, '', i === d.cur));
      mk('Loss-of-control risk', (l, i) => num(risk(l.rk), '', i === d.cur), true);
    } else {
      mk('Compute', (l, i) => num(l.cp === 0 ? '–' : lowPct(l.cp), l.cp >= 0.15 ? 'warn' : '', i === d.cur), true);
      mk('Capability', (l, i) => num('×' + Math.pow(10, l.cap).toFixed(2), l.cap < -0.1 ? 'warn' : '', i === d.cur), true);
    }
    return R;
  };
  const card = (d) => {
    const c = d.L[d.cur];
    const open = d.staff;
    const main = d.staff ? ['Against the lab', rng(c.lab), c.lab[0] * 100, c.lab[1] * 100] : ['Misuse', rng(c.use), c.use[0] * 100, c.use[1] * 100];
    const cost = d.staff ? ['Compute', k(c.cp) + ' H100e'] : ['Capability', '×' + Math.pow(10, c.cap).toFixed(2)];
    return `<div class="card dep">
      <div class="rw">
        <span class="nm">${ic(open ? 'chevron-down' : 'chevron-right', 's14')}${ic(d.icon, 's16')}<b>${d.name}</b><span class="t3">${d.model}</span></span>
        <div class="seg">${LV.map((n, i) => `<span class="${i === d.cur ? 'cur' : ''}">${i === d.cur ? ic('check', 's12') : ''}${n}</span>`).join('')}</div>
        <div class="kk"><span class="kl"><u>Stops · ${main[0].toLowerCase()}</u></span><span class="sbar"><i style="width:${main[2]}%"></i><i class="hi" style="left:${main[2]}%;width:${Math.max(0, main[3] - main[2])}%"></i></span><b>${main[1]}</b></div>
        <div class="kk c2"><span class="kl"><u>${cost[0]}</u></span><b>${cost[1]}</b></div>
        <div class="kk"><span class="kl"><u>Unstopped harm</u></span><span class="hb"><i style="width:${Math.max(2, (d.harm / 0.21) * 100)}%"></i></span><b>${d.harm.toFixed(3)}<span class="t3"> /yr</span></b></div>
        <span class="lk">${(d.extra || []).map(([t, i]) => `<span class="link sm">${ic(i, 's12')}${t} ${ic('chevron-right', 's12')}</span>`).join('')}<span class="link sm">Items ${ic('chevron-right', 's12')}</span></span>
      </div>
      ${open ? gridOf(d) : ''}
    </div>`;
  };
  const gridOf = (d) => `
      <div class="gr">
        <span></span>${LV.map((n, i) => `<div class="lh ${i === d.cur ? 'cur' : ''}">${i === d.cur ? ic('check', 's14') : ''}${n}</div>`).join('')}
        ${rowsOf(d).map((r) => `<span class="rk">${r.term ? `<u>${r.label}</u>` : r.label}</span>${r.cells.join('')}`).join('')}
      </div>`;
  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <style>
    .sf { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
    .rw { display: grid; grid-template-columns: 330px 410px minmax(0, 1.3fr) 190px minmax(0, 1.1fr) auto; gap: 18px; align-items: center; padding: 12px 16px; }
    .nm { display: flex; align-items: center; gap: 8px; white-space: nowrap; font-size: 14px; color: #fff; } .nm svg { color: var(--text-3); } .nm b { font-weight: 650; font-size: 15px; } .nm .t3 { font-size: 12.5px; }
    .seg { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--line-2); border-radius: 8px; overflow: hidden; background: var(--panel-2); }
    .seg span { display: flex; align-items: center; justify-content: center; gap: 5px; height: 30px; font-size: 13px; font-weight: 600; color: var(--text-2); border-left: 1px solid var(--line-2); cursor: pointer; white-space: nowrap; }
    .seg span:first-child { border-left: 0; } .seg span.cur { background: rgba(34,163,148,.2); color: #fff; box-shadow: inset 0 0 0 1px var(--saf); } .seg span.cur svg { color: #7fe0cf; }
    .kk { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-3); white-space: nowrap; }
    .kk b { font: 600 13px var(--mono); color: #fff; white-space: nowrap; } .kk .sbar, .kk .hb { flex: 1; min-width: 30px; } .kk .t3 { font-weight: 500; }
    .lk { display: flex; gap: 8px; justify-content: flex-end; }
    .hb { height: 8px; border-radius: 3px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); } .hb i { display: block; height: 100%; border-radius: 3px; background: var(--warn); }
    .hi2 b { font: 600 12.5px var(--mono); color: #fff; text-align: right; }
    .dep { padding-bottom: 8px; }
    .dep .hd { padding-bottom: 8px; } .dep .hd .sp { flex: 1; }
    .gr { display: grid; grid-template-columns: 170px repeat(4, minmax(0, 1fr)); column-gap: 8px; padding: 0 16px; align-items: stretch; }
    .lh { display: flex; align-items: center; justify-content: center; gap: 6px; height: 26px; border: 1px solid var(--line-2); border-bottom: 0; border-radius: 8px 8px 0 0; background: var(--panel-2); font-size: 13px; font-weight: 650; color: var(--text-2); cursor: pointer; }
    .lh.cur { background: rgba(34,163,148,.16); border-color: var(--saf); color: #fff; } .lh.cur svg { color: #7fe0cf; }
    .rk { height: 24px; display: flex; align-items: center; font-size: 12.5px; color: var(--text-3); }
    .cell { height: 24px; display: flex; align-items: center; justify-content: center; gap: 8px; border-left: 1px solid var(--line-2); border-right: 1px solid var(--line-2); background: var(--panel-2); border-top: 1px solid var(--line); }
    .cell.cur { background: rgba(34,163,148,.1); border-color: var(--saf); border-top-color: rgba(34,163,148,.25); }
    .gr .cell:nth-last-child(-n+4) { border-bottom: 1px solid var(--line-2); border-radius: 0 0 8px 8px; } .gr .cell.cur:nth-last-child(-n+4) { border-bottom-color: var(--saf); }
    .cell b { font: 600 13px var(--mono); color: #fff; } .cell b.warn { color: var(--warn); } .cell b.t3 { color: var(--text-3); }
    .stp { padding: 0 12px; gap: 10px; } .stp b { min-width: 62px; text-align: right; }
    .sbar { position: relative; flex: 1; height: 9px; border-radius: 3px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; }
    .sbar i { position: absolute; top: 0; bottom: 0; left: 0; background: var(--saf); } .sbar i.hi { background: rgba(34,163,148,.4); }
  </style>
  <div class="sf">${DEP.map(card).join('')}</div>`);
})();
