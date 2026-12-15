/* JScalc Lab: numeric library for the MATLAB interpreter. Element-wise math (real and complex), building and
   reshaping arrays, reductions, linear algebra (LU, QR, eig, SVD, ...), polynomials, interpolation, integration,
   ODE solvers, optimisation, FFT and filters, statistics, sets and random numbers (Mersenne Twister, same stream as MATLAB's rand). */
(function(root, factory){
  const M = typeof module === 'object' && module.exports ? require('./ml.js') : root.EC.ml;
  factory(M);
  if (typeof module === 'object' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this, function(M){
'use strict';
const {T, num, cpx, bool, empty, str, rowv, colv, N, S, sv, COLON, narrow, clone, className, INT, OBJ, B, fail, fin, satur, mkcell, mkstruct,
  index, binop, unop, transpose, mtimes, cmul, cdiv, csqrt, clog, cexp, cpow, rnd, each2, bdims, cat, range, gfmt} = M;
const EPS = 2.220446049250313e-16;
const isN = v => !!v && v.k === 'num';
const isStr = v => isN(v) && v.cls === 'char';
function numArg(v, name){
  if (isN(v)) return v;
  if (v && v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].toNum) return OBJ[v.cls].toNum(v);
  fail(`${name || 'The input'} must be numeric (got ${v ? className(v) : 'nothing'}).`);
}
function need(a, n){ if (a.length < n) fail('Not enough input arguments.'); }
const sc = (v, name) => { v = numArg(v, name); if (!N(v)) fail(`${name || 'The input'} must be a scalar.`); return v.re[0]; };
const intArg = (v, name) => { const x = sc(v, name); if (!Number.isInteger(x)) fail(`${name || 'The input'} must be an integer.`); return x; };
const arr = v => Array.from(numArg(v).re);
const flagsOf = a => a.filter(isStr).map(x => sv(x).toLowerCase());
const nonStr = a => a.filter(x => !isStr(x));
const isEmpty0 = v => isN(v) && v.r === 0 && v.c === 0;
const def = (names, f) => names.split(' ').forEach(n => { B[n] = f; });
const shapeLike = (v, a) => v.r === 1 ? rowv(a) : colv(a);
M.EPS = EPS;

/* ---------- sizes ---------- */
function sizeArgs(a){
  a = a.slice(); let cls = 'double';
  const li = a.findIndex(x => isStr(x) && sv(x).toLowerCase() === 'like');
  if (li >= 0){ const p = a[li + 1]; cls = p ? className(p) : 'double'; a = a.slice(0, li); }
  while (a.length && isStr(a[a.length - 1])) cls = sv(a.pop());
  const chk = x => { if (x !== x) fail('Size inputs must not be NaN.'); if (!Number.isInteger(x) && isFinite(x)) fail('Size inputs must be integers.'); if (!isFinite(x)) fail('Size inputs must be finite.'); return Math.max(0, x); };
  if (!a.length) return [1, 1, cls];
  if (a.length === 1){ const v = numArg(a[0], 'Size'); if (N(v) === 1){ const n = chk(v.re[0]); return [n, n, cls]; } const d = arr(v); if (d.slice(2).some(x => x !== 1)) fail('Only 2-D arrays are supported.'); return [chk(d[0]), chk(d[1]), cls]; }
  const d = a.map(x => sc(x, 'Size')); if (d.slice(2).some(x => x !== 1)) fail('Only 2-D arrays are supported.');
  return [chk(d[0]), chk(d[1]), cls];
}
function filled(a, val, cls0){ const [r, c, cls] = sizeArgs(a); const o = T(r, c, null, null, cls0 || cls); if (val) o.re.fill(val); return INT[o.cls] ? satur(o) : o; }
B.zeros = a => filled(a, 0); B.ones = a => filled(a, 1);
B.eye = a => { const [r, c, cls] = sizeArgs(a); const o = T(r, c, null, null, cls); for (let i = 0; i < Math.min(r, c); i++) o.re[i + i * r] = 1; return o; };
def('Inf inf', a => filled(a, Infinity)); def('NaN nan', a => filled(a, NaN));
B.pi = a => filled(a, Math.PI); B.e = a => filled(a, Math.E);
B.true = a => filled(a, 1, 'logical'); B.false = a => filled(a, 0, 'logical');
def('i j I J', () => cpx(0, 1));
B.eps = a => {
  if (a.length === 1 && isN(a[0]) && !isStr(a[0])){ const v = a[0]; return T(v.r, v.c, v.re.map(x => { x = Math.abs(x); if (!isFinite(x)) return NaN; if (x < 2.2250738585072014e-308) return 4.9406564584124654e-324; return Math.pow(2, Math.floor(Math.log2(x)) - 52); })); }
  if (a.length === 1 && isStr(a[0]) && sv(a[0]) === 'single') return num(Math.pow(2, -23));
  return filled(a, EPS);
};
B.realmax = () => num(Number.MAX_VALUE); B.realmin = () => num(2.2250738585072014e-308); B.flintmax = () => num(9007199254740992);
B.intmax = a => { const c = a.length ? sv(a[0]) : 'int32'; if (!INT[c]) fail('Invalid integer class.'); return T(1, 1, Float64Array.of(INT[c][1]), null, c); };
B.intmin = a => { const c = a.length ? sv(a[0]) : 'int32'; if (!INT[c]) fail('Invalid integer class.'); return T(1, 1, Float64Array.of(INT[c][0]), null, c); };
B.size = (a, nout) => {
  need(a, 1); const v = a[0];
  const sz = v.k === 'obj' ? (OBJ[v.cls] && OBJ[v.cls].size ? OBJ[v.cls].size(v) : [1, 1]) : [v.r, v.c];
  if (a.length > 1){ const d = intArg(a[1], 'Dimension'); return num(d <= 2 ? sz[d - 1] : 1); }
  if (nout <= 1) return rowv(sz);
  const o = []; for (let k = 0; k < nout; k++) o.push(num(k < nout - 1 ? (sz[k] !== undefined ? sz[k] : 1) : sz.slice(k).reduce((p, x) => p * x, 1) || (k >= sz.length ? 1 : 0)));
  if (nout >= 2) o[nout - 1] = num(nout - 1 < sz.length ? sz.slice(nout - 1).reduce((p, x) => p * x, 1) : 1);
  return o;
};
const sz2 = v => v.k === 'obj' ? (OBJ[v.cls] && OBJ[v.cls].size ? OBJ[v.cls].size(v) : [1, 1]) : [v.r, v.c];
B.numel = a => { const s = sz2(a[0]); return num(s[0] * s[1]); };
B.length = a => { const s = sz2(a[0]); return num(s[0] * s[1] === 0 ? 0 : Math.max(s[0], s[1])); };
B.ndims = () => num(2);
B.isempty = a => { const s = sz2(a[0]); return bool(s[0] * s[1] === 0); };
B.isscalar = a => { const s = sz2(a[0]); return bool(s[0] === 1 && s[1] === 1); };
B.isvector = a => { const s = sz2(a[0]); return bool((s[0] === 1 || s[1] === 1) && s[0] * s[1] >= 1); };
B.isrow = a => bool(sz2(a[0])[0] === 1); B.iscolumn = a => bool(sz2(a[0])[1] === 1);
B.ismatrix = () => bool(true); B.issquare = a => { const s = sz2(a[0]); return bool(s[0] === s[1]); };

/* ---------- element-wise math ---------- */
function map1(v, fr, fc, needC, keep){
  v = numArg(v);
  const n = N(v), o = T(v.r, v.c, null, null, keep ? v.cls : (v.cls === 'single' ? 'single' : 'double'));
  let cx = !!v.im;
  if (!cx && needC) for (let k = 0; k < n; k++) if (needC(v.re[k])){ cx = true; break; }
  if (!cx){ for (let k = 0; k < n; k++) o.re[k] = fr(v.re[k]); return fin(o); }
  if (!fc) fail('This function does not support complex numbers.');
  o.im = new Float64Array(n);
  for (let k = 0; k < n; k++){ const z = fc(v.re[k], v.im ? v.im[k] : 0); o.re[k] = z[0]; o.im[k] = z[1]; }
  return fin(o);
}
const csin = (a, b) => [Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b)];
const ccos = (a, b) => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)];
const ctan = (a, b) => { const s = csin(a, b), c = ccos(a, b); return cdiv(s[0], s[1], c[0], c[1]); };
const csinh = (a, b) => [Math.sinh(a) * Math.cos(b), Math.cosh(a) * Math.sin(b)];
const ccosh = (a, b) => [Math.cosh(a) * Math.cos(b), Math.sinh(a) * Math.sin(b)];
const ctanh = (a, b) => { const s = csinh(a, b), c = ccosh(a, b); return cdiv(s[0], s[1], c[0], c[1]); };
const casin = (a, b) => { const [zr, zi] = cmul(a, b, a, b); const [sr, si] = csqrt(1 - zr, -zi); const [lr, li] = clog(-b + sr, a + si); return [li, -lr]; };
const cacos = (a, b) => { const [x, y] = casin(a, b); return [Math.PI / 2 - x, -y]; };
const catan = (a, b) => { const [qr, qi] = cdiv(a, 1 + b, -a, 1 - b); const [lr, li] = clog(qr, qi); return [-li / 2, lr / 2]; };
const casinh = (a, b) => { const [zr, zi] = cmul(a, b, a, b); const [sr, si] = csqrt(zr + 1, zi); return clog(a + sr, b + si); };
const cacosh = (a, b) => { const [p, q] = csqrt(a + 1, b), [r, s] = csqrt(a - 1, b), [m, n] = cmul(p, q, r, s); return clog(a + m, b + n); };
const catanh = (a, b) => { const [p, q] = clog(1 + a, b), [r, s] = clog(1 - a, -b); return [(p - r) / 2, (q - s) / 2]; };
const inv1 = f => (a, b) => { const z = f(a, b); return cdiv(1, 0, z[0], z[1]); };
const invArg = f => (a, b) => { const z = cdiv(1, 0, a, b); return f(z[0], z[1]); };
const D2R = Math.PI / 180;
const sind = x => { const r = ((x % 360) + 360) % 360; if (r === 0 || r === 180) return 0; if (r === 90) return 1; if (r === 270) return -1; return Math.sin(x * D2R); };
const cosd = x => sind(x + 90);
const MATH = {
  sqrt: [Math.sqrt, csqrt, x => x < 0], exp: [Math.exp, cexp], log: [Math.log, clog, x => x < 0],
  log10: [Math.log10, (a, b) => { const z = clog(a, b); return [z[0] / Math.LN10, z[1] / Math.LN10]; }, x => x < 0],
  log1p: [Math.log1p, (a, b) => clog(1 + a, b), x => x < -1], expm1: [Math.expm1, (a, b) => { const z = cexp(a, b); return [z[0] - 1, z[1]]; }],
  sin: [Math.sin, csin], cos: [Math.cos, ccos], tan: [Math.tan, ctan],
  asin: [Math.asin, casin, x => Math.abs(x) > 1], acos: [Math.acos, cacos, x => Math.abs(x) > 1], atan: [Math.atan, catan],
  sinh: [Math.sinh, csinh], cosh: [Math.cosh, ccosh], tanh: [Math.tanh, ctanh],
  asinh: [Math.asinh, casinh], acosh: [Math.acosh, cacosh, x => x < 1], atanh: [Math.atanh, catanh, x => Math.abs(x) > 1],
  sec: [x => 1 / Math.cos(x), inv1(ccos)], csc: [x => 1 / Math.sin(x), inv1(csin)], cot: [x => 1 / Math.tan(x), inv1(ctan)],
  asec: [x => Math.acos(1 / x), invArg(cacos), x => Math.abs(x) < 1], acsc: [x => Math.asin(1 / x), invArg(casin), x => Math.abs(x) < 1], acot: [x => Math.atan(1 / x), invArg(catan)],
  sech: [x => 1 / Math.cosh(x), inv1(ccosh)], csch: [x => 1 / Math.sinh(x), inv1(csinh)], coth: [x => 1 / Math.tanh(x), inv1(ctanh)],
  asech: [x => Math.acosh(1 / x), invArg(cacosh), x => x <= 0 || x > 1], acsch: [x => Math.asinh(1 / x), invArg(casinh)], acoth: [x => Math.atanh(1 / x), invArg(catanh), x => Math.abs(x) < 1],
  sind: [sind], cosd: [cosd], tand: [x => { const s = sind(x), c = cosd(x); return c === 0 ? (s > 0 ? Infinity : -Infinity) : s / c; }],
  cotd: [x => { const s = sind(x), c = cosd(x); return s === 0 ? (c > 0 ? Infinity : -Infinity) : c / s; }], secd: [x => 1 / cosd(x)], cscd: [x => 1 / sind(x)],
  asind: [x => Math.asin(x) / D2R], acosd: [x => Math.acos(x) / D2R], atand: [x => Math.atan(x) / D2R], acotd: [x => Math.atan(1 / x) / D2R],
  deg2rad: [x => x * D2R, (a, b) => [a * D2R, b * D2R]], rad2deg: [x => x / D2R, (a, b) => [a / D2R, b / D2R]],
  gamma: [gamma], gammaln: [gammaln], erf: [erf], erfc: [erfc], erfinv: [erfinv], erfcinv: [x => erfinv(1 - x)], erfcx: [x => Math.exp(x * x) * erfc(x)],
  realsqrt: [x => { if (x < 0) fail('Realsqrt produced complex result.'); return Math.sqrt(x); }], reallog: [x => { if (x < 0) fail('Reallog produced complex result.'); return Math.log(x); }],
  nextpow2: [x => x === 0 ? 0 : Math.ceil(Math.log2(Math.abs(x)))], pow2: [x => Math.pow(2, x)],
  signum: [Math.sign],
};
for (const [k, [fr, fc, nc]] of Object.entries(MATH)) B[k] = a => { need(a, 1); return map1(a[0], fr, fc, nc); };
B.log2 = (a, nout) => {
  need(a, 1);
  if (nout >= 2){ const v = numArg(a[0]); const f = T(v.r, v.c), e = T(v.r, v.c); for (let k = 0; k < N(v); k++){ const x = v.re[k]; if (x === 0 || !isFinite(x)){ f.re[k] = x; e.re[k] = 0; continue; } let ex = Math.floor(Math.log2(Math.abs(x))) + 1, m = x / Math.pow(2, ex); if (Math.abs(m) >= 1){ m /= 2; ex++; } if (Math.abs(m) < 0.5){ m *= 2; ex--; } f.re[k] = m; e.re[k] = ex; } return [f, e]; }
  return map1(a[0], Math.log2, (p, q) => { const z = clog(p, q); return [z[0] / Math.LN2, z[1] / Math.LN2]; }, x => x < 0);
};
B.abs = a => { const v = numArg(a[0]); if (!v.im){ const o = map1(v, Math.abs, null, null, true); if (v.cls === 'char' || v.cls === 'logical') o.cls = 'double'; return o; } const o = T(v.r, v.c, null, null, v.cls === 'single' ? 'single' : 'double'); for (let k = 0; k < N(v); k++) o.re[k] = Math.hypot(v.re[k], v.im[k]); return o; };
B.sign = a => { const v = numArg(a[0]); if (!v.im) { const o = map1(v, x => x > 0 ? 1 : x < 0 ? -1 : x === 0 ? 0 : NaN, null, null, true); if (o.cls === 'char' || o.cls === 'logical') o.cls = 'double'; return o; } return map1(v, null, (p, q) => { const m = Math.hypot(p, q); return m ? [p / m, q / m] : [0, 0]; }); };
const roundFn = f => a => {
  need(a, 1); const v = numArg(a[0]);
  if (a.length > 1 && f === rnd){ const n = intArg(a[1], 'Digits'), s = Math.pow(10, n); return map1(v, x => n >= 0 ? rnd(x * s) / s : rnd(x / Math.pow(10, -n)) * Math.pow(10, -n), (p, q) => [rnd(p * s) / s, rnd(q * s) / s], null, true); }
  const o = map1(v, f, (p, q) => [f(p), f(q)], null, true); if (o.cls === 'char' || o.cls === 'logical') o.cls = 'double'; return o;
};
B.round = roundFn(rnd); B.floor = roundFn(Math.floor); B.ceil = roundFn(Math.ceil); B.fix = roundFn(Math.trunc);
B.real = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.slice(), null, v.cls === 'char' || v.cls === 'logical' ? 'double' : v.cls); };
B.imag = a => { const v = numArg(a[0]); return T(v.r, v.c, v.im ? v.im.slice() : null, null, v.cls === 'char' || v.cls === 'logical' ? 'double' : v.cls); };
B.conj = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.slice(), v.im ? v.im.map(x => -x) : null, v.cls); };
def('angle arg', a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map((x, k) => Math.atan2(v.im ? v.im[k] : 0, x))); });
B.complex = a => { need(a, 1); const x = numArg(a[0]), y = a[1] ? numArg(a[1]) : T(x.r, x.c); const [r, c] = bdims(x, y), o = T(r, c); o.im = new Float64Array(r * c); each2(x, y, r, c, (i, j, k) => { o.re[k] = x.re[i]; o.im[k] = y.re[j]; }); o.keepComplex = true; return o; };
B.isreal = a => bool(!(isN(a[0]) && a[0].im) && !(a[0] && a[0].keepComplex));
B.isnan = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map((x, k) => x !== x || (v.im && v.im[k] !== v.im[k]) ? 1 : 0), null, 'logical'); };
B.isinf = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map((x, k) => (x === Infinity || x === -Infinity || (v.im && Math.abs(v.im[k]) === Infinity)) ? 1 : 0), null, 'logical'); };
B.isfinite = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map((x, k) => isFinite(x) && (!v.im || isFinite(v.im[k])) ? 1 : 0), null, 'logical'); };
function intCls(a, b){ return INT[a.cls] ? a.cls : INT[b.cls] ? b.cls : (a.cls === 'single' || b.cls === 'single') ? 'single' : 'double'; }
function ew2(a, b, f, cls){ a = numArg(a); b = numArg(b); const [r, c] = bdims(a, b), o = T(r, c, null, null, cls || intCls(a, b)); each2(a, b, r, c, (i, j, k) => { o.re[k] = f(a.re[i], b.re[j]); }); return fin(o); }
const modf = (x, y) => { if (y === 0) return x; if (!isFinite(x)) return NaN; if (!isFinite(y)) return (x === 0 || Math.sign(x) === Math.sign(y)) ? x : y; const q = x / y, r = x - Math.floor(q) * y; if (Math.abs(r - y) <= EPS * Math.abs(y) * 4) return 0; if (Number.isInteger(q) ) return 0; return r; };
const remf = (x, y) => { if (y === 0) return NaN; if (!isFinite(x)) return NaN; if (!isFinite(y)) return x; const q = x / y; if (Number.isInteger(q)) return x === 0 ? x : 0 * Math.sign(x); return x - Math.trunc(q) * y; };
B.mod = a => { need(a, 2); return ew2(a[0], a[1], modf); };
B.rem = a => { need(a, 2); return ew2(a[0], a[1], remf); };
B.atan2 = a => { need(a, 2); return ew2(a[0], a[1], Math.atan2, 'double'); };
B.atan2d = a => { need(a, 2); return ew2(a[0], a[1], (y, x) => Math.atan2(y, x) / D2R, 'double'); };
B.hypot = a => { need(a, 2); return ew2(a[0], a[1], Math.hypot, 'double'); };
B.nthroot = a => { need(a, 2); return ew2(a[0], a[1], (x, n) => { if (x < 0 && n % 2 !== 1 && n % 2 !== -1) fail('If X is negative, N must be an odd integer.'); const r = x < 0 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n); const rr = Math.round(r); return Math.abs(Math.pow(rr, n) - x) <= EPS * Math.abs(x) * 4 && isFinite(r) ? rr : r; }, 'double'); };
B.realpow = a => { need(a, 2); return ew2(a[0], a[1], (x, y) => { const r = Math.pow(x, y); if (r !== r && x === x && y === y) fail('Realpow produced complex result.'); return r; }, 'double'); };
B.idivide = a => { need(a, 2); const opt = a[2] ? sv(a[2]) : 'fix'; const f = {fix: Math.trunc, floor: Math.floor, ceil: Math.ceil, round: rnd}[opt]; return ew2(a[0], a[1], (x, y) => f(x / y)); };
const gcd2 = (x, y) => { x = Math.abs(x); y = Math.abs(y); while (y){ [x, y] = [y, x % y]; } return x; };
B.gcd = (a, nout) => {
  need(a, 2);
  if (nout >= 3){ const x0 = sc(a[0]), y0 = sc(a[1]); let [or, r] = [x0, y0], [os, s] = [1, 0], [ot, t] = [0, 1]; while (r){ const q = Math.floor(or / r); [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; [ot, t] = [t, ot - q * t]; } if (or < 0){ or = -or; os = -os; ot = -ot; } return [num(or), num(os), num(ot)]; }
  return ew2(a[0], a[1], gcd2);
};
B.lcm = a => { need(a, 2); return ew2(a[0], a[1], (x, y) => x === 0 || y === 0 ? 0 : Math.abs(x * y) / gcd2(x, y)); };
const bitw = f => a => { need(a, 2); return ew2(a[0], a[1], (x, y) => { if (x < 0 || y < 0 || !Number.isInteger(x) || !Number.isInteger(y)) fail('Inputs must be nonnegative integers.'); return Number(f(BigInt(x), BigInt(y))); }); };
B.bitand = bitw((x, y) => x & y); B.bitor = bitw((x, y) => x | y); B.bitxor = bitw((x, y) => x ^ y);
B.bitshift = a => { need(a, 2); return ew2(a[0], a[1], (x, n) => n >= 0 ? x * Math.pow(2, n) : Math.floor(x / Math.pow(2, -n))); };
B.bitget = a => { need(a, 2); return ew2(a[0], a[1], (x, n) => Number((BigInt(x) >> BigInt(n - 1)) & 1n)); };
B.bitset = a => { need(a, 2); const v = a[2] ? sc(a[2]) : 1; return ew2(a[0], a[1], (x, n) => { const m = 1n << BigInt(n - 1); return Number(v ? BigInt(x) | m : BigInt(x) & ~m); }); };
// arithmetic as functions
const OPF = {plus: '+', minus: '-', times: '.*', rdivide: './', ldivide: '.\\', mtimes: '*', mrdivide: '/', mldivide: '\\', power: '.^', mpower: '^', eq: '==', ne: '~=', lt: '<', le: '<=', gt: '>', ge: '>=', and: '&', or: '|'};
for (const [k, op] of Object.entries(OPF)) B[k] = (a, n, ip) => { need(a, 2); let r = binop(op, a[0], a[1], ip); for (let i = 2; i < a.length && (op === '+' || op === '.*' || op === '&' || op === '|'); i++) r = binop(op, r, a[i], ip); return r; };
B.not = (a, n, ip) => unop('~', a[0], ip); B.uminus = (a, n, ip) => unop('-', a[0], ip); B.uplus = a => a[0];
B.xor = a => { need(a, 2); return ew2(a[0], a[1], (x, y) => ((x !== 0) !== (y !== 0)) ? 1 : 0, 'logical'); };
B.transpose = a => transpose(a[0], false); B.ctranspose = a => transpose(a[0], true);
B.colon = a => { need(a, 2); return a.length === 2 ? range(a[0], null, a[1]) : range(a[0], a[1], a[2]); };

/* ---------- special functions ---------- */
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function gamma(x){
  if (x !== x) return NaN;
  if (Number.isInteger(x)){ if (x <= 0) return Infinity; if (x <= 171){ let r = 1; for (let k = 2; k < x; k++) r *= k; return r; } return Infinity; }
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  if (x > 171.7) return Infinity;
  x -= 1; let a = LG[0]; const t = x + 7.5; for (let k = 1; k < 9; k++) a += LG[k] / (x + k);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}
function gammaln(x){
  if (x !== x) return NaN; if (x <= 0 && Number.isInteger(x)) return Infinity;
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - gammaln(1 - x);
  x -= 1; let a = LG[0]; const t = x + 7.5; for (let k = 1; k < 9; k++) a += LG[k] / (x + k);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function erfc(x){
  if (x !== x) return NaN;
  if (x < 0) return 2 - erfc(-x);
  if (x < 2) return 1 - erf(x);
  if (x > 27) return 0;
  // continued fraction (Lentz)
  let f = x, C = x, Dd = 0;
  for (let n = 1; n < 300; n++){ const an = n / 2; Dd = x + an * Dd; Dd = Dd === 0 ? 1e-300 : 1 / Dd; C = x + an / C; if (C === 0) C = 1e-300; const delta = C * Dd; f *= delta; if (Math.abs(delta - 1) < 1e-16) break; }
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
}
function erf(x){
  if (x !== x) return NaN;
  if (Math.abs(x) >= 2) return x > 0 ? 1 - erfc(x) : erfc(-x) - 1;
  let s = 0, t = x, n = 0; const x2 = x * x;
  while (Math.abs(t) > 1e-17 * Math.abs(s) || n < 3){ s += t / (2 * n + 1); n++; t *= -x2 / n; if (n > 200) break; }
  return 2 / Math.sqrt(Math.PI) * s;
}
function erfinv(y){
  if (y !== y || y < -1 || y > 1) return NaN; if (y === 1) return Infinity; if (y === -1) return -Infinity; if (y === 0) return 0;
  const w = -Math.log((1 - y) * (1 + y)); let x;
  if (w < 5){ let w2 = w - 2.5; let p = 2.81022636e-08; p = 3.43273939e-07 + p * w2; p = -3.5233877e-06 + p * w2; p = -4.39150654e-06 + p * w2; p = 0.00021858087 + p * w2; p = -0.00125372503 + p * w2; p = -0.00417768164 + p * w2; p = 0.246640727 + p * w2; p = 1.50140941 + p * w2; x = p * y; }
  else { let w2 = Math.sqrt(w) - 3; let p = -0.000200214257; p = 0.000100950558 + p * w2; p = 0.00134934322 + p * w2; p = -0.00367342844 + p * w2; p = 0.00573950773 + p * w2; p = -0.0076224613 + p * w2; p = 0.00943887047 + p * w2; p = 1.00167406 + p * w2; p = 2.83297682 + p * w2; x = p * y; }
  for (let k = 0; k < 3; k++){ const e = erf(x) - y; x -= e / (2 / Math.sqrt(Math.PI) * Math.exp(-x * x)); }
  return x;
}
M.sf = {gamma, gammaln, erf, erfc, erfinv};
B.factorial = a => map1(a[0], x => { if (x < 0 || !Number.isInteger(x)) fail('N must be a matrix of non-negative integers.'); if (x > 170) return Infinity; let r = 1; for (let k = 2; k <= x; k++) r *= k; return r; });
B.beta = a => { need(a, 2); return ew2(a[0], a[1], (p, q) => Math.exp(gammaln(p) + gammaln(q) - gammaln(p + q)), 'double'); };
function nck(n, k){ if (k < 0 || k > n) return 0; k = Math.min(k, n - k); let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
B.nchoosek = a => {
  need(a, 2); const v = numArg(a[0]), k = intArg(a[1], 'K');
  if (N(v) === 1) return num(nck(v.re[0], k));
  const items = arr(v), n = items.length, rows = [];
  const rec = (st, cur) => { if (cur.length === k){ rows.push(cur.map(i => items[i])); return; } for (let i = st; i < n; i++) rec(i + 1, cur.concat(i)); };
  rec(0, []);
  const o = T(rows.length, k, null, null, v.cls); rows.forEach((r, i) => r.forEach((x, j) => { o.re[i + j * rows.length] = x; })); return o;
};
B.perms = a => {
  const v = numArg(a[0]), items = arr(v), n = items.length, out = [];
  const idx = Array.from({length: n}, (_, i) => i), used = new Array(n).fill(false);
  const rec = cur => { if (cur.length === n){ out.push(cur.slice()); return; } for (let i = 0; i < n; i++) if (!used[i]){ used[i] = true; cur.push(i); rec(cur); cur.pop(); used[i] = false; } };
  rec([]); out.reverse();
  const o = T(out.length, n, null, null, v.cls); out.forEach((r, i) => r.forEach((x, j) => { o.re[i + j * out.length] = items[x]; })); return o;
};
B.primes = a => { const n = Math.floor(sc(a[0])); if (n < 2) return T(1, 0); const s = new Uint8Array(n + 1), o = []; for (let i = 2; i <= n; i++){ if (!s[i]){ o.push(i); for (let j = i * i; j <= n; j += i) s[j] = 1; } } return rowv(o); };
const isPrime = x => { if (x < 2 || !Number.isInteger(x)) return false; if (x < 4) return true; if (x % 2 === 0 || x % 3 === 0) return false; for (let i = 5; i * i <= x; i += 6) if (x % i === 0 || x % (i + 2) === 0) return false; return true; };
B.isprime = a => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map(x => isPrime(x) ? 1 : 0), null, 'logical'); };
B.factor = a => { let n = sc(a[0]); if (n < 0 || !Number.isInteger(n)) fail('N must be a nonnegative integer.'); if (n < 4) return rowv([n]); const o = []; for (let p = 2; p * p <= n; p++) while (n % p === 0){ o.push(p); n /= p; } if (n > 1) o.push(n); return rowv(o); };

/* ---------- type conversion ---------- */
const toCls = cls => a => {
  need(a, 1); const v = a[0];
  if (v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].toNum){ const o = clone(OBJ[v.cls].toNum(v)); o.cls = cls; return fin(o); }
  if (v.k === 'cell') fail(`Conversion to ${cls} from cell is not possible.`);
  if (!isN(v)) fail(`Conversion to ${cls} from ${className(v)} is not possible.`);
  const o = clone(v); o.cls = cls;
  if (cls === 'logical'){ for (let k = 0; k < N(o); k++){ if (o.re[k] !== o.re[k]) fail('NaN values cannot be converted to logicals.'); o.re[k] = o.re[k] !== 0 || (o.im && o.im[k] !== 0) ? 1 : 0; } o.im = null; return o; }
  return fin(o);
};
['double', 'single', 'logical', ...Object.keys(INT)].forEach(c => { B[c] = toCls(c); });
B.cast = a => { need(a, 2); const c = sv(a[1]); if (!B[c] || !(c === 'double' || c === 'single' || c === 'logical' || INT[c] || c === 'char')) fail(`Unsupported class '${c}'.`); return B[c]([a[0]]); };

