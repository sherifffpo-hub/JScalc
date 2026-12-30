/* Calculus engine: every antiderivative must differentiate back to its integrand, and every numerical sum must
   match a value worked out by hand. Integrals the rules cannot do must say so, never return a wrong answer. */
const CI = require('../js/calcint.js');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c){ bad++; console.log('FAIL', m); } };
const near = (a, b, m, t = 1e-6) => ok(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`);
// a closed form is right when it differs from ours by a constant
const sameUpToConstant = (f, g, m) => {
  const d = [];
  for (const x of [0.4, 0.9, 1.6, 2.3]){ const a = CI.eval(require('../vendor/math.js').parse(f), 'x', x), b = CI.eval(require('../vendor/math.js').parse(g), 'x', x); if (isFinite(a) && isFinite(b)) d.push(a - b); }
  ok(d.length >= 2 && d.every(v => Math.abs(v - d[0]) < 1e-6 * Math.max(1, Math.abs(d[0]))), `${m}: ${f} and ${g} differ by more than a constant (${d.map(v => v.toFixed(6)).join(', ')})`);
};
const does = (f, m) => { try { return CI.antiderivative(f, 'x'); } catch (e){ ok(false, `${m}: ${f} was refused (${e.message})`); return null; } };
const refuses = (f, m) => { try { CI.antiderivative(f, 'x'); ok(false, `${m}: ${f} should have been refused`); } catch (e){ ok(e.message.length > 20 && !/undefined|not a function|Cannot read|NaN/.test(e.message), `${m}: ${e.message}`); } };

/* ---------- the five rule families, each against its textbook answer ---------- */
const CASES = [
  // power rule and standard forms
  ['x^2', 'x^3/3'], ['x^7', 'x^8/8'], ['1/x', 'ln(abs(x))'], ['x^(1/2)', '2/3*x^(3/2)'], ['1/x^2', '-1/x'],
  ['3x^2+2x+1', 'x^3+x^2+x'], ['5', '5x'], ['sin(x)', '-cos(x)'], ['cos(3x)', 'sin(3x)/3'],
  ['e^(2x)', 'e^(2x)/2'], ['1/(x+4)', 'ln(abs(x+4))'], ['1/(2x+5)', 'ln(abs(2x+5))/2'],
  ['tan(x)', '-ln(abs(cos(x)))'], ['sec(x)^2', 'tan(x)'], ['ln(x)', 'x*ln(x)-x'], ['atan(x)', 'x*atan(x)-ln(1+x^2)/2'],
  ['sqrt(x)', '2/3*x^(3/2)'], ['1/sqrt(x)', '2*sqrt(x)'], ['e^x', 'e^x'],
  // u-substitution
  ['2x/(x^2+1)', 'ln(abs(x^2+1))'], ['x*sqrt(x^2+1)', '(x^2+1)^(3/2)/3'], ['cos(x)*sin(x)^3', 'sin(x)^4/4'],
  ['x/(x^2+4)', 'ln(abs(x^2+4))/2'], ['e^(x^2)*x', 'e^(x^2)/2'],
  // by parts
  ['x*e^x', 'e^x*(x-1)'], ['x*cos(x)', 'x*sin(x)+cos(x)'], ['x^2*e^x', 'e^x*(x^2-2x+2)'],
  ['x*ln(x)', 'x^2*ln(x)/2-x^2/4'], ['x^2*sin(x)', '2*x*sin(x)+(2-x^2)*cos(x)'], ['x*sin(3x)', '-x*cos(3x)/3+sin(3x)/9'],
  ['e^(2x)*cos(x)', 'e^(2x)*(2*cos(x)+sin(x))/5'], ['e^(3x)*sin(2x)', 'e^(3x)*(3*sin(2x)-2*cos(2x))/13'],
  // partial fractions
  ['1/(x^2-1)', 'ln(abs(x-1))/2-ln(abs(x+1))/2'], ['1/(x^2-4)', 'ln(abs(x-2))/4-ln(abs(x+2))/4'],
  ['(2x+3)/(x^2+x-2)', '5/3*ln(abs(x-1))+1/3*ln(abs(x+2))'], ['1/(x*(x+1))', 'ln(abs(x))-ln(abs(x+1))'],
  ['(x^2+1)/x', 'x^2/2+ln(abs(x))'], ['1/(x^2+1)', 'atan(x)'], ['1/(x^2+4)', 'atan(x/2)/2'],
  ['(x+1)/(x^2+1)', 'ln(abs(x^2+1))/2+atan(x)'], ['1/(x^2+2x+5)', 'atan((x+1)/2)/2'],
  // trigonometric integrals
  ['sin(x)^2', 'x/2-sin(2x)/4'], ['cos(x)^2', 'x/2+sin(2x)/4'], ['sin(x)^3', 'cos(x)^3/3-cos(x)'],
  ['cos(x)^3', 'sin(x)-sin(x)^3/3'], ['sin(x)^2*cos(x)^2', 'x/8-sin(4x)/32'],
  ['tan(x)^2', 'tan(x)-x'], ['sec(x)^3', '(sec(x)*tan(x)+ln(abs(sec(x)+tan(x))))/2'],
  ['sin(3x)*cos(5x)', 'cos(2x)/4-cos(8x)/16']
];
for (const [f, F] of CASES){
  const r = does(f, 'the integral');
  if (!r) continue;
  ok(typeof r.text === 'string' && r.text.length > 1, `${f}: an answer is printed`);
  sameUpToConstant(r.text, F, f);
  ok(CI.check(r.F, require('../vendor/math.js').parse(f), 'x'), `${f}: differentiates back`);
  ok(r.steps.length >= 2 && r.steps.every(s => s[0] && s[1].length && s[1].every(l => typeof l === 'string' && l.length)), `${f}: every step has a title and lines`);
  ok(r.steps.some(s => /\+ C/.test(s[1].join(' '))), `${f}: the answer carries + C`);
  ok(r.steps.some(s => /Check by differentiating/.test(s[0])), `${f}: the answer is checked`);
  ok(!/NaN|undefined|\[object/.test(JSON.stringify(r.steps)), `${f}: the working prints clean text`);
}

/* ---------- what the rules cannot do says so ---------- */
for (const [f, w] of [['e^(x^2)', 'erfi'], ['e^(-3x^2)', 'erf('], ['sin(x)/x', 'Si'], ['cos(2x)/x', 'Ci'], ['e^x/x', 'Ei'], ['1/ln(x)', 'li'], ['sin(x^2)', 'FresnelS']]){ const R = does(f, 'special function'); if (R) ok(R.text.includes(w) && /cannot be written/.test(JSON.stringify(R.steps)), `${f} names ${w}: ${R.text}`); }
// known values of the special functions
near(CI.special.Si(1), 0.946083070367183, 'Si(1)'); near(CI.special.Ci(1), 0.337403922900968, 'Ci(1)'); near(CI.special.Ei(1), 1.895117816355937, 'Ei(1)'); near(CI.special.Ei(-1), -0.219383934395520, 'Ei(−1)'); near(CI.special.li(2), 1.045163780117493, 'li(2)'); near(CI.special.erfi(1), 1.650425758797543, 'erfi(1)'); near(CI.special.FresnelS(1), 0.438259147390355, 'S(1)'); near(CI.special.FresnelC(1), 0.779893400376823, 'C(1)'); near(CI.special.Si(20), 1.548241701043440, 'Si(20)');
// the substitutions, with textbook answers
for (const [f, g] of [['sqrt(1-x^2)', '(asin(x)+x*sqrt(1-x^2))/2'], ['sqrt(x^2+4)', 'x*sqrt(x^2+4)/2+2*ln(x+sqrt(x^2+4))'], ['1/(x^2+1)^2', 'x/(2(x^2+1))+atan(x)/2'], ['x/(x^2+1)^2', '-1/(2(x^2+1))'], ['1/(x^2+2x+5)^2', '(x+1)/(8(x^2+2x+5))+atan((x+1)/2)/16'], ['1/(1+e^x)', 'x-ln(1+e^x)'], ['cos(ln(x))', 'x*(cos(ln(x))+sin(ln(x)))/2'], ['1/(1+sqrt(x))', '2*sqrt(x)-2*ln(1+sqrt(x))'], ['1/(2+cos(x))', '2/sqrt(3)*atan(tan(x/2)/sqrt(3))'], ['sec(x)^3', '(sec(x)*tan(x)+ln(abs(sec(x)+tan(x))))/2'], ['asin(x)', 'x*asin(x)+sqrt(1-x^2)'], ['x*e^x/(x+1)^2', 'e^x/(x+1)'], ['1/(x^2*sqrt(x^2+4))', '-sqrt(x^2+4)/(4x)'], ['e^(sqrt(x))', '2*e^(sqrt(x))*(sqrt(x)-1)']]){ const R = does(f, 'substitution'); if (R){ const h = 1e-6; let good = 0, seen = 0; for (const x of [.3, .55, .8, 1.4, 2.6]){ const M = require('../vendor/math.js'), d = CI.eval(M.parse(R.text), 'x', x) - CI.eval(M.parse(g), 'x', x), d2 = CI.eval(M.parse(R.text), 'x', x + .01) - CI.eval(M.parse(g), 'x', x + .01); if (isFinite(d) && isFinite(d2)){ seen++; if (Math.abs(d - d2) < 1e-6) good++; } } ok(seen >= 2 && good === seen, `${f}: ${R.text} against ${g}`); } }
refuses('sqrt(1+x^3)', 'elliptic');
refuses('x^x', 'no elementary antiderivative');

/* ---------- the numerical sums ---------- */
const T = (f, a, b, k, m) => CI.numeric(f, 'x', a, b, k, m);
let r = T('x^2', 0, 1, 4, 'left'); near(r.total, 0.21875, 'left sum of x² on [0,1] with n = 4'); near(r.exact, 1 / 3, 'the exact value is offered too');
near(T('x^2', 0, 1, 4, 'right').total, 0.46875, 'right sum'); near(T('x^2', 0, 1, 4, 'mid').total, 0.328125, 'midpoint sum');
near(T('x^2', 0, 1, 4, 'trap').total, 0.34375, 'trapezoid'); near(T('x^2', 0, 1, 4, 'simpson').total, 1 / 3, 'Simpson is exact for a parabola');
near(T('sin(x)', 0, Math.PI, 6, 'simpson').total, 2, 'Simpson on sin', 1e-3);
// the partition is shown: n + 1 points, the same h, the values at those points
r = T('1/(1+x)', 0, 2, 8, 'trap');
ok(r.x.length === 9 && r.fx.length === 9, 'the partition has n + 1 points');
ok(r.x.every((x, i) => Math.abs(x - (0 + i * 0.25)) < 1e-12), 'the points are a + i·h');
ok(r.fx.every((y, i) => Math.abs(y - 1 / (1 + r.x[i])) < 1e-12), 'the table holds f at each point');
ok(r.steps.length >= 3 && r.steps.every(s => s[0] && s[1].length), 'the sum has steps');
// the error falls as n grows, and Simpson beats the trapezoid on a smooth function
const e1 = Math.abs(T('sin(x)', 0, 2, 4, 'trap').total - T('sin(x)', 0, 2, 4, 'trap').exact);
const e2 = Math.abs(T('sin(x)', 0, 2, 16, 'trap').total - T('sin(x)', 0, 2, 16, 'trap').exact);
ok(e2 < e1 / 10, `trapezoid error falls with n (${e1.toExponential(2)} → ${e2.toExponential(2)})`);
const s4 = Math.abs(T('sin(x)', 0, 2, 4, 'simpson').total - T('sin(x)', 0, 2, 4, 'simpson').exact);
ok(s4 < e1 / 10, 'Simpson beats the trapezoid at the same n');
// a cubic is exact under Simpson, which is its degree of accuracy
near(T('x^3-2x+1', -1, 2, 6, 'simpson').total, T('x^3-2x+1', -1, 2, 6, 'simpson').exact, 'Simpson is exact for a cubic', 1e-9);
// refusals
const no = (f, a, b, k, m, why) => { try { T(f, a, b, k, m); ok(false, why + ' should be refused'); } catch (e){ ok(e.message.length > 15 && !/undefined|Cannot read/.test(e.message), why + ': ' + e.message); } };
no('x^2', 0, 1, 3, 'simpson', 'an odd n for Simpson');
no('x^2', 0, 1, 0, 'trap', 'n = 0');
no('1/x', -1, 1, 4, 'trap', 'a point outside the domain');
no('x^2', 1, 0, 4, 'trap', 'the limits the wrong way round');
no('x^2', 0, 1, 5000, 'trap', 'an n above the cap');

/* ---------- the reading of the input, and the written working ---------- */
const same = (f, F) => { const r = does(f, 'the integral'); if (r) sameUpToConstant(r.text, F, f); };
same('log(x)', '(x*ln(x)-x)/ln(10)'); same('x*log(x)', '(x^2*ln(x)/2-x^2/4)/ln(10)'); same('log(x, 2)', '(x*ln(x)-x)/ln(2)'); same('log10(x)', '(x*ln(x)-x)/ln(10)');
same('exp(x)*sin(x)', 'e^x*(sin(x)-cos(x))/2'); same('2^x', '2^x/ln(2)'); same('π*x', 'pi*x^2/2');
same('ln(x)/x', 'ln(x)^2/2'); same('e^x/(1+e^x)', 'ln(1+e^x)'); same('cos(x)/(1+sin(x))', 'ln(1+sin(x))'); same('sec(x)*tan(x)', 'sec(x)'); same('1/(x*ln(x))', 'ln(abs(ln(x)))');
same('ln(x)^2', 'x*(ln(x)^2-2ln(x)+2)'); same('1/sqrt(9-x^2)', 'asin(x/3)'); same('x*e^(x^2)', 'e^(x^2)/2'); same('ln(x)/x + x*log(x)', 'ln(x)^2/2+(x^2*ln(x)/2-x^2/4)/ln(10)');
ok(/^a\*x\^2\/2$/.test((does('a*x', 'a letter is a constant') || {}).text), 'a*x integrates to a x²/2');
near(T('log(x)', 1, 10, 200, 'simpson').total, (10 * Math.log(10) - 9) / Math.log(10), 'log is base 10 in the sums');
const words = f => CI.antiderivative(f, 'x').steps.map(s => s[1].join(' ')).join(' ').replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<[^>]+>|\s/g, '');
ok(words('e^(2x)*cos(x)').includes('(2cos(x)+1sin(x))/5'), 'by parts twice, cos: the solved line'); ok(words('e^(3x)*sin(2x)').includes('(3sin(2·x)−2cos(2·x))/13'), 'by parts twice, sin: the solved line');
near(T('x^2', 0, 1, 4, 'midpoint').total, 0.328125, '“midpoint” is the midpoint sum');
ok(T('1/(x-0.3)', 0, 1, 4, 'trap').exact === null, 'no exact value across an asymptote'); near(T('sqrt(x)', 0, 1, 4, 'trap').exact, 2 / 3, 'exact value with a steep end', 1e-9);
ok(T('x^2', 0, 1, 2, 'simpson').formula === '(h/3) [f(x₀) + 4f(x₁) + f(x₂)]', 'the formula for two parts');
no('x^2', 0, 1, 4, 'foo', 'an unknown kind of sum'); no('x^2', 0, 1, 2.5, 'trap', 'n = 2.5'); refuses('"<img>"*x', 'text'); refuses('x < 3', 'a comparison'); refuses(' ', 'nothing typed');

/* ---------- integrals with no elementary antiderivative: claimed only when proved, never for one that has a formula ---------- */
{ const N=['sqrt(1+x^3)','x^x','e^(x^3)','sin(x^3)','1/sqrt(x^4+1)','e^(sin(x))','ln(sin(x))','sqrt(sin(x))','x*tan(x)','asin(x)/x','ln(1+x)/x','sqrt(1+x^4)','x*sqrt(1+x^3)','sin(sin(x))','sqrt(x^3+x+1)','x/sin(x)','sqrt(1+sin(x)^2)','1/sqrt(x^3-x)','(1-x^3)^(1/3)','1/(1+x^4)^(1/3)','1/sqrt(cos(2x))','x^2*sin(x^3+x)','e^(x^3+x)','x*e^(x^3)','x^2/sqrt(x^3+x+1)'];
  const Y=['sqrt(tan(x))','x^2*sqrt(1+x^3)','x^5*sqrt(1+x^3)','1/(x*sqrt(1+x^3))','x*e^(x^2)','x^3*e^(x^2)','(3x^2+1)/(2*sqrt(x^3+x+1))','x^2*e^(x^3)','(2x^2+1)*e^(x^2)','x*sin(x^2)','x^3*cos(x^2)','x/sqrt(1+x^4)','x^3*sqrt(1+x^4)','1/(1+x^4)','sqrt(1+x^2)','1/((1+x^4)^(1/4))','x^2/(1+x^4)^(3/4)','cos(x)*sqrt(sin(x))','sin(x)^3*sqrt(cos(x))','sqrt(1-sin(x)^2)','ln(x)/x','x*ln(x)','(2x*cos(x^2))','atan(x)*x','ln(1+x)*x','e^x*sin(x)','x^2*cos(x^3+2)','(1+x^2)^(1/3)*x','cos(x^2)-2x^2*sin(x^2)','1/sqrt(sin(x))*cos(x)','sqrt(x)*(1+x^(1/2))^(1/3)','tan(x)*x^0','1/(sin(x)^(1/2)*cos(x)^(7/2))','(x^3+x+1)^(1/2)*(3x^2+1)','1/sqrt(x^4+2x^2+1)','sqrt(x^4+x^2)'];
  N.forEach(f => ok(CI.never(f), 'no formula exists: ' + f)); Y.forEach(f => ok(!CI.never(f), 'wrongly called impossible: ' + f + ' ' + CI.never(f)));
  let e = null; try { CI.antiderivative('sqrt(1+x^3)', 'x'); } catch (x){ e = x; } ok(e && e.never && /even scientists can’t solve it, you want me to!/.test(e.message) && e.series === 'x + (1/8)x^4 − (1/56)x^7 + (1/160)x^10 + …' || e && /x \+ \(1\/8\)x\^4/.test(e.series), 'the message, the reason and the series'); }
/* sums where the function has a hole, or is infinite at an end */
near(T('sin(x)/x', 0, 1, 4, 'trap').total, 0.94451352, 'the hole of sin(x)/x takes its limit', 1e-6); near(T('x*ln(x)', 0, 1, 4, 'simpson').fx[0], 0, 'x ln x tends to 0', 1e-9);
{ const r = T('1/sqrt(x)', 0, 1, 4, 'trap'); ok(r.method === 'mid' && /infinity at the end/.test(JSON.stringify(r.steps)), 'infinite end: the midpoint sum instead'); } ok(T('1/(1-x)', 0, 1, 4, 'left').method === 'left', 'a left sum does not need the last point'); near(T('(x^2-1)/(x-1)', 0, 2, 4, 'simpson').total, 4, 'a hole inside the interval', 1e-9);

// special functions far out: a value at once, no endless sum
{ const S = CI.special, t = Date.now(); for (const k in S) for (const x of [1e3, 1e200, -1e200, Infinity]) S[k](x); ok(Date.now() - t < 500, 'special functions at 1e200 answer at once'); for (const [k, x] of [['Si', 40], ['Ci', 40], ['FresnelS', 7], ['FresnelC', 7]]) near(S[k](x + 1e-9), S[k](x - 1e-9), `${k} is smooth at ${x}`, 1e-8); near(S.Ei(50) / 1.0585636897131691e20, 1, 'Ei(50)', 1e-9); }
console.log(`calcint: ${n - bad}/${n} checks passed`);
process.exit(bad ? 1 : 0);
