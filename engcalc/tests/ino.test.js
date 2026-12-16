// Checks the Arduino compiler (js/ino-cc.js) and runtime (js/ino-rt.js): AVR integer sizes and overflow,
// operators, control flow, functions, arrays, structs, String, sprintf, Serial in and out, time, pins,
// the libraries (LCD, OLED, servo, NeoPixel, DHT, keypad, EEPROM), interrupts and the error messages.
const CC = require('../js/ino-cc.js'), RT = require('../js/ino-rt.js');
let fail = 0, n = 0;
const eq = (name, got, exp) => { n++; const ok = JSON.stringify(got) === JSON.stringify(exp); if (!ok){ fail++; console.log('FAIL', name, '\n  got     ', JSON.stringify(got), '\n  expected', JSON.stringify(exp)); } };
function sim(code, opt){
  opt = opt || {};
  const c = CC.tryCompile(code);
  if (!c.ok) return {err: c.error, line: c.line, out: ''};
  let out = '';
  const rt = RT.create(c, Object.assign({serial: s => { out += s; }}, opt.hooks || {}));
  if (opt.input) rt.serialIn(opt.input);
  rt.runFor(opt.us || 1e6);
  return {rt, get out(){ return out; }, error: rt.error, c};
}
// run only setup() and give what it printed (lines)
const prints = (body, pre) => { const r = sim(`${pre || ''}\nvoid setup(){ Serial.begin(9600);\n${body}\n}\nvoid loop(){}`); return r.err ? 'ERR ' + r.err : r.out.split('\r\n').slice(0, -1); };
const one = (expr, pre) => prints(`Serial.println(${expr});`, pre)[0];
const err = (code) => { const r = CC.tryCompile(code); return r.ok ? null : [r.error, r.line]; };

/* ---------- integers as on the AVR ---------- */
eq('int overflow', prints('int a = 32767; a++; Serial.println(a);'), ['-32768']);
eq('unsigned int wraps', prints('unsigned int u = 0; u--; Serial.println(u);'), ['65535']);
eq('byte wraps', prints('byte b = 250; b += 10; Serial.println(b);'), ['4']);
eq('char is signed', prints('char c = 200; Serial.println((int)c);'), ['-56']);
eq('int multiply overflows', one('300 * 200'), '-5536');
eq('long multiply', one('300L * 200'), '60000');
eq('long overflow', prints('long x = 2147483647; x++; Serial.println(x);'), ['-2147483648']);
eq('unsigned long wrap', prints('unsigned long t = 0; t -= 1; Serial.println(t);'), ['4294967295']);
eq('integer division truncates', one('7 / 2'), '3');
eq('negative division', one('-7 / 2'), '-3');
eq('modulo sign', one('-7 % 3'), '-1');
eq('float division', one('7.0 / 2'), '3.50');
eq('int to float', one('(float)7 / 2'), '3.50');
eq('shift', one('1 << 10'), '1024');
eq('int shift overflow', one('1 << 15'), '-32768');
eq('long shift', one('1L << 20'), '1048576');
eq('bit ops', one('0xF0 | 0x0F & 0x3C ^ 0x01'), '253');
eq('compare signed/unsigned int', prints('unsigned int a = 1; int b = -1; Serial.println(a > b);'), ['0']);
eq('hex literal', one('0x7FFF + 1'), '-32768');
eq('binary literal', one('0b1010'), '10');
eq('B constant', one('B10101'), '21');
eq('char literal', one("'A' + 1"), '66');
eq('ternary', one('5 > 3 ? 10 : 20'), '10');
eq('logical ops', one('(3 > 2) && !(1 > 2)'), '1');
eq('pre/post increment', prints('int i = 5; int a = i++; int b = ++i; Serial.println(a); Serial.println(b); Serial.println(i);'), ['5', '7', '7']);
eq('compound ops', prints('int x = 10; x *= 3; x -= 4; x /= 2; x %= 7; x <<= 2; x |= 1; Serial.println(x);'), ['25']);
eq('comma operator', prints('int a, b; a = (b = 3, b + 2); Serial.println(a);'), ['5']);
eq('sizeof', prints('int a[10]; long b; Serial.println(sizeof(a)); Serial.println(sizeof(b)); Serial.println(sizeof(float));'), ['20', '4', '4']);
eq('constant folding in array size', prints('const int N = 3 * 4; int a[N]; Serial.println(sizeof(a) / sizeof(a[0]));'), ['12']);

