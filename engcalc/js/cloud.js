/* Accounts and data storage.
   Today everything is on the device: accounts and per-user data in localStorage, project files in IndexedDB,
   and other open tabs see changes through the 'storage' event and a BroadcastChannel (live presence).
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
function store(prefix){
  const key = col => prefix() + col;
  return {
    map: col => LS.get(key(col), {}),
    all(col){ return Object.values(this.map(col)); },
    get(col, id){ return this.map(col)[id] || null; },
    put(col, doc){ const m = this.map(col); if (!doc.id) doc.id = uid(); m[doc.id] = doc; LS.set(key(col), m); emit(prefix(), col); return doc; },
    del(col, id){ const m = this.map(col); const old = m[id]; delete m[id]; LS.set(key(col), m); emit(prefix(), col); return old; },
    replace(col, docs){ const m = {}; for (const d of docs){ if (!d.id) d.id = uid(); m[d.id] = d; } LS.set(key(col), m); emit(prefix(), col); },
    getVal(name, d){ return LS.get(key('$' + name), d); },
    setVal(name, v){ LS.set(key('$' + name), v); emit(prefix(), '$' + name); }
  };
}
EC.db = store(() => { const a = EC.auth.current(); return `ec.u.${a ? a.uid : 'guest'}.`; });
EC.shared = store(() => 'ec.s.');
EC.onData = f => { listeners.add(f); return () => listeners.delete(f); };
// other tabs: localStorage changes arrive as 'storage' events
window.addEventListener('storage', e => { if (!e.key || !e.key.startsWith('ec.')) return; const m = /^ec\.(u\.[^.]+\.|s\.)(.+)$/.exec(e.key); if (e.key === 'ec.uid' || e.key === 'ec.accounts') emit('auth'); else if (m) emit(m[1] === 's.' ? 'ec.s.' : 'ec.' + m[1], m[2]); });

/* ---------- live messages between open tabs (presence in the study room) ---------- */
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('jscalc-net') : null;
const netL = new Set();
if (bc) bc.onmessage = e => netL.forEach(f => f(e.data));
EC.net = {
  send(msg){ if (bc) bc.postMessage(msg); },
  on(f){ netL.add(f); return () => netL.delete(f); },
  live: !!bc
};

/* ---------- files (IndexedDB) ---------- */
let dbp = null;
const idb = () => dbp || (dbp = new Promise((ok, bad) => { if (!window.indexedDB) return bad(new Error('No IndexedDB')); const r = indexedDB.open('jscalc-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }));
const tx = (mode, fn) => idb().then(db => new Promise((ok, bad) => { const t = db.transaction('f', mode), s = t.objectStore('f'); const r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => bad(t.error); }));
EC.files = {
  put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
  get: id => tx('readonly', s => s.get(id)),
  del: id => tx('readwrite', s => s.delete(id))
};
})();
