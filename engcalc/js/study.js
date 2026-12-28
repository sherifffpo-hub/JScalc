/* Study system screens: Home (character, level, today's quests), Tasks (to-do with difficulty XP),
   Courses (timetable, attendance, syllabus with spaced review, exams, grades), Focus (timer and study log),
   Stats (charts) and Me (character, settings, accounts). Logic lives in study-core.js. */
(function(){
'use strict';
const {$, esc} = EC, C = EC.studyCore, A = EC.avatar;
const db = EC.db;
const today = () => C.dstr(Date.now());
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#3d6fd8', '#d84a5b', '#2aa876', '#f2b134', '#7b4fd1', '#1fb5c9', '#ff8a3d', '#e97fb2', '#5d6d7e', '#8b5e3c'];
const UI = {courseOpen: null, taskTab: 'today', editLog: null};

/* ---------- data ---------- */
function data(){
  const settings = Object.assign({}, C.DEFAULT_SETTINGS, db.getVal('settings', {}));
  let first = db.getVal('firstUse', null); if (!first && EC.auth.current()){ first = today(); db.setVal('firstUse', first); }
  return {courses: db.all('courses').sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.code).localeCompare(b.code)), slots: db.all('slots'), attendance: db.all('attendance'), studylog: db.all('studylog'),
    lectures: db.all('lectures'), exams: db.all('exams'), tasks: db.all('tasks'), events: db.all('events'), settings, firstUse: first};
}
const courseOf = (D, id) => D.courses.find(c => c.id === id);
const cName = (D, id) => { const c = courseOf(D, id); return c ? (c.code || c.name) : ''; };
const cColor = (D, id) => { const c = courseOf(D, id); return c ? c.color : 'var(--mut)'; };
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`;
const when = s => { const d = C.daysBetween(today(), s); return d === 0 ? 'TODAY' : d === 1 ? 'Tomorrow' : d < 0 ? `${-d} days ago` : `in ${d} days`; };
const timeOf = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
EC.study = {data, UI};

/* ---------- XP feedback ---------- */
let lastLevel = null;
function xpState(){ const x = C.computeXP(data(), Date.now()); return {xp: x.total, lv: C.levelOf(x.total)}; }
// run a change, then show how much XP it gave and a level-up when it happened
function act(fn, msg){
  const before = xpState(); fn(); const after = xpState(); const d = after.xp - before.xp;
  const text = [msg, d ? `${d > 0 ? '+' : '−'}${Math.abs(d)} XP` : ''].filter(Boolean).join(' · ');
  if (text) xpToast(text, d);
  if (after.lv.level > before.lv.level) levelUp(after.lv.level);
  lastLevel = after.lv.level;
}
function xpToast(text, d){
  let t = document.getElementById('xptoast');
  if (!t){ t = document.createElement('div'); t.id = 'xptoast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.className = 'show' + (d < 0 ? ' neg' : ''); clearTimeout(t._t); t._t = setTimeout(() => { t.className = ''; }, 2600);
}
function overlay(html, cls){
  const o = document.createElement('div'); o.className = 'sovl sv ' + (cls || ''); o.innerHTML = `<div class="sovl-in">${html}<button class="btn pri" data-close>Continue</button></div>`;
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) o.remove(); });
  document.body.appendChild(o); setTimeout(() => o.querySelector('[data-close]').focus(), 50);
  if (EC.fx && EC.fx.chime) try { EC.fx.chime(); } catch (e){}
  return o;
}
function levelUp(level){
  const r = C.rankOf(level), me = EC.auth.current();
  overlay(`<div class="lvup-k">LEVEL UP</div><div class="lvup-av">${A.svg(me && me.avatar, {pose: 'stand'})}</div><div class="lvup-n">Level ${level}</div><div class="rank" style="--rk:${r.color}">Rank ${r.rank} · ${r.title}</div>`, 'lvup');
}
// delete with a 5 second Undo
function delUndo(col, id, label){
  const old = db.get(col, id); if (!old) return;
  act(() => db.del(col, id));
  EC.toast(`Deleted ${label || ''}`.trim(), 'Undo', () => act(() => db.put(col, old), 'Restored'));
}
EC.study.act = act; EC.study.overlay = overlay;

/* ---------- swipe left to delete ---------- */
function swipe(root, onDel){
  let s = null;
  root.addEventListener('pointerdown', e => { const r = e.target.closest('[data-swipe]'); if (!r || e.target.closest('button,input,select,textarea,a')) return; s = {r, x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId, on: false}; });
  root.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return; const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on){ if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5){ s.on = true; try { s.r.setPointerCapture(e.pointerId); } catch (x){} } else if (Math.abs(dy) > 12){ s = null; return; } else return; }
    s.dx = Math.min(0, dx); s.r.style.transform = `translateX(${s.dx}px)`; s.r.classList.toggle('sw-del', s.dx < -90);
  });
  const end = () => { if (!s) return; const {r, dx} = s; s = null; r.style.transition = 'transform .18s'; if (dx < -90){ r.style.transform = 'translateX(-110%)'; setTimeout(() => onDel(r.dataset.swipe), 160); } else { r.style.transform = ''; setTimeout(() => { r.style.transition = ''; }, 200); } r.classList.remove('sw-del'); };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
}
// data-swipe="col:id"
const swipeDel = key => { const [col, id] = key.split(':'); const d = db.get(col, id); delUndo(col, id, d && (d.title || d.name || d.code || (d.minutes ? d.minutes + ' min' : ''))); };
const delBtn = (col, id) => `<button class="xbtn" data-del="${col}:${esc(id)}" aria-label="Delete" title="Delete">×</button>`;

/* ---------- charts ---------- */
function cssv(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888'; }
function canvasFor(cv){ const w = cv.clientWidth || 300, h = cv.clientHeight || 160, dpr = Math.min(2.5, devicePixelRatio || 1); cv.width = w * dpr; cv.height = h * dpr; const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); return {c, w, h}; }
function bars(cv, labels, vals, opt = {}){
  if (!cv) return; const {c, w, h} = canvasFor(cv), ink = cssv('--mut'), line = cssv('--line'), acc = opt.color || cssv('--acc');
  const pl = 34, pb = 20, pt = 8, mx = Math.max(1, ...vals.map(v => Math.abs(v))), mn = Math.min(0, ...vals), span = Math.max(mx, 0) - mn || 1;
  const Y = v => pt + (h - pt - pb) * (1 - (v - mn) / span);
  c.strokeStyle = line; c.fillStyle = ink; c.font = '10px "IBM Plex Mono",monospace'; c.textAlign = 'right'; c.textBaseline = 'middle';
  for (const t of [0, Math.max(0, mx) / 2, Math.max(0, mx)]){ const y = Y(t); c.beginPath(); c.moveTo(pl, y); c.lineTo(w, y); c.stroke(); c.fillText(opt.fmt ? opt.fmt(t) : Math.round(t), pl - 4, y); }
  const bw = (w - pl) / vals.length;
  vals.forEach((v, i) => { const x = pl + i * bw + bw * 0.15, y0 = Y(0), y1 = Y(v); c.fillStyle = Array.isArray(opt.colors) ? opt.colors[i] : v < 0 ? '#e05561' : acc; c.fillRect(x, Math.min(y0, y1), bw * 0.7, Math.max(1, Math.abs(y1 - y0))); });
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'top'; const every = Math.ceil(vals.length / Math.max(1, Math.floor((w - pl) / 34)));
  labels.forEach((l, i) => { if (i % every === 0) c.fillText(l, pl + i * bw + bw / 2, h - pb + 4); });
}
function lineChart(cv, pts, opt = {}){
  if (!cv) return; const {c, w, h} = canvasFor(cv), ink = cssv('--mut'), line = cssv('--line'), acc = cssv('--ans');
  const pl = 34, pb = 20, pt = 8, Y = v => pt + (h - pt - pb) * (1 - v / 100), X = i => pl + (pts.length < 2 ? (w - pl) / 2 : i * (w - pl - 10) / (pts.length - 1));
  c.strokeStyle = line; c.fillStyle = ink; c.font = '10px "IBM Plex Mono",monospace'; c.textAlign = 'right'; c.textBaseline = 'middle';
  for (const t of [0, 50, 100]){ c.beginPath(); c.moveTo(pl, Y(t)); c.lineTo(w, Y(t)); c.stroke(); c.fillText(t + '%', pl - 4, Y(t)); }
  c.setLineDash([4, 4]); c.strokeStyle = '#e05561'; c.beginPath(); c.moveTo(pl, Y(50)); c.lineTo(w, Y(50)); c.stroke(); c.setLineDash([]);
  c.strokeStyle = acc; c.lineWidth = 2; c.beginPath(); pts.forEach((p, i) => { const x = X(i), y = Y(Math.max(0, Math.min(100, p.v))); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
  pts.forEach((p, i) => { c.fillStyle = p.v >= 50 ? acc : '#e05561'; c.beginPath(); c.arc(X(i), Y(Math.max(0, Math.min(100, p.v))), 4, 0, 7); c.fill(); });
}

/* ---------- shared bits ---------- */
const courseOpts = (D, cur, none = 'No course') => `<option value="">${none}</option>` + D.courses.map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.code || c.name)}</option>`).join('');
function profileCard(D, x){
  const me = EC.auth.current(), lv = C.levelOf(x.total), r = C.rankOf(lv.level), mins = C.minutesByDay(D.studylog)[today()] || 0;
  return `<div class="card pcard"><button class="pc-av" data-go="me" aria-label="Edit your character">${A.svg(me && me.avatar, {pose: 'stand'})}</button><div class="pc-info">
    <div class="pc-name">${esc(me ? me.name : 'Student')}</div>${me && (me.uni || me.major) ? `<div class="pc-uni">🎓 ${esc([me.uni, me.major].filter(Boolean).join(' · '))}</div>` : ''}
    <div class="rank" style="--rk:${r.color}">Rank ${r.rank} · ${r.title}</div>
    <div class="pc-lv"><b>Level ${lv.level}</b><span>${lv.into} / ${lv.need} XP</span></div>
    <div class="xpbar" role="progressbar" aria-label="Level progress" aria-valuenow="${Math.round(lv.pct * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${(lv.pct * 100).toFixed(1)}%;background:${r.color}"></i></div>
    <div class="pc-stats"><span title="Intellect"><b>INT</b> ${C.intStat(x.total)}</span><span><b>🔥</b> ${C.streak(D.studylog, today())} day streak</span><span><b>⏱</b> ${mins}/${D.settings.dailyMin} min today</span><span><b>✦</b> ${x.total} XP</span></div>
  </div></div>`;
}

