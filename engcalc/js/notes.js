/* Notes: handwriting pad for a stylus or finger. Pages of vector strokes, saved on the device.
   Tools: pen, highlighter, eraser (removes whole strokes). Undo/redo, paper styles, PNG export. */
(function(){
'use strict';
const {$} = EC;
const v = $('#v-notes');
const COLORS = [['ink', 'Ink'], ['#2f6fe0', 'Blue'], ['#d63b3b', 'Red'], ['#1f9d55', 'Green'], ['#e08a00', 'Orange']];
const HCOLORS = [['#ffd400', 'Yellow'], ['#ff6fa5', 'Pink'], ['#53d1ff', 'Cyan'], ['#7ee36b', 'Green'], ['#c39bff', 'Purple']];
const SIZES = [[1.6, 'Fine'], [3, 'Medium'], [5.5, 'Bold']];
const PAPERS = [['grid', 'Grid'], ['lines', 'Lines'], ['dots', 'Dots'], ['plain', 'Plain']];
const ico = d => `<svg viewBox="0 0 24 24">${d}</svg>`;

v.innerHTML = `<div class="ntool">
 <div class="ngrp" role="group" aria-label="Tool">
  <button class="nb" data-tool="pen" title="Pen (P)">${ico('<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>')}</button>
  <button class="nb" data-tool="hl" title="Highlighter (H)">${ico('<path d="M5 19h6M7 15l-2 4M8 16l-4-4 9-9 4 4-9 9z"/>')}</button>
  <button class="nb" data-tool="er" title="Eraser (E)">${ico('<path d="M8 20h12M4 15l9-9 6 6-8 8H8z"/><path d="M9 10l6 6"/>')}</button>
 </div>
 <div class="ngrp" id="ncol" role="group" aria-label="Color"></div>
 <div class="ngrp" id="nsz" role="group" aria-label="Size">${SIZES.map(([w, n], i) => `<button class="nb" data-sz="${i}" title="${n}"><i style="width:${4 + w * 2}px;height:${4 + w * 2}px"></i></button>`).join('')}</div>
 <div class="ngrp">
  <button class="nb" id="nundo" title="Undo (Ctrl+Z)">${ico('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
  <button class="nb" id="nredo" title="Redo (Ctrl+Y)">${ico('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
 </div>
 <select class="inp nsel" id="npaper" aria-label="Paper">${PAPERS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
 <span class="nsp"></span>
 <div class="ngrp npg">
  <button class="nb" id="nprev" title="Previous page">${ico('<path d="M15 5l-7 7 7 7"/>')}</button>
  <span id="npno" class="mono">1 / 1</span>
  <button class="nb" id="nnext" title="Next page">${ico('<path d="M9 5l7 7-7 7"/>')}</button>
  <button class="nb" id="nadd" title="New page">${ico('<path d="M12 5v14M5 12h14"/>')}</button>
 </div>
 <div class="ngrp">
  <button class="nb" id="nclr" title="Clear page">${ico('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>
  <button class="nb" id="ndelp" title="Delete page">${ico('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 14h6"/>')}</button>
  <button class="nb" id="nexp" title="Save as PNG">${ico('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>')}</button>
 </div>
</div>
<div class="npad" id="npad"><canvas id="ncv"></canvas></div>`;

const pad = $('#npad'), cv = $('#ncv'), g = cv.getContext('2d');
const K = 'notes';
let D = EC.store.get(K, null);
if (!D || !Array.isArray(D.pages) || !D.pages.length) D = {pages: [{s: []}], cur: 0, paper: 'grid', tool: 'pen', col: 'ink', hcol: '#ffd400', sz: 1};
D.cur = Math.min(Math.max(0, D.cur | 0), D.pages.length - 1);
let hist = [], redo = [], live = null, penSeen = false, dpr = 1, W = 0, H = 0, saveT = 0;
const page = () => D.pages[D.cur];
const flush = () => { if (!saveT) return; clearTimeout(saveT); saveT = 0; try { EC.store.set(K, D); } catch (e) { console.warn('notes: storage full', e); } };
const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); };
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
// resolve theme colors (they use light-dark(), which canvas can't parse) through a probe element
const probe = document.createElement('i'); probe.style.display = 'none'; v.appendChild(probe);
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
const ink = c => c === 'ink' ? (css('--ink') || '#1b1d21') : c;

