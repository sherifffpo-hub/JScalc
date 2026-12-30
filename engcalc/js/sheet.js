/* One screen for every family of formula calculators: a tab per topic, a problem picker, inputs, live worked solution.
   EC.sheet({app, pre, P, title, exName, hint, engine, draw}) builds it inside #v-<app> and returns {P, solveWith, item, solveItem}.
   Field types: n number · e number with SI prefix (4.7k) · l list · le list with prefixes · p rows · t text · s:a|b select · c checkbox
   m matrix · ma augmented matrix · mv column · mr row (a grid of cells that accept 1/2, 0.5, sqrt(2)) */
(function(){
'use strict';
const {$, $$} = EC, X = EC.esolve, f = EC.mechcalc.f;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const plainNum = x => { let v; try { v = Number(window.math ? math.evaluate(x.replace(/−/g, '-').replace(/×/g, '*')) : x); } catch (e) { v = NaN; } if (!isFinite(v)) throw new Error(`“${x}” is not a number`); return v; };
const si = x => { const v = X.parseVal(x); return isFinite(v) && /^[−+-]?[\d.]+(e[+-]?\d+)?\s*[a-zµμΩ]*$/i.test(x.trim()) ? v : plainNum(x); };
const trimNum = x => { const a = Math.abs(x); if (!a || (a >= 1 && a < 1000)) return String(+x.toPrecision(12)); const p = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'u'], [1e-9, 'n'], [1e-12, 'p']].find(q => a >= q[0] * .99999999); return p ? +(x / p[0]).toPrecision(12) + p[1] : String(x); };
function parse(type, s){
  s = EC.latin(s ?? '').trim();
  if (type === 't' || (type && type.startsWith('s:'))) return s;
  if (s === '') return undefined;
  if (type === 'e') return si(s);
  if (type === 'l') return s.split(/[,\s]+/).filter(Boolean).map(plainNum);
  if (type === 'le') return s.split(/[,;]+|\s+(?=[\d.])/).map(q => q.trim()).filter(Boolean).map(si);
  if (type === 'p') return s.split(/[;\n]+/).map(r => r.trim()).filter(Boolean).map(r => r.split(/[,\s]+/).filter(Boolean).map(plainNum));
  return plainNum(s);
}
const show = (type, v) => v == null ? '' : type === 'e' ? trimNum(v) : type === 'l' ? v.join(', ') : type === 'le' ? v.map(trimNum).join(', ') : type === 'p' ? v.map(r => r.join(', ')).join('; ') : String(v);
// S_y, K_t, V_ref … written with real subscripts (never inside tags or code)
const sub = s => String(s).replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/<code>.*?<\/code>|<[^>]*>|([\p{L}∂ℛ′])_([\p{L}\p{Nd}]+)/gu, (m, a, b) => b ? `${a}<sub>${b}</sub>` : m);
// one result: [key, label, unit, scale | 'e', digits, abs] → text
const fmtV = (x, [, , u, sc, sig, abs]) => typeof x === 'boolean' ? (x ? 'yes' : 'no') : typeof x !== 'number' ? esc(x) : sc === 'e' ? X.unit(abs ? Math.abs(x) : x, u) : f((abs ? Math.abs(x) : x) * (sc === 100 ? 100 : 1), sig || 4) + (u ? ` <i>${u}</i>` : '');