/* =================================================== HOME =================================================== */
const vHome = $('#v-home');
function renderHome(){
  const D = data(), x = C.computeXP(D, Date.now()), t = today(), wd = new Date().getDay(), now = Date.now();
  const slots = D.slots.filter(s => +s.day === wd).sort((a, b) => a.from < b.from ? -1 : 1);
  const tasks = D.tasks.filter(k => { const st = C.taskStatus(k, now); if (st === 'done' || st === 'late') return k.doneAt && C.dstr(k.doneAt) === t; if (st === 'failed') return k.end && C.daysBetween(C.dstr(k.end), t) <= 1; return !k.end || C.dstr(k.end) <= C.addDays(t, 0) || st === 'open' && C.dstr(k.end) === t; });
  const due = D.lectures.filter(l => C.reviewDue(l, t));
  const exams = D.exams.filter(e => e.date && !C.graded(e) && C.daysBetween(t, e.date) >= 0 && C.daysBetween(t, e.date) <= 3).sort((a, b) => a.date < b.date ? -1 : 1);
  const mins = C.minutesByDay(D.studylog)[t] || 0, goal = D.settings.dailyMin;
  const pri = D.courses.map(c => ({c, s: C.priority(c, D, t)})).sort((a, b) => b.s - a.s).slice(0, 3);
  const q = [];
  for (const s of slots){ const a = db.get('attendance', `${t}_${s.id}`), st = a ? a.status : ''; q.push(`<div class="quest"><span class="qdot" style="background:${cColor(D, s.course)}"></span><div class="qt"><b>${esc(cName(D, s.course))}</b> ${esc(s.type || 'Class')} · ${esc(s.from)}–${esc(s.to)}${s.room ? ' · ' + esc(s.room) : ''}</div><div class="att">${[['present', 'Present', '+20'], ['absent', 'Absent', '−10'], ['cancelled', 'Cancelled', '0']].map(([k, l, xp]) => `<button class="btn sm${st === k ? ' on-' + k : ''}" data-att="${esc(s.id)}" data-st="${k}" aria-pressed="${st === k}" title="${xp} XP">${l}</button>`).join('')}</div></div>`); }
  for (const k of tasks){ const st = C.taskStatus(k, now); q.push(taskRow(D, k, st, true)); }
  if (due.length) q.push(`<div class="quest"><span class="qdot" style="background:var(--g4)"></span><div class="qt"><b>Review ${due.length} lecture${due.length > 1 ? 's' : ''}</b> · +5 XP each</div></div>` + due.map(l => `<div class="quest sub"><div class="qt">${esc(cName(D, l.course))} · Lecture ${esc(l.n)}${l.title ? ' – ' + esc(l.title) : ''} <span class="mut">review ${(l.reviews || []).length + 1}/3</span></div><button class="btn sm" data-rev="${esc(l.id)}">✓ Reviewed</button></div>`).join(''));
  for (const e of exams) q.push(`<div class="quest"><span class="qdot" style="background:#e05561"></span><div class="qt"><b>${esc(cName(D, e.course))} ${esc(e.title || C.EXAM_DEF[e.kind] && C.EXAM_DEF[e.kind].title || 'Exam')}</b> · <span class="warn">${when(e.date)}</span>${e.time ? ' ' + esc(e.time) : ''}${e.room ? ' · ' + esc(e.room) : ''}</div><button class="btn sm" data-course="${esc(e.course)}">Open</button></div>`);
  q.push(`<div class="quest"><span class="qdot" style="background:var(--acc)"></span><div class="qt"><b>Study ${goal} min</b> · ${mins}/${goal} min<div class="xpbar sm"><i style="width:${Math.min(100, mins / goal * 100)}%"></i></div></div><button class="btn sm pri" data-go="focus">▶ Focus</button></div>`);
  vHome.innerHTML = `<div class="scroll"><div class="hgrid">
    ${profileCard(D, x)}
    <div class="card"><div class="ch"><h2>Today's quests</h2><span class="mut">${new Date().toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'short'})}</span></div>${q.join('')}
      <div class="row qadd"><input class="inp" id="hqt" placeholder="Add a task for today…" aria-label="New task"><select class="inp" id="hqd" aria-label="Difficulty">${Object.entries(C.DIFF).map(([k, v]) => `<option value="${k}" ${k === 'medium' ? 'selected' : ''}>${C.DIFF_NAMES[k]} · ${v} XP</option>`).join('')}</select><button class="btn pri" id="hqa">Add</button></div></div>
    <div class="card"><div class="ch"><h2>What to study first</h2></div>${pri.length ? pri.map(({c, s}, i) => `<div class="quest"><span class="qnum">${i + 1}</span><span class="qdot" style="background:${c.color}"></span><div class="qt"><b>${esc(c.code || c.name)}</b> ${esc(c.code ? c.name : '')}<div class="mut">priority ${s.toFixed(1)}</div></div><button class="btn sm" data-focus="${esc(c.id)}">▶ Focus</button></div>`).join('') : `<p class="mut">Add your courses to see what to study first.</p><button class="btn pri" data-go="courses">+ Add courses</button>`}</div>
    <div class="card qlinks"><button class="btn" data-go="tasks">✓ Tasks</button><button class="btn" data-go="courses">📚 Courses</button><button class="btn" data-go="room">🪑 Study room</button><button class="btn" data-go="projects">🗂 Projects</button><button class="btn" data-go="stats">📈 Stats</button><button class="btn" data-go="tools">🧮 Tools</button></div>
  </div></div>`;
}
vHome.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.att) return markAtt(b.dataset.att, b.dataset.st);
  if (b.dataset.rev) return review(b.dataset.rev);
  if (b.id === 'hqa') return quickTask();
  common(b);
});
vHome.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'hqt') quickTask(); });
function quickTask(){ const t = $('#hqt').value.trim(); if (!t) return $('#hqt').focus(); $('#hqt').value = ''; addTask({title: t, difficulty: $('#hqd').value}); }
function markAtt(slotId, st){
  const s = db.get('slots', slotId); if (!s) return; const id = `${today()}_${slotId}`, old = db.get('attendance', id);
  act(() => { if (old && old.status === st) db.del('attendance', id); else db.put('attendance', {id, date: today(), slot: slotId, course: s.course, status: st}); }, old && old.status === st ? 'Cleared' : st === 'present' ? 'Present' : st === 'absent' ? 'Absent' : 'Cancelled');
}
function review(id){ const l = db.get('lectures', id); if (!l || !C.reviewDue(l, today())) return; act(() => db.put('lectures', Object.assign({}, l, {reviews: (l.reviews || []).concat([today()])})), `Review ${(l.reviews || []).length + 1}/3 done`); }
// buttons shared by all screens
function common(b){
  if (b.dataset.go){ EC.go(b.dataset.go); return true; }
  if (b.dataset.course){ UI.courseOpen = b.dataset.course; EC.go('courses'); return true; }
  if (b.dataset.focus != null && b.dataset.focus !== undefined && b.hasAttribute('data-focus')){ EC.study.focusFor(b.dataset.focus, b.dataset.lec || ''); return true; }
  if (b.dataset.del){ swipeDel(b.dataset.del); return true; }
  if (b.dataset.tdone) { toggleTask(b.dataset.tdone); return true; }
  if (b.dataset.tfix){ const k = db.get('tasks', b.dataset.tfix); if (k) act(() => db.put('tasks', Object.assign({}, k, {done: true, doneAt: k.end})), 'Fixed'); return true; }
  return false;
}

