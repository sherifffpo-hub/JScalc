/* Search the whole site: apps, every calculator, circuit methods, drawings, components and settings.
   Opens from the button at the top, Ctrl K, or / outside a text field. */
(function(){
'use strict';
const {$, esc} = EC;
// other names people type for the same thing
const ALSO = {elec: 'electric circuit kcl kvl voltage current resistor thevenin norton mesh nodal spice', circuit: 'logic gates truth table karnaugh k-map flip flop boolean', solve: 'equation inequality integral derivative limit system trig root', calculus: 'ode differential laplace integral', linalg: 'matrix determinant inverse eigenvalue rref svd qr', sim: 'arduino breadboard simulator code servo esp', lab: 'matlab octave script', notes: 'handwriting pen draw photo', courses: 'timetable schedule import gpa', db: 'sql erd normalization database', code: 'coding programming python java javascript html css c++ c# csharp compiler run program ide replit برمجة كود', tools: 'units converter constants', dev: 'binary hex bits ieee', plc: 'ladder timer', focus: 'pomodoro timer', graph: 'plot function 3d', mech: 'screw bolt spring rivet weld fit tolerance key coupling', me: 'account settings profile avatar'};
let list = null;
const norm = s => String(s).toLowerCase().replace(/[’']/g, '').replace(/é/g, 'e').replace(/[–—‐-]/g, ' ');
function build(){
  const L = [], add = (n, s, k, go) => L.push({n, s, k, go, a: norm(n), b: norm(n + ' ' + s + ' ' + (k.x || ''))});
  Object.values(EC.maps || {}).forEach(m => m.items.forEach(([app, n, d]) => add(n, d, {t: 'App', x: ALSO[app] || ''}, () => EC.go(app))));
  const name = Object.fromEntries((EC.maps ? EC.maps.hub.items : []).map(i => [i[0], i[1]]));
  Object.entries(EC.sheets || {}).forEach(([app, s]) => Object.entries(s.P).forEach(([t, T]) => T.items.forEach(i => add(i.name, `${name[app] || app} › ${T.name}`, {t: 'Calculator', x: (i.ex || []).map(e => e[0]).join(' ') + ' ' + (i.sum || []).map(q => q[1]).join(' ')}, () => { EC.go(app); if (app === 'mech' && s.calc) s.calc(); s.open(t, i.id); }))));
  document.querySelectorAll('#etabs [data-m]').forEach(b => add(b.textContent.trim(), 'Circuits › method', {t: 'Method', x: 'circuit ' + b.dataset.m}, () => { EC.go('elec'); b.click(); }));
  if (EC.mechfig) Object.entries(EC.mechfig.GUIDE).forEach(([t, S]) => S.forEach(([h, keys]) => keys.forEach(k => { const f = EC.mechfig.FIG[k]; if (f) add(f.name.replace(/_\{?(\w+)\}?/g, '$1'), `Machine design › ${h}`, {t: 'Drawing', x: 'type picture ' + t}, () => { EC.go('mech'); EC.sheets.mech.types(t); setTimeout(() => { const e = document.querySelector(`#v-mech .mgpage [data-f="${k}"]`); if (e){ e.scrollIntoView({block: 'center'}); e.classList.add('found'); setTimeout(() => e.classList.remove('found'), 2200); } }, 60); }); })));
  if (EC.livelab) Object.entries(EC.livelab.LAB).forEach(([app, L]) => Object.values(L).forEach(q => add(q.name, `${name[app] || app} › experiment`, {t: 'Experiment', x: 'moving animation ' + q.idea}, () => { EC.go(app); (EC.labs[app] || EC.sheets[app].labs)(q.k); })));
  if (EC.mechnotes) Object.entries(EC.mechnotes.NOTES).forEach(([t, L]) => L.forEach((q, i) => add(q[0], `Machine Design › ${EC.mechstudy.NAME[t]}`, {t: 'Lesson', x: EC.mechnotes.words(q)}, () => { EC.go('mech'); EC.sheets.mech.note(t, i); })));
  if (EC.written) Object.entries(EC.written.ALL).forEach(([app, K]) => { const name = {mech: 'Machine Design', materials: 'Materials', linalg: 'Linear algebra', mecha: 'Mechatronics', ecalc: 'Electrical calculators'}[app]; Object.entries(K).forEach(([t, L]) => L.forEach(q => { const l = q.q.replace(/\{\{[^}]*\}\}/g, '…').split('\n')[0]; add(l.length > 90 ? l.slice(0, 88) + '…' : l, `${name} › ${q.src}`, {t: 'Question', x: 'written exam ' + q.q}, () => { EC.go(app); EC.sheets[app].written(t, q.id); }); })); });
  if (EC.lib) EC.lib.all.forEach(c => add(c.name, c.desc, {t: 'Component', x: c.cat}, () => EC.lib.show(c)));
  const me = () => { EC.go('me'); setTimeout(() => { const e = $('#bkc'); e && e.scrollIntoView({block: 'center'}); }, 120); };
  add('Save a backup', 'One file with all your work on this device', {t: 'Action', x: 'export download copy save'}, () => EC.backup.save()); add('Restore a backup', 'Bring your work back from a backup file', {t: 'Action', x: 'import load'}, me);
  add('Keyboard shortcuts', 'All keys in one window', {t: 'Action', x: 'keys hotkeys'}, () => $('#keysb').click()); add('Day or night mode', 'Light and dark colours', {t: 'Action', x: 'theme dark light'}, () => $('#theme').click());
  return L;
}
const RANK = {App: 0, Action: 1, Calculator: 2, Method: 2, Drawing: 10, Component: 9};
function search(q){
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return list.filter(x => x.k.t === 'App'); const seen = new Set();
  return list.map(x => { if (!w.every(t => x.b.includes(t))) return null; const full = w.join(' '); let s = RANK[x.k.t]; if (x.a === full) s -= 20; else if (x.a.startsWith(full)) s -= 12; else if (w.every(t => x.a.includes(t))) s -= 7 + (w.every(t => (' ' + x.a).includes(' ' + t)) ? 2 : 0); return [s, x]; }).filter(Boolean).sort((a, b) => a[0] - b[0] || a[1].n.length - b[1].n.length).map(r => r[1]).filter(x => { const k = x.n + x.k.t + x.s; return !seen.has(k) && seen.add(k); }).slice(0, 60);
}
function open(q = ''){
  if ($('#finder')) return; list = build(); const from = document.activeElement, o = document.createElement('div'); o.className = 'sovl sv'; o.id = 'finder';
  o.innerHTML = `<div class="sovl-in finder" role="dialog" aria-modal="true" aria-label="Search JScalc"><div class="fhead"><input class="inp" id="fq" type="search" role="combobox" aria-expanded="true" aria-controls="fl" aria-label="Search" placeholder="Search calculators, parts, drawings…" autocomplete="off" spellcheck="false" enterkeyhint="go"><button class="btn" data-close>Close</button></div><div id="fl" role="listbox" aria-label="Results"></div></div>`;
  document.body.append(o); const I = $('#fq'), F = $('#fl'); let R = [], at = 0; const bye = back => { o.remove(); if (back && from && from.focus) from.focus(); };
  const draw = () => { R = search(I.value); at = 0; F.innerHTML = R.length ? R.map((x, i) => `<div class="fr1" role="option" id="fo${i}" data-i="${i}" aria-selected="${!i}"><span><b>${esc(x.n)}</b><small>${esc(x.s)}</small></span><i>${x.k.t}</i></div>`).join('') : `<p class="mut">Nothing called “${esc(I.value)}”. Try one word, such as <b>spring</b> or <b>thevenin</b>.</p>`; F.scrollTop = 0; I.setAttribute('aria-activedescendant', R.length ? 'fo0' : ''); };
  const move = d => { if (!R.length) return; F.children[at].setAttribute('aria-selected', false); at = (at + d + R.length) % R.length; F.children[at].setAttribute('aria-selected', true); F.children[at].scrollIntoView({block: 'nearest'}); I.setAttribute('aria-activedescendant', 'fo' + at); };
  const go = i => { const x = R[i]; if (!x) return; bye(); x.go(); };
  I.value = q; draw(); I.focus(); I.addEventListener('input', draw);
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) return bye(1); const r = e.target.closest('[data-i]'); if (r) go(+r.dataset.i); });
  o.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') bye(1); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter' && e.target === I){ e.preventDefault(); go(at); } });
}
$('#findb').addEventListener('click', () => open());
document.addEventListener('keydown', e => { const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable],.cm-editor'); if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' || e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !document.querySelector('.view.act#v-calc')){ e.preventDefault(); open(); } });
EC.find = {open, search: q => { list = build(); return search(q); }};
})();
