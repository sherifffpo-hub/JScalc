/* Electric circuits app: draw a DC circuit on the grid, get the step-by-step solution in the course's method
   (Nodal / Mesh / Thévenin–Norton / Superposition / Series–parallel). Engine: elecsolve.js */
(function(){
'use strict';
const {$, esc} = EC, X = EC.esolve, S = X.S;
const v = $('#v-elec');
const UNIT = {R: 'Ω', V: 'V', I: 'A'};
const PAL = [
  ['R', 'Resistor', '<path d="M1 10h6l2-5 3 10 3-10 3 10 3-10 3 10 2-5h6"/>'],
  ['V', 'V source', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M13.5 10h3M15 8.5v3M19.5 10h3"/>'],
  ['I', 'I source', '<path d="M1 10h10M25 10h10"/><circle cx="18" cy="10" r="7"/><path d="M14 10h8M19 7l3 3-3 3"/>'],
  ['G', 'Dependent', '<path d="M1 10h9M26 10h9M18 2l8 8-8 8-8-8z"/><path d="M14.5 10h7M18.5 7.5l3 2.5-3 2.5"/>'],
  ['GND', 'Ground', '<path d="M18 1v9M9 10h18M12 14h12M15 18h6"/>'],
  ['T', 'Terminal a/b', '<path d="M1 10h12"/><circle cx="17" cy="10" r="4"/><path d="M24 4l6 12M30 4l-6 12" style="stroke-width:0"/>'],
  ['W', 'Wire', '<path d="M2 16h12V4h20"/><circle cx="2" cy="16" r="2"/><circle cx="34" cy="4" r="2"/>']
];
const METHODS = [['nodal', 'Nodal'], ['mesh', 'Mesh'], ['thevenin', 'Thévenin / Norton'], ['superposition', 'Superposition'], ['seriesParallel', 'Series / Parallel']];
const DEPT = {E: 'VCVS  v = k·vx', H: 'CCVS  v = k·ix', G: 'VCCS  i = k·vx', F: 'CCCS  i = k·ix'};

v.innerHTML = `<div class="ctool">${PAL.map(([t, n, s]) => `<button class="pal" data-t="${t}" aria-pressed="false" title="${n}"><svg viewBox="0 0 36 20">${s}</svg>${n}</button>`).join('')}
 <span class="sep"></span>
 <button class="btn sm" id="erot" title="R">Rotate ⟳</button><button class="btn sm" id="edel">Delete</button><button class="btn sm" id="eundo">Undo</button><button class="btn sm" id="efit">Fit</button><button class="btn sm" id="eclr">Clear all</button>
 <select class="inp" id="epre" style="width:auto;min-width:180px;flex:none;min-height:38px;font-size:14px"><option value="">Lecture examples…</option>
  <option value="sp">Series/Parallel + division</option><option value="nodal">Nodal: 3.1 A / −1.4 A</option><option value="supernode">Supernode (10 V between two nodes)</option><option value="mesh">Mesh: 42 V / 10 V</option><option value="smesh">Supermesh: shared 7 A source</option><option value="thev">Thévenin with a dependent source (vx/4)</option><option value="bridge">Wheatstone bridge</option><option value="lab">Lab circuit (9 V + 3.7 V)</option></select>
</div>
<div class="ewrap"><div class="ecv"><svg id="esvg" class="full"><defs><pattern id="egrid" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1.3" style="fill:var(--grid2)"/><circle cx="${S}" cy="0" r="1.3" style="fill:var(--grid2)"/><circle cx="0" cy="${S}" r="1.3" style="fill:var(--grid2)"/><circle cx="${S}" cy="${S}" r="1.3" style="fill:var(--grid2)"/></pattern>
  <marker id="earr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" style="fill:var(--g2)"/></marker></defs>
  <rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#egrid)"/><g id="ew"></g><g id="ep"></g><g id="eann"></g><path id="etmp" class="ew" style="stroke-dasharray:6 5;stroke:var(--sel)" d=""/></svg>
  <div class="ehint" id="ehint"></div></div>
 <aside class="esd"><div id="eprop" class="eprop"></div>
  <div class="tabs" id="etabs" role="tablist">${METHODS.map(([k, n]) => `<button role="tab" data-m="${k}" aria-selected="false">${n}</button>`).join('')}</div>
  <div class="eopt"><label><input type="checkbox" id="esym"> Show symbols (R<sub>1</sub>, V<sub>1</sub>…) instead of numbers</label></div>
  <div class="scroll eout" id="eout"></div></aside></div>`;

const svg = $('#esvg'), gw = $('#ew'), gp = $('#ep'), ga = $('#eann'), tmp = $('#etmp');
let meth = EC.store.get('elec.m', 'nodal'), sym = EC.store.get('elec.sym', false);
let C = EC.store.get('elec', null) || preset('nodal');
let sel = null, arm = null, cam = {x: -60, y: -60, z: 1}, nid = 1;
const undo = [];
const reId = () => { nid = 1; C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1)); };
reId();
const save = () => EC.store.set('elec', C);
const snap = () => { undo.push(JSON.stringify(C)); if (undo.length > 60) undo.shift(); };
const part = id => C.parts.find(p => p.id === id);
const g = x => Math.round(x / S) * S;
const TWO = X.TWO;

// ---------- drawing ----------
function body(p){
  const t = p.t, dep = X.DEP[t], vt = X.VT[t];
  if (t === 'R') return '<path class="eb" d="M0 -40V-24L8 -20L-8 -12L8 -4L-8 4L8 12L-8 20L0 24V40"/>';
  let s = dep ? '<path class="eb" d="M0 -40V-20M0 20V40M0 -20L20 0L0 20L-20 0Z"/>' : '<path class="eb" d="M0 -40V-17M0 17V40"/><circle class="eb" r="17"/>';
  if (!vt) s += '<path class="eb" d="M0 -10V10M-5 4L0 10L5 4"/>';
  return s;
}
function upright(p){ // + / − marks and labels that must not rotate
  const r = p.rot || 0, P = (dx, dy) => { const [a, b] = X.rot(dx, dy, r); return [p.x + a, p.y + b]; };
  let s = '';
  if (X.VT[p.t]){ const [a, b] = P(0, -8), [c, d] = P(0, 9); s += `<path class="eb thin" d="M${a - 4} ${b}h8M${a} ${b - 4}v8M${c - 4} ${d}h8"/>`; }
  const vert = r % 2 === 0, unitTxt = TWO[p.t] ? valTxt(p) : '';
  if (p.t === 'GND') return `<path class="eb" d="M${p.x} ${p.y}v10M${p.x - 14} ${p.y + 10}h28M${p.x - 9} ${p.y + 16}h18M${p.x - 4} ${p.y + 22}h8"/>`;
  if (p.t === 'T') return `<circle class="eb" cx="${p.x}" cy="${p.y}" r="6" style="fill:var(--panel)"/><text class="elab" x="${p.x + 10}" y="${p.y - 8}" style="font-size:16px">${esc(p.lab || '?')}</text>`;
  const L = esc(p.lab);
  if (vert){ const o = X.DEP[p.t] ? 26 : 24; s += `<text class="elab" x="${p.x + o}" y="${p.y - 3}">${L}</text><text class="eval" x="${p.x + o}" y="${p.y + 13}">${unitTxt}</text>`; }
  else s += `<text class="elab" x="${p.x}" y="${p.y - 24}" text-anchor="middle">${L} <tspan class="eval">${unitTxt}</tspan></text>`;
  return s;
}
function valTxt(p){
  if (X.DEP[p.t]){ const k = esc(p.k || '?'), q = X.VCTL[p.t] ? 'vx' : 'ix'; return `${k}·${q}`; }
  const s = String(p.val == null ? '' : p.val).trim();
  return esc(s) + (/[a-zΩ]$/i.test(s) && !/[kKmMuµnpG]$/.test(s) ? '' : ' ' + UNIT[p.t]);
}
function wpath(w){ const s = X.wireSegs(w); if (!s.length) return ''; return `M${w.a.x} ${w.a.y}` + s.map(q => `L${q[1].x} ${q[1].y}`).join(''); }
let N = null, last = null;
function render(){
  gw.innerHTML = C.wires.map(w => `<path class="ew ${sel && sel.k === 'w' && sel.id === w.id ? 'sel' : ''}" d="${wpath(w)}"/><path class="hit" data-w="${w.id}" d="${wpath(w)}" style="stroke:transparent;stroke-width:16;fill:none"/>`).join('') + junctions();
  gp.innerHTML = C.parts.map(p => {
    const S0 = sel && sel.k === 'p' && sel.id === p.id, tw = TWO[p.t];
    const hit = tw ? (() => { const [a, b] = X.rot(22, 44, p.rot || 0); return `<rect class="hit" x="${p.x - Math.abs(a)}" y="${p.y - Math.abs(b)}" width="${2 * Math.abs(a)}" height="${2 * Math.abs(b)}"/>`; })() : `<circle class="hit" cx="${p.x}" cy="${p.y + 8}" r="18"/>`;
    const pins = X.pinsOf(p).map(q => `<circle class="epin" cx="${q.x}" cy="${q.y}" r="3"/>`).join('');
    const tag = (meth === 'thevenin' && C.load === p.id) ? `<text class="etag" x="${p.x}" y="${p.y + ((p.rot || 0) % 2 ? 34 : 4)}" text-anchor="middle" dx="${(p.rot || 0) % 2 ? 0 : -30}">R<tspan baseline-shift="sub" font-size="9">L</tspan></text>` : (meth === 'superposition' && C.target === p.id) ? `<text class="etag" x="${p.x}" y="${p.y + ((p.rot || 0) % 2 ? 34 : 4)}" text-anchor="middle" dx="${(p.rot || 0) % 2 ? 0 : -30}">★</text>` : '';
    return `<g class="epart ${S0 ? 'sel' : ''} ${(meth === 'thevenin' && C.load === p.id) ? 'load' : ''}" data-p="${p.id}">${hit}${tw ? `<g transform="translate(${p.x} ${p.y}) rotate(${(p.rot || 0) * 90})">${body(p)}</g>` : ''}${upright(p)}${pins}${tag}</g>`;
  }).join('');
  props();
  schedule();
}
function junctions(){
  const cnt = new Map(), add = (p, n = 1) => cnt.set(p.x + ',' + p.y, (cnt.get(p.x + ',' + p.y) || 0) + n);
  const segs = []; C.wires.forEach(w => X.wireSegs(w).forEach(s => segs.push(s)));
  segs.forEach(s => { add(s[0]); add(s[1]); });
  C.parts.forEach(p => X.pinsOf(p).forEach(q => add(q)));
  const keys = [...cnt.keys()];
  keys.forEach(k => { const [x, y] = k.split(',').map(Number); segs.forEach(([a, b]) => { const inside = a.x === b.x ? (x === a.x && y > Math.min(a.y, b.y) && y < Math.max(a.y, b.y)) : (y === a.y && x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x)); if (inside) add({x, y}, 2); }); });
  // L-corners count as 2 already (two segment ends) – only real junctions (≥3) get a dot
  return keys.filter(k => cnt.get(k) >= 3).map(k => { const [x, y] = k.split(','); return `<circle class="ejn" cx="${x}" cy="${y}" r="4.5"/>`; }).join('');
}
// ---------- annotations from the solution ----------
function annotate(res){
  let s = '';
  if (!N) { ga.innerHTML = ''; return; }
  // controlling-variable marks
  N.ctrls.forEach(q => {
    if (!q.c.pa) return;
    const a = q.c.pa, b = q.c.pb, vert = a.x === b.x, o = 14;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (q.kind === 'v') s += vert ? `<text class="ectl" x="${a.x - 9}" y="${a.y + 20}" text-anchor="end">+</text><text class="ectl" x="${b.x - 9}" y="${b.y - 8}" text-anchor="end">−</text><text class="ectl" x="${mx + 24}" y="${my + 30}">${q.name.replace('x', 'ₓ')}</text>`
      : `<text class="ectl" x="${a.x + 12}" y="${a.y + 22}" text-anchor="middle">+</text><text class="ectl" x="${b.x - 12}" y="${b.y + 22}" text-anchor="middle">−</text><text class="ectl" x="${mx}" y="${my + 26}" text-anchor="middle">${q.name.replace('x', 'ₓ')}</text>`;
    else { const dx = vert ? -16 : 0, dy = vert ? 0 : 16; s += `<path class="ectla" d="M${a.x + dx + (vert ? 0 : 12)} ${a.y + dy + (vert ? 12 : 0)}L${b.x + dx - (vert ? 0 : 12)} ${b.y + dy - (vert ? 12 : 0)}" marker-end="url(#earr)"/><text class="ectl" x="${mx + dx * 1.6}" y="${my + dy * 1.9 + 4}" text-anchor="middle">${q.name.replace('x', 'ₓ')}</text>`; }
  });
  if (meth === 'mesh' && res && res.M){
    res.M.forEach((m, i) => {
      const r = Math.max(10, Math.min(18, Math.sqrt(m.A) / 6)), x = m.cx, y = m.cy;
      const val = last.mesh && isFinite(last.mesh[i]) ? X.unit(last.mesh[i], 'A') : '';
      s += `<path class="emesh" d="M${x - r} ${y}A${r} ${r} 0 1 1 ${x} ${y + r}" marker-end="url(#earr)"/><text class="emt" x="${x}" y="${y + 5}" text-anchor="middle">i<tspan baseline-shift="sub" font-size="10">${m.n}</tspan></text>${val ? `<text class="emv" x="${x}" y="${y + r + 16}" text-anchor="middle">${val}</text>` : ''}`;
    });
  } else if (res && res.nm){
    const ref = res.ref;
    N.nodes.forEach((n, k) => {
      const p = n.top; if (!p) return;
      const lab = k === ref ? (N.ref == null ? 'ref (0 V)' : '') : `v${res.nm[k]}`;
      if (!lab) return;
      const val = res.R && k !== ref ? ' = ' + X.unit(res.R.v[k], 'V') : '';
      s += `<g class="enode"><circle cx="${p.x}" cy="${p.y}" r="5"/><text x="${p.x + 8}" y="${p.y - 9}">${lab.replace(/^v(\d+)$/, 'v<tspan baseline-shift="sub" font-size="10">$1</tspan>')}<tspan class="emv">${val}</tspan></text></g>`;
    });
  }
  ga.innerHTML = s;
}
// ---------- solving ----------
let tmr = 0;
function schedule(){ clearTimeout(tmr); tmr = setTimeout(solve, 40); }
function solve(){
  if (!v.classList.contains('act')) return;
  N = X.build(C);
  const o = {sym};
  if (meth === 'thevenin') o.load = C.load && N.el.some(e => e.id === C.load && e.t === 'R') ? C.load : null;
  if (meth === 'superposition') o.target = C.target && N.el.some(e => e.id === C.target) ? C.target : null;
  let res;
  try { res = X[meth](N, o); } catch (err) { res = {html: `<p class="nt err">Solver error: ${esc(err.message)}</p>`}; console.error(err); }
  last = {};
  if (meth === 'mesh' && res.R && res.M){
    // mesh current values for the canvas = solved branch-consistent values
    last.mesh = meshValues(res, N);
  }
  $('#eout').innerHTML = (N.warn ? `<p class="nt err">${N.warn}</p>` : '') + res.html;
  // nodal-type annotations for every method except mesh (they share node numbering)
  if (meth !== 'mesh' && !res.nm && N.el.length){ const r0 = X.pickRef(N), nn = X.nodeNames(N, r0.ref); res.nm = nn.nm; res.ref = r0.ref; if (!res.R) res.R = X.mna(N, r0.ref); if (meth === 'thevenin') res.R = null; }
  annotate(res);
  hint();
}
function meshValues(res, N){
  // recover mesh currents from branch currents of elements that border exactly one mesh (or by least squares)
  const M = res.M, n = M.length, rows = [], rhs = [];
  N.el.forEach(e => {
    const r = new Array(n).fill(0); let any = false;
    M.forEach((m, i) => m.els.forEach(x => { if (x.e === e){ r[i] += x.d; any = true; } }));
    if (any){ rows.push(r); rhs.push(res.R.I[e.id]); }
  });
  // normal equations
  const A = Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
  const b = Array.from({length: n}, (_, i) => rows.reduce((s, r, k) => s + r[i] * rhs[k], 0));
  try { const x = gauss(A, b); return x || []; } catch (e) { return []; }
}
function gauss(A, b){ const n = A.length, M = A.map((r, i) => [...r, b[i]]); for (let c = 0; c < n; c++){ let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++){ if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[n] / r[i]); }
function hint(){
  const h = $('#ehint');
  let s = '';
  if (arm === 'W') s = 'Drag from point to point to draw a wire. Tap “Wire” again to stop.';
  else if (arm) s = 'Tap the grid to place the part.';
  else if (meth === 'thevenin' && !C.load && !(N && N.term.a != null && N.term.b != null)) s = 'Tap a resistor to make it the load R<sub>L</sub>.';
  else if (meth === 'superposition' && !C.target) s = 'Tap an element to see its voltage and current.';
  h.innerHTML = s; h.hidden = !s;
}
// ---------- properties panel ----------
function props(){
  const el = $('#eprop'), p = sel && sel.k === 'p' ? part(sel.id) : null;
  if (!p){ el.innerHTML = sel && sel.k === 'w' ? '<div class="row"><span class="mut">Wire</span><button class="btn sm" data-a="del">Delete</button></div>' : '<div class="mut" style="font-size:13px">Pick a part above and tap the grid to place it. Drag from terminal to terminal (or from any wire) to connect. Tap a part to edit it; double-tap to rotate.</div>'; return; }
  if (el.dataset.pid === String(p.id) && el.contains(document.activeElement)) return; // don't rebuild while typing
  el.dataset.pid = p.id;
  const inp = (k, val, ph, w = 100) => `<input class="inp" data-mk data-f="${k}" value="${esc(val == null ? '' : val)}" placeholder="${ph}" autocomplete="off" spellcheck="false" style="width:${w}px;min-height:38px;padding:4px 8px">`;
  let s = `<div class="row">`;
  if (TWO[p.t]) s += `<label class="field">Name ${inp('lab', p.lab, 'R1', 74)}</label>`;
  if (p.t === 'R' || p.t === 'V' || p.t === 'I') s += `<label class="field">Value (${UNIT[p.t]}) ${inp('val', p.val, p.t === 'R' ? '4.7k' : '10')}</label>`;
  if (X.DEP[p.t]){
    const rs = C.parts.filter(q => q.t === 'R');
    s += `<label class="field">Type <select class="inp" data-f="t" style="width:auto;min-height:38px;padding:4px 6px;font-size:13px;direction:ltr">${Object.entries(DEPT).map(([k, n]) => `<option value="${k}" ${p.t === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    s += `<label class="field">k ${inp('k', p.k, '0.25', 70)}</label>`;
    s += `<label class="field">${X.VCTL[p.t] ? 'v<sub>x</sub> across' : 'i<sub>x</sub> through'} <select class="inp" data-f="ctl" style="width:auto;min-height:38px;padding:4px 6px;direction:ltr"><option value="">—</option>${rs.map(q => `<option ${q.lab === p.ctl ? 'selected' : ''}>${esc(q.lab)}</option>`).join('')}</select></label>`;
  }
  if (p.t === 'T') s += `<label class="field">Terminal <select class="inp" data-f="lab" style="width:auto;min-height:38px"><option ${p.lab === 'a' ? 'selected' : ''}>a</option><option ${p.lab === 'b' ? 'selected' : ''}>b</option></select></label>`;
  s += `<span style="flex:1"></span>${TWO[p.t] ? '<button class="btn sm" data-a="rot">Rotate ⟳</button>' : ''}<button class="btn sm" data-a="del">Delete</button></div>`;
  if (TWO[p.t]) s += `<div class="hint">${p.t === 'V' || p.t === 'E' || p.t === 'H' ? 'The + is at terminal a. ' : p.t === 'R' ? '' : 'The arrow points from a to b. '}${X.DEP[p.t] ? 'The + of v<sub>x</sub> (or the direction of i<sub>x</sub>) is at terminal a of the controlling resistor. ' : ''}Rotate the part to reverse its direction.</div>`;
  el.innerHTML = s;
}
$('#eprop').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; if (b.dataset.a === 'del') del(); if (b.dataset.a === 'rot') rotate(); });
const onField = e => {
  const f = e.target.dataset.f, p = sel && sel.k === 'p' ? part(sel.id) : null; if (!f || !p) return;
  let val = e.target.value;
  if (f === 'lab' && TWO[p.t]){
    val = val.replace(/[^A-Za-z0-9_]/g, '').slice(0, 6); if (!val) return;
    if (C.parts.some(q => q !== p && q.lab === val)) return;
    C.parts.forEach(q => { if (q.ctl === p.lab) q.ctl = val; });
  }
  if (e.type === 'input' && e.target.tagName === 'SELECT') return;
  p[f] = val;
  save(); if (e.target.tagName === 'SELECT') { delete $('#eprop').dataset.pid; render(); } else { const keep = document.activeElement; gp.innerHTML = ''; render(); keep && keep.focus && keep.focus(); }
};
$('#eprop').addEventListener('input', onField); $('#eprop').addEventListener('change', onField);
$('#eprop').addEventListener('focusin', e => { if (e.target.dataset.f) snap(); });
// ---------- interaction ----------
const world = e => { const r = svg.getBoundingClientRect(); return {x: cam.x + (e.clientX - r.left) / cam.z, y: cam.y + (e.clientY - r.top) / cam.z}; };
function view(){ const r = svg.getBoundingClientRect(); if (r.width) svg.setAttribute('viewBox', `${cam.x} ${cam.y} ${r.width / cam.z} ${r.height / cam.z}`); }
function fit(){
  const r = svg.getBoundingClientRect(); if (!r.width) return;
  const P = []; C.parts.forEach(p => X.pinsOf(p).concat([{x: p.x, y: p.y}]).forEach(q => P.push(q))); C.wires.forEach(w => { P.push(w.a, w.b); });
  if (!P.length){ cam = {x: -60, y: -60, z: 1}; view(); return; }
  const x0 = Math.min(...P.map(p => p.x)) - 80, x1 = Math.max(...P.map(p => p.x)) + 110, y0 = Math.min(...P.map(p => p.y)) - 70, y1 = Math.max(...P.map(p => p.y)) + 60;
  cam.z = Math.max(Math.min(r.width / (x1 - x0), r.height / (y1 - y0), 1.7), .35);
  cam.x = (x0 + x1) / 2 - r.width / cam.z / 2; cam.y = (y0 + y1) / 2 - r.height / cam.z / 2; view();
}
function connAt(pt){ // nearest connection point (pin / wire end / corner)
  const lim = 16 / Math.min(cam.z, 1.3); let best = null;
  const consider = q => { const d = Math.hypot(q.x - pt.x, q.y - pt.y); if (d < lim && (!best || d < best.d)) best = {d, x: q.x, y: q.y}; };
  C.parts.forEach(p => X.pinsOf(p).forEach(consider));
  C.wires.forEach(w => { consider(w.a); consider(w.b); });
  return best;
}
function nextLab(t){
  const pre = {R: 'R', V: 'V', I: 'I', E: 'E', H: 'H', G: 'G', F: 'F'}[t], used = new Set(C.parts.map(p => p.lab));
  if (t === 'T') return C.parts.some(p => p.t === 'T' && p.lab === 'a') ? 'b' : 'a';
  for (let i = 1; ; i++) if (!used.has(pre + i)) return pre + i;
}
const ptrs = new Map(); let drag = null, pinch = null, lastTap = {id: 0, t: 0};
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y}; drag = null; tmp.setAttribute('d', ''); return; }
  const pt = world(e);
  if (arm && arm !== 'W'){
    snap();
    const p = {id: nid++, t: arm, x: g(pt.x), y: g(pt.y), rot: arm === 'R' ? 3 : 0, lab: nextLab(arm), val: {R: '10', V: '10', I: '1'}[arm] || ''};
    if (arm === 'G'){ p.k = '0.5'; const r = C.parts.find(q => q.t === 'R'); p.ctl = r ? r.lab : ''; }
    C.parts.push(p); sel = {k: 'p', id: p.id}; setArm(null); save(); render(); return;
  }
  const c = connAt(pt), gpart = e.target.closest('[data-p]'), wire = e.target.closest('[data-w]');
  if (arm === 'W' || (c && !(gpart && !c))){
    const s0 = c || {x: g(pt.x), y: g(pt.y)};
    drag = {k: 'wire', a: {x: s0.x, y: s0.y}, sx: e.clientX, sy: e.clientY, vf: null}; return;
  }
  if (gpart){
    const p = part(+gpart.dataset.p); sel = {k: 'p', id: p.id};
    if (meth === 'thevenin' && p.t === 'R') C.load = p.id;
    if (meth === 'superposition' && TWO[p.t]) C.target = p.id;
    const now = Date.now(); if (lastTap.id === p.id && now - lastTap.t < 350 && TWO[p.t]){ rotate(); lastTap = {id: 0, t: 0}; return; } lastTap = {id: p.id, t: now};
    const pins = X.pinsOf(p), att = [];
    C.wires.forEach(w => ['a', 'b'].forEach(k => { if (pins.some(q => q.x === w[k].x && q.y === w[k].y)) att.push({w, k, x: w[k].x, y: w[k].y}); }));
    drag = {k: 'move', p, ox: pt.x - p.x, oy: pt.y - p.y, px: p.x, py: p.y, sx: e.clientX, sy: e.clientY, moved: false, att};
    render(); return;
  }
  if (wire){ // drag from a wire = new branch (T-junction) from the nearest grid point; tap = select
    drag = {k: 'wire', a: {x: g(pt.x), y: g(pt.y)}, sx: e.clientX, sy: e.clientY, vf: null, wid: +wire.dataset.w}; return; }
  if (sel){ sel = null; render(); }
  drag = {k: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y};
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), z = Math.min(Math.max(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .3), 4);
    const wx = pinch.cx + (pinch.mx - r.left) / pinch.z, wy = pinch.cy + (pinch.my - r.top) / pinch.z;
    cam.z = z; cam.x = wx - (pinch.mx - r.left) / z; cam.y = wy - (pinch.my - r.top) / z; view(); return;
  }
  if (!drag) return;
  if (drag.k === 'pan'){ cam.x = drag.cx - (e.clientX - drag.sx) / cam.z; cam.y = drag.cy - (e.clientY - drag.sy) / cam.z; view(); }
  else if (drag.k === 'move'){
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6){ drag.moved = true; snap(); }
    if (drag.moved){
      const pt = world(e), nx = g(pt.x - drag.ox), ny = g(pt.y - drag.oy);
      if (nx !== drag.p.x || ny !== drag.p.y){ drag.p.x = nx; drag.p.y = ny; const dx = nx - drag.px, dy = ny - drag.py; drag.att.forEach(a => { a.w[a.k] = {x: a.x + dx, y: a.y + dy}; }); render(); }
    }
  } else if (drag.k === 'wire'){
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.vf == null && Math.hypot(dx, dy) > 8) drag.vf = Math.abs(dy) > Math.abs(dx);
    const pt = world(e), b = {x: g(pt.x), y: g(pt.y)};
    tmp.setAttribute('d', wpath({a: drag.a, b, vf: drag.vf}) || '');
  }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (!drag) return;
  if (drag.k === 'move' && drag.moved){ save(); render(); }
  if (drag.k === 'wire'){
    tmp.setAttribute('d', '');
    const pt = world(e), c = connAt(pt), b = c ? {x: c.x, y: c.y} : {x: g(pt.x), y: g(pt.y)};
    if (drag.wid && drag.vf == null){ sel = {k: 'w', id: drag.wid}; render(); }
    else if (b.x !== drag.a.x || b.y !== drag.a.y){ snap(); const w = {id: nid++, a: drag.a, b, vf: !!drag.vf}; C.wires.push(w); sel = null; save(); render(); }
  }
  drag = null;
};
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), pt = world(e); cam.z = Math.min(Math.max(cam.z * Math.exp(-e.deltaY * .0015), .3), 4); cam.x = pt.x - (e.clientX - r.left) / cam.z; cam.y = pt.y - (e.clientY - r.top) / cam.z; view(); }, {passive: false});
function setArm(t){ arm = t; v.querySelectorAll('.pal').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); svg.style.cursor = t ? 'crosshair' : ''; hint(); }
v.querySelector('.ctool').addEventListener('click', e => { const b = e.target.closest('.pal'); if (b) setArm(arm === b.dataset.t ? null : b.dataset.t); });
function rotate(){
  const p = sel && sel.k === 'p' ? part(sel.id) : null; if (!p || !TWO[p.t]) return;
  snap();
  const before = X.pinsOf(p); p.rot = ((p.rot || 0) + 1) % 4; const after = X.pinsOf(p);
  // wires follow their pin (they are L-shaped, so any new pin position still works)
  const moves = [];
  C.wires.forEach(w => ['a', 'b'].forEach(k => { const i = before.findIndex(q => q.x === w[k].x && q.y === w[k].y); if (i >= 0) moves.push([w, k, i]); }));
  moves.forEach(([w, k, i]) => { w[k] = {x: after[i].x, y: after[i].y}; });
  delete $('#eprop').dataset.pid; save(); render();
}
function del(){
  if (!sel) return; snap();
  if (sel.k === 'p'){ C.parts = C.parts.filter(p => p.id !== sel.id); if (C.load === sel.id) C.load = null; if (C.target === sel.id) C.target = null; }
  else C.wires = C.wires.filter(w => w.id !== sel.id);
  sel = null; save(); render();
}
$('#erot').addEventListener('click', rotate);
$('#edel').addEventListener('click', del);
$('#eundo').addEventListener('click', () => { if (!undo.length) return; C = JSON.parse(undo.pop()); reId(); sel = null; save(); render(); });
$('#efit').addEventListener('click', fit);
let clrArm = 0;
$('#eclr').addEventListener('click', e => { if (Date.now() - clrArm < 2500){ snap(); C = {parts: [], wires: []}; sel = null; save(); render(); e.target.textContent = 'Clear all'; } else { clrArm = Date.now(); e.target.textContent = 'Tap again to confirm'; setTimeout(() => { e.target.textContent = 'Clear all'; }, 2500); } });
$('#epre').addEventListener('change', e => { if (!e.target.value) return; snap(); C = preset(e.target.value); reId(); sel = null; save(); setMeth(meth); fit(); e.target.value = ''; });
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act') || e.target.matches('input,textarea,select')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') del();
  else if (e.key === 'r' || e.key === 'R') rotate();
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z'){ e.preventDefault(); $('#eundo').click(); }
  else if (e.key === 'Escape'){ setArm(null); sel = null; render(); }
});
function setMeth(m){
  meth = m; EC.store.set('elec.m', m);
  $('#etabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === m));
  render();
}
$('#etabs').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) setMeth(b.dataset.m); });
$('#esym').checked = sym;
$('#esym').addEventListener('change', e => { sym = e.target.checked; EC.store.set('elec.sym', sym); schedule(); });
const ro = new ResizeObserver(view); ro.observe(svg);

