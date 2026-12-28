/* Electric-circuit engine (DC, resistive, with dependent sources).
   drawing → netlist (geometry), MNA check solver, and step-by-step solutions written the way the
   course writes them: Nodal (supernodes), Mesh (supermeshes), Thévenin/Norton + max power,
   Superposition, Series/Parallel reduction with voltage & current division. No DOM here. */
(function(root){
'use strict';
const S = 40, EPS = 1e-9;
const TWO = {R: 1, V: 1, I: 1, E: 1, H: 1, G: 1, F: 1, C: 1, L: 1, SW: 1, D: 1, AM: 1, VM: 1, FU: 1};
const THREE = {OA: 1, Q: 1, M: 1, POT: 1, XF: 1}; // three-pin parts
const NL = {D: 1, Q: 1, M: 1}; // nonlinear devices: solved by assumed states (diode on/off, BJT active/sat/cutoff, MOSFET sat/triode/cutoff)
const ACT = {R: 1, V: 1, I: 1, E: 1, H: 1, G: 1, F: 1}; // elements the DC solvers work on
const STO = {C: 1, L: 1, SW: 1, AM: 1, VM: 1, FU: 1}; // DC steady state: C → open, L → short, switch → open / short; ammeter & fuse short, voltmeter open
const VT = {V: 1, E: 1, H: 1}, IT = {I: 1, G: 1, F: 1}, DEP = {E: 1, H: 1, G: 1, F: 1};
const VCTL = {E: 1, G: 1}; // controlled by a voltage (vx); H, F by a current (ix)

// ---------- numbers ----------
const PFX = {p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9};
function parseVal(s){
  s = String(s == null ? '' : s).trim().replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/(Ω|ohm|[VAΩFH])$/i, '');
  let m = s.match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\/(\d*\.?\d+)$/i); if (m) return +m[1] / +m[2];
  m = s.match(/^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)([pnuµmkKMG]?)$/); if (!m) return NaN;
  return +m[1] * (m[2] ? PFX[m[2]] : 1);
}
const MINUS = '−';
function num(x, sig = 4){
  if (!isFinite(x)) return '?';
  if (Math.abs(x) < 1e-12) return '0';
  let s = (+x.toPrecision(sig)).toString();
  if (/e/.test(s)){ const [a, b] = s.split('e'); s = `${a}×10<sup>${+b}</sup>`; }
  return s.replace(/^-/, MINUS);
}
const pn = x => x < 0 ? `(${num(x)})` : num(x); // parenthesise negatives inside an expression
function unit(x, u, sig = 4){
  if (!isFinite(x)) return '?';
  const a = Math.abs(x);
  if (a < 1e-12) return `0 ${u}`;
  const P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']];
  for (const [f, p] of P) if (a >= f * 0.9995) return `${num(x / f, sig)} ${p}${u}`;
  return `${num(x / 1e-12, sig)} p${u}`;
}
const esc = x => String(x).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const sub = lab => esc(lab).replace(/^([A-Za-zπ]+)_?(\w*)$/, (m, a, b) => b ? `${a}<sub>${b}</sub>` : a);

// ---------- value models: sensors that are resistors (or a source) whose value follows a formula ----------
const num0 = (x, d) => { const v = parseVal(x); return isFinite(v) ? v : d; };
function effVal(p){
  const base = parseVal(p.val), m = p.model;
  if (!m) return base;
  const T = num0(p.T, 25);
  if (m === 'ntc') return base * Math.exp(num0(p.B, 3950) * (1 / (T + 273.15) - 1 / 298.15)); // R = R25·e^(B(1/T − 1/T25))
  if (m === 'ptc') return base * Math.exp(num0(p.k, 0.05) * (T - 25));                       // switching PTC, exponential above 25 °C (approximation)
  if (m === 'rtd') return base * (1 + num0(p.alpha, 0.00385) * T);                           // PT100 / PT1000: R = R0(1 + αT)
  if (m === 'ldr') return base * Math.pow(Math.max(num0(p.lux, 10), 1e-3) / 10, -num0(p.gamma, 0.7)); // R = R10·(lux/10)^−γ
  if (m === 'tc') return num0(p.S, 41e-6) * (T - num0(p.Tref, 25));                          // thermocouple: v = S(T − Tref)
  return base;
}
function modelNote(p){
  const T = num0(p.T, 25), v = effVal(p);
  if (p.model === 'ntc') return `R = R<sub>25</sub>·e<sup>B(1/T − 1/298.15)</sup> = ${unit(v, 'Ω')} at ${num(T)} °C`;
  if (p.model === 'ptc') return `R = R<sub>25</sub>·e<sup>k(T − 25)</sup> = ${unit(v, 'Ω')} at ${num(T)} °C`;
  if (p.model === 'rtd') return `R = R<sub>0</sub>(1 + αT) = ${unit(v, 'Ω')} at ${num(T)} °C`;
  if (p.model === 'ldr') return `R = R<sub>10</sub>·(E/10 lx)<sup>−γ</sup> = ${unit(v, 'Ω')} at ${num(num0(p.lux, 10))} lx`;
  if (p.model === 'tc') return `v = S(T − T<sub>ref</sub>) = ${unit(v, 'V')}`;
  return '';
}

// ---------- linear expressions {t:{var:coef}, c:const} ----------
const lin = (t = {}, c = 0) => ({t, c});
function ladd(a, b, s = 1){ const t = Object.assign({}, a.t); for (const k in b.t) t[k] = (t[k] || 0) + s * b.t[k]; return {t, c: a.c + s * b.c}; }
const lsc = (a, s) => { const t = {}; for (const k in a.t) t[k] = a.t[k] * s; return {t, c: a.c * s}; };
function lsubst(a, defs){ let r = {t: {}, c: a.c}; for (const k in a.t){ if (defs[k]) r = ladd(r, lsc(defs[k], a.t[k])); else r.t[k] = (r.t[k] || 0) + a.t[k]; } return r; }

// ---------- linear algebra ----------
function gauss(A, b){
  const n = A.length, M = A.map((r, i) => [...r, b[i]]);
  const scale = Math.max(1e-300, ...A.flat().map(Math.abs));
  for (let c = 0; c < n; c++){
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-11 * scale) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++){ if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function det(A){
  const n = A.length, M = A.map(r => [...r]); let d = 1;
  for (let c = 0; c < n; c++){
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return 0;
    if (p !== c){ [M[c], M[p]] = [M[p], M[c]]; d = -d; }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++){ const f = M[r][c] / M[c][c]; for (let k = c; k < n; k++) M[r][k] -= f * M[c][k]; }
  }
  return d;
}

// ---------- geometry → netlist ----------
function rot(dx, dy, r){ r = ((r % 4) + 4) % 4; for (let k = 0; k < r; k++) [dx, dy] = [-dy, dx]; return [dx, dy]; }
// ideal op-amp: inverting input, non-inverting input, output (in this order); flip puts + on top
const OAP = [[-80, -40], [-80, 40], [80, 0]];
const QP = [[-40, 0], [0, -40], [0, 40]], POTP = [[0, -40], [0, 40], [40, 0]];
const XFP = [[-40, -40], [-40, 40], [40, -40], [40, 40]]; // transformer: primary + −, secondary + −
function pinsOf(p){
  if (p.pins) return p.pins;
  if (p.t === 'XF') return XFP.map(([dx, dy], i) => { if (p.flip) dx = -dx; const [a, b] = rot(dx, dy, p.rot || 0); return {x: p.x + a, y: p.y + b, k: ['p1', 'p2', 's1', 's2'][i]}; });
  if (p.t === 'Q' || p.t === 'M' || p.t === 'POT'){
    const ks = p.t === 'Q' ? ['b', 'c', 'e'] : p.t === 'M' ? ['g', 'd', 's'] : ['a', 'b', 'w'];
    return (p.t === 'POT' ? POTP : QP).map(([dx, dy], i) => { if (p.flip) dx = -dx; const [a, b] = rot(dx, dy, p.rot || 0); return {x: p.x + a, y: p.y + b, k: ks[i]}; });
  }
  if (p.t === 'OA') return OAP.map(([dx, dy], i) => { if (p.flip && i < 2) dy = -dy; const [a, b] = rot(dx, dy, p.rot || 0); return {x: p.x + a, y: p.y + b, k: ['n', 'p', 'o'][i]}; });
  if (TWO[p.t]){ const [ax, ay] = rot(0, -S, p.rot || 0); return [{x: p.x + ax, y: p.y + ay}, {x: p.x - ax, y: p.y - ay}]; }
  return [{x: p.x, y: p.y}];
}
function wireSegs(w){
  const c = w.vf ? {x: w.a.x, y: w.b.y} : {x: w.b.x, y: w.a.y}, s = [];
  if (c.x !== w.a.x || c.y !== w.a.y) s.push([w.a, c]);
  if (c.x !== w.b.x || c.y !== w.b.y) s.push([c, w.b]);
  return s;
}
const K = p => p.x + ',' + p.y;
const onSeg = (p, [a, b]) => a.x === b.x ? (p.x === a.x && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y)) : (p.y === a.y && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x));

