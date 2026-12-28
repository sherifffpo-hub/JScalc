/* Lab screen: a MATLAB-style workspace. Editor with .m files, Command Window, Figures and Workspace.
   Code runs in a Web Worker (js/ml-worker.js) so the page stays responsive and Stop can end an endless loop.
   Code that calls input() runs on the page (a worker cannot wait for the user); the workspace moves with it. */
(function(){
'use strict';
const {$, esc} = EC;
const v = $('#v-lab'); if (!v) return;
const VER = ((document.currentScript && document.currentScript.src || '').match(/\?v=[^&#]+/) || [''])[0];

const DEMO = `% demo.m: press Run (F5). Sections start with %% (Ctrl+Enter runs the one with the cursor).
%% Matrices
A = magic(4)
x = A(2,:) * 2
%% A plot
t = linspace(0, 10, 500);
y = exp(-0.3*t) .* sin(2*t);
plot(t, y, 'LineWidth', 1.5); grid on
title('Damped sine'); xlabel('t'); ylabel('y')
%% Call a function from myfun.m
[m, s] = myfun(y)
`;
const MYFUN = `function [m, s] = myfun(v)
%MYFUN  Mean and standard deviation of a vector.
    m = mean(v);
    s = std(v);
end
`;
const EXAMPLES = {
  'Line plot': `x = linspace(0, 2*pi, 200);
plot(x, sin(x), 'LineWidth', 1.5); hold on
plot(x, cos(x), '--r'); hold off
grid on; legend('sin', 'cos'); title('Sine and cosine'); xlabel('x'); ylabel('y')`,
  '3-D surface': `[X, Y] = meshgrid(-2:0.15:2);
Z = X .* exp(-X.^2 - Y.^2);
surf(X, Y, Z); colorbar
title('z = x e^{-x^2-y^2}'); xlabel('x'); ylabel('y'); zlabel('z')
% drag the figure to rotate it`,
  'Linear system': `A = [4 -2 1; -2 4 -2; 1 -2 4];
b = [11; -16; 17];
x = A \\ b
residual = norm(A*x - b)
[V, D] = eig(A)
detA = det(A)
invA = inv(A)`,
  'ODE (ode45)': `% Van der Pol oscillator
f = @(t, y) [y(2); (1 - y(1)^2)*y(2) - y(1)];
[t, y] = ode45(f, [0 20], [2; 0]);
subplot(2, 1, 1); plot(t, y(:,1)); grid on
title('Van der Pol, \\mu = 1'); xlabel('t'); ylabel('y_1')
subplot(2, 1, 2); plot(y(:,1), y(:,2)); grid on
title('Phase plane'); xlabel('y_1'); ylabel('y_2')`,
  'Symbolic math': `syms x
f = x^3 - 6*x^2 + 11*x - 6;
df = diff(f)
F = int(f)
r = solve(f == 0, x)
factor(f)
taylor(exp(x), x, 'Order', 5)
fplot(f, [0 4]); grid on; title(['f(x) = ' char(f)])`,
  'Differential equation (dsolve)': `% mass, spring and damper: m = 1, c = 2, k = 5
syms y(t)
Dy = diff(y, t);
ode = diff(y, t, 2) + 2*Dy + 5*y == 0
ySol(t) = dsolve(ode, [y(0) == 1, Dy(0) == 0])
fplot(ySol(t), [0 5]); grid on; xlabel('t'); ylabel('y')
check = simplify(subs(diff(y, t, 2) + 2*Dy + 5*y, y, ySol(t)))`,
  'Control: step & Bode': `G = tf(10, [1 2 10])
T = feedback(G, 1)
info = stepinfo(T)
[Gm, Pm, Wcg, Wcp] = margin(G)
figure; step(T); grid on
figure; bode(G); grid on`,
  'FFT spectrum': `Fs = 1000; t = 0:1/Fs:1-1/Fs;
rng(0); x = sin(2*pi*50*t) + 0.5*sin(2*pi*120*t) + 0.2*randn(size(t));
L = numel(x); Y = fft(x);
P = abs(Y/L); P = P(1:L/2+1); P(2:end-1) = 2*P(2:end-1);
f = Fs*(0:L/2)/L;
subplot(2, 1, 1); plot(t(1:200), x(1:200)); title('Signal'); xlabel('t (s)')
subplot(2, 1, 2); plot(f, P); grid on
title('Single-sided spectrum'); xlabel('f (Hz)'); ylabel('|P(f)|')`,
  'Curve fitting': `rng(1); x = 0:0.5:10;
y = 3*exp(-0.4*x) + 0.1*randn(size(x));
p = polyfit(x, y, 3)
model = @(b, x) b(1)*exp(-b(2)*x);
b = lsqcurvefit(model, [1 1], x, y)
xx = linspace(0, 10, 200);
plot(x, y, 'o', xx, polyval(p, xx), '-', xx, model(b, xx), '--'); grid on
legend('data', 'cubic polyfit', 'exp fit'); title('Curve fitting')`,
  'Contour & gradient': `[X, Y] = meshgrid(-2:0.2:2);
Z = X .* exp(-X.^2 - Y.^2);
[DX, DY] = gradient(Z, 0.2);
contour(X, Y, Z, 10); hold on
quiver(X, Y, DX, DY); hold off
title('Contours and gradient'); axis equal`,
  'Statistics': `rng(1); data = randn(1000, 1)*2 + 5;
fprintf('mean = %.3f, std = %.3f, median = %.3f\\n', mean(data), std(data), median(data));
histogram(data, 30); grid on; title('Histogram of 1000 samples')`,
  'Strings, cells, structs': `s.name = 'Motor'; s.power = 1.5; s.rpm = [1450 2900];
disp(s)
names = {'R1', 'R2', 'C1'}; vals = [100 220 1e-6];
for k = 1:numel(names)
    fprintf('%-3s = %g\\n', names{k}, vals(k));
end
msg = sprintf('%d parts, total R = %g ohm', numel(names), sum(vals(1:2)))
words = strsplit(upper(msg), ' ')`,
  'Ask for input': `n = input('How many terms? ');
k = 1:n;
approx = 4*sum((-1).^(k+1) ./ (2*k - 1));
fprintf('pi is about %.8f after %d terms\\n', approx, n);`
};

/* ---------- state ---------- */
const S = (() => {
  const s = EC.store.get('lab', null);
  if (s && s.files && typeof s.files === 'object' && Object.keys(s.files).length) return {files: s.files, cur: s.files[s.cur] != null ? s.cur : Object.keys(s.files)[0], hist: Array.isArray(s.hist) ? s.hist.slice(-200) : [], tab: s.tab || 'cmd', side: s.side || 'fig'};
  return {files: {'demo.m': DEMO, 'myfun.m': MYFUN}, cur: 'demo.m', hist: [], tab: 'cmd', side: 'fig'};
})();
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => EC.store.set('lab', S), 300); };

v.innerHTML = `
<div class="labbar">
  <button class="btn sm pri" id="lrun" title="Run the file (F5)"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>Run</button>
  <button class="btn sm" id="lsec" title="Run the section at the cursor (Ctrl+Enter)">Run section</button>
  <button class="btn sm" id="lstop" disabled title="Stop the running code"><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>Stop</button>
  <select class="inp lsel" id="lex" aria-label="Examples"><option value="">Examples…</option>${Object.keys(EXAMPLES).map(k => `<option>${esc(k)}</option>`).join('')}</select>
  <button class="btn sm" id="lclc" title="Clear the Command Window (clc)">Clear</button>
  <button class="btn sm" id="lclr" title="Clear all variables (clear)">Clear vars</button>
  <button class="btn sm" id="lopen" title="Open .m files from this device">Open</button>
  <button class="btn sm" id="lsave" title="Download the current file">Download</button>
  <button class="btn sm" id="lhelp" title="Quick guide">Help</button>
  <span class="lstat" id="lstat" role="status">Ready</span>
  <input type="file" id="lfile" accept=".m,.txt,text/plain" multiple hidden>
</div>
<div class="tabs ltabs" role="tablist">
  <button role="tab" data-ltab="cmd">Command</button><button role="tab" data-ltab="editor">Editor</button><button role="tab" data-ltab="fig">Figures</button><button role="tab" data-ltab="ws">Workspace</button>
</div>
<div class="labgrid">
  <div class="lpane led" data-pane="editor">
    <div class="lfiles" id="lfiles" role="tablist" aria-label="Files"></div>
    <div class="ledit"><div id="lsrc"></div></div><div class="dbstat" id="lstb"><button data-er="1" data-ed="errors" title="Show the list of errors (F8 goes to the next)" disabled>No errors</button><span class="dbsp"></span><button data-ed="format" title="Tidy the indentation (Ctrl+K, Ctrl+D)">Format</button><button data-ed="find" title="Find and replace (Ctrl+F)">Find</button><span data-ln="1">Ln 1, Col 1</span></div>
  </div>
  <div class="lpane lcmdp" data-pane="cmd">
    <div class="lph">Command Window</div>
    <div class="lout" id="lout" role="log" aria-live="polite" tabindex="0"></div>
    <div class="lin"><span aria-hidden="true">&gt;&gt;</span><textarea id="lcmd" rows="1" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Command"></textarea></div>
  </div>
  <div class="lpane lside" data-pane="fig">
    <div class="lph lsideh"><div class="lsidetabs"><button data-side="fig">Figures</button><button data-side="ws">Workspace</button></div><span class="lfigbar" id="lfigbar"></span></div>
    <div class="lfigw" id="lfigw"><canvas id="lcv" aria-label="Figure"></canvas><div class="lcoord" id="lcoord"></div><div class="lnofig" id="lnofig">No figures yet. Try <code>plot(sin(0:0.1:10))</code> or <code>surf(peaks)</code>.</div></div>
    <div class="lws" id="lws" hidden></div>
  </div>
</div>`;

const out = $('#lout'), cmd = $('#lcmd'), src = $('#lsrc'), stat = $('#lstat');
const cv = $('#lcv'), figw = $('#lfigw'), figbar = $('#lfigbar'), wsBox = $('#lws'), coord = $('#lcoord'), nofig = $('#lnofig');

/* ---------- syntax colouring ---------- */
const KW = new Set('break case catch classdef continue else elseif end for function global if otherwise parfor persistent return spmd switch try while'.split(' '));
/* ---------- files ---------- */
const validName = n => /^[A-Za-z]\w{0,62}\.m$/.test(n);
function renderFiles(){
  $('#lfiles').innerHTML = Object.keys(S.files).map(n => `<span class="lft${n === S.cur ? ' on' : ''}"><button role="tab" aria-selected="${n === S.cur}" data-f="${esc(n)}" title="Double-click to rename">${esc(n)}</button><button class="x" data-del="${esc(n)}" aria-label="Close ${esc(n)}" title="Delete this file">×</button></span>`).join('') + `<button class="lnew" id="lnew" title="New file" aria-label="New file">+</button>`;
}
function openFile(n){ S.cur = n; src.value = S.files[n]; renderFiles(); save(); }
function newFile(name, text){
  let n = name || prompt('New file name (for example myscript.m):', 'untitled.m'); if (!n) return;
  n = n.trim(); if (!/\.m$/.test(n)) n += '.m';
  if (!validName(n)){ EC.toast && EC.toast('A file name starts with a letter and uses letters, digits and _'); return; }
  if (S.files[n] != null && text == null && !confirm(`${n} exists. Replace it?`)) return;
  S.files[n] = text != null ? text : ''; openFile(n);
}
$('#lfiles').addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (d){ const n = d.dataset.del; if (!confirm(`Delete ${n}?`)) return; delete S.files[n]; if (!Object.keys(S.files).length) S.files['untitled.m'] = ''; if (S.cur === n) S.cur = Object.keys(S.files)[0]; openFile(S.cur); return; }
  const f = e.target.closest('[data-f]'); if (f){ openFile(f.dataset.f); return; }
  if (e.target.closest('#lnew')) newFile();
});
$('#lfiles').addEventListener('dblclick', e => {
  const f = e.target.closest('[data-f]'); if (!f) return;
  const o = f.dataset.f; let n = prompt('Rename file:', o); if (!n || n === o) return; if (!/\.m$/.test(n)) n += '.m';
  if (!validName(n) || S.files[n] != null){ EC.toast && EC.toast('That name cannot be used'); return; }
  const files = {}; for (const [k, t] of Object.entries(S.files)) files[k === o ? n : k] = t; S.files = files; if (S.cur === o) S.cur = n; openFile(S.cur);
});

/* ---------- editor keys ---------- */
EC.codeEditor(src, {label: 'Editor', lang: 'mat', fresh: true, status: $('#lstb'), format: EC.codesense.mat.format, hint: '% MATLAB code',
  env: () => ({names, help, vars: wsVars, files: S.files}),
  check: async t => { if (!t.trim()) return []; await parser(); try { EC.ml.parse(t); return []; } catch (e){ return [EC.codesense.mat.place(t, String(e.message))]; } }});
/* only the reader of the engine is needed to find mistakes while typing */
let help = {}, parsing = null;
const parser = () => EC.ml && EC.ml.parse ? Promise.resolve() : parsing || (parsing = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/ml.js' + VER; s.onload = ok; s.onerror = () => { parsing = null; no(new Error('ml.js')); }; document.head.appendChild(s); }));
src.addEventListener('input', () => { S.files[S.cur] = src.value; save(); });
src.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')){ e.preventDefault(); EC.store.set('lab', S); EC.toast && EC.toast(`${S.cur} saved`); } });

/* ---------- command window ---------- */
const MAXN = 1500;
function print(s, cls){
  if (!s) return;
  const near = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
  const last = out.lastChild;
  if (!cls && last && last.nodeType === 3) last.appendData(s);
  else if (cls){ const e = document.createElement('span'); e.className = cls; e.textContent = s; out.appendChild(e); }
  else out.appendChild(document.createTextNode(s));
  while (out.childNodes.length > MAXN) out.removeChild(out.firstChild);
  if (near) out.scrollTop = out.scrollHeight;
}
const echo = s => print('>> ' + s + '\n', 'echo');
function cmdHeight(){ cmd.style.height = 'auto'; cmd.style.height = Math.min(160, cmd.scrollHeight) + 'px'; }
let hi = -1, draft = '';
cmd.addEventListener('input', cmdHeight);
cmd.addEventListener('keydown', e => {
  const t = cmd.value, first = !t.slice(0, cmd.selectionStart).includes('\n'), last = !t.slice(cmd.selectionEnd).includes('\n');
  if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); if (busy){ flashBusy(); return; } const c = t.replace(/\s+$/, ''); cmd.value = ''; cmdHeight(); hi = -1; submit(c); }
  else if (e.key === 'ArrowUp' && first && S.hist.length){ e.preventDefault(); if (hi < 0){ draft = t; hi = S.hist.length; } const pre = draft.trim(); let k = hi - 1; while (k >= 0 && pre && !S.hist[k].startsWith(pre)) k--; if (k >= 0){ hi = k; cmd.value = S.hist[k]; cmdHeight(); } }
  else if (e.key === 'ArrowDown' && last && hi >= 0){ e.preventDefault(); const pre = draft.trim(); let k = hi + 1; while (k < S.hist.length && pre && !S.hist[k].startsWith(pre)) k++; if (k < S.hist.length){ hi = k; cmd.value = S.hist[k]; } else { hi = -1; cmd.value = draft; } cmdHeight(); }
  else if (e.key === 'Escape'){ cmd.value = ''; hi = -1; cmdHeight(); }
  else if (e.key === 'Tab' && !e.shiftKey){ e.preventDefault(); complete(); }
});
function complete(){
  const pos = cmd.selectionStart, before = cmd.value.slice(0, pos), m = before.match(/[A-Za-z_]\w*$/); if (!m) return;
  const w = m[0], pool = new Set([...wsVars.map(x => x.name), ...Object.keys(S.files).map(f => f.replace(/\.m$/, '')), ...names, ...KW]);
  const c = [...pool].filter(n => n.startsWith(w)).sort(); if (!c.length) return;
  let p = c[0]; for (const n of c) while (!n.startsWith(p)) p = p.slice(0, -1);
  if (p.length > w.length){ cmd.setRangeText(p.slice(w.length), pos, pos, 'end'); }
  else if (c.length > 1){ print(c.slice(0, 60).join('  ') + (c.length > 60 ? `  … (${c.length})` : '') + '\n', 'hint'); }
}
out.addEventListener('click', () => { if (!getSelection().toString()) cmd.focus({preventScroll: true}); });

