/* Circuit app: touch logic-circuit editor with live simulation, truth table and minimised Boolean expressions. */
(function(){
'use strict';
const {$, esc} = EC;
const G = 20;
const TYPES = {
  IN: {w: 60, h: 40, ins: 0}, OUT: {w: 40, h: 40, ins: 1}, NOT: {w: 80, h: 40, ins: 1},
  AND: {w: 80, h: 60, ins: 2}, OR: {w: 80, h: 60, ins: 2}, XOR: {w: 80, h: 60, ins: 2},
  NAND: {w: 80, h: 60, ins: 2}, NOR: {w: 80, h: 60, ins: 2}, XNOR: {w: 80, h: 60, ins: 2}
};
const FN = {NOT: a => a ^ 1, AND: (a, b) => a & b, OR: (a, b) => a | b, XOR: (a, b) => a ^ b, NAND: (a, b) => (a & b) ^ 1, NOR: (a, b) => (a | b) ^ 1, XNOR: (a, b) => (a ^ b) ^ 1};
const v = $('#v-circuit');
const icon = t => {
  const s = {IN: '<rect x="4" y="3" width="18" height="14" rx="3"/><path d="M22 10h10"/>', OUT: '<path d="M2 10h10"/><circle cx="22" cy="10" r="7"/>',
    NOT: '<path d="M2 10h7M9 3l15 7-15 7zM28 10h6"/><circle cx="26" cy="10" r="2"/>',
    AND: '<path d="M2 6h6M2 14h6M8 2h10a8 8 0 0 1 0 16H8zM26 10h8"/>', OR: '<path d="M2 6h8M2 14h8M7 2c12 0 16 4 19 8-3 4-7 8-19 8 3-4 3-12 0-16zM26 10h8"/>',
    XOR: '<path d="M2 6h8M2 14h8M9 2c11 0 15 4 18 8-3 4-7 8-18 8 3-4 3-12 0-16zM5 2c3 4 3 12 0 16M27 10h7"/>',
    NAND: '<path d="M2 6h6M2 14h6M8 2h8a8 8 0 0 1 0 16H8zM28 10h6"/><circle cx="26" cy="10" r="2"/>',
    NOR: '<path d="M2 6h8M2 14h8M6 2c11 0 15 4 18 8-3 4-7 8-18 8 3-4 3-12 0-16zM28 10h6"/><circle cx="26" cy="10" r="2"/>',
    XNOR: '<path d="M2 6h8M2 14h8M8 2c10 0 14 4 17 8-3 4-7 8-17 8 3-4 3-12 0-16zM4 2c3 4 3 12 0 16M29 10h5"/><circle cx="27" cy="10" r="2"/>'}[t];
  return `<svg viewBox="0 0 36 20">${s}</svg>`;
};
v.innerHTML = `<div class="cbar"><div class="ctool">${Object.keys(TYPES).map(t => `<button class="pal" data-t="${t}" aria-pressed="false">${icon(t)}${t}</button>`).join('')}
 </div><div class="cact">
 <button class="btn sm ub" id="cundo" title="Undo (Ctrl+Z)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>Undo</button><button class="btn sm ub" id="credo" title="Redo (Ctrl+Y)" disabled><svg viewBox="0 0 24 24" class="bi"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>Redo</button><button class="btn sm" id="cdel">Delete</button><button class="btn sm" id="cfit">Fit</button><button class="btn sm" id="cclr">Clear All</button>
 <select class="inp" id="cpre" aria-label="Load an example circuit" style="width:auto;min-width:170px;flex:none;min-height:38px;font-size:14px"><option value="">Examples…</option><option value="pg">Parity Generator 4-bit</option><option value="pgc">Parity Generator + Checker</option><option value="ha">Half Adder</option><option value="fa">Full Adder</option><option value="mux">MUX 2×1</option></select>
 <button class="btn sm" id="ctt" aria-pressed="true">Truth Table</button><button class="btn sm" id="ccode" title="Export as Verilog, VHDL or C">Code</button><button class="btn sm" id="c3d" title="See this circuit as a 3D board">3D</button><button class="btn sm pri" id="cbb" title="Build this circuit with real 74HC chips on a breadboard (no Arduino), step by step">→ Chips on breadboard</button><button class="btn sm" id="cino" title="Make an Arduino sketch from this circuit and run it in the Arduino simulator (the Arduino does the logic)">→ Arduino code</button>
 <span class="clab" id="clab" hidden><input class="inp" id="clabi" data-mk maxlength="6" aria-label="Label" autocomplete="off" spellcheck="false"></span>
</div></div>
<div class="cwrap"><svg id="csvg" class="full" style="position:relative;width:100%;height:100%"><defs><pattern id="cgrid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M22 0H0V22" style="fill:none;stroke:var(--grid);stroke-width:1"/></pattern></defs><rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#cgrid)"/><g id="cw"></g><g id="cp"></g><path id="ctmp" class="wire" style="stroke-dasharray:6 5" d=""/></svg>
 <aside class="tt" id="tt"><div class="exprs" id="texp"></div><div class="scroll" style="flex:1" id="ttab"></div></aside></div>`;
EC.fx.split(v.querySelector('.cwrap'), $('#csvg'), 'logic', 'Truth Table');
const svg = $('#csvg'), gw = $('#cw'), gp = $('#cp'), tmp = $('#ctmp');
let C = EC.store.get('circuit', null) || preset('pgc');
let sel = null, arm = null, cam = {x: -20, y: -20, z: 1}, val = {}, nid = 1;
C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1));
const reId = () => { nid = 1; C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1)); };
// every change is saved and recorded for Undo / Redo
// input switch positions are not undo steps (they are what you test with); undo keeps them as they are
const H = EC.hist(() => ({parts: C.parts.map(({v, ...q}) => q), wires: C.wires}), st => { const vs = {}; C.parts.forEach(q => { vs[q.id] = q.v; }); st.parts.forEach(q => { if (vs[q.id] != null) q.v = vs[q.id]; }); C = st; reId(); sel = null; EC.store.set('circuit', C); render(); }, h => { $('#cundo').disabled = !h.canUndo; $('#credo').disabled = !h.canRedo; });
const save = merge => { EC.store.set('circuit', C); H.commit(merge); };
const part = id => C.parts.find(p => p.id === id);
function pins(p){
  const T = TYPES[p.t], o = [];
  if (p.t !== 'OUT') o.push({k: 'o', x: p.x + T.w, y: p.y + T.h / 2});
  if (T.ins === 1) o.push({k: 'i', n: 0, x: p.x, y: p.y + T.h / 2});
  if (T.ins === 2){ o.push({k: 'i', n: 0, x: p.x, y: p.y + 20}); o.push({k: 'i', n: 1, x: p.x, y: p.y + 40}); }
  return o;
}
function simulate(over){
  const V = {};
  C.parts.forEach(p => { V[p.id] = p.t === 'IN' ? (over && p.id in over ? over[p.id] : p.v | 0) : 0; });
  const inputs = {}; C.wires.forEach(w => { (inputs[w.b] = inputs[w.b] || [])[w.p] = w.a; });
  for (let pass = 0; pass < 60; pass++){
    let ch = false;
    for (const p of C.parts){
      if (p.t === 'IN') continue;
      const src = inputs[p.id] || [], a = src[0] != null ? V[src[0]] : 0, b = src[1] != null ? V[src[1]] : 0;
      const nv = p.t === 'OUT' ? a : FN[p.t](a, b);
      if (nv !== V[p.id]){ V[p.id] = nv; ch = true; }
    }
    if (!ch) break;
  }
  return V;
}
function wpath(w){
  const a = part(w.a), b = part(w.b); if (!a || !b) return '';
  const s = pins(a).find(q => q.k === 'o'), e = pins(b).find(q => q.k === 'i' && q.n === w.p); if (!s || !e) return '';
  if (e.x >= s.x + 20){ const m = Math.round((s.x + (e.x - s.x) / 2) / 10) * 10 + (w.p ? 5 : 0); return `M${s.x} ${s.y}H${m}V${e.y}H${e.x}`; }
  const yb = Math.max(a.y + TYPES[a.t].h, b.y + TYPES[b.t].h) + 20;
  return `M${s.x} ${s.y}H${s.x + 15}V${yb}H${e.x - 15}V${e.y}H${e.x}`;
}
// the corners of a wire, the same path wpath() draws
function wpoints(w){
  const d = wpath(w); if (!d) return null;
  const pts = []; let x = 0, y = 0;
  d.replace(/([MHV])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g, (_, c, a, b) => { if (c === 'M'){ x = +a; y = +b; } else if (c === 'H') x = +a; else y = +a; pts.push([x, y]); });
  return pts;
}
function shape(p){
  const {x, y} = p, T = TYPES[p.t], on = val[p.id];
  let s = '';
  if (p.t === 'IN') s = `<rect class="gate" x="${x}" y="${y}" width="${T.w - 10}" height="${T.h}" rx="8" style="${on ? 'fill:var(--on);stroke:var(--on)' : ''}"/><text x="${x + 25}" y="${y + 26}" text-anchor="middle" style="font-size:16px;${on ? 'fill:var(--acc-ink)' : ''}">${on}</text><path class="wire ${on ? 'on' : ''}" d="M${x + T.w - 10} ${y + 20}H${x + T.w}"/><text x="${x - 6}" y="${y + 25}" text-anchor="end">${esc(p.lab)}</text>`;
  else if (p.t === 'OUT') s = `<path class="wire ${on ? 'on' : ''}" d="M${x} ${y + 20}H${x + 8}"/><circle class="gate" cx="${x + 22}" cy="${y + 20}" r="14" style="${on ? 'fill:var(--on);stroke:var(--on);filter:drop-shadow(0 0 6px var(--on))' : ''}"/><text x="${x + 42}" y="${y + 25}">${esc(p.lab)}</text>`;
  else {
    const neg = /^N|XNOR|NOT/.test(p.t) && p.t !== 'NOT' ? true : p.t === 'NOT';
    const inn = T.ins === 1 ? [y + 20] : [y + 20, y + 40], cy = y + T.h / 2;
    s += inn.map(yy => `<path class="wire" d="M${x} ${yy}H${x + 18}"/>`).join('');
    const ox = neg ? x + 73 : x + 66;
    s += `<path class="wire ${on ? 'on' : ''}" d="M${ox} ${cy}H${x + T.w}"/>`;
    if (p.t === 'NOT') s += `<path class="gate" d="M${x + 14} ${y + 4}L${x + 62} ${cy}L${x + 14} ${y + 36}Z"/>`;
    else if (/AND/.test(p.t)) s += `<path class="gate" d="M${x + 12} ${y + 5}H${x + 38}A25 25 0 0 1 ${x + 38} ${y + 55}H${x + 12}Z"/>`;
    else {
      const b = /XOR|XNOR/.test(p.t) ? 6 : 0;
      s += `<path class="gate" d="M${x + 10 + b} ${y + 5}Q${x + 48} ${y + 5} ${x + 64} ${cy}Q${x + 48} ${y + 55} ${x + 10 + b} ${y + 55}Q${x + 24 + b} ${cy} ${x + 10 + b} ${y + 5}Z"/>`;
      if (b) s += `<path class="gate" style="fill:none" d="M${x + 9} ${y + 5}Q${x + 23} ${cy} ${x + 9} ${y + 55}"/>`;
    }
    if (neg) s += `<circle class="gate" cx="${x + (p.t === 'NOT' ? 66 : 68)}" cy="${cy}" r="4.5"/>`;
    s += `<text class="plab" x="${x + 40}" y="${y + T.h + 14}" text-anchor="middle">${p.t}</text>`;
  }
  const ps = pins(p).map(q => `<circle class="pin ${q.k === 'o' && on ? 'on' : ''}" cx="${q.x}" cy="${q.y}" r="4.5"/>`).join('');
  return `<g class="part ${sel && sel.k === 'p' && sel.id === p.id ? 'sel' : ''}${EC.fx.glowAttr('c' + p.id)}" data-p="${p.id}"><rect class="hit" x="${x - 4}" y="${y - 4}" width="${T.w + 8}" height="${T.h + 8}"/>${s}${ps}</g>`;
}
function render(){
  val = simulate();
  gw.innerHTML = C.wires.map(w => `<path class="wire ${val[w.a] ? 'on' : ''} ${sel && sel.k === 'w' && sel.id === w.id ? 'sel' : ''}" data-w="${w.id}" d="${wpath(w)}"/><path class="hit" data-w="${w.id}" d="${wpath(w)}" style="stroke:transparent;stroke-width:16;fill:none"/>`).join('');
  gp.innerHTML = C.parts.map(shape).join('');
  const sp = sel && sel.k === 'p' ? part(sel.id) : null;
  $('#clab').hidden = !(sp && (sp.t === 'IN' || sp.t === 'OUT'));
  if (sp && !$('#clab').hidden && document.activeElement !== $('#clabi')) $('#clabi').value = sp.lab;
  table();
}
function view(){ const r = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `${cam.x} ${cam.y} ${r.width / cam.z} ${r.height / cam.z}`); }
function fit(){
  const r = svg.getBoundingClientRect(); if (!C.parts.length || !r.width) { view(); return; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  C.parts.forEach(p => { x0 = Math.min(x0, p.x - 70); y0 = Math.min(y0, p.y - 20); x1 = Math.max(x1, p.x + TYPES[p.t].w + 60); y1 = Math.max(y1, p.y + TYPES[p.t].h + 40); });
  cam.z = Math.max(Math.min(r.width / (x1 - x0), r.height / (y1 - y0), 1.6), .5);
  const vw = r.width / cam.z, vh = r.height / cam.z;
  cam.x = vw >= x1 - x0 ? (x0 + x1) / 2 - vw / 2 : x0; cam.y = vh >= y1 - y0 ? (y0 + y1) / 2 - vh / 2 : y0; view();
}
// ---------- truth table ----------
let ttOn = true;
function table(){
  if (!ttOn) return;
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true}));
  const outs = C.parts.filter(p => p.t === 'OUT').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true}));
  const ex = $('#texp'), tb = $('#ttab');
  if (!ins.length || !outs.length){ ex.innerHTML = '<span class="mut">Add IN inputs and OUT outputs to get the truth table and expressions.</span>'; tb.innerHTML = ''; return; }
  if (ins.length > 8){ ex.innerHTML = '<span class="mut">The truth table supports up to 8 inputs.</span>'; tb.innerHTML = ''; return; }
  const n = ins.length, rows = [], ones = outs.map(() => []);
  for (let m = 0; m < (1 << n); m++){
    const over = {}; ins.forEach((p, i) => { over[p.id] = (m >> (n - 1 - i)) & 1; });
    const V = simulate(over), o = outs.map(p => V[p.id]);
    o.forEach((b, j) => { if (b) ones[j].push(m); });
    rows.push({m, i: ins.map(p => over[p.id]), o});
  }
  const names = ins.map(p => p.lab);
  ex.innerHTML = outs.map((p, j) => `<div><b>${esc(p.lab)}</b> = ${esc(EC.logic.sop(n, ones[j], [], names).expr)}<br><span class="mut">Σm(${ones[j].join(', ') || '—'})</span></div>`).join('');
  const cur = ins.reduce((s, p, i) => s | ((p.v | 0) << (n - 1 - i)), 0);
  tb.innerHTML = `<table class="t" style="width:100%"><thead><tr><th>#</th>${ins.map(p => `<th>${esc(p.lab)}</th>`).join('')}${outs.map(p => `<th style="color:var(--acc)">${esc(p.lab)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.m === cur ? 'cur' : ''}" data-m="${r.m}"><td class="mut">${r.m}</td>${r.i.map(b => `<td>${b}</td>`).join('')}${r.o.map(b => `<td><b>${b}</b></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const cr = tb.querySelector('tr.cur'); if (cr && cr.scrollIntoView) cr.scrollIntoView({block: 'nearest'});
}
$('#ttab').addEventListener('click', e => { // tap a row to apply those inputs
  const r = e.target.closest('tr[data-m]'); if (!r) return;
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.lab.localeCompare(b.lab, 'en', {numeric: true})), n = ins.length, m = +r.dataset.m;
  ins.forEach((p, i) => { p.v = (m >> (n - 1 - i)) & 1; }); save(); render();
});
// ---------- interaction ----------
const world = e => { const r = svg.getBoundingClientRect(); return {x: cam.x + (e.clientX - r.left) / cam.z, y: cam.y + (e.clientY - r.top) / cam.z}; };
function pinAt(pt, kind){
  let best = null; const lim = 18 / Math.min(cam.z, 1.2);
  for (const p of C.parts) for (const q of pins(p)){ if (kind && q.k !== kind) continue; const d = Math.hypot(q.x - pt.x, q.y - pt.y); if (d < lim && (!best || d < best.d)) best = {d, p, q}; }
  return best;
}
function nextLabel(t){
  const used = new Set(C.parts.map(p => p.lab));
  if (t === 'IN'){ for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(c)) return c; }
  for (let i = 1; ; i++) if (!used.has('Y' + i)) return 'Y' + i;
}
const ptrs = new Map(); let drag = null, pinch = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y}; drag = null; tmp.setAttribute('d', ''); return; }
  const pt = world(e);
  if (arm){ addPart(arm, pt); setArm(null); return; }
  const pn = pinAt(pt);
  if (pn){ drag = {k: 'wire', from: pn}; return; }
  const g = e.target.closest('[data-p]'), w = e.target.closest('[data-w]');
  if (g){ const p = part(+g.dataset.p); sel = {k: 'p', id: p.id}; drag = {k: 'move', p, ox: pt.x - p.x, oy: pt.y - p.y, sx: e.clientX, sy: e.clientY, moved: false}; flash(p.id, false); return; }
  if (w){ sel = {k: 'w', id: +w.dataset.w}; render(); return; }
  sel = null; render();
  drag = {k: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y};
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), z = Math.min(Math.max(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, .25), 4);
    const wx = pinch.cx + (pinch.mx - r.left) / pinch.z, wy = pinch.cy + (pinch.my - r.top) / pinch.z;
    cam.z = z; cam.x = wx - (pinch.mx - r.left) / z; cam.y = wy - (pinch.my - r.top) / z; view(); return;
  }
  if (!drag) return;
  if (drag.k === 'pan'){ cam.x = drag.cx - (e.clientX - drag.sx) / cam.z; cam.y = drag.cy - (e.clientY - drag.sy) / cam.z; view(); }
  else if (drag.k === 'move'){
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true;
    if (drag.moved){ const pt = world(e); drag.p.x = Math.round((pt.x - drag.ox) / G) * G; drag.p.y = Math.round((pt.y - drag.oy) / G) * G; render(); }
  } else if (drag.k === 'wire'){ const pt = world(e), q = drag.from.q; tmp.setAttribute('d', `M${q.x} ${q.y}L${pt.x} ${pt.y}`); }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (!drag) return;
  if (drag.k === 'move'){ if (!drag.moved && drag.p.t === 'IN'){ drag.p.v = (drag.p.v | 0) ^ 1; } save(); render(); }
  if (drag.k === 'wire'){
    tmp.setAttribute('d', '');
    const to = pinAt(world(e), drag.from.q.k === 'o' ? 'i' : 'o');
    if (to && to.p.id !== drag.from.p.id){
      const [o, i] = drag.from.q.k === 'o' ? [drag.from, to] : [to, drag.from];
      C.wires = C.wires.filter(w => !(w.b === i.p.id && w.p === i.q.n));
      C.wires.push({id: nid++, a: o.p.id, b: i.p.id, p: i.q.n}); save(); render();
    }
  }
  drag = null;
};
svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), pt = world(e); cam.z = Math.min(Math.max(cam.z * Math.exp(-e.deltaY * .0015), .25), 4); cam.x = pt.x - (e.clientX - r.left) / cam.z; cam.y = pt.y - (e.clientY - r.top) / cam.z; view(); }, {passive: false});
function setArm(t){ arm = t; v.querySelectorAll('.pal').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); svg.style.cursor = t ? 'crosshair' : ''; }
// a new gate/IO ignites with a chime; selecting one later ignites silently
function addPart(t, pt){
  const T = TYPES[t], p = {id: nid++, t, x: Math.round((pt.x - T.w / 2) / G) * G, y: Math.round((pt.y - T.h / 2) / G) * G, lab: (t === 'IN' || t === 'OUT') ? nextLabel(t) : '', v: 0};
  C.parts.push(p); sel = {k: 'p', id: p.id}; save(); flash(p.id, true);
}
function flash(id, sound){ EC.fx.ignite(null, {key: 'c' + id, sound}); render(); const el = gp.querySelector(`[data-p="${id}"]`); if (el) EC.fx.burst(el); }
const bar = v.querySelector('.ctool');
bar.addEventListener('click', e => { const b = e.target.closest('.pal'); if (b && EC.fx.clickOk(bar)) setArm(arm === b.dataset.t ? null : b.dataset.t); });
// press a gate in the bar and drag it straight onto the canvas
EC.fx.palette(bar, {target: svg, move(){}, drop(t, e){ setArm(null); addPart(t, world(e)); }, cancel(){}});
function del(){
  if (!sel) return;
  if (sel.k === 'p'){ C.parts = C.parts.filter(p => p.id !== sel.id); C.wires = C.wires.filter(w => w.a !== sel.id && w.b !== sel.id); }
  else C.wires = C.wires.filter(w => w.id !== sel.id);
  sel = null; save(); render(); EC.toast('Deleted', 'Undo', () => H.undo(), 3500);
}
$('#cdel').addEventListener('click', del);
$('#cundo').addEventListener('click', () => H.undo());
$('#credo').addEventListener('click', () => H.redo());
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act') || e.target.matches('input,textarea,select')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') del();
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')){ e.preventDefault(); e.shiftKey ? H.redo() : H.undo(); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')){ e.preventDefault(); H.redo(); }
});
$('#cfit').addEventListener('click', fit);
$('#cclr').addEventListener('click', () => { if (!C.parts.length && !C.wires.length) return; C = {parts: [], wires: []}; sel = null; save(); render(); EC.toast('Circuit cleared', 'Undo', () => H.undo()); });
$('#cpre').addEventListener('change', e => { if (!e.target.value) return; const had = C.parts.length; C = preset(e.target.value); reId(); sel = null; save(); render(); fit(); e.target.value = ''; if (had) EC.toast('Example loaded', 'Undo', () => H.undo()); });
$('#ctt').addEventListener('click', e => { ttOn = !ttOn; e.currentTarget.setAttribute('aria-pressed', ttOn); $('#tt').classList.toggle('hide', !ttOn); if (ttOn) table(); requestAnimationFrame(view); });
$('#clabi').addEventListener('input', e => { const p = sel && part(sel.id); if (!p) return; const s = e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 6); if (s) { p.lab = s; save(true); render(); } });
const ro = new ResizeObserver(view); ro.observe(svg);

