// Electric-circuit engine check on hundreds of random planar circuits drawn on the grid.
// Every method is checked against Kirchhoff's laws and against the others:
//   MNA solution satisfies KCL at every node and Ohm / source laws on every element;
//   Nodal and Mesh give the same branch currents; superposition sums to the full solution;
//   Thévenin: V_th / (R_th + R_L) equals the load current of the full circuit.
const X = require('../js/elecsolve.js');
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let n = 0, fail = 0;
const near = (name, a, b, tol = 1e-6) => { n++; if (!(Math.abs(a - b) <= tol * (1 + Math.abs(b)))){ fail++; if (fail < 25) console.log('FAIL', name, a, b); } };
const D = 160, S = X.S;
// grid circuit: nodes (i, j) at (i*D, j*D); one element on each edge, wired to the nodes
function grid(cols, rows, kinds){
  const parts = [], wires = []; let id = 1;
  const edge = (x1, y1, x2, y2, t, val) => {
    const h = y1 === y2, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rot = h ? 1 : 0;
    const p = {id: id++, t, x: cx, y: cy, rot, lab: t + id, val: String(val)}; parts.push(p);
    if (typeof val === 'object'){ p.val = ''; p.k = String(val.k); p.ctl = val.ctl; }
    const [a, b] = X.pinsOf(p);
    // the pin nearer (x1,y1) is wired to it, the other to (x2,y2)
    const d = q => Math.hypot(q.x - x1, q.y - y1), [n1, n2] = d(a) < d(b) ? [a, b] : [b, a];
    wires.push({id: id++, a: {x: x1, y: y1}, b: n1, vf: !h}, {id: id++, a: n2, b: {x: x2, y: y2}, vf: !h});
    return p;
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
    if (i + 1 < cols) kinds(edge, i * D, j * D, (i + 1) * D, j * D);
    if (j + 1 < rows) kinds(edge, i * D, j * D, i * D, (j + 1) * D);
  }
  parts.push({id: id++, t: 'GND', x: 0, y: (rows - 1) * D, rot: 0, lab: '', val: ''});
  return {parts, wires};
}
function kcl(N, R, tag){
  const sum = new Array(N.n).fill(0);
  N.el.forEach(e => { const i = R.I[e.id]; sum[e.a] -= i; sum[e.b] += i; // current a→b leaves a
    if (e.t === 'R') near(tag + ' ohm ' + e.lab, R.Vd[e.id], i * e.val);
    if (e.t === 'V') near(tag + ' vsrc ' + e.lab, R.Vd[e.id], e.val);
    if (e.t === 'I') near(tag + ' isrc ' + e.lab, i, e.val);
    if (X.DEP[e.t]){ const c = N.el.find(q => q.lab === e.ctl), cv = X.VCTL[e.t] ? R.Vd[c.id] : R.I[c.id];
      if (X.VT[e.t]) near(tag + ' dep-v ' + e.lab, R.Vd[e.id], e.k * cv); else near(tag + ' dep-i ' + e.lab, i, e.k * cv); }
  });
  sum.forEach((s, k) => near(tag + ' KCL node ' + k, s, 0, 1e-7));
}
let circuits = 0, skipped = 0;
for (let t = 0; t < 600; t++){
  const cols = 2 + (t % 3), rows = 2 + ((t >> 2) % 2), dep = t >= 400;
  let nv = 0, ni = 0, nd = 0; const rl = [];
  const C = grid(cols, rows, (edge, x1, y1, x2, y2) => {
    const u = rnd();
    if (dep && rl.length && !nd && u < 0.3){ nd++; const ty = 'EHGF'[Math.floor(rnd() * 4)]; edge(x1, y1, x2, y2, ty, {k: [0.5, 2, -1, 3, 0.25][Math.floor(rnd() * 5)], ctl: rl[Math.floor(rnd() * rl.length)]}); }
    else if (u < 0.12 && nv < 2){ nv++; edge(x1, y1, x2, y2, 'V', Math.round(rnd() * 40 - 10)); }
    else if (u < 0.2 && ni < 2){ ni++; edge(x1, y1, x2, y2, 'I', Math.round(rnd() * 8 - 4) || 1); }
    else rl.push(edge(x1, y1, x2, y2, 'R', [1, 2, 3, 4, 5, 6, 8, 10, 12, 20][Math.floor(rnd() * 10)]).lab);
  });
  const N = X.build(C);
  if (N.msgs.length){ skipped++; continue; }
  const R = X.mna(N); if (!R){ skipped++; continue; } // singular (e.g. cut-set of current sources)
  circuits++;
  kcl(N, R, `#${t} mna`);
  const ndl = X.nodal(N, {});
  if (ndl.R) N.el.forEach(e => near(`#${t} nodal I ${e.lab}`, ndl.R.I[e.id], R.I[e.id]));
  else { n++; fail++; console.log('FAIL nodal gave no result', t); }
  const ms = X.mesh(N, {});
  if (ms.R) N.el.forEach(e => near(`#${t} mesh I ${e.lab}`, ms.R.I[e.id], R.I[e.id]));
  else { n++; fail++; console.log('FAIL mesh gave no result', t, ms.html.replace(/<[^>]+>/g, '').slice(0, 160)); }
  if (nv + ni >= 2 && !nd){ const sp = X.superposition(N, {}); sp.sums && sp.sums.forEach((s, i) => near(`#${t} superposition ${i}`, s, sp.tot[i])); }
  const rs = N.el.filter(e => e.t === 'R' && !N.el.some(d => X.DEP[d.t] && d.ctl === e.lab)); // a load that controls a source has no Thévenin equivalent
  const L = rs[Math.floor(rnd() * rs.length)];
  if (L){
    const th = X.thevenin(N, {load: L.id});
    if (isFinite(th.Vt) && isFinite(th.Rt)) near(`#${t} thevenin |I_L| ${L.lab}`, Math.abs(th.Vt / (th.Rt + L.val)), Math.abs(R.I[L.id]));
    else if (th.Rt === Infinity) near(`#${t} norton-only I_L ${L.lab}`, Math.abs(th.In), Math.abs(R.I[L.id]));
    else { n++; fail++; console.log('FAIL thevenin', t, (th.html || '').replace(/<[^>]+>/g, '').slice(0, 160)); }
  }
}
// series-parallel: a ladder (R1 + (R2 || (R3 + R4))) fed by one source, compared with the formula
for (let t = 0; t < 50; t++){
  const r = () => [1, 2, 3, 4, 5, 6, 8, 10][Math.floor(rnd() * 8)], R1 = r(), R2 = r(), R3 = r(), R4 = r(), V = 12;
  const P = [], W = []; let id = 1;
  const p = (t0, x, y, rot, val) => { P.push({id: id++, t: t0, x, y, rot, lab: t0 + id, val: String(val)}); };
  const w = (ax, ay, bx, by) => W.push({id: id++, a: {x: ax, y: ay}, b: {x: bx, y: by}, vf: ax === bx});
  p('V', 0, 80, 0, V); p('R', 80, 0, 1, R1); p('R', 160, 80, 0, R2); p('R', 240, 0, 1, R3); p('R', 320, 80, 0, R4); p('GND', 0, 160, 0, '');
  w(0, 40, 40, 0); w(120, 0, 200, 0); w(160, 0, 160, 40); w(280, 0, 320, 0); w(320, 0, 320, 40); w(0, 120, 0, 160); w(0, 160, 320, 160); w(160, 120, 160, 160); w(320, 120, 320, 160);
  const N = X.build({parts: P, wires: W}), sp = X.seriesParallel(N, {});
  const Req = R1 + 1 / (1 / R2 + 1 / (R3 + R4));
  near(`sp #${t} Req`, sp.Req, Req);
}
// ---- capacitors / inductors in DC steady state: compare with the same drawing where C → 0 A source (open), L → 0 V source (short)
let stoN = 0;
for (let t = 0; t < 300; t++){
  const cols = 2 + (t % 3), rows = 2 + ((t >> 1) % 2); let nv = 0, ns = 0;
  const C = grid(cols, rows, (edge, x1, y1, x2, y2) => {
    const u = rnd();
    if (u < 0.14 && nv < 2){ nv++; edge(x1, y1, x2, y2, 'V', Math.round(rnd() * 30 - 8) || 5); }
    else if (u < 0.3 && ns < 3){ ns++; edge(x1, y1, x2, y2, rnd() < 0.5 ? 'C' : 'L', ['10u', '1m', '2', '470n'][Math.floor(rnd() * 4)]); }
    else edge(x1, y1, x2, y2, 'R', [1, 2, 3, 4, 5, 8, 10][Math.floor(rnd() * 7)]);
  });
  const ref = {parts: C.parts.map(p => p.t === 'C' ? Object.assign({}, p, {t: 'I', val: '0'}) : p.t === 'L' ? Object.assign({}, p, {t: 'V', val: '0'}) : p), wires: C.wires};
  const N = X.build(C), Nr = X.build(ref);
  if (N.msgs.length || Nr.msgs.length) continue;
  const R = X.mna(N), Rr = X.mna(Nr); if (!R || !Rr) continue;
  stoN++;
  kcl(N, R, `sto#${t} mna`);
  const st = X.storage(N, R);
  st.forEach(q => {
    if (q.s.t === 'C' && isFinite(q.v)) near(`sto#${t} vC ${q.s.lab}`, q.v, Rr.Vd[q.s.id]);
    if (q.s.t === 'L' && isFinite(q.i)) near(`sto#${t} iL ${q.s.lab}`, q.i, Rr.I[q.s.id]);
    if (q.s.t === 'C' && isFinite(q.v)) near(`sto#${t} wC ${q.s.lab}`, q.w, 0.5 * q.s.val * q.v * q.v);
  });
  const nd = X.nodal(N, {}); if (nd.R) N.el.forEach(e => near(`sto#${t} nodal ${e.lab}`, nd.R.I[e.id], R.I[e.id]));
  const ms = X.mesh(N, {}); if (ms.R) N.el.forEach(e => near(`sto#${t} mesh ${e.lab}`, ms.R.I[e.id], R.I[e.id]));
}
// ---- ideal op-amps: inverting and non-inverting gain against the formulas, nodal steps against MNA
const mk = () => { const P = [], W = []; let id = 1; return {P, W, p: (t0, x, y, rot, val, lab, ex = {}) => P.push(Object.assign({id: id++, t: t0, x, y, rot, lab: lab || t0 + id, val: String(val)}, ex)), w: (ax, ay, bx, by, vf) => W.push({id: 500 + W.length, a: {x: ax, y: ay}, b: {x: bx, y: by}, vf: !!vf})}; };
const rv = () => [1, 2, 3, 4.7, 5, 10, 22, 47][Math.floor(rnd() * 8)];
for (let t = 0; t < 60; t++){
  const Vs = Math.round(rnd() * 10 - 5) || 1, Ra = rv() * 1000, Rb = rv() * 1000, inv = t % 2 === 0;
  const {P, W, p, w} = mk();
  p('OA', 0, 0, 0, '', 'OA1'); p('R', 80, 40, 0, '1k', 'RL'); p('GND', 80, 80, 0, '');
  if (inv){ p('R', -160, -40, 3, Ra, 'Rin'); p('R', 0, -120, 1, Rb, 'Rf'); p('V', -200, 40, 0, Vs, 'Vs'); p('GND', -200, 80, 0, ''); p('GND', -80, 40, 0, '');
    w(-120, -40, -80, -40); w(-80, -40, -40, -120, true); w(40, -120, 80, 0); w(-200, -40, -200, 0, true); }
  else { p('V', -160, 80, 0, Vs, 'Vs'); p('GND', -160, 120, 0, ''); p('R', -160, -40, 1, Ra, 'Rg'); p('R', 0, -120, 1, Rb, 'Rf'); p('GND', -200, 0, 0, '');
    w(-160, 40, -80, 40); w(-120, -40, -80, -40); w(-200, -40, -200, 0, true); w(-80, -40, -40, -120, true); w(40, -120, 80, 0); }
  const N = X.build({parts: P, wires: W}); if (N.msgs.length){ n++; fail++; console.log('FAIL op-amp build', N.msgs); continue; }
  const R = X.mna(N), vo = inv ? -Rb / Ra * Vs : (1 + Rb / Ra) * Vs;
  near(`opamp#${t} vout`, R.Vd[1], vo);
  const nd = X.nodal(N, {}); if (nd.R) N.el.forEach(e => near(`opamp#${t} nodal ${e.lab}`, nd.R.I[e.id], R.I[e.id])); else { n++; fail++; console.log('FAIL op-amp nodal', t); }
  const th = X.thevenin(Object.assign(X.build({parts: P.concat([{id: 90, t: 'T', x: 80, y: 0, lab: 'a'}, {id: 91, t: 'T', x: 80, y: 80, lab: 'b'}]), wires: W})), {});
  near(`opamp#${t} thevenin Vt`, th.Vt, vo); near(`opamp#${t} thevenin Rt≈0`, th.Rt, 0);
}
// ---- first-order transients: RC discharge (switch opens), RL build-up (switch closes), RC with a given v(0)
for (let t = 0; t < 60; t++){
  const Vs = Math.round(rnd() * 20) + 1, R1 = rv() * 100, R2 = rv() * 100, Cv = rv() * 1e-6, Lv = rv() * 1e-3, kind = t % 3;
  const {P, W, p, w} = mk();
  p('V', 0, 40, 0, Vs, 'Vs'); p('GND', 0, 80, 0, '');
  if (kind === 0){ p('SW', 40, 0, 3, '', 'S1', {closed: true, tog: true}); p('R', 120, 0, 3, R1, 'R1'); p('C', 160, 40, 0, Cv, 'C1'); p('R', 240, 40, 0, R2, 'R2'); w(160, 0, 240, 0); w(0, 80, 240, 80);
    const r = X.transient({parts: P, wires: W});
    near(`rc#${t} v0`, r.x0, Vs * R2 / (R1 + R2)); near(`rc#${t} vinf`, r.xi, 0); near(`rc#${t} tau`, r.tau, R2 * Cv); }
  else if (kind === 1){ p('SW', 40, 0, 3, '', 'S1', {closed: false, tog: true}); p('R', 120, 0, 3, R1, 'R1'); p('L', 160, 40, 0, Lv, 'L1'); w(0, 80, 160, 80);
    const r = X.transient({parts: P, wires: W});
    near(`rl#${t} i0`, r.x0, 0); near(`rl#${t} iinf`, r.xi, Vs / R1); near(`rl#${t} tau`, r.tau, Lv / R1); }
  else { const v0 = Math.round(rnd() * 10 - 5); p('SW', 40, 0, 3, '', 'S1', {closed: false, tog: true}); p('R', 120, 0, 3, R1, 'R1'); p('C', 160, 40, 0, Cv, 'C1', {ic: String(v0)}); p('R', 240, 40, 0, R2, 'R2'); w(160, 0, 240, 0); w(0, 80, 240, 80);
    const r = X.transient({parts: P, wires: W}), Rth = R1 * R2 / (R1 + R2);
    near(`rcic#${t} v0`, r.x0, v0); near(`rcic#${t} vinf`, r.xi, Vs * R2 / (R1 + R2)); near(`rcic#${t} tau`, r.tau, Rth * Cv); }
}
// ---- equivalents between a and b: X1 in series with (X2 ∥ X3), for capacitors and inductors
for (let t = 0; t < 40; t++){
  const kd = t % 2 ? 'C' : 'L', a = rv(), b = rv(), c = rv(), f = kd === 'C' ? 1e-6 : 1e-3;
  const {P, W, p, w} = mk();
  p('T', 0, 0, 0, '', 'a'); p('T', 0, 80, 0, '', 'b'); p(kd, 40, 0, 3, a * f, kd + '1'); p(kd, 80, 40, 0, b * f, kd + '2'); p(kd, 160, 40, 0, c * f, kd + '3'); w(80, 0, 160, 0); w(0, 80, 160, 80);
  const r = X.equivalent(X.build({parts: P, wires: W}, {all: true}));
  const exp = kd === 'C' ? 1 / (1 / a + 1 / (b + c)) * f : (a + b * c / (b + c)) * f;
  near(`eq#${t} ${kd}`, r.eq, exp);
}
// ---------- diodes, transistors, pot, sensors, meters: against hand formulas ----------
let devN = 0;
const solveD = (P, W) => { const N = X.build({parts: P, wires: W}); if (N.msgs.length) return null; const s = X.dcSolve(N); return s.R ? {N, s, el: lab => N.el.find(e => e.lab === lab) || s.N.el.find(e => e.lab === lab)} : null; };
const chk = (name, r, f) => { devN++; if (!r){ n++; fail++; console.log('FAIL no solution', name); return; } f(r); };
for (let t = 0; t < 60; t++){ // diode + resistor
  const {P, W, p, w} = mk(), Vs = Math.round((rnd() * 20 - 10) * 10) / 10, R = rv() * 100, vf = [0.3, 0.7, 2][t % 3];
  p('V', 0, 40, 0, Vs, 'Vs'); p('GND', 0, 80, 0, ''); p('R', 40, 0, 3, R, 'R1'); p('D', 120, 40, 0, '', 'D1', {vf: String(vf)}); w(80, 0, 120, 0); w(0, 80, 120, 80);
  chk('diode#' + t, solveD(P, W), r => near(`diode#${t} I`, r.s.R.I[r.el('R1').id], Math.max(0, (Vs - vf) / R), 1e-7));
}
for (let t = 0; t < 60; t++){ // zener shunt regulator
  const {P, W, p, w} = mk(), Vs = 6 + Math.round(rnd() * 140) / 10, R1 = rv() * 100, RL = rv() * 200, vz = [3.3, 4.7, 5.1, 6.2, 8.2][t % 5];
  p('V', 0, 40, 0, Vs, 'Vs'); p('GND', 0, 80, 0, ''); p('R', 40, 0, 3, R1, 'R1'); p('D', 120, 40, 2, '', 'DZ', {vz: String(vz)}); p('R', 200, 40, 0, RL, 'RL'); w(80, 0, 200, 0); w(0, 80, 200, 80);
  const div = Vs * RL / (R1 + RL);
  chk('zener#' + t, solveD(P, W), r => { near(`zener#${t} V_L`, r.s.R.Vd[r.el('RL').id], div > vz ? vz : div, 1e-7); for (const m of ['mesh', 'nodal', 'seriesParallel']){ const o = X[m](r.N, {}); if (o.R) near(`zener#${t} ${m}`, o.R.Vd[r.el('RL').id], div > vz ? vz : div, 1e-7); else { n++; fail++; console.log('FAIL zener', m, t); } } });
}
for (let t = 0; t < 80; t++){ // NPN common emitter: active, saturation or cutoff
  const {P, W, p, w} = mk(), Vcc = 5 + Math.round(rnd() * 15), Vb = Math.round(rnd() * 60) / 10, RB = rv() * 10000, RC = rv() * 200, beta = [50, 100, 200][t % 3];
  p('V', 280, 40, 0, Vcc, 'Vcc'); p('GND', 280, 80, 0, ''); p('R', 160, 40, 0, RC, 'RC'); p('Q', 160, 120, 0, '', 'Q1', {beta: String(beta)}); p('GND', 160, 160, 0, '');
  p('R', 80, 120, 3, RB, 'RB'); p('V', 0, 160, 0, Vb, 'VBB'); p('GND', 0, 200, 0, ''); w(160, 0, 280, 0); w(0, 120, 40, 120);
  const ib = Math.max(0, (Vb - 0.7) / RB), ic = Math.min(beta * ib, (Vcc - 0.2) / RC);
  chk('bjt#' + t, solveD(P, W), r => { near(`bjt#${t} IC`, r.s.R.I[r.el('RC').id], ic, 1e-7); near(`bjt#${t} IB`, r.s.R.I[r.el('RB').id], ib, 1e-7); });
}
for (let t = 0; t < 80; t++){ // NMOS with drain resistor: saturation, triode or cutoff
  const {P, W, p, w} = mk(), VDD = 5 + Math.round(rnd() * 10), VG = Math.round(rnd() * 80) / 10, RD = rv() * 500, K = [0.2e-3, 0.5e-3, 2e-3][t % 3], vt = [1, 2][t % 2];
  p('V', 280, 40, 0, VDD, 'VDD'); p('GND', 280, 80, 0, ''); p('R', 160, 40, 0, RD, 'RD'); p('M', 160, 120, 0, '', 'M1', {vt: String(vt), K: String(K)}); p('GND', 160, 160, 0, '');
  p('V', 80, 160, 0, VG, 'VG'); p('GND', 80, 200, 0, ''); w(160, 0, 280, 0); w(80, 120, 120, 120);
  const ov = VG - vt; let id = 0;
  if (ov > 0){ id = K * ov * ov; if (VDD - id * RD < ov){ const bq = 2 * K * ov + 1 / RD, vds = (bq - Math.sqrt(bq * bq - 4 * K * VDD / RD)) / (2 * K); id = (VDD - vds) / RD; } }
  chk('nmos#' + t, solveD(P, W), r => near(`nmos#${t} ID`, r.s.R.I[r.el('RD').id], id, 1e-6));
}
for (let t = 0; t < 30; t++){ // potentiometer divider read by a voltmeter
  const {P, W, p, w} = mk(), Vs = 1 + Math.round(rnd() * 20), pos = Math.round(rnd() * 100), R = rv() * 1000;
  p('V', 0, 40, 0, Vs, 'Vs'); p('GND', 0, 80, 0, ''); p('POT', 240, 40, 0, R, 'P1', {pos: String(pos)}); p('VM', 320, 80, 0, '', 'VM1'); p('GND', 320, 120, 0, ''); w(0, 0, 240, 0); w(0, 80, 240, 80); w(280, 40, 320, 40);
  chk('pot#' + t, solveD(P, W), r => { const m = X.storage(r.s.N, r.s.R).find(q => q.s.t === 'VM'); near(`pot#${t} V_w`, m.v, Vs * (1 - pos / 100), 1e-7); });
}
for (let t = 0; t < 30; t++){ // NTC divider at temperature T, ammeter in series
  const {P, W, p, w} = mk(), Vs = 5, T = Math.round(rnd() * 100) - 10, R25 = 10000, B = 3950;
  p('V', 0, 40, 0, Vs, 'Vs'); p('AM', 40, 0, 3, '', 'A1'); p('R', 120, 40, 0, '10k', 'R1'); p('R', 120, 120, 0, R25, 'RT', {model: 'ntc', T: String(T), B: String(B)}); p('GND', 120, 160, 0, '');
  w(80, 0, 120, 0); w(0, 80, 0, 160); w(0, 160, 120, 160);
  const Rt = R25 * Math.exp(B * (1 / (T + 273.15) - 1 / 298.15));
  chk('ntc#' + t, solveD(P, W), r => { near(`ntc#${t} V_T`, r.s.R.Vd[r.el('RT').id], Vs * Rt / (10000 + Rt), 1e-7); const a = X.storage(r.s.N, r.s.R).find(q => q.s.t === 'AM'); near(`ntc#${t} ammeter`, Math.abs(a.i), Vs / (10000 + Rt), 1e-7); });
}
console.log(`${devN} device circuits (diode, Zener, BJT, NMOS, pot, NTC + meters) checked against hand formulas`);
console.log(`${n - fail}/${n} circuit checks passed (${circuits} random circuits solved, ${skipped} skipped as unsolvable; ${stoN} with C/L, 60 op-amp, 60 transient, 40 C/L-equivalent circuits)`);
if (fail) process.exit(1);
