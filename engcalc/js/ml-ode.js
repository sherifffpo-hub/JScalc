/* JScalc Lab: dsolve for the MATLAB interpreter.
   Linear equations with constant coefficients of any order (numbers or letters), Cauchy–Euler, first-order linear,
   Bernoulli, separable, homogeneous (y/x), and linear systems; conditions y(0)==1, Dy(0)==0 or at other points.
   Every solution is put back into its equation at sample points before it is shown.
   Unknown functions are nerdamer variables: y__D0 = y(t), y__D1 = its derivative, y__D1__P3 = the derivative at point 3 (js/ml-sym.js). */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ml-sym.js'), () => require('./calcmore.js'), () => require('./calcint.js'));
  else {
    const load = () => { if (!root.EC.calcmore){ const V = (root.location && root.location.search) || ''; root.importScripts('../vendor/math.js', ...['mechcalc.js', 'elecsolve.js', 'calcint.js', 'calcbase.js', 'calcmore.js'].map(f => f + V)); } };
    factory(root.EC.ml, () => { load(); return root.EC.calcmore; }, () => { load(); return root.EC.calcint; });
  }
})(typeof self !== 'undefined' ? self : this, function(M, more, cint){
'use strict';
const {fail, str, sv, isStr, mkstruct} = M, F = M.OBJ.sym.fns, {FN, PTS, ptIndex, nstr, mk, toSym, isSym, exactNum, symNum, fromMatlab, dt, pretty} = M.symKit;
const w = s => `(${s})`, NER = () => M.nerdamer;
const varsOf = s => { try { return NER()(s).variables().filter(v => !['e', 'pi', 'i'].includes(v)); } catch (e){ return []; } };
const hasV = (s, v) => varsOf(s).includes(v), unk = s => varsOf(s).filter(v => /__D\d+/.test(v));
const ev = (s, o) => { const vs = varsOf(s); try { const x = NER()(s).buildFunction(vs)(...vs.map(v => o[v])); return typeof x === 'number' ? x : NaN; } catch (e){ return NaN; } };
const SAMPLE = [.37, .83, 1.21, 1.63, .59, 2.3];
// is it zero for every value of its letters?
function zero(s){
  s = nstr(s); if (s === '0') return true; const vs = varsOf(s); let n = 0;
  if (!vs.length){ const x = symNum(s); return typeof x === 'number' && Math.abs(x) < 1e-12; }
  for (let k = 0; k < SAMPLE.length; k++){ const o = {}; vs.forEach((v, j) => { o[v] = SAMPLE[(k + 2 * j) % 6] + .11 * j + .05 * k; }); const x = ev(s, o); if (isNaN(x)) continue; n++; if (Math.abs(x) > 1e-9) return false; }
  return n > 1;
}
const isNum = s => !varsOf(s).length, val = s => { const x = symNum(s); return typeof x === 'number' ? x : NaN; };
// the shorter of the ways to write it
const tidy = s => { let b = nstr(s); if (b.length < 4) return b; for (const f of ['expand', 'simplify']) try { const r = nstr(`${f}(${b})`); if (r.length < b.length && zero(`(${r})-(${b})`)) b = r; } catch (e){} return b; };
const add = (...L) => L.filter(x => x !== '0').map(w).join('+') || '0';
const d = (s, v) => nstr(`diff(${s},${v})`);
const at = (s, o) => { const k = Object.keys(o); if (!k.length) return s; return nstr(s, Object.fromEntries(k.map(v => [v, w(o[v])]))); };

/* ---------- integrals ---------- */
const toMath = (s, v) => { const q = s.replace(/\blog\(/g, 'ln('); return v === 'x' ? q : q.replace(new RegExp(`\\b${v}\\b`, 'g'), 'x'); };
const fromMath = s => s.replace(/\bln\(/g, 'log(').replace(/\d+\.\d+(?:e-?\d+)?/g, m => { const r = exactNum(Number(m)); return /^-?\d+\.\d+$/.test(r) ? r : w(r); }).replace(/\s+/g, '');
function integ(s, v){
  s = nstr(s); if (s === '0') return '0'; if (!hasV(s, v)) return nstr(`(${s})*${v}`);
  const good = r => { if (/integrate|undefined|NaN/.test(r)) return false; try { return zero(`(${d(r, v)})-(${s})`); } catch (e){ return false; } };
  for (const t of [s, tidy(s)]) try { const r = nstr(`integrate(${t},${v})`); if (good(r)) return r; } catch (e){}
  try { const K = cint().kit, r = nstr(fromMath(K.anti(K.parse(toMath(s, v), 'x'), 'x').F.toString()).replace(/\bx\b/g, v)); if (good(r)) return r; } catch (e){}
  return null;
}
const need = (s, v) => { const r = integ(s, v); if (r === null) fail(`dsolve: the solution needs ∫ ${pretty(s)} d${v}, which has no closed form here. Use ode45 for numbers.`); return r; };
// e^(s) with the logarithms taken out: e^(2·log t) = t²
function expo(s){
  s = nstr(`expand(${s})`); const parts = split(s), keep = [], out = [];
  for (const p of parts){ const m = /^(-)?(?:\(?(-?\d+(?:\/\d+)?)\)?\*)?log\((.+)\)$/.exec(p); if (m && balanced(m[3])) out.push(`(${m[3].replace(/^abs\((.*)\)$/, '$1')})^(${m[1] ? '-' : ''}${m[2] ? w(m[2]) : 1})`); else keep.push(p); }
  return nstr([...(keep.length ? [`e^(${keep.join('+')})`] : []), ...out].join('*') || '1');
}
const balanced = s => { let k = 0; for (const c of s){ if (c === '(') k++; else if (c === ')' && --k < 0) return false; } return k === 0; };
// a sum as a list of terms
function split(s){ const o = []; let k = 0, a = 0; for (let i = 0; i < s.length; i++){ const c = s[i]; if (c === '(') k++; else if (c === ')') k--; else if (!k && i > a && (c === '+' || c === '-') && !/[*/^e(]/.test(s[i - 1] === 'e' && /[\d.]/.test(s[i - 2] || '') ? 'e' : s[i - 1] === 'e' ? ' ' : s[i - 1])){ o.push(s.slice(a, i)); a = c === '+' ? i + 1 : i; } } o.push(s.slice(a)); return o.filter(Boolean); }
function prod(s){ const o = []; let k = 0, a = 0; for (let i = 0; i < s.length; i++){ const c = s[i]; if (c === '(') k++; else if (c === ')') k--; else if (!k && c === '*'){ o.push(s.slice(a, i)); a = i + 1; } } o.push(s.slice(a)); return o; }

/* ---------- complex pairs of expressions ---------- */
const C = {
  add: (a, b) => [nstr(`${w(a[0])}+${w(b[0])}`), nstr(`${w(a[1])}+${w(b[1])}`)], sub: (a, b) => [nstr(`${w(a[0])}-${w(b[0])}`), nstr(`${w(a[1])}-${w(b[1])}`)],
  mul: (a, b) => a[1] === '0' && b[1] === '0' ? [nstr(`${w(a[0])}*${w(b[0])}`), '0'] : [nstr(`${w(a[0])}*${w(b[0])}-${w(a[1])}*${w(b[1])}`), nstr(`${w(a[0])}*${w(b[1])}+${w(a[1])}*${w(b[0])}`)],
  div(a, b){ if (b[1] === '0') return [nstr(`${w(a[0])}/${w(b[0])}`), nstr(`${w(a[1])}/${w(b[0])}`)]; const m = tidy(`${w(b[0])}^2+${w(b[1])}^2`); return [tidy(`(${w(a[0])}*${w(b[0])}+${w(a[1])}*${w(b[1])})/${w(m)}`), tidy(`(${w(a[1])}*${w(b[0])}-${w(a[0])}*${w(b[1])})/${w(m)}`)]; },
  zero: a => zero(a[0]) && zero(a[1])
};

/* ---------- roots of the characteristic polynomial a[0] + a[1] r + … ---------- */
const snap = (x, q = 60) => { for (let k = 1; k <= q; k++) if (Math.abs(x * k - Math.round(x * k)) < 2e-3) return [Math.round(x * k), k]; return null; };
const rt = s => nstr(nstr(`sqrt(${s})`).replace(/\babs\(/g, '('));
// quadratic r² + b r + c → basis entries
function quad(b, c){
  const al = tidy(`-(${b})/2`), D = tidy(`(${b})^2/4-(${c})`); if (zero(D)) return [{al, be: '0'}, {al, be: '0'}];
  const x = isNum(D) ? val(D) : zero(b) ? (/^-/.test(D) ? -1 : NaN) : NaN;
  if (x < 0) return [{al, be: rt(tidy(`-(${D})`)), pair: true}];
  if (isNaN(x) && zero(b)) { const s = rt(D); return [{al: s, be: '0'}, {al: nstr(`-(${s})`), be: '0'}]; }
  const s = rt(D); return [{al: tidy(`${al}+${w(s)}`), be: '0'}, {al: tidy(`${al}-${w(s)}`), be: '0'}];
}
function charRoots(a){
  let n = a.length - 1; const L = []; a = a.map(x => nstr(`(${x})/(${a[n]})`));
  while (n && zero(a[0])){ L.push({al: '0', be: '0'}); a = a.slice(1); n--; }
  if (!n) return L; if (n === 1) return L.concat([{al: tidy(`-(${a[0]})`), be: '0'}]); if (n === 2) return L.concat(quad(a[1], a[0]));
  if (!a.every(isNum)) fail('dsolve: with letters as coefficients the characteristic equation can have degree 2 at most (after r = 0 is taken out). Give the letters numbers with subs first.');
  const deflate = q => { // exact division by the monic factor q (low to high); null when it does not divide
    const r = a.slice(), m = q.length - 1, o = []; for (let k = n; k >= m; k--){ const c = r[k]; o.unshift(c); for (let j = 0; j <= m; j++) r[k - m + j] = nstr(`(${r[k - m + j]})-(${c})*(${q[j]})`); } return r.slice(0, m).every(x => Math.abs(val(x)) < 1e-12) ? o : null; };
  const num = () => { const R = M.B.roots([M.rowv(a.map(val).reverse())]); return Array.from(R.re, (x, i) => [x, R.im ? R.im[i] : 0]); };
  outer: while (n > 2){
    const R = num();
    for (const [x, y] of R) if (Math.abs(y) < 1e-2){ const q = snap(x); if (!q) continue; const r = `${q[0]}/${q[1]}`, z = deflate([nstr(`-(${r})`), '1']); if (z){ L.push({al: nstr(r), be: '0'}); a = z; n--; continue outer; } }
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++){ if (Math.abs(R[i][1] + R[j][1]) > 1e-2 || Math.abs(R[i][0] * R[j][1] + R[i][1] * R[j][0]) > 1e-2) continue; const s = snap(R[i][0] + R[j][0]), p = snap(R[i][0] * R[j][0] - R[i][1] * R[j][1]); if (!s || !p) continue; const b = nstr(`-(${s[0]}/${s[1]})`), c = nstr(`${p[0]}/${p[1]}`), z = deflate([c, b, '1']); if (z){ L.push(...quad(b, c)); a = z; n -= 2; continue outer; } }
    // no exact form: decimals
    const seen = []; for (const [x, y] of R){ if (y < -1e-9) continue; if (seen.some(z => Math.hypot(z[0] - x, z[1] - y) < 1e-6)) fail('dsolve: the characteristic equation has a repeated root with no exact form here. Use ode45.'); seen.push([x, y]); const D = z => String(+z.toPrecision(15)); L.push(y > 1e-9 ? {al: D(x), be: D(y), pair: true} : {al: D(x), be: '0'}); }
    return L;
  }
  return L.concat(n === 2 ? quad(a[1], a[0]) : n === 1 ? [{al: nstr(`-(${a[0]})`), be: '0'}] : []);
}
function basis(R, t){
  const cnt = [], o = []; for (const r of R){ let k = cnt.find(q => q.pair === !!r.pair && zero(`(${q.al})-(${r.al})`) && zero(`(${q.be})-(${r.be})`)); if (!k) cnt.push(k = {al: r.al, be: r.be, pair: !!r.pair, m: 0}); const p = k.m ? `${t}^${k.m}*` : '', e = k.al === '0' ? '1' : `e^((${k.al})*${t})`; k.m++; if (k.pair) o.push(nstr(`${p}${e}*cos((${k.be})*${t})`), nstr(`${p}${e}*sin((${k.be})*${t})`)); else o.push(nstr(`${p}${e}`)); }
  return o;
}

/* ---------- a particular solution of a[0]y + a[1]y′ + … = g ---------- */
// one term c·t^k·e^(αt)·cos/sin(βt), or null
function term(s, t){
  const o = {c: [], k: 0, al: [], be: null, fn: ''};
  const lin = u => { const m = d(u, t); return hasV(m, t) ? null : [m, at(u, {[t]: '0'})]; };
  for (let q of prod(s)){
    if (q[0] === '-'){ o.c.push('-1'); q = q.slice(1); } if (!hasV(q, t)){ o.c.push(q); continue; }
    while (q[0] === '(' && q.endsWith(')') && balanced(q.slice(1, -1))) q = q.slice(1, -1);
    let m; if (q === t){ o.k++; continue; } if ((m = new RegExp(`^${t}\\^\\(?(\\d+)\\)?$`).exec(q))){ o.k += +m[1]; continue; }
    if ((m = /^e\^(.+)$/.exec(q))){ const l = lin(m[1]); if (!l) return null; o.al.push(l[0]); if (l[1] !== '0') o.c.push(`e^(${l[1]})`); continue; }
    if ((m = /^(sin|cos)\((.+)\)$/.exec(q)) && balanced(m[2]) && !o.fn){ const l = lin(m[2]); if (!l) return null; o.fn = m[1]; o.be = l[0]; o.ph = l[1]; continue; }
    return null;
  }
  return {c: nstr(o.c.map(w).join('*') || '1'), k: o.k, al: nstr(o.al.map(w).join('+') || '0'), be: o.be || '0', fn: o.fn, ph: o.ph || '0'};
}
function prodToSum(s){ // products and powers of sin and cos as single sines and cosines
  for (let g = 0; g < 12; g++){
    const L = split(s), k = L.findIndex(x => (x.match(/\b(sin|cos)\(/g) || []).length > 1 || /\b(sin|cos)\([^()]*(\([^()]*\)[^()]*)*\)\^/.test(x) || /\b[sc](inh|osh)\(/.test(x)); if (k < 0) return s;
    const P = prod(L[k].replace(/^-/, '')), sg = L[k][0] === '-' ? '-1' : '1', tr = [], rest = [];
    for (const q of P){ let m; if ((m = /^(sin|cos)\((.+)\)(?:\^\(?(\d+)\)?)?$/.exec(q)) && balanced(m[2])) for (let j = 0; j < (+m[3] || 1); j++) tr.push([m[1], m[2]]); else if ((m = /^(sinh|cosh)\((.+)\)$/.exec(q)) && balanced(m[2])) rest.push(`(e^(${m[2]})${m[1] === 'sinh' ? '-' : '+'}e^(-(${m[2]})))/2`); else rest.push(q); }
    let mid = '1'; if (tr.length > 1){ const [[f, a], [h, b]] = tr, p = nstr(`(${a})+(${b})`), q = nstr(`(${a})-(${b})`); mid = f === h ? f === 'cos' ? `(cos(${q})+cos(${p}))/2` : `(cos(${q})-cos(${p}))/2` : f === 'sin' ? `(sin(${p})+sin(${q}))/2` : `(sin(${p})-sin(${q}))/2`; tr.splice(0, 2); }
    L[k] = nstr(`expand(${[sg, ...rest.map(w), w(mid), ...tr.map(q => `${q[0]}(${q[1]})`)].join('*')})`); s = nstr(L.map(w).join('+'));
  } return s;
}
function particular(a, g, t, Y){
  if (zero(g)) return '0'; const n = a.length - 1, s = prodToSum(nstr(`expand(${g})`)), T = split(s).map(x => term(x, t));
  if (T.every(Boolean)){
    const G = []; for (const q of T){ let z = G.find(p => zero(`(${p.al})-(${q.al})`) && zero(`(${p.be})-(${q.be})`)); if (!z) G.push(z = {al: q.al, be: q.be, u: []}); while (z.u.length <= q.k) z.u.push(['0', '0']);
      // c·cos(βt + φ) = Re(c e^{iφ} e^{iβt}), c·sin = Re(−i c e^{iφ} e^{iβt})
      const c = q.fn === 'sin' ? [nstr(`(${q.c})*sin(${q.ph})`), nstr(`-(${q.c})*cos(${q.ph})`)] : q.fn ? [nstr(`(${q.c})*cos(${q.ph})`), nstr(`(${q.c})*sin(${q.ph})`)] : [q.c, '0']; z.u[q.k] = C.add(z.u[q.k], c); }
    const out = [];
    for (const z of G){
      // p^(j)(λ)/j! for λ = α + iβ
      const l = [z.al, z.be], P = []; for (let j = 0; j <= n; j++){ let v = ['0', '0']; for (let k = n; k >= j; k--){ let b = 1; for (let q = 0; q < j; q++) b = b * (k - q) / (q + 1); v = C.add(C.mul(v, l), [nstr(`${b}*(${a[k]})`), '0']); } P.push([tidy(v[0]), tidy(v[1])]); }
      const s0 = P.findIndex(p => !C.zero(p)), N = z.u.length - 1, U = Array.from({length: N + s0 + 1}, () => ['0', '0']), fall = (k, j) => { let r = 1; for (let q = 0; q < j; q++) r *= k - q; return r; };
      for (let k = N; k >= 0; k--){ let r = z.u[k]; for (let j = s0 + 1; j <= n; j++) if (U[k + j]) r = C.sub(r, C.mul(P[j], C.mul([String(fall(k + j, j)), '0'], U[k + j]))); U[k + s0] = C.div(C.div(r, P[s0]), [String(fall(k + s0, s0)), '0']); }
      const ex = z.al === '0' ? '' : `*e^((${z.al})*${t})`;
      U.forEach(([re, im], k) => { const p = k ? `*${t}^${k}` : ''; if (!zero(re)) out.push(`(${tidy(re)})${p}${ex}${z.be === '0' ? '' : `*cos((${z.be})*${t})`}`); if (z.be !== '0' && !zero(im)) out.push(`-(${tidy(im)})${p}${ex}*sin((${z.be})*${t})`); });
    }
    return nstr(out.map(w).join('+') || '0');
  }
  return variation(a[n], g, t, Y || basis(charRoots(a), t));
}
// any right side, order 1 or 2: variation of parameters
function variation(lead, g, t, Y){
  if (Y.length === 1) return nstr(`(${Y[0]})*(${need(tidy(`(${g})/((${lead})*(${Y[0]}))`), t)})`);
  if (Y.length > 2) fail('dsolve: for order 3 and above the right side must be made of polynomials, exponentials, sines and cosines.');
  const W = tidy(`(${Y[0]})*(${d(Y[1], t)})-(${Y[1]})*(${d(Y[0], t)})`).replace(/\s/g, ''), W1 = trig(W), u = [need(trig(tidy(`-(${Y[1]})*(${g})/((${lead})*(${W1}))`)), t), need(trig(tidy(`(${Y[0]})*(${g})/((${lead})*(${W1}))`)), t)];
  return nstr(`(${Y[0]})*(${u[0]})+(${Y[1]})*(${u[1]})`);
}
// sin² + cos² = 1 where it makes the expression shorter
const trig = s => { let b = s; for (const m of s.matchAll(/cos\(([^()]*)\)\^2/g)) try { const r = nstr(`expand(${s.split(m[0]).join(`(1-sin(${m[1]})^2)`)})`); if (r.length < b.length && zero(`(${r})-(${s})`)) b = r; } catch (e){} return b; };

/* ---------- constants from the conditions ---------- */
function linsolve(A, b){ // A x = b with expressions; free unknowns stay null
  const n = A.length, m = A[0] ? A[0].length : 0, piv = []; let r = 0;
  for (let c = 0; c < m && r < n; c++){
    let k = -1, best = 0; for (let i = r; i < n; i++) if (!zero(A[i][c])){ const q = isNum(A[i][c]) ? Math.abs(val(A[i][c])) || 1 : 1e-3; if (q > best){ best = q; k = i; } } if (k < 0) continue;
    [A[r], A[k]] = [A[k], A[r]]; [b[r], b[k]] = [b[k], b[r]]; const p = A[r][c]; A[r] = A[r].map(x => tidy(`(${x})/(${p})`)); b[r] = tidy(`(${b[r]})/(${p})`);
    for (let i = 0; i < n; i++) if (i !== r && !zero(A[i][c])){ const f = A[i][c]; A[i] = A[i].map((x, j) => j === c ? '0' : tidy(`(${x})-(${f})*(${A[r][j]})`)); b[i] = tidy(`(${b[i]})-(${f})*(${b[r]})`); }
    piv.push(c); r++;
  }
  for (let i = r; i < n; i++) if (!zero(b[i])) return null;
  const x = Array(m).fill(null); piv.forEach((c, i) => { x[c] = add(b[i], ...A[i].map((q, j) => j !== c && !piv.includes(j) && !zero(q) ? `-(${q})*C${j + 1}` : '0')); }); return x;
}
// sol: {y: expression in t and C1…Cn}
function fit(sol, conds, t, n){
  if (!conds.length) return sol; const cache = {};
  const der = (y, k) => { const q = cache[y] = cache[y] || [sol[y]]; while (q.length <= k) q.push(d(q[q.length - 1], t)); return q[k]; };
  const E = conds.map(c => { let s = c; for (const u of unk(c)){ const m = /^(\w+?)__D(\d+)__P(\d+)$/.exec(u); if (!m || !(m[1] in sol)) fail(`dsolve: the condition ${pretty(c)} == 0 is not about the solved function.`); s = s.replace(new RegExp(`\\b${u}\\b`, 'g'), w(at(der(m[1], +m[2]), {[t]: PTS[+m[3]]}))); } s = nstr(s); if (/Infinity|NaN|undefined/.test(s)) fail('dsolve: the solution has no value at one of the condition points.'); return s; });
  const cs = Array.from({length: n}, (_, k) => `C${k + 1}`), z = Object.fromEntries(cs.map(c => [c, '0'])), A = E.map(e => cs.map(c => nstr(`expand(${d(e, c)})`)));
  if (A.flat().some(x => cs.some(c => hasV(x, c)))) fail('dsolve: a condition is not linear in the constants.');
  const x = linsolve(A, E.map(e => nstr(`-(${at(e, z)})`))); if (!x) fail('dsolve: no solution satisfies all the conditions.');
  const left = x.map((q, k) => q === null ? k : -1).filter(k => k >= 0), o = {}; x.forEach((q, k) => { if (q !== null) o[`C${k + 1}`] = q; });
  const S = {}; for (const y in sol){ let s = at(sol[y], o); left.forEach((k, j) => { if (j !== k) s = at(s, {[`C${k + 1}`]: `C${j + 1}`}); }); S[y] = s; } return S;
}
const comb = (Y, p, c0 = 0) => nstr(Y.map((y, k) => `C${k + 1 + c0}*(${y})`).concat(p === '0' ? [] : [w(p)]).join('+'));

/* ---------- checks ---------- */
function verify(eqs, sol, t){
  for (const e of eqs){
    let s = e; for (const u of unk(e)){ const m = /^(\w+?)__D(\d+)$/.exec(u); let q = sol[m[1]]; for (let k = 0; k < +m[2]; k++) q = d(q, t); s = s.replace(new RegExp(`\\b${u}\\b`, 'g'), w(q)); }
    const vs = varsOf(s), g = NER()(s).buildFunction(vs), big = s.length; let n = 0, bad = 0;
    for (let k = 0; k < 12; k++){ const o = vs.map((v, j) => v === t ? .23 + .31 * k : SAMPLE[(k + j) % 6] + .07 * j), x = g(...o); if (typeof x !== 'number' || !isFinite(x)) continue; const y = Object.keys(sol).reduce((m, q) => Math.max(m, Math.abs(ev(sol[q], Object.fromEntries(vs.map((v, j) => [v, o[j]])))) || 0), 1); n++; if (Math.abs(x) > 1e-6 * y * Math.max(1, big / 500)) bad++; }
    if (n && bad > n / 3) fail('dsolve: the solution did not pass its check, so it is not shown. Use ode45 for numbers.');
  }
}

/* ---------- one equation ---------- */
const coefs = (e, y, n) => Array.from({length: n + 1}, (_, k) => nstr(`expand(${d(e, `${y}__D${k}`)})`));
function single(e, y, t, conds){
  const n = Math.max(...unk(e).map(u => +/__D(\d+)$/.exec(u)[1])); if (!n) fail('dsolve: the equation has no derivative; use solve.');
  const a = coefs(e, y, n), z = Object.fromEntries(a.map((_, k) => [`${y}__D${k}`, '0']));
  if (a.every(c => !unk(c).length)){
    const g = nstr(`-(${at(e, z)})`), one = (Y, p) => { const s = {[y]: comb(Y, p)}; verify([e], s, t); return [fit(s, conds, t, n)]; };
    if (a.every(c => !hasV(c, t))){ const Y = basis(charRoots(a), t); return one(Y, particular(a, g, t, Y)); }
    if (n === 1){ const P = need(tidy(`(${a[0]})/(${a[1]})`), t), mu = expo(P), Y = [expo(`-(${P})`)], q = zero(g) ? '0' : need(tidy(`(${mu})*(${g})/(${a[1]})`), t); return one(Y, q === '0' ? '0' : tidy(`(${Y[0]})*(${q})`)); }
    // Cauchy–Euler: a_k = c_k t^k after division
    for (let s = 0; s <= n; s++){ const c = a.map((x, k) => tidy(`(${x})*${t}^(${s})/${t}^${k}`)), c2 = c.map(x => x); if (c2.some(x => hasV(x, t))){ const m = a.map((x, k) => tidy(`(${x})/${t}^(${k - s})`)); if (m.some(x => hasV(x, t))) continue; return euler(m, g, s); } return euler(c2, nstr(`(${g})*${t}^${s}`), 0); }
    fail('dsolve: a linear equation of order 2 or more needs constant coefficients or the Cauchy–Euler form a·t²·y″ + b·t·y′ + c·y. Use ode45 for numbers.');
  }
  if (n > 1) fail('dsolve: this equation is not linear, and nonlinear equations are solved here for order 1 only. Use ode45 for numbers.');
  return nonlinear(e, y, t, conds);
  function euler(c, g, s){ // Σ c_k t^k y^(k) = g / t^(−s): r(r−1)… gives the polynomial in r
    let P = Array(n + 1).fill('0'); for (let k = 0; k <= n; k++){ let f = ['1']; for (let j = 0; j < k; j++){ const q = Array(f.length + 1).fill('0'); f.forEach((x, i) => { q[i + 1] = nstr(`(${q[i + 1]})+(${x})`); q[i] = nstr(`(${q[i]})-${j}*(${x})`); }); f = q; } f.forEach((x, i) => { P[i] = nstr(`(${P[i]})+(${c[k]})*(${x})`); }); }
    const Y = basis(charRoots(P), 'u__').map(b => { const s1 = b.replace(/e\^\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (_, q) => `${t}^(${nstr(`(${q})/u__`)})`).replace(/e\^u__/g, t).replace(/e\^\(-u__\)/g, `${t}^(-1)`); return nstr(s1.replace(/\bu__\b/g, `log(${t})`)); });
    const G = nstr(`(${g})*${t}^(${-s})`), p = zero(g) ? '0' : tidy(variation(`(${c[n]})*${t}^${n}`, G, t, Y)), S = {[y]: comb(Y, p)}; verify([e], S, t); return [fit(S, conds, t, n)];
  }
}
/* ---------- first order, not linear ---------- */
function nonlinear(e, y, t, conds){
  const Y0 = `${y}__D0`, Y1 = `${y}__D1`, a1 = nstr(`expand(${d(e, Y1)})`);
  if (hasV(a1, Y1)) fail('dsolve: y′ must appear to the first power only.');
  const G = tidy(`-(${at(e, {[Y1]: '0'})})/(${a1})`), F0 = tidy(G), ic = conds.map(c => { const u = unk(c), m = u.length === 1 && /__D0__P(\d+)$/.exec(u[0]); if (!m) fail('dsolve: for this equation give the condition as y(a) == b.'); const k = d(c, u[0]); return [PTS[+m[1]], nstr(`-(${at(c, {[u[0]]: '0'})})/(${k})`)]; });
  if (ic.length > 1) fail('dsolve: a first-order equation takes one condition.');
  const E2 = `(${Y1})-(${F0})`, done = L => { L = L.map(tidy); L.forEach(s => verify([E2], {[y]: s}, t)); return L.map(s => ({[y]: s})); };
  // Bernoulli y′ = P y + Q yⁿ, also with letters: v = y^(1−n) is linear
  for (const n of [2, 3, -1]){
    const g2 = n === -1 ? nstr(`expand((${F0})*${Y0})`) : nstr(`expand(${F0})`), k = n === -1 ? [2, 0] : [1, n], co = j => { let q = g2; for (let i = 0; i < j; i++) q = d(q, Y0); return nstr(`(${at(q, {[Y0]: '0'})})/${[1, 1, 2, 6][j]}`); };
    let P, Q; try { P = co(k[0]); Q = co(k[1]); } catch (e2){ continue; } if (/Infinity|NaN/.test(P + Q) || zero(Q) || unk(P + '+' + Q).length || !zero(`(${g2})-(${P})*${Y0}^${k[0]}-(${Q})*${Y0}^${k[1]}`)) continue;
    const m = 1 - n, A = integ(nstr(`${m}*(${P})`), t); if (A === null) continue; const mu = expo(`-(${A})`), q = integ(tidy(`(${mu})*${m}*(${Q})`), t); if (q === null) continue; let c = 'C1', pre = expo(A);
    if (ic.length){ const [x0, y0] = ic[0]; if (zero(y0)) return done(['0']); c = tidy(`(${y0})^(${m})*(${at(mu, {[t]: x0})})-(${at(q, {[t]: x0})})`); }
    const v = tidy(`(${pre})*(${q})+(${c})*(${pre})`);
    if (m === -1) return done([`1/(${v})`]); const rtv = m === 2 ? `sqrt(${v})` : `1/sqrt(${v})`; if (!ic.length) return done([rtv, `-(${rtv})`]); const s = val(ic[0][1]); return done([s < 0 ? `-(${rtv})` : rtv]);
  }
  const free = varsOf(F0).filter(v => v !== Y0 && v !== t); if (free.length) fail(`dsolve: this nonlinear equation is solved only when its letters (${free.join(', ')}) have numbers. Use subs first.`);
  const q = more(), v = {F: toMath(F0, t).replace(new RegExp(`\\b${Y0}\\b`, 'g'), 'y')}; if (ic.length){ v.x0 = val(ic[0][0]); v.y0 = val(ic[0][1]); if (isNaN(v.x0) || isNaN(v.y0)) fail('dsolve: for this equation the condition must be a number.'); }
  let r; try { r = q.order1(v); } catch (e2){ fail(/not separable|closed form/.test(String(e2.message)) ? 'dsolve: this equation is not linear, separable, Bernoulli or homogeneous, or its integrals have no closed form. Use ode45 for numbers.' : `dsolve: ${String(e2.message || e2)}`); }
  const back = s => nstr(fromMath(s.replace(/σ/g, 'sg__')).replace(/\bx\b/g, t)), N = r.nodes || {};
  if (ic.length ? N.P : N.Y){ const s = back((ic.length ? N.P : N.Y).toString()); if (ic.length) return done([s]); const c = at(s, {[N.name]: 'C1'}); return done(N.pm ? [at(c, {sg__: '1'}), at(c, {sg__: '-1'})] : [c]); }
  if (r.ans.gen && r.ans.kind !== 'numerical only') fail(`dsolve: only an implicit solution was found (x is ${t}): ${String(ic.length && r.ans.part || r.ans.gen).replace(/<[^>]+>/g, '')}`);
  fail('dsolve: no closed form was found. Use ode45 for numbers.');
}
/* ---------- linear systems with constant coefficients ---------- */
function system(eqs, ys, t, conds){
  const ord = ys.map(y => Math.max(0, ...eqs.flatMap(e => unk(e).map(u => /^(\w+?)__D(\d+)$/.exec(u)).filter(m => m && m[1] === y).map(m => +m[2])))); if (ord.some(k => !k)) fail('dsolve: every unknown function of the system needs its own derivative.');
  if (eqs.length !== ys.length) fail(`dsolve: ${ys.length} unknown functions need ${ys.length} equations.`);
  const all = ys.flatMap((y, i) => Array.from({length: ord[i] + 1}, (_, k) => `${y}__D${k}`)), z0 = Object.fromEntries(all.map(u => [u, '0'])), st = ys.flatMap((y, i) => Array.from({length: ord[i]}, (_, k) => [i, k])), N = st.length, idx = (i, k) => st.findIndex(s => s[0] === i && s[1] === k);
  const top = eqs.map(e => ys.map((y, i) => d(e, `${y}__D${ord[i]}`))), low = eqs.map(e => st.map(([i, k]) => d(e, `${ys[i]}__D${k}`))), fr = eqs.map(e => nstr(`-(${at(e, z0)})`));
  if ([...top.flat(), ...low.flat()].some(c => unk(c).length || hasV(c, t))) fail('dsolve: a system must be linear with constant coefficients. Use ode45 for numbers.');
  const solveTop = b => { const x = linsolve(top.map(r => r.slice()), b); if (!x || x.some(q => q === null)) fail('dsolve: the equations cannot be solved for the highest derivatives.'); return x; };
  const cols = st.map((_, j) => solveTop(low.map(r => nstr(`-(${r[j]})`)))), f1 = solveTop(fr), A = Array.from({length: N}, () => Array(N).fill('0')), f = Array(N).fill('0');
  st.forEach(([i, k], r) => { if (k < ord[i] - 1) A[r][idx(i, k + 1)] = '1'; else { for (let j = 0; j < N; j++) A[r][j] = cols[j][i]; f[r] = f1[i]; } });
  // Faddeev–LeVerrier: p(r) and adj(rI − A) = Σ B_j r^j
  const I = k => A.map((_, i) => A.map((__, j) => i === j ? k : '0')), mm = (X, Y) => X.map(r => Y[0].map((_, j) => nstr(r.map((x, k) => x === '0' || Y[k][j] === '0' ? null : `(${x})*(${Y[k][j]})`).filter(Boolean).join('+') || '0'))), p = Array(N + 1).fill('0'), Bj = []; p[N] = '1'; let B = I('1');
  for (let k = 1; k <= N; k++){ Bj[N - k] = B; const AB = mm(A, B); p[N - k] = tidy(`-(${AB.map((r, i) => w(r[i])).join('+')})/${k}`); B = AB.map((r, i) => r.map((x, j) => i === j ? nstr(`(${x})+(${p[N - k]})`) : x)); }
  const Y = basis(charRoots(p), t), W = Y.map(b => { const o = [b]; while (o.length < N) o.push(d(o[o.length - 1], t)); return o.map(q => at(q, {[t]: '0'})); });
  // φ_j: the solutions of p(D)φ = 0 with φ_j^(i)(0) = 1 when i = j, else 0; then e^(At) = Σ φ_j A^j
  let Ak = I('1'); const X = Array(N).fill('0').map(() => []);
  for (let j = 0; j < N; j++){ const c = linsolve(W[0].map((_, i) => W.map(r => r[i])), W[0].map((_, i) => i === j ? '1' : '0')), ph = nstr(c.map((q, k) => `(${q})*(${Y[k]})`).join('+')); Ak.forEach((r, i) => r.forEach((q, k) => { if (q !== '0') X[i].push(`C${k + 1}*(${q})*(${ph})`); })); Ak = mm(A, Ak); }
  if (f.some(g => !zero(g))){ const ps = f.map(g => { const o = [particular(p, g, t, Y)]; while (o.length < N) o.push(d(o[o.length - 1], t)); return o; }); Bj.forEach((Bm, j) => Bm.forEach((r, i) => r.forEach((q, k) => { if (q !== '0') X[i].push(`(${q})*(${ps[k][j]})`); }))); }
  const S = {}; ys.forEach((y, i) => { S[y] = nstr(`expand(${X[idx(i, 0)].join('+') || '0'})`); }); verify(eqs, S, t); return [fit(S, conds, t, N)];
}

/* ---------- MATLAB call ---------- */
function fromText(s, t, names){ // 'D2y + 3*Dy = 0', 'y(0) = 1'
  const find = q => { for (const m of q.matchAll(/\bD(\d*)([A-Za-z]\w*)/g)) names.add(m[2]); }; find(s); names.forEach(n => { FN[n] = t; });
  const one = q => nstr(q.replace(/\bD(\d*)([A-Za-z]\w*)\s*\(([^()]*)\)/g, (_, k, y, p) => `${y}__D${k || 1}__P${ptIndex(nstr(p))}`).replace(/\bD(\d*)([A-Za-z]\w*)/g, (_, k, y) => `${y}__D${k || 1}`).replace(/\b([A-Za-z]\w*)\s*\(([^()]*)\)/g, (m, y, p) => names.has(y) ? p.trim() === t ? `${y}__D0` : `${y}__D0__P${ptIndex(nstr(p))}` : m).replace(/\b([A-Za-z]\w*)\b(?!__|\()/g, m => names.has(m) ? `${m}__D0` : m));
  const [l, r] = fromMatlab(s).split('='); return `(${one(l)})-(${one(r || '0')})`;
}
const run = (a, nout) => {
  const L = [], tx = []; let t = '', opt = false;
  for (let i = 0; i < a.length; i++){
    const v = a[i]; if (isStr(v)){ const s = sv(v).trim(); if (/^(Implicit|IgnoreAnalyticConstraints|MaxDegree|ExpansionPoint|Order)$/i.test(s)){ opt = opt || /Implicit|Expansion/i.test(s) && !(a[i + 1] && a[i + 1].re && !a[i + 1].re[0]); i++; continue; } if (/^[A-Za-z]\w*$/.test(s)) t = s; else tx.push(...s.split(/,(?![^()]*\))/)); continue; }
    if (v.k === 'cell'){ v.v.forEach(q => { const s = toSym(q); L.push(...s.e.map(x => [x, s.rel])); }); continue; }
    const s = toSym(v); if (L.length && !s.rel && s.r * s.c === 1 && /^[A-Za-z]\w*$/.test(s.e[0]) && !/__D/.test(s.e[0])){ t = s.e[0]; continue; } L.push(...s.e.map(x => [x, s.rel]));
  }
  if (opt) fail('dsolve: the options Implicit, ExpansionPoint and Order are not supported here.');
  let E = L.map(([x]) => { const [l, r] = x.split('='); return nstr(`(${l})-(${r || '0'})`); });
  if (tx.length){ t = t || 't'; const names = new Set(); tx.forEach(s => { for (const m of s.matchAll(/\bD(\d*)([A-Za-z]\w*)/g)) names.add(m[2]); }); if (!names.size) fail("dsolve: write the derivative as Dy or D2y, for example dsolve('Dy = -2*y', 'y(0) = 1')."); E = E.concat(tx.map(s => nstr(fromText(s, t, names)))); }
  const eqs = E.filter(e => unk(e).some(u => /__D\d+$/.test(u))), conds = E.filter(e => !eqs.includes(e)); if (!eqs.length) fail("dsolve needs a differential equation, for example: syms y(t); dsolve(diff(y,t) == -2*y, y(0) == 1).");
  if (conds.some(c => !unk(c).length)) fail('dsolve: one of the conditions has no unknown function in it. Write it like y(0) == 1.');
  const ys = [...new Set(eqs.flatMap(unk).map(u => /^(\w+?)__D/.exec(u)[1]))].sort(); t = t || FN[ys[0]] || 't';
  if (ys.length === 1 && eqs.length > 1) fail('dsolve: there are more equations than unknown functions.');
  const n = conds.length, R = ys.length === 1 ? single(eqs[0], ys[0], t, conds) : system(eqs, ys, t, conds), out = ys.map(y => { const e = R.map(s => final(s[y])); return mk(e.length, 1, e); }); void n;
  if (ys.length === 1) return out[0]; if (nout > 1) return out; return mkstruct(Object.fromEntries(ys.map((y, i) => [y, out[i]])));
};
const final = s => { let b = nstr(s); for (const f of ['expand', 'simplify']) try { const r = nstr(`${f}(${b})`); if (r.length < b.length * .9 && zero(`(${r})-(${b})`)) b = r; } catch (e){} return b; };
F.dsolve = run; M.B.dsolve = run;
return M;
});
