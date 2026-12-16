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
 <button class="btn sm" id="l3fit">Fit</button><button class="btn sm" id="l3ino" title="Make an Arduino sketch from this circuit and run it in the simulator">Build on Arduino</button><button class="btn sm" id="l3x" aria-label="Close the 3D view">Close</button></div>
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
function build(){
  if (root){ scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
  root = new T.Group(); scene.add(root); partM = new Map(); wireM = []; hits = [];
  const L = EC.circuit, C = L.get(), TY = L.TYPES;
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
    const pts2 = L.wpoints(w); if (!pts2 || pts2.length < 2) return;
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
      if (h){ EC.circuit.toggle(h.object.userData.part); paintVals(); EC.fx.chime && EC.fx.chime(1.4); }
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
box.querySelector('#l3ino').onclick = () => { hide(); toArduino(); };
document.addEventListener('keydown', e => { if (open && e.key === 'Escape') hide(); });

/* ---------- Logic → Arduino sketch ---------- */
const BIN = {AND: (a, b) => `${a} && ${b}`, OR: (a, b) => `${a} || ${b}`, XOR: (a, b) => `${a} != ${b}`, NAND: (a, b) => `!(${a} && ${b})`, NOR: (a, b) => `!(${a} || ${b})`, XNOR: (a, b) => `${a} == ${b}`, NOT: a => `!${a}`};
function sketch(C){
  C = C || EC.circuit.get();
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
  const pn = p => p >= 14 ? 'A' + (p - 14) : String(p);
  const L = [];
  L.push('// Made from the Logic screen: every input is a slide switch, every output an LED.');
  L.push('// Flip the switches on the bench (or in the Logic 3D view) and watch the LEDs.');
  ins.forEach(p => L.push(`const int PIN_${name[p.id]} = ${pn(pin[p.id])};   // input ${p.lab || ''}`));
  outs.forEach(p => L.push(`const int PIN_${name[p.id]} = ${pn(pin[p.id])};   // output ${p.lab || ''}`));
  if (loopy) gates.forEach(g => L.push(`bool ${name[g.id]} = false;`));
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
  order.forEach(g => { const s = src[g.id] || [], f = BIN[g.t]; L.push(`  ${loopy ? '' : 'bool '}${name[g.id]} = ${g.t === 'NOT' ? f(ref(s[0])) : f(ref(s[0]), ref(s[1]))};   // ${g.t}`); });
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
  setTimeout(() => { EC.sim.load(r.code, r.parts); EC.toast && EC.toast(`On the Arduino: inputs ${r.pins.ins.map(x => x.join(' → ')).join(', ')} · outputs ${r.pins.outs.map(x => x.join(' → ')).join(', ')}`); }, 120);
}

// screen position of a part (used by the tests to click it like a person)
function screenOf(id){ const r = partM.get(id); if (!r) return null; const v = new T.Vector3(); (r.lever || r.g).getWorldPosition(v); v.project(camera); const b = renderer.domElement.getBoundingClientRect(); return {x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height}; }
EC.logic3d = {show, hide, sketch, toArduino, screenOf, get ready(){ return !!(renderer && root); }, get open(){ return open; }, get scene(){ return scene; }};
})();