/* ---------- building and reshaping ---------- */
B.linspace = a => { need(a, 2); const x0 = sc(a[0]), x1 = sc(a[1]), n = a.length > 2 ? Math.floor(sc(a[2])) : 100; if (n < 1) return T(1, 0); if (n === 1) return num(x1); const o = T(1, n), d = (x1 - x0) / (n - 1); for (let k = 0; k < n; k++) o.re[k] = x0 + k * d; o.re[n - 1] = x1; return o; };
B.logspace = a => { need(a, 2); const v = B.linspace([a[0], a[1], a[2] || num(50)]); v.re = v.re.map(x => Math.pow(10, x)); return v; };
B.magic = a => {
  const n = intArg(a[0], 'N');
  if (n < 1) return T(0, 0); if (n === 1) return num(1); if (n === 2) return M.fromRows([[4, 3], [1, 2]]);
  const o = T(n, n), set = (i, j, x) => { o.re[i + j * n] = x; }, get = (i, j) => o.re[i + j * n];
  if (n % 2){ for (let I = 1; I <= n; I++) for (let J = 1; J <= n; J++){ const A = ((I + J - (n + 3) / 2) % n + n) % n, Bv = ((I + 2 * J - 2) % n + n) % n; set(I - 1, J - 1, n * A + Bv + 1); } }
  else if (n % 4 === 0){ for (let I = 1; I <= n; I++) for (let J = 1; J <= n; J++){ const v = (I - 1) * n + J, K = Math.floor((I % 4) / 2) === Math.floor((J % 4) / 2); set(I - 1, J - 1, K ? n * n + 1 - v : v); } }
  else {
    const p = n / 2, m = B.magic([num(p)]), k = (n - 2) / 4;
    for (let i = 0; i < p; i++) for (let j = 0; j < p; j++){ const x = m.re[i + j * p]; set(i, j, x); set(i, j + p, x + 2 * p * p); set(i + p, j, x + 3 * p * p); set(i + p, j + p, x + p * p); }
    const cols = []; for (let j = 1; j <= k; j++) cols.push(j); for (let j = n - k + 2; j <= n; j++) cols.push(j);
    for (const j of cols) for (let i = 0; i < p; i++){ const t = get(i, j - 1); set(i, j - 1, get(i + p, j - 1)); set(i + p, j - 1, t); }
    for (const j of [1, k + 1]){ const i = k; const t = get(i, j - 1); set(i, j - 1, get(i + p, j - 1)); set(i + p, j - 1, t); }
  }
  return o;
};
B.hilb = a => { const n = intArg(a[0]), o = T(n, n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) o.re[i + j * n] = 1 / (i + j + 1); return o; };
B.pascal = a => { const n = intArg(a[0]), o = T(n, n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) o.re[i + j * n] = nck(i + j, j); return o; };
B.vander = a => { const v = arr(a[0]), n = v.length, m = a[1] ? intArg(a[1]) : n, o = T(n, m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) o.re[i + j * n] = Math.pow(v[i], m - 1 - j); return o; };
B.toeplitz = a => { const c = arr(a[0]), r = a[1] ? arr(a[1]) : c, m = c.length, n = r.length, o = T(m, n); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) o.re[i + j * m] = i >= j ? c[i - j] : r[j - i]; return o; };
B.hankel = a => { const c = arr(a[0]), m = c.length, r = a[1] ? arr(a[1]) : new Array(m).fill(0), n = r.length, o = T(m, n); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++){ const s = i + j; o.re[i + j * m] = s < m ? c[s] : r[s - m + 1]; } return o; };
B.compan = a => { const p = arr(a[0]), n = p.length - 1; if (n < 1) return T(0, 0); const o = T(n, n); for (let j = 0; j < n; j++) o.re[0 + j * n] = -p[j + 1] / p[0]; for (let i = 1; i < n; i++) o.re[i + (i - 1) * n] = 1; return o; };
B.diag = a => {
  need(a, 1); const v = numArg(a[0]), k = a[1] ? intArg(a[1]) : 0;
  if (v.r === 1 || v.c === 1){ const n = N(v), m = n + Math.abs(k), o = T(m, m, null, null, v.cls); if (v.im) o.im = new Float64Array(m * m); for (let i = 0; i < n; i++){ const r = k >= 0 ? i : i - k, c = k >= 0 ? i + k : i; o.re[r + c * m] = v.re[i]; if (v.im) o.im[r + c * m] = v.im[i]; } return o; }
  const out = [], oi = []; for (let i = 0; i < v.r; i++){ const j = i + k; if (j >= 0 && j < v.c){ out.push(v.re[i + j * v.r]); if (v.im) oi.push(v.im[i + j * v.r]); } }
  const o = T(out.length, 1, Float64Array.from(out), v.im ? Float64Array.from(oi) : null, v.cls); return narrow(o);
};
B.repmat = a => {
  need(a, 2); const v = a[0];
  let m, n; if (a.length >= 3){ m = intArg(a[1]); n = intArg(a[2]); } else { const d = arr(a[1]); m = d[0]; n = d.length > 1 ? d[1] : d[0]; }
  m = Math.max(0, m); n = Math.max(0, n);
  const ix = new Int32Array(v.r * m * v.c * n), R = v.r * m; let k = 0;
  for (let j = 0; j < v.c * n; j++) for (let i = 0; i < R; i++) ix[k++] = (i % v.r) + (j % v.c) * v.r;
  if (v.k === 'fh' || v.k === 'obj'){ if (m * n === 1) return v; fail('repmat is not supported for this type.'); }
  return M.gather(v, ix, R, v.c * n);
};
B.meshgrid = (a, nout) => {
  need(a, 1); const x = arr(a[0]), y = a.length > 1 ? arr(a[1]) : x, X = T(y.length, x.length), Y = T(y.length, x.length);
  for (let j = 0; j < x.length; j++) for (let i = 0; i < y.length; i++){ X.re[i + j * y.length] = x[j]; Y.re[i + j * y.length] = y[i]; }
  if (a.length > 2) fail('3-D meshgrid is not supported.');
  return nout >= 2 ? [X, Y] : X;
};
B.ndgrid = (a, nout) => { const [X, Y] = B.meshgrid([a[1] || a[0], a[0]], 2); return nout >= 2 ? [transpose(X), transpose(Y)] : transpose(X); };
B.reshape = a => {
  need(a, 2); const v = a[0]; let dims;
  if (a.length === 2) dims = arr(a[1]); else dims = a.slice(1).map(x => isEmpty0(x) ? null : sc(x));
  const n = v.k === 'num' || v.k === 'cell' || v.k === 'struct' ? N(v) : 1;
  const unk = dims.indexOf(null); if (unk >= 0){ const p = dims.reduce((q, x) => x === null ? q : q * x, 1); dims[unk] = n / p; if (!Number.isInteger(dims[unk])) fail(`Size of the dimension [] must be an integer: ${n} elements cannot be divided by ${p}.`); }
  while (dims.length > 2 && dims[dims.length - 1] === 1) dims.pop();
  if (dims.length > 2) fail('Only 2-D arrays are supported.');
  if (dims[0] * dims[1] !== n) fail(`Number of elements must not change. Use [] as one of the size inputs to automatically calculate the appropriate size for that dimension.`);
  const o = clone(v); o.r = dims[0]; o.c = dims[1]; return o;
};
B.squeeze = a => a[0];
B.permute = a => { const p = arr(a[1]); if (p[0] === 2 && p[1] === 1) return transpose(a[0], false); return a[0]; };
B.ipermute = B.permute;
B.cat = a => { need(a, 1); const d = intArg(a[0], 'Dimension'); if (d > 2) { const parts = a.slice(1).filter(x => !(isEmpty0(x))); if (parts.length > 1) fail('Only 2-D arrays are supported.'); return parts[0] || T(0, 0); } return cat(a.slice(1), d === 2); };
B.horzcat = a => cat(a, true); B.vertcat = a => cat(a, false);
B.blkdiag = a => { const m = a.reduce((s, v) => s + v.r, 0), n = a.reduce((s, v) => s + v.c, 0), o = T(m, n); let r0 = 0, c0 = 0; for (const v of a){ for (let j = 0; j < v.c; j++) for (let i = 0; i < v.r; i++) o.re[r0 + i + (c0 + j) * m] = v.re[i + j * v.r]; r0 += v.r; c0 += v.c; } return o; };
B.kron = a => { need(a, 2); const A = numArg(a[0]), Bm = numArg(a[1]), m = A.r * Bm.r, n = A.c * Bm.c, o = T(m, n); for (let i = 0; i < A.r; i++) for (let j = 0; j < A.c; j++) for (let k = 0; k < Bm.r; k++) for (let l = 0; l < Bm.c; l++) o.re[i * Bm.r + k + (j * Bm.c + l) * m] = A.re[i + j * A.r] * Bm.re[k + l * Bm.r]; return o; };
const triF = up => a => { const v = numArg(a[0]), k = a[1] ? intArg(a[1]) : 0, o = clone(v); for (let j = 0; j < v.c; j++) for (let i = 0; i < v.r; i++) if (up ? j - i < k : j - i > k){ o.re[i + j * v.r] = 0; if (o.im) o.im[i + j * v.r] = 0; } return narrow(o); };
B.triu = triF(true); B.tril = triF(false);
function firstDim(v){ return v.r !== 1 ? 1 : 2; }
B.circshift = a => {
  need(a, 2); const v = a[0]; let kr = 0, kc = 0; const K = arr(a[1]);
  if (a.length > 2){ const d = intArg(a[2]); if (d === 1) kr = K[0]; else kc = K[0]; }
  else if (K.length > 1){ kr = K[0]; kc = K[1]; }
  else if (firstDim(v) === 1) kr = K[0]; else kc = K[0];
  const ix = new Int32Array(N(v)); for (let j = 0; j < v.c; j++) for (let i = 0; i < v.r; i++){ const si = ((i - kr) % v.r + v.r) % v.r, sj = ((j - kc) % v.c + v.c) % v.c; ix[i + j * v.r] = si + sj * v.r; }
  return M.gather(v, ix, v.r, v.c);
};
const flipIdx = (v, dim) => { const ix = new Int32Array(N(v)); for (let j = 0; j < v.c; j++) for (let i = 0; i < v.r; i++) ix[i + j * v.r] = dim === 1 ? (v.r - 1 - i) + j * v.r : i + (v.c - 1 - j) * v.r; return M.gather(v, ix, v.r, v.c); };
B.fliplr = a => flipIdx(a[0], 2); B.flipud = a => flipIdx(a[0], 1);
B.flip = a => flipIdx(a[0], a[1] ? intArg(a[1]) : firstDim(a[0]));
B.rot90 = a => { const v = a[0]; let k = a[1] ? intArg(a[1]) : 1; k = ((k % 4) + 4) % 4; let o = v; for (let t = 0; t < k; t++) o = flipIdx(transpose(o, false), 1); return o; };

