/* JScalc Lab: control systems for the MATLAB interpreter. Transfer functions (tf, zpk, pid, s = tf('s')),
   state space (ss), connections (series, parallel, feedback), poles/zeros/dcgain/damp, time responses
   (step, impulse, lsim, stepinfo), frequency responses (bode, margin, nyquist, freqresp), rlocus, pzmap, c2d. */
(function(root, factory){
  const M = typeof module === 'object' && module.exports ? require('./ml-sym.js') : root.EC.ml;
  factory(M);
  if (typeof module === 'object' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this, function(M){
'use strict';
const {T, num, str, rowv, colv, mkcell, mkstruct, N, sv, B, OBJ, fail, numArg, isStr, arr, cmul, cdiv, gfmt} = M;
const isN = v => !!v && v.k === 'num';
const isTF = v => !!v && v.k === 'obj' && v.cls === 'tf';
const isSS = v => !!v && v.k === 'obj' && v.cls === 'ss';
const isSys = v => isTF(v) || isSS(v);
const trim = p => { let k = 0; while (k < p.length - 1 && Math.abs(p[k]) < 1e-300) k++; return p.slice(k); };
const pmul = (u, v) => { const o = new Array(u.length + v.length - 1).fill(0); u.forEach((x, i) => v.forEach((y, j) => { o[i + j] += x * y; })); return o; };
const padd = (u, v, s = 1) => { const n = Math.max(u.length, v.length), o = new Array(n).fill(0); u.forEach((x, i) => { o[n - u.length + i] += x; }); v.forEach((x, i) => { o[n - v.length + i] += s * x; }); return trim(o); };
const peval = (p, zr, zi) => { let r = 0, i = 0; for (const c of p){ [r, i] = cmul(r, i, zr, zi); r += c; } return [r, i]; };
const mkTF = (n, d, Ts = 0, extra) => {
  n = trim(n.slice()); d = trim(d.slice());
  if (d.every(x => x === 0)) fail('The denominator must not be zero.');
  const lead = d[0]; if (lead !== 1 && lead !== 0 && Math.abs(lead) > 0){ /* keep as given, like MATLAB */ }
  return Object.assign({k: 'obj', cls: 'tf', num: n, den: d, Ts, v: Ts ? 'z' : 's'}, extra || {});
};
const scalarTF = x => mkTF([x], [1]);
function toTF(v){
  if (isTF(v)) return v;
  if (isSS(v)) return ssToTF(v);
  if (isN(v) && N(v) === 1) return scalarTF(v.re[0]);
  fail('Expected a transfer function or a number.');
}
M.toTF = toTF;
const roots = p => { const r = M.B.roots([rowv(p)]); return Array.from(r.re, (x, k) => [x, r.im ? r.im[k] : 0]); };
const polyOf = rs => { const v = T(rs.length, 1, Float64Array.from(rs.map(z => z[0])), Float64Array.from(rs.map(z => z[1]))); const p = M.B.poly([M.narrow(v)]); return Array.from(p.re); };
const fmtC = x => gfmt(x, 4);
function polyStr(p, v){
  const n = p.length - 1, parts = [];
  p.forEach((c, k) => {
    if (c === 0) return; const pw = n - k, a = Math.abs(c);
    let term = pw === 0 ? fmtC(a) : (a === 1 ? '' : fmtC(a) + ' ') + (pw === 1 ? v : `${v}^${pw}`);
    parts.push([c < 0, term]);
  });
  if (!parts.length) return '0';
  return parts.map(([neg, t], i) => i === 0 ? (neg ? '-' : '') + t : (neg ? ' - ' : ' + ') + t).join('');
}
function tfDisp(name, g){
  const ns = polyStr(g.num, g.v), ds = polyStr(g.den, g.v);
  let body;
  if (g.den.length === 1 && g.den[0] === 1) body = `  ${ns}\n`;
  else { const w = Math.max(ns.length, ds.length), c = s => ' '.repeat(Math.floor((w - s.length) / 2)) + s; body = `  ${c(ns)}\n  ${'-'.repeat(w)}\n  ${c(ds)}\n`; }
  const tail = g.Ts ? `Sample time: ${gfmt(g.Ts, 5)} seconds\nDiscrete-time transfer function.\n` : 'Continuous-time transfer function.\n';
  return (name ? `${name} =\n` : '') + ' \n' + body + ' \n' + tail;
}
const neg = g => mkTF(g.num.map(x => -x), g.den, g.Ts);
const add = (a, b) => mkTF(padd(pmul(a.num, b.den), pmul(b.num, a.den)), pmul(a.den, b.den), a.Ts || b.Ts);
const mul = (a, b) => mkTF(pmul(a.num, b.num), pmul(a.den, b.den), a.Ts || b.Ts);
const inv = a => { if (a.num.every(x => x === 0)) fail('Division by zero transfer function.'); return mkTF(a.den, a.num, a.Ts); };
OBJ.tf = {
  bin(op, a, b){
    if (isSS(a) || isSS(b)){ a = toTF(a); b = toTF(b); }
    const A = toTF(a), Bt = isN(b) && (op === '^' || op === '.^') ? null : toTF(b);
    switch (op){
      case '+': return add(A, Bt); case '-': return add(A, neg(Bt));
      case '*': case '.*': return mul(A, Bt);
      case '/': case './': return mul(A, inv(Bt));
      case '\\': return mul(inv(A), Bt);
      case '^': case '.^': { const k = M.S(b); if (!Number.isInteger(k)) fail('Transfer function powers must be integers.'); let r = scalarTF(1); const base = k < 0 ? inv(A) : A; for (let i = 0; i < Math.abs(k); i++) r = mul(r, base); r.Ts = A.Ts; return r; }
    }
    fail(`Operator '${op}' is not supported for transfer functions.`);
  },
  un(op, a){ if (op === '-') return neg(a); if (op === "'" || op === ".'") return a; fail(`Operator '${op}' is not supported for transfer functions.`); },
  disp: (name, g) => tfDisp(name, g),
  short: () => '[1×1 tf]',
  size: () => [1, 1],
  get(g, name){ const k = name.toLowerCase(); if (k === 'numerator' || k === 'num') return mkcell(1, 1, [rowv(g.num)]); if (k === 'denominator' || k === 'den') return mkcell(1, 1, [rowv(g.den)]); if (k === 'ts') return num(g.Ts); if (k === 'variable') return str(g.v); fail(`Unrecognized property '${name}' for class 'tf'.`); },
  set(g, name, x){ const o = Object.assign({}, g); const k = name.toLowerCase(); if (k === 'ts') o.Ts = M.S(x); else if (k === 'numerator') o.num = arr(x.k === 'cell' ? x.v[0] : x); else if (k === 'denominator') o.den = arr(x.k === 'cell' ? x.v[0] : x); return o; },
  cat(vals){ if (vals.length === 1) return vals[0]; fail('Arrays of systems (MIMO) are not supported.'); },
  eq: (a, b) => a.num.join() === b.num.join() && a.den.join() === b.den.join(),
  fns: {},
};

/* ---------- state space ---------- */
const mat = v => { v = numArg(v); return v; };
function mkSS(A, Bm, C, D, Ts = 0){ return {k: 'obj', cls: 'ss', A: mat(A), B: mat(Bm), C: mat(C), D: mat(D), Ts}; }
function ssToTF(s){
  const n = s.A.r; if (s.B.c !== 1 || s.C.r !== 1) fail('Only single-input single-output systems are supported.');
  const d = N(s.D) ? s.D.re[0] : 0;
  if (!n) return mkTF([d], [1], s.Ts);
  const pa = Array.from(M.B.poly([s.A]).re), pab = Array.from(M.B.poly([M.binop('-', s.A, M.mtimes(s.B, s.C))]).re);
  const numP = padd(pab, pa.map(x => (d - 1) * x));
  return mkTF(numP.map(x => Math.abs(x) < 1e-12 * Math.max(...numP.map(Math.abs)) ? 0 : x), pa, s.Ts);
}
function tfToSS(g){ // controllable canonical form
  let n = g.num.slice(), d = g.den.slice(); const a0 = d[0]; n = n.map(x => x / a0); d = d.map(x => x / a0);
  const ord = d.length - 1; if (n.length > d.length) fail('The transfer function must be proper (numerator degree <= denominator degree).');
  while (n.length < d.length) n.unshift(0);
  const D = n[0], A = T(ord, ord), Bm = T(ord, 1), C = T(1, ord);
  for (let j = 0; j < ord; j++) A.re[0 + j * ord] = -d[j + 1];
  for (let i = 1; i < ord; i++) A.re[i + (i - 1) * ord] = 1;
  if (ord) Bm.re[0] = 1;
  for (let j = 0; j < ord; j++) C.re[j] = n[j + 1] - D * d[j + 1];
  return {A, B: Bm, C, D: num(D), n: ord};
}
OBJ.ss = {
  bin(op, a, b){ return OBJ.tf.bin(op, toTF(a), toTF(b)); },
  un(op, a){ return OBJ.tf.un(op, toTF(a)); },
  disp(name, s){ let o = name ? `${name} =\n` : ''; for (const [k, m] of [['A', s.A], ['B', s.B], ['C', s.C], ['D', s.D]]) o += `  ${k} = \n` + M.dispStr(m, M.cur).replace(/^/gm, '  ').replace(/\s+$/, '') + '\n\n'; return o + (s.Ts ? `Sample time: ${s.Ts} seconds\nDiscrete-time state-space model.\n` : 'Continuous-time state-space model.\n'); },
  short: () => '[1×1 ss]', size: () => [1, 1],
  get(s, name){ const k = name.toUpperCase(); if (['A', 'B', 'C', 'D'].includes(k)) return s[k]; if (k === 'TS') return num(s.Ts); fail(`Unrecognized property '${name}' for class 'ss'.`); },
  fns: OBJ.tf.fns,
};

/* ---------- constructors ---------- */
B.tf = a => {
  if (!a.length) fail('Not enough input arguments.');
  if (isStr(a[0])){ const s = sv(a[0]); if (s === 's') return mkTF([1, 0], [1]); if (s === 'z') return mkTF([1, 0], [1], a[1] ? M.S(a[1]) : 1); if (s === 'p') return mkTF([1, 0], [1]); fail(`tf('${s}'): use tf('s') or tf('z', Ts).`); }
  if (isSys(a[0])) return toTF(a[0]);
  if (a.length === 1) return scalarTF(M.S(a[0]));
  const n = a[0].k === 'cell' ? arr(a[0].v[0]) : arr(a[0]), d = a[1].k === 'cell' ? arr(a[1].v[0]) : arr(a[1]);
  const Ts = a[2] && !isStr(a[2]) ? M.S(a[2]) : 0;
  return mkTF(n, d, Ts);
};
B.zpk = a => {
  if (isStr(a[0]) && sv(a[0]) === 's') return mkTF([1, 0], [1]);
  if (isSys(a[0])) return toTF(a[0]);
  const z = M.cvec(a[0]), p = M.cvec(a[1]), k = M.S(a[2]);
  const nump = z.length ? polyOf(z) : [1], denp = p.length ? polyOf(p) : [1];
  return mkTF(nump.map(x => x * k), denp, a[3] ? M.S(a[3]) : 0);
};
B.ss = a => {
  if (isTF(a[0])){ const r = tfToSS(a[0]); return mkSS(r.A, r.B, r.C, r.D, a[0].Ts); }
  if (a.length === 1) return mkSS(T(0, 0), T(0, 1), T(1, 0), a[0]);
  return mkSS(a[0], a[1], a[2], a[3] || num(0), a[4] ? M.S(a[4]) : 0);
};
B.pid = a => { const Kp = a[0] ? M.S(a[0]) : 1, Ki = a[1] ? M.S(a[1]) : 0, Kd = a[2] ? M.S(a[2]) : 0; if (Kd) return mkTF(trim([Kd, Kp, Ki]), Ki ? [1, 0] : [1]); return Ki ? mkTF([Kp, Ki], [1, 0]) : scalarTF(Kp); };
B.ssdata = (a, nout) => { const s = isSS(a[0]) ? a[0] : B.ss([a[0]]); return [s.A, s.B, s.C, s.D].slice(0, Math.max(1, nout)); };
const F = OBJ.tf.fns;
F.tfdata = (a, nout) => { const g = toTF(a[0]); const v = a[1] && isStr(a[1]) && sv(a[1]) === 'v'; const L = Math.max(g.num.length, g.den.length), pad = c => new Array(L - c.length).fill(0).concat(c); const n = rowv(pad(g.num)), d = rowv(pad(g.den)); const out = v ? [n, d] : [mkcell(1, 1, [n]), mkcell(1, 1, [d])]; return nout >= 2 ? out.concat(nout >= 3 ? [num(g.Ts)] : []) : out[0]; };
F.zpkdata = (a, nout) => { const g = toTF(a[0]); const z = roots(g.num), p = roots(g.den), k = g.num[0] / g.den[0]; return [M.fromC(z, true), M.fromC(p, true), num(k)].slice(0, Math.max(1, nout)); };
F.ssdata = B.ssdata; F.ss = B.ss; F.tf = B.tf; F.zpk = B.zpk;
F.series = a => OBJ.tf.bin('*', a[1], a[0]);
F.parallel = a => OBJ.tf.bin('+', a[0], a[1]);
F.feedback = a => {
  const G = toTF(a[0]), H = a[1] ? toTF(a[1]) : scalarTF(1), sgn = a[2] ? M.S(a[2]) : -1;
  return mkTF(pmul(G.num, H.den), padd(pmul(G.den, H.den), pmul(G.num, H.num), -sgn), G.Ts || H.Ts);
};
F.minreal = a => {
  const g = toTF(a[0]), tol = a[1] ? M.S(a[1]) : Math.sqrt(M.EPS);
  let z = roots(g.num), p = roots(g.den);
  const k = g.num.find(x => x !== 0) / g.den[0];
  for (let i = z.length - 1; i >= 0; i--){ const j = p.findIndex(q => Math.hypot(q[0] - z[i][0], q[1] - z[i][1]) <= tol * Math.max(1, Math.hypot(q[0], q[1])) * 10); if (j >= 0){ z.splice(i, 1); p.splice(j, 1); } }
  const n = z.length ? polyOf(z) : [1], d = p.length ? polyOf(p) : [1];
  return mkTF(n.map(x => x * k), d, g.Ts);
};
F.pole = a => { const g = toTF(a[0]); const r = roots(g.den); return M.fromC(r, true); };
F.zero = (a, nout) => { const g = toTF(a[0]); const z = roots(g.num); const out = M.fromC(z, true); if (!z.length) { const e = T(0, 1); return nout >= 2 ? [e, num(g.num[0] / g.den[0])] : e; } return nout >= 2 ? [out, num(g.num[0] / g.den[0])] : out; };
F.dcgain = a => { const g = toTF(a[0]); if (g.Ts){ const n = g.num.reduce((s, x) => s + x, 0), d = g.den.reduce((s, x) => s + x, 0); return num(n / d); } const n = g.num[g.num.length - 1], d = g.den[g.den.length - 1]; return num(d === 0 ? (n === 0 ? NaN : Infinity) : n / d); };
F.isstable = a => { const g = toTF(a[0]); const p = roots(g.den); return M.bool(g.Ts ? p.every(z => Math.hypot(z[0], z[1]) < 1) : p.every(z => z[0] < 0)); };
F.order = a => num(toTF(a[0]).den.length - 1);
F.damp = (a, nout, ip) => {
  const g = toTF(a[0]); const p = roots(g.den).sort((x, y) => Math.hypot(x[0], x[1]) - Math.hypot(y[0], y[1]));
  const wn = p.map(z => Math.hypot(z[0], z[1])), zeta = p.map((z, k) => wn[k] ? -z[0] / wn[k] : -1);
  if (nout) return [colv(wn), colv(zeta), M.fromC(p, true)].slice(0, nout);
  let s = '                                                                       \n         Pole              Damping       Frequency      Time Constant  \n                                       (rad/seconds)      (seconds)    \n                                                                       \n';
  p.forEach((z, k) => { const ps = z[1] ? `${M.fmtE(z[0], 2)} ${z[1] < 0 ? '-' : '+'} ${M.fmtE(Math.abs(z[1]), 2)}i` : M.fmtE(z[0], 2); s += `  ${ps.padStart(22)}  ${M.fmtE(zeta[k], 2).padStart(11)}  ${M.fmtE(wn[k], 2).padStart(13)}  ${(z[0] ? M.fmtE(-1 / z[0], 2) : 'Inf').padStart(15)}\n`; });
  ip.out(s + '\n');
};
F.evalfr = a => { const g = toTF(a[0]), z = M.cvec(a[1])[0]; const [nr, ni] = peval(g.num, z[0], z[1]), [dr, di] = peval(g.den, z[0], z[1]); const [r, i] = cdiv(nr, ni, dr, di); return M.cpx(r, i); };
F.freqresp = a => { const g = toTF(a[0]), w = arr(a[1]); const o = T(w.length, 1); o.im = new Float64Array(w.length); w.forEach((x, k) => { const H = freq(g, x); o.re[k] = H[0]; o.im[k] = H[1]; }); return M.narrow(o); };
function freq(g, w){ const z = g.Ts ? [Math.cos(w * g.Ts), Math.sin(w * g.Ts)] : [0, w]; const [nr, ni] = peval(g.num, z[0], z[1]), [dr, di] = peval(g.den, z[0], z[1]); return cdiv(nr, ni, dr, di); }
F.c2d = a => {
  const g = toTF(a[0]), Ts = M.S(a[1]), method = a[2] ? sv(a[2]).toLowerCase() : 'zoh';
  if (method === 'tustin' || method === 'bilinear'){ // s = 2/T (z-1)/(z+1)
    const n = g.num.length - 1, m = g.den.length - 1, ord = Math.max(n, m), K = 2 / Ts;
    const sub = p => { let r = [0]; const deg = p.length - 1; p.forEach((c, i) => { const k = deg - i; let t = [c * Math.pow(K, k)]; for (let q = 0; q < k; q++) t = pmul(t, [1, -1]); for (let q = 0; q < ord - k; q++) t = pmul(t, [1, 1]); r = padd(r, t); }); return r; };
    const N0 = sub(g.num), D0 = sub(g.den), d0 = D0[0]; return mkTF(N0.map(x => x / d0), D0.map(x => x / d0), Ts);
  }
  const s = tfToSS(g), n = s.n; if (!n) return mkTF(g.num, g.den, Ts);
  const Mx = T(n + 1, n + 1); for (let i = 0; i < n; i++){ for (let j = 0; j < n; j++) Mx.re[i + j * (n + 1)] = s.A.re[i + j * n] * Ts; Mx.re[i + n * (n + 1)] = s.B.re[i] * Ts; }
  const E = M.la.expm(Mx); const Ad = T(n, n), Bd = T(n, 1); for (let i = 0; i < n; i++){ for (let j = 0; j < n; j++) Ad.re[i + j * n] = E.re[i + j * (n + 1)]; Bd.re[i] = E.re[i + n * (n + 1)]; }
  const r = ssToTF(mkSS(Ad, Bd, s.C, s.D, Ts));
  return mkTF(r.num.map(x => Math.abs(x) < 1e-13 ? 0 : x), r.den, Ts);
};
F.d2c = a => fail('d2c is not supported yet.');

/* ---------- time responses ---------- */
function autoTime(g){
  const p = roots(g.den);
  if (g.Ts) return Math.max(20, Math.min(400, Math.ceil(p.reduce((m, z) => { const r = Math.hypot(z[0], z[1]); return r < 1 && r > 0 ? Math.max(m, -7 / Math.log(r)) : m; }, 20)))) * g.Ts;
  const re = p.map(z => z[0]).filter(x => x < -1e-9);
  const im = p.map(z => Math.abs(z[1])).filter(x => x > 1e-9);
  if (p.some(z => z[0] >= -1e-9)){ const w = Math.max(1, ...im); return Math.max(10, 30 / w); }
  if (!re.length) return 10;
  const slow = Math.min(...re.map(x => -x));
  let tf = 7 / slow; if (im.length) tf = Math.max(tf, 2 * Math.PI / Math.max(...im) * 1.5);
  const nice = Math.pow(10, Math.floor(Math.log10(tf))); return Math.ceil(tf / nice * 2) / 2 * nice;
}
function simulate(g, t, u, x0){ // ZOH simulation of a proper continuous tf at times t with input samples u
  const s = tfToSS(g), n = s.n, y = new Array(t.length).fill(0), D = s.D.re[0];
  if (!n){ return u.map(v => D * v); }
  let x = x0 ? x0.slice() : new Array(n).fill(0); let lastDt = -1, Ad, Bd;
  for (let k = 0; k < t.length; k++){
    let yk = D * u[k]; for (let i = 0; i < n; i++) yk += s.C.re[i] * x[i]; y[k] = yk;
    if (k === t.length - 1) break;
    const dt = t[k + 1] - t[k];
    if (Math.abs(dt - lastDt) > 1e-12 * Math.max(1, dt)){
      const Mx = T(n + 1, n + 1); for (let i = 0; i < n; i++){ for (let j = 0; j < n; j++) Mx.re[i + j * (n + 1)] = s.A.re[i + j * n] * dt; Mx.re[i + n * (n + 1)] = s.B.re[i] * dt; }
      const E = M.la.expm(Mx); Ad = []; Bd = []; for (let i = 0; i < n; i++){ Ad.push([]); for (let j = 0; j < n; j++) Ad[i].push(E.re[i + j * (n + 1)]); Bd.push(E.re[i + n * (n + 1)]); } lastDt = dt;
    }
    const xn = new Array(n).fill(0); for (let i = 0; i < n; i++){ let v = Bd[i] * u[k]; for (let j = 0; j < n; j++) v += Ad[i][j] * x[j]; xn[i] = v; } x = xn;
  }
  return y;
}
function dsim(g, u){ const y = M.B.filter([rowv(g.num), rowv(g.den), rowv(u)]); return Array.from(y.re); }
function timeVec(g, arg){
  if (arg && N(arg) > 1) return arr(arg);
  const tf = arg ? M.S(arg) : autoTime(g);
  if (g.Ts){ const n = Math.round(tf / g.Ts); return Array.from({length: n + 1}, (_, k) => k * g.Ts); }
  const n = 600; return Array.from({length: n + 1}, (_, k) => tf * k / n);
}
function response(kind, g, t, u){
  if (g.Ts){ const n = t.length; if (kind === 'step') return dsim(g, new Array(n).fill(1)); if (kind === 'impulse') return dsim(g, [1 / g.Ts].concat(new Array(n - 1).fill(0))); return dsim(g, u); }
  if (g.num.length > g.den.length) fail('The system must be proper for time simulation.');
  if (kind === 'step') return simulate(g, t, new Array(t.length).fill(1));
  if (kind === 'lsim') return simulate(g, t, u);
  // impulse: the step response of s*(G - D), with the D*delta term left out as MATLAB does
  let gn = g.num.slice(); while (gn.length < g.den.length) gn.unshift(0);
  const D = gn[0] / g.den[0]; gn = gn.map((c, k) => c - D * g.den[k]);
  return simulate(mkTF(pmul(trim(gn), [1, 0]), g.den), t, new Array(t.length).fill(1));
}
function sysList(a){ const systems = [], specs = []; let tArg = null; for (const v of a){ if (isSys(v)){ systems.push(toTF(v)); specs.push(null); } else if (M.isSpec && M.isSpec(v)) specs[specs.length - 1] = M.parseSpec(sv(v)); else if (isN(v) && v.cls !== 'char') tArg = v; } return {systems, specs, tArg}; }
function plotResp(ip, kind, a, nout){
  const {systems, specs, tArg} = sysList(a); if (!systems.length) fail('Expected a system.');
  if (nout){ const g = systems[0], t = timeVec(g, tArg), y = response(kind, g, t); return [colv(y), colv(t)].slice(0, nout); }
  const ax = M.curAx(ip, true);
  systems.forEach((g, k) => {
    const t = timeVec(g, tArg), y = response(kind, g, t);
    const s = {type: 'line', x: t, y, ls: '-', marker: '', lw: 0.5, ms: 6, name: `sys${systems.length > 1 ? k + 1 : ''}`};
    if (g.Ts){ const sx = [], sy = []; for (let i = 0; i < t.length; i++){ if (i){ sx.push(t[i]); sy.push(y[i - 1]); } sx.push(t[i]); sy.push(y[i]); } s.x = sx; s.y = sy; }
    Object.assign(s, specs[k] || {}); if (!s.color) s.color = M.nextColor(ax);
    M.addSeries(ip, ax, s);
    if (kind === 'step' && !g.Ts){ const fv = M.S(F.dcgain([g])); if (isFinite(fv)) M.addSeries(ip, ax, {type: 'refline', axis: 'y', v: fv, color: [0.5, 0.5, 0.5], ls: ':', lw: 0.5, label: ''}); }
  });
  ax.title = kind === 'step' ? 'Step Response' : kind === 'impulse' ? 'Impulse Response' : 'Linear Simulation Results'; ax.xlabel = 'Time (seconds)'; ax.ylabel = 'Amplitude'; ax.grid = ax.grid || false;
}
F.step = (a, n, ip) => plotResp(ip, 'step', a, n);
F.impulse = (a, n, ip) => plotResp(ip, 'impulse', a, n);
F.lsim = (a, nout, ip) => {
  const g = toTF(a[0]), u = arr(a[1]), t = arr(a[2]); if (u.length !== t.length) fail('The input signal and time vector must have the same length.');
  const y = response('lsim', g, t, u);
  if (nout) return [colv(y), colv(t)].slice(0, nout);
  const ax = M.curAx(ip, true); M.addSeries(ip, ax, {type: 'line', x: t, y: u, ls: '-', marker: '', lw: 0.5, ms: 6, name: 'input', color: [0.6, 0.6, 0.6]}); M.addSeries(ip, ax, {type: 'line', x: t, y, ls: '-', marker: '', lw: 0.5, ms: 6, name: 'sys', color: M.COLORS[0]});
  ax.title = 'Linear Simulation Results'; ax.xlabel = 'Time (seconds)'; ax.ylabel = 'Amplitude';
};
F.initial = (a, nout, ip) => fail('initial needs a state-space model; use lsim with a zero input instead.');
F.stepinfo = a => {
  let y, t, yf;
  if (isSys(a[0])){ const g = toTF(a[0]); t = timeVec(g, null); t = Array.from({length: 4001}, (_, k) => t[t.length - 1] * 1.5 * k / 4000); y = response('step', g, t); yf = M.S(F.dcgain([g])); }
  else { y = arr(a[0]); t = a[1] ? arr(a[1]) : y.map((_, k) => k); yf = y[y.length - 1]; }
  const y0 = y[0], dy = yf - y0, n = y.length;
  const cross = lvl => { for (let k = 1; k < n; k++){ const a0 = (y[k - 1] - y0) / dy, b0 = (y[k] - y0) / dy; if (a0 < lvl && b0 >= lvl) return t[k - 1] + (lvl - a0) / (b0 - a0) * (t[k] - t[k - 1]); } return NaN; };
  const rise = cross(0.9) - cross(0.1);
  let st = NaN; for (let k = n - 1; k >= 0; k--){ if (Math.abs(y[k] - yf) > 0.02 * Math.abs(dy)){ st = k === n - 1 ? NaN : t[k + 1]; break; } if (k === 0) st = t[0]; }
  let pk = -Infinity, pt = 0; y.forEach((v, k) => { if (Math.abs(v) > pk){ pk = Math.abs(v); pt = t[k]; } });
  const after = y.filter((v, k) => t[k] >= cross(0.9) || isNaN(cross(0.9)));
  const os = Math.max(0, (Math.max(...y) - yf) / Math.abs(dy) * 100), us = Math.max(0, (y0 - Math.min(...y)) / Math.abs(dy) * 100);
  return mkstruct({RiseTime: num(rise), TransientTime: num(st), SettlingTime: num(st), SettlingMin: num(Math.min(...after)), SettlingMax: num(Math.max(...after)), Overshoot: num(os), Undershoot: num(us), Peak: num(pk), PeakTime: num(pt)});
};
F.lsiminfo = F.stepinfo;

/* ---------- frequency responses ---------- */
function autoW(g){
  const pz = roots(g.den).concat(roots(g.num)).map(z => Math.hypot(z[0], z[1])).filter(x => x > 1e-9);
  let lo = pz.length ? Math.min(...pz) : 1, hi = pz.length ? Math.max(...pz) : 1;
  lo = Math.pow(10, Math.floor(Math.log10(lo)) - 1); hi = Math.pow(10, Math.ceil(Math.log10(hi)) + 1);
  if (g.Ts) hi = Math.min(hi, Math.PI / g.Ts);
  const n = 600; return Array.from({length: n}, (_, k) => lo * Math.pow(hi / lo, k / (n - 1)));
}
function bodeData(g, w){
  const mag = [], ph = []; let prev = null;
  // start the phase where MATLAB does: count integrators and sign
  for (const x of w){
    const [r, i] = freq(g, x); mag.push(Math.hypot(r, i)); let p = Math.atan2(i, r) * 180 / Math.PI;
    if (prev !== null){ while (p - prev > 180) p -= 360; while (p - prev < -180) p += 360; }
    ph.push(p); prev = p;
  }
  // shift by 360 so the low-frequency phase is near the value implied by poles/zeros at the origin
  const zp = roots(g.den).filter(z => Math.hypot(z[0], z[1]) < 1e-9).length - roots(g.num).filter(z => Math.hypot(z[0], z[1]) < 1e-9).length;
  const target = -90 * zp + (g.num[g.num.length - 1 - countZeroTail(g.num)] / g.den[g.den.length - 1 - countZeroTail(g.den)] < 0 ? -180 : 0);
  const shift = Math.round((target - ph[0]) / 360) * 360; return {mag, ph: ph.map(p => p + shift)};
}
const countZeroTail = p => { let k = 0; while (k < p.length - 1 && p[p.length - 1 - k] === 0) k++; return k; };
F.bode = (a, nout, ip) => {
  const {systems, specs, tArg} = sysList(a); const g0 = systems[0];
  let w = tArg ? arr(tArg) : null; if (w && w.length === 2 && a.some(x => x.k === 'cell')) w = null;
  const cellW = a.find(x => x.k === 'cell'); if (cellW){ const [lo, hi] = cellW.v.map(v => M.S(v)); w = Array.from({length: 600}, (_, k) => lo * Math.pow(hi / lo, k / 599)); }
  if (nout){ const ww = w || autoW(g0), d = bodeData(g0, ww); return [colv(d.mag), colv(d.ph), colv(ww)].slice(0, nout); }
  const f = M.curFig(ip); f.axes = []; f.cur = -1;
  B.subplot([num(2), num(1), num(1)], 0, ip); const a1 = M.curAx(ip, false);
  B.subplot([num(2), num(1), num(2)], 0, ip); const a2 = M.curAx(ip, false);
  systems.forEach((g, k) => {
    const ww = w || autoW(g), d = bodeData(g, ww), color = (specs[k] && specs[k].color) || M.COLORS[k % 7];
    M.addSeries(ip, a1, {type: 'line', x: ww, y: d.mag.map(m => 20 * Math.log10(m)), ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color});
    M.addSeries(ip, a2, {type: 'line', x: ww, y: d.ph, ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color});
  });
  a1.xscale = a2.xscale = 'log'; a1.grid = a2.grid = true; a1.title = 'Bode Diagram'; a1.ylabel = 'Magnitude (dB)'; a2.ylabel = 'Phase (deg)'; a2.xlabel = 'Frequency (rad/s)';
  ip.state.bodeAxes = [a1, a2];
};
F.bodemag = (a, n, ip) => { F.bode(a, 0, ip); const f = M.curFig(ip); f.axes = f.axes.slice(0, 1); f.axes[0].pos = null; f.cur = 0; f.axes[0].xlabel = 'Frequency (rad/s)'; };
function margins(g){
  const w = (() => { const base = autoW(g); const lo = base[0] / 10, hi = base[base.length - 1] * 10; return Array.from({length: 4000}, (_, k) => lo * Math.pow(hi / lo, k / 3999)); })();
  const d = bodeData(g, w);
  let Gm = Infinity, Wcg = NaN, Pm = Infinity, Wcp = NaN;
  for (let k = 1; k < w.length; k++){
    // phase crossover: phase passes -180 (mod 360)
    const p0 = d.ph[k - 1], p1 = d.ph[k];
    for (let m = -5; m <= 5; m++){ const L = -180 + 360 * m; if ((p0 - L) * (p1 - L) <= 0 && p0 !== p1){ const f = (L - p0) / (p1 - p0), wc = w[k - 1] * Math.pow(w[k] / w[k - 1], f), mg = d.mag[k - 1] * Math.pow(d.mag[k] / d.mag[k - 1], f); const gm = 1 / mg; if (gm < Gm || !isFinite(Gm)){ if (Math.abs(Math.log(gm)) < Math.abs(Math.log(Gm)) || !isFinite(Gm)){ Gm = gm; Wcg = wc; } } } }
    // gain crossover: |G| = 1
    const m0 = d.mag[k - 1] - 1, m1 = d.mag[k] - 1;
    if (m0 * m1 <= 0 && m0 !== m1){ const f = Math.log(d.mag[k - 1]) / (Math.log(d.mag[k - 1]) - Math.log(d.mag[k])), wc = w[k - 1] * Math.pow(w[k] / w[k - 1], f), ph = p0 + f * (p1 - p0); let pm = ((ph + 180) % 360 + 360) % 360; if (pm > 180) pm -= 360; if (Math.abs(pm) < Math.abs(Pm)){ Pm = pm; Wcp = wc; } }
  }
  return {Gm, Pm, Wcg, Wcp};
}
F.margin = (a, nout, ip) => {
  if (isN(a[0])) fail('margin(mag, phase, w) is not supported; pass a system.');
  const g = toTF(a[0]), m = margins(g);
  if (nout) return [num(m.Gm), num(m.Pm), num(m.Wcg), num(m.Wcp)].slice(0, nout);
  F.bode([g], 0, ip);
  const [a1, a2] = ip.state.bodeAxes;
  const db = 20 * Math.log10(m.Gm);
  a1.title = `Bode Diagram\nGm = ${isFinite(db) ? db.toFixed(3) + ' dB (at ' + gfmt(m.Wcg, 4) + ' rad/s)' : 'Inf dB'} ,  Pm = ${isFinite(m.Pm) ? m.Pm.toFixed(2) + ' deg (at ' + gfmt(m.Wcp, 4) + ' rad/s)' : 'Inf'}`;
  if (isFinite(m.Wcp)) M.addSeries(ip, a2, {type: 'refline', axis: 'x', v: m.Wcp, color: [0.5, 0.5, 0.5], ls: ':', lw: 0.5, label: ''});
  if (isFinite(m.Wcg)) M.addSeries(ip, a1, {type: 'refline', axis: 'x', v: m.Wcg, color: [0.5, 0.5, 0.5], ls: ':', lw: 0.5, label: ''});
};
F.allmargin = a => { const m = margins(toTF(a[0])); return mkstruct({GainMargin: num(m.Gm), GMFrequency: num(m.Wcg), PhaseMargin: num(m.Pm), PMFrequency: num(m.Wcp), Stable: F.isstable([feedbackUnity(toTF(a[0]))])}); };
const feedbackUnity = g => F.feedback([g, scalarTF(1)]);
F.bandwidth = a => { const g = toTF(a[0]); const dc = Math.abs(M.S(F.dcgain([g]))); const w = autoW(g); for (const x of w){ const [r, i] = freq(g, x); if (Math.hypot(r, i) < dc / Math.SQRT2) return num(x); } return num(Infinity); };
F.nyquist = (a, nout, ip) => {
  const {systems} = sysList(a); const g = systems[0]; const w = autoW(g);
  const re = [], im = []; for (const x of w){ const H = freq(g, x); re.push(H[0]); im.push(H[1]); }
  if (nout) return [colv(re), colv(im), colv(w)].slice(0, nout);
  const ax = M.curAx(ip, true);
  M.addSeries(ip, ax, {type: 'line', x: re, y: im, ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color: M.COLORS[0]});
  M.addSeries(ip, ax, {type: 'line', x: re.slice(), y: im.map(v => -v), ls: '--', marker: '', lw: 0.5, ms: 6, name: '', color: M.COLORS[0]});
  M.addSeries(ip, ax, {type: 'line', x: [-1], y: [0], ls: 'none', marker: '+', lw: 1, ms: 8, name: '', color: [0.85, 0.1, 0.1]});
  ax.title = 'Nyquist Diagram'; ax.xlabel = 'Real Axis'; ax.ylabel = 'Imaginary Axis'; ax.grid = true;
};
F.nichols = (a, n, ip) => { const g = toTF(a[0]), w = autoW(g), d = bodeData(g, w); const ax = M.curAx(ip, true); M.addSeries(ip, ax, {type: 'line', x: d.ph, y: d.mag.map(m => 20 * Math.log10(m)), ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color: M.COLORS[0]}); ax.title = 'Nichols Chart'; ax.xlabel = 'Open-Loop Phase (deg)'; ax.ylabel = 'Open-Loop Gain (dB)'; ax.grid = true; };
F.pzmap = (a, nout, ip) => {
  const g = toTF(a[0]), p = roots(g.den), z = roots(g.num);
  if (nout) return [M.fromC(p, true), M.fromC(z, true)].slice(0, nout);
  const ax = M.curAx(ip, true);
  M.addSeries(ip, ax, {type: 'line', x: p.map(q => q[0]), y: p.map(q => q[1]), ls: 'none', marker: 'x', lw: 1, ms: 9, name: 'poles', color: M.COLORS[0]});
  if (z.length) M.addSeries(ip, ax, {type: 'line', x: z.map(q => q[0]), y: z.map(q => q[1]), ls: 'none', marker: 'o', lw: 1, ms: 8, name: 'zeros', color: M.COLORS[0]});
  M.addSeries(ip, ax, {type: 'refline', axis: 'x', v: 0, color: [0.6, 0.6, 0.6], ls: ':', lw: 0.5, label: ''}); M.addSeries(ip, ax, {type: 'refline', axis: 'y', v: 0, color: [0.6, 0.6, 0.6], ls: ':', lw: 0.5, label: ''});
  ax.title = 'Pole-Zero Map'; ax.xlabel = 'Real Axis (seconds^{-1})'; ax.ylabel = 'Imaginary Axis (seconds^{-1})';
};
F.rlocus = (a, nout, ip) => {
  const g = toTF(a[0]); const n = g.num, d = g.den, ord = d.length - 1;
  let ks = a[1] ? arr(a[1]) : null;
  if (!ks){ ks = [0]; for (let k = 0; k < 300; k++) ks.push(Math.pow(10, -3 + 7 * k / 299)); }
  const branches = Array.from({length: ord}, () => ({re: [], im: []}));
  let prev = null;
  for (const k of ks){
    const P = padd(d, n.map(x => x * k)); let r = roots(P); while (r.length < ord) r.push([NaN, NaN]);
    if (prev){ // match each root to the nearest previous one
      const used = new Array(r.length).fill(false), ordered = [];
      for (const q of prev){ let best = -1, bd = Infinity; r.forEach((z, j) => { if (used[j]) return; const dd = Math.hypot(z[0] - q[0], z[1] - q[1]); if (dd < bd){ bd = dd; best = j; } }); used[best] = true; ordered.push(r[best]); }
      r = ordered;
    }
    r.forEach((z, j) => { branches[j].re.push(z[0]); branches[j].im.push(z[1]); }); prev = r;
  }
  if (nout){ const R = T(ord, ks.length); R.im = new Float64Array(ord * ks.length); branches.forEach((b, i) => b.re.forEach((x, k) => { R.re[i + k * ord] = x; R.im[i + k * ord] = b.im[k]; })); return [M.narrow(R), rowv(ks)].slice(0, nout); }
  const ax = M.curAx(ip, true);
  branches.forEach((b, i) => M.addSeries(ip, ax, {type: 'line', x: b.re, y: b.im, ls: '-', marker: '', lw: 1, ms: 6, name: '', color: M.COLORS[i % 7]}));
  const p = roots(d), z = roots(n);
  M.addSeries(ip, ax, {type: 'line', x: p.map(q => q[0]), y: p.map(q => q[1]), ls: 'none', marker: 'x', lw: 1, ms: 9, name: '', color: [0, 0, 0]});
  if (z.length) M.addSeries(ip, ax, {type: 'line', x: z.map(q => q[0]), y: z.map(q => q[1]), ls: 'none', marker: 'o', lw: 1, ms: 8, name: '', color: [0, 0, 0]});
  ax.title = 'Root Locus'; ax.xlabel = 'Real Axis (seconds^{-1})'; ax.ylabel = 'Imaginary Axis (seconds^{-1})';
};
F.sgrid = F.zgrid = (a, n, ip) => { M.curAx(ip, false).grid = true; };
B.sgrid = B.zgrid = F.sgrid;
F.place = a => fail('place is not supported yet.');
// numeric fallbacks so tf functions also work on numbers
for (const k of ['feedback', 'series', 'parallel']) if (!B[k]) B[k] = (a, n, ip) => F[k](a, n, ip);
// the rest of the toolbox is reached through the tf/ss objects; these names also exist for help, exist() and Tab completion
for (const k of ['nichols', 'allmargin', 'minreal', 'damp', 'lsim', 'impulse', 'nyquist', 'pzmap', 'rlocus', 'pole', 'zero', 'dcgain', 'bode', 'bodemag', 'margin', 'stepinfo', 'c2d', 'isstable', 'evalfr', 'freqresp', 'bandwidth', 'tfdata', 'zpkdata', 'ssdata', 'order']) if (!B[k] && F[k]) B[k] = (a, n, ip) => { if (!a.length || a[0].k !== 'obj') fail(`${k} needs a system made with tf, zpk or ss.`); return F[k](a, n, ip); };
B.step = B.step || ((a, n, ip) => F.step(a, n, ip));
B.isstable = B.isstable || (a => F.isstable(a));
B.tfdata = (a, n) => F.tfdata(a, n);
B.c2d = (a, n) => F.c2d(a, n);
// freqz(b, a, n) for digital filters
B.freqz = (a, nout, ip) => {
  const b = arr(a[0]), den = a[1] ? arr(a[1]) : [1], n = a[2] ? M.S(a[2]) : 512;
  const w = Array.from({length: n}, (_, k) => Math.PI * k / n), H = T(n, 1); H.im = new Float64Array(n);
  const ev = (p, x) => { let r = 0, i = 0; p.forEach((c, k) => { r += c * Math.cos(-x * k); i += c * Math.sin(-x * k); }); return [r, i]; };
  w.forEach((x, k) => { const [nr, ni] = ev(b, x), [dr, di] = ev(den, x), [r, i] = cdiv(nr, ni, dr, di); H.re[k] = r; H.im[k] = i; });
  if (nout) return [M.narrow(H), colv(w)].slice(0, nout);
  const f = M.curFig(ip); f.axes = []; f.cur = -1;
  B.subplot([num(2), num(1), num(1)], 0, ip); const a1 = M.curAx(ip, false); B.subplot([num(2), num(1), num(2)], 0, ip); const a2 = M.curAx(ip, false);
  const wn = w.map(x => x / Math.PI); let prev = null;
  M.addSeries(ip, a1, {type: 'line', x: wn, y: Array.from(H.re, (r, k) => 20 * Math.log10(Math.hypot(r, H.im[k]))), ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color: M.COLORS[0]});
  M.addSeries(ip, a2, {type: 'line', x: wn, y: Array.from(H.re, (r, k) => { let p = Math.atan2(H.im[k], r) * 180 / Math.PI; if (prev !== null){ while (p - prev > 180) p -= 360; while (p - prev < -180) p += 360; } prev = p; return p; }), ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color: M.COLORS[0]});
  a1.grid = a2.grid = true; a1.ylabel = 'Magnitude (dB)'; a2.ylabel = 'Phase (degrees)'; a2.xlabel = 'Normalized Frequency (×π rad/sample)';
};
// Butterworth analog prototype -> bilinear digital filter (lowpass/highpass)
B.butter = (a, nout) => {
  const n = M.S(a[0]), Wn = arr(a[1]), type = a[2] ? sv(a[2]).toLowerCase() : (Wn.length > 1 ? 'bandpass' : 'low');
  const analog = a.some(x => isStr(x) && sv(x) === 's');
  if (Wn.length > 1) fail('Band-pass Butterworth filters are not supported yet.');
  const poles = []; for (let k = 0; k < n; k++){ const th = Math.PI * (2 * k + n + 1) / (2 * n); poles.push([Math.cos(th), Math.sin(th)]); }
  let den = polyOf(poles).map(x => x), numP = [1];
  if (analog){ const wc = Wn[0]; const d = den.map((c, i) => c * Math.pow(wc, i)); let nm = [Math.pow(wc, n)]; if (type === 'high'){ nm = [1].concat(new Array(n).fill(0)); return [rowv(nm), rowv(d)].slice(0, Math.max(1, nout)); } return [rowv(nm), rowv(d)].slice(0, Math.max(1, nout)); }
  const wc = 2 * Math.tan(Math.PI * Wn[0] / 2); // prewarped, with T = 1 (fs = 2)
  let G = mkTF([1], den.map((c, i) => c / Math.pow(wc, n - i) * Math.pow(wc, n)).map((c, i) => c));
  // scale s -> s/wc
  const dd = den.map((c, i) => c * Math.pow(1 / wc, n - i)); G = mkTF([1], dd);
  if (type === 'high'){ const nn = [1].concat(new Array(n).fill(0)).map((c, i) => c * Math.pow(1 / wc, n - i)); G = mkTF(nn, dd); }
  const D = F.c2d([G, num(1), str('tustin')]);
  return [rowv(D.num.map(x => Math.abs(x) < 1e-15 ? 0 : x)), rowv(D.den)].slice(0, Math.max(1, nout));
};
});
