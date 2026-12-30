/* Calculus engine: an antiderivative with the working, and numerical integration with its partition shown.
   No DOM; runs in Node for the tests. Rules: standard forms and the power rule, sums and constant multiples,
   u-substitution, integration by parts, partial fractions and trigonometric integrals.
   Every answer is checked by differentiating it numerically at sample points: an integral the rules cannot
   do says so, instead of returning something wrong. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports;
const math = NODE ? require('../vendor/math.js') : root.math;
const CI = {};

/* ---------- nodes ---------- */
const K = x => new math.ConstantNode(x);
const SY = s => new math.SymbolNode(s);
const add = (...a) => a.length === 1 ? a[0] : new math.OperatorNode('+', 'add', a);
const mul = (...a) => a.length === 1 ? a[0] : new math.OperatorNode('*', 'multiply', a);
const div = (a, b) => new math.OperatorNode('/', 'divide', [a, b]);
const pow = (a, b) => new math.OperatorNode('^', 'pow', [a, b]);
const neg = a => new math.OperatorNode('-', 'unaryMinus', [a]);
const sub = (a, b) => new math.OperatorNode('-', 'subtract', [a, b]);
const fn = (name, ...a) => new math.FunctionNode(SY(name), a);
const abs = a => fn('abs', a);
// a number written into a node, as a plain constant
const numOf = n => {
  if (!n) return null;
  if (n.type === 'ConstantNode' && typeof n.value === 'number') return n.value;
  if (n.type === 'OperatorNode' && n.fn === 'unaryMinus'){ const x = numOf(n.args[0]); return x == null ? null : -x; }
  if (n.type === 'ParenthesisNode') return numOf(n.content);
  if (n.type === 'OperatorNode' && n.fn === 'divide'){ const a = numOf(n.args[0]), b = numOf(n.args[1]); return a != null && b ? a / b : null; }
  return null;
};
// math.js likes to write exp(x); here it stays a power of e, so that equal powers can meet and cancel
const noExp = n => { const m = n.map(noExp); return m.type === 'FunctionNode' && m.name === 'exp' && m.args.length === 1 ? pow(SY('e'), m.args[0]) : m; };
const simp = n => { try { return noExp(math.simplify(n)); } catch (e){ return n; } };
const hasV = (n, v) => { let f = false; try { n.traverse((q, p, par) => { if (q.type === 'SymbolNode' && q.name === v && !(par && par.type === 'FunctionNode' && p === 'fn')) f = true; }); } catch (e){ f = String(n).includes(v); } return f; };
// tidy the tree for reading: fractions instead of decimals, a minus in front instead of a negative factor
function norm(n){
  if (n.type === 'ParenthesisNode') return norm(n.content);
  const v = numOf(n);
  if (v != null && !Number.isInteger(v)){ const r = rat(v); if (r && Math.abs(r[1]) < 1000) return div(K(r[0]), K(r[1]));
    const q = rat(v * v); if (q && q[0] > 0 && q[0] < 1e4 && q[1] < 1000){ let m = q[0] * q[1], o = 1; for (let k = 2; k * k <= m; k++) while (m % (k * k) === 0){ m /= k * k; o *= k; } const c = rat(o / q[1]); if (m > 1 && m < 1000){ const S = fn('sqrt', K(m)), t = c[0] === 1 ? S : mul(K(c[0]), S), w = c[1] === 1 ? t : div(t, K(c[1])); return v < 0 ? neg(w) : w; } } }
  if (n.type === 'OperatorNode'){
    if (n.fn === 'multiply'){ let A = n.args.map(norm).filter(a => numOf(a) !== 1);
      if (!A.length) return K(1);
      const isNeg = a => (numOf(a) != null && numOf(a) < 0) || (a.type === 'OperatorNode' && a.fn === 'unaryMinus');
      const negs = A.filter(isNeg);
      if (negs.length){ const rest = A.map(a => numOf(a) != null && numOf(a) < 0 ? KN(-numOf(a)) : (a.type === 'OperatorNode' && a.fn === 'unaryMinus') ? a.args[0] : a).filter(a => numOf(a) !== 1);
        const m = rest.length === 0 ? K(1) : rest.length === 1 ? rest[0] : mul(...rest);
        return negs.length % 2 ? neg(m) : m; }
      return mul(...A); }
    if (n.fn === 'divide'){ const A = norm(n.args[0]), B = norm(n.args[1]), vb = numOf(B);
      if (vb === 1) return A;
      if (vb != null && vb < 0) return neg(div(A, KN(-vb)));
      if (numOf(A) === 1 && vb != null && vb !== 1) return div(K(1), B);
      return div(A, B); }
    if (n.fn === 'add' || n.fn === 'subtract'){ const A = norm(n.args[0]), B = norm(n.args[1]), vb = numOf(B);
      if (n.fn === 'add' && vb != null && vb < 0) return sub(A, KN(-vb));
      if (n.fn === 'add' && stripNeg(B) !== B) return sub(A, stripNeg(B));
      if (n.fn === 'add' && numOf(A) === 0) return B;
      if (n.fn === 'subtract' && numOf(B) === 0) return A;
      if (n.fn === 'subtract' && stripNeg(B) !== B) return add(A, stripNeg(B));
      return new math.OperatorNode(n.fn === 'add' ? '+' : '-', n.fn, [A, B]); }
    if (n.fn === 'unaryMinus') return neg(norm(n.args[0]));
    if (n.fn === 'pow') return pow(norm(n.args[0]), norm(n.args[1]));
  }
  if (n.type === 'FunctionNode'){ const A = n.args.map(norm);
    if (A.length === 1 && A[0].type === 'OperatorNode' && A[0].fn === 'unaryMinus'){ if (n.name === 'cos') return fn('cos', A[0].args[0]); if (n.name === 'sin') return neg(fn('sin', A[0].args[0])); }
    return new math.FunctionNode(SY(n.name), A); }
  return n;
}
const stripNeg = x => {
  if (x.type === 'OperatorNode' && x.fn === 'unaryMinus') return x.args[0];
  if (x.type === 'OperatorNode' && x.fn === 'divide'){ const t = stripNeg(x.args[0]); if (t !== x.args[0]) return div(t, x.args[1]); }
  if (x.type === 'OperatorNode' && x.fn === 'multiply'){ const i = x.args.findIndex(a => numOf(a) != null && numOf(a) < 0); if (i >= 0){ const A = x.args.map((a, k) => k === i ? KN(-numOf(a)) : a).filter(a => numOf(a) !== 1); return A.length === 0 ? K(1) : A.length === 1 ? A[0] : mul(...A); } }
  return x;
};
const show = n0 => raw(n0).replace(/\d*\.\d{7,}(?:e[+-]?\d+)?/g, m => { const z = +(+m).toPrecision(6); return String(z); });
const raw = n0 => {
  let n = n0; try { n = norm(n0); } catch (e){ n = n0; }
  let s; try { s = n.toString(); } catch (e){ s = String(n); }
  s = s.replace(/\bexp\(/g, 'e^(').replace(/\^ ?([\wθ.]+) ?\^ ?([\wθ.]+)/g, '^($1^$2)').replace(/-\((\d+(?: \/ \d+)?) \* ([a-zθ])\)/g, '-$1 * $2');
  return s.replace(/\s*\^\s*/g, '^').replace(/\s*\*\s*/g, '·').replace(/\s*\/\s*/g, '/').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
    .replace(/(\d)\s+([a-zA-Z(])/g, '$1$2').replace(/\s*([+−])\s*/g, ' $1 ').replace(/·/g, '·').replace(/\s+/g, ' ').trim();
};
const showF = n => raw(n).replace(/·/g, '*').replace(/−/g, '-');           // the same, in the form the calculator accepts
// rename a one-argument function everywhere, also inside itself: ln(ln(x))
const rename = (n, a, b) => n.type === 'FunctionNode' ? new math.FunctionNode(SY(n.name === a && n.args.length === 1 ? b : n.name), n.args.map(q => rename(q, a, b))) : n.map(q => rename(q, a, b));
const natLog = n => { try { return rename(n, 'ln', 'log'); } catch (e){ return n; } };
/* The four integrals that get their own name because no elementary function does the job. */
const EG = 0.5772156649015329;
const ein = z => { let s = 0, t = 1; for (let k = 1; k < 200; k++){ t *= z / k; s += t / k; if (Math.abs(t / k) < 1e-17 * Math.abs(s)) break; } return s; };   // ∫₀ᶻ (e^t − 1)/t dt
const gaussL = (f, a, b, n = 40) => { let s = 0; const h = (b - a) / n, G = [[-0.9061798459386640, 0.2369268850561891], [-0.5384693101056831, 0.4786286704993665], [0, 0.5688888888888889], [0.5384693101056831, 0.4786286704993665], [0.9061798459386640, 0.2369268850561891]]; for (let i = 0; i < n; i++) for (const [x, w] of G) s += w * f(a + h * (i + (x + 1) / 2)); return s * h / 2; };
const SPEC = {
  Si: x => { if (Math.abs(x) > 40){ if (!isFinite(x)) return Math.sign(x) * Math.PI / 2; const u = x * x, F = (1 - 2 / u + 24 / u ** 2 - 720 / u ** 3) / x, G = (1 - 6 / u + 120 / u ** 2 - 5040 / u ** 3) / u; return Math.sign(x) * Math.PI / 2 - F * Math.cos(x) - G * Math.sin(x); } return gaussL(t => t ? Math.sin(t) / t : 1, 0, x, 20 + Math.ceil(Math.abs(x))); },
  Ci: x => { if (Math.abs(x) > 40){ if (!isFinite(x)) return 0; x = Math.abs(x); const u = x * x, F = (1 - 2 / u + 24 / u ** 2 - 720 / u ** 3) / x, G = (1 - 6 / u + 120 / u ** 2 - 5040 / u ** 3) / u; return F * Math.sin(x) - G * Math.cos(x); } x = Math.abs(x); return x ? EG + Math.log(x) + gaussL(t => t ? (Math.cos(t) - 1) / t : 0, 0, x, 20 + Math.ceil(x)) : -Infinity; },
  Ei: x => x === Infinity ? Infinity : x < -745 ? 0 : x > 709 ? Infinity : x === 0 ? -Infinity : x > -30 && x < 40 ? EG + Math.log(Math.abs(x)) + (x > -5 ? ein(x) : gaussL(t => t ? Math.expm1(t) / t : 1, 0, x, 60)) : (() => { let s = 1, t = 1; for (let k = 1; k < Math.min(200, Math.abs(x)); k++){ const u = t * k / x; if (Math.abs(u) > Math.abs(t)) break; t = u; s += t; } return Math.exp(x) / x * s; })(),
  li: x => x > 0 && x !== 1 ? SPEC.Ei(Math.log(x)) : x === 0 ? 0 : NaN,
  FresnelS: x => { if (Math.abs(x) > 7){ if (Math.abs(x) > 1e60) return Math.sign(x) / 2; const w = Math.PI * x * x, a = w / 2, F = (1 - 3 / w ** 2 + 105 / w ** 4) / (Math.PI * x), G = (1 - 15 / w ** 2 + 945 / w ** 4) / (Math.PI * x * w); return Math.sign(x) / 2 - F * Math.cos(a) - G * Math.sin(a); } return gaussL(t => Math.sin(Math.PI * t * t / 2), 0, x, 20 + Math.ceil(2 * x * x)); },
  FresnelC: x => { if (Math.abs(x) > 7){ if (Math.abs(x) > 1e60) return Math.sign(x) / 2; const w = Math.PI * x * x, a = w / 2, F = (1 - 3 / w ** 2 + 105 / w ** 4) / (Math.PI * x), G = (1 - 15 / w ** 2 + 945 / w ** 4) / (Math.PI * x * w); return Math.sign(x) / 2 + F * Math.sin(a) - G * Math.cos(a); } return gaussL(t => Math.cos(Math.PI * t * t / 2), 0, x, 20 + Math.ceil(2 * x * x)); },
  erfi: x => Math.abs(x) > 27 ? Math.sign(x) * Infinity : 2 / Math.sqrt(Math.PI) * gaussL(t => Math.exp(t * t), 0, x, 30 + Math.ceil(4 * Math.abs(x)))
};
CI.special = SPEC;
const SPN = Object.keys(SPEC), CODE = new WeakMap(), BASE = SPN.map(k => [k, SPEC[k]]);
const evalu = (n, v, x, scope) => {
  try {
    const s = new Map(scope || BASE);  if (scope) SPN.forEach(k => s.set(k, SPEC[k]));
    if (v) s.set(v, x);
    let c = CODE.get(n); if (!c) CODE.set(n, c = natLog(n).compile());
    const y = c.evaluate(s);
    if (typeof y === 'number') return y;
    if (y && typeof y.re === 'number' && Math.abs(y.im) < 1e-12) return y.re;
    return NaN;
  } catch (e){ return NaN; }
};
CI.show = show; CI.showF = showF; CI.eval = (n, v, x) => evalu(n, v, x);
/* The typed expression, in the terms the rules below use: log(x) is base 10 as in the calculator, so it becomes ln(x)/ln(10);
   exp(x) becomes e^x; a variable the person gave a value to becomes that value. */
const parse = (s, v, keep = []) => {
  s = String(s).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt');
  if (!s.trim()) fail('Enter a function of ' + (v || 'x') + ', for example x*e^x.');
  const scope = root.EC && root.EC.scope, n = math.parse(s);
  n.traverse(q => { if (!['OperatorNode', 'FunctionNode', 'SymbolNode', 'ParenthesisNode'].includes(q.type) && !(q.type === 'ConstantNode' && typeof q.value === 'number') || q.type === 'OperatorNode' && !['add', 'subtract', 'multiply', 'divide', 'pow', 'unaryMinus', 'unaryPlus'].includes(q.fn)) fail('Write one function of x here, such as x^2*sin(x), without “=”, a comparison or text.'); });
  const go = q => {
    if (q.type === 'SymbolNode' && q.name !== v && !keep.includes(q.name) && q.name !== 'e' && q.name !== 'pi' && scope && typeof scope.get(q.name) === 'number') return K(scope.get(q.name));
    if (q.type !== 'FunctionNode') return q.map(go);
    const A = q.args.map(go);
    if (q.name === 'log10' || q.name === 'log') return div(fn('ln', A[0]), fn('ln', A[1] || K(10)));
    if (q.name === 'log2') return div(fn('ln', A[0]), fn('ln', K(2)));
    if (q.name === 'exp') return pow(SY('e'), new math.ParenthesisNode(A[0]));
    return new math.FunctionNode(SY(q.name), A);
  };
  return go(n);
};
// the derivative; math.js writes the natural log as log, here it is always ln
const DSPEC = {FresnelS: g => fn('sin', mul(div(SY('pi'), K(2)), pow(g, K(2)))), FresnelC: g => fn('cos', mul(div(SY('pi'), K(2)), pow(g, K(2)))), Si: g => div(fn('sin', g), g), Ci: g => div(fn('cos', g), g), Ei: g => div(pow(SY('e'), g), g), li: g => div(K(1), fn('ln', g)), erf: g => mul(K(2), div(pow(SY('e'), neg(pow(g, K(2)))), fn('sqrt', SY('pi')))), erfi: g => mul(K(2), div(pow(SY('e'), pow(g, K(2))), fn('sqrt', SY('pi'))))};
const deriv0 = (n, v) => rename(simp(math.derivative(natLog(n), v)), 'log', 'ln');
const deriv = (n, v) => {
  // Si, erf, … are held still one at a time and brought in by the chain rule
  const L = [], go = q => { if (q.type === 'FunctionNode' && DSPEC[q.name]){ L.push(q); return SY('zz' + L.length); } return q.map(go); }, m = go(n); if (!L.length) return deriv0(n, v);
  const back = q => q.map ? (q.type === 'SymbolNode' && /^zz\d+$/.test(q.name) ? L[+q.name.slice(2) - 1] : q.map(back)) : q;
  return simp(back(L.reduce((s, q, i) => { const g = unwrap(q.args[0]), d = deriv0(m, 'zz' + (i + 1)); return numOf(d) === 0 ? s : add(s, mul(d, mul(DSPEC[q.name](g), deriv(g, v)))); }, hasV(m, v) ? deriv0(m, v) : K(0))));
};
// replace every occurrence of node `from` by `to`
const subst = (n, from, to) => { const key = show(from); try { return n.transform(q => show(q) === key ? to : q); } catch (e){ return n; } };
const clean = n => { try { return simp(expand(n)); } catch (e){ return n; } };

/* ---------- polynomials in v: coefficients lowest first ---------- */
const trim = c => { let k = c.length - 1; while (k > 0 && Math.abs(c[k]) < 1e-13) k--; return c.slice(0, k + 1); };
const pdeg = c => trim(c).length - 1;
const pEval = (c, x) => c.reduce((s, a, i) => s + a * Math.pow(x, i), 0);
const pMul = (a, b) => { const r = new Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; })); return trim(r); };
const pAdd = (a, b, s = 1) => { const r = []; for (let i = 0; i < Math.max(a.length, b.length); i++) r[i] = (a[i] || 0) + s * (b[i] || 0); return trim(r); };
function pDiv(a, b){ // returns [quotient, remainder]
  a = trim(a); b = trim(b); if (pdeg(b) < 0 || Math.abs(b[pdeg(b)]) < 1e-14) throw new Error('Division by a zero polynomial.');
  const q = new Array(Math.max(1, a.length - b.length + 1)).fill(0); let r = a.slice(); const db = pdeg(b), lb = b[db];
  while (pdeg(r) >= db && pdeg(r) >= 0){ const k = pdeg(r) - db, c = r[pdeg(r)] / lb; q[k] = c; for (let i = 0; i <= db; i++) r[k + i] -= c * b[i]; r = trim(r); if (pdeg(r) === 0 && Math.abs(r[0]) < 1e-13){ r = [0]; break; } }
  return [trim(q), trim(r)];
}
// a polynomial node in v, or null
function poly(n, v){
  if (n.type === 'ConstantNode') return typeof n.value === 'number' ? [n.value] : null;
  if (n.type === 'SymbolNode') return n.name === v ? [0, 1] : null;
  if (n.type === 'ParenthesisNode') return poly(n.content, v);
  if (n.type === 'OperatorNode'){
    const A = n.args.map(a => poly(a, v));
    if (A.some(a => a === null)) return null;
    if (n.fn === 'unaryPlus') return A[0];
    if (n.fn === 'unaryMinus') return A[0].map(x => -x);
    if (n.fn === 'add' || n.fn === 'subtract') return pAdd(A[0], A[1], n.fn === 'add' ? 1 : -1);
    if (n.fn === 'multiply') return pMul(A[0], A[1]);
    if (n.fn === 'divide') return A[1].length === 1 && A[1][0] !== 0 ? A[0].map(x => x / A[1][0]) : null;
    if (n.fn === 'pow'){ const e = numOf(n.args[1]); if (e == null || !Number.isInteger(e) || e < 0 || e > 12) return null; let r = [1]; for (let i = 0; i < e; i++) r = pMul(r, A[0]); return r; }
  }
  return null;
}
CI.poly = poly;
// small fractions read as themselves, decimals only when nothing better fits
const rat = x => {
  if (!isFinite(x)) return null;
  if (Math.abs(x - Math.round(x)) < 1e-10) return [Math.round(x), 1];
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 24; i++){ const a = Math.floor(b); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1]; if (k1 > 4000) return null; if (Math.abs(x - h1 / k1) < 1e-11 * Math.max(1, Math.abs(x))) return [h1, k1]; b = 1 / (b - a); if (!isFinite(b)) return null; }
  return null;
};
const KN = x => { const r = rat(x); return r && Math.abs(r[1]) < 1000 && r[1] !== 1 ? div(K(r[0]), K(r[1])) : K(x); };
const fnum = x => { const q = rat(x); return q && q[1] !== 1 && Math.abs(q[1]) < 1000 ? `${q[0]}/${q[1]}` : String(+x.toPrecision(8)); };
const fmtX = x => (x < 0 ? '−' : '') + fnum(Math.abs(x));
const xpow = (v, k) => k === 0 ? K(1) : k === 1 ? SY(v) : pow(SY(v), K(k));
// "x − 2", "(x + 1/2)" from a root
const factorOf = (v, r) => { const q = rat(r); if (q && q[1] === 1){ return q[0] === 0 ? SY(v) : q[0] > 0 ? sub(SY(v), K(q[0])) : add(SY(v), K(-q[0])); } return sub(SY(v), K(r)); };
const polyNode = (c, v) => { const L = []; c.forEach((a, i) => { if (Math.abs(a) < 1e-13) return; L.push(mul(K(a), xpow(v, i))); }); return L.length ? L.reduce((s, x) => add(s, x)) : K(0); };
const polyText = (c, v) => { const L = []; c.forEach((a, i) => { if (Math.abs(a) < 1e-13) return; const m = Math.abs(a), s = fnum(m); const t = i === 0 ? s : `${s === '1' ? '' : s}${v}${i > 1 ? '^' + i : ''}`; L.push((L.length ? (a < 0 ? ' − ' : ' + ') : (a < 0 ? '−' : '')) + t); }); return L.join('') || '0'; };
CI.polyText = polyText;

