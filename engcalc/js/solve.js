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
const inp = (id, val, ph = '', mk = true) => `<input class="inp" id="${id}" ${mk ? 'data-mk' : ''} value="${esc(val)}" placeholder="${esc(ph && !/…$/.test(ph) ? 'e.g. ' + ph + '…' : ph)}" autocomplete="off" spellcheck="false">`;
const C = n => { const s = fmt.num(N.clean(+(+n).toPrecision(12))); return s; };
const cplx = r => r.im === 0 ? C(r.re) : `${C(r.re)} ${r.im < 0 ? '−' : '+'} ${C(Math.abs(r.im))}i`;

const views = {
eq(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Solve an equation or an inequality</h3>
  <label class="field">Equation ${inp('seq', S.eq, 'x^2 - 4 = 0')}</label>
  <p class="hint" style="margin:4px 0 0">Also: <span class="mono">sin(x) = 1/2</span> (general solution), <span class="mono">x^2 - 4 &lt;= 5</span>, <span class="mono">1 &lt; 2x+3 &lt; 7</span>, <span class="mono">x &lt; 0 or x &gt; 2</span></p>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">From ${inp('sa', S.a)}</label><label class="field" style="flex:1">To ${inp('sb', S.b)}</label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Solve</button><button class="btn" id="splot">Plot it</button><button class="btn" id="scode" title="Export as Python, C, MATLAB or JavaScript">Code</button></div></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div></div></div>`;
  let seed = null;
  const go = () => {
    seed = null;
    S.eq = $('#seq').value; S.a = $('#sa').value; S.b = $('#sb').value; save();
    const out = $('#sout');
    try{
      if (!S.eq.trim() || /^[=<>≤≥\s]+$/.test(S.eq)){ out.innerHTML = '<span class="err">Write an equation first, for example x^2 - 5x + 6 = 0.</span>'; return; }
      const steps = L => `<ol class="stl">${L.map(q => `<li>${q}</li>`).join('')}</ol>`, IQ = EC.ineq, joke = `<p class="noway">${EC.NOWAY}</p>`;
      if (IQ.is(S.eq)){ // an inequality: a sign table, not a list of roots
        const r = IQ.solve(S.eq.split(/(<=|>=|<|>|≤|≥|≠|!=|\bor\b|\band\b|[;,](?![^()]*\)))/i).map((q, i) => i % 2 || !q.trim() ? ` ${q} ` : IQ.nat(q)).join(''), IQ.opts());
        out.innerHTML = r.v ? `<b>${esc(r.text)}</b>${r.none ? joke : ''}${r.none || r.full ? '' : `<div class="mut">${esc(r.interval)}</div>`}${r.svg}${steps(r.steps)}` : `<b>${r.text}</b>`; return;
      }
      const ex = N.eqToExpr(S.eq), pc = N.polyCoeffs(ex, 'x'); if (pc) while (pc.length > 1 && Math.abs(+pc[0]) < 1e-13) pc.shift();
      if (pc && pc.length <= 1){ const c = pc.length ? +pc[0] : 0; out.innerHTML = Math.abs(c) < 1e-12 ? '<b>Every value of x is a solution</b>\nThe two sides are always equal.' : `<b>No solution</b>\nThe unknown cancels out, and what is left is never true (the sides differ by ${C(c)}).${joke}`; return; }
      // worked by hand rules first: exact roots with their steps
      let W = null; try { const P = S.eq.split(/(?<![=<>!])=(?!=)/); if (P.length <= 2) W = EC.eqsteps.solve(IQ.nat(P[0]), IQ.nat(P[1] || '0'), 'x'); } catch (e){}
      if (W && !W.all){ const re = W.roots.filter(q => !q.im), app = q => q.im ? '' : /[√^lo]|\//.test(q.t) ? ` ${/^−?\d+\/\d+$/.test(q.t) && Math.abs(q.x * 1e6 - Math.round(q.x * 1e6)) < 1e-6 ? '=' : '≈'} ${C(+q.x.toPrecision(10))}` : '', nm = i => `x${W.roots.length > 1 ? sub(i + 1) : ''}`; if (re.length) seed = re[0].x;
        out.innerHTML = (W.none ? `<b>No solution</b>${joke}` : `<b>${W.kind === 'rational' && pc ? `Polynomial of degree ${pc.length - 1}` : `${W.roots.length} solution${W.roots.length > 1 ? 's' : ''}`}</b>` + W.roots.map((q, i) => `<div class="eq">${nm(i)} = ${q.t || cplx({re: q.x, im: q.im})}${app(q)}</div>`).join('')) + `<div id="seqst">${EC.sheet.steps({steps: W.steps})}</div>`; return; }
      if (pc && pc.length > 1){
        const rs = N.polyRoots(pc), deg = pc.length - 1;
        const re = rs.find(r => typeof r === 'number' || (r && Math.abs(r.im || 0) < 1e-12)); if (re != null) seed = typeof re === 'number' ? re : re.re;
        out.innerHTML = `<b>Polynomial of degree ${deg}</b>\n` + rs.map((r, i) => `x${sub(i + 1)} = ${cplx(r)}`).join('\n');
        const rr = rs.filter(r => typeof r === 'number' || Math.abs(r.im || 0) < 1e-12).map(r => typeof r === 'number' ? r : r.re).sort((a, b) => a - b); if (rr.length) try { const P = S.eq.split(/(?<![=<>!])=(?!=)/), W = EC.newton.solve(IQ.nat(P[0]), IQ.nat(P[1] || '0'), 'x', rr.slice(0, 3)); if (W) out.insertAdjacentHTML('beforeend', `<div id="seqst">${EC.sheet.steps({steps: W.steps})}</div>`); } catch (e){}
        return;
      }
      // sin, cos, tan of x only: the answer is a general solution, not the 60 roots that fit in the range
      let g = null; try { const P = S.eq.split(/(?<![=<>!])=(?!=)/); g = IQ.general(IQ.nat(P[0]), IQ.nat(P[1] || '0'), 'x', IQ.opts()); } catch (e){}
      if (g){ seed = g.num && g.num.length ? g.num[0] : 1; const deg = EC.angle === 'deg';
        out.innerHTML = (g.all ? '<b>Every value of x is a solution</b>' : g.none ? `<b>No real solution</b>${joke}` : `<b>${g.fam.map(q => `x = ${q.t}`).join('\n')}</b>\n<span class="mut">n = 0, ±1, ±2, … ${deg ? '' : '(radians)'}</span>\nBetween 0 and one period: ${g.num.slice(0, 24).map(x => C(+x.toPrecision(10)) + (deg ? '°' : '')).join(', ')}`) + steps(g.steps); return; }
      const a = +EC.evaluate(S.a), b = +EC.evaluate(S.b), f = N.fn(ex, 'x', EC.M());
      const rs = N.roots(f, a, b, 40000);
      seed = rs.length ? rs[0] : (a + b) / 2;
      out.innerHTML = rs.length ? `<b>${rs.length} real root(s) between ${C(a)} and ${C(b)}</b>\n` + rs.slice(0, 40).map((r, i) => `x${sub(i + 1)} = ${C(r)}    (f = ${fmt.num(+f(r).toPrecision(3))})`).join('\n') : `<b>No real root between ${C(a)} and ${C(b)}</b>\nThere may be one outside this range.`;
      if (rs.length) try { const P = S.eq.split(/(?<![=<>!])=(?!=)/), W = EC.newton.solve(IQ.nat(P[0]), IQ.nat(P[1] || '0'), 'x', rs.slice(0, 3), {deg: EC.angle === 'deg'}); if (W) out.insertAdjacentHTML('beforeend', `<div id="seqst">${EC.sheet.steps({steps: W.steps})}</div>${rs.length > W.roots.length ? `<span class="mut">The steps are shown for ${W.roots.length} of the ${rs.length} roots; the others are found the same way.</span>` : ''}`); } catch (e){}
      out.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:10px"><button class="btn sm" id="swide">Search from ${C(Math.min(a * 10, -100))} to ${C(Math.max(b * 10, 100))}</button></div>${rs.length ? '<span class="mut">Only this range was searched.</span>' : ''}`);
      $('#swide').addEventListener('click', () => { $('#sa').value = String(Math.min(a * 10, -100)); $('#sb').value = String(Math.max(b * 10, 100)); go(); });
    }catch(e){ out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  $('#sgo').addEventListener('click', go);
  $('#seq').addEventListener('change', go);
  $('#scode').addEventListener('click', () => { const s = $('#seq').value.trim(); if (!s) return; if (EC.ineq.is(s)){ EC.toast('The code export is for an equation; this is an inequality.'); return; } const e = /(?<![=<>!])=(?!=)/.test(s) ? s : s + ' = 0';
    // start Newton a little off the root found here, so the exported code really iterates
    EC.exprCodeView([{expr: e, name: 'f'}], {title: 'Equation → code', x0: seed != null && isFinite(seed) ? +(seed + 0.1 * Math.max(1, Math.abs(seed))).toPrecision(6) : 1}); });
  $('#splot').addEventListener('click', () => { const s = $('#seq').value, p = s.split(EC.ineq.is(s) ? /<=|>=|!=|[<>≤≥≠]/ : /(?<![=<>!])=(?!=)/); if (EC.ineq.is(s)) p.filter(q => q.trim()).forEach(q => EC.graph.plot(q.trim())); else if (p.length === 2){ EC.graph.plot(p[0].trim()); EC.graph.plot(p[1].trim()); } else EC.graph.plot(s); EC.go('graph'); });
  go();
},
sys(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>System of equations</h3>
  <label class="field">One equation per line<textarea class="inp" id="ssys" data-mk rows="5" spellcheck="false" style="resize:vertical">${esc(S.sys)}</textarea></label>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Solve</button><button class="btn" id="snl">Nonlinear example</button><button class="btn" id="skvl">Circuit example (KVL)</button></div></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div></div></div>`;
  const go = () => { S.sys = $('#ssys').value; save(); $('#sout').innerHTML = solveSystem(S.sys); if (lastSys){ const L = lastSys, b = document.createElement('button'); b.className = 'btn sm'; b.id = 'ssteps'; b.style.cssText = 'display:block;margin-top:10px'; b.textContent = 'Show the elimination steps'; b.addEventListener('click', () => toLinalg('sys', 'solve', {how: 'Gauss–Jordan', A: L})); $('#sout').append(b);
    const c = document.createElement('button'); c.className = 'btn sm'; c.style.cssText = 'display:block;margin-top:6px'; c.textContent = 'Solve it by Cramer’s rule';
    c.addEventListener('click', () => toLinalg('sys', 'solve', {how: 'Cramer', A: L})); $('#sout').append(c); } };
  $('#sgo').addEventListener('click', go);
  $('#snl').addEventListener('click', () => { $('#ssys').value = 'x^2 + y^2 = 25\nx - y = 1'; go(); });
  $('#skvl').addEventListener('click', () => { $('#ssys').value = '12 = 1000*I1 + 2200*(I1 - I2)\n0 = 2200*(I2 - I1) + 3300*I2 + 4700*I2'; go(); });
  go();
},
calc(){
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Calculus</h3>
  <label class="field">f(x) ${inp('sf', S.f, 'x^2 * sin(x)')}</label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">Point x₀ ${inp('sx0', S.x0)}</label><label class="field" style="flex:1">Integrate from a ${inp('sia', S.ia)}</label><label class="field" style="flex:1">to b ${inp('sib', S.ib)}</label></div>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">Taylor order <select class="inp" id="stn">${[1, 2, 3, 4, 5, 6, 7, 8].map(k => `<option ${k === (+S.tn || 3) ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label class="field" style="flex:1">Check the series at x ${inp('stx', S.tx ?? '', 'x₀ + 0.5')}</label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sgo">Compute</button><button class="btn" id="splot">Plot f and f′</button></div></div>
  <div class="card"><h3>Result</h3><div class="res" id="sout">—</div><div class="eout" id="sdst"></div></div>
  <div class="card"><h3>Antiderivative</h3>
  <label class="field">f(x) ${inp('sif', S.if || 'x*e^x', 'x^2 * sin(x)')}</label>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sigo">Find the antiderivative</button></div>
  <p class="hint">Power rule, standard forms, u-substitution, by parts, partial fractions and the usual trigonometric integrals. Every answer is checked by differentiating it again, and an integral outside these rules says so instead of guessing.</p>
  <div class="res" id="siout" style="margin-top:10px">—</div><div class="eout" id="sisteps"></div></div>
  <div class="card"><h3>Numerical integration</h3>
  <label class="field">f(x) ${inp('snf', S.nf || 'x^2', 'sin(x)')}</label>
  <div class="row" style="margin-top:8px"><label class="field" style="flex:1">from a ${inp('sna', S.na ?? 0)}</label><label class="field" style="flex:1">to b ${inp('snb', S.nb ?? 1)}</label><label class="field" style="flex:1">parts n ${inp('snn', S.nn ?? 4)}</label></div>
  <label class="field" style="margin-top:8px">Rule <select class="inp" id="snm">${(EC.calcint ? EC.calcint.METHODS : [['trap', 'Trapezoid rule']]).map(([k, l]) => `<option value="${k}" ${(S.nm || 'trap') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <div class="row" style="margin-top:10px"><button class="btn pri" id="sngo">Work out the sum</button></div>
  <p class="hint">The partition points and the value of f at each one are printed, so the sum can be written out by hand.</p>
  <div class="res" id="snout" style="margin-top:10px">—</div><div id="sntable" style="margin-top:10px"></div><div class="eout" id="snsteps"></div></div></div>`;
  const go = () => {
    S.f = $('#sf').value; S.x0 = $('#sx0').value; S.ia = $('#sia').value; S.ib = $('#sib').value; S.tn = +$('#stn').value; S.tx = $('#stx').value; save();
    const o = [];
    try{
      if (!S.f.trim()) throw new Error('Write a function of x first, for example x^2*sin(x).');
      const node = R.parse(EC.prep(S.f)), d1 = EC.derivative(node), d2 = EC.derivative(d1);
      const x0 = +EC.evaluate(S.x0), at = (n, x) => n.compile().evaluate(new Map([...EC.scope, ['x', x]])), val = n => { const y = at(n, x0); return typeof y === 'number' && !isFinite(y) ? 'has no value here' : C(y); };
      const DS = EC.diffsteps, wr = n => { try { return DS.line(DS.tidy(EC.calcint.kit.parse(n.toString(), 'x'), 'x')); } catch (e){ return esc(n.toString()); } }; let work = null; try { work = DS(node.toString(), 'x'); } catch (e){}
      o.push(`f′(x)  = <b>${work ? work.html : wr(d1)}</b>`);
      o.push(`f″(x)  = ${wr(d2)}`);
      o.push(`f(${C(x0)}) = ${val(node)}`);
      o.push(`f′(${C(x0)}) = ${val(d1)}`);
      o.push(`f″(${C(x0)}) = ${val(d2)}`);
      // Taylor of any order up to 8, with the Lagrange remainder
      const nT = S.tn, up = k => String(k).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]), bx = x0 === 0 ? 'x' : `(x ${x0 < 0 ? '+' : '−'} ${C(Math.abs(x0))})`, xT = S.tx.trim() ? +EC.evaluate(S.tx) : x0 + .5;
      try {
      let dn = node, fk = 1, sum = 0; const terms = [];
      for (let k = 0; k <= nT; k++){ const c = at(dn, x0) / fk; if (!isFinite(c)) throw new Error('f or one of its derivatives has no value at x₀, so there is no Taylor series there.'); sum += c * (xT - x0) ** k; if (Math.abs(c) > 1e-12) terms.push(`${k && Math.abs(Math.abs(c) - 1) < 1e-12 ? (c < 0 ? '−' : '') : C(c)}${k ? bx + (k > 1 ? up(k) : '') : ''}`); dn = EC.derivative(dn); fk *= k + 1; }
      const ds = wr(dn), fx = at(node, xT), zero = /^[-−]?0$/.test(ds);
      o.push(`\n<b>Taylor about x₀ = ${C(x0)}</b>, order ${nT}, ${terms.length} non-zero term${terms.length === 1 ? '' : 's'}:`, `P${sub(nT)}(x) = ${terms.join(' + ').replace(/\+ [−-]/g, '− ') || '0'}`,
        zero ? 'Remainder: 0, because the series is exact.' : `Remainder R${sub(nT)}(x) = f⁽${up(nT + 1)}⁾(ξ)/${nT + 1}! · ${bx}${up(nT + 1)},  ξ between x₀ and x`, ...(zero || ds.length > 160 ? [] : [`f⁽${up(nT + 1)}⁾(x) = ${ds}`]),
        ...(isFinite(fx) ? [`At x = ${C(xT)}: P = ${C(sum)}, f = ${C(fx)}, so R = ${fmt.num(+(fx - sum).toPrecision(3))}`] : []), '');
      } catch (e){ o.push(`\n<b>Taylor about x₀ = ${C(x0)}</b>: ${esc(e.message)}`, ''); }
      const end = s => { const w = EC.limits.where(s).a; return typeof w === 'number' && !isFinite(w) ? w : +EC.evaluate(s); }, T = x => isFinite(x) ? C(x) : x > 0 ? '∞' : '−∞', a = end(S.ia), b = end(S.ib), f = N.fn(node, 'x', R);
      let I; try { const r = EC.area(node, 'x', f, a, b); I = r.diverges ? 'diverges: the area has no finite value' : C(r.v); } catch (e){ I = esc(e.message); }
      o.push(`∫ from ${T(a)} to ${T(b)} = <b>${I}</b>`);
      const L = EC.limits, l = L.at(L.read(node.toString(), 'x'), 'x', x0, 0, {scope: EC.scope});
      if (l.left && (l.k === 'two' || l.k === 'osc' || l.only)) o.push(`lim x→${C(x0)}⁻ : ${L.say(l.left)}`, `lim x→${C(x0)}⁺ : ${L.say(l.right)}`); if (!l.only) o.push(`lim x→${C(x0)} : ${l.k === 'two' ? 'does not exist, because the two sides do not agree' : l.k === 'osc' ? 'does not exist' : l.k === '?' ? esc(L.LIMIT) : L.say(l)}`);
      if (EC.angle === 'deg' && /\b(a?(sin|cos|tan)|sec|csc|cot)\(/.test(node.toString())) o.push('\n<span class="mut">x is in radians here: calculus uses radians, also when the calculator is in DEG.</span>');
      $('#sout').innerHTML = o.join('\n'); $('#sdst').innerHTML = work && work.steps.length ? `<h3>Derivative, step by step</h3>${EC.sheet.steps(work)}` : '';
      const lb = document.createElement('button'); lb.className = 'btn sm'; lb.id = 'slim'; lb.style.cssText = 'display:block;margin-top:10px'; lb.textContent = 'The limit with its steps'; lb.addEventListener('click', () => { EC.sheets.calculus.solveWith('lim', 'lim', {F: S.f, a: S.x0, side: 'both sides'}); EC.go('calculus'); }); $('#sout').append(lb);
    }catch(e){ $('#sout').innerHTML = `<span class="err">${esc(e.message)}</span>`; $('#sdst').innerHTML = ''; }
  };
  $('#sgo').addEventListener('click', go);
  $('#splot').addEventListener('click', () => { const f = $('#sf').value; EC.graph.plot(f); try{ EC.graph.plot(EC.derivative(R.parse(EC.prep(f))).toString()); }catch(e){} EC.go('graph'); });
  // the steps are printed with the same blocks the formula panels use
  const stepsHTML = r => EC.sheet && EC.sheet.steps ? EC.sheet.steps(r) : '';
  const val = t => +EC.evaluate(t);
  const doInteg = () => {
    S.if = $('#sif').value; save();
    const out = $('#siout'), st = $('#sisteps');
    try {
      if (!EC.calcint) throw new Error('The calculus engine is not loaded.');
      const r = EC.calcint.antiderivative(S.if, 'x');
      out.innerHTML = `∫ ${esc(r.integrand)} dx = <b>${esc(r.html)}</b> + C`;
      st.innerHTML = stepsHTML(r);
    } catch (e){
      if (!e.never){ out.innerHTML = `<span class="err">${esc(e.message || e)}</span>`; st.innerHTML = ''; return; }
      // proved to have no formula: say so, why, and give what can still be given
      out.innerHTML = `<p class="noway">${EC.NOWAY}</p>∫ ${esc(S.if)} dx has no formula made of ordinary functions.`;
      let area = ''; try { const r = EC.calcint.numeric(S.if, 'x', 0, 1, 2, 'mid'); if (r.exact != null) area = `∫₀¹ = <b>${fmt.num(+r.exact.toPrecision(10))}</b>`; } catch (x){}
      st.innerHTML = stepsHTML({steps: [['Why no formula exists', [esc(e.never)]], ...(e.series ? [['Near x = 0, as a power series', [`F(x) = ${esc(e.series).replace(/\^(\d+)/g, '<sup>$1</sup>')} + C`]]] : []), ['Between two limits it still has a value', [area, 'Type the limits in “Numerical integration” below, or in Calculus → Definite integral.']]]});
    }
  };
  const doNum = () => {
    S.nf = $('#snf').value; S.na = $('#sna').value; S.nb = $('#snb').value; S.nn = $('#snn').value; S.nm = $('#snm').value; save();
    const out = $('#snout'), tb = $('#sntable'), st = $('#snsteps');
    try {
      if (!EC.calcint) throw new Error('The calculus engine is not loaded.');
      const r = EC.calcint.numeric(S.nf, 'x', val(S.na), val(S.nb), val(S.nn), S.nm);
      const show = x => esc(fmt.num(N.clean(+(+x).toPrecision(10))));
      const cell = x => esc(fmt.num(N.clean(+(+x).toPrecision(6))));   // the table keeps to six digits so it fits
      out.innerHTML = `<b>${esc(r.name)}</b>: ${show(r.total)}` + (r.exact == null ? '' : `   exact ${show(r.exact)}, error ${show(r.error)}`);
      const rows = r.method === 'mid' ? r.mid.map((m, i) => `<tr><td>${i + 1}</td><td>${cell(r.x[i])}</td><td>${cell(r.x[i + 1])}</td><td>${cell(m)}</td><td>${cell(r.fm[i])}</td></tr>`) : r.x.map((x, i) => `<tr><td>${i}</td><td>${cell(x)}</td><td>${cell(r.fx[i])}</td></tr>`);
      const head = r.method === 'mid' ? '<th>part</th><th>xᵢ₋₁</th><th>xᵢ</th><th>mᵢ</th><th>f(mᵢ)</th>' : '<th>i</th><th>xᵢ</th><th>f(xᵢ)</th>';
      tb.innerHTML = `<div class="scroll tw" style="max-height:320px;overflow:auto"><table class="t"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
      st.innerHTML = stepsHTML(r);
    } catch (e){ out.innerHTML = `<span class="err">${esc(e.message || e)}</span>`; tb.innerHTML = ''; st.innerHTML = ''; }
  };
  $('#sigo').addEventListener('click', doInteg);
  $('#sngo').addEventListener('click', doNum);
  $('#sif').addEventListener('change', doInteg);
  ['snf', 'sna', 'snb', 'snn', 'snm'].forEach(k => $('#' + k).addEventListener('change', doNum));
  doInteg(); doNum();
  go();
},
mat(){
  // any number of named matrices (A, B, C, …); every operation says which one(s) it uses
  if (!Array.isArray(S.mats) || !S.mats.length) S.mats = [{n: 'A', v: S.A || '[4, -2; 1, 1]'}, {n: 'B', v: S.B || '[2; 3]'}];
  const NAMES = 'ABCDEFGH', ONE = [['det', 'det'], ['inv', 'inverse'], ['T', 'transpose ᵀ'], ['eig', 'eigen'], ['rank', 'rank'], ['trace', 'trace'], ['rref', 'RREF'], ['pow', 'power ⁿ']], TWO = [['mul', 'X · Y'], ['add', 'X + Y'], ['sub', 'X − Y'], ['solve', 'X · v = Y']];
  S.mu = S.mats.some(m => m.n === S.mu) ? S.mu : S.mats[0].n; S.mx = S.mats.some(m => m.n === S.mx) ? S.mx : S.mats[0].n; S.my = S.mats.some(m => m.n === S.my) ? S.my : (S.mats[1] || S.mats[0]).n;
  const opts = sel => S.mats.map(m => `<option value="${m.n}" ${m.n === sel ? 'selected' : ''}>${m.n}</option>`).join('');
  const parse = m => R.matrix(EC.evaluate(m.v));
  const size = m => { try{ const z = parse(m).size(); return z.length === 1 ? `${z[0]}×1` : `${z[0]}×${z[1]}`; }catch(e){ return '<span class="err">?</span>'; } };
  const prev = m => { try{ return mtx(parse(m)); }catch(e){ return `<span class="err">${esc(e.message)}</span>`; } };
  body.innerHTML = `<div class="sgrid"><div class="card"><h3>Matrices</h3>
  <div id="mlist">${S.mats.map((m, i) => `<div class="mrow"><b class="mn">${m.n}</b><input class="inp" data-m="${i}" data-mk value="${esc(m.v)}" placeholder="[1, 2; 3, 4]" autocomplete="off" spellcheck="false"><span class="msz" id="msz${i}">${size(m)}</span>${S.mats.length > 1 ? `<button class="nb nx" data-del="${i}" title="Remove ${m.n}">✕</button>` : ''}<div class="mprev" id="mpv${i}">${prev(m)}</div></div>`).join('')}</div>
  ${S.mats.length < NAMES.length ? `<button class="btn sm" id="madd" style="margin-top:8px">+ Add matrix ${[...NAMES].find(c => !S.mats.some(m => m.n === c))}</button>` : ''}
  <p class="hint">Rows separated by <b>;</b>, entries by <b>,</b> — e.g. <span class="mono">[1, 2; 3, 4]</span>. A column vector: <span class="mono">[5; 6]</span>.</p></div>
  <div class="card"><h3>Operation</h3>
  <div class="mop"><span class="mut">One matrix</span><select class="inp msel" id="mu">${opts(S.mu)}</select><label class="mut" id="mpw" ${S.mop === 'pow' ? '' : 'hidden'}>n <input class="inp msel" id="mn" value="${esc(S.mn || '2')}" style="width:60px"></label></div>
  <div class="row">${ONE.map(([k, l]) => `<button class="btn sm" data-op1="${k}">${l}</button>`).join('')}</div>
  <div class="mop" style="margin-top:12px"><span class="mut">Two matrices</span> X <select class="inp msel" id="mx">${opts(S.mx)}</select> Y <select class="inp msel" id="my">${opts(S.my)}</select></div>
  <div class="row">${TWO.map(([k, l]) => `<button class="btn sm" data-op2="${k}">${l}</button>`).join('')}</div>
  <label class="field" style="margin-top:12px">Any expression with the names above ${inp('mexpr', S.mexpr || 'inv(A) * B', 'det(A) * B, A^2 - 3*A, inv(A) * B')}</label>
  <div class="row" style="margin-top:6px"><button class="btn sm pri" id="mgo">Compute</button></div></div>
  <div class="card"><h3>Result</h3><div id="sout" class="res">Pick an operation</div></div></div>`;
  // the same matrix in the Linear algebra screen, with its worked steps
  const cells = n => { const m = S.mats.find(q => q.n === n), r = EC.sheet.rows(m.v); try { if (r){ r.forEach(q => q.forEach(EC.linalg.entry)); return r; } } catch (e){} return get(n).toArray().map(q => (Array.isArray(q) ? q : [q]).map(Number)); };
  const STEPS = {det: () => ['sys', 'det', {how: 'row reduction', A: cells(S.mu)}], inv: () => ['sys', 'inv', {how: 'elimination (A | I)', A: cells(S.mu)}], rank: () => ['sp', 'nul', {A: cells(S.mu)}], rref: () => ['sp', 'nul', {A: cells(S.mu)}], eig: () => ['eig', 'eig', {A: cells(S.mu)}],
    mul: () => ['mat', 'ops', {A: cells(S.mx), B: cells(S.my)}], add: () => STEPS.mul(), sub: () => STEPS.mul(), solve: () => { const b = cells(S.my).flat(); return ['sys', 'solve', {how: 'Gauss–Jordan', A: cells(S.mx).map((q, i) => q.concat(b[i] ?? 0))}]; }};
  const offer = o => { if (!STEPS[o] || out.querySelector('.err')) return; const b = document.createElement('button'); b.className = 'btn sm'; b.id = 'msteps'; b.style.cssText = 'display:block;margin-top:10px'; b.textContent = 'Show the steps'; b.addEventListener('click', () => { const v = STEPS[o](); toLinalg(...v); }); out.append(b);
    if (o === 'solve'){ const c = document.createElement('button'); c.className = 'btn sm'; c.style.cssText = 'display:block;margin-top:6px'; c.textContent = 'Solve it by Cramer’s rule'; c.addEventListener('click', () => { const v = STEPS.solve(); toLinalg('sys', 'solve', {how: 'Cramer', A: v[2].A}); }); out.append(c); } };
  const box = body.firstElementChild, out = $('#sout'), get = n => parse(S.mats.find(m => m.n === n));
  const show = (title, r) => { out.innerHTML = `<b>${esc(title)}</b>\n` + (typeof r === 'string' && r.startsWith('<') ? r : mtx(r)); };
  const fail = err => { out.innerHTML = `<span class="err">${esc(err.message || String(err))}</span>`; };
  const remember = () => { S.mu = $('#mu').value; S.mx = $('#mx').value; S.my = $('#my').value; S.mexpr = $('#mexpr').value; S.mn = $('#mn').value; save(); };
  box.addEventListener('input', e => {
    const i = e.target.dataset.m; if (i == null){ remember(); return; }
    S.mats[+i].v = e.target.value; save();
    $('#msz' + i).innerHTML = size(S.mats[+i]); $('#mpv' + i).innerHTML = prev(S.mats[+i]);
  });
  box.addEventListener('change', remember);
  box.addEventListener('click', e => { const o = e.target.dataset.op1 || e.target.dataset.op2; if (o) setTimeout(offer, 0, o); });
  box.addEventListener('click', e => {
    const t = e.target;
    if (t.id === 'madd'){ S.mats.push({n: [...NAMES].find(c => !S.mats.some(m => m.n === c)), v: '[1, 0; 0, 1]'}); S.mats.sort((p, q) => p.n.localeCompare(q.n)); save(); views.mat(); shareBar(); return; }
    if (t.dataset.del != null){ S.mats.splice(+t.dataset.del, 1); save(); views.mat(); shareBar(); return; }
    if (t.id === 'mgo'){ remember(); try{ const sc = {}; S.mats.forEach(m => { sc[m.n] = parse(m); }); const r = EC.M().evaluate(EC.prep(S.mexpr), sc); show(`${S.mexpr} =`, r); }catch(err){ fail(err); } return; }
    const o1 = t.dataset.op1, o2 = t.dataset.op2;
    if (o1){
      remember(); S.mop = o1; save(); $('#mpw').hidden = o1 !== 'pow';
      const n = S.mu;
      try{
        const A = get(n), a = () => A.toArray().map(row => (Array.isArray(row) ? row : [row]).map(Number));
        if (o1 === 'det') return show(`det(${n}) =`, R.det(A));
        if (o1 === 'inv') return show(`${n}⁻¹ =`, R.inv(A));
        if (o1 === 'T') return show(`${n}ᵀ =`, R.transpose(A));
        if (o1 === 'trace') return show(`trace(${n}) =`, R.trace(A));
        if (o1 === 'rank') return show(`rank(${n}) =`, gauss(a(), null).rank);
        if (o1 === 'rref') return show(`rref(${n}) =`, R.matrix(rref(a())));
        if (o1 === 'pow'){ const k = parseInt($('#mn').value, 10); if (!isFinite(k)) throw new Error('n must be a whole number'); return show(`${n}^${k} =`, k < 0 ? R.pow(R.inv(A), -k) : R.pow(A, k)); }
        if (o1 === 'eig'){ const ev = R.eigs(A), vs = (ev.eigenvectors || []).map(o => { let u = o.vector; try{ const nn = R.norm(u); if (nn > 0) u = R.divide(u, nn); }catch(e){} return {v: o.value, u}; });
          return show(`eig(${n})`, 'Eigenvalues λ:\n' + mtx(ev.values) + '\n\nEigenvectors (unit length):\n' + vs.map(o => `λ = ${esc(fmt.any(o.v))}: ${esc(fmt.any(o.u))}`).join('\n')); }
      }catch(err){ fail(err); }
      return;
    }
    if (o2){
      remember();
      const x = S.mx, y = S.my;
      try{
        const X = get(x), Y = get(y);
        if (o2 === 'mul') return show(`${x} · ${y} =`, R.multiply(X, Y));
        if (o2 === 'add') return show(`${x} + ${y} =`, R.add(X, Y));
        if (o2 === 'sub') return show(`${x} − ${y} =`, R.subtract(X, Y));
        if (o2 === 'solve'){ const g = gauss(X.toArray().map(rw => rw.map(Number)), Y.toArray().flat().map(Number)); return show(`${x} · v = ${y}  ⇒  v =`, g.x ? R.matrix(g.x.map(N.clean)) : (g.status === 'none' ? 'No solution' : 'Infinitely many solutions')); }
      }catch(err){ fail(err); }
    }
  });
}
};
// reduced row echelon form (Gauss–Jordan with partial pivoting)
function rref(M){
  M = M.map(r => r.slice()); const n = M.length, m = M[0].length; let r = 0;
  for (let c = 0; c < m && r < n; c++){
    let p = r; for (let i = r + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    if (Math.abs(M[p][c]) < 1e-11) continue;
    [M[r], M[p]] = [M[p], M[r]]; const d = M[r][c]; M[r] = M[r].map(v => v / d);
    for (let i = 0; i < n; i++) if (i !== r){ const f = M[i][c]; M[i] = M[i].map((v, j) => v - f * M[r][j]); }
    r++;
  }
  return M.map(row => row.map(v => N.clean(Math.abs(v) < 1e-12 ? 0 : v)));
}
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
let lastSys = null; // [A | b] of the last linear system
// copy and print, above every result
function shareBar(){ const c = $('#sout') && $('#sout').parentElement; if (!c) return; const b = EC.share.bar(c, () => [$('#sout')], () => 'Solve: ' + (($('#seq') || $('#ssys') || $('#sf') || $('#mexpr') || {}).value || '').split('\n').join(' ; ')); b && c.querySelector('h3').after(b); }
function toLinalg(t, i, v){ const big = Object.values(v).some(M => Array.isArray(M) && (M.length > 20 || M[0].length > (i === 'solve' ? 21 : 20))); if (big) return EC.toast('Worked steps go up to 20 × 20.'); EC.sheets.linalg.solveWith(t, i, v); EC.go('linalg'); }
function solveSystem(text){
  lastSys = null;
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
      lastSys = A.map((r, i) => r.concat(-f0[i]).map(N.clean));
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
  views[b.dataset.tab](); shareBar();
});
views.eq(); shareBar();
// open a problem here from elsewhere: {eq} or {sys} or {f, x0, tn, tx} or {mat: [A, B]}
EC.solveView = {load(o){ if (o.mat) S.mats = o.mat.map((x, i) => ({n: 'AB'[i], v: x})); else Object.entries(o).forEach(([k, x]) => { S[k] = String(x); }); if (o.tn) S.tn = o.tn; save(); v.querySelector(`.tabs [data-tab="${o.mat ? 'mat' : o.eq ? 'eq' : o.sys ? 'sys' : 'calc'}"]`).click(); }};
})();
