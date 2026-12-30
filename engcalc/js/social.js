/* Study room (a table where everyone studies; pause = close the laptop and sleep, leave = take the laptop and walk away)
   and Projects (chat, files in folders, saved notes and links), plus the Tools hub with the engineering apps.
   Live presence goes through EC.net and shared data through EC.shared (cloud.js): today that reaches the other tabs
   of this browser; with the backend in BACKEND.md the same code reaches friends on other devices. */
(function(){
'use strict';
const {$, esc} = EC, A = EC.avatar;
const me = () => EC.auth.current();
const TAB = EC.uid();
const active = () => { const v = document.querySelector('.view.act'); return v ? v.id.slice(2) : ''; };
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : new Date(t).toLocaleDateString(); };
const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();

/* =================================================== STUDY ROOM =================================================== */
const vRoom = $('#v-room');
const R = {room: EC.store.get('room', ''), peers: new Map(), demo: false, bots: [], leaving: new Map()};
function myState(){
  const t = EC.study.timer && EC.study.timer();
  return {status: t && t.phase !== 'done' ? (t.paused || t.phase === 'break' ? 'sleep' : 'study') : 'sleep', since: t ? t.startedAt : Date.now(), mins: t ? Math.floor(EC.studyCore.timerFocus(t, Date.now()) / 60000) : 0};
}
function hello(type){
  const u = me(); if (!u || !R.room) return;
  EC.net.send(Object.assign({t: type || 'state', room: R.room, tab: TAB, uid: u.uid, name: u.name, avatar: u.avatar, at: Date.now()}, myState()));
}
EC.net.on(m => {
  if (!m || m.room !== R.room || m.tab === TAB) return;
  if (m.t === 'bye'){ leave(m.tab); return; }
  const had = R.peers.has(m.tab); R.peers.set(m.tab, m);
  if (m.t === 'hello' && !had) hello('state');
  if (active() === 'room') had ? updateSeat(m.tab) : drawRoom();
});
function leave(id){
  const p = R.peers.get(id); if (!p) return; R.peers.delete(id);
  const el = vRoom.querySelector(`[data-seat="${CSS.escape(id)}"]`);
  if (el){ el.innerHTML = A.svg(p.avatar, {pose: 'walk', label: p.name + ' left'}) + `<div class="seat-n">${esc(p.name)}</div>`; el.classList.add('leaving'); setTimeout(() => { el.remove(); drawRoom(); }, 1700); }
}
setInterval(() => {
  if (!R.room) return; hello('state');
  const now = Date.now(); for (const [k, p] of R.peers) if (now - p.at > 16000) leave(k);
  if (R.demo) botTick();
  if (active() === 'room'){ updateSeat(TAB); const t = vRoom.querySelector('#rmt'); if (t) t.textContent = timerText(); }
}, 5000);
window.addEventListener('pagehide', () => { if (R.room) EC.net.send({t: 'bye', room: R.room, tab: TAB}); });
// demo friends: shows how the room looks with others before the online version
const BOTN = ['Omar', 'Mariam', 'Youssef', 'Nour', 'Hana'];
function botTick(){
  const now = Date.now();
  if (R.bots.length < 3 && Math.random() < 0.4){ const n = BOTN.filter(b => !R.bots.some(x => x.name === b))[0]; if (n){ const b = {t: 'state', room: R.room, tab: 'bot-' + n, uid: 'bot-' + n, name: n, avatar: A.random(), at: now, status: 'study', since: now, mins: 0, bot: true}; R.bots.push(b); R.peers.set(b.tab, b); drawRoom(); } }
  for (const b of R.bots.slice()){
    b.at = now; if (b.status === 'study') b.mins++;
    const r = Math.random();
    if (r < 0.12) b.status = b.status === 'study' ? 'sleep' : 'study';
    else if (r < 0.17){ R.bots = R.bots.filter(x => x !== b); leave(b.tab); continue; }
    R.peers.set(b.tab, b); if (active() === 'room') updateSeat(b.tab);
  }
}
function seatHTML(p, mine){
  const pose = p.status === 'study' ? 'study' : 'sleep';
  return A.svg(p.avatar, {pose, label: `${p.name}: ${pose === 'study' ? 'studying' : 'on a break'}`}) + `<div class="seat-n">${esc(p.name)}${mine ? ' (you)' : ''}${p.bot ? ' · demo' : ''}</div><div class="seat-s">${pose === 'study' ? '📖 ' + ((+p.mins) | 0) + ' min' : '💤 break'}</div>`;
}
function updateSeat(id){
  const el = vRoom.querySelector(`[data-seat="${CSS.escape(id)}"]`); if (!el) return;
  const p = id === TAB ? Object.assign({name: me().name, avatar: me().avatar}, myState()) : R.peers.get(id); if (!p) return;
  if (el.dataset.st !== p.status){ el.dataset.st = p.status; el.innerHTML = seatHTML(p, id === TAB); }
  else { const s = el.querySelector('.seat-s'); if (s) s.textContent = p.status === 'study' ? '📖 ' + ((+p.mins) | 0) + ' min' : '💤 break'; }
}
function timerText(){ const t = EC.study.timer && EC.study.timer(); if (!t) return 'No timer running'; const m = Math.floor(EC.studyCore.timerFocus(t, Date.now()) / 60000); return `${t.paused ? 'Paused' : t.phase === 'break' ? 'Break' : 'Studying'} · ${m} min focused`; }
function drawRoom(){
  const u = me(); if (!u){ vRoom.innerHTML = ''; return; }
  if (!R.room){
    vRoom.innerHTML = `<div class="scroll"><div class="wrapc"><div class="card"><div class="ch"><h2>Study room</h2></div>
      <p>Sit at one table with your friends. Everyone's character studies on a laptop; when someone pauses, their character closes the laptop and naps, and when they leave, they pick up the laptop and walk away.</p>
      <div class="row"><button class="btn pri" id="rmnew">Create a room</button><input class="inp" id="rmcode" placeholder="Room code" aria-label="Room code" maxlength="12" autocapitalize="characters"><button class="btn" id="rmjoin">Join</button></div>
      <p class="mut small">${EC.server && EC.server.on() ? '🔒 Private server is on: your friend on the server joins this room from their device with the same room code.' : 'Without the private server the room works between tabs on this device. To study with a friend on another device, open the private server (Me → Private server) with your access code.'}</p></div>
      <div class="room-demo">${A.svg(u.avatar, {pose: 'study'})}${A.svg(A.random(), {pose: 'sleep'})}${A.svg(A.random(), {pose: 'study'})}</div></div></div>`;
    return;
  }
  const mine = Object.assign({name: u.name, avatar: u.avatar}, myState());
  const peers = [...R.peers.entries()];
  vRoom.innerHTML = `<div class="scroll"><div class="wrapc">
    <div class="card rmhead"><div><div class="mut small">Room code</div><div class="rmcode">${esc(R.room)}</div></div><div class="rmstat"><b>${peers.length + 1}</b> at the table · <span id="rmt">${timerText()}</span></div>
      <div class="row">${EC.study.timer() ? (EC.study.timer().paused ? '<button class="btn pri" id="rmres">▶ Resume</button>' : '<button class="btn" id="rmpau">❚❚ Pause</button>') : '<button class="btn pri" id="rmstart">▶ Start studying</button>'}<button class="btn" id="rmcopy">Copy code</button><button class="btn" id="rmdemo" aria-pressed="${R.demo}">${R.demo ? 'Hide' : 'Show'} demo friends</button><button class="btn danger" id="rmleave">Leave room</button></div></div>
    <div class="scene"><div class="stage"><div class="wall"></div><div class="seats">${`<div class="seat me" data-seat="${TAB}" data-st="${mine.status}">${seatHTML(mine, true)}</div>` + peers.map(([k, p]) => `<div class="seat joining" data-seat="${esc(k)}" data-st="${esc(p.status)}">${seatHTML(p)}</div>`).join('')}</div><div class="table"></div></div></div>
  </div></div>`;
  setTimeout(() => vRoom.querySelectorAll('.seat.joining').forEach(s => s.classList.remove('joining')), 900);
}
function joinRoom(c){
  c = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); if (!c) return;
  R.room = c; EC.store.set('room', c); R.peers.clear();
  if (!EC.study.timer()) EC.study.startTimerQuick('');
  hello('hello'); drawRoom();
}
vRoom.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'rmnew') joinRoom(code());
  if (b.id === 'rmjoin'){ const v = $('#rmcode').value; if (!v.trim()) return $('#rmcode').focus(); joinRoom(v); }
  if (b.id === 'rmstart'){ EC.study.startTimerQuick(''); }
  if (b.id === 'rmpau') EC.study.pauseTimer(true);
  if (b.id === 'rmres') EC.study.pauseTimer(false);
  if (b.id === 'rmcopy'){ (navigator.clipboard ? navigator.clipboard.writeText(R.room) : Promise.reject()).then(() => EC.toast('Room code copied'), () => EC.toast('Code: ' + R.room)); }
  if (b.id === 'rmdemo'){ R.demo = !R.demo; if (!R.demo){ R.bots.forEach(x => leave(x.tab)); R.bots = []; } else botTick(); drawRoom(); }
  if (b.id === 'rmleave'){
    const el = vRoom.querySelector(`[data-seat="${TAB}"]`), u = me();
    EC.net.send({t: 'bye', room: R.room, tab: TAB});
    const done = () => { R.room = ''; EC.store.set('room', ''); R.peers.clear(); R.bots = []; R.demo = false; if (EC.study.timer()) EC.study.finishTimer(false); drawRoom(); };
    if (el){ el.innerHTML = A.svg(u.avatar, {pose: 'walk'}) + `<div class="seat-n">${esc(u.name)}</div>`; el.classList.add('leaving'); setTimeout(done, 1600); } else done();
  }
});
vRoom.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'rmcode') $('#rmjoin').click(); });
// the room follows the focus timer (pause there = sleep here)
EC.study.onTimer = () => { hello('state'); if (active() === 'room') drawRoom(); };
if (R.room) setTimeout(() => hello('hello'), 300);

