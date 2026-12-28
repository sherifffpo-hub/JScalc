/* Accounts and data storage.
   Accounts and per-user data stay on the device (localStorage), project files in IndexedDB,
   and other open tabs see changes through the 'storage' event and a BroadcastChannel (live presence).
   With the private server on (EC.server, entered with an access code), the shared data (projects, chat, files,
   saved items), the project files and the study-room presence also go to a small Supabase server
   (server/private-server.sql), so two people on different devices study and work together.
   The rest of the app only uses EC.auth, EC.db, EC.shared, EC.files and EC.net, so moving to a server
   (see BACKEND.md: Firebase Auth + Firestore + Storage + Realtime Database) swaps this file only. */
(function(){
'use strict';
const EC = window.EC = window.EC || {};
const LS = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e){ EC.toast && EC.toast('Storage is full: delete some files or old data.'); return false; } }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
EC.uid = uid;
const listeners = new Set();
const emit = (scope, col) => listeners.forEach(f => { try { f(scope, col); } catch (e){ console.error(e); } });

/* ---------- accounts ---------- */
EC.auth = {
  accounts: () => LS.get('ec.accounts', []),
  current(){ const id = LS.get('ec.uid', null); return this.accounts().find(a => a.uid === id) || null; },
  signUp(name, avatar, extra = {}){
    const a = {uid: uid(), name: String(name).trim().slice(0, 32) || 'Student', uni: String(extra.uni || '').slice(0, 80), major: String(extra.major || '').slice(0, 80), avatar, created: Date.now()};
    LS.set('ec.accounts', this.accounts().concat([a])); LS.set('ec.uid', a.uid); emit('auth'); return a;
  },
  signIn(id){ if (this.accounts().some(a => a.uid === id)){ LS.set('ec.uid', id); emit('auth'); } },
  signOut(){ localStorage.removeItem('ec.uid'); emit('auth'); },
  update(patch){ const cur = this.current(); if (!cur) return; LS.set('ec.accounts', this.accounts().map(a => a.uid === cur.uid ? Object.assign({}, a, patch) : a)); emit('auth'); },
  remove(id){ LS.set('ec.accounts', this.accounts().filter(a => a.uid !== id)); for (const k of Object.keys(localStorage)) if (k.startsWith(`ec.u.${id}.`)) localStorage.removeItem(k); if (LS.get('ec.uid') === id) localStorage.removeItem('ec.uid'); emit('auth'); }
};

/* ---------- collections: per user (EC.db) and shared between users (EC.shared) ---------- */
function store(prefix, hook, scope){
  const key = col => prefix() + col;
  const tell = col => emit(scope ? scope() : prefix(), col);
  return {
    map: col => LS.get(key(col), {}),
    all(col){ return Object.values(this.map(col)); },
    get(col, id){ return this.map(col)[id] || null; },
    put(col, doc){ const m = this.map(col); if (!doc.id) doc.id = uid(); m[doc.id] = doc; LS.set(key(col), m); tell(col); hook && hook('put', col, doc.id, doc); return doc; },
    del(col, id){ const m = this.map(col); const old = m[id]; delete m[id]; LS.set(key(col), m); tell(col); hook && hook('put', col, id, null); return old; },
    replace(col, docs){ const m = {}; for (const d of docs){ if (!d.id) d.id = uid(); m[d.id] = d; } LS.set(key(col), m); tell(col); hook && hook('replace', col, null, docs); },
    getVal(name, d){ return LS.get(key('$' + name), d); },
    setVal(name, v){ LS.set(key('$' + name), v); tell('$' + name); }
  };
}
EC.db = store(() => { const a = EC.auth.current(); return `ec.u.${a ? a.uid : 'guest'}.`; });
EC.shared = store(() => srvOn() ? 'ec.r.' : 'ec.s.', (op, col, id, doc) => { if (srvOn()) push(op === 'put' ? {op, col, id, doc} : {op, col, docs: doc}); }, () => 'ec.s.');
EC.onData = f => { listeners.add(f); return () => listeners.delete(f); };
// other tabs: localStorage changes arrive as 'storage' events
window.addEventListener('storage', e => { if (!e.key || !e.key.startsWith('ec.')) return; const m = /^ec\.(u\.[^.]+\.|s\.|r\.)(.+)$/.exec(e.key); if (e.key === 'ec.uid' || e.key === 'ec.accounts' || e.key === 'ec.srv') emit('auth'); else if (m) emit(m[1] === 's.' || m[1] === 'r.' ? 'ec.s.' : 'ec.' + m[1], m[2]); });

