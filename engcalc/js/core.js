/* JScalc core: helpers, math engine (rad/deg), numeric methods, formatting. */
(function(){
'use strict';
const EC = window.EC = {};
EC.$ = (s, r = document) => r.querySelector(s);
EC.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
EC.esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
EC.store = {
  get(k, d){ try{ const v = localStorage.getItem('ec.' + k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('ec.' + k, JSON.stringify(v)); }catch(e){} }
};
/* Undo / redo for any JSON state: commit() after every change records the step (typing merges into one step). */
EC.hist = (get, set, onChange) => {
  let last = JSON.stringify(get()), lastT = 0, merging = false;
  const U = [], Rd = [], tell = () => onChange && onChange(h);
  const h = {
    commit(merge){ const s = JSON.stringify(get()); if (s === last) return; const now = Date.now();
      if (!(merge && merging && now - lastT < 1500)){ U.push(last); if (U.length > 150) U.shift(); }
      merging = !!merge; lastT = now; last = s; Rd.length = 0; tell(); },
    undo(){ if (!U.length) return false; Rd.push(last); last = U.pop(); merging = false; set(JSON.parse(last)); tell(); return true; },
    redo(){ if (!Rd.length) return false; U.push(last); last = Rd.pop(); merging = false; set(JSON.parse(last)); tell(); return true; },
    get canUndo(){ return U.length > 0; }, get canRedo(){ return Rd.length > 0; }
  };
  return h;
};
/* Small message at the bottom with an optional action ("Cleared · Undo"). */
EC.toast = (msg, label, fn, ms = 5000) => {
  let t = document.getElementById('toast');
  if (!t){ t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  clearTimeout(t._tm); t.innerHTML = '';
  const s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
  if (label && fn){ const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', () => { t.classList.remove('show'); fn(); }); t.appendChild(b); }
  t.classList.add('show'); t._tm = setTimeout(() => t.classList.remove('show'), ms);
};
EC.angle = EC.store.get('angle', 'rad');

/* ---------- math instances ---------- */
const R = math.create(math.all);           // radians (default math semantics)
const D = math.create(math.all);           // degrees for plain numbers
const K = Math.PI / 180;
const ov = {};
['sin','cos','tan','sec','csc','cot'].forEach(f => { ov[f] = x => typeof x === 'number' ? R[f](x * K) : (x && x.isUnit ? R[f](x.toNumber('rad')) : R[f](x)); });
['asin','acos','atan','asec','acsc','acot'].forEach(f => { ov[f] = x => { const r = R[f](x); return typeof r === 'number' ? r / K : r; }; });
ov.atan2 = (y, x) => { const r = R.atan2(y, x); return typeof r === 'number' ? r / K : r; };
D.import(ov, {override: true});
EC.R = R; EC.D = D;
EC.M = () => EC.angle === 'deg' ? D : R;
EC.scope = new Map();

/* ---------- numeric methods ---------- */
const N = EC.num = {};
N.fn = (src, v = 'x', inst) => {
  const M = inst || R;
  const node = typeof src === 'string' ? M.parse(prep(src)) : src;
  const c = node.compile();
  return x => { try{ const s = new Map(EC.scope); s.set(v, x); const y = c.evaluate(s); return typeof y === 'number' ? y : (y && typeof y.re === 'number' && Math.abs(y.im) < 1e-12 ? y.re : NaN); }catch(e){ return NaN; } };
};
// "lhs = rhs" -> lhs - rhs
function prep(s){
  s = String(s).replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/π/g,'pi').replace(/√/g,'sqrt')
    .replace(/\bln\s*\(/g, 'log(').replace(/\bnCr\s*\(/g, 'combinations(').replace(/\bnPr\s*\(/g, 'permutations(');
  return s;
}
EC.prep = prep;
N.eqToExpr = s => {
  s = prep(s);
  const m = s.split(/(?<![=<>!])=(?!=)/);
  if (m.length === 2) return `(${m[0]})-(${m[1]})`;
  const e = s.split('==');
  if (e.length === 2) return `(${e[0]})-(${e[1]})`;
  return s;
};
N.bisect = (f, a, b, fa, fb) => {
  for (let i = 0; i < 200; i++){
    const m = (a + b) / 2, fm = f(m);
    if (!isFinite(fm)) return null;
    if (fm === 0 || (b - a) / 2 < 1e-15 * Math.max(1, Math.abs(m))) return m;
    if (fa * fm < 0){ b = m; fb = fm; } else { a = m; fa = fm; }
  }
  return (a + b) / 2;
};
N.golden = (g, a, b) => { // minimise g on [a,b]
  const r = (Math.sqrt(5) - 1) / 2; let c = b - r * (b - a), d = a + r * (b - a);
  for (let i = 0; i < 120; i++){ if (g(c) < g(d)) b = d; else a = c; c = b - r * (b - a); d = a + r * (b - a); }
  return (a + b) / 2;
};
N.dedupe = (xs, tol) => { xs.sort((p, q) => p - q); const o = []; for (const x of xs) if (!o.length || Math.abs(x - o[o.length - 1]) > tol) o.push(x); return o; };
N.clean = x => { const r = Math.round(x); if (Math.abs(x - r) < 1e-9 * Math.max(1, Math.abs(x))) return r === 0 ? 0 : r; return Math.abs(x) < 1e-13 ? 0 : x; };
N.roots = (f, a, b, n = 4000) => {
  const h = (b - a) / n, out = []; let x0 = a, y0 = f(a), ym = NaN, xm = NaN;
  for (let i = 1; i <= n; i++){
    const x1 = a + i * h, y1 = f(x1);
    if (isFinite(y0) && isFinite(y1)){
      if (y0 === 0) out.push(x0);
      else if (y0 * y1 < 0){
        const r = N.bisect(f, x0, x1, y0, y1);
        if (r != null){ const fr = Math.abs(f(r)); if (fr <= 1e-6 * (Math.abs(y0) + Math.abs(y1)) + 1e-9) out.push(r); }
      } else if (isFinite(ym) && Math.abs(y0) < Math.abs(ym) && Math.abs(y0) < Math.abs(y1) && ym * y1 > 0){
        // touching root candidate (local min of |f| without sign change)
        const r = N.golden(x => Math.abs(f(x)), xm, x1);
        const s = Math.max(Math.abs(ym), Math.abs(y1), 1);
        if (Math.abs(f(r)) < 1e-9 * s) out.push(r);
      }
    }
    xm = x0; ym = y0; x0 = x1; y0 = y1;
  }
  if (isFinite(y0) && y0 === 0) out.push(x0);
  return N.dedupe(out.map(N.clean), Math.max(1e-7, h * 1e-3));
};
N.dfn = f => x => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
N.extrema = (f, a, b, n = 2000) => {
  const g = N.dfn(f), xs = N.roots(g, a, b, n), out = [];
  for (const x of xs){
    const h = 1e-3 * Math.max(1, Math.abs(x)) * (b - a) / 100;
    const y = f(x), l = f(x - h), r = f(x + h);
    if (!isFinite(y)) continue;
    if (y > l && y > r) out.push({x, y, k: 'max'}); else if (y < l && y < r) out.push({x, y, k: 'min'});
  }
  return out;
};
N.simpson = (f, a, b, eps = 1e-10) => {
  const S = (a, b, fa, fm, fb) => (b - a) / 6 * (fa + 4 * fm + fb);
  const rec = (a, b, fa, fm, fb, whole, eps, depth) => {
    const m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2, flm = f(lm), frm = f(rm);
    const left = S(a, m, fa, flm, fm), right = S(m, b, fm, frm, fb);
    if (depth <= 0 || Math.abs(left + right - whole) <= 15 * eps) return left + right + (left + right - whole) / 15;
    return rec(a, m, fa, flm, fm, left, eps / 2, depth - 1) + rec(m, b, fm, frm, fb, right, eps / 2, depth - 1);
  };
  if (a === b) return 0;
  // split into panels for robustness
  const P = 64, h = (b - a) / P; let s = 0;
  for (let i = 0; i < P; i++){
    const x0 = a + i * h, x1 = x0 + h, fa = f(x0), fb = f(x1), fm = f((x0 + x1) / 2);
    s += rec(x0, x1, fa, fm, fb, S(x0, x1, fa, fm, fb), eps / P, 40);
  }
  return s;
};
N.integrate = (f, a, b) => {
  if (isFinite(a) && isFinite(b)) return N.simpson(f, a, b);
  // infinite limits: x = t/(1-t^2)
  const g = t => { const x = t / (1 - t * t); return f(x) * (1 + t * t) / Math.pow(1 - t * t, 2); };
  const ta = isFinite(a) ? (a === 0 ? 0 : (-1 + Math.sqrt(1 + 4 * a * a)) / (2 * a)) : -1 + 1e-9;
  const tb = isFinite(b) ? (b === 0 ? 0 : (-1 + Math.sqrt(1 + 4 * b * b)) / (2 * b)) : 1 - 1e-9;
  return N.simpson(g, ta, tb);
};
N.limit = (f, a) => {
  const side = s => { let last = NaN; for (let k = 3; k <= 9; k++){ const v = f(a + s * Math.pow(10, -k)); if (isFinite(v)) last = v; } return last; };
  const L = side(-1), Rr = side(1);
  return {left: L, right: Rr};
};
// Durand–Kerner for polynomial roots; coefficients highest degree first
N.polyRoots = c => {
  while (c.length && Math.abs(c[0]) < 1e-14) c = c.slice(1);
  const n = c.length - 1; if (n < 1) return [];
  const a = c.map(v => v / c[0]);
  let z = []; for (let i = 0; i < n; i++) z.push(math.complex({r: Math.pow(1 + Math.max(...a.map(Math.abs)), 1 / n) * 0.9, phi: 2 * Math.PI * i / n + 0.4}));
  const ev = x => a.reduce((s, k) => math.add(math.multiply(s, x), k), math.complex(0, 0));
  for (let it = 0; it < 800; it++){
    let delta = 0;
    z = z.map((zi, i) => {
      let den = math.complex(1, 0); z.forEach((zj, j) => { if (i !== j) den = math.multiply(den, math.subtract(zi, zj)); });
      const nz = math.subtract(zi, math.divide(ev(zi), den)); delta = Math.max(delta, math.abs(math.subtract(nz, zi))); return nz;
    });
    if (delta < 1e-15) break;
  }
  return z.map(v => ({re: N.clean(v.re), im: Math.abs(v.im) < 1e-9 * Math.max(1, Math.abs(v.re)) ? 0 : N.clean(v.im)}))
          .sort((p, q) => (p.im !== 0) - (q.im !== 0) || p.re - q.re || p.im - q.im);
};
N.polyCoeffs = (src, v) => { // returns highest-first or null
  try{
    const r = R.rationalize(R.parse(src), {}, true);
    if (!r.variables || r.variables.length !== 1 || r.variables[0] !== v) return null;
    if (r.expression && r.expression.type === 'OperatorNode' && r.expression.op === '/') return null;
    return r.coefficients.map(Number).reverse();
  }catch(e){ return null; }
};

/* ---------- formatting ---------- */
const F = EC.fmt = {};
const FO = {precision: 12, lowerExp: -9, upperExp: 15};
F.num = x => {
  if (typeof x !== 'number') return F.any(x);
  if (Number.isNaN(x)) return 'NaN';
  if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
  x = N.clean(x);
  return R.format(x, FO).replace(/^-/, '−');
};
F.any = v => {
  if (v == null) return '';
  if (typeof v === 'number') return F.num(v);
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'function') return 'ƒ ' + (v.syntax || v.name || '');
  if (v && v.isComplex){ const re = N.clean(v.re), im = N.clean(v.im); return R.format(R.complex(re, im), FO); }
  return R.format(v, FO);
};
const PRE = {'-15':'f','-12':'p','-9':'n','-6':'µ','-3':'m','0':'','3':'k','6':'M','9':'G','12':'T'};
F.eng = x => {
  if (typeof x !== 'number' || !isFinite(x) || x === 0) return null;
  const e = Math.floor(Math.log10(Math.abs(x)) / 3) * 3;
  if (e < -15 || e > 12) return null;
  const m = x / Math.pow(10, e);
  return R.format(N.clean(m), {precision: 6}) + (PRE[e] ? ' ' + PRE[e] : '');
};
F.frac = x => {
  if (typeof x !== 'number' || !isFinite(x) || Number.isInteger(x)) return null;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = x;
  for (let i = 0; i < 30; i++){
    const a = Math.floor(b); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
    if (k1 > 100000) return null;
    if (Math.abs(x - h1 / k1) < 1e-12 * Math.max(1, Math.abs(x))) return k1 === 1 ? null : `${h1}/${k1}`.replace(/^-/, '−');
    b = 1 / (b - a); if (!isFinite(b)) break;
  }
  return null;
};
// known multiples of pi / sqrt
F.sym = x => {
  if (typeof x !== 'number' || !isFinite(x) || x === 0) return null;
  const q = F.frac(x / Math.PI); if (q && q.length < 7) return q.replace(/^(−?)1\//, '$1π/').replace(/^(−?\d+)\//, '$1π/');
  if (Number.isInteger(N.clean(x / Math.PI)) && Math.abs(x / Math.PI) < 100) return (N.clean(x / Math.PI) === 1 ? '' : N.clean(x / Math.PI)) + 'π';
  for (const s of [2, 3, 5, 6, 7]){ const r = x / Math.sqrt(s), q2 = F.frac(r); if (Number.isInteger(N.clean(r)) && Math.abs(r) < 50) return (N.clean(r) === 1 ? '' : N.clean(r)) + '√' + s; if (q2 && q2.length < 6) return q2.replace('/', '√' + s + '/').replace(/^(−?)1√/, '$1√'); }
  return null;
};

/* ---------- custom parser functions (always radians for calculus) ---------- */
function makeFns(){
  const val = (node, scope) => node.compile().evaluate(scope);
  const subScope = (scope, v, x) => { const s = new Map(EC.scope); try{ if (scope && scope.forEach) scope.forEach((val, key) => s.set(key, val)); }catch(e){} s.set(v, x); return s; };
  const exprOf = n => (n.type === 'OperatorNode' && n.fn === 'equal') ? new R.OperatorNode('-', 'subtract', [n.args[0], n.args[1]]) : n;
  function deriv(args, M, scope){
    const v = args[1] ? args[1].name : 'x';
    const d = R.simplify(R.derivative(args[0], v));
    if (args[2]){ const x0 = val(args[2], scope); return d.compile().evaluate(subScope(scope, v, x0)); }
    return d.toString();
  }
  function integ(args, M, scope){
    const v = args[1] ? args[1].name : 'x';
    if (args.length < 4) throw new Error('integ(f, x, a, b): give the integration limits');
    const c = args[0].compile(), a = val(args[2], scope), b = val(args[3], scope);
    const f = x => { const y = c.evaluate(subScope(scope, v, x)); return typeof y === 'number' ? y : NaN; };
    return N.clean(N.integrate(f, a, b));
  }
  function solve(args, M, scope){
    const node = exprOf(args[0]), v = args[1] ? args[1].name : 'x';
    const src = node.toString();
    const pc = N.polyCoeffs(src, v);
    if (pc && pc.length > 1){
      const rs = N.polyRoots(pc);
      return R.matrix(rs.map(r => r.im === 0 ? r.re : R.complex(r.re, r.im)));
    }
    const a = args[2] ? val(args[2], scope) : -1000, b = args[3] ? val(args[3], scope) : 1000;
    const c = node.compile();
    const f = x => { try{ const y = c.evaluate(subScope(scope, v, x)); return typeof y === 'number' ? y : NaN; }catch(e){ return NaN; } };
    let rs = N.roots(f, a, b, 20000);
    if (!rs.length) rs = N.roots(f, -10, 10, 20000);
    return R.matrix(rs);
  }
  function lim(args, M, scope){
    const v = args[1] ? args[1].name : 'x', a = val(args[2], scope), c = args[0].compile();
    const f = x => { const y = c.evaluate(subScope(scope, v, x)); return typeof y === 'number' ? y : NaN; };
    const {left, right} = N.limit(f, a);
    if (Math.abs(left - right) < 1e-5 * Math.max(1, Math.abs(left))) return N.clean(Math.round(left * 1e9) / 1e9);
    throw new Error(`The limit does not exist: from the left ${F.num(left)}, from the right ${F.num(right)}`);
  }
  function par(a, b){ return R.divide(R.multiply(a, b), R.add(a, b)); } // parallel resistors
  function db(x){ return 20 * Math.log10(x); }
  [deriv, integ, solve, lim].forEach(f => f.rawArgs = true);
  const fns = {deriv, integ, solve, lim, par, db};
  R.import(fns, {override: true}); D.import(fns, {override: true});
}
makeFns();

/* evaluate a user line with the current angle instance */
EC.evaluate = src => {
  let s = prep(src).trim();
  if (!s) return undefined;
  // a lone '=' that is not an assignment becomes equality (e.g. inside solve)
  const isAssign = /^\s*[A-Za-z_]\w*\s*(\([^()]*\))?\s*=(?!=)/.test(s);
  if (!isAssign) s = s.replace(/(?<![=<>!])=(?!=)/g, '==');
  const res = EC.M().evaluate(s, EC.scope);
  if (res && res.entries && res.isResultSet) return res.entries[res.entries.length - 1];
  return res;
};
})();