/* ---------- running ---------- */
let W = null, noWorker = typeof Worker === 'undefined', busy = false, job = null, page = null, names = [], wsVars = [], figsChanged = false, t0 = 0, dumpWait = null;
const setBusy = b => { busy = b; $('#lstop').disabled = !b || !W; $('#lrun').disabled = b; $('#lsec').disabled = b; stat.textContent = b ? 'Busy…' : 'Ready'; stat.classList.toggle('busy', b); };
const flashBusy = () => { stat.classList.remove('flash'); void stat.offsetWidth; stat.classList.add('flash'); };
function startWorker(){
  if (W || noWorker) return W;
  try { W = new Worker('js/ml-worker.js' + VER); }
  catch (e){ noWorker = true; W = null; return null; }
  let ready = false;
  W.onmessage = e => { if (e.data.type === 'ready') ready = true; onMsg(e.data); };
  W.onerror = e => {
    e.preventDefault && e.preventDefault();
    if (!ready){ // the worker could not start (opened from a file, or blocked): run on the page instead
      noWorker = true; try { W.terminate(); } catch (x){} W = null;
      if (job){ const j = job; job = null; runPage(j); }
    } else { print(`Internal error: ${e.message || e}\n`, 'err'); if (busy) setBusy(false); }
  };
  return W;
}
const LIBS = ['ml.js', 'ml-num.js', 'ml-more.js', 'ml-plot.js', 'ml-sym.js', 'ml-ode.js', 'ml-ctrl.js', 'ml-host.js'];
let loading = null;
function loadEngine(){
  if (EC.mlHost && EC.ml && EC.ml.Interp) return Promise.resolve();
  if (loading) return loading;
  const one = f => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'js/' + f + VER; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + f)); document.head.appendChild(s); });
  loading = LIBS.reduce((p, f) => p.then(() => one(f)), window.nerdamer ? Promise.resolve() : one('../vendor/nerdamer.min.js'));
  return loading;
}
function pageHost(){
  if (!page){ page = EC.mlHost(m => onMsg(m), {maxSteps: 5e6, input: q => { const r = prompt(q || 'Input:'); return r; }}); names = page.names(); help = EC.ml.HELP || help; }
  return page;
}
const INP = /\b(input|inputdlg|keyboard)\s*\(|^\s*input\s+'/m;
const needsPage = j => { const t = j.text || j.src || ''; return INP.test(t) || Object.entries(j.files || {}).some(([n, f]) => INP.test(f) && new RegExp('\\b' + n.replace(/\.m$/, '') + '\\b').test(t)); };
function charWidth(){ const r = out.clientWidth - 16; return Math.max(40, Math.min(200, Math.floor(r / 7.9))); }
function run(j){
  if (busy){ flashBusy(); return; }
  j.files = Object.assign({}, S.files); j.width = charWidth(); j.id = Date.now();
  job = j; figsChanged = false; t0 = performance.now(); setBusy(true);
  if (noWorker || needsPage(j)) return runPage(j);
  const w = startWorker(); if (!w) return runPage(j);
  w.postMessage({type: 'run', id: j.id, src: j.src, file: j.file, files: j.files, width: j.width});
}
async function runPage(j){
  job = j; setBusy(true);
  try { await loadEngine(); } catch (e){ print(e.message + '\n', 'err'); setBusy(false); job = null; return; }
  const h = pageHost();
  if (W){ // bring the worker's variables here first
    const vars = await new Promise(ok => { dumpWait = ok; W.postMessage({type: 'dump'}); setTimeout(() => { if (dumpWait === ok){ dumpWait = null; ok(null); } }, 3000); });
    if (vars) h.handle({type: 'load', vars: vars.vars, globals: vars.globals});
  }
  setTimeout(() => {
    h.handle({type: 'run', id: j.id, src: j.src, file: j.file, files: j.files, width: j.width});
    if (W){ const ip = h.ip; try { W.postMessage({type: 'load', vars: [...ip.base.vars.entries()], globals: [...ip.globals.entries()]}); } catch (e){} }
  }, 30);
}
function onMsg(m){
  switch (m.type){
    case 'ready': names = m.names || names; help = m.help || help; break;
    case 'out': print(m.s, m.err ? 'err' : ''); break;
    case 'clc': out.textContent = ''; break;
    case 'figs': for (const f of m.figs){ const old = FIGS.get(f.id); if (old) f.axes.forEach((ax, k) => { if (old.axes[k] && old.axes[k].userView && ax.view && JSON.stringify(old.axes[k].origView) === JSON.stringify(ax.view)){ ax.origView = ax.view; ax.view = old.axes[k].view; ax.userView = true; } }); FIGS.set(f.id, f); curFig = f.id; } figsChanged = true; if (S.side !== 'fig' && !mobile()){ S.side = 'fig'; layout(); } renderFig(); break;
    case 'close': for (const id of m.ids) FIGS.delete(id); if (!FIGS.has(curFig)) curFig = FIGS.size ? [...FIGS.keys()].pop() : null; renderFig(); break;
    case 'save': setTimeout(() => savePNG(m.name), 50); break;
    case 'ws': wsVars = m.vars || []; renderWS(); break;
    case 'dump': if (dumpWait){ const f = dumpWait; dumpWait = null; f(m); } break;
    case 'done': {
      const j = job; job = null; setBusy(false);
      const dt = performance.now() - t0; if (dt > 1500) stat.textContent = `Ready (${(dt / 1000).toFixed(1)} s)`;
      if (figsChanged && mobile() && (S.tab === 'cmd' || S.tab === 'editor') && j && !j.quiet){ S.tab = 'fig'; S.side = 'fig'; layout(); }
      if (j && j.then) j.then(m.ok);
      break;
    }
  }
}
function submit(c){
  if (!c.trim()){ print('>> \n', 'echo'); return; }
  echo(c);
  if (S.hist[S.hist.length - 1] !== c){ S.hist.push(c); if (S.hist.length > 200) S.hist.shift(); save(); }
  if (/^\s*clc\s*;?\s*$/.test(c)){ out.textContent = ''; return; }
  run({src: c, text: c});
}
function stop(){
  if (!busy || !W) return;
  try { W.terminate(); } catch (e){} W = null; job = null; dumpWait = null;
  setBusy(false); print('Operation terminated by user. The workspace was cleared.\n', 'err');
  wsVars = []; renderWS();
}
const isFuncFile = t => { const s = t.replace(/^\s*(%[^\n]*\n|\s*\n)*/, ''); return /^\s*function\b/.test(s); };
function runFile(){
  S.files[S.cur] = src.value; EC.store.set('lab', S);
  const base = S.cur.replace(/\.m$/, '');
  echo(base);
  if (isFuncFile(src.value)) run({src: base, text: src.value, usesFiles: true});
  else run({file: S.cur, text: src.value, usesFiles: true});
}
function sectionAt(){
  const lines = src.value.split('\n'), cur = src.line - 1;
  let a = cur; while (a > 0 && !/^\s*%%/.test(lines[a])) a--;
  let b = cur + 1; while (b < lines.length && !/^\s*%%/.test(lines[b])) b++;
  return lines.slice(a, b).join('\n');
}
function runSection(){ const t = sectionAt(); if (!t.trim()) return; const first = t.split('\n')[0].trim(); echo(/^%%/.test(first) ? first : '% section'); run({src: t, text: t}); }
function runSelection(){ const t = src.selected; if (!t.trim()) return runSection(); echo(t.split('\n')[0] + (t.includes('\n') ? ' …' : '')); run({src: t, text: t}); }

$('#lrun').addEventListener('click', runFile);
$('#lsec').addEventListener('click', runSection);
$('#lstop').addEventListener('click', stop);
$('#lclc').addEventListener('click', () => { out.textContent = ''; cmd.focus(); });
$('#lclr').addEventListener('click', () => { if (busy) return flashBusy(); echo('clear'); if (W) W.postMessage({type: 'clearws'}); if (page) page.handle({type: 'clearws'}); if (!W && !page){ wsVars = []; renderWS(); } });
$('#lex').addEventListener('change', e => {
  const k = e.target.value; e.target.value = ''; if (!k) return;
  const n = 'ex_' + k.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '.m';
  S.files[n] = `% ${k}\n` + EXAMPLES[k] + '\n'; openFile(n);
  if (mobile() && S.tab !== 'editor'){ S.tab = 'editor'; layout(); }
  runFile();
});
$('#lopen').addEventListener('click', () => $('#lfile').click());
$('#lfile').addEventListener('change', async e => {
  for (const f of e.target.files){ let n = f.name.replace(/[^\w.]/g, '_'); if (!/\.m$/.test(n)) n = n.replace(/\.\w*$/, '') + '.m'; if (!/^[A-Za-z]/.test(n)) n = 'f' + n; S.files[n] = await f.text(); S.cur = n; }
  e.target.value = ''; openFile(S.cur);
});
$('#lsave').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([src.value], {type: 'text/plain'})); a.download = S.cur; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
$('#lhelp').addEventListener('click', () => {
  print(`JScalc Lab: MATLAB-style code runs here, on your device.
  Keys: F5 run file · Ctrl+Enter run section (%%) · F9 run selection · Tab complete · ↑/↓ history · Ctrl+/ comment
  Editor: Ctrl+Space suggestions · Ctrl+F find · Ctrl+K Ctrl+D format · Ctrl+D copy line · Alt+↑/↓ move line · F8 next error
  Language: matrices, ranges, end, logical indexing, if/for/while/switch/try, functions in .m files, local and
    nested functions, anonymous functions @(x), cells {}, structs, strings "" and '', varargin/varargout, global.
  Library (type help name): elementary math, linear algebra (inv det eig svd lu qr chol expm pinv rank null…),
    polynomials, interpolation (interp1 spline pchip interp2), integration (integral integral2 trapz),
    optimisation (fzero fminsearch fminbnd fsolve lsqcurvefit), ODEs (ode45 ode23), FFT and filters,
    statistics, random numbers (rng rand randn randi), strings, regexp, cellfun, sprintf/fprintf.
  Plots: plot plot3 scatter bar histogram stem stairs area pie errorbar quiver polarplot fplot
    surf mesh contour contourf imagesc, subplot, hold, legend, axis, colormap, colorbar, view.
  Symbolic (syms x): diff int solve dsolve simplify expand factor subs limit taylor laplace ilaplace vpa.
  Control: tf zpk ss pid feedback series parallel step impulse lsim bode margin nyquist rlocus pzmap c2d.
  Not here: Simulink, App Designer, toolboxes beyond the ones above, file and network I/O, classdef.
`, 'hint');
});
function mobile(){ return matchMedia('(max-width:760px),(orientation:portrait) and (max-width:900px)').matches; }
document.addEventListener('keydown', e => {
  if (!v.classList.contains('act')) return;
  if (e.key === 'F5'){ e.preventDefault(); runFile(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && src.contains(document.activeElement)){ e.preventDefault(); runSection(); }
  else if (e.key === 'F9'){ e.preventDefault(); runSelection(); }
  else if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && busy && !getSelection().toString()){ e.preventDefault(); stop(); }
});

