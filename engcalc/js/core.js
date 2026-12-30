/* JScalc core: helpers, math engine (rad/deg), numeric methods, formatting. */
(function(){
'use strict';
const EC = window.EC = window.EC || {};   // the calculus engine (js/calcint.js) is loaded before this file and puts itself here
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
/* units the converter has and math.js does not */
const UNITS = {mph: '0.44704 m/s', kph: '1000 m/hour', knot: '1852 m/hour', slug: '14.593902937206364 kg', ksi: '1000 psi', cal: '4.184 J', kcal: '4184 J', Ah: '3600 C', mAh: '3.6 C', rpm: '0.10471975511965977 rad/s'};
for (const M of [R, D]) for (const u in UNITS) M.createUnit(u, {definition: UNITS[u], ...(u === 'knot' ? {aliases: ['knots']} : u === 'slug' ? {aliases: ['slugs']} : {})});
EC.R = R; EC.D = D;
EC.M = () => EC.angle === 'deg' ? D : R;
EC.scope = new Map();
const DEFS = new WeakMap();   // what a function typed in the calculator was written as

/* ---------- numeric methods ---------- */
const N = EC.num = {};
N.fn = (src, v = 'x', inst) => {
  const M = inst || R;
  const node = typeof src === 'string' ? M.parse(prep(src)) : src;
  const c = node.compile();
  return x => { try{ const s = new Map(EC.scope); s.set(v, x); const y = c.evaluate(s); return typeof y === 'number' ? y : (y && typeof y.re === 'number' && Math.abs(y.im) < 1e-12 ? y.re : NaN); }catch(e){ return NaN; } };
};
// "lhs = rhs" -> lhs - rhs
// ln( is left alone: log is base 10 here (see makeFns) and ln is the natural log, so the two are not interchangeable.
/* digits of an Arabic or Persian keyboard, with their decimal and thousands marks; °C and °F */
const latin = EC.latin = s => String(s).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0).replace(/(\d)٫(?=\d)/g, '$1.').replace(/(\d)٬(?=\d)/g, '$1').replace(/،/g, ',').replace(/٪/g, '%');
function prep(s){
  // lim(1/x, x, 0+): the sign after the point is the side
  if (/\blim\s*\(/.test(s)) s = s.replace(/([\w.)])\s*[⁺+]\s*\)/g, '$1, right)').replace(/([\w.)])\s*(?:⁻|[-−])\s*\)/g, '$1, left)').replace(/∞/g, 'inf');
  s = latin(s).replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/π/g,'pi').replace(/√/g,'sqrt')
    .replace(/\s*°\s*([CF])\b/g, ' deg$1').replace(/\bnCr\s*\(/g, 'combinations(').replace(/\bnPr\s*\(/g, 'permutations(')
    .replace(/(\d*\.?\d+)\s*%\s*of\b/gi, '($1/100)*');   // "10% of 250" = 25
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
// both sides agree: f(a) itself when f is continuous there, else the middle of the two sides (their first-order errors cancel)
N.limVal = (f, a, L) => { const m = (L.left + L.right) / 2, y = isFinite(a) ? f(a) : NaN; return isFinite(y) && Math.abs(y - m) < 1e-5 * Math.max(1, Math.abs(m)) ? y : Math.round(m * 1e9) / 1e9; };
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
  if (v && v.isUnit) return R.format(v, FO).replace(/\s*\/\s*/g, '/');   // "27.78 m/s", not "27.78 m / s"
  return R.format(v, FO);
};
const PRE = {'-15':'f','-12':'p','-9':'n','-6':'µ','-3':'m','0':'','3':'k','6':'M','9':'G','12':'T'};
const SUP = {'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'};
// Engineering notation. A plain number has no unit, so it is written "500 × 10⁻³" and never with an SI letter:
// "500 m" reads as metres. The letter is only for a number a unit follows, so those callers ask for it (pre = true).
F.eng = (x, pre) => {
  if (typeof x !== 'number' || !isFinite(x) || x === 0) return null;
  const e = Math.floor(Math.log10(Math.abs(x)) / 3) * 3;
  if (e < -15 || e > 12) return null;
  const m = x / Math.pow(10, e);
  const s = R.format(N.clean(m), {precision: 6}).replace(/^-/, '−');   // the same minus as F.num
  if (pre) return s + (PRE[e] ? ' ' + PRE[e] : '');
  return e === 0 ? s : s + ' × 10' + String(e).split('').map(c => SUP[c]).join('');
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
// kept before the overrides below replace them on the instance
const POW = R.pow.bind(R), INV = R.inv.bind(R), UNITOF = R.unit.bind(R), LOGN = R.log.bind(R);
const RESERVED = new Set(['pi','e','i','tau','phi','Infinity','NaN','true','false','E','PI','LN2','LN10','SQRT2']);
// y as a fraction p/q with a small denominator, or null
const ratOf = y => {
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = y;
  for (let i = 0; i < 30; i++){
    const a = Math.floor(b); [h1, h0] = [a * h1 + h0, h1]; [k1, k0] = [a * k1 + k0, k1];
    if (k1 > 1000) return null;
    if (Math.abs(y - h1 / k1) < 1e-12 * Math.max(1, Math.abs(y))) return [h1, k1];
    b = 1 / (b - a); if (!isFinite(b)) return null;
  }
  return null;
};
/* Symbolic work runs on an untouched math.js, where log means the natural log: d/dx 2^x contains log(2), and with the
   base-10 log above that constant would come out as 0.301. So ln and log are translated on the way in and on the way out. */
const PR = math.create(math.all), PD = math.create(math.all); PD.import(ov, {override: true});
EC.pureM = () => EC.angle === 'deg' ? PD : PR; EC.pure = PR;
const isF = (n, f, k) => n.type === 'FunctionNode' && n.fn && n.fn.name === f && (k == null || n.args.length === k);
const toNat = n => isF(n, 'ln', 1) ? new PR.FunctionNode('log', n.args.map(a => a.transform(toNat))) : isF(n, 'log', 1) || isF(n, 'log10', 1) ? new PR.FunctionNode('log', [n.args[0].transform(toNat), new PR.ConstantNode(10)]) : n;
const fromNat = n => isF(n, 'log', 1) ? new PR.FunctionNode('ln', n.args.map(a => a.transform(fromNat))) : isF(n, 'log', 2) && String(n.args[1]) === '10' ? new PR.FunctionNode('log', [n.args[0].transform(fromNat)]) : n;
EC.derivative = (node, v = 'x') => R.parse(PR.simplify(PR.derivative(PR.parse(node.toString()).transform(toNat), v)).transform(fromNat).toString());
function makeFns(){
  const val = (node, scope) => node.compile().evaluate(scope);
  const subScope = (scope, v, x) => { const s = new Map(EC.scope); try{ if (scope && scope.forEach) scope.forEach((val, key) => s.set(key, val)); }catch(e){} s.set(v, x); return s; };
  const exprOf = n => (n.type === 'OperatorNode' && n.fn === 'equal') ? new R.OperatorNode('-', 'subtract', [n.args[0], n.args[1]]) : n;
  // inf, -inf, oo typed as a limit
  const END = n => { const s = n.toString().replace(/[\s()]/g, ''), m = /^(-?)(inf|infinity|oo)$/i.exec(s); return m ? (m[1] ? -Infinity : Infinity) : null; };
  // f(x) defined in the calculator, written out: lim(f(x)/x, x, 0)
  const inlined = (n, d = 0) => n.transform(q => { const g = q.type === 'FunctionNode' && q.fn && EC.scope.get(q.fn.name); if (typeof g !== 'function' || d > 8) return q; const m = DEFS.get(g); if (!m) return q; const {P, src} = m; return new R.ParenthesisNode(inlined(R.parse(src), d + 1).transform(z => z.isSymbolNode && P.includes(z.name) ? new R.ParenthesisNode(q.args[P.indexOf(z.name)]) : z)); });
  /* the area under f from a to b: {v} or {diverges}. An infinite limit, or a point where f has no value, goes to the improper integrals */
  EC.area = (node, v, f, a, b) => {
    const C = EC.calcmore, odd = C && (!isFinite(a) || !isFinite(b) || a !== b && (![a, b].every(x => isFinite(f(x))) || C.breaks(f, Math.min(a, b), Math.max(a, b)).length));
    if (odd){ const t = x => isFinite(x) ? String(x) : x > 0 ? 'inf' : '-inf', src = v === 'x' ? node : node.transform(q => q.isSymbolNode && q.name === v ? new R.SymbolNode('x') : q); let o = null; try { o = C.definite({F: src.toString(), a: t(a), b: t(b)}).ans; } catch (e){} if (o){ if (o.conv === false) return {diverges: true}; if (isFinite(o.I)) return {v: N.clean(o.I)}; } }
    const y = N.clean(N.integrate(f, a, b)); if (!isFinite(y)) throw new Error('f(x) has no real value on part of this interval, so the program cannot find this area.'); return {v: y};
  };
  /* derivatives, integrals and limits are worked in radians, also while the calculator is in degrees: (sin x)′ = cos x is true only there */
  const rad = args => EC.angle === 'deg' ? args.map(n => R.parse(n.toString())) : args;
  function deriv(args, M, scope){
    args = rad(args);
    const v = args[1] ? args[1].name : 'x';
    const d = EC.derivative(args[0], v);
    if (args[2]){ const x0 = val(args[2], scope); return d.compile().evaluate(subScope(scope, v, x0)); }
    return d.toString();
  }
  function integ(args, M, scope){
    args = rad(args);
    const v = args[1] ? args[1].name : 'x';
    // no limits: an antiderivative, worked out by the calculus engine (see js/calcint.js)
    if (args.length < 4){
      if (!EC.calcint) throw new Error('integ(f, x): the calculus engine is not loaded.');
      const r = EC.calcint.antiderivative(args[0].toString(), v);
      // the same integral in x, for the Solve card; null when x is already used as a constant in it
      const names = new Set(); args[0].traverse(n => { if (n.isSymbolNode) names.add(n.name); });
      r.src = v !== 'x' && names.has('x') ? null : args[0].transform(n => n.isSymbolNode && n.name === v ? new R.SymbolNode('x') : n).toString();
      EC.lastIntegral = r;
      return r.text;
    }
    const c = (EC.angle === 'deg' ? inlined(args[0]) : args[0]).compile(), a = END(args[2]) ?? val(args[2], scope), b = END(args[3]) ?? val(args[3], scope);
    const f = x => { const y = c.evaluate(subScope(scope, v, x)); return typeof y === 'number' ? y : NaN; };
    const r = EC.area(inlined(args[0]), v, f, a, b); if (r.diverges) throw new Error('This integral diverges: the area has no finite value.'); return r.v;
  }
  function solve(args, M, scope){
    // a system is a list of equations: say where it is solved instead of returning an empty list
    if (args[0] && args[0].type === 'ArrayNode' && args[0].items.length > 1)
      throw new Error('solve() takes one equation in one unknown. A system of equations goes in Solve → System, which solves it exactly.');
    if (args[1] && args[1].type === 'ArrayNode' && args[1].items.length > 1)
      throw new Error('solve() takes one unknown, e.g. solve(x^2-4=0, x). A system of equations goes in Solve → System.');
    const node = exprOf(args[0]), v = args[1] ? args[1].name : 'x';
    const src = node.toString(), nat = s => s.replace(/\blog10\(/g, '(1/log(10))*log(');
    // only trigonometric functions of the unknown: the general solution, unless a range was asked for
    if (EC.ineq && !args[2]){ let g = null; try { g = EC.ineq.general(nat(src), '0', v, EC.ineq.opts()); } catch (e){}
      if (g) return g.none ? `no real solution (${EC.NOWAY})` : g.all ? `true for every ${v}` : `${g.fam.map(q => `${v} = ${q.t}`).join('  or  ')}   (n = 0, ±1, ±2, …)`; }
    // a second unknown left in the equation cannot be solved for the first one: name it
    const more = new Set();
    try{ node.traverse((n, p, parent) => { if (n.isSymbolNode && !(parent && parent.isFunctionNode && p === 'fn') && n.name !== v && !RESERVED.has(n.name) && !EC.scope.has(n.name)) more.add(n.name); }); }catch(e){}
    if (more.size) throw new Error(`solve() has more than one unknown here (${[...more].join(', ')}). Solve for ${v} with the others given a value, or use Solve → System.`);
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
    args = rad(args);
    const L = EC.limits; if (!L) throw new Error('lim(f, x, a): the limits engine is not loaded.');
    if (args.length < 3) throw new Error('lim(f, x, a): give the function, the variable and the point: a number, inf or -inf. For one side write 0+ or 0-.');
    const v = args[1].name || 'x', e = END(args[2]), S = args[3] ? String(args[3].value || args[3].name || '') : '', sd = /^(right|\+)$/i.test(S) ? 1 : /^(left|-)$/i.test(S) ? -1 : 0, r = L.at(L.read(inlined(args[0]).toString(), v), v, e ?? val(args[2], scope), sd, {scope: EC.scope, other: (q, A) => { const g = EC.scope.get(q.fn.name) || EC.calcint.special[q.fn.name] || R[q.fn.name]; try { return g(...A); } catch (e){ return NaN; } }});
    EC.lastLimit = {r, say: L.valT(r), f: inlined(args[0]).transform(q => q.isSymbolNode && q.name === v && v !== 'x' ? new R.SymbolNode('x') : q).toString(), a: args[2].toString(), sd};
    if (r.k === 'num') return N.clean(r.v); if (r.k === 'inf') return r.s * Infinity; EC.lastLimit = null;
    if (r.k === 'two') throw new Error(`The limit does not exist: from the left ${L.valT(r.left)}, from the right ${L.valT(r.right)}`);
    if (r.k === 'osc') throw new Error(`The limit does not exist: ${r.big ? 'the function swings wider and wider' : `the function keeps moving between ${F.num(r.lo)} and ${F.num(r.hi)}`}`);
    if (r.k === 'none') throw new Error('The function has no real values near this point, so there is no limit.');
    throw new Error(L.LIMIT);
  }
  // numerical integration: the same sums the Calculus panel shows, for typing straight in
  function sumArgs(args, M, scope, fname){
    if (args.length < 5) throw new Error(`${fname}(f, x, a, b, n): give the variable and both limits and the number of parts.`);
    return {a: val(args[2], scope), b: val(args[3], scope), n: val(args[4], scope)};
  }
  function riemann(args, M, scope){
    const kind = args[5] ? String(args[5].value || args[5].name || 'left') : 'left';
    const {a, b, n} = sumArgs(args, M, scope, 'riemann');
    const r = EC.calcint.numeric(args[0].toString(), args[1].name, a, b, n, kind);
    return N.clean(r.total);
  }
  function trapz(args, M, scope){
    const {a, b, n} = sumArgs(args, M, scope, 'trapz');
    return N.clean(EC.calcint.numeric(args[0].toString(), args[1].name, a, b, n, 'trap').total);
  }
  function simpson(args, M, scope){
    const {a, b, n} = sumArgs(args, M, scope, 'simpson');
    return N.clean(EC.calcint.numeric(args[0].toString(), args[1].name, a, b, n, 'simpson').total);
  }
  function par(a, b){ return R.divide(R.multiply(a, b), R.add(a, b)); } // parallel resistors
  function db(x){ return 20 * Math.log10(x); }
  // log is base 10, the way an engineering calculator writes it; ln stays the natural log
  function log(x, base){ return base === undefined ? R.log10(x) : LOGN(x, base); }
  function ln(x){ return LOGN(x); }
  // a negative number to a power with an odd denominator under it has a real root: (−8)^(1/3) = −2, not the complex principal root
  function pow(x, y){
    if (typeof x === 'number' && x < 0 && typeof y === 'number' && !Number.isInteger(y)){
      const q = ratOf(y);
      if (q && q[1] > 1 && q[1] % 2 === 1) return (q[0] % 2 ? -1 : 1) * Math.pow(-x, y);
    }
    return POW(x, y);
  }
  // a matrix that cannot be inverted says so, instead of printing numbers around 1e15
  function inv(A){
    let singular = false;
    try{
      const a = A && A.toArray ? A.toArray() : A;
      if (Array.isArray(a) && Array.isArray(a[0]) && a.length === a[0].length){
        // against the product of the row lengths (Hadamard's bound), so rows of very different size, such as nF next to kΩ, are not called singular
        const mag = v => typeof v === 'number' ? Math.abs(v) : v && typeof v.re === 'number' ? Math.hypot(v.re, v.im) : 0, sc = a.reduce((s, r) => s * Math.hypot(...r.map(mag)), 1);
        const d = R.det(A), dm = Math.abs(typeof d === 'number' ? d : d && typeof d.re === 'number' ? Math.hypot(d.re, d.im) : 0);
        singular = !(dm > 1e-14 * sc);
      }
    }catch(e){}
    if (singular) throw new Error('Cannot calculate inverse, determinant is zero');
    return INV(A);
  }
  // unit(3, 'cm') makes a unit; unit([3, 4, 0]) is the unit vector in that direction
  function unit(...a){
    const x = a[0];
    if (a.length === 1 && (Array.isArray(x) || (x && x.isMatrix))){
      const n = R.norm(x);
      if (!(n > 0)) throw new Error('A zero vector has no direction, so it has no unit vector.');
      return R.divide(x, n);
    }
    return UNITOF(...a);
  }
  // reduced row echelon form and rank; a pivot is compared with the size of its own column, so rounding is not taken for one
  function rref(A){ const M = rows(A), n = M.length, m = M[0].length, tol = 1e-10 * Math.max(1e-300, ...M.flat().map(Math.abs)); let r = 0;
    for (let c = 0; c < m && r < n; c++){ let p = r; for (let i = r + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; if (Math.abs(M[p][c]) <= tol) continue; [M[r], M[p]] = [M[p], M[r]]; const d = M[r][c]; M[r] = M[r].map(x => x / d); for (let i = 0; i < n; i++) if (i !== r){ const k = M[i][c]; if (k) M[i] = M[i].map((x, j) => j === c ? 0 : Math.abs(x - k * M[r][j]) < 1e-13 * Math.max(Math.abs(x), Math.abs(k * M[r][j])) ? 0 : x - k * M[r][j]); } r++; }
    const o = R.matrix(M.map(q => q.map(x => N.clean(x)))); o.rk = r; return o; }
  function rows(A){ let a = A && A.toArray ? A.toArray() : A; if (Array.isArray(a) && !Array.isArray(a[0])) a = [a]; if (!Array.isArray(a) || !a.length || a.flat().some(x => typeof x !== 'number')) throw new Error('Write a matrix of real numbers, for example rank([1, 2; 3, 4]).'); return a.map(q => q.slice()); }
  function rank(A){ return rref(A).rk; }
  // the names people type that mathjs spells differently
  function stdev(...a){ return R.std(...a); }
  function fact(x){ return R.factorial(x); }
  function avg(...a){ return R.mean(...a); }
  [deriv, integ, solve, lim, riemann, trapz, simpson].forEach(f => f.rawArgs = true);
  const fns = {deriv, integ, solve, lim, riemann, trapz, simpson, par, db, log, ln, pow, inv, unit, stdev, fact, avg, rank, rref};
  R.import(fns, {override: true}); D.import(fns, {override: true});
}
makeFns();

/* evaluate a user line with the current angle instance */
/* why an answer is infinite: {zero: a division by zero} | {log} | {big: 'the number, worked out with more room'} | {} */
EC.infinite = src => {
  let n; try { n = R.parse(prep(src)); } catch (e){ return {}; } const M = EC.M(), at = q => { try { return M.parse(q.toString()).compile().evaluate(new Map(EC.scope)); } catch (e){ return NaN; } }; let o = null, wide = false;
  n.traverse(q => { if (o) return; if (q.type === 'OperatorNode' && q.fn === 'divide' && at(q.args[1]) === 0 || q.type === 'OperatorNode' && q.fn === 'pow' && at(q.args[0]) === 0 && at(q.args[1]) < 0) o = {zero: true}; else if (q.type === 'FunctionNode' && /^(log|ln|log10|log2|db)$/.test(q.fn.name) && at(q.args[0]) === 0) o = {log: q.fn.name}; else if (q.type === 'OperatorNode' && q.fn === 'factorial' || q.type === 'FunctionNode' && /^(factorial|gamma|combinations|permutations)$/.test(q.fn.name)){ if (!(Math.abs(at(q.args[0])) < 3000)) wide = true; } });
  if (o) return o; if (wide) return {over: true};
  try { const B = EC.bigM || (EC.bigM = math.create(math.all)); B.config({number: 'BigNumber', precision: 40}); const s = new Map([...EC.scope].filter(([, x]) => typeof x === 'number').map(([k, x]) => [k, B.bignumber(String(x))])), r = B.parse(n.toString().replace(/\bln\(/g, 'log(')).compile().evaluate(s); if (r && r.isFinite && r.isFinite() && Math.abs(r.e) > 307 && r.e < 1e9 && !/\blog\(/.test(n.toString())){ const m = r.toSD(12).toExponential().split('e'); return {big: `${m[0].replace('-', '−').replace(/\.?0+$/, '')} × 10^${+m[1]}`}; } } catch (e){}
  return {over: true};
};
EC.evaluate = src => {
  let s = prep(src).trim();
  if (!s) return undefined;
  // a lone '=' that is not an assignment becomes equality (e.g. inside solve)
  const isAssign = /^\s*[A-Za-z_]\w*\s*(\([^()]*\))?\s*=(?!=)/.test(s)
    && !(/^\s*(\w+)\s*\(/.test(s) && typeof R[/^\s*(\w+)/.exec(s)[1]] === 'function'); // log(x) = 2 is an equation, not a new meaning for log
  if (!isAssign) s = s.replace(/(?<![=<>!])=(?!=)/g, '==');
  const res = EC.M().evaluate(s, EC.scope), def = isAssign && /^(\w+)\s*\(([^()]*)\)\s*=([^]*)$/.exec(s); if (def && typeof EC.scope.get(def[1]) === 'function') DEFS.set(EC.scope.get(def[1]), {P: def[2].split(',').map(x => x.trim()), src: def[3]});
  if (res && res.entries && res.isResultSet) return res.entries[res.entries.length - 1];
  return res;
};
})();
