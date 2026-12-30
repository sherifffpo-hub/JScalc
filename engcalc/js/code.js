/* The Coding screen: write and run Python, JavaScript, web pages, C, C++, Java and C#.
   Programs of the first three run on the device in a closed box (js/codebox.js); the others are sent to Compiler Explorer (js/coderun.js).
   Projects are kept on the device under "code". EC.coding = {show, open(lang, name, files), state} */
(function(){
'use strict';
const {$, esc} = EC, X = EC.coderun, D = EC.codedata, root = $('#v-code'), L = X.LANGS;
let S = null, P = null, saveT = 0, full = false;
const save = now => { clearTimeout(saveT); const go = () => { saveT = 0; try { localStorage.setItem('ec.code', JSON.stringify(S)); full = false; } catch (e){ if (!full) EC.toast('The storage of this browser is full, so the last changes are not saved. Download the project or delete old ones', null, null, 8000); full = true; } }; if (now) go(); else saveT = setTimeout(go, 350); };
window.addEventListener('pagehide', () => { if (saveT) save(true); });
const LINKS = [['db', 'SQL'], ['lab', 'MATLAB'], ['sim', 'Arduino']];
const ICON = {run: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>'};

root.innerHTML = `<div class="tabs" id="cdt" role="tablist" aria-label="Language">${Object.entries(L).map(([k, v]) => `<button role="tab" data-l="${k}">${v.name}</button>`).join('')}<span class="cdsep" aria-hidden="true"></span>${LINKS.map(([k, n]) => `<button data-go="${k}" title="Opens the ${n === 'SQL' ? 'Database' : n === 'MATLAB' ? 'Lab' : 'Arduino'} screen">${n} ↗</button>`).join('')}</div>
<div class="dbbar cdbar"><button class="btn sm pri" id="cdrun" title="Run (F5 or Ctrl+Enter)">${ICON.run}Run</button><button class="btn sm" id="cdstop" disabled>${ICON.stop}Stop</button>
 <select class="inp" id="cdex" aria-label="Examples"></select><button class="btn sm" id="cdnew">New</button><button class="btn sm" id="cdlist" aria-expanded="false">Projects</button><button class="btn sm" id="cdopen" title="Open files from this device into the project">Open</button><button class="btn sm" id="cdsave" title="Download the project">Download</button><input type="file" id="cdfile" multiple hidden><span class="dbsp"></span><span class="mut cdname" id="cdname"></span></div>
<div class="dbfiles" id="cdbox" hidden></div>
<div class="cdw" id="cdw"><div class="cded"><div class="lfiles" id="cdfs" role="tablist" aria-label="Files"></div><div class="cdhosts" id="cdhosts"></div><div class="dbstat" id="cdstat"><button data-er="1" data-ed="errors" title="Show the list of errors (F8 goes to the next)" disabled>No errors</button><span class="cdrun" data-run="1"></span><span class="dbsp"></span><button data-ed="format" title="Tidy the spaces, lines and indentation (Ctrl+K, Ctrl+D)">Format</button><button data-ed="find" title="Find and replace (Ctrl+F)">Find</button><span data-ln="1">Ln 1, Col 1</span></div></div>
 <div class="dbsplit cdsplit" id="cdsplit" role="separator" aria-orientation="vertical" aria-label="Editor width" tabindex="0"></div>
 <div class="cdout"><div class="lph"><b id="cdoh">Output</b><span class="cdold" id="cdold" hidden title="The program has changed since it ran. Run it again to see the new result">from the last run</span><span class="cdwhere" id="cdwhere"></span><span class="lstat" id="cdst" role="status">Ready</span><button class="btn sm" id="cdclr">Clear</button></div>
  <div class="cdpage" id="cdpage" hidden></div>
  <label class="cdin" id="cdinw" hidden><span>Input: what the program will read, one line for each value</span><textarea class="inp mono" id="cdin" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Empty. For example: 12 5"></textarea></label>
  <div class="lout" id="cdo" role="log" aria-live="polite" tabindex="0"></div>
  <form class="lin" id="cdask" hidden><span aria-hidden="true">›</span><input id="cdans" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Answer"><button class="btn sm pri">Enter</button></form></div></div>`;
const out = $('#cdo'), st = $('#cdst'), ask = $('#cdask'), ans = $('#cdans');

/* ---------- output: text only, never markup; "main.py:4" becomes a button to that line ---------- */
const PLACE = /\b([A-Za-z_][\w-]*\.(?:py|js|cpp|hpp|h|c|java|cs)):(\d+)|File "([A-Za-z_][\w-]*\.py)", line (\d+)/g;
const near = f => { const n = out.scrollHeight - out.scrollTop - out.clientHeight < 60; f(); while (out.childNodes.length > 4000) out.firstChild.remove(); if (n) out.scrollTop = out.scrollHeight; };
/* text waits a moment, so a program that prints fast draws once and not a thousand times */
let busy = false, Q = [], qt = 0; const pour = () => { clearTimeout(qt); qt = 0; const L = Q; Q = []; L.forEach(([s, k]) => put(s, k)); };
function print(s, k){ if (!s) return; const l = Q[Q.length - 1]; if (l && l[1] === k && l[0].length < 20000) l[0] += s; else Q.push([s, k]); if (!qt) qt = setTimeout(pour, 30); }
function put(s, k){
  near(() => { const last = out.lastChild; if (k !== 'err' || !P){ if (last && last.nodeType === 1 && last.dataset.k === (k || 'out') && last.textContent.length < 20000 && last.tagName === 'SPAN'){ last.firstChild.appendData(s); return; } const e = document.createElement('span'); e.dataset.k = k || 'out'; e.className = {in: 'cdi', hint: 'hint', ok: 'cdok'}[k] || ''; e.appendChild(document.createTextNode(s)); out.appendChild(e); return; }
    const e = document.createElement('span'); e.className = 'err'; let i = 0; for (const m of s.matchAll(PLACE)){ const f = m[1] || m[3], n = +(m[2] || m[4]); if (P.files[f] === undefined) continue; e.append(s.slice(i, m.index)); const b = document.createElement('button'); b.className = 'cdgo'; b.dataset.f = f; b.dataset.n = n; b.textContent = m[0]; b.title = 'Go to this line'; e.append(b); i = m.index + m[0].length; } e.append(s.slice(i)); out.appendChild(e); });
}
const line = (s, k) => { pour(); const t = out.textContent; put((t && !t.endsWith('\n') ? '\n' : '') + s + '\n', k || 'hint'); };
out.addEventListener('click', e => { const b = e.target.closest('.cdgo'); if (b){ openFile(b.dataset.f); ed().goLine(+b.dataset.n); } });
const clear = () => { Q = []; out.textContent = ''; ran = ''; stale(); };
/* what the program is doing: over the output and under the editor */
const tell = s => { st.textContent = s; root.querySelectorAll('[data-run]').forEach(e => { e.textContent = s === 'Ready' ? '' : s; }); };
/* the output belongs to the program as it was when it ran */
let ran = ''; const shot = p => p.id + JSON.stringify(p.files) + p.stdin, stale = () => { const o = !!ran && !!P && ran !== shot(P); $('#cdold').hidden = !o; out.classList.toggle('old', o); };
const setAsk = p => { pour(); ask.hidden = p === null; if (p !== null){ ans.value = ''; ans.placeholder = 'Type here, then Enter'; tell('Waiting for you'); ans.focus({preventScroll: true}); } };
$('#cdclr').addEventListener('click', clear);

/* ---------- editors: one for each kind of file, made when it is first needed ---------- */
const E = {}, BAR = $('#cdstat').innerHTML; let diag = {};
const kind = () => X.EDITOR[X.ext(P.open)] || 'txt', ed = () => E[kind()];
const spot = (t, n, col, toL, toC) => { const R = t.split('\n'); n = Math.max(1, Math.min(n, R.length)); let a = 0; for (let i = 0; i < n - 1; i++) a += R[i].length + 1; const r = R[n - 1]; if (col > 0 && col <= r.length){ const w = /^[\w$]+|^\S/.exec(r.slice(col - 1)); let to = a + col - 1 + (w ? w[0].length : 1); if (toL === n && toC > col) to = a + Math.min(r.length, toC - 1); return [a + col - 1, to]; } const s = r.length - r.trimStart().length; return [a + s, Math.max(a + s, a + r.trimEnd().length)]; };
async function check(text){
  const p = P, f = p.open, k = kind(), g = diag[f]; if (g && g.text === text) return g.list.map(d => { const [from, to] = spot(text, d.line, d.col); return {from, to, msg: d.msg, warn: d.warn}; });
  if (!text.trim() || (k !== 'py' && !(k === 'js' && X.ext(f) === 'js'))) return []; const r = await box.check(k === 'py' ? 'python' : 'js', f, text); if (!r || !r.length || P !== p || p.open !== f) return []; const [from, to] = spot(text, r[0], r[1], r[2], r[3]); return [{from, to, msg: String(r[4])}];
}
function editor(k){
  if (E[k]) return E[k]; const h = document.createElement('div'), own = document.createElement('div'); h.dataset.k = k; $('#cdhosts').appendChild(h); E[k] = h; own.className = 'dbstat'; own.innerHTML = BAR; h._bar = own; own.querySelector('[data-run]').textContent = st.textContent === 'Ready' ? '' : st.textContent;
  EC.codeEditor(h, {label: 'Program', lang: k, fresh: true, status: own, env: () => ({files: P ? P.files : {}}), run, format: EC.codesense.more[k].format, why: EC.codesense.more[k].why || (k === 'txt' ? () => 'This kind of file has no format' : k === 'html' ? () => 'Format does not change HTML yet, only spaces at the end of a line' : null), check});
  h.addEventListener('input', () => { if (!P) return; const v = h.value.slice(0, X.LIMIT.file); if (v === P.files[P.open]) return; P.files[P.open] = v; delete diag[P.open]; touched(); }); return h;
}
function paintEditor(){
  const k = kind(), h = editor(k); for (const x in E){ E[x].hidden = x !== k; } $('#cdstat').replaceChildren(h._bar); if (h._for !== P.id + P.open || h.value !== P.files[P.open]){ h._for = P.id + P.open; h.value = P.files[P.open]; } h.start(); h.recheck();
}

/* ---------- files and projects ---------- */
const kept = p => S.P.includes(p), title = p => kept(p) ? p.name : `${p.name} (example)`;
/* an example joins the projects with its first change */
function touched(){ P.at = Date.now(); if (!kept(P)){ if (S.P.length >= X.LIMIT.projects){ if (!P._told) EC.toast(FULL); Object.defineProperty(P, '_told', {value: 1, configurable: true}); } else { P.name = free(P.lang, P.name); S.P.push(P); S.last[P.lang] = P.id; $('#cdname').textContent = title(P); if (!$('#cdbox').hidden) paintList(); EC.toast(`Kept in Projects as “${P.name}”`, null, null, 2500); } } stale(); save(); }
const FULL = `There are ${X.LIMIT.projects} projects, which is the limit. Delete one first`, free = (lang, name) => { let n = name, k = 2; while (S.P.some(q => q.lang === lang && q.name === n)) n = `${name.slice(0, 36)} ${k++}`; return n; };
function paintFiles(){
  const main = L[P.lang].main, N = Object.keys(P.files).sort((a, b) => (b === main) - (a === main) || a.localeCompare(b));
  $('#cdfs').innerHTML = N.map(n => `<span class="lft${n === P.open ? ' on' : ''}"><button role="tab" aria-selected="${n === P.open}" data-f="${esc(n)}"${n === main ? ' title="The program starts here"' : ' title="Double-click to rename"'}>${esc(n)}</button>${n === main ? '' : `<button class="x" data-del="${esc(n)}" aria-label="Delete ${esc(n)}" title="Delete this file">×</button>`}</span>`).join('') + '<button class="lnew" data-new="1" title="New file" aria-label="New file">+</button>';
}
function openFile(n){ if (P.files[n] === undefined) return; P.open = n; paintFiles(); paintEditor(); save(); }
/* a small line for a name, in place of a browser window */
function nameRow(host, value, label, ok){
  const f = document.createElement('form'); f.className = 'cdnm'; const i = document.createElement('input'); i.className = 'inp'; i.value = value; i.setAttribute('aria-label', label); i.placeholder = label; i.autocomplete = 'off'; i.spellcheck = false; i.maxLength = 45; const b = document.createElement('button'); b.className = 'btn sm pri'; b.textContent = 'OK'; f.append(i, b); host.replaceWith(f); i.focus(); const dot = value.lastIndexOf('.'); i.setSelectionRange(0, dot > 0 ? dot : value.length); let over = false;
  const back = () => { if (over) return; over = true; paint(); }; f.addEventListener('submit', e => { e.preventDefault(); const r = ok(i.value); if (r){ EC.toast(r); i.focus(); return; } over = true; paint(); }); i.addEventListener('keydown', e => { if (e.key === 'Escape'){ e.stopPropagation(); back(); } }); f.addEventListener('focusout', () => setTimeout(() => { if (!f.contains(document.activeElement)) back(); }, 0));
}
const bad = () => `A file name is letters, digits, _ or -, and ends in ${L[P.lang].ext.concat(L[P.lang].data).map(x => '.' + x).join(', ')}`;
const addFile = v => { const n = X.cleanName(v, P.lang); if (!n) return bad(); if (P.files[n] !== undefined) return `${n} is there already`; if (Object.keys(P.files).length >= X.LIMIT.files) return `A project has up to ${X.LIMIT.files} files`; P.files[n] = ''; P.open = n; touched(); return ''; };
$('#cdfs').addEventListener('click', e => {
  const x = e.target.closest('[data-del]'), f = e.target.closest('[data-f]'), p = P; if (x){ const n = x.dataset.del, t = P.files[n]; delete P.files[n]; if (P.open === n) P.open = L[P.lang].main; touched(); paint(); EC.toast(`${n} deleted`, 'Undo', () => { if (p.files[n] === undefined) p.files[n] = t; save(); if (P === p) paint(); }); return; }
  if (f) return f.dataset.f === P.open ? 0 : openFile(f.dataset.f); const w = e.target.closest('[data-new]'); if (w) nameRow(w, '', `new file, such as part2.${L[P.lang].ext[0]}`, addFile);
});
$('#cdfs').addEventListener('dblclick', e => { const f = e.target.closest('[data-f]'); if (!f || f.dataset.f === L[P.lang].main) return; const o = f.dataset.f; nameRow(f.parentElement, o, 'file name', v => { const n = X.cleanName(v, P.lang); if (!n) return bad(); if (n === o) return ''; if (P.files[n] !== undefined) return `${n} is there already`; P.files[n] = P.files[o]; delete P.files[o]; if (P.open === o) P.open = n; touched(); return ''; }); });

const mine = l => S.P.filter(p => p.lang === l).sort((a, b) => b.at - a.at);
const example = (l, i) => X.cleanProject(X.fresh(l, ...D[l][i]));
function addProject(lang, name, files, stdin){ if (S.P.length >= X.LIMIT.projects){ EC.toast(FULL); return null; } const p = X.cleanProject(X.fresh(lang, name, files, stdin)); p.name = free(lang, p.name); S.P.push(p); return p; }
function use(p){ if (box.busy) box.stop(); if (ctl) ctl.abort(); P = p; S.lang = p.lang; if (kept(p)) S.last[p.lang] = p.id; diag = {}; clear(); hidePage(); setAsk(null); tell('Ready'); paint(); save(); hello(); if (p.lang === 'python') box.warm(); }
function setLang(l){ const p = S.P.find(q => q.id === S.last[l] && q.lang === l) || mine(l)[0] || example(l, 0); use(p); }
const hello = () => line((kept(P) ? '' : 'This is an example. It joins your projects when you change it.\n') + (L[P.lang].where === 'cloud' ? `${L[P.lang].note}. Press Run: the program is compiled and run on godbolt.org.` : `${L[P.lang].note}. Press Run: it runs here, on your device.`));
function paint(){
  root.querySelectorAll('#cdt [data-l]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.l === P.lang))); const V = L[P.lang];
  $('#cdex').innerHTML = `<option value="">Examples</option>${D[P.lang].map((x, i) => `<option value="${i}">${esc(x[0])}</option>`).join('')}`; $('#cdname').textContent = title(P); $('#cdwhere').textContent = V.where === 'cloud' ? 'on godbolt.org' : 'on this device'; $('#cdinw').hidden = V.where !== 'cloud'; if ($('#cdin').value !== P.stdin) $('#cdin').value = P.stdin; $('#cdfile').accept = V.ext.concat(V.data).map(x => '.' + x).join(',');
  $('#cdoh').textContent = P.lang === 'web' ? 'Page' : 'Output'; paintFiles(); paintEditor(); if (!$('#cdbox').hidden) paintList();
}
function paintList(){
  const A = mine(P.lang); $('#cdbox').innerHTML = !A.length ? '<span class="mut">No projects in this language yet. Press New, or change an example.</span>' : `<div class="cdps">${A.map(p => `<div class="cdp${p === P ? ' on' : ''}"><button class="btn sm" data-open="${esc(p.id)}">${esc(p.name)}</button><span class="mut">${Object.keys(p.files).length} file${Object.keys(p.files).length > 1 ? 's' : ''}</span><button class="btn sm" data-ren="${esc(p.id)}">Rename</button><button class="btn sm dbclr" data-rm="${esc(p.id)}">Delete</button></div>`).join('')}</div>`;
}
$('#cdt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go) return EC.go(b.dataset.go); if (b.dataset.l !== P.lang) setLang(b.dataset.l); });
$('#cdlist').addEventListener('click', e => { const b = $('#cdbox'); b.hidden = !b.hidden; e.currentTarget.setAttribute('aria-expanded', String(!b.hidden)); if (!b.hidden) paintList(); });
$('#cdbox').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const by = id => S.P.find(p => p.id === id); if (b.dataset.open){ const p = by(b.dataset.open); if (p && p !== P) use(p); }
  if (b.dataset.ren){ const p = by(b.dataset.ren); nameRow(b.parentElement, p.name, 'project name', v => { const n = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40); if (!n) return 'Write a name'; p.name = n; save(); return ''; }); }
  if (b.dataset.rm){ const p = by(b.dataset.rm), i = S.P.indexOf(p); S.P.splice(i, 1); if (p === P){ delete S.last[p.lang]; setLang(p.lang); } else paintList(); save(); EC.toast(`${p.name} deleted`, 'Undo', () => { if (!S.P.includes(p)) S.P.splice(i, 0, p); use(p); }, 7000); } });
const START = {python: 'print("Hello")\n', js: 'console.log("Hello");\n', web: '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>My page</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Hello</h1>\n  <script src="script.js"></script>\n</body>\n</html>\n', c: '#include <stdio.h>\n\nint main(void) {\n  printf("Hello\\n");\n  return 0;\n}\n', cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n  cout << "Hello" << endl;\n  return 0;\n}\n', java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello");\n  }\n}\n', cs: 'using System;\n\nclass Program {\n  static void Main() {\n    Console.WriteLine("Hello");\n  }\n}\n'};
$('#cdnew').addEventListener('click', async () => { const l = P.lang, F = {[L[l].main]: START[l]}; if (l === 'web'){ F['style.css'] = 'body {\n  font-family: system-ui, sans-serif;\n}\n'; F['script.js'] = ''; } if (S.P.length >= X.LIMIT.projects) return EC.toast(FULL); const n = await sure(`New ${L[l].name} project`, [], 'Create', {label: 'Name', value: free(l, 'My project')}); if (!n) return; const p = addProject(l, n, F); if (p) use(p); });
$('#cdex').addEventListener('change', e => { const i = e.target.value; e.target.value = ''; if (D[P.lang][i]) use(example(P.lang, +i)); });
$('#cdin').addEventListener('input', e => { P.stdin = e.target.value.slice(0, X.LIMIT.input); touched(); });

/* ---------- in and out of the device ---------- */
$('#cdopen').addEventListener('click', () => $('#cdfile').click());
$('#cdfile').addEventListener('change', async e => { const F = [...e.target.files], p = P, no = []; let last = null; e.target.value = ''; for (const f of F){ const n = X.cleanName(f.name, p.lang); if (!n){ no.push(`${f.name}: not a file of this language`); continue; } if (f.size > X.LIMIT.file){ no.push(`${n}: larger than ${X.LIMIT.file / 1000} KB`); continue; } const t = await f.text(); if (t.includes('\u0000')){ no.push(`${n}: not a text file`); continue; } if (p.files[n] === undefined && Object.keys(p.files).length >= X.LIMIT.files){ no.push(`${n}: the project is full`); continue; } if (p.files[n] !== undefined && p.files[n] !== t){ const o = p.files[n]; p.files[n] = t; EC.toast(`${n} replaced`, 'Undo', () => { p.files[n] = o; save(); if (P === p) paint(); }, 8000); } else p.files[n] = t; last = n; }
  if (no.length) EC.toast(no.slice(0, 2).join('. '), null, null, 7000); if (last){ p.open = last; if (P === p){ touched(); paint(); } else save(); } });
$('#cdsave').addEventListener('click', () => { const N = Object.keys(P.files), nm = P.name.replace(/[^\w-]+/g, '_') || 'project', b = N.length === 1 ? new Blob([P.files[N[0]]], {type: 'text/plain'}) : new Blob(EC.zip(N.map(n => [n, P.files[n]])), {type: 'application/zip'}), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = N.length === 1 ? N[0] : nm + '.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });

/* ---------- running ---------- */
let ctl = null, slow = 0; const times = [];
const setBusy = b => { busy = b; $('#cdrun').disabled = b; $('#cdstop').disabled = !b; st.classList.toggle('busy', b); if (!b){ clearTimeout(slow); tell('Ready'); setAsk(null); } };
const secs = ms => ms < 10 ? '' : ` in ${ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s'}`;
const mark = (list) => { const by = {}; list.forEach(d => (by[d.file] = by[d.file] || []).push(d)); for (const f in by) if (P.files[f] !== undefined) diag[f] = {text: P.files[f], list: by[f]}; if (diag[P.open]) ed().recheck(); };
const box = EC.codebox({
  out: print, state: s => { if (busy){ tell(s); if (s === 'Running…') clearTimeout(slow); } }, ask: () => setAsk(''),
  img: u => (pour(), near(() => { const a = document.createElement('a'); a.href = u; a.download = 'figure.png'; a.className = 'cdimg'; a.title = 'Save the picture'; const i = document.createElement('img'); i.src = u; i.alt = 'Figure drawn by the program'; i.onload = () => { out.scrollTop = out.scrollHeight; }; a.append(i); out.append(a); })),
  async end(r){ const p = P; setBusy(false); if (r.why === 'stop') return line('Stopped.'); if (r.why === 'time') return line(`Stopped: it ran for ${X.LIMIT.seconds} seconds. Is there a loop that never ends?`, 'err'); if (r.why === 'flood') return line('Stopped: the program printed too much. Is there a loop that never ends?', 'err'); if (r.why === 'load') return line('Python could not be loaded. It comes from the internet the first time, so check the connection and run again.', 'err');
    let at = r.at; if (!r.ok && !at && p.lang === 'js') for (const f of Object.keys(p.files).filter(n => /\.js$/.test(n))){ const c = await box.check('js', f, p.files[f]); if (c && c.length){ at = {file: f, line: c[0], col: c[1], msg: c[4]}; if (P === p) print(`    at ${f}:${c[0]}\n`, 'err'); break; } }
    if (P !== p) return; pour(); if (at){ const last = out.textContent.trim().split('\n').reverse().find(l => /^\w*(?:Error|Exception|Warning|Interrupt|Iteration)\b.*/.test(l)); mark([{file: at.file, line: at.line, col: at.col || 0, msg: at.msg || last || 'The program stopped here'}]); }
    line(r.ok ? `Finished${secs(r.ms)}.` : `Ended with an error${r.code > 1 ? ' (code ' + r.code + ')' : ''}.`, r.ok ? 'ok' : 'hint'); }
});
ask.addEventListener('submit', e => { e.preventDefault(); const v = ans.value; setAsk(null); tell('Running…'); box.answer(v); });

/* a question in the middle of the screen; with a field it gives back what was written, else true or false */
function sure(title, lines, yes, field){ return new Promise(ok => { const from = document.activeElement, o = document.createElement('div'); o.className = 'sovl sv'; o.innerHTML = '<div class="sovl-in cdsure" role="dialog" aria-modal="true"><h2></h2><div></div><div class="row"><button class="btn pri" data-y="1"></button><button class="btn" data-n="1">Cancel</button></div></div>'; o.querySelector('h2').textContent = title; o.firstChild.setAttribute('aria-label', title); lines.forEach(t => { const p = document.createElement('p'); p.textContent = t; o.querySelector('.sovl-in>div').append(p); }); o.querySelector('[data-y]').textContent = yes; let inp = null; if (field){ const l = document.createElement('label'); l.className = 'field'; l.append(field.label); inp = document.createElement('input'); inp.className = 'inp'; inp.value = field.value; inp.maxLength = 40; inp.autocomplete = 'off'; inp.spellcheck = false; l.append(inp); o.querySelector('.sovl-in>div').append(l); } document.body.append(o); const B = [...o.querySelectorAll('input,button')], bye = v => { if (v && inp && !(v = inp.value.trim())){ inp.focus(); return; } o.remove(); from && from.focus && from.focus({preventScroll: true}); ok(v); }; B[0].focus(); if (inp) inp.select(); o.addEventListener('click', e => { if (e.target === o || e.target.dataset.n) bye(false); else if (e.target.dataset.y) bye(true); }); o.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') bye(false); if (e.key === 'Enter' && e.target === inp){ e.preventDefault(); bye(true); } if (e.key === 'Tab'){ e.preventDefault(); B[(B.indexOf(document.activeElement) + (e.shiftKey ? B.length - 1 : 1)) % B.length].focus(); } }); }); }

async function read(r){ if (!r.body) return r.text(); const R = r.body.getReader(), T = new TextDecoder(); let s = '', n = 0; for (;;){ const {done, value} = await R.read(); if (done) return s + T.decode(); n += value.length; if (n > X.LIMIT.reply){ R.cancel(); throw new Error('The answer of the compiler service is too long'); } s += T.decode(value, {stream: true}); } }
async function cloud(p){
  if (!S.cloud){ line('Waiting for your agreement.'); tell('Waiting for your agreement'); if (!await sure('This language runs on the internet', ['C, C++, Java and C# are compiled and run by Compiler Explorer (godbolt.org), a free public service. Your program and its input are sent there, without your name or account.', 'Do not put passwords or private data in the program.'], 'Agree and run')){ tell('Ready'); if (P === p) line('Not run: you did not agree, so nothing was sent.'); return; } S.cloud = true; save(); tell('Ready'); }
  const sec = X.secrets(Object.assign({}, p.files, {input: p.stdin})); if (sec.length && !await sure('This looks private', [...sec, 'It would be sent to godbolt.org. Take it out first, unless it is not real.'], 'Send anyway')){ if (P === p) line('Not run: nothing was sent.'); return; } if (P !== p) return;
  const w = X.gate(times, Date.now()); if (w){ line(`Wait ${w} second${w > 1 ? 's' : ''}, then run again. The service is free and shared, so runs are limited.`); return; }
  let q; try { q = X.request(p, p.stdin); } catch (e){ return line(e.message, 'err'); } if (!navigator.onLine) return line('There is no internet connection. C, C++, Java and C# need it; Python and JavaScript run without it once loaded.', 'err');
  times.push(Date.now()); if (times.length > 50) times.shift(); begin(p); setBusy(true); tell('Compiling…'); const c = ctl = new AbortController(); let late = false; const t = setTimeout(() => { late = true; c.abort(); }, 60000);
  try { let r; for (const u of q.urls){ r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify(q.body), signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store'}); if (r.status !== 404) break; }
    if (r.status === 429 || r.status === 503) throw new Error(`The compiler service is busy. Try again in ${Math.min(300, +r.headers.get('Retry-After') || 30)} seconds.`); if (!r.ok) throw new Error(`The compiler service answered with error ${r.status}. Try again in a while.`);
    const a = X.answer(JSON.parse(await read(r)), q); if (P !== p) return; mark(a.list); if (!a.ran){ print((a.build || 'The compiler gave no message') + '\n', 'err'); return line('It did not compile.'); } a.list.slice(0, 30).forEach(d => print(`${d.file}:${d.line}: ${d.warn ? 'warning' : 'error'}: ${d.msg}\n`, 'err'));
    print(a.out); if (a.cut) line('The rest of the output was cut off by the service.'); if (a.err) line(a.err, 'err'); if (a.timed) return line('Stopped: it ran too long. Is there a loop that never ends?', 'err'); line(a.code ? `Ended with code ${a.code}.` : `Finished${secs(a.ms)}.`, a.code ? 'hint' : 'ok'); if (!p.stdin.trim() && X.readsInput(p)) line('This program reads input. Write it in the Input box above, then run again.');
  } catch (e){ if (P === p) line(late ? 'The compiler service did not answer. Try again in a while.' : e.name === 'AbortError' ? 'Stopped.' : e instanceof TypeError ? 'godbolt.org cannot be reached. Check the internet connection; some networks, such as those of schools and companies, also block it. Python and JavaScript do not need it.' : e instanceof SyntaxError ? 'The compiler service sent an answer that cannot be read.' : e.message, late || e.name !== 'AbortError' ? 'err' : 'hint'); }
  finally { clearTimeout(t); if (ctl === c){ ctl = null; setBusy(false); } }
}

/* a web page: in its own sandboxed frame, with its console below */
let pg = null, logs = 0;
const HOOK = `(function(){var P=parent,n=0,f=function(v){try{return typeof v==='string'?v:v instanceof Error?v.name+': '+v.message:typeof v==='object'&&v?JSON.stringify(v):String(v)}catch(e){return String(v)}},s=function(k,a){if(n++<500)P.postMessage({t:'log',k:k,s:[].map.call(a,f).join(' ').slice(0,4000)},'*')};['log','info','debug','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){s(k==='warn'||k==='error'?'err':'out',arguments);o.apply(console,arguments)}});window.alert=function(m){s('out',[m])};window.confirm=function(){return true};window.prompt=function(m,d){return d===undefined?null:d};addEventListener('error',function(e){s('err',[(e.message||'Error')+(e.lineno?' [['+e.lineno+']]':'')])});addEventListener('unhandledrejection',function(e){s('err',['Unhandled: '+f(e.reason)])});addEventListener('securitypolicyviolation',function(e){s('err',['Blocked for safety: '+(e.blockedURI||e.violatedDirective)])});addEventListener('submit',function(e){e.preventDefault()},true)})()`;
function hidePage(){ if (pg){ pg.remove(); pg = null; } $('#cdpage').hidden = true; }
/* the page is one document, so a line in it is found back in its file */
function lineOf(doc, files, n){ const R = doc.split('\n'), t = R[n - 1]; if (t === undefined) return ''; for (let i = n - 1; i >= 0; i--){ if (/<script[^>]*>\s*$/.test(R[i])){ for (const f of Object.keys(files)) if (/\.js$/.test(f) && files[f].split('\n')[0] === R[i + 1] && files[f].split('\n')[n - i - 2] === t) return `${f}:${n - i - 1}`; break; } } const h = files['index.html'].split('\n'), k = h.indexOf(t); return k >= 0 && h.lastIndexOf(t) === k ? `index.html:${k + 1}` : ''; }
function web(p){ hidePage(); logs = 0; const doc = X.page(p.files, HOOK), f = pg = document.createElement('iframe'); f._doc = doc; f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('referrerpolicy', 'no-referrer'); f.setAttribute('allow', ''); f.title = 'Your page'; f.srcdoc = doc; $('#cdpage').hidden = false; $('#cdpage').append(f); setBusy(false); $('#cdstop').disabled = false; tell('Page open'); }
window.addEventListener('message', e => { if (!pg || e.source !== pg.contentWindow || !e.data || e.data.t !== 'log' || logs++ > 500) return; const s = String(e.data.s).slice(0, 4000).replace(/ \[\[(\d+)\]\]$/, (m, n) => { const w = lineOf(pg._doc, P.files, +n); return w ? `  (${w})` : ''; }); print(s + '\n', e.data.k === 'err' ? 'err' : 'out'); });

const begin = p => { if (diag[p.open]) diag = {}; clear(); ran = shot(p); };
async function run(){
  if (busy || !P) return; const p = P; save(true); if (L[p.lang].where !== 'cloud') begin(p); { const w = $('#cdw'), o = w.querySelector('.cdout'); if (getComputedStyle(w).display === 'flex') w.scrollTo({top: o.offsetTop - w.offsetTop - 40, behavior: 'smooth'}); }
  if (L[p.lang].where === 'cloud') return cloud(p); if (p.lang === 'web') return web(p); setBusy(true); tell(p.lang === 'js' ? 'Running…' : 'Starting…'); clearTimeout(slow); if (p.lang === 'python') slow = setTimeout(() => { if (busy) line('Getting Python ready. The first time, it is downloaded from the internet, which can take a minute on a slow connection.'); }, 2500); box.run({lang: p.lang, files: Object.assign({}, p.files), main: L[p.lang].main});
}
function stop(){ if (pg && !busy){ hidePage(); $('#cdstop').disabled = true; tell('Ready'); return; } if (ctl) ctl.abort(); box.stop(); if (P.lang === 'python') box.warm(); }
$('#cdrun').addEventListener('click', run); $('#cdstop').addEventListener('click', stop);
root.addEventListener('keydown', e => { const c = e.ctrlKey || e.metaKey; if (c && !e.shiftKey && e.key.toLowerCase() === 's'){ e.preventDefault(); save(true); if (!full) EC.toast(`${P.name} saved on this device`, null, null, 1800); } else if (!e.defaultPrevented && (e.key === 'F5' && !c || c && e.key === 'Enter')){ e.preventDefault(); run(); } });

/* ---------- the bar between the program and its output ---------- */
{ const s = $('#cdsplit'), w = $('#cdw'), set = v => { v = Math.max(25, Math.min(75, v)); w.style.setProperty('--cw', v + '%'); s.setAttribute('aria-valuenow', Math.round(v)); EC.store.set('codew', v); }; set(+EC.store.get('codew', 55) || 55); s.addEventListener('pointerdown', e => { s.setPointerCapture(e.pointerId); w.classList.add('drag'); const mv = q => { const r = w.getBoundingClientRect(); set((q.clientX - r.left) / r.width * 100); }, up = () => { w.classList.remove('drag'); s.removeEventListener('pointermove', mv); }; s.addEventListener('pointermove', mv); s.addEventListener('pointerup', up, {once: true}); s.addEventListener('pointercancel', up, {once: true}); }); s.addEventListener('keydown', e => { const d = {ArrowLeft: -3, ArrowRight: 3}[e.key]; if (d){ e.preventDefault(); set(+s.getAttribute('aria-valuenow') + d); } }); }

const start = () => { if (S) return; S = X.cleanState(EC.store.get('code', null)); setLang(S.lang); };
EC.coding = {show(){ start(); }, run, stop, box, get state(){ return S; }, get project(){ return P; },
  /* a program from another screen becomes a project here */
  open(lang, name, files){ if (!L[lang]) return false; EC.go('code'); const p = addProject(lang, name, files); if (p) use(p); return !!p; }};
})();