/* ---------- live messages between open tabs (presence in the study room) ---------- */
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jscalc-net') : null;
const netL = new Set();
if (bc) bc.onmessage = e => netL.forEach(f => f(e.data));
EC.net = {
  send(msg){ if (bc) bc.postMessage(msg); wsSend('net', msg); },
  on(f){ netL.add(f); return () => netL.delete(f); },
  live: !!bc
};

/* ---------- files (IndexedDB) ---------- */
let dbp = null;
const idb = () => dbp || (dbp = new Promise((ok, bad) => { if (!window.indexedDB) return bad(new Error('No IndexedDB')); const r = indexedDB.open('jscalc-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }));
const tx = (mode, fn) => idb().then(db => new Promise((ok, bad) => { const t = db.transaction('f', mode), s = t.objectStore('f'); const r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => bad(t.error); }));
const local = {
  put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
  get: id => tx('readonly', s => s.get(id)),
  del: id => tx('readwrite', s => s.delete(id))
};
const b64 = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
// with the private server, a project file is also kept on the server (up to 6 MB) so the other member can download it
EC.files = {
  async put(id, blob){
    await local.put(id, blob);
    if (srvOn()){
      if (blob.size > 6 * 1048576) throw new Error('Files on the private server can be up to 6 MB');
      const r = await call('jsc_fput', {p_id: id, p_data: await b64(blob), p_type: blob.type || '', p_size: blob.size});
      if (!r.ok) throw new Error('The server did not take the file (' + r.err + ')');
    }
  },
  async get(id){
    const b = await local.get(id).catch(() => null); if (b || !srvOn()) return b;
    const r = await call('jsc_fget', {p_id: id}); if (!r.ok) return null;
    const bin = atob(r.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const blob = new Blob([u8], {type: r.type || ''}); local.put(id, blob).catch(() => {}); return blob;
  },
  // every file kept on this device, and putting one back, for the backup file
  dump: () => idb().then(db => new Promise((ok, bad) => { const out = [], r = db.transaction('f', 'readonly').objectStore('f').openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return ok(out); out.push([c.key, c.value]); c.continue(); }; r.onerror = () => bad(r.error); })),
  keep: (id, blob) => local.put(id, blob),
  async del(id){ await local.del(id).catch(() => {}); if (srvOn()) await call('jsc_fdel', {p_id: id}).catch(() => {}); }
};

/* ---------- private server (Supabase): shared data, files and presence for the members who know the access code ----------
   The code is checked on the server (only its bcrypt hash is stored there); without it nothing can be read or written. */
const SRV = {url: 'https://jixxwbrjpwtzxiqleaha.supabase.co', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppeHh3YnJqcHd0enhpcWxlYWhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU5NjA0OTksImV4cCI6MjEwMTUzNjQ5OX0.LryxcMJPH-K_8dNpa7lok0LhzqV1cn8tzQ5DEuKFSIc', ws: 'wss://jixxwbrjpwtzxiqleaha.supabase.co/realtime/v1/websocket'};
const srvConf = () => LS.get('ec.srv', null);
function srvOn(){ const c = srvConf(), a = EC.auth && EC.auth.current(); return !!(c && a && c.uid === a.uid); }
let state = 'off', lastErr = '';
const setState = (s, e) => { state = s; lastErr = e || ''; emit('server'); };
async function rpc(fn, args){
  const r = await fetch(`${SRV.url}/rest/v1/rpc/${fn}`, {method: 'POST', headers: {apikey: SRV.key, Authorization: 'Bearer ' + SRV.key, 'Content-Type': 'application/json'}, body: JSON.stringify(args || {})});
  if (!r.ok) throw new Error('Server error ' + r.status);
  return r.json();
}
const call = (fn, args) => { const c = srvConf(); return rpc(fn, Object.assign({p_code: c.code, p_uid: c.uid}, args)); };
const ERR = {badcode: 'Wrong code', locked: 'Too many wrong codes: wait 10 minutes', full: 'The server is full (2 members). A member can free a seat.', noserver: 'The server has no code yet', short: 'The code needs at least 8 characters', set: 'The server already has a code', notmember: 'This device is not a member any more: enter the code again'};
const errText = e => ERR[e] || e || 'Server error';
// writes go out in order; if the network is down they wait and are sent later
let q = LS.get('ec.r.$q', []), flushing = false;
function push(op){ q.push(op); LS.set('ec.r.$q', q); flush(); }
async function flush(){
  if (flushing || !srvOn() || !q.length) return; flushing = true;
  try {
    while (q.length && srvOn()){
      const o = q[0], r = o.op === 'put' ? await call('jsc_put', {p_col: o.col, p_id: o.id, p_doc: o.doc}) : await call('jsc_replace', {p_col: o.col, p_docs: o.docs});
      if (!r.ok){ if (r.err === 'big'){ q.shift(); LS.set('ec.r.$q', q); EC.toast && EC.toast('That item is too large for the server'); continue; } fail(r.err); break; }
      q.shift(); LS.set('ec.r.$q', q);
    }
    wsSend('sync', {});
  } catch (e){ setState('offline', 'No connection to the server'); setTimeout(flush, 5000); }
  flushing = false;
}
let pulling = false, again = false;
async function pull(){
  if (!srvOn()) return; if (pulling){ again = true; return; } pulling = true;
  try {
    const r = await call('jsc_pull', {p_since: LS.get('ec.r.$since', null)});
    if (!r.ok){ fail(r.err); return; }
    const mch = JSON.stringify(r.members || []) !== JSON.stringify(LS.get('ec.r.$members', [])); LS.set('ec.r.$members', r.members || []);
    const pend = new Set(q.map(o => o.col + '|' + o.id)), cols = new Set();
    for (const d of r.docs || []){
      if (pend.has(d.col + '|' + d.id)) continue; // ours is newer and still on its way
      const k = 'ec.r.' + d.col, m = LS.get(k, {});
      if (d.doc == null){ if (!(d.id in m)) continue; delete m[d.id]; } else m[d.id] = d.doc;
      LS.set(k, m); cols.add(d.col);
    }
    // a little overlap so nothing written in the same moment is missed (applying twice is harmless)
    LS.set('ec.r.$since', new Date(new Date(r.now).getTime() - 3000).toISOString());
    if (state !== 'on') setState('on');
    cols.forEach(c => emit('ec.s.', c)); if (mch) emit('server');
  } catch (e){ setState('offline', 'No connection to the server'); }
  finally { pulling = false; if (again){ again = false; pull(); } }
}
function fail(err){
  if (err === 'badcode' || err === 'notmember' || err === 'noserver'){ stop(); LS.set('ec.srv', null); setState('off', errText(err)); EC.toast && EC.toast('Private server: ' + errText(err)); emit('auth'); }
  else setState('error', errText(err));
}
// live channel (Supabase Realtime broadcast); its name comes from the code, so only members find it
let ws = null, wsTopic = '', wsRef = 0, hb = null, retry = 0, poll = null;
const hex = async s => { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('jscalc-room:' + s)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); };
function wsSend(event, payload){ if (ws && ws.readyState === 1 && wsTopic) ws.send(JSON.stringify({topic: wsTopic, event: 'broadcast', payload: {type: 'broadcast', event, payload}, ref: String(++wsRef)})); }
async function connect(){
  stopWs(); if (!srvOn() || typeof WebSocket === 'undefined') return;
  const c = srvConf(); wsTopic = 'realtime:jsc-' + (await hex(c.code)).slice(0, 40);
  const s = ws = new WebSocket(`${SRV.ws}?apikey=${encodeURIComponent(SRV.key)}&vsn=1.0.0`);
  s.onopen = () => { retry = 0; s.send(JSON.stringify({topic: wsTopic, event: 'phx_join', payload: {config: {broadcast: {self: false, ack: false}, presence: {key: ''}, private: false}}, ref: String(++wsRef)})); hb = setInterval(() => { if (s.readyState === 1) s.send(JSON.stringify({topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++wsRef)})); }, 25000); };
  s.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (er){ return; } if (m.event !== 'broadcast' || !m.payload) return; const p = m.payload; if (p.event === 'net') netL.forEach(f => f(p.payload)); else if (p.event === 'sync') pull(); };
  s.onclose = () => { clearInterval(hb); hb = null; if (ws === s && srvOn()) setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++)); };
}
function stopWs(){ clearInterval(hb); hb = null; const s = ws; ws = null; if (s) try { s.close(); } catch (e){} }
function start(){ if (!srvOn()) return; setState('connecting'); pull().then(flush); connect(); clearInterval(poll); poll = setInterval(() => { if (document.visibilityState !== 'hidden') pull(); }, 10000); }
function stop(){ stopWs(); clearInterval(poll); poll = null; }
EC.server = {
  state: () => (srvOn() ? state : 'off'), error: () => lastErr, on: srvOn,
  members: () => (srvOn() ? LS.get('ec.r.$members', []) : []),
  status: () => rpc('jsc_status'),
  // join with the code; if the server has no code yet, make: true sets this code first
  async join(code, make){
    const a = EC.auth.current(); if (!a) throw new Error('Make a character first');
    code = String(code || '').trim();
    if (make){ const r = await rpc('jsc_setup', {p_code: code}); if (!r.ok) throw new Error(errText(r.err)); }
    const r = await rpc('jsc_join', {p_code: code, p_uid: a.uid, p_name: a.name, p_avatar: a.avatar});
    if (!r.ok){ const e = new Error(errText(r.err)); e.code = r.err; e.members = r.members; throw e; }
    LS.set('ec.srv', {code, uid: a.uid}); LS.set('ec.r.$members', r.members); LS.set('ec.r.$since', null); q = []; LS.set('ec.r.$q', q);
    start(); emit('auth'); return r.members;
  },
  // free a seat: with the code, without being a member (for a browser whose data was cleared)
  async kick(code, uid){ const r = await rpc('jsc_kick', {p_code: String(code || srvConf() && srvConf().code || ''), p_uid: '', p_target: uid}); if (!r.ok) throw new Error(errText(r.err)); if (srvOn()) LS.set('ec.r.$members', r.members); emit('server'); return r.members; },
  async recode(nw){ const r = await rpc('jsc_recode', {p_code: srvConf().code, p_new: String(nw || '').trim()}); if (!r.ok) throw new Error(errText(r.err)); LS.set('ec.srv', Object.assign(srvConf(), {code: String(nw).trim()})); connect(); emit('server'); },
  leave(){ stop(); LS.set('ec.srv', null); setState('off'); emit('auth'); },
  pull, flush,
  // name and character of a member (from this device's accounts or the server's member list)
  person(id){ const a = EC.auth.accounts().find(x => x.uid === id); if (a) return a; return LS.get('ec.r.$members', []).find(x => x.uid === id) || null; }
};
// keep the member card up to date when the character changes; start on load if this account is a member
listeners.add(scope => { if (scope === 'auth' && srvOn()){ const a = EC.auth.current(), m = LS.get('ec.r.$members', []).find(x => x.uid === a.uid); if (m && (m.name !== a.name || JSON.stringify(m.avatar) !== JSON.stringify(a.avatar))) rpc('jsc_join', {p_code: srvConf().code, p_uid: a.uid, p_name: a.name, p_avatar: a.avatar}).then(r => { if (r.ok) LS.set('ec.r.$members', r.members); }).catch(() => {}); } });
let wasOn = false;
listeners.add(scope => { if (scope !== 'auth') return; const on = srvOn(); if (on && !wasOn) start(); if (!on && wasOn) stop(); wasOn = on; });
window.addEventListener('online', () => { if (srvOn()){ pull(); flush(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && srvOn()) pull(); });
if (srvOn()){ wasOn = true; setTimeout(start, 50); }
})();