// ---------- drawing ----------
function width(s, p){ return s.w * (s.t === 'hl' ? 1 : 0.45 + 1.1 * p); }
function drawStroke(c, s){
  const P = s.p; if (!P.length) return;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  if (s.t === 'hl'){
    // one path at constant width so overlapping segments don't darken
    c.globalAlpha = 0.35; c.strokeStyle = s.c; c.lineWidth = s.w;
    c.beginPath(); c.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < P.length; i++) c.lineTo(P[i][0], P[i][1]);
    if (P.length === 1) c.lineTo(P[0][0] + 0.1, P[0][1]);
    c.stroke(); c.restore(); return;
  }
  c.strokeStyle = c.fillStyle = ink(s.c);
  if (P.length === 1){ c.beginPath(); c.arc(P[0][0], P[0][1], width(s, P[0][2]) / 2, 0, 7); c.fill(); c.restore(); return; }
  // smoothed: quadratic curves through segment midpoints, width follows pressure
  let mx = P[0][0], my = P[0][1];
  for (let i = 1; i < P.length; i++){
    const a = P[i - 1], b = P[i], nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2;
    c.lineWidth = width(s, (a[2] + b[2]) / 2);
    c.beginPath(); c.moveTo(mx, my); c.quadraticCurveTo(a[0], a[1], nx, ny); c.stroke();
    mx = nx; my = ny;
  }
  const z = P[P.length - 1]; c.lineWidth = width(s, z[2]); c.beginPath(); c.moveTo(mx, my); c.lineTo(z[0], z[1]); c.stroke();
  c.restore();
}
function paper(c, w, h, bg){
  if (bg){ c.fillStyle = css('--bg') || '#fbfbf7'; c.fillRect(0, 0, w, h); }
  const k = D.paper, st = 28; if (k === 'plain') return;
  c.save(); c.strokeStyle = c.fillStyle = css('--grid2') || 'rgba(64,96,128,.24)'; c.lineWidth = 1;
  if (k === 'dots'){ for (let y = st; y < h; y += st) for (let x = st; x < w; x += st){ c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fill(); } }
  else {
    c.beginPath();
    for (let y = st; y < h; y += st){ c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); }
    if (k === 'grid') for (let x = st; x < w; x += st){ c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); }
    c.stroke();
    if (k === 'lines'){ c.strokeStyle = 'rgba(214,59,59,.45)'; c.beginPath(); c.moveTo(56.5, 0); c.lineTo(56.5, h); c.stroke(); }
  }
  c.restore();
}
function redraw(){
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  paper(g, W, H, false);
  page().s.forEach(s => drawStroke(g, s));
}
function resize(){
  const r = pad.getBoundingClientRect(); if (!r.width || !r.height) return;
  dpr = window.devicePixelRatio || 1; W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  redraw();
}

// ---------- input ----------
const pt = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10, e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5]; };
function eraseAt(x, y){
  const s = page().s, rr = 10 + SIZES[D.sz][0] * 2, out = [];
  for (let i = s.length - 1; i >= 0; i--){
    const q = s[i].p, lim = rr + s[i].w / 2;
    let hit = false;
    for (let j = 0; j < q.length && !hit; j++){
      const a = q[j], b = q[j + 1] || a, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
      const ex = a[0] + t * dx - x, ey = a[1] + t * dy - y; if (ex * ex + ey * ey <= lim * lim) hit = true;
    }
    if (hit) out.push({i, s: s.splice(i, 1)[0]});
  }
  return out;
}
cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'pen') penSeen = true;
  else if (e.pointerType === 'touch' && penSeen) return; // palm rejection once a stylus has been used
  if (live || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  const p = pt(e), tool = e.button === 5 || (e.buttons & 32) ? 'er' : D.tool; // stylus eraser end
  if (tool === 'er'){ live = {id: e.pointerId, er: true, gone: eraseAt(p[0], p[1])}; if (live.gone.length) redraw(); return; }
  const s = tool === 'hl' ? {t: 'hl', c: D.hcol, w: SIZES[D.sz][0] * 4 + 6, p: [p]} : {t: 'pen', c: D.col, w: SIZES[D.sz][0], p: [p]};
  live = {id: e.pointerId, s}; drawStroke(g, s);
});
cv.addEventListener('pointermove', e => {
  if (!live || e.pointerId !== live.id) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  if (live.er){ let any = false; evs.forEach(q => { const p = pt(q), r = eraseAt(p[0], p[1]); if (r.length){ live.gone.push(...r); any = true; } }); if (any) redraw(); return; }
  const s = live.s;
  for (const q of evs){
    const p = pt(q), l = s.p[s.p.length - 1];
    if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 0.8) continue;
    s.p.push(p);
  }
  if (s.t === 'hl'){ redraw(); drawStroke(g, s); return; }
  // draw only the newest piece of the stroke
  const n = s.p.length; if (n < 2) return;
  drawStroke(g, {t: 'pen', c: s.c, w: s.w, p: s.p.slice(Math.max(0, n - 3))});
});
function end(e){
  if (!live || e.pointerId !== live.id) return;
  if (live.er){ if (live.gone.length){ hist.push({t: 'er', pg: D.cur, gone: live.gone}); redo = []; } }
  else { page().s.push(live.s); hist.push({t: 'add', pg: D.cur, s: live.s}); redo = []; redraw(); }
  live = null; save(); ui();
}
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
cv.addEventListener('contextmenu', e => e.preventDefault());

