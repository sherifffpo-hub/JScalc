/* A derivative with its working: the outer rule first, the parts with rules of their own before it, and every result compared with numbers.
   EC.diffsteps(f, x) → {d: node, text, html, steps: [[title, lines]]}. Angles are in radians. No DOM. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, CI = NODE ? require('./calcint.js') : root.EC.calcint;
const {K, SY, add, mul, div, pow, neg, fn, numOf, simp, hasV, show, parse, deriv, clean, expand, oneFraction, unwrap, S1, evalu, math} = CI.kit;
const OUT = {   // f(u) → f′(u)
  sin: u => fn('cos', u), cos: u => neg(fn('sin', u)), tan: u => pow(fn('sec', u), K(2)), cot: u => neg(pow(fn('csc', u), K(2))), sec: u => mul(fn('sec', u), fn('tan', u)), csc: u => neg(mul(fn('csc', u), fn('cot', u))),
  exp: u => fn('exp', u), ln: u => div(K(1), u), sqrt: u => div(K(1), mul(K(2), fn('sqrt', u))), asin: u => div(K(1), fn('sqrt', add(K(1), neg(pow(u, K(2)))))), acos: u => neg(div(K(1), fn('sqrt', add(K(1), neg(pow(u, K(2))))))), atan: u => div(K(1), add(K(1), pow(u, K(2)))),
  sinh: u => fn('cosh', u), cosh: u => fn('sinh', u), tanh: u => pow(fn('sech', u), K(2))};
const op = (n, f) => n.type === 'OperatorNode' && n.fn === f, isE = n => { n = unwrap(n); return n.type === 'SymbolNode' && n.name === 'e'; };
const PT = [.37, 1.13, 2.71, -.61, .83, -1.94, 4.19, 7.9];
const agree = (a, b, x) => { let k = 0; for (const p of PT){ const u = evalu(a, x, p), w = evalu(b, x, p); if (!isFinite(u) || !isFinite(w)) continue; if (Math.abs(u - w) > 1e-8 * Math.max(1, Math.abs(u))) return false; k++; } return k > 0; };
/* 0.693147… is ln(2) */
const LNS = [2, 3, 5, 6, 7, 10, 11, 12].map(k => [k, Math.log(k)]);
const logs = n => n.transform(q => { if (q.type !== 'ConstantNode' || typeof q.value !== 'number' || Number.isInteger(q.value)) return q; for (const [k, l] of LNS){ const u = q.value / l, w = q.value * l; if (Math.abs(u - Math.round(u)) < 1e-11 && Math.round(u)) return Math.round(u) === 1 ? fn('ln', K(k)) : mul(K(Math.round(u)), fn('ln', K(k))); if (Math.abs(w - Math.round(w)) < 1e-11 && Math.round(w)) return div(K(Math.round(w)), fn('ln', K(k))); } return q; });
/* the plainest way of writing it that has the same values: short, and no fraction inside a fraction */
const deep = n => { let c = 0; n.traverse(q => { if (op(q, 'divide')) q.args.forEach(a => a.traverse(z => { if (op(z, 'divide') && !(numOf(z) != null)) c++; if (op(z, 'divide') && numOf(z) != null) c += .7; })); if (op(q, 'pow') && numOf(q.args[1]) < 0) c++; }); return c; }, cost = n => show(n).length + 9 * deep(n);
const merge = n => { n = unwrap(n); if (op(n, 'unaryMinus')) return neg(merge(n.args[0])); if (op(n, 'divide')){ const a = merge(n.args[0]), b = merge(n.args[1]); let p = a, q = b; if (op(a, 'divide')){ p = a.args[0]; q = mul(a.args[1], b); } if (op(b, 'divide')){ q = op(a, 'divide') ? mul(a.args[1], b.args[0]) : b.args[0]; p = mul(p, b.args[1]); } return div(p, q); } return n; };
function tidy(n, x){ const c = [n], go = f => { for (const q of c.slice()) try { const r = f(q); if (r && r.type) c.push(r); } catch (e){} }; const top = q => { q = unwrap(q); return op(q, 'unaryMinus') ? neg(top(q.args[0])) : op(q, 'divide') ? div(simp(expand(q.args[0])), q.args[1]) : null; }; go(top); go(simp); go(clean); go(merge); go(top); try { { const q = oneFraction(n, x); if (q) c.push(clean(q)); }; } catch (e){} try { { const q = simp(expand(n)); if (q) c.push(q); }; } catch (e){}
  let best = n, k = cost(n); for (const q of c){ const l = cost(q); if (l < k && agree(n, q, x)){ best = q; k = l; } } best = logs(best); try { const q = merge(best); if (cost(q) < cost(best) && agree(n, q, x)) best = q; } catch (e){} return best; }