// a transformer is two coupled windings: L1, L2 and M, or (ideal) v1 = n·v2 and n·i1 + i2 = 0. In DC both windings are plain wires
const ratio = s => { const m = String(s == null ? '' : s).split(':').map(parseVal); return m.length === 2 ? m[0] / m[1] : m[0]; };
function windings(p){
  const q = pinsOf(p), n0 = ratio(p.n == null ? '10:1' : p.n), sg = p.rev ? -1 : 1, ideal = p.xk !== 'real', L1 = parseVal(p.L1), L2 = ideal ? 1 : L1 / (n0 * n0), k = num0(p.k, 0.99), lab = p.lab || 'T';
  const w = (side, pins) => ({id: p.id + side / 10, t: 'L', lab: lab + (side === 1 ? 'p' : 's'), val: ideal ? '1' : String(side === 1 ? L1 : L2), pins, x: p.x, y: p.y, xf: {id: p.id, lab, side, mate: p.id + (3 - side) / 10, n: sg * n0, ideal, k, M: sg * k * Math.sqrt(L1 * L2)}});
  const bad = !(n0 > 0) ? 'the turns ratio must be positive, for example 10:1.' : !ideal && !(L1 > 0) ? 'enter the primary inductance.' : !ideal && !(k > 0 && k < 1) ? 'the coupling k must be between 0 and 1.' : '';
  return {w: [w(1, q.slice(0, 2)), w(2, q.slice(2))], bad: bad && `${esc(lab)}: ${bad}`};
}
function build(D, opt = {}){
  let N0warn = '';
  const all = !!opt.all; // equivalent mode: C and L stay elements (only switches act as wire / gap)
  const pts = new Map(), add = p => pts.set(K(p), {x: p.x, y: p.y});
  const xfs = (D.parts || []).filter(p => p.t === 'XF').map(windings), parts = (D.parts || []).filter(p => p.t !== 'XF').concat(xfs.flatMap(x => x.w)), wires = D.wires || [];
  const pp = parts.map(pinsOf); pp.forEach(ps => ps.forEach(add));
  const segs = []; wires.forEach(w => wireSegs(w).forEach(s => { segs.push(s); add(s[0]); add(s[1]); }));
  const par = new Map(); pts.forEach((v, k) => par.set(k, k));
  const find = k => { while (par.get(k) !== k){ par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
  const wedges = new Map(); // planar wire sub-edges
  for (const s of segs){
    const on = [...pts.values()].filter(p => onSeg(p, s)).sort((p, q) => (p.x - q.x) || (p.y - q.y));
    for (let i = 1; i < on.length; i++){ uni(K(on[i - 1]), K(on[i])); const a = K(on[i - 1]), b = K(on[i]); wedges.set(a < b ? a + '|' + b : b + '|' + a, [on[i - 1], on[i]]); }
  }
  const gnd = parts.map((p, i) => p.t === 'GND' ? K(pp[i][0]) : null).filter(Boolean);
  for (let i = 1; i < gnd.length; i++) uni(gnd[0], gnd[i]);
  // a side of a transformer with no path to the ground gets its zero volts at the winding's lower end
  const ties = [];
  if (xfs.length){
    const is = new Map(), fi = k => { k = find(k); while (is.has(k)) k = is.get(k); return k; }, un = (a, b) => { a = fi(a); b = fi(b); if (a !== b) is.set(a, b); };
    parts.forEach((p, i) => { const q = pp[i].map(K); if (p.t === 'OA'){ if (gnd.length) un(q[2], gnd[0]); } else if (p.t === 'M') un(q[1], q[2]); else if (p.t !== 'VM' || num0(p.rin, 0) > 0) q.slice(1).forEach(z => un(q[0], z)); });
    const zero = gnd.length ? gnd[0] : K(xfs[0].w[0].pins[1]);
    xfs.forEach(x => x.w.forEach(w => { const e = K(w.pins[1]); if (fi(e) !== fi(zero)){ un(e, zero); ties.push([w.lab, e]); } }));
    ties.forEach(([, e]) => uni(e, zero));
  }
  // storage elements and switches: which are shorts in DC steady state
  const isShort = p => (p.t === 'AM' || p.t === 'VM') && num0(p.rin, 0) > 0 ? false : p.t === 'SW' ? !!p.closed : p.t === 'AM' || p.t === 'FU' || (p.t === 'L' && !all);
  const isOpen = p => p.t === 'SW' ? !p.closed : p.t === 'VM' || (p.t === 'C' && !all);
  const pre = new Map(); // node keys before the shorts merge them (to recover currents through shorts)
  parts.forEach((p, i) => pp[i].forEach(q => pre.set(K(q), find(K(q)))));
  parts.forEach((p, i) => { if (STO[p.t] && isShort(p)){ uni(K(pp[i][0]), K(pp[i][1])); wedges.set('s' + p.id, [pp[i][0], pp[i][1]]); } });
  const potPos = p => Math.min(1, Math.max(0, num0(p.pos, 50) / 100));
  parts.forEach((p, i) => { if (p.t === 'POT'){ const f = potPos(p); if (f <= 0) uni(K(pp[i][0]), K(pp[i][2])); if (f >= 1) uni(K(pp[i][1]), K(pp[i][2])); } });
  const rinOf = p => (p.t === 'AM' || p.t === 'VM') ? num0(p.rin, 0) : 0;
  const active = p => rinOf(p) > 0 || ACT[p.t] || THREE[p.t] || NL[p.t] || (all && (p.t === 'C' || p.t === 'L'));
  // nodes: only where an active element touches (an open capacitor's far side is not a node)
  const nodeOf = new Map(), nodes = [];
  const nid = k => { const r = find(k); if (!nodeOf.has(r)){ nodeOf.set(r, nodes.length); nodes.push({pts: []}); } return nodeOf.get(r); };
  const has = k => nodeOf.has(find(k));
  parts.forEach((p, i) => { if (active(p)) pp[i].forEach(q => nid(K(q))); });
  const anyPin = new Set(); parts.forEach((p, i) => { if (TWO[p.t] || THREE[p.t]) pp[i].forEach(q => anyPin.add(find(K(q)))); });
  parts.forEach((p, i) => { if ((p.t === 'GND' || p.t === 'T') && has(K(pp[i][0]))) nid(K(pp[i][0])); });
  pts.forEach((p, k) => { const r = find(k); if (nodeOf.has(r)) nodes[nodeOf.get(r)].pts.push(p); });
  nodes.forEach(n => {
    n.cx = n.pts.reduce((s, p) => s + p.x, 0) / n.pts.length;
    n.top = n.pts.reduce((b, p) => (!b || p.y < b.y || (p.y === b.y && p.x < b.x)) ? p : b, null);
    n.minx = Math.min(...n.pts.map(p => p.x)); n.miny = Math.min(...n.pts.map(p => p.y));
  });
  const el = [], msgs = [], st = [], nl = [];
  const nodeAt = q => has(K(q)) ? nodeOf.get(find(K(q))) : null;
  const ref = gnd.length && has(gnd[0]) ? nodeOf.get(find(gnd[0])) : null;
  parts.forEach((p, i) => {
    if (p.t === 'POT'){ // potentiometer: R·f between end a and the wiper, R·(1 − f) between the wiper and end b
      const R = parseVal(p.val), f = potPos(p), lab = p.lab || 'P';
      if (!(R > 0)){ msgs.push(`${esc(lab)}: the resistance must be a positive number.`); return; }
      if (f > 0) el.push({id: p.id + 0.1, t: 'R', lab: lab + 'aw', a: nid(K(pp[i][0])), b: nid(K(pp[i][2])), val: R * f, pa: pp[i][0], pb: pp[i][2], preA: pre.get(K(pp[i][0])), preB: pre.get(K(pp[i][2])), pot: p.id});
      if (f < 1) el.push({id: p.id + 0.2, t: 'R', lab: lab + 'wb', a: nid(K(pp[i][2])), b: nid(K(pp[i][1])), val: R * (1 - f), pa: pp[i][2], pb: pp[i][1], preA: pre.get(K(pp[i][2])), preB: pre.get(K(pp[i][1])), pot: p.id});
      return;
    }
    if (NL[p.t]){
      const lab = p.lab || p.t, d = {id: p.id, t: p.t, lab, sub: p.sub || '', pre: pp[i].map(q => pre.get(K(q)))};
      if (p.t === 'D'){ Object.assign(d, {a: nid(K(pp[i][0])), b: nid(K(pp[i][1])), vf: num0(p.vf, 0.7), exp: !!p.exp, Is: num0(p.Is, 1e-14), nn: num0(p.nn, 1), T: num0(p.Td, 25), vz: p.vz != null && String(p.vz).trim() !== '' ? parseVal(p.vz) : NaN, pa: pp[i][0], pb: pp[i][1]}); if (!(d.vf >= 0)) msgs.push(`${esc(lab)}: V<sub>F</sub> must be ≥ 0.`); }
      else if (p.t === 'Q') Object.assign(d, {b: nid(K(pp[i][0])), c: nid(K(pp[i][1])), e: nid(K(pp[i][2])), pnp: p.pol === 'pnp', beta: num0(p.beta, 100), vbe: num0(p.vbe, 0.7), vsat: num0(p.vsat, 0.2), pins: pp[i]});
      else Object.assign(d, {g: nid(K(pp[i][0])), d: nid(K(pp[i][1])), s: nid(K(pp[i][2])), pch: p.ch === 'p', vt: num0(p.vt, p.ch === 'p' ? -2 : 2), K: num0(p.kp, 0) > 0 ? 0.5 * num0(p.kp, 0) * num0(p.wl, 1) : num0(p.K, 0.5e-3), kp: num0(p.kp, 0), wl: num0(p.wl, 1), pins: pp[i]});
      if (p.t === 'Q' && !(d.beta > 0)) msgs.push(`${esc(lab)}: β must be positive.`);
      if (p.t === 'M' && !(d.K > 0)) msgs.push(`${esc(lab)}: K must be positive.`);
      nl.push(d); return;
    }
    if (p.t === 'OA'){
      const [n, pq, o] = pp[i];
      el.push({id: p.id, t: 'OA', lab: p.lab || 'OA', vp: parseVal(p.vp), vn: parseVal(p.vn), gbw: parseVal(p.gbw), sr: parseVal(p.sr), vos: num0(p.vos, 0), a: nodeAt(o), b: ref, n: nodeAt(n), p: nodeAt(pq), pa: o, pb: o, pins: pp[i]});
      if (ref == null) msgs.push(`${esc(p.lab || 'OA')}: an op-amp needs a ground symbol (its output voltage is measured from ground).`);
      return;
    }
    if (!TWO[p.t]) return;
    if (STO[p.t] && !active(p)){
      const e = {id: p.id, t: p.t, xf: p.xf, lab: p.lab || p.t, val: parseVal(p.val), rating: parseVal(p.rating), closed: !!p.closed, tog: !!p.tog, a: nodeAt(pp[i][0]), b: nodeAt(pp[i][1]), pa: pp[i][0], pb: pp[i][1],
        preA: pre.get(K(pp[i][0])), preB: pre.get(K(pp[i][1])), short: isShort(p), open: isOpen(p)};
      if ((p.t === 'C' || p.t === 'L') && !(isFinite(e.val) && e.val > 0)) msgs.push(`${esc(e.lab)}: the value "${esc(p.val)}" must be a positive number (e.g. ${p.t === 'C' ? '10u for 10 µF' : '5m for 5 mH'}).`);
      st.push(e); return;
    }
    const mr = rinOf(p);
    const e = {id: p.id, t: mr > 0 ? 'R' : p.t, meter: mr > 0 ? p.t : '', lab: p.lab || p.t, a: nid(K(pp[i][0])), b: nid(K(pp[i][1])), xf: p.xf, val: mr > 0 ? mr : effVal(p), k: parseVal(p.k), model: p.model || '', ctl: p.ctl || '', pa: pp[i][0], pb: pp[i][1], preA: pre.get(K(pp[i][0])), preB: pre.get(K(pp[i][1]))};
    if (DEP[e.t] && !isFinite(e.k)) msgs.push(`${esc(e.lab)}: the gain k is not a number.`);
    if (!DEP[e.t] && !isFinite(e.val)) msgs.push(`${esc(e.lab)}: the value "${esc(p.val)}" is not a number.`);
    if ((e.t === 'R' || e.t === 'C' || e.t === 'L') && isFinite(e.val) && e.val <= 0) msgs.push(`${esc(e.lab)}: the value must be greater than zero${e.t === 'R' ? ' (use a wire for a short)' : ''}.`);
    el.push(e);
  });
  el.forEach(e => { if (e.t === 'OA') e.preO = pre.get(K(e.pins[2])); });
  if (gnd.length && !anyPin.has(find(gnd[0]))) msgs.push('The ground is not connected to anything — wire it to a node of the circuit.');
  const deg = new Map(), bump = r => deg.set(r, (deg.get(r) || 0) + 1);
  parts.forEach((p, i) => { if (TWO[p.t] || THREE[p.t]) pp[i].forEach(q => bump(find(K(q)))); });
  const gk = gnd.length ? find(gnd[0]) : null;
  const tn = new Set(parts.map((p, i) => p.t === 'T' ? find(K(pp[i][0])) : ''));
  parts.forEach((p, i) => { if (p.t === 'OA' && ref != null && pp[i].some(q => { const r = find(K(q)); return deg.get(r) === 1 && r !== gk; })) msgs.push(`${esc(p.lab || 'OA')}: connect both inputs (−, +) and the output to the circuit.`); });
  const loose = parts.filter((p, i) => (TWO[p.t] || THREE[p.t]) && pp[i].some(q => { const r = find(K(q)); return deg.get(r) === 1 && r !== gk && !tn.has(r); }));
  N0warn = loose.length ? `Note: ${loose.map(p => sub(p.lab || p.t)).join(', ')} has a terminal that is not connected to anything.` : '';
  const term = {};
  parts.forEach((p, i) => { if (p.t === 'T' && has(K(pp[i][0]))) term[String(p.lab || '').toLowerCase()] = nid(K(pp[i][0])); });
  xfs.forEach(x => { if (x.bad) msgs.push(x.bad); });
  if (ties.length) N0warn += `${N0warn ? ' ' : ''}Note: ${ties.map(q => sub(q[0])).join(', ')} has no path to the ground, so its voltages are measured from the lower end of that winding.`;
  const N = {n: nodes.length, nodes, ties: ties.length, el, st, nl, ref, term, msgs, warn: N0warn};
  ctrlSetup(N);
  // planar graph for meshes (closed switches / inductors are wires here; open ones are gaps)
  N.geo = {pts, wedges: [...wedges.values()], eedges: el.filter(e => e.t !== 'OA').map(e => ({e, a: e.pa, b: e.pb}))};
  return N;
}

// controlling variables: one name per (resistor, kind)
function ctrlSetup(N){
  const list = [];
  N.el.forEach(e => {
    if (!DEP[e.t]) return;
    const c = N.el.find(x => x.lab === e.ctl) || (VCTL[e.t] && (N.st || []).find(x => x.lab === e.ctl && x.a != null && x.b != null));
    if (!c){ N.msgs.push(`${esc(e.lab)}: choose the element that controls this dependent source.`); e.cv = -1; return; }
    if (c.t !== 'R' && !VCTL[e.t]){ N.msgs.push(`${esc(e.lab)}: the controlling current ix must be the current of a resistor.`); e.cv = -1; return; }
    const kind = VCTL[e.t] ? 'v' : 'i';
    let j = list.findIndex(q => q.c === c && q.kind === kind);
    if (j < 0){ j = list.length; list.push({c, kind}); }
    e.cv = j;
  });
  const cnt = {v: 0, i: 0}; list.forEach(q => cnt[q.kind]++);
  const seen = {v: 0, i: 0};
  list.forEach(q => { q.name = cnt[q.kind] > 1 ? `${q.kind}x${++seen[q.kind]}` : `${q.kind}x`; q.key = '@' + q.name; q.html = `${q.kind}<sub>${q.name.slice(1)}</sub>`; });
  N.ctrls = list;
}
const ok = N => !N.msgs.length && N.el.every(e => !DEP[e.t] || e.cv >= 0);

// clone with changes (for Thevenin / superposition sub-circuits)
function variant(N, f){
  const M = Object.assign({}, N, {el: N.el.map(e => Object.assign({}, e)), msgs: [...N.msgs]});
  f && f(M);
  ctrlSetup(M); M.msgs = M.msgs.filter((m, i, a) => a.indexOf(m) === i);
  return M;
}

// ---------- MNA (reference solver used for step 5 tables and for checking) ----------
function mna(N, ref){
  if (ref == null) ref = pickRef(N).ref;
  const idx = new Map(); let n = 0;
  for (let k = 0; k < N.n; k++) if (k !== ref) idx.set(k, n++);
  const vs = N.el.filter(e => VT[e.t] || e.t === 'OA'); vs.forEach(e => idx.set('i' + e.id, n++));
  const A = Array.from({length: n}, () => new Array(n).fill(0)), z = new Array(n).fill(0);
  const put = (r, c, v) => { if (r != null && c != null) A[r][c] += v; };
  const ri = k => k === ref ? null : idx.get(k);
  const ctl = (e, s, row) => { // add s * control value into row (as coefficients on node voltages)
    const q = N.ctrls[e.cv], c = q.c, f = q.kind === 'v' ? 1 : 1 / c.val;
    put(row, ri(c.a), s * f); put(row, ri(c.b), -s * f);
  };
  for (const e of N.el){
    const a = ri(e.a), b = ri(e.b);
    if (e.t === 'R'){ const g = 1 / e.val; put(a, a, g); put(b, b, g); put(a, b, -g); put(b, a, -g); }
    else if (e.t === 'I'){ if (a != null) z[a] -= e.val; if (b != null) z[b] += e.val; }
    else if (e.t === 'G' || e.t === 'F'){ ctl(e, e.k, a); ctl(e, -e.k, b); }
    else if (e.t === 'CI'){ const j = idx.get('i' + e.src); put(a, j, e.k); put(b, j, -e.k); } // current k·i(src) a→b (BJT: β·i_B)
    else if (e.t === 'GV'){ const cp = ri(e.cp), cn = ri(e.cn); put(a, cp, e.k); put(a, cn, -e.k); put(b, cp, -e.k); put(b, cn, e.k); } // current k·(v_cp − v_cn) a→b
    else if (e.t === 'OA'){ // ideal op-amp: unknown output current, virtual short v+ = v−
      const j = idx.get('i' + e.id);
      put(a, j, 1); put(j, ri(e.p), 1); put(j, ri(e.n), -1); if (e.vos && !N.noVos) z[j] = -e.vos;
    }
    else { // V, E, H
      const j = idx.get('i' + e.id);
      put(a, j, 1); put(b, j, -1); put(j, a, 1); put(j, b, -1);
      if (e.t === 'V') z[j] = e.val; else ctl(e, -e.k, j);
    }
  }
  const x = n ? gauss(A, z) : [];
  if (!x) return null;
  const v = []; for (let k = 0; k < N.n; k++) v[k] = k === ref ? 0 : x[idx.get(k)];
  const cv = N.ctrls.map(q => q.kind === 'v' ? v[q.c.a] - v[q.c.b] : (v[q.c.a] - v[q.c.b]) / q.c.val);
  const I = {}, Vd = {};
  for (const e of N.el){
    Vd[e.id] = v[e.a] - v[e.b];
    if (e.t === 'R') I[e.id] = Vd[e.id] / e.val;
    else if (e.t === 'I') I[e.id] = e.val;
    else if (e.t === 'G' || e.t === 'F') I[e.id] = e.k * cv[e.cv];
    else if (e.t === 'CI') I[e.id] = e.k * x[idx.get('i' + e.src)];
    else if (e.t === 'GV') I[e.id] = e.k * (v[e.cp] - v[e.cn]);
    else I[e.id] = x[idx.get('i' + e.id)];
  }
  return {v, I, Vd, cv, ref};
}
// ---------- capacitors, inductors, switches in DC steady state ----------
// C: open (i = 0, v from the node voltages); L / closed switch: short (v = 0, i from KCL around it)
function storage(N, R){
  const mets = R ? N.el.filter(e => e.meter).map(e => ({s: {id: e.id, t: e.meter, lab: e.lab, rin: e.val}, v: R.Vd[e.id], i: R.I[e.id], w: NaN, blown: false})) : [];
  if (!N.st || !N.st.length || !R) return mets;
  const sh = N.st.filter(s => s.short), cur = {};
  if (sh.length){
    // KCL at every pre-merge node a short touches: Σ currents leaving through real elements + Σ short currents = 0
    const keys = [...new Set(sh.flatMap(s => [s.preA, s.preB]))];
    const rows = keys.map(k => {
      let c = 0; const r = sh.map(s => (s.preA === k ? 1 : 0) - (s.preB === k ? 1 : 0));
      N.el.forEach(e => {
        if (e.t === 'OA'){ if (e.preO === k) c += R.I[e.id]; return; }
        if (e.preA === k) c += R.I[e.id];
        if (e.preB === k) c -= R.I[e.id];
      });
      return {r, c: -c};
    });
    const n = sh.length, A = Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => rows.reduce((t, q) => t + q.r[i] * q.r[j], 0)));
    const b = Array.from({length: n}, (_, i) => rows.reduce((t, q) => t + q.r[i] * q.c, 0));
    const x = gauss(A, b);
    sh.forEach((s, i) => { cur[s.id] = x ? x[i] : NaN; });
  }
  return N.st.map(s => {
    const v = s.short ? 0 : (s.a != null && s.b != null ? R.v[s.a] - R.v[s.b] : NaN);
    const i = s.short ? cur[s.id] : 0;
    const w = s.t === 'C' ? 0.5 * s.val * v * v : s.t === 'L' ? 0.5 * s.val * i * i : NaN;
    const blown = s.t === 'FU' && isFinite(s.rating) && Math.abs(i) > s.rating;
    return {s, v, i, w, blown};
  }).concat(mets);
}
const UNITOF = {C: 'F', L: 'H'};