/* ---------- reductions ---------- */
function slices(v, dim){
  v = numArg(v);
  const r = v.r, c = v.c, sl = [];
  const get = (ix) => [ix.map(k => v.re[k]), v.im ? ix.map(k => v.im[k]) : null];
  if (dim === 'all'){ sl.push([Array.from(v.re), v.im ? Array.from(v.im) : null]); return {sl, r: 1, c: 1}; }
  if (dim == null){ if (r === 0 && c === 0){ sl.push([[], null]); return {sl, r: 1, c: 1}; } dim = r !== 1 ? 1 : 2; }
  if (dim === 1){ for (let j = 0; j < c; j++){ const ix = []; for (let i = 0; i < r; i++) ix.push(i + j * r); sl.push(get(ix)); } return {sl, r: 1, c, dim}; }
  if (dim === 2){ for (let i = 0; i < r; i++){ const ix = []; for (let j = 0; j < c; j++) ix.push(i + j * r); sl.push(get(ix)); } return {sl, r, c: 1, dim}; }
  for (let k = 0; k < r * c; k++) sl.push(get([k])); return {sl, r, c, dim};
}
function assemble(vals, r, c, cls){
  const o = T(r, c, null, null, cls || 'double');
  vals.forEach((x, k) => { if (Array.isArray(x)){ o.re[k] = x[0]; if (x[1]){ if (!o.im) o.im = new Float64Array(r * c); o.im[k] = x[1]; } } else o.re[k] = x; });
  return fin(o);
}
function dimOf(a, i){ if (a.length <= i) return null; const d = a[i]; if (isStr(d)){ return sv(d).toLowerCase() === 'all' ? 'all' : null; } if (isEmpty0(d)) return null; return intArg(d, 'Dimension'); }
function reduceFn(f, clsOut){
  return a => {
    need(a, 1); const v = numArg(a[0]), fl = flagsOf(a.slice(1)), omit = fl.includes('omitnan');
    const dim = dimOf(nonStr(a).length > 1 ? [a[0], nonStr(a)[1]] : [a[0]], 1) ?? (fl.includes('all') ? 'all' : null);
    const {sl, r, c} = slices(v, dim);
    const vals = sl.map(([re, im]) => { if (omit){ const keep = re.map((x, k) => !(x !== x || (im && im[k] !== im[k]))); re = re.filter((_, k) => keep[k]); if (im) im = im.filter((_, k) => keep[k]); } return f(re, im, v); });
    return assemble(vals, r, c, typeof clsOut === 'function' ? clsOut(v) : clsOut);
  };
}
const sumF = (re, im) => { let s = 0, t = 0; for (let k = 0; k < re.length; k++){ s += re[k]; if (im) t += im[k]; } return im ? [s, t] : s; };
const nativeCls = v => INT[v.cls] ? v.cls : v.cls === 'single' ? 'single' : 'double';
B.sum = reduceFn(sumF, nativeCls);
B.prod = reduceFn((re, im) => { let pr = 1, pi = 0; for (let k = 0; k < re.length; k++){ if (im) [pr, pi] = cmul(pr, pi, re[k], im[k]); else pr *= re[k]; } return im ? [pr, pi] : pr; }, nativeCls);
B.mean = reduceFn((re, im) => { const s = sumF(re, im), n = re.length; return Array.isArray(s) ? [s[0] / n, s[1] / n] : s / n; });
const sortNum = x => x.slice().sort((p, q) => p - q);
B.median = reduceFn(re => { if (!re.length) return NaN; if (re.some(x => x !== x)) return NaN; const s = sortNum(re), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; });
function modeOf(re){ if (!re.length) return [NaN, 0]; const s = sortNum(re.filter(x => x === x)); if (!s.length) return [NaN, 0]; let best = s[0], bc = 0, cur = s[0], cc = 0; for (const x of s){ if (x === cur) cc++; else { cur = x; cc = 1; } if (cc > bc){ bc = cc; best = cur; } } return [best, bc]; }
B.mode = (a, nout) => { const f = reduceFn(re => modeOf(re)[0]), g = reduceFn(re => modeOf(re)[1]); return nout >= 2 ? [f(a), g(a)] : f(a); };
function varOf(re, im, w){ const n = re.length; if (!n) return NaN; if (n === 1) return 0; let mr = 0, mi = 0; for (let k = 0; k < n; k++){ mr += re[k]; if (im) mi += im[k]; } mr /= n; mi /= n; let s = 0; for (let k = 0; k < n; k++){ const d = re[k] - mr, e = im ? im[k] - mi : 0; s += d * d + e * e; } return s / (w === 1 ? n : n - 1); }
const varFn = sq => a => {
  need(a, 1); const ns = nonStr(a); const w = ns.length > 1 && !isEmpty0(ns[1]) ? sc(ns[1]) : 0;
  const dim = ns.length > 2 ? dimOf(ns, 2) : (flagsOf(a).includes('all') ? 'all' : null);
  const omit = flagsOf(a).includes('omitnan');
  const {sl, r, c} = slices(numArg(a[0]), dim);
  return assemble(sl.map(([re, im]) => { if (omit){ const keep = re.map(x => x === x); re = re.filter((_, k) => keep[k]); if (im) im = im.filter((_, k) => keep[k]); } const vv = varOf(re, im, w); return sq ? Math.sqrt(vv) : vv; }), r, c);
};
B.var = varFn(false); B.std = varFn(true);
function mmax(isMax){
  const better = (a, b) => isMax ? a > b : a < b;
  return (a, nout) => {
    need(a, 1);
    if (a.length >= 2 && !isEmpty0(a[1])){ // max(A, B)
      const A = numArg(a[0]), Bv = numArg(a[1]);
      if (A.im || Bv.im){ const [r, c] = bdims(A, Bv), o = T(r, c); o.im = new Float64Array(r * c); each2(A, Bv, r, c, (i, j, k) => { const ma = Math.hypot(A.re[i], A.im ? A.im[i] : 0), mb = Math.hypot(Bv.re[j], Bv.im ? Bv.im[j] : 0); const pickA = mb !== mb || better(ma, mb) || ma === mb; o.re[k] = pickA ? A.re[i] : Bv.re[j]; o.im[k] = pickA ? (A.im ? A.im[i] : 0) : (Bv.im ? Bv.im[j] : 0); }); return fin(o); }
      return ew2(A, Bv, (x, y) => x !== x ? y : y !== y ? x : (better(y, x) ? y : x));
    }
    const v = numArg(a[0]), fl = flagsOf(a), incl = fl.includes('includenan');
    const dim = a.length >= 3 ? dimOf(a, 2) : (fl.includes('all') ? 'all' : null);
    if (N(v) === 0 && dim == null){ return nout >= 2 ? [T(0, 0), T(0, 0)] : T(0, 0); }
    const {sl, r, c} = slices(v, dim);
    const vals = [], idx = [];
    for (const [re, im] of sl){
      let bi = -1, bv = NaN, bm = NaN;
      for (let k = 0; k < re.length; k++){
        const m = im ? Math.hypot(re[k], im[k]) : re[k];
        if (m !== m){ if (incl){ bi = k; bm = NaN; break; } continue; }
        if (bi < 0 || better(m, bm) || (im && m === bm && better(Math.atan2(im[k], re[k]), Math.atan2(im[bi], re[bi])))){ bi = k; bm = m; }
      }
      if (bi < 0) bi = 0;
      vals.push(re.length ? (im ? [re[bi], im[bi]] : re[bi]) : NaN); idx.push(bi + 1);
    }
    const out = assemble(vals, r, c, v.cls === 'char' || v.cls === 'logical' ? 'double' : v.cls);
    if (v.cls === 'logical') out.cls = 'logical';
    return nout >= 2 ? [out, assemble(idx, r, c)] : out;
  };
}
B.max = mmax(true); B.min = mmax(false);
B.range = a => binop('-', B.max([a[0]]), B.min([a[0]]));
const anyAll = isAny => a => { need(a, 1); const v = numArg(a[0]); const dim = a.length > 1 ? dimOf(a, 1) : null; if (N(v) === 0 && dim == null) return bool(!isAny); const {sl, r, c} = slices(v, dim); return assemble(sl.map(([re, im]) => { const nz = k => re[k] !== 0 || (im && im[k] !== 0); for (let k = 0; k < re.length; k++){ if (re[k] !== re[k]) { if (isAny) continue; } if (isAny && nz(k) && re[k] === re[k]) return 1; if (!isAny && !nz(k)) return 0; } return isAny ? 0 : 1; }), r, c, 'logical'); };
B.any = anyAll(true); B.all = anyAll(false);
B.nnz = a => { const v = numArg(a[0]); let n = 0; for (let k = 0; k < N(v); k++) if (v.re[k] !== 0 || (v.im && v.im[k] !== 0)) n++; return num(n); };
function alongDim(v, dim, f){ // f(re, im) -> [re, im] same length
  v = numArg(v); if (dim == null) dim = firstDim(v);
  const o = T(v.r, v.c, null, null, v.cls === 'char' || v.cls === 'logical' ? 'double' : v.cls); let anyIm = false; const oi = new Float64Array(N(v));
  const run = ix => { const [re, im] = f(ix.map(k => v.re[k]), v.im ? ix.map(k => v.im[k]) : null); ix.forEach((k, t) => { o.re[k] = re[t]; if (im){ oi[k] = im[t]; anyIm = true; } }); };
  if (dim === 1) for (let j = 0; j < v.c; j++) run(Array.from({length: v.r}, (_, i) => i + j * v.r));
  else if (dim === 2) for (let i = 0; i < v.r; i++) run(Array.from({length: v.c}, (_, j) => i + j * v.r));
  else for (let k = 0; k < N(v); k++) run([k]);
  if (anyIm) o.im = oi; return fin(o);
}
const cumF = (op, init) => a => { need(a, 1); const rev = flagsOf(a).includes('reverse'); const dim = nonStr(a).length > 1 ? intArg(nonStr(a)[1]) : null; return alongDim(a[0], dim, (re, im) => { const n = re.length, or = new Array(n), oi = im ? new Array(n) : null; let s = init, t = 0; const order = rev ? [...Array(n).keys()].reverse() : [...Array(n).keys()]; for (const k of order){ [s, t] = op(s, t, re[k], im ? im[k] : 0); or[k] = s; if (oi) oi[k] = t; } return [or, oi]; }); };
B.cumsum = cumF((s, t, x, y) => [s + x, t + y], 0);
B.cumprod = cumF((s, t, x, y) => cmul(s, t, x, y), 1);
B.cummax = cumF((s, t, x) => [x !== x ? s : (s !== s || x > s ? x : s), 0], NaN);
B.cummin = cumF((s, t, x) => [x !== x ? s : (s !== s || x < s ? x : s), 0], NaN);
B.diff = a => {
  need(a, 1); let v = numArg(a[0]); const n = a.length > 1 && !isEmpty0(a[1]) ? intArg(a[1]) : 1; let dim = a.length > 2 ? intArg(a[2]) : null;
  for (let t = 0; t < n; t++){
    const d = dim || firstDim(v);
    if ((d === 1 ? v.r : v.c) <= 1){ if (dim) return d === 1 ? T(0, v.c) : T(v.r, 0); return T(0, 0); }
    const r = d === 1 ? v.r - 1 : v.r, c = d === 1 ? v.c : v.c - 1, o = T(r, c); if (v.im) o.im = new Float64Array(r * c);
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++){ const k1 = d === 1 ? (i + 1) + j * v.r : i + (j + 1) * v.r, k0 = i + j * v.r; o.re[i + j * r] = v.re[k1] - v.re[k0]; if (v.im) o.im[i + j * r] = v.im[k1] - v.im[k0]; }
    v = fin(o);
  }
  return v;
};
B.dot = a => { need(a, 2); const x = numArg(a[0]), y = numArg(a[1]); if (N(x) !== N(y)) fail('A and B must be the same size.'); if ((x.r === 1 || x.c === 1)){ let s = 0, t = 0; for (let k = 0; k < N(x); k++){ const ar = x.re[k], ai = x.im ? -x.im[k] : 0, br = y.re[k], bi = y.im ? y.im[k] : 0; s += ar * br - ai * bi; t += ar * bi + ai * br; } return t ? cpx(s, t) : num(s); } return B.sum([binop('.*', B.conj([x]), y)]); };
B.cross = a => { need(a, 2); const x = numArg(a[0]), y = numArg(a[1]); if (N(x) !== 3 || N(y) !== 3) fail('A and B must be of length 3.'); const [p, q, r] = x.re, [s, t, u] = y.re, o = [q * u - r * t, r * s - p * u, p * t - q * s]; return x.r === 1 ? rowv(o) : colv(o); };
B.trace = a => { const v = numArg(a[0]); if (v.r !== v.c) fail('Matrix must be square.'); let s = 0, t = 0; for (let i = 0; i < v.r; i++){ s += v.re[i + i * v.r]; if (v.im) t += v.im[i + i * v.r]; } return t ? cpx(s, t) : num(s); };

/* ---------- sorting, searching, sets ---------- */
function cmpNum(desc){ return (p, q) => { const a = p.v, b = q.v; if (a !== a) return b !== b ? p.i - q.i : (desc ? -1 : 1); if (b !== b) return desc ? 1 : -1; if (a !== b) return desc ? b - a : a - b; if (p.a !== undefined && p.a !== q.a) return desc ? q.a - p.a : p.a - q.a; return p.i - q.i; }; }
B.sort = (a, nout) => {
  need(a, 1); const v = a[0], fl = flagsOf(a.slice(1)), desc = fl.includes('descend');
  if (v.k === 'cell'){
    const s = v.v.map((x, i) => ({s: sv(x), i})); s.sort((p, q) => p.s < q.s ? (desc ? 1 : -1) : p.s > q.s ? (desc ? -1 : 1) : p.i - q.i);
    const o = mkcell(v.r, v.c, s.map(x => v.v[x.i])); return nout >= 2 ? [o, T(v.r, v.c, Float64Array.from(s.map(x => x.i + 1)))] : o;
  }
  const x = numArg(v), ns = nonStr(a); const dim = ns.length > 1 ? intArg(ns[1]) : firstDim(x);
  const I = T(x.r, x.c);
  const o = alongDim(x, dim, (re, im) => { const items = re.map((val, i) => im ? {v: Math.hypot(val, im[i]), a: Math.atan2(im[i], val), i} : {v: val, i}); items.sort(cmpNum(desc)); return [items.map(t => re[t.i]), im ? items.map(t => im[t.i]) : null]; });
  if (x.cls === 'char' || x.cls === 'logical' || INT[x.cls]) o.cls = x.cls;
  if (nout >= 2){ alongDim(x, dim, (re, im) => { const items = re.map((val, i) => im ? {v: Math.hypot(val, im[i]), a: Math.atan2(im[i], val), i} : {v: val, i}); items.sort(cmpNum(desc)); return [items.map(t => t.i + 1), null]; }).re.forEach((q, k) => { I.re[k] = q; }); return [o, I]; }
  return o;
};
B.issorted = a => { const x = arr(a[0]); for (let k = 1; k < x.length; k++) if (x[k] < x[k - 1]) return bool(false); return bool(true); };
B.sortrows = (a, nout) => {
  need(a, 1); const v = numArg(a[0]); let cols = a.length > 1 && !isStr(a[1]) ? arr(a[1]) : Array.from({length: v.c}, (_, j) => j + 1);
  if (a.length > 1 && isStr(a[a.length - 1]) && sv(a[a.length - 1]) === 'descend') cols = cols.map(x => -Math.abs(x));
  const rows = Array.from({length: v.r}, (_, i) => i);
  rows.sort((p, q) => { for (const cc of cols){ const j = Math.abs(cc) - 1, x = v.re[p + j * v.r], y = v.re[q + j * v.r]; if (x !== y) return cc > 0 ? x - y : y - x; } return p - q; });
  const o = index(v, [colv(rows.map(r => r + 1)), COLON]); return nout >= 2 ? [o, colv(rows.map(r => r + 1))] : o;
};
function keyOf(v, k){ return v.k === 'cell' ? sv(v.v[k]) : v.re[k]; }
function uniqueCore(v, stable){
  const n = v.k === 'cell' ? v.v.length : N(v), items = [];
  for (let k = 0; k < n; k++) items.push({key: keyOf(v, k), i: k});
  const firsts = new Map(); const order = [];
  for (const it of items){ const kk = typeof it.key === 'number' && it.key !== it.key ? 'NaN' + it.i : it.key; if (!firsts.has(kk)){ firsts.set(kk, it.i); order.push({key: it.key, i: it.i, kk}); } }
  if (!stable) order.sort((p, q) => { const a = p.key, b = q.key; if (typeof a === 'number'){ if (a !== a) return 1; if (b !== b) return -1; return a - b; } return a < b ? -1 : a > b ? 1 : 0; });
  const pos = new Map(order.map((o, t) => [o.kk, t]));
  const ic = items.map(it => pos.get(typeof it.key === 'number' && it.key !== it.key ? 'NaN' + it.i : it.key) + 1);
  return {order, ic};
}
B.unique = (a, nout) => {
  need(a, 1); const v = a[0], fl = flagsOf(a.slice(1)), stable = fl.includes('stable');
  if (fl.includes('rows') && v.k === 'num'){
    const rows = Array.from({length: v.r}, (_, i) => Array.from({length: v.c}, (_, j) => v.re[i + j * v.r]));
    const keys = rows.map(r => r.join(',')), seen = new Map(), ord = [];
    keys.forEach((k, i) => { if (!seen.has(k)){ seen.set(k, i); ord.push(i); } });
    if (!stable) ord.sort((p, q) => { for (let j = 0; j < v.c; j++){ const d = rows[p][j] - rows[q][j]; if (d) return d; } return 0; });
    const C = index(v, [colv(ord.map(i => i + 1)), COLON]); const pos = new Map(ord.map((i, t) => [keys[i], t + 1]));
    return nout >= 2 ? [C, colv(ord.map(i => i + 1)), colv(keys.map(k => pos.get(k)))] : C;
  }
  const {order, ic} = uniqueCore(v, stable), row = v.r === 1 && (v.k === 'cell' ? v.v.length : N(v)) > 0;
  let C;
  if (v.k === 'cell') C = row ? mkcell(1, order.length, order.map(o => v.v[o.i])) : mkcell(order.length, 1, order.map(o => v.v[o.i]));
  else { C = row ? rowv(order.map(o => v.re[o.i])) : colv(order.map(o => v.re[o.i])); C.cls = v.cls; if (!N(v)) C = T(0, v.r === 1 ? 0 : 1, null, null, v.cls); }
  if (nout >= 2) return [C, colv(order.map(o => o.i + 1)), colv(ic)];
  return C;
};
function setop(kind){
  return (a, nout) => {
    need(a, 2); const A = a[0], Bv = a[1], cellMode = A.k === 'cell' || Bv.k === 'cell', stable = flagsOf(a.slice(2)).includes('stable');
    const keysA = [], keysB = [];
    const nA = A.k === 'cell' ? A.v.length : N(A), nB = Bv.k === 'cell' ? Bv.v.length : N(Bv);
    for (let k = 0; k < nA; k++) keysA.push(A.k === 'cell' ? sv(A.v[k]) : (cellMode ? sv(A) : A.re[k]));
    for (let k = 0; k < nB; k++) keysB.push(Bv.k === 'cell' ? sv(Bv.v[k]) : (cellMode ? sv(Bv) : Bv.re[k]));
    if (A.k !== 'cell' && cellMode){ keysA.length = 0; keysA.push(sv(A)); }
    if (Bv.k !== 'cell' && cellMode){ keysB.length = 0; keysB.push(sv(Bv)); }
    const sB = new Map(); keysB.forEach((k, i) => { if (!sB.has(k)) sB.set(k, i); });
    const sA = new Map(); keysA.forEach((k, i) => { if (!sA.has(k)) sA.set(k, i); });
    let res = [], ia = [], ib = [];
    if (kind === 'union'){ const all = new Map(); keysA.forEach((k, i) => { if (!all.has(k)) all.set(k, ['a', i]); }); keysB.forEach((k, i) => { if (!all.has(k)) all.set(k, ['b', i]); }); res = [...all.keys()]; }
    else if (kind === 'intersect'){ res = [...sA.keys()].filter(k => sB.has(k)); ia = res.map(k => sA.get(k) + 1); ib = res.map(k => sB.get(k) + 1); }
    else if (kind === 'setdiff'){ res = [...sA.keys()].filter(k => !sB.has(k)); ia = res.map(k => sA.get(k) + 1); }
    else if (kind === 'setxor'){ res = [...sA.keys()].filter(k => !sB.has(k)).concat([...sB.keys()].filter(k => !sA.has(k))); }
    const cmp = (p, q) => typeof p === 'number' ? p - q : (p < q ? -1 : p > q ? 1 : 0);
    if (!stable){ const ord = res.map((k, t) => t).sort((p, q) => cmp(res[p], res[q])); res = ord.map(t => res[t]); ia = ia.length ? ord.map(t => ia[t]) : ia; ib = ib.length ? ord.map(t => ib[t]) : ib; }
    const col = (A.k !== 'cell' ? A.c === 1 && A.r > 1 : A.c === 1 && A.r > 1) && (Bv.c === 1 && Bv.r > 1 || nB <= 1);
    let C = cellMode ? (col ? mkcell(res.length, 1, res.map(str)) : mkcell(1, res.length, res.map(str))) : (col ? colv(res) : rowv(res));
    if (!res.length && !cellMode) C = T(col ? 0 : 1, col ? 1 : 0);
    return nout >= 2 ? [C, colv(ia), colv(ib)] : C;
  };
}
B.union = setop('union'); B.intersect = setop('intersect'); B.setdiff = setop('setdiff'); B.setxor = setop('setxor');
B.ismember = (a, nout) => {
  need(a, 2); const A = a[0], S2 = a[1];
  if (A.k === 'cell' || S2.k === 'cell' || (isStr(A) && S2.k === 'cell')){
    const set = new Map(); const keys = S2.k === 'cell' ? S2.v.map(x => sv(x)) : [sv(S2)]; keys.forEach((k, i) => { if (!set.has(k)) set.set(k, i + 1); });
    if (A.k === 'cell'){ const tf = T(A.r, A.c, Float64Array.from(A.v.map(x => set.has(sv(x)) ? 1 : 0)), null, 'logical'); return nout >= 2 ? [tf, T(A.r, A.c, Float64Array.from(A.v.map(x => set.get(sv(x)) || 0)))] : tf; }
    const k = sv(A); return nout >= 2 ? [bool(set.has(k)), num(set.get(k) || 0)] : bool(set.has(k));
  }
  const x = numArg(A), s = numArg(S2), set = new Map(); for (let k = 0; k < N(s); k++) if (!set.has(s.re[k])) set.set(s.re[k], k + 1);
  const tf = T(x.r, x.c, x.re.map(q => set.has(q) ? 1 : 0), null, 'logical');
  return nout >= 2 ? [tf, T(x.r, x.c, x.re.map(q => set.get(q) || 0))] : tf;
};
B.find = (a, nout) => {
  need(a, 1); const v = numArg(a[0]); const ns = nonStr(a); const lim = ns.length > 1 ? intArg(ns[1]) : Infinity, last = flagsOf(a).includes('last');
  let ix = []; for (let k = 0; k < N(v); k++) if (v.re[k] !== 0 || (v.im && v.im[k] !== 0)) ix.push(k);
  if (isFinite(lim)) ix = last ? ix.slice(Math.max(0, ix.length - lim)) : ix.slice(0, lim);
  const mk = vals => v.r === 1 && v.c !== 1 ? rowv(vals) : (ix.length || N(v) ? colv(vals) : (v.r === 1 ? T(1, 0) : T(0, v.c === 0 && v.r === 0 ? 0 : 1)));
  if (nout >= 2){ const r = mk(ix.map(k => k % v.r + 1)), c = mk(ix.map(k => Math.floor(k / v.r) + 1)); if (nout >= 3) return [r, c, mk(ix.map(k => v.re[k]))]; return [r, c]; }
  return mk(ix.map(k => k + 1));
};
B.accumarray = a => {
  need(a, 2); const s = numArg(a[0]), vals = numArg(a[1]); const two = s.c === 2 && s.r !== 1;
  const n = two ? s.r : N(s); const fn = a[3] && a[3].k === 'fh' ? a[3] : null; const ip = M.cur;
  let R = 0, C = 1; for (let k = 0; k < n; k++){ R = Math.max(R, s.re[k]); if (two) C = Math.max(C, s.re[k + s.r]); }
  if (a[2] && !isEmpty0(a[2])){ const d = arr(a[2]); R = Math.max(R, d[0]); C = Math.max(C, d[1] || 1); }
  const groups = new Map();
  for (let k = 0; k < n; k++){ const i = s.re[k] - 1, j = two ? s.re[k + s.r] - 1 : 0, key = i + j * R; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(N(vals) === 1 ? vals.re[0] : vals.re[k]); }
  const o = T(R, C); const fill = a[4] ? sc(a[4]) : 0; if (fill) o.re.fill(fill);
  groups.forEach((list, key) => { o.re[key] = fn ? sc(ip.f1(fn, [colv(list)])) : list.reduce((p, q) => p + q, 0); });
  return o;
};
B.histc = (a, nout) => {
  const x = numArg(a[0]), e = Array.from(numArg(a[1]).re), n = e.length, cnt = new Float64Array(n), bin = new Float64Array(N(x));
  for (let k = 0; k < N(x); k++){ const v = x.re[k]; let b = -1;
    if (v === e[n - 1]) b = n - 1; else { let lo = 0, hi = n - 1; if (v >= e[0] && v < e[n - 1]){ while (hi - lo > 1){ const m = (lo + hi) >> 1; if (v >= e[m]) lo = m; else hi = m; } b = lo; } }
    if (b >= 0){ cnt[b]++; bin[k] = b + 1; } }
  const out = x.r === 1 ? T(1, n, cnt) : T(n, 1, cnt);
  return nout >= 2 ? [out, T(x.r, x.c, bin)] : out;
};
// associated Legendre functions P_n^m(x), m = 0..n (with the Condon-Shortley phase, as MATLAB)
B.legendre = a => {
  const n = Math.round(M.S(a[0])), x = numArg(a[1]), o = T(n + 1, N(x));
  for (let k = 0; k < N(x); k++){
    const t = x.re[k], s = Math.sqrt(Math.max(0, 1 - t * t));
    for (let m = 0; m <= n; m++){
      let pmm = 1; for (let i = 1; i <= m; i++) pmm *= -(2 * i - 1) * s;
      let v;
      if (n === m) v = pmm;
      else { let p1 = t * (2 * m + 1) * pmm, p0 = pmm; if (n === m + 1) v = p1; else { for (let l = m + 2; l <= n; l++){ const p2 = ((2 * l - 1) * t * p1 - (l + m - 1) * p0) / (l - m); p0 = p1; p1 = p2; } v = p1; } }
      o.re[m + k * (n + 1)] = v;
    }
  }
  return o;
};
B.histcounts = (a, nout) => {
  need(a, 1); const x = arr(a[0]).filter(v => v === v); let edges;
  if (a.length > 1 && N(a[1]) > 1) edges = arr(a[1]);
  else {
    const mn = Math.min(...x), mx = Math.max(...x);
    let nb = a.length > 1 ? intArg(a[1]) : Math.max(1, Math.ceil(Math.sqrt(x.length)));
    if (!(a.length > 1) && x.length > 1){ const sd = Math.sqrt(varOf(x, null, 0)); const w0 = 3.5 * sd / Math.cbrt(x.length); if (w0 > 0){ const p = Math.pow(10, Math.floor(Math.log10(w0))), m = w0 / p; const w = p * (m < 1.5 ? 1 : m < 2.5 ? 2 : m < 4 ? 2.5 : m < 7.5 ? 5 : 10); const lo = Math.floor(mn / w) * w, hi = Math.max(lo + w, Math.ceil(mx / w) * w); nb = Math.max(1, Math.round((hi - lo) / w)); edges = Array.from({length: nb + 1}, (_, k) => lo + k * w); } }
    if (!edges){ const lo = x.length ? mn : 0, hi = x.length ? (mx > mn ? mx : mn + 1) : 1; edges = Array.from({length: nb + 1}, (_, k) => lo + (hi - lo) * k / nb); }
  }
  const nb = edges.length - 1, cnt = new Array(nb).fill(0);
  for (const v of x){ if (v < edges[0] || v > edges[nb]) continue; let k = nb - 1; if (v < edges[nb]){ let lo = 0, hi = nb; while (hi - lo > 1){ const mid = (lo + hi) >> 1; if (v >= edges[mid]) lo = mid; else hi = mid; } k = lo; } cnt[k]++; }
  return nout >= 2 ? [rowv(cnt), rowv(edges)] : rowv(cnt);
};
B.cov = a => {
  need(a, 1); if (a.length >= 2 && !isStr(a[1]) && N(a[1]) > 1){ const x = arr(a[0]), y = arr(a[1]); return B.cov([M.fromRows(x.map((v, k) => [v, y[k]]))]); }
  const v = numArg(a[0]); if (v.r === 1 || v.c === 1) return num(varOf(arr(v), null, 0));
  const n = v.r, m = v.c, mu = []; for (let j = 0; j < m; j++){ let s = 0; for (let i = 0; i < n; i++) s += v.re[i + j * n]; mu.push(s / n); }
  const o = T(m, m); for (let p = 0; p < m; p++) for (let q = 0; q < m; q++){ let s = 0; for (let i = 0; i < n; i++) s += (v.re[i + p * n] - mu[p]) * (v.re[i + q * n] - mu[q]); o.re[p + q * m] = s / (n - 1); }
  return o;
};
B.corrcoef = a => { const C = B.cov(a), m = C.r; if (m === 1) return num(1); const o = T(m, m); for (let p = 0; p < m; p++) for (let q = 0; q < m; q++) o.re[p + q * m] = C.re[p + q * m] / Math.sqrt(C.re[p + p * m] * C.re[q + q * m]); return o; };
const pctOf = (s, p) => { const n = s.length; if (!n) return NaN; const pos = p / 100 * n - 0.5; if (pos <= 0) return s[0]; if (pos >= n - 1) return s[n - 1]; const i = Math.floor(pos); return s[i] + (pos - i) * (s[i + 1] - s[i]); };
B.prctile = a => { need(a, 2); const ps = arr(a[1]); const {sl} = slices(numArg(a[0]), a[2] ? intArg(a[2]) : null); const res = sl.map(([re]) => ps.map(p => pctOf(sortNum(re.filter(x => x === x)), p))); if (res.length === 1) return numArg(a[1]).r === 1 && numArg(a[0]).r === 1 ? rowv(res[0]) : (N(a[1]) === 1 ? num(res[0][0]) : (numArg(a[0]).r === 1 ? rowv(res[0]) : colv(res[0]))); const o = T(ps.length, res.length); res.forEach((col, j) => col.forEach((x, i) => { o.re[i + j * ps.length] = x; })); return o; };
B.quantile = a => { need(a, 2); return B.prctile([a[0], binop('*', a[1], num(100)), ...a.slice(2)]); };
B.zscore = a => { const v = numArg(a[0]); const mu = B.mean([v]), sd = B.std([v]); return binop('./', binop('-', v, mu), sd); };
B.normpdf = a => { const x = numArg(a[0]), mu = a[1] || num(0), s = a[2] || num(1); const [r, c] = bdims(bdims2(x, mu), s); return ew3(x, mu, s, (xx, m, sg) => Math.exp(-0.5 * ((xx - m) / sg) ** 2) / (sg * Math.sqrt(2 * Math.PI))); };
B.normcdf = a => { const x = numArg(a[0]); return ew3(x, a[1] || num(0), a[2] || num(1), (xx, m, sg) => 0.5 * erfc(-(xx - m) / (sg * Math.SQRT2))); };
B.norminv = a => { const p = numArg(a[0]); return ew3(p, a[1] || num(0), a[2] || num(1), (pp, m, sg) => m + sg * Math.SQRT2 * erfinv(2 * pp - 1)); };
function bdims2(a, b){ const [r, c] = bdims(a, b); return T(r, c); }
function ew3(a, b, c, f){ const t = bdims2(bdims2(a, b), c), o = T(t.r, t.c); const g = (v, i, j) => v.re[(v.r === 1 ? 0 : i) + (v.c === 1 ? 0 : j * v.r)]; for (let j = 0; j < t.c; j++) for (let i = 0; i < t.r; i++) o.re[i + j * t.r] = f(g(a, i, j), g(b, i, j), g(c, i, j)); return o; }

