/* Arduino sketch compiler. It reads the C/C++ that Arduino sketches use and compiles it to JavaScript
   generator functions that the simulator (ino-rt.js) runs. The types follow the Arduino Uno (AVR):
   int is 16-bit, long 32-bit, float and double are the same, so overflow and integer division behave as on the board.
   Covered: the preprocessor (#define, #if…), all C operators and statements, functions (overloads by argument count,
   default and reference parameters), arrays (also 2D), struct, enum, typedef, String, char arrays, your own classes
   (constructors, inheritance, virtual methods, operators, static members), pointers and references, new / delete,
   function pointers and lambdas, class and function templates, namespaces, the ports (PORTB…), and the usual libraries
   (Serial, LiquidCrystal(_I2C), Servo, Adafruit_SSD1306, Adafruit_NeoPixel, DHT, Keypad, Wire, EEPROM, SPI, SoftwareSerial,
   SD, Stepper, AccelStepper, NewPing, RTClib, TimerOne). goto, interrupt vectors (ISR) with the timer, pin-change and ADC registers. Not covered: unions, exceptions, the STL. */
(function(root, factory){
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else { root.EC = root.EC || {}; root.EC.inoCC = M; }
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
class CompileError extends Error { constructor(msg, line){ super(msg); this.line = line; } }
const err = (msg, line) => { throw new CompileError(msg, line); };

/* ============================== preprocessor and tokens ============================== */
const PUNCT = ['>>=', '<<=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '~', '&', '|', '^', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}', '#'];
const ESC = {n: 10, t: 9, r: 13, 0: 0, '\\': 92, '"': 34, "'": 39, a: 7, b: 8, f: 12, v: 11, '?': 63};
function readEsc(s, i){ // s[i] is the char after the backslash -> [code, length]
  const c = s[i];
  if (c === 'x'){ const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 1)); return [m ? parseInt(m[0], 16) : 0, 1 + (m ? m[0].length : 0)]; }
  if (/[0-7]/.test(c)){ const m = /^[0-7]{1,3}/.exec(s.slice(i)); return [parseInt(m[0], 8) & 255, m[0].length]; }
  return [c in ESC ? ESC[c] : c.charCodeAt(0), 1];
}
function tokenize(s, line = 1){
  const T = []; let i = 0;
  while (i < s.length){
    const c = s[i];
    if (c === '\n'){ line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v'){ i++; continue; }
    if (c === '/' && s[i + 1] === '/'){ while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*'){ const j = s.indexOf('*/', i + 2), e = j < 0 ? s.length : j + 2; for (let k = i; k < e; k++) if (s[k] === '\n') line++; i = e; continue; }
    if ((c >= '0' && c <= '9') || (c === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')){
      const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)([uUlLfF]*)/.exec(s.slice(i, i + 80));
      T.push({t: 'num', v: m[1], suf: m[2].toLowerCase(), line}); i += m[0].length; continue;
    }
    if (/[A-Za-z_]/.test(c)){ const m = /^[A-Za-z_]\w*/.exec(s.slice(i, i + 300)); T.push({t: 'id', v: m[0], line}); i += m[0].length; continue; }
    if (c === '"'){
      let j = i + 1, v = '';
      while (j < s.length && s[j] !== '"'){ if (s[j] === '\n') err('missing terminating " character', line); if (s[j] === '\\'){ const [code, n] = readEsc(s, j + 1); v += String.fromCharCode(code); j += 1 + n; } else v += s[j++]; }
      if (j >= s.length) err('missing terminating " character', line);
      const prev = T[T.length - 1];
      if (prev && prev.t === 'str') prev.v += v; else T.push({t: 'str', v, line});
      i = j + 1; continue;
    }
    if (c === "'"){
      let j = i + 1, code;
      if (s[j] === '\\'){ const [cd, n] = readEsc(s, j + 1); code = cd; j += 1 + n; } else { code = s.charCodeAt(j); j++; }
      if (s[j] !== "'") err('missing terminating \' character', line);
      T.push({t: 'chr', v: code, line}); i = j + 1; continue;
    }
    const p = PUNCT.find(q => s.startsWith(q, i));
    if (!p) err(`stray '${c}' in program`, line);
    T.push({t: 'op', v: p, line}); i += p.length;
  }
  return T;
}
const stripComments = s => s.replace(/\/\*.*?\*\//g, ' ').replace(/\/\/.*$/, '');
function evalIf(expr, defs, line){
  let e = expr.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => defs.has(a || b) ? '1' : '0');
  for (let k = 0; k < 8; k++) e = e.replace(/[A-Za-z_]\w*/g, w => { const d = defs.get(w); return d && !d.params ? (d.body.trim() || '1') : (w === 'true' ? '1' : '0'); });
  e = e.replace(/(\d+)[uUlL]+/g, '$1');
  if (!/^[\d\s()+\-*/%<>=!&|~^?:xXa-fA-F.]*$/.test(e)) err('#if expression not understood', line);
  try { return !!Function('"use strict";return (' + (e.trim() || '0') + ')')(); } catch (x){ err('#if expression not understood', line); }
}
function preprocess(src){
  const lines = src.replace(/\r\n?/g, '\n').split('\n'), out = [], defs = new Map(), stack = [], includes = [];
  const active = () => stack.every(s => s.on);
  for (let i = 0; i < lines.length; i++){
    const m = /^\s*#\s*(\w*)\s*(.*)$/.exec(lines[i]);
    if (!m){ out.push(active() ? lines[i] : ''); continue; }
    let rest = m[2]; const at = i + 1;
    out.push('');
    while (/\\\s*$/.test(rest) && i + 1 < lines.length){ rest = rest.replace(/\\\s*$/, ' ') + lines[++i]; out.push(''); }
    rest = stripComments(rest).trim();
    const d = m[1];
    if (d === 'ifdef' || d === 'ifndef'){ const has = defs.has(rest.split(/\s/)[0]); const on = d === 'ifdef' ? has : !has; stack.push({on, done: on}); continue; }
    if (d === 'if'){ const on = active() && evalIf(rest, defs, at); stack.push({on, done: on}); continue; }
    if (d === 'elif'){ const s = stack[stack.length - 1]; if (!s) err('#elif without #if', at); if (s.done) s.on = false; else { s.on = evalIf(rest, defs, at); s.done = s.on; } continue; }
    if (d === 'else'){ const s = stack[stack.length - 1]; if (!s) err('#else without #if', at); s.on = !s.done; s.done = true; continue; }
    if (d === 'endif'){ if (!stack.pop()) err('#endif without #if', at); continue; }
    if (!active()) continue;
    if (d === 'define'){
      const dm = /^([A-Za-z_]\w*)(\(([^)]*)\))?\s*([\s\S]*)$/.exec(rest); if (!dm) err('macro names must be identifiers', at);
      defs.set(dm[1], {params: dm[2] != null ? dm[3].split(',').map(x => x.trim()).filter(Boolean) : null, body: dm[4], line: at}); continue;
    }
    if (d === 'undef'){ defs.delete(rest); continue; }
    if (d === 'include'){ includes.push(rest.replace(/[<>"]/g, '').trim()); continue; }
    if (d === 'error') err('#error ' + rest, at);
    // #pragma, #line, #warning: ignored
  }
  if (stack.length) err('unterminated #if', lines.length);
  return {text: out.join('\n'), defs, includes};
}
function expand(toks, defs){
  const cache = new Map();
  const bodyOf = (name, d) => { if (!cache.has(name)) cache.set(name, tokenize(d.body, d.line)); return cache.get(name); };
  function run(list, hide){
    const out = [];
    for (let i = 0; i < list.length; i++){
      const t = list[i];
      if (t.t !== 'id' || !defs.has(t.v) || hide.has(t.v)){ out.push(t); continue; }
      const d = defs.get(t.v), h = new Set(hide).add(t.v);
      if (!d.params){ out.push(...run(bodyOf(t.v, d).map(x => Object.assign({}, x, {line: t.line})), h)); continue; }
      if (!list[i + 1] || list[i + 1].v !== '('){ out.push(t); continue; }
      const args = [[]]; let depth = 0, j = i + 2;
      for (; j < list.length; j++){
        const x = list[j];
        if (x.v === '(' && x.t === 'op') depth++;
        if (x.v === ')' && x.t === 'op'){ if (!depth) break; depth--; }
        if (x.v === ',' && x.t === 'op' && !depth){ args.push([]); continue; }
        args[args.length - 1].push(x);
      }
      if (j >= list.length) err(`unterminated argument list invoking macro "${t.v}"`, t.line);
      if (d.params.length === 0 && args.length === 1 && !args[0].length) args.length = 0;
      if (args.length !== d.params.length) err(`macro "${t.v}" passed ${args.length} arguments, but takes ${d.params.length}`, t.line);
      const sub = [];
      for (const b of bodyOf(t.v, d)){ const k = b.t === 'id' ? d.params.indexOf(b.v) : -1; if (k >= 0) sub.push(...args[k].map(x => Object.assign({}, x, {line: t.line}))); else sub.push(Object.assign({}, b, {line: t.line})); }
      out.push(...run(sub, h));
      i = j;
    }
    return out;
  }
  return run(toks, new Set());
}

/* ============================== types ============================== */
const NUM = new Set(['bool', 'char', 'schar', 'uchar', 'int', 'uint', 'long', 'ulong', 'float']);
const RANK = {bool: 1, char: 1, schar: 1, uchar: 1, int: 1, uint: 2, long: 3, ulong: 4};
const SIZE = {bool: 1, char: 1, schar: 1, uchar: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4, cstr: 2, String: 6, void: 1};
const isNum = t => typeof t === 'string' && NUM.has(t);
const isInt = t => isNum(t) && t !== 'float';
const isArr = t => t && typeof t === 'object' && t.arr !== undefined;
const isStr = t => t === 'String' || t === 'cstr';
// pointers: {ptr: T}. A pointer to a struct or a library object is the object itself; to a number it is {a: array, i: index}. char* is 'cstr'.
const isPtr = t => !!t && typeof t === 'object' && t.ptr !== undefined;
const isFp = t => !!t && typeof t === 'object' && t.fp !== undefined;   // pointer to a function: {fp: {ret, params}}
const isMf = t => !!t && typeof t === 'object' && t.mf !== undefined;   // pointer to a member function: {mf: {cls, ret, params}}, called with the object first
const isSt = t => typeof t === 'string' && t.startsWith('struct:');
const isObj = t => typeof t === 'string' && t.startsWith('obj:');
const isRefT = t => isSt(t) || isObj(t);
const ptrTo = (t, n = 1) => { for (let k = 0; k < n; k++) t = t === 'char' || t === 'schar' ? 'cstr' : {ptr: t}; return t; };
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isCharArr = t => isArr(t) && t.dims.length === 1 && (t.arr === 'char' || t.arr === 'uchar' || t.arr === 'schar');
const promote = t => RANK[t] === 1 ? 'int' : t;
function common(a, b){ if (a === 'float' || b === 'float') return 'float'; a = promote(a); b = promote(b); return RANK[a] >= RANK[b] ? a : b; }
function wrap(t, c){
  switch (t){
    case 'int': return `((${c})<<16>>16)`;
    case 'uint': return `((${c})&65535)`;
    case 'long': return `((${c})|0)`;
    case 'ulong': return `((${c})>>>0)`;
    case 'char': case 'schar': return `((${c})<<24>>24)`;
    case 'uchar': return `((${c})&255)`;
    case 'bool': return `((${c})?1:0)`;
    default: return c;
  }
}
const P = c => `(${c})`;
const tname = t => t && t.tp ? '$' + t.tp : isPtr(t) ? tname(t.ptr) + '*' : isMf(t) ? `${tname(t.mf.ret)} (${t.mf.cls}::*)(${t.mf.params.map(tname).join(', ')})` : isFp(t) ? `${tname(t.fp.ret)} (*)(${t.fp.params.map(tname).join(', ')})` : isArr(t) ? `${tname(t.arr)}[${t.dims.join('][')}]` : String(t).replace(/^(obj|struct):/, '').replace(/^uchar$/, 'byte').replace(/^ulong$/, 'unsigned long').replace(/^uint$/, 'unsigned int').replace(/^schar$/, 'int8_t').replace(/^cstr$/, 'const char*');
const BASE = {void: 'void', bool: 'bool', boolean: 'bool', char: 'char', short: 'int', int: 'int', long: 'long', float: 'float', double: 'float', byte: 'uchar', word: 'uint',
  String: 'String', size_t: 'uint', int8_t: 'schar', uint8_t: 'uchar', int16_t: 'int', uint16_t: 'uint', int32_t: 'long', uint32_t: 'ulong', int64_t: 'long', uint64_t: 'ulong', auto: 'auto'};
const QUAL = new Set(['class', 'typename', 'virtual', 'explicit', 'mutable', 'const', 'volatile', 'static', 'inline', 'extern', 'register', 'constexpr', 'PROGMEM', 'signed', 'unsigned', 'struct', 'enum']);

/* ============================== libraries ============================== */
// m: methods {name: [return type, yields?]}; print-like methods get the argument's type tag
const PRINTM = {print: ['uint'], println: ['uint'], write: ['uint']};
const LIBS = {
  Serial: {obj: true, m: Object.assign({begin: ['void'], end: ['void'], available: ['int'], read: ['int'], peek: ['int'], flush: ['void'], setTimeout: ['void'], availableForWrite: ['int'],
    parseInt: ['long', 1], parseFloat: ['float', 1], readString: ['String', 1], readStringUntil: ['String', 1], readBytes: ['uint', 1], readBytesUntil: ['uint', 1], find: ['bool', 1]}, PRINTM)},
  Wire: {obj: true, m: {begin: ['void'], beginTransmission: ['void'], endTransmission: ['uchar'], write: ['uint'], requestFrom: ['uchar'], available: ['int'], read: ['int'], setClock: ['void']}},
  EEPROM: {obj: true, m: {read: ['uchar'], write: ['void'], update: ['void'], length: ['uint'], get: ['void'], put: ['void']}},
  LiquidCrystal: {m: Object.assign({begin: ['void'], clear: ['void'], home: ['void'], setCursor: ['void'], cursor: ['void'], noCursor: ['void'], blink: ['void'], noBlink: ['void'], display: ['void'], noDisplay: ['void'],
    scrollDisplayLeft: ['void'], scrollDisplayRight: ['void'], autoscroll: ['void'], noAutoscroll: ['void'], leftToRight: ['void'], rightToLeft: ['void'], createChar: ['void']}, PRINTM)},
  Servo: {m: {attach: ['uchar'], detach: ['void'], write: ['void'], writeMicroseconds: ['void'], read: ['int'], readMicroseconds: ['int'], attached: ['bool']}},
  Adafruit_SSD1306: {m: Object.assign({begin: ['bool'], clearDisplay: ['void'], display: ['void'], setTextSize: ['void'], setTextColor: ['void'], setCursor: ['void'], setTextWrap: ['void'], cp437: ['void'],
    drawPixel: ['void'], drawLine: ['void'], drawFastHLine: ['void'], drawFastVLine: ['void'], drawRect: ['void'], fillRect: ['void'], drawCircle: ['void'], fillCircle: ['void'], drawRoundRect: ['void'], fillRoundRect: ['void'],
    drawTriangle: ['void'], fillTriangle: ['void'], drawBitmap: ['void'], fillScreen: ['void'], invertDisplay: ['void'], width: ['int'], height: ['int'], getCursorX: ['int'], getCursorY: ['int'], setRotation: ['void'], dim: ['void'],
    startscrollright: ['void'], startscrollleft: ['void'], stopscroll: ['void'], drawChar: ['void']}, PRINTM)},
  Adafruit_NeoPixel: {m: {begin: ['void'], show: ['void'], setPixelColor: ['void'], getPixelColor: ['ulong'], clear: ['void'], setBrightness: ['void'], getBrightness: ['uchar'], numPixels: ['uint'], fill: ['void'],
    Color: ['ulong'], ColorHSV: ['ulong'], gamma32: ['ulong'], setPin: ['void'], updateLength: ['void']}, st: {Color: 'ulong', ColorHSV: 'ulong', gamma32: 'ulong', gamma8: 'uchar'}},
  DHT: {m: {begin: ['void'], readTemperature: ['float'], readHumidity: ['float'], computeHeatIndex: ['float'], convertCtoF: ['float'], convertFtoC: ['float']}},
  Keypad: {m: {getKey: ['char'], waitForKey: ['char', 1], getState: ['int'], isPressed: ['bool'], setDebounceTime: ['void'], setHoldTime: ['void'], keyStateChanged: ['bool'], getKeys: ['bool']}}
};
LIBS.LiquidCrystal_I2C = {m: Object.assign({init: ['void'], backlight: ['void'], noBacklight: ['void'], setBacklight: ['void']}, LIBS.LiquidCrystal.m)};
LIBS.SPI = {obj: true, m: {begin: ['void'], end: ['void'], beginTransaction: ['void'], endTransaction: ['void'], transfer: ['uchar'], transfer16: ['uint'], setClockDivider: ['void'], setDataMode: ['void'], setBitOrder: ['void']}};
LIBS.SPISettings = {m: {}};
LIBS.Print = {m: PRINTM};
LIBS.SoftwareSerial = {m: Object.assign({listen: ['bool'], isListening: ['bool'], overflow: ['bool']}, LIBS.Serial.m)};
LIBS.Stream = {m: LIBS.Serial.m}; LIBS.HardwareSerial = {m: LIBS.Serial.m};
LIBS.File = {m: Object.assign({available: ['int'], read: ['int'], peek: ['int'], close: ['void'], flush: ['void'], seek: ['bool'], position: ['ulong'], size: ['ulong'], name: ['cstr'], isDirectory: ['bool'], openNextFile: ['obj:File'], rewindDirectory: ['void'],
  parseInt: ['long', 1], parseFloat: ['float', 1], readString: ['String', 1], readStringUntil: ['String', 1], readBytes: ['uint', 1], readBytesUntil: ['uint', 1], find: ['bool', 1], setTimeout: ['void']}, PRINTM)};
LIBS.SD = {obj: true, m: {begin: ['bool'], open: ['obj:File'], exists: ['bool'], remove: ['bool'], mkdir: ['bool'], rmdir: ['bool']}};
LIBS.Timer1 = {obj: true, m: {initialize: ['void'], setPeriod: ['void'], attachInterrupt: ['void'], detachInterrupt: ['void'], start: ['void'], stop: ['void'], restart: ['void'], resume: ['void'], pwm: ['void'], setPwmDuty: ['void'], disablePwm: ['void']}};
const LIBOBJ = {Serial: 'Serial', Wire: 'Wire', EEPROM: 'EEPROM', SPI: 'SPI', SD: 'SD', Timer1: 'Timer1'};
// libraries written in C++ and compiled with the sketch, so their steps and pulses reach the pins as on a board
const SRC = {
  'Stepper.h': `class Stepper { public:
  Stepper(int n, int a, int b) : per(n), k(2) { p[0] = a; p[1] = b; init(); }
  Stepper(int n, int a, int b, int c, int d) : per(n), k(4) { p[0] = a; p[1] = b; p[2] = c; p[3] = d; init(); }
  void setSpeed(long rpm) { wait = 60L * 1000L * 1000L / per / rpm; }
  void step(int n) { int left = abs(n); int dir = n > 0 ? 1 : -1; while (left > 0) { unsigned long now = micros(); if (now - last >= wait) { last = now; pos += dir; if (pos >= per) pos = 0; if (pos < 0) pos = per - 1; left--; drive(pos % 4); } else delayMicroseconds(wait - (now - last)); } }
  int version() { return 5; }
  private: int per; int k; int p[4]; unsigned long wait = 0; unsigned long last = 0; int pos = 0;
  void init() { for (int i = 0; i < k; i++) pinMode(p[i], OUTPUT); }
  void drive(int s) { static const byte T4[4] = {0b0101, 0b0110, 0b1010, 0b1001}; static const byte T2[4] = {0b10, 0b11, 0b01, 0b00}; for (int i = 0; i < k; i++) digitalWrite(p[i], ((k == 4 ? T4[s] : T2[s]) >> i) & 1); } };`,
  'AccelStepper.h': `class AccelStepper { public:
  enum MotorInterfaceType { FUNCTION = 0, DRIVER = 1, FULL2WIRE = 2, FULL3WIRE = 3, FULL4WIRE = 4, HALF3WIRE = 6, HALF4WIRE = 8 };
  AccelStepper(int type = 4, int a = 2, int b = 3, int c = 4, int d = 5) : k(type) { p[0] = a; p[1] = b; p[2] = c; p[3] = d; for (int i = 0; i < (k == 1 || k == 2 ? 2 : 4); i++) pinMode(p[i], OUTPUT); }
  void setMaxSpeed(float v) { vmax = v; } float maxSpeed() { return vmax; } void setAcceleration(float a) { acc = a; } void setSpeed(float v) { sp = constrain(v, -vmax, vmax); } float speed() { return sp; }
  void moveTo(long x) { target = x; } void move(long d) { target = pos + d; } long currentPosition() { return pos; } long targetPosition() { return target; } long distanceToGo() { return target - pos; }
  void setCurrentPosition(long x) { pos = x; target = x; sp = 0; } bool isRunning() { return sp != 0 || target != pos; }
  void stop() { if (sp != 0) { long d = sp * sp / (2 * acc) + 1; if (sp > 0) move(d); else move(-d); } }
  bool runSpeed() { if (sp == 0) return false; unsigned long now = micros(); if (now - last >= (unsigned long)(1000000.0 / fabs(sp))) { pos += sp > 0 ? 1 : -1; last = now; drive(); return true; } return false; }
  bool run() { long d = target - pos; if (d == 0 && fabs(sp) <= sqrt(2 * acc) + 1) { sp = 0; return false; } unsigned long now = micros(); if (sp == 0) { sp = d > 0 ? sqrt(2 * acc) : -sqrt(2 * acc); if (fabs(sp) > vmax) sp = sp > 0 ? vmax : -vmax; }
    if (runSpeed()) { d = target - pos; float stopD = sp * sp / (2 * acc); float dv = acc / fabs(sp); if ((d > 0) == (sp > 0) && fabs((float)d) > stopD) { if (fabs(sp) < vmax) sp += sp > 0 ? dv : -dv; } else { float ns = sp + (sp > 0 ? -dv : dv); if ((ns > 0) == (sp > 0) && fabs(ns) > 1) sp = ns; else if (d == 0) sp = 0; else sp = d > 0 ? sqrt(2 * acc) : -sqrt(2 * acc); } if (sp > vmax) sp = vmax; if (sp < -vmax) sp = -vmax; } return isRunning(); }
  void runToPosition() { while (run()) delayMicroseconds(20); } void runToNewPosition(long x) { moveTo(x); runToPosition(); } bool runSpeedToPosition() { if (target == pos) return false; sp = target > pos ? fabs(sp) : -fabs(sp); return runSpeed(); }
  void setPinsInverted(bool a = false, bool b = false, bool c = false) { } void setEnablePin(int e) { } void enableOutputs() { } void disableOutputs() { }
  private: int k; int p[4]; long pos = 0; long target = 0; float sp = 0; float vmax = 1; float acc = 1; unsigned long last = 0;
  void drive() { if (k == 1) { digitalWrite(p[1], sp > 0); digitalWrite(p[0], HIGH); delayMicroseconds(1); digitalWrite(p[0], LOW); return; } static const byte H[8] = {1, 5, 4, 6, 2, 10, 8, 9}; static const byte T[4] = {5, 6, 10, 9}; int s = k == 8 ? H[(int)(pos & 7)] : T[(int)(pos & 3)]; for (int i = 0; i < 4; i++) digitalWrite(p[i], (s >> i) & 1); } };`,
  'NewPing.h': `class NewPing { public: NewPing(byte t, byte e, unsigned int m = 500) : tr(t), ec(e), mx(m) { pinMode(tr, OUTPUT); pinMode(ec, INPUT); }
  unsigned int ping(unsigned int m = 0) { digitalWrite(tr, LOW); delayMicroseconds(4); digitalWrite(tr, HIGH); delayMicroseconds(10); digitalWrite(tr, LOW); unsigned long us = pulseIn(ec, HIGH, 30000); return us > (m ? m : mx) * 58UL ? 0 : us; }
  unsigned long ping_cm(unsigned int m = 0) { return (ping(m) + 28) / 57; } unsigned long ping_in(unsigned int m = 0) { return (ping(m) + 73) / 146; }
  unsigned long ping_median(byte n = 5, unsigned int m = 0) { unsigned int v[15]; byte c = 0; for (byte i = 0; i < n && i < 15; i++) { unsigned int x = ping(m); if (x) { byte j = c; while (j > 0 && v[j - 1] > x) { v[j] = v[j - 1]; j--; } v[j] = x; c++; } delay(29); } return c ? v[c / 2] : 0; }
  static unsigned int convert_cm(unsigned int us) { return (us + 28) / 57; } static unsigned int convert_in(unsigned int us) { return (us + 73) / 146; } private: byte tr; byte ec; unsigned int mx; };`,
  'RTClib.h': `class TimeSpan { public: TimeSpan(long s = 0) : t(s) { } TimeSpan(int d, int h, int m, int s) : t(d * 86400L + h * 3600L + m * 60L + s) { } int days() const { return t / 86400L; } int hours() const { return t / 3600L % 24; } int minutes() const { return t / 60L % 60; } int seconds() const { return t % 60; } long totalseconds() const { return t; } private: long t; };
class DateTime { public:
  DateTime(unsigned long u = 946684800UL) { set(u); }
  DateTime(int y, byte mo, byte d, byte h = 0, byte mi = 0, byte s = 0) { long n = dn(y, mo, d); set((unsigned long)n * 86400UL + h * 3600UL + mi * 60UL + s); }
  DateTime(const char *date, const char *time) { static const char M[] = "JanFebMarAprMayJunJulAugSepOctNovDec"; int mo = 1; for (int i = 0; i < 12; i++) if (strncmp(M + i * 3, date, 3) == 0) mo = i + 1; set((unsigned long)dn(atoi(date + 7), mo, atoi(date + 4)) * 86400UL + atoi(time) * 3600UL + atoi(time + 3) * 60UL + atoi(time + 6)); }
  int year() const { return y; } byte month() const { return mo; } byte day() const { return d; } byte hour() const { return ut / 3600UL % 24; } byte minute() const { return ut / 60UL % 60; } byte second() const { return ut % 60; } byte twelveHour() const { byte h = hour() % 12; return h ? h : 12; } bool isPM() const { return hour() >= 12; }
  byte dayOfTheWeek() const { return (ut / 86400UL + 4) % 7; } unsigned long unixtime() const { return ut; } bool isValid() const { return true; }
  DateTime operator+(const TimeSpan &s) const { return DateTime(ut + s.totalseconds()); } DateTime operator-(const TimeSpan &s) const { return DateTime(ut - s.totalseconds()); } TimeSpan operator-(const DateTime &o) const { return TimeSpan((long)(ut - o.ut)); }
  bool operator<(const DateTime &o) const { return ut < o.ut; } bool operator>(const DateTime &o) const { return ut > o.ut; } bool operator==(const DateTime &o) const { return ut == o.ut; } bool operator<=(const DateTime &o) const { return ut <= o.ut; } bool operator>=(const DateTime &o) const { return ut >= o.ut; } bool operator!=(const DateTime &o) const { return ut != o.ut; }
  private: unsigned long ut; int y; byte mo; byte d;
  static long dn(long y, int m, int d) { if (m <= 2) { y--; m += 12; } return 365L * y + y / 4 - y / 100 + y / 400 + (153L * (m - 3) + 2) / 5 + d - 719469L; }
  void set(unsigned long u) { ut = u; long z = u / 86400UL + 719468L; long era = z / 146097L; long doe = z - era * 146097L; long yoe = (doe - doe / 1460 + doe / 36524L - doe / 146096L) / 365; long doy = doe - (365 * yoe + yoe / 4 - yoe / 100); int mp = (5 * doy + 2) / 153; d = doy - (153 * mp + 2) / 5 + 1; mo = mp < 10 ? mp + 3 : mp - 9; y = yoe + era * 400 + (mo <= 2); } };
class RTC_Base { public: bool begin() { return true; } void adjust(const DateTime &t) { base = t.unixtime() - millis() / 1000; set = true; } DateTime now() { return DateTime((set ? base : _rtcstart()) + millis() / 1000); } bool lostPower() { return !set; } bool isrunning() { return true; } bool initialized() { return true; } float getTemperature() { return 25.0; } private: unsigned long base = 0; bool set = false; };
class RTC_DS3231 : public RTC_Base { }; class RTC_DS1307 : public RTC_Base { }; class RTC_PCF8523 : public RTC_Base { }; class RTC_Millis : public RTC_Base { };`
};
// headers that need nothing more
const HEADERS = /^(Arduino|SPI|SoftwareSerial|SD|FS|Wire|EEPROM|Servo|LiquidCrystal(_I2C)?|Adafruit_(GFX|SSD1306|NeoPixel|Sensor)|DHT|DHT_U|Keypad|TimerOne|Stepper|AccelStepper|NewPing|RTClib|math|stdio|stdlib|string|stdint|stdbool|stddef|limits|ctype|float|Print|Stream|WString|HardwareSerial|avr\/.*|util\/.*|Fonts\/.*|new|cmath|cstdint|cstring)(\.h)?$/i;

/* builtin functions: r = return type ('=' same as first argument, '~' common of the numeric arguments), a = argument kinds,
   n number, s text (String, char*, char[]), d destination char array, x anything, y = waits (makes the caller a generator) */
const FN = {};
const def = (names, r, a, y) => names.split(' ').forEach(n => { FN[n] = {r, a, y: !!y}; });
def('pinMode digitalWrite analogWrite', 'void', 'nn');
def('digitalRead analogRead', 'int', 'n');
def('analogReference analogReadResolution analogWriteResolution randomSeed noTone detachInterrupt', 'void', 'n');
def('interrupts noInterrupts yield', 'void', '');
def('delay delayMicroseconds', 'void', 'n', 1);
def('millis micros', 'ulong', '');
def('tone', 'void', 'nnn');
def('pulseIn pulseInLong', 'ulong', 'nnn', 1);
def('shiftOut', 'void', 'nnnn'); def('shiftIn', 'uchar', 'nnn');
def('digitalPinToInterrupt', 'int', 'n');
def('map', 'long', 'nnnnn');
def('random', 'long', 'nn');
def('sin cos tan asin acos atan sinh cosh tanh sqrt exp log log10 log2 floor ceil trunc fabs cbrt radians degrees', 'float', 'n');
def('pow atan2 fmod hypot fmin fmax', 'float', 'nn');
def('round lround', 'long', 'n');
def('isnan isinf', 'bool', 'n');
def('bitRead', 'int', 'nn'); def('bit', 'ulong', 'n'); def('highByte lowByte', 'uchar', 'n'); def('makeWord word', 'uint', 'nn');
def('isDigit isAlpha isAlphaNumeric isSpace isWhitespace isUpperCase isLowerCase isPunct isHexadecimalDigit isPrintable isControl isGraph isAscii', 'bool', 'n');
def('isdigit isalpha isalnum isspace isupper islower ispunct isxdigit isprint toupper tolower toUpperCase toLowerCase', 'int', 'n');
def('strlen', 'uint', 's'); def('strcmp strcasecmp', 'int', 'ss'); def('strncmp', 'int', 'ssn');
def('strcpy strcat strcpy_P strcat_P', 'cstr', 'ds'); def('strncpy strncat strncpy_P', 'cstr', 'dsn'); def('strcmp_P', 'int', 'ss'); def('strlen_P', 'uint', 's');
def('strchr strrchr', 'cstr', 'sn'); def('strstr strtok strpbrk', 'cstr', 'ss'); def('strtol', 'long', 'spn'); def('strtoul', 'ulong', 'spn');
def('memcpy memmove memcpy_P', 'void', 'ppn'); def('memcmp', 'int', 'ppn'); def('free', 'void', 'p'); def('_rtcstart', 'ulong', '');
def('_delay_ms _delay_us', 'void', 'n', 1); def('sei cli wdt_reset', 'void', ''); def('_BV', 'int', 'n'); def('wdt_enable set_sleep_mode', 'void', 'n');
def('sqrtf sinf cosf tanf atanf fabsf floorf ceilf expf logf log10f', 'float', 'n'); def('powf atan2f fmodf', 'float', 'nn'); def('freeMemory', 'int', '');
def('atoi', 'int', 's'); def('atol', 'long', 's'); def('atof', 'float', 's'); def('strtod', 'float', 'sp');
def('itoa ltoa utoa', 'void', 'ndn'); def('dtostrf', 'void', 'nnnd');
def('memset', 'void', 'pnn');
def('F PSTR', 'cstr', 'x');
def('pgm_read_byte pgm_read_word pgm_read_dword pgm_read_float pgm_read_ptr pgm_read_byte_near pgm_read_word_near', '=', 'x');
def('makeKeymap', '=', 'x');
const SPECIAL = new Set(['min', 'max', 'abs', 'constrain', 'sq', 'bitSet', 'bitClear', 'bitWrite', 'attachInterrupt', 'sprintf', 'snprintf', 'sprintf_P', 'snprintf_P', 'sizeof', 'malloc', 'calloc', 'sscanf']);
const CONSTS = {HIGH: [1, 'int'], LOW: [0, 'int'], INPUT: [0, 'int'], OUTPUT: [1, 'int'], INPUT_PULLUP: [2, 'int'], LED_BUILTIN: [13, 'int'],
  A0: [14, 'int'], A1: [15, 'int'], A2: [16, 'int'], A3: [17, 'int'], A4: [18, 'int'], A5: [19, 'int'], SDA: [18, 'int'], SCL: [19, 'int'],
  true: [1, 'bool'], false: [0, 'bool'], NULL: [0, 'int'], nullptr: [0, 'int'], DEC: [10, 'int'], HEX: [16, 'int'], OCT: [8, 'int'], BIN: [2, 'int'],
  CHANGE: [1, 'int'], FALLING: [2, 'int'], RISING: [3, 'int'], LSBFIRST: [0, 'int'], MSBFIRST: [1, 'int'], NO_KEY: [0, 'char'],
  DHT11: [11, 'int'], DHT12: [12, 'int'], DHT21: [21, 'int'], DHT22: [22, 'int'], AM2301: [21, 'int'],
  NEO_GRB: [82, 'int'], NEO_RGB: [6, 'int'], NEO_GRBW: [210, 'int'], NEO_RGBW: [27, 'int'], NEO_KHZ800: [0, 'int'], NEO_KHZ400: [256, 'int'],
  SSD1306_SWITCHCAPVCC: [2, 'int'], SSD1306_EXTERNALVCC: [1, 'int'], SSD1306_WHITE: [1, 'int'], SSD1306_BLACK: [0, 'int'], SSD1306_INVERSE: [2, 'int'],
  WHITE: [1, 'int'], BLACK: [0, 'int'], INVERSE: [2, 'int'], DEFAULT: [1, 'int'], EXTERNAL: [0, 'int'], INTERNAL: [3, 'int'], SERIAL_8N1: [6, 'int'],
  PI: [Math.PI, 'float'], HALF_PI: [Math.PI / 2, 'float'], TWO_PI: [Math.PI * 2, 'float'], DEG_TO_RAD: [Math.PI / 180, 'float'], RAD_TO_DEG: [180 / Math.PI, 'float'], EULER: [Math.E, 'float'],
  M_PI: [Math.PI, 'float'], INT_MAX: [32767, 'int'], INT_MIN: [-32768, 'int'], UINT_MAX: [65535, 'uint'], LONG_MAX: [2147483647, 'long'], LONG_MIN: [-2147483648, 'long'], ULONG_MAX: [4294967295, 'ulong'],
  FILE_READ: [1, 'uchar'], FILE_WRITE: [23, 'uchar'], O_READ: [1, 'uchar'], O_WRITE: [2, 'uchar'], O_CREAT: [16, 'uchar'], O_APPEND: [4, 'uchar'], O_TRUNC: [64, 'uchar'], SPI_MODE0: [0, 'int'], SPI_MODE1: [4, 'int'], SPI_MODE2: [8, 'int'], SPI_MODE3: [12, 'int'], SPI_CLOCK_DIV2: [4, 'int'], SPI_CLOCK_DIV4: [0, 'int'], SPI_CLOCK_DIV16: [1, 'int'],
  SS: [10, 'int'], MOSI: [11, 'int'], MISO: [12, 'int'], SCK: [13, 'int'], RAND_MAX: [32767, 'int'],
  IDLE: [0, 'int'], PRESSED: [1, 'int'], HOLD: [2, 'int'], RELEASED: [3, 'int']};

// port registers: PORTB is D8–D13, PORTC A0–A5, PORTD D0–D7
const PORTS = new Set(['B', 'C', 'D'].flatMap(x => ['PORT' + x, 'DDR' + x, 'PIN' + x]));
['B', 'C', 'D'].forEach(x => { for (let i = 0; i < 8; i++) ['P' + x, 'PORT' + x, 'DD' + x].forEach(q => { CONSTS[q + i] = [i, 'int']; }); });

// timer, interrupt and ADC registers of the ATmega328P, with their bit names
const REGS = Object.create(null);
PORTS.forEach(x => { REGS[x] = 'uchar'; });
'TCCR0A TCCR0B OCR0A OCR0B TCNT0 TIMSK0 TIFR0 TCCR1A TCCR1B TCCR1C TIMSK1 TIFR1 TCCR2A TCCR2B OCR2A OCR2B TCNT2 TIMSK2 TIFR2 ASSR EICRA EIMSK EIFR PCICR PCIFR PCMSK0 PCMSK1 PCMSK2 SREG ADMUX ADCSRA ADCSRB ADCL ADCH DIDR0 GTCCR MCUSR SMCR WDTCSR'.split(' ').forEach(x => { REGS[x] = 'uchar'; });
'TCNT1 OCR1A OCR1B ICR1 ADC'.split(' ').forEach(x => { REGS[x] = 'uint'; });
'WGM#0 WGM#1 - - COM#B0 COM#B1 COM#A0 COM#A1|CS#0 CS#1 CS#2 WGM#2|TOIE# OCIE#A OCIE#B|TOV# OCF#A OCF#B'.split('|').forEach(q => q.split(' ').forEach((b, i) => { if (b !== '-') [0, 1, 2].forEach(k => { CONSTS[b.replace('#', k)] = [i, 'int']; }); }));
Object.entries({WGM13: 4, ICES1: 6, ICNC1: 7, ICIE1: 5, ICF1: 5, ISC00: 0, ISC01: 1, ISC10: 2, ISC11: 3, INT0: 0, INT1: 1, INTF0: 0, INTF1: 1, PCIE0: 0, PCIE1: 1, PCIE2: 2, PCIF0: 0, PCIF1: 1, PCIF2: 2,
  MUX0: 0, MUX1: 1, MUX2: 2, MUX3: 3, ADLAR: 5, REFS0: 6, REFS1: 7, ADPS0: 0, ADPS1: 1, ADPS2: 2, ADIE: 3, ADIF: 4, ADATE: 5, ADSC: 6, ADEN: 7}).forEach(([k, v]) => { CONSTS[k] = [v, 'int']; });
for (let i = 0; i < 24; i++) CONSTS['PCINT' + i] = [i & 7, 'int'];
const VECTS = new Set('TIMER0_COMPA TIMER0_COMPB TIMER0_OVF TIMER1_COMPA TIMER1_COMPB TIMER1_OVF TIMER2_COMPA TIMER2_COMPB TIMER2_OVF INT0 INT1 PCINT0 PCINT1 PCINT2 ADC'.split(' '));

/* ============================== parser ============================== */
function parse(toks, info){
  let p = 0;
  info.inst = info.inst || new Map();
  const types = new Set(Object.keys(BASE)), structs = info.structs, typedefs = info.typedefs;
  const tmplC = new Map(), tmplF = new Map(), spaces = new Set(['std']);   // class templates, function templates, namespaces
  const peek = (o = 0) => toks[p + o] || {t: 'eof', v: '', line: toks.length ? toks[toks.length - 1].line : 1};
  const line = () => peek().line;
  const is = (v, o = 0) => { const t = peek(o); return (t.t === 'op' || t.t === 'id') && t.v === v; };
  const eat = v => { if (is(v)){ p++; return true; } return false; };
  const want = (v, what) => { if (!eat(v)) err(`expected '${v}'${what ? ' ' + what : ''} before '${peek().v || 'end of file'}'`, line()); };
  const ident = () => { const t = peek(); if (t.t !== 'id') err(`expected an identifier before '${t.v || 'end of file'}'`, t.line); p++; return t.v; };
  const isTypeAt = (o = 0) => { const t = peek(o); if (t.t !== 'id') return false;
    if (is('::', o + 1)) return (spaces.has(t.v) || structs.has(t.v)) && peek(o + 2).t === 'id' && (typedefs.has(peek(o + 2).v) || structs.has(peek(o + 2).v) || tmplC.has(peek(o + 2).v)) && !is('(', o + 3) && !is('::', o + 3);
    return types.has(t.v) || QUAL.has(t.v) || structs.has(t.v) || typedefs.has(t.v) || !!LIBS[t.v] && !LIBS[t.v].obj || tmplC.has(t.v) && is('<', o + 1); };
  // run the parser on another list of tokens (the body of a template with its parameters filled in)
  function within(list, fn){ const st = [toks, p]; toks = list; p = 0; try { return fn(); } finally { [toks, p] = st; } }
  let anonT = 0;
  const tokOfType = ty => { const n = '$T' + (++anonT); typedefs.set(n, ty); return [{t: 'id', v: n}]; };
  const fill = (list, map) => list.flatMap(t => t.t === 'id' && map.has(t.v) ? map.get(t.v).map(x => Object.assign({}, x, {line: t.line})) : [t]);
  // <int, 8> after a template name -> [{key, toks}]
  function targs(params, line0){
    want('<'); const out = [];
    const close = () => { if (is('>>')){ toks = toks.slice(0, p).concat([Object.assign({}, toks[p], {v: '>'}), Object.assign({}, toks[p], {v: '>'})], toks.slice(p + 1)); } return is('>'); };
    if (!close()) do {
      if (isTypeAt()){ const sp = typeSpec(); let n = 0; while (eat('*')) n++; const ty = ptrTo(sp.ty, n); out.push({key: tname(ty), toks: tokOfType(ty), ty}); }
      else { const a = p; bin(8); const tk = toks.slice(a, p); out.push({key: tk.map(x => x.v).join(''), toks: tk.length > 1 ? [{t: 'op', v: '('}, ...tk, {t: 'op', v: ')'}] : tk}); }
      close();
    } while (eat(','));
    want('>');
    for (let i = out.length; i < params.length; i++){ if (!params[i].def) err('wrong number of template arguments (' + out.length + ', should be ' + params.length + ')', line0); out.push(params[i].type ? within(params[i].def, () => { const ty = ptrTo(typeSpec().ty); let n = 0; while (eat('*')) n++; const t2 = ptrTo(ty, n); return {key: tname(t2), toks: tokOfType(t2), ty: t2}; }) : {key: params[i].def.map(x => x.v).join(''), toks: params[i].def}); }
    if (out.length > params.length) err('wrong number of template arguments (' + out.length + ', should be ' + params.length + ')', line0);
    return out;
  }
  function instClass(name, A){
    const T = tmplC.get(name), inst = name + '<' + A.map(a => a.key).join(',') + '>'; if (structs.has(inst)) return inst;
    const map = new Map(T.params.map((q, i) => [q.name, A[i].toks]));
    structs.set(inst, true); info.inst.set(inst, {name, A});
    within(fill(T.toks, map), () => { const l = line(); if (is('struct') || is('class')) p++; const cls = toks[p - 1].v === 'class'; ident(); structBody(inst, l, cls, name); });
    T.out.forEach(o => { const m2 = new Map(o.params.map((q, i) => [q, A[i].toks])); within(fill(o.toks, m2), () => { outInst = [name, inst]; try { top(); } finally { outInst = null; } }); });
    return inst;
  }
  let outInst = null;

  // type specifier -> {ty, isConst, isStatic}
  function typeSpec(){
    let isConst = false, isStatic = false, isMutable = false, uns = null, base = null, longs = 0, l = line();
    for (;;){
      const t = peek(); if (t.t !== 'id') break;
      if (t.v === 'const' || t.v === 'constexpr'){ isConst = true; p++; continue; }
      if (t.v === 'static'){ isStatic = true; p++; continue; }
      if (t.v === 'virtual' || t.v === 'explicit' || t.v === 'mutable' || t.v === 'typename'){ if (t.v === 'mutable') isMutable = true; p++; continue; }
      if (t.v === 'volatile' || t.v === 'inline' || t.v === 'extern' || t.v === 'register' || t.v === 'PROGMEM'){ p++; continue; }
      if (t.v === 'unsigned' || t.v === 'signed'){ uns = t.v; p++; continue; }
      if (t.v === 'long'){ longs++; p++; continue; }
      if (t.v === 'short'){ base = base || 'int'; p++; continue; }
      if (base) break;
      if (t.v === 'struct' || t.v === 'enum' || t.v === 'class'){ p++; if (t.v === 'enum') eat('class'); const n = ident(); base = t.v === 'enum' ? 'int' : 'struct:' + n; if (t.v !== 'enum' && !structs.has(n)) err(`'struct ${n}' has not been defined`, t.line); continue; }
      if (is('::', 1) && isTypeAt()){ p += 2; continue; }
      if (tmplC.has(t.v) && is('<', 1)){ p++; base = 'struct:' + instClass(t.v, targs(tmplC.get(t.v).params, t.line)); continue; }
      if (BASE[t.v] && t.v !== 'short'){ base = BASE[t.v]; p++; continue; }
      if (structs.has(t.v)){ base = 'struct:' + t.v; p++; continue; }
      if (typedefs.has(t.v)){ base = typedefs.get(t.v); p++; continue; }
      if (LIBS[t.v] && !LIBS[t.v].obj){ base = 'obj:' + t.v; p++; continue; }
      break;
    }
    if (!base && !uns && !longs) return null;
    if (longs) base = 'long';
    if (!base) base = 'int';
    if (uns === 'unsigned') base = {int: 'uint', long: 'ulong', char: 'uchar', schar: 'uchar'}[base] || base;
    if (uns === 'signed' && base === 'char') base = 'schar';
    while (eat('PROGMEM') || eat('volatile') || is('const') && (isConst = true) && eat('const'));
    return {ty: base, isConst, isStatic, isMutable, line: l};
  }
  // declarator after the type: pointers, name, array sizes, initializer
  // (Class::*name)(int) const
  const mfAt = () => is('(') && peek(1).t === 'id' && structs.has(peek(1).v) && is('::', 2) && is('*', 3);
  function mfDecl(ret){ p++; const cls = ident(); p += 2; const l = line(), name = peek().t === 'id' ? ident() : '_fp', dims = []; while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); } want(')'); const params = fpParams(); eat('const'); return {name, dims, line: l, mf: {cls, ret, params}}; }
  function declarator(spec, allowInit = true){
    let ptr = 0, ref = false;
    for (;;){ if (eat('*')){ ptr++; while (eat('const')); continue; } if (eat('&')){ ref = true; continue; } break; }
    if (mfAt()){ const d = mfDecl(ptrTo(spec.ty, ptr)); let init = null; if (allowInit && eat('=')) init = is('{') ? braceList() : assign(); else if (allowInit && is('{')) init = braceList(); return Object.assign(d, {ptr: 0, ref, init, ctor: null}); }
    // void (*name)(int), void (*name[3])(int), T (&name)[N]
    if (is('(') && (is('*', 1) || is('&', 1) && peek(2).t === 'id' && is(')', 3) && is('[', 4))){
      p++; const isRef = is('&'); p++; const l = line(), name = peek().t === 'id' ? ident() : '_fp', dims = []; while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); } want(')');
      if (isRef){ while (eat('[')){ dims.push(expr()); want(']'); } return {name, ptr, ref: true, dims, init: null, ctor: null, line: l}; }
      const fp = fpParams(); let init = null; if (allowInit && eat('=')) init = is('{') ? braceList() : assign();
      return {name, ptr: 0, ref, dims, init, ctor: null, line: l, fp: {ret: ptrTo(spec.ty, ptr), params: fp}};
    }
    const l = line(), name = ident(); const dims = [];
    while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); }
    while (eat('PROGMEM') || eat('const'));
    let init = null, ctor = null;
    if (allowInit){
      if (eat('=')) init = is('{') ? braceList() : assign();
      else if (is('(') && (ptr === 0 && (String(spec.ty).startsWith('obj:') || spec.ty === 'String' || isSt(spec.ty)))){ p++; ctor = args(); }
      else if (is('(') && !dims.length){ p++; const a = args(); if (a.length !== 1) err(`expected one value to initialize '${name}'`, l); init = a[0]; }
      else if (is('{') && spec.ty !== 'void'){ init = braceList(); }
    }
    return {name, ptr, ref, dims, init, ctor, line: l};
  }
  function fpParams(){ want('('); const ps = []; if (is('void') && is(')', 1)) p++; if (!eat(')')){ do { const s1 = typeSpec(); if (!s1) err(`'${peek().v}' does not name a type`, line()); let n = 0; while (eat('*')) n++; eat('&'); if (peek().t === 'id') p++; while (eat('[')){ want(']'); n++; } ps.push(ptrTo(s1.ty, n)); } while (eat(',')); want(')'); } return ps; }
  function braceList(){ const l = line(); want('{'); const items = []; while (!is('}')){ items.push(is('{') ? braceList() : assign()); if (!eat(',')) break; } want('}'); return {k: 'list', items, line: l}; }
  function args(){ const a = []; if (!eat(')')){ do { a.push(assign()); } while (eat(',')); want(')'); } return a; }

  /* ---------- top level ---------- */
  const prog = {decls: [], funcs: [], structs: [], enums: [], outdefs: [], isrs: [], tmplF, instF, structs2: structs};
  // the rest of a function after its name: (params) const { … }
  function funcRest(spec, ptr, ref, name, l){
    want('('); const params = [];
    if (!(is('void') && is(')', 1) && (p++, true)) && !is(')')){
      do {
        const ps = typeSpec(); if (!ps) err(`'${peek().v}' has not been declared`, line());
        let k = 0; while (is('*', k) || is('&', k) || is('const', k)) k++;
        let pd;
        if (is(',', k) || is(')', k) || is('[', k) || is('=', k)){ let ptr2 = 0, ref2 = false; while (is('*') || is('&') || is('const')){ if (is('*')) ptr2++; if (is('&')) ref2 = true; p++; } const dims = []; while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); } pd = {name: '_p' + params.length, ptr: ptr2, ref: ref2, dims, init: null, line: line()}; }
        else pd = declarator(ps, false);
        if (eat('=')) pd.init = is('{') ? braceList() : assign();
        params.push({spec: ps, d: pd});
      } while (eat(','));
    }
    want(')');
    const f = {name, spec, retPtr: ptr, retRef: ref, params, body: null, line: l};
    for (;;){ if (eat('const')){ f.isConst = true; continue; } if (is('override') || is('final') || is('noexcept')){ f.override = f.override || is('override'); p++; continue; } if (eat('&')) continue; break; }
    if (is('->')){ p++; const s2 = typeSpec(); let n = 0; while (eat('*')) n++; f.spec = s2; f.retPtr = n; f.retRef = eat('&'); }
    if (is('=') && (peek(1).v === '0' || is('default', 1) || is('delete', 1))){ p++; if (peek().v === '0') f.pure = true; else if (is('default')) f.body = {k: 'block', body: [], line: l}; else f.deleted = true; p++; want(';'); return f; }
    if (eat(';')) return f;
    if (is(':')){ // constructor: member initializers
      p++; f.inits = []; do { const n = ident(); if (is('<')){ let d = 0; do { if (is('<')) d++; if (is('>')) d--; p++; } while (d); } const at = line(); let a, brace = false; if (is('{')){ const b = braceList(); a = b.items; brace = true; } else { want('('); a = args(); } f.inits.push({name: n, args: a, brace, line: at}); } while (eat(','));
    }
    if (!is('{')) err(`expected '{' before '${peek().v || 'end of file'}'`, line());
    f.body = block(); return f;
  }
  const OPNAME = () => { // after the word operator
    if (is('(') && is(')', 1)){ p += 2; return '()'; } if (is('[') && is(']', 1)){ p += 2; return '[]'; }
    if (isTypeAt()){ const s2 = typeSpec(); let n = 0; while (eat('*')) n++; return {conv: ptrTo(s2.ty, n), spec: s2, n}; }
    if (is('new') || is('delete')) err('operator new and delete are not supported here', line());
    const t = peek(); if (t.t !== 'op') err('expected an operator', line()); p++; return t.v; };
  function structBody(name, l, isClass, short){
    structs.set(name, true); short = short || name;
    const st = {name, short, fields: [], methods: [], ctors: [], dtor: null, statics: [], bases: [], line: l, friends: new Set(), isClass: !!isClass}; let acc = isClass ? 'private' : 'public';
    if (eat(':')) do { let virt = false; while (is('public') || is('private') || is('protected') || is('virtual')){ if (is('virtual')) virt = true; p++; } const b = typeSpec(); if (!b || !isSt(b.ty)) err('expected a class name after :', line()); const nm = b.ty.slice(7); if (st.bases.some(x => x.name === nm)) err(`duplicate base type '${nm}' invalid`, line()); st.bases.push({name: nm, virt}); } while (eat(','));
    want('{');
    while (!eat('}')){
      const l2 = line();
      if (peek().t === 'eof') err("expected '}' at end of input", l2);
      if (eat(';')) continue;
      if ((is('public') || is('private') || is('protected')) && is(':', 1)){ acc = peek().v; p += 2; continue; }
      if (is('friend')){ p++; if (is('class') || is('struct')){ p++; st.friends.add(ident()); want(';'); } else { const s2 = typeSpec(); let n = 0, rf = false; while (eat('*')) n++; if (eat('&')) rf = true; const nm = eat('operator') ? 'operator' + OPNAME() : ident(); st.friends.add(nm); const f = funcRest(s2, n, rf, nm, l2); if (f.body) prog.funcs.push(f); } continue; }
      if (is('enum') && (is('{', 1) || is('{', 2) || is('{', 3) || is('{', 4) || is('class', 1))){ p++; eat('class'); if (peek().t === 'id' && !is('{')) typedefs.set(ident(), 'int'); if (eat(':')) typeSpec(); enumBody(l2, true); want(';'); continue; }
      if ((is('struct') || is('class')) && (is('{', 2) || is(':', 2))){ const c2 = is('class'); p++; const n2 = ident(); structBody(n2, l2, c2); if (!eat(';')){ const spec = {ty: 'struct:' + n2, line: l2}; do { st.fields.push({spec, d: declarator(spec), acc}); } while (eat(',')); want(';'); } continue; }
      if (is('typedef') || is('using')){ top(); continue; }
      if (is('template')) err('a template inside a class is not supported here', l2);
      if (eat('~')){ ident(); st.dtor = funcRest({ty: 'void'}, 0, false, '~' + short, l2); st.dtor.acc = acc; continue; }
      const mods = {}; while (is('virtual') || is('static') || is('explicit') || is('inline') || is('constexpr')){ mods[peek().v] = true; if (is('static') || is('constexpr')){ if (is('constexpr')) mods.constx = true; } p++; }
      if (is('~')){ p++; ident(); st.dtor = funcRest({ty: 'void'}, 0, false, '~' + short, l2); st.dtor.virtual = true; continue; }
      if (is(short) && is('(', 1)){ p++; const f = funcRest({ty: 'void'}, 0, false, short, l2); f.explicit = mods.explicit; f.acc = acc; st.ctors.push(f); continue; }
      if (is('operator')){ p++; const o = OPNAME(); if (!o.conv) err('expected a type before operator', l2); const f = funcRest(o.spec, o.n, false, 'operator ' + tname(o.conv), l2); f.acc = acc; st.methods.push(f); continue; }
      const spec = typeSpec(); if (!spec) err(`'${peek().v}' does not name a type`, l2);
      let k = 0; while (is('*', k) || is('&', k) || is('const', k)) k++;
      if (is('operator', k) || peek(k).t === 'id' && is('(', k + 1) && !(is('*', k + 2))){
        let n = 0, rf = false; while (is('*') || is('&') || is('const')){ if (is('*')) n++; if (is('&')) rf = true; p++; }
        const nm = eat('operator') ? 'operator' + OPNAME() : ident(); const f = funcRest(spec, n, rf, nm, l2); f.isStatic = mods.static || spec.isStatic; f.virtual = !!mods.virtual; f.acc = acc; st.methods.push(f); continue;
      }
      const stat = mods.static || spec.isStatic; if (mods.constx) spec.isConst = true;
      do { const d = declarator(spec, true); if (eat(':')){ d.bits = +peek().v; p++; } (stat ? st.statics : st.fields).push({spec, d, acc}); } while (eat(','));
      want(';');
    }
    prog.structs.push(st);
  }
  // one use of a function template: its text with the types filled in, parsed as a normal function
  function instF(name, k, args2, newName){
    const T = tmplF.get(name)[k]; return within(fill(T.toks, new Map(T.params.map((q, i) => [q.name, args2[i]]))), () => { const spec = typeSpec(); let n = 0, rf = false; while (eat('*')) n++; if (eat('&')) rf = true; if (eat('operator')) OPNAME(); else ident(); return funcRest(spec, n, rf, newName, T.line); });
  }
  instF.type = ty => tokOfType(ty); instF.num = v => [{t: 'num', v: String(v), suf: ''}];
  function enumBody(l, inClass){
    want('{'); const items = [];
    while (!eat('}')){ const n = ident(); const v = eat('=') ? assign() : null; items.push({n, v}); if (!eat(',')){ want('}'); break; } }
    prog.enums.push({items, line: l, inClass});
  }
  function top(){
    const l = line();
    if (eat(';')) return;
    if (is('using') && !is('=', 2)){ while (!eat(';')) p++; return; }
    if (is('namespace')){ p++; const n = is('{') ? '' : ident(); if (n) spaces.add(n); want('{'); while (!eat('}')){ if (peek().t === 'eof') err("expected '}' at end of input", line()); top(); } eat(';'); return; }
    if (is('extern') && peek(1).t === 'str'){ p += 2; if (eat('{')){ while (!eat('}')) top(); } return; }
    if (is('template')){
      p++; want('<'); const params = [];
      if (!is('>')) do {
        const type = is('typename') || is('class'); if (type) p++; else if (!typeSpec()) err('template parameter not understood', line());
        const name = ident(); let def = null; if (eat('=')){ const a = p; let d = 0; while (d || !(is(',') || is('>'))){ if (is('<') || is('(')) d++; if (is('>') || is(')')) d--; p++; } def = toks.slice(a, p); } params.push({name, type, def});
      } while (eat(','));
      want('>');
      const a = p; let d = 0, q = p;
      for (;; q++){ const t = toks[q]; if (!t) err("expected '}' at end of input", l); if (t.t !== 'op') continue; if (t.v === '{' || t.v === '(') d++; if (t.v === '}' || t.v === ')') d--; if (!d && (t.v === ';' || t.v === '}')) break; }
      const isCls = (is('class') || is('struct')) && peek(1).t === 'id'; if (isCls && toks[q].v === '}') q++;
      const list = toks.slice(a, q + 1); p = q + 1;
      if (isCls){ if (!list.some(t => t.v === '{')) return; tmplC.set(list[1].v, {params, toks: list, out: [], line: l}); return; }
      // a method of a class template written outside it
      let m = -1; list.some((t, i) => { if (t.v === '(') return true; if (t.t === 'id' && tmplC.has(t.v) && list[i + 1] && list[i + 1].v === '<'){ let j = i + 1; while (list[j].v !== '>') j++; if (list[j + 1].v === '::'){ m = i; list.splice(i + 1, j - i); return true; } } return false; });
      if (m >= 0){ const T = tmplC.get(list[m].v); T.out.push({params: params.map(x => x.name), toks: list}); return; }
      if (toks[q].v === ';') return;   // only declared
      const par = list.findIndex(t => t.t === 'op' && t.v === '('), op = list.findIndex(t => t.t === 'id' && t.v === 'operator'), name = op >= 0 && op < par ? 'operator' + (par === op + 1 ? '()' : list.slice(op + 1, par).map(t => t.v).join('')) : list[par - 1].v; if (!tmplF.has(name)) tmplF.set(name, []); tmplF.get(name).push({params, toks: list, line: l}); return;
    }
    if (is('using') && peek(1).t === 'id' && is('=', 2)){ p++; const n = ident(); p++; const spec = typeSpec(); let k = 0; while (eat('*')) k++; if (mfAt()) typedefs.set(n, {mf: mfDecl(ptrTo(spec.ty, k)).mf}); else if (is('(') && is('*', 1)){ p += 2; want(')'); typedefs.set(n, {fp: {ret: ptrTo(spec.ty, k), params: fpParams()}}); } else typedefs.set(n, ptrTo(spec.ty, k)); want(';'); return; }
    if ((is('class') || is('struct')) && peek(1).t === 'id' && is(';', 2)){ structs.set(peek(1).v, true); p += 3; return; }
    if (is('typedef')){
      p++;
      if (is('struct') && (is('{', 1) || is('{', 2))){ p++; const tag = peek().t === 'id' ? ident() : '__anon' + l; structBody(tag, l); const alias = ident(); if (alias !== tag) typedefs.set(alias, 'struct:' + tag); want(';'); return; }
      if (is('enum')){ p++; if (peek().t === 'id') p++; enumBody(l); typedefs.set(ident(), 'int'); want(';'); return; }
      const spec = typeSpec(); if (!spec) err('typedef of an unknown type', l);
      let ptr = 0; while (eat('*')) ptr++;
      if (mfAt()){ const d = mfDecl(ptrTo(spec.ty, ptr)); typedefs.set(d.name, {mf: d.mf}); want(';'); return; }
      if (is('(') && is('*', 1)){ p += 2; const n = ident(); want(')'); typedefs.set(n, {fp: {ret: ptrTo(spec.ty, ptr), params: fpParams()}}); want(';'); return; }
      const alias = ident(); typedefs.set(alias, ptrTo(spec.ty, ptr)); want(';'); return;
    }
    if ((is('struct') || is('class')) && (is('{', 2) || is('{', 1) || is(':', 2))){
      const c2 = is('class'); p++; const name = peek().t === 'id' ? ident() : '__anon' + l; structBody(name, l, c2);
      if (!eat(';')){ const spec = {ty: 'struct:' + name, isConst: false, isStatic: false, line: l}; do { prog.decls.push({spec, d: declarator(spec)}); } while (eat(',')); want(';'); }
      return;
    }
    if (is('enum') && (is('{', 1) || is('{', 2) || is('{', 3) || (is('class', 1)))){
      p++; eat('class'); eat('struct'); if (peek().t === 'id' && !is('{')){ typedefs.set(ident(), 'int'); } if (eat(':')) typeSpec(); enumBody(l); eat(';'); return;
    }
    // Name::Name(…) and Name::~Name()
    if (peek().t === 'id' && (structs.has(peek().v) || outInst && is(outInst[0])) && is('::', 1) && (is('~', 2) || peek(2).v === peek().v && is('(', 3) || is('operator', 2))){
      const cls = ident(); p++; const inst = outInst && outInst[0] === cls ? outInst[1] : cls;
      if (eat('~')){ ident(); prog.outdefs.push(Object.assign(funcRest({ty: 'void'}, 0, false, '~' + cls, l), {cls: inst, kind: 'dtor'})); return; }
      if (eat('operator')){ const o = OPNAME(); prog.outdefs.push(Object.assign(funcRest(o.spec, o.n, false, 'operator ' + tname(o.conv), l), {cls: inst, kind: 'method'})); return; }
      ident(); prog.outdefs.push(Object.assign(funcRest({ty: 'void'}, 0, false, cls, l), {cls: inst, kind: 'ctor'})); return;
    }
    if ((is('ISR') || is('SIGNAL') || is('EMPTY_INTERRUPT')) && is('(', 1) && peek(2).t === 'id'){ // an interrupt vector
      const none = is('EMPTY_INTERRUPT'); p += 2; const v = ident().replace(/_vect$/, ''); while (!eat(')')){ if (peek().t === 'eof') err("expected ')'", l); p++; }
      if (prog.isrs.some(x => x.v === v)) err(`redefinition of 'void ISR(${v}_vect)'`, l);
      const f = {name: '__vector_' + v, spec: {ty: 'void'}, retPtr: 0, retRef: false, params: [], body: none ? {k: 'block', body: [], line: l} : null, line: l}; if (none) eat(';'); else { if (!is('{')) err(`expected '{' before '${peek().v || 'end of file'}'`, line()); f.body = block(); }
      prog.isrs.push({v, line: l}); prog.funcs.push(f); return;
    }
    let spec = null;
    if (outInst && is(outInst[0]) && !is('::', 1)){ p++; spec = {ty: 'struct:' + outInst[1], line: l}; } else spec = typeSpec();
    if (!spec){ const t = peek(); err(t.t === 'id' ? `'${t.v}' does not name a type` : `expected unqualified-id before '${t.v}'`, t.line); }
    // function?
    let q = p; while (toks[q] && (toks[q].v === '*' || toks[q].v === '&' || toks[q].v === 'const')) q++;
    const stars = () => { let n = 0, rf = false; while (is('*') || is('&') || is('const')){ if (is('*')) n++; if (is('&')) rf = true; p++; } return [n, rf]; };
    const at = o => toks[q + o] || {v: ''};
    if (at(0).t === 'id' && (structs.has(at(0).v) || outInst && at(0).v === outInst[0]) && at(1).v === '::'){ // Type Class::method(…) or Type Class::count = 0;
      const [n, rf] = stars(), cls = ident(); p++; const inst = outInst && outInst[0] === cls ? outInst[1] : cls;
      if (is('operator') || is('(', 1)){ const nm = eat('operator') ? 'operator' + OPNAME() : ident(); prog.outdefs.push(Object.assign(funcRest(spec, n, rf, nm, l), {cls: inst, kind: 'method'})); return; }
      const d = declarator(spec); d.ptr += n; prog.decls.push({spec, d, cls: inst}); want(';'); return;
    }
    if (at(0).v === 'operator'){ const [n, rf] = stars(); p++; const nm = 'operator' + OPNAME(); const f = funcRest(spec, n, rf, nm, l); if (f.body) prog.funcs.push(f); return; }
    if (at(0).t === 'id' && at(1).v === '(' && (is(')', q + 2 - p) || isTypeAt(q + 2 - p))){
      const [n, rf] = stars(), name = ident();
      const f = funcRest(spec, n, rf, name, l); if (f.body) prog.funcs.push(f); // else a prototype
      return;
    }
    do { prog.decls.push({spec, d: declarator(spec)}); } while (eat(','));
    want(';', 'after declaration');
  }

  /* ---------- statements ---------- */
  function block(){ const l = line(); want('{'); const body = []; while (!is('}')){ if (peek().t === 'eof') err("expected '}' at end of input", line()); body.push(stmt()); } p++; return {k: 'block', body, line: l}; }
  function stmt(){
    const t = peek(), l = t.line;
    if (t.t === 'op' && t.v === '{') return block();
    if (t.t === 'op' && t.v === ';'){ p++; return {k: 'empty', line: l}; }
    if (t.t === 'id'){
      switch (t.v){
        case 'if': { p++; want('('); const c = expr(); want(')'); const a = stmt(); const b = eat('else') ? stmt() : null; return {k: 'if', c, a, b, line: l}; }
        case 'while': { p++; want('('); const c = expr(); want(')'); return {k: 'while', c, body: stmt(), line: l}; }
        case 'do': { p++; const body = stmt(); want('while'); want('('); const c = expr(); want(')'); want(';'); return {k: 'do', c, body, line: l}; }
        case 'for': {
          p++; want('('); let init = null;
          if (!eat(';')){
            if (isTypeAt()){
              const spec = typeSpec();
              let k = 0; while (is('*', k) || is('&', k)) k++;
              if (peek(k).t === 'id' && is(':', k + 1)){ let ref = false; while (is('*') || is('&')){ if (is('*')) spec.ty = ptrTo(spec.ty); else ref = true; p++; } const name = ident(); want(':'); const range = expr(); want(')'); return {k: 'forin', spec, name, ref, range, body: stmt(), line: l}; }
              const ds = []; do { ds.push(declarator(spec)); } while (eat(',')); init = {k: 'decl', spec, ds, line: l};
            } else init = {k: 'expr', e: expr(), line: l};
            want(';');
          }
          const c = is(';') ? null : expr(); want(';');
          const step = is(')') ? null : expr(); want(')');
          return {k: 'for', init, c, step, body: stmt(), line: l};
        }
        case 'switch': { p++; want('('); const c = expr(); want(')'); want('{'); const cases = []; let cur = null;
          while (!eat('}')){
            if (eat('case')){ const v = cond(); want(':'); cur = {v, body: []}; cases.push(cur); continue; }
            if (eat('default')){ want(':'); cur = {v: null, body: []}; cases.push(cur); continue; }
            if (!cur) err('statement before the first case label', line());
            cur.body.push(stmt());
          }
          return {k: 'switch', c, cases, line: l}; }
        case 'break': p++; want(';'); return {k: 'break', line: l};
        case 'continue': p++; want(';'); return {k: 'continue', line: l};
        case 'return': { p++; const e = is(';') ? null : expr(); want(';'); return {k: 'return', e, line: l}; }
        case 'goto': { p++; const name = ident(); want(';'); return {k: 'goto', name, line: l}; }
        case 'try': case 'throw': err('exceptions are switched off on the Arduino', l);
      }
      if (is(':', 1) && !is('default')){ p += 2; return {k: 'label', name: t.v, line: l}; }
      if (is('typedef') || isTypeAt()){
        // a declaration, unless it is a functional cast used as an expression: int(x) + ...
        if ((is('struct') || is('class')) && (is('{', 2) || is('{', 1) || is(':', 2)) || is('enum') && (is('{', 1) || is('{', 2)) || is('typedef')){ top(); return {k: 'empty', line: l}; }
        if (!((BASE[t.v] || structs.has(t.v) || isSt(typedefs.get(t.v)) || LIBS[t.v]) && is('(', 1) && !(is('::', 3) && is('*', 4)) && !(is('*', 2) && peek(3).t === 'id' && (is('[', 4) || is(')', 4) && is('(', 5)))) && !(structs.has(t.v) && is('{', 1))){
          const spec = typeSpec();
          if (peek().t === 'id' && is('(', 1)){
            let q = p + 2, d = 1; while (q < toks.length && d){ if (toks[q].v === '(') d++; else if (toks[q].v === ')') d--; q++; }
            if (toks[q] && toks[q].v === '{' && (spec.ty === 'void' || isTypeAt(2) || is(')', 2))) err(`a function-definition is not allowed here: is a '}' missing before '${peek().v}'?`, peek().line);
          } const ds = []; do { ds.push(declarator(spec)); } while (eat(','));
          want(';', 'after declaration'); return {k: 'decl', spec, ds, line: l};
        }
      }
    }
    const e = expr(); want(';', 'after expression'); return {k: 'expr', e, line: l};
  }

  /* ---------- expressions ---------- */
  const BIN = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  const ASG = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
  function expr(){ const l = line(); const a = assign(); if (!is(',')) return a; const list = [a]; while (eat(',')) list.push(assign()); return {k: 'comma', list, line: l}; }
  function assign(){
    const l = line(), a = cond();
    const t = peek();
    if (t.t === 'op' && ASG.has(t.v)){ p++; const b = is('{') ? braceList() : assign(); return {k: 'asg', op: t.v, a, b, line: l}; }
    return a;
  }
  function cond(){ const l = line(), c = bin(0); if (!eat('?')) return c; const a = expr(); want(':'); const b = assign(); return {k: 'cond', c, a, b, line: l}; }
  function bin(lv){
    if (lv >= BIN.length) return unary();
    let a = bin(lv + 1);
    for (;;){ const t = peek(); if (t.t === 'op' && BIN[lv].includes(t.v)){ p++; a = {k: 'bin', op: t.v, a, b: bin(lv + 1), line: t.line}; } else return a; }
  }
  function unary(){
    const t = peek(), l = t.line;
    if (t.t === 'op'){
      if (t.v === '++' || t.v === '--'){ p++; return {k: 'pre', op: t.v, a: unary(), line: l}; }
      if (['-', '+', '!', '~', '*', '&'].includes(t.v)){ p++; return {k: 'un', op: t.v, a: unary(), line: l}; }
      if (t.v === '(' && isTypeAt(1) && !(peek(1).t === 'id' && (LIBS[peek(1).v] && !LIBS[peek(1).v].obj || structs.has(peek(1).v)) && is('(', 2))){
        const save = p; p++; const spec = typeSpec(); let ptr = 0; while (eat('*')) ptr++;
        if (spec && eat(')')) return {k: 'cast', ty: ptrTo(spec.ty, ptr), a: unary(), line: l};
        p = save;
      }
    }
    if (t.t === 'id' && t.v === 'new'){
      p++; if (is('(') && is('nothrow', 1)) p += 3; const spec = typeSpec(); if (!spec) err(`'${peek().v}' does not name a type`, l); let n = 0; while (eat('*')) n++;
      const ty = ptrTo(spec.ty, n); if (eat('[')){ const len = expr(); want(']'); if (eat('(')) want(')'); let init = null; if (is('{')) init = braceList(); return {k: 'new', ty, len, init, line: l}; }
      return {k: 'new', ty, args: eat('(') ? args() : is('{') ? braceList().items : [], line: l};
    }
    if (t.t === 'id' && t.v === 'delete'){ p++; let many = false; if (is('[') && is(']', 1)){ p += 2; many = true; } return {k: 'delete', a: unary(), many, line: l}; }
    if (t.t === 'id' && t.v === 'sizeof'){
      p++;
      if (is('(') && isTypeAt(1)){ p++; const spec = typeSpec(); const dims = []; while (eat('[')){ dims.push(expr()); want(']'); } while (eat('*')) spec.ty = 'cstr'; want(')'); return {k: 'sizeof', ty: spec.ty, dims, line: l}; }
      return {k: 'sizeof', a: unary(), line: l};
    }
    return postfix(primary());
  }
  function postfix(a){
    for (;;){
      const t = peek(), l = t.line;
      if (t.t !== 'op') return a;
      if (t.v === '('){ p++; a = {k: 'call', f: a, args: args(), line: l}; continue; }
      if (t.v === '['){ p++; const i = expr(); want(']'); a = {k: 'idx', a, i, line: l}; continue; }
      if (t.v === '.' || t.v === '->'){ p++; if (eat('*')){ a = {k: 'pmem', a, arrow: t.v === '->', p: unary(), line: l}; continue; } let q = null, name; if (eat('operator')) name = 'operator' + OPNAME(); else { eat('~'); name = ident(); if (is('::')){ p++; q = name; name = ident(); } } a = {k: 'mem', a, name, arrow: t.v === '->', q, line: l}; continue; }
      if (t.v === '++' || t.v === '--'){ p++; a = {k: 'post', op: t.v, a, line: l}; continue; }
      return a;
    }
  }
  function primary(){
    const t = peek(), l = t.line;
    if (t.t === 'num'){ p++; return {k: 'num', v: t.v, suf: t.suf, line: l}; }
    if (t.t === 'chr'){ p++; return {k: 'chr', v: t.v, line: l}; }
    if (t.t === 'str'){ p++; return {k: 'str', v: t.v, line: l}; }
    if (t.t === 'op' && t.v === '('){ p++; const e = expr(); want(')'); return e; }
    if (t.t === 'op' && t.v === '{') return braceList();
    if (t.t === 'op' && t.v === '::'){ p++; return {k: 'scope', cls: '', ns: true, name: ident(), line: l}; }
    if (t.t === 'op' && t.v === '['){ // lambda
      p++; let byVal = false; while (!eat(']')){ if (peek().t === 'eof') err('lambda not closed', l); if (is('=') || peek().t === 'id' && !is('this') && !(toks[p - 1].v === '&')) byVal = true; p++; }
      if (!is('(')) toks = toks.slice(0, p).concat([{t: 'op', v: '(', line: l}, {t: 'op', v: ')', line: l}], toks.slice(p));
      const f = funcRest({ty: 'auto'}, 0, false, 'lambda', l); return {k: 'lambda', f, byVal, line: l};
    }
    if (t.t === 'id'){
      if (/^(static_cast|reinterpret_cast|const_cast)$/.test(t.v)){ p++; want('<'); const spec = typeSpec(); let n = 0; while (eat('*')) n++; eat('&'); want('>'); want('('); const a = expr(); want(')'); return {k: 'cast', ty: ptrTo(spec.ty, n), a, line: l}; }
      if (BASE[t.v] && is('(', 1) && t.v !== 'String'){ p++; p++; const a = expr(); want(')'); return {k: 'cast', ty: BASE[t.v] === 'auto' ? 'int' : BASE[t.v], a, line: l}; }
      if (t.v === 'this'){ p++; return {k: 'this', line: l}; }
      if (typedefs.has(t.v) && is('(', 1) && !isSt(typedefs.get(t.v))){ p += 2; const a = expr(); want(')'); return {k: 'cast', ty: typedefs.get(t.v), a, line: l}; }
      if (structs.has(t.v) && (is('(', 1) || is('{', 1)) || tmplC.has(t.v) && is('<', 1) || isSt(typedefs.get(t.v)) && (is('(', 1) || is('{', 1)) || LIBS[t.v] && !LIBS[t.v].obj && is('(', 1) && !info.inCall){
        const spec = typeSpec(); if (is('::')){ p++; const name = ident(); return {k: 'scope', cls: spec.ty.slice(7), name, line: l}; }
        if (is('{')) return {k: 'ctor', ty: spec.ty, args: braceList().items, brace: true, line: l};
        want('('); return {k: 'ctor', ty: spec.ty, args: args(), line: l};
      }
      if (tmplF.has(t.v) && is('<', 1)){ // maximum<int>(a, b): only when it closes before a (
        let q = p + 2, d = 1; while (toks[q] && d && !['(', ')', ';', '{', '&&', '||'].includes(toks[q].v)){ if (toks[q].v === '<') d++; if (toks[q].v === '>') d--; q++; }
        if (!d && toks[q] && toks[q].v === '('){ p++; const A = targs(tmplF.get(t.v)[0].params.map(x => Object.assign({}, x, {def: x.def || [{t: 'id', v: 'void'}]})), l); return {k: 'id', name: t.v, targs: A, line: l}; }
      }
      if (t.v === 'unsigned' && is('(', 2)){ const spec = typeSpec(); want('('); const a = expr(); want(')'); return {k: 'cast', ty: spec.ty, a, line: l}; }
      p++;
      if (is('::')){ let cls = t.v, name; while (eat('::')){ if (name) cls = name; if (eat('operator')){ name = 'operator' + OPNAME(); break; } name = ident(); }
        if (spaces.has(cls) && structs.has(name) && is('(')){ p++; return {k: 'ctor', ty: 'struct:' + name, args: args(), line: l}; }
        return {k: 'scope', cls, ns: spaces.has(cls), name, line: l}; }
      return {k: 'id', name: t.v, line: l};
    }
    err(t.t === 'eof' ? 'expected primary-expression at end of input' : `expected primary-expression before '${t.v}' token`, l);
  }
  while (peek().t !== 'eof') top();
  return prog;
}