// ---------- shared presentation helpers ----------
const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
const H = (h, body) => `<section class="st"><h4>${h}</h4>${body}</section>`;
const eqd = s => `<div class="eq">${s}</div>`;
const note = s => `<p class="nt">${s}</p>`;
const err = s => `<p class="nt err">${s}</p>`;
function lhtml(l, vh){ // standard form: a1 x1 + a2 x2 ... = rhs
  const ord = k => (k[0] === '@' ? 1e6 : 0) + (parseInt(k.replace(/\D/g, '')) || 0);
  const ks = Object.keys(l.t).filter(k => Math.abs(l.t[k]) > 1e-12).sort((a, b) => ord(a) - ord(b));
  let s = '';
  ks.forEach((k, i) => {
    const c = l.t[k], a = Math.abs(c), sg = c < 0 ? (i ? ` ${MINUS} ` : MINUS) : (i ? ' + ' : '');
    s += sg + (Math.abs(a - 1) < 1e-12 ? '' : num(a)) + vh(k);
  });
  return (s || '0') + ' = ' + num(-l.c);
}
function matHTML(A, b, xs){
  const row = (r, i) => `<tr>${r.map(v => `<td>${num(v)}</td>`).join('')}<td class="mx">${xs[i]}</td><td class="mx">${i === Math.floor(A.length / 2) ? '=' : ''}</td><td>${num(b[i])}</td></tr>`;
  return `<table class="mat">${A.map(row).join('')}</table>`;
}
function solveBlock(eqs, vars, vh, tag){
  // eqs: lin (=0) in vars; returns {x, html}
  const A = eqs.map(l => vars.map(k => l.t[k] || 0)), b = eqs.map(l => -l.c);
  const x = gauss(A, b);
  let h = matHTML(A, b, vars.map(vh));
  if (!x) return {x: null, html: h + note('<b class="err">The equations are not independent (determinant = 0)</b> — check the wiring: usually part of the circuit is floating, there is a loop of voltage sources, or current sources alone in a cut-set.')};
  if (vars.length <= 3){
    const D = det(A);
    let s = `Δ = ${num(D, 5)}`;
    vars.forEach((k, j) => { const Aj = A.map((r, i) => r.map((v, c) => c === j ? b[i] : v)); const Dj = det(Aj); s += `<br>Δ<sub>${j + 1}</sub> = ${num(Dj, 5)} ⟹ ${vh(k)} = ${fr('Δ<sub>' + (j + 1) + '</sub>', 'Δ')} = <b>${num(Dj / D)}${tag}</b>`; });
    h += note('Using determinants (Cramer’s rule):') + eqd(s);
  } else {
    h += note('Solving (Gaussian elimination):') + eqd(vars.map((k, j) => `${vh(k)} = <b>${num(x[j])}${tag}</b>`).join('<br>'));
  }
  return {x, html: h};
}
// power: the magnitude, and a word for its direction (passive sign convention: i enters at a ⟹ p = v·i > 0 is absorbed)
const pTxt = p => Math.abs(p) < 1e-12 ? '0 W' : `${unit(Math.abs(p), 'W')} <span class="mut">${p > 0 ? 'absorbed' : 'supplied'}</span>`;
function resultTable(N, R, xp = 0, xl = ''){
  let tot = xp; // xp: power absorbed by elements not listed (transistor models), shown as one row
  const xrow = xl ? `<tr><td>${xl}</td><td></td><td></td><td>${pTxt(xp)}</td></tr>` : '';
  const rows = N.el.filter(e => !e.hide).map(e => {
    const v = R.Vd[e.id], i = R.I[e.id], p = v * i; tot += p;
    return `<tr><td>${sub(e.lab)}</td><td>${unit(v, 'V')}</td><td>${unit(i, 'A')}</td><td>${pTxt(p)}</td></tr>`;
  }).join('');
  const sup = N.el.filter(e => !e.hide).reduce((s, e) => s + Math.max(0, -R.Vd[e.id] * R.I[e.id]), 0);
  return `<table class="t rt"><thead><tr><th>Element</th><th>v<sub>ab</sub></th><th>i (a→b)</th><th>P</th></tr></thead><tbody>${rows}${xrow}</tbody></table>` +
    `<p class="nt">ΣP = ${unit(Math.abs(tot) < 1e-9 * Math.max(1, sup) ? 0 : tot, 'W')} ${Math.abs(tot) < 1e-6 * Math.max(1, sup) ? '✓ (absorbed = supplied)' : ''}</p>` +
    `<p class="nt mut">Passive sign convention: v<sub>ab</sub> is + at terminal a and i flows a → b through the element. P = v·i &gt; 0 is absorbed, &lt; 0 is supplied.</p>`;
}
const ctrlNote = (N, R) => N.ctrls.length ? note(N.ctrls.map((q, j) => `${q.html} = ${unit(R.cv[j], q.kind === 'v' ? 'V' : 'A')}`).join(',  ')) : '';

// ---------- reference node ----------
function pickRef(N){
  if (N.ref != null) return {ref: N.ref, why: 'The node connected to ground is the reference.'};
  const deg = new Array(N.n).fill(0); N.el.forEach(e => { deg[e.a]++; deg[e.b]++; });
  const v = N.el.find(e => e.t === 'V');
  if (v) return {ref: v.b, why: `We pick the − terminal of ${sub(v.lab)} as the reference, so one node voltage is known from the start.`};
  let r = 0; for (let k = 1; k < N.n; k++) if (deg[k] > deg[r]) r = k;
  return {ref: r, why: 'We pick the node with the most connections as the reference.'};
}
function nodeNames(N, ref){
  const ord = [...Array(N.n).keys()].filter(k => k !== ref).sort((p, q) => (N.nodes[p].minx - N.nodes[q].minx) || (N.nodes[p].miny - N.nodes[q].miny));
  const nm = {}; ord.forEach((k, i) => { nm[k] = i + 1; });
  return {ord, nm};
}

// ====================================================================================
// NODAL
// ====================================================================================
function nodal(N, o = {}){
  if (!ok(N)) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  if (!N.el.length) return {html: ''};
  const sym = !!o.sym, R0 = pickRef(N), ref = o.ref != null ? o.ref : R0.ref;
  const {ord, nm} = nodeNames(N, ref);
  const vk = k => 'v' + nm[k], vh = key => key[0] === '@' ? N.ctrls.find(q => q.key === key).html : `v<sub>${key.slice(1)}</sub>`;
  const vn = k => k === ref ? '0' : `v<sub>${nm[k]}</sub>`;
  const Rd = e => sym ? sub(e.lab) : num(e.val), Vd = e => sym ? sub(e.lab) : pn(e.val);
  const depd = e => `${num(e.k)}${N.ctrls[e.cv].html}`;
  const nv = k => k === ref ? lin() : lin({[vk(k)]: 1});
  const out = [];
  let sn = 0; const St = t => `Step ${++sn} — ${t}`;
  // step 1
  out.push(H(St('Reference node &amp; node voltages'),
    note((o.ref != null ? 'Here the reference is terminal b.' : R0.why) + ` Other nodes: ${ord.map(k => vn(k)).join(', ') || '—'}.`) +
    note(`No. of unknowns: ${ord.length} &nbsp;⟹&nbsp; we need ${ord.length} equation(s).`)));
  // groups of nodes joined by voltage-type sources
  const gp = [...Array(N.n).keys()], gf = k => gp[k] === k ? k : (gp[k] = gf(gp[k]));
  const vsrc = N.el.filter(e => VT[e.t]);
  for (const e of vsrc){
    if (e.a === e.b) return {html: note(`<b class="err">${sub(e.lab)} is short-circuited (both terminals on the same node).</b>`)};
    const a = gf(e.a), b = gf(e.b);
    if (a === b) return {html: note(`<b class="err">There is a loop made only of voltage sources (${sub(e.lab)}) — KVL is either contradictory or the equations are dependent.</b>`)};
    gp[a] = b;
  }
  const groups = new Map(); for (let k = 0; k < N.n; k++){ const g = gf(k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); }
  const eqs = []; let s2 = '';
  const cons = e => { // KVL constraint across a voltage source
    const val = e.t === 'V' ? lin({}, e.val) : lsc(lin({[N.ctrls[e.cv].key]: 1}), e.k);
    const L = ladd(nv(e.a), nv(e.b), -1), d = e.t === 'V' ? Vd(e) : depd(e);
    let s;
    if (e.b === ref) s = `${vn(e.a)} = ${d}`;
    else if (e.a === ref) s = `${vn(e.b)} = ${MINUS}${e.t === 'V' && !sym ? pn(e.val) : d}`;
    else s = `${vn(e.a)} ${MINUS} ${vn(e.b)} = ${d}`;
    if (e.t === 'V' && !sym) s += ' V';
    eqs.push({l: ladd(L, val, -1), s, n: 'the source ' + e.lab});
    return s;
  };
  const kcl = set => {
    const S = new Set(set), L = [], Rr = [], dirs = []; let l = lin(), r = lin(), skipped = [];
    for (const e of N.el){
      const ia = S.has(e.a), ib = S.has(e.b);
      if (ia && ib){ if (set.length > 1) skipped.push(e); continue; }
      if (!ia && !ib) continue;
      const n = ia ? e.a : e.b, m = ia ? e.b : e.a;
      if (e.t === 'R'){
        L.push(fr(m === ref ? vn(n) : `${vn(n)} ${MINUS} ${vn(m)}`, Rd(e)));
        l = ladd(l, lsc(ladd(nv(n), nv(m), -1), 1 / e.val));
      } else if (IT[e.t]){
        const val = e.t === 'I' ? lin({}, e.val) : lsc(lin({[N.ctrls[e.cv].key]: 1}), e.k);
        const into = ib; // current a→b enters the node of b
        if (e.t === 'I' && !sym){ const q = into ? e.val : -e.val; Rr.push((q < 0 ? MINUS + (Rr.length ? ' ' : '') : Rr.length ? '+ ' : '') + num(Math.abs(q))); dirs.push(`${sub(e.lab)} ${q < 0 ? 'leaves' : 'enters'} (${unit(Math.abs(q), 'A')})`); }
        else { Rr.push((into ? (Rr.length ? '+ ' : '') : MINUS + ' ') + (e.t === 'I' ? sub(e.lab) : depd(e))); dirs.push(`${sub(e.lab)} ${into ? 'enters' : 'leaves'}`); }
        r = ladd(r, val, into ? 1 : -1);
      }
    }
    eqs.push({l: ladd(l, r, -1), n: set.length === 1 ? 'node ' + nm[set[0]] : 'supernode ' + set.map(k => nm[k]).join('-')});
    return {s: `${L.join(' + ') || '0'} = ${Rr.join(' ') || '0'}${dirs.length ? ` <span class="mut">&nbsp; ${dirs.join(', ')}</span>` : ''}`, skipped};
  };
  const gl = [...groups.entries()].sort((p, q) => Math.min(...p[1].filter(k => k !== ref).map(k => nm[k])) - Math.min(...q[1].filter(k => k !== ref).map(k => nm[k])));
  for (const [g, set] of gl){
    if (set.includes(ref)){
      if (set.length < 2) continue;
      vsrc.filter(e => set.includes(e.a)).sort((p, q) => (nm[p.a] || nm[p.b]) - (nm[q.a] || nm[q.b])).forEach(e => { s2 += note(e.id === -1 ? 'Terminals a and b are shorted ⟹' : `This node is tied to the reference through ${sub(e.lab)} ⟹ its voltage is known (KVL):`) + eqd(cons(e)); });
      continue;
    }
    set.sort((p, q) => nm[p] - nm[q]);
    const oas = N.el.filter(e => e.t === 'OA' && set.includes(e.a));
    if (oas.length){
      const inner = vsrc.filter(e => set.includes(e.a));
      s2 += note(`<b>${set.length === 1 ? 'Node ' + nm[set[0]] : 'Supernode (' + set.map(vn).join(', ') + ')'}</b> is the output of ${oas.map(e => sub(e.lab)).join(', ')}: the op-amp supplies whatever current is needed there, so we <b>do not write KCL</b> at it.`) + inner.map(e => eqd(cons(e))).join('');
      continue;
    }
    if (set.length === 1){ const k = kcl(set); s2 += note(`<b>At node ${nm[set[0]]}</b> (KCL: currents leaving through resistors = source currents entering):`) + eqd(k.s); }
    else {
      const k = kcl(set), inner = vsrc.filter(e => set.includes(e.a));
      s2 += note(`<b>Supernode (${set.map(vn).join(', ')})</b> — ${inner.map(e => sub(e.lab)).join(', ')} sits between two non-reference nodes, so we write KCL around the whole supernode and <b>exclude the source</b>${k.skipped.some(e => e.t === 'R') ? ' (and any resistor inside the supernode)' : ''}:`) + eqd(k.s);
      s2 += note('And the KVL equation for the source:') + inner.map(e => eqd(cons(e))).join('');
    }
  }
  N.el.filter(e => e.t === 'OA').forEach(e => {
    eqs.push({l: ladd(ladd(nv(e.p), nv(e.n), -1), lin({}, e.vos || 0)), n: 'the virtual short of ' + e.lab});
    if (e.vos){ s2 += note(`<b>${sub(e.lab)} with an input offset voltage</b> V<sub>OS</sub> = ${unit(e.vos, 'V')}: no current flows into the inputs, and the output moves until v<sub>+</sub> + V<sub>OS</sub> = v<sub>−</sub>:`) + eqd(`${vn(e.p)} + ${pn(e.vos)} = ${vn(e.n)}`); return; }
    s2 += note(`<b>Ideal op-amp ${sub(e.lab)}</b>: no current flows into its inputs (so they are left out of every KCL above), and the two inputs sit at the same voltage — the <b>virtual short</b>:`) + eqd(`v<sub>+</sub> = v<sub>−</sub> &nbsp;⟹&nbsp; ${vn(e.p)} = ${vn(e.n)}`);
  });
  out.push(H(St('KCL at the nodes / supernodes, then KVL'), s2));
  // step 3 dependent sources
  const defs = {};
  if (N.ctrls.length){
    let s3 = '';
    N.ctrls.forEach(q => {
      const d = ladd(nv(q.c.a), nv(q.c.b), -1);
      const dd = q.c.b === ref ? vn(q.c.a) : q.c.a === ref ? `${MINUS}${vn(q.c.b)}` : `${vn(q.c.a)} ${MINUS} ${vn(q.c.b)}`;
      if (q.kind === 'v'){ defs[q.key] = d; s3 += eqd(`${q.html} = ${dd}`) ; }
      else { defs[q.key] = lsc(d, 1 / q.c.val); s3 += eqd(`${q.html} = ${fr(dd, Rd(q.c))}`); }
    });
    out.push(H(St('Controlling variables in terms of node voltages'), note('Dependent sources: express each controlling variable in node voltages and substitute it into the equations (' + N.ctrls.map(q => 'the + of ' + q.html + ' is at terminal a of ' + sub(q.c.lab)).join(', ') + '):') + s3));
  }
  // step 4 standard form + solve
  const vars = ord.map(vk), E = eqs.map(q => lsubst(q.l, defs));
  let s4 = note('Rearranging every equation into standard form:') + eqd(E.map(l => lhtml(l, vh)).join('<br>'));
  if (E.length !== vars.length) s4 += note(`<b class="err">The number of equations (${E.length}) does not match the number of unknowns (${vars.length}).</b>`);
  const sb = vars.length && E.length === vars.length ? solveBlock(E, vars, vh, ' V') : {x: vars.length ? null : [], html: ''};
  out.push(H(St('Standard form &amp; solve'), s4 + sb.html));
  const R = mna(N, ref);
  if (sb.x && R){
    const bad = ord.some((k, j) => Math.abs(sb.x[j] - R.v[k]) > 1e-6 * Math.max(1, Math.abs(R.v[k])));
    out.push(H(St('Other voltages, currents &amp; power'), ctrlNote(N, R) + resultTable(N, R) + (bad ? note('<b class="err">Warning: the step-by-step result differs from the reference solution.</b>') : '')));
  }
  return {html: out.join(''), ref, nm, R: sb.x ? R : null, eqs: eqs.map((q, i) => ({l: E[i], n: q.n})), vars, defs};
}

// ====================================================================================
// MESH
// ====================================================================================
function faces(N){
  const G = N.geo, adj = new Map(), V = new Map();
  const edges = G.wedges.map(([a, b]) => ({a, b, e: null})).concat(N.el.filter(e => e.t !== 'OA' && e.pa && e.pb).map(e => ({a: e.pa, b: e.pb, e})));
  // crossing check (axis-aligned)
  const hz = x => x.a.y === x.b.y;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++){
    const p = edges[i], q = edges[j]; if (hz(p) === hz(q)) continue;
    const h = hz(p) ? p : q, v = hz(p) ? q : p;
    const x = v.a.x, y = h.a.y;
    const inH = x > Math.min(h.a.x, h.b.x) && x < Math.max(h.a.x, h.b.x), inV = y > Math.min(v.a.y, v.b.y) && y < Math.max(v.a.y, v.b.y);
    const atH = x >= Math.min(h.a.x, h.b.x) && x <= Math.max(h.a.x, h.b.x), atV = y >= Math.min(v.a.y, v.b.y) && y <= Math.max(v.a.y, v.b.y);
    if ((inH && inV) || (inH && atV && h.e) || (inV && atH && v.e)) return {err: 'Two wires (or a wire and a part) cross without a junction — mesh analysis needs a planar drawing. Move the wire or use Nodal.'};
  }
  const hes = [];
  edges.forEach((x, i) => {
    [[x.a, x.b, 1], [x.b, x.a, -1]].forEach(([u, w, d]) => {
      const h = {u: K(u), w: K(w), ang: Math.atan2(w.y - u.y, w.x - u.x), e: x.e, d, i};
      hes.push(h); if (!adj.has(h.u)) adj.set(h.u, []); adj.get(h.u).push(h);
      V.set(K(u), u);
    });
  });
  adj.forEach(l => l.sort((p, q) => p.ang - q.ang));
  const twin = h => adj.get(h.w).find(t => t.i === h.i && t.w === h.u);
  const used = new Set(), F = [];
  for (const h0 of hes){
    if (used.has(h0)) continue;
    const cyc = []; let h = h0, guard = 0;
    while (!used.has(h) && guard++ < 10000){
      used.add(h); cyc.push(h);
      const L = adj.get(h.w), t = twin(h), j = L.indexOf(t);
      h = L[(j - 1 + L.length) % L.length];
    }
    let A = 0, cx = 0, cy = 0;
    cyc.forEach(h => { const p = V.get(h.u), q = V.get(h.w), c = p.x * q.y - q.x * p.y; A += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c; });
    F.push({cyc, A: A / 2, cx: A ? cx / (3 * A) : 0, cy: A ? cy / (3 * A) : 0});
  }
  // components → outer face = max |area|
  const comp = new Map(); let nc = 0;
  const vis = new Set();
  for (const k of V.keys()){
    if (vis.has(k)) continue; const st = [k]; vis.add(k);
    while (st.length){ const u = st.pop(); comp.set(u, nc); for (const h of adj.get(u) || []) if (!vis.has(h.w)){ vis.add(h.w); st.push(h.w); } }
    nc++;
  }
  const outer = new Map();
  F.forEach(f => { const c = comp.get(f.cyc[0].u), o = outer.get(c); if (!o || Math.abs(f.A) > Math.abs(o.A)) outer.set(c, f); });
  const M = [];
  F.forEach(f => {
    const o = outer.get(comp.get(f.cyc[0].u));
    if (f === o || Math.abs(f.A) < 1e-9 || Math.sign(f.A) === Math.sign(o.A)) return;
    let cyc = f.cyc.map(h => ({u: h.u, e: h.e, d: h.d}));
    if (f.A < 0) cyc = [...f.cyc].reverse().map(h => ({u: h.w, e: h.e, d: -h.d})); // make it clockwise on screen (y down)
    // start at the bottom-left corner, like the lecture (… going up the left side first)
    let s0 = 0; cyc.forEach((h, i) => { const p = V.get(h.u), q = V.get(cyc[s0].u); if (p.y > q.y || (p.y === q.y && p.x < q.x)) s0 = i; });
    cyc = cyc.slice(s0).concat(cyc.slice(0, s0));
    const els = []; cyc.forEach(h => { if (h.e) els.push({e: h.e, d: h.d}); });
    const cnt = new Map(); els.forEach(x => cnt.set(x.e, (cnt.get(x.e) || 0) + 1));
    M.push({els: els.filter(x => cnt.get(x.e) === 1), cx: f.cx, cy: f.cy, A: Math.abs(f.A)});
  });
  M.sort((p, q) => (Math.round(p.cy / 80) - Math.round(q.cy / 80)) || (p.cx - q.cx));
  M.forEach((m, i) => m.n = i + 1);
  return {M};
}

