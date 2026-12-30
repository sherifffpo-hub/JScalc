// Limits: values against textbook answers, both sides, infinity, and the working: node tests/limits.test.js
'use strict';
const L = require('../js/limits.js'); let ok = 0, bad = 0; const t = (n, c, i) => { c ? ok++ : (bad++, console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i))); };
// function | point | answer: a value, ±∞, two = the sides differ, osc = keeps moving, none = no values there
const LIST = String.raw`(1-cos(x))/x^2|0|1/2
(x-sin(x))/x^3|0|1/6
(tan(x)-x)/x^3|0|1/3
(e^x-1-x)/x^2|0|1/2
1/x^2|0|+∞
1/x|0|two
1/x|0+|+∞
1/x|0-|−∞
sin(x)/x|0|1
sin(x)/x|inf|0
(1+1/x)^x|inf|e
(1+2/x)^(3x)|inf|e^(6)
x*ln(x)|0+|0
x^x|0+|1
sqrt(x^2+3x)-x|inf|3/2
(3x^2-5x+1)/(2x^2+7)|inf|3/2
x^2*sin(1/x)|0|0
sin(1/x)|0|osc
sin(x)|inf|osc
x*sin(x)|inf|osc
abs(x)/x|0|two
e^x/x^10|inf|+∞
ln(x)/x|inf|0
x^100/e^x|inf|0
1/ln(x)|inf|0
ln(ln(x))|inf|+∞
ln(2x)/ln(x)|inf|1
sqrt(ln(x))|inf|+∞
1/sqrt(ln(x))|inf|0
x^(1/x)|inf|1
(sqrt(x+4)-2)/x|0|1/4
(x^3-8)/(x-2)|2|12
sin(3x)/sin(5x)|0|3/5
(cos(x))^(1/x^2)|0|e^(−1/2)
1/x-1/sin(x)|0|0
1/x-1/(e^x-1)|0|1/2
(2^x-1)/x|0|ln(2)
atan(x)|inf|π/2
atan(x)|-inf|−π/2
tan(x)|pi/2|two
(sin(x)-1)/(x-pi/2)^2|pi/2|−1/2
x/sqrt(4x^2+1)|-inf|−1/2
sqrt(x)|0|0
ln(x)|0+|−∞
ln(-1-x^2)|0|none
floor(x)|2|two
(x^2-1)/(x-1)|1|2
(1-cos(x))/x|0|0
e^(1/x)|0|two
e^(-1/x^2)|0|0
(sin(tan(x))-tan(sin(x)))/x^7|0|−1/30
(x-atan(x))/x^3|0|1/3
erf(x)/x|0|2/√π
log(x)|100|2
(ln(1+x)-x)/x^2|0|−1/2
(3^x-2^x)/x|0|ln(3/2)
x*(pi/2-atan(x))|inf|1
(x^(1/3)-2)/(x-8)|8|1/12
(e^x+x)/e^x|inf|1
cos(1/x)*x|0|0
(sinh(x)-sin(x))/x^3|0|1/3
(x+sin(x))/x|inf|1
(5x+3)/(x^2+1)|-inf|0
x^3-x^2|-inf|−∞
1/(x-2)|2-|−∞
(tan(x)-sin(x))/x^3|0|1/2
2x+1|3|7
(1+x)^(1/x)|0|e
((1+x)^(1/x)-e)/x|0|−e/2`.split('\n');
for (const l of LIST){ const [f, a, w] = l.split('|'), W = L.where(a), r = L.at(f, 'x', W.a, W.side), g = r.k === 'num' || r.k === 'inf' ? L.valT(r) : r.k; t(`lim ${f}, x → ${a}`, g === w, g); }
// the working: which rule, and every line stands on its own
const steps = (F, a) => L.run({F, a, side: 'both sides'}).steps, heads = (F, a) => steps(F, a).map(s => s[0]).join(' | ');
for (const [f, a, w] of [['(x-sin(x))/x^3', '0', 'L’Hôpital'], ['(x^2-4)/(x-2)', '2', 'The form 0/0'], ['(3x^2-5x+1)/(2x^2+7)', 'inf', 'fastest terms'], ['sqrt(x^2+3x)-x', 'inf', '∞ − ∞'], ['x*ln(x)', '0+', '0 · ∞'], ['x^2*sin(1/x)', '0', 'Squeeze'], ['(1+1/x)^x', 'inf', '1^∞'], ['1/x-1/sin(x)', '0', '∞ − ∞'], ['x^100/e^x', 'inf', '∞'], ['2x+1', '3', 'Put x = 3']]) t(`${f} uses ${w}`, heads(f, a).includes(w), heads(f, a));
t('three rounds of L’Hôpital', steps('(x-sin(x))/x^3', '0').filter(s => /L’Hôpital/.test(s[0])).length === 3); t('no line with two results', steps('(1-cos(x))/x^2', '0').flatMap(s => s[1]).every(l => (l.replace(/<table.*/s, '').match(/ = /g) || []).length < 3));
{ const r = L.run({F: 'abs(x)/x', a: '0', side: 'both sides'}).ans; t('sides are given', r.t === 'does not exist' && r.l === '−1' && r.r === '1', r); t('one side chosen', L.run({F: 'abs(x)/x', a: '0', side: 'the left (−)'}).ans.L === -1); }
t('where', L.where('-inf').a === -Infinity && L.where('∞').a === Infinity && L.where('0+').side === 1 && L.where('2-').side === -1 && L.where('-3').a === -3); for (const b of ['', 'abc']) try { L.run({F: 'x', a: b}); t('bad point refused', false); } catch (e){ t('bad point refused', true); }
t('degrees', Math.abs(L.at('sin(x)/x', 'x', 0, 0, {deg: true}).v - Math.PI / 180) < 1e-12); t('t instead of x', L.at('sin(t)/t', 't', 0, 0).v === 1);
console.log(`limits: ${ok}/${ok + bad} passed`); process.exit(bad ? 1 : 0);