/* =================================================== TASKS =================================================== */
const vTasks = $('#v-tasks');
function addTask(o){
  const end = o.end || (() => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime(); })();
  act(() => db.put('tasks', {title: o.title.slice(0, 200), section: o.course ? 'study' : (o.section || 'study'), difficulty: o.difficulty || 'medium', xp: C.DIFF[o.difficulty || 'medium'], course: o.course || '', start: o.start || null, end, done: false, doneAt: null, noPenalty: !!o.noPenalty, note: o.note || '', created: Date.now()}), 'Task added');
}
function toggleTask(id){ const k = db.get('tasks', id); if (!k) return; act(() => db.put('tasks', Object.assign({}, k, {done: !k.done, doneAt: k.done ? null : Date.now()})), k.done ? 'Marked not done' : C.taskStatus(Object.assign({}, k, {done: true, doneAt: Date.now()}), Date.now()) === 'late' ? 'Done late (⅓ XP)' : 'Task done'); }
function taskRow(D, k, st, compact){
  const xp = C.taskXP(k), dueTxt = k.end ? (C.dstr(k.end) === today() ? 'Today ' + timeOf(k.end) : `${when(C.dstr(k.end))} ${timeOf(k.end)}`) : '';
  const badge = st === 'failed' ? (k.noPenalty ? '<span class="tb fail">missed</span>' : `<span class="tb fail">−${Math.round(xp / 2)} XP</span>`) : st === 'late' ? `<span class="tb late">+${Math.round(xp / 3)} XP late</span>` : st === 'done' ? `<span class="tb ok">+${xp} XP</span>` : `<span class="tb d-${esc(k.difficulty || 'medium')}">${C.DIFF_NAMES[k.difficulty] || 'Medium'} · ${xp} XP</span>`;
  return `<div class="trow st-${st}" data-swipe="tasks:${esc(k.id)}"><button class="tchk" data-tdone="${esc(k.id)}" aria-pressed="${!!k.done}" aria-label="${k.done ? 'Mark not done' : 'Mark done'}">${k.done ? '✓' : ''}</button><div class="tt"><div class="tti">${esc(k.title)}</div><div class="tmeta">${badge}${k.course ? `<span class="tc" style="--c:${cColor(D, k.course)}">${esc(cName(D, k.course))}</span>` : ''}${dueTxt ? `<span>${st === 'upcoming' ? 'starts ' + timeOf(k.start) : 'due ' + dueTxt}</span>` : ''}${k.noPenalty ? '<span>no penalty</span>' : ''}</div></div>${st === 'failed' ? `<button class="btn sm" data-tfix="${esc(k.id)}">✓ I did it on time</button>` : ''}${compact ? '' : delBtn('tasks', k.id)}</div>`;
}
function renderTasks(){
  const D = data(), now = Date.now(), t = today();
  const all = D.tasks.map(k => ({k, st: C.taskStatus(k, now)})).sort((a, b) => (a.k.end || 9e15) - (b.k.end || 9e15));
  const tabs = {today: a => (a.st === 'open' || a.st === 'upcoming' || a.st === 'failed') && a.k.end && C.dstr(a.k.end) <= t || (a.st === 'done' || a.st === 'late') && C.dstr(a.k.doneAt) === t, upcoming: a => (a.st === 'open' || a.st === 'upcoming') && (!a.k.end || C.dstr(a.k.end) > t), failed: a => a.st === 'failed', done: a => a.st === 'done' || a.st === 'late', all: () => true};
  const list = all.filter(tabs[UI.taskTab] || tabs.today);
  const cnt = k => all.filter(tabs[k]).length;
  const dd = new Date(); const dv = C.dstr(now);
  vTasks.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="card"><div class="ch"><h2>New task</h2><span class="mut">Easy ${C.DIFF.easy} · Medium ${C.DIFF.medium} · Hard ${C.DIFF.hard} XP</span></div>
      <div class="tform"><input class="inp" id="tktitle" placeholder="What do you need to do?" aria-label="Task">
      <div class="seg" role="radiogroup" aria-label="Difficulty">${Object.keys(C.DIFF).map(k => `<button type="button" role="radio" data-diff="${k}" aria-checked="${k === (UI.diff || 'medium')}" class="d-${k}">${C.DIFF_NAMES[k]}<small>${C.DIFF[k]} XP</small></button>`).join('')}</div>
      <div class="row"><label class="field">Course<select class="inp" id="tcs">${courseOpts(D, UI.tcourse || '')}</select></label><label class="field">Due date<input class="inp" type="date" id="tdd" value="${dv}"></label><label class="field">Time<input class="inp" type="time" id="tdt" value="23:59"></label></div>
      <label class="ck"><input type="checkbox" id="tnp"> No penalty if I miss it</label>
      <button class="btn pri" id="tadd">Add task</button></div>
      <p class="mut small">Done before the deadline: full XP · done late: ⅓ · missed: −½ (unless “no penalty”).</p></div>
    <div class="tabs" role="tablist">${[['today', 'Today'], ['upcoming', 'Upcoming'], ['failed', 'Missed'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<button role="tab" data-ttab="${k}" aria-selected="${UI.taskTab === k}">${l} <span class="cnt">${cnt(k)}</span></button>`).join('')}</div>
    <div class="tlist" id="tlist">${list.length ? list.map(a => taskRow(D, a.k, a.st)).join('') : '<p class="empty">Nothing here. Add a task above.</p>'}</div>
    <p class="mut small">Swipe a task left to delete it.</p>
  </div></div>`;
  void dd;
}
vTasks.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.diff){ UI.diff = b.dataset.diff; vTasks.querySelectorAll('[data-diff]').forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
  if (b.dataset.ttab){ UI.taskTab = b.dataset.ttab; renderTasks(); return; }
  if (b.id === 'tadd'){
    const title = $('#tktitle').value.trim(); if (!title){ $('#tktitle').focus(); return; } $('#tktitle').value = '';
    const [y, m, d] = ($('#tdd').value || today()).split('-').map(Number), [hh, mm] = ($('#tdt').value || '23:59').split(':').map(Number);
    UI.tcourse = $('#tcs').value;
    addTask({title, difficulty: UI.diff || 'medium', course: $('#tcs').value, end: new Date(y, m - 1, d, hh, mm).getTime(), noPenalty: $('#tnp').checked});
    return;
  }
  common(b);
});
vTasks.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tktitle') $('#tadd').click(); });

/* =================================================== COURSES =================================================== */
const vCourses = $('#v-courses');
const examId = (c, k) => `${c}__${k}`;
function ensureExam(course, kind){ const id = examId(course, kind); return db.get('exams', id) || {id, course, kind, title: C.EXAM_DEF[kind].title, date: '', time: '', max: C.EXAM_DEF[kind].max, weight: C.EXAM_DEF[kind].weight, score: '', todo: []}; }
function renderCourses(){
  const D = data();
  if (UI.courseOpen && courseOf(D, UI.courseOpen)) return renderCourse(D, courseOf(D, UI.courseOpen));
  UI.courseOpen = null;
  const t = today();
  const byDay = DAYS.map((n, i) => ({n, i, s: D.slots.filter(s => +s.day === i).sort((a, b) => a.from < b.from ? -1 : 1)}));
  vCourses.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="card"><div class="ch"><h2>My courses</h2><span class="mut">${D.courses.length}</span><button class="btn sm pri" id="timp" title="Add a whole lecture or exam timetable from a photo, screenshot, file or pasted text">⇪ Import timetable</button></div>
      ${D.courses.length ? '' : '<p class="mut">Tip: <b>⇪ Import timetable</b> adds all your courses, classes and exam dates from a screenshot of the timetable.</p>'}
      <div class="clist">${D.courses.map(c => { const lecs = D.lectures.filter(l => l.course === c.id), sp = C.syllabusProgress(lecs), at = C.attendanceOf(c.id, D.attendance, D.slots, D.settings), sd = C.standing(D.exams.filter(e => e.course === c.id), c, D.settings.scale); return `<div class="crow" data-swipe="courses:${esc(c.id)}"><button class="cbtn" data-course="${esc(c.id)}"><span class="cbar" style="background:${esc(c.color)}"></span><span class="cnm"><b>${esc(c.code || '')}</b> ${esc(c.name || '')}<small>${c.kind === 'ext' ? 'Extra course' : 'University'}</small></span><span class="cst"><span title="Syllabus">📖 ${sp == null ? '–' : Math.round(sp * 100) + '%'}</span><span title="Attendance" class="${at.near ? 'warn' : ''}">🪑 ${at.pct == null ? '–' : Math.round(at.pct) + '%'}</span><span title="Grade so far">🎓 ${sd.letter || (c.grade || '–')}</span></span></button>${delBtn('courses', c.id)}</div>`; }).join('') || '<p class="empty">No courses yet.</p>'}</div>
      <div class="row cadd"><input class="inp" id="crcode" placeholder="Code (e.g. MATH201)" aria-label="Course code"><input class="inp" id="cname" placeholder="Name (e.g. Calculus II)" aria-label="Course name"><select class="inp" id="ckind" aria-label="Kind"><option value="uni">University</option><option value="ext">Extra</option></select><span class="swrow">${COLORS.map((c, i) => `<button class="sw" data-ccol="${c}" aria-checked="${i === (UI.ccol || 0)}" role="radio" aria-label="Colour ${c}" style="background:${c}"></button>`).join('')}</span><button class="btn pri" id="cadd">+ Add course</button></div>
    </div>
    <div class="card"><div class="ch"><h2>Weekly timetable</h2><button class="btn sm" data-timp aria-label="Import timetable">⇪ Import</button></div>
      <div class="tt7">${byDay.map(d => `<div class="ttd${d.i === new Date().getDay() ? ' now' : ''}"><div class="ttn">${d.n}</div>${d.s.map(s => `<div class="tts" style="--c:${cColor(D, s.course)}" data-swipe="slots:${esc(s.id)}"><b>${esc(cName(D, s.course))}</b><span>${esc(s.from)}–${esc(s.to)}</span><span>${esc(s.type || '')}${s.room ? ' · ' + esc(s.room) : ''}</span>${delBtn('slots', s.id)}</div>`).join('') || '<div class="mut small">—</div>'}</div>`).join('')}</div>
      ${D.courses.length ? `<div class="row sadd"><select class="inp" id="scs" aria-label="Course">${courseOpts(D, '', 'Course…')}</select><select class="inp" id="sday" aria-label="Day">${DAYS.map((d, i) => `<option value="${i}" ${i === new Date().getDay() ? 'selected' : ''}>${d}</option>`).join('')}</select><input class="inp" type="time" id="sfrom" value="09:00" aria-label="From"><input class="inp" type="time" id="sto" value="10:30" aria-label="To"><select class="inp" id="stype" aria-label="Type"><option>Lecture</option><option>Lab</option><option>Tutorial</option></select><input class="inp" id="sroom" placeholder="Room" aria-label="Room"><button class="btn pri" id="sadd">+ Add class</button></div>` : '<p class="mut">Add a course first.</p>'}
    </div>
  </div></div>`;
  void t;
}
function renderCourse(D, c){
  const t = today(), lecs = D.lectures.filter(l => l.course === c.id).sort((a, b) => (+a.n || 0) - (+b.n || 0));
  const exams = D.exams.filter(e => e.course === c.id), mid = exams.find(e => e.kind === 'mid') || ensureExam(c.id, 'mid'), fin = exams.find(e => e.kind === 'final') || ensureExam(c.id, 'final');
  const cw = exams.filter(e => e.kind === 'cw').sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
  const all = [mid, fin].concat(cw), sd = C.standing(all, c, D.settings.scale), W = C.examWeights(all, c);
  const sp = C.syllabusProgress(lecs), at = C.attendanceOf(c.id, D.attendance, D.slots, D.settings), mins = D.studylog.filter(g => g.course === c.id).reduce((s, g) => s + (+g.minutes || 0), 0);
  const next = all.filter(e => !C.graded(e) && e.date && e.date >= t).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  let boss = '';
  if (next){ const r = C.readiness(next, lecs), hp = r == null ? 100 : Math.round((1 - r) * 100); boss = `<div class="card boss"><div class="ch"><h2>👾 Exam boss: ${esc(next.title || 'Exam')}</h2><span class="warn">${when(next.date)}</span></div><div class="hp"><i style="width:${hp}%"></i><span>HP ${hp}%</span></div><p class="mut">${hp <= 0 ? "The boss is out of HP. You're ready — go clear it." : 'Deal damage by marking lectures Studied / Revised and finishing its to-do list.'}</p></div>`; }
  const examCard = e => { const g = C.graded(e), pass = g && +e.score >= C.examMax(e) / 2, r = C.readiness(e, lecs); return `<div class="card exam" data-exam="${esc(e.id)}"><div class="ch"><h3>${esc(e.title || 'Exam')}</h3>${g ? `<span class="tb ${pass ? 'ok' : 'fail'}">${esc(e.score)}/${C.examMax(e)} · ${pass ? '+' + 2 * e.score : '−' + 2 * C.examMax(e)} XP</span>` : e.date ? `<span class="mut">${when(e.date)}${e.time ? ' · ' + esc(e.time) + (e.end ? '–' + esc(e.end) : '') : ''}${e.room ? ' · ' + esc(e.room) : ''}</span>` : ''}${e.kind === 'cw' ? delBtn('exams', e.id) : ''}</div>
    <div class="row ef"><label class="field">Date<input class="inp" type="date" data-ef="date" value="${esc(e.date || '')}"></label><label class="field">Time<input class="inp" type="time" data-ef="time" value="${esc(e.time || '')}"></label><label class="field">Full mark<input class="inp" inputmode="decimal" data-ef="max" value="${esc(e.max)}"></label><label class="field">Weight %<input class="inp" inputmode="decimal" data-ef="weight" value="${esc(e.weight == null ? '' : e.weight)}" placeholder="${(W.get(e.id) || 0).toFixed(1)}"></label><label class="field">Score<input class="inp" inputmode="decimal" data-ef="score" value="${esc(e.score == null ? '' : e.score)}" placeholder="not yet"></label></div>
    ${r != null ? `<div class="mut small">Readiness ${Math.round(r * 100)}%</div>` : ''}
    <div class="todo">${(e.todo || []).map((x, i) => `<div class="trow${x.done ? ' st-done' : ''}"><button class="tchk" data-etodo="${i}" aria-pressed="${!!x.done}" aria-label="Toggle">${x.done ? '✓' : ''}</button><div class="tt"><div class="tti">${esc(x.t)}</div></div><span class="tb">+5 XP</span><button class="xbtn" data-etdel="${i}" aria-label="Delete to-do">×</button></div>`).join('')}<div class="row"><input class="inp" data-etnew placeholder="Add a to-do for this exam…" aria-label="New exam to-do"><button class="btn sm" data-etadd>Add</button></div></div></div>`; };
  const statusL = ['Not started', 'Studied', 'Revised'];
  vCourses.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="chead" style="--c:${esc(c.color)}"><button class="btn sm" data-back>← Courses</button><div class="chn"><b>${esc(c.code || '')}</b> ${esc(c.name || '')}</div><div class="gbox"><b>${sd.letter || '–'}</b><span>${sd.pct == null ? 'no grades' : sd.pct.toFixed(1) + '%'}</span><span>target ${esc(c.target || 'A')}</span></div></div>
    <div class="tiles"><div class="tile"><b>${sp == null ? '–' : Math.round(sp * 100) + '%'}</b><span>Syllabus</span></div><div class="tile ${at.near ? 'warnb' : ''}"><b>${at.pct == null ? '–' : Math.round(at.pct) + '%'}</b><span>Attendance · ${at.absent}/${at.allowed} absences</span></div><div class="tile"><b>${(mins / 60).toFixed(1)} h</b><span>Studied</span></div></div>
    ${at.near && at.allowed ? `<p class="warn">⚠ You are close to the absence limit (${at.allowed} allowed at ${D.settings.absenceLimit}%).</p>` : ''}
    <button class="btn pri wide" data-focus="${esc(c.id)}">▶ Start focus</button>
    ${boss}
    <div class="card"><div class="ch"><h2>Grades</h2>${sd.needFinal != null && sd.gradedWeight > 0 ? `<span class="${sd.needFinal > 100 ? 'warn' : 'mut'}">Need ${sd.needFinal.toFixed(0)}% in the final for ${esc(c.target || 'A')}</span>` : ''}</div>
      <div class="row"><label class="field">Coursework weight %<input class="inp" inputmode="decimal" data-cf="cwWeight" value="${esc(c.cwWeight == null ? 35 : c.cwWeight)}"></label><label class="field">Target<select class="inp" data-cf="target">${D.settings.scale.map(([l]) => `<option ${l === (c.target || 'A') ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="field">Final letter (if known)<input class="inp" data-cf="grade" value="${esc(c.grade || '')}"></label><label class="field">Colour<input class="inp" type="color" data-cf="color" value="${esc(c.color)}"></label></div></div>
    ${examCard(mid)}${examCard(fin)}
    <div class="card"><div class="ch"><h2>Coursework</h2></div>${cw.map(examCard).join('') || '<p class="mut">Quizzes, assignments, projects…</p>'}<div class="row"><input class="inp" id="cwt" placeholder="e.g. Quiz 1" aria-label="Coursework title"><input class="inp" id="cwm" inputmode="decimal" placeholder="Full mark" value="10" aria-label="Full mark"><button class="btn" id="cwadd">+ Add</button></div></div>
    <div class="card"><div class="ch"><h2>Syllabus</h2><span class="mut">${lecs.length} lectures</span></div>
      <div class="llist">${lecs.map(l => { const nr = C.nextReview(l), due = C.reviewDue(l, t); return `<div class="lrow" data-swipe="lectures:${esc(l.id)}"><button class="lst s${l.status || 0}" data-lcyc="${esc(l.id)}" title="Tap: Not started → Studied → Revised">${statusL[l.status || 0]}</button><div class="tt"><div class="tti">Lecture ${esc(l.n)}${l.title ? ' – ' + esc(l.title) : ''}</div><div class="tmeta">${lecWhen(l)}${(l.status || 0) ? ((l.reviews || []).length >= 3 ? '<span class="ok">reviews done ✓</span>' : nr ? `<span class="${due ? 'warn' : ''}">review ${nr.k + 1}/3 ${due ? 'due now' : when(nr.date)}</span>` : '') : ''}</div></div>${due ? `<button class="btn sm" data-rev="${esc(l.id)}">✓ Review</button>` : ''}<button class="btn sm" data-ledit="${esc(l.id)}" aria-label="Edit lecture ${esc(l.n)}">✎</button><button class="btn sm" data-focus="${esc(c.id)}" data-lec="${esc(l.id)}" aria-label="Focus on this lecture">▶</button>${delBtn('lectures', l.id)}</div>${UI.lecEdit === l.id ? lecForm(l) : ''}`; }).join('') || '<p class="mut">Add the lectures of this course.</p>'}</div>
      <div class="lnew"><input class="inp" id="lt" placeholder="Lecture title (optional)" aria-label="Lecture title"><label class="field">Date<input class="inp" type="date" id="ld"></label><label class="field">From<input class="inp" type="time" id="lf"></label><label class="field">To<input class="inp" type="time" id="lto2"></label><input class="inp" id="lr" placeholder="Room (e.g. B204)" aria-label="Room"><button class="btn pri" id="ladd">+ Lecture</button></div>
      <div class="row"><span class="mut small">or add many at once:</span><input class="inp sm4" id="lfrom" inputmode="numeric" placeholder="1" aria-label="From"><span>–</span><input class="inp sm4" id="lto" inputmode="numeric" placeholder="8" aria-label="To"><button class="btn" id="lmany">+ Several</button></div>
    </div>
  </div></div>`;
}
function saveCourse(id, patch){ const c = db.get('courses', id); if (c) db.put('courses', Object.assign({}, c, patch)); }
vCourses.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const D = data(), c = UI.courseOpen && courseOf(D, UI.courseOpen);
  if (b.dataset.ccol){ UI.ccol = COLORS.indexOf(b.dataset.ccol); vCourses.querySelectorAll('[data-ccol]').forEach(x => x.setAttribute('aria-checked', String(x === b))); return; }
  if (b.id === 'timp' || b.hasAttribute('data-timp')){ if (EC.studyImport) EC.studyImport.open(); return; }
  if (b.id === 'cadd'){ const code = $('#crcode').value.trim(), name = $('#cname').value.trim(); if (!code && !name){ $('#crcode').focus(); return; } db.put('courses', {code, name, color: COLORS[UI.ccol || 0], kind: $('#ckind').value, cwWeight: 35, target: 'A', grade: '', order: D.courses.length}); UI.ccol = ((UI.ccol || 0) + 1) % COLORS.length; EC.toast('Course added'); return; }
  if (b.id === 'sadd'){ const course = $('#scs').value; if (!course){ $('#scs').focus(); return; } db.put('slots', {course, day: +$('#sday').value, from: $('#sfrom').value, to: $('#sto').value, type: $('#stype').value, room: $('#sroom').value.trim()}); EC.toast('Class added to the timetable'); return; }
  if (b.hasAttribute('data-back')){ UI.courseOpen = null; renderCourses(); return; }
  if (b.dataset.lcyc){ const l = db.get('lectures', b.dataset.lcyc); if (!l) return; const n = C.cycleLecture(l, today()); if (n.status === 0){ act(() => db.put('lectures', n), 'Reset to Not started'); EC.toast('Lecture reset', 'Undo', () => act(() => db.put('lectures', l), 'Restored')); } else act(() => db.put('lectures', n), n.status === 1 ? 'Studied · review quest in 1 day' : 'Revised'); return; }
  if (b.dataset.rev){ review(b.dataset.rev); return; }
  if (b.dataset.ledit){ UI.lecEdit = UI.lecEdit === b.dataset.ledit ? null : b.dataset.ledit; renderCourses(); return; }
  if (b.dataset.lsave){ const l = db.get('lectures', b.dataset.lsave), f = b.closest('.lform'); if (!l || !f) return; const v = k => f.querySelector(`[data-lf="${k}"]`).value; UI.lecEdit = null; db.put('lectures', Object.assign({}, l, {title: v('title').trim().slice(0, 120), date: v('date'), from: v('from'), to: v('to'), room: v('room').trim().slice(0, 40)})); EC.toast('Lecture saved'); return; }
  if (c && b.id === 'ladd'){ const lecs = D.lectures.filter(l => l.course === c.id), n = lecs.reduce((m, l) => Math.max(m, +l.n || 0), 0) + 1; db.put('lectures', {course: c.id, n, title: $('#lt').value.trim(), date: $('#ld').value, from: $('#lf').value, to: $('#lto2').value, room: $('#lr').value.trim().slice(0, 40), status: 0, studiedAt: null, revisedAt: null, reviews: []}); return; }
  if (c && b.id === 'lmany'){ const a = parseInt($('#lfrom').value || '1', 10), z = parseInt($('#lto').value, 10); if (!(z >= a) || z - a > 200){ $('#lto').focus(); return; } const have = new Set(D.lectures.filter(l => l.course === c.id).map(l => +l.n)); const docs = db.all('lectures'); for (let n = a; n <= z; n++) if (!have.has(n)) docs.push({id: EC.uid(), course: c.id, n, title: '', status: 0, studiedAt: null, revisedAt: null, reviews: []}); db.replace('lectures', docs); EC.toast(`Lectures ${a}–${z} added`); return; }
  if (c && b.id === 'cwadd'){ const title = $('#cwt').value.trim() || 'Coursework'; db.put('exams', {course: c.id, kind: 'cw', title, date: '', time: '', max: +$('#cwm').value || 10, weight: null, score: '', todo: []}); return; }
  const ex = b.closest('[data-exam]');
  if (ex && c){
    const id = ex.dataset.exam, kind = id.endsWith('__mid') ? 'mid' : id.endsWith('__final') ? 'final' : null, e = db.get('exams', id) || ensureExam(c.id, kind);
    if (b.hasAttribute('data-etadd')){ const inp = ex.querySelector('[data-etnew]'), t = inp.value.trim(); if (!t) return inp.focus(); db.put('exams', Object.assign({}, e, {todo: (e.todo || []).concat([{t, done: false, doneAt: null}])})); return; }
    if (b.dataset.etodo != null){ const i = +b.dataset.etodo, td = (e.todo || []).slice(); td[i] = Object.assign({}, td[i], {done: !td[i].done, doneAt: td[i].done ? null : today()}); act(() => db.put('exams', Object.assign({}, e, {todo: td})), td[i].done ? 'To-do done' : ''); return; }
    if (b.dataset.etdel != null){ const td = (e.todo || []).slice(); td.splice(+b.dataset.etdel, 1); act(() => db.put('exams', Object.assign({}, e, {todo: td}))); return; }
  }
  common(b);
});
vCourses.addEventListener('change', e => {
  const D = data(), c = UI.courseOpen && courseOf(D, UI.courseOpen); if (!c) return;
  const cf = e.target.dataset.cf; if (cf){ saveCourse(c.id, {[cf]: cf === 'cwWeight' ? +e.target.value || 0 : e.target.value}); return; }
  const ef = e.target.dataset.ef, ex = e.target.closest('[data-exam]');
  if (ef && ex){
    const id = ex.dataset.exam, kind = id.endsWith('__mid') ? 'mid' : id.endsWith('__final') ? 'final' : null, cur = db.get('exams', id) || ensureExam(c.id, kind);
    let v = e.target.value.trim(); if (['max', 'weight', 'score'].includes(ef)) v = v === '' ? (ef === 'weight' && kind == null ? null : '') : +v;
    if (ef === 'score' && v !== '' && !(v >= 0)) return;
    act(() => db.put('exams', Object.assign({}, cur, {[ef]: v})), ef === 'score' && v !== '' ? 'Grade saved' : '');
  }
});

function lecWhen(l){
  const p = [];
  if (l.date) p.push('📅 ' + new Date(C.dparse(l.date)).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'}));
  if (l.from) p.push('🕘 ' + l.from + (l.to ? '–' + l.to : ''));
  if (l.room) p.push('📍 Room ' + l.room);
  return p.map(x => `<span>${esc(x)}</span>`).join('');
}
function lecForm(l){
  return `<div class="lform"><label class="field">Title<input class="inp" data-lf="title" value="${esc(l.title || '')}"></label><label class="field">Date<input class="inp" type="date" data-lf="date" value="${esc(l.date || '')}"></label><label class="field">From<input class="inp" type="time" data-lf="from" value="${esc(l.from || '')}"></label><label class="field">To<input class="inp" type="time" data-lf="to" value="${esc(l.to || '')}"></label><label class="field">Room<input class="inp" data-lf="room" value="${esc(l.room || '')}"></label><button class="btn pri" data-lsave="${esc(l.id)}">Save</button><button class="btn" data-ledit="${esc(l.id)}">Cancel</button></div>`;
}

/* =================================================== CALENDAR =================================================== */
const vCal = $('#v-calendar');
// everything with a date: classes from the weekly timetable, dated lectures, exams, task deadlines, reviews and own events
function eventsOn(D, d){
  const wd = new Date(C.dparse(d)).getDay(), out = [], st = D.settings;
  const inTerm = (!st.semStart || d >= st.semStart) && (!st.semEnd || d <= st.semEnd);
  if (inTerm) for (const s of D.slots) if (+s.day === wd){ const a = db.get('attendance', `${d}_${s.id}`); out.push({k: 'class', t: s.from, to: s.to, title: `${cName(D, s.course)} ${s.type || 'Class'}`, room: s.room, color: cColor(D, s.course), note: a ? a.status : ''}); }
  for (const l of D.lectures) if (l.date === d) out.push({k: 'lecture', t: l.from || '', to: l.to, title: `${cName(D, l.course)} · Lecture ${l.n}${l.title ? ' – ' + l.title : ''}`, room: l.room, color: cColor(D, l.course)});
  for (const l of D.lectures){ const r = C.nextReview(l); if (r && r.date === d) out.push({k: 'review', t: '', title: `Review ${cName(D, l.course)} lecture ${l.n} (${r.k + 1}/3)`, color: 'var(--g4)'}); }
  for (const e of D.exams) if (e.date === d) out.push({k: 'exam', t: e.time || '', title: `${cName(D, e.course)} ${e.title || 'Exam'}`, color: '#e05561', note: C.graded(e) ? `${e.score}/${C.examMax(e)}` : ''});
  for (const k of D.tasks) if (k.end && C.dstr(k.end) === d) out.push({k: 'task', t: timeOf(k.end), title: k.title, color: k.done ? '#2aa876' : '#e8a33c', note: k.done ? 'done' : ''});
  for (const ev of D.events || []) if (ev.date === d) out.push({k: 'event', t: ev.from || '', to: ev.to, title: ev.title, room: ev.room, color: ev.course ? cColor(D, ev.course) : 'var(--acc)', id: ev.id});
  return out.sort((a, b) => (a.t || '99') < (b.t || '99') ? -1 : 1);
}
const KIND = {class: '🏫 Class', lecture: '📖 Lecture', review: '🔁 Review', exam: '📝 Exam', task: '✓ Task', event: '★ Event'};
function renderCalendar(){
  const D = data(), t = today();
  D.events = db.all('events');
  if (!UI.calMonth) UI.calMonth = t.slice(0, 7);
  if (!UI.calDay) UI.calDay = t;
  const [y, m] = UI.calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), start = C.addDays(C.dstr(first.getTime()), -first.getDay());
  const cells = [...Array(42)].map((_, i) => C.addDays(start, i));
  const sel = eventsOn(D, UI.calDay);
  vCal.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="card"><div class="ch"><div class="row"><button class="btn sm" data-cm="-1" aria-label="Previous month">‹</button><h2>${first.toLocaleDateString(undefined, {month: 'long', year: 'numeric'})}</h2><button class="btn sm" data-cm="1" aria-label="Next month">›</button></div><button class="btn sm" data-cm="0">Today</button></div>
      <div class="cal" role="grid" aria-label="Month">${DAYS.map(d => `<div class="cal-h" role="columnheader">${d}</div>`).join('')}${cells.map(d => { const ev = eventsOn(D, d); return `<button class="cal-d${d.slice(0, 7) !== UI.calMonth ? ' out' : ''}${d === t ? ' now' : ''}${d === UI.calDay ? ' sel' : ''}" data-cday="${d}" aria-label="${d}: ${ev.length} item${ev.length === 1 ? '' : 's'}" aria-pressed="${d === UI.calDay}"><span class="cal-n">${+d.slice(8)}</span><span class="cal-ev">${ev.slice(0, 3).map(e => `<i style="--c:${e.color}">${esc((e.t ? e.t + ' ' : '') + e.title)}</i>`).join('')}${ev.length > 3 ? `<b>+${ev.length - 3}</b>` : ''}</span><span class="cal-dots">${ev.slice(0, 5).map(e => `<i style="background:${e.color}"></i>`).join('')}</span></button>`; }).join('')}</div>
      <div class="cal-key mut small">${Object.values(KIND).join(' · ')}</div></div>
    <div class="card"><div class="ch"><h2>${new Date(C.dparse(UI.calDay)).toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long'})}</h2><span class="mut">${when(UI.calDay)}</span></div>
      <div class="agenda">${sel.map(e => `<div class="trow"><span class="qdot" style="background:${e.color}"></span><div class="tt"><div class="tti">${esc(e.title)}</div><div class="tmeta"><span>${KIND[e.k]}</span>${e.t ? `<span>🕘 ${esc(e.t)}${e.to ? '–' + esc(e.to) : ''}</span>` : ''}${e.room ? `<span>📍 Room ${esc(e.room)}</span>` : ''}${e.note ? `<span>${esc(e.note)}</span>` : ''}</div></div>${e.id ? delBtn('events', e.id) : ''}</div>`).join('') || '<p class="empty">Nothing on this day.</p>'}</div>
      <div class="lnew"><input class="inp" id="evt" placeholder="Add to this day (e.g. Section, Study group)" aria-label="Event title"><label class="field">From<input class="inp" type="time" id="evf"></label><label class="field">To<input class="inp" type="time" id="evto"></label><input class="inp" id="evr" placeholder="Room" aria-label="Room"><select class="inp" id="evc" aria-label="Course">${courseOpts(D, '', 'No course')}</select><button class="btn pri" id="evadd">+ Add</button></div>
      <p class="mut small">Classes come from the weekly timetable (Courses), lectures with a date from each course's syllabus, plus exams, task deadlines and review days.</p></div>
  </div></div>`;
}
vCal.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cm != null){ const d = +b.dataset.cm; if (!d){ UI.calMonth = today().slice(0, 7); UI.calDay = today(); } else { const [y, m] = UI.calMonth.split('-').map(Number), n = new Date(y, m - 1 + d, 1); UI.calMonth = C.dstr(n.getTime()).slice(0, 7); } renderCalendar(); return; }
  if (b.dataset.cday){ UI.calDay = b.dataset.cday; if (UI.calDay.slice(0, 7) !== UI.calMonth) UI.calMonth = UI.calDay.slice(0, 7); renderCalendar(); return; }
  if (b.id === 'evadd'){ const title = $('#evt').value.trim(); if (!title){ $('#evt').focus(); return; } $('#evt').value = ''; db.put('events', {title: title.slice(0, 120), date: UI.calDay, from: $('#evf').value, to: $('#evto').value, room: $('#evr').value.trim().slice(0, 40), course: $('#evc').value}); EC.toast('Added to the calendar'); return; }
  common(b);
});
vCal.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'evt') $('#evadd').click(); });
EC.study.eventsOn = eventsOn;

