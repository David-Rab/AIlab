// SAFETY › Framework (L2): "Hold or stop" reworked. Status strip, one ladder row per rule (skill vs the rule's line),
// release checks, stop using a model. Prose becomes icons and dotted-underlined terms.
// Sources: frameworkRuleRows(s,'V27') (skill, level, medianExpert, bestHuman, minLevel, evidence, top, able), safetyView(s).framework
// (evalDepth, evaluator, holds), stopPreview(s,'V27') (design/safety/ui/_framework.json), safetyModels(s) (jobs, products).
(function () {
  const { ic } = window.C;
  const MAX = 12; // as the current ruler: max(12, skill+.5, line+.5)
  const X = (L) => Math.min(100, (L / MAX) * 100);
  const MED = 8.8, BEST = 10, SK = { BIO: 4.9, CYBER: 4.7, RSCH: 4.4 };
  const REQ = { standard: ['shield', 'Standard'], strict: ['shield', 'Strict'], suite: ['clipboard-check', 'Evals'], external: ['building-2', 'External'], look: ['search', 'Deep look'] };
  const req = (k) => `<span class="rq">${ic(REQ[k][0], 's14')}<u>${REQ[k][1]}</u></span>`;
  const RULES = [
    { n: 'AI R&D: Critical', holds: 'training', skill: SK.RSCH, line: 10, min: 'strict', ev: ['suite', 'external', 'look'] },
    { n: 'Bio: High', holds: 'launch', skill: SK.BIO, line: 8.8, min: 'standard', ev: ['suite'] },
    { n: 'Bio: Critical', holds: 'launch', skill: SK.BIO, line: 10, min: 'strict', ev: ['suite', 'external'] },
    { n: 'Cyber: High', holds: 'launch', skill: SK.CYBER, line: 8.8, min: 'standard', ev: ['suite'] },
    { n: 'Cyber: Critical', holds: 'launch', skill: SK.CYBER, line: 10, min: 'strict', ev: ['suite', 'external'] },
  ];
  const stepper = (v) => `<span class="stp"><span class="sb">${ic('minus', 's12')}</span><b>${v.toFixed(1)}</b><span class="sb">${ic('plus', 's12')}</span></span>`;
  const holdIc = (h) => `<span class="hi">${ic(h === 'training' ? 'cpu' : 'rocket', 's16')}<u>${h === 'training' ? 'Training' : 'Launches'}</u></span>`;
  const chip = '<span class="chip">not reached</span>';
  const row = (r) => `
    <div class="rr">
      <span class="rn">${r.n}</span>
      ${holdIc(r.holds)}
      <div class="lad"><i class="med" style="left:${X(MED)}%"></i><i class="best" style="left:${X(BEST)}%"></i><i class="sk" style="width:${X(r.skill)}%"></i><i class="ln" style="left:${X(r.line)}%"></i></div>
      <span class="sv">${r.skill.toFixed(1)}</span>
      <span class="reqs">${req(r.min)}${r.ev.map(req).join('')}</span>
      ${stepper(r.line)}
      ${chip}
    </div>`;
  const seg = (opts, on) => `<div class="sg">${opts.map((o) => `<span class="${o === on ? 'on' : ''}">${o}</span>`).join('')}</div>`;
  const mrow = (n, sub, extra) => `<div class="mr"><div class="mn"><b>${n}</b><span class="t3">${sub}</span></div>${extra || ''}<span class="btn">${ic('square', 's12')}Stop using</span></div>`;

  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <style>
    .fg { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 14px; }
    .strip { display: flex; align-items: center; gap: 22px; padding: 14px 22px; }
    .strip .no { display: flex; align-items: center; gap: 12px; font: 700 28px var(--mono); color: var(--good); }
    .strip .no .t3 { font: 500 14px var(--sans); color: var(--text-2); }
    .strip .div { width: 1px; align-self: stretch; background: var(--line-2); }
    .strip .ft { display: flex; align-items: center; gap: 10px; font-size: 15px; color: #fff; }
    .strip .ft b { font-weight: 650; } .strip .ft svg { color: var(--good); }
    .fm { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr); gap: 14px; align-items: start; }
    .rules { display: flex; flex-direction: column; }
    .lgd { display: flex; gap: 20px; padding: 8px 22px 6px; font-size: 12.5px; color: var(--text-3); align-items: center; }
    .lgd i { display: inline-block; vertical-align: -1px; margin-right: 6px; }
    .rr { display: grid; grid-template-columns: 150px 96px minmax(220px, 1fr) 40px 290px 96px 96px; gap: 14px; align-items: center; padding: 15px 22px; border-top: 1px solid var(--line); }
    .rn { font-size: 16px; font-weight: 650; color: #fff; white-space: nowrap; }
    .hi { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2); } .hi svg { color: var(--text-3); }
    .lad, .bel { position: relative; height: 20px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line); }
    .lad i { position: absolute; }
    .lad .sk { left: 0; top: 2px; bottom: 2px; background: var(--cap); border-radius: 3px; }
    .lad .ln { top: -6px; bottom: -6px; width: 3px; margin-left: -1px; background: var(--warn); border-radius: 1px; }
    .lad .med, .lad .best { top: 0; bottom: 0; border-left: 1.5px dashed rgba(255,255,255,.4); }
    .lad .best { border-left-style: solid; border-left-color: rgba(255,255,255,.7); }
    .sv { font: 600 13px var(--mono); color: #fff; text-align: right; }
    .reqs { display: flex; gap: 12px; flex-wrap: nowrap; white-space: nowrap; }
    .rq { display: inline-flex; align-items: center; gap: 5px; font-size: 13.5px; color: var(--text-2); } .rq svg { color: var(--text-3); }
    .stp { display: inline-flex; align-items: center; gap: 6px; font: 600 12.5px var(--mono); color: var(--text-3); }
    .stp .sb { width: 20px; height: 20px; border-radius: 5px; display: grid; place-items: center; border: 1px solid var(--line-2); color: var(--text-3); }
    .stp b { color: var(--text-2); font-weight: 600; min-width: 26px; text-align: center; }
    .bel .fill { position: absolute; left: 0; top: 2px; bottom: 2px; border-radius: 3px; background: var(--cap); }
    .bel .fl { position: absolute; top: -6px; bottom: -6px; border-left: 2px dashed rgba(239,107,107,.85); }
    .side { display: flex; flex-direction: column; gap: 14px; }
    .blk { padding: 22px 20px 26px; display: flex; flex-direction: column; gap: 20px; align-items: flex-start; }
    .blk .lb { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 650; color: #fff; margin-top: 6px; } .blk .lb svg { color: var(--text-3); }
    .sg { display: inline-flex; border: 1px solid var(--line-2); border-radius: 8px; background: var(--bg-2); padding: 3px; gap: 2px; }
    .sg span { padding: 6px 16px; border-radius: 6px; font-size: 13.5px; font-weight: 600; color: var(--text-2); }
    .sg span.on { background: #2c4a8a; color: #fff; }
    .mr { display: flex; align-items: center; gap: 14px; padding: 22px 20px; border-top: 1px solid var(--line); }
    .mn { display: flex; flex-direction: column; gap: 4px; flex: 1; font-size: 13px; } .mn b { font-size: 15px; color: #fff; }
    .ba { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; font: 600 12.5px var(--mono); color: var(--text-2); white-space: nowrap; }
    .ba .bad { color: var(--bad); }
    .mr .btn { white-space: nowrap; }
  </style>
  <div class="fg">
    <div class="card strip">
      <div class="no">${ic('check', 's24')}No hold <span class="t3">nothing held</span></div>
      <span class="div"></span>
      <div class="ft">${ic('play', 's16')}<b>Frontier training</b><span class="t3">1 run going</span></div>
      <span class="btn">${ic('pause', 's14')}Pause frontier training</span>
    </div>
    <div class="fm">
      <div class="card rules">
        <div class="hd"><span class="ttl">${ic('scroll-text', 's16')}Rules</span><span class="q">${SD.model.name}</span></div>
        <div class="lgd">
          <span><i style="width:18px;height:9px;border-radius:2px;background:var(--cap)"></i>skill</span>
          <span><i style="width:0;height:12px;border-left:1.5px dashed rgba(255,255,255,.5)"></i><u>median expert</u></span>
          <span><i style="width:0;height:12px;border-left:1.5px solid rgba(255,255,255,.8)"></i><u>best human</u></span>
          <span><i style="width:3px;height:12px;background:var(--warn)"></i>rule line</span>
        </div>
        ${RULES.map(row).join('')}
        <div class="rr">
          <span class="rn">Misalignment signs</span>
          <span class="hi">${ic('cpu', 's16')}<u>Training</u></span>
          <div class="bel"><span class="fill" style="width:${(0.22 / 0.65) * 100}%"></span><span class="fl" style="left:${(0.3 / 0.65) * 100}%"></span></div>
          <span class="sv">22%</span>
          <span class="reqs">${req('strict')}${req('look')}<span class="rq">${ic('eye', 's14')}<u>Can evade oversight</u></span></span>
          <span class="stp"><b>30%</b></span>
          <span class="chip">not reached</span>
        </div>
      </div>
      <div class="side">
        <div class="card">
          <div class="hd"><span class="ttl">${ic('clipboard-check', 's16')}<u>Release checks</u></span></div>
          <div class="blk">${seg(['None', 'Basic', 'Full', 'Deep'], 'Full')}
            <div class="lb">${ic('building-2', 's16')}<u>External evaluation</u></div>${seg(['None', 'Independent', 'US government'], 'None')}
          </div>
        </div>
        <div class="card">
          <div class="hd"><span class="ttl">${ic('square', 's16')}Stop using a model</span></div>
          ${mrow('Agent-1-2.5', '<span><u>AI staff</u> 5 jobs · 3 products</span>', `<span class="ba"><span><span class="bad">−$0.24B</span>/yr revenue</span><span>skill 5.4 ${ic('arrow-right', 's12')} 5.3</span></span>`)}
          ${mrow('Agent-1-2.3', 'not in use', '')}
        </div>
      </div>
    </div>
  </div>`);
})();
