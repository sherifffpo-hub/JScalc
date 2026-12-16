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
eq('1/2 + 3/2i', '[1 | 2] + [3 | 2]i');
eq('2/−3', '[2 | −3]');
eq('9.8 m/s^2', '9.8 m/s^2');
eq('5 kΩ/V', '5 kΩ/V');
eq('12 km/h', '12 km/h');
eq('a < b & c', 'a &lt; b &amp; c');
eq('<b>1/2</b>', '&lt;b&gt;[1 | 2]&lt;/b&gt;');
n++; if (!/aria-label="1 over 2"/.test(F.fracHTML('1/2'))){ fail++; console.log('FAIL aria-label'); }
console.log(`${n - fail}/${n} fraction display checks passed`);
if (fail) process.exit(1);