/* ---------- printing ---------- */
eq('print HEX', one('255, HEX'), 'FF');
eq('print BIN', one('5, BIN'), '101');
eq('print OCT', one('8, OCT'), '10');
eq('negative HEX', one('-1, HEX'), 'FFFFFFFF');
eq('float digits', one('3.14159, 3'), '3.142');
eq('float default', one('2.0 / 3'), '0.67');
eq('float zero digits', one('2.5, 0'), '3');
eq('nan', one('sqrt(-1)'), 'nan');
eq('char print', one("'x'"), 'x');
eq('print bool', one('true'), '1');
eq('print and println', prints('Serial.print("a"); Serial.print(1); Serial.println();'), ['a1']);
eq('write byte', prints('Serial.write(65); Serial.println();'), ['A']);
eq('F macro', one('F("flash text")'), 'flash text');

/* ---------- control flow ---------- */
eq('for loop sum', prints('int s = 0; for (int i = 1; i <= 100; i++) s += i; Serial.println(s);'), ['5050']);
eq('while + break', prints('int i = 0; while (true) { if (++i == 7) break; } Serial.println(i);'), ['7']);
eq('do while', prints('int i = 0; do { i += 3; } while (i < 10); Serial.println(i);'), ['12']);
eq('continue', prints('int s = 0; for (int i = 0; i < 10; i++) { if (i % 2) continue; s += i; } Serial.println(s);'), ['20']);
eq('switch with fallthrough', prints('for (int k = 0; k < 4; k++) { switch (k) { case 0: Serial.print("a"); case 1: Serial.print("b"); break; case 2: Serial.print("c"); break; default: Serial.print("d"); } } Serial.println();'), ['abbcd']);
eq('range-based for', prints('int a[] = {1, 2, 3}; int s = 0; for (int v : a) s += v; for (int &v : a) v *= 10; for (auto v : a) Serial.print(v); Serial.println(); Serial.println(s);'), ['102030', '6']);
eq('nested loops', prints('int c = 0; for (int i = 0; i < 5; i++) for (int j = 0; j < i; j++) c++; Serial.println(c);'), ['10']);
eq('block scope shadowing', prints('int x = 1; { int x = 2; Serial.println(x); } Serial.println(x);'), ['2', '1']);

/* ---------- functions ---------- */
eq('function call before definition', prints('Serial.println(twice(21));', ''), 'ERR \'twice\' was not declared in this scope');
const fpre = 'int twice(int v) { return v * 2; }\nfloat avg(float a, float b) { return (a + b) / 2; }\nint fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }\nvoid swap(int &a, int &b) { int t = a; a = b; b = t; }\nint add(int a, int b = 10) { return a + b; }\nint add(int a, int b, int c) { return a + b + c; }\nlong total(int arr[], int n) { long s = 0; for (int i = 0; i < n; i++) s += arr[i]; return s; }';
eq('functions', prints('Serial.println(twice(21)); Serial.println(avg(1, 2)); Serial.println(fact(7));', fpre), ['42', '1.50', '5040']);
eq('reference parameters', prints('int a = 1, b = 2; swap(a, b); Serial.println(a); Serial.println(b);', fpre), ['2', '1']);
eq('default parameter and overload', prints('Serial.println(add(1)); Serial.println(add(1, 2)); Serial.println(add(1, 2, 3));', fpre), ['11', '3', '6']);
eq('array parameter', prints('int v[] = {1, 2, 3, 4}; Serial.println(total(v, 4));', fpre), ['10']);
eq('recursion overflow at int', prints('Serial.println(fact(8));', fpre), ['-25216']);
eq('prototype then definition', prints('Serial.println(sq2(9));', 'int sq2(int);\nint sq2(int x){ return x * x; }'), ['81']);
eq('static local', prints('for (int i = 0; i < 3; i++) Serial.println(counter());', 'int counter(){ static int c = 0; return ++c; }'), ['1', '2', '3']);

