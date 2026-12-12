/* Graph app: multi-function plotter with pan/pinch zoom, trace, roots, extrema, intersections. */
(function(){
'use strict';
const {$, esc, fmt, num: N} = EC;
const COLORS = ['--g1','--g2','--g3','--g4','--g5','--g6'];
const v = $('#v-graph');
v.innerHTML = `<div class="gwrap">
 <aside class="gside">
  <div class="flist scroll" id="flist"></div>
  <div class="row" style="padding:0 10px 10px"><button class="btn sm" id="gadd">+ Function</button><button class="btn sm" id="gder" aria-pressed="false">Plot derivative f′</button></div>
  <div class="gout scroll" id="gout"><span class="mut">Tap “Analyze” to find roots, maxima, minima and intersections in the visible part of the graph.</span></div>
 </aside>
 <div class="cv" id="gcv"><canvas id="gcan"></canvas>
  <div class="cvtools"><button class="btn sm pri" id="gana">Analyze</button><button class="btn sm" id="gzi" aria-label="Zoom in">+</button><button class="btn sm" id="gzo" aria-label="Zoom out">−</button><button class="btn sm" id="ghome">Home</button></div>
  <div class="tip" id="gtip"></div></div>
</div>`;
let F = EC.store.get('gfns', [{src: 'sin(x)', on: true}, {src: 'x^2/4 - 1', on: true}]);
let view = {cx: 0, cy: 0, s: 50}, deriv = false, marks = [], trace = null;
const can = $('#gcan'), box = $('#gcv'), ctx = can.getContext('2d'), tip = $('#gtip');
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
// resolve a custom property to a concrete colour (light-dark() is only resolved on a real property)
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
const col = i => css(COLORS[i % COLORS.length]);
const clean = s => s.replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=/, '');
let fns = [];
function compile(){ fns = F.map(f => { try{ if (!f.src.trim()) return null; const g = N.fn(clean(f.src), 'x', EC.M()); return g; }catch(e){ return 'err'; } }); }

function list(){
  $('#flist').innerHTML = F.map((f, i) => `<div class="fr"><button class="sw ${f.on ? '' : 'off'}" style="color:${col(i)}" data-t="${i}" aria-label="Show y${i + 1}"></button><input class="inp" data-mk data-i="${i}" value="${esc(f.src)}" placeholder="y${i + 1} = …" autocomplete="off" spellcheck="false" aria-label="y${i + 1}"><button class="del" data-d="${i}" aria-label="Delete">×</button></div>`).join('');
  markErr();
}
function markErr(){ document.querySelectorAll('#flist .inp').forEach((el, i) => { el.style.borderColor = fns[i] === 'err' ? '#e5322d' : ''; }); }
function save(){ EC.store.set('gfns', F); }

let W = 0, Hh = 0, dpr = 1;
function size(){ const r = box.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; Hh = r.height; can.width = W * dpr; can.height = Hh * dpr; draw(); }
const X = x => W / 2 + (x - view.cx) * view.s, Y = y => Hh / 2 - (y - view.cy) * view.s;
const iX = px => view.cx + (px - W / 2) / view.s, iY = py => view.cy - (py - Hh / 2) / view.s;
function step(){ const raw = 90 / view.s, m = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / m; return (r < 1.5 ? 1 : r < 3.5 ? 2 : 5) * m; }
function lab(v){ const s = Math.abs(v) < 1e-12 ? '0' : fmt.num(+v.toPrecision(10)); return s; }
function draw(){
  if (!W) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hh); ctx.direction = 'ltr';
  const st = step(), x0 = iX(0), x1 = iX(W), y0 = iY(Hh), y1 = iY(0);
  const line = css('--grid2'), mut = css('--mut'), ink = css('--ink');
  // minor + major grid
  ctx.lineWidth = 1;
  for (const [s, a] of [[st / 5, .45], [st, 1]]){
    ctx.strokeStyle = line; ctx.globalAlpha = a; ctx.beginPath();
    for (let x = Math.ceil(x0 / s) * s; x <= x1; x += s){ const p = Math.round(X(x)) + .5; ctx.moveTo(p, 0); ctx.lineTo(p, Hh); }
    for (let y = Math.ceil(y0 / s) * s; y <= y1; y += s){ const p = Math.round(Y(y)) + .5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // axes
  ctx.strokeStyle = mut; ctx.lineWidth = 1.5; ctx.beginPath();
  if (x0 < 0 && x1 > 0){ ctx.moveTo(X(0), 0); ctx.lineTo(X(0), Hh); }
  if (y0 < 0 && y1 > 0){ ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); }
  ctx.stroke();
  // labels
  ctx.fillStyle = mut; ctx.font = '12px "IBM Plex Mono", monospace';
  const ay = Math.min(Math.max(Y(0) + 14, 14), Hh - 6), ax = Math.min(Math.max(X(0) + 4, 4), W - 40);
  ctx.textAlign = 'center';
  for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) if (Math.abs(x) > st / 2) ctx.fillText(lab(x), X(x), ay);
  ctx.textAlign = 'left';
  for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) if (Math.abs(y) > st / 2) ctx.fillText(lab(y), ax, Y(y) + 4);
  // curves
  F.forEach((f, i) => {
    const g = fns[i]; if (!f.on || !g || g === 'err') return;
    plot(g, col(i), 2.6, []);
    if (deriv) plot(N.dfn(g), col(i), 1.6, [6, 5]);
  });
  // marks
  for (const m of marks){
    ctx.fillStyle = m.c; ctx.strokeStyle = css('--panel'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(m.x), Y(m.y), 5, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (trace){
    ctx.strokeStyle = ink; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(trace.x), 0); ctx.lineTo(X(trace.x), Hh); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = trace.c; ctx.beginPath(); ctx.arc(X(trace.x), Y(trace.y), 6, 0, 7); ctx.fill();
  }
}
function plot(g, c, w, dash){
  ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.lineJoin = 'round'; ctx.beginPath();
  let pen = false, py = 0;
  for (let px = 0; px <= W; px += 0.5){
    const y = g(iX(px)), sy = Y(y);
    if (!isFinite(y) || Math.abs(sy) > 1e5){ pen = false; continue; }
    if (pen && Math.abs(sy - py) > Hh * 1.2){ pen = false; }
    if (pen) ctx.lineTo(px, sy); else ctx.moveTo(px, sy);
    pen = true; py = sy;
  }
  ctx.stroke(); ctx.setLineDash([]);
}
function analyse(){
  marks = []; const a = iX(0), b = iX(W), out = [];
  const act = F.map((f, i) => ({f, g: fns[i], i})).filter(o => o.f.on && o.g && o.g !== 'err');
  for (const {g, i} of act){
    const c = col(i), r = N.roots(g, a, b, 3000), ex = N.extrema(g, a, b, 1500);
    r.forEach(x => marks.push({x, y: 0, c}));
    ex.forEach(e => marks.push({x: e.x, y: e.y, c}));
    out.push(`<div style="color:${c}"><b>y${i + 1}</b></div>`);
    out.push(`<div>Roots: <span class="n">${r.length ? r.slice(0, 12).map(x => fmt.num(x)).join(',  ') : '—'}</span></div>`);
    ex.slice(0, 10).forEach(e => out.push(`<div>${e.k === 'max' ? 'Maximum' : 'Minimum'}: <span class="n">(${fmt.num(+e.x.toPrecision(10))}, ${fmt.num(+e.y.toPrecision(10))})</span></div>`));
  }
  for (let p = 0; p < act.length; p++) for (let q = p + 1; q < act.length; q++){
    const A = act[p], B = act[q], h = x => A.g(x) - B.g(x), xs = N.roots(h, a, b, 3000);
    if (!xs.length) continue;
    out.push(`<div><b>Intersection of y${A.i + 1} and y${B.i + 1}</b>: <span class="n">${xs.slice(0, 10).map(x => `(${fmt.num(+x.toPrecision(10))}, ${fmt.num(+A.g(x).toPrecision(10))})`).join('  ')}</span></div>`);
    xs.forEach(x => marks.push({x, y: A.g(x), c: css('--ink')}));
  }
  $('#gout').innerHTML = out.join('') || '<span class="mut">No visible functions.</span>';
  draw();
}
// ----- interaction -----
const ptrs = new Map(); let pan = null, pinch = null, moved = false;
box.addEventListener('pointerdown', e => {
  if (e.target.closest('.cvtools')) return;
  box.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.offsetX, y: e.offsetY}); moved = false;
  if (ptrs.size === 1) pan = {x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy};
  if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: view.cx, cy: view.cy}; pan = null; }
});
box.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, {x: e.offsetX, y: e.offsetY});
  if (pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    const ns = Math.min(Math.max(pinch.s * d / pinch.d, 1e-4), 1e7);
    const wx = pinch.cx + (pinch.mx - W / 2) / pinch.s, wy = pinch.cy - (pinch.my - Hh / 2) / pinch.s;
    view.s = ns; view.cx = wx - (pinch.mx - W / 2) / ns; view.cy = wy + (pinch.my - Hh / 2) / ns; moved = true; draw();
  } else if (pan){
    const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved){ view.cx = pan.cx - dx / view.s; view.cy = pan.cy + dy / view.s; tip.style.display = 'none'; trace = null; draw(); }
  }
});
const up = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (!moved && ptrs.size === 0) doTrace(e.offsetX, e.offsetY);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) pan = null;
};
box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
box.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, {passive: false});
function zoomAt(px, py, k){ const wx = iX(px), wy = iY(py); view.s = Math.min(Math.max(view.s * k, 1e-4), 1e7); view.cx = wx - (px - W / 2) / view.s; view.cy = wy + (py - Hh / 2) / view.s; draw(); }
function doTrace(px, py){
  const x = iX(px); let best = null;
  F.forEach((f, i) => { const g = fns[i]; if (!f.on || !g || g === 'err') return; const y = g(x); if (!isFinite(y)) return; const d = Math.abs(Y(y) - py); if (!best || d < best.d) best = {d, y, i}; });
  if (!best || best.d > 60){ trace = null; tip.style.display = 'none'; draw(); return; }
  trace = {x, y: best.y, c: col(best.i)};
  tip.textContent = `y${best.i + 1}(${fmt.num(+x.toPrecision(6))}) = ${fmt.num(+best.y.toPrecision(8))}`;
  tip.style.display = 'block'; tip.style.left = Math.min(px + 12, W - tip.offsetWidth - 6) + 'px'; tip.style.top = Math.max(Y(best.y) - 36, 6) + 'px';
  draw();
}
// ----- controls -----
$('#flist').addEventListener('input', e => { const i = e.target.dataset.i; if (i == null) return; F[+i].src = e.target.value; compile(); markErr(); marks = []; draw(); save(); });
$('#flist').addEventListener('click', e => {
  const t = e.target.closest('[data-t]'), d = e.target.closest('[data-d]');
  if (t){ F[+t.dataset.t].on = !F[+t.dataset.t].on; t.classList.toggle('off'); marks = []; draw(); save(); }
  if (d){ F.splice(+d.dataset.d, 1); compile(); list(); marks = []; draw(); save(); }
});
$('#gadd').addEventListener('click', () => { if (F.length >= 6) return; F.push({src: '', on: true}); compile(); list(); save(); const ins = document.querySelectorAll('#flist .inp'); ins[ins.length - 1].focus(); });
$('#gder').addEventListener('click', e => { deriv = !deriv; e.currentTarget.setAttribute('aria-pressed', deriv); draw(); });
$('#gana').addEventListener('click', analyse);
$('#gzi').addEventListener('click', () => zoomAt(W / 2, Hh / 2, 1.5));
$('#gzo').addEventListener('click', () => zoomAt(W / 2, Hh / 2, 1 / 1.5));
$('#ghome').addEventListener('click', () => { view = {cx: 0, cy: 0, s: 50}; marks = []; trace = null; tip.style.display = 'none'; draw(); });
const ro = new ResizeObserver(size); ro.observe(box);
compile(); list();
EC.graph = {
  plot(src){ const i = F.findIndex(f => !f.src.trim()); if (i >= 0) F[i] = {src, on: true}; else { if (F.length >= 6) F.shift(); F.push({src, on: true}); } compile(); list(); save(); marks = []; draw(); },
  refresh(){ compile(); markErr(); size(); }
};
})();