/* ---------- random numbers: MT19937, same doubles as MATLAB's twister ---------- */
class MT {
  constructor(s){ this.mt = new Uint32Array(624); this.seed(s); }
  seed(s){ const mt = this.mt; mt[0] = s >>> 0; for (let i = 1; i < 624; i++){ const p = mt[i - 1] ^ (mt[i - 1] >>> 30); mt[i] = (Math.imul(1812433253, p) + i) >>> 0; } this.i = 624; this.s = s; this.spare = null; }
  u32(){ const mt = this.mt; if (this.i >= 624){ for (let k = 0; k < 624; k++){ const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff); mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); } this.i = 0; } let y = mt[this.i++]; y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18; return y >>> 0; }
  rand(){ const a = this.u32() >>> 5, b = this.u32() >>> 6; return (a * 67108864 + b) / 9007199254740992; }
  randn(){ if (this.spare != null){ const s = this.spare; this.spare = null; return s; } let u, v, s; do { u = 2 * this.rand() - 1; v = 2 * this.rand() - 1; s = u * u + v * v; } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); this.spare = v * m; return u * m; }
}
M.init.push(ip => { ip.state.mt = new MT(5489); });
const mt = ip => ip.state.mt || (ip.state.mt = new MT(5489));
B.rand = (a, n, ip) => { const o = filled(a.filter(x => !(isStr(x) && ['double', 'single'].includes(sv(x)))), 0); const g = mt(ip); for (let k = 0; k < N(o); k++) o.re[k] = g.rand(); return o; };
B.randn = (a, n, ip) => { const o = filled(a.filter(x => !(isStr(x) && ['double', 'single'].includes(sv(x)))), 0); const g = mt(ip); for (let k = 0; k < N(o); k++) o.re[k] = g.randn(); return o; };
B.randi = (a, n, ip) => { need(a, 1); const lim = arr(a[0]), lo = lim.length > 1 ? lim[0] : 1, hi = lim.length > 1 ? lim[1] : lim[0]; if (hi < lo) fail('The first input must be a positive integer or a range [imin imax].'); const o = filled(a.slice(1), 0); const g = mt(ip), w = hi - lo + 1; for (let k = 0; k < N(o); k++) o.re[k] = lo + Math.min(w - 1, Math.floor(g.rand() * w)); return o; };
B.randperm = (a, n, ip) => { const nn = intArg(a[0]), k = a[1] ? intArg(a[1]) : nn, g = mt(ip), p = Array.from({length: nn}, (_, i) => i + 1); for (let i = 0; i < k; i++){ const j = i + Math.floor(g.rand() * (nn - i)); [p[i], p[j]] = [p[j], p[i]]; } return rowv(p.slice(0, k)); };
B.rng = (a, nout, ip) => {
  const g = mt(ip), prev = mkstruct({Type: str('twister'), Seed: num(g.s === 5489 ? 0 : g.s), State: num(0)});
  if (a.length){ const x = a[0]; if (isStr(x)){ const s = sv(x); if (s === 'default') g.seed(5489); else if (s === 'shuffle') g.seed((Date.now() ^ (Math.random() * 1e9)) >>> 0); } else if (x.k === 'struct'){ const sd = x.v[0].get('Seed'); g.seed(sd && sd.re[0] ? sd.re[0] : 5489); } else { const s = sc(x); g.seed(s === 0 ? 5489 : s); } }
  return nout ? prev : undefined;
};

/* ======================================================================
   Linear algebra
   ====================================================================== */
