/* Moving charge on the circuit drawing. Each line of the circuit carries a row of charges that move with the current in it;
   a tap on a switch opens or closes it and the circuit answers in slowed time. Engine: elecflow.js */
(function(){
'use strict';
const {$, esc} = EC, X = EC.esolve, NS = 'http://www.w3.org/2000/svg', GAP = 24, TOP = 78, calm = matchMedia('(prefers-reduced-motion: reduce)');
EC.elecAnim = function({svg, box, layer, over, active, get, mode}){
  let on = EC.store.get('elec.flow', !calm.matches), dir = EC.store.get('elec.dir', 'e'), G = null, R = null, t = 0, done = false, raf = 0, last = 0, L = [], tmr = 0, key = '', live = new Map(), ic = null, glow = [], plates = [], meters = [], wait = 0;
  const bar = document.createElement('div'); bar.className = 'eflc'; bar.innerHTML = `<span class="eflt" id="eflt" role="status" aria-live="off"></span><button class="btn sm" id="eflon"></button><button class="btn sm" id="efldir" title="Electrons move from − to +. Current is counted the other way."></button>`; box.append(bar); const clock = bar.querySelector('#eflt'), b1 = bar.querySelector('#eflon'), b2 = bar.querySelector('#efldir');
  const label = () => { b1.textContent = on ? 'Stop flow' : 'Show flow'; b1.setAttribute('aria-pressed', on); b2.textContent = dir === 'e' ? 'Electrons' : 'Current'; b2.setAttribute('aria-label', dir === 'e' ? 'Shown: electrons. Change to current' : 'Shown: current. Change to electrons'); b2.hidden = !on; layer.setAttribute('class', dir === 'e' ? 'efl el' : 'efl cu'); layer.style.display = over.style.display = on ? '' : 'none'; if (!on) clock.textContent = ''; };
  const fixed = () => ['transient', 'sim'].includes(mode().m), closed = p => live.has(p.id) ? live.get(p.id) : !!p.closed, moves = p => mode().waves && X.parseVal(p.fq) > 0;
  const frame = () => { const n = R.frames.length - 1; return Math.min(n, Math.max(0, R.T ? t / R.T * n : 0)); }, seconds = () => R.every ? 5 : 7; // two periods in 5 s, a transient in 7 s
  const mix = (A, B, q, k) => { const a = A.get(k) || 0; return a + ((B.get(k) || 0) - a) * q; };
  function shape(){ // the lines, and what lights up or fills
    const D = get(); G = X.flowGeo(D, {closed, blown: R ? R.blown : null}); layer.innerHTML = ''; over.innerHTML = ''; L = G.chains.filter(c => c.len > 3).map(c => { const n = Math.max(1, Math.round(c.len / GAP)), s = c.len / n, d = c.pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(''), el = ['h', 'd'].map(k => { const e = document.createElementNS(NS, 'path'); e.setAttribute('class', k); e.setAttribute('d', d); e.setAttribute('stroke-dasharray', `.01 ${(s - .01).toFixed(3)}`); layer.append(e); return e; }); return {c, s, ph: (c.pts[0].x * 7 + c.pts[0].y * 3) % 10 / 10, el, was: null}; });
    glow = []; plates = []; meters = []; const put = (tag, at, cls) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.setAttribute('class', cls); over.append(e); return e; };
    D.parts.forEach(p => { const lk = p.look || '';
      if ((p.t === 'R' && ['lamp', 'heat'].includes(lk)) || (p.t === 'D' && ['led', 'laser'].includes(p.dk))) glow.push([p.id, put('circle', {cx: p.x, cy: p.y, r: 46}, 'glow'), p.t === 'D']);
      if (p.t === 'R' && lk === 'motor') glow.push([p.id, put('path', {d: `M${p.x} ${p.y - 23}a23 23 0 0 1 20 34M${p.x} ${p.y + 23}a23 23 0 0 1 -20 -34`}, 'spin'), 'm', p]);
      if (p.t === 'C') plates.push([p.id, [[-1, -15], [1, 17]].map(([side, dy]) => [-15, 15].map(dx => { const [a, b] = X.rot(dx, dy, p.rot || 0); return [side, put('text', {x: p.x + a, y: p.y + b + 4, 'text-anchor': 'middle'}, 'plate')]; })).flat()]); });
    paint(0); }
  function paint(dt){ if (!G) return false; let any = false; const f = R ? frame() : 0, i = Math.floor(f), q = f - i, A = R && R.frames[i], B = R && R.frames[Math.min(i + 1, R.frames.length - 1)], pk = R ? R.peak : 0, low = done && !R.steady ? .015 : 1e-4;
    L.forEach(l => { let c = 0; if (A) l.c.mix.forEach(([k, w]) => { c += w * mix(A, B, q, k); }); const a = pk ? Math.abs(c) / pk : 0, v = a < low ? 0 : Math.sign(c) * TOP * Math.pow(Math.min(1, a), .6) * (dir === 'e' ? -1 : 1), st = v ? 'mv' : 'no';
      if (v){ any = true; l.ph = (l.ph + v * dt / l.s) % 1; } if (v || l.was !== st || !dt){ const o = (-((l.ph + 1) % 1) * l.s).toFixed(2); l.el.forEach(e => e.setAttribute('stroke-dashoffset', o)); } if (l.was !== st){ l.was = st; l.el[0].setAttribute('class', 'h ' + st); l.el[1].setAttribute('class', 'd ' + st); } });
    if (A){ const U = R.volts[i], W = R.volts[Math.min(i + 1, R.volts.length - 1)]; glow.forEach(g => { const c = mix(A, B, q, g[0] + '|x'), a = pk ? Math.min(1, Math.abs(c) / pk) : 0; if (g[2] === 'm'){ g[4] = ((g[4] || 0) + Math.sign(c) * Math.sqrt(a) * 240 * dt) % 360; g[1].setAttribute('transform', `rotate(${g[4].toFixed(1)} ${g[3].x} ${g[3].y})`); g[1].style.opacity = a > 1e-3 ? .9 : .25; } else g[1].style.opacity = g[2] && c < 0 ? 0 : a < 1e-3 ? 0 : (.2 + .8 * Math.sqrt(a)).toFixed(2); });
      plates.forEach(([id, T]) => { const u = mix(U, W, q, id), a = R.vmax ? Math.abs(u) / R.vmax : 0; T.forEach(([side, e]) => { const s = a < .02 ? '' : (u > 0) === (side < 0) ? '+' : '−'; if (e.textContent !== s) e.textContent = s; e.style.opacity = Math.min(1, .25 + a).toFixed(2); }); });
      if (!R.steady) svg.querySelectorAll('.emtr[data-m]').forEach(e => { const id = +e.dataset.m, V = e.dataset.u === 'V', x = V ? mix(U, W, q, id) : mix(A, B, q, id + '|x'); e.textContent = X.unit(Math.abs(x) < (V ? R.vmax : pk) * 1e-3 ? 0 : x, e.dataset.u, 3); }); }
    return any; }
  function tick(now){ raf = 0; if (!on || !active() || document.hidden || !R) return; const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (!R.steady && !done){ t += dt * R.T / seconds(); if (t >= R.T){ if (R.every) next(); else { t = R.T; done = true; } } clock.textContent = done ? 'settled' : 't = ' + X.unit(+(t + base).toPrecision(3), 's', 3); }
    const any = paint(dt); if (any || (!R.steady && !done)) wake(); else last = 0; }
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  let base = 0;
  function next(){ base += R.T; if (base > 1e4 * R.T) base = 0; t -= R.T; const T = Date.now(), a = R.at(0), z = R.end, same = [...z].every(([id, v]) => Math.abs(v - a.get(id)) < .01 * Math.max(1e-9, Math.abs(v), Math.abs(a.get(id)))); if (same || R.slow) return; const r = X.flowRun(get(), {...mode(), closed: p => moves(p) ? !!p.closed : closed(p), ic: z}); if (r){ r.slow = Date.now() - T > 60; r.peak = Math.max(r.peak, R.peak * .5); R = r; } }
  function run(){ base = t = 0; done = false; clock.textContent = ''; const D = get(); let r = null; if (D.parts.length) r = X.flowRun(D, {...mode(), closed, ic}); if (!r && ic) r = X.flowRun(D, {...mode(), closed}); R = r; if (R && R.steady) clock.textContent = ''; shape(); last = 0; wake(); }
  // keep the charge on the capacitors when only a switch changed; start again when the drawing changed
  function update(){ const D = get(), m = mode(), k = JSON.stringify([D.parts.map(p => ({...p, closed: fixed() ? p.closed : 0, lab: 0})), D.wires, m]); if (k !== key){ key = k; live = new Map(); ic = null; } else if (R && !wait) { shape(); wake(); return; } wait = 0; clearTimeout(tmr); if (!on){ R = null; layer.innerHTML = over.innerHTML = ''; return; } G = null; layer.innerHTML = over.innerHTML = ''; tmr = setTimeout(run, 60); }
  b1.addEventListener('click', () => { on = !on; EC.store.set('elec.flow', on); label(); if (on){ key = ''; update(); } else { cancelAnimationFrame(raf); raf = 0; } });
  b2.addEventListener('click', () => { dir = dir === 'e' ? 'c' : 'e'; EC.store.set('elec.dir', dir); label(); wake(); }); label();
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  return {update, closed, isLive: p => live.has(p.id), wake, state: () => ({R, t, done, L, on, dir}),
    // a switch was tapped: in Transient and Time simulation only the picture changes, elsewhere the drawing itself
    toggle(p){ const was = closed(p), now = R && R.frames.length > 2 ? R.at(Math.round(frame())) : R ? R.end : null; live.set(p.id, !was); ic = now; wait = 1; if (!fixed()) p.closed = !was; return !was; }};
};
})();
