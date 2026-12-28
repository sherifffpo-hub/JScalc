/* Arduino Uno runtime for sketches compiled by ino-cc.js. It keeps virtual time in microseconds, the 20 pins,
   Serial, and the libraries (LCD, OLED, servo, NeoPixel, DHT, keypad, EEPROM). The parts of the circuit answer
   through hooks: what a pin reads, the echo of an ultrasonic sensor, the DHT values, tones. */
(function(root, factory){
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else { root.EC = root.EC || {}; root.EC.inoRT = M; }
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
const SLICE = 4000;           // loop steps between checks; one step is counted as 1 µs
const PWM = new Set([3, 5, 6, 9, 10, 11]);
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* 5×7 font in 6×8 cells, ASCII 32..126, one byte per column, top row in the lowest bit */
const FONT = [
0x00,0x00,0x00,0x00,0x00, 0x00,0x00,0x5F,0x00,0x00, 0x00,0x07,0x00,0x07,0x00, 0x14,0x7F,0x14,0x7F,0x14, 0x24,0x2A,0x7F,0x2A,0x12,
0x23,0x13,0x08,0x64,0x62, 0x36,0x49,0x56,0x20,0x50, 0x00,0x08,0x07,0x03,0x00, 0x00,0x1C,0x22,0x41,0x00, 0x00,0x41,0x22,0x1C,0x00,
0x2A,0x1C,0x7F,0x1C,0x2A, 0x08,0x08,0x3E,0x08,0x08, 0x00,0x80,0x70,0x30,0x00, 0x08,0x08,0x08,0x08,0x08, 0x00,0x00,0x60,0x60,0x00,
0x20,0x10,0x08,0x04,0x02, 0x3E,0x51,0x49,0x45,0x3E, 0x00,0x42,0x7F,0x40,0x00, 0x72,0x49,0x49,0x49,0x46, 0x21,0x41,0x49,0x4D,0x33,
0x18,0x14,0x12,0x7F,0x10, 0x27,0x45,0x45,0x45,0x39, 0x3C,0x4A,0x49,0x49,0x31, 0x41,0x21,0x11,0x09,0x07, 0x36,0x49,0x49,0x49,0x36,
0x46,0x49,0x49,0x29,0x1E, 0x00,0x00,0x14,0x00,0x00, 0x00,0x40,0x34,0x00,0x00, 0x00,0x08,0x14,0x22,0x41, 0x14,0x14,0x14,0x14,0x14,
0x00,0x41,0x22,0x14,0x08, 0x02,0x01,0x59,0x09,0x06, 0x3E,0x41,0x5D,0x59,0x4E, 0x7C,0x12,0x11,0x12,0x7C, 0x7F,0x49,0x49,0x49,0x36,
0x3E,0x41,0x41,0x41,0x22, 0x7F,0x41,0x41,0x41,0x3E, 0x7F,0x49,0x49,0x49,0x41, 0x7F,0x09,0x09,0x09,0x01, 0x3E,0x41,0x41,0x51,0x73,
0x7F,0x08,0x08,0x08,0x7F, 0x00,0x41,0x7F,0x41,0x00, 0x20,0x40,0x41,0x3F,0x01, 0x7F,0x08,0x14,0x22,0x41, 0x7F,0x40,0x40,0x40,0x40,
0x7F,0x02,0x1C,0x02,0x7F, 0x7F,0x04,0x08,0x10,0x7F, 0x3E,0x41,0x41,0x41,0x3E, 0x7F,0x09,0x09,0x09,0x06, 0x3E,0x41,0x51,0x21,0x5E,
0x7F,0x09,0x19,0x29,0x46, 0x26,0x49,0x49,0x49,0x32, 0x03,0x01,0x7F,0x01,0x03, 0x3F,0x40,0x40,0x40,0x3F, 0x1F,0x20,0x40,0x20,0x1F,
0x3F,0x40,0x38,0x40,0x3F, 0x63,0x14,0x08,0x14,0x63, 0x03,0x04,0x78,0x04,0x03, 0x61,0x59,0x49,0x4D,0x43, 0x00,0x7F,0x41,0x41,0x41,
0x02,0x04,0x08,0x10,0x20, 0x00,0x41,0x41,0x41,0x7F, 0x04,0x02,0x01,0x02,0x04, 0x40,0x40,0x40,0x40,0x40, 0x00,0x03,0x07,0x08,0x00,
0x20,0x54,0x54,0x78,0x40, 0x7F,0x28,0x44,0x44,0x38, 0x38,0x44,0x44,0x44,0x28, 0x38,0x44,0x44,0x28,0x7F, 0x38,0x54,0x54,0x54,0x18,
0x00,0x08,0x7E,0x09,0x02, 0x18,0xA4,0xA4,0x9C,0x78, 0x7F,0x08,0x04,0x04,0x78, 0x00,0x44,0x7D,0x40,0x00, 0x20,0x40,0x40,0x3D,0x00,
0x7F,0x10,0x28,0x44,0x00, 0x00,0x41,0x7F,0x40,0x00, 0x7C,0x04,0x78,0x04,0x78, 0x7C,0x08,0x04,0x04,0x78, 0x38,0x44,0x44,0x44,0x38,
0xFC,0x18,0x24,0x24,0x18, 0x18,0x24,0x24,0x18,0xFC, 0x7C,0x08,0x04,0x04,0x08, 0x48,0x54,0x54,0x54,0x24, 0x04,0x04,0x3F,0x44,0x24,
0x3C,0x40,0x40,0x20,0x7C, 0x1C,0x20,0x40,0x20,0x1C, 0x3C,0x40,0x30,0x40,0x3C, 0x44,0x28,0x10,0x28,0x44, 0x4C,0x90,0x90,0x90,0x7C,
0x44,0x64,0x54,0x4C,0x44, 0x00,0x08,0x36,0x41,0x00, 0x00,0x00,0x77,0x00,0x00, 0x00,0x41,0x36,0x08,0x00, 0x02,0x01,0x02,0x04,0x02];
const BLOCK = [0x7F, 0x7F, 0x7F, 0x7F, 0x7F];
function glyph(c){
  if (c === 0xDF || c === 176) return [0x00, 0x06, 0x09, 0x09, 0x06];            // degree sign (LCD code 223)
  if (c >= 32 && c <= 126){ const i = (c - 32) * 5; return FONT.slice(i, i + 5); }
  return BLOCK;
}

/* ---------- number formatting like Arduino's Print ---------- */
function ff(v, d){
  if (d === undefined) d = 2;
  if (isNaN(v)) return 'nan';
  if (!isFinite(v)) return 'inf';
  if (v > 4294967040 || v < -4294967040) return 'ovf';
  let s = '';
  if (v < 0){ s = '-'; v = -v; }
  v += 0.5 / Math.pow(10, d);
  const ip = Math.floor(v); let rem = v - ip;
  s += String(ip);
  if (d > 0){ s += '.'; for (let i = 0; i < d; i++){ rem *= 10; const k = Math.floor(rem); s += k; rem -= k; } }
  return s;
}
function fmtI(v, base){
  v = +v || 0;
  if (!base || base === 10) return String(Math.trunc(v));
  if (v < 0) v = v >>> 0;
  return Math.trunc(v).toString(base).toUpperCase();
}
function fmt(v, tag, arg){
  switch (tag){
    case 'i': return fmtI(v, arg);
    case 'f': return ff(v, arg);
    case 'c': return arg !== undefined ? fmtI(v, arg) : String.fromCharCode(v & 255);
    case 's': case 'a': return cs(v);
    case 'w': return String.fromCharCode(v & 255);
    default: return String(v);
  }
}
/* ---------- text helpers for char arrays ---------- */
function cs(x){
  if (typeof x === 'string') return x;
  if (x === null || x === undefined) return '';
  if (x instanceof Ptr) return typeof x.a === 'string' ? x.a.slice(x.i) : cz(x.a, x.i);
  if (x.length === undefined) return String(x);
  return cz(x, 0);
}
function cz(a, i){ let s = ''; for (const n = a.length; i < n && a[i]; i++) s += String.fromCharCode(a[i] & 255); return s; }
function ci(x, i){
  if (x instanceof Ptr){ i += x.i; x = x.a; }
  if (typeof x === 'string') return i < x.length ? (x.charCodeAt(i) << 24 >> 24) : 0;
  return x[i] || 0;
}
function sci(x, i, v){
  if (x instanceof Ptr){ i += x.i; x = x.a; }
  if (x === null || x === undefined) throw new Error('a null pointer was used');
  if (typeof x === 'string') throw new Error('writing into a text in quotes: copy it to a char array first');
  x[i] = v; return v;
}
function putStr(dst, s, max){
  let o = 0; if (dst instanceof Ptr){ o = dst.i; dst = dst.a; }
  if (dst === null || typeof dst === 'string') sci(dst, 0, 0);
  const n = Math.min(s.length, dst.length - 1 - o, max === undefined ? Infinity : max - 1);
  for (let i = 0; i < n; i++) dst[o + i] = s.charCodeAt(i);
  if (n >= 0 && o + n < dst.length) dst[o + n] = 0;
  return s.length;
}
/* ---------- pointers ---------- */
// a pointer is an array and an index into it; for &object.field the "array" is the object and the index is the field's name.
// a pointer to an object is the object itself: objects that sit in an array know it ($a) and their place in it ($i)
class Ptr {
  constructor(a, i){ this.a = a; this.i = i; }
  get v(){ return typeof this.a === 'string' ? ci(this.a, this.i) : this.a[this.i]; }
  set v(x){ if (typeof this.a === 'string') sci(this.a, this.i, x); else this.a[this.i] = x; }
}
const ptr = (a, i) => new Ptr(a, i);
const tp = x => x === null || x instanceof Ptr || typeof x === 'object' && x.length === undefined ? x : new Ptr(x, 0);
const padd = (p, n) => { if (p === null) throw new Error('arithmetic on a null pointer'); if (p instanceof Ptr) return new Ptr(p.a, typeof p.i === 'string' ? (n ? NaN : p.i) : p.i + n); return new Ptr(p, n); };
const endOf = a => a.$end || (a.$end = {$a: a, $i: a.length});
const a0 = a => a.length ? a[0] : endOf(a);
const el = (a, i) => a[i] || endOf(a);
function at(p, n){ if (n === 0) return p; if (p === null) throw new Error('a null pointer was used'); if (!p.$a) throw new Error('a pointer to a single object cannot step to another one'); const q = p.$a[p.$i + n]; if (q) return q; if (p.$i + n === p.$a.length) return endOf(p.$a); throw new Error('a pointer went outside its array'); }
const baseIdx = p => p instanceof Ptr ? [p.a, p.i] : p && p.$a ? [p.$a, p.$i] : [p, 0];
function pcmp(p, q){ // 0 when both point to the same place
  if (p === q) return 0; if (p === null) return -1; if (q === null) return 1;
  const [a, i] = baseIdx(p), [b, j] = baseIdx(q); if (a === b) return i === j ? 0 : i < j ? -1 : 1;
  if (a && b && a.$src && b.$src) return pcmp(a.$src, b.$src);
  return pid(p) - pid(q);
}
function pdiff(p, q){ const [a, i] = baseIdx(p), [b, j] = baseIdx(q); if (a !== b) throw new Error('subtracting pointers into different arrays'); return i - j; }
const IDS = new WeakMap(), BYID = new Map(); let nextId = 0x100;
function pid(p){ if (p === null || p === undefined) return 0; const [a, i] = baseIdx(p); if (typeof a !== 'object' && typeof a !== 'function') return 0x40 + (typeof i === 'number' ? i : 0); if (!IDS.has(a)){ IDS.set(a, nextId); nextId += Math.max(2, ((a.byteLength || (a.length || 1) * 2) + 1) & ~1); } const id = (IDS.get(a) + (typeof i === 'number' ? i * (a.BYTES_PER_ELEMENT ? Math.min(4, a.BYTES_PER_ELEMENT) : 2) : 0)) & 65535; BYID.set(id, p); return id; }
/* ---------- how values lie in memory (EEPROM.put, memcpy, casts to byte*) ---------- */
const TS1 = {bool: 1, char: 1, schar: 1, uchar: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4, ptr: 2, str: 6, String: 6};
const kindOf = a => a.$kind || (a instanceof Int8Array ? 'char' : a instanceof Uint8Array ? 'uchar' : a instanceof Int16Array ? 'int' : a instanceof Uint16Array ? 'uint' : a instanceof Int32Array ? 'long' : a instanceof Uint32Array ? 'ulong' : a instanceof Float64Array ? 'float' : typeof a === 'string' ? 'char' : 'ptr');
const laySize = L => typeof L === 'string' ? TS1[L] : L.n !== undefined ? L.n * laySize(L.of) : L.size || (L.size = Math.max(1, L.s.reduce((x, f) => x + laySize(f[1]), 0)));
function ser(L, v, D, o){ // value -> bytes in the DataView D at o
  if (typeof L === 'string') switch (L){
    case 'int': case 'uint': D.setUint16(o, v & 65535, true); return; case 'long': case 'ulong': D.setUint32(o, v >>> 0, true); return; case 'float': D.setFloat32(o, v, true); return;
    case 'ptr': D.setUint16(o, pid(v), true); return; case 'str': case 'String': throw new Error('a String has no fixed bytes: use a char array'); default: D.setUint8(o, v & 255); return;
  }
  if (L.n !== undefined){ const flat = a => Array.isArray(a) && L.d && L.d.length > 1 ? a.flatMap(x => Array.isArray(x) || ArrayBuffer.isView(x) ? [...x] : [x]) : a, a = L.d && L.d.length > 2 ? v.flat(9) : flat(v), k = laySize(L.of); for (let i = 0; i < L.n; i++) ser(L.of, a[i], D, o + i * k); return; }
  for (const [f, l] of L.s){ ser(l, v[f], D, o); o += laySize(l); }
}
function des(L, D, o, old){ // bytes -> value; arrays and structs are filled in place
  if (typeof L === 'string') switch (L){
    case 'bool': return D.getUint8(o) ? 1 : 0; case 'char': case 'schar': return D.getInt8(o); case 'uchar': return D.getUint8(o); case 'int': return D.getInt16(o, true); case 'uint': return D.getUint16(o, true);
    case 'long': return D.getInt32(o, true); case 'ulong': return D.getUint32(o, true); case 'float': return D.getFloat32(o, true); case 'ptr': { const id = D.getUint16(o, true); return id ? BYID.get(id) || null : null; } default: throw new Error('a String has no fixed bytes: use a char array');
  }
  if (L.n !== undefined){ const k = laySize(L.of); let c = 0; const fill = (a, d) => { for (let i = 0; i < a.length; i++){ if (d < (L.d ? L.d.length : 1) - 1) fill(a[i], d + 1); else { const x = des(L.of, D, o + c++ * k, a[i]); if (typeof L.of === 'string') a[i] = x; } } }; fill(old, 0); return old; }
  for (const [f, l] of L.s){ const x = des(l, D, o, old[f]); if (typeof l === 'string') old[f] = x; o += laySize(l); }
  return old;
}
// the bytes behind a pointer: rd(k) and wr(k, value)
function bytesOf(p){
  if (p === null || p === undefined) throw new Error('a null pointer was used');
  if (p.$raw) p = rawAs(p, 'uchar');
  if (p instanceof Ptr && p.a.$raw) p = rawAs(p.a, 'uchar');
  if (p.length !== undefined) p = new Ptr(p, 0);
  let L, get, set;
  if (p instanceof Ptr){
    if (typeof p.i === 'string'){ const f = p.a.$lay.s.find(x => x[0] === p.i); L = f ? f[1] : 'ptr'; get = k => k ? 0 : p.a[p.i]; set = (k, v) => { if (!k) p.a[p.i] = v; }; }
    else { L = kindOf(p.a); if (typeof p.a === 'string'){ get = k => ci(p.a, p.i + k); set = () => sci(p.a, 0, 0); } else { get = k => p.a[p.i + k] || 0; set = (k, v) => { p.a[p.i + k] = v; }; } }
  } else { L = p.$lay; get = k => at(p, k); set = () => {}; }
  const n = laySize(L), D = new DataView(new ArrayBuffer(n));
  return {rd(k){ const e = Math.floor(k / n); ser(L, get(e), D, 0); return D.getUint8(k - e * n); }, wr(k, v){ const e = Math.floor(k / n); ser(L, get(e), D, 0); D.setUint8(k - e * n, v & 255); const x = des(L, D, 0, get(e)); if (typeof L === 'string') set(e, x); }};
}
function rawAs(r, kind){ if (!r.typed){ const n = Math.max(1, Math.floor(r.$raw / TS1[kind])); r.typed = new Ptr(arr(kind, [n], null, null), 0); } return r.typed; }
const PLAIN = {schar: 'char', bool: 'uchar', str: 'ptr'};
// (type*)p: the same memory seen as another type of number
function pcast(p, kind){
  if (p === null) return null;
  const r = p.$raw ? p : p instanceof Ptr && p.a.$raw ? p.a : null; if (r) return rawAs(r, kind);
  p = tp(p); const k = x => PLAIN[x] || x;
  if (p instanceof Ptr && typeof p.i === 'number' && k(kindOf(p.a)) === k(kind)) return p;
  const B = bytesOf(p), n = TS1[kind], D = new DataView(new ArrayBuffer(4));
  const a = new Proxy({}, {
    get(_, q){ if (q === '$kind') return kind; if (q === 'length') return 1e9; if (q === '$src') return p; const i = +q; if (typeof q === 'symbol' || isNaN(i)) return undefined; for (let j = 0; j < n; j++) D.setUint8(j, B.rd(i * n + j)); return des(kind, D, 0); },
    set(_, q, v){ const i = +q; ser(kind, v, D, 0); for (let j = 0; j < n; j++) B.wr(i * n + j, D.getUint8(j)); return true; }
  });
  return new Ptr(a, 0);
}
// (Struct*)p, also for memory from malloc()
function pcs(p, K, size){ if (p === null) return null; const r = p.$raw ? p : null; if (r){ if (!r.typed) r.typed = arr('obj', [Math.max(1, Math.floor(r.$raw / size))], null, () => new K()); return a0(r.typed); } if (p instanceof Ptr) throw new Error('bytes cannot be read as a struct through a pointer here: use memcpy()'); return p; }
function memcpy(d, s, n){ const S = bytesOf(s), b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = S.rd(i); const D = bytesOf(d); for (let i = 0; i < n; i++) D.wr(i, b[i]); }
function memset(d, v, n){ const p = tp(d); if (p instanceof Ptr && typeof p.i === 'number' && ArrayBuffer.isView(p.a) && (p.a.BYTES_PER_ELEMENT === 1 || !v)){ const k = Math.min(p.a.length, p.i + Math.floor(n / TS1[kindOf(p.a)])); for (let i = p.i; i < k; i++) p.a[i] = v; return; } const D = bytesOf(p); for (let i = 0; i < n; i++) D.wr(i, v); }
// an array handed to a library: the array itself, or the rest of it from the pointer on
function raw(p){ if (!(p instanceof Ptr)) return p; if (p.i === 0) return p.a; if (typeof p.a === 'string') return p.a.slice(p.i); if (ArrayBuffer.isView(p.a)) return p.a.subarray(p.i); return p; }
function cpa(d, s, f){ for (let i = 0; i < d.length; i++){ if (Array.isArray(d[i]) || ArrayBuffer.isView(d[i])) cpa(d[i], s[i], f); else if (f) f(d[i], s[i]); else d[i] = s[i]; } return d; }
const KIND = {bool: Uint8Array, char: Int8Array, schar: Int8Array, uchar: Uint8Array, int: Int16Array, uint: Uint16Array, long: Int32Array, ulong: Uint32Array, float: Float64Array};
function arr(kind, dims, init, mk){
  const build = (d, data) => {
    const n = dims[d];
    if (d === dims.length - 1){
      let a;
      if (KIND[kind]) a = new KIND[kind](n);
      else { a = new Array(n); const k0 = data ? data.length : 0; for (let i = 0; i < n; i++) a[i] = i < k0 ? data[i] : mk ? mk() : kind === 'str' ? '' : null;
        if (kind === 'obj') a.forEach((o, i) => { Object.defineProperty(o, '$a', {value: a, writable: true, configurable: true}); Object.defineProperty(o, '$i', {value: i, writable: true, configurable: true}); }); return a; }
      if (typeof data === 'string'){ for (let i = 0; i < data.length && i < n; i++) a[i] = data.charCodeAt(i); }
      else if (data) for (let i = 0; i < data.length && i < n; i++) a[i] = data[i];
      return a;
    }
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = build(d + 1, data ? data[i] : null);
    return out;
  };
  return build(0, init);
}
function sprintf(dst, max, f, args){
  f = cs(f); let out = '', k = 0;
  for (let i = 0; i < f.length; i++){
    const c = f[i];
    if (c !== '%'){ out += c; continue; }
    const m = /^([-+ 0#]*)(\d+|\*)?(?:\.(\d+|\*))?(hh|h|ll|l|z)?([diuxXocsfeEgGp%])/.exec(f.slice(i + 1));
    if (!m){ out += c; continue; }
    i += m[0].length;
    const flags = m[1]; let w = m[2] === '*' ? +args[k++][0] : +(m[2] || 0), pr = m[3] === '*' ? +args[k++][0] : m[3];
    const conv = m[5];
    if (conv === '%'){ out += '%'; continue; }
    const a = args[k++] || [0, 'i']; let v = a[0], s;
    const long = m[4] === 'l' || m[4] === 'll';
    switch (conv){
      case 'd': case 'i': v = long ? v | 0 : v << 16 >> 16; s = String(Math.abs(v)); if (pr !== undefined) s = s.padStart(+pr, '0'); s = (v < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s; break;
      case 'u': s = String(long ? v >>> 0 : v & 65535); break;
      case 'x': case 'X': s = (long ? v >>> 0 : v & 65535).toString(16); if (conv === 'X') s = s.toUpperCase(); if (flags.includes('#') && v) s = '0' + conv + s; break;
      case 'o': s = (long ? v >>> 0 : v & 65535).toString(8); break;
      case 'c': s = String.fromCharCode(v & 255); break;
      case 's': s = cs(v); if (pr !== undefined) s = s.slice(0, +pr); break;
      case 'p': s = '0x' + (v & 65535).toString(16); break;
      default: s = '?';               // the Arduino (AVR) sprintf has no %f: it prints '?'
    }
    if (s.length < w){
      if (flags.includes('-')) s = s.padEnd(w);
      else if (flags.includes('0') && 'diuxXo'.includes(conv) && pr === undefined){ const sg = /^[-+ ]/.test(s) ? s[0] : ''; s = sg + s.slice(sg.length).padStart(w - sg.length, '0'); }
      else s = s.padStart(w);
    }
    out += s;
  }
  putStr(dst, out, max);
  return out.length;
}
// the String class: Strings are JS strings, methods that change the String return the new value
const Sm = {
  length: s => s.length, charAt: (s, i) => ci(s, i), substring: (s, a, b) => s.substring(a, b === undefined ? s.length : b),
  indexOf: (s, x, f) => s.indexOf(typeof x === 'number' ? String.fromCharCode(x) : x, f || 0),
  lastIndexOf: (s, x, f) => s.lastIndexOf(typeof x === 'number' ? String.fromCharCode(x) : x, f === undefined ? Infinity : f),
  toInt: s => { const m = /^\s*[-+]?\d+/.exec(s); return m ? parseInt(m[0], 10) | 0 : 0; },
  toFloat: s => { const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s); return m ? parseFloat(m[0]) : 0; },
  equals: (s, x) => s === x ? 1 : 0, equalsIgnoreCase: (s, x) => s.toLowerCase() === x.toLowerCase() ? 1 : 0,
  startsWith: (s, x, f) => s.startsWith(x, f || 0) ? 1 : 0, endsWith: (s, x) => s.endsWith(x) ? 1 : 0,
  compareTo: (s, x) => s < x ? -1 : s > x ? 1 : 0, c_str: s => s, isEmpty: s => s.length ? 0 : 1, reserve: () => 1,
  toUpperCase: s => s.toUpperCase(), toLowerCase: s => s.toLowerCase(), trim: s => s.trim(),
  replace: (s, a, b) => a ? s.split(a).join(b) : s, remove: (s, i, n) => s.slice(0, i) + (n === undefined ? '' : s.slice(i + n)),
  setCharAt: (s, i, c) => i < s.length ? s.slice(0, i) + String.fromCharCode(c & 255) + s.slice(i + 1) : s,
  concat: (s, x) => s + x,
  toCharArray: (s, buf, n) => { putStr(buf, s, n); }, getBytes: (s, buf, n) => { putStr(buf, s, n); }
};
Sm.toDouble = Sm.toFloat;
const CT = (re) => c => re.test(String.fromCharCode(c & 255)) ? 1 : 0;

const isGen = g => !!g && typeof g === 'object' && typeof g.next === 'function' && typeof g[Symbol.iterator] === 'function';

/* ============================== runtime ============================== */
function create(prog, hooks){
  hooks = hooks || {};
  const rt = {t: 0, loops: 0, done: false, error: null, devices: [], log: [], warnings: []};
  const pins = rt.pins = [];
  for (let i = 0; i < 20; i++) pins.push({mode: 0, out: 0, pwm: null, tone: 0, changed: 0, last: 0});
  const $ = rt.$ = {b: SLICE};
  let sl = SLICE;              // steps in this slice: shorter when an interrupt is due
  const nowUs = () => rt.t + (sl - $.b);
  const cut = () => { if ($.b > 0){ sl -= $.b; $.b = 0; } };   // end the slice at the next check
  rt.nowUs = nowUs;
  let wake = 0, sleeping = false;
  const sleepUntil = us => { wake = us; sleeping = true; };
  const checkPin = p => { if (typeof p !== 'number' || p < 0 || p > 19 || p !== Math.floor(p)){ warn(`pin ${p} does not exist on the Uno (use 0–19, A0–A5)`); return false; } return true; };
  const warned = new Set();
  function warn(m){ if (!warned.has(m)){ warned.add(m); rt.warnings.push(m); hooks.warn && hooks.warn(m); } }

  /* ---------- pins ---------- */
  const level = p => {
    const P = pins[p];
    if (P.mode === 1) return P.pwm !== null ? (P.pwm >= 128 ? 1 : 0) : P.out;
    const v = hooks.inputDigital ? hooks.inputDigital(p) : null;
    if (v === null || v === undefined) return P.mode === 2 ? 1 : 0;
    return v ? 1 : 0;
  };
  Object.assign($, {
    pinMode(p, m){ if (!checkPin(p)) return; pins[p].mode = m === 1 ? 1 : m === 2 ? 2 : 0; if (m !== 1){ pins[p].pwm = null; } },
    digitalWrite(p, v){
      if (!checkPin(p)) return;
      const P = pins[p]; v = v ? 1 : 0;
      if (P.mode !== 1){ P.mode = v ? 2 : 0; return; }   // writing HIGH to an input turns the pull-up on, as on the AVR
      P.pwm = null; if (P.out !== v){ P.out = v; P.changed = nowUs(); }
      hooks.onWrite && hooks.onWrite(p, v, nowUs());
    },
    digitalRead(p){ if (!checkPin(p)) return 0; return level(p); },
    analogWrite(p, v){
      if (!checkPin(p)) return;
      v = Math.max(0, Math.min(255, Math.round(v)));
      const P = pins[p]; P.mode = 1;
      if (!PWM.has(p)){ warn(`pin ${p} has no PWM: analogWrite() acts as digitalWrite() (PWM pins are 3, 5, 6, 9, 10, 11)`); P.pwm = null; P.out = v >= 128 ? 1 : 0; return; }
      if (v === 0){ P.pwm = null; P.out = 0; } else if (v === 255){ P.pwm = null; P.out = 1; } else P.pwm = v;
    },
    analogRead(p){
      if (p >= 0 && p <= 5) p += 14;
      if (p < 14 || p > 19){ warn(`analogRead(${p}): use A0–A5`); return 0; }
      const P = pins[p];
      if (P.mode === 1) return P.out ? 1023 : 0;
      const v = hooks.inputAnalog ? hooks.inputAnalog(p) : null;
      if (v === null || v === undefined) return P.mode === 2 ? 1023 : Math.max(0, Math.min(1023, Math.round(300 + 120 * Math.sin(nowUs() / 7919) + 60 * Math.random())));
      return Math.max(0, Math.min(1023, Math.round(v / 5 * 1023)));
    },
    analogReference(){}, analogReadResolution(){}, analogWriteResolution(){},
    *delay(ms){ ms = Math.max(0, +ms || 0); sleepUntil(nowUs() + ms * 1000); yield 1; },
    *delayMicroseconds(us){ us = Math.max(0, +us || 0); if (us < 100){ rt.t += us; return; } sleepUntil(nowUs() + us); yield 1; },
    millis: () => Math.floor(nowUs() / 1000) >>> 0,
    micros: () => (Math.floor(nowUs() / 4) * 4) >>> 0,
    tone(p, f, d){ if (!checkPin(p)) return; pins[p].tone = f; pins[p].mode = 1; pins[p].toneEnd = d ? nowUs() + d * 1000 : 0; hooks.tone && hooks.tone(p, f, d); },
    noTone(p){ if (!checkPin(p)) return; pins[p].tone = 0; hooks.tone && hooks.tone(p, 0); },
    *pulseIn(p, lv, timeout){
      if (!checkPin(p)) return 0;
      timeout = timeout === undefined ? 1000000 : timeout;
      const d = hooks.pulseIn ? hooks.pulseIn(p, lv ? 1 : 0, nowUs()) : 0;
      if (d && d <= timeout){ sleepUntil(nowUs() + d + 20); yield 1; return d >>> 0; }
      sleepUntil(nowUs() + timeout); yield 1; return 0;
    },
    shiftOut(dp, cp, order, val){
      for (let i = 0; i < 8; i++){ const bit = order ? (val >> (7 - i)) & 1 : (val >> i) & 1; $.digitalWrite(dp, bit); $.digitalWrite(cp, 1); $.digitalWrite(cp, 0); }
      hooks.shift && hooks.shift(dp, cp, order, val & 255);
    },
    shiftIn(dp, cp, order){ let v = 0; for (let i = 0; i < 8; i++){ $.digitalWrite(cp, 1); const b = $.digitalRead(dp); v |= order ? b << (7 - i) : b << i; $.digitalWrite(cp, 0); } return v; },
    digitalPinToInterrupt: p => p === 2 ? 0 : p === 3 ? 1 : -1,
    interrupts(){ rt.intOff = false; }, noInterrupts(){ rt.intOff = true; }, yield(){},
    attachInterrupt(n, fn, mode, gen){ const pin = n === 0 ? 2 : n === 1 ? 3 : -1; if (pin < 0){ warn('attachInterrupt: use digitalPinToInterrupt(2) or (3)'); return; } rt.isr[pin] = {fn, mode, gen}; rt.isrLevel[pin] = level(pin); },
    detachInterrupt(n){ const pin = n === 0 ? 2 : n === 1 ? 3 : -1; delete rt.isr[pin]; }
  });
  rt.isr = {}; rt.isrLevel = {};
  rt.inputChanged = () => {
    for (const pin in rt.isr){
      const I = rt.isr[pin], lv = level(+pin), old = rt.isrLevel[pin];
      rt.isrLevel[pin] = lv;
      if (lv === old || rt.intOff) continue;
      const fire = I.mode === 1 || (I.mode === 3 && lv === 1) || (I.mode === 2 && lv === 0) || (I.mode === 0 && lv === 0);
      if (fire) runISR(I);
    }
  };
  function runISR(I){
    const sb = $.b, ss = sleeping, sw = wake, s0 = sl, t0 = rt.t, t1 = nowUs();
    rt.t = t1; sl = SLICE;
    try {
      $.b = SLICE;
      const g = I.fn(); if (isGen(g)){ for (let k = 0; k < 50; k++){ $.b = SLICE; if (g.next().done) break; } sleeping = ss; wake = sw; }
    } catch (e){ fail(e); }
    $.b = sb; sl = s0; rt.t = t0 + (rt.t - t1);
  }

  /* ---------- math and helpers ---------- */
  let seed = 1;
  const rnd = () => { seed = (Math.imul(seed, 16807) % 2147483647 + 2147483647) % 2147483647 || 1; return seed / 2147483647; };
  Object.assign($, {
    map: (x, a, b, c, d) => b === a ? c : Math.trunc((x - a) * (d - c) / (b - a)) + c | 0,
    random: (a, b) => { if (b === undefined){ b = a; a = 0; } if (b <= a) return a | 0; return (a + Math.floor(rnd() * (b - a))) | 0; },
    randomSeed: s => { seed = (Math.abs(Math.trunc(s)) % 2147483646) + 1; },
    constrain: (x, a, b) => x < a ? a : x > b ? b : x,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sqrt: Math.sqrt, exp: Math.exp, log: Math.log, log10: Math.log10, log2: Math.log2, floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc, fabs: Math.abs, cbrt: Math.cbrt,
    pow: Math.pow, atan2: Math.atan2, fmod: (a, b) => a % b, hypot: Math.hypot, fmin: Math.min, fmax: Math.max,
    round: x => Math.round(x) | 0, lround: x => Math.round(x) | 0, radians: d => d * Math.PI / 180, degrees: r => r * 180 / Math.PI,
    isnan: x => isNaN(x) ? 1 : 0, isinf: x => (!isFinite(x) && !isNaN(x)) ? 1 : 0,
    bitRead: (v, b) => (v >> b) & 1, bit: b => (1 << b) >>> 0, highByte: v => (v >> 8) & 255, lowByte: v => v & 255, makeWord: (h, l) => ((h & 255) << 8 | (l & 255)), word: (h, l) => ((h & 255) << 8 | (l & 255)),
    isDigit: CT(/[0-9]/), isAlpha: CT(/[A-Za-z]/), isAlphaNumeric: CT(/[A-Za-z0-9]/), isSpace: CT(/[ \t\n\r\f\v]/), isWhitespace: CT(/[ \t]/), isUpperCase: CT(/[A-Z]/), isLowerCase: CT(/[a-z]/),
    isPunct: CT(/[!-/:-@[-`{-~]/), isHexadecimalDigit: CT(/[0-9A-Fa-f]/), isPrintable: CT(/[ -~]/), isControl: CT(/[\x00-\x1f\x7f]/), isGraph: CT(/[!-~]/), isAscii: c => c >= 0 && c < 128 ? 1 : 0,
    toupper: c => (c >= 97 && c <= 122) ? c - 32 : c, tolower: c => (c >= 65 && c <= 90) ? c + 32 : c,
    strlen: s => cs(s).length, strcmp: (a, b) => { a = cs(a); b = cs(b); return a < b ? -1 : a > b ? 1 : 0; },
    strcasecmp: (a, b) => $.strcmp(cs(a).toLowerCase(), cs(b).toLowerCase()), strncmp: (a, b, n) => $.strcmp(cs(a).slice(0, n), cs(b).slice(0, n)),
    strcpy: (d, s) => { putStr(d, cs(s)); return d; }, strncpy: (d, s, n) => { const x = cs(s).slice(0, n), p = tp(d); for (let i = 0; i < n && p.i + i < p.a.length; i++) sci(p, i, i < x.length ? x.charCodeAt(i) : 0); return d; },
    strcat: (d, s) => { putStr(d, cs(d) + cs(s)); return d; }, strncat: (d, s, n) => { putStr(d, cs(d) + cs(s).slice(0, n)); return d; },
    strchr: (s, c) => { const k = c & 255 ? cs(s).indexOf(String.fromCharCode(c & 255)) : cs(s).length; return k < 0 ? null : padd(s, k); }, strrchr: (s, c) => { const k = cs(s).lastIndexOf(String.fromCharCode(c & 255)); return k < 0 ? null : padd(s, k); },
    strstr: (s, x) => { const k = cs(s).indexOf(cs(x)); return k < 0 ? null : padd(s, k); }, strpbrk: (s, x) => { const t = cs(s), q = cs(x); for (let i = 0; i < t.length; i++) if (q.includes(t[i])) return padd(s, i); return null; },
    strtok(s, d){ d = cs(d); if (s === null) s = $.tokAt || null; if (s === null) return null; let k = 0, c; while ((c = ci(s, k)) && d.includes(String.fromCharCode(c & 255))) k++; if (!c){ $.tokAt = null; return null; } const st = padd(s, k); while ((c = ci(s, k)) && !d.includes(String.fromCharCode(c & 255))) k++; if (c){ sci(s, k, 0); $.tokAt = padd(s, k + 1); } else $.tokAt = null; return st; },
    strtol(s, e, b){ const t = cs(s), m = (b === 16 ? /^\s*[-+]?(0[xX])?[0-9a-fA-F]+/ : b === 2 ? /^\s*[-+]?[01]+/ : b === 8 ? /^\s*[-+]?[0-7]+/ : b === 0 ? /^\s*[-+]?(0[xX][0-9a-fA-F]+|\d+)/ : /^\s*[-+]?\d+/).exec(t); if (e) e.v = padd(s, m ? m[0].length : 0); if (!m) return 0; const x = m[0].trim(), v = parseInt(x, b || (/0[xX]/.test(x) ? 16 : 10)); return Math.max(-2147483648, Math.min(2147483647, v)); },
    strtoul: (s, e, b) => { const v = $.strtol(s, e, b), m = parseInt(cs(s), b || 10); return (v === 2147483647 ? Math.min(m, 4294967295) : v) >>> 0; },
    sscanf(s, f, out){ s = cs(s); f = cs(f); let i = 0, k = 0, n = 0; const sp = () => { while (i < s.length && /\s/.test(s[i])) i++; };
      while (k < f.length){ if (/\s/.test(f[k])){ sp(); k++; continue; } if (f[k] !== '%'){ if (s[i] !== f[k]) return n; i++; k++; continue; }
        const m = /^%(\*)?(\d*)(h|l)?([dixucsf%]|\[\^?\]?[^\]]*\])/.exec(f.slice(k)); if (!m) return n; k += m[0].length; const w = m[2] ? +m[2] : 1e9, c = m[4];
        if (c === 'f') return n;   // scanf on the AVR has no %f
        if (c !== 'c' && c[0] !== '[') sp(); const re = c === 'c' ? /^[\s\S]/ : c === 's' ? /^\S+/ : c === 'x' ? /^[-+]?(0[xX])?[0-9a-fA-F]+/ : c[0] === '[' ? new RegExp('^' + c.replace(/\\/g, '\\\\') + '+') : /^[-+]?\d+/, g = re.exec(s.slice(i, i + w));
        if (!g) return i >= s.length && !n ? -1 : n; i += g[0].length; if (m[1]) continue; const p = out[n++]; if (c === 's' || c[0] === '[') putStr(p, g[0]); else p.v = c === 'c' ? g[0].charCodeAt(0) : parseInt(g[0], c === 'x' ? 16 : 10); }
      return n; },
    atoi: s => Sm.toInt(cs(s)) << 16 >> 16, atol: s => Sm.toInt(cs(s)), atof: s => Sm.toFloat(cs(s)), strtod: s => Sm.toFloat(cs(s)),
    itoa: (v, d, b) => { putStr(d, b === 10 || !b ? String(v) : ((b === 10 ? v : v & 65535) >>> 0).toString(b)); },
    ltoa: (v, d, b) => { putStr(d, b === 10 || !b ? String(v) : (v >>> 0).toString(b)); },
    utoa: (v, d, b) => { putStr(d, (v >>> 0).toString(b || 10)); },
    dtostrf: (v, w, p, d) => { let s = ff(v, p); s = w < 0 ? s.padEnd(-w) : s.padStart(w); putStr(d, s); },
    S: (v, kind, x) => kind === 'f' ? ff(v, x === undefined ? 2 : x) : fmtI(v, x).toLowerCase(),
    ff, cs, ci, sci, arr, sprintf, Sm, P: ptr, tp, padd, a0, el, at, pcmp, pdiff, pid, pcast, pcs, raw, cpa, memcpy, memmove: memcpy, memcpy_P: memcpy, memset, rp: r => r instanceof Ptr ? r : new Ptr(r, 'v'), ok: f => f && f.ok ? !!f.ok() : f !== null,
    memcmp: (a, b, n) => { const A = bytesOf(a), B = bytesOf(b); for (let i = 0; i < n; i++){ const d = A.rd(i) - B.rd(i); if (d) return d; } return 0; },
    malloc: n => { $.heap(n, 1); return {$raw: n}; }, free(){}, freeMemory: () => 1400,
    heap(n, size){ if (n < 0 || n * size > 2048) throw new Error(`not enough memory: ${n * size} bytes asked for, the Uno has 2048`); return n; }
  });
  for (const f of ['strcpy', 'strcat', 'strcmp', 'strlen', 'strncpy']) $[f + '_P'] = $[f];
  for (const f of ['sqrt', 'sin', 'cos', 'tan', 'atan', 'fabs', 'floor', 'ceil', 'exp', 'log', 'log10', 'pow', 'atan2', 'fmod']) $[f + 'f'] = $[f];
  Object.assign($, {_BV: b => 1 << b, sei: () => $.interrupts(), cli: () => $.noInterrupts(), wdt_reset(){}, wdt_enable(){}, set_sleep_mode(){}, _delay_ms: n => $.delay(n), _delay_us: n => $.delayMicroseconds(n),
    _rtcstart: () => { const d = hooks.now ? hooks.now() : new Date(); return Math.floor(d.getTime() / 1000 - d.getTimezoneOffset() * 60 - rt.t / 1e6) >>> 0; },
    // a function reached through a pointer, or run where nothing can wait (before setup(), in an interrupt)
    *icall(f, a){ if (f === null) throw new Error('a null function pointer was called'); const r = f(...a); return isGen(r) ? yield* r : r; },
    run(g){ if (!isGen(g)) return g; const s = [sleeping, wake]; for (let k = 0; k < 1e6; k++){ sleeping = false; $.b = sl; const r = g.next(); if (r.done){ [sleeping, wake] = s; return r.value; } if (sleeping) rt.t = Math.max(rt.t, wake); else rt.t += sl; } throw new Error('a constructor or an interrupt never ends'); },
    *dall(p, D){ if (p === null) return; const a = p.$a || [p]; for (let i = a.length - 1; i >= 0; i--){ const r = a[i].$d ? a[i].$d(a[i]) : D(a[i]); if (isGen(r)) yield* r; } },
    // PORTB is pins 8–13, PORTC is A0–A5, PORTD is pins 0–7
    port(n, v){
      if (!/^(PORT|DDR|PIN)[BCD]$/.test(n)) return sfr(n, v);
      const L = n[n.length - 1], lo = L === 'B' ? 8 : L === 'C' ? 14 : 0, cnt = L === 'D' ? 8 : 6, t = n.slice(0, -1); let x = 0;
      for (let i = 0; i < cnt; i++){
        const p = lo + i, P = pins[p], b = t === 'PIN' ? level(p) : t === 'DDR' ? +(P.mode === 1) : P.mode === 1 ? P.out : +(P.mode === 2);
        if (v === undefined){ if (b) x |= 1 << i; continue; }
        const w = (v >> i) & 1;
        if (t === 'DDR'){ if (w !== b){ if (w){ P.out = +(P.mode === 2); P.mode = 1; } else { P.pwm = null; P.mode = P.out ? 2 : 0; } } }
        else if (t === 'PORT'){ if (w !== b) $.digitalWrite(p, w); }
        else if (w) $.digitalWrite(p, P.mode === 1 ? 1 - P.out : +(P.mode !== 2));
      }
      return v === undefined ? x : v & 255;
    }});
  $.toUpperCase = $.toupper; $.toLowerCase = $.tolower;
  $.isdigit = $.isDigit; $.isalpha = $.isAlpha; $.isalnum = $.isAlphaNumeric; $.isspace = $.isSpace; $.isupper = $.isUpperCase; $.islower = $.isLowerCase; $.ispunct = $.isPunct; $.isxdigit = $.isHexadecimalDigit; $.isprint = $.isPrintable;

  /* ---------- Serial ---------- */
  let txFree = 0;
  const SER = {
    rx: [], baud: 0, timeout: 1000,
    begin(b){ this.baud = b || 9600; },
    end(){ this.baud = 0; },
    send(s){
      if (!s.length) return 0;
      if (!this.baud) warn('Serial.print before Serial.begin(): nothing is sent');
      else {
        // 10 bits per byte: a busy sketch is slowed down as the real one is once the 64-byte buffer is full
        const per = 1e7 / this.baud, t = nowUs();
        txFree = Math.max(txFree, t) + s.length * per;
        if (txFree - t > 64 * per) rt.t += txFree - t - 64 * per;
        hooks.serial && hooks.serial(s);
        rt.log.push(s);
        if (rt.log.length > 4000) rt.log.splice(0, 2000);
      }
      return s.length;
    },
    print(v, tag, a){ return v === undefined ? 0 : this.send(fmt(v, tag, a)); },
    println(v, tag, a){ return this.send((v === undefined ? '' : fmt(v, tag, a)) + '\r\n'); },
    write(v, tag, n){ if (n !== undefined && (tag === 'a' || tag === 's')){ const p = tp(v); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(ci(p, i) & 255); return this.send(s); } return this.send(fmt(v, tag === 'i' ? 'w' : tag)); },
    available(){ return this.rx.length; },
    availableForWrite: () => 63,
    read(){ return this.rx.length ? this.rx.shift() : -1; },
    peek(){ return this.rx.length ? this.rx[0] : -1; },
    flush(){}, setTimeout(ms){ this.timeout = ms; },
    *waitByte(){ const end = nowUs() + this.timeout * 1000; while (!this.rx.length){ if (nowUs() >= end) return -1; sleepUntil(Math.min(end, nowUs() + 1000)); yield 1; } return this.rx.shift(); },
    *peekWait(){ const end = nowUs() + this.timeout * 1000; while (!this.rx.length){ if (nowUs() >= end) return -1; sleepUntil(Math.min(end, nowUs() + 1000)); yield 1; } return this.rx[0]; },
    *parseNum(float){
      let c;
      for (;;){ c = yield* this.peekWait(); if (c < 0) return 0; if (c === 45 || (c >= 48 && c <= 57) || (float && c === 46)) break; this.rx.shift(); }
      let s = '';
      for (;;){ c = yield* this.peekWait(); if (c < 0) break; if ((c >= 48 && c <= 57) || (c === 45 && !s) || (float && c === 46 && !s.includes('.'))){ s += String.fromCharCode(c); this.rx.shift(); } else break; }
      return float ? (parseFloat(s) || 0) : (parseInt(s, 10) | 0 || 0);
    },
    *parseInt(){ return yield* this.parseNum(false); },
    *parseFloat(){ return yield* this.parseNum(true); },
    *readString(){ let s = ''; for (;;){ const c = yield* this.waitByte(); if (c < 0) return s; s += String.fromCharCode(c); } },
    *readStringUntil(t){ let s = ''; for (;;){ const c = yield* this.waitByte(); if (c < 0 || c === (t & 255)) return s; s += String.fromCharCode(c); } },
    *readBytes(buf, n){ buf = raw(buf); let k = 0; while (k < n && k < buf.length){ const c = yield* this.waitByte(); if (c < 0) break; buf[k++] = c; } return k; },
    *readBytesUntil(t, buf, n){ buf = raw(buf); let k = 0; while (k < n && k < buf.length){ const c = yield* this.waitByte(); if (c < 0 || c === (t & 255)) break; buf[k++] = c; } return k; },
    *find(x){ x = cs(x); let i = 0; for (;;){ const c = yield* this.waitByte(); if (c < 0) return 0; i = c === x.charCodeAt(i) ? i + 1 : (c === x.charCodeAt(0) ? 1 : 0); if (i === x.length) return 1; } }
  };
  $.Serial = SER;
  rt.serialIn = s => { for (let i = 0; i < s.length; i++) SER.rx.push(s.charCodeAt(i) & 255); };

  // the same reading and printing for another source: a second serial port or a file
  const stream = o => { for (const k of ['waitByte', 'peekWait', 'parseNum', 'parseInt', 'parseFloat', 'readString', 'readStringUntil', 'readBytes', 'readBytesUntil', 'find', 'available', 'read', 'peek', 'print', 'println', 'write', 'setTimeout', 'flush', 'availableForWrite']) if (!o[k]) o[k] = SER[k]; o.rx = o.rx || []; o.timeout = 1000; return o; };

  /* ---------- Wire and EEPROM ---------- */
  $.Wire = {begin(){}, beginTransmission(a){ this.addr = a; }, endTransmission(){ return rt.devices.some(d => d.i2c === this.addr) ? 0 : 2; }, write: () => 1, requestFrom: () => 0, available: () => 0, read: () => -1, setClock(){}};
  const EE = rt.eeprom = new Uint8Array(1024).fill(255);
  const VIEW = new DataView(EE.buffer);
  const TS = {bool: 1, char: 1, schar: 1, uchar: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4};
  $.EEPROM = {
    read: a => EE[a & 1023], write(a, v){ EE[a & 1023] = v; rt.t += 3300; }, update(a, v){ if (EE[a & 1023] !== (v & 255)){ EE[a & 1023] = v; rt.t += 3300; } }, length: () => 1024,
    getT(a, t){ a &= 1023; if (a + TS[t] > 1024) return 0; switch (t){ case 'int': return VIEW.getInt16(a, true); case 'uint': return VIEW.getUint16(a, true); case 'long': return VIEW.getInt32(a, true); case 'ulong': return VIEW.getUint32(a, true); case 'float': return VIEW.getFloat32(a, true); case 'char': case 'schar': return VIEW.getInt8(a); default: return EE[a]; } },
    putT(a, t, v){ a &= 1023; if (a + TS[t] > 1024) return; switch (t){ case 'int': case 'uint': VIEW.setUint16(a, v & 65535, true); break; case 'long': case 'ulong': VIEW.setUint32(a, v >>> 0, true); break; case 'float': VIEW.setFloat32(a, v, true); break; default: EE[a] = v; } }
  };
  $.EEPROM.getL = (a, L, v) => { const n = laySize(L); if (a < 0 || a + n > 1024) throw new Error(`EEPROM.get(): ${n} bytes from address ${a} do not fit in 1024`); const x = des(L, VIEW, a, v); return x; };
  $.EEPROM.putL = (a, L, v) => { const n = laySize(L), D = new DataView(new ArrayBuffer(n)); if (a < 0 || a + n > 1024) throw new Error(`EEPROM.put(): ${n} bytes from address ${a} do not fit in 1024`); ser(L, v, D, 0); for (let i = 0; i < n; i++) $.EEPROM.update(a + i, D.getUint8(i)); };
  if (hooks.eeprom) EE.set(hooks.eeprom.slice(0, 1024));

  /* ---------- libraries ---------- */
  const dev = d => { d.id = rt.devices.length; rt.devices.push(d); return d; };
  function printer(o){
    o.print = function(v, tag, a){ if (v === undefined) return 0; const s = fmt(v, tag, a); for (let i = 0; i < s.length; i++) this.put(s.charCodeAt(i)); return s.length; };
    o.println = function(v, tag, a){ const n = v === undefined ? 0 : this.print(v, tag, a); this.put(13); this.put(10); return n + 2; };
    o.write = function(v, tag){ if (tag === 's' || tag === 'a'){ return this.print(v, tag); } this.put(v & 255); return 1; };
    return o;
  }
  function LCD(args, i2c){
    const d = dev(printer({type: 'lcd', i2c: i2c ? args[0] : null, pins: i2c ? [] : args.slice(), cols: i2c ? args[1] || 16 : 16, rows: i2c ? args[2] || 2 : 2,
      ddram: new Uint8Array(128).fill(32), cg: Array.from({length: 8}, () => new Uint8Array(8)), ac: 0, shift: 0, on: 1, cursor: 0, blink: 0, light: i2c ? 0 : 1, inc: 1, auto: 0, ready: 0}));
    const base = r => [0, 0x40, 0x14, 0x54][r] || 0;
    Object.assign(d, {
      begin(c, r){ if (c) d.cols = c; if (r) d.rows = r; d.ready = 1; d.clear(); }, init(){ d.ready = 1; d.clear(); },
      clear(){ d.ddram.fill(32); d.ac = 0; d.shift = 0; d.inc = 1; rt.t += 1600; }, home(){ d.ac = 0; d.shift = 0; rt.t += 1600; },
      setCursor(c, r){ r = Math.max(0, Math.min(d.rows - 1, r)); d.ac = (base(r) + c) & 127; },
      cursor(){ d.cursor = 1; }, noCursor(){ d.cursor = 0; }, blink(){ d.blink = 1; }, noBlink(){ d.blink = 0; }, display(){ d.on = 1; }, noDisplay(){ d.on = 0; },
      scrollDisplayLeft(){ d.shift++; }, scrollDisplayRight(){ d.shift--; }, autoscroll(){ d.auto = 1; }, noAutoscroll(){ d.auto = 0; }, leftToRight(){ d.inc = 1; }, rightToLeft(){ d.inc = 0; },
      createChar(n, bytes){ const g = d.cg[n & 7]; for (let i = 0; i < 8; i++) g[i] = bytes && bytes[i] || 0; },
      backlight(){ d.light = 1; }, noBacklight(){ d.light = 0; }, setBacklight(v){ d.light = v ? 1 : 0; },
      put(ch){
        d.ddram[d.ac & 127] = ch & 255;
        // the HD44780 has two 40-character lines: the address runs from 0x27 to 0x40 and from 0x67 to 0x00
        let a = d.ac + (d.inc ? 1 : -1);
        if (d.inc){ if (a === 0x28) a = 0x40; else if (a >= 0x68) a = 0; } else { if (a < 0) a = 0x67; else if (a === 0x3F) a = 0x27; }
        d.ac = a;
        if (d.auto) d.shift += d.inc ? 1 : -1;
      },
      // character code shown at a row and column of the glass
      cell(r, c){
        const line = r & 1, half = r >> 1;
        let x = c + d.shift + (half ? d.cols : 0);
        x = ((x % 40) + 40) % 40;
        return d.ddram[(line ? 0x40 : 0) + x];
      },
      text(){ let s = []; for (let r = 0; r < d.rows; r++){ let l = ''; for (let c = 0; c < d.cols; c++){ const x = d.cell(r, c); l += x >= 32 && x < 127 ? String.fromCharCode(x) : x === 223 ? '°' : '█'; } s.push(l); } return s; },
      cursorPos(){ const a = d.ac & 127, line = a >= 0x40 ? 1 : 0; let x = a - (line ? 0x40 : 0); x = ((x - d.shift) % 40 + 40) % 40; let r = line; if (x >= d.cols && d.rows > 2){ x -= d.cols; r += 2; } return x < d.cols ? {r, c: x} : null; }
    });
    return d;
  }
  function OLED(args){
    const w = args[0] || 128, h = args[1] || 64;
    const d = dev(printer({type: 'oled', i2c: 0x3C, w, h, buf: new Uint8Array(w * h), shown: new Uint8Array(w * h), cx: 0, cy: 0, size: 1, sx: 1, sy: 1, fg: 1, bg: -1, wrap: 1, inv: 0, frames: 0, ready: 0}));
    const px = (x, y, c) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = y * w + x; d.buf[i] = c === 2 ? d.buf[i] ^ 1 : c ? 1 : 0; };
    const hl = (x, y, n, c) => { for (let i = 0; i < n; i++) px(x + i, y, c); };
    const vl = (x, y, n, c) => { for (let i = 0; i < n; i++) px(x, y + i, c); };
    function line(x0, y0, x1, y1, c){
      x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
      for (let k = 0; k < 4000; k++){ px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy){ e += dy; x0 += sx; } if (e2 <= dx){ e += dx; y0 += sy; } }
    }
    function circ(x0, y0, r, c, fill){
      let f = 1 - r, ddx = 1, ddy = -2 * r, x = 0, y = r;
      if (fill) vl(x0, y0 - r, 2 * r + 1, c); else { px(x0, y0 + r, c); px(x0, y0 - r, c); px(x0 + r, y0, c); px(x0 - r, y0, c); }
      while (x < y){
        if (f >= 0){ y--; ddy += 2; f += ddy; } x++; ddx += 2; f += ddx;
        if (fill){ vl(x0 + x, y0 - y, 2 * y + 1, c); vl(x0 - x, y0 - y, 2 * y + 1, c); vl(x0 + y, y0 - x, 2 * x + 1, c); vl(x0 - y, y0 - x, 2 * x + 1, c); }
        else { px(x0 + x, y0 + y, c); px(x0 - x, y0 + y, c); px(x0 + x, y0 - y, c); px(x0 - x, y0 - y, c); px(x0 + y, y0 + x, c); px(x0 - y, y0 + x, c); px(x0 + y, y0 - x, c); px(x0 - y, y0 - x, c); }
      }
    }
    function fillTri(x0, y0, x1, y1, x2, y2, c){
      const P = [[x0, y0], [x1, y1], [x2, y2]].sort((a, b) => a[1] - b[1]);
      for (let y = Math.ceil(P[0][1]); y <= P[2][1]; y++){
        const xs = [];
        for (const [a, b] of [[0, 1], [1, 2], [0, 2]]){ const [ax, ay] = P[a], [bx, by] = P[b]; if (ay === by){ if (y === ay){ xs.push(ax, bx); } continue; } if (y >= Math.min(ay, by) && y <= Math.max(ay, by)) xs.push(ax + (y - ay) * (bx - ax) / (by - ay)); }
        if (xs.length < 2) continue; const lo = Math.round(Math.min(...xs)), hi = Math.round(Math.max(...xs)); hl(lo, y, hi - lo + 1, c);
      }
    }
    function drawChar(x, y, ch, fg, bg, sx, sy){
      const g = ch === 10 || ch === 13 ? null : glyph(ch);
      for (let i = 0; i < 6; i++){
        const col = i < 5 && g ? g[i] : 0;
        for (let j = 0; j < 8; j++){
          const on = (col >> j) & 1;
          if (on || bg >= 0){ const cc = on ? fg : bg; if (sx === 1 && sy === 1) px(x + i, y + j, cc); else for (let a = 0; a < sx; a++) for (let b = 0; b < sy; b++) px(x + i * sx + a, y + j * sy + b, cc); }
        }
      }
    }
    Object.assign(d, {
      begin(){ d.ready = 1; return 1; }, clearDisplay(){ d.buf.fill(0); }, display(){ d.shown.set(d.buf); d.frames++; rt.t += 22000; },
      setTextSize(s, s2){ d.sx = Math.max(1, s | 0); d.sy = Math.max(1, (s2 === undefined ? s : s2) | 0); }, setTextColor(f, b){ d.fg = f; d.bg = b === undefined ? -1 : b; },
      setCursor(x, y){ d.cx = x; d.cy = y; }, setTextWrap(v){ d.wrap = v ? 1 : 0; }, cp437(){}, setRotation(){}, dim(){}, startscrollright(){}, startscrollleft(){}, stopscroll(){},
      invertDisplay(v){ d.inv = v ? 1 : 0; }, width: () => w, height: () => h, getCursorX: () => d.cx, getCursorY: () => d.cy,
      drawPixel: px, drawLine: line, drawFastHLine: hl, drawFastVLine: vl, fillScreen(c){ d.buf.fill(c ? 1 : 0); },
      drawRect(x, y, a, b, c){ hl(x, y, a, c); hl(x, y + b - 1, a, c); vl(x, y + 1, b - 2, c); vl(x + a - 1, y + 1, b - 2, c); },
      fillRect(x, y, a, b, c){ for (let j = 0; j < b; j++) hl(x, y + j, a, c); },
      drawCircle(x, y, r, c){ circ(x, y, r, c, false); }, fillCircle(x, y, r, c){ circ(x, y, r, c, true); },
      drawRoundRect(x, y, a, b, r, c){ d.drawRect(x, y, a, b, c); }, fillRoundRect(x, y, a, b, r, c){ d.fillRect(x, y, a, b, c); },
      drawTriangle(x0, y0, x1, y1, x2, y2, c){ line(x0, y0, x1, y1, c); line(x1, y1, x2, y2, c); line(x2, y2, x0, y0, c); }, fillTriangle: fillTri,
      drawBitmap(x, y, bm, bw, bh, c, bg){ const bpr = (bw + 7) >> 3; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++){ const on = (bm[j * bpr + (i >> 3)] >> (7 - (i & 7))) & 1; if (on) px(x + i, y + j, c); else if (bg !== undefined) px(x + i, y + j, bg); } },
      drawChar(x, y, ch, fg, bg, s){ drawChar(x, y, ch, fg, bg === fg ? -1 : bg, s || 1, s || 1); },
      put(ch){
        if (ch === 10){ d.cx = 0; d.cy += 8 * d.sy; return; }
        if (ch === 13) return;
        if (d.wrap && d.cx + 6 * d.sx > w){ d.cx = 0; d.cy += 8 * d.sy; }
        drawChar(d.cx, d.cy, ch, d.fg, d.bg, d.sx, d.sy); d.cx += 6 * d.sx;
      }
    });
    return d;
  }
  function SERVO(){
    const d = dev({type: 'servo', pin: -1, angle: 90, us: 1500, min: 544, max: 2400, on: 0});
    Object.assign(d, {
      attach(p, mn, mx){ d.pin = p; d.on = 1; if (mn) d.min = mn; if (mx) d.max = mx; if (checkPin(p)) pins[p].mode = 1; return 1; }, detach(){ d.on = 0; }, attached: () => d.on,
      write(v){ if (v >= 544){ d.writeMicroseconds(v); return; } v = Math.max(0, Math.min(180, v)); d.angle = v; d.us = Math.round(d.min + (d.max - d.min) * v / 180); },
      writeMicroseconds(u){ u = Math.max(d.min, Math.min(d.max, u)); d.us = u; d.angle = (u - d.min) * 180 / (d.max - d.min); },
      read: () => Math.round(d.angle), readMicroseconds: () => d.us
    });
    return d;
  }
  function NEO(args){
    const n = Math.max(0, args[0] | 0), d = dev({type: 'neo', pin: args[1] === undefined ? 6 : args[1], n, px: new Uint32Array(n), shown: new Uint32Array(n), bright: 255, frames: 0});
    Object.assign(d, {
      begin(){ if (checkPin(d.pin)) pins[d.pin].mode = 1; }, show(){ for (let i = 0; i < n; i++){ const c = d.px[i]; if (d.bright === 255){ d.shown[i] = c; continue; } const k = d.bright / 255, r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; d.shown[i] = (r << 16 | g << 8 | b) >>> 0; } d.frames++; rt.t += 30 * n + 50; },
      setPixelColor(i, r, g, b){ if (i < 0 || i >= n) return; d.px[i] = g === undefined ? r >>> 0 : ((r & 255) << 16 | (g & 255) << 8 | (b & 255)) >>> 0; },
      getPixelColor: i => d.px[i] || 0, clear(){ d.px.fill(0); }, setBrightness(b){ d.bright = b & 255; }, getBrightness: () => d.bright, numPixels: () => n,
      fill(c, first, count){ first = first || 0; const e = count ? Math.min(n, first + count) : n; for (let i = first; i < e; i++) d.px[i] = (c || 0) >>> 0; },
      Color: NEO.Color, ColorHSV: NEO.ColorHSV, gamma32: NEO.gamma32, setPin(p){ d.pin = p; }, updateLength(){}
    });
    return d;
  }
  NEO.Color = (r, g, b, w) => (((w || 0) & 255) << 24 | (r & 255) << 16 | (g & 255) << 8 | (b & 255)) >>> 0;
  NEO.ColorHSV = (hue, sat, val) => {
    sat = sat === undefined ? 255 : sat; val = val === undefined ? 255 : val;
    const h = ((hue & 65535) / 65536) * 6, i = Math.floor(h), f = h - i, v = val / 255, s = sat / 255;
    const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
    const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
    return NEO.Color(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
  };
  NEO.gamma8 = x => Math.round(Math.pow((x & 255) / 255, 2.6) * 255);
  NEO.gamma32 = c => NEO.Color(NEO.gamma8(c >> 16), NEO.gamma8(c >> 8), NEO.gamma8(c));
  function DHT(args){
    const d = dev({type: 'dht', pin: args[0], model: args[1] || 22, last: -1e9});
    const read = () => { const v = hooks.dht ? hooks.dht(d.pin) : null; rt.t += 5000; return v; };
    Object.assign(d, {
      begin(){},
      readTemperature(f){ const v = read(); if (!v) return NaN; const t = d.model === 11 ? Math.round(v.t) : Math.round(v.t * 10) / 10; return f ? t * 1.8 + 32 : t; },
      readHumidity(){ const v = read(); if (!v) return NaN; return d.model === 11 ? Math.round(v.h) : Math.round(v.h * 10) / 10; },
      convertCtoF: c => c * 1.8 + 32, convertFtoC: f => (f - 32) / 1.8,
      computeHeatIndex(t, h, f){
        if (f === 0 || f === false) t = t * 1.8 + 32;
        let hi = 0.5 * (t + 61 + (t - 68) * 1.2 + h * 0.094);
        if (hi > 79){ hi = -42.379 + 2.04901523 * t + 10.14333127 * h - 0.22475541 * t * h - 0.00683783 * t * t - 0.05481717 * h * h + 0.00122874 * t * t * h + 0.00085282 * t * h * h - 0.00000199 * t * t * h * h; }
        return f === 0 || f === false ? (hi - 32) / 1.8 : hi;
      }
    });
    return d;
  }
  function KEYPAD(args){
    const map = args[0], rp = args[1], cp = args[2], nr = args[3] || 4, nc = args[4] || 4;
    const keyAt = (r, c) => { const row = Array.isArray(map) ? map[r] : null; if (row) return row[c] || 0; return map ? map[r * nc + c] || 0 : 0; };
    const d = dev({type: 'keypad', rows: nr, cols: nc, rowPins: rp ? Array.from(rp) : [], colPins: cp ? Array.from(cp) : [], q: [], state: 0, held: null});
    d.label = (r, c) => keyAt(r, c);
    d.press = (r, c) => { const k = keyAt(r, c); if (k) d.q.push(k); d.held = k; };
    d.release = () => { d.held = null; };
    Object.assign(d, {
      getKey: () => d.q.length ? d.q.shift() : 0,
      *waitForKey(){ while (!d.q.length){ sleepUntil(nowUs() + 10000); yield 1; } return d.q.shift(); },
      getState: () => d.held ? 1 : 0, isPressed: k => d.held === k ? 1 : 0, setDebounceTime(){}, setHoldTime(){}, keyStateChanged: () => 0, getKeys: () => d.q.length ? 1 : 0
    });
    return d;
  }
  $.lib = {LiquidCrystal: a => LCD(a, false), LiquidCrystal_I2C: a => LCD(a, true), Adafruit_SSD1306: OLED, Servo: SERVO, Adafruit_NeoPixel: NEO, DHT, Keypad: KEYPAD};
  $.lib.Adafruit_NeoPixel.Color = NEO.Color; $.lib.Adafruit_NeoPixel.ColorHSV = NEO.ColorHSV; $.lib.Adafruit_NeoPixel.gamma32 = NEO.gamma32; $.lib.Adafruit_NeoPixel.gamma8 = NEO.gamma8;

  /* ---------- SPI, second serial port, SD card, Timer1 ---------- */
  $.SPI = {order: 1, begin(){ for (const p of [10, 11, 13]) $.pinMode(p, 1); }, end(){}, beginTransaction(s){ if (s) this.order = s.order; }, endTransaction(){}, setClockDivider(){}, setDataMode(){}, setBitOrder(o){ this.order = o; },
    transfer(v){ let r = 0; for (let i = 0; i < 8; i++){ const k = this.order ? 7 - i : i; $.digitalWrite(11, (v >> k) & 1); $.digitalWrite(13, 1); r |= $.digitalRead(12) << k; $.digitalWrite(13, 0); } hooks.shift && hooks.shift(11, 13, this.order, v & 255); rt.t += 2; return r; }, transfer16(v){ return this.transfer(v >> 8) << 8 | this.transfer(v & 255); }};
  $.lib.SPISettings = a => ({clock: a[0] || 4e6, order: a[1] === undefined ? 1 : a[1], mode: a[2] || 0});
  $.lib.SoftwareSerial = a => stream({pins: a, baud: 0, begin(b){ this.baud = b; $.pinMode(a[0], 0); $.pinMode(a[1], 1); }, end(){}, listen: () => 1, isListening: () => 1, overflow: () => 0,
    send(s){ warn(`SoftwareSerial on pins ${a[0]} and ${a[1]}: no device is connected there, so what is sent goes nowhere`); rt.t += s.length * 1e7 / (this.baud || 9600); return s.length; }});
  const card = rt.files = new Map();   // name -> {data: [bytes]}: a memory card that starts empty
  const fname = n => cs(n).replace(/^\/+/, '').toUpperCase();
  const NOFILE = () => stream({ok: () => false, send: () => 0, available: () => 0, read: () => -1, peek: () => -1, close(){}, seek: () => 0, position: () => 0, size: () => 0, name: () => '', isDirectory: () => 0, openNextFile: NOFILE, rewindDirectory(){}});
  function openFile(n, mode){
    n = fname(n); const dir = !n || [...card.keys()].some(k => k.startsWith(n + '/')) || card.get(n) && card.get(n).dir;
    if (dir){ let k = 0; const o = NOFILE(); return Object.assign(o, {ok: () => true, isDirectory: () => 1, name: () => n.split('/').pop() || '/', rewindDirectory(){ k = 0; }, openNextFile(){ const pre = n ? n + '/' : '', l = [...card.keys()].filter(x => x.startsWith(pre) && x !== n && !x.slice(pre.length).includes('/')).sort(); return k < l.length ? openFile(l[k++], 1) : NOFILE(); }}); }
    const wr = mode & 2 || mode === 23; if (!card.has(n)){ if (!wr) return NOFILE(); card.set(n, {data: []}); }
    const f = card.get(n); if (mode & 64) f.data.length = 0; let pos = wr ? f.data.length : 0, open = true;
    const o = stream({ok: () => open, send(s){ if (!open || !wr) return 0; for (let i = 0; i < s.length; i++) f.data[pos++] = s.charCodeAt(i) & 255; rt.t += 20 * s.length; return s.length; },
      available: () => open ? f.data.length - pos : 0, read: () => open && pos < f.data.length ? f.data[pos++] : -1, peek: () => open && pos < f.data.length ? f.data[pos] : -1, close(){ open = false; }, seek(p){ if (p > f.data.length) return 0; pos = p; return 1; }, position: () => pos, size: () => f.data.length, name: () => n.split('/').pop(), isDirectory: () => 0, openNextFile: NOFILE, rewindDirectory(){}});
    o.rx = {get length(){ return f.data.length - pos; }, shift: () => f.data[pos++], get 0(){ return f.data[pos]; }}; o.timeout = 0; return o;
  }
  $.lib.File = NOFILE;
  $.SD = {begin: () => 1, open: (n, m) => openFile(n, m === undefined ? 1 : m), exists: n => card.has(fname(n)) || [...card.keys()].some(k => k.startsWith(fname(n) + '/')) ? 1 : 0, remove: n => card.delete(fname(n)) ? 1 : 0, mkdir: n => { card.set(fname(n), {dir: true, data: []}); return 1; }, rmdir: n => { const k = fname(n); return card.get(k) && card.get(k).dir && ![...card.keys()].some(x => x.startsWith(k + '/')) && card.delete(k) ? 1 : 0; }};
  const T1 = rt.timer1 = {fn: null, per: 1e6, next: 0, on: false};
  $.Timer1 = {initialize(us){ T1.per = Math.max(20, us || 1e6); T1.next = nowUs() + T1.per; T1.on = true; }, setPeriod(us){ T1.per = Math.max(20, us); T1.next = nowUs() + T1.per; }, attachInterrupt(f, us){ if (us) T1.per = Math.max(20, us); T1.fn = f; T1.on = true; T1.next = nowUs() + T1.per; }, detachInterrupt(){ T1.fn = null; },
    start(){ T1.on = true; T1.next = nowUs() + T1.per; }, restart(){ this.start(); }, resume(){ T1.on = true; T1.next = nowUs() + T1.per; }, stop(){ T1.on = false; }, pwm(p, d){ $.analogWrite(p, Math.min(255, d >> 2)); }, setPwmDuty(p, d){ $.analogWrite(p, Math.min(255, d >> 2)); }, disablePwm(p){ $.digitalWrite(p, 0); }};
  let P = null;   // the compiled sketch
  /* ---------- timers 0–2, external and pin-change interrupts and the ADC through their registers ---------- */
  const TM = [0, 1, 2].map(n => ({n, A: n ? 1 : 3, B: n === 1 ? 3 : n ? 4 : 3, ocA: 0, ocB: 0, icr: 0, msk: 0, t0: 0, hold: 0, pins: [[6, 5], [9, 10], [11, 3]][n], last: {}, set: false}));   // as the Arduino core leaves them
  const REG = {EICRA: 0, EIMSK: 0, PCICR: 0, PCMSK0: 0, PCMSK1: 0, PCMSK2: 0, ADMUX: 64, ADCSRA: 135, ADCSRB: 0, ADC: 0}, PCL = {}, VEC = {COMPA: 1, COMPB: 2, OVF: 0};
  const shape = T => { // {tick µs, top, up-down?, CTC?}
    const pre = (T.n === 2 ? [0, 1, 8, 32, 64, 128, 256, 1024] : [0, 1, 8, 64, 256, 1024, 0, 0])[T.B & 7];
    if (T.n === 1){ const m = T.A & 3 | T.B >> 1 & 12, top = [65535, 255, 511, 1023, T.ocA, 255, 511, 1023, T.icr, T.ocA, T.icr, T.ocA, T.icr, 65535, T.icr, T.ocA][m]; return {tick: pre / 16, top, tri: [1, 2, 3, 8, 9, 10, 11].includes(m), ctc: m === 4 || m === 12, max: 65535}; }
    const m = T.A & 3 | T.B >> 1 & 4; return {tick: pre / 16, top: m === 2 || m === 5 || m === 7 ? T.ocA : 255, tri: m === 1 || m === 5, ctc: m === 2, max: 255};
  };
  const cycle = q => q.tri ? Math.max(1, 2 * q.top) : q.top + 1;
  const count = T => { const q = shape(T); if (!q.tick) return T.hold; const c = Math.floor((nowUs() - T.t0) / q.tick) % cycle(q); return q.tri && c > q.top ? 2 * q.top - c : c; };
  const outputs = T => { const q = shape(T); T.pins.forEach((p, i) => { const com = T.A >> (i ? 4 : 6) & 3, oc = i ? T.ocB : T.ocA, P = pins[p]; if (!T.com) T.com = [0, 0];
    if (com >= 2 && q.tick && !q.ctc){ P.pwm = Math.round(255 * Math.min(1, oc / Math.max(1, q.top))); if (com === 3) P.pwm = 255 - P.pwm; }
    else if (com === 1 && q.tick && q.ctc){ P.tone = 1e6 / (2 * (q.top + 1) * q.tick); P.toneEnd = 0; hooks.tone && hooks.tone(p, P.tone); }
    if (T.com[i] && !com){ P.pwm = null; if (P.tone && T.com[i] === 1){ P.tone = 0; hooks.tone && hooks.tone(p, 0); } } T.com[i] = com; }); };
  const change = (T, f) => { const c = count(T); f(); T.set = true; const q = shape(T); T.hold = c; T.t0 = nowUs() - Math.min(c, q.top) * q.tick; T.last = {}; T.from = nowUs(); outputs(T); cut(); };
  // when a timer raises a vector next, in µs
  const due = (T, v) => { const q = shape(T); if (!q.tick) return Infinity; let off;
    if (v === 'OVF'){ if (q.ctc && q.top < q.max) return Infinity; off = [q.tri ? 0 : cycle(q)]; }
    else { const oc = v === 'COMPA' ? T.ocA : T.ocB; if (oc > q.top) return Infinity; off = q.tri && oc && oc < q.top ? [oc, 2 * q.top - oc] : [oc + (q.tri ? 0 : 1)]; }
    const per = cycle(q) * q.tick, from = T.last[v] === undefined ? T.from || 0 : T.last[v]; let best = Infinity;
    for (const c of off){ let t = T.t0 + c * q.tick; if (t <= from + 1e-9) t += Math.floor((from + 1e-9 - t) / per + 1) * per; if (t < best) best = t; } return best; };
  const ISR = () => P && P.isr || {};
  const src = () => { const o = []; for (const T of TM) if (T.msk) for (const v in VEC) if (T.msk >> VEC[v] & 1 && ISR()['TIMER' + T.n + '_' + v]) o.push([T, v]); return o; };
  let anyIsr = null; const nextTimer = () => { if (anyIsr === null) anyIsr = !!Object.keys(ISR()).length; if (!anyIsr || rt.intOff) return Infinity; let m = adcAt; for (const [T, v] of src()) m = Math.min(m, due(T, v)); return m; };
  let adcAt = Infinity; const convert = () => { REG.ADC = $.analogRead(REG.ADMUX & 15); if (REG.ADCSRA & 8 && ISR().ADC) adcAt = nowUs() + 104; };
  const vtick = () => { for (let k = 0; k < 2000 && !rt.intOff && !rt.error; k++){ const t = nextTimer(); if (t > rt.t) return;
    if (adcAt === t){ adcAt = Infinity; runISR({fn: ISR().ADC}); if (REG.ADCSRA & 32 && REG.ADCSRA & 64 && adcAt === Infinity) convert(); continue; }
    for (const [T, v] of src()) if (due(T, v) === t){ T.last[v] = t; runISR({fn: ISR()['TIMER' + T.n + '_' + v]}); break; } } };
  const late = () => { for (const [T, v] of src()) if (due(T, v) < nowUs()){ T.last[v] = nowUs(); runISR({fn: ISR()['TIMER' + T.n + '_' + v]}); } };   // one flag per vector waits while interrupts are off
  $.interrupts = () => { if (!rt.intOff) return; rt.intOff = false; if (P) late(); cut(); };
  function ext(){ [2, 3].forEach((pin, i) => { const fn = ISR()['INT' + i]; if (REG.EIMSK >> i & 1 && fn){ rt.isr[pin] = {fn, mode: REG.EICRA >> 2 * i & 3, reg: true}; rt.isrLevel[pin] = level(pin); } else if (rt.isr[pin] && rt.isr[pin].reg) delete rt.isr[pin]; }); }
  const pcPins = () => { const o = []; [[8, 6], [14, 6], [0, 8]].forEach(([lo, n], g) => { if (REG.PCICR >> g & 1 && ISR()['PCINT' + g]) for (let i = 0; i < n; i++) if (REG['PCMSK' + g] >> i & 1) o.push([lo + i, g]); }); return o; };
  const inputs0 = rt.inputChanged; rt.inputChanged = () => { inputs0(); const hit = new Set(); for (const [p, g] of pcPins()){ const l = level(p); if (PCL[p] !== undefined && PCL[p] !== l) hit.add(g); PCL[p] = l; } if (!rt.intOff) hit.forEach(g => runISR({fn: ISR()['PCINT' + g]})); };
  function sfr(n, v){
    const w = v !== undefined, T = TM[+(/\d/.exec(n) || [])[0]] || TM[0];
    if (/^(TCCR|OCR|TCNT|TIMSK|ICR)/.test(n)){
      const k = n.replace(/^TCCR\dA$/, 'A').replace(/^TCCR\dB$/, 'B').replace(/^OCR\d/, 'oc').replace(/^ICR1$/, 'icr').replace(/^TIMSK\d$/, 'msk');
      if (n === 'TCCR1C') return 0;
      if (/^TCNT/.test(n)){ if (w){ const q = shape(T); T.hold = v; T.t0 = nowUs() - v * q.tick; T.last = {}; T.from = nowUs(); } return w ? v : count(T); }
      if (w){ if (k === 'msk'){ T.msk = v; T.last = {}; T.from = nowUs(); cut(); } else if (T.n === 0 && k !== 'ocA' && k !== 'ocB' && v !== T[k]){ warn('timer 0 runs millis() and delay(): changing it would upset them on a real board'); change(T, () => { T[k] = v; }); } else if (v !== T[k]) change(T, () => { T[k] = v; }); }
      return T[k];
    }
    if (n === 'SREG'){ if (w){ if (v & 128) $.interrupts(); else rt.intOff = true; } return rt.intOff ? 0 : 128; }
    if (/^ADC[LH]?$/.test(n)){ const x = REG.ADMUX & 32 ? REG.ADC << 6 : REG.ADC; return n === 'ADC' ? x : n === 'ADCL' ? x & 255 : x >> 8; }
    if (!w) return REG[n] || 0;
    REG[n] = v;
    if (n === 'EICRA' || n === 'EIMSK') ext();
    else if (n === 'PCICR' || /^PCMSK/.test(n)){ for (const k in PCL) delete PCL[k]; for (const [p] of pcPins()) PCL[p] = level(p); }
    else if (n === 'ADCSRA' && v & 64){ if (v & 128){ convert(); if (!(v & 8 && ISR().ADC)) rt.t += 104; } if (!(v & 32)) REG[n] &= ~64; }
    return v;
  }
  const tick = () => { vtick(); for (let k = 0; k < 1000 && T1.on && T1.fn && !rt.intOff && T1.next <= rt.t; k++){ T1.next += T1.per; runISR(T1); } if (T1.on && T1.next < rt.t) T1.next = rt.t + T1.per; };

  const nextIrq = () => Math.min(T1.on && T1.fn ? T1.next : Infinity, nextTimer());

  /* ---------- running ---------- */
  function fail(e){
    if (rt.error) return;
    let msg = e && e.message || String(e);
    if (/of null|of undefined|null \(/.test(msg) && e instanceof TypeError) msg = 'a null pointer was used, or an index outside an array';
    if (e instanceof RangeError && /call stack/i.test(msg)) msg = 'the sketch ran out of memory (stack overflow): a function keeps calling itself';
    rt.error = 'runtime error: ' + msg; rt.done = true;
    hooks.error && hooks.error(rt.error);
  }
  let gen = null, phase = 'setup';
  try { P = prog.make($); } catch (e){ fail(e); }
  rt.phase = () => phase;
  // run until the virtual clock passes `target` µs, or until `capMs` of real time is used
  rt.runUntil = (target, capMs) => {
    if (!P || rt.done) return;
    const t0 = now(); capMs = capMs === undefined ? Infinity : capMs;
    for (;;){
      if (rt.done) return;
      if (sleeping && nextIrq() <= Math.min(wake, target)){ rt.t = Math.max(rt.t, nextIrq()); tick(); continue; }
      if (sleeping){ if (wake > target){ rt.t = Math.max(rt.t, target); return; } rt.t = Math.max(rt.t, wake); sleeping = false; }
      if (rt.t >= target) return;
      if (!gen) gen = phase === 'setup' ? P.setup() : P.loop();
      $.b = sl = Math.max(1, Math.min(SLICE, Math.ceil(nextIrq() - rt.t)));
      let r;
      try { r = gen.next(); } catch (e){ fail(e); return; }
      rt.t += sl - $.b; $.b = sl = SLICE;
      if (nextIrq() <= rt.t) tick();
      if (r.done){ gen = null; if (phase === 'setup') phase = 'loop'; else rt.loops++; rt.t += 6; }
      for (let p = 0; p < 20; p++) if (pins[p].tone && pins[p].toneEnd && rt.t >= pins[p].toneEnd){ pins[p].tone = 0; hooks.tone && hooks.tone(p, 0); }
      if (now() - t0 > capMs) return;
    }
  };
  rt.runFor = (us, capMs) => rt.runUntil(rt.t + us, capMs);
  rt.stop = () => { rt.done = true; };
  // brightness 0..1 a pin gives an LED, and whether it is driven at all
  rt.pinOut = p => { const P = pins[p]; if (!P || P.mode !== 1) return null; return P.pwm !== null ? P.pwm / 255 : P.out; };
  rt.level = level;
  return rt;
}
return {create, FONT, glyph, fmt, ff, cs, sprintf, SLICE, PWM, Ptr};
});
