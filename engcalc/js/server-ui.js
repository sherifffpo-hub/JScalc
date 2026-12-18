/* The "Private server" card on the Me screen: enter the access code to share the study room and projects
   with the other member on their own device (EC.server in cloud.js does the work). */
(function(){
'use strict';
const {esc} = EC;
const ST = {on: '🟢 Connected', connecting: '🟡 Connecting…', offline: '🟠 Offline: changes are sent when the connection is back', error: '🔴 Server problem', off: 'Off'};
let box = null, msg = '', full = null, ask = false;
function draw(){
  if (!box || !box.isConnected) return;
  const S = EC.server, on = S.on(), me = EC.auth.current(), A = EC.avatar;
  const face = m => `<span class="avf">${A.face(m.avatar || A.DEF, 30)}</span>`;
  const mem = S.members();
  box.innerHTML = `<div class="ch"><h2>🔒 Private server</h2></div>` + (on
    ? `<p>${ST[S.state()] || ''}</p>
      <div class="mut small">Members (${mem.length} of 2)</div>
      ${mem.map(m => `<div class="trow">${face(m)}<div class="tt"><div class="tti">${esc(m.name || 'Member')}${me && m.uid === me.uid ? ' <span class="tb ok">you</span>' : ''}</div></div></div>`).join('')}
      <p class="mut small">Projects, chat, files and the study room are shared with the members. Your courses, timetable and other study data stay on this device.</p>
      <div class="row"><input class="inp" id="srvnew" type="password" autocomplete="new-password" placeholder="New code (8+ characters)" aria-label="New access code" style="max-width:240px"><button class="btn" id="srvrecode">Change code</button><button class="btn danger" id="srvleave">Leave on this device</button></div>`
    : `<p>A server for you and one friend. Both of you enter the same access code; nobody without it can see or change anything.</p>
      <div class="row"><input class="inp" id="srvcode" type="password" autocomplete="off" placeholder="Access code" aria-label="Access code" style="max-width:260px"><button class="btn" id="srvshow" aria-pressed="false">Show</button><button class="btn pri" id="srvjoin">Join</button></div>
      ${ask ? `<div class="row"><span>This server has no code yet. Make the code above the server's code? (at least 8 characters; give it only to your friend)</span><button class="btn pri" id="srvmake">Create server with this code</button></div>` : ''}
      ${full ? `<div class="mut small">The server is full. If one of these is an old browser of yours (its data was cleared), free its seat:</div>${full.map(m => `<div class="trow">${face(m)}<div class="tt"><div class="tti">${esc(m.name || 'Member')}</div><div class="mut small">last seen ${esc(new Date(m.seen).toLocaleString())}</div></div><button class="btn sm" data-kick="${esc(m.uid)}">Free seat</button></div>`).join('')}` : ''}`)
    + (msg ? `<p class="mut small" role="status">${esc(msg)}</p>` : '');
}
async function act(b){
  const S = EC.server, code = () => (box.querySelector('#srvcode') || {}).value || '';
  try {
    if (b.id === 'srvshow'){ const i = box.querySelector('#srvcode'); const sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; b.textContent = sh ? 'Hide' : 'Show'; return; }
    if (b.id === 'srvjoin' || b.id === 'srvmake'){
      if (!code().trim()){ box.querySelector('#srvcode').focus(); return; }
      msg = 'Checking the code…'; full = null; const keep = code(); draw(); box.querySelector('#srvcode').value = keep;
      try { await S.join(keep, b.id === 'srvmake'); msg = ''; ask = false; EC.toast('Private server on'); }
      catch (e){ msg = e.message; ask = e.code === 'noserver'; full = e.code === 'full' ? e.members : null; }
      draw(); const i = box.querySelector('#srvcode'); if (i && !S.on()) i.value = keep; return;
    }
    if (b.dataset.kick){ if (!confirm('Free this seat? That browser will need the code again.')) return; const keep = code(); full = await S.kick(keep, b.dataset.kick); msg = 'Seat freed: press Join.'; full = null; draw(); box.querySelector('#srvcode').value = keep; return; }
    if (b.id === 'srvleave'){ if (!confirm('Leave the private server on this device? You can join again with the code.')) return; S.leave(); msg = ''; draw(); return; }
    if (b.id === 'srvrecode'){ const v = box.querySelector('#srvnew').value; await S.recode(v); msg = 'Code changed: give the new code to your friend.'; draw(); return; }
  } catch (e){ msg = e.message; draw(); }
}
EC.serverCard = el => {
  box = el; msg = ''; full = null; ask = false; draw();
  if (!el._srv){ el._srv = 1; el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) act(b); }); el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'srvcode') act({id: 'srvjoin', dataset: {}}); }); }
};
EC.onData(scope => { if (scope === 'server' || scope === 'auth') draw(); });
})();