// ---------- grid of cells ----------
const LIM = {m: [1, 20, 1, 20], ma: [1, 20, 2, 21], mv: [1, 20, 1, 1], mr: [1, 1, 1, 20]};
const cellTxt = c => String(c ?? '').replace(/−/g, '-');
const num = (d, x, a, b, t) => `<input class="inp mxn" type="number" min="${a}" max="${b}" data-sn="${d}" value="${x}" aria-label="${t}">`;
const grid = (k, ty, M, l) => { const n = M.length, m = M[0].length, [r0, r1, c0, c1] = LIM[ty], btn = (d, t, dis) => `<button type="button" class="btn sm" data-sz="${d}" aria-label="${t}" title="${t}"${dis ? ' disabled' : ''}>${d.endsWith('+') ? '+' : '−'}</button>`;
  return `<div class="mxf wide" data-k="${k}" data-ty="${ty}"><div class="mxh"><span>${sub(l)}</span><span class="mxs">${r1 > r0 ? `rows ${btn('r-', 'Fewer rows', n <= r0)}${num('r', n, r0, r1, 'Rows')}${btn('r+', 'More rows', n >= r1)}` : ''}${c1 > c0 ? ` ${ty === 'mr' ? 'size' : 'columns'} ${btn('c-', 'Fewer columns', m <= c0)}${num('c', m, c0, c1, 'Columns')}${btn('c+', 'More columns', m >= c1)}` : ''}</span></div><div class="mxg${ty === 'ma' ? ' aug' : ''}" style="--c:${m}">${M.map((r, i) => r.map((x, j) => `<input class="inp" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" aria-label="Row ${i + 1}, column ${j + 1}" value="${esc(cellTxt(x))}">`).join('')).join('')}</div></div>`; };
// text with one row per line (or ;), entries split by commas, tabs or spaces
const readRows = s => { const R = String(s).replace(/[\[\]]/g, '').split(/[;\n]+/).map(r => r.trim()).filter(Boolean).map(r => r.split(/\s*[,\t]\s*|\s+/)); return R.length && R.every(r => r.length === R[0].length) ? R : null; };
const readGrid = el => { const q = [...el.querySelectorAll('.mxg input')].map(x => x.value.trim()), m = +el.querySelector('.mxg').style.getPropertyValue('--c'); return Array.from({length: q.length / m}, (_, i) => q.slice(i * m, i * m + m)); };

// the working, in the blocks every panel uses (also used by the Solve screen's calculus cards)
const stepsHTML = r => r.steps.map(([t, ls]) => `<div class="st"><h4>${sub(t).replace(/[α-ωₐ-ₜ]+/g, '<span class="nc">$&</span>')}</h4>${ls.filter(Boolean).map(sub).map(l => /^<table/.test(l) ? `<div class="scroll tw">${l}</div>` : `<div class="eq">${l}</div>`).join('')}</div>`).join('');
function sheet(o){
  const {app, pre, P} = o, id = n => `#${pre}${n}`, TOP = Object.keys(P), root = $('#v-' + app), first = TOP[0];
  let cur = EC.store.get(app, null); if (!cur || typeof cur !== 'object') cur = {}; cur.item = cur.item || {}; cur.vals = cur.vals || {}; if (!P[cur.top]) cur.top = first;
  root.innerHTML = `<div class="tabs" id="${pre}tabs" role="tablist">${TOP.map(k => `<button role="tab" data-t="${k}">${P[k].name}</button>`).join('')}</div>
<div class="mwrap"><div class="mside scroll"><div class="mitems" id="${pre}items"></div><div id="${pre}form" class="mform"></div></div>
<div class="mout scroll paper"><div id="${pre}bar"></div><div id="${pre}sum" class="msum" aria-live="polite"></div><div id="${pre}draw"></div><div class="eout" id="${pre}res"></div></div></div>`;
  const item = () => { const t = P[cur.top]; return t.items.find(i => i.id === cur.item[cur.top]) || t.items[0]; };
  const exec = (it, v) => { const args = it.build ? it.build(v) : v, r = it.run ? it.run(v) : o.engine[it.fn](args); return {r, args}; };
  EC.share.bar($(id('bar')), () => [$(id('sum')), $(id('res'))], () => `${o.title}: ${item().name}`, () => { const s = $(id('draw') + ' svg'); return s ? s.outerHTML : ''; });

  function renderForm(){
    $$(id('tabs') + ' button').forEach(b => { b.setAttribute('aria-selected', b.dataset.t === cur.top); });
    const it = item(), t = P[cur.top], vals = cur.vals[it.id] || it.ex[0][1];
    $(id('items')).innerHTML = t.items.map(i => `<button class="btn sm" aria-pressed="${i.id === it.id}" data-i="${i.id}">${sub(i.name)}</button>`).join('');
    $(id('form')).innerHTML = `<label class="field wide">${o.exName || 'Example'}<select class="inp" id="${pre}ex"><option value="">— load an example —</option>${it.ex.map((e, k) => `<option value="${k}">${esc(e[0])}</option>`).join('')}</select></label>` +
      it.fields.map(([k, l, u, ty]) => {
        if (ty === 'c') return `<label class="mchk wide"><input type="checkbox" data-k="${k}" ${vals[k] ? 'checked' : ''}> ${sub(l)}</label>`;
        if (ty && ty.startsWith('s:')){ const L = ty.slice(2).split('|'); return `<label class="field${L.some(q => q.length > 22) ? ' wide' : ''}">${sub(l)}<select class="inp" data-k="${k}">${L.map(q => `<option ${String(vals[k] ?? '') === q ? 'selected' : ''} value="${q}">${q || '—'}</option>`).join('')}</select></label>`; }
        if (LIM[ty]) return grid(k, ty, vals[k] && vals[k].length ? vals[k] : ty === 'mv' ? [[''], [''], ['']] : [['', ''], ['', '']], l);
        const big = ty === 'p' || ty === 'l';
        return `<label class="field${big || ty === 't' || ty === 'le' ? ' wide' : ''}"><span>${sub(l)}${u ? ` <span class="u">[${u}]</span>` : ''}</span>${big ? `<textarea class="inp" rows="2" data-k="${k}" data-ty="${ty}">${esc(show(ty, vals[k]))}</textarea>` : `<input class="inp" inputmode="${ty === 't' || ty === 'e' || ty === 'le' ? 'text' : 'decimal'}" data-k="${k}" data-ty="${ty || 'n'}" value="${esc(show(ty, vals[k]))}" autocomplete="off" autocapitalize="off">`}</label>`;
      }).join('') + `<p class="hint wide">${it.fields.some(q => q[3] === 'e' || q[3] === 'le') ? 'Prefixes work: <span class="mono">4.7k</span>, <span class="mono">20m</span>, <span class="mono">10u</span>, <span class="mono">2.2M</span>. ' : ''}${o.hint || ''} ${o.note || `Fields accept expressions such as <span class="mono">${o.expr || '2*9.81'}</span>. Leave a field empty when it is not known.`}</p>`;
    [$(id('tabs')), $(id('items'))].forEach(h => { const b = h.querySelector('[aria-selected=true],[aria-pressed=true]'); if (b && h.scrollWidth > h.clientWidth) h.scrollLeft = b.offsetLeft - h.offsetLeft - (h.clientWidth - b.offsetWidth) / 2; });
    solve();
  }
  function read(){
    const it = item(), v = {};
    $$(id('form') + ' [data-k]').forEach(el => { const k = el.dataset.k, q = it.fields.find(z => z[0] === k), ty = q[3];
      if (LIM[ty]) v[k] = readGrid(el); else if (ty === 'c') v[k] = el.checked; else { const x = parse(ty, el.value); if (x !== undefined && x !== '') v[k] = x; } });
    return v;
  }
  const sumHTML = (it, a) => `<div class="ans">${it.sum.filter(([k]) => a[k] != null && !Number.isNaN(a[k])).map(s => `<div><span>${sub(s[1])}</span><b>${fmtV(a[s[0]], s).replace(/ <i>.*$/, '')}</b>${/ <i>/.test(fmtV(a[s[0]], s)) ? ` <i>${s[2]}</i>` : ''}${/^N·mm$/.test(s[2]) && Math.abs(a[s[0]]) >= 1000 ? `<em class="alt">= ${f(a[s[0]] / 1000)} <i>N·m</i></em>` : ''}</div>`).join('')}</div>`;
  const stepsHTML = EC.sheet.steps;
  function solve(){
    const it = item();
    try {
      const v = read(); cur.vals[it.id] = v; EC.store.set(app, cur);
      const {r: r0, args} = exec(it, v), r = o.explain ? o.explain(it, v, r0) : r0, bad = Object.entries(r.ans).some(([k, x]) => typeof x === 'number' && Number.isNaN(x) && it.sum.some(s => s[0] === k));
      $(id('sum')).innerHTML = sumHTML(it, r.ans) + (bad ? `<p class="hint">Some results need more inputs.</p>` : '');
      $(id('res')).innerHTML = stepsHTML(r);
      $(id('draw')).innerHTML = r.svg || (it.draw && o.draw ? o.draw(it.draw, args, r.ans) : '');
    } catch (e) {
      $(id('sum')).innerHTML = `<p class="err">${esc(e.message || e)}</p>`; $(id('res')).innerHTML = '';
      $(id('draw')).innerHTML = it.draw && o.draw && o.drawEmpty ? o.drawEmpty(it) : '';
    }
  }
  const put = (k, v) => { const el = $(id('form') + ` [data-k="${k}"]`), ty = (item().fields.find(q => q[0] === k) || [])[3]; if (el && LIM[ty]){ el.outerHTML = grid(k, ty, v, item().fields.find(q => q[0] === k)[1]); solve(); } else if (el){ el.value = show(ty, v); solve(); } };
  $(id('tabs')).addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; cur.top = b.dataset.t; renderForm(); });
  $(id('items')).addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; cur.item[cur.top] = b.dataset.i; renderForm(); });
  let tm; const form = $(id('form'));
  form.addEventListener('input', e => { if (e.target.id === pre + 'ex' || e.target.dataset.sn) return; clearTimeout(tm); tm = setTimeout(solve, 120); });
  form.addEventListener('change', e => {
    if (resize(e)) return;
    if (e.target.id === pre + 'ex'){ const it = item(), k = e.target.value; if (k === '') return; let old = cur.vals[it.id]; try { old = read(); } catch (x){} cur.vals[it.id] = Object.assign({}, it.ex[k][1]); renderForm(); EC.toast('Example loaded', 'Undo', () => { if (item() !== it) return; cur.vals[it.id] = old; renderForm(); }); return; }
    solve();
  });
  const api = {show: () => renderForm(), open: (t, i) => { cur.top = t; cur.item[t] = i; renderForm(); }, P, title: o.title, item, put, read, exec, sumHTML, stepsHTML, solveWith: (top, i, vals) => { cur.top = top; cur.item[top] = i; cur.vals[i] = vals; renderForm(); return $(id('sum')).textContent; }};
  form.addEventListener('click', e => { const b = e.target.closest('[data-sz]'); if (!b) return; const h = b.closest('.mxf'), M = readGrid(h), d = b.dataset.sz, aug = h.dataset.ty === 'ma';
    if (d === 'r+') M.push(M[0].map(() => '')); else if (d === 'r-') M.pop(); else M.forEach(r => { const j = aug ? r.length - 1 : r.length; if (d === 'c+') r.splice(j, 0, ''); else r.splice(j - 1, 1); });
    put(h.dataset.k, M); const nb = $(id('form') + ` [data-k="${h.dataset.k}"] [data-sz="${d}"]`); nb && !nb.disabled && nb.focus(); });
  // a size typed in: rows and columns are added empty or taken off at the end, the right-hand side stays last
  const resize = e => { const b = e.target.closest('[data-sn]'); if (!b) return false; const h = b.closest('.mxf'), ty = h.dataset.ty, M = readGrid(h), [r0, r1, c0, c1] = LIM[ty], row = b.dataset.sn === 'r', w = Math.round(+b.value), want = Math.max(row ? r0 : c0, Math.min(row ? r1 : c1, w || (row ? M.length : M[0].length)));
    if (row){ while (M.length > want) M.pop(); while (M.length < want) M.push(M[0].map(() => '')); } else M.forEach(r => { const j = () => ty === 'ma' ? r.length - 1 : r.length; while (r.length > want) r.splice(j() - 1, 1); while (r.length < want) r.splice(j(), 0, ''); }); put(h.dataset.k, M); return true; };
  form.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.sn){ e.preventDefault(); e.target.blur(); } });
  form.addEventListener('keydown', e => { const g = e.target.closest('.mxg'); if (!g) return; const L = [...g.children], i = L.indexOf(e.target), m = +g.style.getPropertyValue('--c'), a = e.target, end = a.selectionStart === a.value.length && a.selectionEnd === a.value.length, st = a.selectionStart === 0 && a.selectionEnd === 0; const to = e.key === 'ArrowDown' || e.key === 'Enter' ? i + m : e.key === 'ArrowUp' ? i - m : e.key === 'ArrowRight' && end ? i + 1 : e.key === 'ArrowLeft' && st ? i - 1 : null; if (to == null) return; e.preventDefault(); if (L[to]){ L[to].focus(); L[to].select(); } });
  form.addEventListener('paste', e => { const h = e.target.closest && e.target.closest('.mxf'); if (!h) return; const M = readRows(e.clipboardData.getData('text')); if (!M || M.length * M[0].length < 2) return; const [r0, r1, c0, c1] = LIM[h.dataset.ty]; if (M.length < r0 || M.length > r1 || M[0].length < c0 || M[0].length > c1){ EC.toast(`This grid holds up to ${r1} × ${c1}.`); e.preventDefault(); return; } e.preventDefault(); put(h.dataset.k, M); });
  if (EC.practice || o.practise !== false){ const b = document.createElement('button'); b.className = 'btn sm'; b.dataset.prac = ''; b.textContent = 'Practise this'; b.addEventListener('click', () => EC.practice && EC.practice.start(app, cur.top, item().id)); $(id('bar') + ' .shbar').append(b); }
  if (o.after) o.after(api, $(id('draw')));
  renderForm(); return api;
}
EC.sheet = sheet; EC.sheet.steps = stepsHTML; EC.sheet.fmt = fmtV; EC.sheet.parse = parse; EC.sheet.showVal = show; EC.sheet.sub = sub; EC.sheet.si = si; EC.sheet.rows = readRows; EC.sheets = {};
})();