/* =================================================== PROJECTS =================================================== */
const vProj = $('#v-projects');
const S = EC.shared;
const P = {open: null, tab: 'chat', folder: ''};
const myProjects = () => { const u = me(); return u ? S.all('projects').filter(p => (p.members || []).includes(u.uid)).sort((a, b) => (b.last || b.created) - (a.last || a.created)) : []; };
const who = uid => (EC.server ? EC.server.person(uid) : EC.auth.accounts().find(x => x.uid === uid));
const nameOf = uid => { const a = who(uid); return a ? a.name : 'Someone'; };
const faceOf = (uid, n = 30) => { const a = who(uid); return A.face(a && a.avatar ? a.avatar : A.DEF, n); };
const touch = p => S.put('projects', Object.assign({}, S.get('projects', p.id), {last: Date.now()}));
const size = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
function drawProjects(){
  const u = me(); if (!u){ vProj.innerHTML = ''; return; }
  const p = P.open && S.get('projects', P.open);
  if (!p || !(p.members || []).includes(u.uid)){ P.open = null; return drawList(); }
  const tabs = [['chat', 'Chat'], ['files', 'Files'], ['saved', 'Saved'], ['team', 'Team']];
  let body = '';
  if (P.tab === 'chat'){
    const msgs = S.all('msg.' + p.id).sort((a, b) => a.at - b.at).slice(-300);
    body = `<div class="chat" id="chatlog" aria-live="polite">${msgs.map(m => `<div class="msg${m.uid === u.uid ? ' mine' : ''}" data-swipe="msg.${esc(p.id)}:${esc(m.id)}"><span class="avf">${faceOf(m.uid)}</span><div class="bub"><div class="mh"><b>${esc(nameOf(m.uid))}</b><span>${ago(m.at)}</span></div><div class="mt">${esc(m.text)}</div></div>${m.uid === u.uid ? `<button class="xbtn" data-mdel="${esc(m.id)}" aria-label="Delete message">×</button>` : ''}</div>`).join('') || '<p class="empty">No messages yet. Say hi 👋</p>'}</div>
      <div class="row chatin"><textarea class="inp" id="chtx" rows="1" placeholder="Message ${esc(p.name)}…" aria-label="Message" maxlength="2000"></textarea><button class="btn pri" id="chsend">Send</button></div>`;
  } else if (P.tab === 'files'){
    const all = S.all('files.' + p.id), folders = [...new Set(all.filter(f => f.kind === 'folder').map(f => f.name).concat(all.filter(f => f.folder).map(f => f.folder)))].sort();
    const list = all.filter(f => f.kind !== 'folder' && (f.folder || '') === P.folder).sort((a, b) => b.at - a.at);
    body = `<div class="fbar"><button class="chipb" data-fold="" aria-pressed="${P.folder === ''}">📁 All (root)</button>${folders.map(f => `<button class="chipb" data-fold="${esc(f)}" aria-pressed="${P.folder === f}">📁 ${esc(f)}</button>`).join('')}<button class="btn sm" id="fnew">+ Folder</button></div>
      <div class="drop" id="fdrop"><input type="file" id="fup" multiple hidden><button class="btn pri" id="fpick">⬆ Upload files</button><span class="mut">or drop them here · into ${P.folder ? '“' + esc(P.folder) + '”' : 'the root'}</span></div>
      <div class="flist">${list.map(f => `<div class="trow" data-swipe="files.${esc(p.id)}:${esc(f.id)}"><span class="ficon">${/^image\//.test(f.type) ? '🖼' : /pdf/.test(f.type) ? '📕' : /zip|rar|7z/.test(f.name) ? '🗜' : '📄'}</span><div class="tt"><div class="tti">${esc(f.name)}</div><div class="tmeta"><span>${size(f.size)}</span><span>${esc(nameOf(f.by))}</span><span>${ago(f.at)}</span></div></div><button class="btn sm" data-fget="${esc(f.id)}">Open</button><button class="xbtn" data-fdel="${esc(f.id)}" aria-label="Delete file">×</button></div>`).join('') || '<p class="empty">No files in this folder.</p>'}</div>`;
  } else if (P.tab === 'saved'){
    const items = S.all('saved.' + p.id).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.at - a.at);
    body = `<div class="card sform"><div class="row"><input class="inp" id="svt" placeholder="Title (e.g. Report outline, Useful video)" aria-label="Title"><input class="inp" id="svu" placeholder="Link (optional)" aria-label="Link" inputmode="url"></div><textarea class="inp" id="svb" rows="3" placeholder="Note…" aria-label="Note"></textarea><button class="btn pri" id="svadd">Save for later</button></div>
      <div class="slist">${items.map(s => `<div class="card sitem${s.pin ? ' pin' : ''}" data-swipe="saved.${esc(p.id)}:${esc(s.id)}"><div class="ch"><h3>${s.pin ? '📌 ' : ''}${esc(s.title || 'Untitled')}</h3><span class="mut small">${esc(nameOf(s.by))} · ${ago(s.at)}</span></div>${s.url ? `<a href="${esc(/^https?:\/\//i.test(s.url) ? s.url : 'https://' + s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>` : ''}${s.body ? `<p class="sb">${esc(s.body)}</p>` : ''}<div class="row"><button class="btn sm" data-spin="${esc(s.id)}">${s.pin ? 'Unpin' : 'Pin'}</button><button class="btn sm" data-sdel="${esc(s.id)}">Delete</button></div></div>`).join('') || '<p class="empty">Save notes, links and ideas the team needs later.</p>'}</div>`;
  } else {
    body = `<div class="card"><div class="ch"><h2>Members</h2></div>${(p.members || []).map(m => `<div class="trow"><span class="avf">${faceOf(m, 34)}</span><div class="tt"><div class="tti">${esc(nameOf(m))}${m === p.owner ? ' <span class="tb ok">owner</span>' : ''}</div></div></div>`).join('')}
      <p>Invite friends with this code: <b class="rmcode">${esc(p.code)}</b> <button class="btn sm" id="pcopy">Copy</button></p>
      <div class="row"><button class="btn danger" id="pleave">${p.owner === u.uid ? 'Delete project' : 'Leave project'}</button></div></div>`;
  }
  vProj.innerHTML = `<div class="scroll"><div class="wrapc"><div class="chead" style="--c:${esc(p.color)}"><button class="btn sm" id="pback">← Projects</button><div class="chn"><b>${esc(p.name)}</b> <span class="mut">${(p.members || []).length} member${(p.members || []).length > 1 ? 's' : ''}</span></div></div>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-ptab="${k}" aria-selected="${P.tab === k}">${l}</button>`).join('')}</div>${body}</div></div>`;
  const log = $('#chatlog'); if (log) log.scrollTop = log.scrollHeight;
}
function drawList(){
  const ps = myProjects();
  vProj.innerHTML = `<div class="scroll"><div class="wrapc"><div class="card"><div class="ch"><h2>Projects</h2></div>
    <p class="mut">A space for each team project: chat, files sorted in folders, and saved notes and links.</p>
    <div class="row"><input class="inp" id="pname" placeholder="Project name (e.g. Robotics arm)" aria-label="Project name" maxlength="60"><button class="btn pri" id="pnew">+ New project</button></div>
    <div class="row"><input class="inp" id="pcode" placeholder="Invite code" aria-label="Invite code" maxlength="8" autocapitalize="characters"><button class="btn" id="pjoin">Join with code</button></div>
    <p class="mut small">Today projects are shared between the accounts on this device. With the online version (BACKEND.md) friends join from their own devices.</p></div>
    <div class="plist">${ps.map(p => { const n = S.all('msg.' + p.id).length, f = S.all('files.' + p.id).filter(x => x.kind !== 'folder').length; return `<button class="card pitem" data-popen="${esc(p.id)}" style="--c:${esc(p.color)}"><b>${esc(p.name)}</b><span class="mut">${(p.members || []).length} members · ${n} messages · ${f} files</span><span class="pfaces">${(p.members || []).slice(0, 5).map(m => faceOf(m, 24)).join('')}</span></button>`; }).join('') || '<p class="empty">No projects yet.</p>'}</div></div></div>`;
}
async function upload(files){
  const p = S.get('projects', P.open), u = me(); if (!p || !files.length) return;
  for (const f of files){
    if (f.size > 50 * 1048576){ EC.toast(`${f.name} is over 50 MB`); continue; }
    const id = EC.uid();
    try { await EC.files.put(id, f); S.put('files.' + p.id, {id, name: f.name.slice(0, 200), type: f.type, size: f.size, folder: P.folder, by: u.uid, at: Date.now()}); }
    catch (e){ EC.toast('Could not save ' + f.name); }
  }
  touch(p); EC.toast(`${files.length} file${files.length > 1 ? 's' : ''} uploaded`);
}
vProj.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const u = me(), p = P.open && S.get('projects', P.open);
  if (b.id === 'pnew'){ const n = $('#pname').value.trim(); if (!n) return $('#pname').focus(); $('#pname').value = ''; const colors = ['#3d6fd8', '#d84a5b', '#2aa876', '#f2b134', '#7b4fd1', '#1fb5c9']; const np = S.put('projects', {name: n, owner: u.uid, members: [u.uid], code: code(), color: colors[S.all('projects').length % colors.length], created: Date.now()}); P.open = np.id; P.tab = 'chat'; drawProjects(); return; }
  if (b.id === 'pjoin'){ const c = $('#pcode').value.trim().toUpperCase(); $('#pcode').value = ''; const f = S.all('projects').find(x => x.code === c); if (!f){ EC.toast('No project with that code'); return; } if (!f.members.includes(u.uid)) S.put('projects', Object.assign({}, f, {members: f.members.concat([u.uid])})); P.open = f.id; drawProjects(); return; }
  if (b.dataset.popen){ P.open = b.dataset.popen; P.tab = 'chat'; P.folder = ''; drawProjects(); return; }
  if (!p) return;
  if (b.id === 'pback'){ P.open = null; drawProjects(); return; }
  if (b.dataset.ptab){ P.tab = b.dataset.ptab; drawProjects(); return; }
  if (b.id === 'chsend') return send();
  if (b.dataset.mdel){ const col = 'msg.' + p.id, old = S.get(col, b.dataset.mdel); S.del(col, b.dataset.mdel); EC.toast('Message deleted', 'Undo', () => S.put(col, old)); return; }
  if (b.dataset.fold != null){ P.folder = b.dataset.fold; drawProjects(); return; }
  if (b.id === 'fnew'){ const n = (prompt('Folder name') || '').trim().replace(/[\\/]/g, '-').slice(0, 60); if (n){ S.put('files.' + p.id, {kind: 'folder', name: n, by: u.uid, at: Date.now()}); P.folder = n; } return; }
  if (b.id === 'fpick'){ $('#fup').click(); return; }
  if (b.dataset.fget){ const f = S.get('files.' + p.id, b.dataset.fget); try { const blob = await EC.files.get(f.id); if (!blob) throw 0; const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = f.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); } catch (er){ EC.toast('This file is on another device'); } return; }
  if (b.dataset.fdel){ const col = 'files.' + p.id, f = S.get(col, b.dataset.fdel); if (!confirm(`Delete ${f.name}?`)) return; S.del(col, f.id); EC.files.del(f.id).catch(() => {}); return; }
  if (b.id === 'svadd'){ const t = $('#svt').value.trim(), url = $('#svu').value.trim(), body = $('#svb').value.trim(); if (!t && !url && !body) return $('#svt').focus(); S.put('saved.' + p.id, {title: t.slice(0, 120), url: url.slice(0, 500), body: body.slice(0, 5000), by: u.uid, at: Date.now(), pin: false}); touch(p); return; }
  if (b.dataset.spin){ const col = 'saved.' + p.id, s = S.get(col, b.dataset.spin); S.put(col, Object.assign({}, s, {pin: !s.pin})); return; }
  if (b.dataset.sdel){ const col = 'saved.' + p.id, s = S.get(col, b.dataset.sdel); S.del(col, s.id); EC.toast('Deleted', 'Undo', () => S.put(col, s)); return; }
  if (b.id === 'pcopy'){ (navigator.clipboard ? navigator.clipboard.writeText(p.code) : Promise.reject()).then(() => EC.toast('Invite code copied'), () => EC.toast('Code: ' + p.code)); return; }
  if (b.id === 'pleave'){
    if (p.owner === u.uid){ if (!confirm(`Delete “${p.name}” with its chat, files and saved items?`)) return; for (const f of S.all('files.' + p.id)) if (f.kind !== 'folder') EC.files.del(f.id).catch(() => {}); ['msg.', 'files.', 'saved.'].forEach(k => S.replace(k + p.id, [])); S.del('projects', p.id); }
    else S.put('projects', Object.assign({}, p, {members: p.members.filter(m => m !== u.uid)}));
    P.open = null; drawProjects();
  }
});
function send(){ const t = $('#chtx'), p = S.get('projects', P.open), text = t.value.trim(); if (!text || !p) return; t.value = ''; S.put('msg.' + p.id, {uid: me().uid, text: text.slice(0, 2000), at: Date.now()}); touch(p); setTimeout(() => { const x = $('#chtx'); if (x) x.focus(); }, 0); }
vProj.addEventListener('keydown', e => {
  if (e.target.id === 'chtx' && e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); send(); }
  if (e.key === 'Enter' && e.target.id === 'pname') $('#pnew').click();
  if (e.key === 'Enter' && e.target.id === 'pcode') $('#pjoin').click();
});
vProj.addEventListener('change', e => { if (e.target.id === 'fup'){ upload([...e.target.files]); e.target.value = ''; } });
vProj.addEventListener('dragover', e => { if (e.target.closest('#fdrop')){ e.preventDefault(); e.target.closest('#fdrop').classList.add('over'); } });
vProj.addEventListener('dragleave', e => { const d = e.target.closest('#fdrop'); if (d) d.classList.remove('over'); });
vProj.addEventListener('drop', e => { const d = e.target.closest('#fdrop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); upload([...e.dataTransfer.files]); });

/* =================================================== MIND MAPS =================================================== */
// "Calculator" and "Study life" open as a mind map: the group in the middle, a branch to every app
const MAPS = {
  hub: {title: 'Calculator', sub: 'Engineering tools', items: [['calc', 'Calculator', 'Scientific calculator with steps'], ['graph', 'Graphs', 'Plot functions in 2D and 3D'], ['solve', 'Solver', 'Equations, systems, matrices'], ['lab', 'Lab', 'MATLAB-style scripts and plots'], ['sim', 'Arduino', 'Code + 3D circuit simulator'], ['elec', 'Circuits', 'Solve electric circuits'], ['circuit', 'Logic', 'Logic gates and truth tables'], ['mech', 'Machine design', 'Shafts, gears, bearings…'], ['calculus', 'Calculus', 'Differential equations, double and improper integrals'], ['linalg', 'Linear algebra', 'Row steps, bases, eigenvalues, LU'], ['practice', 'Practice', 'New numbers, marked, with a score'], ['materials', 'Materials', 'Tests, hardness, fatigue, crystals, phases'], ['ecalc', 'Electrical', 'Ohm, phasors, resonance, power, L and C'], ['mecha', 'Mechatronics', 'Sensors, ADC, response, motors, timers'], ['robo', 'Mobile robots', 'Wheel kinematics, ICR, odometry'], ['plc', 'PLC', 'Ladder logic, timers, PID'], ['db', 'Database', 'ERD, schema and SQL, converted both ways'], ['code', 'Coding', 'Python, C, C++, Java, JavaScript, web'], ['tools', 'Engineering tools', 'Units, constants, converters'], ['dev', 'Developer tools', 'Bases, bits, encoders'], ['notes', 'Notes', 'Handwriting with recognition']]},
  study: {title: 'Study life', sub: 'Your study system', items: [['home', 'Today', 'Quests, level and what to study'], ['tasks', 'Tasks', 'To-do list with XP'], ['courses', 'Courses', 'Timetable, syllabus, exams'], ['calendar', 'Calendar', 'Classes, rooms, exams, deadlines'], ['focus', 'Focus', 'Pomodoro timer and study log'], ['stats', 'Stats', 'Charts and grades'], ['room', 'Study room', 'Study at one table with friends'], ['projects', 'Projects', 'Team chat, files, saved items'], ['me', 'Me', 'Character, university, settings']]}
};
EC.maps = MAPS;
const mapRO = {};
function drawMap(id){
  const v = $('#v-' + id), M = MAPS[id], icon = a => { const b = document.querySelector(`#dock [data-app="${a}"] svg`); return b ? b.outerHTML : ''; };
  const cat = document.querySelector(`#dock .cat[data-app="${id}"] svg`), u = me();
  const extra = id === 'study' && u ? `<span class="mm-me">${A.face(u.avatar, 44)}</span>` : '';
  v.innerHTML = `<div class="scroll"><div class="mm" role="navigation" aria-label="${M.title}"><svg class="mm-lines" aria-hidden="true"></svg>
    <button class="mm-c" data-mmc>${extra || (cat ? cat.outerHTML : '')}<b>${M.title}</b><span>${id === 'study' && u ? esc(u.name) : M.sub}</span></button>
    ${M.items.map(([a, n, d], i) => `<button class="mm-n" data-app="${a}" style="--i:${i}">${icon(a)}<b>${n}</b><span>${d}</span></button>`).join('')}</div></div>`;
  const mm = v.querySelector('.mm');
  layout(mm);
  if (!mapRO[id] && window.ResizeObserver){ mapRO[id] = new ResizeObserver(() => { const m = v.querySelector('.mm'); if (m && v.classList.contains('act')) layout(m, true); }); mapRO[id].observe(v); }
}
function layout(mm, still){
  const W = mm.clientWidth, nodes = [...mm.querySelectorAll('.mm-n')], c = mm.querySelector('.mm-c'), svg = mm.querySelector('.mm-lines'), n = nodes.length;
  const wide = W >= 700;
  let H, cx, cy, pos;
  if (wide && n > 13 && W >= 1000){ // many tools: two columns on each side, the rest in a last row under the centre
    const rows = Math.floor(n / 4), k = n % 4, gap = 124, X4 = [.1, .29, .71, .9], last = [[], [.5], [.36, .64], [.25, .5, .75]][k];
    H = rows * gap + (k ? gap : 0) + 30; cx = W / 2; cy = 15 + rows * gap / 2;
    pos = nodes.map((_, i) => i < rows * 4 ? [W * X4[i % 4], 15 + gap / 2 + Math.floor(i / 4) * gap + (i % 4 === 1 || i % 4 === 2 ? 14 : -6)] : [W * last[i - rows * 4], 15 + rows * gap + gap / 2]);
  } else if (wide && n > 13){
    cx = W / 2; cy = 56; const rows = Math.ceil(n / 4); pos = nodes.map((_, i) => [W * [.13, .36, .64, .87][i % 4], 190 + Math.floor(i / 4) * 112]); H = 190 + (rows - 1) * 112 + 70;
  } else if (wide){
    const more = Math.max(0, n - 11) * 40; H = Math.max(520, Math.min(720, W * 0.62) + more); cx = W / 2; cy = H / 2;
    const rx = W / 2 - 100, ry = H / 2 - 56;
    pos = nodes.map((_, i) => { const t = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  } else {
    cx = W / 2; cy = 56; const rows = Math.ceil(n / 2), gap = 104;
    pos = nodes.map((_, i) => [i % 2 ? W * 0.75 : W * 0.25, 170 + Math.floor(i / 2) * gap]);
    H = 170 + (rows - 1) * gap + 70;
  }
  mm.style.height = H + 'px';
  c.style.left = cx + 'px'; c.style.top = cy + 'px';
  nodes.forEach((b, i) => { b.style.left = pos[i][0] + 'px'; b.style.top = pos[i][1] + 'px'; });
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.innerHTML = pos.map(([x, y], i) => {
    const d = wide && cy > 60 ? `M${cx} ${cy} Q${(cx + x) / 2 + (y - cy) * 0.18} ${(cy + y) / 2 - (x - cx) * 0.18} ${x} ${y}` : `M${cx} ${cy + 40} C${cx} ${y} ${cx} ${y} ${x} ${y}`;
    return `<path d="${d}" pathLength="1" style="--i:${i}"/>`;
  }).join('');
  mm.classList.toggle('still', !!still);
}
['hub', 'study'].forEach(id => $('#v-' + id).addEventListener('click', e => {
  const b = e.target.closest('[data-app]'); if (b){ EC.go(b.dataset.app); return; }
  if (e.target.closest('[data-mmc]')) EC.go(id === 'hub' ? 'calc' : 'home');
}));

/* ---------- re-render on changes ---------- */
let rt = 0;
EC.onData((scope, col) => {
  if (scope === 'auth'){ if (active() === 'study') drawMap('study'); if (active() === 'room') drawRoom(); if (active() === 'projects') drawProjects(); return; }
  if (scope !== 'ec.s.' || active() !== 'projects') return;
  clearTimeout(rt); rt = setTimeout(() => EC.keepTyping(vProj, drawProjects), 30);
});
EC.social = {drawRoom, drawProjects, drawMap, room: R, TAB};
})();