/* ---------- layout and tabs ---------- */
function layout(){
  const m = mobile();
  v.querySelectorAll('[data-ltab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ltab === S.tab)));
  v.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === S.side)));
  const side = m ? (S.tab === 'ws' ? 'ws' : 'fig') : S.side;
  v.querySelectorAll('.lpane').forEach(p => p.classList.toggle('on', !m || p.dataset.pane === (S.tab === 'ws' ? 'fig' : S.tab)));
  figw.hidden = side !== 'fig'; wsBox.hidden = side !== 'ws'; figbar.hidden = side !== 'fig';
  requestAnimationFrame(() => { renderFig(); });
  save();
}
v.querySelector('.ltabs').addEventListener('click', e => { const b = e.target.closest('[data-ltab]'); if (!b) return; S.tab = b.dataset.ltab; if (S.tab === 'ws' || S.tab === 'fig') S.side = S.tab; layout(); if (S.tab === 'cmd') cmd.focus({preventScroll: true}); });
v.querySelector('.lsidetabs').addEventListener('click', e => { const b = e.target.closest('[data-side]'); if (!b) return; S.side = b.dataset.side; layout(); });

/* ---------- workspace ---------- */
function renderWS(){
  if (!wsVars.length){ wsBox.innerHTML = '<p class="lnone">The workspace is empty.</p>'; return; }
  wsBox.innerHTML = `<table class="t lwst"><thead><tr><th>Name</th><th>Value</th><th>Size</th><th>Class</th></tr></thead><tbody>${wsVars.map(x => `<tr data-v="${esc(x.name)}" tabindex="0"><td>${esc(x.name)}</td><td>${esc(x.value)}</td><td>${esc(x.size)}</td><td>${esc(x.cls)}</td></tr>`).join('')}</tbody></table>`;
}
wsBox.addEventListener('click', e => { const r = e.target.closest('[data-v]'); if (!r || busy) return; if (mobile()){ S.tab = 'cmd'; layout(); } submit(r.dataset.v); });
wsBox.addEventListener('keydown', e => { if (e.key === 'Enter'){ const r = e.target.closest('[data-v]'); if (r && !busy) submit(r.dataset.v); } });

