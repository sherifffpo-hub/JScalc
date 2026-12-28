// Worked equations: node tests/eqsteps.test.js
const E = require('../js/eqsteps.js'), M = require('../vendor/math.js');
let ok = 0, bad = 0; const t = (n, c) => { c ? ok++ : (bad++, console.log('FAIL', n)); };
const go = s => { const [l, r] = s.split('='); return E.solve(l, r || '0'); };
// [equation, real roots]; null: no worked solution is expected
const T = [['2x+3=7', [2]], ['3(x-2)=x+5', [5.5]], ['x/2+x/3=5', [6]], ['x^2-5x+6=0', [2, 3]], ['x^2=7', [-Math.sqrt(7), Math.sqrt(7)]], ['2x^2+3x-1=0', [(-3 - Math.sqrt(17)) / 4, (-3 + Math.sqrt(17)) / 4]], ['x^2+4x+13=0', []], ['4x^2-12x+9=0', [1.5]], ['6x^2+x=15', [-5 / 3, 1.5]], ['-x^2+4=0', [-2, 2]], ['0.5x^2-1.5x+1=0', [1, 2]],
 ['2x^3-3x^2-11x+6=0', [-2, .5, 3]], ['x^4-5x^2+4=0', [-2, -1, 1, 2]], ['x^3=8', [2]], ['x^3+27=0', [-3]], ['x^3-x=0', [-1, 0, 1]], ['x^4=16', [-2, 2]], ['x^5-32=0', [2]], ['x^4+2x^3-13x^2-14x+24=0', [-4, -2, 1, 3]], ['x^3-2x^2-5x+10=0', [-Math.sqrt(5), 2, Math.sqrt(5)]], ['x^6-9x^3+8=0', [1, 2]], ['x^5-x-1=0', null],
 ['1/(x-1)+1/(x+2)=5/4', [-1.4, 2]], ['(x-1)/(x+3)=2', [-7]], ['x/(x-2)=2/(x-2)', 'none'], ['1/x=0', 'none'], ['6/(x^2-9)+1/(x+3)=1', [4]], ['2/x+3/(x+1)=2', [(3 - Math.sqrt(25)) / 4, 2]], ['x+1/x=5/2', [.5, 2]],
 ['sqrt(2x+3)=x', [3]], ['sqrt(x+5)-sqrt(x)=1', [4]], ['sqrt(x)=5', [25]], ['sqrt(x-1)=-2', 'none'], ['x-sqrt(x)=6', [9]], ['sqrt(3x+1)=sqrt(x+9)', [4]], ['sqrt(x+7)-sqrt(x)=1', [9]], ['sqrt(2x+1)+sqrt(x)=5', [4]], ['2sqrt(x+4)-x=1', [5]], ['sqrt(x^2+9)=5', [-4, 4]],
 ['abs(2x-3)=7', [-2, 5]], ['abs(x-1)=2x', [1 / 3]], ['abs(x+1)=abs(2x-4)', [1, 5]], ['abs(x)=-1', 'none'], ['2abs(x)-6=0', [-3, 3]],
 ['2^(x+1)=16', [3]], ['3^(2x)-4*3^x+3=0', [0, 1]], ['e^(2x)-3e^x+2=0', [0, Math.LN2]], ['4^x=8', [1.5]], ['9^x-3^x=6', [1]], ['e^x=5', [Math.log(5)]], ['2^x=5', [Math.log2(5)]], ['2^x=3^(x-1)', [Math.log(3) / Math.log(1.5)]], ['e^(2x-1)=7', [(1 + Math.log(7)) / 2]], ['5*2^x=80', [4]], ['e^x+6e^(-x)=5', [Math.LN2, Math.log(3)]], ['2^x=-4', 'none'], ['(1/2)^x=8', [-3]], ['4^x-2^(x+1)-8=0', [2]], ['100*e^(-0.2x)=25', [Math.log(4) / .2]],
 ['ln(x)=2', [Math.E ** 2]], ['ln(x)+ln(x-3)=ln(10)', [5]], ['log(x)+log(x-3)=1', [5]], ['ln(x+1)-ln(x)=ln(3)', [.5]], ['2ln(x)=ln(9)', [3]], ['log(x)=-2', [.01]], ['ln(2x-1)=0', [1]], ['log(x+2)-log(x-1)=1', [4 / 3]], ['3ln(x)+1=7', [Math.E ** 2]], ['ln(x)+ln(x+1)=ln(-1+1)', null],
 ['2x+3=2x+5', 'none'], ['2x+4=2(x+2)', 'all'], ['sin(x)=1/2', null], ['x=cos(x)', null], ['x*e^x=1', null]];
for (const [s, w] of T){ const r = go(s); if (w === null){ t(`${s}: no worked solution`, !r || r.roots.length === 0 && !r.all); continue; } if (!r){ t(`${s}: solved`, false); continue; } if (w === 'none' || w === 'all'){ t(`${s}: ${w}`, r[w] === true); continue; }
  const g = r.roots.filter(q => !q.im).map(q => q.x); t(`${s}: ${g} vs ${w}`, g.length === w.length && w.every((x, i) => Math.abs(x - g[i]) < 1e-9 * Math.max(1, Math.abs(x)))); t(`${s} readable: ${JSON.stringify(r.steps).match(/.{30}(undefined|NaN|null|\[object).{10}/)}`, !/undefined|NaN|\[object/.test(JSON.stringify(r)));
  // the exact text means the same number
  r.roots.filter(q => !q.im).forEach(q => { let x; const js = q.t.replace(/−/g, '-').replace(/√(\d+)/g, 'sqrt($1)').replace(/√\(/g, 'sqrt('); try { x = M.evaluate(js, {ln: Math.log}); } catch (e){ x = NaN; } t(`${s}: “${q.t}” is ${q.x}`, Math.abs(x - q.x) < 1e-6 * Math.max(1, Math.abs(q.x))); }); }
// random polynomials with known roots
let seed = 7; const rnd = (a, b) => a + (seed = seed * 1103515245 + 12345 & 0x7fffffff) % (b - a + 1);
for (let k = 0; k < 300; k++){ const n = rnd(2, 5), R = Array.from({length: n}, () => rnd(-6, 6)), r = go(R.map(x => `(x-(${x}))`).join('*') + '=0'), w = [...new Set(R)].sort((a, b) => a - b); t(`roots ${w}: ${r && r.roots.map(q => q.t)}`, r && r.roots.length === w.length && r.roots.every((q, i) => Math.abs(q.x - w[i]) < 1e-9)); }
console.log(`eqsteps: ${ok}/${ok + bad} passed`); process.exit(bad ? 1 : 0);