// ---------- undo / redo ----------
function apply(a, back){
  D.cur = Math.min(a.pg, D.pages.length - 1); const s = page().s;
  if (a.t === 'add'){ if (back){ const i = s.lastIndexOf(a.s); if (i >= 0) s.splice(i, 1); } else s.push(a.s); }
  else if (a.t === 'er'){ if (back) [...a.gone].reverse().forEach(o => s.splice(Math.min(o.i, s.length), 0, o.s)); else a.gone.forEach(o => { const i = s.indexOf(o.s); if (i >= 0) s.splice(i, 1); }); }
  else if (a.t === 'clr'){ page().s = back ? a.old.slice() : []; }
}
const doUndo = () => { const a = hist.pop(); if (!a) return; apply(a, true); redo.push(a); redraw(); save(); ui(); };
const doRedo = () => { const a = redo.pop(); if (!a) return; apply(a, false); hist.push(a); redraw(); save(); ui(); };
$('#nundo').addEventListener('click', doUndo); $('#nredo').addEventListener('click', doRedo);
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act') || e.target.closest('input,select,textarea')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z'){ e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y'){ e.preventDefault(); doRedo(); }
  else if (!e.ctrlKey && !e.metaKey && !e.altKey && {p: 'pen', h: 'hl', e: 'er'}[k]) setTool({p: 'pen', h: 'hl', e: 'er'}[k]);
  else if (k === 'pagedown') go(D.cur + 1); else if (k === 'pageup') go(D.cur - 1);
});

// ---------- toolbar ----------
function setTool(t){ D.tool = t; save(); ui(); }
v.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
$('#ncol').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; if (D.tool === 'hl') D.hcol = b.dataset.c; else { D.col = b.dataset.c; if (D.tool === 'er') D.tool = 'pen'; } save(); ui(); });
$('#nsz').addEventListener('click', e => { const b = e.target.closest('[data-sz]'); if (!b) return; D.sz = +b.dataset.sz; save(); ui(); });
$('#npaper').addEventListener('change', e => { D.paper = e.target.value; save(); redraw(); });
function go(i){ if (i < 0 || i >= D.pages.length || live) return; D.cur = i; save(); redraw(); ui(); }
$('#nprev').addEventListener('click', () => go(D.cur - 1));
$('#nnext').addEventListener('click', () => go(D.cur + 1));
$('#nadd').addEventListener('click', () => { D.pages.splice(D.cur + 1, 0, {s: []}); hist = hist.map(a => a.pg > D.cur ? Object.assign({}, a, {pg: a.pg + 1}) : a); go(D.cur + 1); });
const confirmBtn = (b, label, fn) => { let t = 0; b.addEventListener('click', () => { if (Date.now() - t < 2500){ t = 0; b.classList.remove('arm'); b.title = label; fn(); } else { t = Date.now(); b.classList.add('arm'); b.title = 'Tap again to confirm'; setTimeout(() => { b.classList.remove('arm'); b.title = label; }, 2500); } }); };
confirmBtn($('#nclr'), 'Clear page', () => { if (!page().s.length) return; hist.push({t: 'clr', pg: D.cur, old: page().s.slice()}); redo = []; page().s = []; save(); redraw(); ui(); });
confirmBtn($('#ndelp'), 'Delete page', () => {
  if (D.pages.length === 1){ page().s = []; } else D.pages.splice(D.cur, 1);
  hist = []; redo = []; D.cur = Math.min(D.cur, D.pages.length - 1); save(); redraw(); ui();
});
$('#nexp').addEventListener('click', () => {
  const c = document.createElement('canvas'), x = c.getContext('2d'), s = 2;
  c.width = Math.round(W * s); c.height = Math.round(H * s); x.scale(s, s);
  paper(x, W, H, true); page().s.forEach(st => drawStroke(x, st));
  const a = document.createElement('a'), d = new Date(), p2 = n => String(n).padStart(2, '0');
  a.download = `notes-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}-p${D.cur + 1}.png`;
  a.href = c.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
});
function ui(){
  v.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === D.tool));
  const hl = D.tool === 'hl', list = hl ? HCOLORS : COLORS, curC = hl ? D.hcol : D.col;
  $('#ncol').innerHTML = list.map(([c, n]) => `<button class="nb ncl" data-c="${c}" title="${n}" aria-pressed="${D.tool !== 'er' && c === curC}"><i style="background:${c === 'ink' ? 'var(--ink)' : c}"></i></button>`).join('');
  v.querySelectorAll('[data-sz]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sz === D.sz));
  $('#npaper').value = D.paper;
  $('#npno').textContent = `${D.cur + 1} / ${D.pages.length}`;
  $('#nprev').disabled = D.cur === 0; $('#nnext').disabled = D.cur === D.pages.length - 1;
  $('#nundo').disabled = !hist.length; $('#nredo').disabled = !redo.length;
  pad.dataset.tool = D.tool;
}
new ResizeObserver(() => { if (v.classList.contains('act')) resize(); }).observe(pad);
// redraw when the theme changes so "ink" strokes and paper follow light/dark
new MutationObserver(() => { if (v.classList.contains('act')) redraw(); }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (v.classList.contains('act')) redraw(); });
ui();
EC.notes = {show(){ requestAnimationFrame(resize); }};
})();
