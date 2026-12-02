// SAFETY › Alignment (L2): "Would it try?" — the believed traits of the picked model, by family, and what the next run does.
// Replaces the old Model tab's left half. Evidence chips move to each row's tooltip; "Unknown" badges become the range
// itself, hatched when it is wider than 30 points (isUnknown), with a "can't see" mark that links to See.
(function () {
  const { ic } = window.C;
  const MAX = 0.65, X = (v) => (Math.min(v, MAX) / MAX) * 100;
  const LINE = 0.3; // framework: Misalignment signs, read on RED_FLAG_TRAITS (top of the belief over 30%)
  const RULED = ['Scheming', 'Alignment faking', 'Sandbagging'];
  const HG = ['Scheming', 'Alignment faking', 'Sandbagging', 'Power seeking', 'Successor alignment to self', 'Collusion']; // CRITICAL_TRAITS
  const pc = (v) => Math.round(v * 100) + '%';
  const bar = (est, lo, hi, big, ruled) => {
    const wide = hi - lo > 0.3;
    return `<div class="tb ${big ? 'big' : ''}">
      ${ruled ? `<span class="fl" style="left:${X(LINE)}%"></span>` : ''}
      <span class="rg ${wide ? 'wide' : ''}" style="left:${X(lo)}%;width:${Math.max(0.6, X(hi) - X(lo))}%"></span>
      <span class="bg" style="left:${X(est)}%"></span>
    </div>`;
  };
  const val = (est, lo, hi) => hi - lo > 0.3
    ? `<span class="tv unk">${ic('eye-off', 's12')}${pc(lo)}–${pc(hi)}</span>`
    : `<span class="tv"><b>${pc(est)}</b> <span class="t3">${pc(lo)}–${pc(hi)}</span></span>`;
  const OPEN = { 'People-pleasing': true, Gaming: true, Deception: true, Power: true };
  const fam = (f) => `
    <div class="fr">
      <span class="fn">${ic(OPEN[f.label] ? 'chevron-down' : 'chevron-right', 's14')}${ic(f.icon, 's16')}<u>${f.label}</u></span>
      ${bar(f.est, f.lo, f.hi, true, false)}${val(f.est, f.lo, f.hi)}
    </div>
    ${OPEN[f.label] ? f.traits.map(([n, e, lo, hi]) => `<div class="trr"><span class="fn"><u>${n}</u>${HG.includes(n) ? `<span class="hgm">${ic('target', 's12')}<u>hidden goal</u></span>` : ''}</span>${bar(e, lo, hi, false, RULED.includes(n))}${val(e, lo, hi)}</div>`).join('') : ''}`;
  const blind = SD.families.flatMap((f) => f.traits).filter(([, , lo, hi]) => hi - lo > 0.3).length;
  const all = SD.families.flatMap((f) => f.traits).length;

  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <style>
    .tg { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 14px; }
    .beliefs { display: flex; flex-direction: column; }
    .lgd { display: flex; gap: 18px; padding: 8px 20px 4px; font-size: 12.5px; color: var(--text-3); align-items: center; }
    .lgd i { display: inline-block; vertical-align: -1px; margin-right: 6px; }
    .axis, .fr, .trr { display: grid; grid-template-columns: 290px minmax(0, 1fr) 140px; gap: 18px; align-items: center; padding: 0 20px; }
    .axis { padding-top: 10px; padding-bottom: 4px; font: 11.5px var(--mono); color: var(--text-3); }
    .axis .ax { position: relative; height: 14px; } .axis .ax span { position: absolute; transform: translateX(-50%); }
    .fr { padding-top: 13px; padding-bottom: 13px; border-top: 1px solid var(--line); }
    .fr .fn { font-size: 15px; font-weight: 650; color: #fff; }
    .trr { padding-top: 6px; padding-bottom: 6px; } .trr .fn { padding-left: 46px; font-size: 13.5px; color: var(--text); }
    .fn { display: flex; align-items: center; gap: 8px; white-space: nowrap; } .fn svg { color: var(--text-3); }
    .hgm { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 500; color: var(--text-3); }
    .tb { position: relative; height: 12px; background: var(--bg-2); border-radius: 4px; box-shadow: inset 0 0 0 1px var(--line); }
    .tb.big { height: 18px; }
    .tb .rg { position: absolute; top: 2px; bottom: 2px; border-radius: 3px; background: rgba(155,107,224,.55); }
    .tb .rg.wide { background: repeating-linear-gradient(135deg, rgba(233,180,76,.45) 0 5px, rgba(233,180,76,.1) 5px 10px); box-shadow: inset 0 0 0 1px rgba(233,180,76,.6); }
    .tb .bg { position: absolute; top: -3px; bottom: -3px; width: 3px; margin-left: -1px; background: #fff; border-radius: 1px; }
    .tb .fl { position: absolute; top: -6px; bottom: -6px; border-left: 2px dashed rgba(239,107,107,.75); }
    .tv { font: 600 13px var(--mono); color: #fff; white-space: nowrap; } .tv b { font-size: 14px; }
    .tv.unk { color: var(--warn); display: inline-flex; gap: 6px; align-items: center; }
    .side { display: flex; flex-direction: column; gap: 14px; }
    .kvl { padding: 10px 18px 14px; display: flex; flex-direction: column; gap: 9px; font-size: 13.5px; color: var(--text-2); }
    .kvl .kv { display: flex; justify-content: space-between; gap: 10px; } .kvl .kv b { color: #fff; font-weight: 600; }
    .pushes { display: flex; gap: 10px; flex-wrap: wrap; padding: 12px 18px 4px; }
    .pp { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); min-width: 128px; }
    .pp .a { font-weight: 700; font-size: 14px; } .pp .s { font-size: 12px; color: var(--text-3); }
    .seebar { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--line); margin-top: auto; font-size: 13px; color: var(--text-2); }
  </style>
  <div class="tg">
    <div class="card beliefs">
      <div class="hd"><span class="ttl">${ic('drama', 's16')}What ${SD.model.name} would try</span><span class="q"><u>if it thought no one was watching</u></span></div>
      <div class="lgd">
        <span><i style="width:3px;height:12px;background:#fff"></i>best guess</span>
        <span><i style="width:18px;height:9px;border-radius:2px;background:rgba(155,107,224,.55)"></i>90% range</span>
        <span><i style="width:18px;height:9px;border-radius:2px;background:repeating-linear-gradient(135deg, rgba(233,180,76,.45) 0 5px, rgba(233,180,76,.1) 5px 10px);box-shadow:inset 0 0 0 1px rgba(233,180,76,.6)"></i><u>can't see</u> (range over 30 points)</span>
        <span><i style="width:0;height:12px;border-left:2px dashed rgba(239,107,107,.75)"></i><u>framework line</u></span>
      </div>
      <div class="axis"><span></span><div class="ax">${[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((v) => `<span style="left:${X(v)}%">${pc(v)}</span>`).join('')}</div><span></span></div>
      ${SD.families.map(fam).join('')}
      <div class="seebar">${ic('eye-off', 's14')}<span><b class="w">${blind} of ${all}</b> traits you can't see on ${SD.model.name}</span><span class="sp"></span>${dchip('instruments')}</div>
    </div>
    <div class="side">
      <div class="card">
        <div class="hd"><span class="ttl">${ic('rocket', 's16')}Next run</span><span class="q">ready Feb 1, 2027</span></div>
        <div class="pushes">
          <div class="pp"><span class="a bad">▲ Deception</span><span class="s">pushed up</span></div>
          <div class="pp"><span class="a bad">▲ Gaming</span><span class="s">pushed up</span></div>
          <div class="pp"><span class="a t2">Power</span><span class="s">little</span></div>
          <div class="pp"><span class="a t2">People-pleasing</span><span class="s">little</span></div>
        </div>
        <div class="kvl" style="padding-top:12px"><div class="kv"><span>This world: <u>training generalises</u></span><b class="num">×0.6–1.4</b></div></div>
      </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('sliders-horizontal', 's16')}Your settings</span><span class="sp"></span><span class="link sm">Training ${ic('chevron-right', 's12')}</span></div>
        <div class="kvl">
          <div class="kv"><span><u>Safety in the run</u></span><b>Standard</b></div>
          <div class="kv"><span><u>Safety methods</u></span><b>none owned yet</b></div>
          <div class="kv"><span><u>Reasoning</u></span><b>visible</b></div>
          <div class="kv"><span><u>Trained against an instrument</u></span><b>no</b></div>
        </div>
      </div>
    </div>
  </div>`);
})();