/* =================================================== FOCUS =================================================== */
const vFocus = $('#v-focus');
let tick = 0, wake = null, lastChanges = 0;
const timer = () => db.getVal('timer', null);
const setTimer = s => db.setVal('timer', s);
EC.study.timer = () => { const s = timer(); return s ? C.timerStep(s, Date.now()) : null; };
EC.study.focusFor = (course, lec) => { UI.fcourse = course; UI.flec = lec || ''; EC.go('focus'); };
function bell(){ try { const ac = new (window.AudioContext || window.webkitAudioContext)(); [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.connect(g); g.connect(ac.destination); const t0 = ac.currentTime + i * 0.25; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9); o.start(t0); o.stop(t0 + 1); }); } catch (e){} }
async function lock(on){ try { if (on && 'wakeLock' in navigator && !wake) wake = await navigator.wakeLock.request('screen'); if (!on && wake){ wake.release(); wake = null; } } catch (e){} }
const mmss = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function startTimer(){
  const mode = UI.fmode || 'pomo25', custom = mode === 'custom' ? {work: +($('#fw').value) || 30, brk: +($('#fb').value) || 0, rounds: +($('#fr').value) || 1} : null;
  const s = C.timerStart(mode, Date.now(), {custom, course: $('#fcs').value, lecture: $('#fls') ? $('#fls').value : ''});
  lastChanges = 0; setTimer(s); lock(true); renderFocus(); EC.net && EC.study.onTimer && EC.study.onTimer();
}
function finishTimer(discard){
  const s = timer(); if (!s) return; const {minutes, state} = C.timerFinish(s, Date.now());
  setTimer(null); lock(false); document.title = baseTitle;
  if (discard || minutes < 1){ EC.toast(discard ? 'Session discarded: nothing logged' : 'Under 1 minute: nothing logged'); renderFocus(); EC.study.onTimer && EC.study.onTimer(); return; }
  let gained = 0;
  act(() => { const b = xpState().xp; db.put('studylog', {date: today(), course: s.course || '', minutes, focus: true, mode: s.mode, lecture: s.lecture || '', note: '', createdAt: Date.now()}); gained = xpState().xp - b; });
  const D = data(), lec = s.lecture && db.get('lectures', s.lecture);
  const o = overlay(`<div class="lvup-k">SESSION COMPLETE</div><div class="lvup-n">${minutes} min</div><div class="mut">${s.course ? esc(cName(D, s.course)) + ' · ' : ''}+${gained} XP</div>${lec && !(lec.status) ? `<p>Mark Lecture ${esc(lec.n)} as Studied? (+10 XP)</p><button class="btn" data-mark>Yes, mark Studied</button>` : ''}`, 'done');
  const mk = o.querySelector('[data-mark]'); if (mk) mk.addEventListener('click', () => { act(() => db.put('lectures', C.cycleLecture(lec, today())), 'Studied'); o.remove(); });
  void state; renderFocus(); EC.study.onTimer && EC.study.onTimer();
}
EC.study.finishTimer = finishTimer;
EC.study.pauseTimer = on => { const s = timer(); if (!s) return; setTimer(on ? C.timerPause(s, Date.now()) : C.timerResume(s, Date.now())); renderFocus(); EC.study.onTimer && EC.study.onTimer(); };
EC.study.startTimerQuick = (course) => { if (timer()) return; const s = C.timerStart('free', Date.now(), {course: course || ''}); setTimer(s); lock(true); EC.study.onTimer && EC.study.onTimer(); };
const baseTitle = document.title;
function tickFocus(){
  let s = timer(); if (!s) return;
  const n = C.timerStep(s, Date.now()); if (n.changes !== s.changes){ setTimer(n); if (n.changes > lastChanges) bell(); lastChanges = n.changes; }
  s = n; if (s.phase === 'done') return finishTimer();
  const left = C.timerLeft(s, Date.now()), focus = C.timerFocus(s, Date.now());
  const big = s.free ? mmss(focus) : mmss(left);
  document.title = `${big} · ${s.phase === 'break' ? 'Break' : 'Focus'}`;
  const el = vFocus.querySelector('.ring'); if (!el) return;
  el.querySelector('.rt').textContent = big;
  el.querySelector('.rf').textContent = `${Math.floor(focus / 60000)} min focused`;
  const p = s.free ? (focus % 3600000) / 3600000 : 1 - left / s.phaseLen;
  el.querySelector('circle.pr').style.strokeDashoffset = String(603 * (1 - p));
}
function renderFocus(){
  const D = data(), s = EC.study.timer();
  const logs = D.studylog.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 40);
  const lecOpts = cid => D.lectures.filter(l => l.course === cid).sort((a, b) => a.n - b.n).map(l => `<option value="${esc(l.id)}" ${l.id === UI.flec ? 'selected' : ''}>Lecture ${esc(l.n)}${l.title ? ' – ' + esc(l.title) : ''}</option>`).join('');
  const setup = `<div class="card"><div class="ch"><h2>Focus timer</h2><span class="mut">only work time counts · +1 XP / min</span></div>
    <div class="modes" role="radiogroup" aria-label="Mode">${Object.entries(C.MODES).map(([k, m]) => `<button class="chipb" role="radio" data-fmode="${k}" aria-checked="${(UI.fmode || 'pomo25') === k}">${m.name}</button>`).join('')}</div>
    ${(UI.fmode || 'pomo25') === 'custom' ? `<div class="row"><label class="field">Work min<input class="inp" id="fw" inputmode="numeric" value="30"></label><label class="field">Break min<input class="inp" id="fb" inputmode="numeric" value="5"></label><label class="field">Rounds<input class="inp" id="fr" inputmode="numeric" value="2"></label></div>` : ''}
    ${UI.fmode === 'free' ? '<p class="mut small">Free mode stops by itself after 4 hours.</p>' : ''}
    <div class="row"><label class="field">Course<select class="inp" id="fcs">${courseOpts(D, UI.fcourse || '', 'General study')}</select></label>${UI.fcourse ? `<label class="field">Lecture<select class="inp" id="fls"><option value="">—</option>${lecOpts(UI.fcourse)}</select></label>` : ''}</div>
    <button class="btn pri wide" id="fstart">▶ Start</button></div>`;
  const run = s ? `<div class="card fcard"><div class="ring"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" class="bg"/><circle cx="110" cy="110" r="96" class="pr" style="stroke-dasharray:603;stroke-dashoffset:603"/></svg><div class="rin"><div class="rph">${s.paused ? 'Paused' : s.phase === 'break' ? 'Break' : s.free ? 'Free focus' : 'Focus'}${s.rounds > 1 ? ` · round ${s.round}/${s.rounds}` : ''}</div><div class="rt">--:--</div><div class="rf"></div></div></div>
    <div class="mut">${esc(C.MODES[s.mode] ? C.MODES[s.mode].name : '')}${s.course ? ' · ' + esc(cName(D, s.course)) : ''}</div>
    <div class="row fctl">${s.paused ? '<button class="btn pri" id="fres">▶ Resume</button>' : '<button class="btn" id="fpau">❚❚ Pause</button>'}${s.phase === 'break' ? '<button class="btn" id="fskip">Skip break</button>' : ''}<button class="btn pri" id="fend">■ End & save</button><button class="btn" id="fdis">Discard</button></div></div>` : setup;
  const ed = UI.editLog && db.get('studylog', UI.editLog);
  vFocus.innerHTML = `<div class="scroll"><div class="wrapc">${run}
    <div class="card"><div class="ch"><h2>Study log</h2><button class="btn sm" id="lgnew">+ Log study</button></div>
      ${UI.logForm || ed ? `<div class="row logf"><label class="field">Date<input class="inp" type="date" id="lgd" value="${esc(ed ? ed.date : today())}"></label><label class="field">Course<select class="inp" id="lgc">${courseOpts(D, ed ? ed.course : '', 'General')}</select></label><label class="field">Minutes<input class="inp" id="lgm" inputmode="numeric" value="${esc(ed ? ed.minutes : 30)}"></label><label class="field">Note<input class="inp" id="lgn" value="${esc(ed ? ed.note || '' : '')}"></label><button class="btn pri" id="lgsave">${ed ? 'Save' : 'Add'}</button><button class="btn" id="lgcancel">Cancel</button></div>` : ''}
      <div class="glist">${logs.map(g => `<div class="trow" data-swipe="studylog:${esc(g.id)}"><span class="qdot" style="background:${cColor(D, g.course)}"></span><div class="tt"><div class="tti">${g.minutes} min${g.course ? ' · ' + esc(cName(D, g.course)) : ''}</div><div class="tmeta"><span>${esc(g.date)}</span>${g.focus ? '<span class="tb ok">focus</span>' : '<span class="tb">manual</span>'}${g.note ? `<span>${esc(g.note)}</span>` : ''}<span>+${Math.min(480, g.minutes)} XP</span></div></div><button class="btn sm" data-lgedit="${esc(g.id)}">Edit</button>${delBtn('studylog', g.id)}</div>`).join('') || '<p class="empty">No study yet. Start a timer above.</p>'}</div></div>
  </div></div>`;
  tickFocus();
}
vFocus.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.fmode){ UI.fmode = b.dataset.fmode; renderFocus(); return; }
  if (b.id === 'fstart') return startTimer();
  if (b.id === 'fpau') return EC.study.pauseTimer(true);
  if (b.id === 'fres') return EC.study.pauseTimer(false);
  if (b.id === 'fskip'){ setTimer(C.timerSkipBreak(timer(), Date.now())); renderFocus(); return; }
  if (b.id === 'fend') return finishTimer(false);
  if (b.id === 'fdis'){ if (confirm('Discard this session? Nothing will be logged.')) finishTimer(true); return; }
  if (b.id === 'lgnew'){ UI.logForm = true; UI.editLog = null; renderFocus(); return; }
  if (b.id === 'lgcancel'){ UI.logForm = false; UI.editLog = null; renderFocus(); return; }
  if (b.dataset.lgedit){ UI.editLog = b.dataset.lgedit; UI.logForm = false; renderFocus(); return; }
  if (b.id === 'lgsave'){ const m = Math.floor(+$('#lgm').value); if (!(m > 0)){ $('#lgm').focus(); return; } const old = UI.editLog && db.get('studylog', UI.editLog); act(() => db.put('studylog', Object.assign(old || {focus: false, mode: 'manual', createdAt: Date.now()}, {date: $('#lgd').value || today(), course: $('#lgc').value, minutes: m, note: $('#lgn').value.trim()})), old ? 'Saved' : 'Logged'); UI.logForm = false; UI.editLog = null; renderFocus(); return; }
  common(b);
});
vFocus.addEventListener('change', e => { if (e.target.id === 'fcs'){ UI.fcourse = e.target.value; UI.flec = ''; renderFocus(); } if (e.target.id === 'fls') UI.flec = e.target.value; });
setInterval(() => { if (timer()) tickFocus(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer()){ lock(true); tickFocus(); } });

