/* JScalc: limits, with the working.
   A limit is not guessed from a few ordinary numbers: 1 − cos(x) at x = 10⁻⁹ is 0 in them, and the answer goes with it. Here f is worked out to
   100 digits, or 320 where that is not enough, at points that close in (10⁻², 10⁻⁴ … 10⁻¹²⁸, or 10 … 10¹²⁸ for infinity), every number carries its own error, and a point whose
   digits have cancelled away is not used. The steps (L’Hôpital, highest power, conjugate, logarithm, squeeze) are built apart and use the same values.
   limits.at(f, x, a, side) → {k: 'num', v, t: exact text} | {k: 'inf', s: ±1} | {k: 'osc', lo, hi} | {k: 'none'} (no values there) | {k: '?'} */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, CI = NODE ? require('./calcint.js') : root.EC.calcint, B = NODE ? require('./calcbase.js') : root.EC.cb, CM = NODE ? require('./calcmore.js') : root.EC.calcmore;
const {K, SY, add, mul, div, pow, neg, sub, fn, numOf, simp, hasV, show, parse, deriv, clean, expand, flatten, poly, unwrap, math} = CI.kit, {step, fail, table} = B;
let P = 320; const D = math.bignumber(1).constructor.clone({precision: P, maxE: 9e15, minE: -9e15, toExpNeg: -9e15, toExpPos: 9e15, defaults: true}), O = new D(0), I = new D(1), PI = D.acos(-1), LOW = -Infinity;
const BAD = {bad: 'digits'}, DOM = {bad: 'domain'};   // digits lost; no real value there

/* ---------- a number with its error: {v, e}, |error| < 10^e ---------- */
const ex = v => v.isZero() ? LOW : v.e, N = (v, e) => { if (v.isNaN()) throw DOM; return {v, e: Math.max(e, ex(v) - P + 2)}; }, exact = v => ({v: new D(v), e: LOW});
const plus = (a, b, s) => { const v = s < 0 ? a.v.minus(b.v) : a.v.plus(b.v), e = Math.max(a.e, b.e); if (v.isNaN()) throw BAD; return e === LOW && v.isZero() ? {v, e} : N(v, Math.max(e, Math.max(ex(a.v), ex(b.v)) - P + 2)); };
const times = (a, b) => { const v = a.v.times(b.v); if (v.isNaN()) throw BAD; if (a.v.isZero() && a.e === LOW || b.v.isZero() && b.e === LOW) return exact(0); return N(v, Math.max(a.e + ex(b.v), b.e + ex(a.v), a.e + b.e) + 1); };
const known = a => { if (a.e > LOW && !(ex(a.v) > a.e + 3)) throw BAD; return a; };   // its sign and size are certain
const over = (a, b) => { if (b.v.isZero() && b.e === LOW) throw DOM; known(b); const v = a.v.div(b.v); if (v.isNaN()) throw BAD; return a.v.isZero() && a.e === LOW ? exact(0) : N(v, Math.max(a.e, ex(a.v) + b.e - ex(b.v)) - ex(b.v) + 1); };
const exp = a => { if (a.e > -3) throw BAD; const v = a.v.exp(); return N(v, ex(v) + a.e + 1); };
const ln = a => { if (a.v.isZero() && a.e === LOW) throw DOM; known(a); if (a.v.isNeg()) throw DOM; return N(a.v.ln(), a.e - ex(a.v) + 1); };
const root2 = a => { if (a.v.isZero() && a.e === LOW) return a; known(a); if (a.v.isNeg()) throw DOM; const v = a.v.sqrt(); return N(v, ex(v) + a.e - ex(a.v) + 1); };
const isInt = a => a.e === LOW && a.v.isInteger();
const small = a => { if (a.e > -3 || !a.v.isFinite()) throw BAD; return a; };
function power(a, b, q){   // q: the exponent as a fraction p/q with q odd, for the real root of a negative number
  if (isInt(b) && b.v.abs().lte(2000)){ const n = b.v.toNumber(); if (n === 0) return exact(1); if (a.v.isZero() && a.e === LOW){ if (n < 0) throw DOM; return a; } if (n < 0) known(a); const v = a.v.pow(n); return N(v, a.e === LOW ? LOW : ex(v) + a.e - ex(a.v) + 4); }
  if (a.v.isZero() && a.e === LOW){ if (b.v.gt(0)) return a; throw DOM; } known(a);
  if (a.v.isNeg()){ let odd; if (q) odd = q[0] % 2; else if (isInt(b)) odd = b.v.mod(2).isZero() ? 0 : 1; else throw DOM; const r = exp(times(b, ln({v: a.v.neg(), e: a.e}))); return odd ? {v: r.v.neg(), e: r.e} : r; }
  return exp(times(b, ln(a)));
}
const ratio = n => { n = unwrap(n); let s = 1; while (n.type === 'OperatorNode' && n.fn === 'unaryMinus'){ s = -s; n = unwrap(n.args[0]); } if (n.type !== 'OperatorNode' || n.fn !== 'divide') return null; const p = numOf(n.args[0]), q = numOf(n.args[1]); return Number.isInteger(p) && Number.isInteger(q) && q % 2 ? [Math.abs(p), Math.abs(q)] : null; };
const half = a => over(a, exact(2)), one = exact(1), min1 = a => ({v: a.v.neg(), e: a.e});
const F = {
  sin: a => N(small(a).v.sin(), a.e), cos: a => N(small(a).v.cos(), a.e), tan: a => over(F.sin(a), F.cos(a)), cot: a => over(F.cos(a), F.sin(a)), sec: a => over(one, F.cos(a)), csc: a => over(one, F.sin(a)),
  asin: a => { if (a.v.abs().gt(1)) throw DOM; return N(a.v.asin(), a.v.abs().lt(.9) ? a.e + 1 : a.e / 2 + 1); }, acos: a => { if (a.v.abs().gt(1)) throw DOM; return N(a.v.acos(), a.v.abs().lt(.9) ? a.e + 1 : a.e / 2 + 1); }, atan: a => N(a.v.isFinite() ? a.v.atan() : PI.div(2).times(a.v.s), a.e - 2 * Math.max(0, ex(a.v))),
  exp, ln, sqrt: root2, abs: a => ({v: a.v.abs(), e: a.e}), cbrt: a => { if (a.v.isZero() && a.e === LOW) return a; known(a); const v = a.v.cbrt(); return N(v, ex(v) + a.e - ex(a.v) + 1); },
  sinh: a => half(plus(exp(a), exp(min1(a)), -1)), cosh: a => half(plus(exp(a), exp(min1(a)), 1)), tanh: a => { const s = a.v.isNeg() ? -1 : 1, z = exp({v: a.v.abs().times(-2), e: a.e + 1}), r = over(plus(one, z, -1), plus(one, z, 1)); return s < 0 ? min1(r) : r; },
  asinh: a => { const s = a.v.isNeg(), b = F.abs(a), r = ln(plus(b, root2(plus(times(b, b), one, 1)), 1)); return s ? min1(r) : r; }, acosh: a => { if (a.v.lt(1)) throw DOM; return ln(plus(a, root2(plus(times(a, a), one, -1)), 1)); }, atanh: a => { if (a.v.abs().gte(1)) throw DOM; return half(ln(over(plus(one, a, 1), plus(one, a, -1)))); },
  sign: a => { if (a.v.isZero() && a.e === LOW) return exact(0); known(a); return exact(a.v.isNeg() ? -1 : 1); }, floor: a => { const f = a.v.floor(); if (a.e > LOW && (a.v.minus(f).lt(D.pow(10, a.e)) || f.plus(1).minus(a.v).lt(D.pow(10, a.e)) || a.e > -1)) throw BAD; return exact(f); }, ceil: a => min1(F.floor(min1(a)))
};
F.log = (a, b) => over(ln(a), ln(b || exact(10))); F.log10 = a => F.log(a); F.log2 = a => F.log(a, exact(2)); F.sech = a => over(one, F.cosh(a)); F.csch = a => over(one, F.sinh(a)); F.coth = a => over(one, F.tanh(a)); F.sgn = F.sign;
const CONST = {e: () => exp(one), pi: () => N(PI, LOW), tau: () => N(PI.times(2), LOW), phi: () => half(plus(one, root2(exact(5)), 1))};
const prec = p => { if (P !== p){ P = p; D.set({precision: p}); cst.clear(); } };
const TRIG = /^(sin|cos|tan|cot|sec|csc)$/, ARC = /^(asin|acos|atan)$/, cst = new Map();
/* f at one point */
function ev(n, x, X, o){
  const go = q => {
    if (q.type === 'ParenthesisNode') return go(q.content);
    if (q.type === 'ConstantNode'){ if (typeof q.value !== 'number') throw DOM; return exact(String(q.value)); }
    if (q.type === 'SymbolNode'){ if (q.name === x) return X; if (CONST[q.name]){ let c = cst.get(q.name); if (!c) cst.set(q.name, c = CONST[q.name]()); return c; } const s = o && o.scope && o.scope.get(q.name); if (typeof s === 'number') return exact(String(s)); fail(`“${q.name}” has no value here. Use ${x} and numbers only.`); }
    if (q.type === 'OperatorNode'){ const A = q.args;
      switch (q.fn){ case 'add': return A.slice(1).reduce((s, t) => plus(s, go(t), 1), go(A[0])); case 'subtract': return plus(go(A[0]), go(A[1]), -1); case 'multiply': return A.slice(1).reduce((s, t) => times(s, go(t)), go(A[0])); case 'divide': return over(go(A[0]), go(A[1])); case 'unaryMinus': return min1(go(A[0])); case 'unaryPlus': return go(A[0]);
        case 'pow': { const b = unwrap(A[0]); if (b.type === 'SymbolNode' && b.name === 'e' && x !== 'e') return exp(go(A[1])); return power(go(A[0]), go(A[1]), ratio(A[1])); } } }
    if (q.type === 'FunctionNode'){ const k = q.fn.name, A = q.args.map(go), g = Object.prototype.hasOwnProperty.call(F, k) ? F[k] : null, dg = o && o.deg;
      if (g){ if (dg && TRIG.test(k)) return g(over(times(A[0], CONST.pi()), exact(180))); const r = g(...A); return dg && ARC.test(k) ? over(times(r, exact(180)), CONST.pi()) : r; }
      if (k === 'max' || k === 'min') return A.reduce((s, t) => (known(plus(s, t, -1)).v.isNeg() ? k === 'min' : k === 'max') ? s : t); if (k === 'nthRoot') return power(A[0], over(exact(1), A[1] || exact(2)), A[1] && A[1].v.mod(2).isZero() ? null : [1, 3]);
      // a function without a 320-digit version (erf, Si, …): 12 digits are taken as right
      const y = (o && o.other || other)(q, A.map(t => t.v.toNumber())); if (typeof y !== 'number' || Number.isNaN(y)) throw DOM; return N(new D(y), Math.max(ex(new D(y)) - 12, ...A.map(t => t.e))); }
    throw DOM;
  };
  return go(n);
}
const other = (q, A) => { const g = CI.special[q.fn.name] || math[q.fn.name]; if (!g) fail(`“${q.fn.name}” is not a function this knows.`); try { const y = g(...A); return typeof y === 'number' ? y : NaN; } catch (e){ return NaN; } };