function mesh(N, o = {}){
  if (!ok(N)) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  if (!N.el.length) return {html: ''};
  if (N.el.some(e => e.t === 'OA')) return {html: err('Op-amp circuits are solved with <b>Nodal</b> analysis: the op-amp output current is an extra unknown that mesh equations cannot write. Switch to the Nodal tab.')};
  const fc = faces(N);
  if (fc.err) return {html: note('<b class="err">' + fc.err + '</b>')};
  const M = fc.M, sym = !!o.sym;
  if (!M.length) return {html: err('No closed loops: all currents = 0')};
  const ik = m => 'i' + m.n, ih = key => key[0] === '@' ? N.ctrls.find(q => q.key === key).html : (mn => mn ? sub(mn) : `i<sub>${key.slice(1)}</sub>`)((o.names || [])[key.slice(1) - 1]);
  const Rd = e => sym ? sub(e.lab) : num(e.val), Vd = e => sym ? sub(e.lab) : pn(e.val), depd = e => `${num(e.k)}${N.ctrls[e.cv].html}`;
  // sides of every element
  const side = new Map(); N.el.forEach(e => side.set(e, []));
  M.forEach(m => m.els.forEach(x => side.get(x.e).push({m, d: x.d})));
  const icur = e => side.get(e).reduce((l, s) => ladd(l, lin({[ik(s.m)]: s.d})), lin()); // current a→b
  const icurH = e => { const s = side.get(e); if (!s.length) return '0'; return s.map((q, i) => (q.d < 0 ? (i ? ` ${MINUS} ` : MINUS) : (i ? ' + ' : '')) + ih(ik(q.m))).join(''); };
  const out = [];
  let sn = 0; const St = t => `Step ${++sn} — ${t}`;
  out.push(H(St('Mesh currents (clockwise)'), note(`The drawing has ${M.length} mesh(es); we assign a clockwise current to each: ${M.map(m => ih(ik(m))).join(', ')}. They are marked on the drawing.`)));
  // current sources → constraints / supermeshes
  const gp = M.map((m, i) => i), gf = k => gp[k] === k ? k : (gp[k] = gf(gp[k]));
  const outerG = new Set(); // groups touching the outside
  const eqs = []; let s2 = '';
  const isrc = N.el.filter(e => IT[e.t]);
  const consI = e => {
    const val = e.t === 'I' ? lin({}, e.val) : lsc(lin({[N.ctrls[e.cv].key]: 1}), e.k), d = e.t === 'I' ? Vd(e) : depd(e);
    const s = side.get(e); let txt;
    if (s.length === 1) txt = s[0].d > 0 ? `${ih(ik(s[0].m))} = ${d}` : `${ih(ik(s[0].m))} = ${MINUS}${e.t === 'I' && !sym ? pn(e.val) : d}`;
    else { const [p, q] = s[0].d > 0 ? s : [s[1], s[0]]; txt = `${ih(ik(p.m))} ${MINUS} ${ih(ik(q.m))} = ${d}`; }
    if (e.t === 'I' && !sym) txt += ' A';
    eqs.push({l: ladd(icur(e), val, -1), n: 'the source ' + e.lab});
    return txt;
  };
  for (const e of isrc){
    const s = side.get(e);
    if (!s.length) return {html: note(`<b class="err">${sub(e.lab)} is a current source in a branch with no closing loop — the circuit is impossible.</b>`)};
    if (s.length === 1){ const g = gf(s[0].m.n - 1); if (outerG.has(g)) return {html: note('<b class="err">The current sources form a cut-set — the equations are contradictory.</b>')}; outerG.add(g); }
    else { const a = gf(s[0].m.n - 1), b = gf(s[1].m.n - 1); if (a === b) return {html: note('<b class="err">A loop of current sources — the equations are dependent.</b>')}; gp[a] = b; if (outerG.has(a)){ outerG.delete(a); if (outerG.has(b)) return {html: note('<b class="err">The current sources form a cut-set.</b>')}; outerG.add(b); } }
  }
  const grp = new Map(); M.forEach((m, i) => { const g = gf(i); if (!grp.has(g)) grp.set(g, []); grp.get(g).push(m); });
  const kvl = ms => {
    const set = new Set(ms), T = []; let l = lin();
    for (const m of ms) for (const x of m.els){
      const e = x.e; if (IT[e.t]) continue;
      const other = side.get(e).find(s => s.m !== m);
      if (other && set.has(other.m)) continue;
      if (e.t === 'R'){
        T.push(other ? `${Rd(e)}(${ih(ik(m))} ${MINUS} ${ih(ik(other.m))})` : `${Rd(e)}${ih(ik(m))}`);
        l = ladd(l, lsc(ladd(lin({[ik(m)]: 1}), other ? lin({[ik(other.m)]: 1}) : lin(), -1), e.val));
      } else {
        const val = e.t === 'V' ? lin({}, e.val) : lsc(lin({[N.ctrls[e.cv].key]: 1}), e.k), d = e.t === 'V' ? Vd(e) : depd(e);
        T.push((x.d > 0 ? '+' : MINUS) + ' ' + d); l = ladd(l, val, x.d);
      }
    }
    eqs.push({l, n: ms.length === 1 ? 'mesh ' + ms[0].n : 'supermesh ' + ms.map(m => m.n).join('-')});
    return T.map((t, i) => i === 0 ? t.replace(/^\+ /, '').replace(/^\u2212 /, MINUS) : (/^[+−] /.test(t) ? t : '+ ' + t)).join(' ').replace(/ \+ −/g, ` ${MINUS}`) + ' = 0';
  };
  for (const [g, ms] of grp){
    const own = isrc.filter(e => side.get(e).some(s => ms.includes(s.m)));
    if (outerG.has(g)){
      own.forEach(e => { s2 += note(`${sub(e.lab)} is a current source ${side.get(e).length === 1 ? 'on the outer boundary of mesh ' + side.get(e)[0].m.n + ' ⟹ that mesh current is known:' : 'shared by two meshes:'}`) + eqd(consI(e)); });
      continue;
    }
    if (ms.length === 1) s2 += note(`<b>Mesh ${ms[0].n}</b> — KVL: the sum of voltage drops going around with ${ih(ik(ms[0]))} is zero:`) + eqd(kvl(ms));
    else {
      s2 += note(`<b>Supermesh (meshes ${ms.map(m => m.n).join(', ')})</b> — ${own.map(e => sub(e.lab)).join(', ')} is a shared current source, so we write KVL around the supermesh and <b>exclude the source</b>:`) + eqd(kvl(ms));
      s2 += note('And the constraint from the current source:') + own.map(e => eqd(consI(e))).join('');
    }
  }
  out.push(H(St('KVL around meshes / supermeshes, then current-source constraints'), s2));
  const defs = {}; let badC = null;
  if (N.ctrls.length){
    let s3 = '';
    N.ctrls.forEach(q => {
      if (!side.has(q.c)) side.set(q.c, []);
      const i = icur(q.c), ih0 = icurH(q.c), many = side.get(q.c).length > 1;
      if (q.c.t !== 'R'){ defs[q.key] = lin(); badC = q; return; }
      if (q.kind === 'i'){ defs[q.key] = i; s3 += eqd(`${q.html} = ${ih0}`); }
      else { defs[q.key] = lsc(i, q.c.val); s3 += eqd(`${q.html} = ${Rd(q.c)}${many ? '(' + ih0 + ')' : ih0}`); }
    });
    out.push(H(St('Controlling variables in terms of mesh currents'), note(N.ctrls.map(q => q.html + ' flows from a to b in ' + sub(q.c.lab)).join(', ') + ':') + s3));
  }
  if (badC) return {html: err(`${badC.html} is measured across ${sub(badC.c.lab)}, which is not a resistor, so mesh currents alone cannot express it. Use the Nodal tab.`)};
  const vars = M.map(ik), E = eqs.map(q => lsubst(q.l, defs));
  let s4 = note('Rearranging into standard form:') + eqd(E.map(l => lhtml(l, ih)).join('<br>'));
  if (E.length !== vars.length) s4 += note(`<b class="err">The number of equations (${E.length}) does not match the number of unknowns (${vars.length}).</b>`);
  const sb = E.length === vars.length ? solveBlock(E, vars, ih, ' A') : {x: null, html: ''};
  out.push(H(St('Standard form &amp; solve'), s4 + sb.html));
  const R = mna(N);
  if (sb.x && R){
    const val = {}; vars.forEach((k, j) => val[k] = sb.x[j]);
    const br = N.el.filter(e => !e.hide).map(e => { const l = icur(e); let s = 0; for (const k in l.t) s += l.t[k] * val[k]; return {e, s}; });
    const bad = br.some(({e, s}) => side.get(e).length && Math.abs(s - R.I[e.id]) > 1e-6 * Math.max(1, Math.abs(R.I[e.id])));
    const brs = br.filter(x => side.get(x.e).length).map(({e, s}) => `i<sub>${esc(e.lab)}</sub> = ${icurH(e)} = ${unit(s, 'A')}`).join('<br>');
    out.push(H(St('Branch currents, voltages &amp; power'), note('Each branch current (a → b) is the sum of the mesh currents flowing through it:') + eqd(brs) + ctrlNote(N, R) + resultTable(N, R) + (bad ? note('<b class="err">Warning: the step-by-step result differs from the reference solution.</b>') : '')));
  }
  return {html: out.join(''), M, R: sb.x ? R : null, eqs: eqs.map((q, i) => ({l: E[i], n: q.n})), vars, defs};
}

