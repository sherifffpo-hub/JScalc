/* Arduino sketch compiler. It reads the C/C++ that Arduino sketches use and compiles it to JavaScript
   generator functions that the simulator (ino-rt.js) runs. The types follow the Arduino Uno (AVR):
   int is 16-bit, long 32-bit, float and double are the same, so overflow and integer division behave as on the board.
   Covered: the preprocessor (#define, #if…), all C operators and statements, functions (overloads by argument count,
   default and reference parameters), arrays (also 2D), struct, enum, typedef, String, char arrays and the
   usual libraries (Serial, LiquidCrystal(_I2C), Servo, Adafruit_SSD1306, Adafruit_NeoPixel, DHT, Keypad, Wire, EEPROM).
   Not covered: your own classes, pointer arithmetic, templates. */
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
const tname = t => isArr(t) ? `${tname(t.arr)}[${t.dims.join('][')}]` : String(t).replace(/^(obj|struct):/, '').replace(/^uchar$/, 'byte').replace(/^ulong$/, 'unsigned long').replace(/^uint$/, 'unsigned int').replace(/^schar$/, 'int8_t').replace(/^cstr$/, 'const char*');
const BASE = {void: 'void', bool: 'bool', boolean: 'bool', char: 'char', short: 'int', int: 'int', long: 'long', float: 'float', double: 'float', byte: 'uchar', word: 'uint',
  String: 'String', size_t: 'uint', int8_t: 'schar', uint8_t: 'uchar', int16_t: 'int', uint16_t: 'uint', int32_t: 'long', uint32_t: 'ulong', int64_t: 'long', uint64_t: 'ulong', auto: 'auto'};
const QUAL = new Set(['const', 'volatile', 'static', 'inline', 'extern', 'register', 'constexpr', 'PROGMEM', 'signed', 'unsigned', 'struct', 'enum']);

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
const LIBOBJ = {Serial: 'Serial', Wire: 'Wire', EEPROM: 'EEPROM'};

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
def('strcpy strcat', 'void', 'ds'); def('strncpy strncat', 'void', 'dsn');
def('atoi', 'int', 's'); def('atol', 'long', 's'); def('atof strtod', 'float', 's');
def('itoa ltoa utoa', 'void', 'ndn'); def('dtostrf', 'void', 'nnnd');
def('memset', 'void', 'dnn');
def('F PSTR', 'cstr', 'x');
def('pgm_read_byte pgm_read_word pgm_read_dword pgm_read_float', '=', 'x');
def('makeKeymap', '=', 'x');
const SPECIAL = new Set(['min', 'max', 'abs', 'constrain', 'sq', 'bitSet', 'bitClear', 'bitWrite', 'attachInterrupt', 'sprintf', 'snprintf', 'sizeof']);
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
  IDLE: [0, 'int'], PRESSED: [1, 'int'], HOLD: [2, 'int'], RELEASED: [3, 'int']};

