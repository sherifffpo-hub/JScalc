/* JScalc Lab: runs MATLAB code for the Lab screen. The same host runs inside the Web Worker (ml-worker.js)
   and, when workers are not available or the code needs input(), on the page itself.
   Messages out: {type:'out', s, err}, {type:'figs', figs}, {type:'close', ids}, {type:'clc'}, {type:'ws', vars}, {type:'done', id, ok}. */
(function(root){
'use strict';
const EC = root.EC = root.EC || {};
EC.mlHost = function(post, opt = {}){
  const M = EC.ml;
  let buf = '', last = 0;
  const flush = () => { if (buf){ post({type: 'out', s: buf}); buf = ''; } last = Date.now(); };
  const figs = () => { const f = M.takeDirty(ip); if (f.length) post({type: 'figs', figs: f}); };
  const ip = new M.Interp({out: s => { buf += s; if (buf.length > 200000) buf = buf.slice(-200000); if (Date.now() - last > 60) flush(); }, maxSteps: opt.maxSteps || 0, width: opt.width || 90});
  ip.hooks.flush = () => { flush(); figs(); };
  ip.hooks.clc = () => { buf = ''; post({type: 'clc'}); };
  ip.hooks.closeFigs = ids => post({type: 'close', ids});
  ip.hooks.sleep = opt.sleep || (() => {});
  if (opt.input) ip.hooks.input = opt.input;
  ip.hooks.saveFig = name => post({type: 'save', name});
  function vars(){
    const out = [];
    for (const [name, v] of [...ip.base.vars.entries()].sort((a, b) => a[0].localeCompare(b[0]))){
      let size, value;
      if (v.k === 'obj'){ size = '1×1'; value = OBJ_SHORT(v); }
      else { size = `${v.r}×${v.c}`; value = M.N(v) <= 12 || v.k !== 'num' ? M.shortVal(v, 'short') : `[${size} ${M.className(v)}]`; }
      if (value.length > 60) value = value.slice(0, 57) + '…';
      out.push({name, size, cls: M.className(v), value});
    }
    return out;
  }
  const OBJ_SHORT = v => { const h = M.OBJ[v.cls]; return h && h.short ? h.short(v) : `[1×1 ${v.cls}]`; };
  function errText(e){
    const m = ip.wrapErr(e);
    let s = (m.where ? `Error using ${m.where.split(' ')[0]}\n` : '') + m.message;
    if (m.where) s += `\nError in ${m.where}`;
    else if (ip.file && m.mline) s += `\nError in ${ip.file.replace(/\.m$/, '')} (line ${m.mline})`;
    return s + '\n';
  }
  function handle(msg){
    if (msg.type === 'files'){ ip.files.clear(); for (const [n, s] of Object.entries(msg.files || {})) ip.addFile(n, s); return; }
    if (msg.type === 'ws'){ post({type: 'ws', vars: vars()}); return; }
    // move the workspace between the worker and the page (code that calls input() runs on the page)
    if (msg.type === 'dump'){ let v = [...ip.base.vars.entries()]; try { structuredClone(v); } catch (e){ v = v.filter(([, x]) => { try { structuredClone(x); return true; } catch (er){ return false; } }); } post({type: 'dump', vars: v, globals: [...ip.globals.entries()]}); return; }
    if (msg.type === 'load'){ ip.base.vars = new Map(msg.vars || []); if (msg.globals) ip.globals = new Map(msg.globals); post({type: 'ws', vars: vars()}); return; }
    if (msg.type === 'clearws'){ ip.base.vars.clear(); ip.globals.clear(); post({type: 'ws', vars: vars()}); return; }
    if (msg.type !== 'run') return;
    if (msg.files){ ip.files.clear(); for (const [n, s] of Object.entries(msg.files)) ip.addFile(n, s); }
    if (msg.width) ip.width = msg.width;
    ip.steps = 0; ip.depth = 0; ip.endStack = [];
    let ok = true;
    try {
      if (msg.file) ip.runFile(msg.file, ip.base);
      else ip.run(msg.src);
    } catch (e){ ok = false; flush(); post({type: 'out', s: errText(e), err: true}); }
    flush(); figs();
    post({type: 'ws', vars: vars()});
    post({type: 'done', id: msg.id, ok});
  }
  const names = () => Object.keys(M.B).filter(n => /^[a-zA-Z]\w*$/.test(n)).sort();
  return {handle, ip, names};
};
})(typeof self !== 'undefined' ? self : this);
