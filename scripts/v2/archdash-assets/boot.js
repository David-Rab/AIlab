// ---------- boot ----------
buildL0();
const main = document.getElementById('main');
sections.units = buildUnits(); sections.health = buildHealth(); sections.plan = buildPlan(); sections.mech = buildMech();
for (const [k, s] of Object.entries(sections)) { s.hidden = k !== tab; main.append(s); }
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') { if (!tipEl.hidden) hideTip(); if (tab === 'mech') mechEscape(); else if (sel) clearSel(); else if (level === 'lab' && tab === 'units') setLevel('units'); }
  else if (e.key === 'Backspace') { if (!sel && level === 'lab' && tab === 'units') { e.preventDefault(); setLevel('units'); } }
  else if (e.key === '1') switchTab('units'); else if (e.key === '2') switchTab('health'); else if (e.key === '3') switchTab('plan'); else if (e.key === '4') switchTab('mech');
});
document.addEventListener('click', (e) => { if (!e.target.closest('.edge,.node,.chipbox,.badge,.dec,aside,.btn,.tablebox,.seg')) { if (sel && tab === 'units') clearSel(); } });
if (location.hash === '#lab') setLevel('lab');
if (location.hash === '#mech') switchTab('mech');
applyFocus();
