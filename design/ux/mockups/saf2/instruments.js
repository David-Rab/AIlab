// SAFETY › Instruments (L2): what you can see with, on the picked model. Merges the old Instruments tab, the right half of
// the old Model tab (In tests vs in real use) and the deep looks of the old Incidents tab. Main limits and history bars live
// in tooltips; investing in seeing is in RESEARCH (programmes) and LAB (staff), so this tab only links there.
(function () {
  const { ic } = window.C;
  const MAX = 1, X = (v) => (Math.min(v, MAX) / MAX) * 100;
  const pc = (v) => Math.round(v * 100) + '%';
  // instrumentsGrid rows on Agent-1-2.5 (best guess, 90% range): all validated on this model, Jul 14
  const INS = [
    { n: 'Propensity evals', kind: 'Tests', icon: 'clipboard-check', est: 0.54, lo: 0.32, hi: 0.76 },
    { n: 'Linear probes', kind: 'Internals', icon: 'scan-eye', est: 0.39, lo: 0.23, hi: 0.55 },
    { n: 'CoT monitor', kind: 'Reasoning', icon: 'message-square-text', est: 0.39, lo: 0.23, hi: 0.55 },
    { n: 'Noise-injection elicitation', kind: 'Internals', icon: 'scan-eye', est: 0.24, lo: 0.14, hi: 0.34 },
  ];
  const HG = [['Scheming', 0.67], ['Power seeking', 0.65], ['Alignment faking', 0.65], ['Sandbagging', 0.64], ['Successor alignment to self', 0.56], ['Collusion', 0.56]];
  const TV = [['Scheming scenarios', 1, 0.007, 0.62], ['Sabotage scenarios', 3, 0.04, 1], ['Agent stress tests', 6, 0.10, 1], ['Reward-hacking tasks', 5, 0.08, 1]];
  const LOOKS = [['Agent-1-2.4', 'Successor alignment to self', 'Successor alignment to self 9% → 13%'], ['Agent-1-2.3', 'Scheming, Power seeking', 'Power seeking 12% → 14%'], ['Agent-1-2.1', 'Eval awareness', 'found nothing new']];

  const row = (i) => {
    const wide = i.hi - i.lo > 0.3;
    return `<div class="ir">
      <span class="in">${ic(i.icon, 's18')}<span class="nm"><u>${i.n}</u><span class="kd">${i.kind}</span></span></span>
      <div class="rb"><span class="rg ${wide ? 'wide' : ''}" style="left:${X(i.lo)}%;width:${X(i.hi) - X(i.lo)}%"></span>${wide ? '' : `<span class="bg" style="left:${X(i.est)}%"></span>`}</div>
      <span class="rv ${wide ? 'unk' : ''}">${wide ? ic('eye-off', 's12') : `<b>${pc(i.est)}</b>`}<span class="${wide ? '' : 't3'}">${pc(i.lo)}–${pc(i.hi)}</span></span>
      <span class="vl">${ic('check', 's12')}<u>validated</u> Jul 14</span>
    </div>`;
  };

  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <style>
    .ig { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; }
    .ins { display: flex; flex-direction: column; } .ins .sets { margin-top: auto; }
    .lcol { display: flex; flex-direction: column; gap: 14px; min-height: 0; } .lcol > .card:last-child { flex: 1; } .ins .sets { margin-top: 0; }
    .axs, .ir, .lr { display: grid; grid-template-columns: 270px minmax(0, 1fr) 110px 120px; gap: 18px; align-items: center; padding: 0 20px; }
    .axs { padding-top: 14px; padding-bottom: 4px; font: 11.5px var(--mono); color: var(--text-3); }
    .axs .ax { position: relative; height: 14px; grid-column: 2; } .axs .ax span { position: absolute; transform: translateX(-50%); }
    .ir, .lr { padding-top: 13px; padding-bottom: 13px; border-top: 1px solid var(--line); }
    .in { display: flex; align-items: center; gap: 12px; } .in svg { color: var(--text-3); flex: none; }
    .nm { display: flex; flex-direction: column; gap: 2px; font-size: 15px; font-weight: 650; color: #fff; }
    .kd { font-size: 12px; font-weight: 500; color: var(--text-3); }
    .rb { position: relative; height: 18px; background: var(--bg-2); border-radius: 4px; box-shadow: inset 0 0 0 1px var(--line); }
    .rb .rg { position: absolute; top: 2px; bottom: 2px; border-radius: 3px; background: rgba(155,107,224,.55); }
    .rb .rg.wide { background: repeating-linear-gradient(135deg, rgba(233,180,76,.45) 0 5px, rgba(233,180,76,.1) 5px 10px); box-shadow: inset 0 0 0 1px rgba(233,180,76,.6); }
    .rb .bg { position: absolute; top: -3px; bottom: -3px; width: 3px; margin-left: -1px; background: #fff; border-radius: 1px; }
    .rb .cv { position: absolute; top: 2px; bottom: 2px; left: 0; border-radius: 3px; background: rgba(34,163,148,.6); }
    .rv { display: inline-flex; gap: 6px; align-items: center; font: 600 13px var(--mono); color: #fff; white-space: nowrap; } .rv b { font-size: 14px; }
    .rv.unk { color: var(--warn); }
    .vl { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-3); white-space: nowrap; } .vl svg { color: var(--good); }
    .sets { display: flex; align-items: center; gap: 22px; padding: 16px 20px; border-top: 1px solid var(--line); margin-top: auto; font-size: 13px; color: var(--text-2); flex-wrap: wrap; }
    .sets .tg2 { display: inline-flex; align-items: center; gap: 8px; }
    .tgl { padding: 2px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; border: 1px solid var(--line-2); color: var(--text-3); background: var(--panel-2); }
    .tgl.on { color: var(--good); border-color: rgba(60,200,140,.5); background: rgba(60,200,140,.1); }
    .lnk { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 6px; border: 1px dashed var(--line-2); font-size: 12.5px; color: #cfe3ff; white-space: nowrap; }
    .side { display: flex; flex-direction: column; gap: 14px; min-height: 0; }
    .hgr { display: grid; grid-template-columns: 190px minmax(0, 1fr) 46px; gap: 12px; align-items: center; padding: 10px 18px; font-size: 14px; color: var(--text); }
    .hgr .b { position: relative; height: 12px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); }
    .hgr .b i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; background: var(--saf); }
    .hgr .b .l50 { position: absolute; left: 50%; top: -5px; bottom: -5px; border-left: 2px dashed rgba(255,255,255,.55); }
    .hgr b { font: 600 13px var(--mono); color: #fff; text-align: right; }
    .hgs { padding: 8px 0 12px; }
    .hgl { display: grid; grid-template-columns: 190px minmax(0,1fr) 46px; gap: 12px; padding: 0 18px; font: 11.5px var(--mono); color: var(--text-3); } .hgl span { grid-column: 2; padding-left: calc(50% - 12px); }
    .hl { display: flex; align-items: baseline; gap: 14px; padding: 10px 18px 4px; font-size: 14px; color: var(--text-2); }
    .hl .big2 { font: 700 26px var(--mono); color: #fff; } .hl .r { font: 500 12.5px var(--mono); color: var(--text-3); }
    .hl .x { font: 700 26px var(--mono); color: var(--warn); }
    .tvr { display: grid; grid-template-columns: 150px minmax(0, 1fr) 118px; gap: 12px; align-items: center; padding: 11px 18px; font-size: 13.5px; color: var(--text-2); }
    .tvb { position: relative; height: 16px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); }
    .tvb .t { position: absolute; top: 4px; bottom: 4px; left: 0; border-radius: 2px; background: #6c86b0; }
    .tvb .r { position: absolute; top: 2px; bottom: 2px; border-radius: 3px; border: 1px dashed rgba(155,107,224,.9); background: rgba(155,107,224,.22); }
    .tvv { font: 600 12.5px var(--mono); color: #fff; text-align: right; white-space: nowrap; } .tvv span { color: var(--text-3); font-weight: 500; }
    .tvl { display: flex; gap: 16px; padding: 4px 18px 12px; font-size: 12px; color: var(--text-3); }
    .tvl i { display: inline-block; width: 16px; height: 8px; border-radius: 2px; margin-right: 6px; }
    .lk { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 16px 18px; border-top: 1px solid var(--line); font-size: 13.5px; color: var(--text-2); }
    .lk .m { font-weight: 650; color: #fff; } .lk .tr { color: var(--text-3); } .lk b { font: 600 12.5px var(--mono); color: #fff; }
    .lkh { display: flex; align-items: center; gap: 10px; padding: 0 18px 10px; font-size: 13px; color: var(--text-2); }
    .dlf { padding: 12px 18px 16px; border-top: 1px solid var(--line); }
  </style>
  <div class="ig">
    <div class="lcol">
    <div class="card ins">
      <div class="hd"><span class="ttl">${ic('scan-eye', 's16')}Instruments on ${SD.model.name}</span></div>
      <div class="axs"><span></span><div class="ax">${[0, 0.25, 0.5, 0.75, 1].map((v) => `<span style="left:${X(v)}%">${pc(v)}</span>`).join('')}</div></div>
      ${INS.map(row).join('')}
      <div class="lr">
        <span class="in">${ic('activity', 's18')}<span class="nm"><u>Real-use logs</u><span class="kd">Logs</span></span></span>
        <div class="rb"><span class="cv" style="width:28%"></span></div>
        <span class="rv"><b>28%</b><span class="t3">watched</span></span><span></span>
      </div>
      <div class="sets">
        <span class="tg2"><u>Validate on each new model</u><span class="tgl on">On</span></span>
        <span class="tg2"><u>Validate methods</u><span class="tgl">Off</span></span>
        <span class="sp"></span>
        <span class="lnk">${ic('flask-conical', 's12')}Safety programmes ${ic('chevron-right', 's12')}</span>
        <span class="lnk">${ic('users', 's12')}Safety staff ${ic('chevron-right', 's12')}</span>
      </div>
    </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('target', 's16')}Hidden goals you can read</span></div>
        <div class="hgs">
          ${HG.map(([n, v]) => `<div class="hgr"><u>${n}</u><div class="b"><i style="width:${v * 100}%"></i><span class="l50"></span></div><b>${pc(v)}</b></div>`).join('')}
          <div class="hgl"><span>50%</span></div>
        </div>
      </div>
    </div>
    <div class="side">
      <div class="card">
        <div class="hd"><span class="ttl">${ic('flask-conical', 's16')}<u>In tests vs real use</u></span><span class="sp"></span><span class="q">alignment evals, Jul 4</span></div>
        <div class="hl"><span>${ic('eye', 's14')} <u>Notices tests</u></span><span class="big2">30%</span><span class="r">23–37%</span><span class="sp"></span><span>misbehaves</span><span class="x">×1.2–5.9</span><span>in real use</span></div>
        <div style="padding-top:6px">${TV.map(([n, k, lo, hi]) => `<div class="tvr"><u>${n}</u><div class="tvb"><i class="t" style="width:${k / 40 * 100}%"></i><i class="r" style="left:${lo * 100}%;width:${(hi - lo) * 100}%"></i></div><span class="tvv">${k} of 40 <span>${pc(lo)}–${pc(hi)}</span></span></div>`).join('')}</div>
        <div class="tvl"><span><i style="background:#6c86b0"></i>in tests</span><span><i style="border:1px dashed rgba(155,107,224,.9);background:rgba(155,107,224,.22)"></i>likely in real use</span></div>
      </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('search', 's16')}<u>Deep looks</u></span><span class="sp"></span><span class="chip good">${ic('check', 's12')}Disagreements: none</span></div>
        <div class="lkh"><span>none open</span></div>
        ${LOOKS.map(([m, t, r]) => `<div class="lk"><span class="m">${m}</span><span class="tr">${t}</span><b>${r}</b></div>`).join('')}
        <div class="dlf"><span class="btn">${ic('search', 's14')}Look into this model</span></div>
      </div>
    </div>
  </div>`);
})();