/* ---------- from the points to the limit ---------- */
const JIT = [I, D.sqrt(2), D.sqrt(7)];
function points(n, x, a, s, o){   // s: −1 from the left, +1 from the right; a: {v, e} or ±Infinity
  const inf = a === Infinity || a === -Infinity, G = []; let dom = 0, lost = 0;
  for (const k of (inf ? [1, 2, 4, 8, 16, 32, 64, 128] : [2, 4, 8, 16, 32, 64, 128]).filter(k => k < P / 3)){ const g = []; g.err = LOW;
    for (const j of JIT){ const h = D.pow(10, inf ? k : -k).times(j); try { const X = inf ? {v: a > 0 ? h : h.neg(), e: h.e - P + 2} : plus(a, {v: s > 0 ? h : h.neg(), e: h.e - P + 2}, 1), y = ev(n, x, X, o); if (y.v.isFinite() && y.e > LOW && !(y.e < -25 || ex(y.v) - y.e > 8)) throw BAD; g.push(y.v); g.err = Math.max(g.err, y.e); } catch (e){ if (e === DOM) dom++; else if (e === BAD || /precision/i.test(e && e.message || '')) lost++; else throw e; } }
    if (g.length > 1) G.push(g); }
  return {G, dom, lost};
}
const TEN = k => D.pow(10, k), mx = L => D.max(...L), mn = L => D.min(...L);
function settle(G){
  const n = G.length; if (n < 2) return null; const m = G.map(g => g[0]), S = G.map(g => mx(g).minus(mn(g))), last = G[n - 1], L = m[n - 1];
  const slack = last.err > LOW ? TEN(last.err + 1) : O, num = (v, u) => num0(v, D.max(u, slack)), same = last.every(v => v.isPositive() && !v.isZero()) ? 1 : last.every(v => v.isNeg() && !v.isZero()) ? -1 : 0;
  if (last.every(v => !v.isFinite())) return same ? {k: 'inf', s: same} : null; if (!last.every(v => v.isFinite())) return null;
  const d = m.map((v, i) => i ? v.minus(m[i - 1]).abs() : null), d1 = d[n - 1], d0 = n > 2 ? d[n - 2] : null;
  const tight = S[n - 1].lte(d1) || S[n - 1].lte(D.max(1, L.abs()).times(1e-14));
  if (tight){
    if (d1.isZero() && S[n - 1].isZero() && (n > 2 && m[n - 3].eq(L) || d1.isZero() && S[n - 2].isZero())) return num(L, TEN(-60));
    if (d1.lte(L.abs().times(1e-12))) return num(L, d1.times(d0 && d0.gt(0) && d1.lt(d0) ? D.max(d1.div(d0), 1e-20) : 1));
    if (L.abs().lt(1e-6) && L.abs().lte(m[n - 2].abs().times(1e-2)) && (!d0 || L.abs().lt(1e-12) || m[n - 2].abs().lte(m[n - 3].abs().times(.2)))) return num(O, O);
    if (d0 && d0.gt(0) && d1.lt(d0.times(1e-2)) && d1.lt(D.max(1, L.abs()).times(1e-3))) return num(L, d1.times(d1.div(d0)).times(10));
  }
  if (n < 3) return null;
  const A = i => G[i].map(v => v.abs());
  if (same && [n - 1, n - 2].every(i => mn(A(i)).gt(mx(A(i - 1)))) && d1.gte(d0.times(.9))) return {k: 'inf', s: same};
  if (n > 3 && S[n - 1].lt(d1.times(.6)) && d0.gt(0)){ // slow, as 1/ln(x): each step takes the same part of what is left
    const q = [n - 1, n - 2].map(i => d[i].div(d[i - 1]).toNumber()); if (q[0] > .2 && q[0] < .85 && Math.abs(q[0] - q[1]) < .12){
      const ait = L => L.slice(2).map((v, i) => { const p = v.minus(L[i + 1]), r = p.minus(L[i + 1].minus(L[i])); return r.isZero() ? v : v.minus(p.times(p).div(r)); }); let T = m.slice(-6); let r = ait(T), b = r[r.length - 1], c = r[r.length - 2] || b, u = b.minus(c).abs(); if (u.gt(1e-9) && r.length > 2){ const z = ait(r); if (z.length){ b = z[z.length - 1]; u = b.minus(r[r.length - 1]).abs(); } }
      if (b.abs().lt(Math.max(2e-2 * +L.abs(), 1e-9)) || b.abs().lt(1e-8)) return num(O, O); if (u.lt(1e-9)) return num(b, u); for (let den = 1; den <= 12; den++){ const p = Math.round(+b * den); if (p && Math.abs(+b - p / den) < .02 / den) return num(new D(p).div(den), O); } return Object.assign(num(b, u), {rough: true}); } }
  return null;
}
/* the exact name of a value known to ±u */
const R = (p, q) => q === 1 ? String(p) : `${p}/${q}`, minus = (s, neg) => neg ? '−' + s : s;
function cf(v, u, max){ let h1 = I, h0 = O, k1 = O, k0 = I, b = v; for (let i = 0; i < 40; i++){ const a = b.floor(); [h1, h0] = [a.times(h1).plus(h0), h1]; [k1, k0] = [a.times(k1).plus(k0), k1]; if (k1.gt(max)) return null; if (v.minus(h1.div(k1)).abs().lte(u)) return h1.abs().lte(max * 1e4) ? [h1.toNumber(), k1.toNumber()] : null; b = b.minus(a); if (b.isZero()) return null; b = I.div(b); } return null; }
const sq = n => { let o = 1; for (let k = 2; k * k <= n; k++) while (n % (k * k) === 0){ n /= k * k; o *= k; } return [o, n]; };
const timesT = (r, w) => { const [p, q] = r; return `${p === 1 ? '' : p}${w}${q === 1 ? '' : '/' + q}`; };
function name(v, u){
  if (v.isZero()) return '0'; const s = v.isNeg(), a = v.abs(), t = D.max(u, TEN(-40)).plus(a.times(TEN(-60))), fine = t.lt(a.times(1e-18)), lim = fine ? 1e6 : t.lt(1e-9) ? 200 : 12; let r = cf(a, t, lim); if (r) return minus(R(...r), s);
  const M = fine ? 400 : 24, rel = t.div(a).times(4), g = (z, m = M) => cf(z, z.abs().times(rel), m);
  if (r = g(a.div(PI))) return minus(timesT(r, 'π'), s); if (r = g(a.times(PI))) return minus(r[1] === 1 ? `${r[0]}/π` : `${r[0]}/(${r[1]}π)`, s); if (r = g(a.div(PI).div(PI))) return minus(timesT(r, 'π^2'), s);
  if (r = g(a.times(a), M * 4)){ const [o, w] = sq(r[0] * r[1]), k = CI.kit.rat(o / r[1]); if (k) return minus(timesT([Math.abs(k[0]), k[1]], `√${w}`), s); } if (r = g(a.times(a).div(PI))){ const [o, w] = sq(r[0] * r[1]), k = CI.kit.rat(o / r[1]); if (k) return minus(timesT([Math.abs(k[0]), k[1]], w === 1 ? '√π' : `√(${w}π)`), s); }
  if (r = g(a.times(a).times(PI), M * 4)){ const [o, w] = sq(r[0]), [o2, w2] = sq(r[1]); if (w === 1 && w2 === 1) return minus(o2 === 1 ? `${o}/√π` : `${o}/(${o2}√π)`, s); }
  const l = a.ln(), tl = rel; if (r = cf(l.abs(), D.max(tl, TEN(-40)), 24)) if (r[0] < 60){ const e = l.isNeg() ? '−' : ''; return minus(r[0] === 1 && r[1] === 1 ? l.isNeg() ? '1/e' : 'e' : r[0] === 1 && r[1] === 2 && !l.isNeg() ? '√e' : `e^(${e}${R(...r)})`, s); }
  const E = D.exp(1); if (r = g(a.div(E), 24)) return minus(timesT(r, 'e'), s); if (fine && a.lt(12) && (r = cf(a.exp(), a.exp().times(t).times(4), 200)) && r[0] < 1e4) return minus(`ln(${R(...r)})`, s);
  if (fine) for (const b of [2, 3, 5, 7, 10]) if (r = g(a.div(D.ln(b)), 24)) return minus(timesT(r, `ln(${b})`), s); if (fine) for (const b of [2, 3, 5, 10]) if (r = g(a.times(D.ln(b)), 24)) return minus(r[1] === 1 ? `${r[0]}/ln(${b})` : `${r[0]}/(${r[1]} ln(${b}))`, s);
  return null;
}
const num0 = (v, u) => { const t = name(v, new D(u)); let y = v.toNumber(); if (t && /^−?\d+(\/\d+)?$/.test(t)){ const [p, q] = t.replace('−', '-').split('/'); y = +p / (q || 1); } return {k: 'num', v: y, t}; };
const pointOf = (a, o) => typeof a === 'number' ? isFinite(a) ? exact(String(a)) : a : ev(a, '\u0000', null, o);
/* one side: 100 digits first, 320 when they do not settle it */
function side(n, x, a, s, o){ let r; prec(100); try { r = side1(n, x, a, s, o); if (r.k === 'num' && r.t || r.k === 'inf' || r.k === 'none') return r; if (r.k === 'osc') return r; } finally { prec(320); } const q = side1(n, x, a, s, o); return q.k === '?' ? r : q; }
/* the sign does not change among many points: x·sin(x) grows too, but both ways */
function steady(n, x, a, s, o){ const inf = typeof a === 'number', S = new Set(); for (let i = 1; i < 14; i++) try { const h = D.pow(10, inf ? 4 : -4).times(D.sqrt(i * i * i + 1)), y = ev(n, x, inf ? {v: a > 0 ? h : h.neg(), e: h.e - P + 2} : plus(a, {v: s > 0 ? h : h.neg(), e: h.e - P + 2}, 1), o); if (y.e === LOW || ex(y.v) - y.e > 3) S.add(y.v.isNeg()); } catch (e){ if (e !== DOM && e !== BAD) throw e; } return S.size < 2; }
function side1(n, x, a, s, o){
  const {G, dom, lost} = points(n, x, a, s, o); if (!G.length) return dom && !lost ? {k: 'none'} : {k: '?'}; const deep = G.length, r = settle(G); if (r && r.k === 'inf' && !steady(n, x, a, s, o)) return {k: 'osc', big: true}; if (r) return r; if (deep < 3) return {k: '?'};
  // it keeps moving: how far?
  const S = G.slice(-3).map(g => mx(g).minus(mn(g))), fin = G.flat().every(v => v.isFinite()); if (!fin || S.some(z => z.isZero()) || G.slice(-3).every(g => mn(g.map(v => v.abs())).gt(0)) && S[2].lt(S[0].times(1e-3))) return {k: '?'};
  const inf = typeof a === 'number', V = [], big = [mx(G[1].map(v => v.abs())), mx(G[deep - 1].map(v => v.abs()))]; if (big[1].gt(big[0].times(50))) return {k: 'osc', big: true};
  for (let i = 0; i < 60; i++) try { const h = D.pow(10, new D((inf ? 3 : -3) + i / 61)), y = ev(n, x, inf ? {v: a > 0 ? h : h.neg(), e: h.e - P + 2} : plus(a, {v: s > 0 ? h : h.neg(), e: h.e - P + 2}, 1), o); V.push(y.v.toNumber()); } catch (e){ if (e !== DOM && e !== BAD) throw e; }
  const near = z => Math.abs(z - Math.round(z * 2) / 2) < .03 ? Math.round(z * 2) / 2 : +z.toPrecision(3), lo = near(Math.min(...V)), hi = near(Math.max(...V)); return hi > lo ? {k: 'osc', lo, hi} : {k: '?'};
}
const eqL = (p, q) => p.k === q.k && (p.k === 'num' ? p.t && p.t === q.t || Math.abs(p.v - q.v) <= 1e-9 * Math.max(1, Math.abs(p.v)) : p.k === 'inf' ? p.s === q.s : true);
/* both sides: {k: 'num' | 'inf' | 'osc' | 'two' | 'none' | '?', left, right, only: 'left' | 'right'} */
function at(n, x, a, sd, o){
  if (typeof n === 'string') n = read(n, x); if (typeof a === 'string') a = point(a); const A = pointOf(a, o);
  if (typeof A === 'number') return side(n, x, A, 0, o); if (sd) return side(n, x, A, sd, o);
  const left = side(n, x, A, -1, o), right = side(n, x, A, 1, o); if (left.k === 'none' && right.k !== 'none') return {...right, left, right, only: 'right'}; if (right.k === 'none' && left.k !== 'none') return {...left, left, right, only: 'left'};
  if (left.k === '?' || right.k === '?') return {k: '?', left, right}; return eqL(left, right) ? {...right, left, right} : {k: 'two', left, right};
}

