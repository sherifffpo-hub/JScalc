// Checks the stacked-fraction display (js/fracview.js): which "/" become a fraction (top over a line over bottom)
// and which stay inline (units such as m/s, km/h).
const F = require('../js/fracview.js');
let fail = 0, n = 0;
const show = t => F.fracHTML(t).replace(/<span class="frc"[^>]*><span class="fn">/g, '[').replace(/<\/span><span class="fd">/g, ' | ').replace(/<\/span><\/span>/g, ']');
const eq = (t, exp) => { n++; const got = show(t); if (got !== exp){ fail++; console.log('FAIL', JSON.stringify(t), '\n  got', got, '\n  exp', exp); } };
eq('1/2', '[1 | 2]');
eq('x = 3/4', 'x = [3 | 4]');
eq('−5/2', '−[5 | 2]');                  // the minus in front of the fraction
eq('x = (3+√5)/2', 'x = [3+√5 | 2]');
eq('2π/3', '[2π | 3]');
eq('√3/2', '[√3 | 2]');
eq('(x^2+1)/(x-1)', '[x^2+1 | x-1]');
eq('1/(2x)', '[1 | 2x]');
eq('3 / 4', '[3 | 4]');
eq('f(x)/2', '[f(x) | 2]');
eq('sin(x)/x', '[sin(x) | x]');
eq('e^(x)/x', '[e^(x) | x]');
eq('x*(ln(x) - 1)/ln(10)', 'x*[ln(x) - 1 | ln(10)]');
eq('1/cos(x)^2 + 1', '[1 | cos(x)^2] + 1');
eq('1/(x−1)²', '[1 | (x−1)²]');          // the power stays with the bracket under the line
eq('a/(b+1)²·c', '[a | (b+1)²]·c');
{ n++; const h = F.stepHTML('y = (x + 1)/(x − 1)<sup>2</sup>'); if (!/<sup>2<\/sup><\/span><\/span>/.test(h)){ fail++; console.log('FAIL power outside the fraction', h); } }
eq('2^x/ln(2)', '[2^x | ln(2)]');
eq('1/2(x+1)', '[1 | 2](x+1)');
eq('1/2 + 3/2i', '[1 | 2] + [3 | 2]i');
eq('2/−3', '[2 | −3]');
eq('9.8 m/s^2', '9.8 m/s^2');
eq('5 kΩ/V', '5 kΩ/V');
eq('12 km/h', '12 km/h');
eq('a < b & c', 'a &lt; b &amp; c');
eq('<b>1/2</b>', '&lt;b&gt;[1 | 2]&lt;/b&gt;');
eq('a flat of P/8. Root H/4.', 'a flat of [P | 8]. Root [H | 4].'); eq('1/2.5', '[1 | 2.5]'); eq('F.R./V.R.', '[F.R. | V.R.]'); eq('40 H7/p6, H11/c11 and J7/h6', '40 H7/p6, H11/c11 and J7/h6');
n++; if (!/aria-label="1 over 2"/.test(F.fracHTML('1/2'))){ fail++; console.log('FAIL aria-label'); }
// one step per line: [source, lines on screen, stacked fractions]
for (const [src, ln, fr] of [['σ = F/A = 100/20 = <b>5 MPa</b>', 3, 2], ['N₁/N₂ = 500/50 = 10', 2, 2], ['P = 5 N/mm²', 1, 0], ['sin(x)/x = 1', 1, 1], ['ε = ΔL/L₀ = 0.38/500', 2, 2], ['x + 2 = 0 ⇒ x = <b>−2</b>', 2, 0], ['v = 12 m/s', 1, 0], ['T = P/ω = 40000/94.25 = 424.4 N·m', 3, 2]]){ const h = F.stepHTML(src), t = h.replace(/<[^>]+>/g, '').trim(); n++; if (t.split('\n').length !== ln || (h.match(/class="frc"/g) || []).length !== fr || /\d\/\d/.test(t)){ fail++; console.log('FAIL steps', src, JSON.stringify(t)); } }
console.log(`${n - fail}/${n} fraction display checks passed`);
if (fail) process.exit(1);
