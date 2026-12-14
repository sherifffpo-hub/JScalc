/* Space layer: the 3D starfield behind every app (three.js) and the "ignite" effect
   (a quick flash of light + a soft chime) used when something is placed in space.
   EC.fx.ignite(el, {sound}) flashes an element; sound plays only when asked (placing),
   never when the same thing is selected again. */
(function(){
'use strict';
const EC = window.EC = window.EC || {};
const store = {get: (k, d) => { try{ const v = localStorage.getItem('ec.' + k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } }, set: (k, v) => { try{ localStorage.setItem('ec.' + k, JSON.stringify(v)); }catch(e){} }};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- sound: a short bright chime, made with Web Audio ---------- */
let ac = null, muted = store.get('mute', false);
function audio(){
  if (!ac){ const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function chime(pitch = 1){
  if (muted) return;
  const a = audio(); if (!a) return;
  const t = a.currentTime, out = a.createGain(); out.gain.value = .16; out.connect(a.destination);
  // two bell partials gliding slightly upward + a faint airy sparkle
  [[880, .55, .5], [1318.5, .32, .38], [2637, .1, .22]].forEach(([f, g, d]) => {
    const o = a.createOscillator(), v = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * pitch * .985, t); o.frequency.exponentialRampToValueAtTime(f * pitch, t + .06);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(v); v.connect(out); o.start(t); o.stop(t + d + .05);
  });
}

/* ---------- flash ---------- */
const glowing = new Map(); // key -> end time, so re-rendered SVG can keep the animation running
function ignite(el, opt = {}){
  if (opt.sound) chime(opt.pitch || 1);
  if (opt.key != null) glowing.set(opt.key, performance.now() + 700);
  if (!el) return;
  el.classList.remove('ignite'); void el.getBBox?.(); void el.offsetWidth;
  el.classList.add('ignite');
  clearTimeout(el._ig); el._ig = setTimeout(() => el.classList.remove('ignite'), 720);
  if (opt.burst !== false && el.ownerSVGElement) burst(el);
}
// an expanding ring of light around an SVG element
function burst(el){
  try{
    const b = el.getBBox(), svg = el.ownerSVGElement, ns = 'http://www.w3.org/2000/svg';
    const c = document.createElementNS(ns, 'circle'), r = Math.max(b.width, b.height) / 2 + 6;
    c.setAttribute('cx', b.x + b.width / 2); c.setAttribute('cy', b.y + b.height / 2); c.setAttribute('r', r);
    c.setAttribute('class', 'fxring'); c.style.setProperty('--r0', r);
    (svg.querySelector('.fxlayer') || svg).appendChild(c);
    setTimeout(() => c.remove(), 650);
  }catch(e){}
}
// how far into a running flash this key is (for elements rebuilt by innerHTML)
function phase(key){ const end = glowing.get(key); if (!end) return null; const left = end - performance.now(); if (left <= 0){ glowing.delete(key); return null; } return 700 - left; }
const glowAttr = key => { const p = phase(key); return p == null ? '' : ` ignite" style="animation-delay:-${p | 0}ms`; };

/* ---------- palette: press a component and it comes with the pointer at once; let go on the canvas to place it ----------
   o = {target: element to drop on, skip(t): tools that are tap-only, move(t, e, inside), drop(t, e), cancel()} */
function palette(bar, o){
  const fly = document.createElement('div'); fly.className = 'palfly'; fly.hidden = true; document.body.appendChild(fly);
  let d = null;
  const inside = e => { const r = o.target.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
  const at = e => { fly.style.left = e.clientX + 'px'; fly.style.top = e.clientY + 'px'; };
  bar.addEventListener('contextmenu', e => { if (e.target.closest('.pal')) e.preventDefault(); });
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('.pal'); if (!b || e.button > 0 || (o.skip && o.skip(b.dataset.t))) return;
    // phone: the bar scrolls sideways under the finger; a part starts to fly only when it is pulled down (or up) out of the bar
    const swipe = e.pointerType !== 'mouse' && bar.scrollWidth > bar.clientWidth + 2;
    d = {t: b.dataset.t, id: e.pointerId, sx: e.clientX, sy: e.clientY, on: false, wait: swipe, b};
    if (swipe) return;
    e.preventDefault(); try{ b.setPointerCapture(e.pointerId); }catch(err){}
    fly.innerHTML = b.innerHTML; at(e); fly.hidden = false; fly.classList.remove('over');
  });
  document.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    if (d.wait){
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy; if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) < Math.abs(dx) * 1.2){ d = null; return; } // sideways: the browser scrolls the bar
      d.wait = false; try{ d.b.setPointerCapture(e.pointerId); }catch(err){}
      fly.innerHTML = d.b.innerHTML; fly.hidden = false; fly.classList.remove('over');
    }
    at(e);
    if (!d.on && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.on = true;
    if (d.on){ const ins = inside(e); fly.classList.toggle('over', ins); o.move && o.move(d.t, e, ins); }
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const dd = d; d = null; fly.hidden = true;
    if (!dd.on || dd.wait) return; // a plain tap: the bar's click handler arms the tool
    bar._noClick = Date.now();
    if (e.type === 'pointerup' && inside(e)) o.drop(dd.t, e); else o.cancel && o.cancel();
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
}
const clickOk = bar => Date.now() - (bar._noClick || 0) > 450;

/* ---------- phone: an arrow bar between the drawing and the results. Tap it to show / hide the results;
   while they are shown, drag it up or down to share the screen. ---------- */
function split(wrap, top, key, label){
  const h = document.createElement('div'); h.className = 'split'; h.setAttribute('role', 'button'); h.tabIndex = 0;
  top.after(h);
  const set = f => { f = Math.min(Math.max(f, .2), .85); wrap.style.setProperty('--split', (f * 100).toFixed(1) + '%'); return f; };
  let f = set(store.get('split.' + key, .5)), open = store.get('split.open.' + key, false), d = null;
  const show = () => {
    wrap.classList.toggle('shut', !open); h.setAttribute('aria-expanded', open);
    h.innerHTML = `<svg viewBox="0 0 24 24" class="sparr"><path d="${open ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg><span>${open ? 'Hide ' + label : 'Show ' + label}</span>${open ? '<i title="Drag to resize"></i>' : ''}`;
    store.set('split.open.' + key, open); window.dispatchEvent(new Event('resize'));
  };
  show();
  h.addEventListener('pointerdown', e => { e.preventDefault(); d = {y: e.clientY, f, moved: false}; try{ h.setPointerCapture(e.pointerId); }catch(err){} h.classList.add('on'); });
  h.addEventListener('pointermove', e => { if (!d || !open) return; if (Math.abs(e.clientY - d.y) > 6) d.moved = true; if (!d.moved) return; const r = wrap.getBoundingClientRect(); f = set(d.f + (e.clientY - d.y) / r.height); });
  const end = e => { if (!d) return; const moved = d.moved; d = null; h.classList.remove('on');
    if (moved){ store.set('split.' + key, f); window.dispatchEvent(new Event('resize')); }
    else if (e.type === 'pointerup'){ open = !open; show(); } };
  h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open = !open; show(); } });
  return {open: () => { if (!open){ open = true; show(); } }};
}
EC.fx = {split, chime, ignite, burst, phase, glowAttr, palette, clickOk, get muted(){ return muted; }, set muted(v){ muted = !!v; store.set('mute', muted); }};