/* ============================== parser ============================== */
function parse(toks, info){
  let p = 0;
  const types = new Set(Object.keys(BASE)), structs = info.structs, typedefs = info.typedefs;
  const peek = (o = 0) => toks[p + o] || {t: 'eof', v: '', line: toks.length ? toks[toks.length - 1].line : 1};
  const line = () => peek().line;
  const is = (v, o = 0) => { const t = peek(o); return (t.t === 'op' || t.t === 'id') && t.v === v; };
  const eat = v => { if (is(v)){ p++; return true; } return false; };
  const want = (v, what) => { if (!eat(v)) err(`expected '${v}'${what ? ' ' + what : ''} before '${peek().v || 'end of file'}'`, line()); };
  const ident = () => { const t = peek(); if (t.t !== 'id') err(`expected an identifier before '${t.v || 'end of file'}'`, t.line); p++; return t.v; };
  const isTypeAt = (o = 0) => { const t = peek(o); return t.t === 'id' && (types.has(t.v) || QUAL.has(t.v) || structs.has(t.v) || typedefs.has(t.v) || LIBS[t.v] && !LIBS[t.v].obj); };

  // type specifier -> {ty, isConst, isStatic}
  function typeSpec(){
    let isConst = false, isStatic = false, uns = null, base = null, longs = 0, l = line();
    for (;;){
      const t = peek(); if (t.t !== 'id') break;
      if (t.v === 'const' || t.v === 'constexpr'){ isConst = true; p++; continue; }
      if (t.v === 'static'){ isStatic = true; p++; continue; }
      if (t.v === 'volatile' || t.v === 'inline' || t.v === 'extern' || t.v === 'register' || t.v === 'PROGMEM'){ p++; continue; }
      if (t.v === 'unsigned' || t.v === 'signed'){ uns = t.v; p++; continue; }
      if (t.v === 'long'){ longs++; p++; continue; }
      if (t.v === 'short'){ base = base || 'int'; p++; continue; }
      if (base) break;
      if (t.v === 'struct' || t.v === 'enum'){ p++; eat('class'); const n = ident(); base = t.v === 'enum' ? 'int' : 'struct:' + n; if (t.v === 'struct' && !structs.has(n)) err(`'struct ${n}' has not been defined`, t.line); continue; }
      if (t.v === 'class') err('your own classes are not supported here: use struct and functions', t.line);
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
    while (eat('const') || eat('PROGMEM') || eat('volatile'));
    return {ty: base, isConst, isStatic, line: l};
  }
  // declarator after the type: pointers, name, array sizes, initializer
  function declarator(spec, allowInit = true){
    let ptr = 0, ref = false;
    for (;;){ if (eat('*')){ ptr++; while (eat('const')); continue; } if (eat('&')){ ref = true; continue; } break; }
    const l = line(), name = ident(); const dims = [];
    while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); }
    while (eat('PROGMEM') || eat('const'));
    let init = null, ctor = null;
    if (allowInit){
      if (eat('=')) init = is('{') ? braceList() : assign();
      else if (is('(') && (String(spec.ty).startsWith('obj:') || spec.ty === 'String' || spec.ty.startsWith && spec.ty.startsWith('struct:'))){ p++; ctor = args(); }
      else if (is('{') && spec.ty !== 'void'){ init = braceList(); }
    }
    return {name, ptr, ref, dims, init, ctor, line: l};
  }
  function braceList(){ const l = line(); want('{'); const items = []; while (!is('}')){ items.push(is('{') ? braceList() : assign()); if (!eat(',')) break; } want('}'); return {k: 'list', items, line: l}; }
  function args(){ const a = []; if (!eat(')')){ do { a.push(assign()); } while (eat(',')); want(')'); } return a; }

  /* ---------- top level ---------- */
  const prog = {decls: [], funcs: [], structs: [], enums: []};
  function structBody(name, l){
    want('{'); const fields = [];
    while (!eat('}')){
      const spec = typeSpec(); if (!spec) err(`'${peek().v}' does not name a type`, line());
      do { const d = declarator(spec, true); fields.push({spec, d}); } while (eat(','));
      want(';');
    }
    structs.set(name, true); prog.structs.push({name, fields, line: l});
  }
  function enumBody(l){
    want('{'); const items = [];
    while (!eat('}')){ const n = ident(); const v = eat('=') ? assign() : null; items.push({n, v}); if (!eat(',')){ want('}'); break; } }
    prog.enums.push({items, line: l});
  }
  function top(){
    const l = line();
    if (eat(';')) return;
    if (is('using')){ while (!eat(';')) p++; return; }
    if (is('template')) err('templates are not supported here', l);
    if (is('class')) err('your own classes are not supported here: use struct and functions', l);
    if (is('typedef')){
      p++;
      if (is('struct') && (is('{', 1) || is('{', 2))){ p++; const tag = peek().t === 'id' ? ident() : '__anon' + l; structBody(tag, l); const alias = ident(); typedefs.set(alias, 'struct:' + tag); structs.set(alias, true); prog.structs.push({name: alias, alias: tag, line: l}); want(';'); return; }
      if (is('enum')){ p++; if (peek().t === 'id') p++; enumBody(l); typedefs.set(ident(), 'int'); want(';'); return; }
      const spec = typeSpec(); if (!spec) err('typedef of an unknown type', l);
      let ptr = 0; while (eat('*')) ptr++;
      const alias = ident(); typedefs.set(alias, ptr && /char/.test(spec.ty) ? 'cstr' : spec.ty); want(';'); return;
    }
    if (is('struct') && (is('{', 2) || is('{', 1))){
      p++; const name = peek().t === 'id' ? ident() : '__anon' + l; structBody(name, l);
      if (!eat(';')){ const spec = {ty: 'struct:' + name, isConst: false, isStatic: false, line: l}; do { prog.decls.push({spec, d: declarator(spec)}); } while (eat(',')); want(';'); }
      return;
    }
    if (is('enum') && (is('{', 1) || is('{', 2) || is('{', 3) || (is('class', 1)))){
      p++; eat('class'); eat('struct'); if (peek().t === 'id' && !is('{')){ typedefs.set(ident(), 'int'); } if (eat(':')) typeSpec(); enumBody(l); eat(';'); return;
    }
    const spec = typeSpec();
    if (!spec){ const t = peek(); err(t.t === 'id' ? `'${t.v}' does not name a type` : `expected unqualified-id before '${t.v}'`, t.line); }
    // function?
    let q = p; while (toks[q] && (toks[q].v === '*' || toks[q].v === '&')) q++;
    if (toks[q] && toks[q].t === 'id' && toks[q + 1] && toks[q + 1].v === '(' && (is(')', q + 2 - p) || isTypeAt(q + 2 - p))){
      let ptr = 0; while (eat('*')) ptr++; eat('&');
      const name = ident(); want('(');
      const params = [];
      if (!(is('void') && is(')', 1) && (p++, true)) && !is(')')){
        do {
          const ps = typeSpec(); if (!ps) err(`'${peek().v}' has not been declared`, line());
          let k = 0; while (is('*', k) || is('&', k)) k++;
          let pd;
          if (is(',', k) || is(')', k) || is('[', k)){ let ptr = 0, ref = false; while (eat('*')) ptr++; if (eat('&')) ref = true; const dims = []; while (eat('[')){ dims.push(is(']') ? null : expr()); want(']'); } pd = {name: '_p' + params.length, ptr, ref, dims, init: null, line: line()}; }
          else pd = declarator(ps, false); if (eat('=')) pd.init = assign();
          params.push({spec: ps, d: pd});
        } while (eat(','));
      }
      want(')'); while (eat('const'));
      if (eat(';')) return; // prototype
      if (!is('{')) err(`expected '{' before '${peek().v}'`, line());
      const body = block();
      prog.funcs.push({name, ret: ptr && /char/.test(spec.ty) ? 'cstr' : spec.ty, params, body, line: l});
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
              if (peek(k).t === 'id' && is(':', k + 1)){ let ref = false; while (eat('*') || (is('&') && (ref = true) && eat('&'))); const name = ident(); want(':'); const range = expr(); want(')'); return {k: 'forin', spec, name, ref, range, body: stmt(), line: l}; }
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
        case 'goto': err('goto is not supported here', l);
      }
      if (isTypeAt() && !(LIBS[t.v] && is('(', 1) && false)){
        // a declaration, unless it is a functional cast used as an expression: int(x) + ...
        if (!(BASE[t.v] && is('(', 1))){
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
      if (t.v === '(' && isTypeAt(1) && !(peek(1).t === 'id' && LIBS[peek(1).v] && !LIBS[peek(1).v].obj && is('(', 2))){
        const save = p; p++; const spec = typeSpec(); let ptr = 0; while (eat('*')) ptr++;
        if (spec && eat(')')) return {k: 'cast', ty: ptr && /char/.test(spec.ty) ? 'cstr' : spec.ty, a: unary(), line: l};
        p = save;
      }
    }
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
      if (t.v === '.' || t.v === '->'){ p++; a = {k: 'mem', a, name: ident(), line: l}; continue; }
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
    if (t.t === 'id'){
      if (/^(static_cast|reinterpret_cast|const_cast)$/.test(t.v)){ p++; want('<'); const spec = typeSpec(); while (eat('*')) spec.ty = 'cstr'; want('>'); want('('); const a = expr(); want(')'); return {k: 'cast', ty: spec.ty, a, line: l}; }
      if (BASE[t.v] && is('(', 1) && t.v !== 'String'){ p++; p++; const a = expr(); want(')'); return {k: 'cast', ty: BASE[t.v] === 'auto' ? 'int' : BASE[t.v], a, line: l}; }
      if (t.v === 'unsigned' && is('(', 2)){ const spec = typeSpec(); want('('); const a = expr(); want(')'); return {k: 'cast', ty: spec.ty, a, line: l}; }
      p++;
      if (eat('::')){ const name = ident(); return {k: 'scope', cls: t.v, name, line: l}; }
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
  const toks = expand(tokenize(pre.text), pre.defs);
  const info = {structs: new Map(), typedefs: new Map()};
  const prog = parse(toks, info);
  const warnings = [];
  const S = new Map();            // struct name -> {fields: [{name, ty, init}]}
  const funcs = new Map();         // name -> [fn]
  const globals = new Map(), enums = new Map(), consts = new Map();
  const out = [];
  let F = null;                    // current function context
  let tmpN = 0;

  /* ---------- helpers ---------- */
  const newTmp = () => { const n = '_t' + (++tmpN); if (F) F.temps.add(n); else out.push(`let ${n};`); return n; };
  const lookup = name => {
    if (F) for (let i = F.scopes.length - 1; i >= 0; i--){ const v = F.scopes[i].get(name); if (v) return v; }
    return globals.get(name) || null;
  };
  const val = e => e.b ? `(+${P(e.c)})` : e.c;
  function cond(e){
    if (e.b) return e.c;
    if (isNum(e.t)) return P(e.c);
    if (e.t === 'String' || e.t === 'cstr') return 'true';
    return P(e.c);
  }
  function strOf(e, line){
    const t = e.t;
    if (t === 'String') return e.c;
    if (t === 'cstr') return `$.cs(${e.c})`;
    if (isCharArr(t)) return `$.cs(${e.c})`;
    if (t === 'char') return `String.fromCharCode(${val(e)}&255)`;
    if (t === 'float') return `$.ff(${val(e)},2)`;
    if (isNum(t)) return `String(${val(e)})`;
    err(`no match for 'operator+' with '${tname(t)}'`, line);
  }
  function tagOf(e, line){
    const t = e.t;
    if (t === 'char') return 'c';
    if (t === 'float') return 'f';
    if (isNum(t)) return 'i';
    if (t === 'String' || t === 'cstr') return 's';
    if (isCharArr(t)) return 'a';
    err(`no matching function for call to print(${tname(t)})`, line);
  }
  function conv(e, T, line, what = 'initialization'){
    const t = e.t;
    if (T === 'auto') return e.c;
    if (isNum(T)){
      if (!isNum(t)){
        if (t === 'void') err('void value not ignored as it ought to be', line);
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
      if (isNum(t) || t === 'cstr' || isCharArr(t)) return strOf(e, line);
      err(`conversion from '${tname(t)}' to 'String' requested`, line);
    }
    if (T === 'cstr'){
      if (t === 'cstr' || isCharArr(t)) return e.c;
      if (t === 'int' && e.cv === 0) return '""';
      if (t === 'String') err("cannot convert 'String' to 'const char*': use .c_str()", line);
      err(`cannot convert '${tname(t)}' to 'const char*' in ${what}`, line);
    }
    if (typeof T === 'string' && T.startsWith('struct:')){
      if (t === T) return `$.clone(${e.c})`;
      err(`conversion from '${tname(t)}' to '${tname(T)}' requested`, line);
    }
    if (isArr(T)){
      if (isArr(t) || (t === 'cstr' && isCharArr(T))) return e.c;
      err(`cannot convert '${tname(t)}' to '${tname(T)}'`, line);
    }
    if (typeof T === 'string' && T.startsWith('obj:')){ if (t === T) return e.c; err(`cannot convert '${tname(t)}' to '${tname(T)}'`, line); }
    return e.c;
  }
  const lit = (c, t, cv) => ({c, t, cv});
  // compile-time integer constant (array sizes, case labels, enum values)
  function constVal(n){
    const e = expr(n);
    if (e.cv !== undefined) return e.cv;
    try { const v = Function('"use strict";const $={};return (' + e.c + ')')(); if (typeof v === 'number' && isFinite(v)) return v; } catch (x){}
    err('array bound is not an integer constant', n.line);
  }
  function defaultOf(T){
    if (isNum(T)) return '0';
    if (T === 'String' || T === 'cstr') return '""';
    if (typeof T === 'string' && T.startsWith('struct:')) return `S_${T.slice(7)}()`;
    if (typeof T === 'string' && T.startsWith('obj:')) return `$.lib.${T.slice(4)}([])`;
    return '0';
  }
  function sizeOfT(T){
    if (isArr(T)) return T.dims.reduce((a, b) => a * (b || 0), sizeOfT(T.arr));
    if (SIZE[T]) return SIZE[T];
    if (typeof T === 'string' && T.startsWith('struct:')) return S.get(T.slice(7)).fields.reduce((a, f) => a + sizeOfT(f.ty), 0);
    return 2;
  }
  const elemKind = T => isNum(T) ? T : T === 'String' || T === 'cstr' ? 'str' : 'any';

  /* ---------- types of declarators ---------- */
  function declType(spec, d){
    let T = spec.ty;
    if (d.ptr){ if (/char$/.test(T) || T === 'uchar' && d.ptr) T = 'cstr'; else if (!d.isParam) err(`pointers are not supported here (only char* text): '${d.name}'`, d.line); }
    if (T === 'void' && !d.isFn) err(`variable or field '${d.name}' declared void`, d.line);
    if (d.dims.length){
      const dims = d.dims.map((x, i) => x ? constVal(x) : (d.init && i === 0 ? (d.init.k === 'list' ? d.init.items.length : d.init.k === 'str' ? d.init.v.length + 1 : 0) : 0));
      if (d.ptr && !d.isParam && T !== 'cstr') err('arrays of pointers are not supported here', d.line);
      return {arr: T, dims};
    }
    if (d.ptr && d.isParam && T !== 'cstr') return {arr: T, dims: [0]};
    return T;
  }
  // initial value code for a declared variable
  function initCode(T, d){
    if (isArr(T)) return arrInit(T, d.init, d.line);
    if (typeof T === 'string' && T.startsWith('obj:')){
      const cls = T.slice(4);
      if (d.init && d.init.k === 'call' && d.init.f.k === 'id' && d.init.f.name === cls) return `$.lib.${cls}([${d.init.args.map(a => libArg(a)).join(',')}])`;
      if (d.init) err(`conversion to '${cls}' requested`, d.line);
      return `$.lib.${cls}([${(d.ctor || []).map(a => libArg(a)).join(',')}])`;
    }
    if (typeof T === 'string' && T.startsWith('struct:')){
      if (d.init && d.init.k === 'list') return structInit(T.slice(7), d.init);
      if (d.init) return conv(expr(d.init), T, d.line);
      return `S_${T.slice(7)}()`;
    }
    if (T === 'String' && d.ctor) return d.ctor.length ? stringCtor(d.ctor, d.line) : '""';
    if (d.init){ if (d.init.k === 'list'){ if (d.init.items.length > 1) err('scalar object initialized by a brace list', d.line); return d.init.items.length ? conv(expr(d.init.items[0]), T, d.line) : defaultOf(T); } return conv(expr(d.init), T, d.line); }
    return defaultOf(T);
  }
  function libArg(a){ if (a.k === 'un' && a.op === '&' && a.a.k === 'id') return expr(a.a).c; const e = expr(a); return e.b ? val(e) : e.c; }
  function structInit(name, list){
    const st = S.get(name); if (!st) err(`'${name}' is not a struct`, list.line);
    if (list.items.length > st.fields.length) err(`too many initializers for '${name}'`, list.line);
    return `Object.assign(S_${name}(),{${list.items.map((it, i) => { const f = st.fields[i]; return `m_${f.name}:` + (isArr(f.ty) ? arrInit(f.ty, it, list.line) : it.k === 'list' && String(f.ty).startsWith('struct:') ? structInit(f.ty.slice(7), it) : conv(expr(it), f.ty, list.line)); }).join(',')}})`;
  }
  function arrInit(T, init, line){
    const el = T.arr, dims = T.dims;
    const leaf = it => {
      if (typeof el === 'string' && el.startsWith('struct:')) return it.k === 'list' ? structInit(el.slice(7), it) : conv(expr(it), el, line);
      return conv(expr(it), el, line);
    };
    const build = (node, depth) => {
      if (depth === dims.length) return leaf(node);
      if (node.k === 'str' && depth === dims.length - 1 && /char$/.test(el)) return JSON.stringify(node.v);
      if (node.k !== 'list') err('array must be initialized with a brace-enclosed initializer', line);
      if (dims[depth] && node.items.length > dims[depth] + (0)) err(`too many initializers for '${tname(T)}'`, line);
      return `[${node.items.map(x => build(x, depth + 1)).join(',')}]`;
    };
    const mk = typeof el === 'string' && el.startsWith('struct:') ? `S_${el.slice(7)}` : typeof el === 'string' && el.startsWith('obj:') ? `()=>$.lib.${el.slice(4)}([])` : 'null';
    if (init && init.k === 'str' && dims.length === 1){ if (dims[0] && init.v.length >= dims[0] + 1) err(`initializer-string for '${tname(T)}' is too long`, line); }
    return `$.arr(${JSON.stringify(elemKind(el))},${JSON.stringify(dims)},${init ? build(init, 0) : 'null'},${mk})`;
  }
  function stringCtor(a, line){
    const e = expr(a[0]);
    if (a.length === 1) return conv(e, 'String', line);
    const x = expr(a[1]);
    if (!isNum(e.t)) err('no matching function for call to String(...)', line);
    return `$.S(${val(e)},'${e.t === 'float' ? 'f' : 'i'}',${val(x)})`;
  }

  /* ---------- lvalues ---------- */
  // returns {get, set(v), t, simple}; set builds an assignment expression
  function lvalue(n, mutate){
    if (n.k === 'id'){
      const v = lookup(n.name);
      if (!v){ if (CONSTS[n.name] || enums.has(n.name)) err('lvalue required as left operand of assignment', n.line); err(`'${n.name}' was not declared in this scope`, n.line); }
      if (v.isConst && mutate) err(`assignment of read-only variable '${n.name}'`, n.line);
      if (isArr(v.ty) && mutate) err(`invalid array assignment`, n.line);
      return {get: v.js, set: x => `${v.js}=${x}`, t: v.ty};
    }
    if (n.k === 'idx'){
      const a = expr(n.a), i = expr(n.i);
      if (!isArr(a.t)){ if (a.t === 'String'){ const L = lvalue(n.a, true); return {get: `$.ci(${a.c},${val(i)})`, set: x => `${L.get}=$.Sm.setCharAt(${L.get},${val(i)},${x})`, t: 'char'}; } err(`invalid types '${tname(a.t)}[${tname(i.t)}]' for array subscript`, n.line); }
      const et = a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr;
      const ta = /^[\w$.]+$/.test(a.c) ? a.c : newTmp(), ti = /^[\w$]+$/.test(val(i)) ? val(i) : newTmp();
      const pre = (ta !== a.c ? `${ta}=${a.c},` : '') + (ti !== val(i) ? `${ti}=${val(i)},` : '');
      return {get: `${ta}[${ti}]`, set: x => `${pre}${ta}[${ti}]=${x}`, t: et, pre};
    }
    if (n.k === 'mem'){
      const a = expr(n.a);
      if (typeof a.t === 'string' && a.t.startsWith('struct:')){ const f = S.get(a.t.slice(7)).fields.find(f => f.name === n.name); if (!f) err(`'${tname(a.t)}' has no member named '${n.name}'`, n.line); return {get: `${a.c}.m_${n.name}`, set: x => `${a.c}.m_${n.name}=${x}`, t: f.ty}; }
      err(`'${tname(a.t)}' has no member named '${n.name}'`, n.line);
    }
    if (n.k === 'un' && n.op === '*') err('pointers are not supported here', n.line);
    err('lvalue required as left operand of assignment', n.line);
  }
  // value of an lvalue with a prefix part already evaluated: the pre-assignments are applied in set()
  function assignOp(n){
    if (n.op === '='){
      const L = lvalue(n.a, true);
      if (n.b.k === 'list'){
        if (typeof L.t === 'string' && L.t.startsWith('struct:')) return {c: P(L.set(structInit(L.t.slice(7), n.b))), t: L.t};
        err('assigning a brace list is only allowed to a struct', n.line);
      }
      const b = expr(n.b);
      if (L.t === 'String') return {c: P(L.set(conv(b, 'String', n.line, 'assignment'))), t: 'String'};
      if (isArr(L.t)) err('invalid array assignment', n.line);
      return {c: P(L.set(conv(b, L.t, n.line, 'assignment'))), t: L.t};
    }
    const op = n.op.slice(0, -1), L = lvalue(n.a, true), b = expr(n.b);
    if (L.t === 'String'){ if (op !== '+') err(`no match for 'operator${n.op}' (String)`, n.line); return {c: P(L.set(`${L.get}+${strOf(b, n.line)}`)), t: 'String'}; }
    if (!isNum(L.t)) err(`invalid operands to 'operator${n.op}'`, n.line);
    // evaluate the index once: set() starts with the temp assignments, the read uses the temps
    const r = binary(op, {c: L.get, t: L.t}, b, n.line);
    return {c: P(L.set(conv(r, L.t, n.line))), t: L.t};
  }
  function incdec(n, post){
    const L = lvalue(n.a, true), d = n.op === '++' ? '+1' : '-1';
    if (!isNum(L.t)) err(`no match for 'operator${n.op}'`, n.line);
    const nv = x => L.t === 'float' ? `${x}${d}` : wrap(L.t === 'bool' ? 'int' : L.t, `${x}${d}`);
    if (!post) return {c: P(L.set(L.t === 'bool' ? `((${L.get}${d})?1:0)` : nv(L.get))), t: L.t};
    const t = newTmp();
    const pre = L.pre || '';
    const rd = L.get;
    return {c: `(${pre}${t}=${rd},${L.set(L.t === 'bool' ? `((${t}${d})?1:0)` : nv(t)).slice(pre.length)},${t})`, t: L.t};
  }

  /* ---------- operators ---------- */
  function binary(op, a, b, line){
    if (op === '&&' || op === '||') return {c: `(${cond(a)}${op}${cond(b)})`, t: 'bool', b: true};
    const sa = isStr(a.t) || isCharArr(a.t), sb = isStr(b.t) || isCharArr(b.t);
    if (op === '+' && (a.t === 'String' || b.t === 'String')) return {c: `(${strOf(a, line)}+${strOf(b, line)})`, t: 'String'};
    if (op === '+' && (sa || sb)){
      if (sa && sb) err("invalid operands of types 'const char*' and 'const char*' to binary 'operator+': use String(\"…\") + …", line);
      err('"text" + number does not join text in C++: write String("text") + number', line);
    }
    if (['==', '!=', '<', '>', '<=', '>='].includes(op) && (sa || sb)){
      if (!(sa && sb)){
        if ((a.t === 'String' && isNum(b.t) && b.t === 'char') || (b.t === 'String' && a.t === 'char')) {} else
        if (!(sa && sb)) err(`no match for 'operator${op}' (${tname(a.t)} and ${tname(b.t)})`, line);
      }
      if ((a.t === 'cstr' || isCharArr(a.t)) && (b.t === 'cstr' || isCharArr(b.t)) && (op === '==' || op === '!=')) warnings.push({line, msg: 'comparing char* with == compares addresses on a real Arduino; use strcmp() or String'});
      const A = strOf(a, line), B = strOf(b, line);
      return {c: `(${A}${op === '==' ? '===' : op === '!=' ? '!==' : op}${B})`, t: 'bool', b: true};
    }
    if (!isNum(a.t) || !isNum(b.t)) err(`invalid operands of types '${tname(a.t)}' and '${tname(b.t)}' to binary 'operator${op}'`, line);
    const cmp = ['==', '!=', '<', '>', '<=', '>='].includes(op);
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
  function expr(n){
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
      case 'str': return lit(JSON.stringify(n.v), 'cstr');
      case 'id': {
        const v = lookup(n.name);
        if (v) return {c: v.js, t: v.ty, cv: v.cv};
        if (enums.has(n.name)){ const x = enums.get(n.name); return lit(String(x), 'int', x); }
        if (CONSTS[n.name]){ const [x, t] = CONSTS[n.name]; return lit(String(x), t, x); }
        if (/^B[01]{1,8}$/.test(n.name)){ const x = parseInt(n.name.slice(1), 2); return lit(String(x), 'int', x); }
        if (LIBOBJ[n.name]) return {c: '$.' + n.name, t: 'obj:' + n.name};
        if (funcs.has(n.name)){ const f = funcs.get(n.name)[0]; return {c: f.js, t: 'fn', fn: f}; }
        err(`'${n.name}' was not declared in this scope`, n.line);
      }
      case 'bin': return binary(n.op, expr(n.a), expr(n.b), n.line);
      case 'un': {
        if (n.op === '&'){ const a = expr(n.a); if (String(a.t).startsWith('obj:') || isArr(a.t)) return a; err('pointers are not supported here', n.line); }
        if (n.op === '*') err('pointers are not supported here', n.line);
        const a = expr(n.a);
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
        const c = expr(n.c), a = expr(n.a), b = expr(n.b);
        if (isNum(a.t) && isNum(b.t)){ const T = common(a.t, b.t); return {c: `(${cond(c)}?${conv(a, T, n.line)}:${conv(b, T, n.line)})`, t: T}; }
        if (a.t === 'String' || b.t === 'String') return {c: `(${cond(c)}?${strOf(a, n.line)}:${strOf(b, n.line)})`, t: 'String'};
        if ((a.t === 'cstr' || isCharArr(a.t)) && (b.t === 'cstr' || isCharArr(b.t))) return {c: `(${cond(c)}?${a.c}:${b.c})`, t: 'cstr'};
        if (a.t === b.t) return {c: `(${cond(c)}?${a.c}:${b.c})`, t: a.t};
        err(`operands to ?: have different types '${tname(a.t)}' and '${tname(b.t)}'`, n.line);
      }
      case 'comma': { const es = n.list.map(expr); return {c: `(${es.map(e => e.c).join(',')})`, t: es[es.length - 1].t, b: es[es.length - 1].b}; }
      case 'cast': {
        const a = expr(n.a), T = n.ty;
        if (T === 'String') return {c: conv(a, 'String', n.line), t: 'String'};
        if (T === 'void') return {c: a.c, t: 'void'};
        if (T === 'cstr'){ if (a.t === 'cstr' || isCharArr(a.t)) return a; err(`invalid cast to 'char*'`, n.line); }
        if (!isNum(T)) err(`invalid cast to '${tname(T)}'`, n.line);
        if (!isNum(a.t)) err(`invalid cast from type '${tname(a.t)}' to type '${tname(T)}'`, n.line);
        const c = conv(a, T, n.line); return {c, t: T, cv: a.cv !== undefined && isInt(T) ? Number(Function('return ' + c)()) : a.cv};
      }
      case 'sizeof': {
        if (n.ty){ let T = n.ty; if (n.dims && n.dims.length) T = {arr: T, dims: n.dims.map(constVal)}; const v = sizeOfT(T); return lit(String(v), 'uint', v); }
        if (n.a.k === 'id' && !lookup(n.a.name)) err(`'${n.a.name}' was not declared in this scope`, n.line);
        const a = expr(n.a); const v = a.t === 'cstr' && n.a.k === 'str' ? n.a.v.length + 1 : sizeOfT(a.t); return lit(String(v), 'uint', v);
      }
      case 'idx': {
        const a = expr(n.a), i = expr(n.i);
        if (!isNum(i.t)) err('array subscript is not an integer', n.line);
        if (isArr(a.t)) return {c: `${a.c}[${val(i)}]`, t: a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr};
        if (a.t === 'cstr' || a.t === 'String') return {c: `$.ci(${a.c},${val(i)})`, t: 'char'};
        err(`invalid types '${tname(a.t)}[${tname(i.t)}]' for array subscript`, n.line);
      }
      case 'mem': {
        const a = expr(n.a);
        if (typeof a.t === 'string' && a.t.startsWith('struct:')){ const st = S.get(a.t.slice(7)), f = st.fields.find(f => f.name === n.name); if (!f) err(`'${tname(a.t)}' has no member named '${n.name}'`, n.line); return {c: `${a.c}.m_${n.name}`, t: f.ty}; }
        err(`'${tname(a.t)}' has no member named '${n.name}' (call it with ())`, n.line);
      }
      case 'scope': {
        if (n.cls === 'std' || enums.has(n.name)) return expr({k: 'id', name: n.name, line: n.line});
        err(`'${n.cls}::${n.name}' is not supported`, n.line);
      }
      case 'call': return call(n);
      case 'list': err('a brace list is only allowed in an initializer', n.line);
    }
    err('expression not understood', n.line);
  }

  /* ---------- calls ---------- */
  function argsFor(kinds, args, line, name){
    return args.map((a, i) => {
      const k = kinds[i] || 'x';
      if (k === 'n'){ const e = expr(a); if (!isNum(e.t)) err(`cannot convert '${tname(e.t)}' to a number in argument ${i + 1} of '${name}'`, line); return val(e); }
      if (k === 's'){ const e = expr(a); if (!(isStr(e.t) || isCharArr(e.t))) err(`argument ${i + 1} of '${name}' must be text`, line); return e.c; }
      if (k === 'd'){ const e = expr(a); if (!isCharArr(e.t)) err(`argument ${i + 1} of '${name}' must be a char array`, line); return e.c; }
      if (a.k === 'un' && a.op === '&') return expr(a.a).c;
      const e = expr(a); return e.b ? val(e) : e.c;
    });
  }
  function call(n){
    const f = n.f, line = n.line;
    // methods: obj.m(...)
    if (f.k === 'mem'){
      const recv = expr(f.a), name = f.name;
      if (recv.t === 'String' || recv.t === 'cstr' || isCharArr(recv.t)) return stringMethod(f, recv, name, n.args, line);
      if (typeof recv.t === 'string' && recv.t.startsWith('obj:')){
        const cls = recv.t.slice(4), L = LIBS[cls], m = L.m[name];
        if (!m) err(`'class ${cls}' has no member named '${name}'`, line);
        let a;
        if (cls === 'EEPROM' && (name === 'get' || name === 'put')){
          if (n.args.length !== 2) err(`EEPROM.${name}() needs 2 arguments`, line);
          const addr = val(expr(n.args[0]));
          if (name === 'get'){ const L = lvalue(n.args[1], true); if (!isNum(L.t)) err('EEPROM.get() works with number variables here', line); return {c: P(L.set(`$.EEPROM.getT(${addr},'${L.t}')`)), t: 'void'}; }
          const e = expr(n.args[1]); if (!isNum(e.t)) err('EEPROM.put() works with numbers here', line);
          return {c: `$.EEPROM.putT(${addr},'${e.t}',${val(e)})`, t: 'void'};
        }
        if (PRINTM[name] && cls !== 'EEPROM' && cls !== 'Wire'){
          if (n.args.length === 0) a = [];
          else { const e = expr(n.args[0]); a = [e.b ? val(e) : e.c, `'${name === 'write' && isNum(e.t) ? 'w' : tagOf(e, line)}'`].concat(n.args.slice(1).map(x => val(expr(x)))); }
        } else a = n.args.map(x => (x.k === 'un' && x.op === '&') ? expr(x.a).c : (e => e.b ? val(e) : e.c)(expr(x)));
        const c = `${recv.c}.${name}(${a.join(',')})`;
        return {c: m[1] ? need(`(yield* ${c})`, line) : c, t: m[0]};
      }
      err(`request for member '${name}' in something not a class (${tname(recv.t)})`, line);
    }
    if (f.k === 'scope'){
      const L = LIBS[f.cls]; if (!L || !L.st || !L.st[f.name]) err(`'${f.cls}::${f.name}' has not been declared`, line);
      return {c: `$.lib.${f.cls}.${f.name}(${n.args.map(x => val(expr(x))).join(',')})`, t: L.st[f.name]};
    }
    if (f.k !== 'id') err('called object is not a function', line);
    const name = f.name;
    if (name === 'String') return {c: n.args.length ? stringCtor(n.args, line) : '""', t: 'String'};
    if (LIBS[name] && !LIBS[name].obj) err(`'${name}' objects must be declared as variables: ${name} name(...);`, line);
    const local = lookup(name);
    if (local) err(`'${name}' cannot be used as a function`, line);
    if (funcs.has(name)) return userCall(name, n.args, line);
    if (SPECIAL.has(name)) return special(name, n.args, line);
    const b = FN[name];
    if (!b) err(`'${name}' was not declared in this scope`, line);
    if (n.args.length > b.a.length && !/^(random|tone|pulseIn|pulseInLong)$/.test(name)) err(`too many arguments to function '${name}'`, line);
    const minA = {random: 1, tone: 2, pulseIn: 2, pulseInLong: 2, map: 5, yield: 0, interrupts: 0, noInterrupts: 0, millis: 0, micros: 0}[name];
    if (n.args.length < (minA !== undefined ? minA : b.a.length)) err(`too few arguments to function '${name}'`, line);
    if (b.r === '='){ if (name === 'makeKeymap' || /^pgm_read/.test(name)){ const a0 = n.args[0]; const e = a0.k === 'un' && a0.op === '&' ? expr(a0.a) : expr(a0); return e; } }
    const a = argsFor(b.a, n.args, line, name);
    if (name === 'F' || name === 'PSTR'){ const e = expr(n.args[0]); if (e.t !== 'cstr') err('F() needs a text in quotes', line); return e; }
    const c = `$.${name}(${a.join(',')})`;
    return {c: b.y ? need(`(yield* ${c})`, line) : c, t: b.r};
  }
  function need(c, line){ if (!F || !F.gen) err('internal: wait inside a plain function', line); return c; }
  function userCall(name, args, line){
    const list = funcs.get(name);
    const fits = list.filter(f => args.length <= f.params.length && args.length >= f.params.filter(x => !x.d.init).length);
    if (!fits.length) err(`${args.length < list[0].params.length ? 'too few' : 'too many'} arguments to function '${name}'`, line);
    let fn = fits[0];
    if (fits.length > 1){ // pick by argument kinds
      const es = args.map(expr);
      fn = fits.find(f => es.every((e, i) => { const t = f.params[i].ty; return isNum(t) ? isNum(e.t) : t === 'String' || t === 'cstr' ? isStr(e.t) || isCharArr(e.t) : true; })) || fits[0];
    }
    const a = args.map((x, i) => {
      const p = fn.params[i];
      if (p.ref){ const L = lvalue(x, true); if (L.pre) err('a reference to an array element with a computed index is not supported here', line); return `{get v(){return ${L.get}},set v(_x){${L.set('_x')}}}`; }
      const e = expr(x);
      if (isArr(p.ty)){ if (!isArr(e.t) && !(e.t === 'cstr' && isCharArr(p.ty))) err(`cannot convert '${tname(e.t)}' to '${tname(p.ty)}'`, line); return e.c; }
      return conv(e, p.ty, line, `argument ${i + 1} of '${name}'`);
    });
    const c = `${fn.js}(${a.join(',')})`;
    return {c: fn.gen ? need(`(yield* ${c})`, line) : c, t: fn.ret};
  }
  function special(name, args, line){
    const E = () => args.map(expr);
    if (name === 'min' || name === 'max'){ if (args.length !== 2) err(`${name}() needs 2 arguments`, line); const [a, b] = E(); const T = common(a.t, b.t); const A = conv(a, T, line), B = conv(b, T, line); return {c: `Math.${name}(${A},${B})`, t: T}; }
    if (name === 'abs'){ const [a] = E(); const T = promote(a.t); return {c: T === 'float' ? `Math.abs(${val(a)})` : P(wrap(T, `Math.abs(${conv(a, T, line)})`)), t: T}; }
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
      const fn = args[1]; if (fn.k !== 'id' || !funcs.has(fn.name)) err('the second argument of attachInterrupt() must be the name of a function', line);
      const f = funcs.get(fn.name)[0];
      return {c: `$.attachInterrupt(${val(expr(args[0]))},${f.js},${val(expr(args[2]))},${f.gen})`, t: 'void'};
    }
    if (name === 'sprintf' || name === 'snprintf'){
      const dst = expr(args[0]); if (!isCharArr(dst.t)) err(`first argument of ${name}() must be a char array`, line);
      let k = 1, max = 'Infinity';
      if (name === 'snprintf'){ max = val(expr(args[1])); k = 2; }
      const fmt = expr(args[k]); if (!(isStr(fmt.t) || isCharArr(fmt.t))) err(`format of ${name}() must be text`, line);
      const rest = args.slice(k + 1).map(a => { const e = expr(a); return `[${e.b ? val(e) : e.c},'${isNum(e.t) ? (e.t === 'char' ? 'c' : e.t === 'float' ? 'f' : 'i') : 's'}']`; });
      return {c: `$.sprintf(${dst.c},${max},${fmt.c},[${rest.join(',')}])`, t: 'int'};
    }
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
    const a = args.map((x, i) => { const k = m[1][i] || 'n', e = expr(x); if (k === 's') return isNum(e.t) && e.t !== 'char' ? `String(${val(e)})` : strOf(e, line); if (k === 'd'){ if (!isCharArr(e.t)) err(`argument ${i + 1} of ${name}() must be a char array`, line); return e.c; } return val(e); });
    const R = recv.t === 'String' ? recv.c : `$.cs(${recv.c})`;
    if (m[2]){ const L = lvalue(f.a, true); return {c: `(${L.set(`$.Sm.${name}(${L.get}${a.length ? ',' + a.join(',') : ''})`)},${name === 'concat' ? '1' : 'undefined'})`, t: m[0]}; }
    return {c: `$.Sm.${name}(${R}${a.length ? ',' + a.join(',') : ''})`, t: m[0]};
  }

  /* ---------- statements ---------- */
  const budget = 'if(--$.b<0)yield 0;';
  function declare(spec, d, isGlobal){
    if (isGlobal && (lookup(d.name) || funcs.has(d.name)) && globals.has(d.name)) err(`redefinition of '${d.name}'`, d.line);
    if (!isGlobal && F.scopes[F.scopes.length - 1].has(d.name)) err(`redeclaration of '${d.name}'`, d.line);
    const T = spec.ty === 'auto' ? (d.init ? expr(d.init).t : err(`declaration of 'auto ${d.name}' has no initializer`, d.line)) : declType(spec, d);
    const js = (isGlobal ? 'g_' : 'v_') + d.name + (isGlobal ? '' : '_' + (F.n++));
    const v = {ty: T, js, isConst: spec.isConst && !isArr(T)};
    if (spec.isConst && isInt(T) && d.init && d.init.k !== 'list'){ const e = expr(d.init); if (e.cv !== undefined) v.cv = Number(Function('return ' + conv(e, T, d.line))()); }
    if (!isGlobal && spec.isStatic){
      const g = `s_${F.fn.name}_${d.name}_${F.n++}`;
      out.push(`let ${g}=${initCode(T, d)};`); v.js = g;
      F.scopes[F.scopes.length - 1].set(d.name, v); return '';
    }
    const code = `let ${v.js}=${initCode(T, d)};`;
    (isGlobal ? globals : F.scopes[F.scopes.length - 1]).set(d.name, v);
    if (isGlobal) ramBytes += sizeOfT(T);
    return code;
  }
  function stmt(s){
    switch (s.k){
      case 'block': { F.scopes.push(new Map()); const c = s.body.map(stmt).join('\n'); F.scopes.pop(); return `{${c}}`; }
      case 'empty': return ';';
      case 'expr': { const e = expr(s.e); return e.c + ';'; }
      case 'decl': return s.ds.map(d => declare(s.spec, d, false)).join('');
      case 'if': return `if(${cond(expr(s.c))})${stmt(s.a)}${s.b ? 'else ' + stmt(s.b) : ''}`;
      case 'while': { const c = cond(expr(s.c)); F.loop++; const b = stmt(s.body); F.loop--; return `while(${c}){${budget}${b}}`; }
      case 'do': { F.loop++; const b = stmt(s.body); F.loop--; return `do{${budget}${b}}while(${cond(expr(s.c))});`; }
      case 'for': {
        F.scopes.push(new Map());
        const init = s.init ? (s.init.k === 'decl' ? s.init.ds.map(d => declare(s.init.spec, d, false)).join('').replace(/;$/, '').replace(/;let /g, ',') : expr(s.init.e).c) : '';
        const c = s.c ? cond(expr(s.c)) : '';
        const st = s.step ? expr(s.step).c : '';
        F.loop++; const b = stmt(s.body); F.loop--;
        F.scopes.pop();
        return `for(${init};${c};${st}){${budget}${b}}`;
      }
      case 'forin': {
        const a = expr(s.range);
        if (!isArr(a.t)) err(`range-based for needs an array, not '${tname(a.t)}'`, s.line);
        const et = a.t.dims.length > 1 ? {arr: a.t.arr, dims: a.t.dims.slice(1)} : a.t.arr;
        const ta = newTmp(), ti = newTmp();
        F.scopes.push(new Map());
        const js = 'v_' + s.name + '_' + (F.n++);
        const T2 = s.spec.ty === 'auto' ? et : (s.ref ? et : s.spec.ty);
        F.scopes[F.scopes.length - 1].set(s.name, s.ref ? {ty: et, js: `${ta}[${ti}]`, isConst: s.spec.isConst} : {ty: T2, js, isConst: s.spec.isConst});
        const init = s.ref ? '' : `let ${js}=${conv({c: `${ta}[${ti}]`, t: et}, T2, s.line)};`;
        F.loop++; const b = stmt(s.body); F.loop--;
        F.scopes.pop();
        return `for(${ta}=${a.c},${ti}=0;${ti}<${ta}.length;${ti}++){${budget}${init}${b}}`;
      }
      case 'switch': {
        const c = expr(s.c); if (!isInt(c.t)) err('switch quantity not an integer', s.line);
        F.sw++;
        const seen = new Set();
        const cs = s.cases.map(k => {
          let head = 'default:';
          if (k.v){ const v = constVal(k.v); if (seen.has(v)) err(`duplicate case value`, k.v.line); seen.add(v); head = `case ${v}:`; }
          F.scopes.push(new Map()); const body = k.body.map(stmt).join(''); F.scopes.pop();
          return head + body;
        }).join('');
        F.sw--;
        return `switch(${val(c)}){${cs}}`;
      }
      case 'break': if (!F.loop && !F.sw) err('break statement not within loop or switch', s.line); return 'break;';
      case 'continue': if (!F.loop) err('continue statement not within a loop', s.line); return 'continue;';
      case 'return': {
        const R = F.fn.ret;
        if (!s.e) return 'return;';
        const e = expr(s.e);
        if (R === 'void'){ if (e.t !== 'void') err("return-statement with a value, in function returning 'void'", s.line); return `{${e.c};return;}`; }
        return `return ${conv(e, R, s.line, 'return')};`;
      }
    }
    err('statement not understood', s.line);
  }

  /* ---------- program ---------- */
  let ramBytes = 0;
  for (const st of prog.structs){
    if (st.alias){ S.set(st.name, S.get(st.alias)); continue; }
    const fields = [];
    for (const f of st.fields){ const T = declType(f.spec, f.d); fields.push({name: f.d.name, ty: T, d: f.d}); }
    S.set(st.name, {fields});
  }
  for (const en of prog.enums){ let k = 0; for (const it of en.items){ if (it.v) k = constVal(it.v); enums.set(it.n, k); k++; } }
  // functions: signatures first, so calls may come before the definition (as the Arduino IDE allows)
  for (const f of prog.funcs){
    const list = funcs.get(f.name) || [];
    f.params = f.params.map(p => { p.d.isParam = true; const T = declType(p.spec, p.d); return {name: p.d.name, ty: T, ref: p.d.ref, d: p.d, spec: p.spec}; });
    if (list.some(g => g.params.length === f.params.length && g.params.every((p, i) => String(p.ty) === String(f.params[i].ty) || JSON.stringify(p.ty) === JSON.stringify(f.params[i].ty)))) err(`redefinition of '${f.name}'`, f.line);
    f.js = 'f_' + f.name + (list.length ? '$' + list.length : '');
    list.push(f); funcs.set(f.name, list);
  }
  if (!funcs.has('setup')) err("undefined reference to 'setup': every sketch needs void setup() { }", 1);
  if (!funcs.has('loop')) err("undefined reference to 'loop': every sketch needs void loop() { }", 1);
  // which functions wait (delay, loops, Serial reads…): those become generators
  const waits = new Map();
  const scan = (n, f) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)){ n.forEach(x => scan(x, f)); return; }
    if (n.k === 'while' || n.k === 'do' || n.k === 'for' || n.k === 'forin') f.direct = true;
    if (n.k === 'call'){
      if (n.f.k === 'id'){ if (FN[n.f.name] && FN[n.f.name].y) f.direct = true; f.calls.add(n.f.name); }
      if (n.f.k === 'mem' && /^(parseInt|parseFloat|readString|readStringUntil|readBytes|readBytesUntil|find|waitForKey)$/.test(n.f.name)) f.direct = true;
    }
    for (const k in n) if (k !== 'line' && n[k] && typeof n[k] === 'object') scan(n[k], f);
  };
  for (const [, list] of funcs) for (const f of list){ f.direct = false; f.calls = new Set(); scan(f.body, f); f.gen = f.direct || f.name === 'setup' || f.name === 'loop'; }
  for (let changed = true; changed;){ changed = false; for (const [, list] of funcs) for (const f of list) if (!f.gen && [...f.calls].some(c => funcs.has(c) && funcs.get(c).some(g => g.gen))){ f.gen = true; changed = true; } }
  out.push('"use strict";');
  for (const [name, st] of S) if (!prog.structs.find(x => x.name === name && x.alias)){
    out.push(`function S_${name}(){return {${st.fields.map(f => `m_${f.name}:${isArr(f.ty) ? arrInit(f.ty, f.d.init, f.d.line) : f.d.init ? conv(expr(f.d.init), f.ty, f.d.line) : defaultOf(f.ty)}`).join(',')}};}`);
  }
  for (const {spec, d} of prog.decls) out.push(declare(spec, d, true));
  for (const [, list] of funcs) for (const f of list){
    F = {fn: f, scopes: [new Map()], temps: new Set(), loop: 0, sw: 0, n: 0, gen: f.gen};
    const ps = f.params.map(p => {
      const js = 'v_' + p.name + '_' + (F.n++);
      F.scopes[0].set(p.name, {ty: p.ty, js: p.ref ? js + '.v' : js, isConst: p.spec.isConst && !isArr(p.ty)});
      return js + (p.d.init ? '=' + conv(expr(p.d.init), p.ty, p.d.line) : '');
    });
    const body = f.body.body.map(stmt).join('\n');
    out.push(`function${f.gen ? '*' : ''} ${f.js}(${ps.join(',')}){${F.temps.size ? 'let ' + [...F.temps].join(',') + ';' : ''}${body}}`);
    F = null;
  }
  out.push(`return {setup:f_setup,loop:f_loop};`);
  const js = out.join('\n');
  let make;
  try { make = new Function('$', js); } catch (e){ const x = new CompileError('internal compiler error: ' + e.message, 1); x.js = js; throw x; }
  const libs = new Set(); for (const [, v] of globals) if (String(v.ty).startsWith('obj:')) libs.add(v.ty.slice(4));
  return {js, make, warnings, ram: ramBytes, includes: pre.includes, libs: [...libs]};
}

function tryCompile(src){
  try { return Object.assign({ok: true}, compile(src)); }
  catch (e){ if (e instanceof CompileError) return {ok: false, error: e.message, line: e.line}; return {ok: false, error: 'internal compiler error: ' + e.message, line: 1, stack: e.stack}; }
}
return {compile, tryCompile, CompileError, tokenize, preprocess, LIBS};
});
