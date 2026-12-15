/* Tools app: number bases, K-map, value tables, units, resistor colour code, constants. */
(function(){
'use strict';
const {$, esc, fmt, num: N, R} = EC;
const v = $('#v-tools');
const TABS = [['base','Number bases'],['kmap','K-Map'],['table','Table of values'],['units','Unit converter'],['res','Resistor colors'],['const','Constants']];
v.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([k, l], i) => `<button role="tab" data-tab="${k}" aria-selected="${i === 0}">${l}</button>`).join('')}</div><div class="scroll" style="flex:1" id="tbody"></div>`;
const body = $('#tbody');
const T = EC.store.get('tools', {bv: '0x2A', bw: 8, kn: 4, kc: [], tf: 'x^2 - 3x', tf2: '', ts: -2, tstep: 0.5, tn: 15, uv: '1', uf: 'inch', ut: 'cm', bands: [4, 7, 2, 0], rv: '4.7k'});
const save = () => EC.store.set('tools', T);

/* ---- number bases ---- */
function base(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Number base conversion</h3>
  <label class="field">Number (prefix 0b binary, 0o octal, 0x hex, or plain decimal) <input class="inp" id="bv" value="${esc(T.bv)}" autocomplete="off" spellcheck="false"></label>
  <div class="row" style="margin-top:8px">Bits ${[8, 16, 32, 64].map(w => `<button class="btn sm" data-w="${w}" aria-pressed="${T.bw === w}">${w}</button>`).join('')}</div></div>
  <div class="card"><h3>Result</h3><div class="res" id="bout"></div></div></div>`;
  const go = () => {
    T.bv = $('#bv').value; save();
    const out = $('#bout');
    try{
      let s = T.bv.trim().replace(/[\s_]/g, '').toLowerCase(), neg = false;
      if (s.startsWith('-')){ neg = true; s = s.slice(1); }
      let n;
      if (/^0b[01]+$/.test(s)) n = BigInt(s); else if (/^0o[0-7]+$/.test(s)) n = BigInt(s); else if (/^0x[0-9a-f]+$/.test(s)) n = BigInt(s); else if (/^\d+$/.test(s)) n = BigInt(s); else throw new Error('Unrecognized number');
      if (neg) n = -n;
      const w = BigInt(T.bw), mod = 1n << w, u = ((n % mod) + mod) % mod, sgn = u >= (mod >> 1n) ? u - mod : u;
      const bin = u.toString(2).padStart(T.bw, '0').replace(/(.{4})(?=.)/g, '$1 ');
      out.innerHTML = [`DEC (unsigned)  ${u.toString(10)}`, `DEC (signed)    ${sgn.toString(10)}`, `HEX             0x${u.toString(16).toUpperCase().padStart(T.bw / 4, '0')}`, `OCT             0o${u.toString(8)}`, `BIN             ${bin}`, `BCD             ${u.toString(10).split('').map(d => (+d).toString(2).padStart(4, '0')).join(' ')}`, `Gray            ${(u ^ (u >> 1n)).toString(2).padStart(T.bw, '0').replace(/(.{4})(?=.)/g, '$1 ')}`, n >= mod || n < -(mod >> 1n) ? `\n⚠ The number is wider than ${T.bw} bits and was truncated` : ''].map(esc).join('\n');
    }catch(e){ out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#bv').addEventListener('input', go);
  body.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b){ T.bw = +b.dataset.w; body.querySelectorAll('[data-w]').forEach(x => x.setAttribute('aria-pressed', x === b)); go(); } });
  go();
}