/* ---------- the check every answer must pass ---------- */
// differentiate F numerically and compare with f at points where both are finite
function check(F, f, v){
  const h = 1e-6, sc0 = new Map(); let good = 0, seen = 0;
  // a letter without a value is a constant: any value will do for the comparison
  f.traverse((q, p) => { if (q.type === 'SymbolNode' && p !== 'fn' && !['e', 'pi', 'i', v].includes(q.name) && !sc0.has(q.name)) sc0.set(q.name, 1.37 + 0.59 * sc0.size); });
  for (const x of [0.37, 1.13, -0.61, 2.71, -1.94, 3.41, 0.83, -2.37, 1.77, 4.19, 0.11, -0.23, 5.3, -4.7, 7.9]){
    const y = evalu(f, v, x, sc0); if (!isFinite(y)) continue;
    const a = evalu(F, v, x + h, sc0), b = evalu(F, v, x - h, sc0);
    if (!isFinite(a) || !isFinite(b)) continue;
    seen++;
    const d = (a - b) / (2 * h), sc = Math.max(1, Math.abs(y));
    if (Math.abs(d - y) <= 2e-4 * sc) good++;
  }
  return seen >= 2 && good >= seen - 1;
}
CI.check = check;

/* ---------- the working, written the way the panels write it ---------- */
const INT = '∫';
const pw = s => String(s).replace(/\^\(([-\d/.]+)\)/g, '<sup>$1</sup>').replace(/\^(-?\d+(?:\.\d+)?)/g, '<sup>$1</sup>').replace(/<sup>-(\d+)/g, '<sup>−$1');
const eq = s => pw(String(s)).replace(/\*/g, '·');
// written so that it reads one way only: 2/3x → (2/3)x, du/1/3 → du/(1/3), "+ -1/3" → "− 1/3", "- -1" → "+ 1"
const plainer = t => typeof t !== 'string' ? t : t.replace(/(^|[^\d.)\]A-Za-z\/>])([−-]?)(\d+\/\d+)(?=[A-Za-z(√])/g, (m, a, sg, q) => `${a}${sg}(${q})`).replace(/([A-Za-z)>])\/(-?\d+\/\d+)(?![\d(])/g, '$1/($2)').replace(/\+ [−-]\s?(?=[\d(A-Za-z])/g, '− ').replace(/ - -\s?(?=[\d(A-Za-z])/g, ' + ').replace(/ [+−-] 0(?=[)\]]|$| = )/g, '').replace(/ - /g, ' − ');
const S1 = (t, ...l) => [plainer(t), l.filter(x => x != null && x !== '').map(eq).map(plainer)];
const unwrap = n => n && n.type === 'ParenthesisNode' ? unwrap(n.content) : n;
const fail = m => { const e = new Error(m); e.unknown = true; throw e; };

// a linear argument a·v + b
function linArg(n, v){ const c = poly(unwrap(n), v); if (!c || c.length > 2) return null; return {a: c[1] || 0, b: c[0] || 0, node: polyNode(c, v)}; }

// outer functions whose antiderivative with respect to their argument is known
const OUTER = {
  sin: g => neg(fn('cos', g)), cos: g => fn('sin', g), exp: g => fn('exp', g),
  sinh: g => fn('cosh', g), cosh: g => fn('sinh', g),
  tan: g => neg(fn('ln', abs(fn('cos', g)))), cot: g => fn('ln', abs(fn('sin', g))),
  sec: g => fn('ln', abs(add(fn('sec', g), fn('tan', g)))), csc: g => neg(fn('ln', abs(add(fn('csc', g), fn('cot', g))))),
  ln: g => sub(mul(g, fn('ln', g)), g),
  asin: g => add(mul(g, fn('asin', g)), fn('sqrt', sub(K(1), pow(g, K(2))))),
  acos: g => sub(mul(g, fn('acos', g)), fn('sqrt', sub(K(1), pow(g, K(2))))),
  atan: g => sub(mul(g, fn('atan', g)), div(fn('ln', add(K(1), pow(g, K(2)))), K(2))),
  abs: g => div(mul(g, abs(g)), K(2))
};
const NAMES = Object.keys(OUTER).map(k => k + '()').join(', ');

/* the rules that need no substitution: an atom, a power of a linear expression, or f(ax+b) */
function atomInt(n, v){
  n = unwrap(n);
  if (n.type === 'SymbolNode' && n.name === v) return {F: div(pow(SY(v), K(2)), K(2)), steps: [S1('Power rule', `${INT} ${v} d${v} = ${v}^2/2`, `n = 1, so ${v}^(n+1)/(n+1) = ${v}^2/2`)]};
  if (n.type === 'OperatorNode' && n.fn === 'pow'){
    const ex = linArg(n.args[1], v), bs = unwrap(n.args[0]);
    if (ex && ex.a && !hasV(bs, v)){
      const B = numOf(bs);
      if ((bs.type === 'SymbolNode' && bs.name === 'e') || (B != null && Math.abs(B - Math.E) < 1e-12)){
        const F = div(fn('exp', ex.node), K(ex.a));
        return {F, steps: [S1('Exponential rule', `${INT} e^(${show(ex.node)}) d${v}`, `with u = ${show(ex.node)}, du = ${fnum(ex.a)} d${v}`, `${INT} e^u du = e^u, so the answer is e^(${show(ex.node)})/${fnum(ex.a)}`)]};
      }
      if (B != null && B > 0){
        const F = div(pow(bs, ex.node), mul(K(ex.a), fn('ln', bs)));
        return {F, steps: [S1('Exponential rule', `${INT} ${show(bs)}^(${show(ex.node)}) d${v}`, `${INT} a^u du = a^u/ln a with a = ${fnum(B)} and u = ${show(ex.node)}`, `= ${show(F)}`)]};
      }
    }
    const k = numOf(n.args[1]), base = linArg(n.args[0], v);
    if (k != null && base && base.a){
    if (Math.abs(k + 1) < 1e-12){
      const F = div(fn('ln', abs(base.node)), K(base.a));
      return {F, steps: [S1('Logarithm rule', `${INT} ${show(n)} d${v}: the power is −1, so the answer is a logarithm`, `${INT} (1/u) du = ln|u|, with u = ${show(base.node)} and du = ${fnum(base.a)} d${v}`, `= ${show(F)}`)]};
    }
    const F = div(pow(base.node, K(k + 1)), K(base.a * (k + 1)));
    return {F, steps: [S1('Power rule', `${INT} ${show(n)} d${v}`, `raise the power by 1 and divide by the new power: u = ${show(base.node)}, du = ${fnum(base.a)} d${v}`, `${INT} u^${fnum(k)} du = u^${fnum(k + 1)}/${fnum(k + 1)} = ${show(F)}`)]};
    }
  }
  if (n.type === 'OperatorNode' && n.fn === 'divide'){
    const top = numOf(n.args[0]), bt = unwrap(n.args[1]);
    if (top != null && bt.type === 'FunctionNode' && bt.name === 'sqrt'){ const g = linArg(bt.args[0], v);
      if (g && g.a){ const F = mul(K(2 * top / g.a), fn('sqrt', g.node));
        return {F, steps: [S1('Square root rule', `${INT} ${show(n)} d${v}`, `1/√u du = 2√u, with u = ${show(g.node)} and du = ${fnum(g.a)} d${v}`, `= ${show(F)}`)]}; } }
    if (top != null && bt.type === 'FunctionNode' && bt.name === 'sqrt'){ const q = poly(unwrap(bt.args[0]), v);
      if (q && q.length === 3 && Math.abs(q[1]) < 1e-13 && q[2] < 0 && q[0] > 0){ const k = Math.sqrt(-q[2]), a = Math.sqrt(q[0]), F = mul(K(top / k), fn('asin', div(mul(K(k), SY(v)), K(a))));
        return {F, steps: [S1('Standard integral: arcsine', `${INT} ${show(n)} d${v}`, `${INT} du/√(a² − u²) = asin(u/a), with a = ${fnum(a)} and u = ${show(mul(K(k), SY(v)))}`, `= ${show(F)}`)]}; } }
    const bot = linArg(n.args[1], v);
    if (top != null && bot && bot.a) return {F: mul(K(top / bot.a), fn('ln', abs(bot.node))), steps: [S1('Logarithm rule', `${INT} ${show(n)} d${v}`, `a constant over a linear expression: ${fnum(top)}/${fnum(bot.a)} · ln|${show(bot.node)}|`, `= ${show(mul(K(top / bot.a), fn('ln', abs(bot.node))))}`)]};
  }
  if (n.type === 'OperatorNode' && n.fn === 'pow'){
    const g0 = unwrap(n.args[0]), m0 = numOf(n.args[1]);
    if (g0.type === 'FunctionNode' && g0.args.length === 1 && m0 != null){
      const G = linArg(g0.args[0], v);
      if (G && G.a){
        const T = {
          'tan2': {F: sub(fn('tan', G.node), G.node), t: 'tan²u du = tan u − u'},
          'cot2': {F: neg(add(fn('cot', G.node), G.node)), t: 'cot²u du = −cot u − u'},
          'sec2': {F: fn('tan', G.node), t: 'sec²u du = tan u'},
          'csc2': {F: neg(fn('cot', G.node)), t: 'csc²u du = −cot u'},
          'sec3': {F: mul(K(1 / 2), add(mul(fn('sec', G.node), fn('tan', G.node)), fn('ln', abs(add(fn('sec', G.node), fn('tan', G.node)))))), t: 'sec³u du = ½(sec u tan u + ln|sec u + tan u|)'}
        }[g0.name + m0];
        if (T) return {F: mul(K(1 / G.a), T.F), steps: [S1(`Standard integral: ${g0.name}^${m0}`, `${INT} ${show(n)} d${v}`, `with u = ${show(G.node)} and du = ${fnum(G.a)} d${v}`, T.t, `= ${show(mul(K(1 / G.a), T.F))}`)]};
      }
    }
  }
  if (n.type === 'FunctionNode' && n.args.length === 1 && OUTER[n.name]){
    const g = linArg(n.args[0], v); if (!g || !g.a) return null;
    const F = mul(K(1 / g.a), OUTER[n.name](g.node));
    const rule = {sin: 'sin u du = −cos u', cos: 'cos u du = sin u', exp: 'e^u du = e^u', ln: 'ln u du = u ln u − u', tan: 'tan u du = −ln|cos u|', sec: 'sec u du = ln|sec u + tan u|', cot: 'cot u du = ln|sin u|', csc: 'csc u du = −ln|csc u + cot u|', atan: 'atan u du = u atan u − ½ln(1 + u²)', asin: 'asin u du = u asin u + √(1 − u²)', acos: 'acos u du = u acos u − √(1 − u²)', sinh: 'sinh u du = cosh u', cosh: 'cosh u du = sinh u', abs: '|u| du = u|u|/2'}[n.name];
    return {F, steps: [S1(`Standard integral: ${n.name}`, `${INT} ${show(n)} d${v}`, `with u = ${show(g.node)}, du = ${fnum(g.a)} d${v}, so d${v} = du/${fnum(g.a)}`, `${INT} ${rule}`, `= ${show(F)}`)]};
  }
  return null;
}

/* ---------- the rule set ---------- */
function integ(n, v, ctx){
  ctx = ctx || {d: 0};
  if (n.type === 'OperatorNode' && n.fn === 'multiply' && factorsOf(n).some(q => unwrap(q).type === 'OperatorNode' && unwrap(q).fn === 'unaryMinus')) n = norm(n);
  n = unwrap(n);
  if (ctx.d > 6) fail('This one needs more steps than the panel will take.');
  if (!hasV(n, v)) return {F: mul(n, SY(v)), steps: [S1('Constant rule', `${INT} ${show(n)} d${v} = ${show(n)}·${v}`)]};
  if (n.type === 'OperatorNode' && n.fn === 'unaryMinus'){
    const R = integ(n.args[0], v, ctx);
    return {F: neg(R.F), steps: R.steps};
  }
  if (n.type === 'OperatorNode' && (n.fn === 'add' || n.fn === 'subtract')){
    const A = integ(n.args[0], v, ctx), B = integ(n.args[1], v, ctx);
    const F = n.fn === 'add' ? add(A.F, B.F) : sub(A.F, B.F);
    return {F, steps: [S1('Split into terms', `${INT} (${show(n.args[0])}) ${n.fn === 'add' ? '+' : '−'} (${show(n.args[1])}) d${v}: integrate each term on its own`)].concat(A.steps, B.steps)};
  }
  if (n.type === 'OperatorNode' && n.fn === 'multiply'){
    // the constants, those under a fraction bar included: x·(ln x/ln 10) is (1/ln 10)·(x ln x)
    const cs = [], rest = [];
    factorsOf(n).forEach(a => { if (!hasV(a, v)) cs.push(a); else if (a.type === 'OperatorNode' && a.fn === 'divide' && !hasV(a.args[1], v)){ rest.push(a.args[0]); cs.push(div(K(1), a.args[1])); } else rest.push(a); });
    if (cs.length && rest.length){
      const c = cs.reduce((s, a) => mul(s, a)), inner = rest.length === 1 ? rest[0] : rest.reduce((s, a) => mul(s, a));
      const R = integ(inner, v, ctx);
      return {F: mul(c, R.F), steps: [S1('Pull out the constant', `${INT} ${show(c)}·(${show(inner)}) d${v} = ${show(c)}·${INT} (${show(inner)}) d${v}`)].concat(R.steps)};
    }
  }
  if (n.type === 'OperatorNode' && n.fn === 'divide' && !hasV(n.args[1], v)){
    const R = integ(n.args[0], v, ctx);
    return {F: div(R.F, n.args[1]), steps: [S1('Divide by the constant', `${INT} (${show(n.args[0])})/${show(n.args[1])} d${v}`)].concat(R.steps)};
  }
  const a = atomInt(n, v); if (a) return a;
  const memo = ctx.memo = ctx.memo || new Map(), key = v + '|' + raw(n), was = memo.get(key);
  if (was && was.R) return was.R; if (was && was.d <= ctx.d) fail('This one is outside the rules here.');
  if (Date.now() > (ctx.end = ctx.end || Date.now() + 2500)) fail('This one needs more steps than the panel will take.');
  try { const R = rules(n, v, ctx); memo.set(key, {R}); return R; } catch (e){ memo.set(key, {d: ctx.d}); throw e; }
}
function rules(n, v, ctx){
  const pf = rationalInt(n, v, ctx); if (pf) return pf;
  const good = R => R && check(R.F, n, v), rooted = anyNode(n, q => { const r = rootOf(q); return r && hasV(r.q, v); });
  for (const rule of [rootTan, halfRoot, ...(rooted ? [rootFrac] : []), trigInt, specialInt, uSub, expTrig, ...(rooted ? [rootSub, trigSub] : []), sinCosInt, ...(anyNode(n, q => q.type === 'OperatorNode' && q.fn === 'divide' && anyNode(q.args[1], z => z.type === 'OperatorNode' && z.fn === 'add' && anyNode(z, w => w.type === 'OperatorNode' && w.fn === 'pow' && isE(unwrap(w.args[0]))))) ? [expSub] : []), byParts, byPartsPower, hyper, logSub, expSub, halfTan]){ let q = null; try { q = rule(n, v, ctx); } catch (e){} if (good(q)) return q; }
  if ((ctx.ex || 0) < 2){ const ex2 = clean(expand(n)); if (show(ex2) !== show(n)){ const R = integ(ex2, v, {...ctx, ex: (ctx.ex || 0) + 1, d: ctx.d + 1}); return {F: R.F, steps: [S1('Multiply out the brackets', `${INT} ${show(n)} d${v} = ${INT} ${show(ex2)} d${v}`)].concat(R.steps)}; } }
  fail(`This one is outside the rules here (${show(n)}). The panel does the power rule, standard forms, substitutions, by parts, partial fractions, trigonometric integrals and trigonometric substitution. Use the numerical integration for a value between two limits.`);
}
CI.integ = integ;

