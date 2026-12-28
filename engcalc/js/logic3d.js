/* Logic → 3D: shows the circuit drawn in the Logic screen as a 3D board (gates, switches, LEDs, wires that light up when 1),
   and turns it into an Arduino sketch with switches and LEDs that runs in the Arduino simulator. */
(function(){
'use strict';
const {$, esc} = EC;
const host = $('#v-circuit'); if (!host) return;
const VER = '?' + ((document.querySelector('script[src*="logic3d.js"]') || {src: ''}).src.split('?')[1] || '');
let T = null, renderer, scene, camera, root, ray, raf = 0, open = false, dirty = true;
const cam = {yaw: -.55, pitch: .95, dist: 600, tx: 0, tz: 0};
let partM = new Map(), wireM = [], hits = [];

const box = document.createElement('div');
box.className = 'l3d'; box.hidden = true;
box.innerHTML = `<div class="l3bar"><b>Logic circuit in 3D</b><span class="l3hint">Click a switch to flip it · drag to turn · wheel or pinch to zoom · right-drag to move</span>
 <button class="btn sm" id="l3fit">Fit</button><button class="btn sm" id="l3bb" title="Put this circuit on a breadboard as 74HC chips, with a step-by-step wiring guide">Build on breadboard</button><button class="btn sm" id="l3ino" title="Make an Arduino sketch from this circuit and run it in the simulator">Build on Arduino</button><button class="btn sm" id="l3x" aria-label="Close the 3D view">Close</button></div>
 <div class="l3stage" id="l3stage"><div class="sload">Loading 3D…</div></div>`;
host.appendChild(box);
const stage = box.querySelector('#l3stage');

function load(){
  if (window.THREE3) return Promise.resolve();
  return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'vendor/three-sim.min.js' + VER; s.onload = ok; s.onerror = () => bad(new Error('Could not load 3D')); document.head.appendChild(s); });
}
const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({color, roughness: .55, metalness: .05}, o || {}));
function text(str, h, fg, bg){
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 48;
  g.font = `700 ${fs}px system-ui, sans-serif`; c.width = Math.ceil(g.measureText(str).width) + 20; c.height = fs + 14;
  g.font = `700 ${fs}px system-ui, sans-serif`;
  if (bg){ g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = fg || '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(str, c.width / 2, c.height / 2 + 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(h * c.width / c.height, h), new T.MeshBasicMaterial({map: t, transparent: true, depthWrite: false}));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 2; return m;
}

let gt = null;
function glowTex(){
  if (gt) return gt;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (gt = new T.CanvasTexture(c));
}
function init(){
  T = window.THREE3;
  try { renderer = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true}); } catch (e){ stage.innerHTML = '<div class="sload">This browser cannot show 3D (WebGL is off).</div>'; return false; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  stage.innerHTML = ''; stage.appendChild(renderer.domElement);
  scene = new T.Scene(); scene.background = new T.Color(0x0b1220);
  camera = new T.PerspectiveCamera(40, 1, 1, 20000); ray = new T.Raycaster();
  scene.add(new T.HemisphereLight(0xdfe9ff, 0x223040, 1.5));
  const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(-300, 700, 400); d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
  Object.assign(d.shadow.camera, {left: -900, right: 900, top: 900, bottom: -900, far: 3000}); scene.add(d); scene.userData.sun = d;
  bind(); return true;
}
function resize(){
  if (!renderer) return;
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
}
function place(){
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  camera.position.set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist);
  camera.lookAt(cam.tx, 0, cam.tz); dirty = true;
}