/* ---------- arrays, structs, enums ---------- */
eq('array init and size', prints('int a[] = {5, 6, 7}; Serial.println(a[2]); Serial.println(sizeof(a) / sizeof(int));'), ['7', '3']);
eq('array element overflow', prints('byte a[2] = {255, 0}; a[0]++; Serial.println(a[0]);'), ['0']);
eq('2D array', prints('int m[2][3] = {{1, 2, 3}, {4, 5, 6}}; Serial.println(m[1][2]); m[0][1] = 9; Serial.println(m[0][1] + m[1][0]);'), ['6', '13']);
eq('array index side effect once', prints('int a[3] = {0, 0, 0}; int i = 0; a[i++] += 5; Serial.println(a[0]); Serial.println(i);'), ['5', '1']);
eq('global array zeroed', prints('Serial.println(g[4]);', 'int g[5];'), ['0']);
const spre = 'struct Point { int x; int y; };\nstruct Rec { char name[8]; float v; };\nenum Color { RED, GREEN = 5, BLUE };\ntypedef unsigned long ms_t;';
eq('struct', prints('Point p = {3, 4}; p.x += 10; Serial.println(p.x * p.y);', spre), ['52']);
eq('struct copy is a copy', prints('Point a = {1, 2}; Point b = a; b.x = 9; Serial.println(a.x);', spre), ['1']);
eq('struct with char array', prints('Rec r = {"abc", 2.5}; Serial.println(r.name); Serial.println(r.v);', spre), ['abc', '2.50']);
eq('array of structs', prints('Point ps[2] = {{1, 2}, {3, 4}}; Serial.println(ps[1].y);', spre), ['4']);
eq('enum values', prints('Color c = BLUE; Serial.println(c); Serial.println(GREEN);', spre), ['6', '5']);
eq('typedef', prints('ms_t t = 4000000000UL; Serial.println(t);', spre), ['4000000000']);

/* ---------- text ---------- */
eq('String concat', prints('String s = "v="; s += 42; s = s + " ok"; Serial.println(s);'), ['v=42 ok']);
eq('String methods', prints('String s = "  Hello World "; s.trim(); Serial.println(s.length()); Serial.println(s.indexOf("World")); Serial.println(s.substring(0, 5)); s.toUpperCase(); Serial.println(s);'), ['11', '6', 'Hello', 'HELLO WORLD']);
eq('String toInt/toFloat', prints('String a = "123abc"; String b = "2.5"; Serial.println(a.toInt() + 1); Serial.println(b.toFloat() * 2);'), ['124', '5.00']);
eq('String compare', prints('String a = "abc"; Serial.println(a == "abc"); Serial.println(a.equals("abd")); Serial.println(a.charAt(1));'), ['1', '0', 'b']);
eq('String(number, base)', prints('Serial.println(String(255, HEX)); Serial.println(String(3.14159, 3));'), ['ff', '3.142']);
eq('String replace/remove', prints('String s = "a-b-c"; s.replace("-", "+"); Serial.println(s); s.remove(1, 2); Serial.println(s);'), ['a+b+c', 'a+c']);
eq('String index write', prints('String s = "cat"; s[0] = \'b\'; Serial.println(s);'), ['bat']);
eq('char array strcpy/strcat', prints('char b[20]; strcpy(b, "ab"); strcat(b, "cd"); Serial.println(b); Serial.println(strlen(b)); Serial.println(strcmp(b, "abcd"));'), ['abcd', '4', '0']);
eq('sprintf', prints('char b[40]; sprintf(b, "%d|%5d|%-3s|%03u|%x|%c|%%|%ld", -7, 42, "a", 7, 255, 65, 100000L); Serial.println(b);'), ['-7|   42|a  |007|ff|A|%|100000']);
eq('sprintf %f is ? on AVR', prints('char b[10]; sprintf(b, "%f", 1.5); Serial.println(b);'), ['?']);
eq('dtostrf', prints('char b[10]; dtostrf(3.14159, 7, 2, b); Serial.println(b);'), ['   3.14']);
eq('itoa', prints('char b[10]; itoa(-45, b, 10); Serial.println(b); itoa(10, b, 2); Serial.println(b);'), ['-45', '1010']);
eq('atoi', one('atoi("42x") + 1'), '43');
eq('String from char array', prints('char b[] = "xyz"; String s = b; s += \'!\'; Serial.println(s);'), ['xyz!']);
eq('c_str', prints('String s = "abc"; Serial.println(strlen(s.c_str()));'), ['3']);
eq('toCharArray', prints('String s = "hello"; char b[4]; s.toCharArray(b, 4); Serial.println(b);'), ['hel']);
eq('char in String', prints('char c = \'Z\'; String s = String("a") + c; Serial.println(s);'), ['aZ']);