// ====================================================================================
// SERIES / PARALLEL reduction with division back-substitution
// ====================================================================================
let RN = 0;
const KN = {R: 'resistor', L: 'inductor', C: 'capacitor'};
function reduce(edges, pa, pb, kind = 'R', opt = {}){
  let dyN = 0;
  // edges: {a,b,R,name,leaf?,kids?} ; ports pa,pb protected. returns {root, steps[], err}
  // kind R / L: series adds, parallel is the reciprocal sum; kind C (value in .R): the other way round
  let E = edges.map(e => Object.assign({}, e)); const steps = [];
  const U = {R: 'Ω', L: 'H', C: 'F'}[kind];
  const nm = () => kind + '<sub>' + String.fromCharCode(97 + (RN++ % 26)) + '</sub>';
  const sumOf = l => l.reduce((s, e) => s + e.R, 0), recOf = l => 1 / l.reduce((s, e) => s + 1 / e.R, 0);
  const nv = x => kind === 'R' ? num(x) : unit(x, U); // µF / mH values read better with their prefix
  const sumTxt = (l, v) => `${l.map(e => e.name).join(' + ')} = ${l.map(e => nv(e.R)).join(' + ')} = <b>${unit(v, U)}</b>`;
  const recTxt = (l, v) => `${l.length === 2 ? fr(l[0].name + '·' + l[1].name, l[0].name + ' + ' + l[1].name) + ' = ' + fr(nv(l[0].R) + ' × ' + nv(l[1].R), nv(l[0].R) + ' + ' + nv(l[1].R)) : fr('1', l.map(e => fr('1', nv(e.R))).join(' + '))} = <b>${unit(v, U)}</b>`;
  for (let guard = 0; guard < 500; guard++){
    // shorted resistors
    const sh = E.find(e => e.a === e.b);
    if (sh){ E = E.filter(e => e !== sh); steps.push(`${sh.name} has both ends on the same node (shorted) ⟹ no current, remove it.`); continue; }
    // parallel
    const byPair = new Map(); E.forEach(e => { const k = Math.min(e.a, e.b) + '|' + Math.max(e.a, e.b); if (!byPair.has(k)) byPair.set(k, []); byPair.get(k).push(e); });
    const par = [...byPair.values()].find(l => l.length > 1);
    if (par){
      const R = kind === 'C' ? sumOf(par) : recOf(par), n = {a: par[0].a, b: par[0].b, R, name: nm(), kind: 'p', kids: par.map(e => ({e, f: e.a === par[0].a ? 1 : -1}))};
      E = E.filter(e => !par.includes(e)); E.push(n);
      steps.push(`${n.name} = ${par.map(e => e.name).join(' ∥ ')} = ${kind === 'C' ? sumTxt(par, R) : recTxt(par, R)} <span class="mut">(parallel)</span>`);
      continue;
    }
    // series / dangling
    const deg = new Map(); E.forEach(e => { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); });
    let done = false;
    for (const [k, d] of deg){
      if (k === pa || k === pb) continue;
      if (d === 1){ const e = E.find(x => x.a === k || x.b === k); E = E.filter(x => x !== e); steps.push(`${e.name} has an open end ⟹ no current flows in it.`); done = true; break; }
      if (d === 2){
        const [p, q] = E.filter(x => x.a === k || x.b === k);
        const pf = p.b === k ? 1 : -1, qf = q.a === k ? 1 : -1; // orient p: x→k, q: k→y
        const x = pf > 0 ? p.a : p.b, y = qf > 0 ? q.b : q.a;
        const n = {a: x, b: y, R: kind === 'C' ? recOf([p, q]) : p.R + q.R, name: nm(), kind: 's', kids: [{e: p, f: pf}, {e: q, f: qf}]};
        E = E.filter(e => e !== p && e !== q); E.push(n);
        steps.push(`${n.name} = ${kind === 'C' ? `${p.name} in series with ${q.name} = ` + recTxt([p, q], n.R) : `${p.name} + ${q.name} = ${nv(p.R)} + ${nv(q.R)} = <b>${unit(n.R, U)}</b>`} <span class="mut">(series)</span>`);
        done = true; break;
      }
    }
    if (done) continue;
    // stuck on a bridge: replace a Δ by its Y (or a Y by its Δ) and go on
    if (opt.dy !== false && E.length > 1){
      const zz = e => kind === 'C' ? 1 / e.R : e.R, back = z => kind === 'C' ? 1 / z : z;
      const at = (x, y) => E.find(e => (e.a === x && e.b === y) || (e.a === y && e.b === x));
      const ns = [...new Set(E.flatMap(e => [e.a, e.b]))]; let tri = null;
      for (let i = 0; i < ns.length && !tri; i++) for (let j = i + 1; j < ns.length && !tri; j++) for (let k = j + 1; k < ns.length && !tri; k++){ const A = at(ns[i], ns[j]), B = at(ns[j], ns[k]), C0 = at(ns[i], ns[k]); if (A && B && C0) tri = [ns[i], ns[j], ns[k], A, B, C0]; }
      const star = !tri && [...deg].find(([k, d]) => d === 3 && k !== pa && k !== pb);
      if (tri || star){
        dyN++;
        if (tri){
          const [x, y, z, A, B, C0] = tri, s = zz(A) + zz(B) + zz(C0), o = 1e6 + dyN;
          const mk = (n, p, q) => ({a: n, b: o, R: back(zz(p) * zz(q) / s), name: nm(), from: [p, q]}), T = [mk(x, A, C0), mk(y, A, B), mk(z, B, C0)];
          E = E.filter(e => e !== A && e !== B && e !== C0).concat(T);
          steps.push(`<b>Δ → Y</b>: ${[A, B, C0].map(e => e.name).join(', ')} form a Δ. Each Y ${KN[kind]} = product of the two Δ sides that meet at its corner ÷ sum of the three${kind === 'C' ? ' (worked with 1/C)' : ''}:<br>` + T.map(e => kind === 'C' ? `${e.name} = <b>${unit(e.R, U)}</b>` : `${e.name} = ${fr(e.from.map(q => q.name).join('·'), [A, B, C0].map(q => q.name).join(' + '))} = ${fr(e.from.map(q => nv(q.R)).join(' × '), nv(s))} = <b>${unit(e.R, U)}</b>`).join('<br>'));
        } else {
          const o = star[0], L3 = E.filter(e => e.a === o || e.b === o), oth = e => e.a === o ? e.b : e.a, [p, q, w] = L3, P = zz(p) * zz(q) + zz(q) * zz(w) + zz(w) * zz(p);
          const mk = (e, f, g) => ({a: oth(e), b: oth(f), R: back(P / zz(g)), name: nm(), opp: g}), T = [mk(p, q, w), mk(q, w, p), mk(w, p, q)];
          E = E.filter(e => !L3.includes(e)).concat(T);
          steps.push(`<b>Y → Δ</b>: ${L3.map(e => e.name).join(', ')} meet at one point. Each Δ side = (R<sub>1</sub>R<sub>2</sub> + R<sub>2</sub>R<sub>3</sub> + R<sub>3</sub>R<sub>1</sub>) ÷ the opposite Y ${KN[kind]}:<br>` + T.map(e => kind === 'C' ? `${e.name} = <b>${unit(e.R, U)}</b>` : `${e.name} = ${fr(num(P), nv(e.opp.R))} = <b>${unit(e.R, U)}</b>`).join('<br>'));
        }
        continue;
      }
    }
    break;
  }
  if (pa === pb) return {root: null, R: 0, steps, short: true};
  const between = E.filter(e => (e.a === pa && e.b === pb) || (e.a === pb && e.b === pa));
  if (E.length === 1 && between.length === 1) return {root: E[0], R: E[0].R, steps, dy: dyN};
  if (!E.length) return {root: null, R: Infinity, steps, open: true};
  return {root: null, steps, err: 'This circuit could not be reduced with series, parallel and Δ–Y steps — use Nodal or Mesh.'};
}
function seriesParallel(N, o = {}){
  if (!ok(N)) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  RN = 0;
  if (N.el.some(e => e.t === 'OA')) return {html: err('Op-amp circuits are not series/parallel networks — use the Nodal tab.')};
  const srcs = N.el.filter(e => e.t !== 'R');
  const indep = srcs.filter(e => e.t === 'V' || e.t === 'I');
  const out = [];
  let pa, pb, src = null, why, sn = 0; const St = t => `Step ${++sn} — ${t}`;
  if (o.ports){ [pa, pb] = o.ports; why = o.why || 'Equivalent resistance between terminals a and b.'; if (srcs.length) return {html: err('Sources must be off')}; }
  else {
    if (srcs.length !== 1 || indep.length !== 1) return {html: err('Needs exactly one independent source')};
    src = indep[0]; pa = src.a; pb = src.b; why = `Equivalent resistance seen by the source ${sub(src.lab)}.`;
  }
  const r = reduce(N.el.filter(e => e.t === 'R').map(e => ({a: e.a, b: e.b, R: e.val, name: sub(e.lab), src: e})), pa, pb);
  out.push(H(St('Series / parallel reduction'), note(why) + (r.steps.length ? eqd(r.steps.join('<br>')) : '')));
  if (r.err) return {html: out.join('') + note('<b class="err">' + r.err + '</b>'), Req: null};
  if (r.short || r.open || !r.root){ out.push(note(r.short ? 'The terminals are shorted together: R<sub>eq</sub> = 0.' : 'There is no path between the terminals: R<sub>eq</sub> = ∞ (open).')); return {html: out.join(''), Req: r.short ? 0 : Infinity}; }
  out.push(eqd(`R<sub>eq</sub> = <b>${unit(r.R, 'Ω')}</b>`));
  if (!src) return {html: out.join(''), Req: r.R};
  // step 2: source quantities
  let v;
  if (src.t === 'V'){ v = src.val; const i = v / r.R; out.push(H(St('Source current (Ohm’s law)'), eqd(`i = ${fr(sub(src.lab), 'R<sub>eq</sub>')} = ${fr(num(v), num(r.R))} = <b>${unit(i, 'A')}</b>`))); }
  else { v = src.val * r.R; out.push(H(St('Voltage across the source (Ohm’s law)'), eqd(`v = ${sub(src.lab)} · R<sub>eq</sub> = ${num(src.val)} × ${num(r.R)} = <b>${unit(v, 'V')}</b>`))); }
  if (r.dy){ // a Δ–Y step replaces real resistors, so division cannot walk back through it: use the original circuit
    const R = mna(N);
    out.push(H(St('Back to the original circuit'), note('A Δ–Y step keeps the voltages and currents at its three corners but not inside it, so the element values come from KCL on the original circuit:') + (R ? resultTable(N, R) : '')));
    return {html: out.join(''), Req: r.R, R, dy: r.dy};
  }
  // orientation: root a→b vs source terminals (V: +a; I: current pushed into b)
  let vroot = r.root.a === pa ? v : -v;
  if (src.t === 'I') vroot = -vroot; // current source drives current into its b terminal → node b is the high side
  const dv = {s: [], leaf: []};
  const walk = (node, vv) => { if (!node.kind){ dv.leaf.push({e: node.src, v: vv * (node.a === node.src.a ? 1 : -1)}); return; } divide2(node, vv); };
  const divide2 = (node, vv) => {
    if (node.kind === 's'){
      const tot = node.kids.map(k => k.e.name).join(' + ');
      node.kids.forEach(k => { const vk = vv * k.e.R / node.R * k.f; dv.s.push(`v<sub>${k.e.name.replace(/<\/?sub>/g, '')}</sub> = ${fr(k.e.name, tot)} · v<sub>${node.name.replace(/<\/?sub>/g, '')}</sub> = ${fr(num(k.e.R), num(node.R))} × ${num(Math.abs(vv))} = <b>${unit(Math.abs(vk), 'V')}</b> <span class="mut">voltage division</span>`); walk(k.e, vk); });
    } else {
      const i = vv / node.R, two = node.kids.length === 2;
      node.kids.forEach((k, j) => {
        const ik = i * node.R / k.e.R, oo = node.kids[1 - j];
        dv.s.push(`i<sub>${k.e.name.replace(/<\/?sub>/g, '')}</sub> = ${two ? fr(oo.e.name, k.e.name + ' + ' + oo.e.name) + ' · i<sub>' + node.name.replace(/<\/?sub>/g, '') + '</sub> = ' + fr(num(oo.e.R), num(k.e.R + oo.e.R)) : fr(node.name, k.e.name) + ' · i<sub>' + node.name.replace(/<\/?sub>/g, '') + '</sub> = ' + fr(num(node.R), num(k.e.R))} × ${num(Math.abs(i))} = <b>${unit(Math.abs(ik), 'A')}</b> <span class="mut">current division</span>`);
        walk(k.e, vv * k.f);
      });
    }
  };
  walk(r.root, vroot);
  if (dv.s.length) out.push(H(St('Back to the original circuit: voltage &amp; current division'), note(`Working back step by step: series elements divide the voltage, parallel elements divide the current (v<sub>${r.root.name.replace(/<\/?sub>/g, '')}</sub> = ${unit(Math.abs(vroot), 'V')}).`) + eqd(dv.s.join('<br>'))));
  const R = mna(N);
  if (R) out.push(H(St('Results'), resultTable(N, R)));
  return {html: out.join(''), Req: r.R, R};
}