/* ---------- figures ---------- */
const FIGS = new Map(); let curFig = null, maps = [], drag = null, raf = 0;
function renderFig(){
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const ids = [...FIGS.keys()].sort((a, b) => a - b);
    figbar.innerHTML = ids.map(id => { const f = FIGS.get(id); return `<button data-fig="${id}" aria-pressed="${id === curFig}" title="${esc(f.name || 'Figure ' + id)}">${esc(f.name ? f.name : 'Figure ' + id)}</button>`; }).join('') + (ids.length ? `<button data-png title="Save the figure as a PNG image">PNG</button><button data-fclose title="Close this figure" aria-label="Close figure">×</button>` : '');
    const f = FIGS.get(curFig);
    nofig.hidden = !!f; cv.hidden = !f;
    if (!f || figw.hidden) return;
    const w = figw.clientWidth, h = figw.clientHeight; if (w < 20 || h < 20) return;
    maps = EC.labFig.draw(cv, f, w, h);
  });
}
figbar.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.fig){ curFig = +b.dataset.fig; renderFig(); }
  else if (b.hasAttribute('data-png')) savePNG();
  else if (b.hasAttribute('data-fclose') && curFig != null){ const id = curFig; if (busy) return flashBusy(); run({src: `close(${id})`, quiet: true}); }
});
function savePNG(name){
  const f = FIGS.get(curFig); if (!f) return;
  const c = document.createElement('canvas'); EC.labFig.draw(c, f, Math.max(640, figw.clientWidth), Math.max(480, figw.clientHeight));
  c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (name || `figure${curFig}`).replace(/\.(png|jpg|jpeg|pdf|fig|eps|svg)$/i, '') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
}
const ptIn = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function at(e){ const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
cv.addEventListener('pointerdown', e => {
  const [x, y] = at(e); const m = maps.find(q => ptIn(q.R, x, y) && q.info && q.info.three); if (!m) return;
  drag = {m, x, y, view: m.ax.view.slice()}; cv.setPointerCapture(e.pointerId); e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  const [x, y] = at(e);
  if (drag){
    const ax = drag.m.ax; if (!ax.userView){ ax.origView = ax.view.slice(); ax.userView = true; }
    ax.view = [drag.view[0] - (x - drag.x) * 0.6, Math.max(-90, Math.min(90, drag.view[1] + (y - drag.y) * 0.5))];
    coord.textContent = `Az: ${Math.round(((ax.view[0] % 360) + 540) % 360 - 180)}  El: ${Math.round(ax.view[1])}`; coord.hidden = false;
    renderFig(); return;
  }
  const m = maps.find(q => q.info && q.info.inv && ptIn(q.info.P, x, y));
  if (m){ const g = n => { const a = Math.abs(n); return a && (a < 1e-3 || a >= 1e5) ? n.toExponential(3) : +n.toPrecision(5) + ''; }; coord.textContent = `X: ${g(m.info.inv.x(x))}  Y: ${g(m.info.inv.y(y))}`; coord.hidden = false; }
  else if (!maps.some(q => q.info && q.info.three && ptIn(q.R, x, y))) coord.hidden = true;
  else { coord.textContent = 'Drag to rotate'; coord.hidden = false; }
});
const endDrag = () => { drag = null; };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('pointerleave', () => { if (!drag) coord.hidden = true; });
coord.hidden = true;
if (window.ResizeObserver) new ResizeObserver(() => renderFig()).observe(figw);
matchMedia('(max-width:760px),(orientation:portrait) and (max-width:900px)').addEventListener('change', layout);

/* ---------- start ---------- */
renderFiles(); src.value = S.files[S.cur]; renderWS();
print('JScalc Lab: MATLAB-style computing. Type a command below, or press Help.\n', 'hint');
layout();
EC.lab = {
  show(){ layout(); src.start(); if (!mobile() || S.tab === 'cmd') setTimeout(() => cmd.focus({preventScroll: true}), 0); if (!W && !noWorker) startWorker(); },
  run: (c, then) => new Promise(ok => { echo(c); run({src: c, text: c, then: r => { ok(r); if (then) then(r); }}); }),
  state: S
};
})();
