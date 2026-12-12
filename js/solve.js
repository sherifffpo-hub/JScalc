/* Solve app: equations, linear & non-linear systems, calculus, matrices. */
(function(){
'use strict';
const {$, esc, fmt, num: N, R} = EC;
const v = $('#v-solve');
const TABS = [['eq','Equation'],['sys','System'],['calc','Calculus'],['mat','Matrices']];
v.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([k, l], i) => `<button role="tab" data-tab="${k}" aria-selected="${i === 0}">${l}</button>`).join('')}</div><div class="scroll" style="flex:1" id="sbody"></div>`;
const body = $('#sbody');
const S = EC.store.get('solve', {eq: 'x^3 - 6x^2 + 11x - 6 = 0', a: -100, b: 100, sys: '2x + 3y - z = 5\nx - y + 2z = 3\n3x + y + z = 10', f: 'x^2 * sin(x)', x0: 1, ia: 0, ib: 3.14159265, A: '[4, -2; 1, 1]', B: '[2; 3]'});
const save = () => EC.store.set('solve', S);
const inp = (id, val, ph = '', mk = true) => `<input class="inp" id="${id}" ${mk ? 'data-mk' : ''} value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false">`;
const C = n => { const s = fmt.num(N.clean(+(+n).toPrecision(12))); return s; };
const cplx = r => r.im === 0 ? C(r.re) : `${C(r.re)} ${r.im < 0 ? '−' : '+'} ${C(Math.abs(r.im))}i`;