/* ---- K-map ---- */
const GRAY = [0, 1, 3, 2];
function kmap(){
  const n = T.kn, rv = n <= 2 ? 1 : (n === 3 ? 1 : 2), cv = n - rv, rows = 1 << rv, cols = 1 << cv;
  const names = 'ABCD'.slice(0, n).split('');
  const cell = (r, c) => { const rg = rows === 2 ? [0, 1][r] : GRAY[r], cg = cols === 2 ? [0, 1][c] : GRAY[c]; return (rg << cv) | cg; };
  while (T.kc.length < (1 << n)) T.kc.push(0);
  const ones = [], dcs = []; for (let m = 0; m < (1 << n); m++){ if (T.kc[m] === 1) ones.push(m); else if (T.kc[m] === 2) dcs.push(m); }
  const sop = EC.logic.sop(n, ones, dcs, names), pos = EC.logic.pos(n, ones, dcs, names);
  const PC = ['#2f7cf6', '#ff5a36', '#12a37a', '#a75cf0', '#d99a00', '#e0457b', '#0aa2c0', '#7a8b00'];
  const cov = m => sop.primes.map((p, i) => EC.logic.covers(p, m) ? PC[i % PC.length] : null).filter(Boolean);
  const lbl = (bits, k) => bits.toString(2).padStart(k, '0');
  const rl = names.slice(0, rv).join(''), cl = names.slice(rv).join('');
  let h = `<table class="t" style="font-size:16px;margin:auto"><tr><th style="text-align:center">${esc(rl)}\\${esc(cl)}</th>${[...Array(cols)].map((_, c) => `<th style="text-align:center">${lbl(cols === 2 ? c : GRAY[c], cv)}</th>`).join('')}</tr>`;
  for (let r = 0; r < rows; r++){
    h += `<tr><th style="text-align:center">${lbl(rows === 2 ? r : GRAY[r], rv)}</th>`;
    for (let c = 0; c < cols; c++){
      const m = cell(r, c), s = T.kc[m], cs = cov(m);
      const ring = cs.map((col, i) => `inset 0 0 0 ${3 + i * 3}px ${col}`).join(',');
      h += `<td data-m="${m}" style="text-align:center;cursor:pointer;width:64px;height:58px;border:1px solid var(--line);font-weight:600;font-size:20px;${ring ? 'box-shadow:' + ring : ''}">${s === 2 ? 'X' : s}<div class="mut" style="font-size:11px;font-weight:400">m${m}</div></td>`;
    }
    h += '</tr>';
  }
  h += '</table>';
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Karnaugh map</h3>
  <div class="row" style="margin-bottom:10px">Variables ${[2, 3, 4].map(k => `<button class="btn sm" data-n="${k}" aria-pressed="${n === k}">${k}</button>`).join('')}<button class="btn sm" id="kclr">Clear</button><button class="btn sm" id="kcode" title="Export as Verilog, VHDL or C">Code</button></div>
  ${h}</div>
  <div class="card"><h3>Simplification</h3><div class="res"><b>F = ${esc(sop.expr)}</b>\n\nPOS: F = ${esc(pos)}\n\nΣm(${ones.join(', ') || '—'})${dcs.length ? ` + d(${dcs.join(', ')})` : ''}\n\n${sop.primes.map((p, i) => `<span style="color:${PC[i % PC.length]}">■</span> ${esc(EC.logic.term(p, names))}`).join('\n')}</div></div></div>`;
  body.querySelectorAll('[data-m]').forEach(td => td.addEventListener('click', () => { const m = +td.dataset.m; T.kc[m] = (T.kc[m] + 1) % 3; save(); kmap(); }));
  body.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { T.kn = +b.dataset.n; T.kc = []; save(); kmap(); }));
  $('#kclr').addEventListener('click', () => { T.kc = []; save(); kmap(); });
  $('#kcode').addEventListener('click', () => EC.codeView({id: 'kmap', title: 'K-map → code', note: `F = ${sop.expr}`,
    langs: [{key: 'verilog', label: 'Verilog', file: 'kmap.v'}, {key: 'vhdl', label: 'VHDL', file: 'kmap.vhd'}, {key: 'c', label: 'C', file: 'kmap.c'}],
    render: L => EC.dev.logicCode({ins: names, inIds: [], outs: [{lab: 'F', src: null}], gates: []}, L, 'min', [sop.primes], {name: 'kmap'})}));
}

/* ---- value table ---- */
function table(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Table of values</h3>
  <label class="field">y1 = <input class="inp" data-mk id="tf" value="${esc(T.tf)}" autocomplete="off" spellcheck="false"></label>
  <label class="field" style="margin-top:8px">y2 = (optional) <input class="inp" data-mk id="tf2" value="${esc(T.tf2)}" autocomplete="off" spellcheck="false"></label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">Start <input class="inp" data-mk id="ts" value="${esc(T.ts)}"></label><label class="field" style="flex:1">Step <input class="inp" data-mk id="tstep" value="${esc(T.tstep)}"></label><label class="field" style="flex:1">Rows <input class="inp" data-mk id="tn" value="${esc(T.tn)}"></label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="tgo">Make table</button><button class="btn" id="tcopy">Copy (CSV)</button></div></div>
  <div class="card scroll" id="tout"></div></div>`;
  let csv = '';
  const go = () => {
    ['tf', 'tf2', 'ts', 'tstep', 'tn'].forEach(k => T[k] = $('#' + k).value); save();
    try{
      const f = N.fn(T.tf, 'x', EC.M()), g = T.tf2.trim() ? N.fn(T.tf2, 'x', EC.M()) : null;
      const s = +EC.evaluate(String(T.ts)), st = +EC.evaluate(String(T.tstep)), n = Math.min(500, Math.max(1, Math.round(+EC.evaluate(String(T.tn)))));
      const rows = []; for (let k = 0; k < n; k++){ const x = N.clean(s + k * st); rows.push([x, f(x), g ? g(x) : null]); }
      csv = ['x,y1' + (g ? ',y2' : ''), ...rows.map(r => r.slice(0, g ? 3 : 2).join(','))].join('\n');
      $('#tout').innerHTML = `<table class="t" style="width:100%"><thead><tr><th>x</th><th>y1</th>${g ? '<th>y2</th>' : ''}</tr></thead><tbody>${rows.map(r => `<tr><td>${esc(fmt.num(r[0]))}</td><td>${esc(fmt.num(r[1]))}</td>${g ? `<td>${esc(fmt.num(r[2]))}</td>` : ''}</tr>`).join('')}</tbody></table>`;
    }catch(e){ $('#tout').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#tgo').addEventListener('click', go); body.addEventListener('change', go);
  $('#tcopy').addEventListener('click', async e => { try{ await navigator.clipboard.writeText(csv); e.target.textContent = 'Copied ✓'; }catch(x){ e.target.textContent = 'Copy not available here'; } setTimeout(() => e.target.textContent = 'Copy (CSV)', 1800); });
  go();
}

/* ---- units ---- */
const UNITS = {'Length': ['m','cm','mm','km','inch','ft','yard','mile','um','nm'], 'Area': ['m^2','cm^2','mm^2','ft^2','inch^2','hectare','acre'], 'Volume': ['m^3','liter','ml','cm^3','gallon','ft^3'], 'Mass': ['kg','g','mg','tonne','lb','oz'], 'Force': ['N','kN','lbf','kgf'], 'Pressure': ['Pa','kPa','MPa','bar','atm','psi','mmHg'], 'Energy': ['J','kJ','Wh','kWh','cal','kcal','eV','BTU'], 'Power': ['W','kW','MW','hp','BTU/h'], 'Temperature': ['degC','degF','K'], 'Speed': ['m/s','km/h','mph','knot'], 'Electrical': ['V','mV','kV','A','mA','uA','ohm','kohm','Mohm','F','uF','nF','pF','H','mH','uH','Hz','kHz','MHz','C','mAh'], 'Angle': ['rad','deg','grad','rotation'], 'Time': ['s','ms','us','min','hour','day']};
function units(){
  const cat = Object.keys(UNITS).find(k => UNITS[k].includes(T.uf)) || 'Length';
  const opts = c => UNITS[c].map(u => `<option ${u === T.uf ? '' : ''}>${u}</option>`).join('');
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Unit converter</h3>
  <label class="field">Quantity <select class="inp" id="ucat">${Object.keys(UNITS).map(k => `<option ${k === cat ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
  <label class="field" style="margin-top:8px">Value <input class="inp" data-mk id="uv" value="${esc(T.uv)}"></label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">From <select class="inp" id="uf">${opts(cat)}</select></label><button class="btn" id="uswap" style="align-self:end">⇄</button><label class="field" style="flex:1">To <select class="inp" id="ut">${opts(cat)}</select></label></div></div>
  <div class="card"><h3>Result</h3><div class="res" id="uout" style="font-size:20px"></div><div class="res" id="uall" style="margin-top:10px;font-size:14px"></div></div></div>`;
  const uf = $('#uf'), ut = $('#ut');
  uf.value = UNITS[cat].includes(T.uf) ? T.uf : UNITS[cat][0]; ut.value = UNITS[cat].includes(T.ut) ? T.ut : UNITS[cat][1];
  const go = () => {
    T.uv = $('#uv').value; T.uf = uf.value; T.ut = ut.value; save();
    try{
      const x = +EC.evaluate(T.uv), u = R.unit(x, T.uf);
      $('#uout').textContent = `${fmt.num(x)} ${T.uf} = ${fmt.num(u.toNumber(T.ut))} ${T.ut}`;
      $('#uall').textContent = UNITS[$('#ucat').value].filter(k => k !== T.uf).map(k => { try{ return `${fmt.num(u.toNumber(k))} ${k}`; }catch(e){ return null; } }).filter(Boolean).join('\n');
    }catch(e){ $('#uout').innerHTML = `<span class="err">${esc(e.message)}</span>`; $('#uall').textContent = ''; }
  };
  $('#ucat').addEventListener('change', e => { const c = e.target.value; uf.innerHTML = opts(c); ut.innerHTML = opts(c); uf.value = UNITS[c][0]; ut.value = UNITS[c][1]; go(); });
  [uf, ut].forEach(s => s.addEventListener('change', go)); $('#uv').addEventListener('input', go);
  $('#uswap').addEventListener('click', () => { const a = uf.value; uf.value = ut.value; ut.value = a; go(); });
  go();
}

/* ---- resistor colour code ---- */
const RC = [['Black','#111'],['Brown','#7b3f00'],['Red','#d81e1e'],['Orange','#ff7a00'],['Yellow','#f6d000'],['Green','#1a9b3c'],['Blue','#1d5fd6'],['Violet','#7b3fc4'],['Gray','#8a8a8a'],['White','#f2f2f2']];
const MULT = [...RC.map((c, i) => [c[0], c[1], Math.pow(10, i)]), ['Gold', '#c9a227', 0.1], ['Silver', '#b8b8b8', 0.01]];
const TOL = [['Gold ±5%', '#c9a227', 5], ['Silver ±10%', '#b8b8b8', 10], ['Brown ±1%', '#7b3f00', 1], ['Red ±2%', '#d81e1e', 2]];
function res(){
  const b = T.bands;
  const val = (b[0] * 10 + b[1]) * MULT[b[2]][2], tol = TOL[b[3] % 4] ? TOL[b[3] % 4] : TOL[0];
  const sel = (i, arr) => `<select class="inp" data-b="${i}">${arr.map((c, k) => `<option value="${k}" ${b[i] === k ? 'selected' : ''}>${c[0]}</option>`).join('')}</select>`;
  const rect = (x, c) => `<rect x="${x}" y="14" width="16" height="52" fill="${c}"/>`;
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Colors → value</h3>
  <svg viewBox="0 0 320 80" style="width:100%;max-width:420px;display:block;margin:auto"><path d="M0 40H40M280 40H320" stroke="#999" stroke-width="5"/><rect x="40" y="10" width="240" height="60" rx="26" fill="#d9c08f"/>${rect(80, RC[b[0]][1])}${rect(115, RC[b[1]][1])}${rect(150, MULT[b[2]][1])}${rect(235, tol[1])}</svg>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px">${sel(0, RC)}${sel(1, RC)}${sel(2, MULT)}${sel(3, TOL)}</div>
  <div class="res" style="margin-top:10px;font-size:22px"><b>${esc(fmt.eng(val) || fmt.num(val))}Ω</b>  ±${tol[2]}%\n<span style="font-size:14px">Range: ${esc(fmt.eng(val * (1 - tol[2] / 100)) || '0')}Ω → ${esc(fmt.eng(val * (1 + tol[2] / 100)) || '0')}Ω</span></div></div>
  <div class="card"><h3>Value → colors</h3><label class="field">Value (e.g. 4.7k, 330 or 1M) <input class="inp" id="rv" value="${esc(T.rv)}" autocomplete="off"></label><div class="res" id="rout" style="margin-top:10px"></div></div></div>`;
  body.querySelectorAll('[data-b]').forEach(s => s.addEventListener('change', () => { T.bands[+s.dataset.b] = +s.value; save(); res(); }));
  const go = () => {
    T.rv = $('#rv').value; save();
    const m = T.rv.trim().match(/^(\d*\.?\d+)\s*([kKmMgG]?)/);
    if (!m){ $('#rout').textContent = 'Enter a value like 4.7k'; return; }
    let x = +m[1] * ({'': 1, k: 1e3, K: 1e3, m: 1e6, M: 1e6, g: 1e9, G: 1e9}[m[2]]);
    if (x < 1){ $('#rout').textContent = 'Value too small'; return; }
    const e = Math.floor(Math.log10(x)) - 1, d = Math.round(x / Math.pow(10, e));
    const d1 = Math.floor(d / 10), d2 = d % 10;
    if (e + 1 > 9 || e < -2){ $('#rout').textContent = 'Outside the 4-band range'; return; }
    const mi = e >= 0 ? e : (e === -1 ? 10 : 11);
    $('#rout').innerHTML = `${esc(RC[d1][0])} – ${esc(RC[d2][0])} – ${esc(MULT[mi][0])} – Gold (±5%)\n<svg viewBox="0 0 200 30" style="width:200px;margin-top:6px"><rect x="0" y="3" width="200" height="24" rx="10" fill="#d9c08f"/><rect x="40" y="3" width="12" height="24" fill="${RC[d1][1]}"/><rect x="62" y="3" width="12" height="24" fill="${RC[d2][1]}"/><rect x="84" y="3" width="12" height="24" fill="${MULT[mi][1]}"/><rect x="150" y="3" width="12" height="24" fill="#c9a227"/></svg>`;
  };
  $('#rv').addEventListener('input', go); go();
}

/* ---- constants ---- */
const CONST = [['Speed of light','c','299792458','m/s'],['Elementary charge','e','1.602176634e-19','C'],['Planck constant','h','6.62607015e-34','J·s'],['Boltzmann constant','k','1.380649e-23','J/K'],['Vacuum permittivity ε₀','ε₀','8.8541878128e-12','F/m'],['Vacuum permeability μ₀','μ₀','1.25663706212e-6','H/m'],['Standard gravity','g','9.80665','m/s²'],['Avogadro constant','Nₐ','6.02214076e23','1/mol'],['Gas constant','R','8.314462618','J/(mol·K)'],['Electron mass','mₑ','9.1093837015e-31','kg'],['Thermal voltage at 300 K','V_T','0.025852','V'],['Stefan–Boltzmann constant','σ','5.670374419e-8','W/(m²·K⁴)']];
function constants(){
  body.innerHTML = `<div class="pad"><table class="t" style="width:100%;direction:ltr"><thead><tr><th style="text-align:start">Constant</th><th>Symbol</th><th>Value</th><th>Unit</th><th></th></tr></thead><tbody>${CONST.map((c, i) => `<tr><td style="text-align:start;font-family:inherit">${esc(c[0])}</td><td>${esc(c[1])}</td><td class="ltr">${esc(c[2])}</td><td class="ltr">${esc(c[3])}</td><td><button class="btn sm" data-c="${i}">To calc</button></td></tr>`).join('')}</tbody></table></div>`;
  body.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => { EC.calc.insert(CONST[+b.dataset.c][2]); EC.go('calc'); }));
}
const views = {base, kmap, table, units, res, const: constants};
v.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  v.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  views[b.dataset.tab]();
});
base();
})();
