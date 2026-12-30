// Derivatives with their working (js/diffsteps.js): the result against numbers, and the lines a student has to see.
const D = require('../js/diffsteps.js'), CI = require('../js/calcint.js'); let n = 0, bad = 0;
const ok = (m, c, x = '') => { n++; if (!c){ bad++; console.log('FAIL', m, x); } };
const L = ['x^2*sin(x)', '(x^2+1)/(x-1)', 'e^(3x^2)', 'sin(x)^3', 'ln(x^2+1)', 'x^x', 'sqrt(1-x^2)', '3x^4-2x+7', '5', 'x', '1/x', '2/(x^2+1)', 'tan(2x)', 'x*e^x*sin(x)', '2^x', 'log(x)', 'atan(x/2)', '-cos(x)', '(3x+1)^5', 'abs(x)', 'sin(cos(x))', 'x^3/6', 'e^x', 'sqrt(x)', 'cosh(x)^2', '1/sqrt(x)', 'x^(1/3)', 'exp(-x)*cos(2x)', 'x^2/3 - 4', 'asin(x)*x', '(x+1)^x', 'sin(x)/x', 'x*ln(x)-x'];
for (const f of L){ let r; try { r = D(f); } catch (e){ ok(f, false, e.message); continue; } const g = CI.kit.parse(f, 'x'); let good = 0;
  for (const x of [.17, .37, .83]){ const h = 1e-5, q = (CI.eval(g, 'x', x + h) - CI.eval(g, 'x', x - h)) / 2 / h, v = CI.eval(r.d, 'x', x); if (isFinite(q)) good = Math.abs(q - v) > 1e-5 * Math.max(1, Math.abs(q)) ? -9 : good + 1; }
  ok(f + ' value', good > 0, r.text); ok(f + ' text', r.steps.length && !/NaN|undefined|Infinity/.test(JSON.stringify(r.steps)), JSON.stringify(r.steps)); }
const T = f => D(f).steps.map(s => s[0] + '\n' + s[1].join('\n')).join('\n');
ok('product', /^Product rule\n/.test(T('x^2*sin(x)')) && T('x^2*sin(x)').includes('v′ = cos(x)'), T('x^2*sin(x)'));
ok('quotient', T('(x^2+1)/(x-1)').includes('Quotient rule'));
ok('chain after inner', T('sin(e^(x^2))').indexOf('(e<sup>u</sup>)′') < T('sin(e^(x^2))').indexOf('(sin(u))′'), T('sin(e^(x^2))'));
ok('ln(2) kept exact', D('2^x').text === 'ln(2)·2^x', D('2^x').text);
{ let f = CI.kit.parse('x^2*sin(x)', 'x'); for (let i = 0; i < 4; i++) f = D.tidy(CI.kit.deriv(f, 'x'), 'x'); ok('fourth derivative is short', CI.kit.show(f) === 'sin(x)·(x^2 - 12) - 8·x·cos(x)', CI.kit.show(f)); }
console.log(`${n - bad}/${n} derivative checks passed`); process.exit(bad ? 1 : 0);