const views = {
eq(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Solve an equation in one variable</h3>
  <label class="field">Equation ${inp('seq', S.eq, 'x^2 - 4 = 0')}</label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">From ${inp('sa', S.a)}</label><label class="field" style="flex:1">To ${inp('sb', S.b)}</label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Solve</button><button class="btn" id="splot">Plot it</button></div>
  <p class="hint">For a polynomial you get all roots, complex ones included. Otherwise it searches for real roots between “From” and “To”.</p></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div></div></div>`;
  const go = () => {
    S.eq = $('#seq').value; S.a = $('#sa').value; S.b = $('#sb').value; save();
    const out = $('#sout');
    try{
      const ex = N.eqToExpr(S.eq), pc = N.polyCoeffs(ex, 'x');
      if (pc && pc.length > 1){
        const rs = N.polyRoots(pc), deg = pc.length - 1;
        out.innerHTML = `<b>Polynomial of degree ${deg}</b>\n` + rs.map((r, i) => `x${sub(i + 1)} = ${cplx(r)}`).join('\n');
        return;
      }
      const a = +EC.evaluate(S.a), b = +EC.evaluate(S.b), f = N.fn(ex, 'x', EC.M());
      const rs = N.roots(f, a, b, 40000);
      out.innerHTML = rs.length ? `<b>${rs.length} real root(s) between ${C(a)} and ${C(b)}</b>\n` + rs.slice(0, 40).map((r, i) => `x${sub(i + 1)} = ${C(r)}    (f = ${fmt.num(+f(r).toPrecision(3))})`).join('\n') : 'No real roots in this range. Try widening “From” and “To”.';
    }catch(e){ out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#sgo').addEventListener('click', go);
  $('#seq').addEventListener('change', go);
  $('#splot').addEventListener('click', () => { const s = $('#seq').value, p = s.split(/(?<![=<>!])=(?!=)/); if (p.length === 2){ EC.graph.plot(p[0].trim()); EC.graph.plot(p[1].trim()); } else EC.graph.plot(s); EC.go('graph'); });
  go();
},
sys(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>System of equations</h3>
  <label class="field">One equation per line<textarea class="inp" id="ssys" data-mk rows="5" spellcheck="false" style="resize:vertical">${esc(S.sys)}</textarea></label>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Solve</button><button class="btn" id="snl">Nonlinear example</button><button class="btn" id="skvl">Circuit example (KVL)</button></div>
  <p class="hint">Variables are detected automatically. Linear systems are solved with Gaussian elimination (and it tells you if there is no solution or infinitely many). Nonlinear systems use Newton’s method.</p></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div></div></div>`;
  const go = () => { S.sys = $('#ssys').value; save(); $('#sout').innerHTML = solveSystem(S.sys); };
  $('#sgo').addEventListener('click', go);
  $('#snl').addEventListener('click', () => { $('#ssys').value = 'x^2 + y^2 = 25\nx - y = 1'; go(); });
  $('#skvl').addEventListener('click', () => { $('#ssys').value = '12 = 1000*I1 + 2200*(I1 - I2)\n0 = 2200*(I2 - I1) + 3300*I2 + 4700*I2'; go(); });
  go();
},
calc(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Calculus</h3>
  <label class="field">f(x) ${inp('sf', S.f, 'x^2 * sin(x)')}</label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">Point x₀ ${inp('sx0', S.x0)}</label><label class="field" style="flex:1">Integrate from a ${inp('sia', S.ia)}</label><label class="field" style="flex:1">to b ${inp('sib', S.ib)}</label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Compute</button><button class="btn" id="splot">Plot f and f′</button></div>
  <p class="hint">Derivatives are symbolic. Definite integrals are numeric with high precision, and you can use Infinity as a limit.</p></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div></div></div>`;
  const go = () => {
    S.f = $('#sf').value; S.x0 = $('#sx0').value; S.ia = $('#sia').value; S.ib = $('#sib').value; save();
    const o = [];
    try{
      const node = R.parse(EC.prep(S.f)), d1 = R.simplify(R.derivative(node, 'x')), d2 = R.simplify(R.derivative(d1, 'x'));
      const x0 = +EC.evaluate(S.x0), at = (n, x) => n.compile().evaluate(new Map([...EC.scope, ['x', x]]));
      o.push(`f′(x)  = <b>${esc(d1.toString())}</b>`);
      o.push(`f″(x)  = ${esc(d2.toString())}`);
      o.push(`f(${C(x0)}) = ${C(at(node, x0))}`);
      o.push(`f′(${C(x0)}) = ${C(at(d1, x0))}`);
      o.push(`f″(${C(x0)}) = ${C(at(d2, x0))}`);
      // Taylor (order 3) around x0
      let dn = node, terms = [];
      for (let k = 0; k <= 3; k++){
        const c = at(dn, x0) / [1, 1, 2, 6][k];
        if (Math.abs(c) > 1e-12) terms.push(`${C(c)}${k ? (x0 === 0 ? 'x' : `(x − ${C(x0)})`) + (k > 1 ? (k === 2 ? '²' : '³') : '') : ''}`);
        dn = R.derivative(dn, 'x');
      }
      o.push(`Taylor about x₀: ${terms.join(' + ').replace(/\+ −/g, '− ') || '0'} + …`);
      const a = +EC.evaluate(S.ia), b = +EC.evaluate(S.ib), f = N.fn(node, 'x');
      o.push(`∫ from ${C(a)} to ${C(b)} = <b>${C(N.integrate(f, a, b))}</b>`);
      const L = N.limit(f, x0);
      o.push(`lim x→${C(x0)} : ${Math.abs(L.left - L.right) < 1e-5 * Math.max(1, Math.abs(L.left)) ? C(Math.round(L.left * 1e9) / 1e9) : `does not exist (left ${C(L.left)}, right ${C(L.right)})`}`);
      $('#sout').innerHTML = o.join('\n');
    }catch(e){ $('#sout').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#sgo').addEventListener('click', go);
  $('#splot').addEventListener('click', () => { const f = $('#sf').value; EC.graph.plot(f); try{ EC.graph.plot(R.simplify(R.derivative(R.parse(EC.prep(f)), 'x')).toString()); }catch(e){} EC.go('graph'); });
  go();
},
mat(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Matrices</h3>
  <label class="field">A ${inp('sA', S.A, '[1, 2; 3, 4]')}</label>
  <label class="field" style="margin-top:8px">B ${inp('sB', S.B, '[5; 6]')}</label>
  <div class="row" style="margin-top:10px">${['det(A)','inv(A)','Aᵀ','eig(A)','rank(A)','A·B','A+B','A x = B'].map(k => `<button class="btn sm" data-op="${k}">${k}</button>`).join('')}</div>
  <p class="hint">Separate rows with ; and elements with , — e.g. [1, 2; 3, 4]</p></div>
  <div class="card"><h3>Result</h3><div id="sout" class="res">Pick an operation</div></div></div>`;
  body.querySelector('.card').addEventListener('click', e => {
    const b = e.target.closest('[data-op]'); if (!b) return;
    S.A = $('#sA').value; S.B = $('#sB').value; save();
    const out = $('#sout');
    try{
      const A = R.matrix(EC.evaluate(S.A)), B = S.B.trim() ? R.matrix(EC.evaluate(S.B)) : null, op = b.dataset.op;
      let r;
      if (op === 'det(A)') r = R.det(A);
      else if (op === 'inv(A)') r = R.inv(A);
      else if (op === 'Aᵀ') r = R.transpose(A);
      else if (op === 'eig(A)'){ const e = R.eigs(A); out.innerHTML = 'Eigenvalues λ:\n' + mtx(e.values) + '\n\nEigenvectors:\n' + (e.eigenvectors || []).map(o => `λ = ${esc(fmt.any(o.value))}: ${esc(fmt.any(o.vector))}`).join('\n'); return; }
      else if (op === 'rank(A)'){ r = gauss(A.toArray().map(row => row.map(Number)), null).rank; }
      else if (op === 'A·B') r = R.multiply(A, B);
      else if (op === 'A+B') r = R.add(A, B);
      else if (op === 'A x = B'){ const g = gauss(A.toArray().map(rw => rw.map(Number)), B.toArray().flat().map(Number)); r = g.x ? R.matrix(g.x.map(N.clean)) : (g.status === 'none' ? 'No solution' : 'Infinitely many solutions'); }
      out.innerHTML = mtx(r);
    }catch(err){ out.innerHTML = `<span class="err">${esc(err.message)}</span>`; }
  });
}
};
function mtx(r){
  if (r && r.toArray){ const a = r.toArray(); if (Array.isArray(a[0])) return `<table class="t">${a.map(row => `<tr>${row.map(c => `<td>${esc(fmt.any(typeof c === 'number' ? N.clean(c) : c))}</td>`).join('')}</tr>`).join('')}</table>`; return `<table class="t"><tr>${a.map(c => `<td>${esc(fmt.any(typeof c === 'number' ? N.clean(c) : c))}</td>`).join('')}</tr></table>`; }
  return esc(fmt.any(r));
}
const sub = n => String(n).split('').map(d => '₀₁₂₃₄₅₆₇₈₉'[+d]).join('');
// Gaussian elimination with partial pivoting; A n×m, b length n (or null)
function gauss(A, b){
  const n = A.length, m = A[0].length, M = A.map((r, i) => r.concat(b ? [b[i]] : []));
  let rank = 0; const piv = [];
  for (let c = 0; c < m && rank < n; c++){
    let p = rank; for (let r = rank + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-11) continue;
    [M[p], M[rank]] = [M[rank], M[p]];
    for (let r = 0; r < n; r++) if (r !== rank){ const k = M[r][c] / M[rank][c]; if (k) for (let j = c; j < M[r].length; j++) M[r][j] -= k * M[rank][j]; }
    piv.push(c); rank++;
  }
  if (!b) return {rank};
  for (let r = rank; r < n; r++) if (Math.abs(M[r][m]) > 1e-9) return {rank, status: 'none'};
  if (rank < m) return {rank, status: 'inf'};
  const x = new Array(m).fill(0); piv.forEach((c, r) => { x[c] = M[r][m] / M[r][c]; });
  return {rank, x};
}
EC.gauss = gauss;
const RESERVED = new Set(['pi','e','i','Infinity','NaN','true','false','E','PI','LN2','LN10','SQRT2','phi','tau']);
function solveSystem(text){
  const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return '—';
  try{
    const nodes = lines.map(l => R.parse(N.eqToExpr(l)));
    const vars = new Set();
    nodes.forEach(n => n.traverse((node, path, parent) => { if (node.isSymbolNode && !(parent && parent.isFunctionNode && path === 'fn') && !RESERVED.has(node.name) && !EC.scope.has(node.name)) vars.add(node.name); }));
    const V = [...vars].sort(), n = nodes.length, m = V.length;
    if (!m) return 'No variables found.';
    const comp = nodes.map(nd => nd.compile());
    const F = x => comp.map(c => { const s = new Map(EC.scope); V.forEach((k, i) => s.set(k, x[i])); const y = c.evaluate(s); return typeof y === 'number' ? y : NaN; });
    // linearity test
    const f0 = F(V.map(() => 0)), A = [];
    for (let j = 0; j < m; j++){ const e = V.map((_, k) => k === j ? 1 : 0), fj = F(e); for (let i = 0; i < n; i++){ (A[i] = A[i] || [])[j] = fj[i] - f0[i]; } }
    const rnd = V.map(() => Math.random() * 4 - 2), fr = F(rnd);
    const linear = fr.every((y, i) => Math.abs(y - (f0[i] + A[i].reduce((s, a, j) => s + a * rnd[j], 0))) < 1e-7 * (1 + Math.abs(y)));
    if (linear){
      const g = gauss(A, f0.map(v => -v));
      let det = '';
      if (n === m){ try{ det = `\ndet = ${C(R.det(A))}`; }catch(e){} }
      if (g.status === 'none') return `<b>Linear system with no solution</b> (rank = ${g.rank})${det}`;
      if (g.status === 'inf') return `<b>Linear system with infinitely many solutions</b> (rank = ${g.rank} < ${m} variables)${det}`;
      return `<b>Linear system: unique solution</b>\n` + V.map((k, i) => `${k} = ${C(g.x[i])}${fmt.eng(g.x[i]) && Math.abs(g.x[i]) < 1e-2 ? `   (${fmt.eng(g.x[i])})` : ''}`).join('\n') + det;
    }
    // Newton with numeric Jacobian, multiple starts
    const sols = [];
    for (let t = 0; t < 40; t++){
      let x = V.map(() => (Math.random() * 2 - 1) * Math.pow(10, (t % 4) - 1) * 5), ok = false;
      for (let it = 0; it < 80; it++){
        const fx = F(x); if (fx.some(y => !isFinite(y))) break;
        if (Math.max(...fx.map(Math.abs)) < 1e-12){ ok = true; break; }
        const J = fx.map(() => []);
        for (let j = 0; j < m; j++){ const h = 1e-7 * Math.max(1, Math.abs(x[j])), xh = x.slice(); xh[j] += h; const fh = F(xh); for (let i = 0; i < n; i++) J[i][j] = (fh[i] - fx[i]) / h; }
        const g = gauss(J, fx.map(v => -v)); if (!g.x) break;
        x = x.map((v, i) => v + g.x[i]);
        if (Math.max(...g.x.map(Math.abs)) < 1e-13){ ok = true; break; }
      }
      if (ok || Math.max(...F(x).map(Math.abs)) < 1e-9){ const xc = x.map(N.clean); if (!sols.some(s => s.every((v, i) => Math.abs(v - xc[i]) < 1e-6))) sols.push(xc); }
    }
    if (!sols.length) return 'Nonlinear system: no solution found.';
    sols.sort((p, q) => p[0] - q[0]);
    return `<b>Nonlinear system: ${sols.length} solution(s)</b>\n` + sols.map((s, k) => `(${k + 1})  ` + V.map((nm, i) => `${nm} = ${C(s[i])}`).join(',  ')).join('\n');
  }catch(e){ return `<span class="err">${esc(e.message)}</span>`; }
}
v.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  v.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
  views[b.dataset.tab]();
});
views.eq();
})();
