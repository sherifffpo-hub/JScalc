/* JScalc Lab: plotting for the MATLAB interpreter. It only builds a figure model (plain data that can be
   posted from a Web Worker); js/lab.js draws it. figure, subplot, hold, plot and friends, 3-D surfaces,
   bar/hist/pie/stem/stairs/area/errorbar/scatter/quiver/contour, labels, legends, axis control, set/get. */
(function(root, factory){
  const M = typeof module === 'object' && module.exports ? require('./ml-more.js') : root.EC.ml;
  factory(M);
  if (typeof module === 'object' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this, function(M){
'use strict';
const {T, num, str, rowv, colv, N, sv, B, fail, numArg, isStr, arr, mkcell, index, COLON} = M;
const isN = v => !!v && v.k === 'num';
const def = (names, f) => names.split(' ').forEach(n => { B[n] = f; });
const ORDER = [[0, 0.447, 0.741], [0.85, 0.325, 0.098], [0.929, 0.694, 0.125], [0.494, 0.184, 0.556], [0.466, 0.674, 0.188], [0.301, 0.745, 0.933], [0.635, 0.078, 0.184]];
const CNAME = {r: [1, 0, 0], g: [0, 1, 0], b: [0, 0, 1], c: [0, 1, 1], m: [1, 0, 1], y: [1, 1, 0], k: [0, 0, 0], w: [1, 1, 1],
  red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1], cyan: [0, 1, 1], magenta: [1, 0, 1], yellow: [1, 1, 0], black: [0, 0, 0], white: [1, 1, 1], none: null};
M.COLORS = ORDER;
function parseSpec(s){
  const o = {}; let rest = s;
  const ls = rest.match(/--|-\.|-|:/); if (ls){ o.ls = ls[0]; rest = rest.replace(ls[0], ''); }
  for (const ch of rest){
    if ('rgbcmykw'.includes(ch)) o.color = CNAME[ch];
    else if ('o+*.xsd^v<>ph_|'.includes(ch)) o.marker = ch;
  }
  if (o.marker && !o.ls) o.ls = 'none';
  return o;
}
const isSpec = v => isStr(v) && v.r <= 1 && /^(?:(?:--|-\.|-|:)|[rgbcmykw]|[o+*.xsd^v<>ph])+$/.test(sv(v)) && sv(v).length <= 4;
function colorOf(v){
  if (isStr(v)){ const s = sv(v).toLowerCase(); if (s in CNAME) return CNAME[s]; if (/^#[0-9a-f]{6}$/.test(s)) return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255); fail(`Unknown color '${sv(v)}'.`); }
  const a = arr(v); if (a.length !== 3) fail('A color must be a name or an RGB triplet [r g b].'); return a.map(x => x > 1 ? x / 255 : x);
}
const PROPS = {linewidth: 'lw', color: 'color', linestyle: 'ls', marker: 'marker', markersize: 'ms', markerfacecolor: 'mfc', markeredgecolor: 'mec', displayname: 'name', facecolor: 'fc', edgecolor: 'ec', facealpha: 'alpha', barwidth: 'width', levellist: 'levels', fontsize: 'fs', linestyleorder: null};
function applyProps(o, list){
  for (let i = 0; i + 1 < list.length; i += 2){
    const k = sv(list[i]).toLowerCase(), v = list[i + 1], key = PROPS[k];
    if (key === undefined){ o['p_' + k] = isStr(v) ? sv(v) : (isN(v) ? arr(v) : null); continue; }
    if (key === null) continue;
    if (key === 'color' || key === 'mfc' || key === 'mec' || key === 'fc' || key === 'ec'){ if (isStr(v) && /^(auto|flat|interp)$/i.test(sv(v))) o[key] = sv(v).toLowerCase(); else o[key] = colorOf(v); }
    else if (key === 'name' || key === 'ls' || key === 'marker') o[key] = sv(v);
    else if (key === 'levels') o[key] = arr(v);
    else o[key] = M.S(v);
  }
  return o;
}

/* ---------- figure state ---------- */
M.init.push(ip => { ip.figs = []; ip.cf = -1; ip.state.hid = 100; ip.state.handles = new Map(); });
function newAxes(ip, pos){ const ax = {id: ++ip.state.hid, pos: pos || null, series: [], title: '', xlabel: '', ylabel: '', zlabel: '', legend: null, grid: false, box: true, hold: false, xlim: null, ylim: null, zlim: null, clim: null, xscale: 'linear', yscale: 'linear', axis: 'normal', view: null, colorbar: false, ci: 0, polar: false, xticks: null, yticks: null, xticklabels: null, yticklabels: null, fs: 0}; ip.state.handles.set(ax.id, {kind: 'axes', ax}); return ax; }
function newFig(ip, id){ const f = {id, name: '', axes: [], cur: -1, colormap: 'parula', sgtitle: '', dirty: true}; ip.figs.push(f); ip.cf = ip.figs.length - 1; ip.state.handles.set(id, {kind: 'fig', fig: f}); return f; }
function curFig(ip){ if (ip.cf < 0 || !ip.figs[ip.cf]){ const id = ip.figs.reduce((m, f) => Math.max(m, f.id), 0) + 1; newFig(ip, id); } const f = ip.figs[ip.cf]; f.dirty = true; return f; }
function curAx(ip, fresh){
  const f = curFig(ip);
  if (f.cur < 0 || !f.axes[f.cur]){ f.axes = [newAxes(ip, null)]; f.cur = 0; }
  const ax = f.axes[f.cur];
  if (fresh && !ax.hold){ const keep = {pos: ax.pos, id: ax.id}; Object.assign(ax, newAxes(ip, keep.pos), {id: keep.id}); ip.state.handles.set(ax.id, {kind: 'axes', ax}); }
  return ax;
}
M.curAx = curAx; M.curFig = curFig;
function addSeries(ip, ax, s){ s.id = ++ip.state.hid; ip.state.handles.set(s.id, {kind: 'series', s, ax}); ax.series.push(s); return s; }
const nextColor = ax => ORDER[(ax.ci++) % ORDER.length];
const vec = v => Array.from(numArg(v).re);
const cols = v => { v = numArg(v); if (v.r === 1 || v.c === 1) return [Array.from(v.re)]; const o = []; for (let j = 0; j < v.c; j++) o.push(Array.from(v.re.subarray(j * v.r, (j + 1) * v.r))); return o; };
const rows2 = v => { v = numArg(v); const o = []; for (let i = 0; i < v.r; i++){ const r = []; for (let j = 0; j < v.c; j++) r.push(v.re[i + j * v.r]); o.push(r); } return o; };
const fin = a => a.map(x => isFinite(x) ? x : NaN);
const figOut = f => ({id: f.id, name: f.name, axes: f.axes, cur: f.cur, colormap: f.colormap, cmapData: f.colormap === 'custom' && f.cmapData ? f.cmapData : CM[f.colormap] || CM.parula, sgtitle: f.sgtitle});
M.figData = ip => ip.figs.map(figOut);
M.takeDirty = ip => { const out = []; for (const f of ip.figs) if (f.dirty){ f.dirty = false; out.push(figOut(f)); } return out; };
const ret = (nout, s) => nout ? num(s.id) : undefined;

/* ---------- line plots ---------- */
// split args into groups of (x, y[, spec]) followed by name-value pairs
function lineGroups(a, three){
  const groups = []; let i = 0;
  while (i < a.length){
    if (isStr(a[i]) && !isSpec(a[i])) break;
    const g = {};
    if (three){ g.x = a[i]; g.y = a[i + 1]; g.z = a[i + 2]; i += 3; }
    else if (i + 1 < a.length && !isStr(a[i + 1])){ g.x = a[i]; g.y = a[i + 1]; i += 2; }
    else { g.y = a[i]; i += 1; }
    if (i < a.length && isSpec(a[i])){ g.spec = parseSpec(sv(a[i])); i++; }
    groups.push(g);
  }
  return {groups, props: a.slice(i)};
}
function linePlot(ip, a, nout, opts = {}){
  if (a.length && isN(a[0]) && a[0].cls !== 'char' && N(a[0]) === 1 && ip.state.handles.get(a[0].re[0]) && ip.state.handles.get(a[0].re[0]).kind === 'axes' && a.length > 1) a = a.slice(1);
  const {groups, props} = lineGroups(a, opts.three);
  if (!groups.length) fail('Not enough input arguments.');
  const ax = curAx(ip, true); if (opts.xscale) ax.xscale = opts.xscale; if (opts.yscale) ax.yscale = opts.yscale; if (opts.polar) ax.polar = true; if (opts.three && !ax.view) ax.view = [-37.5, 30];
  const made = [];
  for (const g of groups){
    let Y = numArg(g.y), X;
    if (Y.im && !g.x){ X = T(Y.r, Y.c, Y.re.slice()); Y = T(Y.r, Y.c, Y.im.slice()); }
    let ys = cols(Y), xs;
    if (g.x){ X = numArg(g.x); xs = cols(X); if ((X.r === 1 || X.c === 1) && Y.r !== 1 && Y.c !== 1 && N(X) === Y.c && N(X) !== Y.r) ys = rows2(Y); }
    else { const n = (Y.r === 1 || Y.c === 1) ? N(Y) : Y.r; xs = [Array.from({length: n}, (_, k) => k + 1)]; }
    const zs = g.z ? cols(g.z) : null;
    const n = Math.max(xs.length, ys.length);
    for (let k = 0; k < n; k++){
      const x = xs[Math.min(k, xs.length - 1)], y = ys[Math.min(k, ys.length - 1)];
      if (x.length !== y.length) fail('Vectors must be the same length.');
      const s = {type: 'line', x: fin(x), y: fin(y), ls: '-', marker: '', lw: 0.5, ms: 6, name: ''};
      if (zs) s.z = fin(zs[Math.min(k, zs.length - 1)]);
      Object.assign(s, g.spec || {});
      applyProps(s, props);
      if (!s.color) s.color = nextColor(ax);
      made.push(addSeries(ip, ax, s));
    }
  }
  return nout ? colv(made.map(s => s.id)) : undefined;
}
B.plot = (a, n, ip) => linePlot(ip, a, n);
B.plot3 = (a, n, ip) => linePlot(ip, a, n, {three: true});
B.semilogx = (a, n, ip) => linePlot(ip, a, n, {xscale: 'log'});
B.semilogy = (a, n, ip) => linePlot(ip, a, n, {yscale: 'log'});
B.loglog = (a, n, ip) => linePlot(ip, a, n, {xscale: 'log', yscale: 'log'});
def('polarplot polar', (a, n, ip) => { const th = vec(a[0]), r = a[1] && !isStr(a[1]) ? vec(a[1]) : null; const rr = r || th, tt = r ? th : th.map((_, k) => k); const rest = a.slice(r ? 2 : 1); return linePlot(ip, [rowv(tt), rowv(rr), ...rest], n, {polar: true}); });
B.line = (a, n, ip) => { const ax = curAx(ip, false); const x = vec(a[0]), y = vec(a[1]); const s = applyProps({type: 'line', x, y, ls: '-', marker: '', lw: 0.5, ms: 6, name: ''}, a.slice(2)); if (!s.color) s.color = nextColor(ax); addSeries(ip, ax, s); return ret(n, s); };
function sample(ip, f, lo, hi, npts){
  const xs = [], ys = []; npts = npts || 400;
  for (let k = 0; k <= npts; k++){ const x = lo + (hi - lo) * k / npts; xs.push(x); }
  let vecOK = false;
  try { const r = numArg(ip.f1(f, [rowv(xs)])); if (N(r) === xs.length){ vecOK = true; for (let k = 0; k < xs.length; k++) ys.push(r.re[k]); } } catch (e){}
  if (!vecOK) for (const x of xs){ let y = NaN; try { y = M.S(ip.f1(f, [num(x)])); } catch (e){} ys.push(y); }
  // break the line at jumps to +-Inf (tan, 1/x)
  for (let k = 1; k < ys.length - 1; k++) if (Math.abs(ys[k]) > 1e10) ys[k] = NaN;
  return [xs, ys];
}
def('fplot ezplot', (a, nout, ip) => {
  let fns = a[0]; const lim = a[1] && !isStr(a[1]) ? vec(a[1]) : [-5, 5];
  const list = fns.k === 'cell' ? fns.v : [fns];
  const ax = curAx(ip, true); let last;
  for (let f of list){
    f = M.toHandle ? M.toHandle(f, ip) : f;
    if (a.length > 2 && a[1] && a[1].k === 'fh'){ // fplot(xt, yt, [t0 t1]) parametric
      const g = M.toHandle ? M.toHandle(a[1], ip) : a[1], tl = a[2] && !isStr(a[2]) ? vec(a[2]) : [-5, 5];
      const [, xs] = sample(ip, f, tl[0], tl[1]), [, ys] = sample(ip, g, tl[0], tl[1]);
      last = addSeries(ip, ax, {type: 'line', x: xs, y: ys, ls: '-', marker: '', lw: 0.5, ms: 6, name: '', color: nextColor(ax)}); break;
    }
    const [xs, ys] = sample(ip, f, lim[0], lim[1]);
    const rest = a.slice(a[1] && !isStr(a[1]) ? 2 : 1); const s = {type: 'line', x: xs, y: ys, ls: '-', marker: '', lw: 0.5, ms: 6, name: ''};
    if (rest.length && isSpec(rest[0])){ Object.assign(s, parseSpec(sv(rest[0]))); rest.shift(); }
    applyProps(s, rest); if (!s.color) s.color = nextColor(ax);
    last = addSeries(ip, ax, s);
  }
  if (!ax.xlim) ax.xlim = lim.slice(0, 2);
  return ret(nout, last);
});
B.fimplicit = (a, nout, ip) => { // contour at level 0
  const f = M.toHandle ? M.toHandle(a[0], ip) : a[0], lim = a[1] ? vec(a[1]) : [-5, 5, -5, 5]; const L = lim.length === 2 ? [lim[0], lim[1], lim[0], lim[1]] : lim;
  const n = 120, X = [], Y = [], Z = [];
  for (let i = 0; i <= n; i++){ const y = L[2] + (L[3] - L[2]) * i / n, rx = [], ry = [], rz = []; for (let j = 0; j <= n; j++){ const x = L[0] + (L[1] - L[0]) * j / n; rx.push(x); ry.push(y); let z = NaN; try { z = M.S(ip.f1(f, [num(x), num(y)])); } catch (e){} rz.push(z); } X.push(rx); Y.push(ry); Z.push(rz); }
  const ax = curAx(ip, true); const s = addSeries(ip, ax, {type: 'contour', X, Y, Z, levels: [0], filled: false, color: nextColor(ax), lw: 1}); return ret(nout, s);
};

/* ---------- other 2-D charts ---------- */
def('scatter scatter3', (a, nout, ip) => {
  const x = vec(a[0]), y = vec(a[1]); let i = 2, z = null;
  if (ip.state.scatter3 && a.length > 2 && !isStr(a[2])){ z = vec(a[2]); i = 3; }
  let size = 36, color = null, cvals = null, filled = false;
  if (i < a.length && !isStr(a[i])){ const v = numArg(a[i]); if (N(v)) size = N(v) === 1 ? v.re[0] : Array.from(v.re); i++; }
  if (i < a.length && !isStr(a[i])){ const v = numArg(a[i]); if (N(v) === 3 && x.length !== 3) color = Array.from(v.re); else if (N(v) === x.length) cvals = Array.from(v.re); else if (N(v)) color = Array.from(v.re).slice(0, 3); i++; }
  const rest = [];
  for (; i < a.length; i++){ if (isStr(a[i]) && sv(a[i]) === 'filled') filled = true; else if (isSpec(a[i])){ const p = parseSpec(sv(a[i])); if (p.color) color = p.color; } else rest.push(a[i]); }
  const ax = curAx(ip, true); if (z && !ax.view) ax.view = [-37.5, 30];
  const s = {type: 'scatter', x, y, z, size, color, cvals, filled, marker: 'o', name: ''}; applyProps(s, rest); if (!s.color && !cvals) s.color = nextColor(ax);
  addSeries(ip, ax, s); return ret(nout, s);
});
{ const s2 = B.scatter; B.scatter3 = (a, n, ip) => { ip.state.scatter3 = true; try { return s2(a, n, ip); } finally { ip.state.scatter3 = false; } }; }
function barPlot(ip, a, nout, horiz){
  let i = 0, x = null; const Y0 = a[1] && !isStr(a[1]) ? a[1] : a[0];
  if (a[1] && !isStr(a[1])){ x = vec(a[0]); i = 2; } else i = 1;
  let Y = numArg(Y0); if (Y.r === 1) Y = M.transpose(Y);
  const groups = Y.r, nser = Y.c; if (!x) x = Array.from({length: groups}, (_, k) => k + 1);
  let width = 0.8, stacked = false, color = null; const rest = [];
  for (; i < a.length; i++){ if (isStr(a[i])){ const s = sv(a[i]); if (s === 'stacked') stacked = true; else if (s === 'grouped') {} else if (isSpec(a[i])) color = parseSpec(s).color; else { rest.push(a[i], a[i + 1]); i++; } } else width = M.S(a[i]); }
  const ax = curAx(ip, true);
  const data = rows2(Y);
  const colors = []; for (let k = 0; k < nser; k++) colors.push(color || nextColor(ax));
  const s = {type: 'bar', x, y: data, width, horiz, stacked, colors, name: ''}; applyProps(s, rest); if (s.fc && Array.isArray(s.fc)) s.colors = s.colors.map(() => s.fc);
  addSeries(ip, ax, s); return ret(nout, s);
}
B.bar = (a, n, ip) => barPlot(ip, a, n, false);
B.barh = (a, n, ip) => barPlot(ip, a, n, true);
def('bar3 bar3h', (a, n, ip) => barPlot(ip, a, n, false));
B.stem = (a, nout, ip) => { const {groups, props} = lineGroups(a); const ax = curAx(ip, true); let last; let filled = props.some(p => isStr(p) && sv(p) === 'filled'); const pr = props.filter(p => !(isStr(p) && sv(p) === 'filled')); for (const g of groups){ const y = vec(g.y), x = g.x ? vec(g.x) : y.map((_, k) => k + 1); const s = {type: 'stem', x, y, ls: '-', marker: 'o', lw: 0.5, ms: 6, name: '', filled}; Object.assign(s, g.spec || {}); if (s.ls === 'none') s.ls = '-'; applyProps(s, pr); if (!s.color) s.color = nextColor(ax); last = addSeries(ip, ax, s); } return ret(nout, last); };
B.stairs = (a, nout, ip) => {
  const {groups, props} = lineGroups(a); const ax = curAx(ip, true); let last;
  for (const g of groups){ const ys = cols(g.y); const xs0 = g.x ? cols(g.x) : [ys[0].map((_, k) => k + 1)];
    ys.forEach((y, k) => { const x = xs0[Math.min(k, xs0.length - 1)], sx = [], sy = []; for (let i = 0; i < x.length; i++){ if (i){ sx.push(x[i]); sy.push(y[i - 1]); } sx.push(x[i]); sy.push(y[i]); } const s = {type: 'line', x: sx, y: sy, ls: '-', marker: '', lw: 0.5, ms: 6, name: ''}; Object.assign(s, g.spec || {}); applyProps(s, props); if (!s.color) s.color = nextColor(ax); last = addSeries(ip, ax, s); }); }
  return ret(nout, last);
};
B.area = (a, nout, ip) => { const x = a[1] && !isStr(a[1]) ? vec(a[0]) : null, Y = a[1] && !isStr(a[1]) ? a[1] : a[0]; const ys = cols(Y); const ax = curAx(ip, true); const base = new Array(ys[0].length).fill(0); let last; for (const y of ys){ const top = y.map((v, k) => v + base[k]); const s = {type: 'area', x: x || y.map((_, k) => k + 1), y: top, base: base.slice(), color: nextColor(ax), alpha: 1, name: ''}; applyProps(s, a.slice(x ? 2 : 1)); last = addSeries(ip, ax, s); top.forEach((v, k) => { base[k] = v; }); } return ret(nout, last); };
def('fill patch', (a, nout, ip) => { const x = vec(a[0]), y = vec(a[1]); let color = null, i = 2; if (a[2]){ if (isStr(a[2]) && isSpec(a[2])) { color = parseSpec(sv(a[2])).color; i = 3; } else if (!isStr(a[2])){ color = colorOf(a[2]); i = 3; } } const ax = curAx(ip, false); const s = {type: 'patch', x, y, color: color || nextColor(ax), alpha: 1, ec: [0, 0, 0], name: ''}; applyProps(s, a.slice(i)); if (s.fc) s.color = s.fc; addSeries(ip, ax, s); return ret(nout, s); });
B.pie = (a, nout, ip) => { const v = vec(a[0]); let labels = null; if (a[1] && a[1].k === 'cell') labels = a[1].v.map(x => sv(x)); if (a[2] && a[2].k === 'cell') labels = a[2].v.map(x => sv(x)); const ax = curAx(ip, true); ax.axis = 'equal-off'; const tot = v.reduce((s, x) => s + x, 0); const s = {type: 'pie', vals: tot > 1 ? v.map(x => x / tot) : v, labels: labels || v.map(x => `${Math.round(100 * x / (tot > 1 ? tot : 1))}%`), colors: v.map((_, k) => M.cmap('parula', v.length > 1 ? k / (v.length - 1) : 0))}; addSeries(ip, ax, s); return ret(nout, s); };
def('pie3', (a, n, ip) => B.pie(a, n, ip));
B.histogram = (a, nout, ip) => {
  const data = numArg(a[0]); let i = 1, edgesArg = null; const rest = [];
  if (a[1] && !isStr(a[1])){ edgesArg = a[1]; i = 2; }
  let norm = 'count';
  for (; i < a.length; i += 2){ const k = sv(a[i]).toLowerCase(); if (k === 'normalization') norm = sv(a[i + 1]).toLowerCase(); else if (k === 'numbins') edgesArg = a[i + 1]; else if (k === 'binedges') edgesArg = a[i + 1]; else if (k === 'binwidth'){ const w = M.S(a[i + 1]); const xs = vec(data).filter(x => x === x); const lo = Math.floor(Math.min(...xs) / w) * w, hi = Math.ceil(Math.max(...xs) / w) * w; edgesArg = rowv(Array.from({length: Math.max(1, Math.round((hi - lo) / w)) + 1}, (_, k) => lo + k * w)); } else rest.push(a[i], a[i + 1]); }
  const [cnt, edges] = B.histcounts(edgesArg ? [data, edgesArg] : [data], 2);
  let c = Array.from(cnt.re); const e = Array.from(edges.re), tot = c.reduce((s, x) => s + x, 0);
  if (norm === 'probability') c = c.map(x => x / tot); else if (norm === 'pdf') c = c.map((x, k) => x / tot / (e[k + 1] - e[k])); else if (norm === 'cdf'){ let s = 0; c = c.map(x => (s += x) / tot); } else if (norm === 'cumcount'){ let s = 0; c = c.map(x => (s += x)); }
  const ax = curAx(ip, true); const s = {type: 'hist', edges: e, counts: c, color: nextColor(ax), alpha: 0.6, name: ''}; applyProps(s, rest); if (s.fc && Array.isArray(s.fc)) s.color = s.fc; addSeries(ip, ax, s);
  if (nout) return num(s.id);
};
B.hist = (a, nout, ip) => {
  const data = numArg(a[0]); const xs = vec(data).filter(x => x === x); let centers;
  if (a[1] && N(a[1]) > 1) centers = vec(a[1]); else { const nb = a[1] ? M.S(a[1]) : 10, lo = Math.min(...xs), hi = Math.max(...xs), w = (hi - lo) / nb || 1; centers = Array.from({length: nb}, (_, k) => lo + w * (k + 0.5)); }
  const cnt = new Array(centers.length).fill(0);
  for (const x of xs){ let best = 0; for (let k = 1; k < centers.length; k++){ const mid = (centers[k - 1] + centers[k]) / 2; if (x > mid) best = k; } cnt[best]++; }
  if (nout >= 1) return nout >= 2 ? [rowv(cnt), rowv(centers)] : rowv(cnt);
  return barPlot(ip, [rowv(centers), rowv(cnt), num(1)], 0, false);
};
B.errorbar = (a, nout, ip) => {
  const nums = []; let i = 0; while (i < a.length && !isStr(a[i])) nums.push(a[i++]);
  let x, y, lo, hi; if (nums.length === 2){ y = vec(nums[0]); x = y.map((_, k) => k + 1); lo = hi = vec(nums[1]); } else if (nums.length === 3){ x = vec(nums[0]); y = vec(nums[1]); lo = hi = vec(nums[2]); } else { x = vec(nums[0]); y = vec(nums[1]); lo = vec(nums[2]); hi = vec(nums[3]); }
  const ax = curAx(ip, true); const s = {type: 'errorbar', x, y, lo, hi, ls: '-', marker: '', lw: 0.5, ms: 6, name: ''}; if (i < a.length && isSpec(a[i])){ Object.assign(s, parseSpec(sv(a[i]))); i++; } applyProps(s, a.slice(i)); if (!s.color) s.color = nextColor(ax); addSeries(ip, ax, s); return ret(nout, s);
};
def('quiver quiver3', (a, nout, ip) => { const nums = a.filter(v => !isStr(v)); let x, y, u, v; if (nums.length >= 4){ x = vec(nums[0]); y = vec(nums[1]); u = vec(nums[2]); v = vec(nums[3]); } else { u = vec(nums[0]); v = vec(nums[1]); const U = numArg(nums[0]); x = []; y = []; for (let j = 0; j < U.c; j++) for (let i = 0; i < U.r; i++){ x.push(j + 1); y.push(i + 1); } } const ax = curAx(ip, true); const s = {type: 'quiver', x, y, u, v, color: nextColor(ax), lw: 0.5, scale: nums.length === 5 ? M.S(nums[4]) : 1, name: ''}; const spec = a.find(isSpec); if (spec) Object.assign(s, parseSpec(sv(spec))); addSeries(ip, ax, s); return ret(nout, s); });
B.xline = (a, nout, ip) => { const ax = curAx(ip, false); const xs = vec(a[0]); let s; for (const x of xs){ s = {type: 'refline', axis: 'x', v: x, color: [0.15, 0.15, 0.15], ls: '-', lw: 0.5, label: ''}; if (a[1] && isSpec(a[1])) Object.assign(s, parseSpec(sv(a[1]))); if (a[2] && isStr(a[2])) s.label = sv(a[2]); addSeries(ip, ax, s); } return ret(nout, s); };
B.yline = (a, nout, ip) => { const ax = curAx(ip, false); const ys = vec(a[0]); let s; for (const y of ys){ s = {type: 'refline', axis: 'y', v: y, color: [0.15, 0.15, 0.15], ls: '-', lw: 0.5, label: ''}; if (a[1] && isSpec(a[1])) Object.assign(s, parseSpec(sv(a[1]))); if (a[2] && isStr(a[2])) s.label = sv(a[2]); addSeries(ip, ax, s); } return ret(nout, s); };

/* ---------- 3-D surfaces, contours, images ---------- */
function gridArgs(a){
  const nums = []; let i = 0; while (i < a.length && !isStr(a[i])) nums.push(a[i++]);
  let X, Y, Z, C = null;
  if (nums.length === 1 || nums.length === 2 && N(nums[1]) === N(nums[0]) && nums[0].r > 1 && nums[0].c > 1 && false){ Z = numArg(nums[0]); X = null; Y = null; if (nums.length === 2) C = nums[1]; }
  else if (nums.length >= 3){ X = numArg(nums[0]); Y = numArg(nums[1]); Z = numArg(nums[2]); if (nums.length > 3) C = nums[3]; }
  else if (nums.length === 2){ Z = numArg(nums[0]); C = nums[1]; }
  else fail('Not enough input arguments.');
  const r = Z.r, c = Z.c, Zr = rows2(Z);
  const grid = (V, isX) => { if (!V) return Array.from({length: r}, (_, i) => Array.from({length: c}, (_, j) => isX ? j + 1 : i + 1)); if (V.r === 1 || V.c === 1){ const v = Array.from(V.re); return Array.from({length: r}, (_, i) => Array.from({length: c}, (_, j) => isX ? v[j] : v[i])); } return rows2(V); };
  return {X: grid(X, true), Y: grid(Y, false), Z: Zr, C: C ? rows2(C) : null, rest: a.slice(i)};
}
function surfPlot(ip, a, nout, mode){
  const g = gridArgs(a), ax = curAx(ip, true); if (!ax.view) ax.view = [-37.5, 30];
  const s = {type: 'surf', X: g.X, Y: g.Y, Z: g.Z.map(r => fin(r)), C: g.C, mode, ec: mode === 'mesh' ? 'flat' : [0, 0, 0], fc: mode === 'mesh' ? [1, 1, 1] : 'flat', alpha: 1, name: ''};
  applyProps(s, g.rest); addSeries(ip, ax, s);
  if (mode === 'surfc' || mode === 'meshc') addSeries(ip, ax, {type: 'contour', X: g.X, Y: g.Y, Z: g.Z, levels: null, filled: false, atBase: true, lw: 0.5});
  return ret(nout, s);
}
B.surf = (a, n, ip) => surfPlot(ip, a, n, 'surf');
B.surfc = (a, n, ip) => surfPlot(ip, a, n, 'surfc');
def('mesh waterfall ribbon', (a, n, ip) => surfPlot(ip, a, n, 'mesh'));
B.meshc = (a, n, ip) => surfPlot(ip, a, n, 'meshc');
def('pcolor', (a, n, ip) => { const r = surfPlot(ip, a, n, 'surf'); curAx(ip, false).view = [0, 90]; return r; });
def('fsurf ezsurf fmesh ezmesh', (a, nout, ip) => {
  const f = M.toHandle ? M.toHandle(a[0], ip) : a[0], lim = a[1] && !isStr(a[1]) ? vec(a[1]) : [-5, 5]; const L = lim.length === 2 ? [lim[0], lim[1], lim[0], lim[1]] : lim, n = 35;
  const xs = Array.from({length: n}, (_, k) => L[0] + (L[1] - L[0]) * k / (n - 1)), ys = Array.from({length: n}, (_, k) => L[2] + (L[3] - L[2]) * k / (n - 1));
  const [X, Y] = B.meshgrid([rowv(xs), rowv(ys)], 2); let Z;
  try { Z = numArg(ip.f1(f, [X, Y])); if (N(Z) !== N(X)) throw 0; } catch (e){ Z = T(X.r, X.c); for (let k = 0; k < N(X); k++) Z.re[k] = M.S(ip.f1(f, [num(X.re[k]), num(Y.re[k])])); }
  return surfPlot(ip, [X, Y, Z], nout, /mesh/.test(ip.state.lastName || '') ? 'mesh' : 'surf');
});
function contourPlot(ip, a, nout, filled){
  const nums = []; let i = 0; while (i < a.length && !isStr(a[i])) nums.push(a[i++]);
  let levels = null; const gA = nums.slice();
  if (nums.length === 2 || nums.length === 4){ const L = numArg(gA.pop()); levels = N(L) === 1 ? {n: L.re[0]} : Array.from(L.re); }
  const g = gridArgs(gA.concat(a.slice(i)));
  const ax = curAx(ip, true);
  const s = {type: 'contour', X: g.X, Y: g.Y, Z: g.Z, levels: Array.isArray(levels) ? levels : null, nlev: levels && levels.n ? levels.n : 0, filled, lw: 0.5, name: ''};
  let spec = g.rest.find(isSpec); if (spec) Object.assign(s, parseSpec(sv(spec)));
  applyProps(s, g.rest.filter(x => x !== spec && !(isStr(x) && sv(x) === 'ShowText')));
  addSeries(ip, ax, s); return ret(nout, s);
}
B.contour = (a, n, ip) => contourPlot(ip, a, n, false);
B.contourf = (a, n, ip) => contourPlot(ip, a, n, true);
B.contour3 = (a, n, ip) => { const r = contourPlot(ip, a, n, false); const ax = curAx(ip, false); ax.view = [-37.5, 30]; ax.series[ax.series.length - 1].in3d = true; return r; };
def('imagesc image imshow', (a, nout, ip) => {
  let x = null, y = null, C;
  if (a.length >= 3 && !isStr(a[2])){ x = vec(a[0]); y = vec(a[1]); C = a[2]; } else C = a[0];
  const Cm = numArg(C), rows = rows2(Cm);
  const ax = curAx(ip, true); ax.axis = ax.axis === 'normal' ? 'image' : ax.axis; ax.ydir = 'reverse';
  const s = {type: 'image', C: rows, x: x ? [x[0], x[x.length - 1]] : [1, Cm.c], y: y ? [y[0], y[y.length - 1]] : [1, Cm.r], name: ''};
  if (a.length === 2 && !isStr(a[1])) ax.clim = vec(a[1]);
  addSeries(ip, ax, s); return ret(nout, s);
});
B.text = (a, nout, ip) => { const ax = curAx(ip, false); const x = vec(a[0]), y = vec(a[1]); let z = null, k = 2; if (a.length > 3 && !isStr(a[2])){ z = vec(a[2]); k = 3; } const txt = a[k].k === 'cell' ? a[k].v.map(sv).join('\n') : sv(a[k]); let s; for (let i = 0; i < x.length; i++){ s = {type: 'text', x: x[i], y: y[i], z: z ? z[i] : null, s: txt, color: [0, 0, 0], fs: 10, ha: 'left'}; const rest = a.slice(k + 1); for (let j = 0; j + 1 < rest.length; j += 2){ const p = sv(rest[j]).toLowerCase(); if (p === 'color') s.color = colorOf(rest[j + 1]); else if (p === 'fontsize') s.fs = M.S(rest[j + 1]); else if (p === 'horizontalalignment') s.ha = sv(rest[j + 1]).toLowerCase(); } addSeries(ip, ax, s); } return ret(nout, s); };
def('annotation', () => undefined);

/* ---------- axes and figure control ---------- */
const textArg = v => v.k === 'cell' ? v.v.map(x => sv(x)).join('\n') : sv(v);
const axArgs = (ip, a) => { if (a.length && isN(a[0]) && a[0].cls !== 'char' && N(a[0]) === 1){ const h = ip.state.handles.get(a[0].re[0]); if (h && h.kind === 'axes') return [h.ax, a.slice(1)]; } return [curAx(ip, false), a]; };
const label = key => (a, n, ip) => { const [ax, r] = axArgs(ip, a); if (!r.length) return; ax[key] = textArg(r[0]); for (let i = 1; i + 1 < r.length; i += 2) if (sv(r[i]).toLowerCase() === 'fontsize') ax.fs = M.S(r[i + 1]); };
B.title = label('title'); B.xlabel = label('xlabel'); B.ylabel = label('ylabel'); B.zlabel = label('zlabel'); B.subtitle = label('subtitle');
B.sgtitle = B.suptitle = (a, n, ip) => { curFig(ip).sgtitle = textArg(a[0]); };
B.legend = (a, n, ip) => {
  const [ax, r] = axArgs(ip, a);
  if (r.length && isStr(r[0]) && /^(off|hide)$/i.test(sv(r[0]))){ ax.legend = null; return; }
  if (r.length && isStr(r[0]) && /^(show|on|boxoff|boxon)$/i.test(sv(r[0]))){ ax.legend = ax.legend || {labels: null, loc: 'northeast'}; return; }
  let labels = [], loc = 'northeast';
  for (let i = 0; i < r.length; i++){ const v = r[i]; if (v.k === 'cell') labels.push(...v.v.map(sv)); else if (isStr(v)){ const s = sv(v); if (/^location$/i.test(s)){ loc = sv(r[++i]).toLowerCase(); continue; } if (/^(orientation|fontsize|box|textcolor|numcolumns|autoupdate|interpreter)$/i.test(s)){ i++; continue; } labels.push(s); } }
  ax.legend = {labels: labels.length ? labels : null, loc};
};
B.grid = (a, n, ip) => { const [ax, r] = axArgs(ip, a); const s = r.length ? sv(r[0]).toLowerCase() : 'toggle'; if (s === 'on') ax.grid = true; else if (s === 'off') ax.grid = false; else if (s === 'minor') ax.minor = !ax.minor; else ax.grid = !ax.grid; };
B.box = (a, n, ip) => { const [ax, r] = axArgs(ip, a); const s = r.length ? sv(r[0]).toLowerCase() : 'toggle'; ax.box = s === 'on' ? true : s === 'off' ? false : !ax.box; };
B.hold = (a, n, ip) => { const ax = curAx(ip, false); const s = a.length ? sv(a[a.length - 1]).toLowerCase() : 'toggle'; ax.hold = s === 'on' || s === 'all' ? true : s === 'off' ? false : !ax.hold; };
B.ishold = (a, n, ip) => M.bool(curAx(ip, false).hold);
B.axis = (a, nout, ip) => {
  const [ax, r] = axArgs(ip, a);
  if (!r.length){ return rowv([...(ax.xlim || [0, 1]), ...(ax.ylim || [0, 1])]); }
  for (const v of r){
    if (isStr(v)){ const s = sv(v).toLowerCase(); if (s === 'on'){ if (ax.axis === 'off') ax.axis = 'normal'; } else if (s === 'auto'){ ax.xlim = ax.ylim = ax.zlim = null; } else if (s === 'ij') ax.ydir = 'reverse'; else if (s === 'xy') ax.ydir = 'normal'; else if (['equal', 'tight', 'square', 'off', 'normal', 'image', 'vis3d', 'fill'].includes(s)) ax.axis = s; continue; }
    const L = vec(v); ax.xlim = L.slice(0, 2); if (L.length >= 4) ax.ylim = L.slice(2, 4); if (L.length >= 6) ax.zlim = L.slice(4, 6);
  }
};
const limFn = key => (a, nout, ip) => { const [ax, r] = axArgs(ip, a); if (!r.length) return rowv(ax[key] || [0, 1]); if (isStr(r[0])){ if (/auto/i.test(sv(r[0]))) ax[key] = null; return; } const L = vec(r[0]); ax[key] = [isFinite(L[0]) ? L[0] : null, isFinite(L[1]) ? L[1] : null]; };
B.xlim = limFn('xlim'); B.ylim = limFn('ylim'); B.zlim = limFn('zlim'); def('caxis clim', limFn('clim'));
const tickFn = key => (a, n, ip) => { const [ax, r] = axArgs(ip, a); if (!r.length) return rowv(ax[key] || []); ax[key] = r[0].k === 'cell' ? r[0].v.map(sv) : (isStr(r[0]) ? charRowsOf(r[0]) : vec(r[0])); };
const charRowsOf = v => M.charRows(v);
B.xticks = tickFn('xticks'); B.yticks = tickFn('yticks'); B.zticks = tickFn('zticks'); B.xticklabels = tickFn('xticklabels'); B.yticklabels = tickFn('yticklabels');
B.xtickangle = B.ytickangle = () => undefined;
B.view = (a, nout, ip) => { const [ax, r] = axArgs(ip, a); if (!r.length) return rowv(ax.view || [0, 90]); const v = vec(r[0]); ax.view = v.length === 1 ? (v[0] === 2 ? [0, 90] : [-37.5, 30]) : r.length > 1 ? [v[0], M.S(r[1])] : v.slice(0, 2); };
B.colorbar = (a, n, ip) => { const [ax, r] = axArgs(ip, a); ax.colorbar = !(r.length && isStr(r[0]) && sv(r[0]) === 'off'); };
B.colormap = (a, nout, ip) => { const f = curFig(ip); if (!a.length) return str(f.colormap); const v = a[a.length - 1]; f.colormap = isStr(v) ? sv(v).toLowerCase() : 'custom'; if (!isStr(v)){ f.cmapData = rows2(v); } };
def('parula jet hot cool gray hsv turbo winter summer autumn spring bone copper pink viridis', (a, nout, ip) => { const name = ip.state.lastName; const n = a.length ? M.S(a[0]) : 64; const o = T(n, 3); for (let i = 0; i < n; i++){ const c = M.cmap(name, n > 1 ? i / (n - 1) : 0); for (let j = 0; j < 3; j++) o.re[i + j * n] = c[j]; } return o; });
B.shading = (a, n, ip) => { const ax = curAx(ip, false); const m = sv(a[0]).toLowerCase(); for (const s of ax.series) if (s.type === 'surf'){ s.shading = m; if (m !== 'faceted') s.ec = 'none'; else s.ec = [0, 0, 0]; } };
B.lighting = B.material = B.camlight = B.rotate3d = B.zoom = B.pan = B.datacursormode = B.linkaxes = B.daspect = B.pbaspect = () => undefined;
B.subplot = (a, nout, ip) => {
  const f = curFig(ip); let m, n, p;
  if (a.length >= 3){ m = M.S(a[0]); n = M.S(a[1]); p = vec(a[2]); }
  else { const d = String(M.S(a[0])); m = +d[0]; n = +d[1]; p = [+d[2]]; }
  const key = `${m},${n},${p.join('-')}`;
  let k = f.axes.findIndex(ax => ax.pos && ax.pos.key === key);
  if (k < 0){
    // a new subplot replaces axes it overlaps and the lone full-figure axes
    f.axes = f.axes.filter(ax => ax.pos && !(ax.pos.m === m && ax.pos.n === n && ax.pos.p.some(q => p.includes(q))));
    f.axes.push(newAxes(ip, {m, n, p, key})); k = f.axes.length - 1;
  }
  f.cur = k; return nout ? num(f.axes[k].id) : undefined;
};
B.tiledlayout = (a, n, ip) => { const f = curFig(ip); f.tiles = {m: M.S(a[0]), n: M.S(a[1] || a[0]), next: 1}; f.axes = []; f.cur = -1; };
B.nexttile = (a, nout, ip) => { const f = curFig(ip); const t = f.tiles || {m: 1, n: 1, next: 1}; const p = a.length ? M.S(a[0]) : t.next++; return B.subplot([num(t.m), num(t.n), num(p)], nout, ip); };
B.figure = (a, nout, ip) => {
  let id = null, i = 0;
  if (a.length && !isStr(a[0])){ id = M.S(a[0]); i = 1; }
  if (id != null){ const k = ip.figs.findIndex(f => f.id === id); if (k >= 0){ ip.cf = k; ip.figs[k].dirty = true; return nout ? num(id) : undefined; } }
  const f = newFig(ip, id != null ? id : ip.figs.reduce((m, x) => Math.max(m, x.id), 0) + 1);
  for (; i + 1 < a.length; i += 2) if (/^name$/i.test(sv(a[i]))) f.name = sv(a[i + 1]);
  return nout ? num(f.id) : undefined;
};
B.gcf = (a, n, ip) => num(curFig(ip).id);
B.gca = (a, n, ip) => num(curAx(ip, false).id);
B.clf = (a, n, ip) => { const f = curFig(ip); f.axes = []; f.cur = -1; f.sgtitle = ''; };
B.cla = (a, n, ip) => { const ax = curAx(ip, false); ax.series = []; ax.ci = 0; };
B.close = (a, n, ip) => {
  const all = a.length && isStr(a[0]) && sv(a[0]) === 'all';
  const gone = all ? ip.figs.map(f => f.id) : a.length && !isStr(a[0]) ? vec(a[0]) : (ip.cf >= 0 && ip.figs[ip.cf] ? [ip.figs[ip.cf].id] : []);
  ip.figs = ip.figs.filter(f => !gone.includes(f.id)); ip.cf = ip.figs.length - 1;
  if (ip.hooks.closeFigs) ip.hooks.closeFigs(gone);
};
B.ishandle = B.isgraphics = (a, n, ip) => { const v = numArg(a[0]); return T(v.r, v.c, v.re.map(x => ip.state.handles.has(x) ? 1 : 0), null, 'logical'); };
B.set = (a, n, ip) => {
  const hs = vec(a[0]);
  for (const h of hs){
    const H = ip.state.handles.get(h); if (!H) fail('Invalid or deleted object.');
    for (let i = 1; i + 1 < a.length; i += 2){
      const k = sv(a[i]).toLowerCase(), v = a[i + 1];
      if (H.kind === 'series') applyProps(H.s, [a[i], v]);
      else if (H.kind === 'axes'){ const ax = H.ax; if (['xlim', 'ylim', 'zlim', 'clim'].includes(k)) ax[k] = vec(v); else if (k === 'xscale' || k === 'yscale') ax[k] = sv(v).toLowerCase(); else if (k === 'xgrid' || k === 'ygrid') ax.grid = sv(v) === 'on'; else if (k === 'fontsize') ax.fs = M.S(v); else if (k === 'xtick') ax.xticks = vec(v); else if (k === 'ytick') ax.yticks = vec(v); else if (k === 'xticklabel') ax.xticklabels = v.k === 'cell' ? v.v.map(sv) : M.charRows(v); else if (k === 'ydir') ax.ydir = sv(v); else if (k === 'title' || k === 'xlabel' || k === 'ylabel') ax[k] = textArg(v); else if (k === 'view') ax.view = vec(v); }
      else if (H.kind === 'fig'){ if (k === 'name') H.fig.name = sv(v); if (k === 'colormap' && isStr(v)) H.fig.colormap = sv(v); }
    }
    const f = ip.figs.find(x => x.axes.includes(H.ax) || x === H.fig); if (f) f.dirty = true;
  }
};
B.get = (a, n, ip) => {
  const H = ip.state.handles.get(M.S(a[0])); if (!H) fail('Invalid or deleted object.'); if (a.length < 2) return M.mkstruct({});
  const k = sv(a[1]).toLowerCase(), o = H.kind === 'series' ? H.s : H.kind === 'axes' ? H.ax : H.fig;
  const map = {color: 'color', linewidth: 'lw', xdata: 'x', ydata: 'y', zdata: 'z', displayname: 'name', xlim: 'xlim', ylim: 'ylim', zlim: 'zlim', title: 'title', name: 'name', linestyle: 'ls', marker: 'marker'};
  const v = o[map[k] || k];
  if (v == null) return T(0, 0); if (typeof v === 'string') return str(v); if (typeof v === 'number') return num(v); if (Array.isArray(v) && typeof v[0] === 'number') return rowv(v);
  return T(0, 0);
};
B.delete = (a, n, ip) => { for (const h of vec(a[0])){ const H = ip.state.handles.get(h); if (H && H.kind === 'series'){ H.ax.series = H.ax.series.filter(s => s !== H.s); ip.state.handles.delete(h); } } ip.figs.forEach(f => { f.dirty = true; }); };
B.saveas = B.print = B.exportgraphics = (a, n, ip) => { if (ip.hooks.saveFig) ip.hooks.saveFig(a.length > 1 ? sv(a[1]) : 'figure.png'); };
B.ginput = () => fail('ginput is not supported.');
B.movegui = B.uicontrol = B.uimenu = B.waitbar = B.axes = (a, n, ip) => { if (ip.state.lastName === 'axes'){ const ax = curAx(ip, false); return n ? num(ax.id) : undefined; } };

/* ---------- colormaps (shared with the renderer) ---------- */
const CM = {
  parula: [[0.2422, 0.1504, 0.6603], [0.2810, 0.3228, 0.9579], [0.1786, 0.5289, 0.9682], [0.0689, 0.6948, 0.8394], [0.2161, 0.7843, 0.5923], [0.6720, 0.7793, 0.2227], [0.9970, 0.7659, 0.2199], [0.9769, 0.9839, 0.0805]],
  jet: [[0, 0, 0.5], [0, 0, 1], [0, 0.5, 1], [0, 1, 1], [0.5, 1, 0.5], [1, 1, 0], [1, 0.5, 0], [1, 0, 0], [0.5, 0, 0]],
  turbo: [[0.19, 0.07, 0.23], [0.27, 0.38, 0.86], [0.16, 0.71, 0.88], [0.27, 0.95, 0.51], [0.73, 0.98, 0.21], [0.98, 0.73, 0.21], [0.92, 0.33, 0.05], [0.48, 0.02, 0.01]],
  hot: [[0.04, 0, 0], [0.5, 0, 0], [1, 0, 0], [1, 0.5, 0], [1, 1, 0], [1, 1, 0.5], [1, 1, 1]],
  cool: [[0, 1, 1], [1, 0, 1]], gray: [[0, 0, 0], [1, 1, 1]], bone: [[0, 0, 0], [0.32, 0.32, 0.45], [0.65, 0.78, 0.78], [1, 1, 1]],
  copper: [[0, 0, 0], [1, 0.62, 0.4], [1, 0.78, 0.5]], pink: [[0.12, 0, 0], [0.75, 0.5, 0.5], [0.9, 0.9, 0.7], [1, 1, 1]],
  winter: [[0, 0, 1], [0, 1, 0.5]], summer: [[0, 0.5, 0.4], [1, 1, 0.4]], autumn: [[1, 0, 0], [1, 1, 0]], spring: [[1, 0, 1], [1, 1, 0]],
  hsv: [[1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 0, 0]],
  viridis: [[0.267, 0.005, 0.329], [0.283, 0.141, 0.458], [0.254, 0.265, 0.53], [0.207, 0.372, 0.553], [0.164, 0.471, 0.558], [0.128, 0.567, 0.551], [0.135, 0.659, 0.518], [0.267, 0.749, 0.441], [0.478, 0.821, 0.318], [0.741, 0.873, 0.15], [0.993, 0.906, 0.144]],
};
// peaks: the MATLAB demo surface
B.peaks = (a, nout) => {
  let X, Y, r, c;
  if (a.length >= 2){ X = numArg(a[0]); Y = numArg(a[1]); r = X.r; c = X.c; }
  else {
    let v = a.length ? numArg(a[0]) : num(49), xs;
    if (N(v) === 1){ const n = v.re[0]; xs = Array.from({length: n}, (_, k) => n > 1 ? -3 + 6 * k / (n - 1) : 0); } else xs = Array.from(v.re);
    r = c = xs.length; X = T(r, c); Y = T(r, c);
    for (let j = 0; j < c; j++) for (let i = 0; i < r; i++){ X.re[i + j * r] = xs[j]; Y.re[i + j * r] = xs[i]; }
  }
  const Z = T(r, c);
  for (let k = 0; k < r * c; k++){ const x = X.re[k], y = Y.re[k]; Z.re[k] = 3 * (1 - x) ** 2 * Math.exp(-x * x - (y + 1) ** 2) - 10 * (x / 5 - x ** 3 - y ** 5) * Math.exp(-x * x - y * y) - Math.exp(-((x + 1) ** 2) - y * y) / 3; }
  if (nout === 3) return [X, Y, Z];
  if (nout === 0 && a.length < 2){ B.surf([X, Y, Z], 0, M.cur); return; }
  return Z;
};
M.cmap = (name, t, data) => {
  const L = data || CM[name] || CM.parula; if (!(t >= 0)) t = 0; if (t > 1) t = 1;
  const x = t * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)), f = x - i;
  if (L.length === 1) return L[0];
  return [0, 1, 2].map(j => L[i][j] + f * (L[i + 1][j] - L[i][j]));
};
M.CMAPS = CM;

// odeXX with no outputs plots the solution
M.plotOde = (ip, t, Y) => { const ax = curAx(ip, true); const ts = Array.from(t.re); for (let j = 0; j < Y.c; j++) addSeries(ip, ax, {type: 'line', x: ts, y: Array.from(Y.re.subarray(j * Y.r, (j + 1) * Y.r)), ls: '-', marker: 'o', lw: 0.5, ms: 3, name: '', color: nextColor(ax)}); };
M.addSeries = addSeries; M.nextColor = nextColor; M.parseSpec = parseSpec; M.isSpec = isSpec; M.applyProps = applyProps;
});