/* =================================================== STATS =================================================== */
const vStats = $('#v-stats');
function renderStats(){
  const D = data(), t = today(), x = C.computeXP(D, Date.now()), md = C.minutesByDay(D.studylog), lv = C.levelOf(x.total), r = C.rankOf(lv.level);
  const wk = C.weekStart(t), weekMin = D.studylog.filter(g => g.date >= wk).reduce((s, g) => s + (+g.minutes || 0), 0), total = D.studylog.reduce((s, g) => s + (+g.minutes || 0), 0);
  const sessions = D.studylog.filter(g => g.focus), avg = sessions.length ? Math.round(sessions.reduce((s, g) => s + +g.minutes, 0) / sessions.length) : 0;
  const graded = D.exams.filter(C.graded).sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
  vStats.innerHTML = `<div class="scroll"><div class="wrapc">
    ${profileCard(D, x)}
    <div class="tiles six"><div class="tile"><b>${md[t] || 0}/${D.settings.dailyMin}</b><span>min today</span></div><div class="tile"><b>${(weekMin / 60).toFixed(1)}</b><span>hours this week</span></div><div class="tile"><b>${C.streak(D.studylog, t)}🔥</b><span>day streak</span></div><div class="tile"><b>${(total / 60).toFixed(1)}</b><span>total hours</span></div><div class="tile"><b>${sessions.length}</b><span>focus sessions</span></div><div class="tile"><b>${avg}</b><span>avg session (min)</span></div></div>
    <div class="card"><h2>Minutes per day · last 14 days</h2><canvas class="chart" id="ch14"></canvas></div>
    <div class="card"><h2>Minutes per week · last 8 weeks</h2><canvas class="chart" id="ch8"></canvas></div>
    <div class="card"><h2>XP per day · last 14 days</h2><canvas class="chart" id="chx"></canvas></div>
    <div class="card"><h2>This week by course</h2>${D.courses.map(c => { const w = D.studylog.filter(g => g.course === c.id && g.date >= wk).reduce((s, g) => s + +g.minutes, 0), all = D.studylog.filter(g => g.course === c.id).reduce((s, g) => s + +g.minutes, 0); return `<div class="hbar"><span>${esc(c.code || c.name)}</span><div><i style="width:${weekMin ? w / Math.max(1, ...D.courses.map(k => D.studylog.filter(g => g.course === k.id && g.date >= wk).reduce((s, g) => s + +g.minutes, 0))) * 100 : 0}%;background:${esc(c.color)}"></i></div><span>${fmtMin(w)} · ${(all / 60).toFixed(1)} h all</span></div>`; }).join('') || '<p class="mut">No courses yet.</p>'}</div>
    <div class="card"><h2>Grades</h2><table class="t gt"><thead><tr><th>Course</th><th>So far</th><th>Letter</th><th>Need in final</th></tr></thead><tbody>${D.courses.map(c => { const sd = C.standing(D.exams.filter(e => e.course === c.id), c, D.settings.scale); return `<tr><td>${esc(c.code || c.name)}</td><td>${sd.pct == null ? '–' : sd.pct.toFixed(1) + '%'}</td><td>${sd.letter || esc(c.grade || '–')}</td><td class="${sd.needFinal > 100 ? 'warn' : ''}">${sd.needFinal == null ? '–' : sd.needFinal.toFixed(0) + '%'}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="card"><h2>Exam results</h2><canvas class="chart" id="chex"></canvas><div class="exl">${graded.slice(-10).reverse().map(e => { const p = +e.score / C.examMax(e) * 100; return `<span class="tb ${p >= 50 ? 'ok' : 'fail'}">${esc(cName(D, e.course))} ${esc(e.title || '')} · ${esc(e.score)}/${C.examMax(e)}</span>`; }).join('') || '<span class="mut">No grades yet.</span>'}</div></div>
    <div class="card"><h2>Syllabus progress</h2>${D.courses.map(c => { const p = C.syllabusProgress(D.lectures.filter(l => l.course === c.id)); return `<div class="hbar"><span>${esc(c.code || c.name)}</span><div><i style="width:${(p || 0) * 100}%;background:${esc(c.color)}"></i></div><span>${p == null ? '–' : Math.round(p * 100) + '%'}</span></div>`; }).join('') || '<p class="mut">No courses yet.</p>'}</div>
    <div class="card"><h2>Ranks</h2><div class="ranks">${C.RANKS.map(k => `<span class="rank${k.rank === r.rank ? ' cur' : ''}" style="--rk:${k.color}">${k.rank} · ${k.title} <small>Lv ${k.from}+</small></span>`).join('')}</div></div>
  </div></div>`;
  requestAnimationFrame(() => {
    const d14 = [...Array(14)].map((_, i) => C.addDays(t, i - 13));
    bars($('#ch14'), d14.map(d => d.slice(8)), d14.map(d => md[d] || 0));
    const w8 = [...Array(8)].map((_, i) => C.addDays(wk, (i - 7) * 7));
    bars($('#ch8'), w8.map(w => w.slice(5)), w8.map(w => D.studylog.filter(g => g.date >= w && g.date < C.addDays(w, 7)).reduce((s, g) => s + +g.minutes, 0)));
    bars($('#chx'), d14.map(d => d.slice(8)), d14.map(d => x.byDay[d] || 0), {color: r.color});
    lineChart($('#chex'), graded.map(e => ({v: +e.score / C.examMax(e) * 100})));
  });
}

/* =================================================== ME (character, settings, accounts) =================================================== */
const vMe = $('#v-me');
function renderMe(){
  const me = EC.auth.current(), D = data();
  vMe.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="card"><div class="ch"><h2>My character</h2></div><div class="row"><label class="field grow">Name<input class="inp" id="mename" value="${esc(me ? me.name : '')}" maxlength="32"></label><label class="field grow">University<input class="inp" id="meuni" value="${esc(me && me.uni || '')}" maxlength="80" placeholder="e.g. Cairo University"></label><label class="field grow">Faculty / major<input class="inp" id="memaj" value="${esc(me && me.major || '')}" maxlength="80" placeholder="e.g. Mechatronics"></label></div><div id="mecr"></div><button class="btn pri" id="mesave">Save character</button></div>
    <div class="card"><div class="ch"><h2>Settings</h2></div><div class="row"><label class="field">Daily goal (min)<input class="inp" id="sdm" inputmode="numeric" value="${D.settings.dailyMin}"></label><label class="field">Absence limit %<input class="inp" id="sal" inputmode="numeric" value="${D.settings.absenceLimit}"></label><label class="field">Term starts<input class="inp" type="date" id="sss" value="${esc(D.settings.semStart || '')}"></label><label class="field">Term ends<input class="inp" type="date" id="sse" value="${esc(D.settings.semEnd || '')}"></label></div>
      <label class="field">Grade scale (letter minimum, …)<input class="inp" id="ssc" value="${esc(D.settings.scale.map(([l, m]) => l + ' ' + m).join(', '))}"></label><button class="btn" id="sset">Save settings</button></div>
    <div class="card"><div class="ch"><h2>Accounts on this device</h2></div>${EC.auth.accounts().map(a => `<div class="trow"><span class="avf">${A.face(a.avatar, 34)}</span><div class="tt"><div class="tti">${esc(a.name)}${me && a.uid === me.uid ? ' <span class="tb ok">signed in</span>' : ''}</div></div>${me && a.uid === me.uid ? '' : `<button class="btn sm" data-signin="${esc(a.uid)}">Switch</button>`}</div>`).join('')}
      <div class="row"><button class="btn" id="mnew">+ New account</button><button class="btn" id="mout">Sign out</button><button class="btn" id="mexp">Export my data</button><button class="btn" id="mimp">Import</button><input type="file" id="mimpf" accept=".json" hidden><button class="btn danger" id="mdel">Delete this account</button></div>
      <p class="mut small">Accounts and your study data are saved on this device. To study and work on projects with a friend on another device, use the private server below.</p></div>
    ${EC.backup ? EC.backup.card() : ''}
    <div class="card" id="srvc"></div>
  </div></div>`;
  if (EC.serverCard) EC.serverCard($('#srvc'));
  let look = me ? me.avatar : A.DEF;
  A.creator($('#mecr'), look, l => { look = l; });
  $('#mesave').onclick = () => { EC.auth.update({name: $('#mename').value.trim() || 'Student', uni: $('#meuni').value.trim(), major: $('#memaj').value.trim(), avatar: look}); EC.toast('Character saved'); };
}
vMe.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'sset'){ const scale = $('#ssc').value.split(',').map(p => p.trim().split(/\s+/)).filter(p => p.length === 2 && isFinite(+p[1])).map(([l, m]) => [l, +m]).sort((a, z) => z[1] - a[1]); db.setVal('settings', {semStart: $('#sss').value, semEnd: $('#sse').value, dailyMin: Math.max(1, +$('#sdm').value || 60), absenceLimit: Math.max(0, Math.min(100, +$('#sal').value || 25)), scale: scale.length ? scale : C.DEFAULT_SETTINGS.scale}); EC.toast('Settings saved'); return; }
  if (b.dataset.signin){ EC.auth.signIn(b.dataset.signin); EC.go('home'); return; }
  if (b.id === 'mnew'){ EC.study.onboard(true); return; }
  if (b.id === 'mout'){ EC.auth.signOut(); EC.go('study'); return; }
  if (b.id === 'mdel'){ const me = EC.auth.current(); if (me && confirm(`Delete ${me.name} and all of their data on this device?`)){ EC.auth.remove(me.uid); EC.go('study'); } return; }
  if (b.id === 'mexp'){ const D = data(), me = EC.auth.current(); const blob = new Blob([JSON.stringify({app: 'JScalc study', v: 1, account: {name: me.name, avatar: me.avatar}, data: D}, null, 1)], {type: 'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'jscalc-study.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return; }
  if (b.id === 'mimp'){ $('#mimpf').click(); return; }
});
vMe.addEventListener('change', async e => {
  if (e.target.id !== 'mimpf' || !e.target.files[0]) return;
  try { const j = JSON.parse(await e.target.files[0].text()), d = j.data || {}; if (!confirm('Replace your study data with this file?')) return; for (const k of ['courses', 'slots', 'attendance', 'studylog', 'lectures', 'exams', 'tasks', 'events']) if (Array.isArray(d[k])) db.replace(k, d[k]); if (d.settings) db.setVal('settings', d.settings); EC.toast('Imported'); }
  catch (er){ EC.toast('That file could not be read'); }
});

