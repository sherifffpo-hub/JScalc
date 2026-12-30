/* Tools app: number bases, K-map, value tables, units, resistor colour code, constants. */
(function(){
'use strict';
const {$, esc, fmt, num: N, R} = EC;
const v = $('#v-tools');
const TABS = [['base','Number bases'],['kmap','K-Map'],['table','Table of values'],['units','Unit converter'],['res','Resistor colors'],['const','Constants']];
v.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([k, l], i) => `<button role="tab" data-tab="${k}" aria-selected="${i === 0}">${l}</button>`).join('')}</div><div class="scroll" style="flex:1" id="tbody"></div>`;
const body = $('#tbody');
const T = EC.store.get('tools', {bv: '0x2A', bw: 8, kn: 4, kc: [], tf: 'x^2 - 3x', tf2: '', tm: '', ts: -2, tstep: 0.5, tn: 15, uv: '1', uf: 'inch', ut: 'cm', bands: [4, 7, 2, 0], rv: '4.7k'});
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
      const lo = -(mod >> 1n), hi = (mod >> 1n) - 1n, inv = mod - 1n - u, two = (inv + 1n) % mod, grp = x => x.toString(2).padStart(T.bw, '0').replace(/(.{4})(?=.)/g, '$1 ');
      out.innerHTML = [`DEC (unsigned)  ${u.toString(10)}`, `DEC (signed)    ${sgn.toString(10)}`, `HEX             0x${u.toString(16).toUpperCase().padStart(T.bw / 4, '0')}`, `OCT             0o${u.toString(8)}`, `BIN             ${bin}`, `BCD             ${u.toString(10).split('').map(d => (+d).toString(2).padStart(4, '0')).join(' ')}`, `Gray            ${(u ^ (u >> 1n)).toString(2).padStart(T.bw, '0').replace(/(.{4})(?=.)/g, '$1 ')}`, n >= mod || n < -(mod >> 1n) ? `\n⚠ The number is wider than ${T.bw} bits and was truncated` : '', `\nRange, ${T.bw} bits`, `  signed    ${lo} … ${hi}`, `  unsigned  0 … ${mod - 1n}`, '', 'Two’s complement of this value', `  invert    ${grp(inv)}`, `  add 1     ${grp(two)}  = ${two >= (mod >> 1n) ? two - mod : two}`].map(esc).join('\n');
    }catch(e){ out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#bv').addEventListener('input', go);
  body.firstElementChild.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b){ T.bw = +b.dataset.w; body.querySelectorAll('[data-w]').forEach(x => x.setAttribute('aria-pressed', x === b)); go(); } });
  go();
}

/* ---- K-map ---- */
const GRAY = [0, 1, 3, 2];
function kmap(){
  const n = T.kn, five = n === 5, rv = n <= 3 ? 1 : 2, cv = five ? 2 : n - rv, rows = 1 << rv, cols = 1 << cv;
  const names = 'ABCDE'.slice(0, n).split('');
  const cell = (r, c) => { const rg = rows === 2 ? [0, 1][r] : GRAY[r], cg = cols === 2 ? [0, 1][c] : GRAY[c]; return (rg << cv) | cg; };
  while (T.kc.length < (1 << n)) T.kc.push(0);
  const ones = [], dcs = []; for (let m = 0; m < (1 << n); m++){ if (T.kc[m] === 1) ones.push(m); else if (T.kc[m] === 2) dcs.push(m); }
  const sop = EC.logic.sop(n, ones, dcs, names), pos = EC.logic.pos(n, ones, dcs, names);
  const PC = ['#2f7cf6', '#ff5a36', '#12a37a', '#a75cf0', '#d99a00', '#e0457b', '#0aa2c0', '#7a8b00'];
  const cov = m => sop.primes.map((p, i) => EC.logic.covers(p, m) ? PC[i % PC.length] : null).filter(Boolean);
  const lbl = (bits, k) => bits.toString(2).padStart(k, '0');
  const N0 = five ? names.slice(1) : names, rl = N0.slice(0, rv).join(''), cl = N0.slice(rv).join('');
  const grid = hi => { let h = `<table class="t kmt" style="font-size:16px;margin:${five ? '0' : 'auto'}"><tr><th style="text-align:center">${esc(rl)}\\${esc(cl)}</th>${[...Array(cols)].map((_, c) => `<th style="text-align:center">${lbl(cols === 2 ? c : GRAY[c], cv)}</th>`).join('')}</tr>`;
  for (let r = 0; r < rows; r++){
    h += `<tr><th style="text-align:center">${lbl(rows === 2 ? r : GRAY[r], rv)}</th>`;
    for (let c = 0; c < cols; c++){
      const m = hi | cell(r, c), s = T.kc[m], cs = cov(m);
      const ring = cs.map((col, i) => `inset 0 0 0 ${3 + i * 3}px ${col}`).join(',');
      h += `<td data-m="${m}" style="text-align:center;cursor:pointer;width:64px;height:58px;border:1px solid var(--line);font-weight:600;font-size:20px;${ring ? 'box-shadow:' + ring : ''}">${s === 2 ? 'X' : s}<div class="mut" style="font-size:11px;font-weight:400">m${m}</div></td>`;
    }
    h += '</tr>';
  }
  return h + '</table>'; };
  const h = five ? `<div class="km5">${[0, 1].map(a => `<div><div class="mut">A = ${a}</div>${grid(a << 4)}</div>`).join('')}</div><p class="hint">The same cell in both maps is adjacent, so a group may span the two maps.</p>` : grid(0);
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Karnaugh map</h3>
  <div class="row" style="margin-bottom:10px">Variables ${[2, 3, 4, 5].map(k => `<button class="btn sm" data-n="${k}" aria-pressed="${n === k}">${k}</button>`).join('')}<button class="btn sm" id="kclr">Clear</button><button class="btn sm" id="kcode" title="Export as Verilog, VHDL or C">Code</button></div>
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
  <label class="field" style="margin-top:8px">Measured values to compare with y1 (optional, in row order) <input class="inp" id="tm" value="${esc(T.tm || '')}" placeholder="e.g. 9.8, 5.9, 3.1" autocomplete="off" spellcheck="false"></label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">Start <input class="inp" data-mk id="ts" value="${esc(T.ts)}"></label><label class="field" style="flex:1">Step <input class="inp" data-mk id="tstep" value="${esc(T.tstep)}"></label><label class="field" style="flex:1">Rows <input class="inp" data-mk id="tn" value="${esc(T.tn)}"></label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="tgo">Make table</button><button class="btn" id="tcopy">Copy (CSV)</button><button class="btn" id="txlsx">Excel (.xlsx)</button></div></div>
  <div class="card scroll" id="tout"></div></div>`;
  let csv = '', sheet = null;
  const go = () => {
    ['tf', 'tf2', 'tm', 'ts', 'tstep', 'tn'].forEach(k => T[k] = $('#' + k).value); save();
    try{
      const f = N.fn(T.tf, 'x', EC.M()), g = T.tf2.trim() ? N.fn(T.tf2, 'x', EC.M()) : null;
      const s = +EC.evaluate(String(T.ts)), st = +EC.evaluate(String(T.tstep)), n = Math.min(500, Math.max(1, Math.round(+EC.evaluate(String(T.tn)))));
      const rows = []; for (let k = 0; k < n; k++){ const x = N.clean(s + k * st); rows.push([x, f(x), g ? g(x) : null]); }
      const me = T.tm.trim() ? T.tm.trim().split(/[\s,;]+/).map(q => { const y = +EC.evaluate(q); if (!isFinite(y)) throw new Error(`“${q}” is not a number`); return y; }) : null;
      const head = ['x', 'y1', ...(g ? ['y2'] : []), ...(me ? ['measured', 'error %'] : [])];
      rows.forEach((q, k) => { if (!g) q.length = 2; if (me){ const y = me[k]; q.push(y == null ? null : y, y == null || !q[1] ? null : N.clean((y - q[1]) / Math.abs(q[1]) * 100)); } });
      sheet = [head, ...rows]; csv = sheet.map(q => q.map(x => x ?? '').join(',')).join('\n');
      const er = me ? rows.map(q => q[q.length - 1]).filter(x => x != null) : [];
      $('#tout').innerHTML = `<table class="t" style="width:100%"><thead><tr>${head.map(q => `<th>${q}</th>`).join('')}</tr></thead><tbody>${rows.map(q => `<tr>${q.map((x, k) => `<td>${x == null ? '—' : esc(k > 1 && head[k] === 'error %' ? x.toFixed(2) : fmt.num(x))}</td>`).join('')}</tr>`).join('')}</tbody></table>${er.length ? `<p class="hint">Error = (measured − y1) / |y1|. Mean size ${(er.reduce((a, x) => a + Math.abs(x), 0) / er.length).toFixed(2)} %, largest ${Math.max(...er.map(Math.abs)).toFixed(2)} %.</p>` : ''}`;
    }catch(e){ sheet = null; $('#tout').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#tgo').addEventListener('click', go); body.firstElementChild.addEventListener('change', go);
  $('#txlsx').addEventListener('click', () => { go(); if (!sheet) return; const a = document.createElement('a'); a.href = URL.createObjectURL(EC.xlsx([{name: 'Table of values', rows: sheet}])); a.download = 'table.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  $('#tcopy').addEventListener('click', async e => { try{ await navigator.clipboard.writeText(csv); e.target.textContent = 'Copied ✓'; }catch(x){ e.target.textContent = 'Copy not available here'; } setTimeout(() => e.target.textContent = 'Copy (CSV)', 1800); });
  go();
}

/* ---- units ---- */
const UNITS = {'Length': ['m','cm','mm','km','inch','ft','yard','mile','um','nm'], 'Area': ['m^2','cm^2','mm^2','ft^2','inch^2','hectare','acre'], 'Volume': ['m^3','liter','ml','cm^3','gallon','ft^3'], 'Mass': ['kg','g','mg','tonne','lb','oz','slug'], 'Force': ['N','kN','lbf','kgf'], 'Pressure': ['Pa','kPa','MPa','bar','atm','psi','ksi','mmHg'], 'Energy': ['J','kJ','Wh','kWh','cal','kcal','eV','BTU'], 'Power': ['W','kW','MW','hp','BTU/h'], 'Temperature': ['degC','degF','K'], 'Speed': ['m/s','km/h','mph','knot'], 'Voltage': ['V','mV','uV','kV','MV'], 'Current': ['A','mA','uA','nA','kA'], 'Resistance': ['ohm','mohm','kohm','Mohm'], 'Conductance': ['S','mS','uS'], 'Capacitance': ['F','mF','uF','nF','pF'], 'Inductance': ['H','mH','uH','nH'], 'Charge': ['C','mC','uC','nC','mAh','Ah'], 'Frequency': ['Hz','kHz','MHz','GHz'], 'Angle': ['rad','deg','grad','rotation'], 'Time': ['s','ms','us','min','hour','day']};
// How big each unit is against the first unit of its category (m, m², m³, kg, N, Pa, J, W, m/s, …).
// The conversion is done with this table and not with mathjs, and the calculator knows the same units (js/core.js, UNITS).
// Every number here is mathjs's own conversion factor, so a conversion that worked before gives exactly the same
// answer to the last digit; only the seven units mathjs did not know carry a textbook factor.
const UF = {
  "Length": {"m": 1, "cm": 0.01, "mm": 0.001, "km": 1000, "inch": 0.0254, "ft": 0.3048, "yard": 0.9144, "mile": 1609.344, "um": 0.000001, "nm": 1e-9},
  "Area": {"m^2": 1, "cm^2": 0.0001, "mm^2": 0.000001, "ft^2": 0.09290304, "inch^2": 0.00064516, "hectare": 10000, "acre": 4046.86},
  "Volume": {"m^3": 1, "liter": 0.001, "ml": 0.000001, "cm^3": 0.0000010000000000000002, "gallon": 0.003785411784, "ft^3": 0.028316846592000004},
  "Mass": {"kg": 1, "g": 0.001, "mg": 0.000001, "tonne": 1000, "lb": 0.45359237, "oz": 0.028349523125, "slug": 14.593902937206364},
  "Force": {"N": 1, "kN": 1000, "lbf": 4.4482216152605, "kgf": 9.80665},
  "Pressure": {"Pa": 1, "kPa": 1000, "MPa": 1000000, "bar": 100000, "atm": 101325, "psi": 6894.75729276459, "ksi": 6894757.29276459, "mmHg": 133.322},
  "Energy": {"J": 1, "kJ": 1000, "Wh": 3600, "kWh": 3600000, "cal": 4.184, "kcal": 4184, "eV": 1.602176565e-19, "BTU": 1055.05585262},
  "Power": {"W": 1, "kW": 1000, "MW": 1000000, "hp": 745.6998715386, "BTU/h": 0.2930710701722222},
  "Speed": {"m/s": 1, "km/h": 0.2777777777777778, "mph": 0.44704, "knot": 0.5144444444444445},
  "Voltage": {"V": 1, "mV": 0.001, "uV": 0.000001, "kV": 1000, "MV": 1000000},
  "Current": {"A": 1, "mA": 0.001, "uA": 0.000001, "nA": 1e-9, "kA": 1000},
  "Resistance": {"ohm": 1, "mohm": 0.001, "kohm": 1000, "Mohm": 1000000},
  "Conductance": {"S": 1, "mS": 0.001, "uS": 0.000001},
  "Capacitance": {"F": 1, "mF": 0.001, "uF": 0.000001, "nF": 1e-9, "pF": 1e-12},
  "Inductance": {"H": 1, "mH": 0.001, "uH": 0.000001, "nH": 1e-9},
  "Charge": {"C": 1, "mC": 0.001, "uC": 0.000001, "nC": 1e-9, "mAh": 3.6, "Ah": 3600},
  "Frequency": {"Hz": 1, "kHz": 1000, "MHz": 1000000, "GHz": 1000000000},
  "Angle": {"rad": 1, "deg": 0.017453292519943295, "grad": 0.015707963267948967, "rotation": 6.283185307179586},
  "Time": {"s": 1, "ms": 0.001, "us": 0.000001, "min": 60, "hour": 3600, "day": 86400}
};
// temperature is the one category with an offset, so it goes through kelvin
const TOK = {'degC': x => x + 273.15, 'degF': x => (x - 32) * 5 / 9 + 273.15, 'K': x => x};
const FROMK = {'degC': k => k - 273.15, 'degF': k => (k - 273.15) * 9 / 5 + 32, 'K': k => k};
const conv = (x, from, to, cat) => cat === 'Temperature' ? FROMK[to](TOK[from](x)) : x * UF[cat][from] / UF[cat][to];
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
    const cat = $('#ucat').value;
    try{
      const x = +EC.evaluate(T.uv);
      if (!isFinite(x)) throw new Error('Enter a number to convert.');
      $('#uout').textContent = `${fmt.num(x)} ${T.uf} = ${fmt.num(conv(x, T.uf, T.ut, cat))} ${T.ut}`;
      $('#uall').textContent = UNITS[cat].filter(k => k !== T.uf).map(k => `${fmt.num(conv(x, T.uf, k, cat))} ${k}`).join('\n');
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
const TOL = [['Gold ±5%', '#c9a227', 5], ['Silver ±10%', '#b8b8b8', 10], ['Brown ±1%', '#7b3f00', 1], ['Red ±2%', '#d81e1e', 2], ['Green ±0.5%', '#1a9b3c', .5], ['Blue ±0.25%', '#1d5fd6', .25], ['Violet ±0.1%', '#7b3fc4', .1]];
// 4.7k, 330, 1M, and the letter-as-decimal-point way resistors are marked: 4k7 = 4.7 kΩ, 1R5 = 1.5 Ω, R47 = 0.47 Ω
function ohms(t){
  const s = String(t).trim().replace(/Ω|ohms?$/i, '').replace(/[\s,]/g, '');
  if (!s) return NaN;
  const plain = /^(\d*\.?\d+)([kKmMgG]?)$/.exec(s);
  if (plain) return +plain[1] * ({'': 1, 'k': 1e3, 'm': 1e6, 'g': 1e9}[plain[2].toLowerCase()]);
  const marked = /^(\d*)([kKmMgGrR])(\d*)$/.exec(s);
  if (marked){
    const suf = marked[2].toLowerCase(), mul = suf === 'r' ? 1 : {'k': 1e3, 'm': 1e6, 'g': 1e9}[suf];
    return +((marked[1] || '0') + (marked[3] ? '.' + marked[3] : '')) * mul;
  }
  return NaN;
}
function res(){
  const five = !!T.b5; if (!Array.isArray(T.bands5) || T.bands5.length !== 5) T.bands5 = [4, 7, 0, 1, 2];
  const b = five ? T.bands5 : T.bands, nd = five ? 3 : 2, digits = b.slice(0, nd).reduce((a, d) => a * 10 + d, 0), val = digits * MULT[b[nd]][2], tol = TOL[b[nd + 1]] || TOL[0];
  const sel = (i, arr, l) => `<label class="field">${l}<select class="inp" data-b="${i}">${arr.map((c, k) => `<option value="${k}" ${b[i] === k ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>`;
  const pic = (cols, w) => { const xs = cols.length === 5 ? [72, 102, 132, 162, 232] : [80, 115, 150, 230]; return `<svg viewBox="0 0 320 80" style="width:100%;max-width:${w}px;display:block;margin:auto" role="img" aria-label="Resistor bands"><path d="M0 40H40M280 40H320" stroke="#999" stroke-width="5"/><rect x="40" y="10" width="240" height="60" rx="26" fill="#d9c08f"/>${cols.map((c, i) => `<rect x="${xs[i]}" y="10" width="16" height="60" fill="${c}"/>`).join('')}</svg>`; };
  const e = x => `${fmt.eng(x, true) || fmt.num(x)}Ω`;
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Colors → value</h3><div class="row" style="margin-bottom:10px">Bands ${[4, 5].map(k => `<button class="btn sm" data-nb="${k}" aria-pressed="${five === (k === 5)}">${k}</button>`).join('')}</div>
  ${pic([...b.slice(0, nd).map(d => RC[d][1]), MULT[b[nd]][1], tol[1]], 420)}
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px">${b.slice(0, nd).map((_, i) => sel(i, RC, `Digit ${i + 1}`)).join('')}${sel(nd, MULT, 'Multiplier')}${sel(nd + 1, TOL, 'Tolerance')}</div>
  <div class="res" id="cout" style="margin-top:10px;font-size:22px"><b>${esc(e(val))}</b>  ±${tol[2]}%\n<span style="font-size:14px">Range: ${esc(e(val * (1 - tol[2] / 100)))} → ${esc(e(val * (1 + tol[2] / 100)))}</span></div></div>
  <div class="card"><h3>Value → colors</h3><label class="field">Value (e.g. 4.7k, 4k7, 330 or 1M) <input class="inp" id="rv" value="${esc(T.rv)}" autocomplete="off"></label><div class="res" id="rout" style="margin-top:10px"></div></div></div>`;
  body.querySelectorAll('[data-b]').forEach(q => q.addEventListener('change', () => { b[+q.dataset.b] = +q.value; save(); res(); }));
  body.querySelectorAll('[data-nb]').forEach(q => q.addEventListener('click', () => { T.b5 = q.dataset.nb === '5'; save(); res(); }));
  const go = () => {
    T.rv = $('#rv').value; save(); const out = $('#rout'), x = ohms(T.rv);
    if (!isFinite(x) || !(x > 0)){ out.textContent = 'Enter a value like 4.7k, 4k7 or 330'; return; }
    let p = Math.floor(Math.log10(x) + 1e-12) - nd + 1, d = Math.round(x / 10 ** p); if (d >= 10 ** nd){ d /= 10; p++; } if (p > 9 || p < -2){ out.textContent = `Outside the ${nd + 2}-band range`; return; }
    const mi = p >= 0 ? p : p === -1 ? 10 : 11, ds = String(d).padStart(nd, '0').split('').map(Number), T0 = five ? TOL[2] : TOL[0], y = d * 10 ** p;
    out.innerHTML = `${ds.map(q => RC[q][0]).join(' – ')} – ${MULT[mi][0]} – ${T0[0].replace(' ', ' (')})\n${Math.abs(y / x - 1) > 1e-6 ? `Nearest ${nd}-digit value: ${esc(e(y))}\n` : ''}${pic([...ds.map(q => RC[q][1]), MULT[mi][1], T0[1]], 260)}`; };
  $('#rv').addEventListener('input', go); go();
}

/* ---- constants ---- */
const CONST = [['Speed of light','c','299792458','m/s'],['Elementary charge','e','1.602176634e-19','C'],['Planck constant','h','6.62607015e-34','J·s'],['Boltzmann constant','k','1.380649e-23','J/K'],['Vacuum permittivity ε₀','ε₀','8.8541878128e-12','F/m'],['Vacuum permeability μ₀','μ₀','1.25663706212e-6','H/m'],['Standard gravity','g','9.80665','m/s²'],['Avogadro constant','Nₐ','6.02214076e23','1/mol'],['Gas constant','R','8.314462618','J/(mol·K)'],['Electron mass','mₑ','9.1093837015e-31','kg'],['Thermal voltage kT/q','V_T','0.025852','V'],['Stefan–Boltzmann constant','σ','5.670374419e-8','W/(m²·K⁴)']];
function constants(){
  body.innerHTML = `<div class="pad"><table class="t" style="width:100%;direction:ltr"><thead><tr><th style="text-align:start">Constant</th><th>Symbol</th><th>Value</th><th>Unit</th><th></th></tr></thead><tbody>${CONST.map((c, i) => `<tr><td style="text-align:start;font-family:inherit">${esc(c[0])}</td><td>${esc(c[1])}</td><td class="ltr">${esc(c[2])}</td><td class="ltr">${esc(c[3])}</td><td><button class="btn sm" data-c="${i}">To calc</button></td></tr>`).join('')}</tbody></table></div>`;
  const vi = CONST.findIndex(c => c[1] === 'V_T'), tr = body.querySelectorAll('tbody tr')[vi], cell = tr.children[2]; if (T.tk == null) T.tk = '300';
  tr.children[0].insertAdjacentHTML('beforeend', ` <label class="tkl">at <input class="inp" id="tk" value="${esc(T.tk)}" inputmode="decimal" aria-label="Temperature in kelvin"> K</label>`);
  const vt = () => { const k = parseFloat($('#tk').value); T.tk = $('#tk').value; save(); if (!(k > 0)){ cell.textContent = '—'; return; } CONST[vi][2] = String(+(1.380649e-23 * k / 1.602176634e-19).toPrecision(5)); cell.textContent = CONST[vi][2]; }; $('#tk').addEventListener('input', vt); vt();
  body.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => { EC.calc.insert(CONST[+b.dataset.c][2]); EC.go('calc'); }));
}
const views = {base, kmap, table, units, res, const: constants};
v.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  v.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  b.scrollIntoView({inline: 'center', block: 'nearest'}); views[b.dataset.tab]();
});
base();
})();