/* ---------- math helpers ---------- */
eq('map', one('map(512, 0, 1023, 0, 255)'), '127');
eq('constrain', prints('Serial.println(constrain(300, 0, 255)); Serial.println(constrain(-5, 0, 255));'), ['255', '0']);
eq('min max abs', prints('Serial.println(min(3, 9)); Serial.println(max(3, 9)); Serial.println(abs(-12));'), ['3', '9', '12']);
eq('pow sqrt', prints('Serial.println(pow(2, 10)); Serial.println(sqrt(2), 4);'), ['1024.00', '1.4142']);
eq('bit helpers', prints('byte b = 0; bitSet(b, 3); bitSet(b, 0); Serial.println(b); bitClear(b, 3); Serial.println(bitRead(b, 0)); Serial.println(highByte(0x1234)); Serial.println(lowByte(0x1234));'), ['9', '1', '18', '52']);
eq('random in range', prints('randomSeed(5); bool ok = true; for (int i = 0; i < 200; i++) { long r = random(10, 20); if (r < 10 || r >= 20) ok = false; } Serial.println(ok);'), ['1']);
eq('#define macros', prints('Serial.println(SQ(3 + 1)); Serial.println(LEDS);', '#define LEDS 8\n#define SQ(x) ((x) * (x))'), ['16', '8']);
eq('#if / #ifdef', prints('Serial.println(V);', '#define DEBUG\n#ifdef DEBUG\n#define V 1\n#else\n#define V 2\n#endif'), ['1']);
eq('#if expression', prints('Serial.println(K);', '#define A 3\n#if A > 2 && !defined(B)\n#define K 10\n#else\n#define K 20\n#endif'), ['10']);
eq('multi-line macro', prints('SHOW(5);', '#define SHOW(x) Serial.print("x="); \\\n  Serial.println(x)'), ['x=5']);

/* ---------- time ---------- */
{
  const r = sim('unsigned long t0;\nvoid setup(){ Serial.begin(115200); t0 = millis(); delay(250); Serial.println(millis() - t0); }\nvoid loop(){}');
  eq('delay(250) takes 250 ms', +r.out.trim() >= 250 && +r.out.trim() <= 252, true);
}
{
  const r = sim('int n = 0;\nvoid setup(){ Serial.begin(115200); }\nvoid loop(){ n++; Serial.println(n); delay(100); }', {us: 1.05e6});
  eq('loop with delay(100) runs 11 times in 1.05 s', r.out.trim().split(/\s+/).length, 11);
}
{
  const r = sim('void setup(){ Serial.begin(115200); unsigned long s = micros(); delayMicroseconds(500); Serial.println(micros() - s >= 500); }\nvoid loop(){}');
  eq('micros and delayMicroseconds', r.out.trim(), '1');
}
{
  const r = sim('void setup(){ Serial.begin(9600); } void loop(){ unsigned long s = millis(); while (millis() - s < 300) { } Serial.println("tick"); }', {us: 1e6});
  eq('busy wait with millis()', r.out.trim().split(/\s+/).length, 3);
}