/* =================================================== sign-up =================================================== */
EC.study.onboard = (adding, target) => {
  if (document.getElementById('onb')) return;
  const accs = EC.auth.accounts(), o = document.createElement('div'); o.id = 'onb'; o.className = 'sovl sv onb';
  o.innerHTML = `<div class="sovl-in onb-in" role="dialog" aria-modal="true" aria-labelledby="onbh"><h2 id="onbh">${adding ? 'New account' : 'Welcome to JScalc'}</h2><p class="mut">Your study system: tasks, courses, focus timer, XP and levels. First, make your character.</p>
    ${!adding && accs.length ? `<div class="onb-acc"><div class="mut small">Sign in as</div>${accs.map(a => `<button class="btn" data-acc="${esc(a.uid)}"><span class="avf">${A.face(a.avatar, 30)}</span>${esc(a.name)}</button>`).join('')}</div><div class="mut small">or create a new one:</div>` : ''}
    <div class="row"><label class="field grow">Your name<input class="inp" id="onbn" maxlength="32" placeholder="e.g. Sara" autocomplete="nickname"></label><label class="field grow">University<input class="inp" id="onbu" maxlength="80" placeholder="e.g. Cairo University" autocomplete="organization"></label><label class="field grow">Faculty / major (optional)<input class="inp" id="onbm" maxlength="80" placeholder="e.g. Mechatronics"></label></div><div id="onbc"></div>
    <div class="row"><button class="btn pri" id="onbgo">Create my character</button><button class="btn" id="onbx">${adding ? 'Cancel' : 'Not now'}</button></div>
    ${!adding && EC.backup ? '<div class="row"><button class="btn sm" data-bk="load">Restore a backup file</button><button class="btn sm" data-bk="save">Save a backup of this device</button></div>' : ''}</div>`;
  document.body.appendChild(o);
  let look = A.random();
  A.creator(o.querySelector('#onbc'), look, l => { look = l; });
  o.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.acc){ EC.auth.signIn(b.dataset.acc); o.remove(); EC.go(target || 'home'); }
    if (b.id === 'onbx') o.remove();
    if (b.id === 'onbgo'){ const n = o.querySelector('#onbn').value.trim(); if (!n){ o.querySelector('#onbn').focus(); return; } EC.auth.signUp(n, look, {uni: o.querySelector('#onbu').value.trim(), major: o.querySelector('#onbm').value.trim()}); o.remove(); EC.go(target || 'home'); EC.toast(`Welcome, ${n}!`); }
  });
  setTimeout(() => o.querySelector('#onbn').focus(), 50);
};

