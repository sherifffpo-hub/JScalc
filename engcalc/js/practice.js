/* Practice: a question with new numbers from any calculator, matrix problem or circuit; the answer is marked,
   the worked steps open after a wrong answer or on request, and a score is kept for every topic on this device. */
(function(){
'use strict';
const {$, esc} = EC, G = EC.practgen, SH = EC.sheets, sub = EC.sheet.sub, root = $('#v-practice');
const NAMES = {elec: 'Circuits', ecalc: 'Electrical', mech: 'Machine design', materials: 'Materials', mecha: 'Mechatronics', linalg: 'Linear algebra', calculus: 'Calculus'}, KEYS = Object.keys(NAMES);
let st = EC.store.get('practice', null); if (!st || typeof st !== 'object') st = {}; st = Object.assign({app: 'elec', top: '', item: '', score: {}, seed: 0}, st);
let q = null, it = null, state = 'ask'; // ask → right | wrong | shown
const save = () => EC.store.set('practice', st), topics = a => a === 'elec' ? [['circ', 'Circuits']] : Object.entries(SH[a].P).map(([k, t]) => [k, t.name]);
const items = (a, t) => a === 'elec' ? Object.entries(G.CIRC).map(([k, c]) => ({id: k, name: c[0]})) : SH[a].P[t] ? SH[a].P[t].items.filter(i => (!i.ask || i.ask.length) && !['classes', 'hb', 'pin'].includes(i.id)) : [];
root.innerHTML = `<div class="tabs" id="prtabs" role="tablist">${KEYS.map(k => `<button role="tab" data-t="${k}">${NAMES[k]}</button>`).join('')}</div>
<div class="scroll paper prw"><div class="seg prmode" role="group" aria-label="Kind of practice"><button class="btn sm" data-pm="one" aria-pressed="true">One question</button><button class="btn sm" data-pm="exam" aria-pressed="false">Exam</button></div><div id="prex" hidden></div><div class="prsel"><label class="field">Topic<select class="inp" id="prtop"></select></label><label class="field">Problem<select class="inp" id="pritem"></select></label></div>
<div id="prq"></div><div id="prsc"></div></div>`;
const given = (it, q) => it.fields.filter(([k]) => q.v[k] != null && q.v[k] !== '' && q.v[k] !== false).map(([k, l, u, ty]) => { const x = q.v[k], lab = sub(l.replace(/\s*\((optional|empty[^)]*|or empty|or leave empty)\)/gi, '').replace(/^(or|and) /, '')); if (ty && /^m[arv]?$/.test(ty)) return `<div class="prg wide"><span>${lab}</span>${mx(x, ty === 'ma')}</div>`; const v = ty === 'e' ? EC.esolve.unit(x, u) : EC.sheet.showVal(ty, x) + (u && typeof x !== 'string' ? ' ' + u : ''); return `<div class="prg${String(v).length > 26 ? ' wide' : ''}"><span>${lab}</span><b>${esc(v)}</b></div>`; }).join('');
const mx = (M, aug) => `<span class="mx"><table>${M.map(r => `<tr>${[].concat(r).map((x, j) => `<td${aug && j === r.length - 1 ? ' class="bar"' : ''}>${esc(String(x).replace(/-/g, '−'))}</td>`).join('')}</tr>`).join('')}</table></span>`;
const right = () => { const a = q.ans; return typeof a === 'boolean' ? (a ? 'yes' : 'no') : typeof a === 'number' ? EC.sheet.fmt(a, q.ask) : esc(a); };
const vals = () => given(it, q);
function fresh(seed){
  state = 'ask'; q = null; st.seed = seed || Math.floor(Math.random() * 2 ** 31); let L = topics(st.app); if (st.top !== '*' && !L.some(t => t[0] === st.top)) st.top = '*';
  const r = G.rng(st.seed), all = st.top === '*' ? L.flatMap(([k]) => items(st.app, k).map(i => [k, i])) : items(st.app, st.top).map(i => [st.top, i]), pool = all.filter(([, i]) => i.id === st.item), from = pool.length ? pool : (st.item = '*', all);
  for (let n = 0; n < 12 && !q; n++){ const [t, i] = from[Math.floor(r() * from.length)], s = Math.floor(r() * 2 ** 31); it = i; it.top = t; q = st.app === 'elec' ? G.circuit(i.id, EC.elec.example, s) : G.question(i, s, EC.mechcalc); }
  save(); draw(); }
function pickers(){
  root.querySelectorAll('#prtabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === st.app)); const b = $('#prtabs [aria-selected=true]'), h = $('#prtabs'); if (h.scrollWidth > h.clientWidth) h.scrollLeft = b.offsetLeft - h.offsetLeft - (h.clientWidth - b.offsetWidth) / 2;
  const o = (L, v) => [['*', 'Any'], ...L].map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n.replace(/_(\w)/g, '$1'))}</option>`).join(''); $('#prtop').innerHTML = o(topics(st.app), st.top); $('#pritem').innerHTML = o((st.top === '*' ? topics(st.app).flatMap(([k]) => items(st.app, k)) : items(st.app, st.top)).map(i => [i.id, i.name]), st.item); }
function draw(){
  pickers(); score(); if (!q){ $('#prq').innerHTML = '<p class="hint">No question can be made for this problem. Choose another one.</p>'; return; }
  const a = q.ans, bool = typeof a === 'boolean', opts = it.opts && it.opts[q.ask[0]], li = typeof a === 'string' && !opts, circ = st.app === 'elec', rows = li && a.includes(';');
  const ask = circ ? `Find ${q.txt}.` : bool ? `${sub(q.ask[1])}?` : `Find: <b>${sub(q.ask[1])}</b>`;
  $('#prq').innerHTML = `<div class="card prc"><p class="mut">${esc(NAMES[st.app])} · ${sub(it.name)}</p>${circ ? `<div class="prpic">${EC.elec.picture(q.c)}</div>` : `<div class="prgs">${vals()}</div>`}<h3 class="pra">${ask}</h3>
<form id="prf" autocomplete="off">${bool || opts ? `<div class="row" role="group" aria-label="Answer">${(opts || ['yes', 'no']).map(x => `<button class="btn" type="button" data-an="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>` : `<div class="prin"><input class="inp" id="prans" inputmode="text" autocapitalize="off" spellcheck="false" aria-label="Your answer" placeholder="${li ? (rows ? '1, 2; 3, 4' : 'numbers with commas') : 'your answer'}">${q.ask[2] ? `<span class="u">${q.ask[2]}</span>` : ''}<button class="btn pri">Check</button></div>`}</form>
<p class="hint">${bool || opts ? '' : li ? (/\d/.test(a) ? 'Fractions such as 3/5 are fine. Separate rows with a semicolon.' : 'Type the letters.') : `Within 2 % counts as right.${q.ask[3] === 'e' ? ' Prefixes such as 4.7k or 20m work.' : ''}`}</p>
<div id="prfb" role="status" aria-live="polite"></div><div class="row"><button class="btn" id="prshow">Show the steps</button><button class="btn" id="prnew">New question</button><button class="btn" id="propen">Open in ${NAMES[st.app]}</button></div></div><div id="prst"></div>`; }
function count(ok){ const k = st.app + '/' + it.id, s = st.score[k] = st.score[k] || {ok: 0, n: 0}; s.n++; if (ok) s.ok++; st.run = ok ? (st.run || 0) + 1 : 0; st.best = Math.max(st.best || 0, st.run); save(); score(); }
function steps(){
  const h = $('#prst'); if (h.innerHTML) return; let html, svg = '';
  if (st.app === 'elec'){ const o = q.method === 'transient' ? null : EC.esolve[q.method](q.N, {}); html = o ? o.html : tran(); } else { html = SH[st.app].stepsHTML(q.r); svg = q.r.svg || ''; }
  h.innerHTML = `<div class="card"><h3>Worked steps</h3><p>Answer: <b class="pran">${right()}</b></p>${svg}<div class="eout">${html}</div></div>`; EC.share.bar(h.firstChild, () => [h.querySelector('.pran'), h.querySelector('.eout')], () => 'Practice: ' + it.name); }
function tran(g = q){ const P = g.c.parts, X = EC.esolve, u = X.unit, s = P.find(p => p.t === 'C' || p.t === 'L'), R = X.parseVal(P.find(p => p.t === 'R').val), V = X.parseVal(P.find(p => p.t === 'V').val), z = X.parseVal(s.val), c = s.t === 'C', e = t => `<div class="eq">${t}</div>`, tau = c ? R * z : z / R, F = c ? V : V / R;
  return `<div class="st"><h4>Time constant</h4>${e(`τ = ${c ? 'R·C' : 'L/R'} = ${c ? `${u(R, 'Ω')} × ${u(z, 'F')}` : `${u(z, 'H')} / ${u(R, 'Ω')}`} = <b>${u(tau, 's')}</b>`)}</div><div class="st"><h4>Final value</h4>${e(c ? `The capacitor is open: v(∞) = <b>${u(F, 'V')}</b>` : `The inductor is a short: i(∞) = V/R = <b>${u(F, 'A')}</b>`)}</div><div class="st"><h4>Response from zero</h4>${e(`${c ? 'v' : 'i'}(t) = ${u(F, c ? 'V' : 'A')} · (1 − e<sup>−t/τ</sup>)`)}</div><div class="st"><h4>Energy after a long time</h4>${e(`w = ½${c ? 'C·v²' : 'L·i²'} = <b>${u(.5 * z * F * F, 'J')}</b>`)}</div>`; }
function answer(txt){
  if (!q || state === 'right') return; const m = G.mark(q, txt, it), fb = $('#prfb'); if (m.ok == null){ fb.className = 'prno'; fb.textContent = m.msg; return; }
  if (state === 'ask') count(m.ok); fb.className = m.ok ? 'pryes' : 'prno';
  if (m.ok){ state = 'right'; fb.innerHTML = `<b>${st.app === 'mech' ? 'BRAVO JOJOO!!' : 'Correct.'}</b> ${st.run > 2 ? st.run + ' in a row. ' : ''}`; const n = $('#prnew'); n.classList.add('pri'); n.focus(); if (st.app === 'mech') EC.bravo(); else EC.fx && EC.fx.sound && EC.fx.sound('ok'); }
  else { if (state === 'ask') state = 'wrong'; fb.innerHTML = `<b>Not right.</b> ${esc(m.msg || '')} Try again, or open the steps.`; } }
function score(){
  const by = KEYS.map(a => { const L = Object.entries(st.score).filter(([k]) => k.startsWith(a + '/')), n = L.reduce((s, x) => s + x[1].n, 0), ok = L.reduce((s, x) => s + x[1].ok, 0); return {a, n, ok, L}; }).filter(x => x.n), nm = (a, id) => a === 'elec' ? (G.CIRC[id] || [id])[0] : (Object.values(SH[a].P).flatMap(t => t.items).find(i => i.id === id) || {name: id}).name;
  $('#prsc').innerHTML = by.length ? `<div class="card"><h3>Your score</h3><p class="mut">First tries only. Best run: ${st.best || 0} in a row.</p><div class="scroll tw"><table class="t rt"><thead><tr><th>Topic</th><th>Right</th><th>Score</th></tr></thead><tbody>${by.map(x => `<tr><td><b>${NAMES[x.a]}</b></td><td>${x.ok} / ${x.n}</td><td><b>${Math.round(100 * x.ok / x.n)} %</b></td></tr>${x.L.map(([k, s]) => `<tr><td>${sub(esc(nm(x.a, k.split('/')[1])))}</td><td>${s.ok} / ${s.n}</td><td>${Math.round(100 * s.ok / s.n)} %</td></tr>`).join('')}`).join('')}</tbody></table></div><button class="btn sm" id="prclr">Clear the score</button></div>` : ''; }
root.addEventListener('submit', e => { e.preventDefault(); answer($('#prans').value); });
root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t){ st.app = b.dataset.t; st.top = st.item = '*'; fresh(); } else if (b.dataset.an) answer(b.dataset.an);
  else if (b.id === 'prnew'){ fresh(); const a = $('#prans'); a && !matchMedia('(pointer:coarse)').matches && a.focus(); }
  else if (b.id === 'prshow'){ if (state === 'ask'){ count(false); state = 'shown'; $('#prfb').className = 'prno'; $('#prfb').textContent = 'Counted as not solved. Try the next one yourself.'; } steps(); $('#prst').scrollIntoView({block: 'nearest', behavior: 'smooth'}); }
  else if (b.id === 'propen'){ if (state === 'ask'){ count(false); state = 'shown'; } if (st.app === 'elec') EC.elec.open(q.c, q.method); else { SH[st.app].solveWith(it.top, it.id, {...q.v}); EC.go(st.app); } }
  else if (b.id === 'prclr'){ const old = [st.score, st.best, st.run]; st.score = {}; st.best = st.run = 0; save(); score(); EC.toast('Score cleared', 'Undo', () => { [st.score, st.best, st.run] = old; save(); score(); }); } });
root.addEventListener('change', e => { if (e.target.id === 'prtop'){ st.top = e.target.value; st.item = '*'; fresh(); } else if (e.target.id === 'pritem'){ st.item = e.target.value; fresh(); } });
EC.practice = {show: () => { if (!q) fresh(); else draw0(); }, start: (a, t, i) => { st.app = a; st.top = t; st.item = i; fresh(); EC.go('practice'); if (st.item !== i) EC.toast('This problem has no single number to ask for, so here is another one.'); }, get q(){ return q; }, get item(){ return it; }, fresh, answer, given, circSteps: g => { const o = g.method === 'transient' ? null : EC.esolve[g.method](g.N, {}); return o ? o.html : tran(g); }};
// ---------- exam over any of the subjects ----------
let exam = null; const mode = m => { const x = m === 'exam', h = $('#prex'); root.classList.toggle('exam', x); h.hidden = !x; root.querySelectorAll('[data-pm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pm === m));
  if (x && !exam) exam = EC.exam(h, {key: 'all', by: 'app', groups: () => KEYS.map(a => ({id: a, name: NAMES[a], part: a === 'elec' ? {app: a, tops: ['circ'], gen: r => { const K = Object.keys(G.CIRC), k = K[Math.floor(r() * K.length)], g = G.circuit(k, EC.elec.example, Math.floor(r() * 2 ** 31)); return g && {kind: 'circ', it: {id: k, name: G.CIRC[k][0]}, g}; }} : {app: a, tops: Object.keys(SH[a].P), P: SH[a].P, engine: EC.mechcalc}})), study: a => { mode('one'); st.app = a; st.top = st.item = '*'; fresh(); }}); };
root.addEventListener('click', e => { const b = e.target.closest('[data-pm]'); if (b) mode(b.dataset.pm); });
const draw0 = () => { pickers(); score(); };
})();
