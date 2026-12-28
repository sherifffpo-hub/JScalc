/* Developer tools engine (no DOM, runs in Node too): programmer calculator, IEEE 754 / Q format,
   encoders, checksums and hashes, embedded helpers (ADC, divider, timers, UART, LED, I²C) and code generators
   (expressions -> Python / C / MATLAB / JavaScript, logic circuits -> Verilog / VHDL / C, circuits -> SPICE). */
(function(root){
'use strict';

/* ======================================================================
   Programmer calculator: integer expressions on a fixed word size
   ====================================================================== */
const B = BigInt;
const mask = w => (1n << B(w)) - 1n;
const wrap = (x, w) => { const m = 1n << B(w); return ((x % m) + m) % m; };           // unsigned bits
const toSigned = (u, w) => (u >= (1n << B(w - 1)) ? u - (1n << B(w)) : u);
const bitLen = x => (x < 0n ? -x : x).toString(2).length;

function parseInteger(s){
  s = String(s).trim().replace(/[_\s]/g, '').toLowerCase();
  let neg = false; if (s.startsWith('-')){ neg = true; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  let n;
  if (/^0x[0-9a-f]+$/.test(s) || /^0b[01]+$/.test(s) || /^0o[0-7]+$/.test(s)) n = B(s);
  else if (/^[0-9a-f]+h$/.test(s)) n = B('0x' + s.slice(0, -1));                        // 2Ah (assembler style)
  else if (/^\d+$/.test(s)) n = B(s);
  else throw new Error('Not an integer: ' + s);
  return neg ? -n : n;
}

// tokens: numbers, char literals, names, operators
function lex(src){
  const t = [], re = /\s*(0x[0-9a-f_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*|'(?:\\.|[^'])'|[a-z_][a-z0-9_]*|>>>|<<|>>|\*\*|[-+*/%&|^~!(),])/iy;
  let m, i = 0;
  src = String(src).replace(/[×]/g, '*').replace(/[÷]/g, '/').replace(/[−]/g, '-');
  while (i < src.length){
    re.lastIndex = i; m = re.exec(src);
    if (!m){ if (/^\s*$/.test(src.slice(i))) break; throw new Error(`Unexpected "${src.slice(i).trim()[0]}"`); }
    i = re.lastIndex; t.push(m[1]);
  }
  return t;
}
const WORDS = {and: '&', or: '|', xor: '^', not: '~', shl: '<<', shr: '>>', mod: '%'};
const FUNCS = ['rol', 'ror', 'popcnt', 'clz', 'ctz', 'bswap', 'rev', 'abs', 'min', 'max', 'parity', 'bit', 'set', 'clr', 'tog'];
/* evaluate with C precedence; every intermediate result wraps to w bits */
function progEval(src, w = 32, signed = true){
  const T = lex(src).map(x => WORDS[x.toLowerCase()] || x); let p = 0, over = false, ovf = false;
  const W = B(w), M = mask(w);
  const S = u => signed ? toSigned(u, w) : u;                      // value as the program sees it
  const U = x => wrap(x, w);
  const C = x => { const u = wrap(x, w); if (S(u) !== x) ovf = true; return u; };   // arithmetic: notes when the true result does not fit
  const peek = () => T[p], take = x => { if (T[p] !== x) throw new Error(`Expected "${x}"`); p++; };
  const lit = s => {
    if (s[0] === "'"){ const c = s.slice(1, -1); const ch = c[0] === '\\' ? ({n: 10, t: 9, r: 13, 0: 0, '\\': 92, "'": 39}[c[1]] ?? c.charCodeAt(1)) : c.codePointAt(0); return B(ch); }
    const v = parseInteger(s); if (v > M) over = true; return v;
  };
  const prim = () => {
    const k = peek(); if (k == null) throw new Error('The expression ended too soon');
    if (k === '('){ p++; const v = expr(0); take(')'); return v; }
    if (/^[a-z_]/i.test(k)){
      const f = k.toLowerCase(); p++;
      if (!FUNCS.includes(f)) throw new Error(`Unknown name "${k}" (functions: ${FUNCS.join(', ')})`);
      take('('); const a = [expr(0)]; while (peek() === ','){ p++; a.push(expr(0)); } take(')');
      return fn(f, a);
    }
    p++; return U(lit(k));
  };
  const fn = (f, a) => {
    const x = a[0], n = a[1] != null ? Number(((S(a[1]) % W) + W) % W) : 1;
    const bits = u => u.toString(2).split('').filter(c => c === '1').length;
    switch (f){
      case 'rol': return U((x << B(n)) | (x >> (W - B(n))));
      case 'ror': return U((x >> B(n)) | (x << (W - B(n))));
      case 'popcnt': return B(bits(x));
      case 'parity': return B(bits(x) & 1);
      case 'clz': return x === 0n ? W : W - B(x.toString(2).length);
      case 'ctz': { if (x === 0n) return W; let c = 0n, y = x; while (!(y & 1n)){ y >>= 1n; c++; } return c; }
      case 'bswap': { if (w % 8) throw new Error('bswap needs a whole number of bytes'); let r = 0n; for (let i = 0; i < w / 8; i++) r = (r << 8n) | ((x >> B(8 * i)) & 0xFFn); return r; }
      case 'rev': return B('0b' + (x.toString(2).padStart(w, '0').split('').reverse().join('') || '0'));
      case 'abs': return U(S(x) < 0n ? -S(x) : S(x));
      case 'min': return S(x) <= S(a[1]) ? x : a[1];
      case 'max': return S(x) >= S(a[1]) ? x : a[1];
      case 'bit': return (x >> B(n)) & 1n;
      case 'set': return U(x | (1n << B(n)));
      case 'clr': return U(x & ~(1n << B(n)));
      case 'tog': return U(x ^ (1n << B(n)));
    }
  };
  const unary = () => {
    const k = peek();
    if (k === '-'){ p++; return C(-S(unary())); }
    if (k === '+'){ p++; return unary(); }
    if (k === '~'){ p++; return U(~unary()); }
    if (k === '!'){ p++; return unary() === 0n ? 1n : 0n; }
    return power();
  };
  const power = () => { const b = prim(); if (peek() === '**'){ p++; const e = S(unary()); if (e < 0n) throw new Error('Negative power'); if (e > 4096n) throw new Error('Power too large'); return C(S(b) ** e); } return b; };
  const BIN = {'*': 6, '/': 6, '%': 6, '+': 5, '-': 5, '<<': 4, '>>': 4, '>>>': 4, '&': 3, '^': 2, '|': 1};
  const apply = (o, a, b) => {
    const sa = S(a), sb = S(b);
    switch (o){
      case '*': return C(sa * sb);
      case '/': if (b === 0n) throw new Error('Division by zero'); return U(sa / sb);       // BigInt division truncates toward zero, like C
      case '%': if (b === 0n) throw new Error('Division by zero'); return U(sa % sb);
      case '+': return C(sa + sb);
      case '-': return C(sa - sb);
      case '<<': return sb >= W ? 0n : U(a << sb);
      case '>>': if (sb >= W) return signed && sa < 0n ? M : 0n; return U(signed ? sa >> sb : a >> sb);   // arithmetic when signed
      case '>>>': return sb >= W ? 0n : a >> sb;
      case '&': return a & b;
      case '^': return a ^ b;
      case '|': return a | b;
    }
  };
  function expr(minP){
    let a = unary();
    for (;;){
      const o = peek(), pr = BIN[o];
      if (pr == null || pr < minP) break;
      p++; const b = expr(pr + 1); a = apply(o, a, b);
    }
    return a;
  }
  if (!T.length) throw new Error('Type a number or an expression');
  const r = expr(0);
  if (p < T.length) throw new Error(`Unexpected "${T[p]}"`);
  return {u: r, s: toSigned(r, w), w, signed, over, ovf};
}
function progFormat(u, w){
  const g = (s, k) => s.replace(new RegExp(`(\\d|[A-F])(?=((\\d|[A-F]){${k}})+$)`, 'g'), '$1 ');
  const bin = u.toString(2).padStart(w, '0'), hex = u.toString(16).toUpperCase().padStart(w / 4, '0');
  const bytes = []; for (let i = w / 8 - 1; i >= 0; i--) bytes.push(Number((u >> B(8 * i)) & 0xFFn));
  return {hex, hexg: g(hex, 4), oct: u.toString(8), bin, bing: bin.replace(/(.{4})(?=.)/g, '$1 '), dec: u.toString(), sdec: toSigned(u, w).toString(),
    bytesBE: bytes, bytesLE: [...bytes].reverse(), ascii: bytes.map(b => b >= 32 && b < 127 ? String.fromCharCode(b) : '·').join(''),
    pop: bin.split('').filter(c => c === '1').length};
}

/* ======================================================================
   IEEE 754 (half, single, double) and Q fixed point
   ====================================================================== */
const FMT = {16: {e: 5, m: 10, bias: 15, name: 'half (binary16)'}, 32: {e: 8, m: 23, bias: 127, name: 'single (binary32, float)'}, 64: {e: 11, m: 52, bias: 1023, name: 'double (binary64)'}};
const dv = new DataView(new ArrayBuffer(8));
function f16FromNumber(x){ // round to nearest even, from the double
  dv.setFloat64(0, x); const hi = dv.getUint32(0), lo = dv.getUint32(4);
  const s = hi >>> 31, e = (hi >>> 20) & 0x7FF; let mant = (B(hi & 0xFFFFF) << 32n) | B(lo);
  if (e === 0x7FF) return (s << 15) | 0x7C00 | (mant ? 0x200 : 0);
  let E = e - 1023 + 15;
  if (e === 0 && mant === 0n) return s << 15;
  let full = (1n << 52n) | mant; // 53 bits
  if (e === 0) full = mant;       // double subnormal: far below half range
  let shift = 42;                 // keep 11 bits (1 + 10)
  if (E <= 0){ shift += 1 - E; E = 0; }
  if (shift > 60) return s << 15;
  let q = full >> B(shift); const rem = full & ((1n << B(shift)) - 1n), half = 1n << B(shift - 1);
  if (rem > half || (rem === half && (q & 1n))) q += 1n;
  if (E === 0){ if (q >= 1024n) return (s << 15) | (1 << 10) | Number(q - 1024n); return (s << 15) | Number(q); } // subnormal (or rounded up to normal)
  if (q >= 2048n){ q >>= 1n; E += 1; }
  if (E >= 31) return (s << 15) | 0x7C00;
  return (s << 15) | (E << 10) | Number(q - 1024n);
}
function f16ToNumber(h){ const s = h >> 15 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; if (e === 0) return s * m * 2 ** -24; if (e === 31) return m ? NaN : s * Infinity; return s * (1 + m / 1024) * 2 ** (e - 15); }
function bitsOf(x, w){
  if (w === 16) return B(f16FromNumber(x));
  if (w === 32){ dv.setFloat32(0, x); return B(dv.getUint32(0)); }
  dv.setFloat64(0, x); return (B(dv.getUint32(0)) << 32n) | B(dv.getUint32(4));
}
function numberOf(bits, w){
  if (w === 16) return f16ToNumber(Number(bits));
  if (w === 32){ dv.setUint32(0, Number(bits)); return dv.getFloat32(0); }
  dv.setUint32(0, Number(bits >> 32n)); dv.setUint32(4, Number(bits & 0xFFFFFFFFn)); return dv.getFloat64(0);
}
// exact decimal of M·2^E (M, E BigInt / number)
function exactDecimal(M, E, maxDigits = 80){
  const neg = M < 0n; if (neg) M = -M;
  let s;
  if (E >= 0) s = (M << B(E)).toString();
  else { const k = -E, n = (M * 5n ** B(k)).toString().padStart(k + 1, '0'); s = n.slice(0, n.length - k) + '.' + n.slice(n.length - k); s = s.replace(/\.?0+$/, ''); }
  let cut = false;
  const sig = s.replace('.', '').replace(/^0+/, '');
  if (sig.length > maxDigits){ // keep maxDigits significant digits
    const i0 = s.search(/[1-9]/); let cnt = 0, j = i0;
    for (; j < s.length && cnt < maxDigits; j++) if (s[j] !== '.') cnt++;
    if (s.indexOf('.') > j || s.indexOf('.') < 0){ /* integer part longer than maxDigits: keep it */ }
    else { s = s.slice(0, j); cut = true; }
  }
  return (neg ? '-' : '') + s + (cut ? '…' : '');
}
// decimal string -> exact rational {n, d} (BigInt)
function decRational(str){
  const m = String(str).trim().replace(/[−]/g, '-').match(/^([-+]?)(\d*)(?:\.(\d*))?(?:e([-+]?\d+))?$/i);
  if (!m || (!m[2] && !m[3])) return null;
  const digits = (m[2] || '') + (m[3] || ''), sc = (m[3] || '').length - (m[4] ? +m[4] : 0);
  let n = B(digits || '0'); if (m[1] === '-') n = -n;
  return sc >= 0 ? {n, d: 10n ** B(sc)} : {n: n * 10n ** B(-sc), d: 1n};
}
function ratToNumber(n, d){
  if (n === 0n) return 0; const neg = (n < 0n) !== (d < 0n); if (n < 0n) n = -n; if (d < 0n) d = -d;
  const sh = n.toString(2).length - d.toString(2).length - 64;
  const q = sh > 0 ? n / (d << B(sh)) : (n << B(-sh)) / d;
  const r = Number(q) * 2 ** sh; return neg ? -r : r;
}
function ieee(input, w = 32){
  const F = FMT[w]; let x, bits, src = String(input).trim();
  if (/^0x[0-9a-f]+$/i.test(src.replace(/[\s_]/g, ''))){ bits = B(src.replace(/[\s_]/g, '')) & mask(w); x = numberOf(bits, w); }
  else {
    const t = src.toLowerCase();
    x = t === 'inf' || t === '+inf' || t === 'infinity' ? Infinity : t === '-inf' || t === '-infinity' ? -Infinity : t === 'nan' ? NaN : Number(src.replace(/[−]/g, '-'));
    if (Number.isNaN(x) && t !== 'nan') throw new Error('Type a decimal number (e.g. 0.1, -2.5e-3), inf, nan, or hex bits like 0x3DCCCCCD');
    bits = bitsOf(x, w);
  }
  const s = Number(bits >> B(w - 1)), er = Number((bits >> B(F.m)) & B((1 << F.e) - 1)), mr = bits & ((1n << B(F.m)) - 1n);
  const maxE = (1 << F.e) - 1;
  const cls = er === maxE ? (mr ? 'NaN' : 'infinity') : er === 0 ? (mr ? 'subnormal' : 'zero') : 'normal';
  const stored = numberOf(bits, w);
  let M = 0n, E = 0;
  if (cls === 'normal'){ M = (1n << B(F.m)) | mr; E = er - F.bias - F.m; }
  else if (cls === 'subnormal'){ M = mr; E = 1 - F.bias - F.m; }
  if (s) M = -M;
  const exact = cls === 'normal' || cls === 'subnormal' ? exactDecimal(M, E) : cls === 'zero' ? (s ? '-0' : '0') : cls === 'NaN' ? 'NaN' : (s ? '-∞' : '+∞');
  let err = null, rel = null;
  const r = decRational(src);
  if (r && (cls === 'normal' || cls === 'subnormal' || cls === 'zero')){
    // stored − input, exactly
    const sn = E >= 0 ? M << B(E) : M, sd = E >= 0 ? 1n : 1n << B(-E);
    const dn = sn * r.d - r.n * sd, dd = sd * r.d;
    err = ratToNumber(dn, dd); rel = r.n === 0n ? 0 : ratToNumber(dn * r.d, dd * r.n);
  }
  const ulpE = cls === 'normal' ? er - F.bias - F.m : 1 - F.bias - F.m;
  const ulp = cls === 'normal' || cls === 'subnormal' || cls === 'zero' ? 2 ** ulpE : NaN;
  const next = cls === 'NaN' ? NaN : numberOf(s ? (bits === (1n << B(w - 1)) ? 1n : bits - 1n) : (cls === 'infinity' ? bits : bits + 1n), w);
  const prev = cls === 'NaN' ? NaN : numberOf(s ? (cls === 'infinity' ? bits : bits + 1n) : (bits === 0n ? (1n << B(w - 1)) | 1n : bits - 1n), w);
  return {w, name: F.name, x, bits, hex: bits.toString(16).toUpperCase().padStart(w / 4, '0'), sign: s, expRaw: er, exp: cls === 'normal' ? er - F.bias : cls === 'subnormal' ? 1 - F.bias : null,
    mant: mr, mantBin: mr.toString(2).padStart(F.m, '0'), eBits: er.toString(2).padStart(F.e, '0'), F, cls, stored, exact, err, rel, ulp, next, prev,
    bytesBE: Array.from({length: w / 8}, (_, i) => Number((bits >> B(w - 8 - 8 * i)) & 0xFFn))};
}
const ieeeLimits = w => { const F = FMT[w]; return {max: (2 - 2 ** -F.m) * 2 ** F.bias, minNormal: 2 ** (1 - F.bias), minSub: 2 ** (1 - F.bias - F.m), eps: 2 ** -F.m, digits: (F.m + 1) * Math.log10(2)}; };
/* Q format: signed Qm.n uses 1 + m + n bits (TI convention, Q15 = Q0.15); unsigned UQm.n uses m + n bits */
function qfmt(x, m, n, signed = true, round = 'nearest'){
  const bits = (signed ? 1 : 0) + m + n; if (bits < 1 || bits > 64) throw new Error('Total width must be 1…64 bits');
  const lsb = 2 ** -n, maxI = signed ? 2 ** (m + n) - 1 : 2 ** (m + n) - 1, minI = signed ? -(2 ** (m + n)) : 0;
  let raw = x / lsb; raw = round === 'floor' ? Math.floor(raw) : round === 'trunc' ? Math.trunc(raw) : Math.round(raw);
  let sat = false; if (raw > maxI){ raw = maxI; sat = true; } if (raw < minI){ raw = minI; sat = true; }
  const u = wrap(B(raw), bits), back = raw * lsb;
  return {bits, raw, hex: u.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0'), bin: u.toString(2).padStart(bits, '0'), back, err: back - x, lsb, min: minI * lsb, max: maxI * lsb, sat};
}
function qFromRaw(rawStr, m, n, signed = true){
  const bits = (signed ? 1 : 0) + m + n; let v = wrap(parseInteger(rawStr), bits);
  const s = signed ? toSigned(v, bits) : v; return {raw: Number(s), value: Number(s) * 2 ** -n, bits};
}

/* ======================================================================
   Text encodings
   ====================================================================== */
const enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null, dec = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', {fatal: false}) : null;
const utf8 = s => Array.from(enc.encode(String(s)));
const fromUtf8 = b => dec.decode(new Uint8Array(b));
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64encode(bytes, url = false){
  let s = '';
  for (let i = 0; i < bytes.length; i += 3){
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2], n = (a << 16) | ((b || 0) << 8) | (c || 0);
    s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (b == null ? '=' : B64[n >> 6 & 63]) + (c == null ? '=' : B64[n & 63]);
  }
  return url ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
}
function b64decode(s){
  s = String(s).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('Not Base64: only A–Z a–z 0–9 + / = (or - _ for Base64URL)');
  s = s.replace(/=+$/, ''); if (s.length % 4 === 1) throw new Error('Not Base64: the length is wrong');
  const out = []; let buf = 0, nb = 0;
  for (const ch of s){ buf = (buf << 6) | B64.indexOf(ch); nb += 6; if (nb >= 8){ nb -= 8; out.push((buf >> nb) & 255); } }
  return out;
}
function hexToBytes(s){
  s = String(s).replace(/0x/gi, '').replace(/[\s,:;-]/g, '');
  if (/[^0-9a-f]/i.test(s)) throw new Error('Hex bytes only: 0–9 A–F (spaces, commas or 0x are fine)');
  if (s.length % 2) throw new Error('Odd number of hex digits (each byte is 2 digits)');
  const o = []; for (let i = 0; i < s.length; i += 2) o.push(parseInt(s.slice(i, i + 2), 16)); return o;
}
const bytesToHex = (b, sep = ' ') => b.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(sep);
function hexdump(b){
  const L = [];
  for (let i = 0; i < b.length; i += 16){
    const row = b.slice(i, i + 16);
    L.push(i.toString(16).padStart(8, '0') + '  ' + bytesToHex(row).padEnd(47, ' ') + '  |' + row.map(x => x >= 32 && x < 127 ? String.fromCharCode(x) : '.').join('') + '|');
  }
  return L.join('\n');
}
const HTML_E = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const htmlEscape = s => String(s).replace(/[&<>"']/g, c => HTML_E[c]);
function htmlUnescape(s){
  const N = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', deg: '°', micro: 'µ', ohm: 'Ω', pi: 'π'};
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (N[e.toLowerCase()] ?? m));
}
function codepoints(s){
  return Array.from(String(s)).map(ch => {
    const cp = ch.codePointAt(0), u8 = utf8(ch), u16 = []; for (let i = 0; i < ch.length; i++) u16.push(ch.charCodeAt(i));
    return {ch, cp, u: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'), utf8: bytesToHex(u8), utf16: u16.map(x => x.toString(16).toUpperCase().padStart(4, '0')).join(' '), esc: cp > 0xFFFF ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, '0')}`};
  });
}
const CTRL = ['NUL','SOH','STX','ETX','EOT','ENQ','ACK','BEL','BS','HT','LF','VT','FF','CR','SO','SI','DLE','DC1','DC2','DC3','DC4','NAK','SYN','ETB','CAN','EM','SUB','ESC','FS','GS','RS','US'];
const asciiName = c => c < 32 ? CTRL[c] : c === 32 ? 'SP' : c === 127 ? 'DEL' : String.fromCharCode(c);

/* ======================================================================
   Checksums and hashes
   ====================================================================== */
const reflect = (x, w) => { let r = 0; for (let i = 0; i < w; i++){ r = (r << 1) | (x & 1); x >>>= 1; } return r >>> 0; };
// Rocksoft model, width 8…32
function crc(bytes, P){
  const w = P.w, top = 2 ** (w - 1), M = w === 32 ? 0xFFFFFFFF : (1 << w) - 1;
  let c = P.init >>> 0;
  for (let b of bytes){
    if (P.refin) b = reflect(b, 8);
    c = (c ^ (w >= 8 ? (b << (w - 8)) >>> 0 : b)) >>> 0;
    for (let k = 0; k < 8; k++){ const hi = c >= top; c = ((c * 2) % (2 ** w)); if (hi) c = (c ^ P.poly) >>> 0; }
    c = (c & M) >>> 0;
  }
  if (P.refout) c = reflect(c, w);
  return ((c ^ P.xorout) & M) >>> 0;
}
const CRCS = [
  {name: 'CRC-8 (SMBus)', w: 8, poly: 0x07, init: 0, refin: false, refout: false, xorout: 0, check: 0xF4},
  {name: 'CRC-8/MAXIM (1-Wire)', w: 8, poly: 0x31, init: 0, refin: true, refout: true, xorout: 0, check: 0xA1},
  {name: 'CRC-8/AUTOSAR', w: 8, poly: 0x2F, init: 0xFF, refin: false, refout: false, xorout: 0xFF, check: 0xDF},
  {name: 'CRC-16/MODBUS', w: 16, poly: 0x8005, init: 0xFFFF, refin: true, refout: true, xorout: 0, check: 0x4B37, le: true},
  {name: 'CRC-16/ARC (IBM)', w: 16, poly: 0x8005, init: 0, refin: true, refout: true, xorout: 0, check: 0xBB3D},
  {name: 'CRC-16/CCITT-FALSE', w: 16, poly: 0x1021, init: 0xFFFF, refin: false, refout: false, xorout: 0, check: 0x29B1},
  {name: 'CRC-16/XMODEM', w: 16, poly: 0x1021, init: 0, refin: false, refout: false, xorout: 0, check: 0x31C3},
  {name: 'CRC-16/KERMIT', w: 16, poly: 0x1021, init: 0, refin: true, refout: true, xorout: 0, check: 0x2189},
  {name: 'CRC-16/USB', w: 16, poly: 0x8005, init: 0xFFFF, refin: true, refout: true, xorout: 0xFFFF, check: 0xB4C8},
  {name: 'CRC-32 (Ethernet, ZIP)', w: 32, poly: 0x04C11DB7, init: 0xFFFFFFFF, refin: true, refout: true, xorout: 0xFFFFFFFF, check: 0xCBF43926},
  {name: 'CRC-32C (Castagnoli)', w: 32, poly: 0x1EDC6F41, init: 0xFFFFFFFF, refin: true, refout: true, xorout: 0xFFFFFFFF, check: 0xE3069283},
  {name: 'CRC-32/MPEG-2', w: 32, poly: 0x04C11DB7, init: 0xFFFFFFFF, refin: false, refout: false, xorout: 0, check: 0x0376E6E7}
];
function adler32(b){ let a = 1, s = 0; for (const x of b){ a = (a + x) % 65521; s = (s + a) % 65521; } return ((s << 16) | a) >>> 0; }
function fletcher16(b){ let a = 0, s = 0; for (const x of b){ a = (a + x) % 255; s = (s + a) % 255; } return (s << 8) | a; }
const sum8 = b => b.reduce((s, x) => (s + x) & 255, 0);
const xor8 = b => b.reduce((s, x) => s ^ x, 0);
const lrc = b => (-sum8(b)) & 255;            // Modbus ASCII LRC, Intel HEX record checksum
function inet16(b){ let s = 0; for (let i = 0; i < b.length; i += 2) s += (b[i] << 8) | (b[i + 1] || 0); while (s >> 16) s = (s & 0xFFFF) + (s >> 16); return (~s) & 0xFFFF; } // RFC 1071
// ---- MD5, SHA-1, SHA-256 (byte arrays -> hex) ----
function md5(bytes){
  const K = [], S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
  const m = bytes.slice(), bl = bytes.length * 8; m.push(0x80); while (m.length % 64 !== 56) m.push(0);
  for (let i = 0; i < 8; i++) m.push(Math.floor(bl / 2 ** (8 * i)) & 255);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < m.length; o += 64){
    const W = []; for (let i = 0; i < 16; i++) W[i] = m[o + 4 * i] | (m[o + 4 * i + 1] << 8) | (m[o + 4 * i + 2] << 16) | (m[o + 4 * i + 3] << 24);
    let A = a0, Bb = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++){
      let F, g;
      if (i < 16){ F = (Bb & C) | (~Bb & D); g = i; } else if (i < 32){ F = (D & Bb) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48){ F = Bb ^ C ^ D; g = (3 * i + 5) % 16; } else { F = C ^ (Bb | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + W[g]) | 0; A = D; D = C; C = Bb; Bb = (Bb + ((F << S[i]) | (F >>> (32 - S[i])))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + Bb) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  return [a0, b0, c0, d0].map(x => [0, 1, 2, 3].map(i => ((x >>> (8 * i)) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
function padBE(bytes){ const m = bytes.slice(), bl = bytes.length * 8; m.push(0x80); while (m.length % 64 !== 56) m.push(0); for (let i = 7; i >= 0; i--) m.push(Math.floor(bl / 2 ** (8 * i)) & 255); return m; }
const rotr = (x, n) => (x >>> n) | (x << (32 - n)), rotl = (x, n) => (x << n) | (x >>> (32 - n));
const hex32 = x => (x >>> 0).toString(16).padStart(8, '0');
function sha1(bytes){
  const m = padBE(bytes); let h = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0];
  for (let o = 0; o < m.length; o += 64){
    const W = []; for (let i = 0; i < 16; i++) W[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
    for (let i = 16; i < 80; i++) W[i] = rotl(W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++){
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
      const t = (rotl(a, 5) + f + e + k + W[i]) | 0; e = d; d = c; c = rotl(b, 30); b = a; a = t;
    }
    h = h.map((x, i) => (x + [a, b, c, d, e][i]) | 0);
  }
  return h.map(hex32).join('');
}
const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function sha256(bytes){
  const m = padBE(bytes); let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  for (let o = 0; o < m.length; o += 64){
    const W = []; for (let i = 0; i < 16; i++) W[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
    for (let i = 16; i < 64; i++){ const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++){
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K256[i] + W[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h = h.map((x, i) => (x + [a, b, c, d, e, f, g, hh][i]) | 0);
  }
  return h.map(hex32).join('');
}

/* ======================================================================
   Embedded helpers
   ====================================================================== */
const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
const E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
const E96 = [1.00, 1.02, 1.05, 1.07, 1.10, 1.13, 1.15, 1.18, 1.21, 1.24, 1.27, 1.30, 1.33, 1.37, 1.40, 1.43, 1.47, 1.50, 1.54, 1.58, 1.62, 1.65, 1.69, 1.74, 1.78, 1.82, 1.87, 1.91, 1.96, 2.00, 2.05, 2.10, 2.15, 2.21, 2.26, 2.32, 2.37, 2.43, 2.49, 2.55, 2.61, 2.67, 2.74, 2.80, 2.87, 2.94, 3.01, 3.09, 3.16, 3.24, 3.32, 3.40, 3.48, 3.57, 3.65, 3.74, 3.83, 3.92, 4.02, 4.12, 4.22, 4.32, 4.42, 4.53, 4.64, 4.75, 4.87, 4.99, 5.11, 5.23, 5.36, 5.49, 5.62, 5.76, 5.90, 6.04, 6.19, 6.34, 6.49, 6.65, 6.81, 6.98, 7.15, 7.32, 7.50, 7.68, 7.87, 8.06, 8.25, 8.45, 8.66, 8.87, 9.09, 9.31, 9.53, 9.76];
const SERIES = {E12, E24, E96};
const clean = x => +x.toPrecision(12);
function seriesValues(name, lo = 10, hi = 10e6){ const S = SERIES[name] || E24, o = []; for (let d = 1; d <= 1e7; d *= 10) S.forEach(v => { const r = clean(v * d); if (r >= lo && r <= hi) o.push(r); }); return o; }
function nearestE(x, name = 'E24', dir = 0){ // dir: 0 nearest (log), 1 next above or equal, -1 next below or equal
  if (!(x > 0)) return NaN;
  const d = 10 ** Math.floor(Math.log10(x)), cand = [];
  [d / 10, d, d * 10].forEach(k => (SERIES[name] || E24).forEach(v => cand.push(clean(v * k))));
  cand.sort((a, b) => a - b);
  if (dir > 0) return cand.find(v => v >= x * (1 - 1e-9));
  if (dir < 0) return [...cand].reverse().find(v => v <= x * (1 + 1e-9));
  return cand.reduce((b, v) => Math.abs(Math.log(v / x)) < Math.abs(Math.log(b / x)) ? v : b);
}
/* ADC / DAC: full scale = 2^N steps of Vref/2^N (the usual datasheet convention); 'max' uses Vref/(2^N − 1) */
function adc({bits = 10, vref = 5, vmin = 0, vin, code, scale = 'pow'}){
  const steps = 2 ** bits, span = vref - vmin, lsb = span / (scale === 'max' ? steps - 1 : steps);
  const out = {bits, steps, lsb, span, snr: 6.02 * bits + 1.76, enob: bits};
  if (vin != null && isFinite(vin)){
    let c = Math.floor((vin - vmin) / lsb + (scale === 'max' ? 0.5 : 0)); const clip = c < 0 || c > steps - 1; c = Math.min(Math.max(c, 0), steps - 1);
    out.code = c; out.clip = clip; out.vq = vmin + c * lsb; out.qerr = vin - out.vq;
  }
  if (code != null && isFinite(code)){ const c = Math.min(Math.max(Math.round(code), 0), steps - 1); out.vout = vmin + c * lsb; out.codeIn = c; }
  return out;
}
/* divider for an ADC input: best R1 (top) / R2 (bottom) pair from a series */
function divider({vin, vadc, series = 'E24', zmax = 10e3, rmin = 1e3, rmax = 1e6, vov = null, vclamp = null}){
  if (!(vin > 0 && vadc > 0)) throw new Error('Vin max and the ADC full scale must be positive');
  if (vadc >= vin) return {direct: true, note: 'Vin max is already inside the ADC range: no divider is needed (a series resistor of 1–10 kΩ still protects the pin).'};
  const R = seriesValues(series, rmin, rmax); let best = null;
  for (const r2 of R) for (const r1 of R){
    const k = r2 / (r1 + r2), vo = vin * k; if (vo > vadc * (1 + 1e-9)) continue;
    const z = r1 * r2 / (r1 + r2); if (z > zmax) continue;
    const score = vo / vadc - 1e-6 * Math.log10(r1 + r2) * -1; // fill the range first, then the larger total (less current)
    if (!best || score > best.score + 1e-12) best = {r1, r2, k, vo, z, score};
  }
  if (!best) throw new Error(`No ${series} pair fits: allow a larger source impedance or a wider resistor range`);
  const r = Object.assign(best, {i: vin / (best.r1 + best.r2), p1: (vin * (1 - best.k)) ** 2 / best.r1, use: best.vo / vadc});
  if (vov != null && isFinite(vov)){ const vc = vclamp != null ? vclamp : vadc + 0.3; r.vov = vov; r.iclamp = Math.max(0, (vov - vc) / best.r1); r.vovOut = vov * best.k; }
  return r;
}
/* timers */
const AVR_CS = {
  t0: {1: '(1<<CS00)', 8: '(1<<CS01)', 64: '(1<<CS01)|(1<<CS00)', 256: '(1<<CS02)', 1024: '(1<<CS02)|(1<<CS00)'},
  t1: {1: '(1<<CS10)', 8: '(1<<CS11)', 64: '(1<<CS11)|(1<<CS10)', 256: '(1<<CS12)', 1024: '(1<<CS12)|(1<<CS10)'},
  t2: {1: '(1<<CS20)', 8: '(1<<CS21)', 32: '(1<<CS21)|(1<<CS20)', 64: '(1<<CS22)', 128: '(1<<CS22)|(1<<CS20)', 256: '(1<<CS22)|(1<<CS21)', 1024: '(1<<CS22)|(1<<CS21)|(1<<CS20)'}
};
const TIMERS = {
  avr1: {name: 'AVR Timer1 (16-bit, ATmega328P)', pres: [1, 8, 64, 256, 1024], top: 65535},
  avr0: {name: 'AVR Timer0 (8-bit, ATmega328P)', pres: [1, 8, 64, 256, 1024], top: 255},
  avr2: {name: 'AVR Timer2 (8-bit, ATmega328P)', pres: [1, 8, 32, 64, 128, 256, 1024], top: 255},
  stm16: {name: 'STM32 general timer (16-bit ARR)', psc: 65536, top: 65535},
  stm32: {name: 'STM32 TIM2 / TIM5 (32-bit ARR)', psc: 65536, top: 4294967295},
  pic: {name: 'PIC16(F1) Timer2 / CCP PWM (8-bit PR2, clock Fosc/4)', pres: [1, 4, 16, 64], top: 255}
};
function timer({fclk, f, kind = 'stm16', duty = 0.5, mode = 'edge', pres, topMax}){
  if (!(fclk > 0 && f > 0)) throw new Error('Clock and frequency must be positive');
  const T = Object.assign({}, TIMERS[kind] || TIMERS.stm16); if (pres) T.pres = pres; if (topMax) T.top = topMax;
  const fc = kind === 'pic' ? fclk / 4 : fclk;            // PIC timers count Fosc / 4
  const div = mode === 'center' ? 2 : 1, total = fc / (f * div); // (PSC+1)(ARR+1) or N·(TOP+1)
  let best = null;
  const consider = (N, psc) => {
    let top = Math.round(total / N) - 1;
    if (mode === 'center') top = Math.round(total / N);  // center-aligned: f = fclk / (2·N·ARR)
    if (top < 1) top = 1; if (top > T.top) return;
    const fa = mode === 'center' ? fc / (2 * N * top) : fc / (N * (top + 1)), err = (fa - f) / f;
    if (!best || Math.abs(err) < Math.abs(best.err) - 1e-12 || (Math.abs(Math.abs(err) - Math.abs(best.err)) <= 1e-12 && top > best.top)) best = {N, psc, top, fa, err};
  };
  if (T.psc) for (let p = 0; p < T.psc; p++){ consider(p + 1, p); if (best && best.err === 0 && p > 0 && best.top >= T.top) break; }
  else T.pres.forEach(N => consider(N, null));
  if (!best){
    const nMax = T.psc ? T.psc : Math.max(...T.pres), slow = mode === 'center' ? fc / (2 * nMax * T.top) : fc / (nMax * (T.top + 1));
    throw new Error(f < slow ? `${fmtHz(f)} is too low for this timer: the slowest it can make at this clock is ${fmtHz(slow)} (use a larger timer or a slower clock)` : 'The frequency is too high for this timer at this clock');
  }
  const steps = mode === 'center' ? best.top : best.top + 1;
  const d = Math.min(Math.max(duty, 0), 1), avr = /^avr/.test(kind);
  // AVR fast PWM: duty = (OCR + 1)/(TOP + 1); STM32 PWM mode 1: duty = CCR/(ARR + 1); PIC: 10-bit duty / (4·(PR2 + 1))
  const cmp = avr ? Math.max(0, Math.round(d * steps) - 1) : kind === 'pic' ? Math.round(d * steps * 4) : Math.round(d * steps);
  const dutyA = avr ? (cmp + 1) / steps : kind === 'pic' ? cmp / (4 * steps) : cmp / steps;
  const r = Object.assign(best, {name: T.name, kind, mode, steps, res: Math.log2(kind === 'pic' ? 4 * steps : steps), cmp, dutyA, period: 1 / best.fa, tick: best.N / fc});
  r.code = timerCode(r);
  return r;
}
function timerCode(r){
  const hex = x => '0x' + x.toString(16).toUpperCase();
  if (r.kind === 'avr1') return `// ATmega328P Timer1, fast PWM mode 14 (TOP = ICR1), output OC1A (PB1, Arduino pin 9)
DDRB  |= (1 << DDB1);
TCCR1A = (1 << COM1A1) | (1 << WGM11);
TCCR1B = (1 << WGM13) | (1 << WGM12) | ${AVR_CS.t1[r.N]};   // prescaler ${r.N}
ICR1   = ${r.top};      // ${hex(r.top)} -> f = ${fmtHz(r.fa)}
OCR1A  = ${r.cmp};      // duty ${(r.dutyA * 100).toFixed(2)} %`;
  if (r.kind === 'avr0' || r.kind === 'avr2'){
    const n = r.kind === 'avr0' ? 0 : 2, cs = r.kind === 'avr0' ? AVR_CS.t0 : AVR_CS.t2;
    return `// ATmega328P Timer${n}, fast PWM mode 7 (TOP = OCR${n}A), output OC${n}B (${n === 0 ? 'PD5, Arduino pin 5' : 'PD3, Arduino pin 3'})
DDRD   |= (1 << ${n === 0 ? 'DDD5' : 'DDD3'});
TCCR${n}A = (1 << COM${n}B1) | (1 << WGM${n}1) | (1 << WGM${n}0);
TCCR${n}B = (1 << WGM${n}2) | ${cs[r.N]};   // prescaler ${r.N}
OCR${n}A  = ${r.top};      // TOP -> f = ${fmtHz(r.fa)}
OCR${n}B  = ${r.cmp};      // duty ${(r.dutyA * 100).toFixed(2)} %`;
  }
  if (r.kind === 'pic') return `// PIC16 CCP1 PWM: period = (PR2 + 1)·4·Tosc·prescaler
PR2     = ${r.top};
T2CON   = 0x04 | ${({1: '0x00', 4: '0x01', 16: '0x02', 64: '0x03'})[r.N]};   // TMR2 on, prescaler 1:${r.N}
CCPR1L  = ${r.cmp >> 2};   // 10-bit duty = ${r.cmp} (upper 8 bits)
CCP1CON = 0x0C | ${(r.cmp & 3) << 4};  // PWM mode + the 2 low duty bits (DC1B)`;
  return `// STM32 (CMSIS registers), ${r.mode === 'center' ? 'center-aligned mode 1' : 'edge-aligned PWM mode 1'} on channel 1
TIMx->PSC  = ${r.psc};        // timer clock / ${r.N}
TIMx->ARR  = ${r.top};        // f = ${fmtHz(r.fa)}
TIMx->CCR1 = ${r.cmp};        // duty ${(r.dutyA * 100).toFixed(2)} %
TIMx->CCMR1 = (TIMx->CCMR1 & ~TIM_CCMR1_OC1M) | (6 << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;
TIMx->CCER |= TIM_CCER_CC1E;${r.mode === 'center' ? '\nTIMx->CR1  |= TIM_CR1_CMS_0;' : ''}
TIMx->CR1  |= TIM_CR1_ARPE | TIM_CR1_CEN;
// HAL: htim.Init.Prescaler = ${r.psc}; htim.Init.Period = ${r.top}; sConfig.Pulse = ${r.cmp};`;
}
function fmtHz(f){ const P = [[1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz'], [1e-3, 'mHz']]; for (const [k, u] of P) if (Math.abs(f) >= k * 0.9995) return +(f / k).toPrecision(7) + ' ' + u; return +f.toPrecision(7) + ' Hz'; }
/* UART divisors */
const BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1000000];
function uart({fclk, baud, kind = 'avr'}){
  if (!(fclk > 0 && baud > 0)) throw new Error('Clock and baud must be positive');
  const res = [];
  const row = (name, reg, actual, note) => ({name, reg, actual, err: (actual - baud) / baud, note});
  if (kind === 'avr'){
    [[16, 'U2X0 = 0'], [8, 'U2X0 = 1']].forEach(([k, n]) => { let u = Math.round(fclk / (k * baud) - 1); u = Math.min(Math.max(u, 0), 4095); res.push(row(n, `UBRR0 = ${u}`, fclk / (k * (u + 1)), '')); });
  } else if (kind === 'stm32'){
    let b = Math.round(fclk / baud); if (b < 16) b = 16; if (b > 65535) b = 65535; res.push(row('OVER8 = 0 (16× oversampling)', `USARTx->BRR = 0x${b.toString(16).toUpperCase()}  (${b})`, fclk / b, ''));
    let t = Math.round(2 * fclk / baud); if (t < 16) t = 16; if (t > 65535) t = 65535; const brr = (t & 0xFFF0) | ((t & 0xF) >> 1);
    res.push(row('OVER8 = 1 (8× oversampling)', `USARTx->BRR = 0x${brr.toString(16).toUpperCase()}`, 2 * fclk / t, ''));
  } else if (kind === '8051'){
    [[384, 'SMOD = 0'], [192, 'SMOD = 1']].forEach(([k, n]) => { let r = Math.round(fclk / (k * baud)); const th = 256 - r; if (th < 0 || th > 255 || r < 1){ res.push(row(n, '—', NaN, 'out of range')); return; } res.push(row(n, `TH1 = 0x${th.toString(16).toUpperCase()} (${th}), Timer1 mode 2`, fclk / (k * r), '')); });
  } else if (kind === 'pic'){
    [[64, 'BRGH = 0, BRG16 = 0'], [16, 'BRGH = 1, BRG16 = 0'], [4, 'BRGH = 1, BRG16 = 1']].forEach(([k, n]) => { let s = Math.round(fclk / (k * baud) - 1); const mx = k === 4 ? 65535 : 255; if (s < 0 || s > mx){ res.push(row(n, '—', NaN, 'out of range')); return; } res.push(row(n, `SPBRG = ${s}`, fclk / (k * (s + 1)), '')); });
  } else {
    let d = Math.round(fclk / (16 * baud)); if (d < 1) d = 1; res.push(row('divisor = fclk / (16·baud)', `DIV = ${d}`, fclk / (16 * d), ''));
  }
  res.forEach(r => { r.ok = isFinite(r.err) && Math.abs(r.err) <= 0.02; r.marginal = isFinite(r.err) && Math.abs(r.err) > 0.02 && Math.abs(r.err) <= 0.03; });
  const best = res.filter(r => isFinite(r.err)).sort((a, b) => Math.abs(a.err) - Math.abs(b.err))[0] || null;
  return {rows: res, best};
}
/* LED series resistor */
const WATT = [0.125, 0.25, 0.5, 1, 2, 3, 5];
function led({vs, vf, i, n = 1, series = 'E24'}){
  const drop = vs - n * vf; if (!(i > 0)) throw new Error('The LED current must be positive');
  if (drop <= 0) throw new Error(`The supply (${vs} V) is not above ${n} × Vf = ${+(n * vf).toFixed(3)} V: the LED${n > 1 ? 's' : ''} will not light`);
  const R = drop / i, Rs = nearestE(R, series, 1), ia = drop / Rs, pr = drop * ia;
  return {R, Rs, ia, pr, pled: n * vf * ia, eff: n * vf / vs, watt: WATT.find(w => w >= 2 * pr) || null, drop};
}
/* I²C pull-up range (NXP UM10204): Rp(min) = (VDD − VOL)/IOL, Rp(max) = tr / (0.8473·Cb) */
const I2C = {std: {name: 'Standard-mode 100 kHz', tr: 1000e-9, iol: 3e-3, vol: 0.4}, fast: {name: 'Fast-mode 400 kHz', tr: 300e-9, iol: 3e-3, vol: 0.4}, fastp: {name: 'Fast-mode Plus 1 MHz', tr: 120e-9, iol: 20e-3, vol: 0.4}};
function i2c({vdd, cb, mode = 'fast', series = 'E24'}){
  const M = I2C[mode] || I2C.fast; if (!(cb > 0)) throw new Error('Bus capacitance must be positive');
  const rmin = (vdd - M.vol) / M.iol, rmax = M.tr / (0.8473 * cb);
  if (rmax < rmin) return {M, rmin, rmax, fits: false};
  const cand = seriesValues(series, rmin, rmax), pick = cand.length ? cand.reduce((b, v) => Math.abs(Math.log(v / Math.sqrt(rmin * rmax))) < Math.abs(Math.log(b / Math.sqrt(rmin * rmax))) ? v : b) : NaN;
  return {M, rmin, rmax, fits: true, pick, tr: 0.8473 * pick * cb, i: (vdd - M.vol) / pick, cand};
}

/* ======================================================================
   Expressions -> code
   ====================================================================== */
const prepExpr = s => String(s).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\*\*/g, '^').replace(/\blog\s*\(/g, (m, i, t) => { // log(x) is base 10, log(x, b) has its own base
  let d = 0; for (let k = i + m.length - 1; k < t.length; k++){ const c = t[k]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)){ if (!--d) break; } else if (c === ',' && d === 1) return m; } return 'log10('; }).replace(/\bln\s*\(/g, 'log(');
const LANGS = ['python', 'c', 'matlab', 'javascript'];
const CONSTS = {pi: {python: 'math.pi', c: 'M_PI', matlab: 'pi', javascript: 'Math.PI'}, e: {python: 'math.e', c: 'M_E', matlab: 'exp(1)', javascript: 'Math.E'}, tau: {python: 'math.tau', c: '(2*M_PI)', matlab: '(2*pi)', javascript: '(2*Math.PI)'}, phi: {python: '((1 + math.sqrt(5))/2)', c: '((1 + sqrt(5.0))/2)', matlab: '((1+sqrt(5))/2)', javascript: '((1 + Math.sqrt(5))/2)'}};
const F1 = {sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sinh: 1, cosh: 1, tanh: 1, asinh: 1, acosh: 1, atanh: 1, exp: 1, sqrt: 1, cbrt: 1, floor: 1, ceil: 1, round: 1, abs: 1, log10: 1, log2: 1, sign: 1};
function fcall(name, a, L){
  const P = {python: 'math.', c: '', matlab: '', javascript: 'Math.'}[L];
  const one = () => a[0];
  switch (name){
    case 'log': return a.length > 1 ? (L === 'python' ? `math.log(${a[0]}, ${a[1]})` : `(${call('log', [a[0]], L)}/${call('log', [a[1]], L)})`) : call('log', [a[0]], L);
    case 'nthRoot': return pw(par(a[0]), `(1/${par(a[1])})`, L);
    case 'pow': return pw(par(a[0]), par(a[1]), L);
    case 'sec': return `(1/${call('cos', a, L)})`; case 'csc': return `(1/${call('sin', a, L)})`; case 'cot': return `(1/${call('tan', a, L)})`;
    case 'atan2': return L === 'matlab' ? `atan2(${a[0]}, ${a[1]})` : `${P}atan2(${a[0]}, ${a[1]})`;
    case 'mod': return L === 'python' ? `math.fmod(${a[0]}, ${a[1]})` : L === 'c' ? `fmod(${a[0]}, ${a[1]})` : L === 'matlab' ? `rem(${a[0]}, ${a[1]})` : `(${a[0]} % ${a[1]})`;
    case 'min': case 'max': return L === 'python' ? `${name}(${a.join(', ')})` : L === 'c' ? a.reduce((x, y) => `f${name}(${x}, ${y})`) : L === 'matlab' ? a.reduce((x, y) => `${name}(${x}, ${y})`) : `Math.${name}(${a.join(', ')})`;
    case 'factorial': return L === 'python' ? `math.gamma(${one()} + 1)` : L === 'c' ? `tgamma(${one()} + 1)` : L === 'matlab' ? `gamma(${one()} + 1)` : `factorial(${one()})`;
    default: return call(name, a, L);
  }
}
function call(name, a, L){
  const M = {python: {abs: 'abs', log: 'math.log', sign: 'math.copysign(1, ARG)', round: 'round', cbrt: 'math.cbrt'}, c: {abs: 'fabs', sign: '((ARG > 0) - (ARG < 0))'}, matlab: {log10: 'log10', cbrt: 'nthroot(ARG, 3)'}, javascript: {}}[L];
  const n = M[name] || ({python: 'math.', c: '', matlab: '', javascript: 'Math.'}[L] + name);
  return n.includes('ARG') ? n.replace(/ARG/g, a[0]) : `${n}(${a.join(', ')})`;
}
const par = c => /^[A-Za-z_][\w.]*$|^\d+(\.\d+)?$|^[A-Za-z_][\w.]*\([^()]*\)$/.test(c) ? c : '(' + c + ')';
const pw = (b, e, L) => L === 'python' ? `${b}**${e}` : L === 'c' ? `pow(${b}, ${e})` : L === 'matlab' ? `${b}.^${e}` : `${b}**${e}`;
function toCode(node, L){
  const R = n => toCode(n, L);
  switch (node.type){
    case 'ConstantNode': { const v = node.value; const s = String(v); return L === 'c' && /^\d+$/.test(s) ? s + '.0' : s; }
    case 'SymbolNode': return CONSTS[node.name] ? CONSTS[node.name][L] : node.name;
    case 'ParenthesisNode': return '(' + R(node.content) + ')';
    case 'OperatorNode': {
      const a = node.args.map(x => { const c = R(x); return needPar(node, x) ? '(' + c + ')' : c; });
      if (node.args.length === 1){ if (node.fn === 'unaryMinus') return '-' + (L === 'javascript' && node.args[0].type === 'OperatorNode' && node.args[0].fn === 'pow' && !needPar(node, node.args[0]) ? '(' + a[0] + ')' : a[0]); if (node.fn === 'unaryPlus') return a[0]; if (node.fn === 'factorial') return fcall('factorial', a, L); }
      switch (node.fn){
        case 'add': return `${a[0]} + ${a[1]}`; case 'subtract': return `${a[0]} - ${a[1]}`;
        case 'multiply': return L === 'matlab' ? `${a[0]}.*${a[1]}` : `${a[0]}*${a[1]}`;
        case 'divide': return L === 'matlab' ? `${a[0]}./${a[1]}` : `${a[0]}/${a[1]}`;
        case 'pow': return pw(a[0], a[1], L);
        case 'mod': return fcall('mod', a, L);
        case 'factorial': return fcall('factorial', a, L);
      }
      throw new Error(`The operator "${node.op}" has no code form here`);
    }
    case 'FunctionNode': {
      const nm = node.fn.name || node.name, a = node.args.map(R);
      if (!F1[nm] && !['log', 'nthRoot', 'pow', 'sec', 'csc', 'cot', 'atan2', 'mod', 'min', 'max', 'factorial'].includes(nm)) throw new Error(`The function "${nm}" has no code form here`);
      return fcall(nm, a, L);
    }
  }
  throw new Error(`"${node.type}" cannot be turned into code (units and matrices are not supported)`);
}
const PREC = {add: 1, subtract: 1, multiply: 2, divide: 2, mod: 2, unaryMinus: 3, unaryPlus: 3, pow: 4, factorial: 5};
function needPar(parent, child){
  if (child.type !== 'OperatorNode') return false;
  const p = PREC[parent.fn], c = PREC[child.fn]; if (p == null || c == null) return false;
  if (c < p) return true;
  if (c === p){
    const right = parent.args[1] === child;
    if (parent.fn === 'pow') return true;                    // a^(b^c) and (a^b)^c: always explicit
    if (right && (parent.fn === 'subtract' || parent.fn === 'divide' || parent.fn === 'mod')) return true;
    if (parent.fn === 'unaryMinus') return true;
  }
  if (parent.fn === 'pow' && child.fn === 'unaryMinus') return true;
  return false;
}
function freeVars(node){ const s = new Set(); node.traverse((n, path, parent) => { if (n.type === 'SymbolNode' && !(parent && parent.type === 'FunctionNode' && parent.fn === n) && !CONSTS[n.name] && n.name !== 'i') s.add(n.name); }); return [...s].sort((a, b) => (a === 'x' ? -1 : b === 'x' ? 1 : a.localeCompare(b))); }
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
/* functions: [{name, expr}] -> program text. kind: 'functions' | 'equation' */
function exprCode(mathlib, items, L, opt = {}){
  const parsed = items.map(it => {
    const src = prepExpr(it.expr);
    const sides = src.split(/(?<![=<>!])=(?!=)/);
    let node, eq = false;
    let fname = null, fvars = null;
    if (sides.length === 2){ const l = sides[0].trim(), fm = l.match(/^([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*\)$/);
      if (fm && typeof mathlib[fm[1]] !== 'function' && !F1[fm[1]]){ fname = fm[1]; fvars = fm[2].split(',').map(x => x.trim()); node = mathlib.parse(sides[1]); }
      else if (/^y$/.test(l)) node = mathlib.parse(sides[1]);
      else { node = mathlib.parse(`(${sides[0]}) - (${sides[1]})`); eq = true; } }
    else node = mathlib.parse(src);
    let name = fname || it.name || 'f'; if (!IDENT.test(name)) name = 'f';
    const vars = fvars || it.vars || freeVars(node); if (!vars.length) vars.push('x');
    return {name, node, vars, eq, body: toCode(node, L), src: it.expr};
  });
  const eqs = parsed.filter(p => p.eq);
  const H = {
    python: () => [`import math`, '', ...parsed.map(p => `def ${p.name}(${p.vars.join(', ')}):\n    # ${p.src}${p.eq ? '   (written as lhs - rhs = 0)' : ''}\n    return ${p.body}\n`), ...(eqs.length ? [newton(L, eqs[0], opt.x0)] : [`if __name__ == "__main__":\n    for x in [${demoXs().join(', ')}]:\n        print(x, ${parsed.map(p => `${p.name}(${p.vars.map(v => v === p.vars[0] ? 'x' : '1.0').join(', ')})`).join(', ')})`])].join('\n'),
    c: () => [`#include <math.h>`, `#include <stdio.h>`, `#ifndef M_PI`, `#define M_PI 3.14159265358979323846`, `#endif`, `#ifndef M_E`, `#define M_E 2.71828182845904523536`, `#endif`, '', ...parsed.map(p => `/* ${p.src.replace(/\*\//g, '* /')}${p.eq ? '   (lhs - rhs = 0)' : ''} */\ndouble ${p.name}(${p.vars.map(v => 'double ' + v).join(', ')})\n{\n    return ${p.body};\n}\n`), eqs.length ? newton(L, eqs[0], opt.x0) : `int main(void)\n{\n    const double xs[] = {${demoXs().join(', ')}};\n    for (int k = 0; k < ${demoXs().length}; k++) {\n        double x = xs[k];\n        printf("%g${parsed.map(() => ' %.15g').join('')}\\n", x, ${parsed.map(p => `${p.name}(${p.vars.map(v => v === p.vars[0] ? 'x' : '1.0').join(', ')})`).join(', ')});\n    }\n    return 0;\n}`].join('\n'),
    matlab: () => [...parsed.map(p => `% ${p.src}${p.eq ? '   (lhs - rhs = 0)' : ''}\n${p.name} = @(${p.vars.join(', ')}) ${p.body};`), '', eqs.length ? newton(L, eqs[0], opt.x0) : `x = linspace(-5, 5, 201);\nplot(x, ${parsed[0].name}(${parsed[0].vars.map(v => v === parsed[0].vars[0] ? 'x' : '1').join(', ')})); grid on`].join('\n'),
    javascript: () => [...parsed.map(p => `// ${p.src}${p.eq ? '   (lhs - rhs = 0)' : ''}\nfunction ${p.name}(${p.vars.join(', ')}) {\n  return ${p.body};\n}\n`), eqs.length ? newton(L, eqs[0], opt.x0) : `for (const x of [${demoXs().join(', ')}]) console.log(x, ${parsed.map(p => `${p.name}(${p.vars.map(v => v === p.vars[0] ? 'x' : '1').join(', ')})`).join(', ')});`].join('\n')
  };
  let code = H[L]();
  if (L === 'javascript' && /\bfactorial\(/.test(code)) code = 'function factorial(n) { let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; }\n\n' + code;
  return {code, parsed};
}
const demoXs = () => ['-2.0', '-1.0', '0.5', '1.0', '2.0', '3.0'];
function newton(L, p, x0 = 1){
  const v = p.vars[0];
  const call = x => `${p.name}(${p.vars.map(q => q === v ? x : (L === 'c' || L === 'python' ? '1.0' : '1')).join(', ')})`;
  const X0 = isFinite(+x0) ? String(+x0) : '1';
  if (L === 'python') return `def solve(x=${X0}, tol=1e-12, it=100):\n    """Newton's method with a numerical derivative; falls back to the last x if it stalls."""\n    for _ in range(it):\n        fx = ${call('x')}\n        h = 1e-6 * max(1.0, abs(x))\n        d = (${call('x + h')} - ${call('x - h')}) / (2 * h)\n        if d == 0:\n            break\n        step = fx / d\n        x -= step\n        if abs(step) < tol * max(1.0, abs(x)):\n            break\n    return x\n\n\nif __name__ == "__main__":\n    r = solve()\n    print("${v} =", repr(r), "  residual:", ${call('r')})`;
  if (L === 'c') return `double solve(double x)\n{\n    for (int it = 0; it < 100; it++) {\n        double fx = ${call('x')};\n        double h = 1e-6 * fmax(1.0, fabs(x));\n        double d = (${call('x + h')} - ${call('x - h')}) / (2 * h);\n        if (d == 0) break;\n        double step = fx / d;\n        x -= step;\n        if (fabs(step) < 1e-12 * fmax(1.0, fabs(x))) break;\n    }\n    return x;\n}\n\nint main(void)\n{\n    double r = solve(${X0.includes('.') ? X0 : X0 + '.0'});\n    printf("${v} = %.15g   residual: %g\\n", r, ${call('r')});\n    return 0;\n}`;
  if (L === 'matlab') return `% solve ${p.name} = 0 near ${v} = ${X0} (fzero is in base MATLAB and Octave)\nr = fzero(@(${v}) ${call(v)}, ${X0});\nfprintf('${v} = %.15g   residual: %g\\n', r, ${call('r')});`;
  return `function solve(x = ${X0}) {\n  for (let it = 0; it < 100; it++) {\n    const fx = ${call('x')}, h = 1e-6 * Math.max(1, Math.abs(x));\n    const d = (${call('x + h')} - ${call('x - h')}) / (2 * h);\n    if (d === 0) break;\n    const step = fx / d; x -= step;\n    if (Math.abs(step) < 1e-12 * Math.max(1, Math.abs(x))) break;\n  }\n  return x;\n}\nconst r = solve();\nconsole.log('${v} =', r, '  residual:', ${call('r')});`;
}

/* ======================================================================
   Logic circuits -> Verilog / VHDL / C
   net: {name, ins:[label], outs:[{lab, src}], gates:[{id, t, a, b}]}  (src / a / b: part id or null)
   ====================================================================== */
const KW = new Set(('module endmodule input output wire reg assign begin end always if else case for while initial integer and or not xor nand nor xnor buf ' +
  'entity architecture is port in out signal library use std_logic of to downto then process begin end component map others ' +
  'int char short long float double void return break continue switch default do goto static const unsigned signed sizeof struct union typedef bool true false main printf').split(' '));
function idents(labels){
  const seen = new Set(), out = [];
  labels.forEach(l => {
    let s = String(l || 'n').replace(/[^A-Za-z0-9_]/g, '_'); if (!/^[A-Za-z]/.test(s)) s = 's_' + s; s = s.replace(/_+$/, '') || 'n';
    if (KW.has(s.toLowerCase())) s += '_s';
    let t = s, k = 2; while (seen.has(t.toLowerCase())) t = s + '_' + k++;
    seen.add(t.toLowerCase()); out.push(t);
  });
  return out;
}
const GOP = {
  verilog: {AND: (a, b) => `${a} & ${b}`, OR: (a, b) => `${a} | ${b}`, XOR: (a, b) => `${a} ^ ${b}`, NAND: (a, b) => `~(${a} & ${b})`, NOR: (a, b) => `~(${a} | ${b})`, XNOR: (a, b) => `~(${a} ^ ${b})`, NOT: a => `~${a}`, zero: "1'b0", one: "1'b1"},
  vhdl: {AND: (a, b) => `${a} and ${b}`, OR: (a, b) => `${a} or ${b}`, XOR: (a, b) => `${a} xor ${b}`, NAND: (a, b) => `${a} nand ${b}`, NOR: (a, b) => `${a} nor ${b}`, XNOR: (a, b) => `${a} xnor ${b}`, NOT: a => `not ${a}`, zero: "'0'", one: "'1'"},
  c: {AND: (a, b) => `${a} && ${b}`, OR: (a, b) => `${a} || ${b}`, XOR: (a, b) => `${a} ^ ${b}`, NAND: (a, b) => `!(${a} && ${b})`, NOR: (a, b) => `!(${a} || ${b})`, XNOR: (a, b) => `!(${a} ^ ${b})`, NOT: a => `!${a}`, zero: 'false', one: 'true'}
};
function sopText(L, n, primes, names){
  const G = GOP[L];
  if (!primes.length) return G.zero;
  const terms = primes.map(p => {
    const lits = [];
    for (let i = 0; i < n; i++){ const bit = 1 << (n - 1 - i); if (p.m & bit) continue; lits.push((p.v & bit) ? names[i] : G.NOT(names[i])); }
    if (!lits.length) return G.one;
    return lits.length === 1 ? lits[0] : '(' + lits.reduce((x, y) => G.AND(x, y)) + ')';
  });
  if (terms.includes(G.one)) return G.one;
  return terms.reduce((x, y) => G.OR(x, y));
}
/* style 'gates': one signal per gate as drawn; style 'min': minimised sum of products per output (needs mins) */
function logicCode(net, L, style = 'gates', mins = null, opt = {}){
  const insN = idents(net.ins), used = new Set(insN.map(s => s.toLowerCase()));
  const outN = idents(net.ins.concat(net.outs.map(o => o.lab))).slice(net.ins.length);
  outN.forEach(s => used.add(s.toLowerCase()));
  const gN = {}; net.gates.forEach(g => { let s = 'n' + g.id; while (used.has(s)) s += '_'; used.add(s); gN[g.id] = s; });
  const inIdx = {}; (net.inIds || []).forEach((id, i) => inIdx[id] = insN[i]);
  const G = GOP[L];
  const sig = id => id == null ? G.zero : inIdx[id] != null ? inIdx[id] : gN[id] != null ? gN[id] : G.zero;
  // gate order: inputs first, then topological (a loop keeps the drawing order and is reported)
  const order = [], state = {}, byId = {}; net.gates.forEach(g => byId[g.id] = g); let loop = false;
  const visit = id => { const g = byId[id]; if (!g) return; if (state[id] === 2) return; if (state[id] === 1){ loop = true; return; } state[id] = 1; [g.a, g.b].forEach(visit); state[id] = 2; order.push(g); };
  net.gates.forEach(g => visit(g.id));
  const expr = g => g.t === 'NOT' ? G.NOT(sig(g.a)) : G[g.t](sig(g.a), sig(g.b));
  const name = (opt.name ? idents([opt.name])[0] : 'circuit');
  const n = insN.length;
  const outsExpr = net.outs.map((o, j) => style === 'min' && mins ? sopText(L, n, mins[j], insN) : sig(o.src));
  const header = `${L === 'vhdl' ? '--' : '//'} ${style === 'min' ? 'Minimised sum of products from the truth table' : 'Gate by gate, as drawn'} (made by JScalc)`;
  if (L === 'verilog'){
    const body = style === 'min' ? [] : [...(order.length ? ['  wire ' + order.map(g => gN[g.id]).join(', ') + ';'] : []), ...order.map(g => `  assign ${gN[g.id]} = ${expr(g)};   // ${g.t}`)];
    let s = `${header}\nmodule ${name} (\n${[...insN.map(x => `  input  wire ${x}`), ...outN.map(x => `  output wire ${x}`)].join(',\n')}\n);\n${body.join('\n')}${body.length ? '\n' : ''}${outN.map((x, j) => `  assign ${x} = ${outsExpr[j]};`).join('\n')}\nendmodule\n`;
    if (loop) s = '// Note: the drawing has a feedback loop (latch); simulate it in a tool that handles combinational loops.\n' + s;
    if (opt.tb !== false) s += `\n// Testbench: prints the whole truth table (iverilog -o tb ${name}.v && vvp tb)\nmodule ${name}_tb;\n${n ? `  reg ${insN.join(', ')};\n` : ''}  wire ${outN.join(', ')};\n  integer k;\n  ${name} dut (${[...insN, ...outN].map(x => `.${x}(${x})`).join(', ')});\n  initial begin\n    $display("${[...insN, ...outN].join(' ')}");\n    for (k = 0; k < ${1 << n}; k = k + 1) begin\n      {${insN.join(', ') || 'k'}} = k;\n      #1 $display("${[...insN, ...outN].map(() => '%b').join(' ')}", ${[...insN, ...outN].join(', ')});\n    end\n    $finish;\n  end\nendmodule\n`;
    return s;
  }
  if (L === 'vhdl'){
    const sigs = style === 'min' ? [] : order.map(g => gN[g.id]);
    return `${header}\nlibrary ieee;\nuse ieee.std_logic_1164.all;\n\nentity ${name} is\n  port (\n${[...insN.map(x => `    ${x} : in  std_logic`), ...outN.map(x => `    ${x} : out std_logic`)].join(';\n')}\n  );\nend entity ${name};\n\narchitecture rtl of ${name} is\n${sigs.length ? `  signal ${sigs.join(', ')} : std_logic;\n` : ''}begin\n${style === 'min' ? '' : order.map(g => `  ${gN[g.id]} <= ${expr(g)};   -- ${g.t}\n`).join('')}${outN.map((x, j) => `  ${x} <= ${outsExpr[j]};`).join('\n')}\nend architecture rtl;\n${loop ? '-- Note: the drawing has a feedback loop (latch).\n' : ''}`;
  }
  // C: a function per circuit plus main() that prints the truth table
  const args = insN.map(x => 'bool ' + x).join(', ') || 'void';
  const outsPtr = outN.map(x => 'bool *' + x).join(', ');
  let s = `${header}\n#include <stdbool.h>\n#include <stdio.h>\n\nvoid ${name}(${[args === 'void' ? '' : args, outsPtr].filter(Boolean).join(', ')})\n{\n${style === 'min' ? '' : loop ? `    bool ${order.map(g => gN[g.id] + ' = false').join(', ')};\n    for (int pass = 0; pass < ${order.length + 2}; pass++) {   /* settle the feedback loop */\n${order.map(g => `        ${gN[g.id]} = ${expr(g)};   /* ${g.t} */\n`).join('')}    }\n` : order.map(g => `    bool ${gN[g.id]} = ${expr(g)};   /* ${g.t} */\n`).join('')}${outN.map((x, j) => `    *${x} = ${outsExpr[j]};`).join('\n')}\n}\n`;
  if (loop) s = '/* Note: the drawing has a feedback loop (latch): the gates are evaluated until they settle. */\n' + s;
  if (opt.main !== false) s += `\nint main(void)\n{\n    printf("${[...insN, ...outN].join(' ')}\\n");\n    for (unsigned k = 0; k < ${1 << n}u; k++) {\n${insN.map((x, i) => `        bool ${x} = (k >> ${n - 1 - i}) & 1;\n`).join('')}        bool ${outN.map(x => x + '_o').join(', ')};\n        ${name}(${[...insN, ...outN.map(x => '&' + x + '_o')].join(', ')});\n        printf("${[...insN, ...outN].map(() => '%d').join(' ')}\\n", ${[...insN, ...outN.map(x => x + '_o')].join(', ')});\n    }\n    return 0;\n}\n`;
  return s;
}

/* ======================================================================
   Circuit drawing -> SPICE netlist (uses the solver's pin geometry)
   ====================================================================== */
function spice(D, E, opt = {}){
  const parts = D.parts || [], wires = D.wires || [];
  const K = p => p.x + ',' + p.y, par = new Map(), pts = new Map();
  const add = p => { const k = K(p); if (!par.has(k)){ par.set(k, k); pts.set(k, p); } };
  const find = k => { while (par.get(k) !== k){ par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
  const pp = parts.map(E.pinsOf); pp.forEach(ps => ps.forEach(add));
  const segs = []; wires.forEach(w => E.wireSegs(w).forEach(s => { segs.push(s); add(s[0]); add(s[1]); }));
  const onSeg = (p, [a, b]) => a.x === b.x ? (p.x === a.x && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y)) : (p.y === a.y && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x));
  segs.forEach(s => { const on = [...pts.values()].filter(p => onSeg(p, s)); for (let i = 1; i < on.length; i++) uni(K(on[0]), K(on[i])); });
  const gnd = parts.map((p, i) => p.t === 'GND' ? K(pp[i][0]) : null).filter(Boolean);
  gnd.forEach(g => uni(gnd[0], g));
  // node names: ground 0, labelled terminals keep their label, the rest N001…
  const name = new Map(); if (gnd.length) name.set(find(gnd[0]), '0');
  parts.forEach((p, i) => { if (p.t === 'T' && p.lab){ const r = find(K(pp[i][0])); if (!name.has(r)) name.set(r, String(p.lab).replace(/[^A-Za-z0-9_]/g, '_')); } });
  let nn = 1; const node = q => { const r = find(K(q)); if (!name.has(r)) name.set(r, 'N' + String(nn++).padStart(3, '0')); return name.get(r); };
  const L = [], M = [], notes = [], sense = {}, labs = idents(parts.map(p => p.lab || p.t));
  const lab = i => labs[i];
  const val = (p, d = '') => { const v = E.parseVal(p.val); return isFinite(v) ? fmtSpice(v) : (p.val != null && p.val !== '' ? String(p.val) : d); };
  // current-controlled sources sense the current of a resistor through a 0 V source in series
  const ctlRes = new Set(parts.filter(p => p.t === 'H' || p.t === 'F').map(p => p.ctl));
  parts.forEach((p, i) => {
    const pin = k => node(pp[i][k]), nm = (pre) => (lab(i).toUpperCase().startsWith(pre) ? lab(i) : pre + '_' + lab(i));
    switch (p.t){
      case 'R': {
        const v = p.model ? fmtSpice(E.effVal(p)) : val(p, '1k');
        if (ctlRes.has(p.lab)){ const mid = 'S_' + lab(i); L.push(`${nm('R')} ${pin(0)} ${mid} ${v}`); L.push(`V_SENSE_${lab(i)} ${mid} ${pin(1)} 0   ; senses i(${p.lab})`); sense[p.lab] = `V_SENSE_${lab(i)}`; }
        else L.push(`${nm('R')} ${pin(0)} ${pin(1)} ${v}${p.model ? `   ; ${p.model.toUpperCase()} at ${p.T ?? 25} °C` : ''}`);
        break;
      }
      case 'C': L.push(`${nm('C')} ${pin(0)} ${pin(1)} ${val(p, '1u')}`); break;
      case 'L': L.push(`${nm('L')} ${pin(0)} ${pin(1)} ${val(p, '1m')}`); break;
      case 'V': L.push(p.model === 'tc' ? `${nm('V')} ${pin(0)} ${pin(1)} DC ${fmtSpice(E.effVal(p))}   ; thermocouple at ${p.T ?? 25} °C` : `${nm('V')} ${pin(0)} ${pin(1)} DC ${val(p, '0')}${wv(p)}`); break;
      case 'I': L.push(`${nm('I')} ${pin(0)} ${pin(1)} DC ${val(p, '0')}${wv(p)}`); break;
      case 'E': case 'G': {
        const c = parts.findIndex(q => q.lab === p.ctl && q.t === 'R');
        if (c < 0){ notes.push(`${lab(i)}: no controlling resistor "${p.ctl}"`); break; }
        L.push(`${nm(p.t)} ${pin(0)} ${pin(1)} ${node(pp[c][0])} ${node(pp[c][1])} ${fmtSpice(E.parseVal(p.k))}   ; controlled by v(${p.ctl})`); break;
      }
      case 'H': case 'F': {
        if (!parts.some(q => q.lab === p.ctl && q.t === 'R')){ notes.push(`${lab(i)}: no controlling resistor "${p.ctl}"`); break; }
        L.push(`${nm(p.t)} ${pin(0)} ${pin(1)} @SENSE:${p.ctl}@ ${fmtSpice(E.parseVal(p.k))}   ; controlled by i(${p.ctl})`); break;
      }
      case 'SW': L.push(p.closed ? `${nm('R')} ${pin(0)} ${pin(1)} 1m   ; switch ${p.lab || ''} closed` : `* switch ${p.lab || lab(i)} open: ${pin(0)} - ${pin(1)} not connected`); break;
      case 'AM': L.push(`${nm('V')} ${pin(0)} ${pin(1)} 0   ; ammeter: read i(${nm('V')})`); break;
      case 'FU': L.push(`${nm('V')} ${pin(0)} ${pin(1)} 0   ; fuse (ideal)`); break;
      case 'VM': L.push(`* voltmeter ${p.lab || lab(i)}: read v(${pin(0)}, ${pin(1)})`); break;
      case 'D': {
        const z = p.vz != null && String(p.vz).trim() !== '' ? E.parseVal(p.vz) : NaN, mn = 'D_' + lab(i);
        L.push(`${nm('D')} ${pin(0)} ${pin(1)} ${mn}`);
        M.push(`.model ${mn} D(IS=1e-14 N=1${isFinite(z) ? ` BV=${fmtSpice(z)} IBV=1m` : ''})   ; your Vf = ${p.vf ?? 0.7} V (constant-drop model in JScalc)`); break;
      }
      case 'Q': { const mn = 'Q_' + lab(i); L.push(`${nm('Q')} ${pin(1)} ${pin(0)} ${pin(2)} ${mn}`); M.push(`.model ${mn} ${p.pol === 'pnp' ? 'PNP' : 'NPN'}(BF=${p.beta ?? 100} IS=1e-14)`); break; }
      case 'M': { const mn = 'M_' + lab(i), pch = p.ch === 'p', vt = E.parseVal(p.vt != null ? p.vt : (pch ? -2 : 2)), Kv = E.parseVal(p.K != null ? p.K : '0.5m');
        L.push(`${nm('M')} ${pin(1)} ${pin(0)} ${pin(2)} ${pin(2)} ${mn} L=1u W=1u`); M.push(`.model ${mn} ${pch ? 'PMOS' : 'NMOS'}(LEVEL=1 VTO=${fmtSpice(vt)} KP=${fmtSpice(2 * Kv)} LAMBDA=0)   ; i_D = K(v_GS - V_t)^2, K = ${fmtSpice(Kv)}`); break; }
      case 'OA': L.push(`${nm('E')} ${pin(2)} 0 ${pin(1)} ${pin(0)} 1e6   ; ideal op-amp ${p.lab || ''} (gain 1e6)`); break;
      case 'XF': { const n = E.ratio(p.n == null ? '10:1' : p.n), real = p.xk === 'real', L1 = real ? E.parseVal(p.L1) : 1e3, a = nm('L') + '_1', b = nm('L') + '_2'; L.push(`${a} ${pin(0)} ${pin(1)} ${fmtSpice(L1)}`, `${b} ${p.rev ? `${pin(3)} ${pin(2)}` : `${pin(2)} ${pin(3)}`} ${fmtSpice(L1 / (n * n))}`, `K_${p.lab || lab(i)} ${a} ${b} ${real ? p.k == null ? 0.99 : p.k : 0.999999}   ; transformer ${p.n == null ? '10:1' : p.n}`); break; }
      case 'POT': { const R = E.parseVal(p.val), f = Math.min(1, Math.max(0, E.parseVal(p.pos != null ? p.pos : 50) / 100));
        L.push(`${nm('R')}_AW ${pin(0)} ${pin(2)} ${fmtSpice(Math.max(R * f, 1e-3))}`); L.push(`${nm('R')}_WB ${pin(2)} ${pin(1)} ${fmtSpice(Math.max(R * (1 - f), 1e-3))}   ; pot at ${+(f * 100).toFixed(2)} %`); break; }
    }
  });
  const lines = L.map(l => l.replace(/@SENSE:([^@]*)@/g, (m, c) => sense[c] || 'V_SENSE_missing'));
  const hasCL = parts.some(p => p.t === 'C' || p.t === 'L');
  if (!gnd.length) notes.push('No ground symbol: SPICE needs node 0. Add a ground to the drawing.');
  const out = [`* ${opt.title || 'Circuit from JScalc'}`, `* nodes: 0 = ground${[...name.values()].filter(v => v !== '0').length ? ', ' + [...new Set(name.values())].filter(v => v !== '0').join(', ') : ''}`,
    ...notes.map(n => '* NOTE: ' + n), ...lines, ...M, '', '.op', hasCL ? `* transient: .tran ${opt.tstep || '10u'} ${opt.tstop || '10m'}` : null, opt.control ? '.control\nset numdgt=12\nrun\nprint all\n.endc' : null, '.end'].filter(x => x != null);
  return {text: out.join('\n') + '\n', nodes: name, notes};
}
function wv(p){ // the waveform of a source, for .tran
  if (!p.wf || p.wf === 'dc') return ''; const E = root.EC && root.EC.esolve || require('./elecsolve.js'), g = (k, d) => { const v = E.parseVal(p[k]); return isFinite(v) ? v : d; }, v = g('val', 0), A = g('amp', 0), f = g('fq', 50), td = g('td', 0), T = 1 / f, F = x => fmtSpice(x);
  if (p.wf === 'sin') return ` SIN(${F(v)} ${F(A)} ${F(f)} ${F(td)} 0 ${F(g('ph', 0))}) AC ${F(A)}`; if (p.wf === 'step') return ` PULSE(${F(v)} ${F(v + A)} ${F(td)} 1n 1n 1e6 2e6)`; if (p.wf === 'tri') return ` PULSE(${F(v - A)} ${F(v + A)} ${F(td - T / 4)} ${F(T / 2)} ${F(T / 2)} 1n ${F(T)})`;
  return ` PULSE(${F(p.wf === 'pulse' ? v : v - A)} ${F(v + A)} ${F(td)} 1n 1n ${F(T * g('duty', 50) / 100)} ${F(T)})`;
}
function fmtSpice(v){
  if (!isFinite(v)) return String(v);
  if (v === 0) return '0';
  const P = [[1e12, 'T'], [1e9, 'G'], [1e6, 'Meg'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'u'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']];
  const a = Math.abs(v);
  for (const [k, s] of P) if (a >= k * 0.9999999) return +(v / k).toPrecision(10) + s;
  return String(v);
}

const api = {B, mask, wrap, toSigned, parseInteger, progEval, progFormat, FUNCS,
  FMT, ieee, ieeeLimits, f16FromNumber, f16ToNumber, exactDecimal, qfmt, qFromRaw,
  utf8, fromUtf8, b64encode, b64decode, hexToBytes, bytesToHex, hexdump, htmlEscape, htmlUnescape, codepoints, asciiName, CTRL,
  crc, CRCS, adler32, fletcher16, sum8, xor8, lrc, inet16, md5, sha1, sha256,
  E12, E24, E96, SERIES, seriesValues, nearestE, adc, divider, TIMERS, timer, fmtHz, BAUDS, uart, led, I2C, i2c,
  LANGS, prepExpr, toCode, exprCode, freeVars, logicCode, sopText, idents, spice, fmtSpice};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else (root.EC = root.EC || {}).dev = api;
})(typeof window !== 'undefined' ? window : globalThis);
