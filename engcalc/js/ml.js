/* JScalc Lab: an interpreter for the MATLAB language (a large subset).
   Core: values, lexer, parser, evaluator and MATLAB-style display. No DOM, so it runs in a Web Worker
   in the page and in Node for the tests. The function library lives in ml-num.js and ml-more.js. */
(function(root, factory){
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else (root.EC = root.EC || {}).ml = M;
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';

class MError extends Error { constructor(msg, ident){ super(msg); this.name = 'MError'; this.ident = ident || ''; } }
const fail = (msg, ident) => { throw new MError(msg, ident); };

/* ======================================================================
   Values. Numeric, char and logical arrays are 2-D and column major:
   {k:'num', r, c, re: Float64Array, im: Float64Array|null, cls}
   cell: {k:'cell', r, c, v: [values]}   struct: {k:'struct', r, c, v: [Map], keys}
   function handle: {k:'fh', name} or {k:'fh', params, body, cap: Map}
   objects (sym, tf, ...): {k:'obj', cls, ...}
   rc counts the places a value is stored in; a value stored in more than one place is copied before it is changed.
   ====================================================================== */
const INT = {int8: [-128, 127], uint8: [0, 255], int16: [-32768, 32767], uint16: [0, 65535], int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295], int64: [-9223372036854775808, 9223372036854775807], uint64: [0, 18446744073709551615]};
function T(r, c, re, im, cls){ return {k: 'num', r, c, re: re || new Float64Array(r * c), im: im || null, cls: cls || 'double'}; }
const num = x => T(1, 1, Float64Array.of(x));
const cpx = (a, b) => b ? T(1, 1, Float64Array.of(a), Float64Array.of(b)) : num(a);
const bool = b => T(1, 1, Float64Array.of(b ? 1 : 0), null, 'logical');
const empty = cls => T(0, 0, null, null, cls);
function str(s){ s = String(s); const n = s.length, a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i); return T(n ? 1 : 0, n, a, null, 'char'); }
function charMat(rows){
  const r = rows.length, c = rows.reduce((m, s) => Math.max(m, s.length), 0), a = new Float64Array(r * c).fill(32);
  rows.forEach((s, i) => { for (let j = 0; j < s.length; j++) a[i + j * r] = s.charCodeAt(j); });
  return T(r, c, a, null, 'char');
}
const rowv = a => T(1, a.length, Float64Array.from(a));
const colv = a => T(a.length, 1, Float64Array.from(a));
function fromRows(rows){ const r = rows.length, c = r ? rows[0].length : 0, t = T(r, c); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) t.re[i + j * r] = rows[i][j]; return t; }
function toRows(v){ const o = []; for (let i = 0; i < v.r; i++){ const row = []; for (let j = 0; j < v.c; j++) row.push(v.re[i + j * v.r]); o.push(row); } return o; }
const bump = x => { if (x) x.rc = (x.rc | 0) + 1; return x; };
const mkcell = (r, c, v) => { const o = {k: 'cell', r, c, v: v || Array.from({length: r * c}, () => empty())}; o.v.forEach(bump); return o; };
function mkstruct(obj){ const m = new Map(); for (const [k, x] of Object.entries(obj)){ bump(x); m.set(k, x); } return {k: 'struct', r: 1, c: 1, v: [m], keys: [...m.keys()]}; }
const structArr = (r, c, keys) => ({k: 'struct', r, c, v: Array.from({length: r * c}, () => new Map(keys.map(k => [k, empty()]))), keys: keys.slice()});
const N = v => v.r * v.c;
const isnum = v => !!v && v.k === 'num';
const ischar = v => isnum(v) && v.cls === 'char';
const isscal = v => v.r === 1 && v.c === 1;
const COLON = {k: 'colon', r: 1, c: 1};
function S(v, what){ if (!v || v.k !== 'num' || !N(v)) fail(`${what || 'The argument'} must be a number.`); return v.re[0]; }
function sv(v, what){
  if (!v || v.k !== 'num') fail(`${what || 'The argument'} must be a character vector.`);
  if (v.cls !== 'char' && N(v)) fail(`${what || 'The argument'} must be a character vector.`);
  if (v.r <= 1) return String.fromCharCode.apply(null, Array.from(v.re));
  const o = []; for (let i = 0; i < v.r; i++){ let s = ''; for (let j = 0; j < v.c; j++) s += String.fromCharCode(v.re[i + j * v.r]); o.push(s); } return o.join('\n');
}
function charRows(v){ const o = []; for (let i = 0; i < v.r; i++){ let s = ''; for (let j = 0; j < v.c; j++) s += String.fromCharCode(v.re[i + j * v.r]); o.push(s); } return o; }
function narrow(v){ if (v.im){ const im = v.im; for (let i = 0; i < im.length; i++) if (im[i] !== 0) return v; v.im = null; } return v; }
function clone(v){
  switch (v.k){
    case 'num': return T(v.r, v.c, v.re.slice(), v.im ? v.im.slice() : null, v.cls);
    case 'cell': { const o = {k: 'cell', r: v.r, c: v.c, v: v.v.slice()}; o.v.forEach(bump); return o; }
    case 'struct': return {k: 'struct', r: v.r, c: v.c, v: v.v.map(m => { const n = new Map(m); n.forEach(bump); return n; }), keys: v.keys.slice()};
    default: { const o = Object.assign({}, v); o.rc = 0; return o; }
  }
}
function className(v){ return v.k === 'num' ? v.cls : v.k === 'cell' ? 'cell' : v.k === 'struct' ? 'struct' : v.k === 'fh' ? 'function_handle' : v.cls || v.k; }
function rnd(x){ return x < 0 ? -Math.round(-x) : Math.round(x); } // MATLAB rounds halves away from zero
function satur(o){
  const L = INT[o.cls]; if (!L) return o;
  const a = o.re; for (let i = 0; i < a.length; i++){ let x = a[i]; x = x !== x ? 0 : rnd(x); a[i] = x < L[0] ? L[0] : x > L[1] ? L[1] : x; }
  o.im = null; return o;
}
function fin(o){ if (o.cls !== 'double'){ if (INT[o.cls]) satur(o); else if (o.cls === 'single'){ for (let i = 0; i < o.re.length; i++) o.re[i] = Math.fround(o.re[i]); if (o.im) for (let i = 0; i < o.im.length; i++) o.im[i] = Math.fround(o.im[i]); } } return narrow(o); }
const OBJ = {}; // class name -> {bin(op,a,b,ip), un(op,a,ip), disp(v, ip), fns: {name: fn}, get(v, name), set(v, name, x), index(v, args)}

/* ======================================================================
   Complex helpers
   ====================================================================== */
const cmul = (a, b, c, d) => [a * c - b * d, a * d + b * c];
function cdiv(a, b, c, d){
  if (d === 0) return b === 0 ? [a / c, 0] : [a / c, b / c];
  if (Math.abs(c) >= Math.abs(d)){ const r = d / c, t = c + d * r; return [(a + b * r) / t, (b - a * r) / t]; }
  const r = c / d, t = c * r + d; return [(a * r + b) / t, (b * r - a) / t];
}
const cabs = (a, b) => Math.hypot(a, b);
const clog = (a, b) => [Math.log(Math.hypot(a, b)), Math.atan2(b, a)];
const cexp = (a, b) => { const e = Math.exp(a); return b === 0 ? [e, 0] : [e * Math.cos(b), e * Math.sin(b)]; };
function csqrt(a, b){
  if (b === 0) return a >= 0 ? [Math.sqrt(a), 0] : [0, Math.sqrt(-a)];
  const m = Math.hypot(a, b), r = Math.sqrt((m + Math.abs(a)) / 2);
  return a >= 0 ? [r, b / (2 * r)] : [Math.abs(b) / (2 * r), b < 0 ? -r : r];
}
function cpow(a, b, c, d){
  if (a === 0 && b === 0){ if (c === 0 && d === 0) return [1, 0]; return c > 0 ? [0, 0] : [Infinity, 0]; }
  if (d === 0 && Number.isInteger(c) && Math.abs(c) <= 64){ // exact repeated multiplication
    let rr = 1, ri = 0, br = a, bi = b, e = Math.abs(c);
    while (e){ if (e & 1) [rr, ri] = cmul(rr, ri, br, bi); [br, bi] = cmul(br, bi, br, bi); e >>= 1; }
    return c < 0 ? cdiv(1, 0, rr, ri) : [rr, ri];
  }
  const [lr, li] = clog(a, b); return cexp(c * lr - d * li, c * li + d * lr);
}

/* ======================================================================
   Element-wise operations with implicit expansion
   ====================================================================== */
