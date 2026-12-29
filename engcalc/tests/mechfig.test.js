// Machine-design drawings and the added calculators: node tests/mechfig.test.js
const G = require('../js/mechfig2.js'), X = require('../js/calc-mechmore.js'), A = require('../js/calc-machine.js'), F = require('../js/fracview.js');
let ok = 0, bad = 0; const t = (n, c) => { c ? ok++ : (bad++, console.log('FAIL', n)); }, near = (n, a, b, e = .01) => t(`${n}: ${a} vs ${b}`, Math.abs(a - b) <= Math.abs(b) * e + 1e-9);
for (const k in G.FIG){ const h = G.card(k, 1), q = G.FIG[k]; t(k + ' draws', /<svg/.test(h) && !/NaN|undefined/.test(h)); t(k + ' says what it is', q.text || /^[yz]\d/.test(k));
  // every symbol marked on the drawing is explained beside it
  const S = new Set([...h.split('<dl')[0].matchAll(/class="mk" data-s="([^"]+)"/g)].map(m => m[1])), L = new Set(q.leg.map(x => x[0])); if (L.size && Object.values(G.GUIDE).some(s => s.some(z => z[2] && z[1].includes(k)))) S.forEach(s => t(`${k}: ${s} explained`, L.has(s) || ['rm2', 'G', 'crest', 'Dp'].includes(s))); }
Object.entries(G.GUIDE).forEach(([p, s]) => s.forEach(z => z[1].forEach(k => t(`${p}/${k}`, G.FIG[k])))); Object.entries(G.OF).forEach(([i, L]) => L.forEach(k => t(`${i}/${k}`, G.FIG[k])));
t('pitch in plain words', /distance between two neighbouring coils/.test(G.card('thread'))); t('pitch of a spring', /distance between two neighbouring coils/.test(G.card('springA')));
const I = Object.values(A.EXTRA).flat(), run = (id, k = 0) => { const i = I.find(z => z.id === id); return i.run(i.ex[k][1]); };
t('sheet 1 Q10a', run('xlim').ans.type === 'Clearance fit'); near('Q10a max', run('xlim').ans.cx, .11); near('Q10a min', run('xlim').ans.cn, .045); t('sheet 1 Q10b', run('xlim', 1).ans.type === 'Interference fit');
near('tension: τ_i', run('sten').ans.ti, 143.5); near('tension: rate', run('sten').ans.k, 5.144); near('tension: force', run('sten').ans.Wy, 142.1);
near('clutch: springs', run('sforce').ans.F1, 180); near('clutch: τ', run('sforce').ans.tau, 145.76); near('clutch: δ', run('sforce').ans.dl, 12);
near('valve spring: wire', run('svalve').ans.d0, 4.2); near('torsion spring', run('sother').ans.deg, 23.3); near('spiral: σ', run('sother', 1).ans.s, 800); near('spiral: turns', run('sother', 1).ans.th / 2 / Math.PI, 6.36); near('spiral: energy', run('sother', 1).ans.U, 500);
near('bolt: P_i', run('bfull').ans.Pi, 6703); near('bolt: T', run('bfull').ans.T, 20733); t('bolt grade', run('bfull').ans.grade === '4.6');
for (const it of I) for (const [n, v] of it.ex){ const r = X.explain(it, v, it.run(v)); t(it.id + ' given first', r.steps[0][0] === 'Given' && r.steps[0][1].length > 1); r.steps.forEach(([h, L]) => L.forEach(l => t(`${it.id} ${h}`, !/undefined|NaN/.test(l)))); }
const txt = h => h.replace(/<span class="fn">/g, '{').replace(/<span class="fd">/g, '|').replace(/<[^>]+>/g, '');
t('μ/cos β keeps β under the line', txt(F.fracHTML('μ/cos β')) === '{μ|cos β'); t('sin θ/cos θ', txt(F.fracHTML('sin θ/cos θ')) === '{sin θ|cos θ');
console.log(`mechfig: ${ok}/${ok + bad} passed`); process.exit(bad ? 1 : 0);