const sup = t => typeof t !== 'string' ? t : t.replace(/\^([a-z])\b/g, '<sup>$1</sup>').replace(/\^\(([^()/]*)\)/g, '<sup>$1</sup>');
function run(src, x = 'x'){
  const f = typeof src === 'string' ? parse(src, x) : src, S = [], D = n => tidy(deriv(n, x), x), d = `d/d${x}`, T = n => `${d} (${show(n)})`, W = q => /^[\w.]+$|^\w+\([^()]*\)$/.test(show(q)) ? show(q) : `(${show(q)})`, simple = n => { n = unwrap(n); return !hasV(n, x) || n.type === 'SymbolNode'; };
  const put = (t, ...l) => { if (S.length < 40) { const c = /^(.*?): (\(.*)$/.exec(t), [h, L] = S1(c ? c[1] : t, ...(c ? [c[2]] : []), ...l); S.push([h, L.map(sup)]); } };
  const end = (raw, r) => show(raw) === show(r) ? [] : [`= ${show(r)}`];
  // powers and functions of x itself are read off a table: one line, no rule of their own
  const table = n => { n = unwrap(n); if (op(n, 'add') || op(n, 'subtract')) return n.args.every(table); if (op(n, 'multiply') && !hasV(n.args[0], x) || op(n, 'divide') && !hasV(n.args[1], x)) return table(n.args[op(n, 'multiply') ? 1 : 0]); return simple(n) || op(n, 'pow') && simple(n.args[0]) && !hasV(n.args[1], x) || op(n, 'pow') && isE(n.args[0]) && unwrap(n.args[1]).type === 'SymbolNode' || n.type === 'FunctionNode' && n.args.length === 1 && unwrap(n.args[0]).type === 'SymbolNode'; };
  function go(n, top){
    n = unwrap(n); let r = D(n); if (!hasV(n, x)){ if (top) put('A constant', 'it does not change, so its derivative is 0', `${T(n)} = 0`); return r; }
    if (n.type === 'SymbolNode'){ if (top) put('Power rule', `${T(n)} = 1`); return r; }
    if (op(n, 'unaryMinus')){ go(n.args[0], top); put('The minus sign stays', `${T(n)} = ${show(r)}`); return r; }
    if (op(n, 'add') || op(n, 'subtract')){ const L = []; const split = (q, s) => { q = unwrap(q); if (op(q, 'add') || op(q, 'subtract')){ split(q.args[0], s); split(q.args[1], op(q, 'subtract') ? -s : s); } else if (op(q, 'unaryMinus')) split(q.args[0], -s); else L.push([q, s]); }; split(n, 1);
      L.forEach(([q]) => { if (!table(q)) go(q); }); put('Sum rule: one term at a time', ...L.map(([q]) => `${T(q)} = ${show(D(q))}`), 'together, with their signs:', `${T(n)} = ${show(r)}`); return r; }
    if (op(n, 'multiply')){ const [a, b] = n.args.map(unwrap);
      if (!hasV(a, x) || !hasV(b, x)){ const [c, u] = hasV(a, x) ? [b, a] : [a, b]; if (!table(u)) go(u); put('A constant factor stays', `${T(n)} = ${W(c)}·${T(u)}`, ...(show(mul(c, D(u))) === show(r) ? [] : [`= ${W(c)}·${W(D(u))}`]), `= ${show(r)}`); return r; }
      [a, b].forEach(q => { if (!table(q)) go(q); }); const da = D(a), db = D(b), raw = add(mul(da, b), mul(a, db)); put('Product rule: (u·v)′ = u′·v + u·v′', `u = ${show(a)}`, `u′ = ${show(da)}`, `v = ${show(b)}`, `v′ = ${show(db)}`, `${T(n)} = ${show(raw)}`, ...end(raw, r)); return r; }
    if (op(n, 'divide')){ const [a, b] = n.args.map(unwrap);
      if (!hasV(b, x)){ if (!table(a)) go(a); put('A constant factor stays', `${T(n)} = (1/${W(b)})·${T(a)}`, `= ${show(r)}`); return r; }
      if (!hasV(a, x)){ const q = mul(a, pow(b, K(-1))); if (!table(b)) go(b); put('Power rule on 1/u: (c/u)′ = −c·u′/u²', `c = ${show(a)}`, `u = ${show(b)}`, `u′ = ${show(D(b))}`, `${T(n)} = ${show(r)}`); return r; }
      [a, b].forEach(q => { if (!table(q)) go(q); }); const da = D(a), db = D(b), raw = div(add(mul(da, b), neg(mul(a, db))), pow(b, K(2))), r2 = tidy(raw, x); if (cost(r2) < cost(r)) r = r2; put('Quotient rule: (u/v)′ = (u′·v − u·v′)/(v^2)', `u = ${show(a)}`, `u′ = ${show(da)}`, `v = ${show(b)}`, `v′ = ${show(db)}`, `${T(n)} = ${show(raw)}`, ...end(raw, r)); return r; }
    if (op(n, 'pow')){ const [b, e] = n.args.map(unwrap), k = numOf(e);
      if (!hasV(e, x)){ if (b.type === 'SymbolNode'){ put('Power rule: (x^n)′ = n·x^(n−1)', `${T(n)} = ${show(r)}`); return r; } if (!table(b)) go(b); put('Chain rule with a power: (u^n)′ = n·u^(n−1)·u′', `u = ${show(b)}`, `u′ = ${show(D(b))}`, `n = ${show(e)}`, `${T(n)} = ${show(r)}`); return r; }
      if (isE(b)){ if (unwrap(e).type === 'SymbolNode'){ put('Exponential', `${T(n)} = ${show(r)}`); return r; } if (!table(e)) go(e); put('Chain rule: (e^u)′ = e^u·u′', `u = ${show(e)}`, `u′ = ${show(D(e))}`, `${T(n)} = ${show(r)}`); return r; }
      if (!hasV(b, x)){ if (!table(e)) go(e); put('Exponential with base a: (a^u)′ = a^u·ln(a)·u′', `a = ${show(b)}`, `u = ${show(e)}`, `u′ = ${show(D(e))}`, `${T(n)} = ${show(r)}`); return r; }
      const l = mul(e, fn('ln', b)); go(l); put('The unknown is in the base and in the power: take ln of both sides', `y = ${show(n)}`, `ln(y) = ${show(l)}`, `y′/y = ${show(D(l))}`, `y′ = ${show(r)}`); return r; }
    if (n.type === 'FunctionNode' && n.args.length === 1 && OUT[n.fn.name]){ const u = unwrap(n.args[0]), g = n.fn.name; if (u.type === 'SymbolNode'){ put('Standard derivative', `${T(n)} = ${show(r)}`); return r; } if (!table(u)) go(u); put(`Chain rule: (${g}(u))′ = ${show(OUT[g](SY('u')))}·u′`, `u = ${show(u)}`, `u′ = ${show(D(u))}`, `${T(n)} = ${show(r)}`); return r; }
    put('Standard derivative', `${T(n)} = ${show(r)}`); return r;
  }
  const r = go(f, true); return {d: r, text: show(r), html: sup(S1('', show(r))[1][0]), steps: S};
}
const api = Object.assign(run, {tidy, line: n => sup(S1('', show(n))[1][0])});
if (NODE) module.exports = api; else root.EC.diffsteps = api;
})(typeof window !== 'undefined' ? window : globalThis);