/* ---------- rational functions: polynomial part and partial fractions ---------- */
const cx = (re, im) => ({re, im});
const cadd = (a, b) => cx(a.re + b.re, a.im + b.im);
const csub = (a, b) => cx(a.re - b.re, a.im - b.im);
const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cabs = a => Math.hypot(a.re, a.im);
// all roots of a polynomial (coefficients lowest first), Durand–Kerner
function roots(c){
  c = trim(c.slice()); const n = c.length - 1; if (n < 1) return [];
  const a = c.map(x => x / c[n]);
  const R = 1 + Math.max(...a.map(Math.abs));
  let z = Array.from({length: n}, (_, i) => cx(R * 0.6 * Math.cos(2 * Math.PI * i / n + 0.4), R * 0.6 * Math.sin(2 * Math.PI * i / n + 0.4)));
  const ev = x => a.reduceRight((s, k) => cadd(cmul(s, x), cx(k, 0)), cx(0, 0));
  for (let it = 0; it < 400; it++){
    let delta = 0;
    z = z.map((zi, i) => { let den = cx(1, 0); z.forEach((zj, j) => { if (i !== j) den = cmul(den, csub(zi, zj)); }); const nz = csub(zi, cdiv(ev(zi), den)); delta = Math.max(delta, cabs(csub(nz, zi))); return nz; });
    if (delta < 1e-14) break;
  }
  return z;
}
const near = (a, b) => Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
// solve A x = b by Gaussian elimination with partial pivoting
function linsolve(A, b){
  const n = A.length, M = A.map((r, i) => r.concat([b[i]]));
  for (let c = 0; c < n; c++){
    let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let i = 0; i < n; i++) if (i !== c){ const k = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= k * M[c][j]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// snap a coefficient to a small fraction when it is one
const snap = x => { const q = rat(x); return q && q[1] <= 999 ? q[0] / q[1] : x; };
// factor a denominator into linear and irreducible quadratic factors with multiplicities
function factorPoly(c, v){
  const R = roots(c), fac = [];
  const used = new Array(R.length).fill(false);
  for (let i = 0; i < R.length; i++){
    if (used[i]) continue;
    const r = R[i];
    if (Math.abs(r.im) < 1e-7 * Math.max(1, Math.abs(r.re))){
      const re = snap(r.re); let k = 1; used[i] = true;
      for (let j = i + 1; j < R.length; j++) if (!used[j] && Math.abs(R[j].im) < 1e-7 && near(R[j].re, re)){ used[j] = true; k++; }
      fac.push({lin: [snap(-re), 1], k, real: re});
    } else {
      let pairs = 1; used[i] = true;
      const re = snap(r.re), im2 = r.re * r.re + r.im * r.im;
      for (let j = i + 1; j < R.length; j++) if (!used[j] && near(R[j].re, r.re) && near(-R[j].im, r.im)){ used[j] = true; pairs++; }
      fac.push({quad: [snap(im2), snap(-2 * r.re), 1], k: Math.max(1, Math.round(pairs / 2)), re: r.re, im: r.im});
    }
  }
  return fac;
}
// the factors as written, (x²+1)²·(x−1), are factored one at a time: that keeps repeated roots exact
function factorNode(n, c, v){
  const L = [];
  const walk = (x, k) => { x = unwrap(x); if (x.type === 'OperatorNode' && x.fn === 'multiply') return x.args.every(a => walk(a, k)); if (x.type === 'OperatorNode' && x.fn === 'pow'){ const e = numOf(x.args[1]); return e != null && Number.isInteger(e) && e > 0 && walk(x.args[0], k * e); } const p = poly(x, v); if (!p) return false; if (pdeg(p) > 0) L.push([p, k]); return true; };
  if (!n || !walk(n, 1) || !L.length) return factorPoly(c, v);
  const out = [];
  L.forEach(([p, k]) => factorPoly(p, v).forEach(f => { const key = f.lin || f.quad, o = out.find(g => { const h = g.lin || g.quad; return h.length === key.length && h.every((z, i) => near(z, key[i])); }); if (o) o.k += f.k * k; else out.push({...f, k: f.k * k}); }));
  return out;
}
const pnorm = (c, k) => { let r = [1]; for (let i = 0; i < k; i++) r = pMul(r, c); return r; };

function rationalInt(n, v, ctx){
  let N0 = unwrap(n);
  if (N0.type === 'OperatorNode' && [N0.args[0], N0.args[1] || N0.args[0]].some(q => { q = unwrap(q); return q.type === 'OperatorNode' && hasV(q, v) && anyNode(q, z => z.type === 'OperatorNode' && z.fn === 'divide' && hasV(z.args[1], v)); })){ const one = oneFraction(N0, v); if (one) N0 = unwrap(one); }
  let P, Q;
  if (N0.type === 'OperatorNode' && N0.fn === 'divide'){ P = poly(unwrap(N0.args[0]), v); Q = poly(unwrap(N0.args[1]), v); }
  else { P = poly(N0, v); Q = [1]; }
  if (!P || !Q) return null;
  P = trim(P); Q = trim(Q);
  if (pdeg(Q) === 0){ const R = integ(mul(K(P[0] / Q[0]), Q.length === 1 ? K(1) : polyNode(Q, v)), v, ctx); return R; }
  const steps = [], parts = [];
  let rest = P;
  if (pdeg(P) >= pdeg(Q)){
    const [q, r] = pDiv(P, Q);
    steps.push(S1('Divide first: the top has degree ' + pdeg(P) + ', the bottom has degree ' + pdeg(Q), `(${polyText(P, v)}) ÷ (${polyText(Q, v)}) = ${polyText(q, v)} with remainder ${polyText(r, v)}`, `${polyText(P, v)}/(${polyText(Q, v)}) = ${polyText(q, v)} + (${polyText(r, v)})/(${polyText(Q, v)})`));
    for (let i = 0; i < q.length; i++) if (Math.abs(q[i]) > 1e-13) parts.push(i === 0 ? mul(K(q[i]), SY(v)) : mul(K(q[i] / (i + 1)), pow(SY(v), K(i + 1))));
    rest = r;
  }
  if (pdeg(rest) < 0 || rest.every(x => Math.abs(x) < 1e-13)) return {F: parts.length ? parts.reduce((a, b) => add(a, b)) : K(0), steps: steps.length ? steps : [S1('Polynomial', `${INT} ${show(n)} d${v}`)]};
  const fac = factorNode(N0.type === 'OperatorNode' && N0.fn === 'divide' ? N0.args[1] : null, Q, v);
  // unknowns: linear factor of multiplicity k has k constants; quadratic factor has one linear numerator
  const terms = []; let nx = 0;
  fac.forEach(f => {
    const others = pDiv(Q, pnorm(f.lin || f.quad, f.k))[0];
    if (f.lin) for (let j = 1; j <= f.k; j++){ terms.push({poly: pMul(others, pnorm(f.lin, f.k - j)), idx: [nx++], fac: f, j}); }
    else for (let j = 1; j <= f.k; j++){ const o2 = pMul(others, pnorm(f.quad, f.k - j)); terms.push({poly: pMul(o2, [0, 1]), idx: [nx++], fac: f, j}, {poly: o2, idx: [nx++], fac: f, j, c: true}); }
  });
  const A = Array.from({length: nx}, () => new Array(nx).fill(0)), b = new Array(nx).fill(0);
  terms.forEach(t => { t.poly.forEach((co, d) => { if (d < nx) A[d][t.idx[0]] += co; }); });
  for (let d = 0; d < nx; d++) b[d] = rest[d] || 0;
  const sol = linsolve(A, b);
  if (!sol) fail('The partial fractions for this denominator could not be worked out.');
  terms.forEach(t => { t.c0 = snap(sol[t.idx[0]]); });
  // write the decomposition out
  const deco = [];
  terms.forEach((t, i) => {
    const den = pnorm(t.fac.lin || t.fac.quad, t.j);
    if (t.fac.lin) deco.push(`(${fnum(t.c0)})/(${polyText(den, v)})`);
    else if (!t.c) deco.push(`(${fnum(t.c0)}${v} + ${fnum((terms[i + 1] || {c0: 0}).c0)})/(${polyText(den, v)})`);
  });
  steps.push(S1('Partial fractions: the bottom factors as ' + fac.map(f => `(${polyText(f.lin || f.quad, v)})${f.k > 1 ? '^' + f.k : ''}`).join(''), `${polyText(rest, v)}/(${polyText(Q, v)}) = ${deco.join(' + ')}`));
  // integrate each piece
  terms.forEach((t, i) => {
    if (t.c) return;
    const nxt = t.fac.quad ? (terms[i + 1] || {c0: 0}).c0 : 0;
    if (Math.abs(t.c0) < 1e-13 && Math.abs(nxt) < 1e-13) return;
    if (t.fac.lin){
      const r = -t.fac.lin[0];
      const F = t.j === 1 ? mul(K(t.c0), fn('ln', abs(sub(SY(v), K(r))))) : div(K(t.c0), mul(K(1 - t.j), pow(sub(SY(v), K(r)), K(t.j - 1))));
      parts.push(F);
      steps.push(S1(t.j === 1 ? `Term ${i + 1}: a constant over a linear factor` : `Term ${i + 1}: a constant over a repeated linear factor`, `${INT} ${fnum(t.c0)}/(${v} ${r >= 0 ? '−' : '+'} ${fnum(Math.abs(r))})${t.j > 1 ? '^' + t.j : ''} d${v} = ${show(F)}`));
    } else {
      const bb = t.fac.quad[1], cc = t.fac.quad[0], B = t.c0, C = nxt;
      const disc = 4 * cc - bb * bb;
      if (disc <= 1e-12) fail('A quadratic factor with no real roots turned out to have one.');
      const half = B / 2, rem = C - half * bb;
      let F = K(0); const L = [];
      if (t.j > 1){ // (Bx + C)/q^j: the 2x + b part is a power, the rest comes down one power at a time
        const q0 = polyNode(t.fac.quad, v), qt = polyText(t.fac.quad, v), lin2 = add(mul(K(2), SY(v)), K(bb));
        if (Math.abs(half) > 1e-13){ const t1 = div(K(half / (1 - t.j)), pow(q0, K(t.j - 1))); F = add(F, t1); L.push(`${INT} ${fnum(half)}(2${v} + ${fnum(bb)})/(${qt})^${t.j} d${v} = ${show(t1)}`); }
        if (Math.abs(rem) > 1e-13){
          let I = mul(K(2 / Math.sqrt(disc)), fn('atan', div(lin2, K(Math.sqrt(disc)))));
          for (let j = 2; j <= t.j; j++) I = add(div(lin2, mul(K((j - 1) * disc), pow(q0, K(j - 1)))), mul(K(2 * (2 * j - 3) / ((j - 1) * disc)), I));
          const t2 = mul(K(rem), I); F = add(F, t2);
          L.push(`reduction formula, with q = ${qt} and D = 4c − b² = ${fnum(disc)}: ${INT} d${v}/q^j = (2${v} + b)/((j − 1)·D·q^(j−1)) + 2(2j − 3)/((j − 1)·D) · ${INT} d${v}/q^(j−1)`, `${INT} ${fnum(rem)}/(${qt})^${t.j} d${v} = ${show(t2)}`); }
        parts.push(F); steps.push(S1('Term ' + (i + 1) + ': a repeated quadratic factor', ...L)); return;
      }
      if (Math.abs(half) > 1e-13){ const t1 = mul(K(half), fn('ln', polyNode(t.fac.quad, v))); F = add(F, t1); L.push(`${INT} ${fnum(half)}(2${v} ${bb >= 0 ? '+' : '−'} ${fnum(Math.abs(bb))})/(${polyText(t.fac.quad, v)}) d${v} = ${show(t1)}`); }
      if (Math.abs(rem) > 1e-13){ const k2 = 2 * rem / Math.sqrt(disc), arg = div(add(mul(K(2), SY(v)), K(bb)), K(Math.sqrt(disc))); const t2 = mul(K(k2), fn('atan', arg)); F = add(F, t2); L.push(`${INT} ${fnum(rem)}/(${polyText(t.fac.quad, v)}) d${v} = ${show(t2)}`); }
      parts.push(F);
      steps.push(S1('Term ' + (i + 1) + ': a linear top over an irreducible quadratic', `split ${fnum(B)}${v} ${C >= 0 ? '+' : '−'} ${fnum(Math.abs(C))} into ${fnum(half)}·(2${v} ${bb >= 0 ? '+' : '−'} ${fnum(Math.abs(bb))}) ${rem >= 0 ? '+' : '−'} ${fnum(Math.abs(rem))}`, ...L));
    }
  });
  const F = parts.length ? parts.reduce((a, b) => add(a, b)) : K(0);
  return {F, steps};
}

/* ---------- trigonometric integrals ---------- */
const binom = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
const flatten = n => { n = unwrap(n); const out = []; const walk = (x, s) => { x = unwrap(x); if (x.type === 'OperatorNode' && x.fn === 'add'){ walk(x.args[0], s); walk(x.args[1], s); } else if (x.type === 'OperatorNode' && x.fn === 'subtract'){ walk(x.args[0], s); walk(x.args[1], -s); } else if (x.type === 'OperatorNode' && x.fn === 'unaryMinus'){ walk(x.args[0], -s); } else out.push({node: x, s}); }; walk(n, 1); return out; };
function expand(n, d = 0){
  n = unwrap(n); if (d > 6 || n.type !== 'OperatorNode') return n;
  if (n.fn === 'multiply'){
    let terms = [K(1)];
    n.args.forEach(f => { const A = flatten(expand(f, d + 1)), out = []; terms.forEach(t => A.forEach(a => out.push(a.s > 0 ? mul(t, a.node) : neg(mul(t, a.node))))); terms = out; });
    return terms.reduce((a, b) => add(a, b));
  }
  if (n.fn === 'add' || n.fn === 'subtract') return new math.OperatorNode(n.fn === 'add' ? '+' : '-', n.fn, [expand(n.args[0], d + 1), expand(n.args[1], d + 1)]);
  if (n.fn === 'unaryMinus') return neg(expand(n.args[0], d + 1));
  return n;
}
const factorsOf = n => { n = unwrap(n); const out = []; const walk = x => { x = unwrap(x); if (x.type === 'OperatorNode' && x.fn === 'multiply') x.args.forEach(walk); else out.push(x); }; walk(n); return out; };
const trigPow = f => {
  f = unwrap(f);
  if (f.type === 'FunctionNode' && ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].includes(f.name) && f.args.length === 1) return {f: f.name, m: 1, arg: f.args[0]};
  if (f.type === 'OperatorNode' && f.fn === 'pow' && unwrap(f.args[0]).type === 'FunctionNode'){ const g = unwrap(f.args[0]), m = numOf(f.args[1]); if (g.args.length === 1 && ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].includes(g.name) && m != null && Number.isInteger(m) && m >= 0) return {f: g.name, m, arg: g.args[0]}; }
  return null;
};
const dbl = g => mul(K(2), g);
// sin^m u or cos^m u with m even, by the half-angle formula
function halfAngle(f, m, g){
  const u = fn('cos', dbl(g)), h = m / 2, terms = [];

  for (let j = 0; j <= h; j++){ const c = binom(h, j) * (f === 'sin' && j % 2 ? -1 : 1); terms.push(mul(K(c), j === 0 ? K(1) : (j === 1 ? u : pow(u, K(j))))); }
  return div(terms.reduce((a, b) => add(a, b)), K(Math.pow(2, h)));
}
// sin^m u = sin u (1 − cos²u)^((m−1)/2), and the same for cos with sin
function oddSplit(f, m, g){
  const other = f === 'sin' ? 'cos' : 'sin', h = (m - 1) / 2, terms = [];
  for (let j = 0; j <= h; j++){ const c = binom(h, j) * (j % 2 ? -1 : 1); terms.push(mul(K(c), pow(fn(other, g), K(2 * j)))); }
  return mul(fn(f, g), terms.reduce((a, b) => add(a, b)));
}
function trigInt(n, v, ctx){
  const F = factorsOf(n), T = F.map(trigPow);
  if (T.every(x => x) && T.length){
    const args = T.map(x => show(simp(x.arg)));
    const same = args.every(a => a === args[0]);
    const g = linArg(T[0].arg, v);
    if (same && g && g.a && (ctx.rw || 0) < 4){
      const sin = T.filter(x => x.f === 'sin').reduce((s, x) => s + x.m, 0), cos = T.filter(x => x.f === 'cos').reduce((s, x) => s + x.m, 0), tan = T.filter(x => x.f === 'tan').reduce((s, x) => s + x.m, 0), sec = T.filter(x => x.f === 'sec').reduce((s, x) => s + x.m, 0);
      let re = null, why = '';
      if (sin + cos === T.reduce((s, x) => s + x.m, 0) && (sin > 1 || cos > 1)){
        if (cos % 2 === 1 && cos > 0){ re = T.reduce((s, x) => mul(s, x.f === 'cos' ? (x.m === 1 ? fn('cos', x.arg) : oddSplit('cos', x.m, x.arg)) : (x.m === 1 ? fn('sin', x.arg) : pow(fn('sin', x.arg), K(x.m)))), K(1)); why = 'the odd power of cos gives du = cos u du, so the rest is written in sin u'; }
        else if (sin % 2 === 1 && sin > 0){ re = T.reduce((s, x) => mul(s, x.f === 'sin' ? (x.m === 1 ? fn('sin', x.arg) : oddSplit('sin', x.m, x.arg)) : (x.m === 1 ? fn('cos', x.arg) : pow(fn('cos', x.arg), K(x.m)))), K(1)); why = 'the odd power of sin gives du = sin u du, so the rest is written in cos u'; }
        else { re = T.reduce((s, x) => mul(s, x.m % 2 === 0 ? halfAngle(x.f, x.m, x.arg) : (x.m === 1 ? fn(x.f, x.arg) : pow(fn(x.f, x.arg), K(x.m)))), K(1)); why = 'both powers are even: use sin²u = (1 − cos 2u)/2 and cos²u = (1 + cos 2u)/2'; }
      } else if (T.length === 1 && tan > 1 && tan % 2 === 0 && (ctx.rw || 0) < 4){
        const g2 = T[0].arg, h = tan / 2, terms = [];
        for (let j = 0; j <= h; j++) terms.push(mul(K(binom(h, j) * (j % 2 ? -1 : 1)), j === 0 ? K(1) : pow(fn('sec', g2), K(2 * j))));
        const R = integ(clean(terms.reduce((a, b) => add(a, b))), v, {...ctx, rw: (ctx.rw || 0) + 1, d: ctx.d + 1});
        return {F: R.F, steps: [S1('Rewrite the tangent', `${INT} ${show(n)} d${v}`, `tan²u = sec²u − 1, used ${h} time${h > 1 ? 's' : ''}`, `= ${INT} ${show(clean(terms.reduce((a, b) => add(a, b))))} d${v}`)].concat(R.steps)};
      } else if (tan + sec === T.reduce((s, x) => s + x.m, 0) && (tan > 1 || sec > 1)){
        if (sec % 2 === 0 && sec > 0){ re = T.reduce((s, x) => mul(s, x.f === 'sec' ? (x.m === 1 ? fn('sec', x.arg) : mul(pow(fn('sec', x.arg), K(x.m - 2)), add(K(1), pow(fn('tan', x.arg), K(2))))) : (x.m === 1 ? fn('tan', x.arg) : pow(fn('tan', x.arg), K(x.m)))), K(1)); why = 'the even power of sec gives du = sec²u du, and sec²u = 1 + tan²u'; }
        else if (tan % 2 === 1 && tan > 0){ re = T.reduce((s, x) => mul(s, x.f === 'tan' ? (x.m === 1 ? fn('tan', x.arg) : mul(fn('tan', x.arg), pow(add(pow(fn('sec', x.arg), K(2)), K(-1)), K((x.m - 1) / 2)))) : (x.m === 1 ? fn('sec', x.arg) : pow(fn('sec', x.arg), K(x.m)))), K(1)); why = 'the odd power of tan gives du = sec u tan u du, and tan²u = sec²u − 1'; }
      }
      if (re){
        const R = integ(clean(re), v, {...ctx, rw: (ctx.rw || 0) + 1, d: ctx.d + 1});
        return {F: R.F, steps: [S1('Rewrite the trigonometric integral', `${INT} ${show(n)} d${v}`, `${why}`, `= ${INT} ${show(clean(re))} d${v}`)].concat(R.steps)};
      }
    }
    // sin A cos B and the like: product to sum
    if (!same && T.length === 2 && T[0].m === 1 && T[1].m === 1 && (ctx.rw || 0) < 4){
      const A = T[0].arg, B = T[1].arg, p = add(A, B), q = sub(A, B);
      const pair = {sin: {sin: s => div(sub(fn('cos', q), fn('cos', p)), K(2)), cos: s => div(add(fn('sin', p), fn('sin', q)), K(2))}, cos: {sin: s => div(add(fn('sin', p), fn('sin', q)), K(2)), cos: s => div(add(fn('cos', q), fn('cos', p)), K(2))}};
      const re = pair[T[0].f][T[1].f]();
      const R = integ(expand(re), v, {...ctx, rw: (ctx.rw || 0) + 1, d: ctx.d + 1});
      return {F: R.F, steps: [S1('Product to sum', `${INT} ${show(n)} d${v}`, `with A = ${show(A)}, B = ${show(B)}: ${T[0].f} A · ${T[1].f} B = ${show(re)}`, `= ${INT} ${show(expand(re))} d${v}`)].concat(R.steps)};
    }
  }
  return null;
}

