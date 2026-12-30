/* Calc app: expression engine with history, units, complex, matrices, calculus. */
(function(){
'use strict';
const {$, esc, fmt} = EC;
const v = $('#v-calc');
v.innerHTML = `<div id="hist" class="scroll"></div>
<details id="cvars"><summary>Variables and functions <span id="cvn"></span></summary><div id="cvl"></div></details>
<div class="preview" id="cprev"></div>
<div class="cin"><input id="cinp" class="inp" data-calc inputmode="none" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type any expression…" aria-label="Expression"><button class="btn pri" id="cgo" aria-label="Evaluate">=</button></div>
<div class="kb" id="ckb"></div>`;
const inp = $('#cinp'), hist = $('#hist'), prev = $('#cprev');
let H = EC.store.get('hist', []);
const EX = ['5 kohm * 2 mA to V', 'deriv(x^2*sin(x), x)', 'integ(x^2, x, 0, 3)', 'solve(x^3-6x^2+11x-6=0, x)', 'det([1,2;3,4])', '(3+4i)*(1-2i)', 'par(1000, 2200)', 'lim(sin(x)/x, x, 0)', 'f(x) = x^2 + 1', '12 inch to cm'];

function extras(r){
  const x = [];
  if (typeof r === 'number' && isFinite(r)){
    const e = fmt.eng(r), f = fmt.frac(r), s = fmt.sym(r);
    if (s) x.push(['', s]);
    if (f) x.push(['', f]);
    if (e && e !== fmt.num(r)) x.push(['ENG', e]);
  } else if (r && r.isComplex && r.im !== 0){
    const deg = Math.atan2(r.im, r.re) * 180 / Math.PI;
    x.push(['polar', `${fmt.num(Math.hypot(r.re, r.im))} ∠ ${fmt.num(Math.round(deg * 1e6) / 1e6)}°`]);
  }
  return x;
}
// nerdamer and the handwriting engine know only the natural log
const nat = q => EC.dev.prepExpr(EC.prep(q)).replace(/\blog10\(/g, '(1/log(10))*log(');
// ---------- what went wrong, in plain words ----------
const DIM = {MASS: 'mass', LENGTH: 'length', TIME: 'time', CURRENT: 'current', TEMPERATURE: 'temperature', VOLTAGE: 'voltage', ELECTRIC_RESISTANCE: 'resistance', ELECTRIC_CAPACITANCE: 'capacitance', ELECTRIC_INDUCTANCE: 'inductance', ELECTRIC_CHARGE: 'charge', POWER: 'power', ENERGY: 'energy', FORCE: 'force', PRESSURE: 'pressure', FREQUENCY: 'frequency', SURFACE: 'area', VOLUME: 'volume', ANGLE: 'angle'};
const kind = s => { try { const u = EC.R.unit(s.trim().replace(/^[-\d.e+]*\s*/, '1 ')); const b = u.units.length === 1 && u.units[0].power === 1 && u.units[0].unit.base; return b && DIM[b.key] || null; } catch (e){ return null; } };
function plain(e, q = ''){
  const m = e.message, p = EC.prep(q); let k;
  { let d = 0, c = -1; for (let i = 0; i < p.length; i++){ if ('([{'.includes(p[i])) d++; else if (')]}'.includes(p[i])) d--; else if (p[i] === ',' && d <= 0){ c = i; break; } } const w = c > 0 && /([\d.]+)((?:,\d+)+)/.exec(p); if (w) return `The comma separates values, as in par(100, 220). Write decimals with a point: ${w[1]}.${w[2].slice(1).replace(/,/g, '')}${/^(,\d{3})+$/.test(w[2]) ? `, and thousands without a mark: ${(w[1] + w[2]).replace(/,/g, '')}` : ''}.`; }
  if (/\bto\s+[CFK]\s*$/.test(p) && /[\d.]\s*[CFK]\s+to\b/.test(p)) return 'C is the coulomb here and F the farad. For temperature write 100 °C to °F, or 100 degC to degF.';
  if ((k = /^Units do not match \('(.+)' != '(.+)'\)/.exec(m))){ const a = kind(k[1]), b = kind(k[2]); return `Units do not match: ${k[2]}${b ? ` is a ${b}` : ''}, and it cannot be written in ${k[1]}${a ? `, a unit of ${a}` : ''}.`; }
  if (/^Units do not match/.test(m)) return 'Units do not match: only quantities of the same kind can be added, subtracted or compared (length with length, volts with volts).';
  if (/argument in function (add|subtract|compare|larger|smaller|equal)\w* .*(Unit.*number|number.*Unit)/i.test(m)) return 'One part has a unit and the other is a plain number. Give both a unit, for example 5 m + 2 m.';
  if (/Unit in function \w+ is no angle/.test(m)) return 'Trigonometric functions need an angle or a plain number, not a length or another unit.';
  if (/^Unexpected end of expression/.test(m)) return 'The expression is not finished. A number or a closing bracket is missing at the end.';
  if ((k = /^Too few arguments in function (\w+)/.exec(m))) return `${k[1]}() needs a value inside the brackets, for example ${k[1]}(4).`;
  if ((k = /^Too many arguments in function (\w+)/.exec(m))) return `${k[1]}() has more values than it takes. Check what goes inside the brackets.`;
  if (/^Value expected/.test(m)) return 'Two operators follow each other, or a number is missing between them.';
  if (/^Parenthesis \) expected/.test(m)) return 'A closing bracket ) is missing.';
  if ((k = /^Undefined (symbol|function) (\w+)/.exec(m))) return `“${k[2]}” is not defined. ${k[1] === 'function' ? `Define it first, for example ${k[2]}(x) = x^2.` : new RegExp(`(?:[\\d.]\\s*|\\bto\\s+|/\\s*)${k[2]}\\b`).test(p) && /\bto\b/.test(p) ? 'It is not a unit this calculator knows. The units it has are listed in Tools → Unit converter.' : `Give it a value first (${k[2]} = 5), or check the spelling of the unit.`}`;
  if ((k = /^Dimension mismatch.*columns \((\d+)\).*\((\d+)\)/.exec(m))) return `These matrices cannot be multiplied: the first has ${k[1]} columns and the second has ${k[2]} rows. The two must be equal.`;
  if (/determinant is zero/.test(m)) return 'This matrix has no inverse, because its determinant is zero.';
  return m.replace(/\(expected:[^)]*\)/, '').replace(/\(char \d+\)/, '').trim(); }
// ---------- variables the person defined, and the functions this calculator adds ----------
const FN = [['par(a, b)', 'two resistors in parallel'], ['db(x)', 'ratio in decibels, 20·log₁₀ x'], ['deriv(f, x)', 'derivative'], ['integ(f, x)', 'antiderivative; with a and b, the definite integral'], ['riemann(f, x, a, b, n)', 'Riemann sum: add left, right or midpoint'], ['trapz(f, x, a, b, n)', 'trapezoid rule'], ['simpson(f, x, a, b, n)', 'Simpson’s rule'], ['solve(f = 0, x)', 'roots of an equation'], ['lim(f, x, a)', 'limit; a can be inf, -inf, 0+ or 0-'], ['rank(A)', 'rank of a matrix'], ['rref(A)', 'reduced row echelon form']];
function vars(){ const L = [...EC.scope].filter(([k]) => /^\w+$/.test(k)); $('#cvn').textContent = L.length ? `(${L.length})` : '';
  $('#cvl').innerHTML = `${L.length ? L.map(([k, x]) => `<span class="cvr"><button class="btn sm" data-ins="${esc(k)}${typeof x === 'function' ? '(' : ''}" title="Insert ${esc(k)}">${esc(typeof x === 'function' ? (x.syntax || k) : `${k} = ${String(fmt.any(x)).slice(0, 40)}`)}</button><button class="nb nx" data-vd="${esc(k)}" aria-label="Remove ${esc(k)}">✕</button></span>`).join('') : '<p class="hint">Type <b>R = 4.7</b> or <b>f(x) = x^2</b> to keep a value or a function here.</p>'}<div class="cvf">${FN.map(([f, t]) => `<button class="btn sm" data-ins="${esc(f.replace(/\(.*/, '('))}"><b>${esc(f)}</b> ${esc(t)}</button>`).join('')}</div>
<div class="cvf">${LINKS.map(([t, app, tab]) => `<button class="btn sm" data-go="${app}"${tab ? ` data-tab="${esc(tab)}"` : ''}>${esc(t)} →</button>`).join('')}</div>`; }
// the screens where each kind of working is printed, so nothing has to be hunted for
const LINKS = [['Integral and sum steps', 'solve', '#v-solve .tabs [data-tab=calc]'], ['Differential equations, double integrals', 'calculus', '#cutabs [data-t=ode]'], ['Matrices, Gauss–Jordan, Cramer, vectors', 'linalg', '#latabs [data-t=sys]'], ['Materials', 'materials', ''], ['AC and impedance', 'ecalc', '#ectabs [data-t=ac]']];
const goTab = el => { const app = el.dataset.go; if (el.dataset.lim){ const [F, a, sd] = JSON.parse(el.dataset.lim); EC.sheets.calculus.solveWith('lim', 'lim', {F, a, side: sd > 0 ? 'the right (+)' : sd < 0 ? 'the left (−)' : 'both sides'}); EC.go('calculus'); EC.kb.hide(); return; } EC.go(app); const sel = el.dataset.tab; if (sel){ const b = document.querySelector(sel); if (b) b.click(); }
  // an integral from the history opens with its own working, not the last one worked out there
  const f = el.dataset.f, box = f && document.getElementById('sif'); if (box){ box.value = f; document.getElementById('sigo').click(); box.closest('.card').scrollIntoView({block: 'start'}); }
  const g = el.dataset.df, fb = g && document.getElementById('sf'); if (fb){ fb.value = g; document.getElementById('sgo').click(); const s = document.getElementById('sdst'); if (s) s.scrollIntoView({block: 'start'}); }
  EC.kb.hide(); };
$('#cvars').addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g){ goTab(g); return; } const a = e.target.closest('[data-ins]'), d = e.target.closest('[data-vd]'); if (a){ const s = inp.selectionStart ?? inp.value.length; inp.value = inp.value.slice(0, s) + a.dataset.ins + inp.value.slice(s); inp.focus(); inp.setSelectionRange(s + a.dataset.ins.length, s + a.dataset.ins.length); inp.dispatchEvent(new Event('input')); } else if (d){ const k = d.dataset.vd, old = EC.scope.get(k); EC.scope.delete(k); vars(); EC.toast(k + ' removed', 'Undo', () => { EC.scope.set(k, old); vars(); }); } });
$('#cvars').addEventListener('toggle', vars);
function render(){
  if (!H.length){
    hist.innerHTML = `<div class="empty">${EX.map(e => `<code data-ex="${esc(e)}" role="button" tabindex="0">${esc(e)}</code>`).join('')}</div>`;
    return;
  }
  hist.innerHTML = `<div class="hbar"><span>${H.length} in the history</span><button class="btn sm" data-hclr>Clear history</button></div>` + H.map((h, i) => `<div class="h ${h.err ? 'e' : ''}"><button class="hx" data-hx="${i}" title="Remove this line" aria-label="Remove this line">✕</button><div class="q" data-q="${i}" role="button" tabindex="0" title="Edit this again">${esc(h.q)}</div><div class="a" data-a="${i}" role="button" tabindex="0" title="Insert this answer">${h.err ? esc(h.err) : (/^[a-z] = |^no |^true|^false|^every |^≈|[<>≤≥≠]/.test(h.a) ? '' : '= ') + esc(h.a)}</div>${h.x && h.x.length ? `<div class="x">${h.x.map(([k, val]) => k && k.go ? `<button class="btn sm" data-go="${k.go}" data-tab="${esc(k.tab || '')}"${k.f ? ` data-f="${esc(k.f)}"` : ''}${k.df ? ` data-df="${esc(k.df)}"` : ''}${k.lim ? ` data-lim="${esc(k.lim)}"` : ''} title="Open where this working is printed">${esc(k.label)} →</button>` : `<span>${k && k.note ? '' : k ? esc(k) + ' ' : /^[[({∅−]/.test(val) && /[)\]}∅nπ°\d]$/.test(val) && /[<>≤≥≠]| = /.test(h.a) ? '' : '= '}<b>${esc(val)}</b></span>`).join('')}</div>` : ''}</div>`).join('');
  hist.scrollTop = hist.scrollHeight;
}
const WHY = (q, item) => { const w = EC.infinite(q); if (w.zero) return 'Division by zero: the answer grows without limit (∞).'; if (w.log) return `${w.log}(0) has no value: the logarithm goes to −∞ as its number goes to 0.`; EC.scope.delete('ans'); if (w.big){ item.a = '≈ ' + w.big; item.x = [[{note: 1}, 'larger than the calculator’s ordinary numbers (about 1.8 × 10^308), so it was worked out apart']]; return undefined; } return 'The answer is larger than the biggest number the calculator can hold (about 1.8 × 10^308).'; };
function run(){
  const q = EC.latin(inp.value.trim()); if (!q) return;
  let item;
  EC.lastIntegral = EC.lastLimit = null;
  try{
    const r = EC.evaluate(q);
    if (r !== undefined && typeof r !== 'function') EC.scope.set('ans', r);
    item = {q, a: fmt.any(r), x: extras(r)};
    // ∞ and NaN are not answers: say what produced them
    if (typeof r === 'number' && !isFinite(r)) item.err = Number.isNaN(r) ? 'Not a number: 0/0, or ∞ − ∞, has no value. Check for a division by zero.' : WHY(q, item);
    // a limit: ±∞ is an answer here, and the working is one tap away
    if (EC.lastLimit && /^\s*lim\s*\(.*\)\s*$/.test(q)){
      const g = EC.lastLimit, d = g.r; EC.lastLimit = null; item.x = item.x || [];
      if (d.k === 'inf'){ delete item.err; item.a = d.s > 0 ? '+∞' : '−∞'; item.x = [[{note: 1}, d.s > 0 ? 'grows without bound' : 'falls without bound']]; EC.scope.delete('ans'); }
      else if (g.say && !/^−?[\d.]+$/.test(g.say) && !fmt.frac(r) && !fmt.sym(r)) item.x.unshift(['exact', g.say]);
      if (d.only) item.x.push([{note: 1}, `the function has values only to the ${d.only} of this point`]);
      item.x.push([{go: 'calculus', tab: '', label: 'the steps', lim: JSON.stringify([g.f, g.a, g.sd])}, '']);
    }
    // an exact answer (a fraction, or √ and π) is the answer; the decimal goes under it
    // an antiderivative names the rule it used, and says it was checked
    if (EC.lastIntegral && /integ\s*\(/.test(q)){
      const g = EC.lastIntegral; EC.lastIntegral = null;
      const SHORT = [[/^By parts/, 'by parts'], [/^Substitution/, 'u-substitution'], [/^Power rule/, 'power rule'], [/^Partial fractions/, 'partial fractions'],
        [/^Standard integral/, 'standard form'], [/^Pull out the constant/, 'constant multiple'], [/^Rewrite the trigonometric/, 'trig identity'], [/^Product to sum/, 'product to sum'],
        [/^Divide first/, 'polynomial division'], [/^Exponential rule/, 'exponential'], [/^Logarithm rule/, 'logarithm'], [/^Square root rule/, 'square root'],
        [/^Split into terms/, 'term by term'], [/^Multiply out/, 'expand the brackets'], [/^Solve for I/, 'solve for I'], [/^The same integral/, 'the integral returns']];
      const rules = g.steps.map(t => t[0]).filter(t => !/^(The integral|Answer|Check)/.test(t)).map(t => (SHORT.find(([re]) => re.test(t)) || [, t])[1]).filter((t, i, A) => t !== A[i - 1]);
      item.x = (item.x || []).concat([['by', rules.join(' → ') || 'standard form'], ['check', 'd/dx = ' + g.integrand + ' ✓']], g.src ? [[{go: 'solve', tab: '#v-solve .tabs [data-tab=calc]', label: 'the steps', f: g.src}, '']] : []);
    }
    { const m = /^\s*deriv\s*\((.*),\s*x\s*\)\s*$/.exec(q) || /^\s*deriv\s*\(([^,]*)\)\s*$/.exec(q); if (m && typeof r === 'string') item.x.push([{go: 'solve', tab: '#v-solve .tabs [data-tab=calc]', label: 'the steps', df: m[1]}, '']); }
    if (EC.angle === 'deg' && /\b(deriv|integ|lim|riemann|trapz|simpson)\s*\(/.test(q) && /\b(a?(sin|cos|tan)|sec|csc|cot)\s*\(/.test(q)) item.x.push([{note: 1}, 'x is in radians here: calculus uses radians, also in DEG']);
    if (typeof r === 'string' && /^\s*integ\s*\(/.test(q) && /\)\s*$/.test(q)) item.a += ' + C';
    if (typeof r === 'number' && isFinite(r)){
      const ex = fmt.sym(r) || fmt.frac(r);
      if (ex && ex.includes('/')){ item.v = fmt.num(r); item.a = ex; item.x = [['≈', fmt.num(r)]].concat(item.x.filter(([k, val]) => val !== ex && !(k === '' && val.includes('/')))); }
    }
  }catch(e){
    item = {q, err: plain(e, q)};
    // an inequality in one unknown typed straight in: x^2 - 4 < 5
    if (EC.ineq.is(q) && /Undefined symbol|[≤≥≠]/.test(e.message + q)) try { const r = EC.ineq.solve(relText(q), EC.ineq.opts()); item = r.none ? {q, a: 'no solution', x: [[{note: 1}, EC.NOWAY]]} : {q, a: r.text, x: r.full || !r.v ? [] : [['', r.interval]]}; } catch (e2){ item.err = e2.message; }
    // an equation in one unknown typed straight in ("2x + 1 = 7"): solve it instead of failing
    const m = !EC.ineq.is(q) && /Undefined symbol ([a-z])\b/.exec(e.message);
    if (m && /[^=<>!]=[^=]/.test(q) && EC.reco){ // exact answers from nerdamer (any single unknown)
      try { const P = q.split('='), g = EC.ineq.general(nat(P[0]), nat(P[1]), m[1], EC.ineq.opts()); // only trigonometric functions of the unknown: the general solution
        if (g) item = g.none ? {q, a: 'no real solution', x: [[{note: 1}, EC.NOWAY]]} : g.all ? {q, a: `true for every ${m[1]}`, x: []} : {q, a: g.fam.map(z => `${m[1]} = ${z.t}`).join(',  '), x: [[{note: 1}, 'n = 0, ±1, ±2, …']]}; } catch (e2) {}
      if (item.err) try { const r = EC.reco.work(nat(q)); if (r && r.kind === 'equation' && r.write && r.write.length) item = {q, a: r.write.join(',  ').replace(/\blog\(/g, 'ln('), x: []}; else if (r && r.kind === 'equation' && r.complex && r.complex.length) item = {q, a: `no real solution (${r.complex.map(c => `${r.v} = ${c}`).join(', ')})`, x: []}; } catch (e2) {}
    }
    if (item.err && m && /[^=<>!]=[^=]/.test(q) && EC.ink){
      try { const r = EC.ink.solveEq(nat(q).replace(/\s+/g, '')); if (r.ans && r.ans.length) item = {q, a: r.ans.map(x => `${r.v} = ${EC.ink.frac(x)}`).join(',  '), x: []}; else if (r.complex) item = {q, a: `no real solution (${r.v} = ${EC.ink.fmt(r.complex[0])} ± ${EC.ink.fmt(r.complex[1])}i)`, x: []}; } catch (e2) {}
    }
  }
  push(item);
}
const relText = q => q.split(/(<=|>=|<|>|≤|≥|≠|!=|\bor\b|\band\b|[;,](?![^()]*\)))/i).map((s, i) => i % 2 || !s.trim() ? ` ${s} ` : nat(s)).join('');
function push(item){
  H.push(item); if (H.length > 120) H = H.slice(-120);
  EC.store.set('hist', H); render(); vars();
  inp.value = ''; prev.textContent = '';
}
let pt;
inp.addEventListener('input', () => {
  clearTimeout(pt);
  pt = setTimeout(() => {
    const q = inp.value.trim();
    if (!q || /^\s*[A-Za-z_]\w*\s*(\([^()]*\))?\s*=(?!=)/.test(q)){ prev.textContent = ''; return; }
    try{ const r = EC.evaluate(q); if (typeof r === 'number' && !isFinite(r)){ prev.textContent = ''; return; } const ex = typeof r === 'number' && isFinite(r) ? fmt.sym(r) || fmt.frac(r) : null; prev.textContent = r === undefined || typeof r === 'function' ? '' : ex && ex.includes('/') ? `= ${ex}   ≈ ${fmt.num(r)}` : '= ' + fmt.any(r); }catch(e){ prev.textContent = ''; }
  }, 160);
});
inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); run(); } });
inp.addEventListener('kbenter', run);
$('#cgo').addEventListener('click', run);
hist.addEventListener('click', e => {
  if (e.target.closest('[data-hclr]')){ clearHist(); return; }
  const one = e.target.closest('[data-hx]'); if (one){ const i = +one.dataset.hx, [h] = H.splice(i, 1); EC.store.set('hist', H); render(); EC.toast('Line removed', 'Undo', () => { H.splice(i, 0, h); EC.store.set('hist', H); render(); }); return; }
  const g = e.target.closest('[data-go]'); if (g){ goTab(g); return; }
  const ex = e.target.closest('[data-ex]'), q = e.target.closest('[data-q]'), a = e.target.closest('[data-a]');
  if (ex){ inp.value = ex.dataset.ex; inp.dispatchEvent(new Event('input')); inp.focus(); }
  else if (q){ inp.value = H[+q.dataset.q].q; inp.dispatchEvent(new Event('input')); inp.focus(); }
  else if (a && !H[+a.dataset.a].err){ const s = inp.selectionStart ?? inp.value.length; const t = '(' + (H[+a.dataset.a].v || H[+a.dataset.a].a).replace(/−/g, '-') + ')'; inp.value = inp.value.slice(0, s) + t + inp.value.slice(s); inp.focus(); }
});
hist.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')){ e.preventDefault(); e.target.click(); } });
EC.kb.build($('#ckb'), {target: () => inp});
const clearHist = () => { const old = H; if (!old.length) return; H = []; EC.store.set('hist', H); render(); EC.toast('History cleared', 'Undo', () => { H = old.concat(H); EC.store.set('hist', H); render(); }); };
EC.calc = {
  insert(t){ inp.value += t; inp.dispatchEvent(new Event('input')); },
  clear(){ H = []; EC.store.set('hist', H); render(); }
};
render(); vars();
})();