// ---------- presets ----------
function preset(k){
  let id = 1; const P = [], W = [];
  const add = (t, x, y, lab = '') => { const p = {id: id++, t, x, y, lab, v: 0}; P.push(p); return p.id; };
  const w = (a, b, p = 0) => W.push({id: 1000 + W.length, a, b, p});
  if (k === 'pg' || k === 'pgc'){
    const A = add('IN', 40, 40, 'A'), B = add('IN', 40, 120, 'B'), Cc = add('IN', 40, 200, 'C'), D = add('IN', 40, 280, 'D');
    const x1 = add('XOR', 200, 40), x2 = add('XOR', 340, 100), x3 = add('XOR', 480, 160);
    w(A, x1, 0); w(B, x1, 1); w(x1, x2, 0); w(Cc, x2, 1); w(x2, x3, 0); w(D, x3, 1);
    if (k === 'pg'){ const P1 = add('OUT', 640, 170, 'P'); w(x3, P1); }
    else {
      const ERR = add('IN', 40, 380, 'ERR');
      const xe = add('XOR', 580, 200); w(x3, xe, 0); w(ERR, xe, 1);
      const y1 = add('XOR', 200, 460), y2 = add('XOR', 320, 520), y3 = add('XOR', 440, 580), y4 = add('XOR', 720, 520);
      w(A, y1, 0); w(B, y1, 1); w(y1, y2, 0); w(Cc, y2, 1); w(y2, y3, 0); w(D, y3, 1); w(y3, y4, 1); w(xe, y4, 0);
      const er = add('OUT', 880, 530, 'ERROR'), nt = add('NOT', 860, 620), ok = add('OUT', 1000, 620, 'OK');
      w(y4, er); w(y4, nt); w(nt, ok);
    }
  } else if (k === 'ha'){
    const A = add('IN', 40, 60, 'A'), B = add('IN', 40, 160, 'B'), x = add('XOR', 220, 40), a = add('AND', 220, 160);
    const S = add('OUT', 380, 50, 'S'), Co = add('OUT', 380, 170, 'Cout'); w(A, x, 0); w(B, x, 1); w(A, a, 0); w(B, a, 1); w(x, S); w(a, Co);
  } else if (k === 'fa'){
    const A = add('IN', 40, 40, 'A'), B = add('IN', 40, 120, 'B'), Ci = add('IN', 40, 240, 'Cin');
    const x1 = add('XOR', 200, 40), x2 = add('XOR', 360, 100), a1 = add('AND', 200, 300), a2 = add('AND', 360, 200), o = add('OR', 520, 260);
    const S = add('OUT', 520, 110, 'S'), Co = add('OUT', 680, 270, 'Cout');
    w(A, x1, 0); w(B, x1, 1); w(x1, x2, 0); w(Ci, x2, 1); w(x2, S); w(A, a1, 0); w(B, a1, 1); w(x1, a2, 0); w(Ci, a2, 1); w(a2, o, 0); w(a1, o, 1); w(o, Co);
  } else if (k === 'mux'){
    const I0 = add('IN', 40, 40, 'I0'), I1 = add('IN', 40, 200, 'I1'), S = add('IN', 40, 320, 'S');
    const n = add('NOT', 160, 120), a0 = add('AND', 320, 40), a1 = add('AND', 320, 200), o = add('OR', 480, 120), Y = add('OUT', 640, 130, 'Y');
    w(S, n); w(I0, a0, 0); w(n, a0, 1); w(I1, a1, 0); w(S, a1, 1); w(a0, o, 0); w(a1, o, 1); w(o, Y);
  }
  W.forEach((x, i) => x.id = 1000 + i);
  return {parts: P, wires: W};
}
$('#c3d').onclick = () => EC.logic3d && EC.logic3d.show();
$('#cbb').onclick = () => EC.bb2d && EC.bb2d.open();
$('#cino').onclick = () => EC.logic3d && EC.logic3d.toArduino();
EC.circuit = {TYPES, pins, wpoints, toggle(id){ const p = part(id); if (!p || p.t !== 'IN') return; p.v = p.v ? 0 : 1; EC.store.set('circuit', C); render(); },
  show(){ view(); if (!this.fitted){ this.fitted = true; fit(); } render(); }, sim: simulate, get: () => C, load: k => { C = preset(k); render(); fit(); },
  set: c => { C = c; nid = 1; C.parts.forEach(p => nid = Math.max(nid, p.id + 1)); C.wires.forEach(w => nid = Math.max(nid, w.id + 1)); sel = null; save(); render(); requestAnimationFrame(fit); }};
render();
})();