/* ---------- u-substitution ---------- */
// n/du with the common factors cancelled: each side as a coefficient and powers of its factors
function quotient(n, du){
  const M = new Map(); let c = 1;
  const put = (x, e) => { x = unwrap(x); const k = numOf(x);
    if (k != null){ c *= Math.pow(k, e); return; }
    if (x.type === 'OperatorNode'){
      if (x.fn === 'multiply') return x.args.forEach(a => put(a, e));
      if (x.fn === 'divide'){ put(x.args[0], e); return put(x.args[1], -e); }
      if (x.fn === 'unaryMinus'){ c *= Math.pow(-1, e); return put(x.args[0], e); }
      if (x.fn === 'pow'){ const p = numOf(x.args[1]); if (p != null && Number.isInteger(p)) return put(x.args[0], e * p); }
    }
    if (x.type === 'FunctionNode' && x.name === 'sqrt') return put(x.args[0], e / 2);
    const key = show(x), o = M.get(key) || {x, e: 0}; o.e += e; M.set(key, o); };
  put(n, 1); put(du, -1);
  if (!isFinite(c)) return null;
  const P = s => [...M.values()].filter(o => o.e * s > 1e-12).map(o => Math.abs(o.e) === 1 ? o.x : Math.abs(o.e) === 0.5 ? fn('sqrt', o.x) : pow(o.x, K(Math.abs(o.e))));
  const up = P(1), dn = P(-1), top = c !== 1 || !up.length ? mul(K(c), ...up) : mul(...up);
  return dn.length ? div(top, mul(...dn)) : top;
}
function candidates(n, v){
  const out = [], seen = new Set();
  const push = x => { const k = show(x); if (!seen.has(k) && hasV(x, v)){ seen.add(k); out.push(x); } };
  const walk = x => {
    x = unwrap(x);
    if (x.type === 'OperatorNode'){
      if (x.fn === 'pow'){ push(unwrap(x.args[0])); push(unwrap(x.args[1])); push(x); }
      if (x.fn === 'divide') push(unwrap(x.args[1]));
      x.args.forEach(walk);
    } else if (x.type === 'FunctionNode'){ if (x.args.length === 1){ push(x.args[0]); push(x); } x.args.forEach(walk); }
    else if (x.type === 'OperatorNode') x.args.forEach(walk);
  };
  factorsOf(n).forEach(f => { const p = poly(f, v); if (p && pdeg(p) >= 1) push(f); walk(f); });
  return out;
}
function uSub(n, v, ctx){
  if (ctx.d > 5) return null;
  for (const u of candidates(n, v)){
    if (show(u) === v) continue;
    let du; try { du = deriv(u, v); } catch (e){ continue; }
    if (!hasV(du, v) && numOf(du) === 0) continue;
    // everything left must be a function of u alone; math.js may cancel more, or the factors may
    const U = new math.SymbolNode('u'); let R = null, qU = null;
    for (const make of [() => simp(div(n, du)), () => quotient(n, du), () => quotient(simp(n), du)]){
      try { const q = make(); if (!q) continue; qU = clean(subst(q, u, U)); if (hasV(qU, v)) continue; R = integ(qU, 'u', {...ctx, d: ctx.d + 1, rw: ctx.rw}); break; } catch (e){ R = null; }
    }
    if (!R) continue;
    const F = subst(R.F, U, u);
    if (hasV(F, 'u')) continue;
    const back = `every u becomes ${show(u)}: ${show(F).split('u').join('(' + show(u) + ')')}`;
    const head = [S1('Substitution', `${INT} ${show(n)} d${v}`, `let u = ${show(u)}, so du = ${show(du)} d${v}`, `the integral becomes ${INT} ${show(qU)} du`)];
    return {F, steps: head.concat(R.steps, [S1('Put u back', back, `= ${show(F)}`)])};
  }
  return null;
}

/* ---------- substitutions that change the variable ---------- */
const swap = (n, f) => { const go = q => { const w = f(q); return w || q.map(go); }; return go(n); };
const anyNode = (n, f) => { let hit = null; n.traverse(q => { if (!hit && f(q)) hit = q; }); return hit; };
const isE = n => n.type === 'SymbolNode' && n.name === 'e';
// √q written as sqrt(q) or q^(k/2): → {q, p: the power of √q}
const rootOf = q => { if (q.type === 'FunctionNode' && q.name === 'sqrt') return {q: unwrap(q.args[0]), p: 1}; if (q.type === 'OperatorNode' && q.fn === 'pow'){ const k = numOf(q.args[1]); if (k != null && Number.isInteger(2 * k) && !Number.isInteger(k)) return {q: unwrap(q.args[0]), p: 2 * k}; } return null; };
const fresh = v => v === 'x' || v === 'u' ? 't' : v === 't' ? 'w' : 'z';
// change of variable: integrate T(t) in t, then put the old variable back with `back`
function change(n, v, ctx, t, T, title, lines, back){
  if (hasV(T, v)) return null;
  const G = clean(T), R = integ(G, t, {...ctx, d: ctx.d + 1, rw: 0});
  const F = simp(back(R.F)); if (hasV(F, t) && t !== v) return null;
  return {F, steps: [S1(title, `${INT} ${show(n)} d${v}`, ...lines, `= ${INT} ${show(G)} d${t}`)].concat(R.steps, [S1('Back to ' + v, `= ${show(F)}`)])};
}
const setV = (n, v, to) => swap(n, q => q.type === 'SymbolNode' && q.name === v ? to : null);

// tan(g)^(p/q) and cot(g)^(p/q): one letter for the whole root
function rootTan(n, v, ctx){
  let x = unwrap(n), s = 1; if (x.type === 'OperatorNode' && x.fn === 'divide' && numOf(x.args[0]) === 1){ s = -1; x = unwrap(x.args[1]); }
  let p = 1, q = 1, b = x; if (x.type === 'FunctionNode' && x.name === 'sqrt'){ q = 2; b = unwrap(x.args[0]); } else if (x.type === 'OperatorNode' && x.fn === 'pow'){ const k = numOf(x.args[1]); b = unwrap(x.args[0]); if (k == null) return null; for (q = 2; q < 7 && Math.abs(k * q - Math.round(k * q)) > 1e-9; q++); p = Math.round(k * q); if (q > 6 || p % q === 0) return null; } else return null;
  if (b.type !== 'FunctionNode' || !['tan', 'cot'].includes(b.name)) return null; p *= s; const g = linArg(b.args[0], v); if (!g || !g.a || Math.abs(p) > 6) return null;
  const t = fresh(v), T = SY(t), c = b.name === 'cot' ? -1 : 1, e = p + q - 1, top = mul(K(c * q / g.a), e > 0 ? pow(T, K(e)) : K(1)), bot = add(K(1), pow(T, K(2 * q)));
  const G = e < 0 ? div(K(c * q / g.a), mul(pow(T, K(-e)), bot)) : e === 0 ? div(K(c * q / g.a), bot) : div(top, bot), B = show(b), rt = q === 2 ? `sqrt(${B})` : `${B}^(1/${q})`;
  return change(n, v, ctx, t, G, 'Substitute the whole root', [`${t} = ${rt}`, `${t}^${q} = ${B}`, `d${v} = ${c < 0 ? '−' : ''}(${q}${t}${q > 2 ? '^' + (q - 1) : ''})/(${g.a === 1 ? '' : show(K(g.a)) + '·'}(1 + ${t}^${2 * q})) d${t}`], F => setV(F, t, q === 2 ? fn('sqrt', b) : pow(b, div(K(1), K(q)))));
}
// A(1 ± cos g), A(1 ± sin g): the half angle removes the root; sin g is cos(g − π/2)
function oneTrig(n, v){
  n = unwrap(n); if (n.type !== 'OperatorNode' || !['add', 'subtract'].includes(n.fn) || n.args.length !== 2) return null; let A = null, B = null, w = null;
  n.args.forEach((q, i) => { const s = i && n.fn === 'subtract' ? -1 : 1, k = numOf(q); if (k != null){ A = s * k; return; } let c = s, u = unwrap(q); if (u.type === 'OperatorNode' && u.fn === 'unaryMinus'){ c = -c; u = unwrap(u.args[0]); } if (u.type === 'OperatorNode' && u.fn === 'multiply' && u.args.length === 2 && numOf(u.args[0]) != null){ c *= numOf(u.args[0]); u = unwrap(u.args[1]); } if (u.type === 'FunctionNode' && ['sin', 'cos'].includes(u.name)){ w = u; B = c; } });
  if (!w || A == null || A <= 0 || Math.abs(Math.abs(B) - A) > 1e-12) return null; const g = linArg(w.args[0], v); return g && g.a ? {A, s: Math.sign(B), f: w.name, g} : null;
}
function halfRoot(n, v){
  const x = unwrap(n), sq = q => { q = unwrap(q); return q.type === 'FunctionNode' && q.name === 'sqrt' ? oneTrig(q.args[0], v) : null; }, G = o => show(o.g.node), pm = o => o.s > 0 ? '+' : '−', half = o => { const g = o.f === 'cos' ? o.g.node : sub(o.g.node, div(SY('pi'), K(2))); return div(g, K(2)); };
  const say = o => { const h = show(half(o)); return [...(o.f === 'sin' ? [`sin(${G(o)}) = cos(${G(o)} − π/2)`] : []), o.s > 0 ? `1 + cos(u) = 2 cos²(u/2)` : `1 − cos(u) = 2 sin²(u/2)`, `with u/2 = ${h}`]; };
  let o = sq(x); if (o){ // ∫√(1 + cos g) = 2 sin g/√(1 + cos g), good for every sign
    const g = o.g.node, k = K(2 * Math.sqrt(o.A) / o.g.a), one = fn(o.f, g), co = fn(o.f === 'cos' ? 'sin' : 'cos', g), sg = o.f === 'cos' ? o.s : -o.s, R = fn('sqrt', o.s > 0 ? add(K(1), one) : sub(K(1), one)), F = clean(div(mul(K(sg), k, co), R)), t = o.f === 'cos' ? 'sin' : 'cos';
    return {F, steps: [S1('Multiply top and bottom by the matching root', `${show(R)} = sqrt(1 − ${o.f}(${G(o)})^2)/sqrt(1 ${o.s > 0 ? '−' : '+'} ${o.f}(${G(o)}))`, `1 − ${o.f}(${G(o)})^2 = ${t}(${G(o)})^2`), S1('Substitute', `w = 1 ${o.s > 0 ? '−' : '+'} ${o.f}(${G(o)})`, `the top is dw times a constant, which leaves 1/sqrt(w)`, `${INT} 1/sqrt(w) dw = 2 sqrt(w)`), S1('Write it with the first root', `sqrt(w) = abs(${t}(${G(o)}))/${show(R)}`, `= ${show(F)}`)]}; }
  if (x.type !== 'OperatorNode' || x.fn !== 'divide') return null; const top = unwrap(x.args[0]);
  o = sq(x.args[1]); if (o && !hasV(top, v)){ const h = half(o), T = o.s > 0 ? fn('tan', h) : fn('cot', h), F = clean(mul(top, div(mul(K(o.s), fn('sqrt', K(2))), K(o.g.a * Math.sqrt(o.A))), fn('ln', add(T, fn('sqrt', add(pow(T, K(2)), K(1)))))));
    return {F, steps: [S1('Half angle', ...say(o)), S1('The root is gone', o.s > 0 ? '1/sqrt(1 + cos(u)) = 1/(sqrt(2) abs(cos(u/2)))' : '1/sqrt(1 − cos(u)) = 1/(sqrt(2) abs(sin(u/2)))'), S1('Substitute', `w = ${o.s > 0 ? 'tan' : 'cot'}(u/2)`, `${INT} 1/sqrt(w^2 + 1) dw = ln(w + sqrt(w^2 + 1))`, `= ${show(F)}`)]}; }
  o = oneTrig(x.args[1], v); const L = o && poly(top, v); if (o && L && L.length === 2){ const h = half(o), a = o.g.a, T = o.s > 0 ? fn('tan', h) : fn('cot', h), F = clean(add(mul(K(o.s / (a * o.A)), top, T), mul(K(2 * L[1] / (a * a * o.A)), fn('ln', abs(fn(o.s > 0 ? 'cos' : 'sin', h))))));
    return {F, steps: [S1('Half angle', ...say(o)), S1('By parts', `u = ${show(top)}`, `dv = 1/(${show(unwrap(x.args[1]))}) d${v}`, `v = ${show(clean(mul(K(o.s / (a * o.A)), T)))}`, `du = ${show(K(L[1]))} d${v}`), S1('u v − ∫ v du', o.s > 0 ? '∫ tan(w) dw = −ln(abs(cos(w)))' : '∫ cot(w) dw = ln(abs(sin(w)))', `= ${show(F)}`)]}; }
  return null;
}
// √((a x + b)/(c x + d)): one letter for the whole root
function rootFrac(n, v, ctx){
  let R = null; n.traverse(q => { const r = rootOf(q); if (r && r.q.type === 'OperatorNode' && r.q.fn === 'divide' && hasV(r.q, v)) R = R || r.q; }); if (!R) return null; const P = linArg(R.args[0], v), Q = linArg(R.args[1], v); if (!P || !Q || !Q.a) return null;
  const t = fresh(v), T = SY(t), t2 = pow(T, K(2)), D = sub(mul(K(Q.a), t2), K(P.a)), X = div(sub(K(P.b), mul(K(Q.b), t2)), D), w = P.a * Q.b - P.b * Q.a; if (!w) return null;
  const body = swap(n, q => { const r = rootOf(q); return r && show(r.q) === show(R) ? (r.p > 0 ? pow(T, K(r.p)) : div(K(1), pow(T, K(-r.p)))) : q.type === 'SymbolNode' && q.name === v ? X : null; }), G = oneFraction(mul(body, div(mul(K(2 * w), T), pow(D, K(2)))), t); if (!G) return null;
  return change(n, v, ctx, t, G, 'Substitute the whole root', [`${t} = sqrt(${show(R)})`, `${v} = ${show(clean(X))}`, `d${v} = ${show(clean(div(mul(K(2 * w), T), pow(D, K(2)))))} d${t}`], F => setV(F, t, fn('sqrt', R)));
}