/* ---------- swipe and re-render ---------- */
// redraw a screen without losing what the user is typing in it
EC.keepTyping = (root, draw) => {
  const a = document.activeElement, keep = a && root.contains(a) && a.id && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) ? {id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd} : null;
  draw();
  if (keep){ const el = document.getElementById(keep.id); if (el){ el.value = keep.v; el.focus({preventScroll: true}); try { el.setSelectionRange(keep.s, keep.e); } catch (x){} } }
};
[vHome, vTasks, vCourses, vFocus, vStats, vCal].forEach(v => swipe(v, swipeDel));
vStats.addEventListener('click', e => { const b = e.target.closest('button'); if (b) common(b); });
const RENDER = {home: renderHome, tasks: renderTasks, courses: renderCourses, focus: renderFocus, stats: renderStats, me: renderMe, calendar: renderCalendar};
EC.study.render = app => { if (RENDER[app]) RENDER[app](); };
const active = () => { const v = document.querySelector('.view.act'); return v ? v.id.slice(2) : ''; };
let rt = 0;
EC.onData((scope, col) => {
  if (scope === 'auth') updateMe();
  clearTimeout(rt); rt = setTimeout(() => {
    const a = active();
    if (a === 'me' && col !== 'auth' && scope !== 'auth') return; // keep the character editor open while typing
    if (a === 'focus' && col === '$timer'){ if (!!vFocus.querySelector('.ring') === !!timer()) return; }
    if (RENDER[a]) EC.keepTyping(document.getElementById('v-' + a), RENDER[a]);
  }, 30);
});
// header button with the character's face
function updateMe(){ const b = document.getElementById('mebtn'), me = EC.auth.current(); if (b) b.innerHTML = me ? A.face(me.avatar, 30) : '👤'; }
setInterval(() => { const a = active(); if (a === 'tasks' || a === 'home') { const D = data(), now = Date.now(); const sig = D.tasks.map(k => C.taskStatus(k, now)).join(); if (sig !== EC.study._sig){ EC.study._sig = sig; EC.keepTyping(document.getElementById('v-' + a), RENDER[a]); } } }, 30000);
updateMe();
lastLevel = xpState().lv.level;
})();
