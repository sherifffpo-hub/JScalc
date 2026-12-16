/* Shell: app switching, angle mode, hash routing. */
(function(){
'use strict';
const {$, $$} = EC;
const TITLES = {study: 'Study life', calendar: 'Calendar', home: 'Home', tasks: 'Tasks', courses: 'Courses', focus: 'Focus', stats: 'Stats', room: 'Study room', projects: 'Projects', hub: 'Calculator & tools', me: 'Me', calc: 'Calculator', graph: 'Function Graphs', solve: 'Equation Solver', circuit: 'Logic Circuit Simulator', elec: 'Electric Circuit Solver', notes: 'Notes', mech: 'Machine Design', tools: 'Engineering Tools', dev: 'Developer Tools', lab: 'Lab (MATLAB-style)', sim: 'Arduino Simulator'};
// the page itself never scrolls (focus changes could shift it and uncover the hidden keyboard sheet)
{ const mn = document.querySelector('main'); if (mn) mn.addEventListener('scroll', () => { if (mn.scrollTop) mn.scrollTop = 0; }); }
// icon-only buttons get a spoken name from their tooltip; their icons are hidden from screen readers
document.querySelectorAll('button[title]:not([aria-label])').forEach(b => { if (!/[A-Za-z0-9]{2,}/.test(b.textContent)) b.setAttribute('aria-label', b.title.replace(/\s*\([^)]*\)\s*$/, '')); });
document.querySelectorAll('button svg, .pal svg').forEach(s => s.setAttribute('aria-hidden', 'true'));
// skip link: focus the work area without touching the #app route in the URL
{ const sk = document.querySelector('.skip'); if (sk) sk.addEventListener('click', e => { e.preventDefault(); document.getElementById('main').focus(); }); }
// two groups on the side: "Calculator" (the engineering apps) and "Study life"; each opens as a mind map
const STUDY = new Set(['study', 'home', 'tasks', 'courses', 'calendar', 'focus', 'stats', 'room', 'projects', 'me']);
EC.go = app => {
  if (!TITLES[app]) app = 'calc';
  const cat = STUDY.has(app) ? 'study' : 'hub';
  // the study side needs an account: the first visit there asks for a name and a character
  if (cat === 'study' && app !== 'study' && EC.auth && !EC.auth.current() && EC.study){ EC.study.onboard(false, app); app = 'study'; }
  $$('#dock button').forEach(b => b.setAttribute('aria-current', b.dataset.app === app ? 'page' : 'false'));
  $$('#dock .cat').forEach(b => b.classList.toggle('on', b.dataset.app === cat));
  $$('#dock .branches').forEach(g => g.classList.toggle('open', g.dataset.cat === cat));
  document.body.classList.toggle('study', cat === 'study');
  $$('.view').forEach(s => s.classList.toggle('act', s.id === 'v-' + app));
  $('#title').textContent = TITLES[app]; $('#title').title = TITLES[app];
  EC.kb.hide();
  const tst = document.getElementById('toast'); if (tst) tst.classList.remove('show');
  if (location.hash !== '#' + app) history.replaceState(null, '', '#' + app);
  if (app === 'graph') EC.graph.refresh();
  if (app === 'circuit') EC.circuit.show();
  if (app === 'elec') EC.elec.show();
  if (app === 'notes') EC.notes.show();
  if (app === 'lab' && EC.lab) EC.lab.show();
  if (app === 'sim' && EC.sim) EC.sim.show();
  if (EC.study && EC.study.render) EC.study.render(app);
  if (app === 'room') EC.social.drawRoom();
  if (app === 'projects') EC.social.drawProjects();
  if (app === 'hub' || app === 'study') EC.social.drawMap(app);
  if (app === 'calc') setTimeout(() => $('#cinp').focus({preventScroll: true}), 0);
};
$('#dock').addEventListener('click', e => { const b = e.target.closest('[data-app]'); if (b) EC.go(b.dataset.app); });
$('#mebtn').addEventListener('click', () => EC.go('me'));
const ang = $('#angle');
const setAng = () => { ang.textContent = EC.angle.toUpperCase(); ang.classList.toggle('on', EC.angle === 'deg'); };
ang.addEventListener('click', () => { EC.angle = EC.angle === 'rad' ? 'deg' : 'rad'; EC.store.set('angle', EC.angle); setAng(); EC.graph.refresh(); });
setAng();
// day / night: the choice is remembered; night (deep space) is the default
const root = document.documentElement;
EC.theme = () => root.dataset.theme === 'light' ? 'light' : 'dark';
const applyTheme = t => { root.dataset.theme = t; const tc = document.getElementById('themecolor'); if (tc) tc.content = t === 'light' ? '#f3f2ed' : '#040507'; $('#theme').setAttribute('aria-pressed', String(t === 'light')); EC.fx.theme && EC.fx.theme(t); document.dispatchEvent(new CustomEvent('ec-theme', {detail: t})); EC.graph && EC.graph.refresh(); };
applyTheme(EC.store.get('theme', 'dark') === 'light' ? 'light' : 'dark');
$('#theme').addEventListener('click', () => { const t = EC.theme() === 'light' ? 'dark' : 'light'; EC.store.set('theme', t); applyTheme(t); });
const snd = $('#sndb');
const setSnd = () => snd.setAttribute('aria-pressed', String(!EC.fx.muted));
snd.addEventListener('click', () => { EC.fx.muted = !EC.fx.muted; setSnd(); if (!EC.fx.muted) EC.fx.chime(); });
setSnd();
// Hardware keys: the device's buttons arrive as F13–F17 (see the assembly guide, config.txt).
// e.code is used because the compositor may give these keys other names in e.key.
// F16 (CIRC) toggles between the logic simulator and the electric-circuit solver.
const HWKEYS = {F13: 'calc', F14: 'graph', F15: 'solve', F16: 'circuit', F17: 'tools'};
document.addEventListener('keydown', e => { let a = HWKEYS[e.code]; if (!a) return; e.preventDefault(); if (a === 'circuit' && document.querySelector('#v-circuit.act')) a = 'elec'; EC.go(a); });
window.addEventListener('hashchange', () => EC.go(location.hash.slice(1)));
EC.go(location.hash.slice(1) || 'calc');
})();
