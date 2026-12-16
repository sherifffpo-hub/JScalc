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
    case 's': return String(v);
    case 'a': return cs(v);
    case 'w': return String.fromCharCode(v & 255);
    default: return String(v);
  }
}
/* ---------- text helpers for char arrays ---------- */
function cs(x){
  if (typeof x === 'string') return x;
  if (!x || x.length === undefined) return String(x);
  let s = ''; for (let i = 0; i < x.length && x[i]; i++) s += String.fromCharCode(x[i] & 255);
  return s;
}
function ci(x, i){
  if (typeof x === 'string') return i < x.length ? (x.charCodeAt(i) << 24 >> 24) : 0;
  return x[i] || 0;
}
function putStr(dst, s, max){
  const n = Math.min(s.length, dst.length - 1, max === undefined ? Infinity : max - 1);
  for (let i = 0; i < n; i++) dst[i] = s.charCodeAt(i);
  if (n >= 0 && n < dst.length) dst[n] = 0;
  return s.length;
}
const KIND = {bool: Uint8Array, char: Int8Array, schar: Int8Array, uchar: Uint8Array, int: Int16Array, uint: Uint16Array, long: Int32Array, ulong: Uint32Array, float: Float64Array};
function arr(kind, dims, init, mk){
  const build = (d, data) => {
    const n = dims[d];
    if (d === dims.length - 1){
      let a;
      if (KIND[kind]) a = new KIND[kind](n);
      else { a = new Array(n); for (let i = 0; i < n; i++) a[i] = kind === 'str' ? '' : mk ? mk() : 0; }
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
function clone(o){
  if (o === null || typeof o !== 'object') return o;
  if (ArrayBuffer.isView(o)) return o.slice();
  if (Array.isArray(o)) return o.map(clone);
  const r = {}; for (const k in o) r[k] = clone(o[k]); return r;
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
      case 's': s = a[1] === 's' ? String(v) : cs(v); if (pr !== undefined) s = s.slice(0, +pr); break;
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

/* ============================== runtime ============================== */
function create(prog, hooks){
  hooks = hooks || {};
  const rt = {t: 0, loops: 0, done: false, error: null, devices: [], log: [], warnings: []};
  const pins = rt.pins = [];
  for (let i = 0; i < 20; i++) pins.push({mode: 0, out: 0, pwm: null, tone: 0, changed: 0, last: 0});
  const $ = rt.$ = {b: SLICE};
  const nowUs = () => rt.t + (SLICE - $.b);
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
    const sb = $.b, ss = sleeping, sw = wake;
    try {
      $.b = SLICE;
      if (I.gen){ const g = I.fn(); for (let k = 0; k < 50; k++){ $.b = SLICE; if (g.next().done) break; } sleeping = ss; wake = sw; }
      else I.fn();
    } catch (e){ fail(e); }
    $.b = sb;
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
    strcpy: (d, s) => { putStr(d, cs(s)); }, strncpy: (d, s, n) => { const x = cs(s).slice(0, n); for (let i = 0; i < n && i < d.length; i++) d[i] = i < x.length ? x.charCodeAt(i) : 0; },
    strcat: (d, s) => { putStr(d, cs(d) + cs(s)); }, strncat: (d, s, n) => { putStr(d, cs(d) + cs(s).slice(0, n)); },
    atoi: s => Sm.toInt(cs(s)) << 16 >> 16, atol: s => Sm.toInt(cs(s)), atof: s => Sm.toFloat(cs(s)), strtod: s => Sm.toFloat(cs(s)),
    itoa: (v, d, b) => { putStr(d, b === 10 || !b ? String(v) : ((b === 10 ? v : v & 65535) >>> 0).toString(b)); },
    ltoa: (v, d, b) => { putStr(d, b === 10 || !b ? String(v) : (v >>> 0).toString(b)); },
    utoa: (v, d, b) => { putStr(d, (v >>> 0).toString(b || 10)); },
    dtostrf: (v, w, p, d) => { let s = ff(v, p); s = w < 0 ? s.padEnd(-w) : s.padStart(w); putStr(d, s); },
    memset: (d, v, n) => { for (let i = 0; i < n && i < d.length; i++) d[i] = v; },
    S: (v, kind, x) => kind === 'f' ? ff(v, x === undefined ? 2 : x) : fmtI(v, x).toLowerCase(),
    ff, cs, ci, arr, clone, sprintf, Sm
  });
  $.toUpperCase = $.toupper; $.toLowerCase = $.tolower;
  $.isdigit = $.isDigit; $.isalpha = $.isAlpha; $.isalnum = $.isAlphaNumeric; $.isspace = $.isSpace; $.isupper = $.isUpperCase; $.islower = $.isLowerCase; $.ispunct = $.isPunct; $.isxdigit = $.isHexadecimalDigit; $.isprint = $.isPrintable;

  /* ---------- Serial ---------- */
  const rx = [];
  let txFree = 0;
  const SER = {
    baud: 0, timeout: 1000,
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
    write(v, tag, n){ if (tag === 'a' && n !== undefined) return this.send(cs(v).slice(0, n)); return this.send(fmt(v, tag === 'i' ? 'w' : tag)); },
    available: () => rx.length,
    availableForWrite: () => 63,
    read: () => rx.length ? rx.shift() : -1,
    peek: () => rx.length ? rx[0] : -1,
    flush(){}, setTimeout(ms){ this.timeout = ms; },
    *waitByte(){ const end = nowUs() + this.timeout * 1000; while (!rx.length){ if (nowUs() >= end) return -1; sleepUntil(Math.min(end, nowUs() + 1000)); yield 1; } return rx.shift(); },
    *peekWait(){ const end = nowUs() + this.timeout * 1000; while (!rx.length){ if (nowUs() >= end) return -1; sleepUntil(Math.min(end, nowUs() + 1000)); yield 1; } return rx[0]; },
    *parseNum(float){
      let c;
      for (;;){ c = yield* this.peekWait(); if (c < 0) return 0; if (c === 45 || (c >= 48 && c <= 57) || (float && c === 46)) break; rx.shift(); }
      let s = '';
      for (;;){ c = yield* this.peekWait(); if (c < 0) break; if ((c >= 48 && c <= 57) || (c === 45 && !s) || (float && c === 46 && !s.includes('.'))){ s += String.fromCharCode(c); rx.shift(); } else break; }
      return float ? (parseFloat(s) || 0) : (parseInt(s, 10) | 0 || 0);
    },
    *parseInt(){ return yield* this.parseNum(false); },
    *parseFloat(){ return yield* this.parseNum(true); },
    *readString(){ let s = ''; for (;;){ const c = yield* this.waitByte(); if (c < 0) return s; s += String.fromCharCode(c); } },
    *readStringUntil(t){ let s = ''; for (;;){ const c = yield* this.waitByte(); if (c < 0 || c === (t & 255)) return s; s += String.fromCharCode(c); } },
    *readBytes(buf, n){ let k = 0; while (k < n && k < buf.length){ const c = yield* this.waitByte(); if (c < 0) break; buf[k++] = c; } return k; },
    *readBytesUntil(t, buf, n){ let k = 0; while (k < n && k < buf.length){ const c = yield* this.waitByte(); if (c < 0 || c === (t & 255)) break; buf[k++] = c; } return k; },
    *find(x){ x = cs(x); let i = 0; for (;;){ const c = yield* this.waitByte(); if (c < 0) return 0; i = c === x.charCodeAt(i) ? i + 1 : (c === x.charCodeAt(0) ? 1 : 0); if (i === x.length) return 1; } }
  };
  $.Serial = SER;
  rt.serialIn = s => { for (let i = 0; i < s.length; i++) rx.push(s.charCodeAt(i) & 255); };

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

  /* ---------- running ---------- */
  function fail(e){
    if (rt.error) return;
    let msg = e && e.message || String(e);
    if (e instanceof RangeError && /call stack/i.test(msg)) msg = 'the sketch ran out of memory (stack overflow): a function keeps calling itself';
    rt.error = 'runtime error: ' + msg; rt.done = true;
    hooks.error && hooks.error(rt.error);
  }
  let P = null, gen = null, phase = 'setup';
  try { P = prog.make($); } catch (e){ fail(e); }
  rt.phase = () => phase;
  // run until the virtual clock passes `target` µs, or until `capMs` of real time is used
  rt.runUntil = (target, capMs) => {
    if (!P || rt.done) return;
    const t0 = now(); capMs = capMs === undefined ? Infinity : capMs;
    for (;;){
      if (rt.done) return;
      if (sleeping){ if (wake > target){ rt.t = Math.max(rt.t, target); return; } rt.t = Math.max(rt.t, wake); sleeping = false; }
      if (rt.t >= target) return;
      if (!gen) gen = phase === 'setup' ? P.setup() : P.loop();
      $.b = SLICE;
      let r;
      try { r = gen.next(); } catch (e){ fail(e); return; }
      rt.t += SLICE - $.b; $.b = SLICE;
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
return {create, FONT, glyph, fmt, ff, cs, sprintf, SLICE, PWM};
});
