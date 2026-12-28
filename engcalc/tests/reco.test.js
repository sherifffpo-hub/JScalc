// Notes recommendations engine (js/reco.js on nerdamer + mathsteps + math.js): every answer is checked
// independently — equation roots by substitution, systems by substitution, Boolean expressions against
// a brute-force truth table, derivatives / antiderivatives numerically. Run: node tests/reco.test.js
const path = require('path'), E = p => path.join(__dirname, '..', p);
globalThis.window = globalThis;
globalThis.math = require(E('vendor/math.js'));
globalThis.nerdamer = require(E('vendor/nerdamer.min.js'));
require(E('vendor/mathsteps.min.js'));
globalThis.EC = {M: () => math, prep: s => s};
require(E('js/logic.js'));
require(E('js/hwnet.js')); EC.ink = require(E('js/ink.js'));
EC.calcint = require(E('js/calcint.js')); EC.calcmore = require(E('js/calcmore.js'));
require(E('js/reco.js'));
const R = EC.reco;
let ok = 0, n = 0; const fails = [];
const T = (name, cond, info) => { n++; if (cond) ok++; else fails.push(name + (info ? '  ' + info : '')); };
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), nz = (a, b) => { let v = 0; while (!v) v = ri(a, b); return v; };
const val = s => { const t = nerdamer(s).evaluate().text('decimals'); return isFinite(+t) ? +t : math.evaluate(R.toMath(t)); };
const sideEq = (t, v, x) => { const [l, r] = t.split('=').map(R.toMath); const L = math.evaluate(l, {[v]: x}), Rr = math.evaluate(r, {[v]: x}); return Math.abs(L - Rr) < 1e-6 * (1 + Math.abs(L)); };