// integrals that define a function of their own
function specialInt(n, v){
  n = unwrap(n); const x = SY(v), said = (F, name, def) => ({F, steps: [S1('No elementary antiderivative', `${INT} ${show(n)} d${v} cannot be written with ordinary functions, so the answer uses ${name}`, `definition: ${def}`, `= ${show(F)}`)]});
  if (n.type === 'OperatorNode' && n.fn === 'pow' && isE(unwrap(n.args[0]))){ const c = poly(unwrap(n.args[1]), v);
    if (c && c.length === 3){ const [C, B, A] = c, k = Math.sqrt(Math.abs(A)), arg = add(mul(K(k), x), K(B / (2 * k) * Math.sign(A))), sc = Math.exp(C - B * B / (4 * A)), nm = A < 0 ? 'erf' : 'erfi';
      const F = mul(K(sc / (2 * k)), mul(fn('sqrt', SY('pi')), fn(nm, A < 0 ? sub(mul(K(k), x), K(B / (2 * k))) : arg)));
      return said(F, A < 0 ? 'the error function erf' : 'the imaginary error function erfi', A < 0 ? 'erf(z) = (2/√π) ∫₀ᶻ e^(−t²) dt' : 'erfi(z) = (2/√π) ∫₀ᶻ e^(t²) dt'); } }
  if (n.type === 'FunctionNode' && ['sin', 'cos'].includes(n.name)){ const c = poly(unwrap(n.args[0]), v); if (c && c.length === 3 && !c[0] && !c[1]){ const a = Math.abs(c[2]), S = n.name === 'sin', w = fn('sqrt', div(K(2 * a), SY('pi'))), F0 = div(fn(S ? 'FresnelS' : 'FresnelC', mul(w, x)), w), F = S && c[2] < 0 ? neg(F0) : F0; return said(F, `the Fresnel integral ${S ? 'S' : 'C'}`, `Fresnel${S ? 'S' : 'C'}(z) = ∫₀ᶻ ${n.name}(πt²/2) dt`); } }
  if (n.type === 'OperatorNode' && n.fn === 'divide'){ const top = unwrap(n.args[0]), bot = linArg(n.args[1], v);
    if (bot && bot.a && !bot.b){ const s = K(1 / bot.a);
      if (top.type === 'FunctionNode' && ['sin', 'cos'].includes(top.name)){ const g = linArg(top.args[0], v); if (g && g.a && !g.b){ const S = top.name === 'sin'; return said(mul(s, fn(S ? 'Si' : 'Ci', g.node)), S ? 'the sine integral Si' : 'the cosine integral Ci', S ? 'Si(z) = ∫₀ᶻ sin(t)/t dt' : 'Ci(z) = γ + ln z + ∫₀ᶻ (cos(t) − 1)/t dt'); } }
      if (top.type === 'OperatorNode' && top.fn === 'pow' && isE(unwrap(top.args[0]))){ const g = linArg(top.args[1], v); if (g && g.a && !g.b) return said(mul(s, fn('Ei', g.node)), 'the exponential integral Ei', 'Ei(z) = ∫ e^t/t dt from −∞ to z'); } }
    const c = numOf(top); if (c != null){ const d = unwrap(n.args[1]); if (d.type === 'FunctionNode' && d.name === 'ln'){ const g = linArg(d.args[0], v); if (g && g.a) return said(mul(K(c / g.a), fn('li', g.node)), 'the logarithmic integral li', 'li(z) = ∫₀ᶻ dt/ln t'); } } }
  return null;
}
// sin^m u · cos^k u for whole m, k of any sign (tan, sec, csc, cot count as those)
function sinCosInt(n, v, ctx){
  let m = 0, k = 0, c = 1, arg = null, ok = true, seen = 0;
  const put = (x, e) => { x = unwrap(x); const z = numOf(x); if (z != null){ c *= Math.pow(z, e); return; }
    if (x.type === 'OperatorNode' && x.fn === 'multiply') return x.args.forEach(a => put(a, e)); if (x.type === 'OperatorNode' && x.fn === 'divide'){ put(x.args[0], e); return put(x.args[1], -e); } if (x.type === 'OperatorNode' && x.fn === 'unaryMinus'){ c *= Math.pow(-1, e); return put(x.args[0], e); }
    if (x.type === 'OperatorNode' && x.fn === 'pow'){ const p = numOf(x.args[1]); if (p != null && Number.isInteger(p)) return put(x.args[0], e * p); }
    if (x.type === 'FunctionNode' && x.args.length === 1){ const D = {sin: [1, 0], cos: [0, 1], tan: [1, -1], cot: [-1, 1], sec: [0, -1], csc: [-1, 0]}[x.name], a = show(x.args[0]); if (D && (arg == null || a === arg.s)){ arg = arg || {s: a, n: x.args[0]}; m += D[0] * e; k += D[1] * e; seen++; return; } } ok = false; };
  put(n, 1); if (!ok || !seen) return null; const g = linArg(arg.n, v); if (!g || !g.a) return null;
  const t = fresh(v), s2 = sub(K(1), pow(SY(t), K(2))), P = (b, e) => e === 0 ? null : e > 0 ? pow(b, K(e)) : div(K(1), pow(b, K(-e))), M = (...a) => { a = a.filter(Boolean); return a.length ? a.reduce((x, y) => mul(x, y)) : K(1); };
  const C = K(c / g.a), go = (T, f, line) => { const up = [], dn = []; T.forEach(([b, e]) => { if (e > 0) up.push(e === 1 ? b : pow(b, K(e))); if (e < 0) dn.push(e === -1 ? b : pow(b, K(-e))); }); const top = M(C, ...up), G = dn.length ? div(top, M(...dn)) : top, R = integ(G, t, {...ctx, d: ctx.d + 1, rw: 0}); const F = setV(swap(R.F, q => f === 'tan' && q.type === 'FunctionNode' && q.name === 'atan' && unwrap(q.args[0]).type === 'SymbolNode' ? g.node : null), t, fn(f, g.node)); return {F, steps: [S1('Substitution', `${INT} ${show(n)} d${v}`, ...line, `= ${INT} ${show(G)} d${t}`)].concat(R.steps, [S1('Back to ' + v, `${t} = ${f}(${show(g.node)}): ${show(F)}`)])}; };
  const T = SY(t), U = show(g.node);
  const reduce = (nm, p) => { // ∫ sec^p or csc^p for odd p
    const S = nm === 'sec', a = fn(nm, g.node), b = fn(S ? 'tan' : 'cot', g.node); let I = S ? fn('ln', abs(add(a, b))) : neg(fn('ln', abs(add(a, b))));
    for (let j = 3; j <= p; j += 2) I = add(mul(K((S ? 1 : -1) / (j - 1)), mul(j === 3 ? a : pow(a, K(j - 2)), b)), mul(K((j - 2) / (j - 1)), I)); return I; };
  const secs = (nm, e, p) => { // sin^e/cos^p with e even: write sin² = 1 − cos²
    let F = K(0); const L = []; for (let j = 0; j <= e / 2; j++){ const co = binom(e / 2, j) * (j % 2 ? -1 : 1), q = p - 2 * j; if (q < 1) return null; F = add(F, mul(K(co), reduce(nm, q))); L.push(`${co < 0 ? '−' : j ? '+' : ''}${Math.abs(co) === 1 ? '' : Math.abs(co)}${nm}${q > 1 ? '^' + q : ''}(${U})`); }
    F = mul(C, F); return {F, steps: [S1('Powers of ' + nm, `${INT} ${show(n)} d${v}`, e ? `= ${c === 1 ? '' : fnum(c)}${INT} (${L.join(' ')}) d${v}` : '', nm === 'sec' ? `reduction: ${INT} secⁿu du = secⁿ⁻²u tan u/(n − 1) + (n − 2)/(n − 1) ${INT} secⁿ⁻²u du, ending at ${INT} sec u du = ln|sec u + tan u|` : `reduction: ${INT} cscⁿu du = −cscⁿ⁻²u cot u/(n − 1) + (n − 2)/(n − 1) ${INT} cscⁿ⁻²u du, ending at ${INT} csc u du = −ln|csc u + cot u|`, `= ${show(F)}`)]}; };
  if (k < 0 && k % 2 && m >= 0 && m % 2 === 0){ const q = secs('sec', m, -k); if (q) return q; } if (m < 0 && m % 2 && k >= 0 && k % 2 === 0){ const q = secs('csc', k, -m); if (q) return q; }
  if (Math.abs(k) % 2 === 1) return go([[T, m], [s2, (k - 1) / 2]], 'sin', [`the power of cos is odd: ${t} = sin(${U}), cos²(${U}) = 1 − ${t}²`]);
  if (Math.abs(m) % 2 === 1){ const R = go([[T, k], [s2, (m - 1) / 2]], 'cos', [`the power of sin is odd: ${t} = cos(${U}), sin²(${U}) = 1 − ${t}², d${t} = −sin(${U}) d(${U})`]); return {F: neg(R.F), steps: R.steps.concat([S1('The minus sign from d' + t, `= ${show(neg(R.F))}`)])}; }
  if (m < 0 || k < 0) return go([[T, m], [add(K(1), pow(T, K(2))), -(m + k) / 2 - 1]], 'tan', [`both powers are even: ${t} = tan(${U}), sin² = ${t}²/(1 + ${t}²), cos² = 1/(1 + ${t}²), d(${U}) = d${t}/(1 + ${t}²)`]);
  return null;
}
// n as one fraction P/Q in t, common factors cancelled; null when it is not a fraction of polynomials
const pTidy = p => { const m = Math.max(...p.map(Math.abs)) || 1; p = p.map(z => Math.abs(z) < 1e-9 * m ? 0 : z); while (p.length > 1 && p[p.length - 1] === 0) p.pop(); return p; };
function oneFraction(n, t){
  const go = q => { q = unwrap(q); const c = numOf(q); if (c != null) return [[c], [1]]; if (q.type === 'SymbolNode') return q.name === t ? [[0, 1], [1]] : null; if (q.type !== 'OperatorNode') return null;
    const A = q.args.map(go); if (A.some(z => !z)) return null;
    const plus = (a, b, g) => a[1].length === b[1].length && a[1].every((z, i) => z === b[1][i]) ? [pAdd(a[0], b[0].map(z => g * z)), a[1]] : [pAdd(pMul(a[0], b[1]), pMul(b[0], a[1]).map(z => g * z)), pMul(a[1], b[1])];
    if (q.fn === 'add') return A.reduce((a, b) => plus(a, b, 1)); if (q.fn === 'subtract') return plus(A[0], A[1], -1); if (q.fn === 'unaryMinus') return [A[0][0].map(z => -z), A[0][1]]; if (q.fn === 'multiply') return A.reduce((a, b) => [pMul(a[0], b[0]), pMul(a[1], b[1])]); if (q.fn === 'divide') return [pMul(A[0][0], A[1][1]), pMul(A[0][1], A[1][0])];
    if (q.fn === 'pow'){ const k = numOf(q.args[1]); if (k == null || !Number.isInteger(k) || Math.abs(k) > 12) return null; const [a, b] = k < 0 ? [A[0][1], A[0][0]] : A[0]; return [pnorm(a, Math.abs(k)), pnorm(b, Math.abs(k))]; } return null; };
  const R = go(n); if (!R) return null; let P = pTidy(R[0]), Q = pTidy(R[1]); if (Q.length === 1 && !Q[0]) return null; if (P.length > 40 || Q.length > 40) return null;
  let a = P, b = Q; while (b.length > 1 || b[0]){ const m = b[b.length - 1]; b = b.map(z => z / m); let e = pTidy(pDiv(a, b)[1]); if (Math.max(...e.map(Math.abs)) < 1e-8 * (Math.max(...a.map(Math.abs)) || 1)) e = [0]; a = b; b = e; if (b.length === 1) break; }
  if (b.length === 1 && !b[0] && a.length > 1){ P = pTidy(pDiv(P, a)[0]); Q = pTidy(pDiv(Q, a)[0]); }
  const lead = Q[Q.length - 1]; P = P.map(z => snap(z / lead)); Q = Q.map(z => snap(z / lead)); return Q.length === 1 ? polyNode(P, t) : div(polyNode(P, t), polyNode(Q, t));
}
// t = ln x
function logSub(n, v, ctx){
  if (!anyNode(n, q => q.type === 'FunctionNode' && q.name === 'ln' && unwrap(q.args[0]).type === 'SymbolNode' && unwrap(q.args[0]).name === v)) return null;
  const t = fresh(v), T = SY(t), ex = k => pow(SY('e'), k === 1 ? T : mul(K(k), T));
  let pw = 1, body = swap(n, q => q.type === 'FunctionNode' && q.name === 'ln' && unwrap(q.args[0]).type === 'SymbolNode' && unwrap(q.args[0]).name === v ? T : null);
  // powers of x left as factors join dx = e^t dt
  const F0 = [], put = (x, e) => { x = unwrap(x); if (x.type === 'OperatorNode' && x.fn === 'multiply') return x.args.forEach(a => put(a, e)); if (x.type === 'OperatorNode' && x.fn === 'divide'){ put(x.args[0], e); return put(x.args[1], -e); } if (x.type === 'SymbolNode' && x.name === v){ pw += e; return; } if (x.type === 'OperatorNode' && x.fn === 'pow' && unwrap(x.args[0]).type === 'SymbolNode' && unwrap(x.args[0]).name === v && numOf(x.args[1]) != null){ pw += e * numOf(x.args[1]); return; } const r = rootOf(x); if (r && r.q.type === 'SymbolNode' && r.q.name === v){ pw += e * r.p / 2; return; } F0.push(e > 0 ? x : div(K(1), x)); };
  put(body, 1); const T0 = F0.concat(Math.abs(pw) > 1e-12 ? [ex(pw)] : []); if (!T0.length) return null;
  const G = T0.reduce((a, b) => mul(a, b)); return change(n, v, ctx, t, G, 'Substitution', [`${t} = ln ${v}, so ${v} = e^${t} and d${v} = e^${t} d${t}`], F => setV(swap(F, q => { if (q.type !== 'OperatorNode' || q.fn !== 'pow' || !isE(unwrap(q.args[0]))) return null; const g = linArg(q.args[1], t); return g && g.a && !g.b ? (g.a === 1 ? SY(v) : pow(SY(v), K(g.a))) : null; }), t, fn('ln', SY(v))));
}
// t = e^(ax), for a fraction built from e^(ax)
function expSub(n, v, ctx){
  let a = null; n.traverse(q => { if (q.type === 'OperatorNode' && q.fn === 'pow' && isE(unwrap(q.args[0]))){ const g = linArg(q.args[1], v); if (g && g.a) a = a == null ? Math.abs(g.a) : Math.min(a, Math.abs(g.a)); } }); if (a == null) return null;
  const t = fresh(v), T = SY(t); let good = true;
  const body = swap(n, q => { if (q.type === 'OperatorNode' && q.fn === 'pow' && isE(unwrap(q.args[0]))){ const g = linArg(q.args[1], v), k = g && g.a / a; if (!g || !g.a || !Number.isInteger(+k.toFixed(9))){ good = false; return q; } const b = K(Math.exp(g.b)); return k > 0 ? (g.b ? mul(b, pow(T, K(k))) : k === 1 ? T : pow(T, K(k))) : div(g.b ? b : K(1), pow(T, K(-k))); } return null; });
  if (!good || hasV(body, v)) return null; const G = oneFraction(div(body, mul(K(a), T)), t); if (!G) return null;
  const fq = quotient(body, mul(K(a), T)); // keeps the factors apart when it can
  return change(n, v, ctx, t, fq && !anyNode(fq, q => q.type === 'OperatorNode' && q.fn === 'divide' && q !== fq) ? fq : G, 'Substitution', [`${t} = e^(${a === 1 ? '' : fnum(a)}${v}), so d${v} = d${t}/(${a === 1 ? '' : fnum(a)}${t})`], F => setV(F, t, pow(SY('e'), a === 1 ? SY(v) : mul(K(a), SY(v)))));
}
// t = the N-th root of ax + b
function rootSub(n, v, ctx){
  const frac = q => { if (q.type === 'FunctionNode' && (q.name === 'sqrt' || q.name === 'cbrt')) return {q: unwrap(q.args[0]), p: [1, q.name === 'sqrt' ? 2 : 3]}; if (q.type === 'OperatorNode' && q.fn === 'pow'){ const k = numOf(q.args[1]), f = k == null ? null : rat(k); if (f && f[1] > 1 && f[1] <= 6) return {q: unwrap(q.args[0]), p: f}; } return null; };
  let g = null, ok = true, N = 1; const gcd = (a, b) => b ? gcd(b, a % b) : a;
  n.traverse(q => { const r = frac(q); if (r && hasV(r.q, v)){ const L = linArg(r.q, v); if (!L || !L.a || (g && (Math.abs(g.a - L.a) > 1e-12 || Math.abs(g.b - L.b) > 1e-12))) ok = false; else { g = L; N = N * r.p[1] / gcd(N, r.p[1]); } } }); if (!g || !ok || N > 12) return null;
  const t = fresh(v), T = SY(t), P = k => k === 1 ? T : k > 0 ? pow(T, K(k)) : div(K(1), pow(T, K(-k))); let body = swap(n, q => { const r = frac(q); return r && hasV(r.q, v) ? P(r.p[0] * N / r.p[1]) : null; });
  const X = g.b ? div(sub(P(N), K(g.b)), K(g.a)) : g.a === 1 ? P(N) : div(P(N), K(g.a));
  body = mul(setV(body, v, X), mul(K(N / g.a), P(N - 1))); const G = oneFraction(body, t) || simp(body);
  const rt = N === 2 ? fn('sqrt', g.node) : pow(g.node, div(K(1), K(N)));
  return change(n, v, ctx, t, G, 'Substitution to remove the root', [`${t} = ${show(rt)}, so ${v} = ${show(X)} and d${v} = ${show(mul(K(N / g.a), P(N - 1)))} d${t}`], F => setV(F, t, rt));
}
// sinh, cosh and their relatives through e^x
function hyper(n, v, ctx){
  if (!anyNode(n, q => q.type === 'FunctionNode' && /^(sinh|cosh|tanh|coth|sech|csch)$/.test(q.name) && hasV(q, v))) return null;
  const E = g => pow(SY('e'), g), M = {sinh: g => div(sub(E(g), E(neg(g))), K(2)), cosh: g => div(add(E(g), E(neg(g))), K(2))}, S = M.sinh, C = M.cosh; Object.assign(M, {tanh: g => div(S(g), C(g)), coth: g => div(C(g), S(g)), sech: g => div(K(1), C(g)), csch: g => div(K(1), S(g))});
  const G = swap(n, q => q.type === 'FunctionNode' && M[q.name] ? M[q.name](q.args[0]) : null), H = expand(G);
  let R = null; for (const z of [H, G]) try { R = expSub(z, v, ctx) || integ(clean(z), v, {...ctx, d: ctx.d + 1}); if (R) break; } catch (e){}
  return R && {F: R.F, steps: [S1('Write the hyperbolic functions with e^' + v, `${INT} ${show(n)} d${v}`, 'sinh u = (e^u − e^(−u))/2, cosh u = (e^u + e^(−u))/2', `= ${INT} ${show(clean(H))} d${v}`)].concat(R.steps)};
}
// √(a² − x²), √(a² + x²), √(x² − a²), after completing the square
const doubleOut = n => { const go = q => { if (q.type === 'FunctionNode' && ['sin', 'cos'].includes(q.name)){ const c = poly(unwrap(q.args[0]), 'θ'); if (c && c.length === 2 && !c[0] && Number.isInteger(c[1]) && Math.abs(c[1]) > 1){ const h = Math.abs(c[1]), s = Math.sign(c[1]), A = k => k === 1 ? SY('θ') : mul(K(k), SY('θ')), a = Math.floor(h / 2), b = h - a, S = k => go(fn('sin', A(k))), C = k => go(fn('cos', A(k)));
    return q.name === 'sin' ? (r => s < 0 ? neg(r) : r)(add(mul(S(a), C(b)), mul(C(a), S(b)))) : sub(mul(C(a), C(b)), mul(S(a), S(b))); } } return q.map(go); }; return go(n); };