// ====================================================================================
// THÉVENIN / NORTON + maximum power
// ====================================================================================
function equivSVG(kind, Vt, Rt, In){
  const t = (x, y, s, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
  if (kind === 't') return `<svg class="eqv" viewBox="0 0 230 120"><path d="M40 30V45M40 75V95H190M40 30H70l5-8 10 16 10-16 10 16 10-16 10 16 5-8H190"/><circle cx="40" cy="60" r="15"/><path d="M40 50v6M37 53h6M37 67h6"/><circle class="o" cx="190" cy="30" r="4"/><circle class="o" cx="190" cy="95" r="4"/>${t(100, 16, 'R<tspan baseline-shift="sub" font-size="9">t</tspan> = ' + unit(Rt, 'Ω'))}${t(18, 64, 'V<tspan baseline-shift="sub" font-size="9">t</tspan>', 'end')}${t(40, 115, unit(Vt, 'V'))}${t(204, 34, 'a', 'start')}${t(204, 99, 'b', 'start')}</svg>`;
  return `<svg class="eqv" viewBox="0 0 230 120"><path d="M40 20V45M40 75V100H190M40 20H190M120 20V40l-8 4 16 8-16 8 16 8-16 8 8 4V100"/><circle cx="40" cy="60" r="15"/><path d="M40 70V50M35 55l5-6 5 6"/><circle class="o" cx="190" cy="20" r="4"/><circle class="o" cx="190" cy="100" r="4"/>${t(18, 64, 'I<tspan baseline-shift="sub" font-size="9">n</tspan>', 'end')}${t(40, 116, unit(In, 'A'))}${t(134, 64, unit(Rt, 'Ω'), 'start')}${t(204, 24, 'a', 'start')}${t(204, 104, 'b', 'start')}</svg>`;
}
function thevenin(N, o = {}){
  if (!ok(N)) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  const load = o.load ? N.el.find(e => e.id === o.load) : null;
  let pa, pb;
  if (load){ pa = load.a; pb = load.b; }
  else if (N.term.a != null && N.term.b != null){ pa = N.term.a; pb = N.term.b; }
  else return {html: err('Tap a resistor in the drawing to make it the load R<sub>L</sub> (or place terminals a and b)')};
  if (pa === pb) return {html: note('<b class="err">Terminals a and b are on the same node.</b>')};
  const out = [], sym = !!o.sym;
  const lab = load ? sub(load.lab) : 'a-b';
  const N0 = variant(N, M => { if (load) M.el = M.el.filter(e => e.id !== load.id); });
  if (!ok(N0)) return {html: note('<b class="err">' + (load && N.el.some(e => DEP[e.t] && e.ctl === load.lab) ? 'The load itself controls a dependent source, so it cannot be removed. Pick other terminals.' : N0.msgs.join('<br>')) + '</b>')};
  const hasDep = N0.el.some(e => DEP[e.t] || e.t === 'OA'), hasInd = N0.el.some(e => e.t === 'V' || e.t === 'I');
  out.push(note(load ? `Remove ${lab} and find the equivalent seen at its terminals: a = first terminal of ${lab}, b = the other.` : 'Equivalent between terminals a and b.'));
  // (a) open circuit
  const Ro = mna(N0, pb);
  if (!Ro){
    // the load sits in a cut-set with current sources: with it removed a current source has no path
    const full = load ? mna(N) : null;
    if (full){
      const iL = full.I[load.id];
      return {html: out.join('') + note(`<b>No Thévenin equivalent here.</b> With ${lab} removed, a current source is left with no path, so the open-circuit voltage is unbounded (R<sub>t</sub> → ∞). The rest of the circuit acts on ${lab} as an <b>ideal current source</b> (Norton with R<sub>n</sub> = ∞):`) +
        eqd(`I<sub>n</sub> = i<sub>L</sub> = <b>${unit(iL, 'A')}</b> whatever the value of ${lab}<br>v<sub>L</sub> = i<sub>L</sub>·R<sub>L</sub> = <b>${unit(iL * load.val, 'V')}</b>, P<sub>L</sub> = <b>${unit(iL * iL * load.val, 'W')}</b> (grows without limit with R<sub>L</sub>: no maximum-power point)`), Vt: NaN, Rt: Infinity, In: iL, isc: iL};
    }
    return {html: out.join('') + note('<b class="err">The circuit without the load cannot be solved (a floating part or an open current source).</b>')};
  }
  const Vt = Ro.v[pa] - Ro.v[pb];
  const nd = nodal(N0, {sym, ref: pb});
  out.push(H('a — Open-circuit voltage V<sub>t</sub> = v<sub>oc</sub>', note('Solve the circuit with the terminals open (b is the reference):') + `<details><summary>Nodal steps for the open-circuit case</summary>${nd.html}</details>` + eqd(`V<sub>t</sub> = v<sub>oc</sub> = v<sub>a</sub> ${MINUS} v<sub>b</sub> = <b>${unit(Vt, 'V')}</b>`)));
  // (b) short circuit
  const N1 = variant(N0, M => M.el.push({id: -1, t: 'V', lab: 'SC', a: pa, b: pb, val: 0, hide: true}));
  const Rs = mna(N1, pb), isc = Rs ? Rs.I[-1] : NaN;
  out.push(H('b — Short-circuit current I<sub>n</sub> = i<sub>sc</sub>', note('Short terminals a and b with a wire and find the current through it from a to b:') + `<details><summary>Nodal steps for the short-circuit case</summary>${nodal(N1, {sym, ref: pb}).html}</details>` + eqd(`I<sub>n</sub> = i<sub>sc</sub> = <b>${unit(isc, 'A')}</b>`)));
  // (c) Rt
  let Rt, sc = '';
  const zeroed = variant(N0, M => { M.el = M.el.filter(e => e.t !== 'I').map(e => e.t === 'V' ? Object.assign(e, {val: 0}) : e); });
  if (!hasDep){
    // merge shorted nodes (V sources) and reduce
    const p = [...Array(N.n).keys()], f = k => p[k] === k ? k : (p[k] = f(p[k]));
    zeroed.el.filter(e => e.t === 'V').forEach(e => { p[f(e.a)] = f(e.b); });
    RN = 0;
    const r = reduce(zeroed.el.filter(e => e.t === 'R').map(e => ({a: f(e.a), b: f(e.b), R: e.val, name: sub(e.lab)})), f(pa), f(pb));
    sc = note('Turn off the independent sources (V → short, I → open) and look in from the terminals:') + (r.steps.length ? eqd(r.steps.join('<br>')) : '');
    if (r.err || r.root == null){
      const Rt2 = testSource(zeroed, pa, pb); Rt = Rt2;
      sc += note(r.err ? 'Not series/parallel, so we use a test source: inject 1 A between a and b and compute the voltage.' : '') + eqd(`R<sub>t</sub> = <b>${unit(Rt, 'Ω')}</b>`);
    } else { Rt = r.R; sc += eqd(`R<sub>t</sub> = <b>${unit(Rt, 'Ω')}</b>`); }
    sc += `<details><summary>Second route: the 1 A test source</summary>${note(`With the independent sources off, push I<sub>t</sub> = 1 A into terminal a (out of b) and solve for the voltage between them:`)}${eqd(`v<sub>ab</sub> = ${unit(testSource(zeroed, pa, pb), 'V')} &nbsp;⟹&nbsp; R<sub>t</sub> = ${fr('v<sub>ab</sub>', '1 A')} = <b>${unit(testSource(zeroed, pa, pb), 'Ω')}</b>`)}</details>`;
    if (Math.abs(isc) > EPS) sc += note(`Check: R<sub>t</sub> = ${fr('v<sub>oc</sub>', 'i<sub>sc</sub>')} = ${fr(num(Vt), num(isc))} = ${unit(Vt / isc, 'Ω')} ✓`);
    out.push(H('c — Thévenin resistance R<sub>t</sub>', sc));
  } else if (hasInd && Math.abs(isc) > EPS){
    Rt = Vt / isc;
    out.push(H('c — Thévenin resistance R<sub>t</sub>', note('There are dependent sources, which cannot be turned off, so we use step 2 of the procedure:') + eqd(`R<sub>t</sub> = ${fr('V<sub>t</sub>', 'I<sub>n</sub>')} = ${fr(num(Vt), num(isc))} = <b>${unit(Rt, 'Ω')}</b>`)));
  } else {
    Rt = testSource(zeroed, pa, pb);
    out.push(H('c — Thévenin resistance R<sub>t</sub> (test source)', note('No independent sources (or i<sub>sc</sub> = 0) and the dependent sources stay on: inject a 1 A test current into a and compute v<sub>ab</sub>; R<sub>t</sub> = v<sub>ab</sub> / 1 A.') + eqd(`R<sub>t</sub> = <b>${unit(Rt, 'Ω')}</b>`)));
  }
  if (!isFinite(Rt)) return {html: out.join('') + note('<b class="err">Could not compute R<sub>t</sub> (open terminals or a floating circuit).</b>')};
  const In = Math.abs(Rt) > EPS ? Vt / Rt : isc;
  out.push(H('Thévenin &amp; Norton equivalents', `<div class="eqvs"><div>${equivSVG('t', Vt, Rt)}<div class="mut">Thévenin: V<sub>t</sub> in series with R<sub>t</sub></div></div><div>${equivSVG('n', Vt, Rt, In)}<div class="mut">Norton: I<sub>n</sub> in parallel with R<sub>t</sub> (I<sub>n</sub> = V<sub>t</sub>/R<sub>t</sub>)</div></div></div>`));
  let mp = '';
  if (Rt > EPS){
    const Pm = Vt * Vt / (4 * Rt);
    mp = eqd(`R<sub>L</sub> = R<sub>t</sub> = <b>${unit(Rt, 'Ω')}</b><br>P<sub>max</sub> = ${fr('V<sub>t</sub><sup>2</sup>', '4R<sub>t</sub>')} = ${fr(pn(Vt) + '<sup>2</sup>', '4 × ' + num(Rt))} = <b>${unit(Pm, 'W')}</b>`);
    if (load){
      const RL = load.val, iL = Vt / (Rt + RL), PL = iL * iL * RL;
      mp += note(`With the present load ${lab} = ${unit(RL, 'Ω')}:`) + eqd(`i<sub>L</sub> = ${fr('V<sub>t</sub>', 'R<sub>t</sub> + R<sub>L</sub>')} = ${fr(num(Vt), num(Rt) + ' + ' + num(RL))} = <b>${unit(iL, 'A')}</b><br>v<sub>L</sub> = i<sub>L</sub>·R<sub>L</sub> = <b>${unit(iL * RL, 'V')}</b>,  P<sub>L</sub> = <b>${unit(PL, 'W')}</b> (${num(100 * PL / Pm, 3)}% of P<sub>max</sub>)`);
    }
  } else mp = note('R<sub>t</sub> ≤ 0 (because of the dependent sources) — no positive R<sub>L</sub> gives maximum power.');
  if (!o.noMax) out.push(H('Maximum power transfer', mp));
  return {html: out.join(''), Vt, Rt, In, isc};
}
function testSource(Z, pa, pb){
  const T = variant(Z, M => M.el.push({id: -2, t: 'I', lab: 'Itest', a: pb, b: pa, val: 1, hide: true}));
  const r = mna(T, pb); return r ? r.v[pa] - r.v[pb] : NaN;
}

// ====================================================================================
// SUPERPOSITION
// ====================================================================================
function superposition(N, o = {}){
  if (!ok(N)) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  const ind = N.el.filter(e => e.t === 'V' || e.t === 'I');
  if (ind.length < 2) return {html: err('Needs 2 or more independent sources')};
  const tgt = o.target ? N.el.find(e => e.id === o.target) : null;
  const full = mna(N); if (!full) return {html: note('<b class="err">The circuit cannot be solved.</b>')};
  const ref = full.ref, {ord, nm} = nodeNames(N, ref);
  const cols = tgt ? [{h: `v<sub>${esc(tgt.lab)}</sub>`, f: R => R.Vd[tgt.id], u: 'V'}, {h: `i<sub>${esc(tgt.lab)}</sub>`, f: R => R.I[tgt.id], u: 'A'}]
    : ord.map(k => ({h: `v<sub>${nm[k]}</sub>`, f: R => R.v[k], u: 'V'}));
  const out = [];
  const sums = cols.map(() => 0), parts = []; let rows = '';
  ind.forEach((s, j) => {
    const Nk = variant(N, M => { M.el = M.el.filter(e => !(e.t === 'I' && e.id !== s.id)).map(e => (e.t === 'V' && e.id !== s.id) ? Object.assign(e, {val: 0, lab: e.lab}) : e); });
    const R = mna(Nk, ref);
    const off = ind.filter(e => e !== s).map(e => `${sub(e.lab)} ${e.t === 'V' ? '→ short' : '→ open'}`).join(', ');
    const vals = cols.map((c, i) => { const x = R ? c.f(R) : NaN; sums[i] += x; return x; }); parts.push([s.lab, vals]);
    rows += `<tr><td>${sub(s.lab)} alone</td>${vals.map((x, i) => `<td>${unit(x, cols[i].u)}</td>`).join('')}</tr>`;
    out.push(H(`(${j + 1}) ${sub(s.lab)} acting alone`, note(off) + `<details><summary>Nodal steps for this case</summary>${nodal(Nk, {sym: o.sym, ref}).html}</details>` + eqd(cols.map((c, i) => `${c.h}<sup>(${j + 1})</sup> = <b>${unit(vals[i], c.u)}</b>`).join('<br>'))));
  });
  const tot = cols.map(c => c.f(full));
  rows += `<tr class="cur"><td><b>Sum</b></td>${sums.map((x, i) => `<td><b>${unit(x, cols[i].u)}</b></td>`).join('')}</tr><tr><td class="mut">All sources together</td>${tot.map((x, i) => `<td class="mut">${unit(x, cols[i].u)}</td>`).join('')}</tr>`;
  out.push(H('Total = sum of the contributions', `<table class="t rt"><thead><tr><th></th>${cols.map(c => `<th>${c.h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`));
  return {html: out.join(''), sums, tot, parts, cols: cols.map(c => [c.h, c.u])};
}

// ====================================================================================
// DIODES & TRANSISTORS — DC operating point by assumed states (the way it is taught):
// assume each device's state, replace it by its linear model, solve, check, correct, repeat.
//   diode: ON → V_F source, OFF → open, BREAKDOWN (Zener) → V_Z source
//   BJT:   ACTIVE → V_BE source + I_C = β·I_B, SATURATION → V_BE and V_CE(sat) sources, CUTOFF → open
//   MOSFET: CUTOFF → open, SATURATION i_D = K(v_GS − V_t)², TRIODE i_D = K[2(v_GS − V_t)v_DS − v_DS²]
// ====================================================================================
const STATES = {D: d => isFinite(d.vz) ? ['on', 'off', 'z'] : ['on', 'off'], Q: () => ['act', 'sat', 'off'], M: () => ['sat', 'tri', 'off']};
const SNAME = {on: 'ON', off: 'OFF', z: 'breakdown', act: 'active', sat: 'saturation', tri: 'triode', cut: 'cutoff'};
const sname = (d, st) => d.t === 'Q' && st === 'off' ? 'cutoff' : d.t === 'M' && st === 'off' ? 'cutoff' : d.t === 'M' && st === 'sat' ? 'saturation' : SNAME[st];
function linearize(N, S, G){
  // S: state per device, G: present voltages (for the MOSFET Newton step)
  return variant(N, M => {
    N.nl.forEach((d, k) => {
      const st = S[k], id = d.id;
      if (d.t === 'D'){
        if (st === 'on') M.el.push({id, t: 'V', lab: d.lab, a: d.a, b: d.b, val: d.vf, dev: d, pa: d.pa, pb: d.pb, preA: d.pre[0], preB: d.pre[1]});
        else if (st === 'z') M.el.push({id, t: 'V', lab: d.lab, a: d.b, b: d.a, val: d.vz, dev: d, rev: true, pa: d.pb, pb: d.pa, preA: d.pre[1], preB: d.pre[0]});
      } else if (d.t === 'Q'){
        const [b, c, e] = [d.b, d.c, d.e], n = !d.pnp, [pB, pC, pE] = d.pre;
        if (st === 'off') return;
        M.el.push({id: id + 0.1, t: 'V', lab: d.lab + '·BE', a: n ? b : e, b: n ? e : b, val: d.vbe, hide: true, dev: d, preA: n ? pB : pE, preB: n ? pE : pB});
        if (st === 'act') M.el.push({id: id + 0.2, t: 'CI', lab: d.lab + '·C', a: n ? c : e, b: n ? e : c, k: d.beta, src: id + 0.1, hide: true, dev: d, preA: n ? pC : pE, preB: n ? pE : pC});
        else M.el.push({id: id + 0.2, t: 'V', lab: d.lab + '·CE', a: n ? c : e, b: n ? e : c, val: d.vsat, hide: true, dev: d, preA: n ? pC : pE, preB: n ? pE : pC});
      } else {
        if (st === 'off') return;
        const sg = d.pch ? -1 : 1, vt = sg * d.vt, Kp = d.K;
        // controlling voltages with the channel's sign: n: v_GS, v_DS;  p: v_SG, v_SD
        const [hi, lo] = d.pch ? [d.s, d.d] : [d.d, d.s];
        const vgs = G ? sg * (G[d.g] - G[d.s]) : vt + 1, vds = G ? sg * (G[d.d] - G[d.s]) : 1;
        const ov = Math.max(vgs - vt, 1e-3);
        let gm, gds, i0;
        if (st === 'sat'){ gm = 2 * Kp * ov; gds = 0; i0 = Kp * ov * ov - gm * vgs; }
        else { const vd = Math.min(Math.max(vds, 0), ov); gm = 2 * Kp * vd; gds = 2 * Kp * (ov - vd); i0 = Kp * (2 * ov * vd - vd * vd) - gm * vgs - gds * vd; }
        // current from hi to lo: i = gm·v_GS' + gds·v_DS' + i0  (v' = with the channel's sign)
        const [gp, gn] = d.pch ? [d.s, d.g] : [d.g, d.s], [dp, dn] = d.pch ? [d.s, d.d] : [d.d, d.s];
        const [pH, pL] = d.pch ? [d.pre[2], d.pre[1]] : [d.pre[1], d.pre[2]];
        M.el.push({id: id + 0.1, t: 'GV', lab: d.lab + '·gm', a: hi, b: lo, cp: gp, cn: gn, k: gm, hide: true, dev: d, preA: pH, preB: pL});
        if (gds) M.el.push({id: id + 0.2, t: 'GV', lab: d.lab + '·gds', a: hi, b: lo, cp: dp, cn: dn, k: gds, hide: true, dev: d, preA: pH, preB: pL});
        M.el.push({id: id + 0.3, t: 'I', lab: d.lab + '·I0', a: hi, b: lo, val: i0, hide: true, dev: d, preA: pH, preB: pL});
      }
    });
  });
}
// what each device does in a solution: its currents, voltages and the state its numbers point to
function devRead(N, R, S){
  const v = R.v, E = 1e-9;
  return N.nl.map((d, k) => {
    const st = S[k];
    if (d.t === 'D'){
      const vd = v[d.a] - v[d.b], id = st === 'on' ? R.I[d.id] : st === 'z' ? -R.I[d.id] : 0;
      const want = st === 'on' ? (id >= -E ? 'on' : 'off') : st === 'z' ? (-id >= -E ? 'z' : 'off') : (vd > d.vf + E ? 'on' : isFinite(d.vz) && vd < -d.vz - E ? 'z' : 'off');
      return {d, st, want, vd, id, checks: st === 'on' ? [[`I<sub>D</sub> ≥ 0`, unit(id, 'A'), id >= -E]] : st === 'z' ? [[`reverse current ≥ 0`, unit(-id, 'A'), -id >= -E]] : [[`V<sub>D</sub> &lt; V<sub>F</sub> = ${num(d.vf)} V`, unit(vd, 'V'), vd <= d.vf + E]].concat(isFinite(d.vz) ? [[`V<sub>D</sub> &gt; −V<sub>Z</sub>`, unit(vd, 'V'), vd >= -d.vz - E]] : [])};
    }
    if (d.t === 'Q'){
      const sg = d.pnp ? -1 : 1, vbe = sg * (v[d.b] - v[d.e]), vce = sg * (v[d.c] - v[d.e]);
      const ib = st === 'off' ? 0 : R.I[d.id + 0.1], ic = st === 'off' ? 0 : st === 'act' ? d.beta * ib : R.I[d.id + 0.2];
      let want = st, checks;
      if (st === 'act'){ checks = [['I<sub>B</sub> ≥ 0', unit(ib, 'A'), ib >= -E], [`V<sub>CE</sub> ≥ V<sub>CE(sat)</sub> = ${num(d.vsat)} V`, unit(vce, 'V'), vce >= d.vsat - E]]; want = ib < -E ? 'off' : vce < d.vsat - E ? 'sat' : 'act'; }
      else if (st === 'sat'){ checks = [['I<sub>B</sub> ≥ 0', unit(ib, 'A'), ib >= -E], ['I<sub>C</sub> ≥ 0', unit(ic, 'A'), ic >= -E], ['I<sub>C</sub> ≤ β·I<sub>B</sub>', `${unit(ic, 'A')} ≤ ${unit(d.beta * ib, 'A')}`, ic <= d.beta * ib + E]]; want = ib < -E ? 'off' : ic > d.beta * ib + E ? 'act' : 'sat'; }
      else { checks = [[`V<sub>BE</sub> &lt; ${num(d.vbe)} V`, unit(vbe, 'V'), vbe <= d.vbe + E]]; want = vbe > d.vbe + E ? 'act' : 'off'; }
      return {d, st, want, vbe, vce, ib, ic, ie: ib + ic, checks};
    }
    const sg = d.pch ? -1 : 1, vt = sg * d.vt, vgs = sg * (v[d.g] - v[d.s]), vds = sg * (v[d.d] - v[d.s]);
    const ov = vgs - vt, idc = st === 'off' ? 0 : st === 'sat' ? d.K * ov * ov : d.K * (2 * ov * vds - vds * vds);
    const want = ov <= E ? 'off' : vds >= ov - E ? 'sat' : 'tri';
    const P = d.pch ? ['v<sub>SG</sub>', 'v<sub>SD</sub>', '|V<sub>t</sub>|'] : ['v<sub>GS</sub>', 'v<sub>DS</sub>', 'V<sub>t</sub>'];
    const checks = st === 'off' ? [[`${P[0]} ≤ ${P[2]} = ${num(vt)} V`, unit(vgs, 'V'), ov <= E]]
      : [[`${P[0]} &gt; ${P[2]} = ${num(vt)} V`, unit(vgs, 'V'), ov > -E], st === 'sat' ? [`${P[1]} ≥ ${P[0]} − ${P[2]} = ${unit(ov, 'V')}`, unit(vds, 'V'), vds >= ov - E] : [`${P[1]} &lt; ${P[0]} − ${P[2]} = ${unit(ov, 'V')}`, unit(vds, 'V'), vds <= ov + E]];
    return {d, st, want, vgs, vds, id: idc, checks};
  });
}
function solveState(N, S){
  // MOSFETs need a few Newton steps inside their state (square law); diodes and BJTs are linear in a state
  let G = null, R = null, M = null;
  const hasM = N.nl.some(d => d.t === 'M');
  for (let it = 0; it < (hasM ? 60 : 1); it++){
    M = linearize(N, S, G);
    const R2 = mna(M, N.ref != null ? N.ref : undefined);
    if (!R2) return null;
    if (hasM && G && R2.v.every((x, k) => Math.abs(x - G[k]) < 1e-10 * (1 + Math.abs(x)))){ R = R2; break; }
    G = R2.v; R = R2;
  }
  return {R, M};
}
// diodes marked “exponential”: start from the constant-V_F answer, then V_D = n·V_T·ln(I_D/I_S + 1), solve again, repeat
const VTH = T => 1.380649e-23 * (T + 273.15) / 1.602176634e-19;
function shockley(N, op){
  const L = N.nl.map((d, k) => k).filter(k => N.nl[k].exp && op.S[k] === 'on');
  if (!L.length) return op;
  const nl = N.nl.map(d => Object.assign({}, d)), Ne = Object.assign({}, N, {nl}), it = [];
  let sol = op, rd = op.rd;
  for (let n = 0; n < 200; n++){
    let dm = 0;
    L.forEach(k => { const d = nl[k], v = d.nn * VTH(d.T) * Math.log(Math.max(rd[k].id, 1e-15) / d.Is + 1); dm = Math.max(dm, Math.abs(v - d.vf)); d.vf = v; });
    sol = solveState(Ne, op.S); if (!sol) return op;
    rd = devRead(Ne, sol.R, op.S);
    if (n < 6) it.push(L.map(k => ({lab: nl[k].lab, v: nl[k].vf, i: rd[k].id})));
    if (dm < 1e-10) break;
  }
  return {S: op.S, ...sol, rd, tried: op.tried, exp: {it, d: L.map(k => nl[k])}};
}
function opPoint(N){
  const L = N.nl, opts = L.map(d => STATES[d.t](d));
  let S = L.map(d => d.t === 'D' ? 'on' : d.t === 'Q' ? 'act' : 'sat');
  const tried = [], seen = new Set();
  const attempt = S0 => {
    const key = S0.join(','); if (seen.has(key)) return null; seen.add(key);
    const sol = solveState(N, S0); if (!sol) { tried.push({S: S0.slice(), bad: true}); return null; }
    const rd = devRead(N, sol.R, S0), good = rd.every(r => r.st === r.want);
    tried.push({S: S0.slice(), rd});
    return {sol, rd, good};
  };
  for (let it = 0; it < 30; it++){
    const a = attempt(S);
    if (a && a.good) return shockley(N, {S, ...a.sol, rd: a.rd, tried});
    if (!a) break;
    // correct one device at a time (the first that disagrees), as one would by hand
    const k = a.rd.findIndex(r => r.st !== r.want); const S2 = S.slice(); S2[k] = a.rd[k].want; S = S2;
  }
  // fall back: every combination (small circuits only)
  const total = opts.reduce((t, o) => t * o.length, 1);
  if (total <= 4096) for (let c = 0; c < total; c++){
    let r = c; const S2 = opts.map(o => { const x = o[r % o.length]; r = Math.floor(r / o.length); return x; });
    const a = attempt(S2); if (a && a.good) return shockley(N, {S: S2, ...a.sol, rd: a.rd, tried});
  }
  return {fail: true, tried};
}
const kTxt = d => `K = ½·k′·(W/L) = ${d.kp > 0 ? `½ × ${unit(d.kp, 'A/V²')} × ${num(d.wl)} = ` : ''}${unit(d.K, 'A/V²')}`; // k′ = µ·Cox
const devModel = (d, st) => {
  if (d.t === 'D') return st === 'on' ? `ON → a ${num(d.vf)} V source (V<sub>D</sub> = V<sub>F</sub>)` : st === 'z' ? `breakdown → a ${num(d.vz)} V source, cathode positive` : 'OFF → open circuit (I<sub>D</sub> = 0)';
  if (d.t === 'Q') return st === 'act' ? `active → V<sub>${d.pnp ? 'EB' : 'BE'}</sub> = ${num(d.vbe)} V, I<sub>C</sub> = β·I<sub>B</sub> (β = ${num(d.beta)})` : st === 'sat' ? `saturation → V<sub>${d.pnp ? 'EB' : 'BE'}</sub> = ${num(d.vbe)} V, V<sub>${d.pnp ? 'EC' : 'CE'}</sub> = ${num(d.vsat)} V` : 'cutoff → all currents 0';
  const P = d.pch ? 'SG' : 'GS', Q = d.pch ? 'SD' : 'DS', vt = d.pch ? '|V<sub>t</sub>|' : 'V<sub>t</sub>';
  return st === 'sat' ? `saturation → i<sub>D</sub> = K(v<sub>${P}</sub> − ${vt})², ${kTxt(d)}` : st === 'tri' ? `triode → i<sub>D</sub> = K[2(v<sub>${P}</sub> − ${vt})v<sub>${Q}</sub> − v<sub>${Q}</sub>²]` : 'cutoff → i<sub>D</sub> = 0';
};
const devKind = d => d.sub || (d.t === 'D' ? (isFinite(d.vz) ? 'Zener diode' : 'diode') : d.t === 'Q' ? (d.pnp ? 'PNP BJT' : 'NPN BJT') : (d.pch ? 'P-channel MOSFET' : 'N-channel MOSFET'));
function devTable(rd){
  return `<table class="t rt"><thead><tr><th>Device</th><th>State</th><th>Values</th></tr></thead><tbody>${rd.map(r => {
    const d = r.d; let vals;
    if (d.t === 'D') vals = `V<sub>D</sub> = ${unit(r.vd, 'V')}, I<sub>D</sub> = ${unit(r.id, 'A')}, P = ${unit(r.vd * r.id, 'W')}`;
    else if (d.t === 'Q') vals = `I<sub>B</sub> = ${unit(r.ib, 'A')}, I<sub>C</sub> = ${unit(r.ic, 'A')}, I<sub>E</sub> = ${unit(r.ie, 'A')}, V<sub>${d.pnp ? 'EB' : 'BE'}</sub> = ${unit(r.vbe, 'V')}, V<sub>${d.pnp ? 'EC' : 'CE'}</sub> = ${unit(r.vce, 'V')}`;
    else vals = `v<sub>${d.pch ? 'SG' : 'GS'}</sub> = ${unit(r.vgs, 'V')}, v<sub>${d.pch ? 'SD' : 'DS'}</sub> = ${unit(r.vds, 'V')}, i<sub>D</sub> = ${unit(r.id, 'A')}`;
    return `<tr><td>${sub(d.lab)} <span class="mut">${esc(devKind(d))}</span></td><td>${sname(d, r.st)}</td><td>${vals}</td></tr>`; }).join('')}</tbody></table>`;
}
function devicesHTML(N, op){
  const out = [];
  if (op.fail) return err('No consistent state was found for the diodes / transistors (check the supply polarities and values).');
  const L = N.nl, first = op.tried.find(t => !t.bad);
  out.push(H('Step 0 — Assume a state for every device, then check it', note('Each nonlinear device is replaced by its linear model for the assumed state; the circuit is solved; then the assumption is checked against the result. If a check fails, the state is corrected and the circuit solved again.') +
    op.tried.map((t, i) => {
      const lab = `<b>Attempt ${i + 1}:</b> ` + L.map((d, k) => `${sub(d.lab)} ${sname(d, t.S[k])}`).join(', ');
      if (t.bad) return note(lab + ' — no solution with these models.');
      const fails = t.rd.filter(r => r.st !== r.want);
      return note(lab + (fails.length ? ' — <span class="err">✗</span> ' + fails.map(r => `${sub(r.d.lab)}: ${r.checks.filter(c => !c[2]).map(c => c[0] + ' fails (' + c[1] + ')').join('; ') || 'should be ' + sname(r.d, r.want)} ⟹ try ${sname(r.d, r.want)}`).join('; ') : ' — all checks pass ✓'));
    }).join('')));
  if (op.exp) out.push(H('Exponential diode model', note('The constant drop is only the first guess. The real diode follows I<sub>D</sub> = I<sub>S</sub>(e<sup>V<sub>D</sub>/nV<sub>T</sub></sup> − 1), so V<sub>D</sub> is updated from the current and the circuit solved again until nothing changes:') +
    eqd(op.exp.d.map(d => `${sub(d.lab)}: V<sub>D</sub> = nV<sub>T</sub>·ln(I<sub>D</sub>/I<sub>S</sub> + 1), &nbsp; V<sub>T</sub> = kT/q = ${unit(VTH(d.T), 'V')} at ${num(d.T)} °C, &nbsp; I<sub>S</sub> = ${num(d.Is)} A, n = ${num(d.nn)}`).join('<br>')) +
    `<table class="t rt"><thead><tr><th>Pass</th>${op.exp.d.map(d => `<th>V<sub>${esc(d.lab)}</sub></th><th>I<sub>${esc(d.lab)}</sub></th>`).join('')}</tr></thead><tbody>${op.exp.it.map((r, i) => `<tr><td>${i + 1}</td>${r.map(q => `<td>${unit(q.v, 'V')}</td><td>${unit(q.i, 'A')}</td>`).join('')}</tr>`).join('')}</tbody></table>` +
    note('At a fixed current V<sub>F</sub> falls by about 2 mV for every °C of heating, because I<sub>S</sub> grows quickly with temperature.')));
  out.push(H('Models used', eqd(L.map((d, k) => `${sub(d.lab)}: ${devModel(d, op.S[k])}`).join('<br>'))));
  out.push(H('Check of the final state', `<table class="t rt"><thead><tr><th>Device</th><th>Condition</th><th>Value</th><th></th></tr></thead><tbody>${op.rd.flatMap(r => r.checks.map(c => `<tr><td>${sub(r.d.lab)}</td><td>${c[0]}</td><td>${c[1]}</td><td>${c[2] ? '✓' : '✗'}</td></tr>`)).join('')}</tbody></table>` + devTable(op.rd)));
  return out.join('');
}
// op-amps with supply rails: an output that would pass a rail sits on the rail instead (and the virtual short is lost)
function rails(N){
  let M = N; const sat = [];
  if (!N.el.some(e => e.t === 'OA' && (isFinite(e.vp) || isFinite(e.vn)))) return {N, sat};
  for (let k = 0; k < 12; k++){
    const R = N.nl && N.nl.length ? (opPoint(M).R) : mna(M); if (!R) break;
    const e = M.el.find(x => x.t === 'OA' && ((isFinite(x.vp) && R.Vd[x.id] > x.vp + 1e-9) || (isFinite(x.vn) && R.Vd[x.id] < x.vn - 1e-9)));
    if (!e) break;
    const want = R.Vd[e.id], v = isFinite(e.vp) && want > e.vp ? e.vp : e.vn;
    sat.push({lab: e.lab, want, v});
    M = variant(M, q => { q.el = q.el.map(x => x.id === e.id ? {id: x.id, t: 'V', lab: x.lab, a: x.a, b: x.b, val: v, pa: x.pa, pb: x.pb, preA: x.preO, satOf: x.lab} : x); });
  }
  return {N: M, sat};
}
const railsHTML = sat => sat.length ? H('Op-amp supply rails', sat.map(q => note(`With an ideal op-amp ${sub(q.lab)} would need v<sub>o</sub> = ${unit(q.want, 'V')}, which is beyond its supply. It <b class="err">saturates</b> at <b>${unit(q.v, 'V')}</b>: the output is now a fixed voltage and v<sub>+</sub> = v<sub>−</sub> no longer holds.`)).join('')) : '';
// the DC solution of any circuit: plain MNA, or the operating point when diodes / transistors are present
function dcSolve(N0){
  const rl = rails(N0), N = rl.N, out = dcSolve0(N); out.sat = rl.sat; return out;
}
function dcSolve0(N){
  if (!N.nl || !N.nl.length) return {R: mna(N), N};
  const op = opPoint(N);
  if (op.fail) return {R: null, N, op};
  return {R: op.R, N: op.M, op};
}
// method wrapper: with diodes only, the method runs on the equivalent linear circuit (ON → V_F source, OFF → open);
// with transistors the operating point is the solution (their models are not written as node equations here)
function withDevices(fn, name){
  const run = (N, o = {}) => {
    if (!N.nl || !N.nl.length || !ok(N)) return fn(N, o);
    const op = opPoint(N), head = devicesHTML(N, op);
    if (op.fail) return {html: head};
    const onlyD = N.nl.every(d => d.t === 'D');
    if (onlyD && (name === 'nodal' || name === 'mesh' || name === 'seriesParallel')){
      const Nl = linearize(N, op.S); Nl.nl = [];
      const r = fn(Nl, o);
      if (r.R || name !== 'seriesParallel') return Object.assign({}, r, {html: head + H(`The ${name === 'seriesParallel' ? 'series/parallel' : name} method on the equivalent circuit`, note('With the states above, every ON diode is a V<sub>F</sub> source and every OFF diode is removed (open):')) + r.html});
    }
    const R = op.R, M = op.M, {ord, nm} = nodeNames(N, R.ref);
    const tbl = eqd(ord.map(k => `v<sub>${nm[k]}</sub> = <b>${unit(R.v[k] - R.v[R.ref], 'V')}</b>`).join('<br>'));
    const why = name === 'nodal' ? '' : note(onlyD && name === 'seriesParallel' ? 'Series/parallel reduction needs exactly one source, and the diode model (a V<sub>F</sub> or V<sub>Z</sub> source) adds another. The node voltages below come from KCL with the diode models:' : name === 'mesh' || name === 'seriesParallel' ? 'With transistors the circuit is solved from the device models (shown above) together with KCL at the nodes:' : 'Thévenin and superposition apply to linear circuits; a diode or transistor changes its state with the rest of the circuit. Here is the DC operating point instead:');
    const hid = M.el.filter(e => e.hide && e.dev && e.dev.t !== 'D'), xp = hid.reduce((t, e) => t + R.Vd[e.id] * R.I[e.id], 0);
    return {html: head + H('Node voltages and currents', why + tbl + resultTable(M, R, xp, hid.length ? 'Transistors' : '')), R, nm, ref: R.ref};
  };
  return (N, o = {}) => {
    if (!ok(N)) return run(N, o);
    const rl = rails(N); if (!rl.sat.length) return run(N, o);
    const r = run(rl.N, o); return Object.assign({}, r, {html: railsHTML(rl.sat) + r.html});
  };
}

// ====================================================================================
// EQUIVALENT between terminals a and b: only resistors, only capacitors or only inductors
// ====================================================================================
const KNAME = {R: 'resistance', C: 'capacitance', L: 'inductance'};
function equivalent(N){
  if (N.msgs.length) return {html: note('<b class="err">' + N.msgs.join('<br>') + '</b>')};
  const pa = N.term.a, pb = N.term.b;
  if (pa == null || pb == null) return {html: err('Place terminals a and b (and no sources) to find the equivalent resistance, capacitance or inductance between them.')};
  if (N.el.some(e => e.xf)) return {html: err('A transformer changes impedance only for AC. Open the AC tab: with terminals a and b and no source it gives the impedance between them.')};
  if (N.el.some(e => e.t === 'OA' || DEP[e.t])){ // active network: 1 A test current
    if (N.el.some(e => e.t === 'C' || e.t === 'L')) return {html: err('With capacitors or inductors beside an op-amp the equivalent depends on frequency. Open the AC tab with the same terminals.')};
    const T = variant(N, M => M.el.push({id: -5, t: 'I', lab: 'It', a: pb, b: pa, val: 1})), R = mna(T), v = R ? R.v[pa] - R.v[pb] : NaN; if (!R) return {html: err('A 1 A test current has no unique solution here: check the feedback of the op-amp and the path between a and b.')};
    const {ord, nm} = nodeNames(T, R.ref); return {html: H('Equivalent resistance between a and b', note('Op-amps and dependent sources cannot be combined in series and parallel, so send a 1 A <b>test current</b> into a and out of b and solve by nodal analysis (virtual short, no input current):') + eqd(ord.map(k => `v<sub>${nm[k]}</sub> = ${unit(R.v[k], 'V')}`).join(', &nbsp; ') + `<br>R<sub>eq</sub> = v<sub>ab</sub> / 1 A = <b>${unit(v, 'Ω')}</b>`) + (v < -1e-9 ? note('A negative resistance: the network feeds power back into whatever is connected.') : '')), eq: v, kind: 'R'};
  }
  const kinds = [...new Set(N.el.map(e => e.t))];
  if (!kinds.length) return {html: err('Nothing is connected between a and b.')};
  if (kinds.some(k => !{R: 1, C: 1, L: 1}[k])) return {html: err('Remove the sources to find an equivalent between a and b.')};
  if (kinds.length > 1) return {html: err('The network mixes ' + kinds.map(k => KNAME[k] + 's').join(' and ').replace(/ys/g, 'ies').replace(/cs\b/g, 'cs') + '. Series/parallel equivalents combine one kind at a time — only resistors, only capacitors, or only inductors.')};
  const kd = kinds[0], U = {R: 'Ω', C: 'F', L: 'H'}[kd];
  RN = 0;
  const r = reduce(N.el.map(e => ({a: e.a, b: e.b, R: e.val, name: sub(e.lab)})), pa, pb, kd);
  const rule = kd === 'C' ? 'Capacitors: <b>parallel add</b> (C = C<sub>1</sub> + C<sub>2</sub>), <b>series combine like resistors in parallel</b> (C = C<sub>1</sub>C<sub>2</sub>/(C<sub>1</sub> + C<sub>2</sub>)).'
    : kd === 'L' ? 'Inductors combine exactly like resistors: <b>series add</b>, <b>parallel</b> L = L<sub>1</sub>L<sub>2</sub>/(L<sub>1</sub> + L<sub>2</sub>).' : 'Series resistors add; parallel resistors combine as R<sub>1</sub>R<sub>2</sub>/(R<sub>1</sub> + R<sub>2</sub>).';
  const out = [H(`Equivalent ${KNAME[kd]} between a and b`, note(rule) + (r.steps.length ? eqd(r.steps.join('<br>')) : ''))];
  if (r.err) return {html: out.join('') + err(r.err.replace(' — use Nodal or Mesh.', '.')), eq: NaN, kind: kd};
  if (r.short) return {html: out.join('') + note('Terminals a and b are shorted together.'), eq: kd === 'C' ? Infinity : 0, kind: kd};
  if (r.open || !r.root) return {html: out.join('') + note('No path between a and b.'), eq: kd === 'C' ? 0 : Infinity, kind: kd};
  out.push(eqd(`${kd}<sub>eq</sub> = <b>${unit(r.R, U)}</b>`));
  return {html: out.join(''), eq: r.R, kind: kd};
}

// ====================================================================================
// FIRST-ORDER TRANSIENT (RC / RL) — switches that change at t = 0
// x(t) = x(∞) + [x(0) − x(∞)]·e^(−t/τ),  τ = R_th·C  or  L / R_th
// ====================================================================================
function plotSVG(x0, xi, tau, u, lab){
  const W = 300, Hh = 150, L = 46, Rr = 12, T = 14, B = 26;
  const lo = Math.min(0, x0, xi), hi = Math.max(0, x0, xi), sp = (hi - lo) || 1;
  const X = t => L + (W - L - Rr) * t / 5, Y = v => T + (Hh - T - B) * (hi - v) / sp;
  let d = ''; for (let k = 0; k <= 60; k++){ const t = 5 * k / 60, v = xi + (x0 - xi) * Math.exp(-t); d += (k ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1); }
  const vt = xi + (x0 - xi) * Math.exp(-1);
  const tx = (x, y, s, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
  return `<svg class="eqv tplot" viewBox="0 0 ${W} ${Hh}"><path d="M${L} ${T}V${Hh - B}H${W - Rr}" style="fill:none"/>` +
    `<path d="M${L} ${Y(xi)}H${W - Rr}" style="fill:none;stroke-dasharray:4 4;opacity:.6"/><path class="cv" d="${d}" style="fill:none;stroke:var(--acc);stroke-width:2.4"/>` +
    `<circle cx="${X(1)}" cy="${Y(vt)}" r="3.5" style="fill:var(--acc);stroke:none"/>` +
    [0, 1, 2, 3, 4, 5].map(k => tx(X(k), Hh - B + 15, k ? k + 'τ' : '0')).join('') +
    tx(L - 5, Y(x0) + 4, unit(x0, u, 3), 'end') + (Math.abs(Y(xi) - Y(x0)) > 12 ? tx(L - 5, Y(xi) + 4, unit(xi, u, 3), 'end') : '') +
    tx(X(1) + 6, Y(vt) - 6, `${lab}(τ)`, 'start') + `</svg>`;
}
// keep only what is electrically connected to the seed points (open switches cut the circuit)
function prune(D, seeds){
  const parts = (D.parts || []).filter(p => !(p.t === 'SW' && !p.closed)), wires = D.wires || [];
  const pts = new Map(), add = q => { const k = K(q); if (!pts.has(k)) pts.set(k, q); return k; };
  const par = new Map(), find = k => { if (!par.has(k)) par.set(k, k); while (par.get(k) !== k) k = par.get(k); return k; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
  const pp = parts.map(pinsOf); pp.forEach(ps => ps.forEach(add));
  const segs = []; wires.forEach(w => wireSegs(w).forEach(sg => { segs.push(sg); add(sg[0]); add(sg[1]); }));
  segs.forEach(sg => { const on = [...pts.values()].filter(q => onSeg(q, sg)); for (let i = 1; i < on.length; i++) uni(K(on[0]), K(on[i])); });
  const wpar = new Map(), wf = k => { if (!wpar.has(k)) wpar.set(k, k); while (wpar.get(k) !== k) k = wpar.get(k); return k; };
  segs.forEach(sg => { const on = [...pts.values()].filter(q => onSeg(q, sg)); for (let i = 1; i < on.length; i++){ const a = wf(K(on[0])), b = wf(K(on[i])); if (a !== b) wpar.set(a, b); } });
  parts.forEach((p, i) => { if (pp[i].length > 1) for (let j = 1; j < pp[i].length; j++) uni(K(pp[i][0]), K(pp[i][j])); });
  const gk = parts.map((p, i) => p.t === 'GND' ? K(pp[i][0]) : null).filter(Boolean); for (let i = 1; i < gk.length; i++) uni(gk[0], gk[i]);
  const keep = new Set(seeds.map(q => find(K(q))));
  let P = parts.map((p, i) => ({p, pins: pp[i]})).filter(x => keep.has(find(K(x.pins[0]))));
  // a two-terminal part with a pin that touches nothing else carries no current: drop it (repeat)
  const isSeed = x => x.pins.some(q => seeds.some(s => s.x === q.x && s.y === q.y));
  for (let guard = 0; guard < 200; guard++){
    const cnt = new Map(); P.forEach(x => x.pins.forEach(q => { const r = wireRoot(q); cnt.set(r, (cnt.get(r) || 0) + 1); }));
    const d = P.find(x => TWO[x.p.t] && !isSeed(x) && x.pins.some(q => cnt.get(wireRoot(q)) === 1));
    if (!d) break; P = P.filter(x => x !== d);
  }
  function wireRoot(q){ return wf(K(q)); }
  return {parts: P.map(x => x.p), wires: wires.filter(w => keep.has(find(K(w.a))))};
}
function transient(D, o = {}){
  const parts = D.parts || [];
  if (parts.some(p => NL[p.t])) return {html: err('The Transient tab handles linear RC / RL circuits. Remove the diodes and transistors (their DC operating point is shown in the Nodal tab).')};
  const sto = parts.filter(p => p.t === 'C' || p.t === 'L');
  if (!sto.length) return {html: err('Draw a first-order circuit: one capacitor (RC) or one inductor (RL), and a switch set to change at t = 0 (or give the initial value in the capacitor/inductor box).')};
  if (sto.length > 1) return {html: err('This tab solves first-order circuits: exactly one capacitor or one inductor. Combine several capacitors/inductors first (Series/Parallel tab with terminals a and b), then redraw with the equivalent.')};
  const P = sto[0], isC = P.t === 'C', val = parseVal(P.val), lab = sub(P.lab || P.t);
  if (!(val > 0)) return {html: err(`${lab}: enter a positive value (e.g. ${isC ? '10u = 10 µF' : '5m = 5 mH'}).`)};
  const u = isC ? 'V' : 'A', x = isC ? 'v' : 'i', xs = `${x}<sub>${esc(P.lab || P.t)}</sub>`, out = [];
  const tog = parts.filter(p => p.t === 'SW' && p.tog);
  const after = {parts: parts.map(p => p.t === 'SW' && p.tog ? Object.assign({}, p, {closed: !p.closed}) : p), wires: D.wires || []};
  const ic = P.ic != null && String(P.ic).trim() !== '' ? parseVal(P.ic) : NaN;
  out.push(note(tog.length ? `At t = 0: ${tog.map(p => `${sub(p.lab || 'S')} ${p.closed ? 'opens' : 'closes'}`).join(', ')}. Before that the circuit has been in this state for a long time (DC steady state).`
    : isFinite(ic) ? `No switch changes at t = 0: the circuit starts from the given initial value and settles to its own DC steady state.` : `No switch is set to change at t = 0 (select a switch and tick “changes at t = 0”), and no initial value is given — the circuit simply stays in DC steady state.`));
  // (1) initial value
  let x0;
  if (isFinite(ic)){ x0 = ic; out.push(H(`Step 1 — Initial value ${xs}(0)`, note('Given:') + eqd(`${xs}(0) = <b>${unit(x0, u)}</b>`))); }
  else {
    const N0 = build(prune(D, pinsOf(P)));
    if (!ok(N0)) return {html: out.join('') + err(N0.msgs.join('<br>'))};
    const R0 = mna(N0);
    const s0 = R0 && storage(N0, R0).find(q => q.s.id === P.id);
    x0 = s0 ? (isC ? s0.v : s0.i) : NaN;
    var assumed = false;
    if (isC && s0 && !isFinite(x0) && (s0.s.a == null || s0.s.b == null)){ x0 = 0; assumed = true; }
    if (!isFinite(x0)) return {html: out.join('') + err(`Could not find ${xs}(0<sup>−</sup>): the circuit before t = 0 has no unique DC solution${isC ? ' (the capacitor is left floating — give its initial voltage instead)' : ''}.`)};
    const nd = nodal(N0, {sym: o.sym});
    out.push(H(`Step 1 — Before the switch: ${xs}(0<sup>−</sup>)`, (assumed ? note(`Before t = 0 ${lab} is not connected to any source, so we take it as <b>uncharged</b>. (If the problem gives an initial voltage, type it in the capacitor's “v(0)” box.)`) :
      note(`For t &lt; 0 the circuit is in DC steady state: the ${isC ? 'capacitor acts as an <b>open circuit</b>' : 'inductor acts as a <b>short circuit</b>'}.`) +
      `<details><summary>Nodal steps for t &lt; 0</summary>${nd.html}</details>`) +
      eqd(`${xs}(0<sup>−</sup>) = <b>${unit(x0, u)}</b>`) +
      note(`${isC ? 'A capacitor voltage' : 'An inductor current'} cannot jump, so ${xs}(0<sup>+</sup>) = ${xs}(0<sup>−</sup>) = <b>${unit(x0, u)}</b>.`)));
  }
  // (2) Thévenin seen by the C / L after the switching (gives x(∞) and R_th)
  const pins = pinsOf(P);
  const D2 = {parts: after.parts.filter(p => p !== P && p.t !== 'T' && !(p.id === P.id)).concat([{id: -91, t: 'T', x: pins[0].x, y: pins[0].y, lab: 'a'}, {id: -92, t: 'T', x: pins[1].x, y: pins[1].y, lab: 'b'}]), wires: after.wires};
  const N2 = build(prune(D2, pins));
  if (!ok(N2)) return {html: out.join('') + err(N2.msgs.join('<br>'))};
  if (N2.term.a == null || N2.term.b == null) return {html: out.join('') + err(`After t = 0 ${lab} is not connected to the rest of the circuit (no path through it), so it keeps ${isC ? 'its voltage' : 'no current'} forever.`)};
  const th = thevenin(N2, {sym: o.sym, noMax: true});
  const Rt = th.Rt;
  let xi = isC ? th.Vt : th.isc;
  if (!isFinite(Rt) || Rt < -EPS) return {html: out.join('') + H('Step 2 — Thévenin equivalent seen by ' + lab, `<details><summary>Thévenin steps</summary>${th.html}</details>`) +
    err(Rt === Infinity ? `R<sub>th</sub> = ∞: after t = 0 there is no ${isC ? 'discharge' : ''} path through ${lab}, so τ = ∞ and ${xs} stays at ${unit(x0, u)}.` : 'R<sub>th</sub> could not be found or is negative (dependent sources): the response is not a decaying exponential.')};
  if (Rt < EPS) return {html: out.join('') + err(`R<sub>th</sub> = 0: ${lab} is connected straight across an ideal source after t = 0, so τ = 0 (an instant jump, with an impulse current).`)};
  if (!isFinite(xi)) xi = 0;
  out.push(H(`Step 2 — After the switch (t &gt; 0): Thévenin equivalent seen by ${lab}`,
    note(`Remove ${lab} and look into its terminals (a = its first terminal, b = the other). The Thévenin equivalent gives both the final value and the resistance for τ:`) +
    `<details><summary>Thévenin steps at the terminals of ${lab}</summary>${th.html}</details>` +
    eqd(`V<sub>th</sub> = ${unit(th.Vt, 'V')}, &nbsp; R<sub>th</sub> = <b>${unit(Rt, 'Ω')}</b>${isC ? '' : `, &nbsp; I<sub>N</sub> = ${unit(th.isc, 'A')}`}`)));
  // (3) final value
  out.push(H(`Step 3 — Final value ${xs}(∞)`, note(`As t → ∞ the circuit reaches DC steady state again: the ${isC ? 'capacitor becomes an open circuit, so it takes the open-circuit (Thévenin) voltage' : 'inductor becomes a short, so it carries the short-circuit (Norton) current'}:`) +
    eqd(`${xs}(∞) = ${isC ? 'V<sub>th</sub>' : 'I<sub>N</sub>'} = <b>${unit(xi, u)}</b>`)));
  // (4) time constant
  const tau = isC ? Rt * val : val / Rt;
  out.push(H('Step 4 — Time constant τ', eqd(isC ? `τ = R<sub>th</sub>·C = ${unit(Rt, 'Ω')} × ${unit(val, 'F')} = <b>${unit(tau, 's')}</b>` : `τ = ${fr('L', 'R<sub>th</sub>')} = ${fr(unit(val, 'H'), unit(Rt, 'Ω'))} = <b>${unit(tau, 's')}</b>`)));
  // (5) response
  const A = xi, Bc = x0 - xi, k = 1 / tau;
  const expo = `e<sup>${MINUS}${num(k)}t</sup>`;
  // A + B·e^(−kt) with one engineering prefix for both numbers (2 mA, not 0.002 A)
  const pfx = m => { const P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']]; for (const q of P) if (m >= q[0] * 0.9995) return q; return m ? P[7] : [1, '']; };
  const expr = (a, b, un) => { const [f, pr] = pfx(Math.max(Math.abs(a), Math.abs(b))); const za = Math.abs(a) < 1e-12 * f || Math.abs(a / f) < 5e-5, zb = Math.abs(b / f) < 5e-5;
    const s = `${za ? '' : num(a / f) + ' '}${zb ? '' : (b < 0 ? (za ? MINUS : MINUS + ' ') : (za ? '' : '+ ')) + num(Math.abs(b / f)) + expo}`; return (s.trim() || '0') + ' ' + pr + un; };
  const xt = expr(A, Bc, '').trim();
  const xu = expr(A, Bc, u).slice(xt.length).trim();
  // the other quantity: i_C = C dv/dt, v_L = L di/dt
  const yk = isC ? -Bc / Rt : -Bc * Rt, yu = isC ? 'A' : 'V', ys = isC ? `i<sub>${esc(P.lab)}</sub>` : `v<sub>${esc(P.lab)}</sub>`;
  out.push(H(`Step 5 — Response for t &gt; 0`,
    eqd(`${xs}(t) = ${xs}(∞) + [${xs}(0) ${MINUS} ${xs}(∞)]·e<sup>${MINUS}t/τ</sup><br>${xs}(t) = <b>${xt} ${xu}</b> &nbsp; (t &gt; 0, t in seconds)`) +
    eqd(`${ys}(t) = ${isC ? 'C' : 'L'}·${fr('d' + xs, 'dt')} = <b>${Math.abs(yk) < 1e-15 ? '0 ' + yu : expr(0, yk, yu)}</b>`) +
    `<div class="eqvs"><div>${plotSVG(x0, xi, tau, u, xs.replace(/<[^>]+>/g, ''))}<div class="mut">${xs}(t): ${(1 - Math.exp(-1)) * 100 | 0}% of the change after 1τ, ≈ 99% after 5τ</div></div></div>` +
    `<table class="t rt"><thead><tr><th>t</th><th>${xs}(t)</th><th>${ys}(t)</th></tr></thead><tbody>${[0, 1, 2, 3, 5].map(m => { const e = Math.exp(-m); return `<tr><td>${m ? m + 'τ = ' + unit(m * tau, 's') : '0<sup>+</sup>'}</td><td>${unit(xi + Bc * e, u)}</td><td>${unit(yk * e, yu)}</td></tr>`; }).join('')}<tr><td>∞</td><td>${unit(xi, u)}</td><td>${unit(0, yu)}</td></tr></tbody></table>` +
    note(`Stored energy: w(0) = ${isC ? '½Cv²' : '½Li²'} = ${unit(0.5 * val * x0 * x0, 'J')} &nbsp;→&nbsp; w(∞) = ${unit(0.5 * val * xi * xi, 'J')}`)));
  return {html: out.join(''), x0, xi, tau, Rt, k, B: Bc, xs, u: xu, xt};
}

const api = {ratio, _: {H, note, eqd, fr, err, ok, lin, ladd, lsc, lsubst, gauss, reduce, prune, resetN: () => { RN = 0; }, VTH, pTxt, nodal, mesh, plotSVG, esc, thevenin, testSource}, rails, ACT, STO, NL, THREE, effVal, modelNote, opPoint, dcSolve, linearize, devicesHTML, devTable, devKind, sname, UNITOF, storage, equivalent, transient, S, TWO, VT, IT, DEP, VCTL, parseVal, num, unit, sub, rot, pinsOf, wireSegs, build, mna, faces, nodal: withDevices(nodal, 'nodal'), mesh: withDevices(mesh, 'mesh'), thevenin: withDevices(thevenin, 'thevenin'), superposition: withDevices(superposition, 'superposition'), seriesParallel: withDevices(seriesParallel, 'seriesParallel'), pickRef, nodeNames, variant};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else (root.EC = root.EC || {}).esolve = api;
})(typeof window !== 'undefined' ? window : globalThis);
