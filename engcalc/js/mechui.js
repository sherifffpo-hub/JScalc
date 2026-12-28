/* The drawn side of Machine Design: a "Types & symbols" page for every topic and a labelled figure beside each solution.
   EC.mechui(api, host) is the sheet's `after` hook. Touch a symbol in the text, the drawing or an input box and the same
   symbol lights up in the other places. The drawings are in js/mechfig.js. */
(function(){
'use strict';
const {$, $$} = EC, G = EC.mechfig, S = EC.sheet;
EC.mechui = (api, host) => {
  const root = $('#v-mech'), wrap = root.querySelector('.mwrap'), bar = document.createElement('div'), page = document.createElement('div'), fig = document.createElement('div');
  bar.className = 'mgbar'; page.className = 'mgpage scroll paper'; page.hidden = true; fig.id = 'mfigs';
  bar.innerHTML = '<div class="seg" role="group" aria-label="View"><button class="btn sm" data-mv="solve">Calculators</button><button class="btn sm" data-mv="types">Types &amp; symbols</button></div><span class="hint"></span>';
  wrap.before(bar); wrap.after(page); host.after(fig);
  let view = 'solve', shown = '', key = '';
  const top = () => (root.querySelector('#mtabs [aria-selected=true]') || {dataset: {}}).dataset.t;
  const light = (box, s) => $$('.hot').forEach(e => e.classList.remove('hot')) || (s && box && s.split(' ').forEach(q => box.querySelectorAll(`[data-s="${CSS.escape(q)}"]`).forEach(e => e.classList.add('hot'))));
  const paint = () => { const t = top(), on = view === 'types';
    bar.querySelectorAll('[data-mv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mv === view)); wrap.hidden = on; page.hidden = !on;
    bar.querySelector('.hint').textContent = on ? 'Touch a symbol to see it on the drawing.' : '';
    if (on && shown !== t){ page.innerHTML = G.guide(t) + EC.mechmore.tablesHTML(t); page.scrollTop = 0; shown = t; } };
  // the symbol of an input box
  const sym = k => { const a = (G.ALIAS[api.item().id] || {})[k]; return a || k; };
  const values = () => { const it = api.item(); let v = {}; try { v = api.read(); } catch (e){ return; }
    fig.querySelectorAll('.mgl .vl').forEach(e => e.remove());
    it.fields.forEach(([k, , u, ty]) => { const x = v[k]; if (typeof x !== 'number' || (ty && ty !== 'n')) return; const s = sym(k).split(' '); if (s.length > 1 || (G.ALIAS[it.id] || {})[k]) return;
      const dt = fig.querySelector(`.mgl [data-s="${CSS.escape(s[0])}"] dt`); if (dt) dt.insertAdjacentHTML('beforeend', ` <span class="vl">= ${EC.mechcalc.f(x)}${u ? ' ' + u : ''}</span>`); }); };
  const figure = () => { const it = api.item(), L = G.OF[it.id] || []; if (key !== it.id){ key = it.id; fig.innerHTML = L.map(k => G.card(k, 1, innerWidth > 860 ? 2 : 1)).join(''); fig.className = 'mgside'; } values(); };
  bar.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b){ view = b.dataset.mv; paint(); } });
  root.addEventListener('click', e => { if (e.target.closest('#mtabs [data-t]')) paint(); });
  [page, fig].forEach(box => { const go = e => { const c = e.target.closest('.mgc'), s = e.target.closest('[data-s]'); if (s) light(c, s.dataset.s); else if (e.type === 'click' || e.type === 'pointerover') light(); };
    ['click', 'pointerover', 'focusin'].forEach(n => box.addEventListener(n, go)); box.addEventListener('pointerleave', () => light()); });
  $('#mform').addEventListener('focusin', e => { const q = e.target.closest('[data-k]'); light(fig, q && sym(q.dataset.k)); });
  new MutationObserver(figure).observe($('#mres'), {childList: true}); setTimeout(() => { figure(); paint(); });
  api.types = t => { if (t) root.querySelector(`#mtabs [data-t="${t}"]`).click(); view = 'types'; paint(); };
  api.calc = () => { view = 'solve'; paint(); };
};
})();