/* ---------- build the board from the Logic drawing ---------- */
function gateShape(t){
  // the same outlines the Logic screen draws, in its own units (y down becomes −y)
  const s = new T.Shape();
  if (t === 'NOT'){ s.moveTo(14, -4); s.lineTo(62, -20); s.lineTo(14, -36); s.closePath(); return s; }
  if (/AND/.test(t)){ s.moveTo(12, -5); s.lineTo(38, -5); s.absarc(38, -30, 25, Math.PI / 2, -Math.PI / 2, true); s.lineTo(12, -55); s.closePath(); return s; }
  const b = /XOR|XNOR/.test(t) ? 6 : 0;
  s.moveTo(10 + b, -5); s.quadraticCurveTo(48, -5, 64, -30); s.quadraticCurveTo(48, -55, 10 + b, -55); s.quadraticCurveTo(24 + b, -30, 10 + b, -5);
  return s;
}
const GCOL = {AND: 0x1e88e5, NAND: 0x1565c0, OR: 0x43a047, NOR: 0x2e7d32, XOR: 0x8e24aa, XNOR: 0x6a1b9a, NOT: 0xef6c00};
function tubeAlong(pts, r, m){
  const g = new T.Group(), up = new T.Vector3(0, 1, 0);
  for (let i = 1; i < pts.length; i++){
    const a = pts[i - 1], b = pts[i], len = a.distanceTo(b); if (len < .01) continue;
    const c = new T.Mesh(new T.CylinderGeometry(r, r, len, 10), m);
    c.position.copy(a).add(b).multiplyScalar(.5);
    c.quaternion.setFromUnitVectors(up, new T.Vector3().subVectors(b, a).normalize()); g.add(c);
  }
  for (const p of pts){ const s = new T.Mesh(new T.SphereGeometry(r, 10, 8), m); s.position.copy(p); g.add(s); }
  g.traverse(o => { o.castShadow = true; });
  return g;
}
/* a drawing whose blocks became many gates is laid out again: inputs on the left, then one column for each gate level */
function spread(C){
  if (!C.made) return C;
  const src = {}, lev = {}, TY = EC.circuit.TYPES; C.wires.forEach(w => { (src[w.b] = src[w.b] || []).push(w.a); });
  const by = {}; C.parts.forEach(p => { by[p.id] = p; });
  const L = (id, seen) => { if (id in lev) return lev[id]; const p = by[id]; if (!p || p.t === 'IN' || seen.includes(id)) return 0; const v = 1 + Math.max(0, ...(src[id] || []).map(a => by[a] && by[a].t === 'FF' && p.t !== 'OUT' ? 0 : L(a, seen.concat(id)))); return (lev[id] = v); };
  C.parts.forEach(p => { lev[p.id] = p.t === 'IN' ? 0 : L(p.id, []); });
  const last = Math.max(...C.parts.map(p => lev[p.id])) + 0, cols = [];
  C.parts.forEach(p => { const c = p.t === 'OUT' ? last : lev[p.id]; (cols[c] = cols[c] || []).push(p); });
  const H = q => TY[q.t].h + 36, tall = Math.max(...cols.filter(Boolean).map(c => c.reduce((s, q) => s + H(q), 0))), pos = {};
  cols.forEach((c, i) => { if (!c) return; let y = (tall - c.reduce((s, q) => s + H(q), 0)) / 2; c.sort((a, b) => a.y - b.y || a.x - b.x).forEach(q => { pos[q.id] = {x: i * 170, y: Math.round(y / 10) * 10}; y += H(q); }); });
  return Object.assign({}, C, {parts: C.parts.map(p => Object.assign({}, p, pos[p.id]))});
}
function build(){
  if (root){ scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
  root = new T.Group(); scene.add(root); partM = new Map(); wireM = []; hits = [];
  const L = EC.circuit, C = spread(L.flat()), TY = L.TYPES;
  if (!C.parts.length){ root.add(text('Draw a circuit in the Logic screen first', 20, '#cfd8dc')); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  C.parts.forEach(p => { x0 = Math.min(x0, p.x - 40); y0 = Math.min(y0, p.y - 30); x1 = Math.max(x1, p.x + TY[p.t].w + 60); y1 = Math.max(y1, p.y + TY[p.t].h + 50); });
  // a circuit board under everything, with a light grid like the Logic sheet
  const W = x1 - x0, D = y1 - y0;
  const pcb = new T.Mesh(new T.BoxGeometry(W, 6, D), mat(0x0f5132, {roughness: .7}));
  pcb.position.set(x0 + W / 2, -3, y0 + D / 2); pcb.receiveShadow = true; root.add(pcb);
  const gv = [];
  for (let x = Math.ceil(x0 / 20) * 20; x <= x1; x += 20) gv.push(x, .05, y0, x, .05, y1);
  for (let y = Math.ceil(y0 / 20) * 20; y <= y1; y += 20) gv.push(x0, .05, y, x1, .05, y);
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gv, 3));
  root.add(new T.LineSegments(gg, new T.LineBasicMaterial({color: 0x2f8a62, transparent: true, opacity: .45})));
  const base = new T.Mesh(new T.BoxGeometry(W + 40, 4, D + 40), mat(0x111820)); base.position.set(x0 + W / 2, -8, y0 + D / 2); root.add(base);
  const V = L.sim(), metal = mat(0xd5d9de, {metalness: .85, roughness: .3});
  for (const p of C.parts){
    const g = new T.Group(); g.position.set(p.x, 0, p.y); root.add(g);
    const Tp = TY[p.t], rec = {g, t: p.t};
    if (p.t === 'IN'){
      const body = new T.Mesh(new T.BoxGeometry(46, 12, 36), mat(0x263238)); body.position.set(25, 6, 20); body.castShadow = true; g.add(body);
      const slot = new T.Mesh(new T.BoxGeometry(30, 1, 10), mat(0x050505)); slot.position.set(25, 12.4, 20); g.add(slot);
      const lever = new T.Mesh(new T.BoxGeometry(12, 10, 9), mat(0xffffff)); lever.position.set(25, 16, 20); lever.castShadow = true; g.add(lever);
      const out = new T.Mesh(new T.BoxGeometry(12, 2, 3), metal); out.position.set(54, 3, 20); g.add(out);
      const name = text(p.lab || 'IN', 18, '#e3f2fd'); name.position.set(-18, 1, 20); g.add(name);
      rec.lever = lever; rec.val = null;
      [body, lever, slot].forEach(m => { m.userData.part = p.id; hits.push(m); });
    } else if (p.t === 'OUT'){
      const holder = new T.Mesh(new T.CylinderGeometry(16, 16, 6, 32), mat(0x263238)); holder.position.set(22, 3, 20); g.add(holder);
      const dm = new T.MeshStandardMaterial({color: 0x4a1111, emissive: 0xff3b30, emissiveIntensity: 0, roughness: .25, transparent: true, opacity: .92});
      const dome = new T.Mesh(new T.SphereGeometry(13, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), dm); dome.position.set(22, 6, 20); dome.castShadow = true; g.add(dome);
      const light = new T.Sprite(new T.SpriteMaterial({map: glowTex(), color: 0xff4a3a, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0})); light.scale.set(70, 70, 1); light.position.set(22, 14, 20); g.add(light);
      const leg = new T.Mesh(new T.BoxGeometry(8, 2, 3), metal); leg.position.set(4, 3, 20); g.add(leg);
      const name = text(p.lab || 'OUT', 18, '#ffe0b2'); name.position.set(58, 1, 20); g.add(name);
      rec.dome = dm; rec.light = light;
    } else if (p.t === 'FF'){
      const gm = mat(0x00796b, {roughness: .4}), body = new T.Mesh(new T.BoxGeometry(Tp.w - 24, 16, Tp.h - 12), gm); body.position.set(Tp.w / 2, 8, Tp.h / 2); body.castShadow = true; g.add(body);
      const top = text('D FF', 14, '#ffffff'); top.position.set(Tp.w / 2, 16.4, 20); g.add(top);
      const sp = L.spec(p);
      sp.ins.forEach((nm, i) => { const lg = new T.Mesh(new T.BoxGeometry(14, 2, 3), metal); lg.position.set(7, 3, sp.ip[i]); g.add(lg); const t2 = text(nm, 9, '#b3e5fc'); t2.position.set(17 + nm.length * 3, 16.4, sp.ip[i]); g.add(t2); });
      const ol = new T.Mesh(new T.BoxGeometry(14, 2, 3), metal); ol.position.set(Tp.w - 7, 3, sp.op[0]); g.add(ol); const t3 = text('Q', 9, '#ffe082'); t3.position.set(Tp.w - 20, 16.4, sp.op[0]); g.add(t3);
      rec.body = gm;
    } else {
      const ext = new T.ExtrudeGeometry(gateShape(p.t), {depth: 14, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.2, bevelSegments: 2, curveSegments: 24});
      const gm = mat(GCOL[p.t] || 0x546e7a, {roughness: .4});
      const body = new T.Mesh(ext, gm); body.rotation.x = -Math.PI / 2; body.castShadow = true; g.add(body);
      if (/XOR|XNOR/.test(p.t)){
        const pts = []; for (let i = 0; i <= 16; i++){ const u = i / 16, a = (1 - u) * (1 - u), b2 = 2 * u * (1 - u), c = u * u; pts.push(new T.Vector3(a * 9 + b2 * 23 + c * 9, 7, a * 5 + b2 * 30 + c * 55)); }
        g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, 2, 8, false), gm));
      }
      const cy = Tp.h / 2, neg = /^N|XNOR/.test(p.t) || p.t === 'NOT';
      if (neg){ const bub = new T.Mesh(new T.TorusGeometry(4, 1.6, 10, 24), mat(0xeceff1)); bub.rotation.x = -Math.PI / 2; bub.position.set(p.t === 'NOT' ? 66 : 68, 7, cy); g.add(bub); }
      const top = text(p.t, 14, '#ffffff'); top.position.set(p.t === 'NOT' ? 32 : 34, 17.2, cy); g.add(top);
      // input and output legs, with the letters A / B and Y printed beside them
      const ins = Tp.ins === 1 ? [cy] : [20, 40];
      ins.forEach((yy, i) => { const lg = new T.Mesh(new T.BoxGeometry(18, 2, 3), metal); lg.position.set(9, 3, yy); g.add(lg); const t2 = text(Tp.ins === 1 ? 'A' : 'AB'[i], 6, '#b3e5fc'); t2.position.set(4, 4.2, yy - 6); g.add(t2); });
      const ox = neg ? 73 : 66, ol = new T.Mesh(new T.BoxGeometry(Tp.w - ox, 2, 3), metal); ol.position.set((ox + Tp.w) / 2, 3, cy); g.add(ol);
      const ty = text('Y', 6, '#ffe082'); ty.position.set(Tp.w - 4, 4.2, cy - 6); g.add(ty);
      rec.body = gm;
    }
    for (const q of L.pins(p)){ const pin = new T.Mesh(new T.CylinderGeometry(3.2, 3.2, 5, 16), mat(0xffd54f, {metalness: .7, roughness: .3})); pin.position.set(q.x - p.x, 2.5, q.y - p.y); g.add(pin); }
    partM.set(p.id, rec);
  }
  // wires follow the same right-angle paths as the drawing, each lifted a little so crossings stay apart
  C.wires.forEach((w, i) => {
    const pts2 = L.wpoints(w, C); if (!pts2 || pts2.length < 2) return;
    const h = 5 + (i % 6) * 1.6;
    const pts = [new T.Vector3(pts2[0][0], 3, pts2[0][1])].concat(pts2.map(([x, y]) => new T.Vector3(x, h, y)), [new T.Vector3(pts2[pts2.length - 1][0], 3, pts2[pts2.length - 1][1])]);
    const m = new T.MeshStandardMaterial({color: 0x546e7a, emissive: 0xffb300, emissiveIntensity: 0, roughness: .4, metalness: .3});
    root.add(tubeAlong(pts, 2.3, m)); wireM.push({m, a: w.a});
  });
  paintVals(V);
  const cx = x0 + W / 2, cz = y0 + D / 2; scene.userData.sun.target.position.set(cx, 0, cz); scene.userData.sun.position.set(cx - 300, 700, cz + 400); scene.add(scene.userData.sun.target);
  root.userData.bounds = {cx, cz, W, D};
}
function paintVals(V){
  V = V || EC.circuit.sim();
  for (const [id, r] of partM){
    const on = V[id] ? 1 : 0;
    if (r.t === 'IN'){ r.lever.position.x = on ? 33 : 17; r.lever.material.color.set(on ? 0x66ff99 : 0xeeeeee); r.lever.material.emissive = new T.Color(on ? 0x16a34a : 0); r.lever.material.emissiveIntensity = on ? .9 : 0; }
    else if (r.t === 'OUT'){ r.dome.emissiveIntensity = on ? 3.2 : 0; r.dome.color.set(on ? 0xff6b5e : 0x4a1111); r.light.material.opacity = on ? .85 : 0; }
    else { r.body.emissive = new T.Color(r.body.color.getHex()); r.body.emissiveIntensity = on ? .35 : 0; }
  }
  for (const w of wireM){ const on = V[w.a] ? 1 : 0; w.m.emissiveIntensity = on ? 1.6 : 0; w.m.color.set(on ? 0xffc940 : 0x546e7a); }
  dirty = true;
}
function fit(){
  const b = root && root.userData.bounds; if (!b) return;
  cam.tx = b.cx; cam.tz = b.cz; cam.dist = Math.max(b.W, b.D) * 1.0 + 80; place();
}