/* ---------- pins ---------- */
{
  const r = sim('void setup(){ pinMode(13, OUTPUT); digitalWrite(13, HIGH); pinMode(9, OUTPUT); analogWrite(9, 128); analogWrite(7, 200); }\nvoid loop(){}');
  eq('digitalWrite drives the pin', r.rt.pinOut(13), 1);
  eq('analogWrite gives PWM', Math.round(r.rt.pinOut(9) * 255), 128);
  eq('analogWrite on a non-PWM pin acts digital', r.rt.pinOut(7), 1);
  eq('warning for non-PWM pin', r.rt.warnings.some(w => /no PWM/.test(w)), true);
}
{
  let level = null;
  const hooks = {inputDigital: p => p === 2 ? level : null, inputAnalog: p => p === 14 ? 2.5 : null};
  const c = CC.compile('void setup(){ Serial.begin(9600); pinMode(2, INPUT_PULLUP); }\nvoid loop(){ Serial.println(digitalRead(2)); Serial.println(analogRead(A0)); delay(100); }');
  let out = ''; const rt = RT.create(c, Object.assign({serial: s => { out += s; }}, hooks));
  rt.runFor(50000);
  level = 0; rt.runFor(100000);
  eq('pull-up reads HIGH, pressed reads LOW, A0 at 2.5 V', out.trim().split(/\s+/), ['1', '512', '0', '512']);
}
{
  const r = sim('void setup(){ Serial.begin(9600); pinMode(4, INPUT); digitalWrite(4, HIGH); Serial.println(digitalRead(4)); }\nvoid loop(){}');
  eq('digitalWrite HIGH on an input turns on the pull-up', r.out.trim(), '1');
}
{
  const r = sim('void setup(){ Serial.begin(9600); pinMode(9, OUTPUT); pinMode(10, INPUT); digitalWrite(9, HIGH); delayMicroseconds(10); digitalWrite(9, LOW); long d = pulseIn(10, HIGH); Serial.println(d / 58); }\nvoid loop(){}', {hooks: {pulseIn: (p, lv) => p === 10 && lv ? 5830 : 0}});
  eq('pulseIn with an ultrasonic echo', r.out.trim(), '100');
}
{
  const r = sim('void setup(){ Serial.begin(9600); Serial.println(pulseIn(3, HIGH, 20000)); Serial.println(millis()); }\nvoid loop(){}');
  eq('pulseIn timeout returns 0 and waits', r.out.trim().split(/\s+/), ['0', '20']);
}
{
  const r = sim('void setup(){ pinMode(8, OUTPUT); tone(8, 440, 100); }\nvoid loop(){}', {us: 50000});
  eq('tone sets the pin', r.rt.pins[8].tone, 440);
  r.rt.runFor(100000);
  eq('tone ends after its duration', r.rt.pins[8].tone, 0);
}

/* ---------- Serial input ---------- */
eq('Serial.read echo', sim('void setup(){ Serial.begin(9600); }\nvoid loop(){ while (Serial.available()) { char c = Serial.read(); Serial.print((char)toupper(c)); } }', {input: 'abc'}).out, 'ABC');
eq('parseInt', sim('void setup(){ Serial.begin(9600); }\nvoid loop(){ if (Serial.available()) { int a = Serial.parseInt(); int b = Serial.parseInt(); Serial.println(a * b); } }', {input: 'x12, -3\n', us: 3e6}).out.split('\r\n')[0], '-36');
eq('parseFloat', sim('void setup(){ Serial.begin(9600); }\nvoid loop(){ if (Serial.available()) { float f = Serial.parseFloat(); Serial.println(f * 2, 1); } }', {input: '1.25 ', us: 3e6}).out.split('\r\n')[0], '2.5');
eq('readStringUntil', sim('void setup(){ Serial.begin(9600); }\nvoid loop(){ if (Serial.available()) { String s = Serial.readStringUntil(\'\\n\'); Serial.println("[" + s + "]"); } }', {input: 'hi there\n'}).out, '[hi there]\r\n');
{
  const c = CC.compile('void setup(){ Serial.begin(9600); Serial.setTimeout(200); }\nvoid loop(){ String s = Serial.readString(); if (s.length()) Serial.println(s.length()); }');
  let out = ''; const rt = RT.create(c, {serial: s => { out += s; }});
  rt.runFor(100000); rt.serialIn('hello'); rt.runFor(500000);
  eq('readString waits for the timeout', out, '5\r\n');
}

