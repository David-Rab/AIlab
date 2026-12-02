// SAFETY header for every tab: title, model picker, tabs (one per decision: alignment training, instruments, safeguards,
// framework, disclosure). No tiles: the big picture lives on Overview.
(function () {
  const { ic } = window.C;
  const tab = document.body.dataset.stab || 'overview';
  const T = [['overview', 'Overview', null], ['alignment', 'Alignment', 'alignment'], ['instruments', 'Instruments', 'instruments'], ['safeguards', 'Safeguards', 'safeguards'], ['framework', 'Framework', 'framework'], ['disclosure', 'Disclosure', 'disclosure']];
  window.DEC = {
    alignment: { icon: 'compass', name: 'Alignment' },
    instruments: { icon: 'scan-eye', name: 'Instruments' },
    safeguards: { icon: 'shield', name: 'Safeguards' },
    framework: { icon: 'scroll-text', name: 'Framework' },
    disclosure: { icon: 'megaphone', name: 'Disclosure' },
  };
  window.dchip = (k, label) => { const d = window.DEC[k]; return `<span class="dchip">${ic(d.icon, 's12')}${label ?? d.name}</span>`; };
  document.getElementById('main').insertAdjacentHTML('afterbegin', `
    <div class="ph">
      <h1>${ic('microscope', 's22')}Safety</h1>
      <div class="mpick">${ic('brain', 's14')}${SD.model.name} <span class="t3 t2">· ${SD.model.where}</span>${ic('chevron-down', 's14')}</div>
      <div class="tabs">${T.map(([id, l, d]) => `<div class="t ${tab === id ? 'on' : ''}">${d ? ic(window.DEC[d].icon, 's14') : ic('layout-dashboard', 's14')}${l}</div>`).join('')}</div>
    </div>`);
})();