/* ---------- pointer: orbit, pan, zoom, click a switch ---------- */
function bind(){
  const el = renderer.domElement, ptrs = new Map(); let mode = null, last = null, start = null, moved = false, pinch = 0;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY}); moved = false; start = last = {x: e.clientX, y: e.clientY};
    if (ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); mode = 'pinch'; return; }
    mode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
  });
  el.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
    const dx = e.clientX - last.x, dy = e.clientY - last.y; last = {x: e.clientX, y: e.clientY};
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) moved = true;
    if (mode === 'pinch' && ptrs.size === 2){ const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.dist = Math.max(80, Math.min(8000, cam.dist * pinch / d)); pinch = d; place(); }
    else if (mode === 'orbit'){ cam.yaw -= dx * .006; cam.pitch = Math.max(.2, Math.min(1.53, cam.pitch + dy * .005)); place(); }
    else if (mode === 'pan'){ const k = cam.dist / 700; cam.tx -= (Math.cos(cam.yaw) * dx + Math.sin(cam.yaw) * dy) * k; cam.tz -= (-Math.sin(cam.yaw) * dx + Math.cos(cam.yaw) * dy) * k; place(); }
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (mode === 'orbit' && !moved){
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
      const h = ray.intersectObjects(hits, false)[0];
      if (h){ EC.circuit.toggle(h.object.userData.part); EC.fx.chime && EC.fx.chime(1.4); }
    }
    if (!ptrs.size) mode = null;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(80, Math.min(8000, cam.dist * Math.exp(e.deltaY * .0012))); place(); }, {passive: false});
  new ResizeObserver(resize).observe(stage);
}
function loop(){
  if (!open){ raf = 0; return; }
  raf = requestAnimationFrame(loop);
  if (dirty && renderer){ renderer.render(scene, camera); dirty = false; }
}
function show(){
  box.hidden = false; open = true;
  load().then(() => {
    if (!renderer && !init()) return;
    resize(); build(); fit();
    if (!raf) raf = requestAnimationFrame(loop);
  }).catch(err => { stage.innerHTML = `<div class="sload">${esc(err.message)}</div>`; });
}
function hide(){ box.hidden = true; open = false; }
box.querySelector('#l3x').onclick = hide;
box.querySelector('#l3fit').onclick = () => fit();
box.querySelector('#l3bb').onclick = () => { hide(); EC.bb2d ? EC.bb2d.open() : toBreadboard(); };
box.querySelector('#l3ino').onclick = () => { hide(); toArduino(); };
document.addEventListener('keydown', e => { if (open && e.key === 'Escape') hide(); });