/* ============================== code generator ============================== */
function compile(src){
  const pre = preprocess(src);
  const now = new Date(), two = x => String(x).padStart(2, '0');
  if (!pre.defs.has('__DATE__')) pre.defs.set('__DATE__', {params: null, body: `"${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[now.getMonth()]} ${String(now.getDate()).padStart(2, ' ')} ${now.getFullYear()}"`, line: 1});
  if (!pre.defs.has('__TIME__')) pre.defs.set('__TIME__', {params: null, body: `"${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}"`, line: 1});
  const libToks = [...new Set(pre.includes)].filter(h => SRC[h]).flatMap(h => tokenize(SRC[h]).filter(t => t.t !== 'eof').map(t => Object.assign(t, {line: 1})));
  const toks = libToks.concat(expand(tokenize(pre.text), pre.defs));
  const info = {structs: new Map(), typedefs: new Map(), inst: new Map()};
  const prog = parse(toks, info);
  let warnings = [];
  const S = new Map();             // class name -> its record: F (fields), B (base class record), methods, ctors, dtor …
  const funcs = new Map();         // name -> [fn]
  const fns = [];                  // every function, method, constructor and destructor to write out
  const globals = new Map(), enums = new Map(), preConst = new Map(), libsUsed = new Set();
  let out = [], statics = [];
  let F = null, clsCtx = null;     // the function being compiled; the class whose declaration is being read
  let tmpN = 0, dirty = false, uid = 0;

  /* ---------- helpers ---------- */
  const mg = s => String(s).replace(/[^A-Za-z0-9_]/g, c => '$' + c.charCodeAt(0).toString(16));
  const simple = c => /^[A-Za-z_$][\w$.]*$/.test(c);
  const newTmp = () => { const n = '_t' + (++tmpN); if (F) F.temps.add(n); else statics.push(`let ${n};`); return n; };
  const once = c => { if (simple(c) || /^\d+$/.test(c)) return [c, c]; const t = newTmp(); return [t, `(${t}=${c})`]; };
  const curCls = () => F ? F.cls : clsCtx;
  const rec = T => S.get(T.slice(7));
  const isBase = (b, d) => !!d && (d === b || d.Bs.some(x => isBase(b, x)));
  // the class and all its bases, each once, nearest first
  const up = st => { const o = [st]; for (let i = 0; i < o.length; i++) for (const b of o[i].Bs) if (!o.includes(b)) o.push(b); return o; };
  // a name looked up in the class, then in its bases; found in two unrelated bases it is ambiguous
  function find(st, get, name){
    const r = get(st); if (r) return {r, st}; let best = null;
    for (const b of st.Bs){ const q = find(b, get, name); if (!q || best && best.st === q.st) continue; if (!best || isBase(best.st, q.st)) best = q; else if (!isBase(q.st, best.st)) err(`request for member '${name}' is ambiguous: it is in both '${best.st.short}' and '${q.st.short}' (write ${best.st.short}::${name})`, F && F.line || st.line); }
    return best;
  }
  // a call that may wait: from a plain function it turns that function into one that can wait too (and everything is written again)
  function gy(c){ if (!F) return `$.run(${c})`; if (!F.fn.gen){ F.fn.gen = true; dirty = true; } return `(yield* ${c})`; }
  function field(st, name){ const q = find(st, s => s.F.find(x => x.name === name), name); return q && {f: q.r, st: q.st}; }
  function stat(st, name){ const q = find(st, s => globals.get(s.name + '::' + name), name); return q && q.r; }
  function methods(st, name){ const q = find(st, s => { const m = s.M.filter(x => x.name === name); return m.length ? m : null; }, name); return q && {m: q.r, st: q.st}; }
  function access(st, acc, what, line){
    if (!acc || acc === 'public') return; const c = curCls();
    if (c && (c === st || acc === 'protected' && isBase(st, c))) return;
    if (c && (st.friends.has(c.short) || st.friends.has(c.name)) || F && st.friends.has(F.fn.name)) return;
    err(`'${what}' is ${acc} within this context`, line);
  }
  function lookup(name, line){
    if (F) for (let i = F.scopes.length - 1; i >= 0; i--){ const v = F.scopes[i].get(name); if (v){ if (F.byVal && i < F.outer){ const m = /^[\w$]+/.exec(v.js); if (m) F.byVal.add(m[0]); } return v; } }
    const c = curCls();
    if (c){
      const r = field(c, name);
      if (r){
        if (F && F.meth && F.meth.isStatic) err(`invalid use of member '${c.short}::${name}' in static member function`, line);
        if (r.st !== c) access(r.st, r.f.acc, `${tname(r.f.ty)} ${r.st.short}::${name}`, line);
        return fieldVar('T', r.f, r.st, F && F.meth && F.meth.isConst);
      }
      const s = stat(c, name); if (s) return s;
    }
    return globals.get(name) || null;
  }
  function fieldVar(o, f, st, roObj){
    const js = `${o}.m_${f.id}`;
    if (f.ref === 'box') return {ty: f.ty, js: js + '.v', ref: js, isConst: f.isConst};
    return {ty: f.ty, js, own: [o, f.id], isConst: f.isConst || roObj && !f.mutable && !f.ref, pc: f.pc, member: `${st.short}::${f.name}`, roObj: roObj && !f.mutable && !f.ref};
  }
  const val = e => e.b ? `(+${P(e.c)})` : e.c;
  const isNull = e => isInt(e.t) && e.cv === 0;
  const isTextT = t => isStr(t) || isCharArr(t) || isPtr(t) && (t.ptr === 'uchar');
  function decay(e){
    if (isArr(e.t)){
      const et = e.t.dims.length > 1 ? {arr: e.t.arr, dims: e.t.dims.slice(1)} : e.t.arr;
      if (et === 'char' || et === 'schar') return {c: e.c, t: 'cstr'};
      return {c: isRefT(et) ? `$.a0(${e.c})` : `$.P(${e.c},0)`, t: {ptr: et}};
    }
    if (e.t === 'fn') return {c: e.c, t: fpOf(e.fn)};
    return e;
  }
  const fpOf = f => ({fp: {ret: f.ret, params: f.params.map(p => p.ty)}});
  function convOp(e, pred){ if (!isSt(e.t)) return null; for (const st of up(rec(e.t))){ const m = st.M.find(x => x.conv && pred(x.ret)); if (m) return invoke(m, [], 0, e.c, false); } return null; }
  function cond(e){
    if (e.b) return e.c;
    if (isNum(e.t)) return P(e.c);
    if (e.t === 'String') return 'true';
    if (e.t === 'cstr' || isPtr(e.t) || isFp(e.t) || isMf(e.t)) return `(${e.c}!==null)`;
    if (isArr(e.t) || e.t === 'fn') return 'true';
    if (e.t === 'obj:File') return `$.ok(${e.c})`;
    if (isSt(e.t)){ const r = convOp(e, t => t === 'bool') || convOp(e, isNum); if (r) return cond(r); err(`could not convert '${tname(e.t)}' to 'bool'`, e.line || (F && F.line) || 1); }
    if (e.t === 'void') err('void value not ignored as it ought to be', F && F.line || 1);
    return P(e.c);
  }
  function strOf(e, line){
    const t = e.t;
    if (t === 'String') return e.c;
    if (isTextT(t)) return `$.cs(${e.c})`;
    if (t === 'char') return `String.fromCharCode(${val(e)}&255)`;
    if (t === 'float') return `$.ff(${val(e)},2)`;
    if (isNum(t)) return `String(${val(e)})`;
    const r = convOp(e, x => x === 'String') || convOp(e, x => x === 'cstr'); if (r) return strOf(r, line);
    err(`no match for 'operator+' with '${tname(t)}'`, line);
  }
  function tagOf(e, line){
    const t = e.t;
    if (t === 'char') return 'c';
    if (t === 'float') return 'f';
    if (isNum(t)) return 'i';
    if (isStr(t)) return 's';
    if (isTextT(t)) return 'a';
    err(`no matching function for call to print(${tname(t)})`, line);
  }
  const mfFits = (a, T) => { const A = S.get(a.mf.cls), B = S.get(T.mf.cls); return same(a.mf.ret, T.mf.ret) && same(a.mf.params, T.mf.params) && isBase(A, B); };
  // &Class::method: a function that takes the object first; a virtual one still picks the version of the object
  function mfOf(n, r){
    const mfs = r.m.filter(m => !m.isStatic).map(m => { access(r.st, m.acc, `${n.a.cls}::${n.a.name}(…)`, n.line); let c = m.js; if (m.slot){ c = 'w_' + m.slot; const d = `const ${c}=(T,...a)=>T.${m.slot}(T,...a);`; if (!statics.includes(d)) statics.push(d); } return {c, t: {mf: {cls: r.st.name, ret: m.ret, params: m.params.map(p => p.ty)}}}; });
    return Object.assign({mfs}, mfs[0]);
  }
  // can a value of type e.t go where T is wanted, and how well (0 is exact)? null: no
  function score(T, e, p, node){
    const t = e.t;
    if (p && p.box){ if (!same(T, t) || node && !['id', 'idx', 'mem', 'un', 'call', 'pre', 'asg', 'scope'].includes(node.k)) return null; return 0; }
    if (same(T, t)) return 0;
    if (isNum(T)){
      if (isNum(t)) return T === 'int' && promote(t) === 'int' ? 1 : isInt(T) && isInt(t) ? 2 : 3;
      if (isSt(t)){ for (const s of up(rec(t))) if (s.M.some(m => m.conv && isNum(m.ret))) return 5; return null; }
      return T === 'bool' && (isPtr(t) || t === 'cstr' || isArr(t)) ? 4 : null;
    }
    if (T === 'String') return isTextT(t) ? 3 : isNum(t) ? 6 : null;
    if (T === 'cstr') return isArr(t) && t.dims.length === 1 && (t.arr === 'char' || t.arr === 'schar') ? 0 : isCharArr(t) ? 5 : isNull(e) ? 3 : null;
    if (isPtr(T)){
      if (isNull(e)) return 3;
      if (T.ptr === 'void') return isPtr(t) || isArr(t) || t === 'cstr' ? 4 : null;
      const d = isArr(t) ? decay(e).t : t; if (same(d, T)) return 0;
      if (isPtr(d) && isSt(d.ptr) && isSt(T.ptr) && isBase(rec(T.ptr), rec(d.ptr))) return 2;
      return null;
    }
    if (isMf(T)){ if (isNull(e)) return 3; const l = e.mfs || (isMf(t) ? [t] : []); return l.some(x => mfFits(x.t || x, T)) ? 1 : null; }
    if (isFp(T)) return t === 'fn' ? (e.fns.some(f => same(fpOf(f), T)) ? 0 : null) : isFp(t) ? (t.fp.params.length === T.fp.params.length ? 1 : null) : isNull(e) ? 3 : null;
    if (isSt(T)){
      if (isSt(t) && isBase(rec(T), rec(t))) return 2;
      if (rec(T).ctors.some(c => !c.explicit && c.params.length >= 1 && c.params.slice(1).every(q => q.d.init) && !(isSt(c.params[0].ty)) && score(c.params[0].ty, e, c.params[0], node) !== null)) return 6;
      return null;
    }
    if (isObj(T)) return isObj(t) && (T === 'obj:Print' || T === 'obj:Stream') && LIBS[t.slice(4)].m.print ? 2 : null;
    if (isArr(T)) return isArr(t) && same(T.arr, t.arr) && T.dims.length === t.dims.length && T.dims.every((x, i) => !x || x === t.dims[i]) ? 0 : isCharArr(T) && t === 'cstr' ? 1 : null;
    return null;
  }
  function conv(e, T, line, what = 'initialization'){
    const t = e.t;
    if (T === 'auto') return e.c;
    if (isNum(T)){
      if (!isNum(t)){
        if (t === 'void') err('void value not ignored as it ought to be', line);
        if (T === 'bool' && (isPtr(t) || t === 'cstr' || isFp(t) || isMf(t))) return `(${cond(e)}?1:0)`;
        const r = convOp(e, x => x === T) || convOp(e, isNum); if (r) return conv(r, T, line, what);
        err(`cannot convert '${tname(t)}' to '${tname(T)}' in ${what}`, line);
      }
      if (T === 'float') return val(e);
      if (T === t && !e.b) return e.c;
      if (T === 'bool') return e.b ? `(${e.c}?1:0)` : wrap('bool', e.c);
      if (e.cv !== undefined && isInt(t)){ const v = Number(Function('return ' + wrap(T, String(e.cv)))()); return String(v); }
      return P(wrap(T, val(e)));
    }
    if (T === 'String'){
      if (t === 'String') return e.c;
      if (isNum(t) || isTextT(t)) return strOf(e, line);
      const r = convOp(e, x => x === 'String') || convOp(e, x => x === 'cstr'); if (r) return strOf(r, line);
      err(`conversion from '${tname(t)}' to 'String' requested`, line);
    }
    if (T === 'cstr'){
      if (t === 'cstr' || isCharArr(t)) return e.c;
      if (isNull(e)) return 'null';
      if (t === 'String') err("cannot convert 'String' to 'const char*': use .c_str()", line);
      const r = convOp(e, x => x === 'cstr'); if (r) return r.c;
      err(`cannot convert '${tname(t)}' to 'const char*' in ${what}`, line);
    }
    if (isPtr(T)){
      if (isNull(e)) return 'null';
      const d = decay(e);
      if (same(d.t, T)) return d.c;
      if (T.ptr === 'void' && (isPtr(d.t) || d.t === 'cstr' || isFp(d.t))) return d.t === 'cstr' ? `$.tp(${d.c})` : d.c;
      if (isPtr(d.t) && isSt(d.t.ptr) && isSt(T.ptr) && isBase(rec(T.ptr), rec(d.t.ptr))) return d.c;
      if (isPtr(d.t) && isObj(d.t.ptr) && isObj(T.ptr) && score(T.ptr, {t: d.t.ptr}) !== null) return d.c;
      const r = convOp(e, x => same(x, T)); if (r) return r.c;
      if (isNum(T.ptr) && same(d.t, T.ptr)) err(`invalid conversion from '${tname(t)}' to '${tname(T)}' (did you forget & ?)`, line);
      err(`cannot convert '${tname(t)}' to '${tname(T)}' in ${what}`, line);
    }
    if (isMf(T)){
      if (isNull(e)) return 'null';
      const f = (e.mfs || (isMf(t) ? [{c: e.c, t}] : [])).find(x => mfFits(x.t, T)); if (f) return f.c;
      err(`cannot convert '${tname(t)}' to '${tname(T)}' in ${what}`, line);
    }
    if (isFp(T)){
      if (isNull(e)) return 'null';
      if (t === 'fn'){ const f = e.fns.find(x => same(fpOf(x), T)) || e.fns.find(x => x.params.length === T.fp.params.length); if (f) return f.js; }
      if (isFp(t) && t.fp.params.length === T.fp.params.length) return e.c;
      err(`invalid conversion from '${tname(decay(e).t)}' to '${tname(T)}'`, line);
    }
    if (isSt(T)){
      if (t === T){
        if (e.tmp) return e.c;
        const cc = rec(T).ctors.find(isCopy); if (cc) return invoke(cc, [{e}], line, `new K_${mg(rec(T).name)}()`).c;
        return copyInto(`new K_${mg(rec(T).name)}()`, e.c, rec(T));
      }
      if (isSt(t) && isBase(rec(T), rec(t))) return copyInto(`new K_${mg(rec(T).name)}()`, e.c, rec(T));
      if (score(T, e) !== null) return construct(rec(T), [{e}], line).c;
      const r = convOp(e, x => x === T); if (r) return r.c;
      err(`conversion from '${tname(t)}' to '${tname(T)}' requested`, line);
    }
    if (isArr(T)){
      if (score(T, e) !== null || isArr(t) && isCharArr(T) && isCharArr(t)) return e.c;
      err(`cannot convert '${tname(t)}' to '${tname(T)}'`, line);
    }
    if (isObj(T)){ if (score(T, e) !== null) return e.c; err(`cannot convert '${tname(t)}' to '${tname(T)}'`, line); }
    return e.c;
  }
  const isCopy = c => c.params.length >= 1 && c.params[0].ref && c.cls && c.params[0].ty === 'struct:' + c.cls.name && c.params.slice(1).every(q => q.d.init);
  const copyInto = (d, s, st) => `C_${mg(st.name)}(${d},${s})`;
  const lit = (c, t, cv) => ({c, t, cv});
  // compile-time integer constant (array sizes, case labels, enum values)
  function constVal(n){
    const e = expr(n);
    if (e.cv !== undefined) return e.cv;
    try { const v = Function('"use strict";const $={};return (' + e.c + ')')(); if (typeof v === 'number' && isFinite(v)) return v; } catch (x){}
    err('array bound is not an integer constant', n.line);
  }
  const virtBases = st => { const o = []; for (const s of up(st).reverse()) s.bases.forEach((b, i) => { if (b.virt && !o.includes(s.Bs[i])) o.push(s.Bs[i]); }); return o.sort((a, b) => isBase(a, b) ? -1 : isBase(b, a) ? 1 : 0); };
  const KN = st => `K_${mg(st.name)}`;
  // a value of the type with nothing constructed yet
  function rawOf(T){
    if (isNum(T)) return '0';
    if (T === 'String') return '""';
    if (isSt(T)) return `new ${KN(rec(T))}()`;
    if (isArr(T)) return `$.arr('${elemKind(T.arr)}',${JSON.stringify(T.dims)},null,${isSt(T.arr) ? `()=>new ${KN(rec(T.arr))}()` : 'null'})`;
    return 'null';
  }
  // a default-constructed value
  function defaultOf(T, line){
    if (isSt(T)) return construct(rec(T), [], line).c;
    if (isObj(T)){ libsUsed.add(T.slice(4)); return `$.lib.${T.slice(4)}([])`; }
    if (isArr(T)) return arrInit(T, null, line);
    return rawOf(T);
  }
  function sizeOfT(T){
    if (isArr(T)) return T.dims.reduce((a, b) => a * (b || 0), sizeOfT(T.arr));
    if (isMf(T)) return 4;
    if (isPtr(T) || isFp(T)) return 2;
    if (SIZE[T]) return SIZE[T];
    if (isSt(T)){ const st = rec(T); return Math.max(1, stSize(st)); }
    return 2;
  }
  const hasVirt = st => st.M.some(m => m.virtual) || !!(st.dtor && st.dtor.virtual);
  function stSize(st){ let n = st.Bs.reduce((a, b, i) => a + stSize(b) + (st.bases[i].virt ? 2 : 0), 0); if (hasVirt(st) && !st.Bs.some(anyVirt)) n += 2; return st.F.reduce((a, f) => a + (f.ref ? 2 : sizeOfT(f.ty)), n); }
  const anyVirt = st => hasVirt(st) || st.Bs.some(anyVirt);
  const elemKind = T => isNum(T) ? T : T === 'String' ? 'str' : isRefT(T) ? 'obj' : 'ptr';
  // how a type lies in memory, for EEPROM.put(), memcpy() and casts to byte*
  function layCode(T, line){
    if (isNum(T)) return `'${T}'`;
    if (isArr(T)) return `{n:${T.dims.reduce((a, b) => a * b, 1)},d:${JSON.stringify(T.dims)},of:${layCode(T.arr, line)}}`;
    if (isSt(T)) return `${KN(rec(T))}.prototype.$lay`;
    if (T === 'String') return `'String'`;
    return `'ptr'`;
  }

  /* ---------- types of declarators ---------- */
  function declType(spec, d){
    let T = d.mf ? {mf: d.mf} : d.fp ? {fp: d.fp} : ptrTo(spec.ty, d.ptr);
    if (d.fp && d.ptr) T = {ptr: T};
    if (T === 'void') err(`variable or field '${d.name}' declared void`, d.line);
    if (d.dims.length){
      if (d.isParam && !d.ref && d.dims.length === 1) return ptrTo(T);
      const n0 = d.init ? (d.init.k === 'list' ? (d.init.items.length === 1 && d.init.items[0].k === 'str' && T === 'char' ? d.init.items[0].v.length + 1 : d.init.items.length) : d.init.k === 'str' ? d.init.v.length + 1 : 0) : 0;
      return {arr: T, dims: d.dims.map((x, i) => x ? constVal(x) : i === 0 ? n0 : 0)};
    }
    return T;
  }
  // initial value code for a declared variable
  function initCode(T, d){
    if (isArr(T)) return arrInit(T, d.init, d.line);
    const line = d.line;
    if (isObj(T)){
      const cls = T.slice(4), I = d.init; libsUsed.add(cls);
      if (I && I.k === 'ctor' && I.ty === T) return `$.lib.${cls}([${I.args.map(libArg).join(',')}])`;
      if (I && I.k === 'list') return `$.lib.${cls}([${I.items.map(libArg).join(',')}])`;
      if (I){ const e = expr(I); if (e.t === T) return e.c; err(`conversion to '${cls}' requested`, line); }
      return `$.lib.${cls}([${(d.ctor || []).map(libArg).join(',')}])`;
    }
    if (isSt(T)){
      if (d.init && d.init.k === 'list') return construct(rec(T), null, line, d.init).c;
      if (d.init) return conv(expr(d.init), T, line);
      return construct(rec(T), itemsOf(d.ctor || []), line).c;
    }
    if (T === 'String' && d.ctor) return d.ctor.length ? stringCtor(d.ctor, line) : '""';
    if (d.init){ if (d.init.k === 'list'){ if (d.init.items.length > 1) err('scalar object initialized by a brace list', line); return d.init.items.length ? conv(expr(d.init.items[0]), T, line) : defaultOf(T, line); } return conv(expr(d.init), T, line); }
    return rawOf(T);
  }
  // an argument handed to a library: arrays and buffers as they are, &x as a pointer
  function libArg(a){
    if (a.k === 'un' && a.op === '&'){ const x = expr(a.a); if (isRefT(x.t) || isArr(x.t) || x.t === 'fn') return x.c; return expr(a).c; }
    if (a.k === 'list') err('a brace list is not allowed here', a.line);
    const e = expr(a); return isPtr(e.t) && !isRefT(e.t.ptr) || e.t === 'cstr' && a.k !== 'str' ? `$.raw(${e.c})` : e.b ? val(e) : e.c;
  }
  const hasInit = st => st.hi !== undefined ? st.hi : (st.hi = true, st.hi = !!(st.ctors.length || st.Bs.some(hasInit) || st.F.some(f => f.d.init || f.d.ctor || f.ref || needsCtor(f.ty))));
  const needsCtor = T => isArr(T) ? needsCtor(T.arr) : isObj(T) || isSt(T) && hasInit(rec(T));
  const hasDtor = st => !!(st.dtor || st.Bs.some(hasDtor) || st.F.some(f => { const T = isArr(f.ty) ? f.ty.arr : f.ty; return !f.ref && isSt(T) && hasDtor(rec(T)); }));
  const virtDtor = st => up(st).some(s => s.dtor && s.dtor.virtual);
  // for every virtual method seen from st, the version that runs: [slot, method]
  function finals(st){ const o = new Map(); for (const s of up(st)) for (const m of s.M) for (const k of m.slots || []){ const q = o.get(k); if (!q || isBase(q.cls, s)) o.set(k, m); } return o; }
  function abstractOf(st){ for (const m of finals(st).values()) if (m.pure) return m; return null; }
  // a new object of a class: items are the constructor's arguments, list a {…} initializer
  function construct(st, items, line, list){
    const T = 'struct:' + st.name, obj = `new ${KN(st)}()`, R = c => ({c, t: T, tmp: true});
    const ab = abstractOf(st); if (ab) err(`cannot declare variable to be of abstract type '${st.name}' because '${ab.name}()' is pure virtual`, line);
    if (list) items = itemsOf(list.items);
    if (items.length === 1 && items[0].e && isSt(items[0].e.t) && isBase(st, rec(items[0].e.t))) return R(conv(items[0].e, T, line));
    if (st.ctors.some(c => !isCopy(c)) || st.ctors.length && !list){
      const fn = pick(st.ctors, items, `${st.short}::${st.short}`, line, true);
      if (fn.deleted) err(`use of deleted function '${st.short}::${st.short}(…)'`, line);
      access(st, fn.acc, `${st.short}::${st.short}(…)`, line);
      return R(invoke(fn, items, line, obj).c);
    }
    if (list && items.length){
      if (items.length > st.F.length) err(`too many initializers for '${st.name}'`, line);
      const base = hasInit(st) ? invoke(st.n0, [], line, obj).c : obj;
      return R(`Object.assign(${base},{${list.items.map((it, i) => { const f = st.F[i]; return `m_${f.id}:` + (isArr(f.ty) ? arrInit(f.ty, it, line) : it.k === 'list' && isSt(f.ty) ? construct(rec(f.ty), null, line, it).c : it.k === 'list' ? conv(it.items.length ? expr(it.items[0]) : lit('0', 'int', 0), f.ty, line) : f.ref === 'box' ? refOf(it) : f.ref ? expr(it).c : conv(expr(it), f.ty, line)); }).join(',')}})`);
    }
    if (items.length) err(`no matching function for call to '${st.short}::${st.short}(${items.map(x => x.e ? tname(x.e.t) : '{…}').join(', ')})'`, line);
    return R(hasInit(st) ? invoke(st.n0, [], line, obj).c : obj);
  }
  function arrInit(T, init, line){
    const el = T.arr, dims = T.dims;
    const leaf = it => {
      if (isSt(el)) return it.k === 'list' ? construct(rec(el), null, line, it).c : conv(expr(it), el, line);
      if (isObj(el)) return initCode(el, {init: it.k === 'list' ? null : it, ctor: it.k === 'list' ? it.items : null, line});
      if (it.k === 'list') return it.items.length ? conv(expr(it.items[0]), el, line) : rawOf(el);
      return conv(expr(it), el, line);
    };
    const build = (node, depth) => {
      if (depth === dims.length) return leaf(node);
      if (node.k === 'str' && depth === dims.length - 1 && /char$/.test(el)) return JSON.stringify(node.v);
      if (node.k !== 'list') err('array must be initialized with a brace-enclosed initializer', line);
      if (node.items.length === 1 && node.items[0].k === 'str' && depth === dims.length - 1 && /char$/.test(el)) return JSON.stringify(node.items[0].v);
      if (depth < dims.length - 1 && node.items.length && node.items.every(x => x.k !== 'list' && x.k !== 'str')){ // {1, 2, 3, 4} for a table: filled row by row
        const per = dims.slice(depth + 1).reduce((a, b) => a * b, 1), rows = []; for (let i = 0; i < node.items.length; i += per) rows.push({k: 'list', items: node.items.slice(i, i + per), line: node.line}); node = {k: 'list', items: rows, line: node.line};
      }
      if (dims[depth] && node.items.length > dims[depth]) err(`too many initializers for '${tname(T)}'`, line);
      return `[${node.items.map(x => build(x, depth + 1)).join(',')}]`;
    };
    const full = (I, k) => !!I && I.k === 'list' && dims[k] > 0 && I.items.length >= dims[k] && (k === dims.length - 1 || I.items.every(x => full(x, k + 1)));
    const mk = full(init, 0) ? 'null' : isRefT(el) && needsCtor(el) ? `()=>${mkClosure(el, line)}` : isSt(el) ? `()=>new ${KN(rec(el))}()` : 'null';
    if (init && init.k === 'str' && dims.length === 1){ if (dims[0] && init.v.length >= dims[0] + 1) err(`initializer-string for '${tname(T)}' is too long`, line); }
    return `$.arr(${JSON.stringify(elemKind(el))},${JSON.stringify(dims)},${init ? build(init, 0) : 'null'},${mk})`;
  }
  // default construction inside a plain JS closure: a constructor that waits is run to its end there
  function mkClosure(T, line){ const f = F; clsCtx = f ? f.cls : clsCtx; F = null; try { return defaultOf(T, line); } finally { F = f; } }
  function stringCtor(a, line){
    const e = expr(a[0]);
    if (a.length === 1) return conv(e, 'String', line);
    const x = expr(a[1]);
    if (!isNum(e.t)) err('no matching function for call to String(...)', line);
    return `$.S(${val(e)},'${e.t === 'float' ? 'f' : 'i'}',${val(x)})`;
  }

  /* ---------- lvalues ---------- */
  // returns {get, set(v), t, pre, addr(), ref()}; set builds an assignment expression that starts with pre
  const setter = (get, t, pre) => x => (pre || '') + (isSt(t) ? copyInto(get, x, rec(t)) : `${get}=${x}`);
  const closureRef = get => `{get v(){return ${get}},set v(_x){${get}=_x}}`;
  function varL(v){
    const js = v.js, t = v.ty, whole = isRefT(t) || isArr(t);
    return {get: js, set: setter(js, t), t, v,
      ref: () => whole ? js : v.ref || (v.box ? `$.P(${v.box},0)` : v.own ? `$.P(${v.own[0]},'m_${v.own[1]}')` : v.at ? `$.P(${v.at[0]},${v.at[1]})` : closureRef(js)),
      addr: () => whole ? js : v.ref ? `$.rp(${v.ref})` : v.box ? `$.P(${v.box},0)` : v.own ? `$.P(${v.own[0]},'m_${v.own[1]}')` : v.at ? `$.P(${v.at[0]},${v.at[1]})` : `$.rp(${closureRef(js)})`};
  }
  function elemL(et, a, i, line){ // element i of a JS array a
    const [ta, ca] = once(a), [ti, ci] = once(i), pre = (ca !== ta ? ca.slice(1, -1) + ',' : '') + (ci !== ti ? ci.slice(1, -1) + ',' : '');
    const get = `${ta}[${ti}]`; return {get, set: setter(get, et, pre), t: et, pre, ref: () => isRefT(et) ? `$.el(${a},${i})` : `$.P(${a},${i})`, addr: () => isRefT(et) ? `$.el(${a},${i})` : `$.P(${a},${i})`};
  }
  function derefL(e, i, line){ // e is a pointer, i an index ('0' for *p)
    const t = e.t;
    if (t === 'cstr'){ const [tp, cp] = once(e.c), [ti, ci] = once(i), pre = (cp !== tp ? cp.slice(1, -1) + ',' : '') + (ci !== ti ? ci.slice(1, -1) + ',' : ''); const ad = i === '0' ? `$.tp(${e.c})` : `$.padd(${e.c},${i})`; return {get: `$.ci(${tp},${ti})`, set: x => `${pre}$.sci(${tp},${ti},${x})`, t: 'char', pre, ref: () => ad, addr: () => ad}; }
    const et = t.ptr;
    if (et === 'void') err("'void*' is not a pointer-to-object type", line);
    if (isRefT(et)){ const get = i === '0' ? e.c : `$.at(${e.c},${i})`, [tp, cp] = once(get), pre = cp !== tp ? cp.slice(1, -1) + ',' : ''; return {get: tp, set: setter(tp, et, pre), t: et, pre, ref: () => get, addr: () => get}; }
    const [tp, cp] = once(e.c), [ti, ci] = once(i), pre = (cp !== tp ? cp.slice(1, -1) + ',' : '') + (ci !== ti ? ci.slice(1, -1) + ',' : '');
    const get = i === '0' ? `${tp}.a[${tp}.i]` : `${tp}.a[${tp}.i+${ti}]`, ad = i === '0' ? e.c : `$.padd(${e.c},${i})`;
    return {get, set: setter(get, et, pre), t: et, pre, ref: () => ad, addr: () => ad};
  }
  function roCheck(n, line){ // writing through a pointer or array declared const, or into a const object
    let b = n.a, deep = n.k === 'mem' && !n.arrow; while (deep && b.k === 'mem' && !b.arrow) b = b.a;
    if (b.k !== 'id') return; const v = lookup(b.name, line); if (!v) return;
    if (deep && v.isConst && isSt(v.ty)) err(`assignment of member '${n.name}' in read-only object`, line);
    if (!deep && v.pc && !(n.k === 'mem' && !isPtr(v.ty))) err(`assignment of read-only location '${n.k === 'idx' ? b.name + '[…]' : n.k === 'mem' ? b.name + '->' + n.name : '*' + b.name}'`, line);
    if (n.k === 'idx' && v.roObj && isArr(v.ty)) err(`assignment of member '${v.member}' in read-only object`, line);
  }
  function lvalue(n, mutate){
    const line = n.line;
    if (n.k === 'id'){
      const v = lookup(n.name, line);
      if (!v){
        if (REGS[n.name]) return {get: `$.port('${n.name}')`, set: x => `$.port('${n.name}',${x})`, t: REGS[n.name], ref: () => `{get v(){return $.port('${n.name}')},set v(x){$.port('${n.name}',x)}}`, addr: () => err('the address of a port is not available here', line)};
        if (CONSTS[n.name] || enums.has(n.name) || funcs.has(n.name)) err('lvalue required as left operand of assignment', line); err(`'${n.name}' was not declared in this scope`, line);
      }
      if (v.isConst && mutate) err(v.roObj ? `assignment of member '${v.member}' in read-only object` : `assignment of read-only variable '${n.name}'`, line);
      return varL(v);
    }
    if (n.k === 'scope'){ const v = scopeVar(n); if (v){ if (v.isConst && mutate) err(`assignment of read-only variable '${n.cls}::${n.name}'`, line); return varL(v); } }
    if (n.k === 'idx'){
      const a = expr(n.a), i = expr(n.i);
      if (isSt(a.t)) return callL(n, line);
      if (!isNum(i.t)) err('array subscript is not an integer', line);
      if (mutate) roCheck(n, line);
      if (a.t === 'String'){ const L = lvalue(n.a, true); return {get: `$.ci(${a.c},${val(i)})`, set: x => (L.pre || '') + L.set(`$.Sm.setCharAt(${L.get},${val(i)},${x})`).slice((L.pre || '').length), t: 'char', ref: () => `{get v(){return $.ci(${L.get},${val(i)})},set v(_x){${L.set(`$.Sm.setCharAt(${L.get},${val(i)},_x)`)}}}`, addr: () => err('the address of a character of a String is not available: use c_str()', line)}; }
      if (isArr(a.t)) return elemL(a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr, a.c, val(i), line);
      if (isPtr(a.t) || a.t === 'cstr') return derefL(a, val(i), line);
      err(`invalid types '${tname(a.t)}[${tname(i.t)}]' for array subscript`, line);
    }
    if (n.k === 'mem'){
      if (mutate) roCheck(n, line);
      const b = baseObj(n), r = isSt(b.t) && field(rec(b.t), n.name);
      if (!r){ const s = isSt(b.t) && stat(rec(b.t), n.name); if (s) return varL(s); err(`'${tname(b.t)}' has no member named '${n.name}'`, line); }
      access(r.st, r.f.acc, `${tname(r.f.ty)} ${r.st.short}::${n.name}`, line);
      const [o, co] = once(b.c), pre = co !== o ? co.slice(1, -1) + ',' : '', v = fieldVar(o, r.f, r.st);
      if (mutate && v.isConst) err(`assignment of read-only member '${r.st.short}::${n.name}'`, line);
      const L = varL(v), L2 = pre ? varL(fieldVar(P(b.c), r.f, r.st)) : L; return {get: L.get, set: x => pre + L.set(x), t: L.t, pre, ref: L2.ref, addr: L2.addr};
    }
    if (n.k === 'un' && n.op === '*'){
      const e = decay(expr(n.a)); if (isSt(e.t)) return callL(n, line);
      if (mutate) roCheck(n, line);
      if (isPtr(e.t) || e.t === 'cstr') return derefL(e, '0', line);
      err(`invalid type argument of unary '*' (have '${tname(e.t)}')`, line);
    }
    if (n.k === 'call' || n.k === 'ctor') return callL(n, line);
    if (n.k === 'pre' || n.k === 'asg'){ const L = lvalue(n.a, mutate), c = expr(n).c, pre = c + ',' + (L.pre || ''); return {get: L.get, set: x => pre + L.set(x).slice((L.pre || '').length), t: L.t, pre, ref: () => `(${c},${L.ref()})`, addr: () => `(${c},${L.addr()})`}; }
    if (n.k === 'this') err('lvalue required as left operand of assignment', line);
    if (n.k === 'cast' && isRefT(n.ty)){ const e = expr(n); return {get: e.c, set: setter(e.c, e.t), t: e.t, ref: () => e.c, addr: () => e.c}; }
    if (n.k === 'cond'){ const e = expr(n); if (isRefT(e.t)) return {get: e.c, set: setter(e.c, e.t), t: e.t, ref: () => e.c, addr: () => e.c}; }
    err('lvalue required as left operand of assignment', line);
  }
  function callL(n, line){ // the result of a call: an object, or a reference returned by the function
    const e = expr(n);
    if (isRefT(e.t)){ const [t, c] = once(e.c), pre = c !== t ? c.slice(1, -1) + ',' : ''; return {get: t, set: setter(t, e.t, pre), t: e.t, pre, ref: () => e.c, addr: () => e.c}; }
    if (!e.ref) err('lvalue required as left operand of assignment', line);
    const t = newTmp(), pre = `${t}=${e.ref},`; return {get: `${t}.v`, set: x => `${pre}${t}.v=${x}`, t: e.t, pre, ref: () => e.ref, addr: () => `$.rp(${e.ref})`};
  }
  const refOf = n => { const L = lvalue(n, true); return L.ref(); };
  function assignOp(n){
    const line = n.line;
    if (n.op === '='){
      const L = lvalue(n.a, true);
      if (isArr(L.t)) err('invalid array assignment', line);
      if (isSt(L.t)){
        const st = rec(L.t), it = n.b.k === 'list' ? {n: n.b, e: construct(st, null, line, n.b)} : {n: n.b, e: expr(n.b)};
        const m = methods(st, 'operator='); if (m){ const ok = m.m.filter(f => f.params.length === 1 && scoreItem(f.params[0], it) !== null); if (ok.length) return invoke(pick(ok, [it], 'operator=', line), [it], line, L.pre ? `(${L.pre}${L.get})` : L.get); }
        const src = isSt(it.e.t) && isBase(st, rec(it.e.t)) ? it.e : {c: conv(it.e, L.t, line, 'assignment'), t: L.t, tmp: true};
        if (src.tmp && hasDtor(st)){ const t = newTmp(); return {c: `(${t}=${src.c},${L.set(t)},${dtorCall(st, t)},${L.get})`, t: L.t}; }
        return {c: P(L.set(src.c)), t: L.t};
      }
      if (n.b.k === 'list'){ if (n.b.items.length > 1) err('assigning a brace list is only allowed to a struct', line); return {c: P(L.set(n.b.items.length ? conv(expr(n.b.items[0]), L.t, line) : rawOf(L.t))), t: L.t}; }
      return {c: P(L.set(conv(expr(n.b), L.t, line, 'assignment'))), t: L.t};
    }
    const op = n.op.slice(0, -1), L = lvalue(n.a, true), b = expr(n.b);
    if (isSt(L.t)){ const r = opCall(n.op, {n: n.a, e: {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t}}, {n: n.b, e: b}, line); if (r) return r; err(`no match for 'operator${n.op}' (operand types are '${tname(L.t)}' and '${tname(b.t)}')`, line); }
    if (L.t === 'String'){ if (op !== '+') err(`no match for 'operator${n.op}' (String)`, line); return {c: P(L.set(`${L.get}+${strOf(b, line)}`)), t: 'String'}; }
    if ((isPtr(L.t) || L.t === 'cstr') && (op === '+' || op === '-') && isInt(b.t)) return {c: P(L.set(ptrAdd({c: L.get, t: L.t}, op === '-' ? `-${P(val(b))}` : val(b)))), t: L.t};
    if (!isNum(L.t)) err(`invalid operands to 'operator${n.op}'`, line);
    // evaluate the index once: set() starts with the temp assignments, the read uses the temps
    const r = binary(op, {c: L.get, t: L.t}, b, line);
    return {c: P(L.set(conv(r, L.t, line))), t: L.t};
  }
  const ptrAdd = (e, k) => isPtr(e.t) && isRefT(e.t.ptr) ? `$.at(${e.c},${k})` : `$.padd(${e.c},${k})`;
  function incdec(n, post){
    const L = lvalue(n.a, true), d = n.op === '++' ? '+1' : '-1', line = n.line;
    if (isSt(L.t)){
      const st = rec(L.t), self = L.pre ? `(${L.pre}${L.get})` : L.get, m = methods(st, 'operator' + n.op), f = m && (m.m.find(x => x.params.length === (post ? 1 : 0)) || m.m[0]);
      if (f) return invoke(f, f.params.length ? [{e: lit('0', 'int', 0)}] : [], line, self);
      err(`no match for 'operator${n.op}'`, line);
    }
    const isP = isPtr(L.t) || L.t === 'cstr';
    if (!isNum(L.t) && !isP) err(`no match for 'operator${n.op}'`, line);
    const nv = x => isP ? ptrAdd({c: x, t: L.t}, +d) : L.t === 'float' ? `${x}${d}` : L.t === 'bool' ? `((${x}${d})?1:0)` : wrap(L.t, `${x}${d}`);
    if (!post) return {c: P(L.set(nv(L.get))), t: L.t};
    const t = newTmp(), pre = L.pre || '';
    return {c: `(${pre}${t}=${L.get},${L.set(nv(t)).slice(pre.length)},${t})`, t: L.t};
  }

  /* ---------- operators ---------- */
  function opCall(op, a, b, line){
    const items = b ? [a, b] : [a], user = t => isSt(t) || isObj(t);
    if (!items.some(x => user(x.e.t))) return null;
    if (isSt(a.e.t)){
      const m = methods(rec(a.e.t), 'operator' + op), args = b ? [b] : [];
      if (m){ const ok = m.m.filter(f => f.params.length === args.length && args.every((x, i) => scoreItem(f.params[i], x) !== null)); if (ok.length) return invoke(pick(ok, args, 'operator' + op, line), args, line, a.e.c); }
    }
    return callNamed('operator' + op, items, line, null, true);
  }
  function binary(op, a, b, line, na, nb){
    if (isSt(a.t) || isSt(b.t) || (isObj(a.t) && op === '<<')){
      const r = opCall(op, {n: na, e: a}, {n: nb, e: b}, line); if (r) return r;
      if (op !== '&&' && op !== '||'){
        const na2 = isSt(a.t) ? convOp(a, isNum) || convOp(a, x => x === 'String') : a, nb2 = isSt(b.t) ? convOp(b, isNum) || convOp(b, x => x === 'String') : b;
        if (na2 && nb2 && !isObj(a.t)) return binary(op, na2, nb2, line);
        err(`no match for 'operator${op}' (operand types are '${tname(a.t)}' and '${tname(b.t)}')`, line);
      }
    }
    if (op === '&&' || op === '||') return fold({c: `(${cond(a)}${op}${cond(b)})`, t: 'bool', b: true}, a, b);
    const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(op);
    if (a.t === 'fn') a = decay(a); if (b.t === 'fn') b = decay(b);
    // pointers
    const ptrish = e => isPtr(e.t) || isFp(e.t) || isMf(e.t) || e.t === 'cstr' && !e.str || isArr(e.t);
    if ((ptrish(a) || ptrish(b)) && !(a.t === 'String' || b.t === 'String')){
      if (cmp && (isNull(a) || isNull(b))){ const p = isNull(a) ? b : a; return {c: isArr(p.t) ? String(op === '!=') : `(${p.c}${op === '==' ? '===' : '!=='}null)`, t: 'bool', b: true}; }
      if ((op === '+' || op === '-') && ptrish(a) && isInt(b.t)){ const d = decay(a); return {c: ptrAdd(d, op === '-' ? `-${P(val(b))}` : val(b)), t: d.t}; }
      if (op === '+' && ptrish(b) && isInt(a.t)){ const d = decay(b); return {c: ptrAdd(d, val(a)), t: d.t}; }
      const da = decay(a), db = decay(b), pa = isPtr(da.t) || da.t === 'cstr', pb = isPtr(db.t) || db.t === 'cstr';
      if (op === '-' && pa && pb) return {c: `$.pdiff(${da.c},${db.c})`, t: 'int'};
      if (cmp && (isFp(da.t) && isFp(db.t) || isMf(da.t) && isMf(db.t))) return {c: `(${da.c}${op === '==' ? '===' : '!=='}${db.c})`, t: 'bool', b: true};
      if (cmp && pa && pb && !(da.t === 'cstr' && db.t === 'cstr')){
        if (!same(da.t, db.t) && !(da.t.ptr === 'void' || db.t.ptr === 'void') && !(isSt(da.t.ptr) && isSt(db.t.ptr) && (isBase(rec(da.t.ptr), rec(db.t.ptr)) || isBase(rec(db.t.ptr), rec(da.t.ptr))))) err(`comparison between distinct pointer types '${tname(da.t)}' and '${tname(db.t)}'`, line);
        return {c: `($.pcmp(${da.c},${db.c})${op === '==' ? '===' : op === '!=' ? '!==' : op}0)`, t: 'bool', b: true};
      }
      if (cmp && da.t === 'cstr' && db.t === 'cstr' && !(a.str || b.str) && !(isArr(a.t) && isArr(b.t))) return {c: `($.pcmp(${da.c},${db.c})${op === '==' ? '===' : op === '!=' ? '!==' : op}0)`, t: 'bool', b: true};
    }
    const sa = isStr(a.t) || isCharArr(a.t), sb = isStr(b.t) || isCharArr(b.t);
    if (op === '+' && (a.t === 'String' || b.t === 'String')) return {c: `(${strOf(a, line)}+${strOf(b, line)})`, t: 'String'};
    if (op === '+' && (sa || sb)){
      if (sa && sb) err("invalid operands of types 'const char*' and 'const char*' to binary 'operator+': use String(\"…\") + …", line);
      err('"text" + number does not join text in C++: write String("text") + number', line);
    }
    if (cmp && (sa || sb)){
      if (!(sa && sb) && !(a.t === 'String' && b.t === 'char' || b.t === 'String' && a.t === 'char')) err(`${isStr(a.t) && a.t === 'cstr' || b.t === 'cstr' || isArr(a.t) || isArr(b.t) ? 'ISO C++ forbids comparison between pointer and integer' : `no match for 'operator${op}'`} (${tname(a.t)} and ${tname(b.t)})`, line);
      if (a.t !== 'String' && b.t !== 'String' && (op === '==' || op === '!=')) warnings.push({line, msg: 'comparing char* with == compares addresses on a real Arduino; use strcmp() or String'});
      const A = strOf(a, line), B = strOf(b, line);
      return {c: `(${A}${op === '==' ? '===' : op === '!=' ? '!==' : op}${B})`, t: 'bool', b: true};
    }
    if (!isNum(a.t) || !isNum(b.t)) err(`invalid operands of types '${tname(a.t)}' and '${tname(b.t)}' to binary 'operator${op}'`, line);
    if (op === '<<' || op === '>>'){
      const T = promote(a.t); if (T === 'float' || b.t === 'float') err(`invalid operands of types '${tname(a.t)}' and '${tname(b.t)}' to binary 'operator${op}'`, line);
      const A = conv(a, T, line), B = val(b);
      const r = op === '<<' ? wrap(T, `${A}<<${B}`) : T === 'ulong' ? `(${A}>>>${B})` : `(${A}>>${B})`;
      return fold({c: P(r), t: T}, a, b);
    }
    const T = common(a.t, b.t), A = conv(a, T, line), B = conv(b, T, line);
    if (cmp) return fold({c: `(${A}${op === '==' ? '===' : op === '!=' ? '!==' : op}${B})`, t: 'bool', b: true}, a, b);
    if ((op === '%' || op === '&' || op === '|' || op === '^') && T === 'float') err(`invalid operands of types '${tname(a.t)}' and '${tname(b.t)}' to binary 'operator${op}'`, line);
    let c;
    if (T === 'float') c = `(${A}${op}${B})`;
    else if (op === '*') c = T === 'long' ? `Math.imul(${A},${B})` : T === 'ulong' ? `(Math.imul(${A},${B})>>>0)` : P(wrap(T, `${A}*${B}`));
    else if (op === '/') c = P(wrap(T, `Math.trunc(${A}/${B})`));
    else c = P(wrap(T, `${A}${op}${B}`));
    return fold({c, t: T}, a, b);
  }
  // fold integer constants so array sizes and case labels stay constants
  function fold(r, a, b){
    if (a.cv !== undefined && b.cv !== undefined){ try { const v = Function('"use strict";return ' + r.c)(); if (typeof v === 'number' || typeof v === 'boolean'){ const n = +v; return {c: r.b ? String(!!v) : String(n), t: r.t, b: r.b, cv: n}; } } catch (x){} }
    return r;
  }

  /* ---------- expressions ---------- */
  // the object left of . or ->
  function baseObj(n){
    let e = expr(n.a); const line = n.line;
    if (n.arrow){
      for (let k = 0; k < 8 && isSt(e.t); k++){ const m = methods(rec(e.t), 'operator->'); if (!m) err(`base operand of '->' has non-pointer type '${tname(e.t)}'`, line); e = invoke(m.m[0], [], line, e.c); }
      e = decay(e);
      if (!isPtr(e.t)) err(`base operand of '->' has non-pointer type '${tname(e.t)}'`, line);
      if (isRefT(e.t.ptr)) return {c: e.c, t: e.t.ptr};
      const L = derefL(e, '0', line); return {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t};
    }
    if (isPtr(e.t) && !(LIBS[n.name])) err(`request for member '${n.name}' in '${n.a.name || '…'}', which is of pointer type '${tname(e.t)}' (maybe you meant to use '->' ?)`, line);
    return e;
  }
  function scopeVar(n){
    if (S.has(n.cls)){ const v = stat(S.get(n.cls), n.name); if (v){ access(S.get(n.cls), v.acc, `${n.cls}::${n.name}`, n.line); return v; } const r = curCls() && isBase(S.get(n.cls), curCls()) && field(S.get(n.cls), n.name); if (r) return fieldVar('T', r.f, r.st, F && F.meth && F.meth.isConst); }
    if (n.ns) return globals.get(n.name) || null;
    return null;
  }
  const fromVar = v => ({c: v.js, t: v.ty, cv: v.cv});
  function expr(n){
    if (F && n.line) F.line = n.line;
    switch (n.k){
      case 'num': {
        const s = n.v, suf = n.suf;
        if (!/^0[xX]/.test(s) && /[.eE]/.test(s)) return lit(String(parseFloat(s)), 'float', parseFloat(s));
        let v = /^0[xX]/.test(s) ? parseInt(s.slice(2), 16) : /^0[bB]/.test(s) ? parseInt(s.slice(2), 2) : /^0\d/.test(s) ? parseInt(s, 8) : parseInt(s, 10);
        if (suf.includes('f')) return lit(String(v), 'float', v);
        const based = !/^[1-9]|^0$/.test(s);
        let t;
        if (suf.includes('u')) t = suf.includes('l') || v > 65535 ? 'ulong' : 'uint';
        else if (suf.includes('l')) t = v > 2147483647 ? 'ulong' : 'long';
        else t = v <= 32767 ? 'int' : based && v <= 65535 ? 'uint' : v <= 2147483647 ? 'long' : 'ulong';
        if (v > 4294967295) v = v % 4294967296;
        return lit(String(v), t, v);
      }
      case 'chr': return lit(String(n.v << 24 >> 24), 'char', n.v << 24 >> 24);
      case 'str': return {c: JSON.stringify(n.v), t: 'cstr', str: true};
      case 'this': { if (!F || !F.cls || F.meth && F.meth.isStatic) err("invalid use of 'this' outside of a non-static member function", n.line); return {c: 'T', t: {ptr: 'struct:' + F.cls.name}}; }
      case 'id': {
        const v = lookup(n.name, n.line);
        if (v) return fromVar(v);
        if (enums.has(n.name)){ const x = enums.get(n.name); return lit(String(x), 'int', x); }
        if (preConst.has(n.name)){ const {spec, d} = preConst.get(n.name); const e = d.init.k === 'list' ? expr(d.init.items[0]) : expr(d.init); if (e.cv !== undefined){ const c = conv(e, declType(spec, d), d.line); return lit(c, spec.ty, Number(Function('return ' + c)())); } }
        if (CONSTS[n.name]){ const [x, t] = CONSTS[n.name]; return lit(String(x), t, x); }
        if (/^B[01]{1,8}$/.test(n.name)){ const x = parseInt(n.name.slice(1), 2); return lit(String(x), 'int', x); }
        if (LIBOBJ[n.name]){ if (n.name !== 'Serial') libsUsed.add(n.name); return {c: '$.' + n.name, t: 'obj:' + n.name}; }
        if (funcs.has(n.name)){ const l = funcs.get(n.name); return {c: l[0].js, t: 'fn', fn: l[0], fns: l}; }
        if (curCls()){ const m = methods(curCls(), n.name), s = m && m.m.find(x => x.isStatic); if (s) return {c: s.js, t: 'fn', fn: s, fns: [s]}; if (m) err(`invalid use of non-static member function '${curCls().short}::${n.name}()'`, n.line); }
        if (REGS[n.name]) return {c: `$.port('${n.name}')`, t: REGS[n.name]};
        err(`'${n.name}' was not declared in this scope`, n.line);
      }
      case 'bin': return binary(n.op, expr(n.a), expr(n.b), n.line, n.a, n.b);
      case 'un': {
        if (n.op === '&'){
          if (n.a.k === 'scope' && S.has(n.a.cls) && !stat(S.get(n.a.cls), n.a.name)){ const m = methods(S.get(n.a.cls), n.a.name); if (m && m.m.some(x => !x.isStatic)) return mfOf(n, m); return expr(n.a); }
          if (n.a.k === 'id' && !lookup(n.a.name, n.line)) { const e = expr(n.a); if (e.t === 'fn' || isObj(e.t)) return e.t === 'fn' ? e : {c: e.c, t: {ptr: e.t}}; }
          const L = lvalue(n.a, false);
          if (isArr(L.t)) return {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t};
          return {c: L.addr(), t: ptrTo(L.t)};
        }
        if (n.op === '*'){
          const e = decay(expr(n.a)); if (isFp(e.t)) return e;
          if (isSt(e.t)){ const r = opCall('*', {n: n.a, e}, null, n.line); if (r) return r; err(`no match for 'operator*' (operand type is '${tname(e.t)}')`, n.line); }
          if (!isPtr(e.t) && e.t !== 'cstr') err(`invalid type argument of unary '*' (have '${tname(e.t)}')`, n.line);
          const L = derefL(e, '0', n.line); return {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t};
        }
        const a = expr(n.a);
        if (isSt(a.t)){ const r = opCall(n.op, {n: n.a, e: a}, null, n.line); if (r) return r; }
        if (n.op === '!') return {c: `(!${cond(a)})`, t: 'bool', b: true, cv: a.cv !== undefined ? +!a.cv : undefined};
        if (!isNum(a.t)) err(`wrong type argument to unary ${n.op === '-' ? 'minus' : n.op}`, n.line);
        const T = promote(a.t);
        if (n.op === '+') return {c: conv(a, T, n.line), t: T, cv: a.cv};
        if (n.op === '-'){ if (a.cv !== undefined){ const x = T === 'float' ? -a.cv : Number(Function('return ' + wrap(T, String(-a.cv)))()); return lit(String(x), T, x); } return {c: T === 'float' ? `(-${conv(a, T, n.line)})` : P(wrap(T, `-${conv(a, T, n.line)}`)), t: T}; }
        if (n.op === '~'){ if (T === 'float') err("wrong type argument to bit-complement", n.line); return fold({c: P(wrap(T, `~${conv(a, T, n.line)}`)), t: T}, a, {cv: 0}); }
        break;
      }
      case 'pre': return incdec(n, false);
      case 'post': return incdec(n, true);
      case 'asg': return assignOp(n);
      case 'cond': {
        const c = expr(n.c), a = decay(expr(n.a)), b = decay(expr(n.b)), q = (x, y, t) => ({c: `(${cond(c)}?${x}:${y})`, t});
        if (isNum(a.t) && isNum(b.t) && !(isNull(a) && isNull(b))){ const T = same(a.t, b.t) ? a.t : common(a.t, b.t); return q(conv(a, T, n.line), conv(b, T, n.line), T); }
        if (isNum(a.t) && isNum(b.t)) return q(val(a), val(b), 'int');
        if (a.t === 'String' || b.t === 'String') return q(strOf(a, n.line), strOf(b, n.line), 'String');
        if (isTextT(a.t) && isTextT(b.t)) return q(a.c, b.c, 'cstr');
        if (same(a.t, b.t)) return Object.assign(q(a.c, b.c, a.t), {tmp: a.tmp && b.tmp});
        if (a.t === 'void' || b.t === 'void') return q(a.c, b.c, 'void');
        for (const [x, y] of [[a, b], [b, a]]) if (score(x.t, y) !== null) return x === a ? q(a.c, conv(b, a.t, n.line), a.t) : q(conv(a, b.t, n.line), b.c, b.t);
        err(`operands to ?: have different types '${tname(a.t)}' and '${tname(b.t)}'`, n.line);
      }
      case 'comma': { const es = n.list.map(expr); return {c: `(${es.map(e => e.c).join(',')})`, t: es[es.length - 1].t, b: es[es.length - 1].b}; }
      case 'cast': return cast(n.ty, expr(n.a), n.line, n.a);
      case 'ctor': {
        if (isObj(n.ty)){ const cls = n.ty.slice(4); libsUsed.add(cls); return {c: `$.lib.${cls}([${n.args.map(libArg).join(',')}])`, t: n.ty}; }
        return construct(rec(n.ty), n.brace ? null : itemsOf(n.args), n.line, n.brace ? {k: 'list', items: n.args} : null);
      }
      case 'new': return newExpr(n);
      case 'delete': {
        const e = expr(n.a), t = e.t;
        if (!isPtr(t) && t !== 'cstr') err(`type '${tname(t)}' argument given to 'delete', expected pointer`, n.line);
        if (!isPtr(t) || !isSt(t.ptr) || !hasDtor(rec(t.ptr))) return {c: `(${e.c},undefined)`, t: 'void'};
        const st = rec(t.ptr), v = newTmp(), d = st.d0;
        if (n.many) return {c: gy(`$.dall(${e.c},${d.js})`), t: 'void'};
        const c = virtDtor(st) ? `${v}.$d(${v})` : `${d.js}(${v})`;
        return {c: `((${v}=${e.c})!==null?${d.gen ? gy(c) : c}:0)`, t: 'void'};
      }
      case 'lambda': return lambda(n);
      case 'sizeof': {
        if (n.ty){ let T = n.ty; if (n.dims && n.dims.length) T = {arr: T, dims: n.dims.map(constVal)}; const v = sizeOfT(T); return lit(String(v), 'uint', v); }
        if (n.a.k === 'id' && !lookup(n.a.name, n.line)) err(`'${n.a.name}' was not declared in this scope`, n.line);
        const a = expr(n.a); const v = n.a.k === 'str' ? n.a.v.length + 1 : sizeOfT(a.t); return lit(String(v), 'uint', v);
      }
      case 'idx': {
        const a = expr(n.a), i = expr(n.i);
        if (isSt(a.t)){ const r = opCall('[]', {n: n.a, e: a}, {n: n.i, e: i}, n.line); if (r) return r; err(`no match for 'operator[]' (operand types are '${tname(a.t)}' and '${tname(i.t)}')`, n.line); }
        if (!isNum(i.t)) err('array subscript is not an integer', n.line);
        if (isArr(a.t)) return {c: `${a.c}[${val(i)}]`, t: a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr};
        if (a.t === 'cstr' || a.t === 'String') return {c: `$.ci(${a.c},${val(i)})`, t: 'char'};
        if (isPtr(a.t)){ const L = derefL(a, val(i), n.line); return {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t}; }
        err(`invalid types '${tname(a.t)}[${tname(i.t)}]' for array subscript`, n.line);
      }
      case 'mem': {
        const b = baseObj(n);
        if (isSt(b.t)){
          const st = rec(b.t), r = field(st, n.name);
          if (r){ access(r.st, r.f.acc, `${tname(r.f.ty)} ${r.st.short}::${n.name}`, n.line); return fromVar(fieldVar(simple(b.c) ? b.c : P(b.c), r.f, r.st)); }
          const s = stat(st, n.name); if (s) return fromVar(s);
          if (enums.has(n.name)) return lit(String(enums.get(n.name)), 'int', enums.get(n.name));
          if (methods(st, n.name)) err(`invalid use of member function '${st.short}::${n.name}()' (did you forget the '()' ?)`, n.line);
          err(`'${tname(b.t)}' has no member named '${n.name}'`, n.line);
        }
        err(`'${tname(b.t)}' has no member named '${n.name}' (call it with ())`, n.line);
      }
      case 'scope': {
        const v = scopeVar(n); if (v) return fromVar(v);
        if (S.has(n.cls)){ const m = methods(S.get(n.cls), n.name), s = m && m.m.find(x => x.isStatic); if (s) return {c: s.js, t: 'fn', fn: s, fns: [s]}; }
        if (n.ns || n.cls === 'std' || enums.has(n.name) || CONSTS[n.name]) return expr({k: 'id', name: n.name, line: n.line});
        err(S.has(n.cls) ? `'${n.name}' is not a member of '${n.cls}'` : `'${n.cls}' has not been declared`, n.line);
      }
      case 'call': return call(n);
      case 'pmem': err('a pointer to a member function must be called: (object.*pointer)(…)', n.line);
      case 'list': err('a brace list is only allowed in an initializer', n.line);
    }
    err('expression not understood', n.line);
  }
  function cast(T, a, line){
    if (T === 'String') return {c: conv(a, 'String', line), t: 'String'};
    if (T === 'void') return {c: a.c, t: 'void'};
    if (isSt(T)) return construct(rec(T), [{e: a}], line);
    if (isFp(T)) return {c: a.t === 'fn' || isFp(a.t) ? a.c : conv(a, T, line), t: T};
    if (T === 'cstr' || isPtr(T)){
      if (isNull(a)) return {c: 'null', t: T};
      if (isNum(a.t)) err('an address written as a number has no meaning in the simulator', line);
      const d = decay(a);
      if (T === 'cstr'){ if (d.t === 'cstr') return {c: d.c, t: T}; if (isPtr(d.t)) return {c: `$.pcast(${d.c},'char')`, t: T}; err(`invalid cast to 'char*'`, line); }
      if (same(d.t, T)) return {c: d.c, t: T};
      if (!isPtr(d.t) && d.t !== 'cstr') err(`invalid cast from type '${tname(a.t)}' to type '${tname(T)}'`, line);
      if (T.ptr === 'void') return {c: conv(d, T, line), t: T};
      if (isSt(T.ptr)) return {c: isPtr(d.t) && isSt(d.t.ptr) ? d.c : `$.pcs(${d.c},${KN(rec(T.ptr))},${sizeOfT(T.ptr)})`, t: T};
      if (isObj(T.ptr)) return {c: d.c, t: T};
      return {c: `$.pcast(${d.c},'${elemKind(T.ptr)}')`, t: T};
    }
    if (isObj(T)) return {c: conv(a, T, line), t: T};
    if (!isNum(T)) err(`invalid cast to '${tname(T)}'`, line);
    if (isPtr(a.t) || isArr(a.t) || a.t === 'cstr') return {c: conv({c: `$.pid(${decay(a).c})`, t: 'uint'}, T, line), t: T};
    if (!isNum(a.t) && !isSt(a.t)) err(`invalid cast from type '${tname(a.t)}' to type '${tname(T)}'`, line);
    const c = conv(a, T, line); return {c, t: T, cv: a.cv !== undefined && isInt(T) ? Number(Function('return ' + c)()) : a.cv};
  }
  function newExpr(n){
    const T = n.ty, line = n.line;
    if (n.len){
      const k = expr(n.len); if (!isInt(k.t)) err('the size in new[] must be an integer', line);
      const el = isRefT(T) && needsCtor(T) ? `()=>${mkClosure(T, line)}` : isSt(T) ? `()=>new ${KN(rec(T))}()` : 'null';
      const data = n.init ? `[${n.init.items.map(x => x.k === 'list' && isSt(T) ? construct(rec(T), null, line, x).c : conv(expr(x), T, line)).join(',')}]` : 'null';
      return decay({c: `$.arr('${elemKind(T)}',[$.heap(${val(k)},${sizeOfT(T)})],${data},${el})`, t: {arr: T, dims: [0]}});
    }
    if (isSt(T)) return {c: construct(rec(T), itemsOf(n.args), line).c, t: {ptr: T}};
    if (isObj(T)){ libsUsed.add(T.slice(4)); return {c: `$.lib.${T.slice(4)}([${n.args.map(libArg).join(',')}])`, t: {ptr: T}}; }
    const v = n.args.length ? T === 'String' ? stringCtor(n.args, line) : conv(expr(n.args[0]), T, line) : rawOf(T);
    return decay({c: `$.arr('${elemKind(T)}',[1],[${v}],null)`, t: {arr: T, dims: [1]}});
  }
  function lambda(n){
    const f = n.f; if (!f.done){ f.done = true; finishFn(f, null); f.auto = f.spec.ty === 'auto'; }
    if (f.auto) f.ret = 'auto';
    const outer = F, F2 = {fn: f, cls: outer ? outer.cls : null, meth: outer ? outer.meth : null, scopes: outer ? outer.scopes.slice() : [], outer: outer ? outer.scopes.length : 0, byVal: n.byVal ? new Set() : null, temps: new Set(), ctl: [], loop: 0, sw: 0, n: outer ? outer.n : 0, dt: []};
    F = F2; const code = fnCode(f, ''); F = outer; if (outer) outer.n = F2.n;
    if (f.ret === 'auto') f.ret = 'void';
    const cap = F2.byVal ? [...F2.byVal].filter(x => x !== 'T') : [];
    return {c: cap.length ? `((${cap.join(',')})=>${code})(${cap.join(',')})` : P(code), t: fpOf(f)};
  }

  /* ---------- calls ---------- */
  const itemsOf = args => args.map(a => a.k === 'list' ? {n: a, list: true} : {n: a, e: expr(a)});
  function scoreItem(p, it){
    if (it.list) return isSt(p.ty) ? 1 : isArr(p.ty) ? null : it.n.items.length <= 1 ? 2 : null;
    return score(p.ty, it.e, p, it.n);
  }
  function pick(list, items, name, line, ctor){
    const fits = list.filter(f => items.length <= f.params.length && items.length >= f.params.filter(x => !x.d.init).length);
    const none = () => err(`no matching function for call to '${name}(${items.map(x => x.e ? tname(x.e.t) : '{…}').join(', ')})'`, line);
    if (!fits.length){ if (ctor || list.length > 1) none(); err(`${items.length < list[0].params.length ? 'too few' : 'too many'} arguments to function '${name}'`, line); }
    if (fits.length === 1 && !ctor) return fits[0];
    let best = null, bs = Infinity;
    for (const f of fits){ let s = 0; for (let i = 0; i < items.length; i++){ const k = scoreItem(f.params[i], items[i]); if (k === null){ s = Infinity; break; } s += k + (f.params[i].isConst && f.params[i].ref ? .1 : 0); } if (s < bs){ bs = s; best = f; } }
    if (!best){ if (fits.length === 1) return fits[0]; none(); }
    return best;
  }
  const byConst = (l, ro) => ro ? (l.some(m => m.isConst || m.isStatic) ? l.filter(m => m.isConst || m.isStatic) : l) : l.slice().sort((a, b) => !!a.isConst - !!b.isConst);
  // the call itself; self is the object for a method
  function invoke(fn, items, line, self, plain){
    if (fn.deleted) err(`use of deleted function '${fn.name}'`, line);
    const a = items.map((it, i) => {
      const p = fn.params[i];
      if (p.box){ if (!it.n) err(`cannot bind a temporary to '${tname(p.ty)}&'`, line); if (!same(p.ty, it.e.t)) err(`cannot bind non-const lvalue reference of type '${tname(p.ty)}&' to a value of type '${tname(it.e.t)}'`, line); return refOf(it.n); }
      if (it.list){ if (isSt(p.ty)) return construct(rec(p.ty), null, line, it.n).c; return it.n.items.length ? conv(expr(it.n.items[0]), p.ty, line) : rawOf(p.ty); }
      if (p.ref && isSt(p.ty) && isSt(it.e.t) && isBase(rec(p.ty), rec(it.e.t))) return it.e.c;
      return conv(it.e, p.ty, line, `argument ${i + 1} of '${fn.name}'`);
    });
    let c;
    if (fn.cls && !fn.isStatic){
      if (fn.slot && !plain){ const [t, s] = once(self); c = `${s}.${fn.slot}(${[t, ...a].join(',')})`; }
      else c = `${fn.js}(${[self, ...a].join(',')})`;
    } else c = `${fn.js}(${a.join(',')})`;
    if (fn.gen) c = gy(c);
    if (fn.refv) return {c: `${c}.v`, ref: c, t: fn.ret};
    return {c, t: fn.ctor ? 'struct:' + fn.cls.name : fn.ret, tmp: isSt(fn.ret) && !fn.retRef};
  }
  // a call by name: normal functions first, then templates. quiet: null when nothing fits
  function callNamed(name, items, line, targs, quiet){
    const list = targs ? [] : funcs.get(name) || [], fit = f => items.length <= f.params.length && items.length >= f.params.filter(x => !x.d.init).length && items.every((it, i) => scoreItem(f.params[i], it) !== null);
    const T = prog.tmplF.get(name);
    const good = list.filter(fit);
    if (T && !good.some(f => items.every((it, i) => scoreItem(f.params[i], it) === 0))){
      let why = null;
      for (let k = 0; k < T.length; k++){ const r = instantiate(name, k, items, targs); if (r.fn && fit(r.fn)) return invoke(r.fn, items, line, null); why = r.why || why; }
      if (!good.length && !list.length){ if (quiet) return null; err(`no matching function for call to '${name}(${items.map(x => x.e ? tname(x.e.t) : '{…}').join(', ')})'${why ? ': ' + why : ''}`, line); }
    }
    if (quiet && !good.length) return null;
    return invoke(pick(good.length ? good : list, items, name, line), items, line, null);
  }
  const instFns = new Map();
  function instantiate(name, k, items, targs){
    const T = prog.tmplF.get(name)[k];
    if (!T.shape){ const keep = prog.structs.length, ks = new Set(info.structs.keys()); T.shape = prog.instF(name, k, T.params.map(x => x.type ? prog.instF.type({tp: x.name}) : [{t: 'id', v: x.name}]), name); T.inst = new Map([...info.inst].filter(([q]) => !ks.has(q))); prog.structs.length = keep; for (const q of [...info.structs.keys()]) if (!ks.has(q)){ info.structs.delete(q); info.inst.delete(q); } }
    const got = new Map(); let why = null;
    if (targs) targs.forEach((a, i) => { if (a.key !== 'void') got.set(T.params[i].name, a.ty !== undefined ? {ty: a.ty} : {toks: a.toks, key: a.key}); });
    const given = new Set(got.keys());
    const set = (q, ty) => { const o = got.get(q); if (o && o.ty !== undefined && !same(o.ty, ty)){ if (!given.has(q)) why = `deduced conflicting types for parameter '${q}' ('${tname(o.ty)}' and '${tname(ty)}')`; return; } if (!o) got.set(q, {ty}); };
    const unify = (p, a) => {
      if (!p || typeof p !== 'object' && !isSt(p)) return;
      if (p.tp) return set(p.tp, a);
      if (isSt(p)){ const x = T.inst.get(p.slice(7)); if (!x || !isSt(a)) return; for (const s of up(rec(a))){ const y = info.inst.get(s.name); if (y && y.name === x.name){ x.A.forEach((q, i) => { if (q.ty !== undefined) unify(q.ty, y.A[i].ty); else if (T.params.some(z => z.name === q.key)) got.set(q.key, {toks: y.A[i].toks, key: y.A[i].key}); }); return; } } return; }
      if (p.ptr !== undefined) return isPtr(a) ? unify(p.ptr, a.ptr) : a === 'cstr' ? unify(p.ptr, 'char') : undefined;
      if (p.fp && isFp(a)){ unify(p.fp.ret, a.fp.ret); p.fp.params.forEach((x, i) => unify(x, a.fp.params[i])); }
    };
    T.shape.params.forEach((p, i) => {
      const it = items[i]; if (!it || !it.e) return; const e = it.e;
      if (p.d.fp) return unify({fp: p.d.fp}, decay(e).t);
      if (p.d.dims.length && p.d.ref){ if (!isArr(e.t)) return; unify(ptrTo(p.spec.ty, p.d.ptr), e.t.arr); p.d.dims.forEach((x, j) => { if (x && x.k === 'id' && T.params.some(z => z.name === x.name)) got.set(x.name, {toks: prog.instF.num(e.t.dims[j]), key: String(e.t.dims[j])}); }); return; }
      let q = ptrTo(p.spec.ty, p.d.ptr + (p.d.dims.length ? 1 : 0));
      unify(q, p.d.ref && !(isArr(e.t)) && e.t !== 'fn' ? e.t : decay(e).t);
    });
    if (why) return {why};
    for (const x of T.params) if (!got.has(x.name)){ if (x.def) got.set(x.name, {toks: x.def, key: x.def.map(z => z.v).join('')}); else return {why: `template argument deduction failed: couldn't deduce template parameter '${x.name}'`}; }
    const key = `${name}|${k}|` + T.params.map(x => { const g = got.get(x.name); return g.ty !== undefined ? tname(g.ty) : g.key; }).join(',');
    if (!instFns.has(key)){
      const f = prog.instF(name, k, T.params.map(x => { const g = got.get(x.name); return g.ty !== undefined ? prog.instF.type(g.ty) : g.toks; }), name);
      sync(); f.js = `f_${mg(name)}$T${instFns.size}`; instFns.set(key, f); finishFn(f, null); fns.push(f); dirty = true;
    }
    return {fn: instFns.get(key)};
  }
  function argsFor(kinds, args, line, name){
    return args.map((a, i) => {
      const k = kinds[i] || 'x';
      if (k === 'p'){ const e = expr(a); if (isNull(e)) return 'null'; const d = decay(e); if (!isPtr(d.t) && d.t !== 'cstr') err(`argument ${i + 1} of '${name}' must be a pointer`, line); return d.t === 'cstr' ? `$.tp(${d.c})` : d.c; }
      const e = expr(a);
      if (k === 'n'){ const c = isSt(e.t) ? {c: conv(e, 'float', line), t: 'float'} : e; if (!isNum(c.t)) err(`cannot convert '${tname(e.t)}' to a number in argument ${i + 1} of '${name}'`, line); return val(c); }
      if (k === 's'){ if (!isTextT(e.t)) err(`argument ${i + 1} of '${name}' must be text`, line); return e.c; }
      if (k === 'd'){ if (!(isTextT(e.t) && e.t !== 'String') || e.str) err(`argument ${i + 1} of '${name}' must be a char array`, line); return e.c; }
      return e.b ? val(e) : e.c;
    });
  }
  function libCall(recv, name, args, line){
    const cls = recv.t.slice(4), L = LIBS[cls], m = L.m[name];
    if (!m) err(`'class ${cls}' has no member named '${name}'`, line);
    let a;
    if (cls === 'EEPROM' && (name === 'get' || name === 'put')){
      if (args.length !== 2) err(`EEPROM.${name}() needs 2 arguments`, line);
      const addr = val(expr(args[0])), noStr = t => { if (t === 'String' || isArr(t) && t.arr === 'String' || isSt(t) && rec(t).F.some(f => noStr(f.ty))) err('a String keeps its text in RAM, so EEPROM cannot store it: use a char array', line); return false; };
      if (name === 'get'){ const V = lvalue(args[1], true); noStr(V.t); if (isNum(V.t)) return {c: P(V.set(`$.EEPROM.getT(${addr},'${V.t}')`)), t: V.t}; return {c: `$.EEPROM.getL(${addr},${layCode(V.t, line)},${V.pre ? `(${V.pre}${V.get})` : V.get})`, t: V.t}; }
      const e = expr(args[1]); noStr(e.t); if (isNum(e.t)) return {c: `$.EEPROM.putT(${addr},'${e.t}',${val(e)})`, t: 'void'};
      return {c: `$.EEPROM.putL(${addr},${layCode(e.t, line)},${e.c})`, t: 'void'};
    }
    if (PRINTM[name] && L.m.print){
      if (args.length === 0) a = [];
      else { let e = expr(args[0]); if (isSt(e.t)) e = convOp(e, t => t === 'String') || convOp(e, t => t === 'cstr') || convOp(e, isNum) || e; a = [e.b ? val(e) : e.c, `'${name === 'write' && isNum(e.t) ? 'w' : tagOf(e, line)}'`].concat(args.slice(1).map(x => val(expr(x)))); }
    } else a = args.map(libArg);
    const c = `${recv.c}.${name}(${a.join(',')})`;
    return {c: m[1] ? gy(c) : c, t: m[0]};
  }
  function call(n){
    const f = n.f, line = n.line;
    // methods: obj.m(...), p->m(...)
    if (f.k === 'mem'){
      const recv = baseObj(f), name = f.name;
      if (isTextT(recv.t) && !isPtr(recv.t)) return stringMethod(f.arrow ? Object.assign({}, f, {a: {k: 'un', op: '*', a: f.a, line}}) : f, recv, name, n.args, line);
      if (isObj(recv.t)) return libCall(recv, name, n.args, line);
      if (isSt(recv.t)){
        const st = f.q ? S.get(f.q) || err(`'${f.q}' has not been declared`, line) : rec(recv.t);
        if (name === st.short && f.name !== f.q && !methods(st, name)){ return {c: hasDtor(st) ? dtorCall(st, recv.c) : recv.c, t: 'void'}; }
        const r = methods(st, name);
        if (r){
          const ro = f.a.k === 'id' && !f.arrow && (v => !!v && v.isConst && isSt(v.ty))(lookup(f.a.name, line)), items = itemsOf(n.args), fn = pick(byConst(r.m, ro), items, `${st.short}::${name}`, line);
          access(r.st, fn.acc, `${tname(fn.ret)} ${r.st.short}::${name}(…)`, line);
          if (ro && !fn.isConst && !fn.isStatic) err(`passing 'const ${st.short}' as 'this' argument discards qualifiers: make ${name}() const`, line);
          return invoke(fn, items, line, recv.c, !!f.q);
        }
        if (!field(st, name)) err(`'${tname(recv.t)}' has no member named '${name}'`, line);
      } else err(`request for member '${name}' in something not a class (${tname(recv.t)})`, line);
    }
    if (f.k === 'scope'){
      const L = LIBS[f.cls]; if (L && L.st && L.st[f.name]) return {c: `$.lib.${f.cls}.${f.name}(${n.args.map(x => val(expr(x))).join(',')})`, t: L.st[f.name]};
      const st = S.get(f.cls);
      if (st){
        const r = methods(st, f.name); if (!r && !stat(st, f.name)) err(`'${f.name}' is not a member of '${f.cls}'`, line);
        if (r){ const items = itemsOf(n.args), fn = pick(r.m, items, `${f.cls}::${f.name}`, line); access(r.st, fn.acc, `${f.cls}::${f.name}(…)`, line); if (!fn.isStatic && !(F && F.cls && isBase(st, F.cls))) err(`cannot call member function '${f.cls}::${f.name}()' without object`, line); return invoke(fn, items, line, 'T', true); }
      } else if (f.ns || f.cls === 'std') return call({k: 'call', f: {k: 'id', name: f.name, line}, args: n.args, line, global: f.cls === ''});
      else err(`'${f.cls}::${f.name}' has not been declared`, line);
    }
    if (f.k === 'id' && !(lookup(f.name, line))){
      const name = f.name;
      if (name === 'String') return {c: n.args.length ? stringCtor(n.args, line) : '""', t: 'String'};
      const r = !n.global && curCls() && methods(curCls(), name);
      if (r){
        const items = itemsOf(n.args), fn = pick(byConst(r.m, F && F.meth && F.meth.isConst), items, name, line);
        if (r.st !== curCls()) access(r.st, fn.acc, `${r.st.short}::${name}(…)`, line);
        if (!fn.isStatic && F && F.meth && F.meth.isStatic) err(`cannot call member function '${curCls().short}::${name}()' without object`, line);
        if (F && F.meth && F.meth.isConst && !fn.isConst && !fn.isStatic) err(`passing 'const ${curCls().short}' as 'this' argument discards qualifiers: make ${name}() const`, line);
        return invoke(fn, items, line, 'T');
      }
      if (funcs.has(name) || prog.tmplF.has(name)) return callNamed(name, itemsOf(n.args), line, f.targs);
      if (SPECIAL.has(name)) return special(name, n.args, line);
      const b = FN[name];
      if (!b) err(`'${name}' was not declared in this scope`, line);
      if (n.args.length > b.a.length && !/^(random|tone|pulseIn|pulseInLong)$/.test(name)) err(`too many arguments to function '${name}'`, line);
      const minA = {random: 1, tone: 2, pulseIn: 2, pulseInLong: 2, map: 5, yield: 0, interrupts: 0, noInterrupts: 0, millis: 0, micros: 0, strtok: 2, strtod: 1}[name];
      if (n.args.length < (minA !== undefined ? minA : b.a.length)) err(`too few arguments to function '${name}'`, line);
      if (b.r === '='){ const a0 = n.args[0]; if (name === 'makeKeymap'){ return a0.k === 'un' && a0.op === '&' ? expr(a0.a) : expr(a0); } const e = decay(expr(a0)); if (isPtr(e.t) || e.t === 'cstr'){ const L = derefL(e, '0', line); return {c: L.pre ? `(${L.pre}${L.get})` : L.get, t: L.t}; } return e; }
      if (name === 'F' || name === 'PSTR'){ const e = expr(n.args[0]); if (e.t !== 'cstr') err('F() needs a text in quotes', line); return e; }
      const nul = name === 'strtok' && isNull(expr(n.args[0]));
      const a = nul ? ['null', ...argsFor('s', n.args.slice(1), line, name)] : argsFor(b.a, n.args, line, name);
      const c = `$.${name}(${a.join(',')})`;
      return {c: b.y ? gy(c) : c, t: b.r};
    }
    if (f.k === 'pmem'){ // (obj.*p)(…) and (ptr->*p)(…)
      const o = f.arrow ? decay(expr(f.a)) : expr(f.a), q = expr(f.p); if (!isMf(q.t)) err(`'${tname(q.t)}' cannot be used as a pointer to a member function`, line);
      const T = f.arrow ? isPtr(o.t) && o.t.ptr : o.t; if (!isSt(T) || !isBase(S.get(q.t.mf.cls), rec(T))) err(`pointer to member of '${q.t.mf.cls}' used with '${tname(o.t)}'`, line);
      const ps = q.t.mf.params; if (ps.length !== n.args.length) err(`too ${n.args.length < ps.length ? 'few' : 'many'} arguments to function`, line);
      return {c: gy(`$.icall(${q.c},[${[o.c, ...n.args.map((x, i) => x.k === 'list' && isSt(ps[i]) ? construct(rec(ps[i]), null, line, x).c : conv(expr(x), ps[i], line, `argument ${i + 1}`))].join(',')}])`), t: q.t.mf.ret, tmp: isSt(q.t.mf.ret)};
    }
    // a function pointer, a lambda, or an object with operator()
    const e = decay(expr(f));
    if (isSt(e.t)){ const m = methods(rec(e.t), 'operator()'); if (!m) err(`no match for call to '(${tname(e.t)}) (…)'`, line); const items = itemsOf(n.args); return invoke(pick(m.m, items, 'operator()', line), items, line, e.c); }
    if (!isFp(e.t)) err(f.k === 'id' ? `'${f.name}' cannot be used as a function` : 'called object is not a function', line);
    const ps = e.t.fp.params; if (ps.length !== n.args.length) err(`too ${n.args.length < ps.length ? 'few' : 'many'} arguments to function`, line);
    const a = n.args.map((x, i) => x.k === 'list' && isSt(ps[i]) ? construct(rec(ps[i]), null, line, x).c : conv(expr(x), ps[i], line, `argument ${i + 1}`));
    return {c: gy(`$.icall(${e.c},[${a.join(',')}])`), t: e.t.fp.ret, tmp: isSt(e.t.fp.ret)};
  }
  const dtorCall = (st, o) => { const d = st.d0; if (!virtDtor(st)){ const c = `${d.js}(${o})`; return d.gen ? gy(c) : c; } const [t, s] = once(o); const c = `${s}.$d(${t})`; return d.gen ? gy(c) : c; };
  function special(name, args, line){
    const E = () => args.map(expr);
    if (name === 'min' || name === 'max'){ if (args.length !== 2) err(`${name}() needs 2 arguments`, line); const [a, b] = E(); if (!isNum(a.t) || !isNum(b.t)) err(`${name}() needs numbers`, line); const T = common(a.t, b.t); const A = conv(a, T, line), B = conv(b, T, line); return {c: `Math.${name}(${A},${B})`, t: T}; }
    if (name === 'abs'){ const [a] = E(); if (!a || !isNum(a.t)) err('abs() needs a number', line); const T = promote(a.t); return {c: T === 'float' ? `Math.abs(${val(a)})` : P(wrap(T, `Math.abs(${conv(a, T, line)})`)), t: T}; }
    if (name === 'sq'){ const [a] = E(); return binary('*', a, a, line); }
    if (name === 'constrain'){ if (args.length !== 3) err('constrain() needs 3 arguments', line); const [x, lo, hi] = E(); const T = common(common(x.t, lo.t), hi.t); return {c: `$.constrain(${conv(x, T, line)},${conv(lo, T, line)},${conv(hi, T, line)})`, t: T}; }
    if (name === 'bitSet' || name === 'bitClear' || name === 'bitWrite'){
      const L = lvalue(args[0], true), b = val(expr(args[1]));
      if (!isInt(L.t)) err(`${name}() needs an integer variable`, line);
      const v = name === 'bitSet' ? `${L.get}|(1<<${b})` : name === 'bitClear' ? `${L.get}&~(1<<${b})` : `(${cond(expr(args[2]))}?${L.get}|(1<<${b}):${L.get}&~(1<<${b}))`;
      return {c: P(L.set(wrap(L.t, v))), t: L.t};
    }
    if (name === 'attachInterrupt'){
      if (args.length !== 3) err('attachInterrupt() needs 3 arguments', line);
      const e = args[1].k === 'id' && !lookup(args[1].name, line) && !funcs.has(args[1].name) && !(curCls() && methods(curCls(), args[1].name)) ? err('the second argument of attachInterrupt() must be the name of a function', line) : decay(expr(args[1]));
      if (!isFp(e.t) || e.t.fp.params.length) err('the second argument of attachInterrupt() must be a function without parameters', line);
      return {c: `$.attachInterrupt(${val(expr(args[0]))},${e.c},${val(expr(args[2]))})`, t: 'void'};
    }
    if (/^s?n?printf/.test(name)){
      const sn = name.startsWith('sn'), dst = expr(args[0]); if (!(isTextT(dst.t) && dst.t !== 'String') || dst.str) err(`first argument of ${name}() must be a char array`, line);
      let k = 1, max = 'Infinity';
      if (sn){ max = val(expr(args[1])); k = 2; }
      const fmt = expr(args[k]); if (!isTextT(fmt.t)) err(`format of ${name}() must be text`, line);
      const rest = args.slice(k + 1).map(a => { const e = decay(expr(a)); if (e.t === 'String') warnings.push({line, msg: `${name}() cannot print a String object on a real board: use .c_str()`}); if (isSt(e.t)) err(`cannot pass an object of type '${tname(e.t)}' to ${name}()`, line); return `[${isPtr(e.t) && !isTextT(e.t) ? `$.pid(${e.c})` : e.b ? val(e) : e.c},'${isNum(e.t) ? (e.t === 'char' ? 'c' : e.t === 'float' ? 'f' : 'i') : 's'}']`; });
      return {c: `$.sprintf(${dst.c},${max},${fmt.c},[${rest.join(',')}])`, t: 'int'};
    }
    if (name === 'sscanf'){ const a = argsFor('ss', args.slice(0, 2), line, name); return {c: `$.sscanf(${a.join(',')},[${argsFor('ppppppppppp', args.slice(2), line, name).join(',')}])`, t: 'int'}; }
    if (name === 'malloc' || name === 'calloc'){ const a = E().map(val); return {c: `$.malloc(${a.length > 1 ? `${a[0]}*${a[1]}` : a[0]})`, t: {ptr: 'void'}}; }
    err(`'${name}' not supported`, line);
  }
  const SM = { // String methods: [return, arg kinds, mutates]
    length: ['uint', ''], charAt: ['char', 'n'], substring: ['String', 'nn'], indexOf: ['int', 'sn'], lastIndexOf: ['int', 'sn'], toInt: ['long', ''], toFloat: ['float', ''], toDouble: ['float', ''],
    equals: ['bool', 's'], equalsIgnoreCase: ['bool', 's'], startsWith: ['bool', 'sn'], endsWith: ['bool', 's'], compareTo: ['int', 's'], c_str: ['cstr', ''], isEmpty: ['bool', ''],
    toUpperCase: ['void', '', 1], toLowerCase: ['void', '', 1], trim: ['void', '', 1], replace: ['void', 'ss', 1], remove: ['void', 'nn', 1], setCharAt: ['void', 'nn', 1], concat: ['bool', 's', 1], reserve: ['bool', 'n'],
    toCharArray: ['void', 'dn'], getBytes: ['void', 'dn']
  };
  function stringMethod(f, recv, name, args, line){
    const m = SM[name]; if (!m) err(`'class String' has no member named '${name}'`, line);
    if (recv.t !== 'String' && !['length', 'c_str', 'charAt', 'indexOf'].includes(name)) err(`request for member '${name}' in '${tname(recv.t)}' (use String)`, line);
    const a = args.map((x, i) => { const k = m[1][i] || 'n', e = expr(x); if (k === 's') return isNum(e.t) && e.t !== 'char' ? `String(${val(e)})` : strOf(e, line); if (k === 'd'){ if (!isTextT(e.t) || e.t === 'String') err(`argument ${i + 1} of ${name}() must be a char array`, line); return e.c; } return val(e); });
    const R = recv.t === 'String' ? recv.c : `$.cs(${recv.c})`;
    if (m[2]){ const L = lvalue(f.a, true); return {c: `(${L.set(`$.Sm.${name}(${L.get}${a.length ? ',' + a.join(',') : ''})`)},${name === 'concat' ? '1' : 'undefined'})`, t: m[0]}; }
    return {c: `$.Sm.${name}(${R}${a.length ? ',' + a.join(',') : ''})`, t: m[0]};
  }

  /* ---------- statements ---------- */
  const budget = 'if(--$.b<0)yield 0;';
  const loopy = () => { if (!F.fn.gen){ F.fn.gen = true; dirty = true; } F.loop++; F.ctl.push({kind: 'loop', L: 'L_' + F.n++}); };
  const unloop = () => { F.loop--; const x = F.ctl.pop(); return x.used ? x.L + ':' : ''; };
  // a variable whose address is taken lives in a one-element array, so a pointer can reach it
  const boxed = new Set();
  const canBox = T => !isRefT(T) && !isArr(T);
  function bind(js, name, T, code, extra){
    const box = boxed.has(name) && canBox(T), v = Object.assign({ty: T, js: box ? js + '[0]' : js}, box ? {box: js} : null, extra);
    return {v, code: box ? `$.arr('${elemKind(T)}',[1],[${code}],null)` : code};
  }
  const isConstInit = I => !I || ['num', 'chr', 'str'].includes(I.k) || I.k === 'list' && I.items.every(isConstInit) || I.k === 'un' && I.op !== '&' && I.op !== '*' && isConstInit(I.a);
  function declare(spec, d, isGlobal, cls){
    const scope = isGlobal ? globals : F.scopes[F.scopes.length - 1], key = cls ? cls.name + '::' + d.name : d.name, line = d.line;
    if (cls){ const v = globals.get(key); if (!v) err(`'${d.name}' is not a static member of '${cls.short}'`, line); if (v.def) err(`redefinition of '${cls.short}::${d.name}'`, line); v.def = true; clsCtx = cls; const T = declType(spec, d); v.ty = T; ramBytes += sizeOfT(T); const c = `let ${v.box || v.js}=${v.box ? `$.arr('${elemKind(T)}',[1],[${initCode(T, d)}],null)` : initCode(T, d)};`; clsCtx = null; return c; }
    if (scope.has(d.name)) err(`${isGlobal ? 'redefinition' : 'redeclaration'} of '${d.name}'`, line);
    if (isGlobal && funcs.has(d.name)) err(`'${d.name}' redeclared as different kind of symbol`, line);
    const js = (isGlobal ? 'g_' : 'v_') + d.name + (isGlobal ? '' : '_' + (F.n++));
    let T;
    if (spec.ty === 'auto'){ if (!d.init) err(`declaration of 'auto ${d.name}' has no initializer`, line); const e = expr(d.init); T = d.ref ? e.t : decay(e).t; if (T === 'void') err(`'void ${d.name}' has incomplete type`, line); } else T = declType(spec, d);
    if (d.ref && !d.fp){ // int &r = x;
      if (!d.init) err(`'${d.name}' declared as reference but not initialized`, line);
      if (isRefT(T) || isArr(T)){ const e = expr(d.init); score(T, e) === null && err(`invalid initialization of reference of type '${tname(T)}&' from expression of type '${tname(e.t)}'`, line); scope.set(d.name, {ty: T, js, isConst: spec.isConst, alias: true}); return `let ${js}=${e.c};`; }
      if (!spec.isConst){ const e = expr(d.init); if (!same(e.t, T)) err(`cannot bind non-const lvalue reference of type '${tname(T)}&' to a value of type '${tname(e.t)}'`, line); scope.set(d.name, {ty: T, js: js + '.v', ref: js}); return `let ${js}=${refOf(d.init)};`; }
    }
    const ptrConst = isPtr(T) || T === 'cstr' || isArr(T);
    const extra = {isConst: spec.isConst && !ptrConst, pc: spec.isConst && ptrConst};
    if (extra.isConst && !d.init && !d.ctor && isNum(T)) err(`uninitialized const '${d.name}'`, line);
    if (spec.isConst && isInt(T) && d.init && d.init.k !== 'list'){ const e = expr(d.init); if (e.cv !== undefined) extra.cv = Number(Function('return ' + conv(e, T, line))()); }
    if (!isGlobal && spec.isStatic){
      const g = `s_${F.fn.js || 'fn'}_${mg(d.name)}_${F.n++}`;
      if (isConstInit(d.init) && !(d.ctor && d.ctor.length) && !needsCtor(T)){ const b = bind(g, d.name, T, initCode(T, d), extra); statics.push(`let ${g}=${b.code};`); scope.set(d.name, b.v); return ''; }
      const b = bind(g, d.name, T, initCode(T, d), extra); statics.push(`let ${g},${g}$i=0;`); scope.set(d.name, b.v); return `if(!${g}$i){${g}$i=1;${g}=${b.code};}`;
    }
    const b = bind(js, d.name, T, initCode(T, d), extra);
    scope.set(d.name, b.v);
    if (isGlobal) ramBytes += sizeOfT(T);
    else {
      const el = isArr(T) ? T.arr : T;
      if (isSt(el) && hasDtor(rec(el))){ b.v.moved = js + '$m'; F.dt.push([js, isArr(T) ? () => gy(`$.dall($.a0(${js}),${rec(el).d0.js})`) : () => dtorCall(rec(el), js)]); return `let ${js}=${b.code},${js}$m=0;`; }
    }
    return `let ${js}=${b.code};`;
  }
  // statements of a block; objects with a destructor are destroyed when the block is left, last one first
  function seq(list){
    if (list.some(x => x.k === 'label')) return labelled(list);
    let o = '';
    for (let i = 0; i < list.length; i++){
      const outer = F.dt; F.dt = []; o += stmt(list[i]) + '\n'; const ds = F.dt; F.dt = outer;
      if (ds.length) return `${o}try{${seq(list.slice(i + 1))}}finally{${fin(ds)}}`;
    }
    return o;
  }
  // A block with goto labels: a switch inside a loop, one case per label; goto sets the case and goes round again.
  // Its variables are declared before the loop, so that they keep their values when control jumps back.
  function labelled(list){
    if (!F.fn.gen){ F.fn.gen = true; dirty = true; }
    const id = F.n++, v = 'g_' + id, L = 'G_' + id, at = new Map(), decls = [], X = {kind: 'goto', L, v, at, decls, cur: 0, pos: 0, where: [0]}; let k = 0;
    for (const s of list) if (s.k === 'label'){ if (at.has(s.name)) err(`duplicate label '${s.name}'`, s.line); at.set(s.name, ++k); }
    F.ctl.push(X); let o = 'case 0:', pre = '';
    for (const s of list){
      X.pos++; if (s.k === 'label'){ X.cur++; X.where[X.cur] = X.pos; o += `case ${X.cur}:`; continue; }
      if (s.k !== 'decl'){ o += stmt(s) + '\n'; continue; }
      for (const d of s.ds){
        const outer = F.dt; F.dt = []; const c = declare(s.spec, d, false); if (F.dt.length) err(`'${d.name}' has a destructor: put it in an inner { } block, away from the label`, d.line); F.dt = outer;
        const m = /^let ([\w$]+)=/.exec(c); if (!m){ o += c; continue; }
        pre += `let ${m[1]};`; o += c.slice(4) + '\n'; if (d.init) decls.push({name: d.name, pos: X.pos});
      }
    }
    F.ctl.pop();
    for (const [a, b, s] of X.jumps || []){ const d = decls.find(q => q.pos > a && q.pos < X.where[b]); if (d) err(`jump to label '${s.name}' crosses initialization of '${d.name}'`, s.line); }
    return `${pre}let ${v}=0;${L}:for(;;){${budget}switch(${v}){${o}}break;}`;
  }
  const fin = ds => ds.reverse().map(([js, c]) => `if(!${js}$m)${c()};`).join('');
  function stmt(s){
    if (s.line) F.line = s.line;
    switch (s.k){
      case 'block': { F.scopes.push(new Map()); const c = seq(s.body); F.scopes.pop(); return `{${c}}`; }
      case 'empty': return ';';
      case 'expr': { const e = expr(s.e); if (e.tmp && isSt(e.t) && hasDtor(rec(e.t))) return dtorCall(rec(e.t), e.c) + ';'; return (/^\{|^function/.test(e.c) ? P(e.c) : e.c) + ';'; }
      case 'decl': return s.ds.map(d => declare(s.spec, d, false)).join('');
      case 'if': { const c = cond(expr(s.c)); return `if(${c}){${sub(s.a)}}${s.b ? `else{${sub(s.b)}}` : ''}`; }
      case 'while': { const c = cond(expr(s.c)); loopy(); const b = sub(s.body), lb = unloop(); return `${lb}while(${c}){${budget}${b}}`; }
      case 'do': { loopy(); const b = sub(s.body), lb = unloop(); return `${lb}do{${budget}${b}}while(${cond(expr(s.c))});`; }
      case 'for': {
        F.scopes.push(new Map());
        const outer = F.dt; F.dt = [];
        const init = s.init ? (s.init.k === 'decl' ? s.init.ds.map(d => declare(s.init.spec, d, false)).join('') : expr(s.init.e).c + ';') : '';
        const ds = F.dt; F.dt = outer;
        const c = s.c ? cond(expr(s.c)) : '';
        const st = s.step ? expr(s.step).c : '';
        loopy(); const b = sub(s.body), lb = unloop();
        F.scopes.pop();
        const loop = `${lb}for(;${c};${st}){${budget}${b}}`;
        return `{${init}${ds.length ? `try{${loop}}finally{${fin(ds)}}` : loop}}`;
      }
      case 'forin': return forIn(s);
      case 'switch': {
        let c = expr(s.c); if (isSt(c.t)) c = convOp(c, isInt) || c; if (!isInt(c.t)) err('switch quantity not an integer', s.line);
        F.sw++; F.ctl.push({kind: 'sw', L: 'S_' + F.n++});
        const seen = new Set();
        const cs = s.cases.map(k => {
          let head = 'default:';
          if (k.v){ const v = constVal(k.v); if (seen.has(v)) err(`duplicate case value`, k.v.line); seen.add(v); head = `case ${v}:`; }
          F.scopes.push(new Map()); const body = seq(k.body); F.scopes.pop();
          return head + body;
        }).join('');
        F.sw--; const sx = F.ctl.pop();
        return `${sx.used ? sx.L + ':' : ''}switch(${val(c)}){${cs}}`;
      }
      case 'break': case 'continue': {
        const go = s.k === 'continue'; if (!F.loop && (go || !F.sw)) err(go ? 'continue statement not within a loop' : 'break statement not within loop or switch', s.line);
        let i = F.ctl.length - 1, far = false; while (F.ctl[i].kind === 'goto' || go && F.ctl[i].kind === 'sw'){ if (F.ctl[i].kind === 'goto') far = true; i--; }
        if (!far) return s.k + ';'; F.ctl[i].used = true; return `${s.k} ${F.ctl[i].L};`;
      }
      case 'goto': {
        for (let i = F.ctl.length - 1; i >= 0; i--){ const X = F.ctl[i]; if (X.kind !== 'goto' || !X.at.has(s.name)) continue;
          const k = X.at.get(s.name); (X.jumps = X.jumps || []).push([X.pos, k, s]); return `{${X.v}=${k};continue ${X.L};}`; }
        err(`label '${s.name}' used but not defined in this block or one around it`, s.line);
      }
      case 'return': {
        const f = F.fn, R = f.ret, done = f.ctor ? 'return T;' : f.isDtor ? 'break _d;' : 'return;';
        if (!s.e){ if (R !== 'void' && R !== 'auto' && !f.ctor && !f.isDtor) err(`return-statement with no value, in function returning '${tname(R)}'`, s.line); return done; }
        if (s.e.k === 'list'){ if (!isSt(R)){ if (s.e.items.length > 1 || R === 'void') err('returning a brace list needs a struct return type', s.line); return `return ${s.e.items.length ? conv(expr(s.e.items[0]), R, s.line) : rawOf(R)};`; } return `return ${construct(rec(R), null, s.line, s.e).c};`; }
        if (f.refv) return `return ${refOf(s.e)};`;
        const e = expr(s.e);
        if (R === 'auto'){ const d = decay(e); f.ret = d.t; return d.t === 'void' ? `{${d.c};return;}` : `return ${isSt(d.t) ? conv(d, d.t, s.line) : d.b ? `(${d.c}?1:0)` : d.c};`; }
        if (R === 'void'){ if (e.t !== 'void') err("return-statement with a value, in function returning 'void'", s.line); return `{${e.c};${done}}`; }
        if (f.retRef && (isRefT(R) || isArr(R))){ if (score(R, e) === null) err(`cannot convert '${tname(e.t)}' to '${tname(R)}' in return`, s.line); return `return ${e.c};`; }
        if (isSt(R) && e.t === R && s.e.k === 'id'){ const v = lookup(s.e.name, s.line); if (v && v.moved) return `{${v.moved}=1;return ${e.c};}`; } // the local object itself is handed over
        return `return ${conv(e, R, s.line, 'return')};`;
      }
    }
    err('statement not understood', s.line);
  }
  const sub = s => { F.scopes.push(new Map()); const c = s.k === 'block' ? stmt(s) : seq([s]); F.scopes.pop(); return c; };
  function forIn(s){
    const line = s.line; let a = s.range.k === 'list' ? null : expr(s.range);
    if (!a){ const et = s.spec.ty === 'auto' ? decay(expr(s.range.items[0])).t : s.spec.ty; a = {c: arrInit({arr: et, dims: [s.range.items.length]}, s.range, line), t: {arr: et, dims: [s.range.items.length]}}; }
    const js = 'v_' + s.name + '_' + (F.n++), put = (et, cur, at) => {
      const T2 = s.spec.ty === 'auto' || s.ref ? et : s.spec.ty;
      if (s.ref){ F.scopes[F.scopes.length - 1].set(s.name, {ty: et, js: cur, at, isConst: s.spec.isConst}); return ''; }
      const b = bind(js, s.name, T2, conv({c: cur, t: et}, T2, line), {isConst: s.spec.isConst}); F.scopes[F.scopes.length - 1].set(s.name, b.v); return `let ${js}=${b.code};`;
    };
    if (isSt(a.t)){ // a class with begin() and end()
      const st = rec(a.t), B = methods(st, 'begin'), E = methods(st, 'end'); if (!B || !E) err(`range-based for needs an array, not '${tname(a.t)}'`, line);
      const o = newTmp(), p = newTmp(), q = newTmp(), b = invoke(B.m[0], [], line, o), e = invoke(E.m[0], [], line, o); if (!isPtr(b.t) && b.t !== 'cstr') err('begin() must return a pointer here', line);
      F.scopes.push(new Map()); const L = derefL({c: p, t: b.t}, '0', line), init = put(L.t, L.get, isRefT(L.t) ? null : [`${p}.a`, `${p}.i`]);
      loopy(); const body = sub(s.body), lb = unloop(); F.scopes.pop();
      return `${lb}for(${o}=${a.c},${p}=${b.c},${q}=${e.c};$.pcmp(${p},${q})!==0;${p}=${ptrAdd({c: p, t: b.t}, 1)}){${budget}${init}${body}}`;
    }
    if (!isArr(a.t)) err(`range-based for needs an array, not '${tname(a.t)}'`, line);
    const et = a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr, ta = newTmp(), ti = newTmp();
    F.scopes.push(new Map()); const init = put(et, `${ta}[${ti}]`, [ta, ti]);
    loopy(); const b = sub(s.body), lb = unloop(); F.scopes.pop();
    return `${lb}for(${ta}=${a.c},${ti}=0;${ti}<${ta}.length;${ti}++){${budget}${init}${b}}`;
  }

  /* ---------- functions ---------- */
  function finishFn(f, cls){
    clsCtx = cls; f.cls = cls || null; f.gen = f.gen || false;
    f.ret = ptrTo(f.spec.ty, f.retPtr || 0);
    f.refv = !!f.retRef && !f.spec.isConst && !isRefT(f.ret) && !isArr(f.ret);
    f.params = f.params.map(p => { p.d.isParam = true; const ty = declType(p.spec, p.d), isConst = !!p.spec.isConst; return {name: p.d.name, ty, ref: !!p.d.ref, isConst, box: !!p.d.ref && !isConst && !isRefT(ty) && !isArr(ty), d: p.d, spec: p.spec}; });
    clsCtx = null; return f;
  }
  const sameParams = (a, b) => a.params.length === b.params.length && a.params.every((p, i) => same(p.ty, b.params[i].ty) && p.ref === b.params[i].ref);
  // the text of a function; F is already set up
  function fnCode(f, jsName){
    const self = f.cls && !f.isStatic, pro = [], dts = [], sc = new Map(); F.scopes.push(sc);
    const ps = f.params.map(p => {
      const js = 'v_' + p.name + '_' + (F.n++), ptrC = isPtr(p.ty) || p.ty === 'cstr' || isArr(p.ty), x = {isConst: p.isConst && !ptrC, pc: p.isConst && ptrC};
      let arg = js;
      if (p.box) sc.set(p.name, {ty: p.ty, js: js + '.v', ref: js});
      else if (boxed.has(p.name) && canBox(p.ty)){ arg = 'p' + js; const b = bind(js, p.name, p.ty, arg, x); pro.push(`let ${js}=${b.code};`); sc.set(p.name, b.v); }
      else sc.set(p.name, Object.assign({ty: p.ty, js}, x));
      if (isSt(p.ty) && !p.ref && hasDtor(rec(p.ty))){ pro.push(`let ${js}$m=0;`); sc.get(p.name).moved = js + '$m'; dts.push([js, () => dtorCall(rec(p.ty), js)]); }
      return arg + (p.d.init ? '=' + (p.d.init.k === 'list' ? isSt(p.ty) ? construct(rec(p.ty), null, p.d.line, p.d.init).c : rawOf(p.ty) : conv(expr(p.d.init), p.ty, p.d.line)) : '');
    });
    if (f.ctor) pro.push(ctorInits(f));
    let body = seq(f.body.body);
    if (dts.length) body = `try{${body}}finally{${fin(dts)}}`;
    if (f.ctor) body += 'return T;';
    if (f.isDtor){
      const st = f.cls, after = [];
      for (const x of st.F.slice().reverse()){ const T = isArr(x.ty) ? x.ty.arr : x.ty; if (!x.ref && isSt(T) && hasDtor(rec(T))) after.push(isArr(x.ty) ? gy(`$.dall($.a0(T.m_${x.id}),${rec(T).d0.js})`) : dtorOf(rec(T), `T.m_${x.id}`)); }
      const VB = virtBases(st), V = b => VB.includes(b);
      for (const b of st.Bs.slice().reverse()) if (!V(b) && hasDtor(b)) after.push(dtorOf(b, 'T'));
      const vd = VB.filter(hasDtor).reverse(); if (vd.length) after.push(`if(T.constructor===${KN(st)}){${vd.map(b => dtorOf(b, 'T')).join(';')}}`);   // shared bases: only once, by the whole object
      body = `_d:{${body}}${after.join(';')};`;
    }
    F.scopes.pop();
    return `function${f.gen ? '*' : ''} ${jsName}(${(self ? ['T'] : []).concat(ps).join(',')}){${F.temps.size ? 'let ' + [...F.temps].join(',') + ';' : ''}${pro.join('')}${body}}`;
  }
  const dtorOf = (st, o) => { const c = `${st.d0.js}(${o})`; return st.d0.gen ? gy(c) : c; };
  function ctorInits(f){
    const st = f.cls, inits = new Map((f.inits || []).map(x => [x.name, x])), o = [];
    if (inits.has(st.short)){ const x = inits.get(st.short), items = itemsOf(x.args); return invoke(pick(st.ctors, items, `${st.short}::${st.short}`, x.line, true), items, x.line, 'T').c + ';'; }
    for (const [name, x] of inits) if (!st.F.some(q => q.name === name) && !up(st).slice(1).some(b => b.short === name || b.name === name)) err(`class '${st.short}' does not have any field named '${name}'`, x.line);
    const VB = virtBases(st), base = b => { const x = inits.get(b.short) || inits.get(b.name), items = x ? itemsOf(x.args) : [], l = x ? x.line : f.line; return b.ctors.length ? invoke(pick(b.ctors, items, `${b.short}::${b.short}`, l, true), items, l, 'T').c : invoke(b.n0, [], l, 'T').c; };
    const vi = VB.filter(hasInit); if (vi.length) o.push(`if(T.constructor===${KN(st)}){${vi.map(base).join(';')}}`);   // shared bases are built once, by the whole object
    for (const b of st.Bs) if (!VB.includes(b) && hasInit(b)) o.push(base(b));
    const cp = f.params.length === 1 && isCopy(f);
    for (const q of st.F){
      const x = inits.get(q.name), T = q.ty, line = x ? x.line : q.d.line, to = c => o.push(`T.m_${q.id}=${c}`);
      if (q.ref){ if (!x && !q.d.init) err(`uninitialized reference member '${st.short}::${q.name}'`, f.line); const a = x ? x.args[0] : q.d.init; to(q.ref === 'box' ? refOf(a) : expr(a).c); continue; }
      if (x){
        if (isArr(T)) to(arrInit(T, x.args.length === 1 && x.args[0].k === 'str' ? x.args[0] : {k: 'list', items: x.args, line}, line));
        else if (isSt(T)) to(x.brace ? construct(rec(T), null, line, {k: 'list', items: x.args}).c : construct(rec(T), itemsOf(x.args), line).c);
        else if (isObj(T)) to(initCode(T, {ctor: x.args, line}));
        else if (T === 'String') to(x.args.length ? stringCtor(x.args, line) : '""');
        else to(x.args.length ? conv(expr(x.args[0]), T, line) : rawOf(T));
      } else if (q.d.init || q.d.ctor) to(initCode(T, q.d));
      else if (needsCtor(T)) to(defaultOf(T, line));
    }
    return o.length ? o.join(';') + ';' : '';
  }
  function compileFn(f){
    F = {fn: f, cls: f.cls, meth: f.cls ? f : null, scopes: [], temps: new Set(), ctl: [], loop: 0, sw: 0, n: 0, dt: [], line: f.line};
    out.push(fnCode(f, f.js)); F = null;
  }

  /* ---------- classes ---------- */
  let nS = 0, nE = 0, nO = 0, nF = 0;
  function sync(){ // take in what the parser has added (a template used for the first time adds classes and functions)
    for (; nE < prog.enums.length; nE++){ let k = 0; for (const it of prog.enums[nE].items){ if (it.v) k = constVal(it.v); enums.set(it.n, k); k++; } }
    const fresh = [];
    for (; nS < prog.structs.length; nS++){ const st = prog.structs[nS]; if (st.alias){ S.set(st.name, S.get(st.alias)); continue; } if (S.has(st.name)) err(`redefinition of '${st.name}'`, st.line); S.set(st.name, st); fresh.push(st); }
    for (const st of fresh){
      st.Bs = st.bases.map(b => S.get(b.name) || err(`invalid use of incomplete type 'class ${b.name}'`, st.line)); st.F = []; st.M = st.methods;
      const parts = new Map(); (function walk(x, path){ x.Bs.forEach((b, i) => { const k = x.bases[i].virt ? 'v' + b.name : path + '/' + b.name; if (!parts.has(b)) parts.set(b, new Set()); parts.get(b).add(k); walk(b, k); }); })(st, st.name);
      for (const [b, k] of parts) if (k.size > 1) err(`'${st.short}' would hold '${b.short}' ${k.size} times: inherit it with "virtual public ${b.short}" to share one copy`, st.line);
    }
    for (const st of fresh){
      clsCtx = st;
      for (const {spec, d, acc} of st.statics){ if (spec.isConst && d.init) preConst.set(d.name, {spec, d}); }
      for (const {spec, d, acc} of st.fields){
        const ty = declType(spec, d), pc = isPtr(ty) || ty === 'cstr' || isArr(ty);
        if (st.F.some(x => x.name === d.name)) err(`redeclaration of '${tname(ty)} ${st.short}::${d.name}'`, d.line);
        if (isSt(ty) && !d.ref && (rec(ty) === st || !rec(ty))) err(`field '${d.name}' has incomplete type '${tname(ty)}'`, d.line);
        st.F.push({name: d.name, id: d.name, ty, d, acc, ref: d.ref ? (isRefT(ty) || isArr(ty) ? 'obj' : 'box') : null, isConst: spec.isConst && !pc, pc: spec.isConst && pc, mutable: spec.isMutable});
      }
      clsCtx = null;
      const used = new Set(); for (const b of up(st).reverse()) for (const f of b.F){ if (used.has(f.id)){ f.id = `${f.name}$${++uid}`; dirty = true; } used.add(f.id); }   // the same name in two classes of one object
    }
    for (; nO < prog.outdefs.length; nO++){ // bodies written outside the class
      const o = prog.outdefs[nO], st = S.get(o.cls); if (!st) err(`'${o.cls}' has not been declared`, o.line);
      if (!st.fin) { (st.outs = st.outs || []).push(o); } else attach(st, o);
    }
    for (const st of fresh){
      const all = [...st.M, ...st.ctors, ...(st.dtor ? [st.dtor] : [])]; all.forEach(f => finishFn(f, st)); st.fin = true;
      const n = mg(st.name);
      st.M.forEach((f, i) => { f.js = `m_${n}$${mg(f.name)}$${i}`; f.conv = f.name.startsWith('operator ') && !/^operator (new|delete)/.test(f.name); });
      st.M.forEach((f, i) => { if (st.M.slice(0, i).some(g => g.name === f.name && sameParams(f, g) && !!f.isConst === !!g.isConst)) err(`'${st.short}::${f.name}(…)' cannot be overloaded with itself`, f.line); });
      st.ctors.forEach((f, i) => { f.ctor = true; f.js = `N_${n}$${i}`; });
      st.n0 = finishFn({name: st.short, spec: {ty: 'void'}, params: [], body: {k: 'block', body: []}, line: st.line, ctor: true, js: `N_${n}$d`}, st);
      if (st.dtor){ st.dtor.isDtor = true; st.d0 = st.dtor; } else st.d0 = finishFn({name: '~' + st.short, spec: {ty: 'void'}, params: [], body: {k: 'block', body: []}, line: st.line, isDtor: true}, st);
      st.d0.js = `D_${n}`;
      for (const f of st.M) if (!f.isStatic){
        const sl = new Set(); for (const b of up(st).slice(1)) for (const g of b.M) if (g.slots && g.name === f.name && sameParams(g, f) && !!g.isConst === !!f.isConst) g.slots.forEach(x => sl.add(x));
        if (sl.size){ f.slots = [...sl]; f.slot = f.slots[0]; f.virtual = true; }
        if (!f.slot && f.override) err(`'${st.short}::${f.name}(…)' marked 'override', but does not override`, f.line);
        if (!f.slot && f.virtual) f.slots = [f.slot = `v${++uid}_${mg(f.name)}`];
      }
      (st.outs || []).forEach(o => attach(st, o));
      if (st.dtor && !st.ctors.length) st.ctors.length = 0;
      fns.push(...all);
      if (!st.ctors.length && hasInit(st)) fns.push(st.n0);
      if (!st.dtor && hasDtor(st)) fns.push(st.d0);
    }
    for (; nF < prog.funcs.length; nF++){
      const f = prog.funcs[nF], list = funcs.get(f.name) || []; finishFn(f, null);
      if (list.some(g => sameParams(g, f))) err(`redefinition of '${f.name}'`, f.line);
      f.js = 'f_' + mg(f.name) + (list.length ? '$' + list.length : ''); list.push(f); funcs.set(f.name, list); fns.push(f);
    }
  }
  function attach(st, o){
    finishFn(o, st);
    const list = o.kind === 'ctor' ? st.ctors : o.kind === 'dtor' ? (st.dtor ? [st.dtor] : []) : st.M.filter(m => m.name === o.name);
    const f = list.find(m => sameParams(m, o) && (o.kind !== 'method' || !!m.isConst === !!o.isConst)); if (!f) err(`no declaration matches '${st.short}::${o.name}(${o.params.map(p => tname(p.ty) + (p.ref ? '&' : '')).join(', ')})'`, o.line);
    if (f.body) err(`redefinition of '${st.short}::${o.name}(…)'`, o.line);
    f.body = o.body; f.inits = o.inits; f.line = o.line; f.params.forEach((p, i) => { p.name = o.params[i].name; if (!p.d.init) p.d.init = o.params[i].d.init; });
  }
  function classCode(st){
    const n = KN(st), B = st.Bs[0], all = up(st), own = B ? all.filter(x => !up(B).includes(x)) : all;   // the first base by extends, the parts of the others written in
    const o = [`class ${n}${B ? ` extends ${KN(B)}` : ''}{constructor(){${B ? 'super();' : ''}${own.slice().reverse().flatMap(x => x.F).map(f => `this.m_${f.id}=${f.ref ? 'null' : rawOf(f.ty)};`).join('')}}}`];
    const fin = finals(st), slots = [...fin].filter(([, m]) => m.body && (m.cls === st || own.length > 1)).map(([k, m]) => `${n}.prototype.${k}=${m.js};`); if (hasDtor(st)) slots.push(`${n}.prototype.$d=${st.d0.js};`);
    const lay = all.slice().reverse().flatMap(s => s.F.map(f => `['m_${f.id}',${f.ref ? `'ptr'` : layCode(f.ty)}]`));
    o.push(...slots, `${n}.prototype.$lay={s:[${lay.join(',')}]};`);
    o.push(`function C_${mg(st.name)}(d,s){${st.Bs.map(b => `C_${mg(b.name)}(d,s);`).join('')}${st.F.map(f => `${isArr(f.ty) && !f.ref ? `$.cpa(d.m_${f.id},s.m_${f.id},${isSt(f.ty.arr) ? `C_${mg(rec(f.ty.arr).name)}` : 'null'})` : isSt(f.ty) && !f.ref ? `C_${mg(rec(f.ty).name)}(d.m_${f.id},s.m_${f.id})` : `d.m_${f.id}=s.m_${f.id}`};`).join('')}return d;}`);
    return o.join('\n');
  }

  /* ---------- program ---------- */
  let ramBytes = 0;
  for (const inc of pre.includes) if (!HEADERS.test(inc) && !SRC[inc]) warnings.push({line: 1, msg: `${inc} is not available in the simulator: the line is ignored`});
  for (const x of prog.isrs) if (!VECTS.has(x.v)) warnings.push({line: x.line, msg: `nothing raises ${x.v}_vect in the simulator: this ISR never runs`});
  const warn0 = warnings;
  for (const {spec, d, cls} of prog.decls) if (!cls && spec.isConst && d.init && !d.dims.length && !d.ptr && isNum(spec.ty)) preConst.set(d.name, {spec, d});
  // names whose address is taken anywhere (&x), or that a reference may keep
  (function scan(n){ if (!n || typeof n !== 'object') return; if (Array.isArray(n)){ n.forEach(scan); return; } if (n.k === 'un' && n.op === '&' && n.a.k === 'id') boxed.add(n.a.name); for (const k in n) if (k !== 'line' && k !== 'cls' && n[k] && typeof n[k] === 'object') scan(n[k]); })([prog.funcs, prog.decls, prog.outdefs, prog.structs.map(s => [s.methods, s.ctors, s.dtor, s.fields])]);
  for (const [, l] of prog.tmplF) for (const T of l) T.toks.forEach((t, i) => { if (t.v === '&' && T.toks[i + 1].t === 'id' && T.toks[i + 1].v) boxed.add(T.toks[i + 1].v); });
  sync();
  if (!funcs.has('setup')) err("undefined reference to 'setup': every sketch needs void setup() { }", 1);
  if (!funcs.has('loop')) err("undefined reference to 'loop': every sketch needs void loop() { }", 1);
  funcs.get('setup')[0].gen = funcs.get('loop')[0].gen = true;
  let decls = [];
  for (let pass = 0; ; pass++){
    if (pass > 200) err('internal: the functions of the sketch could not be ordered', 1);
    dirty = false; out = []; statics = []; decls = []; globals.clear(); warnings = warn0.slice(); ramBytes = 0; tmpN = 0;
    const doStatics = st => { // static members, as globals named Class::name
      if (st.sdone === pass) return; st.sdone = pass;
      for (const {spec, d, acc} of st.statics){
        clsCtx = st; const T = declType(spec, d), js = `g_${mg(st.name)}$${d.name}`, v = {ty: T, js, isConst: spec.isConst && !isArr(T) && !isPtr(T) && T !== 'cstr', acc, stat: `${st.short}::${d.name}`, line: d.line, def: false};
        if (d.init){ v.def = !!spec.isConst; if (spec.isConst){ if (isInt(T)){ const e = expr(d.init); if (e.cv !== undefined) v.cv = Number(Function('return ' + conv(e, T, d.line))()); } decls.push(`let ${js}=${initCode(T, d)};`); } else err(`ISO C++ forbids in-class initialization of non-const static member '${st.short}::${d.name}'`, d.line); }
        else if (boxed.has(d.name) && canBox(T)){ v.box = js; v.js = js + '[0]'; }
        globals.set(st.name + '::' + d.name, v); clsCtx = null;
      }
    };
    prog.structs.forEach(doStatics);
    for (const {spec, d, cls} of prog.decls) decls.push(declare(spec, d, true, cls ? S.get(cls) : null));
    for (let i = 0; i < fns.length; i++){ if (fns[i].body) compileFn(fns[i]); prog.structs.forEach(doStatics); }
    // every version of a virtual method must be called in the same way
    const bySlot = new Map(); for (const st of S.values()) for (const m of st.M) for (const k of m.slots || []) (bySlot.get(k) || bySlot.set(k, new Set()).get(k)).add(m);
    const level = g => { if (g.some(m => m.gen) && g.some(m => !m.gen)){ g.forEach(m => { m.gen = true; }); dirty = true; } };
    for (const g of bySlot.values()) level([...g]);
    level(fns.filter(f => f.isDtor));
    if (!dirty) break;
  }
  for (const [k, v] of globals) if (v.stat && !v.def && out.concat(decls).some(c => c.includes(v.box || v.js))) err(`undefined reference to '${v.stat}': define it outside the class (${tname(v.ty)} ${v.stat} = …;)`, v.line);
  for (const st of S.values()) for (const m of [...st.M, ...st.ctors, ...(st.dtor ? [st.dtor] : [])]) if (!m.body && !m.pure && !m.deleted && (m.slot || out.concat(decls).some(c => c.includes(m.js + '(')))) err(`undefined reference to '${st.short}::${m.name}(…)': it is declared but has no body`, m.line);
  const cls = prog.structs.filter(st => !st.alias);
  const js = ['"use strict";', ...cls.map(classCode), ...statics, ...decls, ...out, `return {setup:f_setup,loop:f_loop,isr:{${prog.isrs.map(x => `${x.v}:f___vector_${x.v}`).join(',')}}};`].join('\n');
  let make;
  try { make = new Function('$', js); } catch (e){ const x = new CompileError('internal compiler error: ' + e.message, 1); x.js = js; throw x; }
  return {js, make, warnings, ram: ramBytes, includes: pre.includes, libs: [...libsUsed]};
}

function tryCompile(src){
  try { return Object.assign({ok: true}, compile(src)); }
  catch (e){ if (e instanceof CompileError) return {ok: false, error: e.message, line: e.line}; return {ok: false, error: 'internal compiler error: ' + e.message, line: 1, stack: e.stack}; }
}
return {compile, tryCompile, CompileError, tokenize, preprocess, LIBS};
});
