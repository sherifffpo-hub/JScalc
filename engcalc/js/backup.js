/* One backup file with everything JScalc keeps on this device: notes, circuits, Lab and simulator work, databases, history,
   accounts, study data and project files. Saved and read back as a .json file, so work survives clearing the browser
   and can move to another device. The private-server access code and its cached copies are left out on purpose. */
(function(){
'use strict';
const EC = window.EC, B = EC.backup = {}, APP = 'JScalc backup';
const keep = k => k.startsWith('ec.') && k !== 'ec.srv' && !k.startsWith('ec.r.');
const read = () => { const o = {}; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (keep(k)) o[k] = localStorage.getItem(k); } return o; };
const b64 = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
const unb64 = (s, type) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], {type}); };

B.make = async () => {
  window.dispatchEvent(new Event('pagehide')); // screens that save a moment later write now
  const files = []; for (const [id, blob] of await EC.files.dump().catch(() => [])) if (blob instanceof Blob) files.push({id: String(id), type: blob.type || '', size: blob.size, data: await b64(blob)});
  return {app: APP, v: 1, at: new Date().toISOString(), data: read(), files};
};
B.save = async () => {
  const j = await B.make(), url = URL.createObjectURL(new Blob([JSON.stringify(j)], {type: 'application/json'})), a = document.createElement('a');
  a.href = url; a.download = `jscalc-backup-${j.at.slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  EC.toast(`Backup saved: ${Object.keys(j.data).length} items${j.files.length ? ` and ${j.files.length} project file${j.files.length > 1 ? 's' : ''}` : ''}`); return j;
};
// checks the file fully before anything is touched
B.check = j => {
  if (!j || j.app !== APP || !j.data || typeof j.data !== 'object') throw new Error('This is not a JScalc backup file');
  if (j.v > 1) throw new Error('This backup is from a newer version of JScalc');
  const data = {}; for (const [k, v] of Object.entries(j.data)){ if (!keep(k) || typeof v !== 'string') continue; try { JSON.parse(v); } catch (e){ throw new Error('The backup file is damaged'); } data[k] = v; }
  if (!Object.keys(data).length) throw new Error('The backup file is empty');
  const files = (Array.isArray(j.files) ? j.files : []).filter(f => f && typeof f.id === 'string' && typeof f.data === 'string').map(f => { try { return [f.id, unb64(f.data, String(f.type || ''))]; } catch (e){ throw new Error('A project file in the backup is damaged'); } });
  return {data, files, at: j.at};
};
B.restore = async j => {
  const {data, files} = B.check(j), old = read(), put = o => { for (const k of Object.keys(read())) if (!(k in o)) localStorage.removeItem(k); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); };
  window.dispatchEvent(new Event('pagehide'));
  try { put(data); } catch (e){ put(old); throw new Error('There is not enough space in this browser; nothing was changed'); }
  for (const [id, blob] of files) await EC.files.keep(id, blob);
  // the open screens still hold the old work: they must not write it back before the page loads again
  B.frozen = true; const set = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v){ if (this === localStorage && keep(String(k))) return; return set.call(this, k, v); };
};
B.pick = () => new Promise(done => {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.id = 'bkfile'; f.hidden = true; document.body.appendChild(f);
  f.addEventListener('cancel', () => { f.remove(); done(false); });
  f.addEventListener('change', async () => {
    const file = f.files[0]; f.remove(); if (!file) return done(false);
    try {
      let j; try { j = JSON.parse(await file.text()); } catch (e){ throw new Error('This is not a JScalc backup file'); }
      const c = B.check(j), when = isNaN(Date.parse(c.at)) ? '' : ` from ${new Date(c.at).toLocaleString()}`;
      if (!confirm(`Restore the backup${when}? It replaces all JScalc work on this device (notes, circuits, study data, accounts). Save a backup of the present work first if you need it.`)) return done(false);
      await B.restore(j); location.reload(); done(true);
    } catch (e){ EC.toast(e.message || 'That file could not be read'); done(false); }
  });
  f.click();
});
B.card = () => `<div class="card" id="bkc"><div class="ch"><h2>Backup</h2></div><p class="mut small">One file with everything on this device: notes, circuits, Lab, simulator, databases, accounts, study data and project files. Clearing the browser deletes them, so keep a copy. The private-server code is not in the file.</p><div class="row"><button class="btn pri" data-bk="save">Save backup file</button><button class="btn" data-bk="load">Restore from file</button></div></div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-bk]'); if (!b) return; if (b.dataset.bk === 'save') B.save().catch(() => EC.toast('The backup could not be made')); else B.pick(); });
})();
