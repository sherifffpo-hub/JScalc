/* Newton's method written out for an equation that has no exact root, such as x = cos(x).
   solve(left, right, x, roots, {deg}) → {roots: [{x, n}], steps: [[title, lines]]} or null. Roots are found by the caller. No DOM. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, CI = () => NODE ? require('./calcint.js') : root.EC.calcint;
const mn = s => String(s).replace(/-/g, '−'), num = x => { if (Math.abs(x) >= 1e-5 && Math.abs(x) < 1e9 || !x) return mn(+x.toPrecision(7)); const [m, e] = x.toExponential(3).split('e'); return `${mn(+m)}×10${String(+e).replace(/./g, c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])}`; }, low = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
const TRIG = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'], ARC = ['asin', 'acos', 'atan'];
function solve(l, r, v, roots, o = {}){
  const C = CI(), {SY, K, mul, div, sub, deriv, clean, show} = C.kit; let f, d, shown;
  const toRad = n => { const go = q => { const w = q.map(go); return w.type === 'FunctionNode' && TRIG.includes(w.name) ? new C.kit.math.FunctionNode(w.name, [div(mul(SY('pi'), w.args[0]), K(180))]) : w.type === 'FunctionNode' && ARC.includes(w.name) ? div(mul(K(180), w), SY('pi')) : w; }; return go(n); }, P = s => { const n = C.kit.parse(s, v); return o.deg ? toRad(n) : n; };
  try {
    f = +r === 0 ? P(l) : sub(P(l), P(r)); shown = show(clean(f)); d = clean(deriv(f, v));
  } catch (e){ return null; }
  const F = x => C.eval(f, v, x), D = x => C.eval(d, v, x), S = [], out = [];
  S.push(['No exact rule fits this equation', ['Newton’s method gets as close as needed.', 'Put everything on one side:', `f(${v}) = ${shown} = 0`]], ['Differentiate', [`f′(${v}) = ${show(d)}`, ...(o.deg ? ['The angle is in degrees, so it is changed to radians by π/180.'] : [])]], ['The rule', [`${v}ₙ₊₁ = ${v}ₙ − (f(${v}ₙ))/(f′(${v}ₙ))`, 'Repeat until the value stops changing.']]);
  for (const z of roots){
    // whole numbers around the root first, closer ones when another root is in between
    let a, b, sign = false; for (const h of [1, .5, .1, .01, .001]){ a = +(Math.floor(z / h + 1e-9) * h).toFixed(3); b = +(a + h).toFixed(3); if (Math.abs(a - z) < 1e-9) a = +(a - h).toFixed(3); sign = isFinite(F(a)) && isFinite(F(b)) && F(a) * F(b) < 0 && !roots.some(q => q !== z && q > a && q < b); if (sign) break; }
    if (!sign){ a = +(z - .5).toFixed(1); b = +(z + .5).toFixed(1); }
    let L = null; for (const s of [(a + b) / 2, b, a, a + (b - a) / 4, a + 3 * (b - a) / 4]){ let x = +s.toPrecision(6); const T = [x]; if (!isFinite(F(x))) continue; for (let i = 0; i < 12; i++){ const y = x - F(x) / D(x); if (!isFinite(y)) break; T.push(y); if (Math.abs(y - x) < 5e-8 * Math.max(1, Math.abs(y))){ if (Math.abs(y - z) < 1e-6 * Math.max(1, Math.abs(z))) L = T; break; } x = y; } if (L) break; }
    if (!L) continue; const k = out.length + 1, tag = roots.length > 1 ? ` ${k}` : '', w = [];
    S.push([`Where ${tag ? 'root' + tag : 'the root'} is`, sign ? [`f(${num(a)}) = ${num(F(a))}`, `f(${num(b)}) = ${num(F(b))}`, `The sign changes, so there is a root between ${num(a)} and ${num(b)}.`, `Start at ${v}₀ = ${num(L[0])}`] : ['The curve only touches zero here, so the sign does not change.', `Start close to it: ${v}₀ = ${num(L[0])}`]]);
    for (let i = 1; i < L.length; i++) w.push(`${v}${low(i)} = ${num(L[i - 1])} − (${num(F(L[i - 1]))})/(${num(D(L[i - 1]))}) = ${num(L[i])}`);
    S.push([`Newton’s steps${tag ? ' for root' + tag : ''}`, [...w, `The value no longer changes: ${v} ≈ ${num(z)}`]]);
    const e = s => { try { let n = C.kit.parse(s, v); const y = C.eval(o.deg ? toRad(n) : n, v, z); return num(Math.abs(y) < 1e-8 ? 0 : +y.toPrecision(9)); } catch (x){ return null; } }; const p = e(l), q = e(r); if (p != null && q != null) S.push([`Check ${tag ? 'root' + tag : 'the root'}`, [`Left side: ${p}`, `Right side: ${q}`]]);
    out.push({x: z, n: L.length - 1});
  }
  return out.length ? {roots: out, steps: S} : null;
}
const api = {solve};
if (NODE) module.exports = api; else { root.EC = root.EC || {}; root.EC.newton = api; }
})(typeof window !== 'undefined' ? window : globalThis);