function trigSub(n, v, ctx){
  let q0 = null, ok = true; n.traverse(q => { const r = rootOf(q); if (r && hasV(r.q, v)){ const c = poly(r.q, v); if (!c || c.length !== 3 || (q0 && c.some((z, i) => Math.abs(z - q0[i]) > 1e-12))) ok = false; else q0 = c; } }); if (!q0 || !ok || v === 'θ') return null;
  const [C, B, A2] = q0, h = B / (2 * A2), k = Math.abs(A2), D = (C - B * B / (4 * A2)) / k, a = Math.sqrt(Math.abs(D)); if (a < 1e-9) return null;
  const kind = A2 < 0 ? (D > 0 ? 'sin' : null) : D > 0 ? 'tan' : 'sec'; if (!kind) return null;
  const th = SY('θ'), f = x => fn(x, th), sk = Math.sqrt(k), X = h ? add(SY(v), K(h)) : SY(v), root = {sin: 'cos', tan: 'sec', sec: 'tan'}[kind], R0 = mul(K(sk * a), f(root));
  const xt = h ? sub(mul(K(a), f(kind)), K(h)) : mul(K(a), f(kind)), dx = {sin: mul(K(a), f('cos')), tan: mul(K(a), pow(f('sec'), K(2))), sec: mul(K(a), mul(f('sec'), f('tan')))}[kind];
  const T = mul(setV(swap(n, q => { const r = rootOf(q); return r && hasV(r.q, v) ? (r.p > 0 ? pow(R0, K(r.p)) : div(K(1), pow(R0, K(-r.p)))) : null; }), v, xt), dx);
  // one product of sines and cosines at a time
  const G = h ? expand(T) : T, rt = fn('sqrt', kind === 'sin' ? sub(K(a * a), pow(X, K(2))) : kind === 'tan' ? add(pow(X, K(2)), K(a * a)) : sub(pow(X, K(2)), K(a * a)));
  const parts = flatten(G), Rs = parts.map(p => ({s: p.s, r: atomInt(clean(p.node), 'θ') || sinCosInt(p.node, 'θ', {...ctx, d: ctx.d + 1}) || integ(clean(p.node), 'θ', {...ctx, d: ctx.d + 1, rw: 0})}));
  const Ft = Rs.map(q => q.s < 0 ? neg(q.r.F) : q.r.F).reduce((x, y) => add(x, y)), over = (x, y) => div(x, y), Ka = K(a);
  const MAP = {sin: {sin: over(X, Ka), cos: over(rt, Ka), tan: over(X, rt), sec: over(Ka, rt), csc: over(Ka, X), cot: over(rt, X)}, tan: {tan: over(X, Ka), sec: over(rt, Ka), cos: over(Ka, rt), sin: over(X, rt), csc: over(rt, X), cot: over(Ka, X)}, sec: {sec: over(X, Ka), tan: over(rt, Ka), cos: over(Ka, X), sin: over(rt, X), csc: over(X, rt), cot: over(Ka, rt)}}[kind];
  const ang = kind === 'sin' ? fn('asin', over(X, Ka)) : kind === 'tan' ? fn('atan', over(X, Ka)) : fn('acos', over(Ka, abs(X)));
  let F = swap(doubleOut(Ft), q => q.type === 'FunctionNode' && MAP[q.name] && (L => L && L.a === 1 && !L.b)(linArg(q.args[0], 'θ')) ? MAP[q.name] : null); F = simp(setV(F, 'θ', ang)); if (hasV(F, 'θ')) return null;
  const sq = {sin: '1 − sin²θ = cos²θ', tan: '1 + tan²θ = sec²θ', sec: 'sec²θ − 1 = tan²θ'}[kind], qn = polyNode(q0, v);
  return {F, steps: [S1('Trigonometric substitution', `${INT} ${show(n)} d${v}`, h ? `complete the square: ${show(qn)} = ${k === 1 ? '' : fnum(k)}(${kind === 'sin' ? `${fnum(a * a)} − (${show(X)})²` : `(${show(X)})² ${kind === 'tan' ? '+' : '−'} ${fnum(a * a)}`})` : '', `${show(X)} = ${a === 1 ? '' : fnum(a) + ' '}${kind} θ, and ${sq}, so √(${show(qn)}) = ${show(R0)}`, `d${v} = ${show(dx)} dθ`, `= ${INT} ${show(clean(T))} dθ`)].concat(Rs.flatMap(q => q.r.steps), [S1('Back to ' + v, `from the right triangle: ${kind} θ = ${show(MAP[kind])}, ${root} θ = ${show(MAP[root])}, θ = ${show(ang)}`, `= ${show(F)}`)])};
}
// t = tan(x/2), for fractions in sin and cos
function halfTan(n, v, ctx){
  let g = null, ok = true; n.traverse(q => { if (q.type === 'FunctionNode' && ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].includes(q.name)){ const L = linArg(q.args[0], v); if (!L || !L.a || (g && show(g.node) !== show(L.node))) ok = false; else g = L; } }); if (!g || !ok) return null;
  const t = fresh(v), T = SY(t), q1 = add(K(1), pow(T, K(2))), S = div(mul(K(2), T), q1), C = div(sub(K(1), pow(T, K(2))), q1), M = {sin: S, cos: C, tan: div(S, C), cot: div(C, S), sec: div(K(1), C), csc: div(K(1), S)};
  const body = swap(n, q => q.type === 'FunctionNode' && M[q.name] ? M[q.name] : null); if (hasV(body, v)) return null; const G = oneFraction(mul(body, div(K(2 / g.a), q1)), t); if (!G) return null;
  return change(n, v, ctx, t, G, 'Half-angle substitution', [`${t} = tan((${show(g.node)})/2): sin = 2${t}/(1 + ${t}²), cos = (1 − ${t}²)/(1 + ${t}²), d(${show(g.node)}) = 2 d${t}/(1 + ${t}²)`], F => setV(F, t, fn('tan', div(g.node, K(2)))));
}
/* When no rule here applies, the computer algebra system (nerdamer) may still know the answer: it is shown without steps, and checked. */
const ner = () => { if (!NODE) return root.nerdamer; try { return require('../vendor/nerdamer.min.js'); } catch (e){ return null; } };
function algebra(f, v){
  const N = ner(); if (!N) return null; let s; try { s = N(`integrate(${rename(f, 'ln', 'log').toString({parenthesis: 'auto'}).replace(/\s/g, '')},${v})`).toString(); } catch (e){ return null; }
  if (/integrate|\bi\b/.test(s)) return null; let F; try { F = rename(math.parse(s), 'log', 'ln'); } catch (e){ return null; }
  if (!check(F, f, v)) return null;
  return {F, steps: [S1('Found by computer algebra', `the rules here do not reach this one, so there are no steps for it: the algebra system gives the antiderivative, and differentiating it gives ${show(f)} back`)]};
}

/* ---------- e^(ax)·sin(bx) and e^(ax)·cos(bx): by parts twice, then solve for the integral ---------- */
function expTrig(n, v){
  const F = factorsOf(n), cs = F.filter(f => !hasV(f, v)), tv = F.filter(f => hasV(f, v));
  if (tv.length !== 2) return null;
  const isExp = f => { const u = unwrap(f); if (u.type === 'OperatorNode' && u.fn === 'pow' && unwrap(u.args[0]).type === 'SymbolNode' && unwrap(u.args[0]).name === 'e') return linArg(u.args[1], v); return null; };
  const isTrig = f => { const u = unwrap(f); if (u.type === 'FunctionNode' && ['sin', 'cos'].includes(u.name)) return {name: u.name, arg: linArg(u.args[0], v)}; return null; };
  const E = isExp(tv[0]) || isExp(tv[1]), T = isTrig(tv[0]) || isTrig(tv[1]);
  if (!E || !T || !E.a || !T.arg || !T.arg.a || E.b || T.arg.b) return null;
  const a = E.a, b = T.arg.a, c = cs.length ? numOf(cs.reduce((x, y) => mul(x, y))) : 1;
  if (c == null) return null;
  const sn = T.name === 'sin', D = a * a + b * b;
  const e = fn('exp', E.node), S = fn('sin', T.arg.node), C = fn('cos', T.arg.node);
  const F1 = sn ? mul(K(c / D), mul(e, add(mul(K(a), S), mul(K(-b), C)))) : mul(K(c / D), mul(e, add(mul(K(a), C), mul(K(b), S))));
  const other = sn ? 'cos' : 'sin', E1 = `e^(${show(E.node)})`, tx = show(T.arg.node), B = b < 0 ? `(${fnum(b)})` : fnum(b);
  return {F: F1, steps: [
    S1('By parts twice', `${INT} ${show(n)} d${v}`, `round 1: u = e^(${show(E.node)}), dv = ${T.name}(${show(T.arg.node)}) d${v}  ⇒  du = ${fnum(a)}e^(${show(E.node)}) d${v}, v = ${sn ? '−cos' : 'sin'}(${show(T.arg.node)})/${fnum(b)}`),
    S1('The same integral returns', `I = ${INT} ${E1} ${T.name}(${tx}) d${v},  J = ${INT} ${E1} ${other}(${tx}) d${v}`, `round 1 gives I = ${sn ? '−' : ''}${E1} ${other}(${tx})/${B} ${sn ? '+' : '−'} (${fnum(a)}/${B}) J`, `round 2 gives J = ${sn ? '' : '−'}${E1} ${T.name}(${tx})/${B} ${sn ? '−' : '+'} (${fnum(a)}/${B}) I`),
    S1('Solve for I', `putting the two together: I = ${E1} (${fnum(a)} ${T.name}(${tx}) ${(sn ? -b : b) >= 0 ? '+' : '−'} ${fnum(Math.abs(b))} ${other}(${tx}))/${fnum(D)}`, `${c === 1 ? '' : `with the constant ${fnum(c)}: `}= <b>${show(F1)}</b>`)]};
}

/* ---------- integration by parts ---------- */
const LIATE = (n, v) => {
  n = unwrap(n);
  if (n.type === 'FunctionNode'){ if (['ln', 'log'].includes(n.name)) return 1; if (['asin', 'acos', 'atan'].includes(n.name)) return 1; return 4; }
  if (n.type === 'SymbolNode') return 2;
  if (n.type === 'OperatorNode' && n.fn === 'pow'){ const b = unwrap(n.args[0]); if (b.type === 'FunctionNode' && ['ln', 'asin', 'acos', 'atan'].includes(b.name) && numOf(n.args[1]) > 0) return 1; if ((b.type === 'SymbolNode' && b.name === 'e') || !hasV(b, v || 'x')) return 4; return hasV(unwrap(n.args[1]), v || 'x') ? 3 : 2; }
  if (n.type === 'OperatorNode' && (n.fn === 'multiply' || n.fn === 'divide')) return 2;
  return 5;
};
function byParts(n, v, ctx){
  if (ctx.d > 5) return null;
  // a denominator joins the product: ln²x/x³ = ln²x · x^(−3)
  const F = factorsOf(n).flatMap(q => q.type === 'OperatorNode' && q.fn === 'divide' ? factorsOf(q.args[0]).filter(z => numOf(z) !== 1).concat(factorsOf(q.args[1]).map(d => d.type === 'OperatorNode' && d.fn === 'pow' ? pow(d.args[0], numOf(d.args[1]) != null ? K(-numOf(d.args[1])) : neg(d.args[1])) : pow(d, K(-1)))) : [q]);
  let u = null, dv = null;
  if (F.length >= 2){
    const sorted = F.slice().sort((a, b) => LIATE(a, v) - LIATE(b, v));
    u = sorted[0]; dv = F.filter(f => f !== u).reduce((a, b) => mul(a, b));
    if (LIATE(u, v) === 5 && LIATE(sorted[sorted.length - 1], v) === 5) return null;
  } else if (F.length === 1 && (F[0].type === 'FunctionNode' || (F[0].type === 'OperatorNode' && F[0].fn === 'pow' && ['ln', 'asin', 'acos', 'atan'].includes(unwrap(F[0].args[0]).name)))){ u = F[0]; dv = K(1); }
  else return null;
  let du; try { du = deriv(u, v); } catch (e){ return null; }
  let R1; try { R1 = integ(dv, v, {...ctx, d: ctx.d + 1, rw: ctx.rw}); } catch (e){ return null; }
  const vn = R1.F;
  const rest = simp(mul(vn, du));
  // back to the same integral: solve I = u·v − c·I
  const c = (() => { const a = evalu(rest, v, 0.731), b = evalu(n, v, 0.731), a2 = evalu(rest, v, 1.317), b2 = evalu(n, v, 1.317); if (!isFinite(a) || !isFinite(b) || !isFinite(a2) || !isFinite(b2) || Math.abs(b) < 1e-12 || Math.abs(b2) < 1e-12) return null; const k1 = a / b, k2 = a2 / b2; return Math.abs(k1 - k2) < 1e-9 ? k1 : null; })();
  if (c != null && Math.abs(1 + c) > 1e-9){
    const F1 = div(mul(u, vn), K(1 + c));
    return {F: F1, steps: [S1('By parts: ∫ u dv = uv − ∫ v du', `${INT} ${show(n)} d${v}`, `take u = ${show(u)}, dv = ${show(dv)} d${v}, so du = ${show(du)} d${v} and v = ${show(vn)}`, `= ${show(mul(u, vn))} − ${INT} ${show(rest)} d${v}`), S1('The same integral comes back', `the new integral is ${fnum(c)} times the one we started with, so`, `I = ${show(mul(u, vn))} − (${fnum(c)})I  ⇒  I = ${show(F1)}`)]};
  }
  let R2; try { R2 = integ(rest, v, {...ctx, d: ctx.d + 1, rw: ctx.rw}); } catch (e){ return null; }
  const F1 = sub(mul(u, vn), R2.F);
  return {F: F1, steps: [S1('By parts: ∫ u dv = uv − ∫ v du', `${INT} ${show(n)} d${v}`, `take u = ${show(u)}, dv = ${show(dv)} d${v}`, `then du = ${show(du)} d${v} and v = ${show(vn)}`, `= ${show(mul(u, vn))} − ${INT} ${show(rest)} d${v}`)].concat(R2.steps)};
}

