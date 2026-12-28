/* What the Arduino and MATLAB editors know (no DOM): suggestions, function help, hover text, indentation.
   Each language gives complete(text, pos, env, explicit) → {from, options} | null, signature(text, pos, env), hover(text, pos, env), indents(lines) and format(text).
   Arduino env = {cc: EC.inoCC}.  MATLAB env = {names: [functions], help: {name: text}, vars: [{name, size, cls, value}], files: {name: text}} */
(function(root){
'use strict';
const W = /[A-Za-z_]\w*/g, wordAt = (t, p) => { let a = p, b = p; while (a > 0 && /\w/.test(t[a - 1])) a--; while (b < t.length && /\w/.test(t[b])) b++; return [a, b]; };
/* the same text with comments and strings blanked, so that places stay the same */
function blankCpp(s){ return s.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\\n]|\\.)*(?:"|(?=\n)|$)|'(?:[^'\\\n]|\\.)*(?:'|(?=\n)|$)/g, m => m.replace(/[^\n]/g, m[0] === '/' ? ' ' : '\u0001')); }
function blankMat(s){
  let blk = false; return s.split('\n').map(l => {
    if (blk){ if (/^\s*%\}\s*$/.test(l)) blk = false; return ' '.repeat(l.length); } if (/^\s*%\{\s*$/.test(l)){ blk = true; return ' '.repeat(l.length); }
    let o = '', i = 0; while (i < l.length){ const c = l[i]; if (c === '%') return o + ' '.repeat(l.length - i); if (l.startsWith('...', i)) return o + '...' + ' '.repeat(l.length - i - 3);
      if (c === '"' || (c === "'" && !(i && /[\w)\]}.']/.test(l[i - 1])))){ const m = (c === '"' ? /^"(?:[^"]|"")*"?/ : /^'(?:[^']|'')*'?/).exec(l.slice(i))[0]; o += '\u0001'.repeat(m.length); i += m.length; continue; } o += c; i++; } return o;
  }).join('\n');
}
const insideCom = (raw, blank, p) => { const a = raw.lastIndexOf('\n', p - 1) + 1; return p > a && blank[p - 1] === ' ' && raw[p - 1] !== ' ' && raw[p - 1] !== '\t' ? 'com' : blank[p - 1] === '\u0001' && (blank[p] === '\u0001' || !/["']/.test(raw[p - 1]) || blank[p - 2] !== '\u0001') ? 'str' : (() => { const l = raw.slice(a, p), b = blank.slice(a, p); return /\S/.test(l.slice(b.trimEnd().length)) ? 'com' : ''; })(); };
/* the call round the cursor: {name, recv, n: argument number} */
function callAt(b, pos){ let d = 0, n = 0; for (let i = pos - 1, k = 0; i >= 0 && k < 3000; i--, k++){ const c = b[i]; if (c === ')' || c === ']' || c === '}'){ d++; continue; } if (c === ';') return null; if (c === '(' || c === '[' || c === '{'){ if (d){ d--; continue; } if (c !== '(') { n = 0; continue; } const m = /(?:([A-Za-z_]\w*)\s*\.\s*)?([A-Za-z_]\w*)\s*$/.exec(b.slice(Math.max(0, i - 80), i)); return m ? {name: m[2], recv: m[1] || '', n, open: i} : null; } if (c === ',' && !d) n++; } return null; }
const parts = s => { let d = 0, o = [], c = ''; for (const x of s){ if ('([{'.includes(x)) d++; if (')]}'.includes(x)) d--; if (x === ',' && !d){ o.push(c.trim()); c = ''; } else c += x; } if (c.trim()) o.push(c.trim()); return o; };
const mkSig = (sig, doc, n) => { const m = /^([^(]*)\((.*)\)/.exec(sig); if (!m) return null; const args = parts(m[2]); return args.length ? {name: m[1], args, active: Math.min(n, args.length - 1), doc} : null; };
/* rows of "name(args)|what it does" */
const table = s => Object.fromEntries(s.trim().split('\n').map(l => { const [a, b] = l.trim().split('|'); return [/^\w+/.exec(a)[0], [a, b]]; }));

/* =====================================================================  Arduino  */
const ADOC = table(`pinMode(pin, mode)|Sets a pin as INPUT, OUTPUT or INPUT_PULLUP.
digitalWrite(pin, value)|Sets a pin HIGH (5 V) or LOW (0 V).
digitalRead(pin)|Reads a pin: HIGH or LOW.
analogRead(pin)|Reads the voltage on A0 to A5 as 0 to 1023.
analogWrite(pin, value)|PWM on pins 3, 5, 6, 9, 10, 11. The value is 0 to 255.
delay(ms)|Waits a number of milliseconds.
delayMicroseconds(us)|Waits a number of microseconds.
millis()|Milliseconds since the board started (unsigned long).
micros()|Microseconds since the board started (unsigned long).
map(value, fromLow, fromHigh, toLow, toHigh)|Moves a number from one range to another. Integers only.
constrain(x, low, high)|Keeps a number inside a range.
tone(pin, frequency, duration)|Square wave on a pin, for a buzzer. The duration in ms is optional.
noTone(pin)|Stops the tone.
pulseIn(pin, value, timeout)|Length of a pulse in microseconds. The timeout is optional.
random(min, max)|Random number from min to max - 1.
randomSeed(seed)|Starts the random numbers, e.g. from analogRead(A0).
attachInterrupt(digitalPinToInterrupt(pin), function, mode)|Calls a function when pin 2 or 3 changes: RISING, FALLING, CHANGE or LOW.
detachInterrupt(interrupt)|Turns an interrupt off.
shiftOut(dataPin, clockPin, bitOrder, value)|Sends a byte one bit at a time, e.g. to a 74HC595.
shiftIn(dataPin, clockPin, bitOrder)|Reads a byte one bit at a time.
min(a, b)|The smaller number.
max(a, b)|The larger number.
abs(x)|The number without its sign.
pow(base, exponent)|Power, as a float.
sqrt(x)|Square root.
sq(x)|Square of a number.
sin(radians)|Sine.
cos(radians)|Cosine.
tan(radians)|Tangent.
atan2(y, x)|Angle of a point, in radians.
round(x)|Nearest whole number.
bitRead(x, n)|Bit n of a number.
bitWrite(x, n, value)|Writes bit n of a variable.
bitSet(x, n)|Sets bit n to 1.
bitClear(x, n)|Sets bit n to 0.
sprintf(buffer, format, values)|Writes formatted text into a char array: %d %u %ld %s %x %c. No %f on an Uno.
snprintf(buffer, size, format, values)|Like sprintf, but never writes past the size.
dtostrf(number, width, decimals, buffer)|Writes a float into a char array.
strlen(text)|Number of characters.
strcmp(a, b)|0 when the two texts are the same.
strcpy(to, from)|Copies a text.
atoi(text)|Text to a whole number.
atof(text)|Text to a float.
F(text)|Keeps a text in flash memory, to save RAM.
sizeof(x)|Size in bytes.`);
const MDOC = table(`begin(speed)|Starts it. For Serial the speed is usually 9600; an LCD takes begin(columns, rows).
print(value, format)|Prints without a new line. The format is DEC, HEX, BIN or a number of decimals.
println(value, format)|Prints and goes to a new line.
available()|Number of bytes waiting to be read.
read()|Reads the next value.
parseInt()|Reads a whole number.
parseFloat()|Reads a float.
readString()|Reads all the text waiting.
readStringUntil(end)|Reads text up to a character, e.g. '\\n'.
setCursor(column, row)|Moves the cursor. The first place is 0, 0.
attach(pin)|Connects the servo to a pin.
write(value)|Writes a value. For a servo it is the angle, 0 to 180.
readTemperature()|Temperature in °C.
readHumidity()|Relative humidity in %.
getKey()|The pressed key, or NO_KEY.
setPixelColor(n, color)|Colour of LED n. show() sends it.
Color(red, green, blue)|A colour, each part 0 to 255.
setTextSize(size)|Text size, 1 is the smallest.
setTextColor(color)|Text colour, e.g. SSD1306_WHITE.
drawPixel(x, y, color)|One dot.
drawLine(x0, y0, x1, y1, color)|A line.
drawRect(x, y, width, height, color)|A rectangle.
fillRect(x, y, width, height, color)|A filled rectangle.
drawCircle(x, y, radius, color)|A circle.
fillCircle(x, y, radius, color)|A filled circle.
display()|Shows what was drawn.
clearDisplay()|Clears the drawing.
clear()|Clears it.
show()|Sends the colours to the LEDs.
substring(from, to)|Part of the text. The character at "to" is left out.
indexOf(text)|Place of a text, -1 when it is not there.
charAt(n)|Character n. The first is 0.
toInt()|Text to a whole number.
toFloat()|Text to a float.
length()|Number of characters.
equals(text)|True when the two are the same.
replace(old, new)|Changes every old part.
trim()|Removes spaces at both ends.
toUpperCase()|To capital letters.
toLowerCase()|To small letters.
startsWith(text)|True when it starts with the text.
endsWith(text)|True when it ends with the text.
requestFrom(address, count)|Asks an I2C device for bytes.
beginTransmission(address)|Starts sending to an I2C device.
update(address, value)|Writes a byte only when it changed.`);
const CKW = 'if else for while do switch case default break continue return struct enum const static volatile unsigned sizeof'.split(' '), CTY = 'void int long char float double bool byte word String unsigned uint8_t int8_t uint16_t int16_t uint32_t int32_t size_t'.split(' ');
const STRM = 'length charAt substring indexOf lastIndexOf toInt toFloat equals equalsIgnoreCase startsWith endsWith replace trim toUpperCase toLowerCase concat reserve c_str remove'.split(' ');
const HEAD = {'LiquidCrystal.h': 'text LCD', 'LiquidCrystal_I2C.h': 'text LCD on I2C', 'Servo.h': 'servo motor', 'Wire.h': 'I2C', 'EEPROM.h': 'memory that stays', 'DHT.h': 'temperature and humidity', 'Keypad.h': '4×4 keypad', 'Adafruit_NeoPixel.h': 'colour LEDs', 'Adafruit_SSD1306.h': 'OLED screen', 'Adafruit_GFX.h': 'drawing'};
const CSN = [['for', 'for loop', 'for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}'], ['if', 'if', 'if (${condition}) {\n\t${}\n}'], ['ifelse', 'if … else', 'if (${condition}) {\n\t${}\n} else {\n\t${}\n}'], ['while', 'while loop', 'while (${condition}) {\n\t${}\n}'], ['do', 'do … while', 'do {\n\t${}\n} while (${condition});'], ['switch', 'switch', 'switch (${value}) {\n\tcase ${1}:\n\t\t${}\n\t\tbreak;\n\tdefault:\n\t\tbreak;\n}'], ['struct', 'struct', 'struct ${Name} {\n\t${int value;}\n};'], ['func', 'function', '${void} ${name}(${}) {\n\t${}\n}'], ['every', 'do it every … ms without delay()', 'static unsigned long ${last} = 0;\nif (millis() - ${last} >= ${1000}) {\n\t${last} = millis();\n\t${}\n}']];
const CTOP = [['setup', 'void setup() { }', 'void setup() {\n\t${}\n}'], ['loop', 'void loop() { }', 'void loop() {\n\t${}\n}'], ['sketch', 'setup and loop', 'void setup() {\n\t${}\n}\n\nvoid loop() {\n\t${}\n}']];
/* names written in the sketch */
function cppNames(b){
  const vars = new Map(), funcs = new Map(), structs = new Map(), defs = new Map(); let m;
  const ty = '(?:const\\s+|static\\s+|volatile\\s+|unsigned\\s+|signed\\s+|struct\\s+)*[A-Za-z_]\\w*(?:\\s+long|\\s+int|\\s+char)?';
  for (const r = new RegExp(`(^|[;{}(,]|\\n)\\s*(${ty})\\s*[&*]?\\s+[&*]?\\s*([A-Za-z_]\\w*)\\s*(\\([^;{}]*\\)\\s*\\{|[=;,)\\[(:])`, 'g'); (m = r.exec(b));){ const t = m[2].replace(/\s+/g, ' '); r.lastIndex = m.index + m[0].length - 1; if (/^(return|else|case|goto|typedef|using|new|enum|struct)\b/.test(t) && !/^struct \w/.test(t) || CKW.includes(m[3])) continue; if (/\{$/.test(m[4]) && m[1] !== '(' && m[1] !== ','){ const a = m[4].slice(1, m[4].lastIndexOf(')')); funcs.set(m[3], {t, args: a.trim() === 'void' ? '' : a.replace(/\s+/g, ' ').trim()}); r.lastIndex = m.index + m[0].indexOf('(', m[0].indexOf(m[3])) + 0; }
    else if (!vars.has(m[3])){ vars.set(m[3], t.replace(/^(?:(?:const|static|volatile|struct) )+/, '')); if (m[4] === '=' || m[4] === ','){ let d = 0; for (let i = r.lastIndex, s = i, end = i + 400; i < b.length && i < end; i++){ const c = b[i]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)){ if (--d < 0) break; } else if (c === ';') break; else if (c === ',' && !d){ const q = /^,\s*[&*]?\s*([A-Za-z_]\w*)\s*[=;,\[]/.exec(b.slice(i, i + 60)); if (!q) break; if (!vars.has(q[1])) vars.set(q[1], vars.get(m[3])); } } } } }
  for (const r = /^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)(\([^)]*\))?[ \t]*([^\n]*)/gm; (m = r.exec(b));) defs.set(m[1], (m[2] || '') + m[3].trim());
  for (const r = /\bstruct\s+([A-Za-z_]\w*)\s*\{([^}]*)\}/g; (m = r.exec(b));){ const f = []; m[2].split(';').forEach(d => { const q = /^\s*((?:unsigned\s+)?[A-Za-z_]\w*(?:\s+long|\s+int)?)\s+(.+)$/s.exec(d); if (q) q[2].split(',').forEach(n => { const z = /[A-Za-z_]\w*/.exec(n); if (z) f.push([z[0], q[1]]); }); }); structs.set(m[1], f); }
  for (const r = /\benum\b[^{;]*\{([^}]*)\}/g; (m = r.exec(b));) for (const n of m[1].split(',')){ const z = /[A-Za-z_]\w*/.exec(n); if (z) defs.set(z[0], 'enum'); }
  for (const s of structs.values()) for (const [n] of s) if (vars.has(n) && !new RegExp(`[^\\w.]${n}\\b[^;]*;[\\s\\S]*\\b${n}\\b`).test(b)) vars.delete(n);
  return {vars, funcs, structs, defs};
}
const members = (N, type, cc) => { const t = String(type || '').replace(/\W*$/, ''), L = cc && cc.LIBS; if (t === 'String') return STRM.map(n => [n, 'method']); if (N.structs.has(t)) return N.structs.get(t).map(f => [f[0], f[1], 1]); return L && L[t] ? Object.keys(L[t].m).map(n => [n, 'method']) : null; };
const PINS = [...Array(12)].map((_, i) => String(i + 2)), ARGV = {pinMode: {1: ['OUTPUT', 'INPUT', 'INPUT_PULLUP']}, digitalWrite: {1: ['HIGH', 'LOW']}, analogRead: {0: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5']}, attachInterrupt: {0: ['digitalPinToInterrupt(2)', 'digitalPinToInterrupt(3)'], 2: ['RISING', 'FALLING', 'CHANGE', 'LOW']}, shiftOut: {2: ['MSBFIRST', 'LSBFIRST']}, shiftIn: {2: ['MSBFIRST', 'LSBFIRST']}, begin: {0: ['9600', '115200']}, digitalPinToInterrupt: {0: ['2', '3']}, pulseIn: {1: ['HIGH', 'LOW']}, setTextColor: {0: ['SSD1306_WHITE', 'SSD1306_BLACK']}};
const ino = {
  complete(text, pos, env, explicit){
    const b = blankCpp(text), a = text.lastIndexOf('\n', pos - 1) + 1, line = text.slice(a, pos), O = [], cc = env.cc; let m;
    const add = (label, type, detail, o) => O.push(Object.assign({label, type, detail}, o));
    if ((m = /^\s*#\s*include\s*[<"]([\w.]*)$/.exec(line))){ const n = text[pos] === '>' || text[pos] === '"'; Object.entries(HEAD).forEach(([h, d]) => add(h, 'text', d, {apply: h + (n ? '' : /</.test(line) ? '>' : '"')})); return {from: pos - m[1].length, options: O}; }
    if ((m = /^\s*#\s*(\w*)$/.exec(line))){ ['include', 'define', 'ifdef', 'ifndef', 'endif'].forEach(k => add(k, 'keyword', '', k === 'include' ? {snippet: 'include <${}>', again: true} : {})); return {from: pos - m[1].length, options: O}; }
    if (/^\s*#\s*include/.test(line) || insideCom(text, b, pos)) return null;
    const w = /[A-Za-z_]\w*$/.exec(line), from = w ? pos - w[0].length : pos, before = b.slice(0, from); if (!w && /[\w.]$/.test(line) && !/\.$/.test(line)) return null;
    if (/\d\.\w*$/.test(line)) return null; const N = cppNames(b);
    if ((m = /([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\.\s*$/.exec(before.slice(-120)))){ const L = members(N, cc && cc.LIBS && cc.LIBS[m[1]] && cc.LIBS[m[1]].obj ? m[1] : N.vars.get(m[1]), cc); if (!L) return null; L.forEach(([n, d, plain]) => { const h = MDOC[n]; add(n, plain ? 'property' : 'function', plain ? d : h ? h[0].slice(n.length) : '()', {info: plain ? '' : h && h[1], snippet: plain ? '' : h && /\(\)/.test(h[0]) ? n + '()' : n + '(${})', boost: h ? 2 : 0}); }); return {from, options: O}; }
    const call = callAt(b, from), vals = call && (call.name !== 'begin' || call.recv === 'Serial') && ARGV[call.name] && ARGV[call.name][call.n], fresh = /[(,]\s*$/.test(before);
    if (vals && fresh) vals.forEach((x, i) => add(x, 'constant', '', {boost: 20 - i}));
    if (!w && !explicit && !(vals && fresh)) return null;
    // the name in a declaration is new: nothing to suggest
    if (w && new RegExp(`(^|[;{}(,\\n])\\s*(?:const\\s+|static\\s+|volatile\\s+|unsigned\\s+)*(?:${CTY.join('|')}|${Object.keys(HEAD).map(h => h.slice(0, -2)).join('|')})\\s+$`).test(before) && !/\b(unsigned|const|static|volatile)\s+$/.test(before)){ if (!/void\s+$/.test(before)) return null; }
    let depth = 0; for (const c of before) if (c === '{') depth++; else if (c === '}') depth--; const top = depth <= 0, start = /(^|[;{}\n)])\s*$/.test(before) || /\belse\s+$/.test(before);
    if (start) (top ? CTOP.concat(CSN.filter(s => s[0] === 'func' || s[0] === 'struct')) : CSN.filter(s => s[0] !== 'func')).forEach(s => add(s[0], 'text', s[1], {snippet: s[2], boost: 3}));
    if (/void\s+$/.test(before)) ['setup', 'loop'].forEach(n => add(n, 'function', '() { }', {snippet: n + '() {\n\t${}\n}', boost: 5}));
    N.vars.forEach((t, n) => n !== (w && w[0]) || text.slice(0, from).search(new RegExp(`\\b${n}\\b`)) >= 0 ? add(n, 'variable', t, {boost: 6}) : 0); N.funcs.forEach((f, n) => { if (n !== 'setup' && n !== 'loop') add(n, 'function', `(${f.args}) ${f.t}`, {snippet: f.args ? n + '(${})' : n + '()', boost: 6}); }); N.defs.forEach((d, n) => add(n, 'constant', d.slice(0, 30), {boost: 6}));
    if (!top || explicit || !start){ Object.entries(ADOC).forEach(([n, d]) => add(n, 'function', d[0].slice(n.length), {info: d[1], snippet: /\(\)/.test(d[0]) ? n + '()' : n + '(${})', boost: 1})); ['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'true', 'false', 'PI', 'HEX', 'BIN', 'DEC'].forEach(n => add(n, 'constant', '')); ['Serial', 'Wire', 'EEPROM'].forEach(n => add(n, 'class', '')); }
    CTY.forEach(n => add(n, 'type', '')); CKW.forEach(n => { if (!O.some(o => o.label === n)) add(n, 'keyword', ''); }); N.structs.forEach((_, n) => add(n, 'type', 'struct', {boost: 2})); const inc = text.match(/#\s*include\s*[<"][\w.]+/g) || []; inc.forEach(i => { const n = /(\w+)\.h$/.exec(i); if (n && cc && cc.LIBS && cc.LIBS[n[1]]) add(n[1], 'type', 'library', {boost: 2}); });
    return {from, options: O};
  },
  signature(text, pos){ const b = blankCpp(text), c = callAt(b, pos); if (!c || insideCom(text, b, pos) === 'com') return null; const d = c.recv ? MDOC[c.name] : ADOC[c.name]; if (d) return mkSig(d[0], d[1], c.n); if (CKW.includes(c.name)) return null; const f = cppNames(b).funcs.get(c.name); return f ? mkSig(`${c.name}(${f.args})`, `Your function, gives ${f.t}`, c.n) : null; },
  hover(text, pos, env){ const b = blankCpp(text), [s, e] = wordAt(text, pos); if (s === e || !/[A-Za-z_]/.test(text[s]) || b[s] !== text[s]) return null; const n = text.slice(s, e), out = (title, lines) => ({from: s, to: e, title, lines}), dot = /\.\s*$/.test(b.slice(0, s)); if (dot) return MDOC[n] ? out(MDOC[n][0], [MDOC[n][1]]) : null; const N = cppNames(b); if (N.funcs.has(n)){ const f = N.funcs.get(n); return out(`${f.t} ${n}(${f.args})`, ['Your function']); } if (N.defs.has(n)) return out(n, [N.defs.get(n)]); if (N.vars.has(n)) return out(`${N.vars.get(n)} ${n}`, []); return ADOC[n] ? out(ADOC[n][0], [ADOC[n][1]]) : HEAD[n + '.h'] ? out(n, [HEAD[n + '.h']]) : null; },
  /* a mistake from the compiler as a place and a fix: {from, to, msg, fix, name} */
  place(text, msg, line, env){
    const b = blankCpp(text), L = text.split('\n'); let a = 0; for (let i = 0; i < line - 1 && i < L.length; i++) a += L[i].length + 1; const row = L[line - 1] || ''; let m;
    if ((m = /^expected '([;)\]])'.* before '(.*)'$/.exec(msg))){ const k = m[2] === 'end of file' ? b.length : b.indexOf(m[2], a); let p = (k < 0 ? a : k) - 1; while (p > 0 && /\s/.test(b[p])) p--; if (p >= 0) return Object.assign({from: p, to: p + 1, msg}, m[1] === ';' ? {fix: text[p] + ';', name: 'Add ;'} : {}); }
    if ((m = /'([A-Za-z_]\w*)' was not declared/.exec(msg))){ const N = cppNames(b), all = [...N.vars.keys(), ...N.funcs.keys(), ...N.defs.keys(), ...Object.keys(ADOC), 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'Serial', 'true', 'false'].filter(n => n !== m[1]), k = b.slice(a).search(new RegExp(`\\b${m[1]}\\b`)); if (k >= 0) return {from: a + k, to: a + k + m[1].length, msg, fix: near(m[1], all)}; }
    const q = /'([^']+)'/.exec(msg), k = q ? row.indexOf(q[1]) : -1; if (k >= 0 && q[1].length > 1) return {from: a + k, to: a + k + q[1].length, msg}; const s = row.length - row.trimStart().length; return {from: a + s, to: a + Math.max(s, row.trimEnd().length), msg};
  },
  indents(lines){
    const B = blankCpp(lines.join('\n')).split('\n'), st = [], out = []; let one = 0, par = 0, base = 0;
    B.forEach((l, i) => { const t = l.trim(), raw = lines[i].trim(); let n = st.length ? st[st.length - 1].ind + 2 : 0; const T = st[st.length - 1];
      if (/^#/.test(t)){ out.push(0); return; } if (raw && !t && /^\*/.test(raw)){ out.push((out[i - 1] || 0) + (/^\/\*/.test(lines[i - 1].trim()) ? 1 : 0)); return; }
      if (T && T.sw){ if (/^(case\b|default\s*:)/.test(t)) T.body = true; else if (T.body && !/^\}/.test(t)) n += 2; } if (/^\}/.test(t) && T) n = T.ind; if (par > 0) n = base + 4; else if (one && !/^\{/.test(t)) n += 2 * one; const here = n; out.push(raw ? here : null);
      if (par <= 0) base = here; let last = ''; for (let k = 0; k < t.length; k++){ const c = t[k]; if (c === '{') { const h = t.slice(0, k); st.push({ind: Math.min(here, base), sw: /\bswitch\b/.test(h) || (!h.trim() && /\bswitch\b/.test(B[i - 1] || ''))}); } else if (c === '}') st.pop(); else if (c === '(' || c === '[') par++; else if (c === ')' || c === ']') par--; } last = t.slice(-1); if (par < 0) par = 0;
      if (t) one = par <= 0 && (/^(\}\s*)?(else\s+)?(if|for|while)\b.*\)$/.test(t) || /^(\}\s*)?else$/.test(t)) && !(/^\}\s*while/.test(t)) ? one + 1 : 0; });
    return out;
  }
};
const near = (n, L) => { const d = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++){ const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }; const s = L.map(x => [d(n, x), x]).sort((x, y) => x[0] - y[0])[0]; return s && s[0] <= Math.max(1, n.length * .3) ? s[1] : ''; };

/* =====================================================================  MATLAB  */
const FDOC = table(`zeros(rows, columns)|Matrix of zeros.
ones(rows, columns)|Matrix of ones.
eye(n)|Identity matrix.
rand(rows, columns)|Random numbers from 0 to 1.
randn(rows, columns)|Random numbers, normal distribution.
randi(max, rows, columns)|Random whole numbers from 1 to max.
linspace(start, stop, count)|Evenly spaced numbers. The count is 100 when left out.
logspace(a, b, count)|From 10^a to 10^b, evenly spaced on a log scale.
size(A, dim)|Rows and columns.
length(A)|The longest side.
numel(A)|Number of elements.
reshape(A, rows, columns)|The same elements in another shape.
repmat(A, rows, columns)|Repeats a matrix.
inv(A)|Inverse. To solve A x = b, A\\b is better.
det(A)|Determinant.
eig(A)|Eigenvalues. [V, D] = eig(A) gives the vectors too.
rank(A)|Rank.
norm(x, p)|Length of a vector or norm of a matrix.
polyfit(x, y, degree)|Coefficients of the best polynomial.
polyval(p, x)|Value of a polynomial.
roots(p)|Roots of a polynomial.
conv(a, b)|Product of two polynomials.
deconv(b, a)|Division of polynomials.
interp1(x, y, xq, method)|Values between points: 'linear', 'spline', 'pchip', 'nearest'.
integral(fun, a, b)|Area under a function, e.g. integral(@(x) x.^2, 0, 1).
trapz(x, y)|Area by the trapezoid rule.
fzero(fun, x0)|Root of a function near x0.
fminsearch(fun, x0)|Minimum of a function near x0.
fsolve(fun, x0)|Solves a system of equations.
ode45(fun, tspan, y0)|Solves y' = f(t, y): [t, y] = ode45(@(t, y) -y, [0 5], 1).
sum(A, dim)|Sum of each column, or along dim.
prod(A, dim)|Product.
mean(A, dim)|Average.
std(x)|Standard deviation.
max(A)|Largest. [m, i] = max(A) gives its place too.
min(A)|Smallest. [m, i] = min(A) gives its place too.
sort(x, direction)|Sorts: 'ascend' or 'descend'.
find(condition, count)|Places of the true elements.
any(x)|True when one element is true.
all(x)|True when every element is true.
cumsum(x)|Running sum.
mod(a, b)|Remainder, with the sign of b.
rem(a, b)|Remainder, with the sign of a.
round(x, decimals)|Rounds.
floor(x)|Rounds down.
ceil(x)|Rounds up.
sqrt(x)|Square root.
exp(x)|e to the power x.
log(x)|Natural logarithm.
log10(x)|Logarithm to base 10.
sin(x)|Sine, x in radians.
cos(x)|Cosine, x in radians.
tan(x)|Tangent, x in radians.
atan2(y, x)|Angle of a point.
abs(x)|Without the sign, or size of a complex number.
angle(z)|Angle of a complex number.
fprintf(format, values)|Prints formatted text: %d %g %.2f %s \\n.
sprintf(format, values)|Makes formatted text.
disp(x)|Shows a value without its name.
num2str(x, format)|Number to text.
str2double(text)|Text to number.
strcat(a, b)|Joins texts.
strsplit(text, separator)|Splits a text.
strrep(text, old, new)|Changes a part of a text.
strcmp(a, b)|True when two texts are the same.
error(message)|Stops with an error.
input(prompt)|Asks for a value.
cellfun(fun, C)|Calls a function on each cell.
arrayfun(fun, A)|Calls a function on each element.
plot(x, y, style)|Line plot. Style examples: 'r--', 'b-o', 'k.'.
plot3(x, y, z)|Line in 3-D.
surf(X, Y, Z)|Surface.
mesh(X, Y, Z)|Mesh.
contour(X, Y, Z)|Contour lines.
meshgrid(x, y)|Grid for a surface: [X, Y] = meshgrid(x, y).
bar(x, y)|Bar chart.
histogram(x, bins)|Histogram.
scatter(x, y)|Dots.
stem(x, y)|Stems, for discrete signals.
semilogx(x, y)|Plot with a log x axis.
semilogy(x, y)|Plot with a log y axis.
loglog(x, y)|Plot with two log axes.
subplot(rows, columns, place)|Several plots in one figure.
title(text)|Title of the plot.
xlabel(text)|Name of the x axis.
ylabel(text)|Name of the y axis.
legend(names)|Names of the lines.
xlim(limits)|x limits, e.g. [0 10].
ylim(limits)|y limits.
fplot(fun, limits)|Plots a function, e.g. fplot(@sin, [0 6]).
diff(f, x)|Derivative of a symbolic f, or differences of numbers.
int(f, x, a, b)|Symbolic integral. a and b are optional.
solve(equation, x)|Solves an equation, e.g. solve(x^2 == 4, x).
subs(f, old, new)|Puts a value in place of a symbol.
limit(f, x, a)|Limit of f when x goes to a.
taylor(f, x)|Taylor series.
simplify(f)|Simpler form.
tf(num, den)|Transfer function, e.g. tf([1], [1 2 1]).
step(sys)|Step response.
impulse(sys)|Impulse response.
bode(sys)|Bode plot.
margin(sys)|Gain and phase margins.
feedback(G, H)|Closed loop.
rlocus(sys)|Root locus.
fft(x)|Fourier transform.
filter(b, a, x)|Digital filter.
isempty(x)|True for an empty value.
isnan(x)|True where the value is not a number.`);
const MKW = 'if elseif else end for while switch case otherwise break continue return function try catch global persistent'.split(' '), WORDCMD = {hold: ['on', 'off'], grid: ['on', 'off'], close: ['all'], clear: ['all'], format: ['long', 'short'], axis: ['equal', 'tight', 'off']}, NOARG = new Set('clc figure hold grid tic toc pi eps inf Inf nan NaN true false ans i j who whos close clear format syms axis'.split(' '));
const MSN = [['for', 'for loop', 'for ${i} = 1:${n}\n\t${}\nend'], ['if', 'if', 'if ${condition}\n\t${}\nend'], ['ifelse', 'if … else', 'if ${condition}\n\t${}\nelse\n\t${}\nend'], ['while', 'while loop', 'while ${condition}\n\t${}\nend'], ['switch', 'switch', 'switch ${value}\n\tcase ${1}\n\t\t${}\n\totherwise\n\t\t${}\nend'], ['try', 'try … catch', 'try\n\t${}\ncatch err\n\tdisp(err.message)\nend'], ['function', 'function', 'function ${y} = ${name}(${x})\n\t${y} = ${x};\nend'], ['section', '%% section', '%% ${title}\n'], ['figure', 'plot with labels', "figure\nplot(${x}, ${y})\ngrid on\nxlabel('${x}')\nylabel('${y}')\ntitle('${title}')"]];
function matNames(b){
  const vars = new Set(), funcs = new Map(); let m;
  for (const r = /^\s*function\s+(?:(?:\[([^\]]*)\]|(\w+))\s*=\s*)?([A-Za-z]\w*)\s*(?:\(([^)]*)\))?/gm; (m = r.exec(b));){ funcs.set(m[3], {args: (m[4] || '').trim(), out: (m[1] || m[2] || '').trim()}); ((m[4] || '') + ',' + (m[1] || m[2] || '')).split(/[\s,]+/).forEach(n => /^[A-Za-z]\w*$/.test(n) && vars.add(n)); }
  for (const r = /(?:^|[;,\n])\s*(?:for\s*\(?\s*|parfor\s*\(?\s*)?([A-Za-z]\w*)(?:\([^=\n]*\)|\{[^=\n]*\}|\.\w+)*\s*=(?!=)/g; (m = r.exec(b));){ vars.add(m[1]); r.lastIndex = m.index + m[0].length; }
  for (const r = /(?:^|[;,\n])\s*\[([\w\s,~]+)\]\s*=(?!=)/g; (m = r.exec(b));) m[1].split(/[\s,]+/).forEach(n => /^[A-Za-z]\w*$/.test(n) && vars.add(n));
  for (const r = /^\s*(?:syms|global|persistent)\s+([\w (),]+)/gm; (m = r.exec(b));) m[1].split(/[\s(),]+/).forEach(n => n && vars.add(n)); return {vars, funcs};
}
const mat = {
  complete(text, pos, env, explicit){
    const b = blankMat(text), a = text.lastIndexOf('\n', pos - 1) + 1, line = text.slice(a, pos), O = [], add = (label, type, detail, o) => O.push(Object.assign({label, type, detail}, o)); let m;
    if ((m = /^\s*(hold|grid|close|clear|format|axis)\s+(\w*)$/.exec(line))){ WORDCMD[m[1]].forEach(k => add(k, 'keyword', '')); return {from: pos - m[2].length, options: O}; }
    if (insideCom(text, b, pos)) return null; const w = /[A-Za-z]\w*$/.exec(line), from = w ? pos - w[0].length : pos, before = b.slice(a, from); if (!w && !explicit) return null; if (/[\d.]$/.test(before) || /^\s*(function|syms|global|persistent)\b/.test(before) || /^\s*for\s+$/.test(before)) return null;
    const N = matNames(b.slice(0, from) + ' '.repeat(pos - from) + b.slice(pos)), seen = new Set(), H = env.help || {}, start = /(^|[;,])\s*$/.test(before), fn = n => { const d = FDOC[n]; add(n, 'function', d ? d[0].slice(n.length) : H[n] ? '' : 'function', {info: d ? d[1] : H[n] || '', snippet: NOARG.has(n) ? n : n + '(${})', boost: d ? 1 : 0}); };
    if (start) MSN.forEach(s => { seen.add(s[0]); add(s[0], 'text', s[1], {snippet: s[2], boost: 3}); }); N.vars.forEach(n => { if (!seen.has(n)){ seen.add(n); const v = (env.vars || []).find(x => x.name === n); add(n, 'variable', v ? `${v.size} ${v.cls}` : '', {info: v ? v.value : '', boost: 6}); } });
    (env.vars || []).forEach(v => { if (!seen.has(v.name)){ seen.add(v.name); add(v.name, 'variable', `${v.size} ${v.cls}`, {info: v.value, boost: 5}); } }); const mine = new Map(N.funcs); Object.entries(env.files || {}).forEach(([f, t]) => { const n = f.replace(/\.m$/, ''), q = matNames(blankMat(String(t).slice(0, 4000))).funcs.get(n); if (q) mine.set(n, q); });
    mine.forEach((f, n) => { if (!seen.has(n)){ seen.add(n); add(n, 'function', `(${f.args})`, {info: 'Your function', snippet: f.args ? n + '(${})' : n, boost: 5}); } }); [...new Set([...(env.names || []), ...Object.keys(FDOC)])].forEach(n => { if (!seen.has(n)){ seen.add(n); fn(n); } });
    MKW.forEach(k => { if (!seen.has(k)) add(k, 'keyword', '', {boost: k === 'end' || k === 'else' ? 4 : 0}); }); return {from, options: O};
  },
  signature(text, pos, env){ const b = blankMat(text), c = callAt(b.slice(b.lastIndexOf('\n', pos - 1) + 1, pos), pos - b.lastIndexOf('\n', pos - 1) - 1); if (!c || insideCom(text, b, pos) === 'com') return null; const N = matNames(b); if (N.vars.has(c.name) || (env.vars || []).some(v => v.name === c.name)) return null; let f = N.funcs.get(c.name); if (!f && env.files && env.files[c.name + '.m']) f = matNames(blankMat(env.files[c.name + '.m'])).funcs.get(c.name); if (f) return mkSig(`${c.name}(${f.args})`, f.out ? `Your function, gives ${f.out}` : 'Your function', c.n); const d = FDOC[c.name]; return d ? mkSig(d[0], d[1], c.n) : null; },
  hover(text, pos, env){ const b = blankMat(text), [s, e] = wordAt(text, pos); if (s === e || !/[A-Za-z_]/.test(text[s]) || b[s] !== text[s]) return null; const n = text.slice(s, e), v = (env.vars || []).find(x => x.name === n), out = (title, lines) => ({from: s, to: e, title, lines}); if (v) return out(n, [`${v.size} ${v.cls}`, v.value]); const N = matNames(b), f = N.funcs.get(n); if (f) return out(`${f.out ? f.out + ' = ' : ''}${n}(${f.args})`, ['Your function']); if (N.vars.has(n)) return null; return FDOC[n] ? out(FDOC[n][0], [FDOC[n][1]]) : env.help && env.help[n] ? out(n, [env.help[n]]) : null; },
  place(text, msg){
    const L = text.split('\n'), b = blankMat(text), ln = /at line (\d+)/.exec(msg), t = msg.replace(/^Parse error(?: at line \d+)?: /, ''), clean = t[0].toUpperCase() + t.slice(1); let m;
    if ((m = /a '([(\[{])' is never closed/.exec(msg))){ const st = []; for (let i = 0; i < b.length; i++){ if ('([{'.includes(b[i])) st.push(i); else if (')]}'.includes(b[i])) st.pop(); } const p = st.length ? st[st.length - 1] : 0; return {from: p, to: p + 1, msg: clean}; }
    let k = Math.min(L.length, ln ? +ln[1] : 1); if (/'end' is missing/.test(msg)){ const st = blocks(L)[1]; if (st.length) k = st[st.length - 1].line + 1; } let a = 0; for (let i = 0; i < k - 1; i++) a += L[i].length + 1; const row = L[k - 1] || '', q = /near '(.+)'/.exec(msg), c = q ? row.indexOf(q[1]) : -1; if (c >= 0 && q[1] !== '=') return {from: a + c, to: a + c + q[1].length, msg: clean}; const s = row.length - row.trimStart().length; return {from: a + s, to: a + Math.max(s, row.trimEnd().length), msg: clean};
  },
  indents(lines){ return blocks(lines)[0]; }
};
/* indentation of every line, and the blocks still open at the end */
function blocks(lines){
  const B = blankMat(lines.join('\n')).split('\n'), st = [], out = []; let par = 0, cont = false, com = false; const T = () => st[st.length - 1], inner = () => { const t = T(); return !t ? 0 : t.w === 'switch' ? t.ind + (t.body ? 8 : 4) : t.w === 'function' && !t.ends ? t.ind : t.ind + 4; }, ends = (() => { let d = 0, f = 0; B.forEach(l => (l.match(/\b(if|for|parfor|while|switch|try|function|end)\b(?![^(\[{]*[)\]}])/g) || []).forEach(w => { if (w === 'end') d--; else { d++; if (w === 'function') f++; } })); return f > 0 && d < f; })();
  B.forEach((l, i) => { const t = l.trim(), raw = lines[i].trim(); if (/^%\{$/.test(raw)) com = true; if (com){ out.push(null); if (/^%\}$/.test(raw)) com = false; return; }
    const w = (/^[A-Za-z]\w*/.exec(t) || [''])[0]; let n = inner(); if (par > 0){ out.push(null); } else { if (cont) n += 4; else if (w === 'end') n = T() ? T().ind : 0; else if (/^(else|elseif|catch)$/.test(w) && T()) n = T().ind; else if (/^(case|otherwise)$/.test(w) && T() && T().w === 'switch'){ n = T().ind + 4; T().body = true; } else if (w === 'function' && T() && T().w === 'function' && !ends){ st.pop(); n = inner(); } out.push(raw ? n : null); }
    const here = out[i] === null ? n : out[i]; let d = par; for (const m of t.matchAll(/[A-Za-z_]\w*|[()\[\]{}]/g)){ const c = m[0]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d = Math.max(0, d - 1); else if (!d && t[m.index - 1] !== '.'){ if (/^(if|for|parfor|while|switch|try|function)$/.test(c)) st.push({w: c, ind: here, line: i, ends}); else if (c === 'end') st.pop(); } } par = d; cont = /\.\.\.\s*$/.test(t); });
  return [out, st.filter(s => s.w !== 'function' || s.ends)];
}
/* only the spaces at the start of the lines and the ones at the end change */
const fmt = L => t => { const lines = t.split('\n'), I = L.indents(lines); let d = 0; return lines.map((l, i) => { const own = l.length - l.trimStart().length; if (I[i] === null) return l.trim() ? ' '.repeat(Math.max(0, own + d)) + l.trim() : ''; d = I[i] - own; return ' '.repeat(I[i]) + l.trim(); }).join('\n'); };
ino.format = fmt(ino); mat.format = fmt(mat);
/* where a new line starts: the lines before it and the text that comes after the cursor */
const newIndent = (L, lines, after) => { let i = lines.length - 1; while (i > 0 && !lines[i].trim()) i--; const I = L.indents(lines.concat(after.trim() || 'x')), n = I[I.length - 1]; if (n === null) return /^\s*/.exec(lines[lines.length - 1] || '')[0].length; let d = 0; for (let k = i; k >= 0; k--) if (I[k] !== null && lines[k].trim()){ d = /^\s*/.exec(lines[k])[0].length - I[k]; break; } return Math.max(0, n + d); };
root.codesense = {ino, mat, INO: Object.keys(ADOC), newIndent, near, blankCpp, blankMat, cppNames, matNames, MSN};
if (typeof module !== 'undefined') module.exports = root.codesense;
})(typeof window !== 'undefined' ? (window.EC = window.EC || {}) : this);
