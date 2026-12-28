/* One unknown, real numbers: inequalities (single, chained, joined with "and"/"or") by a sign table, and the general
   solution of trigonometric equations (x = x₀ + nP) instead of a list of roots. Pure: runs in Node too.
   Text goes in as math.js reads it, with log and ln both natural. opt.deg: angles in degrees. */
(function(root){
'use strict';
const NODE = typeof module !== 'undefined' && module.exports, M = () => NODE ? require('../vendor/math.js') : root.math;
const NOWAY = 'even scientists can’t solve it, you want me to!';
const fail = m => { throw new Error(m); }, TRIG = ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'];
const dec = x => String(+x.toPrecision(7)).replace(/-/g, '−').replace(/e\+?(−?\d+)$/, '·10^$1');
const neg = s => s.startsWith('−') ? s.slice(1) : '−' + s;
const ratio = (x, D) => { const s = Math.sign(x); x = Math.abs(x); let [a, b, c, d] = [0, 1, 1, 0], y = x; for (let i = 0; i < 30; i++){ const q = Math.floor(y); [a, b, c, d] = [c, d, a + q * c, b + q * d]; if (d > D) return null; if (Math.abs(x - c / d) < 1e-11 * Math.max(1, x)) return [s * c, d]; y = 1 / (y - q); if (!isFinite(y)) return null; } return null; };
const fr = ([p, q]) => (p < 0 ? '−' : '') + Math.abs(p) + (q === 1 ? '' : '/' + q);
const turn = ([p, q], T) => T === 360 ? null : !p ? '0' : (p < 0 ? '−' : '') + (Math.abs(p) === 1 ? '' : Math.abs(p)) + 'π' + (q === 1 ? '' : '/' + q);
/* the exact form of a number when it has a short one: 3/4, 5π/6, (1 + √5)/2, ln 2 */
function nice(x, T){
  if (x === Infinity) return '∞'; if (x === -Infinity) return '−∞'; if (Math.abs(x) < 1e-11) return '0';
  let r = ratio(x, 400); if (r && Math.abs(r[0]) < 1e7) return fr(r) + (T === 360 ? '°' : '');
  if (T === 360) return dec(x) + '°';
  r = ratio(x / Math.PI, 60); if (r && Math.abs(r[0]) < 1000) return turn(r);
  for (let d = 1; d <= 12; d++) for (let p = 0; p <= 40; p++) for (const s of p ? [1, -1] : [1]){ const t = d * x - s * p, k = Math.round(t * t); if (k < 2 || k > 20000 || Math.abs(t * t - k) > 1e-9 * k) continue;
    let q = k, c = 1; for (let i = 2; i * i <= q; i++) while (q % (i * i) === 0){ q /= i * i; c *= i; } if (q === 1) continue;
    const g = (a, b) => b ? g(b, a % b) : a, z = g(g(p, c), d), R = (c / z === 1 ? '' : c / z) + '√' + q, P = p / z, D = d / z, top = !P ? (t < 0 ? '−' : '') + R : `${s < 0 ? '−' : ''}${P} ${t < 0 ? '−' : '+'} ${R}`; return D === 1 ? top : P ? `(${top})/${D}` : `${top}/${D}`; }
  const e = Math.exp(x); r = ratio(e, 20); if (r && r[0] < 1000) return r[1] !== 1 && r[0] === 1 ? `−ln ${r[1]}` : `ln ${r[1] === 1 ? r[0] : `(${fr(r)})`}`;
  if (x > 0){ r = ratio(Math.log(x), 4); if (r && Math.abs(r[0]) <= 6) return r[1] === 1 && r[0] === 1 ? 'e' : `e^${r[1] === 1 && r[0] > 0 ? r[0] : `(${fr(r)})`}`; }
  return dec(x);
}
// ---------- reading a function ----------
function compile(src, v, o){
  const m = M(); let n; try { n = m.parse(String(src).replace(/\bln\s*\(/g, 'log(').replace(/−/g, '-').replace(/·/g, '*')); } catch (e){ fail('This is not a complete expression.'); }
  n = n.transform(q => q.type === 'FunctionNode' && o.deg && q.name && TRIG.includes(q.name) ? new m.FunctionNode(new m.SymbolNode(q.name), [new m.OperatorNode('*', 'multiply', [new m.ParenthesisNode(q.args[0]), new m.ConstantNode(Math.PI / 180)])]) : n && q);
  const c = n.compile(), sc = {...(o.scope || {})}, f = x => { let y; sc[v] = x; try { y = c.evaluate(sc); } catch (e){ return NaN; } return typeof y === 'number' && isFinite(y) ? y : NaN; };
  return {n, f};
}
const names = s => { const L = new Set(); M().parse(s).traverse((n, p, par) => { if (n.isSymbolNode && !(par && par.isFunctionNode && p === 'fn') && !['pi', 'e', 'i', 'Infinity', 'NaN', 'tau'].includes(n.name)) L.add(n.name); }); return [...L]; };
const has = (n, v) => { let h = false; n.traverse((q, p, par) => { if (q.isSymbolNode && q.name === v && !(par && par.isFunctionNode && p === 'fn')) h = true; }); return h; };
const show = n => (typeof n === 'string' ? n : n.toString()).replace(/\(1 \/ log\(10\)\) \* log\(/g, 'log₁₀(').replace(/(\d)(?: \*)? (?=[a-zA-Z(])/g, '$1').replace(/ \* /g, '·').replace(/-/g, '−').replace(/\bpi\b/g, 'π').replace(/\blog\(/g, 'ln(').replace(/sqrt\(/g, '√(').replace(/ \^ /g, '^');
const same = (a, b) => Number.isNaN(a) ? Number.isNaN(b) : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
// ---------- the period, when the unknown appears only inside sin, cos, tan, … of ax + b ----------
function period(n, f, v, T){
  const A = []; let ok = true; const m = M(), lin = q => { const c = q.compile(), g = x => { try { const y = c.evaluate({[v]: x}); return typeof y === 'number' ? y : NaN; } catch (e){ return NaN; } }, b = g(0), a = g(1) - b; return [2, -3.7, 11.3].every(x => Math.abs(g(x) - a * x - b) < 1e-9 * (1 + Math.abs(a * x))) ? a : null; };
  (function go(q){ if (!ok || !has(q, v)) return; if (q.isFunctionNode && TRIG.includes(q.name)){ const a = lin(q.args[0]); if (a){ A.push(Math.abs(a)); return; } } if (q.isSymbolNode){ ok = false; return; } q.forEach(z => { if (!(q.isFunctionNode && z === q.fn)) go(z); }); })(n);
  if (!ok || !A.length) return null; let g = A[0]; for (const a of A.slice(1)){ const r = ratio(a / g, 60); if (!r) return null; g = g / r[1]; } let P = 2 * Math.PI / g;
  const X = [.137, .911, 1.77, 2.313, 2.9, 3.61, 4.4, 5.23, 6.03].map(t => t * P / 6.3); for (const k of [2, 3, 5, 7]) for (let j = 0; j < 4 && X.every(x => same(f(x), f(x + P / k))); j++) P /= k; if (X.every(x => same(f(x), f(.77 * x)))) P = 2 * Math.PI / g;
  return P; // in the unit of the unknown: the factor pi/180 is already inside the arguments
}
// ---------- zeros, jumps and edges of the domain between a and b ----------
const bis = (g, a, b) => { let ga = g(a); for (let i = 0; i < 200; i++){ const m = (a + b) / 2; if (m === a || m === b) break; if (g(m) === ga) a = m; else b = m; } return (a + b) / 2; };
function critical(f, grid){
  const Z = [], U = [], E = [], S = x => { const y = f(x); return Number.isNaN(y) ? 2 : Math.sign(y); };
  for (let i = 0; i < grid.length - 1; i++){ const a = grid[i], b = grid[i + 1], sa = S(a), sb = S(b); if (sa === 0) Z.push(a); if (i === grid.length - 2 && sb === 0) Z.push(b);
    if (sa === 0 || sb === 0) continue;
    if (sa !== sb){ const x = bis(S, a, b); if (sa === 2 || sb === 2){ E.push(x); if (Math.abs(f(snap(x))) < 1e-9) Z.push(x); }
      else { const h = 1e-7 * (1 + Math.abs(x)), l = Math.abs(f(x - h)), L = Math.abs(f(x - 100 * h)); if (l > 1e-4 && l >= L * .99 && !(Math.abs(f(x)) < 1e-9)) U.push(x); else Z.push(x); } continue; }
    if (sa === 2) continue; // a double zero touches the axis without crossing it
    if (i){ const c = grid[i - 1], yc = Math.abs(f(c)), ya = Math.abs(f(a)), yb = Math.abs(f(b)); if (ya <= yc && ya <= yb && S(c) === sa){ let l = c, r = b; for (let k = 0; k < 140; k++){ const p = l + (r - l) * .382, q = l + (r - l) * .618; if (Math.abs(f(p)) < Math.abs(f(q))) r = q; else l = p; } const x = (l + r) / 2, y = Math.abs(f(x)); if (y < 1e-9 * Math.max(1, yc, yb) || y < 1e-7 && Math.abs(f(snap(x, 1e-6))) < 1e-13) Z.push(snap(x, 1e-6)); } else if (ya >= yc && ya >= yb && S(c) === sa && ya > 4 * Math.min(yc, yb)){ let l = c, r = b; for (let k = 0; k < 140; k++){ const p = l + (r - l) * .382, q = l + (r - l) * .618; const fp = Math.abs(f(p)), fq = Math.abs(f(q)); if (Number.isNaN(fp)){ l = r = p; break; } if (Number.isNaN(fq)){ l = r = q; break; } if (fp > fq) r = q; else l = p; } const x = (l + r) / 2; if (!(Math.abs(f(x)) < 1e8)) U.push(snap(x, 1e-5)); } } }
  return {Z, U, E}; }
// a number that is a short fraction (or fraction of π) up to rounding is taken as that number
function snap(x, tol = 1e-8){ for (const u of [1, Math.PI, 180]){ if (u === 180) break; for (let d = 1; d <= 60; d++){ const k = Math.round(x / u * d); if (Math.abs(x - k * u / d) < tol * Math.max(1, Math.abs(x))) return k * u / d; } } return x; }
const uniq = L => L.sort((a, b) => a - b).filter((x, i, A) => !i || Math.abs(x - A[i - 1]) > 1e-7 * Math.max(1, Math.abs(x)));
const pol = (n, v) => { try { const m = M(), r = m.rationalize(n, {}, true); if (r.denominator && has(r.denominator, v)) return null; if (r.variables.length !== 1 || !r.coefficients || r.coefficients.length > 13) return null; const c = r.coefficients.map(Number); return c.every(isFinite) ? c : null; } catch (e){ return null; } };
const denoms = (n, v) => { const L = []; n.traverse(q => { if (q.isOperatorNode && q.fn === 'divide' && has(q.args[1], v)) L.push(q.args[1]); if (q.isOperatorNode && q.fn === 'pow' && has(q.args[0], v)){ let k; try { k = q.args[1].evaluate(); } catch (e){} if (k < 0) L.push(q.args[0]); } }); return L; };
// ---------- general solution of a periodic equation ----------
/* → null when it is not periodic; {fam: [{x0, P, t}], none, all, P, steps, ans: principal values as text} */
function general(L, R, v = 'x', o = {}){
  const src = `(${L})-(${R || '0'})`, {n, f} = compile(src, v, o), P = period(n, f, v); if (!P) return null; const T = o.deg ? 360 : 2 * Math.PI, ang = x => nice(x, T);
  const N = 7200, off = P * 1e-4 * 1.2345, grid = Array.from({length: N + 3}, (_, i) => -off + (i - 1) * P / N), S = grid.map(f), fin = S.filter(y => !Number.isNaN(y)); if (!fin.length) return null;
  const hi = Math.max(...fin), lo = Math.min(...fin), steps = [`The unknown is only inside trigonometric functions, so the equation repeats with period <b>${ang(P)}</b>: solve one period, then add n·${ang(P)}.`];
  if (hi - lo < 1e-11 && Math.abs(hi) < 1e-11) return {v, P, all: true, fam: [], ans: [], steps: steps.concat('Both sides are equal for every value: an identity.')};
  let Z = critical(f, grid).Z.map(x => { x = ((x % P) + P) % P; if (P - x < 1e-7 * P) x = 0; return o.deg ? (Math.abs(x - Math.round(x * 60) / 60) < 1e-7 ? Math.round(x * 60) / 60 : x) : snap(x); }); Z = uniq(Z).filter(x => Math.abs(f(x)) < 1e-6 * Math.max(1, hi, -lo));
  if (!Z.length){ const l = compile(L, v, o), r = compile(R || '0', v, o), q = has(l.n, v) ? l : r, w = q === l ? r : l, y = grid.map(q.f).filter(z => !Number.isNaN(z)); if (hi > 0 && lo < 0 && Math.min(...fin.map(Math.abs)) < 1e-3 * Math.max(hi, -lo) && Math.max(hi, -lo) < 1e3) return null;
    steps.push(has(w.n, v) ? 'The two sides are never equal over a whole period.' : `Over a whole period the ${q === l ? 'left' : 'right'} side stays between ${dec(Math.min(...y))} and ${dec(Math.max(...y))}, and never reaches ${dec(w.f(0))}.`); return {v, P, none: true, fam: [], ans: [], steps}; }
  let k = Z.length; for (; k > 1; k--){ if (Z.length % k) continue; const s = P / k; if (Z.every(x => Z.some(y => { const d = Math.abs(((x + s) % P) - y); return Math.min(d, P - d) < 1e-6 * P; }))) break; }
  const p = P / k, base = Z.filter(x => x < p - 1e-7 * P), txt = base.map(x => form(x, n, v, T, o)), par = z => /.[+−]/.test(z) ? `(${z})` : z, twin = x => x > 1e-9 && p - x - x > 1e-7 * P && base.some(y => !done.has(y) && Math.abs(x + y - p) < 1e-7 * P);
  const multOf = p => o.deg ? `${dec(p)}°·n` : (r => r ? `${Math.abs(r[0]) === 1 ? '' : r[0]}nπ${r[1] === 1 ? '' : '/' + r[1]}` : p === 1 ? 'n' : `${dec(p)}n`)(ratio(p / Math.PI, 60)), mult = multOf(p);
  const half = x => base.find(y => Math.abs(y - x - p / 2) < 1e-7 * P), done = new Set(), F0 = []; base.forEach((x, i) => { const y = half(x); if (y != null){ done.add(x); done.add(y); F0.push({x0: x, P: p / 2, t: txt[i] === '0' ? multOf(p / 2) : `${txt[i]} + ${multOf(p / 2)}`}); } });
  const fam = F0.concat(base.map((x, i) => done.has(x) ? null : twin(x) ? {x0: x, P: p, pm: true, t: `±${par(txt[i])} + ${mult}`} : base.some(y => twin(y) && Math.abs(x + y - p) < 1e-7 * P) ? null : {x0: x, P: p, t: txt[i] === '0' ? mult : `${txt[i]} + ${mult}`}).filter(Boolean)).sort((a, b) => a.x0 - b.x0);
  steps.push(`In one period (${ang(0)} ≤ ${v} &lt; ${ang(P)}): ${Z.slice(0, 24).map(x => `${v} = ${form(x, n, v, T, o)}`).join(', ')}`); if (k > 1) steps.push(`These are equally spaced by ${ang(p)}, so one of them and that step give them all.`);
  steps.push(`<b>General solution: ${fam.map(q => `${v} = ${q.t}`).join('&emsp;or&emsp;')}</b>, n = 0, ±1, ±2, …`);
  return {v, P: p, fam, ans: Z.map(x => form(x, n, v, T, o)), num: Z, steps, text: fam.map(q => `${v} = ${q.t}`).join('  or  ')}; }
// x₀ as an angle: 5π/6, or through the inverse function (π − asin(1/3)) when it is not a simple part of a turn
function form(x, n, v, T, o){
  const s = nice(x, T); if (o.deg || !/\./.test(s)) return s; const A = new Set([1]); n.traverse(q => { if (q.isFunctionNode && TRIG.includes(q.name)) [1, 2, 3, 4, 5, 6, .5].forEach(a => { try { const c = q.args[0].compile(); if (Math.abs(c.evaluate({[v]: 1}) - c.evaluate({[v]: 0}) - a) < 1e-9) A.add(a); } catch (e){} }); });
  for (const pass of [0, 1]) for (const a of A){ const t = a * x, c = Math.cos(t), y = Math.sin(t), wrap = z => a === 1 ? z : /[+−]/.test(z.slice(1)) || a < 1 ? `(${z})${a < 1 ? '·2' : '/' + a}` : `${z}/${a}`;
    for (const [nm, val, inv] of [['asin', y, Math.asin(y)], ['acos', c, Math.acos(c)], ['atan', y / c, Math.atan(y / c)]]){ const r = ratio(val, 20), z = r ? fr(r) : !pass ? null : (q => /√/.test(q) && q.length < 12 ? q : null)(nice(val)); if (!z) continue;
      const m = nm + '(' + (z.startsWith('−') ? z.slice(1) : z) + ')', I = Math.abs(inv), base = nm === 'acos' && z.startsWith('−') ? Math.PI - inv : I; for (let k = -2; k <= 12; k++) for (const sg of [1, -1]) if (Math.abs(k * Math.PI + sg * base - t) < 1e-8){ const K = k === 0 ? '' : k === 1 ? 'π' : k === -1 ? '−π' : `${k}π`.replace('-', '−'); return wrap(K ? `${K} ${sg > 0 ? '+' : '−'} ${m}` : sg > 0 ? m : '−' + m); } } }
  return s; }
// ---------- inequalities ----------
const REL = /<=|>=|=<|=>|!=|≤|≥|≠|<|>/, relOf = r => ({'<=': '≤', '=<': '≤', '>=': '≥', '=>': '≥', '!=': '≠'}[r] || r), is = s => REL.test(String(s).replace(/=>\s*$/, ''));
const TEST = {'<': y => y < 0, '>': y => y > 0, '≤': y => y <= 0, '≥': y => y >= 0, '≠': y => y !== 0};
/* one relation L rel R → {set: [[a, b, closed a, closed b], …], steps}; in: period → set within [0, P) */
function single(L, rel, R, v, o){
  const src = `(${L})-(${R})`, {n, f} = compile(src, v, o), st = [], T = o.deg ? 360 : 2 * Math.PI, P = o.P || period(n, f, v), zero = /^\s*0\s*$/.test(R), hName = zero ? show(M().parse(L)) : `${show(M().parse(L))} − (${show(M().parse(R))})`;
  let pc = pol(n, v), hs = hName; if (pc && !zero && !o.deg){ while (pc.length > 1 && Math.abs(pc[pc.length - 1]) < 1e-13) pc.pop(); hs = pc.map((c, i) => [c, i]).reverse().filter(q => Math.abs(q[0]) > 1e-13).map(([c, i], k) => (c < 0 ? (k ? ' − ' : '−') : k ? ' + ' : '') + (Math.abs(c) === 1 && i ? '' : dec(Math.abs(c))) + (i ? v + (i > 1 ? '^' + i : '') : '')).join('') || '0'; }
  if (!zero) st.push(`Bring everything to one side: <b>${hs} ${rel} 0</b>`);
  let grid, bound = 1000; if (P){ const N = 7200, off = P * 1.2345e-4; grid = Array.from({length: N + 1}, (_, i) => -off + i * P / N); } else { if (pc && pc.length > 1){ const d = pc.length - 1; bound = Math.max(10, 1.5 * (1 + Math.max(...pc.slice(0, d).map(c => Math.abs(c / pc[d]))))); } const N = 24000, k = Math.asinh(bound * 20); grid = Array.from({length: N + 1}, (_, i) => Math.sinh(-k + (2 * k * (i + .3717)) / (N + .7434)) / 20); }
  const c = critical(f, grid), dz = []; denoms(n, v).forEach(d => { const g = compile(d.toString(), v, {}); critical(g.f, grid).Z.forEach(x => { x = snap(x); if (Number.isNaN(f(x)) || Math.abs(f(x)) > 1e9) dz.push(x); }); });
  const fix = x => { x = snap(x); if (P){ x = ((x % P) + P) % P; if (P - x < 1e-7 * P) x = 0; } return x; }; let U = uniq(c.U.concat(dz).map(fix)), Z = uniq(c.Z.map(fix)).filter(x => !U.some(u => Math.abs(u - x) < 1e-6 * Math.max(1, Math.abs(x)))), E = uniq(c.E.map(fix)).filter(x => !U.some(u => Math.abs(u - x) < 1e-6 * Math.max(1, Math.abs(x))));
  let near = false, f0 = f; if (!P && Z.length + U.length > 40){ near = true; const lim = 20; bound = lim; f0 = x => Math.abs(x) <= lim ? f(x) : NaN; [Z, U, E] = [Z, U, E].map(q => q.filter(x => Math.abs(x) < lim)); E.push(-lim, lim); }
  const pts = uniq([...Z, ...U, ...E]), S = x => { const y = f0(x); return Number.isNaN(y) || U.includes(x) ? NaN : Z.some(z => z === x) ? 0 : y; }, t = TEST[rel], ok = y => !Number.isNaN(y) && t(y), nm = x => nice(x, T);
  if (Z.length) st.push(`Zeros: ${Z.map(x => `${v} = ${P ? form(x, n, v, T, o) : nm(x)}`).join(', ')}`); if (U.length) st.push(`Not defined at ${U.map(x => `${v} = ${nm(x)}`).join(', ')} (never part of the answer)`); if (E.length) st.push(`Edge of the domain: ${E.map(x => `${v} = ${nm(x)}`).join(', ')}`);
  if (!Z.length && !U.length && !E.length) st.push('It is never zero and always defined, so its sign never changes: one test point is enough.');
  const ends = P ? [0, ...pts.filter(x => x > 0), P] : [-Infinity, ...pts, Infinity], set = [], rows = [], inP = x => ok(S(P && x === P ? 0 : x));
  for (let i = 0; i < ends.length - 1; i++){ const a = ends[i], b = ends[i + 1]; let m = a === -Infinity && b === Infinity ? 0.123 : a === -Infinity ? b - Math.max(1, Math.abs(b) * .1) : b === Infinity ? a + Math.max(1, Math.abs(a) * .1) : (a + b) / 2; if (isFinite(m) && Math.ceil(a + 1e-9) < b - 1e-9 && !P && (isFinite(a) || isFinite(b))) m = a === -Infinity ? Math.floor(b - 1e-9) - (Math.abs(b - Math.floor(b)) < 1e-9 && Math.floor(b - 1e-9) === b ? 1 : 0) : b === Infinity ? Math.floor(a + 1) : Math.abs(m - Math.round(m)) < .5 && Math.round(m) > a && Math.round(m) < b ? Math.round(m) : m;
    const y = f0(m), yes = !Number.isNaN(y) && t(y); rows.push([a, b, m, y, yes]);
    if (isFinite(a) && inP(a) && !(set.length && set[set.length - 1][1] === a && set[set.length - 1][3])){ const l = set[set.length - 1]; if (l && l[1] === a) l[3] = true; else set.push([a, a, true, true]); }
    if (yes){ const l = set[set.length - 1]; if (l && l[1] === a && l[3]){ l[1] = b; l[3] = false; } else set.push([a, b, false, false]); } if (P && i === ends.length - 2 && inP(P) && set.length && set[set.length - 1][1] === P) set[set.length - 1][3] = true; }
  if (rows.length > 1) st.push(`<table class="t"><tr><th>${v} in</th><th>try</th><th>sign</th><th>${rel} 0?</th></tr>${rows.slice(0, 30).map(([a, b, m, y, yes]) => `<tr><td>(${nm(a)}, ${nm(b)})</td><td>${v} = ${dec(m)}</td><td>${Number.isNaN(y) ? 'not defined' : y > 0 ? '+' : y < 0 ? '−' : '0'}</td><td>${yes ? '✓' : '–'}</td></tr>`).join('')}</table>`);
  return {set, st, P, near, poly: !!pc, n}; }
const merge = L => { L = L.filter(Boolean).sort((p, q) => p[0] - q[0] || q[2] - p[2]); const R = []; L.forEach(s => { const l = R[R.length - 1]; if (l && (s[0] < l[1] || s[0] === l[1] && (s[2] || l[3]))){ if (s[1] > l[1]){ l[1] = s[1]; l[3] = s[3]; } else if (s[1] === l[1]) l[3] = l[3] || s[3]; } else R.push(s.slice()); }); return R; };
const inter = (A, B) => { const R = []; A.forEach(p => B.forEach(q => { const a = Math.max(p[0], q[0]), b = Math.min(p[1], q[1]); if (a > b) return; const ca = (p[0] < a || p[2]) && (q[0] < a || q[2]), cb = (p[1] > b || p[3]) && (q[1] > b || q[3]); if (a === b && !(ca && cb)) return; R.push([a, b, ca, cb]); })); return merge(R); };
const interval = (S, T) => S.map(([a, b, p, q]) => a === b ? `{${nice(a, T)}}` : `${p ? '[' : '('}${nice(a, T)}, ${nice(b, T)}${q ? ']' : ')'}`).join(' ∪ ');
const words = (S, v, T) => { if (S.length > 1 && S[0][0] === -Infinity && S[S.length - 1][1] === Infinity && S.every((s, i) => !i || s[0] === S[i - 1][1])) return S.slice(1).map(s => `${v} ≠ ${nice(s[0], T)}`).join(' and '); return S.map(([a, b, p, q]) => a === b ? `${v} = ${nice(a, T)}` : a === -Infinity ? b === Infinity ? 'every real number' : `${v} ${q ? '≤' : '<'} ${nice(b, T)}` : b === Infinity ? `${v} ${p ? '≥' : '>'} ${nice(a, T)}` : `${nice(a, T)} ${p ? '≤' : '<'} ${v} ${q ? '≤' : '<'} ${nice(b, T)}`).join(' or '); };
function line(S, T){ // the number line
  const E = [...new Set(S.flatMap(s => [s[0], s[1]]).filter(isFinite))].sort((a, b) => a - b); if (E.length > 14) return ''; const W = 340, n = E.length, X = x => x === -Infinity ? 12 : x === Infinity ? W - 12 : 40 + (W - 80) * (n < 2 ? .5 : .5 * E.indexOf(x) / (n - 1) + .5 * (x - E[0]) / (E[n - 1] - E[0]));
  return `<svg class="eqv nline" viewBox="0 0 ${W} 50" role="img" aria-label="Number line"><path d="M6 20H${W - 6}M${W - 11} 16l5 4-5 4" style="fill:none;stroke:var(--mut)"/>${S.map(([a, b]) => a === b ? '' : `<path d="M${X(a).toFixed(1)} 20H${X(b).toFixed(1)}" style="stroke:var(--acc);stroke-width:4"/>`).join('')}${E.map(x => { const inc = S.some(s => x === s[0] && s[2] || x === s[1] && s[3] || x > s[0] && x < s[1]); return `<circle cx="${X(x).toFixed(1)}" cy="20" r="5" style="fill:${inc ? 'var(--acc)' : 'var(--bg)'};stroke:var(--acc);stroke-width:2"/><text x="${X(x).toFixed(1)}" y="43" text-anchor="middle">${nice(x, T)}</text>`; }).join('')}</svg>`; }
/* "x^2 < 4", "1 < 2x + 3 <= 7", "x > 1 and x < 5", "x < 0 or x > 2" */
function solve(text, o = {}){
  const T = o.deg ? 360 : 2 * Math.PI, ors = String(text).replace(/−/g, '-').split(/\s+or\s+|\s*\|\|\s*/i).map(s => s.split(/\s+and\s+|\s*&&\s*|\s*[,;\n]\s*(?![^()]*\))/i).filter(s => s.trim())); const rels = []; ors.forEach((g, gi) => g.forEach(s => { const P = s.split(new RegExp(`(${REL.source})`)); if (P.length < 3) fail(`“${s.trim()}” has no <, >, ≤ or ≥ sign.`); if (P.some((x, i) => i % 2 === 0 && !x.trim())) fail('One side of the inequality is empty.'); for (let i = 1; i < P.length; i += 2) rels.push({g: gi, L: P[i - 1].trim(), rel: relOf(P[i]), R: P[i + 1].trim()}); }));
  if (rels.some(r => /=/.test(r.L + r.R))) fail('Write one kind of relation: = on its own, or <, >, ≤, ≥.'); const vs = [...new Set(rels.flatMap(r => names(r.L).concat(names(r.R))))].filter(z => !(o.scope && z in o.scope));
  if (vs.length > 1) fail(`An inequality with more than one unknown (${vs.join(', ')}) is a region, not a list of numbers. Draw it in Graphs.`);
  if (!vs.length){ const all = rels.map(r => { const y = compile(`(${r.L})-(${r.R})`, 'x', o).f(0); return Number.isNaN(y) ? false : TEST[r.rel](Math.abs(y) < 1e-12 ? 0 : y); }), yes = ors.some((_, i) => rels.every((r, k) => r.g !== i || all[k])); return {check: yes, v: '', set: [], text: yes ? 'true' : 'false', steps: [yes ? 'The statement is true.' : 'The statement is false.']}; }
  const v = vs[0], fs = rels.map(r => compile(`(${r.L})-(${r.R})`, v, o)), Ps = fs.map(q => period(q.n, q.f, v)); let P = null; if (Ps.every(Boolean)){ P = Ps[0]; for (const p of Ps.slice(1)){ const r = ratio(p / P, 60); if (!r){ P = null; break; } P = P * r[0]; } }
  else if (Ps.some(Boolean)) P = null; const res = rels.map((r, i) => single(r.L, r.rel, r.R, v, {...o, P: P || (Ps[i] && rels.length > 1 ? null : undefined)})), steps = [];
  if (rels.length > 1) steps.push(`${ors.length > 1 ? 'Solve each part, then join them (or = union)' : 'All parts must hold at once: solve each one, then keep what they share'}.`);
  const sets = ors.map((_, i) => rels.map((r, k) => r.g === i ? res[k] : null).filter(Boolean).reduce((A, q) => A ? inter(A, q.set) : merge(q.set), null)), S = merge(sets.flat());
  res.forEach((q, i) => { if (rels.length > 1) steps.push(`<b>${show(M().parse(rels[i].L))} ${rels[i].rel} ${show(M().parse(rels[i].R))}</b>`); steps.push(...q.st); if (rels.length > 1) steps.push(`→ ${q.set.length ? words(q.set, v, T) : 'no value'}`); });
  const none = !S.length, full = S.length === 1 && (P ? S[0][0] === 0 && S[0][1] === P : S[0][0] === -Infinity && S[0][1] === Infinity) && (!P || S[0][2]), near = res.some(q => q.near);
  if (P && !full && S.length > 1){ const a = S[0], b = S[S.length - 1]; if (a[0] === 0 && b[1] === P && (a[2] || b[3])){ S.pop(); if (a !== b) { a[0] = b[0] - P; a[2] = b[2]; } } }
  let txt = none ? 'no solution' : full ? 'every real number' : words(S, v, T), iv = none ? '∅' : full ? '(−∞, ∞)' : interval(S, T); const add = o.deg ? `${dec(P || 0)}°·n` : P ? (r => r ? `${Math.abs(r[0]) === 1 ? '' : r[0]}nπ${r[1] === 1 ? '' : '/' + r[1]}` : P === 1 ? 'n' : `${dec(P)}n`)(ratio(P / Math.PI, 60)) : '';
  if (P && !none && !full){ txt = S.map(([a, b, p, q]) => a === b ? `${v} = ${nice(a, T)} + ${add}` : `${nice(a, T)} + ${add} ${p ? '≤' : '<'} ${v} ${q ? '≤' : '<'} ${nice(b, T)} + ${add}`.replace(/\b0 \+ /g, '')).join(' or '); iv += ` + ${add}`; steps.push(`It repeats every ${nice(P, T)}: add ${add} (n = 0, ±1, …).`); }
  steps.push(`<b>${txt}</b>${full || none ? '' : ` &nbsp; ${iv}`}`); if (near) steps.push(`There are infinitely many pieces and they do not repeat; the ones between −20 and 20 are listed.`); else if (!P && !res.every(q => q.poly) && !none) steps.push('Critical points were looked for between −1000 and 1000.');
  return {v, set: S, P, none, full, near, text: txt, interval: iv, steps, svg: none || full ? '' : line(S, T)}; }
const api = {solve, general, nice, is, period, NOWAY, names};
if (NODE) module.exports = api; else { /* the text as the calculator means it: ln natural, log to base 10, π and × allowed; angles as set in the top bar */
  const EC = root.EC; api.nat = q => EC.dev.prepExpr(EC.prep(q)).replace(/\blog10\(/g, '(1/log(10))*log(');
  api.opts = () => ({deg: EC.angle === 'deg', scope: Object.fromEntries([...EC.scope].filter(([k, x]) => typeof x === 'number'))});
  root.EC.ineq = api; root.EC.NOWAY = NOWAY; }
})(typeof window !== 'undefined' ? window : globalThis);