function bdims(a, b){
  const r = a.r === b.r ? a.r : a.r === 1 ? b.r : b.r === 1 ? a.r : -1;
  const c = a.c === b.c ? a.c : a.c === 1 ? b.c : b.c === 1 ? a.c : -1;
  if (r < 0 || c < 0) fail(`Arrays have incompatible sizes for this operation (${a.r}×${a.c} and ${b.r}×${b.c}).`, 'MATLAB:sizeDimensionsMustMatch');
  return [r, c];
}
function each2(a, b, r, c, f){
  const n = r * c;
  if (a.r === r && a.c === c && b.r === r && b.c === c){ for (let k = 0; k < n; k++) f(k, k, k); return; }
  if (N(a) === 1 && b.r === r && b.c === c){ for (let k = 0; k < n; k++) f(0, k, k); return; }
  if (N(b) === 1 && a.r === r && a.c === c){ for (let k = 0; k < n; k++) f(k, 0, k); return; }
  const ar = a.r === 1, ac = a.c === 1, br = b.r === 1, bc = b.c === 1;
  let k = 0; for (let j = 0; j < c; j++) for (let i = 0; i < r; i++, k++) f((ar ? 0 : i) + (ac ? 0 : j * a.r), (br ? 0 : i) + (bc ? 0 : j * b.r), k);
}
function arithCls(a, b){
  const ia = INT[a.cls] ? a.cls : null, ib = INT[b.cls] ? b.cls : null;
  if (ia && ib && ia !== ib) fail('Integers can only be combined with integers of the same class, or scalar doubles.');
  return ia || ib || (a.cls === 'single' || b.cls === 'single' ? 'single' : 'double');
}
function arith(a, b, fr, fc){
  const [r, c] = bdims(a, b), o = T(r, c, null, null, arithCls(a, b)), ar = a.re, br = b.re, or = o.re;
  if (!a.im && !b.im) each2(a, b, r, c, (i, j, k) => { or[k] = fr(ar[i], br[j]); });
  else {
    const ai = a.im, bi = b.im, oi = o.im = new Float64Array(r * c);
    each2(a, b, r, c, (i, j, k) => { const z = fc(ar[i], ai ? ai[i] : 0, br[j], bi ? bi[j] : 0); or[k] = z[0]; oi[k] = z[1]; });
  }
  return fin(o);
}
function power(a, b){
  const [r, c] = bdims(a, b), o = T(r, c, null, null, arithCls(a, b)), ar = a.re, br = b.re, or = o.re;
  let cx = !!(a.im || b.im);
  if (!cx) each2(a, b, r, c, (i, j) => { if (ar[i] < 0 && !Number.isInteger(br[j])) cx = true; });
  if (!cx){ each2(a, b, r, c, (i, j, k) => { or[k] = Math.pow(ar[i], br[j]); }); return fin(o); }
  const ai = a.im, bi = b.im, oi = o.im = new Float64Array(r * c);
  each2(a, b, r, c, (i, j, k) => { const z = cpow(ar[i], ai ? ai[i] : 0, br[j], bi ? bi[j] : 0); or[k] = z[0]; oi[k] = z[1]; });
  return fin(o);
}
const CMPF = {'==': (a, b) => a === b, '~=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b};
function compare(op, a, b){
  const [r, c] = bdims(a, b), o = T(r, c, null, null, 'logical'), ar = a.re, br = b.re, or = o.re, f = CMPF[op];
  if ((op === '==' || op === '~=') && (a.im || b.im)){
    const ai = a.im, bi = b.im, eq = op === '==';
    each2(a, b, r, c, (i, j, k) => { const e = ar[i] === br[j] && (ai ? ai[i] : 0) === (bi ? bi[j] : 0); or[k] = (eq ? e : !e) ? 1 : 0; });
  } else each2(a, b, r, c, (i, j, k) => { or[k] = f(ar[i], br[j]) ? 1 : 0; });
  return o;
}
function logic(op, a, b){
  const [r, c] = bdims(a, b), o = T(r, c, null, null, 'logical'), ar = a.re, br = b.re, or = o.re, and = op === '&';
  each2(a, b, r, c, (i, j, k) => { const x = ar[i], y = br[j]; if (x !== x || y !== y) fail('NaN values cannot be converted to logicals.'); or[k] = (and ? (x !== 0 && y !== 0) : (x !== 0 || y !== 0)) ? 1 : 0; });
  return o;
}
function objFor(a, b){ const x = a && a.k === 'obj' ? a : b && b.k === 'obj' ? b : null; return x ? OBJ[x.cls] : null; }
const ADD = [(x, y) => x + y, (a, b, c, d) => [a + c, b + d]], SUB = [(x, y) => x - y, (a, b, c, d) => [a - c, b - d]];
const MUL = [(x, y) => x * y, cmul], DIV = [(x, y) => x / y, cdiv];
function binop(op, a, b, ip){
  if (a.k !== 'num' || b.k !== 'num'){
    const h = objFor(a, b); if (h && h.bin) return h.bin(op, a, b, ip);
    if (a.k === 'cell' || b.k === 'cell') fail(`Operator '${op}' is not supported for operands of type 'cell'. Use {} to get the contents.`);
    fail(`Operator '${op}' is not supported for operands of type '${className(a)}' and '${className(b)}'.`);
  }
  // scalar fast path
  if (a.r === 1 && a.c === 1 && b.r === 1 && b.c === 1 && !a.im && !b.im && a.cls === 'double' && b.cls === 'double'){
    const x = a.re[0], y = b.re[0];
    switch (op){
      case '+': return num(x + y); case '-': return num(x - y); case '*': case '.*': return num(x * y);
      case '/': case './': return num(x / y); case '\\': case '.\\': return num(y / x);
      case '==': return bool(x === y); case '~=': return bool(x !== y); case '<': return bool(x < y); case '<=': return bool(x <= y); case '>': return bool(x > y); case '>=': return bool(x >= y);
      case '^': case '.^': if (x >= 0 || Number.isInteger(y)) return num(Math.pow(x, y)); break;
    }
  }
  switch (op){
    case '+': return arith(a, b, ADD[0], ADD[1]);
    case '-': return arith(a, b, SUB[0], SUB[1]);
    case '.*': return arith(a, b, MUL[0], MUL[1]);
    case './': return arith(a, b, DIV[0], DIV[1]);
    case '.\\': return arith(b, a, DIV[0], DIV[1]);
    case '.^': return power(a, b);
    case '*': return mtimes(a, b);
    case '/': return N(b) === 1 ? arith(a, b, DIV[0], DIV[1]) : transpose(mldiv(transpose(b), transpose(a)));
    case '\\': return mldiv(a, b);
    case '^': return mpower(a, b, ip);
    case '==': case '~=': case '<': case '<=': case '>': case '>=': return compare(op, a, b);
    case '&': case '|': return logic(op, a, b);
  }
  fail(`Unknown operator '${op}'.`);
}
function mtimes(a, b){
  if (N(a) === 1 || N(b) === 1) return arith(a, b, MUL[0], MUL[1]);
  if (a.c !== b.r) fail(`Incorrect dimensions for matrix multiplication: ${a.r}×${a.c} times ${b.r}×${b.c}. Check that the number of columns in the first matrix matches the number of rows in the second matrix. To operate on each element of the matrix individually, use TIMES (.*).`);
  const r = a.r, c = b.c, K = a.c, o = T(r, c, null, null, arithCls(a, b)), ar = a.re, br = b.re, or = o.re;
  if (!a.im && !b.im){
    for (let j = 0; j < c; j++) for (let k = 0; k < K; k++){ const x = br[k + j * K]; if (x === 0) continue; const ao = k * r, oo = j * r; for (let i = 0; i < r; i++) or[i + oo] += ar[i + ao] * x; }
    // keep NaN/Inf semantics when skipped zero meets Inf: recompute those columns plainly
    if (hasNonFinite(ar)) for (let j = 0; j < c; j++) for (let i = 0; i < r; i++){ let s = 0; for (let k = 0; k < K; k++) s += ar[i + k * r] * br[k + j * K]; or[i + j * r] = s; }
  } else {
    const ai = a.im, bi = b.im, oi = o.im = new Float64Array(r * c);
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++){ let sr = 0, si = 0; for (let k = 0; k < K; k++){ const p = ar[i + k * r], q = ai ? ai[i + k * r] : 0, u = br[k + j * K], w = bi ? bi[k + j * K] : 0; sr += p * u - q * w; si += p * w + q * u; } or[i + j * r] = sr; oi[i + j * r] = si; }
  }
  return fin(o);
}
const hasNonFinite = a => { for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) return true; return false; };
function mldiv(a, b){
  if (N(a) === 1) return arith(b, a, DIV[0], DIV[1]);
  if (a.r !== b.r) fail(`Matrix dimensions must agree: ${a.r}×${a.c} \\ ${b.r}×${b.c}.`);
  if (!M.la) fail('Linear algebra library not loaded');
  return M.la.mldivide(a, b);
}
function mpower(a, b, ip){
  if (N(a) === 1 && N(b) === 1) return power(a, b);
  if (N(b) === 1 && a.r === a.c && !b.im){
    const p = b.re[0];
    if (Number.isInteger(p)){
      let base = p < 0 ? M.la.inv(a) : a, e = Math.abs(p), res = M.la.eye(a.r);
      while (e){ if (e & 1) res = mtimes(res, base); e = Math.floor(e / 2); if (e) base = mtimes(base, base); }
      return res;
    }
    return M.la.funm(a, z => cpow(z[0], z[1], p, 0));
  }
  if (N(a) === 1 && b.r === b.c){ const l = M.la.log1(a); return M.la.expm(binop('*', l, b)); }
  fail('Incorrect dimensions for raising a matrix to a power. Check that the matrix is square and the power is a scalar. To operate on each element of the matrix individually, use POWER (.^) for elementwise power.');
}
function unop(op, a, ip){
  if (a.k !== 'num'){ const h = objFor(a); if (h && h.un) return h.un(op, a, ip); fail(`Operator '${op}' is not supported for operands of type '${className(a)}'.`); }
  if (op === '-'){ const o = T(a.r, a.c, a.re.map(x => -x), a.im ? a.im.map(x => -x) : null, a.cls === 'char' || a.cls === 'logical' ? 'double' : a.cls); return fin(o); }
  if (op === '+') return a.cls === 'char' || a.cls === 'logical' ? T(a.r, a.c, a.re.slice(), null) : a;
  // not
  const o = T(a.r, a.c, null, null, 'logical');
  for (let i = 0; i < a.re.length; i++){ const x = a.re[i]; if (x !== x) fail('NaN values cannot be converted to logicals.'); o.re[i] = x === 0 && (!a.im || a.im[i] === 0) ? 1 : 0; }
  return o;
}
function transpose(v, conj){
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.un) return h.un(conj ? "'" : ".'", v); fail('Transpose is not supported for this type.'); }
  const r = v.r, c = v.c;
  if (v.k === 'num'){
    const o = T(c, r, null, null, v.cls);
    if (r === 1 || c === 1){ o.re.set(v.re); if (v.im){ o.im = v.im.slice(); if (conj) for (let i = 0; i < o.im.length; i++) o.im[i] = -o.im[i]; } return o; }
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) o.re[j + i * c] = v.re[i + j * r];
    if (v.im){ o.im = new Float64Array(r * c); const s = conj ? -1 : 1; for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) o.im[j + i * c] = s * v.im[i + j * r]; }
    return o;
  }
  if (v.k === 'cell' || v.k === 'struct'){
    const nv = new Array(r * c); for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) nv[j + i * c] = v.v[i + j * r];
    if (v.k === 'cell') return mkcell(c, r, nv);
    return {k: 'struct', r: c, c: r, v: nv.map(m => { const n = new Map(m); n.forEach(bump); return n; }), keys: v.keys.slice()};
  }
  fail(`Transpose on this type is not defined.`);
}
function range(a, s, b){
  if (!N(a) || !N(b) || (s && !N(s))) return T(1, 0);
  const x0 = S(a), st = s ? S(s) : 1, x1 = S(b), chr = a.cls === 'char' && b.cls === 'char';
  if (st === 0 || (st > 0 && x0 > x1) || (st < 0 && x0 < x1) || x0 !== x0 || x1 !== x1 || st !== st) return T(1, 0, null, null, chr ? 'char' : 'double');
  const q = (x1 - x0) / st, n = Math.floor(q + Math.max(1e-10, Math.abs(q) * 1e-14)) + 1;
  if (!isFinite(n) || n > 2e8) fail('Maximum variable size allowed by the program is exceeded.');
  const o = T(1, n, null, null, chr ? 'char' : 'double');
  for (let k = 0; k < n; k++) o.re[k] = x0 + k * st;
  if (n > 1 && Math.abs(o.re[n - 1] - x1) < Math.abs(st) * 1e-10) o.re[n - 1] = x1;
  return o;
}

/* ======================================================================
   Indexing
   ====================================================================== */