const la = M.la = {};
la.eye = n => B.eye([num(n)]);
function luF(A, tiny){
  const m = A.r, n = A.c, re = A.re.slice(), im = A.im ? A.im.slice() : null, piv = Int32Array.from({length: m}, (_, i) => i);
  let sign = 1, sing = false;
  for (let k = 0; k < Math.min(m, n); k++){
    let p = k, best = -1;
    for (let i = k; i < m; i++){ const a = im ? Math.hypot(re[i + k * m], im[i + k * m]) : Math.abs(re[i + k * m]); if (a > best){ best = a; p = i; } }
    if (p !== k){ for (let j = 0; j < n; j++){ let t = re[k + j * m]; re[k + j * m] = re[p + j * m]; re[p + j * m] = t; if (im){ t = im[k + j * m]; im[k + j * m] = im[p + j * m]; im[p + j * m] = t; } } const t = piv[k]; piv[k] = piv[p]; piv[p] = t; sign = -sign; }
    let pr = re[k + k * m], pi = im ? im[k + k * m] : 0;
    if (pr === 0 && pi === 0){ sing = true; if (!tiny) continue; pr = re[k + k * m] = tiny; }
    for (let i = k + 1; i < m; i++){
      let lr, li = 0;
      if (im){ [lr, li] = cdiv(re[i + k * m], im[i + k * m], pr, pi); im[i + k * m] = li; } else lr = re[i + k * m] / pr;
      re[i + k * m] = lr;
      if (lr === 0 && li === 0) continue;
      for (let j = k + 1; j < n; j++){ const ur = re[k + j * m]; if (im){ const ui = im[k + j * m]; re[i + j * m] -= lr * ur - li * ui; im[i + j * m] -= lr * ui + li * ur; } else re[i + j * m] -= lr * ur; }
    }
  }
  return {m, n, re, im, piv, sign, sing};
}
function luSolve(F, Bm){
  const n = F.n, nb = Bm.c, cx = !!(F.im || Bm.im), xr = new Float64Array(n * nb), xi = cx ? new Float64Array(n * nb) : null;
  const ur = F.re, ui = F.im;
  for (let c = 0; c < nb; c++){
    const yr = new Float64Array(n), yi = cx ? new Float64Array(n) : null;
    for (let i = 0; i < n; i++){ yr[i] = Bm.re[F.piv[i] + c * Bm.r]; if (cx) yi[i] = Bm.im ? Bm.im[F.piv[i] + c * Bm.r] : 0; }
    for (let i = 0; i < n; i++) for (let k = 0; k < i; k++){ const lr = ur[i + k * n], li = ui ? ui[i + k * n] : 0; if (lr === 0 && li === 0) continue; if (cx){ yr[i] -= lr * yr[k] - li * yi[k]; yi[i] -= lr * yi[k] + li * yr[k]; } else yr[i] -= lr * yr[k]; }
    for (let i = n - 1; i >= 0; i--){
      let sr = yr[i], si = cx ? yi[i] : 0;
      for (let k = i + 1; k < n; k++){ const a = ur[i + k * n], b = ui ? ui[i + k * n] : 0; if (cx){ sr -= a * xr[k + c * n] - b * xi[k + c * n]; si -= a * xi[k + c * n] + b * xr[k + c * n]; } else sr -= a * xr[k + c * n]; }
      if (cx){ const z = cdiv(sr, si, ur[i + i * n], ui ? ui[i + i * n] : 0); xr[i + c * n] = z[0]; xi[i + c * n] = z[1]; } else xr[i + c * n] = sr / ur[i + i * n];
    }
  }
  return narrow(T(n, nb, xr, xi));
}
const norm1 = A => { let m = 0; for (let j = 0; j < A.c; j++){ let s = 0; for (let i = 0; i < A.r; i++) s += Math.hypot(A.re[i + j * A.r], A.im ? A.im[i + j * A.r] : 0); m = Math.max(m, s); } return m; };
function warn(msg){ if (M.cur) M.cur.out(`Warning: ${msg}\n`); }
M.warn = warn;
function checkCond(A, F){
  if (F.sing){ warn('Matrix is singular to working precision.'); return; }
  if (A.r > 400) return;
  const inv = luSolve(F, la.eye(A.r)), rc = 1 / (norm1(A) * norm1(inv));
  if (rc < EPS) warn(`Matrix is close to singular or badly scaled. Results may be inaccurate. RCOND = ${M.fmtE(rc, 6)}.`);
}
la.mldivide = (A, Bm) => {
  if (A.r === A.c){ const F = luF(A); checkCond(A, F); return luSolve(F, Bm); }
  return lstsq(A, Bm);
};
function lstsq(A, Bm){
  if (A.im || Bm.im){ const Ah = transpose(A, true); return la.mldivide(mtimes(Ah, A), mtimes(Ah, Bm)); }
  const m = A.r, n = A.c, nb = Bm.c, R = A.re.slice(), Y = Bm.re.slice(), perm = Array.from({length: n}, (_, j) => j);
  const cn = Array.from({length: n}, (_, j) => { let s = 0; for (let i = 0; i < m; i++) s += R[i + j * m] ** 2; return s; });
  const K = Math.min(m, n);
  for (let k = 0; k < K; k++){
    let p = k; for (let j = k + 1; j < n; j++) if (cn[j] > cn[p]) p = j;
    if (p !== k){ for (let i = 0; i < m; i++){ const t = R[i + k * m]; R[i + k * m] = R[i + p * m]; R[i + p * m] = t; } [cn[k], cn[p]] = [cn[p], cn[k]]; [perm[k], perm[p]] = [perm[p], perm[k]]; }
    let nx = 0; for (let i = k; i < m; i++) nx += R[i + k * m] ** 2; nx = Math.sqrt(nx); if (nx === 0) continue;
    const alpha = R[k + k * m] > 0 ? -nx : nx, v = new Float64Array(m); for (let i = k; i < m; i++) v[i] = R[i + k * m]; v[k] -= alpha;
    let vn = 0; for (let i = k; i < m; i++) vn += v[i] * v[i]; if (vn === 0) continue;
    for (let j = k; j < n; j++){ let s = 0; for (let i = k; i < m; i++) s += v[i] * R[i + j * m]; s = 2 * s / vn; for (let i = k; i < m; i++) R[i + j * m] -= s * v[i]; }
    for (let j = 0; j < nb; j++){ let s = 0; for (let i = k; i < m; i++) s += v[i] * Y[i + j * m]; s = 2 * s / vn; for (let i = k; i < m; i++) Y[i + j * m] -= s * v[i]; }
    for (let j = k + 1; j < n; j++) cn[j] -= R[k + j * m] ** 2;
  }
  const tol = Math.max(m, n) * EPS * Math.abs(R[0]);
  let rk = 0; while (rk < K && Math.abs(R[rk + rk * m]) > tol) rk++;
  if (rk < K) warn(`Rank deficient, rank = ${rk}, tol = ${M.fmtE(tol, 6)}.`);
  const X = T(n, nb);
  for (let j = 0; j < nb; j++){ const z = new Float64Array(rk); for (let i = rk - 1; i >= 0; i--){ let s = Y[i + j * m]; for (let k = i + 1; k < rk; k++) s -= R[i + k * m] * z[k]; z[i] = s / R[i + i * m]; } for (let i = 0; i < rk; i++) X.re[perm[i] + j * n] = z[i]; }
  return X;
}
la.inv = A => {
  if (A.r !== A.c) fail('Matrix must be square.');
  const F = luF(A); if (F.sing){ warn('Matrix is singular to working precision.'); const o = T(A.r, A.c); o.re.fill(Infinity); return o; }
  checkCond(A, F); return luSolve(F, la.eye(A.r));
};
B.inv = a => { const v = numArg(a[0]); return la.inv(v); };
B.det = a => {
  const v = numArg(a[0]); if (v.r !== v.c) fail('Matrix must be square.'); if (!N(v)) return num(1);
  const F = luF(v); let pr = F.sign, pi = 0; const n = v.r;
  for (let i = 0; i < n; i++){ if (F.im) [pr, pi] = cmul(pr, pi, F.re[i + i * n], F.im[i + i * n]); else pr *= F.re[i + i * n]; }
  return pi ? cpx(pr, pi) : num(pr);
};
B.mldivide = a => binop('\\', a[0], a[1]);
B.linsolve = a => la.mldivide(numArg(a[0]), numArg(a[1]));
B.lu = (a, nout) => {
  const A = numArg(a[0]), F = luF(A), m = A.r, n = A.c, k = Math.min(m, n);
  const L = T(m, k), U = T(k, n); if (F.im){ L.im = new Float64Array(m * k); U.im = new Float64Array(k * n); }
  for (let i = 0; i < m; i++) for (let j = 0; j < k; j++){ if (i === j) L.re[i + j * m] = 1; else if (i > j){ L.re[i + j * m] = F.re[i + j * m]; if (F.im) L.im[i + j * m] = F.im[i + j * m]; } }
  for (let i = 0; i < k; i++) for (let j = i; j < n; j++){ U.re[i + j * k] = F.re[i + j * m]; if (F.im) U.im[i + j * k] = F.im[i + j * m]; }
  const P = T(m, m); for (let i = 0; i < m; i++) P.re[i + F.piv[i] * m] = 1;
  narrow(L); narrow(U);
  if (nout >= 3) return [L, U, P];
  if (nout === 2) return [mtimes(transpose(P), L), U];
  return binop('-', binop('+', L, U), B.eye([num(m), num(n)]));
};
function qrH(A, econ){
  const m = A.r, n = A.c, R = A.re.slice(), Q = la.eye(m).re;
  for (let k = 0; k < Math.min(m - 1, n); k++){
    let nx = 0; for (let i = k; i < m; i++) nx += R[i + k * m] ** 2; nx = Math.sqrt(nx); if (nx === 0) continue;
    const alpha = R[k + k * m] > 0 ? -nx : nx, v = new Float64Array(m); for (let i = k; i < m; i++) v[i] = R[i + k * m]; v[k] -= alpha;
    let vn = 0; for (let i = k; i < m; i++) vn += v[i] * v[i]; if (vn === 0) continue;
    for (let j = k; j < n; j++){ let s = 0; for (let i = k; i < m; i++) s += v[i] * R[i + j * m]; s = 2 * s / vn; for (let i = k; i < m; i++) R[i + j * m] -= s * v[i]; }
    for (let i = 0; i < m; i++){ let s = 0; for (let l = k; l < m; l++) s += Q[i + l * m] * v[l]; s = 2 * s / vn; for (let l = k; l < m; l++) Q[i + l * m] -= s * v[l]; }
  }
  for (let j = 0; j < n; j++) for (let i = j + 1; i < m; i++) R[i + j * m] = 0;
  let Qv = T(m, m, Q), Rv = T(m, n, R);
  if (econ && m > n){ Qv = index(Qv, [COLON, rowv(Array.from({length: n}, (_, j) => j + 1))]); Rv = index(Rv, [rowv(Array.from({length: n}, (_, j) => j + 1)), COLON]); }
  return [Qv, Rv];
}
B.qr = (a, nout) => {
  const A = numArg(a[0]); if (A.im) fail('qr of complex matrices is not supported.');
  const econ = a.length > 1 && (isStr(a[1]) ? sv(a[1]) === 'econ' : sc(a[1]) === 0);
  if (nout >= 3) fail('[Q,R,P] = qr(A) with column pivoting is not supported.');
  const [Q, R] = qrH(A, econ); return nout >= 2 ? [Q, R] : R;
};
B.chol = (a, nout) => {
  const A = numArg(a[0]), n = A.r; if (A.r !== A.c) fail('Matrix must be square.');
  const R = T(n, n); let p = 0;
  for (let j = 0; j < n && !p; j++){
    let s = A.re[j + j * n]; for (let k = 0; k < j; k++) s -= R.re[k + j * n] ** 2;
    if (!(s > 0)){ p = j + 1; break; }
    const d = Math.sqrt(s); R.re[j + j * n] = d;
    for (let i = j + 1; i < n; i++){ let t = A.re[j + i * n]; for (let k = 0; k < j; k++) t -= R.re[k + j * n] * R.re[k + i * n]; R.re[j + i * n] = t / d; }
  }
  if (p){ if (nout < 2) fail('Matrix must be positive definite.'); const q = p - 1; return [index(R, [rowv(Array.from({length: q}, (_, i) => i + 1)), rowv(Array.from({length: q}, (_, i) => i + 1))]), num(p)]; }
  return nout >= 2 ? [R, num(0)] : R;
};
function isSym(A){ if (A.r !== A.c) return false; const n = A.r; for (let j = 0; j < n; j++) for (let i = j + 1; i < n; i++){ if (A.re[i + j * n] !== A.re[j + i * n]) return false; if (A.im && A.im[i + j * n] !== -A.im[j + i * n]) return false; } if (A.im) for (let i = 0; i < n; i++) if (A.im[i + i * n] !== 0) return false; return true; }
function jacobi(A){
  const n = A.r, a = A.re.slice(), V = la.eye(n).re;
  let fro = 0; for (let k = 0; k < n * n; k++) fro += a[k] * a[k];
  for (let sweep = 0; sweep < 100; sweep++){
    let off = 0; for (let j = 0; j < n; j++) for (let i = j + 1; i < n; i++) off += a[i + j * n] ** 2;
    if (off <= 1e-32 * fro || off === 0) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++){
      const apq = a[p + q * n]; if (Math.abs(apq) < 1e-300) continue;
      const th = (a[q + q * n] - a[p + p * n]) / (2 * apq), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++){ const akp = a[k + p * n], akq = a[k + q * n]; a[k + p * n] = c * akp - s * akq; a[k + q * n] = s * akp + c * akq; }
      for (let k = 0; k < n; k++){ const apk = a[p + k * n], aqk = a[q + k * n]; a[p + k * n] = c * apk - s * aqk; a[q + k * n] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++){ const vkp = V[k + p * n], vkq = V[k + q * n]; V[k + p * n] = c * vkp - s * vkq; V[k + q * n] = s * vkp + c * vkq; }
    }
  }
  const ord = Array.from({length: n}, (_, i) => i).sort((p, q) => a[p + p * n] - a[q + q * n]);
  const d = ord.map(i => a[i + i * n]), Vo = new Float64Array(n * n);
  ord.forEach((src, j) => { let big = 0; for (let i = 0; i < n; i++) if (Math.abs(V[i + src * n]) > Math.abs(big)) big = V[i + src * n]; for (let i = 0; i < n; i++) Vo[i + j * n] = V[i + src * n]; });
  return {d, V: Vo};
}
function eigVals(A){
  const n = A.r, Hr = [], Hi = [];
  for (let i = 0; i < n; i++){ Hr.push(new Float64Array(n)); Hi.push(new Float64Array(n)); for (let j = 0; j < n; j++){ Hr[i][j] = A.re[i + j * n]; Hi[i][j] = A.im ? A.im[i + j * n] : 0; } }
  for (let k = 0; k < n - 2; k++){
    let nx = 0; for (let i = k + 1; i < n; i++) nx += Hr[i][k] ** 2 + Hi[i][k] ** 2; nx = Math.sqrt(nx); if (nx === 0) continue;
    const x0r = Hr[k + 1][k], x0i = Hi[k + 1][k], a0 = Math.hypot(x0r, x0i), phr = a0 ? x0r / a0 : 1, phi = a0 ? x0i / a0 : 0;
    const vr = new Float64Array(n), vi = new Float64Array(n);
    for (let i = k + 1; i < n; i++){ vr[i] = Hr[i][k]; vi[i] = Hi[i][k]; }
    vr[k + 1] += phr * nx; vi[k + 1] += phi * nx;
    let vn = 0; for (let i = k + 1; i < n; i++) vn += vr[i] ** 2 + vi[i] ** 2; vn = Math.sqrt(vn); if (vn === 0) continue;
    for (let i = k + 1; i < n; i++){ vr[i] /= vn; vi[i] /= vn; }
    for (let j = 0; j < n; j++){ let sr = 0, si = 0; for (let i = k + 1; i < n; i++){ sr += vr[i] * Hr[i][j] + vi[i] * Hi[i][j]; si += vr[i] * Hi[i][j] - vi[i] * Hr[i][j]; } for (let i = k + 1; i < n; i++){ Hr[i][j] -= 2 * (vr[i] * sr - vi[i] * si); Hi[i][j] -= 2 * (vr[i] * si + vi[i] * sr); } }
    for (let i = 0; i < n; i++){ let sr = 0, si = 0; for (let j = k + 1; j < n; j++){ sr += Hr[i][j] * vr[j] - Hi[i][j] * vi[j]; si += Hr[i][j] * vi[j] + Hi[i][j] * vr[j]; } for (let j = k + 1; j < n; j++){ Hr[i][j] -= 2 * (sr * vr[j] + si * vi[j]); Hi[i][j] -= 2 * (si * vr[j] - sr * vi[j]); } }
    for (let i = k + 2; i < n; i++){ Hr[i][k] = 0; Hi[i][k] = 0; }
  }
  const wr = new Float64Array(n), wi = new Float64Array(n);
  let hi = n - 1, iter = 0, total = 0;
  while (hi >= 0){
    if (hi === 0){ wr[0] = Hr[0][0]; wi[0] = Hi[0][0]; break; }
    let l = hi;
    while (l > 0){ const s = Math.abs(Hr[l - 1][l - 1]) + Math.abs(Hi[l - 1][l - 1]) + Math.abs(Hr[l][l]) + Math.abs(Hi[l][l]); if (Math.abs(Hr[l][l - 1]) + Math.abs(Hi[l][l - 1]) <= EPS * (s || 1)){ Hr[l][l - 1] = 0; Hi[l][l - 1] = 0; break; } l--; }
    if (l === hi){ wr[hi] = Hr[hi][hi]; wi[hi] = Hi[hi][hi]; hi--; iter = 0; continue; }
    if (++total > 200 * n) fail('eig did not converge.');
    iter++;
    let mur, mui;
    if (iter % 11 === 10){ mur = Hr[hi][hi] + 1.5 * Math.abs(Hr[hi][hi - 1]); mui = Hi[hi][hi] + 0.5 * Math.abs(Hr[hi][hi - 1]); }
    else {
      const ar = Hr[hi - 1][hi - 1], ai = Hi[hi - 1][hi - 1], br = Hr[hi - 1][hi], bi = Hi[hi - 1][hi], cr = Hr[hi][hi - 1], ci = Hi[hi][hi - 1], dr = Hr[hi][hi], di = Hi[hi][hi];
      const hr = (ar - dr) / 2, h2 = (ai - di) / 2, [qr, qi] = cmul(hr, h2, hr, h2), [pr, pi] = cmul(br, bi, cr, ci), [sr, si] = csqrt(qr + pr, qi + pi);
      const mr = (ar + dr) / 2, mi = (ai + di) / 2;
      if (Math.hypot(mr + sr - dr, mi + si - di) < Math.hypot(mr - sr - dr, mi - si - di)){ mur = mr + sr; mui = mi + si; } else { mur = mr - sr; mui = mi - si; }
    }
    for (let i = l; i <= hi; i++){ Hr[i][i] -= mur; Hi[i][i] -= mui; }
    const cs = [];
    for (let k = l; k < hi; k++){
      const xr = Hr[k][k], xi = Hi[k][k], yr = Hr[k + 1][k], yi = Hi[k + 1][k], r = Math.hypot(xr, xi, yr, yi);
      const cr = r ? xr / r : 1, ci = r ? xi / r : 0, sr = r ? yr / r : 0, si = r ? yi / r : 0; cs.push([cr, ci, sr, si]);
      for (let j = k; j <= hi; j++){ const t1r = Hr[k][j], t1i = Hi[k][j], t2r = Hr[k + 1][j], t2i = Hi[k + 1][j]; Hr[k][j] = cr * t1r + ci * t1i + sr * t2r + si * t2i; Hi[k][j] = cr * t1i - ci * t1r + sr * t2i - si * t2r; Hr[k + 1][j] = -(sr * t1r - si * t1i) + (cr * t2r - ci * t2i); Hi[k + 1][j] = -(sr * t1i + si * t1r) + (cr * t2i + ci * t2r); }
    }
    for (let k = l; k < hi; k++){
      const [cr, ci, sr, si] = cs[k - l];
      for (let i = l; i <= Math.min(k + 2, hi); i++){ const t1r = Hr[i][k], t1i = Hi[i][k], t2r = Hr[i][k + 1], t2i = Hi[i][k + 1]; Hr[i][k] = t1r * cr - t1i * ci + t2r * sr - t2i * si; Hi[i][k] = t1r * ci + t1i * cr + t2r * si + t2i * sr; Hr[i][k + 1] = -(t1r * sr + t1i * si) + (t2r * cr + t2i * ci); Hi[i][k + 1] = -(t1i * sr - t1r * si) + (t2i * cr - t2r * ci); }
    }
    for (let i = l; i <= hi; i++){ Hr[i][i] += mur; Hi[i][i] += mui; }
  }
  if (!A.im){
    let nrm = 0; for (let k = 0; k < n * n; k++) nrm = Math.max(nrm, Math.abs(A.re[k]));
    for (let k = 0; k < n; k++) if (Math.abs(wi[k]) <= 1e-13 * Math.max(nrm, Math.abs(wr[k]), 1e-300)) wi[k] = 0;
    // pair complex eigenvalues as exact conjugates, positive imaginary part first
    for (let k = 0; k < n; k++){ if (wi[k] === 0) continue; let best = -1, bd = Infinity; for (let j = 0; j < n; j++){ if (j === k || wi[j] === 0) continue; const d = Math.hypot(wr[j] - wr[k], wi[j] + wi[k]); if (d < bd){ bd = d; best = j; } } if (best >= 0 && bd < 1e-6 * (Math.hypot(wr[k], wi[k]) + 1)){ const mr = (wr[k] + wr[best]) / 2, mi = (Math.abs(wi[k]) + Math.abs(wi[best])) / 2; wr[k] = wr[best] = mr; wi[k] = wi[k] > 0 ? mi : -mi; wi[best] = -wi[k]; } }
  }
  return {wr, wi};
}
function eigVecs(A, wr, wi){
  const n = A.r, Vr = new Float64Array(n * n), Vi = new Float64Array(n * n);
  let nrm = 0; for (let k = 0; k < n * n; k++) nrm = Math.max(nrm, Math.hypot(A.re[k], A.im ? A.im[k] : 0)); nrm = nrm || 1;
  const done = [];
  for (let k = 0; k < n; k++){
    const cxv = !!A.im || wi[k] !== 0;
    if (!A.im && wi[k] < 0){ const j = done.findIndex(d => d.wi === -wi[k] && d.wr === wr[k]); if (j >= 0){ const src = done[j].col; for (let i = 0; i < n; i++){ Vr[i + k * n] = Vr[i + src * n]; Vi[i + k * n] = -Vi[i + src * n]; } done.push({wr: wr[k], wi: wi[k], col: k}); continue; } }
    const Mr = A.re.slice(), Mi = cxv ? (A.im ? A.im.slice() : new Float64Array(n * n)) : null;
    const shift = wr[k] + nrm * 1e-14 * 7.3;
    for (let i = 0; i < n; i++){ Mr[i + i * n] -= shift; if (Mi) Mi[i + i * n] -= wi[k]; }
    const F = luF(T(n, n, Mr, Mi), nrm * EPS);
    for (let i = 0; i < n; i++) if (F.re[i + i * n] === 0 && (!F.im || F.im[i + i * n] === 0)) F.re[i + i * n] = nrm * EPS;
    const same = done.filter(d => Math.hypot(d.wr - wr[k], d.wi - wi[k]) <= 1e-8 * nrm).map(d => d.col);
    let x = T(n, 1, Float64Array.from({length: n}, (_, i) => 1 + ((i * 7 + k * 3) % 11) / 10), cxv ? new Float64Array(n) : null);
    for (let it = 0; it < 3; it++){
      x = luSolve(F, x); if (cxv && !x.im) x.im = new Float64Array(n);
      for (const c of same){ let pr = 0, pi = 0; for (let i = 0; i < n; i++){ const ar = Vr[i + c * n], ai = Vi[i + c * n], br = x.re[i], bi = x.im ? x.im[i] : 0; pr += ar * br + ai * bi; pi += ar * bi - ai * br; } for (let i = 0; i < n; i++){ x.re[i] -= pr * Vr[i + c * n] - pi * Vi[i + c * n]; if (x.im) x.im[i] -= pr * Vi[i + c * n] + pi * Vr[i + c * n]; } }
      let s = 0; for (let i = 0; i < n; i++) s += x.re[i] ** 2 + (x.im ? x.im[i] ** 2 : 0); s = Math.sqrt(s) || 1;
      for (let i = 0; i < n; i++){ x.re[i] /= s; if (x.im) x.im[i] /= s; }
    }
    if (cxv){ let bi = 0, bm = -1; for (let i = 0; i < n; i++){ const m = Math.hypot(x.re[i], x.im ? x.im[i] : 0); if (m > bm + 1e-12){ bm = m; bi = i; } } const pr = x.re[bi] / bm, pi = (x.im ? x.im[bi] : 0) / bm; for (let i = 0; i < n; i++){ const a = x.re[i], b = x.im ? x.im[i] : 0; Vr[i + k * n] = a * pr + b * pi; Vi[i + k * n] = b * pr - a * pi; } }
    else { for (let i = 0; i < n; i++) Vr[i + k * n] = x.re[i]; }
    done.push({wr: wr[k], wi: wi[k], col: k});
  }
  return narrow(T(n, n, Vr, Vi));
}
la.eig = (A, vecs) => {
  const n = A.r; if (A.r !== A.c) fail('Matrix must be square.');
  if (!n) return {d: T(0, 1), V: T(0, 0)};
  if (A.re.some(x => !isFinite(x))) fail('Input to EIG must not contain NaN or Inf.');
  if (isSym(A) && !A.im){ const {d, V} = jacobi(A); return {d: colv(d), V: T(n, n, V)}; }
  const {wr, wi} = eigVals(A), d = narrow(T(n, 1, Float64Array.from(wr), Float64Array.from(wi)));
  return {d, V: vecs ? eigVecs(A, wr, wi) : null};
};
B.eig = (a, nout) => {
  let A = numArg(a[0]); if (a.length > 1 && !isStr(a[1])) A = la.mldivide(numArg(a[1]), A);
  const vecFlag = flagsOf(a).includes('vector');
  const {d, V} = la.eig(A, nout >= 2);
  if (nout >= 2){ const D = vecFlag ? d : B.diag([d]); return [V, D]; }
  return d;
};
function svdJ(A){
  let m = A.r, n = A.c, a, tr = false;
  if (m < n){ a = transpose(A).re.slice(); [m, n] = [n, m]; tr = true; } else a = A.re.slice();
  const V = la.eye(n).re;
  for (let sweep = 0; sweep < 75; sweep++){
    let rot = 0;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++){
      let al = 0, be = 0, ga = 0; for (let i = 0; i < m; i++){ const x = a[i + p * m], y = a[i + q * m]; al += x * x; be += y * y; ga += x * y; }
      if (ga === 0 || Math.abs(ga) <= EPS * Math.sqrt(al * be)) continue;
      rot++;
      const ze = (be - al) / (2 * ga), t = (ze >= 0 ? 1 : -1) / (Math.abs(ze) + Math.sqrt(1 + ze * ze)), c = 1 / Math.sqrt(1 + t * t), s = c * t;
      for (let i = 0; i < m; i++){ const x = a[i + p * m], y = a[i + q * m]; a[i + p * m] = c * x - s * y; a[i + q * m] = s * x + c * y; }
      for (let i = 0; i < n; i++){ const x = V[i + p * n], y = V[i + q * n]; V[i + p * n] = c * x - s * y; V[i + q * n] = s * x + c * y; }
    }
    if (!rot) break;
  }
  const sv0 = []; for (let j = 0; j < n; j++){ let s = 0; for (let i = 0; i < m; i++) s += a[i + j * m] ** 2; sv0.push(Math.sqrt(s)); }
  const ord = sv0.map((_, j) => j).sort((p, q) => sv0[q] - sv0[p]);
  const s = ord.map(j => sv0[j]), U = new Float64Array(m * n), Vo = new Float64Array(n * n), smax = s[0] || 0;
  ord.forEach((src, j) => { const d = sv0[src]; for (let i = 0; i < m; i++) U[i + j * m] = d > smax * EPS * m && d > 0 ? a[i + src * m] / d : 0; for (let i = 0; i < n; i++) Vo[i + j * n] = V[i + src * n]; });
  let Um = T(m, n, U), Vm = T(n, n, Vo);
  return tr ? {U: Vm, s, V: Um, m: n, n: m, tr} : {U: Um, s, V: Vm, m, n, tr};
}
function complete(Q, rows, cols){ // fill zero columns and extend to rows×rows orthonormal
  const o = T(rows, rows); for (let j = 0; j < cols && j < rows; j++) for (let i = 0; i < rows; i++) o.re[i + j * rows] = Q.re[i + j * rows];
  let e = 0;
  for (let j = 0; j < rows; j++){
    let nz = 0; for (let i = 0; i < rows; i++) nz += o.re[i + j * rows] ** 2; if (nz > 0.5) continue;
    for (; e < rows; e++){
      const v = new Float64Array(rows); v[e] = 1;
      for (let k = 0; k < rows; k++){ if (k === j) continue; let d = 0; for (let i = 0; i < rows; i++) d += o.re[i + k * rows] * v[i]; for (let i = 0; i < rows; i++) v[i] -= d * o.re[i + k * rows]; }
      let nn = 0; for (let i = 0; i < rows; i++) nn += v[i] * v[i]; nn = Math.sqrt(nn);
      if (nn > 1e-8){ for (let i = 0; i < rows; i++) o.re[i + j * rows] = v[i] / nn; e++; break; }
    }
  }
  return o;
}
la.svd = A => { if (A.im){ const {d} = la.eig(mtimes(transpose(A, true), A)); const s = Array.from(d.re).map(x => Math.sqrt(Math.max(0, x))).sort((p, q) => q - p).slice(0, Math.min(A.r, A.c)); return {s, complex: true}; } return svdJ(A); };
B.svd = (a, nout) => {
  const A = numArg(a[0]), econ = a.length > 1 && (isStr(a[1]) ? sv(a[1]) === 'econ' : sc(a[1]) === 0);
  const R = la.svd(A); const k = Math.min(A.r, A.c);
  if (nout < 2) return colv(R.s.slice(0, k));
  if (R.complex) fail('Singular vectors of complex matrices are not supported.');
  const m = A.r, n = A.c;
  if (econ){ const U = index(R.U, [COLON, rowv(Array.from({length: k}, (_, j) => j + 1))]), V = index(R.V, [COLON, rowv(Array.from({length: k}, (_, j) => j + 1))]), Sm = B.diag([colv(R.s.slice(0, k))]); return [m >= n ? complete(U, m, k).re.length && fixCols(U, m, k) : U, Sm, n > m ? fixCols(V, n, k) : V]; }
  const U = complete(R.U, m, Math.min(R.U.c, m)), V = complete(R.V, n, Math.min(R.V.c, n)), Sm = T(m, n);
  for (let i = 0; i < k; i++) Sm.re[i + i * m] = R.s[i];
  return [U, Sm, V];
};
function fixCols(Q, rows, cols){ const full = complete(Q, rows, cols); return index(full, [COLON, rowv(Array.from({length: cols}, (_, j) => j + 1))]); }
B.rank = a => { const A = numArg(a[0]); if (!N(A)) return num(0); const s = la.svd(A).s, tol = a[1] ? sc(a[1]) : Math.max(A.r, A.c) * (s[0] || 0) * EPS; return num(s.filter(x => x > tol).length); };
B.null = a => { const A = numArg(a[0]), R = la.svd(A); if (R.complex) fail('null of complex matrices is not supported.'); const n = A.c, V = complete(R.V, n, Math.min(R.V.c, n)); const s = R.s, tol = Math.max(A.r, A.c) * (s[0] || 0) * EPS, r = s.filter(x => x > tol).length; if (r >= n) return T(n, 0); return index(V, [COLON, rowv(Array.from({length: n - r}, (_, j) => r + j + 1))]); };
B.orth = a => { const A = numArg(a[0]), R = la.svd(A), s = R.s, tol = Math.max(A.r, A.c) * (s[0] || 0) * EPS, r = s.filter(x => x > tol).length; const U = complete(R.U, A.r, Math.min(R.U.c, A.r)); return index(U, [COLON, rowv(Array.from({length: r}, (_, j) => j + 1))]); };
B.pinv = a => {
  const A = numArg(a[0]); if (!N(A)) return T(A.c, A.r);
  const R = la.svd(A); if (R.complex) { const Ah = transpose(A, true); return la.mldivide(mtimes(Ah, A), Ah); }
  const tol = a[1] ? sc(a[1]) : Math.max(A.r, A.c) * (R.s[0] || 0) * EPS, k = R.s.length;
  const o = T(A.c, A.r);
  for (let t = 0; t < k; t++){ if (!(R.s[t] > tol)) continue; const inv = 1 / R.s[t]; for (let i = 0; i < A.c; i++) for (let j = 0; j < A.r; j++) o.re[i + j * A.c] += R.V.re[i + t * R.V.r] * inv * R.U.re[j + t * R.U.r]; }
  return o;
};
B.norm = a => {
  need(a, 1); const v = numArg(a[0]); let p = a.length > 1 ? (isStr(a[1]) ? sv(a[1]) : sc(a[1])) : 2;
  const absv = Array.from(v.re, (x, k) => Math.hypot(x, v.im ? v.im[k] : 0));
  if (v.r === 1 || v.c === 1 || !N(v)){
    if (p === 'fro' || p === 2) return num(Math.hypot(...absv) || Math.sqrt(absv.reduce((s, x) => s + x * x, 0)));
    if (p === Infinity || p === 'inf' || p === 'Inf') return num(Math.max(0, ...absv));
    if (p === -Infinity) return num(Math.min(...absv));
    if (p === 1) return num(absv.reduce((s, x) => s + x, 0));
    return num(Math.pow(absv.reduce((s, x) => s + Math.pow(x, p), 0), 1 / p));
  }
  if (p === 'fro') return num(Math.sqrt(absv.reduce((s, x) => s + x * x, 0)));
  if (p === 1) return num(norm1(v));
  if (p === Infinity || p === 'inf' || p === 'Inf'){ let m = 0; for (let i = 0; i < v.r; i++){ let s = 0; for (let j = 0; j < v.c; j++) s += absv[i + j * v.r]; m = Math.max(m, s); } return num(m); }
  if (p === 2) return num(la.svd(v).s[0]);
  fail('Only the 1, 2, Inf and Frobenius matrix norms are supported.');
};
B.cond = a => { const A = numArg(a[0]); if (a.length > 1 && sc(a[1]) !== 2) return num(sc(B.norm([A, a[1]])) * sc(B.norm([la.inv(A), a[1]]))); const s = la.svd(A).s; return num(s[s.length - 1] === 0 ? Infinity : s[0] / s[s.length - 1]); };
B.rcond = a => { const A = numArg(a[0]); const F = luF(A); if (F.sing) return num(0); return num(1 / (norm1(A) * norm1(luSolve(F, la.eye(A.r))))); };
la.expm = A => {
  if (A.r !== A.c) fail('Matrix must be square.');
  const n = A.r, nr = norm1(A), s = Math.max(0, Math.ceil(Math.log2(nr || 1)) + 1);
  const X = binop('/', A, num(Math.pow(2, s))); let c = 0.5, I = la.eye(n), E = binop('+', I, binop('*', num(c), X)), D = binop('-', I, binop('*', num(c), X)), Xk = X, p = true; const q = 6;
  for (let k = 2; k <= q; k++){ c = c * (q - k + 1) / (k * (2 * q - k + 1)); Xk = mtimes(X, Xk); const cX = binop('*', num(c), Xk); E = binop('+', E, cX); D = p ? binop('+', D, cX) : binop('-', D, cX); p = !p; }
  E = la.mldivide(D, E); for (let k = 0; k < s; k++) E = mtimes(E, E); return E;
};
la.funm = (A, f) => {
  const {d, V} = la.eig(A, true), n = A.r, Dm = T(n, n); Dm.im = new Float64Array(n * n);
  for (let k = 0; k < n; k++){ const z = f([d.re[k], d.im ? d.im[k] : 0]); Dm.re[k + k * n] = z[0]; Dm.im[k + k * n] = z[1]; }
  const R = binop('/', mtimes(V, fin(Dm)), V);
  if (!A.im && R.im){ let small = true; for (let k = 0; k < N(R); k++) if (Math.abs(R.im[k]) > 1e-10 * (Math.abs(R.re[k]) + 1)) small = false; if (small) R.im = null; }
  return R;
};
la.log1 = a => { const z = clog(a.re[0], a.im ? a.im[0] : 0); return cpx(z[0], z[1]); };
B.expm = a => la.expm(numArg(a[0]));
B.logm = a => la.funm(numArg(a[0]), z => clog(z[0], z[1]));
B.sqrtm = a => la.funm(numArg(a[0]), z => csqrt(z[0], z[1]));
B.funm = (a, n, ip) => la.funm(numArg(a[0]), z => { const r = ip.f1(a[1], [cpx(z[0], z[1])]); return [r.re[0], r.im ? r.im[0] : 0]; });
B.rref = a => {
  const A = clone(numArg(a[0])), m = A.r, n = A.c, R = A.re; let mx = 0; for (const x of R) mx = Math.max(mx, Math.abs(x));
  const tol = a[1] ? sc(a[1]) : EPS * Math.max(m, n) * sc(B.norm([A, num(Infinity)])); let r = 0;
  for (let c = 0; c < n && r < m; c++){
    let p = r; for (let i = r + 1; i < m; i++) if (Math.abs(R[i + c * m]) > Math.abs(R[p + c * m])) p = i;
    if (Math.abs(R[p + c * m]) <= tol){ for (let i = r; i < m; i++) R[i + c * m] = 0; continue; }
    for (let j = 0; j < n; j++){ const t = R[r + j * m]; R[r + j * m] = R[p + j * m]; R[p + j * m] = t; }
    const d = R[r + c * m]; for (let j = 0; j < n; j++) R[r + j * m] /= d;
    for (let i = 0; i < m; i++){ if (i === r) continue; const f = R[i + c * m]; if (f) for (let j = 0; j < n; j++) R[i + j * m] -= f * R[r + j * m]; }
    r++;
  }
  return A;
};

