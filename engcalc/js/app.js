/* Shell: app switching, angle mode, hash routing. */
(function(){
'use strict';
const {$, $$} = EC;
const TITLES = {calc: 'Calculator', graph: 'Function Graphs', solve: 'Equation Solver', circuit: 'Logic Circuit Simulator', elec: 'Electric Circuit Solver', notes: 'Notes', mech: 'Machine Design', tools: 'Engineering Tools'};
EC.go = app => {
  if (!TITLES[app]) app = 'calc';
  $$('#dock button').forEach(b => b.setAttribute('aria-current', b.dataset.app === app ? 'page' : 'false'));
  $$('.view').forEach(s => s.classList.toggle('act', s.id === 'v-' + app));
  $('#title').textContent = TITLES[app];
  EC.kb.hide();
  if (location.hash !== '#' + app) history.replaceState(null, '', '#' + app);
  if (app === 'graph') EC.graph.refresh();
  if (app === 'circuit') EC.circuit.show();
  if (app === 'elec') EC.elec.show();
  if (app === 'notes') EC.notes.show();
  if (app === 'calc') setTimeout(() => $('#cinp').focus({preventScroll: true}), 0);
};
$('#dock').addEventListener('click', e => { const b = e.target.closest('[data-app]'); if (b) EC.go(b.dataset.app); });
const ang = $('#angle');
const setAng = () => { ang.textContent = EC.angle.toUpperCase(); ang.classList.toggle('on', EC.angle === 'deg'); };
ang.addEventListener('click', () => { EC.angle = EC.angle === 'rad' ? 'deg' : 'rad'; EC.store.set('angle', EC.angle); setAng(); EC.graph.refresh(); });
setAng();
const th = $('#theme'), root = document.documentElement;
const applyTheme = t => { if (t) root.dataset.theme = t; else delete root.dataset.theme; EC.graph && EC.graph.refresh(); };
applyTheme(EC.store.get('theme', null));
th.addEventListener('click', () => { const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); const t = cur === 'dark' ? 'light' : 'dark'; EC.store.set('theme', t); applyTheme(t); EC.circuit && EC.circuit.show && document.querySelector('#v-circuit.act') && EC.circuit.show(); });
// Hardware keys: the device's buttons arrive as F13–F17 (see the assembly guide, config.txt).
// e.code is used because the compositor may give these keys other names in e.key.
// F16 (CIRC) toggles between the logic simulator and the electric-circuit solver.
const HWKEYS = {F13: 'calc', F14: 'graph', F15: 'solve', F16: 'circuit', F17: 'tools'};
document.addEventListener('keydown', e => { let a = HWKEYS[e.code]; if (!a) return; e.preventDefault(); if (a === 'circuit' && document.querySelector('#v-circuit.act')) a = 'elec'; EC.go(a); });
window.addEventListener('hashchange', () => EC.go(location.hash.slice(1)));
EC.go(location.hash.slice(1) || 'calc');
})();