/* ---------- starfield ---------- */
function stars(){
  const T = window.THREE, cv = document.getElementById('space');
  if (!T || !cv) return;
  let R;
  try{ R = new T.WebGLRenderer({canvas: cv, antialias: false, alpha: false, powerPreference: 'low-power'}); }catch(e){ return; }
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); R.setClearColor(0x000000, 1);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .1, 4000);
  cam.position.set(0, 0, 0);
  // round, soft star sprite
  const sp = document.createElement('canvas'); sp.width = sp.height = 64;
  const sx = sp.getContext('2d'), gr = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.85)'); gr.addColorStop(.45, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(sp);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function layer(n, rMin, rMax, size, tint, op){
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++){
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = rMin + (rMax - rMin) * Math.cbrt(rnd()), s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th); pos[i * 3 + 1] = r * u * .75; pos[i * 3 + 2] = r * s * Math.sin(th);
      const warm = tint && rnd() < tint, b = .45 + rnd() * .55;
      col[i * 3] = b * (warm ? 1 : .92); col[i * 3 + 1] = b * (warm ? .42 : .95); col[i * 3 + 2] = b * (warm ? .25 : 1);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const m = new T.PointsMaterial({size, map: tex, vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true});
    const p = new T.Points(g, m); scene.add(p); return p;
  }
  const far = layer(5200, 700, 1800, 7.5, .03, 1), near = layer(900, 120, 650, 5.2, .06, 1), dust = layer(1600, 60, 400, 1.6, .0, .45);
  // a faint galactic band
  const band = (() => {
    const n = 4200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++){
      const th = rnd() * Math.PI * 2, r = 900 + (rnd() - .5) * 500, h = (rnd() + rnd() + rnd() - 1.5) * 90;
      pos[i * 3] = r * Math.cos(th); pos[i * 3 + 1] = h + Math.sin(th * 2) * 60; pos[i * 3 + 2] = r * Math.sin(th);
      const b = .25 + rnd() * .35; col[i * 3] = b; col[i * 3 + 1] = b * .96; col[i * 3 + 2] = b * 1.05;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const p = new T.Points(g, new T.PointsMaterial({size: 6, map: tex, vertexColors: true, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending}));
    p.rotation.z = .45; p.rotation.x = .25; scene.add(p); return p;
  })();
  let W = 0, H = 0, mx = 0, my = 0, tx = 0, ty = 0, last = 0, flash = 0;
  function size(){ W = innerWidth; H = innerHeight; R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
  addEventListener('resize', size); size();
  addEventListener('pointermove', e => { tx = (e.clientX / W - .5); ty = (e.clientY / H - .5); }, {passive: true});
  EC.fx.pulse = () => { flash = 1; };
  // day: a pale sky with ink-speck stars (normal blending, darkened); night: glowing stars on black
  const mats = [far, near, dust, band].map(p => ({m: p.material, op: p.material.opacity}));
  EC.fx.theme = t => {
    const day = t === 'light';
    R.setClearColor(day ? 0xf3f2ed : 0x000000, 1);
    mats.forEach(({m, op}) => { m.blending = day ? T.NormalBlending : T.AdditiveBlending; m.color.set(day ? 0x2b3140 : 0xffffff); m.opacity = day ? op * .55 : op; m.needsUpdate = true; });
    if (reduce) R.render(scene, cam);
  };
  EC.fx.theme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  function frame(t){
    if (!document.hidden && t - last > 32){ // ~30 fps is plenty for a backdrop
      const dt = Math.min(t - last, 100) / 1000; last = t;
      mx += (tx - mx) * .04; my += (ty - my) * .04;
      far.rotation.y += dt * .004; near.rotation.y += dt * .009; dust.rotation.y += dt * .016; band.rotation.y += dt * .003;
      cam.rotation.y = -mx * .12; cam.rotation.x = -my * .08;
      if (flash > 0){ flash = Math.max(0, flash - dt * 3); }
      near.material.opacity = .95 + flash * .05; near.material.size = 5.2 + flash * 2.5;
      R.render(scene, cam);
    }
    if (!reduce) requestAnimationFrame(frame);
  }
  if (reduce){ R.render(scene, cam); addEventListener('resize', () => R.render(scene, cam)); }
  else requestAnimationFrame(frame);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', stars); else stars();
})();
