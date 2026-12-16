/* Calc app: expression engine with history, units, complex, matrices, calculus. */
(function(){
'use strict';
const {$, esc, fmt} = EC;
const v = $('#v-calc');
v.innerHTML = `<div id="hist" class="scroll"></div>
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
function render(){
  if (!H.length){
    hist.innerHTML = `<div class="empty">${EX.map(e => `<code data-ex="${esc(e)}" role="button" tabindex="0">${esc(e)}</code>`).join('')}</div>`;
    return;
  }
  hist.innerHTML = H.map((h, i) => `<div class="h ${h.err ? 'e' : ''}"><div class="q" data-q="${i}" role="button" tabindex="0" title="Edit this again">${esc(h.q)}</div><div class="a" data-a="${i}" role="button" tabindex="0" title="Insert this answer">${h.err ? esc(h.err) : (/^[a-z] = |^no real/.test(h.a) ? '' : '= ') + esc(h.a)}</div>${h.x && h.x.length ? `<div class="x">${h.x.map(([k, val]) => `<span>${k ? esc(k) + ' ' : '= '}<b>${esc(val)}</b></span>`).join('')}</div>` : ''}</div>`).join('');
  hist.scrollTop = hist.scrollHeight;
}
function run(){
  const q = inp.value.trim(); if (!q) return;
  let item;
  try{
    const r = EC.evaluate(q);
    if (r !== undefined && typeof r !== 'function') EC.scope.set('ans', r);
    item = {q, a: fmt.any(r), x: extras(r)};
    // an exact answer (a fraction, or √ and π) is the answer; the decimal goes under it
    if (typeof r === 'number' && isFinite(r)){
      const ex = fmt.sym(r) || fmt.frac(r);
      if (ex && ex.includes('/')){ item.v = fmt.num(r); item.a = ex; item.x = [['≈', fmt.num(r)]].concat(item.x.filter(([k, val]) => val !== ex && !(k === '' && val.includes('/')))); }
    }
  }catch(e){
    item = {q, err: e.message.replace(/\(char \d+\)/, '')};
    // an equation in one unknown typed straight in ("2x + 1 = 7"): solve it instead of failing
    const m = /Undefined symbol ([a-z])\b/.exec(e.message);
    if (m && /[^=<>!]=[^=]/.test(q) && EC.reco){ // exact answers from nerdamer (any single unknown)
      try { const r = EC.reco.work(EC.prep(q)); if (r && r.kind === 'equation' && r.write && r.write.length) item = {q, a: r.write.join(',  '), x: []}; else if (r && r.kind === 'equation' && r.complex && r.complex.length) item = {q, a: `no real solution (${r.complex.map(c => `${r.v} = ${c}`).join(', ')})`, x: []}; } catch (e2) {}
    }
    if (item.err && m && /[^=<>!]=[^=]/.test(q) && EC.ink){
      try { const r = EC.ink.solveEq(EC.prep(q).replace(/\s+/g, '')); if (r.ans && r.ans.length) item = {q, a: r.ans.map(x => `${r.v} = ${EC.ink.frac(x)}`).join(',  '), x: []}; else if (r.complex) item = {q, a: `no real solution (${r.v} = ${EC.ink.fmt(r.complex[0])} ± ${EC.ink.fmt(r.complex[1])}i)`, x: []}; } catch (e2) {}
    }
  }
  H.push(item); if (H.length > 120) H = H.slice(-120);
  EC.store.set('hist', H); render();
  inp.value = ''; prev.textContent = '';
}
let pt;
inp.addEventListener('input', () => {
  clearTimeout(pt);
  pt = setTimeout(() => {
    const q = inp.value.trim();
    if (!q || /^\s*[A-Za-z_]\w*\s*(\([^()]*\))?\s*=(?!=)/.test(q)){ prev.textContent = ''; return; }
    try{ const r = EC.evaluate(q); const ex = typeof r === 'number' && isFinite(r) ? fmt.sym(r) || fmt.frac(r) : null; prev.textContent = r === undefined || typeof r === 'function' ? '' : ex && ex.includes('/') ? `= ${ex}   ≈ ${fmt.num(r)}` : '= ' + fmt.any(r); }catch(e){ prev.textContent = ''; }
  }, 160);
});
inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); run(); } });
inp.addEventListener('kbenter', run);
$('#cgo').addEventListener('click', run);
hist.addEventListener('click', e => {
  const ex = e.target.closest('[data-ex]'), q = e.target.closest('[data-q]'), a = e.target.closest('[data-a]');
  if (ex){ inp.value = ex.dataset.ex; inp.dispatchEvent(new Event('input')); inp.focus(); }
  else if (q){ inp.value = H[+q.dataset.q].q; inp.dispatchEvent(new Event('input')); inp.focus(); }
  else if (a && !H[+a.dataset.a].err){ const s = inp.selectionStart ?? inp.value.length; const t = '(' + (H[+a.dataset.a].v || H[+a.dataset.a].a).replace(/−/g, '-') + ')'; inp.value = inp.value.slice(0, s) + t + inp.value.slice(s); inp.focus(); }
});
hist.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')){ e.preventDefault(); e.target.click(); } });
EC.kb.build($('#ckb'), {target: () => inp});
EC.calc = {
  insert(t){ inp.value += t; inp.dispatchEvent(new Event('input')); },
  clear(){ H = []; EC.store.set('hist', H); render(); }
};
render();
})();