/* ======================================================================
   Polynomials
   ====================================================================== */
const cvec = v => { v = numArg(v); return Array.from(v.re, (x, k) => [x, v.im ? v.im[k] : 0]); };
const fromC = (list, col) => { const o = col ? T(list.length, 1) : T(1, list.length); o.im = new Float64Array(list.length); list.forEach((z, k) => { o.re[k] = z[0]; o.im[k] = z[1]; }); return narrow(o); };
B.roots = a => {
  let p = cvec(a[0]); while (p.length && p[0][0] === 0 && p[0][1] === 0) p.shift();
  let z = 0; while (p.length && p[p.length - 1][0] === 0 && p[p.length - 1][1] === 0){ p.pop(); z++; }
  const n = p.length - 1; if (n < 1) return z ? T(z, 1) : T(0, 1);
  const C = T(n, n); C.im = new Float64Array(n * n);
  for (let j = 0; j < n; j++){ const q = cdiv(-p[j + 1][0], -p[j + 1][1], p[0][0], p[0][1]); C.re[j * n] = q[0]; C.im[j * n] = q[1]; }
  for (let i = 1; i < n; i++) C.re[i + (i - 1) * n] = 1;
  narrow(C);
  const {wr, wi} = eigVals(C), out = [];
  for (let k = 0; k < n; k++) out.push([wr[k], wi[k]]);
  for (let k = 0; k < z; k++) out.push([0, 0]);
  return fromC(out, true);
};
function polyFromRoots(rs){ let c = [[1, 0]]; for (const r of rs){ const nc = c.map(x => x.slice()).concat([[0, 0]]); for (let k = 1; k < nc.length; k++){ const t = cmul(c[k - 1][0], c[k - 1][1], r[0], r[1]); nc[k][0] -= t[0]; nc[k][1] -= t[1]; } c = nc; } return c; }
B.poly = a => {
  const v = numArg(a[0]); let rs;
  if (v.r === v.c && v.r > 1){ const {d} = la.eig(v); rs = cvec(d); } else rs = cvec(v);
  let c = polyFromRoots(rs);
  const im = rs.map(r => r[1]); const conjOK = rs.every(r => r[1] === 0 || rs.some(s => Math.abs(s[0] - r[0]) <= 1e-12 * (Math.abs(r[0]) + 1) && Math.abs(s[1] + r[1]) <= 1e-12 * (Math.abs(r[1]) + 1)));
  if (conjOK || im.every(x => x === 0)) c = c.map(x => [x[0], 0]);
  return fromC(c, false);
};
function horner(p, z){ let r = [0, 0]; for (const c of p){ r = cmul(r[0], r[1], z[0], z[1]); r[0] += c[0]; r[1] += c[1]; } return r; }
B.polyval = a => {
  need(a, 2); const p = cvec(a[0]), x = numArg(a[1]), o = T(x.r, x.c); o.im = new Float64Array(N(x));
  if (a.length >= 4){ const mu = arr(a[3]); for (let k = 0; k < N(x); k++){ const z = horner(p, [(x.re[k] - mu[0]) / mu[1], 0]); o.re[k] = z[0]; o.im[k] = z[1]; } return narrow(o); }
  if (!x.im && p.every(c => c[1] === 0)){ o.im = null; const pr = p.map(c => c[0]); for (let k = 0; k < N(x); k++){ let r = 0; for (const c of pr) r = r * x.re[k] + c; o.re[k] = r; } return o; }
  for (let k = 0; k < N(x); k++){ const z = horner(p, [x.re[k], x.im ? x.im[k] : 0]); o.re[k] = z[0]; o.im[k] = z[1]; }
  return narrow(o);
};
B.polyfit = (a, nout) => {
  need(a, 3); let x = arr(a[0]); const y = arr(a[1]), n = intArg(a[2], 'N');
  if (x.length !== y.length) fail('The first two inputs must have the same number of elements.');
  let mu = null; if (nout >= 3){ const m = x.reduce((s, v) => s + v, 0) / x.length, sd = Math.sqrt(varOf(x, null, 0)); mu = [m, sd]; x = x.map(v => (v - m) / sd); }
  const A = T(x.length, n + 1); for (let i = 0; i < x.length; i++) for (let j = 0; j <= n; j++) A.re[i + j * x.length] = Math.pow(x[i], n - j);
  if (x.length <= n) warn('Polynomial is not unique; degree >= number of data points.');
  const saveWarn = M.cur; const p = lstsq(A, colv(y));
  const out = rowv(Array.from(p.re));
  if (nout >= 2){ const r = binop('-', mtimes(A, p), colv(y)); const S = mkstruct({R: qrH(A, true)[1], df: num(Math.max(0, x.length - (n + 1))), normr: num(Math.hypot(...r.re))}); return nout >= 3 ? [out, S, colv(mu)] : [out, S]; }
  return out;
};
function convC(u, v){ const o = []; for (let k = 0; k < u.length + v.length - 1; k++) o.push([0, 0]); u.forEach((p, i) => v.forEach((q, j) => { const t = cmul(p[0], p[1], q[0], q[1]); o[i + j][0] += t[0]; o[i + j][1] += t[1]; })); return o; }
B.conv = a => {
  need(a, 2); const U = numArg(a[0]), V = numArg(a[1]), u = cvec(U), v = cvec(V);
  if (!u.length || !v.length) return T(0, 0);
  let full = convC(u, v); const shape = a[2] ? sv(a[2]) : 'full';
  if (shape === 'same'){ const st = Math.floor(v.length / 2) + (v.length % 2 ? 0 : 0); full = full.slice(Math.ceil((v.length - 1) / 2), Math.ceil((v.length - 1) / 2) + u.length); }
  else if (shape === 'valid'){ full = u.length >= v.length ? full.slice(v.length - 1, u.length) : []; }
  const col = U.c === 1 && U.r > 1 ? true : (U.r === 1 && U.c > 1 ? false : (V.c === 1 && V.r > 1));
  return fromC(full, col);
};
B.deconv = (a, nout) => {
  need(a, 2); const b = arr(a[0]), d = arr(a[1]); if (!d.length || d[0] === 0) fail('First coefficient of A must be non-zero.');
  const nb = b.length, nd = d.length; if (nb < nd){ return nout >= 2 ? [num(0), rowv(b)] : num(0); }
  const q = new Array(nb - nd + 1).fill(0), r = b.slice();
  for (let k = 0; k <= nb - nd; k++){ q[k] = r[k] / d[0]; for (let j = 0; j < nd; j++) r[k + j] -= q[k] * d[j]; }
  for (let k = 0; k <= nb - nd; k++) r[k] = Math.abs(r[k]) < 1e-14 * Math.max(...b.map(Math.abs)) ? 0 : r[k];
  return nout >= 2 ? [rowv(q), rowv(r)] : rowv(q);
};
const pder = p => { const n = p.length - 1; if (n < 1) return [0]; const o = []; for (let k = 0; k < n; k++) o.push(p[k] * (n - k)); return o; };
const pmul = (u, v) => { const o = new Array(u.length + v.length - 1).fill(0); u.forEach((x, i) => v.forEach((y, j) => { o[i + j] += x * y; })); return o; };
const padd = (u, v) => { const n = Math.max(u.length, v.length), o = new Array(n).fill(0); u.forEach((x, i) => { o[n - u.length + i] += x; }); v.forEach((x, i) => { o[n - v.length + i] += x; }); return o; };
const ptrim = p => { let k = 0; while (k < p.length - 1 && p[k] === 0) k++; return p.slice(k); };
B.polyder = (a, nout) => {
  need(a, 1); const p = arr(a[0]);
  if (a.length === 1) return rowv(ptrim(pder(p)));
  const q = arr(a[1]);
  if (nout >= 2){ const num0 = padd(pmul(pder(p), q), pmul(p, pder(q)).map(x => -x)); return [rowv(ptrim(num0)), rowv(ptrim(pmul(q, q)))]; }
  return rowv(ptrim(padd(pmul(pder(p), q), pmul(p, pder(q)))));
};
B.polyint = a => { const p = arr(a[0]), k = a[1] ? sc(a[1]) : 0, n = p.length, o = p.map((c, i) => c / (n - i)); o.push(k); return rowv(o); };
B.residue = (a, nout) => {
  need(a, 2);
  if (a.length >= 3){ // [b,a] = residue(r,p,k)
    const r = cvec(a[0]), p = cvec(a[1]), k = arr(a[2]);
    let den = [[1, 0]], numer = [[0, 0]];
    const groups = []; p.forEach((pp, i) => { const prev = groups.find(g => Math.hypot(g.p[0] - pp[0], g.p[1] - pp[1]) < 1e-3 * (Math.hypot(pp[0], pp[1]) + 1)); if (prev){ prev.m++; prev.r.push(r[i]); } else groups.push({p: pp, m: 1, r: [r[i]]}); });
    for (const g of groups) for (let t = 0; t < g.m; t++) den = convC(den, [[1, 0], [-g.p[0], -g.p[1]]]);
    for (const g of groups) g.r.forEach((rr, j) => { let term = [rr]; const mult = j + 1; let rest = [[1, 0]]; for (const h of groups){ const pw = h === g ? h.m - mult : h.m; for (let t = 0; t < pw; t++) rest = convC(rest, [[1, 0], [-h.p[0], -h.p[1]]]); } term = convC(term, rest); numer = caddP(numer, term); });
    if (k.length) numer = caddP(numer, convC(k.map(x => [x, 0]), den));
    const re = x => x.map(z => z[0]); return [rowv(re(numer).map(cleanZ)), rowv(re(den).map(cleanZ))];
  }
  let b = arr(a[0]), d = arr(a[1]); b = ptrim(b); d = ptrim(d);
  let kq = [];
  if (b.length >= d.length){ const [q, r] = B.deconv([rowv(b), rowv(d)], 2); kq = arr(q); b = ptrim(arr(r)); }
  const lead = d[0]; d = d.map(x => x / lead); b = b.map(x => x / lead);
  const pr = cvec(B.roots([rowv(d)]));
  const groups = [];
  pr.forEach(pp => { const g = groups.find(h => Math.hypot(h.p[0] - pp[0], h.p[1] - pp[1]) < 1e-3 * Math.max(1, Math.hypot(pp[0], pp[1]))); if (g){ g.m++; g.list.push(pp); } else groups.push({p: pp, m: 1, list: [pp]}); });
  groups.forEach(g => { g.p = [g.list.reduce((s, z) => s + z[0], 0) / g.m, g.list.reduce((s, z) => s + z[1], 0) / g.m]; });
  groups.sort((g, h) => Math.hypot(h.p[0], h.p[1]) - Math.hypot(g.p[0], g.p[1]) || h.p[1] - g.p[1]);
  const R = [], P = [];
  for (const g of groups){
    // F(s) = N(s) / prod_{other}(s - p_j)^{m_j}; residues = Taylor coefficients of F at p
    let rest = [[1, 0]]; for (const h of groups){ if (h === g) continue; for (let t = 0; t < h.m; t++) rest = convC(rest, [[1, 0], [-h.p[0], -h.p[1]]]); }
    const nT = taylorAt(b.map(x => [x, 0]), g.p, g.m), dT = taylorAt(rest, g.p, g.m);
    const q = []; for (let k = 0; k < g.m; k++){ let sr = nT[k][0], si = nT[k][1]; for (let j = 1; j <= k; j++){ const t = cmul(dT[j][0], dT[j][1], q[k - j][0], q[k - j][1]); sr -= t[0]; si -= t[1]; } q.push(cdiv(sr, si, dT[0][0], dT[0][1])); }
    for (let j = 1; j <= g.m; j++){ R.push(q[g.m - j]); P.push(g.p); }
  }
  const out = [fromC(R.map(z => [cleanZ(z[0]), cleanZ(z[1])]), true), fromC(P.map(z => [cleanZ(z[0]), cleanZ(z[1])]), true), kq.length ? rowv(kq) : T(0, 0)];
  return nout >= 3 ? out : nout === 2 ? out.slice(0, 2) : out[0];
};
const cleanZ = x => Math.abs(x) < 1e-12 ? 0 : x;
function caddP(u, v){ const n = Math.max(u.length, v.length), o = Array.from({length: n}, () => [0, 0]); u.forEach((x, i) => { o[n - u.length + i][0] += x[0]; o[n - u.length + i][1] += x[1]; }); v.forEach((x, i) => { o[n - v.length + i][0] += x[0]; o[n - v.length + i][1] += x[1]; }); return o; }
function taylorAt(p, z, m){ // coefficients of p(z + h) in powers of h, first m
  let c = p.map(x => x.slice()); const out = [];
  for (let k = 0; k < m; k++){ // synthetic division by (s - z)
    const q = []; let acc = [0, 0];
    for (const x of c){ acc = cmul(acc[0], acc[1], z[0], z[1]); acc = [acc[0] + x[0], acc[1] + x[1]]; q.push(acc); }
    out.push(q.length ? q[q.length - 1] : [0, 0]); c = q.slice(0, -1); if (!c.length){ while (out.length < m) out.push([0, 0]); break; }
  }
  return out;
}

/* ======================================================================
   Interpolation
   ====================================================================== */
function splineSlopes(x, y, endS){
  const n = x.length, h = [], del = [];
  for (let i = 0; i < n - 1; i++){ h.push(x[i + 1] - x[i]); del.push((y[i + 1] - y[i]) / h[i]); }
  if (n === 2) return [del[0], del[0]];
  if (n === 3 && !endS){ // parabola
    const c2 = (del[1] - del[0]) / (x[2] - x[0]);
    return x.map(t => del[0] + c2 * (2 * t - x[0] - x[1]));
  }
  const a = new Array(n).fill(0), b = new Array(n).fill(0), c = new Array(n).fill(0), r = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++){ a[i] = h[i]; b[i] = 2 * (h[i - 1] + h[i]); c[i] = h[i - 1]; r[i] = 3 * (h[i] * del[i - 1] + h[i - 1] * del[i]); }
  if (endS){ b[0] = 1; c[0] = 0; r[0] = endS[0]; a[n - 1] = 0; b[n - 1] = 1; r[n - 1] = endS[1]; }
  else {
    const x31 = h[0] + h[1]; b[0] = h[1]; c[0] = x31; r[0] = ((h[0] + 2 * x31) * h[1] * del[0] + h[0] * h[0] * del[1]) / x31;
    const xn = h[n - 2] + h[n - 3]; a[n - 1] = xn; b[n - 1] = h[n - 3]; r[n - 1] = (h[n - 2] * h[n - 2] * del[n - 3] + (2 * xn + h[n - 2]) * h[n - 3] * del[n - 2]) / xn;
  }
  // Thomas (a: sub, b: diag, c: super)
  const cp = new Array(n), rp = new Array(n);
  cp[0] = c[0] / b[0]; rp[0] = r[0] / b[0];
  for (let i = 1; i < n; i++){ const m = b[i] - a[i] * cp[i - 1]; cp[i] = c[i] / m; rp[i] = (r[i] - a[i] * rp[i - 1]) / m; }
  const s = new Array(n); s[n - 1] = rp[n - 1]; for (let i = n - 2; i >= 0; i--) s[i] = rp[i] - cp[i] * s[i + 1];
  return s;
}
function pchipSlopes(x, y){
  const n = x.length, h = [], del = []; for (let i = 0; i < n - 1; i++){ h.push(x[i + 1] - x[i]); del.push((y[i + 1] - y[i]) / h[i]); }
  if (n === 2) return [del[0], del[0]];
  const s = new Array(n).fill(0);
  for (let k = 1; k < n - 1; k++){ if (del[k - 1] * del[k] > 0){ const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1]; s[k] = (w1 + w2) / (w1 / del[k - 1] + w2 / del[k]); } }
  const end = (h0, h1, d0, d1) => { let d = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); if (Math.sign(d) !== Math.sign(d0)) d = 0; else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(d) > Math.abs(3 * d0)) d = 3 * d0; return d; };
  s[0] = end(h[0], h[1], del[0], del[1]); s[n - 1] = end(h[n - 2], h[n - 3], del[n - 2], del[n - 3]);
  return s;
}
function hermitePP(x, y, s){ const coefs = []; for (let i = 0; i < x.length - 1; i++){ const h = x[i + 1] - x[i], d = (y[i + 1] - y[i]) / h; coefs.push([(s[i] + s[i + 1] - 2 * d) / (h * h), (3 * d - 2 * s[i] - s[i + 1]) / h, s[i], y[i]]); } return {breaks: x.slice(), coefs}; }
function ppEval(pp, t){ const b = pp.breaks, n = b.length - 1; let k; if (t <= b[0]) k = 0; else if (t >= b[n]) k = n - 1; else { let lo = 0, hi = n; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (t >= b[m]) lo = m; else hi = m; } k = lo; } const c = pp.coefs[k], d = t - b[k]; let r = 0; for (const q of c) r = r * d + q; return r; }
function ppStruct(pp){ const C = T(pp.coefs.length, 4); pp.coefs.forEach((c, i) => c.forEach((q, j) => { C.re[i + j * pp.coefs.length] = q; })); return mkstruct({form: str('pp'), breaks: rowv(pp.breaks), coefs: C, pieces: num(pp.coefs.length), order: num(4), dim: num(1)}); }
function ppFromStruct(s){ const b = arr(s.v[0].get('breaks')), C = s.v[0].get('coefs'), coefs = []; for (let i = 0; i < C.r; i++){ const row = []; for (let j = 0; j < C.c; j++) row.push(C.re[i + j * C.r]); coefs.push(row); } return {breaks: b, coefs}; }
function sortedXY(x, y){ const idx = x.map((_, i) => i).sort((p, q) => x[p] - x[q]); const xs = idx.map(i => x[i]), ys = idx.map(i => y[i]); for (let i = 1; i < xs.length; i++) if (xs[i] === xs[i - 1]) fail('The sample points must be unique.'); return [xs, ys]; }
B.spline = a => {
  need(a, 2); let x = arr(a[0]), y = arr(a[1]); let endS = null;
  if (y.length === x.length + 2){ endS = [y[0], y[y.length - 1]]; y = y.slice(1, -1); }
  [x, y] = sortedXY(x, y);
  const pp = hermitePP(x, y, splineSlopes(x, y, endS));
  if (a.length < 3) return ppStruct(pp);
  const q = numArg(a[2]); return T(q.r, q.c, q.re.map(t => ppEval(pp, t)));
};
B.pchip = a => { need(a, 2); let [x, y] = sortedXY(arr(a[0]), arr(a[1])); const pp = hermitePP(x, y, pchipSlopes(x, y)); if (a.length < 3) return ppStruct(pp); const q = numArg(a[2]); return T(q.r, q.c, q.re.map(t => ppEval(pp, t))); };
B.makima = B.pchip;
B.ppval = a => { const pp = ppFromStruct(a[0]), q = numArg(a[1]); return T(q.r, q.c, q.re.map(t => ppEval(pp, t))); };
B.interp1 = a => {
  need(a, 2); let args = a.slice(); const strs = []; while (args.length && isStr(args[args.length - 1])) strs.unshift(sv(args.pop()).toLowerCase());
  let extrapVal = null; if (args.length >= 4 && !isStr(args[3])){ extrapVal = sc(args[3]); args = args.slice(0, 3); if (strs.length === 0) strs.push('linear'); }
  if (args.length === 4 && isStr(a[3])){}
  let x, Y, q;
  if (args.length === 2){ Y = numArg(args[0]); q = numArg(args[1]); x = Array.from({length: Y.r === 1 ? Y.c : Y.r}, (_, i) => i + 1); }
  else { x = arr(args[0]); Y = numArg(args[1]); q = numArg(args[2]); }
  const method = strs.find(s => ['linear', 'nearest', 'next', 'previous', 'pchip', 'cubic', 'spline', 'makima', 'v5cubic'].includes(s)) || 'linear';
  const extrap = strs.includes('extrap') || ((method === 'pchip' || method === 'cubic' || method === 'spline' || method === 'makima') && extrapVal === null && !strs.includes('noextrap'));
  const vec = Y.r === 1 || Y.c === 1, cols = vec ? 1 : Y.c, rows = vec ? N(Y) : Y.r;
  if (rows !== x.length) fail('The sample points and the values must have the same length.');
  const order = x.map((_, i) => i).sort((p, r) => x[p] - x[r]); const xs = order.map(i => x[i]);
  for (let i = 1; i < xs.length; i++) if (xs[i] === xs[i - 1]) fail('The sample points must be unique.');
  const qv = Array.from(q.re), out = [];
  for (let cIdx = 0; cIdx < cols; cIdx++){
    const ys = order.map(i => Y.re[i + cIdx * Y.r * (vec ? 0 : 1)] ?? Y.re[i]);
    const ycol = vec ? order.map(i => Y.re[i]) : order.map(i => Y.re[i + cIdx * Y.r]);
    let pp = null;
    if (method === 'spline') pp = hermitePP(xs, ycol, splineSlopes(xs, ycol, null));
    else if (method === 'pchip' || method === 'cubic' || method === 'makima' || method === 'v5cubic') pp = hermitePP(xs, ycol, pchipSlopes(xs, ycol));
    const n = xs.length;
    for (const t of qv){
      let v;
      if (t !== t) v = NaN;
      else if ((t < xs[0] || t > xs[n - 1]) && !extrap) v = extrapVal !== null ? extrapVal : NaN;
      else if (pp) v = ppEval(pp, t);
      else {
        let k; if (t <= xs[0]) k = 0; else if (t >= xs[n - 1]) k = n - 2; else { let lo = 0, hi = n - 1; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (t >= xs[m]) lo = m; else hi = m; } k = lo; }
        if (n === 1){ v = t === xs[0] ? ycol[0] : (extrapVal !== null ? extrapVal : NaN); }
        else if (method === 'linear'){ const f = (t - xs[k]) / (xs[k + 1] - xs[k]); v = ycol[k] + f * (ycol[k + 1] - ycol[k]); if (t === xs[k + 1]) v = ycol[k + 1]; }
        else if (method === 'nearest') v = t - xs[k] < xs[k + 1] - t ? ycol[k] : ycol[k + 1];
        else if (method === 'previous') v = t >= xs[k + 1] ? ycol[k + 1] : ycol[k];
        else v = t <= xs[k] ? ycol[k] : ycol[k + 1];
      }
      out.push(v);
    }
  }
  if (vec) return T(q.r, q.c, Float64Array.from(out));
  const o = T(qv.length, cols); o.re.set(out); return o;
};
B.interp2 = a => {
  let X, Y, Z, Xq, Yq, method = 'linear'; const args = a.slice(); if (isStr(args[args.length - 1])) method = sv(args.pop()).toLowerCase();
  if (args.length === 3){ Z = numArg(args[0]); Xq = numArg(args[1]); Yq = numArg(args[2]); X = Array.from({length: Z.c}, (_, i) => i + 1); Y = Array.from({length: Z.r}, (_, i) => i + 1); }
  else { const Xa = numArg(args[0]), Ya = numArg(args[1]); Z = numArg(args[2]); Xq = numArg(args[3]); Yq = numArg(args[4]); X = Xa.r > 1 && Xa.c > 1 ? Array.from({length: Xa.c}, (_, j) => Xa.re[j * Xa.r]) : arr(Xa); Y = Ya.r > 1 && Ya.c > 1 ? Array.from({length: Ya.r}, (_, i) => Ya.re[i]) : arr(Ya); }
  const [r, c] = bdims(Xq, Yq), o = T(r, c);
  const find = (v, t) => { const n = v.length; if (t < v[0] || t > v[n - 1]) return -1; if (t === v[n - 1]) return n - 2; let lo = 0, hi = n - 1; while (hi - lo > 1){ const m = (lo + hi) >> 1; if (t >= v[m]) lo = m; else hi = m; } return lo; };
  each2(Xq, Yq, r, c, (i, j, k) => {
    const x = Xq.re[i], y = Yq.re[j], ix = find(X, x), iy = find(Y, y);
    if (ix < 0 || iy < 0){ o.re[k] = NaN; return; }
    const z = (p, q) => Z.re[p + q * Z.r];
    if (method === 'nearest'){ const px = x - X[ix] < X[ix + 1] - x ? ix : ix + 1, py = y - Y[iy] < Y[iy + 1] - y ? iy : iy + 1; o.re[k] = z(py, px); return; }
    const tx = (x - X[ix]) / (X[ix + 1] - X[ix]), ty = (y - Y[iy]) / (Y[iy + 1] - Y[iy]);
    o.re[k] = (1 - tx) * (1 - ty) * z(iy, ix) + tx * (1 - ty) * z(iy, ix + 1) + (1 - tx) * ty * z(iy + 1, ix) + tx * ty * z(iy + 1, ix + 1);
  });
  return o;
};

