/* Graph app: multi-function plotter with pan/pinch zoom, trace, roots, extrema, intersections. */
(function(){
'use strict';
const {$, esc, fmt, num: N} = EC;
const COLORS = ['--g1','--g2','--g3','--g4','--g5','--g6'];
const v = $('#v-graph');
v.innerHTML = `<div class="gwrap">
 <aside class="gside">
  <div class="flist scroll" id="flist"></div>
  <div class="row" style="padding:0 10px 10px"><button class="btn sm" id="gadd">+ Function</button><button class="btn sm" id="gder" aria-pressed="false">Plot Derivative f′</button><button class="btn sm" id="gcode" title="Export the functions as Python, C, MATLAB or JavaScript">Code</button></div>
  <div class="gout scroll" id="gout"></div>
 </aside>
 <div class="cv" id="gcv"><canvas id="gcan"></canvas><canvas id="g3c" hidden></canvas><div class="g3i" id="g3i" hidden></div>
  <div class="cvtools"><button class="btn sm pri" id="gana">Analyze</button><button class="btn sm" id="grun" aria-pressed="false" title="A ball rolls along the curve and shows the slope at every point">Run</button><button class="btn sm" id="g3d" aria-pressed="false" title="3D view: z = f(x, y) surfaces as star clouds">3D</button><button class="btn sm" id="gzi" aria-label="Zoom in">+</button><button class="btn sm" id="gzo" aria-label="Zoom out">−</button><button class="btn sm" id="ghome">Home</button><button class="btn sm" id="gpng" title="Save the picture of the graph">PNG</button></div>
  <svg id="grn" class="grn" aria-hidden="true" hidden><path class="ga"/><path class="gt"/><circle r="7"/><text x="14"></text></svg><div class="tip" id="gtip"></div></div>
</div>`;
let F = EC.store.get('gfns', [{src: 'sin(x)', on: true}, {src: 'x^2/4 - 1', on: true}]);
let view = {cx: 0, cy: 0, s: 50}, deriv = false, marks = [], trace = null;
const can = $('#gcan'), box = $('#gcv'), ctx = can.getContext('2d'), tip = $('#gtip');
const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
// resolve a custom property to a concrete colour (light-dark() is only resolved on a real property)
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
const col = i => css(COLORS[i % COLORS.length]);
const clean = s => s.replace(/^\s*(y|z|f\s*\(\s*x\s*(,\s*y\s*)?\))\s*=/, '');
let fns = [], errs = [];
function compile(){ fns = []; errs = []; F.forEach((f, i) => { try{ if (!f.src.trim()){ fns[i] = null; return; } fns[i] = N.fn(clean(f.src), 'x', EC.M()); }catch(e){ errs[i] = e.message; fns[i] = 'err'; } }); }

function list(){
  $('#flist').innerHTML = F.map((f, i) => `<div class="fr"><button class="sw ${f.on ? '' : 'off'}" style="color:${col(i)}" data-t="${i}" aria-label="Show y${i + 1}"></button><input class="inp" data-mk data-i="${i}" value="${esc(f.src)}" placeholder="y${i + 1} = …" autocomplete="off" spellcheck="false" aria-label="y${i + 1}"><button class="del" data-d="${i}" aria-label="Delete">×</button></div>`).join('');
  markErr();
}
function markErr(){ document.querySelectorAll('#flist .inp').forEach((el, i) => { el.style.borderColor = fns[i] === 'err' ? '#e5322d' : ''; }); }
function save(){ EC.store.set('gfns', F); }

let W = 0, Hh = 0, dpr = 1;
function size(){ const r = box.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; Hh = r.height; can.width = W * dpr; can.height = Hh * dpr; draw(); if (typeof on3 !== 'undefined' && on3){ size3(); render3(); } }
const X = x => W / 2 + (x - view.cx) * view.s, Y = y => Hh / 2 - (y - view.cy) * view.s;
const iX = px => view.cx + (px - W / 2) / view.s, iY = py => view.cy - (py - Hh / 2) / view.s;
function step(){ const raw = 90 / view.s, m = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / m; return (r < 1.5 ? 1 : r < 3.5 ? 2 : 5) * m; }
function lab(v){ const s = Math.abs(v) < 1e-12 ? '0' : fmt.num(+v.toPrecision(10)); return s; }
// star sprites: a bright core fading into the curve's colour, cached per colour
const sprites = new Map();
const day = () => document.documentElement.dataset.theme === 'light';
function sprite(c, forceNight){
  const d = !forceNight && day(), key = c + (d ? '/d' : '');
  if (sprites.has(key)) return sprites.get(key);
  const k = document.createElement('canvas'); k.width = k.height = 32; const x = k.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  if (d){ gr.addColorStop(0, c); gr.addColorStop(.3, c); gr.addColorStop(.55, c.replace(/rgb\(([^)]+)\)/, 'rgba($1,.35)')); gr.addColorStop(1, c.replace(/rgb\(([^)]+)\)/, 'rgba($1,0)')); } // day: ink specks
  else { gr.addColorStop(0, '#fff'); gr.addColorStop(.16, '#fff'); gr.addColorStop(.32, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); } // night: a white-hot core
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32); sprites.set(key, k); return k;
}
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
function draw(){
  if (!W) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hh); ctx.direction = 'ltr';
  const D = day(), INK = D ? '10,14,20' : '255,255,255';
  ctx.fillStyle = D ? 'rgba(246,245,240,.55)' : 'rgba(0,0,0,.5)'; ctx.fillRect(0, 0, W, Hh); // a calmer window onto the starfield
  const st = step(), x0 = iX(0), x1 = iX(W), y0 = iY(Hh), y1 = iY(0);
  const mut = css('--mut');
  // lattice: a faint star at every grid crossing, brighter on the major grid
  for (const [s, a, r] of [[st / 5, .16, .7], [st, .42, 1.1]]){
    ctx.fillStyle = `rgba(${INK},${a})`;
    for (let x = Math.ceil(x0 / s) * s; x <= x1; x += s) for (let y = Math.ceil(y0 / s) * s; y <= y1; y += s){ ctx.fillRect(X(x) - r / 2, Y(y) - r / 2, r, r); }
  }
  // axes: hairlines with ticks, like an instrument scale
  ctx.strokeStyle = `rgba(${INK},.42)`; ctx.lineWidth = 1; ctx.beginPath();
  const ox = Math.round(X(0)) + .5, oy = Math.round(Y(0)) + .5;
  if (x0 < 0 && x1 > 0){ ctx.moveTo(ox, 0); ctx.lineTo(ox, Hh); for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st){ const p = Math.round(Y(y)) + .5; ctx.moveTo(ox - 4, p); ctx.lineTo(ox + 4, p); } }
  if (y0 < 0 && y1 > 0){ ctx.moveTo(0, oy); ctx.lineTo(W, oy); for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st){ const p = Math.round(X(x)) + .5; ctx.moveTo(p, oy - 4); ctx.lineTo(p, oy + 4); } }
  ctx.stroke();
  // labels
  ctx.fillStyle = mut; ctx.font = '11px "IBM Plex Mono", monospace';
  const ay = Math.min(Math.max(Y(0) + 16, 14), Hh - 6), ax = Math.min(Math.max(X(0) + 7, 4), W - 40);
  ctx.textAlign = 'center';
  for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) if (Math.abs(x) > st / 2) ctx.fillText(lab(x), X(x), ay);
  ctx.textAlign = 'left';
  for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) if (Math.abs(y) > st / 2) ctx.fillText(lab(y), ax, Y(y) + 4);
  // curves, drawn as streams of stars
  ctx.globalCompositeOperation = D ? 'source-over' : 'lighter';
  F.forEach((f, i) => {
    const g = fns[i]; if (!f.on || !g || g === 'err') return;
    plot(g, col(i), 1, null);
    if (deriv) plot(N.dfn(g), col(i), .55, 9);
  });
  // marks: glowing signal dots
  if (D) ctx.globalCompositeOperation = 'source-over';
  for (const m of marks){
    const r = 13; ctx.drawImage(sprite(css('--acc')), X(m.x) - r, Y(m.y) - r, 2 * r, 2 * r);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const m of marks){ ctx.strokeStyle = `rgba(${INK},.55)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(m.x), Y(m.y), 8, 0, 7); ctx.stroke(); }
  if (trace){
    ctx.strokeStyle = `rgba(${INK},.5)`; ctx.setLineDash([2, 5]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(trace.x), 0); ctx.lineTo(X(trace.x), Hh); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalCompositeOperation = D ? 'source-over' : 'lighter'; ctx.drawImage(sprite(trace.c), X(trace.x) - 14, Y(trace.y) - 14, 28, 28); ctx.globalCompositeOperation = 'source-over';
  }
}
// sample the curve by arc length and scatter stars along it: a dense bright core, a soft halo of dust
function plot(g, c, k, gap){
  const sp = sprite(c); seed = 1 + (c.length * 7919) % 1000;
  let prev = null, acc = 0, n = 0;
  const emit = (x, y) => {
    n++; if (gap && (n / gap | 0) % 2) return;
    const r = (2.1 + rnd() * 1.4) * k; ctx.globalAlpha = .75 + rnd() * .25; ctx.drawImage(sp, x - r, y - r, 2 * r, 2 * r);
    for (let h = 0; h < 3; h++){ const q = (.8 + rnd() * 1.2) * k, dx = gauss() * 4.5, dy = gauss() * 4.5; ctx.globalAlpha = .22 + rnd() * .25; ctx.drawImage(sp, x + dx - q, y + dy - q, 2 * q, 2 * q); }
    if (rnd() < .025){ const R = (5 + rnd() * 4) * k; ctx.globalAlpha = .9; ctx.drawImage(sp, x - R, y - R, 2 * R, 2 * R); } // an occasional bright star
  };
  for (let px = 0; px <= W; px += 0.5){
    const y = g(iX(px)), sy = Y(y);
    if (!isFinite(y) || Math.abs(sy) > 1e5){ prev = null; continue; }
    if (prev && Math.abs(sy - prev[1]) > Hh * 1.2) prev = null;
    if (!prev){ emit(px, sy); prev = [px, sy]; acc = 0; continue; }
    const d = Math.hypot(px - prev[0], sy - prev[1]); acc += d;
    if (d > 2.2){ const m = Math.ceil(d / 1.7); for (let j = 1; j <= m; j++) emit(prev[0] + (px - prev[0]) * j / m, prev[1] + (sy - prev[1]) * j / m); acc = 0; }
    else if (acc >= 1.7){ emit(px, sy); acc = 0; }
    prev = [px, sy];
  }
  ctx.globalAlpha = 1;
}
function analyse(){
  marks = []; const a = iX(0), b = iX(W), out = [];
  // a function that cannot be read says so here, in red, instead of quietly leaving older results on screen
  F.forEach((f, i) => { if (f.src.trim() && fns[i] === 'err') out.push(`<div class="err"><b>y${i + 1} = ${esc(f.src)}</b> cannot be read: ${esc(errs[i] || 'check the expression')}</div>`); });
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
// with a mouse, the point under the pointer is read all the time; on a phone, tap the curve
let hv = 0; box.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || ptrs.size || on3 || e.target.closest('.cvtools')) return; const x = e.offsetX, y = e.offsetY; if (!hv) hv = requestAnimationFrame(() => { hv = 0; doTrace(x, y); }); });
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
$('#flist').addEventListener('input', e => { const i = e.target.dataset.i; if (i == null) return; F[+i].src = e.target.value; compile(); markErr(); marks = []; $('#gout').innerHTML = ''; draw(); save(); if (on3) build3(); else hint3(); });
$('#flist').addEventListener('click', e => {
  const t = e.target.closest('[data-t]'), d = e.target.closest('[data-d]');
  if (t){ F[+t.dataset.t].on = !F[+t.dataset.t].on; t.classList.toggle('off'); marks = []; draw(); save(); if (on3) build3(); }
  if (d){ const k = +d.dataset.d, old = F.splice(k, 1)[0]; compile(); list(); marks = []; draw(); save(); if (on3) build3();
    if (old && old.src) EC.toast('Function removed', 'Undo', () => { F.splice(k, 0, old); compile(); list(); marks = []; draw(); save(); if (on3) build3(); }); }
});
$('#gadd').addEventListener('click', () => { if (F.length >= 6) return EC.toast('The list holds up to 6 functions.'); F.push({src: '', on: true}); compile(); list(); save(); const ins = document.querySelectorAll('#flist .inp'); ins[ins.length - 1].focus(); });
$('#gcode').addEventListener('click', () => { const on = F.filter(f => f.on && f.src.trim()); if (!on.length){ EC.toast('Type a function first'); return; }
  EC.exprCodeView(on.map((f, i) => ({expr: clean(f.src), name: 'y' + (F.indexOf(f) + 1)})), {title: 'Functions → code'}); });
$('#gder').addEventListener('click', e => { deriv = !deriv; e.currentTarget.setAttribute('aria-pressed', deriv); draw(); });
$('#gana').addEventListener('click', analyse);
// a function of x and y can only be seen in 3D: say so next to the list
function hint3(){ const any = F.some(f => f.on && f.src.trim() && usesY(f.src)); $('#g3d').classList.toggle('pri', any && !on3); }
$('#gzi').addEventListener('click', () => zoomAt(W / 2, Hh / 2, 1.5));
$('#gzo').addEventListener('click', () => zoomAt(W / 2, Hh / 2, 1 / 1.5));
$('#gpng').addEventListener('click', () => { if (on3){ render3(); } const o = document.createElement('canvas'), s = on3 ? c3 : can; o.width = s.width; o.height = s.height; const q = o.getContext('2d'); q.fillStyle = EC.theme() === 'light' ? '#ffffff' : '#040507'; q.fillRect(0, 0, o.width, o.height); q.drawImage(s, 0, 0); let y = 22 * dpr; q.font = `${13 * dpr}px monospace`; if (!on3) F.forEach((f, i) => { if (!f.on || !f.src.trim()) return; q.fillStyle = col(i); q.fillText(`y${i + 1} = ${clean(f.src)}`, 12 * dpr, y); y += 18 * dpr; });
  o.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'graph.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); });
$('#ghome').addEventListener('click', () => { view = {cx: 0, cy: 0, s: 50}; marks = []; trace = null; tip.style.display = 'none'; draw(); });
// ----- Run: a ball rolls along each curve in turn, with its tangent, the slope and the area so far -----
let run = null; const rn = $('#grn'), rb = $('#grun');
function stopRun(){ if (run) cancelAnimationFrame(run.id); run = null; rn.setAttribute('hidden', ''); rb.setAttribute('aria-pressed', 'false'); rb.textContent = 'Run'; }
function roll(now){ if (!run) return; if (!box.offsetParent || on3) return stopRun(); const L = F.map((f, i) => i).filter(i => F[i].on && fns[i] && fns[i] !== 'err'); if (!L.length) return stopRun(); run.id = requestAnimationFrame(roll);
  if (!L.includes(run.i)){ run.i = L[0]; run.x = null; } const g = fns[run.i], a = iX(0), b = iX(W), h = 1 / view.s, dt = Math.min(.05, (now - (run.t || now)) / 1000); run.t = now; if (run.x == null || run.x < a){ run.x = a; run.A = 0; }
  let go = 150 * dt, y = g(run.x); while (go > 0){ const n = run.x + h * .5, y1 = g(n), ok = isFinite(y) && isFinite(y1), d = ok ? Math.hypot(.5, Math.min(60, Math.abs(y1 - y) * view.s)) : 2, seen = ok && Y(y1) > -20 && Y(y1) < Hh + 20; go -= seen ? d : .05; if (ok && run.x >= 0) run.A += (y + y1) / 2 * h * .5; run.x = n; y = y1; if (n > b){ run.i = L[(L.indexOf(run.i) + 1) % L.length]; run.x = null; return; } }
  const m = N.dfn(g)(run.x), px = X(run.x), py = Y(y), c = col(run.i), show = isFinite(y) && isFinite(m), k = 70 / Math.hypot(1, m), [ga, gt, ball, tx] = rn.children; tx.setAttribute('y', Hh - 18); [gt, ball].forEach(e => { e.style.display = show ? '' : 'none'; }); if (!show){ tx.textContent = 'not defined here'; return; }
  gt.setAttribute('d', `M${px - k} ${py + k * m}L${px + k} ${py - k * m}`); ball.setAttribute('cx', px); ball.setAttribute('cy', py); ball.style.fill = c; if (run.x > 0 && a <= 0){ let d = `M${X(0)} ${Y(0)}`; const n = 90; for (let i = 0; i <= n; i++){ const q = g(run.x * i / n); d += `L${(X(run.x * i / n)).toFixed(1)} ${Math.max(-50, Math.min(Hh + 50, Y(isFinite(q) ? q : 0))).toFixed(1)}`; } ga.setAttribute('d', d + `L${px} ${Y(0)}z`); ga.style.fill = c; ga.style.display = ''; } else ga.style.display = 'none';
  tx.textContent = `x = ${run.x.toFixed(2)}   y = ${y.toFixed(2)}   slope = ${m.toFixed(2)}`.replace(/-/g, '−'); }
rb.addEventListener('click', () => { if (run) return stopRun(); if (on3) return EC.toast('Go back to the flat graph first.'); if (!F.some((f, i) => f.on && fns[i] && fns[i] !== 'err')) return EC.toast('Type a function first.'); run = {i: -1, x: null}; rn.removeAttribute('hidden'); rb.setAttribute('aria-pressed', 'true'); rb.textContent = 'Stop'; run.id = requestAnimationFrame(roll); });
// ----- 3D: z = f(x, y) surfaces (and y = f(x) curves) as clouds of stars, orbit by dragging -----
const c3 = $('#g3c'), info = $('#g3i');
let on3 = false, T3 = null, orb = {th: .75, ph: .42, d: 3.3, idle: 0}, raf3 = 0;
const usesY = src => { try{ let y = false; EC.M().parse(EC.prep(clean(src))).traverse(n => { if (n.isSymbolNode && n.name === 'y') y = true; }); return y; }catch(e){ return false; } };
function fn2(src){ try{ const c = EC.M().parse(EC.prep(clean(src))).compile(), sc = new Map(EC.scope); return (x, y) => { try{ sc.set('x', x); sc.set('y', y); const z = c.evaluate(sc); return typeof z === 'number' ? z : (z && typeof z.re === 'number' && Math.abs(z.im) < 1e-12 ? z.re : NaN); }catch(e){ return NaN; } }; }catch(e){ return null; } }
function init3(){
  const T = window.THREE; if (!T) return null;
  let R; try{ R = new T.WebGLRenderer({canvas: c3, antialias: true, alpha: true}); }catch(e){ return null; }
  R.setClearColor(0x000000, 0);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, .01, 100), grp = new T.Group(); scene.add(grp);
  const tex = new T.CanvasTexture(sprite('#ffffff', true));
  return {T, R, scene, cam, grp, tex};
}
function size3(){ if (!T3) return; T3.R.setPixelRatio(dpr); T3.R.setSize(W, Hh, false); T3.cam.aspect = W / Math.max(Hh, 1); T3.cam.updateProjectionMatrix(); }
function build3(){
  if (!T3) return;
  const {T, grp, tex} = T3;
  grp.children.slice().forEach(o => { grp.remove(o); o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
  const Rg = Math.min(Math.max(W / 2 / view.s, .5), 1e4), cx = view.cx, cy = view.cy; // the 2D view's x range sets the domain
  const sets = [];
  F.forEach((f, i) => {
    if (!f.on || !f.src.trim()) return;
    const two = usesY(f.src), g = fn2(f.src); if (!g) return;
    const pts = [];
    seed = 11 + i * 97;
    if (two){
      const n = 150; for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++){ const x = cx - Rg + 2 * Rg * a / n, y = cy - Rg + 2 * Rg * b / n, z = g(x, y); if (isFinite(z)) pts.push([x, y, z, .55]); }
      for (let k = 0; k < 26000; k++){ const x = cx - Rg + 2 * Rg * rnd(), y = cy - Rg + 2 * Rg * rnd(), z = g(x, y); if (isFinite(z)) pts.push([x, y, z, .35]); }
    } else {
      for (let k = 0; k < 2600; k++){ const x = cx - Rg + 2 * Rg * rnd(), z = g(x, 0); if (isFinite(z)) pts.push([x, gauss() * Rg * .01, z, .5]); }
    }
    sets.push({pts, c: new T.Color(col(i)), two});
  });
  // one height scale for everything, robust to spikes
  const zs = sets.flatMap(s => s.pts.map(p => p[2])).sort((a, b) => a - b);
  const lo = zs.length ? zs[Math.floor(zs.length * .02)] : -1, hi = zs.length ? zs[Math.floor(zs.length * .98)] : 1;
  const zr = Math.max(Math.abs(lo), Math.abs(hi), 1e-9), kz = zr > Rg * 1.4 ? Rg / zr : 1; // squash tall surfaces, keep true scale otherwise
  const S = 1 / Rg; // fit the domain into a unit box
  info.innerHTML = `${sets.length ? '' : 'Add a function, e.g. <b>sin(x)*cos(y)</b> or <b>x^2 - y^2</b>. '}x, y ∈ [${fmt.num(+(cx - Rg).toPrecision(3))}, ${fmt.num(+(cx + Rg).toPrecision(3))}] · z ${kz === 1 ? 'true scale' : '× ' + fmt.num(+kz.toPrecision(2))} · drag to orbit, wheel to zoom`;
  for (const s of sets){
    const D = day(), n = s.pts.length, pos = new Float32Array(n * 3), cl = new Float32Array(n * 3), white = D ? new T.Color(0, 0, 0) : new T.Color(1, 1, 1);
    s.pts.forEach(([x, y, z, b], k) => {
      const zz = Math.max(Math.min(z * kz, Rg * 1.6), -Rg * 1.6);
      pos[k * 3] = (x - cx) * S; pos[k * 3 + 1] = zz * S; pos[k * 3 + 2] = -(y - cy) * S;
      const h = Math.min(Math.max((z - lo) / (hi - lo || 1), 0), 1), c = s.c.clone().lerp(white, D ? (s.two ? .1 + h * .45 : .05) : (s.two ? .2 + h * .6 : .15));
      const bb = D ? 1 : b; cl[k * 3] = c.r * bb; cl[k * 3 + 1] = c.g * bb; cl[k * 3 + 2] = c.b * bb;
    });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
    grp.add(new T.Points(geo, new T.PointsMaterial({size: s.two ? .022 : .03, map: tex, vertexColors: true, transparent: true, opacity: D ? .55 : 1, depthWrite: false, blending: D ? T.NormalBlending : T.AdditiveBlending})));
  }
  // axes and a floor of faint stars
  const ax = new T.BufferGeometry(); ax.setAttribute('position', new T.Float32BufferAttribute([-1.15, 0, 0, 1.15, 0, 0, 0, -1, 0, 0, 1.1, 0, 0, 0, 1.15, 0, 0, -1.15], 3));
  grp.add(new T.LineSegments(ax, new T.LineBasicMaterial({color: day() ? 0x0d1117 : 0xffffff, transparent: true, opacity: .35})));
  const fl = []; for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) fl.push(a / 10, -1, b / 10);
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(fl, 3));
  grp.add(new T.Points(fg, new T.PointsMaterial({size: .012, map: tex, color: day() ? 0x5d6573 : 0x8b94a5, transparent: true, depthWrite: false, blending: day() ? T.NormalBlending : T.AdditiveBlending})));
  render3();
}
function render3(){
  if (!T3) return;
  const {cam, R, scene} = T3, d = orb.d;
  cam.position.set(d * Math.cos(orb.ph) * Math.sin(orb.th), d * Math.sin(orb.ph), d * Math.cos(orb.ph) * Math.cos(orb.th));
  cam.lookAt(0, -.1, 0); R.render(scene, cam);
}
function loop3(t){
  if (!on3 || !v.classList.contains('act')){ raf3 = 0; return; }
  if (!drag3 && t - orb.idle > 2500) orb.th += .0025; // drift slowly while untouched
  render3(); raf3 = requestAnimationFrame(loop3);
}
let drag3 = null;
c3.addEventListener('pointerdown', e => { c3.setPointerCapture(e.pointerId); drag3 = {x: e.clientX, y: e.clientY, th: orb.th, ph: orb.ph}; });
c3.addEventListener('pointermove', e => { if (!drag3) return; orb.th = drag3.th - (e.clientX - drag3.x) * .008; orb.ph = Math.min(Math.max(drag3.ph + (e.clientY - drag3.y) * .006, -1.2), 1.45); orb.idle = performance.now(); });
const up3 = () => { drag3 = null; orb.idle = performance.now(); };
c3.addEventListener('pointerup', up3); c3.addEventListener('pointercancel', up3);
c3.addEventListener('wheel', e => { e.preventDefault(); orb.d = Math.min(Math.max(orb.d * Math.exp(e.deltaY * .0012), 1.1), 8); orb.idle = performance.now(); }, {passive: false});
function set3(on){
  if (on && !T3) T3 = init3();
  if (on && !T3){ $('#g3d').textContent = '3D (no WebGL)'; return; }
  on3 = on; $('#g3d').setAttribute('aria-pressed', on); c3.hidden = info.hidden = !on; can.style.visibility = on ? 'hidden' : '';
  ['#gzi', '#gzo'].forEach(q => { $(q).hidden = on; });
  if (on){ size3(); build3(); orb.idle = performance.now(); if (!raf3) raf3 = requestAnimationFrame(loop3); }
}
$('#g3d').addEventListener('click', () => set3(!on3));
const ro = new ResizeObserver(size); ro.observe(box);
compile(); list();
EC.graph = {
  plot(src){ const i = F.findIndex(f => !f.src.trim()); if (i >= 0) F[i] = {src, on: true}; else { if (F.length >= 6) F.shift(); F.push({src, on: true}); } compile(); list(); save(); marks = []; draw(); },
  refresh(){ compile(); markErr(); size(); hint3(); if (on3){ build3(); if (!raf3) raf3 = requestAnimationFrame(loop3); } },
  set3
};
})();
