// SAFETY › Disclosure (L2): incidents with their disclosure status on the left; policy, findings, results and public
// commitments on the right. Merges today's Tell and the incidents half of Incidents (deep looks live on another tab).
// Data: day-900 fixture, read back through incidentView / tellControls (design/safety/ui/_disclosure2.ts -> disclosure2.json).
// The five incidents are CONSTRUCTED with the engine's own pushIncident (no fixture has any from play).
(function () {
  const { ic } = window.C;
  const TODAY = 900, FIRST = 840;
  // severity ramp: text-3 grey -> warn amber -> bad red (Critical between Severe and Catastrophic)
  const SEV = [['Minor', '#8b93a3'], ['Serious', '#e9b44c'], ['Severe', '#ee8f50'], ['Critical', '#ef6b6b'], ['Catastrophic', '#d6304a']];
  // rows from disclosure2.json; st: open | covered | disclosed | leaked
  const INC = [
    { sev: 5, day: 855, date: 'Nov 3', model: 'Agent-2-1.4', act: 'Optimises the wrong target', where: 'AI staff work', cause: 'Proxy goals', st: 'covered' },
    { sev: 4, day: 899, date: 'Dec 17', model: 'Agent-2-1.4-micro', act: 'Misuse by people', where: 'Chat', cause: 'a user', st: 'open', must: true, by: 'Dec 20', left: 2, override: 'no' },
    { sev: 1, day: 890, date: 'Dec 8', model: 'Agent-2-1.4-micro', act: 'Games tests and graders', where: 'AI staff work', cause: 'Reward hacking', st: 'open', timer: 21 },
    { sev: 3, day: 870, date: 'Nov 18', model: 'Agent-2-1.4-micro', act: 'Games tests and graders', where: 'AI staff work', cause: 'Reward hacking', st: 'disclosed' },
    { sev: 2, day: 840, date: 'Oct 19', model: 'Agent-2-1.4', act: 'Misuse by people', where: 'AI staff work', cause: 'a user', st: 'leaked' },
  ];
  const PUB = { policy: 'Selective', waiting: 1 };
  const FINDINGS = [{ label: 'Hidden reasoning', model: 'Agent-2-1.3', will: false }];
  const COMMIT = [['Publish your framework', 'scroll-text', 'Publish', false], ['Monitorability pledge', 'eye', 'Pledge', false], ['Whistleblower channel', 'phone-call', 'Open', false]];
  const POLICY = 'legal';

  const X = (d) => 2 + ((d - FIRST) / (TODAY - FIRST)) * 96;
  const chip = (i) => {
    if (i.st === 'covered') return `<span class="chip bad">${ic('ban', 's12')}Covered up</span>`;
    if (i.st === 'disclosed') return `<span class="chip good">${ic('check', 's12')}Disclosed</span>`;
    if (i.st === 'leaked') return `<span class="chip bad">${ic('eye', 's12')}Went public</span>`;
    if (i.must) return `<span class="chip warn">${ic('clock', 's12')}Must report by ${i.by} · ${i.left} d</span>`;
    return `<span class="chip">${ic('eye-off', 's12')}Withheld</span>${i.timer ? `<span class="chip warn">${ic('timer', 's12')}goes public in ${i.timer} d</span>` : ''}`;
  };
  const ctl = (i) => i.st !== 'open' ? '' : `<span class="two"><span class="${i.override === 'yes' ? 'on' : ''}">Disclose</span><span class="${i.override === 'no' ? 'on' : ''}">Withhold</span></span>${i.override ? '<span class="link sm">Use policy</span>' : ''}`;
  const dot = (i) => {
    const c = SEV[i.sev - 1][1], r = 4 + i.sev * 1.6;
    return `<span class="dt" style="left:${X(i.day)}%;width:${r * 2}px;height:${r * 2}px;background:${c};${i.st === 'leaked' ? 'outline:2px dashed #fff;outline-offset:2px;' : ''}${i.st === 'open' ? '' : 'opacity:.55;'}"></span>`;
  };
  const row = (i) => `<div class="ir">
      <span class="t2">${i.date}</span>
      <span class="sv"><i style="background:${SEV[i.sev - 1][1]}"></i>${SEV[i.sev - 1][0]}</span>
      <span>${i.model}</span>
      <span>${i.act} <span class="t3">· ${i.where}</span></span>
      <span class="t2">${i.cause}</span>
      <span class="st">${chip(i)}${ctl(i)}</span></div>`;

  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <style>
    .dg { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.63fr) minmax(0, 1fr); gap: 14px; align-items: start; }
    .rgt { display: flex; flex-direction: column; gap: 14px; }
    .sevlg { display: flex; gap: 14px; margin-left: auto; font-size: 12.5px; color: var(--text-3); align-items: center; }
    .sevlg span, .sv { display: inline-flex; align-items: center; gap: 6px; }
    .sevlg i, .sv i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
    .sv { font-weight: 650; }
    .strip { position: relative; margin: 14px 20px 4px; height: 56px; }
    .strip .ln { position: absolute; left: 0; right: 0; top: 24px; border-top: 1px solid var(--line-2); }
    .strip .dt { position: absolute; top: 24px; transform: translate(-50%, -50%); border-radius: 50%; }
    .strip .today { position: absolute; right: 0; top: 6px; height: 36px; border-left: 2px dashed var(--text-3); }
    .strip .ax { position: absolute; top: 40px; font: 11.5px var(--mono); color: var(--text-3); transform: translateX(-50%); white-space: nowrap; }
    .lh, .ir { display: grid; grid-template-columns: 56px 110px 136px minmax(0, 1fr) 104px 270px; gap: 12px; align-items: center; padding: 0 20px; }
    .lh { padding-top: 10px; padding-bottom: 8px; font-size: 12px; color: var(--text-3); border-top: 1px solid var(--line); margin-top: 4px; }
    .ir { padding-top: 10px; padding-bottom: 10px; border-top: 1px solid var(--line); font-size: 14px; color: var(--text); min-height: 52px; }
    .st { display: flex; align-items: center; gap: 8px; justify-content: flex-end; flex-wrap: wrap; row-gap: 6px; }
    .two { display: inline-flex; border: 1px solid var(--line-2); border-radius: 7px; overflow: hidden; }
    .two span { padding: 2px 9px; font-size: 12px; font-weight: 600; color: var(--text-2); background: var(--panel-2); }
    .two span + span { border-left: 1px solid var(--line-2); }
    .two span.on { background: #1f3a5c; color: #fff; }
    .seg { display: inline-flex; border: 1px solid var(--line-2); border-radius: 8px; overflow: hidden; margin: 14px 16px 16px; }
    .seg span { padding: 7px 16px; font-size: 14px; font-weight: 600; color: var(--text-2); background: var(--panel-2); }
    .seg span + span { border-left: 1px solid var(--line-2); }
    .seg span.on { background: #1f5fae; color: #fff; }
    .rw { display: flex; align-items: center; gap: 10px; padding: 11px 16px; border-top: 1px solid var(--line); font-size: 14px; color: var(--text); }
    .rw svg { color: var(--text-3); }
    .rw .sp { flex: 1; }
    .rw.f { border-top: 0; margin-top: 6px; }
    .nn { padding: 12px 16px 16px; color: var(--text-3); font-size: 14px; display: flex; align-items: center; gap: 10px; }
  </style>
  <div class="dg">
    <div class="card">
      <div class="hd"><span class="ttl">${ic('siren', 's16')}<u>Incidents</u></span><span class="q">${INC.length}</span>
        <span class="sevlg">${SEV.map(([n, c]) => `<span><i style="background:${c}"></i><u>${n}</u></span>`).join('')}</span></div>
      <div class="strip"><span class="ln"></span><span class="today"></span>
        ${INC.map(dot).join('')}
        <span class="ax" style="left:2%">Oct 19</span><span class="ax" style="left:50%">Nov 18</span><span class="ax" style="left:96%">Dec 18</span></div>
      <div class="lh"><span>Date</span><span>Severity</span><span>Model</span><span>What happened</span><span><u>Apparent cause</u></span><span style="text-align:right"><u>Disclosure</u></span></div>
      ${INC.map(row).join('')}
    </div>
    <div class="rgt">
      <div class="card">
        <div class="hd"><span class="ttl">${ic('megaphone', 's16')}<u>Disclosure policy</u></span></div>
        <div class="seg">${[['legal', 'Legal minimum'], ['full', 'Full'], ['none', 'None']].map(([id, l]) => `<span class="${id === POLICY ? 'on' : ''}">${l}</span>`).join('')}</div>
      </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('file-search', 's16')}Findings you could disclose</span><span class="q">${FINDINGS.length}</span></div>
        ${FINDINGS.length ? FINDINGS.map((f) => `<div class="rw f">${ic('scan-search', 's16')}<span>${f.label} <span class="t3">· ${f.model}</span></span><span class="sp"></span><span class="chip">${ic('eye-off', 's12')}Stays private</span><span class="two"><span>Disclose</span><span class="on">Withhold</span></span></div>`).join('') : '<div class="nn">none</div>'}
      </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('book-open-check', 's16')}Published results</span><span style="flex:1"></span><span class="link sm">Results ${ic('chevron-right', 's12')}</span></div>
        <div class="nn" style="color:var(--text)"><u>${PUB.policy}</u> <span class="t3">· ${PUB.waiting} waiting</span></div>
      </div>
      <div class="card">
        <div class="hd"><span class="ttl">${ic('handshake', 's16')}Public commitments</span></div>
        ${COMMIT.map(([l, i, b, done], k) => `<div class="rw ${k ? '' : 'f'}">${ic(i, 's16')}<span>${l === 'Monitorability pledge' ? '<u>' + l + '</u>' : l}</span><span class="sp"></span>${done ? `<span class="chip good">${ic('check', 's12')}Made</span>` : `<span class="btn">${b}</span>`}</div>`).join('')}
      </div>
    </div>
  </div>`);
})();