function idxOf(a, n, pos){
  if (a === COLON){ const ix = new Int32Array(n); for (let i = 0; i < n; i++) ix[i] = i; return ix; }
  if (a.k !== 'num') fail(`Unable to use a value of type ${className(a)} as an index.`);
  const m = N(a), re = a.re;
  if (a.cls === 'logical'){ let cnt = 0; for (let i = 0; i < m; i++) if (re[i]) cnt++; const ix = new Int32Array(cnt); let k = 0; for (let i = 0; i < m; i++) if (re[i]) ix[k++] = i; return ix; }
  const ix = new Int32Array(m);
  for (let i = 0; i < m; i++){ const x = re[i]; if (!(x >= 1) || x !== Math.floor(x)) fail(`Index in position ${pos || 1} is invalid. Array indices must be positive integers or logical values.`, 'MATLAB:badsubscript'); ix[i] = x - 1; }
  return ix;
}
function gather(v, ix, r, c){
  const n = ix.length;
  if (v.k === 'num'){ const o = T(r, c, null, null, v.cls); for (let k = 0; k < n; k++) o.re[k] = v.re[ix[k]]; if (v.im){ o.im = new Float64Array(n); for (let k = 0; k < n; k++) o.im[k] = v.im[ix[k]]; narrow(o); } return o; }
  if (v.k === 'cell') return mkcell(r, c, Array.from(ix, k => v.v[k]));
  if (v.k === 'struct') return {k: 'struct', r, c, v: Array.from(ix, k => { const m = new Map(v.v[k]); m.forEach(bump); return m; }), keys: v.keys.slice()};
  fail('Indexing is not supported for this type.');
}
function index(v, args){
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.index) return h.index(v, args); fail(`Indexing is not supported for ${v.cls} objects.`); }
  if (v.k === 'fh') fail('Function handles cannot be indexed.');
  const na = args.length;
  if (na === 0) return v;
  if (na === 1){
    const a = args[0], n = N(v), ix = idxOf(a, n);
    for (let k = 0; k < ix.length; k++) if (ix[k] >= n) fail(`Index exceeds the number of array elements. Index must not exceed ${n}.`, 'MATLAB:index:exceed');
    let r, c;
    if (a === COLON){ r = n; c = 1; }
    else if (a.cls === 'logical'){ if (v.r === 1 && a.r === 1){ r = 1; c = ix.length; } else { r = ix.length; c = 1; } }
    else if (n !== 1 && (v.r === 1 || v.c === 1) && (a.r === 1 || a.c === 1)){ if (v.r === 1){ r = 1; c = ix.length; } else { r = ix.length; c = 1; } }
    else { r = a.r; c = a.c; }
    return gather(v, ix, r, c);
  }
  for (let k = 2; k < na; k++){ const e = idxOf(args[k], 1, k + 1); for (const x of e) if (x !== 0) fail(`Index in position ${k + 1} exceeds array bounds. Index must not exceed 1.`); }
  const ri = idxOf(args[0], v.r, 1), ci = idxOf(args[1], v.c, 2);
  for (const x of ri) if (x >= v.r) fail(`Index in position 1 exceeds array bounds. Index must not exceed ${v.r}.`, 'MATLAB:index:exceed');
  for (const x of ci) if (x >= v.c) fail(`Index in position 2 exceeds array bounds. Index must not exceed ${v.c}.`, 'MATLAB:index:exceed');
  const m = ri.length, ix = new Int32Array(m * ci.length);
  for (let j = 0; j < ci.length; j++) for (let i = 0; i < m; i++) ix[i + j * m] = ri[i] + ci[j] * v.r;
  return gather(v, ix, m, ci.length);
}
function fillOf(v){ return v.k === 'cell' ? () => empty() : null; }
function resize(v, r, c){
  if (v.r === r && v.c === c) return v;
  const n = r * c, linear = r === v.r || (v.c <= 1 && c === 1) || N(v) === 0;
  if (v.k === 'num'){
    if (linear){
      const old = N(v);
      if (!v._b || v._b.length < n || v._b.buffer !== v.re.buffer){ const nb = new Float64Array(Math.max(n, Math.ceil(old * 1.5) + 8)); nb.set(v.re.subarray(0, old)); if (v.cls === 'char') nb.fill(0, old); v._b = nb; }
      v.re = v._b.subarray(0, n);
      if (v.im){ const ni = new Float64Array(n); ni.set(v.im.subarray(0, old)); v.im = ni; }
      v.r = r; v.c = c; return v;
    }
    const re = new Float64Array(n), im = v.im ? new Float64Array(n) : null;
    for (let j = 0; j < v.c; j++) for (let i = 0; i < v.r; i++){ re[i + j * r] = v.re[i + j * v.r]; if (im) im[i + j * r] = v.im[i + j * v.r]; }
    v.re = re; v.im = im; v._b = null; v.r = r; v.c = c; return v;
  }
  const mk = v.k === 'cell' ? () => bump(empty()) : () => new Map(v.keys.map(k => [k, bump(empty())]));
  const nv = new Array(n);
  if (linear){ for (let k = 0; k < n; k++) nv[k] = k < N(v) ? v.v[k] : mk(); }
  else { for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) nv[i + j * r] = i < v.r && j < v.c ? v.v[i + j * v.r] : mk(); }
  v.v = nv; v.r = r; v.c = c; return v;
}
function deleteElems(v, args){
  const keepIdx = (n, del) => { const d = new Uint8Array(n); for (const k of del) d[k] = 1; const o = []; for (let k = 0; k < n; k++) if (!d[k]) o.push(k); return o; };
  if (args.length === 1){
    const n = N(v), ix = idxOf(args[0], n); for (const k of ix) if (k >= n) fail(`Index exceeds the number of array elements. Index must not exceed ${n}.`);
    if (args[0] === COLON) return v.k === 'cell' ? mkcell(0, 0, []) : v.k === 'struct' ? structArr(0, 0, v.keys) : T(0, 0, null, null, v.cls);
    const keep = keepIdx(n, ix);
    if (!ix.length) return v;
    return gather(v, Int32Array.from(keep), v.c === 1 && v.r !== 1 ? keep.length : 1, v.c === 1 && v.r !== 1 ? 1 : keep.length);
  }
  const allR = args[0] === COLON || (idxOf(args[0], v.r).length === v.r && new Set(idxOf(args[0], v.r)).size === v.r);
  const allC = args[1] === COLON || (idxOf(args[1], v.c).length === v.c && new Set(idxOf(args[1], v.c)).size === v.c);
  if (allR){ const keep = keepIdx(v.c, idxOf(args[1], v.c)); return index(v, [COLON, rowv(keep.map(k => k + 1))]); }
  if (allC){ const keep = keepIdx(v.r, idxOf(args[0], v.r)); return index(v, [rowv(keep.map(k => k + 1)), COLON]); }
  fail('A null assignment can have only one non-colon index.');
}
const isDel = x => x && x.k === 'num' && x.r === 0 && x.c === 0 && !x.keepEmpty;
function convertFor(v, rhs){ // make v able to hold rhs elements in () assignment; returns v (maybe new)
  if (v.k === 'num' && rhs.k === 'num'){
    if (v.cls === rhs.cls) return v;
    if (INT[v.cls]) return v;
    if (INT[rhs.cls]) { const o = clone(v); o.cls = rhs.cls; return satur(o); }
    if (v.cls === 'char' || v.cls === 'logical' || (v.cls === 'single' && rhs.cls === 'double')){ if (N(v) === 0 && v.cls !== 'char') { const o = clone(v); o.cls = rhs.cls === 'char' && N(v) ? 'double' : rhs.cls; return o; } const o = clone(v); o.cls = rhs.cls === 'single' ? 'single' : 'double'; if (N(v) === 0) o.cls = rhs.cls; return o; }
    if (v.cls === 'double' && (rhs.cls === 'char' || rhs.cls === 'logical')){ if (N(v) === 0){ const o = clone(v); o.cls = rhs.cls; return o; } return v; }
    return v;
  }
  if (v.k === rhs.k) return v;
  if (v.k === 'num' && N(v) === 0){
    if (rhs.k === 'cell') return mkcell(v.r, v.c, []);
    if (rhs.k === 'struct') return structArr(0, 0, rhs.keys);
    if (rhs.k === 'obj' || rhs.k === 'fh') return null;
  }
  if (v.k === 'cell') fail(`Conversion to cell from ${className(rhs)} is not possible.`);
  if (v.k === 'struct') fail(`Conversion to struct from ${className(rhs)} is not possible.`);
  fail(`Conversion to ${className(v)} from ${className(rhs)} is not possible.`);
}
function assignIndex(v, args, rhs){
  if (rhs.k === 'obj' || rhs.k === 'fh'){
    if (v === undefined || (v.k === 'num' && N(v) === 0) || v.k === rhs.k){ const h = rhs.k === 'obj' && OBJ[rhs.cls]; if (h && h.assign) return h.assign(v, args, rhs); if (args.every(a => a !== COLON && N(a) === 1 && a.re[0] === 1)) return rhs; }
    fail(`Unable to perform assignment with a value of type ${className(rhs)} at an index.`);
  }
  if (v === undefined) v = rhs.k === 'cell' ? mkcell(0, 0, []) : rhs.k === 'struct' ? structArr(0, 0, rhs.keys) : T(0, 0, null, null, rhs.k === 'num' ? rhs.cls : 'double');
  if (isDel(rhs) && v.k !== 'obj') return deleteElems(v, args);
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.assign) return h.assign(v, args, rhs); fail('Indexed assignment is not supported for this type.'); }
  v = convertFor(v, rhs);
  if (v.k === 'struct' && rhs.k === 'struct') for (const k of rhs.keys) if (!v.keys.includes(k)){ v.keys.push(k); v.v.forEach(m => m.set(k, bump(empty()))); }
  const rn = N(rhs);
  let ix;
  if (args.length === 1){
    const a = args[0];
    if (a === COLON && N(v) === 0 && rn){ resize(v, rhs.r, rhs.c); ix = idxOf(COLON, rn); }
    else ix = idxOf(a, N(v));
    if (rn !== 1 && rn !== ix.length) fail(`Unable to perform assignment because the left and right sides contain a different number of elements (${ix.length} and ${rn}).`);
    let mx = -1; for (const k of ix) if (k > mx) mx = k;
    if (mx >= N(v)){
      if ((v.r === 0 && v.c === 0) || v.r === 1) resize(v, 1, mx + 1);
      else if (v.c === 1) resize(v, mx + 1, 1);
      else fail('Attempt to grow array along ambiguous dimension.');
    }
  } else {
    for (let k = 2; k < args.length; k++){ const e = idxOf(args[k], 1, k + 1); for (const x of e) if (x !== 0) fail('Only 2-D arrays are supported here.'); }
    const ri = args[0] === COLON && v.r === 0 ? idxOf(COLON, rn === 1 ? 1 : rhs.r) : idxOf(args[0], v.r, 1);
    const ci = args[1] === COLON && v.c === 0 ? idxOf(COLON, rn === 1 ? 1 : rhs.c) : idxOf(args[1], v.c, 2);
    if (rn !== 1 && rn !== ri.length * ci.length) fail(`Unable to perform assignment because the size of the left side is ${ri.length}×${ci.length} and the size of the right side is ${rhs.r}×${rhs.c}.`);
    let mr = v.r, mc = v.c; for (const x of ri) if (x + 1 > mr) mr = x + 1; for (const x of ci) if (x + 1 > mc) mc = x + 1;
    resize(v, mr, mc);
    ix = new Int32Array(ri.length * ci.length);
    for (let j = 0; j < ci.length; j++) for (let i = 0; i < ri.length; i++) ix[i + j * ri.length] = ri[i] + ci[j] * v.r;
  }
  if (v.k === 'num'){
    if (rhs.im && !v.im) v.im = new Float64Array(N(v));
    const vr = v.re, vi = v.im, sr = rhs.re, si = rhs.im, one = rn === 1;
    for (let k = 0; k < ix.length; k++){ const s = one ? 0 : k; vr[ix[k]] = sr[s]; if (vi) vi[ix[k]] = si ? si[s] : 0; }
    if (INT[v.cls]) satur(v);
    if (vi) narrow(v);
  } else if (v.k === 'cell'){
    if (rhs.k !== 'cell') fail(`Conversion to cell from ${className(rhs)} is not possible.`);
    for (let k = 0; k < ix.length; k++) v.v[ix[k]] = bump(rhs.v[rn === 1 ? 0 : k]);
  } else {
    for (let k = 0; k < ix.length; k++){ const m = new Map(); for (const key of v.keys){ const x = rhs.v[rn === 1 ? 0 : k].get(key); m.set(key, bump(x === undefined ? empty() : x)); } v.v[ix[k]] = m; }
  }
  return v;
}
function braceRead(v, args){
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.brace) return h.brace(v, args); }
  if (v.k !== 'cell') fail(`Brace indexing is not supported for variables of type '${className(v)}'.`);
  const sub = index(v, args); return sub.v.slice();
}
function braceAssign(v, args, x){
  if (v === undefined || (v.k === 'num' && N(v) === 0)) v = mkcell(0, 0, []);
  if (v.k !== 'cell') fail(`Unable to perform assignment because brace indexing is not supported for variables of type '${className(v)}'.`);
  const wrap = mkcell(1, 1, [x]);
  const cnt = args.length === 1 ? (args[0] === COLON ? N(v) : idxOf(args[0], N(v)).length) : args.reduce((p, a, k) => p * (a === COLON ? (k === 0 ? v.r : k === 1 ? v.c : 1) : idxOf(a, 1e15).length), 1);
  if (cnt !== 1 && !(cnt === 0)) { if (cnt > 1) fail('Unable to perform assignment: the brace index refers to more than one element. Use parentheses () with a cell on the right side.'); }
  return assignIndex(v, args, wrap);
}
function getField(v, name){
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.get) return [h.get(v, name)]; fail(`Unrecognized property '${name}' for class '${v.cls}'.`); }
  if (v.k !== 'struct') fail(`Dot indexing is not supported for variables of type '${className(v)}'.`);
  if (!v.keys.includes(name)) fail(`Unrecognized field name "${name}".`, 'MATLAB:nonExistentField');
  return v.v.map(m => m.get(name));
}
function setField(v, name, x){
  if (!v.keys.includes(name)){ v.keys.push(name); v.v.forEach(m => m.set(name, bump(empty()))); }
  const m = v.v[0], old = m.get(name); if (old !== x){ bump(x); m.set(name, x); }
  return v;
}

/* ======================================================================
   Concatenation
   ====================================================================== */
function cat(vals, horiz){
  vals = vals.filter(v => !(v.k === 'num' && v.r === 0 && v.c === 0) && !(v.k === 'cell' && N(v) === 0 && vals.some(w => w.k !== 'cell' || N(w))));
  if (!vals.length) return T(0, 0);
  if (vals.length === 1) return vals[0];
  if (vals.some(v => v.k === 'obj')){ const h = OBJ[vals.find(v => v.k === 'obj').cls]; if (h && h.cat) return h.cat(vals, horiz); fail('Concatenation is not supported for this type.'); }
  if (vals.some(v => v.k === 'fh')) fail('Nonscalar arrays of function handles are not allowed; use cell arrays instead.');
  const anyCell = vals.some(v => v.k === 'cell'), anyStruct = vals.some(v => v.k === 'struct');
  if (anyCell) vals = vals.map(v => v.k === 'cell' ? v : mkcell(1, 1, [v]));
  else if (anyStruct && vals.some(v => v.k !== 'struct')) fail('Concatenation of a struct with a value of another type is not possible.');
  const dimOK = horiz ? vals.every(v => v.r === vals[0].r) : vals.every(v => v.c === vals[0].c);
  if (!dimOK) fail('Dimensions of arrays being concatenated are not consistent.', 'MATLAB:catenate:dimensionMismatch');
  const r = horiz ? vals[0].r : vals.reduce((s, v) => s + v.r, 0), c = horiz ? vals.reduce((s, v) => s + v.c, 0) : vals[0].c;
  if (vals[0].k === 'num'){
    let cls = 'double'; const cl = vals.map(v => v.cls);
    const ints = cl.filter(x => INT[x]);
    if (ints.length) cls = ints[0]; else if (cl.includes('char')) cls = 'char'; else if (cl.includes('single')) cls = 'single'; else if (cl.every(x => x === 'logical')) cls = 'logical';
    const o = T(r, c, null, null, cls), cx = vals.some(v => v.im); if (cx) o.im = new Float64Array(r * c);
    let off = 0;
    for (const v of vals){
      if (horiz){ o.re.set(v.re.subarray(0, N(v)), off * r); if (v.im) o.im.set(v.im, off * r); off += v.c; }
      else { for (let j = 0; j < c; j++) for (let i = 0; i < v.r; i++){ o.re[off + i + j * r] = v.re[i + j * v.r]; if (v.im) o.im[off + i + j * r] = v.im[i + j * v.r]; } off += v.r; }
    }
    return fin(o);
  }
  const nv = new Array(r * c); let off = 0;
  for (const v of vals){
    if (horiz){ for (let k = 0; k < N(v); k++) nv[off * r + k] = v.v[k]; off += v.c; }
    else { for (let j = 0; j < c; j++) for (let i = 0; i < v.r; i++) nv[off + i + j * r] = v.v[i + j * v.r]; off += v.r; }
  }
  if (vals[0].k === 'cell') return mkcell(r, c, nv);
  const keys = vals[0].keys.slice(); if (!vals.every(v => v.keys.length === keys.length && keys.every(k => v.keys.includes(k)))) fail('Concatenation of structures requires the same field names.');
  return {k: 'struct', r, c, v: nv.map(m => { const n = new Map(keys.map(k => [k, m.get(k)])); n.forEach(bump); return n; }), keys};
}

