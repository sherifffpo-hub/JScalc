/* Notes: handwriting pad for a stylus or finger. Pages of vector strokes, saved on the device.
   Tools: pen, highlighter, eraser (removes whole strokes). Undo/redo, paper styles, PNG export, writing read from a photo. */
(function(){
'use strict';
const {$} = EC;
const v = $('#v-notes');
const COLORS = [['ink', 'Starlight'], ['#7cc4ff', 'Blue'], ['#ff5a3c', 'Red'], ['#5fe3a1', 'Green'], ['#ffb340', 'Orange']];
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
  <button class="nb" id="nsugb" title="Smart suggestions (reads truth tables and equations)">${ico('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>')}</button>
  <button class="nb" id="nphoto" title="Read from a photo (camera or picture)">${ico('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>')}</button><input type="file" id="nphotof" accept="image/*" hidden>
  <button class="nb" id="nexp" title="Save as PNG">${ico('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>')}</button>
 </div>
</div>
<div class="npad" id="npad"><canvas id="ncv"></canvas></div>`;

const pad = $('#npad'), cv = $('#ncv'), g = cv.getContext('2d');
const K = 'notes';
let D = EC.store.get(K, null);
if (!D || !Array.isArray(D.pages) || !D.pages.length) D = {pages: [{s: []}], cur: 0, paper: 'dots', tool: 'pen', col: 'ink', hcol: '#ffd400', sz: 1};
D.cur = Math.min(Math.max(0, D.cur | 0), D.pages.length - 1);
let hist = [], redo = [], live = null, penSeen = false, dpr = 1, W = 0, H = 0, saveT = 0;
const page = () => D.pages[D.cur];
const flush = () => { if (!saveT) return; clearTimeout(saveT); saveT = 0; try { EC.store.set(K, D); } catch (e) { console.warn('notes: storage full', e); } };
const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); };
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
// resolve theme colors (they use light-dark(), which canvas can't parse) through a probe element
const probe = document.createElement('i'); probe.style.display = 'none'; v.appendChild(probe);
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
const OLD = {'#2f6fe0': '#7cc4ff', '#d63b3b': '#ff5a3c', '#1f9d55': '#5fe3a1', '#e08a00': '#ffb340'}; // strokes saved with the old paper palette
const ink = c => (!c || c === 'ink') ? (css('--ink') || '#eef1f6') : (OLD[c] || c);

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
  c.save(); c.strokeStyle = css('--grid') || 'rgba(255,255,255,.05)'; c.fillStyle = css('--dot') || 'rgba(255,255,255,.22)'; c.lineWidth = 1;
  if (k === 'dots'){ for (let y = st; y < h; y += st) for (let x = st; x < w; x += st) c.fillRect(x - .8, y - .8, 1.6, 1.6); }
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
  drawObjs(g);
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
  if (tool === 'er'){ live = {id: e.pointerId, er: true, gone: eraseAt(p[0], p[1]), goneO: eraseObjs(p[0], p[1])}; if (live.gone.length || live.goneO.length) redraw(); return; }
  const s = tool === 'hl' ? {t: 'hl', c: D.hcol, w: SIZES[D.sz][0] * 4 + 6, p: [p]} : {t: 'pen', c: D.col, w: SIZES[D.sz][0], p: [p]};
  live = {id: e.pointerId, s}; drawStroke(g, s);
});
cv.addEventListener('pointermove', e => {
  if (!live || e.pointerId !== live.id) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  if (live.er){ let any = false; evs.forEach(q => { const p = pt(q), r = eraseAt(p[0], p[1]), ro = eraseObjs(p[0], p[1]); if (r.length){ live.gone.push(...r); any = true; } if (ro.length){ live.goneO.push(...ro); any = true; } }); if (any) redraw(); return; }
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
  if (live.er){ if (live.gone.length){ hist.push({t: 'er', pg: D.cur, gone: live.gone}); redo = []; } if (live.goneO.length){ hist.push({t: 'oer', pg: D.cur, gone: live.goneO}); redo = []; } }
  else { page().s.push(live.s); hist.push({t: 'add', pg: D.cur, s: live.s}); redo = []; redraw(); }
  live = null; save(); ui(); scheduleSug();
}
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
cv.addEventListener('contextmenu', e => e.preventDefault());

// ---------- undo / redo ----------
function apply(a, back){
  D.cur = Math.min(a.pg, D.pages.length - 1); const s = page().s;
  if (a.t === 'add'){ if (back){ const i = s.lastIndexOf(a.s); if (i >= 0) s.splice(i, 1); } else s.push(a.s); }
  else if (a.t === 'adds'){ if (back) page().s = s.filter(q => !a.ss.includes(q)); else s.push(...a.ss); }
  else if (a.t === 'er'){ if (back) [...a.gone].reverse().forEach(o => s.splice(Math.min(o.i, s.length), 0, o.s)); else a.gone.forEach(o => { const i = s.indexOf(o.s); if (i >= 0) s.splice(i, 1); }); }
  else if (a.t === 'clr'){ page().s = back ? a.old.slice() : []; page().o = back ? (a.oldO || []).slice() : []; }
  else if (a.t === 'obj'){ const os = page().o || (page().o = []); if (back){ const i = os.indexOf(a.o); if (i >= 0) os.splice(i, 1); } else os.push(a.o); }
  else if (a.t === 'oer'){ const os = page().o || (page().o = []); if (back) [...a.gone].reverse().forEach(q => os.splice(Math.min(q.i, os.length), 0, q.o)); else a.gone.forEach(q => { const i = os.indexOf(q.o); if (i >= 0) os.splice(i, 1); }); }
}
const doUndo = () => { const a = hist.pop(); if (!a) return; apply(a, true); redo.push(a); redraw(); save(); ui(); scheduleSug(); };
const doRedo = () => { const a = redo.pop(); if (!a) return; apply(a, false); hist.push(a); redraw(); save(); ui(); scheduleSug(); };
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
function go(i){ if (i < 0 || i >= D.pages.length || live) return; D.cur = i; save(); redraw(); ui(); scheduleSug(); }
$('#nprev').addEventListener('click', () => go(D.cur - 1));
$('#nnext').addEventListener('click', () => go(D.cur + 1));
$('#nadd').addEventListener('click', () => { D.pages.splice(D.cur + 1, 0, {s: []}); hist = hist.map(a => a.pg > D.cur ? Object.assign({}, a, {pg: a.pg + 1}) : a); go(D.cur + 1); });
const confirmBtn = (b, label, fn) => { let t = 0; b.addEventListener('click', () => { if (Date.now() - t < 2500){ t = 0; b.classList.remove('arm'); b.title = label; fn(); } else { t = Date.now(); b.classList.add('arm'); b.title = 'Tap again to confirm'; setTimeout(() => { b.classList.remove('arm'); b.title = label; }, 2500); } }); };
confirmBtn($('#nclr'), 'Clear page', () => { if (!page().s.length && !(page().o || []).length) return; hist.push({t: 'clr', pg: D.cur, old: page().s.slice(), oldO: (page().o || []).slice()}); redo = []; page().s = []; page().o = []; page().dis = []; save(); redraw(); ui(); scheduleSug(); EC.toast('Page cleared', 'Undo', () => $('#nundo').click()); });
confirmBtn($('#ndelp'), 'Delete page', () => {
  const idx = D.cur, only = D.pages.length === 1, old = JSON.stringify(page()), oh = hist, or = redo;
  if (only){ page().s = []; page().o = []; } else D.pages.splice(D.cur, 1);
  hist = []; redo = []; D.cur = Math.min(D.cur, D.pages.length - 1); save(); redraw(); ui();
  EC.toast('Page deleted', 'Undo', () => { if (only) D.pages[0] = JSON.parse(old); else D.pages.splice(idx, 0, JSON.parse(old)); D.cur = idx; hist = oh; redo = or; save(); redraw(); ui(); scheduleSug(); });
});
$('#nexp').addEventListener('click', () => {
  const c = document.createElement('canvas'), x = c.getContext('2d'), s = 2;
  c.width = Math.round(W * s); c.height = Math.round(H * s); x.scale(s, s);
  paper(x, W, H, true); page().s.forEach(st => drawStroke(x, st)); drawObjs(x);
  const a = document.createElement('a'), d = new Date(), p2 = n => String(n).padStart(2, '0');
  a.download = `notes-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}-p${D.cur + 1}.png`;
  a.href = c.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
});
// ---------- writing on paper: a photo becomes strokes on the page, read like any other writing ----------
async function fromPhoto(file){
  let bmp; try { bmp = await createImageBitmap(file); } catch (e){ EC.toast('This picture could not be opened'); return 0; }
  sugBusy(true, 'Reading the photo…'); await new Promise(r => setTimeout(r, 30));
  try {
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true}); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); x.drawImage(bmp, 0, 0, c.width, c.height);
    const R = EC.inkphoto.trace(x.getImageData(0, 0, c.width, c.height)); if (!R.strokes.length){ EC.toast('No writing found in the photo. Take it closer, in good light.'); return 0; }
    return place(R.strokes);
  } catch (e){ console.warn('photo', e); EC.toast('The photo could not be read'); return 0; }
  finally { sugBusy(false); }
}
// scaled to the size people write at on screen; what does not fit goes on to the next page
function place(ss){
  if (!W || !H) resize();
  const boxes = ss.map(s => INK.bbox([s])), all = INK.bbox(ss), tall = boxes.map(b => b.h).filter(h => h > 0.008 * all.h + 4).sort((a, b) => a - b), h0 = tall.length ? tall[Math.floor(tall.length * 0.7)] : all.h || 40, sc = Math.min(44 / h0, (W - 48) / Math.max(1, all.w)), room = H - 40;
  const L = ss.map((s, i) => ({s, b: boxes[i]})).sort((a, b) => a.b.y0 - b.b.y0), bands = []; L.forEach(q => { const l = bands[bands.length - 1]; if (l && q.b.y0 < l.y1 + 0.35 * h0){ l.y1 = Math.max(l.y1, q.b.y1); l.L.push(q); } else bands.push({y0: q.b.y0, y1: q.b.y1, L: [q]}); });
  const pages = []; bands.forEach(b => { const p = pages[pages.length - 1]; if (p && (b.y1 - p.y0) * sc <= room){ p.y1 = b.y1; p.L.push(...b.L); } else pages.push({y0: b.y0, y1: b.y1, L: b.L.slice()}); });
  let first = -1; pages.forEach((p, n) => {
    if (page().s.length || (page().o || []).length){ D.pages.splice(D.cur + 1, 0, {s: []}); hist = hist.map(a => a.pg > D.cur ? Object.assign({}, a, {pg: a.pg + 1}) : a); D.cur++; } if (!n) first = D.cur;
    const z = Math.min(sc, room / Math.max(1, p.y1 - p.y0)), out = p.L.map(({s}) => ({t: 'pen', c: D.col, w: SIZES[D.sz][0], g: s.g, p: s.p.map(q => [Math.round((24 + (q[0] - all.x0) * z) * 10) / 10, Math.round((20 + (q[1] - p.y0) * z) * 10) / 10, 0.5])}));
    page().s.push(...out); hist.push({t: 'adds', pg: D.cur, ss: out}); });
  redo = []; D.cur = first; save(); redraw(); ui(); if (sugOn) runSug(); else EC.toast('Written on the page. Turn on suggestions to have it read.');
  return pages.length;
}
$('#nphoto').addEventListener('click', () => $('#nphotof').click());
$('#nphotof').addEventListener('change', async e => { const f = e.target.files[0]; if (f){ const n = await fromPhoto(f); if (n > 1) EC.toast(`The photo filled ${n} pages`); } e.target.value = ''; });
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
  $('#nsugb').setAttribute('aria-pressed', sugOn);
}
// ---------- smart suggestions: read what was written and offer the next step ----------
// Truth table → K-map → logic circuit; equation → x = …; function → steps and graph. Results are drawn on the page.
const INK = EC.ink, LG = EC.logic;
let sugOn = EC.store.get('notes.sug', true), sugT = 0, sugList = [];
const sug = document.createElement('div'); sug.className = 'nsug'; sug.id = 'nsug'; sug.hidden = true; pad.appendChild(sug);
const sigOf = b => `${b.ss.length}:${Math.round(b.b.x0)},${Math.round(b.b.y0)},${Math.round(b.b.x1)},${Math.round(b.b.y1)}`;
const escH = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const objs = () => page().o || (page().o = []);
function scheduleSug(){ clearTimeout(sugT); if (!sugOn || !INK) { sug.hidden = true; return; } sugT = setTimeout(runSug, 700); }
// readings: Google handwriting when online (cached per block), on-device CNN otherwise
const reads = new Map(); let runId = 0;
function runSug(){
  const ss = page().s.filter(s => s.t === 'pen' && s.p.length), my = ++runId;
  let found = [];
  try { found = INK.analyze(ss); } catch (e) { console.warn('ink', e); }
  const dis = page().dis || [], last = ss[ss.length - 1];
  found.forEach(b => { b.sig = sigOf(b); b.recent = b.ss.includes(last); });
  const lines = found.filter(b => b.kind === 'line' && b.ss.length);
  const todo = lines.filter(b => !reads.has(b.sig));
  const finish = () => {
    if (my !== runId) return;
    lines.forEach(b => { const r = reads.get(b.sig); if (r){ b.text = r.text; b.src = r.src; } });
    let list = found.filter(b => b.kind === 'table' || (b.kind === 'line' && EC.reco.mathy(fixed(b))));
    list = systems(list);
    sugList = list.filter(b => !dis.includes(b.sig)).sort((a, b) => (b.recent - a.recent) || (a.b.y0 - b.b.y0)).slice(0, 4);
    renderSug();
  };
  if (!todo.length || !EC.reco.online()){ todo.forEach(b => reads.set(b.sig, {text: b.text, src: 'device'})); finish(); return Promise.resolve(); }
  sugBusy(true);
  return Promise.all(todo.map(b => EC.reco.read(b).catch(() => ({text: b.text, src: 'device'})).then(r => reads.set(b.sig, r)))).then(() => { sugBusy(false); finish(); });
}
function sugBusy(on, msg){ let el = pad.querySelector('.nbusy'); if (!el){ el = document.createElement('div'); el.className = 'nbusy'; pad.appendChild(el); } el.textContent = msg || 'Reading your handwriting…'; el.hidden = !on; }
const fixed = b => { const f = (page().fix || {})[b.sig]; return f != null ? f : b.text; };
// equations written one under another with shared unknowns → one system card
function systems(list){
  const eqs = list.filter(b => b.kind === 'line' && /=/.test(fixed(b)) && !EC.reco.isBool(fixed(b)) && !/^(y|f\(x\))=/.test(fixed(b).replace(/\s/g, '')) && EC.reco.vars(fixed(b)).length >= 2).sort((a, b) => a.b.y0 - b.b.y0);
  const out = list.filter(b => !eqs.includes(b)); let grp = [];
  const flush = () => {
    const vs = [...new Set(grp.flatMap(b => EC.reco.vars(fixed(b))))];
    if (grp.length >= 2 && grp.length === vs.length){
      const bb = {x0: Math.min(...grp.map(b => b.b.x0)), y0: Math.min(...grp.map(b => b.b.y0)), x1: Math.max(...grp.map(b => b.b.x1)), y1: Math.max(...grp.map(b => b.b.y1))};
      bb.cy = (bb.y0 + bb.y1) / 2;
      out.push({kind: 'system', parts: grp, ss: grp.flatMap(b => b.ss), b: bb, sig: 'sys:' + grp.map(b => b.sig).join('/'), recent: grp.some(b => b.recent), src: grp[0].src});
    } else out.push(...grp);
    grp = [];
  };
  eqs.forEach(b => { const p = grp[grp.length - 1]; if (p && b.b.y0 - p.b.y1 < 1.4 * (p.b.y1 - p.b.y0) && b.b.x0 < p.b.x1 && b.b.x1 > p.b.x0) grp.push(b); else { flush(); grp.push(b); } });
  flush();
  return out;
}
function lineWork(b){
  const text = b.kind === 'system' ? b.parts.map(fixed).join('; ') : fixed(b);
  let w = null, err = '';
  try { w = b.kind === 'system' ? EC.reco.system(text.split(';').map(t => t.trim()).filter(Boolean)) : EC.reco.work(text); } catch (e) { err = e.message || String(e); }
  if (w && w.kind === 'bool') Object.assign(b, {n: w.n, names: w.names, onames: [w.out], outs: [{ones: w.ones, dcs: []}]});
  return {text, w, err};
}
function cardLine(b, i){
  const {text, w, err} = lineWork(b);
  let head = '', body = '', acts = '';
  const has = k => objs().some(o => o.sig === b.sig && o.k === k);
  if (w){
    head = w.head;
    body = w.steps && w.steps.length ? `<ol>${w.steps.map(s => `<li>${s}</li>`).join('')}</ol>` : '';
    if (w.kind === 'bool'){
      body += `<details><summary>Truth table</summary><pre class="ntt">${w.table.join('\n')}</pre></details>`;
      acts = [!has('kmap') ? `<button class="btn sm pri" data-a="kmap" data-i="${i}">Draw the K-map</button>` : '', has('kmap') && !has('logic') ? `<button class="btn sm pri" data-a="logic" data-i="${i}">Draw the logic circuit</button>` : '', `<button class="btn sm" data-a="sim" data-i="${i}">Open in Logic simulator</button>`].join('');
    } else {
      if (w.write && w.write.length) acts += `<button class="btn sm pri" data-a="write" data-i="${i}">Write answer on the page</button>`;
      if (w.plot) acts += `<button class="btn sm" data-a="plot" data-i="${i}">Plot in Graph</button>`;
    }
  } else head = `<span class="err">${escH(err || 'Could not read this as maths')}</span>`;
  const label = {equation: 'Equation', system: 'System of equations', function: 'Function', expr: 'Expression', value: 'Arithmetic', bool: 'Boolean expression', calc: 'Calculus', rearrange: 'Equation in several unknowns', check: 'Statement'}[w && w.kind] || 'Maths';
  return `<div class="card nsc"><div class="row nsh"><span>${label}:</span><input class="inp" data-fix="${i}" value="${escH(text)}" spellcheck="false" autocomplete="off" title="Edit if I misread it"><button class="nb nx" data-a="dis" data-i="${i}" title="Dismiss">✕</button></div>
   <div class="nsr">${head}</div>${body ? `<details ${w && ['equation', 'system', 'calc', 'value'].includes(w.kind) ? 'open' : ''}><summary>Steps</summary>${body}</details>` : ''}${acts ? `<div class="row">${acts}</div>` : ''}<div class="nsrc">${(b.kind === 'system' ? b.parts : [b]).some(q => (page().fix || {})[q.sig] != null) ? 'Corrected by you' : b.src === 'google' ? 'Read by Google handwriting recognition' : 'Read on this device'} · solved with ${w && w.kind === 'bool' ? 'Quine–McCluskey' : 'nerdamer + mathsteps'}</div></div>`;
}
function cardTable(b, i){
  const has = k => objs().some(o => o.sig === b.sig && o.k === k);
  const o0 = b.outs.map((o, k) => { const r = LG.sop(b.n, o.ones, o.dcs, b.names); return `${b.onames[k]} = Σm(${o.ones.join(',')})${o.dcs.length ? ` + d(${o.dcs.join(',')})` : ''} ⇒ <b>${b.onames[k]} = ${r.expr}</b>`; }).join('<br>');
  const acts = [!has('kmap') ? `<button class="btn sm pri" data-a="kmap" data-i="${i}">Draw the K-map${b.nOut > 1 ? 's' : ''}</button>` : '',
    has('kmap') && !has('logic') ? `<button class="btn sm pri" data-a="logic" data-i="${i}">Draw the logic circuit</button>` : '',
    b.outs.length ? `<button class="btn sm" data-a="sim" data-i="${i}">Open in Logic simulator</button>` : ''].join('');
  return `<div class="card nsc"><div class="row nsh"><span><b>Truth table</b>: ${b.n} input${b.n > 1 ? 's' : ''} (${b.names.join(', ')}) → ${b.onames.join(', ')}</span><button class="nb nx" data-a="dis" data-i="${i}" title="Dismiss">✕</button></div>
   <div class="nsr">${o0}</div>${b.missing.length ? `<p class="hint">Rows ${b.missing.join(', ')} are missing: treated as don't-care.</p>` : ''}
   <p class="hint">${!has('kmap') ? 'Want the Karnaugh map? I will draw it next to your table with the groups.' : !has('logic') ? 'K-map drawn. Want the logic circuit for it?' : 'K-map and circuit are on the page.'}</p><div class="row">${acts}</div></div>`;
}
function renderSug(){
  if (!sugOn || !sugList.length){ sug.hidden = true; sug.innerHTML = ''; return; }
  const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fix;
  sug.innerHTML = `<div class="nsg"><b>Suggestions</b><button class="nb nx" data-a="hide" title="Hide">–</button></div>` + sugList.map((b, i) => b.kind === 'table' ? cardTable(b, i) : cardLine(b, i)).join('');
  sug.hidden = false;
  if (focus != null){ const el = sug.querySelector(`[data-fix="${focus}"]`); if (el){ el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}
// place a drawing near a block without covering the writing or other drawings
function spot(b, w, h){
  const busy = page().s.map(st => INK.bbox([st])).concat(objs().filter(o => o.bb).map(o => o.bb));
  if (!sug.hidden){ const r = sug.getBoundingClientRect(), q = pad.getBoundingClientRect(); busy.push({x0: r.left - q.left - 8, y0: r.top - q.top - 8, x1: r.right - q.left, y1: r.bottom - q.top}); }
  for (const sc of [1, 0.85, 0.7, 0.55]){
    const ww = w * sc, hh = h * sc; let best = null;
    for (let y = 8; y + hh <= H - 6; y += 16) for (let x = 8; x + ww <= W - 6; x += 16){
      if (busy.some(q => !(x + ww + 10 < q.x0 || x - 10 > q.x1 || y + hh + 10 < q.y0 || y - 10 > q.y1))) continue;
      const d = Math.hypot(x - (b.b.x1 + 20), y - b.b.y0) + (x < b.b.x0 ? 200 : 0);
      if (!best || d < best.d) best = {x, y, d};
    }
    if (best) return [best.x, best.y, sc];
  }
  return [Math.max(8, W - w * 0.55 - 8), 8, 0.55];
}
function addObj(o){ objs().push(o); hist.push({t: 'obj', pg: D.cur, o}); redo = []; save(); ignite(o, true); ui(); }
// a drawing placed on the page ignites: a quick bloom of light (and a chime), then settles
const glow = new WeakMap(); let glowRaf = 0;
function ignite(o, sound){ glow.set(o, performance.now()); if (sound) EC.fx.chime(); if (!glowRaf) glowRaf = requestAnimationFrame(glowTick); }
function glowTick(){ glowRaf = 0; redraw(); if ((page().o || []).some(o => glow.has(o) && performance.now() - glow.get(o) < 700)) glowRaf = requestAnimationFrame(glowTick); }
sug.addEventListener('click', e => {
  const btn = e.target.closest('[data-a]'); if (!btn) return;
  const a = btn.dataset.a, b = sugList[+btn.dataset.i];
  if (a === 'hide'){ sugOn = false; EC.store.set('notes.sug', false); ui(); sug.hidden = true; return; }
  if (!b) return;
  if (a === 'dis'){ (page().dis || (page().dis = [])).push(b.sig); save(); runSug(); return; }
  if (a === 'kmap'){
    let y0 = null;
    b.outs.forEach((o, k) => { const r = LG.sop(b.n, o.ones, o.dcs, b.names), sz = kmapSize(b.n); const [x, y, sc] = spot(b, sz.w, sz.h); addObj({k: 'kmap', sig: b.sig, x, y, sc, n: b.n, names: b.names, out: b.onames[k], ones: o.ones, dcs: o.dcs, primes: r.primes, expr: r.expr}); });
    renderSug(); return;
  }
  if (a === 'logic'){
    b.outs.forEach((o, k) => { const r = LG.sop(b.n, o.ones, o.dcs, b.names), sz = logicSize(b.n, r.primes); const [x, y, sc] = spot(b, sz.w, sz.h); addObj({k: 'logic', sig: b.sig, x, y, sc, names: b.names, out: b.onames[k], primes: r.primes, expr: r.expr}); });
    renderSug(); return;
  }
  if (a === 'sim'){ const o = b.outs[0], r = LG.sop(b.n, o.ones, o.dcs, b.names); EC.circuit.set(INK.sopCircuit(b.names, r.primes, b.onames[0])); EC.go('circuit'); return; }
  if (a === 'write'){ const {w} = lineWork(b); const str = (w.write || []).join(',  '); if (!str) return; const tw = 13 * str.length + 10; let x = Math.min(b.b.x1 + 28, W - tw), y = b.b.cy;
    const clash = objs().some(o => o.bb && !(x + tw < o.bb.x0 || x > o.bb.x1 || y + 16 < o.bb.y0 || y - 16 > o.bb.y1)) || page().s.some(st => { const q = INK.bbox([st]); return !b.ss.includes(st) && !(x + tw < q.x0 || x > q.x1 || y + 16 < q.y0 || y - 16 > q.y1); });
    if (clash){ const [sx, sy] = spot(b, tw, 32); x = sx; y = sy + 16; }
    addObj({k: 'text', sig: b.sig, x, y, s: str}); return; }
  if (a === 'plot'){ const {w} = lineWork(b); EC.graph.plot(w.plot); EC.go('graph'); return; }
});
sug.addEventListener('input', e => { const i = e.target.dataset.fix; if (i == null) return; const b = sugList[+i], fx = page().fix || (page().fix = {});
  if (b.kind === 'system') e.target.value.split(';').forEach((t, k) => { if (b.parts[k]) fx[b.parts[k].sig] = t.trim(); }); else fx[b.sig] = e.target.value;
  save(); clearTimeout(sugT); sugT = setTimeout(renderSug, 350); });
sug.addEventListener('pointerdown', e => e.stopPropagation());

// ---------- drawing the generated objects ----------
const KC = 40;
function kmapSize(n){ const L = INK.kmapLayout(n); return {w: 70 + L.cols.length * KC + 10, h: 60 + L.rows.length * KC + 34}; }
function logicSize(n, primes){
  let neg = 0; for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (primes.some(p => !(p.m & bit) && !(p.v & bit))) neg++; }
  const w = 14 + n * 32 + neg * 14 + 30 + 44 + (primes.length > 1 ? 60 + 48 : 0) + 70;
  return {w: Math.max(w, 60 + 9 * (6 + primes.reduce((a, p) => a + 5, 0))), h: 34 + Math.max(1, primes.length) * 56 + 12};
}
const GCOL = ['#ff5a3c', '#7cc4ff', '#5fe3a1', '#ffb340', '#c6a7ff', '#79f0e6', '#ff7fb6', '#e8d27a'];
const bits = (v, k) => v.toString(2).padStart(k, '0');
function drawKmap(c, o){
  const L = INK.kmapLayout(o.n), x0 = o.x + 70, y0 = o.y + 60, nr = L.rows.length, nc = L.cols.length, inkc = ink('ink'), mut = css('--mut') || '#777';
  c.save(); c.font = '600 15px "IBM Plex Mono", monospace'; c.fillStyle = c.strokeStyle = inkc; c.lineWidth = 1.6; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(`K-map of ${o.out}`, o.x + (70 + nc * KC) / 2, o.y + 12);
  // corner label: row variables \ column variables
  c.beginPath(); c.moveTo(x0 - 46, y0 - 38); c.lineTo(x0, y0); c.stroke();
  c.font = '600 13px "IBM Plex Mono", monospace';
  c.fillText(o.names.slice(0, L.rv).join(''), x0 - 40, y0 - 10); c.fillText(o.names.slice(L.rv).join(''), x0 - 14, y0 - 34);
  L.cols.forEach((g, j) => c.fillText(bits(g, L.cv), x0 + j * KC + KC / 2, y0 - 12));
  L.rows.forEach((g, i) => c.fillText(bits(g, L.rv), x0 - 18, y0 + i * KC + KC / 2));
  c.strokeRect(x0, y0, nc * KC, nr * KC);
  c.lineWidth = 1; for (let i = 1; i < nr; i++){ c.beginPath(); c.moveTo(x0, y0 + i * KC); c.lineTo(x0 + nc * KC, y0 + i * KC); c.stroke(); } for (let j = 1; j < nc; j++){ c.beginPath(); c.moveTo(x0 + j * KC, y0); c.lineTo(x0 + j * KC, y0 + nr * KC); c.stroke(); }
  c.font = '600 17px "IBM Plex Mono", monospace';
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++){ const m = L.cell(i, j), one = o.ones.includes(m), dc = o.dcs.includes(m); c.fillStyle = one ? inkc : mut; c.fillText(one ? '1' : dc ? 'X' : '0', x0 + j * KC + KC / 2, y0 + i * KC + KC / 2 + 1); c.font = '10px "IBM Plex Mono", monospace'; c.fillStyle = mut; c.fillText(m, x0 + j * KC + KC - 8, y0 + i * KC + 9); c.font = '600 17px "IBM Plex Mono", monospace'; }
  // groups: each prime implicant as rounded boxes over its (possibly wrapped) runs of cells
  const runs = (idx, N) => { const s = [...new Set(idx)].sort((a, b) => a - b); if (s.length === N) return [[0, N - 1]]; const r = []; s.forEach(v => { const l = r[r.length - 1]; if (l && v === l[1] + 1) l[1] = v; else r.push([v, v]); }); if (r.length > 1 && r[0][0] === 0 && r[r.length - 1][1] === N - 1){ r[0].wrapL = true; r[r.length - 1].wrapR = true; } return r; };
  o.primes.forEach((p, k) => {
    const rows = [], cols = []; for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (LG.covers(p, L.cell(i, j))){ rows.push(i); cols.push(j); }
    const col = GCOL[k % GCOL.length], ins = 4 + (k % 3) * 3;
    c.strokeStyle = col; c.lineWidth = 2.4; c.globalAlpha = 0.9;
    runs(rows, nr).forEach(([r0, r1]) => runs(cols, nc).forEach(([c0, c1]) => {
      const x = x0 + c0 * KC + ins, y = y0 + r0 * KC + ins, w = (c1 - c0 + 1) * KC - 2 * ins, h = (r1 - r0 + 1) * KC - 2 * ins;
      c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 12) : c.rect(x, y, w, h); c.stroke();
    }));
  });
  c.globalAlpha = 1; c.textAlign = 'left'; c.font = '600 15px "IBM Plex Mono", monospace';
  let tx = o.x + 4; const ty = y0 + nr * KC + 22;
  c.fillStyle = inkc; c.fillText(`${o.out} = `, tx, ty); tx += c.measureText(`${o.out} = `).width;
  if (!o.primes.length){ c.fillText('0', tx, ty); }
  o.primes.forEach((p, k) => { const t = LG.term(p, o.names); c.fillStyle = GCOL[k % GCOL.length]; c.fillText(t, tx, ty); tx += c.measureText(t).width; if (k < o.primes.length - 1){ c.fillStyle = inkc; c.fillText(' + ', tx, ty); tx += c.measureText(' + ').width; } });
  c.restore();
  const s = kmapSize(o.n); o.bb = {x0: o.x, y0: o.y, x1: o.x + Math.max(s.w, tx - o.x + 6), y1: o.y + s.h};
}
function gate(c, t, x, y, w, h){
  c.beginPath();
  if (t === 'AND'){ c.moveTo(x, y); c.lineTo(x + w - h / 2, y); c.arc(x + w - h / 2, y + h / 2, h / 2, -Math.PI / 2, Math.PI / 2); c.lineTo(x, y + h); c.closePath(); }
  else if (t === 'OR'){ c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.6, y, x + w, y + h / 2); c.quadraticCurveTo(x + w * 0.6, y + h, x, y + h); c.quadraticCurveTo(x + w * 0.3, y + h / 2, x, y); }
  else { c.moveTo(x, y); c.lineTo(x + w - 6, y + h / 2); c.lineTo(x, y + h); c.closePath(); }
  c.fill(); c.stroke();
  if (t === 'NOT'){ c.beginPath(); c.arc(x + w - 3, y + h / 2, 3, 0, 7); c.fill(); c.stroke(); }
}
function drawLogic(c, o){
  const inkc = ink('ink'), bg = css('--bg') || '#fff', n = o.names.length, ps = o.primes, top = o.y + 34;
  c.save(); c.strokeStyle = inkc; c.fillStyle = inkc; c.lineWidth = 1.8; c.font = '600 14px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.textAlign = 'left'; c.fillText(`Logic circuit: ${o.out} = ${o.expr}`, o.x, o.y + 10); c.textAlign = 'center';
  if (ps.some(p => p.m === (1 << n) - 1)){ c.textAlign = 'left'; c.fillText(`${o.out} = 1 for every input: just tie the output high.`, o.x, top + 20); c.restore(); o.bb = {x0: o.x, y0: o.y, x1: o.x + 380, y1: top + 34}; return; }
  const rowH = 56, bottom = top + Math.max(1, ps.length) * rowH;
  // input rails: X and X′ (with a NOT gate) for every variable that appears complemented
  const usedNeg = new Set(), rail = {};
  ps.forEach(p => { for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (!(p.m & bit) && !(p.v & bit)) usedNeg.add(i); } });
  let rx = o.x + 14;
  for (let i = 0; i < n; i++){
    c.fillStyle = inkc; c.fillText(o.names[i], rx, top - 8); rail[i + '+'] = rx;
    c.beginPath(); c.moveTo(rx, top); c.lineTo(rx, bottom); c.stroke();
    if (usedNeg.has(i)){
      const nx = rx + 20; rail[i + '-'] = nx;
      c.beginPath(); c.moveTo(rx, top + 6); c.lineTo(nx, top + 6); c.lineTo(nx, top + 10); c.stroke();
      c.fillStyle = bg; gate(c, 'NOT', nx - 7, top + 10, 14, 16); c.fillStyle = inkc;
      c.beginPath(); c.moveTo(nx, top + 26); c.lineTo(nx, bottom); c.stroke();
      rx = nx + 26;
    } else rx += 32;
  }
  const gx = rx + 30, gw = 44, ox = gx + gw + 60;
  const outs = [];
  ps.forEach((p, k) => {
    const lits = []; for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (p.m & bit) continue; lits.push(rail[i + ((p.v & bit) ? '+' : '-')]); }
    const yc = top + k * rowH + rowH / 2, gh = Math.max(24, lits.length * 12 + 8);
    if (lits.length <= 1){ const x = lits.length ? lits[0] : null; if (x != null){ c.beginPath(); c.moveTo(x, yc); c.lineTo(gx + gw, yc); c.stroke(); c.beginPath(); c.arc(x, yc, 3.2, 0, 7); c.fill(); } outs.push(yc); return; }
    lits.forEach((x, j) => { const yy = yc - gh / 2 + (j + 1) * gh / (lits.length + 1); c.beginPath(); c.moveTo(x, yy); c.lineTo(gx, yy); c.stroke(); c.beginPath(); c.arc(x, yy, 3.2, 0, 7); c.fill(); });
    c.fillStyle = bg; gate(c, 'AND', gx, yc - gh / 2, gw, gh); c.fillStyle = inkc;
    outs.push(yc);
  });
  const ym = outs.length ? (outs[0] + outs[outs.length - 1]) / 2 : top + rowH / 2;
  let fx;
  if (outs.length > 1){
    const oh = Math.max(30, outs.length * 12 + 10);
    outs.forEach((y, j) => { const yy = ym - oh / 2 + (j + 1) * oh / (outs.length + 1), mx = gx + gw + 18 + j * 6; c.beginPath(); c.moveTo(gx + gw, y); c.lineTo(mx, y); c.lineTo(mx, yy); c.lineTo(ox + 6, yy); c.stroke(); });
    c.fillStyle = bg; gate(c, 'OR', ox, ym - oh / 2, 48, oh); c.fillStyle = inkc; fx = ox + 48;
  } else fx = gx + gw;
  c.beginPath(); c.moveTo(fx, ym); c.lineTo(fx + 30, ym); c.stroke(); c.textAlign = 'left'; c.fillText(ps.length ? o.out : `${o.out} = 0`, fx + 36, ym);
  c.restore();
  o.bb = {x0: o.x, y0: o.y, x1: fx + 60, y1: bottom + 6};
}
function drawText(c, o){ c.save(); c.font = '600 22px "IBM Plex Sans", sans-serif'; c.fillStyle = css('--ans') || '#2453c4'; c.textBaseline = 'middle'; c.fillText(o.s, o.x, o.y); const w = c.measureText(o.s).width; c.restore(); o.bb = {x0: o.x, y0: o.y - 14, x1: o.x + w, y1: o.y + 14}; }
function drawObjs(c){ (page().o || []).forEach(o => {
  const sc = o.sc || 1; c.save(); if (sc !== 1){ c.translate(o.x, o.y); c.scale(sc, sc); c.translate(-o.x, -o.y); }
  const gt = c === g && glow.has(o) ? (performance.now() - glow.get(o)) / 700 : 1;
  if (gt < 1){ const k = gt < .12 ? gt / .12 : 1 - (gt - .12) / .88; c.shadowColor = `rgba(255,190,160,${.95 * k})`; c.shadowBlur = 26 * k; }
  else glow.delete(o);
  if (o.k === 'kmap') drawKmap(c, o); else if (o.k === 'logic') drawLogic(c, o); else if (o.k === 'text') drawText(c, o);
  c.restore(); if (o.bb && sc !== 1) o.bb = {x0: o.x, y0: o.y, x1: o.x + (o.bb.x1 - o.x) * sc, y1: o.y + (o.bb.y1 - o.y) * sc};
}); }
function eraseObjs(x, y){ const os = page().o || [], out = []; for (let i = os.length - 1; i >= 0; i--){ const b = os[i].bb; if (b && x >= b.x0 - 6 && x <= b.x1 + 6 && y >= b.y0 - 6 && y <= b.y1 + 6) out.push({i, o: os.splice(i, 1)[0]}); } return out; }
$('#nsugb').addEventListener('click', () => { sugOn = !sugOn; EC.store.set('notes.sug', sugOn); ui(); if (sugOn) runSug(); else sug.hidden = true; });
new ResizeObserver(() => { if (v.classList.contains('act')) resize(); }).observe(pad);
// redraw when the theme changes so "ink" strokes and paper follow light/dark
new MutationObserver(() => { if (v.classList.contains('act')) redraw(); }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (v.classList.contains('act')) redraw(); });
ui();
EC.notes = {show(){ requestAnimationFrame(() => { resize(); scheduleSug(); }); }, _strokes: async (ss, replace) => { if (replace) page().s = []; page().s.push(...ss); page().o = page().o || []; save(); redraw(); await runSug(); return sugList.map(b => b.kind === 'table' ? 'table:' + b.outs.map(o => o.ones.join(',')).join('|') : b.kind === 'system' ? 'system:' + b.parts.map(fixed).join(';') : 'line:' + fixed(b)); }, _reads: reads};
})();