/* ======================================================================
   Integration, roots, optimisation
   ====================================================================== */
const getOpt = (o, name, d) => { if (!o || o.k !== 'struct') return d; for (const [k, v] of o.v[0]) if (k.toLowerCase() === name.toLowerCase()){ if (isN(v) && N(v) === 0) return d; return isStr(v) ? sv(v) : (v.k === 'num' ? (N(v) === 1 ? v.re[0] : arr(v)) : v); } return d; };
function nvOpts(list){ const o = {}; for (let i = 0; i + 1 < list.length; i += 2){ if (!isStr(list[i])) fail('Expected name-value pairs.'); o[sv(list[i]).toLowerCase()] = list[i + 1]; } return o; }
const XGK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.586087235467691130294144845693013, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const WGK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];
// f(xs: number[]) -> number[] (or arrays of [re,im] when complex)
function gk(f, a, b){
  const c = (a + b) / 2, h = (b - a) / 2, xs = [];
  for (let k = 0; k < 7; k++){ xs.push(c - h * XGK[k]); xs.push(c + h * XGK[k]); } xs.push(c);
  const fx = f(xs); let K = [0, 0], G = [0, 0];
  const add = (acc, v, w) => { if (Array.isArray(v)){ acc[0] += w * v[0]; acc[1] += w * v[1]; } else acc[0] += w * v; };
  for (let k = 0; k < 7; k++){ add(K, fx[2 * k], WGK[k]); add(K, fx[2 * k + 1], WGK[k]); if (k % 2 === 1){ add(G, fx[2 * k], WG[(k - 1) / 2]); add(G, fx[2 * k + 1], WG[(k - 1) / 2]); } }
  add(K, fx[14], WGK[7]); add(G, fx[14], WG[3]);
  return {q: [K[0] * h, K[1] * h], e: Math.hypot(K[0] - G[0], K[1] - G[1]) * Math.abs(h), a, b};
}
function adaptQuad(f, a, b, absTol, relTol, maxInt){
  let ivs = [];
  const n0 = 10; for (let k = 0; k < n0; k++){ const x0 = a + (b - a) * k / n0, x1 = a + (b - a) * (k + 1) / n0; ivs.push(gk(f, x0, x1)); }
  for (let it = 0; it < 2000; it++){
    let Q = [0, 0], E = 0; for (const s of ivs){ Q[0] += s.q[0]; Q[1] += s.q[1]; E += s.e; }
    const tol = Math.max(absTol, relTol * Math.hypot(Q[0], Q[1]));
    if (E <= tol || !isFinite(E)) return {Q, E};
    if (ivs.length >= maxInt){ warn(`Reached the limit on the maximum number of intervals in use. Approximate bound on error is ${M.fmtE(E, 1)}. The integral may not exist, or it may be difficult to approximate numerically to the requested accuracy.`); return {Q, E}; }
    ivs.sort((p, q) => q.e - p.e);
    const w = ivs.shift(), m = (w.a + w.b) / 2;
    if (m === w.a || m === w.b){ ivs.push(w); return {Q, E}; }
    ivs.push(gk(f, w.a, m), gk(f, m, w.b));
  }
  let Q = [0, 0]; for (const s of ivs){ Q[0] += s.q[0]; Q[1] += s.q[1]; } return {Q, E: 0};
}
function vecCaller(ip, fh, arrayValued){ // returns f(xs) -> values, calling fh vectorised when possible
  let mode = arrayValued ? 'scalar' : 'vector';
  return xs => {
    if (mode === 'vector'){
      try { const r = ip.f1(fh, [rowv(xs)]); if (isN(r) && N(r) === xs.length) return Array.from(r.re, (x, k) => r.im ? [x, r.im[k]] : x); mode = 'scalar'; }
      catch (e){ mode = 'scalar'; }
    }
    return xs.map(x => { const r = ip.f1(fh, [num(x)]); const v = numArg(r); if (N(v) !== 1 && !arrayValued) fail('The integrand must return a scalar for a scalar input.'); return v.im ? [v.re[0], v.im[0]] : v.re[0]; });
  };
}
function integrate(ip, fh, a, b, opts){
  const absTol = opts.abstol ?? 1e-10, relTol = opts.reltol ?? 1e-6;
  let f = vecCaller(ip, fh, false), lo = a, hi = b, sign = 1;
  if (a === b) return [0, 0];
  if (a > b){ lo = b; hi = a; sign = -1; }
  let g = f, A = lo, Bb = hi;
  const mulc = (v, w) => Array.isArray(v) ? [v[0] * w, v[1] * w] : v * w;
  if (lo === -Infinity && hi === Infinity){ g = ts => { const xs = ts.map(t => t / (1 - t * t)); const ws = ts.map(t => (1 + t * t) / (1 - t * t) ** 2); return f(xs).map((v, k) => mulc(v, ws[k])); }; A = -1; Bb = 1; }
  else if (hi === Infinity){ g = ts => { const xs = ts.map(t => lo + t / (1 - t)); const ws = ts.map(t => 1 / (1 - t) ** 2); return f(xs).map((v, k) => mulc(v, ws[k])); }; A = 0; Bb = 1; }
  else if (lo === -Infinity){ g = ts => { const xs = ts.map(t => hi - t / (1 - t)); const ws = ts.map(t => 1 / (1 - t) ** 2); return f(xs).map((v, k) => mulc(v, ws[k])); }; A = 0; Bb = 1; }
  const {Q} = adaptQuad(g, A, Bb, absTol, relTol, 650);
  return [sign * Q[0], sign * Q[1]];
}
B.integral = (a, nout, ip) => {
  need(a, 3); const o = nvOpts(a.slice(3)); const opts = {abstol: o.abstol ? sc(o.abstol) : undefined, reltol: o.reltol ? sc(o.reltol) : undefined};
  const x0 = sc(a[1]), x1 = sc(a[2]);
  if (o.arrayvalued && sc(o.arrayvalued)){ // integrate each component
    const first = numArg(ip.f1(a[0], [num((x0 + x1) / 2)])), outv = T(first.r, first.c);
    for (let k = 0; k < N(first); k++){ const fk = {k: 'fh', params: ['x'], body: null}; const comp = x => numArg(ip.f1(a[0], [num(x)])).re[k]; const {Q} = adaptQuad(xs => xs.map(comp), x0, x1, 1e-10, 1e-6, 650); outv.re[k] = Q[0]; }
    return outv;
  }
  const q = integrate(ip, a[0], x0, x1, opts); return q[1] ? cpx(q[0], q[1]) : num(q[0]);
};
def('quad quadl quadgk quadv', (a, n, ip) => { need(a, 3); const tol = a[3] && !isEmpty0(a[3]) && !isStr(a[3]) ? sc(a[3]) : undefined; const q = integrate(ip, a[0], sc(a[1]), sc(a[2]), {abstol: tol, reltol: tol ? Math.max(tol, 1e-12) : undefined}); return q[1] ? cpx(q[0], q[1]) : num(q[0]); });
function dbl(ip, f, xa, xb, ya, yb, za, zb){
  const lim = (v, x, y) => v.k === 'fh' ? sc(y === undefined ? ip.f1(v, [num(x)]) : ip.f1(v, [num(x), num(y)])) : sc(v);
  const inner = x => {
    const y0 = lim(ya, x), y1 = lim(yb, x);
    if (za === undefined){
      const g = ys => { try { const r = ip.f1(f, [T(1, ys.length, Float64Array.from(ys.map(() => x))), rowv(ys)]); if (isN(r) && N(r) === ys.length) return Array.from(r.re); } catch (e){} return ys.map(y => sc(ip.f1(f, [num(x), num(y)]))); };
      return adaptQuad(g, y0, y1, 1e-10, 1e-6, 300).Q[0];
    }
    const g = ys => ys.map(y => { const z0 = lim(za, x, y), z1 = lim(zb, x, y); const h = zs => { try { const r = ip.f1(f, [T(1, zs.length, Float64Array.from(zs.map(() => x))), T(1, zs.length, Float64Array.from(zs.map(() => y))), rowv(zs)]); if (isN(r) && N(r) === zs.length) return Array.from(r.re); } catch (e){} return zs.map(z => sc(ip.f1(f, [num(x), num(y), num(z)]))); }; return adaptQuad(h, z0, z1, 1e-9, 1e-6, 100).Q[0]; });
    return adaptQuad(g, y0, y1, 1e-9, 1e-6, 100).Q[0];
  };
  return adaptQuad(xs => xs.map(inner), sc(xa), sc(xb), 1e-9, 1e-6, za === undefined ? 300 : 100).Q[0];
}
def('integral2 dblquad quad2d', (a, n, ip) => { need(a, 5); return num(dbl(ip, a[0], a[1], a[2], a[3], a[4])); });
def('integral3 triplequad', (a, n, ip) => { need(a, 7); return num(dbl(ip, a[0], a[1], a[2], a[3], a[4], a[5], a[6])); });
B.trapz = a => {
  need(a, 1); let x = null, y;
  if (a.length >= 2 && !(a.length === 2 && N(a[1]) === 1 && N(a[0]) > 1 && !(N(a[0]) === N(a[1])))){ x = numArg(a[0]); y = numArg(a[1]); } else y = numArg(a[0]);
  if (a.length === 2 && N(a[1]) === 1 && N(a[0]) > 1){ x = null; y = numArg(a[0]); const h = sc(a[1]); const {sl, r, c} = slices(y, null); return assemble(sl.map(([re]) => { let s = 0; for (let k = 1; k < re.length; k++) s += (re[k] + re[k - 1]) / 2 * h; return s; }), r, c); }
  const xs = x ? arr(x) : null;
  const {sl, r, c} = slices(y, null);
  return assemble(sl.map(([re, im]) => { let s = 0, t = 0; for (let k = 1; k < re.length; k++){ const h = xs ? xs[k] - xs[k - 1] : 1; s += (re[k] + re[k - 1]) / 2 * h; if (im) t += (im[k] + im[k - 1]) / 2 * h; } return im ? [s, t] : s; }), r, c);
};
B.cumtrapz = a => { need(a, 1); const x = a.length >= 2 ? arr(a[0]) : null, y = numArg(a.length >= 2 ? a[1] : a[0]); return alongDim(y, null, re => { const o = [0]; for (let k = 1; k < re.length; k++) o.push(o[k - 1] + (re[k] + re[k - 1]) / 2 * (x ? x[k] - x[k - 1] : 1)); return [o, null]; }); };
B.gradient = (a, nout) => {
  need(a, 1); const F = numArg(a[0]); const hx = a[1] ? arr(a[1]) : [1], hy = a[2] ? arr(a[2]) : hx;
  const g1 = (vals, h) => { const n = vals.length, o = new Array(n); const xs = h.length > 1 ? h : vals.map((_, i) => i * h[0]); if (n === 1) return [0]; o[0] = (vals[1] - vals[0]) / (xs[1] - xs[0]); o[n - 1] = (vals[n - 1] - vals[n - 2]) / (xs[n - 1] - xs[n - 2]); for (let i = 1; i < n - 1; i++) o[i] = (vals[i + 1] - vals[i - 1]) / (xs[i + 1] - xs[i - 1]); return o; };
  if (F.r === 1 || F.c === 1){ const o = g1(arr(F), hx); return F.r === 1 ? rowv(o) : colv(o); }
  const FX = alongDim(F, 2, re => [g1(re, hx), null]), FY = alongDim(F, 1, re => [g1(re, hy), null]);
  return nout >= 2 ? [FX, FY] : FX;
};
const fcall1 = (ip, f, x, extra) => { const r = ip.f1(f, [num(x), ...(extra || [])]); return sc(r, 'The function value'); };
function brentZero(f, a, b, fa, fb, tol){
  let c = a, fc = fa, d = b - a, e = d;
  for (let it = 0; it < 500; it++){
    if ((fb > 0 && fc > 0) || (fb < 0 && fc < 0)){ c = a; fc = fa; d = e = b - a; }
    if (Math.abs(fc) < Math.abs(fb)){ a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol1 = 2 * EPS * Math.abs(b) + 0.5 * tol, xm = 0.5 * (c - b);
    if (Math.abs(xm) <= tol1 || fb === 0) return [b, fb, it];
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)){
      let p, q, r; const s = fb / fa;
      if (a === c){ p = 2 * xm * s; q = 1 - s; } else { q = fa / fc; r = fb / fc; p = s * (2 * xm * q * (q - r) - (b - a) * (r - 1)); q = (q - 1) * (r - 1) * (s - 1); }
      if (p > 0) q = -q; p = Math.abs(p);
      if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))){ e = d; d = p / q; } else { d = xm; e = d; }
    } else { d = xm; e = d; }
    a = b; fa = fb; b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1); fb = f(b);
  }
  return [b, fb, 500];
}
B.fzero = (a, nout, ip) => {
  need(a, 2); const tol = getOpt(a[2], 'TolX', EPS), extra = a.slice(3), f = x => fcall1(ip, a[0], x, extra);
  const x0 = numArg(a[1]); let lo, hi, flo, fhi;
  if (N(x0) >= 2){ lo = x0.re[0]; hi = x0.re[1]; flo = f(lo); fhi = f(hi); if (flo * fhi > 0) fail('The function values at the interval endpoints must differ in sign.'); }
  else {
    const x = x0.re[0]; const fx = f(x); if (fx === 0) return nout >= 2 ? [num(x), num(0), num(1)] : num(x);
    let dx = x !== 0 ? Math.abs(x) / 50 : 1 / 50; lo = hi = x; flo = fhi = fx; let found = false;
    for (let k = 0; k < 200 && !found; k++){
      dx *= Math.SQRT2; lo = x - dx; flo = f(lo); if (!isFinite(flo)) break; if (flo * fx <= 0){ hi = x; fhi = fx; found = true; break; }
      hi = x + dx; fhi = f(hi); if (!isFinite(fhi)) break; if (fhi * fx <= 0){ lo = x; flo = fx; found = true; break; }
    }
    if (!found){ ip.out(`Exiting fzero: aborting search for an interval containing a sign change\n    because NaN or Inf function value encountered during search.\n(Function value at ${gfmt(lo, 6)} is ${gfmt(flo, 6)}.)\nCheck function or try again with a different starting value.\n`); return nout >= 2 ? [num(NaN), num(NaN), num(-6)] : num(NaN); }
  }
  const [x, fx, it] = brentZero(f, lo, hi, flo, fhi, tol);
  const disc = !isFinite(fx) || Math.abs(fx) > 1e3 * (Math.abs(flo) + Math.abs(fhi)) ;
  return nout >= 2 ? [num(x), num(fx), num(disc ? -5 : 1), mkstruct({iterations: num(it), funcCount: num(it + 2)})].slice(0, Math.max(2, nout)) : num(x);
};
B.fminbnd = (a, nout, ip) => {
  need(a, 3); const f = x => fcall1(ip, a[0], x, a.slice(4)); let ax = sc(a[1]), bx = sc(a[2]); const tol = getOpt(a[3], 'TolX', 1e-4);
  const c = 0.5 * (3 - Math.sqrt(5)); let v = ax + c * (bx - ax), w = v, x = v, e = 0, d = 0, fx = f(x), fv = fx, fw = fx;
  for (let it = 0; it < 500; it++){
    const xm = 0.5 * (ax + bx), tol1 = Math.sqrt(EPS) * Math.abs(x) + tol / 3, tol2 = 2 * tol1;
    if (Math.abs(x - xm) <= tol2 - 0.5 * (bx - ax)) break;
    let golden = true;
    if (Math.abs(e) > tol1){ let r = (x - w) * (fx - fv), q = (x - v) * (fx - fw), p = (x - v) * q - (x - w) * r; q = 2 * (q - r); if (q > 0) p = -p; q = Math.abs(q); r = e; e = d; if (Math.abs(p) < Math.abs(0.5 * q * r) && p > q * (ax - x) && p < q * (bx - x)){ d = p / q; const u = x + d; if (u - ax < tol2 || bx - u < tol2) d = xm >= x ? tol1 : -tol1; golden = false; } }
    if (golden){ e = (x >= xm ? ax : bx) - x; d = c * e; }
    const u = x + (Math.abs(d) >= tol1 ? d : (d > 0 ? tol1 : -tol1)), fu = f(u);
    if (fu <= fx){ if (u >= x) ax = x; else bx = x; v = w; fv = fw; w = x; fw = fx; x = u; fx = fu; }
    else { if (u < x) ax = u; else bx = u; if (fu <= fw || w === x){ v = w; fv = fw; w = u; fw = fu; } else if (fu <= fv || v === x || v === w){ v = u; fv = fu; } }
  }
  return nout >= 2 ? [num(x), num(fx), num(1)] : num(x);
};
function nelderMead(f, x0, opt){
  const n = x0.length, tolx = opt.tolx ?? 1e-4, tolf = opt.tolf ?? 1e-4, maxit = opt.maxit ?? 200 * n, maxfun = opt.maxfun ?? 200 * n;
  let sim = [x0.slice()], fv = [f(x0)], nf = 1;
  for (let i = 0; i < n; i++){ const y = x0.slice(); y[i] = y[i] !== 0 ? 1.05 * y[i] : 0.00025; sim.push(y); fv.push(f(y)); nf++; }
  const order = () => { const idx = sim.map((_, i) => i).sort((p, q) => fv[p] - fv[q]); sim = idx.map(i => sim[i]); fv = idx.map(i => fv[i]); };
  order(); let it = 0;
  while (it < maxit && nf < maxfun){
    const fspread = Math.max(...fv.slice(1).map(v => Math.abs(fv[0] - v))), xspread = Math.max(...sim.slice(1).map(s => Math.max(...s.map((v, k) => Math.abs(v - sim[0][k])))));
    if (fspread <= tolf && xspread <= tolx) break;
    it++;
    const xb = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) xb[k] += sim[i][k] / n;
    const xr = xb.map((v, k) => 2 * v - sim[n][k]), fr = f(xr); nf++;
    if (fr < fv[0]){ const xe = xb.map((v, k) => 3 * v - 2 * sim[n][k]), fe = f(xe); nf++; if (fe < fr){ sim[n] = xe; fv[n] = fe; } else { sim[n] = xr; fv[n] = fr; } }
    else if (fr < fv[n - 1]){ sim[n] = xr; fv[n] = fr; }
    else {
      let shrink = false;
      if (fr < fv[n]){ const xc = xb.map((v, k) => 1.5 * v - 0.5 * sim[n][k]), fc = f(xc); nf++; if (fc <= fr){ sim[n] = xc; fv[n] = fc; } else shrink = true; }
      else { const xcc = xb.map((v, k) => 0.5 * v + 0.5 * sim[n][k]), fcc = f(xcc); nf++; if (fcc < fv[n]){ sim[n] = xcc; fv[n] = fcc; } else shrink = true; }
      if (shrink){ for (let i = 1; i <= n; i++){ sim[i] = sim[i].map((v, k) => sim[0][k] + 0.5 * (v - sim[0][k])); fv[i] = f(sim[i]); nf++; } }
    }
    order();
  }
  return {x: sim[0], f: fv[0], it, nf, ok: it < maxit && nf < maxfun};
}
def('fminsearch fminunc', (a, nout, ip) => {
  need(a, 2); const x0 = numArg(a[1]), extra = a.slice(3);
  const opt = {tolx: getOpt(a[2], 'TolX', undefined), tolf: getOpt(a[2], 'TolFun', undefined), maxit: getOpt(a[2], 'MaxIter', undefined), maxfun: getOpt(a[2], 'MaxFunEvals', undefined)};
  const shape = xs => T(x0.r, x0.c, Float64Array.from(xs));
  const R = nelderMead(xs => sc(ip.f1(a[0], [shape(xs), ...extra]), 'The objective'), arr(x0), opt);
  return [shape(R.x), num(R.f), num(R.ok ? 1 : 0), mkstruct({iterations: num(R.it), funcCount: num(R.nf), algorithm: str('Nelder-Mead simplex direct search')})].slice(0, Math.max(1, nout));
});
function levmar(res, x0, opt){ // res(x) -> residual vector
  let x = x0.slice(), r = res(x), lam = 1e-3, it = 0; const n = x.length;
  const ss = v => v.reduce((s, q) => s + q * q, 0);
  let cost = ss(r);
  for (; it < (opt.maxit || 400); it++){
    const m = r.length, J = [];
    for (let j = 0; j < n; j++){ const h = Math.sqrt(EPS) * Math.max(1, Math.abs(x[j])), xp = x.slice(); xp[j] += h; const rp = res(xp); J.push(rp.map((v, i) => (v - r[i]) / h)); }
    const A = T(n, n), g = T(n, 1);
    for (let p = 0; p < n; p++){ for (let q = 0; q < n; q++){ let s = 0; for (let i = 0; i < m; i++) s += J[p][i] * J[q][i]; A.re[p + q * n] = s; } let s = 0; for (let i = 0; i < m; i++) s += J[p][i] * r[i]; g.re[p] = -s; }
    let improved = false;
    for (let t = 0; t < 30; t++){
      const Al = clone(A); for (let p = 0; p < n; p++) Al.re[p + p * n] += lam * Math.max(A.re[p + p * n], 1e-12);
      const F = luF(Al); if (F.sing){ lam *= 10; continue; }
      const dx = luSolve(F, g), xn = x.map((v, k) => v + dx.re[k]), rn = res(xn), cn = ss(rn);
      if (cn < cost){ const rel = Math.max(...dx.re.map((v, k) => Math.abs(v) / Math.max(1, Math.abs(x[k])))); x = xn; r = rn; const dc = cost - cn; cost = cn; lam = Math.max(lam / 10, 1e-12); improved = true; if (rel < (opt.tolx || 1e-10) || dc < (opt.tolf || 1e-14) * Math.max(1, cost)) return {x, r, cost, it, flag: 1}; break; }
      lam *= 10;
    }
    if (!improved || cost < 1e-28) return {x, r, cost, it, flag: improved || cost < 1e-28 ? 1 : 2};
  }
  return {x, r, cost, it, flag: 0};
}
B.fsolve = (a, nout, ip) => {
  need(a, 2); const x0 = numArg(a[1]), shape = xs => T(x0.r, x0.c, Float64Array.from(xs));
  let outShape = null;
  const R = levmar(xs => { const v = numArg(ip.f1(a[0], [shape(xs), ...a.slice(3)])); outShape = [v.r, v.c]; return Array.from(v.re); }, arr(x0), {tolx: getOpt(a[2], 'TolX', 1e-10), tolf: getOpt(a[2], 'TolFun', 1e-14)});
  const fval = T(outShape[0], outShape[1], Float64Array.from(R.r));
  const ok = Math.sqrt(R.cost) < 1e-6 * Math.max(1, R.r.length);
  if (!ok && getOpt(a[2], 'Display', 'final') !== 'off') ip.out('\nfsolve stopped because the problem appears regular as measured by the gradient,\nbut the vector of function values is not near zero.\n\n');
  else if (getOpt(a[2], 'Display', 'final') !== 'off' && nout <= 1) ip.out('\nEquation solved.\n\nfsolve completed because the vector of function values is near zero\nas measured by the value of the function tolerance, and\nthe problem appears regular as measured by the gradient.\n\n');
  return [shape(R.x), fval, num(ok ? 1 : -2), mkstruct({iterations: num(R.it)})].slice(0, Math.max(1, nout));
};
B.lsqcurvefit = (a, nout, ip) => {
  need(a, 4); const x0 = numArg(a[1]), xd = a[2], yd = arr(a[3]), shape = xs => T(x0.r, x0.c, Float64Array.from(xs));
  const R = levmar(xs => arr(ip.f1(a[0], [shape(xs), xd])).map((v, i) => v - yd[i]), arr(x0), {});
  return [shape(R.x), num(R.cost), T(numArg(a[3]).r, numArg(a[3]).c, Float64Array.from(R.r)), num(R.flag)].slice(0, Math.max(1, nout));
};
B.lsqnonlin = (a, nout, ip) => { need(a, 2); const x0 = numArg(a[1]), shape = xs => T(x0.r, x0.c, Float64Array.from(xs)); const R = levmar(xs => arr(ip.f1(a[0], [shape(xs)])), arr(x0), {}); return [shape(R.x), num(R.cost), colv(R.r), num(R.flag)].slice(0, Math.max(1, nout)); };
def('optimset odeset optimoptions', a => { let list = a; if (a.length && isStr(a[0]) && a.length % 2 === 1) list = a.slice(1); if (a.length && a[0].k === 'struct'){ const s = clone(a[0]); for (let i = 1; i + 1 < a.length; i += 2) M.setField(s, sv(a[i]), a[i + 1]); return s; } const o = {}; for (let i = 0; i + 1 < list.length; i += 2) o[sv(list[i])] = list[i + 1]; return mkstruct(o); });
B.optimget = a => { const v = getOpt(a[0], sv(a[1]), null); return v === null ? (a[2] || T(0, 0)) : (typeof v === 'number' ? num(v) : typeof v === 'string' ? str(v) : Array.isArray(v) ? rowv(v) : v); };