/* ======================================================================
   Lexer
   ====================================================================== */
const KW = new Set(['if', 'elseif', 'else', 'end', 'for', 'parfor', 'while', 'switch', 'case', 'otherwise', 'try', 'catch', 'function', 'return', 'break', 'continue', 'global', 'persistent', 'endif', 'endfor', 'endwhile', 'endfunction', 'endswitch', 'end_try_catch', 'do', 'until']);
const ENDS = new Set(['end', 'endif', 'endfor', 'endwhile', 'endfunction', 'endswitch', 'end_try_catch']);
const OPS = ['.^', '.*', './', '.\\', ".'", '==', '~=', '!=', '<=', '>=', '&&', '||', '+', '-', '*', '/', '\\', '^', "'", '<', '>', '&', '|', '~', '!', '=', ':', ',', ';', '(', ')', '[', ']', '{', '}', '.', '@'];
function lex(src){
  src = String(src).replace(/\r\n?/g, '\n');
  const toks = [], stack = [], n = src.length;
  let i = 0, line = 1, start = true, space = false;
  const top = () => stack[stack.length - 1];
  const inMat = () => top() === '[' || top() === '{';
  const last = () => toks[toks.length - 1];
  const push = (t, v, x) => { const tk = {t, v, line, sp: space}; if (x) Object.assign(tk, x); toks.push(tk); space = false; start = false; return tk; };
  const valEnd = tk => !!tk && (tk.t === 'num' || tk.t === 'str' || tk.t === 'id' || (tk.t === 'op' && (tk.v === ')' || tk.v === ']' || tk.v === '}' || tk.v === "'" || tk.v === ".'")) || (tk.t === 'kw' && tk.v === 'end' && tk.inIdx));
  const isId0 = ch => /[A-Za-z_]/.test(ch), isIdc = ch => /[A-Za-z0-9_]/.test(ch);
  function maybeComma(){
    const p = last(); if (!valEnd(p)) return;
    const c = src[i], c2 = src[i + 1];
    if (c === undefined || ',;]}\n%#'.includes(c)) return;
    let val = false;
    if (c === '+' || c === '-') val = !(c2 === ' ' || c2 === '\t' || c2 === '=' || c2 === '\n') && !(c2 === c);
    else if (c === "'" || c === '"' || c === '(' || c === '[' || c === '{' || c === '@') val = true;
    else if ((c === '~' || c === '!') && c2 !== '=') val = true;
    else if (/[A-Za-z0-9_]/.test(c) || (c === '.' && /\d/.test(c2))) val = true;
    if (val) toks.push({t: 'op', v: ',', line, sp: true});
  }
  function command(name){ // command syntax: name word word ...
    const args = []; let cur = '', q = false, any = false;
    while (i < n){
      const ch = src[i];
      if (q){ if (ch === "'"){ if (src[i + 1] === "'"){ cur += "'"; i += 2; continue; } q = false; i++; continue; } if (ch === '\n') break; cur += ch; i++; continue; }
      if (ch === "'"){ q = true; any = true; i++; continue; }
      if (ch === '\n' || ch === ';' || ch === ',' || ch === '%' || ch === '#') break;
      if (ch === ' ' || ch === '\t'){ if (any){ args.push(cur); cur = ''; any = false; } i++; continue; }
      cur += ch; any = true; i++;
    }
    if (any) args.push(cur);
    push('cmd', name, {args});
  }
  while (i < n){
    const ch = src[i];
    if (ch === ' ' || ch === '\t'){ while (i < n && (src[i] === ' ' || src[i] === '\t')) i++; space = true; if (inMat()) maybeComma(); continue; }
    if (ch === '.' && src.startsWith('...', i)){ while (i < n && src[i] !== '\n') i++; i++; line++; space = true; if (inMat()) maybeComma(); continue; }
    if (ch === '%' || ch === '#'){
      // block comment: %{ alone on its line
      const ls = src.lastIndexOf('\n', i - 1) + 1, le = src.indexOf('\n', i), whole = src.slice(ls, le < 0 ? n : le).trim();
      if ((whole === '%{' || whole === '#{') && src.slice(ls, i).trim() === ''){
        let depth = 0, p = ls;
        for (;;){ const e = src.indexOf('\n', p), l = src.slice(p, e < 0 ? n : e).trim(); if (l === '%{' || l === '#{') depth++; else if (l === '%}' || l === '#}') depth--; if (e < 0){ p = n; break; } line++; p = e + 1; if (!depth) break; }
        i = p; continue;
      }
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '\n'){
      i++;
      if (inMat()){ const p = last(); if (p && !(p.t === 'op' && (p.v === ';' || p.v === '[' || p.v === '{' || p.v === ','))) toks.push({t: 'op', v: ';', line}); }
      else if (!stack.length){ const p = last(); if (!(p && p.t === 'sep' && p.v === '\n')) toks.push({t: 'sep', v: '\n', line}); start = true; }
      line++; space = false; continue;
    }
    // numbers
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1]))){
      let m = /^0[xX][0-9a-fA-F]+/.exec(src.slice(i, i + 40));
      let val;
      if (m) { val = parseInt(m[0], 16); i += m[0].length; }
      else { m = /^(\d+(?:\.(?![*\/\\^'])\d*)?|\.\d+)([eEdD][+-]?\d+)?/.exec(src.slice(i, i + 400)); val = parseFloat(m[0].replace(/[dD]/, 'e')); i += m[0].length; }
      let im = false; if ((src[i] === 'i' || src[i] === 'j') && !isIdc(src[i + 1] || '')){ im = true; i++; }
      push('num', val, {im}); continue;
    }
    if (isId0(ch)){
      let j = i + 1; while (j < n && isIdc(src[j])) j++;
      const w = src.slice(i, j);
      if (KW.has(w)){
        i = j; const tk = push('kw', w, {inIdx: stack.length > 0});
        if (w === 'else' || w === 'try' || w === 'otherwise' || w === 'do') start = true;
        continue;
      }
      // command syntax: identifier, spaces, then a word (not an operator), at the start of a statement
      if (start && !stack.length && (src[j] === ' ' || src[j] === '\t')){
        let k = j; while (src[k] === ' ' || src[k] === '\t') k++;
        const c = src[k], c2 = src[k + 1];
        const word = /[A-Za-z0-9_]/.test(c || '') || (c === "'" ) || (c === '-' && /[A-Za-z]/.test(c2 || ''));
        if (word){
          // not "x = ..." or "x == ..." and not "a b = ..." style
          let e = k; while (e < n && /[A-Za-z0-9_.]/.test(src[e])) e++; let f = e; while (src[f] === ' ' || src[f] === '\t') f++;
          const nextIsOp = src[f] === '=' && src[f + 1] !== '=';
          const num0 = /\d/.test(c);
          const okWord = !(num0 && /[+\-*/^]/.test(src[f] || ''));
          if (!nextIsOp && okWord && c !== '(' ){ i = k; command(w); continue; }
        }
      }
      i = j; push('id', w); continue;
    }
    if (ch === '"' || (ch === "'" && !valEnd(last()))){
      const q = ch; let s = ''; i++;
      for (;;){
        if (i >= n || src[i] === '\n') fail(`Parse error at line ${line}: the character vector or string is not terminated.`);
        if (src[i] === q){ if (src[i + 1] === q){ s += q; i += 2; continue; } i++; break; }
        s += src[i++];
      }
      push('str', s, {dq: q === '"'}); continue;
    }
    let op = null; for (const o of OPS) if (src.startsWith(o, i)){ op = o; break; }
    if (!op) fail(`Parse error at line ${line}: the character '${ch}' is not valid here.`);
    if (op === ".'" && !valEnd(last())) op = '.';
    if (op === '!=') op = '~=';
    if (op === '!') op = '~';
    i += op.length;
    if ((op === ',' || op === ';') && !stack.length){ toks.push({t: 'sep', v: op, line}); start = true; space = false; continue; }
    if (op === '(' || op === '[' || op === '{') stack.push(op);
    if (op === ')' || op === ']' || op === '}'){ const want = op === ')' ? '(' : op === ']' ? '[' : '{'; if (top() !== want) fail(`Parse error at line ${line}: unbalanced '${op}'.`); stack.pop(); }
    push('op', op);
  }
  if (stack.length) fail(`Parse error: a '${top()}' is never closed.`);
  toks.push({t: 'eof', v: '', line});
  return toks;
}

/* ======================================================================
   Parser -> AST
   ====================================================================== */
function parse(src){ return new Parser(lex(src)).program(); }
class Parser {
  constructor(t){ this.t = t; this.i = 0; this.idx = 0; }
  peek(o = 0){ return this.t[Math.min(this.i + o, this.t.length - 1)]; }
  next(){ return this.t[this.i++]; }
  is(t, v){ const k = this.peek(); return k.t === t && (v === undefined || k.v === v); }
  isOp(v){ return this.is('op', v); }
  eat(t, v){ return this.is(t, v) ? this.next() : null; }
  err(m){ const k = this.peek(); fail(`Parse error at line ${k.line}: ${m}${k.t === 'eof' ? ' (reached the end of the code)' : ` near '${k.t === 'sep' && k.v === '\n' ? 'end of line' : k.t === 'str' ? "'" + k.v + "'" : k.v}'`}.`); }
  expect(t, v, what){ if (!this.is(t, v)) this.err(`expected ${what || (v !== undefined ? `'${v}'` : t)}`); return this.next(); }
  program(){ const funcs = new Map(), body = this.block(null, funcs); if (!this.is('eof')) this.err('unexpected token'); return {body, funcs}; }
  block(terms, funcs){
    const out = [];
    for (;;){
      while (this.is('sep')) this.next();
      const k = this.peek();
      if (k.t === 'eof'){ if (terms && !terms.has('function')) this.err(`'end' is missing`); break; }
      if (k.t === 'kw' && terms && terms.has(k.v)) break;
      if (k.t === 'kw' && k.v === 'function'){ const f = this.func(funcs); funcs.set(f.name, f); continue; }
      out.push(this.stmt(funcs));
    }
    return out;
  }
  stmt(funcs){
    const k = this.peek(); let s;
    if (k.t === 'cmd'){ this.next(); s = {t: 'cmd', name: k.v, args: k.args}; }
    else if (k.t === 'kw'){
      switch (k.v){
        case 'if': s = this.ifs(funcs); break;
        case 'for': case 'parfor': s = this.fors(funcs); break;
        case 'while': { this.next(); const cond = this.expr(); const body = this.block(new Set(['end', 'endwhile']), funcs); this.next(); s = {t: 'while', cond, body}; break; }
        case 'do': { this.next(); const body = this.block(new Set(['until']), funcs); this.next(); s = {t: 'do', body, cond: this.expr()}; break; }
        case 'switch': s = this.switchs(funcs); break;
        case 'try': s = this.trys(funcs); break;
        case 'break': case 'continue': case 'return': this.next(); s = {t: k.v}; break;
        case 'global': case 'persistent': { this.next(); const names = []; while (this.is('id')) names.push(this.next().v); s = {t: k.v, names}; break; }
        default: this.err(`'${k.v}' is not expected here`);
      }
    } else s = this.simple();
    s.line = k.line;
    const sep = this.peek();
    if (sep.t === 'sep'){ this.next(); s.show = sep.v !== ';'; }
    else if (sep.t === 'eof' || (sep.t === 'kw' && (ENDS.has(sep.v) || ['else', 'elseif', 'case', 'otherwise', 'catch', 'function', 'until'].includes(sep.v)))) s.show = true;
    else this.err('missing operator, comma or semicolon');
    return s;
  }
  matchClose(j){ let d = 0; for (; j < this.t.length; j++){ const k = this.t[j]; if (k.t !== 'op') continue; if (k.v === '[' || k.v === '(' || k.v === '{') d++; else if (k.v === ']' || k.v === ')' || k.v === '}'){ d--; if (!d) return j; } } return -1; }
  simple(){
    const k = this.peek();
    if (k.t === 'op' && k.v === '['){
      const j = this.matchClose(this.i), nx = j > 0 && this.t[j + 1];
      if (nx && nx.t === 'op' && nx.v === '='){
        this.next(); const lhs = [];
        while (!this.isOp(']')){ if (this.eat('op', ',')) continue; if (this.isOp('~')){ this.next(); lhs.push(null); continue; } lhs.push(this.lvalue()); }
        this.next(); this.next();
        return {t: 'assign', lhs, rhs: this.expr()};
      }
    }
    if (k.t === 'id'){
      const save = this.i;
      try { const lv = this.lvalue(); if (this.isOp('=')){ this.next(); return {t: 'assign', lhs: [lv], rhs: this.expr()}; } }
      catch (e){ if (!(e instanceof MError)) throw e; }
      this.i = save;
    }
    return {t: 'expr', e: this.expr()};
  }
  lvalue(){
    let a = {t: 'id', name: this.expect('id').v};
    for (;;){
      if (this.isOp('(') || this.isOp('{')){ const o = this.next().v, close = o === '(' ? ')' : '}'; const args = this.args(close); a = {t: 'idx', k: o + close, base: a, args}; }
      else if (this.isOp('.') && (this.peek(1).t === 'id' || this.peek(1).t === 'kw' || (this.peek(1).t === 'op' && this.peek(1).v === '('))){ this.next(); if (this.isOp('(')){ this.next(); const e = this.expr(); this.expect('op', ')'); a = {t: 'fld', base: a, dyn: e}; } else a = {t: 'fld', base: a, name: this.next().v}; }
      else break;
    }
    return a;
  }
  ifs(funcs){
    this.next(); const clauses = []; let els = null;
    const T1 = new Set(['elseif', 'else', 'end', 'endif']);
    let cond = this.expr(); clauses.push({cond, body: this.block(T1, funcs)});
    for (;;){
      const k = this.next();
      if (k.v === 'elseif'){ cond = this.expr(); clauses.push({cond, body: this.block(T1, funcs)}); }
      else if (k.v === 'else'){ els = this.block(new Set(['end', 'endif']), funcs); this.next(); break; }
      else break;
    }
    return {t: 'if', clauses, els};
  }
  fors(funcs){
    this.next(); let par = false;
    if (this.isOp('(')){ const j = this.matchClose(this.i); const inner = this.t.slice(this.i + 1, j); if (inner.some(t => t.t === 'op' && t.v === '=')){ par = true; this.next(); } }
    const v = this.lvalue(); this.expect('op', '=');
    const e = this.expr(); if (par) this.expect('op', ')');
    const body = this.block(new Set(['end', 'endfor']), funcs); this.next();
    return {t: 'for', v, e, body};
  }
  switchs(funcs){
    this.next(); const e = this.expr(), cases = []; let other = null;
    while (this.is('sep')) this.next();
    const T1 = new Set(['case', 'otherwise', 'end', 'endswitch']);
    for (;;){
      const k = this.next();
      if (k.t === 'kw' && k.v === 'case'){ const val = this.expr(); cases.push({val, body: this.block(T1, funcs)}); }
      else if (k.t === 'kw' && k.v === 'otherwise') other = this.block(T1, funcs);
      else if (k.t === 'kw' && ENDS.has(k.v)) break;
      else { this.i--; this.err("expected 'case', 'otherwise' or 'end'"); }
    }
    return {t: 'switch', e, cases, other};
  }
  trys(funcs){
    const t0 = this.next(); const body = this.block(new Set(['catch', 'end', 'end_try_catch']), funcs);
    let id = null, cbody = [];
    const k = this.next();
    if (k.v === 'catch'){
      if (this.is('id') && this.peek().line === k.line && !(this.peek(1).t === 'op' && this.peek(1).v !== ',' && this.peek(1).v !== ';')) id = this.next().v;
      else if (this.is('cmd') && this.peek().line === k.line && !this.peek().args.length){ id = this.next().v; }
      cbody = this.block(new Set(['end', 'end_try_catch']), funcs); this.next();
    }
    return {t: 'try', body, id, cbody};
  }
  func(funcs){
    const k = this.next(); let outs = [], name, params = [];
    if (this.isOp('[')){ this.next(); while (!this.isOp(']')){ if (this.eat('op', ',')) continue; outs.push(this.expect('id', undefined, 'an output name').v); } this.next(); this.expect('op', '='); name = this.expect('id', undefined, 'a function name').v; }
    else if (this.is('cmd')){ const c = this.next(); name = c.v; if (c.args.length) this.err('bad function header'); }
    else { const a = this.expect('id', undefined, 'a function name').v; if (this.isOp('=')){ this.next(); outs = [a]; name = this.expect('id', undefined, 'a function name').v; } else name = a; }
    while (this.isOp('.')){ this.next(); name += '.' + this.expect('id').v; }
    if (this.isOp('(')){ this.next(); while (!this.isOp(')')){ if (this.eat('op', ',')) continue; if (this.isOp('~')){ this.next(); params.push('~'); continue; } params.push(this.expect('id', undefined, 'an input name').v); } this.next(); }
    const body = this.block(new Set(['end', 'endfunction', 'function']), funcs);
    if (this.is('kw', 'end') || this.is('kw', 'endfunction')) this.next();
    return {t: 'function', name, params, outs, body, line: k.line};
  }
  args(close){
    this.idx++; const a = [];
    while (!this.isOp(close)){
      if (this.eat('op', ',')) continue;
      if (this.isOp(':') && (this.peek(1).t === 'op' && (this.peek(1).v === ',' || this.peek(1).v === close))){ this.next(); a.push({t: 'colon'}); continue; }
      if (this.is('eof')) this.err(`'${close}' is missing`);
      a.push(this.expr());
    }
    this.next(); this.idx--; return a;
  }
  expr(){ return this.oror(); }
  oror(){ let a = this.andand(); while (this.isOp('||')){ this.next(); a = {t: 'sc', op: '||', a, b: this.andand()}; } return a; }
  andand(){ let a = this.or(); while (this.isOp('&&')){ this.next(); a = {t: 'sc', op: '&&', a, b: this.or()}; } return a; }
  or(){ let a = this.and(); while (this.isOp('|')){ this.next(); a = {t: 'bin', op: '|', a, b: this.and()}; } return a; }
  and(){ let a = this.cmp(); while (this.isOp('&')){ this.next(); a = {t: 'bin', op: '&', a, b: this.cmp()}; } return a; }
  cmp(){ let a = this.range(); for (;;){ const k = this.peek(); if (k.t === 'op' && ['==', '~=', '<', '<=', '>', '>='].includes(k.v)){ this.next(); a = {t: 'bin', op: k.v, a, b: this.range()}; } else return a; } }
  range(){
    if (this.isOp(':') && this.idx > 0){ this.next(); return {t: 'colon'}; }
    const a = this.add();
    if (this.isOp(':') && !(this.peek(1).t === 'op' && (this.peek(1).v === ')' || this.peek(1).v === ',' || this.peek(1).v === ']' || this.peek(1).v === '}')) && !this.is('eof')){
      this.next(); const b = this.add();
      if (this.isOp(':')){ this.next(); const c = this.add(); return {t: 'range', a, s: b, b: c}; }
      return {t: 'range', a, b};
    }
    return a;
  }
  add(){ let a = this.mul(); for (;;){ const k = this.peek(); if (k.t === 'op' && (k.v === '+' || k.v === '-')){ this.next(); a = {t: 'bin', op: k.v, a, b: this.mul()}; } else return a; } }
  mul(){ let a = this.unary(); for (;;){ const k = this.peek(); if (k.t === 'op' && ['*', '/', '\\', '.*', './', '.\\'].includes(k.v)){ this.next(); a = {t: 'bin', op: k.v, a, b: this.unary()}; } else return a; } }
  unary(){ const k = this.peek(); if (k.t === 'op' && (k.v === '-' || k.v === '+' || k.v === '~')){ this.next(); const a = this.unary(); if (k.v === '-' && a.t === 'num' && !a.neg){ return {t: 'num', v: -a.v, im: a.im, neg: true}; } return {t: 'un', op: k.v, a}; } return this.pow(); }
  pow(){
    let a = this.postfix();
    for (;;){
      if (this.isOp("'") || this.isOp(".'")){ a = {t: 'post', op: this.next().v, a}; continue; }
      if (this.isOp('^') || this.isOp('.^')){
        const op = this.next().v; let b;
        const k = this.peek();
        if (k.t === 'op' && (k.v === '-' || k.v === '+' || k.v === '~')){ this.next(); b = {t: 'un', op: k.v, a: this.postfix()}; }
        else b = this.postfix();
        a = {t: 'bin', op, a, b}; continue;
      }
      return a;
    }
  }
  postfix(){
    let a = this.primary();
    for (;;){
      if (this.isOp('(')){ this.next(); a = {t: 'idx', k: '()', base: a, args: this.args(')')}; }
      else if (this.isOp('{') && (a.t === 'id' || a.t === 'idx' || a.t === 'fld')){ this.next(); a = {t: 'idx', k: '{}', base: a, args: this.args('}')}; }
      else if (this.isOp('.') && (this.peek(1).t === 'id' || this.peek(1).t === 'kw' || (this.peek(1).t === 'op' && this.peek(1).v === '('))){
        this.next();
        if (this.isOp('(')){ this.next(); const save = this.idx; this.idx = 0; const e = this.expr(); this.idx = save; this.expect('op', ')'); a = {t: 'fld', base: a, dyn: e}; }
        else a = {t: 'fld', base: a, name: this.next().v};
      }
      else return a;
    }
  }
  primary(){
    const k = this.next();
    switch (k.t){
      case 'num': return {t: 'num', v: k.v, im: k.im};
      case 'str': return {t: 'str', v: k.v, dq: k.dq};
      case 'id': return {t: 'id', name: k.v};
      case 'kw': if (k.v === 'end' && this.idx > 0) return {t: 'end'}; this.i--; this.err(`'${k.v}' is not expected here`); break;
      case 'cmd': return {t: 'id', name: k.v};
      case 'op':
        if (k.v === '('){ const save = this.idx; this.idx = save; const e = this.expr(); this.expect('op', ')'); return {t: 'paren', e}; }
        if (k.v === '[') return this.matrix(']', 'mat');
        if (k.v === '{') return this.matrix('}', 'cell');
        if (k.v === '@'){
          if (this.isOp('(')){
            this.next(); const ps = [];
            while (!this.isOp(')')){ if (this.eat('op', ',')) continue; if (this.isOp('~')){ this.next(); ps.push('~'); continue; } ps.push(this.expect('id', undefined, 'a parameter name').v); }
            this.next(); const save = this.idx; this.idx = 0; const body = this.expr(); this.idx = save;
            return {t: 'anon', params: ps, body};
          }
          let name = this.expect('id', undefined, 'a function name').v;
          while (this.isOp('.') && this.peek(1).t === 'id'){ this.next(); name += '.' + this.next().v; }
          return {t: 'fh', name};
        }
        if (k.v === ':' && this.idx > 0) return {t: 'colon'};
    }
    this.i--; this.err(k.t === 'eof' ? 'the expression is incomplete' : 'invalid expression');
  }
  matrix(close, kind){
    const rows = [[]]; const save = this.idx;
    while (!this.isOp(close)){
      if (this.is('eof')) this.err(`'${close}' is missing`);
      if (this.isOp(';')){ this.next(); rows.push([]); continue; }
      if (this.isOp(',')){ this.next(); continue; }
      if (this.is('sep')){ this.next(); continue; }
      rows[rows.length - 1].push(this.expr());
    }
    this.next(); this.idx = save;
    return {t: kind, rows: rows.filter(r => r.length)};
  }
}

/* ======================================================================
   AST -> source (func2str, display of anonymous functions)
   ====================================================================== */
const PREC = {'||': 1, '&&': 2, '|': 3, '&': 4, '==': 5, '~=': 5, '<': 5, '<=': 5, '>': 5, '>=': 5, ':': 6, '+': 7, '-': 7, '*': 8, '/': 8, '\\': 8, '.*': 8, './': 8, '.\\': 8, un: 9, '^': 10, '.^': 10};
function unparse(n){
  const p = x => { switch (x.t){ case 'bin': case 'sc': return PREC[x.op]; case 'range': return 6; case 'un': return 9; case 'post': return 11; default: return 12; } };
  const wrap = (x, min) => p(x) < min ? '(' + unparse(x) + ')' : unparse(x);
  switch (n.t){
    case 'num': { const v = n.v; let s = Number.isInteger(v) || Math.abs(v) >= 1e-4 && Math.abs(v) < 1e15 ? String(+v.toPrecision(15)) : String(v); return s + (n.im ? 'i' : ''); }
    case 'str': return n.dq ? '"' + n.v.replace(/"/g, '""') + '"' : "'" + n.v.replace(/'/g, "''") + "'";
    case 'id': return n.name;
    case 'end': return 'end';
    case 'colon': return ':';
    case 'paren': return '(' + unparse(n.e) + ')';
    case 'bin': case 'sc': { const q = PREC[n.op]; return wrap(n.a, q) + n.op + wrap(n.b, q + (n.op === '^' || n.op === '.^' ? 0 : 1)); }
    case 'un': return n.op + wrap(n.a, 9);
    case 'post': return wrap(n.a, 11) + n.op;
    case 'range': return wrap(n.a, 7) + ':' + (n.s ? wrap(n.s, 7) + ':' : '') + wrap(n.b, 7);
    case 'idx': return unparse(n.base) + (n.k === '()' ? '(' : '{') + n.args.map(unparse).join(',') + (n.k === '()' ? ')' : '}');
    case 'fld': return unparse(n.base) + '.' + (n.dyn ? '(' + unparse(n.dyn) + ')' : n.name);
    case 'mat': case 'cell': return (n.t === 'mat' ? '[' : '{') + n.rows.map(r => r.map(unparse).join(',')).join(';') + (n.t === 'mat' ? ']' : '}');
    case 'anon': return '@(' + n.params.join(',') + ')' + unparse(n.body);
    case 'fh': return '@' + n.name;
  }
  return '?';
}
function freeIds(node, out = new Set()){
  if (!node || typeof node !== 'object') return out;
  if (node.t === 'id') out.add(node.name);
  if (node.t === 'anon'){ const inner = freeIds(node.body); node.params.forEach(p => inner.delete(p)); inner.forEach(x => out.add(x)); return out; }
  for (const k in node){ const v = node[k]; if (Array.isArray(v)) v.forEach(x => Array.isArray(x) ? x.forEach(y => freeIds(y, out)) : freeIds(x, out)); else if (v && typeof v === 'object' && v.t) freeIds(v, out); }
  return out;
}

/* ======================================================================
   Number formatting and display
   ====================================================================== */
const fmtE = (x, d) => x.toExponential(d).replace(/e([+-])(\d)$/, 'e$10$2');
function gfmt(x, p, keepZeros){
  if (x !== x) return 'NaN'; if (!isFinite(x)) return x > 0 ? 'Inf' : '-Inf';
  if (x === 0) return '0';
  p = Math.max(1, p);
  const e = Math.floor(Math.log10(Math.abs(x)));
  let s;
  if (e < -4 || e >= p){ s = x.toExponential(p - 1); if (!keepZeros) s = s.replace(/\.?0+e/, 'e'); s = s.replace(/e([+-])(\d)$/, 'e$10$2'); }
  else { s = x.toFixed(Math.max(0, p - 1 - e)); if (!keepZeros && s.includes('.')) s = s.replace(/\.?0+$/, ''); }
  // toFixed/toExponential may round up into the other form (e.g. 99999.5 with p 5)
  return s;
}
function ratApprox(x, tol){
  if (!isFinite(x)) return [x, 1];
  tol = tol || Math.max(1e-6 * Math.abs(x), 1e-10);
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 25; i++){
    const a = Math.floor(b); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
    if (Math.abs(x - h1 / k1) <= tol) break; const f = b - a; if (f === 0) break; b = 1 / f;
  }
  return k1 < 0 ? [-h1, -k1] : [h1, k1];
}
function ratStr(x){ if (x !== x) return 'NaN'; if (!isFinite(x)) return x > 0 ? 'Inf' : '-Inf'; const [p, q] = ratApprox(x); return q === 1 ? String(p) : `${p}/${q}`; }
function fmtNum(x, mode){
  if (x !== x) return 'NaN';
  if (!isFinite(x)) return x > 0 ? 'Inf' : '-Inf';
  if (Object.is(x, -0)) x = 0;
  const a = Math.abs(x);
  switch (mode){
    case 'long': if (Number.isInteger(x) && a < 1e15) return String(x); if (a >= 1e-3 && a < 1e3) return x.toFixed(15 - Math.max(0, Math.floor(Math.log10(a)))); return fmtE(x, 15);
    case 'shortG': return gfmt(x, 5); case 'longG': return gfmt(x, 15);
    case 'shortE': return fmtE(x, 4); case 'longE': return fmtE(x, 15);
    case 'bank': return x.toFixed(2);
    case 'rat': return ratStr(x);
    default: if (Number.isInteger(x) && a < 1e9) return String(x); if (a >= 1e-3 && a < 1e3) return x.toFixed(4); return fmtE(x, 4);
  }
}
function fmtCx(re, im, mode){
  // format short shows both parts of a complex number with 4 decimals, as MATLAB does (sqrt(-4) -> 0.0000 + 2.0000i)
  const f = x => mode === 'short' && isFinite(x) && Math.abs(x) < 1e5 && !Object.is(x, NaN) ? (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4) : fmtNum(x, mode);
  const r = f(re); let i = f(Math.abs(im));
  return `${r} ${im < 0 || Object.is(im, -0) ? '-' : '+'} ${i}i`;
}
const pad = (s, w) => s.length >= w ? s : ' '.repeat(w - s.length) + s;
// format the body of a numeric matrix: returns {lines, head} (head: scale-factor line)
function matBody(v, mode, width){
  const r = v.r, c = v.c, n = r * c, re = v.re, im = v.im;
  let strs = new Array(n), head = '', w;
  if (v.cls === 'logical' || INT[v.cls]){
    for (let k = 0; k < n; k++) strs[k] = String(re[k]);
    w = Math.max(...strs.map(s => s.length)) + (v.cls === 'logical' ? 3 : 2);
    if (v.cls !== 'logical') w = Math.max(w, 3);
  } else {
    const fins = []; for (let k = 0; k < n; k++){ if (isFinite(re[k])) fins.push(Math.abs(re[k])); if (im && isFinite(im[k])) fins.push(Math.abs(im[k])); }
    const allInt = fins.every(x => Number.isInteger(x)) && (!im || Array.from(im).every(x => !isFinite(x) || Number.isInteger(x)));
    const mx = fins.length ? Math.max(...fins) : 0;
    const short = mode === 'short' || mode === 'long';
    if (short && allInt && mx < 1e9 && !im){
      for (let k = 0; k < n; k++) strs[k] = im ? fmtCx(re[k], im[k], mode) : fmtNum(re[k], mode);
      w = Math.max(...strs.map(s => s.length)) + 3; if (!im) w = Math.max(w, 6);
    } else if (short){
      const dec = mode === 'short' ? 4 : 15;
      let sc = 1;
      if (n > 1 && (mx >= 1e3 || (mx < 1e-3 && mx > 0))){ const e = Math.floor(Math.log10(mx)); sc = Math.pow(10, e); head = `   1.0e${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')} *\n`; }
      const f = x => x !== x ? 'NaN' : !isFinite(x) ? (x > 0 ? 'Inf' : '-Inf') : (n === 1 ? fmtNum(x, mode) : ((x / sc).toFixed(dec) === '-0.' + '0'.repeat(dec) ? (0).toFixed(dec) : (x / sc).toFixed(dec)));
      for (let k = 0; k < n; k++) strs[k] = im ? `${f(re[k])} ${im[k] < 0 ? '-' : '+'} ${f(Math.abs(im[k]))}i` : (re[k] === 0 && n > 1 ? '0' : f(re[k]));
      w = Math.max(...strs.map(s => s.length)) + 3; if (!im) w = Math.max(w, 10);
    } else {
      for (let k = 0; k < n; k++) strs[k] = im ? fmtCx(re[k], im[k], mode) : fmtNum(re[k], mode);
      w = Math.max(...strs.map(s => s.length)) + 3;
    }
  }
  // columns, wrapping at the line width
  const per = Math.max(1, Math.floor((width || 80) / w)), lines = [];
  for (let c0 = 0; c0 < c; c0 += per){
    const c1 = Math.min(c, c0 + per);
    if (c > per){ lines.push(c1 - c0 === 1 ? `  Column ${c0 + 1}` : `  Columns ${c0 + 1} through ${c1}`); lines.push(''); }
    for (let i = 0; i < r; i++){ let s = ''; for (let j = c0; j < c1; j++) s += pad(strs[i + j * r], w); lines.push(s); }
    if (c > per && c1 < c) lines.push('');
  }
  return {lines, head};
}
const dims = v => `${v.r}×${v.c}`;
function shortVal(v, mode){ // one-line summary used inside cells and structs
  if (v.k === 'num'){
    if (v.cls === 'char') return v.r <= 1 ? `'${sv(v)}'` : `[${dims(v)} char]`;
    if (N(v) === 0) return v.cls === 'double' ? '[]' : `[${dims(v)} ${v.cls}]`;
    if (N(v) === 1) return v.im ? fmtCx(v.re[0], v.im[0], 'shortG') : (INT[v.cls] || v.cls === 'logical' ? String(v.re[0]) : fmtNum(v.re[0], mode === 'long' ? 'long' : 'short'));
    if (v.r === 1 && v.c <= 10 && !v.im) return '[' + Array.from(v.re, x => INT[v.cls] || v.cls === 'logical' ? String(x) : gfmt(x, 5)).join(' ') + ']';
    return `[${dims(v)} ${v.cls}]`;
  }
  if (v.k === 'cell') return `{${dims(v)} cell}`;
  if (v.k === 'struct') return `[${dims(v)} struct]`;
  if (v.k === 'fh') return fhStr(v);
  if (v.k === 'obj'){ const h = OBJ[v.cls]; return h && h.short ? h.short(v) : `[1×1 ${v.cls}]`; }
  return '?';
}
function cellItem(v, mode){
  if (v.k === 'num'){
    if (v.cls === 'char') return v.r <= 1 ? `{'${sv(v)}'}` : `{${dims(v)} char}`;
    if (N(v) === 0) return `{${dims(v)} ${v.cls}}`;
    if (N(v) === 1 || (v.r === 1 && v.c <= 10 && !v.im)) return '{' + shortVal(v, mode) .replace(/^([^\[])/, '[$1').replace(/^(\[[^\]]*)$/, '$1]') + '}';
    return `{${dims(v)} ${v.cls}}`;
  }
  if (v.k === 'cell') return `{${dims(v)} cell}`;
  if (v.k === 'struct') return `{${dims(v)} struct}`;
  if (v.k === 'fh') return `{${fhStr(v)}}`;
  return `{1×1 ${className(v)}}`;
}
function fhStr(v){ return v.name ? '@' + v.name : '@(' + v.params.join(',') + ')' + unparse(v.body); }
function cellLines(v, mode){
  const items = v.v.map(x => cellItem(x, mode)), lines = [];
  const cw = []; for (let j = 0; j < v.c; j++){ let w = 0; for (let i = 0; i < v.r; i++) w = Math.max(w, items[i + j * v.r].length); cw.push(w); }
  for (let i = 0; i < v.r; i++){ let s = ''; for (let j = 0; j < v.c; j++){ const it = items[i + j * v.r]; s += '    ' + it + ' '.repeat(cw[j] - it.length); } lines.push(s.replace(/\s+$/, '')); }
  return lines;
}
function structLines(v, mode){
  if (N(v) === 1){ const m = v.v[0], w = Math.max(0, ...v.keys.map(k => k.length)); return v.keys.map(k => '    ' + ' '.repeat(w - k.length) + k + ': ' + shortVal(m.get(k), mode)); }
  return v.keys.map(k => '    ' + k);
}
function display(name, v, ip){
  const mode = (ip && ip.fmt) || 'short', loose = ip && ip.loose, nl = loose ? '\n' : '', W = (ip && ip.width) || 80;
  if (v.k === 'num'){
    if (N(v) === 0){
      if (v.cls === 'char' && v.r === 0 && v.c === 0) return `${name} =\n${nl}    0×0 empty char array\n${nl}`;
      return v.r === 0 && v.c === 0 && v.cls === 'double' ? `${name} =\n${nl}     []\n${nl}` : `${name} =\n${nl}  ${dims(v)} empty ${v.cls === 'char' ? 'char array' : v.cls + (v.cls === 'logical' ? ' array' : ' matrix')}\n${nl}`;
    }
    if (v.cls === 'char'){ const rows = charRows(v); if (v.r === 1) return `${name} = '${rows[0]}'\n`; return `${name} =\n${nl}  ${dims(v)} char array\n${nl}${rows.map(s => `    '${s}'`).join('\n')}\n${nl}`; }
    if (N(v) === 1){
      if (v.cls === 'logical' || INT[v.cls]) return `${name} =\n${nl}  ${v.cls}\n${nl}   ${v.re[0]}\n${nl}`;
      if (v.im) return `${name} =\n${nl}   ${fmtCx(v.re[0], v.im[0], mode)}\n${nl}`;
      return `${name} = ${fmtNum(v.re[0], mode)}\n`;
    }
    const b = matBody(v, mode, W);
    const head = v.cls === 'logical' || INT[v.cls] ? `  ${dims(v)} ${v.cls} array\n${nl}` : '';
    return `${name} =\n${nl}${head}${b.head}${b.head && loose ? '\n' : ''}${b.lines.join('\n')}\n${nl}`;
  }
  if (v.k === 'cell'){
    if (N(v) === 0) return `${name} =\n${nl}  ${dims(v)} empty cell array\n${nl}`;
    return `${name} =\n${nl}  ${dims(v)} cell array\n${nl}${cellLines(v, mode).join('\n')}\n${nl}`;
  }
  if (v.k === 'struct'){
    if (N(v) === 1) return `${name} = \n${nl}  struct with fields:\n${nl}${structLines(v, mode).join('\n')}\n${nl}`;
    return `${name} = \n${nl}  ${dims(v)} struct array ${v.keys.length ? 'with fields' : 'with no fields'}:\n${nl}${structLines(v, mode).join('\n')}\n${nl}`;
  }
  if (v.k === 'fh') return `${name} =\n${nl}  function_handle with value:\n${nl}    ${fhStr(v)}\n${nl}`;
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.disp) return h.disp(name, v, ip); return `${name} =\n  ${v.cls} object\n`; }
  return `${name} = ?\n`;
}
function dispStr(v, ip){ // the text disp(v) prints
  const mode = (ip && ip.fmt) || 'short', W = (ip && ip.width) || 80;
  if (v.k === 'num'){
    if (N(v) === 0) return '';
    if (v.cls === 'char') return charRows(v).join('\n') + '\n';
    if (N(v) === 1 && !(v.cls === 'logical' || INT[v.cls])){ const s = v.im ? fmtCx(v.re[0], v.im[0], mode) : fmtNum(v.re[0], mode); return (v.im ? '   ' + s : pad(s, Number.isInteger(v.re[0]) || !isFinite(v.re[0]) ? 6 : 10)) + '\n'; }
    const b = matBody(v, mode, W); return b.head + (b.head ? '\n' : '') + b.lines.join('\n') + '\n';
  }
  if (v.k === 'cell') return N(v) ? cellLines(v, mode).join('\n') + '\n' : '';
  if (v.k === 'struct') return structLines(v, mode).join('\n') + '\n';
  if (v.k === 'fh') return '    ' + fhStr(v) + '\n';
  if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.disp) return h.disp(null, v, ip); }
  return '\n';
}

