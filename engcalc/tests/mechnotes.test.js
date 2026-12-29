'use strict';
// The full lessons and the formula summaries of Machine Design: node tests/mechnotes.test.js
const N = require('../js/mechnotes.js').NOTES, S = require('../js/mechsheet.js'), G = require('../js/mechfig2.js'), ST = require('../js/mechstudy.js'), M = require('../js/mechcalc.js'), fs = require('fs'), PI = Math.PI;
let ok = 0, bad = 0; const t = (n, c) => { c ? ok++ : (bad++, console.log('FAIL', n)); }, near = (n, a, b, e = .003) => t(`${n}: ${a} vs ${b}`, Math.abs(a - b) <= Math.abs(b) * e);
const kinds = ['li', 'ol', 'eq', 't', 'pic', 'calc', 'note'], even = s => (s.match(/\(/g) || []).length === (s.match(/\)/g) || []).length;
for (const k of ST.KEYS){ t(k + ' lesson', (N[k] || []).length > 1); t(k + ' summary', S.SHEET[k] && S.NAMES[k] && S.PICS[k].every(x => G.FIG[x])); t(k + ' pdf', fs.readFileSync(`${__dirname}/../pdf/formulas-${k}.pdf`).subarray(0, 5).toString() === '%PDF-');
  for (const [h, ...B] of N[k]) for (const b of B) if (typeof b === 'string') t(`${k}/${h}: text`, b && even(b)); else { t(`${k}/${h}: block ${b[0]}`, kinds.includes(b[0]) && b.length > 1); if (b[0] === 'pic') b.slice(1).forEach(x => t(`${k}/${h}: picture ${x}`, G.FIG[x])); if (b[0] === 'eq') b.slice(1).forEach(x => t(`${k}/${h}: ${x}`, even(x))); if (b[0] === 't') t(`${k}/${h}: table`, b.slice(2).every(r => r.length === b[1].length)); }
  for (const [g, ...R] of S.SHEET[k].G) for (const r of R) t(`${k}/${g}: ${r}`, r.length > 1 && r.every(x => typeof x === 'string' && even(x))); }
// the three special weld cases: the formulas on the page against direct integration of the ring and of the two strips, and against the calculator
{ const d = 50, s = 10, l = 200, T = 1e6, th = s * Math.SQRT1_2; let J = 0, Iy = 0; const n = 20000; for (let i = 0; i < n; i++){ const a = 2 * PI * (i + .5) / n, dA = th * PI * d / n; J += dA * d * d / 4; Iy += dA * (d / 2 * Math.sin(a)) ** 2; } near('J ring', PI * th * d ** 3 / 4, J); near('Z ring', PI * th * d * d / 4, Iy / (d / 2));
  let Jl = 0; for (let i = 0; i < n; i++){ const x = -l / 2 + l * (i + .5) / n; Jl += 2 * th * l / n * x * x; } near('J long', th * l ** 3 / 6, Jl);
  near('torsion', 2.83 * T / (PI * s * d * d), T * d / 2 / J); near('bending', 5.66 * T / (PI * s * d * d), T * d / 2 / Iy); near('long', 4.242 * T / (s * l * l), T * l / 2 / Jl);
  near('calculator, torsion', M.circularWeld({d, s, tau: 80}).ans.T, 80 * PI * s * d * d / 2.83); near('calculator, long', M.longWeldTorsion({l, s, tau: 80}).ans.T, 80 * s * l * l / 4.242); }
console.log(`mechnotes: ${ok}/${ok + bad} passed`); process.exit(bad ? 1 : 0);