/* ---------- Logic → Arduino sketch ---------- */
const BIN = {AND: (a, b) => `${a} && ${b}`, OR: (a, b) => `${a} || ${b}`, XOR: (a, b) => `${a} != ${b}`, NAND: (a, b) => `!(${a} && ${b})`, NOR: (a, b) => `!(${a} || ${b})`, XNOR: (a, b) => `${a} == ${b}`, NOT: a => `!${a}`};
function sketch(C){
  C = C || EC.circuit.flat('ff');
  const used = new Set(), ident = (s, d) => { let b = String(s || d).replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1') || d; if (/^(HIGH|LOW|INPUT|OUTPUT|A\d|D\d+)$/.test(b)) b = 'in' + b; let n = b, k = 2; while (used.has(n)) n = b + '_' + (k++); used.add(n); return n; };
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.y - b.y || a.x - b.x);
  const outs = C.parts.filter(p => p.t === 'OUT').sort((a, b) => a.y - b.y || a.x - b.x);
  const gates = C.parts.filter(p => p.t !== 'IN' && p.t !== 'OUT');
  const free = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  if (ins.length + outs.length > free.length) throw new Error(`The Arduino Uno has ${free.length} free pins; this circuit needs ${ins.length + outs.length}.`);
  const pin = {}, name = {};
  ins.forEach((p, i) => { pin[p.id] = free[i]; name[p.id] = ident(p.lab, 'IN' + (i + 1)); });
  outs.forEach((p, i) => { pin[p.id] = free[ins.length + i]; name[p.id] = ident(p.lab, 'OUT' + (i + 1)); });
  let gi = 1; gates.forEach(p => { name[p.id] = ident('g' + (gi++) + '_' + p.t, 'g'); });
  const src = {}; C.wires.forEach(w => { (src[w.b] = src[w.b] || [])[w.p] = w.a; });
  // gates in the order their inputs are ready (a loop in the drawing, like a latch, keeps last values)
  const order = [], state = {}; let loopy = false;
  const visit = id => { if (state[id] === 2) return; if (state[id] === 1){ loopy = true; return; } state[id] = 1; (src[id] || []).forEach(a => { if (a != null && gates.some(g => g.id === a)) visit(a); }); state[id] = 2; const g = gates.find(x => x.id === id); if (g) order.push(g); };
  gates.forEach(g => visit(g.id));
  const ref = id => id == null ? 'false' : name[id] || 'false';
  const memo = gates.some(EC.lseq.isMem), S3 = id => src[id] || [];
  const core = memo ? EC.lseq.cBody({ins: [], inIds: ins.map(p => p.id), outs: [], gates: gates.map(p => ({id: p.id, t: p.t, a: S3(p.id)[0], b: S3(p.id)[1], c: S3(p.id)[2], st: 0, note: p.note}))}, ref, '  ') : null;
  const pn = p => p >= 14 ? 'A' + (p - 14) : String(p);
  const L = [];
  L.push('// Made from the Logic screen: every input is a slide switch, every output an LED.');
  L.push('// Flip the switches on the bench (or in the Logic 3D view) and watch the LEDs.');
  ins.forEach(p => L.push(`const int PIN_${name[p.id]} = ${pn(pin[p.id])};   // input ${p.lab || ''}`));
  outs.forEach(p => L.push(`const int PIN_${name[p.id]} = ${pn(pin[p.id])};   // output ${p.lab || ''}`));
  if (core){ L.push('', '// what the circuit remembers'); core.decl.forEach(x => L.push(x)); }
  else if (loopy) gates.forEach(g => L.push(`bool ${name[g.id]} = false;`));
  L.push('');
  L.push('void setup() {');
  ins.forEach(p => L.push(`  pinMode(PIN_${name[p.id]}, INPUT);`));
  outs.forEach(p => L.push(`  pinMode(PIN_${name[p.id]}, OUTPUT);`));
  L.push('  Serial.begin(9600);');
  L.push(`  Serial.println("${ins.map(p => name[p.id]).join(' ')} | ${outs.map(p => name[p.id]).join(' ')}");`);
  L.push('}');
  L.push('');
  L.push('int last = -1;');
  L.push('void loop() {');
  ins.forEach(p => L.push(`  bool ${name[p.id]} = digitalRead(PIN_${name[p.id]});`));
  if (core) core.body.forEach(x => L.push(x));
  else order.forEach(g => { const s = src[g.id] || [], f = BIN[g.t]; L.push(`  ${loopy ? '' : 'bool '}${name[g.id]} = ${g.t === 'NOT' ? f(ref(s[0])) : f(ref(s[0]), ref(s[1]))};   // ${g.t}`); });
  outs.forEach(p => { const s = src[p.id] || []; L.push(`  digitalWrite(PIN_${name[p.id]}, ${ref(s[0])} ? HIGH : LOW);`); });
  const bits = ins.concat(outs);
  if (bits.length){
    L.push(`  int now = ${bits.map((p, i) => `(${p.t === 'IN' ? name[p.id] : ref((src[p.id] || [])[0])} << ${i})`).join(' | ') || 0};`);
    L.push('  if (now != last) {   // print a line of the truth table when something changes');
    L.push('    last = now;');
    L.push(`    Serial.print(${ins.map(p => `String(${name[p.id]} ? 1 : 0) + " "`).join(' + ') || '""'});`);
    L.push(`    Serial.print("| ");`);
    L.push(`    Serial.println(${outs.map(p => `String(${ref((src[p.id] || [])[0])} ? 1 : 0) + " "`).join(' + ') || '""'});`);
    L.push('  }');
  }
  L.push('  delay(10);');
  L.push('}');
  // the bench: switches on the breadboard's top rows, LEDs below them
  const parts = [];
  const spot = (i, z) => i < 6 ? [72 + i * 13, z] : [-70 + (i - 6) * 14, 80 + (z > 5 ? 16 : 0)];
  ins.forEach((p, i) => { const [x, z] = spot(i, -12); parts.push({t: 'switch', id: 'lg_in' + i, x, z, p: {pin: pin[p.id], on: p.v ? 1 : 0}}); });
  const col = ['red', 'green', 'yellow', 'blue', 'white', 'orange'];
  outs.forEach((p, i) => { const [x, z] = spot(i, 20); parts.push({t: 'led', id: 'lg_out' + i, x, z, p: {pin: pin[p.id], color: col[i % col.length]}}); });
  return {code: L.join('\n') + '\n', parts, pins: {ins: ins.map(p => [p.lab, pn(pin[p.id])]), outs: outs.map(p => [p.lab, pn(pin[p.id])])}};
}
function toArduino(){
  let r;
  try { r = sketch(); } catch (e){ EC.toast && EC.toast(e.message); return; }
  if (!r.parts.length){ EC.toast && EC.toast('Add inputs and outputs to the circuit first'); return; }
  EC.go('sim');
  setTimeout(() => { EC.sim.load(r.code, r.parts); EC.toast && EC.toast(`Here the Arduino does the logic (for real chips use → Chips on breadboard). Inputs ${r.pins.ins.map(x => x.join(' → ')).join(', ')} · outputs ${r.pins.outs.map(x => x.join(' → ')).join(', ')}`); }, 120);
}