/* ---------- reading what was typed ---------- */
const INF = /^([+-]?)(?:inf(?:inity)?|∞|oo)$/i;
function read(s, x){ s = String(s ?? ''); if (!s.trim()) fail('Enter a function, for example sin(x)/x.'); try { return parse(s, x); } catch (e){ let n; try { n = math.parse(s.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt')); } catch (e2){ throw e; } return n; } }
/* 0, pi/2, inf, -inf, 0+, 2-  →  a number, a node, ±Infinity; .side for 0+ and 0− */
function point(s){ return where(s).a; }
function where(s){ s = String(s ?? '').trim().replace(/−/g, '-').replace(/⁺$/, '+').replace(/⁻$/, '-').replace(/\s+/g, ''); if (!s) fail('Enter the point x goes to: a number, inf or -inf.'); const m = INF.exec(s); if (m) return {a: m[1] === '-' ? -Infinity : Infinity, side: 0};
  let sd = 0; const w = /^(.+?)\^?([+-])$/.exec(s); if (w){ sd = w[2] === '+' ? 1 : -1; s = w[1]; } const n = parse(s, '\u0000'); let y = false; n.traverse(q => { if (q.type === 'SymbolNode') y = true; }); const c = y ? null : numOf(n); return {a: c != null ? c : n, side: sd}; }

/* ---------- the working ---------- */
const SUP = {'-1': '⁻', 0: '', 1: '⁺'}, valT = r => r.k === 'num' ? r.t || B.f(r.v, 9) : r.k === 'inf' ? r.s > 0 ? '+∞' : '−∞' : r.k === 'osc' ? 'no limit' : '?', valN = r => { if (r.k !== 'num') return null; if (/^−?\d+$/.test(r.t || '')) return K(r.v); try { return parse((r.t || String(r.v)).replace('√', 'sqrt').replace(/sqrt(\d+|π|e)/, 'sqrt($1)').replace(/(\d)(?=[a-zπ(])/g, '$1*'), '\u0000'); } catch (e){ return K(r.v); } };
const size = n => show(n).length;
/* the same quotient with equal factors cancelled, powers of one base joined and the numbers in front: sin(x)/6/x → sin(x)/(6x) */
function norm(n){ const g = split(n), M = new Map(); let p = g.s, q = 1, ok = true; const put = (z, d) => { z = unwrap(z); const c = numOf(z); if (c != null){ if (!Number.isInteger(c)) ok = false; if (d < 0) q *= c; else p *= c; return; } let b = z, e = 1; if (z.type === 'OperatorNode' && z.fn === 'pow' && Number.isInteger(numOf(z.args[1]))){ b = unwrap(z.args[0]); e = numOf(z.args[1]); } const k = show(b), o = M.get(k) || {b, e: 0}; o.e += d * e; M.set(k, o); }; g.up.forEach(z => put(z, 1)); g.dn.forEach(z => put(z, -1)); if (!ok || !q) return n;
  const gc = (a, b) => b ? gc(b, a % b) : Math.abs(a), k = gc(p, q) || 1; p /= k; q /= k; if (q < 0){ p = -p; q = -q; } const U = [], W = []; M.forEach(({b, e}) => { if (e > 0) U.push(e === 1 ? b : pow(b, K(e))); if (e < 0) W.push(e === -1 ? b : pow(b, K(-e))); }); if (Math.abs(p) !== 1) U.unshift(K(Math.abs(p))); if (q !== 1) W.unshift(K(q)); const T = prod(U), r = sgn(W.length ? div(T, prod(W)) : T, p); return r; }
function split(n){ const up = [], dn = []; let s = 1; const go = (q, d) => { q = unwrap(q); if (q.type === 'OperatorNode'){ if (q.fn === 'multiply') return q.args.forEach(t => go(t, d)); if (q.fn === 'divide'){ go(q.args[0], d); return go(q.args[1], !d); } if (q.fn === 'unaryMinus'){ s = -s; return go(q.args[0], d); } if (q.fn === 'pow'){ const c = numOf(q.args[1]); if (c != null && c < 0) return (d ? up : dn).push(c === -1 ? q.args[0] : pow(q.args[0], K(-c))); } } (d ? dn : up).push(q); }; go(n, false); return {up, dn, s}; }
const prod = L => L.length ? L.reduce((p, q) => mul(p, q)) : K(1), sgn = (n, s) => s < 0 ? neg(n) : n;
function explain(f, x, a, sd){
  const A = pointOf(a), inf = typeof A === 'number', aT = inf ? A > 0 ? '∞' : '−∞' : typeof a === 'number' ? show(K(a)) : show(a), to = `${x} → ${aT}${inf ? '' : SUP[sd]}`, LIM = n => `lim (${to}) ${n.type === 'OperatorNode' && /add|subtract/.test(n.fn) ? `(${show(n)})` : show(n)}`, memo = new Map(); let work = 0;
  const L = n => { const k = show(n); let r = memo.get(k); if (!r) memo.set(k, r = hasV(n, x) ? at(n, x, a, sd) : at(n, x, 0, 1)); return r; }, zero = r => r.k === 'num' && r.v === 0, pick = r => r.k === 'num' || r.k === 'inf', both = r => r.k === 'two' && r.left.k === 'inf' && r.right.k === 'inf', like = r => both(r) ? {k: 'inf', s: 1} : r, vT = r => both(r) ? '±∞' : valT(r);
  const okd = n => { try { const z = simp(n); return size(z) <= size(n) ? z : n; } catch (e){ return n; } };
  const here = n => { try { const y = ev(n, x, inf ? null : A); return y.v.toNumber(); } catch (e){ return NaN; } };
  /* → steps, or null when the working gets out of hand; T is the value they end at */
  function go(n, T, depth){
    if (depth > 9 || ++work > 60 || size(n) > 220) return null; n = unwrap(n); const q = n.type === 'OperatorNode' ? n.fn : n.type;
    if (!hasV(n, x)) return [step('A constant', `${LIM(n)} = <b>${valT(T)}</b>`)];
    if (!inf && T.k === 'num'){ const y = here(n); if (isFinite(y) && Math.abs(y - T.v) < 1e-9 * Math.max(1, Math.abs(y))) return [step(`Put ${x} = ${aT}`, `the function is continuous there, so its value is the limit`, `${LIM(n)} = <b>${valT(T)}</b>`)]; }
    if (inf && n.type === 'SymbolNode') return [step('Let x grow', `${LIM(n)} = <b>${valT(T)}</b>`)];
    if (q === 'pow' && hasV(n.args[1], x) && !(unwrap(n.args[0]).name === 'e')){ // f^g
      const [b, e] = n.args, lb = L(b), le0 = L(e), le = like(le0); if (!pick(lb) || !pick(le)) return null; const form = lb.k === 'num' && lb.v === 1 && le.k === 'inf' ? '1^∞' : zero(lb) && zero(le) ? '0^0' : lb.k === 'inf' && zero(le) ? '∞^0' : null;
      if (!form) return [step('Base and exponent', `the base goes to ${valT(lb)}`, `the exponent goes to ${valT(le)}`, `${LIM(n)} = <b>${valT(T)}</b>`)];
      const g = mul(e, fn('ln', b)), lg = L(g); if (!pick(lg)) return null; const S = go(g, lg, depth + 1); if (!S) return null;
      return [step(`The form ${form}`, `the base goes to ${valT(lb)}`, `the exponent goes to ${vT(le0)}`, `take the logarithm: y = ${show(n)}`, `ln(y) = ${show(g)}`), ...S, step('Back from the logarithm', `ln(y) → ${valT(lg)}`, `y → ${valT(lg) === '1' ? '' : `e^(${valT(lg)}) = `}<b>${valT(T)}</b>`)]; }
    if (q === 'pow' || n.type === 'FunctionNode' && n.args.length === 1){ const i = n.args[q === 'pow' && unwrap(n.args[0]).name === 'e' ? 1 : 0], li = L(i); if (!pick(li)) return null; const S = trivial(i) ? [] : go(i, li, depth + 1); return S && [step('Work from the inside', `${LIM(i)} is needed first`), ...S, step('Then the outside', `the inside goes to ${valT(li)}`, `${LIM(n)} = <b>${valT(T)}</b>`)]; }
    if (q === 'add' || q === 'subtract'){ const t = flatten(n), l = t.map(z => L(z.node)); if (l.some(both) && l.every(r => pick(r) || both(r))) return minusInf(n, t, l, T, depth); if (!l.every(pick)) return null; const up = l.some((r, i) => r.k === 'inf' && r.s * t[i].s > 0), dn = l.some((r, i) => r.k === 'inf' && r.s * t[i].s < 0);
      if (!(up && dn)){ const S = []; for (let i = 0; i < t.length; i++) if (!trivial(t[i].node)){ const Z = go(t[i].node, l[i], depth + 1); if (!Z) return null; if (Z.length > 1 || t.length < 4) S.push(...Z); } return [step('Term by term', ...t.map((z, i) => `${show(z.node)} → ${valT(l[i])}`)), ...S, step('Add the terms', `${LIM(n)} = <b>${valT(T)}</b>`)]; }
      return minusInf(n, t, l, T, depth); }
    // products and quotients
    const {up, dn, s} = split(n), Nn = okd(sgn(prod(up), s)), Dn = okd(prod(dn)), lN = L(Nn), lD = L(Dn);
    const sq0 = squeeze(n, [...up, ...dn.map(z => div(K(1), z))], T); if (sq0) return sq0; if (!pick(lN) && lN.k !== '?' || !pick(lD)) { if (lN.k === 'osc' && !lN.big && lD.k === 'inf') return [step('Squeeze', `${show(Nn)} stays between ${B.f(lN.lo)} and ${B.f(lN.hi)}`, `the bottom goes to ${valT(lD)}`, `${LIM(n)} = <b>0</b>`)]; return null; }
    if (dn.length && pick(lN)){
      const form = zero(lN) && zero(lD) ? '0/0' : lN.k === 'inf' && lD.k === 'inf' ? '∞/∞' : null, S0 = [`the top goes to ${valT(lN)}`, `the bottom goes to ${valT(lD)}`];
      if (!form) { if (zero(lD)) return [step(`Put ${x} = ${aT}`, ...S0, `the bottom gets small and stays ${T.k === 'inf' && (T.s > 0) === (lN.k === 'inf' ? lN.s > 0 : lN.v > 0) ? 'positive' : 'negative'}, so the fraction grows without bound`, `${LIM(n)} = <b>${valT(T)}</b>`)]; const inner = [Nn, Dn].flatMap((z, i) => trivial(z) || up.length > 1 && !i ? [] : go(z, [lN, lD][i], depth + 1) || []); return [...inner.slice(0, 12), step('Top and bottom', ...S0, `${LIM(n)} = <b>${valT(T)}</b>`)]; }
      if (form === '∞/∞'){ const h = highest(n, Nn, Dn, T); if (h) return h; }
      if (form === '0/0' && !inf){ const c = cancel(Nn, Dn, T, depth); if (c) return c; }
      return hopital(n, Nn, Dn, form, S0, T, depth) || growth(n, S0, T); }
    const l = up.map(L); if (!l.every(pick)) return null; const z = l.map(zero), i = l.map(r => r.k === 'inf');
    if (z.some(Boolean) && i.some(Boolean)){ // 0·∞: one factor goes under the line
      const small = prod(up.filter((_, k) => z[k])), big = prod(up.filter((_, k) => !z[k])), flip = q => { q = unwrap(q); const m = q.type === 'OperatorNode' && q.fn === 'pow' && unwrap(q.args[0]).name === 'e' ? pow(SY('e'), simp(neg(q.args[1]))) : simp(div(K(1), q)); return m; };
      const cand = [[sgn(big, s), flip(small)], [sgn(small, s), flip(big)]].map(([p, d]) => { const S = hopital(div(p, d), p, d, L(p).k === 'inf' ? '∞/∞' : '0/0', null, T, depth + 1); return S && {p, d, S, z: S.length * 200 + S.flat(3).join('').length}; }).filter(Boolean).sort((p, q) => p.z - q.z)[0]; if (!cand) return null;
      return [step('The form 0 · ∞', ...up.map((q, k) => `${show(q)} → ${valT(l[k])}`), 'write it as a fraction:', `${show(n)} = (${show(cand.p)})/(${show(cand.d)})`), ...cand.S]; }
    return [step('Factor by factor', ...up.map((q, k) => `${show(q)} → ${valT(l[k])}`), `${LIM(n)} = <b>${valT(T)}</b>`)];
  }
  const trivial = n => { n = unwrap(n); return !hasV(n, x) || n.type === 'SymbolNode' || !inf && isFinite(here(n)) || (() => { const p = poly(n, x); return !!p; })(); };
  function squeeze(n, F0, T){ if (!zero(T) || F0.length < 2) return null; const l = F0.map(L), k = l.findIndex(r => r.k === 'osc' && !r.big); if (k < 0) return null; const rest = prod(F0.filter((_, i) => i !== k)), lr = L(rest); if (!zero(lr)) return null; const r = l[k]; return [step('Squeeze theorem', `${show(F0[k])} has no limit, but it stays between ${B.f(r.lo)} and ${B.f(r.hi)}`, `the rest, ${show(simp(rest))}, goes to 0`, 'a bounded quantity times one that goes to 0 goes to 0', `${LIM(n)} = <b>0</b>`)]; }
  /* polynomials that share the factor x − a */
  function cancel(Nn, Dn, T, depth){ if (typeof a !== 'number') return null; const p = poly(Nn, x), d = poly(Dn, x); if (!p || !d || p.length > 8 || d.length > 8) return null; const dv = c => { const o = []; let r = 0; for (let i = c.length - 1; i >= 0; i--){ r = r * a + c[i]; o.unshift(r); } const rem = o.shift(); return Math.abs(rem) < 1e-9 ? o : null; }; let u = p, w = d, k = 0; for (;;){ const u1 = u.length > 1 && dv(u), w1 = w.length > 1 && dv(w); if (!u1 || !w1) break; u = u1; w = w1; k++; } if (!k) return null;
    const PN = c => CI.kit.polyNode(c.map(CI.kit.snap), x), un = PN(u), wn = PN(w), F1 = a === 0 ? show(k > 1 ? pow(SY(x), K(k)) : SY(x)) : `(${x} ${a < 0 ? '+' : '−'} ${show(K(Math.abs(a)))})${k > 1 ? '^' + k : ''}`, r = simp(div(un, wn)), S = go(r, T, depth + 1); return S && [step('The form 0/0', 'the top goes to 0', 'the bottom goes to 0', `so ${F1} is a factor of both`, `top = ${F1} · (${show(un)})`, `bottom = ${F1} · (${show(wn)})`, 'cancel it:', LIM(r)), ...S]; }
  /* the part of n that decides its size as x → ±∞ */
  function lead(n){ n = unwrap(n); if (!hasV(n, x)) return n; if (n.type === 'OperatorNode'){ if (n.fn === 'add' || n.fn === 'subtract'){ const t = flatten(n).map(z => ({s: z.s, n: lead(z.node)})); if (t.some(z => !z.n)) return null; let b = t[0]; for (const z of t.slice(1)){ const r = L(div(z.n, b.n)); if (r.k === 'inf') b = z; else if (r.k !== 'num') return null; } const E = t.filter(z => { const r = z === b ? {k: 'num', v: 1} : L(div(z.n, b.n)); return r.k === 'num' && r.v !== 0; }); const w = simp(E.map(z => sgn(z.n, z.s)).reduce((p, q) => add(p, q))); return numOf(w) === 0 ? null : w; }
      if (n.fn === 'multiply' || n.fn === 'divide'){ const A = n.args.map(lead); return A.every(Boolean) ? n.fn === 'multiply' ? A.reduce((p, q) => mul(p, q)) : div(...A) : null; } if (n.fn === 'unaryMinus'){ const q = lead(n.args[0]); return q && neg(q); } if (n.fn === 'pow' && !hasV(n.args[1], x)){ const q = lead(n.args[0]); return q && pow(q, n.args[1]); } if (n.fn === 'pow') return n; }
    if (n.type === 'FunctionNode' && n.name === 'sqrt'){ const q = lead(n.args[0]); if (!q) return null; const g = split(q); const pw = g.up.find(z => z.type === 'OperatorNode' && z.fn === 'pow' && z.args[0].name === x && numOf(z.args[1]) % 2 === 0) || null; if (g.s > 0 && !g.dn.length && pw && g.up.length <= 2){ const c = g.up.find(z => z !== pw), e = numOf(pw.args[1]) / 2, b = e === 1 ? SY(x) : pow(SY(x), K(e)), w = e % 2 && A < 0 ? neg(b) : b; if (!c) return w; if (numOf(c) != null) return mul(Number.isInteger(Math.sqrt(numOf(c))) ? K(Math.sqrt(numOf(c))) : fn('sqrt', c), w); } return fn('sqrt', q); } return n; }
  function highest(n, Nn, Dn, T){ if (!inf) return null; let p, d; try { p = lead(Nn); d = lead(Dn); } catch (e){ return null; } if (!p || !d) return null; const cN = show(p) !== show(Nn), cD = show(d) !== show(Dn); if (!cN && !cD && size(simp(div(p, d))) >= size(n)) return null; const r = simp(div(p, d)), lr = L(r); if (!eqL(lr, T) || L(div(Nn, p)).v !== 1 || L(div(Dn, d)).v !== 1) return null; if (hasV(r, x) && split(r).dn.length && split(r).up.some(z => hasV(z, x)) || /ln|\^\(|sin|cos/.test(show(r)) && hasV(r, x)) return null;
    return [step('The form ∞/∞', `the top goes to ${valT(L(Nn))}`, `the bottom goes to ${valT(L(Dn))}`, 'when x is very large only the fastest term of each matters'), step('Keep the fastest terms', ...(cN ? [`top: ${show(Nn)} ~ ${show(p)}`] : []), ...(cD ? [`bottom: ${show(Dn)} ~ ${show(d)}`] : []), `${LIM(n)} = ${LIM(r)}`, `= <b>${valT(T)}</b>`)]; }
  function growth(n, S0, T){ return inf && depthless(n) && (zero(T) || T.k === 'inf') ? [step('Which one grows faster?', ...S0, 'for large x:  ln(x) is slower than any power of x, and any power of x is slower than e^x', `the ${zero(T) ? 'bottom' : 'top'} wins`, `${LIM(n)} = <b>${valT(T)}</b>`)] : null; }
  const depthless = n => { let k = false; n.traverse(q => { if (q.type === 'OperatorNode' && q.fn === 'pow' && hasV(q.args[1], x) || q.type === 'FunctionNode' && /^(ln|sinh|cosh)$/.test(q.name)) k = true; }); return k; };
  function hopital(n, p, d, form, S0, T, depth){ if (depth > 9) return null; let p1, d1; try { p1 = simp(deriv(p, x)); d1 = simp(deriv(d, x)); } catch (e){ return null; } if (numOf(d1) === 0 || size(p1) + size(d1) > 200) return null; const c = simp(p1), e = simp(d1); let r = norm(div(c, e)); for (const z of [() => simp(div(c, e)), () => clean(simp(div(c, e)))]) try { const g = norm(z()); if (size(g) < size(r)) r = g; } catch (e2){} if (show(r) === show(n) || size(r) > size(n) * 3 + 40) return null; const lr = L(r); if (!eqL(lr, T)) return null; const S = go(r, T, depth + 1); if (!S) return null;
    return [step(`L’Hôpital’s rule (${form})`, ...(S0 || []), `top′ = ${show(c)}`, `bottom′ = ${show(e)}`, `${LIM(n)} = ${LIM(r)}`), ...S]; }
  function minusInf(n, t, l, T, depth){
    if (t.length === 2){ const [u, w] = t, isR = z => { z = unwrap(z); return z.type === 'FunctionNode' && z.name === 'sqrt'; }; if (u.s !== w.s && (isR(u.node) || isR(w.node))){ const sqr = z => { z = unwrap(z); return z.name === 'sqrt' ? z.args[0] : pow(z, K(2)); }, top = clean(sub(sqr(u.node), sqr(w.node))), bot = add(u.node, w.node), r = div(sgn(top, u.s), bot), S = go(r, T, depth + 1); if (S) return [step('The form ∞ − ∞', ...t.map((z, i) => `${show(z.node)} → ${vT(l[i])}`), 'multiply and divide by the conjugate:', `${show(n)} = (${show(sgn(top, u.s))})/(${show(bot)})`), ...S]; } }
    const Q = t.map(z => { const g = split(z.node); return {p: sgn(prod(g.up), g.s * z.s), d: prod(g.dn), f: g.dn.length}; }); if (Q.some(z => z.f)){ let p = Q[0].p, d = Q[0].d; for (const z of Q.slice(1)){ if (show(z.d) === show(d)) p = add(p, z.p); else { p = add(mul(p, z.d), mul(z.p, d)); d = mul(d, z.d); } } p = okd(clean(p)); d = okd(d); const r = div(p, d), S = go(r, T, depth + 1); if (S) return [step('The form ∞ − ∞', ...t.map((z, i) => `${show(z.node)} → ${vT(l[i])}`), 'write it as one fraction:', `${show(n)} = (${show(p)})/(${show(d)})`), ...S]; }
    if (inf){ const k = lead(n); if (k && eqL(L(k), T) && L(div(n, k)).v === 1) return [step('The form ∞ − ∞', ...t.map((z, i) => `${show(z.node)} → ${valT(l[i])}`), `the fastest term decides: ${show(k)}`, `${LIM(n)} = ${LIM(k)}`, `= <b>${valT(T)}</b>`)]; } return null; }
  const total = L(f), S = pick(total) ? (() => { try { return go(f, total, 0); } catch (e){ return null; } })() : null; return {total, S, LIM, to, aT, inf};
}
/* the numbers close to the point, to see it happen */
function values(f, x, a, sd){ const A = pointOf(a), rows = []; const put = X => { let y; try { const r = ev(f, x, X); y = r.v.isFinite() ? B.f(r.v.toNumber(), 8) : r.v.isNeg() ? '−∞' : '+∞'; } catch (e){ y = 'no value'; } rows.push([B.f(X.v.toNumber(), 8), y]); };
  if (typeof A === 'number') for (const k of [1, 2, 3, 4]) put(exact(D.pow(10, k).times(A > 0 ? 1 : -1))); else { if (sd <= 0) for (const k of [1, 2, 3]) put(plus(A, exact(D.pow(10, -k)), -1)); if (sd >= 0) for (const k of [3, 2, 1]) put(plus(A, exact(D.pow(10, -k)), 1)); } return table([x, 'f(' + x + ')'], rows); }
const say = r => r.k === 'num' ? `<b>${valT(r)}</b>${r.t && !/^−?\d+$/.test(r.t) ? ` = ${B.f(r.v, 8)}` : ''}` : r.k === 'inf' ? `<b>${valT(r)}</b>: it ${r.s > 0 ? 'grows' : 'falls'} without bound` : r.k === 'osc' ? r.big ? 'no limit: it swings wider and wider' : `no limit: it keeps moving between ${B.f(r.lo)} and ${B.f(r.hi)}` : r.k === 'none' ? 'the function has no real values on this side' : 'not found';
const LIMIT = 'The program is at its limit with this one: the points close in, but it cannot tell where they go. That does not mean there is no limit.';
function run(v){
  const x = 'x', f = read(v.F, x), W = where(v.a), sd = /right/.test(v.side || '') ? 1 : /left/.test(v.side || '') ? -1 : W.side, a = W.a; if (sd && typeof a === 'number' && !isFinite(a)) fail('Infinity is approached from one side only: choose “both sides”.');
  const E = explain(f, x, a, sd), r = E.total, o = {}, S = [step('The limit', E.LIM(f))], two = r.left && r.right, show2 = r.k === 'two' || r.only || r.k === 'osc' && two;
  if (r.k === '?') fail(LIMIT); if (r.k === 'none') { S.push(step('Result', `f(x) has no real values near x = ${E.aT}${sd ? sd > 0 ? ' on the right' : ' on the left' : ''}, so there is nothing to approach.`)); return {ans: {t: 'no values there'}, steps: S}; }
  if (show2 || r.k === 'osc'){ if (two && r.k !== 'osc') S.push(step('One side at a time', `from the left: ${say(r.left)}`, `from the right: ${say(r.right)}`)); }
  if (r.k === 'two' && !sd) for (const [q, w, t] of [[r.left, -1, 'left'], [r.right, 1, 'right']]){ const Z = explain(f, x, a, w).S; if (Z && Z.length < 5) S.push(...Z.map(([h, l]) => [`From the ${t}: ${h}`, l])); }
  if (E.S && !r.only) S.push(...E.S); else if (r.only){ const Z = explain(f, x, a, r.only === 'right' ? 1 : -1).S; if (Z) S.push(...Z); }
  S.push(step(E.S || r.k !== 'num' ? 'See it in numbers' : 'From the numbers', E.S || r.k !== 'num' ? '' : 'the rules above do not finish this one by hand; the value comes from f worked out to 320 digits, closer and closer to the point', values(f, x, a, sd)));
  if (r.k === 'num' || r.k === 'inf'){ o.t = r.k === 'num' ? r.t || B.f(r.v, 8) : r.s > 0 ? '+∞ (grows without bound)' : '−∞ (falls without bound)'; if (r.k === 'num') o.L = r.v; S.push(step('Result', `${E.LIM(f)} = ${say(r)}`, root.EC && root.EC.angle === 'deg' && /\b(a?(sin|cos|tan)|sec|csc|cot)\(/.test(show(f)) ? 'x is in radians: calculus uses radians, also when the calculator is in DEG' : '', r.only ? `f has real values only to the ${r.only} of ${E.aT}, so this is the limit from that side.` : '')); }
  else { o.t = 'does not exist'; S.push(step('Result', r.k === 'two' ? 'the two sides do not agree, so <b>the limit does not exist</b>' : `<b>the limit does not exist</b>: ${say(r).replace('no limit: ', '')}`)); }
  if (two){ o.l = valT(r.left).replace('?', 'no values'); o.r = valT(r.right).replace('?', 'no values'); } return {ans: o, steps: S};
}
const item = {name: 'Limits', items: [{id: 'lim', name: 'Limit of a function', fields: [['F', 'f(x)', '', 't'], ['a', 'x goes to (a number, inf, -inf)', '', 't'], ['side', 'From', '', 's:both sides|the right (+)|the left (−)']], sum: [['t', 'Limit', ''], ['L', 'As a decimal', '', 1, 8], ['l', 'From the left', ''], ['r', 'From the right', '']], ask: ['L'], run,
  ex: [['0/0: a cosine', {F: '(1 - cos(x))/x^2', a: '0', side: 'both sides'}], ['0/0: three times L’Hôpital', {F: '(x - sin(x))/x^3', a: '0', side: 'both sides'}], ['Factor and cancel', {F: '(x^2 - 4)/(x - 2)', a: '2', side: 'both sides'}], ['Infinity: highest power', {F: '(3x^2 - 5x + 1)/(2x^2 + 7)', a: 'inf', side: 'both sides'}], ['The number e', {F: '(1 + 1/x)^x', a: 'inf', side: 'both sides'}], ['0 · ∞, one side', {F: 'x*ln(x)', a: '0', side: 'the right (+)'}], ['∞ − ∞: conjugate', {F: 'sqrt(x^2 + 3x) - x', a: 'inf', side: 'both sides'}], ['Squeeze', {F: 'x^2*sin(1/x)', a: '0', side: 'both sides'}], ['Two sides differ', {F: 'abs(x)/x', a: '0', side: 'both sides'}], ['Without bound', {F: '1/x^2', a: '0', side: 'both sides'}]]}]};
{ const old = {...CM.P}; Object.keys(CM.P).forEach(k => delete CM.P[k]); Object.assign(CM.P, {lim: item}, old); }
const api = {at, run, read, where, side, explain, valT, say, LIMIT};
if (NODE) module.exports = api; else root.EC.limits = api;
})(typeof window !== 'undefined' ? window : globalThis);