/* ======================================================================
   Interpreter
   ====================================================================== */
const BRK = {sig: 'break'}, CNT = {sig: 'continue'}, RET = {sig: 'return'};
const B = Object.create(null); // builtin functions: B.name = (args, nout, ip, sc) => value | [values] | undefined
let SID = 0;
const EMPTY0 = {k: 'num', r: 0, c: 0};
class Interp {
  constructor(opt = {}){
    this.out = opt.out || (s => { if (typeof process !== 'undefined') process.stdout.write(s); });
    this.hooks = opt.hooks || {};
    this.funcs = new Map(); this.files = new Map(); this.globals = new Map(); this.persist = new Map();
    this.fmt = 'short'; this.loose = false; this.width = opt.width || 80;
    this.base = this.newScope('base');
    this.endStack = []; this.depth = 0; this.steps = 0; this.maxSteps = opt.maxSteps || 0;
    this.figs = []; this.cf = -1; this.state = {};
    this.line = 0; this.file = '';
    if (M.init) M.init.forEach(f => f(this));
  }
  newScope(name){ return {name, vars: new Map(), glob: new Set(), id: ++SID}; }
  lookVar(sc, n){ if (sc.glob.size && sc.glob.has(n)) return this.globals.get(n); return sc.vars.get(n); }
  setVar(sc, n, v){
    const m = sc.glob.size && sc.glob.has(n) ? this.globals : sc.vars;
    const old = m.get(n); if (old !== v){ bump(v); m.set(n, v); }
    if (sc.pers && sc.pers.has(n)) sc.pers.get(n).set(n, v);
  }
  // run source text in the base workspace (command window / script)
  run(src, opt = {}){
    const prog = parse(src);
    prog.funcs.forEach((f, k) => this.funcs.set(k, f));
    const sc = opt.scope || this.base;
    this.file = opt.file || '';
    try { this.execBlock(prog.body, sc); }
    catch (e){ if (e === RET) return; if (e === BRK || e === CNT) return; throw this.wrapErr(e); }
  }
  wrapErr(e){
    if (e instanceof MError){ if (e.mline == null) e.mline = this.line; return e; }
    if (e && e.sig) return new MError(`A '${e.sig}' statement was used outside a loop or function.`);
    const m = new MError(e && e.message ? (e instanceof RangeError && /call stack/i.test(e.message) ? 'Maximum recursion limit reached.' : e.message) : String(e)); m.mline = this.line; return m;
  }
  // a file in the editor: a script or a function file
  addFile(name, src){
    this.files.set(name, src);
    const base = name.replace(/\.m$/, '');
    try {
      const prog = parse(src);
      // a function file: the first function is public, the others are local to the file
      if (!prog.body.length && prog.funcs.size){ const first = [...prog.funcs.values()][0]; this.funcs.set(base, first); prog.funcs.forEach((f, k) => { f.file = base; if (f !== first) this.funcs.set(base + '>' + k, f); }); }
      else prog.funcs.forEach((f, k) => this.funcs.set(k, f));
    } catch (e){ /* reported when run */ }
  }
  execBlock(list, sc){ for (let i = 0; i < list.length; i++) this.exec(list[i], sc); }
  exec(s, sc){
    if (this.maxSteps && ++this.steps > this.maxSteps) fail('Stopped: the program ran for too long (an endless loop?).');
    this.line = s.line;
    switch (s.t){
      case 'expr': return this.execExpr(s, sc);
      case 'assign': return this.execAssign(s, sc);
      case 'cmd': return this.execCmd(s, sc);
      case 'if': for (const c of s.clauses) if (this.truth(this.eval1(c.cond, sc))) return this.execBlock(c.body, sc); if (s.els) this.execBlock(s.els, sc); return;
      case 'for': return this.execFor(s, sc);
      case 'while':
        while (this.truth(this.eval1(s.cond, sc))){
          if (this.maxSteps && ++this.steps > this.maxSteps) fail('Stopped: the program ran for too long (an endless loop?).');
          try { this.execBlock(s.body, sc); } catch (e){ if (e === BRK) break; if (e === CNT) continue; throw e; }
        }
        return;
      case 'do':
        do { try { this.execBlock(s.body, sc); } catch (e){ if (e === BRK) break; if (e === CNT) continue; throw e; } } while (!this.truth(this.eval1(s.cond, sc)));
        return;
      case 'switch': return this.execSwitch(s, sc);
      case 'try':
        try { this.execBlock(s.body, sc); }
        catch (e){
          if (e === BRK || e === CNT || e === RET) throw e;
          const me = this.wrapErr(e);
          if (s.id) this.setVar(sc, s.id, M.mexc ? M.mexc(me) : mkstruct({message: str(me.message), identifier: str(me.ident || '')}));
          this.execBlock(s.cbody, sc);
        }
        return;
      case 'break': throw BRK;
      case 'continue': throw CNT;
      case 'return': throw RET;
      case 'global': for (const n of s.names){ sc.glob.add(n); if (!this.globals.has(n)) this.globals.set(n, bump(T(0, 0))); } return;
      case 'persistent': {
        const key = sc.fkey || sc.name; if (!this.persist.has(key)) this.persist.set(key, new Map());
        const store = this.persist.get(key); sc.pers = sc.pers || new Map();
        for (const n of s.names){ if (!store.has(n)) store.set(n, bump(T(0, 0))); sc.vars.set(n, store.get(n)); sc.pers.set(n, store); }
        return;
      }
    }
    fail('Unknown statement');
  }
  truth(v){
    if (v.k === 'obj'){ const h = OBJ[v.cls]; if (h && h.truth) return h.truth(v); }
    if (v.k !== 'num') fail(`Conversion to logical from ${className(v)} is not possible.`);
    const n = N(v); if (!n) return false;
    for (let i = 0; i < n; i++){ const x = v.re[i]; if (x !== x) fail('NaN values cannot be converted to logicals.'); if (x === 0 && (!v.im || v.im[i] === 0)) return false; }
    return true;
  }
  execExpr(s, sc){
    const e = s.e;
    if (e.t === 'id'){ const v = this.lookVar(sc, e.name); if (v !== undefined){ if (s.show) this.out(display(e.name, v, this)); return; } }
    const vals = this.evalMulti(e, sc, 0);
    if (vals.length && vals[0] !== undefined){ this.setVar(sc, 'ans', vals[0]); if (s.show) this.out(display('ans', vals[0], this)); }
  }
  execCmd(s, sc){
    if (this.lookVar(sc, s.name) !== undefined && !s.args.length){ if (s.show) this.out(display(s.name, this.lookVar(sc, s.name), this)); return; }
    const vals = this.call(s.name, s.args.map(str), 0, sc);
    if (vals.length && vals[0] !== undefined){ this.setVar(sc, 'ans', vals[0]); if (s.show) this.out(display('ans', vals[0], this)); }
  }
  execAssign(s, sc){
    if (s.lhs.length === 1){
      const lv = s.lhs[0];
      const vals = this.evalMulti(s.rhs, sc, 1);
      if (!vals.length || vals[0] === undefined) fail(this.noValueMsg(s.rhs));
      this.assignLV(lv, vals[0], sc);
      if (s.show) this.out(display(baseName(lv), this.lookVar(sc, baseName(lv)), this));
      return;
    }
    const want = s.lhs.length, vals = this.evalMulti(s.rhs, sc, want);
    s.lhs.forEach((lv, k) => { if (!lv) return; if (vals[k] === undefined) fail(k === 0 ? this.noValueMsg(s.rhs) : 'Too many output arguments.'); this.assignLV(lv, vals[k], sc); });
    if (s.show) s.lhs.forEach(lv => { if (lv) this.out(display(baseName(lv), this.lookVar(sc, baseName(lv)), this)); });
  }
  noValueMsg(node){ const n = node.t === 'idx' && node.base.t === 'id' ? node.base.name : node.t === 'id' ? node.name : ''; return n ? `Too many output arguments: '${n}' does not return a value.` : 'The expression does not return a value.'; }
  execFor(s, sc){
    const loop = val => { this.assignLV(s.v, val, sc); try { this.execBlock(s.body, sc); } catch (e){ if (e === BRK) return false; if (e === CNT) return true; throw e; } return true; };
    if (s.e.t === 'range'){
      const a = this.eval1(s.e.a, sc), st = s.e.s ? this.eval1(s.e.s, sc) : null, b = this.eval1(s.e.b, sc);
      if (a.cls !== 'char' && N(a) === 1 && N(b) === 1 && (!st || N(st) === 1)){
        const x0 = a.re[0], d = st ? st.re[0] : 1, x1 = b.re[0];
        if (d === 0 || (d > 0 && x0 > x1) || (d < 0 && x0 < x1) || x0 !== x0 || x1 !== x1) { this.assignLV(s.v, T(1, 0), sc); return; }
        const q = (x1 - x0) / d, n = Math.floor(q + Math.max(1e-10, Math.abs(q) * 1e-14)) + 1;
        for (let k = 0; k < n; k++){ if (this.maxSteps && ++this.steps > this.maxSteps) fail('Stopped: the program ran for too long (an endless loop?).'); if (!loop(num(k === n - 1 && Math.abs(x0 + k * d - x1) < Math.abs(d) * 1e-10 ? x1 : x0 + k * d))) break; }
        return;
      }
    }
    const v = this.eval1(s.e, sc);
    if (v.k === 'num'){
      if (!N(v)){ this.assignLV(s.v, T(0, 0), sc); return; }
      for (let j = 0; j < v.c; j++){ if (this.maxSteps && ++this.steps > this.maxSteps) fail('Stopped: the program ran for too long.'); if (!loop(v.r === 1 ? (v.im ? cpx(v.re[j], v.im[j]) : (v.cls === 'double' ? num(v.re[j]) : T(1, 1, Float64Array.of(v.re[j]), null, v.cls))) : index(v, [COLON, num(j + 1)]))) break; }
      return;
    }
    if (v.k === 'cell' || v.k === 'struct' || (v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].index && v.c > 1)){ for (let j = 0; j < v.c; j++) if (!loop(index(v, [COLON, num(j + 1)]))) break; return; }
    if (!loop(v)) return;
  }
  execSwitch(s, sc){
    const v = this.eval1(s.e, sc);
    const match = c => {
      if (c.k === 'cell') return c.v.some(match);
      const txt = x => ischar(x) ? sv(x) : x.k === 'obj' && x.cls === 'string' && x.r * x.c === 1 ? x.v[0] : null;
      if (txt(v) != null || txt(c) != null) return txt(v) != null && txt(v) === txt(c);
      if (v.k === 'num' && c.k === 'num'){ if (!N(c) || !N(v)) return false; return v.re[0] === c.re[0]; }
      return false;
    };
    for (const cs of s.cases) if (match(this.eval1(cs.val, sc))) return this.execBlock(cs.body, sc);
    if (s.other) this.execBlock(s.other, sc);
  }
  assignLV(lv, v, sc){
    if (lv.t === 'id'){ this.setVar(sc, lv.name, v); return; }
    const ops = []; let b = lv; while (b.t !== 'id'){ ops.push(b); b = b.base; } ops.reverse();
    const cur = this.lookVar(sc, b.name);
    if (cur && cur.k === 'fh' && ops[0].t === 'idx') fail(`Unable to assign to an index of the function handle '${b.name}'.`);
    this.setVar(sc, b.name, this.assignPath(cur, ops, 0, v, sc));
  }
  assignPath(cur, ops, k, rhs, sc){
    if (k === ops.length) return rhs;
    const op = ops[k], last = k === ops.length - 1;
    if (cur && (cur.rc | 0) > 1) cur = clone(cur);
    if (op.t === 'fld'){
      const name = op.dyn ? sv(this.eval1(op.dyn, sc), 'A dynamic field name') : op.name;
      if (cur && cur.k === 'obj'){ const h = OBJ[cur.cls]; if (h && h.set) return h.set(cur, name, this.assignPath(h.get(cur, name), ops, k + 1, rhs, sc)); fail(`Unable to set '${name}' of a ${cur.cls}.`); }
      if (cur === undefined || (cur.k === 'num' && N(cur) === 0)) cur = mkstruct({});
      if (cur.k !== 'struct') fail(`Unable to perform assignment because dot indexing is not supported for variables of type '${className(cur)}'.`);
      if (N(cur) !== 1) fail('Scalar structure required for this assignment.');
      const inner = cur.v[0].get(name);
      return setField(cur, name, this.assignPath(inner, ops, k + 1, rhs, sc));
    }
    const args = this.evalArgs(op.args, sc, cur || EMPTY0);
    if (op.k === '()'){
      if (last) return assignIndex(cur, args, rhs);
      if (cur === undefined || (cur.k === 'num' && N(cur) === 0)) cur = structArr(0, 0, []);
      if (cur.k === 'cell' && ops[k + 1].k === '{}') fail("Use c{i} rather than c(i){...}.");
      if (cur.k !== 'struct') fail(`Unable to perform assignment because this type of indexing is not supported for variables of type '${className(cur)}'.`);
      let sub; try { sub = index(cur, args); } catch (e){ sub = undefined; }
      if (!sub || N(sub) === 0) sub = structArr(1, 1, cur.keys);
      if (N(sub) !== 1) fail('Scalar index required for this assignment.');
      return assignIndex(cur, args, this.assignPath(sub, ops, k + 1, rhs, sc));
    }
    if (cur === undefined || (cur.k === 'num' && N(cur) === 0)) cur = mkcell(0, 0, []);
    if (cur.k !== 'cell') fail(`Unable to perform assignment because brace indexing is not supported for variables of type '${className(cur)}'.`);
    if (last) return braceAssign(cur, args, rhs);
    let inner; try { const l = braceRead(cur, args); inner = l.length === 1 ? l[0] : undefined; } catch (e){ inner = undefined; }
    if (inner && inner.k === 'num' && N(inner) === 0) inner = undefined;
    return braceAssign(cur, args, this.assignPath(inner, ops, k + 1, rhs, sc));
  }
  evalArgs(nodes, sc, target){
    const out = [];
    for (let k = 0; k < nodes.length; k++){
      const n = nodes[k];
      if (n.t === 'colon'){ out.push(COLON); continue; }
      if (target) this.endStack.push({v: target, n: nodes.length, k});
      try {
        if ((n.t === 'idx' && n.k === '{}') || n.t === 'fld') { const l = this.evalMulti(n, sc, 1); for (const x of l) out.push(x); }
        else out.push(this.eval1(n, sc));
      } finally { if (target) this.endStack.pop(); }
    }
    return out;
  }
  eval1(e, sc){
    switch (e.t){
      case 'num': return e.im ? cpx(0, e.v) : num(e.v);
      case 'str': return e.dq && M.mkString ? M.mkString(1, 1, [e.v]) : str(e.v);
      case 'paren': return this.eval1(e.e, sc);
      case 'bin': return binop(e.op, this.eval1(e.a, sc), this.eval1(e.b, sc), this);
      case 'un': return unop(e.op, this.eval1(e.a, sc), this);
      case 'post': return transpose(this.eval1(e.a, sc), e.op === "'");
      case 'sc': {
        const ok = v => { if (v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].truth) return OBJ[v.cls].truth(v); if (v.k !== 'num' || N(v) !== 1) fail(`Operands to the ${e.op} operator must be convertible to logical scalar values.`); if (v.re[0] !== v.re[0]) fail('NaN values cannot be converted to logicals.'); return v.re[0] !== 0; };
        if (e.op === '||') return bool(ok(this.eval1(e.a, sc)) || ok(this.eval1(e.b, sc)));
        return bool(ok(this.eval1(e.a, sc)) && ok(this.eval1(e.b, sc)));
      }
      case 'range': return range(this.eval1(e.a, sc), e.s ? this.eval1(e.s, sc) : null, this.eval1(e.b, sc));
      case 'mat': {
        const rows = e.rows.map(r => { const vals = []; for (const x of r){ if ((x.t === 'idx' && x.k === '{}') || x.t === 'fld') vals.push(...this.evalMulti(x, sc, 1)); else vals.push(this.eval1(x, sc)); } return cat(vals, true); });
        return cat(rows, false);
      }
      case 'cell': {
        const rows = e.rows.map(r => { const vals = []; for (const x of r){ const l = ((x.t === 'idx' && x.k === '{}') || x.t === 'fld') ? this.evalMulti(x, sc, 1) : [this.eval1(x, sc)]; for (const v of l) vals.push(v.k === 'cell' ? v : mkcell(1, 1, [v])); } return vals.length ? cat(vals, true) : mkcell(0, 0, []); });
        return rows.length ? (rows.length === 1 ? rows[0] : cat(rows, false)) : mkcell(0, 0, []);
      }
      case 'anon': {
        const cap = new Map(); for (const id of freeIds(e.body)){ if (e.params.includes(id)) continue; const v = this.lookVar(sc, id); if (v !== undefined) cap.set(id, bump(v)); }
        const fhv = {k: 'fh', params: e.params, body: e.body, cap}; if (sc.func && sc.func.file) fhv.file = sc.func.file; return fhv;
      }
      case 'fh': { const lk = sc.func && sc.func.file ? sc.func.file + '>' + e.name : null; if (lk && this.funcs.has(lk)) return {k: 'fh', name: e.name, local: lk}; if (this.lookVar(sc, e.name) !== undefined && !this.funcs.has(e.name) && !B[e.name]) fail(`'${e.name}' is a variable, not a function.`); return {k: 'fh', name: e.name}; }
      case 'end': {
        const t = this.endStack[this.endStack.length - 1]; if (!t) fail("'end' can only be used inside an index.");
        const v = t.v; return num(t.n === 1 ? v.r * v.c : t.k === 0 ? v.r : t.k === 1 ? v.c : 1);
      }
      case 'colon': fail("A colon ':' alone can only be used as an index.");
      case 'id': case 'idx': case 'fld': {
        const vals = this.evalChain(e, sc, 1);
        if (!vals.length || vals[0] === undefined) fail(this.noValueMsg(e));
        return vals[0];
      }
    }
    fail('Cannot evaluate this expression.');
  }
  evalMulti(e, sc, nout){ if (e.t === 'id' || e.t === 'idx' || e.t === 'fld') return this.evalChain(e, sc, nout); return [this.eval1(e, sc)]; }
  evalChain(e, sc, nout){
    const ops = []; let b = e; while (b.t === 'idx' || b.t === 'fld'){ ops.push(b); b = b.base; } ops.reverse();
    let cur, start = 0;
    if (b.t === 'id'){
      const v = this.lookVar(sc, b.name);
      if (v !== undefined) cur = [v];
      else if (ops.length && ops[0].t === 'idx' && ops[0].k === '()'){ const args = this.evalArgs(ops[0].args, sc, null); cur = this.call(b.name, args, ops.length === 1 ? nout : 1, sc); start = 1; }
      else cur = this.call(b.name, [], ops.length ? 1 : nout, sc);
    } else cur = [this.eval1(b, sc)];
    for (let i = start; i < ops.length; i++){
      const op = ops[i];
      if (cur.length !== 1){ if (!cur.length || cur[0] === undefined) fail(this.noValueMsg(e)); fail(`Expected one output from a curly brace or dot indexing expression, but there were ${cur.length} results.`); }
      const v = cur[0], lastOp = i === ops.length - 1;
      if (op.t === 'fld'){ const name = op.dyn ? sv(this.eval1(op.dyn, sc), 'A dynamic field name') : op.name; cur = getField(v, name); }
      else if (op.k === '()'){
        if (v.k === 'fh'){ const args = this.evalArgs(op.args, sc, null); cur = this.callFh(v, args, lastOp ? nout : 1); }
        else cur = [index(v, this.evalArgs(op.args, sc, v))];
      } else cur = braceRead(v, this.evalArgs(op.args, sc, v));
    }
    return cur;
  }
  call(name, args, nout, sc){
    for (const a of args) if (a && a.k === 'obj'){ const h = OBJ[a.cls]; if (h && h.fns && h.fns[name]){ const r = h.fns[name](args, nout, this, sc); return r === undefined ? [] : Array.isArray(r) ? r : [r]; } }
    const ff = sc && sc.func && sc.func.file, lf = ff && this.funcs.get(ff + '>' + name);
    if (lf) return this.callUser(lf, args, nout);
    const uf = this.funcs.get(name);
    if (uf) return this.callUser(uf, args, nout);
    const bf = B[name];
    if (bf){ M.cur = this; this.state.lastName = name; const r = bf(args, nout, this, sc); return r === undefined ? [] : Array.isArray(r) ? r : [r]; }
    if (this.files.has(name + '.m')){ if (args.length) fail(`'${name}' is a script and cannot take inputs.`); this.runFile(name + '.m', sc); return []; }
    fail(`Unrecognized function or variable '${name}'.`, 'MATLAB:UndefinedFunction');
  }
  runFile(fname, sc){
    const src = this.files.get(fname); if (src == null) fail(`Unable to find the file '${fname}'.`);
    const prog = parse(src); prog.funcs.forEach((f, k) => this.funcs.set(k, f));
    const save = this.file; this.file = fname;
    try { this.execBlock(prog.body, sc || this.base); } catch (e){ if (e !== RET) throw e; } finally { this.file = save; }
  }
  callUser(f, args, nout){
    const va = f.params[f.params.length - 1] === 'varargin', vo = f.outs[f.outs.length - 1] === 'varargout';
    if (!va && args.length > f.params.length) fail(`Too many input arguments when calling '${f.name}' (it takes ${f.params.length}).`);
    if (!vo && nout > Math.max(1, f.outs.length)) fail(`Too many output arguments when calling '${f.name}'.`);
    const sc = this.newScope(f.name); sc.nargin = args.length; sc.nargout = nout; sc.fkey = f.name + ':' + f.line; sc.func = f;
    const np = va ? f.params.length - 1 : f.params.length;
    for (let i = 0; i < np && i < args.length; i++) if (f.params[i] !== '~') this.setVar(sc, f.params[i], args[i]);
    if (va) this.setVar(sc, 'varargin', mkcell(1, Math.max(0, args.length - np), args.slice(np)));
    if (++this.depth > 256){ this.depth = 0; fail('Maximum recursion limit of 256 reached.'); }
    const saveLine = this.line;
    try { this.execBlock(f.body, sc); }
    catch (e){ if (e !== RET){ if (e instanceof MError && !e.where){ e.where = `${f.name} (line ${this.line})`; } throw e; } }
    finally { this.depth--; }
    this.line = saveLine;
    const res = [], want = Math.max(1, nout);
    for (let i = 0; i < f.outs.length && res.length < want; i++){
      const o = f.outs[i];
      if (o === 'varargout'){ const c = sc.vars.get('varargout'); if (c && c.k === 'cell') for (const x of c.v){ if (res.length >= want) break; res.push(x); } continue; }
      const v = sc.vars.get(o);
      if (v === undefined){ if (i === 0 && nout === 0) break; fail(`Output argument "${o}" (and possibly others) not assigned a value in the execution with "${f.name}" function.`); }
      res.push(v);
    }
    return res;
  }
  callFh(fh, args, nout){
    if (fh.name){
      if (fh.name.includes('.')) fail(`Unrecognized function '${fh.name}'.`);
      if (fh.local && this.funcs.has(fh.local)) return this.callUser(this.funcs.get(fh.local), args, nout);
      return this.call(fh.name, args, nout, this.base);
    }
    if (args.length > fh.params.length && fh.params[fh.params.length - 1] !== 'varargin') fail('Too many input arguments.');
    const sc = this.newScope('anonymous'); if (fh.file) sc.func = {file: fh.file, name: 'anonymous'};
    fh.cap.forEach((v, k) => sc.vars.set(k, v));
    const va = fh.params[fh.params.length - 1] === 'varargin', np = va ? fh.params.length - 1 : fh.params.length;
    for (let i = 0; i < np && i < args.length; i++) if (fh.params[i] !== '~') this.setVar(sc, fh.params[i], args[i]);
    if (va) this.setVar(sc, 'varargin', mkcell(1, Math.max(0, args.length - np), args.slice(np)));
    if (++this.depth > 256){ this.depth = 0; fail('Maximum recursion limit of 256 reached.'); }
    try { return this.evalMulti(fh.body, sc, nout); } finally { this.depth--; }
  }
  // call any callable value (handle or function name) with values; returns first output
  fcall(f, args, nout = 1){
    if (f.k === 'fh') return this.callFh(f, args, nout);
    if (ischar(f)) return this.call(sv(f), args, nout, this.base);
    fail('Expected a function handle.');
  }
  f1(f, args){ const r = this.fcall(f, args, 1); if (!r.length) fail('The function did not return a value.'); return r[0]; }
}
const baseName = lv => { let b = lv; while (b.t !== 'id') b = b.base; return b.name; };

const M = {MError, fail, T, num, cpx, bool, empty, str, charMat, charRows, rowv, colv, fromRows, toRows, mkcell, mkstruct, structArr, N, isnum, ischar, isscal, S, sv, COLON,
  narrow, clone, className, rnd, satur, fin, INT, OBJ, B, bump, cmul, cdiv, cabs, clog, cexp, csqrt, cpow, bdims, each2, arith, power, compare, binop, unop, transpose, mtimes, range,
  idxOf, index, gather, assignIndex, braceRead, braceAssign, getField, setField, cat, lex, parse, unparse, freeIds,
  fmtE, gfmt, fmtNum, fmtCx, ratApprox, ratStr, matBody, display, dispStr, shortVal, fhStr, Interp, BRK, CNT, RET, init: []};
return M;
});