// x·e^x/(x + 1)²: the power of the linear factor is dv
function byPartsPower(n, v, ctx){
  if (ctx.d > 3 || n.type !== 'OperatorNode' || n.fn !== 'divide') return null; const g = powerOf(n.args[1], v); if (!g) return null;
  const u = simp(unwrap(n.args[0])), vn = div(K(1 / (g.a * (1 - g.k))), pow(g.node, K(g.k - 1))), du = deriv(u, v), top = du; let q = null;
  // u′ must hold the factor, so that it cancels
  const w = factorsOf(simp(math.simplify(show2(top)))).find(z => show(z) === show(g.node)); const cu = w ? factorsOf(simp(math.simplify(show2(top)))).filter(z => z !== w).reduce((a, b) => mul(a, b), K(1)) : (() => { const E = anyNode(top, z => z.type === 'OperatorNode' && z.fn === 'pow' && isE(unwrap(z.args[0]))); if (!E) return null; const r0 = simp(div(top, E)), P0 = poly(r0, v); if (!P0) return null; const [Q, R] = pDiv(P0, [g.b, g.a]); return R.every(z => Math.abs(z) < 1e-9) ? mul(polyNode(Q, v), E) : null; })();
  if (!cu) return null; const rest = clean(g.k === 2 ? mul(K(1 / (g.a * (1 - g.k))), cu) : div(mul(K(1 / (g.a * (1 - g.k))), cu), pow(g.node, K(g.k - 2)))); q = integ(rest, v, {...ctx, d: ctx.d + 1});
  return {F: sub(mul(u, vn), q.F), steps: [S1('By parts: ∫ u dv = uv − ∫ v du', `${INT} ${show(n)} d${v}`, `take u = ${show(u)}, dv = d${v}/(${show(g.node)})^${g.k}`, `then du = ${show(du)} d${v} and v = ${show(vn)}`, `= ${show(mul(u, vn))} − ${INT} ${show(rest)} d${v}`)].concat(q.steps)};
}
const show2 = n => n.toString({parenthesis: 'auto'});
const powerOf = (d, v) => { d = unwrap(d); if (d.type !== 'OperatorNode' || d.fn !== 'pow') return null; const k = numOf(d.args[1]), L = linArg(d.args[0], v); return k > 1 && Number.isInteger(k) && L && L.a ? {...L, k} : null; };

/* One product, one of each factor: e^x·e^(−2x)·x²/x → x·e^(−x). Functions of plain numbers become their value (cos π = −1).
   trig: sec, csc, tan and cot are first written with sin and cos, so that they cancel. */
function gather(n0, trig){
  const LET = q => anyNode(q, z => z.type === 'SymbolNode' && z.name !== 'e' && z.name !== 'pi' && !SPEC[z.name] && !FUN.has(z.name));
  const lead = q => stripNeg(q) !== q;
  const go = n => { n = unwrap(n); if (n.type === 'ConstantNode' || n.type === 'SymbolNode') return n;
    if (n.type === 'FunctionNode'){ const m = new math.FunctionNode(SY(n.name), n.args.map(go)); if (n.name === 'ln'){ let u = unwrap(m.args[0]); if (u.type === 'FunctionNode' && u.name === 'abs') u = unwrap(u.args[0]); if (u.type === 'OperatorNode' && u.fn === 'pow' && isE(unwrap(u.args[0]))) return go(u.args[1]); } if (!LET(m)){ const x = evalu(m), r = isFinite(x) && rat(x); if (Math.abs(x) < 1e-13) return K(0); if (r && Math.abs(r[1]) <= 12 && Math.abs(x) < 1e6) return K(r[0] / r[1]); if (/^(sin|cos|tan)$/.test(n.name)){ const q = rat(x * x); if (q && q[1] <= 4 && Math.abs(q[0] / q[1] - x * x) < 1e-12) return K(x); } } return m; }
    if (n.fn === 'add' || n.fn === 'subtract'){ const A = go(n.args[0]), B = go(n.args[1]), a = numOf(A), b = numOf(B), g = n.fn === 'add' ? 1 : -1; if (a != null && b != null) return K(a + g * b); if (b === 0) return A; if (a === 0) return g > 0 ? B : neg(B); const sB = lead(B); return g > 0 === !sB ? add(A, sB ? stripNeg(B) : B) : sub(A, sB ? stripNeg(B) : B); }
    let c = 1, ex = null, ok = true; const L = [], hit = (b, k) => { const nb = numOf(b); if (nb != null && Number.isInteger(k)){ c *= Math.pow(nb, k); return; } const key = raw(b), o = L.find(z => z.key === key); if (o) o.k += k; else L.push({key, b, k}); };
    const put = (q, k) => { q = unwrap(q); const x = numOf(q); if (x != null && (Number.isInteger(k) || x > 0 && Math.abs(Math.pow(x, k) - Math.round(Math.pow(x, k))) < 1e-12)){ c *= Math.pow(x, k); return; }
      if (q.type === 'OperatorNode'){ if (q.fn === 'unaryMinus' && Number.isInteger(k)){ if (k % 2) c = -c; return put(q.args[0], k); } if (q.fn === 'multiply' && Number.isInteger(k)) return q.args.forEach(a => put(a, k)); if (q.fn === 'divide' && Number.isInteger(k)){ put(q.args[0], k); return put(q.args[1], -k); }
        if (q.fn === 'pow'){ if (isE(unwrap(q.args[0]))){ const t = k === 1 ? q.args[1] : mul(K(k), q.args[1]); ex = ex ? add(ex, t) : t; return; } const e = numOf(q.args[1]); if (e != null && (Number.isInteger(e) || Number.isInteger(k))) return (Number.isInteger(e) && e % 2 === 0 && !Number.isInteger(k)) ? hit(go(q), k) : put(q.args[0], e * k); const b = go(q.args[0]), w = go(q.args[1]); return hit(pow(b, w), k); } }
      if (isE(q)){ ex = ex ? add(ex, K(k)) : K(k); return; }
      if (q.type === 'FunctionNode' && q.name === 'sqrt' && Number.isInteger(k)) return put(q.args[0], k / 2);
      if (trig && q.type === 'FunctionNode' && {sec: 1, csc: 1, tan: 1, cot: 1}[q.name]){ const a = go(q.args[0]), S = fn('sin', a), C = fn('cos', a); ({sec: [[C, -1]], csc: [[S, -1]], tan: [[S, 1], [C, -1]], cot: [[C, 1], [S, -1]]})[q.name].forEach(([b, e]) => hit(b, e * k)); return; }
      const g = go(q); if (g.type === 'FunctionNode' || g.type === 'SymbolNode' || (g.type === 'OperatorNode' && (g.fn === 'add' || g.fn === 'subtract'))) return hit(g, k); if (raw(g) === raw(q)) return hit(g, k); put(g, k); };
    put(n, 1); if (c === 0) return K(0); const up = [], dn = [], w = (b, k) => k === 1 ? b : k === .5 ? fn('sqrt', b) : pow(b, K(k)), rk = o => o.b.type === 'SymbolNode' ? 0 : 1; let q = rat(c); if (!q || q[1] > 1e4) q = [c, 1];
    // −1/(a − b) is 1/(b − a)
    if (c < 0){ const o = L.find(z => z.k === -1 && z.b.type === 'OperatorNode' && z.b.fn === 'subtract'); if (o){ o.b = sub(o.b.args[1], o.b.args[0]); q = [-q[0], q[1]]; } }
    L.sort((a, b) => rk(a) - rk(b)); L.forEach(o => { if (Math.abs(o.k) < 1e-12) return; (o.k > 0 ? up : dn).push(w(o.b, Math.abs(o.k))); });
    if (ex){ const L2 = [clean(ex), simp(ex), ex].map(z => gather(z)).sort((a, b) => raw(a).length - raw(b).length)[0]; if (numOf(L2) !== 0){ if (numOf(L2) === -1) dn.push(SY('e')); else up.splice(up.filter(z => !(z.type === 'FunctionNode')).length, 0, numOf(L2) === 1 ? SY('e') : pow(SY('e'), L2)); } }
    const a = Math.abs(q[0]); if (a !== 1 || !up.length) up.unshift(K(a)); if (q[1] !== 1) dn.unshift(K(q[1])); const P = Z => Z.reduce((x, y) => mul(x, y)); let R = P(up); if (dn.length) R = div(R, P(dn)); return q[0] < 0 ? neg(R) : R; };
  return go(n0);
}
const FUN = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log', 'sqrt', 'abs', 'atan', 'asin', 'acos', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'erf', 'cbrt', 'exp']);

/* ---------- the public calls ---------- */
/* ---------- integrals that provably have no elementary antiderivative ----------
   never(f, v) → the reason as text, or null when nothing is proved (then only this program is at its limit). Liouville's theorem
   for e^p, sin p, cos p and √P with polynomials, Chebyshev's theorem for x^m (a + b x^n)^p, and a few classical ones. */
const NOWAY = 'even scientists can’t solve it, you want me to!';
const isInt = x => Math.abs(x - Math.round(x)) < 1e-9, pD = c => c.length > 1 ? c.slice(1).map((a, i) => a * (i + 1)) : [0];
// does M·h = q have a solution? least squares through elimination on polynomial coefficients
function solvable(cols, q){ const n = Math.max(q.length, ...cols.map(c => c.length)), A = Array.from({length: n}, (_, i) => cols.map(c => c[i] || 0).concat(q[i] || 0)); let r = 0; const m = cols.length; for (let c = 0; c < m && r < n; c++){ let p = r; for (let i = r; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i; if (Math.abs(A[p][c]) < 1e-10) continue; [A[p], A[r]] = [A[r], A[p]]; for (let i = 0; i < n; i++) if (i !== r){ const k = A[i][c] / A[r][c]; for (let j = c; j <= m; j++) A[i][j] -= k * A[r][j]; } r++; } return A.slice(r).every(z => Math.abs(z[m]) < 1e-9); }
const chebyshev = (m, n, p) => !isInt(p) && !isInt((m + 1) / n) && !isInt((m + 1) / n + p);
function never(f, v){
  let n; try { n = unwrap(simp(f)); } catch (e){ n = unwrap(f); }
  let fs = []; const take = (q, e) => { q = unwrap(q); if (!hasV(q, v)) return; if (q.type === 'OperatorNode' && q.fn === 'multiply') q.args.forEach(z => take(z, e)); else if (q.type === 'OperatorNode' && q.fn === 'divide'){ take(q.args[0], e); take(q.args[1], -e); } else if (q.type === 'OperatorNode' && q.fn === 'unaryMinus') take(q.args[0], e); else if (q.type === 'OperatorNode' && q.fn === 'pow' && !hasV(q.args[1], v) && numOf(q.args[1]) != null) take(q.args[0], e * numOf(q.args[1])); else if (q.type === 'FunctionNode' && q.name === 'sqrt') take(q.args[0], e / 2); else if (q.type === 'FunctionNode' && q.name === 'cbrt') take(q.args[0], e / 3); else { const k = show(q), h = fs.find(z => z.k === k); if (h) h.e += e; else fs.push({k, q, e}); } }; take(n, 1); fs = fs.filter(z => Math.abs(z.e) > 1e-12); if (!fs.length) return null;
  const P = fs.map(z => ({...z, c: poly(z.q, v)})), pure = P.filter(z => z.c), oth = P.filter(z => !z.c), isF = (z, names) => z.q.type === 'FunctionNode' && names.includes(z.q.name), arg = z => unwrap(z.q.args[0]), isX = z => z.c && z.c.length === 2 && !z.c[0], whole = z => isInt(z.e) && z.e > 0;
  const expo = z => z.q.type === 'OperatorNode' && z.q.fn === 'pow' && unwrap(z.q.args[0]).name === 'e' ? unwrap(z.q.args[1]) : null, rootTxt = 'Liouville’s theorem: an elementary answer would have to be ';
  const prod = L => L.reduce((a, z) => { let r = a; for (let i = 0; i < Math.round(z.e); i++) r = pMul(r, z.c); return r; }, [1]);
  if (!oth.length){ // roots of polynomials only
    const X = pure.find(isX), rest = pure.filter(z => z !== X), rt = rest.filter(z => !isInt(z.e)); if (rest.length === 1 && rt.length === 1){ const c = rest[0].c, nz = c.map((a, i) => Math.abs(a) > 1e-13 ? i : -1).filter(i => i >= 0); if (nz.length === 2 && nz[0] === 0){ const m = X ? X.e : 0; if (chebyshev(m, nz[1], rest[0].e)) return `Chebyshev’s theorem: ${INT} ${v}^m (a + b·${v}^n)^p d${v} is elementary only when p, (m+1)/n or (m+1)/n + p is a whole number. Here m = ${fnum(m)}, n = ${nz[1]}, p = ${fnum(rest[0].e)}: none of them is.`; return null; } }
    if (rt.length === 1 && Math.abs(Math.abs(rt[0].e) - .5) < 1e-9 && pure.every(z => z === rt[0] || whole(z))){ const Pc = trim(rt[0].c), d = pdeg(Pc); if (d < 3) return null; const R = roots(Pc); for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) if (cabs(csub(R[i], R[j])) < 1e-5) return null; const q = pMul(prod(pure.filter(z => z !== rt[0])), rt[0].e > 0 ? Pc : [1]), g = Math.floor((d - 1) / 2);
      if (pdeg(q) <= g - 1) return `${rootTxt}built from √(${polyText(Pc, v)}) itself, and this is an elliptic (or hyperelliptic) integral of the first kind, which never is.`;
      if (d % 2){ const k = Math.max(0, pdeg(q) - d + 1), cols = Array.from({length: k + 1}, (_, i) => { const h = new Array(i).fill(0).concat(1); return pAdd(pMul(pD(h), Pc), pMul(h, pD(Pc)).map(a => a / 2)); }); if (!solvable(cols, q)) return `${rootTxt}h(${v})·√(${polyText(Pc, v)}) with a polynomial h, and no polynomial h fits. It is an elliptic integral.`; } }
    return null; }
  if (oth.length === 1 && Math.abs(oth[0].e - 1) < 1e-9 && pure.every(whole)){ // polynomial · e^p, sin p, cos p
    const z = oth[0], ex = expo(z), tr = isF(z, ['sin', 'cos']) || isF(z, ['exp']), p = ex ? poly(ex, v) : tr ? poly(arg(z), v) : null; if (p && pdeg(p) >= 2){ const q = prod(pure), dp = pD(trim(p)), k = pdeg(q) - pdeg(dp), H = i => new Array(i).fill(0).concat(1); if (ex || isF(z, ['exp'])){ if (k < 0 || !solvable(Array.from({length: k + 1}, (_, i) => pAdd(pD(H(i)), pMul(dp, H(i)))), q)) return `${rootTxt}h(${v})·e^(${polyText(p, v)}) with h′ + p′h = ${polyText(q, v)}, and no polynomial h does that.`; return null; }
      const N = pdeg(dp) + Math.max(k, 0) + pdeg(q) + 3, pad = (c, s) => { const r = new Array(2 * N).fill(0); c.forEach((a, i) => { r[i + s * N] = a; }); return r; }, sum = (a, b) => a.map((x, i) => x + b[i]), cols = []; for (let i = 0; i <= Math.max(k, 0) + 1; i++){ cols.push(sum(pad(pD(H(i)), 0), pad(pMul(dp, H(i)), 1)), sum(pad(pMul(dp, H(i)).map(a => -a), 0), pad(pD(H(i)), 1))); } if (!solvable(cols, pad(q, 0))) return `${rootTxt}A(${v})·sin p + B(${v})·cos p with polynomials A and B and p = ${polyText(p, v)}, and no such pair fits.`; return null; } }
  // powers of sin and cos of one angle: u = sin gives Chebyshev's form
  if (!pure.length && oth.every(z => isF(z, ['sin', 'cos']))){ const L = oth.map(z => linArg(arg(z), v)); if (L.every(q => q && q.a && show(q.node) === show(L[0].node))){ const a = (oth.find(z => z.q.name === 'sin') || {e: 0}).e, b = (oth.find(z => z.q.name === 'cos') || {e: 0}).e; if (chebyshev(a, 2, (b - 1) / 2) && !isInt((b - 1) / 2)) return `With u = sin(${show(L[0].node)}) this is ${INT} u^${fnum(a)} (1 − u²)^(${fnum((b - 1) / 2)}) du, and by Chebyshev’s theorem that is not elementary (it is an elliptic or hypergeometric integral).`; return null; } }
  // classical ones, up to a linear change of the variable
  const K1 = 'This is a classical integral that Liouville’s theorem rules out', lin = q => { const L = linArg(q, v); return L && L.a ? L : null; }, F0 = oth[0], one = oth.length === 1 && Math.abs(F0.e - 1) < 1e-9;
  if (one && !pure.length){ const q = F0.q; if (q.type === 'OperatorNode' && q.fn === 'pow' && show(q.args[0]) === v && show(q.args[1]) === v) return `${K1}: ${v}^${v} = e^(${v} ln ${v}), and no elementary function has it as its derivative.`; const g = expo(F0) || (q.type === 'FunctionNode' ? arg(F0) : null), inner = g && g.type === 'FunctionNode' && ['sin', 'cos'].includes(g.name) && lin(g.args[0]); if (inner && (expo(F0) || ['sin', 'cos', 'exp'].includes(q.name))) return `${K1} (its value over a period is a Bessel function).`; if (inner && q.name === 'ln') return `${K1} (it leads to Clausen’s function).`;
    // √(1 + k sin²): elliptic of the second kind
  }
  if (Math.abs(Math.abs(oth[0].e) - .5) < 1e-9 && oth.length === 1 && !pure.length && F0.q.type === 'OperatorNode' && F0.q.fn === 'add'){ const t = F0.q.args.map(unwrap), k = t.find(z => numOf(z) != null), w = t.find(z => hasV(z, v)), g = w && (factorsOf(w).filter(z => hasV(z, v))), c = g && g.length === 1 && g[0].type === 'OperatorNode' && g[0].fn === 'pow' && numOf(g[0].args[1]) === 2 && unwrap(g[0].args[0]); if (k && numOf(k) > 0 && c && c.type === 'FunctionNode' && ['sin', 'cos'].includes(c.name) && lin(c.args[0])){ const kv = numOf(k), a = evalu(w, v, c.name === 'sin' ? (Math.PI / 2 - lin(c.args[0]).b) / lin(c.args[0]).a : -lin(c.args[0]).b / lin(c.args[0]).a); if (Math.abs(a + kv) > 1e-9) return 'It is an elliptic integral, the kind met in the arc length of an ellipse, and those are never elementary.'; } }
  if (one && pure.length === 1 && isX(pure[0])){ const e = pure[0].e, q = F0.q, L = q.type === 'FunctionNode' && lin(q.args[0]); if (e === 1 && L && !L.b && ['tan', 'cot', 'tanh', 'coth'].includes(q.name) || e === -1 && L && !L.b && ['asin', 'atan'].includes(q.name)) return `${K1} (it leads to the dilogarithm Li₂).`; if (e === -1 && q.name === 'ln' && L && L.b) return `${K1}: it is the dilogarithm Li₂.`; }
  if (oth.length === 1 && Math.abs(F0.e + 1) < 1e-9 && pure.length === 1 && isX(pure[0]) && pure[0].e === 1 && isF(F0, ['sin', 'cos', 'sinh', 'cosh']) && lin(arg(F0))) return `${K1} (it leads to the dilogarithm Li₂).`;
  return null;
}
CI.never = (src, v = 'x') => { try { return never(src && src.type ? src : parse(src, v), v); } catch (e){ return null; } };
// the first terms of the power series, integrated: an answer that always can be given near 0
// Taylor coefficients at 0 with truncated power series; null when a piece is outside the list
const tayl = (n, v, N) => { const zero = () => Array(N).fill(0), con = c => { const a = zero(); a[0] = c; return a; }, mul = (a, b) => { const c = zero(); for (let i = 0; i < N; i++) if (a[i]) for (let j = 0; i + j < N; j++) c[i + j] += a[i] * b[j]; return c; }, div = (a, b) => { if (!b[0]){ if (a[0] || !b.some(x => x)) return null; const k = b.findIndex(x => x); if (k < 1 || k > 4 || a.slice(0, k).some(x => Math.abs(x) > 1e-14)) return null; const cut = x => [...x.slice(k), ...Array(k).fill(0)]; return div(cut(a), cut(b)); } const c = zero(); for (let i = 0; i < N; i++){ let t = a[i]; for (let j = 1; j <= i; j++) t -= b[j] * c[i - j]; c[i] = t / b[0]; } return c; };
  const powr = (a, p) => { if (Number.isInteger(p) && p >= 0 && p < 40){ let r = con(1); for (let i = 0; i < p; i++) r = mul(r, a); return r; } if (!(a[0] > 0)) return null; const c = zero(); c[0] = a[0] ** p; for (let i = 1; i < N; i++){ let t = 0; for (let j = 1; j <= i; j++) t += (p * j - (i - j)) * a[j] * c[i - j]; c[i] = t / (i * a[0]); } return c; };
  const ex = a => { const c = zero(); c[0] = Math.exp(a[0]); for (let i = 1; i < N; i++){ let t = 0; for (let j = 1; j <= i; j++) t += j * a[j] * c[i - j]; c[i] = t / i; } return c; }, sc = (a, h) => { const S = zero(), C = zero(); S[0] = h ? Math.sinh(a[0]) : Math.sin(a[0]); C[0] = h ? Math.cosh(a[0]) : Math.cos(a[0]); for (let i = 1; i < N; i++){ let t = 0, u = 0; for (let j = 1; j <= i; j++){ t += j * a[j] * C[i - j]; u += j * a[j] * S[i - j]; } S[i] = t / i; C[i] = (h ? u : -u) / i; } return [S, C]; };
  const ln = a => { if (!(a[0] > 0)) return null; const d = div(a.map((x, i) => i + 1 < N ? (i + 1) * a[i + 1] : 0), a), c = zero(); c[0] = Math.log(a[0]); for (let i = 1; i < N; i++) c[i] = d[i - 1] / i; return c; };
  const go = q => { if (q.type === 'ParenthesisNode') return go(q.content); if (!hasV(q, v)){ const c = evalu(q, v, 0); return isFinite(c) ? con(c) : null; } if (q.type === 'SymbolNode'){ const a = zero(); a[1] = 1; return a; } const A = (q.args || []).map(go); if (!A.length || A.some(x => !x)) return null; const [a, b] = A;
    if (q.type === 'OperatorNode') switch (q.fn){ case 'add': return a.map((x, i) => x + b[i]); case 'subtract': return a.map((x, i) => x - b[i]); case 'unaryMinus': return a.map(x => -x); case 'multiply': return mul(a, b); case 'divide': return div(a, b); case 'pow': if (!hasV(q.args[1], v)) return powr(a, b[0]); { const l = ln(a); return l && ex(mul(b, l)); } default: return null; }
    if (q.type !== 'FunctionNode' || A.length !== 1) return null;
    switch (q.name || (q.fn && q.fn.name)){ case 'sqrt': return powr(a, .5); case 'cbrt': return powr(a, 1 / 3); case 'exp': return ex(a); case 'ln': case 'log': return ln(a); case 'sin': return sc(a)[0]; case 'cos': return sc(a)[1]; case 'tan': { const [S, C] = sc(a); return div(S, C); } case 'sinh': return sc(a, 1)[0]; case 'cosh': return sc(a, 1)[1]; default: return null; } };
  try { return go(n); } catch (e){ return null; } };
