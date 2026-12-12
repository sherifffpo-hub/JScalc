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
console.log(`${n - fail}/${n} circuit checks passed (${circuits} random circuits solved, ${skipped} skipped as unsolvable)`);
if (fail) process.exit(1);