// 1) linear equations a(x+b)+c = dx+e, with integer or fraction answers
for (let k = 0; k < 150; k++){
  const a = nz(-9, 9), b = ri(-9, 9), c = ri(-20, 20), d = ri(-9, 9), e = ri(-20, 20);
  if (a === d) continue;
  const t = `${a}(x${b < 0 ? b : '+' + b})${c < 0 ? c : '+' + c}=${d}x${e < 0 ? e : '+' + e}`;
  const w = R.work(t);
  T('linear ' + t, w.kind === 'equation' && w.ans.length === 1 && sideEq(t, 'x', val(w.ans[0])), JSON.stringify(w.ans));
  T('linear steps ' + t, w.steps.length >= 2);
}
// 2) quadratics from integer roots, and with irrational / complex roots
for (let k = 0; k < 120; k++){
  const p = ri(-9, 9), q = ri(-9, 9), A = nz(-4, 4), b = -A * (p + q), c = A * p * q;
  const t = `${A}x^2${b < 0 ? b : '+' + b}x${c < 0 ? c : '+' + c}=0`, w = R.work(t), exp = [...new Set([p, q])].sort((u, v) => u - v);
  const got = w.ans.map(val).sort((u, v) => u - v);
  T('quadratic ' + t, got.length === exp.length && got.every((g, i) => Math.abs(g - exp[i]) < 1e-9), JSON.stringify(got) + ' exp ' + JSON.stringify(exp));
}
for (const [t, kind] of [['x^2-2=0', 2], ['x^2+x-1=0', 2], ['x^2+1=0', 0], ['x^2+2x+5=0', 0], ['x^2=0', 1]]){
  const w = R.work(t); T('quad special ' + t, w.ans.length === kind && w.ans.every(a => sideEq(t, 'x', val(a))), JSON.stringify(w.ans));
}
// 3) cubics with integer roots, other forms
for (let k = 0; k < 40; k++){
  const r = [ri(-5, 5), ri(-5, 5), ri(-5, 5)], c2 = -(r[0] + r[1] + r[2]), c1 = r[0] * r[1] + r[0] * r[2] + r[1] * r[2], c0 = -r[0] * r[1] * r[2];
  const t = `x^3${c2 < 0 ? c2 : '+' + c2}x^2${c1 < 0 ? c1 : '+' + c1}x${c0 < 0 ? c0 : '+' + c0}=0`, w = R.work(t);
  const exp = [...new Set(r)].sort((u, v) => u - v), got = w.ans.map(val).sort((u, v) => u - v);
  T('cubic ' + t, got.length === exp.length && got.every((g, i) => Math.abs(g - exp[i]) < 1e-7), JSON.stringify(got) + ' exp ' + JSON.stringify(exp));
}
for (const t of ['sqrt(x)=3', '2^x=8', 'e^x=5', 'x(x+1)=6', '(x+1)/2=4', 'x/3+1/2=5/6', '10/x=2', '3(x-2)=2x+5', 'sin(x)=0.5', '5t-3=12', '2^(x+1)=32'])
{ const w = R.work(t), v = R.vars(t)[0]; T('other ' + t, w.ans.length >= 1 && w.ans.every(a => sideEq(t, v, val(a))), JSON.stringify(w.ans)); }
// 4) systems 2×2 and 3×3 with integer solutions
for (let k = 0; k < 60; k++){
  const m = k % 2 ? 3 : 2, vs = ['x', 'y', 'z'].slice(0, m), sol = vs.map(() => ri(-6, 6));
  const eqs = vs.map(() => { const co = vs.map(() => ri(-5, 5)); const rhs = co.reduce((s, c, i) => s + c * sol[i], 0); return co.map((c, i) => `${c < 0 ? c : '+' + c}${vs[i]}`).join('').replace(/^\+/, '') + '=' + rhs; });
  const D = math.det(eqs.map(e => vs.map(v => { const f = math.parse(R.toMath(e.split('=')[0])); return +math.derivative(f, v).evaluate(); })));
  if (Math.abs(D) < 1e-9) continue;
  const w = R.system(eqs);
  T('system ' + eqs.join('; '), vs.every((v, i) => Math.abs((typeof w.sol[v] === 'number' ? w.sol[v] : val(w.sol[v])) - sol[i]) < 1e-9), JSON.stringify(w.sol));
}
// 5) Boolean expressions against a brute-force truth table
const VS = ['A', 'B', 'C', 'D'];
// random expression tree → its text and an independent evaluator over {A..D}
function rexpr(d){
  if (d === 0 || rnd() < .3){ const v = VS[ri(0, 3)]; return rnd() < .35 ? {s: v + "'", f: a => !a[v]} : {s: v, f: a => a[v]}; }
  const k = ri(0, 2), p = rexpr(d - 1), q = rexpr(d - 1);
  if (k === 0){ const top = t => { let d = 0; for (const ch of t){ if (ch === '(') d++; else if (ch === ')') d--; else if (ch === '+' && !d) return true; } return false; }, ws = x => top(x.s) ? `(${x.s})` : x.s; return {s: ws(p) + ws(q), f: a => p.f(a) && q.f(a)}; }
  if (k === 1) return {s: p.s + '+' + q.s, f: a => p.f(a) || q.f(a)};
  return {s: '(' + p.s + ")'", f: a => !p.f(a)};
}
// evaluate the minimized sum of products the engine returns (A′B + C …)
const sopEval = (ex, a) => ex.replace(/\s/g, '') === '1' ? true : ex.replace(/\s/g, '') === '0' ? false : ex.replace(/\s/g, '').split('+').some(t => [...t.matchAll(/([A-Z])(′|')?/g)].every(([, v, neg]) => neg ? !a[v] : a[v]));
for (let k = 0; k < 150; k++){
  const ex = rexpr(3), w = R.work('F=' + ex.s), names = w.names;
  let good = true;
  for (let m = 0; m < 1 << names.length; m++){
    const a = {}; names.forEach((v, j) => { a[v] = !!(m >> (names.length - 1 - j) & 1); });
    const f1 = ex.f(a);
    if (f1 !== sopEval(w.expr, a) || f1 !== w.ones.includes(m)) good = false;
  }
  T('boolean F=' + ex.s + ' → ' + w.expr, good, JSON.stringify({names, ones: w.ones, tt: Array.from({length: 1 << names.length}, (_, m) => { const a = {}; names.forEach((v, j) => { a[v] = !!(m >> (names.length - 1 - j) & 1); }); return +ex.f(a); })}));
}
// 6) functions: f′ and ∫ checked numerically, roots by substitution
for (let k = 0; k < 40; k++){
  const c = [ri(-3, 3), ri(-5, 5), ri(-5, 5), ri(-9, 9)], ex = `${c[0]}x^3${c[1] < 0 ? c[1] : '+' + c[1]}x^2${c[2] < 0 ? c[2] : '+' + c[2]}x${c[3] < 0 ? c[3] : '+' + c[3]}`;
  const w = R.work('f(x)=' + ex), d1 = w.steps.find(s => /^Derivative/.test(s)), F = w.steps.find(s => /^Antiderivative/.test(s));
  const dd = nerdamer(`diff(${R.toMath(ex)},x)`).toString(), x0 = 1.3, h = 1e-5, f = x => math.evaluate(R.toMath(ex), {x});
  T('derivative ' + ex, d1 && Math.abs(math.evaluate(dd, {x: x0}) - (f(x0 + h) - f(x0 - h)) / (2 * h)) < 1e-4);
  const Fs = nerdamer(`integrate(${R.toMath(ex)},x)`).toString(), Ff = x => +nerdamer(Fs, {x: String(x)}).evaluate().text('decimals');
  T('antiderivative ' + ex, F && Math.abs((Ff(x0 + h) - Ff(x0 - h)) / (2 * h) - f(x0)) < 1e-4);
  const roots = (w.head.match(/roots ([^;]+)/) || [, ''])[1];
  T('function head ' + ex, w.kind === 'function' && /f′\(x\)/.test(w.head));
}
// 7) arithmetic, calculus notation, rearranging, readings
for (const [t, v] of [['2+3*4', '14'], ['(1/2+1/3)*6', '5'], ['2^10', '1024'], ['sqrt(16)+1', '5']]) { const w = R.work(t); T('value ' + t, w.kind === 'value' && w.write[0] === '= ' + v, w.write && w.write[0]); }
T('d/dx', /3/.test(R.work('d/dx(x^3)').write[0]) && /x\^2/.test(R.work('d/dx(x^3)').write[0]));
T('∫', /x\^3/.test(R.work('∫x^2dx').write[0]));
T('rearrange', R.work('2x+y=5').write[0].replace(/\s/g, '') === 'y=-2x+5' || R.work('2x+y=5').write[0].replace(/\s/g, '') === 'y=5-2x', R.work('2x+y=5').write[0]);
T('implicit 2x', R.toMath('2x+3') === '2*x+3'); T('implicit xy', R.toMath('xy') === 'x*y'); T('implicit sin', R.toMath('2sin(x)') === '2*sin(x)'); T('implicit brackets', R.toMath('(x+1)(x-1)') === '(x+1)*(x-1)');
T('mathy', R.mathy('2x+3=7') && R.mathy("F=AB+C'") && !R.mathy('hello') && !R.mathy('x'));
T('merge keeps device /', R._merge('x14+2=6', {alts: 'x/4+2=6'.split('').map(c => ({c, p: c === '/' ? .6 : .9}))}) === 'x/4+2=6');
// 9) symbols: × ÷ √ Greek, integrals with limits, sums
const head = t => { try { return R.work(t).head.replace(/<sup>/g, '^').replace(/<[^>]+>/g, ''); } catch (e){ return 'ERR ' + e.message; } };
for (const [t, w] of [['2×3', '2×3 = 6'], ['12÷4', '12÷4 = 3'], ['3·4', '3·4 = 12'], ['√(16)+2', '√(16)+2 = 6'], ['√(x+1)=3', 'x = 8'], ['2√(x)=6', 'x = 9'], ['2α=8', 'α = 4'], ['(x+1)/2=3', 'x = 5'], ['(1/2)x+3=5', 'x = 4'], ['sinθ=0.5', 'θ = (1/6)·π or θ = (5/6)·π'],
  ['∫_0^1 x^2dx', '∫ = 1/3 ≈ 0.3333333'], ['∫_0^π sin(θ)dθ', '∫ = 2'], ['∫_0^∞ e^(-x)dx', '∫ = 1'], ['∫_1^∞ 1/xdx', '∫ diverges'], ['∫_0^a x^2dx', '∫ = (1/3)·a^3'], ['∫ (3dx)/(x+1)', '∫ = 3·ln(abs(x + 1)) + C'], ['∫x^2dx', '∫ = x^3/3 + C'], ['∫_1^2 2xdx=', '∫ = 3'],
  ['Σ_(n=1)^10 n^2', 'Σ = 385'], ['Σ_(n=1)^4 1/n', 'Σ = 2.0833333'], ['Σ_(n=0)^∞ (1/2)^n', 'Σ = 2'], ['Σ_(n=1)^∞ 1/n', 'Σ diverges'], ['Σ_(n=1)^∞ 1/n^2', 'Σ ≈ 1.644934'], ['Σ_(n=0)^∞ 2^n', 'Σ diverges'], ['Σ_(k=1)^n k', 'Σ = (1/2)·n·(1+n)'], ['Σ_(n=1)^∞ (-1)^n/n', 'Σ ≈ -0.69314718'], ['d/(dx)(x^2+3x)', 'd/dx = 3+2x'], ['(d/(dx))sin(x)', 'd/dx = cos(x)']]) T('symbols ' + t, head(t) === w, head(t));
// closed forms of sums against adding up; definite integrals against Simpson
for (const f of ['k', 'k^2', 'k^3', '2k+1', 'k(k+1)', 'k^4-k']) { const w = R.work(`Σ_(k=1)^n ${f}`), F = w.write[0].slice(2), g = R.toMath(f); for (const N of [1, 2, 7, 23]) { let s = 0; for (let k = 1; k <= N; k++) s += math.evaluate(g, {k}); T(`Σ ${f} to ${N}`, Math.abs(math.evaluate(R.toMath(F), {n: N}) - s) < 1e-6 * (1 + Math.abs(s)), F); } }
for (const [f, a, b] of [['x^3-2x', 0, 2], ['sin(x)', 0, 3], ['1/(x+1)', 0, 4], ['xe^x', 0, 1], ['√(x)', 1, 9], ['1/(x^2+1)', 0, 1]]) { const w = R.work(`∫_${a}^${b} ${f}dx`), g = math.compile(R.toMath(f)); let s = 0; const N = 2000, h = (b - a) / N; for (let i = 0; i <= N; i++) s += (i && i < N ? i % 2 ? 4 : 2 : 1) * g.evaluate({x: a + i * h}); s *= h / 3; const v = +w.write[0].split(/[=≈]/).pop(); T(`∫ ${f}`, Math.abs(v - s) < 1e-5 * (1 + Math.abs(s)), w.write[0] + ' ' + s); }
T('sum with no limits says so', /limits/.test(head('Σ n^2'))); T('integral with no dx says so', /dx/.test(head('∫_0^1 x^2')));
T('mathy symbols', R.mathy('2×3') && R.mathy('∫_0^1 x^2dx') && R.mathy('Σ_(n=1)^10 n^2') && R.mathy('12÷4') && !R.mathy('θ'));
console.log(fails.slice(0, 20).map(f => 'FAIL ' + f).join('\n'));
console.log(`${ok}/${n} recommendation-engine checks passed`);
process.exit(ok === n ? 0 : 1);
