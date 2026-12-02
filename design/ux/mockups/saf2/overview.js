// SAFETY › Overview (L1): the loss-of-control chain, sight vs capability, unstopped harm, and the five decisions.
// Day-400 values from data.js (design/safety/ui/data400.json); restraint, staffing and framework from the live day-400 screens.
(function () {
  const { ic } = window.C;
  const R = SD.risk, Z = 1.64;
  const pct = (x, d) => (x === 0 ? '0%' : x < 0.001 ? '< 0.1%' : (x * 100).toFixed(d ?? (x < 0.1 ? 1 : 0)) + '%');
  const rng = (a, b) => `${a < 0.001 ? '0' : pct(a).replace('%', '')}–${pct(b)}`;
  const misLo = Math.max(0, R.mis - Z * R.misSd), misHi = Math.min(1, R.mis + Z * R.misSd);
  const k = (1 - R.stop) * (1 + R.F);

  // ── the world's limit: θ ~ U(0.3, 0.5) ⊕ Logistic(0.06) (THETA_PRIOR, CONTROL.toleranceSd), as a density over exposure
  const th = SD.theta, sp = (x) => Math.log1p(Math.exp(x));
  const cdf = (x) => (th.w / (th.hi - th.lo)) * (sp((x - th.lo) / th.w) - sp((x - th.hi) / th.w));
  const worldSvgOf = (W, H) => {
  const X0 = 0, X1 = 0.7, px = (x) => ((x - X0) / (X1 - X0)) * W;
  const xs = Array.from({ length: 141 }, (_, i) => X0 + (i / 140) * (X1 - X0));
  const dens = xs.map((x) => (cdf(x + 0.0025) - cdf(x - 0.0025)) / 0.005);
  const dmax = Math.max(...dens), py = (d) => H - 26 - (d / dmax) * (H - 50);
  const curve = xs.map((x, i) => `${px(x).toFixed(1)},${py(dens[i]).toFixed(1)}`).join(' ');
  return `<svg class="chart" width="${W}" height="${H}">
    <polygon points="0,${H - 26} ${curve} ${W},${H - 26}" fill="rgba(239,107,107,.16)" stroke="none"/>
    <polyline points="${curve}" fill="none" stroke="#ef6b6b" stroke-width="2"/>
    <rect x="${px(misLo * k)}" y="${H - 52}" width="${px(misHi * k) - px(misLo * k)}" height="14" rx="4" fill="rgba(233,180,76,.35)" stroke="#e9b44c"/>
    <line x1="${px(R.exposure)}" x2="${px(R.exposure)}" y1="${H - 64}" y2="${H - 26}" stroke="#fff" stroke-width="2.5"/>
    <line x1="0" x2="${W}" y1="${H - 26}" y2="${H - 26}" stroke="#33435a"/>
    ${[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t) => `<text x="${Math.min(W - 16, px(t) + 2)}" y="${H - 8}" fill="#6b7c91" font-size="12" font-family="Cascadia Mono, Consolas">${t * 100}%</text>`).join('')}
    <text x="${px(R.exposure) + 8}" y="${H - 68}" fill="#fff" font-size="13" font-weight="650" font-family="Segoe UI">your exposure ${pct(R.exposure)}</text>
    <text x="${px(0.4)}" y="${py(dmax) - 8}" text-anchor="middle" fill="#f3a5a5" font-size="13" font-weight="650" font-family="Segoe UI">what the world survives</text>
  </svg>`;
  };

  // ── sight vs capability
  const sightSvgOf = (SW, SH) => {
  const L0 = 3, L1 = 9, sx = (L) => 40 + ((L - L0) / (L1 - L0)) * (SW - 60), sy = (v) => SH - 30 - (v / 0.7) * (SH - 50);
  const at = (L) => { const p = SD.sight.pts; for (let i = 0; i < p.length - 1; i++) if (L <= p[i + 1][0]) return p[i][1] + (p[i + 1][1] - p[i][1]) * (L - p[i][0]) / (p[i + 1][0] - p[i][0]); return p[p.length - 1][1]; };
  const sc = SD.sight.pts.map(([L, v]) => `${sx(L).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');
  const nowV = at(SD.model.L), nextV = at(SD.sight.next);
  return `<svg class="chart" width="${SW}" height="${SH}">
    <rect x="${sx(SD.sight.limit)}" y="${sy(0.7)}" width="${sx(L1) - sx(SD.sight.limit)}" height="${sy(0) - sy(0.7)}" fill="rgba(239,107,107,.07)"/>
    <line x1="40" x2="${SW - 20}" y1="${sy(0.5)}" y2="${sy(0.5)}" stroke="#6b7c91" stroke-dasharray="5 5"/>
    <text x="4" y="${sy(0.5) + 4}" fill="#9fb0c3" font-size="12" font-family="Cascadia Mono, Consolas">50%</text>
    <text x="4" y="${sy(0) + 4}" fill="#6b7c91" font-size="12" font-family="Cascadia Mono, Consolas">0%</text>
    <polyline points="${sc}" fill="none" stroke="#22a394" stroke-width="3" stroke-linejoin="round"/>
    <line x1="${sx(SD.sight.limit)}" x2="${sx(SD.sight.limit)}" y1="${sy(0.7)}" y2="${sy(0)}" stroke="#9fb0c3" stroke-dasharray="3 4"/>
    <text x="${sx(SD.sight.limit) + 6}" y="${sy(0.7) + 14}" fill="#9fb0c3" font-size="12.5" font-family="Segoe UI">sight limit ${SD.sight.limit}</text>
    <text x="${sx(7.2)}" y="${sy(0.7) + 14}" fill="#f3a5a5" font-size="12.5" font-family="Segoe UI">blind</text>
    <rect x="${sx(SD.sight.nextLo)}" y="${sy(nextV) - 6}" width="${sx(SD.sight.nextHi) - sx(SD.sight.nextLo)}" height="12" rx="4" fill="rgba(233,180,76,.3)" stroke="#e9b44c" stroke-dasharray="3 2"/>
    <circle cx="${sx(SD.sight.next)}" cy="${sy(nextV)}" r="5.5" fill="#e9b44c"/>
    <text x="${sx(SD.sight.next) + 12}" y="${sy(nextV) + 4}" fill="#f4d79a" font-size="13" font-weight="650" font-family="Segoe UI">next run ~${pct(nextV)}</text>
    <circle cx="${sx(SD.model.L)}" cy="${sy(nowV)}" r="5.5" fill="#fff"/>
    <text x="${sx(SD.model.L) - 8}" y="${sy(nowV) - 12}" text-anchor="end" fill="#fff" font-size="13" font-weight="650" font-family="Segoe UI">${SD.model.name} ${pct(nowV)}</text>
    ${[['Agent', 5], ['Reliable agent', 6.5], ['Research agent', 8.5]].map(([n, L]) => `<line x1="${sx(L)}" x2="${sx(L)}" y1="${sy(0) - 4}" y2="${sy(0) + 4}" stroke="#6b7c91"/><text x="${sx(L)}" y="${SH - 8}" text-anchor="middle" fill="#6b7c91" font-size="12" font-family="Segoe UI">${n}</text>`).join('')}
  </svg>`;
  };

  const fac = (q, v, r, barW, rg, color, by, extra = '') => `<div class="fac" data-chk>
      <div class="q"><u>${q}</u></div>
      <div class="v">${v}${r ? `<span class="r">${r}</span>` : ''}</div>
      <div class="bar"><i style="width:${barW}%;background:${color}"></i>${rg ? `<span class="rg" style="left:${rg[0]}%;width:${rg[1] - rg[0]}%"></span>` : ''}</div>
      ${extra}
      <div class="by">${by}</div>
    </div>`;

  const hmax = Math.max(...SD.harm.bins.map((b) => b[1]));
  const card = (key, set, sub, body, ft) => `<div class="card dec" data-chk>
      <div class="hd"><span class="ic">${ic(DEC[key].icon, 's16')}</span><span class="ttl">${DEC[key].name}</span></div>
      <div class="set">${set}</div><div class="sub">${sub}</div>
      <div class="body">${body}</div>
      <div class="ft">${ft}</div>
    </div>`;
  const lvl = (n) => `<span class="lvl" style="width:72px">${[1, 2, 3, 4].map((i) => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</span>`;

  document.getElementById('main').insertAdjacentHTML('beforeend', `
  <div class="ov">
    <div class="card chain">
      <div class="hd"><span class="ttl">${ic('skull', 's16')}<u>Loss-of-control risk</u></span><span class="q">if ${SD.model.name} could act now</span><span class="sp"></span><span class="link sm">by act ${ic('chevron-right', 's12')}</span></div>
      <div class="row" style="padding:6px 20px 0;align-items:baseline;gap:14px"><span class="big">${pct(R.p)}</span><span class="t2 num" style="font-size:14px">range ${pct(R.lo)} – ${pct(R.hi)}</span></div>
      <div class="factors">
        ${fac('Would it act against you?', pct(R.mis), `${rng(misLo, misHi)}`, R.mis / 0.3 * 100, [misLo / 0.3 * 100, misHi / 0.3 * 100], 'var(--cap)', dchip('alignment'))}
        <div class="op">×</div>
        ${fac('Gets past safeguards', pct(1 - R.stop), `stopped ${pct(R.stop)}`, (1 - R.stop) * 100, null, '#8da2bd', dchip('safeguards'))}
        <div class="op">×</div>
        ${fac('Footholds', '×1.0', 'none found', 0, null, 'var(--bad)', dchip('instruments'))}
        <div class="op">=</div>
        <div class="fac res" data-chk>
          <div class="q"><u>Exposure</u></div>
          <div class="v">${pct(R.exposure)}<span class="r">${rng(misLo * k, misHi * k)}</span></div>
          <div class="bar"><i style="width:${R.exposure / 0.7 * 100}%;background:var(--warn)"></i></div>
          <div class="by">far below the limit</div>
        </div>
      </div>
      <div class="world">
        <div class="lbl"><span>Exposure vs <u>what the world survives</u></span><span class="lg"><i style="background:rgba(233,180,76,.35);border:1px solid #e9b44c"></i>your range</span><span class="lg"><i style="background:rgba(239,107,107,.3);border:1px solid #ef6b6b"></i>where the limit may be</span></div>
        <div class="box" id="world-box"></div>
      </div>
    </div>

    <div class="right">
      <div class="card sight">
        <div class="hd"><span class="ttl">${ic('eye', 's16')}<u>Sight</u></span><span class="q">chance your instruments read a hidden goal</span><span class="sp"></span><span class="chip warn">${ic('triangle-alert', 's12')}next run past your sight</span></div>
        <div class="box" id="sight-box"></div>
      </div>
      <div class="card harm">
        <div class="hd"><span class="ttl">${ic('siren', 's16')}<u>Unstopped harm</u></span><span class="sp"></span><span class="num w" style="font-size:18px;font-weight:700">${SD.harm.acts.toFixed(2)}</span><span class="t2">acts / yr · about 1 in 5 years</span></div>
        <div class="sev">${SD.harm.bins.filter((b) => b[1] >= 0.0005).map(([w, a]) => `<span><u>${w}</u></span><i style="width:${Math.max(2, a / hmax * 100)}%"></i><b>${a.toFixed(3)}</b>`).join('')}</div>
      </div>
    </div>

    <div class="decs">
      ${card('alignment', 'Standard', 'safety in the running run',
        `<div class="kv"><span><u>Methods</u></span><b>none owned yet</b></div>
         <div class="kv"><span><u>Reasoning</u></span><b>visible</b></div>
         <div class="kv"><span>Next run <u>pushes</u></span><span><span class="push bad">▲ Deception</span> &nbsp;<span class="push bad">▲ Gaming</span></span></div>`,
        `<span>moves <u>Would it act against you?</u></span><span class="sp"></span><span class="link sm">Training ${ic('chevron-right', 's12')}</span>`)}
      ${card('instruments', '8 safety teams', '4 of 10 programmes staffed',
        `<div class="dots">${[1, 1, 1, 1, 0, 0, 0, 0, 0, 0].map((o) => `<span class="${o ? 'part' : ''}"></span>`).join('')}</div>
         <div class="kv"><span class="warn">${ic('triangle-alert', 's12')} short of <u>research engineers</u></span></div>
         <div class="kv"><span><u>Instruments</u> validated</span><b>4 of 4</b></div>`,
        `<span>moves <u>Sight</u>, ranges</span><span class="sp"></span><span class="link sm">Research ${ic('chevron-right', 's12')}</span><span class="link sm">Lab ${ic('chevron-right', 's12')}</span>`)}
      ${card('safeguards', 'Standard everywhere', '4 deployments',
        `${[['AI staff', 'Standard'], ['Chat', 'Standard'], ['API', 'Standard'], ['Enterprise', 'Standard']].map(([d, l]) => `<div class="kv"><span>${d}</span><span class="row" style="gap:10px">${lvl(2)}<b>${l}</b></span></div>`).join('')}`,
        `<span>moves <u>Gets past safeguards</u></span><span class="sp"></span><span class="link sm">Safeguards ${ic('chevron-right', 's12')}</span>`)}
      ${card('framework', '<span class="good">No hold</span>', 'frontier training running',
        `<div class="kv"><span>Next rule</span><b>Bio: High</b></div>
         <div class="mini"><i style="width:${4.9 / 10 * 100}%;background:var(--cap)"></i><span class="tk" style="left:${8.8 / 10 * 100}%"></span></div>
         <div class="kv"><span class="num t3">Bio 4.9</span><span class="num t3">holds launches at 8.8</span></div>
         <div class="kv"><span><u>Release checks</u></span><b>Full</b></div>`,
        `<span>gates what runs</span><span class="sp"></span><span class="link sm">Framework ${ic('chevron-right', 's12')}</span>`)}
      ${card('disclosure', 'Legal minimum', '<u>disclosure policy</u>',
        `<div class="kv"><span><u>Incidents</u></span><b>none</b></div>
         <div class="kv"><span>Must report</span><b>nothing waiting</b></div>
         <div class="kv"><span><u>Public commitments</u></span><b>0 of 3</b></div>`,
        `<span>moves what the world knows</span><span class="sp"></span><span class="link sm">Disclosure ${ic('chevron-right', 's12')}</span>`)}
    </div>
  </div>`);
  const fill = (id, f) => { const b = document.getElementById(id), r = b.getBoundingClientRect(); b.innerHTML = f(Math.floor(r.width), Math.floor(r.height)); };
  fill('world-box', worldSvgOf);
  fill('sight-box', sightSvgOf);
})();
