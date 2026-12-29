/* The drawn side of Machine Design. Four views for every topic: Learn (a moving experiment, the idea, how to solve, usual
   mistakes), Types & symbols (all the drawings), Calculators, and Test me (quiz, flash cards, exam, progress).
   EC.mechui(api, host) is the sheet's `after` hook. Touch a symbol in the text, the drawing or an input box and the same symbol
   lights up in the other places. Content: js/mechfig.js, js/mechlab.js, js/mechstudy.js. */
(function(){
'use strict';
const {$, $$, esc} = EC, G = EC.mechfig, S = EC.sheet, L = EC.mechlab, ST = EC.mechstudy, still = matchMedia('(prefers-reduced-motion: reduce)');
const line = t => EC.frac.stepHTML(S.sub(t)), tmp = document.createElement('div'), stack = h => { const dot = /\/.*\.$/.test(h); tmp.innerHTML = `<span>${dot ? h.slice(0, -1) : h}</span>`; EC.frac.fracify(tmp); return tmp.innerHTML + (dot ? '.' : ''); }, txt = t => stack(S.sub(esc(t)));

/* ---------- moving drawings: one clock for all; a drawing is only made while it can be seen ---------- */
const live = new Set(); let raf = 0, lastT = 0;
const seen = new IntersectionObserver(es => { es.forEach(e => { if (e.target._mv){ e.target._mv.vis = e.isIntersecting; } }); wake(); }, {rootMargin: '40px'});
const wake = () => { if (!raf && [...live].some(m => m.vis && m.on)) { lastT = 0; raf = requestAnimationFrame(loop); } };
function loop(now){ raf = 0; if (document.hidden) return; if (lastT && now - lastT < 30){ raf = requestAnimationFrame(loop); return; } const dt = lastT ? Math.min(.1, (now - lastT) / 1000) : 0; lastT = now; let any = false;
  live.forEach(m => { if (!m.el.isConnected){ live.delete(m); seen.unobserve(m.el); return; } if (m.vis && m.on){ m.t += dt * m.sp; m.paint(); any = true; } }); if (any) raf = requestAnimationFrame(loop); }
document.addEventListener('visibilitychange', wake);
// el gets an <svg>; draw(t) returns the inside
function player(el, w, h, name, draw){ el.innerHTML = G.svg(w, h, '<g class="mvg"></g>', name); const g = el.querySelector('.mvg'), id = el.querySelector('pattern').id, m = {el, t: 0, sp: 1, on: !still.matches, vis: false, paint(){ g.innerHTML = draw(m.t).replace(/class="h"/g, `class="h" fill="url(#${id})"`).replace(/class="h2"/g, `class="h" fill="url(#${id}b)"`); }, play(v){ m.on = v; wake(); }}; el._mv = m; live.add(m); seen.observe(el); m.paint(); return m; }

const wakeAll = wake, playerOf = player;
EC.mechui = (api, host) => {
  const root = $('#v-mech'), wrap = root.querySelector('.mwrap'), mk = c => { const e = document.createElement('div'); e.className = c; e.hidden = true; return e; }, bar = document.createElement('div'), learn = mk('mgpage mlearn scroll paper'), page = mk('mgpage scroll paper'), test = mk('mgpage mtest scroll paper'), fig = document.createElement('div');
  bar.className = 'mgbar'; fig.id = 'mfigs';
  bar.innerHTML = '<div class="seg" role="group" aria-label="View"><button class="btn sm" data-mv="learn">Learn</button><button class="btn sm" data-mv="types">Types</button><button class="btn sm" data-mv="solve">Calculators</button><button class="btn sm" data-mv="test">Test me</button></div><span class="hint"></span>';
  wrap.before(bar); wrap.after(learn, page, test); host.after(fig);
  let me = EC.store.get('mechlearn', null); if (!me || typeof me !== 'object') me = {}; me = Object.assign({view: 'learn', lab: {}, val: {}, task: {}, done: {}, box: {}, mode: 'quiz', all: false, one: false, wr: {}}, me); const save = () => EC.store.set('mechlearn', me);
  let shown = '', shownL = '', key = '';
  const top = () => (root.querySelector('#mtabs [aria-selected=true]') || {dataset: {}}).dataset.t;
  const goTop = t => root.querySelector(`#mtabs [data-t="${t}"]`).click();
  const light = (box, s) => $$('.hot').forEach(e => e.classList.remove('hot')) || (s && box && s.split(' ').forEach(q => box.querySelectorAll(`[data-s="${CSS.escape(q)}"]`).forEach(e => e.classList.add('hot'))));
  const paint = () => { const t = top(), v = me.view; bar.querySelectorAll('[data-mv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mv === v)); wrap.hidden = v !== 'solve'; page.hidden = v !== 'types'; learn.hidden = v !== 'learn'; test.hidden = v !== 'test';
    bar.querySelector('.hint').textContent = v === 'types' ? 'Touch a symbol to see it on the drawing.' : '';
    if (v === 'types' && shown !== t){ page.innerHTML = G.guide(t) + EC.mechmore.tablesHTML(t); page.scrollTop = 0; shown = t; page.querySelectorAll('.mgc').forEach(moving); }
    if (v === 'learn'){ if (shownL !== t){ drawLearn(t); shownL = t; learn.scrollTop = 0; } else progress(); } if (v === 'test') drawTest(); wake(); };
  const view = v => { me.view = v; save(); paint(); };

  // ---------- Types: the small drawings that can move ----------
  function moving(c){ const k = c.dataset.f; if (!ST.ANIM[k]) return; const q = G.FIG[k], old = c.querySelector('.mgf'), box = document.createElement('div'), leg = q.leg.length > 0, b = document.createElement('button'); box.className = 'mvbox'; b.className = 'btn sm mvb'; b.type = 'button'; let m = null; const set = on => { if (on){ if (!m){ m = player(box, q.w, q.h, q.name, ST.ANIM[k]); old.after(box); } m.play(true); } else if (m) m.play(false); old.hidden = on; box.hidden = !on; b.textContent = on ? 'Stop' : 'Move it'; b.setAttribute('aria-pressed', on); }; old.after(b); b.addEventListener('click', () => set(!old.hidden)); set(!leg && !still.matches); }

  // ---------- Learn ----------
  const progressOf = t => { const T = (L.OF[t] || []).flatMap(k => L.LAB[k].tasks.map((_, i) => k + ':' + i)), Q = ST.ids(t), C = ST.cards(t); return {task: [T.filter(x => me.task[x]).length, T.length], quiz: [Q.filter(x => me.done[x] > 0).length, Q.length], card: [C.filter(c => me.box[c.id] >= 2).length, C.length], wr: [(EC.written.BANK[t] || []).filter(x => me.wr[x.id]).length, (EC.written.BANK[t] || []).length]}; };
  const pct = p => { const a = [p.task, p.quiz, p.card, p.wr].filter(x => x[1]); return Math.round(100 * a.reduce((s, x) => s + x[0] / x[1], 0) / a.length); };
  const progress = () => { const h = learn.querySelector('.mprog'); if (!h) return; const p = progressOf(top()), c = (n, x) => `<span>${n} <b>${x[0]} of ${x[1]}</b></span>`; h.innerHTML = `<span class="pbar"><i style="width:${pct(p)}%"></i></span>${c('Tasks', p.task)}${c('Written', p.wr)}${c('Quiz', p.quiz)}${c('Cards', p.card)}`; };
  function drawLearn(t){ const T = ST.TOPIC[t], K = L.OF[t] || []; let k = me.lab[t]; if (!K.includes(k)) k = K[0]; const n = api.P[t].items;
    learn.innerHTML = `<div class="mprog"></div>${K.length > 1 ? `<div class="seg labs" role="group" aria-label="Experiment">${K.map(x => `<button class="btn sm" data-lab="${x}" aria-pressed="${x === k}">${esc(L.LAB[x].name)}</button>`).join('')}</div>` : ''}<section class="card mlab" id="mlab"></section>
<div class="mcols"><section class="card"><h3>The idea</h3><ol class="midea">${T.idea.map(x => `<li>${txt(x)}</li>`).join('')}</ol></section><section class="card mtrap"><h3>Easy to get wrong</h3><ul>${T.trap.map(x => `<li>${txt(x)}</li>`).join('')}</ul></section></div>
<h3 class="mh">How to solve it</h3><div class="mhow">${T.how.map(([h, s, id], i) => `<details class="card" ${i ? '' : 'open'}><summary>${txt(h)}</summary><ol>${s.map(x => `<li>${txt(x)}</li>`).join('')}</ol>${id && n.some(q => q.id === id) ? `<button class="btn sm" data-ex="${id}">Open a worked example</button>` : ''}</details>`).join('')}</div>
<section class="mwr"></section>
<div class="row mnext"><button class="btn pri" data-mt="quiz">Test yourself</button><button class="btn" data-mt="cards">Flash cards</button><button class="btn" data-mt="types">All types and symbols</button></div>`; EC.writtenUI(learn.querySelector('.mwr'), EC.written.BANK[t] || [], {solved: i => me.wr[i], mark: i => { me.wr[i] = 1; save(); progress(); }, done: EC.bravo, cheer: 'BRAVO JOJOO!!'}); progress(); lab(k); }
  function lab(k){ const q = L.LAB[k], box = learn.querySelector('#mlab'), st0 = L.start(k), v = Object.assign({}, st0, me.val[k] || {}); q.ctl.forEach(c => { if (Array.isArray(c[2]) ? !c[2].includes(v[c[0]]) : typeof v[c[0]] !== 'number') v[c[0]] = st0[c[0]]; }); let r = q.calc(v), pend = 0;
    box.innerHTML = `<h3>${esc(q.name)}</h3><p class="mut">${txt(q.idea)}</p><div class="mlg"><div class="mlv"><div class="mstage"></div><div class="mctl"><button class="btn sm" data-l="play"></button><button class="btn sm" data-l="slow" aria-pressed="false">Slow</button><button class="btn sm" data-l="again">From the start</button><button class="btn sm" data-l="reset">Reset values</button></div></div>
<div class="mls">${q.ctl.map(c => Array.isArray(c[2]) ? `<div class="mch"><span>${txt(c[1])}</span><div class="chips" data-c="${c[0]}">${c[2].map(x => `<button class="btn sm" data-v="${esc(x)}" aria-pressed="${v[c[0]] === x}">${esc(x)}</button>`).join('')}</div></div>` : `<label class="msl"><span>${S.sub(c[1])}</span><output></output><input type="range" aria-label="${esc(String(c[1]).replace(/_/g, ""))}" data-c="${c[0]}" min="${c[3]}" max="${c[4]}" step="${c[5]}" value="${v[c[0]]}"></label>`).join('')}</div></div>
<p class="msay" aria-live="polite"></p><div class="mout2"></div>${q.tasks.length ? `<div class="mtasks"><h4>Try it</h4><ul>${q.tasks.map((x, i) => `<li data-i="${i}" class="${me.task[k + ':' + i] ? 'ok' : ''}">${txt(x[0])}</li>`).join('')}</ul></div>` : ''}<details class="mwork" open><summary>The numbers, step by step</summary><div class="eout"></div></details>`;
    const m = player(box.querySelector('.mstage'), q.w, q.h, q.name, t => q.draw(v, r, t)), btn = x => box.querySelector(`[data-l=${x}]`), say = box.querySelector('.msay'), out = box.querySelector('.mout2'), eq = box.querySelector('.eout'); m.t = still.matches ? 2.5 : 0;
    const playing = () => { btn('play').textContent = m.on ? 'Pause' : 'Play'; };
    const upd = first => { pend = 0; r = q.calc(v); box.querySelectorAll('.msl').forEach(l => { const i = l.querySelector('input'), c = q.ctl.find(z => z[0] === i.dataset.c); l.querySelector('output').textContent = `${v[c[0]]}${c[2] ? ' ' + c[2] : ''}`; }); say.textContent = ''; say.innerHTML = S.sub(esc(r.say)); say.classList.toggle('bad', r.good === false); out.innerHTML = r.out.map(([n, x, u]) => `<div><span>${S.sub(n)}</span><b>${typeof x === 'number' ? EC.mechcalc.f(x) : esc(x)}</b>${u ? ` <i>${u}</i>` : ''}</div>`).join(''); eq.innerHTML = r.eq.filter(Boolean).map(e => `<div class="eq">${line(e)}</div>`).join(''); if (!m.on) m.paint();
      if (!first) q.tasks.forEach((x, i) => { const id = k + ':' + i; if (!me.task[id] && !r.bad && x[1](v, r)){ me.task[id] = 1; box.querySelector(`.mtasks [data-i="${i}"]`).classList.add('ok'); EC.bravo('Task done'); progress(); save(); } }); };
    const change = () => { me.val[k] = {...v}; save(); if (!pend) pend = requestAnimationFrame(() => upd()); };
    box.oninput = e => { const c = e.target.dataset.c; if (!c) return; v[c] = +e.target.value; change(); };
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = b.closest('[data-c]'); if (c){ v[c.dataset.c] = b.dataset.v; c.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); m.t = 0; return change(); }
      const l = b.dataset.l; if (l === 'play'){ m.play(!m.on); playing(); } else if (l === 'slow'){ m.sp = m.sp === 1 ? .35 : 1; b.setAttribute('aria-pressed', m.sp !== 1); } else if (l === 'again'){ m.t = 0; m.play(true); playing(); } else if (l === 'reset'){ delete me.val[k]; save(); lab(k); } };
    playing(); upd(true); if (!learn.hidden) setTimeout(wake, 60); }
  learn.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lab){ me.lab[top()] = b.dataset.lab; save(); learn.querySelectorAll('[data-lab]').forEach(x => x.setAttribute('aria-pressed', x === b)); lab(b.dataset.lab); }
    else if (b.dataset.ex) api.open(top(), b.dataset.ex); else if (b.dataset.mt === 'types') view('types'); else if (b.dataset.mt){ me.mode = b.dataset.mt; me.all = false; view('test'); test.scrollTop = 0; } });

  // ---------- Test me ----------
  const MODE = {quiz: 'Quiz', cards: 'Flash cards', exam: 'Exam', prog: 'Progress'}; let q = null, given = null, run = 0, card = null, flip = false, exam = null, exBox = null, drawn = '';
  const scope = () => me.all ? ST.KEYS : [top()];
  function drawTest(){ const id = [me.mode, me.mode === 'exam' || me.mode === 'prog' ? '' : scope().join()].join('/'); if (!test.firstChild) test.innerHTML = `<div class="mthead"><div class="seg" role="group" aria-label="Kind of test">${Object.entries(MODE).map(([k, n]) => `<button class="btn sm" data-mode="${k}">${n}</button>`).join('')}</div><button class="btn sm" data-all></button></div><div class="mtb"></div><div class="mtx" hidden></div>`;
    test.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === me.mode)); const a = test.querySelector('[data-all]'), b = test.querySelector('.mtb'), x = test.querySelector('.mtx'); a.hidden = me.mode === 'exam' || me.mode === 'prog'; a.setAttribute('aria-pressed', me.all); a.textContent = 'All topics'; x.hidden = me.mode !== 'exam'; b.hidden = !x.hidden;
    if (me.mode === 'exam'){ if (!exam) exam = EC.exam(x, {key: 'mech', by: 'top', groups: () => ST.KEYS.map(k => ({id: k, name: ST.NAME[k], part: {app: 'mech', tops: [k], P: api.P, engine: EC.mechcalc}})), study: k => { goTop(k); view('learn'); }, done: (Q, M) => { Q.forEach((z, i) => { if (z.id) me.done[z.id] = M[i] ? Math.max(1, (me.done[z.id] || 0) + 1) : -1; }); save(); }}); drawn = ''; return; }
    if (id === drawn && me.mode !== 'prog') return; drawn = id; if (me.mode === 'quiz') next(); else if (me.mode === 'cards') nextCard(); else table(); }
  const body = () => test.querySelector('.mtb');
  function next(){ q = ST.question(scope(), me.done, Math.floor(Math.random() * 2 ** 31), q && q.id); given = null; drawQ(); }
  function drawQ(){ const all = scope().flatMap(ST.ids), ok = all.filter(i => me.done[i] > 0).length; body().innerHTML = `<div class="card mquiz"><div class="exh"><span>${esc(ST.NAME[q.top])}</span><span>${ok} of ${all.length} known${run > 1 ? ` · ${run} in a row` : ''}</span></div>${q.kind === 'pic' ? '<div class="expic"></div>' : ''}<h3 class="pra">${txt(q.ask)}</h3><div class="exopts">${q.opts.map(x => `<button class="btn exopt${given == null ? '' : x === q.right ? ' yes' : x === given ? ' not' : ''}" data-o="${esc(x)}" ${given == null ? '' : 'disabled'}>${G.plainLab(x)}</button>`).join('')}</div><div class="mfb" role="status">${given == null ? '' : `<b class="${given === q.right ? 'good' : 'bad'}">${given === q.right ? 'BRAVO JOJOO!!' : 'Not right.'}</b> ${stack(G.plainLab(q.why))}`}</div>${given == null ? '' : '<div class="row"><button class="btn pri" data-nq>Next question</button></div>'}</div>`;
    if (q.kind === 'pic'){ const e = body().querySelector('.expic'), F = G.FIG[q.fig]; if (ST.ANIM[q.fig] && !F.leg.length && !still.matches) player(e, F.w, F.h, 'Which type is this?', ST.ANIM[q.fig]); else e.innerHTML = G.svg(F.w, F.h, F.body(), 'Which type is this?'); } }
  // cards: box 0 now … 3 known well; the lowest box comes first
  function nextCard(){ const Cs = scope().flatMap(ST.cards), left = Cs.filter(c => !card || c.id !== card.id), w = c => me.box[c.id] == null ? .5 : me.box[c.id], lo = Math.min(...left.map(w)), P = left.filter(c => w(c) === lo); card = P[Math.floor(Math.random() * P.length)]; flip = false; drawCard(); }
  function drawCard(){ const Cs = scope().flatMap(ST.cards), n = Cs.filter(c => me.box[c.id] >= 2).length, F = G.FIG[card.fig]; body().innerHTML = `<div class="card mquiz"><div class="exh"><span>${esc(ST.NAME[card.top])}</span><span>${n} of ${Cs.length} known</span></div><div class="expic mcardp">${G.svg(F.w, F.h, F.body(), F.name)}</div><h3 class="pra">${card.sym ? G.plainLab(card.ask) : 'What is this, and where is it used?'}</h3>${flip ? `<div class="mback"><b>${G.plainLab(card.name)}</b><p>${stack(G.plainLab(card.text))}</p></div><div class="row"><button class="btn pri" data-k="1">I knew it</button><button class="btn" data-k="0">Show it again</button></div>` : '<div class="row"><button class="btn pri" data-flip>Show the answer</button></div>'}</div>`; if (card.sym) light(body(), card.sym); }
  function table(){ const R = ST.KEYS.map(k => ({k, p: progressOf(k)})).map(x => ({...x, all: pct(x.p)})), low = R.slice().sort((a, b) => a.all - b.all)[0], tot = Math.round(R.reduce((s, x) => s + x.all, 0) / R.length); body().innerHTML = `<div class="card"><h3>How ready you are</h3><p class="exmark"><b>${tot} %</b> <span class="mut">of all tasks, questions and cards</span></p><div class="mpt">${R.map(x => `<button class="mprow" data-top="${x.k}"><span>${esc(ST.NAME[x.k])}</span><span class="pbar"><i style="width:${x.all}%"></i></span><span class="mut">${x.p.task[1] ? `tasks ${x.p.task[0]} of ${x.p.task[1]}, ` : ''}written ${x.p.wr[0]} of ${x.p.wr[1]}, quiz ${x.p.quiz[0]} of ${x.p.quiz[1]}, cards ${x.p.card[0]} of ${x.p.card[1]}</span></button>`).join('')}</div>${tot < 100 ? `<p>Study next: <b>${esc(ST.NAME[low.k])}</b></p>` : ''}<div class="row"><button class="btn sm" data-clr>Clear progress</button></div></div>`; }
  test.addEventListener('click', e => { const b = e.target.closest('button'), d = b && b.dataset; if (!b || b.closest('.mtx')) return;
    if (d.mode){ me.mode = d.mode; save(); drawTest(); } else if ('all' in d){ me.all = !me.all; save(); drawTest(); }
    else if ('o' in d){ given = d.o; const ok = given === q.right; run = ok ? run + 1 : 0; me.done[q.id] = ok ? Math.max(1, (me.done[q.id] || 0) + 1) : -1; save(); if (ok) EC.bravo(run > 2 ? `${run} in a row` : ''); drawQ(); test.querySelector('[data-nq]').focus({preventScroll: true}); } else if ('nq' in d) next();
    else if ('flip' in d){ flip = true; drawCard(); } else if (d.k){ me.box[card.id] = +d.k ? Math.min(3, (me.box[card.id] || 0) + 2) : 0; save(); nextCard(); }
    else if (d.top){ goTop(d.top); view('learn'); } else if ('clr' in d){ const old = {task: me.task, done: me.done, box: me.box, wr: me.wr}; Object.assign(me, {task: {}, done: {}, box: {}, wr: {}}); save(); shownL = ''; table(); EC.toast('Progress cleared', 'Undo', () => { Object.assign(me, old); save(); shownL = ''; if (me.mode === 'prog') table(); }); } });

  // ---------- one step at a time in the calculators ----------
  const res = $('#mres'), sum = $('#msum'), ctl = document.createElement('div'); ctl.className = 'mstep'; res.before(ctl); let stepN = 0, stepKey = '';
  const steps = () => { const L0 = [...res.querySelectorAll('.st')], on = me.one && L0.length > 1, k = api.item().id; if (k !== stepKey){ stepKey = k; stepN = 0; } stepN = Math.min(stepN, L0.length); const all = stepN >= L0.length; root.classList.toggle('onestep', on && !all); L0.forEach((s, i) => { s.hidden = on && i >= stepN; s.classList.toggle('now', on && i === stepN - 1); });
    ctl.innerHTML = L0.length < 2 ? '' : `<button class="btn sm" data-one="t" aria-pressed="${on}">One step at a time</button>${on ? (all ? '<button class="btn sm" data-one="0">Start again</button>' : `<button class="btn sm pri" data-one="n">${stepN ? 'Next step' : 'First step'}</button><button class="btn sm" data-one="a">Show all</button>`) + `<span class="hint">${all ? 'All steps shown.' : stepN ? `Step ${stepN} of ${L0.length}. Next: ${L0[stepN].querySelector('h4').textContent}` : 'Try each step on paper first.'}</span>` : ''}`; };
  ctl.addEventListener('click', e => { const b = e.target.closest('[data-one]'); if (!b) return; const a = b.dataset.one; if (a === 't'){ me.one = !me.one; stepN = 0; save(); } else if (a === 'n') stepN++; else if (a === 'a') stepN = 99; else stepN = 0; steps(); if (a === 'n'){ const x = res.querySelector('.now'); x && x.scrollIntoView({block: 'nearest', behavior: 'smooth'}); const n = ctl.querySelector('.pri'); n && n.focus({preventScroll: true}); } });

  // ---------- calculators: the drawing beside the solution ----------
  const sym = k => { const a = (G.ALIAS[api.item().id] || {})[k]; return a || k; };
  const values = () => { const it = api.item(); let v = {}; try { v = api.read(); } catch (e){ return; }
    fig.querySelectorAll('.mgl .vl').forEach(e => e.remove());
    it.fields.forEach(([k, , u, ty]) => { const x = v[k]; if (typeof x !== 'number' || (ty && ty !== 'n')) return; const s = sym(k).split(' '); if (s.length > 1 || (G.ALIAS[it.id] || {})[k]) return;
      const dt = fig.querySelector(`.mgl [data-s="${CSS.escape(s[0])}"] dt`); if (dt) dt.insertAdjacentHTML('beforeend', ` <span class="vl">= ${EC.mechcalc.f(x)}${u ? ' ' + u : ''}</span>`); }); };
  const figure = () => { const it = api.item(), F = G.OF[it.id] || []; if (key !== it.id){ key = it.id; fig.innerHTML = F.map(k => G.card(k, 1, innerWidth > 860 ? 2 : 1)).join(''); fig.className = 'mgside'; } values(); steps(); };
  bar.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b) view(b.dataset.mv); });
  root.addEventListener('click', e => { if (e.target.closest('#mtabs [data-t]')) paint(); });
  [page, fig].forEach(box => { const go = e => { const c = e.target.closest('.mgc'), s = e.target.closest('[data-s]'); if (s) light(c, s.dataset.s); else if (e.type === 'click' || e.type === 'pointerover') light(); };
    ['click', 'pointerover', 'focusin'].forEach(n => box.addEventListener(n, go)); box.addEventListener('pointerleave', () => light()); });
  $('#mform').addEventListener('focusin', e => { const z = e.target.closest('[data-k]'); light(fig, z && sym(z.dataset.k)); });
  new MutationObserver(figure).observe(res, {childList: true}); setTimeout(() => { figure(); paint(); });
  api.types = t => { if (t) goTop(t); view('types'); }; api.learn = t => { if (t) goTop(t); view('learn'); }; api.calc = () => view('solve'); api.quiz = () => q; api.written = (t, id) => { api.learn(t); learn.querySelector('.mwr').openQ(id); };
  // opening one calculator (search, links, practice) shows the calculators
  ['open', 'solveWith'].forEach(n => { const old = api[n]; api[n] = (...a) => { const r = old(...a); view('solve'); return r; }; });
};
EC.mechui.player = playerOf; EC.mechui.wake = wakeAll;
})();
