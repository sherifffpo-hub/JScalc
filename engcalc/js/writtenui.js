/* The list of written questions under a lesson: open one, try it on paper, type your answer, then see the solution one step at a time
   or all at once. EC.writtenUI(host, questions, {solved(id), mark(id, on), done()}) fills the host. Content: js/written.js, js/written2.js. */
(function(){
'use strict';
const {esc} = EC, S = EC.sheet, tmp = document.createElement('div');
const stack = h => { const dot = /\/.*\.$/.test(h); tmp.innerHTML = `<span>${dot ? h.slice(0, -1) : h}</span>`; EC.frac.fracify(tmp); return tmp.innerHTML + (dot ? '.' : ''); }, grid = t => t.replace(/\{\{([^}]*)\}\}/g, (_, m) => `<span class="mx"><table>${m.split(';').map(r => `<tr>${r.split(' ').map(x => `<td>${x.replace('-', '−')}</td>`).join('')}</tr>`).join('')}</table></span>`), words = t => stack(grid(S.sub(esc(t)))),
  name = q => words(q.q.includes('{{') ? q.q.replace(/\{\{[^}]*\}\}/g, '[…]').replace(/\n/g, ' ') : q.q.split('\n')[0]), eqn = t => EC.frac.stepHTML(S.sub(t));
// a line of a solution: an equation, or a sentence
const isEq = (t, th) => !th || (/[=≥≤]/.test(t) && !/[a-z]{3,} [a-z]{2,} [a-z]{2,}/i.test(t.replace(/<[^>]+>/g, '')));
const lineHTML = (t, th) => isEq(t, th) ? `<div class="eq">${eqn(t)}</div>` : `<p class="wl">${words(t)}</p>`;
const ask = q => q.q.split('\n').map(x => `<div class="wp">${words(x)}</div>`).join('');
EC.writtenUI = (host, Q, api, title = 'Written questions') => {
  const n = () => Q.filter(q => api.solved(q.id)).length, groups = api.flat ? [['', Q]] : [['Explain', Q.filter(q => q.th)], ['Solve', Q.filter(q => !q.th)]].filter(g => g[1].length), both = groups.length > 1;
  host.innerHTML = `<h3 class="mh">${title}</h3><p class="mut wnote"></p>${groups.map(([h, L]) => `${both ? `<h4 class="wgh">${h}</h4>` : ''}<div class="wlist">${L.map(q => `<details class="card wq${api.solved(q.id) ? ' ok' : ''}" data-id="${esc(q.id)}"><summary><span class="wsrc${/^Final exam/.test(q.src) ? ' fx' : ''}">${esc(q.src)}</span><span class="wt">${name(q)}</span></summary><div class="wb"></div></details>`).join('')}</div>`).join('')}`;
  const count = () => { host.querySelector('.wnote').textContent = `${n()} of ${Q.length} solved. Write your answer on paper first, then open the solution.`; };
  const fill = d => { const q = Q.find(z => z.id === d.dataset.id), b = d.querySelector('.wb'); if (b.firstChild) return; const st = q.sol().map(([h, L]) => [h, L.filter(Boolean)]).filter(x => x[1].length), ck = q.chk ? q.chk() : []; let k = 0;
    b.innerHTML = `<div class="wask">${ask(q)}</div>${q.fig ? `<div class="wfig">${q.fig()}</div>` : ''}
${ck.length ? `<form class="wck"><span class="mut">Your answer</span>${ck.map(([name, , u], i) => `<label><span>${words(name)}</span><input class="inp" type="text" inputmode="decimal" autocomplete="off" data-c="${i}" aria-label="${esc(name)}">${u ? `<i>${esc(u)}</i>` : ''}</label>`).join('')}<button class="btn sm">Check</button><span class="wres" role="status"></span></form>` : ''}
<div class="row wbtn"><button class="btn sm pri" type="button" data-w="n"></button><button class="btn sm" type="button" data-w="a">Whole solution</button><button class="btn sm" type="button" data-w="h">Hide solution</button><span class="hint"></span></div><div class="wsol"></div>`;
    const sol = b.querySelector('.wsol'), btn = x => b.querySelector(`[data-w=${x}]`), end = `${q.ansFig ? `<div class="wfig">${q.ansFig()}</div>` : ''}${q.pic && EC.mechfig ? `<div class="wpics">${q.pic.map(p => { const F = EC.mechfig.FIG[p]; return `<figure>${EC.mechfig.svg(F.w, F.h, F.body(), F.name)}<figcaption>${EC.mechfig.plainLab(F.name)}</figcaption></figure>`; }).join('')}</div>` : ''}${q.chk ? '' : `<div class="row"><button class="btn sm" type="button" data-w="ok">${api.solved(q.id) ? 'Solved' : 'My answer was right'}</button></div>`}`;
    const paint = () => { while (sol.children.length > k) sol.lastChild.remove(); for (let i = sol.children.length; i < k; i++){ const [h, L] = st[i], e = document.createElement('section'); e.className = 'wst'; e.innerHTML = `<h4>${words(h)}</h4>${L.map(t => lineHTML(t, q.th)).join('')}${i === st.length - 1 ? end : ''}`; sol.append(e); }
      btn('n').hidden = btn('a').hidden = k >= st.length; btn('h').hidden = !k; btn('n').textContent = k ? 'Next step' : 'First step'; b.querySelector('.hint').textContent = k && k < st.length ? `Step ${k} of ${st.length}` : ''; };
    const win = () => { if (!api.solved(q.id)){ api.mark(q.id, true); d.classList.add('ok'); count(); } };
    b.addEventListener('click', e => { const w = e.target.closest('[data-w]'); if (!w) return; const a = w.dataset.w; if (a === 'ok'){ win(); w.textContent = 'Solved'; api.done('Written question'); return; } k = a === 'n' ? k + 1 : a === 'a' ? st.length : 0; paint(); if (a === 'n') sol.lastChild.scrollIntoView({block: 'nearest', behavior: 'smooth'}); });
    const F = b.querySelector('.wck'); if (F) F.addEventListener('submit', e => { e.preventDefault(); const I = [...F.querySelectorAll('input')], res = F.querySelector('.wres'); let good = 0, seen = 0; I.forEach((x, i) => { const v = parseFloat(x.value.replace(/[−–]/g, '-').replace(',', '.')); x.classList.remove('yes', 'no'); if (isNaN(v)) return; seen++; const r = EC.written.right(ck[i], v); good += r; x.classList.add(r ? 'yes' : 'no'); });
      res.className = 'wres ' + (good === I.length ? 'good' : seen > good ? 'bad' : ''); if (good === I.length){ res.textContent = api.cheer || 'Right.'; win(); api.done('Written question'); } else res.textContent = !seen ? 'Type a number.' : seen > good ? 'Not right yet. Check the units and try again.' : `Right so far. ${I.length - good} left.`; });
    paint(); };
  host.querySelectorAll('.wq').forEach(d => d.addEventListener('toggle', () => { if (d.open) fill(d); })); count();
  host.openQ = id => { const d = host.querySelector(`[data-id="${CSS.escape(id)}"]`); if (!d) return; fill(d); d.open = true; setTimeout(() => d.scrollIntoView({block: 'start'}), 60); };
};
})();