/* ---------- libraries ---------- */
{
  const r = sim('#include <LiquidCrystal.h>\nLiquidCrystal lcd(12, 11, 5, 4, 3, 2);\nvoid setup(){ lcd.begin(16, 2); lcd.print("Hello"); lcd.setCursor(3, 1); lcd.print(42); lcd.print(\' \'); lcd.print(1.5, 1); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'lcd');
  eq('LCD text', d.text(), ['Hello           ', '   42 1.5       ']);
  eq('LCD pins kept for wiring', d.pins, [12, 11, 5, 4, 3, 2]);
}
{
  const r = sim('#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 20, 4);\nvoid setup(){ lcd.init(); lcd.backlight(); for (int r = 0; r < 4; r++) { lcd.setCursor(0, r); lcd.print("Row "); lcd.print(r); } lcd.setCursor(18, 3); lcd.print("XYZ"); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'lcd');
  eq('LCD I2C 20x4 rows (the HD44780 wraps from the end of row 3 to row 0)', d.text(), ['Zow 0               ', 'Row 1               ', 'Row 2               ', 'Row 3             XY']);
  eq('LCD I2C address and backlight', [d.i2c, d.light], [0x27, 1]);
}
{
  const r = sim('#include <LiquidCrystal.h>\nLiquidCrystal lcd(12, 11, 5, 4, 3, 2);\nbyte smile[8] = {0, 10, 10, 0, 17, 14, 0, 0};\nvoid setup(){ lcd.begin(16, 2); lcd.createChar(1, smile); lcd.write(byte(1)); lcd.clear(); lcd.print("ok"); lcd.scrollDisplayLeft(); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'lcd');
  eq('LCD custom character stored', Array.from(d.cg[1]), [0, 10, 10, 0, 17, 14, 0, 0]);
  eq('LCD clear and scroll', d.text()[0].slice(0, 3), 'k  ');
}
{
  const r = sim('#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 oled(128, 64, &Wire, -1);\nvoid setup(){ oled.begin(SSD1306_SWITCHCAPVCC, 0x3C); oled.clearDisplay(); oled.drawPixel(5, 6, WHITE); oled.fillRect(10, 10, 4, 3, WHITE); oled.drawLine(0, 63, 127, 63, WHITE); oled.setCursor(0, 0); oled.print("A"); oled.display(); oled.drawPixel(100, 1, WHITE); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'oled');
  const px = (x, y) => d.shown[y * 128 + x];
  eq('OLED pixel', px(5, 6), 1);
  eq('OLED rect area', [px(10, 10), px(13, 12), px(14, 12)], [1, 1, 0]);
  eq('OLED line', [px(0, 63), px(127, 63)], [1, 1]);
  eq('OLED text "A" glyph', [px(0, 2), px(2, 0), px(4, 2), px(5, 2), px(0, 0)], [1, 1, 1, 0, 0]);
  eq('OLED shows only after display()', px(100, 1), 0);
}
{
  const r = sim('#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); s.write(45); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'servo');
  eq('Servo attach and angle', [d.pin, d.angle, d.on], [9, 45, 1]);
}
{
  const r = sim('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel px(8, 6, NEO_GRB + NEO_KHZ800);\nvoid setup(){ px.begin(); px.setPixelColor(0, px.Color(255, 0, 0)); px.setPixelColor(1, 0, 0, 255); px.show(); px.setPixelColor(2, 0x00FF00); }\nvoid loop(){}');
  const d = r.rt.devices.find(x => x.type === 'neo');
  eq('NeoPixel colours after show()', [d.shown[0], d.shown[1], d.shown[2]], [0xFF0000, 0x0000FF, 0]);
  eq('NeoPixel pin and count', [d.pin, d.n], [6, 8]);
}
{
  const r = sim('#include <DHT.h>\nDHT dht(2, DHT22);\nvoid setup(){ Serial.begin(9600); dht.begin(); Serial.println(dht.readTemperature()); Serial.println(dht.readHumidity(), 1); Serial.println(dht.readTemperature(true)); }\nvoid loop(){}', {hooks: {dht: p => p === 2 ? {t: 21.37, h: 55.55} : null}});
  eq('DHT readings', r.out.trim().split(/\s+/), ['21.40', '55.6', '70.52']);
}
eq('DHT without a sensor gives nan', sim('#include <DHT.h>\nDHT dht(4, DHT11);\nvoid setup(){ Serial.begin(9600); Serial.println(isnan(dht.readTemperature())); }\nvoid loop(){}').out.trim(), '1');
{
  const c = CC.compile('#include <Keypad.h>\nchar keys[4][4] = {{\'1\',\'2\',\'3\',\'A\'},{\'4\',\'5\',\'6\',\'B\'},{\'7\',\'8\',\'9\',\'C\'},{\'*\',\'0\',\'#\',\'D\'}};\nbyte rp[4] = {9, 8, 7, 6}; byte cp[4] = {5, 4, 3, 2};\nKeypad kp = Keypad(makeKeymap(keys), rp, cp, 4, 4);\nvoid setup(){ Serial.begin(9600); }\nvoid loop(){ char k = kp.getKey(); if (k) Serial.print(k); }');
  let out = ''; const rt = RT.create(c, {serial: s => { out += s; }});
  const d = rt.devices.find(x => x.type === 'keypad');
  rt.runFor(10000); d.press(0, 1); d.release(); d.press(3, 2); d.release(); rt.runFor(10000);
  eq('Keypad keys', out, '2#');
  eq('Keypad pins', [d.rowPins, d.colPins], [[9, 8, 7, 6], [5, 4, 3, 2]]);
}
{
  const r = sim('#include <EEPROM.h>\nvoid setup(){ Serial.begin(9600); EEPROM.write(0, 77); EEPROM.update(1, 300); float f = 2.5; EEPROM.put(10, f); float g = 0; EEPROM.get(10, g); int v = -1234; EEPROM.put(20, v); int w; EEPROM.get(20, w); Serial.println(EEPROM.read(0)); Serial.println(EEPROM.read(1)); Serial.println(g); Serial.println(w); Serial.println(EEPROM.read(500)); }\nvoid loop(){}');
  eq('EEPROM', r.out.trim().split(/\s+/), ['77', '44', '2.50', '-1234', '255']);
}
{
  let lv = 0;
  const c = CC.compile('volatile int count = 0;\nvoid onPress(){ count++; }\nvoid setup(){ Serial.begin(9600); pinMode(2, INPUT); attachInterrupt(digitalPinToInterrupt(2), onPress, RISING); }\nvoid loop(){ Serial.println(count); delay(100); }');
  let out = ''; const rt = RT.create(c, {serial: s => { out += s; }, inputDigital: p => p === 2 ? lv : null});
  rt.runFor(50000);
  for (let i = 0; i < 3; i++){ lv = 1; rt.inputChanged(); lv = 0; rt.inputChanged(); }
  rt.runFor(100000);
  eq('interrupt counts rising edges', out.trim().split(/\s+/), ['0', '3']);
}

/* ---------- loop() and long programs ---------- */
{
  const r = sim('long n = 0;\nvoid setup(){ Serial.begin(9600); }\nvoid loop(){ n++; if (n == 1000) Serial.println("thousand"); }', {us: 1e6});
  eq('loop() is called again and again', r.out, 'thousand\r\n');
}
{
  const r = sim('void setup(){ Serial.begin(9600); for (long i = 0; i < 100000; i++) { } Serial.println("done"); }\nvoid loop(){}', {us: 2e5});
  eq('a long loop takes simulated time', r.out, 'done\r\n');
}
{
  const r = sim('int f(int n){ return f(n + 1); }\nvoid setup(){ f(0); }\nvoid loop(){}');
  eq('endless recursion is reported', /stack overflow/.test(r.error || ''), true);
}
{
  const r = sim('void setup(){ Serial.begin(300); for (int i = 0; i < 20; i++) Serial.print("0123456789"); }\nvoid loop(){}', {us: 1e5});
  eq('slow baud rate slows the sketch (136 bytes past the 64-byte buffer at 300 baud ≈ 4.5 s)', r.rt.t > 4.4e6 && r.rt.t < 4.7e6, true);
}

/* ---------- compile errors ---------- */
eq('missing semicolon', err('void setup(){ int x = 5 }\nvoid loop(){}'), ["expected ';' after declaration before '}'", 1]);
eq('undeclared variable with line', err('void setup(){\n  y = 3;\n}\nvoid loop(){}'), ["'y' was not declared in this scope", 2]);
eq('no loop()', err('void setup(){}'), ["undefined reference to 'loop': every sketch needs void loop() { }", 1]);
eq('assign to const', err('const int A = 1;\nvoid setup(){ A = 2; }\nvoid loop(){}'), ["assignment of read-only variable 'A'", 2]);
eq('text plus number', err('void setup(){ Serial.println("a" + 5); }\nvoid loop(){}')[0].startsWith('"text" + number'), true);
eq('void returns a value', err('void f(){ return 1; }\nvoid setup(){}\nvoid loop(){}'), ["return-statement with a value, in function returning 'void'", 1]);
eq('too few arguments', err('int f(int a, int b){ return a; }\nvoid setup(){ f(1); }\nvoid loop(){}'), ["too few arguments to function 'f'", 2]);
eq('unknown method', err('void setup(){ Serial.blink(); }\nvoid loop(){}'), ["'class Serial' has no member named 'blink'", 1]);
eq('break outside loop', err('void setup(){ break; }\nvoid loop(){}'), ['break statement not within loop or switch', 1]);
eq('unterminated string', err('void setup(){ Serial.print("abc); }\nvoid loop(){}'), ['missing terminating " character', 1]);
eq('own class explained', err('class Foo { };\nvoid setup(){}\nvoid loop(){}')[0].includes('classes are not supported'), true);
eq('duplicate case', err('void setup(){ switch (1) { case 1: break; case 1: break; } }\nvoid loop(){}'), ['duplicate case value', 1]);
eq('missing closing brace', err('void setup(){\n  int a = 1;\nvoid loop(){}'), ["a function-definition is not allowed here: is a '}' missing before 'loop'?", 3]);
eq('scoped enum and enum class', prints('Mode m = Mode::FAST; Serial.println(m);', 'enum class Mode { SLOW, FAST };'), ['1']);
eq('unnamed array parameter in prototype', prints('int a[] = {4, 5}; Serial.println(first(a));', 'int first(int[]);\nint first(int v[]){ return v[0]; }'), ['4']);
eq('macro line numbers', err('#define X 5\n\n\nvoid setup(){ int a = X + z; }\nvoid loop(){}'), ["'z' was not declared in this scope", 4]);
eq('warning for char* compare', CC.tryCompile('void setup(){ char a[] = "x"; if (a == "x") {} }\nvoid loop(){}').warnings.length, 1);
eq('RAM estimate', CC.tryCompile('int a[100]; long b; String s;\nvoid setup(){}\nvoid loop(){}').ram, 210);

eq('range-for in a helper function', prints('Serial.println(sum3());', 'int d[] = {4, 5, 6};\nint sum3(){ int s = 0; for (int v : d) s += v; return s; }'), ['15']);

/* ---------- every example of the simulator compiles and runs ---------- */
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '../js/sim3d.js'), 'utf8');
  const EX = Function(src.slice(src.indexOf('const PT = (t, x, z'), src.indexOf('/* ============================== state')) + ';return EX;')();
  for (const [k, e] of Object.entries(EX)){
    const c = CC.tryCompile(e.code);
    eq('example compiles: ' + k, c.ok ? true : c.error + ' @' + c.line, true);
    if (!c.ok) continue;
    const rt = RT.create(c, {serial(){}, inputDigital: () => null, inputAnalog: () => 2.5, dht: () => ({t: 22, h: 40}), pulseIn: () => 2915});
    rt.serialIn('3 4\n'); rt.runFor(2e6, 3000);
    eq('example runs: ' + k, rt.error, null);
  }
}

console.log(`${n - fail}/${n} Arduino checks passed`);
process.exit(fail ? 1 : 0);