/* ---------- the drawing as 74HC chips on a breadboard, with a step-by-step guide ---------- */
const {CHIPOF, PINNAMES, PER, GPINS, HOLDS} = EC.lseq;
const SIZES = [['half', 30], ['full', 63], ['long', 126]];
function breadboard(C){
  C = C || EC.circuit.flat();
  const ins = C.parts.filter(p => p.t === 'IN').sort((a, b) => a.y - b.y || a.x - b.x);
  const outs = C.parts.filter(p => p.t === 'OUT').sort((a, b) => a.y - b.y || a.x - b.x);
  const gates = C.parts.filter(p => p.t !== 'IN' && p.t !== 'OUT');
  if (!ins.length && !outs.length) throw new Error('Add inputs and outputs to the circuit first');
  const src = {}; C.wires.forEach(w => { (src[w.b] = src[w.b] || [])[w.p] = w.a; });
  const lab = (p, d) => String(p.lab || d);
  // every gate becomes one gate of a chip; an XNOR is an XOR and then a NOT
  const slots = [];   // {kind, gate, from:[signal ids], sig: signal id it drives}
  gates.forEach(g => {
    if (g.t === 'XNOR'){ slots.push({kind: 'XOR', g, from: [src[g.id] && src[g.id][0], src[g.id] && src[g.id][1]], sig: g.id + '~x'}); slots.push({kind: 'NOT', g, from: [g.id + '~x'], sig: g.id}); }
    else if (g.t === 'FF') slots.push({kind: 'FF', g, from: [0, 1, 2].map(k => (src[g.id] || [])[k]), sig: g.id});
    else slots.push({kind: g.t, g, from: g.t === 'NOT' ? [src[g.id] && src[g.id][0]] : [src[g.id] && src[g.id][0], src[g.id] && src[g.id][1]], sig: g.id});
  });
  const chips = [];
  for (const k of ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR', 'FF']){
    const ss = slots.filter(s => s.kind === k), per = PER(k);
    for (let i = 0; i < ss.length; i += per) chips.push({kind: k, chip: CHIPOF[k], gates: ss.slice(i, i + per)});
  }
  // columns from the left: switches, chips, then LEDs
  let col = 2;
  const sw = ins.map(p => { const c = col; col += 4; return {p, c}; });
  chips.forEach(ch => { ch.c = col; col += 9; });
  const led = outs.map(p => { const c = col; col += 7; return {p, c}; });
  const need = col + 1, size = (SIZES.find(s => s[1] >= need) || [null])[0];
  if (!size) throw new Error(`This circuit needs ${need} breadboard columns; the longest board here has 126. Try fewer gates.`);
  const N = SIZES.find(s => s[0] === size)[1];
  const railHas = c => ((c - 1) % 63) % 6 !== 5;
  // which strip each hole is on, the holes taken, and a free hole in a strip
  const occ = new Set();
  const take = id => { occ.add(id); return id; };
  const stripHole = (side, c) => { const rows = side === 'L' ? ['a', 'b', 'c', 'd', 'e'] : ['j', 'i', 'h', 'g', 'f']; const r = rows.find(r => !occ.has(r + c)); return r ? take(r + c) : null; };
  const railHole = (rail, c) => { for (let d = 0; d < N; d++) for (const q of [c + d, c - d]){ if (q < 1 || q > N || !railHas(q) || (N > 63 && (q > 63) !== (c > 63))) continue; if (!occ.has(rail + q)) return take(rail + q); } return null; };
  const H = id => `<b class="h">${id}</b>`;
  const parts = [], wires = [], steps = [];
  const step = (t, d) => { steps.push({t, d}); return steps.length - 1; };
  const wire = (a, b, c, st) => wires.push({a, b, c, step: st});
  const RED = 0xe53935, BLK = 0x212121, COLS = [0x1e88e5, 0x43a047, 0xfdd835, 0xfb8c00, 0x8e24aa, 0x00acc1, 0xf06292, 0x8d6e63, 0xffffff];
  // step 0: the MB102 power module feeds all four rails (no Arduino)
  const s0 = step('Power module on the rails', `Push the MB102 power module onto the left end of the board, its pins in both pairs of rails, both jumpers on <b>5V</b>. Every + rail (red line) is now 5 V and every − rail (blue line) is ground. No Arduino: the chips do the logic.`);

  // where each signal can be picked up: the strip it is on
  const at = {};     // signal id -> [{side, c, hole it sits in}]
  const sink = [];   // [{sig, side, c, what}]
  // chips
  chips.forEach((ch, i) => {
    const names = PINNAMES(ch.kind), c = ch.c;
    const hole = n => n <= 7 ? 'f' + (c + n - 1) : 'e' + (c + 14 - n);
    for (let n = 1; n <= 14; n++) occ.add(hole(n));
    ch.id = 'lb_ic' + i; ch.hole = hole; ch.pin = nm => names.indexOf(nm) + 1;
    const st = step(`Place chip ${i + 1}: ${ch.chip} (${ch.kind})`, `Push the ${ch.chip} across the middle channel, notch to the left: pin 1 in ${H(hole(1))}, pin 7 in ${H(hole(7))}, pin 8 in ${H(hole(8))}, pin 14 in ${H(hole(14))}. It holds ${HOLDS(ch.kind)}; ${ch.gates.length} ${ch.gates.length === 1 ? 'is' : 'are'} used here.`);
    parts.push({t: 'ic', id: ch.id, at: ['v', hole(14)], p: {chip: ch.chip}, step: st});
    ch.gates.forEach((g, j) => {
      const n = j + 1, GP = GPINS(ch.kind), y = ch.pin(n + GP.out), a = ch.pin(n + GP.in[0]), b = GP.in[1] ? ch.pin(n + GP.in[1]) : 0;
      const side = q => q <= 7 ? 'R' : 'L';
      (at[g.sig] = at[g.sig] || []).push({side: side(y), c: q2c(c, y), what: `${ch.chip} pin ${y} (${n}${GP.out})`});
      sink.push({sig: g.from[0], side: side(a), c: q2c(c, a), what: `${ch.chip} pin ${a} (${n}${GP.in[0]})`});
      if (b) sink.push({sig: g.from[1], side: side(b), c: q2c(c, b), what: `${ch.chip} pin ${b} (${n}${GP.in[1]})`});
      if (ch.kind === 'FF'){ // preset is never used and an unused clear must be 1
        const cl = ch.pin(n + 'CLR′'), pr = ch.pin(n + 'PRE′'); (ch.ties = ch.ties || []).push([pr, n + 'PRE′', side(pr), q2c(c, pr)]);
        if (g.from[2] != null) sink.push({sig: g.from[2], side: side(cl), c: q2c(c, cl), what: `${ch.chip} pin ${cl} (${n}CLR′)`}); else ch.ties.push([cl, n + 'CLR′', side(cl), q2c(c, cl)]);
      }
      g.pins = {y, a, b};
    });
  });
  // the chips' power
  if (chips.length){
    const st = step('Power the chips', '');
    const L = chips.map(ch => { const v = stripHole('L', ch.c), vr = railHole('tp', ch.c), g = stripHole('R', ch.c + 6), gr = railHole('bn', ch.c + 6); wire('bb:' + v, 'bb:' + vr, RED, st); wire('bb:' + g, 'bb:' + gr, BLK, st); return `${ch.chip}: pin 14 (VCC) ${H(v)} → ${H(vr)}, pin 7 (GND) ${H(g)} → ${H(gr)}` + (ch.ties || []).map(([n, nm, sd, cc]) => { const h = stripHole(sd, cc), rl = railHole(sd === 'L' ? 'tp' : 'bp', cc); wire('bb:' + h, 'bb:' + rl, RED, st); return `, pin ${n} (${nm}) to +5 V ${H(h)} → ${H(rl)}`; }).join(''); });
    steps[st].d = 'Every chip needs +5 V on pin 14 and ground on pin 7, or it does nothing.<ul>' + L.map(x => `<li>${x}</li>`).join('') + '</ul>';
  }
  // the switches: the middle leg is the signal, one side to +5 V and the other to ground
  sw.forEach(({p, c}, i) => {
    const st = step(`Input ${lab(p, 'IN' + (i + 1))}: a slide switch`, '');
    ['c' + c, 'c' + (c + 1), 'c' + (c + 2)].forEach(take);
    parts.push({t: 'switch', id: 'lb_in' + i, at: ['pin', 'c' + (c + 1)], p: {on: p.v ? 1 : 0}, step: st});
    const v = stripHole('L', c), vr = railHole('tp', c), g = stripHole('L', c + 2), gr = railHole('tn', c + 2);
    wire('bb:' + v, 'bb:' + vr, RED, st); wire('bb:' + g, 'bb:' + gr, BLK, st);
    steps[st].d = `Legs in ${H('c' + c)}, ${H('c' + (c + 1))}, ${H('c' + (c + 2))}. Wire ${H(v)} → ${H(vr)} (+5 V) and ${H(g)} → ${H(gr)} (ground). The middle leg, column ${c + 1}, is input <b>${lab(p, 'IN' + (i + 1))}</b>: 1 when the switch is on, 0 when it is off.`;
    (at[p.id] = at[p.id] || []).push({side: 'L', c: c + 1, what: `switch ${lab(p, 'IN' + (i + 1))}`});
  });
  // the LEDs: signal → 330 Ω → LED → ground
  const ledCol = ['red', 'green', 'yellow', 'blue', 'white', 'orange'];
  const ledSteps = led.map(({p, c}, i) => {
    const st = step(`Output ${lab(p, 'OUT' + (i + 1))}: an LED`, '');
    ['h' + c, 'h' + (c + 4), 'i' + (c + 4), 'i' + (c + 5)].forEach(take);
    parts.push({t: 'resistor', id: 'lb_r' + i, at: ['pin', 'h' + c], p: {ohm: 330}, step: st});
    parts.push({t: 'led', id: 'lb_out' + i, at: ['pin', 'i' + (c + 4)], p: {color: ledCol[i % ledCol.length]}, step: st});
    const g = stripHole('R', c + 5), gr = railHole('bn', c + 5);
    wire('bb:' + g, 'bb:' + gr, BLK, st);
    steps[st].d = `A 330 Ω resistor from ${H('h' + c)} to ${H('h' + (c + 4))}, the LED's long leg (+) in ${H('i' + (c + 4))} and its short leg in ${H('i' + (c + 5))}, then ${H(g)} → ${H(gr)} to ground. Column ${c} is where output <b>${lab(p, 'OUT' + (i + 1))}</b> comes in.`;
    sink.push({sig: (src[p.id] || [])[0], side: 'R', c, what: `LED ${lab(p, 'OUT' + (i + 1))}`, led: i});
    return st;
  });
  // signal wires, one step for each signal: a chain from where it is made to every place it goes
  const gnum = {}, gcnt = {}; gates.forEach(g => { gcnt[g.t] = (gcnt[g.t] || 0) + 1; gnum[g.id] = g.t + ' ' + gcnt[g.t]; });
  const nameOf = id => { const q = C.parts.find(x => x.id === id); if (q) return q.t === 'IN' ? lab(q, 'input') : gnum[q.id] + ' output'; return gnum[String(id).replace('~x', '')] + ' (its XOR half)'; };
  const order = [...ins.map(p => p.id), ...slots.map(s => s.sig)];
  let ci = 0; const unwired = [];
  order.forEach(sig => {
    const from = at[sig], to = sink.filter(k => k.sig === sig && k.sig != null);
    if (!from || !to.length) return;
    const st = step(`Wire signal ${nameOf(sig)}`, ''), col2 = COLS[ci++ % COLS.length];
    const pts = [from[0], ...to.sort((a, b) => a.c - b.c)], L = [];
    for (let k = 1; k < pts.length; k++){
      const a = stripHole(pts[k - 1].side, pts[k - 1].c), b = stripHole(pts[k].side, pts[k].c);
      if (!a || !b){ unwired.push(pts[k].what); continue; }
      wire('bb:' + a, 'bb:' + b, col2, st); L.push(`${H(a)} → ${H(b)} <span class="sgw">${pts[k].what}</span>`);
    }
    steps[st].d = `From ${from[0].what} (column ${from[0].c}):<ul>${L.map(x => `<li>${x}</li>`).join('')}</ul>` + (pts.length > 2 ? 'Each wire starts in the column the last one ended in, so the signal hops from one to the next.' : '');
  });
  sink.filter(k => k.sig == null).forEach(k => unwired.push(k.what));
  steps.push({t: 'Try it', d: `Flip the switches on the bench (click them) and watch the LEDs follow the truth table.${unwired.length ? ` <b>Not connected in the drawing:</b> ${unwired.join(', ')}; an open input reads as 0 here, but on a real chip it floats, so tie it to ground.` : ''} Press <b>Show all</b> to see every part at once.`});
  return {code: '// Built from the Logic screen with chips only: there is no Arduino on this bench.\nvoid setup() {\n}\n\nvoid loop() {\n}\n', parts, wires, bb: {size, wires: 'manual', split: false, mcu: false},
    guide: {title: 'Logic on a breadboard', steps, cur: 0, open: true}, chips: chips.map(c => c.chip), ledSteps};
}
const q2c = (c, n) => n <= 7 ? c + n - 1 : c + 14 - n;
function toBreadboard(){
  let r;
  try { r = breadboard(); } catch (e){ EC.toast && EC.toast(e.message); return; }
  EC.go('sim');
  setTimeout(() => { EC.sim.loadProject(r); EC.toast && EC.toast(`${r.chips.length} chip${r.chips.length === 1 ? '' : 's'} on a ${r.bb.size} breadboard · press Next to wire it step by step`); }, 120);
}

// screen position of a part (used by the tests to click it like a person)
function screenOf(id){ const r = partM.get(id); if (!r) return null; const v = new T.Vector3(); (r.lever || r.g).getWorldPosition(v); v.project(camera); const b = renderer.domElement.getBoundingClientRect(); return {x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height}; }
EC.logic3d = {show, hide, sketch, toArduino, breadboard, toBreadboard, screenOf, sync(){ if (open && root) paintVals(); }, get ready(){ return !!(renderer && root); }, get open(){ return open; }, get scene(){ return scene; }};
})();