function series(f, v, terms = 4){ const L = [], T = tayl(f, v, 18); if (T){ T.slice(0, 14).forEach((y, i) => { if (L.length < terms && Math.abs(y) > 1e-12){ const c = y / (i + 1), r = rat(c); L.push([r && r[1] < 1e6 ? r : null, c, i + 1]); } }); return L.length ? wr(L, v) : null; } let d = f, k = 1, end = Date.now() + 700; for (let i = 0; i < 14 && L.length < terms && Date.now() < end; i++){ const y = evalu(d, v, 0); if (!isFinite(y)) return null; if (Math.abs(y) > 1e-12){ const c = y / k / (i + 1), r = rat(c); L.push([r && r[1] < 1e6 ? r : null, c, i + 1]); } try { d = simp(deriv(d, v)); } catch (e){ return null; } k *= i + 1; } return L.length ? wr(L, v) : null; }
function wr(L, v){
  return L.map(([r, c, p], j) => `${c < 0 ? (j ? ' − ' : '−') : j ? ' + ' : ''}${(a => p && a === '1' ? '' : a.includes('/') ? `(${a})` : a)(r ? fnum(Math.abs(r[0] / r[1])).length < 14 && r[1] !== 1 ? `${Math.abs(r[0])}/${r[1]}` : String(Math.abs(r[0] / r[1])) : String(+Math.abs(c).toPrecision(6)))}${v}${p > 1 ? '^' + p : ''}`).join('') + ' + …'; }
CI.series = (src, v = 'x', t) => { try { return series(src && src.type ? src : parse(src, v), v, t); } catch (e){ return null; } };

// an antiderivative of src in v, with its working; throws a plain-language error when the rules cannot do it
CI.antiderivative = (src, v) => {
  v = v && /^[A-Za-z_]\w*$/.test(String(v)) ? String(v) : 'x';
  const f = src && src.type ? src : parse(src, v);
  let R;
  try { R = integ(f, v, {d: 0, rw: 0}); if (!check(R.F, f, v)) R = algebra(f, v) || R; }
  catch (e){ R = algebra(f, v); if (!R){ const why = never(f, v); if (why){ const t = series(f, v), x = new Error(`${INT} ${show(f)} d${v}: ${NOWAY} No formula made of ordinary functions exists for it. ${why}${t ? ` Near 0 it is ${t} + C.` : ''} With two limits it still has a value: use the definite integral.`); Object.assign(x, {never: why, series: t}); throw x; } throw e.unknown ? new Error(e.message.replace(/^\(|\)$/g, '')) : e; } }
  let F = R.F;
  for (const z of [() => simp(F), () => gather(F), () => gather(simp(F)), () => gather(clean(F))]) try { const s = z(); if (raw(s).length <= raw(F).length && check(s, f, v)) F = s; } catch (e){}
  if (!check(F, f, v)) throw new Error(`The rules found ${show(F)}, but differentiating that does not give ${show(f)} again, so it is not shown as an answer.`);
  const steps = [S1('The integral', `${INT} ${show(f)} d${v}`)].concat(R.steps, [S1('Answer', `${INT} ${show(f)} d${v} = <b>${show(F)} + C</b>`), S1('Check by differentiating', `d/d${v} (${show(F)}) = ${show(deriv(F, v))} = ${show(f)} ✓`)]);
  return {F, text: showF(F), html: show(F), steps, integrand: show(f)};
};

/* numerical integration: the partition, the values at its points, and the sum */
const adsimpson = (f, a, b, eps = 1e-11) => {
  let N = 0;
  const S = (a, b, fa, fm, fb) => (b - a) / 6 * (fa + 4 * fm + fb);
  const rec = (a, b, fa, fm, fb, whole, eps, depth) => { const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2, fl = f(lm), fr = f(rm); if (++N > 60000 || !isFinite(fl + fr)) throw new Error('no value'); const L = S(a, m, fa, fl, fm), R = S(m, b, fm, fr, fb); if (depth <= 0 && Math.abs(L + R - whole) > 1e-8 * Math.max(1, Math.abs(whole))) throw new Error('no value'); // an asymptote inside the interval
    if (depth <= 0 || Math.abs(L + R - whole) <= 15 * eps) return L + R + (L + R - whole) / 15; return rec(a, m, fa, fl, fm, L, eps / 2, depth - 1) + rec(m, b, fm, fr, fb, R, eps / 2, depth - 1); };
  const P = 37, h = (b - a) / P; let s = 0;
  for (let i = 0; i < P; i++){ const x0 = a + i * h, x1 = x0 + h; s += rec(x0, x1, f(x0), f((x0 + x1) / 2), f(x1), S(x0, x1, f(x0), f((x0 + x1) / 2), f(x1)), eps / P, 40); }
  return s;
};
CI.METHODS = [['left', 'Left Riemann sum'], ['right', 'Right Riemann sum'], ['mid', 'Midpoint Riemann sum'], ['trap', 'Trapezoid rule'], ['simpson', 'Simpson’s rule']];
CI.numeric = (src, v, a, b, n, method) => {
  v = v && /^[A-Za-z_]\w*$/.test(String(v)) ? String(v) : 'x';
  const f = parse(src, v), F = x => evalu(f, v, x);
  a = +a; b = +b; n = +n; method = String(method || 'left').toLowerCase(); method = {midpoint: 'mid', middle: 'mid', trapezoid: 'trap', trapz: 'trap'}[method] || method;
  if (!CI.METHODS.some(m => m[0] === method)) throw new Error('The kind of sum is left, right or midpoint.');
  if (!isFinite(a) || !isFinite(b)) throw new Error('Give both limits as numbers.');
  if (!(n >= 1) || !Number.isInteger(n)) throw new Error('n is the number of parts: give a whole number of at least 1.');
  if (n > 2000) throw new Error('n is capped at 2000 parts here; the table would be unreadable above that.');
  if (!(b > a)) throw new Error('The upper limit must be greater than the lower one.');
  if (method === 'simpson' && n % 2) throw new Error('Simpson’s rule needs an even number of parts. Use n = ' + (n + 1) + ' or ' + (n - 1) + '.');
  const h = (b - a) / n, x = Array.from({length: n + 1}, (_, i) => a + i * h), fx = x.map(F);
  // a partition point without a value: not needed by this sum, or a hole with a limit, or an end where f is infinite
  const need = i => method === 'mid' ? false : method === 'left' ? i < n : method === 'right' ? i > 0 : true, gaps = [], had = (CI.METHODS.find(m => m[0] === method) || [])[1];
  for (let i = 0; i <= n; i++) if (need(i) && !isFinite(fx[i])){
    const at = s => { const L = [1e-3, 5e-4, 2.5e-4].map(d => F(x[i] + s * d * h)); if (!L.every(isFinite)) return Math.abs(F(x[i] + s * 1e-9 * h)) > 1e3 ? Infinity : NaN; const g = 2 * L[2] - L[1], q = 2 * L[1] - L[0]; return Math.abs(g - q) < 1e-5 * Math.max(1, Math.abs(g)) ? (8 * L[2] - 6 * L[1] + L[0]) / 3 : (w => w.every(isFinite) && Math.abs(w[2]) < 1e-7 && Math.abs(w[2]) < Math.abs(w[1]) && Math.abs(w[1]) < Math.abs(w[0]))([1e-4, 1e-7, 1e-10].map(d => F(x[i] + s * d * h))) ? 0 : Math.abs(L[2]) > Math.abs(L[0]) * 1.05 ? Infinity : NaN; };
    const l = i > 0 ? at(-1) : null, r = i < n ? at(1) : null, y = l == null ? r : r == null ? l : Math.abs(l - r) < 1e-5 * Math.max(1, Math.abs(l)) ? (l + r) / 2 : l === Infinity || r === Infinity ? Infinity : NaN;
    if (isFinite(y)){ const R = Math.abs(y) < 1e-8 ? 0 : (d => d ? Math.round(y * d) / d : y)([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 16, 20, 24].find(d => Math.abs(y * d - Math.round(y * d)) < 1e-6)); fx[i] = R; gaps.push(`f(${fnum(x[i])}) is not defined, but f tends to ${fnum(fx[i])} there: that limit is used for it.`); }
    else if (y === Infinity && (i === 0 || i === n)){ gaps.push(`f goes to infinity at the end ${v} = ${fnum(x[i])}, so ${had} cannot use that point. The midpoint sum never touches the ends: it is worked out here instead.`); method = 'mid'; break; }
    else throw new Error(y === Infinity ? `The function goes to infinity at x = ${fnum(x[i])}, inside the interval, so no sum over it means anything. Split the integral there: Calculus → Improper integrals says if each part converges.` : `The function has no value at x = ${fnum(x[i])}, one of the partition points, and no limit there from inside the interval. Move the interval so it stays inside the domain.`); }
  const mid = Array.from({length: n}, (_, i) => (x[i] + x[i + 1]) / 2), fm = mid.map(F); if (method === 'mid' && fm.some(y => !isFinite(y))) throw new Error('The function has no value at one of the midpoints. Use another n, or move the interval so it stays inside the domain.');
  let total, terms;
  if (method === 'left'){ terms = fx.slice(0, n); total = h * terms.reduce((s, y) => s + y, 0); }
  else if (method === 'right'){ terms = fx.slice(1); total = h * terms.reduce((s, y) => s + y, 0); }
  else if (method === 'mid'){ terms = fm; total = h * terms.reduce((s, y) => s + y, 0); }
  else if (method === 'trap'){ terms = fx; total = h * (fx[0] / 2 + fx.slice(1, n).reduce((s, y) => s + y, 0) + fx[n] / 2); }
  else { const odd = fx.filter((_, i) => i % 2 === 1).reduce((s, y) => s + y, 0), even = fx.filter((_, i) => i % 2 === 0 && i > 0 && i < n).reduce((s, y) => s + y, 0); total = h / 3 * (fx[0] + 4 * odd + 2 * even + fx[n]); terms = fx; }
  // the sum with its own coefficients, the middle left out when it is long
  const T = method === 'left' ? fx.slice(0, n).map((_, i) => [1, 'x', i]) : method === 'right' ? fx.slice(1).map((_, i) => [1, 'x', i + 1]) : method === 'mid' ? mid.map((_, i) => [1, 'm', i + 1]) : fx.map((_, i) => [i === 0 || i === n ? 1 : method === 'trap' ? 2 : i % 2 ? 4 : 2, 'x', i]);
  const W = T.map(([c, q, i]) => `${c === 1 ? '' : c}f(${q}${subn(i)})`), formula = `${{trap: '(h/2)', simpson: '(h/3)'}[method] || 'h'} [${(W.length > 6 ? [...W.slice(0, 3), '…', ...W.slice(-2)] : W).join(' + ')}]`;
  let exact = null; const Fg = gaps.length && method !== 'mid' ? z => { const y = F(z); if (isFinite(y)) return y; const i = Math.round((z - a) / h); return Math.abs(z - x[i]) < 1e-12 * (1 + Math.abs(z)) ? fx[i] : y; } : F; try { const q = adsimpson(Fg, a, b); if (isFinite(q)) exact = q; } catch (e){}
  const name = (CI.METHODS.find(m => m[0] === method) || CI.METHODS[0])[1];
  return {method, name, h, n, x, fx, mid, fm, total, formula, exact, error: exact == null ? null : total - exact, steps: [
    S1('The interval and its parts', `from a = ${fnum(a)} to b = ${fnum(b)} in n = ${n} equal parts`, `h = (b − a)/n = (${fnum(b)} − ${fnum(a)})/${n} = <b>${fnum(h)}</b>`, `xᵢ = a + i·h for i = 0, 1, …, ${n}`),
    ...(gaps.length ? [S1('Points without a value', ...gaps)] : []),
    S1(name, `the sum is ${formula}`, `= ${fnum(h)} × ${fnum(total / h)} = <b>${fnum(total)}</b>`),
    S1('Compared with the exact value', `${exact == null ? 'no exact value: the function goes to infinity inside the interval, or changes too fast there' : `the exact integral is ${fnum(exact)}`}${exact == null ? '' : `, so this sum is off by ${fnum(total - exact)}`}`)
  ]};
};
const subn = n => String(n).split('').map(d => '₀₁₂₃₄₅₆₇₈₉'[+d] || d).join('');

// the building blocks, for the differential equations and the multiple integrals (js/calcmore.js)
CI.kit = {math, gather, K, SY, add, mul, div, pow, neg, sub, fn, abs, numOf, simp, hasV, show, showF, evalu, parse, deriv, subst, clean, expand, flatten, factorsOf, poly, roots, linsolve, linArg, unwrap, setV, swap, anyNode, fnum, rat, KN, S1, polyNode, quotient, natLog, gaussL, algebra, check, isE, pMul, pDiv, pAdd, snap, oneFraction, anti: CI.antiderivative, adsimpson};

root.EC = root.EC || {};
root.EC.calcint = CI;
if (NODE) module.exports = CI;
})(typeof window !== 'undefined' ? window : globalThis);
