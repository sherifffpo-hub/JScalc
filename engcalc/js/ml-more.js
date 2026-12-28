/* JScalc Lab: text, cells, structs, errors and the workspace for the MATLAB interpreter.
   sprintf/fprintf with MATLAB's format recycling, num2str, mat2str, string functions, regexp,
   cellfun/arrayfun, struct functions, error/MException, eval/feval, who/whos/clear, tic/toc and more. */
(function(root, factory){
  const M = typeof module === 'object' && module.exports ? require('./ml-num.js') : root.EC.ml;
  factory(M);
  if (typeof module === 'object' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : this, function(M){
'use strict';
const {T, num, bool, str, charMat, charRows, rowv, colv, mkcell, mkstruct, structArr, N, sv, COLON, clone, className, INT, OBJ, B, fail, MError,
  index, cat, getField, setField, fhStr, unparse, parse, display, dispStr, gfmt, fmtE, numArg, isStr, flagsOf, arr, ratApprox} = M;
const isN = v => !!v && v.k === 'num';
const need = (a, n) => { if (a.length < n) fail('Not enough input arguments.'); };
const sc = (v, what) => { v = numArg(v, what); if (N(v) !== 1) fail(`${what || 'The input'} must be a scalar.`); return v.re[0]; };
const def = (names, f) => names.split(' ').forEach(n => { B[n] = f; });
const strs = v => v.k === 'cell' ? v.v.map(x => sv(x)) : isStr(v) ? (v.r <= 1 ? [sv(v)] : charRows(v)) : fail('Expected text (a character vector or a cell array of them).');
const cellOf = (list, like) => like && like.k === 'cell' ? mkcell(like.r, like.c, list.map(str)) : mkcell(1, list.length, list.map(str));
// apply f(string) -> value to text or each cell of text
const onText = (v, f) => v.k === 'cell' ? mkcell(v.r, v.c, v.v.map(x => f(sv(x)))) : f(sv(v));

/* ---------- printf family ---------- */
function unescape(s){
  return s.replace(/\\(x[0-9a-fA-F]{1,4}|[0-7]{1,3}|.)/g, (m, c) => {
    switch (c[0]){ case 'n': return '\n'; case 't': return '\t'; case 'r': return '\r'; case 'a': return '\x07'; case 'b': return '\b'; case 'f': return '\f'; case 'v': return '\v'; case '\\': return '\\'; case 'x': return String.fromCharCode(parseInt(c.slice(1), 16)); }
    if (/[0-7]/.test(c[0])) return String.fromCharCode(parseInt(c, 8));
    return m;
  });
}
const SPEC = /%(\d+\$)?([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?([lh]?)([diouxXfeEgGcsbt%])/g;
function cfmt(flags, width, prec, conv, x){
  let s, neg = false;
  const num0 = typeof x === 'number';
  if (conv === 'c'){ s = typeof x === 'string' ? x : String.fromCharCode(x); }
  else if (conv === 's'){ s = typeof x === 'string' ? x : (Number.isInteger(x) ? String(x) : gfmtC(x, prec == null ? 15 : prec, false, 'e')); if (prec != null && typeof x === 'string') s = s.slice(0, prec); }
  else {
    if (!isFinite(x)){ s = x !== x ? 'NaN' : (x > 0 ? 'Inf' : '-Inf'); neg = x < 0; if (neg) s = 'Inf'; }
    else {
      neg = x < 0 || Object.is(x, -0); const a = Math.abs(x);
      switch (conv){
        case 'd': case 'i': case 'u': s = String(Math.round(a)); break;
        case 'o': s = Math.round(a).toString(8); break;
        case 'x': s = Math.round(a).toString(16); break;
        case 'X': s = Math.round(a).toString(16).toUpperCase(); break;
        case 'f': case 'F': s = a.toFixed(prec == null ? 6 : Math.min(prec, 100)); if (flags.includes('#') && !s.includes('.')) s += '.'; break;
        case 'e': case 'E': s = fmtE(a, prec == null ? 6 : Math.min(prec, 100)); if (conv === 'E') s = s.toUpperCase(); break;
        case 'g': case 'G': s = gfmtC(a, prec == null ? 6 : (prec || 1), flags.includes('#'), 'e'); if (conv === 'G') s = s.toUpperCase(); break;
        case 'b': case 't': s = String(a); break;
      }
    }
    if (neg) s = '-' + s; else if (flags.includes('+')) s = '+' + s; else if (flags.includes(' ')) s = ' ' + s;
    if (flags.includes('#') && (conv === 'x' || conv === 'X') && x) s = (conv === 'x' ? '0x' : '0X') + s;
  }
  if (width != null && s.length < width){
    if (flags.includes('-')) s = s + ' '.repeat(width - s.length);
    else if (flags.includes('0') && num0 && conv !== 's' && conv !== 'c' && isFinite(x)){ const sign = /^[+\- ]/.test(s) ? s[0] : ''; const body = sign ? s.slice(1) : s; s = sign + '0'.repeat(width - s.length) + body; }
    else s = ' '.repeat(width - s.length) + s;
  }
  return s;
}
function gfmtC(a, p, keep){ // C's %g
  if (a === 0) return keep ? (0).toFixed(p - 1) : '0';
  if (!isFinite(a)) return a !== a ? 'NaN' : a > 0 ? 'Inf' : '-Inf';
  const neg = a < 0; a = Math.abs(a);
  let e = Number(a.toExponential(p - 1).split('e')[1]), s;
  if (e < -4 || e >= p){ s = a.toExponential(p - 1); if (!keep) s = s.replace(/\.?0+e/, 'e'); s = s.replace(/e([+-])(\d)$/, 'e$10$2'); }
  else { s = a.toFixed(Math.max(0, p - 1 - e)); if (!keep && s.includes('.')) s = s.replace(/\.?0+$/, ''); }
  return (neg ? '-' : '') + s;
}
// flatten args into items: strings stay whole (for %s); numbers one per element
function items(args){
  const out = [];
  for (const a of args){
    if (isN(a)){ if (a.cls === 'char') out.push({s: sv(a).replace(/\n/g, '\n')}); else for (let k = 0; k < N(a); k++) out.push(a.cls === 'logical' || INT[a.cls] ? a.re[k] : a.re[k]); }
    else if (a.k === 'cell') fail('Cell arrays are not supported by sprintf; use c{:} to pass their contents.');
    else if (a.k === 'obj' && OBJ[a.cls] && OBJ[a.cls].toNum){ const v = OBJ[a.cls].toNum(a); for (let k = 0; k < N(v); k++) out.push(v.re[k]); }
    else if (a.k === 'obj' && OBJ[a.cls] && OBJ[a.cls].short) out.push({s: OBJ[a.cls].short(a)});
    else fail(`sprintf does not support inputs of type '${className(a)}'.`);
  }
  return out;
}
function sprintfCore(fmt, args){
  fmt = unescape(fmt);
  const list = items(args);
  const specs = []; let m; SPEC.lastIndex = 0;
  while ((m = SPEC.exec(fmt))) specs.push({at: m.index, len: m[0].length, flags: m[2] || '', w: m[3], p: m[4], conv: m[6]});
  const real = specs.filter(s => s.conv !== '%');
  let out = '', pos = 0;
  const take = (spec) => {
    let x = list[pos];
    if (x && typeof x === 'object'){
      if (spec.conv === 's' || spec.conv === 'c'){ pos++; return spec.conv === 'c' && x.s.length > 1 ? x.s : x.s; }
      // a string given to a numeric conversion: use its character codes
      list.splice(pos, 1, ...Array.from(x.s, ch => ch.charCodeAt(0))); x = list[pos];
      if (x === undefined) return undefined;
    }
    pos++; return x;
  };
  const once = (first) => {
    let i = 0;
    for (const s of specs){
      out += fmt.slice(i, s.at); i = s.at + s.len;
      if (s.conv === '%'){ out += '%'; continue; }
      let w = s.w, p = s.p;
      if (w === '*'){ if (pos >= list.length) return false; w = take(s); } else if (w != null) w = Number(w);
      if (p === '*'){ if (pos >= list.length) return false; p = take(s); } else if (p != null) p = Number(p);
      if (pos >= list.length){ if (first && !list.length) continue; return false; }
      let x = take(s); if (x === undefined) return false;
      let conv = s.conv;
      if (typeof x === 'number' && 'diuoxXc'.includes(conv) && !Number.isInteger(x) && isFinite(x)) conv = 'e';
      out += cfmt(s.flags, w, p, conv, x);
    }
    out += fmt.slice(i);
    return true;
  };
  if (!real.length){ once(true); return out; }
  let first = true;
  do {
    const save = out.length;
    const ok = once(first);
    if (!ok){ // stop at the first conversion with no data: keep text up to it
      break;
    }
    first = false;
  } while (pos < list.length);
  return out;
}
M.sprintf = sprintfCore;
B.sprintf = a => { need(a, 1); const f = a[0]; if (f.k === 'cell') fail('The format must be a character vector.'); const s = sprintfCore(sv(f), a.slice(1)); return str(s); };
B.fprintf = (a, nout, ip) => {
  need(a, 1); let args = a;
  if (isN(a[0]) && a[0].cls !== 'char' && N(a[0]) === 1 && a.length > 1){ args = a.slice(1); }
  else if (isN(a[0]) && a[0].cls !== 'char'){ args = [str('%s\n'), ...a.slice(0)]; args = [str(a.map(x => numFmtList(x)).join(''))]; }
  const s = sprintfCore(sv(args[0]), args.slice(1));
  ip.out(s);
  if (nout) return num(s.length);
};
function numFmtList(x){ return Array.from(x.re, v => gfmtC(v, 5) + '\n').join(''); }
B.disp = (a, n, ip) => { need(a, 1); ip.out(dispStr(a[0], ip)); };
B.display = (a, n, ip) => { ip.out(display('ans', a[0], ip)); };
B.puts = B.fputs = B.fdisp = (a, n, ip) => { ip.out(sv(a[a.length - 1])); };

/* ---------- number <-> text ---------- */
function num2strScalar(x, prec, maxDigits){
  if (x !== x) return 'NaN'; if (!isFinite(x)) return x > 0 ? 'Inf' : '-Inf';
  if (prec != null) return gfmtC(x, prec);
  if (Number.isInteger(x) && Math.abs(x) < 1e15) return String(x);
  let d = Math.floor(Math.log10(Math.abs(maxDigits == null ? x : maxDigits))); if (!isFinite(d)) d = 0;
  d = Math.min(16, Math.max(d + 5, 5));
  return gfmtC(x, d);
}
B.num2str = a => {
  need(a, 1); const v = a[0];
  if (isStr(v)) return v;
  if (v.k !== 'num') fail('num2str needs a numeric input.');
  if (a.length > 1 && isStr(a[1])) return str(sprintfCore(sv(a[1]), [v]));
  const prec = a.length > 1 ? sc(a[1]) : null;
  if (!N(v)) return str('');
  let mx = 0; for (let k = 0; k < N(v); k++) if (isFinite(v.re[k])) mx = Math.max(mx, Math.abs(v.re[k]));
  const one = (re, im) => {
    let s = num2strScalar(re, prec, mx || 1);
    if (im != null && (im !== 0 || true)){ const t = num2strScalar(Math.abs(im), prec, mx || 1); s = `${s}${im < 0 ? '-' : '+'}${t}i`; }
    return s;
  };
  if (N(v) === 1) return str(one(v.re[0], v.im ? v.im[0] : null));
  const allInt = Array.from(v.re).every(x => !isFinite(x) || Number.isInteger(x)) && !v.im;
  const cells = []; for (let i = 0; i < v.r; i++){ const row = []; for (let j = 0; j < v.c; j++){ const k = i + j * v.r; row.push(one(v.re[k], v.im ? v.im[k] : null)); } cells.push(row); }
  const w = Math.max(...cells.flat().map(s => s.length));
  const gap = allInt ? 2 : 2;
  const rows = cells.map(r => r.map(s => s.padStart(w + gap)).join(''));
  let lead = Math.min(...rows.map(r => r.length - r.trimStart().length)); rows.forEach((r, i) => { rows[i] = r.slice(lead); });
  return charMat(rows);
};
B.int2str = a => B.num2str([M.B.round([a[0]])]);
B.mat2str = a => {
  need(a, 1); const v = a[0], p = a.length > 1 && !isStr(a[1]) ? sc(a[1]) : 15;
  if (isStr(v)){ const rows = charRows(v); const q = s => `'${s.replace(/'/g, "''")}'`; return str(v.r === 1 ? q(rows[0]) : '[' + rows.map(q).join(';') + ']'); }
  if (v.k !== 'num') fail('mat2str needs a numeric, logical or char input.');
  const f = (x, y) => { const g = z => z !== z ? 'NaN' : !isFinite(z) ? (z > 0 ? 'Inf' : '-Inf') : gfmtC(z, p); if (v.cls === 'logical') return x ? 'true' : 'false'; if (y != null && y !== 0) return `${g(x)}${y < 0 ? '-' : '+'}${g(Math.abs(y))}i`; return g(x); };
  const rows = []; for (let i = 0; i < v.r; i++){ const r = []; for (let j = 0; j < v.c; j++){ const k = i + j * v.r; r.push(f(v.re[k], v.im ? v.im[k] : null)); } rows.push(r.join(' ')); }
  const body = N(v) === 1 ? rows[0] : `[${rows.join(';')}]`;
  return str(v.cls !== 'double' && v.cls !== 'logical' ? `${v.cls}(${body})` : (N(v) === 0 ? `zeros(${v.r},${v.c})` : body));
};
B.str2num = (a, nout, ip) => {
  const s = sv(a[0]); const sub = new M.Interp({out: () => {}}); sub.funcs = ip.funcs;
  try { sub.run(`__v__ = [${s.replace(/\n/g, ';')}];`); const v = sub.base.vars.get('__v__'); return nout >= 2 ? [v, bool(true)] : v; }
  catch (e){ return nout >= 2 ? [T(0, 0), bool(false)] : T(0, 0); }
};
function parseDouble(s){
  s = s.trim().replace(/,/g, '');
  if (!s) return [NaN, 0];
  const R = '[+-]?(?:(?:\\d+\\.?\\d*|\\.\\d+)(?:[eEdD][+-]?\\d+)?|Inf|inf|NaN|nan)';
  let m = s.match(new RegExp(`^(${R})$`)); const val = t => Number(t.replace(/[dD]/, 'e').replace(/^([+-]?)inf$/i, '$1Infinity').replace(/^[+-]?nan$/i, 'NaN'));
  if (m) return [val(m[1]), 0];
  m = s.match(new RegExp(`^(${R})?\\s*([+-])\\s*((?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?|Inf|inf)?\\s*\\*?\\s*[ij]$`));
  if (m){ const re = m[1] ? val(m[1]) : 0, im = (m[2] === '-' ? -1 : 1) * (m[3] ? val(m[3]) : 1); return [re, im]; }
  m = s.match(new RegExp(`^(${R})\\s*\\*?\\s*[ij]$`)); if (m) return [0, val(m[1])];
  return [NaN, 0];
}
B.str2double = a => {
  const v = a[0];
  const one = x => { if (!isStr(x) || x.r > 1) return [NaN, 0]; return parseDouble(sv(x)); };
  if (v.k === 'cell'){ const o = T(v.r, v.c); let im = null; v.v.forEach((x, k) => { const [p, q] = one(x); o.re[k] = p; if (q){ im = im || new Float64Array(N(o)); im[k] = q; } }); o.im = im; return o; }
  if (isStr(v) && v.r > 1){ const rows = charRows(v); return colv(rows.map(r => parseDouble(r)[0])); }
  const [p, q] = one(v); return q ? M.cpx(p, q) : num(p);
};
B.dec2bin = a => { const v = numArg(a[0]), n = a[1] ? sc(a[1]) : 0, list = Array.from(v.re, x => { if (x < 0 || !Number.isInteger(x)) fail('D must be a nonnegative integer.'); return BigInt(x).toString(2); }); const w = Math.max(n, ...list.map(s => s.length)); return charMat(list.map(s => s.padStart(w, '0'))); };
B.dec2hex = a => { const v = numArg(a[0]), n = a[1] ? sc(a[1]) : 0, list = Array.from(v.re, x => BigInt(Math.round(x)).toString(16).toUpperCase()); const w = Math.max(n, ...list.map(s => s.length)); return charMat(list.map(s => s.padStart(w, '0'))); };
B.dec2base = a => { const v = numArg(a[0]), b = sc(a[1]), n = a[2] ? sc(a[2]) : 0, list = Array.from(v.re, x => BigInt(Math.round(x)).toString(b).toUpperCase()); const w = Math.max(n, ...list.map(s => s.length)); return charMat(list.map(s => s.padStart(w, '0'))); };
const fromBase = b => a => { const list = strs(a[0]); return colvOrNum(list.map(s => { s = s.trim(); if (!s) return 0; return Number(BigInt((b === 16 ? '0x' : b === 2 ? '0b' : '0o') + s)); })); };
const colvOrNum = list => list.length === 1 ? num(list[0]) : colv(list);
B.bin2dec = fromBase(2); B.hex2dec = fromBase(16);
B.base2dec = a => { const b = sc(a[1]); return colvOrNum(strs(a[0]).map(s => parseInt(s.trim(), b))); };
B.num2cell = a => { const v = a[0]; if (v.k === 'cell') return mkcell(v.r, v.c, v.v.map(x => mkcell(1, 1, [x]))); const o = []; for (let k = 0; k < N(v); k++) o.push(index(v, [num(k + 1)])); return mkcell(v.r, v.c, o); };
B.char = a => {
  if (!a.length) return str('');
  const rows = [];
  for (const v of a){
    if (v.k === 'cell'){ for (const x of v.v) rows.push(...(isStr(x) && x.r > 1 ? charRows(x) : [sv(x)])); }
    else if (isStr(v)){ if (a.length === 1) return v; rows.push(...(v.r === 0 ? [''] : charRows(v))); }
    else if (isN(v)){ if (a.length === 1){ const o = clone(v); o.cls = 'char'; o.im = null; return o; } rows.push(String.fromCharCode(...v.re)); }
    else fail(`Conversion to char from ${className(v)} is not possible.`);
  }
  return charMat(rows);
};
B.string = a => { const v = a[0]; if (isStr(v)) return v; if (v.k === 'cell') return v; if (isN(v)){ if (N(v) === 1) return str(num2strScalar(v.re[0], null, v.re[0]).replace(/^(-?\d+\.\d{0,4})\d*$/, '$1')); return mkcell(v.r, v.c, Array.from(v.re, x => str(gfmtC(x, 5)))); } fail('Unable to convert to string.'); };
def('cellstr', a => { const v = a[0]; if (v.k === 'cell') return v; const rows = isStr(v) ? (v.r === 0 ? [''] : charRows(v).map(s => s.replace(/\s+$/, ''))) : fail('Input must be a character array or cell array of character vectors.'); return mkcell(rows.length, 1, rows.map(str)); });
B.blanks = a => str(' '.repeat(Math.max(0, sc(a[0]))));
B.newline = () => str('\n');
B.deblank = a => onText(a[0], s => str(s.replace(/[\s\0]+$/, '')));
B.strtrim = a => onText(a[0], s => str(s.replace(/^[\s\0]+|[\s\0]+$/g, '')));
B.upper = a => onText(a[0], s => str(s.toUpperCase())); B.lower = a => onText(a[0], s => str(s.toLowerCase()));
B.toupper = B.upper; B.tolower = B.lower;
B.strcat = a => {
  if (a.some(x => x.k === 'cell')){
    const n = Math.max(...a.map(x => x.k === 'cell' ? N(x) : 1)), shape = a.find(x => x.k === 'cell');
    const o = []; for (let k = 0; k < n; k++) o.push(str(a.map(x => x.k === 'cell' ? sv(x.v[N(x) === 1 ? 0 : k]) : sv(x)).join('')));
    return mkcell(shape.r, shape.c, o);
  }
  return str(a.map(x => isStr(x) ? sv(x).replace(/[ \t\n\0]+$/, '') : sv(x)).join(''));
};
B.strvcat = a => charMat(a.flatMap(x => x.k === 'cell' ? x.v.map(y => sv(y)) : charRows(x)).filter(s => s.length));
B.strsplit = a => {
  need(a, 1); const s = sv(a[0]); let dl = a.length > 1 && !(isStr(a[1]) && /^collapsedelimiters$/i.test(sv(a[1]))) ? strs(a[1]) : [' ', '\f', '\n', '\r', '\t', '\v'];
  let collapse = true; for (let i = 1; i < a.length - 1; i++) if (isStr(a[i]) && /^collapsedelimiters$/i.test(sv(a[i]))) collapse = !!sc(a[i + 1]);
  dl = dl.map(unescape);
  const re = new RegExp('(?:' + dl.map(d => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')' + (collapse ? '+' : ''), 'g');
  const parts = s.split(re); return mkcell(1, parts.length, parts.map(str));
};
B.strjoin = a => { need(a, 1); const list = strs(a[0]); const d = a.length > 1 ? unescape(sv(a[1])) : ' '; return str(list.join(d)); };
B.join = B.strjoin;
B.split = a => { const s = sv(a[0]); const d = a.length > 1 ? strs(a[1]) : [' ']; const re = new RegExp(d.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'); const parts = s.split(re); return mkcell(parts.length, 1, parts.map(str)); };
B.strrep = a => { need(a, 3); const f = sv(a[1]), r = sv(a[2]); return onText(a[0], s => { if (!f) return str(s); return str(s.split(f).join(r)); }); };
B.replace = a => { need(a, 3); const olds = strs(a[1]), r = sv(a[2]); return onText(a[0], s => { for (const o of olds) if (o) s = s.split(o).join(r); return str(s); }); };
B.strfind = a => { need(a, 2); const pat = sv(a[1]); const f = s => { const o = []; if (pat.length) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) o.push(i + 1); return o.length ? rowv(o) : T(1, 0); }; return a[0].k === 'cell' ? mkcell(a[0].r, a[0].c, a[0].v.map(x => f(sv(x)))) : f(sv(a[0])); };
B.strtok = (a, nout) => { const s = sv(a[0]), d = a.length > 1 ? sv(a[1]) : ' \t\n\v\f\r\0'; let i = 0; while (i < s.length && d.includes(s[i])) i++; let j = i; while (j < s.length && !d.includes(s[j])) j++; return nout >= 2 ? [str(s.slice(i, j)), str(s.slice(j))] : str(s.slice(i, j)); };
const cmpFn = (f) => a => {
  need(a, 2); const x = a[0], y = a[1];
  const one = (p, q) => isStr(p) && isStr(q) && p.r <= 1 && q.r <= 1 ? f(sv(p), sv(q)) : (isStr(p) && isStr(q) ? f(sv(p), sv(q)) : false);
  if (x.k === 'cell' || y.k === 'cell'){
    const n = Math.max(x.k === 'cell' ? N(x) : 1, y.k === 'cell' ? N(y) : 1), sh = x.k === 'cell' && N(x) === n ? x : y;
    const o = T(sh.r, sh.c, null, null, 'logical');
    for (let k = 0; k < n; k++){ const p = x.k === 'cell' ? x.v[N(x) === 1 ? 0 : k] : x, q = y.k === 'cell' ? y.v[N(y) === 1 ? 0 : k] : y; o.re[k] = one(p, q) ? 1 : 0; }
    return o;
  }
  return bool(one(x, y));
};
B.strcmp = cmpFn((p, q) => p === q); B.strcmpi = cmpFn((p, q) => p.toLowerCase() === q.toLowerCase());
B.strncmp = a => { const n = sc(a[2]); return cmpFn((p, q) => p.length >= n && q.length >= n && p.slice(0, n) === q.slice(0, n))(a); };
B.strncmpi = a => { const n = sc(a[2]); return cmpFn((p, q) => p.length >= n && q.length >= n && p.slice(0, n).toLowerCase() === q.slice(0, n).toLowerCase())(a); };
const textPred = f => a => {
  need(a, 2); const pats = strs(a[1]); let ic = false; for (let i = 2; i < a.length - 1; i++) if (/^ignorecase$/i.test(sv(a[i]))) ic = !!sc(a[i + 1]);
  const test = s => pats.some(p => ic ? f(s.toLowerCase(), p.toLowerCase()) : f(s, p));
  if (a[0].k === 'cell'){ const o = T(a[0].r, a[0].c, null, null, 'logical'); a[0].v.forEach((x, k) => { o.re[k] = test(sv(x)) ? 1 : 0; }); return o; }
  return bool(test(sv(a[0])));
};
B.contains = textPred((s, p) => s.includes(p)); B.startsWith = textPred((s, p) => s.startsWith(p)); B.endsWith = textPred((s, p) => s.endsWith(p));
B.validatestring = a => { const s = sv(a[0]).toLowerCase(), list = strs(a[1]); const hit = list.find(x => x.toLowerCase().startsWith(s)); if (!hit) fail(`Expected input to match one of these values:\n\n'${list.join("', '")}'\n\nThe input, '${sv(a[0])}', did not match any of the valid values.`); return str(hit); };
B.strjust = a => { const s = sv(a[0]), m = a[1] ? sv(a[1]) : 'right', t = s.trim(), n = s.length; return str(m === 'left' ? t.padEnd(n) : m === 'center' ? t.padStart(Math.floor((n + t.length) / 2)).padEnd(n) : t.padStart(n)); };
B.pad = a => { const w = a[1] && !isStr(a[1]) ? sc(a[1]) : 0, side = a.find((x, i) => i > 0 && isStr(x) && /^(left|right|both)$/.test(sv(x))); return onText(a[0], s => str(side && sv(side) === 'left' ? s.padStart(w) : s.padEnd(w))); };
B.reverse = a => onText(a[0], s => str([...s].reverse().join('')));
B.strlength = a => a[0].k === 'cell' ? T(a[0].r, a[0].c, Float64Array.from(a[0].v.map(x => N(x)))) : num(N(a[0]));
B.count = a => { const p = sv(a[1]); return onText(a[0], s => num(p ? s.split(p).length - 1 : 0)); };
B.extractBefore = a => onText(a[0], s => { const p = isStr(a[1]) ? s.indexOf(sv(a[1])) : sc(a[1]) - 1; return str(p < 0 ? '' : s.slice(0, p)); });
B.extractAfter = a => onText(a[0], s => { if (isStr(a[1])){ const p = s.indexOf(sv(a[1])); return str(p < 0 ? '' : s.slice(p + sv(a[1]).length)); } return str(s.slice(sc(a[1]))); });
B.extractBetween = a => onText(a[0], s => { const p = sv(a[1]), q = sv(a[2]), i = s.indexOf(p); if (i < 0) return str(''); const j = s.indexOf(q, i + p.length); return str(j < 0 ? '' : s.slice(i + p.length, j)); });
B.insertAfter = a => onText(a[0], s => { const p = sv(a[1]), i = s.indexOf(p); return str(i < 0 ? s : s.slice(0, i + p.length) + sv(a[2]) + s.slice(i + p.length)); });
B.insertBefore = a => onText(a[0], s => { const p = sv(a[1]), i = s.indexOf(p); return str(i < 0 ? s : s.slice(0, i) + sv(a[2]) + s.slice(i)); });
B.erase = a => { const ps = strs(a[1]); return onText(a[0], s => { for (const p of ps) if (p) s = s.split(p).join(''); return str(s); }); };
B.isspace = a => { const v = a[0]; return T(v.r, v.c, Float64Array.from(v.re, c => /\s/.test(String.fromCharCode(c)) ? 1 : 0), null, 'logical'); };
B.isletter = a => { const v = a[0]; return T(v.r, v.c, Float64Array.from(v.re, c => /\p{L}/u.test(String.fromCharCode(c)) ? 1 : 0), null, 'logical'); };
B.isstrprop = a => {
  const v = a[0], t = sv(a[1]);
  const tests = {alpha: /\p{L}/u, digit: /[0-9]/, alphanum: /[\p{L}0-9]/u, lower: /\p{Ll}/u, upper: /\p{Lu}/u, wspace: /\s/, punct: /[!-\/:-@\[-`{-~]/, cntrl: /[\x00-\x1f\x7f]/, xdigit: /[0-9a-fA-F]/, print: /[ -~]/, graphic: /[!-~]/};
  const re = tests[t]; if (!re) fail(`Unknown category '${t}'.`);
  const f = x => T(x.r, x.c, Float64Array.from(x.re, c => re.test(String.fromCharCode(c)) ? 1 : 0), null, 'logical');
  return v.k === 'cell' ? mkcell(v.r, v.c, v.v.map(f)) : f(v);
};
B.regexptranslate = a => { const op = sv(a[0]), s = sv(a[1]); if (op === 'escape') return str(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (op === 'wildcard') return str(s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')); return str(s); };
function jsRegex(p){ // MATLAB regex -> JS: mostly the same syntax
  return p.replace(/\(\?<([A-Za-z]\w*)>/g, '(?<$1>').replace(/\\</g, '\\b').replace(/\\>/g, '\\b');
}
function regexpCore(a, nout, ci){
  need(a, 2);
  if (a[0].k === 'cell'){ const res = a[0].v.map(x => regexpCore([x, ...a.slice(1)], nout, ci)); const outs = []; for (let k = 0; k < Math.max(1, nout); k++) outs.push(mkcell(a[0].r, a[0].c, res.map(r => r[k]))); return outs; }
  const s = sv(a[0]), pat = sv(a[1]);
  const opts = a.slice(2).map(x => sv(x).toLowerCase());
  let once = opts.includes('once'), ic = ci || opts.includes('ignorecase');
  const order = opts.filter(o => ['match', 'tokens', 'names', 'start', 'end', 'split', 'tokenextents'].includes(o));
  const outsOrder = order.length ? order.concat(['start', 'end', 'tokenextents', 'match', 'tokens', 'names', 'split'].filter(x => !order.includes(x))) : ['start', 'end', 'tokenextents', 'match', 'tokens', 'names', 'split'];
  let re; try { re = new RegExp(jsRegex(pat), 'g' + (ic ? 'i' : '') + 'd'); } catch (e){ fail(`Invalid regular expression: ${e.message}`); }
  const ms = []; let m; while ((m = re.exec(s))){ ms.push(m); if (m[0] === '') re.lastIndex++; if (once) break; }
  const tokOf = m => { const t = m.length > 1 ? m.slice(1).map(x => str(x == null ? '' : x)) : [str(m[0])]; return mkcell(1, t.length, t); };
  const namesOf = m => { const g = m.groups || {}; return mkstruct(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, str(v == null ? '' : v)]))); };
  const res = {};
  if (once){
    const m0 = ms[0];
    res.start = m0 ? num(m0.index + 1) : T(1, 0); res.end = m0 ? num(m0.index + m0[0].length) : T(1, 0);
    res.match = m0 ? str(m0[0]) : str(''); res.tokens = m0 ? tokOf(m0) : mkcell(1, 0, []);
    res.names = m0 ? namesOf(m0) : mkstruct({}); res.tokenextents = m0 ? M.fromRows(m0.indices.slice(1).map(x => x ? [x[0] + 1, x[1]] : [m0.index + 1, m0.index])) : T(0, 2);
  } else {
    res.start = ms.length ? rowv(ms.map(m => m.index + 1)) : T(1, 0); res.end = ms.length ? rowv(ms.map(m => m.index + m[0].length)) : T(1, 0);
    res.match = mkcell(1, ms.length, ms.map(m => str(m[0]))); res.tokens = mkcell(1, ms.length, ms.map(tokOf));
    res.names = ms.length && ms[0].groups ? (ms.length === 1 ? namesOf(ms[0]) : (() => { const keys = Object.keys(ms[0].groups); const o = structArr(1, ms.length, keys); ms.forEach((m, i) => keys.forEach(k => o.v[i].set(k, str(m.groups[k] || '')))); return o; })()) : mkstruct({});
    res.tokenextents = mkcell(1, ms.length, ms.map(m => M.fromRows((m.indices.length > 1 ? m.indices.slice(1) : [m.indices[0]]).map(x => x ? [x[0] + 1, x[1]] : [0, -1]))));
  }
  const parts = []; let last = 0; for (const m of ms){ parts.push(str(s.slice(last, m.index))); last = m.index + m[0].length; } parts.push(str(s.slice(last)));
  res.split = mkcell(1, parts.length, parts);
  return outsOrder.slice(0, Math.max(1, nout)).map(k => res[k]);
}
B.regexp = (a, nout) => regexpCore(a, nout, false);
B.regexpi = (a, nout) => regexpCore(a, nout, true);
B.regexprep = a => {
  need(a, 3); const pats = strs(a[1]), reps = strs(a[2]), opts = a.slice(3).map(x => sv(x).toLowerCase());
  const flags = (opts.includes('once') ? '' : 'g') + (opts.includes('ignorecase') ? 'i' : '');
  return onText(a[0], s => { pats.forEach((p, k) => { const r = unescape(reps[reps.length === 1 ? 0 : k]).replace(/\$0/g, '$$&'); s = s.replace(new RegExp(jsRegex(p), flags), r); }); return str(s); });
};

/* ---------- cells and structs ---------- */
B.cell = a => { const [r, c] = M.sizeArgs(a); return mkcell(r, c); };
B.iscell = a => bool(a[0].k === 'cell');
B.iscellstr = a => bool(a[0].k === 'cell' && a[0].v.every(isStr));
B.cell2mat = a => {
  const v = a[0]; if (v.k !== 'cell') fail('cell2mat needs a cell array.'); if (!N(v)) return T(0, 0);
  const rows = []; for (let i = 0; i < v.r; i++){ const row = []; for (let j = 0; j < v.c; j++) row.push(v.v[i + j * v.r]); rows.push(cat(row, true)); }
  return cat(rows, false);
};
B.celldisp = (a, n, ip) => { const v = a[0], nm = a[1] ? sv(a[1]) : 'ans'; v.v.forEach((x, k) => ip.out(display(`${nm}{${v.r === 1 || v.c === 1 ? k + 1 : (k % v.r + 1) + ',' + (Math.floor(k / v.r) + 1)}}`, x, ip))); };
function splitUO(a){ let uo = true, eh = null; const rest = []; for (let i = 0; i < a.length; i++){ if (isStr(a[i]) && i + 1 < a.length && /^(uniformoutput|errorhandler)$/i.test(sv(a[i]))){ if (/^u/i.test(sv(a[i]))) uo = !!M.S(a[i + 1]); else eh = a[i + 1]; i++; } else rest.push(a[i]); } return {uo, eh, rest}; }
function mapFun(ip, f, nIn, getArgs, shape, nout, uo, eh){
  const want = Math.max(1, nout), results = Array.from({length: want}, () => []);
  for (let k = 0; k < nIn; k++){
    let r;
    try { r = ip.fcall(f, getArgs(k), want); }
    catch (e){ if (!eh) throw e; const me = ip.wrapErr(e); r = ip.fcall(eh, [mkstruct({message: str(me.message), identifier: str(me.ident || ''), index: num(k + 1)}), ...getArgs(k)], want); }
    if (nout >= 1 && r.length < want) fail('Too many output arguments.');
    for (let q = 0; q < want; q++){
      const x = r[q];
      if (uo){ if (x === undefined){ if (nout === 0) continue; fail('The function did not return a value.'); } if (!(x.k === 'num' && N(x) === 1)) fail('Non-scalar in Uniform output, at index ' + (k + 1) + ', output ' + (q + 1) + '. Set \'UniformOutput\' to false.'); }
      results[q].push(x);
    }
  }
  return results.map(list => {
    if (!uo) return mkcell(shape[0], shape[1], list);
    if (!list.length && nout === 0) return undefined;
    const o = T(shape[0], shape[1], null, null, list.length && list.every(x => x.cls === 'logical') ? 'logical' : (list.length && list.every(x => x.cls === 'char') ? 'char' : 'double'));
    list.forEach((x, k) => { o.re[k] = x.re[0]; if (x.im){ o.im = o.im || new Float64Array(N(o)); o.im[k] = x.im[0]; } });
    return o;
  }).filter(x => x !== undefined);
}
const CELLFUN_STR = {isempty: x => bool(N(x) === 0), length: x => num(N(x) ? Math.max(x.r, x.c) : 0), numel: x => num(N(x)), ndims: () => num(2), isreal: x => bool(!(x.k === 'num' && x.im)), islogical: x => bool(x.k === 'num' && x.cls === 'logical'), isclass: null, prodofsize: x => num(N(x))};
B.cellfun = (a, nout, ip) => {
  need(a, 2); const {uo, eh, rest} = splitUO(a); let f = rest[0];
  if (isStr(f) && CELLFUN_STR[sv(f)]){ const g = CELLFUN_STR[sv(f)]; const c = rest[1]; const o = T(c.r, c.c, null, null, ['isempty', 'isreal', 'islogical'].includes(sv(f)) ? 'logical' : 'double'); c.v.forEach((x, k) => { o.re[k] = g(x).re[0]; }); return o; }
  if (isStr(f)) f = {k: 'fh', name: sv(f)};
  const cells = rest.slice(1); if (cells.some(c => c.k !== 'cell')) fail('All of the input arguments must be cell arrays.');
  const n = N(cells[0]); if (cells.some(c => N(c) !== n)) fail('All of the input arguments must be of the same size and shape.');
  return mapFun(ip, f, n, k => cells.map(c => c.v[k]), [cells[0].r, cells[0].c], nout, uo, eh);
};
B.arrayfun = (a, nout, ip) => {
  need(a, 2); const {uo, eh, rest} = splitUO(a); let f = rest[0]; if (isStr(f)) f = {k: 'fh', name: sv(f)};
  const arrs = rest.slice(1), n = arrs[0].k === 'obj' ? 1 : N(arrs[0]);
  if (arrs.some(x => (x.k === 'obj' ? 1 : N(x)) !== n)) fail('All of the input arguments must be of the same size and shape.');
  return mapFun(ip, f, n, k => arrs.map(x => x.k === 'obj' ? x : index(x, [num(k + 1)])), [arrs[0].r || 1, arrs[0].c || 1], nout, uo, eh);
};
B.structfun = (a, nout, ip) => {
  const {uo, eh, rest} = splitUO(a); const s = rest[1]; const keys = s.keys;
  const r = mapFun(ip, rest[0], keys.length, k => [s.v[0].get(keys[k])], [keys.length, 1], nout, uo, eh);
  if (!uo) return r.map(c => { const o = {}; keys.forEach((k, i) => { o[k] = c.v[i]; }); return mkstruct(o); });
  return r;
};
B.struct = a => {
  if (!a.length) return mkstruct({});
  if (a.length % 2) fail('struct needs name-value pairs.');
  let n = 1, shape = [1, 1];
  for (let i = 1; i < a.length; i += 2) if (a[i].k === 'cell' && N(a[i]) !== 1){ n = N(a[i]); shape = [a[i].r, a[i].c]; }
  const keys = []; for (let i = 0; i < a.length; i += 2) keys.push(sv(a[i]));
  if (n === 0) return structArr(shape[0], shape[1], keys);
  const o = structArr(shape[0], shape[1], keys);
  for (let i = 0; i < a.length; i += 2){ const v = a[i + 1], k = keys[i / 2]; for (let e = 0; e < n; e++){ const x = v.k === 'cell' ? v.v[N(v) === 1 ? 0 : e] : v; M.bump(x); o.v[e].set(k, x); } }
  return o;
};
B.isstruct = a => bool(a[0].k === 'struct');
B.fieldnames = a => { const v = a[0]; if (v.k === 'obj' && OBJ[v.cls] && OBJ[v.cls].fields) return mkcell(OBJ[v.cls].fields.length, 1, OBJ[v.cls].fields.map(str)); if (v.k !== 'struct') fail('Invalid input argument of type ' + className(v) + '. Input must be a structure.'); return mkcell(v.keys.length, 1, v.keys.map(str)); };
B.isfield = a => { const v = a[0]; const has = k => v.k === 'struct' && v.keys.includes(k); if (a[1].k === 'cell'){ const o = T(a[1].r, a[1].c, null, null, 'logical'); a[1].v.forEach((x, i) => { o.re[i] = isStr(x) && has(sv(x)) ? 1 : 0; }); return o; } return bool(isStr(a[1]) && has(sv(a[1]))); };
B.rmfield = a => { const v = clone(a[0]); const ks = strs(a[1]); for (const k of ks){ if (!v.keys.includes(k)) fail(`A field named '${k}' doesn't exist.`); v.keys = v.keys.filter(x => x !== k); v.v = v.v.map(m => { const n = new Map(m); n.delete(k); return n; }); } return v; };
B.setfield = a => setField(clone(a[0]), sv(a[1]), a[2]);
B.getfield = a => { const r = getField(a[0], sv(a[1])); return r[0]; };
B.orderfields = a => { const v = clone(a[0]); v.keys = v.keys.slice().sort(); v.v = v.v.map(m => new Map(v.keys.map(k => [k, m.get(k)]))); return v; };
B.struct2cell = a => { const v = a[0]; if (N(v) !== 1) fail('Only scalar structures are supported.'); return mkcell(v.keys.length, 1, v.keys.map(k => v.v[0].get(k))); };
B.cell2struct = a => { const c = a[0], f = strs(a[1]); const dim = a[2] ? M.S(a[2]) : 1; const o = {}; if (dim === 1 && c.c > 1){ const s = structArr(c.c, 1, f); for (let j = 0; j < c.c; j++) f.forEach((k, i) => s.v[j].set(k, c.v[i + j * c.r])); return s; } f.forEach((k, i) => { o[k] = c.v[i]; }); return mkstruct(o); };
B.deal = (a, nout) => { const n = Math.max(1, nout); if (a.length === 1) return Array.from({length: n}, () => a[0]); if (a.length !== n) fail('The number of outputs should match the number of inputs.'); return a.slice(0, n); };
B.isa = a => { const v = a[0], c = sv(a[1]), k = className(v); if (c === k) return bool(true); if (c === 'numeric') return bool(v.k === 'num' && !['char', 'logical'].includes(v.cls)); if (c === 'float') return bool(v.k === 'num' && (v.cls === 'double' || v.cls === 'single')); if (c === 'integer') return bool(v.k === 'num' && !!INT[v.cls]); return bool(false); };
B.class = a => str(className(a[0]));
B.isnumeric = a => bool(a[0].k === 'num' && !['char', 'logical'].includes(a[0].cls));
B.ischar = a => bool(isStr(a[0])); B.istext = a => bool(isStr(a[0]) || a[0].k === 'cell' && a[0].v.every(isStr));
B.islogical = a => bool(a[0].k === 'num' && a[0].cls === 'logical');
B.isfloat = a => bool(a[0].k === 'num' && (a[0].cls === 'double' || a[0].cls === 'single'));
B.isinteger = a => bool(a[0].k === 'num' && !!INT[a[0].cls]);
B.is_function_handle = a => bool(a[0].k === 'fh');
B.isobject = a => bool(a[0].k === 'obj');
B.isvarname = a => bool(isStr(a[0]) && /^[A-Za-z]\w{0,62}$/.test(sv(a[0])) && !KEYWORDS.has(sv(a[0])));
B.iskeyword = a => a.length ? bool(KEYWORDS.has(sv(a[0]))) : mkcell(KEYWORDS.size, 1, [...KEYWORDS].sort().map(str));
const KEYWORDS = new Set(['break', 'case', 'catch', 'classdef', 'continue', 'else', 'elseif', 'end', 'for', 'function', 'global', 'if', 'otherwise', 'parfor', 'persistent', 'return', 'spmd', 'switch', 'try', 'while']);
B.matlab_lang_makeValidName = a => onText(a[0], s => { let t = s.replace(/\s+(\w)/g, (m, c) => c.toUpperCase()).replace(/[^A-Za-z0-9_]/g, '_'); if (!/^[A-Za-z]/.test(t)) t = 'x' + t; return str(t.slice(0, 63)); });
B.genvarname = B.matlab_lang_makeValidName;
B.containers_Map = () => fail('containers.Map is not supported; use a struct with dynamic fields: s.(key) = value.');

/* ---------- function handles and evaluation ---------- */
B.func2str = a => { if (a[0].k !== 'fh') fail('Input must be a function handle.'); const s = fhStr(a[0]); return str(s.startsWith('@') && a[0].name ? a[0].name : s); };
B.str2func = (a, n, ip) => { const s = sv(a[0]).trim(); if (s.startsWith('@')){ const sub = parse('__h__ = ' + s + ';'); const scp = ip.newScope('str2func'); ip.execBlock(sub.body, scp); return scp.vars.get('__h__'); } return {k: 'fh', name: s}; };
B.feval = (a, nout, ip) => { need(a, 1); const f = a[0]; return f.k === 'fh' ? ip.callFh(f, a.slice(1), nout) : ip.call(sv(f), a.slice(1), nout, ip.base); };
B.builtin = (a, nout, ip) => { const f = B[sv(a[0])]; if (!f) fail(`'${sv(a[0])}' is not a built-in function.`); const r = f(a.slice(1), nout, ip); return r; };
function evalIn(ip, sc, code, nout, catchCode){
  // an expression with outputs: v = eval('1+2')
  if (nout > 0){
    const prog = parse('__eval_out__ = ' + code + ';');
    const tmp = ip.newScope('eval'); sc.vars.forEach((v, k) => tmp.vars.set(k, v)); tmp.glob = sc.glob; tmp.nargin = sc.nargin; tmp.nargout = sc.nargout;
    const stmt = prog.body[0];
    const vals = ip.evalMulti(stmt.rhs, sc, nout);
    return vals;
  }
  const prog = parse(code); prog.funcs.forEach((f, k) => ip.funcs.set(k, f));
  try { ip.execBlock(prog.body, sc); }
  catch (e){ if (catchCode == null || e === M.BRK || e === M.CNT || e === M.RET) throw e; const me = ip.wrapErr(e); ip.state.lasterr = me; const p2 = parse(catchCode); ip.execBlock(p2.body, sc); }
  return [];
}
B.eval = (a, nout, ip, sc) => { need(a, 1); return evalIn(ip, sc || ip.base, sv(a[0]), nout, a.length > 1 ? sv(a[1]) : null); };
B.evalin = (a, nout, ip, sc) => { need(a, 2); const where = sv(a[0]); return evalIn(ip, where === 'base' ? ip.base : (sc || ip.base), sv(a[1]), nout, a.length > 2 ? sv(a[2]) : null); };
B.evalc = (a, nout, ip, sc) => { const save = ip.out; let buf = ''; ip.out = s => { buf += s; }; try { evalIn(ip, sc || ip.base, sv(a[0]), 0, a.length > 1 ? sv(a[1]) : null); } finally { ip.out = save; } return str(buf); };
B.assignin = (a, n, ip, sc) => { const where = sv(a[0]); ip.setVar(where === 'base' ? ip.base : sc, sv(a[1]), a[2]); };
B.nargin = (a, n, ip, sc) => { if (a.length){ const f = a[0].k === 'fh' ? a[0] : null; const name = f ? f.name : sv(a[0]); if (f && !f.name) return num(f.params[f.params.length - 1] === 'varargin' ? -f.params.length : f.params.length); const uf = ip.funcs.get(name); if (!uf) fail(`'${name}' is not a function in the workspace.`); return num(uf.params[uf.params.length - 1] === 'varargin' ? -uf.params.length : uf.params.length); } if (!sc || sc.nargin === undefined) fail("You can only call nargin from within a function."); return num(sc.nargin); };
B.nargout = (a, n, ip, sc) => { if (a.length){ const name = a[0].k === 'fh' ? a[0].name : sv(a[0]); const uf = ip.funcs.get(name); if (!uf) return num(-1); return num(uf.outs[uf.outs.length - 1] === 'varargout' ? -uf.outs.length : uf.outs.length); } if (!sc || sc.nargout === undefined) fail("You can only call nargout from within a function."); return num(sc.nargout); };
B.narginchk = (a, n, ip, sc) => { const lo = M.S(a[0]), hi = M.S(a[1]), k = sc.nargin; if (k < lo) fail('Not enough input arguments.'); if (k > hi) fail('Too many input arguments.'); };
B.nargoutchk = (a, n, ip, sc) => { const lo = M.S(a[0]), hi = M.S(a[1]), k = sc.nargout; if (k < lo) fail('Not enough output arguments.'); if (k > hi) fail('Too many output arguments.'); };
B.exist = (a, n, ip, sc) => { const name = sv(a[0]); if (ip.lookVar(sc || ip.base, name) !== undefined) return num(1); if (ip.funcs.has(name) || ip.files.has(name + '.m') || ip.files.has(name)) return num(2); if (B[name]) return num(5); return num(0); };
B.inputParser = () => fail('inputParser is not supported.');
B.validateattributes = () => undefined;
B.isdeployed = () => bool(false); B.ismac = () => bool(false); B.ispc = () => bool(false); B.isunix = () => bool(true);
B.version = () => str('JScalc Lab 1.0 (MATLAB-compatible subset)'); B.ver = (a, n, ip) => { ip.out('JScalc Lab 1.0: a MATLAB-compatible language running in your browser.\nToolboxes: core math, linear algebra, polynomials, interpolation, ODE solvers, optimisation, FFT/signal, statistics, symbolic math, control systems, plotting.\n'); };
B.computer = () => str('BROWSER');

/* ---------- errors and warnings ---------- */
function errArgs(a){
  if (!a.length) return null;
  if (a[0].k === 'struct'){ const m = a[0].v[0]; const msg = m.get('message'), id = m.get('identifier'); return {msg: msg ? sv(msg) : '', id: id ? sv(id) : ''}; }
  let id = '', rest = a;
  if (a.length > 1 && isStr(a[0]) && /^[A-Za-z][\w-]*(:[\w-]+)+$/.test(sv(a[0]))){ id = sv(a[0]); rest = a.slice(1); }
  const msg = rest.length > 1 ? sprintfCore(sv(rest[0]), rest.slice(1)) : (id || rest.length > 1 ? unescape(sv(rest[0])) : sv(rest[0]));
  return {msg, id};
}
M.mexc = me => mkstruct({identifier: str(me.ident || ''), message: str(me.message), stack: mkstruct({file: str(''), name: str(me.where ? me.where.split(' ')[0] : ''), line: num(me.mline || 0)})});
B.error = a => { const e = errArgs(a); if (!e || e.msg === '' && !e.id) return; throw new MError(e.msg, e.id); };
B.MException = a => { need(a, 2); const id = sv(a[0]), msg = a.length > 2 ? sprintfCore(sv(a[1]), a.slice(2)) : sv(a[1]); return mkstruct({identifier: str(id), message: str(msg), stack: mkstruct({file: str(''), name: str(''), line: num(0)})}); };
def('rethrow throw throwAsCaller', a => { const e = errArgs([a[0]]); throw new MError(e.msg, e.id); });
B.getReport = a => { const m = a[0].v[0].get('message'); return m || str(''); };
B.lasterr = (a, n, ip) => str(ip.state.lasterr ? ip.state.lasterr.message : '');
B.warning = (a, nout, ip) => {
  if (!a.length) return;
  const first = isStr(a[0]) ? sv(a[0]) : '';
  if (['on', 'off', 'query', 'error'].includes(first.toLowerCase())){ ip.state.warnOff = ip.state.warnOff || new Set(); const id = a[1] ? sv(a[1]) : 'all'; if (first.toLowerCase() === 'off') ip.state.warnOff.add(id); else if (first.toLowerCase() === 'on'){ ip.state.warnOff.delete(id); if (id === 'all') ip.state.warnOff.clear(); } return; }
  const e = errArgs(a); ip.state.lastwarn = e.msg;
  const off = ip.state.warnOff; if (off && (off.has('all') || (e.id && off.has(e.id)))) return;
  ip.out(`Warning: ${e.msg}\n`);
};
B.lastwarn = (a, n, ip) => str(ip.state.lastwarn || '');
B.assert = (a, nout, ip) => {
  need(a, 1); if (ip.truth(a[0])) return;
  if (a.length > 1){ const e = errArgs(a.slice(1)); throw new MError(e.msg, e.id); }
  fail('Assertion failed.');
};
B.print_usage = () => fail('Invalid call.');
B.inputname = () => str('');

/* ---------- workspace and session ---------- */
B.who = (a, nout, ip, sc) => { const names = [...(sc || ip.base).vars.keys()].sort(); if (nout) return mkcell(names.length, 1, names.map(str)); if (!names.length) return; ip.out(`Your variables are:\n\n${names.join('  ')}\n\n`); };
B.whos = (a, nout, ip, sc) => {
  const vars = [...(sc || ip.base).vars.entries()].sort((p, q) => p[0] < q[0] ? -1 : 1);
  const bytes = v => v.k === 'num' ? N(v) * ({char: 2, logical: 1, single: 4, int8: 1, uint8: 1, int16: 2, uint16: 2, int32: 4, uint32: 4}[v.cls] || 8) * (v.im ? 2 : 1) : v.k === 'cell' ? v.v.reduce((s, x) => s + bytes(x) + 104, 0) : v.k === 'struct' ? v.v.reduce((s, m) => s + [...m.values()].reduce((t, x) => t + bytes(x) + 104, 0), 0) + 176 : 32;
  const size = v => v.k === 'obj' ? '1x1' : `${v.r}x${v.c}`;
  if (nout){ const o = structArr(vars.length, 1, ['name', 'size', 'bytes', 'class']); vars.forEach(([k, v], i) => { o.v[i].set('name', str(k)); o.v[i].set('size', rowv([v.r || 1, v.c || 1])); o.v[i].set('bytes', num(bytes(v))); o.v[i].set('class', str(className(v))); }); return o; }
  if (!vars.length) return;
  const w = Math.max(4, ...vars.map(([k]) => k.length));
  let s = `  ${'Name'.padEnd(w)}      Size            Bytes  Class     Attributes\n\n`;
  for (const [k, v] of vars) s += `  ${k.padEnd(w)}      ${size(v).padEnd(14)}${String(bytes(v)).padStart(7)}  ${(className(v) + (v.k === 'num' && v.im ? '' : '')).padEnd(10)}${v.k === 'num' && v.im ? 'complex' : ''}\n`;
  ip.out(s + '\n');
};
B.clear = (a, nout, ip, sc) => {
  sc = sc || ip.base; const names = a.map(x => sv(x));
  if (!names.length || names.includes('all') || names.includes('-all') || names.includes('variables') || names.includes('-v')){ sc.vars.clear(); if (names.includes('all') || names.includes('-all')){ ip.globals.clear(); ip.persist.clear(); } return; }
  if (names.includes('functions') || names.includes('-f')){ ip.persist.clear(); return; }
  if (names.includes('global') || names.includes('-g')){ ip.globals.clear(); sc.glob.clear(); return; }
  for (const n of names){ if (n.includes('*')){ const re = new RegExp('^' + n.replace(/\*/g, '.*') + '$'); for (const k of [...sc.vars.keys()]) if (re.test(k)) sc.vars.delete(k); } else { sc.vars.delete(n); sc.glob.delete(n); } }
};
B.clearvars = B.clear;
B.clc = (a, n, ip) => { if (ip.hooks.clc) ip.hooks.clc(); };
B.home = B.clc;
B.format = (a, n, ip) => {
  if (!a.length){ ip.fmt = 'short'; ip.loose = false; return; }
  for (const x of a){
    const s = sv(x).toLowerCase();
    const map = {short: 'short', long: 'long', shortg: 'shortG', longg: 'longG', shorte: 'shortE', longe: 'longE', rat: 'rat', rational: 'rat', bank: 'bank', shorteng: 'shortE', longeng: 'longE', hex: 'long', '+': 'short'};
    if (s === 'compact') ip.loose = false; else if (s === 'loose') ip.loose = true; else if (map[s]) ip.fmt = map[s]; else fail(`Unknown format '${sv(x)}'.`);
  }
};
B.more = () => undefined; B.pkg = () => undefined; B.beep = () => undefined; B.diary = () => undefined; B.echo = () => undefined;
B.warning_off = () => undefined; B.dbstop = () => undefined; B.profile = () => undefined; B.addpath = () => undefined; B.rmpath = () => undefined; B.path = () => str('');
B.drawnow = (a, n, ip) => { if (ip.hooks.flush) ip.hooks.flush(); };
B.pause = (a, n, ip) => { if (ip.hooks.flush) ip.hooks.flush(); if (a.length && ip.hooks.sleep) ip.hooks.sleep(M.S(a[0])); };
B.input = (a, nout, ip, sc) => {
  const prompt = a.length ? sv(a[0]) : ''; if (!ip.hooks.input) fail('input() needs the interactive Lab window.');
  const ans = ip.hooks.input(prompt); if (ans == null) fail('Input was cancelled.');
  if (a.length > 1 && /^s$/i.test(sv(a[1]))) return str(ans);
  if (!ans.trim()) return T(0, 0);
  return evalIn(ip, sc || ip.base, ans, 1)[0];
};
B.keyboard = () => undefined;
B.inputdlg = (a, nout, ip) => { const ans = ip.hooks.input ? ip.hooks.input(a.length ? (a[0].k === 'cell' ? sv(a[0].v[0]) : sv(a[0])) : '') : null; return ans == null ? mkcell(0, 0, []) : mkcell(1, 1, [str(ans)]); };
B.msgbox = (a, n, ip) => { ip.out(strs(a[0]).join('\n') + '\n'); };
const now0 = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
B.tic = (a, nout, ip) => { const t = now0(); ip.state.tic = t; if (nout) return T(1, 1, Float64Array.of(Math.round(t * 1e6)), null, 'uint64'); };
B.toc = (a, nout, ip) => { const t0 = a.length ? a[0].re[0] / 1e6 : ip.state.tic; if (t0 == null) fail('You must call tic before calling toc.'); const d = now0() - t0; if (nout) return num(d); ip.out(`Elapsed time is ${d.toFixed(6)} seconds.\n`); };
B.cputime = () => num(now0());
B.clock = () => { const d = new Date(); return rowv([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds() + d.getMilliseconds() / 1000]); };
B.now = () => num(Date.now() / 86400000 + 719529 - new Date().getTimezoneOffset() / 1440);
B.etime = a => { const p = arr(a[0]), q = arr(a[1]); const t = v => new Date(v[0], v[1] - 1, v[2], v[3], v[4], 0).getTime() / 1000 + v[5]; return num(t(q) - t(p)); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
B.date = () => { const d = new Date(); return str(`${String(d.getDate()).padStart(2, '0')}-${MON[d.getMonth()]}-${d.getFullYear()}`); };
B.datestr = a => { const d = a.length && !isStr(a[0]) ? new Date((M.S(a[0]) - 719529) * 86400000 + new Date().getTimezoneOffset() * 60000) : new Date(); const p = x => String(x).padStart(2, '0'); return str(`${p(d.getDate())}-${MON[d.getMonth()]}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`); };
B.weekday = a => { const d = new Date((M.S(a[0]) - 719529) * 86400000); return num(d.getUTCDay() + 1); };
B.datenum = a => { if (!a.length) return B.now([]); const v = a.length >= 3 ? a.map(x => M.S(x)) : arr(a[0]); while (v.length < 6) v.push(0); const t = Date.UTC(v[0], v[1] - 1, v[2], v[3], v[4], v[5]); return num(t / 86400000 + 719529); };
B.exit = B.quit = () => fail('exit is not available in the browser.');
B.fopen = (a, nout) => { const f = num(-1); return nout >= 2 ? [f, str('File I/O is not available in the browser; use the Lab editor files.')] : f; };
B.fclose = () => num(0);
B.save = B.load = (a) => fail('save/load are not available yet; copy values with mat2str or keep them in an editor file.');
B.ans = (a, n, ip, sc) => { const v = (sc || ip.base).vars.get('ans'); if (!v) fail("Unrecognized function or variable 'ans'."); return v; };
B.methods = a => mkcell(0, 1, []);
B.typecast = a => { const v = numArg(a[0]), cls = sv(a[1]); const src = {double: Float64Array, single: Float32Array, int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, int32: Int32Array, uint32: Uint32Array}; const S0 = src[v.cls], D0 = src[cls]; if (!S0 || !D0) fail('typecast supports 8, 16 and 32-bit integers, single and double.'); const buf = new S0(Array.from(v.re)).buffer; const out = new D0(buf); const o = v.r === 1 ? T(1, out.length, Float64Array.from(out), null, cls) : T(out.length, 1, Float64Array.from(out), null, cls); return o; };
B.rat = (a, nout) => { const x = M.S(a[0]); const [p, q] = ratApprox(x, a[1] ? M.S(a[1]) : undefined); if (nout >= 2) return [num(p), num(q)]; return str(q === 1 ? String(p) : `${p}/${q}`); };
B.rats = a => { const v = numArg(a[0]); return str(Array.from(v.re, x => { const [p, q] = ratApprox(x); return (q === 1 ? String(p) : `${p}/${q}`).padStart(10); }).join('  ')); };
B.help = (a, n, ip) => {
  const name = a.length ? sv(a[0]) : '';
  if (!name){ ip.out('JScalc Lab speaks the MATLAB language. Type an expression, e.g.  A = magic(4), inv(A), plot(sin(0:0.1:6)).\nUse "help NAME" for a function, "lookfor WORD" to search names.\n'); return; }
  const uf = ip.funcs.get(name);
  if (uf){ ip.out(`  ${name} is a function you defined (${uf.params.length} inputs, ${uf.outs.length} outputs).\n`); return; }
  const h = M.HELP && M.HELP[name];
  if (h){ ip.out(`  ${name}  ${h}\n`); return; }
  if (B[name]){ ip.out(`  ${name} is a built-in function.\n`); return; }
  ip.out(`  ${name} not found.\n`);
};
B.doc = B.help;
B.lookfor = (a, n, ip) => { const w = sv(a[0]).toLowerCase(); const names = Object.keys(B).filter(k => k.toLowerCase().includes(w) || (M.HELP && M.HELP[k] && M.HELP[k].toLowerCase().includes(w))).sort(); ip.out(names.length ? names.map(k => `  ${k}${M.HELP && M.HELP[k] ? ' - ' + M.HELP[k] : ''}`).join('\n') + '\n' : `  No functions match '${w}'.\n`); };
/* ---------- string arrays ("text") ----------
   {k:'obj', cls:'string', r, c, v: [text | null for <missing>]}. Builtins given strings get char / cellstr
   and their text answers come back as strings, as MATLAB does. */
const isS = v => !!v && v.k === 'obj' && v.cls === 'string';
const mkS = (r, c, v) => ({k: 'obj', cls: 'string', r, c, v});
const S1 = t => mkS(1, 1, [t]);
M.isString = isS; M.mkString = mkS;
function textOf(v){ // any value -> list of texts (for + and comparisons)
  if (isS(v)) return {r: v.r, c: v.c, v: v.v};
  if (isStr(v)) return {r: 1, c: 1, v: [v.r <= 1 ? sv(v) : charRows(v).join('')]};
  if (v.k === 'cell') return {r: v.r, c: v.c, v: v.v.map(x => sv(x))};
  if (isN(v)) return {r: v.r, c: v.c, v: Array.from(v.re, x => v.cls === 'logical' ? (x ? 'true' : 'false') : numText(x))};
  fail(`Unable to convert '${className(v)}' to string.`);
}
const numText = x => x !== x ? 'NaN' : !isFinite(x) ? (x > 0 ? 'Inf' : '-Inf') : Number.isInteger(x) && Math.abs(x) < 1e15 ? String(x) : (+x.toPrecision(5)).toString().replace(/e\+?(-?)(\d)$/, 'e$10$2');
function toStringArr(v){ const t = textOf(v); return mkS(t.r, t.c, t.v.slice()); }
function bcast(a, b, f){
  const r = a.r === 1 ? b.r : a.r, c = a.c === 1 ? b.c : a.c;
  if ((a.r !== 1 && b.r !== 1 && a.r !== b.r) || (a.c !== 1 && b.c !== 1 && a.c !== b.c)) fail(`Arrays have incompatible sizes for this operation (${a.r}×${a.c} and ${b.r}×${b.c}).`);
  const o = [];
  for (let j = 0; j < c; j++) for (let i = 0; i < r; i++) o.push(f(a.v[(a.r === 1 ? 0 : i) + (a.c === 1 ? 0 : j) * a.r], b.v[(b.r === 1 ? 0 : i) + (b.c === 1 ? 0 : j) * b.r]));
  return {r, c, o};
}
const quoteS = t => t == null ? '<missing>' : `"${t}"`;
OBJ.string = {
  bin(op, a, b){
    const A = textOf(a), Bv = textOf(b);
    if (op === '+'){ const {r, c, o} = bcast(A, Bv, (x, y) => x == null || y == null ? null : x + y); return mkS(r, c, o); }
    const cmp = {'==': (x, y) => x === y, '~=': (x, y) => x !== y, '<': (x, y) => x < y, '>': (x, y) => x > y, '<=': (x, y) => x <= y, '>=': (x, y) => x >= y}[op];
    if (!cmp) fail(`Operator '${op}' is not supported for operands of type 'string'.`);
    const {r, c, o} = bcast(A, Bv, (x, y) => x == null || y == null ? (op === '~=' ? 1 : 0) : cmp(x, y) ? 1 : 0);
    return T(r, c, Float64Array.from(o), null, 'logical');
  },
  un(op, v){ if (op === "'" || op === ".'"){ const o = []; for (let i = 0; i < v.r; i++) for (let j = 0; j < v.c; j++) o.push(v.v[i + j * v.r]); return mkS(v.c, v.r, o); } fail(`Operator '${op}' is not supported for operands of type 'string'.`); },
  disp(name, v){
    if (v.r * v.c === 1) return name == null ? `${v.v[0] == null ? '<missing>' : v.v[0]}\n` : `${name} = ${quoteS(v.v[0])}\n`;
    const head = name == null ? '' : `${name} = \n`;
    if (!v.r * v.c) return head + `  ${v.r}×${v.c} empty string array\n`;
    const cells = v.v.map(quoteS), w = []; for (let j = 0; j < v.c; j++){ let m = 0; for (let i = 0; i < v.r; i++) m = Math.max(m, cells[i + j * v.r].length); w.push(m); }
    let s = head + `  ${v.r}×${v.c} string array\n`;
    for (let i = 0; i < v.r; i++){ let l = ''; for (let j = 0; j < v.c; j++) l += '    ' + cells[i + j * v.r].padEnd(w[j]); s += l.replace(/\s+$/, '') + '\n'; }
    return s;
  },
  short: v => v.r * v.c === 1 ? quoteS(v.v[0]) : `${v.r}×${v.c} string`,
  size: v => [v.r, v.c],
  truth(v){ fail('Conversion to logical from string is not possible.'); },
  eq: (a, b) => a.r === b.r && a.c === b.c && a.v.every((x, k) => x === b.v[k]),
  index(v, args){
    const idx = T(v.r, v.c, Float64Array.from(v.v.map((_, k) => k + 1)));
    const pick = index(idx, args);
    return mkS(pick.r, pick.c, Array.from(pick.re, k => v.v[k - 1]));
  },
  assign(v, args, rhs){
    const base = isS(v) ? v : mkS(0, 0, []);
    const idx = T(base.r, base.c, Float64Array.from(base.v.map((_, k) => k + 1)));
    const R = textOf(rhs); if (R.r * R.c === 0 && !isS(rhs)){ // delete
      const keep = M.assignIndex(idx, args, T(0, 0)); return mkS(keep.r, keep.c, Array.from(keep.re, k => base.v[k - 1]));
    }
    const store = base.v.slice(), extra = R.v.map((t, k) => { store.push(t); return store.length; });
    const pos = M.assignIndex(idx, args, extra.length === 1 ? num(extra[0]) : T(R.r, R.c, Float64Array.from(extra)));
    return mkS(pos.r, pos.c, Array.from(pos.re, k => k ? store[k - 1] : ''));
  },
  cat(vals, horiz){
    const parts = vals.filter(x => !(isN(x) && N(x) === 0 && !isStr(x))).map(toStringArr);
    if (!parts.length) return mkS(0, 0, []);
    if (horiz){ const r = parts[0].r; if (parts.some(p => p.r !== r)) fail('Dimensions of arrays being concatenated are not consistent.'); return mkS(r, parts.reduce((s, p) => s + p.c, 0), [].concat(...parts.map(p => p.v))); }
    const c = parts[0].c; if (parts.some(p => p.c !== c)) fail('Dimensions of arrays being concatenated are not consistent.');
    const r = parts.reduce((s, p) => s + p.r, 0), o = [];
    for (let j = 0; j < c; j++) for (const p of parts) for (let i = 0; i < p.r; i++) o.push(p.v[i + j * p.r]);
    return mkS(r, c, o);
  },
  toNum: v => T(v.r, v.c, Float64Array.from(v.v.map(t => { const x = t == null ? NaN : +t.trim().replace(/^([+-]?)inf$/i, '$1Infinity'); return t != null && t.trim() !== '' && x === x ? x : NaN; }))),
  fns: null
};
// brace indexing a string array gives a character vector
OBJ.string.brace = (v, args) => { const p = OBJ.string.index(v, args); return p.v.map(t => str(t == null ? '' : t)); };
const KEEP_CHAR = new Set('class char num2str mat2str int2str func2str datestr evalc blanks dec2bin dec2hex dec2base lastwarn version pwd getenv inputname disp display fprintf fieldnames typecast'.split(' '));
const SFN = {
  string: a => toStringArr(a[0]),
  class: a => isS(a[0]) ? str('string') : B.class(a), isa: a => isS(a[0]) ? bool(/^string$/i.test(textOf(a[1]).v[0])) : B.isa(a.map(toChar)),
  char: a => { const v = a[0]; if (v.r * v.c === 1) return str(v.v[0] == null ? '' : v.v[0]); return charMat(v.v.map(t => t || '')); },
  cellstr: a => mkcell(a[0].r, a[0].c, a[0].v.map(t => str(t || ''))),
  double: a => OBJ.string.toNum(a[0]), str2double: a => OBJ.string.toNum(a[0]),
  numel: a => num(a[0].r * a[0].c), length: a => num(a[0].r * a[0].c ? Math.max(a[0].r, a[0].c) : 0), isempty: a => bool(a[0].r * a[0].c === 0),
  ndims: () => num(2), isscalar: a => bool(a[0].r * a[0].c === 1), isvector: a => bool((a[0].r === 1 || a[0].c === 1) && a[0].r * a[0].c >= 1),
  isrow: a => bool(a[0].r === 1), iscolumn: a => bool(a[0].c === 1),
  isstring: a => bool(isS(a[0])), ischar: () => bool(false), iscellstr: () => bool(false), isStringScalar: a => bool(isS(a[0]) && a[0].r * a[0].c === 1),
  istext: () => bool(true), isnumeric: () => bool(false), iscell: () => bool(false),
  strlength: a => T(a[0].r, a[0].c, Float64Array.from(a[0].v.map(t => t == null ? NaN : t.length))),
  ismissing: a => T(a[0].r, a[0].c, Float64Array.from(a[0].v.map(t => t == null ? 1 : 0)), null, 'logical'),
  strings: null,
  isequal: a => bool(a.every(x => isS(x) || isStr(x)) && a.slice(1).every(x => { const p = textOf(a[0]), q = textOf(x); return p.r === q.r && p.c === q.c && p.v.every((t, k) => t === q.v[k]); })),
  join: a => { const v = toStringArr(a[0]), d = a.length > 1 ? textOf(a[1]).v[0] : ' '; if (v.r === 1 || v.c === 1) return S1(v.v.join(d)); const o = []; for (let i = 0; i < v.r; i++){ const row = []; for (let j = 0; j < v.c; j++) row.push(v.v[i + j * v.r]); o.push(row.join(d)); } return mkS(v.r, 1, o); },
  horzcat: a => OBJ.string.cat(a, true), vertcat: a => OBJ.string.cat(a, false),
  plus: a => OBJ.string.bin('+', a[0], a[1]), eq: a => OBJ.string.bin('==', a[0], a[1]), ne: a => OBJ.string.bin('~=', a[0], a[1]),
  size: (a, nout) => B.size([T(a[0].r, a[0].c)].concat(a.slice(1)), nout),
  disp: (a, n, ip) => { ip.out(OBJ.string.disp(null, a[0])); },
  sort: (a, nout) => { const v = toStringArr(a[0]); const desc = a.slice(1).some(x => (isStr(x) || isS(x)) && /^descend$/i.test(textOf(x).v[0])); const k = v.v.map((t, i) => i).sort((p, q) => (v.v[p] < v.v[q] ? -1 : v.v[p] > v.v[q] ? 1 : p - q) * (desc ? -1 : 1)); const o = mkS(v.r, v.c, k.map(i => v.v[i])); return nout >= 2 ? [o, T(v.r, v.c, Float64Array.from(k.map(i => i + 1)))] : o; },
  unique: a => { const v = toStringArr(a[0]); const u = [...new Set(v.v)].sort(); return v.r === 1 ? mkS(1, u.length, u) : mkS(u.length, 1, u); },
  reverse: a => mkS(a[0].r, a[0].c, a[0].v.map(t => t == null ? t : [...t].reverse().join(''))),
  newline: () => S1('\n'),
  convertStringsToChars: a => a[0].r * a[0].c === 1 ? str(a[0].v[0] || '') : mkcell(a[0].r, a[0].c, a[0].v.map(t => str(t || ''))),
  convertCharsToStrings: a => a[0]
};
B.strings = a => { const s = a.length ? (a.length === 1 && N(a[0]) > 1 ? Array.from(a[0].re) : a.map(x => numArg(x).re[0])) : [0, 0]; const r = s[0], c = s.length > 1 ? s[1] : s[0]; return mkS(r, c, Array.from({length: r * c}, () => '')); };
B.isstring = a => bool(isS(a[0])); B.isStringScalar = a => bool(isS(a[0]) && a[0].r * a[0].c === 1);
const string0 = B.string;
B.string = a => { if (!a.length) return mkS(1, 1, ['']); const v = a[0]; if (isS(v)) return v; if (isStr(v)) return v.r <= 1 ? S1(sv(v)) : mkS(v.r, 1, charRows(v)); if (v.k === 'cell') return mkS(v.r, v.c, v.v.map(x => sv(x))); if (isN(v)) return toStringArr(v); return string0(a); };
B.convertCharsToStrings = a => isStr(a[0]) ? B.string(a) : a[0];
B.convertStringsToChars = a => a[0];
// generic: builtins see char / cellstr; text answers come back as strings
const toChar = x => isS(x) ? (x.r * x.c === 1 ? str(x.v[0] == null ? '' : x.v[0]) : mkcell(x.r, x.c, x.v.map(t => str(t == null ? '' : t)))) : x;
const backS = (name, r) => {
  if (KEEP_CHAR.has(name) || r == null) return r;
  if (isStr(r) && r.r <= 1) return S1(sv(r));
  if (r.k === 'cell' && r.v.length && r.v.every(x => isStr(x) && x.r <= 1)) return mkS(r.r, r.c, r.v.map(x => sv(x)));
  return r;
};
OBJ.string.fns = new Proxy(SFN, {get(t, name){
  if (typeof name !== 'string') return undefined;
  if (t[name]) return t[name];
  if (!B[name]) return undefined;
  return (args, nout, ip, sc) => {
    const uf = ip.funcs.get(name); if (uf) return ip.callUser(uf, args, nout);
    M.cur = ip; ip.state.lastName = name;
    const r = B[name](args.map(toChar), nout, ip, sc);
    return Array.isArray(r) ? r.map(x => backS(name, x)) : backS(name, r);
  };
}});
M.HELP = {
  zeros: 'array of zeros: zeros(n), zeros(m,n)', ones: 'array of ones', eye: 'identity matrix', rand: 'uniform random numbers in (0,1)', randn: 'normal random numbers', randi: 'random integers', linspace: 'evenly spaced vector', magic: 'magic square',
  inv: 'matrix inverse', det: 'determinant', eig: 'eigenvalues and eigenvectors: [V,D] = eig(A)', svd: 'singular value decomposition', lu: 'LU factorisation', qr: 'QR factorisation', chol: 'Cholesky factorisation', rank: 'matrix rank', null: 'null space', pinv: 'pseudo-inverse', norm: 'vector and matrix norms', expm: 'matrix exponential', rref: 'reduced row echelon form',
  roots: 'polynomial roots', poly: 'polynomial from roots', polyfit: 'polynomial curve fit', polyval: 'evaluate a polynomial', conv: 'convolution / polynomial product', deconv: 'polynomial division', residue: 'partial fractions',
  interp1: '1-D interpolation (linear, spline, pchip, nearest)', spline: 'cubic spline', integral: 'numerical integral of a function', trapz: 'trapezoid rule', fzero: 'root of a function of one variable', fminsearch: 'minimum of a function (Nelder-Mead)', fminbnd: 'minimum on an interval', fsolve: 'solve a system of nonlinear equations', ode45: 'solve ODEs (Runge-Kutta 4/5)', ode23: 'solve ODEs (Runge-Kutta 2/3)',
  fft: 'fast Fourier transform', ifft: 'inverse FFT', filter: 'digital filter', sum: 'sum of elements', prod: 'product', mean: 'average', median: 'median', std: 'standard deviation', var: 'variance', max: 'largest element', min: 'smallest element', sort: 'sort', find: 'indices of nonzero elements', unique: 'unique values', cumsum: 'cumulative sum',
  sprintf: 'format data into text', fprintf: 'print formatted text', disp: 'display a value', num2str: 'number to text', str2num: 'text to number', strsplit: 'split text', strjoin: 'join text', regexp: 'regular expressions', strrep: 'replace text',
  cellfun: 'apply a function to each cell', arrayfun: 'apply a function to each element', struct: 'create a structure', fieldnames: 'structure field names',
  plot: 'line plot: plot(x,y,\'r--o\')', plot3: '3-D line plot', surf: 'surface plot', mesh: 'mesh plot', contour: 'contour plot', bar: 'bar chart', histogram: 'histogram', scatter: 'scatter plot', subplot: 'grid of axes', title: 'axes title', xlabel: 'x-axis label', legend: 'legend', hold: 'keep plots', grid: 'grid lines', axis: 'axis limits', fplot: 'plot a function',
  dsolve: 'solve differential equations: syms y(t); dsolve(diff(y,t) == -2*y, y(0) == 1)', syms: 'create symbolic variables', diff: 'derivative (symbolic) or differences (numeric)', int: 'symbolic integral', solve: 'solve equations symbolically', simplify: 'simplify an expression', expand: 'expand an expression', factor: 'factor (symbolic) or prime factors', subs: 'substitute', limit: 'limit', taylor: 'Taylor series',
  tf: 'transfer function: tf(num,den) or s = tf(\'s\')', step: 'step response', impulse: 'impulse response', bode: 'Bode plot', margin: 'gain and phase margins', feedback: 'feedback connection', pole: 'poles', zero: 'zeros', rlocus: 'root locus', nyquist: 'Nyquist plot', lsim: 'response to an input signal',
  tic: 'start a stopwatch', toc: 'read the stopwatch', who: 'list variables', whos: 'list variables with sizes', clear: 'remove variables', format: 'display format: format long, format short g', eval: 'run text as code', error: 'raise an error', try: 'try ... catch ... end',
};
});