/* ---------- ODE solvers ---------- */
const DP = {c: [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1],
  a: [[], [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]],
  e: [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40],
  d: [-12715105075 / 11282082432, 0, 87487479700 / 32700410799, -10690763975 / 1880347072, 701980252875 / 199316789632, -1453857185 / 822651844, 69997945 / 29380423]};
const BS = {c: [0, 1 / 2, 3 / 4, 1], a: [[], [1 / 2], [0, 3 / 4], [2 / 9, 1 / 3, 4 / 9]], e: [-5 / 72, 1 / 12, 1 / 9, -1 / 8]};
function odeSolve(ip, fh, tspan, y0, opts, which){
  const n = y0.length, rtol = getOpt(opts, 'RelTol', 1e-3), atol0 = getOpt(opts, 'AbsTol', 1e-6), maxStep = getOpt(opts, 'MaxStep', Math.abs(tspan[tspan.length - 1] - tspan[0]) / 10), refine = getOpt(opts, 'Refine', which === 'bs' ? 1 : 4);
  const atol = Array.isArray(atol0) ? atol0 : new Array(n).fill(atol0);
  const ev = getOpt(opts, 'Events', null);
  const t0 = tspan[0], tf = tspan[tspan.length - 1], dir = Math.sign(tf - t0) || 1;
  const F = (t, y) => { const r = numArg(ip.f1(fh, [num(t), colv(y)]), 'The ODE function'); if (N(r) !== n) fail(`The ODE function must return a column vector of length ${n}.`); return Array.from(r.re); };
  const evalEv = (t, y) => { const out = ip.fcall(ev, [num(t), colv(y)], 3); return [arr(out[0]), out[1] ? arr(out[1]) : [], out[2] ? arr(out[2]) : []]; };
  const T0 = [], Y0 = [], TE = [], YE = [], IE = [];
  let t = t0, y = y0.slice(), f0 = F(t, y), nsteps = 0, nfail = 0;
  const outPts = tspan.length > 2 ? tspan.slice(1) : null; let oi = 0;
  T0.push(t); Y0.push(y.slice());
  const wnorm = (e, ya, yb) => { let s = 0; for (let i = 0; i < n; i++){ const sk = atol[i] + rtol * Math.max(Math.abs(ya[i]), Math.abs(yb[i])); s = Math.max(s, Math.abs(e[i]) / sk); } return s; };
  // initial step
  let h; { const ih = getOpt(opts, 'InitialStep', 0); if (ih) h = ih; else { let d0 = 0, d1 = 0; for (let i = 0; i < n; i++){ const sk = atol[i] + rtol * Math.abs(y[i]); d0 = Math.max(d0, Math.abs(y[i]) / sk); d1 = Math.max(d1, Math.abs(f0[i]) / sk); } h = d0 < 1e-5 || d1 < 1e-5 ? 1e-6 : 0.01 * d0 / d1; h = Math.min(h, Math.abs(tf - t0), maxStep); const rh = d1 / (0.8 * Math.pow(rtol, 1 / 5)); if (h * rh > 1) h = 1 / rh; h = Math.max(h, 16 * EPS * Math.abs(t0)); } }
  let evPrev = ev ? evalEv(t, y)[0] : null; let stop = false;
  const tab = which === 'bs' ? BS : DP, S = which === 'bs' ? 4 : 7, order = which === 'bs' ? 3 : 5;
  while (dir * (tf - t) > 0 && !stop){
    if (++nsteps > 200000) fail('ODE solver: too many steps (the problem may be stiff or have a singularity).');
    if (ip.maxSteps && ++ip.steps > ip.maxSteps) fail('Stopped: the program ran for too long.');
    h = Math.min(h, maxStep, Math.abs(tf - t)); const hs = dir * h;
    const K = [f0];
    for (let s = 1; s < S; s++){ const yt = y.map((v, i) => { let q = v; for (let j = 0; j < s; j++) q += hs * tab.a[s][j] * K[j][i]; return q; }); K.push(F(t + tab.c[s] * hs, yt)); }
    const yn = which === 'bs' ? y.map((v, i) => v + hs * (tab.a[3][0] * K[0][i] + tab.a[3][1] * K[1][i] + tab.a[3][2] * K[2][i])) : y.map((v, i) => { let q = v; for (let j = 0; j < 6; j++) q += hs * tab.a[6][j] * K[j][i]; return q; });
    if (which === 'bs') K.push(F(t + hs, yn));
    const err = y.map((_, i) => { let q = 0; for (let j = 0; j < tab.e.length; j++) q += tab.e[j] * K[j][i]; return hs * q; });
    const en = wnorm(err, y, yn);
    if (en > rtol && h > 16 * EPS * Math.abs(t)){ nfail++; h *= Math.max(0.1, 0.8 * Math.pow(rtol / en, 1 / order)); continue; }
    const tn = t + hs;
    const dense = th => {
      if (which === 'bs'){ // cubic Hermite
        return y.map((v, i) => { const h00 = 2 * th ** 3 - 3 * th ** 2 + 1, h10 = th ** 3 - 2 * th ** 2 + th, h01 = -2 * th ** 3 + 3 * th ** 2, h11 = th ** 3 - th ** 2; return h00 * v + h10 * hs * K[0][i] + h01 * yn[i] + h11 * hs * K[3][i]; });
      }
      return y.map((v, i) => { const r1 = v, r2 = yn[i] - v, r3 = hs * K[0][i] - r2, r4 = r2 - hs * K[6][i] - r3; let r5 = 0; for (let j = 0; j < 7; j++) r5 += DP.d[j] * K[j][i]; r5 *= hs; return r1 + th * (r2 + (1 - th) * (r3 + th * (r4 + (1 - th) * r5))); });
    };
    let tEnd = tn, yEnd = yn;
    if (ev){
      const [vals, term, dirs] = evalEv(tn, yn);
      for (let k = 0; k < vals.length; k++){
        const a0 = evPrev[k], b0 = vals[k], dk = dirs[k] || 0;
        if ((a0 < 0 && b0 >= 0 && dk >= 0) || (a0 > 0 && b0 <= 0 && dk <= 0)){
          let lo = 0, hi = 1, flo = a0; for (let it = 0; it < 60; it++){ const mid = (lo + hi) / 2, fm = evalEv(t + mid * hs, dense(mid))[0][k]; if ((fm < 0) === (flo < 0) && fm !== 0){ lo = mid; flo = fm; } else hi = mid; }
          const te = t + hi * hs, ye = dense(hi); TE.push(te); YE.push(ye); IE.push(k + 1);
          if (term[k]){ stop = true; tEnd = te; yEnd = ye; }
        }
      }
      evPrev = vals;
    }
    if (outPts){ while (oi < outPts.length && dir * (outPts[oi] - tEnd) <= 0){ const th = (outPts[oi] - t) / hs; T0.push(outPts[oi]); Y0.push(th === 1 ? yn.slice() : dense(th)); oi++; } if (stop){ T0.push(tEnd); Y0.push(yEnd); } }
    else {
      const thEnd = (tEnd - t) / hs;
      for (let r = 1; r < refine; r++){ const th = r / refine * thEnd; T0.push(t + th * hs); Y0.push(dense(th)); }
      T0.push(tEnd); Y0.push(yEnd.slice());
    }
    t = tn; y = yn; f0 = which === 'bs' ? K[3] : K[6];
    const fac = en === 0 ? 5 : Math.min(5, 0.8 * Math.pow(rtol / en, 1 / order)); h *= Math.max(0.2, fac);
  }
  return {T: T0, Y: Y0, TE, YE, IE, nsteps, nfail};
}
function odeEntry(which){
  return (a, nout, ip) => {
    need(a, 3); const tspan = arr(a[1]), y0 = arr(a[2]), opts = a[3] && a[3].k === 'struct' ? a[3] : null;
    if (tspan.length < 2) fail('The time span must have at least two elements.');
    const R = odeSolve(ip, a[0], tspan, y0, opts, which), m = R.T.length, n = y0.length;
    const tc = colv(R.T), Y = T(m, n); R.Y.forEach((row, i) => row.forEach((v, j) => { Y.re[i + j * m] = v; }));
    if (nout === 0){ if (M.plotOde) M.plotOde(ip, tc, Y); return; }
    if (nout === 1){ const Yt = transpose(Y); return mkstruct({solver: str(which === 'bs' ? 'ode23' : 'ode45'), x: rowv(R.T), y: Yt, stats: mkstruct({nsteps: num(R.nsteps), nfailed: num(R.nfail)}), xe: rowv(R.TE), ye: transpose(M.fromRows(R.YE.length ? R.YE : [])), ie: rowv(R.IE)}); }
    const out = [tc, Y];
    if (nout >= 3){ const ne = R.TE.length, YE = T(ne, n); R.YE.forEach((row, i) => row.forEach((v, j) => { YE.re[i + j * ne] = v; })); out.push(colv(R.TE), YE, colv(R.IE)); }
    return out;
  };
}
B.ode45 = odeEntry('dp'); B.ode23 = odeEntry('bs');
def('ode113 ode15s ode23s ode23t ode23tb ode78 ode89', odeEntry('dp'));
B.deval = a => {
  need(a, 2); const sol = a[0].k === 'struct' ? a[0] : a[1], tq = numArg(a[0].k === 'struct' ? a[1] : a[0]);
  const x = arr(sol.v[0].get('x')), Yv = sol.v[0].get('y'), n = Yv.r;
  const o = T(n, N(tq));
  for (let i = 0; i < n; i++){ const row = Array.from({length: Yv.c}, (_, j) => Yv.re[i + j * n]); const pp = hermitePP(x, row, pchipSlopes(x, row)); for (let k = 0; k < N(tq); k++) o.re[i + k * n] = ppEval(pp, tq.re[k]); }
  return o;
};

/* ---------- FFT and filters ---------- */
function fftInPlace(re, im, inv){
  const n = re.length; if (n <= 1) return;
  if ((n & (n - 1)) === 0){
    for (let i = 1, j = 0; i < n; i++){ let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j){ [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1){
      const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len){ let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++){ const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
    }
    return;
  }
  // Bluestein
  let m = 1; while (m < 2 * n - 1) m <<= 1;
  const wr = new Float64Array(n), wi = new Float64Array(n), s = inv ? 1 : -1;
  for (let k = 0; k < n; k++){ const ang = s * Math.PI * ((k * k) % (2 * n)) / n; wr[k] = Math.cos(ang); wi[k] = Math.sin(ang); }
  const ar = new Float64Array(m), ai = new Float64Array(m), br = new Float64Array(m), bi = new Float64Array(m);
  for (let k = 0; k < n; k++){ ar[k] = re[k] * wr[k] - im[k] * wi[k]; ai[k] = re[k] * wi[k] + im[k] * wr[k]; }
  br[0] = wr[0]; bi[0] = -wi[0]; for (let k = 1; k < n; k++){ br[k] = br[m - k] = wr[k]; bi[k] = bi[m - k] = -wi[k]; }
  fftInPlace(ar, ai, false); fftInPlace(br, bi, false);
  for (let k = 0; k < m; k++){ const xr = ar[k] * br[k] - ai[k] * bi[k], xi = ar[k] * bi[k] + ai[k] * br[k]; ar[k] = xr; ai[k] = xi; }
  fftInPlace(ar, ai, true);
  for (let k = 0; k < n; k++){ const xr = ar[k] / m, xi = ai[k] / m; re[k] = xr * wr[k] - xi * wi[k]; im[k] = xr * wi[k] + xi * wr[k]; }
}
M.fftInPlace = fftInPlace;
function fftDim(v, nn, dim, inv, sym){
  v = numArg(v); if (dim == null) dim = v.r === 1 ? 2 : 1;
  const len = dim === 1 ? v.r : v.c, n = nn || len, cols = dim === 1 ? v.c : v.r;
  const o = dim === 1 ? T(n, v.c) : T(v.r, n); o.im = new Float64Array(N(o));
  for (let c = 0; c < cols; c++){
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let k = 0; k < Math.min(n, len); k++){ const idx = dim === 1 ? k + c * v.r : c + k * v.r; re[k] = v.re[idx]; im[k] = v.im ? v.im[idx] : 0; }
    let symm = sym;
    if (inv && !symm){ symm = true; const tol = 1e-12 * Math.max(1e-300, ...Array.from(re, (x, k) => Math.hypot(x, im[k]))); for (let k = 1; k < n && symm; k++){ if (Math.abs(re[k] - re[n - k]) > tol || Math.abs(im[k] + im[n - k]) > tol) symm = false; } if (Math.abs(im[0]) > tol) symm = false; if (n % 2 === 0 && Math.abs(im[n / 2]) > tol) symm = false; }
    fftInPlace(re, im, inv);
    for (let k = 0; k < n; k++){ const idx = dim === 1 ? k + c * n : c + k * v.r; o.re[idx] = inv ? re[k] / n : re[k]; o.im[idx] = inv ? (symm ? 0 : im[k] / n) : im[k]; }
  }
  return narrow(o);
}
B.fft = a => { need(a, 1); return fftDim(a[0], a[1] && !isEmpty0(a[1]) ? intArg(a[1]) : 0, a[2] ? intArg(a[2]) : null, false); };
B.ifft = a => { need(a, 1); const sym = flagsOf(a).includes('symmetric'); const ns = nonStr(a); return fftDim(ns[0], ns[1] && !isEmpty0(ns[1]) ? intArg(ns[1]) : 0, ns[2] ? intArg(ns[2]) : null, true, sym); };
B.fft2 = a => fftDim(fftDim(a[0], 0, 1, false), 0, 2, false);
B.ifft2 = a => fftDim(fftDim(a[0], 0, 1, true), 0, 2, true);
const shiftF = inv => a => { const v = a[0]; if (v.r === 1 || v.c === 1){ const n = N(v), k = inv ? -Math.floor(n / 2) : Math.floor(n / 2); return B.circshift([v, num(k)]); } return B.circshift([v, rowv([inv ? -Math.floor(v.r / 2) : Math.floor(v.r / 2), inv ? -Math.floor(v.c / 2) : Math.floor(v.c / 2)])]); };
B.fftshift = shiftF(false); B.ifftshift = shiftF(true);
B.filter = (a, nout) => {
  need(a, 3); let b = arr(a[0]), ac = arr(a[1]); const x = numArg(a[2]);
  if (!ac.length || ac[0] === 0) fail('The first coefficient of A must not be zero.');
  const a0 = ac[0]; b = b.map(v => v / a0); ac = ac.map(v => v / a0);
  const n = Math.max(b.length, ac.length); while (b.length < n) b.push(0); while (ac.length < n) ac.push(0);
  const zi = a[3] && !isEmpty0(a[3]) ? arr(a[3]) : new Array(n - 1).fill(0);
  let zf = null;
  const o = alongDim(x, a[4] ? intArg(a[4]) : null, re => { const z = zi.slice(); while (z.length < n) z.push(0); const y = []; for (const xv of re){ const yv = b[0] * xv + z[0]; for (let k = 1; k < n; k++) z[k - 1] = b[k] * xv + (z[k] || 0) - ac[k] * yv; y.push(yv); } zf = z.slice(0, n - 1); return [y, null]; });
  return nout >= 2 ? [o, colv(zf || [])] : o;
};
B.conv2 = a => {
  need(a, 2); const A = numArg(a[0]), K = numArg(a[1]), shape = a[2] ? sv(a[2]) : 'full';
  const R = A.r + K.r - 1, C = A.c + K.c - 1, o = T(R, C);
  for (let j = 0; j < A.c; j++) for (let i = 0; i < A.r; i++){ const x = A.re[i + j * A.r]; if (!x) continue; for (let q = 0; q < K.c; q++) for (let p = 0; p < K.r; p++) o.re[i + p + (j + q) * R] += x * K.re[p + q * K.r]; }
  if (shape === 'full') return o;
  if (shape === 'same'){ const r0 = Math.ceil((K.r - 1) / 2), c0 = Math.ceil((K.c - 1) / 2); return index(o, [rowv(Array.from({length: A.r}, (_, i) => r0 + i + 1)), rowv(Array.from({length: A.c}, (_, j) => c0 + j + 1))]); }
  const vr = A.r - K.r + 1, vc = A.c - K.c + 1; if (vr <= 0 || vc <= 0) return T(Math.max(0, vr), Math.max(0, vc));
  return index(o, [rowv(Array.from({length: vr}, (_, i) => K.r + i)), rowv(Array.from({length: vc}, (_, j) => K.c + j))]);
};
B.isequal = a => { need(a, 2); for (let k = 1; k < a.length; k++) if (!deepEq(a[0], a[k], false)) return bool(false); return bool(true); };
B.isequaln = a => { need(a, 2); for (let k = 1; k < a.length; k++) if (!deepEq(a[0], a[k], true)) return bool(false); return bool(true); };
function deepEq(x, y, nanEq){
  if (x.k !== y.k) return false;
  if (x.k === 'num'){ if (x.r !== y.r || x.c !== y.c) return false; for (let k = 0; k < N(x); k++){ const p = x.re[k], q = y.re[k]; if (p !== q && !(nanEq && p !== p && q !== q)) return false; const pi = x.im ? x.im[k] : 0, qi = y.im ? y.im[k] : 0; if (pi !== qi && !(nanEq && pi !== pi && qi !== qi)) return false; } return true; }
  if (x.k === 'cell'){ if (x.r !== y.r || x.c !== y.c) return false; return x.v.every((v, k) => deepEq(v, y.v[k], nanEq)); }
  if (x.k === 'struct'){ if (x.r !== y.r || x.c !== y.c || x.keys.length !== y.keys.length || !x.keys.every(k => y.keys.includes(k))) return false; return x.v.every((m, i) => x.keys.every(k => deepEq(m.get(k), y.v[i].get(k), nanEq))); }
  if (x.k === 'fh') return M.fhStr(x) === M.fhStr(y);
  if (x.k === 'obj'){ const h = OBJ[x.cls]; return x.cls === y.cls && h && h.eq ? h.eq(x, y) : x === y; }
  return false;
}
M.deepEq = deepEq;
Object.assign(M, {numArg, sizeArgs, map1, ew2, slices, assemble, alongDim, arr, isStr, flagsOf, nvOpts, getOpt, ppEval, hermitePP, splineSlopes, pchipSlopes, luF, luSolve, cvec, fromC, eigVals, polyFromRoots, convC, horner, integrate, adaptQuad});
});