// ---------- presets (circuits from the lectures + the lab) ----------
function preset(k){
  let id = 1; const P = [], W = [];
  const p = (t, x, y, rot, val, lab, extra = {}) => { P.push(Object.assign({id: id++, t, x, y, rot, val: String(val), lab}, extra)); };
  const w = (ax, ay, bx, by, vf) => W.push({id: 1000 + W.length, a: {x: ax, y: ay}, b: {x: bx, y: by}, vf: !!vf});
  const gnd = (x, y) => p('GND', x, y, 0, '', '');
  const o = {load: null, target: null};
  if (k === 'mesh'){ p('V', 0, 80, 0, 42, 'V1'); p('R', 80, 40, 3, 6, 'R1'); p('R', 160, 80, 0, 3, 'R2'); p('R', 240, 40, 3, 4, 'R3'); p('V', 320, 80, 2, 10, 'V2'); gnd(160, 120); w(0, 40, 40, 40); w(120, 40, 200, 40); w(280, 40, 320, 40); w(0, 120, 320, 120); o.m = 'mesh'; }
  else if (k === 'nodal'){ p('I', 0, 80, 2, 3.1, 'I1'); p('R', 80, 80, 0, 2, 'R1'); p('R', 160, 40, 3, 5, 'R2'); p('R', 240, 80, 0, 1, 'R3'); p('I', 320, 80, 0, -1.4, 'I2'); gnd(160, 120); w(0, 40, 120, 40); w(200, 40, 320, 40); w(0, 120, 320, 120); o.m = 'nodal'; }
  else if (k === 'smesh'){ p('V', 0, 180, 0, 7, 'V1'); p('R', 80, 120, 3, 1, 'R1'); p('R', 240, 120, 3, 3, 'R2'); p('R', 160, 0, 3, 2, 'R3'); p('I', 160, 180, 0, 7, 'I1'); p('R', 320, 180, 0, 1, 'R4'); gnd(160, 240);
    w(0, 120, 0, 140); w(0, 220, 0, 240); w(0, 120, 40, 120); w(120, 120, 200, 120); w(280, 120, 320, 120); w(0, 0, 120, 0); w(200, 0, 320, 0); w(0, 0, 0, 120); w(320, 0, 320, 120); w(160, 120, 160, 140); w(160, 220, 160, 240); w(320, 120, 320, 140); w(320, 220, 320, 240); w(0, 240, 320, 240); o.m = 'mesh'; }
  else if (k === 'thev'){ p('G', 0, 80, 0, '', 'G1', {k: '0.25', ctl: 'R3'}); p('R', 80, 40, 0, 20, 'R1'); p('V', 80, 120, 0, 15, 'V1'); p('R', 160, 40, 0, 15, 'R2'); p('R', 160, 120, 0, 5, 'R3'); p('T', 240, 0, 0, '', 'a'); p('T', 240, 160, 0, '', 'b'); gnd(160, 160);
    w(0, 0, 0, 40); w(0, 120, 0, 160); w(0, 0, 240, 0); w(0, 160, 240, 160); o.m = 'thevenin'; }
  else if (k === 'lab'){ p('V', 0, 120, 0, 9, 'V1'); p('R', 40, 40, 3, 330, 'R1'); p('R', 120, 40, 3, 470, 'R3'); p('R', 160, 120, 0, '1k', 'R2'); p('R', 200, 40, 3, 330, 'R5'); p('R', 280, 40, 3, 470, 'R6'); p('V', 320, 120, 0, 3.7, 'V2'); p('R', 400, 120, 0, '1k', 'R4'); gnd(160, 200);
    w(0, 40, 0, 80); w(0, 160, 0, 200); w(160, 40, 160, 80); w(160, 160, 160, 200); w(320, 40, 320, 80); w(320, 40, 400, 40); w(400, 40, 400, 80); w(320, 160, 320, 200); w(400, 160, 400, 200); w(0, 200, 400, 200); o.m = 'nodal'; }
  else if (k === 'sp'){ p('V', 0, 80, 0, 12, 'V1'); p('R', 80, 40, 3, 4, 'R1'); p('R', 160, 80, 0, 6, 'R2'); p('R', 240, 80, 0, 3, 'R3'); gnd(0, 120); w(0, 40, 40, 40); w(120, 40, 240, 40); w(0, 120, 240, 120); o.m = 'seriesParallel'; }
  else if (k === 'bridge'){ p('V', 0, 120, 0, 10, 'V1'); p('R', 120, 80, 0, 1, 'R1'); p('R', 120, 160, 0, 2, 'R2'); p('R', 280, 80, 0, 3, 'R3'); p('R', 280, 160, 0, 4, 'R4'); p('R', 200, 120, 3, 5, 'R5'); gnd(0, 200);
    w(0, 80, 0, 40); w(0, 40, 280, 40); w(120, 120, 160, 120); w(240, 120, 280, 120); w(0, 160, 0, 200); w(0, 200, 280, 200); o.m = 'mesh'; }
  else if (k === 'supernode'){ // Hambley-style: 10 V between v1 and v2, v3 fixed by a 15 V source
    p('V', 120, 0, 1, 10, 'V1'); p('R', 40, 80, 0, 5, 'R1'); p('R', 200, 80, 0, 10, 'R2'); p('R', 280, 0, 3, 2, 'R3'); p('V', 360, 80, 0, -15, 'V2'); p('R', 200, -80, 3, 4, 'R4'); gnd(200, 120);
    w(40, 40, 40, 0); w(40, 0, 80, 0); w(160, 0, 240, 0); w(200, 0, 200, 40); w(320, 0, 360, 0); w(360, 0, 360, 40); w(40, 120, 360, 120); w(40, 0, 40, -80); w(40, -80, 160, -80); w(240, -80, 360, -80); w(360, -80, 360, 0); o.m = 'nodal'; }
  if (o.m){ meth = o.m; EC.store && EC.store.set('elec.m', meth); }
  return {parts: P, wires: W, load: null, target: null};
}
EC.elec = {show(){ view(); if (!this.fitted){ this.fitted = true; fit(); } setMeth(meth); }, get: () => C, load: k => { C = preset(k); reId(); sel = null; save(); setMeth(meth); fit(); }};
$('#etabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === meth));
})();
